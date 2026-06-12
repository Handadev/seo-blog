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
