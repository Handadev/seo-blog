package com.wowinfo.domain;

import com.wowinfo.domain.jsonb.QuickSpecs;
import com.wowinfo.domain.jsonb.ScoreBars;
import com.wowinfo.domain.jsonb.SpecTable;
import com.wowinfo.domain.jsonb.StringList;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import org.springframework.data.domain.Persistable;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;

import java.math.BigDecimal;

/**
 * review_detail — 리뷰 전용 상세 (1:1, 공유 PK) (data-model §4.4).
 * <p>
 * post 와 PK=FK(post_id) 를 공유한다. {@code @Id} 가 채번이 아니라 직접 지정되므로, 그대로 두면
 * R2DBC 가 "id 있음 → UPDATE" 로 오판한다. {@link Persistable} 을 구현해 INSERT/UPDATE 를 명시 제어한다
 * (부록 E). 신규 저장 시 {@link #asNew()} 로 {@code isNew=true} 를 세팅한 뒤 save 한다.
 */
@Table("review_detail")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReviewDetail implements Persistable<Long> {

    @Id
    @Column("post_id")
    private Long postId;

    /** 총점(NUMERIC(2,1), 0~5, 0.5 단위). JSON-LD ratingValue. */
    @Column("overall_score")
    private BigDecimal overallScore;

    @Column("verdict_title")
    private String verdictTitle;

    @Column("verdict_summary")
    private String verdictSummary;

    /** 리뷰 대상 제품명(JSON-LD itemReviewed.name). 미입력 시 title 폴백. */
    @Column("subject_name")
    private String subjectName;

    @Column("score_bars")
    private ScoreBars scoreBars;

    private StringList pros;
    private StringList cons;

    @Column("quick_specs")
    private QuickSpecs quickSpecs;

    @Column("spec_table")
    private SpecTable specTable;

    /** 영속 제외 — INSERT/UPDATE 판별용(부록 E 공유 PK). */
    @Transient
    @Builder.Default
    private boolean isNew = false;

    @Override
    public Long getId() {
        return postId;
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    /** 신규 INSERT 의도를 명시(공유 PK 직접 지정). save 직전 호출. */
    public ReviewDetail asNew() {
        this.isNew = true;
        return this;
    }
}
