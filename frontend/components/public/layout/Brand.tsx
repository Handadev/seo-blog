/*
 * 브랜드 마크 (.brand — 헤더/푸터 공용).
 * M9: 사이트명·로고를 settings.branding 에서 동적으로. logoMode="image" 면 업로드 로고,
 * "monogram" 이면 글자 마크. nameKo 를 마크 옆 이름으로 표기(접두/접미 굵기 분리는 폐기 —
 * 동적 이름은 임의 문자열이라 일괄 표기). branding 미전달 시 DEFAULT_BRANDING 폴백.
 */
import Link from "next/link";
import { DEFAULT_BRANDING } from "@/lib/site";
import type { PublicBranding } from "@/lib/types";

export function Brand({ branding }: { branding?: PublicBranding | null }) {
  const b = branding ?? DEFAULT_BRANDING;
  const name = b.nameKo || DEFAULT_BRANDING.nameKo;
  const useImage = b.logoMode === "image" && !!b.logoUrl;

  return (
    <Link className="brand" href="/">
      {useImage ? (
        <span className="mark has-img">
          {/* 업로드 로고 — 정적 자산 도메인. next/image 대신 <img>(아이콘 크기·간단 마크). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={name} src={b.logoUrl ?? ""} />
        </span>
      ) : (
        <span className="mark">{b.monogram || DEFAULT_BRANDING.monogram}</span>
      )}
      <span className="name">{name}</span>
    </Link>
  );
}
