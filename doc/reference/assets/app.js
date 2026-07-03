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

/* =========================================================
   와우인포 — 공유 스크립트
   · 라이트/다크 테마 토글 (localStorage)
   · 한국어/영어 i18n  (data-ko / data-en 속성)
   · 모바일 메뉴 토글
   ========================================================= */
(function () {
  var root = document.documentElement;

  /* ---- Device-frame safe area ----
     Pages shown inside the phone mockup get ?frame=device so the header
     reserves space below the camera / dynamic island. */
  if (/[?&]frame=device/.test(location.search)) root.classList.add("in-frame");

  /* ---- Theme ---- */
  var savedTheme = localStorage.getItem("ctd-theme");
  if (savedTheme) root.setAttribute("data-theme", savedTheme);

  function toggleTheme() {
    var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem("ctd-theme", next);
  }

  /* ---- Language ---- */
  var savedLang = localStorage.getItem("ctd-lang") || "ko";

  function applyLang(lang) {
    root.setAttribute("lang", lang);
    document.querySelectorAll("[data-ko]").forEach(function (el) {
      var val = el.getAttribute("data-" + lang);
      if (val == null) return;
      var attr = el.getAttribute("data-i18n-attr");
      if (attr) {
        el.setAttribute(attr, val);
      } else if (el.hasAttribute("data-html")) {
        el.innerHTML = val;
      } else {
        el.textContent = val;
      }
    });
    // toggle button shows the OTHER language as the action
    document.querySelectorAll(".lang-btn .cur").forEach(function (el) {
      el.textContent = lang === "ko" ? "KO" : "EN";
    });
    localStorage.setItem("ctd-lang", lang);
  }

  function toggleLang() {
    applyLang(root.getAttribute("lang") === "ko" ? "en" : "ko");
  }

  /* ---- Mobile menu ---- */
  function toggleMenu() {
    var m = document.querySelector(".mobile-menu");
    if (m) m.classList.toggle("open");
  }

  /* ---- Header search (expand-in-place) ---- */
  function wireSearch() {
    document.querySelectorAll(".header-search").forEach(function (form) {
      var input = form.querySelector(".hs-input");
      var toggle = form.querySelector(".hs-toggle");
      var header = form.closest(".site-header");

      function openSearch() {
        form.classList.add("open");
        if (header) header.classList.add("search-open");
        if (toggle) toggle.classList.add("active");
        setTimeout(function () { if (input) input.focus(); }, 70);
      }
      function closeSearch() {
        form.classList.remove("open");
        if (header) header.classList.remove("search-open");
        if (toggle) toggle.classList.remove("active");
        if (input) input.blur();
      }

      if (toggle) toggle.addEventListener("click", function (e) {
        e.preventDefault();
        if (!form.classList.contains("open")) openSearch();
        else if (input && input.value.trim()) form.submit();
        else closeSearch();
      });
      if (input) input.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeSearch();
      });
      document.addEventListener("click", function (e) {
        if (form.classList.contains("open") && !form.contains(e.target)) closeSearch();
      });
    });

    /* reflect ?q= on the search results page */
    var q = new URLSearchParams(location.search).get("q");
    if (q) {
      document.querySelectorAll('input[name="q"]').forEach(function (i) { i.value = q; });
      document.querySelectorAll("[data-search-q]").forEach(function (el) { el.textContent = q; });
    }
  }

  /* ---- Wire up ---- */
  document.addEventListener("DOMContentLoaded", function () {
    applyLang(savedLang);

    document.querySelectorAll(".theme-btn").forEach(function (b) {
      b.addEventListener("click", toggleTheme);
    });
    document.querySelectorAll(".lang-btn").forEach(function (b) {
      b.addEventListener("click", toggleLang);
    });
    document.querySelectorAll(".menu-btn").forEach(function (b) {
      b.addEventListener("click", toggleMenu);
    });

    wireSearch();

    // close mobile menu on link click
    document.querySelectorAll(".mobile-menu a").forEach(function (a) {
      a.addEventListener("click", function () {
        document.querySelector(".mobile-menu").classList.remove("open");
      });
    });

    // set --val on any score rings from data attribute
    document.querySelectorAll(".score-ring[data-score]").forEach(function (r) {
      r.style.setProperty("--val", r.getAttribute("data-score"));
    });
  });
})();

/* =========================================================
   와우인포 — 본문 자동 목차 (Table of Contents)
   · 에디터가 저장한 본문의 H2 / H3 태그를 읽어 목차를 자동 생성
   · 목차 항목을 누르면 해당 위치로 부드럽게 이동 (헤더 높이 보정)
   · 스크롤에 따라 현재 섹션을 자동 하이라이트
   · 접기/펼치기 · 한국어/영어 라벨 자동 동기화
   ========================================================= */
(function () {
  var prose = document.querySelector(".prose");
  if (!prose) return;

  var heads = Array.prototype.filter.call(
    prose.querySelectorAll("h2, h3"),
    function (h) { return (h.textContent || "").trim().length; }
  );
  if (heads.length < 2) return; // 목차를 만들 만큼 제목이 없으면 생략

  function slugify(s, i) {
    var base = (s || "").toLowerCase()
      .replace(/[^\w\uac00-\ud7a3\s-]/g, "").trim()
      .replace(/\s+/g, "-").slice(0, 40);
    return "sec-" + (i + 1) + (base ? "-" + base : "");
  }

  var lang = document.documentElement.getAttribute("lang") || "ko";

  // ---- build markup ----
  var nav = document.createElement("nav");
  nav.className = "toc";
  nav.setAttribute("aria-label", lang === "en" ? "Table of contents" : "목차");
  nav.setAttribute("data-open", "true");

  var count = heads.length;
  nav.innerHTML =
    '<button class="toc-head" type="button" aria-expanded="true">' +
      '<span class="toc-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg></span>' +
      '<span class="toc-title" data-ko="목차" data-en="Contents">' + (lang === "en" ? "Contents" : "목차") + "</span>" +
      '<span class="toc-count">' + count + "</span>" +
      '<span class="toc-chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span>' +
    "</button>" +
    '<div class="toc-body"><div class="toc-inner"><ol class="toc-list"></ol></div></div>';

  var list = nav.querySelector(".toc-list");
  var h2n = 0;

  heads.forEach(function (h, i) {
    if (!h.id) h.id = slugify(h.getAttribute("data-en") || h.textContent, i);
    var lvl = h.tagName === "H3" ? 3 : 2;
    var num;
    if (lvl === 2) { h2n++; num = String(h2n).padStart(2, "0"); }
    else { num = "·"; }

    var li = document.createElement("li");
    li.className = "toc-item lvl-" + lvl;
    li.dataset.for = h.id;

    var a = document.createElement("a");
    a.href = "#" + h.id;

    var numEl = document.createElement("span");
    numEl.className = "toc-num";
    numEl.textContent = num;

    var label = document.createElement("span");
    label.className = "toc-label";
    // 제목의 다국어 속성을 그대로 물려주어 언어 전환 시 자동 갱신
    if (h.hasAttribute("data-ko")) {
      label.setAttribute("data-ko", h.getAttribute("data-ko"));
      label.setAttribute("data-en", h.getAttribute("data-en") || h.getAttribute("data-ko"));
    }
    label.textContent = (h.textContent || "").trim();

    a.appendChild(numEl);
    a.appendChild(label);
    li.appendChild(a);
    list.appendChild(li);

    a.addEventListener("click", function (e) {
      e.preventDefault();
      scrollToHeading(h);
      if (history.replaceState) history.replaceState(null, "", "#" + h.id);
    });
  });

  // 본문 맨 위(히어로 이미지 다음)에 목차 삽입
  prose.insertBefore(nav, prose.firstChild);

  // ---- header-height-aware smooth scroll ----
  function headerOffset() {
    var hdr = document.querySelector(".site-header");
    var h = hdr ? hdr.getBoundingClientRect().height : 0;
    return h + 14;
  }
  function scrollToHeading(h) {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var y = window.pageYOffset + h.getBoundingClientRect().top - headerOffset();
    window.scrollTo({ top: Math.max(0, y), behavior: reduce ? "auto" : "smooth" });
  }

  // ---- collapse / expand ----
  var head = nav.querySelector(".toc-head");
  head.addEventListener("click", function () {
    var open = nav.getAttribute("data-open") !== "false";
    nav.setAttribute("data-open", open ? "false" : "true");
    head.setAttribute("aria-expanded", open ? "false" : "true");
  });

  // ---- scroll-spy: highlight the current section ----
  var items = Array.prototype.slice.call(list.querySelectorAll(".toc-item"));
  var ticking = false;
  function updateActive() {
    ticking = false;
    var line = headerOffset() + 12;
    var active = 0;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].getBoundingClientRect().top - line <= 0) active = i;
      else break;
    }
    // 페이지 최하단이면 마지막 항목 강제 활성화
    if (window.innerHeight + window.pageYOffset >= document.body.scrollHeight - 4) {
      active = heads.length - 1;
    }
    items.forEach(function (it, i) { it.classList.toggle("active", i === active); });
  }
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(updateActive); }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  updateActive();

  // 최초 진입 시 URL 해시가 있으면 보정된 위치로 이동
  if (location.hash) {
    var target = document.getElementById(location.hash.slice(1));
    if (target && prose.contains(target)) {
      setTimeout(function () { scrollToHeading(target); }, 60);
    }
  }
})();
