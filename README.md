# 와우인포 (WowInfo)

자동차·IT·뉴스 정보/리뷰 블로그. 모노레포 구성 — Next.js(공개·관리자) + Spring WebFlux(API) + PostgreSQL.

- **명세(SSOT)**: [`doc/base_concept.md`](doc/base_concept.md), [`doc/spec/`](doc/spec/), 결정 로그 [`doc/spec/README.md`](doc/spec/README.md)
- **개발 태스크**: [`doc/tasks.md`](doc/tasks.md) (M0~M8)
- **현재 단계**: **M0 — 스캐폴딩 완료**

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
| M3~M8 | 프론트 이식·SEO·검색/조회수·관리자·운영 | 예정 |

## 결정 기록 / 규약

- 환경 변수 전체: [infra §5](doc/spec/infra.md) · `.env.example`
- Tailwind 스코프 전략(admin 한정·preflight 격리): [`doc/frontend-tailwind-scope.md`](doc/frontend-tailwind-scope.md)
- backend 패키지: `com.wowinfo` · 시간 저장은 UTC(`TIMESTAMPTZ`), 표기 KST
