-- =============================================================================
-- V2__seed.sql
-- 운영 기본 시드 — 첫 SUPER_ADMIN + 기본 카테고리 3종 + site_setting 2행
-- SSOT: doc/spec/data-model.md §10 / §6.6~6.7
-- 적용 후 수정 금지 (Flyway checksum 검증)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. 첫 SUPER_ADMIN (§10.1)
--    초기 비밀번호: admin1234!  — 운영 전 반드시 변경 권장
--    otp_secret=NULL → 첫 로그인 시 OTP 등록
-- ---------------------------------------------------------------------------
INSERT INTO admin_user (username, password_hash, role, display_name, otp_enabled, otp_secret, is_active)
VALUES (
  'admin',
  '$2a$10$XiRywCQvko4y31bn/wvmheL8rIWOw2xuX60xG7tSqNtma0BUDTxSe',  -- BCrypt(admin1234!, cost=10) — 운영 전 변경 권장
  'SUPER_ADMIN',
  '운영자',
  false,
  NULL,
  true
);

-- ---------------------------------------------------------------------------
-- 2. 기본 카테고리 3종 (§10.2, X-32 — '리뷰'는 카테고리가 아니라 type)
--    description/sub_tags는 운영 중 카테고리 관리 화면에서 입력 (X-22/X-23)
-- ---------------------------------------------------------------------------
INSERT INTO category (slug, name, color, sort_order, description, sub_tags)
VALUES
  ('car',  '자동차',   'oklch(0.62 0.15 250)', 1, NULL, '[]'),
  ('it',   'IT·테크',  'oklch(0.64 0.16 160)', 2, NULL, '[]'),
  ('news', '뉴스',     'oklch(0.62 0.10 30)',  3, NULL, '[]');

-- ---------------------------------------------------------------------------
-- 3. site_setting — home_layout (§10.3, §6.6)
--    기본 블록: hero + feed + ranking + grid
--    newsletter는 enabled=false (14장 TODO)
-- ---------------------------------------------------------------------------
INSERT INTO site_setting (key, value, updated_by)
VALUES (
  'home_layout',
  '[
    {"type": "hero",     "enabled": true,  "opts": {"title": "헤드라인", "source": "auto"}},
    {"type": "feed",     "enabled": true,  "opts": {"title": "최신 소식", "sort": "latest", "category": null, "postType": "all", "count": 6, "inAd": true}},
    {"type": "ranking",  "enabled": true,  "opts": {"title": "많이 본", "count": 10}},
    {"type": "grid",     "enabled": true,  "opts": {"title": "", "sort": "popular", "category": null, "postType": "all", "count": 6, "cols": 3}},
    {"type": "newsletter","enabled": false, "opts": {"title": "구독", "desc": "새 글을 이메일로 받아보세요."}}
  ]'::jsonb,
  NULL
);

-- ---------------------------------------------------------------------------
-- 4. site_setting — theme_config (§10.3, §6.7)
--    catColors는 영속 안 함 — category.color 가 단일 소스 (X-2)
-- ---------------------------------------------------------------------------
INSERT INTO site_setting (key, value, updated_by)
VALUES (
  'theme_config',
  '{
    "preset": "classic-amber",
    "accent": "oklch(0.70 0.15 60)",
    "tone":   "warm",
    "radius": 14,
    "font":   "pretendard",
    "mode":   "light"
  }'::jsonb,
  NULL
);
