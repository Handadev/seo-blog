/*
 * 공개 영역 레이아웃 (Tailwind 미도입 — style.css 이식 예정).
 * M3(T3.3)에서 site-header / cat-bar / site-footer / 광고 슬롯이 채워진다.
 */
export default function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <>{children}</>;
}
