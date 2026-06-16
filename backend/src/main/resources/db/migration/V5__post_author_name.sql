-- M19.8 — 글별 작성자명 override (선택).
-- NULL 이면 글의 author_id(admin_user) displayName 을 그대로 노출, 값이 있으면 공개 상세에서 우선.
-- 일반 텍스트(HTML 아님) — 앱 레벨서 trim·≤60·제어문자 제거 후 저장한다.
ALTER TABLE post ADD COLUMN author_name VARCHAR(60);
