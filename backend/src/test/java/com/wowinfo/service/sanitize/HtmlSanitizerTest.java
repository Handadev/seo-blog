package com.wowinfo.service.sanitize;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * HtmlSanitizer 단위 테스트 (T6.8, security-spec §6.1) — XSS 페이로드 제거 + 허용 마크업 보존.
 */
class HtmlSanitizerTest {

    private final HtmlSanitizer sanitizer = new HtmlSanitizer();

    // ── XSS 제거 ──

    @Test
    void removesScriptTag() {
        String out = sanitizer.sanitize("<p>안녕</p><script>alert('xss')</script>");
        assertThat(out).doesNotContain("<script").doesNotContain("alert");
        assertThat(out).contains("<p>안녕</p>");
    }

    @Test
    void removesOnErrorHandlerAndDisallowedImg() {
        // 허용외 도메인 + onerror — img 노드 제거(허용 도메인/uploads 아님).
        String out = sanitizer.sanitize("<img src=\"https://evil.com/x.png\" onerror=\"alert(1)\">");
        assertThat(out).doesNotContain("onerror").doesNotContain("evil.com");
    }

    @Test
    void stripsOnEventAttributesFromAllowedTags() {
        String out = sanitizer.sanitize("<p onclick=\"steal()\">텍스트</p>");
        assertThat(out).doesNotContain("onclick").doesNotContain("steal");
        assertThat(out).contains("텍스트");
    }

    @Test
    void removesJavascriptUrlHref() {
        String out = sanitizer.sanitize("<a href=\"javascript:alert(1)\">클릭</a>");
        assertThat(out).doesNotContain("javascript:");
        // 텍스트는 보존, href 만 해제.
        assertThat(out).contains("클릭");
    }

    @Test
    void removesDisallowedIframe() {
        String out = sanitizer.sanitize("<iframe src=\"https://evil.com/frame\"></iframe>");
        assertThat(out).doesNotContain("evil.com").doesNotContain("<iframe");
    }

    @Test
    void removesInlineStyleAndDangerousTags() {
        String out = sanitizer.sanitize(
                "<p style=\"position:fixed\">x</p><object data=\"y\"></object><form></form><base href=\"z\">");
        assertThat(out).doesNotContain("style=").doesNotContain("<object")
                .doesNotContain("<form").doesNotContain("<base");
    }

    // ── 허용 마크업 보존 ──

    @Test
    void preservesTextTags() {
        String in = "<h2>제목</h2><p><strong>굵게</strong> <em>기울임</em></p>"
                + "<ul><li>항목</li></ul><blockquote>인용</blockquote><pre><code>코드</code></pre>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("<h2>제목</h2>").contains("<strong>굵게</strong>")
                .contains("<em>기울임</em>").contains("<li>항목</li>")
                .contains("<blockquote>").contains("<pre>").contains("<code>");
    }

    @Test
    void preservesCtaButtonWithWhitelistedClass() {
        String out = sanitizer.sanitize("<a class=\"btn\" href=\"https://example.com\">구매하기</a>");
        assertThat(out).contains("class=\"btn\"").contains("href=\"https://example.com\"")
                .contains("구매하기");
    }

    @Test
    void preservesCalloutAndEmbedWrappers() {
        String out = sanitizer.sanitize(
                "<div class=\"callout\">알림</div><figure class=\"embed\">임베드</figure>");
        assertThat(out).contains("class=\"callout\"").contains("class=\"embed\"");
    }

    @Test
    void dropsNonWhitelistedClassButKeepsNode() {
        String out = sanitizer.sanitize("<div class=\"evil-overlay\">내용</div>");
        assertThat(out).doesNotContain("evil-overlay").contains("내용");
    }

    @Test
    void preservesYoutubeIframe() {
        String out = sanitizer.sanitize(
                "<iframe src=\"https://www.youtube.com/embed/abc\" allowfullscreen></iframe>");
        assertThat(out).contains("youtube.com/embed/abc").contains("<iframe");
    }

    @Test
    void preservesOwnUploadsImage() {
        String out = sanitizer.sanitize("<img src=\"/uploads/a.webp\" alt=\"커버\" width=\"800\">");
        assertThat(out).contains("/uploads/a.webp").contains("alt=\"커버\"");
    }

    @Test
    void forcesRelOnBlankTargetLink() {
        String out = sanitizer.sanitize("<a href=\"https://example.com\" target=\"_blank\">링크</a>");
        assertThat(out).contains("rel=\"noopener noreferrer\"").contains("target=\"_blank\"");
    }

    @Test
    void preservesTableMarkup() {
        String in = "<table><thead><tr><th colspan=\"2\">머리</th></tr></thead>"
                + "<tbody><tr><td>a</td><td>b</td></tr></tbody></table>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("<table>").contains("<th colspan=\"2\">").contains("<td>a</td>");
    }

    @Test
    void nullAndBlankBecomeEmpty() {
        assertThat(sanitizer.sanitize(null)).isEmpty();
        assertThat(sanitizer.sanitize("   ")).isEmpty();
    }

    // ── M10: post-link class 정합 ──

    @Test
    void preservesPostLinkClassAndRelativeHref() {
        // 에디터(TipTap)가 산출하는 내부 링크 — class·href 모두 보존되어야 한다.
        String out = sanitizer.sanitize("<a class=\"post-link\" href=\"/posts/my-slug\">관련 글</a>");
        assertThat(out).contains("class=\"post-link\"")
                .contains("href=\"/posts/my-slug\"")
                .contains("관련 글");
    }

    @Test
    void preservesDataInternalMarkerOnPostLink() {
        // data-internal 은 편집 재로드 시 내부링크 식별 마커 — class·href·속성 셋 다 보존(M10).
        String out = sanitizer.sanitize(
                "<a class=\"post-link\" href=\"/posts/my-slug\" data-internal>관련 글</a>");
        assertThat(out).contains("class=\"post-link\"")
                .contains("href=\"/posts/my-slug\"")
                .contains("data-internal")
                .contains("관련 글");
    }

    @Test
    void stripsJavascriptHrefEvenWithPostLinkClass() {
        // post-link class 위장 + javascript: href — href 는 제거(XSS 차단)되어야 한다.
        String out = sanitizer.sanitize("<a class=\"post-link\" href=\"javascript:alert(1)\">공격</a>");
        assertThat(out).doesNotContain("javascript:")
                .contains("공격");
    }

    @Test
    void preservesBtnClassUnaffectedByPostLink() {
        // post-link 추가 후에도 기존 a.btn 보존 회귀.
        String out = sanitizer.sanitize("<a class=\"btn\" href=\"https://example.com\">CTA</a>");
        assertThat(out).contains("class=\"btn\"").contains("href=\"https://example.com\"")
                .contains("CTA");
    }

    // ── M19.6: CTA 프리셋 class 정합 ──

    @Test
    void preservesCtaPresetClasses() {
        // CTA 프리셋(색상·크기)은 btn 과 함께 보존되어야 한다(href·rel 정책 불변).
        for (String preset : new String[] {"btn-accent", "btn-neutral", "btn-outline", "btn-sm", "btn-lg", "btn-block"}) {
            String out = sanitizer.sanitize(
                    "<a class=\"btn " + preset + "\" href=\"https://example.com\">CTA</a>");
            assertThat(out).contains(preset)
                    .contains("class=\"btn " + preset + "\"")
                    .contains("href=\"https://example.com\"")
                    .contains("CTA");
        }
    }

    @Test
    void preservesMultipleCtaPresetClassesTogether() {
        // 색상 + 크기 동시 적용(btn-accent btn-lg) — 둘 다 보존.
        String out = sanitizer.sanitize(
                "<a class=\"btn btn-accent btn-lg\" href=\"https://example.com\">구매</a>");
        assertThat(out).contains("btn-accent").contains("btn-lg").contains("btn")
                .contains("구매");
    }

    @Test
    void stripsNonWhitelistedAnchorClass() {
        // 프리셋·btn·post-link 외 임의 a class 는 제거되고, 허용 class 만 남는다(회귀).
        String out = sanitizer.sanitize(
                "<a class=\"btn btn-evil danger\" href=\"https://example.com\">CTA</a>");
        assertThat(out).contains("btn")
                .doesNotContain("btn-evil").doesNotContain("danger")
                .contains("CTA");
    }

    @Test
    void stripsJavascriptHrefEvenWithCtaPresetClass() {
        // CTA 프리셋 class 위장 + javascript: href — href 게이트는 불변(XSS 차단).
        String out = sanitizer.sanitize(
                "<a class=\"btn btn-accent\" href=\"javascript:alert(1)\">공격</a>");
        assertThat(out).doesNotContain("javascript:").contains("공격");
    }

    @Test
    void enforcesRelOnBlankTargetWithCtaPreset() {
        // target=_blank 의 rel 강제 정책은 CTA 프리셋과 무관하게 유지된다.
        String out = sanitizer.sanitize(
                "<a class=\"btn btn-accent\" href=\"https://example.com\" target=\"_blank\">외부</a>");
        assertThat(out).contains("rel=\"noopener noreferrer\"").contains("btn-accent");
    }

    @Test
    void preservesNofollowOnCtaButton() {
        // 버튼(a.btn)의 nofollow 선택은 보존된다(target 없음 → rel 원본 통과).
        String out = sanitizer.sanitize(
                "<a class=\"btn btn-accent\" href=\"https://example.com\" rel=\"nofollow\">외부</a>");
        assertThat(out).contains("rel=\"nofollow\"").contains("btn-accent");
    }

    @Test
    void preservesNofollowOnBlankTargetLink() {
        // target=_blank 이라도 관리자가 선택한 nofollow 는 noopener/noreferrer 와 함께 보존된다.
        String out = sanitizer.sanitize(
                "<a href=\"https://example.com\" target=\"_blank\" rel=\"noopener noreferrer nofollow\">링크</a>");
        assertThat(out).contains("nofollow").contains("noopener").contains("noreferrer");
    }

    // ── M12: 밑줄/형광펜 ──

    @Test
    void preservesUnderlineTag() {
        String out = sanitizer.sanitize("<p><u>밑줄</u></p>");
        assertThat(out).contains("<u>밑줄</u>");
    }

    @Test
    void preservesMarkTag() {
        String out = sanitizer.sanitize("<p><mark>형광펜</mark></p>");
        assertThat(out).contains("<mark>형광펜</mark>");
    }

    @Test
    void stripsAttributesFromUnderlineAndMark() {
        // u/mark 는 속성 없는 태그 — class/style/on* 은 전부 제거되고 텍스트만 보존.
        String out = sanitizer.sanitize(
                "<u class=\"x\" onclick=\"steal()\">밑줄</u><mark style=\"position:fixed\">형광</mark>");
        assertThat(out).doesNotContain("class=").doesNotContain("onclick")
                .doesNotContain("steal").doesNotContain("style=");
        assertThat(out).contains("<u>밑줄</u>").contains("<mark>형광</mark>");
    }

    // ── M12: 정렬(text-align style 화이트리스트) ──

    @Test
    void preservesTextAlignCenterOnParagraph() {
        String out = sanitizer.sanitize("<p style=\"text-align:center\">가운데</p>");
        assertThat(out).contains("style=\"text-align:center\"").contains("가운데");
    }

    @Test
    void preservesTextAlignRightOnHeading() {
        String out = sanitizer.sanitize("<h2 style=\"text-align:right\">오른쪽</h2>");
        assertThat(out).contains("style=\"text-align:right\"").contains("오른쪽");
    }

    @Test
    void keepsOnlyTextAlignDroppingOtherDeclarations() {
        // text-align 은 보존, position:fixed 등 다른 선언은 전부 제거.
        String out = sanitizer.sanitize("<p style=\"text-align:right;position:fixed;color:red\">x</p>");
        assertThat(out).contains("style=\"text-align:right\"")
                .doesNotContain("position").doesNotContain("fixed").doesNotContain("color");
    }

    @Test
    void dropsInvalidTextAlignValue() {
        // text-align 이라도 화이트리스트 외 값이면 제거 → style 자체 제거.
        String out = sanitizer.sanitize("<p style=\"text-align:end\">x</p>");
        assertThat(out).doesNotContain("style=").contains("x");
    }

    @Test
    void blocksCssInjectionInTextAlign() {
        // text-align 값에 url()/expression()/javascript: 위장 — 화이트리스트 외라 전부 제거.
        String out = sanitizer.sanitize(
                "<p style=\"text-align:url(javascript:alert(1))\">a</p>"
                        + "<h3 style=\"background:url(javascript:alert(1));text-align:left\">b</h3>");
        assertThat(out).doesNotContain("javascript:").doesNotContain("url(")
                .doesNotContain("background");
        // 두 번째는 유효한 text-align:left 가 섞여 있어 그것만 보존되어야 한다.
        assertThat(out).contains("style=\"text-align:left\"").contains("b");
        assertThat(out).contains("a");
    }

    @Test
    void dropsStyleOnNonAlignableTags() {
        // style 은 정렬 대상 블록(p/h2/h3/h4)에만 허용 — 그 외 태그엔 애초에 들어오지 못한다(Safelist).
        String out = sanitizer.sanitize("<blockquote style=\"text-align:center\">인용</blockquote>");
        assertThat(out).doesNotContain("style=").contains("인용");
    }

    // ── M12: 체크박스 목록(taskList) ──

    @Test
    void preservesTaskListMarkup() {
        String in = "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"true\">"
                + "<div><p>할 일</p></div></li></ul>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("class=\"task-list\"").contains("class=\"task-item\"")
                .contains("data-checked=\"true\"").contains("<p>할 일</p>");
    }

    @Test
    void preservesTaskItemCheckedFalse() {
        String out = sanitizer.sanitize(
                "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"false\">x</li></ul>");
        assertThat(out).contains("data-checked=\"false\"");
    }

    @Test
    void dropsNonBooleanDataChecked() {
        // data-checked 비-boolean 값은 제거(노드는 유지).
        String out = sanitizer.sanitize(
                "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"maybe\">x</li></ul>");
        assertThat(out).doesNotContain("data-checked").contains("x");
    }

    @Test
    void dropsNonWhitelistedUlAndLiClasses() {
        // task-list/task-item 외 class 는 제거(노드/텍스트 보존).
        String out = sanitizer.sanitize(
                "<ul class=\"evil-list\"><li class=\"evil-item\">항목</li></ul>");
        assertThat(out).doesNotContain("evil-list").doesNotContain("evil-item").contains("항목");
    }

    @Test
    void removesTaskListInputAndLabel() {
        // TipTap taskList 의 input/label 은 Safelist 비허용 — 발행 본문에서 자동 제거(보안).
        String in = "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"true\">"
                + "<label><input type=\"checkbox\" checked></label><div><p>할 일</p></div></li></ul>";
        String out = sanitizer.sanitize(in);
        assertThat(out).doesNotContain("<input").doesNotContain("<label").doesNotContain("checkbox");
        assertThat(out).contains("class=\"task-item\"").contains("<p>할 일</p>");
    }

    @Test
    void stripsOnEventFromTaskItem() {
        // li 의 on* 핸들러는 제거되고 허용 속성(class·data-checked)만 보존.
        String out = sanitizer.sanitize(
                "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"true\" "
                        + "onclick=\"steal()\">x</li></ul>");
        assertThat(out).doesNotContain("onclick").doesNotContain("steal")
                .contains("class=\"task-item\"").contains("data-checked=\"true\"");
    }

    // ── M12 보강: style 우회/엣지 회귀 가드 ──

    @Test
    void dropsTextAlignWithImportant() {
        // !important 는 허용값(left/center/right/justify) 외 → 전체 제거.
        String out = sanitizer.sanitize("<p style=\"text-align:right!important\">x</p>");
        assertThat(out).doesNotContain("style=").doesNotContain("important").contains("x");
    }

    @Test
    void dropsTextAlignWithCssComment() {
        // CSS 주석 삽입(text-align:/**/right) — 값이 토큰 일치 안 함 → 제거.
        String out = sanitizer.sanitize("<p style=\"text-align:/**/right\">x</p>");
        assertThat(out).doesNotContain("style=").doesNotContain("/*").contains("x");
    }

    @Test
    void styleAttributeBreakoutDoesNotCreateOnclick() {
        // 속성 breakout 시도 — Jsoup 파싱이 따옴표를 정규화해 onclick 속성이 생기지 않고, text-align 만 남는다.
        String out = sanitizer.sanitize("<p style=\"text-align:right\" onclick=\"x\">v</p>");
        assertThat(out).doesNotContain("onclick")
                .contains("style=\"text-align:right\"").contains("v");
    }

    @Test
    void preservesTextAlignLeftAndJustify() {
        String left = sanitizer.sanitize("<p style=\"text-align:left\">L</p>");
        String just = sanitizer.sanitize("<p style=\"text-align:justify\">J</p>");
        assertThat(left).contains("style=\"text-align:left\"").contains("L");
        assertThat(just).contains("style=\"text-align:justify\"").contains("J");
    }

    @Test
    void preservesTextAlignOnH3AndH4() {
        String h3 = sanitizer.sanitize("<h3 style=\"text-align:center\">3</h3>");
        String h4 = sanitizer.sanitize("<h4 style=\"text-align:left\">4</h4>");
        assertThat(h3).contains("<h3 style=\"text-align:center\">").contains("3");
        assertThat(h4).contains("<h4 style=\"text-align:left\">").contains("4");
    }

    // ── M12 보강: data-checked 정규화/우회 + 일반 리스트 회귀 ──

    @Test
    void normalizesUppercaseDataCheckedToLowercase() {
        // 대문자 TRUE → true 로 재기록(공개 CSS [data-checked="true"] 정합).
        String out = sanitizer.sanitize(
                "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"TRUE\">x</li></ul>");
        assertThat(out).contains("data-checked=\"true\"").doesNotContain("TRUE");
    }

    @Test
    void dataCheckedBreakoutDoesNotCreateOnload() {
        // breakout 시도 — onload 속성 미생성 + 허용 속성만 보존.
        String out = sanitizer.sanitize(
                "<ul class=\"task-list\"><li class=\"task-item\" data-checked=\"true\" "
                        + "onload=\"x\">v</li></ul>");
        assertThat(out).doesNotContain("onload").contains("class=\"task-item\"").contains("v");
    }

    @Test
    void dropsDataCheckedOnNonTaskItemLi() {
        // task-item 이 아닌 일반 li 의 data-checked 는 의미 없음 → 제거(B1).
        String out = sanitizer.sanitize("<ul><li data-checked=\"true\">항목</li></ul>");
        assertThat(out).doesNotContain("data-checked").contains("<li>항목</li>");
    }

    @Test
    void preservesPlainListMarkup() {
        // class 없는 평범한 ul/ol/li 는 그대로 보존(회귀). 출력 포매팅(개행/들여쓰기) 무관하게 태그·텍스트만 확인.
        String out = sanitizer.sanitize("<ul><li>하나</li><li>둘</li></ul><ol><li>가</li></ol>");
        assertThat(out).contains("<ul>").contains("<ol>")
                .contains("<li>하나</li>").contains("<li>둘</li>").contains("<li>가</li>")
                .doesNotContain("class=");
    }

    // ── M13: 미디어 라이브러리 figure.tt-figure>img+figcaption ──

    @Test
    void preservesTtFigureWithImageAndCaption() {
        // 미디어 라이브러리 삽입 마크업 — figure.tt-figure > img(/uploads) + figcaption(캡션) 보존.
        String in = "<figure class=\"tt-figure\"><img src=\"/uploads/2026/06/9f/abc.webp\" alt=\"사진\">"
                + "<figcaption>설명 캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("class=\"tt-figure\"")
                .contains("/uploads/2026/06/9f/abc.webp")
                .contains("<figcaption>").contains("설명 캡션");
    }

    @Test
    void removesDataMediaIdOnPublish() {
        // data-media-id 는 에디터 추적용 — 발행 시 제거(D2, 공개 HTML 미노출). 노드·class·이미지는 보존.
        String in = "<figure class=\"tt-figure\" data-media-id=\"42\">"
                + "<img src=\"/uploads/a.webp\"><figcaption>캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).doesNotContain("data-media-id").doesNotContain("42");
        assertThat(out).contains("class=\"tt-figure\"")
                .contains("/uploads/a.webp")
                .contains("<figcaption>").contains("캡션");
    }

    @Test
    void preservesEmbedFigureRegression() {
        // M6 figure.embed 회귀 — tt-figure 추가 후에도 embed class 보존.
        String out = sanitizer.sanitize("<figure class=\"embed\">임베드</figure>");
        assertThat(out).contains("class=\"embed\"").contains("임베드");
    }

    @Test
    void dropsNonWhitelistedFigureClass() {
        // tt-figure/embed 외 figure class 는 제거(노드/텍스트 보존).
        String out = sanitizer.sanitize("<figure class=\"evil-figure\">내용</figure>");
        assertThat(out).doesNotContain("evil-figure").contains("내용");
    }

    @Test
    void stripsFigcaptionAttributesAndScript() {
        // figcaption 은 텍스트 캡션만 — class/style/on* 등 속성 전부 탈락, script 는 제거되고 텍스트만 보존.
        String in = "<figure class=\"tt-figure\"><img src=\"/uploads/a.webp\">"
                + "<figcaption class=\"x\" onclick=\"steal()\" style=\"position:fixed\">"
                + "안전캡션<script>alert(1)</script></figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).doesNotContain("class=\"x\"").doesNotContain("onclick")
                .doesNotContain("steal").doesNotContain("style=").doesNotContain("<script")
                .doesNotContain("alert");
        assertThat(out).contains("<figcaption>").contains("안전캡션");
    }

    @Test
    void removesDisallowedImageInsideTtFigure() {
        // figure 안이라도 외부 도메인 img 는 노드 제거(img 정책 불변). figcaption·figure 는 유지.
        String in = "<figure class=\"tt-figure\"><img src=\"https://evil.com/x.png\" onerror=\"alert(1)\">"
                + "<figcaption>캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).doesNotContain("evil.com").doesNotContain("onerror");
        assertThat(out).contains("class=\"tt-figure\"").contains("<figcaption>").contains("캡션");
    }

    // ── M18: 본문 이미지 크기 프리셋 figure.tt-figure.size-sm/.size-wide ──

    @Test
    void preservesSizeSmFigure() {
        // 작게 프리셋 — figure.tt-figure.size-sm + img(/uploads) + figcaption 보존.
        String in = "<figure class=\"tt-figure size-sm\"><img src=\"/uploads/2026/06/9f/abc.webp\" alt=\"사진\">"
                + "<figcaption>설명 캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("tt-figure").contains("size-sm")
                .contains("/uploads/2026/06/9f/abc.webp")
                .contains("<figcaption>").contains("설명 캡션");
    }

    @Test
    void preservesSizeWideFigure() {
        // 와이드 프리셋 — figure.tt-figure.size-wide 보존.
        String in = "<figure class=\"tt-figure size-wide\"><img src=\"/uploads/a.webp\" alt=\"x\">"
                + "<figcaption>캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("tt-figure").contains("size-wide")
                .contains("/uploads/a.webp").contains("<figcaption>").contains("캡션");
    }

    @Test
    void dropsDisallowedSizeFigureClass() {
        // 허용 외 size 값(임의 size-*)은 제거. tt-figure 는 보존.
        String out = sanitizer.sanitize(
                "<figure class=\"tt-figure size-evil\"><img src=\"/uploads/a.webp\"></figure>");
        assertThat(out).doesNotContain("size-evil").contains("tt-figure")
                .contains("/uploads/a.webp");
    }

    @Test
    void preservesDefaultTtFigureWithoutSizeClass() {
        // 기본(default)은 size 클래스 없음 — 현행 figure.tt-figure 그대로 회귀 0.
        String in = "<figure class=\"tt-figure\"><img src=\"/uploads/a.webp\">"
                + "<figcaption>캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).contains("class=\"tt-figure\"").doesNotContain("size-")
                .contains("/uploads/a.webp").contains("<figcaption>").contains("캡션");
    }

    @Test
    void removesDataMediaIdOnSizedFigure() {
        // data-media-id 제거 회귀 — size 프리셋 figure 에서도 발행 시 제거.
        String in = "<figure class=\"tt-figure size-wide\" data-media-id=\"7\">"
                + "<img src=\"/uploads/a.webp\"><figcaption>캡션</figcaption></figure>";
        String out = sanitizer.sanitize(in);
        assertThat(out).doesNotContain("data-media-id").doesNotContain("\"7\"");
        assertThat(out).contains("tt-figure").contains("size-wide").contains("/uploads/a.webp");
    }

    // ── raw-html 블록(M25) — 관리자 자유 HTML/CSS, JS 차단 ──

    @Test
    void rawHtmlBlockPreservesHtmlAndInlineCss() {
        // 컨테이너 + 내부의 인라인 style·임의 class·표가 모두 보존된다(관대 프로파일).
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><div style=\"display:flex;gap:8px\" class=\"my-box\">"
                        + "<table><tbody><tr><td>셀</td></tr></tbody></table></div></div>");
        assertThat(out).contains("class=\"raw-html\"");
        assertThat(out).contains("flex"); // display:flex 보존(정제 후 "display: flex" 형식)
        assertThat(out).contains("my-box");
        assertThat(out).contains("<table>").contains("셀");
    }

    @Test
    void rawHtmlBlockStripsScript() {
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><p>본문</p><script>alert('xss')</script></div>");
        assertThat(out).doesNotContain("<script").doesNotContain("alert");
        assertThat(out).contains("본문");
    }

    @Test
    void rawHtmlBlockStripsEventHandlerAndJsUrl() {
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><button onclick=\"steal()\">x</button>"
                        + "<a href=\"javascript:alert(1)\">링크</a></div>");
        assertThat(out).doesNotContain("onclick").doesNotContain("steal");
        assertThat(out).doesNotContain("javascript:");
    }

    @Test
    void rawHtmlBlockStripsStyleTag() {
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><style>body{display:none}</style><p>본문</p></div>");
        assertThat(out).doesNotContain("<style").doesNotContain("display:none");
        assertThat(out).contains("본문");
    }

    @Test
    void nonRawBodyStaysStrict() {
        // raw-html 밖의 일반 div 는 기존대로 엄격 — 인라인 style·임의 class 제거(완화 누출 없음).
        String out = sanitizer.sanitize("<div style=\"position:fixed\" class=\"evil\">텍스트</div>");
        assertThat(out).doesNotContain("position:fixed").doesNotContain("evil");
        assertThat(out).contains("텍스트");
    }

    @Test
    void rawHtmlBlockStripsOverlayPositioning() {
        // 전체화면 오버레이(클릭재킹) 차단 — position:fixed·z-index 제거, 안전 선언은 보존.
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><div style=\"position:fixed;inset:0;z-index:9999;color:red\">피싱</div></div>");
        assertThat(out).doesNotContain("fixed").doesNotContain("z-index");
        assertThat(out).contains("red"); // 안전 선언(color)은 유지
        assertThat(out).contains("피싱");
    }

    @Test
    void rawHtmlBlockStripsExternalCssUrl() {
        // 외부 url() 비콘 차단(방문자 IP 유출·이미지 화이트리스트 우회). 자사 /uploads 는 허용.
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><div style=\"background:url(https://evil.com/log)\">x</div>"
                        + "<div style=\"background:url(/uploads/a.webp)\">y</div></div>");
        assertThat(out).doesNotContain("evil.com");
        assertThat(out).contains("/uploads/a.webp");
    }

    @Test
    void rawHtmlBlockStripsExternalImage() {
        // raw 내부 img 도 본문과 동일 정책 — 허용 호스트 외 외부 이미지는 제거(외부 비콘 방지).
        String out = sanitizer.sanitize(
                "<div class=\"raw-html\"><img src=\"https://evil.com/track.png\">"
                        + "<img src=\"/uploads/ok.webp\"></div>");
        assertThat(out).doesNotContain("evil.com");
        assertThat(out).contains("/uploads/ok.webp");
    }
}
