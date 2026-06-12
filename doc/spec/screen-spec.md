# 화면 정의서 — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (3장 프론트엔드/라우팅, 5장 레이아웃·폴백, 12장 관리자 페이지 상세, 1장 레퍼런스 분석)
> 대상: **Next.js (App Router, TS)** 공개 사이트 + 동일 앱 `/admin` 라우트 그룹(관리자)
> 이 문서는 base_concept 3·5·12장과 레퍼런스 정적 프로토타입(`doc/reference/`)을 **화면·컴포넌트·폼 필드·상태·연동 API 수준**으로 구체화한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.3 (X-32·X-33 반영) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | `data-model.md`(5장), `api-spec.md`(6장), `security-spec.md`(4·10장), `seo-rendering.md`(8·9장) — *전 문서 Draft 완료* |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.3 | 2026-06-12 | X-32(리뷰=타입·A안): 리뷰 허브 `/reviews` 화면(4.6) 신설, 칩 렌더 규칙(타입 칩+카테고리 칩), 내비·cat-bar '리뷰' 고정 항목, breadcrumb=홈›카테고리›글제목, 테마 catColors에서 리뷰 제외 + X-33(토글 해제 저장 시 review_detail 삭제 경고) | — |
| v0.2 | 2026-06-12 | 검수 A~D항 반영 — 연동 API 구체화(X-14·16·17·18·20), 대시보드 delta 제외(X-21), 복제/일괄(X-19), 서브탭=큐레이션 태그(X-22/23), 이미지 포맷 고정(X-25), spec_table 단일 그룹(X-26), 인기 검색어 대체(X-27), 제휴 고지(X-31), 레퍼런스 잔재 처리 규칙 | — |
| v0.1 | 2026-06-12 | 초안 — 공개 5화면 + 관리자 10화면 + 공통 UI/상태 패턴. base_concept 3·5·12장 + 레퍼런스 기반 | — |

---

## 1. 목적 & 범위

- **목적**: 공개 사이트와 관리자(`/admin`)의 모든 화면을 라우트·레이아웃·컴포넌트·데이터 소스·상태·인터랙션 단위로 확정하여, 프론트엔드 구현(컴포넌트 분해·API 연동·상태 처리)의 단일 기준(SSOT)을 제공한다.
- **범위(In)**: 공개 읽기 화면(홈/카테고리/기사 상세/리뷰 상세/검색), 관리자 운영 화면(로그인/대시보드/글 목록/에디터/홈 빌더/테마 스튜디오/카테고리/태그/계정/사이트 설정), 공통 UI(헤더·푸터·테마·반응형), 공통 상태·검증 패턴.
- **범위 외(Out)**: API 엔드포인트 상세 스펙(요청·응답 스키마) → `api-spec.md`. 인증·살균·rate limit 상세 → `security-spec.md`. ISR/캐시 무효화·JSON-LD 상세 → base_concept 8·9장 / `seo-rendering.md`. 뉴스레터·댓글 UI(14장 TODO).
- **공통 규약 (반영)**:
  - 공개 사이트는 **로그인 없는 순수 읽기**(회원 개념 없음). 관리자는 **동일 앱 `/admin` 라우트 그룹**(`app/(admin)/admin/*`), middleware 인증 가드 + `noindex` + `robots.txt Disallow`.
  - 데이터는 전부 **API(api-spec.md)에서** 받음. 화면별 "데이터 소스"에 base_concept 6장 엔드포인트명을 명시(상세는 api-spec.md).
  - 권한: **EDITOR / SUPER_ADMIN** 구분(12.2 화면맵 그대로).
  - 공개 마크업/스타일은 레퍼런스 `style.css`를 `globals.css`로 이식(Tailwind 미도입). 관리자는 **shadcn/ui + Tailwind**(관리자 영역에만).
  - **레퍼런스 잔재 처리 규칙(검수 C항)**: ① 언어 토글(`lang-btn`)·`data-ko/data-en` 다국어 속성은 이식 시 **전부 제거**(한국어 단일). ② 레퍼런스 에디터에 없는 **slug 입력란은 신규 제작**(5.4.4). ③ 레퍼런스의 카테고리 구성(cars/it-tech 등 5종)·계정 삭제 모달 카피("삭제된 사용자")는 **스펙이 우선**(시드 4종 X-23 · 비활성화 X-1) — 프로토타입은 시각·레이아웃 기준으로만 사용.

---

## 2. 화면 맵 & 라우팅

### 2.1 사이트맵 다이어그램

```mermaid
graph TD
    subgraph 공개["공개 사이트 (로그인 없음 · ISR/동적)"]
        Home["/  홈"]
        Cat["/category/[slug]  카테고리 목록"]
        Post["/posts/[slug]  글 상세 (ARTICLE|REVIEW)"]
        Tag["/tag/[slug]  태그 목록 (noindex)"]
        Search["/search  검색 결과 (동적)"]
        Reviews["/reviews  리뷰 허브 (type=REVIEW)"]
        Legal["/privacy · /terms · /affiliate  법적 페이지"]
        Home --> Cat --> Post
        Home --> Post
        Home --> Search
        Home --> Reviews --> Post
        Tag --> Post
        Post --> Tag
    end
    subgraph 관리["/admin 라우트 그룹 (인증 가드 · noindex · 캐시 제외)"]
        Login["/admin/login  로그인+OTP"]
        Dash["/admin  대시보드"]
        Posts["/admin/posts  글 목록"]
        Editor["/admin/posts/new · /admin/posts/[id]  에디터"]
        HB["/admin/home-builder  홈 빌더"]
        Theme["/admin/theme  테마 스튜디오"]
        Cats["/admin/categories  카테고리"]
        Tags["/admin/tags  태그"]
        Acc["/admin/accounts  관리자 계정"]
        Set["/admin/settings  사이트 설정"]
        Login --> Dash --> Posts --> Editor
        Dash --> HB & Theme & Cats & Tags & Acc & Set
    end
    Editor -. "발행 → revalidate+purge" .-> Post
    HB -. revalidate .-> Home
    Theme -. "전체 revalidate" .-> 공개
```

### 2.2 공개 라우트 표

| 라우트 | 화면 | 렌더링 | 캐시 | 권한 | 비고 |
|---|---|---|---|---|---|
| `/` | 홈 | **ISR** | on-demand(발행) + 시간기반(5~10분, 랭킹) | 공개 | `home_layout` 블록 구성대로 렌더(9.4) |
| `/category/[slug]` | 카테고리 목록 | **ISR** | on-demand(발행) | 공개 | 그리드 + 서브탭 필터 |
| `/reviews` | **리뷰 허브**(type=REVIEW 목록) | **ISR** | on-demand(리뷰 발행/수정) | 공개 | X-32 — 탭=카테고리 필터, 정렬 최신/평점순(4.6) |
| `/posts/[slug]` | 글 상세(기사/리뷰 통합) | **ISR** | on-demand(발행/수정/삭제) | 공개 | `type`(ARTICLE/REVIEW)·`layout`(STANDARD/SINGLE)로 렌더 분기. 조회수만 동적 섬(7.5) |
| `/tag/[slug]` | 태그 목록 | **ISR** | on-demand(발행) | 공개 | **noindex**(thin content, 8.1) |
| `/search` | 검색 결과 | **동적**(SSR) | 캐시 안 함 | 공개 | `?q=&tag=&sort=` 쿼리 |
| `/privacy`·`/terms`·`/affiliate`·`/about`·`/contact` | 법적/정적 페이지 | 정적 | — | 공개 | 별도 정적 페이지(11장 법적 페이지) |
| `/sitemap.xml`·`/robots.txt`·`/rss.xml`·`/ads.txt` | SEO 산출물 | route handler | — | 공개 | base_concept 8.3·14장 |

> slug 미존재 시 `post_redirect.old_slug` 폴백 → **301**, 없으면 **404**(data-model 4.6).

### 2.3 관리자 라우트 표

| 라우트 | 화면 | 렌더링 | 권한 | 연동 API(주) |
|---|---|---|---|---|
| `/admin/login` | 로그인(2단계 OTP) | 동적(CSR) | 공통(미인증) | `POST /api/admin/auth/login`, `/otp`, `/otp/setup` |
| `/admin` | 대시보드 | 동적 | EDITOR↑ | `GET /api/admin/posts`(최근·임시, X-14) · `GET /api/admin/dashboard/stats`(집계 — 누적값만, X-21) |
| `/admin/posts` | 글 목록 | 동적 | EDITOR↑ | `GET /api/admin/posts` |
| `/admin/posts/new`<br>`/admin/posts/[id]` | 글 작성·편집 에디터 | 동적 | EDITOR↑ | `GET /api/admin/posts/{id}`(로드, X-14) · `POST/PUT /api/admin/posts` · `/upload` · `/posts/slug-check` · `POST /api/admin/posts/{id}/preview-token`(미리보기, X-16) |
| `/admin/home-builder` | 홈 빌더 | 동적 | **SUPER_ADMIN** | `GET/PUT /api/admin/home-layout` |
| `/admin/theme` | 테마 스튜디오 | 동적 | **SUPER_ADMIN** | `GET/PUT /api/admin/theme` |
| `/admin/categories` | 카테고리 관리 | 동적 | **SUPER_ADMIN** | `GET/POST/PUT/DELETE /api/admin/categories` |
| `/admin/tags` | 태그 관리 | 동적 | **SUPER_ADMIN** | `GET/POST/PUT/DELETE /api/admin/tags` |
| `/admin/accounts` | 관리자 계정 | 동적 | **SUPER_ADMIN** | `GET/POST/PUT/DELETE /api/admin/users` |
| `/admin/settings` | 사이트 설정 | 동적 | **SUPER_ADMIN** | `GET/PUT /api/admin/settings` |

> `/admin/*`는 **Cloudflare·ISR 모두 캐시 제외 + noindex**(9.1·9.3). EDITOR가 SUPER_ADMIN 전용 라우트 접근 시 [권한 부족 처리](#54-권한-부족-처리) 적용.

---

## 3. 공통 UI

레퍼런스 `style.css`(714줄) 기반. 공개 화면 전반의 헤더·푸터·테마·반응형을 공유 컴포넌트로 구성한다.

### 3.1 헤더 (`site-header`)

| 영역 | 구성 | 동작 |
|---|---|---|
| 모바일 메뉴 버튼(`menu-btn`) | 햄버거 아이콘 | 모바일에서 `mobile-menu` 슬라이드다운 토글 |
| 브랜드(`brand`) | `W` 마크 + "와우**인포**" | `/`로 이동 |
| 메인 내비(`main-nav`) | 홈·자동차·IT·테크·리뷰·뉴스 | 홈 + **카테고리(`GET /api/categories` 동적 구성)** + **'리뷰' 고정 항목(`/reviews` — 카테고리 아님, X-32)**. 현재 페이지 `active` |
| 헤더 검색(`header-search`) | 인풋 + 토글 버튼 | submit 시 `/search?q=` 이동. 모바일은 아이콘만 → 펼침 |
| 테마 토글(`theme-btn`) | sun/moon SVG | 라이트/다크 전환(3.4) |
| 카테고리 바(`cat-bar`) | 가로 스크롤 칩 내비 | 모바일 보조 내비 — **카테고리 + '리뷰' 고정 항목**(X-23/X-32: 레퍼런스의 전기차/모빌리티 칩은 카테고리 페이지 서브탭으로 흡수, cat-bar엔 미노출) |

> 레퍼런스의 **언어 토글(`lang-btn`)은 제거**(한국어 단일, base_concept 3장). `data-ko/data-en` 다국어 속성도 이식 시 제거.

### 3.2 푸터 (`site-footer`)

- **브랜드 + 소개문 + SNS(X·YouTube·Instagram)**.
- **링크 컬럼**: 콘텐츠(카테고리), 회사(사이트 소개·문의), **이용 안내(이용약관·개인정보처리방침·제휴 표시 안내)**.
- **하단 바**: 법적 링크 반복 + 저작권 + **사업자 정보(`footer-biz`)** — 대표·사업자등록번호·통신판매업신고·청소년보호책임자·주소.
- 개인정보처리방침·쿠키 안내는 별도 정적 페이지로 분리 제작(11장 법적 페이지).

### 3.3 Breadcrumb (`crumb`)

- 상세 페이지 상단: **홈 › 카테고리 › 글제목** 형태(X-32 — 레퍼런스의 "홈 › 리뷰 › 전기차" 같은 중간 단계 없음). `BreadcrumbList` JSON-LD와 1:1(8.2). 리뷰 허브 자체는 "홈 › 리뷰".
- 카테고리/검색은 `eyebrow`(상단 작은 라벨)로 대체.

### 3.4 테마 라이트/다크

- `<html data-theme="light|dark">` 속성으로 oklch CSS 변수 토큰 전환(`style.css`).
- 토글 시 **`localStorage`에 사용자 선택 저장**, 재방문 시 복원. 초기값은 시스템 선호(`prefers-color-scheme`) 폴백.
- FOUC 방지: `<head>` 인라인 스크립트로 first paint 전에 `data-theme` 주입.
- **테마 스튜디오(`theme_config`)가 파생한 CSS 변수**를 루트에 주입 → `style.css` 토큰을 덮어씀(12.8). 라이트/다크 양쪽 톤 모두 파생되며, 사용자 토글은 그대로 유지.

### 3.5 반응형 브레이크포인트

| 구간 | 폭(권장) | 레이아웃 동작 |
|---|---|---|
| 데스크톱 | ≥ 1100px | **3컬럼**: 좌측 광고 레일(`ad-rail`, 160×600) + 본문 + 사이드바(`sidebar`) |
| 태블릿 | 768~1099px | 좌측 광고 레일 숨김 → 2컬럼(본문 + 사이드바) 또는 사이드바 하단 이동 |
| 모바일 | < 768px | **1컬럼**(본문만). 사이드바 박스는 본문 하단/사이 배치, `cat-bar` 가로 스크롤, `mobile-menu`, 하단 sticky 앵커 광고(`ad-sticky-foot`) |

> 광고 슬롯은 CLS 방지를 위해 `min-height`/`aspect-ratio`로 공간 예약(10.7).

### 3.6 광고 슬롯 컴포넌트(공통)

레퍼런스 `.ad-*` 마크업을 슬롯 컴포넌트화(자리만 유지, 실제 코드는 추후 `site_setting` 주입 / 14장).

| 슬롯 | 위치 | 규격 | STANDARD | SINGLE |
|---|---|---|---|---|
| `ad-leaderboard` | 헤더 하단 | 970×90 / 728×90 / 320×100 | ✅ | ✅ |
| `ad-skyscraper` | 좌측 광고 레일 | 160×600 (PC) | ✅ | **제거**(5장) |
| `ad-inline` | 피드/본문 중간 | 인피드/인아티클 반응형 | ✅ | ✅(본문 내 유지) |
| `ad-box`·`ad-halfpage` | 사이드바 | 300×250 / 300×600 | ✅ | 사이드바 제거로 미노출 |
| `ad-sticky-foot` | 모바일 하단 앵커 | 320×50 | ✅ | ✅ |
| Taboola(`taboola`) | 본문/피드 하단 | 추천 위젯 | ✅ | ✅(하단 유지, 5장) |

---

## 4. 공개 화면

각 화면 공통: 상단 헤더(3.1) + 푸터(3.2) + 광고 슬롯(3.6)을 포함하며, 아래는 **본문 영역** 중심으로 기술한다.

### 4.1 홈 (`/`)

- **목적**: 사이트 진입점. 최신·인기·카테고리별 콘텐츠를 매거진형으로 큐레이션. **홈 빌더(`home_layout`)가 정의한 블록 순서대로 본문을 렌더**.
- **레이아웃(레퍼런스 `index.html` 대응)**: `ad-leaderboard` → **3컬럼**(`ad-rail` + 본문 `layout` + `sidebar`). 본문은 `home_layout` 블록 배열을 순차 렌더, 사이드바는 고정(랭킹·인기 태그·광고 박스).
- **구성 컴포넌트**:
  - 본문 블록(7종, `home_layout`): **Hero**(`hero`, 대표 기사 1건) · **Feed**(`feed`, 썸네일+요약 리스트 + 인피드 광고) · **Grid**(`grid`, 카드 그리드) · **Category**(`category`, 특정 카테고리 묶음) · **Ranking**(`ranking`, 조회수 TOP) · **Ad**(`ad`, 직접 판매 배너) · **Newsletter**(`newsletter`, 기본 비활성/14장).
  - 카드 1개: **썸네일(`cover_image` 폴백 → `.ph` 자리표시자)** + 칩(**REVIEW면 ['리뷰' 타입 칩(accent 고정)] + [카테고리 칩]**, ARTICLE이면 카테고리 칩만 — X-32) + 제목 + 발췌(dek) + 메타(작성시간 / 리뷰면 ★별점) — data-model "cover_image 사용처".
  - 사이드바: "지금 가장 많이 본" 랭킹 리스트(`rank-list`) · 인기 태그 클라우드(`tag-cloud`) · 광고 박스 · (뉴스레터 박스는 비활성/제거).
- **데이터 소스**: `GET /api/home-layout`(블록 구성) · `GET /api/posts?sort=&category=&...`(블록별 콘텐츠) · `GET /api/posts/ranking`(랭킹) · `GET /api/categories`(칩 색·내비) · `GET /api/tags?sort=popular`(인기 태그 클라우드, X-17) · `GET /api/theme`(토큰).
- **상태 처리**:
  - 로딩: 블록별 카드 스켈레톤(이미지/제목/메타 자리).
  - 빈: 발행글 0건 시 "아직 게시된 글이 없습니다" 안내(초기 운영 대비).
  - 에러: 백엔드 다운 시 **ISR 캐시된 마지막 HTML 서빙**(읽기 가용성, 10.6). 랭킹 위젯만 실패 시 위젯 자리 폴백.
  - 404: 해당 없음(루트).
- **주요 인터랙션**: 카드 클릭 → `/posts/[slug]`. "전체 보기" → `/category/[slug]`. "더 많은 소식 불러오기" → 다음 페이지 fetch(페이지네이션/무한스크롤). 랭킹은 시간기반 revalidate 또는 위젯 클라이언트 fetch(9.4).
- **반응형**: 데스크톱 3컬럼 → 모바일 1컬럼(레일·사이드바 하단 이동), Grid `cols`는 모바일에서 1~2열로 축소.

### 4.2 카테고리 목록 (`/category/[slug]`)

- **목적**: 한 카테고리의 발행글을 그리드로 나열 + 서브탭 필터.
- **레이아웃(레퍼런스 `category.html`)**: **카테고리 히어로**(`cat-hero`: eyebrow "카테고리" + 카테고리명 `h1` + 설명 + **서브탭 `cat-tabs`**) → `ad-leaderboard` → **3컬럼**(`ad-rail` + 본문 `grid` + `sidebar`).
- **구성 컴포넌트**: 카테고리 히어로 · 서브탭 내비 — **[전체] + `category.subTags`(큐레이션 태그, X-23/data-model 6.8)** · 카드 그리드(`gcard`, 16:9 썸네일 + 칩 + 제목 + 발췌 + 메타) · 그리드 중간 인라인 광고 · 사이드바 · 페이지네이션/"더 보기".
- **데이터 소스**: `GET /api/posts?category={slug}&tag=&page=&sort=` · `GET /api/categories`(히어로 — `description`(X-22)·`subTags`(X-23) 포함·칩).
- **상태 처리**: 로딩=그리드 카드 스켈레톤 / 빈="이 카테고리에 글이 없습니다" / 에러=ISR 폴백 / **404**=존재하지 않는 카테고리 slug.
- **주요 인터랙션**: 서브탭 클릭 → `?tag={slug}` 쿼리로 태그 필터(X-23 — **필터 뷰는 동적 렌더**, 기본 "전체" 뷰만 ISR. `canonical`=기본 카테고리 URL로 쿼리 조합 색인 방지, seo-rendering 2장). 카드 클릭 → 상세. 페이지 이동.
- **반응형**: 그리드 3열(데스크톱) → 2열(태블릿) → 1열(모바일). 서브탭은 가로 스크롤.

### 4.3 글 상세 — 기사(ARTICLE) (`/posts/[slug]`, type=ARTICLE)

- **목적**: 일반 뉴스/기사 본문 읽기. `layout`(STANDARD/SINGLE)으로 레이아웃 분기.
- **레이아웃(레퍼런스 `article.html`)**:
  - **STANDARD**: **3컬럼**(`ad-rail` + `article-wrap` 본문 + `sidebar`). 본문 = breadcrumb → 헤드(칩·제목·dek) → 바이라인(작성일·읽는시간·**공유 버튼**·**조회수**) → 커버 figure → `prose`(TipTap HTML, 인아티클 광고 포함) → 태그 클라우드 → **관련 기사 섹션** → Taboola.
  - **SINGLE**: **풀폭**(양쪽 레일 모두 제거) — `ad-skyscraper`·`sidebar` 제거, **관련 기사 섹션 미노출**, 본문 내 인아티클 광고 + 하단 Taboola는 **유지**(5장).
- **구성 컴포넌트**: breadcrumb(3.3) · article-head · 바이라인(작성자 표시명·날짜·읽는시간) · **공유 버튼**(X·링크 복사) · **조회수(동적 섬)** · 커버 이미지(`figure`, 폴백) · prose 본문 · 인아티클 광고 · 태그 클라우드 · 관련 기사 피드(STANDARD만) · Taboola.
- **데이터 소스**: `GET /api/posts/{slug}`(본문·메타, ISR) · **`POST /api/posts/{slug}/view`**(조회수 +1 + 최신값, 클라이언트 컴포넌트 7.5) · 관련 기사·랭킹은 서버 렌더(ISR, 9.3).
- **상태 처리**:
  - 로딩: 본문 영역은 ISR라 거의 즉시. 조회수 위젯만 별도 로딩(placeholder로 높이 예약).
  - 빈: 본문 비어도 메타/제목은 렌더.
  - 에러: 조회수 fetch 실패 시 숫자 숨김(본문 영향 없음).
  - **404**: slug 미존재(+`post_redirect` 폴백 301 우선). DRAFT는 공개에서 404(프리뷰 토큰 경로 예외).
- **주요 인터랙션**: 공유(SNS/링크 복사 토스트) · 태그 클릭 → `/tag/[slug]` · 관련/Taboola 카드 클릭 · 본문 내 CTA 버튼·임베드(커스텀 노드).
- **반응형**: STANDARD 3컬럼 → 모바일 1컬럼. SINGLE은 항상 풀폭(본문 최대폭 제한).
- **SEO 자동 산출**(화면엔 입력란 없음, 7.1.2): `Article`/`NewsArticle` JSON-LD · OG/트위터 카드 · BreadcrumbList.

### 4.4 글 상세 — 리뷰(REVIEW) (`/posts/[slug]`, type=REVIEW)

- **목적**: 제품·차량 리뷰. 기사 상세 구조 + **리뷰 전용 평가 블록**. `layout` 분기는 4.3과 동일.
- **레이아웃(레퍼런스 `review.html`)**: 기사 상세와 동일 골격에 **커버 figure 직후 리뷰 블록 삽입** → 그 뒤 prose 본문. 헤드 칩 = **['리뷰' 타입 칩(accent 고정)] + [카테고리 칩]**(X-32 — 레퍼런스의 2칩 표현을 type+카테고리로 재현), breadcrumb = 홈 › 카테고리 › 글제목.
- **리뷰 전용 구성 컴포넌트**(`review_detail` 1:1, data-model 6장):
  | 컴포넌트 | 레퍼런스 | 데이터 | 설명 |
  |---|---|---|---|
  | **Score Ring**(`score-ring`) | `data-score="4.5"` | `overall_score` | 원형 총점(4.5/5) + 별 표시 |
  | **Verdict**(`verdict`) | `verdict h3 / p / verdict-stars` | `verdict_title`·`verdict_summary` | 총평 제목·요약 + 별점(미결 D-1) |
  | **Quick Specs**(`quick-specs`) | `qs`(k/v) ×4 | `quick_specs[]` | 핵심 스펙 4종(가격·주행거리·…) |
  | **Score Bars**(`score-bars`) | `row`(label/track-fill/val) | `score_bars[]` | 항목별 점수 막대(width=score/5×100, 프론트 파생) |
  | **Pros / Cons**(`pros-cons`) | `pc pro` / `pc con` | `pros[]`·`cons[]` | 좋았던 점 / 아쉬운 점 리스트 |
  | **Spec Table**(`spec-table`) | 그룹→행 테이블 | `spec_table[]` | 상세 스펙표(그룹별, data-model 6.4) |
- **데이터 소스**: `GET /api/posts/{slug}`(post + review_detail 포함) · `POST /api/posts/{slug}/view` · 사이드바 "평점 높은 리뷰" = `GET /api/posts?type=REVIEW&sort=rating&size=`(X-18).
- **상태 처리**: 로딩=ISR 즉시 / 빈=리뷰 블록 데이터 누락 시 해당 블록 생략(발행 시 review_detail 존재 권장, data-model 4.3) / 404=4.3과 동일.
- **주요 인터랙션**: 4.3과 동일 + 점수/스펙은 읽기 전용 표시.
- **SEO 자동 산출**: **`Review` + `aggregateRating`**(`overall_score`→ratingValue/bestRating=5) → **검색결과 ★ 별점 리치 스니펫**(8.2).

### 4.5 검색 결과 (`/search`)

- **목적**: 제목·본문 ILIKE + 태그 필터 검색 결과를 목록으로 표시.
- **레이아웃(레퍼런스 `search.html`)**: **검색 히어로**(`search-hero`: eyebrow "검색 결과" + "'{q}' 검색 결과" `h1` + **큰 검색 폼 `search-form-lg`**) → **3컬럼**(`ad-rail` + 본문 `results` + `sidebar`).
- **구성 컴포넌트**: 검색 히어로/폼 · **결과 바**(`results-bar`: 총 N건 + 정렬 셀렉트 관련도/최신/인기) · 결과 리스트(`result`: 16:9 썸네일 + 칩 + **`<mark>` 키워드 하이라이트 제목** + 발췌 + 메타·출처·★별점) · 사이드바 · 페이지네이션.
- **데이터 소스**: `GET /api/search?q=&tag=&sort=&page=`(동적, 캐시 안 함). 사이드바 = **인기 태그**(`GET /api/tags`, X-17) — 레퍼런스의 "인기 검색어" 랭킹은 **미도입**(검색어 로깅 없음, X-27 — 인기 태그로 대체).
- **상태 처리**:
  - 로딩: 결과 리스트 스켈레톤.
  - **빈(0건)**: "'{q}'에 대한 검색 결과가 없습니다" + 인기 태그/추천 안내.
  - 에러: "검색 중 오류가 발생했습니다" + 재시도.
  - 빈 쿼리(`q` 없음): 검색 폼만 + 인기 태그 노출.
- **주요 인터랙션**: 검색 폼 submit → `?q=` 갱신 · 정렬 변경 · 태그 필터 · 결과 클릭 → 상세.
- **반응형**: 결과는 가로형 카드(썸네일+텍스트) → 모바일 세로 스택.
- **SEO**: 동적 렌더, 검색 결과 페이지는 색인 가치 낮아 noindex 권장(`api-spec`/`seo` 확인 — 추가 제안).

### 4.6 리뷰 허브 (`/reviews`) — X-32

- **목적**: `type=REVIEW` 글 전용 목록. **리뷰 = 콘텐츠 타입, 카테고리 = 주제**(X-32 A안) 구조에서 메인 내비 "리뷰" 항목의 랜딩 페이지.
- **레이아웃**: 카테고리 목록(4.2)과 동일 골격 — 히어로(eyebrow "리뷰" + `h1` "리뷰" + 고정 소개문) → **카테고리 필터 탭([전체] + 카테고리)** → 카드 그리드(★평점 메타 포함) → 사이드바("평점 높은 리뷰" 랭킹 = `sort=rating`, 인기 태그) → 페이지네이션.
- **정렬**: 최신순(기본) / **평점순**(`sort=rating`, X-18) 셀렉트.
- **데이터 소스**: `GET /api/posts?type=REVIEW&category=&sort=&page=`.
- **상태 처리**: 4.2와 동일(로딩 스켈레톤 / 빈 "아직 리뷰가 없습니다" / ISR 폴백). 고정 라우트라 404 없음.
- **SEO**: ISR(리뷰 발행/수정 시 on-demand revalidate), robots **index**, canonical `/reviews`, **sitemap 포함**(seo-rendering 5.1). 카테고리 필터 탭은 서브탭과 동일 규칙 — `?category=` 쿼리 뷰는 동적 렌더·canonical은 `/reviews`(쿼리 조합 색인 방지).
- **반응형**: 4.2와 동일(그리드 3→2→1열, 탭 가로 스크롤).

---

## 5. 관리자 화면

각 화면 공통: 좌측 **사이드바**(브랜드 + 내비: 대시보드·글 목록·새 글 작성 + "관리" 그룹: 홈 구성·테마·카테고리·태그·관리자 계정·사이트 설정 + 하단 계정 메뉴) + **상단바**(`topbar`: 사이드바 토글·페이지 제목·테마 토글·액션 버튼). 사이드바의 "관리" 그룹은 **SUPER_ADMIN에게만 노출**(EDITOR는 대시보드/글 목록/에디터만). UI는 shadcn/ui + Tailwind(12.1).

### 5.0 관리자 공통 UI

| 요소 | 설명 |
|---|---|
| 사이드바(`sidebar`) | 브랜드 + 그룹 내비 + 하단 계정(아바타·표시명·역할 배지·드롭다운: 프로필 설정/계정 관리/로그아웃) |
| 상단바(`topbar`) | 사이드바 접기 · 페이지 제목(+dirty dot) · breadcrumb · 어드민 테마 토글 · 우측 액션(미리보기/저장/발행/적용 등) |
| 역할 배지 | `role-super`(SUPER_ADMIN) / `role-editor`(EDITOR) |
| 공통 컴포넌트 | 테이블(`tbl`) · 모달(`overlay/modal`) · 토스트(`data-toast`) · 셀렉트/인풋/스위치/세그먼트(`seg`) · 행 드롭다운 메뉴(`data-menu`) · 확인 다이얼로그(`alert`) |

### 5.1 로그인 (2단계 OTP) — `/admin/login`

- **목적**: 아이디/비밀번호 1차 → TOTP 2차 인증 → JWT(httpOnly 쿠키) 발급. 최초 로그인 계정은 OTP 등록 단계 추가.
- **구성(레퍼런스 `login.html`, 3-step)**: 중앙 카드(`login-card`) + 브랜드 + 어드민 테마 토글.
  - **Step 1 — 로그인**: 아이디 + 비밀번호 + "다음". 실패 시 인라인 에러(`alert err`).
  - **Step 2 — OTP 입력**: 6자리 OTP 박스(`otp-box` ×6) + "남은 시도 N회" 경고 + 로그인 + "처음으로". 시도 초과 시 잠금 안내(10.4).
  - **Step 3 — 최초 OTP 등록**: QR 코드(`qr-box`) + **secret key 문자열 직접 입력 대안**(`secret-str`) + 6자리 코드 입력 + "등록 완료" → Step 2로.
- **폼 필드 표**:
  | 필드 | 타입 | 검증 | 필수 |
  |---|---|---|---|
  | 아이디 | text | 비어있지 않음 | ✅ |
  | 비밀번호 | password | 비어있지 않음 | ✅ |
  | OTP 코드(2차) | 6자리 숫자 | 숫자 6자리, TOTP 검증 | ✅ |
  | OTP 등록 코드(최초) | 6자리 숫자 | secret 기반 검증 | ✅(최초만) |
- **상태**: 1차 실패(아이디/비번 오류) · 2차 실패(코드 오류·남은 시도) · 잠금(rate limit) · OTP 미등록(→Step 3) · 성공(→대시보드).
- **권한**: 미인증(공통). 성공 후 role에 따라 진입 메뉴 결정.
- **연동 API**: `POST /api/admin/auth/login`(1차) → `POST /api/admin/auth/otp`(2차) → JWT 쿠키. `POST /api/admin/auth/otp/setup`(최초 등록 QR·secret). 로그아웃: `POST /api/admin/auth/logout`(서버측 refresh 폐기 + 쿠키 삭제, api-spec §3.6).
- **주요 인터랙션**: OTP 박스 자동 포커스 이동·붙여넣기 분산 · QR 스캔 대안 키 복사 · 에러 토스트.
- **보안 비고**: rate limit·잠금·OTP 재사용 방어는 `security-spec`(10.4). Cloudflare Access 게이트(옵션).

### 5.2 대시보드 — `/admin`

- **목적**: 운영 현황 한눈에 + 빠른 진입.
- **구성(레퍼런스 `dashboard.html`)**: 인사 헤더 → **통계 카드 4종**(총 글 수·발행·임시저장·총 조회수 — **누적값만**. 레퍼런스의 delta("+N 이번 주"·"지난달 대비")와 "인기 글 TOP5 · 최근 30일"은 **MVP 제외**, X-21: 조회수가 누적 단일 컬럼이라 기간 산출 불가 — TOP5는 전체 누적 기준으로 표시) → **2:1 그리드**(최근 글 테이블 + 임시저장 목록).
- **구성 컴포넌트**: stat 카드(`stat`: 아이콘·라벨·숫자·증감) · 최근 글 테이블(제목·타입/카테고리 배지·상태 배지·조회수·날짜) · 임시저장 리스트 · "새 글 작성" 버튼.
- **상태**: 로딩=카드/테이블 스켈레톤 / 빈=글 0건 시 "첫 글을 작성해보세요" CTA / 에러=통계 fetch 실패 폴백.
- **권한**: EDITOR↑(공통). EDITOR도 접근.
- **연동 API**: `GET /api/admin/posts?status=&sort=`(최근·임시저장 — api-spec §5.1.4, X-14) + **`GET /api/admin/dashboard/stats`**(글 수·발행·임시·총 조회수 집계 — api-spec §7.3 확정, S-3. **누적 4값만 반환, delta·기간 통계 없음**, X-21).
- **주요 인터랙션**: 카드/행 클릭 → 글 목록·에디터. "전체 보기" → `/admin/posts`.

### 5.3 글 목록 — `/admin/posts`

- **목적**: 모든 글을 필터·검색·정렬·페이징으로 관리.
- **구성(레퍼런스 `posts.html`)**: 툴바(상태 탭/검색 + 타입·카테고리·정렬 셀렉트 + "새 글") → **테이블** → 페이지네이션.
- **테이블 컬럼**: 체크박스(일괄) · 썸네일(`row-thumb`, 폴백) · 제목(+`싱글` 레이아웃 배지·"커버 없음" 서브) · 타입 배지(기사/리뷰) · 카테고리 칩 · **상태 배지(발행/임시/예약)** · 조회수 · 발행일 · 행 메뉴(편집/복제/삭제).
- **필터/정렬 필드 표**:
  | 필드 | 타입 | 값 |
  |---|---|---|
  | 상태 | 탭/셀렉트 | 전체 / 발행 / 임시 / 예약 |
  | 타입 | 셀렉트 | 전체 / 기사 / 리뷰 |
  | 카테고리 | 셀렉트 | 전체 / 각 카테고리 |
  | 정렬 | 셀렉트 | 최신순 / 조회수순 / 제목순 |
  | 검색 | text | 제목 검색 |
- **상태**: 로딩=행 스켈레톤 / 빈=필터 결과 0건 안내 / 에러=재시도.
- **권한**: EDITOR↑.
- **연동 API**: `GET /api/admin/posts?status=&type=&category=&sort=&q=&page=`(api-spec §5.1.4, X-14 — `status=SCHEDULED` 파생 필터로 "예약" 탭 지원). 삭제: `DELETE /api/admin/posts/{id}`(+ 캐시 무효화·post_redirect 정리). **복제·일괄 삭제/상태변경은 전용 API 없음(X-19)** — 복제=단건 GET+POST 조합, 일괄=선택 항목 순차 호출.
- **주요 인터랙션**: 행 클릭 → 에디터 · 정렬 헤더 토글 · 일괄 선택 → 일괄 삭제/상태변경 · 행 메뉴(편집/복제/삭제 확인 모달).

### 5.4 글 작성·편집 에디터 — `/admin/posts/new` · `/admin/posts/[id]` ⭐

가장 핵심 화면. 레퍼런스 `editor.html` 기준. **sticky 헤더 + 2컬럼**(좌: 본문, 우: 설정 패널).

#### 5.4.1 sticky 에디터 헤더 (`editor-head`)

| 요소 | 설명 |
|---|---|
| 제목 입력(`title-input`) | 대형 인풋, `title` |
| **레이아웃 토글**(`seg`) | **일반(STANDARD) / 싱글페이지(SINGLE)** — SEO 패널 아님, **상시 노출**(5장·7.1.1) |
| **리뷰 항목 토글**(`cbx`) | 체크 시 본문 상단에 리뷰 입력 폼(`review_detail`) 노출 → `type=REVIEW`. **체크 해제 상태로 저장하면 기존 리뷰 입력값(review_detail) 삭제 — 경고 모달 동반(X-33)** |
| 자동저장 표시(`autosave`) | "자동저장됨 · HH:MM"(12.5) |
| 액션 | **미리보기**(토큰 프리뷰 새 탭) · **임시저장** · **발행**(예약 시 확인 모달) |

#### 5.4.2 좌측 — 본문 패널 (`editor-panel`)

- **TipTap 툴바(`tt-toolbar`)**: 굵게·기울임·H2·인용·목록·**링크(모달)**·**이미지(모달)**·**버튼(CTA) 커스텀 노드**·**임베드 커스텀 노드**(7.1).
- **본문 에디터(`tt-body`)**: TipTap(ProseMirror), **HTML 저장**(`editor.getHTML()`). 커스텀 노드 = CTA 버튼(`cta-block`)·임베드(`embed`). 저장 시 백엔드 살균(10.1).
- **발췌(dek)**: textarea + 글자수 카운터(maxlength 200).
- **리뷰 입력 폼(`data-review-only`, 리뷰 토글 시 노출)** — `review_detail` 입력:
  | 항목 | UI | 데이터 | 검증 |
  |---|---|---|---|
  | **리뷰 대상명** | text(미입력 시 제목 폴백 안내) | `subject_name` | JSON-LD `itemReviewed.name`(별점 리치결과 필수) |
  | 총점 | number(0~5, 0.5 단위) + 별 미리보기 | `overall_score` | 0~5(0.5 단위) |
  | 항목별 점수 | 반복 행(항목명 + 막대 미리보기 + 점수) + "항목 추가" | `score_bars[]` | label 필수, score 0~5(0.5 단위) |
  | 좋았던 점 | 반복 행(텍스트) + 추가 | `pros[]` | — |
  | 아쉬운 점 | 반복 행(텍스트) + 추가 | `cons[]` | — |
  | 퀵스펙 | 반복 행(키-값) + 추가 | `quick_specs[]` | — |
  | 스펙표 | 반복 행(키-값) + 추가 — **저장 시 단일 그룹 `[{group:"", rows:[...]}]`로 래핑(X-26)**, 그룹 편집 UI는 추후 | `spec_table[]` | 스키마는 그룹 2단 유지(data-model 6.4) |
  | (제안) 총평 제목·요약 | text/textarea | `verdict_*`(미결 D-1) | — |

#### 5.4.3 우측 — 설정 패널(접이식 `panel`)

- **발행 설정**: 상태(발행/임시 `seg`) · **예약 발행 일시(`datetime-local`, KST)** · 카테고리 셀렉트(필수) · **태그 입력**(Enter 추가, pill, 즉석 생성).
- **커버 이미지**: 미리보기 + 변경(업로드) + **alt 텍스트**(미지정 시 제목 폴백).
- **SEO 설정**(접이식):
  | 필드 | UI | 데이터 | 검증 |
  |---|---|---|---|
  | 메타 제목 | text + 카운터 | `meta_title` | ~60자(권장), 미입력 시 `title` 폴백 |
  | 메타 설명 | textarea + 카운터 | `meta_description` | ~150~160자, 미입력 시 `dek` 폴백 |
  | OG 이미지 | 업로드/선택 | `og_image` | 미입력 시 `cover_image` 폴백, 1200×630 |
  | Canonical URL | text(mono) | `canonical_url` | 보통 비움 |
  | 검색엔진 색인 | 스위치 | `robots_index` | DRAFT 자동 noindex |
  | **검색결과 미리보기(`serp`)** | URL·제목·설명 스니펫 | 위 값 파생 | 실시간 갱신 |

#### 5.4.4 폼 필드 표(핵심)

| 필드 | 타입 | 검증 | 필수 |
|---|---|---|---|
| 제목(`title`) | text | 비어있지 않음 | ✅ |
| 레이아웃(`layout`) | toggle | STANDARD/SINGLE | ✅(기본 STANDARD) |
| **slug** | text(자동생성+편집) | **중복 검사**, 한글 허용, 변경 시 301 | ✅(자동) |
| 본문(`body`) | TipTap HTML | 살균 후 저장 | — |
| dek | textarea(≤200) | — | — |
| 카테고리 | select | 1개 | ✅ |
| 태그 | tag input | 즉석 생성 | — |
| 커버 + alt | upload + text | 이미지 검증(10.2) | —(폴백 A) |
| 예약 발행 | datetime-local(KST) | 미래=예약 | — |
| 리뷰 점수/장단점/스펙 | 전용 폼 | overall_score 0~5 | 리뷰 시 권장 |

#### 5.4.5 모달

- **발행 확인**: 예약 일시 안내 + 즉시/예약 분기.
- **링크 삽입**: 표시 텍스트 + URL(필수) + 새 탭 + **nofollow(기본 ON, 광고·제휴 권장)**.
- **이미지 업로드**: 드롭존(**입력 허용: JPG·PNG·WebP·GIF**, 최대 10MB — security §7/api 5.2 정합) + **alt(필수 권장)** → 업로드 → 본문 삽입. **저장 포맷은 자동 고정(X-25)** — WebP 동기 변환, 애니메이션 GIF는 원본 유지. 레퍼런스 모달의 per-image override(자동/WebP/AVIF/원본)와 "사이트 설정 › 미디어" 참조 문구는 **MVP 제외로 폐기**(도입 시 upload API `format` 파라미터 + site_setting 미디어 키 신설).

- **상태**: 로딩(편집 진입 시 글 fetch) · 자동저장(주기 `PUT /posts/{id}` 디바운스, status 유지 — Q-API-7/S-4 확정) · slug 중복(인라인 경고) · 검증 실패(필드별 메시지) · 발행 성공(토스트 + 캐시 무효화) · 권한.
- **권한**: EDITOR↑.
- **연동 API**: `GET /api/admin/posts/{id}`(편집 로드, X-14) · `POST /api/admin/posts`(생성) · `PUT /api/admin/posts/{id}`(수정·자동저장) · `POST /api/admin/upload`(이미지, WebP 변환) · slug 중복검사 `GET /api/admin/posts/slug-check?slug=`(api-spec §7.3 확정, S-2) · 미리보기 = `POST /api/admin/posts/{id}/preview-token` → `{SITE_URL}/preview/{token}` 새 탭(X-16). 발행 성공 시 **revalidate webhook + Cloudflare purge**(9.2).
- **제휴 고지(X-31)**: 제휴(쿠팡 파트너스 등) 링크 포함 글은 고지 문구를 **본문에 수동 삽입**(콜아웃 커스텀 노드 활용, 문구는 `doc/legal/affiliate-disclosure-full.md`) — 자동 삽입 기능 미도입(운영 규칙).
- **주요 인터랙션**: 자동저장(유실 방지) · slug 자동생성(제목 기반, 편집 가능, 중복 시 `-2`) · 리뷰 토글 · 미리보기(프리뷰 토큰) · 예약 발행 · 반복 행 추가/삭제 · 이미지 드래그&드롭.

### 5.5 홈 빌더 — `/admin/home-builder` ⭐

- **목적**: 코드 수정 없이 홈 **본문 영역을 블록 단위로 조립**(드래그&드롭) + 실시간 미리보기.
- **구성(레퍼런스 `home-builder.html`)**: 상단바(페이지 제목+**dirty dot** · "실제 홈 보기" · **되돌리기** · **변경사항 적용**) → **2단**(좌: 블록 스택, 우: 실시간 미리보기).
  - **좌측 블록 스택(`block-list`)**: 각 블록 = 드래그 핸들 + 타입 라벨 + **표시/숨김 스위치(`enabled`)** + 옵션 펼침 + 삭제. 하단 "블록 추가"(모달, 타입 그리드).
  - **우측 미리보기(`preview-pane`)**: **데스크톱/모바일 토글** + 캔버스(헤더·사이드바·푸터는 고정, **본문 블록만** 반영). 편집 즉시 동기화.
- **블록 7종 + 옵션 패널 필드**(data-model 6.6, base_concept 12.7):
  | 블록 | opts 필드(폼) |
  |---|---|
  | `hero` | title · source(auto/manual) · postId(manual) |
  | `feed` | title · sort(latest/popular/title) · category · **postType(all/article/review, X-32)** · count · inAd(스위치) |
  | `grid` | title · sort · category · **postType** · count · cols(2/3/4) |
  | `category` | title · category · count · cols |
  | `ranking` | title · count(1~12) |
  | `ad` | format(leaderboard/inarticle/infeed/box) · **image(업로드)** · href · advertiser · alt · newtab · nofollow(기본 ON) · start·end(YYYY-MM-DD KST) |
  | `newsletter` | title · desc (기본 비활성/14장) |
- **상태**: **dirty**(미저장 점) · 되돌리기(마지막 저장 복원) · 적용 성공(토스트 + 전체 캐시 무효화) · 빈(블록 0개) · 권한.
- **권한**: **SUPER_ADMIN**.
- **연동 API**: `GET /api/admin/home-layout`(불러오기) · `PUT /api/admin/home-layout`(저장, "적용" 시) → **on-demand revalidate + purge**(9.2·9.4). 프로토타입 localStorage는 실제 구현에서 API로 대체(12.7).
- **주요 인터랙션**: 드래그 순서 변경 · 스위치 토글 · 옵션 편집(즉시 미리보기) · 블록 추가/삭제 · 데스크톱/모바일 전환 · 되돌리기/적용. `ad` 게재 기간 ↔ ISR 경계 주의(12.7).

### 5.6 테마 스튜디오 — `/admin/theme` ⭐

- **목적**: 코드 수정 없이 **공개 사이트 전체 색/모양/글꼴** 조절 + 실시간 미리보기. 적용 시 **사이트 전체 캐시 무효화**.
- **구성(레퍼런스 `theme.html`)**: 상단바(제목+dirty dot · "실제 사이트 보기" · 되돌리기 · 변경사항 적용) → **2단**(좌: 컨트롤, 우: 실시간 미리보기).
  - **좌측 컨트롤(`theme-left`)**: **프리셋 6종 그리드** · 강조색(추천 팔레트 + 컬러피커) · 배경톤(웜/중립/쿨) + 모서리(0/8/14/20) + 본문 글꼴(pretendard/system/serif) · **카테고리 색**(행마다 oklch — **'리뷰'는 type이라 색 패널에서 제외, 리뷰 타입 칩은 accent 고정**, X-32).
  - **우측 미리보기(`preview-pane`)**: 화면 토글(**홈/기사 상세/카드**) + **라이트/다크 미리보기 토글**(`pv-mode`). 즉시 반영.
- **설정 필드 표**(`theme_config`, data-model 6.7):
  | 필드 | UI | 값 |
  |---|---|---|
  | preset | 그리드 선택 | 6종(classic-amber/midnight-blue/forest/rose-magazine/monochrome/sunset-coral) |
  | accent | 스와치 + 컬러피커 | oklch |
  | tone | 세그먼트 | warm/neutral/cool |
  | radius | 세그먼트 | 0/8/14/20 px |
  | font | select | pretendard/system/serif |
  | mode | 토글(미리보기) | light/dark |
  | catColors | 카테고리별 행 | oklch — '리뷰'는 type이라 패널 제외(타입 칩=accent 고정, X-32) |
- **상태**: dirty · 되돌리기 · 적용 성공(토스트 + **전 페이지 revalidate**) · 권한.
- **권한**: **SUPER_ADMIN**.
- **연동 API**: `GET /api/admin/theme` · `PUT /api/admin/theme`("적용" 시) → 토큰 파생(`buildTokens`) 후 저장 → **사이트 전체 캐시 무효화**(9.2·9.4). `catColors`는 `category.color`와 동일 소스(미결 D-4 — category 단일 소스).
- **주요 인터랙션**: 프리셋 클릭(전체 적용) · 세부 조정 · 카테고리 색 편집 · 화면/모드 미리보기 토글 · 되돌리기/적용. 카테고리 추가 시 색 행 자동 증가.

### 5.7 카테고리 관리 — `/admin/categories`

- **목적**: 사이트 구조 뼈대 관리(추가/수정/**드래그 순서**/**oklch 색상**).
- **구성(레퍼런스 `categories.html`)**: 테이블(**드래그 핸들** · 색상칩(`colorchip`) · 이름 · slug · 글 수 · 행 메뉴) + 추가/편집 모달 + 삭제 확인.
- **폼 필드 표**:
  | 필드 | 타입 | 검증 | 필수 |
  |---|---|---|---|
  | 이름 | text | — | ✅ |
  | slug | text(자동생성+편집) | UNIQUE | ✅ |
  | 색상 | 스와치 + 컬러피커(oklch) | oklch 문자열 | ✅ |
  | 정렬 순서 | number | — | —(드래그로도) |
  | **설명(description)** | textarea(≤300) | 카테고리 히어로·메타 설명(X-22) | — |
  | **서브탭 태그(subTags)** | 태그 선택 입력(순서 보존) | 존재 태그 slug만(미존재 제거, X-23/data-model 6.8) | — |
- **상태**: 로딩/빈/저장 성공(토스트) · **삭제 제약**: 연결된 글 있으면 삭제 불가(RESTRICT, "다른 카테고리로 이동 후 삭제", data-model 부록 D).
- **권한**: **SUPER_ADMIN**.
- **연동 API**: `GET/POST/PUT/DELETE /api/admin/categories`(순서·색상). 색상은 테마 스튜디오 `catColors`와 동기화(미결 D-4).
- **주요 인터랙션**: 드래그로 `sort_order` 변경 · 색 선택 · 추가/편집/삭제(확인 모달).

### 5.8 태그 관리 — `/admin/tags`

- **목적**: 태그 목록·검색·**병합**·정리.
- **구성(레퍼런스 `tags.html`)**: 툴바(검색 + **선택 병합(N)** 버튼) → 테이블(체크박스 · 태그명 · slug · 글 수 · 행 메뉴) + 병합 모달 + 추가/편집/삭제 모달.
- **폼 필드 표**:
  | 필드 | 타입 | 검증 | 필수 |
  |---|---|---|---|
  | 태그명 | text | UNIQUE(name) | ✅ |
  | slug | text | UNIQUE | —(자동) |
  | (병합) 병합 대상 | select | 남길 태그 선택 | ✅ |
- **상태**: 로딩/빈/저장 · **병합 경고**("합쳐지는 태그 삭제, 되돌릴 수 없음") · 삭제("글에서 태그만 제거, 글은 보존" — CASCADE).
- **권한**: **SUPER_ADMIN**.
- **연동 API**: `GET/POST/PUT/DELETE /api/admin/tags`(병합 포함). 병합은 글 재연결 + 원본 삭제(data-model 4.5, 미결 D-2 이력).
- **주요 인터랙션**: 검색 · 체크 선택 → 병합(대상 선택·경고 확인) · 편집/삭제.

### 5.9 관리자 계정 — `/admin/accounts`

- **목적**: 계정·권한·OTP + **작성자 프로필**(표시명·소개·아바타) 관리.
- **구성(레퍼런스 `accounts.html`)**: 테이블(아바타 · 아이디 · 표시명 · **역할 배지** · **OTP 상태(등록됨/미등록)** · 최근 로그인 · 행 메뉴) + 추가/편집 모달(섹션: 계정 / 작성자 프로필 / OTP) + 삭제 확인.
- **폼 필드 표**:
  | 필드 | 타입 | 검증 | 필수 |
  |---|---|---|---|
  | 아이디 | text(mono) | UNIQUE | ✅ |
  | 역할 | select | EDITOR / SUPER_ADMIN | ✅ |
  | 비밀번호 | password | 8자↑ 권장(BCrypt 저장) | ✅(생성 시) |
  | 표시명(display_name) | text | 글에 노출 | ✅ |
  | 소개(bio) | textarea | — | — |
  | 아바타 | upload | 이미지 | — |
  | OTP 상태 | 표시 + **재설정** 버튼 | 최초 로그인 시 등록 | — |
  | **활성 상태** | 스위치(활성/비활성) | `is_active` | 비활성=로그인 거부, 글·작성자명 보존(X-1) |
- **상태**: 로딩/빈/저장 · OTP 재설정(토스트) · **비활성화(X-1 확정)**: 작성 글 있는 계정은 하드삭제 차단(RESTRICT) → `is_active=false` 토글로 로그인만 차단, 작성 글·작성자명은 보존. 작성 글 없는 계정만 실제 삭제(확인 모달).
- **권한**: **SUPER_ADMIN**.
- **연동 API**: `GET/POST/PUT/DELETE /api/admin/users` · OTP 재설정 = `POST /api/admin/users/{id}/otp-reset`(X-20, 인증 앱 분실 대응 — 다음 로그인 시 강제 재등록). 본인 프로필·비밀번호는 `GET/PUT /api/admin/me`·`PUT /api/admin/me/password`(X-20, EDITOR 포함 — 사이드바 "프로필 설정" 메뉴 연동). `password_hash`·`otp_secret`은 응답 비노출(data-model 4.2).
- **레퍼런스 카피 주의(검수 C항)**: accounts.html 삭제 모달의 "작성자 표기만 '삭제된 사용자'로 바뀝니다" 문구는 **X-1 확정(작성 글 있는 계정 삭제 불가·비활성화·작성자명 보존)과 충돌** — 구현 시 폐기하고 비활성화 안내로 교체.
- **주요 인터랙션**: 계정 추가·편집 · 역할 변경 · OTP 재설정 · 아바타 업로드 · 삭제 확인.

### 5.10 사이트 설정 — `/admin/settings`

- **목적**: 소유확인·애널리틱스·커스텀 스크립트·광고/ads.txt를 코드 수정 없이 주입(`site_setting`).
- **구성(레퍼런스 `settings.html`)**: **탭 4종**(소유 확인 · 애널리틱스 · 커스텀 스크립트 · 광고).
- **탭별 필드 표**:
  | 탭 | 필드 | UI | 데이터 키 |
  |---|---|---|---|
  | 소유 확인 | 검증 메타 항목(반복: 제공자 select + 메타 태그 input) | 반복 행 + 추가 | `site_verification` — **배열형 `[{provider, metaTag}]`(X-24)**, metaTag는 단일 `<meta>`만 허용 검증 |
  | 애널리틱스 | GA4 측정 ID · Clarity 프로젝트 ID · 관리자 트래픽 제외(스위치) | input/스위치 | `analytics` — `{ga4, clarity, excludeAdmin}`(X-24) |
  | 커스텀 스크립트 | `<head>` 스크립트 · `<body>` 종료 직전 스크립트 | code textarea | `head_scripts`·`body_scripts` |
  | 광고 | AdSense 코드 · **ads.txt 내용** | code textarea | **`adsense_code`(전용 키, X-24)**·`ads_txt` |
- **상태**: 로딩/저장 성공(토스트) · **스크립트 주의 경고**("모든 공개 페이지에서 실행, 신뢰 코드만"). ads.txt는 `/ads.txt`로 자동 서빙.
- **권한**: **SUPER_ADMIN**.
- **연동 API**: `GET/PUT /api/admin/settings`(허용 키 화이트리스트, data-model 4.8). 메타/스크립트는 공개 `<head>`/`<body>` 주입(11장).
- **주요 인터랙션**: 탭 전환 · 항목 추가/삭제 · 저장. 소유확인 메타는 입력 순서대로 `<head>` 삽입.

---

## 6. 공통 상태·검증 패턴

### 6.1 폼 검증 메시지

- 필수 누락: 필드 하단 인라인 에러 + 라벨 `*` 표시(`req`). 제출 차단.
- 형식 오류(URL·숫자 범위·글자수 초과): 인라인 메시지 + 카운터 색 경고.
- 중복(slug·아이디·태그명): 비동기 검사 후 인라인 경고("이미 사용 중 — 대안 제안").
- 서버 검증 실패: 필드 매핑 가능하면 해당 필드, 아니면 폼 상단 `alert err`.

### 6.2 토스트 (`data-toast`)

- 성공(저장/발행/병합/적용)·정보·경고·에러(`data-toast-type="err"`). 자동 사라짐 + 수동 닫기.

### 6.3 빈/로딩/에러 스켈레톤

| 패턴 | 공개 | 관리자 |
|---|---|---|
| 로딩 | 카드/리스트 **스켈레톤**(이미지·제목·메타 자리, 광고 슬롯 높이 예약) | 테이블 행·카드 스켈레톤 |
| 빈 | 일러스트/문구 + CTA("글이 없습니다") | 필터 0건 안내 + 초기화 |
| 에러 | 에러 바운더리 + **ISR 폴백**(읽기 가용성, 10.6) | "불러오기 실패 + 재시도" |
| 404 | 전용 404 페이지(추천 글·검색 링크) | 라우트 가드/리다이렉트 |

### 6.4 권한 부족 처리

- 미인증으로 `/admin/*` 접근 → **middleware가 `/admin/login`으로 리다이렉트**(쿠키 부재/서명 검증, 정밀 검증은 백엔드, 4장).
- EDITOR가 SUPER_ADMIN 전용 라우트 접근 → 사이드바에서 해당 메뉴 **미노출** + 직접 접근 시 **403/대시보드 리다이렉트**(서버 측 role 검사).
- 세션 만료(refresh 실패) → 로그인으로 유도 + 토스트.

---

## 7. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 |
|---|---|---|---|
| S-1 | 검색 결과 페이지 색인 | (a) noindex / (b) index | **(a)** — thin/중복 우려, sitemap 미포함 |
| S-2 | slug 중복검사 엔드포인트 | (a) 전용 `GET /api/admin/posts/slug-check` / (b) 저장 시 검증만 | **(a)** — 입력 중 실시간 피드백 |
| S-3 | 대시보드 총 조회수·집계 소스 | (a) 전용 집계 API / (b) 목록 합산 | **(a)** — 별도 통계 엔드포인트(api-spec 정의 필요) |
| S-4 | 에디터 자동저장 트랜스포트 | (a) PUT 디바운스 / (b) 별도 draft 엔드포인트 | (a) MVP, 동시편집 없으면 충분 |
| S-5 | 모바일에서 좌측 광고 레일(`ad-rail`) | (a) 완전 제거 / (b) 본문 사이 인라인 | **(a)** — 레퍼런스대로 PC 전용 |
| S-6 | 관리자 라우트 prefix | (a) `/admin`(대시보드 루트) + `/admin/login` / (b) `/admin/dashboard` | (a) — base_concept 6장 정합 |
| S-7 | 프리뷰(미리보기) 라우트 | 토큰 기반 `/preview?token=` 또는 `/posts/[slug]?preview=` | 토큰 기반(7.1.6), security-spec 확정 |

> ✅ **2026-06-12 일괄 확정**: S-1~S-7 전부 권장안대로 확정(S-1=seo D-3, S-4=api Q-API-7, S-7=토큰 프리뷰와 정합). 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.

---

## 부록 A. 화면 ↔ 데이터 ↔ API 매핑 요약

| 화면 | 주요 컴포넌트 | 데이터(data-model) | API(base_concept 6장) |
|---|---|---|---|
| 홈 | 블록 7종·랭킹·태그 | post·home_layout·theme_config | `/api/home-layout`·`/api/posts`·`/api/posts/ranking`·`/api/categories`·`/api/tags`·`/api/theme` |
| 카테고리 | gcard 그리드·서브탭 | post·category | `/api/posts?category=`·`/api/categories` |
| 리뷰 허브 | gcard 그리드·카테고리 탭·평점 정렬 | post·review_detail | `/api/posts?type=REVIEW&sort=` |
| 기사 상세 | prose·관련기사·조회수 | post | `/api/posts/{slug}`·`/api/posts/{slug}/view` |
| 리뷰 상세 | score-ring·quick-specs·score-bars·pros/cons·spec-table | post·review_detail | `/api/posts/{slug}`·`/api/posts/{slug}/view` |
| 검색 | results·정렬 | post·tag | `/api/search?q=&tag=` |
| 로그인 | 3-step OTP | admin_user·refresh_token | `/api/admin/auth/{login,otp,otp/setup,refresh}` |
| 대시보드 | stat·최근·임시 | post | `/api/admin/posts`·`/api/admin/dashboard/stats` |
| 글 목록 | 테이블·필터 | post | `/api/admin/posts` |
| 에디터 | TipTap·SEO·리뷰폼·커버 | post·review_detail·post_redirect | `/api/admin/posts`(GET 단건 포함)·`/api/admin/upload`·`/api/admin/posts/{id}/preview-token` |
| 홈 빌더 | 블록 스택·미리보기 | site_setting(home_layout) | `/api/admin/home-layout` |
| 테마 스튜디오 | 프리셋·토큰·미리보기 | site_setting(theme_config)·category | `/api/admin/theme` |
| 카테고리 | 드래그·색칩 | category | `/api/admin/categories` |
| 태그 | 병합·테이블 | tag·post_tag | `/api/admin/tags` |
| 계정 | 권한·OTP·프로필 | admin_user | `/api/admin/users` |
| 사이트 설정 | 탭 4종 | site_setting | `/api/admin/settings` |

> 본 문서 발 신설 API는 **api-spec §7.3에 반영 완료**: slug 중복검사(S-2), 대시보드 통계 집계(S-3), 카테고리 순서 재정렬. 프리뷰 토큰 라우트(S-7)는 토큰 기반 `/preview`(seo-rendering 부록 A·security S-7).
> **검수 보완(X-14~X-31)**: 관리자 글 GET(목록·단건)·프리뷰 토큰 발급/조회·redirect 조회·공개 태그·평점 정렬·me/otp-reset이 api-spec v0.2~v0.3에 정의됨. 본 문서의 모든 연동 API 표기는 해당 버전 기준.
