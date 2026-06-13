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
}
