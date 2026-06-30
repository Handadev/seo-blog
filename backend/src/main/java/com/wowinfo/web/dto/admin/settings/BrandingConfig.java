package com.wowinfo.web.dto.admin.settings;

/**
 * 브랜딩 설정 (M9.1, data-model §4.8) — {@code branding} 키.
 * <p>
 * 코드 배포 없이 사이트 이름·로고·파비콘을 운영자가 바꾸기 위한 화이트라벨 설정. 관리자 PUT/공개 GET 모두에서
 * 노출된다(공개 페이지 헤더·{@code <head>} 에 어차피 주입되는 값이라 비밀이 아니다). {@code logoMode} 는
 * {@code "monogram"|"image"} enum 으로 검증하고({@link com.wowinfo.service.admin.SettingsAdminService}),
 * {@code nameKo} 는 필수(비어있으면 422), {@code monogram} 은 (값이 있을 때) 1~2자다.
 * <p>
 * {@code logoUrl}·{@code faviconUrl} 은 업로드된 이미지 URL({@code /uploads/} 시작) 만 — base64 인라인·외부 URL 은
 * 금지하며 위반 시 422 다(faviconUrl→{@code <link rel=icon>}, logoUrl→{@code <img>}·JSON-LD {@code logo.url} 주입).
 * {@code logoMode=image} 면 {@code logoUrl} 이 필수다(image 인데 빈 logoUrl 저장 시 내부 불일치 방지 — 위반 시 422).
 *
 * {@code description} 은 사이트 전역 기본 메타 설명(검색 스니펫·og:description·RSS channel — M16)으로, 글 단위
 * SEO 메타 설명과는 별개다. 일반 텍스트(권장 ≤160자, 검증 ≤200자)이며 미설정 시 프론트가 정적 상수로 폴백한다.
 *
 * {@code tagline} 은 홈 {@code <title>} 접미사("사이트명 — 태그라인" 형태로 브라우저 탭 제목에 노출 — M24)다.
 * title 의 일부라 짧은 한 줄(검증 ≤60자)이며 긴 설명문인 {@code description} 과는 용도가 다르다. 미설정 시
 * 프론트가 정적 상수로 폴백한다.
 *
 * {@code reviewNavEnabled}·{@code reviewNavLabel} 은 공개 헤더의 '리뷰' 내비 항목 설정(M22)이다. branding 은
 * JSONB key-value 라 마이그레이션 없이 키를 추가하며, 기존 저장본에 키가 없으면(역직렬화 시 {@code false}/{@code null})
 * {@link #withReviewNavDefaults()} 가 코드 기본값({@code true}/"리뷰")으로 정규화한다(읽기 경로에서 적용).
 *
 * @param nameKo           한글 사이트명(필수)
 * @param nameEn           영문 사이트명(선택)
 * @param description      사이트 기본 메타 설명(선택, ≤200자 — M16)
 * @param tagline          홈 {@code <title>} 접미사(선택, ≤60자 — M24)
 * @param logoMode         로고 표현 방식({@code "monogram"} 모노그램 글자 | {@code "image"} 업로드 이미지)
 * @param monogram         모노그램 글자(1~2자, 선택) — {@code logoMode=monogram} 일 때 표시
 * @param logoUrl          업로드된 로고 이미지 URL({@code /uploads/...}) — {@code logoMode=image} 면 필수
 * @param faviconUrl       업로드된 파비콘 이미지 URL({@code /uploads/...}, 선택)
 * @param reviewNavEnabled 공개 헤더 '리뷰' 항목 노출 여부(M22, 기본 true)
 * @param reviewNavLabel   공개 헤더 '리뷰' 항목 라벨(M22, 기본 "리뷰", ≤20자)
 * @param socialLinks      푸터 소셜 채널 URL(M25, 선택 — {@link SocialLinks}) — 미설정 채널은 푸터에서 숨김
 */
public record BrandingConfig(
        String nameKo,
        String nameEn,
        String description,
        String tagline,
        String logoMode,
        String monogram,
        String logoUrl,
        String faviconUrl,
        Boolean reviewNavEnabled,
        String reviewNavLabel,
        SocialLinks socialLinks) {

    /** 리뷰 내비 라벨 기본값 (M22). */
    public static final String DEFAULT_REVIEW_NAV_LABEL = "리뷰";

    /**
     * 읽기 경로 정규화 (M22) — 기존 저장본에 reviewNav 키가 없으면(JSONB 미존재 → {@code null}) 코드 기본값을
     * 채운다. {@code reviewNavEnabled} 누락 시 true, {@code reviewNavLabel} 누락·공백 시 "리뷰"(trim·≤20자 캡).
     * null branding 은 그대로 반환한다.
     */
    public BrandingConfig withReviewNavDefaults() {
        boolean enabled = reviewNavEnabled == null || reviewNavEnabled;
        String label = reviewNavLabel == null ? "" : reviewNavLabel.trim();
        if (label.isEmpty()) {
            label = DEFAULT_REVIEW_NAV_LABEL;
        } else if (label.length() > 20) {
            label = label.substring(0, 20);
        }
        return new BrandingConfig(nameKo, nameEn, description, tagline, logoMode, monogram, logoUrl, faviconUrl,
                enabled, label, socialLinks);
    }
}
