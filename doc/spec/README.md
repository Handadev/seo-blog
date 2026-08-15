# 와우인포(WowInfo) 상세 명세 (Spec)

[`../base_concept.md`](../base_concept.md)(개념·아키텍처, **SSOT**)를 **구현 가능한 상세 문서**로 분해한 세트. 문서 유형별로 분리한다.

| 문서 정보 | 값 |
|---|---|
| 최종 수정 | 2026-06-12 |
| 상태 | 전 문서 Draft 작성 완료 · 교차 결정 32건 확정(아래 결정 로그) · **최종 정합성 점검 완료**(문서 간 모순 해소·동기화 패스 반영) · **검수 A~D항 + 리뷰 운영 정책(X-32·33) 보완 완료 — X-14~X-33·I-9·I-10 확정·전 문서 동기화(2026-06-12)** |

## 문서 목록

| 문서 | 내용 | base_concept 출처 | 상태 |
|---|---|---|---|
| [`prd.md`](./prd.md) | 제품 개요·페르소나·KPI·범위·기능요구(US/AC/MoSCoW)·NFR·마일스톤·리스크 | 0·1·13·14장 | ✅ Draft **v0.3** |
| [`data-model.md`](./data-model.md) | ERD·DDL·제약·인덱스·JSONB 스키마·생명주기·R2DBC 매핑·마이그레이션 | 5장 | ✅ Draft **v0.8** |
| [`api-spec.md`](./api-spec.md) | 전체 엔드포인트(공개·인증·관리·본인계정) req/res·DTO·에러코드·인증·페이징·캐시무효화 | 6장 | ✅ Draft **v0.4** |
| [`screen-spec.md`](./screen-spec.md) | 화면 16종(공개 6 + 관리자 10) 구성·폼·상태·인터랙션·API 매핑 | 3·12장 | ✅ Draft **v0.3** |
| [`security-spec.md`](./security-spec.md) | 위협모델·인증(2단계/TOTP/JWT)·인가·무차별방어·HTML살균·업로드·CSP | 4·10장 | ✅ Draft **v0.2** |
| [`seo-rendering.md`](./seo-rendering.md) | 렌더링 매트릭스·메타·JSON-LD·sitemap/rss/robots·캐시무효화·CWV | 7·8·9·10.7장 | ✅ Draft **v0.3** |
| [`infra.md`](./infra.md) | 토폴로지·nginx·docker-compose·env·백업·모니터링·배포·정적파일 | 2·10·11장 | ✅ Draft **v0.2** |

## 문서 의존 관계

```
data-model ──> api-spec ──> screen-spec
     │            │
     └──> security-spec, seo-rendering, infra
prd  ── 전체 범위·우선순위 (전 문서 상위)
```

## 규약

- 각 문서 상단에 버전·상태·개정 이력 표를 둔다.
- base_concept이 SSOT다. 스펙 문서는 그 하위 구체화이며, 충돌·추가 시 base_concept 갱신을 동반한다. base_concept에 없는 신설 항목은 "추가 제안"으로 표기한다.
- 교차 결정은 아래 **결정 로그**에서 단일 추적한다. 확정 시 관련 스펙 문서 + base_concept을 함께 갱신한다.

---

## 결정 로그 (Decision Log)

### ✅ 확정 (2026-06-12)

여러 문서에 걸친 교차 결정. 확정 사항과 반영 위치.

| # | 결정 항목 | 확정 | 반영 위치 / 후속 |
|---|---|---|---|
| X-1 | 작성자 계정 삭제 정책 | **비활성화 플래그** — `admin_user.is_active` 추가, 하드삭제는 RESTRICT 유지, 비활성=로그인 거부 | data-model ✅v0.4. 후속: security-spec(로그인 시 is_active 체크), api-spec(AdminUser DTO·토글), screen-spec(계정 화면 토글) |
| X-2 | `category.color` ↔ `theme_config.catColors` | **A — `category.color`가 단일 소스**. 테마 스튜디오는 write-through 편집기, catColors는 `theme_config`에 영속 안 함 | data-model ✅v0.4(6.7). 후속: screen-spec(테마 스튜디오 동작), api-spec(theme PUT은 category.color 갱신 동반) |
| X-3 | 예약 발행 상태 표현 | **DRAFT 유지 → 스케줄러가 PUBLISHED 전환** + 캐시 무효화 | data-model ✅v0.4(D-6). 후속: api-spec(발행/예약), seo-rendering(스케줄러 revalidate) |
| X-5 | 리뷰 대상명(`itemReviewed.name`) 출처 | **전용 컬럼 `review_detail.subject_name`** 추가(미입력 시 `title` 폴백). 별점 리치결과 필수 요건 | data-model ✅v0.3. 후속: api-spec(ReviewDetail DTO·작성 API), screen-spec(리뷰 입력폼), seo-rendering(D-2) |
| X-6 | 변경된 slug의 301 처리 | **프론트(Next.js 미들웨어)** 가 `post_redirect` 조회 후 301. 백엔드는 redirect 데이터 API만 | 후속: api-spec(Q-API-5 → 백엔드는 404+redirect 데이터), seo-rendering(미들웨어 301), screen-spec |
| X-10 | OTP 시크릿 저장 | **at-rest 암호화 저장**(AES-GCM 등, 키는 시크릿 관리). TOTP라 해시 불가 | data-model ✅v0.4(4.2). 후속: security-spec(S-2), infra(키 보관 env) |
| X-12 | Cloudflare 요금제 | **Free** — purge는 **URL 단위**(글 단위 퍼지). Cache-Tag 미사용 | 후속: seo-rendering(D-5 무효화 URL 단위), infra(purge API) |
| X-13 | EDITOR 글 편집 범위 | **모든 글 편집·발행 가능**(소규모 협업, base_concept 4장과 일치) | 후속: security-spec(S-4 권한 매트릭스), api-spec(글 CRUD 권한) |
| X-7 | API JSON 표기 컨벤션 | **camelCase**(DB snake_case는 R2DBC/Jackson 자동 매핑) | base_concept 6장 ✅ 컨벤션 명시 |
| X-8 | 신설 엔드포인트 6장 반영 방식 | **포인터 + 신설 목록** — api-spec이 API 상세 SSOT | base_concept 6장 포인터 ✅, api-spec §7.3에 slug-check·dashboard/stats·categories/order 추가 |
| X-9 | 로그인 시도 카운터 저장 | **계정 잠금=`admin_user.failed_attempts`/`locked_until`(영속) + IP throttle=앱 메모리**. 다중화·감사 시 login_attempt | data-model ✅v0.5, security-spec S-7 |
| X-11 | CSP 광고/애널리틱스 출처 | **접근 확정**: report-only→enforce 점진 적용. 출처 허용목록 '값'은 AdSense/GA/Taboola 연동 시 채움 | security-spec S-6 |

> data-model 로컬 미결 D-1(verdict 컬럼)도 함께 확정(✅). **동기화 패스 완료(2026-06-12 정합성 점검)**: 위 결정을 전 스펙 문서 + **`base_concept.md`(4·6·8장 + 연관 5장 admin_user·theme_config)** 의 본문·DTO·env·화면에 반영하고 문서 간 모순을 해소했다. 주요 해소: ① 인증 에러코드 api-spec식 단일화(security `AUTH_*` 폐기) ② OTP 대기 토큰 `otp_pending` httpOnly 쿠키 ③ JWT 서명 RS256/EdDSA 비대칭(infra 키쌍 env) ④ `review_detail.subject_name`(X-5) API·화면 반영 ⑤ `admin_user.is_active`(X-1) DTO·계정화면 토글 ⑥ 리뷰 점수 0.5 단위 ⑦ 검색 `sort` 파라미터 ⑧ 보안헤더(X-Frame-Options DENY·HSTS) infra↔security 정합.

### ✅ 확정 (2026-06-12 · 2차 — 검수 A항: api-spec 누락 보완)

레퍼런스·스펙 전수 검수에서 발견된 **api-spec 누락 엔드포인트/파라미터**의 보완 결정(X-14~X-21). 상세는 api-spec **v0.2**, 연관 문서 동기화 완료.

| # | 결정 항목 | 확정 | 반영 위치 / 후속 |
|---|---|---|---|
| X-14 | 관리자 글 조회 API | `GET /api/admin/posts`(목록 — status `ALL/PUBLISHED/DRAFT/SCHEDULED` 파생 필터·제목 검색·`updated_at DESC`) + `GET /api/admin/posts/{id}`(단건, DRAFT 포함 편집 로드) **신설**. 공개 GET이 DRAFT를 제외하므로 필수 | api-spec §5.1.4~5·§2.9(AdminPostSummary), screen-spec 2.3·5.2~5.4, base_concept 6장 포인터 |
| X-15 | redirect 데이터 API | `GET /api/redirects/{oldSlug}` — 항상 **현재 slug** 반환(체인 해소), 글 상세 404 폴백 시에만 호출 | api-spec §4.10 (X-6 구체화) |
| X-16 | DRAFT 프리뷰 계약 | **백엔드 HMAC stateless 토큰(~30분)** — 발급 `POST /api/admin/posts/{id}/preview-token` + 조회 `GET /api/posts/preview/{token}`(PostDetail, noindex 강제). `PREVIEW_SECRET`은 **백엔드 보관**(프론트 시크릿 불필요) | api-spec §5.1.6·§4.11, infra §5.2~5.3(env 이동)·compose, seo-rendering 부록 A |
| X-17 | 공개 태그 API | `GET /api/tags?sort=popular&limit=` — 인기 = **발행글 연결 수**(0건 태그 제외). 인기 태그 클라우드 데이터 소스 | api-spec §4.9, screen-spec 4.1 |
| X-18 | 리뷰 평점 정렬 | `GET /api/posts`에 `sort=rating`(`overall_score` DESC) 추가 — **type=REVIEW와 함께만 허용**(그 외 422). "평점 높은 리뷰" 위젯용 | api-spec §4.1, screen-spec 4.4, data-model 8.1(인덱스 노트) |
| X-19 | 복제·일괄 작업 | **전용 API 미도입(MVP)** — 복제=GET 단건+POST 조합(slug 재생성·DRAFT), 일괄 삭제/상태변경=순차 호출. 대량 작업 일상화 시 bulk+일괄 무효화 재검토 | api-spec §5.1 비고, screen-spec 5.3 |
| X-20 | 본인 계정·OTP 재설정 | `GET/PUT /api/admin/me`·`PUT /api/admin/me/password`(EDITOR 포함 본인 — 비번 변경 시 refresh 전체 폐기) + `POST /api/admin/users/{id}/otp-reset`(SUPER_ADMIN, 인증 앱 분실 대응) | api-spec §5.9·§5.3, security-spec 4.1 매트릭스의 구현 경로 |
| X-21 | 대시보드 delta·기간 통계 | **MVP 제외** — stats는 누적 4값만. 레퍼런스의 "+이번 주"·"지난달 대비"·"최근 30일 TOP5"는 미구현(조회수가 누적 단일 컬럼이라 산출 불가). 필요 시 `post_view_daily` 도입 | api-spec §7.3, screen-spec 5.2, data-model 부록 A(후보 테이블) |

### ✅ 확정 (2026-06-12 · 3차 — 검수 B·C·D항: 데이터 모델·충돌·운영 보강)

검수에서 발견된 **데이터 모델 누락(B)·잔존 충돌(C)·운영 보강(D)** 결정. 전 문서 동기화 완료.

| # | 결정 항목 | 확정 | 반영 위치 |
|---|---|---|---|
| X-22 | 카테고리 설명문 | `category.description varchar(300)` 추가 — 카테고리 히어로·메타 description 소스(미입력 시 프론트 기본문 폴백) | data-model 4.1·부록 B, api-spec 2.4·5.4, screen-spec 4.2·5.7, base_concept 5장 |
| X-23 | 서브탭(서브카테고리) | **카테고리별 큐레이션 태그** = `category.sub_tags`(jsonb, 태그 slug 배열·순서 보존·미존재 slug 제거). 서브탭 = [전체]+subTags, 클릭 시 `?tag=` 필터(**동적 렌더**, canonical=기본 URL). **cat-bar는 카테고리만**(전기차/모빌리티 칩은 서브탭으로 흡수). 카테고리 구성은 **시드가 SSOT**(X-32에 따라 3종 car/it/news로 갱신) | data-model 4.1·6.8·10.2, api-spec 2.4·5.4, screen-spec 3.1·4.2·5.7, seo-rendering 2장, base_concept 5장 |
| X-24 | site_setting 스키마 보완 | ① `site_verification` **배열형** `[{provider, metaTag}]`(임의 제공자 — metaTag는 단일 `<meta>`만 허용 검증) ② `analytics.excludeAdmin`(관리자 세션 시 추적 미주입) ③ **`adsense_code` 전용 키** 신설(head 주입·CSP X-11 연계) | data-model 4.8, api-spec 5.6, security-spec §6.1, screen-spec 5.10 |
| X-25 | 이미지 저장 포맷 정책 | **자동 고정** — WebP 동기 변환, **애니메이션 GIF는 재인코딩 생략·원본 서빙**(검증 동일). per-image override(자동/WebP/AVIF/원본)·"사이트 설정 › 미디어" 탭은 **MVP 제외**(레퍼런스 에디터 모달 문구 폐기. 도입 시 upload `format` 파라미터 + 미디어 키 신설) | api-spec 5.2, screen-spec 5.4.5, security-spec §7, base_concept 10.2 |
| X-26 | spec_table 입력 구조 | 에디터 입력은 플랫 키-값 유지, **저장 시 단일 그룹 `[{group:"", rows}]` 래핑** — 스키마(그룹 2단)는 유지, 그룹 편집 UI는 추후 | data-model 6.4, screen-spec 5.4.2 |
| X-27 | 검색 사이드바 | 레퍼런스 "인기 검색어" **미도입**(검색어 로깅 없음) → **인기 태그**(X-17 API)로 대체 | screen-spec 4.5 |
| X-28 | 조회수 버퍼 종료 flush | **정상 종료 훅에서 버퍼 잔량 1회 플러시** — 수동 배포(compose 재시작)마다의 유실 방지. 크래시 유실만 용인 | base_concept 7.4, infra 9.1 |
| X-29 | 예약 발행 스케줄러 | **1분 주기 폴링**(`DRAFT AND published_at <= now()`) + **기동 시 지난 예약 일괄 발행**(미스파이어 복구) + 글별 캐시 무효화(D-7 정합) | base_concept 12.5 |
| X-30 | 푸터 사업자 정보·legal 값 | 푸터 사업자 정보 = **프론트 상수 하드코딩**(site_setting 키 미도입, 변경 잦으면 키 추가). `doc/legal` 【 】 placeholder는 법적 페이지 마일스톤(M4~M7)에서 일괄 확정 | base_concept 11장, prd 7장 |
| X-31 | 제휴 고지 문구 | **운영 규칙** — 제휴(쿠팡 파트너스 등) 링크 포함 글은 고지 문구를 본문에 수동 삽입(콜아웃 노드, `doc/legal/affiliate-disclosure-full.md` 문구). 자동 삽입 미도입 | screen-spec 5.4 |

> 인프라 운영 결정 **I-9**(Next 자체 `/api/*` 라우트 내부망 전용)·**I-10**(NTP 시간 동기화 필수)도 함께 확정 — 아래 인프라 표·infra.md v0.2 참조. prd에는 NFR-13(품질/테스트, 추가 제안) 신설.

### ✅ 확정 (2026-06-12 · 4차 — 리뷰 카테고리 운영 정책)

"리뷰 항목 토글·상세 헤드 이중 칩(리뷰+자동차)·평점 정렬" 질의에서 확정 — **A안: 리뷰 = 콘텐츠 type, 카테고리 = 주제**.

| # | 결정 항목 | 확정 | 반영 위치 |
|---|---|---|---|
| X-32 | 리뷰 글의 카테고리 운영(A안) | **카테고리 = 주제(자동차/IT/뉴스, 글당 1개), 리뷰 = type.** ① 시드 카테고리 **3종**(리뷰 카테고리 제거) ② 칩 렌더 = REVIEW면 **['리뷰' 타입 칩(accent 고정)] + [카테고리 칩]**(레퍼런스 2칩 재현) ③ **리뷰 허브 `/reviews` 신설**(type=REVIEW 목록 — 탭=카테고리 필터, 정렬 최신/평점순, ISR·index·sitemap 포함) ④ 내비·cat-bar에 '리뷰' 고정 항목 ⑤ 테마 catColors에서 리뷰 제외(타입 칩=accent 고정) ⑥ 홈 빌더 feed/grid에 `postType` opt 추가 ⑦ breadcrumb = 홈 › 카테고리 › 글제목 | base_concept 1·3·12.7·12.8장, data-model 6.6~6.7·10.2·부록 F, api-spec 4.1, screen-spec 2.2·3.1·3.3·4.1·4.4·**4.6 신설**·5.5~5.6, seo-rendering 2·3.1·5.1·부록 A |
| X-33 | type 전환 시 review_detail 처리 | `REVIEW → ARTICLE`로 **저장 시 review_detail 행 삭제**(에디터는 저장 전 경고 모달 — 고아 행 방지, 재전환 시 재입력) | data-model 4.4, api-spec 5.1.2, screen-spec 5.4.1 |

### ⏸ 연동/확장 시점에 '값'만 채우는 잔여 (의사결정은 완료)

접근법·구조는 모두 확정. 아래는 외부 연동/스케일 이벤트가 와야 구체 값이 정해지는 항목.

| 항목 | 트리거 |
|---|---|
| CSP 출처 허용목록 '값'(X-11 접근법 확정) | AdSense/GA/Taboola 연동 시 |
| `login_attempt` 풀 테이블(X-9 계정잠금 확정) | 다중 인스턴스 전환·감사 이력 필요 시 |
| `post_view_daily` 테이블(X-21 정책 확정 — MVP는 누적값만) | 대시보드 delta·기간 랭킹 필요 시 |
| 대량 일괄 작업 bulk API(X-19 — MVP는 순차 호출) | 일괄 작업이 일상화될 때 |

### ✅ 로컬 미결 일괄 확정 (2026-06-12)

각 문서 고유의 로컬 미결을 권장안대로 일괄 확정. 상세는 각 문서 미결 표 + 일괄 확정 배너 참조.

| 문서 | 확정 요지 |
|---|---|
| data-model | D-2 태그병합 로그없음(MVP) · D-5 단일 인스턴스 유지 |
| api-spec | Q-API-1 OTP는 첫 코드검증서 확정 · Q-API-2 토큰 프리뷰 · Q-API-3 ad 필터=프론트 · Q-API-4 목록 빈200/상세404 · Q-API-6 전용 순서 API · Q-API-7 PUT 재사용 |
| security | S-1 강제 setup 분기 · S-3 하이브리드 검증(RS256/EdDSA 비대칭) · S-5 스크립트 검토+감사 · S-7 앱메모리 rate limit |
| seo-rendering | D-1 NewsArticle(평가성=Article) · D-3 검색 Disallow+noindex · ~~D-4 태그 noindex+sitemap 제외~~ → **D-4″ 카테고리 서브탭 큐레이션 태그만 index+sitemap 수록(2026-08-15 번복)** · D-6 webhook=Next route handler · D-7 스케줄러 정시 무효화 |
| screen | S-1 검색 noindex · S-2 slug-check 전용 API · S-3 대시보드 집계 API · S-5 모바일 광고레일 제거 · S-6 `/admin`+`/admin/login` |
| prd | Q-1 발행생산성 수기(MVP) · Q-6 스니펫 미리보기 포함 · Q-7 법적페이지=AdSense 승인 전 필수 |

**인프라 운영 결정:**

| # | 결정 |
|---|---|
| I-1 | 오리진 보호 = **Cloudflare Tunnel**(cloudflared) — 포트포워딩 불필요·IP 완전 은닉 |
| I-3 | 앱 실행 = **docker compose 컨테이너** |
| I-5 | 이미지 오프사이트 백업 = **TODO 유지**(현 범위 DB pg_dump만) |
| I-2/4/6/7/8 | nginx 호스트 직접 · ads.txt=Next route · .env 파일권한 · 복구 리허설 분기1회 · 보안헤더 nginx 단일 |
| I-9 | Next 자체 `/api/*` 라우트(revalidate 웹훅·헬스) = **내부망 전용** — 외부 `/api/*`는 nginx가 전부 WebFlux로 라우팅(검수 D항, infra 3장 주석). 외부 감시는 공개 URL 사용 |
| I-10 | 서버 **NTP 시간 동기화(chrony) 필수** — TOTP ±30초 윈도우·예약 발행 KST 의존(검수 D항, infra 8.4) |

> **모든 설계 결정 확정 완료.** 남은 것은 외부 연동/스케일 시점에 값만 채우는 항목뿐(위 표).

### 🛠 구현 단계 결정 (스펙-프레임워크 공백 보완)

| # | 결정 | 근거·이연 |
|---|---|---|
| M3-1 | **목록 페이지(카테고리·리뷰허브·태그) 렌더 = 동적 + graceful fallback** (홈·글상세는 ISR 유지) | 페이지네이션·필터가 `searchParams`를 읽어, Next 16에서 정적 프리렌더하려면 PPR `cacheComponents`가 필요. 그러나 PPR은 `lib/api.ts`의 `next:{revalidate,tags}` 캐싱 모델·M6 `revalidateTag` 무효화와 충돌(회귀 위험). 따라서 **Suspense 격리(PPR-ready) + `.catch` 폴백**으로 NFR-8(읽기 가용성: 백엔드 down→500 아닌 200 빈 상태, 실측 확인)을 충족하고 데이터 fetch는 5분 캐싱. **진짜 정적 쉘(PPR) 전환은 별도 캐싱 아키텍처 마일스톤으로 이연**. seo-rendering §2 보완·tasks.md M3 헤더. |
| M4-1 | **한글 slug 정규화 = `[slug]` 라우트 boundary에서 1회 디코드** | Next 16은 page 본문엔 **인코딩된** `params.slug`(`%EC…`), `generateMetadata`엔 **디코드된** slug를 전달(비대칭). 본문이 인코딩 slug를 `getPost`/`getPosts({tag})`에 넘기면 `lib/api.ts`의 encodeURIComponent/URLSearchParams가 한 번 더 인코딩 → 백엔드가 이중인코딩(`%25EC…`) 받아 글상세 400→notFound, 태그 빈결과(조용히 깨짐). M3 회귀(실측). 수정: `lib/seo/slug.ts decodeSlugParam()`로 posts·tag·category 라우트 boundary에서 평문 통일(`lib/api.ts` 단일인코딩 계약 불변). |
| M4-2 | **WebSite JSON-LD SearchAction 제거(M5 재추가)** | SearchAction `urlTemplate`이 미구현 라우트(`/search`=M5)이자 robots.txt가 Disallow한 URL을 sitelinks 타깃으로 광고하는 모순. M4에선 SearchAction 제거(WebSite 노드 name/url만), **M5 검색화면 구현 시 재추가**(jsonld.ts에 마커 주석). HeaderSearch form action="/search"는 기존 M5 UX 이연 유지. → **M5에서 /search 신설 + SearchAction·HeaderSearch 재연결 완료.** |
| M5-1 | **조회수 버퍼 파이프라인 = 앱 메모리 + 60초 배치 플러시 + SIGTERM 종료훅** (hot row 회피) | 바이럴 글 hot row 락 경합 회피: increment는 `ConcurrentHashMap<postId,AtomicLong>` +1 즉시(DB 무접근), `@Scheduled(60s)` 배치가 `UPDATE post SET view_count=view_count+:delta`를 **단일 reactive 트랜잭션**(TransactionalOperator)으로 원자 반영(부분 실패 롤백→재시도 안전 — 비트랜잭션이면 이중카운트). 표시값=DB+버퍼. `SmartLifecycle.stop()`(getPhase=MAX_VALUE, R2DBC보다 먼저)에서 `flushAll` 1회(X-28 SIGTERM 잔량). 디바운스=HttpOnly 쿠키(쿠키명 **SHA-256 절단** — hashCode 충돌 시 타 글 조회 유실 방지). 단일 인스턴스(D-5), `CountingService` 인터페이스 추상화(NFR-11 Redis 대비). |
| M5-2 | **ViewCount 클라이언트 섬 fetch 경로 = same-origin `/api/posts/{slug}/view`** (I-9 준수) | 클라 섬이 `${NEXT_PUBLIC_API_BASE ?? ''}/api/posts/{slug}/view` POST(`credentials:include`). prod=상대경로→nginx→WebFlux, dev=`NEXT_PUBLIC_API_BASE=http://localhost:8080`+백엔드 CORS(local 프로파일 한정·prod 비활성). **Next route handler를 `/api/*` 아래 두지 않음**(I-9 — nginx가 외부 `/api/*`를 전부 WebFlux로 라우팅해 가려짐). 마운트 시 1회 POST·CLS 고정폭 placeholder·실패 graceful·revalidate 안티패턴 금지. |
