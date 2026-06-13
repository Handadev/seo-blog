package com.wowinfo.web.dto.admin.taxonomy;

/**
 * 태그 병합 응답 (api-spec §5.5).
 *
 * @param targetTagId   병합 대상 태그 id
 * @param mergedCount   병합된 소스 태그 수
 * @param affectedPosts source 태그가 매달려 있던 distinct 글 수
 */
public record TagMergeResponse(Long targetTagId, int mergedCount, long affectedPosts) {
}
