/*
 * OTP 6자리 분산 입력 (M6 — T6.17, screen-spec §5.1).
 *
 * 레퍼런스 login.html 의 .otp-box ×6 패턴을 클라이언트 인터랙션으로 구현:
 *  - 한 칸당 숫자 1자리. 입력 시 다음 칸으로 자동 포커스 이동.
 *  - Backspace: 빈 칸이면 이전 칸으로 이동하며 삭제.
 *  - ArrowLeft/Right: 칸 이동.
 *  - 붙여넣기: 숫자만 추려 칸에 분산 채움(6자리면 즉시 완성 콜백).
 *  - split=true 면 3+3 그룹(.otp-inputs.split). 기본은 단일 그룹(등록 화면).
 *
 * 값은 상위가 소유(controlled) — value(길이 6 문자열, 빈 칸은 "")·onChange 로 제어.
 * 6자리가 모두 채워지면 onComplete 를 호출(상위에서 자동 제출에 활용).
 */
"use client";

import {
  useCallback,
  useMemo,
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";

const LEN = 6;

interface OtpInputsProps {
  /** 길이 6 문자열(미입력 칸은 빈 문자). */
  value: string;
  onChange: (next: string) => void;
  /** 6자리 모두 채워진 직후 호출(자동 제출용). */
  onComplete?: (code: string) => void;
  /** 검증 실패 등으로 잠금 — 입력 비활성화. */
  disabled?: boolean;
  /** true 면 3+3 그룹 레이아웃(.split). */
  split?: boolean;
  /** 첫 칸 자동 포커스. */
  autoFocus?: boolean;
  /** 접근성 라벨링용 id 접두사. */
  idPrefix?: string;
}

/** 길이 6 으로 정규화(부족하면 빈 칸 패딩, 초과면 절단). */
function normalize(raw: string): string[] {
  const cells: string[] = [];
  for (let i = 0; i < LEN; i += 1) cells[i] = raw[i] ?? "";
  return cells;
}

export function OtpInputs({
  value,
  onChange,
  onComplete,
  disabled = false,
  split = false,
  autoFocus = false,
  idPrefix = "otp",
}: OtpInputsProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const cells = useMemo(() => normalize(value), [value]);
  /**
   * 직전 emit 이 완성(6자리) 상태였는지 추적 — onComplete 는 incomplete→complete
   * 전이에서만 1회 발화한다. 이미 완성된 코드의 한 자리를 고쳐 다시 6자리가 돼도
   * 재제출하지 않게 한다.
   */
  const wasComplete = useRef(false);

  const focusCell = useCallback((index: number) => {
    const el = refs.current[index];
    if (el) {
      el.focus();
      el.select();
    }
  }, []);

  /** 셀 배열을 합쳐 onChange/onComplete 로 전파. */
  const emit = useCallback(
    (nextCells: string[]) => {
      const joined = nextCells.join("");
      onChange(joined);
      const complete = joined.length === LEN && !nextCells.includes("");
      // incomplete→complete 전이에서만 1회 발화(완성 상태 내 수정은 재제출 안 함).
      if (complete && !wasComplete.current) {
        onComplete?.(joined);
      }
      wasComplete.current = complete;
    },
    [onChange, onComplete],
  );

  const handleChange = useCallback(
    (index: number, raw: string) => {
      // 숫자만 허용. 한 번에 여러 글자가 들어오면(모바일 자동완성 등) 분산.
      const digits = raw.replace(/\D/g, "");
      if (!digits) {
        // 비숫자 입력 — 해당 칸 비우기.
        const next = [...cells];
        next[index] = "";
        emit(next);
        return;
      }
      const next = [...cells];
      let cursor = index;
      for (const d of digits) {
        if (cursor >= LEN) break;
        next[cursor] = d;
        cursor += 1;
      }
      emit(next);
      focusCell(Math.min(cursor, LEN - 1));
    },
    [cells, emit, focusCell],
  );

  const handleKeyDown = useCallback(
    (index: number, e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Backspace") {
        e.preventDefault();
        const next = [...cells];
        if (next[index]) {
          next[index] = "";
          emit(next);
        } else if (index > 0) {
          next[index - 1] = "";
          emit(next);
          focusCell(index - 1);
        }
      } else if (e.key === "ArrowLeft" && index > 0) {
        e.preventDefault();
        focusCell(index - 1);
      } else if (e.key === "ArrowRight" && index < LEN - 1) {
        e.preventDefault();
        focusCell(index + 1);
      }
    },
    [cells, emit, focusCell],
  );

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      const digits = e.clipboardData.getData("text").replace(/\D/g, "");
      if (!digits) return;
      // OTP 코드 붙여넣기는 포커스 위치와 무관하게 항상 첫 칸부터 채운다
      // (focused index 부터 채우면 끝부분이 truncate 되어 오정렬되므로).
      const next = normalize(""); // 빈 6칸에서 재구성 — 기존 잔여값에 영향받지 않음.
      let cursor = 0;
      for (const d of digits) {
        if (cursor >= LEN) break;
        next[cursor] = d;
        cursor += 1;
      }
      emit(next);
      focusCell(Math.min(cursor, LEN - 1));
    },
    [emit, focusCell],
  );

  const renderBox = (index: number) => (
    <input
      key={index}
      ref={(el) => {
        refs.current[index] = el;
      }}
      id={`${idPrefix}-${index}`}
      className="otp-box"
      inputMode="numeric"
      autoComplete={index === 0 ? "one-time-code" : "off"}
      maxLength={1}
      // 붙여넣기 분산을 위해 value 는 1자리지만 paste 핸들러가 전체를 받는다.
      value={cells[index]}
      disabled={disabled}
      aria-label={`OTP ${index + 1}번째 자리`}
      autoFocus={autoFocus && index === 0}
      onChange={(e) => handleChange(index, e.target.value)}
      onKeyDown={(e) => handleKeyDown(index, e)}
      onPaste={(e) => handlePaste(e)}
    />
  );

  if (split) {
    return (
      <div className="otp-inputs split">
        <div className="grp">
          {[0, 1, 2].map(renderBox)}
        </div>
        <div className="grp">
          {[3, 4, 5].map(renderBox)}
        </div>
      </div>
    );
  }

  return (
    <div className="otp-inputs">
      {[0, 1, 2, 3, 4, 5].map(renderBox)}
    </div>
  );
}
