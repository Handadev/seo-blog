-- =============================================================================
-- V3__media.sql
-- 영구 미디어 라이브러리 (M13) — 업로드 이미지를 DB 에 영구 기록해 전 포스트 재사용.
-- SSOT: doc/tasks.md ## M13 (결정 M13-D1~D8)
-- 적용 후 수정 금지 (Flyway checksum 검증)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- media — 업로드 이미지 영구 레코드 (M13-D1)
--   업로드(본문·커버/OG) 1경로 공통화로 기록. 라이브러리는 이 테이블을 페이징 조회한다.
--   멀티 인스턴스는 공유 pg + DB 분리이므로 테이블은 인스턴스(사이트)별로 격리(별도 처리 불필요).
--   FK: uploaded_by → admin_user SET NULL (업로더 삭제돼도 미디어 보존, 부록 D 정책 정합).
-- ---------------------------------------------------------------------------
CREATE TABLE media (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  url               TEXT         NOT NULL,            -- 기본(base) 이미지 공개 URL (/uploads/...)
  variants          JSONB        NOT NULL DEFAULT '{}',  -- 사이즈명→URL 맵(thumb/body/large 또는 original)
  alt               VARCHAR(255),                     -- 대체 텍스트(옵션)
  width             INT          NOT NULL,            -- base 변환본 너비(px)
  height            INT          NOT NULL,            -- base 변환본 높이(px)
  format            VARCHAR(10)  NOT NULL,            -- 해석된 저장 포맷(webp/avif/jpg/png/gif)
  size_bytes        BIGINT       NOT NULL,            -- base 변환본 바이트 크기
  content_hash      CHAR(64)     NOT NULL,            -- 원본 바이트 SHA-256 hex (dedup 키)
  original_filename VARCHAR(120),                     -- 표시·검색용 파일명(D8, 저장경로 미반영)
  usage             VARCHAR(20),                      -- body|cover|og (nullable, 출처 메타)
  uploaded_by       BIGINT REFERENCES admin_user(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- dedup(D1b): (원본 SHA-256, 해석된 포맷) 복합 UNIQUE — 같은 파일·같은 포맷 재업로드 시 기존 레코드 반환.
  CONSTRAINT media_hash_format_uk UNIQUE (content_hash, format)
);

-- 최신순 페이징(라이브러리 목록 기본 정렬).
CREATE INDEX media_created_at_idx ON media (created_at DESC);
