-- ============================================================================
-- V8 — 기본 푸터 메뉴 시드 (M20.3 후속)
-- ----------------------------------------------------------------------------
-- 배경: M20.3 푸터 하이브리드 CMS 도입 시 SiteFooter 가 "DB 그룹이 하나라도 있으면
--   기존 하드코딩 컬럼(콘텐츠·회사·이용안내)을 통째로 폴백 해제"하는 all-or-nothing 구조라,
--   운영자가 그룹을 하나 추가하면 기존 메뉴가 전부 사라지는 문제가 있었다.
-- 해결: 기존 3컬럼을 DB(footer_group/footer_link)에 시드해 처음부터 /admin/footer 에서
--   전부 보이고 편집·순서변경·추가가 가능하게 한다. 이후 그룹 추가는 "대체"가 아니라 "추가".
--   (하드코딩 폴백은 DB fetch 실패 시 안전망으로만 코드에 남는다 — NFR-8.)
--
-- 링크는 코드 유지 라우트(/about·/terms·/category/... — 법적/소개/카테고리)를 가리키므로
--   external_href(내부 루트상대 경로)로 저장한다(page_slug 는 커스텀 /p/{slug} 페이지 전용).
--   콘텐츠 컬럼은 V2 기본 카테고리(car/it/news) + 리뷰 스냅샷이다. 인스턴스별 추가 카테고리는
--   운영자가 /admin/footer 에서 직접 추가한다(자동 반영 아님 — 풀 수동 관리 결정).
-- ============================================================================

INSERT INTO footer_group (title, sort_order) VALUES
  ('콘텐츠', 0),
  ('회사', 1),
  ('이용 안내', 2);

INSERT INTO footer_link (group_id, label, page_slug, external_href, sort_order)
SELECT g.id, v.label, NULL, v.href, v.ord
FROM (VALUES
  ('콘텐츠',    '자동차',          '/category/car',   0),
  ('콘텐츠',    'IT·테크',         '/category/it',    1),
  ('콘텐츠',    '뉴스',            '/category/news',  2),
  ('콘텐츠',    '리뷰',            '/reviews',        3),
  ('회사',      '사이트 소개',      '/about',          0),
  ('회사',      '문의하기',         '/contact',        1),
  ('이용 안내', '이용약관',         '/terms',          0),
  ('이용 안내', '개인정보처리방침', '/privacy',        1),
  ('이용 안내', '제휴 표시 안내',   '/affiliate',      2)
) AS v(grp, label, href, ord)
JOIN footer_group g ON g.title = v.grp;
