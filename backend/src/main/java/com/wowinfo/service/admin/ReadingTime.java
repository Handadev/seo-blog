package com.wowinfo.service.admin;

import org.jsoup.Jsoup;

/**
 * 읽는 시간(read_minutes) 자동 계산 (api-spec §7.3, base_concept 7.3 — 본문 단어/글자 수 기반).
 * <p>
 * HTML 본문의 태그를 제거해 순수 텍스트를 얻은 뒤, 한국어/혼합 글에 맞춰 <b>분당 500자</b> 기준으로
 * 분을 계산한다(반올림, 최소 1분). 영어 단어 중심 WPM 대신 글자수 기준을 쓰는 이유는 본문이 한글 위주이고
 * 공백 단어 분할이 한국어에서 부정확하기 때문이다. 텍스트가 비면 최소 1분.
 */
public final class ReadingTime {

    /** 분당 글자 수(한국어 평균 독서 속도 근사). */
    private static final int CHARS_PER_MINUTE = 500;

    private ReadingTime() {
    }

    public static int estimate(String html) {
        if (html == null || html.isBlank()) {
            return 1;
        }
        String text = Jsoup.parse(html).text();
        // 공백을 제외한 실질 글자수.
        int chars = text.replaceAll("\\s+", "").length();
        if (chars == 0) {
            return 1;
        }
        int minutes = (int) Math.round((double) chars / CHARS_PER_MINUTE);
        return Math.max(1, minutes);
    }
}
