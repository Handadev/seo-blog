/*
 * 관리자 임시 페이지 (M0 스캐폴딩).
 * M6(T6.15~)에서 shadcn/ui + Tailwind(admin 한정 스코프) 셸·로그인·에디터로 교체된다.
 * 미들웨어 가드(T6.16)·정밀 인가도 M6.
 */
import Link from "next/link";

export default function AdminHomePage() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 24px" }}>
      <h1>관리자</h1>
      <p>관리자 영역 스캐폴딩(M0). 인증·에디터는 M6에서 진행됩니다.</p>
      <p>
        <Link href="/">← 공개 영역</Link>
      </p>
    </main>
  );
}
