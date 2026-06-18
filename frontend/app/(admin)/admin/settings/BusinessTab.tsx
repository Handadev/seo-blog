/*
 * 사업자 정보 설정 탭 (M9.2) — 푸터·법적페이지 표기의 단일 소스.
 * 전 필드 선택(비사업자 운영자 배려) — 비워두면 법적 페이지 {{토큰}}이 빈 문자열로 렌더된다.
 *
 * 레퍼런스에 전용 마크업이 없어 사이트 설정 폼 컨벤션(field·label·input·hint)으로 신규 구성.
 * 저장: 부모(settings/page.tsx)가 PUT /api/admin/settings 로 보낸다(부분 갱신). 선택 필드는
 * 빈 문자열 → null 정규화. 푸터·개인정보처리방침이 이 값을 동적으로 읽는다.
 */
"use client";

import type { BusinessInfoConfig } from "@/lib/admin/settings";

interface BusinessTabProps {
  value: BusinessInfoConfig;
  onChange: (patch: Partial<BusinessInfoConfig>) => void;
}

/** 선택 필드 onChange — 빈 문자열은 null 로 정규화(표기 생략 신호). */
function optional(v: string): string | null {
  return v.trim() ? v : null;
}

export function BusinessTab({ value, onChange }: BusinessTabProps) {
  return (
    <div className="card card-pad" style={{ maxWidth: 640 }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>사업자 정보</div>
        <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
          푸터와 개인정보처리방침·이용약관 등 법적 페이지에 표시됩니다. 선택 항목은
          비워두면 표기에서 생략됩니다.
        </div>
      </div>

      <div className="field">
        <label className="label">
          상호 / 회사명{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input"
          placeholder="와우인포"
          value={value.companyName}
          onChange={(e) => onChange({ companyName: e.target.value })}
          aria-label="상호/회사명"
        />
      </div>

      <div className="field">
        <label className="label">
          대표자명{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input"
          placeholder="홍길동"
          value={value.ceo}
          onChange={(e) => onChange({ ceo: e.target.value })}
          aria-label="대표자명"
        />
      </div>

      <div className="field">
        <label className="label">
          사업자등록번호{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input mono"
          placeholder="000-00-00000"
          value={value.bizRegNo}
          onChange={(e) => onChange({ bizRegNo: e.target.value })}
          aria-label="사업자등록번호"
        />
      </div>

      <div className="field">
        <label className="label">
          통신판매업 신고번호{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input mono"
          placeholder="2026-서울강남-00000"
          value={value.mailOrderNo ?? ""}
          onChange={(e) => onChange({ mailOrderNo: optional(e.target.value) })}
          aria-label="통신판매업 신고번호"
        />
      </div>

      <div className="field">
        <label className="label">
          사업장 주소{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input"
          placeholder="서울특별시 강남구 테헤란로 000, 0층"
          value={value.address}
          onChange={(e) => onChange({ address: e.target.value })}
          aria-label="사업장 주소"
        />
      </div>

      <div className="field">
        <label className="label">
          대표 문의 이메일{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input mono"
          type="email"
          placeholder="contact@example.com"
          value={value.email}
          onChange={(e) => onChange({ email: e.target.value })}
          aria-label="대표 문의 이메일"
        />
      </div>

      <div className="field">
        <label className="label">
          대표 전화번호{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input mono"
          placeholder="02-0000-0000"
          value={value.phone ?? ""}
          onChange={(e) => onChange({ phone: optional(e.target.value) })}
          aria-label="대표 전화번호"
        />
      </div>

      <div className="field">
        <label className="label">
          개인정보 보호책임자{" "}
          <span className="faint" style={{ fontWeight: 500 }}>
            선택
          </span>
        </label>
        <input
          className="input"
          placeholder="홍길동"
          value={value.privacyOfficer ?? ""}
          onChange={(e) =>
            onChange({ privacyOfficer: optional(e.target.value) })
          }
          aria-label="개인정보 보호책임자"
        />
        <p className="hint">
          개인정보처리방침의 보호책임자 항목에 표시됩니다.
        </p>
      </div>
    </div>
  );
}
