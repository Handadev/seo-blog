-- =============================================================================
-- V100__dev_seed.sql
-- 개발용 더미 데이터 — local 프로파일 전용 (db/migration-dev)
-- SSOT: doc/spec/data-model.md 부록 F / §9
-- prod(db/migration only)에는 절대 적재되지 않음
-- 적용 후 수정 금지 (Flyway checksum)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. 태그 생성
-- ---------------------------------------------------------------------------
INSERT INTO tag (slug, name) VALUES
  ('전기차',    '전기차'),
  ('신차',      '신차'),
  ('자율주행',  '자율주행'),
  ('시승기',    '시승기'),
  ('모빌리티',  '모빌리티'),
  ('ai',        'AI'),
  ('스마트폰',  '스마트폰'),
  ('반도체',    '반도체'),
  ('정책',      '정책'),
  ('산업',      '산업');

-- ---------------------------------------------------------------------------
-- 2. 부록 F — ARTICLE 샘플 (PUBLISHED)
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  cover_image, cover_image_alt, author_id, read_minutes,
                  published_at, robots_index)
VALUES (
  '현대차-아이오닉-9-공개',
  'ARTICLE', 1, 'PUBLISHED', 'STANDARD',
  '현대차, 대형 전기 SUV ''아이오닉 9'' 공개',
  '3열 7인승 플래그십 EV…',
  '<p>현대자동차가 대형 전기 SUV 아이오닉 9을 공개했다. 3열 7인승 플래그십 모델로, 1회 충전 주행거리 500km 이상을 목표로 한다.</p>',
  '/uploads/ioniq9-cover.webp', '아이오닉 9 전측면',
  1, 4, '2026-06-10T01:00:00Z', true
);

-- ---------------------------------------------------------------------------
-- 3. 부록 F — REVIEW 샘플 (PUBLISHED) + review_detail 전 필드
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  cover_image, cover_image_alt, author_id, read_minutes,
                  published_at, robots_index)
VALUES (
  '테슬라-모델y-주니퍼-시승기',
  'REVIEW', 1, 'PUBLISHED', 'STANDARD',
  '테슬라 모델 Y 주니퍼 시승기',
  '가장 거슬리던 단점을 정확히 손봤다',
  '<p>테슬라가 모델 Y를 대거 개선한 주니퍼 버전을 출시했다. 실내 정숙성과 승차감이 크게 향상됐다.</p>',
  '/uploads/modely-juniper-cover.webp', '테슬라 모델 Y 주니퍼 측면',
  1, 8, '2026-06-08T02:00:00Z', true
);

INSERT INTO review_detail (
  post_id, overall_score, subject_name,
  verdict_title, verdict_summary,
  score_bars, pros, cons, quick_specs, spec_table
)
SELECT
  p.id,
  4.5,
  '테슬라 모델 Y 주니퍼',
  '완성도를 끌어올린 베스트셀러',
  '대대적 변화는 아니지만 가장 거슬리던 단점들을 정확히 손봤다.',
  '[
    {"label": "주행 성능",    "score": 4.5},
    {"label": "실내·정숙성", "score": 4.6},
    {"label": "충전 편의성", "score": 4.2},
    {"label": "가성비",       "score": 4.3}
  ]'::jsonb,
  '["한층 조용해진 실내 — 노면·풍절음이 확실히 줄었다", "부드러워진 승차감과 고속 안정성", "개선된 인테리어 마감"]'::jsonb,
  '["방향지시등 버튼이 스티어링 휠로 이동 — 초반 적응 필요", "정면 계기판 부재", "트렁크 용량 소폭 감소"]'::jsonb,
  '[
    {"label": "가격",     "value": "5,499만원~"},
    {"label": "주행거리", "value": "511 km"},
    {"label": "구동",     "value": "듀얼모터 AWD"},
    {"label": "출력",     "value": "378 hp"}
  ]'::jsonb,
  '[
    {"group": "파워트레인", "rows": [
      {"label": "구동방식", "value": "듀얼모터 AWD"},
      {"label": "출력",     "value": "378 hp"},
      {"label": "최대토크", "value": "493 Nm"}
    ]},
    {"group": "주행", "rows": [
      {"label": "주행거리(WLTP)", "value": "511 km"},
      {"label": "최고속도",       "value": "217 km/h"},
      {"label": "0→100km/h",     "value": "4.8초"}
    ]},
    {"group": "치수", "rows": [
      {"label": "전장", "value": "4,751 mm"},
      {"label": "전폭", "value": "1,921 mm"},
      {"label": "전고", "value": "1,624 mm"}
    ]}
  ]'::jsonb
FROM post p WHERE p.slug = '테슬라-모델y-주니퍼-시승기';

-- ---------------------------------------------------------------------------
-- 4. 자동차 카테고리 ARTICLE 추가 (PUBLISHED)
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  author_id, read_minutes, published_at, robots_index)
VALUES
  ('기아-ev6-페이스리프트-출시', 'ARTICLE', 1, 'PUBLISHED', 'STANDARD',
   '기아 EV6 페이스리프트, 주행거리 560km 달성',
   '2026년형 EV6가 배터리 효율 개선으로 주행거리를 크게 늘렸다.',
   '<p>기아자동차가 EV6 페이스리프트 모델을 출시하며 주행거리를 560km까지 늘렸다.</p>',
   1, 3, '2026-06-09T03:00:00Z', true),

  ('제네시스-gv80-쿠페-공개', 'ARTICLE', 1, 'PUBLISHED', 'STANDARD',
   '제네시스 GV80 쿠페, 럭셔리 SUV 새 장르 개척',
   '패스트백 스타일의 GV80 쿠페가 글로벌 론칭됐다.',
   '<p>제네시스가 GV80 쿠페를 공개하며 럭셔리 쿠페형 SUV 시장에 도전장을 냈다.</p>',
   1, 3, '2026-06-07T04:00:00Z', true),

  ('bmw-i5-국내-출시가-확정', 'ARTICLE', 1, 'PUBLISHED', 'STANDARD',
   'BMW i5 국내 출시가 8,190만원 확정',
   '순수 전기 세단 i5의 국내 가격이 공개됐다.',
   '<p>BMW코리아가 전기 세단 i5의 국내 출시가를 8,190만원으로 확정 발표했다.</p>',
   1, 2, '2026-06-06T05:00:00Z', true),

  ('볼보-ex30-미니-ev-체험기', 'ARTICLE', 1, 'PUBLISHED', 'STANDARD',
   '볼보 EX30, 도심형 미니 EV의 정석',
   '컴팩트한 크기에 볼보 특유의 안전성을 담았다.',
   '<p>볼보의 소형 전기차 EX30을 일주일간 체험했다. 도심 주행에 최적화된 구성이 인상적이었다.</p>',
   1, 5, '2026-06-05T06:00:00Z', true),

  ('아우디-q6-e-tron-리뷰', 'REVIEW', 1, 'PUBLISHED', 'STANDARD',
   '아우디 Q6 e-tron 시승 — PPE 플랫폼의 완성형',
   '포르쉐와 공유하는 PPE 플랫폼 기반의 첫 아우디 전기 SUV.',
   '<p>아우디 Q6 e-tron은 PPE 플랫폼을 기반으로 한 첫 전기 SUV다. 주행 완성도가 뛰어나다.</p>',
   1, 7, '2026-06-04T07:00:00Z', true),

  ('전기차-충전-인프라-현황', 'ARTICLE', 1, 'PUBLISHED', 'STANDARD',
   '2026 전기차 충전 인프라 현황과 과제',
   '급증하는 전기차 대수에 비해 충전 인프라 확충이 더디다.',
   '<p>전기차 보급이 빠르게 늘고 있지만 충전 인프라 확충 속도는 여전히 부족하다는 지적이 나온다.</p>',
   1, 4, '2026-06-03T08:00:00Z', true);

-- 아우디 Q6 review_detail
INSERT INTO review_detail (
  post_id, overall_score, subject_name,
  verdict_title, verdict_summary,
  score_bars, pros, cons, quick_specs, spec_table
)
SELECT
  p.id, 4.3, '아우디 Q6 e-tron',
  'PPE 플랫폼의 진가를 보여주다',
  '고급스러운 실내와 탁월한 주행 완성도. 다만 가격이 부담스럽다.',
  '[{"label":"주행 성능","score":4.5},{"label":"실내 품질","score":4.6},{"label":"충전 효율","score":4.0},{"label":"가성비","score":3.8}]'::jsonb,
  '["탁월한 주행 안정성","고급스러운 인테리어","빠른 800V 급속 충전"]'::jsonb,
  '["높은 가격","다소 복잡한 인포테인먼트","트렁크 용량 아쉬움"]'::jsonb,
  '[{"label":"가격","value":"9,200만원~"},{"label":"주행거리","value":"470 km"},{"label":"구동","value":"콰트로 AWD"},{"label":"출력","value":"340 hp"}]'::jsonb,
  '[{"group":"파워트레인","rows":[{"label":"구동","value":"콰트로 AWD"},{"label":"출력","value":"340 hp"}]},{"group":"치수","rows":[{"label":"전장","value":"4,771 mm"}]}]'::jsonb
FROM post p WHERE p.slug = '아우디-q6-e-tron-리뷰';

-- ---------------------------------------------------------------------------
-- 5. IT·테크 카테고리 ARTICLE (PUBLISHED)
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  author_id, read_minutes, published_at, robots_index)
VALUES
  ('애플-wwdc-2026-주요-발표', 'ARTICLE', 2, 'PUBLISHED', 'STANDARD',
   'WWDC 2026 — 애플 인텔리전스 2.0 공개',
   '올해 WWDC에서 애플이 AI 기능을 전면 개편한 인텔리전스 2.0을 선보였다.',
   '<p>애플은 WWDC 2026에서 온디바이스 AI를 대폭 강화한 인텔리전스 2.0을 공개했다.</p>',
   1, 5, '2026-06-10T10:00:00Z', true),

  ('삼성-갤럭시-s26-출시', 'ARTICLE', 2, 'PUBLISHED', 'STANDARD',
   '삼성 갤럭시 S26 공식 출시 — 티타늄 섀시 도입',
   '갤럭시 S26가 티타늄 소재를 채택하며 프리미엄 라인업을 강화했다.',
   '<p>삼성전자가 갤럭시 S26 시리즈를 공식 출시했다. 티타늄 섀시와 개선된 카메라가 특징이다.</p>',
   1, 4, '2026-06-09T11:00:00Z', true),

  ('엔비디아-rtx-5090-벤치마크', 'ARTICLE', 2, 'PUBLISHED', 'STANDARD',
   'RTX 5090 벤치마크 — 전세대 대비 2배 성능',
   '엔비디아 블랙웰 아키텍처 기반 RTX 5090의 실측 성능을 분석했다.',
   '<p>RTX 5090이 전세대 RTX 4090 대비 평균 2배 이상의 성능을 보여줬다. AI 추론 성능도 압도적이다.</p>',
   1, 6, '2026-06-08T12:00:00Z', true),

  ('구글-ai-overview-한국-출시', 'ARTICLE', 2, 'PUBLISHED', 'STANDARD',
   '구글 AI 오버뷰, 한국 검색에도 적용',
   '구글이 AI 오버뷰 기능을 한국 검색에 정식 도입했다.',
   '<p>구글이 한국 구글 검색에 AI 오버뷰를 정식으로 적용했다. 검색 결과 상단에 AI 요약이 표시된다.</p>',
   1, 3, '2026-06-07T13:00:00Z', true),

  ('애플-m4-맥북프로-리뷰', 'REVIEW', 2, 'PUBLISHED', 'STANDARD',
   'M4 맥북프로 14인치 리뷰 — 최강의 노트북',
   'M4 칩 탑재 맥북프로 14인치의 성능과 배터리 수명을 집중 분석했다.',
   '<p>M4 칩을 탑재한 맥북프로 14인치는 역대 맥북 중 가장 뛰어난 성능과 배터리 효율을 보여준다.</p>',
   1, 9, '2026-06-06T14:00:00Z', true),

  ('오픈ai-gpt-5-출시', 'ARTICLE', 2, 'PUBLISHED', 'STANDARD',
   'OpenAI GPT-5 공식 출시 — 추론 능력 획기적 향상',
   'GPT-5가 기존 모델 대비 추론 능력이 대폭 향상됐다.',
   '<p>OpenAI가 GPT-5를 공식 출시했다. 복잡한 수학 문제와 코딩 능력이 획기적으로 향상됐다고 밝혔다.</p>',
   1, 4, '2026-06-05T15:00:00Z', true),

  ('sk하이닉스-hbm4-양산', 'ARTICLE', 2, 'PUBLISHED', 'STANDARD',
   'SK하이닉스, HBM4 양산 돌입 — AI 메모리 주도권 강화',
   '차세대 고대역폭 메모리 HBM4 양산으로 AI 반도체 시장 리더십을 강화한다.',
   '<p>SK하이닉스가 HBM4 양산을 시작했다. 엔비디아 블랙웰 GPU에 우선 공급될 예정이다.</p>',
   1, 3, '2026-06-04T16:00:00Z', true);

-- M4 맥북프로 review_detail
INSERT INTO review_detail (
  post_id, overall_score, subject_name,
  verdict_title, verdict_summary,
  score_bars, pros, cons, quick_specs, spec_table
)
SELECT
  p.id, 4.8, '애플 맥북프로 14인치 (M4)',
  '역대 최강의 노트북, 다시 한번 증명',
  'M4 칩의 성능과 효율이 전작을 크게 능가한다. 배터리 수명도 압도적이다.',
  '[{"label":"성능","score":5.0},{"label":"배터리","score":4.8},{"label":"디스플레이","score":4.7},{"label":"가성비","score":4.0}]'::jsonb,
  '["역대급 성능과 전력 효율","22시간 배터리","미니LED 디스플레이"]'::jsonb,
  '["높은 가격","포트 구성 제한적","발열 시 팬 소음"]'::jsonb,
  '[{"label":"가격","value":"249만원~"},{"label":"배터리","value":"최대 22시간"},{"label":"칩","value":"Apple M4"},{"label":"무게","value":"1.61 kg"}]'::jsonb,
  '[{"group":"성능","rows":[{"label":"칩","value":"Apple M4"},{"label":"CPU","value":"10코어"},{"label":"GPU","value":"10코어"}]},{"group":"디스플레이","rows":[{"label":"크기","value":"14.2인치"},{"label":"해상도","value":"3024×1964"}]}]'::jsonb
FROM post p WHERE p.slug = '애플-m4-맥북프로-리뷰';

-- ---------------------------------------------------------------------------
-- 6. 뉴스 카테고리 ARTICLE (PUBLISHED)
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  author_id, read_minutes, published_at, robots_index)
VALUES
  ('한국-반도체-특별법-통과', 'ARTICLE', 3, 'PUBLISHED', 'STANDARD',
   '반도체 특별법 국회 통과 — 세제 혜택 대폭 확대',
   '반도체 투자 세액공제를 25%로 높이는 특별법이 국회를 통과했다.',
   '<p>국회가 반도체 시설투자 세액공제를 최대 25%로 확대하는 반도체 특별법을 통과시켰다.</p>',
   1, 3, '2026-06-10T09:00:00Z', true),

  ('현대차-미국-공장-가동', 'ARTICLE', 3, 'PUBLISHED', 'STANDARD',
   '현대차 조지아 전기차 공장 풀가동 돌입',
   '미국 조지아주 전기차 전용 공장이 연간 30만대 생산 체제에 돌입했다.',
   '<p>현대자동차 조지아 전기차 공장이 연간 30만대 풀가동을 시작했다. 인플레이션 감축법(IRA) 혜택을 받는다.</p>',
   1, 3, '2026-06-09T08:00:00Z', true),

  ('네이버-클라우드-ai-투자', 'ARTICLE', 3, 'PUBLISHED', 'STANDARD',
   '네이버, AI 인프라에 3조원 투자 계획 발표',
   '네이버가 초거대 AI 인프라 구축을 위해 3조원 규모 투자를 결정했다.',
   '<p>네이버가 2027년까지 AI 데이터센터 및 인프라에 총 3조원을 투자하겠다고 밝혔다.</p>',
   1, 2, '2026-06-08T07:00:00Z', true),

  ('카카오-모빌리티-상장-추진', 'ARTICLE', 3, 'PUBLISHED', 'STANDARD',
   '카카오모빌리티, 코스피 상장 추진 공식화',
   '카카오모빌리티가 내년 상반기 코스피 상장을 목표로 준비에 착수했다.',
   '<p>카카오모빌리티가 2027년 상반기 코스피 상장을 목표로 주관사 선정 작업에 들어갔다.</p>',
   1, 2, '2026-06-07T06:00:00Z', true),

  ('eu-ai-act-시행', 'ARTICLE', 3, 'PUBLISHED', 'STANDARD',
   'EU AI법 본격 시행 — 고위험 AI 규제 강화',
   'EU의 AI 규제 법안이 전면 시행에 돌입하며 글로벌 AI 기업에 영향을 미칠 전망이다.',
   '<p>유럽연합의 AI법(AI Act)이 본격 시행됐다. 고위험 AI 시스템은 엄격한 규제를 받게 된다.</p>',
   1, 4, '2026-06-06T05:00:00Z', true),

  ('한국-전기차-보조금-개편', 'ARTICLE', 3, 'PUBLISHED', 'STANDARD',
   '2026 전기차 보조금 개편 — 국산차 우대 강화',
   '올해 전기차 보조금 체계가 개편되며 국산 전기차에 대한 혜택이 강화됐다.',
   '<p>환경부가 2026년 전기차 보조금 체계를 개편했다. 국내 생산 전기차에 추가 보조금을 지급한다.</p>',
   1, 3, '2026-06-05T04:00:00Z', true);

-- ---------------------------------------------------------------------------
-- 7. DRAFT 케이스 (발행 안 된 임시저장 글)
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  author_id, robots_index)
VALUES
  ('작성중-폭스바겐-id7-시승기', 'REVIEW', 1, 'DRAFT', 'STANDARD',
   '[작성중] 폭스바겐 ID.7 시승기',
   '플래그십 전기 세단 ID.7 시승 초안.',
   '<p>작성 중인 초안입니다.</p>',
   1, true),

  ('작성중-ios-19-기능-정리', 'ARTICLE', 2, 'DRAFT', 'STANDARD',
   '[초안] iOS 19 주요 기능 정리',
   'iOS 19 베타의 주요 변경사항 초안.',
   '<p>작성 중인 초안입니다.</p>',
   1, true);

-- ---------------------------------------------------------------------------
-- 8. 예약 발행 케이스 (DRAFT + 미래 published_at)
--    D-6 확정: DRAFT 유지, 스케줄러가 PUBLISHED 전환
-- ---------------------------------------------------------------------------
INSERT INTO post (slug, type, category_id, status, layout, title, dek, body,
                  author_id, read_minutes, published_at, robots_index)
VALUES
  ('예약-현대-아이오닉-6-업데이트', 'ARTICLE', 1, 'DRAFT', 'STANDARD',
   '[예약] 아이오닉 6 2027년형 업데이트 사항',
   '2027년형 아이오닉 6의 변경사항 예약 발행 글.',
   '<p>2027년형 아이오닉 6 업데이트 내용을 정리한 예약 발행 글입니다.</p>',
   1, 3, '2026-07-01T00:00:00Z', true),

  ('예약-갤럭시-z-fold-8-루머', 'ARTICLE', 2, 'DRAFT', 'STANDARD',
   '[예약] 갤럭시 Z Fold 8 루머 총정리',
   '하반기 출시 예정 폴더블 플래그십 루머를 정리한 예약 발행 글.',
   '<p>갤럭시 Z Fold 8 루머를 모아 정리한 예약 발행 글입니다.</p>',
   1, 4, '2026-07-15T00:00:00Z', true);

-- ---------------------------------------------------------------------------
-- 9. post_tag 연결
-- ---------------------------------------------------------------------------
INSERT INTO post_tag (post_id, tag_id)
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '현대차-아이오닉-9-공개'    AND t.slug IN ('전기차','신차')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '테슬라-모델y-주니퍼-시승기' AND t.slug IN ('전기차','시승기')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '기아-ev6-페이스리프트-출시' AND t.slug IN ('전기차','신차')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '전기차-충전-인프라-현황'    AND t.slug IN ('전기차','모빌리티')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '애플-wwdc-2026-주요-발표'  AND t.slug IN ('ai')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '오픈ai-gpt-5-출시'          AND t.slug IN ('ai')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = 'sk하이닉스-hbm4-양산'       AND t.slug IN ('반도체','ai')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '삼성-갤럭시-s26-출시'       AND t.slug IN ('스마트폰','신차')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '한국-반도체-특별법-통과'    AND t.slug IN ('반도체','정책')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = 'eu-ai-act-시행'             AND t.slug IN ('ai','정책')
UNION ALL
SELECT p.id, t.id FROM post p, tag t
WHERE p.slug = '카카오-모빌리티-상장-추진'  AND t.slug IN ('모빌리티','산업');
