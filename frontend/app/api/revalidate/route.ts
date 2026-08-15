import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

/**
 * 백엔드 → Next.js on-demand 캐시 무효화 수신부 (seo-rendering §6.2 ①, api-spec §6.1).
 *
 * 백엔드(WebFlux)가 글 발행/수정/삭제·테마/설정 저장 성공 시 시크릿 토큰 헤더와 함께 POST 한다.
 * body 의 tags/paths 를 각각 revalidateTag / revalidatePath 로 정밀 무효화하고, layout=true 면
 * 루트 레이아웃 단위 전체 무효화(revalidatePath('/', 'layout'))를 수행한다.
 *
 * 보안: REVALIDATE_SECRET 토큰 검증(헤더 X-Revalidate-Secret) — 불일치/누락 시 401. 내부망 전용(I-9):
 * nginx 가 외부 /api/* 를 전부 WebFlux 로 라우팅하므로 본 웹훅은 backend→frontend:3000 내부 호출만
 * 받는다(시크릿 토큰과 이중 방어). 동적 처리(no 캐시).
 */
export const dynamic = "force-dynamic";

/** lib/api.ts 의 fetch 태그 규약 — 허용 태그 화이트리스트(seo-rendering §6.1). */
const KNOWN_TAG_PREFIXES = ["posts", "post:", "category:", "tag:", "home-layout", "theme"];

/**
 * 사이트맵·피드 route(M29 분할) — `layout=true` 전역 무효화에 함께 태운다.
 *
 * 이들은 루트 레이아웃 하위 페이지가 아니라 **독립 route handler** 라
 * `revalidatePath('/', 'layout')` 이 닿지 않는다. 재배포 시 백엔드가 아직 안 뜬 상태로
 * 빌드타임 프리렌더되면 **빈 sitemap 이 캐시에 고착**되는데(운영 redeploy 워밍업이
 * `{layout:true}` 를 호출하는 시점에 함께 만료시켜야 한다), 그 구멍을 막는 목적이다.
 * 글 발행 경로는 `posts` 태그 무효화가 이미 커버한다(sitemap fetch 가 같은 태그를 쓴다).
 */
const GLOBAL_FEED_PATHS = [
  "/sitemap.xml",
  "/page-sitemap.xml",
  "/post-sitemap.xml",
  "/category-sitemap.xml",
  "/tag-sitemap.xml",
  "/news-sitemap.xml",
  "/rss.xml",
];

interface RevalidateBody {
  tags?: string[];
  paths?: string[];
  layout?: boolean;
}

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET ?? "";
  const provided = request.headers.get("x-revalidate-secret") ?? "";

  // 시크릿 미설정(빈 값) 또는 불일치 → 401. 빈 시크릿으로의 우회를 막기 위해 미설정도 거부.
  if (!secret || provided !== secret) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "invalid revalidate secret" } },
      { status: 401 },
    );
  }

  let body: RevalidateBody;
  try {
    body = (await request.json()) as RevalidateBody;
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "invalid json body" } },
      { status: 400 },
    );
  }

  const revalidatedTags: string[] = [];
  const revalidatedPaths: string[] = [];

  // 태그 무효화 — 화이트리스트 접두로만 허용(임의 태그 무효화 차단). Next 16 은 profile 인자 필수:
  // 'max' = stale-while-revalidate(권장) — 옛 콘텐츠를 즉시 stale 처리하고 백그라운드 갱신.
  for (const tag of body.tags ?? []) {
    if (typeof tag === "string" && KNOWN_TAG_PREFIXES.some((p) => tag === p || tag.startsWith(p))) {
      revalidateTag(tag, "max");
      revalidatedTags.push(tag);
    }
  }

  // 경로 무효화 — '/' 로 시작하는 내부 경로만.
  for (const path of body.paths ?? []) {
    if (typeof path === "string" && path.startsWith("/")) {
      revalidatePath(path);
      revalidatedPaths.push(path);
    }
  }

  // 전역 무효화 — 테마/설정 저장 등 전 페이지 토큰 영향. 루트 레이아웃 단위 재검증 +
  // 레이아웃이 닿지 않는 사이트맵·피드 route 를 함께 만료(GLOBAL_FEED_PATHS 주석).
  if (body.layout) {
    revalidatePath("/", "layout");
    revalidatedPaths.push("/(layout)");
    for (const path of GLOBAL_FEED_PATHS) {
      revalidatePath(path);
      revalidatedPaths.push(path);
    }
  }

  return NextResponse.json({
    revalidated: true,
    now: Date.now(),
    tags: revalidatedTags,
    paths: revalidatedPaths,
  });
}
