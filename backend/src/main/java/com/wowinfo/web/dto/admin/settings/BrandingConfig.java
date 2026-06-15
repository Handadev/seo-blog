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
 * @param nameKo      한글 사이트명(필수)
 * @param nameEn      영문 사이트명(선택)
 * @param description 사이트 기본 메타 설명/태그라인(선택, ≤200자 — M16)
 * @param logoMode    로고 표현 방식({@code "monogram"} 모노그램 글자 | {@code "image"} 업로드 이미지)
 * @param monogram    모노그램 글자(1~2자, 선택) — {@code logoMode=monogram} 일 때 표시
 * @param logoUrl     업로드된 로고 이미지 URL({@code /uploads/...}) — {@code logoMode=image} 면 필수
 * @param faviconUrl  업로드된 파비콘 이미지 URL({@code /uploads/...}, 선택)
 */
public record BrandingConfig(
        String nameKo,
        String nameEn,
        String description,
        String logoMode,
        String monogram,
        String logoUrl,
        String faviconUrl) {
}
