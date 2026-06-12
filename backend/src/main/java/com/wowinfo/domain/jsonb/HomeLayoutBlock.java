package com.wowinfo.domain.jsonb;

import java.util.Map;

/**
 * site_setting[home_layout] 요소 — 홈 빌더 블록 (data-model §6.6).
 * 블록 7종(hero/feed/grid/category/ranking/ad/newsletter). {@code opts} 는 타입별로
 * 키가 달라 Map 으로 둔다(허용 키 검증은 애플리케이션 레이어 — §6.5 화이트리스트).
 *
 * @param type    블록 타입
 * @param enabled false 면 공개 렌더 제외
 * @param opts    블록별 옵션(§6.6 표)
 */
public record HomeLayoutBlock(String type, boolean enabled, Map<String, Object> opts) {}
