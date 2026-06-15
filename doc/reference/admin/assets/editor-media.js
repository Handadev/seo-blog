/* =========================================================
   라이브러리 — 첨부 이미지 vs 본문 사용 이미지 관리
   · 첨부(attached)  = 라이브러리에 등록된 이미지
   · 사용(used)      = 본문(.tt-body)에 실제로 들어있는 이미지
   · 미사용(unused)  = 첨부됐지만 본문에서 지워진 이미지
                       → 네이버처럼 '어둡게 + 사선' 표시
   (데모: 실서비스에서는 업로드 API / 문서 미디어 목록으로 대체)
   ========================================================= */
(function () {
  function init() {
    const editor = document.querySelector('.tt-body');
    const grid = document.getElementById('media-grid');
    if (!editor || !grid) return;

    /* ---- 데모 미디어 (본문에 m1·m3·m6 이 삽입되어 있음 → 사용 중) ---- */
    const MEDIA = [
      { id: 'm1', name: 'ioniq9-front.jpg',          dim: '1920×1080', size: '2.4 MB', alt: '아이오닉 9 정측면',  cap: '새롭게 다듬은 E-GMP 플랫폼 기반의 아이오닉 9 외장 디자인', stops: ['#3b5a7a', '#9fb8cf', '#e7cda6'] },
      { id: 'm2', name: 'ioniq9-interior-3row.jpg',  dim: '1920×1280', size: '3.1 MB', alt: '3열 실내',          cap: '성인이 앉아도 여유로운 3열 공간',                       stops: ['#4a4038', '#857565', '#d4c4ad'] },
      { id: 'm3', name: 'ioniq9-charging.jpg',       dim: '1600×1067', size: '1.8 MB', alt: '800V 충전 포트',     cap: '800V 초고속 충전을 지원하는 충전 포트',                  stops: ['#1f4d44', '#2f8a6f', '#a8d8c0'] },
      { id: 'm4', name: 'ioniq9-dashboard.jpg',      dim: '1920×1080', size: '2.7 MB', alt: '대시보드',          cap: '파노라믹 디스플레이 대시보드',                          stops: ['#1c1f26', '#3a3f4d', '#cda86a'] },
      { id: 'm5', name: 'ioniq9-wheel.jpg',          dim: '1500×1500', size: '2.0 MB', alt: '휠 디테일',         cap: '에어로 디자인 21인치 휠',                              stops: ['#23262b', '#4a4f57', '#9aa0ab'] },
      { id: 'm6', name: 'ioniq9-rear-lights.jpg',    dim: '1920×1080', size: '2.5 MB', alt: '리어 픽셀 램프',     cap: '파라메트릭 픽셀 디자인의 리어 콤비네이션 램프',          stops: ['#2a1416', '#7a1f24', '#e8636b'] }
    ];
    const byId = (id) => MEDIA.find((m) => m.id === id);
    let nextN = 7;

    /* ---- 썸네일(데모용 그라데이션 이미지) ---- */
    const SRC = {};
    function thumb(stops) {
      const gid = 'g' + Math.random().toString(36).slice(2, 8);
      const svg =
        "<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'>" +
        "<defs><linearGradient id='" + gid + "' x1='0' y1='0' x2='1' y2='1'>" +
        stops.map((c, i) => "<stop offset='" + (i / (stops.length - 1)) + "' stop-color='" + c + "'/>").join('') +
        "</linearGradient></defs>" +
        "<rect width='400' height='300' fill='url(#" + gid + ")'/>" +
        "<ellipse cx='300' cy='250' rx='170' ry='78' fill='rgba(255,255,255,0.09)'/>" +
        "<ellipse cx='110' cy='80' rx='95' ry='55' fill='rgba(255,255,255,0.06)'/>" +
        "</svg>";
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }
    function srcOf(m) { if (!SRC[m.id]) SRC[m.id] = thumb(m.stops); return SRC[m.id]; }
    MEDIA.forEach((m) => srcOf(m));

    /* ---- 본문 figure ---- */
    function hydrateBody() {
      editor.querySelectorAll('figure[data-media-id]').forEach((f) => {
        const m = byId(f.dataset.mediaId);
        const img = f.querySelector('img');
        if (m && img && !img.getAttribute('src')) { img.src = srcOf(m); if (!img.alt) img.alt = m.alt; }
      });
    }
    function buildFigure(m) {
      const fig = document.createElement('figure');
      fig.className = 'tt-figure';
      fig.setAttribute('data-media-id', m.id);
      const img = document.createElement('img'); img.src = srcOf(m); img.alt = m.alt;
      const cap = document.createElement('figcaption'); cap.textContent = m.cap;
      fig.append(img, cap);
      return fig;
    }

    /* ---- 사용/미사용 판정 (figure 안에 img가 존재해야 사용 중) ---- */
    function recompute() {
      const used = new Set();
      editor.querySelectorAll('figure[data-media-id]').forEach((f) => {
        if (f.querySelector('img')) used.add(f.dataset.mediaId);
      });
      MEDIA.forEach((m) => { m.used = used.has(m.id); });
    }

    /* ---- 셀 렌더 (사이드바·모달 공용) ---- */
    const SLASH = "<svg class='lib-slash' viewBox='0 0 100 100' preserveAspectRatio='none'><line x1='100' y1='0' x2='0' y2='100' stroke='currentColor' stroke-width='1.5' vector-effect='non-scaling-stroke'/></svg>";
    function cellHTML(m) {
      return (
        '<div class="lib-cell ' + (m.used ? '' : 'is-unused') + '" data-id="' + m.id + '" title="' + m.name + '">' +
          '<img src="' + srcOf(m) + '" alt="">' +
          (m.used ? '' : SLASH) +
          '<span class="lib-cell-name">' + m.name + '</span>' +
          '<span class="lib-actions">' +
            (m.used
              ? '<button class="lib-act" data-act="locate">본문 위치</button>'
              : '<button class="lib-act" data-act="insert">삽입</button><button class="lib-act danger" data-act="del">삭제</button>') +
          '</span>' +
        '</div>'
      );
    }

    /* ---- 사이드바 패널 ---- */
    const elTotal = document.getElementById('ms-total');
    const elUsed = document.getElementById('ms-used');
    const elUnused = document.getElementById('ms-unused');
    const unusedStat = document.getElementById('ms-unused-stat');
    const headBadge = document.getElementById('media-head-badge');
    const panelClean = document.getElementById('panel-clean');

    function renderPanel() {
      const used = MEDIA.filter((m) => m.used).length;
      const unused = MEDIA.length - used;
      elTotal.textContent = MEDIA.length;
      elUsed.textContent = used;
      elUnused.textContent = unused;
      unusedStat.classList.toggle('zero', unused === 0);
      if (unused > 0) { headBadge.hidden = false; headBadge.textContent = '미사용 ' + unused; }
      else headBadge.hidden = true;
      if (unused > 0) { panelClean.hidden = false; panelClean.textContent = '미사용 이미지 ' + unused + '개 정리'; }
      else panelClean.hidden = true;
      grid.innerHTML = MEDIA.map(cellHTML).join('');
    }

    /* ---- 라이브러리 모달 ---- */
    let libTab = 'current';
    const libGrid = document.getElementById('lib-grid');
    const libEmpty = document.getElementById('lib-empty');
    function renderLibrary() {
      const used = MEDIA.filter((m) => m.used).length;
      const unused = MEDIA.length - used;
      document.getElementById('lib-n-current').textContent = MEDIA.length;
      document.getElementById('lib-n-unused').textContent = unused;
      document.querySelectorAll('.lib-tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === libTab));
      const list = MEDIA.filter((m) => (libTab === 'unused' ? !m.used : true));
      if (!list.length) {
        libGrid.hidden = true; libEmpty.hidden = false;
        libEmpty.textContent = libTab === 'unused' ? '미사용 이미지가 없습니다 — 깔끔합니다.' : '첨부된 이미지가 없습니다.';
      } else {
        libGrid.hidden = false; libEmpty.hidden = true;
        libGrid.innerHTML = list.map(cellHTML).join('');
      }
      document.getElementById('lib-foot-info').textContent =
        '총 ' + MEDIA.length + '개 · 사용 ' + used + ' · 미사용 ' + unused + '   ·   미사용 이미지는 발행 시 자동으로 정리됩니다.';
      const lc = document.getElementById('lib-clean');
      lc.hidden = unused === 0; lc.textContent = '미사용 ' + unused + '개 정리';
    }

    const libOverlay = document.getElementById('library-modal');
    function refresh() {
      recompute();
      renderPanel();
      if (libOverlay.classList.contains('open')) renderLibrary();
    }
    function openLibrary(tab) { libTab = tab || 'current'; renderLibrary(); window.openModal('library-modal'); }

    /* ---- 동작 ---- */
    function flashFigure(id) {
      const fig = editor.querySelector('figure[data-media-id="' + id + '"]');
      if (!fig) return;
      const pb = document.querySelector('.page-body');
      if (pb) {
        const y = fig.getBoundingClientRect().top - pb.getBoundingClientRect().top + pb.scrollTop;
        pb.scrollTo({ top: Math.max(0, y - 90), behavior: 'smooth' });
      }
      fig.classList.remove('media-flash'); void fig.offsetWidth; fig.classList.add('media-flash');
      setTimeout(() => fig.classList.remove('media-flash'), 1600);
    }
    function insertMedia(m) {
      editor.appendChild(buildFigure(m));
      refresh();
      if (window.toast) window.toast('“' + m.name + '” 본문에 삽입됨', 'ok');
    }
    function deleteMedia(id) {
      const i = MEDIA.findIndex((m) => m.id === id);
      if (i < 0) return;
      const m = MEDIA[i];
      MEDIA.splice(i, 1); delete SRC[id];
      refresh();
      if (window.toast) window.toast('“' + m.name + '” 라이브러리에서 삭제됨', 'err');
    }
    function cleanUnused() {
      const n = MEDIA.filter((m) => !m.used).length;
      if (!n) return;
      for (let i = MEDIA.length - 1; i >= 0; i--) if (!MEDIA[i].used) { delete SRC[MEDIA[i].id]; MEDIA.splice(i, 1); }
      refresh();
      if (window.toast) window.toast('미사용 이미지 ' + n + '개를 정리했습니다', 'ok');
    }

    /* ---- 이벤트 ---- */
    const ttLib = document.getElementById('tt-library');
    if (ttLib) ttLib.addEventListener('click', () => openLibrary('current'));
    const openBtn = document.getElementById('open-library');
    if (openBtn) openBtn.addEventListener('click', () => openLibrary('current'));
    grid.addEventListener('click', () => openLibrary('current'));
    if (panelClean) panelClean.addEventListener('click', cleanUnused);

    document.querySelectorAll('.lib-tab').forEach((t) =>
      t.addEventListener('click', () => { libTab = t.dataset.tab; renderLibrary(); })
    );
    libGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const cell = e.target.closest('.lib-cell');
      const id = cell.dataset.id;
      const act = btn.dataset.act;
      if (act === 'locate') { window.closeModal(libOverlay); setTimeout(() => flashFigure(id), 180); }
      else if (act === 'insert') { insertMedia(byId(id)); }
      else if (act === 'del') { deleteMedia(id); }
    });
    const libClean = document.getElementById('lib-clean');
    if (libClean) libClean.addEventListener('click', cleanUnused);

    /* ---- 업로드 모달: 등록 + 본문 삽입 ---- */
    const imgInsert = document.getElementById('img-insert-btn');
    if (imgInsert) {
      imgInsert.addEventListener('click', () => {
        const altInput = document.querySelector('#image-modal input.input');
        const alt = (altInput && altInput.value.trim()) || '새 이미지';
        const palettes = [
          ['#34506b', '#7f9fc0', '#dcc39c'], ['#2c3b2f', '#5f7f5a', '#bcd0a0'],
          ['#3a2730', '#7a4a5e', '#d49ab0'], ['#243042', '#4a6a8a', '#a8c4dd']
        ];
        const m = {
          id: 'm' + (nextN++),
          name: 'upload-' + String(Date.now()).slice(-6) + '.jpg',
          dim: '1920×1080', size: (1.5 + Math.random() * 2).toFixed(1) + ' MB',
          alt: alt, cap: alt, stops: palettes[Math.floor(Math.random() * palettes.length)]
        };
        MEDIA.push(m); SRC[m.id] = thumb(m.stops);
        editor.appendChild(buildFigure(m));
        if (altInput) altInput.value = '';
        refresh();
      });
    }

    /* ---- 본문 편집 실시간 동기화 (백스페이스로 이미지 삭제 → 즉시 미사용) ---- */
    let syncTimer = null;
    const obs = new MutationObserver(() => {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        editor.querySelectorAll('figure.tt-figure').forEach((f) => { if (!f.querySelector('img')) f.remove(); });
        refresh();
      }, 40);
    });
    obs.observe(editor, { childList: true, subtree: true });

    hydrateBody();
    refresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
