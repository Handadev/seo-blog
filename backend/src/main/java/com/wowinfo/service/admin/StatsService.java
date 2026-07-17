package com.wowinfo.service.admin;

import com.wowinfo.domain.enums.ReferrerSource;
import com.wowinfo.repository.StatsRepository;
import com.wowinfo.repository.StatsRepositoryImpl;
import com.wowinfo.web.dto.admin.stats.HostStat;
import com.wowinfo.web.dto.admin.stats.PostStatDetailResponse;
import com.wowinfo.web.dto.admin.stats.PostStatItem;
import com.wowinfo.web.dto.admin.stats.StatsPostsResponse;
import com.wowinfo.web.dto.admin.stats.StatsReferrersResponse;
import com.wowinfo.web.dto.admin.stats.StatsSummaryResponse;
import com.wowinfo.web.dto.admin.stats.StatsTimeseriesResponse;
import com.wowinfo.web.dto.admin.stats.TimeseriesBucket;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static com.wowinfo.domain.enums.ReferrerSource.DIRECT;
import static com.wowinfo.domain.enums.ReferrerSource.INTERNAL;
import static com.wowinfo.domain.enums.ReferrerSource.REFERRAL;
import static com.wowinfo.domain.enums.ReferrerSource.SEARCH;
import static com.wowinfo.domain.enums.ReferrerSource.SOCIAL;

/**
 * 조회수 통계 조회(M26 T26.6, design-m26-view-stats.md §4.6·design-brief-m26-stats.md §1) — SUPER_ADMIN 전용.
 * <p>
 * 기간·granularity 가드는 전부 여기서 수행한다(SecurityConfig 는 인가만 담당). 화이트리스트 매핑되지 않은
 * granularity·기간 역전·730일 초과는 422 VALIDATION_FAILED, 존재하지 않는 글은 404 POST_NOT_FOUND.
 */
@Service
public class StatsService {

    /** 기간 상한(일) — 무한 범위 스캔 방지(design §4.6). */
    private static final int MAX_RANGE_DAYS = 730;

    /** granularity 화이트리스트 — date_trunc 에 사용자 입력을 그대로 바인딩하지 않는다(design §4.6). */
    private static final Map<String, String> GRANULARITY = Map.of(
            "day", "day", "week", "week", "month", "month");

    private final StatsRepository statsRepository;

    public StatsService(StatsRepository statsRepository) {
        this.statsRepository = statsRepository;
    }

    // ── §1.1 summary ──

    public Mono<StatsSummaryResponse> summary(LocalDate from, LocalDate to) {
        validateRange(from, to);
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        LocalDate prevTo = from.minusDays(1);
        LocalDate prevFrom = prevTo.minusDays(days - 1);

        return Mono.zip(
                statsRepository.sourceBreakdown(from, to),
                statsRepository.sumViews(prevFrom, prevTo),
                statsRepository.sumAllTimeViews(),
                statsRepository.minDay().defaultIfEmpty(LocalDate.MIN)
        ).map(t -> {
            Map<ReferrerSource, Long> sources = t.getT1();
            long views = sources.values().stream().mapToLong(Long::longValue).sum();
            long prevViews = t.getT2();
            long totalAllTime = t.getT3();
            LocalDate statsSince = t.getT4().equals(LocalDate.MIN) ? null : t.getT4();

            Double deltaPct = deltaPct(views, prevViews);
            long dailyAvg = Math.round(views / (double) days);
            double searchShare = views == 0 ? 0.0 : round2(sources.get(SEARCH) * 100.0 / views);

            return new StatsSummaryResponse(from, to, views, prevViews, deltaPct, dailyAvg,
                    searchShare, totalAllTime, statsSince);
        });
    }

    // ── §1.2 timeseries ──

    public Mono<StatsTimeseriesResponse> timeseries(LocalDate from, LocalDate to, String granularity) {
        validateRange(from, to);
        String unit = validateGranularity(granularity);
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        LocalDate prevTo = from.minusDays(1);
        LocalDate prevFrom = prevTo.minusDays(days - 1);

        Mono<List<TimeseriesBucket>> current = statsRepository.timeseries(from, to, unit)
                .map(b -> new TimeseriesBucket(b.bucket(), b.views()))
                .collectList();
        Mono<List<TimeseriesBucket>> prev = statsRepository.timeseries(prevFrom, prevTo, unit)
                .map(b -> new TimeseriesBucket(b.bucket(), b.views()))
                .collectList();

        return Mono.zip(current, prev)
                .map(t -> new StatsTimeseriesResponse(unit, t.getT1(), t.getT2()));
    }

    // ── §1.3 posts ranking ──

    public Mono<StatsPostsResponse> posts(LocalDate from, LocalDate to, Integer page, Integer size, String sort) {
        validateRange(from, to);
        int safePage = Math.max(page == null ? 0 : page, 0);
        int safeSize = Math.min(Math.max(size == null ? 20 : size, 1), 50);
        int offset = safePage * safeSize;
        String orderBy = StatsRepositoryImpl.postsOrderBy(sort);

        Mono<Long> totalViewsMono = statsRepository.sumViews(from, to);
        Mono<Long> countMono = statsRepository.postsCount(from, to);
        Mono<List<StatsRepository.PostRankRow>> rowsMono =
                statsRepository.postsPage(from, to, orderBy, safeSize, offset).collectList();

        return Mono.zip(rowsMono, countMono, totalViewsMono).map(t -> {
            List<StatsRepository.PostRankRow> rows = t.getT1();
            long total = t.getT2();
            long totalViews = t.getT3();

            List<PostStatItem> items = rows.stream().map(r -> {
                Map<ReferrerSource, Long> sources = new LinkedHashMap<>();
                sources.put(SEARCH, r.search());
                sources.put(SOCIAL, r.social());
                sources.put(REFERRAL, r.referral());
                sources.put(DIRECT, r.direct());
                sources.put(INTERNAL, r.internal());
                double share = totalViews == 0 ? 0.0 : round2(r.views() * 100.0 / totalViews);
                return new PostStatItem(r.postId(), r.title(), r.slug(), r.categoryName(),
                        r.views(), share, sources);
            }).toList();

            return new StatsPostsResponse(safePage, safeSize, total, items);
        });
    }

    // ── §1.4 개별 글 ──

    public Mono<PostStatDetailResponse> postDetail(long postId, LocalDate from, LocalDate to, String granularity) {
        validateRange(from, to);
        String unit = validateGranularity(granularity);

        return statsRepository.findPostMeta(postId)
                .switchIfEmpty(Mono.error(ApiException.postNotFound()))
                .flatMap(meta -> Mono.zip(
                        statsRepository.sourceBreakdownForPost(postId, from, to),
                        statsRepository.timeseriesForPost(postId, from, to, unit)
                                .map(b -> new TimeseriesBucket(b.bucket(), b.views()))
                                .collectList()
                ).map(t -> {
                    Map<ReferrerSource, Long> sources = t.getT1();
                    long views = sources.values().stream().mapToLong(Long::longValue).sum();
                    return new PostStatDetailResponse(meta.postId(), meta.title(), meta.slug(),
                            meta.categoryName(), meta.publishedAt(), meta.totalViewsAllTime(),
                            views, t.getT2(), sources);
                }));
    }

    // ── §1.5 유입 사이트 ──

    public Mono<StatsReferrersResponse> referrers(LocalDate from, LocalDate to, boolean includeInternal) {
        validateRange(from, to);

        return Mono.zip(
                statsRepository.referrerSourceTotals(from, to, includeInternal),
                statsRepository.referrerHosts(from, to, includeInternal).collectList()
        ).map(t -> {
            Map<ReferrerSource, Long> sources = t.getT1();
            long total = sources.values().stream().mapToLong(Long::longValue).sum();
            List<HostStat> hosts = t.getT2().stream()
                    .map(h -> new HostStat(h.host(), h.source(), h.views(),
                            total == 0 ? 0.0 : round2(h.views() * 100.0 / total)))
                    .toList();
            return new StatsReferrersResponse(sources, hosts);
        });
    }

    // ── 가드 ──

    private static void validateRange(LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "from/to 는 필수입니다.");
        }
        if (from.isAfter(to)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "from 은 to 이전이어야 합니다.");
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_RANGE_DAYS) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "조회 기간은 최대 " + MAX_RANGE_DAYS + "일입니다.");
        }
    }

    private static String validateGranularity(String granularity) {
        String unit = GRANULARITY.get(granularity == null ? "day"
                : granularity.trim().toLowerCase(Locale.ROOT));
        if (unit == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "granularity 는 day/week/month 중 하나입니다.");
        }
        return unit;
    }

    /** prevViews=0 이면 정의 불가(null) — 단 views 도 0 이면 변화 없음(0.0). */
    private static Double deltaPct(long views, long prevViews) {
        if (prevViews == 0) {
            return views == 0 ? 0.0 : null;
        }
        return round2((views - prevViews) * 100.0 / prevViews);
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
