# 프론트엔드 Tailwind 스코프 전략 (admin 한정 · preflight 격리)

> 결정 시점: M0(T0.3) · 본격 적용: M6(T6.15)
> 상위: [`spec/screen-spec.md`](./spec/screen-spec.md) §1·§5, [`base_concept.md`](./base_concept.md) 3장·12.1

## 배경

- **공개 영역**(`app/(public)/**`)은 레퍼런스 `assets/style.css`(oklch 토큰 체계)를 그대로 이식한다 → **Tailwind 미도입**.
- **관리자 영역**(`app/(admin)/admin/**`)만 Tailwind + shadcn/ui 를 쓴다.
- 문제: Tailwind 의 **preflight**(전역 base 리셋)와 유틸리티가 공개 `globals.css` 토큰·타이포를 오염시키면 안 된다. 한 Next 앱 안에서 두 CSS 체계를 공존시켜야 한다.

## 결정 — admin 한정 스코프 + preflight 격리

1. **CSS 진입점 분리**
   - 공개: `app/globals.css` (루트 `app/layout.tsx`에서 import) — Tailwind 미포함.
   - 관리자: `app/(admin)/admin.css` (관리자 레이아웃 `app/(admin)/layout.tsx`에서만 import) — Tailwind 지시문 포함.

2. **preflight 비활성화**
   - Tailwind v4 기준 `@import "tailwindcss";` 대신 **preflight를 빼고** 필요한 레이어만 가져온다:
     ```css
     /* app/(admin)/admin.css */
     @layer theme, base, components, utilities;
     @import "tailwindcss/theme.css" layer(theme);
     @import "tailwindcss/utilities.css" layer(utilities);
     /* preflight(=base 전역 리셋)는 의도적으로 import 하지 않음 */
     ```
   - 전역 리셋이 필요하면 `.admin-root` 하위로 한정한 **스코프드 리셋**을 직접 작성한다.

3. **콘텐츠 스캔 범위 제한**
   - Tailwind content/source 글롭을 `app/(admin)/**`, `components/admin/**` 로 한정 → 공개 컴포넌트 클래스가 유틸리티로 끌려오지 않게.

4. **루트 클래스 가드**
   - 관리자 레이아웃 최상위에 `className="admin-root"` 부여. 어드민 전용 base/컴포넌트 스타일은 모두 `.admin-root` 하위에서만 적용.

5. **어드민 독립 테마**
   - 어드민 다크/라이트는 공개 테마(`data-theme`)와 **분리**된 localStorage 키로 관리(레퍼런스 `admin.js` 패턴, T6.15).

## M6 셋업 시 체크

- [ ] 공개 페이지 뷰소스에 Tailwind preflight 리셋이 새지 않음
- [ ] 어드민 페이지에서 shadcn/ui 컴포넌트 정상 렌더
- [ ] 공개 `globals.css` oklch 토큰이 어드민 유틸리티와 충돌하지 않음
- [ ] Tailwind 빌드 산출물에 공개 컴포넌트 클래스 미포함(content 글롭 한정 확인)
