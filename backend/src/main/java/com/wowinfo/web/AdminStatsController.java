package com.wowinfo.web;

import com.wowinfo.service.admin.StatsService;
import com.wowinfo.web.dto.admin.stats.PostStatDetailResponse;
import com.wowinfo.web.dto.admin.stats.StatsPostsResponse;
import com.wowinfo.web.dto.admin.stats.StatsReferrersResponse;
import com.wowinfo.web.dto.admin.stats.StatsSummaryResponse;
import com.wowinfo.web.dto.admin.stats.StatsTimeseriesResponse;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import com.wowinfo.web.support.CacheControlHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;

/**
 * 조회수 통계 조회 API(M26 T26.6, design-brief-m26-stats.md §1) — <b>SUPER_ADMIN 전용</b>
 * (SecurityConfig 의 {@code /api/admin/stats/**} 규칙이 권위 강제). 응답은 전부 no-store.
 * <p>
 * {@code from}/{@code to} 는 {@code yyyy-MM-dd}(ISO_LOCAL_DATE) 쿼리 파라미터로 받아 이 컨트롤러에서 직접
 * 파싱한다(자동 바인딩 대신 명시적 파싱 — 형식 오류를 422 VALIDATION_FAILED 로 일관 매핑하기 위함).
 * 기간·granularity 가드(730일 상한·역전·화이트리스트)는 {@link StatsService} 가 수행한다.
 */
@RestController
@RequestMapping("/api/admin/stats")
public class AdminStatsController {

    private final StatsService statsService;

    public AdminStatsController(StatsService statsService) {
        this.statsService = statsService;
    }

    @GetMapping("/summary")
    public Mono<ResponseEntity<StatsSummaryResponse>> summary(@RequestParam String from, @RequestParam String to) {
        return statsService.summary(parseDate(from), parseDate(to)).map(this::ok);
    }

    @GetMapping("/timeseries")
    public Mono<ResponseEntity<StatsTimeseriesResponse>> timeseries(
            @RequestParam String from, @RequestParam String to,
            @RequestParam(required = false, defaultValue = "day") String granularity) {
        return statsService.timeseries(parseDate(from), parseDate(to), granularity).map(this::ok);
    }

    @GetMapping("/posts")
    public Mono<ResponseEntity<StatsPostsResponse>> posts(
            @RequestParam String from, @RequestParam String to,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        return statsService.posts(parseDate(from), parseDate(to), page, size, sort).map(this::ok);
    }

    @GetMapping("/posts/{id}")
    public Mono<ResponseEntity<PostStatDetailResponse>> postDetail(
            @PathVariable Long id,
            @RequestParam String from, @RequestParam String to,
            @RequestParam(required = false, defaultValue = "day") String granularity) {
        return statsService.postDetail(id, parseDate(from), parseDate(to), granularity).map(this::ok);
    }

    @GetMapping("/referrers")
    public Mono<ResponseEntity<StatsReferrersResponse>> referrers(
            @RequestParam String from, @RequestParam String to,
            @RequestParam(required = false, defaultValue = "false") boolean includeInternal) {
        return statsService.referrers(parseDate(from), parseDate(to), includeInternal).map(this::ok);
    }

    private <T> ResponseEntity<T> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(body);
    }

    private static LocalDate parseDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException | NullPointerException e) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "날짜는 yyyy-MM-dd 형식이어야 합니다.");
        }
    }
}
