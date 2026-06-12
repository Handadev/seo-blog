package com.wowinfo.web.dto;

import com.wowinfo.domain.jsonb.HomeLayoutBlock;

import java.util.List;

/**
 * 홈 블록 구성 응답 (api-spec §2.6) — {@code {blocks: HomeBlock[]}} 래퍼.
 * <p>
 * 블록 요소는 M1 {@link HomeLayoutBlock}{type,enabled,opts} 를 그대로 재사용한다(블록 7종).
 * 순서 = 노출 순서.
 */
public record HomeLayoutDto(List<HomeLayoutBlock> blocks) {
}
