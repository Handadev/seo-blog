/*
 * 빈 상태 안내 (screen-spec §4.1 — 발행글 0건).
 *
 * 블록이 표시할 글이 없을 때 자리만 채우는 안내. globals.css 에 .empty 클래스가 없어
 * 인라인 스타일로 토큰(--text-muted/--border)만 사용한다.
 */
export function EmptyState({
  message = "아직 게시된 글이 없습니다",
}: {
  message?: string;
}) {
  return (
    <div
      style={{
        padding: "40px 20px",
        textAlign: "center",
        color: "var(--text-muted)",
        border: "1px dashed var(--border)",
        borderRadius: "var(--radius)",
        fontSize: 15,
      }}
    >
      {message}
    </div>
  );
}
