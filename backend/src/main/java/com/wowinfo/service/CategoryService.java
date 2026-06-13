package com.wowinfo.service;

import com.wowinfo.repository.CategoryRepository;
import com.wowinfo.web.dto.CategoryDto;
import com.wowinfo.web.mapper.CategoryMapper;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.util.List;

/**
 * 공개 카테고리 서비스 (api-spec §4.5).
 * <p>
 * 전체 카테고리를 {@code sort_order, id} 순으로 조회해 {@link CategoryDto}(color·description·subTags 포함)
 * 목록으로 변환한다. category.color 는 테마 catColors 의 단일 소스라 정렬 조회는 §4.8 테마 조립에도 재사용된다.
 */
@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;

    public CategoryService(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    /** 전체 카테고리(정렬 적용) DTO 목록. */
    public Mono<List<CategoryDto>> listAll() {
        return categoryRepository.findAllByOrderBySortOrderAscIdAsc()
                .map(CategoryMapper::toDto)
                .collectList();
    }
}
