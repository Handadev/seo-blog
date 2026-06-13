/*
 * 어드민 테마 FOUC 방지 스크립트 (M6 — T6.15).
 *
 * first paint 전에 localStorage 'admin-theme' 를 읽어 .admin-root 의
 * data-admin-theme 속성을 설정한다(공개 'ctd-theme'/html[data-theme] 와 분리).
 * 레이아웃이 .admin-root 를 서버 렌더하므로, 이 스크립트는 그 직후 즉시 실행되어
 * 깜빡임 없이 다크/라이트를 확정한다. 잘못된 값/접근불가 시 light 폴백.
 */
export function AdminThemeScript() {
  const code = `(function(){try{var t=localStorage.getItem('admin-theme');if(t!=='dark'&&t!=='light')t='light';var el=document.querySelector('.admin-root');if(el)el.setAttribute('data-admin-theme',t);}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
