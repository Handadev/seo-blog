package com.wowinfo.service.referrer;

import com.wowinfo.domain.enums.ReferrerSource;
import com.wowinfo.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mockito;
import reactor.core.publisher.Flux;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * {@link ReferrerClassifier} 단위 테스트 (M26 §6) — 정규화·분류표·링크셰이더·android-app·악성 입력·상한.
 * <p>
 * DB 는 모킹한다(부팅 복원 경로만 사용). 시계는 고정 {@link Clock} 으로 주입해 상한 롤오버를 결정적으로 만든다.
 */
class ReferrerClassifierTest {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final String SITE_URL = "https://wow-infos.com";

    private PostRepository postRepository;

    @BeforeEach
    void setUp() {
        postRepository = Mockito.mock(PostRepository.class);
        Mockito.when(postRepository.findReferrerHosts(Mockito.any())).thenReturn(Flux.empty());
    }

    private ReferrerClassifier classifier() {
        return classifier(SITE_URL, kstClock("2026-07-17T12:00:00"));
    }

    private ReferrerClassifier classifier(String siteUrl, Clock clock) {
        return new ReferrerClassifier(postRepository, siteUrl, clock);
    }

    /** KST 로컬 시각 문자열 → 고정 Clock. */
    private static Clock kstClock(String kstLocalDateTime) {
        return Clock.fixed(LocalDate.parse(kstLocalDateTime.substring(0, 10))
                .atTime(Integer.parseInt(kstLocalDateTime.substring(11, 13)),
                        Integer.parseInt(kstLocalDateTime.substring(14, 16)),
                        Integer.parseInt(kstLocalDateTime.substring(17, 19)))
                .atZone(KST).toInstant(), KST);
    }

    // ── 정규화 ──────────────────────────────────────────────

    @Nested
    @DisplayName("정규화")
    class Normalization {

        @ParameterizedTest(name = "{0} → {1}")
        @CsvSource({
                // 포트 제거
                "https://clien.net:8443/board,          clien.net",
                // 소문자화
                "https://CLIEN.NET/board,               clien.net",
                "https://Clien.Net/board,               clien.net",
                // 선행 www. 제거
                "https://www.clien.net/board,           clien.net",
                "https://WWW.clien.net/board,           clien.net",
                // www 는 선행만 — 도메인 내부의 www 는 건드리지 않는다
                "https://wwwx.clien.net/board,          wwwx.clien.net",
                // FQDN 후행 점 제거(같은 호스트가 두 행으로 갈리지 않도록)
                "https://clien.net./board,              clien.net",
                // 경로·쿼리·프래그먼트는 버린다(M26-D11 호스트만 저장)
                "https://clien.net/a/b?q=1#frag,        clien.net",
                // http 도 허용
                "http://clien.net/,                     clien.net",
        })
        void normalizesHost(String raw, String expectedHost) {
            assertEquals(expectedHost, classifier().classify(raw).host());
        }

        @ParameterizedTest(name = "모바일 {0} → {1}")
        @CsvSource({
                "https://m.search.naver.com/search.naver?query=x, search.naver.com",
                "https://m.search.daum.net/search?q=x,            search.daum.net",
                "https://m.blog.naver.com/someblog,               blog.naver.com",
                "https://m.cafe.naver.com/somecafe,               cafe.naver.com",
                "https://m.facebook.com/story,                    facebook.com",
        })
        void normalizesMobileSubdomains(String raw, String expectedHost) {
            assertEquals(expectedHost, classifier().classify(raw).host());
        }
    }

    // ── 링크 셰이더 ─────────────────────────────────────────

    @Nested
    @DisplayName("링크 셰이더 접기")
    class LinkShaders {

        @ParameterizedTest(name = "{0} → {1}")
        @CsvSource({
                "https://t.co/abc123,             x.com",
                "https://lnkd.in/abc123,          linkedin.com",
                "https://l.facebook.com/l.php,    facebook.com",
                "https://lm.facebook.com/l.php,   facebook.com",
                "https://l.instagram.com/,        instagram.com",
                "https://out.reddit.com/r/x,      reddit.com",
                // 리브랜딩 전후가 두 줄로 갈리지 않도록 twitter 계열도 x.com 으로 접는다
                "https://twitter.com/user/status, x.com",
                "https://mobile.twitter.com/user, x.com",
                // www 제거 후에도 셰이더가 걸린다(정규화 순서 회귀 가드)
                "https://www.twitter.com/user,    x.com",
        })
        void foldsToOriginPlatform(String raw, String expectedHost) {
            assertEquals(expectedHost, classifier().classify(raw).host());
        }

        @Test
        @DisplayName("셰이더로 접힌 뒤 원 플랫폼의 source 로 분류된다")
        void foldedHostGetsPlatformSource() {
            // t.co 자체는 allowlist 에 없지만 x.com 으로 접힌 뒤 SOCIAL 이 된다.
            assertEquals(ReferrerSource.SOCIAL, classifier().classify("https://t.co/abc").source());
        }
    }

    // ── 분류표(§4.3) ────────────────────────────────────────

    @Nested
    @DisplayName("분류표")
    class Classification {

        @ParameterizedTest(name = "{0} → SEARCH")
        @ValueSource(strings = {
                "https://www.google.com/search?q=x",
                "https://google.co.kr/search?q=x",
                "https://images.google.com/",
                "https://search.naver.com/search.naver",
                "https://search.daum.net/search",
                "https://www.bing.com/search",
                "https://duckduckgo.com/",
                "https://search.yahoo.co.jp/search",
        })
        void search(String raw) {
            assertEquals(ReferrerSource.SEARCH, classifier().classify(raw).source());
        }

        @ParameterizedTest(name = "{0} → SOCIAL")
        @ValueSource(strings = {
                "https://www.facebook.com/post",
                "https://instagram.com/p/x",
                "https://x.com/user/status/1",
                "https://t.co/abc",
                "https://www.threads.net/@user",
                "https://www.linkedin.com/feed",
                "https://band.us/band/1",
                "https://kakao.com/",
                "https://story.kakao.com/x",
                "https://blog.naver.com/someblog",
                "https://cafe.naver.com/somecafe",
                "https://youtube.com/watch",      // 웹 유입도 SOCIAL (L-3)
                "https://www.youtube.com/watch",  // www 정규화 후 youtube.com
        })
        void social(String raw) {
            assertEquals(ReferrerSource.SOCIAL, classifier().classify(raw).source());
        }

        @ParameterizedTest(name = "{0} → REFERRAL")
        @ValueSource(strings = {
                "https://clien.net/service/board",
                "https://news.ycombinator.com/item?id=1",
                "https://www.dcinside.com/",
                "https://naver.com/",             // 네이버 메인은 검색결과가 아니다
        })
        void referral(String raw) {
            assertEquals(ReferrerSource.REFERRAL, classifier().classify(raw).source());
        }

        @Test
        @DisplayName("자기 도메인 → (internal)/INTERNAL")
        void internal() {
            Referrer r = classifier().classify("https://wow-infos.com/posts/some-slug");
            assertEquals(ReferrerClassifier.BUCKET_INTERNAL, r.host());
            assertEquals(ReferrerSource.INTERNAL, r.source());
        }

        @Test
        @DisplayName("자기 도메인 www 변형도 internal (정규화가 선행)")
        void internalWithWww() {
            assertEquals(ReferrerSource.INTERNAL,
                    classifier().classify("https://www.wow-infos.com/posts/x").source());
        }

        @Test
        @DisplayName("SITE_URL 미설정이면 자기 도메인 판정만 꺼지고 나머지는 정상 (fail-open)")
        void selfHostDisabledWhenSiteUrlMissing() {
            ReferrerClassifier c = classifier("", kstClock("2026-07-17T12:00:00"));
            // 자기 도메인이 internal 로 안 잡히는 대신 REFERRAL — 조회 기록 자체는 깨지지 않는다.
            assertEquals(ReferrerSource.REFERRAL, c.classify("https://wow-infos.com/posts/x").source());
            assertEquals(ReferrerSource.SEARCH, c.classify("https://google.com/search").source());
        }

        @Test
        @DisplayName("멀티브랜드 — SITE_URL 이 다르면 internal 판정 대상도 달라진다(하드코딩 금지 회귀 가드)")
        void selfHostFollowsConfiguredSiteUrl() {
            ReferrerClassifier brand2 = classifier("https://brand2.com", kstClock("2026-07-17T12:00:00"));
            assertEquals(ReferrerSource.INTERNAL, brand2.classify("https://brand2.com/posts/x").source());
            assertEquals(ReferrerSource.REFERRAL, brand2.classify("https://wow-infos.com/posts/x").source());
        }
    }

    /**
     * SITE_URL 과 referrer 는 <b>같은 정규화</b>를 타야 한다. 한쪽만 정규화하면 www·포트·대문자 변형에서
     * 자기 도메인이 INTERNAL 로 안 잡히고 자기 사이트가 REFERRAL 호스트로 통계에 뜬다.
     * www 서브도메인은 cloudflared ingress 에 실제로 등록돼 있어 이 경로는 가정이 아니라 실 트래픽이다.
     */
    @Nested
    @DisplayName("자기 도메인 정규화 대칭성")
    class SelfHostNormalizationSymmetry {

        @ParameterizedTest(name = "SITE_URL={0} · referrer={1} → INTERNAL")
        @CsvSource({
                // SITE_URL 은 표준형인데 referrer 가 변형으로 오는 경우
                "https://wow-infos.com,      https://www.wow-infos.com/posts/x",
                "https://wow-infos.com,      https://WOW-INFOS.COM/posts/x",
                "https://wow-infos.com,      https://wow-infos.com:443/posts/x",
                "https://wow-infos.com,      https://wow-infos.com./posts/x",
                // SITE_URL 이 변형인데 referrer 가 표준형으로 오는 경우(운영자가 www 로 설정)
                "https://www.wow-infos.com,  https://wow-infos.com/posts/x",
                "https://www.wow-infos.com,  https://www.wow-infos.com/posts/x",
                // SITE_URL 에 경로·끝슬래시·대문자·포트가 섞인 경우
                "https://wow-infos.com/,     https://wow-infos.com/posts/x",
                "https://WOW-INFOS.com,      https://wow-infos.com/posts/x",
                "https://wow-infos.com:8443, https://wow-infos.com/posts/x",
                "http://wow-infos.com,       https://wow-infos.com/posts/x",
        })
        void bothSidesNormalizeIdentically(String siteUrl, String referrer) {
            ReferrerClassifier c = classifier(siteUrl, kstClock("2026-07-17T12:00:00"));
            Referrer r = c.classify(referrer);
            assertEquals(ReferrerSource.INTERNAL, r.source(),
                    "자기 도메인이 INTERNAL 로 안 잡혔다 — SITE_URL 과 referrer 정규화가 어긋났다");
            assertEquals(ReferrerClassifier.BUCKET_INTERNAL, r.host());
        }

        @Test
        @DisplayName("다른 서브도메인은 internal 이 아니다 — www 만 제거 대상")
        void otherSubdomainsAreNotInternal() {
            ReferrerClassifier c = classifier();
            assertEquals(ReferrerSource.REFERRAL, c.classify("https://cdn.wow-infos.com/x").source());
            assertEquals(ReferrerSource.REFERRAL, c.classify("https://wow-infos.com.evil.com/x").source());
        }

        @ParameterizedTest(name = "깨진 SITE_URL={0} 은 미설정과 동일 취급 · 부팅 무영향")
        @ValueSource(strings = {"not a url", "javascript:alert(1)", "://", "wow-infos.com", "   "})
        void malformedSiteUrlBehavesLikeUnset(String siteUrl) {
            // 생성 자체가 예외를 던지면 부팅이 깨진다 — 조용히 판정만 비활성돼야 한다.
            ReferrerClassifier c = classifier(siteUrl, kstClock("2026-07-17T12:00:00"));
            assertEquals(ReferrerSource.REFERRAL, c.classify("https://wow-infos.com/posts/x").source());
            assertEquals(ReferrerSource.SEARCH, c.classify("https://google.com/search").source());
        }
    }

    // ── android-app:// ──────────────────────────────────────

    @Nested
    @DisplayName("android-app:// 스킴")
    class AndroidApp {

        @ParameterizedTest(name = "{0} → {1}/{2}")
        @CsvSource({
                "android-app://com.google.android.googlequicksearchbox, google.com,       SEARCH",
                "android-app://com.nhn.android.search,                  search.naver.com, SEARCH",
                "android-app://net.daum.android.daum,                   search.daum.net,  SEARCH",
                "android-app://com.nhn.android.blog,                    blog.naver.com,   SOCIAL",
                "android-app://com.nhn.android.navercafe,               cafe.naver.com,   SOCIAL",
                "android-app://com.kakao.talk,                          kakao.com,        SOCIAL",
                "android-app://com.facebook.katana,                     facebook.com,     SOCIAL",
                "android-app://com.instagram.android,                   instagram.com,    SOCIAL",
                "android-app://com.twitter.android,                     x.com,            SOCIAL",
                "android-app://com.google.android.youtube,              youtube.com,      SOCIAL",
                // 경로가 붙어도 패키지만 뽑는다
                "android-app://com.kakao.talk/https/example.com,        kakao.com,        SOCIAL",
        })
        void mapsKnownPackages(String raw, String expectedHost, ReferrerSource expectedSource) {
            Referrer r = classifier().classify(raw);
            assertEquals(expectedHost, r.host());
            assertEquals(expectedSource, r.source());
        }

        @Test
        @DisplayName("미등록 패키지는 (direct)")
        void unknownPackageIsDirect() {
            assertSame(Referrer.DIRECT, classifier().classify("android-app://com.unknown.app"));
        }

        @Test
        @DisplayName("한국 인앱 트래픽 회귀 가드 — 네이버앱이 (direct) 로 뭉개지지 않는다")
        void naverAppIsNotDirect() {
            Referrer r = classifier().classify("android-app://com.nhn.android.search");
            assertNotEquals(ReferrerClassifier.BUCKET_DIRECT, r.host());
        }
    }

    // ── 악성/비정상 입력 ────────────────────────────────────

    @Nested
    @DisplayName("악성·비정상 입력은 전부 (direct)")
    class MaliciousInput {

        @ParameterizedTest
        @NullAndEmptySource
        @ValueSource(strings = {
                "   ",
                // 문서 referrer 가 될 수 없는 스킴
                "javascript:alert(1)",
                "javascript:alert(document.cookie)",
                "data:text/html,<script>alert(1)</script>",
                "file:///etc/passwd",
                "ftp://example.com/x",
                "chrome-extension://abcdef/page.html",
                // 스킴 없음·상대 URL
                "clien.net",
                "//clien.net/board",
                "/posts/x",
                // 파싱 불가
                "not a url",
                "https://",
                "http://[malformed",
                // 호스트명 문법 위반
                "https://exa mple.com/",
                "https://under_score.com/",
                "https://-leadinghyphen.com/",
                "https://double..dot.com/",
                // 비ASCII(URI.getHost 가 null) — punycode 만 유효 호스트
                "https://한글도메인.com/",
                // 제어문자 주입 시도
                "https://example.com\r\nX-Injected: 1",
                "https://exam ple.com/",
        })
        void fallsBackToDirect(String raw) {
            assertSame(Referrer.DIRECT, classifier().classify(raw));
        }

        @Test
        @DisplayName("120자 초과 호스트는 폐기 — referrer_daily.host VARCHAR(120) 초과 저장 시도 차단")
        void oversizedHostIsDiscarded() {
            // 라벨을 이어붙여 호스트명 문법은 유효하되 전체 길이만 상한을 넘긴다 — 탈락 사유를 길이로 고정.
            String longHost = "a".repeat(60) + "." + "b".repeat(60) + ".c"; // 60+1+60+2 = 123자
            assertEquals(123, longHost.length());
            assertSame(Referrer.DIRECT, classifier().classify("https://" + longHost + "/"));
        }

        @Test
        @DisplayName("정확히 120자 호스트는 통과(경계값)")
        void exactly120CharHostIsAccepted() {
            String longHost = "a".repeat(59) + "." + "b".repeat(60); // 59 + 1 + 60 = 120
            assertEquals(120, longHost.length());
            Referrer r = classifier().classify("https://" + longHost + "/");
            assertEquals(longHost, r.host());
            assertEquals(ReferrerSource.REFERRAL, r.source());
        }

        @Test
        @DisplayName("비정상적으로 긴 입력은 파서에 넣지 않고 폐기")
        void absurdlyLongInputIsDiscarded() {
            assertSame(Referrer.DIRECT, classifier().classify("https://example.com/" + "a".repeat(4000)));
        }
    }

    // ── 일일 고유 호스트 상한(M26-D5) ───────────────────────

    @Nested
    @DisplayName("일일 고유 호스트 상한")
    class DailyHostCap {

        @Test
        @DisplayName("상한 도달 후 신규 호스트는 (other)/REFERRAL 로 접힌다")
        void overCapFoldsToOther() {
            ReferrerClassifier c = classifier();
            for (int i = 0; i < ReferrerClassifier.MAX_DAILY_HOSTS; i++) {
                Referrer r = c.classify("https://host" + i + ".example/");
                assertEquals("host" + i + ".example", r.host());
            }
            Referrer overflow = c.classify("https://one-too-many.example/");
            assertEquals(ReferrerClassifier.BUCKET_OTHER, overflow.host());
            assertEquals(ReferrerSource.REFERRAL, overflow.source());
        }

        @Test
        @DisplayName("상한 도달 후에도 이미 승인된 호스트는 계속 자기 이름으로 기록된다")
        void alreadyAdmittedHostSurvivesCap() {
            ReferrerClassifier c = classifier();
            for (int i = 0; i < ReferrerClassifier.MAX_DAILY_HOSTS; i++) {
                c.classify("https://host" + i + ".example/");
            }
            assertEquals(ReferrerClassifier.BUCKET_OTHER, c.classify("https://new.example/").host());
            assertEquals("host0.example", c.classify("https://host0.example/").host());
        }

        @Test
        @DisplayName("상한은 REFERRAL 에만 — 검색·SNS 유입은 상한에 밀려나지 않는다")
        void allowlistHostsAreExemptFromCap() {
            // 공격자가 쓰레기 호스트로 집합을 채워도 정상 검색 유입이 (other) 로 오염되면 안 된다.
            ReferrerClassifier c = classifier();
            for (int i = 0; i < ReferrerClassifier.MAX_DAILY_HOSTS + 50; i++) {
                c.classify("https://junk" + i + ".example/");
            }
            Referrer google = c.classify("https://www.google.com/search?q=x");
            assertEquals("google.com", google.host());
            assertEquals(ReferrerSource.SEARCH, google.source());

            Referrer self = c.classify("https://wow-infos.com/posts/x");
            assertEquals(ReferrerClassifier.BUCKET_INTERNAL, self.host());
        }

        /**
         * M26-D5 핵심 불변식: <b>어떤 분류 경로도 고유 host 를 무제한 생성해선 안 된다.</b>
         * <p>
         * referrer 는 클라이언트가 지어낸 문자열이고 DNS 를 확인하지 않는다. 상한 면제를 패턴 규칙
         * ({@code startsWith("google.")}·{@code endsWith(".google.com")} 류)으로 넓히면 공격자가 존재하지도
         * 않는 위장 호스트를 무한히 만들어 면제 경로로 흘려보낼 수 있다 — 그러면 {@code referrer_daily} 가
         * unbounded 가 되어 하이브리드 구조(M26-D2)의 "양쪽 다 구조적으로 bounded" 근거가 통째로 무너진다.
         */
        @ParameterizedTest(name = "위장 호스트 {0} 를 3000회 밀어넣어도 고유 host 는 bounded")
        @ValueSource(strings = {
                "https://google.attacker%d.com/",     // startsWith("google.") 우회
                "https://fake%d.google.com/",         // endsWith(".google.com") 우회
                "https://fake%d.kakao.com/",          // endsWith(".kakao.com") 우회
                "https://search.yahoo.attacker%d.com/", // startsWith("search.yahoo.") 우회
                "https://junk%d.example/",            // 대조군 — 원래 상한이 걸리는 경로
        })
        void noClassificationPathCanCreateUnboundedHosts(String template) {
            ReferrerClassifier c = classifier();
            Set<String> distinct = new java.util.HashSet<>();
            for (int i = 0; i < 3000; i++) {
                distinct.add(c.classify(String.format(template, i)).host());
            }
            // 상한 500 + (other) 버킷 1 = 501 이 이론적 최대. 접기 경로면 훨씬 적다(1~2).
            assertTrue(distinct.size() <= ReferrerClassifier.MAX_DAILY_HOSTS + 1,
                    "고유 host 가 상한을 넘었다 — 분류 경로가 unbounded 다. template=" + template
                            + " distinct=" + distinct.size());
        }

        @ParameterizedTest(name = "위장 호스트 {0} 는 SEARCH/SOCIAL 로 분류되지 않는다")
        @ValueSource(strings = {
                "https://google.attacker.com/",
                "https://google.evil.co.kr/",
                "https://search.yahoo.attacker.com/",
                "https://notgoogle.com/",
        })
        void spoofedHostsAreNotClassifiedAsSearchOrSocial(String raw) {
            ReferrerSource source = classifier().classify(raw).source();
            assertEquals(ReferrerSource.REFERRAL, source,
                    "위장 호스트가 " + source + " 로 분류됐다 — searchShare 가 오염된다");
        }

        @Test
        @DisplayName("위장 서브도메인은 대표 호스트로 접혀 카디널리티를 만들지 않는다")
        void spoofedSubdomainsFoldToParent() {
            ReferrerClassifier c = classifier();
            // fake<n>.google.com 은 전부 google.com 한 행으로 접힌다(무한 → 1).
            assertEquals("google.com", c.classify("https://fake1.google.com/").host());
            assertEquals("google.com", c.classify("https://fake2.google.com/").host());
            assertEquals("kakao.com", c.classify("https://fake1.kakao.com/").host());
        }

        @ParameterizedTest(name = "정상 호스트 {0} 는 여전히 {1}/{2}")
        @CsvSource({
                "https://google.com/search,          google.com,       SEARCH",
                "https://www.google.com/search,      google.com,       SEARCH",
                "https://google.co.kr/search,        google.co.kr,     SEARCH",
                "https://news.google.com/,           google.com,       SEARCH",
                "https://search.naver.com/search,    search.naver.com, SEARCH",
                "https://search.yahoo.com/search,    search.yahoo.com, SEARCH",
                "https://pf.kakao.com/x,             kakao.com,        SOCIAL",
                "https://kakao.com/,                 kakao.com,        SOCIAL",
        })
        void legitimateHostsStillClassifyCorrectly(String raw, String expectedHost, ReferrerSource expected) {
            Referrer r = classifier().classify(raw);
            assertEquals(expectedHost, r.host());
            assertEquals(expected, r.source());
        }

        @Test
        @DisplayName("KST 자정 롤오버 — 새 날은 상한을 처음부터 다시 쓴다")
        void capResetsAtKstMidnight() {
            // 하루치 상한을 소진한 시계
            Clock day1 = kstClock("2026-07-17T23:59:58");
            ReferrerClassifier c = classifier(SITE_URL, day1);
            for (int i = 0; i < ReferrerClassifier.MAX_DAILY_HOSTS; i++) {
                c.classify("https://host" + i + ".example/");
            }
            assertEquals(ReferrerClassifier.BUCKET_OTHER, c.classify("https://new.example/").host());

            // 같은 인스턴스의 시계만 다음날로 — 롤오버가 집합을 비운다.
            // (Clock 은 final 이라 새 인스턴스로 재현: 부팅 복원 없이 빈 집합에서 시작)
            ReferrerClassifier day2 = classifier(SITE_URL, kstClock("2026-07-18T00:00:30"));
            assertEquals("new.example", day2.classify("https://new.example/").host());
        }

        @Test
        @DisplayName("부팅 복원 — 당일 이미 기록된 호스트가 (other) 로 새지 않고 상한에도 반영된다")
        void restoresTodayHostsOnBoot() {
            LocalDate today = LocalDate.of(2026, 7, 17);
            List<String> stored = new java.util.ArrayList<>();
            for (int i = 0; i < ReferrerClassifier.MAX_DAILY_HOSTS; i++) {
                stored.add("stored" + i + ".example");
            }
            Mockito.when(postRepository.findReferrerHosts(today)).thenReturn(Flux.fromIterable(stored));

            ReferrerClassifier c = classifier();
            c.restoreTodayHosts();

            // 복원된 호스트는 그대로 자기 이름 유지
            assertEquals("stored0.example", c.classify("https://stored0.example/").host());
            // 복원분이 상한을 채웠으므로 신규 호스트는 (other) — 재시작으로 상한을 우회할 수 없다
            assertEquals(ReferrerClassifier.BUCKET_OTHER, c.classify("https://brand-new.example/").host());
        }

        @Test
        @DisplayName("부팅 복원 실패해도 분류는 계속된다 (fail-open)")
        void restoreFailureDoesNotBreakClassification() {
            Mockito.when(postRepository.findReferrerHosts(Mockito.any()))
                    .thenReturn(Flux.error(new IllegalStateException("DB down")));

            ReferrerClassifier c = classifier();
            c.restoreTodayHosts(); // 예외가 새어나오지 않아야 한다

            assertEquals("clien.net", c.classify("https://clien.net/board").host());
        }
    }

    @Test
    @DisplayName("괄호 버킷은 실제 호스트명과 충돌하지 않는다 — 호스트명 문법상 괄호가 불가능")
    void bracketBucketsCannotCollideWithRealHosts() {
        // "(direct)" 같은 문자열이 referrer 로 들어와도 호스트로 승격되지 않는다.
        assertSame(Referrer.DIRECT, classifier().classify("https://(direct)/"));
        assertSame(Referrer.DIRECT, classifier().classify("https://(other)/"));
        assertSame(Referrer.DIRECT, classifier().classify("(internal)"));
    }

    @Test
    @DisplayName("분류는 예외를 던지지 않는다 — 조회 기록이 referrer 때문에 실패하면 안 된다")
    void neverThrows() {
        ReferrerClassifier c = classifier();
        for (String raw : new String[] {null, "", "%%%", "https://%/", " ", "http://:80/",
                "https://.", "https://..", "android-app://", "android-app:///x"}) {
            Instant.now(); // 단언은 예외 미발생 자체
            c.classify(raw);
        }
    }
}
