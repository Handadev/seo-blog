package com.wowinfo.web;

import com.wowinfo.domain.projection.AdminUserPublic;
import com.wowinfo.service.auth.AdminMeService;
import com.wowinfo.service.auth.AuthCookies;
import com.wowinfo.service.auth.AuthService;
import com.wowinfo.service.auth.CurrentAdmin;
import com.wowinfo.service.auth.IssuedSession;
import com.wowinfo.web.dto.auth.ChangePasswordRequest;
import com.wowinfo.web.dto.auth.UpdateProfileRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * 본인 계정 API (api-spec §5.9, T6.7). 인증 필요(EDITOR↑, 본인). EDITOR 의 유일한 프로필·비밀번호 경로.
 * <p>
 * GET /me·PUT /me·PUT /me/password. 비밀번호 변경 성공 시 refresh 전체 폐기 + 현재 세션 재발급(새 쿠키).
 * 인가(authenticated)는 SecurityConfig 가 경로로 강제하고, 본인 식별은 {@link CurrentAdmin}.
 */
@RestController
@RequestMapping("/api/admin/me")
public class AdminMeController {

    private final AdminMeService meService;
    private final AuthService authService;
    private final CurrentAdmin currentAdmin;
    private final AuthCookies cookies;

    public AdminMeController(AdminMeService meService, AuthService authService,
                             CurrentAdmin currentAdmin, AuthCookies cookies) {
        this.meService = meService;
        this.authService = authService;
        this.currentAdmin = currentAdmin;
        this.cookies = cookies;
    }

    /** 내 정보(access 토큰 기준). */
    @GetMapping
    public Mono<ResponseEntity<AdminUserPublic>> me() {
        return currentAdmin.requireId()
                .flatMap(meService::me)
                .map(body -> ResponseEntity.ok()
                        .header(HttpHeaders.CACHE_CONTROL, "no-store")
                        .body(body));
    }

    /** 프로필 수정(displayName·bio·avatar). */
    @PutMapping
    public Mono<ResponseEntity<AdminUserPublic>> updateProfile(@RequestBody UpdateProfileRequest req) {
        return currentAdmin.requireId()
                .flatMap(id -> meService.updateProfile(id, req))
                .map(body -> ResponseEntity.ok()
                        .header(HttpHeaders.CACHE_CONTROL, "no-store")
                        .body(body));
    }

    /**
     * 비밀번호 변경 — 현재 비번 검증 후 변경. 성공 시 해당 계정 refresh 전체 폐기(다른 세션 강제 로그아웃) +
     * 현재 세션 재발급(새 access/refresh/csrf 쿠키). 204.
     */
    @PutMapping("/password")
    public Mono<ResponseEntity<Void>> changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        return currentAdmin.requireId()
                .flatMap(id -> meService.changePassword(id, req.currentPassword(), req.newPassword()))
                .flatMap(authService::revokeAllAndReissue)
                .map(this::reissueResponse);
    }

    private ResponseEntity<Void> reissueResponse(IssuedSession session) {
        return ResponseEntity.noContent()
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header(HttpHeaders.SET_COOKIE, cookies.access(session.accessToken()).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.refresh(session.refreshRaw()).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.csrf(session.csrfToken()).toString())
                .build();
    }
}
