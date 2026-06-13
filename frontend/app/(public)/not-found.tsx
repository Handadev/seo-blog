/*
 * 공개 영역 404 (screen-spec §6.3 — 전용 404: 추천 글 · 검색 링크).
 *
 * notFound() 호출(없는 slug·DRAFT 등) 시 렌더. 추천 글은 인기 랭킹 ISR 서버 렌더.
 * 백엔드 중지 시에도 랭킹 fetch 실패는 안내 문구만 남기고 페이지 자체는 정상 렌더.
 */
import Link from "next/link";
import { getRanking } from "@/lib/api";
import type { PostSummary } from "@/lib/types";
import { PostCard, SectionHead } from "@/components/public";

export default async function NotFound() {
  let recommended: PostSummary[] = [];
  try {
    const res = await getRanking({ limit: 4 });
    recommended = res.content;
  } catch {
    // 랭킹 조회 실패 — 추천 섹션 생략, 404 안내만 노출.
  }

  return (
    <main className="wrap" style={{ paddingBlock: "60px 80px", maxWidth: 760 }}>
      <div style={{ textAlign: "center", marginBottom: 44 }}>
        <p
          style={{
            fontSize: 64,
            fontWeight: 800,
            letterSpacing: "-0.04em",
            color: "var(--accent-strong)",
            margin: 0,
            lineHeight: 1,
          }}
        >
          404
        </p>
        <h1 style={{ fontSize: 24, margin: "18px 0 8px" }}>
          페이지를 찾을 수 없습니다
        </h1>
        <p style={{ color: "var(--text-muted)", margin: 0 }}>
          요청하신 글이 삭제되었거나 주소가 변경되었을 수 있어요.
        </p>
        <div
          style={{
            display: "flex",
            gap: 10,
            justifyContent: "center",
            marginTop: 22,
            flexWrap: "wrap",
          }}
        >
          <Link className="btn" href="/">
            홈으로
          </Link>
          <Link className="btn ghost" href="/search">
            검색하기
          </Link>
        </div>
      </div>

      {recommended.length > 0 && (
        <>
          <SectionHead title="이런 글은 어때요?" />
          <div className="feed">
            {recommended.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
