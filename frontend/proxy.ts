/*
 * /admin 가드 + noindex (M6 — T6.16). Next 16: middleware → proxy 로 명칭 변경
 * (node_modules/next/dist/docs/.../proxy.md). 기본 Node.js 런타임에서 동작 — jose 사용 가능.
 *
 * S-3 하이브리드(security-spec §3.3·screen-spec §5):
 *  - 권위 있는 인증·인가는 백엔드(/api/admin/**)가 수행한다.
 *  - 이 proxy 는 UX·공격표면 축소용 — access_token 쿠키의 서명·만료만 표면 검증해
 *    미인증 접근을 /admin/login 으로 일찍 돌린다. 역할(EDITOR/SUPER_ADMIN) 인가는
 *    백엔드와 화면 단(useAuth)에서 처리한다.
 *  - JWT_PUBLIC_KEY(PEM, X.509 SPKI, RS256) env 로 서명 검증. 미설정(dev — 백엔드가
 *    임시 키쌍 자동생성)이면 키를 알 수 없으므로 "쿠키 존재"만으로 통과시킨다(표면 검증의
 *    한계를 인정 — 위조 토큰은 백엔드가 거른다).
 *
 * 모든 /admin/* 응답에 X-Robots-Tag: noindex 를 부여(레이아웃 robots 메타와 이중 방어).
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { importSPKI, jwtVerify } from "jose";

/** access_token 쿠키명 — security-spec §3.3 (Path=/api 이지만 브라우저는 /admin 요청 시 미전송!
 *  → 그래서 access 는 Path=/api 라 proxy 에서 직접 못 읽는다. 대신 csrf_token(Path=/) 존재로
 *  로그인 여부를 표면 판정한다. 아래 COOKIE 참고. */
const ACCESS_COOKIE = "access_token";
/** csrf_token 은 Path=/ 라 /admin 요청에도 전송된다 — 로그인 표면 신호로 사용. */
const CSRF_COOKIE = "csrf_token";

const ALG = "RS256";
const LOGIN_PATH = "/admin/login";

/** PEM(\n 이스케이프 허용) → CryptoKey. 캐시(모듈 스코프)해 매 요청 재파싱 방지. */
let cachedKeyPromise: Promise<CryptoKey> | null = null;
function getPublicKey(pem: string): Promise<CryptoKey> {
  if (!cachedKeyPromise) {
    cachedKeyPromise = importSPKI(pem.replace(/\\n/g, "\n"), ALG);
  }
  return cachedKeyPromise;
}

/**
 * 인증 표면 검증.
 *  - 공개키 설정 시: access_token 쿠키를 jose 로 서명·만료 검증(있고 유효해야 통과).
 *    Path=/api 라 /admin 요청엔 access 가 안 실릴 수 있으므로, access 부재 시
 *    csrf_token(Path=/) 존재로 보강 — 둘 다 없으면 미인증.
 *  - 공개키 미설정 시: csrf_token 또는 access_token 존재만으로 표면 통과.
 */
async function isAuthenticatedSurface(req: NextRequest): Promise<boolean> {
  const access = req.cookies.get(ACCESS_COOKIE)?.value;
  const hasCsrf = req.cookies.has(CSRF_COOKIE);
  const pem = process.env.JWT_PUBLIC_KEY;

  // 공개키 미설정(dev) — 존재 신호만으로 통과(백엔드가 권위 검증).
  if (!pem) {
    return Boolean(access) || hasCsrf;
  }

  // access 쿠키가 proxy 까지 도달한 경우 서명·만료 검증.
  if (access) {
    try {
      const key = await getPublicKey(pem);
      await jwtVerify(access, key, { algorithms: [ALG] });
      return true;
    } catch {
      // 서명/만료 실패 — 위조·만료. csrf 존재만으로는 통과시키지 않는다.
      return false;
    }
  }

  // access 가 proxy 에 실리지 않은 경우(Path=/api 스코프) — csrf 존재로 표면 통과.
  // (위조 csrf 는 백엔드 401 + 클라이언트 refresh 실패로 로그인 만료 처리됨.)
  return hasCsrf;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 로그인 화면은 가드 제외(무한 리다이렉트 방지).
  const isLoginPage = pathname === LOGIN_PATH;

  if (!isLoginPage) {
    const ok = await isAuthenticatedSurface(req);
    if (!ok) {
      const url = req.nextUrl.clone();
      url.pathname = LOGIN_PATH;
      // 로그인 후 복귀용 next 파라미터(열린 리다이렉트 방지: 경로만 전달).
      url.search = `?next=${encodeURIComponent(pathname)}`;
      const res = NextResponse.redirect(url);
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
  }

  // 통과 — noindex 부여.
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  // /admin/* 만 가드. API·정적·이미지 최적화·메타데이터는 제외.
  matcher: ["/admin/:path*"],
};
