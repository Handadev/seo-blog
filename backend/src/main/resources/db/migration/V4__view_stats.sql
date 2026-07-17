-- M26: 조회수 통계 롤업 (doc/design-m26-view-stats.md).
-- V1~V3 수정 금지(Flyway 체크섬) — 신규 테이블로 추가.
--
-- day 는 KST(Asia/Seoul) 기준이며 flush 시점이 아니라 increment 시점에 확정한다(M26-D3).
--   → 23:59:58 조회가 00:00:30 에 flush 돼도 전날로 귀속된다.
-- 과거 소급 불가(C-1): 이 마이그레이션 적용 시점부터만 쌓인다.
--   → sum(views) < post.view_count 는 영구히 성립하며 버그가 아니다.
-- 쓰기는 InMemoryCountingService 의 60초 배치 flush 만(요청당 DB 무접근, NFR-11 승계).

-- ---------------------------------------------------------------------------
-- 1. post_source_daily — 글별 × 유입 성격 일별 롤업 (M26-D2 하이브리드)
--    source 로 합산하면 글별 일일 조회수가 나오므로 별도 post_view_daily 를 두지 않는다(M26-D2b).
--    행 상한: 글수 × 5(source 종류) × 일수 — 공격받아도 source 는 5종을 넘을 수 없어 구조적으로 bounded.
-- ---------------------------------------------------------------------------
CREATE TABLE post_source_daily (
  day     DATE        NOT NULL,
  post_id BIGINT      NOT NULL REFERENCES post(id) ON DELETE CASCADE,  -- 글 삭제 시 통계도 소멸(M26-D7)
  source  VARCHAR(10) NOT NULL
          CHECK (source IN ('SEARCH', 'SOCIAL', 'REFERRAL', 'DIRECT', 'INTERNAL')),
  views   BIGINT      NOT NULL DEFAULT 0,
  PRIMARY KEY (day, post_id, source)
);

-- PK(day, ...) 가 총계 추이·글별 랭킹(기간 스캔 후 집계)을 커버한다.
-- "이 글의 추이"(WHERE post_id = ?)는 day 선두 PK 를 탈 수 없어 별도 인덱스가 필요하다.
CREATE INDEX post_source_daily_post_idx ON post_source_daily (post_id, day);

-- ---------------------------------------------------------------------------
-- 2. referrer_daily — 사이트 전체 × 유입 호스트 일별 롤업 (M26-D2)
--    post_id 를 두지 않는다 — host × post 교차는 D-2 에서 의도적으로 포기했다.
--    추가하면 행 상한이 '500 호스트 × 조회된 글 수'(하루 25만 행)로 무너진다.
--    host: 정규화·상한 처리된 값(M26-D5). 하루 고유 호스트 500 초과분은 '(other)' 로 접힌다.
--          괄호 버킷 '(direct)'·'(internal)'·'(other)' 는 실제 호스트명이 될 수 없어 충돌하지 않는다.
--          풀 URL 미저장(M26-D11) — 브라우저 기본 Referrer-Policy 가 크로스 오리진에 origin 만 준다.
--    source: host 에 함수 종속이나 조회 시 조인 제거를 위해 비정규화 수용(M26-D8).
--            분류 규칙이 바뀌어도 과거 행은 옛 값을 유지한다(재분류 필요 시 일회성 UPDATE).
--    행 상한: 500 호스트/일 = 연 18만 행.
-- ---------------------------------------------------------------------------
CREATE TABLE referrer_daily (
  day    DATE         NOT NULL,
  host   VARCHAR(120) NOT NULL,
  source VARCHAR(10)  NOT NULL
         CHECK (source IN ('SEARCH', 'SOCIAL', 'REFERRAL', 'DIRECT', 'INTERNAL')),
  views  BIGINT       NOT NULL DEFAULT 0,
  PRIMARY KEY (day, host)
);

-- 조회 패턴(WHERE day BETWEEN … GROUP BY host)은 PK(day, host) 범위 스캔으로 커버된다 — 추가 인덱스 불필요.
-- 부팅 시 당일 고유 호스트 집합 복원(WHERE day = today)도 동일 PK 를 탄다.

-- ---------------------------------------------------------------------------
-- 정합성 자체 검증(M26-D6): 같은 날 두 테이블의 views 합이 일치한다.
--   SELECT (SELECT COALESCE(sum(views),0) FROM post_source_daily WHERE day = :d)
--        = (SELECT COALESCE(sum(views),0) FROM referrer_daily    WHERE day = :d);
-- '(internal)' 을 버리지 않고 기록하는 이유이며, 통합 테스트의 회귀 가드로 사용한다.
-- ---------------------------------------------------------------------------
