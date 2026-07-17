package com.wowinfo.web.dto.admin.stats;

import java.time.LocalDate;

/** 시계열 한 점(M26, design-brief-m26-stats.md §1.2). 데이터 없는 버킷도 views=0 으로 포함된다(0-채움). */
public record TimeseriesBucket(LocalDate bucket, long views) {
}
