# 와우인포 (WowInfo)

자동차·IT·뉴스 정보/리뷰 블로그. 모노레포 구성 — Next.js(공개·관리자) + Spring WebFlux(API) + PostgreSQL.

- **명세(SSOT)**: [`doc/base_concept.md`](doc/base_concept.md), [`doc/spec/`](doc/spec/), 결정 로그 [`doc/spec/README.md`](doc/spec/README.md)
- **개발 태스크**: [`doc/tasks.md`](doc/tasks.md) (M0~M8)
- **현재 단계**: **M5 — 검색·조회수·랭킹 완료**(검색 화면·조회수 버퍼 파이프라인·홈 랭킹 갱신)

## 저장소 구조

```
blog-project/
├── backend/            Spring Boot 4.1 (Java 25) · WebFlux · R2DBC · Flyway(JDBC) · Security · Actuator · springdoc
├── frontend/           Next.js 16 (App Router, TS) · app/(public) · app/(admin)/admin
├── docker-compose.yml  Postgres 16 (M0 활성). backend/frontend 빌드 블록은 M8까지 보류
├── .env.example        환경 변수 형상(값 더미) — 실제 .env 는 커밋 금지
└── doc/                명세·태스크·법적 페이지 초안·레퍼런스
```

## 사전 요구

| 도구 | 버전(검증 기준) |
|---|---|
| JDK | 25 (Corretto 25 확인) |
| Node.js | 22+ |
| Docker | Compose v2 |

## 로컬 기동 절차

```bash
# 1) 환경 변수 준비 (.env 는 gitignore 됨)
cp .env.example .env
#    로컬 개발이면 기본값으로 충분: POSTGRES_USER/PASSWORD/DB=wowinfo

# 2) Postgres 기동 (compose)
docker compose up -d postgres
docker inspect --format='{{.State.Health.Status}}' wowinfo-pg   # → healthy

# 3) 백엔드 (호스트 직접 실행) — http://localhost:8080
cd backend && ./gradlew bootRun
#    부팅 시 Flyway 가 JDBC 로 마이그레이션 실행(M0 단계는 마이그레이션 0건),
#    런타임 데이터 접근은 R2DBC.
curl http://localhost:8080/actuator/health        # → {"status":"UP"}
#    API 문서: http://localhost:8080/swagger-ui.html

# 4) 프론트엔드 (호스트 직접 실행) — http://localhost:3000
cd frontend && npm install && npm run dev
#    /        공개 영역 임시 페이지
#    /admin   관리자 영역 임시 페이지
```

> 백엔드 `local` 프로파일은 DB 접속을 `localhost:5432` 기본값으로 사용하므로, compose Postgres 만 떠 있으면
> `.env` 를 export 하지 않아도 `./gradlew bootRun` 이 그대로 붙는다(기본 계정 `wowinfo`/`wowinfo`).
> 운영(`prod`) 및 컨테이너 구동 시에는 compose 가 `SPRING_R2DBC_URL`·`SPRING_FLYWAY_URL` 등으로 주입한다.

## 정리

```bash
docker compose down            # 컨테이너 정지(볼륨 유지)
docker compose down -v         # 볼륨(pgdata)까지 삭제 — DB 초기화
```

## 마일스톤

| MS | 내용 | 상태 |
|---|---|---|
| M0 | 스캐폴딩(모노레포 + compose Postgres + 양 앱 부팅) | ✅ 완료 |
| M1 | DB 스키마·Flyway(V1/V2)·시드·R2DBC 매핑 | ✅ 완료 |
| M2 | 공개 읽기 API | ✅ 완료 |
| M3 | 프론트 이식+연동(공개 화면 6종 — 홈·카테고리·기사·리뷰·리뷰허브·태그) | ✅ 완료 |
| M4 | SEO(메타·JSON-LD·sitemap·robots·RSS)+법적페이지 5종+다크/라이트 토글 | ✅ 완료 |
| M5 | 검색 화면(/search)+조회수 버퍼 파이프라인+홈 랭킹 갱신 | ✅ 완료 |
| M6~M8 | 관리자 인증·에디터·빌더·운영 | 예정 |

## 결정 기록 / 규약

- 환경 변수 전체: [infra §5](doc/spec/infra.md) · `.env.example`
- Tailwind 스코프 전략(admin 한정·preflight 격리): [`doc/frontend-tailwind-scope.md`](doc/frontend-tailwind-scope.md)
- backend 패키지: `com.wowinfo` · 시간 저장은 UTC(`TIMESTAMPTZ`), 표기 KST
- **결정 M3-1 (목록 페이지 렌더 정책)**: 카테고리·리뷰허브·태그는 페이지네이션·필터가 `searchParams`를 읽어 **동적 렌더**로 둔다(Next 16에서 정적 프리렌더하려면 PPR `cacheComponents`가 필요하나, 이는 `lib/api.ts`의 `revalidate`/`tags` 캐싱 모델·M6 `revalidateTag` 무효화와 충돌). NFR-8(읽기 가용성)은 **graceful fallback**(백엔드 down 시 500이 아닌 200 빈 상태, 실측 확인)으로 충족하고, 데이터 fetch는 5분 캐싱한다. **홈·글상세는 기존대로 ISR 캐시 서빙**. 진짜 정적 쉘(PPR) 전환은 캐싱 아키텍처 마일스톤으로 이연. 상세는 [`doc/tasks.md` M3 헤더](doc/tasks.md) · seo-rendering §2.
- **결정 M4-1 (한글 slug 정규화)**: Next 16은 page 본문엔 인코딩된 `params.slug`를, `generateMetadata`엔 디코드된 slug를 전달한다. 본문이 인코딩 slug를 `getPost`/`getPosts`에 넘기면 이중인코딩되어 백엔드 400(글상세 notFound)·빈결과(태그). 각 `[slug]` 라우트 boundary에서 `decodeSlugParam()`(lib/seo/slug.ts)로 1회 디코드해 평문 통일(`lib/api.ts` 단일인코딩 계약 불변). M3 회귀였고 M4에서 수정.
- **결정 M4-2 (SearchAction 이연)**: WebSite JSON-LD의 SearchAction이 미구현(M5)·robots Disallow된 `/search`를 가리키는 모순 → M4에선 SearchAction 제거(WebSite 노드만 방출), **M5 검색화면 구현 시 재추가**(M5에서 재연결 완료).
- **결정 M5-1 (조회수 버퍼 — hot row 회피)**: 앱 메모리 버퍼(`ConcurrentHashMap`)에 +1 즉시 응답(DB 무접근) → `@Scheduled` 60초 배치 `UPDATE view_count += delta`로 일괄 반영(**단일 reactive 트랜잭션**으로 원자화 — 부분 실패 시 롤백·재시도 안전). 표시값 = DB + 버퍼 미반영분. **SIGTERM 종료훅(`SmartLifecycle.stop`)에서 잔량 1회 flush**(X-28). 디바운스는 HttpOnly 쿠키(쿠키명 SHA-256 절단으로 충돌 회피). 단일 인스턴스 전제(D-5), `CountingService` 인터페이스로 추상화(NFR-11 — Redis 교체 대비).
- **결정 M5-2 (ViewCount 섬 fetch 경로 — I-9)**: 조회수는 클라이언트 섬이 same-origin `${NEXT_PUBLIC_API_BASE ?? ''}/api/posts/{slug}/view`로 POST(`credentials:include`). prod는 nginx가 `/api/*`를 백엔드로 라우팅(상대경로), dev는 `NEXT_PUBLIC_API_BASE=http://localhost:8080` + 백엔드 CORS(local 프로파일 한정). **Next route handler를 `/api/*` 아래 두지 않음**(I-9 — nginx가 외부 `/api/*`를 전부 WebFlux로 보냄). "조회수 변경→revalidate" 안티패턴 금지(클라 fetch만).
