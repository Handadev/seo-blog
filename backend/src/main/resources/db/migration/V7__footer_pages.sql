-- M20.3 (#1) — 푸터 하이브리드 CMS.
-- 푸터 메뉴(대분류 footer_group + 링크 footer_link)를 DB화하고, 일반 페이지(page)를 에디터로 작성한다.
-- 개인정보/이용약관 등 법적 페이지는 코드에 유지(사업자정보 동적주입·법적 정확성) — 여기 page 모델 밖.

-- ---------------------------------------------------------------------------
-- page — 일반 페이지(에디터 작성 본문). 공개 라우트 /p/{slug}.
--   body 는 TipTap HTML(저장 시 HtmlSanitizer 통과 — 앱 레벨 저장 XSS 차단).
-- ---------------------------------------------------------------------------
CREATE TABLE page (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        VARCHAR(120) NOT NULL UNIQUE,
  title       VARCHAR(200) NOT NULL,
  body        TEXT         NOT NULL DEFAULT '',
  sort_order  INT          NOT NULL DEFAULT 0,
  published   BOOLEAN      NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- footer_group — 푸터 대분류(컬럼 제목). footer_link 의 부모.
-- ---------------------------------------------------------------------------
CREATE TABLE footer_group (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       VARCHAR(80)  NOT NULL,
  sort_order  INT          NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- footer_link — 푸터 링크. page_slug(내부 /p/{slug}) 또는 external_href 중 정확히 하나(앱 검증).
--   group 삭제 시 링크도 함께 삭제(CASCADE).
-- ---------------------------------------------------------------------------
CREATE TABLE footer_link (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_id      BIGINT       NOT NULL REFERENCES footer_group(id) ON DELETE CASCADE,
  label         VARCHAR(80)  NOT NULL,
  page_slug     VARCHAR(120),
  external_href TEXT,
  sort_order    INT          NOT NULL DEFAULT 0
);

CREATE INDEX idx_footer_link_group ON footer_link(group_id);
