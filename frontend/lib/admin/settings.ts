/*
 * 관리자 사이트 설정 API (M7 — T7.9). 권한 SUPER_ADMIN. 응답은 no-store(adminFetch 기본).
 *
 * 백엔드 계약(backend SettingsAdminController·SettingsAdminService, api-spec §5.6):
 *  - GET /api/admin/settings → SiteSettingsDto(허용 키 전체)
 *  - PUT /api/admin/settings → 200 + 갱신된 전체. **부분 갱신** — null 필드는 해당 키를
 *    건드리지 않는다(보내지 않은 탭은 그대로 보존). 변경 1건이라도 있으면 전 페이지 무효화.
 *
 * 이 엔드포인트는 메타·스크립트·광고 키만 다룬다. home_layout·theme_config·브랜드는 전용
 * 엔드포인트(다른 워커 소관)이므로 여기 포함하지 않는다.
 *
 * 검증: siteVerification[i].metaTag 는 단일 <meta> 태그만 허용 — <script> 등 포함 시
 * 백엔드가 422(VALIDATION_FAILED) + fields["siteVerification[i].metaTag"] 로 응답한다.
 * 화면은 AdminApiError.fields 를 행별 인라인 에러로 표시한다.
 *
 * lib/admin/index.ts(불변)는 수정하지 않으므로 "@/lib/admin/settings" 로 직접 import 한다.
 */

import { adminFetch } from "./client";

/** 소유확인 메타 항목 — provider 는 임의 제공자명, metaTag 는 단일 <meta> 문자열. */
export interface SiteVerificationEntry {
  provider: string;
  metaTag: string;
}

/** 애널리틱스 설정 — GA4·Clarity ID + 관리자 트래픽 제외(X-24). */
export interface AnalyticsConfig {
  ga4: string | null;
  clarity: string | null;
  /** 관리자 세션은 추적 스크립트 미주입. */
  excludeAdmin: boolean | null;
}

/**
 * 사이트 설정 GET/PUT 본문 (SiteSettingsDto).
 * PUT 부분 갱신: 보낼 탭의 키만 채우고 나머지는 undefined 로 두면 백엔드가 보존한다.
 */
export interface SiteSettingsDto {
  siteVerification?: SiteVerificationEntry[];
  analytics?: AnalyticsConfig;
  /** head 주입 스니펫 목록. */
  headScripts?: string[];
  /** body 종료 직전 주입 스니펫 목록. */
  bodyScripts?: string[];
  adsenseCode?: string;
  adsTxt?: string;
}

/** 설정 조회 — 허용 키 전체. 없는 키는 빈 배열/null. */
export function getSettings(): Promise<SiteSettingsDto> {
  return adminFetch<SiteSettingsDto>("/api/admin/settings");
}

/**
 * 설정 부분 갱신 — 보낸 키만 저장, 갱신된 전체 반환. metaTag 검증 실패 시 422(fields).
 */
export function updateSettings(
  body: SiteSettingsDto,
): Promise<SiteSettingsDto> {
  return adminFetch<SiteSettingsDto>("/api/admin/settings", {
    method: "PUT",
    json: body,
  });
}
