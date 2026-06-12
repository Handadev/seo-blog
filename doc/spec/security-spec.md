# 보안 명세서 — 와우인포(WowInfo)

> 상위 문서: [`../base_concept.md`](../base_concept.md) (4장 인증/JWT/OTP/권한, 10장 보안·운영)
> 대상: **Next.js(`/admin` 미들웨어 가드)** + **Spring Boot WebFlux(Spring Security Reactive + JWT)** + **Cloudflare → nginx → 앱** 토폴로지
> 이 문서는 base_concept 4·10장을 **위협 모델·인증/인가 설계·살균/업로드/헤더 정책 수준**으로 구체화한다.

| 항목 | 값 |
|---|---|
| 문서 버전 | v0.2 (검수 보완) |
| 최종 수정 | 2026-06-12 |
| 상태 | Draft — 리뷰 필요 |
| 연관 문서 | `data-model.md`(admin_user·admin_refresh_token), `api-spec.md`(6장 에러 포맷·인증 헤더), `infra.md`(nginx·Cloudflare·env), `seo-rendering.md`(CSP와 광고 스크립트) — *전 문서 Draft 완료* |

---

## 0. 개정 이력

| 버전 | 일자 | 내용 | 작성 |
|---|---|---|---|
| v0.2 | 2026-06-12 | 검수 보완 — 애니메이션 GIF 재인코딩 예외(X-25), `site_verification.metaTag` 단일 `<meta>` 검증(X-24), me/비밀번호 변경 시 refresh 폐기(X-20)는 api-spec §5.9 참조 | — |
| v0.1 | 2026-06-12 | 초안 — base_concept 4·10장 기반 위협 모델·인증(2단계/TOTP/JWT 회전)·인가(RBAC)·무차별대입 방어·HTML 살균(XSS 3중)·업로드 보안·CSRF/CSP/헤더·비밀 관리·체크리스트 | — |

---

## 1. 목적 & 범위

- **목적**: 관리자 인증·인가, 저장 HTML 살균, 업로드 검증, 무차별 대입 방어, 전송/헤더 보안의 단일 기준(SSOT 하위 구체화)을 제공한다.
- **범위(In)**: `/api/admin/**` 인증·인가, TOTP 2FA, JWT 쿠키·회전·무효화, 본문 HTML 살균(XSS), 이미지 업로드 보안, CSRF/CSP/보안 헤더, 비밀·키 관리·보안 로깅.
- **범위 외(Out)**: 공개 회원/로그인(없음 — 순수 읽기 블로그), 결제·PII 대량 처리, 백업/모니터링 절차(→ `infra.md`, base_concept 10.3·10.6).
- **핵심 전제**: 공개 GET API는 **전부 무인증**, `/api/admin/**`만 인증. 공개 사이트엔 로그인 개념이 없으므로 사용자 측 인증 공격면은 관리자 영역에 집중된다.

---

## 2. 위협 모델 요약

### 2.1 자산(Assets)

| 자산 | 설명 | 손상 시 영향 |
|---|---|---|
| 콘텐츠(post·body HTML) | 발행 글·리뷰, TipTap HTML 저장 | 변조·악성 스크립트 삽입 → 방문자 XSS, 신뢰도 훼손 |
| 관리자 계정(admin_user) | username·password_hash·otp_secret·role | 탈취 시 콘텐츠 전권·계정/설정 장악 |
| 인증 토큰(JWT·refresh) | httpOnly 쿠키 + admin_refresh_token | 탈취 시 세션 도용 |
| 사이트 설정(site_setting) | head/body 스크립트·광고 코드·소유확인 메타 | 스크립트 주입 → 사이트 전역 XSS |
| 업로드 디렉터리(/data/uploads) | 로컬 디스크 이미지, nginx 정적 서빙 | 악성 파일 업로드·경로 조작 → RCE/디페이스 위험 |
| 서버·DB | 자체 호스팅 리눅스 + Postgres(Docker) | 가용성(DDoS)·데이터 유출 |

### 2.2 위협(Threats) — STRIDE 매핑

| 위협 | STRIDE | 벡터 | 1차 방어 | 참조 |
|---|---|---|---|---|
| 저장 HTML 통한 XSS | Tampering/Elevation | TipTap 본문에 `<script>`·`onclick`·`javascript:` 저장 | 저장 시 백엔드 화이트리스트 살균 | §5 / 10.1 |
| 계정 탈취·무차별 대입 | Spoofing | `/admin` 로그인·OTP 자동 시도 | rate limit + 잠금 + OTP + Cloudflare | §2/§4 / 10.4 |
| CSRF | Tampering | 외부 사이트가 관리자 브라우저로 상태변경 요청 | SameSite=Strict + double-submit 토큰 | §7 / 4장 |
| 업로드 악성 파일 | Tampering/Elevation | 위장 확장자·디코딩 폭탄·EXIF·웹셸 | MIME+매직바이트+UUID+실행권한 제거 | §6 / 10.2 |
| 토큰 탈취 | Information Disclosure | XSS로 토큰 절취, 중간자 | httpOnly+Secure+SameSite, refresh 회전·DB 폐기 | §2 / 4장 |
| DDoS·자동화 | Denial of Service | 대량 요청으로 오리진 고갈 | Cloudflare 엣지(WAF·Rate Limit), 오리진 IP 은닉 | §4 / 11장 |
| 비밀 유출 | Information Disclosure | 응답에 password_hash/otp_secret 노출, .env 유출 | DTO 제외 + 시크릿 관리 | §8 |

### 2.3 신뢰 경계(Trust Boundaries)

```mermaid
flowchart LR
    U[방문자/공격자] -->|HTTPS| CF[Cloudflare<br/>DNS·SSL·DDoS·WAF·Rate Limit]
    CF -->|오리진 보호<br/>실제 IP 은닉| NG[nginx<br/>리버스 프록시]
    NG -->|/| NX[Next.js<br/>SSR/ISR + /admin 미들웨어]
    NG -->|/api/*| BE[Spring WebFlux<br/>Security + JWT 정밀검증]
    NG -->|/uploads/*| FS[정적 이미지<br/>실행권한 없음]
    NX -->|REST| BE
    BE --> DB[(PostgreSQL)]

    subgraph TB1[신뢰 경계 1: 인터넷 ↔ 엣지]
      CF
    end
    subgraph TB2[신뢰 경계 2: 엣지 ↔ 오리진]
      NG
    end
    subgraph TB3[신뢰 경계 3: 게이트 통과 후 내부]
      NX
      BE
      DB
      FS
    end
```

- **경계 1(인터넷↔Cloudflare)**: 모든 외부 입력은 신뢰 불가. 엣지에서 1차 필터링(WAF·Rate Limit·봇 차단).
- **경계 2(Cloudflare↔nginx)**: 오리진 직접 노출 차단(실제 IP 은닉). nginx는 경로 분기 + 헤더 정규화.
- **경계 3(앱 내부)**: Next.js 미들웨어는 **존재 확인 수준 가드**, 백엔드가 **권위 있는 인증·인가·살균**을 수행(§2.6).
- 원칙: **권위 검증은 항상 백엔드**. 엣지·미들웨어는 공격 표면 축소·UX이지 인가의 근거가 아니다.

---

## 3. 인증(Authentication)

### 3.1 2단계 로그인 시퀀스

base_concept 4·6장: 아이디/비밀번호 1차 → TOTP 2차 → Access/Refresh JWT를 **httpOnly 쿠키**로 발급.

```mermaid
sequenceDiagram
    autonumber
    participant B as 브라우저(/admin)
    participant N as Next.js
    participant A as WebFlux(Auth)
    participant DB as PostgreSQL

    B->>A: POST /api/admin/auth/login {username, password}
    A->>DB: admin_user 조회(username)
    A->>A: BCrypt.matches(password, password_hash) + is_active 확인
    alt 1차 실패 or 비활성(is_active=false)
        A-->>B: 401 {error.code: UNAUTHENTICATED}<br/>(실패 카운트++ / rate limit)
    else 1차 성공
        A-->>B: 200 + Set-Cookie: otp_pending(~5분, httpOnly)
    end

    B->>A: POST /api/admin/auth/otp {code} (+ otp_pending 쿠키)
    A->>A: TOTP 검증(otp_secret, 시간윈도우 ±1, 재사용 방지)
    alt OTP 실패
        A-->>B: 401 {error.code: OTP_INVALID}<br/>(OTP 시도 카운트++)
    else OTP 성공
        A->>DB: admin_refresh_token INSERT(token_hash)<br/>last_login_at 갱신
        A-->>B: 200 {user} + Set-Cookie: access(15~30m), refresh(7~14d, Path 스코핑) / otp_pending 삭제
    end

    Note over B,A: 이후 /api/admin/** 요청은 access 쿠키로 인증<br/>access 만료 시 POST /api/admin/auth/refresh 로 회전
```

> **OTP 미등록 계정**(시드 직후 `otp_enabled=false`): 1차 성공 후 OTP 입력 대신 `POST /api/admin/auth/otp/setup`으로 등록 플로우(§3.2)로 분기. 등록 완료 전에는 Access/Refresh를 발급하지 않는다([S-1](#9-미결-결정-open-questions) 확정 (a) — 강제 setup 분기).

### 3.2 TOTP(RFC 6238) — 등록 / 검증

base_concept 4장: RFC 6238 표준, Google Authenticator/Authy 호환. 라이브러리 `dev.samstevens.totp` 후보.

**등록(`POST /api/admin/auth/otp/setup`)**

| 단계 | 처리 | 비고 |
|---|---|---|
| 1 | base32 secret 생성(160bit 권장) | `admin_user.otp_secret`에 **임시 보관**(등록 확정 전) |
| 2 | provisioning URI 생성 → QR 인코딩 | `otpauth://totp/WowInfo:{username}?secret={B32}&issuer=WowInfo&algorithm=SHA1&digits=6&period=30` |
| 3 | **secret 문자열 대안 제공** | QR 스캔 불가 시 base32 문자열 직접 입력(4장 요구) |
| 4 | 사용자가 첫 코드 입력 → 검증 성공 시 `otp_enabled=true` 확정 | 검증 실패 시 secret 폐기·재발급 |

**검증(`POST /api/admin/auth/otp` 및 setup 확정)**

| 항목 | 정책 | 근거 |
|---|---|---|
| 시간 윈도우 | 현재 ±1 스텝(±30초)만 허용 | 시계 오차 흡수, 윈도우 최소화(10.4) |
| 코드 자릿수/주기 | 6자리 / 30초 | RFC 6238 기본 |
| **재사용 방지** | 성공한 (counter step) 또는 코드 해시를 계정별 최근값으로 기록 → 동일 스텝 재사용 거부 | 리플레이 방어 |
| 시도 제한 | 계정·IP당 OTP 시도 N회(§4) 초과 시 backoff/잠금 | 무차별 방어(10.4) |
| 알고리즘 | HMAC-SHA1(Authenticator 호환) | 호환성 우선 |

> 보안 주의: `otp_secret`은 **응답 DTO에 절대 포함 금지**, **at-rest AES-GCM 암호화 저장**([S-2](#9-미결-결정-open-questions)/X-10 확정). 암호화 키는 시크릿 관리(env `OTP_ENC_KEY`, infra §5.2). TOTP는 원본이 필요해 해시 불가.

### 3.3 JWT 설계

**클레임**

| 토큰 | 주요 클레임 | 수명 | 저장 |
|---|---|---|---|
| Access | `sub`(admin_user.id), `username`, `role`, `iat`, `exp`, `jti`, `typ:access` | 15~30분 | httpOnly 쿠키 `access_token` |
| Refresh | `sub`, `jti`(= DB `token_hash` 매핑), `iat`, `exp`, `typ:refresh` | 7~14일 | httpOnly 쿠키 `refresh_token` |
| otp_pending(1차 후) | `sub`, `stage:otp`, 짧은 `exp`(~5분) | ~5분 | httpOnly 쿠키 또는 1회용 토큰 |

- 서명: **RS256/EdDSA(비대칭) 확정**([S-3](#9-미결-결정-open-questions)/X-13 연계) — 미들웨어 Edge엔 **공개키만** 노출, 개인키는 백엔드 시크릿(§8, infra `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`). `role`은 Access 클레임에 포함하되 **인가 판단은 매 요청 백엔드에서 강제**(§4 인가).
- Access에는 민감 정보(비밀번호·otp_secret) 미포함. 권한 변경 즉시 반영이 필요하면 Access를 짧게 유지(회전으로 흡수).

**쿠키 속성**

| 쿠키 | HttpOnly | Secure | SameSite | Path | Max-Age | 비고 |
|---|---|---|---|---|---|---|
| `access_token` | ✅ | ✅ | Strict | `/api` | 15~30분 | JS 접근 차단(XSS 탈취 방지). api-spec 1.2 정합 |
| `refresh_token` | ✅ | ✅ | Strict | **`/api/admin/auth/refresh`** | 7~14일 | 재발급 요청에만 전송(스코핑) |
| `otp_pending` | ✅ | ✅ | Strict | `/api/admin/auth` | ~5분 | 1차↔2차 연결 |
| `csrf_token` | ❌(JS 읽기) | ✅ | Strict | `/` | 세션 | double-submit용(§7), httpOnly 아님 |

> SameSite=Strict는 공개·API 동일 도메인 전제(4장)라 가능 → CSRF 1차 방어. `Secure`는 운영 HTTPS 필수.

**Refresh 회전(rotation) + 서버측 무효화**

```mermaid
sequenceDiagram
    autonumber
    participant B as 브라우저
    participant A as WebFlux(Auth)
    participant DB as admin_refresh_token

    B->>A: POST /api/admin/auth/refresh (refresh_token 쿠키)
    A->>A: refresh 서명·exp 검증 → token_hash 계산(SHA-256)
    A->>DB: SELECT WHERE token_hash=? AND revoked_at IS NULL
    alt 이미 revoked(재사용 탐지)
        A->>DB: 해당 계정 전체 refresh revoke(탈취 의심 차단)
        A-->>B: 409 {error.code: CONFLICT} + 쿠키 삭제
    else 미존재 or 만료
        A-->>B: 401 {error.code: UNAUTHENTICATED} + 쿠키 삭제
    else 유효
        A->>DB: 기존 행 revoked_at=now(), replaced_by=신규
        A->>DB: 신규 refresh INSERT(token_hash)
        A-->>B: 200 + Set-Cookie: 새 access + 새 refresh
    end
```

- DB 저장은 **해시만**(`admin_refresh_token.token_hash`, 원문 저장 금지 — data-model 4.7).
- **재사용 탐지**: 이미 revoke된 refresh가 다시 오면 탈취 정황 → 계정의 모든 refresh 폐기 + 재로그인 강제.
- **로그아웃(`POST /api/admin/auth/logout`)**: 현재 refresh 행 `revoked_at` 기록(서버 폐기) + 응답에서 `access`/`refresh` 쿠키 삭제(Max-Age=0). Access는 짧은 수명으로 자연 만료.
- 만료·폐기 토큰은 스케줄러로 주기 정리(data-model 4.7).

### 3.4 Next.js `/admin` 미들웨어 vs 백엔드 역할 분담

| 계층 | 검증 수준 | 실패 시 | 권위 |
|---|---|---|---|
| Next.js `middleware`(`/admin/*`) | 쿠키 **존재 확인** 또는 `jose`로 **서명·exp만** 검증 | `/admin/login`으로 리다이렉트 | ❌ 보조(UX·빠른 차단) |
| WebFlux `/api/admin/**` | 서명·exp·`typ` + **role 인가** + 계정 활성·토큰 유효 정밀 검증 | `401`/`403` JSON 에러 | ✅ 권위 |

- 미들웨어는 토큰 **유효성의 최종 근거가 아니다** — 클라이언트가 우회 가능하므로 모든 데이터·변경은 백엔드가 재검증.
- 미들웨어에서 비밀 서명키를 다룰 경우 Edge 런타임 노출에 유의(서명 검증용 공개키/대칭키 분리 검토, 미결 [S-3](#9-미결-결정-open-questions)).

---

## 4. 인가(Authorization) — RBAC

base_concept 4·6장: `SUPER_ADMIN` / `EDITOR` 2-role. **글 CRUD=EDITOR 이상**, **계정·카테고리·태그·설정·홈빌더·테마=SUPER_ADMIN 전용**.

### 4.1 권한 매트릭스

| 기능 | 엔드포인트(예) | EDITOR | SUPER_ADMIN |
|---|---|---|---|
| 글 작성/수정/삭제 | `POST/PUT/DELETE /api/admin/posts` | ✅ | ✅ |
| 이미지 업로드 | `POST /api/admin/upload` | ✅ | ✅ |
| 본인 프로필·비밀번호·OTP | `/api/admin/auth/*`, `/me` | ✅(본인) | ✅(본인) |
| 관리자 계정·권한 관리 | `/api/admin/users` | ❌ | ✅ |
| 카테고리 관리 | `/api/admin/categories` | ❌ | ✅ |
| 태그 관리(병합 포함) | `/api/admin/tags` | ❌ | ✅ |
| 사이트 설정(스크립트·메타) | `/api/admin/settings` | ❌ | ✅ |
| 홈 빌더 | `/api/admin/home-layout` | ❌ | ✅ |
| 테마 스튜디오 | `/api/admin/theme` | ❌ | ✅ |

> 글 소유권: EDITOR↑는 **전체 글 편집·발행 허용**([S-4](#9-미결-결정-open-questions)/X-13 확정 (b) — 소규모 협업). 추적은 향후 `audit_log`.

### 4.2 이중 강제(백엔드 + 프론트)

- **백엔드(권위)**: Spring Security Reactive `authorizeExchange` 경로 매칭 + 메서드 보안(`@PreAuthorize("hasRole('SUPER_ADMIN')")` 또는 라우터 단위). 권한 부족 → `403 {error.code: FORBIDDEN}`.
- **프론트(UI)**: role에 따라 메뉴/버튼 **숨김**(EDITOR에게 계정·설정·홈빌더·테마 메뉴 미노출). 단, **숨김은 편의일 뿐 인가가 아님** — 백엔드 강제가 항상 최종.
- 공개 GET(`/api/posts` 등)은 인증 불필요(4장) — 인가 매트릭스 대상 아님.

---

## 5. 무차별 대입·자동화 방어 (10.4)

`/admin`은 공개 노출 → OTP만으로 부족. **앱 레벨(필수) + Cloudflare 엣지(권장)** 2중 방어.

### 5.1 앱 레벨 (필수)

| 항목 | 정책 | 대상 |
|---|---|---|
| 로그인 rate limit | IP·계정당 분당 N회(예: 5~10) 초과 시 거부 | `POST /api/admin/auth/login` |
| OTP rate limit | 계정·IP당 OTP 시도 분당 N회 + 누적 제한 | `POST /api/admin/auth/otp` |
| 연속 실패 backoff | 실패 누적 시 점증 지연(예: 1s→2s→4s…) | login·otp |
| 계정 임시 잠금 | 임계 초과 시 N분 잠금(예: 10회/15분) | 계정 단위(DoS-by-lockout 주의 → IP 병행) |
| OTP 유효시간 | TOTP 30초 + 윈도우 ±1 최소화 + 재사용 거부 | §3.2 |
| 실패 로깅 | username·IP·시각·사유 구조화 로그(비밀번호 평문 금지) | 이상징후 감지(§8) |

- 카운터 저장([S-7](#9-미결-결정-open-questions)/X-9 확정 하이브리드): **계정 잠금 = `admin_user.failed_attempts`/`locked_until`/`last_failed_at`(영속, data-model 4.2)** + **IP 단위 throttle·backoff = 앱 메모리**(고빈도·영속 불필요). Redis 미사용(9장), 단일 인스턴스 전제. 다중 인스턴스·감사 이력 필요 시 `login_attempt` 테이블(data-model 부록 A)로 확장.
- 잠금만으로 인한 **DoS-by-lockout** 방지: 계정 잠금 + IP 기반 제한을 병행하고, 잠금 시 일반화된 메시지 반환(계정 존재 여부 비노출).
- 응답 일반화: 1차 실패는 username/password 구분 없이 동일 메시지(`UNAUTHENTICATED`)로 사용자 열거 방지.

### 5.2 Cloudflare 엣지 레벨 (권장)

| 수단 | 적용 |
|---|---|
| Rate Limiting Rules | `/api/admin/auth/login`·`/otp`에 분당 N회 제한(오리진 도달 전 차단) |
| WAF 커스텀 룰 | 악성 평판 IP·비정상 UA의 `/admin` 차단/챌린지 |
| 지오 차단 / IP 허용목록 | `/admin`을 한국만 또는 집 IP만 허용 |
| **⭐ Cloudflare Access (Zero Trust)** | `/admin`을 인증 게이트 뒤에 숨김 → 로그인 화면 자체가 인터넷 비노출. 무료 티어(≤50명)로 충분, 자체 OTP와 합쳐 사실상 다중 인증 |

> 권장 조합: **앱 레벨(rate limit+잠금) 필수 + Cloudflare `/admin` Rate Limiting 기본 + 여유 시 Cloudflare Access 게이트화**(10.4).

---

## 6. 본문 HTML 살균 (10.1) — XSS 3중 방어

TipTap이 **HTML을 저장하고 그대로 렌더**(7.1·5장)하므로 살균 없이는 저장된 `<script>`·악성 속성이 실행. 관리자 전용이라도 계정 탈취·실수 대비 **defense in depth**.

```mermaid
flowchart LR
    E[TipTap 에디터<br/>HTML 생성] --> S1
    subgraph S1[1차: 저장 시 백엔드 화이트리스트 ⭐ 권위 게이트]
      direction TB
      W[Jsoup Safelist / OWASP Java HTML Sanitizer<br/>허용 태그·속성만 통과]
    end
    S1 --> DB[(post.body 저장)]
    DB --> S2[2차: 렌더 시 프론트 보조 정제<br/>isomorphic-dompurify]
    S2 --> S3[3차: CSP 헤더<br/>인라인 스크립트 실행 차단]
    S3 --> V[방문자 브라우저]
```

> 원칙: **입력(저장)에서 막는 게 핵심**, 렌더·CSP는 보조. 화이트리스트(허용 목록)만 통과 — 블랙리스트 금지.

### 6.1 (1차) 저장 시 백엔드 화이트리스트

글 저장/수정 API에서 본문 HTML을 **허용 태그·속성**으로 살균 후 DB 저장. 라이브러리: **Jsoup `Safelist`** 또는 **OWASP Java HTML Sanitizer**.

**허용 태그·속성(기준안)**

| 분류 | 허용 태그 | 허용 속성 | 비고 |
|---|---|---|---|
| 텍스트 | `p, h2, h3, h4, blockquote, ul, ol, li, strong, em, s, code, pre, br, hr` | — | 본문 기본 |
| 링크 | `a` | `href, title, target, rel` | `href`는 `http/https/mailto`만, `target=_blank` 시 `rel=noopener noreferrer` 강제 |
| 이미지 | `img` | `src, alt, width, height, loading` | `src`는 자사 `/uploads/` + 허용 도메인만 |
| 표 | `table, thead, tbody, tr, th, td` | `colspan, rowspan` | |
| 커스텀 노드(TipTap) | CTA 버튼·콜아웃·임베드 래퍼(예: `a.btn`, `div.callout`, `figure.embed`) | `class`(화이트리스트된 값만), 데이터속성 제한 | §6.4 |
| 임베드 | `iframe` | `src, width, height, allow, allowfullscreen, frameborder` | **src 도메인 화이트리스트**(youtube.com/youtube-nocookie.com 등)만 |

**무조건 제거/차단**

| 대상 | 조치 |
|---|---|
| `<script>`, `<style>`, `<object>`, `<embed>`, `<form>`, `<base>` | 제거 |
| 인라인 이벤트 핸들러(`onclick`, `onerror`, `onload`, `on*`) | 속성 제거 |
| `javascript:`, `data:`(이미지 외), `vbscript:` URL | 제거/차단 |
| `style` 인라인(임의 CSS) | 기본 제거(필요 시 `class`만 허용) |
| 화이트리스트 외 도메인 `iframe src` | 차단 |

```text
허용 iframe 도메인(예): www.youtube.com, www.youtube-nocookie.com, player.vimeo.com
→ 그 외 src는 살균 단계에서 노드 제거
```

> `site_setting`의 `head_scripts`/`body_scripts`/`adsense_code`는 **본문 살균 대상과 별개**의 신뢰 채널이지만, SUPER_ADMIN만 편집 가능(§4)하며 사이트 전역 XSS 위험이 크므로 입력 시 출처·형식 검토 + 변경 감사 로깅 권장(미결 [S-5](#9-미결-결정-open-questions)). 소유확인 메타(`site_verification[].metaTag`, X-24)는 **단일 `<meta>` 태그만 허용**하는 파싱 검증 — `<script>` 등 일체 거부.

### 6.2 (2차) 렌더 시 프론트 보조 정제

- 1차로 살균된 신뢰 HTML을 렌더하되, 불확실하면 `isomorphic-dompurify`로 한 번 더 정제 후 주입.
- React `dangerouslySetInnerHTML` 사용 지점을 **단일 컴포넌트로 격리**하고, 그 입력은 항상 살균 후 값으로 제한.

### 6.3 (3차) CSP 헤더

- `Content-Security-Policy`로 인라인 스크립트 실행 차단, AdSense/GA 등 필요한 출처만 예외(§7.2).
- 살균을 통과한 잔존 위험에 대한 최종 그물.

### 6.4 커스텀 버튼·노드 처리 (권장)

- **링크형 버튼**(`<a href>` + CSS class): CSP·살균 영향 없이 정상 작동 → **기본 채택**.
- **JS 동작 버튼**: 인라인 `onclick`(차단·제거 대상) 대신 **HTML→React 파서로 커스텀 태그를 React 컴포넌트에 매핑**(`onClick`이 CSP-safe). 살균 화이트리스트는 그 컴포넌트가 출력하는 마크업 형태만 허용.
- 콜아웃·임베드 래퍼는 **고정 class 집합**만 허용해 임의 마크업 유입 차단.

---

## 7. 이미지 업로드 보안 (10.2)

매거진 특성상 이미지가 핵심. `POST /api/admin/upload`(EDITOR↑) → 로컬 디스크 저장 → nginx `/uploads/*` 서빙. 검증 체크리스트:

| 검사 | 정책 | 목적 |
|---|---|---|
| MIME + **매직바이트** | 확장자 불신, 실제 바이트 시그니처 확인 | 위장 파일 차단 |
| 허용 포맷 | `image/jpeg, image/png, image/webp, image/gif`만 | 실행 가능·위험 포맷 차단 |
| 용량 상한 | 예: 10MB 초과 거부 | 자원 고갈 방지 |
| **해상도 상한** | 초대형 차단(예: 장축 픽셀 한계) | 디코딩 폭탄(decompression bomb) 방지 |
| 파일명 재생성 | **UUID/해시**로 교체, 원본 파일명 무시 | 경로 조작·덮어쓰기·캐시버스팅 |
| EXIF 제거 | GPS 등 메타데이터 제거 | 개인정보 유출 방지 |
| 재인코딩 | `sharp`(libvips) 등으로 WebP 변환 시 재인코딩. **예외: 애니메이션 GIF는 재인코딩 생략·원본 보존(X-25)** — 매직바이트·용량·해상도 검증은 동일 적용 | 악성 페이로드 무력화(부수효과) |
| 저장 위치 권한 | 업로드 디렉터리 **실행 권한 없음**, nginx 정적 서빙만 | 웹셸 실행 차단 |
| 경로 고정 | `/data/uploads/` 하위 고정, `..` 트래버설 차단 | 경로 조작 방지 |
| 인증·인가 | EDITOR 이상만, 무인증 업로드 금지 | 익명 업로드 악용 차단 |

**처리 순서(권장)**

```text
멀티파트 수신 → 인증/인가 확인 → 용량 검사 → 매직바이트·MIME 검사
→ 해상도 검사 → sharp 디코드·재인코딩(WebP, EXIF 제거) → UUID 파일명 부여
→ /data/uploads/ 저장(실행권한 없음) → DB 경로 기록 → 응답(상대경로)
```

- nginx: `/uploads/*` 로케이션은 정적 서빙 전용 + 스크립트 핸들러 비활성. `add_header X-Content-Type-Options nosniff`로 MIME 스니핑 차단(§8 헤더와 연계).
- 업로드 응답엔 **서버 절대경로 비노출**(상대 URL만). 원본 보관(JPG/PNG 폴백)은 동일 디렉터리 정책 적용.

---

## 8. CSRF · CSP · 보안 헤더

### 8.1 CSRF

- **1차: SameSite=Strict 쿠키**(§3.3) — 크로스사이트 요청에 인증 쿠키 미전송으로 대부분 차단.
- **2차: double-submit CSRF 토큰**(상태변경 `POST/PUT/DELETE`):
  - 로그인 성공 시 `csrf_token`을 **non-httpOnly 쿠키**로 발급 → 프론트가 읽어 `X-CSRF-Token` 헤더로 동봉.
  - 백엔드는 쿠키값 == 헤더값 일치 검증. 불일치 → `403 {error.code: CSRF_FAILED}`.
  - `GET` 등 안전 메서드는 검증 제외. refresh 엔드포인트는 Path 스코핑 + SameSite로 보호(토큰 검증 병행 가능).

```mermaid
sequenceDiagram
    participant B as 브라우저
    participant A as WebFlux
    B->>B: 쿠키 csrf_token 읽기(JS)
    B->>A: PUT /api/admin/posts/1<br/>Cookie: csrf_token=X / Header: X-CSRF-Token=X
    A->>A: 쿠키값 == 헤더값 ?
    alt 일치
        A-->>B: 200
    else 불일치/누락
        A-->>B: 403 {error.code: CSRF_FAILED}
    end
```

### 8.2 CSP (예시)

광고/애널리틱스 출처만 예외 허용. 인라인 스크립트는 nonce/hash 외 차단.

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-{RANDOM}'
    https://pagead2.googlesyndication.com
    https://www.googletagmanager.com
    https://www.google-analytics.com;
  style-src 'self' 'unsafe-inline';            # style.css·CSS-in-JS 한정, 점진 강화
  img-src 'self' data: https:;                 # /uploads + 광고/외부 이미지
  frame-src https://www.youtube.com https://www.youtube-nocookie.com
    https://googleads.g.doubleclick.net;
  connect-src 'self' https://www.google-analytics.com;
  font-src 'self' data:;
  object-src 'none';
  base-uri 'self';
  frame-ancestors 'none';
  form-action 'self';
  upgrade-insecure-requests;
```

- `/admin` 영역은 광고/외부 스크립트가 불필요하므로 **더 엄격한 CSP**(자사 출처만)를 별도 적용 권장.
- CSP 적용 방식은 [S-6](#9-미결-결정-open-questions)/X-11 **접근 확정**: report-only로 시작 → 위반 관찰 → 출처 허용목록 작성 → enforce 전환. AdSense/GA/Taboola의 정확한 출처 '값'은 연동 시 채움(`seo-rendering.md` 정합).

### 8.3 기타 보안 헤더

| 헤더 | 값(권장) | 목적 |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` | HTTPS 강제(HSTS) |
| `X-Content-Type-Options` | `nosniff` | MIME 스니핑 차단(업로드와 연계) |
| `X-Frame-Options` | `DENY` (+ CSP `frame-ancestors 'none'`) | 클릭재킹 방지 |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 리퍼러 정보 최소화 |
| `Permissions-Policy` | `geolocation=(), microphone=(), camera=()` | 불필요 기능 차단 |
| `Cache-Control`(/admin·/api) | `no-store` | 관리자 응답 캐시 금지 |

- 적용 위치: 정적/공개는 nginx 또는 Next.js, API 응답은 WebFlux. 일관성 위해 **계층별 책임 분담 표를 infra.md와 정합**.

---

## 9. 비밀·키 관리 & 보안 로깅

### 9.1 비밀·키 관리

| 비밀 | 보관 | 주의 |
|---|---|---|
| JWT 서명키(HS256 secret / RS256 키쌍) | `.env`/시크릿 매니저, 코드·git 제외 | 로테이션 시 기존 토큰 무효화 정책 |
| OTP secret(`otp_secret`) | DB(가능 시 앱키로 암호화) | 응답 노출 금지, 로그 금지 |
| DB 비밀번호 | `.env`/docker secret | 컨테이너 환경변수 노출 최소화 |
| Cloudflare API 토큰(purge) | 시크릿, 최소 권한 스코프 | revalidate webnhook 시크릿과 분리 |
| Next.js revalidate 시크릿 | 시크릿 | base_concept 9.2 |

- `.env`는 `.gitignore`, 예시는 `.env.example`로 키 목록만 공유(값 제외).
- BCrypt 비밀번호 해시(data-model 4.2). 평문 비밀번호는 어디에도 저장/로그 금지.

### 9.2 민감 필드 응답 제외

- DTO에서 **`password_hash`, `otp_secret` 절대 제외**(data-model 4.2 보안 주석). 엔티티 직렬화 금지, 전용 응답 DTO 사용.
- `admin_refresh_token.token_hash` 등 토큰 해시도 응답·로그 비노출.

### 9.3 보안 로깅 · 이상 징후

| 이벤트 | 로깅 항목 | 용도 |
|---|---|---|
| 로그인 실패 | username·IP·시각·사유(평문 비번 금지) | 무차별 탐지(10.4) |
| OTP 실패/잠금 | 계정·IP·시각 | 계정 탈취 시도 |
| refresh 재사용 탐지 | 계정·jti·IP | 토큰 탈취 정황 |
| 권한 거부(403) | 계정·경로·role | 권한 상승 시도 |
| 설정/스크립트 변경 | 계정·키·전후값(향후 audit_log) | 전역 XSS 감사 |

- 구조화 로그 + Docker 로그 보존·로테이션(10.6). 민감값(비번·토큰 원문·otp_secret)은 **마스킹**.
- 알림: 임계 이상 실패·잠금은 운영 알림(Sentry/이메일, 10.6)과 연계.

### 9.4 에러 포맷(정합)

모든 보안 관련 에러는 **api-spec §1.4 표준 에러코드표를 단일 출처**로 따른다(에러 포맷 SSOT=api-spec). 보안 영역에서 쓰는 코드:

```json
{ "error": { "code": "OTP_INVALID", "message": "OTP 코드가 올바르지 않습니다.", "fields": null } }
```

| code | HTTP | 의미(보안 맥락) |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 1차 자격(아이디/비번) 실패·비활성 계정·토큰 없음/만료/위조(열거 방지 일반화) |
| `OTP_REQUIRED` | 401 | OTP 미완료 상태 접근·`otp_pending` 쿠키 무효 |
| `OTP_INVALID` | 401 | OTP 코드 불일치/만료 |
| `CONFLICT` | 409 | refresh 회전 토큰 재사용 탐지(→ 계정 전체 폐기) |
| `FORBIDDEN` | 403 | role 권한 부족 |
| `CSRF_FAILED` | 403 | CSRF 토큰 불일치 |
| `RATE_LIMITED` | 429 | 시도 제한 초과(`Retry-After` 동반) |
| `PAYLOAD_TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE` / `VALIDATION_FAILED` | 413 / 415 / 422 | 업로드 검증 실패(용량 / 포맷·MIME / 매직바이트·해상도) |

> api-spec과 동일 코드를 쓴다(이전 `AUTH_*` 접두 네이밍 폐기). 에러 메시지는 내부 구현·계정 존재 여부를 노출하지 않도록 일반화한다.

---

## 10. 런칭 전 보안 점검 체크리스트

**인증/인가**
- [ ] 모든 관리자 계정 `otp_enabled=true`(OTP 필수 강제), 첫 로그인 등록 플로우 동작
- [ ] Access 15~30분 / Refresh 7~14일, 쿠키 `HttpOnly+Secure+SameSite=Strict`
- [ ] refresh 쿠키 `Path=/api/admin/auth/refresh` 스코핑 확인
- [ ] refresh 회전 + 재사용 탐지 시 계정 전체 폐기 동작
- [ ] 로그아웃 시 DB `revoked_at` + 쿠키 삭제
- [ ] 권한 매트릭스대로 백엔드 403 강제(EDITOR가 SUPER_ADMIN 엔드포인트 접근 차단)
- [ ] 프론트 UI 권한별 숨김(백엔드 강제와 독립)

**무차별 대입**
- [ ] 로그인·OTP rate limit + 잠금 + backoff 동작
- [ ] 사용자 열거 방지(일반화된 실패 메시지)
- [ ] Cloudflare `/admin` Rate Limiting 설정(+ 가능 시 Access 게이트)

**XSS/살균**
- [ ] 저장 시 백엔드 화이트리스트 살균 적용(`<script>`·`on*`·`javascript:` 제거 검증)
- [ ] iframe src 도메인 화이트리스트 동작
- [ ] CSP 헤더 적용, 인라인 스크립트 차단(광고/GA 출처 예외만)
- [ ] `head/body_scripts` 변경은 SUPER_ADMIN 한정 + 로깅

**업로드**
- [ ] 매직바이트+MIME 검사, 허용 포맷만, 용량·해상도 상한
- [ ] 파일명 UUID, EXIF 제거, 업로드 디렉터리 실행권한 없음, 경로 트래버설 차단

**전송/헤더/비밀**
- [ ] HTTPS 강제(HSTS), `nosniff`, `X-Frame-Options/frame-ancestors`, `Referrer-Policy`
- [ ] CSRF double-submit 토큰(상태변경) 동작
- [ ] `password_hash`/`otp_secret`/토큰 해시 응답·로그 비노출
- [ ] `.env` git 제외, 서명키·DB 비번·Cloudflare 토큰 시크릿 보관
- [ ] 오리진 실제 IP 은닉(Cloudflare 경유만 허용), `robots.txt` Disallow `/admin` + noindex

---

## 11. 미결 결정 (Open Questions)

| ID | 항목 | 선택지 | 권장 |
|---|---|---|---|
| S-1 | OTP 미등록 계정 첫 로그인 플로우 | (a) 1차 후 강제 setup 분기 / (b) 별도 초기화 토큰 | **(a)** — 등록 완료 전 토큰 미발급 |
| S-2 | `otp_secret` 저장 형태 | (a) 평문 / (b) 앱키 암호화 | ✅ **확정 (b)** — AES-GCM at-rest 암호화, 키는 시크릿 관리(X-10) |
| S-3 | 미들웨어 JWT 검증 깊이 | (a) 존재 확인만 / (b) `jose` 서명검증 | ✅ **확정 하이브리드** — 미들웨어는 존재·만료(+서명) 확인, 백엔드가 정밀검증. **RS256/EdDSA(비대칭)** 채택 → Edge엔 공개키만 노출 |
| S-4 | EDITOR 글 편집 범위 | (a) 본인 글만 / (b) 전체 글 | ✅ **확정 (b)** — 전체 글 편집·발행(X-13). 추적은 향후 audit_log |
| S-5 | `head/body_scripts` 신뢰 정책 | (a) 자유 입력 / (b) 형식·출처 검토+감사 | **(b)** 전역 XSS 위험 |
| S-6 | CSP 광고/GA 출처 목록 | 운영 측정 후 확정 | ✅ **접근 확정(X-11)** — report-only로 시작 → 위반 관찰 → 출처 허용목록 작성 → enforce 전환. 출처 '값'은 AdSense/GA/Taboola 연동 시 채움 |
| S-7 | rate limit 카운터 저장소 | (a) 앱 메모리 / (b) `login_attempt` 테이블 / (c) `admin_user` 잠금 컬럼 | ✅ **확정 하이브리드** — 계정 잠금=`admin_user.failed_attempts`/`locked_until`(영속), IP throttle=앱 메모리(X-9). 다중화·감사 시 login_attempt |

> ✅ **2026-06-12 일괄 확정**: S-1·S-3·S-5 권장안 확정. **S-7=하이브리드**(계정 잠금 `admin_user` 컬럼 + IP throttle 메모리, X-9). **S-6=접근 확정**(report-only→enforce, 출처 값은 연동 시, X-11). S-2=X-10, S-4=X-13. 변경 시 [README 결정 로그](./README.md#결정-로그-decision-log) 동기화.

> 결정되면 본 문서 + base_concept 4·10장 + data-model(관련 컬럼) 동기화.

---

## 12. base_concept 대비 추가 제안 (명시)

base_concept 4·10장 원안에는 없지만 본 명세에서 **새로 제안**한 항목(채택 시 SSOT 동기화 필요):

- **CSRF 에러·인증 에러 코드 표준화**(§9.4) — api-spec 에러 포맷에 보안 코드 정의.
- **refresh 재사용 탐지 시 계정 전체 폐기**(§3.3) — base_concept은 "회전+무효화"만 명시, 탐지 대응을 구체화.
- **OTP 재사용(리플레이) 방지 기록**(§3.2) — 4장은 윈도우 최소화만 언급.
- **사용자 열거 방지(응답 일반화)·DoS-by-lockout 완화**(§5.1) — 잠금의 부작용 대응.
- **`head/body_scripts`·광고 코드 신뢰 채널 분리 정책**(§6.1, S-5) — 전역 XSS 표면 인지.
- **CSP를 `/admin`과 공개 영역으로 분리**(§8.2) — 관리자 영역 더 엄격 적용.
- **`login_attempt` 테이블**(data-model 부록 A)로 rate limit 영속화 옵션(§5.1, S-7).
