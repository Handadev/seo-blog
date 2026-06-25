package com.wowinfo.service.admin;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.jsonb.PenNames;
import com.wowinfo.domain.projection.AdminUserPublic;
import com.wowinfo.repository.AdminUserRepository;
import com.wowinfo.web.dto.admin.user.OtpResetResponse;
import com.wowinfo.web.dto.admin.user.UserCreateRequest;
import com.wowinfo.web.dto.admin.user.UserUpdateRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.SequencedSet;

/**
 * 관리자 계정 관리 (T7.3, api-spec §5.3) — SUPER_ADMIN 전용(경로 인가는 SecurityConfig 가 강제).
 * <p>
 * 응답은 항상 {@link AdminUserPublic}(password_hash·otp_secret 구조적 제외, X-10). 삭제는 작성 글이 없을 때만
 * 하드삭제하고, 있으면 409 CONFLICT 로 비활성화({@code isActive=false})를 유도한다(X-1, author_id FK RESTRICT).
 * 비밀번호 BCrypt 해싱은 블로킹·CPU 집약이라 {@code boundedElastic} 로 오프로드한다(이벤트루프 보호).
 * 캐시 무효화는 불필요(공개 영향은 author 표시뿐 — 글 재발행 시 반영, §5.3 비고).
 */
@Service
public class AdminUserService {

    private final AdminUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public AdminUserService(AdminUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    /** 계정 목록 — 생성순(id ASC), 민감 필드 제외. */
    public Flux<AdminUserPublic> list() {
        return users.findAllByOrderByIdAsc()
                .map(AdminUserPublic::from);
    }

    /**
     * 계정 생성 — username 중복 409, password BCrypt 해싱. role 미지정 시 EDITOR 기본.
     * 잘못된 role 문자열은 422 VALIDATION_FAILED.
     */
    public Mono<AdminUserPublic> create(UserCreateRequest req) {
        AdminRole role = parseRole(req.role(), AdminRole.EDITOR);
        return users.existsByUsername(req.username())
                .flatMap(exists -> exists
                        ? Mono.error(new ApiException(ErrorCode.CONFLICT, "이미 사용 중인 사용자명입니다."))
                        : hash(req.password()).flatMap(hash -> {
                            AdminUser user = AdminUser.builder()
                                    .username(req.username())
                                    .passwordHash(hash)
                                    .role(role)
                                    .displayName(req.displayName())
                                    .bio(req.bio())
                                    .avatar(req.avatar())
                                    .otpEnabled(false)
                                    .isActive(true)
                                    .failedAttempts(0)
                                    .penNames(PenNames.empty())
                                    .build();
                            return users.save(user);
                        }))
                .map(AdminUserPublic::from);
    }

    /**
     * 계정 수정(부분 갱신) — role·displayName·bio·avatar·isActive 토글·password 재해싱.
     * null 필드는 기존값 유지. 잘못된 role 문자열은 422.
     */
    public Mono<AdminUserPublic> update(Long id, UserUpdateRequest req) {
        return load(id).flatMap(user -> {
            boolean wasActiveSuperAdmin = user.getRole() == AdminRole.SUPER_ADMIN
                    && Boolean.TRUE.equals(user.getIsActive());
            if (req.role() != null) {
                user.setRole(parseRole(req.role(), null));
            }
            if (req.displayName() != null) {
                user.setDisplayName(req.displayName());
            }
            if (req.bio() != null) {
                user.setBio(req.bio());
            }
            if (req.avatar() != null) {
                user.setAvatar(req.avatar());
            }
            if (req.isActive() != null) {
                user.setIsActive(req.isActive());
            }
            if (req.penNames() != null) {
                user.setPenNames(new PenNames(normalizePenNames(req.penNames())));
            }
            // 락아웃 가드: 활성 SUPER_ADMIN 이 적용 후 그 지위를 잃게 되면(강등 또는 비활성화),
            // 다른 활성 SUPER_ADMIN 이 최소 1명 남아야 한다(코드리뷰 HIGH).
            boolean stillActiveSuperAdmin = user.getRole() == AdminRole.SUPER_ADMIN
                    && Boolean.TRUE.equals(user.getIsActive());
            Mono<AdminUser> guarded = (wasActiveSuperAdmin && !stillActiveSuperAdmin)
                    ? guardLastSuperAdmin(id).thenReturn(user)
                    : Mono.just(user);

            return guarded.flatMap(u -> {
                Mono<AdminUser> withPassword = (req.password() != null)
                        ? hash(req.password()).doOnNext(u::setPasswordHash).thenReturn(u)
                        : Mono.just(u);
                return withPassword.flatMap(users::save);
            });
        }).map(AdminUserPublic::from);
    }

    /**
     * 계정 삭제 — 작성 글이 있으면 409 CONFLICT(비활성화 유도), 없으면 하드삭제.
     * author_id FK RESTRICT 위반을 사전 차단한다(X-1, §5.3).
     */
    public Mono<Void> delete(Long id) {
        return load(id).flatMap(user -> {
            // 마지막 활성 SUPER_ADMIN 락아웃 가드(코드리뷰 HIGH) — 글 가드보다 먼저 검사.
            Mono<Void> superAdminGuard = user.getRole() == AdminRole.SUPER_ADMIN
                    ? guardLastSuperAdmin(id)
                    : Mono.empty();
            return superAdminGuard.then(users.countPostsByAuthor(user.getId())).flatMap(count -> {
                if (count > 0) {
                    return Mono.error(new ApiException(ErrorCode.CONFLICT,
                            "작성한 글이 있는 계정은 삭제할 수 없습니다. 비활성화로 처리해 주세요."));
                }
                return users.delete(user);
            });
        });
    }

    /**
     * OTP 재설정 (X-20) — otp_secret=null·otp_enabled=false → 다음 로그인 시 강제 재등록(setup 분기).
     * 인증 앱 분실·기기 교체 대응. 응답은 {id, otpEnabled:false}.
     */
    public Mono<OtpResetResponse> otpReset(Long id) {
        return load(id).flatMap(user -> {
            user.setOtpSecret(null);
            user.setOtpEnabled(false);
            return users.save(user);
        }).map(saved -> new OtpResetResponse(saved.getId(), false));
    }

    /**
     * 마지막 활성 SUPER_ADMIN 락아웃 가드 — 대상({@code id})을 제외한 활성 SUPER_ADMIN 이 0명이면 409.
     * SUPER_ADMIN 의 자기 강등·비활성화·삭제로 시스템 관리 권한이 소멸하는 것을 막는다(코드리뷰 HIGH).
     */
    private Mono<Void> guardLastSuperAdmin(Long id) {
        return users.countOtherActiveSuperAdmins(id).flatMap(others -> others > 0
                ? Mono.<Void>empty()
                : Mono.<Void>error(new ApiException(ErrorCode.CONFLICT,
                        "마지막 활성 SUPER_ADMIN 계정은 강등·비활성화·삭제할 수 없습니다.")));
    }

    private Mono<AdminUser> load(Long id) {
        return users.findById(id)
                .switchIfEmpty(Mono.error(new ApiException(ErrorCode.RESOURCE_NOT_FOUND)));
    }

    /** BCrypt 해싱 — 블로킹·CPU 집약이라 boundedElastic 오프로드(이벤트루프 보호). */
    private Mono<String> hash(String raw) {
        return Mono.fromCallable(() -> passwordEncoder.encode(raw))
                .subscribeOn(Schedulers.boundedElastic());
    }

    /**
     * 필명 목록 정규화 (M25).
     * <p>
     * 각 항목: 제어문자 제거 → trim → 빈값 제거 → 60자 초과 422. 중복 제거(삽입 순서 유지).
     * 배열 크기 상한 20개 초과 시 422.
     *
     * @param raw 요청 배열(null 은 호출 전에 걸러진다)
     * @return 정규화된 불변 리스트
     */
    private List<String> normalizePenNames(List<String> raw) {
        // LinkedHashSet 으로 삽입 순서 유지 + 중복 제거.
        SequencedSet<String> seen = new LinkedHashSet<>();
        for (String item : raw) {
            if (item == null) {
                continue;
            }
            // 제어문자(C0/C1·DEL) 제거 — normalizeAuthorName 패턴(AdminPostService) 동일.
            String cleaned = item.replaceAll("\\p{Cntrl}", "").trim();
            if (cleaned.isEmpty()) {
                continue;
            }
            if (cleaned.length() > 60) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "필명은 60자 이하여야 합니다.");
            }
            seen.add(cleaned);
        }
        if (seen.size() > 20) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "필명은 최대 20개까지 등록할 수 있습니다.");
        }
        return List.copyOf(seen);
    }

    /** role 문자열 파싱 — 잘못된 값은 422. {@code fallback} 가 null 이면 빈 입력도 422. */
    private AdminRole parseRole(String role, AdminRole fallback) {
        if (role == null || role.isBlank()) {
            if (fallback != null) {
                return fallback;
            }
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "role 값이 올바르지 않습니다.");
        }
        try {
            return AdminRole.valueOf(role);
        } catch (IllegalArgumentException e) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "role 값이 올바르지 않습니다.");
        }
    }
}
