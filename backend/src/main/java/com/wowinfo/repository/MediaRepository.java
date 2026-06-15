package com.wowinfo.repository;

import com.wowinfo.domain.Media;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;

/**
 * media 리포지토리 — 영구 미디어 라이브러리 (M13).
 * <p>
 * 기본 CRUD 는 {@link ReactiveCrudRepository}, dedup 조회·페이징·검색·ref-count 삭제검사 등 동적/복합 쿼리는
 * {@link MediaRepositoryCustom}({@link MediaRepositoryImpl})에 둔다(PostRepository 패턴).
 */
public interface MediaRepository extends ReactiveCrudRepository<Media, Long>, MediaRepositoryCustom {
}
