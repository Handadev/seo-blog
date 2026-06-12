# 인프라·배포 명세서 — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (10장 보안/운영, 11장 공통/인프라, 2장 아키텍처, 9장 캐싱)
> 대상 인프라: **자체 리눅스 서버** / 진입: **Cloudflare → nginx** / 런타임: **Next.js + Spring WebFlux + PostgreSQL**(docker-compose)
> 이 문서는 base_concept 11장(배포 토폴로지·이미지 스토리지·사이트설정 주입·법적 페이지·정적 파일)과 10.3(백업)·10.6(모니터링)을 **설정 파일·스크립트·절차 수준**으로 구체화한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.2 (검수 보완) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | [`data-model.md`](./data-model.md)(5장·DB·site_setting·시드), `security-spec.md`(4·10장 살균·rate limit·CSP), `seo-rendering.md`(7·8·9장 ISR·revalidate·purge), `api-spec.md`(6장) — *전 문서 Draft 완료* |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.2 | 2026-06-12 | 검수 보완 — `PREVIEW_SECRET` 프론트→백엔드 이동(X-16), Next 자체 `/api/*` 라우트 내부 전용 명시(I-9), NTP 시간 동기화 추가(I-10), 배포 시 조회수 버퍼 flush 노트(X-28) | — |
| v0.1 | 2026-06-12 | 초안 — 배포 토폴로지·nginx·docker-compose·env·이미지 스토리지·백업·모니터링·배포 절차·사이트설정 주입·정적 파일 | — |

---

## 1. 목적 & 범위

- **목적**: base_concept 2·9·10·11장을 운영 가능한 형태(설정 파일, compose, env 표, cron 스크립트, 절차 체크리스트)로 확정하여 자체 서버 배포의 단일 기준(SSOT)을 제공한다.
- **범위(In)**: 배포 토폴로지, nginx 리버스 프록시, docker-compose, 환경 변수 설계, 이미지 로컬 스토리지, DB 백업·복구, 모니터링·장애 대응, 수동 배포 절차, 사이트 설정 동적 주입·법적 페이지·정적 파일.
- **범위 외(Out)**: CI/CD·무중단 배포·롤백 자동화, 이미지 오프사이트 백업, 미디어 라이브러리 — base_concept **14장 TODO**. 본 문서 곳곳에 `TODO(14장)`로 표기.
- **SSOT 원칙**: 충돌 시 base_concept 갱신을 동반한다(README 규약).

---

## 2. 배포 토폴로지

### 2.1 아키텍처 다이어그램

```mermaid
flowchart TD
    U[사용자 브라우저]
    subgraph CF[Cloudflare 엣지]
      DNS[DNS · CDN 캐시 · SSL · DDoS · WAF]
    end
    subgraph HOST[자체 리눅스 서버 1대]
      NG[nginx 리버스 프록시<br/>:80/:443 · gzip · 정적서빙]
      subgraph DC[docker-compose 네트워크 wowinfo-net]
        FE[Next.js SSR/ISR<br/>:3000]
        BE[Spring WebFlux /api/*<br/>:8080]
        PG[(PostgreSQL 16<br/>:5432 · volume pgdata)]
      end
      UP[/data/uploads/<br/>로컬 디스크 이미지/]
    end
    U -->|HTTPS| DNS
    DNS -->|오리진: 터널/방화벽 IP| NG
    NG -->|/| FE
    NG -->|/api/*| BE
    NG -->|/uploads/*| UP
    FE -->|REST| BE
    BE -->|R2DBC| PG
    BE -.->|이미지 저장| UP
```

> ASCII 대체 표현(요청 경로):
> ```
> [사용자] → Cloudflare(DNS·CDN·SSL·DDoS·WAF) → nginx
>                                                 ├─ /          → Next.js (SSR/ISR) :3000
>                                                 ├─ /api/*      → Spring WebFlux  :8080
>                                                 └─ /uploads/*  → 정적 이미지 파일 (/data/uploads)
> Next.js ──REST──> WebFlux ──R2DBC──> PostgreSQL
> WebFlux ──파일쓰기──> /data/uploads (업로드 저장)
> ```

### 2.2 구성요소 역할

| 구성요소 | 역할 | 비고 |
|---|---|---|
| **Cloudflare** | DNS·엣지 CDN 캐시·SSL(HTTPS) 종단·DDoS 방어·WAF·rate limiting | 오리진 IP 은닉(2.3). `/api/*`·`/admin/*`는 엣지 캐시 제외(9.1) |
| **nginx** | 경로 기반 리버스 프록시(`/`→Next, `/api/*`→WebFlux, `/uploads/*`→정적), gzip, 캐시 헤더, 업로드 크기 제한, 보안 헤더, `/ads.txt`·소유확인 파일 서빙 | 호스트 직접 실행 또는 컨테이너(권장: 호스트 직접) |
| **Next.js** | SSR/ISR 렌더, BFF(메타·sitemap·RSS), 사이트설정 동적 주입(9장 site_setting), revalidate webhook 수신 | 컨테이너 `:3000`, ISR 캐시가 읽기 가용성 핵심(2.4) |
| **Spring WebFlux** | 공개·관리 REST API(`/api/*`), 인증(JWT/OTP), 이미지 업로드·변환, 조회수 버퍼·플러시 | 컨테이너 `:8080`, Actuator `/actuator/health` |
| **PostgreSQL** | 콘텐츠·계정·site_setting·refresh token 저장 | 컨테이너 `:5432`, named volume `pgdata` 영속화 |
| **uploads(로컬 디스크)** | 업로드 이미지 원본/변환본 저장, nginx가 `/uploads/*`로 정적 서빙 | `/data/uploads`(2.5장 경로 추상화 / 5장) |

### 2.3 오리진 IP 은닉

자체(가정용) 서버라 실제 IP 노출은 직접적 공격 표면이 됨 → **Cloudflare를 통해서만 접근**되도록 강제.

- **DNS는 Cloudflare 프록시(주황 구름) ON** → 공개 DNS에 서버 실제 IP가 노출되지 않음.
- **오리진 방화벽**: nginx(443/80)는 **Cloudflare IP 대역에서 오는 요청만 허용**(나머지 차단) → 우회 직접 접속 차단. 권장: **Cloudflare Tunnel(cloudflared)** 사용 시 인바운드 포트 개방 자체가 불필요(가정 회선·NAT에 유리, IP 완전 은닉).
- **Cloudflare Origin 인증서** + nginx `ssl_verify_client`(Authenticated Origin Pulls)로 오리진을 Cloudflare로만 한정(터널 미사용 시).
- `/admin`은 추가로 Cloudflare Access(Zero Trust)·지오/IP 제한 권장(base_concept 10.4).
- 클라이언트 실제 IP는 `CF-Connecting-IP` 헤더로 전달 → nginx `real_ip` 설정으로 복원(rate limit·로그 정확도).

---

## 3. nginx 구성

경로 기반 프록시 + 정적 서빙 + 캐시/압축/보안 헤더. 아래는 `etc/nginx/conf.d/wowinfo.conf` 예시(요지).

```nginx
# --- 업스트림 (docker-compose 서비스명 또는 호스트 포트) ---
upstream nextjs   { server 127.0.0.1:3000; keepalive 32; }
upstream webflux  { server 127.0.0.1:8080; keepalive 32; }

# --- Cloudflare 실IP 복원 (CF-Connecting-IP) ---
# 실제 운영 시 Cloudflare 공개 IP 목록을 set_real_ip_from 으로 모두 등록
real_ip_header CF-Connecting-IP;
# set_real_ip_from 173.245.48.0/20;  ... (Cloudflare 대역 전체)

# --- gzip 압축 ---
gzip              on;
gzip_comp_level   5;
gzip_min_length   1024;
gzip_proxied      any;
gzip_vary         on;
gzip_types        text/plain text/css application/json application/javascript
                  text/xml application/xml application/rss+xml image/svg+xml;

server {
    listen 443 ssl http2;
    server_name wowinfo.example.com;

    # Cloudflare Origin 인증서 (또는 Cloudflare Tunnel 사용 시 생략)
    ssl_certificate     /etc/nginx/ssl/cf-origin.pem;
    ssl_certificate_key /etc/nginx/ssl/cf-origin.key;

    # 업로드 크기 제한 (이미지 10MB, base_concept 10.2와 정합)
    client_max_body_size 12m;

    # --- 보안 헤더 (선택, security-spec CSP와 정합) ---
    add_header X-Content-Type-Options "nosniff"          always;
    add_header X-Frame-Options        "DENY"              always;   # security §8.3 정합(클릭재킹 차단)
    add_header Referrer-Policy        "strict-origin-when-cross-origin" always;
    # HSTS는 Cloudflare 또는 여기서 1곳만 (중복 방지) — security §8.3과 동일 값
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
    # Content-Security-Policy 는 security-spec.md 의 정책을 단일 출처로 주입

    # ========== /uploads/* : 정적 이미지 서빙 (실행권한 없음) ==========
    location /uploads/ {
        alias /data/uploads/;
        # 디렉터리 리스팅 금지
        autoindex off;
        # 이미지는 파일명 해시로 캐시버스팅(9.1) → 장기 캐시 안전
        expires 30d;
        add_header Cache-Control "public, max-age=2592000, immutable";
        # 업로드 디렉터리에서 스크립트 실행 차단 (정적 파일만)
        location ~* \.(php|phtml|pl|py|cgi|sh|jsp)$ { return 403; }
        # 허용 이미지 확장자 외 차단 (선택)
        location ~* \.(jpg|jpeg|png|webp|avif|gif|svg|ico)$ { try_files $uri =404; }
    }

    # ========== Next.js 정적 자산 캐시 (_next/static 은 불변 해시) ==========
    location /_next/static/ {
        proxy_pass http://nextjs;
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # ========== /api/* : Spring WebFlux ==========
    location /api/ {
        proxy_pass http://webflux;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;       # 복원된 CF-Connecting-IP
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        # /api 는 엣지/프록시 캐시 금지 (동적). Cache-Control은 백엔드가 부여(9.1)
    }

    # ========== /ads.txt · 소유확인 파일 (site_setting 기반, 9장) ==========
    # 방식 A) Next.js route handler가 site_setting 값으로 응답 → 그냥 / 로 프록시(아래)
    # 방식 B) nginx 직접 서빙 (정적 파일로 둘 경우)
    #   location = /ads.txt { alias /data/static/ads.txt; }
    #   location = /googleXXXX.html { alias /data/static/googleXXXX.html; }

    # ========== / : Next.js (SSR/ISR) — 기본 라우트 ==========
    location / {
        proxy_pass http://nextjs;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade           $http_upgrade;       # HMR/websocket 대비
        proxy_set_header Connection        "upgrade";
        proxy_read_timeout 60s;
    }
}

# HTTP → HTTPS 리다이렉트 (Cloudflare가 앞단 처리하나 오리진 직접 접근 대비)
server {
    listen 80;
    server_name wowinfo.example.com;
    return 301 https://$host$request_uri;
}
```

> ⚠️ **Next.js 자체 `/api/*` 라우트는 외부 도달 불가 (I-9)** — 위 설정은 외부 `/api/*`를 전부 WebFlux로 보낸다. 따라서 Next의 `/api/revalidate`(revalidate webhook)·`/api/health`(헬스)는 **내부망 전용**이다:
> - revalidate webhook은 backend → `http://frontend:3000/api/revalidate` **컨테이너 네트워크 직접 호출**(외부 비노출 = 시크릿 토큰과 이중 방어, seo-rendering 6.2).
> - compose 헬스체크도 컨테이너 직접 호출이라 영향 없음. **외부(UptimeRobot) 감시는 공개 페이지 URL·공개 API GET을 사용**(8장).

### 3.1 `/ads.txt` · 소유확인 파일 처리 (권장 방식)

- **권장: Next.js route handler가 `site_setting`에서 값을 읽어 응답**(base_concept 11장, 14장 AdSense). 관리자 화면에서 값만 바꾸면 코드 수정 없이 반영 → nginx는 `/` 프록시로 위임.
  - `/ads.txt` ← `site_setting.ads_txt`(data-model 4.8)
  - `/googleXXXX.html`(소유확인 파일 방식) ← `site_setting.site_verification` 기반 route handler
  - `<meta name="google-site-verification">`(메타 방식, 권장) ← Next `<head>` 주입(9장)
- **대안: nginx 직접 서빙** — 정적 파일을 `/data/static/`에 두고 `location =`로 매핑(위 주석). 값 변경이 잦지 않고 관리자 UI 연동을 미루는 경우.

---

## 4. 컨테이너 / docker-compose

모노레포 루트 `docker-compose.yml`. Postgres는 항상 컨테이너, backend/frontend는 컨테이너 또는 **호스트 직접 실행** 선택 가능(base_concept 11장 "또는 일부 호스트 직접 실행"). nginx는 호스트 직접 실행 권장(인증서·포트 관리 단순).

```yaml
services:
  postgres:
    image: postgres:16
    container_name: wowinfo-pg
    restart: unless-stopped
    environment:
      POSTGRES_USER:     ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB:       ${POSTGRES_DB}
      TZ: Asia/Seoul
    volumes:
      - pgdata:/var/lib/postgresql/data        # named volume 영속화 (10.3)
    networks: [wowinfo-net]
    # DB는 외부 비공개: 호스트 localhost로만 노출(백업·점검용)
    ports:
      - "127.0.0.1:5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    container_name: wowinfo-be
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy           # DB 준비 후 부팅 (Flyway 마이그레이션)
    environment:
      SPRING_R2DBC_URL:      ${R2DBC_URL}
      SPRING_R2DBC_USERNAME: ${POSTGRES_USER}
      SPRING_R2DBC_PASSWORD: ${POSTGRES_PASSWORD}
      SPRING_FLYWAY_URL:     ${JDBC_URL}      # Flyway는 JDBC로 부팅 시 실행(data-model 9장)
      APP_JWT_PRIVATE_KEY:   ${JWT_PRIVATE_KEY}   # RS256/EdDSA 비대칭 서명(security S-3)
      APP_JWT_PUBLIC_KEY:    ${JWT_PUBLIC_KEY}
      APP_OTP_ENC_KEY:       ${OTP_ENC_KEY}       # otp_secret AES-GCM 암호화(X-10)
      APP_PREVIEW_SECRET:    ${PREVIEW_SECRET}    # DRAFT 프리뷰 토큰 HMAC — 발급·검증 모두 백엔드(X-16)
      APP_UPLOAD_DIR:        ${UPLOAD_DIR}
      APP_CORS_ORIGIN:       ${CORS_ORIGIN}
      TZ: Asia/Seoul
    volumes:
      - ${UPLOAD_DIR_HOST}:/data/uploads       # 업로드 디렉터리 bind mount (호스트 ↔ 컨테이너)
    ports:
      - "127.0.0.1:8080:8080"
    networks: [wowinfo-net]
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://localhost:8080/actuator/health | grep -q UP"]
      interval: 15s
      timeout: 5s
      retries: 5

  frontend:
    build: ./frontend
    container_name: wowinfo-fe
    restart: unless-stopped
    depends_on: [backend]
    environment:
      # 서버 컴포넌트가 컨테이너 네트워크로 백엔드 직접 호출
      INTERNAL_API_BASE: http://backend:8080
      NEXT_PUBLIC_SITE_URL: ${SITE_URL}
      REVALIDATE_SECRET:    ${REVALIDATE_SECRET}
      JWT_PUBLIC_KEY:       ${JWT_PUBLIC_KEY}    # Edge 미들웨어 JWT 서명검증(공개키만, security S-3)
      TZ: Asia/Seoul
    ports:
      - "127.0.0.1:3000:3000"
    networks: [wowinfo-net]
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://localhost:3000/api/health || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 5

volumes:
  pgdata:                                       # 논리백업(pg_dump)과 별개의 영속화(10.3)

networks:
  wowinfo-net:
    driver: bridge
```

### 4.1 운영 메모

- **네트워크**: 단일 bridge `wowinfo-net`. frontend→backend는 서비스명(`backend:8080`)으로 호출, 외부 노출 포트는 모두 `127.0.0.1:`로 바인딩(직접 인터넷 노출 금지, nginx가 유일한 입구).
- **헬스체크**: backend는 Actuator `/actuator/health`(DB 연결 포함 readiness, base_concept 10.6), frontend는 `/api/health`(경량 라우트), postgres는 `pg_isready`.
- **재시작 정책**: `restart: unless-stopped`(서버 재부팅·크래시 시 자동 복구, 수동 중지는 존중).
- **호스트 직접 실행 옵션**: backend(`java -jar`), frontend(`next start`)를 systemd 서비스로 띄워도 됨 → 이때 nginx upstream은 동일 `127.0.0.1:8080/3000`. compose는 최소 postgres만 운영하는 구성도 허용.
- **부팅 순서**: `depends_on + condition: service_healthy`로 DB → backend(Flyway) → frontend 순 보장.

---

## 5. 환경 변수(.env) 설계

루트 `.env`(compose가 읽음) + 필요 시 `backend/.env`·`frontend/.env.local` 분리. **비밀값은 git 커밋 금지**(`.gitignore`), `.env.example`만 형상 관리.

### 5.1 데이터베이스

| 이름 | 용도 | 예시 | 비밀 |
|---|---|---|---|
| `POSTGRES_USER` | DB 사용자 | `wowinfo` | △ |
| `POSTGRES_PASSWORD` | DB 비밀번호 | `(강한 랜덤)` | ✅ |
| `POSTGRES_DB` | DB 이름 | `wowinfo` | ✕ |
| `R2DBC_URL` | 백엔드 R2DBC 접속(런타임) | `r2dbc:postgresql://postgres:5432/wowinfo` | ✕ |
| `JDBC_URL` | Flyway 마이그레이션(JDBC) | `jdbc:postgresql://postgres:5432/wowinfo` | ✕ |

### 5.2 백엔드 (WebFlux)

| 이름 | 용도 | 예시 | 비밀 |
|---|---|---|---|
| `JWT_PRIVATE_KEY` | Access/Refresh JWT 서명 **개인키**(RS256/EdDSA, 비대칭 — security S-3 확정) | `(PEM, 백엔드 전용)` | ✅ |
| `JWT_PUBLIC_KEY` | JWT 검증 **공개키**(Next.js Edge 미들웨어 서명검증용) | `(PEM)` | △ |
| `OTP_ENC_KEY` | `otp_secret` at-rest AES-GCM 암호화 키(X-10/S-2 확정) | `(32바이트 랜덤)` | ✅ |
| `COOKIE_SECRET` | 쿠키 서명/CSRF double-submit 시크릿 | `(랜덤)` | ✅ |
| `PREVIEW_SECRET` | DRAFT 프리뷰 토큰 HMAC 서명 키 — **발급·검증 모두 백엔드**(X-16, api-spec §5.1.6·§4.11) | `(랜덤)` | ✅ |
| `UPLOAD_DIR` | 컨테이너 내부 업로드 경로 | `/data/uploads` | ✕ |
| `UPLOAD_DIR_HOST` | 호스트 측 bind mount 경로 | `/data/uploads` | ✕ |
| `CORS_ORIGIN` | 허용 Origin(공개·API 동일 도메인) | `https://wowinfo.example.com` | ✕ |
| `OTP_ISSUER` | TOTP provisioning issuer 라벨 | `WowInfo` | ✕ |
| `SPRING_PROFILES_ACTIVE` | 프로파일(운영/개발) | `prod` | ✕ |

### 5.3 프론트엔드 (Next.js)

| 이름 | 용도 | 예시 | 비밀 |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` / `SITE_URL` | 공개 사이트 절대 URL(메타·sitemap·OG·canonical) | `https://wowinfo.example.com` | ✕ |
| `INTERNAL_API_BASE` | 서버 컴포넌트→백엔드 내부 호출 베이스 | `http://backend:8080` | ✕ |
| `REVALIDATE_SECRET` | on-demand revalidate webhook 인증 토큰(9.2) | `(랜덤)` | ✅ |
| `JWT_PUBLIC_KEY` | Edge 미들웨어 JWT 서명검증 공개키(security S-3) | `(PEM)` | ✕ |

> `NEXT_PUBLIC_*`만 브라우저 번들에 노출됨 — **비밀은 절대 `NEXT_PUBLIC_` 접두 금지**. `INTERNAL_API_BASE`·`REVALIDATE_SECRET`은 서버 전용. 프리뷰 토큰은 **백엔드가 발급·검증**(X-16)하므로 프론트엔 시크릿 불필요 — `/preview/[token]` 라우트는 토큰을 `GET /api/posts/preview/{token}`에 전달만 한다(기존 프론트 `PREVIEW_SECRET`은 §5.2 백엔드로 이동).

### 5.4 Cloudflare (purge용, 9.2)

| 이름 | 용도 | 예시 | 비밀 |
|---|---|---|---|
| `CF_API_TOKEN` | 캐시 purge API 토큰(Zone.Cache Purge 권한 최소화) | `(토큰)` | ✅ |
| `CF_ZONE_ID` | 대상 zone 식별자 | `(zone id)` | △ |
| `CF_PURGE_ENABLED` | purge 단계 on/off(개발 비활성) | `true` | ✕ |

### 5.5 모니터링/외부

| 이름 | 용도 | 예시 | 비밀 |
|---|---|---|---|
| `SENTRY_DSN` | 에러 트래킹 DSN(프론트·백엔드) | `https://...@sentry.io/...` | △ |

### 5.6 비밀 보관 원칙

- `.env`는 `chmod 600`, 소유자 외 접근 차단. git에는 **`.env.example`만**(키 이름·더미값) 커밋.
- 비밀값(`JWT_PRIVATE_KEY`·`OTP_ENC_KEY`·`COOKIE_SECRET`·`PREVIEW_SECRET`·`POSTGRES_PASSWORD`·`REVALIDATE_SECRET`·`CF_API_TOKEN`)은 **랜덤 생성**(대칭 키는 `openssl rand -base64 32`, JWT 키쌍은 `openssl genpkey`)하고 주기적 회전. `JWT_PUBLIC_KEY`는 비밀 아님(검증용 공개키).
- 토큰 권한 최소화: `CF_API_TOKEN`은 해당 zone의 **Cache Purge 권한만** 부여.
- DB 포트·관리 포트는 `127.0.0.1` 바인딩으로 외부 비노출(4장).
- 시크릿 관리 고도화(Vault 등)는 TODO(14장) — 현재는 파일 권한 + git 제외로 충분.

---

## 6. 이미지 스토리지 (로컬 디스크)

S3 미사용 → 서버 로컬 디스크 저장 + nginx 정적 서빙(base_concept 11장·10.2, data-model 5장).

### 6.1 경로·디렉터리 구조

- 루트: `/data/uploads/`(호스트) ↔ 컨테이너 `${UPLOAD_DIR}`(`/data/uploads`) bind mount.
- 날짜 샤딩으로 디렉터리당 파일 수 억제(파일시스템 성능·관리):

```
/data/uploads/
  2026/06/
    9f/                         # 해시 앞 2자로 2차 샤딩(선택)
      9f3c1a2b-....webp         # 변환본(WebP, 본문 ~800)
      9f3c1a2b-...-thumb.webp   # 썸네일 ~400
      9f3c1a2b-...-1600.webp    # 큰 이미지 ~1600
      9f3c1a2b-....jpg          # 원본 폴백 보관
```

### 6.2 권한

- 디렉터리 소유: 업로드를 수행하는 backend 컨테이너 UID. 권한 `0755`(디렉터리)·`0644`(파일).
- **실행 권한 없음** — nginx `/uploads/*` 정적 서빙 전용, 스크립트 실행 차단(3장 nginx `return 403`).
- 업로드 디렉터리는 애플리케이션 코드·DB와 물리적으로 분리(`/data/uploads`)해 백업·이전 단순화.

### 6.3 파일명 해시 & 경로 추상화

- 파일명은 **UUID/해시로 재생성**(원본 파일명 무시 → 경로조작·덮어쓰기·캐시 충돌 방지, 10.2). 교체 시 URL이 바뀌어 캐시버스팅(9.1).
- DB(`post.cover_image` 등)에는 **상대 경로/키**(예: `2026/06/9f/9f3c....webp`)만 저장, 도메인·스토리지 종류는 저장 안 함.
- **경로 추상화 레이어**(`StorageService` 인터페이스): `save(bytes) → key`, `urlFor(key) → /uploads/...`. 현재 구현은 `LocalDiskStorage` → 추후 용량 증가 시 `ObjectStorage`(S3 호환)로 **구현만 교체**(base_concept 11장).
- 공개 URL은 `/uploads/{key}` 형태로 nginx가 서빙.

### 6.4 검증·최적화

업로드 검증(MIME·매직바이트·용량·해상도·EXIF 제거)과 변환(WebP 동기/AVIF 비동기·다중 사이즈)은 **base_concept 10.2 / security-spec.md**를 단일 출처로 따른다(여기서 중복 명세하지 않음).

---

## 7. 백업·복구 (base_concept 10.3)

자체 호스팅은 SPOF → **논리 백업(pg_dump) + 볼륨 영속화** 둘 다 운영. 현재 범위는 **DB만**, 이미지 오프사이트는 TODO(14장).

### 7.1 pg_dump cron 스크립트

`/opt/wowinfo/backup/pg_backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

# --- 설정 ---
PG_CONTAINER="wowinfo-pg"
DB_USER="wowinfo"
DB_NAME="wowinfo"
BACKUP_DIR="/data/backups/postgres"
RETENTION_DAYS=14
STAMP="$(date +%F_%H%M)"
OUT="${BACKUP_DIR}/wowinfo_${STAMP}.dump"

mkdir -p "$BACKUP_DIR"

# --- 덤프 (-Fc: custom 포맷 = 압축 + 선택 복원) ---
# 컨테이너 내장 pg_dump 사용 → 서버 버전 자동 일치(10.3)
docker exec -t "$PG_CONTAINER" \
  pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$OUT"

# --- 무결성 간단 확인 ---
if [ ! -s "$OUT" ]; then
  echo "[backup] FAILED: empty dump $OUT" >&2
  exit 1
fi

# --- 보존주기: N일 지난 덤프 삭제 ---
find "$BACKUP_DIR" -name 'wowinfo_*.dump' -mtime +"$RETENTION_DAYS" -delete

echo "[backup] OK: $OUT ($(du -h "$OUT" | cut -f1))"
```

cron 등록(예: 매일 새벽 4시 KST):

```cron
# /etc/cron.d/wowinfo-backup
0 4 * * *  root  /opt/wowinfo/backup/pg_backup.sh >> /var/log/wowinfo-backup.log 2>&1
```

> `-Fc`(custom format)는 압축 + `pg_restore` 선택 복원 지원. 리다이렉트는 호스트 실행이라 덤프가 호스트에 저장됨. 컨테이너 내장 `pg_dump`라 서버 버전 자동 일치.

### 7.2 볼륨 영속화 (별개·필수)

- PG 데이터 디렉터리는 named volume `pgdata:/var/lib/postgresql/data`로 분리(4장). **덤프=논리 백업, 볼륨=영속화** — 둘은 목적이 다르므로 **둘 다 필요**(10.3).
- 볼륨 자체 백업(콜드)은 `docker run --rm -v pgdata:/v -v /data/backups:/b alpine tar czf /b/pgdata_$(date +%F).tgz /v`(서비스 중지 후 권장) — 보조 수단.

### 7.3 복구 절차 (pg_restore)

```bash
# 1) (필요 시) 대상 DB 비우기/재생성
docker exec -t wowinfo-pg dropdb   -U wowinfo --if-exists wowinfo
docker exec -t wowinfo-pg createdb -U wowinfo wowinfo

# 2) custom 포맷 덤프 복원 (-c: 기존 객체 정리 후 복원)
cat /data/backups/postgres/wowinfo_2026-06-12_0400.dump | \
  docker exec -i wowinfo-pg pg_restore -U wowinfo -d wowinfo --clean --if-exists

# 3) 백엔드 재기동 (커넥션 리셋) — Flyway는 이미 적용된 버전 스킵
docker compose restart backend
```

> 복구 리허설(주기적 테스트 복원)·이미지 디렉터리 백업·오프사이트 보관 위치는 **TODO(14장 백업 고도화)**.

---

## 8. 모니터링·장애 대응 (base_concept 10.6)

자체 호스팅은 다운돼도 자동 통보가 없음 → 최소 감시 체계.

| 영역 | 수단 | 대상/설정 | 알림 |
|---|---|---|---|
| **업타임** | UptimeRobot(무료) | 공개 사이트 URL + 공개 API GET(예: `/api/categories`), 5분 간격 외부 핑 — **Next `/api/health`는 외부 도달 불가(I-9)이므로 감시 대상에서 제외** | 이메일(UptimeRobot 자체 발송) |
| **헬스체크(백엔드)** | Spring Actuator `/actuator/health` | DB 연결 포함 readiness | compose healthcheck + UptimeRobot |
| **헬스체크(프론트/프록시)** | Next `/api/health`, nginx 상태 경로 | 200 응답 확인 | compose healthcheck |
| **에러 트래킹** | Sentry(무료 티어) | 프론트·백엔드 예외 수집(`SENTRY_DSN`) | Sentry 인프라가 알림 발송 |
| **로그** | 구조화 로그 + Docker json-file 로테이션 | `max-size`·`max-file` 제한 | — |

### 8.1 Docker 로그 로테이션

```yaml
# compose 각 서비스에 추가 (또는 daemon.json 전역)
logging:
  driver: json-file
  options:
    max-size: "10m"
    max-file: "5"
```

### 8.2 헬스체크 엔드포인트

- 백엔드: `GET /actuator/health`(`management.endpoint.health.show-details`로 DB readiness 포함).
- 프론트: `GET /api/health` 경량 route handler(백엔드 의존 없이 프로세스 생존만).
- nginx: `location = /nginx-health { return 200 "ok"; }`(내부/모니터링 전용).

### 8.3 Graceful Degradation (읽기 가용성 유지)

- **ISR 캐시된 페이지는 백엔드/DB가 죽어도 nginx→Next가 계속 서빙** → 읽기 가용성 유지(쓰기·동적 기능만 영향, base_concept 10.6).
- 백엔드 다운 시 Next.js **에러 바운더리 + 폴백 UI**(조회수·랭킹 등 동적 섬은 실패해도 본문은 노출, 7.5).
- DB 다운 시 backend는 `/actuator/health` DOWN → UptimeRobot 이메일 → 수동 복구.

### 8.4 시간 동기화 (NTP — I-10)

- **chrony/systemd-timesyncd 활성화 필수.** TOTP 검증(±30초 윈도우, security §3.2)과 예약 발행(KST 정시, base_concept 12.5)이 서버 시계에 직접 의존 — 시계 드리프트 시 **관리자 로그인 전면 실패**가 가장 먼저 발생한다.
- compose의 `TZ: Asia/Seoul`은 표기 시간대일 뿐 **동기화가 아님**. 호스트에서 `timedatectl status`의 `System clock synchronized: yes` 확인을 운영 점검 항목에 포함(분기 복구 리허설 I-7과 함께).

---

## 9. 배포 절차 (현재: 수동)

base_concept 11장·14장 — 현재 **수동 배포**(git pull + docker compose). CI/CD·무중단은 TODO(14장).

### 9.1 단계별 체크리스트

```bash
# 0) (최초 1회) 서버 준비: docker/compose 설치, /data/uploads·/data/backups 생성, .env 배치(chmod 600)

# 1) 코드 갱신
cd /opt/wowinfo && git pull origin main

# 2) 빌드 (변경된 서비스만)
docker compose build backend frontend

# 3) DB 마이그레이션 — backend 부팅 시 Flyway 자동 실행 (data-model 9장)
#    별도 명령 불필요. V1 스키마 → V2 시드(첫 SUPER_ADMIN + 기본 카테고리 + site_setting)

# 4) 롤링 교체 (단일 서버라 짧은 순단 가능 — 무중단은 TODO)
#    backend 재시작 시 조회수 버퍼는 종료 훅이 flush(X-28, base_concept 7.4) — 별도 수동 조치 불필요
docker compose up -d postgres        # 떠 있으면 no-op
docker compose up -d backend         # healthy(=Flyway 완료·DB UP) 대기
docker compose up -d frontend

# 5) nginx 리로드 (설정 변경 시에만)
nginx -t && systemctl reload nginx

# 6) 스모크 테스트
curl -fsS https://wowinfo.example.com/api/health
curl -fsS https://wowinfo.example.com/ -o /dev/null -w '%{http_code}\n'
```

### 9.2 마이그레이션 & 시드

- **Flyway는 backend 부팅 시 JDBC로 자동 실행**(R2DBC가 마이그레이션을 못 돌리므로, data-model 9장). 적용 완료된 버전은 스킵.
- V2 시드: **첫 SUPER_ADMIN**(BCrypt 해시 비밀번호, `otp_enabled=false` → 첫 로그인 시 OTP 등록), 기본 카테고리, 기본 `site_setting`(`home_layout`·`theme_config`). 운영 전 초기 비밀번호 변경(data-model 10장).
- 개발용 더미 데이터는 운영 반영 금지(`db/migration-dev` 분리, data-model 9장).

### 9.3 롤백 고려

- **앱 롤백**: 이전 git 태그/이미지로 `git checkout` + `docker compose build && up -d`.
- **DB 롤백 주의**: Flyway는 **순방향 전용**(자동 down 없음). 파괴적 마이그레이션 전 7.1 덤프 확보 필수 → 문제 시 7.3 복구. 스키마 변경은 가급적 하위호환(컬럼 추가)으로 설계.
- 배포 직전 백업 1회 수동 실행 권장: `/opt/wowinfo/backup/pg_backup.sh`.

---

## 10. 사이트 설정 동적 주입 & 법적 페이지 & 정적 파일

코드 수정 없이 관리자 "사이트 설정"(`site_setting`, data-model 4.8)으로 추적/광고/소유확인 코드를 넣고 빼는 구조(base_concept 11장).

### 10.1 소유 확인·추적 주입 3방식

| 방식 | 대상 | 구현 | site_setting 키 |
|---|---|---|---|
| **메타태그(권장)** | Search Console/Naver 소유확인 | Next `<head>`에 `<meta name="...-site-verification">` 주입 | `site_verification` |
| **HTML 파일** | `googleXXXX.html` 등 검증 파일 | Next route handler가 설정값을 해당 경로로 응답(또는 nginx 정적, 3.1) | `site_verification` |
| **JS 스니펫** | GA4 / Microsoft Clarity / GTM | `next/script`로 주입(`afterInteractive`/`lazyOnload`) | `analytics`, `head_scripts`, `body_scripts` |

- **GA4**(`analytics.ga4`, 예 `G-XXXX`) + **Search Console**(소유확인) + (선택) **Clarity**(`analytics.clarity`) — 모두 무료, 코드 변경 없이 주입(base_concept 11장).
- 자체 조회수 카운터(7.4)는 표시용으로 유지(분석용 GA4와 목적 분리).
- 주입 스크립트는 CSP 허용 출처에 등록(security-spec와 정합) + LCP 위해 지연 로드(10.7).

### 10.2 법적 페이지

`doc/legal/`에 본문 초안 존재 → **별도 정적 페이지로 분리 제작**, 푸터에서 링크(레퍼런스 footer의 이용약관·개인정보처리방침·쿠키 설정 대응).

| 페이지 | 소스(doc/legal) | 라우트(권장) | 비고 |
|---|---|---|---|
| 개인정보처리방침 | `privacy-policy.md` | `/privacy` | AdSense 승인 사실상 전제(14장), 쿠키·광고 명시 |
| 이용약관 | `terms-of-service.md` | `/terms` | |
| 제휴 고지 | `affiliate-disclosure-full.md` | `/affiliate` | 직접 판매 배너·제휴 링크 고지(12.7) |
| 소개 | `about-full.md` | `/about` | |
| 문의 | `contact-full.md` | `/contact` | |

> 작성 지침 원문: `doc/2026 개인정보 처리방침 작성지침.pdf`. 쿠키 안내는 개인정보처리방침에 포함하거나 별도 쿠키 설정 페이지로 분리.

### 10.3 정적 파일

- **favicon 세트**(Next App Router `app/`에 배치 → link 태그 자동 생성):
  - `favicon.ico`(32×32) + `icon.png`(512×512) + `apple-icon.png`(180×180). 로고 별도 이미지 미사용.
- **OG 기본 이미지**: `og_image`/`cover_image` 미지정 시 폴백, **1200×630**(PNG/JPG, ~1MB 이하).
- **`ads.txt`**: `/ads.txt` ← `site_setting.ads_txt`(route handler) 또는 nginx 정적(3.1). AdSense 수익 정상화에 중요(14장).
- **`robots.txt` / `sitemap.xml` / RSS**: Next가 생성(seo-rendering 8장), `Disallow: /admin` 포함. nginx는 `/`로 위임.

---

## 11. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 |
|---|---|---|---|
| I-1 | 오리진 보호 방식 | (a) Cloudflare Tunnel(cloudflared) / (b) 방화벽 CF IP 화이트리스트 + Origin 인증서 | ✅ **확정 (a)** — Cloudflare Tunnel(cloudflared), 포트포워딩 불필요·IP 완전 은닉 |
| I-2 | nginx 실행 위치 | (a) 호스트 직접 / (b) 컨테이너 | **(a)** 인증서·포트·리로드 단순 |
| I-3 | backend/frontend 실행 | (a) 컨테이너(compose) / (b) systemd 호스트 직접 | ✅ **확정 (a)** — docker compose 컨테이너(일관성·재현성) |
| I-4 | `/ads.txt`·소유확인 서빙 | (a) Next route handler(site_setting) / (b) nginx 정적 | **(a)** 관리자 UI로 무코드 변경 |
| I-5 | 이미지 오프사이트 백업 | 외장 디스크 / 클라우드(rclone 등) / 미정 | ✅ **확정: TODO 유지** — 현 범위는 DB `pg_dump`만, 이미지 오프사이트 백업은 14장 TODO(추후 rclone 등) |
| I-6 | 시크릿 관리 고도화 | (a) .env 파일권한 / (b) Vault·SOPS | (a) 현 범위, (b) 추후 |
| I-7 | 복구 리허설 주기 | 분기/반기/미정 | 권장: 분기 1회 테스트 복원 |
| I-8 | HSTS/보안 헤더 주입 위치 | Cloudflare vs nginx(중복 방지) | 단일 출처(nginx 권장), CSP는 security-spec 기준 |
| I-9 | Next 자체 `/api/*` 라우트 노출 | (a) 내부망 전용 / (b) nginx 예외 경로 개방 | ✅ **확정 (a)** — 웹훅·헬스는 내부 전용(3장 주석), 외부 감시는 공개 URL(8장) |
| I-10 | 서버 시간 동기화 | NTP(chrony) 필수 여부 | ✅ **확정 필수** — TOTP·예약 발행 의존(8.4) |

> ✅ **2026-06-12 일괄 확정**: I-1(Cloudflare Tunnel)·I-3(docker compose)·I-5(이미지 백업 TODO 유지) 결정, I-2·I-4·I-6·I-7·I-8은 권장안 확정. **I-9(내부 전용 라우트)·I-10(NTP)은 검수 D항(2026-06-12)에서 추가 확정.** 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.

---

## 부록 A. 추가 제안 (base_concept 원안 보강)

base_concept 11장 원안에 없거나 암시만 된 항목을 운영 관점에서 보강 제안(확정 전):

- **Cloudflare Tunnel(cloudflared)** 도입 — 가정 회선에서 인바운드 포트 개방 없이 오리진 은닉(I-1). 원안의 "오리진 IP 은닉"을 가장 확실히 충족.
- **모든 노출 포트 `127.0.0.1` 바인딩** — nginx만 유일 입구. 원안의 토폴로지를 보안 측면에서 명문화.
- **날짜+해시 2단 샤딩** 디렉터리 구조(6.1) — 단일 디렉터리 파일 폭증 방지(원안은 경로만 언급).
- **배포 직전 자동 백업 훅** + **백업 무결성 체크(빈 파일 가드)**(7.1) — 원안 cron 예시 보강.
- **`StorageService` 추상화 인터페이스** 명시(6.3) — 원안의 "경로 추상화"를 코드 계약 수준으로.
- **로그 로테이션 옵션·헬스 경로 3종** 구체화(8장) — 원안 10.6의 "로테이션·헬스체크"를 설정값으로.

## 부록 B. TODO(14장 연계)

| 항목 | 현재 | 추후 |
|---|---|---|
| 배포 자동화 | 수동(git pull + compose) | CI/CD·무중단·롤백 자동화 |
| 백업 | DB pg_dump만 | 이미지 디렉터리 백업 + 오프사이트 + 보존주기·복구 리허설 |
| 이미지 스토리지 | 로컬 디스크 | 용량 증가 시 오브젝트 스토리지(경로 추상화로 대비) |
| 시크릿 | .env 파일권한 | Vault/SOPS 등 |
| 광고(ads.txt 외) | 직접 배너만 | AdSense/Taboola 연동(site_setting 주입) |
