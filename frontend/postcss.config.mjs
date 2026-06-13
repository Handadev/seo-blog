/*
 * PostCSS — Tailwind v4 (admin 한정 스코프, T6.15).
 *
 * @tailwindcss/postcss 는 Tailwind 지시문(@import "tailwindcss/..." / @source /
 * @theme)이 있는 CSS 파일만 변환한다. 공개 app/globals.css 는 어떤 지시문도
 * 포함하지 않으므로 이 플러그인의 영향을 받지 않는다(공개 영역 무오염).
 * preflight 격리·content 스캔 제한은 app/(admin)/admin.css 에서 처리한다
 * (doc/frontend-tailwind-scope.md).
 */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
