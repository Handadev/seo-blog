package com.wowinfo.web.mapper;

import com.wowinfo.domain.Tag;
import com.wowinfo.web.dto.TagDto;

/**
 * Tag 엔티티 → {@link TagDto} 매핑 (api-spec §2.5).
 * worker-1 제공 공용 매퍼 — worker-2(태그 엔드포인트)도 사용한다.
 */
public final class TagMapper {

    private TagMapper() {
    }

    public static TagDto toDto(Tag t) {
        if (t == null) {
            return null;
        }
        return new TagDto(t.getId(), t.getSlug(), t.getName());
    }
}
