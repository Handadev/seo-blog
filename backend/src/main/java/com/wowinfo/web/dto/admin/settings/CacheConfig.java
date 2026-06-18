package com.wowinfo.web.dto.admin.settings;

/**
 * 캐시 TTL 설정 — {@code cache_config} 키.
 * <p>
 * 운영자가 관리자 설정에서 조정한다. 공개 GET 으로도 노출돼 프론트 랭킹 섬(island)이 갱신 주기로 쓴다.
 * 이 값은 <b>엣지/브라우저 {@code Cache-Control} max-age</b>(Cloudflare·CDN)와 랭킹 섬 갱신 주기를 제어한다.
 * Next ISR 라우트 revalidate 는 정적(빌드타임)이라 이 설정이 바꾸지 않는다(코드에서 무기한+on-demand 고정).
 *
 * @param postMaxAge    글/목록/카테고리/태그/테마 등 콘텐츠 캐시(초) — 장기(쓰기 시 on-demand 무효화가 1차)
 * @param rankingMaxAge 인기순위(조회수 기반) 캐시(초) — 단기(트래픽으로 변하므로)
 */
public record CacheConfig(Integer postMaxAge, Integer rankingMaxAge) {

    /**
     * 코드 기본값 — 설정 미저장/필드 null 시 폴백. 기존 동작 보존(콘텐츠 60초·랭킹 300초 = 옛
     * PUBLIC_DEFAULT/PUBLIC_RANKING). "장기" 콘텐츠 캐시는 운영자가 관리자에서 올려 설정한다.
     */
    public static final CacheConfig DEFAULT = new CacheConfig(60, 300);

    /** null 필드를 기본값으로 채운 사본 — GET 응답·소비처가 항상 구체값을 받게 한다. */
    public CacheConfig withDefaults() {
        return new CacheConfig(
                postMaxAge == null ? DEFAULT.postMaxAge() : postMaxAge,
                rankingMaxAge == null ? DEFAULT.rankingMaxAge() : rankingMaxAge);
    }
}
