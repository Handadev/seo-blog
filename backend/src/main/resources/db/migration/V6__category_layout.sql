-- M20.2 (#2) — 카테고리별 레이아웃 빌더.
-- 카테고리마다 개별 공개 레이아웃(홈빌더와 동일 블록 구조)을 둔다.
-- 값은 home_layout 과 동형: [{type, enabled, opts}] 배열(앱 레벨서 type allowlist·opts 화이트리스트 검증).
-- 빈 배열이면 프론트가 현행 기본 페이지(글 그리드)로 폴백한다.
ALTER TABLE category ADD COLUMN layout JSONB NOT NULL DEFAULT '[]'::jsonb;
