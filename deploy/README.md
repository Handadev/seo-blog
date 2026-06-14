# WowInfo 배포 가이드 (M8)

자체 서버(가정/NAT) + Cloudflare Tunnel + 도메인 `wow-infos.com` 기준. (infra §2·§3·§9, I-1 확정)

> 진입 경로: **사용자 → Cloudflare(DNS·TLS·CDN·WAF) → cloudflared(터널) → nginx(127.0.0.1:80) → Next/WebFlux/정적**
> 인바운드 포트 개방·포트포워딩 **불필요**(터널이 아웃바운드 연결). 오리진 IP 완전 은닉.

산출물(이 리포):
- `backend/Dockerfile`·`frontend/Dockerfile` — 멀티스테이지 빌드
- `docker-compose.yml` — postgres·backend·frontend (healthcheck·127.0.0.1 바인딩·로그 로테이션)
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

# 디렉토리 생성 (업로드·백업·앱)
sudo mkdir -p /opt/wowinfo /opt/wowinfo/backup /data/uploads /data/backups/postgres
sudo chown -R $USER:$USER /opt/wowinfo
```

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

```bash
cd /opt/wowinfo
docker compose build backend frontend
docker compose up -d postgres        # healthy 대기
docker compose up -d backend         # Flyway 마이그레이션(V1 스키마 + V2 시드) 자동 실행
docker compose up -d frontend
docker compose ps                    # 3서비스 healthy 확인

# 스모크
curl -fsS http://127.0.0.1:8080/actuator/health     # {"status":"UP"}
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS https://wow-infos.com/ -o /dev/null -w '%{http_code}\n'   # 200 (터널·CF 경유)
```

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

## 부록: 일상 운영

```bash
# 코드 업데이트 후 재배포
cd /opt/wowinfo && git pull origin main
docker compose build backend frontend
docker compose up -d backend frontend      # backend 재시작 시 조회수 버퍼 자동 flush(X-28)

# 로그
docker compose logs -f backend
docker compose logs -f frontend

# 백업 수동
/opt/wowinfo/backup/pg_backup.sh

# 복구 (infra §7.3)
docker exec -t wowinfo-pg dropdb -U wowinfo --if-exists wowinfo
docker exec -t wowinfo-pg createdb -U wowinfo wowinfo
cat /data/backups/postgres/wowinfo_<STAMP>.dump | docker exec -i wowinfo-pg pg_restore -U wowinfo -d wowinfo --clean --if-exists
docker compose restart backend
```
