package com.wowinfo.service.admin;

import java.text.Normalizer;
import java.util.Locale;

/**
 * 제목 → slug 변환 (api-spec §5.1.1 — 미지정 시 title 기반 자동생성).
 * <p>
 * 한글을 보존하는 slug 정책: 영문자는 소문자화, 공백/구분문자는 하이픈, 그 외 한글·숫자는 유지하고
 * URL 위험문자만 제거한다(프론트 한글 slug 라우트와 정합 — M4-1 디코드 계약). 결과가 비면
 * {@code "post"} 폴백. 중복 회피 {@code -2} suffix 는 서비스가 부여한다.
 */
public final class Slugifier {

    private Slugifier() {
    }

    public static String slugify(String title) {
        if (title == null || title.isBlank()) {
            return "post";
        }
        String s = Normalizer.normalize(title, Normalizer.Form.NFC).trim();
        s = s.toLowerCase(Locale.ROOT);
        // 허용: 유니코드 글자(한글 포함)·숫자·공백·하이픈. 그 외는 제거.
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (Character.isLetterOrDigit(c)) {
                sb.append(c);
            } else if (c == ' ' || c == '-' || c == '_' || c == '\t' || c == '\n' || c == '.') {
                sb.append('-');
            }
            // 그 외(슬래시·물음표·앰퍼샌드 등 URL 위험문자) 제거.
        }
        // 연속 하이픈 축약 + 양끝 하이픈 제거.
        String slug = sb.toString().replaceAll("-{2,}", "-").replaceAll("^-+|-+$", "");
        return slug.isEmpty() ? "post" : slug;
    }
}
