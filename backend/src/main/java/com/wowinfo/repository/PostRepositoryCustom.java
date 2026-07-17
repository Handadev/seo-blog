package com.wowinfo.repository;

import com.wowinfo.domain.Post;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;

/** post 커스텀 영속·동적 조회 — updated_at 앱 레벨 갱신(부록 C.2 (a)안) + 목록 동적 쿼리(§4.1). */
public interface PostRepositoryCustom {

    /**
     * 저장 직전 {@code updatedAt = now()} 를 세팅한 뒤 저장한다.
     * 신규(INSERT)·수정(UPDATE) 공통으로 updated_at 을 현재 시각으로 보증.
     */
    Mono<Post> saveTouching(Post post);

    /**
     * 발행글 목록 조회 (api-spec §4.1) — 동적 필터(category/type/tag)·정렬·페이징.
     * <p>
     * {@code status='PUBLISHED'} 를 항상 강제한다(DRAFT·예약 제외 — 예약은 status=DRAFT 유지, D-6).
     * 존재하지 않는 category/tag slug 는 JOIN 결과가 비어 빈 Flux 가 된다(빈 목록 200).
     */
    Flux<Post> findPublishedList(PostListQuery query);

    /** {@link #findPublishedList} 와 동일 필터의 총 건수(페이징 totalElements 용). */
    Mono<Long> countPublishedList(PostListQuery query);

    /**
     * 주어진 post id 들의 {@code review_detail.overall_score} 배치 조회 (§2.1 overallScore).
     * <p>
     * REVIEW 카드의 별점 표시용. 리뷰가 아니거나 review_detail 이 없는 id 는 결과 맵에서 빠진다(N+1 회피).
     */
    Mono<Map<Long, BigDecimal>> findOverallScores(Collection<Long> postIds);

    /**
     * 검색 (api-spec §4.6) — title·body ILIKE(q) + 태그 필터(tag), PUBLISHED 발행도래만.
     * <p>
     * relevance 정렬은 제목 매칭 우선(MVP). q·tag 중 최소 하나는 채워져 있어야 한다(서비스 검증 후 호출).
     */
    Flux<Post> search(SearchQuery query);

    /** {@link #search} 와 동일 조건의 총 건수(페이징). */
    Mono<Long> countSearch(SearchQuery query);

    /**
     * 조회수 버퍼 + 통계 롤업 배치 반영 (api-spec §4.3, base_concept 7.4, M26 §4.5) — 카운팅 서비스의
     * 플러시 주기마다 1회 호출돼 hot row UPDATE 를 N초당 1회로 모은다. 세 스냅샷이 <b>하나의 트랜잭션</b>이다.
     * <p>
     * 반영 내용:
     * <ul>
     *   <li>{@code post.view_count += delta}(누적 카운터)</li>
     *   <li>{@code post_source_daily} UPSERT(글별 × source 일별 롤업)</li>
     *   <li>{@code referrer_daily} UPSERT(사이트 전체 × host 일별 롤업)</li>
     * </ul>
     * <b>원자성이 요구사항이다</b>(H-1 승계): 트랜잭션 경계가 없으면 R2DBC 가 statement 마다 auto-commit 해
     * 중간 실패 시 앞선 반영만 커밋되고, 호출자는 실패로 보아 다음 주기에 전량 재시도한다 → 이중 카운트.
     * 전부 커밋되거나 전부 롤백돼야 호출자의 "실패 시 세 버퍼 모두 미차감" 재시도가 안전해진다.
     * <p>
     * 세 맵이 모두 비었으면 DB 접근 없이 즉시 0. 반환값은 영향받은 행 수의 합(정확한 의미는 호출자가 쓰지
     * 않으며, 로깅·테스트 편의용).
     * <p>
     * <b>삭제된 글 내성</b>: {@code post_source_daily} 는 {@code post} 에 FK(ON DELETE CASCADE)를 갖는다.
     * increment 이후 flush 이전에 글이 삭제되면 그대로 INSERT 시 FK 위반으로 <b>트랜잭션 전체가 영구히
     * 실패</b >하고(버퍼 미차감 → 매 주기 재시도), 통계 반영이 통째로 멈춘다. 그래서 UPSERT 는
     * {@code WHERE EXISTS (SELECT 1 FROM post ...)} 로 감싸 삭제된 글의 delta 를 조용히 버린다
     * ({@code view_count} UPDATE 가 0행으로 무해하게 지나가는 것과 같은 성질).
     *
     * @param viewDeltas     postId → 조회수 증가분
     * @param sourceDeltas   {@link PostSourceKey} → 증가분. {@code day} 는 increment 시점 KST 확정(M26-D3)
     * @param referrerDeltas {@link ReferrerKey} → 증가분. {@code day} 규약 동일
     */
    Mono<Long> applyViewStats(Map<Long, Long> viewDeltas,
                              Map<PostSourceKey, Long> sourceDeltas,
                              Map<ReferrerKey, Long> referrerDeltas);

    /**
     * 당일 유입 호스트 복원 (M26-D5) — {@code referrer_daily} 에 오늘 이미 기록된 REFERRAL 호스트 목록.
     * <p>
     * {@link com.wowinfo.service.referrer.ReferrerClassifier} 가 부팅 시 1회 호출해 일일 고유 호스트 상한
     * 집합을 되살린다. 재시작마다 상한이 0 부터 시작하면 상한을 우회할 수 있고, 이미 기록된 호스트가
     * {@code (other)} 로 새어나가 같은 호스트가 두 갈래로 갈린다.
     * <p>
     * 상한은 잔여 범주(REFERRAL)에만 적용되므로 SEARCH·SOCIAL 행과 {@code (other)} 버킷 자신은 제외한다.
     */
    Flux<String> findReferrerHosts(LocalDate day);

    /**
     * 관리자 글 목록 조회 (api-spec §5.1.4) — DRAFT·예약 포함, 상태 파생 필터·제목 검색·정렬·페이징.
     * <p>
     * 공개 목록과 달리 status 강제가 없고, {@link AdminPostQuery.AdminStatusFilter} 로 상태를 좁힌다.
     * {@code SCHEDULED} 는 {@code status='DRAFT' AND published_at > now()} 파생.
     */
    Flux<Post> findAdminList(AdminPostQuery query);

    /** {@link #findAdminList} 와 동일 필터의 총 건수(페이징). */
    Mono<Long> countAdminList(AdminPostQuery query);

    /** slug 사용 여부(중복 검사). 발행/수정 충돌·slug-check 보조에 사용. */
    Mono<Boolean> existsBySlug(String slug);

    /** 주어진 id 를 제외한 slug 사용 여부(수정 시 자기 자신 제외 중복 검사). */
    Mono<Boolean> existsBySlugExcludingId(String slug, Long excludeId);

    /**
     * 대시보드 누적 집계 한 번에 (api-spec §7.3, X-21) — posts/published/drafts/totalViews.
     * <p>
     * 단일 집계 쿼리로 4값을 반환한다(누적만, delta·기간 제외).
     */
    Mono<long[]> dashboardStats();
}
