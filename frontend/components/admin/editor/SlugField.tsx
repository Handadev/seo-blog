/*
 * slug 입력란 (M6 — T6.20, screen-spec §5.4.4 — 자동생성·중복검사).
 *
 * 제목 기반 자동생성(편집 전까지) + 수동 편집. 입력이 멈추면 디바운스로 slugCheck 비동기 호출,
 * 충돌 시 인라인 경고 + 제안 slug("이 slug 사용") 버튼. 편집 중인 글은 excludeId 로 자기 제외.
 *
 * autoFromTitle: true 면 제목이 바뀔 때 slug 를 자동 갱신(사용자가 직접 손대면 false 로 잠금 —
 * 상위가 관리). 이 컴포넌트는 표시·검사·수동 편집만 담당한다.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { postsApi, AdminApiError } from "@/lib/admin";

type CheckState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "ok" }
  | { kind: "taken"; suggestion: string | null };

export function SlugField({
  slug,
  onChange,
  excludeId,
}: {
  slug: string;
  onChange: (slug: string) => void;
  /** 편집 중인 글 id — 자기 자신을 충돌에서 제외. */
  excludeId?: number;
}) {
  const [state, setState] = useState<CheckState>({ kind: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqSeq = useRef(0);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const value = slug.trim();
    if (!value) {
      reqSeq.current++;
      // idle 복귀는 다음 틱에 비동기로(effect 동기 setState 회피).
      const id = setTimeout(() => setState({ kind: "idle" }), 0);
      return () => clearTimeout(id);
    }
    const seq = ++reqSeq.current;
    timer.current = setTimeout(async () => {
      setState({ kind: "checking" });
      try {
        const res = await postsApi.slugCheck(value, excludeId);
        if (seq !== reqSeq.current) return; // 더 늦은 입력이 있으면 폐기.
        setState(
          res.available
            ? { kind: "ok" }
            : { kind: "taken", suggestion: res.suggestion },
        );
      } catch (err) {
        if (seq !== reqSeq.current) return;
        // 검사 실패는 차단하지 않는다(저장 시 백엔드가 최종 판정).
        setState({ kind: "idle" });
        void (err instanceof AdminApiError);
      }
    }, 450);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [slug, excludeId]);

  const taken = state.kind === "taken";

  return (
    <div className="field">
      <label className="label">
        slug <span className="req">*</span>
        {state.kind === "checking" && <span className="count">확인 중…</span>}
        {state.kind === "ok" && (
          <span className="count" style={{ color: "var(--ok)" }}>사용 가능</span>
        )}
      </label>
      <input
        className={`input mono${taken ? " err" : ""}`}
        style={{ fontSize: "12.5px" }}
        placeholder="제목 입력 시 자동 생성"
        value={slug}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={taken}
      />
      {taken && (
        <p className="hint" style={{ color: "var(--danger)" }}>
          이미 사용 중인 slug 입니다.
          {state.suggestion && (
            <>
              {" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => onChange(state.suggestion!)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--accent-strong)",
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                {state.suggestion} 사용
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
