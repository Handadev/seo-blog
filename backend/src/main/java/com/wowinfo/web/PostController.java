package com.wowinfo.web;

import com.wowinfo.service.PostService;
import com.wowinfo.service.referrer.Referrer;
import com.wowinfo.service.referrer.ReferrerClassifier;
import com.wowinfo.web.dto.ContentResponse;
import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.PostSummary;
import com.wowinfo.web.dto.PostViewResponse;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;

/**
 * 공개 글 API (api-spec §4.1·§4.2·§4.3·§4.4). 읽기 GET 은 무인증·캐시 가능, 조회수 기록 POST 는 무인증·no-store.
 */
@RestController
@RequestMapping("/api/posts")
public class PostController {

    /** 조회수 디바운스 쿠키 접두 — slug 해시를 붙여 글별로 분리(동일 방문자 단시간 재호출 무시). */
    private static final String VIEW_COOKIE_PREFIX = "vw_";

    /** 디바운스 윈도. 같은 글을 이 시간 안에 다시 POST 하면 증가 없이 현재 표시값만 반환한다. */
    private static final Duration VIEW_DEBOUNCE = Duration.ofHours(6);

    private final PostService postService;
    private final ReferrerClassifier referrerClassifier;

    public PostController(PostService postService, ReferrerClassifier referrerClassifier) {
        this.postService = postService;
        this.referrerClassifier = referrerClassifier;
    }

    /**
     * 글 목록 (§4.1) — 필터(category/type/tag)·정렬(latest|popular|title|rating)·페이징.
     * 잘못된 enum 값·rating+REVIEW 미조합 → 422(서비스). 미존재 category/tag 필터 → 빈 목록 200.
     */
    @GetMapping
    public Mono<ResponseEntity<PageResponse<PostSummary>>> list(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String tag,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return postService.list(category, type, tag, sort, page, size)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.postDefault())
                        .body(body));
    }

    /**
     * 인기 랭킹 (§4.4) — view_count DESC, PUBLISHED 발행글만. {@code {content: PostSummary[]}}.
     * limit 1~12(범위 밖 422). 시간 기반 revalidate 권장 → 5분 캐시.
     */
    @GetMapping("/ranking")
    public Mono<ResponseEntity<ContentResponse<PostSummary>>> ranking(
            @RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String category) {
        return postService.ranking(limit, category)
                .map(list -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.ranking())
                        .body(ContentResponse.of(list)));
    }

    /**
     * 글 상세 (§4.2) — PUBLISHED 발행글만. DRAFT·예약·미존재 → 404 POST_NOT_FOUND(서비스).
     * 한글 slug 는 Spring 이 path 변수를 디코딩한 상태로 전달한다. ISR 대상 → Cache-Control 부여.
     */
    @GetMapping("/{slug}")
    public Mono<ResponseEntity<PostDetail>> detail(@PathVariable String slug) {
        return postService.detail(slug)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.postDefault())
                        .body(body));
    }

    /**
     * 조회수 기록 (§4.3) — 무인증 POST. 마운트된 동적 섬(seo §7)이 글당 1회 호출한다.
     * <p>
     * slug → PUBLISHED 글(없으면 404 POST_NOT_FOUND). 동일 방문자 디바운스: 디바운스 쿠키가 이미 있으면
     * 증가 없이 현재 표시값만 200 으로 반환하고, 없으면 +1 한 뒤 쿠키를 심는다. 응답은 항상 no-store.
     * 실제 DB UPDATE 는 카운팅 서비스 플러시 주기에만 발생한다(hot row 회피).
     *
     * @param ref 유입 출처(M26 §8-A) — 클라이언트가 {@code document.referrer} 를 읽어 명시 전송한 값.
     *            <b>{@code Referer} 헤더를 읽으면 안 된다</b>: 이 요청은 글 페이지가 <b>이미 로드된 뒤</b>
     *            나가므로 브라우저가 싣는 {@code Referer} 는 사용자가 타고 온 출처가 아니라 우리 글 URL 이다
     *            → 전 유입이 {@code (internal)} 로 기록돼 데이터가 통째로 쓰레기가 된다. {@code document.referrer}
     *            만이 "이 문서에 도달하기 전 페이지"를 준다. 대신 클라이언트가 보내는 값이라 위조 가능하므로
     *            분류기가 정규화·검증·카디널리티 상한으로 봉쇄한다(§4.3).
     */
    @PostMapping("/{slug}/view")
    public Mono<ResponseEntity<PostViewResponse>> recordView(@PathVariable String slug,
                                                             @RequestParam(required = false) String ref,
                                                             ServerWebExchange exchange) {
        String cookieName = viewCookieName(slug);
        boolean debounced = exchange.getRequest().getCookies().containsKey(cookieName);

        if (!debounced) {
            // 신규 방문자 → 디바운스 마커 쿠키를 응답에 추가(addCookie 로 정식 Set-Cookie 발행).
            exchange.getResponse().addCookie(debounceCookie(cookieName));
        }
        // 디바운스된 요청은 increment 를 타지 않으므로 분류 비용도 아낀다(C-4).
        Referrer referrer = debounced ? null : referrerClassifier.classify(ref);
        return postService.recordView(slug, debounced, referrer)
                .map(body -> ResponseEntity.ok()
                        .cacheControl(CacheControlHeaders.NO_STORE)
                        .body(body));
    }

    /**
     * slug 별 디바운스 쿠키명 — slug 를 SHA-256 다이제스트의 앞 16 hex(64bit)로 정규화한다.
     * 32bit {@code String.hashCode} 는 충돌 시 다른 글의 조회가 디바운스돼 유실(undercount)되고
     * 한글·긴 slug·적대적 입력에서 충돌 확률이 높아(H-2) 넓은 안정 다이제스트로 대체한다.
     * 쿠키명은 짧고 불투명하게 유지하며, 64bit 절단의 잔여 충돌은 무시 가능 수준이다.
     */
    private static String viewCookieName(String slug) {
        byte[] digest = sha256(slug.getBytes(StandardCharsets.UTF_8));
        return VIEW_COOKIE_PREFIX + HexFormat.of().formatHex(digest).substring(0, 16);
    }

    /** 호출당 인스턴스 생성(MessageDigest 는 비스레드세이프) — 플러시가 아닌 view POST 경로라 비용 무시 가능. */
    private static byte[] sha256(byte[] input) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(input);
        } catch (NoSuchAlgorithmException e) {
            // SHA-256 은 모든 JRE 가 보장하는 표준 알고리즘이라 실제로는 도달하지 않는다.
            throw new IllegalStateException("SHA-256 미지원 JRE", e);
        }
    }

    /** 디바운스 마커 쿠키 — HttpOnly·SameSite=Lax·Path=/, 값은 무의미(존재 자체가 마커). */
    private static ResponseCookie debounceCookie(String name) {
        return ResponseCookie.from(name, "1")
                .httpOnly(true)
                .path("/")
                .sameSite("Lax")
                .maxAge(VIEW_DEBOUNCE)
                .build();
    }
}
