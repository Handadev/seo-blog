/*
 * 사이트 설정 (M7 — T7.9). screen-spec §5.10, 레퍼런스 admin/settings.html,
 * api-spec §5.6. 권한 SUPER_ADMIN("관리" 그룹 — Sidebar 게이트).
 *
 * 탭 6종:
 *  ① 브랜드      — 사이트명(ko 필수·en 선택)·로고(모노그램/이미지)·파비콘 (M9.1).
 *  ② 사업자 정보 — 상호·대표·등록번호·주소·이메일 등 (M9.2).
 *  ③ 소유 확인   — 제공자 select + metaTag input 반복행(추가/삭제). <script> 포함 시 422 인라인.
 *  ④ 애널리틱스  — GA4·Clarity ID + 관리자 트래픽 제외 switch.
 *  ⑤ 커스텀 스크립트 — head/body textarea + 신뢰 경고.
 *  ⑥ 광고        — adsenseCode·adsTxt textarea.
 *
 * 저장: **활성 탭 섹션만** PUT(updateSettings) — 탭마다 독립 저장(toTabDto). 백엔드는 보낸 키만
 * 갱신·검증하므로, 브랜드만 저장 시 빈 businessInfo(필수필드)로 422 나던 문제를 없앤다.
 * 422 fields("siteVerification[i].metaTag")는 해당 행 인라인 에러.
 *
 * M9: 브랜드·사업자 정보도 이 엔드포인트로 통합 저장(전용 엔드포인트 폐기). 이미지(로고·파비콘)는
 * base64 가 아니라 uploadImage(M6) 업로드 URL 로 저장한다(BrandTab 내부).
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AdminShell,
  Topbar,
  Skeleton,
  useToast,
  IconPlus,
  IconTrash,
  IconCheck,
  IconAlert,
} from "@/components/admin";
import { AdminApiError } from "@/lib/admin";
import {
  getSettings,
  updateSettings,
  type BrandingConfig,
  type BusinessInfoConfig,
  type SiteSettingsDto,
  type SiteVerificationEntry,
} from "@/lib/admin/settings";
import { BrandTab } from "./BrandTab";
import { BusinessTab } from "./BusinessTab";
import { MediaTab, type MediaConfig } from "./MediaTab";
import { CacheTab, type CacheConfigForm } from "./CacheTab";

type Tab =
  | "brand"
  | "business"
  | "verify"
  | "analytics"
  | "scripts"
  | "ads"
  | "robots"
  | "media"
  | "cache";

const TABS: { id: Tab; label: string }[] = [
  { id: "brand", label: "브랜드" },
  { id: "business", label: "사업자 정보" },
  { id: "verify", label: "소유 확인" },
  { id: "analytics", label: "애널리틱스" },
  { id: "scripts", label: "커스텀 스크립트" },
  { id: "ads", label: "광고" },
  { id: "robots", label: "robots.txt" },
  { id: "media", label: "미디어" },
  { id: "cache", label: "캐시" },
];

/** 브랜드 폼 기본값 — DTO 미설정 시. */
const DEFAULT_BRAND: BrandingConfig = {
  nameKo: "와우인포",
  nameEn: null,
  description: null,
  tagline: null,
  logoMode: "monogram",
  monogram: "W",
  logoUrl: null,
  faviconUrl: null,
  reviewNavEnabled: true,
  reviewNavLabel: "리뷰",
  socialLinks: null,
};

/** 사업자 폼 기본값 — DTO 미설정 시 빈 폼. */
const DEFAULT_BUSINESS: BusinessInfoConfig = {
  companyName: "",
  ceo: "",
  bizRegNo: "",
  mailOrderNo: null,
  address: "",
  email: "",
  phone: null,
  privacyOfficer: null,
};

const PROVIDER_OPTIONS = [
  "Google Search Console",
  "Naver 서치어드바이저",
  "Bing Webmaster",
  "기타 (직접 입력)",
];

/** 폼 내부 상태 — DTO 를 평탄화해 편집한다(null 은 빈 문자열/false 로 정규화). */
interface FormState {
  branding: BrandingConfig;
  business: BusinessInfoConfig;
  verification: SiteVerificationEntry[];
  ga4: string;
  clarity: string;
  excludeAdmin: boolean;
  headScripts: string;
  bodyScripts: string;
  adsenseCode: string;
  adsTxt: string;
  robotsTxt: string;
  mediaDefaultFormat: "webp" | "avif";
  postMaxAge: number;
  rankingMaxAge: number;
}

function toForm(dto: SiteSettingsDto): FormState {
  return {
    // 브랜드·사업자는 객체째 편집(미설정 시 기본값으로 초기화).
    branding: { ...DEFAULT_BRAND, ...(dto.branding ?? {}) },
    business: { ...DEFAULT_BUSINESS, ...(dto.businessInfo ?? {}) },
    verification: dto.siteVerification ?? [],
    ga4: dto.analytics?.ga4 ?? "",
    clarity: dto.analytics?.clarity ?? "",
    excludeAdmin: dto.analytics?.excludeAdmin ?? true,
    // head/body 스크립트 배열을 줄바꿈 2개로 합쳐 단일 textarea 로 편집.
    headScripts: (dto.headScripts ?? []).join("\n\n"),
    bodyScripts: (dto.bodyScripts ?? []).join("\n\n"),
    adsenseCode: dto.adsenseCode ?? "",
    adsTxt: dto.adsTxt ?? "",
    robotsTxt: dto.robotsTxt ?? "",
    mediaDefaultFormat: dto.mediaDefaultFormat ?? "webp",
    postMaxAge: dto.cacheConfig?.postMaxAge ?? 60,
    rankingMaxAge: dto.cacheConfig?.rankingMaxAge ?? 300,
  };
}

/** textarea 의 줄바꿈 2개 구분 텍스트 → 스니펫 배열(빈 항목 제거). */
function splitScripts(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 활성 탭 섹션만 담은 부분 DTO — 탭마다 독립 저장. 백엔드 PUT 은 보낸 키만 갱신·검증하므로,
 * 브랜드만 저장할 때 빈 businessInfo(필수필드)를 함께 보내 422 나던 문제를 없앤다.
 */
function toTabDto(form: FormState, tab: Tab): SiteSettingsDto {
  switch (tab) {
    case "brand":
      return {
        branding: {
          ...form.branding,
          nameKo: form.branding.nameKo.trim(),
          nameEn: form.branding.nameEn?.trim() || null,
          description: form.branding.description?.trim() || null,
          tagline: form.branding.tagline?.trim() || null,
          monogram: (form.branding.monogram ?? "").trim() || "W",
          // 모노그램 모드면 로고 URL 은 보존하되, 표시 모드만 결정(백엔드가 logoMode 로 분기).
        },
      };
    case "business":
      return {
        businessInfo: {
          ...form.business,
          companyName: form.business.companyName.trim(),
          ceo: form.business.ceo.trim(),
          bizRegNo: form.business.bizRegNo.trim(),
          address: form.business.address.trim(),
          email: form.business.email.trim(),
          mailOrderNo: form.business.mailOrderNo?.trim() || null,
          phone: form.business.phone?.trim() || null,
          privacyOfficer: form.business.privacyOfficer?.trim() || null,
        },
      };
    case "verify":
      return { siteVerification: form.verification };
    case "analytics":
      return {
        analytics: {
          ga4: form.ga4.trim() || null,
          clarity: form.clarity.trim() || null,
          excludeAdmin: form.excludeAdmin,
        },
      };
    case "scripts":
      return {
        headScripts: splitScripts(form.headScripts),
        bodyScripts: splitScripts(form.bodyScripts),
      };
    case "ads":
      return { adsenseCode: form.adsenseCode, adsTxt: form.adsTxt };
    case "robots":
      return { robotsTxt: form.robotsTxt };
    case "media":
      return { mediaDefaultFormat: form.mediaDefaultFormat };
    case "cache":
      return {
        cacheConfig: {
          postMaxAge: form.postMaxAge,
          rankingMaxAge: form.rankingMaxAge,
        },
      };
  }
}

export default function AdminSettingsPage() {
  const { toast } = useToast();

  const [tab, setTab] = useState<Tab>("brand");
  const [form, setForm] = useState<FormState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  // 행별 metaTag 검증 에러(인덱스 → 메시지).
  const [verifyErrors, setVerifyErrors] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const dto = await getSettings();
      setForm(toForm(dto));
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = (p: Partial<FormState>) =>
    setForm((cur) => (cur ? { ...cur, ...p } : cur));

  // ── 소유확인 반복행 ──
  const addRow = () =>
    patch({
      verification: [
        ...(form?.verification ?? []),
        { provider: PROVIDER_OPTIONS[0], metaTag: "" },
      ],
    });
  const updateRow = (i: number, p: Partial<SiteVerificationEntry>) => {
    if (!form) return;
    const next = form.verification.map((e, idx) =>
      idx === i ? { ...e, ...p } : e,
    );
    patch({ verification: next });
  };
  const removeRow = (i: number) => {
    if (!form) return;
    patch({ verification: form.verification.filter((_, idx) => idx !== i) });
    setVerifyErrors((cur) => {
      const next: Record<number, string> = {};
      // 제거 후 인덱스가 밀리므로 에러 맵도 재정렬.
      Object.entries(cur).forEach(([k, v]) => {
        const idx = Number(k);
        if (idx < i) next[idx] = v;
        else if (idx > i) next[idx - 1] = v;
      });
      return next;
    });
  };

  // ── 저장 (활성 탭만 — 탭별 독립 저장) ──
  const save = useCallback(async () => {
    if (!form) return;
    // M9.1: 사이트명(한국어)은 브랜드 탭 저장 시에만 필수.
    if (tab === "brand" && !form.branding.nameKo.trim()) {
      toast("사이트 이름(한국어)을 입력하세요", "err");
      return;
    }
    setSaving(true);
    setVerifyErrors({});
    try {
      // 활성 탭 섹션만 PUT(다른 탭 미저장 편집은 보존하기 위해 폼 전체를 재로드하지 않음).
      await updateSettings(toTabDto(form, tab));
      const label = TABS.find((t) => t.id === tab)?.label ?? "설정";
      toast(`${label} 설정을 저장했습니다`);
    } catch (err) {
      if (err instanceof AdminApiError && err.fields) {
        // fields 키: "siteVerification[i].metaTag" → 행 인덱스 추출.
        const rowErrs: Record<number, string> = {};
        let mapped = false;
        for (const [key, msg] of Object.entries(err.fields)) {
          const m = key.match(/siteVerification\[(\d+)\]/);
          if (m) {
            rowErrs[Number(m[1])] = msg;
            mapped = true;
          }
        }
        if (mapped) {
          setVerifyErrors(rowErrs);
          setTab("verify");
          toast("소유 확인 메타 태그를 확인해주세요", "err");
        } else {
          toast(err.message || "저장에 실패했습니다", "err");
        }
      } else {
        toast("저장에 실패했습니다", "err");
      }
    } finally {
      setSaving(false);
    }
  }, [form, tab, toast]);

  return (
    <AdminShell>
      <Topbar
        title="사이트 설정"
        actions={
          <button
            type="button"
            className="btn primary"
            onClick={() => void save()}
            disabled={saving || !form}
          >
            <IconCheck />
            이 탭 저장
          </button>
        }
      />
      <main className="page-body narrow">
        <div className="page-h">
          <h1>사이트 설정</h1>
          <p>
            브랜드(사이트명·로고·파비콘)·사업자 정보와 소유 확인·애널리틱스·스크립트·광고
            코드를 관리합니다.
          </p>
        </div>

        {form === null ? (
          loadError ? (
            <div className="card card-pad">
              <p className="muted" style={{ marginBottom: 12 }}>
                설정을 불러오지 못했습니다.
              </p>
              <button type="button" className="btn" onClick={() => void load()}>
                다시 시도
              </button>
            </div>
          ) : (
            <div className="card card-pad">
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} style={{ marginBottom: 14 }} />
              <Skeleton height={20} />
            </div>
          )
        ) : (
          <>
            <div className="tabs" role="tablist">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={`tab${tab === t.id ? " on" : ""}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* ① 브랜드 (M9.1) */}
            {tab === "brand" && (
              <BrandTab
                value={form.branding}
                onChange={(p) =>
                  patch({ branding: { ...form.branding, ...p } })
                }
              />
            )}

            {/* ② 사업자 정보 (M9.2) */}
            {tab === "business" && (
              <BusinessTab
                value={form.business}
                onChange={(p) =>
                  patch({ business: { ...form.business, ...p } })
                }
              />
            )}

            {/* ③ 소유 확인 */}
            {tab === "verify" && (
              <div className="card card-pad" style={{ maxWidth: 680 }}>
                <div
                  className="flex items-center"
                  style={{ justifyContent: "space-between", gap: 12, marginBottom: 16 }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      사이트 소유 확인
                    </div>
                    <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
                      검색엔진·웹마스터 도구의 확인 메타 태그를 등록합니다.
                    </div>
                  </div>
                  <button type="button" className="btn sm" onClick={addRow}>
                    <IconPlus />
                    항목 추가
                  </button>
                </div>

                {form.verification.length === 0 ? (
                  <p className="faint" style={{ fontSize: 13 }}>
                    등록된 항목이 없습니다. &quot;항목 추가&quot;로 메타 태그를 등록하세요.
                  </p>
                ) : (
                  form.verification.map((entry, i) => (
                    <div key={i} style={{ marginBottom: 8 }}>
                      <div className="rep-row" style={{ marginBottom: 0 }}>
                        <select
                          className="select kv-key"
                          value={
                            PROVIDER_OPTIONS.includes(entry.provider)
                              ? entry.provider
                              : PROVIDER_OPTIONS[PROVIDER_OPTIONS.length - 1]
                          }
                          onChange={(e) =>
                            updateRow(i, { provider: e.target.value })
                          }
                          aria-label="제공자"
                        >
                          {PROVIDER_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <input
                          className={`input mono${verifyErrors[i] ? " err" : ""}`}
                          style={{ fontSize: 12.5 }}
                          placeholder={'<meta name="..." content="..." />'}
                          value={entry.metaTag}
                          onChange={(e) =>
                            updateRow(i, { metaTag: e.target.value })
                          }
                          aria-label="메타 태그"
                        />
                        <button
                          type="button"
                          className="icon-btn sm bare"
                          title="삭제"
                          aria-label="항목 삭제"
                          onClick={() => removeRow(i)}
                        >
                          <IconTrash />
                        </button>
                      </div>
                      {verifyErrors[i] && (
                        <p className="err-msg" style={{ marginLeft: 158 }}>
                          {verifyErrors[i]}
                        </p>
                      )}
                    </div>
                  ))
                )}

                <p className="hint">
                  등록한 메타 태그는 공개 사이트의{" "}
                  <span className="mono">&lt;head&gt;</span>에 입력한 순서대로
                  자동 삽입됩니다. 단일 <span className="mono">&lt;meta&gt;</span>{" "}
                  태그만 허용됩니다.
                </p>
              </div>
            )}

            {/* ② 애널리틱스 */}
            {tab === "analytics" && (
              <div className="card card-pad" style={{ maxWidth: 620 }}>
                <div className="field">
                  <label className="label">GA4 측정 ID</label>
                  <input
                    className="input mono"
                    placeholder="G-XXXXXXXXXX"
                    value={form.ga4}
                    onChange={(e) => patch({ ga4: e.target.value })}
                    aria-label="GA4 측정 ID"
                  />
                </div>
                <div className="field">
                  <label className="label">Microsoft Clarity 프로젝트 ID</label>
                  <input
                    className="input mono"
                    placeholder="xxxxxxxxxx"
                    value={form.clarity}
                    onChange={(e) => patch({ clarity: e.target.value })}
                    aria-label="Clarity 프로젝트 ID"
                  />
                </div>
                <div
                  className="switch-row field"
                  style={{ marginTop: 4 }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                      관리자 트래픽 제외
                    </div>
                    <div className="faint" style={{ fontSize: 12 }}>
                      운영자 접속은 통계에서 제외합니다.
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`switch${form.excludeAdmin ? " on" : ""}`}
                    role="switch"
                    aria-checked={form.excludeAdmin}
                    aria-label="관리자 트래픽 제외"
                    onClick={() => patch({ excludeAdmin: !form.excludeAdmin })}
                  />
                </div>
              </div>
            )}

            {/* ③ 커스텀 스크립트 */}
            {tab === "scripts" && (
              <div className="card card-pad" style={{ maxWidth: 720 }}>
                <div className="alert warn">
                  <IconAlert />
                  삽입한 스크립트는 모든 공개 페이지에서 실행됩니다. 신뢰할 수
                  있는 코드만 입력하세요.
                </div>
                <div className="field">
                  <label className="label">&lt;head&gt; 스크립트</label>
                  <textarea
                    className="textarea code-area"
                    placeholder="<!-- head에 삽입될 코드. 여러 스니펫은 빈 줄로 구분 -->"
                    value={form.headScripts}
                    onChange={(e) => patch({ headScripts: e.target.value })}
                    aria-label="head 스크립트"
                  />
                </div>
                <div className="field">
                  <label className="label">
                    &lt;body&gt; 종료 직전 스크립트
                  </label>
                  <textarea
                    className="textarea code-area"
                    placeholder="<!-- body 끝에 삽입될 코드. 여러 스니펫은 빈 줄로 구분 -->"
                    value={form.bodyScripts}
                    onChange={(e) => patch({ bodyScripts: e.target.value })}
                    aria-label="body 스크립트"
                  />
                </div>
                <p className="hint">
                  여러 스니펫을 넣으려면 <b>빈 줄</b>로 구분하세요. 각 블록이
                  개별 항목으로 저장됩니다.
                </p>
              </div>
            )}

            {/* ⑦ 미디어 (M11) */}
            {tab === "media" && (
              <MediaTab
                value={{ mediaDefaultFormat: form.mediaDefaultFormat }}
                onChange={(p) => patch(p)}
              />
            )}

            {tab === "cache" && (
              <CacheTab
                value={{
                  postMaxAge: form.postMaxAge,
                  rankingMaxAge: form.rankingMaxAge,
                }}
                onChange={(p) => patch(p)}
              />
            )}

            {/* ④ 광고 */}
            {tab === "ads" && (
              <div className="card card-pad" style={{ maxWidth: 720 }}>
                <div className="field">
                  <label className="label">AdSense 코드</label>
                  <textarea
                    className="textarea code-area"
                    placeholder='<script async src="https://pagead2.googlesyndication.com/...">'
                    value={form.adsenseCode}
                    onChange={(e) => patch({ adsenseCode: e.target.value })}
                    aria-label="AdSense 코드"
                  />
                </div>
                <div className="field">
                  <label className="label">ads.txt 내용</label>
                  <textarea
                    className="textarea code-area"
                    style={{ minHeight: 90 }}
                    placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
                    value={form.adsTxt}
                    onChange={(e) => patch({ adsTxt: e.target.value })}
                    aria-label="ads.txt 내용"
                  />
                </div>
                <p className="hint">
                  <span className="mono">ads.txt</span>는{" "}
                  <span className="mono">/ads.txt</span>로 자동 서빙됩니다.
                </p>
              </div>
            )}

            {/* robots.txt */}
            {tab === "robots" && (
              <div className="card card-pad" style={{ maxWidth: 720 }}>
                <div className="alert warn">
                  <IconAlert />
                  robots.txt 는 검색엔진 크롤링 정책을 직접 제어합니다. 잘못 작성하면
                  검색 노출에 영향을 줄 수 있으니 주의하세요.
                </div>
                <div className="field">
                  <label className="label">robots.txt 내용</label>
                  <textarea
                    className="textarea code-area"
                    style={{ minHeight: 180 }}
                    placeholder={
                      "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /search"
                    }
                    value={form.robotsTxt}
                    onChange={(e) => patch({ robotsTxt: e.target.value })}
                    aria-label="robots.txt 내용"
                  />
                </div>
                {/^\s*disallow:\s*\/\s*$/im.test(form.robotsTxt) && (
                  <div className="alert err">
                    <IconAlert />
                    <span>
                      <b>Disallow: /</b> 는 사이트 <b>전체</b>를 검색에서 제외합니다.
                      의도한 것이 아니라면 차단할 경로를 구체적으로 지정하세요.
                    </span>
                  </div>
                )}
                <p className="hint">
                  <span className="mono">robots.txt</span>는{" "}
                  <span className="mono">/robots.txt</span>로 자동 서빙됩니다. 비워두면
                  기본 규칙(<span className="mono">/admin</span>·
                  <span className="mono">/api/</span>·
                  <span className="mono">/search</span> 차단)이 적용됩니다.{" "}
                  <span className="mono">Sitemap</span> 줄을 생략하면 자동으로
                  추가됩니다.
                </p>
              </div>
            )}
          </>
        )}
      </main>
    </AdminShell>
  );
}
