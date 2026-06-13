package com.wowinfo.web.support;

import com.wowinfo.web.dto.PageResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 페이징 정규화·래퍼 파생 검증 (api-spec §1.6). */
class PaginationTest {

    @Test
    void defaults_whenNull() {
        Pagination p = Pagination.of(null, null);
        assertThat(p.page()).isZero();
        assertThat(p.size()).isEqualTo(20);
        assertThat(p.offset()).isZero();
    }

    @Test
    void clampsSizeToMax() {
        assertThat(Pagination.of(0, 100).size()).isEqualTo(50);
        assertThat(Pagination.of(0, 51).size()).isEqualTo(50);
        assertThat(Pagination.of(0, 0).size()).isEqualTo(20);
    }

    @Test
    void offsetReflectsPage() {
        assertThat(Pagination.of(3, 20).offset()).isEqualTo(60L);
    }

    @Test
    void negativePage_throws422() {
        assertThatThrownBy(() -> Pagination.of(-1, 20))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    @Test
    void pageResponse_computesTotalPages() {
        PageResponse<String> r = PageResponse.of(List.of("a"), 0, 20, 137);
        assertThat(r.totalPages()).isEqualTo(7);
        assertThat(r.content()).containsExactly("a");

        assertThat(PageResponse.of(List.of(), 0, 20, 0).totalPages()).isZero();
        assertThat(PageResponse.of(List.of(), 0, 20, 40).totalPages()).isEqualTo(2);
    }
}
