# API 명세서 — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (6장 API 설계 / 4장 인증 / 7장 발행·조회수 / 9.2 캐시 무효화)
> 데이터 정합 기준: [`data-model.md`](./data-model.md) — **모든 DTO 필드는 데이터 모델의 컬럼·타입·enum·JSONB 스키마와 일치**한다.
> 대상 백엔드: **Spring Boot WebFlux + R2DBC**, 프론트 BFF: **Next.js(App Router)**. 인증: **Spring Security Reactive + JWT(httpOnly 쿠키)**.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.4 (검수 보완 X-14~X-33 반영) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | `data-model.md`(5장), `security-spec.md`(4·10장 — rate limit·CSRF·살균 상세), `seo-rendering.md`(7·8·9장 — revalidate·purge 매트릭스), `screen-spec.md`(3·12장) |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.4 | 2026-06-12 | X-32(리뷰=타입): `/reviews` 허브의 type=REVIEW 목록 사용·`sort=rating` 2차 정렬 명시 + X-33(REVIEW→ARTICLE 저장 시 review_detail 삭제) | — |
| v0.3 | 2026-06-12 | 검수 B·C항(X-22~X-26) — `Category` DTO에 `description`·`subTags` 추가, settings 스키마 보완(verification 배열형·excludeAdmin·adsenseCode), 업로드 저장 포맷 정책(자동 WebP 고정·애니 GIF 원본) 명시 | — |
| v0.2 | 2026-06-12 | 검수 A항 보완(X-14~X-21) — 관리자 글 GET(목록·단건)·프리뷰 토큰(발급/조회)·redirect 조회·공개 태그·`sort=rating`·본인 계정(me)·OTP 재설정 신설, 복제/일괄·대시보드 delta 정책 명시 | — |
| v0.1 | 2026-06-12 | 초안 — base_concept 6장 기반 공통 규약·DTO·인증·공개·관리 API 전체 명세 | — |

---

## 1. 개요 & 공통 규약

### 1.1 Base URL & 프록시

- 백엔드 API는 전부 **`/api`** 프리픽스. 프론트(Next.js)와 **동일 도메인**에서 **nginx 경로 프록시**로 서빙(base_concept 11장 토폴로지).
  - `/` → Next.js(SSR/ISR), `/api/*` → Spring WebFlux, `/uploads/*` → nginx 정적 이미지.
- 동일 도메인이므로 브라우저↔API는 **CORS 무관**(쿠키 `SameSite=Strict` 사용 가능). 서버 컴포넌트 fetch도 내부 호출.
- 클라이언트 직접 호출 대상은 **조회수 위젯**(`POST /api/posts/{slug}/view`)과 **관리자 SPA**(`/api/admin/**`)이며, 나머지 공개 GET은 주로 Next.js 서버 컴포넌트가 호출(ISR 캐시).

### 1.2 인증 개요 (4장)

| 항목 | 정책 |
|---|---|
| 방식 | **2단계 로그인**: ① 아이디·비번 → OTP 대기 토큰, ② TOTP(6자리) → JWT 발급. **모든 계정 OTP 필수**. |
| 토큰 저장 | Access·Refresh **모두 httpOnly 쿠키**(JS 접근 차단, XSS 탈취 방지). |
| 쿠키 속성 | `HttpOnly` + `Secure` + `SameSite=Strict`(동일 도메인이라 가능 → CSRF 1차 방어). |
| Access 수명 | 15~30분. 쿠키명 `access_token`, `Path=/api`. |
| Refresh 수명 | 7~14일. 쿠키명 `refresh_token`, **`Path=/api/admin/auth/refresh`**(재발급 요청에만 전송). **회전(rotation)** + 재발급 시 기존 무효화. |
| 서버 측 무효화 | refresh는 `admin_refresh_token` 테이블에 **해시만** 저장, 로그아웃·탈취 시 `revoked_at` 기록(data-model 4.7). |
| 권한 | 공개 GET = **무인증**. `/api/admin/**` = **인증 필요**. 일부는 **SUPER_ADMIN 전용**(아래 각 엔드포인트 표기). 글 CRUD는 **EDITOR 이상**. |
| 공개 사이트 | 회원·로그인 개념 없음(순수 읽기 블로그). |

> Next.js `/admin` middleware는 쿠키 존재/서명만 1차 확인하고, 정밀 검증은 백엔드가 수행(base_concept 3·4장).

### 1.3 인증·권한 구간 요약

| 구간 | 인증 | 최소 권한 |
|---|---|---|
| `GET /api/posts*`, `/api/categories`, `/api/tags`, `/api/search`, `/api/home-layout`, `/api/theme`, `/api/redirects/{oldSlug}` | 무인증 | — |
| `POST /api/posts/{slug}/view` · `GET /api/posts/preview/{token}`(유효 토큰 자체가 자격, X-16) | 무인증 | — |
| `POST /api/admin/auth/*` | 무인증(로그인 플로우 자체) | — |
| `GET/POST/PUT/DELETE /api/admin/posts*`(목록·단건·프리뷰 토큰 포함), `POST /api/admin/upload`, `GET/PUT /api/admin/me*` | 인증 | **EDITOR** |
| `/api/admin/users`, `/categories`, `/tags`, `/settings`, `/home-layout`, `/theme` | 인증 | **SUPER_ADMIN** |

### 1.4 에러 응답 포맷

모든 에러는 아래 **단일 포맷** + 적절한 HTTP status로 응답한다.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "입력값을 확인해 주세요.",
    "fields": {
      "title": "필수 항목입니다.",
      "overall_score": "0 이상 5 이하여야 합니다."
    }
  }
}
```

- `code`: `UPPER_SNAKE` 기계 식별자(아래 표준 코드표).
- `message`: 사람이 읽는 한국어 메시지(UI 노출 가능).
- `fields`: (선택) 필드 단위 검증 사유. 검증 실패가 아니면 생략.

#### 표준 에러코드표

| code | HTTP | 의미 / 발생 상황 |
|---|---|---|
| `VALIDATION_FAILED` | 422 | 본문/파라미터 검증 실패(필드 사유 포함) |
| `BAD_REQUEST` | 400 | 형식 오류(JSON 파싱 실패, 잘못된 enum 값 등) |
| `UNAUTHENTICATED` | 401 | 인증 토큰 없음/만료/위조 |
| `OTP_REQUIRED` | 401 | 1차 인증 통과 후 OTP 검증 미완(2차 필요) |
| `OTP_INVALID` | 401 | TOTP 코드 불일치/만료 |
| `FORBIDDEN` | 403 | 인증됐으나 권한 부족(EDITOR가 SUPER_ADMIN 자원 접근 등) |
| `CSRF_FAILED` | 403 | 상태변경 요청에 CSRF 토큰 누락/불일치 |
| `POST_NOT_FOUND` | 404 | slug/id에 해당하는 글 없음 |
| `RESOURCE_NOT_FOUND` | 404 | 카테고리·태그·사용자 등 일반 리소스 없음 |
| `CONFLICT` | 409 | slug/username/tag 이름 중복, refresh 토큰 재사용 감지 |
| `PAYLOAD_TOO_LARGE` | 413 | 업로드 용량 초과(예: 10MB) |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | 허용 외 이미지 포맷/Content-Type |
| `RATE_LIMITED` | 429 | 로그인·OTP·view 등 rate limit 초과(`Retry-After` 헤더 동반) |
| `INTERNAL_ERROR` | 500 | 서버 내부 오류 |

### 1.5 상태코드 규약

| status | 사용처 |
|---|---|
| `200 OK` | 조회 성공, 본문 동반 갱신 성공(PUT) |
| `201 Created` | 리소스 생성(POST 글/카테고리/태그/사용자), `Location` 헤더 동반 |
| `204 No Content` | 본문 없는 성공(DELETE, logout) |
| `301 Moved Permanently` | slug 변경 글의 옛 URL → 현재 URL(프론트 라우팅 단에서 처리, `post_redirect` 기반) |
| `400 Bad Request` | 형식 오류 |
| `401 Unauthorized` | 미인증·OTP 미완·OTP 오류 |
| `403 Forbidden` | 권한 부족·CSRF 실패 |
| `404 Not Found` | 리소스 없음 |
| `409 Conflict` | 중복·충돌 |
| `422 Unprocessable Entity` | 검증 실패 |
| `429 Too Many Requests` | rate limit |
| `500 Internal Server Error` | 서버 오류 |

### 1.6 페이징 규약

- 요청 쿼리: **`?page`(0-base)** `&size`(기본 20, 최대 50 권장).
- 응답 래퍼:

```json
{
  "content": [ /* 항목 배열 */ ],
  "page": 0,
  "size": 20,
  "totalElements": 137,
  "totalPages": 7
}
```

- 정렬은 엔드포인트별 `sort` 파라미터로 제어(아래 명세). 데이터 모델의 인덱스(`post_pub_idx` 등, data-model 8장)와 정합.

### 1.7 날짜·시간 규약

- 모든 타임스탬프는 **ISO-8601 UTC**로 송수신: `2026-06-12T03:00:00Z`.
- DB는 `TIMESTAMPTZ`(UTC 저장), **표시·예약발행 KST 변환은 프론트/도메인 책임**(data-model 2장).
- 예약 발행(`published_at` 미래값)도 UTC로 전달, 도래 판정은 서버.

### 1.8 공통 헤더

| 헤더 | 적용 | 비고 |
|---|---|---|
| `Content-Type: application/json` | 모든 JSON 요청/응답 | 업로드만 `multipart/form-data` |
| `Cache-Control` | 공개 GET 응답 | 상위 캐시(Cloudflare·ISR) 활용용. `/api/admin/**`·조회수는 `no-store`(9장) |
| `X-CSRF-Token` | 관리 상태변경 요청 | double-submit, 상세는 security-spec |
| `Retry-After` | 429 응답 | 재시도 권장 초 |
| `Location` | 201 응답 | 생성된 리소스 경로 |

---

## 2. 공통 DTO 스키마

> 필드명은 **API 응답 표기(camelCase)** 기준. 괄호 안 `data-model 매핑`은 DB 컬럼(snake_case). 민감 필드(`password_hash`·`otp_secret`)는 **모든 응답 DTO에서 제외**.

### 2.1 `PostSummary` (목록 카드용)

목록·피드·그리드·검색·랭킹·관련기사 카드에 공통 사용.

| 필드 | 타입 | 필수 | data-model 매핑 | 설명 |
|---|---|---|---|---|
| `id` | number | ✅ | `post.id` | |
| `slug` | string | ✅ | `post.slug` | URL(한글, 디코딩 상태) |
| `type` | `"ARTICLE"\|"REVIEW"` | ✅ | `post.type` | |
| `title` | string | ✅ | `post.title` | 표시 제목 |
| `dek` | string\|null | ⬜ | `post.dek` | 카드 발췌 |
| `category` | `Category` | ✅ | `post.category_id`→category | 칩 표시(색 포함) |
| `coverImage` | string\|null | ⬜ | `post.cover_image` | 미지정 시 프론트 폴백(정책 A) |
| `coverImageAlt` | string\|null | ⬜ | `post.cover_image_alt` | |
| `readMinutes` | number\|null | ⬜ | `post.read_minutes` | |
| `viewCount` | number | ✅ | `post.view_count`(+버퍼) | 표시값은 버퍼 가산(7.4) |
| `publishedAt` | string(ISO)\|null | ⬜ | `post.published_at` | |
| `overallScore` | number\|null | ⬜ | `review_detail.overall_score` | `type=REVIEW`일 때만(별점 표시) |

> `PostSummary`는 본문(`body`)·SEO 필드를 포함하지 않는다(목록 경량화).

### 2.2 `PostDetail` (상세, type 분기)

`GET /api/posts/{slug}` 응답. `type=REVIEW`이면 `review` 객체 포함.

| 필드 | 타입 | 필수 | data-model 매핑 | 설명 |
|---|---|---|---|---|
| `id` | number | ✅ | `post.id` | |
| `slug` | string | ✅ | `post.slug` | |
| `type` | `"ARTICLE"\|"REVIEW"` | ✅ | `post.type` | 렌더 분기 |
| `status` | `"DRAFT"\|"PUBLISHED"` | ✅ | `post.status` | 공개 응답은 PUBLISHED만(프리뷰 예외) |
| `layout` | `"STANDARD"\|"SINGLE"` | ✅ | `post.layout` | 레이아웃 분기(5장) |
| `title` | string | ✅ | `post.title` | |
| `dek` | string\|null | ⬜ | `post.dek` | |
| `body` | string(HTML) | ✅ | `post.body` | **살균된** TipTap HTML(10.1) |
| `coverImage` | string\|null | ⬜ | `post.cover_image` | |
| `coverImageAlt` | string\|null | ⬜ | `post.cover_image_alt` | |
| `category` | `Category` | ✅ | `post.category_id` | |
| `tags` | `Tag[]` | ✅ | post_tag→tag | 빈 배열 가능 |
| `author` | `AuthorPublic` | ✅ | `post.author_id` | 아래 2.2.1 |
| `readMinutes` | number\|null | ⬜ | `post.read_minutes` | |
| `viewCount` | number | ✅ | `post.view_count` | 상세는 **조회수 제외 캐시**(7.5) — 위젯이 별도 fetch. 본 필드는 영속분 스냅샷 |
| `publishedAt` | string(ISO)\|null | ⬜ | `post.published_at` | |
| `updatedAt` | string(ISO) | ✅ | `post.updated_at` | JSON-LD dateModified |
| `metaTitle` | string\|null | ⬜ | `post.meta_title` | 미입력 시 프론트가 `title` 폴백 |
| `metaDescription` | string\|null | ⬜ | `post.meta_description` | 미입력 시 `dek` 폴백 |
| `ogImage` | string\|null | ⬜ | `post.og_image` | 미입력 시 `coverImage` 폴백 |
| `canonicalUrl` | string\|null | ⬜ | `post.canonical_url` | |
| `robotsIndex` | boolean | ✅ | `post.robots_index` | DRAFT는 응답 단에서 false 강제 |
| `review` | `ReviewDetail`\|null | 조건부 | review_detail | `type=REVIEW`일 때 필수, 아니면 null/생략 |

#### 2.2.1 `AuthorPublic` (작성자 공개 프로필)

`admin_user`에서 **민감 필드 제외**, 글 표시용만.

| 필드 | 타입 | 필수 | data-model 매핑 |
|---|---|---|---|
| `id` | number | ✅ | `admin_user.id` |
| `displayName` | string | ✅ | `admin_user.display_name` |
| `bio` | string\|null | ⬜ | `admin_user.bio` |
| `avatar` | string\|null | ⬜ | `admin_user.avatar` |

### 2.3 `ReviewDetail` (JSONB 구조 포함)

`review_detail` 1:1. JSONB 스키마는 data-model 6.1~6.4와 **정확히 일치**.

| 필드 | 타입 | 필수 | data-model 매핑 | 설명 |
|---|---|---|---|---|
| `overallScore` | number(0~5, 0.5 단위) | ✅ | `overall_score` | JSON-LD ratingValue, bestRating=5 |
| `subjectName` | string\|null | ⬜ | `subject_name` | 리뷰 대상 제품명. JSON-LD `Review.itemReviewed.name`(별점 리치결과 필수 요건). 미입력 시 `title` 폴백(data-model 4.4) |
| `verdictTitle` | string\|null | ⬜ | `verdict_title` | 총평 제목(D-1 확정 — verdict 컬럼) |
| `verdictSummary` | string\|null | ⬜ | `verdict_summary` | 총평 요약 |
| `scoreBars` | `ScoreBar[]` | ✅ | `score_bars` | 기본 `[]` |
| `pros` | string[] | ✅ | `pros` | 기본 `[]` |
| `cons` | string[] | ✅ | `cons` | 기본 `[]` |
| `quickSpecs` | `KeyValue[]` | ✅ | `quick_specs` | 보통 4개 |
| `specTable` | `SpecGroup[]` | ✅ | `spec_table` | 그룹→행 2단 |

```json
{
  "overallScore": 4.5,
  "subjectName": "테슬라 모델 Y 주니퍼",
  "verdictTitle": "완성도를 끌어올린 베스트셀러",
  "verdictSummary": "대대적 변화는 아니지만 가장 거슬리던 단점을 정확히 손봤다.",
  "scoreBars": [
    { "label": "주행 성능", "score": 4.5 },
    { "label": "실내·정숙성", "score": 4.6 }
  ],
  "pros": ["한층 조용해진 실내", "부드러운 승차감"],
  "cons": ["방향지시등 버튼이 스티어링 휠로 이동"],
  "quickSpecs": [
    { "label": "가격", "value": "5,499만원~" },
    { "label": "주행거리", "value": "511 km" }
  ],
  "specTable": [
    {
      "group": "파워트레인",
      "rows": [{ "label": "구동방식", "value": "듀얼모터 AWD" }]
    }
  ]
}
```

- `ScoreBar`: `{ "label": string, "score": number(0~5, 0.5 단위) }`
- `KeyValue`: `{ "label": string, "value": string }`
- `SpecGroup`: `{ "group": string, "rows": KeyValue[] }` (그룹 없으면 `group: ""`)
- 막대 width(%)는 `score/5*100`으로 **프론트 파생**(저장 안 함, data-model 6.1).
- 점수 입력 단위는 **0.5**(별점 ★ 반칸 직관성, screen-spec 5.4.2). 저장 타입 `numeric(2,1)`은 그대로(0.5 표현 가능).

### 2.4 `Category`

| 필드 | 타입 | 필수 | data-model 매핑 | 설명 |
|---|---|---|---|---|
| `id` | number | ✅ | `category.id` | |
| `slug` | string | ✅ | `category.slug` | |
| `name` | string | ✅ | `category.name` | |
| `color` | string(oklch) | ✅ | `category.color` | 칩·테마 색 |
| `sortOrder` | number | ✅ | `category.sort_order` | 정렬 |
| `description` | string\|null | ⬜ | `category.description` | 카테고리 히어로 설명(X-22) — 미입력 시 프론트 기본문 폴백 |
| `subTags` | string[] | ✅ | `category.sub_tags` | 서브탭 큐레이션 태그 slug(X-23, data-model 6.8), 기본 `[]` |

### 2.5 `Tag`

| 필드 | 타입 | 필수 | data-model 매핑 |
|---|---|---|---|
| `id` | number | ✅ | `tag.id` |
| `slug` | string | ✅ | `tag.slug` |
| `name` | string | ✅ | `tag.name` |

### 2.6 `HomeLayout`

`site_setting[home_layout]`의 블록 배열(data-model 6.6). 응답은 `{ "blocks": [...] }` 래퍼.

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `blocks` | `HomeBlock[]` | ✅ | 순서 = 노출 순서 |

`HomeBlock`: `{ "type": string, "enabled": boolean, "opts": object }`
- `type` ∈ `hero \| feed \| grid \| category \| ranking \| ad \| newsletter` (블록 7종).
- `opts` 필드는 type별로 상이(data-model 6.6 표 참조). 공개 응답은 `enabled=false` 블록 및 `ad` 기간 밖 블록을 **포함하되 클라이언트/서버 렌더에서 판정**하거나, 정책에 따라 필터링(미결 Q-API-3).

```json
{
  "blocks": [
    { "type": "hero", "enabled": true, "opts": { "title": "헤드라인", "source": "auto" } },
    { "type": "feed", "enabled": true, "opts": { "title": "최신 소식", "sort": "latest", "category": null, "count": 6, "inAd": true } },
    { "type": "ranking", "enabled": true, "opts": { "title": "많이 본", "count": 10 } }
  ]
}
```

### 2.7 `ThemeConfig`

`site_setting[theme_config]`(data-model 6.7). 공개 렌더용 토큰.

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `preset` | enum 6종 | ✅ | `classic-amber\|midnight-blue\|forest\|rose-magazine\|monochrome\|sunset-coral` |
| `accent` | string(oklch) | ✅ | 강조색 |
| `tone` | `warm\|neutral\|cool` | ✅ | 배경톤 |
| `radius` | `0\|8\|14\|20` | ✅ | px |
| `font` | `pretendard\|system\|serif` | ✅ | |
| `mode` | `light\|dark` | ✅ | 미리보기용(공개는 사용자 토글) |
| `catColors` | `{ [slug]: oklch }` | ✅ | **`category.color`가 단일 소스(X-2/D-4 확정)**. `theme_config`에는 영속 안 함 — GET은 `category.color`에서 조립, PUT은 `category.color`로 write-through(단방향) |

### 2.8 `AdminUser` (관리 응답, 민감필드 제외)

`/api/admin/users` 응답. **`password_hash`·`otp_secret` 절대 미포함**(data-model 4.2 보안).

| 필드 | 타입 | 필수 | data-model 매핑 | 설명 |
|---|---|---|---|---|
| `id` | number | ✅ | `admin_user.id` | |
| `username` | string | ✅ | `admin_user.username` | |
| `role` | `"SUPER_ADMIN"\|"EDITOR"` | ✅ | `admin_user.role` | |
| `displayName` | string | ✅ | `admin_user.display_name` | |
| `bio` | string\|null | ⬜ | `admin_user.bio` | |
| `avatar` | string\|null | ⬜ | `admin_user.avatar` | |
| `otpEnabled` | boolean | ✅ | `admin_user.otp_enabled` | OTP 등록 완료 여부(시크릿 자체는 미노출) |
| `isActive` | boolean | ✅ | `admin_user.is_active` | 계정 활성 여부(X-1). `false`=비활성(로그인 거부). 하드삭제 대신 토글 |
| `createdAt` | string(ISO) | ✅ | `admin_user.created_at` | |
| `lastLoginAt` | string(ISO)\|null | ⬜ | `admin_user.last_login_at` | |

### 2.9 `AdminPostSummary` (관리자 목록용 — X-14)

`GET /api/admin/posts`(5.1.4) 응답 항목. `PostSummary`(2.1)에 관리 컬럼을 더한 형태(DRAFT·예약 포함).

| 필드 | 타입 | 필수 | data-model 매핑 | 설명 |
|---|---|---|---|---|
| (PostSummary 전 필드) | — | — | 2.1과 동일 | `viewCount`는 버퍼 가산 표시값(7.4) |
| `status` | `"DRAFT"\|"PUBLISHED"` | ✅ | `post.status` | 상태 배지(발행/임시) |
| `scheduled` | boolean | ✅ | 파생 | `status=DRAFT AND published_at > now()`(X-3/D-6) — 글 목록의 "예약" 배지 |
| `layout` | `"STANDARD"\|"SINGLE"` | ✅ | `post.layout` | "싱글" 레이아웃 배지 |
| `updatedAt` | string(ISO) | ✅ | `post.updated_at` | 작업 최신순 정렬·임시저장 목록 표시 |

---

## 3. 인증 API

> 모든 인증 엔드포인트는 `POST`, 무인증 접근(로그인 플로우 자체). 로그인·OTP는 **rate limit 적용**(7장). 쿠키 동작은 각 응답 `Set-Cookie`로 명시.

### 3.1 2단계 로그인 플로우 (sequenceDiagram)

```mermaid
sequenceDiagram
    participant U as 관리자(브라우저)
    participant N as Next.js /admin
    participant A as WebFlux /api/admin/auth
    participant DB as PostgreSQL

    U->>A: POST /login { username, password }
    A->>DB: username 조회 + BCrypt 검증 + is_active 확인
    alt 자격 OK & otp_enabled
        A-->>U: 200 + Set-Cookie: otp_pending (단기 OTP 대기 토큰) / { otpPending: true }
        U->>A: POST /otp { code } (+ otp_pending 쿠키)
        A->>DB: TOTP 검증 + refresh 저장(token_hash)
        A-->>U: 200 + Set-Cookie: access_token, refresh_token (otp_pending 삭제)
    else 자격 OK & !otp_enabled (최초)
        A-->>U: 200 + Set-Cookie: otp_pending / { otpPending: true, setupRequired: true }
        U->>A: POST /otp/setup (+ otp_pending 쿠키)
        A->>DB: otp_secret 생성(미확정) 
        A-->>U: 200 { secret, provisioningUri }
        U->>A: POST /otp { code } (+ otp_pending, 스캔 후 첫 코드로 확정)
        A->>DB: otp_enabled=true 확정 + refresh 저장
        A-->>U: 200 + Set-Cookie
    else 자격 실패 or 비활성
        A-->>U: 401 UNAUTHENTICATED
    end

    Note over U,A: 이후 access 만료 시
    U->>A: POST /refresh (refresh_token 쿠키, Path 스코프)
    A->>DB: token_hash 조회·회전(rotation)
    A-->>U: 200 + Set-Cookie: 새 access/refresh (기존 revoked)
```

### 3.2 `POST /api/admin/auth/login` — 1차 인증

- **권한**: 무인증.
- **설명**: 아이디·비밀번호 + `is_active` 검증 → 성공 시 **단기 OTP 대기 토큰**을 `otp_pending` httpOnly 쿠키로 발급. 이 단계에서는 Access/Refresh JWT 미발급.

Request Body:
```json
{ "username": "admin", "password": "••••••••" }
```

Response `200 OK` + 쿠키:
```
Set-Cookie: otp_pending=<단기토큰>; HttpOnly; Secure; SameSite=Strict; Path=/api/admin/auth; Max-Age=300
```
```json
{ "otpPending": true, "setupRequired": false }
```
- **OTP 대기 토큰은 `otp_pending` httpOnly 쿠키로 전달**(JS 미접근, ~5분, security-spec §3.3 정합). 이후 `/otp`·`/otp/setup`은 이 쿠키를 자동 전송 — 요청 body에 토큰 미포함.
- `setupRequired=true`이면 OTP 미등록 계정 → 클라이언트는 `/otp/setup`을 먼저 호출.

에러 케이스:

| 상황 | code | HTTP |
|---|---|---|
| 아이디/비번 불일치 | `UNAUTHENTICATED` | 401 |
| 시도 과다 | `RATE_LIMITED` | 429 |
| 본문 누락 | `VALIDATION_FAILED` | 422 |

비고: 아이디 존재 여부를 메시지로 구분 노출 금지(열거 방지). rate limit·실패 로깅은 security-spec(10.4).

### 3.3 `POST /api/admin/auth/otp` — 2차 인증(JWT 발급)

- **권한**: 무인증(단, 유효한 `otp_pending` 쿠키 필요).
- **설명**: `otp_pending` 쿠키 + TOTP 6자리 검증 → **Access/Refresh JWT를 httpOnly 쿠키로 발급**. 최초 등록 계정은 이 호출로 `otp_enabled=true` 확정.

Request: `otp_pending` 쿠키 자동 전송. Body:
```json
{ "code": "123456" }
```

Response `200 OK` + 쿠키:
```
Set-Cookie: access_token=<jwt>; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=1800
Set-Cookie: refresh_token=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/admin/auth/refresh; Max-Age=1209600
```
```json
{ "user": { "id": 1, "username": "admin", "role": "SUPER_ADMIN", "displayName": "운영자", "otpEnabled": true } }
```
- 응답 body는 `AdminUser`(민감필드 제외) 요약. `last_login_at` 갱신.

에러 케이스:

| 상황 | code | HTTP |
|---|---|---|
| 코드 불일치/만료 | `OTP_INVALID` | 401 |
| `otp_pending` 쿠키 만료·위조 | `OTP_REQUIRED` | 401 |
| 시도 과다 | `RATE_LIMITED` | 429 |

비고: TOTP는 RFC 6238, ±1 윈도우 허용 최소화. refresh는 `admin_refresh_token`에 해시 저장(data-model 4.7). 발급 시 `otp_pending` 쿠키 삭제(Max-Age=0).

### 3.4 `POST /api/admin/auth/otp/setup` — OTP 최초 등록

- **권한**: 무인증(유효한 `otp_pending` 쿠키 필요, `setupRequired=true` 계정).
- **설명**: TOTP `secret`(base32) + **provisioning URI**(QR/수동입력용) 발급. 아직 `otp_enabled`는 false(확정은 `/otp`의 첫 코드 검증).

Request: `otp_pending` 쿠키 자동 전송. Body 없음.

Response `200 OK`:
```json
{
  "secret": "JBSWY3DPEHPK3PXP",
  "provisioningUri": "otpauth://totp/WowInfo:admin?secret=JBSWY3DPEHPK3PXP&issuer=WowInfo&algorithm=SHA1&digits=6&period=30"
}
```
- QR 스캔 불가 시 `secret` 문자열 직접 입력 대안 제공(base_concept 4장).

에러 케이스: `OTP_REQUIRED`(401, otp_pending 쿠키 무효), `CONFLICT`(409, 이미 등록 완료 계정), `RATE_LIMITED`(429).

비고: `otp_secret`은 확정 전 임시 보관(Q-API-1 확정 — 첫 코드 검증 시 `otp_enabled=true`). 응답에 secret을 1회 노출 후 재조회 불가.

### 3.5 `POST /api/admin/auth/refresh` — 토큰 재발급

- **권한**: 무인증(refresh 쿠키 필요). 이 엔드포인트만 refresh 쿠키 전송(`Path` 스코프).
- **설명**: refresh 토큰 검증·**회전** → 새 Access/Refresh 발급, 기존 refresh `revoked_at` 기록.

Request: body 없음. `refresh_token` 쿠키 자동 전송.

Response `200 OK` + 새 `Set-Cookie`(access·refresh 둘 다 갱신).

에러 케이스:

| 상황 | code | HTTP |
|---|---|---|
| refresh 없음/만료 | `UNAUTHENTICATED` | 401 |
| 이미 회전된 토큰 재사용(탈취 의심) | `CONFLICT` | 409 |

비고: 재사용 감지 시 해당 사용자 refresh 체인 전체 폐기(security-spec). 회전 체인은 `admin_refresh_token.replaced_by`.

### 3.6 `POST /api/admin/auth/logout` — 로그아웃

- **권한**: 인증.
- **설명**: 서버 측 refresh 폐기(`revoked_at`) + 쿠키 삭제.

Response `204 No Content` + 쿠키 만료:
```
Set-Cookie: access_token=; Max-Age=0; Path=/api
Set-Cookie: refresh_token=; Max-Age=0; Path=/api/admin/auth/refresh
```

비고: 멱등. 이미 만료/무효여도 204.

---

## 4. 공개 API (무인증)

> 전부 `GET`(view만 `POST`). 응답에 `Cache-Control` 부여(Cloudflare·ISR 활용). **DRAFT는 공개 응답에서 제외**(프리뷰 토큰 경로 예외, 미결 Q-API-2).

### 4.1 `GET /api/posts` — 글 목록

- **권한**: 무인증. **설명**: 발행글 목록(페이징·필터·정렬). 응답 항목은 `PostSummary`.

Query 파라미터:

| 파라미터 | 타입 | 기본 | 설명 |
|---|---|---|---|
| `category` | string(slug) | — | 카테고리 필터 |
| `type` | `ARTICLE\|REVIEW` | — | 글 종류 필터 |
| `tag` | string(slug) | — | 태그 필터 |
| `page` | int(0-base) | 0 | |
| `size` | int | 20 | 최대 50 |
| `sort` | `latest\|popular\|title\|rating` | `latest` | `latest`=published_at DESC, `popular`=view_count DESC, `title`=가나다, `rating`=리뷰 평점순(`review_detail.overall_score` DESC — **`type=REVIEW`와 함께만 허용**, X-18. "평점 높은 리뷰" 위젯용) |

Response `200 OK`(페이징 래퍼 + `PostSummary[]`):
```json
{
  "content": [
    {
      "id": 12, "slug": "현대차-아이오닉-9-공개", "type": "ARTICLE",
      "title": "현대차, 대형 전기 SUV '아이오닉 9' 공개", "dek": "3열 7인승 플래그십 EV…",
      "category": { "id": 1, "slug": "car", "name": "자동차", "color": "oklch(0.62 0.15 250)", "sortOrder": 1 },
      "coverImage": "/uploads/ioniq9-cover.webp", "coverImageAlt": "아이오닉 9 전측면",
      "readMinutes": 4, "viewCount": 1820, "publishedAt": "2026-06-10T01:00:00Z", "overallScore": null
    }
  ],
  "page": 0, "size": 20, "totalElements": 137, "totalPages": 7
}
```

에러: `VALIDATION_FAILED`(422, 잘못된 `sort`/`type` 값 · `sort=rating`을 `type=REVIEW` 없이 사용). 존재하지 않는 category/tag slug 필터는 **빈 목록 200**(Q-API-4 확정 (b) — 목록은 빈 결과, 상세는 404).

비고: ISR 캐시 대상. `latest` 정렬은 `post_pub_idx`, `popular`는 `post_rank_idx` 사용(data-model 8.1). **리뷰 허브 `/reviews`(X-32)**는 본 API의 `type=REVIEW` 목록을 사용(카테고리 필터·`sort=rating` 조합). `sort=rating` 동점 시 2차 정렬은 `published_at DESC`.

### 4.2 `GET /api/posts/{slug}` — 글 상세

- **권한**: 무인증. **설명**: 단일 글 상세(`PostDetail`). **조회수는 제외 캐시**(ISR 대상, 7.5) — 숫자는 view 위젯이 별도 fetch.

Path: `slug`(string, 한글 디코딩 상태).

Response `200 OK`: `PostDetail`(2.2). `type=REVIEW`이면 `review` 포함:
```json
{
  "id": 30, "slug": "테슬라-모델y-주니퍼-시승기", "type": "REVIEW",
  "status": "PUBLISHED", "layout": "STANDARD",
  "title": "테슬라 모델 Y 주니퍼 시승기", "body": "<p>…</p>",
  "category": { "id": 3, "slug": "review", "name": "리뷰", "color": "oklch(0.70 0.15 60)", "sortOrder": 3 },
  "tags": [{ "id": 5, "slug": "전기차", "name": "전기차" }],
  "author": { "id": 1, "displayName": "운영자", "bio": null, "avatar": null },
  "viewCount": 5120, "publishedAt": "2026-06-08T02:00:00Z", "updatedAt": "2026-06-08T02:00:00Z",
  "metaTitle": null, "metaDescription": null, "ogImage": null, "canonicalUrl": null, "robotsIndex": true,
  "review": { "overallScore": 4.5, "verdictTitle": "…", "scoreBars": [], "pros": [], "cons": [], "quickSpecs": [], "specTable": [] }
}
```

에러: `POST_NOT_FOUND`(404). 옛 slug 요청 시 백엔드는 404를 반환하고, **301 리다이렉트는 프론트 라우팅이 `post_redirect` 기반으로 수행**(또는 백엔드가 redirect 힌트 제공, 미결 Q-API-5).

비고: ISR 캐시 대상(상세 HTML). DRAFT는 미노출(프리뷰 경로 별도).

### 4.3 `POST /api/posts/{slug}/view` — 조회수 +1

- **권한**: 무인증. **설명**: 조회수를 **앱 메모리 버퍼에서 +1**(DB 미접근), **최신 표시값**(영속분+버퍼) 반환. 클라이언트(조회수 위젯)가 페이지 로드 시 호출(7.4·7.5).

Path: `slug`. Request body 없음.

Response `200 OK`:
```json
{ "slug": "테슬라-모델y-주니퍼-시승기", "viewCount": 5121 }
```

에러: `POST_NOT_FOUND`(404), `RATE_LIMITED`(429, 동일 방문자 짧은 디바운스 초과).

비고: **캐시 금지**(`Cache-Control: no-store`). 같은 방문자 중복은 쿠키/세션 디바운스(7.5). "조회수 변경 시 페이지 revalidate" 금지.

### 4.4 `GET /api/posts/ranking` — 인기 랭킹

- **권한**: 무인증. **설명**: 조회수 상위 글(`Postgres ORDER BY view_count`). 응답 `PostSummary[]`.

Query:

| 파라미터 | 타입 | 기본 | 설명 |
|---|---|---|---|
| `limit` | int | 10 | 1~12(홈 ranking 블록 범위) |
| `category` | string(slug) | — | (선택) 카테고리 한정 |

Response `200 OK`:
```json
{ "content": [ { "id": 30, "slug": "…", "title": "…", "viewCount": 5121, "type": "REVIEW", "category": { } } ] }
```

비고: 시간 기반 revalidate(5~10분) 권장(9.4). `post_rank_idx`(부분 인덱스) 사용.

### 4.5 `GET /api/categories` — 카테고리 목록

- **권한**: 무인증. **설명**: 전체 카테고리(`color` 포함), `sortOrder` 정렬. 응답 `Category[]`.

Response `200 OK`:
```json
{ "content": [
  { "id": 1, "slug": "car", "name": "자동차", "color": "oklch(0.62 0.15 250)", "sortOrder": 1 },
  { "id": 2, "slug": "it", "name": "IT·테크", "color": "oklch(0.64 0.16 160)", "sortOrder": 2 }
] }
```

비고: ISR 캐시. `ORDER BY sort_order, id`.

### 4.6 `GET /api/search` — 검색

- **권한**: 무인증. **설명**: 제목·본문 `ILIKE` + 태그 필터(최소 범위, base_concept 4장). 응답 `PostSummary[]`(페이징).

Query:

| 파라미터 | 타입 | 기본 | 설명 |
|---|---|---|---|
| `q` | string | — | 검색어(`title`·`body` ILIKE). `q`/`tag` 중 최소 하나 필수 |
| `tag` | string(slug) | — | 태그 필터 |
| `sort` | `relevance\|latest\|popular` | `relevance` | 정렬(screen-spec 4.5 결과 바). `relevance`=ILIKE 매칭도, `latest`=published_at DESC, `popular`=view_count DESC |
| `page` | int | 0 | |
| `size` | int | 20 | |

Response `200 OK`: 페이징 래퍼 + `PostSummary[]`.

에러: `VALIDATION_FAILED`(422, `q`·`tag` 모두 누락).

비고: **동적 렌더**(캐시 제외, 9.3). trigram GIN 인덱스 활용(data-model 8.2). PUBLISHED만 검색.

### 4.7 `GET /api/home-layout` — 홈 블록 구성

- **권한**: 무인증. **설명**: 홈 빌더 결과(`HomeLayout`, 공개 렌더용). ISR 캐시 대상.

Response `200 OK`: `HomeLayout`(2.6).

비고: `home_layout` 변경 시 on-demand revalidation(9.2·9.4)으로 갱신. `newsletter` 블록은 기본 비활성.

### 4.8 `GET /api/theme` — 사이트 테마

- **권한**: 무인증. **설명**: 공개 렌더용 테마 토큰(`ThemeConfig`).

Response `200 OK`: `ThemeConfig`(2.7).

비고: 테마 변경 시 **전 페이지에 영향** → 변경 시 사이트 전체 revalidate(9.2·9.4).

### 4.9 `GET /api/tags` — 공개 태그 목록 (인기 태그, X-17)

- **권한**: 무인증. **설명**: 홈·카테고리·검색 사이드바의 **인기 태그 클라우드** 데이터 소스. 인기 = **발행글(PUBLISHED) 연결 수** 기준.

Query:

| 파라미터 | 타입 | 기본 | 설명 |
|---|---|---|---|
| `sort` | `popular\|name` | `popular` | `popular`=발행글 연결 수 DESC, `name`=가나다 |
| `limit` | int | 20 | 최대 50 |

Response `200 OK`(`Tag`(2.5) + `postCount`):
```json
{ "content": [
  { "id": 5, "slug": "전기차", "name": "전기차", "postCount": 42 },
  { "id": 9, "slug": "테슬라", "name": "테슬라", "postCount": 17 }
] }
```

비고: ISR 캐시 대상 — 태그 분포는 글 발행/수정 시에만 변하므로 `posts` 태그 무효화(9.2)에 묶인다. `postCount`는 정렬 근거이며 화면 노출은 선택. **발행글 연결 0건 태그는 제외**(thin 태그 노출 방지).

### 4.10 `GET /api/redirects/{oldSlug}` — slug 리다이렉트 조회 (X-6/X-15)

- **권한**: 무인증. **설명**: 옛 slug → **현재 slug** 매핑 조회. **301 수행 주체는 프론트(Next.js)**(X-6 확정) — 글 상세 라우트가 404를 만났을 때만 본 API로 폴백 조회 후 301.

Path: `oldSlug`(string, 한글 디코딩 상태).

Response `200 OK`:
```json
{ "oldSlug": "옛-슬러그", "slug": "현재-슬러그" }
```

- `post_redirect.old_slug` → `post.slug` 조인 결과라 **체인 없이 항상 현재 slug**를 반환한다(slug가 여러 번 바뀌었어도 1회 요청으로 해소).
- 대상 글이 DRAFT(발행 취소)·삭제 상태면 404.

에러: `RESOURCE_NOT_FOUND`(404, 매핑 없음 — 프론트는 그대로 404 렌더).

비고: **글 상세 404 폴백 시에만 호출**(매 요청 아님). 매핑은 사실상 불변이라 `Cache-Control` 장기 캐시 허용 — slug 재변경 시 옛 URL purge가 글 무효화(6.1 매트릭스)에 포함된다.

### 4.11 `GET /api/posts/preview/{token}` — DRAFT 프리뷰 조회 (X-16)

- **권한**: 무인증 — **유효한 프리뷰 토큰 자체가 자격**. **설명**: 발행 전 글(DRAFT 포함)을 토큰으로 조회(base_concept 7.1.6, Q-API-2 확정). 토큰 발급은 5.1.6.

Path: `token` — 백엔드가 발급한 **HMAC 서명 토큰**(`postId`·`exp`를 `PREVIEW_SECRET`으로 서명, base64url). **stateless**(서버 저장 없음), 유효 **~30분**.

Response `200 OK`: `PostDetail`(2.2) — 공개 상세(4.2)와 동일 구조(렌더 코드 재사용), 단 **`robotsIndex`는 false 강제**(DRAFT noindex 규칙).

에러 케이스:

| 상황 | code | HTTP |
|---|---|---|
| 서명 불일치·만료 | `UNAUTHENTICATED` | 401 |
| 글 삭제됨 | `POST_NOT_FOUND` | 404 |

비고: `Cache-Control: no-store`. 프론트 `/preview/[token]` 라우트(no-store + noindex, seo-rendering 부록 A)가 서버 컴포넌트에서 본 API를 호출해 렌더. 토큰은 짧은 수명으로 폐기를 갈음(개별 revoke 없음).

---

## 5. 관리 API (인증)

> 전부 `/api/admin/**`(인증 필수). 상태변경(POST/PUT/DELETE)은 **CSRF 토큰 필요**(7장). 권한 부족 시 `FORBIDDEN`(403). 발행·홈레이아웃·테마 저장은 **revalidate + Cloudflare purge 동반**(9.2) — 각 비고에 명시.

### 5.1 글 관리 (EDITOR 이상)

#### 5.1.1 `POST /api/admin/posts` — 글 작성

- **권한**: 인증 / **EDITOR 이상**. **설명**: 글 생성(기사/리뷰). 본문 HTML은 **저장 전 살균**(10.1). `type=REVIEW`이면 `review` 동반.

Request Body(JSON 스키마, 입력 필드):

| 필드 | 타입 | 필수 | data-model 매핑 | 비고 |
|---|---|---|---|---|
| `type` | `ARTICLE\|REVIEW` | ✅ | `post.type` | |
| `slug` | string | ⬜ | `post.slug` | 미지정 시 title에서 자동생성+중복검사(`-2` suffix) |
| `categoryId` | number | ✅ | `post.category_id` | |
| `status` | `DRAFT\|PUBLISHED` | ⬜(기본 DRAFT) | `post.status` | |
| `layout` | `STANDARD\|SINGLE` | ⬜(기본 STANDARD) | `post.layout` | |
| `title` | string | ✅ | `post.title` | |
| `dek` | string | ⬜ | `post.dek` | |
| `body` | string(HTML) | ⬜(기본 "") | `post.body` | 살균 대상 |
| `coverImage` | string | ⬜ | `post.cover_image` | 업로드 경로 |
| `coverImageAlt` | string | ⬜ | `post.cover_image_alt` | |
| `tagIds` 또는 `tagNames` | number[]/string[] | ⬜ | post_tag | 이름은 즉석 생성 |
| `publishedAt` | string(ISO) | ⬜ | `post.published_at` | 미래값=예약(D-6 확정: status=DRAFT 유지, 스케줄러가 도래 시 PUBLISHED 전환) |
| `metaTitle` | string | ⬜ | `post.meta_title` | |
| `metaDescription` | string | ⬜ | `post.meta_description` | |
| `ogImage` | string | ⬜ | `post.og_image` | |
| `canonicalUrl` | string | ⬜ | `post.canonical_url` | |
| `robotsIndex` | boolean | ⬜(기본 true) | `post.robots_index` | DRAFT는 강제 noindex |
| `review` | `ReviewDetail`(입력형) | 조건부 | review_detail | `type=REVIEW` 필수 |

```json
{
  "type": "REVIEW", "categoryId": 3, "status": "PUBLISHED", "layout": "STANDARD",
  "title": "테슬라 모델 Y 주니퍼 시승기", "dek": "거슬리던 단점을 손봤다",
  "body": "<p>…</p>", "coverImage": "/uploads/modely.webp", "coverImageAlt": "모델 Y 측면",
  "tagNames": ["전기차", "시승기"], "publishedAt": "2026-06-08T02:00:00Z",
  "review": {
    "overallScore": 4.5, "subjectName": "테슬라 모델 Y 주니퍼", "verdictTitle": "완성도를 끌어올린 베스트셀러",
    "scoreBars": [{ "label": "주행 성능", "score": 4.5 }],
    "pros": ["조용한 실내"], "cons": ["계기판 부재"],
    "quickSpecs": [{ "label": "가격", "value": "5,499만원~" }],
    "specTable": [{ "group": "파워트레인", "rows": [{ "label": "구동", "value": "AWD" }] }]
  }
}
```

Response `201 Created` + `Location: /api/admin/posts/{id}`: 생성된 `PostDetail`.

에러 케이스:

| 상황 | code | HTTP |
|---|---|---|
| slug 중복 | `CONFLICT` | 409 |
| 검증 실패(필수 누락, `overallScore` 범위 등) | `VALIDATION_FAILED` | 422 |
| REVIEW인데 `review` 누락 | `VALIDATION_FAILED` | 422 |
| 권한 부족 | `FORBIDDEN` | 403 |
| 미인증 | `UNAUTHENTICATED` | 401 |

비고: `read_minutes` 자동 계산(7.3). **`status=PUBLISHED` 또는 예약 발행 시 캐시 무효화 동반**: `revalidateTag('posts')` + `revalidatePath('/', '/posts/[slug]', '/category/[slug]')` → Cloudflare purge(9.2). 본문 살균은 백엔드 권위 게이트(10.1).

#### 5.1.2 `PUT /api/admin/posts/{id}` — 글 수정

- **권한**: 인증 / **EDITOR 이상**. **설명**: 전체 갱신(작성과 동일 스키마). slug 변경 시 `post_redirect` 추가(301).

Path: `id`(number). Request Body: 5.1.1과 동일(전체).

Response `200 OK`: 갱신된 `PostDetail`. `updated_at` 갱신(애플리케이션 레벨, data-model C.2).

에러: `POST_NOT_FOUND`(404), `CONFLICT`(409, slug 중복), `VALIDATION_FAILED`(422), `FORBIDDEN`(403).

비고: **발행/수정 시 캐시 무효화 동반**(9.2). PUBLISHED slug 변경 시 옛 slug `post_redirect` 1행 추가. PUBLISHED→DRAFT(발행 취소) 시 공개 목록·sitemap 제외 + 캐시 무효화(data-model C.1). **type 전환(X-33)**: `REVIEW → ARTICLE`로 저장 시 `review_detail` 행 **삭제**(클라이언트는 저장 전 경고 모달 — screen-spec 5.4.1).

#### 5.1.3 `DELETE /api/admin/posts/{id}` — 글 삭제

- **권한**: 인증 / **EDITOR 이상**. **설명**: 하드 삭제. `review_detail`·`post_tag`·`post_redirect` CASCADE(data-model 부록 D).

Path: `id`. Response `204 No Content`.

에러: `POST_NOT_FOUND`(404), `FORBIDDEN`(403).

비고: **삭제 시 캐시 purge 동반**(9.2). SEO상 410 권장(프론트, data-model C.1).

#### 5.1.4 `GET /api/admin/posts` — 관리자 글 목록 (X-14)

- **권한**: 인증 / **EDITOR 이상**. **설명**: DRAFT·예약 포함 전체 글 목록(글 목록 화면·대시보드 최근/임시저장). 응답 항목은 `AdminPostSummary`(2.9).

Query 파라미터:

| 파라미터 | 타입 | 기본 | 설명 |
|---|---|---|---|
| `status` | `ALL\|PUBLISHED\|DRAFT\|SCHEDULED` | `ALL` | `SCHEDULED`는 **파생 필터** — `status=DRAFT AND published_at > now()`(X-3/D-6 예약 표현) |
| `type` | `ARTICLE\|REVIEW` | — | |
| `category` | string(slug) | — | |
| `q` | string | — | 제목 ILIKE 검색 |
| `sort` | `latest\|views\|title` | `latest` | `latest`=**updated_at DESC**(작업 최신순), `views`=view_count DESC |
| `page` / `size` | int | 0 / 20 | 1.6 페이징 규약 |

Response `200 OK`: 페이징 래퍼 + `AdminPostSummary[]`.

에러: `VALIDATION_FAILED`(422, 잘못된 enum 값), `UNAUTHENTICATED`(401), `FORBIDDEN`(403).

비고: `Cache-Control: no-store`. 대시보드 "최근 글"=`sort=latest`, "임시저장 목록"=`status=DRAFT`. 공개 목록(4.1)과 달리 **DRAFT 포함·`updated_at` 기준 정렬**.

#### 5.1.5 `GET /api/admin/posts/{id}` — 관리자 글 단건 (편집 로드, X-14)

- **권한**: 인증 / **EDITOR 이상**. **설명**: 에디터 편집 진입 시 로드. **status 무관 반환**(DRAFT 포함) — 공개 `GET /api/posts/{slug}`(4.2)는 DRAFT를 제외하므로 본 엔드포인트가 유일한 편집 로드 경로.

Path: `id`(number). Response `200 OK`: `PostDetail`(2.2, `type=REVIEW`면 `review` 포함).

에러: `POST_NOT_FOUND`(404), `FORBIDDEN`(403).

비고: `Cache-Control: no-store`. 복제(X-19)의 원본 조회로도 사용.

#### 5.1.6 `POST /api/admin/posts/{id}/preview-token` — 프리뷰 토큰 발급 (X-16)

- **권한**: 인증 / **EDITOR 이상**. **설명**: 에디터 "미리보기" 클릭 시 호출 — DRAFT 글의 단기 프리뷰 토큰을 발급한다. 조회는 4.11.

Request: body 없음.

Response `200 OK`:
```json
{ "token": "MzAuMTcxOTM5NDc2NC5o...", "expiresAt": "2026-06-12T04:30:00Z" }
```
- 클라이언트는 `{SITE_URL}/preview/{token}`을 새 탭으로 연다(프리뷰 URL 조립은 프론트 책임).

에러: `POST_NOT_FOUND`(404), `FORBIDDEN`(403).

비고: 토큰은 **stateless HMAC**(`PREVIEW_SECRET`, infra §5.2) — **발급·검증 모두 백엔드**가 수행하며 프론트엔 시크릿이 불필요하다(보안 원칙 "권위 검증은 백엔드"와 정합). DB 저장·개별 폐기 없음(~30분 단기 수명으로 갈음).

> **복제·일괄 작업 (확정 X-19)** — 전용 API를 두지 않는다(MVP, 소규모 운영 전제):
> - **복제** = 클라이언트 조합: `GET /api/admin/posts/{id}`(5.1.5) → 필드 복사(slug 자동 재생성, `status=DRAFT`, `publishedAt` 제거) → `POST /api/admin/posts`(5.1.1).
> - **일괄 삭제/상태변경** = 선택 항목 **순차 호출**(`DELETE`/`PUT` 반복). 캐시 무효화가 항목별로 발생하므로, 수십 건 이상의 대량 작업이 일상화되면 bulk 엔드포인트 + 일괄 무효화 도입을 재검토.

### 5.2 `POST /api/admin/upload` — 이미지 업로드 (EDITOR 이상)

- **권한**: 인증 / **EDITOR 이상**. **설명**: 멀티파트 이미지 업로드 → 검증·WebP 변환·다중 사이즈 생성(10.2) → 로컬 디스크 저장, nginx 서빙 경로 반환.

Request: `multipart/form-data`

| 파트 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `file` | binary | ✅ | jpg/png/webp/gif. 매직바이트 검사 |
| `alt` | string | ⬜ | 대체텍스트 |

Response `201 Created`:
```json
{
  "url": "/uploads/3f2a9c.webp",
  "variants": { "thumb": "/uploads/3f2a9c-400.webp", "body": "/uploads/3f2a9c-800.webp", "large": "/uploads/3f2a9c-1600.webp" },
  "width": 1600, "height": 900, "alt": "모델 Y 측면"
}
```

에러 케이스:

| 상황 | code | HTTP |
|---|---|---|
| 용량 초과(예: 10MB) | `PAYLOAD_TOO_LARGE` | 413 |
| 허용 외 포맷/MIME | `UNSUPPORTED_MEDIA_TYPE` | 415 |
| 해상도 상한 초과 | `VALIDATION_FAILED` | 422 |
| 권한 부족 | `FORBIDDEN` | 403 |

비고: 파일명 UUID/해시 재생성, EXIF 제거(10.2). 캐시 무효화 불필요(글 저장 시점에 반영). AVIF는 백그라운드 생성(옵션). **저장 포맷은 자동 고정(X-25)** — WebP 동기 변환, **애니메이션 GIF는 재인코딩 생략·원본 서빙**(검증은 동일 적용). per-image `format` 파라미터·미디어 설정 키는 MVP 미도입(도입 시 본 API에 `format` 파트 추가 + site_setting 미디어 키 신설).

### 5.3 사용자 관리 (SUPER_ADMIN 전용)

`GET/POST/PUT/DELETE /api/admin/users` — 응답 `AdminUser`(2.8, 민감필드 제외).

| Method | Path | 설명 | 성공 |
|---|---|---|---|
| GET | `/api/admin/users` | 계정 목록 | 200 `{ "content": [AdminUser] }` |
| POST | `/api/admin/users` | 계정 생성(초기 비번, role) | 201 `AdminUser` |
| PUT | `/api/admin/users/{id}` | 정보·권한·비번 변경 + **`isActive` 토글(활성/비활성)** | 200 `AdminUser` |
| DELETE | `/api/admin/users/{id}` | 삭제(작성 글 있으면 RESTRICT — **비활성화 권장**) | 204 |
| POST | `/api/admin/users/{id}/otp-reset` | **OTP 재설정**(X-20) — 시크릿 폐기, 다음 로그인 시 재등록 | 200 `{ "id": 3, "otpEnabled": false }` |

POST Request Body:
```json
{ "username": "editor1", "password": "초기비번", "role": "EDITOR", "displayName": "김기자", "bio": null, "avatar": null }
```

PUT Request Body(부분 갱신, `isActive` 포함 가능):
```json
{ "role": "EDITOR", "displayName": "김기자", "isActive": false }
```

에러: `CONFLICT`(409, username 중복), `VALIDATION_FAILED`(422), `FORBIDDEN`(403, EDITOR 접근), `CONFLICT`(409, 작성 글 있는 계정 **하드삭제** 시 — RESTRICT. X-1 확정: 삭제 대신 `isActive=false` 비활성화로 처리).

비고: `password_hash`·`otp_secret` 응답 미포함. OTP는 해당 계정 첫 로그인 시 본인 등록. 캐시 무효화 불필요(공개 영향은 author 표시뿐 — 글 재발행 시 반영). **OTP 재설정**(X-20)은 `otp_secret=NULL`·`otp_enabled=false` 초기화 — 해당 계정의 다음 로그인이 강제 setup 분기(security S-1)를 탄다. 인증 앱 분실·기기 교체 대응용(SUPER_ADMIN 전용, 본인 계정 포함 가능).

### 5.4 카테고리 관리 (SUPER_ADMIN 전용)

`GET/POST/PUT/DELETE /api/admin/categories` — 응답 `Category`(2.4).

| Method | Path | 설명 | 성공 |
|---|---|---|---|
| GET | `/api/admin/categories` | 목록 | 200 |
| POST | `/api/admin/categories` | 생성(slug·name·color·sortOrder) | 201 |
| PUT | `/api/admin/categories/{id}` | 수정(색상 oklch·순서) | 200 |
| DELETE | `/api/admin/categories/{id}` | 삭제 | 204 |

POST/PUT Body:
```json
{ "slug": "ev", "name": "전기차", "color": "oklch(0.62 0.15 250)", "sortOrder": 5,
  "description": "전기차의 오늘과 내일을 가장 빠르게 전합니다.",
  "subTags": ["전기차", "신차", "시승기"] }
```

에러: `CONFLICT`(409, slug 중복), `CONFLICT`(409, 글이 매달린 카테고리 삭제 — RESTRICT, "글 이동 후 삭제" 플로우), `VALIDATION_FAILED`(422 — `description` 300자 초과, `subTags`에 미존재 태그 slug는 저장 시 제거(화이트리스트, data-model 6.8)).

비고: `color`는 `theme_config.catColors`와 동일 소스(D-4, category가 진실). **변경 시 캐시 무효화 동반**(칩 색·목록 영향 → revalidate + purge, 9.2). 순서 일괄 변경은 PUT 다건 또는 별도 정렬 엔드포인트(미결 Q-API-6).

### 5.5 태그 관리 (SUPER_ADMIN 전용, 병합 포함)

`GET/POST/PUT/DELETE /api/admin/tags` — 응답 `Tag`(2.5).

| Method | Path | 설명 | 성공 |
|---|---|---|---|
| GET | `/api/admin/tags` | 목록(검색 `?q=`) | 200 |
| POST | `/api/admin/tags` | 생성 | 201 |
| PUT | `/api/admin/tags/{id}` | 수정(slug·name) | 200 |
| DELETE | `/api/admin/tags/{id}` | 삭제(연결 CASCADE) | 204 |
| POST | `/api/admin/tags/merge` | **병합** | 200 |

병합 Request Body:
```json
{ "sourceTagIds": [12, 15], "targetTagId": 7 }
```
- 소스 태그가 매달린 글의 `post_tag`를 target으로 갱신 후 중복 정리, 소스 태그 삭제(data-model 4.5).

Response `200 OK`:
```json
{ "targetTagId": 7, "mergedCount": 2, "affectedPosts": 23 }
```

에러: `CONFLICT`(409, name 중복), `RESOURCE_NOT_FOUND`(404), `VALIDATION_FAILED`(422, source==target).

비고: 병합 감사로그는 MVP 제외(미결 D-2). **태그 변경 시 관련 목록 캐시 무효화 동반**(9.2). 태그 페이지는 noindex(8.1)라 영향 제한적.

### 5.6 사이트 설정 (SUPER_ADMIN 전용)

`GET/PUT /api/admin/settings` — `site_setting`의 메타·스크립트·광고 키(`home_layout`·`theme_config` 제외, 전용 엔드포인트 사용).

GET Response `200 OK`(허용 키 화이트리스트, data-model 4.8 — X-24 스키마):
```json
{
  "siteVerification": [
    { "provider": "google", "metaTag": "<meta name=\"google-site-verification\" content=\"abc\" />" },
    { "provider": "naver", "metaTag": "<meta name=\"naver-site-verification\" content=\"def\" />" }
  ],
  "analytics": { "ga4": "G-XXXX", "clarity": "yyyy", "excludeAdmin": true },
  "headScripts": ["<script>…</script>"],
  "bodyScripts": [],
  "adsenseCode": "<script async src=\"https://pagead2.googlesyndication.com/…\"></script>",
  "adsTxt": "google.com, pub-…, DIRECT, …"
}
```

PUT Body: 위 구조(부분 갱신 허용). Response `200 OK`(갱신된 전체).

에러: `VALIDATION_FAILED`(422, 미허용 키 · `siteVerification[].metaTag`가 단일 `<meta>` 태그가 아님).

비고: 키는 **고정 화이트리스트** 검증(data-model 4.8). 스크립트 주입은 head/body 위치별. **메타/스크립트 변경은 전 페이지 영향** → 변경 시 사이트 전체 revalidate(9.2). **X-24**: `siteVerification`은 배열형(임의 제공자, `metaTag`는 단일 `<meta>` 태그만 허용 — security §6.1 검증), `adsenseCode`는 전용 키(head 주입·CSP 출처 X-11 연계), `analytics.excludeAdmin`=관리자 세션 쿠키 보유 시 추적 스크립트 미주입.

### 5.7 홈 레이아웃 저장 (SUPER_ADMIN 전용)

`GET/PUT /api/admin/home-layout` — `site_setting[home_layout]`(홈 빌더, 12.7).

- GET: 관리용 `HomeLayout`(공개 `GET /api/home-layout`와 동일 구조, `enabled=false`·기간 밖 블록 포함). 200.
- PUT Body: `HomeLayout`(2.6) 전체 블록 배열. Response `200 OK`.

PUT 예시:
```json
{ "blocks": [
  { "type": "hero", "enabled": true, "opts": { "title": "헤드라인", "source": "auto" } },
  { "type": "feed", "enabled": true, "opts": { "title": "최신 소식", "sort": "latest", "category": null, "count": 6, "inAd": true } },
  { "type": "ranking", "enabled": true, "opts": { "title": "많이 본", "count": 10 } }
] }
```

에러: `VALIDATION_FAILED`(422, 알 수 없는 block type/opts 키 — 화이트리스트), `FORBIDDEN`(403).

비고: ⭐ **저장 시 캐시 무효화 동반**(9.2·9.4) — 홈/전 페이지 영향이므로 발행과 동일하게 `revalidatePath('/')` + Cloudflare purge. opts 키는 type별 화이트리스트 검증(data-model 6.6).

### 5.8 테마 저장 (SUPER_ADMIN 전용)

`GET/PUT /api/admin/theme` — `site_setting[theme_config]`(테마 스튜디오, 12.8).

- GET: `ThemeConfig`(2.7). 200.
- PUT Body: `ThemeConfig` 전체. Response `200 OK`.

PUT 예시:
```json
{ "preset": "classic-amber", "accent": "oklch(0.70 0.15 60)", "tone": "warm",
  "radius": 14, "font": "pretendard", "mode": "light",
  "catColors": { "car": "oklch(0.60 0.13 250)", "it": "oklch(0.62 0.16 150)" } }
```

에러: `VALIDATION_FAILED`(422, preset/tone/radius/font enum 위반), `FORBIDDEN`(403).

비고: ⭐ **저장 시 사이트 전체 캐시 무효화 동반**(9.2·9.4) — 테마는 전 페이지 CSS 토큰에 영향 → 전체 revalidate + Cloudflare purge. **`catColors`는 영속하지 않음**(X-2/D-4 확정): PUT에 포함돼 와도 `theme_config`에 저장하지 않고 **`category.color`로 write-through**(단방향, category가 단일 소스). `theme_config` 영속 키는 `preset/accent/tone/radius/font/mode`.

### 5.9 본인 계정 (`/api/admin/me` — EDITOR 이상, 본인, X-20)

EDITOR는 `/api/admin/users`(5.3)에 접근할 수 없으므로, **본인 프로필·비밀번호 관리는 본 엔드포인트가 유일한 경로**다(security-spec 4.1 권한 매트릭스의 "본인 프로필·비밀번호·OTP" 행 구현).

| Method | Path | 설명 | 성공 |
|---|---|---|---|
| GET | `/api/admin/me` | 내 정보(access 토큰 기준) | 200 `AdminUser`(2.8) |
| PUT | `/api/admin/me` | 내 프로필 수정 — `displayName`·`bio`·`avatar`만(username·role·isActive 변경 불가) | 200 `AdminUser` |
| PUT | `/api/admin/me/password` | 비밀번호 변경(현재 비밀번호 검증) | 204 |

PUT `/api/admin/me/password` Request Body:
```json
{ "currentPassword": "••••••••", "newPassword": "••••••••••" }
```

에러: `UNAUTHENTICATED`(401, 현재 비밀번호 불일치 — 열거 방지 일반화), `VALIDATION_FAILED`(422, 새 비밀번호 정책 미달 — 8자 이상 권장).

비고: 비밀번호 변경 성공 시 **해당 계정의 refresh 전체 폐기**(다른 세션 강제 로그아웃, security §3.3 재사용 탐지와 동일 메커니즘) + 현재 세션은 새 토큰 재발급. 프로필 변경의 공개 반영(author 표시)은 글 재발행 시(5.3 비고와 동일). 본인 OTP 재등록이 필요하면 SUPER_ADMIN의 `users/{id}/otp-reset`(5.3) 사용 — 본인용 셀프 리셋은 MVP 미도입.

---

## 6. 엔드포인트 명세 형식 (요약)

각 엔드포인트는 다음 통일 형식으로 기술한다(위 3~5장 적용 완료):

> **Method/Path** / **권한** / **설명** / **Path·Query 파라미터 표** / **Request Body(JSON 스키마 + 예시)** / **Response(성공 JSON 예시 + 상태코드)** / **에러 케이스** / **비고**(캐시 무효화 동반 여부 등).

### 6.1 캐시 무효화 동반 엔드포인트 매트릭스 (9.2)

| 엔드포인트 | revalidate 대상 | Cloudflare purge | 비고 |
|---|---|---|---|
| `POST /api/admin/posts`(PUBLISHED) | `posts` 태그, `/`, `/posts/[slug]`, `/category/[slug]` | 해당 URL | 예약 발행은 스케줄러가 도래 시 수행 |
| `PUT /api/admin/posts/{id}`(PUBLISHED) | 동일 + 옛 slug | 동일 | slug 변경 시 redirect 추가 |
| `DELETE /api/admin/posts/{id}` | `posts`, `/`, 카테고리 | 해당 URL | 410 권장 |
| `PUT /api/admin/categories/{id}` | `posts`, 목록 | 영향 URL | 칩 색·순서 |
| `POST /api/admin/tags/merge` | 관련 목록 | — | 태그 페이지 noindex |
| `PUT /api/admin/home-layout` | `/`(홈) | `/` | ⭐ 홈 영향 |
| `PUT /api/admin/theme` | **전체** | 전체 | ⭐ 전 페이지 토큰 |
| `PUT /api/admin/settings` | **전체**(head/body 주입) | 전체 | 메타·스크립트 |

> 구현: 백엔드 저장 성공 → 시크릿 토큰 보호된 Next.js revalidate webhook 호출 → Cloudflare purge API 호출(9.2). 글 단위 URL 퍼지 우선(전체 purge 지양).

---

## 7. Rate Limit & 보안 헤더

> 상세는 [`security-spec.md`](./security-spec.md)(4·10장). 여기서는 API 계약 요약만.

### 7.1 Rate Limit

| 엔드포인트 | 제한(앱 레벨) | 초과 응답 |
|---|---|---|
| `POST /api/admin/auth/login` | IP·계정당 분당 N회 + 연속 실패 backoff/잠금 | `429 RATE_LIMITED` + `Retry-After` |
| `POST /api/admin/auth/otp` | 코드 시도 횟수 제한, 짧은 유효시간 | `429` / `401 OTP_INVALID` |
| `POST /api/admin/auth/otp/setup` | 분당 N회 | `429` |
| `POST /api/posts/{slug}/view` | 동일 방문자 디바운스(쿠키/세션) | `429`(또는 무시 200) |

- 엣지 레벨(Cloudflare Rate Limiting Rules / WAF / Cloudflare Access)은 서버 도달 전 추가 차단(10.4, 옵션·권장).
- 로그인 실패는 로그 기록(이상 징후 감지).

### 7.2 보안 헤더 / CSRF

| 항목 | 정책 |
|---|---|
| CSRF | **상태변경 요청(POST/PUT/DELETE `/api/admin/**`)에 CSRF 토큰**(double-submit). `SameSite=Strict`가 1차 방어, 토큰이 2차. 누락/불일치 시 `403 CSRF_FAILED`. |
| 쿠키 | `HttpOnly` + `Secure` + `SameSite=Strict`(1.2). |
| CSP | 인라인 스크립트 차단, 필요한 출처만 예외(AdSense·애널리틱스). 본문 HTML 살균(10.1)과 다층 방어. |
| `Cache-Control` | `/api/admin/**`·view·search = `no-store`. 공개 GET = 캐시 허용. |

### 7.3 추가 확정 엔드포인트 (base_concept 6장 외)

screen-spec·본 명세 작성 중 확정된 관리 엔드포인트(X-8). base_concept 6장엔 포인터로만 반영, 본 문서가 API 상세 SSOT.

| Method | Path | 설명 | 권한 | 응답 |
|---|---|---|---|---|
| GET | `/api/admin/posts/slug-check?slug=` | slug 중복 여부 + 제안 대체 slug | EDITOR↑ | `200 { "available": true, "suggestion": "현대차-아이오닉-9-공개-2" }` |
| GET | `/api/admin/dashboard/stats` | 대시보드 집계 — **누적 4값만, delta·기간 통계는 MVP 제외(X-21)** | EDITOR↑ | `200 { "posts": 0, "published": 0, "drafts": 0, "totalViews": 0 }` |
| PUT | `/api/admin/categories/order` | 카테고리 순서 원자적 재정렬 | SUPER_ADMIN | `200` · 요청 body `{ "order": [categoryId, ...] }`, 캐시 무효화 동반(칩·목록) |
| GET | `/api/admin/posts` · `/api/admin/posts/{id}` | 관리자 글 목록·단건(X-14) | EDITOR↑ | §5.1.4~5 |
| POST | `/api/admin/posts/{id}/preview-token` | 프리뷰 토큰 발급(X-16) | EDITOR↑ | §5.1.6 (조회는 §4.11) |
| GET | `/api/redirects/{oldSlug}` | 옛 slug → 현재 slug(X-15 — 프론트 301의 데이터 소스) | 무인증 | §4.10 |
| GET | `/api/tags` | 공개 태그 목록 — 인기 태그 클라우드(X-17) | 무인증 | §4.9 |
| GET/PUT | `/api/admin/me`(+`/password`) | 본인 프로필·비밀번호(X-20) | EDITOR↑(본인) | §5.9 |
| POST | `/api/admin/users/{id}/otp-reset` | OTP 재설정(X-20) | SUPER_ADMIN | §5.3 |

> `POST /api/admin/tags/merge`(태그 병합)는 §5 태그 관리에 정의됨. DRAFT 프리뷰는 토큰 기반 프리뷰 라우트(Q-API-2 확정)로 처리. 복제·일괄 작업은 전용 API 미도입(X-19, §5.1 비고). `sort=rating`(리뷰 평점순, X-18)은 §4.1의 파라미터 확장.

---

## 8. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 |
|---|---|---|---|
| Q-API-1 | OTP setup 시 secret 확정 시점 | (a) setup에서 즉시 `otp_enabled` / (b) 첫 코드 검증(`/otp`)에서 확정 | **(b)** — 미검증 시크릿 활성화 방지 |
| Q-API-2 | DRAFT 프리뷰 접근 | (a) 토큰 기반 프리뷰 라우트(`?preview=token`) / (b) 인증된 관리자 GET | **(a)** base_concept 7.1.6 — 프론트 프리뷰 라우트 |
| Q-API-3 | 공개 `home-layout`에서 `enabled=false`·기간 밖 `ad` 필터 위치 | (a) 백엔드 필터 / (b) 프론트 렌더 판정 | **(b)** ISR·기간 경계 유연성(12.7 주석) |
| Q-API-4 | 존재하지 않는 category/tag slug 필터 | (a) 404 / (b) 빈 목록 200 | **(b)** 목록은 빈 결과, 상세는 404 |
| Q-API-5 | 옛 slug 301 처리 주체 | (a) 백엔드가 redirect 힌트 응답 / (b) 프론트가 `post_redirect` 조회 | ✅ **확정 (b)** — 프론트 미들웨어가 `post_redirect` 조회 후 301(X-6). 백엔드는 404 + redirect 데이터 API만 |
| Q-API-6 | 카테고리 순서 일괄 변경 | (a) PUT 다건 / (b) 전용 `PUT /categories/order` | **(b)** 원자적 재정렬 |
| Q-API-7 | autosave 엔드포인트 분리 | (a) `PUT /posts/{id}`(status 유지) 재사용 / (b) 전용 `/posts/{id}/autosave` | (a) MVP — DRAFT 저장 재사용 |

> ✅ **2026-06-12 일괄 확정**: Q-API-1~7을 전부 권장안대로 확정(Q-API-5는 X-6, 그 외는 위 권장안). 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.

> data-model 미결(D-1~D-6)과 연동: D-3(계정 삭제 정책)은 5.3, D-4(catColors 동기화)는 5.4·5.8, D-6(예약 발행 표현)은 5.1에 반영. 결정 시 base_concept 6장 + 본 문서 동기화.
