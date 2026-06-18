/*
 * 캐시 설정 탭 — 콘텐츠(장기)·인기순위(단기) 캐시 TTL.
 *
 * 저장: 부모(settings/page.tsx)가 PUT /api/admin/settings(cache_config 키)로 보낸다(부분 갱신).
 * 이 값은 ① 엣지/브라우저 Cache-Control max-age(Cloudflare·CDN), ② 프론트 인기순위 섬의 갱신 주기를
 * 제어한다. 글 등록·수정·삭제 시엔 on-demand 무효화가 즉시 반영하므로, 이 TTL 은 "무효화 누락 대비
 * 안전망 + 인기순위 갱신 주기"로 동작한다(콘텐츠를 길게 잡아도 글 변경은 바로 반영).
 *
 * 범위: postMaxAge 60~604800초(1분~7일), rankingMaxAge 10~3600초(10초~1시간) — 백엔드 검증과 일치.
 */
"use client";

/** 캐시 폼 상태 — 부모 FormState 의 postMaxAge·rankingMaxAge 와 1:1. */
export interface CacheConfigForm {
  postMaxAge: number;
  rankingMaxAge: number;
}

interface CacheTabProps {
  value: CacheConfigForm;
  onChange: (patch: Partial<CacheConfigForm>) => void;
}

const POST_MIN = 60;
const POST_MAX = 604800;
const RANKING_MIN = 10;
const RANKING_MAX = 3600;

/** 입력 → 정수 클램프(빈/비정상 입력은 기존 값 유지). */
function toInt(raw: string, min: number, max: number, fallback: number): number {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function CacheTab({ value, onChange }: CacheTabProps) {
  return (
    <div className="card card-pad" style={{ maxWidth: 560 }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>캐시</div>
        <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
          콘텐츠는 길게, 인기순위는 짧게 캐시합니다. 글을 등록·수정·삭제하면 즉시 반영되므로
          콘텐츠 캐시를 길게 잡아도 됩니다. 인기순위(조회수)는 트래픽으로 변하므로 짧게 두세요.
        </div>
      </div>

      <div className="field">
        <label className="label" htmlFor="cache-post-maxage">
          콘텐츠 캐시(초)
        </label>
        <input
          id="cache-post-maxage"
          className="input mono"
          type="number"
          min={POST_MIN}
          max={POST_MAX}
          step={60}
          value={value.postMaxAge}
          onChange={(e) =>
            onChange({ postMaxAge: toInt(e.target.value, POST_MIN, POST_MAX, value.postMaxAge) })
          }
          aria-label="콘텐츠 캐시(초)"
        />
        <p className="hint">
          글·목록·카테고리·태그 등. {POST_MIN}~{POST_MAX}초(예: 3600 = 1시간). 엣지/브라우저
          Cache-Control 에 적용됩니다. 글 변경은 on-demand 로 즉시 반영됩니다.
        </p>
      </div>

      <div className="field">
        <label className="label" htmlFor="cache-ranking-maxage">
          인기순위 캐시(초)
        </label>
        <input
          id="cache-ranking-maxage"
          className="input mono"
          type="number"
          min={RANKING_MIN}
          max={RANKING_MAX}
          step={10}
          value={value.rankingMaxAge}
          onChange={(e) =>
            onChange({
              rankingMaxAge: toInt(e.target.value, RANKING_MIN, RANKING_MAX, value.rankingMaxAge),
            })
          }
          aria-label="인기순위 캐시(초)"
        />
        <p className="hint">
          &lsquo;많이 본&rsquo;·인기 랭킹. {RANKING_MIN}~{RANKING_MAX}초(예: 300 = 5분). 인기순위
          위젯의 갱신 주기로도 쓰입니다.
        </p>
      </div>
    </div>
  );
}
