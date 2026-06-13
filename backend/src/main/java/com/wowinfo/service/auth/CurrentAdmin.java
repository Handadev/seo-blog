package com.wowinfo.service.auth;

import com.wowinfo.security.AuthPrincipal;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

/**
 * 현재 인증된 관리자 추출 헬퍼 (T6.6 협응). 타 도메인 컨트롤러(worker-content·worker-pipeline)가 재사용한다.
 * <p>
 * 사용법:
 * <pre>{@code
 *   currentAdmin.require()                  // Mono<AuthPrincipal> — 미인증이면 UNAUTHENTICATED 에러
 *       .flatMap(p -> service.doSomething(p.adminUserId(), p.role()));
 *   currentAdmin.requireId()                // Mono<Long> — adminUserId 만 필요할 때
 * }</pre>
 * 인증 채움은 {@link com.wowinfo.security.JwtAuthenticationFilter} 가 SecurityContext 에 {@link AuthPrincipal}
 * 을 넣는다. 역할 인가(EDITOR/SUPER_ADMIN)는 SecurityConfig 의 authorizeExchange 가 경로 단위로 강제하므로,
 * 컨트롤러는 보통 식별자만 필요하다.
 */
@Component
public class CurrentAdmin {

    /** 인증된 주체. 미인증(컨텍스트 없음)이면 401 UNAUTHENTICATED. */
    public Mono<AuthPrincipal> require() {
        return ReactiveSecurityContextHolder.getContext()
                .map(ctx -> ctx.getAuthentication())
                .filter(auth -> auth != null && auth.getPrincipal() instanceof AuthPrincipal)
                .map(auth -> (AuthPrincipal) auth.getPrincipal())
                .switchIfEmpty(Mono.error(new ApiException(ErrorCode.UNAUTHENTICATED)));
    }

    /** adminUserId 만 필요할 때의 단축. */
    public Mono<Long> requireId() {
        return require().map(AuthPrincipal::adminUserId);
    }
}
