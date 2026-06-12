# 데이터 모델 명세서 — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (5장 데이터 모델)
> 대상 DB: **PostgreSQL 16+** / 접근: **Spring Data R2DBC** / 마이그레이션: **Flyway(JDBC)**
> 이 문서는 base_concept 5장을 **DDL·제약·인덱스·JSONB 스키마 수준**으로 구체화한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.8 (X-32·X-33 반영) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | `api-spec.md`(6장), `security-spec.md`(4·10장), `screen-spec.md`(3·12장) — *전 문서 Draft 완료* |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.8 | 2026-06-12 | X-32(리뷰=타입·카테고리=주제): 시드 카테고리 3종(리뷰 제거)·catColors에서 리뷰 제외·홈 블록 `postType` opt·부록 F 샘플 category 수정 + X-33(REVIEW→ARTICLE 저장 시 review_detail 삭제) | — |
| v0.7 | 2026-06-12 | 검수 B항: `category.description`(X-22)·`category.sub_tags`(X-23) 추가, site_setting 스키마 보완(X-24 — verification 배열형·excludeAdmin·adsense_code), 6.8 신설, 6.4 단일 그룹 노트(X-26) | — |
| v0.6 | 2026-06-12 | 검수 A항: 부록 A `post_view_daily` 후보 추가(X-21), 8.1 평점 정렬 인덱스 노트(X-18) | — |
| v0.5 | 2026-06-12 | X-9 확정: `admin_user`에 `failed_attempts`/`locked_until`/`last_failed_at` 추가(계정 잠금), login_attempt는 IP·감사용 확장으로 재정의 | — |
| v0.4 | 2026-06-12 | 교차결정 반영: `admin_user.is_active`(X-1), `theme_config.catColors` 영속 제거(X-2), `otp_secret` 암호화(X-10), D-1/3/4/6 확정 | — |
| v0.3 | 2026-06-12 | `review_detail.subject_name` 추가(seo-rendering 리치결과 요건 반영) | — |
| v0.2 | 2026-06-12 | 생명주기·상태전이, FK 정합성 요약, R2DBC 매핑 가이드, 샘플 데이터 부록 추가 | — |
| v0.1 | 2026-06-12 | 초안 — base_concept 5장 기반 전체 스키마 | — |

---

## 1. 목적 & 범위

- **목적**: 모든 엔티티의 컬럼·타입·제약·인덱스·JSONB 구조를 확정하여, Flyway 마이그레이션과 R2DBC 엔티티 매핑의 단일 기준(SSOT)을 제공한다.
- **범위(In)**: 공개 콘텐츠(post/review/category/tag), 관리자 인증(admin_user/refresh token), 사이트 설정(site_setting: home_layout·theme_config), SEO 보조(post_redirect).
- **범위 외(Out)**: 뉴스레터 구독자, 댓글, 미디어 라이브러리 — base_concept 14장 TODO. 향후 확장은 [부록 A](#부록-a-향후-확장-테이블-todo) 참조.
- **조회수**: `post.view_count`는 영속 컬럼이나, 증분은 **앱 메모리 버퍼 → 배치 플러시**로 갱신(별도 테이블 없음, base_concept 7.4).

---

## 2. 설계 원칙 & 공통 규약

| 규약 | 결정 | 비고 |
|---|---|---|
| 명명 | `snake_case`, 테이블 단수형(`post`, `tag`) | R2DBC 매핑 시 카멜케이스 변환 |
| PK | `id BIGINT GENERATED ALWAYS AS IDENTITY` | 연결 테이블·설정 테이블 예외(아래) |
| 타임스탬프 | 전부 `TIMESTAMPTZ`(UTC 저장) | 표시·예약발행은 **KST(Asia/Seoul)**로 변환(7.1·12.5) |
| 열거형 | **네이티브 enum 대신 `VARCHAR + CHECK`** | R2DBC가 PG enum 타입을 매끄럽게 못 다룸 → 문자열+제약이 안전 |
| 삭제 | **하드 삭제**(soft delete 미도입) | 단, FK는 의도에 따라 `RESTRICT`/`CASCADE`/`SET NULL` 구분 |
| 불리언 | `BOOLEAN`, 기본값 명시 | |
| 문자열 | 길이 의미 있으면 `VARCHAR(n)`, 본문·자유텍스트는 `TEXT` | |
| 가변 구조 | `JSONB`(리뷰 상세·사이트 설정) | 스키마는 [6장](#6-jsonb-스키마-정의)에서 별도 명세 |
| slug | **한글 그대로 저장**(디코딩 상태), 표시 시 퍼센트 인코딩 | base_concept 10.5 |
| 색상 | oklch 문자열을 `TEXT`로 저장 | 예: `oklch(0.60 0.13 250)` |
| 시간 컬럼 기본 | `created_at DEFAULT now()` | `updated_at`은 애플리케이션/트리거로 갱신 |

> **enum 전략 주석**: 값 집합이 바뀔 가능성이 낮고(예: role), R2DBC 호환·마이그레이션 단순성을 우선해 `VARCHAR + CHECK`로 통일한다. 추후 값이 늘면 CHECK 제약만 교체.

---

## 3. ERD

```mermaid
erDiagram
    admin_user ||--o{ post : "작성(author_id)"
    admin_user ||--o{ admin_refresh_token : "발급"
    admin_user ||--o{ site_setting : "updated_by"
    category   ||--o{ post : "분류(category_id)"
    post       ||--o| review_detail : "1:1 (type=REVIEW)"
    post       ||--o{ post_tag : ""
    tag        ||--o{ post_tag : ""
    post       ||--o{ post_redirect : "옛 slug→현재"

    admin_user {
        bigint id PK
        varchar username UK
        text password_hash
        varchar role
        varchar display_name
        text bio
        text avatar
        text otp_secret
        boolean otp_enabled
        boolean is_active
        int failed_attempts
        timestamptz locked_until
        timestamptz created_at
        timestamptz last_login_at
    }
    category {
        bigint id PK
        varchar slug UK
        varchar name
        text color
        int sort_order
        varchar description
        jsonb sub_tags
    }
    post {
        bigint id PK
        varchar slug UK
        varchar type
        bigint category_id FK
        varchar status
        varchar layout
        varchar title
        varchar dek
        text body
        text cover_image
        varchar cover_image_alt
        bigint author_id FK
        int read_minutes
        bigint view_count
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
        varchar meta_title
        varchar meta_description
        text og_image
        text canonical_url
        boolean robots_index
    }
    review_detail {
        bigint post_id PK,FK
        numeric overall_score
        varchar subject_name
        varchar verdict_title
        text verdict_summary
        jsonb score_bars
        jsonb pros
        jsonb cons
        jsonb quick_specs
        jsonb spec_table
    }
    tag {
        bigint id PK
        varchar slug UK
        varchar name
    }
    post_tag {
        bigint post_id PK,FK
        bigint tag_id PK,FK
    }
    post_redirect {
        bigint id PK
        varchar old_slug UK
        bigint post_id FK
        timestamptz created_at
    }
    admin_refresh_token {
        bigint id PK
        bigint admin_user_id FK
        text token_hash UK
        timestamptz issued_at
        timestamptz expires_at
        timestamptz revoked_at
        bigint replaced_by FK
    }
    site_setting {
        varchar key PK
        jsonb value
        timestamptz updated_at
        bigint updated_by FK
    }
```

---

## 4. 엔티티 상세

각 표 컬럼 의미: **PK**=기본키, **NN**=NOT NULL, **기본값**=DEFAULT, **제약**=UNIQUE/CHECK/FK.

### 4.1 `category` — 카테고리

사이트 구조의 뼈대(자동차/IT·테크/리뷰/뉴스). SUPER_ADMIN이 관리(12.4). `color`는 테마 스튜디오 `catColors`와 **동일 소스**(12.8).

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `id` | bigint | ✅ | identity | PK | |
| `slug` | varchar(120) | ✅ | | UNIQUE | URL용, 한글 허용 |
| `name` | varchar(80) | ✅ | | | 표시명 |
| `color` | text | ✅ | | | oklch 문자열, 칩·테마에 사용 |
| `sort_order` | int | ✅ | 0 | | 노출 순서(드래그 정렬) |
| `description` | varchar(300) | | | | **카테고리 히어로 설명문(X-22)** — 카테고리 페이지 `<h1>` 아래 + 메타 description 소스. 미입력 시 프론트 기본문 폴백 |
| `sub_tags` | jsonb | ✅ | `'[]'` | | **서브탭 큐레이션 태그 slug 배열(X-23,** [6.8](#68-categorysub_tags)**)** — 카테고리 페이지 서브탭·`?tag=` 필터 |

- 인덱스: `category_slug_key`(UNIQUE), 정렬은 `ORDER BY sort_order, id`.
- FK 정책: `post.category_id → category.id`는 **RESTRICT**(글이 매달린 카테고리 삭제 금지).

### 4.2 `admin_user` — 관리자 계정 (= 작성자)

자체 인증 + TOTP 2FA, 다수 계정 + 권한(4·12.3장). **로그인 계정이 곧 작성자**(별도 author 테이블 없음).

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `id` | bigint | ✅ | identity | PK | |
| `username` | varchar(50) | ✅ | | UNIQUE | 로그인 아이디 |
| `password_hash` | text | ✅ | | | **BCrypt** 해시(약 60자) |
| `role` | varchar(20) | ✅ | `'EDITOR'` | CHECK(아래) | 권한 |
| `display_name` | varchar(60) | ✅ | | | 글에 표시되는 작성자명 |
| `bio` | text | | | | 작성자 소개 |
| `avatar` | text | | | | 아바타 이미지 경로 |
| `otp_secret` | text | | | | TOTP base32 시크릿. **최초 로그인 시 등록**(시드는 NULL) |
| `otp_enabled` | boolean | ✅ | false | | OTP 등록 완료 여부 |
| `is_active` | boolean | ✅ | true | | 계정 활성 여부. **삭제 대신 비활성화**(X-1 확정). `false`면 로그인 거부 |
| `failed_attempts` | int | ✅ | 0 | | 연속 로그인 실패 횟수. 성공 시 0 리셋(X-9) |
| `locked_until` | timestamptz | | | | 계정 잠금 해제 시각. NULL=잠김 아님. 임계치 초과 시 설정(X-9) |
| `last_failed_at` | timestamptz | | | | 마지막 실패 시각(backoff·관측용) |
| `created_at` | timestamptz | ✅ | now() | | |
| `last_login_at` | timestamptz | | | | |

- `CHECK (role IN ('SUPER_ADMIN','EDITOR'))`
- 인덱스: `admin_user_username_key`(UNIQUE).
- 보안: `password_hash`·`otp_secret`은 응답 DTO에 **절대 노출 금지**. `otp_secret`은 **at-rest 암호화 저장**(AES-GCM 등, 키는 시크릿 관리 — X-10 확정; TOTP는 원본이 필요해 해시 불가). 상세는 security-spec.
- 로그인 보안(X-9): `failed_attempts`/`locked_until`은 **계정 단위 잠금**(영속). **IP 단위 throttle은 앱 메모리**로 보완(고빈도·영속 불필요). 계정 잠금만으론 정상 계정 lockout-DoS 위험이 있어 IP throttle·backoff 병행. 다중 인스턴스·감사 이력 필요 시 `login_attempt` 테이블([부록 A](#부록-a-향후-확장-테이블-todo))로 확장.
- FK 정책: `post.author_id → admin_user.id`는 **RESTRICT**(작성 글 있는 계정 하드 삭제 금지). 운영은 하드 삭제 대신 **`is_active=false` 비활성화**로 처리(X-1 확정). 비활성 계정은 로그인 거부, 작성 글·작성자명은 보존.

### 4.3 `post` — 글 (기사 + 리뷰 통합)

`type`으로 기사/리뷰 분기, URL은 `/posts/[slug]` 단일(3·5장). SEO 필드 포함.

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `id` | bigint | ✅ | identity | PK | |
| `slug` | varchar(200) | ✅ | | UNIQUE | 한글 slug, 변경 시 301(`post_redirect`) |
| `type` | varchar(10) | ✅ | `'ARTICLE'` | CHECK | `ARTICLE` / `REVIEW` |
| `category_id` | bigint | ✅ | | FK→category(RESTRICT) | |
| `status` | varchar(10) | ✅ | `'DRAFT'` | CHECK | `DRAFT` / `PUBLISHED` |
| `layout` | varchar(10) | ✅ | `'STANDARD'` | CHECK | `STANDARD` / `SINGLE`(5장) |
| `title` | varchar(255) | ✅ | | | 화면 표시 제목 |
| `dek` | varchar(500) | | | | 발췌, description 폴백 |
| `body` | text | ✅ | `''` | | **TipTap HTML**(저장 전 살균, 10.1) |
| `cover_image` | text | | | | 대표 이미지 경로(미지정 시 폴백, 정책 A) |
| `cover_image_alt` | varchar(255) | | | | 접근성·이미지 SEO |
| `author_id` | bigint | ✅ | | FK→admin_user(RESTRICT) | |
| `read_minutes` | int | | | | 본문서 자동 계산(7.3) |
| `view_count` | bigint | ✅ | 0 | | 메모리 버퍼 플러시 대상(7.4) |
| `published_at` | timestamptz | | | | 미래값 = 예약 발행(12.5) |
| `created_at` | timestamptz | ✅ | now() | | |
| `updated_at` | timestamptz | ✅ | now() | | 수정 시 갱신 |
| `meta_title` | varchar(255) | | | | 미입력 시 `title` 폴백(~60자 권장) |
| `meta_description` | varchar(320) | | | | 미입력 시 `dek` 폴백(~150~160자) |
| `og_image` | text | | | | 미입력 시 `cover_image` 폴백(1200×630) |
| `canonical_url` | text | | | | 보통 비움(자기 자신) |
| `robots_index` | boolean | ✅ | true | | DRAFT는 애플리케이션 레벨서 noindex 강제 |

- CHECK: `type IN ('ARTICLE','REVIEW')`, `status IN ('DRAFT','PUBLISHED')`, `layout IN ('STANDARD','SINGLE')`.
- 인덱스: [8장 검색·인덱스 전략](#8-인덱스--검색-전략) 참조.
- **발행 무결성 규칙**(애플리케이션 레벨, DB CHECK로 강제 불가):
  - `status='PUBLISHED'`이면 `published_at IS NOT NULL`.
  - `type='REVIEW'`이면 발행 시 `review_detail` 1행 존재 권장.
  - DRAFT는 응답에서 `robots_index` 무시하고 항상 noindex.

### 4.4 `review_detail` — 리뷰 전용 상세 (1:1)

`post.type='REVIEW'`일 때만 존재. `post`와 **1:1**(PK=FK). 가변 구조는 JSONB([6장](#6-jsonb-스키마-정의)).

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `post_id` | bigint | ✅ | | PK, FK→post(**CASCADE**) | 글 삭제 시 함께 삭제 |
| `overall_score` | numeric(2,1) | ✅ | | CHECK(0~5) | 총점(예: 4.5), **입력 0.5 단위**, JSON-LD ratingValue |
| `verdict_title` | varchar(255) | | | | 총평 제목(레퍼런스 `.verdict h3`) |
| `verdict_summary` | text | | | | 총평 요약(`.verdict p`) |
| `subject_name` | varchar(255) | | | | 리뷰 대상 제품명. JSON-LD `Review.itemReviewed.name` 필수 요건(리치결과). 미입력 시 `title` 폴백 |
| `score_bars` | jsonb | ✅ | `'[]'` | | 항목별 점수 막대 |
| `pros` | jsonb | ✅ | `'[]'` | | 좋았던 점 |
| `cons` | jsonb | ✅ | `'[]'` | | 아쉬운 점 |
| `quick_specs` | jsonb | ✅ | `'[]'` | | 핵심 스펙 4종 |
| `spec_table` | jsonb | ✅ | `'[]'` | | 상세 스펙표(그룹) |

- `CHECK (overall_score >= 0 AND overall_score <= 5)`.
- **type 전환 처리(X-33)**: 글이 `REVIEW → ARTICLE`로 저장되면 `review_detail` 행을 **삭제**한다(에디터는 저장 전 경고 모달 동반). ARTICLE 글에 고아 행을 남기지 않음 — 재전환 시 재입력.
- `verdict_title`/`verdict_summary`는 레퍼런스 `review.html`의 `.verdict` 블록 대응으로 **추가 제안**(base_concept 5장 원안엔 없음 → [미결 D-1](#7-미결-결정-open-questions)). 대안: 본문 `body` HTML에 포함.
- `subject_name`(v0.3 추가): `seo-rendering.md`가 지적한 대로 schema.org `Review.itemReviewed`는 대상명이 필수 → 별점 리치 스니펫 노출 위해 전용 필드 권장. 미입력 시 `title` 폴백 가능하나, `title`이 "…시승기"처럼 수식이 붙으면 대상명과 다르므로 분리 보관 권장.

### 4.5 `tag` / `post_tag` — 태그

작성 중 즉석 생성 허용, 관리 화면서 병합·정리(12.4).

`tag`:
| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `id` | bigint | ✅ | identity | PK | |
| `slug` | varchar(120) | ✅ | | UNIQUE | |
| `name` | varchar(80) | ✅ | | UNIQUE | 표시명(중복 태그 방지) |

`post_tag`(연결 테이블, **복합 PK**):
| 컬럼 | 타입 | NN | 제약 | 설명 |
|---|---|---|---|---|
| `post_id` | bigint | ✅ | PK, FK→post(CASCADE) | |
| `tag_id` | bigint | ✅ | PK, FK→tag(CASCADE) | |

- PK: `(post_id, tag_id)`. 추가 인덱스 `post_tag_tag_id_idx`(tag_id) — 태그별 글 조회용.
- 태그 병합: 운영 태그를 대상 태그로 갱신 후 중복 `post_tag` 정리(애플리케이션 로직, [미결 D-2](#7-미결-결정-open-questions)).

### 4.6 `post_redirect` — slug 변경 301 매핑

발행 후 slug 변경 시 옛 URL → 현재 글 301 리다이렉트(7.1·10.5). 신규 테이블(base_concept 본문 요구사항을 모델로 구체화).

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `id` | bigint | ✅ | identity | PK | |
| `old_slug` | varchar(200) | ✅ | | UNIQUE | 과거 slug |
| `post_id` | bigint | ✅ | | FK→post(CASCADE) | 현재 글 |
| `created_at` | timestamptz | ✅ | now() | | |

- 조회: 요청 slug가 `post`에 없으면 `post_redirect.old_slug`로 폴백 → 301.
- 동일 slug가 `post.slug`와 `old_slug`에 동시 존재 불가(애플리케이션 가드).

### 4.7 `admin_refresh_token` — Refresh 토큰 (서버측 무효화/회전)

base_concept 4장: refresh를 **DB로 폐기·회전**. 원문(raw) 토큰은 저장 금지, **해시만** 저장.

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `id` | bigint | ✅ | identity | PK | |
| `admin_user_id` | bigint | ✅ | | FK→admin_user(CASCADE) | |
| `token_hash` | text | ✅ | | UNIQUE | SHA-256 등 단방향 해시 |
| `issued_at` | timestamptz | ✅ | now() | | |
| `expires_at` | timestamptz | ✅ | | | 7~14일 |
| `revoked_at` | timestamptz | | | | 폐기 시각(로그아웃·회전) |
| `replaced_by` | bigint | | | FK→admin_refresh_token(SET NULL) | 회전 시 후속 토큰 |

- 인덱스: `admin_refresh_token_user_idx`(admin_user_id), `token_hash`(UNIQUE).
- 만료/폐기 토큰 주기 정리(스케줄러). 로그아웃 = 해당 행 `revoked_at` 기록 + 쿠키 삭제.

### 4.8 `site_setting` — 사이트 설정 (key-value, JSONB)

소유확인 메타·스크립트·광고 코드 + **홈 레이아웃(`home_layout`)·테마(`theme_config`)**를 한 테이블에 1행씩(5·11·12장).

| 컬럼 | 타입 | NN | 기본값 | 제약 | 설명 |
|---|---|---|---|---|---|
| `key` | varchar(60) | ✅ | | PK | 설정 키 |
| `value` | jsonb | ✅ | | | 구조화/스칼라 모두 JSON으로 |
| `updated_at` | timestamptz | ✅ | now() | | |
| `updated_by` | bigint | | | FK→admin_user(SET NULL) | |

- 단순 스칼라값도 JSON으로 저장(예: `"UA-XXX"` → `value = '"UA-XXX"'::jsonb`).
- 정의된 키 목록(고정 집합):

| key | value 스키마 | 설명 |
|---|---|---|
| `home_layout` | [6.6 home_layout](#66-site_settinghome_layout) | 홈 빌더 블록 배열 |
| `theme_config` | [6.7 theme_config](#67-site_settingtheme_config) | 테마 스튜디오 설정 |
| `site_verification` | `[{ "provider": "google", "metaTag": "<meta ... />" }]` — **배열형(X-24)**: 임의 제공자(Google/Naver/Bing/기타) 반복 입력. `metaTag`는 **단일 `<meta>` 태그만 허용**(파싱 검증, security §6.1) | 소유확인 메타(입력 순서대로 `<head>` 삽입) |
| `analytics` | `{ "ga4": "G-XXX", "clarity": "...", "excludeAdmin": true }` — `excludeAdmin`(X-24): 관리자 세션 쿠키 보유 시 추적 스크립트 미주입 | 애널리틱스 |
| `head_scripts` | `["<script>...</script>"]` | head 주입 스니펫 |
| `body_scripts` | `["..."]` | body 주입 스니펫 |
| `adsense_code` | `"<script async src=...></script>"` — **전용 키(X-24)**, head 주입. CSP 출처 허용목록(X-11)과 연계 | AdSense 코드(설정 화면 "광고" 탭) |
| `ads_txt` | `"google.com, pub-..., DIRECT, ..."` | `/ads.txt` 내용(14장) |

> 키 집합이 고정이므로 애플리케이션 레이어에서 **허용 키 화이트리스트** 검증 권장.

---

## 5. 열거형(Enum) 값 정의

| 대상 | 값 | 비고 |
|---|---|---|
| `post.type` | `ARTICLE`, `REVIEW` | 리뷰는 `review_detail` 동반 |
| `post.status` | `DRAFT`, `PUBLISHED` | DRAFT=noindex 강제 |
| `post.layout` | `STANDARD`, `SINGLE` | 렌더만 분기, 인덱싱 동일(5장) |
| `admin_user.role` | `SUPER_ADMIN`, `EDITOR` | 글 CRUD=EDITOR↑, 설정/계정=SUPER_ADMIN |

전부 `VARCHAR + CHECK`로 구현. 값 추가 시 CHECK 제약 교체 마이그레이션.

---

## 6. JSONB 스키마 정의

JSONB는 스키마리스지만 **애플리케이션 레벨에서 아래 형태를 강제**(검증/직렬화 DTO). 레퍼런스 `review.html`·`home-builder.html`·`theme.html`에 1:1 대응.

### 6.1 `review_detail.score_bars`
항목별 평점. 막대 길이(width %)는 `score/5*100`으로 **프론트에서 파생**(저장 안 함).
```json
[
  { "label": "주행 성능", "score": 4.5 },
  { "label": "실내·정숙성", "score": 4.6 }
]
```
- `score`: number 0~5(**0.5 단위**, ★ 반칸 직관성 — screen-spec 5.4.2/api-spec 2.3 정합). `label`: string(필수).

### 6.2 `review_detail.pros` / `cons`
문자열 배열.
```json
["한층 조용해진 실내 — 노면·풍절음이 확실히 줄었다", "부드러워진 승차감"]
```

### 6.3 `review_detail.quick_specs`
핵심 스펙(레퍼런스 `.quick-specs`, 보통 4개).
```json
[
  { "label": "가격", "value": "5,499만원~" },
  { "label": "주행거리", "value": "511 km" }
]
```

### 6.4 `review_detail.spec_table`
상세 스펙표 — **그룹 → 행** 2단 구조.
```json
[
  {
    "group": "파워트레인",
    "rows": [
      { "label": "구동방식", "value": "듀얼모터 AWD" },
      { "label": "출력", "value": "378 hp" }
    ]
  },
  {
    "group": "치수",
    "rows": [{ "label": "전장", "value": "4,751 mm" }]
  }
]
```
- 그룹 없이 단순 표가 필요하면 `group`을 빈 문자열로. **에디터 MVP는 단일 그룹(`group:""`)으로 저장(X-26)** — 입력 폼은 플랫 키-값, 그룹 편집 UI는 추후. 스키마(그룹 2단)는 유지.

### 6.5 (공통) JSONB 검증 규칙
- 모든 배열 요소는 위 형태를 따르며, 알 수 없는 키는 저장 시 제거(화이트리스트).
- 빈 값은 `[]`로 저장(NULL 금지 — NOT NULL DEFAULT `'[]'`).

### 6.6 `site_setting[home_layout]`
홈 빌더 블록 배열(12.7). 블록 7종.
```json
[
  { "type": "hero",   "enabled": true,  "opts": { "title": "헤드라인", "source": "auto" } },
  { "type": "feed",   "enabled": true,  "opts": { "title": "최신 소식", "sort": "latest", "category": null, "count": 6, "inAd": true } },
  { "type": "grid",   "enabled": true,  "opts": { "title": "", "sort": "popular", "category": "it", "count": 6, "cols": 3 } },
  { "type": "category","enabled": true, "opts": { "title": "자동차", "category": "car", "count": 4, "cols": 2 } },
  { "type": "ranking","enabled": true,  "opts": { "title": "많이 본", "count": 10 } },
  { "type": "ad",     "enabled": true,  "opts": { "format": "leaderboard", "image": "/uploads/ad-x.webp", "href": "https://...", "advertiser": "OOO", "alt": "배너", "newtab": true, "nofollow": true, "start": "2026-06-01", "end": "2026-06-30" } },
  { "type": "newsletter","enabled": false, "opts": { "title": "구독", "desc": "..." } }
]
```
블록별 `opts` 필드 정의:

| type | opts 키 | 비고 |
|---|---|---|
| `hero` | `title`, `source`(`auto`\|`manual`), `postId?`(manual 시) | 대표 기사 1건 |
| `feed` | `title`, `sort`(`latest`\|`popular`\|`title`), `category`(slug\|null), `postType`(`all`\|`article`\|`review`, 기본 all — X-32), `count`, `inAd`(bool) | |
| `grid` | `title`, `sort`, `category`, `postType`, `count`, `cols`(2\|3\|4) | |
| `category` | `title`, `category`, `count`, `cols` | |
| `ranking` | `title`, `count`(1~12) | 조회수 TOP |
| `ad` | `format`(`leaderboard`\|`inarticle`\|`infeed`\|`box`), `image`, `href`, `advertiser`, `alt`, `newtab`, `nofollow`, `start`, `end` | 직접 판매 배너. 기간 밖 미노출 |
| `newsletter` | `title`, `desc` | 현재 비활성(14장) |

> `enabled=false`면 공개 렌더 제외. `ad.start`/`end`는 `YYYY-MM-DD`(KST 경계), ISR 캐시 경계 처리는 base_concept 12.7 주석 참조.

### 6.7 `site_setting[theme_config]`
테마 스튜디오 설정(12.8).
```json
{
  "preset": "classic-amber",
  "accent": "oklch(0.70 0.15 60)",
  "tone": "warm",
  "radius": 14,
  "font": "pretendard",
  "mode": "light",
  "catColors": { "car": "oklch(0.60 0.13 250)", "it": "oklch(0.62 0.16 150)" }
}
```

| 키 | 타입/값 | 비고 |
|---|---|---|
| `preset` | enum 6종(`classic-amber`,`midnight-blue`,`forest`,`rose-magazine`,`monochrome`,`sunset-coral`) | |
| `accent` | oklch string | 강조색 |
| `tone` | `warm`\|`neutral`\|`cool` | 배경톤 |
| `radius` | 0\|8\|14\|20 (px) | |
| `font` | `pretendard`\|`system`\|`serif` | |
| `mode` | `light`\|`dark` | 미리보기용(공개는 사용자 토글) |
| `catColors` | (영속 안 함) | **`category.color`가 단일 소스(X-2 확정 A)**. 테마 스튜디오의 카테고리색 패널은 `category.color`에 write-through하는 편집기일 뿐, `theme_config`에 별도 저장하지 않음. 공개 칩은 `category.color` 직독 |

> **'리뷰'는 카테고리가 아니라 type(X-32)** — catColors 패널에서 제외하며, 리뷰 타입 칩·배지 색은 **accent 고정**(테마 일관성 유지).
> **X-2 확정**: 위 예시의 `catColors`는 테마 스튜디오 UI의 작업용 표현일 뿐이며, 실제 저장소는 `category.color`(카테고리 행)다. `theme_config`에는 `catColors`를 영속하지 않는다. 따라서 `home_layout`·기타 키와 달리 `theme_config`의 영속 키는 `preset/accent/tone/radius/font/mode`다.

### 6.8 `category.sub_tags`

카테고리 페이지 **서브탭 큐레이션**(X-23). 태그 slug 배열(순서 = 노출 순서).

```json
["전기차", "신차", "자율주행", "시승기", "모빌리티"]
```

- SUPER_ADMIN이 카테고리 관리 화면(추가/편집 모달)에서 편집. **존재하지 않는 태그 slug는 저장 시 제거**(화이트리스트 검증).
- 공개 노출: `Category` DTO의 `subTags`(api-spec 2.4) → 카테고리 페이지 서브탭 = **[전체] + sub_tags**. 탭 클릭 시 `GET /api/posts?category=&tag=` 필터.
- 헤더 `cat-bar`는 **카테고리만** 노출(X-23 — 레퍼런스의 전기차/모빌리티 칩은 서브탭으로 흡수). 카테고리 구성은 시드 4종(10.2)이 SSOT(레퍼런스 5종 구성 무시).

---

## 7. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 |
|---|---|---|---|
| D-1 | 리뷰 총평(verdict) 저장 위치 | (a) `review_detail.verdict_*` 컬럼 / (b) `body` HTML 내 | ✅ **확정 (a)** — verdict_* 컬럼 |
| D-2 | 태그 병합 이력 보존 | (a) 로그 없음 / (b) 병합 감사로그 | (a) MVP, 추후 audit_log |
| D-3 | 작성자 계정 삭제 정책 | (a) RESTRICT(삭제 금지) / (b) 비활성 플래그 | ✅ **확정 (b)** — `admin_user.is_active` 추가(v0.4), 하드삭제는 RESTRICT 유지 |
| D-4 | `category.color` ↔ `theme_config.catColors` 동기화 | (a) category 단일 소스 / (b) theme가 마스터 | ✅ **확정 (a)** — category.color 단일 소스, catColors 영속 제거(6.7) |
| D-5 | view_count 다중 인스턴스 | 현재 단일 인스턴스 전제(7.4) | 다중화 시 방안2/3 — 모델 영향 없음 |
| D-6 | 예약 발행 상태 표현 | (a) `PUBLISHED` + 미래 `published_at` / (b) `DRAFT` 유지 후 스케줄러가 전환 | ✅ **확정 (b)** — DRAFT 유지, 스케줄러가 PUBLISHED 전환 |

> ✅ **2026-06-12 일괄 확정**: 잔여 D-2(태그 병합 이력 — 로그 없음/MVP)·D-5(단일 인스턴스 유지)도 권장안대로 확정. 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.

---

## 8. 인덱스 & 검색 전략

### 8.1 기본 인덱스

| 테이블 | 인덱스 | 용도 |
|---|---|---|
| `post` | `post_slug_key` (UNIQUE slug) | slug 라우팅 |
| `post` | `post_pub_idx` (`status`, `published_at DESC`) | 발행글 목록·피드 |
| `post` | `post_category_idx` (`category_id`, `published_at DESC`) | 카테고리 목록 |
| `post` | `post_type_idx` (`type`, `published_at DESC`) | 기사/리뷰 필터 |
| `post` | `post_rank_idx` (`view_count DESC`) WHERE `status='PUBLISHED'` | 랭킹(부분 인덱스) |
| `post_tag` | `post_tag_tag_id_idx` (`tag_id`) | 태그별 글 |
| `category` | `category_slug_key` (UNIQUE) | |
| `tag` | `tag_slug_key`, `tag_name_key` (UNIQUE) | |
| `post_redirect` | `post_redirect_old_slug_key` (UNIQUE) | 301 폴백 |

> 리뷰 평점 정렬(`GET /api/posts?type=REVIEW&sort=rating`, X-18)은 `review_detail.overall_score` DESC 기준 — 리뷰 수가 적어 별도 인덱스 불필요(수천 건 도달 시 `review_detail(overall_score DESC)` 추가 검토).

### 8.2 검색(ILIKE) — pg_trgm

base_concept 4장: 검색은 **DB `ILIKE`(제목·본문) + 태그**. `ILIKE '%키워드%'`는 일반 B-tree로 못 타므로 **trigram GIN 인덱스** 도입:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX post_title_trgm_idx ON post USING gin (title gin_trgm_ops);
CREATE INDEX post_body_trgm_idx  ON post USING gin (body  gin_trgm_ops);
```
- 본문 GIN은 용량이 큼 → 초기엔 `title`만, 콘텐츠 증가 시 `body` 추가 검토.
- 추후 고도화(Meilisearch)는 14장 TODO.

---

## 9. 마이그레이션 계획 (Flyway)

> R2DBC는 마이그레이션을 직접 못 돌리므로 **Flyway는 JDBC 드라이버로 부팅 시 실행**(base_concept 4장).

| 버전 | 파일 | 내용 |
|---|---|---|
| V1 | `V1__init_schema.sql` | extension(pg_trgm) + 전체 테이블 + 제약 + 인덱스 |
| V2 | `V2__seed.sql` | 첫 SUPER_ADMIN + 기본 카테고리 + 기본 site_setting |
| V3+ | (이후) | 더미 콘텐츠(개발용, 운영 분리), 스키마 변경 |

- 더미 데이터(레퍼런스 기사/리뷰)는 운영 반영 금지 → **별도 프로파일/마이그레이션 위치**(`db/migration-dev`)로 분리 권장.
- 컨벤션: 파일명 `V{n}__{snake_desc}.sql`, 적용 후 수정 금지(새 버전으로).

---

## 10. 시드 데이터 (V2 개요)

### 10.1 첫 SUPER_ADMIN (base_concept 11장)
- `username`: 운영자 지정, `password_hash`: **BCrypt 해시로 시드**(평문 금지), `role='SUPER_ADMIN'`.
- `otp_enabled=false`, `otp_secret=NULL` → **첫 로그인 시 OTP 등록**.
- 운영 전 초기 비밀번호 변경 권장.

### 10.2 기본 카테고리 (레퍼런스 기준)
| slug | name | color(예시 oklch) | sort_order |
|---|---|---|---|
| `car` | 자동차 | `oklch(0.62 0.15 250)` | 1 |
| `it` | IT·테크 | `oklch(0.64 0.16 160)` | 2 |
| `news` | 뉴스 | `oklch(0.62 0.10 30)` | 3 |

> 이 **3종이 카테고리 구성의 SSOT**(X-23/X-32 — **'리뷰'는 카테고리가 아니라 type**이며 전용 허브 `/reviews`로 노출. 레퍼런스 프로토타입의 5종 구성·리뷰 카테고리는 무시). `description`·`sub_tags`는 시드에선 기본값(비움/`[]`) — 운영 중 카테고리 관리 화면에서 입력(X-22/X-23).

### 10.3 기본 `site_setting`
- `home_layout`: 기본 블록 구성(hero + feed + ranking + grid), `newsletter`는 `enabled=false`.
- `theme_config`: `preset='classic-amber'` 기본값.
- 나머지 키(`analytics` 등)는 빈/미설정.

---

## 부록 A. 향후 확장 테이블 (TODO)

base_concept 14장 — 현재 범위 외, 도입 시 추가.

| 테이블 | 용도 | 트리거 |
|---|---|---|
| `newsletter_subscriber` | 구독자(email, 상태, created_at) | 뉴스레터 도입 |
| `audit_log` | 관리자 행위 감사(태그 병합·설정 변경) | 운영 추적 필요 시 |
| `login_attempt` | 시도별 행 기록(IP·계정·시각·성공여부) — **IP 단위 영속 제한 + 감사 이력** | 계정 잠금은 `admin_user` 컬럼으로 처리(X-9). 다중 인스턴스·감사 필요 시 본 테이블 추가 |
| `media_asset` | 미디어 라이브러리(이미지 재사용) | 12.6 미디어 라이브러리 도입 |
| `post_view_daily` | 일별 조회수 이력(post_id·date·views) — 대시보드 delta("+이번 주"·"지난달 대비")·"최근 30일" 랭킹용 | 기간 통계 필요 시(X-21 — MVP는 누적 `view_count`만, 레퍼런스 대시보드의 delta 표시는 미구현) |

> 댓글은 Giscus/Disqus 임베드 권장(자체 테이블 불필요, 14장).

---

## 부록 B. 전체 DDL 스켈레톤 (V1 참고용)

> 실제 `V1__init_schema.sql` 작성 시 출발점. 제약·기본값은 위 본문 기준.

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE category (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        VARCHAR(120) NOT NULL UNIQUE,
  name        VARCHAR(80)  NOT NULL,
  color       TEXT         NOT NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  description VARCHAR(300),                           -- 카테고리 히어로 설명(X-22)
  sub_tags    JSONB        NOT NULL DEFAULT '[]'      -- 서브탭 태그 slug 배열(X-23)
);

CREATE TABLE admin_user (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'EDITOR'
                CHECK (role IN ('SUPER_ADMIN','EDITOR')),
  display_name  VARCHAR(60)  NOT NULL,
  bio           TEXT,
  avatar        TEXT,
  otp_secret    TEXT,
  otp_enabled   BOOLEAN      NOT NULL DEFAULT false,
  is_active       BOOLEAN    NOT NULL DEFAULT true,
  failed_attempts INT        NOT NULL DEFAULT 0,
  locked_until    TIMESTAMPTZ,
  last_failed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE post (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug             VARCHAR(200) NOT NULL UNIQUE,
  type             VARCHAR(10)  NOT NULL DEFAULT 'ARTICLE'
                   CHECK (type IN ('ARTICLE','REVIEW')),
  category_id      BIGINT       NOT NULL REFERENCES category(id) ON DELETE RESTRICT,
  status           VARCHAR(10)  NOT NULL DEFAULT 'DRAFT'
                   CHECK (status IN ('DRAFT','PUBLISHED')),
  layout           VARCHAR(10)  NOT NULL DEFAULT 'STANDARD'
                   CHECK (layout IN ('STANDARD','SINGLE')),
  title            VARCHAR(255) NOT NULL,
  dek              VARCHAR(500),
  body             TEXT         NOT NULL DEFAULT '',
  cover_image      TEXT,
  cover_image_alt  VARCHAR(255),
  author_id        BIGINT       NOT NULL REFERENCES admin_user(id) ON DELETE RESTRICT,
  read_minutes     INT,
  view_count       BIGINT       NOT NULL DEFAULT 0,
  published_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  meta_title       VARCHAR(255),
  meta_description VARCHAR(320),
  og_image         TEXT,
  canonical_url    TEXT,
  robots_index     BOOLEAN      NOT NULL DEFAULT true
);
CREATE INDEX post_pub_idx      ON post (status, published_at DESC);
CREATE INDEX post_category_idx ON post (category_id, published_at DESC);
CREATE INDEX post_type_idx     ON post (type, published_at DESC);
CREATE INDEX post_rank_idx     ON post (view_count DESC) WHERE status = 'PUBLISHED';
CREATE INDEX post_title_trgm_idx ON post USING gin (title gin_trgm_ops);

CREATE TABLE review_detail (
  post_id         BIGINT PRIMARY KEY REFERENCES post(id) ON DELETE CASCADE,
  overall_score   NUMERIC(2,1) NOT NULL CHECK (overall_score >= 0 AND overall_score <= 5),
  verdict_title   VARCHAR(255),
  verdict_summary TEXT,
  subject_name    VARCHAR(255),
  score_bars      JSONB NOT NULL DEFAULT '[]',
  pros            JSONB NOT NULL DEFAULT '[]',
  cons            JSONB NOT NULL DEFAULT '[]',
  quick_specs     JSONB NOT NULL DEFAULT '[]',
  spec_table      JSONB NOT NULL DEFAULT '[]'
);

CREATE TABLE tag (
  id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(80)  NOT NULL UNIQUE
);

CREATE TABLE post_tag (
  post_id BIGINT NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  tag_id  BIGINT NOT NULL REFERENCES tag(id)  ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
CREATE INDEX post_tag_tag_id_idx ON post_tag (tag_id);

CREATE TABLE post_redirect (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  old_slug   VARCHAR(200) NOT NULL UNIQUE,
  post_id    BIGINT NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_refresh_token (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_user_id BIGINT NOT NULL REFERENCES admin_user(id) ON DELETE CASCADE,
  token_hash    TEXT   NOT NULL UNIQUE,
  issued_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ,
  replaced_by   BIGINT REFERENCES admin_refresh_token(id) ON DELETE SET NULL
);
CREATE INDEX admin_refresh_token_user_idx ON admin_refresh_token (admin_user_id);

CREATE TABLE site_setting (
  key        VARCHAR(60) PRIMARY KEY,
  value      JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by BIGINT REFERENCES admin_user(id) ON DELETE SET NULL
);
```

---

## 부록 C. 데이터 생명주기 & 상태 전이

### C.1 `post` 상태 전이

```mermaid
stateDiagram-v2
    [*] --> DRAFT: 글 생성(autosave)
    DRAFT --> DRAFT: 임시저장·수정
    DRAFT --> PUBLISHED: 발행(published_at 기록 / 미래값=예약)
    PUBLISHED --> PUBLISHED: 수정(updated_at 갱신 + 캐시 무효화)
    PUBLISHED --> DRAFT: 발행 취소(noindex 복귀)
    DRAFT --> [*]: 삭제
    PUBLISHED --> [*]: 삭제(post_redirect 정리 / SEO 410 권장)
```

| 전이 | 트리거 | 부수효과 |
|---|---|---|
| 생성 → DRAFT | 에디터 진입·autosave | `robots_index` 무시하고 noindex |
| DRAFT → PUBLISHED | 발행 | `published_at` 기록(미래면 예약), 캐시 revalidate+purge(seo-rendering 9장), sitemap 갱신 |
| 예약 발행 | 스케줄러(12.5) | 도래 시각에 노출 + 캐시 무효화 |
| slug 변경(PUBLISHED) | 저장 | `post_redirect` 1행 추가(301) |
| PUBLISHED → DRAFT | 발행 취소 | 공개 목록·sitemap 제외, 캐시 무효화 |
| 삭제 | 삭제 | `review_detail`·`post_tag`·`post_redirect` CASCADE, 캐시 purge |

> 예약 발행 상태 표현은 [미결 D-6](#7-미결-결정-open-questions) 참조.

### C.2 `updated_at` 갱신 전략

R2DBC에는 JPA의 `@PreUpdate`가 없어 자동 갱신이 안 됨 → 택1:
- **(a) 애플리케이션 레벨(권장)** — 저장 직전 `updated_at = now()` 세팅. 명시적·테스트 용이.
- **(b) DB 트리거** — 직접 SQL 포함 모든 경로 보장:

```sql
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER post_touch_updated_at
  BEFORE UPDATE ON post
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
```

> 단일 진입점이면 (a), DB 차원 보증이 필요하면 (b). 혼용 시 (b)가 최종 보증.

### C.3 조회수 반영 (재확인)

`view_count`는 매 조회마다 UPDATE하지 않음(7.4). 버퍼 델타를 N초마다 일괄 반영:
```sql
UPDATE post SET view_count = view_count + :delta WHERE id = :id;
```
표시값 = `view_count`(DB) + 버퍼 미반영분. 랭킹은 `post_rank_idx`로 `ORDER BY view_count DESC`.

---

## 부록 D. 참조 무결성(FK) 요약

| FK | 참조 | ON DELETE | 이유 |
|---|---|---|---|
| `post.category_id` | category | RESTRICT | 글 매달린 카테고리 삭제 금지 |
| `post.author_id` | admin_user | RESTRICT | 작성 글 있는 계정 삭제 금지(→ 비활성 권장, D-3) |
| `review_detail.post_id` | post | CASCADE | 글 삭제 시 리뷰 상세 동반 삭제 |
| `post_tag.post_id` | post | CASCADE | 글 삭제 시 연결 정리 |
| `post_tag.tag_id` | tag | CASCADE | 태그 삭제 시 연결 정리 |
| `post_redirect.post_id` | post | CASCADE | 글 삭제 시 리다이렉트 정리 |
| `admin_refresh_token.admin_user_id` | admin_user | CASCADE | 계정 삭제 시 토큰 폐기 |
| `admin_refresh_token.replaced_by` | self | SET NULL | 회전 체인 끊김 허용 |
| `site_setting.updated_by` | admin_user | SET NULL | 수정자 계정 삭제돼도 설정 보존 |

> 삭제 UX: RESTRICT인 `category`는 "글 이동 후 삭제" 플로우 필요. `tag`는 CASCADE라 연결만 끊기고 글은 보존.

---

## 부록 E. R2DBC 엔티티 매핑 가이드

base_concept 4장 — Spring Data **R2DBC**(JPA 아님) 기준.

| DB | R2DBC 매핑 | 비고 |
|---|---|---|
| `BIGINT IDENTITY` PK | `@Id Long id` | INSERT 시 null → DB 채번 |
| `VARCHAR + CHECK`(enum) | `String` + 도메인 `enum` 변환 | DB가 값 보증 |
| `TIMESTAMPTZ` | `OffsetDateTime` / `Instant` | UTC 일관 |
| `JSONB` | `String` + Jackson(권장) 또는 `io.r2dbc...Json` | 아래 주석 |
| `NUMERIC(2,1)` | `BigDecimal` | overall_score |
| `BOOLEAN` | `Boolean` | |

- **JSONB**: 도메인에선 `String` 컬럼 매핑 후 컨버터(`@Writing/@ReadingConverter`)로 `List<ScoreBar>` 등 POJO 직렬화 권장(다루기 단순).
- **1:1 `review_detail`**: 공유 PK라 자동 연관 없음 → `ReviewDetailRepository` 별도, `post_id`로 조회/저장. INSERT 시 `post_id` 직접 지정(`isNew` 처리 또는 `R2dbcEntityTemplate.insert`).
- **복합키 `post_tag`**: R2DBC 복합 `@Id` 미지원 → `@Id` 없는 매핑 + 커스텀 쿼리, 또는 `R2dbcEntityTemplate`/직접 SQL. 태그 set 갱신은 "전체 삭제 후 재삽입" 또는 차집합.
- **페이징**: `Pageable` 부분 지원 → 목록은 `@Query` + `LIMIT/OFFSET` 또는 keyset(api-spec 페이징 규약과 정합).

---

## 부록 F. 샘플 데이터 (개발용)

> 운영 시드(V2)와 분리된 개발용 더미. 채번 PK라 `author_id`/`category_id`는 시드 결과에 맞춰 지정.

**ARTICLE**
```json
{
  "slug": "현대차-아이오닉-9-공개",
  "type": "ARTICLE", "category_id": 1, "status": "PUBLISHED", "layout": "STANDARD",
  "title": "현대차, 대형 전기 SUV '아이오닉 9' 공개",
  "dek": "3열 7인승 플래그십 EV…",
  "body": "<p>현대자동차가…</p>",
  "cover_image": "/uploads/ioniq9-cover.webp", "cover_image_alt": "아이오닉 9 전측면",
  "author_id": 1, "read_minutes": 4, "published_at": "2026-06-10T01:00:00Z", "robots_index": true
}
```

**REVIEW (post + review_detail)**
```json
{
  "post": {
    "slug": "테슬라-모델y-주니퍼-시승기", "type": "REVIEW", "category_id": 1,
    "status": "PUBLISHED", "layout": "STANDARD", "title": "테슬라 모델 Y 주니퍼 시승기",
    "dek": "가장 거슬리던 단점을 정확히 손봤다", "author_id": 1
  },
  "review_detail": {
    "overall_score": 4.5,
    "subject_name": "테슬라 모델 Y 주니퍼",
    "verdict_title": "완성도를 끌어올린 베스트셀러",
    "verdict_summary": "대대적 변화는 아니지만 가장 거슬리던 단점들을 정확히 손봤다.",
    "score_bars": [
      { "label": "주행 성능", "score": 4.5 },
      { "label": "실내·정숙성", "score": 4.6 }
    ],
    "pros": ["한층 조용해진 실내", "부드러운 승차감과 고속 안정성"],
    "cons": ["방향지시등 버튼이 스티어링 휠로 이동", "정면 계기판 부재"],
    "quick_specs": [
      { "label": "가격", "value": "5,499만원~" },
      { "label": "주행거리", "value": "511 km" }
    ],
    "spec_table": [
      { "group": "파워트레인", "rows": [{ "label": "구동", "value": "듀얼모터 AWD" }] }
    ]
  }
}
```
