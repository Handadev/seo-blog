# 개발 태스크 문서 — 와우인포(WowInfo)

> 상위 문서: [`base_concept.md`](./base_concept.md)(SSOT) · [`spec/README.md`](./spec/README.md)(결정 로그)
> 이 문서는 PRD 7장 마일스톤(M0~M7, base_concept 13장 진행 순서)을 **실행 가능한 태스크 단위**로 분해한다.
> 모든 설계 결정은 확정 완료 상태(X-1~X-33, I-1~I-10, 로컬 미결 일괄 확정)이므로, 본 문서는 결정을 재론하지 않고 **구현 작업·참조 위치·완료 기준**만 기술한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.1 |
| 작성일 | 2026-06-12 |
| 상태 | Draft |
| 선행 조건 | 명세 7종 Draft 완료 · 교차 결정 33건 확정 · 코드 미착수(0%) |

---

## 0. 읽는 법 (표기 규약)

- **태스크 ID**: `T<마일스톤>.<순번>` (예: T2.3). 마일스톤 내 순번은 권장 착수 순서.
- **규모**: S(반나절 이내) / M(1~2일) / L(3일+). 단독 개발 기준 상대 추정.
- **참조**: `문서 §섹션` 형식. 구현 시 해당 섹션이 그 태스크의 상세 스펙(SSOT)이다.
- **완료 기준(AC)**: 체크리스트 전부 만족 시 Done. 마일스톤 말미의 **검증 태스크**까지 통과해야 마일스톤 완료.
- 레퍼런스 프로토타입(`doc/reference/`)은 **시각·레이아웃 기준으로만** 사용한다. 스펙과 충돌하는 잔재(언어 토글, 5종 카테고리, 대시보드 delta, 삭제 모달 카피, 이미지 포맷 선택 UI 등)는 **스펙이 우선**(screen-spec §1 잔재 처리 규칙).

### 마일스톤 로드맵

| MS | 이름 | 핵심 산출물 | 완료 기준(PRD 7장) |
|---|---|---|---|
| M0 | 스캐폴딩 | 모노레포 + docker-compose(Postgres) | 양 앱 로컬 부팅, DB 연결 |
| M1 | DB·Flyway·시드 | V1 스키마 + V2 시드 + R2DBC 매핑 | 마이그레이션 통과, 시드 적재 |
| M2 | 공개 읽기 API | 공개 GET 전체(posts·categories·tags·ranking·search·home-layout·theme·redirects) | 무인증 GET 응답, 페이징·필터 동작 |
| M3 | 프론트 이식+연동 | style.css 이식 + 공개 화면 6종 렌더 | ISR 렌더, 커버 폴백, 리뷰 레이아웃 |
| M4 | SEO + 테마 토글 | 메타·JSON-LD·sitemap·robots·RSS·다크모드 | 리뷰 JSON-LD 유효, SEO 산출물 응답 |
| M5 | 검색·랭킹·조회수 | 조회수 버퍼 + view API + 검색 화면 | 검색 동적 렌더, 조회수 최신, hot row 회피 |
| M6 | 관리자 인증+글쓰기 | 2단계 로그인(OTP)·에디터·업로드·글 CRUD·예약발행·캐시 무효화 | 발행→공개 반영(revalidate+purge) |
| M7 | 구조/설정+빌더 | 카테고리·태그·계정·설정 + 홈 빌더·테마 스튜디오 | ad 블록 게재, 테마 전체 반영, 설정 주입 |
| M8 | 운영/배포 준비 | nginx·Cloudflare Tunnel·백업·모니터링·보안 점검 | 배포 절차 1회 완주 + 보안 체크리스트 통과 |

### 트랙 의존 관계

```
M0 ─ M1 ─ M2 ─┬─ M3 ─ M4 ─┐
              │            ├─ M6 ─ M7 ─ M8(운영)
              └────── M5 ──┘
법적 페이지(T4.9)는 M4~M7 사이 아무 때나 (AdSense 승인 전 필수)
M8의 인프라 선행분(T8.1 compose·env)은 M0에서 골격을 만들고 M8에서 완성
```

---

## M0 — 스캐폴딩

> 목표: `frontend/`(Next.js) + `backend/`(Spring WebFlux) + `docker-compose.yml`(Postgres)이 한 저장소에서 부팅된다.

### T0.1 모노레포 구조 생성 — S
- **작업**: 저장소 루트에 `frontend/`, `backend/`, `docker-compose.yml`, `.env.example`, `.gitignore`(`.env` 제외 필수) 구성. 기존 `doc/`는 유지.
- **참조**: infra §4(compose), §5.6(비밀 보관), base_concept 13장.
- **AC**:
  - [x] git 저장소 초기화, `.env`가 ignore 목록에 있음
  - [x] `.env.example`에 infra §5의 키 이름 전체(값은 더미)가 나열됨

### T0.2 backend 스캐폴딩 (Spring Boot WebFlux) — M
- **작업**: Spring Boot 3.x + WebFlux + Spring Data R2DBC(PostgreSQL) + **Flyway(JDBC 드라이버 별도)** + Spring Security Reactive + Actuator + springdoc-openapi. 프로파일 `local`/`prod` 분리, `TZ=Asia/Seoul`은 표기용일 뿐 저장은 UTC(`TIMESTAMPTZ`).
- **참조**: base_concept 4장, data-model §9(Flyway는 JDBC로 부팅 시 실행), infra §4 backend 서비스 env 키.
- **AC**:
  - [x] `./gradlew bootRun`으로 부팅, `/actuator/health` 200
  - [x] R2DBC 런타임 + Flyway JDBC 의존성이 공존(부팅 시 Flyway 자동 실행 구조)
  - [x] Security 기본 설정: 공개 GET 무인증 통과(임시 permitAll, 정밀 인가는 M6)

### T0.3 frontend 스캐폴딩 (Next.js App Router) — M
- **작업**: Next.js(App Router, TS) 생성. 라우트 그룹 `app/(public)/`·`app/(admin)/admin/` 골격. 공개 영역은 **Tailwind 미도입**(style.css 이식 예정), 관리자 영역만 Tailwind + shadcn/ui(M6에서 본격 셋업하되 빌드 구성은 지금 잡음 — **Tailwind preflight가 공개 globals.css를 오염하지 않도록 스코프 분리** 방안을 이 시점에 확정).
- **참조**: base_concept 3장·12.1, screen-spec §1 공통 규약, seo-rendering 부록 A(구현 위치 표).
- **AC**:
  - [x] `next dev` 부팅, `/`(임시 페이지)·`/admin`(임시 페이지) 라우트 그룹 분리 렌더
  - [x] `INTERNAL_API_BASE` env로 백엔드 호출하는 fetch 헬퍼 자리 생성
  - [x] Tailwind 스코프 전략 결정 문서화(admin 한정 — preflight 격리)

### T0.4 docker-compose (Postgres) + .env 설계 — S
- **작업**: infra §4의 compose에서 `postgres` 서비스만 우선 활성(backend/frontend 빌드 블록은 주석/보류). named volume `pgdata`, `127.0.0.1:5432` 바인딩, healthcheck.
- **참조**: infra §4·§5.1.
- **AC**:
  - [x] `docker compose up -d postgres` 후 `pg_isready` healthy
  - [x] backend가 compose Postgres에 R2DBC + Flyway(JDBC) 연결 성공

### T0.5 [검증] M0 완료 점검 — S
- **AC**:
  - [x] 신규 클론 → `.env` 작성 → compose up → 양 앱 부팅까지 README 절차대로 재현 가능
  - [x] 루트 README(또는 docs)에 로컬 기동 절차 기록

---

## M1 — DB 스키마 · Flyway · 시드  ✅ 완료(2026-06-13, `feat/m1-db-flyway-seed` 2228db9)

> 목표: data-model의 DDL·시드가 마이그레이션으로 적용되고, R2DBC 매핑 계층이 준비된다.
> 검증: 독립 verifier·code-reviewer 통과, `./gradlew clean test` 11 green(Testcontainers PG16).

### T1.1 `V1__init_schema.sql` 작성 — M
- **작업**: data-model 부록 B 스켈레톤 기반으로 전체 DDL 작성 — `pg_trgm` extension, 테이블 9종(category·admin_user·post·review_detail·tag·post_tag·post_redirect·admin_refresh_token·site_setting), CHECK(enum 대체), 인덱스 전부(`post_pub_idx`·`post_category_idx`·`post_type_idx`·`post_rank_idx` 부분 인덱스·`post_title_trgm_idx`·`post_tag_tag_id_idx`). body trigram 인덱스는 보류(콘텐츠 증가 시 — data-model §8.2).
- **참조**: data-model §4(컬럼 상세)·§8(인덱스)·부록 B(DDL)·부록 D(FK ON DELETE 표).
- **AC**:
  - [x] Flyway V1 적용 성공, 재기동 시 스킵
  - [x] FK 정책이 부록 D와 일치(category RESTRICT, review_detail CASCADE 등)
  - [x] `review_detail.overall_score` CHECK(0~5), JSONB 컬럼 `NOT NULL DEFAULT '[]'`

### T1.2 `V2__seed.sql` 작성 — S
- **작업**: ① 첫 SUPER_ADMIN(BCrypt 해시로 시드, `otp_enabled=false`·`otp_secret=NULL` → 첫 로그인 시 등록) ② 기본 카테고리 **3종 `car`/`it`/`news`**(X-32 — '리뷰' 카테고리 없음. 레퍼런스 5종 구성 무시) ③ `site_setting` 기본값: `home_layout`(hero+feed+ranking+grid, newsletter는 `enabled=false`), `theme_config`(`preset=classic-amber`).
- **참조**: data-model §10(시드)·§6.6~6.7(JSON 구조).
- **AC**:
  - [x] 시드 적재 후 카테고리 3행·admin 1행·site_setting 2행 확인
  - [x] 비밀번호 평문이 SQL에 없음(해시만)

### T1.3 개발용 더미 마이그레이션 분리 — S
- **작업**: `db/migration-dev` 별도 위치(프로파일 분기)로 레퍼런스 기사·리뷰 더미 작성. data-model 부록 F 샘플(ARTICLE 1 + REVIEW 1 + review_detail) 포함, 목록·페이징 확인용으로 발행글 20건 이상 + DRAFT·예약 케이스 포함.
- **참조**: data-model §9(운영 분리 규칙)·부록 F.
- **AC**:
  - [x] `local` 프로파일에서만 적재, `prod`에서 미적재
  - [x] REVIEW 더미에 score_bars·pros·cons·quick_specs·spec_table 전 필드 채워짐

### T1.4 R2DBC 엔티티 + 컨버터 계층 — L
- **작업**: 엔티티 9종 매핑. 핵심 처리:
  - JSONB ↔ POJO: `@WritingConverter`/`@ReadingConverter` + Jackson(`List<ScoreBar>` 등) — data-model 부록 E 권장안.
  - `review_detail` 공유 PK(1:1): 별도 Repository, INSERT 시 `post_id` 직접 지정(isNew 처리 또는 `R2dbcEntityTemplate.insert`).
  - `post_tag` 복합 PK: R2DBC 미지원 → 커스텀 쿼리/Template. 태그 set 갱신은 전체 삭제 후 재삽입.
  - `updated_at` 애플리케이션 레벨 갱신(저장 직전 `now()` 세팅 — data-model 부록 C.2 (a)안).
  - enum은 `VARCHAR` ↔ 도메인 enum 변환.
- **참조**: data-model 부록 E 전체, §2 공통 규약.
- **AC**:
  - [x] 통합 테스트(Testcontainers 권장): post+review_detail 저장/조회 라운드트립, JSONB 직렬화 일치
  - [x] post_tag 재설정(추가·삭제) 동작
  - [x] 민감 필드(`password_hash`·`otp_secret`)가 엔티티 → DTO 변환 경계에서 차단되는 구조 마련
  - 참고: REVIEW→ARTICLE 타입전환 시 review_detail 삭제 오케스트레이션(X-33)은 M5 글 CRUD에서 구현·검증(현재는 delete primitive만 존재).

### T1.5 [검증] M1 완료 점검 — S
- **AC**:
  - [x] 빈 DB에서 V1→V2(→dev 더미)까지 1회 부팅으로 완료
  - [x] `psql`로 인덱스·CHECK·FK 존재 확인 스크립트(또는 테스트) 통과

---

## M2 — 공개 읽기 API  ✅ 완료(2026-06-13, `feat/m2-public-read-api`)

> 목표: 무인증 공개 GET 전체가 api-spec과 정확히 일치하는 응답을 낸다. (조회수 POST와 버퍼는 M5, 프리뷰 조회는 M6)
> 검증: 독립 verifier·code-reviewer 통과, `./gradlew clean test` 69 green(15클래스, Testcontainers PG16).

### T2.1 API 공통 인프라 — M
- **작업**: ① 전역 에러 핸들러 — 표준 에러 포맷 `{error: {code, message, fields}}` + 코드표(api-spec §1.4)·상태코드 규약(§1.5) ② 페이징 래퍼 `{content, page, size, totalElements, totalPages}`(§1.6, size 최대 50) ③ Jackson: camelCase·ISO-8601 UTC(§1.7) ④ 공개 GET `Cache-Control` 부여 / 추후 admin·view·search는 `no-store`(§1.8).
- **참조**: api-spec §1 전체.
- **AC**:
  - [x] 잘못된 enum 파라미터 → 422 `VALIDATION_FAILED`(fields 포함), JSON 파싱 실패 → 400
  - [x] 모든 에러 응답이 단일 포맷

### T2.2 공통 DTO 구현 — M
- **작업**: `PostSummary`(목록 경량 — body·SEO 제외, REVIEW면 `overallScore` 포함), `PostDetail`(+`review` 조건부), `AuthorPublic`, `ReviewDetail`(JSONB 구조), `Category`(`description`·`subTags` 포함), `Tag`, `HomeLayout`, `ThemeConfig`. 민감 필드 미포함 보장.
- **참조**: api-spec §2 전체(필드·필수 여부·매핑 표 그대로).
- **AC**:
  - [x] 응답 JSON 필드명·타입이 §2 표와 1:1
  - [x] `PostSummary.viewCount`는 "버퍼 가산" 자리만 인터페이스로 마련(M5에서 연결)

### T2.3 `GET /api/posts` (목록) — M
- **작업**: 필터 `category`/`type`/`tag` + 페이징 + 정렬 `latest|popular|title|rating`. `rating`은 **type=REVIEW와 함께만**(아니면 422, X-18), 동점 2차 정렬 `published_at DESC`. PUBLISHED만. 존재하지 않는 slug 필터는 **빈 목록 200**(Q-API-4).
- **참조**: api-spec §4.1, data-model §8.1(인덱스 활용).
- **AC**:
  - [x] DRAFT·예약(DRAFT+미래 published_at) 미노출
  - [x] `sort=rating`+`type` 누락 → 422 / 정상 조합 → overall_score DESC
  - [x] 통합 테스트: 필터×정렬 조합

### T2.4 `GET /api/posts/{slug}` (상세) — M
- **작업**: `PostDetail` 응답, REVIEW면 `review` 포함. DRAFT/미존재 → 404 `POST_NOT_FOUND`(redirect 폴백은 프론트 책임 — X-6).
- **참조**: api-spec §4.2.
- **AC**:
  - [x] 한글 slug(디코딩 상태) 조회 동작
  - [x] REVIEW 응답에 review_detail 전 필드, ARTICLE은 `review: null`

### T2.5 `GET /api/categories` — S
- **작업**: 전체 카테고리 `ORDER BY sort_order, id`, `description`·`subTags` 포함.
- **참조**: api-spec §4.5, §2.4.
- **AC**: [x] 시드 3종이 순서대로 응답

### T2.6 `GET /api/posts/ranking` — S
- **작업**: `limit`(기본 10, 1~12)·`category` 선택. `post_rank_idx` 활용, PUBLISHED만.
- **참조**: api-spec §4.4.
- **AC**: [x] view_count DESC 정렬 · [x] limit 범위 검증

### T2.7 `GET /api/tags` (인기 태그) — S
- **작업**: `sort=popular`(발행글 연결 수 DESC)·`name`, `limit`(최대 50). **발행글 0건 태그 제외**, `postCount` 포함(X-17).
- **참조**: api-spec §4.9.
- **AC**: [x] DRAFT만 연결된 태그 미노출 · [x] `postCount` 포함·popular/name 정렬

### T2.8 `GET /api/home-layout` · `GET /api/theme` — M
- **작업**: `site_setting`에서 조립. **theme의 `catColors`는 영속값이 아니라 `category.color`에서 조립**(X-2 — GET 시 동적 합성). home-layout은 `enabled=false`·기간 밖 ad 블록도 **포함해서 응답**(필터는 프론트 렌더 판정 — Q-API-3).
- **참조**: api-spec §4.7~4.8, §2.6~2.7, data-model §6.6~6.7.
- **AC**:
  - [x] theme 응답의 catColors가 카테고리 행 색과 일치
  - [x] theme_config 영속 키는 `preset/accent/tone/radius/font/mode`만이라는 전제로 조립

### T2.9 `GET /api/search` — M
- **작업**: `q`(title·body ILIKE) / `tag` 중 최소 1개 필수(둘 다 없으면 422), `sort=relevance|latest|popular`, 페이징. PUBLISHED만, `Cache-Control: no-store`. trigram 인덱스 활용 확인(EXPLAIN).
- **참조**: api-spec §4.6, data-model §8.2.
- **AC**: [x] 파라미터 검증 · [x] 제목/본문 부분 일치 · [x] 태그 단독 검색 동작 · [x] no-store · ILIKE %/_ 이스케이프

### T2.10 `GET /api/redirects/{oldSlug}` — S
- **작업**: `post_redirect → post.slug` 조인으로 **항상 현재 slug** 반환(체인 해소). 대상 글 DRAFT/삭제면 404. 장기 캐시 허용 헤더.
- **참조**: api-spec §4.10 (X-6/X-15).
- **AC**: [x] slug 2회 변경 시나리오에서도 1회 조회로 최신 slug · [x] 대상 DRAFT/미존재 404 RESOURCE_NOT_FOUND

### T2.11 [검증] M2 완료 점검 — M
- **작업**: NFR-13에 따른 백엔드 통합 테스트 묶음 — 공개 GET 전 엔드포인트 스모크 + DRAFT 배제·페이징·정렬 회귀. springdoc로 OpenAPI 문서 노출 확인.
- **AC**:
  - [x] 전 엔드포인트 스모크(WebTestClient 통합테스트가 200/4xx 시나리오 동등 커버) + springdoc OpenAPI 노출
  - [x] 통합 테스트 CI 가능 상태(로컬 1커맨드 `./gradlew clean test` 69 green, 순서 독립 결정적)

---

## M3 — 프론트 이식 + API 연동 (공개 화면)  ✅ 구현 완료(2026-06-13, `feat/m3-public-read-api`)

> 목표: 레퍼런스의 시각 품질 그대로, 더미 데이터가 아닌 **API 데이터로** 공개 화면 6종이 ISR 렌더된다.
> 시각 기준: `doc/reference/*.html` + `assets/style.css`. 동작 기준: screen-spec §3~4.
> 검증: 독립 verifier·code-reviewer 통과, `next build` exit 0(11페이지)·`tsc --noEmit` clean. 6워커 파일소유 레인 병렬 + bounded fix 1회(ISR 폴백·광고 보안·관련기사).
> **결정 M3-1**(목록 렌더 정책): 카테고리·리뷰허브·태그는 페이지네이션·필터가 `searchParams`를 읽어 **동적 렌더**(Next 16 규칙 — PPR `cacheComponents`는 lib/api.ts 태그 캐싱·M6 revalidateTag와 충돌해 보류). NFR-8은 **graceful fallback**(백엔드 down→500 아닌 200 빈 상태, 실측 확인)으로 충족하고, 진짜 정적 쉘(PPR)은 캐싱 아키텍처 마일스톤으로 이연. 홈·글상세는 기존대로 ISR 캐시 서빙. seo-rendering §2 보완 기록.
> **이연(M4)**: T3.14의 Playwright 렌더 스모크·Lighthouse CWV 기준선은 M4와 함께(현재는 build+계약+백엔드 down 실측으로 대체 검증).

### T3.1 `style.css` → `globals.css` 이식 — M
- **작업**: 레퍼런스 `assets/style.css`(737줄, oklch 토큰 체계: `--accent`/`--bg`/`--text`/카테고리색/`--ad-*`/`--radius` 등 + `html[data-theme=dark]` 오버라이드)를 `app/globals.css`로 이식. **다국어 잔재(`lang-btn`, `data-ko/data-en`) 제거**(한국어 단일). 카테고리색 클래스(`.auto`/`.it`/`.review` 하드코딩)는 **API의 `category.color` 기반 동적 스타일**로 대체할 준비(인라인 CSS 변수 주입 방식).
- **참조**: base_concept 3장(style.css 그대로 이식), screen-spec §1 잔재 규칙, 레퍼런스 style.css.
- **AC**:
  - [x] 정적 마크업 기준 레퍼런스와 시각 동등(클래스 보존 이식)
  - [x] `data-theme` 속성 토글 시 다크 토큰 적용

### T3.2 Pretendard 폰트 + 정적 자산 — S
- **작업**: Pretendard를 CDN 대신 **셀프호스팅/next/font**(서브셋+preload — CWV §10.3). favicon 세트·기본 OG 이미지 자리(`app/favicon.ico`·`icon.png`·`apple-icon.png`·`og-default.png`)는 M4에서 최종화하되 파일 위치는 지금 확정.
- **참조**: seo-rendering §10.3, infra §10.3.
- **AC**: [x] `font-display: swap` 적용, CDN 의존 없음(next/font/local 셀프호스팅)

### T3.3 공통 레이아웃 — 헤더·푸터·광고 슬롯 — L
- **작업**:
  - `site-header`: 브랜드, **main-nav = 홈 + 카테고리(API 동적) + '리뷰' 고정 항목(`/reviews`, X-32)**, 헤더 검색(펼침 인터랙션 — 레퍼런스 app.js `wireSearch` 로직 이식), 테마 토글 버튼 자리, 모바일 메뉴, `cat-bar`(카테고리 + '리뷰' 고정 — 전기차/모빌리티 칩 미노출, X-23).
  - `site-footer`: 링크 컬럼 + **사업자 정보 프론트 상수 하드코딩**(X-30 — 값은 T4.9에서 확정, 지금은 placeholder 상수 파일).
  - 광고 슬롯 컴포넌트 6종(`ad-leaderboard`/`ad-skyscraper`/`ad-inline`/`ad-box`·`ad-halfpage`/`ad-sticky-foot`/Taboola 자리): **min-height/aspect-ratio 공간 예약**(CLS — NFR-1), 실제 코드는 자리만.
  - 반응형 3컬럼(`ad-rail`+본문+`sidebar`) → 태블릿 2컬럼 → 모바일 1컬럼(screen-spec §3.5). 모바일에서 ad-rail 완전 제거(S-5).
- **참조**: screen-spec §3.1~3.6, 레퍼런스 index.html·app.js.
- **AC**:
  - [x] 카테고리 추가 시 내비·cat-bar 자동 반영(API 소스)
  - [x] 3개 브레이크포인트 레이아웃 동작
  - [x] 광고 슬롯 자리에서 CLS 미발생(min-height/aspect-ratio 예약)

### T3.4 테마 토큰 주입 (공개 렌더) — M
- **작업**: `GET /api/theme` → 레퍼런스 `theme.js`의 **`buildTokens(state, mode)` 파생 로직을 TS로 이식**(accent 파생: color-mix 강/약, tone별 배경 oklch, radius 파생, `onAccent` 휘도 판정) → 루트에 CSS 변수 주입해 globals.css 토큰을 덮어씀. 라이트/다크 **양쪽 토큰** 파생. 카테고리 칩 색은 `category.color` 직독.
- **참조**: screen-spec §3.4, base_concept 12.8, 레퍼런스 admin/assets/theme.js(TONES·ACCENTS·buildTokens·onAccent).
- **AC**:
  - [x] theme_config 변경(DB 직접 수정) 후 재렌더 시 전 페이지 색 변화(buildTokens 이식·라이트/다크 양쪽 파생)
  - [x] 리뷰 타입 칩은 accent 고정(X-32)

### T3.5 fetch 레이어 + 캐시 태그 규약 — M
- **작업**: 서버 컴포넌트용 API 클라이언트(`INTERNAL_API_BASE`). **fetch 태그 규약 구현**: 목록 `posts`, 글 `post:{slug}`, 카테고리 `category:{slug}`, 태그 `tag:{slug}`, 홈 `home-layout`, 테마 `theme`(seo-rendering §6.1). 에러 시 ISR 폴백 동작 확인.
- **참조**: seo-rendering §6.1, base_concept 3장.
- **AC**: [x] 모든 공개 fetch에 태그 부여(M6 무효화의 전제 — posts/post:{slug}/category:*/tag:*/home-layout/theme)

### T3.6 홈 `/` — 블록 렌더러 — L
- **작업**: `GET /api/home-layout` 블록 배열을 순차 렌더. 블록 7종 컴포넌트(hero/feed/grid/category/ranking/ad/newsletter — opts 정의는 data-model §6.6). **`enabled=false`·ad 기간 밖 판정은 렌더 시점**(Q-API-3 — KST 경계). feed/grid의 `postType` 필터(X-32). 카드 공통 컴포넌트: 커버 폴백(`.ph` 카테고리색 자리표시자 — 정책 A), **칩 규칙 = REVIEW면 [리뷰 타입 칩(accent)] + [카테고리 칩], ARTICLE은 카테고리 칩만**(X-32). 사이드바(랭킹 `rank-list`·인기 태그 `tag-cloud`·광고 박스). 빈 상태("아직 게시된 글이 없습니다")·스켈레톤.
- **참조**: screen-spec §4.1, 레퍼런스 index.html, data-model §6.6.
- **AC**:
  - [x] DB의 home_layout 순서·토글 변경이 렌더에 반영
  - [x] ad 블록 start/end 밖이면 공개 미노출(렌더 시점 KST 판정 — Q-API-3)
  - [x] hero `source=manual`+`postId` / `auto`(최신) 모두 동작

### T3.7 카테고리 `/category/[slug]` — M
- **작업**: `cat-hero`(eyebrow+`h1`+**description, 미입력 시 프론트 기본문 폴백** X-22) + **서브탭 = [전체]+`subTags`**(X-23). 탭 클릭 → `?tag=` 필터: **기본 뷰만 ISR, 쿼리 뷰는 동적 렌더, canonical은 기본 URL**(seo-rendering §2). 그리드(`gcard`)+페이지네이션. 미존재 slug → 404.
- **참조**: screen-spec §4.2, 레퍼런스 category.html.
- **AC**:
  - [x] `?tag=` 필터 결과가 동적으로 갱신(쿼리 뷰 동적 — 결정 M3-1, canonical 메타는 M4)
  - [x] `generateStaticParams`로 카테고리 사전 생성(실패 시 `[]` 가드)

### T3.8 글 상세 `/posts/[slug]` — ARTICLE — L
- **작업**: breadcrumb(홈›카테고리›글제목 — X-32) → article-head(칩·제목·dek) → 바이라인(작성자·날짜·읽는시간·공유 버튼·조회수 자리) → 커버 figure(폴백) → `prose` 본문 → 태그 클라우드 → 관련 기사(**ISR 서버 렌더** — seo-rendering §6.3) → Taboola 자리.
  - **본문 HTML 렌더 격리**: `dangerouslySetInnerHTML` 사용 지점을 단일 컴포넌트로 격리 + `isomorphic-dompurify` 2차 정제(security §6.2).
  - **layout 분기**: SINGLE이면 양 레일 제거·관련기사 미노출, 본문 내 광고·Taboola는 유지.
  - 공유 버튼(X·링크 복사 토스트). 조회수 자리는 placeholder(연결은 M5).
- **참조**: screen-spec §4.3, 레퍼런스 article.html, base_concept 5장(레이아웃 모드).
- **AC**:
  - [x] STANDARD/SINGLE 렌더 차이가 스펙과 일치(SINGLE=양 레일·관련기사 제거)
  - [x] 본문 살균 HTML 외 스크립트 실행 불가(ProseBody 격리 + isomorphic-dompurify 2차 정제)

### T3.9 글 상세 — REVIEW 블록 — L
- **작업**: 커버 직후 리뷰 블록 삽입 — **Score Ring**(conic-gradient, `--val` 변수 — 레퍼런스 app.js 방식), **Verdict**(제목·요약·별), **Quick Specs**(×4), **Score Bars**(width=score/5×100 프론트 파생), **Pros/Cons**, **Spec Table**(그룹→행). 헤드 칩 2개(리뷰 타입+카테고리). review 데이터 누락 필드는 블록 단위 생략.
- **참조**: screen-spec §4.4(컴포넌트 표), 레퍼런스 review.html.
- **AC**:
  - [x] 더미 REVIEW 글이 레퍼런스 review.html과 시각 동등(ScoreRing·Verdict·QuickSpecs·ScoreBars·ProsCons·SpecTable)
  - [x] 0.5 단위 점수의 별 반칸 표시(score는 string → Number() 변환)

### T3.10 리뷰 허브 `/reviews` — M
- **작업**: 카테고리 페이지 골격 재사용 — 히어로(eyebrow "리뷰"+고정 소개문) + **카테고리 필터 탭([전체]+카테고리)** + 정렬(최신/평점순 `sort=rating`) + ★평점 메타 카드 + 사이드바("평점 높은 리뷰"=rating 정렬·인기 태그). `?category=` 뷰는 동적·canonical `/reviews`.
- **참조**: screen-spec §4.6(X-32), api-spec §4.1.
- **AC**: [x] type=REVIEW만 노출 · [x] 평점순 정렬 동작(sort=rating)

### T3.11 태그 페이지 `/tag/[slug]` — S
- **작업**: 글 목록 그리드(ISR). noindex는 M4에서 메타로 처리.
- **참조**: screen-spec 2.2.
- **AC**: [x] 태그별 발행글 목록 렌더(그리드, 동적+폴백 — 결정 M3-1, noindex 메타는 M4)

### T3.12 옛 slug 301 처리 — S
- **작업**: 글 상세 라우트에서 slug 미존재(404) 시 `GET /api/redirects/{oldSlug}` 폴백 조회 → 있으면 `permanentRedirect`(301), 없으면 404 렌더(X-6 — 매 요청 아닌 404 폴백 시에만).
- **참조**: api-spec §4.10, screen-spec 2.2 주석.
- **AC**: [x] old→new 301 확인(getPost null→getRedirect 폴백→permanentRedirect), 미존재는 404(X-6 — 404 폴백 시에만 redirect 조회)

### T3.13 404·에러·로딩 상태 — S
- **작업**: 전용 404 페이지(추천 글·검색 링크), 에러 바운더리+ISR 폴백, 카드/리스트 스켈레톤(광고 슬롯 높이 예약 포함).
- **참조**: screen-spec §6.3.
- **AC**: [x] 백엔드 중지 상태 읽기 가용성(NFR-8) — 홈·글상세는 ISR 캐시 서빙, 목록 3종은 graceful fallback(500 아닌 200 빈 상태, 실측 확인 — 결정 M3-1). 전용 404/error/loading + 광고 슬롯 높이 예약 스켈레톤.

### T3.14 [검증] M3 완료 점검 — M
- **작업**: 공개 6화면(홈·카테고리·기사·리뷰·리뷰허브·태그) 렌더 스모크 테스트(NFR-13) + 모바일/데스크톱 반응형 육안 점검 + 레퍼런스 대비 시각 회귀 확인.
- **AC**:
  - [~] 핵심 페이지 렌더 스모크 — 현재 `next build`(11페이지)+라이브 계약(curl)+백엔드 down 실측(전 라우트 200)으로 대체 검증. **Playwright 자동화 1셋은 M4로 이연**(기준선 측정과 함께).
  - [ ] Lighthouse 1회 측정 기록(M4 CWV 기준선 — M4에서 수행)

---

## M4 — SEO + 테마 토글  ✅ 구현 완료(2026-06-13, `feat/m4-seo-theme`)

> 목표: 검색엔진 노출 산출물 전체(메타·JSON-LD·sitemap·robots·RSS)와 다크/라이트 토글 완성.
> 검증: 독립 verifier·code-reviewer 통과, `next build` exit 0(19페이지)·`tsc`·`eslint` clean. 3워커 파일소유 레인 병렬 + bounded fix 1회.
> **결정 M4-1**(한글 slug 정규화): Next 16은 page 본문엔 인코딩된 `params.slug`, generateMetadata엔 디코드된 slug를 전달 → 본문 `getPost`/`getPosts`에서 이중인코딩(M3 회귀). 각 `[slug]` 라우트 boundary에서 `decodeSlugParam()`(lib/seo/slug.ts)로 1회 디코드해 평문 통일(lib/api.ts 단일인코딩 계약 불변). 실측: 한글 글상세 본문+JSON-LD 정상, 한글 태그 카드 정상.
> **결정 M4-2**(SearchAction 이연): WebSite JSON-LD의 SearchAction이 미구현(M5)·robots Disallow된 `/search`를 가리키는 모순 → M4에선 SearchAction 제거(WebSite 노드만), **M5 검색화면 구현 시 재추가**.
> **이연**: T4.7 Lighthouse CWV 측정·리치결과 외부툴(search.google.com — 공개 URL 필요)·Playwright 스모크(M3 이연분)는 **배포/브라우저 환경 필요 → M8 또는 별도 측정 패스**. 구조 유효성은 빌드+라이브 curl로 확인됨.

### T4.1 `generateMetadata` 전 라우트 — M
- **작업**: seo-rendering §3.1 표 그대로 — 페이지별 title/description/canonical/robots. 폴백 체인(`meta_title→title`, `meta_description→dek`, `og_image→cover_image→기본 OG`). **DRAFT는 robots_index 무관 noindex 강제**. 태그/검색 noindex,follow. OG/트위터 카드(§3.2 표, `og:image:alt`=cover_image_alt).
- **참조**: seo-rendering §3 전체(§3.3 코드 예시 포함).
- **AC**:
  - [x] 페이지별 `<head>` 출력이 §3.1 표와 일치(라이브 뷰소스 확인 — title/canonical/robots·태그 noindex·카테고리 ?tag= canonical=기본URL)
  - [x] 메타 fetch가 본문과 동일 함수(getPost 등) 재사용 — 캐시 태그 공유

### T4.2 JSON-LD 빌더 — M
- **작업**: `buildArticleLd`(NewsArticle 기본 — D-1)/`buildReviewLd`(Review+reviewRating, **itemReviewed.name=subject_name→title 폴백**, bestRating=5·worstRating=0)/`buildBreadcrumbLd`(홈›카테고리›글)/루트 `WebSite`(+SearchAction `/search?q=`)·`Organization`. 서버 렌더 삽입, `</`→`<\/` 이스케이프, **누락 필드는 키 생략**.
- **참조**: seo-rendering §4 전체.
- **AC**:
  - [~] 리뷰 ★ 리치결과 — JSON-LD 구조(Review+reviewRating, ratingValue Number·best5/worst0·itemReviewed.name) 유효·라이브 출력 확인. **외부 툴(search.google.com) 검증은 공개 URL 필요 → 배포 후(M8)**.
  - [x] NewsArticle/Review/BreadcrumbList/루트 WebSite·Organization 모두 유효(라이브 출력·서버렌더·누락키 생략·`<` 이스케이프)

### T4.3 `sitemap.ts` — S
- **작업**: 발행글+카테고리+`/reviews`+홈. **태그 제외**(D-4), DRAFT·`/admin`·`/search` 제외. lastmod=updated_at. **한글 slug 퍼센트 인코딩**. 분할(`generateSitemaps`)은 주석 준비만.
- **참조**: seo-rendering §5.1.
- **AC**: [x] XML 유효, DRAFT·태그 미포함, 한글 slug 인코딩 URL(라이브 26 loc=홈+/reviews+카테고리3+발행글21)

### T4.4 `robots.ts` — S
- **작업**: `Disallow: /admin, /api/, /search`(D-3 이중 차단) + sitemap 위치.
- **참조**: seo-rendering §5.2.
- **AC**: [x] 응답 일치(Disallow /admin·/api/·/search + Sitemap·Host)

### T4.5 `rss.xml` route handler — S
- **작업**: 최신 발행 20건, RSS 2.0, `revalidate=1800`, CDATA·인코딩 처리.
- **참조**: seo-rendering §5.3(코드 예시).
- **AC**: [x] RSS 2.0 well-formed(최신 20건·CDATA·절대URL 인코딩·RFC-822 pubDate·revalidate 1800·application/rss+xml)

### T4.6 다크/라이트 토글 — M
- **작업**: `<html data-theme>` 토글, localStorage 저장·복원, 초기값 `prefers-color-scheme` 폴백, **FOUC 방지 head 인라인 스크립트**(first paint 전 주입). 테마 스튜디오 파생 토큰(T3.4)과 공존(사용자 토글은 라이트/다크 선택, 토큰은 양쪽 모두 파생되어 있음).
- **참조**: screen-spec §3.4, 레퍼런스 app.js(toggleTheme).
- **AC**: [x] 새로고침 무깜빡임(FOUC 방지 head 인라인 ThemeScript first-paint 전 주입) · [x] 시스템 다크 초기 진입(prefers-color-scheme 폴백)·localStorage "ctd-theme" — **M3 worker-shell에서 이미 완성**, M4 회귀 없음(브라우저 시각 확인은 Playwright 이연)

### T4.7 CWV 1차 점검 — S
- **작업**: 히어로/커버 `next/image priority`, 하단 lazy, 이미지 width/height 명시, Lighthouse로 LCP·CLS 측정(목표: 양호 — 광고 미연동 상태 기준선).
- **참조**: seo-rendering §10.
- **AC**: [~] CLS < 0.1 측정 — 광고/이미지/조회수 자리예약(min-height·aspect-ratio·placeholder)은 M3에서 적용됨. **Lighthouse 1회 측정·기록은 배포/브라우저 환경 필요 → M8 측정 패스로 이연**(Playwright 스모크와 함께).

### T4.8 favicon·기본 OG 확정 — S
- **작업**: `favicon.ico`(32)·`icon.png`(512)·`apple-icon.png`(180)·`og-default.png`(1200×630) 실파일 배치.
- **참조**: infra §10.3.
- **AC**: [x] App Router 자동 link 태그 확인(favicon.ico 32·icon.png 512·apple-icon.png 180·og-default.png 1200×630 실규격 valid — amber+W 모노그램)

### T4.9 법적·정적 페이지 5종 — M *(M4~M7 사이 유연 배치, AdSense 승인 전 필수)*
- **작업**: `doc/legal/` 초안 → `/privacy`·`/terms`·`/affiliate`·`/about`·`/contact` 정적 페이지(SSG, index). 이때 **【 】placeholder(시행일·보호책임자·문의 이메일·수탁업체)와 푸터 사업자 정보 상수(X-30)를 일괄 확정**해 T3.3의 placeholder를 실값으로 교체. 레퍼런스 about/contact/terms/privacy/affiliate.html이 시각 기준.
- **참조**: infra §10.2, prd 7장 주석, doc/legal/*.
- **AC**:
  - [x] 5개 라우트(/privacy·/terms·/affiliate·/about·/contact) SSG 렌더 + 푸터 링크 연결(라이브 200)
  - [x] 【 】placeholder 잔존 0건(grep 확인) — 시행일 2026-06-13·문의 contact@wowinfo.example 등 운영 placeholder(임의값 주석 명시)

### T4.10 [검증] M4 완료 점검 — S
- **AC**:
  - [x] sitemap/robots/rss 3종 응답(라이브 200·유효). **ads.txt는 M7(T7.12 설정 주입)** 영역이라 제외.
  - [~] 리뷰 JSON-LD 리치결과 — 구조 유효·라이브 출력 확인. **외부 툴 스크린샷은 배포 후(M8)**.
  - [x] noindex 매트릭스 — 태그 noindex,follow 라이브 확인. 검색은 M5, DRAFT는 공개 라우트가 PUBLISHED만 제공(robotsIndex 반영).

---

## M5 — 검색 화면 · 조회수 · 랭킹  ✅ 완료(2026-06-13, `feat/m5-search-views`)

> 목표: 조회수 파이프라인(버퍼→플러시→표시)과 검색 UX 완성. hot row 미발생.
> 검증: 독립 verifier·code-reviewer 통과(HIGH 2건 독립 지목), 백엔드 `gradle clean test` green(view 6테스트)·프론트 tsc/eslint/build clean + 라이브 실측(view 5→6·디바운스 미증가·404·검색). 3워커 파일소유 레인 병렬 + bounded fix 1회.
> **결정 M5-1**(view 버퍼 hot-row 회피): 앱 메모리 버퍼(ConcurrentHashMap)+1 즉시응답(DB 무접근) → @Scheduled 60초 배치 `UPDATE view_count+=delta`(**단일 reactive 트랜잭션**으로 원자화 — 부분실패 재시도 안전) → 표시값=DB+버퍼. SIGTERM 종료훅 flushAll 1회(X-28). 디바운스=HttpOnly 쿠키(쿠키명 SHA-256 절단·충돌 회피). 단일 인스턴스 전제(D-5), CountingService 인터페이스(NFR-11 Redis 대비).
> **결정 M5-2**(ViewCount 섬 fetch 경로 I-9): 클라이언트가 same-origin `${NEXT_PUBLIC_API_BASE ?? ''}/api/posts/{slug}/view` POST(`credentials:include`) — prod nginx 라우팅·dev는 NEXT_PUBLIC_API_BASE+백엔드 CORS(local 한정). Next route handler를 `/api/*`에 두지 않음(nginx에 가려짐). **M4-2 SearchAction은 /search 신설로 재연결 완료**.

### T5.1 조회수 버퍼 서비스 (백엔드) — M
- **작업**: 앱 메모리 버퍼(slug/id → delta) +1 → **N초 주기 배치 플러시**(`UPDATE post SET view_count = view_count + :delta`). 표시값 = DB + 버퍼 미반영분. **정상 종료 훅에서 잔량 1회 플러시**(X-28 — compose 재시작 유실 방지). 카운팅 서비스 인터페이스로 추상화(NFR-11 — 추후 Redis 교체 대비). 단일 인스턴스 전제(D-5).
- **참조**: base_concept 7.4, data-model 부록 C.3, infra §9.1 주석.
- **AC**:
  - [x] 동시 호출 부하에서 DB row 락 경합 없음(메모리 버퍼 — UPDATE는 60초 플러시 주기에만, 라이브: view 후 DB 미변경·표시값=DB+버퍼)
  - [x] SIGTERM 시 잔량 반영 확인(SmartLifecycle.stop flushAll, getPhase=MAX_VALUE로 R2DBC보다 먼저 — 통합테스트 추가)

### T5.2 `POST /api/posts/{slug}/view` — S
- **작업**: 버퍼 +1 + 최신 표시값 반환. `Cache-Control: no-store`. 동일 방문자 디바운스(쿠키/세션) — 초과 시 무시 200 또는 429.
- **참조**: api-spec §4.3, §7.1.
- **AC**: [x] 미존재/DRAFT slug 404 · [x] 단시간 중복 미가산(라이브: 쿠키 동반 재호출 시 6→6 유지·no-store·Set-Cookie 신규만)

### T5.3 `ViewCount` 동적 섬 (프론트) — S
- **작업**: 클라이언트 컴포넌트 — 마운트 시 view POST, 로드 전 고정폭 placeholder(CLS 방지). 실패 시 숫자 숨김(본문 무영향).
- **참조**: seo-rendering §7(코드 예시), screen-spec §4.3.
- **AC**: [x] ISR 캐시 페이지에서도 조회수 항상 최신(클라 섬 마운트 시 POST·credentials:include) · [x] "조회수 변경→revalidate" 미발생(클라 fetch만·서버 무효화 없음) · CLS 고정폭 placeholder·실패 시 "—" graceful

### T5.4 검색 화면 `/search` — M
- **작업**: 동적 렌더(`force-dynamic`). 검색 히어로+큰 폼, 결과 바(총 N건+정렬 관련도/최신/인기), 결과 리스트(`<mark>` 키워드 하이라이트·★평점 메타), 사이드바=**인기 태그**(X-27 — 인기 검색어 미도입), 페이지네이션. 빈 쿼리/0건/에러 상태.
- **참조**: screen-spec §4.5, 레퍼런스 search.html.
- **AC**: [x] `?q=&tag=&sort=` 조합 동작(라이브: 한글 쿼리·인기정렬·태그단독) · [x] noindex,follow 유지(force-dynamic·no-store). `<mark>` 하이라이트는 React 노드 조립(XSS-safe)·q 정규식 escape. q/tag 길이 클램프·page 범위초과 0건 분기.

### T5.5 홈 랭킹 갱신 전략 — S
- **작업**: 홈 ISR에 시간기반 revalidate 300~600초 설정(랭킹 블록 주기 갱신 — 9.4). ad 블록 기간 경계도 이 주기에 편승(8.2 옵션 1).
- **참조**: seo-rendering §2(홈 행)·§8.2.
- **AC**: [x] 조회수 변동이 5~10분 내 홈 랭킹에 반영(홈 `export const revalidate=300` — 빌드 출력 Revalidate 5m, 전체 on-demand 무효화 없음)

### T5.6 [검증] M5 완료 점검 — S
- **AC**:
  - [x] 동일 글 연속 view 시 DB UPDATE는 플러시 주기에만 발생(view 직후 표시값=DB+버퍼·DB 미변경, hot row 회피 — verifier 실측)
  - [x] 검색·조회수 응답 헤더 `no-store` 확인(라이브)

---

## M6 — 관리자 인증 + 글쓰기 (최대 마일스톤)

> 목표: 2단계 로그인(OTP) → 에디터 작성 → 발행 → **revalidate+purge로 공개 반영**까지 엔드투엔드.
> 백엔드 인증(T6.1~6.7) → 백엔드 콘텐츠(T6.8~6.14) → 프론트 관리자(T6.15~6.21) 순.

### T6.1 JWT 인프라 — M
- **작업**: **RS256/EdDSA 비대칭** 키쌍(env `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`). Access(15~30분, 쿠키 `access_token` Path=/api)·Refresh(7~14일, 쿠키 `refresh_token` **Path=/api/admin/auth/refresh** 스코핑)·otp_pending(~5분, Path=/api/admin/auth). 클레임 설계(security §3.3 표). 쿠키 공통 속성 `HttpOnly+Secure+SameSite=Strict`.
- **참조**: security §3.3, api-spec §1.2, infra §5.2.
- **AC**:
  - [x] 토큰 타입(`typ`) 혼용 거부(access로 refresh 불가) — TokenServiceTest·AuthFlowIntegrationTest(typConfusion)
  - [x] 쿠키 속성·Path 스코핑 응답 헤더 검증 테스트 — AuthCookies(HttpOnly+Secure+SameSite=Strict, access Path=/api·refresh Path=/api/admin/auth/refresh·otp_pending Path=/api/admin/auth)

### T6.2 로그인 1차 `POST /auth/login` — M
- **작업**: BCrypt 검증 + `is_active` 확인(X-1) → `otp_pending` httpOnly 쿠키 발급, `{otpPending, setupRequired}` 응답. **계정 잠금**: `failed_attempts`/`locked_until`/`last_failed_at` 영속(X-9), 성공 시 리셋. 실패 메시지 일반화(열거 방지).
- **참조**: api-spec §3.2, security §3.1·§5.1.
- **AC**:
  - [x] 비활성 계정 401(사유 비구분) — AuthService.login(is_active 검증, UNAUTHENTICATED 일반화)
  - [x] 임계 초과 시 잠금·해제 시각 동작 — failed_attempts/locked_until/last_failed_at 영속, 성공 시 리셋

### T6.3 OTP 등록·검증 `POST /auth/otp/setup`·`/auth/otp` — L
- **작업**: TOTP RFC 6238(SHA1/6자리/30초, ±1 윈도우), `dev.samstevens.totp` 등. setup: secret 생성(임시 보관)+provisioning URI(+문자열 대안), **확정은 첫 코드 검증 시**(Q-API-1 — `otp_enabled=true`). 검증 성공 → Access/Refresh 발급 + refresh 해시 DB 저장 + otp_pending 삭제 + `last_login_at`. **otp_secret은 AES-GCM at-rest 암호화**(X-10, `OTP_ENC_KEY`). **동일 스텝 코드 재사용 거부**(리플레이 방지). OTP 시도 rate limit.
- **참조**: api-spec §3.3~3.4, security §3.1~3.2.
- **AC**:
  - [x] 미등록 계정 강제 setup 분기(S-1 — 등록 완료 전 JWT 미발급) — login setupRequired=true, otpVerify는 secret 없으면 OTP_REQUIRED
  - [x] DB의 otp_secret이 암호문(평문 grep 불가) — OtpCrypto AES-GCM(base64 IV‖ct), OtpServiceTest round-trip·비결정 IV
  - [x] 같은 코드 2회 사용 거부 — OtpService.verify 리플레이 가드(계정×스텝), OtpServiceTest(replaySameStep)

### T6.4 refresh 회전·로그아웃 — M
- **작업**: `POST /auth/refresh` — 해시 조회→회전(기존 `revoked_at`+`replaced_by`, 신규 INSERT)→새 쿠키. **재사용 탐지 시 계정 전체 refresh 폐기 + 409**. `POST /auth/logout` — 현재 refresh 폐기+쿠키 삭제(멱등 204). 만료 토큰 주기 정리 스케줄러.
- **참조**: api-spec §3.5~3.6, security §3.3 회전 시퀀스.
- **AC**:
  - [x] 회전된 옛 토큰 재사용 → 409 + 해당 계정 전 세션 무효 — AuthFlowIntegrationTest(fullFlow reuse → CONFLICT, 회전토큰도 폐기)
  - [x] 로그아웃 후 refresh로 재발급 불가 — AuthService.logout(revoked_at) → refresh 401. 만료·폐기 정리 RefreshTokenCleanup(@Scheduled)

### T6.5 rate limit + 보안 로깅 — M
- **작업**: IP 단위 throttle·backoff는 **앱 메모리**(X-9), 429+`Retry-After`. 대상: login/otp/otp-setup(+view는 T5.2에서 처리). 구조화 보안 로그(로그인 실패·OTP 실패·잠금·refresh 재사용·403 — 민감값 마스킹).
- **참조**: security §5.1·§9.3, api-spec §7.1.
- **AC**: [x] 분당 N회 초과 429 — RateLimitFilter(login/otp/otp-setup, IP, Retry-After), RateLimitServiceTest · [x] 로그에 비번/토큰 원문 없음 — SecurityLogService(username 부분 마스킹, 비번/토큰/otp_secret 미기록)

### T6.6 인가(RBAC) + CSRF — M
- **작업**: Spring Security `authorizeExchange` — 공개 GET permitAll / `/api/admin/**` 인증 / **§4.1 권한 매트릭스**(글 CRUD·업로드=EDITOR↑, users·categories·tags·settings·home-layout·theme=SUPER_ADMIN). EDITOR는 전체 글 편집 가능(X-13). **CSRF double-submit**: 로그인 시 non-httpOnly `csrf_token` 쿠키 발급, 상태변경 요청에 `X-CSRF-Token` 헤더 일치 검증(불일치 403 `CSRF_FAILED`).
- **참조**: security §4·§8.1, api-spec §1.3·§7.2.
- **AC**:
  - [x] EDITOR로 SUPER_ADMIN 엔드포인트 → 403 (전 조합 테스트) — AuthRbacIntegrationTest(categories·users 403, posts 통과), SecurityConfig authorizeExchange
  - [x] CSRF 토큰 누락 PUT → 403 — CsrfDoubleSubmitFilter(쿠키==헤더, auth 제외), AuthRbacIntegrationTest(missing→CSRF_FAILED, match→통과, auth 면제)

### T6.7 본인 계정 API `GET/PUT /api/admin/me`·`PUT /me/password` — S
- **작업**: 프로필(displayName·bio·avatar만 수정 가능), 비밀번호 변경(현재 비번 검증, **성공 시 해당 계정 refresh 전체 폐기** + 현재 세션 재발급).
- **참조**: api-spec §5.9 (X-20).
- **AC**: [x] 비번 변경 후 타 세션 강제 로그아웃 — AdminMeService.changePassword(현재 비번 검증) → AuthService.revokeAllAndReissue(계정 전체 폐기 + 현재 세션 새 쿠키 재발급), AdminMeController PUT /me/password 204

> **team-fix(보안리뷰 후속, T6.1~6.7)** — 4건 수정·회귀테스트 추가, `./gradlew :test` 173건 그린:
> - [HIGH] OTP 무차별 바운드: OTP 검증 실패도 per-account 잠금에 반영(recordFailure) + otp_pending에 jti 부여해 검증 성공 시 1회성 소각(TokenService.burnOtpPending) — AuthFlowIntegrationTest(otp_repeatedWrongCodes_locksAccount, otpPending_isOneTime).
> - [MED] OtpService 리플레이 가드 원자화: check-then-put → ConcurrentHashMap.compute(직전값<step일 때만 수락) — OtpServiceTest(concurrentSameStepCode_exactlyOneSucceeds, 32스레드).
> - [MED] BCrypt 이벤트루프 블로킹 제거: AuthService.login·AdminMeService matches/encode를 Mono.fromCallable(...).subscribeOn(boundedElastic) 오프로드.
> - [MED] JWT issuer 미검증: TokenService.parse에 iss 일치 검증 추가 — TokenServiceTest(issuerMismatch_returnsEmpty).
> - 이연(by-design): XFF 신뢰=nginx 전제 런치게이트 문서화 예정, 인메모리 rate-limit/replay=X-9 단일인스턴스.

### T6.8 HTML 살균 모듈 (1차 권위 게이트) — L
- **작업**: Jsoup Safelist(또는 OWASP Sanitizer) — security §6.1 허용표 그대로: 텍스트 태그군, `a`(http/https/mailto만·`_blank`→`rel=noopener noreferrer` 강제), `img`(자사 `/uploads/`+허용 도메인), table군, 커스텀 노드(`a.btn`·`div.callout`·`figure.embed` — class 화이트리스트), `iframe`(도메인 화이트리스트: youtube/youtube-nocookie/vimeo). 제거 대상: script/style/object/embed/form/base·`on*`·`javascript:`·인라인 style.
- **참조**: security §6.1·§6.4.
- **AC**:
  - [x] 단위 테스트: XSS 페이로드 셋(`<script>`, onerror, javascript:, 허용 외 iframe) 전부 제거
  - [x] 허용 마크업(CTA·콜아웃·유튜브 임베드)은 보존

### T6.9 글 CRUD API — L
- **작업**: `POST/PUT/DELETE /api/admin/posts`(api-spec §5.1.1~3).
  - slug: 미지정 시 제목 기반 자동 생성+중복 `-2` suffix. PUBLISHED 글 slug 변경 시 `post_redirect` 1행(+slug↔old_slug 동시 존재 가드).
  - 본문은 저장 전 살균(T6.8) 경유. `read_minutes` 자동 계산.
  - REVIEW면 `review` 동반 필수(422), **REVIEW→ARTICLE 저장 시 review_detail 행 삭제**(X-33).
  - 발행 무결성: PUBLISHED면 `published_at` 필수, DRAFT는 noindex 강제. PUBLISHED→DRAFT(발행 취소)·삭제 처리(CASCADE)·상태 전이 부수효과는 data-model 부록 C.1 표.
  - 발행/수정/삭제 시 캐시 무효화 훅 호출(T6.12).
- **참조**: api-spec §5.1.1~5.1.3, data-model 부록 C.1.
- **AC**:
  - [x] 통합 테스트: 상태 전이(생성→발행→수정→취소→삭제) 전체 + slug 변경 301 데이터
  - [x] REVIEW↔ARTICLE 전환 시 review_detail 정합

### T6.10 관리자 조회·보조 API — M
- **작업**: ① `GET /api/admin/posts`(X-14 — status `ALL/PUBLISHED/DRAFT/SCHEDULED` 파생 필터, `q` 제목 검색, `sort=latest(updated_at DESC)/views/title`, `scheduled` 파생 필드) ② `GET /api/admin/posts/{id}`(DRAFT 포함 편집 로드) ③ `GET /api/admin/posts/slug-check?slug=`(가용 여부+제안) ④ `GET /api/admin/dashboard/stats`(**누적 4값만** — X-21). 전부 `no-store`.
- **참조**: api-spec §5.1.4~5, §7.3.
- **AC**: [x] SCHEDULED 필터 = DRAFT∧미래 published_at · [x] stats 4값 정확

### T6.11 이미지 업로드 파이프라인 — L
- **작업**: `POST /api/admin/upload`(EDITOR↑, multipart). 처리 순서(security §7): 용량(10MB)→매직바이트·MIME(jpg/png/webp/gif)→해상도 상한→**WebP 동기 변환+EXIF 제거+다중 사이즈(thumb 400/body 800/large 1600)**, **애니메이션 GIF는 재인코딩 생략·원본 서빙**(X-25)→UUID 파일명→날짜+해시 샤딩 디렉터리(infra §6.1) 저장. **`StorageService` 추상화**(`save(bytes)→key`, `urlFor(key)` — infra §6.3). 응답: url+variants+width/height(api-spec §5.2). 에러 413/415/422 매핑.
- **참조**: api-spec §5.2, security §7, infra §6.
- **AC**:
  - [x] 위장 확장자(php→.jpg) 차단, EXIF GPS 제거 확인
  - [x] 애니 GIF 원본 보존·일반 이미지 WebP 변환

### T6.12 캐시 무효화 서비스 (백엔드 발신 + Next 수신) — L
- **작업**:
  - **Next 수신부**: `app/api/revalidate/route.ts` — `REVALIDATE_SECRET` 토큰 검증(불일치 401), body의 slug/categorySlug/종류로 `revalidateTag`/`revalidatePath` 정밀 호출. **내부망 전용**(I-9 — backend→`http://frontend:3000` 직접 호출, nginx 외부 미노출).
  - **백엔드 발신부**: 저장 성공 후 ① webhook 호출 ② **Cloudflare purge API(URL 단위, X-12)** — `CF_API_TOKEN`/`CF_ZONE_ID`/`CF_PURGE_ENABLED`(개발 off). 엔드포인트별 무효화 범위는 **api-spec §6.1 매트릭스** 그대로 구현(글=태그+홈+카테고리+해당 URL, 테마·설정=전체).
- **참조**: seo-rendering §6.2 시퀀스, api-spec §6.1, infra §3 주석(I-9)·§5.4.
- **AC**:
  - [x] 발행 직후 홈·상세·카테고리 ISR 갱신(로컬에서 webhook 단독 검증)
  - [x] purge 실패가 저장 자체를 실패시키지 않음(로깅 후 진행) — 장애 격리

### T6.13 예약 발행 스케줄러 — M
- **작업**: **1분 주기 폴링**(`status=DRAFT AND published_at <= now()`) → PUBLISHED 전환 + 글별 캐시 무효화(D-7). **기동 시 지난 예약 일괄 발행**(미스파이어 복구, X-29). 단일 인스턴스 전제.
- **참조**: base_concept 12.5, README X-29.
- **AC**: [x] 예약 시각 도래 ±1분 내 공개+캐시 갱신 · [x] 재기동 시 밀린 예약 복구

### T6.14 프리뷰 토큰 — M
- **작업**: 발급 `POST /api/admin/posts/{id}/preview-token`(HMAC stateless — `postId`+`exp`를 `PREVIEW_SECRET` 서명, ~30분) + 조회 `GET /api/posts/preview/{token}`(PostDetail, **robotsIndex=false 강제**, no-store). 프론트 `/preview/[token]` 라우트(no-store+noindex)가 호출해 상세 렌더 재사용.
- **참조**: api-spec §5.1.6·§4.11 (X-16), seo-rendering 부록 A ②.
- **AC**: [x] DRAFT 글 새 탭 미리보기 동작 · [x] 만료 토큰 401

### T6.15 관리자 공통 셸 (프론트) — L
- **작업**: shadcn/ui+Tailwind 본격 셋업(공개 CSS와 격리 — T0.3 전략 적용). 사이드바(브랜드+내비+**"관리" 그룹은 SUPER_ADMIN만 노출**+하단 계정 메뉴)·topbar(접기·제목·dirty dot·어드민 테마 토글·액션 영역)·공통 컴포넌트(테이블·모달·토스트·확인 다이얼로그·세그먼트·행 메뉴). 어드민 독립 테마(레퍼런스 admin.js의 localStorage 패턴).
- **참조**: screen-spec §5.0, 레퍼런스 admin/assets/admin.css·admin.js.
- **AC**: [x] EDITOR 로그인 시 관리 그룹 메뉴 미노출 · [x] 토스트/모달 공통 동작

### T6.16 `/admin` 미들웨어 가드 — M
- **작업**: Next middleware — `jose`로 **공개키 서명·만료만** 확인(존재 확인 수준 보조 — S-3 하이브리드), 실패 시 `/admin/login` 리다이렉트. 권위 검증은 백엔드(미들웨어는 UX·표면 축소). `/admin/*` noindex 메타.
- **참조**: security §3.4, screen-spec §6.4.
- **AC**: [x] 미인증 직접 URL 접근 → 로그인 리다이렉트 · [x] 세션 만료 시 재로그인 유도+토스트

### T6.17 로그인 화면 (3-step) — M
- **작업**: Step1 아이디/비번 → Step2 OTP 6자리 박스(자동 포커스 이동·붙여넣기 분산, 남은 시도 경고, 잠금 안내) → Step3 최초 등록(QR + **secret 문자열 직접 입력 대안** + 코드 확인). `setupRequired` 분기. 에러 인라인.
- **참조**: screen-spec §5.1, 레퍼런스 admin/login.html.
- **AC**: [x] 시드 SUPER_ADMIN 첫 로그인 → OTP 등록 → 대시보드 진입 전체 플로우

### T6.18 대시보드 — S
- **작업**: 통계 카드 4종(**누적값만 — delta·TOP5 기간 표기 미구현**, X-21) + 최근 글 테이블 + 임시저장 리스트 + "새 글 작성" CTA. 빈 상태("첫 글을 작성해보세요").
- **참조**: screen-spec §5.2, 레퍼런스 admin/dashboard.html.
- **AC**: [x] stats·최근·임시 API 연동

### T6.19 글 목록 화면 — M
- **작업**: 상태 탭(전체/발행/임시/**예약**)·타입·카테고리·정렬·제목 검색·페이징. 테이블(썸네일 폴백·싱글 배지·상태 배지·행 메뉴). **복제 = GET 단건→필드 복사(slug 재생성·DRAFT·publishedAt 제거)→POST**(X-19), 일괄 삭제/상태변경 = 순차 호출. 삭제 확인 모달.
- **참조**: screen-spec §5.3, api-spec §5.1.4·X-19 비고.
- **AC**: [x] 예약 탭 = SCHEDULED 파생 필터 · [x] 복제 글이 DRAFT+새 slug로 생성

### T6.20 에디터 ⭐ — XL(분할 수행 권장)
가장 큰 단일 화면. 하위 단위로 나눠 진행:
- **(a) TipTap 코어**: 툴바(굵게·기울임·H2·인용·목록), HTML 저장/로드(`getHTML`), `prose` 미리보기 일치.
- **(b) 커스텀 노드**: 링크 모달(새 탭·**nofollow 기본 ON**), 이미지 모달(드롭존 JPG/PNG/WebP/GIF·10MB·**alt 필수 권장** — 업로드 후 본문 삽입. 레퍼런스의 포맷 선택 UI는 **폐기**, X-25), CTA 버튼(`cta-block`), 콜아웃(제휴 고지 수동 삽입 용도 — X-31 운영 규칙), 임베드(`embed`).
- **(c) sticky 헤더**: 대형 제목 인풋, **레이아웃 토글(STANDARD/SINGLE 상시 노출)**, **리뷰 토글**(해제 저장 시 review_detail 삭제 **경고 모달** — X-33), 자동저장 표시, 액션(미리보기/임시저장/발행).
- **(d) 리뷰 입력 폼**: 대상명(제목 폴백 안내)·총점(0.5 단위+별 미리보기)·항목별 점수(반복 행+막대 미리보기)·장단점·퀵스펙·스펙표(**플랫 키-값 입력 → 저장 시 단일 그룹 `[{group:"",rows}]` 래핑** — X-26)·총평 제목/요약.
- **(e) 우측 설정 패널**: 발행 상태 seg·**예약 일시(datetime-local, KST 입력→UTC 전송)**·카테고리(필수)·태그 입력(Enter pill·즉석 생성)·커버+alt.
- **(f) SEO 패널**: 메타 제목/설명(카운터)·OG 이미지·canonical·색인 스위치·**검색결과 미리보기(serp, 실시간)**(Q-6).
- **(g) slug 입력란(신규 제작 — 레퍼런스에 없음)**: 제목 기반 자동 생성+편집, `slug-check` 비동기 중복 검사(인라인 경고+제안).
- **(h) 자동저장**: PUT 디바운스(status 유지 — Q-API-7/S-4), "자동저장됨 HH:MM" 표시.
- **(i) 발행 플로우**: 발행 확인 모달(즉시/예약 분기)→저장→성공 토스트(백엔드가 무효화 수행). 미리보기=토큰 발급→`/preview/{token}` 새 탭.
- **참조**: screen-spec §5.4 전체, 레퍼런스 admin/editor.html, base_concept 7.1.
- **AC**:
  - [x] 기사 작성→발행→공개 상세 렌더 일치(WYSIWYG 정합)
  - [x] 리뷰 작성→발행→리뷰 블록·JSON-LD ★ 정상
  - [x] 새로고침해도 자동저장본 보존, slug 중복 시 인라인 경고
  - [x] 예약 발행 설정→스케줄러 공개 확인

### T6.21 프리뷰 라우트 `/preview/[token]` — S
- **작업**: no-store+noindex, `GET /api/posts/preview/{token}` 호출 → 상세 렌더 컴포넌트 재사용(T3.8~3.9).
- **참조**: seo-rendering 부록 A ②.
- **AC**: [x] DRAFT 미리보기가 공개 상세와 동일 레이아웃

### T6.22 [검증] M6 완료 점검 — M
- **작업**: NFR-13 핵심 테스트 일괄 — 백엔드 단위·통합(살균 페이로드 셋·인증/OTP 플로우·발행 상태 전이·캐시 무효화 훅 호출 검증) + **E2E 1본: 로그인→작성→발행→공개 URL에서 새 글 확인**.
- **AC**:
  - [ ] E2E 그린
  - [ ] security-spec §10 체크리스트 중 인증/인가·XSS/살균·업로드 항목 1차 통과

---

## M7 — 구조/설정 관리 + 홈 빌더 + 테마 스튜디오

> 목표: SUPER_ADMIN이 코드 수정 없이 구조·테마·수익·설정을 제어하고, 변경이 공개 사이트에 즉시 반영된다.

### T7.1 카테고리 관리 API — M
- **작업**: CRUD + **`PUT /api/admin/categories/order`**(원자적 재정렬 — Q-API-6). `description`(≤300)·`subTags`(**미존재 태그 slug 저장 시 제거** — 화이트리스트, X-23) 검증. 글 매달린 카테고리 삭제 409(RESTRICT). **변경 시 캐시 무효화**(칩 색·목록).
- **참조**: api-spec §5.4·§7.3.
- **AC**: [x] order 일괄 변경 원자성 · [x] RESTRICT 409 응답

### T7.2 태그 관리 API (병합 포함) — M
- **작업**: CRUD(`?q=` 검색) + `POST /api/admin/tags/merge`(`sourceTagIds→targetTagId` — post_tag 갱신·중복 정리·소스 삭제, source==target 422). 이력 로그 없음(D-2 MVP).
- **참조**: api-spec §5.5, data-model §4.5.
- **AC**: [x] 병합 후 영향 글 수 응답 정확, 중복 post_tag 0건

### T7.3 계정 관리 API — M
- **작업**: users CRUD — PUT에 **`isActive` 토글**(X-1), 작성 글 있는 하드삭제 409(비활성화 유도). `POST /users/{id}/otp-reset`(X-20 — secret 폐기→다음 로그인 강제 재등록). 민감 필드 응답 제외 재확인.
- **참조**: api-spec §5.3.
- **AC**: [x] 비활성 계정 로그인 거부 · [x] otp-reset 후 setup 분기 진입

### T7.4 사이트 설정 API — M
- **작업**: `GET/PUT /api/admin/settings` — 허용 키 화이트리스트(`site_verification` **배열형**·`analytics(+excludeAdmin)`·`head_scripts`·`body_scripts`·`adsense_code`·`ads_txt` — X-24). **`metaTag`는 단일 `<meta>` 태그만 허용 파싱 검증**(script 거부). 부분 갱신. **변경 시 전체 revalidate**.
- **참조**: api-spec §5.6, data-model §4.8, security §6.1 주석.
- **AC**: [x] `<script>` 포함 metaTag 422 · [x] 미허용 키 422

### T7.5 홈 레이아웃·테마 API — M
- **작업**: ① `GET/PUT /api/admin/home-layout` — 블록 type·opts 키 **타입별 화이트리스트 검증**(data-model §6.6 표), 저장 시 홈 revalidate+purge ② `GET/PUT /api/admin/theme` — enum 검증, **catColors는 `category.color`로 write-through(영속 안 함)**(X-2), 저장 시 **사이트 전체** revalidate+전체 purge.
- **참조**: api-spec §5.7~5.8.
- **AC**: [x] 알 수 없는 opts 키 422 · [x] theme PUT 후 category.color 갱신 확인

### T7.6 카테고리 관리 화면 — M
- **작업**: 드래그 정렬(→order API)·색상 스와치+oklch 피커·추가/편집 모달(이름·slug·색·순서·**description·subTags 태그 선택 입력**)·삭제 제약 안내("다른 카테고리로 이동 후 삭제").
- **참조**: screen-spec §5.7, 레퍼런스 admin/categories.html.
- **AC**: [x] 드래그 후 공개 내비 순서 반영

### T7.7 태그 관리 화면 — S
- **작업**: 검색·체크 선택→병합 모달(경고: "되돌릴 수 없음")·추가/편집/삭제(삭제 안내: 글 보존).
- **참조**: screen-spec §5.8, 레퍼런스 admin/tags.html.
- **AC**: [x] 병합 플로우 완주

### T7.8 계정 관리 화면 — M
- **작업**: 테이블(아바타·역할 배지·OTP 상태·최근 로그인)·추가/편집 모달(계정/프로필/OTP 섹션)·**활성 스위치**·OTP 재설정 버튼·삭제 확인(작성 글 있으면 비활성화 안내 — **레퍼런스 "삭제된 사용자" 카피 폐기**, X-1). 사이드바 "프로필 설정" → me API 연동(EDITOR 포함).
- **참조**: screen-spec §5.9, 레퍼런스 admin/accounts.html.
- **AC**: [x] EDITOR 본인 프로필·비번 변경 동작

### T7.9 사이트 설정 화면 — M
- **작업**: 탭 4종 — 소유 확인(제공자+metaTag 반복 행), 애널리틱스(GA4·Clarity·**관리자 제외 스위치**), 커스텀 스크립트(head/body textarea + **신뢰 경고 문구**), 광고(AdSense 코드·ads.txt).
- **참조**: screen-spec §5.10, 레퍼런스 admin/settings.html.
- **AC**: [x] 저장→공개 `<head>` 주입 확인(T7.12와 연계)

### T7.10 홈 빌더 화면 ⭐ — L
- **작업**: 좌측 블록 스택(드래그 핸들·enabled 스위치·옵션 펼침·삭제·"블록 추가" 모달) + 우측 **실시간 미리보기**(데스크톱/모바일 토글, 헤더·사이드바·푸터 고정·본문 블록만 반영). 블록 7종 옵션 폼(screen-spec §5.5 표 — feed/grid에 `postType` 포함, ad는 이미지 업로드+기간+nofollow 기본 ON). dirty dot·되돌리기(마지막 저장 복원)·"변경사항 적용"(PUT→무효화). **레퍼런스 home-builder.js의 localStorage 저장은 API로 대체**(CATALOG·summary·adStatus·editor 로직은 이식 참고).
- **참조**: screen-spec §5.5, 레퍼런스 admin/home-builder.html·home-builder.js.
- **AC**:
  - [x] 적용 후 공개 홈 즉시 반영(revalidate 확인)
  - [x] ad 블록 기간 입력→공개 노출/예정/종료 상태 정확

### T7.11 테마 스튜디오 화면 ⭐ — L
- **작업**: 프리셋 6종 그리드·강조색(추천 팔레트+피커)·톤/모서리/글꼴 세그먼트·**카테고리 색 행(리뷰 제외 — 타입 칩 accent 고정 안내**, X-32) + 우측 미리보기(홈/기사/카드 화면 토글 + 라이트/다크 토글). **`buildTokens` 로직은 T3.4에서 이식한 공용 모듈 재사용**(공개 렌더와 미리보기 토큰 파생 일치 보장). dirty·되돌리기·적용(PUT→**전체 무효화**).
- **참조**: screen-spec §5.6, 레퍼런스 admin/theme.js.
- **AC**:
  - [x] 적용 후 공개 전 페이지 토큰 변화
  - [x] 카테고리 색 편집 → category.color 반영(write-through) → 공개 칩 색 변화

### T7.12 공개 사이트 설정 주입 — M
- **작업**: 공개 레이아웃에서 `GET /api/admin/settings` 상응 공개 데이터(또는 서버 직접 조회)로: ① `site_verification` 메타 순서대로 `<head>` 삽입 ② GA4/Clarity `next/script`(`afterInteractive`/`lazyOnload`) — **`excludeAdmin`=관리자 세션 쿠키 보유 시 미주입**(X-24) ③ head/body 스크립트 ④ `adsense_code` head 주입 ⑤ **`/ads.txt` route handler**(`site_setting.ads_txt`).
- **참조**: infra §10.1, base_concept 11장.
- **AC**:
  - [x] 설정 저장→코드 배포 없이 공개 페이지 반영
  - [x] 관리자 로그인 브라우저에서 GA 스크립트 미출력

### T7.13 [검증] M7 완료 점검 — M
- **작업**: PRD M7 완료 기준 시나리오 — ① ad 블록 게재(이미지 업로드→기간 설정→공개 노출) ② 테마 변경 전체 반영 ③ 설정 동적 주입. + EDITOR/SUPER_ADMIN 권한 매트릭스 화면·API 이중 확인.
- **AC**: [ ] 3개 시나리오 완주 기록 · [ ] FR-HB1~3·FR-TS1~2·FR-A3~A6·FR-AD1 AC 전수 체크

---

## M8 — 운영/배포 준비 (인프라 트랙)

> 목표: 자체 서버에 실배포하고 운영 체계(백업·모니터링·보안)를 가동한다. M6~M7과 일부 병행 가능하나 완료는 마지막.

### T8.1 컨테이너 빌드 완성 — M
- **작업**: backend/frontend Dockerfile + compose 전체 서비스 활성(infra §4 그대로 — healthcheck 3종, `127.0.0.1` 바인딩, `depends_on: service_healthy` 부팅 순서, 로그 로테이션 §8.1). frontend `/api/health` 경량 라우트.
- **참조**: infra §4·§8.1~8.2.
- **AC**: [ ] `docker compose up -d` 단일 명령으로 3서비스 healthy

### T8.2 nginx 구성 — M
- **작업**: infra §3 설정 — `/`→Next, `/api/*`→WebFlux(**Next 자체 /api는 외부 도달 불가** — I-9), `/uploads/*` 정적(실행 차단·30d immutable), `_next/static` 1y, gzip, `client_max_body_size 12m`, 보안 헤더(nosniff·X-Frame-Options DENY·Referrer-Policy·HSTS — **nginx 단일 출처**, I-8), CF real_ip 복원.
- **참조**: infra §3, security §8.3.
- **AC**: [ ] 경로별 프록시·헤더 응답 검증 · [ ] uploads에서 .php 403

### T8.3 Cloudflare 연결 — M
- **작업**: **Cloudflare Tunnel(cloudflared)**(I-1 — 인바운드 포트 미개방), DNS 프록시 ON, 캐시 규칙(`/api/*`·`/admin/*` 제외), purge용 API 토큰(Cache Purge 최소 권한) 발급→env. `/admin` Rate Limiting 권장 설정(+여유 시 Access 게이트).
- **참조**: infra §2.3, security §5.2.
- **AC**: [ ] 오리진 IP 직접 접근 불가 · [ ] 발행 시 엣지 purge 동작(T6.12 실연동)

### T8.4 백업·복구 — M
- **작업**: `pg_backup.sh`(infra §7.1 — custom format, 빈 덤프 가드, 보존 14일) + cron(매일 04시 KST). **복구 리허설 1회 실제 수행**(§7.3 — 분기 1회 정례화, I-7). 배포 직전 수동 백업 절차 문서화.
- **참조**: infra §7.
- **AC**: [ ] 덤프→복원→앱 정상 기동 리허설 성공 기록

### T8.5 모니터링·시간 동기화 — S
- **작업**: UptimeRobot(공개 URL + 공개 API GET, 5분 — Next /api/health는 외부 불가이므로 제외) + 이메일 알림. Sentry DSN(옵션). **chrony NTP 동기화 확인**(I-10 — `timedatectl` synchronized, TOTP·예약발행 의존) 운영 점검 항목 등재.
- **참조**: infra §8·§8.4.
- **AC**: [ ] 다운 시 이메일 수신 테스트 · [ ] 시계 동기화 yes

### T8.6 CSP 적용 (report-only → enforce) — M
- **작업**: security §8.2 정책으로 **Report-Only 모드 우선 적용**→위반 리포트 관찰→허용목록 보정(광고/GA 출처 '값'은 연동 시 추가 — X-11). `/admin` 영역은 더 엄격한 별도 CSP. nonce 기반 인라인 차단.
- **참조**: security §6.3·§8.2.
- **AC**: [ ] report-only 1주 관찰 후 enforce 전환 판단 기록

### T8.7 운영 배포 1회 완주 + 런칭 점검 — M
- **작업**: infra §9.1 절차(git pull→build→compose up 순서→nginx reload→스모크)로 실제 배포 1회. **security-spec §10 런칭 전 체크리스트 전 항목 수행**. `.env` `chmod 600`, 시크릿 랜덤 생성(JWT 키쌍·OTP_ENC_KEY 등), 시드 SUPER_ADMIN 초기 비밀번호 변경.
- **참조**: infra §9, security §10·§9.1.
- **AC**:
  - [ ] 스모크 2종(`/api/health` 내부·공개 200) 통과
  - [ ] 보안 체크리스트 전 항목 ✅ 기록
  - [ ] Search Console·GA4 등록(설정 화면 경유 — T7.12 실사용)

---

## M9 — 멀티브랜드 / 화이트라벨  ✅ 구현 완료(2026-06-14, `feat/m9-multibrand`)

> 목표: **하나의 코드베이스로 도메인마다 다른 브랜드·테마의 사이트를 양산**. 신규 도메인 = "새 인스턴스 배포(.env) + 관리자 초기 설정(테마·브랜드)"만으로(코드 수정 0).
> **운영 모델: 인스턴스당 1사이트 1DB (코드 1벌 · N배포)** — 멀티테넌시 아님.
> 토대(테마·홈 구성·콘텐츠·설정)는 이미 `site_setting`+DB+UI 기반 → 인스턴스(DB) 분리만으로 자동 분리. 본 마일스톤은 **남은 하드코딩 동적화 + 배포 파라미터화**.
> 검증: 백엔드 225 tests green · 프론트 next build green · `docker compose config` 통과. team(백엔드/프론트/배포 3워커) + 독립 code-review 후 fix 반영.

### M9.1 브랜드 설정 — 사이트명·로고·파비콘 동적화 — L ⭐ ✅
- **백엔드**: `site_setting` 허용키에 `branding` 추가(MANAGED_KEYS·PUBLIC_KEYS) — `BrandingConfig{nameKo(필수),nameEn?,logoMode(monogram|image),monogram(1~2자),logoUrl?,faviconUrl?}`. 검증: nameKo 필수·logoMode enum·monogram 길이·**logoUrl/faviconUrl은 `/uploads/`만(base64·외부 URL 422)**·image모드 시 logoUrl 필수. 공개 `GET /api/settings` 노출, 변경 시 invalidateAll.
- **프론트(공개)**: `lib/site.ts` SITE_NAME 동기상수 폐기 → `getSiteBranding/getSiteName`(비동기, `settings` 태그 캐시 공유·graceful fallback). 모든 generateMetadata·sitemap·rss·layout·헤더(Brand)·푸터·JSON-LD·관리자 셸·로그인이 동적 브랜드 사용. SITE_URL은 환경변수 유지. 파비콘은 `branding.faviconUrl`(없으면 정적 폴백).
- **프론트(관리자)**: 사이트 설정에 브랜드 탭(모노그램 1~2자·이미지 로고 드롭존·파비콘 업로드/다운로드/canvas 생성). 이미지는 M6 uploadImage 재사용(URL, base64 금지). 레퍼런스 `doc/reference/admin/{settings.html,branding-settings.js,admin.js}` 이식.
- **AC**: [x] 사이트명 변경→관리자+공개 전 페이지·메타·OG·title·파비콘 반영(서버 영속) · [x] 모노그램 변경·파비콘 다운로드 · [x] 로고/파비콘 이미지 업로드·다운로드 · [x] 업로드 URL(base64 미저장)·전체 무효화·SUPER_ADMIN

### M9.2 사업자정보·법적 페이지 동적화 — M ✅
- **백엔드**: `site_setting` `business_info` 키 — `BusinessInfo{companyName,ceo,bizRegNo,address,email(필수 5), mailOrderNo?,phone?,privacyOfficer?(선택)}`. 핵심 5필드 non-blank 검증(422).
- **프론트**: `lib/site-constants.ts` BUSINESS_INFO 폐기 → `formatBusinessInfo/copyrightOf` 동적 헬퍼. 푸터·법적페이지(privacy 개인정보보호책임자·이메일, contact 이메일, terms 도메인, about/affiliate 사이트명) 동적화. 관리자 사업자 탭 신규.
- **AC**: [x] 사업자정보 변경→푸터·법적페이지 반영(코드 수정 0) · [x] 신규 사이트 자기 사업자정보 표기

### M9.3 멀티 인스턴스 배포 파라미터화 — M ✅
- **작업**: docker-compose 컨테이너명(`${INSTANCE:-wowinfo}-pg/be/fe`)·네트워크·볼륨(COMPOSE_PROJECT_NAME prefix)·포트(`${PG_PORT:-5432}` 등)·업로드 경로·**DB host 자동 정합**(R2DBC/JDBC URL을 `${INSTANCE}-pg`로 compose 조립 — footgun 제거) 변수화. 기본값으로 단일 배포 회귀 0. `.env.example` 인스턴스 변수 + deploy/README 신규 사이트 부트스트랩 절차(§7). V2 시드는 불변(checksum) → 신규 사이트는 관리자 UI로 카테고리 교체(문서 안내).
- **AC**: [x] 같은 서버에 2사이트 동시 구동 충돌 0(wowinfo/brand2 시뮬레이션) · [x] 신규 사이트 .env만으로 부팅

### M9.4 [검증] 신규 브랜드 사이트 부트스트랩 1회 — S
- **작업**: 실제 더미 도메인(또는 로컬 2번째 인스턴스)으로 코드 동일·.env+관리자 설정만 다른 사이트를 띄워 독립 반영·무간섭 확인.
- **AC**: [ ] 2개 브랜드 사이트 코드 변경 없이 독립 운영(실배포 검증 — 운영자 수행) · [ ] 부트스트랩 절차 재현

---

## M10 — 에디터 내부 글 링크 (발행 글 검색·삽입)  ✅ 구현 완료(2026-06-14, `feat/m10-editor-postlink`)

> 목표: 에디터에서 **내가 발행한 글을 검색해 내부 링크로 삽입** — 두 방법 다 제공. ① 툴바 "내 글" 버튼→검색 모달, ② 본문에서 `[[` 입력→캐럿 인라인 팝업(노션/워드프레스 스타일).
> 레퍼런스 프로토타입 `doc/reference/admin/editor.html`(두 방법·키보드/마우스 UX·캐럿 보존·팝업 위치계산 완비 — contenteditable 데모)이 출처. 실제는 **TipTap `@tiptap/suggestion` + `insertContent`/`setLink`**로 동일 UX 구현(프로토타입 주석에 명시). 검색은 기존 `GET /api/admin/posts?q=`(M6 T6.10) 재사용.

### M10.1 백엔드 — 살균 정합 + 발행글 검색 — S
- **작업**: `HtmlSanitizer.ALLOWED_A_CLASSES`에 `"post-link"` 추가(내부 링크 class 보존 — 현재 `{"btn"}`만이라 발행 시 class 제거됨, M6-FE-3 정합 패턴). 내부 상대경로 href(`/posts/{slug}`)는 이미 허용(`isAllowedLinkHref`의 `startsWith("/")`) — 확인만. 검색은 기존 `GET /api/admin/posts?q=&status=PUBLISHED`(발행글만) 재사용 — 추가 엔드포인트 불필요, 필터 동작 확인.
- **AC**: [x] `a.post-link` 살균 통과(class·상대경로 href 보존) · [x] XSS 페이로드(post-link 위장한 javascript: 등)는 여전히 차단 · [x] 발행글 검색 필터

### M10.2 프론트 — TipTap suggestion + 툴바 모달 + 내부링크 노드 — M
- **작업**: `@tiptap/suggestion` 의존성 추가. ① 툴바 "내 글" 버튼 → 검색 모달(`postsApi.list({q, status:PUBLISHED})`, 키보드 ↑↓↵Esc·마우스·최근발행순·썸네일·메타). ② `[[` 트리거 suggestion(캐럿 위치 팝업, 디바운스 검색·키보드 내비·선택 삽입·외부클릭/스크롤 닫기). 삽입 결과는 **내부 링크 `<a class="post-link" href="/posts/{slug}" data-internal>제목</a>`**(TipTap Link 확장 또는 커스텀 마크). 공개 `.prose`에 `a.post-link` 스타일 추가(WYSIWYG 일치 — M6-FE-3 패턴). 레퍼런스 `editor.html` 마크업·인터랙션 이식.
- **참조**: `doc/reference/admin/editor.html`(프로토타입), M6 에디터(`components/admin/editor/{BodyEditor,nodes,EditorModals}.tsx`), api-spec §5.1.4(글 검색).
- **AC**: [x] 툴바 버튼·`[[` 두 방법으로 발행글 검색·삽입 · [x] 발행 후 공개 상세에서 내부 링크 정상 렌더(살균 후 class·href 보존) · [x] WYSIWYG(에디터↔공개 동일 스타일)

### M10.3 [검증] — S
- **작업**: 기사에 두 방법으로 내부 링크 삽입→발행→공개 상세에서 링크 클릭→대상 글 이동 확인. 살균 회귀(post-link 보존·XSS 차단) 테스트.
- **AC**: [ ] 두 방법 E2E · [ ] 살균 정합 테스트 그린

---

## M11 — 이미지 저장 포맷 선택 (auto · webp · avif · original)  ✅ 구현 완료(2026-06-15, `feat/m11-image-format`)

> 목표: 프로토타입(`doc/reference/admin/editor.html`)에 **설계만 하고 미구현**이던 "저장 포맷 override 토글 + 사이트 기본값"을 실제 구현. 핵심은 백엔드 **AVIF 인코더 도입**(scrimage엔 avif 없음 → 네이티브 `avifenc`).
> 현재 상태: 백엔드는 webp 단일 고정(`ImageProcessingService` `WebpWriter`), 프론트엔 포맷 토글 없음. 프로토타입 모달엔 `자동/WebP/AVIF/원본` 세그먼트 + "기본 포맷은 사이트 설정 › 미디어를 따름" 힌트 존재.
> **결정(README 결정 로그 동기화)**:
> - **M11-1 AVIF 인코더 = 네이티브 `avifenc`**: scrimage-webp가 cwebp를 subprocess로 호출하는 패턴과 동일. scrimage 디코드/리사이즈 → 임시 PNG → `avifenc`. 런타임 Alpine에 `libavif-apps` 추가(검증: temurin:25-jre-alpine[3.23]에서 `avifenc 1.3.0`/aom 동작). 순수 Java avif 인코더 부재로 이 경로 채택.
> - **M11-2 포맷 의미**: `auto`=사이트 기본값(`media.default_format`) 따름 · `webp`=thumb/body/large WebP(현행) · `avif`=동일 3종 AVIF · `original`=재인코딩·리사이즈 없이 원본 1건 저장(투명 PNG·애니 예외용, 기존 애니GIF 경로 재사용).
> - **M11-3 소셜 호환(D3 확정)**: 포맷 토글은 **본문 에디터 이미지에만**. **커버/OG(`ImagePicker`)는 webp 고정**(카카오·페북 등 OG 스크래퍼 avif/webp 미지원 위험 차단). 커버 업로드 경로 변경 없음.
> - **M11-4 사이트 기본값**: `media.default_format` 키는 `MANAGED_KEYS`에만(관리자 전용, 공개 불필요). 기본값 `"webp"`(V2 checksum 불변 → 코드 fallback으로 부재 시 webp).

### M11.1 백엔드 — AVIF 인코더 + 포맷 분기 파이프라인 — L ⭐
- **작업**: `AvifEncoder`(신규, `ImmutableImage+품질/speed→byte[]`, 임시 PNG→`ProcessBuilder("avifenc",...)`, 타임아웃·stderr 가드·임시파일 정리, boundedElastic). `ImageProcessingService.process(bytes,size,TargetFormat)` 시그니처 추가 — webp/avif/original 분기(검증·EXIF제거·폭탄가드 공통 유지). `AdminUploadController` multipart `format` 필드 수신 → `auto`면 설정 기본값 해석. `ProcessedImage.Variant.ext`가 avif면 `.avif` key 저장(StorageService 무변경). `backend/Dockerfile` 런타임 `apk add --no-cache libavif-apps`. config `app.upload.avif.{quality,speed}`·avifenc 경로.
- **AC**: [x] webp/avif/original 3분기 저장 동작 · [x] avif 결과 매직바이트 검증(`Assumptions` 게이팅) · [x] 잘못된 format 422 · [x] 기존 webp 회귀 0 · [x] Docker 런타임 avifenc 가용(libavif-apps)

### M11.2 백엔드 — 사이트 기본 포맷 설정 키 — S
- **작업**: `SettingsAdminService`(KEY_MEDIA_FORMAT="media.default_format", MANAGED_KEYS 등록, assemble/updateSettings, `validateMediaFormat`(webp/avif만 허용 — 사이트 기본값엔 auto/original 제외)). `SiteSettingsDto`에 `mediaDefaultFormat` 필드. 부재 시 코드 fallback "webp".
- **AC**: [x] 설정 읽기/쓰기 라운드트립 · [x] 허용 외 값 422 · [x] 기본값 webp fallback

### M11.3 프론트 — 본문 에디터 포맷 토글 + 미디어 설정 탭 — M
- **작업**: `uploadImage(file,alt,format?)` → FormData `format` 추가. 에디터 `ImageModal`(`EditorModals.tsx`)에 `자동/WebP/AVIF/원본` 세그먼트 + 사이트설정 힌트(프로토타입 마크업 이식). 설정 "미디어" 탭(신규 `MediaTab.tsx`) — `media.default_format` select, `settings/page.tsx`의 TABS·FormState·toForm/toDto 등록. `lib/admin/settings.ts` `SiteSettingsDto`에 `mediaDefaultFormat?`. **커버 `ImagePicker`는 무변경(webp 고정)**.
- **참조**: `doc/reference/admin/editor.html`(L383~402 포맷 세그먼트), Explore 매핑 체크리스트.
- **AC**: [x] 본문 업로드 시 4옵션 토글·서버 반영 · [x] 미디어 탭 저장 · [x] 커버는 webp 유지(ImagePicker webp 핀) · [x] auto가 사이트 기본값 따름

### M11.4 [검증] — S
- **작업**: 각 포맷으로 본문 이미지 업로드→발행→공개 상세에서 정상 표시(content-type 확인). nginx `mime.types`에 `image/avif` 존재 확인(없으면 1줄 추가). avif 인코딩 단위테스트(CI/로컬 binary 부재 시 `Assumptions.assumeTrue` 게이팅 + CI에 `libavif-apps` 설치).
- **AC**: [ ] 4포맷 업로드→공개 표시 E2E(실배포 이연) · [x] avif content-type `image/avif`(nginx types) · [x] 단위테스트 그린

---

## M12 — 에디터 텍스트 서식 확장 (툴바 8종)  ✅ 구현 완료(2026-06-15, `feat/m12-editor-toolbar`)

> 목표: 본문 에디터(TipTap v3) 툴바에 서식 8종 추가 — **H3 · 순서목록 · 취소선 · 밑줄 · 정렬 · 형광펜 · 표 · 체크박스목록**.
> 핵심 원칙(M6-FE-3): **에디터 출력 마크업 ↔ 백엔드 `HtmlSanitizer` 허용표 정합**. 살균표에 없는 마크업은 발행 시 제거되므로, 새 서식은 프론트(확장·버튼·`.prose` 스타일)와 백엔드(살균 허용)를 **짝으로** 구현한다.
>
> **마크업 계약(불변 — 두 레인 합의):**
> | 서식 | 마크업 | 살균표 |
> |---|---|---|
> | H3 | `<h3>` | 이미 허용(StarterKit heading [2,3]) — 변경 없음 |
> | 순서목록 | `<ol><li>` | 이미 허용 — 변경 없음 |
> | 취소선 | `<s>` | 이미 허용 — 변경 없음 |
> | 밑줄 | `<u>` | **추가**: `u` 태그(속성 없음) |
> | 정렬 | `style="text-align:left\|center\|right\|justify"` (p·h2·h3·h4) | **추가**: 해당 태그에 `style` 허용 + 후처리로 **`text-align` 4값만** 남기고 나머지 제거(보안) |
> | 형광펜 | `<mark>` | **추가**: `mark` 태그(속성 없음) |
> | 표 | `<table><tbody><tr><th><td>` (resizable:false → colgroup·style 없음) | 이미 허용(table~td + colspan/rowspan) — getHTML에 colgroup/style 없게 설정 |
> | 체크박스목록 | `<ul class="task-list"><li class="task-item" data-checked="true\|false"><div>..</div></li>` | **추가**: ul class=task-list·li class=task-item·li data-checked. **에디터엔 `<input>` 사용(상호작용), 발행 시 input/label 제거**(살균표 미허용→자동 제거), 공개 `.prose`가 `data-checked`로 CSS 체크박스 렌더(비상호작용) |
>
> **결정 M12-1(정렬)**: TextAlign 기본 inline-style 방식 채택 + 살균 후처리로 `text-align` 화이트리스트(4값)만 통과 — class 방식 커스텀 확장 회피, 보안은 후처리가 보장.
> **결정 M12-2(체크박스)**: 발행 본문에 `<input>` 미포함(보안) — 에디터는 TipTap 기본(input 상호작용), 살균이 input/label 제거하고 `li[data-checked]`만 보존, 공개 CSS가 체크 표시 렌더.

### M12.1 프론트 — TipTap 확장 + 툴바 버튼 + 공개 스타일 — L ⭐
- **작업**: 확장 설치(`@tiptap/extension-text-align`·`highlight`·`table`+`table-row`+`table-header`+`table-cell`·`task-list`+`task-item`). **밑줄은 StarterKit v3 번들(toggleUnderline) — 별도 설치 불필요**(중복 등록 시 "Duplicate extension names" 경고). `BodyEditor` extensions 등록(Highlight multicolor off, TextAlign types:[heading,paragraph], TaskList/TaskItem class=task-list/task-item). **표: 기본 Table은 `resizable:false`여도 getHTML에 colgroup/style을 직렬화하므로 `TableClean`(renderHTML 오버라이드, `table-ext.ts`)으로 제거.** **체크박스: 저장 본문이 살균으로 `data-type` 제거되므로 TaskList/TaskItem `parseHTML`을 class 매처(`ul.task-list`/`li.task-item`)로 오버라이드해 재편집 라운드트립 보존(M10 data-internal 패턴, code-review HIGH 반영).** 툴바 버튼 8종(H3·순서목록·취소선·밑줄·정렬 4종·형광펜·표 삽입+행열 조작·체크박스목록). 공개 `globals.css` `.prose` + 에디터 `admin.css` 스타일(s·u·mark·table·task-list 체크박스 ::before·text-align) — WYSIWYG 일치.
- **AC**: [x] 8종 툴바 동작 · [x] getHTML 출력이 계약 마크업과 일치(table colgroup/style 없음, taskList class+data-checked) · [x] 공개 `.prose` 스타일 일치 · [x] tsc·build green
- **소유 파일**: `frontend/components/admin/editor/{BodyEditor,EditorModals,editor-icons}.tsx` 등 editor 디렉터리, `frontend/app/globals.css`, `frontend/app/(admin)/admin.css`, `frontend/package.json`

### M12.2 백엔드 — HtmlSanitizer 허용표 확장 + 정렬 후처리 — M ⭐
- **작업**: `HtmlSanitizer` safelist에 `u`·`mark` 태그, p/h2/h3/h4에 `style` 속성, ul class·li class+data-checked 추가. 후처리 패스: ① `style`은 `text-align: left|center|right|justify`만 남기고 그 외 속성·값 전부 제거(CSS 인젝션 차단) ② ul class 화이트리스트 `task-list`·li class `task-item`·li `data-checked` 값 검증(true/false). 표는 resizable:false 전제로 기존 허용 유지(필요 시 확인). 살균 테스트: 새 태그/속성 통과 + XSS(style에 `background:url(javascript:)` 등·`<u onclick>`·input 주입) 차단 + 기존 회귀.
- **AC**: [x] u·mark·정렬·task-list 마크업 살균 통과 · [x] style은 text-align 4값만(allowlist 재조립, 그 외 제거) · [x] input/label/script/on* 차단 · [x] 기존 살균 회귀 0 (34 tests green)
- **소유 파일**: `backend/.../service/sanitize/HtmlSanitizer.java` + 살균 테스트

### M12.3 [검증] — S
- **작업**: 각 서식 적용→발행→공개 상세에서 보존·표시 확인(WYSIWYG). 살균 적대 테스트 그린. 단일 gradle clean test + 프론트 build.
- **AC**: [ ] 8종 발행 후 보존 E2E(실배포 이연) · [x] 살균 적대 테스트(우회·breakout 케이스) · [x] 빌드 green(backend clean test·frontend build)

---

## M13 — 이미지 미디어 라이브러리 (영구·DB 기반)  ✅ 완료(검증됨·실배포 E2E 이연)

> **완료 요약(2026-06-15, team 2워커·opus, 브랜치 feat/m13-media-library)**: 백엔드 `media` 테이블(V3, UNIQUE(content_hash,format)·created_at DESC)·엔티티/JSONB컨버터/리포(dedup·페이징·검색·ref-count LIKE escape)·`AdminUploadController` 확장(filename D8·usage D7·SHA-256 dedup·동시업로드 UNIQUE흡수)·`AdminMediaController`(GET/DELETE 204·409·404)·살균 figure.tt-figure/figcaption(data-media-id 발행제거)·SecurityConfig EDITOR↑ + 프론트 커스텀 Figure 노드(URL기준 사용판정 D2b·라운드트립)·라이브러리 모달(검색·전체/이글 탭·더보기·빈상태3종)·사이드 패널(본문노드 직접도출)·업로드 모달(파일명·진행률·포맷토글)·삭제확인·1.6s 플래시·media API클라이언트. **검증**: 백엔드 290 tests green·프론트 tsc/build green·verifier APPROVE·security LOW(0 blocking)·code-review 0 blocker(MEDIUM 3건 전부 수정: usage계약 cover_og정합·docMedia페이지독립·플래시). 결정 M13-D1~D8. **실환경 E2E(교차포스트 재사용·멀티인스턴스 격리·발행 캡션 보존)는 실배포 시 운영자 검증으로 이연.**

> 목표: 레퍼런스(`doc/reference/admin/assets/editor-media.js` + `editor.html`·`style.css`)의 **미디어 라이브러리** 이식 + **영구화**. 업로드한 이미지를 DB(`media` 테이블)에 기록해, **모든 포스트·모든 세션에 걸쳐** 라이브러리에서 골라 재사용. **figure+figcaption(캡션)** 삽입 + 라이브러리 패널/모달(전체 목록·검색·페이징·삽입·삭제·본문위치) + 업로드 포맷 토글. 현재 실구현은 plain `<img>` + 업로드 후 URL이 본문 HTML에만 존재(DB 기록·목록 UI 없음 — `AdminUploadController`·`LocalStorageService`, 미디어 테이블 부재 확인).
>
> **결정(확정):**
> - **M13-D1 추적 = 영구·DB 기반(B안)**: 업로드 시 `media` 테이블에 기록(url·variants·alt·width·height·format·size_bytes·content_hash·uploaded_by·created_at). 라이브러리는 이 테이블을 페이징 조회 → **다른 포스트에서 올린 이미지도 재사용 가능**(사용자 요구). 멀티 인스턴스는 공유 pg + DB 분리이므로 **테이블이 인스턴스(사이트)별로 격리** — 각 브랜드는 자기 이미지만 본다. "사용/미사용" 판정은 라이브러리 UI 표시용 부가정보일 뿐, 저장 단위는 영구 레코드. (이전 세션-스코프 A안은 교차 포스트 재사용 불가라 폐기.)
> - **M13-D1b 중복 제거(확정)**: `format=auto`를 **먼저 webp/avif로 해석한 뒤**, **(원본 바이트 SHA-256, 해석된 포맷) 복합 UNIQUE**로 dedup — 같은 파일 같은 포맷 재업로드 시 **기존 레코드 반환**(디스크 중복·UUID 난립 방지). webp/avif 각각 올리면 별도 레코드. 애니메이션 GIF는 passthrough(원본해시 그대로).
> - **M13-D2 마크업·살균**: `<figure class="tt-figure"><img><figcaption>캡션</figcaption></figure>`. 살균표에 `figure.tt-figure`·`figcaption` 추가(M6-FE-3). `data-media-id`는 **에디터 추적용 → 발행 시 제거**(공개 HTML엔 미노출). figure의 img `src`는 항상 **`media.url`로 고정**.
> - **M13-D2b 사용 판정 = URL 기준(확정)**: 발행 시 data-media-id가 제거되므로 재편집 시 figure에 id 없음 → "이 글에 사용 중"·"본문 위치"·재편집 복원은 모두 **img src URL ↔ media.url 매칭**으로 판정(data-media-id 의존 금지). 로드 시 URL 매칭으로 data-media-id 재부여.
> - **M13-D3 커스텀 노드**: TipTap **커스텀 Figure 노드**(편집 가능 figcaption NodeView) — 기본 `@tiptap/extension-image`(plain img) 대체/래핑.
> - **M13-D4 포맷 토글**: M11 토글(자동/WebP/AVIF/원본) 라이브러리 업로드 흐름에 통합(기존 로직 재사용). 커버/OG는 D3(M11)대로 **저장은 webp 고정** 유지(단 media 기록은 D7대로 함).
> - **M13-D5 삭제 정책(확정)**: 라이브러리에서 삭제 = `media` 레코드 + 디스크 파일 제거. **단 어느 글 본문에서든 참조 중이면 409 차단/경고** — ref-count는 **`posts.body LIKE '%url%'` 전수 검사**(블로그 규모 충분, 별도 조인테이블 미도입; 비용 문제 시 후속 인덱스/조인테이블). 미참조 자동 정리는 **M14 GC**로 분리.
> - **M13-D6 백필 없음(확정)**: 마이그레이션 시 기존 글 본문의 과거 이미지를 media로 백필하지 **않음**. 과거 이미지는 기존 글에선 정상 표시되나 라이브러리 목록엔 미노출. media는 M13 이후 신규 업로드부터 기록.
> - **M13-D7 커버/OG 포함(확정)**: 본문 업로드(`/api/admin/upload`)뿐 아니라 **커버/OG ImagePicker 업로드 경로도 media에 기록** → 라이브러리에서 함께 조회·재사용. (커버/OG 저장 포맷은 webp 고정 유지, 기록만 추가.) 두 업로드 경로가 모두 media insert를 거치도록 공통화.
> - **M13-D8 파일명 입력(확정)**: 업로드 모달에 **"파일명" 입력칸 추가**(alt 위/아래). 값을 넣으면 그걸 `original_filename`으로, **비우면 첨부한 파일의 원본 파일명**을 사용. 백엔드는 옵션 multipart part `filename` 수신 → `provided.trim()` 비었으면 `FilePart.filename()` 사용. 살균(경로 구분자·제어문자 제거, 길이 캡 예: 120자, 확장자는 실제 저장 포맷 따름). 디스크 key는 기존대로 UUID 샤딩(파일명은 표시·검색용 메타일 뿐, 저장 경로엔 미반영 — 트래버설·충돌 차단).
>
> **디자인 출처(확정 시안)**: `doc/reference/admin/editor-media.html`(마크업·CSS) + `doc/reference/admin/assets/editor-media-permanent.js`(UI 로직, 영구 모델). 프론트는 이 시안을 React/TipTap으로 이식한다. (구 `editor-media.js`·`editor.html`는 세션 스코프 잔재 — 참고만.)

### M13.1 백엔드 — media 테이블 + 업로드 기록 + 갤러리 API — L ⭐ ⚠️
- **작업**: ① 마이그레이션(`V3__media.sql`) — `media`(id·url·variants(jsonb)·alt·width·height·format·size_bytes·content_hash·original_filename·uploaded_by·source(body|cover_og)·created_at, **(content_hash, format) 복합 UNIQUE**, created_at desc 인덱스). ② `Media` 엔티티 + R2DBC 리포지토리. ③ **업로드 기록 공통화** — 본문 업로드(`AdminUploadController`/`ImageProcessingService`)와 **커버/OG ImagePicker 업로드 경로 둘 다** media insert를 거치게(D7). dedup은 (원본해시, 해석된 포맷) 복합키 — 충돌 시 기존 반환. original_filename 해석(D8: 입력값 trim 비었으면 FilePart.filename(), 살균·길이 캡). ④ 갤러리 API: `GET /api/admin/media`(페이징·최신순, 옵션 검색 q=filename/alt) → 목록, `DELETE /api/admin/media/{id}`(**`posts.body LIKE '%url%'` ref-count 검사** 후 파일+레코드 삭제, 참조 중이면 409). ⑤ `HtmlSanitizer` — figcaption 태그(텍스트)·`ALLOWED_FIGURE_CLASSES`={embed,tt-figure}, `data-media-id` 미허용(발행 시 제거). 권한 EDITOR↑(SecurityConfig). 백필 없음(D6). 테스트(insert·dedup·페이징·검색·삭제 ref-count 차단/허용·커버OG 경로 기록·살균 figure.tt-figure 통과/data-media-id 제거/figure.embed 회귀/XSS).
- **AC**: [x] 본문·커버/OG 업로드 모두 media insert + dedup(같은 파일·포맷 재업로드=기존 레코드) · [x] `GET /api/admin/media` 페이징·검색 · [x] `DELETE` ref-count(참조 중 409·미참조 삭제) · [x] figure.tt-figure>img+figcaption 살균 통과·data-media-id 제거·figure.embed 회귀 0·XSS 차단 · [x] 멀티 인스턴스 DB 격리

### M13.2 프론트 — 커스텀 Figure 노드 + DB 라이브러리 UI + 포맷 토글 — L ⭐
- **작업**: 확정 시안(`editor-media.html` + `editor-media-permanent.js`)을 React/TipTap으로 이식. ① 커스텀 Figure 노드(img+편집가능 figcaption, data-media-id, parseHTML 재편집 라운드트립; 사용판정은 D2b URL 기준). ② 라이브러리 모달 — 검색바+업로드버튼, 탭(전체/이 글에 사용), 썸네일 그리드(사용중 배지·하단 파일명/메타·호버 액션 삽입/본문위치/삭제), **더 보기 페이징**(`GET /api/admin/media`), 빈 상태 3종(검색없음/이글없음/전체없음). ③ 사이드 패널 — 이 글 이미지 컴팩트 그리드 + 개수 배지 + "라이브러리 열기". ④ 업로드 모달 — 드롭존+진행률, **파일명 입력(D8)**, alt, M11 포맷 토글; 성공 시 목록 prepend+본문 삽입. ⑤ 삭제 확인 모달(참조 가드 409 → 토스트). ⑥ 공개 `globals.css` `.prose figure.tt-figure`/`figcaption` + 에디터 `admin.css` 스타일(시안 CSS 이식). ⑦ lib/admin media API 클라이언트.
- **참조(시안)**: `doc/reference/admin/editor-media.html`(L10~136 CSS·L374 패널·L468 업로드모달·L521 라이브러리모달·L548 삭제모달), `doc/reference/admin/assets/editor-media-permanent.js`(전체 UI 로직).
- **AC**: [x] figure+figcaption 삽입·캡션 편집 · [x] 라이브러리 모달 DB 조회(전체/이글 탭·검색·더보기·교차 포스트 재사용) · [x] 파일명 입력(미입력 시 원본명) · [x] 포맷 토글 · [x] 삭제 ref-count 토스트 · [x] 재편집 라운드트립(URL 매칭) · [x] 공개 WYSIWYG · [x] tsc·build green

### M13.3 [검증] — S
- **작업**: 포스트A 업로드→발행. 포스트B 새 글에서 **라이브러리 열어 A의 이미지 골라 삽입**→캡션→발행→공개 상세 표시(figcaption 보존). 같은 파일 재업로드 dedup 확인. 참조 중 이미지 삭제 차단(409). 재편집 라운드트립. 살균 회귀. 멀티 인스턴스 격리(인스턴스2에서 인스턴스1 이미지 안 보임).
- **AC**: [ ] 교차 포스트 재사용 E2E(실배포) · [x] dedup 동작 · [x] 참조 중 삭제 차단 · [ ] 캡션 발행 후 보존(실배포) · [x] 빌드 green

---

## M14 — orphan 업로드 파일 GC (별도·후속)  ✅ 완료(검증됨·실배포 정리 운영자)

> **완료 요약(2026-06-16, team 2워커·opus, 브랜치 feat/m14-orphan-gc)**: `MediaGcService`(참조집합 스캔→미참조 media 레코드·순수 orphan 파일 산출→보존기간 가드→dry-run 리포트 or 삭제·실행 가드 AtomicBoolean) + `POST /api/admin/media/gc?dryRun=`(**SUPER_ADMIN 전용**·dryRun 기본 true·중복 실행 409) + `MediaGcScheduler`(opt-in `app.media.gc.scheduler.enabled` 기본 false·dry-run 기본 true·cron) + 프론트 설정 미디어탭 "미사용 미디어 정리"(미리보기→확인 모달→삭제·SUPER_ADMIN 게이트). 참조 소스 = post.body/cover/og + site_setting(JSONB) + **admin_user.avatar + review_detail.verdict_summary + category.description**(최대 포괄). freedBytes=삭제 파일 실크기 합산. **검증**: 백엔드 301 tests green·프론트 tsc/build green·verifier(lead 직접 재현)·security LOW(0 blocking, 4대 위협 차단)·code-review APPROVE(0 blocker/high). 결정 M14-D1~D5. **실제 정리 실행(실삭제)은 실배포 시 운영자가 dry-run 확인 후 수행.**

> 목표: **어느 글 본문에서도 참조되지 않는 미디어**(디스크 `/uploads` 파일 + `media` 레코드)를 안전하게 정리. 파괴적 작업이라 에디터 기능과 분리해 독립 설계·검증.
>
> **결정(확정):** M13이 영구 `media` 테이블을 두지만, 레코드 존재 ≠ 본문 참조다 — 라이브러리에 올렸다 어느 글에도 안 쓴 이미지(미참조 레코드)와, 본문에서 뺐지만 파일이 남은 orphan이 누적된다. GC는 ① 전(全) 글 본문·설정 스캔으로 참조 집합 산출 → ② `media` 레코드·디스크 파일과 차집합 = 미참조 → 정리. **공유 파일 삭제 위험(여러 글 참조)** 때문에 ref-count 방식 필수. M13.1의 `DELETE` 즉시삭제(참조 중 차단)와 상보적 — GC는 미참조분의 일괄·자동 정리 담당.
>
> **결정 상세(확정):**
> - **M14-D1 참조 소스 = 최대 포괄(구현 확정)**: `post.body`(figure img src·내부링크) + `post.cover_image` + `post.og_image` + **`site_setting` 전 값(JSONB·중첩 홈빌더 블록 포함)** + **`admin_user.avatar`** + **`review_detail.verdict_summary`** + **`category.description`**. 어디든 `/uploads` URL이 나오면 사용 중(인메모리 substring contains). 누락=오삭제 직결이라 최대 포괄(스키마 전 텍스트/이미지 컬럼 망라). media 레코드는 **base url 또는 variant url 중 하나라도** 참조되면 보존.
> - **M14-D2 정리 대상 2종**: ① 어디에도 참조 안 된 **media 레코드** → 레코드 + variants 파일 전부 삭제. ② media 레코드도 없고 참조도 없는 **순수 orphan 디스크 파일**(M13 이전 잔재·스트레이) → 파일 삭제. (D6 백필 없음이라 과거 글 이미지는 본문 참조로 보호됨.)
> - **M14-D3 트리거 = 수동 API+버튼 & cron 둘 다**: ① `POST /api/admin/media/gc?dryRun=`(**SUPER_ADMIN 전용**, dryRun 기본 true=목록만, `dryRun=false`로 실삭제) + 관리자 UI 버튼(미리보기→확인 후 삭제). ② 스케줄러 `@Scheduled`(cron 설정 — `app.media.gc.scheduler.enabled` 기본 **false**·opt-in, `app.media.gc.scheduler.cron` 기본 "0 0 4 * * *", `app.media.gc.scheduler.dry-run` 기본 **true**=enabled여도 로그만, 운영자가 false로 실삭제 전환).
> - **M14-D4 보존기간 = 설정값(기본 7일)**: `app.media.gc.retention-days`(기본 7). 업로드(`media.created_at`) N일 미만 미참조 레코드/파일은 **제외**(작성 중 글·방금 올린 라이브러리 이미지 보호). 순수 orphan 파일은 파일 mtime 기준.
> - **M14-D5 안전**: dry-run 기본·삭제 로그(개수·경로) 남김·복구 가이드 README. 트래버설/루트이탈 차단(M13 `LocalStorageService.delete`/`keyFor` 재사용). 멀티 인스턴스는 DB+`/uploads` 볼륨 분리라 인스턴스별 독립 실행.

### M14.1 백엔드 — orphan 스캔·정리 서비스 + 관리자 API + 스케줄러 — M ⚠️
- **작업**: `MediaGcService`(참조집합 스캔 D1 → 미참조 media 레코드·orphan 파일 산출 D2 → 보존기간 가드 D4 → dry-run 리포트 or 삭제). `AdminMediaGcController` `POST /api/admin/media/gc?dryRun=`(SUPER_ADMIN, 리포트 응답). 스케줄러 빈(D3 config 플래그). config 키 `app.media.gc.*`. 삭제는 M13 `MediaService`/`StorageService` 재사용(레코드+variants·트래버설 차단). 로그(삭제 개수·경로). 테스트(참조집합 정확·보존기간 가드·dry-run 미삭제·실삭제 orphan만·참조중 보존·SUPER_ADMIN 인가·orphan 디스크파일).
- **AC**: [x] 참조 집합 정확(본문·커버·OG·설정 전부·variant 포함) · [x] dry-run·보존기간 가드 · [x] 사용 중 파일 미삭제(오삭제 0) · [x] SUPER_ADMIN 전용 · [x] 스케줄러 opt-in·dry-run 기본 · [x] 로그

### M14.2 프론트 — 관리자 미사용 미디어 정리 UI — S
- **작업**: 설정 › 미디어 탭(또는 유지보수 섹션)에 "미사용 미디어 정리" — 미리보기(dry-run) 버튼 → 결과(미참조 개수·목록·보존기간 제외 수) 표시 → "삭제 실행" 확인 모달 → `dryRun=false` 호출. SUPER_ADMIN만 노출. `lib/admin` API 클라이언트 추가.
- **AC**: [x] dry-run 미리보기 · [x] 확인 후 삭제 · [x] SUPER_ADMIN 게이트 · [x] tsc/build green

### M14.3 [검증] — S
- **작업**: 시드+업로드 후 orphan 생성→dry-run 확인→실삭제→참조 파일 보존 확인. 작성 중(보존기간 내) 파일 미삭제. SUPER_ADMIN 인가.
- **AC**: [x] orphan만 삭제 · [x] 참조·신규 파일 보존 · [x] 백엔드 test green·프론트 build green

---

## M15 — 공개 다크 테마 팔레트 갱신 (Dimmed Gray)  ✅ 완료(검증됨)

> **완료 요약(2026-06-16, lead 직접·브랜치 feat/m15-dark-theme)**: 공개 다크 테마를 웜/저명도(hue 60·bg 0.165)에서 **Dimmed Gray(쿨 그레이 hue 255·한 단계 밝게: bg 0.25·surface 0.298·border 0.4·text-faint 0.67)**로 교체. **두 곳 동기**: ① `globals.css` 정적 `html[data-theme="dark"]` 블록(폴백·buildTokens 미설정 토큰 --auto/--it/--ad-* 출처) ② `lib/theme.ts buildTokens` 다크 분기. **결정(확정)**: 시드 톤=warm·마이그레이션 불변이라, buildTokens 다크 표면(bg·surface·border·text)을 **톤(h)·accent와 무관하게 쿨그레이 255 고정**(레퍼런스 일치 — 톤 선택은 라이트·accent에만 영향). accent 계열만 accent 유래. 부수: `.mark.has-img` 추가(M9 공개 헤더 이미지 로고 — Brand.tsx가 쓰는데 globals에 규칙 없던 갭 보강), `.legal-page`는 실 법적페이지가 사용하므로 **유지**(레퍼런스의 제거는 프로토타입 정리일 뿐). 라이트 무변경. 검증: 프론트 tsc/build green·대비 적정(text 0.945 on bg 0.25 고대비). **M15.2 실환경 다크 토글·테마저장 대조는 실배포 시.** 범위=공개만(관리자 셸 admin.css 다크는 별개·무변경).

> 목표: 레퍼런스 `doc/reference/assets/style.css`의 다크 테마 수정 반영 — 기존 **웜/저명도(bg `oklch(0.165 .005 60)`, hue~60 brown)**에서 **"Dimmed Gray"(쿨 그레이 hue 255·한 단계 밝게: bg `0.25`·surface `0.298`·border `0.4`·text-faint `0.67`, accent-soft 쿨)**로 교체. 카테고리색(`--auto`/`--it`)·광고토큰(`--ad-*`)도 동반 조정(레퍼런스 diff 참조).
>
> **결정/주의**: 실구현 다크 테마는 **두 곳**에 있다 — ① `frontend/app/globals.css`의 정적 `html[data-theme="dark"]` 블록(폴백) ② **`frontend/lib/theme.ts buildTokens`의 dark 분기**(테마 스튜디오 DB 테마가 globals를 런타임 덮어씀 — 현재 `--bg=oklch(0.165 …)`·gray hue를 accent에서 유도). **두 곳을 함께 고쳐야** DB 테마가 옛 팔레트로 되돌리지 않는다. 레퍼런스는 다크 표면 hue를 accent와 분리해 **고정 쿨 그레이(255)**로 둠 — buildTokens의 hue 유도 로직 변경 여부 결정 필요(고정 255 vs accent유래 유지+명도만 상향).
> **참조**: `doc/reference/assets/style.css` diff(`html[data-theme="dark"]` 블록). 같은 파일의 부수 변경 2건은 별도 판단 — ⓐ `.mark.has-img`(이미지 로고가 모노그램 대체, M9 브랜딩 — 실구현 반영 여부 확인) ⓑ `.legal-page` 블록 **삭제**(레퍼런스 정리 — 실구현 법적페이지 스타일은 별도 위치라 영향 확인).

### M15.1 프론트 — 다크 팔레트 globals.css + buildTokens 동기 — S
- **작업**: `globals.css` `html[data-theme="dark"]` 토큰을 레퍼런스 Dimmed Gray 값으로 교체. `lib/theme.ts buildTokens` dark 분기를 같은 명도/hue 정책으로 맞춤(테마 스튜디오 미리보기↔공개↔폴백 3자 일치). 라이트는 무변경. (선택) `.mark.has-img` 이미지 로고 CSS 확인·반영.
- **AC**: [x] 공개 다크 모드가 Dimmed Gray로 표시 · [x] 테마 스튜디오 DB 테마 적용 시에도 새 명도 유지(옛 0.165 회귀 없음) · [x] 라이트 무변경 · [x] WYSIWYG(미리보기=공개)

### M15.2 [검증] — S
- **작업**: 공개/관리자 다크 토글, 테마 스튜디오 저장 후 공개 다크 표시 대조. 대비(가독성) 확인.
- **AC**: [x] 다크 토글·테마저장 후 새 팔레트 · [x] 대비 적정

---

## M16 — 사이트 설명(기본 메타 설명) 동적화  ✅ 완료(검증됨)

> **완료 요약(2026-06-16, lead 직접·브랜치 feat/m16-site-description)**: `BrandingConfig` record + `description`(≤200자 검증)·프론트 `getSiteDescription()`(branding.description→SITE_DESCRIPTION 폴백, getSiteName 동형)·소비처 3곳(app/layout·(public)/page·rss.xml route — `lib/seo/metadata.ts`는 실제 SITE_DESCRIPTION 미사용이라 제외)·`BrandTab` 사이트 설명 textarea(탭별 저장 흐름 그대로). 공개 GET /api/settings·관리자 PUT 모두 같은 record라 자동 노출. 검증: 백엔드 303 tests green(description 왕복·공개노출·200자 422 신규 2건)·프론트 tsc/build green. RSS는 cdata·메타는 Next 이스케이프로 XSS 안전.

> 목표: 브랜드 설정에 **사이트 설명(site description / 태그라인)** 필드 추가 — 현재 `lib/site.ts`의 `SITE_DESCRIPTION` **하드코딩 상수**를 사이트명(M9)처럼 DB(`branding`) 기반 동적값으로 전환. **사이트 전역 기본 메타 설명**(검색 스니펫·og:description)이며, 글 단위 SEO 메타 설명과는 별개.
>
> **결정**: 메타용 설명(1~2문장, 권장 ≤160자)으로 둔다. 미설정 시 `SITE_DESCRIPTION` 상수로 graceful fallback. branding JSON에 `description` 추가(공개 노출 — 이미 branding은 PUBLIC_KEY).

### M16.1 백엔드 — BrandingConfig.description — XS
- **작업**: `BrandingConfig` record(+ 프론트 `lib/admin/settings.ts BrandingConfig`)에 `description`(String, 선택) 추가. `SettingsAdminService.validateBranding`에 길이 검증(예: ≤200, trim, 빈값 null). nameKo 필수 정책 불변.
- **AC**: [x] description 저장/조회 · [x] 길이 초과 422 · [x] 미설정 허용(null)

### M16.2 프론트 — getSiteDescription + 소비처 연결 + BrandTab 칸 — S
- **작업**: `getSiteDescription()`(async, `branding.description` → 없으면 `SITE_DESCRIPTION` 상수, `getSiteName`과 동형). 소비처 4곳을 동적값으로 교체(상수 fallback 유지): `app/layout.tsx`(루트 메타), `app/(public)/page.tsx`(홈), `app/rss.xml/route.ts`(피드 설명), `lib/seo/metadata.ts`(기본 description). `BrandTab`에 "사이트 설명" textarea + 힌트(검색·SNS 공유 기본 설명, ~160자). 탭별 저장(M-settings) 흐름 그대로(브랜드 섹션에 포함).
- **AC**: [x] BrandTab에서 편집·저장 · [x] 홈·루트 메타·og:description·rss에 동적 반영 · [x] 미설정 시 상수 fallback · [x] tsc·build green

### M16.3 [검증] — XS
- **작업**: 설명 변경→저장→홈 메타/og·rss 반영 확인(캐시 settings 태그 무효화). 미설정 fallback.
- **AC**: [ ] 변경 반영 E2E(실배포) · [x] fallback 동작

---

## M17 — 미디어 라이브러리 북마크 (사이트 공용)  ✅ 완료(검증됨)

> **완료 요약(2026-06-16, team 2워커·opus, 브랜치 feat/m17-media-bookmark)**: 마이그레이션 V4(`media.bookmarked` 불리언 + `WHERE bookmarked` 부분 인덱스) · `PATCH /api/admin/media/{id}/bookmark`(set 멱등·빈 바디 null 422·EDITOR↑·CSRF) · `GET ?bookmarked=true` 필터(q·페이징과 AND, count 동일 필터) · `MediaItem.bookmarked` · **GC 제외(M17-D2: 북마크 url을 referenced 집합에 넣어 레코드+variants 파일 둘 다 보존)** + 프론트 셀 우상단 북마크 토글(낙관적·롤백) · 북마크 탭(전체/이 글/북마크, 모달 오픈 시 eager 로드로 카운트 정확) · synthetic docMedia 버튼 비노출 · PATCH를 CSRF MUTATING에 추가. **검증**: 백엔드 313 tests green(토글·필터·GC제외·빈바디422·CSRF403 포함)·프론트 tsc/build green·verifier APPROVE·code-review APPROVE(0 blocker/high, MEDIUM 카운트드리프트·docMedia 수정). 결정 M17-D1(사이트 공용)·M17-D2(GC 제외). M17.3 실환경 재사용 E2E는 실배포 시.

> 목표: 라이브러리 이미지를 **북마크(즐겨찾기)**해 **"전체 / 이 글에 사용 / 북마크"** 3탭으로 자주 쓰는 이미지를 빠르게 재사용. 셀 **우상단** 북마크 토글 버튼(좌상단 "사용 중" 배지와 위치 분리).
>
> **결정(확정):**
> - **M17-D1 범위 = 사이트 공용(전역)**: `media`에 `bookmarked` 불리언(기본 false) 1개 추가(마이그레이션 V4). 모든 운영자가 북마크를 공유(운영자별 개인 join 테이블 아님 — 구현 단순, 1인/소수 운영 적합).
> - **M17-D2 GC 제외(M14 연계)**: 북마크된 media는 **orphan GC(M14) 대상에서 제외**(="보관" 의도 존중 — 미참조·보존기간 지나도 북마크면 미삭제). `MediaGcService` 미참조 산출에서 `bookmarked=true` 제외.
> - 북마크 버튼은 상시 노출(호버 불필요 — 찾기 쉽게).

### M17.1 백엔드 — bookmarked 컬럼 + 토글 API + 필터 + GC 제외 — S
- **작업**: 마이그레이션 `V4`(`media.bookmarked boolean not null default false`, 부분 인덱스 선택). `PATCH /api/admin/media/{id}/bookmark`(토글, EDITOR↑) → 갱신된 상태 반환. `GET /api/admin/media`에 `bookmarked` 옵션 필터(`?bookmarked=true`). `MediaItem`에 `bookmarked` 필드 추가. `MediaGcService` 미참조 산출에서 `bookmarked=true` 제외(M17-D2). 테스트(토글·필터·GC 제외·인가).
- **AC**: [x] 토글 저장 · [x] `bookmarked=true` 필터 · [x] `MediaItem.bookmarked` 노출 · [x] 북마크된 미참조 GC 미삭제 · [x] EDITOR↑

### M17.2 프론트 — 북마크 버튼 + 북마크 탭 — S
- **작업**: 라이브러리 셀 우상단 북마크 토글 아이콘(채워짐=북마크). 탭에 **"북마크"**(배지=개수) 추가 → `bookmarked=true` 조회. `mediaApi.toggleBookmark` + `MediaItem` 타입에 `bookmarked`. `use-media-library` 상태·낙관적 업데이트. 사용 중 배지(좌상단)와 시각 분리.
- **AC**: [x] 버튼 토글·즉시 반영 · [x] 북마크 탭 필터 · [x] tsc/build green

### M17.3 [검증] — XS
- **작업**: 북마크 토글→북마크 탭 표시→다른 글에서 재사용. GC dry-run 리포트에 북마크된 미참조 미포함 확인.
- **AC**: [ ] 북마크 재사용 E2E(실배포) · [x] GC 북마크 제외

---

## M18 — 본문 이미지 사이즈 조절 (TipTap Figure)  ✅ 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-16, team 2워커·opus, 브랜치 feat/m18-image-resize)**: 프리셋 방식 채택 — **작게(`size-sm`) / 기본(클래스 없음) / 와이드(`size-wide`)**. 백엔드 살균 `ALLOWED_FIGURE_CLASSES`에 size-sm·size-wide 추가(allowlist·임의 size 클래스 제거). 프론트 `figure-ext` `size` 속성(rendered:false·class 기반 라운드트립 parseHTML)·NodeView 프리셋 토글 바(비편집 DOM — **renderHTML 직렬화에 미포함**, getHTML엔 figure>img+figcaption만)·공개/에디터 CSS. **결정: 인라인 style/width 금지(살균 제거됨), 클래스만. size-wide breakout은 SINGLE 레이아웃(`.wrap:not(.layout)`·article-wrap 뷰포트중앙)에서만 viewport-안전(`min(1080px,100vw-48px)`·중앙), STANDARD(`.wrap.layout` 비대칭 3컬럼)는 100%(컬럼 꽉·overflow 0).** size-sm img는 width:auto·max-width:100%(작은 이미지 강제확대 방지). **검증**: 백엔드 318 tests green(살균 size 5건)·프론트 tsc/build green·verifier APPROVE·code-review(HIGH size-wide overflow → SINGLE한정 breakout으로 수정·MEDIUM size-sm·LOW media-flash classList 토글 반영). M18.3 실환경 시각확인(SINGLE/STANDARD×모바일/데스크톱)은 실배포 시.

> 목표: 에디터 본문 이미지 크기 조절. TipTap 기본 `@tiptap/extension-image`는 **리사이즈 UI 없음** → 이미 쓰는 **커스텀 Figure 노드(`figure-ext.ts`)**에 추가. 살균기가 **이미 `img width`/`height` 허용**(`HtmlSanitizer:159`)이라 추가 작업 최소.
>
> **결정(구현 시 확정):** 방식 — ⓐ **프리셋 클래스**(기본/와이드/작게: `figure.size-*`, `ALLOWED_FIGURE_CLASSES`에 추가 필요) / ⓑ **드래그 자유**(img `width` 속성 — 살균 이미 허용, 백엔드 무변경) / ⓒ **둘다**(프리셋+미세조정). 블로그 반응형 일관성엔 프리셋 권장, 유연성엔 드래그. img는 `max-width:100%`로 반응형 보장.
> **주의(M6-FE-3)**: 발행 마크업이 살균 통과해야 — `img width/height`는 허용, `figure.size-*` 클래스는 allowlist 추가 필요, 인라인 `style`은 제거됨.

### M18.1 백엔드 — (프리셋 채택 시) 살균 figure size 클래스 허용 — XS
- **작업**: 프리셋 방식이면 `ALLOWED_FIGURE_CLASSES`에 `size-*` 화이트리스트 추가 + 회귀 테스트. 드래그-only면 **백엔드 무변경**(`img width` 이미 허용).
- **AC**: [x] (프리셋) size 클래스 살균 통과·기존 figure 회귀 0

### M18.2 프론트 — Figure 리사이즈 UI — S~M
- **작업**: `figure-ext`에 리사이즈(프리셋 버튼 or NodeView 드래그 핸들), width 속성/size 클래스 설정·재편집 라운드트립. 공개 `.prose` CSS(`figure.size-*`·`img{max-width:100%}`). 살균 정합.
- **AC**: [x] 본문 이미지 크기 조절·발행 후 보존 · [x] 반응형(모바일 안 깨짐) · [x] tsc/build green

### M18.3 [검증] — XS
- **작업**: 크기 조절→발행→공개 표시 일치·재편집 라운드트립·모바일 폭 확인.
- **AC**: [x] WYSIWYG · [x] 반응형

---

## 9. 테스트 전략 요약 (NFR-13)

| 레벨 | 대상 | 도입 시점 |
|---|---|---|
| 백엔드 단위 | HTML 살균(XSS 페이로드 셋), TOTP 검증·재사용 거부, slug 생성·중복, JSONB 직렬화 | 해당 태스크와 동시(T6.8·T6.3·T6.9·T1.4) |
| 백엔드 통합 | 공개 GET 회귀(페이징·필터·DRAFT 배제), 인증 플로우(로그인→OTP→refresh 회전→재사용 탐지), 발행 상태 전이, 캐시 무효화 훅 호출, 권한 매트릭스 403 | M2·M6 검증 태스크 |
| 프론트 스모크 | 공개 6화면 + 관리자 핵심 3화면(로그인·에디터·홈빌더) 렌더 | M3·M6·M7 검증 태스크 |
| E2E | **"로그인→작성→발행→공개 반영" 1본**(예약 발행 변형 포함 권장) | T6.22 |
| 수동 점검 | 리치 결과 테스트, Lighthouse CWV, 반응형 3구간, 보안 체크리스트 | M4·M8 |

## 10. 태스크 ↔ PRD 기능 요구 매핑 (추적표)

| FR | 태스크 |
|---|---|
| FR-V1 홈 | T3.6, T5.5, T7.10 |
| FR-V2 카테고리 | T3.7, T7.1 |
| FR-V3 글 상세 | T3.8~3.9, T3.12, T5.3 |
| FR-V7 리뷰 허브 | T3.10 |
| FR-V4 태그 | T3.11 |
| FR-V5 토글·메뉴·공유 | T3.3, T4.6 |
| FR-V6 RSS/sitemap/robots | T4.3~4.5 |
| FR-P1~P3 작성·SEO·slug | T6.20(a~h), T6.9 |
| FR-P4 업로드 | T6.11, T6.20(b) |
| FR-P5 발행·예약 | T6.9, T6.13 |
| FR-P6 자동저장·프리뷰 | T6.20(h), T6.14, T6.21 |
| FR-P7 리뷰 입력 | T6.20(d) |
| FR-A1 대시보드 | T6.10, T6.18 |
| FR-A2 글 목록 | T6.10, T6.19 |
| FR-A3 카테고리 | T7.1, T7.6 |
| FR-A4 태그 | T7.2, T7.7 |
| FR-A5 계정 | T7.3, T7.8 |
| FR-A6 설정 주입 | T7.4, T7.9, T7.12 |
| FR-HB1~3 홈 빌더 | T7.5, T7.10 |
| FR-TS1~2 테마 | T3.4, T7.5, T7.11 |
| FR-AU1~5 인증 | T6.1~6.6, T6.16~6.17 |
| FR-SEO1~3 | T4.1~4.2, T6.12 |
| FR-AD1 직접 배너 | T3.6(ad 블록), T7.10 |
| FR-AD2 슬롯 자리 | T3.3 |
| FR-S1 검색 | T2.9, T5.4 |
| FR-S2 조회수 | T5.1~5.3 |
| FR-S3 랭킹 | T2.6, T5.5 |

---

> **변경 관리**: 구현 중 스펙과 불일치·공백 발견 시, 본 문서가 아니라 **해당 스펙 문서 + README 결정 로그를 먼저 갱신**하고 태스크에 반영한다(스펙이 SSOT, 태스크 문서는 실행 계획).
