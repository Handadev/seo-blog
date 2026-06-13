/*
 * 관리자 대시보드 (M6 — T6.18). screen-spec §5.2, 레퍼런스 admin/dashboard.html.
 *
 * 누적 통계 카드 4종(총 글·발행·임시·총 조회수 — postsApi.dashboardStats()) +
 * 최근 글 테이블(listPosts sort:latest) + 임시저장 리스트(status:DRAFT) +
 * "새 글 작성" CTA. 빈 상태는 EmptyState.
 *
 * X-21(주간 delta·TOP5)은 백엔드 미구현이라 카드 보조줄은 누적 파생값만 표기한다.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AdminShell,
  Topbar,
  Table,
  EmptyState,
  Skeleton,
  StatusBadge,
  TypeBadge,
  useAuth,
  IconPlus,
  IconFile,
  IconCheck,
  IconEye,
  IconFileText,
} from "@/components/admin";
import { IconClock } from "@/components/admin/dashboard/icons";
import { postsApi } from "@/lib/admin";
import type { AdminPostSummary, DashboardStats } from "@/lib/admin";
import { fmtDate, fmtNum } from "@/components/admin/dashboard/format";
import { DraftRow } from "@/components/admin/dashboard/DraftRow";
import { StatCard } from "@/components/admin/dashboard/StatCard";

export default function AdminDashboardPage() {
  const { user, status } = useAuth();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recent, setRecent] = useState<AdminPostSummary[] | null>(null);
  const [drafts, setDrafts] = useState<AdminPostSummary[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [s, r, d] = await Promise.all([
        postsApi.dashboardStats(),
        postsApi.listPosts({ sort: "latest", size: 5 }),
        postsApi.listPosts({ status: "DRAFT", sort: "latest", size: 5 }),
      ]);
      setStats(s);
      setRecent(r.content);
      setDrafts(d.content);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const greeting =
    status === "loading"
      ? "현황을 불러오는 중…"
      : user
        ? `${user.displayName}님, 오늘 와우인포의 현황을 한눈에 확인하세요.`
        : "오늘 와우인포의 현황을 한눈에 확인하세요.";

  return (
    <AdminShell>
      <Topbar
        title="대시보드"
        actions={
          <Link className="btn primary" href="/admin/posts/new">
            <IconPlus />새 글 작성
          </Link>
        }
      />
      <main className="page-body">
        <div className="page-h">
          <h1>
            안녕하세요{user ? `, ${user.displayName}님` : ""} 👋
          </h1>
          <p>{greeting}</p>
        </div>

        {error && (
          <div className="card card-pad" style={{ marginBottom: 22 }}>
            <p className="muted" style={{ margin: 0 }}>
              현황을 불러오지 못했습니다.{" "}
              <button type="button" className="btn ghost" onClick={() => void load()}>
                다시 시도
              </button>
            </p>
          </div>
        )}

        {/* 통계 카드 */}
        <div className="stat-grid">
          <StatCard
            icon={<IconFile />}
            label="총 글 수"
            value={stats?.posts}
          />
          <StatCard
            icon={<IconCheck />}
            iconColor="var(--ok)"
            label="발행"
            value={stats?.published}
            sub={
              stats && stats.posts > 0
                ? `전체의 ${Math.round((stats.published / stats.posts) * 1000) / 10}%`
                : undefined
            }
          />
          <StatCard
            icon={<IconClock />}
            label="임시저장"
            value={stats?.drafts}
            sub="작업 대기 중"
          />
          <StatCard
            icon={<IconEye />}
            label="총 조회수"
            value={stats?.totalViews}
          />
        </div>

        {/* 최근 글 + 임시저장 */}
        <div className="grid-2-1" style={{ marginTop: 22 }}>
          <section className="card">
            <div className="card-head">
              <h3>최근 글</h3>
              <Link className="more" href="/admin/posts">
                전체 보기 →
              </Link>
            </div>
            {recent === null ? (
              <div className="card-pad">
                <Skeleton height={18} style={{ marginBottom: 12 }} />
                <Skeleton height={18} style={{ marginBottom: 12 }} />
                <Skeleton height={18} />
              </div>
            ) : recent.length === 0 ? (
              <EmptyState
                icon={<IconFileText />}
                title="아직 작성된 글이 없습니다"
                description="첫 글을 작성해보세요."
                action={
                  <Link className="btn primary" href="/admin/posts/new">
                    <IconPlus />새 글 작성
                  </Link>
                }
              />
            ) : (
              <Table
                columns={[
                  { key: "title", label: "제목" },
                  { key: "status", label: "상태" },
                  { key: "views", label: "조회수", numeric: true },
                  { key: "date", label: "날짜" },
                ]}
              >
                {recent.map((p) => (
                  <tr key={p.id}>
                    <td className="title-cell">
                      <Link href={`/admin/posts/${p.id}/edit`}>{p.title}</Link>
                      <div className="sub" style={{ marginTop: 4 }}>
                        <TypeBadge type={p.type} /> · {p.category.name}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="num-col tnum">
                      {p.status === "PUBLISHED" ? fmtNum(p.viewCount) : "—"}
                    </td>
                    <td className="faint">{fmtDate(p.publishedAt ?? p.updatedAt)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h3>작업 중 · 임시저장</h3>
            </div>
            <div
              className="card-pad"
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              {drafts === null ? (
                <>
                  <Skeleton height={44} />
                  <Skeleton height={44} />
                </>
              ) : drafts.length === 0 ? (
                <p className="muted" style={{ margin: "8px 0", fontSize: 13.5 }}>
                  임시저장된 글이 없습니다.
                </p>
              ) : (
                <>
                  {drafts.map((d) => (
                    <DraftRow key={d.id} post={d} />
                  ))}
                  <Link
                    className="btn block"
                    href="/admin/posts?status=DRAFT"
                    style={{ marginTop: 2 }}
                  >
                    이어서 작성 →
                  </Link>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </AdminShell>
  );
}
