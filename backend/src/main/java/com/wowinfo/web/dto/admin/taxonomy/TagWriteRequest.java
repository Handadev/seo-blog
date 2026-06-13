package com.wowinfo.web.dto.admin.taxonomy;

/**
 * 태그 생성/수정 요청 (api-spec §5.5).
 * <p>
 * {@code name} 은 필수·UNIQUE(중복 시 409). {@code slug} 미지정 시 name 을 slugify 한다(서비스 책임).
 *
 * @param slug 태그 slug(nullable — 미지정 시 name 기반 자동생성)
 * @param name 표시명(필수, 중복 시 409)
 */
public record TagWriteRequest(String slug, String name) {
}
