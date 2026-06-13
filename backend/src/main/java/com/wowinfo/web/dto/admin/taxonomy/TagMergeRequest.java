package com.wowinfo.web.dto.admin.taxonomy;

import java.util.List;

/**
 * 태그 병합 요청 (api-spec §5.5).
 * <p>
 * {@code sourceTagIds} 의 태그들을 {@code targetTagId} 로 합친다 — 영향 글의 post_tag 를 target 으로
 * 재지정·중복 정리 후 소스 태그 삭제. source 에 target 이 포함되면 422(source==target).
 *
 * @param sourceTagIds 병합 출처 태그 id 목록(필수, 비어있으면 422)
 * @param targetTagId  병합 대상 태그 id(필수)
 */
public record TagMergeRequest(List<Long> sourceTagIds, Long targetTagId) {
}
