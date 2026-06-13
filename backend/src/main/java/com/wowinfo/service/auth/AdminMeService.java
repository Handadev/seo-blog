package com.wowinfo.service.auth;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.projection.AdminUserPublic;
import com.wowinfo.repository.AdminUserRepository;
import com.wowinfo.web.dto.auth.UpdateProfileRequest;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/**
 * 본인 계정 관리 (T6.7, api-spec §5.9). 프로필 조회/수정·비밀번호 변경.
 * <p>
 * 응답은 항상 {@link AdminUserPublic}(password_hash·otp_secret 구조적 제외). 프로필 수정은 displayName·bio·
 * avatar 만(username·role·isActive 불변). 비밀번호 변경 성공 시 refresh 전체 폐기 + 현재 세션 재발급은 컨트롤러가
 * {@link AuthService#revokeAllAndReissue} 로 잇는다.
 */
@Service
public class AdminMeService {

    private final AdminUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public AdminMeService(AdminUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    public Mono<AdminUserPublic> me(Long adminUserId) {
        return load(adminUserId).map(AdminUserPublic::from);
    }

    /** displayName·bio·avatar 만 갱신. null 필드는 기존값 유지(부분 수정 의미). */
    public Mono<AdminUserPublic> updateProfile(Long adminUserId, UpdateProfileRequest req) {
        return load(adminUserId).flatMap(user -> {
            if (req.displayName() != null) {
                user.setDisplayName(req.displayName());
            }
            if (req.bio() != null) {
                user.setBio(req.bio());
            }
            if (req.avatar() != null) {
                user.setAvatar(req.avatar());
            }
            return users.save(user).map(AdminUserPublic::from);
        });
    }

    /**
     * 현재 비밀번호 검증 후 새 해시 저장 → 갱신된 엔티티 반환(컨트롤러가 refresh 폐기+재발급에 사용).
     * 현재 비밀번호 불일치 → 401 UNAUTHENTICATED(열거 방지 일반화).
     */
    public Mono<AdminUser> changePassword(Long adminUserId, String currentPassword, String newPassword) {
        return load(adminUserId).flatMap(user ->
                // BCrypt matches/encode 는 블로킹·CPU 집약 — boundedElastic 오프로드(이벤트루프 보호).
                Mono.fromCallable(() -> user.getPasswordHash() != null
                                && passwordEncoder.matches(currentPassword, user.getPasswordHash()))
                        .subscribeOn(Schedulers.boundedElastic())
                        .flatMap(matched -> {
                            if (!matched) {
                                return Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED));
                            }
                            return Mono.fromCallable(() -> passwordEncoder.encode(newPassword))
                                    .subscribeOn(Schedulers.boundedElastic())
                                    .flatMap(hash -> {
                                        user.setPasswordHash(hash);
                                        return users.save(user);
                                    });
                        }));
    }

    private Mono<AdminUser> load(Long adminUserId) {
        return users.findById(adminUserId)
                .switchIfEmpty(Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED)));
    }
}
