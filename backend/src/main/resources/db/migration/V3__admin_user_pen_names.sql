-- M25: 작성자 필명 목록 (admin_user.pen_names JSONB 배열).
-- V1 baseline 수정 금지(Flyway 체크섬) — ADD COLUMN 으로 추가.
ALTER TABLE admin_user
    ADD COLUMN pen_names JSONB NOT NULL DEFAULT '[]'::jsonb;
