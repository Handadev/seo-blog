package com.wowinfo.web.dto.admin.home;

import com.wowinfo.domain.jsonb.HomeLayoutBlock;

import java.util.List;

/**
 * 홈 레이아웃 저장 본문 (api-spec §5.7) — {@code {blocks: HomeBlock[]}}.
 * <p>
 * 블록 요소는 공개 {@link HomeLayoutBlock}{type,enabled,opts} 를 그대로 재사용한다. type·opts 화이트리스트
 * 검증은 서비스가 수행한다(data-model §6.6). 순서 = 노출 순서.
 */
public record HomeLayoutWriteRequest(List<HomeLayoutBlock> blocks) {
}
