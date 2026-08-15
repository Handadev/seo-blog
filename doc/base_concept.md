# 와우인포(WowInfo) 블로그 — 기본 구성 기획

> 자동차·IT 뉴스 + 리뷰 매거진형 블로그
> 스택: **Next.js (App Router, TS)** + **Spring Boot WebFlux (R2DBC)**

---

## 0. 확정된 방향

| 결정 사항 | 선택 | 영향 / 참조 |
|---|---|---|
| 콘텐츠 관리 | **자체 관리자 페이지**(동일 앱 `/admin`) | Spring Security Reactive + JWT (3장) |
| 관리자 인증 | **아이디/비번 + OTP(TOTP)**, 다수 계정 + 권한(SUPER_ADMIN/EDITOR) | 모든 계정 OTP 필수 (4장) |
| 다국어 | **한국어만** | `next-intl` 불필요, DB 단일 컬럼 |
| 프론트 스타일(공개) | **기존 `style.css` 그대로 이식** | Tailwind 미도입 |
| 관리자 UI | **shadcn/ui** (Radix + **Tailwind는 관리자 영역에만**) | 공개=style.css / 관리자=Tailwind 공존 |
| 홈 구성 | **홈 빌더**(블록 드래그&드롭 + 실시간 미리보기) | 블록 7종, 순서·표시 토글 (12.7) |
| 사이트 테마 | **테마 스튜디오**(프리셋 6종 + 커스텀) | accent/배경톤/모서리/글꼴/카테고리색, oklch (12.8) |
| 에디터 | **TipTap** (본문 **HTML 저장**) | 커스텀 노드로 버튼·임베드 (7.1) |
| 이미지 | **로컬 디스크 저장 + nginx 서빙**, 업로드 시 **WebP 변환** | S3 미사용 (10.2, 11장) |
| 캐시 | **Cloudflare + Next.js ISR** | **Redis 미사용** (9장) |
| 조회수 | **앱 메모리 버퍼 + 배치 플러시**, ISR 제외 동적 fetch | hot row 회피 (7.4·7.5) |
| 검색 | **DB `ILIKE` + 태그**(최소) | 외부 검색엔진 미도입 |
| slug | **한글 slug 기본** | 자동생성 + 편집 (10.5) |
| 배포 | **자체 리눅스 서버**: Cloudflare→nginx→Next.js/WebFlux | (11장) |
| 모니터링 | **UptimeRobot + 이메일** | (10.6) |
| 통계/애널리틱스 | **GA4 + Search Console (+선택 Clarity)**, `site_setting` 동적 주입 | 자체 조회수는 표시용 유지 (11장) |
| 미도입 | **좋아요·댓글·뉴스레터**, AdSense·Taboola는 추후 연동 | **직접 판매 배너는 포함**(홈 빌더 `ad` 블록, 12.7) / (4장·14장 TODO) |

---

## 1. 레퍼런스 분석 요약 (무엇을 만드는가)

**와우인포(WowInfo)** — 자동차·IT 뉴스 + 리뷰 블로그(매거진형). `doc/reference/`의 정적 프로토타입에서 요구사항이 명확하게 드러남.
- **공개 사이트**: `index`/`category`/`article`/`review`/`search`/`Mobile Views` + `assets/style.css`(714줄) + `assets/app.js`
- **관리자 프로토타입**(`reference/admin/`): `login`/`dashboard`/`posts`/`editor`/`categories`/`tags`/`accounts`/`settings` + **`home-builder`(홈 빌더)** + **`theme`(테마 스튜디오)** + `assets/admin.js`·`home-builder.js`·`theme.js` → 관리자 화면(12장)·홈 빌더(12.7)·테마 스튜디오(12.8)의 기준

| 구분 | 레퍼런스에서 확인된 요소 |
|---|---|
| 페이지 유형 | 홈(좌측 광고 레일 + 가운데 피드 + 우측 사이드바 3컬럼), 카테고리 목록(그리드+탭 필터), 기사 상세, 리뷰 상세, 검색 결과 |
| 콘텐츠 종류 | ① 일반 기사(뉴스) ② **리뷰**(별점·점수링·항목별 score bar·장단점·퀵스펙·스펙표) |
| 분류 체계 | **주제 카테고리**(자동차/IT·테크/뉴스 — 글당 1개) + **리뷰는 type**(전용 허브 `/reviews`, X-32) + 서브탭(카테고리별 큐레이션 태그, X-23) + 태그 |
| 공통 기능 | 다크/라이트 테마(localStorage), 모바일 메뉴, 검색, 인기 태그, "많이 본" 랭킹, 관련 기사, 공유 버튼, breadcrumb<br>(뉴스레터 구독은 범위 제외 → TODO) |
| 메타데이터 | 작성일시, 읽는 시간, 평점, 조회수 기반 랭킹 |
| 수익화 | Google AdSense 슬롯(리더보드/인피드/박스/하프페이지/**좌측 스카이스크래퍼 160×600(PC 전용)**/모바일 앵커), Taboola 추천 위젯, **직접 판매 배너**(홈 빌더 `ad` 블록, 12.7) |
| 디자인 | Pretendard 폰트, CSS 변수 기반 테마, 카테고리별 색상칩, 반응형(모바일 우선) |

> 핵심: 단순 블로그가 아니라 **SEO·광고가 핵심인 매거진**. 이게 스택 선택과 렌더링 전략에 영향을 줌.

---

## 2. 전체 아키텍처

```
[브라우저]
   │  SSR/SSG (SEO·AdSense 크롤링·OG)
[Next.js (App Router, TS)]  ← BFF 역할, 메타/사이트맵/RSS 생성
   │  REST over HTTP
[Spring Boot WebFlux + R2DBC]  ← 콘텐츠 API, 인증, 관리
   │
[PostgreSQL]   [로컬 디스크(이미지, nginx 정적 서빙)]
   (캐시는 ISR·Cloudflare가 담당 / 조회수는 앱 메모리 버퍼 → Redis 미사용)
```

핵심 판단: 블로그는 **SEO가 생명**이므로 Next.js는 SSG/ISR 중심으로 쓰고, WebFlux 백엔드는 콘텐츠·조회수·검색을 reactive하게 서빙.

---

## 3. 프론트엔드 (Next.js)

- **App Router + TypeScript**, 렌더링은 기사/목록 = **ISR**, 관리·검색 = 동적
- 라우팅: `/`, `/category/[slug]`, `/reviews`(**리뷰 허브** — type=REVIEW 목록, X-32), `/posts/[slug]`(기사·리뷰 **통합**), `/tag/[slug]`, `/search`
  - 기사·리뷰 모두 `post`(type=ARTICLE|REVIEW)라 **URL은 `/posts/[slug]` 하나로 통합**, 페이지는 `type`으로 렌더 분기(기사/리뷰 레이아웃). slug 네임스페이스 단일.
  - 관리자: 동일 앱 내 `/admin/*` (별도 프로젝트 아님, 라우트 그룹으로 분리)
- **테마 토글만 유지**(next-themes 또는 app.js 로직 이식), i18n 코드 제거
- **style.css 그대로** `app/globals.css`에 이식, Pretendard 폰트 유지, SVG 아이콘 인라인 유지
- **SEO 필수**: `generateMetadata`, OG/트위터 카드, **JSON-LD**(Article/Review schema → 리뷰 별점 검색결과 노출), `sitemap.xml`, `robots.txt`, **RSS 피드**
  - `robots.txt`에서 **`Disallow: /admin`** (관리자 영역 크롤링 차단), sitemap에도 `/admin` 미포함
- 광고: AdSense `<Script strategy="afterInteractive">`, 슬롯 컴포넌트화 + Taboola 위젯 + **직접 판매 배너**(홈 빌더 `ad` 블록을 서버 렌더, 12.7)
- 데이터 패칭: 서버 컴포넌트에서 WebFlux API 호출(fetch + revalidate 태그)
- **공개 사이트는 로그인 자체가 없는 순수 읽기 블로그** — 회원/로그인 개념 없음
- **관리자는 별도 프로젝트가 아니라 동일 Next.js 앱 내 `/admin` 라우트 그룹**으로 구성
  - `/admin` 접근 시에만 **관리자 로그인 화면** 노출 → 로그인 성공 시 관리 기능 진입
  - 로그인 = 아이디/비밀번호 + **OTP(2단계 인증, TOTP)** → JWT 발급
  - 로그인 후 글 목록/에디터(제목·본문·카테고리·태그·리뷰 점수 입력)
  - `app/(admin)/admin/*` 라우트 그룹으로 공개 레이아웃과 분리, middleware로 인증 가드
  - `noindex` 메타 + `robots.txt` Disallow 이중 차단

---

## 4. 백엔드 (Spring Boot WebFlux)

- **WebFlux + R2DBC(PostgreSQL)** — 풀 reactive 스택
  - ⚠️ JPA는 블로킹이라 WebFlux와 부적합 → **R2DBC / Spring Data R2DBC** 사용
- 레이어: `controller(router/handler)` → `service` → `repository`, DTO ↔ Entity 매핑
- **인증**: Spring Security Reactive + JWT. **공개 읽기 API는 전부 무인증**(순수 읽기 블로그), `/api/admin/**`만 인증
  - 관리자 로그인 = 아이디/비밀번호 1차 → **OTP(TOTP) 2차** → JWT 발급
  - TOTP: RFC 6238 표준(Google Authenticator/Authy 호환), 초기 등록 시 `otp_secret` 생성 + QR 노출(+ QR 스캔 불가 시 **secret key 문자열 직접 입력** 대안 제공). 미등록 계정은 1차 성공 후 **강제 setup 분기**(등록 완료 전 JWT 미발급).
  - **`otp_secret`은 at-rest AES-GCM 암호화 저장**(확정 X-10, 키는 시크릿 관리 `OTP_ENC_KEY`). TOTP는 원본이 필요해 해시 불가, 응답·로그 노출 금지.
  - **1차→2차 대기 토큰은 `otp_pending` httpOnly 쿠키**로 전달(확정, ~5분). `/otp`·`/otp/setup`은 이 쿠키를 자동 전송(요청 body에 토큰 미포함).
  - 라이브러리 후보: `dev.samstevens.totp` 또는 직접 구현(HMAC-SHA1 기반)
  - 토큰: **Access + Refresh 모두 httpOnly 쿠키 저장**(JS 접근 차단 → XSS 탈취 방지). 비밀번호는 BCrypt 해시 저장.
    - 쿠키 속성: `HttpOnly` + `Secure` + `SameSite=Strict`(공개·API 동일 도메인이라 가능 → CSRF 1차 방어).
    - **Refresh 쿠키 Path 스코핑**: `Path=/api/admin/auth/refresh`로 재발급 요청에만 전송.
    - 수명: Access 짧게(15~30분) / Refresh 길게(7~14일). **Refresh 회전(rotation)** + 재발급 시 기존 무효화.
    - **서버 측 무효화**: 로그아웃·탈취 시 refresh를 DB/블랙리스트로 폐기(로그아웃 = 쿠키 삭제 + 서버 폐기).
    - **CSRF 대비**: SameSite=Strict로 대부분 차단 + 상태 변경 요청에 **CSRF 토큰(double-submit)** 병행.
    - **JWT 서명: RS256/EdDSA(비대칭) 채택**(확정 S-3). Next.js `/admin` middleware는 **공개키로 서명·만료만** 확인(`jose`, 존재 확인 수준 보조 가드), 정밀 검증(역할 인가·계정 활성·토큰 유효)은 **백엔드가 권위**. Edge엔 공개키만 노출(개인키는 백엔드 시크릿).
  - **다수 관리자 계정 + 권한(role) 구분** — 예: `SUPER_ADMIN`(전체+계정·설정 관리) / `EDITOR`(글 작성·발행). 모든 계정 **OTP 필수**.
  - 권한별 접근 통제: 글 CRUD는 EDITOR 이상, 계정/사이트 설정은 SUPER_ADMIN 전용.
  - **EDITOR는 전체 글 편집·발행 허용**(소규모 협업 전제, 확정 X-13. 추적은 향후 `audit_log`). 계정·카테고리·태그·설정·홈빌더·테마는 SUPER_ADMIN 전용.
  - **계정 삭제 정책(확정 X-1)**: 작성 글 있는 계정은 하드삭제 금지(FK RESTRICT) → `admin_user.is_active=false` **비활성화**로 처리(비활성=로그인 거부, 작성 글·작성자명 보존). 로그인 보안(rate limit·계정 잠금)은 10.4 참조.
- **조회수 — 앱 메모리 버퍼 + 배치 플러시 (Redis 미사용)**: 아래 7.4 참조. 랭킹은 Postgres `ORDER BY view_count`.
- **Redis 미도입** — 캐시는 ISR·Cloudflare가 앞단에서 담당(중복), 조회수는 메모리 버퍼로 처리. 추후 트래픽 폭증·기간별 랭킹 필요 시 재도입(구조상 교체 용이).
- **좋아요: 미도입** — 로그인 없는 공개 블로그라 익명 좋아요는 중복·어뷰징에 취약. 사용자 반응은 **공유(SNS) 버튼으로 갈음**(레퍼런스와 동일). 추후 회원 도입 시 재검토.
- 검색: **최소 범위 — DB `ILIKE`(제목·본문) + 태그 기반 필터**로 시작. 외부 검색엔진(ES/Meilisearch) 도입 안 함.
- 마이그레이션: **Flyway**(R2DBC라 마이그레이션은 별도 JDBC로 실행)
- 문서화: springdoc-openapi

---

## 5. 데이터 모델 (한국어 단일)

```
category(id, slug, name, color, sort_order,
         description,            -- 카테고리 히어로 설명문(X-22)
         sub_tags jsonb)         -- 서브탭 큐레이션 태그 slug 배열(X-23)

post(id, slug, type[ARTICLE|REVIEW], category_id, status[DRAFT|PUBLISHED],
     layout[STANDARD|SINGLE],                            -- 일반 / 싱글페이지 레이아웃
     title, dek, body(HTML), cover_image, cover_image_alt, author_id(→admin_user),
     read_minutes, view_count, published_at, created_at, updated_at,
     -- SEO 필드 --
     meta_title, meta_description, og_image, canonical_url, robots_index)

review_detail(post_id PK/FK, overall_score, score_bars jsonb, pros jsonb,
              cons jsonb, quick_specs jsonb, spec_table jsonb)   ← 리뷰 전용 1:1

tag(id, slug, name)   /   post_tag(post_id, tag_id)

admin_user(id, username, password_hash, role[SUPER_ADMIN|EDITOR|...],
           display_name, bio, avatar,                    -- 글에 표시되는 작성자 프로필
           otp_secret(AES-GCM 암호화), otp_enabled,       -- X-10
           is_active,                                     -- 비활성=로그인 거부, 하드삭제 대신 비활성화(X-1)
           failed_attempts, locked_until, last_failed_at, -- 계정 잠금(X-9, IP throttle은 앱 메모리)
           created_at, last_login_at)
           ← 자체 인증 + TOTP 2FA, 다수 계정 + 권한 구분. 로그인 계정 = 작성자(별도 author 테이블 없음)

site_setting(key, value(jsonb/text), updated_at, updated_by)   ← 사이트 설정(소유확인 메타·head 스크립트·광고 코드 + 홈 레이아웃·테마 설정)
```

> 뉴스레터 구독자 테이블(`newsletter_subscriber`)은 범위 제외 → [TODO](#14-todo--보류) 참조

- 리뷰의 `score_bars`/`pros`/`cons`/`quick_specs`/`spec_table`는 가변 구조라 **jsonb** 사용
  (레퍼런스 `review.html`의 score-bars·pros-cons·quick-specs·spec-table에 1:1 대응)
- 다국어 제거로 `_ko/_en` 컬럼 분리·`post_translation` 테이블 불필요
- **`category.color`는 oklch 색상 문자열**(예: `oklch(0.60 0.13 250)`) — 카테고리 관리·테마 스튜디오(12.8)에서 함께 편집, 공개 사이트 칩 색상에 사용.
- **홈 레이아웃·테마 설정은 `site_setting`에 JSON으로 1행씩 저장**(별도 테이블 불필요):
  - `home_layout` — 홈 빌더(12.7)가 만드는 블록 배열(`[{type, enabled, opts}, ...]`)
  - `theme_config` — 테마 스튜디오(12.8) 설정(`{preset, accent, tone, radius, font, mode}`). **`catColors`는 영속 안 함**(확정 X-2): 카테고리 색은 `category.color`가 단일 소스, 테마 스튜디오 색 패널은 거기에 write-through하는 편집기일 뿐
  - 단순 key-value(text)와 구조화 설정(jsonb)이 섞이므로 `value`는 jsonb로 두고 단순값도 JSON 스칼라로 저장

### SEO 필드 설명

| 필드 | 용도 | 폴백/비고 |
|---|---|---|
| `meta_title` | `<title>` / og:title | 미입력 시 `title`, 권장 ~60자 |
| `meta_description` | meta description / og:description | 미입력 시 `dek`, 권장 ~150~160자 |
| `og_image` | 소셜 공유 카드 이미지 | 미입력 시 `cover_image`, **1200×630 권장** |
| `cover_image_alt` | 커버 이미지 대체텍스트 | 접근성 + 이미지 SEO |
| `canonical_url` | 원본 지정(중복/신디케이트) | 보통 비움(자기 자신) |
| `robots_index` | 색인 허용 여부 | DRAFT는 noindex |

> 표시용 제목(`title`)과 검색용 제목(`meta_title`)을 분리 — 화면엔 긴 제목, 검색결과엔 최적화 제목.

### cover_image 사용처 & 목록 카드 (정책: **A. 폴백**)

`cover_image`는 체크박스가 아니라 **포스트당 1개 지정하는 대표 이미지**이며 3곳에서 재사용:
1. **목록 카드 썸네일** — 피드(`.post`)·그리드(`.gcard`)의 이미지 영역
2. **기사 상세 상단** 대표 이미지(`<figure>`)
3. **og:image 폴백** (`og_image` 미지정 시)

목록 카드 1개에 노출되는 구성:
```
[ cover_image 썸네일 ]
 카테고리칩 · 제목 · 발췌(dek) · 메타(작성시간 / 리뷰면 별점)
```

**이미지 미지정 시 처리 — 정책 A (폴백):**
- `cover_image`가 없으면 카드/상세에서 **기본 자리표시자(카테고리 색 블록 + 아이콘)**를 표시 (레퍼런스의 `.ph` 자리표시자 방식 유지).
- 카드 레이아웃은 항상 이미지 영역을 차지 → 목록 통일감 유지(텍스트형 카드로 무너지지 않음).
- 발행 시 `cover_image` 필수는 아님(없어도 폴백으로 노출 가능).

### 레이아웃 모드 (일반 / 싱글페이지) — `post.layout`

작성 시 토글로 선택. URL은 둘 다 `/posts/[slug]` 동일, 인덱싱(카테고리·피드·RSS·검색)도 **동일하게 노출**.

| 요소 | STANDARD(일반) | SINGLE(싱글페이지) |
|---|---|---|
| 본문 레이아웃 | 좌측 광고 레일 + 가운데 본문 + 우측 사이드바(3컬럼) | **풀폭(양쪽 레일 = 좌측 광고 레일·우측 사이드바 모두 제거)**, 본문 집중 |
| 하단 관련기사 섹션 | 노출 | **미노출** |
| 광고 | 좌측 스카이스크래퍼 + 본문 내 인피드/인아티클 + Taboola | **좌측 스카이스크래퍼 제거**, 본문 내 인아티클 광고 + 하단 Taboola는 **유지**(수익) |
| 카테고리/피드/RSS/검색 | 노출 | 노출(동일) |

→ 싱글페이지는 "양쪽 레일(광고 레일·사이드바)을 걷어내 본문에 집중하되, **본문 내 광고와 하단 Taboola는 유지**"하는 변형 레이아웃. 렌더링만 `layout`으로 분기.

---

## 6. API 설계

```
# 공개 (무인증)
GET  /api/posts?category=&type=&tag=&page=&sort=   목록(페이징·필터·정렬)
GET  /api/posts/{slug}                              상세 (조회수 제외, ISR 캐시 대상)
POST /api/posts/{slug}/view                         조회수 +1 (메모리 버퍼) + 최신값 응답, 클라이언트 호출
GET  /api/posts/ranking                             인기 랭킹 (Postgres ORDER BY view_count)
GET  /api/categories                                카테고리(color 포함)
GET  /api/search?q=&tag=&sort=                       검색(제목·본문 ILIKE + 태그 필터, sort=relevance|latest|popular)
GET  /api/home-layout                               홈 블록 구성(홈 빌더 결과, ISR 캐시 대상)
GET  /api/theme                                     사이트 테마 설정(공개 렌더용 토큰)

# 관리자 인증 (2단계, 모든 계정 OTP 필수)
POST /api/admin/auth/login        1차: 아이디/비밀번호 검증 → OTP 대기 토큰 발급
POST /api/admin/auth/otp          2차: TOTP 코드 검증 → Access/Refresh JWT 발급
POST /api/admin/auth/refresh      토큰 재발급
POST /api/admin/auth/otp/setup    OTP 최초 등록(secret 생성 + QR provisioning URI)

# 관리 (JWT 인증 필요)
POST   /api/admin/posts                             글 작성 (EDITOR 이상)
PUT    /api/admin/posts/{id}                        글 수정 (EDITOR 이상)
DELETE /api/admin/posts/{id}                        글 삭제 (EDITOR 이상)
POST   /api/admin/upload                            이미지 업로드 (EDITOR 이상, 에디터 내 업로드, 로컬 디스크 저장)

# 관리 (SUPER_ADMIN 전용)
GET/POST/PUT/DELETE /api/admin/users                관리자 계정·권한 관리
GET/POST/PUT/DELETE /api/admin/categories           카테고리 관리(순서·색상 oklch)
GET/POST/PUT/DELETE /api/admin/tags                 태그 관리(병합 포함)
GET/PUT             /api/admin/settings             사이트 설정(소유확인 메타·스크립트 등)
GET/PUT             /api/admin/home-layout          홈 블록 구성 저장(홈 빌더, 12.7)
GET/PUT             /api/admin/theme                테마 설정 저장(테마 스튜디오, 12.8)
```

> 홈 레이아웃·테마 저장 시 **캐시 무효화(9.2) 동반** — 홈/전 페이지에 영향이 가므로 발행과 동일하게 revalidate + Cloudflare purge.

> **API 표기 컨벤션(확정 X-7)**: 요청/응답 JSON 키는 **camelCase**(예: `coverImage`, `metaTitle`, `viewCount`). DB는 snake_case이며 R2DBC/Jackson이 자동 매핑(Spring 기본 출력).

> **API 상세 SSOT(확정 X-8)**: 위 목록은 핵심 개요다. **전체 엔드포인트·요청/응답·에러 상세의 단일 진실은 [`doc/spec/api-spec.md`](spec/api-spec.md)**. 명세 작성 중 추가로 확정된 엔드포인트(6장 원안 외):
> - `GET /api/admin/posts/slug-check?slug=` — slug 중복 실시간 검사(에디터)
> - `GET /api/admin/dashboard/stats` — 대시보드 집계(총 글수·발행·임시·총 조회수 — **누적값만**, delta·기간 통계는 MVP 제외 X-21)
> - `POST /api/admin/tags/merge` — 태그 병합
> - `PUT /api/admin/categories/order` — 카테고리 순서 원자적 재정렬
> - DRAFT 프리뷰: 토큰 기반 프리뷰 라우트(7.1.6) — 발급 `POST /api/admin/posts/{id}/preview-token` + 조회 `GET /api/posts/preview/{token}`(X-16, 백엔드 HMAC)
> - `GET /api/admin/posts`·`GET /api/admin/posts/{id}` — 관리자 글 목록(DRAFT·예약 포함)·편집 로드(X-14)
> - `GET /api/redirects/{oldSlug}` — 옛 slug → 현재 slug 조회(X-6/X-15, 프론트 301의 데이터 소스)
> - `GET /api/tags?sort=popular` — 공개 태그 목록(인기 태그 클라우드, X-17)
> - `GET /api/posts?type=REVIEW&sort=rating` — 리뷰 평점순 정렬(X-18, "평점 높은 리뷰" 위젯)
> - `GET/PUT /api/admin/me`·`PUT /api/admin/me/password` — 본인 프로필·비밀번호(X-20) / `POST /api/admin/users/{id}/otp-reset` — OTP 재설정(X-20)
> - 복제·일괄 삭제/상태변경은 전용 API 없이 기존 API 조합·순차 호출(X-19)

---

## 7. 포스트 발행 플로우

관리자가 `/admin`에서 작성·발행한 글이 공개 사이트에 노출되기까지의 흐름.

### 7.1 작성 → 발행 단계

1. **에디터 입력** — **TipTap**(`@tiptap/react`, ProseMirror 기반 headless) 사용으로 확정.
   - **저장 포맷: HTML** (`editor.getHTML()` 저장 / `content`에 HTML 주입해 로드). 본문 컬럼 `body`에 HTML 문자열 저장.
   - **커스텀 요소: 커스텀 노드**로 처리 — 꾸민 버튼(CTA)·콜아웃·유튜브/광고 임베드 등은 스키마에 노드 등록 후 툴바에서 삽입. 디자인은 프로젝트 `style.css`로 통제.
   - TipTap은 스키마에 등록된 태그만 유지하므로, 허용할 요소(버튼/임베드 등)는 노드/마크로 명시 등록. 임의 HTML 임베드가 필요하면 generic HTML 확장으로 범위 확장.
   - 선정 이유: HTML 입출력 네이티브, headless라 디자인 완전 통일 가능, 활발한 유지보수(React 19 대응)·방대한 확장 생태계. (대안 MDXEditor는 MDX 저장이라 렌더 파이프라인이 한 단계 더 복잡 → 제외)
   - 입력 항목: 제목 / dek(발췌) / 본문 / 카테고리 / 태그 / 커버 이미지 + alt / SEO 필드 / (리뷰면) 점수·장단점·스펙.
2. **상태 관리** — `DRAFT`(임시저장) ↔ `PUBLISHED`(발행). 발행 시 `published_at` 기록.
3. **slug 처리** — 제목 기반 자동 생성 + 수동 편집 + **중복 검사**. 발행 후 slug 변경 시 기존 URL → 새 URL **301 리다이렉트**(SEO 보존).
4. **이미지 업로드** — 관리자 인증 후 멀티파트 업로드 → 서버 **로컬 디스크 저장**(커버 + 본문 삽입), 각 이미지 **alt 텍스트** 입력.
5. **예약 발행** — `published_at`을 미래로 지정 시 스케줄러가 해당 시각에 발행(12.5). KST 기준.
6. **미리보기** — DRAFT를 토큰 기반 프리뷰 라우트로 발행 전 확인.
7. **자동저장(autosave)** — 작성 중 주기적 임시저장으로 유실 방지(12.5).

### 7.1.1 작성 페이지 입력 요소 (수동) — "SEO 설정" 패널 포함

작성 페이지는 **본문 영역 + 접이식 "SEO 설정" 패널**로 구성. 아래 값은 작성자가 직접 입력.

| 항목 | UI 형태 | 비고 |
|---|---|---|
| 제목(title) | 텍스트 | 화면 표시용 제목 |
| **레이아웃 모드** | 토글(일반/싱글페이지) | `post.layout`(STANDARD/SINGLE), 5장 참조. **에디터 상단 sticky 헤더에 상시 노출**(SEO 패널 아님) |
| **slug** | 텍스트(자동생성 + 편집) | URL 직결, **중복 검사**, 변경 시 301 |
| dek(발췌) | 텍스트영역 | 카드 발췌·description 폴백 |
| 본문(body) | TipTap 에디터(HTML) | 커스텀 노드(버튼·임베드) |
| 카테고리 | 셀렉트 | 1개 |
| 태그 | 태그 입력 | 주제 키워드 |
| 커버 이미지 + alt | 이미지 업로드 + 텍스트 | 미지정 시 폴백(정책 A) |
| **meta_title** | 텍스트 + 글자수 카운터 | 미입력 시 `title` 폴백, ~60자 |
| **meta_description** | 텍스트영역 + 글자수 카운터 | 미입력 시 `dek` 폴백, ~150~160자 |
| **og_image** | 이미지 업로드/선택 | 미입력 시 `cover_image` 폴백, 1200×630 |
| **canonical_url** | 텍스트(보통 비움) | 고급 옵션 |
| **robots_index** | 토글(index/noindex) | DRAFT는 자동 noindex |
| (리뷰 한정) 점수·장단점·퀵스펙·스펙표 | 전용 입력 폼 | `review_detail`에 저장 |

> "SEO 설정" 패널 안에 **구글 검색결과 미리보기 스니펫**(제목/URL/설명) 제공 권장.

### 7.1.2 자동 생성 (작성자 입력 불필요)

위 입력값으로 시스템이 자동 조립 — 작성 페이지에 입력란 없음:
- **JSON-LD**(Article / Review / BreadcrumbList) — 8.2 참조
- **OG / 트위터 메타태그** 렌더
- **read_minutes** — 본문에서 자동 계산
- **sitemap 등록 / lastmod**, **robots** 기본값(DRAFT=noindex)

### 7.2 ⭐ 캐시 재검증 (노출의 핵심)

공개 페이지를 **ISR로 정적 생성**하므로, 발행해도 캐시를 갱신하지 않으면 새 글이 보이지 않음.
- 관리자 발행/수정/삭제 시 **Next.js on-demand revalidation + Cloudflare purge**를 함께 수행해야 함.
- 상세 절차·무효화 순서는 **[9.2 발행 시 캐시 무효화 순서](#92-발행-시-캐시-무효화-순서-)** 참조.

### 7.3 발행 시 자동 처리

- `read_minutes` — 본문에서 단어/글자 수 기반 자동 계산
- `robots_index` — DRAFT는 `noindex`, PUBLISHED는 `index`
- JSON-LD / OG 메타 — 아래 8장 필드 조합으로 자동 생성

### 7.4 조회수 카운팅 (방안 1: 앱 메모리 버퍼 + 배치 플러시)

바이럴 글 한 개에 조회수 UPDATE가 몰리는 **hot row 락 경합("저스틴 비버 문제")**을 피하기 위해, 매 요청마다 DB를 때리지 않음.

**쓰기 경로:**
```
조회 → 앱 메모리 카운터 +1 (ConcurrentHashMap<postId, AtomicLong>), 즉시 응답 (DB 안 건드림)
매 N초 → 모인 델타를 일괄 반영: UPDATE post SET view_count = view_count + :delta, 버퍼 리셋
```
- 초당 수천 조회 → DB write는 N초에 글당 1회로 압축, 락 경합 해소.
- 단일 서버 인스턴스 전제(버퍼가 한 곳) → 합산 정확. 인스턴스 다중화 시 방안 2(샤딩)/3(Redis)으로 교체.
- **카운팅 로직은 서비스 한 곳에 추상화** → 추후 폭증·기간별 랭킹 필요 시 내부 구현만 교체.
- 트레이드오프: 플러시 전 크래시 시 버퍼분 유실(조회수는 근사치 허용이라 용인).
- **정상 종료 시 잔량 flush(X-28)**: 종료 훅(SmartLifecycle/@PreDestroy)에서 버퍼를 1회 플러시. 수동 배포(compose 재시작)가 기본 운영이라 종료 flush 없이는 **배포할 때마다** 버퍼분이 유실됨 — 크래시 유실만 용인 범위로 한정.

**읽기 경로 (즉시 반영):**
```
표시 조회수 = post.view_count(DB 영속분) + 메모리 버퍼[postId](미flush분)
```
→ DB 쓰기를 미뤄도 보여주는 값은 최신(방금 내 조회 포함).

### 7.5 ⭐ 조회수는 ISR 캐시에서 제외 (동적 fetch)

조회수를 ISR 캐시된 HTML에 박으면, **캐시를 길게 잡고 글을 새로 안 올리면(revalidate 트리거 없음) 조회수가 영원히 안 갱신**됨 → 이를 피하려 **"정적 페이지 + 동적 섬" 구조** 채택.

```
[글 페이지]
 ├─ 제목·본문·메타  → ISR 캐시 (길게 캐시 OK) ✅ SEO·속도
 └─ 조회수·랭킹 위젯 → 캐시 안 함, 클라이언트가 매 방문마다 API로 직접 fetch 🔄
```
- 조회수 숫자만 **클라이언트 컴포넌트**로 분리, 페이지 로드 시 `POST /api/posts/{slug}/view`(증가+최신값 응답) 호출해 표시.
- 캐시 시간과 **무관하게 항상 최신** — 조회수를 캐시 대상에서 빼놨기 때문.
- 같은 방문자 중복은 쿠키/세션으로 짧게 디바운스(짧은 시간 내 재호출 무시).
- "조회수 바뀔 때마다 페이지 revalidate"는 매 방문 캐시 무효화라 **금지**(ISR 의미 상실).

---

## 8. SEO / JSON-LD 구조화 데이터

포스트 메타 필드(5장)를 조합해 페이지별로 자동 출력. 별도 입력 없이 필드만 갖추면 생성됨.

### 8.1 페이지별 메타

| 페이지 | title | description | canonical | robots |
|---|---|---|---|---|
| 홈 | 사이트명 + 슬로건 | 사이트 소개 | `/` | index |
| 카테고리 | 카테고리명 + 사이트명 | 카테고리 설명 | `/category/[slug]` | index |
| 기사/리뷰 | `meta_title`→`title` | `meta_description`→`dek` | 자기 URL(`canonical_url` 우선) | `robots_index` |
| 태그 | 태그명 | — | `/tag/[slug]` | **noindex**(thin content 방지) |
| 검색 | `검색 — 사이트명` | — | `/search` | **noindex**(thin·무한쿼리 조합, 확정 D-3) + robots.txt Disallow |
| `/admin/*` | — | — | — | **noindex** + robots.txt Disallow |

- **OG/트위터 카드**: og:title/description/image(`og_image`→`cover_image`), og:type=`article`,
  article:published_time / article:modified_time, twitter:card=`summary_large_image`.
- OG 이미지 권장 규격 **1200×630**.

### 8.2 JSON-LD (schema.org) — 타입별 출력

포스트 타입에 따라 다른 구조화 데이터를 `<script type="application/ld+json">`으로 삽입.

- **일반 기사 (`type=ARTICLE`)** → `Article` / `NewsArticle`
  - `headline`, `image`, `datePublished`, `dateModified`, `author`, `publisher`(로고 포함), `mainEntityOfPage`
- **리뷰 (`type=REVIEW`)** → `Review` + `aggregateRating`
  - `itemReviewed`(name = **`review_detail.subject_name`**, 미입력 시 `title` 폴백 — 확정 X-5, ★ 리치결과 필수 요건), `reviewRating`(`overall_score` → ratingValue/bestRating=5),
    `author`, `datePublished` → **검색결과에 ★ 별점 리치 스니펫 노출**
- **공통 (모든 상세 페이지)** → `BreadcrumbList`
  - 홈 › 카테고리 › 글 (레퍼런스 `.crumb`에 대응)
- **사이트 루트** → `WebSite`(+ `SearchAction` 사이트 검색), `Organization`(발행처 정보)

### 8.3 기타 SEO 산출물

- `sitemap.xml` — **사이트맵 인덱스**(M29). 하위 4종: `page-sitemap`(홈·리뷰허브) / `post-sitemap`(발행글+커버 이미지) / `category-sitemap` / `tag-sitemap`(**카테고리 서브탭 큐레이션 태그만**). **DRAFT·`/admin`·검색 제외**(검색은 noindex라 미포함 — 확정 D-3). `news-sitemap`은 인덱스 밖 별도 채널. ※ 태그는 최초 D-4(noindex·제외)에서 **D-4″(큐레이션 태그만 index·수록)로 번복**(2026-08-15)
  - **초기엔 단일 사이트맵**으로 시작(URL 5만/50MB 제한 내). 콘텐츠 증가 시 **사이트맵 인덱스(`<sitemapindex>`)로 분할**(글/카테고리별) — Next.js `generateSitemaps()`로 `/sitemap/0.xml`… 자동 분할·인덱스 생성 지원
- `robots.txt` — `Disallow: /admin`, `/api/`, `/search`(확정 D-3) + sitemap 위치 명시
- **RSS 피드** — 최신 발행글
- 이미지 `alt`(접근성 + 이미지 SEO), 내부 링크(관련 기사·태그)로 크롤링 깊이 확보
- URL 구조: 짧고 의미있는 slug, 날짜·ID 노출 지양

---

## 9. 캐싱 전략

캐시는 **3계층**으로 구성하고, **Redis는 미사용**(캐시는 Cloudflare·ISR이, 조회수는 앱 메모리 버퍼가 담당).

```
[사용자]
  ↓
① Cloudflare (엣지 CDN)   ── DNS·SSL·DDoS + 엣지 캐싱
  ↓
② Next.js ISR (정적 생성)  ── 기사·목록 HTML 캐시 / 관리·검색·조회수는 동적
  ↓
③ 백엔드 WebFlux           ── 자체 캐시 없음, 콘텐츠 직접 서빙
```

### 9.1 계층별 정책

| 계층 | 캐시 대상 | 캐시 제외 | 갱신 방식 |
|---|---|---|---|
| **Cloudflare** | 정적 자산, 공개 페이지(엣지) | `/api/*`, `/admin/*` | TTL + 발행 시 **purge** |
| **Next.js ISR** | 기사·카테고리·태그·목록 HTML | `/admin/*`, 검색, 조회수 위젯 | **on-demand revalidation** (+ 시간 기반 fallback 병행) |
| **데이터 패칭** | 서버 컴포넌트 `fetch` 결과 | 조회수 등 동적 | `revalidateTag` |
| **백엔드 API** | (자체 캐시 없음) | — | 공개 GET에 `Cache-Control` 부여해 상위 캐시 활용 |
| **이미지** | nginx 정적 서빙 | — | 파일 교체(파일명 해시로 캐시버스팅) |

### 9.2 발행 시 캐시 무효화 순서 ⭐

⚠️ **Cloudflare가 맨 앞에 있어, Next.js만 revalidate하면 엣지 캐시가 옛 HTML을 계속 서빙**할 수 있음. 따라서 발행/수정/삭제 시 **두 단계 모두** 수행:

```
관리자 발행/수정/삭제
  → ① Next.js on-demand revalidation
       revalidateTag('posts') / revalidatePath('/'), '/posts/[slug]', '/category/[slug]'
  → ② Cloudflare 캐시 purge
       해당 URL(또는 태그) 퍼지 — Cloudflare API 호출
  → 동시에 sitemap.xml 갱신 대상(신규 URL + lastmod)
```
- 구현: 백엔드 발행 API 성공 → 시크릿 토큰으로 보호된 Next.js revalidate webhook 호출 → 이어 Cloudflare purge API 호출.
- 과도한 purge 방지: 글 단위 URL 퍼지 우선(전체 purge 지양).

### 9.3 동적으로 남겨야 하는 것 (캐시 금지)

- **조회수·랭킹 위젯** → 클라이언트가 매 방문 `POST /api/posts/{slug}/view`로 직접 fetch (7.5 참조). 캐시 시간과 무관하게 항상 최신.
- **`/admin/*`** → Cloudflare·ISR 모두 캐시 제외 + noindex.
- **검색 결과** → 동적 렌더.
- 안티패턴: "조회수 바뀔 때마다 페이지 revalidate"는 매 방문 캐시 무효화 → **금지**(ISR 의미 상실).

**반대로 캐시에 포함(동적 제외 아님):**
- **관련 기사 섹션** → **ISR 캐시 포함(서버 렌더)**. 태그 겹침(방식 B)으로 계산되어 **발행/수정 때만 변함** → on-demand revalidation(9.2)으로 갱신. SEO상 내부 링크라 **서버 렌더가 유리**(클라이언트 동적 fetch보다 크롤링·내부링크 효과↑).
  - 단, 새 글 발행 시 "그 글을 관련글로 가질 수 있는 기존 옛 글"의 캐시는 즉시 갱신 안 됨 → 다음 revalidate(시간 기반 fallback/재발행)까지 지연(경미, 허용).

### 9.4 메인 화면 요소별 캐싱

홈은 **홈 빌더(12.7)가 저장한 `home_layout` 블록 구성**대로 ISR 렌더하되, **조회수 기반 랭킹**만 조회수 위젯과 같은 특수 취급.

> 홈 블록 구성(`home_layout`)·테마(`theme_config`)는 **관리자가 "변경사항 적용" 시에만 바뀜** → 발행과 동일하게 on-demand revalidation(9.2)으로 갱신. 테마는 전 페이지 토큰에 영향이 가므로 변경 시 사이트 전체 revalidate.

| 요소 | 캐시 | 갱신 방식 |
|---|---|---|
| 헤드라인(Hero) | ✅ ISR | 글 발행 시 revalidate |
| 최신 소식 피드 | ✅ ISR | 글 발행 시 revalidate |
| 인기 태그 | ✅ ISR | 거의 고정, 발행 시 갱신 |
| **"많이 본" 랭킹** | ⚠️ 특수 | 조회수 기반이라 발행과 무관하게 변함 → **시간 기반 revalidate(5~10분)**로 주기 갱신(권장). 완전 실시간 원하면 위젯만 클라이언트 fetch |
| 광고(AdSense) | ❌ | 클라이언트 JS, 매 방문 로드 |
| Taboola 추천 | ❌ | 서드파티 위젯, 매 방문 로드 |
| 푸터·정적 UI | ✅ ISR | 사실상 고정 |

**홈 페이지 권장 캐싱:**
```
홈 = ISR
 ├─ on-demand revalidate (글 발행 시)   → 새 글 즉시 반영
 └─ 시간 기반 revalidate (예: 5~10분)    → 랭킹 주기 갱신
광고·Taboola = 클라이언트 JS (캐시 무관, 매 방문 로드)
```
→ 새 글은 즉시, 랭킹은 몇 분 단위 갱신, 광고는 항상 새로 로드.

---

## 10. 보안 / 운영

자체 호스팅 + 이미지 많은 매거진 특성에 맞춘 보안·운영 고려사항. (앞선 검토의 🔴1~4 / 🟡5~7)

### 10.1 본문 HTML 살균 (XSS 방어)

TipTap이 **HTML을 저장하고 그대로 렌더**하므로(7.1·5장), 살균 없이는 저장된 `<script>`·악성 속성이 실행될 위험. 관리자 전용이라도 계정 탈취·실수 대비 **defense in depth** 적용.

**3중 방어:**
1. **저장 시 (백엔드) — 1차 권위 게이트** ⭐
   - 글 저장/수정 API에서 본문 HTML을 **허용 태그·속성 화이트리스트로 살균** 후 DB 저장.
   - 라이브러리: **Jsoup** `Safelist` 또는 **OWASP Java HTML Sanitizer**.
   - 화이트리스트에 **TipTap 커스텀 노드 출력(CTA 버튼·콜아웃·임베드)** 포함시키되, 위험 요소는 제한:
     - `<script>`, 인라인 이벤트핸들러(`onclick` 등), `javascript:` URL → **전부 제거**
     - `<iframe>`(유튜브 등 임베드)은 **허용 도메인 화이트리스트**(youtube.com, ...)로 `src` 제한
2. **렌더 시 (프론트) — 2차 방어**
   - 살균된 신뢰 HTML을 렌더하되, 불확실하면 isomorphic-dompurify로 한 번 더 정제.
3. **CSP 헤더 — 3차 방어**
   - `Content-Security-Policy`로 인라인 스크립트 실행 차단(AdSense/애널리틱스 등 필요한 출처만 예외 허용).

> 원칙: **입력(저장)에서 막는 게 핵심**, 렌더·CSP는 보조. 화이트리스트는 "허용 목록"만 통과(블랙리스트 금지).

> **커스텀 버튼 주의**: 링크형 버튼(`<a href>` + CSS)은 CSP·살균 영향 없이 정상 작동. JS 동작이 필요한 버튼은 인라인 `onclick`(차단·제거 대상) 대신 **HTML→React 파서로 커스텀 태그를 React 컴포넌트에 매핑**(onClick이 CSP-safe).

### 10.2 이미지 업로드 검증 + 최적화

매거진은 이미지가 핵심 → **보안 검증 + 성능 최적화** 둘 다 필요.

**검증 (보안):**
- 확장자만 믿지 않고 **MIME + 실제 매직바이트 검사**, 허용 포맷만(jpg/png/webp/gif)
- **용량 제한**(예: 10MB) + **해상도 상한**(초대형 차단, 디코딩 폭탄 방지)
- 파일명 **UUID/해시로 재생성**(경로 조작·덮어쓰기 방지), 원본 파일명 무시
- **EXIF 메타데이터 제거**(GPS 등 개인정보)
- 업로드 디렉터리는 **실행 권한 없이** nginx 정적 서빙만(`/uploads/*`)

**최적화 (성능) — 업로드 시 백엔드 변환 (방식 A):**
- 업로드 시 **여러 사이즈 생성**(예: 썸네일 ~400 / 본문 ~800 / 큰이미지 ~1600px) — 라이브러리 `sharp`(libvips) 등
- **WebP 동기 생성(필수)** — JPG 대비 ~30%↓, 호환성 100%. i5 8세대 기준 1장 ~0.5초/포스트 6장 ~2~5초로 부담 적음
- **애니메이션 GIF는 변환 생략·원본 서빙(X-25)** — 검증(매직바이트·용량·해상도)은 동일 적용, 재인코딩만 생략. per-image 포맷 override는 MVP 미도입
- **AVIF 비동기 생성(옵션)** — 용량·화질 최강이나 인코딩이 무거움(1장 ~2~6초). 업로드 응답을 막지 않도록 **백그라운드 처리**, 여유 시 도입
- 원본(JPG/PNG)은 **폴백용 보관**
- 표시: `<picture>` 또는 `next/image`로 **AVIF→WebP→원본 폴백** 자동 선택 (브라우저별 최선 포맷)
- 효과: LCP/Core Web Vitals 개선 → SEO·UX 직결. 파일명 해시로 **캐시버스팅**(교체 시 URL 변경)

> 참고: 에디터 업로드는 보통 **한 장씩** 이뤄져 동시 변환 부하는 작음. "WebP 동기 / AVIF 비동기" 조합이면 이 하드웨어에서 체감 지연 거의 없음.

### 10.3 백업 / 복구

자체 호스팅은 **단일 장애점(SPOF)** → 최소한의 백업 필수. (오프사이트 보관 위치는 추후 결정 → TODO)

**DB 백업 — pg_dump (현재 범위):**
- Postgres는 **Docker 컨테이너**로 운영. 컨테이너 내 `pg_dump`를 호스트 cron으로 호출:
  ```bash
  docker exec -t <pg컨테이너> pg_dump -U <user> -Fc <db> > /백업경로/blog_$(date +%F).dump
  ```
  - `-Fc`(custom format): 압축 + `pg_restore` 선택 복원. 리다이렉트는 호스트 실행 → 덤프가 호스트에 저장됨.
  - 컨테이너 내장 `pg_dump`라 **서버 버전 자동 일치**.
- **데이터 영속화(별개·필수)**: PG 데이터 디렉터리를 **named volume/bind mount**로 분리(`pgdata:/var/lib/postgresql/data`). 덤프=논리 백업, 볼륨=영속화 — 둘 다 필요.
- 복구: `pg_restore -U <user> -d <db> blog_YYYY-MM-DD.dump`

**이미지 백업 / 오프사이트 보관**: TODO (외장 디스크 / 클라우드 등 위치 미정).

### 10.4 로그인 보안 강화 (무차별 대입 방어)

`/admin`은 공개 노출되므로 OTP만으로 부족 → **2중 방어**(앱 레벨 + Cloudflare 엣지).

**앱 레벨 (필수):**
- **로그인·OTP 시도 rate limit** — IP/계정당 분당 N회 제한.
- **연속 실패 시 지연·잠금** — backoff(점증 지연) 또는 임시 계정 잠금.
- **OTP 코드 재사용·무차별 방어** — 코드 시도 횟수 제한, 짧은 유효시간(TOTP 30초 + 윈도우 최소화).
- 로그인 실패 로그 기록(이상 징후 감지).

**Cloudflare 엣지 레벨 (옵션, 권장):**
요청이 집 서버에 닿기 전 엣지에서 차단 → 서버 자원 보호 + 공격 표면 축소.
| 수단 | 적용 |
|---|---|
| **Rate Limiting Rules** | `/api/admin/auth/login`에 분당 N회 제한 |
| **WAF 커스텀 룰** | 해외·악성 평판 IP의 `/admin` 차단/챌린지 |
| **지오 차단 / IP 허용목록** | `/admin`을 한국만 또는 집 IP만 허용 |
| **⭐ Cloudflare Access (Zero Trust)** | `/admin`을 Cloudflare 인증 게이트 뒤에 숨김 → 앱 로그인 화면이 인터넷에 비노출. 무료 티어(≤50명)로 충분. 자체 OTP와 합쳐 사실상 다중 인증 |

> 권장 조합: 앱 레벨(rate limit + 잠금) **필수** + Cloudflare `/admin` Rate Limiting **기본** + 여유 시 **Cloudflare Access**로 게이트화.

### 10.5 한글 slug 처리

한국 독자 대상 SEO 블로그이므로 **한글 slug를 기본**으로 채택(URL에 한글 키워드 → 한국어 검색 관련성 유리, 독자 가독성↑).

- **자동 생성**: 제목에서 생성(공백→하이픈, 특수문자·이모지 제거, 소문자화). 예: `현대차, 아이오닉 9 공개` → `현대차-아이오닉-9-공개`
- **수동 편집 가능**: 자동 제안값을 작성자가 수정 가능. 정 필요하면 그 글만 영문 slug 지정도 허용.
- **중복 검사**: 동일 slug 존재 시 `-2`, `-3` suffix 부여.
- **길이 관리**: 너무 길면 앞 N자(또는 핵심 키워드)로 잘라 관리(한글 1자 = 인코딩 시 9자라 URL 길이 주의).
- 발행 후 slug 변경 시 **301 리다이렉트**(7.1 참조).

**유일한 단점 인지**: 공유·로그 시 **퍼센트 인코딩**으로 길고 복잡하게 보일 수 있음(`%ED%98%84...`). 미관 이슈이며 기능·SEO엔 무해. 거슬리는 글만 영문 slug로 대체 가능.

### 10.6 모니터링 / 장애 대응

자체 호스팅은 죽어도 자동 통보가 없음 → 최소한의 감시 체계 구축.

**업타임 모니터링 — UptimeRobot(무료) + 이메일:**
- 외부에서 **주기적 핑(5분 간격)** → 다운 감지 시 **이메일 알림**(UptimeRobot가 자체 인프라로 발송 → 우리 메일 서버 불필요).
- 능동 핑이라 트래픽이 없어도 감지 가능(Cloudflare 무료 Passive Monitoring의 한계 보완).
- 감시 대상: 공개 사이트 URL + 핵심 API 헬스 엔드포인트.
- 대안: Cloudflare Pro 사용 시 Cloudflare Health Checks로 대체 가능.

**헬스체크 엔드포인트:**
- 백엔드: Spring Actuator `/health`(DB 연결 포함 readiness).
- 프론트/프록시: Next.js·nginx 상태 확인 경로.

**에러 트래킹:**
- 프론트·백엔드 예외 수집 — **Sentry 무료 티어** 등(그쪽 인프라로 알림 발송).

**로그:**
- 구조화 로그 + Docker 로그 보존(로테이션). 필요 시 경량 수집(Grafana Loki 등)은 추후.

**장애 시 프론트 동작(graceful degradation):**
- 백엔드/DB 다운 시 Next.js **에러 바운더리 + 폴백 UI**.
- **ISR 캐시된 페이지는 백엔드가 죽어도 계속 서빙** → 읽기 가용성 유지(쓰기·동적 기능만 영향).

### 10.7 광고 CLS / Core Web Vitals

매거진 + 광고는 **레이아웃 밀림(CLS)** 과 **LCP 지연** 위험이 큼 → SEO·UX 직결이라 선제 대응.

**CLS(레이아웃 이동) 방지:**
- **광고 슬롯 공간 미리 예약** — `.ad-*` 컨테이너에 `min-height`/`aspect-ratio`로 자리 확보 → 광고 로드 시 콘텐츠가 안 밀림.
- **이미지 크기 명시** — `width`/`height` 또는 `aspect-ratio` 지정(`next/image`는 자동) → 이미지 로드 시 점프 방지. cover_image 폴백 자리표시자도 동일 비율 유지.
- **동적 삽입 요소**(조회수·랭킹 위젯, Taboola)도 placeholder로 높이 예약.

**LCP(최대 콘텐츠 표시) 최적화:**
- 히어로/커버 이미지 **우선 로딩**(`next/image priority`), 본문 하단 이미지는 lazy load.
- 광고·Taboola·애널리틱스 스크립트는 **지연 로드**(`next/script` afterInteractive/lazyOnload)로 초기 렌더 방해 최소화.

**폰트(Pretendard) 전략:**
- `font-display: swap` + **preload**로 FOUT·텍스트 밀림 최소화. (레퍼런스의 Pretendard CDN → 셀프호스팅/`next/font` 검토)

**측정:**
- Lighthouse / PageSpeed Insights로 CLS·LCP·INP 주기 점검. 광고 도입 후 재측정 필수(광고가 최대 변수).

---

## 11. 공통 / 인프라

- 모노레포(`frontend/`, `backend/`) + 루트 `docker-compose`(Postgres) — Redis 미사용
- `.env` 분리, CORS 설정

### 배포 토폴로지 (자체 리눅스 서버)

집의 리눅스 서버에 직접 호스팅. 요청 흐름:

```
[사용자] → Cloudflare(DNS·CDN·SSL·DDoS) → nginx(리버스 프록시)
                                            ├─ /            → Next.js (SSR/ISR)
                                            ├─ /api/*       → Spring WebFlux
                                            └─ /uploads/*   → 정적 이미지 파일 서빙
```
- **Cloudflare**: 도메인·캐싱·HTTPS(오리진 보호), 서버 실제 IP 은닉
- **nginx**: 경로 기반 리버스 프록시(Next.js / WebFlux / 정적 업로드 분기)
- 구성: docker-compose로 Postgres·Next.js·WebFlux 컨테이너 운영(또는 일부 호스트 직접 실행)

### 이미지 스토리지 (로컬)

- **S3 미사용 → 서버 로컬 디스크에 저장**. 업로드 디렉터리(예: `/data/uploads/`)에 저장하고 nginx가 `/uploads/*`로 정적 서빙.
- 업로드 API: 관리자 인증 후 멀티파트 업로드 → 파일명 해시/UUID화, 경로 DB 기록. 검증·최적화는 **10.2** 참조.
- **유의**: 백업은 **10.3 / 14장(백업 고도화)** 참조. 추후 용량 커지면 오브젝트 스토리지로 이전 가능하도록 경로를 추상화.

### 사이트 설정 / 소유 확인 (동적 주입)

검색엔진 소유 확인·애널리틱스·(추후) 광고 코드를 **코드 수정 없이 관리자 "사이트 설정" 화면에서** 넣고 빼도록 `site_setting`(key-value) 기반으로 구성. (관리자 화면 = 12.2)

**주입 방식 3가지:**
- **메타태그 방식**: `<meta name="google-site-verification" ...>` 등 → Next.js `<head>`에 설정값으로 주입(가장 간단, 권장)
- **HTML 파일 방식**: `googleXXXX.html` 같은 검증 파일 → Next.js route handler가 설정값을 해당 경로로 응답
- **JS 스니펫 방식**: GA4/Clarity/GTM 등 → `next/script`로 주입

**관리 항목(동적 주입 메뉴):**
- 사이트 소유확인 메타 (Search Console / Naver 등)
- **애널리틱스 스크립트** (GA4, Microsoft Clarity)
- head/body 커스텀 스크립트
- **광고 스크립트(추후)** — AdSense 등

**통계 위임 방침:**
- 자체 분석 시스템 미구축 → **외부 위임**: **GA4**(트래픽 분석) + **Google Search Console**(검색 노출·SEO) + (선택) **Microsoft Clarity**(히트맵·세션 리플레이). 모두 무료.
- 추적 코드는 위 `site_setting` 주입으로 삽입(코드 변경 불필요).
- **자체 조회수 카운터(7.4)는 유지** — 글에 표시하는 숫자용(운영자 분석용 GA4와 목적 분리).

### 법적 페이지

- `doc/2026 개인정보 처리방침 작성지침.pdf` 기반 **개인정보처리방침 + 쿠키 안내 페이지를 별도 정적 페이지로 분리 제작**(약관 포함).
- 푸터에서 링크(레퍼런스 footer의 이용약관·개인정보처리방침·쿠키 설정에 대응).
- **푸터 사업자 정보**(대표·사업자등록번호·통신판매업신고·주소 등)는 **프론트 상수로 하드코딩**(X-30 — site_setting 키 미도입, 변경이 잦아지면 키 추가 검토). 게시 전 `doc/legal`의 【 】 placeholder 값(시행일·보호책임자·문의 이메일·수탁업체)과 함께 확정.

### 초기 데이터 / 배포 / 정적 파일

- **첫 SUPER_ADMIN 계정**: **시드 SQL**로 생성(Flyway 시드/마이그레이션). 비밀번호는 BCrypt 해시로 시드, **OTP는 첫 로그인 시 등록**. 운영 전 초기 비밀번호 변경 권장.
- **배포**: **수동**(서버에서 git pull + docker compose). 자동화(CI/롤백)는 추후 → TODO.
- **정적 파일**:
  - favicon 세트 — `favicon.ico`(32×32) + `icon.png`(512×512) + `apple-icon.png`(180×180). Next.js App Router `app/`에 배치 시 link 태그 자동 생성. (로고 별도 이미지 미사용)
  - **OG 기본 이미지** — `og_image`/`cover_image` 미지정 시 폴백, **1200×630**(PNG/JPG, ~1MB 이하).

---

## 12. 관리자 페이지 상세

공개 사이트(`/admin` 라우트 그룹)와 별개의 내부 운영 도구. 인증은 4장, API는 6장 참조.

### 12.1 UI / 스타일

- **shadcn/ui**(Radix 기반) + **Tailwind(관리자 영역에만)** — 공개=style.css / 관리자=Tailwind 공존.
- 폼·테이블·모달·토스트 등 완성된 컴포넌트로 빠르게 구축(내부용이라 번들·디자인 통일보다 개발 속도 우선).

### 12.2 화면 맵 & 권한

| 화면 | 내용 | 권한 |
|---|---|---|
| 로그인 | 아이디/비번 → OTP | 공통 |
| 대시보드 | 글 수·조회수·최근 글·임시저장 목록 | 공통 |
| 글 목록 | 상태 필터(전체/발행/임시)·검색·정렬·페이징 | EDITOR↑ |
| 글 작성/편집 | TipTap 에디터 + SEO 패널 + (리뷰면) 점수·장단점·스펙 | EDITOR↑ |
| **홈 빌더** | 홈 블록 드래그&드롭 구성 + 실시간 미리보기(데스크톱/모바일) | SUPER_ADMIN |
| **테마 스튜디오** | 프리셋·강조색·배경톤·모서리·글꼴·카테고리색 + 실시간 미리보기 | SUPER_ADMIN |
| 카테고리 관리 | 추가/수정/순서(드래그)/색상(oklch) | SUPER_ADMIN |
| 태그 관리 | 목록·검색·병합·정리 | SUPER_ADMIN |
| 관리자 계정 | 계정(아이디·초기 비밀번호)·권한·OTP + **작성자 프로필**(표시명·소개·아바타) | SUPER_ADMIN |
| 사이트 설정 | 소유확인 메타 · **애널리틱스(GA4/Clarity)** · head/body 스크립트 · 광고 코드(+ads.txt) 주입 | SUPER_ADMIN |

**권한 모델:**
- **EDITOR** = 콘텐츠 작성 전용(대시보드·글 목록·글 작성/편집).
- **SUPER_ADMIN** = 위 전부 + 구조/설정 관리(카테고리·태그·미디어·계정·사이트 설정·**홈 빌더**·**테마 스튜디오**).

### 12.3 작성자 = 로그인 계정 (방식 ⓐ)

- 글 작성자는 **로그인한 `admin_user`로 자동 기록**(별도 `author` 테이블 없음).
- 글에 노출되는 작성자 정보(표시명·소개·아바타)는 `admin_user`의 프로필 필드 → "관리자 계정" 화면에서 관리.

### 12.4 카테고리 / 태그 정책

- **카테고리**: 사이트 구조의 뼈대 → SUPER_ADMIN이 관리(추가/수정/순서/색상). 자유 추가 가능하되 자주 바꾸지 않음.
- **태그**: 글 작성 중 **즉석 생성 허용**(자연스럽게 증가), 관리 화면에선 정리·병합.

### 12.5 글 작성 편의 기능 (1차 전부 포함)

- **자동저장(autosave)** — 작성 중 주기적 임시저장으로 유실 방지.
- **미리보기** — 발행 전 토큰 기반 프리뷰 라우트로 실제 렌더 확인.
- **예약 발행** — `published_at`을 미래로 지정 → **스케줄러(WebFlux 스케줄드 태스크/cron)**가 해당 시각에 발행 처리 + 캐시 무효화(9.2). KST 기준. **폴링 1분 주기**(`status=DRAFT AND published_at <= now()` 일괄 조회), **기동 시 지난 예약 일괄 발행**(다운/재시작 중 도래분 미스파이어 복구) — X-29.

### 12.6 이미지 관리 (방식 A: 글 종속)

- 글 작성 중에만 업로드(에디터 내 드래그&드롭 / 커버 선택). 별도 미디어 라이브러리는 미도입.
- 업로드 검증·최적화는 10.2 참조. (미디어 라이브러리는 추후 필요 시 → TODO 검토)

### 12.7 홈 빌더 (블록 기반 홈 구성)

코드 수정 없이 **홈 본문 영역을 블록 단위로 조립**하는 빌더(`reference/admin/home-builder.html`). 좌측 블록 리스트 + 우측 실시간 미리보기(데스크톱/모바일) 2단 구성.

**블록 7종 (`type`):**

| 블록 | 설명 | 주요 옵션(`opts`) |
|---|---|---|
| `hero` | 대표 기사 1건 크게 | `title`, `source`(auto 최신 / manual 수동 선택) |
| `feed` | 썸네일+요약 가로 리스트 | `title`, `sort`(latest/popular/title), `category`, `postType`(all/article/review — X-32), `count`, `inAd`(인피드 광고) |
| `grid` | 카드형 그리드 | `title`, `sort`, `category`, `postType`, `count`, `cols`(2/3/4열) |
| `category` | 특정 카테고리 최신글 묶음 | `title`, `category`, `count`, `cols` |
| `ranking` | 조회수 TOP 리스트 | `title`, `count`(1~12) |
| `ad` | **직접 판매(문의받은) 광고 배너** — 이미지+링크 | `format`(크기: leaderboard/inarticle/infeed/box), `image`(배너 업로드), `href`(연결 링크), `advertiser`(광고주), `alt`, `newtab`(새 탭), `nofollow`, `start`·`end`(게재 기간) |
| `newsletter` | 구독 유도 CTA(현재 TODO·비활성) | `title`, `desc` |

**동작:**
- 각 블록 = `{ type, enabled, opts }`. **드래그로 순서 변경**, 스위치로 **표시/숨김**(`enabled`), 옵션 패널 펼쳐 편집, 삭제, "블록 추가" 모달에서 타입별 기본값으로 추가.
- 우측 미리보기는 편집 즉시 동기화. **헤더·사이드바·푸터는 고정**이고 빌더는 **본문 블록 구성만** 제어.
- 저장 모델: 블록 배열을 `home_layout`(`site_setting` JSON)으로 저장 → `PUT /api/admin/home-layout`. 프로토타입은 `localStorage('wowadmin-home-layout')`에 임시 저장하는데, **실제 구현은 API 저장 + 적용 시 캐시 무효화(9.2)**.
- "변경사항 적용" 전까지는 dirty 상태 표시(미저장 점). "되돌리기"로 마지막 저장값 복원.

> 공개 홈은 이 `home_layout`을 읽어 ISR로 렌더(9.4). `newsletter` 블록은 뉴스레터가 TODO(14장)라 기본 비활성.

**광고 블록 2갈래 — AdSense 자동광고 vs 직접 판매 배너:**
- 이 `ad` 블록은 **AdSense 자동광고가 아니라 운영자가 직접 수주한 배너**를 거는 자리(이미지 업로드 + 광고주명 + 연결 링크). AdSense 자동광고는 사이트 전역 스크립트(`site_setting`, 11장·14장)로 별도로 붙음.
- **게재 기간**(`start`/`end`)으로 노출 스케줄 관리 — 기간 종료 시 "게재 종료", 시작 전이면 "예정"으로 표시하고 공개 사이트에선 미노출.
  - ⚠️ **ISR 캐시와 시간 경계 충돌 주의**: 홈은 ISR 캐시(9.4)라 발행 이벤트 없이 기간 시작/종료 시각에 자동 반영되지 않음. → **홈 시간 기반 revalidate(9.4, 5~10분)**에 기대거나, 예약 발행 스케줄러(12.5)가 경계 시각에 캐시 무효화하거나, 배너 노출 판정만 **요청 시점(서버)·클라이언트**에서 처리. 분 단위 지연 허용 가능하면 시간 기반 revalidate로 충분.
- **SEO 링크 정책**: 유료·제휴 배너 링크는 기본 `rel="sponsored nofollow"` 권장(Google 정책 부합) → `nofollow` 토글 ON이 기본. 신뢰할 수 있는 제휴처에 백링크(링크 주스)를 넘기려면 끌 수 있음. `newtab` ON이면 `target="_blank"`.
- 배너 이미지는 에디터 이미지와 동일하게 업로드·검증·최적화(10.2) 경로를 타며 alt 필수.

### 12.8 테마 스튜디오 (사이트 전체 톤 조절)

코드 수정 없이 **공개 사이트 전체 색/모양/글꼴을 조절**하는 화면(`reference/admin/theme.html`). 좌측 컨트롤 + 우측 실시간 미리보기(홈/기사 상세/카드 그리드 × 라이트·다크) 2단 구성.

**설정 항목 (`theme_config`):**

| 항목 | 값 | 비고 |
|---|---|---|
| `preset` | 프리셋 6종(클래식 앰버/미드나잇 블루/포레스트/로즈 매거진/모노크롬/선셋 코랄) | 한 번에 전체 톤 적용, 이후 세부 조정 |
| `accent` | 강조색(oklch) | 큐레이션 9색 + 커스텀 컬러피커 |
| `tone` | 배경 톤(warm/neutral/cool) | 중성색 색조(hue)·미세 채도 |
| `radius` | 모서리 둥글기(0/8/14/20px) | — |
| `font` | 본문 글꼴(pretendard/system/serif) | — |
| `mode` | 미리보기 라이트/다크 | 공개 사이트는 사용자 토글(테마는 양쪽 톤 모두 파생) |
| `catColors` | 카테고리별 색(oklch) | 12색 팔레트에서 선택. **'리뷰'는 카테고리가 아니라 type(X-32)** — 색 패널에서 제외, 리뷰 타입 칩·배지는 **accent 고정** |

**동작:**
- `accent`+`tone`+`radius`+`font`로부터 **전체 CSS 토큰을 파생**(`buildTokens`): `--accent`·`--bg`·`--surface`·`--border`·`--text` 등을 oklch + `color-mix`로 라이트/다크 양쪽 생성. 글자색 대비(`--on-accent`)는 휘도 계산으로 흑/백 자동 결정.
- 카테고리 색은 **카테고리 관리(12.4)의 `category.color`와 동일 소스** — 테마 스튜디오에서 편집하면 그 값이 반영됨(카테고리 추가 시 색 설정 행 자동 증가).
- 저장 모델: `theme_config`(`site_setting` JSON)로 저장 → `PUT /api/admin/theme`. 프로토타입은 `localStorage('wowadmin-theme-config')` 임시 저장, **실제 구현은 API 저장 + 적용 시 사이트 전체 캐시 무효화(9.2·9.4)**.
- 공개 사이트는 `theme_config`에서 파생한 CSS 변수를 `<head>`/루트에 주입 → `style.css`의 토큰을 덮어써 전 페이지에 일괄 반영. "변경사항 적용" 전까지 dirty 표시, "되돌리기"로 복원.

> `style.css`가 이미 oklch CSS 변수 토큰 기반이라(9장·1장), 테마 스튜디오는 그 변수값만 바꿔 끼우는 구조 — 마크업 변경 없음.

---

## 13. 진행 순서

1. **모노레포 스캐폴딩** (`frontend/`, `backend/`, `docker-compose`: Postgres)
2. **DB 스키마 + Flyway + 시드**(레퍼런스 더미 데이터 + **첫 SUPER_ADMIN 계정 시드**)
3. **공개 읽기 API**(목록·상세·카테고리·랭킹)
4. **Next.js 마크업 이식 + style.css 적용** → API 연동 (홈 → 카테고리 → 기사 → 리뷰)
5. **SEO**(메타/JSON-LD/sitemap/RSS) + 테마 토글
6. **검색·랭킹**
7. **관리자 인증(OTP 포함) + 글쓰기 UI/API**
8. **관리자 구조/설정**(카테고리·태그·계정·사이트 설정) + **홈 빌더**·**테마 스튜디오**(`home_layout`·`theme_config` + 공개 사이트 반영)

---

## 14. TODO / 보류

이번 범위에서 제외하고 추후 검토할 항목.

### 뉴스레터
- 레퍼런스에 구독 폼이 있으나 **이번 구현 범위에서 제외**.
- 발송에는 메일 인프라가 필요(자체 SMTP 운영은 비추 — 도메인 평판/SPF·DKIM·DMARC 부담).
- 추후 도입 시: 구독자 수집(`newsletter_subscriber` 테이블 + `POST /api/newsletter`)을 먼저 붙이고, 발송은 **ESP 연동**(Amazon SES / Resend / Stibee 등 후보)으로 분리 진행.
- 현재 프론트의 구독 폼 UI는 **비활성 또는 노출 제거** 처리.

### 댓글
- MVP **제외**(매거진형이라 없어도 성립, 모더레이션 부담↑).
- 추후 필요 시 자체 구현보다 **Giscus(GitHub 기반·무료)** 또는 Disqus를 글 하단에 임베드하는 방식 권장.

### 광고 (AdSense / Taboola)
- 외부 승인·게재 코드가 있어야 하므로 **나중에 연동**.
- 레퍼런스의 광고 슬롯 마크업(`.ad-*`, Taboola 영역)은 **자리만 유지**.
- 실제 코드는 `site_setting`(사이트 설정)의 스크립트 주입 기능으로 코드 수정 없이 삽입 예정.
- **단, 직접 판매 배너(홈 빌더 `ad` 블록, 12.7)는 외부 승인이 불필요 → 이번 범위에 포함**(운영자가 수주한 배너 이미지·링크·게재 기간을 직접 관리). AdSense 자동광고/Taboola만 추후 연동 대상.

**AdSense 작동 흐름 / 전제 (연동 시 체크리스트):**
1. **가입 + 사이트 등록 + 소유 확인** — 소유 확인 메타태그/파일은 `site_setting`으로 주입.
2. **심사 승인 필요** — 태그만 넣는다고 바로 노출 안 됨. 콘텐츠 충분·정책 준수해야 승인(며칠~몇 주).
3. **개인정보처리방침 필수** — 쿠키·광고 명시한 정책 페이지가 승인 사실상 전제 → 11장 법적 페이지가 충족.
4. **`ads.txt`** — 사이트 루트(`/ads.txt`)에 퍼블리셔 인증 파일 서빙 필요(Next.js route handler 또는 nginx). 수익 정상화에 중요.

**광고 삽입 방식 2가지:**
| 방식 | 동작 | 우리 구조 매핑 |
|---|---|---|
| 자동 광고(Auto ads) | `<head>` 스크립트 1개 → 구글이 위치·개수 자동 배치, 대시보드에서 조정 | `site_setting` 스크립트 주입만으로 가능(위치 통제 약함) |
| 수동 광고 단위(Ad units) | 단위별 코드(`<ins class="adsbygoogle">`)를 원하는 자리에 삽입 | 레퍼런스 `.ad-leaderboard`/`.ad-inline`/`.ad-halfpage`/`.ad-skyscraper`(좌측 레일) 슬롯 컴포넌트에 매핑(디자인 통일 유리) |

### 검색 고도화
- 현재 DB `ILIKE` + 태그로 충분. 트래픽·콘텐츠 증가 시 Meilisearch 등 검토.

### 백업 고도화
- 현재 범위는 **DB `pg_dump`만**(10.3).
- 추후: **이미지 디렉터리 백업** + **오프사이트 보관**(외장 디스크 / 클라우드 등 위치 미정) + 백업 자동화·보존주기·복구 리허설.

### 배포 자동화
- 현재 **수동 배포**(git pull + docker compose). 추후 CI/CD·무중단 배포·롤백 자동화 검토.

### 미디어 라이브러리
- 현재 이미지는 **글 종속**(12.6). 재사용 빈도 늘면 업로드 이미지 모아보는 미디어 라이브러리 검토.
