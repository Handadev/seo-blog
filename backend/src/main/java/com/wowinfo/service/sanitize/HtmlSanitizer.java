package com.wowinfo.service.sanitize;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Safelist;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 본문 HTML 살균 — 1차(권위) 게이트 (security-spec §6.1, base_concept 10.1).
 * <p>
 * TipTap 이 저장하는 HTML 을 글 저장/수정 시 <b>저장 직전</b> 허용 화이트리스트로 정제한다. 렌더·CSP 는 보조
 * 방어일 뿐, 입력에서 막는 게 핵심이다(§6 원칙). Jsoup {@link Safelist} 로 허용 태그·속성만 통과시키고,
 * 그 밖의 정책(링크 프로토콜·{@code rel} 강제·이미지/iframe 도메인 화이트리스트·커스텀 노드 class 화이트리스트)은
 * Safelist 만으로 표현하기 어려워 후처리 패스로 보강한다.
 * <p>
 * 무조건 제거: {@code script/style/object/embed/form/base}, 인라인 이벤트 핸들러({@code on*}), 인라인
 * {@code style}, {@code javascript:}/{@code vbscript:}/이미지 외 {@code data:} URL, 화이트리스트 외
 * {@code iframe} src. 허용: 텍스트 태그군 · {@code a}(http/https/mailto, {@code target=_blank}→
 * {@code rel=noopener noreferrer} 강제) · {@code img}(자사 {@code /uploads/} + 허용 도메인) · 표 태그군 ·
 * 커스텀 노드({@code a.btn}·{@code div.callout}·{@code figure.embed}·{@code figure.tt-figure}>img+figcaption
 * class 화이트리스트, {@code data-media-id} 미허용=발행 시 제거) ·
 * {@code iframe}(youtube/youtube-nocookie/vimeo 도메인 화이트리스트).
 */
@Component
public class HtmlSanitizer {

    /** 허용 iframe 호스트(정확 일치) — security-spec §6.1 예시. 그 외 src 는 노드 제거. */
    private static final Set<String> ALLOWED_IFRAME_HOSTS = Set.of(
            "www.youtube.com",
            "youtube.com",
            "www.youtube-nocookie.com",
            "youtube-nocookie.com",
            "player.vimeo.com");

    /** 허용 외부 이미지 호스트. 자사 {@code /uploads/} 상대경로는 별도 허용(호스트 없음). */
    private static final Set<String> ALLOWED_IMG_HOSTS = Set.of(
            "www.youtube.com",
            "i.ytimg.com",
            "img.youtube.com");

    /**
     * 커스텀 노드 class 화이트리스트(§6.4) — 임의 마크업 유입 차단.
     * btn/post-link(M6·M10) + CTA 프리셋(M19.6): 색상 btn-accent/btn-neutral/btn-outline,
     * 크기 btn-sm/btn-lg, 너비 btn-block(꽉 채움). 프리셋 외 class 는 기존대로 제거(href 게이트·rel 정책 불변).
     */
    private static final Set<String> ALLOWED_A_CLASSES = Set.of(
            "btn", "post-link",
            "btn-accent", "btn-neutral", "btn-outline", "btn-sm", "btn-lg", "btn-block");
    // raw-html(M25): 관리자 자유 HTML/CSS 블록 컨테이너. 내부는 relaxedSafelist 로 별도 살균하되
    // <script>·on*·javascript:·<style> 태그는 제거(JS 차단 불변). 컨테이너 class 자체는 여기서 보존한다.
    private static final Set<String> ALLOWED_DIV_CLASSES = Set.of("callout", "raw-html");
    /**
     * figure class 화이트리스트 — embed(M6) + tt-figure(M13 미디어 라이브러리 캡션 이미지)
     * + size-sm/size-wide(M18 본문 이미지 크기 프리셋, 기본=size 클래스 없음).
     */
    private static final Set<String> ALLOWED_FIGURE_CLASSES = Set.of("embed", "tt-figure", "size-sm", "size-wide");
    /** 체크박스 목록(M12) class 화이트리스트 — TipTap taskList 마크업. */
    private static final Set<String> ALLOWED_UL_CLASSES = Set.of("task-list");
    private static final Set<String> ALLOWED_LI_CLASSES = Set.of("task-item");

    /** 정렬(M12) — {@code style} 에서 보존을 허용하는 유일한 속성과 그 허용값. */
    private static final Set<String> ALLOWED_TEXT_ALIGN_VALUES = Set.of("left", "center", "right", "justify");
    /** 정렬 후처리를 적용할 블록 태그 — safelist 에서 {@code style} 을 허용한 태그와 일치해야 한다. */
    private static final Set<String> ALIGNABLE_TAGS = Set.of("p", "h2", "h3", "h4");

    /**
     * 소유확인 {@code <meta>} 태그 허용 속성(api-spec §5.6, security-spec §6.1 X-24).
     * 검증 메타는 {@code <meta name=... content=... />} 형태만 의미가 있으므로 그 밖의 속성은 거부한다.
     */
    private static final Set<String> ALLOWED_META_ATTRS = Set.of("name", "content", "property");

    /**
     * 허용 화이트리스트로 살균한 HTML 을 반환한다. {@code null}/빈 입력은 빈 문자열로 정규화한다.
     * <p>
     * baseUri 를 빈 문자열로 두어 상대 경로({@code /uploads/...})가 절대화되지 않게 한다(자사 경로 판정 유지).
     */
    public String sanitize(String html) {
        if (html == null || html.isBlank()) {
            return "";
        }
        Document dirty = Jsoup.parseBodyFragment(html);
        // raw-html 블록(M25) — 관리자 자유 HTML/CSS. 본문 엄격 살균과 다른(관대) 프로파일을 적용해야 하므로,
        // 각 블록 내부를 relaxedSafelist 로 먼저 살균해 보관하고 내부를 마커 텍스트로 치환한다. 본문 엄격
        // 살균(아래)을 거친 뒤 마커를 복원한다. relaxedSafelist 에도 script/style 태그·on*·javascript: 는
        // 없으므로 JS 는 어느 경로로도 통과하지 못한다(HTML/CSS 만 허용).
        Map<String, String> rawSlots = extractRawHtmlBlocks(dirty);
        // 1차: Jsoup Safelist 로 허용 태그·속성만 통과. on*·style·script 등은 여기서 1차 제거된다.
        Document clean = Jsoup.parseBodyFragment(Jsoup.clean(dirty.body().html(), "", safelist()));
        // 2차: Safelist 로 표현 불가한 도메인·프로토콜·class·rel 정책을 후처리로 강제.
        applyLinkPolicy(clean);
        applyImagePolicy(clean);
        applyIframePolicy(clean);
        applyCustomNodeClassPolicy(clean);
        applyAlignStylePolicy(clean);
        applyTaskListPolicy(clean);
        restoreRawHtmlBlocks(clean, rawSlots);
        clean.outputSettings().prettyPrint(false);
        return clean.body().html();
    }

    /**
     * 소유확인 메타 태그 검증 (api-spec §5.6, security-spec §6.1 X-24) — 본문 살균과 별개의 입력 게이트.
     * <p>
     * 입력이 정확히 <b>단일 {@code <meta>} 엘리먼트 하나</b>이고 속성이 화이트리스트
     * ({@code name}/{@code content}/{@code property})에만 있을 때 정규화한 단일 태그 문자열을 반환한다.
     * {@code <script>} 등 다른 태그·여러 엘리먼트·인라인 핸들러 등은 모두 거부({@code false} 경로)한다.
     * <p>
     * 반환값은 {@link Optional#empty()}(부적합) 또는 정규화된 단일 {@code <meta ... />} 문자열이다.
     * 호출측(설정 서비스)이 empty 면 422 로 응답한다.
     */
    public Optional<String> validateMetaTag(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        // 본문 파서로 파싱하되 body 직계 자식이 정확히 meta 1개여야 한다.
        Document doc = Jsoup.parseBodyFragment(raw.trim());
        List<Element> children = doc.body().children();
        if (children.size() != 1) {
            return Optional.empty();
        }
        Element el = children.get(0);
        if (!"meta".equalsIgnoreCase(el.tagName())) {
            return Optional.empty();
        }
        // meta 는 void 요소라 자식 텍스트/노드가 없어야 한다(스크립트 등 페이로드 차단).
        if (!el.text().isBlank() || !el.children().isEmpty()) {
            return Optional.empty();
        }
        // 속성 화이트리스트 — on*/style/그 외 속성은 전부 거부(존재만으로 reject — 페이로드 유입 차단).
        Element clean = new Element("meta");
        for (org.jsoup.nodes.Attribute attr : el.attributes()) {
            String key = attr.getKey().toLowerCase(Locale.ROOT);
            if (!ALLOWED_META_ATTRS.contains(key)) {
                return Optional.empty();
            }
            clean.attr(attr.getKey(), attr.getValue());
        }
        // name/property 중 최소 1개 + content 가 있어야 의미있는 검증 메타다.
        boolean hasKey = clean.hasAttr("name") || clean.hasAttr("property");
        if (!hasKey || !clean.hasAttr("content")) {
            return Optional.empty();
        }
        // 소유 Document 가 없는 단독 Element 라 outputSettings 가 없다 — 정규화 태그를 직접 조립한다.
        StringBuilder sb = new StringBuilder("<meta");
        for (org.jsoup.nodes.Attribute attr : clean.attributes()) {
            sb.append(' ').append(attr.getKey()).append("=\"")
                    .append(org.jsoup.nodes.Entities.escape(attr.getValue())).append('"');
        }
        sb.append(" />");
        return Optional.of(sb.toString());
    }

    /**
     * 허용 태그·속성 Safelist (security-spec §6.1 허용표).
     * {@code preserveRelativeLinks(true)} 로 자사 상대경로를 유지하고, 절대 URL 프로토콜은 후처리에서 검사한다.
     */
    private Safelist safelist() {
        return new Safelist()
                // 텍스트 태그군 — 속성 없음. u(밑줄)·mark(형광펜)는 M12 추가.
                .addTags("p", "h2", "h3", "h4", "blockquote", "ul", "ol", "li",
                        "strong", "em", "s", "u", "mark", "code", "pre", "br", "hr")
                // 정렬(M12) — 블록 태그에 style 허용. 후처리에서 text-align 화이트리스트만 남긴다.
                .addAttributes("p", "style").addAttributes("h2", "style")
                .addAttributes("h3", "style").addAttributes("h4", "style")
                // 체크박스 목록(M12) — ul.task-list / li.task-item[data-checked]. 후처리로 값 검증.
                .addAttributes("ul", "class").addAttributes("li", "class", "data-checked")
                // 링크. data-internal 은 내부링크 마커(값 없음, XSS 무관) — 편집 재로드 식별용(M10).
                .addTags("a").addAttributes("a", "href", "title", "target", "rel", "class", "data-internal")
                // 이미지.
                .addTags("img").addAttributes("img", "src", "alt", "width", "height", "loading")
                // 표 태그군.
                .addTags("table", "thead", "tbody", "tr", "th", "td")
                .addAttributes("th", "colspan", "rowspan").addAttributes("td", "colspan", "rowspan")
                // 커스텀 노드 래퍼. figcaption(M13)은 텍스트 캡션만 — 속성 미허용(class/data-* 등 전부 탈락).
                // data-media-id 도 미허용이라 발행 시 figure 에서 자동 제거된다(D2 — 공개 HTML 미노출).
                .addTags("div", "figure", "figcaption")
                .addAttributes("div", "class").addAttributes("figure", "class")
                // 임베드.
                .addTags("iframe")
                .addAttributes("iframe", "src", "width", "height", "allow", "allowfullscreen", "frameborder")
                // 자사 상대경로 보존(절대화 방지). 프로토콜 허용은 후처리에서 명시 검사한다.
                .preserveRelativeLinks(true);
    }

    /**
     * raw-html 블록(M25) 관대 살균 Safelist — 관리자 자유 HTML/CSS 용. {@link Safelist#relaxed()} 에
     * 시맨틱/디자인 태그와 {@code style}/{@code class} 속성을 추가한다(id 는 DOM clobbering 방지로 제외). <b>핵심 불변</b>:
     * {@code <script>}/{@code <style>} 태그·{@code on*} 핸들러·{@code javascript:} 프로토콜은 relaxed 에
     * 없으므로 어느 경우에도 제거된다(JS 차단). {@code iframe} 도 미포함(임베드는 전용 노드로) —
     * raw 블록은 HTML/CSS 표현만 허용한다.
     */
    private Safelist relaxedSafelist() {
        return Safelist.relaxed()
                .addTags("figure", "figcaption", "section", "article", "header", "footer",
                        "aside", "details", "summary", "hr", "span", "div", "button", "s", "mark")
                .addAttributes(":all", "class", "style")
                // img src·a href 의 protocol 제약을 풀어 자사 상대경로(/uploads)·기타를 일단 통과시킨다 —
                // 호스트/프로토콜 권위 검증은 applyImagePolicy/applyLinkPolicy 가 일괄 수행한다(본문과 동일).
                // (relaxed 기본은 http/https 만 허용해 /uploads 상대경로 img 가 제거되는 문제를 푼다.)
                .removeProtocols("img", "src", "http", "https", "ftp")
                .removeProtocols("a", "href", "ftp", "http", "https", "mailto")
                .preserveRelativeLinks(true);
    }

    /**
     * raw-html 블록을 본문에서 분리한다(M25) — 각 {@code div.raw-html} 내부를 {@link #relaxedSafelist} 로
     * 살균해 보관하고, 내부를 영숫자 마커 텍스트로 치환한다(본문 엄격 살균이 마커를 그대로 보존하도록).
     * 반환 맵: 마커 → 관대 살균된 raw HTML. 블록이 없으면 빈 맵.
     */
    private Map<String, String> extractRawHtmlBlocks(Document dirty) {
        Map<String, String> slots = new LinkedHashMap<>();
        int idx = 0;
        for (Element raw : dirty.select("div.raw-html")) {
            // 관대 살균 후, 본문과 동일한 자원 정책을 raw 내부에도 적용한다 — 외부 img 호스트 화이트리스트·
            // target=_blank rel 강제(applyImagePolicy/applyLinkPolicy 재사용) + CSS 인젝션 차단
            // (전체화면 오버레이·외부 url() 비콘·레거시 표현식 — sanitizeRawStyles).
            Document inner = Jsoup.parseBodyFragment(Jsoup.clean(raw.html(), "", relaxedSafelist()));
            applyImagePolicy(inner);
            applyLinkPolicy(inner);
            sanitizeRawStyles(inner);
            inner.outputSettings().prettyPrint(false);
            String marker = "rawhtmlslot" + idx + "marker";
            slots.put(marker, inner.body().html());
            raw.text(marker);
            idx++;
        }
        return slots;
    }

    /**
     * {@link #extractRawHtmlBlocks} 로 분리한 raw-html 블록을 복원한다 — 엄격 살균을 통과한
     * {@code div.raw-html} 의 마커 텍스트를 관대 살균된 raw HTML 로 되돌린다. 엄격 살균이 컨테이너를
     * 제거했거나 마커가 변형됐으면(매칭 실패) 복원하지 않는다(빈 컨테이너로 남음 — 안전).
     */
    private void restoreRawHtmlBlocks(Document clean, Map<String, String> slots) {
        if (slots.isEmpty()) {
            return;
        }
        for (Element raw : clean.select("div.raw-html")) {
            String content = slots.get(raw.text().trim());
            if (content != null) {
                raw.html(content);
            }
        }
    }

    /** raw-html 블록 style 값에서 url(...) 인자 추출용. 작은/큰따옴표 선택적. */
    private static final Pattern CSS_URL =
            Pattern.compile("url\\(\\s*['\"]?([^'\")]+)['\"]?\\s*\\)", Pattern.CASE_INSENSITIVE);

    /**
     * raw-html 블록 CSS 정제(M25 보안) — 모든 {@code [style]} 의 각 선언에서 위험 항목을 제거한다:
     * 흐름을 이탈하는 포지셔닝({@code position:fixed|absolute|sticky}·{@code z-index} — 전체화면
     * 오버레이/클릭재킹), 외부 {@code url()}(자사 {@code /uploads/}·허용 이미지 호스트 외 — 방문자 IP
     * 비콘/이미지 화이트리스트 우회), 레거시 인젝션({@code expression()}/{@code behavior}/{@code -moz-binding}).
     * 정제 후 빈 style 은 속성째 제거한다. (JS 자체는 relaxedSafelist 가 이미 차단 — 여기선 CSS 한정.)
     */
    private void sanitizeRawStyles(Document doc) {
        for (Element el : doc.select("[style]")) {
            String safe = filterRawStyle(el.attr("style"));
            if (safe.isEmpty()) {
                el.removeAttr("style");
            } else {
                el.attr("style", safe);
            }
        }
    }

    /** style 선언 문자열에서 위험 선언을 제거하고 안전한 선언만 재조립한다(빈 결과면 ""). */
    private String filterRawStyle(String style) {
        StringBuilder kept = new StringBuilder();
        for (String decl : style.split(";")) {
            int colon = decl.indexOf(':');
            if (colon < 0) {
                continue;
            }
            String prop = decl.substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String value = decl.substring(colon + 1).trim();
            if (prop.isEmpty() || value.isEmpty()) {
                continue;
            }
            String lower = value.toLowerCase(Locale.ROOT);
            if (prop.equals("position")
                    && (lower.contains("fixed") || lower.contains("absolute") || lower.contains("sticky"))) {
                continue;
            }
            if (prop.equals("z-index") || prop.equals("behavior") || prop.equals("-moz-binding")) {
                continue;
            }
            if (lower.contains("expression(")) {
                continue;
            }
            if (lower.contains("url(") && !cssUrlsAllowed(value)) {
                continue;
            }
            kept.append(prop).append(": ").append(value).append("; ");
        }
        return kept.toString().trim();
    }

    /** style 값의 모든 url(...) 인자가 자사 업로드/허용 이미지 호스트인지(이미지 src 정책과 동일 기준). */
    private boolean cssUrlsAllowed(String value) {
        Matcher m = CSS_URL.matcher(value);
        while (m.find()) {
            if (!isAllowedImageSrc(m.group(1).trim())) {
                return false;
            }
        }
        return true;
    }

    /** {@code a} 정책 — href 는 http/https/mailto 만, {@code target=_blank} 시 rel 강제. 그 외 href 는 링크 해제. */
    private void applyLinkPolicy(Document doc) {
        for (Element a : doc.select("a")) {
            String href = a.attr("href").trim();
            if (!isAllowedLinkHref(href)) {
                a.removeAttr("href");
                a.removeAttr("target");
                a.removeAttr("rel");
                continue;
            }
            // target=_blank 은 tabnabbing 차단 위해 noopener/noreferrer 강제.
            // 관리자가 선택한 nofollow(rel 에 포함)는 덮어쓰지 않고 보존한다(광고·제휴 링크·버튼).
            if ("_blank".equalsIgnoreCase(a.attr("target"))) {
                boolean nofollow = a.attr("rel").toLowerCase().contains("nofollow");
                a.attr("rel", nofollow ? "noopener noreferrer nofollow" : "noopener noreferrer");
            }
        }
    }

    /** {@code img} 정책 — 자사 {@code /uploads/} 상대경로 또는 허용 도메인만. 그 외는 노드 제거. */
    private void applyImagePolicy(Document doc) {
        for (Element img : doc.select("img")) {
            String src = img.attr("src").trim();
            if (!isAllowedImageSrc(src)) {
                img.remove();
            }
        }
    }

    /** {@code iframe} 정책 — src 호스트가 화이트리스트에 없으면 노드 제거. */
    private void applyIframePolicy(Document doc) {
        for (Element iframe : doc.select("iframe")) {
            String src = iframe.attr("src").trim();
            if (!isAllowedIframeSrc(src)) {
                iframe.remove();
            }
        }
    }

    /**
     * 커스텀 노드 class 화이트리스트(§6.4) — {@code a/div/figure} 의 class 를 허용값만 남긴다.
     * 허용 외 class 만 가진 노드는 class 속성을 제거(노드 자체는 유지 — 텍스트 보존). 일반 텍스트 태그는
     * class 를 애초에 Safelist 가 통과시키지 않는다.
     */
    private void applyCustomNodeClassPolicy(Document doc) {
        filterClasses(doc, "a", ALLOWED_A_CLASSES);
        filterClasses(doc, "div", ALLOWED_DIV_CLASSES);
        filterClasses(doc, "figure", ALLOWED_FIGURE_CLASSES);
        filterClasses(doc, "ul", ALLOWED_UL_CLASSES);
        filterClasses(doc, "li", ALLOWED_LI_CLASSES);
    }

    private void filterClasses(Document doc, String tag, Set<String> allowed) {
        for (Element el : doc.select(tag)) {
            if (!el.hasAttr("class")) {
                continue;
            }
            List<String> kept = el.classNames().stream()
                    .filter(allowed::contains)
                    .toList();
            if (kept.isEmpty()) {
                el.removeAttr("class");
            } else {
                el.attr("class", String.join(" ", kept));
            }
        }
    }

    /**
     * 정렬 style 정책(M12) — {@code p/h2/h3/h4} 의 {@code style} 에서 {@code text-align} 선언만,
     * 그것도 값이 {@link #ALLOWED_TEXT_ALIGN_VALUES} 일 때만 보존한다. 그 외 모든 선언(다른 속성·다른 값,
     * {@code url()}/{@code javascript:}/{@code expression()} 등 CSS 인젝션 포함)은 제거하고, 결과가
     * 비면 {@code style} 속성 자체를 제거한다. Safelist 가 style 을 일단 통과시키므로 여기서 강제 정제한다.
     */
    private void applyAlignStylePolicy(Document doc) {
        for (String tag : ALIGNABLE_TAGS) {
            for (Element el : doc.select(tag)) {
                if (!el.hasAttr("style")) {
                    continue;
                }
                String safe = sanitizeAlignStyle(el.attr("style"));
                if (safe.isEmpty()) {
                    el.removeAttr("style");
                } else {
                    el.attr("style", safe);
                }
            }
        }
    }

    /**
     * style 선언 문자열에서 허용값을 가진 {@code text-align} 선언 하나만 남겨 정규화한다(없으면 빈 문자열).
     * 세미콜론으로 선언을 분리해 각 선언의 속성명/값만 보고, 단순 {@code text-align: <허용값>} 패턴만 통과시킨다.
     * 따라서 {@code text-align:right;position:fixed} 는 text-align 만, {@code text-align:url(...)} 등은 전부 탈락한다.
     */
    private String sanitizeAlignStyle(String style) {
        for (String decl : style.split(";")) {
            int colon = decl.indexOf(':');
            if (colon < 0) {
                continue;
            }
            String prop = decl.substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String value = decl.substring(colon + 1).trim().toLowerCase(Locale.ROOT);
            if ("text-align".equals(prop) && ALLOWED_TEXT_ALIGN_VALUES.contains(value)) {
                return "text-align:" + value;
            }
        }
        return "";
    }

    /**
     * 체크박스 목록 정책(M12) — TipTap taskList 마크업 정제. class 화이트리스트는
     * {@link #applyCustomNodeClassPolicy} 의 {@code ul/li} filterClasses 가 이미 처리했고,
     * 여기선 {@code data-checked} 를 정제한다: <b>task-item li 에만</b> 의미가 있으므로, task-item 이
     * 아닌 일반 {@code li} 의 {@code data-checked} 는 무조건 제거하고(B1 — 범위 한정), task-item 에서는
     * 값이 {@code true|false} 일 때만 <b>소문자로 재기록</b>(B2 — {@code TRUE}→{@code true} 정규화로 공개
     * CSS {@code li.task-item[data-checked="true"]} 정합), 그 외 값은 속성 제거한다.
     * {@code input/label/span} 은 Safelist 비허용이라 본문에서 자동 제거된다(발행 본문에 input 미포함 = 보안).
     */
    private void applyTaskListPolicy(Document doc) {
        for (Element li : doc.select("li")) {
            if (!li.hasAttr("data-checked")) {
                continue;
            }
            // task-item 이 아닌 li 의 data-checked 는 의미 없음 — 제거.
            if (!li.classNames().contains("task-item")) {
                li.removeAttr("data-checked");
                continue;
            }
            String value = li.attr("data-checked").trim().toLowerCase(Locale.ROOT);
            if ("true".equals(value) || "false".equals(value)) {
                li.attr("data-checked", value);
            } else {
                li.removeAttr("data-checked");
            }
        }
    }

    private boolean isAllowedLinkHref(String href) {
        if (href.isEmpty()) {
            return false;
        }
        String lower = href.toLowerCase(Locale.ROOT);
        // 자사 상대경로(앵커·루트 상대)는 허용.
        if (href.startsWith("/") || href.startsWith("#")) {
            return true;
        }
        return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("mailto:");
    }

    private boolean isAllowedImageSrc(String src) {
        if (src.isEmpty()) {
            return false;
        }
        // 자사 업로드 상대경로.
        if (src.startsWith("/uploads/")) {
            return true;
        }
        String host = hostOf(src);
        return host != null && ALLOWED_IMG_HOSTS.contains(host);
    }

    private boolean isAllowedIframeSrc(String src) {
        String host = hostOf(src);
        return host != null && ALLOWED_IFRAME_HOSTS.contains(host);
    }

    /**
     * 절대 http/https URL 의 호스트(소문자)를 추출한다. 비절대·비http(s)·파싱 실패는 {@code null}.
     * {@code javascript:}/{@code data:} 등 위험 스킴은 http(s) 가 아니므로 자동 차단된다.
     */
    private String hostOf(String url) {
        String lower = url.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            return null;
        }
        try {
            String host = java.net.URI.create(url).getHost();
            return host == null ? null : host.toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
