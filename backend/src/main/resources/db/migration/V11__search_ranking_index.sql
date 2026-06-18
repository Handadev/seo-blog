-- ============================================================================
-- V11 — 검색·랭킹 인덱스 보강 (성능 개선)
-- ----------------------------------------------------------------------------
-- 배경(repository 성능 감사): 공개 검색은 (title ILIKE '%q%' OR body ILIKE '%q%') 이고
--   title 은 V1 의 post_title_trgm_idx(gin_trgm_ops)가 '%q%' 도 가속하지만, body 는 trgm 인덱스를
--   V1 에서 "용량 큼"으로 보류해 본문 매칭이 매 검색마다 순차 스캔(+count 재스캔)이었다. 콘텐츠가
--   늘수록 검색 지연이 선형 증가하는 병목이라, body trgm GIN 을 활성화해 ILIKE '%q%' 를 인덱스 스캔으로
--   전환한다(검색어 trigram 3자 이상에서 효과). 쓰기/디스크 비용을 감수하는 스케일 레버.
--
-- 또한 인기 랭킹의 카테고리 한정(ranking(category)) 은 기존 post_rank_idx(view_count) WHERE
--   status='PUBLISHED' 가 category 를 포함하지 않아 부분 활용이었다. (category_id, view_count DESC)
--   부분 인덱스를 추가해 카테고리별 랭킹도 인덱스로 정렬·필터한다.
--
-- 인덱스 추가만 — 데이터/스키마 불변(기존 V1~V10 checksum 무관). 적용 후 수정 금지.
--
-- 빌드 락(의식적 결정): 비-CONCURRENTLY CREATE INDEX 는 빌드 동안 post 쓰기를 잠근다(발행/편집).
--   본 블로그 규모에서 post 건수가 작아 빌드는 짧고, 배포 시 Flyway 마이그레이션 중 짧은 쓰기 락은 수용 가능 →
--   CONCURRENTLY(비트랜잭션 마이그레이션 필요 + 실패 시 INVALID 인덱스 잔존 복잡성)는 채택하지 않는다.
--   대규모로 커지면 그때 CONCURRENTLY 별도 마이그레이션으로 재검토.
-- ============================================================================

-- 본문 부분일치(ILIKE '%q%') 가속 — title 과 동일한 trigram GIN.
CREATE INDEX post_body_trgm_idx ON post USING gin (body gin_trgm_ops);

-- 카테고리 한정 인기 랭킹 — 발행 글만(부분 인덱스).
CREATE INDEX post_rank_category_idx ON post (category_id, view_count DESC) WHERE status = 'PUBLISHED';
