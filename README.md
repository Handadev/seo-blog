# 와우인포 (WowInfo)

자동차·IT·뉴스 정보/리뷰 블로그. 모노레포 구성 — Next.js(공개·관리자) + Spring WebFlux(API) + PostgreSQL.

- **명세(SSOT)**: [`doc/base_concept.md`](doc/base_concept.md), [`doc/spec/`](doc/spec/), 결정 로그 [`doc/spec/README.md`](doc/spec/README.md)
- **개발 태스크**: [`doc/tasks.md`](doc/tasks.md) — 인덱스 · 상세: [초기구축 M0~M8](doc/tasks/m0-m8-foundation.md) · [기능확장 M9~M18](doc/tasks/m9-m18-features.md)
- **현재 단계**: **M18 완료(본문 이미지 사이즈 프리셋)** — 에디터 본문 이미지에 **작게/기본/와이드** 프리셋 토글. 클래스 기반(`figure.tt-figure.size-sm`/`.size-wide`)으로 살균 정합(인라인 style 금지)·라운드트립. 와이드 breakout은 SINGLE 레이아웃에서만 viewport-안전(STANDARD는 컬럼 100%·overflow 0). 백엔드 318 tests green·프론트 tsc/build green·verifier·code-review APPROVE. 직전 **M17(북마크)**·**M15(다크테마)**·**M16(사이트 설명)** 완료. **M0~M17까지 main 머지 완료, M18이 마지막 계획 마일스톤.** 남은 검증: 실환경 E2E(T6.22·T7.13·M9.4·M10.3·M11.4·M12.3·M13.3·M14.3·M15.2·M16.3·M17.3·M18.3)는 실배포 시 운영자 수행.

## 저장소 구조

```
blog-project/
├── backend/            Spring Boot 4.1 (Java 25) · WebFlux · R2DBC · Flyway(JDBC) · Security · Actuator · springdoc
├── frontend/           Next.js 16 (App Router, TS) · app/(public) · app/(admin)/admin
├── docker-compose.yml  Postgres 16 (M0 활성). backend/frontend 빌드 블록은 M8까지 보류
├── .env.example        환경 변수 형상(값 더미) — 실제 .env 는 커밋 금지
└── doc/                명세·태스크·법적 페이지 초안·레퍼런스
```

## 사전 요구

| 도구 | 버전(검증 기준) |
|---|---|
| JDK | 25 (Corretto 25 확인) |
| Node.js | 22+ |
| Docker | Compose v2 |

## 로컬 기동 절차

```bash
# 1) 환경 변수 준비 (.env 는 gitignore 됨)
cp .env.example .env
#    로컬 개발이면 기본값으로 충분: POSTGRES_USER/PASSWORD/DB=wowinfo

# 2) Postgres 기동 (compose)
docker compose up -d postgres
docker inspect --format='{{.State.Health.Status}}' wowinfo-pg   # → healthy

# 3) 백엔드 (호스트 직접 실행) — http://localhost:8080
cd backend && ./gradlew bootRun
#    부팅 시 Flyway 가 JDBC 로 마이그레이션 실행(M0 단계는 마이그레이션 0건),
#    런타임 데이터 접근은 R2DBC.
curl http://localhost:8080/actuator/health        # → {"status":"UP"}
#    API 문서: http://localhost:8080/swagger-ui.html

# 4) 프론트엔드 (호스트 직접 실행) — http://localhost:3000
cd frontend && npm install && npm run dev
#    /        공개 영역 임시 페이지
#    /admin   관리자 영역 임시 페이지
```

> 백엔드 `local` 프로파일은 DB 접속을 `localhost:5432` 기본값으로 사용하므로, compose Postgres 만 떠 있으면
> `.env` 를 export 하지 않아도 `./gradlew bootRun` 이 그대로 붙는다(기본 계정 `wowinfo`/`wowinfo`).
> 운영(`prod`) 및 컨테이너 구동 시에는 compose 가 `SPRING_R2DBC_URL`·`SPRING_FLYWAY_URL` 등으로 주입한다.

### 로컬에서 관리자(`/admin`) 사용하기

운영에선 nginx 가 `/api/*`·`/uploads/*` 를 백엔드로 보내고, OTP 암호화 키 등 시크릿을 주입한다.
로컬엔 nginx 가 없고 시크릿이 자동생성(ephemeral)이라, 관리자 로그인·이미지 표시를 위해 두 가지를 챙긴다.

**1) 프론트 — `/api`·`/uploads` 프록시 (`frontend/.env.local`, gitignore)**

관리자 클라이언트는 상대경로 `/api/admin/*` 를 호출하므로, dev 에선 Next 가 백엔드로 프록시해야 한다
(`next.config.ts` 의 `rewrites` 가 `DEV_API_PROXY` 설정 시에만 동작 — 운영 무영향).

```dotenv
# frontend/.env.local
DEV_API_PROXY=http://localhost:8080   # /api/*·/uploads/* 를 백엔드로 프록시(nginx 대체)
NEXT_PUBLIC_API_BASE=                  # 빈 값 = same-origin 상대경로(위 rewrite 경유)
INTERNAL_API_BASE=http://localhost:8080
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SITE_URL=http://localhost:3000
```

**2) 백엔드 — 고정 `OTP_ENC_KEY` (재시작 시 OTP 유지)**

OTP 시크릿은 `app.otp.enc-key`(AES-GCM)로 암호화돼 DB 에 저장된다. 로컬에서 이 키를 비워두면
부팅마다 **임시 키**가 생성돼, 백엔드를 재시작하면 이전에 등록한 OTP 를 복호화하지 못한다
(`AEADBadTagException`). 고정 키를 주면 재시작에도 OTP 등록이 유지된다.

Spring 이 `local` 프로파일에서 `backend/config/application-local.yml` 을 자동 로드하므로(gitignore 권장),
거기에 고정 키를 둔다:

```yaml
# backend/config/application-local.yml  (커밋 금지)
app:
  otp:
    enc-key: "<openssl rand -base64 32 로 1회 생성한 고정값>"
```

> `echo "backend/config/" >> .gitignore` 로 제외. 또는 `OTP_ENC_KEY=<키> ./gradlew bootRun` 처럼 env 로 줘도 된다.

**3) 첫 로그인 — 시드 계정 + OTP 등록**

시드 SUPER_ADMIN 은 `admin` / `admin1234!`(운영 전 변경). 첫 로그인 시 OTP 미등록 상태라
**OTP 등록 화면(QR)** 으로 넘어간다 — 인증 앱(Google Authenticator 등)으로 스캔 후 6자리 코드 입력.
키를 바꾸거나 기존 등록이 깨졌다면 `UPDATE admin_user SET otp_enabled=false, otp_secret=NULL WHERE username='admin';` 로 재등록을 유도할 수 있다.

## 정리

```bash
docker compose down            # 컨테이너 정지(볼륨 유지)
docker compose down -v         # 볼륨(pgdata)까지 삭제 — DB 초기화
```

## 마일스톤

| MS | 내용 | 상태 |
|---|---|---|
| M0 | 스캐폴딩(모노레포 + compose Postgres + 양 앱 부팅) | ✅ 완료 |
| M1 | DB 스키마·Flyway(V1/V2)·시드·R2DBC 매핑 | ✅ 완료 |
| M2 | 공개 읽기 API | ✅ 완료 |
| M3 | 프론트 이식+연동(공개 화면 6종 — 홈·카테고리·기사·리뷰·리뷰허브·태그) | ✅ 완료 |
| M4 | SEO(메타·JSON-LD·sitemap·robots·RSS)+법적페이지 5종+다크/라이트 토글 | ✅ 완료 |
| M5 | 검색 화면(/search)+조회수 버퍼 파이프라인+홈 랭킹 갱신 | ✅ 완료 |
| M6 (1웨이브: 백엔드) | 관리자 인증(JWT·OTP·refresh 회전)·RBAC+CSRF·글 CRUD·HTML 살균·이미지 업로드(WebP)·캐시 무효화·예약 발행·프리뷰 토큰 (T6.1~6.14) | ✅ 완료 |
| M6 (2웨이브: 프론트) | 관리자 셸(Tailwind 격리)·proxy 가드·로그인 3-step·대시보드·글목록·에디터(TipTap)·프리뷰 (T6.15~6.21) | ✅ 완료 |
| M7 | 구조/설정 관리(카테고리·태그·계정·사이트설정) + 홈 빌더 + 테마 스튜디오 + 공개 설정 주입 (T7.1~7.12) | ✅ 완료 |
| M8 | 실서버 배포 인프라(Docker·compose·nginx·cloudflared Tunnel·백업) | ✅ 완료 |
| M9 | 멀티브랜드/화이트라벨(사이트명·로고·파비콘·사업자정보 동적화 + 멀티 인스턴스 배포 파라미터화) | ✅ 완료 |
| M10 | 에디터 내부 글 링크(발행 글 검색·삽입 — 툴바 모달 + `[[` 트리거) | ✅ 완료 |
| M11 | 이미지 저장 포맷 선택(본문 auto/webp/avif/original 토글 + 사이트 기본값 + 백엔드 AVIF 인코더) | ✅ 완료 |
| M12 | 에디터 텍스트 서식 8종(H3·순서목록·취소선·밑줄·정렬·형광펜·표·체크박스목록 + 살균 허용표 정합) | ✅ 완료 |
| M13 | 이미지 미디어 라이브러리(영구·DB `media` 테이블 — 교차 글 재사용·갤러리 검색/페이징·figure+캡션·파일명·dedup·삭제 ref-count) | ✅ 완료 |
| M14 | orphan 미디어 GC(미참조 `media` 레코드+순수 orphan 파일 정리 — SUPER_ADMIN API·dry-run·스케줄러 opt-in·보존기간·트래버설 차단) | ✅ 완료 |
| M16 | 사이트 설명(기본 메타 설명) 동적화(`branding.description` → `getSiteDescription`, 루트/홈 메타·og·RSS 반영·BrandTab 칸) | ✅ 완료 |
| M15 | 공개 다크테마 Dimmed Gray(쿨 그레이 hue 255·밝게 — globals.css 정적 블록 + buildTokens 다크 동기·다크 표면 255 고정) | ✅ 완료 |
| M17 | 미디어 라이브러리 북마크(사이트 공용 `media.bookmarked` — 전체/이 글/북마크 3탭·셀 우상단 토글·orphan GC 제외) | ✅ 완료 |
| M18 | 본문 이미지 사이즈 프리셋(작게/기본/와이드 — figure.tt-figure.size-* 클래스·살균 정합·와이드 SINGLE 한정 breakout) | ✅ 완료 |

## 결정 기록 / 규약

- 환경 변수 전체: [infra §5](doc/spec/infra.md) · `.env.example`
- Tailwind 스코프 전략(admin 한정·preflight 격리): [`doc/frontend-tailwind-scope.md`](doc/frontend-tailwind-scope.md)
- backend 패키지: `com.wowinfo` · 시간 저장은 UTC(`TIMESTAMPTZ`), 표기 KST
- **결정 M3-1 (목록 페이지 렌더 정책)**: 카테고리·리뷰허브·태그는 페이지네이션·필터가 `searchParams`를 읽어 **동적 렌더**로 둔다(Next 16에서 정적 프리렌더하려면 PPR `cacheComponents`가 필요하나, 이는 `lib/api.ts`의 `revalidate`/`tags` 캐싱 모델·M6 `revalidateTag` 무효화와 충돌). NFR-8(읽기 가용성)은 **graceful fallback**(백엔드 down 시 500이 아닌 200 빈 상태, 실측 확인)으로 충족하고, 데이터 fetch는 5분 캐싱한다. **홈·글상세는 기존대로 ISR 캐시 서빙**. 진짜 정적 쉘(PPR) 전환은 캐싱 아키텍처 마일스톤으로 이연. 상세는 [`doc/tasks.md` M3 헤더](doc/tasks/m0-m8-foundation.md) · seo-rendering §2.
- **결정 M4-1 (한글 slug 정규화)**: Next 16은 page 본문엔 인코딩된 `params.slug`를, `generateMetadata`엔 디코드된 slug를 전달한다. 본문이 인코딩 slug를 `getPost`/`getPosts`에 넘기면 이중인코딩되어 백엔드 400(글상세 notFound)·빈결과(태그). 각 `[slug]` 라우트 boundary에서 `decodeSlugParam()`(lib/seo/slug.ts)로 1회 디코드해 평문 통일(`lib/api.ts` 단일인코딩 계약 불변). M3 회귀였고 M4에서 수정.
- **결정 M4-2 (SearchAction 이연)**: WebSite JSON-LD의 SearchAction이 미구현(M5)·robots Disallow된 `/search`를 가리키는 모순 → M4에선 SearchAction 제거(WebSite 노드만 방출), **M5 검색화면 구현 시 재추가**(M5에서 재연결 완료).
- **결정 M5-1 (조회수 버퍼 — hot row 회피)**: 앱 메모리 버퍼(`ConcurrentHashMap`)에 +1 즉시 응답(DB 무접근) → `@Scheduled` 60초 배치 `UPDATE view_count += delta`로 일괄 반영(**단일 reactive 트랜잭션**으로 원자화 — 부분 실패 시 롤백·재시도 안전). 표시값 = DB + 버퍼 미반영분. **SIGTERM 종료훅(`SmartLifecycle.stop`)에서 잔량 1회 flush**(X-28). 디바운스는 HttpOnly 쿠키(쿠키명 SHA-256 절단으로 충돌 회피). 단일 인스턴스 전제(D-5), `CountingService` 인터페이스로 추상화(NFR-11 — Redis 교체 대비).
- **결정 M5-2 (ViewCount 섬 fetch 경로 — I-9)**: 조회수는 클라이언트 섬이 same-origin `${NEXT_PUBLIC_API_BASE ?? ''}/api/posts/{slug}/view`로 POST(`credentials:include`). prod는 nginx가 `/api/*`를 백엔드로 라우팅(상대경로), dev는 `NEXT_PUBLIC_API_BASE=http://localhost:8080` + 백엔드 CORS(local 프로파일 한정). **Next route handler를 `/api/*` 아래 두지 않음**(I-9 — nginx가 외부 `/api/*`를 전부 WebFlux로 보냄). "조회수 변경→revalidate" 안티패턴 금지(클라 fetch만).
- **결정 M6-AUTH-1 (보안 필터 에러 포맷)**: CSRF·rate-limit는 `WebFilter`라 `@RestControllerAdvice`(GlobalExceptionHandler)가 못 잡는다 → `FilterErrorWriter`가 단일 `ApiError`(api-spec §1.4) JSON을 수동 작성(429는 `Retry-After` 동반). JWT는 비대칭 RS256/EdDSA(nimbus-jose-jwt, 자체 JSON이라 Jackson 2/3 충돌 없음). `parse()`는 서명·`exp`·`typ`(혼용 거부)에 더해 `iss`(issuer)까지 검증.
- **결정 M6-AUTH-2 (OTP 방어 — X-9 단일 인스턴스)**: TOTP 리플레이 가드는 `ConcurrentHashMap.compute` 원자 연산(직전 step < 현재 step일 때만 승자 1건 통과). OTP 검증 실패도 password 실패와 동일하게 **per-account 잠금 카운터**에 반영(IP rate-limit과 독립 2중 방어). `otp_pending`은 `jti` 부여 후 검증 성공 시 1회성 소각. 재등록(setup) 시 리플레이 기록 초기화. rate-limit·replay·소각셋은 앱 메모리(X-9 단일 인스턴스 전제 — 수평 확장 시 Redis 이전). BCrypt는 `boundedElastic`로 오프로드(이벤트루프 비블로킹).
- **결정 M6-1 (DRAFT robots_index 정책)**: 작성 시 DRAFT라고 `robots_index`를 강제 `false`로 저장하지 **않고** 작성자 의도값(기본 true)을 보존한다. noindex 강제는 **저장 컬럼이 아니라 서빙 경로의 책임** — 공개 상세는 PUBLISHED만 서빙(`PostService`), DRAFT 미리보기는 `PostPreviewController`가 `robotsIndex=false`를 별도 강제. (이전 구현은 예약 발행 글이 발행 후에도 noindex로 남는 버그 → team-verify에서 발견·수정, 회귀테스트 추가.)
- **결정 M6-2 (preview 토큰 시크릿 fail-fast)**: `GET /api/posts/preview/{token}`은 무인증(`permitAll`) → `PREVIEW_SECRET` 미설정 시 하드코딩 상수 폴백은 prod에서 DRAFT 위조 조회를 허용(보안리뷰 HIGH). 정책: 비-local·비-test 프로파일에서 미설정이면 **기동 실패(IllegalStateException)**, local·test는 `SecureRandom` ephemeral 키(발급=검증 동일 인스턴스라 무해). 동일 패턴을 JWT 키·OTP enc-key에도 적용(미설정 시 dev 자동생성+경고).
- **결정 M6-3 (업로드 DoS 상한 / 이연 런치게이트)**: 업로드는 `Content-Length` 사전검사로 join 이전 413 거부 + `spring.webflux.multipart.max-disk-usage-per-part`(11MB) 초과 시 `DataBufferLimitException`→413 + join 후 10MB 재검사(3중). **이연(런치게이트)**: ① `X-Forwarded-For` 신뢰는 nginx가 inbound XFF를 **replace**(append 아님)하는 전제 — infra 배포 체크리스트로 검증 ② 보안 헤더(HSTS·nosniff·CSP 등 §8.3)는 nginx 소유 ③ 인메모리 rate-limit/replay 상태는 X-9 단일 인스턴스 전제(다중화 시 Redis).
- **결정 M6-FE-1 (관리자 Tailwind 격리 · Next 16 proxy)**: 공개 영역은 Tailwind 미도입 유지, 관리자만 Tailwind v4 — `.admin-root` 스코프 + preflight(base 리셋) 격리로 공개 `globals.css`를 오염시키지 않는다(빌드 시 admin/public CSS 청크 분리·public 청크 preflight 마커 0건 실측). Next 16에서 `middleware.ts`는 deprecated → **`proxy.ts`**로 `/admin/*` 표면 가드(`jose` 공개키 서명·만료만, 권위 인가는 백엔드 — S-3 하이브리드)+`X-Robots-Tag noindex`. 어드민 독립 테마(localStorage `admin-theme`, 공개 `ctd-theme`과 분리).
- **결정 M6-FE-2 (admin API 클라이언트 · 읽기/쓰기 status 분리)**: `adminFetch`가 CSRF double-submit(`csrf_token` 쿠키→`X-CSRF-Token` 헤더, auth 경로 제외)·401 시 `/auth/refresh` 1회 자동 재시도·refresh 실패(409 재사용 탐지 포함) 시 강제 `signOut`+`/admin/login` 리다이렉트를 담당. **status 타입을 읽기/쓰기로 분리** — 쓰기 `PostWriteStatus=DRAFT|PUBLISHED`(백엔드 write 계약), 예약 발행은 `status:DRAFT`+미래 `publishedAt`(SCHEDULED 리터럴 전송 금지 — 백엔드 422 회피, 스케줄러가 도래 시 PUBLISHED 전환), 읽기/목록 필터는 `SCHEDULED` 파생값 유지.
- **결정 M6-FE-3 (에디터 커스텀노드 살균 정합 — WYSIWYG)**: TipTap 커스텀노드 산출 마크업을 백엔드 `HtmlSanitizer` 허용표(security-spec §6.1)와 **동일 클래스**로 맞춰 발행 후에도 보존되게 한다 — CTA=`a.btn`, 콜아웃=`div.callout`, 임베드=`figure.embed > iframe`(youtube/youtube-nocookie/vimeo 화이트리스트로 URL 정규화). 공개 `.prose`에 동일 클래스 스타일을 추가해 에디터↔공개 WYSIWYG를 일치시킨다(이전 `a.cta-block`·`div.embed[data-url]`은 살균에서 제거되어 깨지던 것 — team-verify에서 발견·수정). 스펙표는 플랫 입력→저장 시 단일 그룹 `[{group:"",rows}]` 래핑(X-26), 자동저장은 in-flight 락+타이머 취소로 발행과 직렬화.
- **결정 M7-1 (관리 API 무효화·안전 불변식)**: 구조/설정 변경은 M6 `CacheInvalidationService`를 재사용 — 카테고리·태그는 `onListMetaChanged`(목록계 `posts`+`category:all`+`tag:all`), 설정·홈·테마는 `invalidateAll`(전 페이지), 전부 트랜잭션 커밋 후 호출. 카테고리 `order` 재정렬·태그 병합(`post_tag` 재지정 INSERT-SELECT ON CONFLICT + DELETE 2단계로 복합PK 충돌·중복 0건)은 존재확인 read까지 **단일 트랜잭션 경계**(Q-API-6 원자성, TOCTOU 차단). **마지막 활성 SUPER_ADMIN 락아웃 가드**(자기 강등·비활성·삭제로 0명 되면 409). 테마 `catColors`는 `theme_config`에 영속하지 않고 `category.color`로 write-through(X-2). theme PUT은 기존값 merge로 partial-PUT null 영속 방지.
- **결정 M7-2 (admin 전용 DTO·계약 정합)**: 관리자 목록 응답은 공개 DTO를 깨지 않도록 **admin 전용 DTO**(`AdminCategoryDto`·`AdminTagDto`, 공개 필드 + `postCount`)를 별도 두고 `GROUP BY` 단일 쿼리로 글 수 집계(N+1 회피). admin `postCount`는 상태 무관 전체 글 수(임시·예약 포함)로 공개 인기태그(PUBLISHED-only)와 의도적으로 다름. 프론트 `status` 타입도 읽기/쓰기 분리 원칙 유지. 사이트 설정 `metaTag`는 `HtmlSanitizer.validateMetaTag`(단일 `<meta>`·속성 화이트리스트·script 거부)로 게이트.
- **결정 M7-FE-1 (관리 화면 — M6 셸 재사용·배럴 경합 회피)**: M7 화면은 M6 `@/components/admin` 공통 컴포넌트·`adminFetch`·`useAuth`를 재사용하고, 화면 특화 스타일만 라우트 폴더 `*.module.css`로 격리(공유 `admin.css` 무수정). lib/admin 도메인 API는 `lib/admin/{domain}.ts` 신규 파일 + 타입 동봉, 화면이 **직접 경로 import**(배럴 `index.ts`·`types.ts` 미수정 → 병렬 워커 충돌 0). nav-config는 M6에서 이미 M7 메뉴 등록(수정 불필요). 홈 빌더·테마 스튜디오 실시간 미리보기는 공개 `BlockRenderer`·`lib/theme.ts buildTokens/deriveTheme/tokensToCss`를 재사용해 미리보기↔공개 렌더 토큰 일치.
- **결정 M7-FE-2 (공개 설정 주입 — T7.12)**: 공개 사이트는 별도 **무인증 `GET /api/settings`**(공개 노출 키만: site_verification·analytics·head/body scripts·adsense·ads_txt)를 읽어 주입(admin 엔드포인트와 분리). `site_verification`은 metaTag 파싱→실제 `<meta>` React 렌더(head 호이스트·크롤러 가시), GA4/Clarity는 `next/script`. **`excludeAdmin`**: HttpOnly `access_token`은 JS 불가 → 관리자 로그인 시 발급되는 `csrf_token`(non-HttpOnly) 유무로 관리자 세션 판정해 추적 스크립트 미주입(클라 판정이라 정적 캐시 무파괴, null/미설정 시 fail-safe 제외 ON). head/body 임의 스크립트는 SUPER_ADMIN 신뢰 코드 전제로 script 엘리먼트 재생성 실행. `/ads.txt` route handler(`max-age=300`+SWR). 공개 layout은 theme·settings를 `Promise.allSettled` 병렬 fetch(각 graceful fallback).
- **결정 M8 (배포 토폴로지 — Cloudflare Tunnel)**: 가정/NAT 서버라 **인바운드 포트 개방 없이** `cloudflared` 터널로 Cloudflare↔오리진 연결(I-1, 오리진 IP 은닉). TLS는 **3구간 분리** — 사용자↔Cloudflare는 Universal SSL(자동), Cloudflare↔cloudflared는 터널 자체 암호화, cloudflared↔nginx는 같은 서버 루프백(`127.0.0.1:80` 평문) → **nginx에 Origin 인증서 불필요**. nginx는 경로 라우팅·정적 서빙·보안헤더 단일출처(I-8)·CSP report-only. backend Dockerfile은 JDK25 bootJar→JRE25-alpine(SIGTERM exec로 조회수 flush X-28), frontend는 `output:standalone`. 노출 포트 전부 `127.0.0.1` 바인딩. 산출물은 `deploy/`(nginx·cloudflared·백업·README 배포 가이드).
- **결정 M9 (멀티브랜드/화이트라벨 — 인스턴스당 1사이트)**: 운영 모델은 **코드 1벌·N배포**(인스턴스마다 별도 .env·DB·터널) — 멀티테넌시(1인스턴스 N도메인) 아님(인증·조회수버퍼·캐시가 단일 사이트 전제 X-9). 테마·홈구성·콘텐츠는 이미 `site_setting`+DB+UI 기반이라 DB 분리만으로 자동 분리됨 → M9는 **남은 하드코딩 동적화**: 사이트명·로고·파비콘(`site_setting.branding`)·사업자정보(`business_info`)를 DB로 옮기고, `lib/site.ts`의 `SITE_NAME` **동기 상수→비동기**(`getSiteName`, `settings` 태그 캐시 공유·전역 graceful fallback)로 전환해 모든 generateMetadata·sitemap·rss·헤더·푸터·법적페이지·로그인이 동적 브랜드 사용(SITE_URL은 환경변수 유지). 이미지는 업로드 URL(`/uploads/`만, base64 금지). **배포 파라미터화**: docker-compose 컨테이너명·네트워크·볼륨·포트·DB host를 `${INSTANCE}`/`COMPOSE_PROJECT_NAME`로 변수화(한 서버 N사이트 충돌 0, 단일 배포 기본값 회귀 0). 신규 브랜드 사이트 = `.env` + 관리자 초기 설정(브랜드·테마·카테고리)만으로 부팅.
- **결정 M10 (에디터 내부 글 링크 — 두 방법·살균 정합)**: 발행 글을 본문에 내부 링크로 삽입하는 두 경로 — ① 툴바 "내 글" 버튼→검색 모달, ② `[[` 인라인 트리거(노션/워드프레스 스타일). TipTap **`@tiptap/suggestion`**(Mention 패턴) + 커스텀 `findSuggestionMatch`(`/\[\[.../`)로 `[[` 두 글자 트리거, suggestion 생명주기를 React controller로 브리지(stable `useMemo`·cleanup ref null·`AbortController` 검색 취소). 검색은 기존 `GET /api/admin/posts?q=&status=PUBLISHED` 재사용. 삽입 마크업은 **내부 링크 `<a class="post-link" href="/posts/{slug}" data-internal>`**(내부링크는 `rel`/`nofollow` 미부여 — 같은 사이트라 SEO상 불필요, 외부 링크만 `nofollow`). 살균 정합(M6-FE-3 패턴): `HtmlSanitizer.ALLOWED_A_CLASSES`에 `post-link` + a 허용속성에 `data-internal` 추가(class·상대경로 href·data-internal 보존), **href 프로토콜 게이트는 불변**(post-link로 위장한 `javascript:`도 차단 — 적대적 회귀테스트로 검증). 공개 `.prose`에 `a.post-link` 스타일 추가(WYSIWYG 일치). code/codeBlock 컨텍스트에서는 `[[` 트리거 차단(suggestion `allow` 가드).
- **결정 M11′ (공유 Postgres 모델 — 멀티 인스턴스 자원 효율)**: M9 멀티 인스턴스가 인스턴스당 풀스택(pg+be+fe) 복제라 한 서버에 사이트 N개면 Postgres 컨테이너도 N개 떠 메모리 낭비 → 사이트 격리는 **database 단위(스키마+데이터)**면 충분(X-9 단일 사이트 전제)하므로 **Postgres 컨테이너 1개 공유 + 사이트별 database 분리**로 전환. `docker-compose.yml`은 앱(be·fe)만 — postgres를 `docker-compose.db.yml`로 분리, backend는 `DB_HOST`(기본 `shared-pg` = pg의 네트워크 alias) 변수로 DB 호스트 분리·`shared-db` external 네트워크 가입. 메인 사이트는 두 파일 병합(`-f … -f …`), 추가 브랜드는 `docker-compose.yml`만(공유 pg의 새 database에 접속). 신규 브랜드 DB는 `deploy/postgres/create-instance-db.sh`(멱등). 백업은 `DB_NAMES` 다중. nginx·cloudflared는 1개 공유(server_name·ingress만 추가). 검증(실 Docker): config 3종 valid·create-instance-db.sh end-to-end·`shared-pg` 크로스컨테이너 alias 해석.
- **결정 M11 (이미지 저장 포맷 선택 — 본문 토글·백엔드 AVIF)**: 프로토타입(`editor.html`)에 설계만 있던 "저장 포맷 override 토글 + 사이트 기본값"을 구현. **(M11-1 AVIF 인코더)** scrimage엔 avif 인코더가 없어 `scrimage-webp`가 cwebp를 subprocess로 부르는 패턴과 동일하게 **네이티브 `avifenc`(libavif-apps)** 호출 — scrimage 디코드/리사이즈 → 임시 PNG → `avifenc`(--speed 6, -q 63), 런타임 Alpine에 `apk add libavif-apps`(검증: temurin:25-jre-alpine[3.23]→avifenc 1.3.0/aom). 순수 Java avif 인코더 부재로 채택. **(M11-2 포맷 의미)** `auto`=사이트 기본값(`media.default_format`, MANAGED만·기본 webp) 따름 / `webp`·`avif`=thumb·body·large 3종 해당 포맷 / `original`=webp/avif 변환 없이 원본 포맷 유지(단 디코드→같은 포맷 재인코딩으로 **EXIF/GPS 메타데이터는 제거** — 프라이버시), 애니메이션 GIF는 passthrough. **(M11-3 소셜 호환)** 포맷 토글은 **본문 에디터 이미지에만**, **커버/OG(`ImagePicker`)는 webp 고정**(`uploadImage(file,alt,"webp")`로 명시 — 카카오·페북 OG 스크래퍼 avif/webp 미지원 위험 차단). **(M11 보안)** AVIF는 업로드당 subprocess 3개 → `Semaphore`(코어 수)로 동시성 캡·`RATE_LIMITED`(429)·타임아웃 15s, 메가픽셀 가드(>40M px 422)로 디코드 폭탄 방지, 자식 출력은 임시파일 redirect(파이프버퍼 데드락 회피). nginx `/uploads`는 `image/avif` MIME를 명시(버전 무관)하되 `image/svg+xml`은 제외(저장형 XSS 표면 차단 — 백엔드가 svg 미생성). `ProcessBuilder` 리스트 인자(쉘 미경유)·임시파일명 무작위(사용자 입력 argv 미유입).
- **결정 M12 (에디터 텍스트 서식 8종 — 살균 허용표 정합)**: 본문 에디터(TipTap v3) 툴바에 H3·순서목록·취소선·밑줄·정렬·형광펜·표·체크박스목록 추가. 핵심은 **에디터 출력 마크업 ↔ `HtmlSanitizer` 허용표 정합**(M6-FE-3) — 살균표에 없는 마크업은 발행 시 제거되므로 프론트(확장·버튼·`.prose`)와 백엔드(허용)를 짝으로 구현. 이미 허용: H3·순서목록(`<ol>`)·취소선(`<s>`). 추가: `<u>`·`<mark>`. **(M12-1 정렬)** TextAlign 기본 inline-style 방식 + 살균 후처리 `applyAlignStylePolicy`로 `text-align`을 `{left,center,right,justify}` **allowlist 재조립**(부분매칭·blocklist 아님 — `url()`/`expression()`/`!important`/추가선언 전탈락, p·h2·h3·h4에만 `style` 허용). **(M12-2 표)** 기본 `@tiptap/extension-table`은 `resizable:false`여도 getHTML에 `<colgroup>`·`style`을 직렬화 → `TableClean`(renderHTML 오버라이드)으로 제거, 살균표의 table~td(+colspan/rowspan) 그대로 통과. **(M12-3 체크박스)** 발행 본문에 `<input>` 미포함(보안) — 에디터는 TipTap 기본 input(상호작용), 살균이 input/label/span 제거하고 `ul.task-list>li.task-item[data-checked]`만 보존(class 화이트리스트·data-checked 값 검증·소문자 정규화), 공개 `.prose`가 `data-checked`로 CSS 체크박스(`::before`) 렌더(비상호작용). 단 저장 본문은 `data-type`이 제거되므로 TaskList/TaskItem `parseHTML`을 **class 매처(`ul.task-list`/`li.task-item`)로 오버라이드**해 재편집 라운드트립 보존(M10 `data-internal` 패턴, code-review HIGH 반영). 밑줄은 StarterKit v3 번들이라 별도 설치 안 함. 살균 34 tests(우회·breakout 포함) green, security-review 악용결함 0.
- **결정 M13 (이미지 미디어 라이브러리 — 영구·DB 기반)**: 기존 업로드는 파일이 공유 `/uploads`에 UUID로만 쌓이고 DB 기록·목록 UI가 없어 **다른 글의 이미지 재사용이 불가**했다 → 영구 `media` 테이블 신설(세션 스코프 A안 폐기). **(M13-D1 영구화)** 업로드 시 `media`(url·variants·alt·w/h·format·size·content_hash·original_filename·usage·uploaded_by·created_at) 기록 → 라이브러리가 `GET /api/admin/media` 페이징·검색으로 조회, 모든 글에서 재사용. 멀티 인스턴스는 공유 pg+DB 분리(M11′)라 테이블이 사이트별 격리. **(M13-D1b dedup)** `auto`를 webp/avif로 먼저 해석한 뒤 **(원본 바이트 SHA-256, 포맷) 복합 UNIQUE** — 같은 파일·포맷 재업로드는 기존 레코드 반환(디스크 중복 방지), 동시 업로드 UNIQUE 충돌은 재조회로 흡수. **(M13-D2 살균)** `<figure class="tt-figure"><img><figcaption>` — `HtmlSanitizer`에 figcaption(텍스트·속성 0)·`ALLOWED_FIGURE_CLASSES`={embed,tt-figure}, `data-media-id`는 미허용→**발행 시 제거**. **(M13-D2b 사용판정)** 발행 시 data-media-id가 제거되므로 "이 글에 사용 중"·"본문 위치"·재편집 복원은 모두 **img src URL ↔ media.url 매칭**(data-media-id 미의존), 사이드 패널/탭/배지는 **에디터 본문 Figure 노드 attr에서 직접 도출**(페이징 독립). **(M13-D5 삭제)** 라이브러리 삭제는 `post.body LIKE '%url%'`(와일드카드 escape) ref-count 검사 — 다른 글 참조 중이면 **409 차단**(공유 파일 오삭제 방지), 미참조면 variants 디스크 파일 전부+레코드 삭제(204). 미참조 일괄 정리는 **M14 GC**로 분리. **(M13-D6 백필 없음)** 기존 글의 과거 이미지는 라이브러리에 노출 안 함(신규 업로드부터 기록). **(M13-D7 커버/OG 포함)** 커버/OG `ImagePicker`도 본문과 동일 `/api/admin/upload`를 쓰므로 **단일 엔드포인트 기록만으로 자동 포함**(저장 포맷은 webp 고정 유지, `usage="cover_og"` 메타 기록). **(M13-D8 파일명)** 업로드 모달에 파일명 입력 — 비우면 첨부 파일 원본명 사용, 살균(경로구분자·제어문자 제거·120자 캡), 디스크 key는 UUID 샤딩 유지(파일명은 메타·검색용 only — 트래버설 차단). 디자인 시안 `doc/reference/admin/editor-media.html`+`editor-media-permanent.js` 이식. 검증: 백엔드 290 tests green·프론트 tsc/build green·verifier APPROVE·security LOW(0 blocking)·code-review 0 blocker(MEDIUM 3건 수정).
- **결정 M14 (orphan 미디어 GC — 파괴적·안전 우선)**: M13 영구 `media` 테이블은 "레코드 존재 ≠ 참조"라 라이브러리에 올렸다 안 쓴 미참조 레코드와, 본문에서 뺐지만 파일이 남은 orphan이 누적된다. M13.1 `DELETE`(참조 중 차단)와 상보적으로, GC는 **미참조분의 일괄 정리** 담당. **(M14-D1 참조 소스=최대 포괄)** `post.body`·`cover_image`·`og_image` + `site_setting` 전 값(JSONB·중첩 홈빌더 블록) + `admin_user.avatar` + `review_detail.verdict_summary` + `category.description`를 한 텍스트 blob으로 모아 media의 base/variant url이 **substring으로 나타나면 보존**(누락=오삭제라 스키마 전 텍스트/이미지 컬럼 망라). url은 `/uploads/{date}/{uuid}.{ext}` 형식이라 substring 충돌은 *과보존* 방향뿐(오삭제 0). **(M14-D2 정리 2종)** ① 어디에도 미참조 `media` 레코드→레코드+variants 파일 전부 삭제 ② 레코드도 없고 참조도 없는 순수 orphan 디스크 파일 삭제. **(M14-D3 트리거 둘 다)** `POST /api/admin/media/gc?dryRun=`(**SUPER_ADMIN 전용**·SecurityConfig에서 `/media/gc`를 `/media/**` EDITOR보다 먼저 매칭·dryRun 기본 true·실삭제 중복 실행은 AtomicBoolean 가드로 409) + `@Scheduled` 스케줄러(`app.media.gc.scheduler.enabled` 기본 **false** opt-in·`.dry-run` 기본 **true**·`.cron` 기본 새벽4시). **(M14-D4 보존기간)** `app.media.gc.retention-days`(기본 7) — `media.created_at`/파일 mtime이 N일 미만이면 제외(작성 중 글·방금 올린 이미지 보호), NULL 타임스탬프는 "최근"으로 간주(fail-safe). **(M14-D5 안전)** dry-run 기본·삭제 로그(개수·바이트·경로)·트래버설 차단(`LocalStorageService` walk는 symlink 미추종+루트 containment 재검증, 삭제는 `keyFor`/`resolveSafe` 경유·numeric id만 수신)·freedBytes는 삭제 파일 실크기 합산·멀티 인스턴스는 DB+`/uploads` 볼륨 분리로 독립. 프론트는 설정 미디어탭에 SUPER_ADMIN 전용 "미사용 미디어 정리"(미리보기 dry-run→확인 모달→삭제). 검증: 백엔드 301 tests green·프론트 tsc/build green·verifier(lead 직접 재현)·security LOW(0 blocking·4대 위협 차단)·code-review APPROVE(0 blocker/high). **실제 정리 실행은 실배포 시 운영자가 dry-run 확인 후 수행(M14.3).**
- **결정 M16 (사이트 설명 동적화)**: M9가 사이트명을 DB 기반으로 바꿨듯, `lib/site.ts`의 하드코딩 상수 `SITE_DESCRIPTION`을 브랜드 설정 기반 동적값으로 전환. **사이트 전역 기본 메타 설명**(검색 스니펫·og:description·RSS channel)이며 글 단위 SEO 메타 설명과는 별개다. `BrandingConfig` record에 `description`(선택·≤200자 서버 검증, 공개 노출 — branding은 이미 PUBLIC_KEY) 추가 → 관리자 PUT·공개 GET 모두 같은 record라 자동 반영. 프론트 `getSiteDescription()`(`branding.description`→없으면 `SITE_DESCRIPTION` 상수 폴백, `getSiteName`과 동형·settings 태그 캐시 공유)을 소비처 3곳(`app/layout.tsx` 루트 메타·`app/(public)/page.tsx` 홈·`app/rss.xml/route.ts` 피드)에 연결. (`lib/seo/metadata.ts`는 description을 인자로 받을 뿐 상수를 직접 안 써 제외.) `BrandTab`에 "사이트 설명" textarea(탭별 저장 흐름 그대로). XSS: RSS는 `cdata()`(]]> 이스케이프)·메타는 Next Metadata 속성 이스케이프로 안전. 검증: 백엔드 303 tests green(description 왕복·공개 노출·200자 422 신규 2건)·프론트 tsc/build green.
- **결정 M15 (공개 다크테마 Dimmed Gray — 다크 표면 hue 고정)**: 공개 다크 팔레트를 웜/저명도(hue 60·bg `oklch(0.165)`)에서 **쿨 그레이(hue 255)·한 단계 밝게**(bg 0.25·surface 0.298·border 0.4·text-faint 0.67)로 교체. 실구현 다크는 **두 곳**에 존재 — ① `globals.css` 정적 `html[data-theme="dark"]`(폴백 + buildTokens 가 안 만드는 `--auto`/`--it`/`--ad-*` 의 출처) ② `lib/theme.ts buildTokens` 다크 분기(공개 사이트는 DB 테마가 globals 를 런타임 덮음). **둘을 함께** 갱신해야 DB 테마가 옛 팔레트로 되돌리지 않는다. 핵심 결정: **시드 톤이 `warm`(불변 마이그레이션)이라**, buildTokens 다크 표면(bg·surface·border·text)을 **톤(h)·accent 와 무관하게 쿨그레이 255 로 고정**(레퍼런스가 다크 표면 hue 를 분리·고정한 의도 일치) — 톤 선택은 라이트 모드·accent 계열에만 영향. accent-strong/soft 만 accent 에서 유래. 부수 변경: `.mark.has-img` 추가(M9 공개 헤더가 `Brand.tsx` 에서 이미지 로고에 `mark has-img` 를 쓰는데 globals 에 규칙이 없어 모노그램 배경이 남던 갭 보강), `.legal-page` 는 실 법적 페이지(about/terms/…)가 사용하므로 **유지**(레퍼런스 prototype 의 삭제는 미반영). 라이트 무변경·관리자 셸(admin.css) 다크는 별개·무변경. 검증: 프론트 tsc/build green, 대비 적정(text 0.945 on bg 0.25). 실환경 다크 토글·테마저장 대조(M15.2)는 실배포 시.
- **결정 M17 (미디어 라이브러리 북마크 — 사이트 공용·GC 제외)**: 영구 라이브러리가 커질수록 자주 쓰는 이미지를 빠르게 꺼내 쓰도록 북마크(즐겨찾기) 추가 — 셀 우상단 토글 + **전체 / 이 글에 사용 / 북마크** 3탭. **(M17-D1 범위=사이트 공용)** `media.bookmarked` 불리언 1개(마이그레이션 V4 + `WHERE bookmarked` 부분 인덱스)로 단순화 — 운영자별 join 테이블이 아니라 전 운영자 공유(1인/소수 운영 적합). `PATCH /api/admin/media/{id}/bookmark`(set 멱등·EDITOR↑·CSRF·빈 바디 null 422), `GET ?bookmarked=true`(q·페이징과 AND, count 동일 필터), `MediaItem.bookmarked` 노출. **(M17-D2 GC 제외)** 북마크된 미참조 미디어는 orphan GC(M14)에서 제외 — `MediaGcService`가 북마크 url을 referenced 집합에 넣어 **레코드+variants 디스크 파일 둘 다 보존**(="보관" 의도, 미참조·보존기간 지나도 미삭제). 북마크 안 한 미참조는 정상 삭제(과보존만, 누락 0). 프론트는 낙관적 토글(실패 롤백)·모달 오픈 시 북마크 eager 로드(카운트 정확)·미로드 본문 이미지(synthetic) 버튼 비노출·PATCH를 CSRF MUTATING에 추가. 검증: 백엔드 313 tests green(토글·필터·GC제외·빈바디422·CSRF403)·프론트 tsc/build green·verifier+code-review APPROVE(0 blocker/high).
- **결정 M18 (본문 이미지 사이즈 프리셋 — 클래스 기반·살균 정합)**: 에디터 본문 이미지(커스텀 `ttFigure` 노드)에 크기 프리셋 **작게/기본/와이드**. TipTap 기본 `@tiptap/extension-image`는 리사이즈 UI가 없어 커스텀 Figure 노드에 추가. **드래그 자유폭이 아니라 프리셋 클래스 방식 채택** — 발행 마크업이 살균을 통과해야 하므로(M6-FE-3) 인라인 `style`/임의 width는 제거되고, `figure.tt-figure.size-sm`/`.size-wide` 클래스만 `ALLOWED_FIGURE_CLASSES` 화이트리스트로 보존(임의 `size-*`는 제거). `size` 속성은 `rendered:false`로 두고 renderHTML이 클래스만 합성·parseHTML이 저장본 클래스에서 복원(M12 task-list/M13 패턴 라운드트립). NodeView에 프리셋 토글 바(비편집 DOM — `getHTML()` 직렬화는 renderHTML 경유라 토글 바 미포함, 이중방어로 살균도 `div.tt-figsize`·`button` 제거). **(M18 핵심·반응형)** 와이드 breakout은 **레이아웃별 분기**: SINGLE(`.wrap:not(.layout)`, article-wrap이 뷰포트 중앙)에서만 viewport-안전 breakout(`width:min(1080px, 100vw-48px)`+`margin-left:50%`+`translateX(-50%)` → 거터 보장·어떤 폭도 가로 overflow 0), STANDARD(`.wrap.layout` 비대칭 3컬럼)는 `width:100%`(컬럼 꽉, 더 넓힐 공간 없음). size-sm은 가운데·`max-width:min(360px,55%)`·img `width:auto`(작은 이미지 강제확대 방지). 검증: 백엔드 318 tests green(살균 size 5건)·프론트 tsc/build green·verifier APPROVE·code-review(HIGH size-wide overflow→SINGLE 한정으로 수정·MEDIUM·LOW 반영). 실환경 시각확인(M18.3)은 실배포 시.
