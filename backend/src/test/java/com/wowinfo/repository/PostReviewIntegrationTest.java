package com.wowinfo.repository;

import com.wowinfo.AbstractIntegrationTest;
import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.ReviewDetail;
import com.wowinfo.domain.Tag;
import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.domain.jsonb.QuickSpec;
import com.wowinfo.domain.jsonb.QuickSpecs;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.ScoreBars;
import com.wowinfo.domain.jsonb.SpecGroup;
import com.wowinfo.domain.jsonb.SpecRow;
import com.wowinfo.domain.jsonb.SpecTable;
import com.wowinfo.domain.jsonb.StringList;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * R2DBC 매핑 통합테스트 (T1.4 AC) — Testcontainers PostgreSQL + Flyway V1/V2.
 * <ul>
 *   <li>post + review_detail 저장/조회 라운드트립, JSONB 직렬화 일치(저장→재조회 동등)</li>
 *   <li>post_tag 재설정(추가·삭제) 동작</li>
 *   <li>enum(VARCHAR+CHECK) ↔ 도메인 enum 변환</li>
 * </ul>
 * 시드(V2)로 admin('운영자')·category(car/it/news) 가 존재 — id 는 채번이라 username/slug 로 조회한다.
 */
class PostReviewIntegrationTest extends AbstractIntegrationTest {

    @Autowired PostRepository postRepository;
    @Autowired ReviewDetailRepository reviewDetailRepository;
    @Autowired PostTagRepository postTagRepository;
    @Autowired TagRepository tagRepository;
    @Autowired CategoryRepository categoryRepository;
    @Autowired AdminUserRepository adminUserRepository;

    /** 시드 admin/category id 를 조회해 FK 충족. */
    private Mono<long[]> seedRefs() {
        return Mono.zip(
                adminUserRepository.findByUsername("admin"),
                categoryRepository.findBySlug("car"),
                (admin, cat) -> new long[]{admin.getId(), cat.getId()});
    }

    private Post newReviewPost(long categoryId, long authorId, String slug) {
        return Post.builder()
                .slug(slug)
                .type(PostType.REVIEW)
                .categoryId(categoryId)
                .status(PostStatus.PUBLISHED)
                .layout(PostLayout.STANDARD)
                .title("테슬라 모델 Y 주니퍼 시승기")
                .dek("가장 거슬리던 단점을 정확히 손봤다")
                .body("<p>본문</p>")
                .authorId(authorId)
                .viewCount(0L)
                .robotsIndex(true)
                .build();
    }

    private ReviewDetail newReviewDetail(long postId) {
        return ReviewDetail.builder()
                .postId(postId)
                .overallScore(new BigDecimal("4.5"))
                .subjectName("테슬라 모델 Y 주니퍼")
                .verdictTitle("완성도를 끌어올린 베스트셀러")
                .verdictSummary("가장 거슬리던 단점들을 정확히 손봤다.")
                .scoreBars(new ScoreBars(List.of(
                        new ScoreBar("주행 성능", new BigDecimal("4.5")),
                        new ScoreBar("실내·정숙성", new BigDecimal("4.6")))))
                .pros(StringList.of("한층 조용해진 실내", "부드러운 승차감"))
                .cons(StringList.of("방향지시등 버튼 이동", "정면 계기판 부재"))
                .quickSpecs(new QuickSpecs(List.of(
                        new QuickSpec("가격", "5,499만원~"),
                        new QuickSpec("주행거리", "511 km"))))
                .specTable(new SpecTable(List.of(
                        new SpecGroup("파워트레인", List.of(
                                new SpecRow("구동", "듀얼모터 AWD"),
                                new SpecRow("출력", "378 hp"))),
                        new SpecGroup("치수", List.of(
                                new SpecRow("전장", "4,751 mm"))))))
                .build()
                .asNew();
    }

    @Test
    void postAndReviewDetail_roundtrip_jsonbEquals() {
        Mono<Void> flow = seedRefs().flatMap(refs -> {
            long authorId = refs[0];
            long categoryId = refs[1];
            return postRepository.saveTouching(newReviewPost(categoryId, authorId, "테슬라-모델y-주니퍼-시승기"))
                    .flatMap(saved -> {
                        // post 가 INSERT 되어 id 채번됨
                        assertThat(saved.getId()).isNotNull();
                        assertThat(saved.getUpdatedAt()).isNotNull();   // 앱 레벨 updated_at 세팅
                        return reviewDetailRepository.save(newReviewDetail(saved.getId()))
                                .thenReturn(saved.getId());
                    })
                    .flatMap(postId -> Mono.zip(
                            postRepository.findById(postId),
                            reviewDetailRepository.findByPostId(postId)))
                    .doOnNext(tuple -> {
                        Post p = tuple.getT1();
                        ReviewDetail rd = tuple.getT2();

                        // enum 라운드트립
                        assertThat(p.getType()).isEqualTo(PostType.REVIEW);
                        assertThat(p.getStatus()).isEqualTo(PostStatus.PUBLISHED);
                        assertThat(p.getLayout()).isEqualTo(PostLayout.STANDARD);

                        // 공유 PK
                        assertThat(rd.getPostId()).isEqualTo(p.getId());
                        assertThat(rd.getOverallScore()).isEqualByComparingTo("4.5");
                        assertThat(rd.getSubjectName()).isEqualTo("테슬라 모델 Y 주니퍼");

                        // JSONB 직렬화 일치(저장→재조회 동등)
                        assertThat(rd.getScoreBars().value())
                                .containsExactly(
                                        new ScoreBar("주행 성능", new BigDecimal("4.5")),
                                        new ScoreBar("실내·정숙성", new BigDecimal("4.6")));
                        assertThat(rd.getPros().value())
                                .containsExactly("한층 조용해진 실내", "부드러운 승차감");
                        assertThat(rd.getCons().value())
                                .containsExactly("방향지시등 버튼 이동", "정면 계기판 부재");
                        assertThat(rd.getQuickSpecs().value())
                                .containsExactly(
                                        new QuickSpec("가격", "5,499만원~"),
                                        new QuickSpec("주행거리", "511 km"));
                        assertThat(rd.getSpecTable().value())
                                .containsExactly(
                                        new SpecGroup("파워트레인", List.of(
                                                new SpecRow("구동", "듀얼모터 AWD"),
                                                new SpecRow("출력", "378 hp"))),
                                        new SpecGroup("치수", List.of(
                                                new SpecRow("전장", "4,751 mm"))));
                    })
                    .then();
        });

        StepVerifier.create(flow).verifyComplete();
    }

    @Test
    void postTag_replaceTags_addAndRemove() {
        Mono<Void> flow = seedRefs().flatMap(refs -> {
            long authorId = refs[0];
            long categoryId = refs[1];
            Post post = newReviewPost(categoryId, authorId, "포스트태그-재설정-테스트");
            post.setType(PostType.ARTICLE);

            Mono<Long> postId = postRepository.saveTouching(post).map(Post::getId);
            Mono<Long> tagA = tagRepository.save(new Tag(null, "전기차", "전기차")).map(Tag::getId);
            Mono<Long> tagB = tagRepository.save(new Tag(null, "신차", "신차")).map(Tag::getId);
            Mono<Long> tagC = tagRepository.save(new Tag(null, "시승기", "시승기")).map(Tag::getId);

            return Mono.zip(postId, tagA, tagB, tagC).flatMap(t -> {
                long pid = t.getT1();
                long a = t.getT2(), b = t.getT3(), c = t.getT4();

                return postTagRepository.replaceTags(pid, List.of(a, b))      // 초기 {a,b}
                        .then(postTagRepository.findTagIdsByPostId(pid).collectList())
                        .doOnNext(ids -> assertThat(Set.copyOf(ids)).containsExactlyInAnyOrder(a, b))
                        // 재설정 {b,c} — a 삭제, c 추가
                        .then(postTagRepository.replaceTags(pid, List.of(b, c)))
                        .then(postTagRepository.findTagIdsByPostId(pid).collectList())
                        .doOnNext(ids -> assertThat(Set.copyOf(ids)).containsExactlyInAnyOrder(b, c))
                        // 중복 tagId 입력 — 단일 unnest INSERT 의 ON CONFLICT DO NOTHING 으로 글당 1행만(중복 무시).
                        .then(postTagRepository.replaceTags(pid, List.of(a, a, b)))
                        .then(postTagRepository.findTagIdsByPostId(pid).collectList())
                        .doOnNext(ids -> {
                            assertThat(ids).hasSize(2);
                            assertThat(Set.copyOf(ids)).containsExactlyInAnyOrder(a, b);
                        })
                        // 전체 삭제
                        .then(postTagRepository.replaceTags(pid, List.of()))
                        .then(postTagRepository.findTagIdsByPostId(pid).collectList())
                        .doOnNext(ids -> assertThat(ids).isEmpty())
                        .then();
            });
        });

        StepVerifier.create(flow).verifyComplete();
    }

    @Test
    void deleteByPostId_removesReviewDetail() {
        // review_detail 삭제 primitive 검증(저장→삭제→부재). 이 메서드가 X-33(REVIEW→ARTICLE 전환 시
        // 고아 행 제거)의 빌딩블록이다.
        // TODO(M5): REVIEW→ARTICLE 저장 시 deleteByPostId 를 자동 호출하는 type 전환 오케스트레이션은
        //           post CRUD 서비스(M5)에서 구현·검증한다. 여기선 리포지토리 primitive 만 핀.
        Mono<Boolean> flow = seedRefs().flatMap(refs -> {
            long authorId = refs[0];
            long categoryId = refs[1];
            return postRepository.saveTouching(newReviewPost(categoryId, authorId, "리뷰에서-아티클로"))
                    .flatMap(saved -> reviewDetailRepository.save(newReviewDetail(saved.getId()))
                            .thenReturn(saved.getId()))
                    .flatMap(postId -> reviewDetailRepository.deleteByPostId(postId)   // type 전환 시 호출 경로
                            .then(reviewDetailRepository.findByPostId(postId).hasElement()));
        });

        StepVerifier.create(flow)
                .assertNext(exists -> assertThat(exists).isFalse())
                .verifyComplete();
    }
}
