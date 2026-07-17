package com.wowinfo.service.referrer;

import com.wowinfo.domain.enums.ReferrerSource;
import com.wowinfo.repository.PostRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * 유입 출처 분류 (M26, doc/design-m26-view-stats.md §4.3) — 원시 referrer 문자열 → {@link Referrer}.
 * <p>
 * <b>입력은 신뢰할 수 없다.</b> 값은 클라이언트가 {@code document.referrer} 를 읽어 {@code ?ref=} 로 명시
 * 전송한 것이라(§8-A) 위조가 자유롭다. 그래서 이 클래스는 파싱 성공만으로 값을 받아들이지 않고,
 * 정규화 → 호스트명 문법 검증 → 길이 상한 → 카디널리티 상한의 4중 게이트를 통과한 값만 내보낸다.
 * 어느 게이트든 실패하면 {@link #BUCKET_DIRECT} 로 떨어뜨린다(예외 없음 — 조회 기록이 referrer 때문에
 * 실패하면 안 된다).
 * <p>
 * <b>정규화 순서</b>(§4.3): URL 파싱 → host 추출 → 소문자 → 포트 제거 → 선행 {@code www.} 제거 →
 * 모바일 서브도메인 정규화 → 링크 셰이더 접기 → 호스트명 정규식 검증 → 120자 검사.
 * <p>
 * 산출 host 는 실제 호스트명 또는 괄호 버킷 3종이다. 괄호는 호스트명 문법상 불가능한 문자라
 * 실제 호스트와 절대 충돌하지 않는다.
 * <p>
 * <b>불변식 — 어떤 분류 경로도 고유 host 를 무제한 생성해선 안 된다</b>(M26-D5). 상한({@link #admit})
 * 면제는 <b>유한이 증명되는 정확 일치 allowlist</b>({@link #SEARCH_HOSTS}·{@link #SOCIAL_HOSTS})에만 허용된다.
 * 무한 집합을 매칭하는 패턴 규칙({@code startsWith}/{@code endsWith}/정규식)을 면제 경로에 두면 안 된다 —
 * referrer 는 위조 가능하고 DNS 를 확인하지 않으므로 공격자가 위장 호스트를 무한히 만들어 상한을 우회한다.
 * 서브도메인은 {@link #FOLD_PARENTS} 로 <b>유한한 대표 호스트에 접고</b>, 그 외 미등재 호스트는 REFERRAL 로
 * 떨어져 {@link #admit} 의 상한을 탄다. 이 불변식이 깨지면 {@code referrer_daily} 가 unbounded 가 되어
 * 하이브리드 구조(M26-D2)의 근거 자체가 무너진다.
 */
@Component
public class ReferrerClassifier {

    private static final Logger log = LoggerFactory.getLogger(ReferrerClassifier.class);

    /** 출처 정보 없음 — referrer 부재·파싱 실패·검증 실패의 공통 귀착지. */
    public static final String BUCKET_DIRECT = "(direct)";

    /** 자기 도메인에서의 유입(사이트 내 이동). 버리지 않고 기록한다(M26-D6 정합성 자체 검증). */
    public static final String BUCKET_INTERNAL = "(internal)";

    /** 일일 고유 호스트 상한 초과분(M26-D5) — long tail 을 한 행으로 접어 카디널리티를 봉쇄한다. */
    public static final String BUCKET_OTHER = "(other)";

    /** {@code referrer_daily.host} 컬럼 상한(VARCHAR(120), V4)과 일치해야 한다 — 초과 시 폐기. */
    static final int MAX_HOST_LENGTH = 120;

    /** 하루에 새로 받아들이는 REFERRAL 호스트 수 상한(M26-D5). 초과분은 {@link #BUCKET_OTHER}. */
    static final int MAX_DAILY_HOSTS = 500;

    /** 부팅 시 당일 호스트 복원의 블로킹 상한 — DB 가 느려도 부팅을 무한정 잡지 않는다. */
    private static final Duration RESTORE_TIMEOUT = Duration.ofSeconds(10);

    private static final String ANDROID_APP_SCHEME = "android-app://";

    /**
     * 호스트명 문법 — 소문자 영숫자 라벨을 점으로 이은 형태(라벨 양끝은 영숫자, 내부만 하이픈 허용).
     * IPv4·단일 라벨({@code localhost})도 통과한다. 대문자·언더스코어·공백·제어문자·유니코드·빈 라벨은 탈락.
     * 전체 길이는 {@link #MAX_HOST_LENGTH} 로 별도 검사한다(정규식에 길이를 섞지 않아 실패 사유를 분리).
     */
    private static final Pattern HOSTNAME =
            Pattern.compile("^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$");

    /**
     * 모바일 서브도메인 정규화 — 같은 서비스가 데스크톱/모바일로 두 행으로 쪼개지는 것을 막는다.
     * 한국 트래픽은 모바일 비중이 커서 정규화하지 않으면 상위 유입원이 항상 반으로 갈린다.
     */
    private static final Map<String, String> MOBILE_HOSTS = Map.of(
            "m.search.naver.com", "search.naver.com",
            "m.search.daum.net", "search.daum.net",
            "m.blog.naver.com", "blog.naver.com",
            "m.cafe.naver.com", "cafe.naver.com",
            "m.facebook.com", "facebook.com");

    /**
     * 링크 셰이더 → 원 플랫폼 접기. 접지 않으면 같은 유입이 셰이더 도메인과 플랫폼 도메인 두 줄로 쪼개져
     * "어디서 왔나"라는 리퍼러 통계의 본래 질문에 답할 수 없게 된다.
     * {@code twitter.com} 계열도 같은 이유로 {@code x.com} 으로 접는다(리브랜딩 전후 분리 방지).
     */
    private static final Map<String, String> LINK_SHADERS = Map.of(
            "t.co", "x.com",
            "twitter.com", "x.com",
            "mobile.twitter.com", "x.com",
            "lnkd.in", "linkedin.com",
            "l.facebook.com", "facebook.com",
            "lm.facebook.com", "facebook.com",
            "l.instagram.com", "instagram.com",
            "out.reddit.com", "reddit.com");

    /**
     * {@code android-app://} 패키지 → 대표 호스트. 한국 트래픽은 인앱 브라우저 비중이 커서 이 매핑이 없으면
     * 네이버앱·구글앱 유입이 전부 {@link #BUCKET_DIRECT} 로 뭉개진다. 매핑 후에는 일반 호스트와 동일 경로로
     * 분류된다(별도 분기 없음 — 규칙이 한 곳에만 있게).
     */
    private static final Map<String, String> ANDROID_APPS = Map.ofEntries(
            Map.entry("com.google.android.googlequicksearchbox", "google.com"),
            Map.entry("com.google.android.gms", "google.com"),
            Map.entry("com.nhn.android.search", "search.naver.com"),
            Map.entry("com.nhn.android.blog", "blog.naver.com"),
            Map.entry("com.nhn.android.navercafe", "cafe.naver.com"),
            Map.entry("net.daum.android.daum", "search.daum.net"),
            Map.entry("com.kakao.talk", "kakao.com"),
            Map.entry("com.facebook.katana", "facebook.com"),
            Map.entry("com.facebook.orca", "facebook.com"),
            Map.entry("com.instagram.android", "instagram.com"),
            Map.entry("com.twitter.android", "x.com"),
            Map.entry("com.linkedin.android", "linkedin.com"),
            Map.entry("com.google.android.youtube", "youtube.com"));

    /**
     * 서브도메인을 접을 대표 호스트(M26-D5) — {@code <무엇이든>.google.com} → {@code google.com}.
     * <p>
     * <b>보안상 필수</b>: referrer 는 클라이언트가 지어낸 문자열이고 우리는 DNS 를 확인하지 않는다.
     * 접지 않으면 공격자가 존재하지 않는 {@code fake1.google.com}, {@code fake2.google.com} … 을 무한히
     * 만들어 {@code referrer_daily} 행을 무제한 생성할 수 있다. 접으면 전부 대표 호스트 <b>1개</b>로 수렴한다.
     * <p>
     * 데이터 품질에도 이득이다 — {@code news.google.com} 과 {@code www.google.com} 이 따로 집계될 이유가 없다.
     * <p>
     * ⚠️ {@code naver.com} 을 넣으면 안 된다: {@code search.naver.com}(SEARCH)과 {@code blog.naver.com}
     * (SOCIAL)이 서로 다른 source 라 접으면 구분이 사라진다. 이 목록은 "서브도메인이 전부 같은 성격인
     * 도메인"만 담는다.
     */
    private static final List<String> FOLD_PARENTS = List.of("google.com", "kakao.com");

    /**
     * 검색엔진 — <b>정확 일치 전용</b>(패턴 규칙 금지).
     * <p>
     * <b>왜 열거하는가</b>: 이 집합은 일일 호스트 상한(M26-D5)을 <b>면제</b>받는다. 면제는 "유한이 증명되는
     * 집합"에만 허용된다. 과거 {@code startsWith("google.")} 로 두었더니 {@code google.attacker1.com} 류
     * 위장 호스트가 전부 SEARCH 로 분류되며 상한을 우회해 카디널리티가 무제한이 됐다(실측 3000/3000).
     * 열거하면 공격자가 지어낸 호스트는 집합에 없어 REFERRAL 로 떨어지고 {@link #admit} 의 상한을 탄다.
     * <p>
     * 미등재 구글 ccTLD(예: {@code google.lv})는 REFERRAL 로 잡힌다 — 호스트명은 그대로 보이므로 통계에서
     * 눈에 띄고, 필요하면 여기 추가하면 된다. 조용히 틀리지 않는 방향의 오차다.
     */
    private static final Set<String> SEARCH_HOSTS = Set.of(
            "search.naver.com", "search.daum.net", "bing.com", "duckduckgo.com",
            "search.yahoo.com", "search.yahoo.co.jp",
            "google.com",
            // 구글 ccTLD — 실재하는 도메인만 열거(유한).
            "google.co.kr", "google.co.jp", "google.co.uk", "google.co.in", "google.co.id",
            "google.co.th", "google.co.il", "google.co.nz", "google.co.za", "google.ca",
            "google.de", "google.fr", "google.it", "google.es", "google.nl",
            "google.be", "google.at", "google.ch", "google.se", "google.no",
            "google.dk", "google.fi", "google.pl", "google.cz", "google.hu",
            "google.ro", "google.gr", "google.pt", "google.ie", "google.ru",
            "google.cl", "google.ae",
            "google.com.tr", "google.com.tw", "google.com.hk", "google.com.sg", "google.com.my",
            "google.com.ph", "google.com.vn", "google.com.au", "google.com.br", "google.com.mx",
            "google.com.ar", "google.com.co", "google.com.pe", "google.com.eg", "google.com.sa",
            "google.com.pk", "google.com.bd", "google.com.ua");

    /**
     * SNS — <b>정확 일치 전용</b>({@link #SEARCH_HOSTS} 와 같은 이유로 패턴 규칙 금지).
     * 네이버 블로그/카페는 {@link ReferrerSource#SOCIAL} javadoc 정의에 따라 SOCIAL.
     * {@code *.kakao.com}(예: {@code pf.kakao.com})은 {@link #FOLD_PARENTS} 가 {@code kakao.com} 으로 접는다.
     */
    private static final Set<String> SOCIAL_HOSTS = Set.of(
            "facebook.com", "instagram.com", "x.com", "threads.net", "linkedin.com", "band.us",
            "blog.naver.com", "cafe.naver.com", "kakao.com",
            // youtube.com 은 ANDROID_APPS(com.google.android.youtube)의 매핑 대상이자 웹 유입원인데
            // google.com 서브도메인이 아니라 FOLD_PARENTS 로 안 접히므로 여기 명시해야 SOCIAL 로 잡힌다(L-3).
            "youtube.com");

    private final PostRepository postRepository;
    private final Clock clock;

    /** 자기 도메인 호스트(정규화 완료). 미설정이면 null — 자기 도메인 판정만 비활성된다(§ 생성자). */
    private final String selfHost;

    /**
     * 당일 승인된 REFERRAL 호스트 집합(M26-D5). {@code contains}/{@code size} 모두 O(1) 이라
     * 조회 핫패스에서 안전하다. KST 자정에 리셋되고 부팅 시 DB 에서 당일분이 복원된다.
     */
    private final Set<String> todayHosts = ConcurrentHashMap.newKeySet();

    /** {@link #todayHosts} 가 담고 있는 날짜(KST). 이 값과 오늘이 다르면 롤오버한다. */
    private volatile LocalDate hostSetDay;

    /**
     * @param siteUrl 공개 사이트 절대 URL — 자기 도메인({@code (internal)}) 판정의 유일한 근거.
     *                M9 멀티브랜드라 인스턴스마다 도메인이 다르므로 하드코딩하지 않고 기존 {@code SITE_URL}
     *                환경변수(프론트 {@code lib/site.ts} 와 동일 SSOT)를 재사용한다.
     *                미설정·파싱 불가면 자기 도메인 판정만 꺼지고(자기 유입이 REFERRAL 로 잡힘) 나머지 분류는
     *                정상 동작한다 — 통계 일부 부정확이 조회 기록 실패보다 낫다.
     */
    @Autowired
    public ReferrerClassifier(PostRepository postRepository,
                              @Value("${app.site.url:}") String siteUrl) {
        this(postRepository, siteUrl, Clock.system(ZoneId.of("Asia/Seoul")));
    }

    /** 테스트용 — 고정 {@link Clock} 주입(KST 자정 경계·롤오버 검증). */
    ReferrerClassifier(PostRepository postRepository, String siteUrl, Clock clock) {
        this.postRepository = postRepository;
        this.clock = clock;
        this.selfHost = resolveSelfHost(siteUrl);
        if (this.selfHost == null) {
            log.warn("app.site.url(SITE_URL) 미설정/해석불가 — 자기 도메인 유입이 (internal) 대신 REFERRAL 로 "
                    + "분류됩니다. 멀티브랜드 인스턴스별 SITE_URL 주입을 확인하세요. value='{}'", siteUrl);
        }
    }

    /**
     * 원시 referrer → 분류된 {@link Referrer}. 절대 예외를 던지지 않는다(조회 기록 경로의 부수 기능).
     *
     * @param rawReferrer 클라이언트가 보낸 {@code document.referrer} 원문(null·빈값·위조값 모두 허용 입력)
     */
    public Referrer classify(String rawReferrer) {
        String host = extractHost(rawReferrer);
        if (host == null) {
            return Referrer.DIRECT;
        }
        if (host.equals(selfHost)) {
            return new Referrer(BUCKET_INTERNAL, ReferrerSource.INTERNAL);
        }
        if (isSearch(host)) {
            return new Referrer(host, ReferrerSource.SEARCH);
        }
        if (isSocial(host)) {
            return new Referrer(host, ReferrerSource.SOCIAL);
        }
        // 잔여 범주(long tail)만 상한을 적용한다 — allowlist 호스트(~30개)는 이미 구조적으로 bounded 이고,
        // 여기에 상한을 걸면 공격자가 쓰레기 호스트 500개로 집합을 채워 정상 검색·SNS 유입을 (other) 로
        // 밀어낼 수 있다(통계 오염). 총 카디널리티는 여전히 500 + allowlist 로 bounded.
        return new Referrer(admit(host), ReferrerSource.REFERRAL);
    }

    /**
     * 원시 문자열에서 정규화·검증된 호스트를 뽑는다. 실패하면 null(→ {@code (direct)}).
     * {@code http/https} 와 {@code android-app} 외의 스킴({@code javascript:}·{@code data:}·{@code file:} 등)은
     * 애초에 문서 referrer 가 될 수 없으므로 전부 탈락시킨다.
     */
    private String extractHost(String rawReferrer) {
        if (rawReferrer == null || rawReferrer.isBlank()) {
            return null;
        }
        String raw = rawReferrer.trim();
        // 방어적 상한 — 정규식·URI 파서에 비정상적으로 긴 입력을 넣지 않는다(호스트 상한과는 별개).
        if (raw.length() > 2048) {
            return null;
        }
        String host = raw.regionMatches(true, 0, ANDROID_APP_SCHEME, 0, ANDROID_APP_SCHEME.length())
                ? androidAppHost(raw)
                : httpHost(raw);
        return host == null ? null : normalize(host);
    }

    /** {@code android-app://<package>[/...]} → 매핑된 대표 호스트. 미등록 패키지는 null(→ direct). */
    private String androidAppHost(String raw) {
        String rest = raw.substring(ANDROID_APP_SCHEME.length());
        int slash = rest.indexOf('/');
        String pkg = (slash >= 0 ? rest.substring(0, slash) : rest).toLowerCase();
        return ANDROID_APPS.get(pkg);
    }

    /** {@code http(s)://host[:port]/...} → host. 그 외 스킴·상대 URL·파싱 실패는 null. */
    private String httpHost(String raw) {
        try {
            URI uri = new URI(raw);
            String scheme = uri.getScheme();
            if (scheme == null || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))) {
                return null;
            }
            // getHost 는 포트를 포함하지 않고, 비ASCII·대괄호 IPv6 등 문법 위반이면 null 을 준다.
            return uri.getHost();
        } catch (URISyntaxException e) {
            return null;
        }
    }

    /**
     * 소문자 → 후행 점 제거 → 선행 {@code www.} 제거 → 모바일 정규화 → 셰이더 접기 → 검증 → 길이 검사
     * → 서브도메인 접기.
     * <p>
     * <b>접기가 검증 뒤에 오는 것이 중요하다</b>: 앞에 두면 {@code un_der.google.com}(언더스코어=문법 위반)
     * 같은 값이 {@code google.com} 으로 세탁돼 정규식 게이트를 통과해버린다. 검증을 먼저 통과시킨 뒤 접는다.
     */
    private String normalize(String rawHost) {
        String host = rawHost.toLowerCase();
        // FQDN 후행 점("example.com.") 제거 — 같은 호스트가 두 행으로 갈리지 않도록.
        while (host.endsWith(".")) {
            host = host.substring(0, host.length() - 1);
        }
        if (host.startsWith("www.")) {
            host = host.substring(4);
        }
        host = MOBILE_HOSTS.getOrDefault(host, host);
        host = LINK_SHADERS.getOrDefault(host, host);
        if (host.isEmpty() || host.length() > MAX_HOST_LENGTH || !HOSTNAME.matcher(host).matches()) {
            return null;
        }
        return foldSubdomain(host);
    }

    /**
     * 검색엔진 판정 — <b>정확 일치만</b>. 접두/접미 패턴을 쓰면 안 된다: 이 경로는 상한을 면제받는데
     * 패턴은 무한 집합을 매칭해 위장 호스트가 상한을 우회한다(M26-D5). 서브도메인은 {@link #normalize} 의
     * {@link #FOLD_PARENTS} 접기가 이미 대표 호스트로 수렴시킨 뒤라 여기서 처리할 것이 없다.
     */
    private boolean isSearch(String host) {
        return SEARCH_HOSTS.contains(host);
    }

    /** SNS 판정 — {@link #isSearch} 와 동일 규약(정확 일치만). */
    private boolean isSocial(String host) {
        return SOCIAL_HOSTS.contains(host);
    }

    /**
     * 대표 호스트로 서브도메인 접기 — {@code <무엇이든>.google.com} → {@code google.com}.
     * 위장 서브도메인의 무한 카디널리티를 1 로 봉쇄하고(M26-D5), 같은 서비스가 여러 행으로 갈리는 것도 막는다.
     * 검증을 통과한 호스트에만 적용된다(정규식 우회 방지 — {@link #normalize} 의 호출 순서 참조).
     */
    private static String foldSubdomain(String host) {
        for (String parent : FOLD_PARENTS) {
            if (host.endsWith("." + parent)) {
                return parent;
            }
        }
        return host;
    }

    /**
     * 일일 고유 호스트 상한 적용(M26-D5) — 이미 오늘 승인된 호스트면 그대로, 신규인데 상한에 도달했으면
     * {@link #BUCKET_OTHER}. {@code contains}→{@code size}→{@code add} 모두 O(1).
     * <p>
     * 상한 근처에서 여러 스레드가 동시에 통과해 500 을 몇 개 넘길 수 있으나(락 없음), 상한의 목적은 정확한
     * 개수가 아니라 카디널리티 폭발 봉쇄이므로 핫패스에 락을 걸지 않는다.
     */
    private String admit(String host) {
        rollIfNeeded(LocalDate.now(clock));
        if (todayHosts.contains(host)) {
            return host;
        }
        if (todayHosts.size() >= MAX_DAILY_HOSTS) {
            return BUCKET_OTHER;
        }
        todayHosts.add(host);
        return host;
    }

    /** KST 자정 롤오버 — 날짜가 바뀌면 집합을 비운다(새 날은 상한을 처음부터 다시 쓴다). */
    private void rollIfNeeded(LocalDate today) {
        if (today.equals(hostSetDay)) {
            return;
        }
        synchronized (this) {
            if (!today.equals(hostSetDay)) {
                todayHosts.clear();
                hostSetDay = today;
            }
        }
    }

    /**
     * 부팅 시 당일 호스트 복원(M26-D5) — 재시작해도 상한이 0 부터 다시 시작하지 않게 한다(재시작 반복으로
     * 상한을 우회하는 것을 막고, 이미 기록된 호스트가 {@code (other)} 로 새어나가지 않게 한다).
     * <p>
     * 실패해도 부팅을 막지 않는다(fail-open) — 상한이 그날 하루 느슨해질 뿐이고, DB 장애로 앱이 못 뜨는 쪽이
     * 훨씬 나쁘다. 복원 전 도착한 요청이 상한을 조금 초과 승인할 수 있으나 집합 자체는 여전히 bounded 다.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void restoreTodayHosts() {
        LocalDate today = LocalDate.now(clock);
        try {
            List<String> hosts = postRepository.findReferrerHosts(today)
                    .collectList()
                    .block(RESTORE_TIMEOUT);
            if (hosts == null || hosts.isEmpty()) {
                return;
            }
            // clear 후 addAll 이 아니라 rollIfNeeded + addAll — 복원 중 도착한 요청의 호스트를 지우지 않는다.
            rollIfNeeded(today);
            todayHosts.addAll(hosts);
            log.info("당일 유입 호스트 복원 day={} hosts={}", today, hosts.size());
        } catch (RuntimeException ex) {
            log.warn("당일 유입 호스트 복원 실패 — 오늘 하루 호스트 상한이 느슨해집니다. day={}", today, ex);
        }
    }

    /** 사이트 URL → 정규화된 자기 호스트. 미설정·비URL·검증 실패면 null(판정 비활성). */
    private String resolveSelfHost(String siteUrl) {
        if (siteUrl == null || siteUrl.isBlank()) {
            return null;
        }
        String host = httpHost(siteUrl.trim());
        return host == null ? null : normalize(host);
    }
}
