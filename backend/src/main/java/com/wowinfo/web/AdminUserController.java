package com.wowinfo.web;

import com.wowinfo.domain.projection.AdminUserPublic;
import com.wowinfo.service.admin.AdminUserService;
import com.wowinfo.web.dto.admin.user.OtpResetResponse;
import com.wowinfo.web.dto.admin.user.UserCreateRequest;
import com.wowinfo.web.dto.admin.user.UserListResponse;
import com.wowinfo.web.dto.admin.user.UserUpdateRequest;
import com.wowinfo.web.support.CacheControlHeaders;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.net.URI;

/**
 * 관리자 계정 API (api-spec §5.3) — 전부 SUPER_ADMIN 인증(SecurityConfig 의 {@code /api/admin/users/**}
 * = SUPER_ADMIN 가 권위 강제). 응답은 전부 no-store, 민감 필드({@code password_hash}·{@code otp_secret})는
 * {@link AdminUserPublic} 프로젝션으로 구조적 제외(X-10).
 * <p>
 * CRUD + OTP 재설정(X-20). 중복·삭제 가드·해싱은 서비스({@link AdminUserService})가 책임진다.
 */
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    /** 계정 목록 (§5.3) — 200 {content:[AdminUser]}, no-store. */
    @GetMapping
    public Mono<ResponseEntity<UserListResponse>> list() {
        return adminUserService.list()
                .collectList()
                .map(content -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(new UserListResponse(content)));
    }

    /** 계정 생성 (§5.3) — 201 + Location, 생성된 AdminUser. username 중복 409. */
    @PostMapping
    public Mono<ResponseEntity<AdminUserPublic>> create(@Valid @RequestBody UserCreateRequest req) {
        return adminUserService.create(req)
                .map(user -> ResponseEntity.created(URI.create("/api/admin/users/" + user.id()))
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(user));
    }

    /** 계정 수정 (§5.3) — 200, isActive 토글 포함 부분 갱신. */
    @PutMapping("/{id}")
    public Mono<ResponseEntity<AdminUserPublic>> update(@PathVariable Long id,
                                                        @Valid @RequestBody UserUpdateRequest req) {
        return adminUserService.update(id, req)
                .map(user -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(user));
    }

    /** 계정 삭제 (§5.3) — 204. 작성 글 있는 계정은 409(비활성화 유도). */
    @DeleteMapping("/{id}")
    public Mono<ResponseEntity<Void>> delete(@PathVariable Long id) {
        return adminUserService.delete(id)
                .thenReturn(ResponseEntity.noContent()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .<Void>build());
    }

    /** OTP 재설정 (§5.3, X-20) — 200 {id, otpEnabled:false}. 다음 로그인 시 강제 재등록. */
    @PostMapping("/{id}/otp-reset")
    public Mono<ResponseEntity<OtpResetResponse>> otpReset(@PathVariable Long id) {
        return adminUserService.otpReset(id)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }
}
