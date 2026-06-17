package com.wowinfo.web.mapper;

import com.wowinfo.domain.Category;
import com.wowinfo.domain.jsonb.HomeLayoutBlock;
import com.wowinfo.domain.jsonb.LayoutBlocks;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.web.dto.CategoryDto;

import java.util.List;

/**
 * Category 엔티티 → {@link CategoryDto} 매핑 (api-spec §2.4).
 * worker-1 제공 공용 매퍼 — worker-2(카테고리 엔드포인트)도 사용한다.
 */
public final class CategoryMapper {

    private CategoryMapper() {
    }

    public static CategoryDto toDto(Category c) {
        if (c == null) {
            return null;
        }
        StringList subTags = c.getSubTags();
        List<String> subTagList = subTags == null ? List.of() : subTags.value();
        LayoutBlocks layout = c.getLayout();
        List<HomeLayoutBlock> layoutList = layout == null ? List.of() : layout.value();
        return new CategoryDto(
                c.getId(),
                c.getSlug(),
                c.getName(),
                c.getColor(),
                c.getSortOrder(),
                c.getDescription(),
                subTagList,
                layoutList);
    }
}
