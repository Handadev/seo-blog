package com.wowinfo.service.cache;

import reactor.core.publisher.Mono;

/**
 * 캐시 무효화 발신부 추상화 (api-spec §6.1 매트릭스, seo-rendering §6.2).
 * <p>
 * 백엔드가 DB 저장에 성공한 뒤 두 단계 무효화를 수행한다: ① 시크릿 토큰으로 보호된 Next.js revalidate
 * webhook 호출(태그/경로 정밀 무효화), ② Cloudflare purge API 호출(글단위 URL 우선, enabled=false 면 skip).
 * <p>
 * <b>장애 격리</b>: 무효화 실패는 호출한 저장 트랜잭션을 실패시키지 않는다 — 구현은 오류를 로깅한 뒤
 * {@code Mono<Void>} 를 정상 완료(onComplete)로 흘려보내므로, 호출측은 결과를 신뢰하고 이어서 응답해도 된다.
 * 시간기반 fallback revalidate(seo-rendering §6.3)가 누락분의 안전망이다.
 * <p>
 * worker-content(글 CRUD)·ScheduledPublishService(예약 발행)·관리 설정 저장(테마/홈/카테고리/태그)이 이 빈을
 * 주입받아 호출한다.
 */
public interface CacheInvalidationService {

    /**
     * 글 단위 무효화 — 발행/수정/삭제 시 호출(api-spec §6.1 posts 행).
     * <p>
     * revalidate: {@code posts} 태그 + {@code post:{slug}} 태그 + 경로 {@code /}, {@code /posts/{slug}},
     * (categorySlug 있으면) {@code /category/{categorySlug}}. slug 변경 수정이면 {@code oldSlug} 로 옛 글
     * 태그도 함께 무효화한다. Cloudflare 는 해당 글 URL 글단위 purge.
     *
     * @param slug         현재 글 slug (필수)
     * @param categorySlug 글이 속한 카테고리 slug (없으면 null — 카테고리 경로 무효화 생략)
     * @param oldSlug      slug 변경 수정 시 직전 slug (없으면 null)
     * @param isDelete     삭제이면 true (revalidate 종류 구분용 — 현재는 동일 태그 무효화)
     */
    Mono<Void> onPostMutated(String slug, String categorySlug, String oldSlug, boolean isDelete);

    /**
     * 카테고리/태그 등 목록계 메타 변경 무효화 (api-spec §6.1 categories·tags merge 행).
     * <p>
     * revalidate: {@code posts} + {@code category:all} + {@code tag:all} 태그. 칩 색·순서·태그 병합이
     * 목록 카드 표시에 영향을 주므로 목록계를 통째로 무효화한다.
     *
     * @param reason 로깅용 사유(예: "category-updated", "tag-merged")
     */
    Mono<Void> onListMetaChanged(String reason);

    /**
     * 사이트 전체 무효화 — 테마·설정 저장 시 호출(api-spec §6.1 theme·settings 행, ⭐ 전 페이지 토큰/주입 영향).
     * <p>
     * revalidate: 전체 경로({@code revalidatePath('/', 'layout')}) + 모든 태그. Cloudflare 전체 purge
     * (cloudflare.enabled=true 인 경우에만). 과도한 purge 지양 원칙의 예외 — 전역 영향 변경에만 사용한다.
     *
     * @param reason 로깅용 사유(예: "theme-saved", "settings-saved", "home-layout-saved")
     */
    Mono<Void> invalidateAll(String reason);
}
