package com.wowinfo.web.mapper;

import com.wowinfo.domain.AdminUser;
import com.wowinfo.domain.Category;
import com.wowinfo.domain.Post;
import com.wowinfo.domain.ReviewDetail;
import com.wowinfo.domain.Tag;
import com.wowinfo.domain.enums.AdminRole;
import com.wowinfo.domain.enums.PostLayout;
import com.wowinfo.domain.enums.PostStatus;
import com.wowinfo.domain.enums.PostType;
import com.wowinfo.domain.jsonb.ScoreBar;
import com.wowinfo.domain.jsonb.ScoreBars;
import com.wowinfo.domain.jsonb.StringList;
import com.wowinfo.web.dto.PostDetail;
import com.wowinfo.web.dto.PostSummary;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 매퍼 + DTO 직렬화 검증 (api-spec §2) — 필드 1:1, 민감필드 미포함, ISO-8601 UTC. */
class PostMapperTest {

    // Jackson 3 는 java.time 을 코어로 지원하며 날짜를 ISO-8601 문자열로 직렬화한다(epoch 숫자 아님).
    private final JsonMapper mapper = JsonMapper.builder().build();

    private Category category() {
        return Category.builder()
                .id(3L).slug("review").name("리뷰").color("oklch(0.70 0.15 60)")
                .sortOrder(3).description(null).subTags(StringList.empty())
                .build();
    }

    private Post reviewPost() {
        return Post.builder()
                .id(30L).slug("테슬라-모델y-주니퍼-시승기").type(PostType.REVIEW)
                .categoryId(3L).status(PostStatus.PUBLISHED).layout(PostLayout.STANDARD)
                .title("테슬라 모델 Y 주니퍼 시승기").dek("거슬리던 단점을 손봤다").body("<p>본문</p>")
                .viewCount(5120L).readMinutes(6)
                .publishedAt(OffsetDateTime.of(2026, 6, 8, 2, 0, 0, 0, ZoneOffset.UTC))
                .updatedAt(OffsetDateTime.of(2026, 6, 8, 2, 0, 0, 0, ZoneOffset.UTC))
                .robotsIndex(true)
                .build();
    }

    @Test
    void toSummary_reviewIncludesOverallScore() {
        PostSummary s = PostMapper.toSummary(reviewPost(), category(), new BigDecimal("4.5"));
        assertThat(s.type()).isEqualTo(PostType.REVIEW);
        assertThat(s.overallScore()).isEqualByComparingTo("4.5");
        assertThat(s.viewCount()).isEqualTo(5120L);
        assertThat(s.category().slug()).isEqualTo("review");
    }

    @Test
    void toSummary_articleHasNullScoreEvenIfProvided() {
        Post p = reviewPost();
        p.setType(PostType.ARTICLE);
        PostSummary s = PostMapper.toSummary(p, category(), new BigDecimal("4.5"));
        assertThat(s.overallScore()).isNull();
    }

    @Test
    void summaryJson_hasNoBodyOrSeoFields() {
        PostSummary s = PostMapper.toSummary(reviewPost(), category(), new BigDecimal("4.5"));
        String json = mapper.writeValueAsString(s);
        assertThat(json).doesNotContain("body").doesNotContain("metaTitle").doesNotContain("robotsIndex");
        // ISO-8601 UTC(Z) 직렬화
        assertThat(json).contains("2026-06-08T02:00:00Z");
        // type 은 enum name 문자열
        assertThat(json).contains("\"type\":\"REVIEW\"");
    }

    @Test
    void toDetail_reviewIncludesReviewBlock_andTags() {
        ReviewDetail rd = ReviewDetail.builder()
                .postId(30L).overallScore(new BigDecimal("4.5")).verdictTitle("완성도")
                .scoreBars(new ScoreBars(List.of(new ScoreBar("주행", new BigDecimal("4.5")))))
                .pros(StringList.of("조용한 실내")).cons(StringList.of("계기판 부재"))
                .build();
        AdminUser author = AdminUser.builder()
                .id(1L).username("admin").role(AdminRole.SUPER_ADMIN).displayName("운영자")
                .passwordHash("$2a$secret").otpSecret("BASE32SECRET").build();
        List<Tag> tags = List.of(Tag.builder().id(5L).slug("전기차").name("전기차").build());

        PostDetail d = PostMapper.toDetail(reviewPost(), category(), tags, author, rd, false);

        assertThat(d.review()).isNotNull();
        assertThat(d.review().overallScore()).isEqualByComparingTo("4.5");
        assertThat(d.review().scoreBars()).hasSize(1);
        assertThat(d.review().pros()).containsExactly("조용한 실내");
        assertThat(d.tags()).hasSize(1);
        assertThat(d.author().displayName()).isEqualTo("운영자");
        assertThat(d.robotsIndex()).isTrue();
    }

    @Test
    void detailJson_excludesSensitiveAuthorFields() {
        AdminUser author = AdminUser.builder()
                .id(1L).username("admin").role(AdminRole.SUPER_ADMIN).displayName("운영자")
                .passwordHash("$2a$secretHASH").otpSecret("BASE32SECRET").build();
        PostDetail d = PostMapper.toDetail(reviewPost(), category(), List.of(), author, null, false);

        String json = mapper.writeValueAsString(d);
        assertThat(json).doesNotContain("secretHASH").doesNotContain("BASE32SECRET")
                .doesNotContain("passwordHash").doesNotContain("otpSecret").doesNotContain("username");
    }

    @Test
    void toDetail_forceNoIndex_overridesRobotsIndex() {
        PostDetail d = PostMapper.toDetail(reviewPost(), category(), List.of(), null, null, true);
        assertThat(d.robotsIndex()).isFalse();
    }

    @Test
    void toDetail_articleHasNullReview() {
        Post p = reviewPost();
        p.setType(PostType.ARTICLE);
        PostDetail d = PostMapper.toDetail(p, category(), List.of(), null,
                ReviewDetail.builder().postId(30L).build(), false);
        assertThat(d.review()).isNull();
    }
}
