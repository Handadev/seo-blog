/* =========================================================
   와우인포 — 브랜드 코어 (사이트명 / 로고 / 파비콘)
   설정값은 localStorage('wow-branding')에 저장되며, 모든
   공개·관리자 페이지가 로드 시 이 값을 읽어 브랜드에 반영한다.
   ========================================================= */
(function () {
  var BKEY = 'wow-branding';
  var DEF = { nameKo: '와우인포', nameEn: 'WowInfo', monogram: 'W', logoMode: 'monogram', logoImage: '', favicon: '' };
  function hasSaved() { try { return !!localStorage.getItem(BKEY); } catch (e) { return false; } }
  function cfg() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(BKEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } }

  function rrect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function markColors() {
    var bg = 'rgb(232,130,14)', fg = '#fff';
    var el = document.querySelector('.mark');
    if (el) {
      var cs = getComputedStyle(el);
      if (cs.backgroundColor && !/rgba?\(0, ?0, ?0, ?0\)|transparent/.test(cs.backgroundColor)) bg = cs.backgroundColor;
      if (cs.color) fg = cs.color;
    }
    return { bg: bg, fg: fg };
  }
  function genFavicon(c, size) {
    c = c || cfg(); size = size || 128;
    var cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    var ctx = cv.getContext('2d'); var col = markColors();
    rrect(ctx, 0, 0, size, size, size * 0.22); ctx.fillStyle = col.bg; ctx.fill();
    var txt = (c.monogram || 'W').slice(0, 2);
    var fs = Math.round(size * (txt.length > 1 ? 0.46 : 0.62));
    ctx.fillStyle = col.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fs + 'px "Pretendard Variable", Pretendard, system-ui, sans-serif';
    ctx.fillText(txt, size / 2, size * 0.55);
    return cv.toDataURL('image/png');
  }
  function setFavicon(href) {
    if (!href) return;
    var links = document.querySelectorAll('link[rel~="icon"]');
    if (!links.length) {
      var l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); links = [l];
    }
    links.forEach(function (l) { l.href = href; });
  }
  function applyBranding() {
    var c = cfg();
    var nameCustom = (c.nameKo !== DEF.nameKo) || (!!c.nameEn && c.nameEn !== DEF.nameEn);
    if (nameCustom) {
      var lang = document.documentElement.getAttribute('lang') || 'ko';
      document.querySelectorAll('.brand .name, .footer-brand .name, .sb-brand .name').forEach(function (el) {
        if (el.hasAttribute('data-ko')) { el.setAttribute('data-ko', c.nameKo); el.setAttribute('data-en', c.nameEn || c.nameKo); }
        el.textContent = (lang === 'en' ? (c.nameEn || c.nameKo) : c.nameKo);
      });
      document.querySelectorAll('.login-brand .ttl').forEach(function (el) { el.textContent = c.nameKo + ' Admin'; });
      if (document.title) {
        document.title = document.title.split('와우인포').join(c.nameKo).split('WowInfo').join(c.nameEn || c.nameKo);
      }
    }
    document.querySelectorAll('.mark').forEach(function (el) {
      if (c.logoMode === 'image' && c.logoImage) {
        el.classList.add('has-img'); el.innerHTML = '<img alt="logo" src="' + c.logoImage + '">';
      } else {
        el.classList.remove('has-img'); el.textContent = c.monogram || 'W';
      }
    });
    setFavicon(c.favicon || genFavicon(c));
  }
  window.wowBrandConfig = cfg;
  window.wowGenFavicon = genFavicon;
  window.applyBranding = applyBranding;
  if (document.readyState !== 'loading') applyBranding();
  else document.addEventListener('DOMContentLoaded', applyBranding);
})();

/* 와우인포 Admin — shared interactions */
(function () {
  'use strict';

  /* ---------- Theme ---------- */
  const THEME_KEY = 'wowadmin-theme';
  function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); }
  try { applyTheme(localStorage.getItem(THEME_KEY) || 'light'); } catch (e) {}
  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(cur);
    try { localStorage.setItem(THEME_KEY, cur); } catch (e) {}
  }

  /* ---------- Sidebar collapse ---------- */
  const SB_KEY = 'wowadmin-sb-collapsed';
  function applySidebar() {
    const app = document.querySelector('.app');
    if (!app) return;
    let c = false;
    try { c = localStorage.getItem(SB_KEY) === '1'; } catch (e) {}
    app.classList.toggle('collapsed', c);
  }
  function toggleSidebar() {
    const app = document.querySelector('.app');
    if (!app) return;
    const c = !app.classList.contains('collapsed');
    app.classList.toggle('collapsed', c);
    try { localStorage.setItem(SB_KEY, c ? '1' : '0'); } catch (e) {}
  }

  /* ---------- Toast ---------- */
  function ensureStack() {
    let s = document.querySelector('.toast-stack');
    if (!s) { s = document.createElement('div'); s.className = 'toast-stack'; document.body.appendChild(s); }
    return s;
  }
  const ICONS = {
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg>',
    err: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>'
  };
  function toast(msg, type) {
    type = type || 'ok';
    const stack = ensureStack();
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = '<span class="ic">' + (ICONS[type] || ICONS.ok) + '</span><span>' + msg + '</span><span class="close">✕</span>';
    stack.appendChild(el);
    const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 220); };
    el.querySelector('.close').addEventListener('click', kill);
    setTimeout(kill, 3200);
  }
  window.toast = toast;

  /* ---------- Modal ---------- */
  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add('open');
  }
  function closeModal(el) {
    const ov = el.closest ? el.closest('.overlay') : el;
    if (ov) ov.classList.remove('open');
  }
  window.openModal = openModal;
  window.closeModal = closeModal;

  /* ---------- Dropdown menus ---------- */
  let openMenu = null;
  function closeAnyMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
  function spawnMenu(anchor, tplId) {
    closeAnyMenu();
    const tpl = document.getElementById(tplId);
    if (!tpl) return;
    const menu = tpl.content ? tpl.content.firstElementChild.cloneNode(true) : tpl.firstElementChild.cloneNode(true);
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let left = r.right - mw, top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = r.top - mh - 6;
    if (left < 8) left = 8;
    menu.style.position = 'fixed';
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    openMenu = menu;
    menu.addEventListener('click', (e) => {
      const item = e.target.closest('.menu-item');
      if (!item) return;
      const act = item.getAttribute('data-act');
      if (act === 'delete') { const dm = document.getElementById('delete-modal'); if (dm) dm.classList.add('open'); }
      else if (act) toast(item.textContent.trim() + ' — 데모 동작', 'ok');
      closeAnyMenu();
    });
  }

  /* ---------- Char counter ---------- */
  function bindCounters() {
    document.querySelectorAll('[data-count]').forEach((inp) => {
      const target = document.querySelector(inp.getAttribute('data-count'));
      const max = inp.getAttribute('maxlength');
      const upd = () => { if (target) target.textContent = inp.value.length + (max ? '/' + max : ''); };
      inp.addEventListener('input', upd); upd();
    });
  }

  /* ---------- OTP inputs ---------- */
  function bindOTP() {
    document.querySelectorAll('.otp-inputs').forEach((grp) => {
      const boxes = [...grp.querySelectorAll('.otp-box')];
      boxes.forEach((b, i) => {
        b.addEventListener('input', () => {
          b.value = b.value.replace(/\D/g, '').slice(0, 1);
          if (b.value && i < boxes.length - 1) boxes[i + 1].focus();
        });
        b.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !b.value && i > 0) boxes[i - 1].focus();
        });
        b.addEventListener('paste', (e) => {
          e.preventDefault();
          const txt = (e.clipboardData.getData('text') || '').replace(/\D/g, '');
          boxes.forEach((bb, k) => { bb.value = txt[k] || ''; });
          const last = Math.min(txt.length, boxes.length) - 1;
          if (last >= 0) boxes[last].focus();
        });
      });
    });
  }

  /* ---------- Tag input ---------- */
  function bindTagInputs() {
    document.querySelectorAll('.tag-input').forEach((wrap) => {
      const input = wrap.querySelector('input');
      if (!input) return;
      input.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ',') && input.value.trim()) {
          e.preventDefault();
          const v = input.value.trim().replace(/^#/, '');
          const pill = document.createElement('span');
          pill.className = 'tag-pill';
          pill.innerHTML = '#' + v + '<span class="x">✕</span>';
          wrap.insertBefore(pill, input);
          input.value = '';
        } else if (e.key === 'Backspace' && !input.value) {
          const pills = wrap.querySelectorAll('.tag-pill');
          if (pills.length) pills[pills.length - 1].remove();
        }
      });
      wrap.addEventListener('click', (e) => {
        if (e.target.classList.contains('x')) e.target.closest('.tag-pill').remove();
        else input.focus();
      });
    });
  }

  /* ---------- Global click delegation ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target;

    // theme
    if (t.closest('[data-theme-toggle]')) { toggleTheme(); return; }
    // sidebar collapse
    if (t.closest('[data-sb-toggle]')) { toggleSidebar(); return; }

    // segmented toggle
    const seg = t.closest('.seg button');
    if (seg) {
      seg.parentElement.querySelectorAll('button').forEach((b) => b.classList.remove('on'));
      seg.classList.add('on');
      const grp = seg.parentElement;
      if (grp.hasAttribute('data-on-change')) toast(seg.textContent.trim() + ' 선택됨', 'ok');
      return;
    }

    // switch
    if (t.closest('.switch')) { t.closest('.switch').classList.toggle('on'); return; }

    // checkbox
    if (t.closest('.cbx')) {
      const cb = t.closest('.cbx');
      cb.classList.toggle('on');
      if (cb.hasAttribute('data-review-toggle')) {
        const on = cb.classList.contains('on');
        document.querySelectorAll('[data-review-only]').forEach((el) => el.classList.toggle('hide', !on));
      }
      if (cb.hasAttribute('data-check-all')) {
        const on = cb.classList.contains('on');
        cb.closest('table').querySelectorAll('tbody .cbx').forEach((c) => c.classList.toggle('on', on));
      }
      return;
    }

    // collapsible panel
    const ph = t.closest('.panel-head');
    if (ph) { ph.parentElement.classList.toggle('open'); return; }

    // tabs
    const tab = t.closest('.tab');
    if (tab && tab.dataset.tab) {
      const root = tab.closest('[data-tabs]') || document;
      root.querySelectorAll('.tab').forEach((x) => x.classList.remove('on'));
      tab.classList.add('on');
      root.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('on', p.dataset.panel === tab.dataset.tab));
      return;
    }

    // tiptap demo buttons
    const tt = t.closest('.tt-btn');
    if (tt && tt.hasAttribute('data-toggle-on')) { tt.classList.toggle('on'); return; }

    // dropdown menu trigger
    const trig = t.closest('[data-menu]');
    if (trig) { e.stopPropagation(); spawnMenu(trig, trig.getAttribute('data-menu')); return; }

    // modal triggers
    const mo = t.closest('[data-open-modal]');
    if (mo) { openModal(mo.getAttribute('data-open-modal')); return; }
    const mc = t.closest('[data-close-modal]');
    if (mc) { closeModal(mc); return; }
    if (t.classList.contains('overlay')) { t.classList.remove('open'); }

    // toast triggers
    const tt2 = t.closest('[data-toast]');
    if (tt2) { toast(tt2.getAttribute('data-toast'), tt2.getAttribute('data-toast-type') || 'ok'); }

    // repeatable add/remove rows
    const addRow = t.closest('[data-add-row]');
    if (addRow) {
      const tplSel = addRow.getAttribute('data-add-row');
      const tpl = document.querySelector(tplSel);
      const list = addRow.closest('[data-rep-list]') ? addRow.closest('[data-rep-list]') : document.querySelector(addRow.getAttribute('data-target'));
      if (tpl && list) list.insertBefore(tpl.content.cloneNode(true), addRow.matches('[data-rep-list] *') ? addRow : null);
      return;
    }
    const rm = t.closest('[data-rm-row]');
    if (rm) { rm.closest('.rep-row').remove(); return; }

    if (!t.closest('.menu')) closeAnyMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAnyMenu();
      document.querySelectorAll('.overlay.open').forEach((o) => o.classList.remove('open'));
    }
  });
  window.addEventListener('scroll', closeAnyMenu, true);

  /* ---------- init ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    applySidebar();
    bindCounters();
    bindOTP();
    bindTagInputs();
  });
})();
