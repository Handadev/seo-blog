/*
 * 공개 홈 임시 페이지 (M0 스캐폴딩).
 * M3(T3.6)에서 GET /api/home-layout 블록 렌더러로 교체된다.
 */
export default function HomePage() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 24px" }}>
      <h1>와우인포</h1>
      <p>공개 영역 스캐폴딩(M0). 화면 이식은 M3에서 진행됩니다.</p>
      <p>
        <a href="/admin">→ 관리자 영역</a>
      </p>
    </main>
  );
}
