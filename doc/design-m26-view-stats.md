# M26 설계 — 조회수 통계 (일/주/월 · 총계/글별 · 글별 유입 사이트)

> 상위 문서: [`base_concept.md`](./base_concept.md)(SSOT) · [`spec/README.md`](./spec/README.md)(결정 로그)
> 선행: M5(조회수 버퍼 `InMemoryCountingService`) · M6(관리자 인증) · M7(설정 관리)

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.2 |
| 작성일 | 2026-07-17 |
| 상태 | 결정 확정 — 구현 대기 |
| 최우선 요건 | **성능** (요청당 DB 접근 0 유지) |

> **v0.2 변경**: 리퍼러 구조 하이브리드 확정(M26-D2 개정) → `post_view_daily` 중복 제거로 테이블 2개.
> 리퍼러 상세도=호스트만(M26-D11), 권한=SUPER_ADMIN(M26-D9), 리퍼러 수집=`document.referrer`(§8-A).

---

## 1. 목표와 범위

### 포함
- 일/주/월별 조회수 추이 (사이트 총계)
- 글별 조회수 (기간 지정 랭킹 + 개별 글 추이)
- **글별** 유입 사이트 (어느 사이트에서 이 글로 들어왔나)

### 제외 (근거 명시)
| 항목 | 제외 사유 |
|---|---|
| 유입 **키워드** | 원리적 불가. 구글·네이버가 `Referrer-Policy`로 쿼리스트링을 제거해 전송. GSC API 연동은 별도 마일스톤. |
| 체류시간·스크롤·히트맵 | 이미 붙어 있는 Microsoft Clarity가 더 잘 수행. 중복 구현. |
| 디바이스·국가·실시간 사용자 | GA4가 이미 수집 중. |
| 주별/월별 롤업 테이블 · 머티리얼라이즈드 뷰 | 데이터 규모가 작아 불필요(§3 D-1). |
| IP 저장 | 개인정보. 저장 안 함 → 보관 근거·파기 정책 불필요. |

---

## 2. 제약 (되돌릴 수 없는 것들)

**C-1. 과거 데이터 소급 불가.** 현재 `post.view_count`는 누적 카운터 하나뿐이라 시간 축 정보가 존재하지 않는다. 통계는 **V4 배포 시점부터만** 쌓인다. `sum(post_view_daily.views) < post.view_count`가 영구히 성립하며, 이는 버그가 아니다. UI에 집계 시작일을 반드시 표기한다(§7 D-10).

**C-2. 단일 인스턴스 전제(D-5 승계).** `InMemoryCountingService`는 앱 메모리 버퍼다. 한 사이트를 백엔드 2개 이상으로 스케일아웃하면 버퍼가 쪼개진다. M26은 이 전제를 **바꾸지 않는다**. 필요 시 `CountingService` 인터페이스를 Redis 구현으로 교체하는 기존 경로를 그대로 사용한다.

**C-3. V1~V3는 불변.** 이미 적용된 마이그레이션은 주석이라도 수정 금지(Flyway 체크섬). 신규는 **V4**.

**C-4. 기존 디바운스 승계.** 6시간 쿠키로 디바운스된 요청은 `increment`를 타지 않으므로 통계에도 잡히지 않는다. 조회수와 통계의 모수가 자동으로 일치한다.

**C-5. 봇 미집계(강점 유지).** 조회 기록은 `ViewCount.tsx`의 클라이언트 `useEffect` fetch다. JS를 실행하지 않는 크롤러는 애초에 카운트되지 않는다. 서버사이드로 옮기면 봇이 섞이므로 **이 구조를 유지한다.**

---

## 3. 결정 로그

### M26-D1. 롤업 2테이블, 뷰·MV·주월 테이블 없음 — **확정**
일별 롤업에서 `date_trunc`로 주/월을 즉석 집계한다.

**근거(규모).** 행은 "실제 관측된 조합"만 생긴다. 조회수가 1이든 100만이든 행 수는 동일.

| 테이블 | 현실적 연간 | 비관적 연간 | 5년 비관 |
|---|---|---|---|
| `post_view_daily` | 18만 | 55만 | 270만 |
| `referrer_daily` | 18만 | 55만 | 270만 |

PostgreSQL 16이 수백만 행 `GROUP BY`를 수십 ms에 처리한다. 관리자 한 명이 가끔 여는 화면에 캐시 계층을 얹는 것은 **정합성 관리 지점만 늘리는 손해**.

**롤업 테이블의 실제 비용:** flush에서 일/주/월 3곳을 갱신 → 쓰기 3배 + 셋 중 하나 실패 시 숫자 불일치 → "일별 합과 월별이 다름" 디버깅 지옥.

**전환 기준선:** 일별 테이블 1,000만 행 초과, 또는 통계 쿼리가 공개 페이지로 노출될 때. 후자는 롤업이 아니라 ISR/메모리 캐시로 먼저 푼다.

### M26-D2. 리퍼러는 **하이브리드** — **확정 (v0.2 개정)**
글별은 `source` 5종만, 호스트 long tail은 사이트 전체 단위로.

```
post_source_daily(day, post_id, source, views)   -- 글별 × source
referrer_daily(day, host, source, views)          -- 사이트 전체 × host
```

**개정 사유(초안의 글별 host 기각).** 상한 500은 *고유 호스트* 기준인데 행 키는 `(day, post_id, host)`였다 →
최악 `500 호스트 × 조회된 글 수` = 하루 25만 행. 상한이 행 수를 봉쇄하지 못한다.
하이브리드는 양쪽 다 **구조적으로 bounded**:
- `referrer_daily` ≤ 500 호스트/일 = 연 18만 행
- `post_source_daily` ≤ 글수 × **5**/일 (source는 5종을 넘을 수 없음) = 연 91만 행(비관)

**답할 수 있는 것:** "하루에 어느 사이트에서 몇 번"(호스트 단위 완전 보존, long tail 포함) · "이 글은 검색 80%/직접 15%".
**잃는 것:** `host × post` 교차("clien.net → 어느 글") → 같은 날 급증 호스트와 급증 글의 REFERRAL 대조로 추론.

### M26-D2b. `post_view_daily` 제거 — **확정 (v0.2 신규)**
`post_source_daily`를 `source`로 합산하면 글별 일일 조회수가 그대로 나온다 → 별도 테이블은 **완전 중복**.
D-1(파생 가능한 롤업을 만들지 않는다)과 동일 논리. 저장 시 얻는 미미한 속도보다 정합성 관리 지점 증가가 손해.

**쿼리 대응:** PK가 `day` 선두라 "총계 추이"·"글별 랭킹"은 PK로 커버. "이 글의 추이"(`WHERE post_id = ?`)만 `(post_id, day)` 인덱스 필요.

### M26-D3. 날짜 경계는 KST — **확정**
`day`는 `LocalDate.now(ZoneId.of("Asia/Seoul"))`.

**근거:** UTC로 끊으면 오전 9시에 하루가 바뀌는 그래프가 된다. **되돌릴 수 없다** — 기록된 날짜가 어느 기준이었는지 사후 구분 불가.

**중요:** `day`는 **flush 시점이 아니라 `increment` 시점**에 확정한다. 23:59:58 조회가 00:00:30에 flush돼도 전날로 정확히 귀속된다.

**구현:** 테스트를 위해 `Clock`을 주입(`Clock.system(ZoneId.of("Asia/Seoul"))`). 하드코딩 금지.

### M26-D4. 버퍼 이원화 + 단일 트랜잭션 — **권장**
기존 `buffer(postId → AtomicLong)`를 **그대로 두고**, `statBuffer(StatKey → AtomicLong)`를 병렬로 추가한다. flush는 둘의 스냅샷을 **하나의 트랜잭션**으로 반영.

**대안(단일 버퍼로 통합) 기각 사유:** `(postId, day, host)` 단일 키로 통합하면 `getBuffered(postId)`가 맵 전체를 스캔해야 한다(O(n)). 이 메서드는 **모든 조회 요청의 핫패스**에서 호출된다. 현재 O(1)을 깨뜨릴 이유가 없다.

**이원화의 안전성:** 두 버퍼는 같은 호출에서 함께 증가하고, 같은 트랜잭션으로 함께 반영되며, 실패 시 **둘 다** subtract를 건너뛰어 함께 재시도된다(기존 H-1 원자성 패턴 승계). 드리프트 불가.

### M26-D5. 리퍼러 호스트 카디널리티 상한 — **권장**
`host` 컬럼은 외부 조작 가능 입력(`Referer` 헤더)이다. **무제한 수용 금지.**

**위협:** 디바운스는 쿠키 기반이라 쿠키를 보내지 않는 클라이언트는 매 요청 `increment`를 탄다(기존 알려진 한계). 여기에 매번 다른 `Referer`를 실으면 호스트가 무한 증식한다. flush 창(60초) 단위 상한만으로는 부족하다 — 1440 flush/일 × 창당 상한 = 여전히 폭발.

**설계:**
1. **정규화**: 소문자화 · 포트 제거 · 선행 `www.` 제거 · 알려진 모바일 서브도메인 정규화(`m.search.naver.com` → `search.naver.com`) · 호스트명 정규식 검증 · 120자 초과 폐기
2. **분류**: allowlist로 `source` 판정(§4.3)
3. **일일 고유 호스트 상한**: 메모리 `Set<String> todayHosts` (KST 자정 리셋, 부팅 시 당일분 DB에서 복원). `size ≥ 500` 이고 미등록 호스트면 → `(other)` 버킷. O(1) 검사.

**대안(allowlist-only) 기각 사유:** 상한이 완벽(~30개)하지만 "누가 우리를 링크했나"라는 리퍼러 통계의 핵심 가치를 잃는다.

### M26-D6. 내부 유입은 `(internal)` 버킷으로 기록 — **권장**
자기 도메인 referrer(사이트 내 이동)를 버리지 않고 `(internal)`로 기록한다.
**근거:** 외부/내부 유입 비율 자체가 정보. 버리면 "유입 합계 ≠ 조회수"가 되어 검증이 어려워진다. 기록하면 `sum(referrer_daily.views) == sum(post_source_daily.views)`가 성립해 **정합성 자체 검증이 가능**하다(단, 글 삭제가 없는 기간에 한해 — §M-2 주의 참조).

### M26-D7. 글 삭제 시 통계 CASCADE — **권장**
`ON DELETE CASCADE`. 글이 없으면 통계를 표시할 방법이 없고, 고아 행만 남는다.
**부작용(수용):** 글 삭제 시 과거 총계가 소급 감소한다. 블로그 규모에서 허용 가능.

### M26-D8. `source` 비정규화 수용 — **권장**
`source`는 `host`에 함수 종속이지만 컬럼으로 저장한다(조회 시 조인/CASE 제거).
**부작용(수용):** 분류 규칙을 나중에 바꿔도 과거 행의 `source`는 옛 값을 유지. 재분류가 필요하면 일회성 UPDATE.

### M26-D9. 권한 = SUPER_ADMIN 전용 — **확정**
사이드바 `superOnly: true` 그룹에 배치. 백엔드도 `/api/admin/stats/**` 를 SUPER_ADMIN 으로 게이트.

### M26-D10. 차트 — **외부 디자인 산출물 이식** (v0.2 확정)
Claude Design 에서 관리자 디자인 언어에 맞춰 통계 페이지를 생성하고 이식한다.
디자인 브리프: [`design-brief-m26-stats.md`](./design-brief-m26-stats.md).
차트 라이브러리 채택 여부는 **디자인 산출물이 나온 뒤** 결정한다(자체 SVG로 충분하면 의존성 0 유지).
관리자 라우트 그룹 `(admin)`은 공개면과 번들이 분리돼 있어(Tailwind v4 격리와 동일 구조) 어느 쪽이든 **공개 LCP에 영향 없음**.

### M26-D11. 리퍼러 상세도 = 호스트만 — **확정 (v0.2 신규)**
풀 URL(경로)을 저장하지 않는다.

**근거:** 브라우저 기본 `Referrer-Policy`가 `strict-origin-when-cross-origin`(Chrome 85+/2020)이라
**크로스 오리진 리퍼러는 origin 만 전달된다** — `https://www.clien.net/` 까지고 게시글 경로는 브라우저가 제거한다.
키워드가 불가능한 것과 **동일한 메커니즘**. 즉 호스트만 쓰는 것은 정보를 버리는 선택이 아니라 **받는 것이 그것뿐**이다.
경로를 주는 소수 사이트(느슨한 정책 설정)에서만 추가 정보가 있으나, URL 카디널리티 방어가 호스트보다 어려워 성능 요건과 충돌한다.

---

## 4. 백엔드 설계

### 4.1 스키마 — `V4__view_stats.sql` (신규)

```sql
-- 글별 × 유입 성격 일별 롤업 (M26-D2 하이브리드). day 는 KST 기준(M26-D3).
-- source 로 합산하면 글별 일일 조회수 = 별도 post_view_daily 불필요(M26-D2b).
-- 과거 소급 불가(C-1): sum(views) < post.view_count 는 정상.
-- 행 상한: 글수 × 5(source 종류) × 일수 — 구조적으로 bounded.
CREATE TABLE post_source_daily (
  day     DATE        NOT NULL,
  post_id BIGINT      NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  source  VARCHAR(10) NOT NULL
          CHECK (source IN ('SEARCH','SOCIAL','REFERRAL','DIRECT','INTERNAL')),
  views   BIGINT      NOT NULL DEFAULT 0,
  PRIMARY KEY (day, post_id, source)
);
-- PK(day, ...) → 총계 추이 · 글별 랭킹(기간 스캔).
-- 아래 인덱스 → "이 글의 추이"(WHERE post_id = ?, day 선두 PK로는 못 탐).
CREATE INDEX post_source_daily_post_idx ON post_source_daily (post_id, day);

-- 사이트 전체 × 유입 호스트 일별 롤업 (M26-D2).
-- host 는 정규화·상한 처리된 값(M26-D5, 상한 500/일). source 는 비정규화 수용(M26-D8).
-- post_id 없음 — long tail 호스트 × 글 교차는 D-2 에서 의도적으로 포기.
-- 행 상한: 500 호스트/일 = 연 18만 행.
CREATE TABLE referrer_daily (
  day    DATE         NOT NULL,
  host   VARCHAR(120) NOT NULL,
  source VARCHAR(10)  NOT NULL
         CHECK (source IN ('SEARCH','SOCIAL','REFERRAL','DIRECT','INTERNAL')),
  views  BIGINT       NOT NULL DEFAULT 0,
  PRIMARY KEY (day, host)
);
```

> **정합성 자체 검증(M26-D6):** 같은 날 `SUM(post_source_daily.views) == SUM(referrer_daily.views)` 가 성립한다 — **글 삭제가 없는 기간에 한해**.
> `(internal)` 을 버리지 않고 기록하는 이유이며, 삭제 없는 시나리오의 회귀 가드로 사용한다.
>
> ⚠️ **글 삭제가 섞이면 등식이 깨진다**(둘 다 의도된 동작): ① 반영 시 `post_source_daily` 는 EXISTS 가스킷으로 삭제된 글의 delta 를 버리지만(FK 위반→플러시 영구 정지 방지) `referrer_daily` 는 FK 가 없어 그대로 들어간다. ② 글 삭제 시 `post_source_daily` 만 CASCADE 로 사라지고 `referrer_daily`(post_id 없음)는 남는다. 운영 검증 쿼리로 쓸 때 정상 삭제 후 불일치를 버그로 오인하지 말 것.

> **인덱스 함정:** `post_source_daily` PK가 `day` 선두라 "이 글의 추이"(`WHERE post_id = ?`)는 PK를 못 탄다. `post_source_daily_post_idx` 필수.

> **`referrer_daily` 에 post_id 없음:** 호스트별 글 교차는 D-2 에서 포기한 항목. 추가하면 상한이 무너진다(개정 사유 참조).

### 4.2 카운팅 계층 변경

**`CountingService`** — 시그니처 변경(오버로드 아닌 교체: 두 진입점은 버퍼 불일치 위험)

```java
public interface CountingService {
    /** postId 의 버퍼 +1 (DB 무접근). referrer 는 정규화·분류된 값(null 불가, DIRECT 는 명시적 값). */
    void increment(long postId, Referrer referrer);

    long getBuffered(long postId);   // 기존 유지 — O(1) 핫패스
    void flush();
    void flushAll();
}
```

**`InMemoryCountingService`** — 추가되는 것 (하이브리드 → 버퍼 3개)

```java
/** 버퍼 키. day 는 increment 시점 KST 확정(M26-D3). */
record PostSourceKey(long postId, LocalDate day, ReferrerSource source) {}
record ReferrerKey(LocalDate day, String host, ReferrerSource source) {}

private final ConcurrentHashMap<Long, AtomicLong> buffer = new ConcurrentHashMap<>();               // 기존 — view_count·getBuffered
private final ConcurrentHashMap<PostSourceKey, AtomicLong> postSourceBuffer = new ConcurrentHashMap<>();
private final ConcurrentHashMap<ReferrerKey, AtomicLong> referrerBuffer = new ConcurrentHashMap<>();
private final Clock clock;   // Clock.system(ZoneId.of("Asia/Seoul")) — 테스트 주입

@Override
public void increment(long postId, Referrer referrer) {
    LocalDate day = LocalDate.now(clock);                                       // 증가 시점 확정(M26-D3)
    buffer.computeIfAbsent(postId, k -> new AtomicLong()).incrementAndGet();    // 기존 그대로 — O(1) 핫패스
    postSourceBuffer.computeIfAbsent(new PostSourceKey(postId, day, referrer.source()),
            k -> new AtomicLong()).incrementAndGet();
    referrerBuffer.computeIfAbsent(new ReferrerKey(day, referrer.host(), referrer.source()),
            k -> new AtomicLong()).incrementAndGet();
}
```

**flush** — 기존 스냅샷/차감 패턴을 세 버퍼에 동일 적용, **하나의 트랜잭션**으로 반영:

```java
Map<Long, Long> viewSnap = snapshot();
Map<PostSourceKey, Long> srcSnap = snapshotPostSource();
Map<ReferrerKey, Long> refSnap = snapshotReferrer();
if (viewSnap.isEmpty() && srcSnap.isEmpty() && refSnap.isEmpty()) return;
try {
    postRepository.applyViewStats(viewSnap, srcSnap, refSnap).block(SHUTDOWN_FLUSH_TIMEOUT);
    subtract(viewSnap);
    subtractPostSource(srcSnap);
    subtractReferrer(refSnap);
} catch (RuntimeException ex) {
    // 셋 다 차감 안 함 → 다음 주기에 함께 재시도 (기존 H-1 패턴 승계, 드리프트 불가)
    log.warn("조회수/통계 플러시 실패 — 다음 주기 재시도. views={} src={} ref={}",
             viewSnap.size(), srcSnap.size(), refSnap.size(), ex);
}
```

> `SmartLifecycle.stop()` → `flushAll()` 경로는 그대로 재사용되므로 SIGTERM 보호(X-28)가 통계에도 자동 적용된다.

### 4.3 리퍼러 분류 — `ReferrerClassifier` (신규 컴포넌트)

```java
public enum ReferrerSource { SEARCH, SOCIAL, REFERRAL, DIRECT, INTERNAL }
public record Referrer(String host, ReferrerSource source) {}
```

| 입력 | host | source |
|---|---|---|
| `Referer` 없음/빈값/파싱 실패 | `(direct)` | `DIRECT` |
| 자기 도메인 | `(internal)` | `INTERNAL` |
| google.* / search.naver.com / m.search.naver.com / search.daum.net / bing.com / duckduckgo.com / search.yahoo.* | 정규화 호스트 | `SEARCH` |
| facebook.com / instagram.com / x.com / t.co / threads.net / linkedin.com / band.us / *.kakao.com | 정규화 호스트 | `SOCIAL` |
| 그 외 (allowlist 미매칭) | 정규화 호스트 | `REFERRAL` |
| 일일 고유 호스트 상한 초과 | `(other)` | `REFERRAL` |

**정규화 순서:** URL 파싱 → host 추출 → 소문자 → 포트 제거 → 선행 `www.` 제거 → 모바일 서브도메인 정규화 → 호스트명 정규식 검증 → 120자 검사.
**괄호 버킷(`(direct)`·`(internal)`·`(other)`)** 은 실제 호스트명이 될 수 없어 충돌하지 않는다.

**자기 도메인 판정:** `site_setting`의 사이트 URL 기반(M9 멀티브랜드 — 인스턴스마다 도메인이 다름). 하드코딩 금지.

### 4.4 진입점 변경

`PostController.recordView`에서 `Referer` 헤더를 읽어 분류 후 서비스로 전달:

```java
@PostMapping("/{slug}/view")
public Mono<ResponseEntity<PostViewResponse>> recordView(@PathVariable String slug,
                                                         ServerWebExchange exchange) {
    String cookieName = viewCookieName(slug);
    boolean debounced = exchange.getRequest().getCookies().containsKey(cookieName);
    if (!debounced) {
        exchange.getResponse().addCookie(debounceCookie(cookieName));
    }
    // 디바운스된 요청은 increment 를 안 타므로 분류 비용도 아낀다(C-4).
    Referrer referrer = debounced ? null
            : referrerClassifier.classify(exchange.getRequest().getHeaders().getFirst(HttpHeaders.REFERER));
    return postService.recordView(slug, debounced, referrer)
            .map(body -> ResponseEntity.ok().cacheControl(CacheControlHeaders.NO_STORE).body(body));
}
```

> **프론트 확인 필요:** `ViewCount.tsx`의 fetch가 `Referer`를 실어 보내는지. Next.js 기본 `referrerPolicy`가 `strict-origin-when-cross-origin`이면 same-origin 요청에는 전체 URL이 실린다 → **글 상세 페이지 URL이 Referer로 잡혀 전부 `(internal)`이 되는 함정.** 브라우저는 "현재 페이지"를 Referer로 보내지, "사용자가 이 페이지에 오기 전 페이지"를 보내지 않는다.
>
> **→ 이 설계의 핵심 결함. §8에서 해결.**

### 4.5 리포지토리 — `applyViewStats`

기존 `incrementViewCounts`를 확장(또는 신규 메서드로 대체). 단일 `txOperator.transactional`:

```java
// UPSERT — 롤업 누적
INSERT INTO post_view_daily (post_id, day, views) VALUES (:id, :day, :delta)
ON CONFLICT (post_id, day) DO UPDATE SET views = post_view_daily.views + EXCLUDED.views

INSERT INTO referrer_daily (day, post_id, host, source, views) VALUES (:day, :id, :host, :src, :delta)
ON CONFLICT (day, post_id, host) DO UPDATE SET views = referrer_daily.views + EXCLUDED.views
```

기존 `UPDATE post SET view_count = view_count + :delta`와 함께 `concatMap` 순차 실행 후 `.as(txOperator::transactional)`.

### 4.6 조회 API (관리자)

| 엔드포인트 | 용도 |
|---|---|
| `GET /api/admin/stats/timeseries?from&to&granularity=day\|week\|month` | 총계 추이 |
| `GET /api/admin/stats/posts?from&to&page&size` | 글별 랭킹(기간) |
| `GET /api/admin/stats/posts/{id}?from&to&granularity` | 개별 글 추이 |
| `GET /api/admin/stats/referrers?from&to&includeInternal=false` | 유입 사이트(사이트 전체) |

> **`postId` 파라미터 없음** (v0.2 정정): 초안에는 `[&postId]` 가 있었으나 하이브리드 확정(M26-D2)으로
> `referrer_daily` 에서 `post_id` 를 제거했다 — 호스트×글 교차는 의도적으로 포기한 데이터라 구현이 **불가능**하다.
> 글별 유입은 `GET /stats/posts/{id}` 의 `sources`(성격 5종)로 답한다.

> **`includeInternal=false`(기본) 응답에서 `INTERNAL` 은 키 자체가 없다**(0 이 아니라 부재).
> "제외"는 "세지 않음"이지 "0"이 아니다 — 0 을 넣으면 거짓 정보가 된다. `hosts` 의 `(internal)` 행도 동일.

핵심 쿼리:
```sql
-- 총계 추이 (granularity 는 화이트리스트 매핑 — 문자열 삽입 금지)
SELECT date_trunc(:unit, day) AS bucket, SUM(views) AS views
FROM post_view_daily WHERE day BETWEEN :from AND :to
GROUP BY bucket ORDER BY bucket;

-- 글별 랭킹
SELECT p.id, p.title, p.slug, SUM(d.views) AS views
FROM post_view_daily d JOIN post p ON p.id = d.post_id
WHERE d.day BETWEEN :from AND :to
GROUP BY p.id, p.title, p.slug ORDER BY views DESC LIMIT :size OFFSET :offset;
```

> `granularity`는 반드시 `Map.of("day","day","week","week","month","month")` 화이트리스트로 매핑. `date_trunc(:unit, ...)`에 사용자 입력을 그대로 바인딩하지 않는다.

**기간 상한:** `from~to` 최대 범위를 제한(예: 730일)해 무한 범위 스캔 방지.

---

## 5. 프론트엔드 설계

- 라우트: `frontend/app/(admin)/admin/stats/page.tsx` (신규)
- 네비: `components/admin/nav-config.tsx` — "관리" 그룹에 `{ href: "/admin/stats", label: "통계", icon: <IconChart /> }`
- API 클라이언트: `lib/admin/stats.ts` (신규) — 기존 `adminFetch` 래퍼 재사용(CSRF·401 refresh 자동)
- 배럴 경합 회피(M7-FE-1 승계): 페이지에서 `lib/admin/stats` **직접 import**

**화면 구성**
1. 기간 선택 (7일/30일/90일/사용자 지정) + 단위 토글 (일/주/월)
2. 요약 카드: 기간 조회수 · 전기간 대비 증감 · 일평균
3. 추이 차트 (선)
4. 글별 랭킹 테이블 (정렬·페이징, 행 클릭 → 개별 글 추이)
5. 유입 사이트 (source 도넛 + host 상위 N 막대), 글 선택 시 해당 글로 필터

**집계 시작일 표기(C-1):** "일별 통계는 YYYY-MM-DD부터 집계됩니다. 그 이전 조회수는 총계에만 포함됩니다." — 고정 안내.

---

## 6. 테스트

| 레벨 | 대상 |
|---|---|
| 단위 | `ReferrerClassifier` — 정규화(포트·www·모바일 서브도메인), 분류표 전 항목, 악성 입력(120자 초과·비호스트·`javascript:`), `(other)` 상한 발동 |
| 단위 | `InMemoryCountingService` — 고정 `Clock`으로 KST 경계(23:59:58 → 전날 귀속), 두 버퍼 동시 증가, flush 실패 시 **둘 다** 미차감 재시도, snapshot~subtract 사이 증가분 보존 |
| 통합 | `applyViewStats` 원자성 — 중간 실패 시 `post.view_count`·롤업 **전부** 롤백 |
| 통합 | UPSERT 누적 정확성(같은 키 반복 flush → 합산) |
| 통합 | 정합성: `sum(post_source_daily.views) == sum(referrer_daily.views)` (M26-D6, **삭제 없는 시나리오에서만**) |
| 통합 | 통계 API 권한 403 매트릭스 · 기간 상한 · granularity 화이트리스트 |
| 통합 | 글 삭제 → CASCADE 확인 |

> Testcontainer 공유 + `@AfterEach` 시드 복원 패턴에 신규 2테이블 정리 추가 필요.

---

## 7. 결정 확정 현황 (v0.2)

| # | 항목 | 확정 |
|---|---|---|
| D-2 | 리퍼러 구조 | **하이브리드** (사이트전체×host + 글별×source) |
| D-2b | `post_view_daily` | **제거** — `post_source_daily`에서 파생 |
| D-9 | 권한 | **SUPER_ADMIN 전용** |
| D-10 | 차트 | **외부 디자인 산출물 이식** — 라이브러리 채택은 산출물 확인 후 |
| D-11 | 리퍼러 상세도 | **호스트만** (풀 URL 미저장) |
| §8 | 리퍼러 수집 | **(A) `document.referrer` 클라이언트 전송** |

---

## 8. 리퍼러 수집 지점 — 설계 결함과 해결 (확정: A)

**문제.** `POST /api/posts/{slug}/view`는 글 상세 페이지가 **이미 로드된 뒤** 클라이언트 JS가 보내는 요청이다. 이때 브라우저가 싣는 `Referer`는 **현재 페이지(=우리 글 URL)** 이지, 사용자가 검색결과에서 타고 온 원래 출처가 아니다. 즉 §4.4 설계대로면 **모든 유입이 `(internal)`로 기록된다.** 동작은 하지만 값이 전부 쓰레기다.

**해결 후보**

**(A) 클라이언트가 `document.referrer`를 명시 전송** — 브라우저의 `document.referrer`는 "이 문서에 도달하기 전 페이지"로, 우리가 원하는 바로 그 값이다. `ViewCount.tsx`에서 읽어 요청에 실어 보낸다(쿼리 파라미터 또는 JSON 바디).
- 장점: 정확. 구현 단순. SSR/ISR 캐시와 무관.
- 단점: 클라이언트가 보내는 값이라 **위조 가능** → §4.3 정규화·상한이 더욱 필수. 다만 위조해도 얻는 게 없고(통계 오염뿐), 상한으로 피해가 봉쇄된다.
- ⚠️ **함정(H-1, 구현 시 반드시 처리)**: `document.referrer`는 Document 속성이라 Next.js App Router의 클라이언트 사이드 이동(`next/link`)에서는 **갱신되지 않는다**. 최초 진입값을 그대로 재사용하면 내부 이동이 `(internal)`로 가는 게 **아니라** 최초 외부 출처(예: 구글 SEARCH)로 **잘못 귀속**된다 → INTERNAL≈0, 첫 유입원이 세션 페이지뷰 수만큼 부풀려짐. 실害는 작지 않다. **해결**: 문서당 최초 1회만 `document.referrer`를 소비하고(모듈 스코프 플래그, 하드 로드마다 리셋), 이후 조회는 `window.location.origin`을 보내 백엔드가 `(internal)`로 분류하게 한다. 본문 내부 링크(M10 post-link)는 하드 내비게이션이라 이 경로와 무관하게 정상 `(internal)`.

**(B) 서버가 페이지 요청의 `Referer`를 잡아 전달** — 글 상세 SSR 시점에 헤더를 읽어 클라이언트로 내려보낸 뒤 view 요청에 동봉.
- 장점: 서버 헤더라 상대적으로 신뢰도 높음.
- 단점: **ISR 캐시와 충돌**. 페이지가 캐시되면 첫 방문자의 Referer가 이후 모두에게 재사용된다. 치명적. → **기각.**

**(C) 리퍼러 수집 포기, GA4로 대체** — 유입 사이트는 GA4가 이미 수집 중.
- 장점: 구현 0.
- 단점: 글별 유입을 관리 화면에서 못 봄(M26-D2의 가치 상실).

**권장: (A).** 위조 가능성은 §4.3의 정규화 + 일일 고유 호스트 상한(D-5)으로 이미 봉쇄된다. 애초에 조회수 자체도 쿠키 없는 클라이언트가 부풀릴 수 있는 기존 한계가 있어, 신뢰 모델이 달라지지 않는다.

> **파생:** (A)를 택하면 `Referer` 헤더가 아니라 **요청 본문/쿼리의 명시 값**을 분류한다. §4.4 코드가 바뀐다. `POST /api/posts/{slug}/view?ref=<urlencoded>` 형태가 캐시·CSRF 관점에서 가장 단순(현재 이 엔드포인트는 CSRF 대상 아님 — 공개 경로).

---

## 9. 태스크 분해 (초안)

| ID | 내용 | 규모 |
|---|---|---|
| T26.1 | `V4__view_stats.sql` — `post_source_daily` + `referrer_daily` + 인덱스 | S |
| T26.2 | `ReferrerClassifier` — 정규화(포트·www·모바일·링크셰이더·`android-app://`)/분류/일일 호스트 상한 + 단위 테스트 | M |
| T26.3 | `CountingService` 시그니처 변경 · 버퍼 3종 · `Clock` 주입 · flush 확장 | M |
| T26.4 | `applyViewStats` UPSERT + 단일 트랜잭션 + 원자성/정합성 통합 테스트 | M |
| T26.5 | view 엔드포인트 `?ref=` 수집(§8-A) + `ViewCount.tsx` `document.referrer` 전송 | S |
| T26.6 | 통계 조회 API 5종 + SUPER_ADMIN 게이트 + 기간/granularity 가드 | M |
| T26.7 | `lib/admin/stats.ts` + 통계 페이지 라우트 + 네비(`superOnly`) | M |
| T26.8 | 외부 디자인 산출물 이식(차트 포함) — 브리프 `design-brief-m26-stats.md` | M |
| T26.9 | 문서 — `tasks.md` 인덱스 + `doc/tasks/` 페이즈 파일 + README 결정 로그 | S |
| T26.10 | [검증] 실배포 후 실데이터 확인 (운영자) — 특히 `(internal)` 비율이 100%가 아닌지(§8 결함 회귀 가드) | — |
