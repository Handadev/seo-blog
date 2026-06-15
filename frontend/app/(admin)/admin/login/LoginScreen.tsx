/*
 * 관리자 로그인 3-step 화면 (M6 — T6.17, screen-spec §5.1).
 *
 * 레퍼런스 doc/reference/admin/login.html 의 .login-screen 단독 레이아웃(AdminShell 없음).
 *
 * 플로우:
 *  - Step1(login): 아이디/비번 → authApi.login → {otpPending,setupRequired}.
 *      setupRequired=true → Step3(최초 등록), 아니면 Step2(OTP 입력).
 *  - Step2(otp): 6자리 OTP → authApi.otpVerify → {user}. 성공 시 setUser + push("/admin").
 *  - Step3(setup): authApi.otpSetup → {secret,provisioningUri}. QR(provisioningUri) +
 *      secret 직접입력 대안 → 사용자가 인증앱 등록 후 코드 입력 → otpVerify → 동일 처리.
 *
 * 에러 인라인 분기(AdminApiError.code):
 *  - UNAUTHENTICATED: 1차 아이디/비번 불일치(일반화 메시지) / 또는 otp_pending 만료(2차).
 *  - OTP_INVALID: 코드 불일치(+ 서버가 남은 시도 메시지 제공 시 그대로 노출).
 *  - OTP_REQUIRED: otp_pending 만료 — Step1 로 되돌림.
 *  - RATE_LIMITED: Retry-After 안내(계정 잠금/시도 초과).
 *
 * QR 코드: provisioningUri 를 qrcode.react(QRCodeSVG)로 렌더해 인증 앱 스캔을 지원한다.
 * secret 문자열 직접 입력 + 복사 버튼이 폴백(레퍼런스도 secret-str 폴백을 명시).
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authApi, AdminApiError } from "@/lib/admin";
import { QRCodeSVG } from "qrcode.react";
import type { OtpSetupResult } from "@/lib/admin";
import {
  useAuth,
  useToast,
  useAdminUI,
  IconAlert,
  IconSun,
  IconMoon,
} from "@/components/admin";
import { DEFAULT_BRANDING } from "@/lib/site";
import type { PublicBranding } from "@/lib/types";
import { OtpInputs } from "./OtpInputs";

type Step = "login" | "otp" | "setup";

/** 1차 실패 등은 보안상 일반화 메시지로 통일(아이디/비번 어느 쪽인지 노출 금지). */
const GENERIC_CREDENTIAL_ERROR =
  "아이디 또는 비밀번호가 올바르지 않습니다.";

/** RATE_LIMITED 안내 — Retry-After(초)가 있으면 분/초로 환산. */
function rateLimitMessage(retryAfter?: number): string {
  if (!retryAfter || retryAfter <= 0) {
    return "시도가 너무 많습니다. 잠시 후 다시 시도하세요. 계정이 일시 잠겼을 수 있습니다.";
  }
  if (retryAfter >= 60) {
    const min = Math.ceil(retryAfter / 60);
    return `시도 초과로 계정이 일시 잠겼습니다. 약 ${min}분 후 다시 시도하세요.`;
  }
  return `시도 초과로 계정이 일시 잠겼습니다. ${retryAfter}초 후 다시 시도하세요.`;
}

export function LoginScreen() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { toast } = useToast();
  const { toggleTheme } = useAdminUI();

  const [step, setStep] = useState<Step>("login");

  // M9: 브랜드 동적화 — 마운트 시 same-origin GET /api/settings(공개·무인증)로 사이트명·모노그램 갱신.
  // "use client" 라 서버 fetch 불가(components/admin/Brand 와 동일 패턴). fetch 실패 시 정적 폴백 유지.
  const [branding, setBranding] = useState<PublicBranding>(DEFAULT_BRANDING);
  useEffect(() => {
    let alive = true;
    const apiBase = process.env.NEXT_PUBLIC_API_BASE ?? "";
    fetch(`${apiBase}/api/settings`, {
      headers: { Accept: "application/json" },
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { branding?: PublicBranding | null } | null) => {
        if (alive && data?.branding) setBranding(data.branding);
      })
      .catch(() => {
        // 무시 — 정적 폴백 유지(로그인 화면은 항상 렌더).
      });
    return () => {
      alive = false;
    };
  }, []);

  // 브랜드 마크 글자(모노그램) — logoMode 무관, 모노그램 또는 사이트명 첫 글자.
  const brandMark = branding.monogram || branding.nameKo.slice(0, 1) || "W";
  // 로그인 타이틀 — 동적 사이트명 + " Admin"(폴백 "와우인포").
  const brandName = branding.nameKo || DEFAULT_BRANDING.nameKo;

  // Step1 입력.
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Step2/3 OTP 코드(길이 6 문자열).
  const [code, setCode] = useState("");

  // Step3 등록 정보.
  const [setupInfo, setSetupInfo] = useState<OtpSetupResult | null>(null);
  const [secretCopied, setSecretCopied] = useState(false);

  // 공통 상태.
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** RATE_LIMITED 시 입력 잠금. */
  const [locked, setLocked] = useState(false);

  /** Step1 으로 되돌리며 OTP 상태 초기화. */
  const resetToLogin = useCallback((message?: string) => {
    setStep("login");
    setCode("");
    setSetupInfo(null);
    setError(message ?? null);
    setLocked(false);
  }, []);

  /** 인증 성공 — 컨텍스트 주입 후 대시보드로. */
  const onAuthenticated = useCallback(
    (user: Parameters<typeof setUser>[0]) => {
      setUser(user);
      router.push("/admin");
    },
    [setUser, router],
  );

  /**
   * AdminApiError → 인라인 메시지/단계 전환.
   * context 로 현재 단계를 받아 메시지를 맞춘다.
   */
  const handleApiError = useCallback(
    (err: unknown, context: Step) => {
      if (!(err instanceof AdminApiError)) {
        setError("일시적인 오류가 발생했습니다. 다시 시도하세요.");
        return;
      }
      switch (err.code) {
        case "RATE_LIMITED":
          setLocked(true);
          setError(rateLimitMessage(err.retryAfter));
          break;
        case "OTP_INVALID":
          // 서버가 남은 시도 등 구체 메시지를 주면 그대로, 아니면 기본.
          setError(err.message || "인증 코드가 올바르지 않습니다.");
          break;
        case "OTP_REQUIRED":
          // otp_pending 쿠키 만료 — 1차부터 다시.
          resetToLogin("인증 시간이 만료되었습니다. 다시 로그인하세요.");
          break;
        case "UNAUTHENTICATED":
          if (context === "login") {
            setError(GENERIC_CREDENTIAL_ERROR);
          } else {
            // 2차/등록 중 인증 만료 — 1차로.
            resetToLogin("세션이 만료되었습니다. 다시 로그인하세요.");
          }
          break;
        default:
          setError(err.message || "요청을 처리하지 못했습니다.");
      }
    },
    [resetToLogin],
  );

  // ── Step1: 아이디/비번 1차 인증 ───────────────────────────────
  const handleLogin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (submitting) return;
      setError(null);
      if (!username.trim() || !password) {
        setError("아이디와 비밀번호를 입력하세요.");
        return;
      }
      setSubmitting(true);
      try {
        const result = await authApi.login(username.trim(), password);
        setCode("");
        if (result.setupRequired) {
          // OTP 미등록 — 등록 단계 진입과 동시에 secret 발급.
          setStep("setup");
          try {
            const info = await authApi.otpSetup();
            setSetupInfo(info);
          } catch (setupErr) {
            handleApiError(setupErr, "setup");
          }
        } else {
          setStep("otp");
        }
      } catch (err) {
        if (err instanceof AdminApiError && err.code === "UNAUTHENTICATED") {
          // 1차 자격 증명 불일치 — 일반화 메시지.
          setError(GENERIC_CREDENTIAL_ERROR);
        } else {
          handleApiError(err, "login");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [username, password, submitting, handleApiError],
  );

  // ── Step2/3: OTP 6자리 2차 인증 ───────────────────────────────
  const handleVerify = useCallback(
    async (submittedCode?: string) => {
      const value = (submittedCode ?? code).trim();
      if (submitting || locked) return;
      setError(null);
      if (value.length !== 6) {
        setError("6자리 코드를 입력하세요.");
        return;
      }
      setSubmitting(true);
      try {
        const session = await authApi.otpVerify(value);
        if (step === "setup") {
          toast("2단계 인증이 등록되었습니다.", "ok");
        }
        onAuthenticated(session.user);
      } catch (err) {
        handleApiError(err, step === "setup" ? "setup" : "otp");
        // 실패 시 코드 비우고 재입력 유도.
        setCode("");
      } finally {
        setSubmitting(false);
      }
    },
    [code, step, submitting, locked, onAuthenticated, toast, handleApiError],
  );

  const copySecret = useCallback(async () => {
    if (!setupInfo) return;
    try {
      await navigator.clipboard.writeText(setupInfo.secret);
      setSecretCopied(true);
      toast("시크릿 키가 복사되었습니다.", "ok");
      window.setTimeout(() => setSecretCopied(false), 2000);
    } catch {
      // 클립보드 권한 거부 등 — 사용자가 직접 선택 복사하도록 둔다.
      toast("복사에 실패했습니다. 키를 직접 선택해 복사하세요.", "err");
    }
  }, [setupInfo, toast]);

  return (
    <div className="login-screen">
      <button
        type="button"
        className="icon-btn theme-btn"
        aria-label="테마 전환"
        onClick={toggleTheme}
        style={{ position: "fixed", top: 16, right: 16 }}
      >
        <span className="sun">
          <IconSun />
        </span>
        <span className="moon">
          <IconMoon />
        </span>
      </button>

      {step === "login" && (
        <form
          className="login-card step"
          id="step1"
          onSubmit={handleLogin}
          noValidate
        >
          <div className="login-brand">
            <span className="mark" aria-hidden="true">
              {brandMark}
            </span>
            <div style={{ textAlign: "center" }}>
              <div className="ttl">
                <b>{brandName}</b> Admin
              </div>
              <div className="sub">운영자 로그인</div>
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="login-username">
              아이디
            </label>
            <input
              id="login-username"
              className="input"
              placeholder="admin"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="login-password">
              비밀번호
            </label>
            <input
              id="login-password"
              className="input"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          </div>

          {error && (
            <div className="alert err" role="alert">
              <IconAlert /> {error}
            </div>
          )}

          <button
            type="submit"
            className="btn primary block lg"
            disabled={submitting}
          >
            {submitting ? "확인 중…" : "다음"}
          </button>
          <p className="hint" style={{ textAlign: "center", marginTop: 16 }}>
            2단계 인증(OTP)이 활성화된 계정입니다.
          </p>
        </form>
      )}

      {step === "otp" && (
        <form
          className="login-card step"
          id="step2"
          onSubmit={(e) => {
            e.preventDefault();
            void handleVerify();
          }}
        >
          <div className="login-brand">
            <span className="mark" aria-hidden="true">
              {brandMark}
            </span>
          </div>
          <div className="login-step-ttl">
            <h2>2단계 인증</h2>
            <p>인증 앱에 표시된 6자리 코드를 입력하세요.</p>
          </div>

          <div style={{ marginBottom: 18 }}>
            <OtpInputs
              value={code}
              onChange={setCode}
              onComplete={(c) => void handleVerify(c)}
              disabled={submitting || locked}
              split
              autoFocus
              idPrefix="otp2"
            />
          </div>

          {error ? (
            <div className="alert err" role="alert" style={{ marginBottom: 16 }}>
              <IconAlert /> {error}
            </div>
          ) : (
            <div className="alert warn" style={{ marginBottom: 16 }}>
              <IconAlert /> 시도 초과 시 계정이 일시 잠깁니다.
            </div>
          )}

          <button
            type="submit"
            className="btn primary block lg"
            disabled={submitting || locked || code.length !== 6}
          >
            {submitting ? "인증 중…" : "로그인"}
          </button>
          <button
            type="button"
            className="btn ghost block"
            style={{ marginTop: 8 }}
            onClick={() => resetToLogin()}
            disabled={submitting}
          >
            ← 처음으로
          </button>
        </form>
      )}

      {step === "setup" && (
        <form
          className="login-card step"
          id="step3"
          onSubmit={(e) => {
            e.preventDefault();
            void handleVerify();
          }}
        >
          <div className="login-brand">
            <span className="mark" aria-hidden="true">
              {brandMark}
            </span>
          </div>
          <div className="login-step-ttl">
            <h2>2단계 인증 등록</h2>
            <p>
              인증 앱(Google Authenticator 등)에
              <br />
              아래 키를 등록하세요.
            </p>
          </div>

          {setupInfo ? (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  marginBottom: 12,
                }}
              >
                {/* QR 배경은 항상 흰색 — 다크 테마에서도 스캔 가능하게 */}
                <div
                  style={{ background: "#fff", padding: 12, borderRadius: 8 }}
                >
                  <QRCodeSVG
                    value={setupInfo.provisioningUri}
                    size={168}
                    marginSize={0}
                  />
                </div>
              </div>
              <p
                className="hint"
                style={{ textAlign: "center", marginBottom: 8 }}
              >
                인증 앱으로 위 QR을 스캔하거나, 아래 키를 직접 입력하세요.
              </p>
              <div className="secret-str" style={{ marginBottom: 8 }}>
                {setupInfo.secret}
              </div>
              <button
                type="button"
                className="btn block sm"
                style={{ marginBottom: 18 }}
                onClick={() => void copySecret()}
              >
                {secretCopied ? "복사됨" : "키 복사"}
              </button>

              <div className="field">
                <label
                  className="label"
                  style={{ justifyContent: "center" }}
                  htmlFor="otp3-0"
                >
                  앱에 표시된 6자리 코드
                </label>
                <div style={{ marginTop: 4 }}>
                  <OtpInputs
                    value={code}
                    onChange={setCode}
                    onComplete={(c) => void handleVerify(c)}
                    disabled={submitting || locked}
                    autoFocus
                    idPrefix="otp3"
                  />
                </div>
              </div>

              {error && (
                <div
                  className="alert err"
                  role="alert"
                  style={{ marginTop: 4, marginBottom: 8 }}
                >
                  <IconAlert /> {error}
                </div>
              )}

              <button
                type="submit"
                className="btn primary block lg"
                style={{ marginTop: 6 }}
                disabled={submitting || locked || code.length !== 6}
              >
                {submitting ? "등록 중…" : "등록 완료"}
              </button>
            </>
          ) : (
            <>
              {error ? (
                <div className="alert err" role="alert">
                  <IconAlert /> {error}
                </div>
              ) : (
                <p className="hint" style={{ textAlign: "center" }}>
                  등록 정보를 불러오는 중…
                </p>
              )}
            </>
          )}

          <button
            type="button"
            className="btn ghost block"
            style={{ marginTop: 8 }}
            onClick={() => resetToLogin()}
            disabled={submitting}
          >
            ← 처음으로
          </button>
        </form>
      )}
    </div>
  );
}
