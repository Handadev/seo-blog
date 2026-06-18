# WowInfo 배포 가이드 (M8)

자체 서버(가정/NAT) + Cloudflare Tunnel + 도메인 `wow-infos.com` 기준. (infra §2·§3·§9, I-1 확정)

> 진입 경로: **사용자 → Cloudflare(DNS·TLS·CDN·WAF) → cloudflared(터널) → nginx(127.0.0.1:80) → Next/WebFlux/정적**
> 인바운드 포트 개방·포트포워딩 **불필요**(터널이 아웃바운드 연결). 오리진 IP 완전 은닉.

산출물(이 리포):
- `backend/Dockerfile`·`frontend/Dockerfile` — 멀티스테이지 빌드
- `docker-compose.yml` — backend·frontend (healthcheck·127.0.0.1 바인딩·백엔드 로그 파일 영속·컨테이너 로그 로테이션)
- `deploy/nginx/wow-infos.conf` — 경로 라우팅·보안 헤더·CSP(report-only)·uploads 정적
- `deploy/cloudflared/config.yml` — 터널 ingress 템플릿
- `deploy/backup/pg_backup.sh`·`wowinfo-backup.cron` — DB 백업
- `.env.example` — 환경 변수 형식

---

## 한눈에 보기 — 누가 무엇을

| 단계 | 작업 주체 | 위치 |
|---|---|---|
| 1. Cloudflare 설정 | **직접** | Cloudflare 대시보드 + 서버(cloudflared) |
| 2. 서버 기본 준비 | **직접** | 서버 OS |
| 3. 시크릿·.env | **직접** (생성 명령은 아래) | 서버 |
| 4. nginx·cloudflared 설치 | **직접** (설정 파일은 리포) | 서버 |
| 5. 배포 실행 | **직접** | 서버 |
| 6. 런칭 후 등록·점검 | **직접** | Cloudflare·Google·UptimeRobot·관리자 UI |

---

## 1. Cloudflare 설정 (대시보드)

> 목표: 도메인을 Cloudflare로 관리하고, 터널로 오리진을 숨기고, 캐시·purge를 구성한다.

1. **도메인 등록 / 네임서버 전환**
   - Cloudflare에 `wow-infos.com` 사이트 추가 → 안내된 **2개 네임서버를 도메인 등록업체(가비아 등)에 설정**.
   - 전파 후 Cloudflare 대시보드에서 "Active" 확인.

2. **SSL/TLS 모드**
   - SSL/TLS → Overview → **Full (또는 Full Strict)**. (터널은 Cloudflare↔오리진을 자체 암호화하므로 Full로 충분)
   - Edge Certificates → **Always Use HTTPS: On**, **HSTS**는 nginx에서 1곳만 보내므로 Cloudflare HSTS는 꺼둠(중복 방지, I-8).

3. **DNS** — 터널 생성 시 자동으로 CNAME이 추가됩니다(2-5단계 `cloudflared tunnel route dns`). 수동으로 A 레코드를 만들지 마세요(오리진 IP 노출 방지).

4. **캐시 규칙** (Rules → Cache Rules)
   - `/api/*` 와 `/admin/*` 경로는 **Bypass cache**(동적·인증). 나머지는 기본 캐시.
   - (선택) Browser Cache TTL은 Respect Existing Headers.

5. **Cache Purge용 API 토큰** (My Profile → API Tokens → Create Token)
   - 권한 최소화: **Zone → Cache Purge → Purge**, 대상 zone = `wow-infos.com`.
   - 발급된 토큰 → 서버 `.env`의 `CF_API_TOKEN`. zone ID(Overview 우측 하단) → `CF_ZONE_ID`. `CF_PURGE_ENABLED=true`.

6. **`/admin` 보호 (권장)**
   - Security → WAF → Rate limiting: `/api/admin/auth/*`에 분당 N회 제한.
   - (여유 시) Zero Trust → Access로 `/admin/*`에 이메일 OTP 게이트.

---

## 2. 서버 기본 준비 (OS — Ubuntu)

```bash
# Docker + compose 플러그인 (Docker 공식 설치 스크립트)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER       # 재로그인 후 sudo 없이 docker 사용
docker compose version              # Compose v2 확인

# NTP 동기화 — 필수 (I-10). TOTP(±30s)·예약 발행이 서버 시계에 의존.
sudo timedatectl set-timezone Asia/Seoul
sudo apt-get update && sudo apt-get install -y chrony
timedatectl status                  # → "System clock synchronized: yes" 확인

# 디렉토리 생성 (업로드·로그·백업·앱)
sudo mkdir -p /opt/wowinfo /opt/wowinfo/backup /data/uploads /data/logs/backend /data/backups/postgres
sudo chown -R $USER:$USER /opt/wowinfo /data/logs
#   /data/logs/backend = 백엔드 logback 롤링 파일(일 gz·30일) 영속 경로(.env 의 LOG_DIR_HOST).
#   미설정 시 compose 기본값 ./logs/backend(리포 하위)로 떨어지므로 이 생성은 운영 권장 사항.
```

---

## 2-1. (선택) 외장 스토리지에 데이터 배치

서버에 외장 디스크(SSD/HDD)를 항시 연결해 쓰는 경우, 용량이 커지는 데이터를 외장으로 옮긴다.
모든 데이터의 **호스트 저장 경로는 `.env`(또는 cron) 한 곳에서 지정**되므로 값만 외장 마운트
경로로 바꾸면 된다. **컨테이너 내부 경로(`UPLOAD_DIR`·`LOG_DIR`)는 건드리지 않는다** — 바꾸는 건
항상 호스트 쪽(`*_HOST`)뿐이다.

| 데이터 | 지정 변수 | 위치 | 기본값 |
|---|---|---|---|
| DB 데이터 본체 | `PGDATA_HOST` | `.env` | `/var/lib/wowinfo/pgdata`(부팅 디스크) |
| 업로드 이미지 | `UPLOAD_DIR_HOST` | `.env` | `/data/uploads` |
| 백엔드 로그 | `LOG_DIR_HOST` | `.env` | `./logs/backend` |
| DB 백업 덤프 | `BACKUP_DIR` | cron(§5 백업) | `/data/backups/postgres` |
| 앱 코드 | (clone 위치) | `git clone` 경로 | `/opt/wowinfo` |

### 절차 (외장 마운트 지점이 `/mnt/ssd` 인 경우 예시)

```bash
# 1) 외장 디스크 마운트 + 부팅 시 자동 마운트(UUID 기반 — 필수)
sudo blkid /dev/sdb1                       # 외장 파티션 UUID 확인(장치명 sdb1 은 환경별로 다름)
sudo mkdir -p /mnt/ssd
#   /etc/fstab 에 한 줄 추가(UUID 는 위에서 확인한 값):
#     UUID=xxxx-xxxx  /mnt/ssd  ext4  defaults,nofail,x-systemd.device-timeout=10  0  2
sudo vi /etc/fstab
sudo systemctl daemon-reload && sudo mount -a
mountpoint -q /mnt/ssd && echo "mounted OK" || echo "FAIL — fstab 확인"

# 2) 외장에 데이터 디렉토리 생성
sudo mkdir -p /mnt/ssd/wowinfo/pgdata /mnt/ssd/wowinfo/uploads \
              /mnt/ssd/wowinfo/logs/backend /mnt/ssd/wowinfo/backups
sudo chown -R $USER:$USER /mnt/ssd/wowinfo
```

### `.env` 매핑 (§3 에서 .env 작성 시 이 값으로)

```dotenv
PGDATA_HOST=/mnt/ssd/wowinfo/pgdata
UPLOAD_DIR_HOST=/mnt/ssd/wowinfo/uploads
LOG_DIR_HOST=/mnt/ssd/wowinfo/logs/backend
# 백업은 cron(§5)에서:  BACKUP_DIR=/mnt/ssd/wowinfo/backups
```

> 🔴 **자동 마운트는 필수다.** 외장이 마운트되기 전에 도커가 기동되면, 빈 경로(`/mnt/ssd` 미마운트
> 상태)에 DB 가 새로 생성되거나 이후 마운트에 가려져 **데이터 사고**가 난다. `fstab` 에 UUID 로
> 등록하고(`nofail`), `docker.service` 가 마운트 이후 시작되도록 두는 것을 권장한다.
> `device` 경로(`PGDATA_HOST`)는 컨테이너 기동 전 반드시 존재해야 한다(위 2단계 mkdir).

> **기존 배포(이미 데이터가 쌓인 named volume)에서 옮기는 경우:** ① 앱·pg 중지 →
> ② `docker run --rm -v wowinfo-pgdata:/from -v /mnt/ssd/wowinfo/pgdata:/to alpine sh -c 'cp -a /from/. /to/'`
> 로 복사 → ③ `.env` 에 `PGDATA_HOST` 설정 → ④ `docker volume rm wowinfo-pgdata`(정의 충돌 방지) →
> ⑤ 재기동. 업로드·로그는 디렉토리째 복사하면 된다. **신규 배포면 이 단계는 불필요.**

---

## 3. 코드 배치 + 시크릿 + .env (서버)

```bash
# 1) 코드
cd /opt/wowinfo
git clone <repo-url> .          # 또는 git pull origin main

# 2) 시크릿 생성
openssl rand -base64 32                                   # OTP_ENC_KEY
openssl rand -base64 32                                   # COOKIE_SECRET
openssl rand -base64 32                                   # PREVIEW_SECRET
openssl rand -base64 32                                   # REVALIDATE_SECRET
openssl rand -base64 32                                   # POSTGRES_PASSWORD
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jwt_private.pem
openssl rsa -in jwt_private.pem -pubout -out jwt_public.pem   # JWT 키쌍

# 3) .env 작성 (chmod 600)
cp .env.example .env
#   [PROD] 표시 값 채우기:
#   SPRING_PROFILES_ACTIVE=prod, SITE_URL/NEXT_PUBLIC_SITE_URL=https://wow-infos.com,
#   CORS_ORIGIN=https://wow-infos.com, NEXT_PUBLIC_API_BASE=(공란),
#   CF_API_TOKEN/CF_ZONE_ID/CF_PURGE_ENABLED=true, 위에서 생성한 시크릿,
#   JWT_PRIVATE_KEY/JWT_PUBLIC_KEY=PEM 내용
chmod 600 .env
```

> `.env`·`*.pem`은 **절대 커밋 금지**(`.gitignore` 확인).

> ⚠️ **prod 키 fail-fast(보안 감사 H3):** prod 프로필에서 `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`/
> `OTP_ENC_KEY` 가 비어 있으면 백엔드가 임시 키로 조용히 뜨지 않고 `IllegalStateException` 으로
> **기동을 거부**한다. 컨테이너가 healthy 가 안 되고 재시작을 반복하면 가장 먼저 이 세 값을 확인할 것.
> (`OTP_ENC_KEY` 가 재시작마다 바뀌면 기존 OTP 복호화가 깨지므로 한 번 정하면 고정 보관.)

---

## 4. cloudflared(터널) + nginx 설치 (서버)

**4-1. cloudflared (Ubuntu — 공식 apt 저장소)**
```bash
# 설치 (apt 저장소 → apt upgrade 시 자동 최신 유지)
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg \
  | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
  | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt-get update && sudo apt-get install -y cloudflared
cloudflared --version

# 터널 생성·연결
cloudflared tunnel login                       # 브라우저로 Cloudflare 인증 → wow-infos.com 선택
cloudflared tunnel create wowinfo              # → ~/.cloudflared/<UUID>.json 자격증명 발급
sudo mkdir -p /etc/cloudflared
sudo cp deploy/cloudflared/config.yml /etc/cloudflared/config.yml
sudo cp ~/.cloudflared/<UUID>.json /etc/cloudflared/<UUID>.json
#   → config.yml 의 <TUNNEL_UUID> 2곳·credentials-file 경로를 실제 UUID 로 치환
cloudflared tunnel route dns wowinfo wow-infos.com       # DNS CNAME 자동 생성(직접 A레코드 금지)
cloudflared tunnel route dns wowinfo www.wow-infos.com
sudo cloudflared service install               # systemd 등록(부팅 자동 실행)
sudo systemctl status cloudflared              # active (running) 확인
```

**4-2. nginx**
```bash
sudo apt-get install -y nginx
sudo cp deploy/nginx/wow-infos.conf /etc/nginx/conf.d/wow-infos.conf
#   (필요 시 set_real_ip_from 에 Cloudflare 대역 추가는 터널 환경에선 127.0.0.1 만으로 충분)
sudo nginx -t && sudo systemctl reload nginx
```

---

## 5. 배포 실행 (서버)

> **공유 pg 모델 (M9.3):** Postgres 컨테이너는 서버에 **1개만** 띄운다(`docker-compose.db.yml`).
> 사이트마다 그 안에 database 하나씩만 갖는다. 메인 사이트는 아래처럼 두 compose 파일을
> **병합**해 pg+be+fe 를 한 프로젝트로 올린다. 추가 브랜드는 §7 참고(앱만 올리고 pg 는 공유).

```bash
cd /opt/wowinfo

# 0) 공유 DB 네트워크 생성 — 최초 1회만(.env 의 SHARED_DB_NETWORK 와 동일 이름)
docker network create wowinfo-shared

# 1) 이미지 빌드
docker compose -f docker-compose.yml -f docker-compose.db.yml build backend frontend

# 2) 공유 Postgres 먼저 기동 → healthy 대기
docker compose -f docker-compose.yml -f docker-compose.db.yml up -d postgres
docker compose -f docker-compose.yml -f docker-compose.db.yml ps   # postgres healthy 확인

# 3) backend(Flyway: V1 스키마 + V2 시드 자동 실행) → frontend
docker compose -f docker-compose.yml -f docker-compose.db.yml up -d backend
docker compose -f docker-compose.yml -f docker-compose.db.yml up -d frontend
docker compose -f docker-compose.yml -f docker-compose.db.yml ps   # 3서비스 healthy 확인

# 스모크
curl -fsS http://127.0.0.1:8080/actuator/health     # {"status":"UP"}
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS https://wow-infos.com/ -o /dev/null -w '%{http_code}\n'   # 200 (터널·CF 경유)
```

> 매번 두 `-f` 를 치기 번거로우면 `.env` 에 `COMPOSE_FILE=docker-compose.yml:docker-compose.db.yml`
> 을 넣으면 `docker compose up -d` 만으로 두 파일이 자동 병합된다(메인 사이트 한정).

**백업 cron 등록**
```bash
sudo cp deploy/backup/pg_backup.sh /opt/wowinfo/backup/pg_backup.sh
sudo chmod +x /opt/wowinfo/backup/pg_backup.sh
sudo cp deploy/backup/wowinfo-backup.cron /etc/cron.d/wowinfo-backup
/opt/wowinfo/backup/pg_backup.sh     # 1회 수동 실행 확인
```

---

## 6. 런칭 후 등록·점검 (직접)

1. **시드 SUPER_ADMIN 초기 비밀번호 변경** — `https://wow-infos.com/admin/login`(`admin` / 초기비번) → OTP 등록 → 계정 메뉴에서 비번 변경.
2. **Search Console·GA4 등록** → 발급 코드를 관리자 **사이트 설정** 화면(소유확인·애널리틱스 탭)에 입력 → 공개 사이트 자동 주입(T7.12).
3. **UptimeRobot** — 공개 URL(`https://wow-infos.com/`)·공개 API(`/api/categories`) 5분 모니터 + 이메일 알림. (Next `/api/health`는 외부 미노출이라 제외)
4. **복구 리허설 1회** — `deploy/backup` 절차로 덤프→복원→앱 정상 기동 확인(infra §7.3).
5. **purge 동작 확인** — 글 발행 시 Cloudflare 엣지 캐시 무효화(T6.12) 실연동 확인.
6. **CSP enforce 전환** — nginx의 `Content-Security-Policy-Report-Only`로 1주 관찰 → 위반 없으면 `Content-Security-Policy`로 변경(T8.6). 광고/GA 출처는 연동 후 보정(X-11).
7. **보안 체크리스트** — security-spec §10 전 항목 점검.

---

## 7. 신규 브랜드 사이트 부트스트랩 (멀티 인스턴스 — M9.3)

> 동일 서버에서 코드베이스 하나로 도메인이 다른 N개 사이트를 충돌 없이 운영하는 절차.
> **공유 pg 모델(M9.3):** Postgres 컨테이너는 메인 사이트가 띄운 **1개를 공유**하고,
> 추가 브랜드는 그 안에 **자기 database 하나**만 새로 만든다(앱 컨테이너 be·fe 만 추가).
> **이미지 공유 모델:** 코드는 메인 `/opt/wowinfo` **한 벌**이면 충분하다 — 추가 브랜드는
> 코드를 새로 clone·재빌드하지 않고, 메인의 compose + 메인이 빌드한 이미지
> (`wowinfo-backend`/`wowinfo-frontend`)를 그대로 쓰고 **`.env` 파일 하나만** 따로 둔다.
> 핵심 격리 변수: `COMPOSE_PROJECT_NAME` + `INSTANCE`(컨테이너명·네트워크·볼륨·포트),
> 그리고 사이트별 `POSTGRES_DB`(같은 pg 안에서 데이터 분리).

### 7-0. 먼저 결정: 서브도메인 vs 별도 도메인

새 블로그를 **기존 도메인의 서브도메인**(`blog.wow-infos.com`)으로 낼지, **완전히 다른 도메인**
(`brand2.com`)으로 낼지에 따라 **Cloudflare·DNS·SSL·CF 토큰** 처리가 갈린다. 앱 쪽(DB·.env
격리·compose·nginx 인스턴스)은 **두 경우 모두 동일**하다 — 아래 7-2 ~ 7-6 은 그대로 따르고,
**7-3 의 도메인/CF 변수와 7-7 의 cloudflared 만** 케이스에 맞게 고르면 된다.

| 항목 | **A. 서브도메인** `blog.wow-infos.com` | **B. 별도 도메인** `brand2.com` |
|---|---|---|
| Cloudflare zone | 기존 zone **그대로 재사용** | **새 zone 추가** + 등록업체 네임서버 전환 → "Active" 대기 |
| `CF_ZONE_ID`·`CF_API_TOKEN` | 메인과 **동일 값 재사용** 가능 | 새 zone 의 ID·토큰 **새로 발급** |
| SSL 인증서 | Universal SSL 이 1단계 서브도메인 자동 커버 | 새 zone 에서 자동 발급(전파 후) |
| `tunnel route dns` | 한 줄로 끝(같은 zone) | zone 이 Active 된 뒤 한 줄 |
| 터널·nginx·be/fe·공유 pg | 재사용 + 새 인스턴스 | 재사용 + 새 인스턴스 |
| 난이도 | **간단**(권장 — 빠른 런칭) | 네임서버 전환·전파 대기 필요 |

> ⚠️ **2단계 서브도메인 주의:** Cloudflare Universal SSL 은 `*.wow-infos.com`(1단계)까지만
> 자동 커버한다. `a.b.wow-infos.com` 같은 2단계는 Advanced Certificate(유료)가 필요하다.
> 서브도메인은 `blog.wow-infos.com` 처럼 **1단계**로 쓸 것.

### 7-1. 전제 — 메인 인스턴스(wowinfo) + 공유 pg 동작 확인

신규 브랜드를 추가하기 전, 메인 `wowinfo` 스택과 공유 Postgres·네트워크가 정상인지 확인.

```bash
cd /opt/wowinfo
docker compose -f docker-compose.yml -f docker-compose.db.yml --env-file .env ps
# 3서비스(postgres·backend·frontend) healthy 확인
docker network inspect wowinfo-shared >/dev/null && echo "shared network OK"
```

### 7-2. 새 인스턴스 환경 준비 (코드 clone 불필요)

> **이미지 공유 모델이므로 코드를 새로 clone 하지 않는다.** 메인 `/opt/wowinfo` 의 compose·이미지를
> 그대로 쓰고, 인스턴스별로 다른 건 **`.env` 파일 하나**와 업로드·로그 디렉토리뿐이다.
> (공유 pg 모델이라 새 Postgres 디렉토리/볼륨도 만들지 않는다.)

```bash
# 1) 인스턴스 .env 보관 폴더 + 업로드·로그 디렉토리만 생성 (코드 clone 없음)
sudo mkdir -p /opt/instances /data/brand2/uploads /data/brand2/logs
sudo chown -R $USER:$USER /opt/instances /data/brand2/logs

# 2) .env 작성 (메인 리포의 예시를 복사 — 파일 하나만, 코드 전체 clone 아님)
cp /opt/wowinfo/.env.example /opt/instances/.env.brand2
chmod 600 /opt/instances/.env.brand2
```

### 7-2b. 공유 pg 안에 새 database + role 생성 (핵심)

> 메인 사이트가 띄운 공유 Postgres(`wowinfo-pg`) 안에 브랜드 전용 database 를 만든다.
> 비밀번호는 새로 생성해 두고(.env.brand2 의 `POSTGRES_PASSWORD` 와 동일하게 맞춤), 이 값으로 실행.

```bash
cd /opt/wowinfo        # 스크립트는 메인 리포에 있음(코드는 메인 한 벌만 — 이미지 공유)
NEW_DB_PASS=$(openssl rand -base64 32)
echo "brand2 DB password: $NEW_DB_PASS"     # → .env.brand2 의 POSTGRES_PASSWORD 에 붙여넣기

PG_CONTAINER=wowinfo-pg ADMIN_USER=wowinfo \
  deploy/postgres/create-instance-db.sh brand2 brand2 "$NEW_DB_PASS"
# → database=brand2 / owner=brand2 생성(멱등). 스키마·시드는 brand2 backend 부팅 시 Flyway 가 채운다.
```

### 7-3. .env.brand2 핵심 변수 설정

`.env.brand2`에서 반드시 바꿔야 할 값:

```dotenv
# ── 인스턴스 격리 (충돌 방지 핵심) ──
COMPOSE_PROJECT_NAME=brand2        # 컨테이너명·네트워크·볼륨 prefix
INSTANCE=brand2                    # 컨테이너명: brand2-be / brand2-fe (pg 는 공유라 없음)

# ── 공유 DB 네트워크 (메인과 동일하게 — 같은 pg 를 공유) ──
SHARED_DB_NETWORK=wowinfo-shared

# ── 포트 (기존 wowinfo와 겹치지 않게 — pg 는 공유라 PG_PORT 불필요) ──
BE_PORT=8081
FE_PORT=3001

# ── 업로드·로그 경로 (인스턴스별 분리) ──
UPLOAD_DIR=/data/uploads
UPLOAD_DIR_HOST=/data/brand2/uploads
LOG_DIR_HOST=/data/brand2/logs     # 백엔드 롤링 로그(브랜드별 분리; 미설정 시 ./logs/backend)

# ── DB (공유 pg 안의 brand2 database) ──
DB_HOST=shared-pg                  # 공유 pg 네트워크 alias — 전 사이트 공통(그대로 둠)
POSTGRES_USER=brand2               # 7-2b 에서 만든 role
POSTGRES_PASSWORD=<7-2b 의 NEW_DB_PASS 와 동일>
POSTGRES_DB=brand2                 # 7-2b 에서 만든 database

# ── 도메인 (A. 서브도메인이면 blog.wow-infos.com, B. 별도면 brand2.com) ──
SITE_URL=https://brand2.com
NEXT_PUBLIC_SITE_URL=https://brand2.com
CORS_ORIGIN=https://brand2.com
NEXT_PUBLIC_API_BASE=              # [PROD] 공란 — same-origin nginx 경유

# ── 나머지 시크릿 (모두 새로 생성) ──
JWT_PRIVATE_KEY=<새 개인키>
JWT_PUBLIC_KEY=<새 공개키>
OTP_ENC_KEY=<openssl rand -base64 32>
COOKIE_SECRET=<openssl rand -base64 32>
PREVIEW_SECRET=<openssl rand -base64 32>
REVALIDATE_SECRET=<openssl rand -base64 32>
OTP_ISSUER=Brand2

# ── Cloudflare (7-0 의 케이스에 따라) ──
#   A. 서브도메인(blog.wow-infos.com): 메인과 같은 zone → 아래 두 값 메인 .env 와 동일하게 재사용.
#   B. 별도 도메인(brand2.com): 그 도메인을 Cloudflare zone 으로 등록 후 새 토큰·zone ID 발급.
CF_API_TOKEN=<A: 메인과 동일 / B: brand2용 토큰>
CF_ZONE_ID=<A: 메인과 동일(wow-infos.com zone) / B: brand2.com zone ID>
CF_PURGE_ENABLED=true
```

> `DB_HOST` 는 `shared-pg`(공유 pg 의 고정 네트워크 alias) 그대로 둔다. 사이트 구분은
> `POSTGRES_DB`(=brand2) 하나로 끝난다 — 같은 pg 안의 다른 database 를 가리키기 때문.
> `POSTGRES_USER/PASSWORD` 는 7-2b 에서 만든 role 과 정확히 일치해야 한다.

### 7-4. Flyway 마이그레이션·시드 전략 (V2__seed.sql 불변)

> `V2__seed.sql` 은 **checksum 보호** 파일이므로 수정 불가.
> 7-2b 에서 만든 brand2 database 는 **비어 있고**, brand2 backend 가 처음 부팅할 때
> Flyway 가 그 database 에 V1 스키마 + V2 기본 시드(SUPER_ADMIN + 카테고리 car/it/news + 기본 테마)를
> 독립적으로 깐다. 공유 pg 라도 database 가 다르므로 메인 사이트 데이터와 절대 섞이지 않는다.

브랜드별 카테고리 교체 절차:
1. 첫 부팅 후 `https://brand2.com/admin` 에 접속 (초기 비번 변경).
2. 관리자 UI → **카테고리** 탭에서 `car / it / news` 를 브랜드 주제에 맞게 편집·삭제·추가.
3. (선택) 기본 테마 토큰도 **사이트 설정 → 브랜드** 탭에서 덮어쓰기.

카테고리 시드를 완전히 빈 상태로 시작하고 싶다면 별도 V3 마이그레이션 SQL을 작성해야 합니다
(기존 V2 checksum 을 건드리지 않는 신규 파일 추가 방식). 현재 표준 절차는 위 관리자 UI 교체입니다.

### 7-5. compose 실행 (메인 코드·이미지 재사용 — clone·재빌드 없음)

> 추가 브랜드는 **메인 디렉토리 `/opt/wowinfo` 에서** 자기 `.env` 만 지정해 올린다.
> `docker-compose.yml` **하나만** 쓰고(`docker-compose.db.yml` 미포함 → pg 는 공유),
> 이미지는 메인이 빌드한 `wowinfo-backend`/`wowinfo-frontend` 를 **그대로 재사용**한다(빌드 안 함).
> backend 는 공유 네트워크로 `shared-pg`(메인 사이트의 pg)에 접속한다.

```bash
cd /opt/wowinfo        # ← 메인 코드 디렉토리에서 실행(브랜드 코드는 clone 안 함)

# (전제) 메인 이미지가 이미 빌드돼 있어야 함 — §5 에서 build 했다면 그대로 재사용.
docker image ls | grep -E 'wowinfo-(backend|frontend)'    # latest 태그 존재 확인

# 기동 — 빌드 없이 메인 이미지로(postgres 없음). COMPOSE_PROJECT_NAME=brand2 가 .env 에 있어
# 컨테이너·네트워크가 brand2-* 로 격리됨. depends_on 으로 be → fe 순서 자동.
docker compose -f docker-compose.yml --env-file /opt/instances/.env.brand2 up -d backend frontend

# 상태 확인
docker compose -f docker-compose.yml --env-file /opt/instances/.env.brand2 ps
# brand2-be / brand2-fe 모두 healthy (pg 는 wowinfo 스택에서 이미 동작 중)

# 스모크
curl -fsS http://127.0.0.1:8081/actuator/health     # {"status":"UP"}
curl -fsS http://127.0.0.1:3001/api/health
```

> backend 가 `shared-pg` 를 못 찾고 재시작을 반복하면: ① 공유 네트워크 존재 확인
> (`docker network inspect wowinfo-shared`), ② 메인 pg 가 그 네트워크에 붙어 있는지
> (`docker network inspect wowinfo-shared | grep wowinfo-pg`), ③ `.env.brand2` 의
> `SHARED_DB_NETWORK` 가 메인과 같은지 점검.
> `wowinfo-backend:latest` 이미지가 없다고 나오면 메인에서 `docker compose ... build` 를 먼저 수행.

### 7-6. nginx — 도메인별 server 블록 추가

기존 `wow-infos.conf` 를 복사해 새 `.conf` 를 만든다. **포트·업로드 경로 치환은 두 케이스 공통**,
**server_name 만 케이스별로 다르다.**

```bash
sudo cp /opt/wowinfo/deploy/nginx/wow-infos.conf /etc/nginx/conf.d/brand2.conf   # 메인 리포의 템플릿
# 공통: be/fe 포트 + 업로드 정적 경로(alias) 치환
sudo sed -i 's/127\.0\.0\.1:3000/127.0.0.1:3001/' /etc/nginx/conf.d/brand2.conf
sudo sed -i 's/127\.0\.0\.1:8080/127.0.0.1:8081/' /etc/nginx/conf.d/brand2.conf
sudo sed -i 's|alias /data/uploads/|alias /data/brand2/uploads/|' /etc/nginx/conf.d/brand2.conf
```

**A. 서브도메인** — `server_name` 줄만 교체(전역 치환 금지: `wow-infos.com` 을 일괄 바꾸면
메인 conf 의 다른 참조까지 깨진다):
```bash
sudo sed -i 's/^\(\s*server_name\).*/\1 blog.wow-infos.com;/' /etc/nginx/conf.d/brand2.conf
```

**B. 별도 도메인** — 도메인 문자열을 전역 치환:
```bash
sudo sed -i 's/wow-infos\.com/brand2.com/g' /etc/nginx/conf.d/brand2.conf
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

> 파일을 직접 편집해 `server_name`·포트·`alias` 가 의도대로 바뀌었는지 검토하는 것을 권장합니다.
> 위 sed 는 1회성 빠른 치환 가이드입니다.

### 7-7. cloudflared — 도메인 추가 (터널 재생성 불필요)

**두 케이스 모두 기존 `wowinfo` 터널을 재사용**한다. 차이는 DNS·zone 뿐.

**A. 서브도메인** (`blog.wow-infos.com`) — 같은 zone 이라 CNAME 한 줄·SSL 자동:
```bash
cloudflared tunnel route dns wowinfo blog.wow-infos.com
#   www 서브도메인은 보통 불필요(이미 blog. 자체가 서브도메인). 필요 시에만 추가.
```

**B. 별도 도메인** (`brand2.com`) — 사전에 그 도메인이 Cloudflare zone 으로 등록·**Active** 여야 함
(§1 의 네임서버 전환과 동일). Active 확인 후:
```bash
cloudflared tunnel route dns wowinfo brand2.com
cloudflared tunnel route dns wowinfo www.brand2.com
```

**공통** — `/etc/cloudflared/config.yml` 의 ingress 에 hostname 항목만 추가(서비스 재시작 필요):
```bash
sudo vi /etc/cloudflared/config.yml
```

```yaml
ingress:
  - hostname: wow-infos.com
    service: http://127.0.0.1:80
  - hostname: www.wow-infos.com
    service: http://127.0.0.1:80
  # ── 새 사이트 추가 (A 또는 B 중 해당 hostname 만) ──
  - hostname: blog.wow-infos.com        # A. 서브도메인
    service: http://127.0.0.1:80
  # - hostname: brand2.com              # B. 별도 도메인(www 포함 2줄)
  #   service: http://127.0.0.1:80
  # - hostname: www.brand2.com
  #   service: http://127.0.0.1:80
  - service: http_status:404            # catch-all(반드시 마지막)
```

```bash
sudo systemctl restart cloudflared
sudo systemctl status cloudflared    # active (running) 확인
```

> 모든 hostname 을 동일 `:80`(nginx)으로 보내고, nginx 가 `server_name` 으로 도메인을 분기한다.
> 그래서 cloudflared 는 **hostname 추가만** 하면 되고, 포트·사이트 분기는 nginx(7-6) 몫이다.

### 7-8. 관리자 첫 설정 체크리스트

```
[ ] https://brand2.com/admin/login 접속 → SUPER_ADMIN 초기 비번 변경
[ ] OTP 앱(Google Authenticator 등) 등록
[ ] 관리자 → 사이트 설정 → 브랜드: 사이트명·로고·파비콘 업로드
[ ] 관리자 → 카테고리: car/it/news 를 브랜드 주제로 교체
[ ] 관리자 → 사이트 설정 → SEO: Search Console·GA4 코드 입력
[ ] Cloudflare 대시보드: brand2.com SSL Full, Always HTTPS On
[ ] UptimeRobot: https://brand2.com/ 모니터 등록
```

---

## 부록: 일상 운영

```bash
# 코드 업데이트 후 재배포 — 이미지 공유: 메인에서 1회만 빌드 → 전 인스턴스 재시작
cd /opt/wowinfo && git pull origin main
# 1) 메인에서 이미지 갱신(빌드는 여기 한 번뿐 — 전 인스턴스가 이 이미지를 공유)
docker compose -f docker-compose.yml -f docker-compose.db.yml build backend frontend
# 2) 메인 재시작
docker compose -f docker-compose.yml -f docker-compose.db.yml up -d backend frontend  # 재시작 시 조회수 버퍼 자동 flush(X-28)
# 3) 추가 브랜드 재시작 — 빌드 없이 새 이미지로 교체(clone·pull 불필요, .env 만)
docker compose -f docker-compose.yml --env-file /opt/instances/.env.brand2 up -d backend frontend

# 로그 — 실시간(docker)
docker compose -f docker-compose.yml -f docker-compose.db.yml logs -f backend   # 메인
docker compose -f docker-compose.yml --env-file /opt/instances/.env.brand2 logs -f backend   # 브랜드

# 로그 — 백엔드 롤링 파일(과거 이력·일 gz·30일 보존). LOG_DIR_HOST 경로.
ls -la /data/logs/backend/                          # wowinfo.log + wowinfo.YYYY-MM-DD.log.gz
zcat /data/logs/backend/wowinfo.2026-06-17.log.gz | grep '\[reqId\]'   # reqId 로 한 요청 추적
#   응답 헤더 X-Request-Id(= 로그의 reqId) 로 특정 요청의 전 로그를 묶어 조회 가능.

# 백업 — 공유 pg 의 전 사이트 database 를 한 번에(DB_NAMES 공백 구분)
DB_NAMES="wowinfo brand2" /opt/wowinfo/backup/pg_backup.sh
#   (단일 사이트면 그냥 /opt/wowinfo/backup/pg_backup.sh — 기본 wowinfo 하나만 백업)

# 복구 (infra §7.3) — 특정 사이트 database 만 복원(공유 pg, 다른 사이트 영향 없음)
docker exec -t wowinfo-pg dropdb   -U wowinfo --if-exists brand2
docker exec -t wowinfo-pg createdb -U wowinfo -O brand2 brand2
cat /data/backups/postgres/brand2_<STAMP>.dump | docker exec -i wowinfo-pg pg_restore -U wowinfo -d brand2 --clean --if-exists
docker compose -f /opt/wowinfo/docker-compose.yml --env-file /opt/instances/.env.brand2 restart backend
```
