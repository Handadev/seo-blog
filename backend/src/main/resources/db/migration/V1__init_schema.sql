-- =============================================================================
-- V1__init_schema.sql
-- 전체 스키마 초기화 — WowInfo 블로그 플랫폼
-- SSOT: doc/spec/data-model.md 부록 B / §4 / §8 / 부록 D
-- 적용 후 수정 금지 (Flyway checksum 검증)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. 확장
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- 2. category — 카테고리
--    §4.1 / FK 정책: post.category_id→category RESTRICT (부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE category (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        VARCHAR(120) NOT NULL UNIQUE,
  name        VARCHAR(80)  NOT NULL,
  color       TEXT         NOT NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  description VARCHAR(300),                        -- 카테고리 히어로 설명문 (X-22)
  sub_tags    JSONB        NOT NULL DEFAULT '[]'   -- 서브탭 큐레이션 태그 slug 배열 (X-23, §6.8)
);

-- ---------------------------------------------------------------------------
-- 3. admin_user — 관리자 계정 (= 작성자)
--    §4.2 / 삭제는 is_active=false 비활성화로 처리 (X-1, D-3)
-- ---------------------------------------------------------------------------
CREATE TABLE admin_user (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username        VARCHAR(50)  NOT NULL UNIQUE,
  password_hash   TEXT         NOT NULL,           -- BCrypt 해시 (~60자), 응답 DTO 노출 금지
  role            VARCHAR(20)  NOT NULL DEFAULT 'EDITOR'
                  CHECK (role IN ('SUPER_ADMIN', 'EDITOR')),
  display_name    VARCHAR(60)  NOT NULL,
  bio             TEXT,
  avatar          TEXT,
  otp_secret      TEXT,                            -- TOTP base32 시크릿 (at-rest 암호화 권장, X-10)
  otp_enabled     BOOLEAN      NOT NULL DEFAULT false,
  is_active       BOOLEAN      NOT NULL DEFAULT true,   -- false 시 로그인 거부 (X-1)
  failed_attempts INT          NOT NULL DEFAULT 0,      -- 연속 로그인 실패 횟수 (X-9)
  locked_until    TIMESTAMPTZ,                          -- 계정 잠금 해제 시각, NULL=잠금 없음 (X-9)
  last_failed_at  TIMESTAMPTZ,                          -- 마지막 실패 시각 (backoff 관측용)
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_login_at   TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- 4. post — 글 (기사 + 리뷰 통합)
--    §4.3
--    FK: category_id→category RESTRICT, author_id→admin_user RESTRICT (부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE post (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug             VARCHAR(200) NOT NULL UNIQUE,
  type             VARCHAR(10)  NOT NULL DEFAULT 'ARTICLE'
                   CHECK (type IN ('ARTICLE', 'REVIEW')),
  category_id      BIGINT       NOT NULL REFERENCES category(id) ON DELETE RESTRICT,
  status           VARCHAR(10)  NOT NULL DEFAULT 'DRAFT'
                   CHECK (status IN ('DRAFT', 'PUBLISHED')),
  layout           VARCHAR(10)  NOT NULL DEFAULT 'STANDARD'
                   CHECK (layout IN ('STANDARD', 'SINGLE')),
  title            VARCHAR(255) NOT NULL,
  dek              VARCHAR(500),
  body             TEXT         NOT NULL DEFAULT '',   -- TipTap HTML (저장 전 살균, §10.1)
  cover_image      TEXT,
  cover_image_alt  VARCHAR(255),
  author_id        BIGINT       NOT NULL REFERENCES admin_user(id) ON DELETE RESTRICT,
  read_minutes     INT,
  view_count       BIGINT       NOT NULL DEFAULT 0,   -- 메모리 버퍼 플러시 대상 (§7.4)
  published_at     TIMESTAMPTZ,                       -- 미래값 = 예약 발행 (D-6)
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  meta_title       VARCHAR(255),
  meta_description VARCHAR(320),
  og_image         TEXT,
  canonical_url    TEXT,
  robots_index     BOOLEAN      NOT NULL DEFAULT true  -- DRAFT는 앱 레벨서 noindex 강제
);

-- post 인덱스 (§8.1)
CREATE INDEX post_pub_idx          ON post (status, published_at DESC);
CREATE INDEX post_category_idx     ON post (category_id, published_at DESC);
CREATE INDEX post_type_idx         ON post (type, published_at DESC);
CREATE INDEX post_rank_idx         ON post (view_count DESC) WHERE status = 'PUBLISHED';  -- 부분 인덱스
CREATE INDEX post_title_trgm_idx   ON post USING gin (title gin_trgm_ops);
-- CREATE INDEX post_body_trgm_idx ON post USING gin (body gin_trgm_ops);  -- 보류: 용량 큼, 콘텐츠 증가 시 추가 검토 (§8.2)

-- ---------------------------------------------------------------------------
-- 5. review_detail — 리뷰 전용 상세 (1:1)
--    §4.4 / PK = FK (공유 PK)
--    FK: post_id→post CASCADE (글 삭제 시 동반 삭제, 부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE review_detail (
  post_id         BIGINT PRIMARY KEY REFERENCES post(id) ON DELETE CASCADE,
  overall_score   NUMERIC(2,1) NOT NULL CHECK (overall_score >= 0 AND overall_score <= 5),
  verdict_title   VARCHAR(255),
  verdict_summary TEXT,
  subject_name    VARCHAR(255),                    -- 리뷰 대상 제품명 (JSON-LD itemReviewed.name)
  score_bars      JSONB NOT NULL DEFAULT '[]',     -- 항목별 점수 막대 (§6.1)
  pros            JSONB NOT NULL DEFAULT '[]',     -- 좋았던 점 (§6.2)
  cons            JSONB NOT NULL DEFAULT '[]',     -- 아쉬운 점 (§6.2)
  quick_specs     JSONB NOT NULL DEFAULT '[]',     -- 핵심 스펙 4종 (§6.3)
  spec_table      JSONB NOT NULL DEFAULT '[]'      -- 상세 스펙표 그룹 2단 구조 (§6.4)
);

-- ---------------------------------------------------------------------------
-- 6. tag — 태그
--    §4.5
-- ---------------------------------------------------------------------------
CREATE TABLE tag (
  id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(80)  NOT NULL UNIQUE
);

-- ---------------------------------------------------------------------------
-- 7. post_tag — 글-태그 연결 (복합 PK)
--    §4.5
--    FK: post_id→post CASCADE, tag_id→tag CASCADE (부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE post_tag (
  post_id BIGINT NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  tag_id  BIGINT NOT NULL REFERENCES tag(id)  ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

CREATE INDEX post_tag_tag_id_idx ON post_tag (tag_id);  -- 태그별 글 조회용 (§8.1)

-- ---------------------------------------------------------------------------
-- 8. post_redirect — slug 변경 301 매핑
--    §4.6
--    FK: post_id→post CASCADE (글 삭제 시 리다이렉트 정리, 부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE post_redirect (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  old_slug   VARCHAR(200) NOT NULL UNIQUE,
  post_id    BIGINT NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 9. admin_refresh_token — Refresh 토큰 (서버측 무효화/회전)
--    §4.7
--    FK: admin_user_id→admin_user CASCADE, replaced_by→self SET NULL (부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE admin_refresh_token (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_user_id BIGINT NOT NULL REFERENCES admin_user(id) ON DELETE CASCADE,
  token_hash    TEXT   NOT NULL UNIQUE,              -- SHA-256 단방향 해시 (원문 저장 금지)
  issued_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,                -- 7~14일
  revoked_at    TIMESTAMPTZ,                         -- 로그아웃·회전 시 기록
  replaced_by   BIGINT REFERENCES admin_refresh_token(id) ON DELETE SET NULL  -- 회전 체인
);

CREATE INDEX admin_refresh_token_user_idx ON admin_refresh_token (admin_user_id);

-- ---------------------------------------------------------------------------
-- 10. site_setting — 사이트 설정 (key-value JSONB)
--     §4.8 / PK = key
--     FK: updated_by→admin_user SET NULL (수정자 삭제돼도 설정 보존, 부록 D)
-- ---------------------------------------------------------------------------
CREATE TABLE site_setting (
  key        VARCHAR(60) PRIMARY KEY,
  value      JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by BIGINT REFERENCES admin_user(id) ON DELETE SET NULL
);
