# 제품 요구사항 정의서 (PRD) — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (SSOT)
> 이 문서는 base_concept **1장(레퍼런스 분석)·14장(TODO)**을 기준으로 전 장(0~14)을 가로질러 **제품 범위·기능 요구사항·인수 조건·릴리스 계획**으로 구체화한다.
> 충돌 시 base_concept을 따르며, 본 문서의 신규 항목은 "**추가 제안**"으로 명시한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.3 (X-32 반영) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | [`data-model.md`](./data-model.md)(5장) · `api-spec.md`(6장) · `screen-spec.md`(3·12장) · `security-spec.md`(4·10장) · `seo-rendering.md`(7·8·9장) · `infra.md`(10·11장) — *전 문서 Draft 완료* |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.3 | 2026-06-12 | X-32(리뷰=타입) — FR-V7(리뷰 허브) 신설·S-1 범위에 `/reviews` 추가·FR-TS1 AC를 '리뷰 타입 칩 accent 고정'으로 수정 | — |
| v0.2 | 2026-06-12 | 검수 D항 — NFR-13(품질/테스트) 추가, 법적 페이지 마일스톤에 placeholder·푸터 사업자 정보 확정 작업 연결(X-30) | — |
| v0.1 | 2026-06-12 | 초안 — base_concept 1·14장 기반 제품 개요·페르소나·KPI·범위·기능 요구사항(인수조건)·NFR·릴리스·리스크·미결결정 | — |

---

## 1. 제품 개요

### 1.1 한 줄 정의
**와우인포(WowInfo)** — 자동차·IT 뉴스와 **리뷰(별점·점수)**를 다루는 **매거진형 SEO·광고 블로그**. 공개 사이트는 로그인 없는 순수 읽기, 운영은 동일 앱 내 `/admin` 관리자 페이지로 한다.

### 1.2 비전
> 단순 블로그가 아니라 **검색 유입(SEO)과 광고 수익이 핵심인 매거진**(base_concept 1장). 콘텐츠는 빠르게 쌓고(발행 편의), 검색엔진엔 정확히 노출하며(구조화 데이터·리뷰 리치 스니펫), 운영자는 코드 수정 없이 홈 구성·테마·수익 배너를 제어한다.

### 1.3 무엇을 / 왜

| 질문 | 답 | 근거 |
|---|---|---|
| 무엇을 | 자동차·IT 뉴스 + 리뷰 매거진 + 자체 CMS(관리자) | base_concept 1장 |
| 왜 (사업) | 유기 검색 트래픽 → 광고(AdSense·Taboola·**직접 판매 배너**) 수익화 | 0장, 1장 수익화 |
| 왜 (기술) | SEO가 생명 → Next.js SSG/ISR + 구조화 데이터, WebFlux reactive 백엔드 | 2·3장 |
| 차별점 | **리뷰 점수 → 검색결과 ★ 리치 스니펫**, 코드 수정 없는 **홈 빌더·테마 스튜디오** | 8.2, 12.7·12.8 |

> 본 PRD는 base_concept **0장(확정 방향)**을 제품 의사결정의 고정 전제로 삼는다(예: 한국어만, 자체 호스팅, Redis 미사용, 직접 배너 포함·AdSense 추후).

---

## 2. 타깃 사용자 & 페르소나

세 부류로 한정한다. 공개 독자는 **회원 개념이 없으며**(3장), 운영자는 `admin_user`의 두 역할(`SUPER_ADMIN`/`EDITOR`, 4·12.2장)이다.

### 2.1 P1 — 공개 독자 (로그인 없음)

| 항목 | 내용 |
|---|---|
| 정의 | 검색·SNS·직접 유입으로 글을 읽는 익명 방문자(모바일 우선) |
| 목표 | 원하는 뉴스/리뷰를 빠르게 찾아 읽고, 관련 글로 탐색 |
| 핵심 과업 | 검색→글 열람, 카테고리/태그 탐색, 리뷰 점수 확인, 공유, 다크/라이트 토글 |
| 제약 | 로그인·좋아요·댓글 없음(반응은 **SNS 공유로 갈음**, 4장) |
| 성공 경험 | LCP 빠름, CLS 없음(광고 밀림 없음), 모바일에서 읽기 편함 |

### 2.2 P2 — EDITOR (콘텐츠 작성자)

| 항목 | 내용 |
|---|---|
| 정의 | 기사·리뷰를 작성·발행하는 운영 편집자 |
| 목표 | 적은 클릭으로 SEO 최적화된 글을 빠르게 발행 |
| 핵심 과업 | TipTap 본문 작성, SEO 패널 입력, 이미지 업로드, 리뷰 점수·스펙 입력, 예약 발행, 미리보기 |
| 권한 | 대시보드·글 목록·글 작성/편집·이미지 업로드 (구조·설정 접근 불가) |
| 성공 경험 | 자동저장으로 유실 없음, slug·메타 자동 제안, 발행 즉시 공개 반영 |

### 2.3 P3 — SUPER_ADMIN (구조·설정·수익 관리자)

| 항목 | 내용 |
|---|---|
| 정의 | 사이트 구조·테마·계정·수익·설정 전반을 관리하는 운영 책임자 |
| 목표 | 코드 수정 없이 홈/테마/수익 배너/추적 코드를 제어 |
| 핵심 과업 | 홈 빌더, 테마 스튜디오, 카테고리·태그 관리, 관리자 계정·권한, 사이트 설정(소유확인·GA4·스크립트·ads.txt), 직접 판매 배너 게재 |
| 권한 | EDITOR 전 기능 + 구조·설정 전체 (SUPER_ADMIN 전용 API) |
| 성공 경험 | 실시간 미리보기로 즉시 확인, "변경사항 적용" 시 전 사이트 일괄 반영 |

---

## 3. 목표 & 성공 지표 (KPI)

자체 분석은 미구축하고 **GA4 + Search Console (+선택 Clarity)** 로 측정한다(11장). 자체 조회수(7.4)는 **표시용**으로만 유지한다.

| ID | 정성 목표 | 측정 지표(KPI) | 측정 도구 | 목표선(초기) |
|---|---|---|---|---|
| K-1 | 검색 유입 성장 | 유기 검색 세션/주 | GA4 + Search Console | 우상향(MoM 증가) |
| K-2 | 검색 노출 품질 | 리뷰글 **★ 리치 스니펫 노출 수**, 평균 게재순위 | Search Console(리치 결과) | 리뷰 발행분 색인·리치 결과 인식 |
| K-3 | 속도/Core Web Vitals | LCP·CLS·INP "양호" URL 비율 | Search Console CWV / PageSpeed(10.7) | 양호 비율 ≥ 75% |
| K-4 | 발행 생산성 | **발행 1건 소요시간**(작성 착수→공개) | 운영 관찰(추가 제안: 대시보드 보조 지표) | 단축 추세 |
| K-5 | 색인 건전성 | 색인 페이지 수, 색인 제외 오류 수 | Search Console 색인 리포트 | 발행글 색인율↑, 오류 0 지향 |
| K-6 | 수익 운영 | **직접 판매 배너 게재 슬롯 가동**(게재중/예정/종료 관리) | 홈 빌더 `ad` 블록 운영(12.7) | 기간 관리 정상 동작 |
| K-7 | 가용성 | 업타임 % / 다운 감지~통보 시간 | UptimeRobot(10.6) | 99%+ 지향, 즉시 이메일 통보 |

> AdSense 수익 KPI는 **승인·연동 이후**(14장 TODO)로 미룬다. 본 릴리스에선 **직접 배너 + GA4/Search Console 측정 토대**까지를 KPI 대상으로 한다.

---

## 4. 범위 (Scope)

### 4.1 In-scope (이번 범위)

| ID | 항목 | 근거 |
|---|---|---|
| S-1 | 공개 사이트(홈·카테고리·**리뷰 허브 `/reviews`(X-32)**·`/posts/[slug]`·태그·검색) ISR/SSG | 3장 |
| S-2 | 기사(ARTICLE) + 리뷰(REVIEW) 통합 모델·레이아웃(STANDARD/SINGLE) | 5장 |
| S-3 | 관리자 CMS(글 CRUD·에디터·이미지 업로드) | 7·12장 |
| S-4 | 홈 빌더(블록 7종) + 테마 스튜디오(프리셋 6종) | 12.7·12.8 |
| S-5 | 2단계 인증(아이디·비번 → OTP), 권한(SUPER_ADMIN/EDITOR) | 4장 |
| S-6 | SEO(메타·JSON-LD·sitemap·robots·RSS) + 구조화 데이터 | 8장 |
| S-7 | 조회수(메모리 버퍼+배치) · 랭킹 | 7.4·7.5 |
| S-8 | 검색(DB ILIKE + 태그) | 4장 |
| S-9 | **직접 판매 배너**(홈 빌더 `ad` 블록) | 0장, 12.7 |
| S-10 | 사이트 설정 동적 주입(소유확인·GA4/Clarity·head/body 스크립트·ads.txt) | 11장 |
| S-11 | 캐시 무효화(ISR revalidate + Cloudflare purge) | 9장 |
| S-12 | 보안(HTML 살균·이미지 검증·rate limit) | 10장 |
| S-13 | 법적 페이지(개인정보처리방침·쿠키·약관) 정적 분리 | 11장 |
| S-14 | 운영(pg_dump 백업·UptimeRobot·헬스체크) | 10.3·10.6 |

### 4.2 Out-of-scope (이번 범위 제외 — 14장 TODO)

| ID | 항목 | 사유 / 추후 방향 |
|---|---|---|
| O-1 | **뉴스레터** | 메일 인프라 부담 → ESP 연동으로 추후. UI는 비활성/노출 제거 |
| O-2 | **댓글·좋아요** | 모더레이션·어뷰징 부담 → Giscus/Disqus 임베드로 추후 |
| O-3 | **AdSense / Taboola 연동** | 외부 승인·코드 필요 → 슬롯 자리만 유지, `site_setting` 주입으로 추후 |
| O-4 | **미디어 라이브러리** | 현재 이미지는 글 종속(12.6), 재사용 빈도 늘면 도입 |
| O-5 | **검색 고도화(Meilisearch 등)** | DB ILIKE로 충분, 트래픽 증가 시 검토 |
| O-6 | **배포 자동화(CI/CD·무중단·롤백)** | 현재 수동 배포(git pull + compose) |
| O-7 | 이미지 백업·오프사이트 보관 자동화 | 현재 DB pg_dump만(10.3) |

> Out-of-scope 항목도 **마크업/자리/추후 진입점은 유지**한다(예: 광고 슬롯 `.ad-*`, 뉴스레터 블록 `enabled=false`).

---

## 5. 기능 요구사항

> 표기 규약: **US**=사용자 스토리, **AC**=인수 조건(체크리스트 또는 Given/When/Then), **우선순위**=MoSCoW(Must/Should/Could). 상세 API/화면/보안은 동료 문서(api-spec·screen-spec·security-spec·seo-rendering)로 위임하고, 여기선 **요구사항·수용 기준**을 정의한다.

### 5.1 공개 사이트 열람 (P1)

#### FR-V1 홈 (블록 렌더) — **Must**
- 설명: `home_layout`(12.7) 블록 배열대로 본문을 ISR 렌더. 헤더·사이드바·푸터는 고정.
- US: 독자로서 사이트 첫인상에서 핵심 뉴스/리뷰/랭킹을 보기 위해 홈을 연다.
- AC:
  - [ ] `enabled=true` 블록만 저장된 순서대로 렌더된다.
  - [ ] Given 새 글 발행, When 홈 revalidate, Then 새 글이 피드/히어로에 반영된다(9.4).
  - [ ] "많이 본" 랭킹은 시간 기반 revalidate(5~10분) 또는 클라이언트 fetch로 갱신된다(9.4).
  - [ ] 광고/Taboola는 클라이언트 JS로 매 방문 로드(캐시 제외).

#### FR-V2 카테고리 목록 — **Must**
- 설명: `/category/[slug]` 그리드 + 서브탭 필터, 페이징.
- US: 독자로서 관심 분야만 보기 위해 카테고리를 탐색한다.
- AC: [ ] 발행글만 노출 · [ ] 페이징/정렬 동작 · [ ] canonical=`/category/[slug]`, robots=index(8.1) · [ ] 빈 카테고리도 깨지지 않음.

#### FR-V3 글 상세 (기사/리뷰 통합) — **Must**
- 설명: `/posts/[slug]` 단일 URL, `type`으로 기사/리뷰 레이아웃 분기, `layout`(STANDARD/SINGLE)으로 컬럼 분기(5장).
- US: 독자로서 본문과 리뷰 점수를 읽고 관련 글로 이어가기 위해 글을 연다.
- AC:
  - [ ] `type=REVIEW`면 별점·점수 막대·장단점·퀵스펙·스펙표가 렌더된다(review_detail).
  - [ ] `layout=SINGLE`이면 양쪽 레일 제거·하단 관련기사 미노출, **본문 내 광고·Taboola는 유지**(5장).
  - [ ] cover_image 없으면 카테고리색 자리표시자 폴백(정책 A).
  - [ ] 조회수 위젯은 캐시 제외, 클라이언트가 `POST /api/posts/{slug}/view` 호출(7.5).
  - [ ] 본문 HTML은 살균된 신뢰 HTML만 렌더(10.1).

#### FR-V7 리뷰 허브 (`/reviews`) — **Must** *(X-32 추가)*
- 설명: `type=REVIEW` 전용 목록(리뷰=타입, 카테고리=주제 — X-32). 메인 내비 "리뷰" 고정 항목의 랜딩.
- US: 독자로서 리뷰만 모아 보고 평점순으로 비교하기 위해 리뷰 허브를 연다.
- AC: [ ] type=REVIEW만 노출 · [ ] 카테고리 필터 탭([전체]+카테고리) · [ ] 정렬 최신/평점순(`sort=rating`) · [ ] 카드에 ★평점 메타 · [ ] ISR + robots index + sitemap 포함(screen-spec 4.6).

#### FR-V4 태그 페이지 — **Should**
- US: 독자로서 특정 주제 글을 모아 보기 위해 태그를 연다.
- AC: [ ] `/tag/[slug]` 글 목록 · [ ] **robots=noindex**(thin content 방지, 8.1).

#### FR-V5 다크/라이트 토글 · 모바일 메뉴 · 공유 — **Must**
- US: 독자로서 환경에 맞게 보고 글을 공유하기 위해 토글/메뉴/공유를 쓴다.
- AC: [ ] 테마 선택 localStorage 유지 · [ ] 모바일 메뉴/검색 동작 · [ ] SNS 공유 버튼(좋아요 없음).

#### FR-V6 RSS / sitemap / robots — **Must**
- US: 검색엔진/리더로서 콘텐츠를 수집하기 위해 피드·사이트맵을 읽는다.
- AC: [ ] `sitemap.xml`(발행글+카테고리+태그, lastmod, DRAFT·`/admin` 제외) · [ ] `robots.txt`에 `Disallow: /admin` + sitemap 위치 · [ ] RSS 최신 발행글(8.3).

### 5.2 콘텐츠 발행 (P2 / EDITOR)

#### FR-P1 글 작성·편집 (TipTap, HTML 저장) — **Must**
- 설명: 제목·dek·본문(TipTap HTML)·카테고리·태그·커버+alt 입력, 커스텀 노드(CTA·콜아웃·임베드)(7.1).
- US: EDITOR로서 디자인이 통일된 본문을 빠르게 쓰기 위해 TipTap 에디터를 쓴다.
- AC: [ ] 본문 HTML 저장/로드 · [ ] 허용 노드만 유지 · [ ] 저장 시 백엔드 살균 통과(10.1) · [ ] 레이아웃 토글(STANDARD/SINGLE) 상단 sticky 노출.

#### FR-P2 SEO 패널 — **Must**
- 설명: meta_title·meta_description·og_image·canonical·robots_index + 글자수 카운터 + 검색결과 미리보기(7.1.1).
- US: EDITOR로서 검색 노출을 최적화하기 위해 SEO 값을 직접 조정한다.
- AC: [ ] 미입력 시 폴백(meta_title→title, meta_description→dek, og_image→cover_image) · [ ] DRAFT는 자동 noindex · [ ] 구글 스니펫 미리보기 표시(권장).

#### FR-P3 slug 자동생성·편집·301 — **Must**
- 설명: 제목 기반 한글 slug 자동 생성 + 편집 + 중복 검사, 발행 후 변경 시 301(post_redirect)(7.1·10.5).
- US: EDITOR로서 의미있는 URL을 유지하면서 SEO를 보존하기 위해 slug를 관리한다.
- AC: [ ] 중복 시 `-2`/`-3` suffix · [ ] Given 발행글 slug 변경, When 저장, Then `post_redirect` 추가 + 옛 URL 301.

#### FR-P4 이미지 업로드 (검증·WebP 변환) — **Must**
- 설명: 멀티파트 업로드 → 로컬 디스크, MIME/매직바이트 검증, EXIF 제거, 다중 사이즈 + WebP 동기 변환(10.2).
- US: EDITOR로서 빠르고 안전하게 이미지를 넣기 위해 에디터 내 업로드를 쓴다.
- AC: [ ] 허용 포맷·용량·해상도 검증 · [ ] UUID/해시 파일명 · [ ] WebP 생성 · [ ] alt 입력 · [ ] `/uploads/*` 정적 서빙.

#### FR-P5 발행 상태·예약 발행 — **Must**
- 설명: DRAFT↔PUBLISHED, `published_at` 미래값 = 예약(스케줄러, KST)(7.1·12.5).
- US: EDITOR로서 원하는 시각에 공개하기 위해 예약 발행을 건다.
- AC: [ ] 발행 시 `published_at` 기록 · [ ] 예약은 KST 도래 시각에 공개 + 캐시 무효화(9.2) · [ ] 예약 상태 표현은 [Q-2] 따름.

#### FR-P6 자동저장·미리보기 — **Should**
- US: EDITOR로서 작업 유실을 막고 발행 전 확인하기 위해 autosave·프리뷰를 쓴다.
- AC: [ ] 주기적 autosave(DRAFT) · [ ] 토큰 기반 프리뷰 라우트로 미발행 글 렌더 확인.

#### FR-P7 리뷰 입력 (점수·장단점·스펙) — **Must**
- 설명: type=REVIEW일 때 overall_score·score_bars·pros·cons·quick_specs·spec_table·verdict 입력(review_detail).
- US: EDITOR로서 리뷰 리치 스니펫을 만들기 위해 점수·스펙을 구조화 입력한다.
- AC: [ ] 점수 0~5(0.5 단위) · [ ] JSONB 스키마 검증(data-model 6장) · [ ] 발행 시 review_detail 1행 존재.

### 5.3 관리자 CMS · 구조 관리 (P3 / SUPER_ADMIN)

#### FR-A1 대시보드 — **Should**
- US: 관리자로서 운영 현황을 파악하기 위해 대시보드를 본다.
- AC: [ ] 글 수·조회수·최근 글·임시저장 목록 · [ ] 권한 공통 접근.

#### FR-A2 글 목록 관리 — **Must**
- US: EDITOR로서 글을 찾아 편집하기 위해 목록을 쓴다.
- AC: [ ] 상태 필터(전체/발행/임시)·검색·정렬·페이징 · [ ] EDITOR 이상 접근.

#### FR-A3 카테고리 관리 — **Must**
- 설명: 추가/수정/순서(드래그)/색상(oklch). `category.color`는 테마 catColors와 동일 소스(12.4·12.8).
- US: SUPER_ADMIN으로서 사이트 구조를 잡기 위해 카테고리를 관리한다.
- AC: [ ] 순서 드래그 저장 · [ ] oklch 색 저장 · [ ] 글이 매달린 카테고리 삭제 차단(RESTRICT, 글 이동 후 삭제 플로우).

#### FR-A4 태그 관리(병합) — **Should**
- US: SUPER_ADMIN으로서 태그 난립을 정리하기 위해 병합/정리한다.
- AC: [ ] 목록·검색 · [ ] 병합 시 대상 태그로 갱신 + 중복 post_tag 정리 · [ ] 작성 중 즉석 생성 허용.

#### FR-A5 관리자 계정·권한·작성자 프로필 — **Must**
- 설명: 계정·권한(SUPER_ADMIN/EDITOR)·OTP + 표시명·소개·아바타(12.3).
- US: SUPER_ADMIN으로서 운영진을 관리하기 위해 계정·권한을 다룬다.
- AC: [ ] SUPER_ADMIN 전용 · [ ] 비밀번호 BCrypt · [ ] OTP 등록 상태 표시 · [ ] 작성 글 있는 계정 삭제 차단([Q-3] 비활성화 검토).

#### FR-A6 사이트 설정 동적 주입 — **Must**
- 설명: 소유확인 메타·GA4/Clarity·head/body 스크립트·광고 코드·ads.txt를 코드 수정 없이 주입(11장, site_setting).
- US: SUPER_ADMIN으로서 추적·소유확인·광고 코드를 코드 배포 없이 넣기 위해 설정 화면을 쓴다.
- AC: [ ] 메타/파일/JS 3방식 주입 · [ ] 허용 키 화이트리스트 검증 · [ ] `/ads.txt` 응답 · [ ] SUPER_ADMIN 전용.

### 5.4 홈 빌더

#### FR-HB1 블록 구성·드래그·표시토글 — **Must**
- 설명: 블록 7종(hero/feed/grid/category/ranking/ad/newsletter) 추가·드래그 정렬·표시토글·옵션 편집(12.7).
- US: SUPER_ADMIN으로서 코드 수정 없이 홈 구성을 바꾸기 위해 블록을 조립한다.
- AC: [ ] 드래그 순서 변경 · [ ] enabled 토글 · [ ] 타입별 기본값 추가 · [ ] dirty 표시/되돌리기.

#### FR-HB2 실시간 미리보기 — **Should**
- AC: [ ] 데스크톱/모바일 미리보기 편집 즉시 동기화 · [ ] 헤더·사이드바·푸터 고정.

#### FR-HB3 저장·적용·캐시 무효화 — **Must**
- US: SUPER_ADMIN으로서 변경을 공개 사이트에 반영하기 위해 "변경사항 적용"을 누른다.
- AC: [ ] `PUT /api/admin/home-layout` 저장 · [ ] 적용 시 revalidate + Cloudflare purge(9.2) · [ ] newsletter 블록 기본 비활성.

### 5.5 테마 스튜디오

#### FR-TS1 테마 설정·파생 토큰 — **Must**
- 설명: preset 6종 + accent·tone·radius·font·mode·catColors → CSS 토큰 파생(oklch, color-mix)(12.8).
- US: SUPER_ADMIN으로서 코드 수정 없이 사이트 톤을 바꾸기 위해 테마를 조절한다.
- AC: [ ] 프리셋 적용 후 세부 조정 · [ ] 라이트/다크 양쪽 토큰 파생 · [ ] '리뷰' **타입 칩** 색은 accent 고정(X-32 — 리뷰는 카테고리가 아니라 type, catColors 패널 제외).

#### FR-TS2 저장·전체 반영 — **Must**
- US: SUPER_ADMIN으로서 새 테마를 전 페이지에 적용하기 위해 저장한다.
- AC: [ ] `PUT /api/admin/theme` 저장 · [ ] 적용 시 **사이트 전체** revalidate + purge(9.2·9.4) · [ ] catColors ↔ category.color 동기화는 [Q-4] 따름.

### 5.6 인증 · 계정

#### FR-AU1 2단계 로그인 (아이디·비번 → OTP) — **Must**
- 설명: 1차 아이디/비번 → 2차 TOTP → Access/Refresh JWT(httpOnly 쿠키)(4장).
- US: 운영자로서 안전하게 관리자에 진입하기 위해 2단계 로그인을 한다.
- AC:
  - [ ] Given 올바른 아이디/비번, When 1차 통과, Then OTP 대기 토큰 발급.
  - [ ] Given 올바른 TOTP, When 2차 통과, Then httpOnly Access+Refresh 쿠키 발급.
  - [ ] 쿠키 `HttpOnly+Secure+SameSite=Strict`, Refresh는 `Path=/api/admin/auth/refresh` 스코핑.
  - [ ] 모든 계정 OTP 필수.

#### FR-AU2 OTP 최초 등록 — **Must**
- US: 운영자로서 첫 로그인 시 2FA를 설정하기 위해 OTP를 등록한다.
- AC: [ ] secret 생성 + QR provisioning URI · [ ] **QR 불가 시 secret 문자열 직접 입력 대안** · [ ] 등록 완료 시 `otp_enabled=true`.

#### FR-AU3 토큰 재발급·회전·무효화 — **Must**
- AC: [ ] Refresh 회전 + 기존 무효화 · [ ] 로그아웃 = 쿠키 삭제 + 서버측 폐기(DB revoked) · [ ] Access 15~30분 / Refresh 7~14일.

#### FR-AU4 권한 가드 — **Must**
- US: 시스템으로서 무단 접근을 막기 위해 경로별 권한을 강제한다.
- AC: [ ] 공개 GET 무인증 · [ ] `/api/admin/**` 인증 필요 · [ ] 글 CRUD=EDITOR↑, 계정·설정·홈·테마=SUPER_ADMIN 전용 · [ ] Next.js `/admin` middleware 쿠키 가드 + 백엔드 정밀 검증.

#### FR-AU5 로그인 보호 (rate limit·잠금) — **Must**
- AC: [ ] 로그인·OTP 시도 IP/계정당 분당 N회 제한 · [ ] 연속 실패 backoff/잠금 · [ ] 실패 로그 기록(10.4). (Cloudflare 엣지 제한은 인프라 권장 옵션)

### 5.7 SEO · 구조화 데이터

#### FR-SEO1 페이지별 메타 — **Must**
- US: 검색엔진으로서 페이지 의도를 파악하기 위해 메타를 읽는다.
- AC: [ ] 페이지 유형별 title/description/canonical/robots(8.1) · [ ] OG/트위터 카드(`summary_large_image`, 1200×630) · [ ] `/admin/*` noindex.

#### FR-SEO2 JSON-LD — **Must**
- US: 검색엔진으로서 리치 결과를 생성하기 위해 구조화 데이터를 읽는다.
- AC: [ ] ARTICLE→Article/NewsArticle · [ ] REVIEW→Review+aggregateRating(★ 별점) · [ ] 공통 BreadcrumbList · [ ] 루트 WebSite+Organization(8.2).

#### FR-SEO3 캐시 무효화 정합 — **Must**
- 설명: 발행/수정/삭제 시 Next.js revalidate + Cloudflare purge + sitemap 갱신(9.2).
- AC: [ ] 두 단계 모두 수행 · [ ] 글 단위 URL 퍼지 우선(전체 purge 지양) · [ ] 조회수는 revalidate 트리거 금지(7.5).

### 5.8 수익화 (직접 판매 배너)

#### FR-AD1 직접 배너 블록 (`ad`) — **Must**
- 설명: 운영자가 수주한 배너(이미지·링크·광고주·기간) — AdSense 자동광고 아님(12.7).
- US: SUPER_ADMIN으로서 수주 배너를 거래 없이 직접 게재하기 위해 `ad` 블록을 쓴다.
- AC:
  - [ ] format(leaderboard/inarticle/infeed/box)·image·href·advertiser·alt 입력.
  - [ ] 게재 기간(start/end, KST) 밖이면 공개 미노출, "예정/종료" 표시.
  - [ ] 링크 기본 `rel="sponsored nofollow"`(nofollow 토글 ON 기본), newtab ON이면 `target="_blank"`.
  - [ ] 배너 이미지도 업로드 검증·최적화(10.2) + alt 필수.
  - [ ] ISR 시간경계 충돌은 시간 기반 revalidate/서버 판정으로 처리(분 단위 지연 허용).

#### FR-AD2 AdSense/Taboola 슬롯 자리 유지 — **Could**
- AC: [ ] `.ad-*`/Taboola 마크업 자리 유지 · [ ] 실제 코드는 `site_setting` 주입(연동은 14장 TODO).

### 5.9 검색 · 랭킹

#### FR-S1 검색 (ILIKE + 태그) — **Must**
- US: 독자로서 키워드로 글을 찾기 위해 검색한다.
- AC: [ ] 제목·본문 ILIKE + 태그 필터 · [ ] 동적 렌더(캐시 제외) · [ ] trigram GIN 인덱스 활용(data-model 8.2).

#### FR-S2 조회수 카운팅·표시 — **Must**
- 설명: 메모리 버퍼 +1 → N초 배치 플러시, 표시값 = DB + 버퍼(7.4).
- US: 독자로서 글의 인기를 보기 위해 조회수를 본다.
- AC: [ ] 매 조회 DB 미타격(hot row 회피) · [ ] 표시값 최신(내 조회 포함) · [ ] 짧은 시간 중복 디바운스.

#### FR-S3 랭킹("많이 본") — **Must**
- AC: [ ] `ORDER BY view_count`(부분 인덱스) · [ ] 홈 랭킹은 시간 기반 revalidate 또는 위젯 클라이언트 fetch(9.4).

### 5.10 우선순위 요약

| 우선순위 | 기능 |
|---|---|
| **Must** | FR-V1·V2·V3·V5·V6·**V7**, FR-P1·P2·P3·P4·P5·P7, FR-A2·A3·A5·A6, FR-HB1·HB3, FR-TS1·TS2, FR-AU1~AU5, FR-SEO1·SEO2·SEO3, FR-AD1, FR-S1·S2·S3 |
| **Should** | FR-V4, FR-P6, FR-A1·A4, FR-HB2 |
| **Could** | FR-AD2 |

---

## 6. 비기능 요구사항 (NFR)

| ID | 분류 | 요구사항 | 근거 |
|---|---|---|---|
| NFR-1 | 성능/CWV | LCP/CLS/INP "양호"; 광고 슬롯 공간 예약(min-height/aspect-ratio)로 CLS 방지; 히어로 priority 로딩, 광고·Taboola·애널리틱스 지연 로드 | 10.7 |
| NFR-2 | 성능/렌더 | 기사·목록=ISR, 관리·검색·조회수=동적; 이미지 WebP(+AVIF 옵션) + next/image 폴백 | 3·9·10.2 |
| NFR-3 | 보안/입력 | 본문 HTML 저장 시 화이트리스트 살균(Jsoup/OWASP), iframe 도메인 제한, script/onclick/javascript: 제거 | 10.1 |
| NFR-4 | 보안/인증 | httpOnly 쿠키 JWT, OTP 필수, Refresh 회전·서버 폐기, CSP, CSRF(SameSite+double-submit), 로그인 rate limit | 4·10.4 → security-spec |
| NFR-5 | 보안/업로드 | MIME+매직바이트 검증, 용량/해상도 상한, UUID 파일명, EXIF 제거, 업로드 디렉터리 비실행 | 10.2 |
| NFR-6 | 접근성 | 이미지 alt 필수(커버·본문·배너), 시맨틱 마크업, 키보드 탐색, 색 대비(`--on-accent` 휘도 자동) | 8·10.7·12.8 |
| NFR-7 | SEO | sitemap(증가 시 인덱스 분할)·robots·RSS·canonical·JSON-LD, 한글 slug, 내부 링크 깊이 | 8장 |
| NFR-8 | 가용성/복구 | ISR 캐시 페이지는 백엔드 다운에도 서빙(graceful degradation), 에러 바운더리/폴백 UI | 10.6 |
| NFR-9 | 백업 | pg_dump(custom format) cron + named volume 영속화; 이미지 오프사이트는 TODO | 10.3 |
| NFR-10 | 모니터링 | UptimeRobot 5분 핑 + 이메일, Actuator `/health`, Sentry(옵션) | 10.6 |
| NFR-11 | 확장성 | 조회수 카운팅 서비스 추상화(다중 인스턴스 시 샤딩/Redis 교체), 이미지 경로 추상화(오브젝트 스토리지 이전 대비) | 4·7.4·11장 |
| NFR-12 | 운영/국제화 | 한국어 단일, 날짜 표시·예약발행 KST(저장 UTC) | 0장, data-model 2장 |
| NFR-13 | 품질/테스트 | **추가 제안(검수 D항)** — 마일스톤별 핵심 경로 테스트: 백엔드 단위·통합(HTML 살균·인증/OTP·발행 상태전이·캐시 무효화 훅), 프론트 핵심 페이지 렌더 스모크, "발행→공개 반영" E2E 1본 | — |

> 상세 규약: 보안=`security-spec.md`, 렌더·캐시 매트릭스=`seo-rendering.md`, 인프라=`infra.md`로 위임.

---

## 7. 릴리스 계획 / 마일스톤

base_concept 13장 진행순서(8단계)를 마일스톤으로 재구성한다.

| MS | 단계(13장) | 산출물 | 완료 기준 |
|---|---|---|---|
| M0 | 1. 스캐폴딩 | 모노레포(frontend/backend) + docker-compose(Postgres) | 로컬에서 양 앱 부팅, DB 연결 |
| M1 | 2. DB·Flyway·시드 | V1 스키마 + V2 시드(첫 SUPER_ADMIN·기본 카테고리·기본 site_setting) | Flyway 마이그레이션 통과, 시드 적재(data-model 9·10장) |
| M2 | 3. 공개 읽기 API | `/api/posts`(목록·상세)·categories·ranking·search·home-layout·theme | 무인증 GET 응답, 페이징·필터 동작 |
| M3 | 4. 프론트 이식+연동 | style.css 이식, 홈→카테고리→기사→리뷰 렌더 + API 연동 | ISR 렌더, cover 폴백, 리뷰 레이아웃 동작 |
| M4 | 5. SEO + 테마 토글 | 메타·JSON-LD·sitemap·robots·RSS + 다크/라이트 토글 | 리뷰 JSON-LD 유효성, sitemap/robots/RSS 응답 |
| M5 | 6. 검색·랭킹 | 검색(ILIKE+태그) + 조회수 버퍼·랭킹 | 검색 결과 동적 렌더, 조회수 표시 최신, hot row 회피 |
| M6 | 7. 관리자 인증+글쓰기 | 2단계 로그인(OTP)·middleware 가드 + TipTap 에디터·이미지 업로드·글 CRUD·예약발행 | 발행→공개 반영(revalidate+purge), 살균·업로드 검증 동작 |
| M7 | 8. 구조/설정+빌더 | 카테고리·태그·계정·사이트 설정 + 홈 빌더·테마 스튜디오(공개 반영) | `ad` 블록 게재, 테마 전체 반영, 설정 동적 주입 |

> 법적 페이지(개인정보처리방침·쿠키·약관)는 M4~M7 사이 정적 페이지로 추가(AdSense 추후 승인 전제, 11장). 이때 `doc/legal`의 【 】 placeholder(시행일·개인정보 보호책임자·문의 이메일·수탁업체)와 **푸터 사업자 정보 상수**(X-30 — 프론트 하드코딩, site_setting 미도입)를 함께 확정한다.

---

## 8. 리스크 & 대응

| ID | 리스크 | 영향 | 완화 |
|---|---|---|---|
| R-1 | 자체 호스팅 SPOF(서버·DB 단일 장애점) | 사이트 다운·데이터 유실 | ISR 캐시로 읽기 가용성 유지(10.6), pg_dump+named volume(10.3), UptimeRobot 통보 |
| R-2 | ISR 캐시 ↔ 조회수/배너 기간 경계 충돌 | 조회수 미갱신·배너 노출 시점 어긋남 | 조회수는 캐시 제외 동적 fetch(7.5), 배너는 시간 기반 revalidate/서버 판정(12.7) |
| R-3 | hot row 락 경합(바이럴 글 조회수) | DB 경합·지연 | 메모리 버퍼 + 배치 플러시, 카운팅 서비스 추상화(7.4) |
| R-4 | Cloudflare 엣지 stale HTML(revalidate만으론 부족) | 발행해도 옛 글 서빙 | 발행 시 revalidate + **Cloudflare purge 동반**(9.2) |
| R-5 | 저장 HTML XSS(TipTap 그대로 렌더) | 스크립트 실행·계정 탈취 | 저장 시 백엔드 화이트리스트 살균 1차 + 렌더 정제 + CSP(10.1) |
| R-6 | AdSense 승인 의존·지연 | 자동광고 수익 지연 | 직접 배너로 수익 토대 선확보, 자동광고는 site_setting 주입으로 추후(14장) |
| R-7 | `/admin` 공개 노출(무차별 대입) | 계정 탈취 시도 | 앱 rate limit/잠금 + OTP + Cloudflare Rate Limiting/Access(10.4) |
| R-8 | 단일 인스턴스 전제(조회수 버퍼·예약 스케줄러) | 다중화 시 합산·중복 발행 오류 | 단일 인스턴스 운영 명시, 다중화 시 샤딩/Redis·스케줄러 락 도입([Q-5]) |
| R-9 | 한글 slug 퍼센트 인코딩 | URL 미관(기능·SEO 무해) | 거슬리는 글만 영문 slug(10.5) |
| R-10 | 이미지 백업 오프사이트 부재 | 디스크 장애 시 이미지 유실 | 14장 TODO(오프사이트 보관 우선순위화) |

---

## 9. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 | 비고 |
|---|---|---|---|---|
| Q-1 | 발행 생산성(K-4) 측정 자동화 | (a) 운영 수기 관찰 / (b) 대시보드 보조 지표 | (a) MVP | **추가 제안**, base_concept엔 없음 |
| Q-2 | 예약 발행 상태 표현 | (a) PUBLISHED+미래 published_at / (b) DRAFT 유지 후 스케줄러 전환 | (b) | data-model [D-6]과 동기화 |
| Q-3 | 작성자 계정 삭제 정책 | (a) RESTRICT / (b) 비활성 플래그 | (b) `is_active` 검토 | data-model [D-3]과 동기화 |
| Q-4 | category.color ↔ theme catColors 동기화 | (a) category 단일 소스 / (b) theme 마스터 | (a) | data-model [D-4]과 동기화 |
| Q-5 | 앱 인스턴스 다중화 시점 | 현재 단일 전제(조회수·스케줄러) | 트래픽 폭증 시 재검토 | data-model [D-5], R-8 연계 |
| Q-6 | 검색결과 스니펫 미리보기 구현 범위 | (a) 권장 기능 포함 / (b) 후속 | (a) | 7.1.1 "권장" |
| Q-7 | 법적 페이지 작성 시점 | M4~M7 중 어디서 | AdSense 승인 전 필수 | 11장·14장 AdSense 전제 |

> ✅ **2026-06-12 일괄 확정**: Q-1·Q-6·Q-7 권장안 확정. Q-2=X-3, Q-3=X-1, Q-4=X-2(교차결정 반영 완료), Q-5는 단일 인스턴스 유지(X-9/D-5 연계, 트래픽 폭증 시 재검토). 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.
