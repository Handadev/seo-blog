/* =========================================================
   라이브러리 (M13) — 영구 DB 모델
   · 라이브러리는 모든 글에서 올린 이미지를 영구 보관한다.
   · "이 글에 사용" = 현재 편집 중인 글 본문(.tt-body)에 figure 로 들어있는 것.
   · 삭제는 다른 글에서 참조 중이면 차단(공유 파일 보호), 미참조만 삭제.
   (데모: 실서비스에서는 GET /api/admin/media 페이징 + 업로드 API 로 대체)
   ========================================================= */
(function () {
  function init() {
    const editor = document.querySelector('.tt-body');
    const grid = document.getElementById('media-grid');
    if (!editor || !grid) return;

    const CUR = 'this'; // 현재 편집 중인 글 식별자

    /* ---- 영구 라이브러리 (여러 글에 걸친 이미지) ----
       docs: 이 이미지를 본문에 사용 중인 글 목록.
             'this' = 현재 글. 그 외 문자열 = 다른 글 → 삭제 시 보호. */
    const MEDIA = [
      { id:'m1',  name:'ioniq9-front.jpg',         alt:'아이오닉 9 정측면',          cap:'새롭게 다듬은 E-GMP 플랫폼 기반의 아이오닉 9 외장 디자인', w:1920, h:1080, mb:2.4, fmt:'webp',     created:'2026-06-06', stops:['#3b5a7a','#9fb8cf','#e7cda6'], docs:[CUR] },
      { id:'m3',  name:'ioniq9-charging.jpg',      alt:'800V 충전 포트',             cap:'800V 초고속 충전을 지원하는 충전 포트',                  w:1600, h:1067, mb:1.8, fmt:'webp',     created:'2026-06-06', stops:['#1f4d44','#2f8a6f','#a8d8c0'], docs:[CUR] },
      { id:'m6',  name:'ioniq9-rear-lights.jpg',   alt:'리어 픽셀 램프',             cap:'파라메트릭 픽셀 디자인의 리어 콤비네이션 램프',          w:1920, h:1080, mb:2.5, fmt:'avif',     created:'2026-06-06', stops:['#2a1416','#7a1f24','#e8636b'], docs:[CUR] },
      { id:'m2',  name:'ioniq9-interior-3row.jpg', alt:'3열 실내',                  cap:'성인이 앉아도 여유로운 3열 공간',                       w:1920, h:1280, mb:3.1, fmt:'webp',     created:'2026-06-06', stops:['#4a4038','#857565','#d4c4ad'], docs:[] },
      { id:'m22', name:'ioniq9-detail-grille.jpg', alt:'전면 그릴 디테일',           cap:'',                                                     w:1920, h:1280, mb:2.7, fmt:'webp',     created:'2026-06-06', stops:['#2d3340','#5a6678','#c2cad6'], docs:[] },
      { id:'m23', name:'ioniq9-side-profile.jpg',  alt:'측면 실루엣',               cap:'',                                                     w:2400, h:1350, mb:4.1, fmt:'webp',     created:'2026-06-06', stops:['#34506b','#7f9fc0','#dcc39c'], docs:[] },
      { id:'m4',  name:'ioniq9-dashboard.jpg',     alt:'대시보드',                  cap:'파노라믹 디스플레이 대시보드',                          w:1920, h:1080, mb:2.7, fmt:'webp',     created:'2026-06-05', stops:['#1c1f26','#3a3f4d','#cda86a'], docs:['아이오닉 9 디자인 심층 분석'] },
      { id:'m5',  name:'ioniq9-wheel.jpg',         alt:'휠 디테일',                 cap:'에어로 디자인 21인치 휠',                              w:1500, h:1500, mb:2.0, fmt:'original', created:'2026-06-05', stops:['#23262b','#4a4f57','#9aa0ab'], docs:[] },
      { id:'m24', name:'ioniq9-night.jpg',         alt:'야간 주행',                 cap:'',                                                     w:1920, h:1080, mb:2.9, fmt:'avif',     created:'2026-06-05', stops:['#101521','#26344a','#5f7fae'], docs:[] },
      { id:'m7',  name:'iphone17-pro-heat.jpg',    alt:'아이폰 17 프로 발열 측정',    cap:'',                                                     w:2048, h:1365, mb:3.4, fmt:'webp',     created:'2026-06-04', stops:['#2a2a2e','#55555c','#b8b8c0'], docs:['아이폰 17 프로 발열 논란'] },
      { id:'m8',  name:'iphone17-thermal-cam.png', alt:'써모그래피 열화상',          cap:'',                                                     w:1280, h:960,  mb:1.2, fmt:'original', created:'2026-06-04', stops:['#1a0e2e','#7a2d8a','#f0a030'], docs:['아이폰 17 프로 발열 논란'] },
      { id:'m9',  name:'kia-ev5-front.jpg',        alt:'기아 EV5 정면',             cap:'',                                                     w:1920, h:1080, mb:2.6, fmt:'webp',     created:'2026-06-03', stops:['#13261f','#2f6b4f','#9ccfae'], docs:['기아 EV5 국내 출시 임박'] },
      { id:'m10', name:'kia-ev5-interior.jpg',     alt:'기아 EV5 실내',             cap:'',                                                     w:1800, h:1200, mb:2.9, fmt:'webp',     created:'2026-06-03', stops:['#26201a','#5a4a38','#cbb38c'], docs:[] },
      { id:'m11', name:'porsche-macan-ev.jpg',     alt:'포르쉐 마칸 EV',            cap:'',                                                     w:2200, h:1238, mb:3.8, fmt:'avif',     created:'2026-06-02', stops:['#2b1a1d','#7a3b40','#e0a0a4'], docs:['포르쉐 마칸 EV 가격 인하'] },
      { id:'m12', name:'model-y-juniper-1.jpg',    alt:'모델 Y 주니퍼 외장',         cap:'',                                                     w:1920, h:1280, mb:3.0, fmt:'webp',     created:'2026-05-30', stops:['#22282e','#444e58','#cfd6de'], docs:['테슬라 모델 Y 주니퍼 실사용기'] },
      { id:'m13', name:'model-y-juniper-2.jpg',    alt:'모델 Y 후면',               cap:'',                                                     w:1920, h:1280, mb:2.8, fmt:'webp',     created:'2026-05-30', stops:['#2c1518','#6e2b30','#d68a90'], docs:['테슬라 모델 Y 주니퍼 실사용기'] },
      { id:'m14', name:'model-y-interior.jpg',     alt:'모델 Y 실내',               cap:'',                                                     w:1600, h:1067, mb:2.1, fmt:'webp',     created:'2026-05-30', stops:['#1d1f22','#3c4046','#aab0b8'], docs:[] },
      { id:'m15', name:'byd-seal-side.jpg',        alt:'BYD 씰 측면',               cap:'',                                                     w:1920, h:1080, mb:2.5, fmt:'webp',     created:'2026-05-28', stops:['#12283a','#2f5c7e','#a6c4dc'], docs:['BYD 씰 국내 첫 시승'] },
      { id:'m16', name:'galaxy-s26-ultra-cam.jpg', alt:'갤럭시 S26 울트라 카메라',    cap:'',                                                     w:2000, h:1333, mb:3.2, fmt:'webp',     created:'2026-05-18', stops:['#201428','#4e2c66','#b890d0'], docs:['갤럭시 S26 울트라 카메라'] },
      { id:'m17', name:'galaxy-s26-zoom-test.jpg', alt:'100배 줌 테스트',           cap:'',                                                     w:1920, h:1080, mb:2.3, fmt:'webp',     created:'2026-05-18', stops:['#1a1a20','#3a3a46','#9a9aaa'], docs:[] },
      { id:'m18', name:'genesis-gv90-front.jpg',   alt:'제네시스 GV90 정면',        cap:'',                                                     w:2048, h:1152, mb:3.6, fmt:'avif',     created:'2026-05-15', stops:['#1c1d22','#3e4150','#c0a878'], docs:['제네시스 GV90 리뷰'] },
      { id:'m19', name:'genesis-gv90-rear.jpg',    alt:'제네시스 GV90 후면',        cap:'',                                                     w:2048, h:1152, mb:3.3, fmt:'avif',     created:'2026-05-15', stops:['#22232a','#474a5a','#a8a0c0'], docs:[] },
      { id:'m20', name:'ev-winter-range-chart.png',alt:'겨울철 주행거리 그래프',      cap:'',                                                     w:1400, h:900,  mb:0.6, fmt:'original', created:'2026-05-22', stops:['#0e1f2e','#21516e','#7fb0cc'], docs:['전기차 겨울철 주행거리'] },
      { id:'m21', name:'800v-charging-curve.png',  alt:'800V 충전 커브',            cap:'',                                                     w:1600, h:1000, mb:0.8, fmt:'original', created:'2026-05-10', stops:['#14261c','#2c6b4a','#90cba6'], docs:[] }
    ];

    let nextN = 30;
    const byId = (id) => MEDIA.find((m) => m.id === id);

    /* ---- 썸네일 (데모용 그라데이션) ---- */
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

    /* ---- 도우미 ---- */
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
    const dimOf = (m) => m.w + '×' + m.h;
    const sizeOf = (m) => m.mb.toFixed(1) + ' MB';
    const fmtLabel = (m) => (m.fmt === 'original' ? '원본' : m.fmt.toUpperCase());
    const usedHere = (m) => m.docs.includes(CUR);
    const refElsewhere = (m) => m.docs.some((d) => d !== CUR);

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
      const cap = document.createElement('figcaption'); cap.textContent = m.cap || '';
      if (!m.cap) cap.setAttribute('data-empty', '');
      fig.append(img, cap);
      return fig;
    }

    /* ---- 본문 사용 현황 재계산 → docs 동기화 ---- */
    function recompute() {
      const used = new Set();
      editor.querySelectorAll('figure[data-media-id]').forEach((f) => {
        if (f.querySelector('img')) used.add(f.dataset.mediaId);
      });
      MEDIA.forEach((m) => {
        const has = m.docs.includes(CUR);
        if (used.has(m.id) && !has) m.docs.unshift(CUR);
        else if (!used.has(m.id) && has) m.docs = m.docs.filter((d) => d !== CUR);
      });
    }

    /* ---- 셀 렌더 ---- */
    function cellHTML(m, opts) {
      opts = opts || {};
      const u = usedHere(m);
      const actions = opts.compact ? '' : (
        '<span class="lib-actions">' +
          '<button class="lib-act" data-act="insert">이 글에 삽입</button>' +
          (u ? '<button class="lib-act" data-act="locate">본문 위치</button>' : '') +
          '<button class="lib-act danger" data-act="del">삭제</button>' +
        '</span>'
      );
      const label = opts.compact ? '' : (
        '<span class="lib-cell-name"><b>' + esc(m.name) + '</b>' +
          '<em>' + dimOf(m) + ' · ' + sizeOf(m) + ' · ' + fmtLabel(m) + '</em></span>'
      );
      return (
        '<div class="lib-cell ' + (u ? 'is-used' : '') + '" data-id="' + m.id + '" title="' + esc(m.name) + '">' +
          '<img src="' + srcOf(m) + '" alt="">' +
          (u && !opts.compact ? '<span class="lib-used-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg>사용 중</span>' : '') +
          label + actions +
        '</div>'
      );
    }

    /* ---- 사이드바 패널 — 이 글 범위만 ---- */
    const headBadge = document.getElementById('media-head-badge');
    const docEmpty = document.getElementById('media-doc-empty');
    function docMediaInOrder() {
      const out = [];
      editor.querySelectorAll('figure[data-media-id]').forEach((f) => {
        if (!f.querySelector('img')) return;
        const m = byId(f.dataset.mediaId);
        if (m && out.indexOf(m) < 0) out.push(m);
      });
      return out;
    }
    function renderPanel() {
      const docMedia = docMediaInOrder();
      if (docMedia.length) {
        headBadge.hidden = false; headBadge.textContent = docMedia.length;
        grid.hidden = false; docEmpty.hidden = true;
        grid.innerHTML = docMedia.map((m) => cellHTML(m, { compact: true })).join('');
      } else {
        headBadge.hidden = true;
        grid.hidden = true; docEmpty.hidden = false;
      }
    }

    /* ---- 라이브러리 모달 ---- */
    const PAGE = 9;
    let libTab = 'all';
    let libQuery = '';
    let libShown = PAGE;
    const libGrid = document.getElementById('lib-grid');
    const libEmpty = document.getElementById('lib-empty');
    const libMore = document.getElementById('lib-more');
    const searchInput = document.getElementById('lib-search-input');

    function filtered() {
      let list = MEDIA.slice();
      if (libTab === 'doc') list = list.filter(usedHere);
      const q = libQuery.trim().toLowerCase();
      if (q) list = list.filter((m) => m.name.toLowerCase().includes(q) || (m.alt || '').toLowerCase().includes(q));
      // 최신순 (created desc), 동률은 기존 순서 유지
      list.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
      return list;
    }

    const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
    const ICON_GALLERY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>';

    function renderLibrary() {
      const docCount = MEDIA.filter(usedHere).length;
      document.getElementById('lib-n-all').textContent = MEDIA.length;
      document.getElementById('lib-n-doc').textContent = docCount;
      document.querySelectorAll('.lib-tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === libTab));

      const list = filtered();
      const page = list.slice(0, libShown);

      if (!list.length) {
        libGrid.hidden = true; libMore.hidden = true; libEmpty.hidden = false;
        if (libQuery.trim()) {
          libEmpty.innerHTML =
            '<div class="le-ico">' + ICON_SEARCH + '</div>' +
            '<div class="le-ttl">검색 결과가 없습니다</div>' +
            '<div class="le-sub">‘' + esc(libQuery.trim()) + '’와 일치하는 이미지가 없습니다.</div>';
        } else if (libTab === 'doc') {
          libEmpty.innerHTML =
            '<div class="le-ico">' + ICON_GALLERY + '</div>' +
            '<div class="le-ttl">이 글에 사용된 이미지가 없습니다</div>' +
            '<div class="le-sub">‘전체’ 탭에서 이미지를 골라 본문에 삽입하세요.</div>';
        } else {
          libEmpty.innerHTML =
            '<div class="le-ico">' + ICON_GALLERY + '</div>' +
            '<div class="le-ttl">아직 업로드한 이미지가 없습니다</div>' +
            '<div class="le-sub" style="margin-bottom:16px">첫 이미지를 업로드해 라이브러리를 시작하세요.</div>' +
            '<button class="btn sm primary" id="lib-empty-upload"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v10M7 10l5-5 5 5M5 19h14"/></svg>이미지 업로드</button>';
        }
      } else {
        libGrid.hidden = false; libEmpty.hidden = true;
        libGrid.innerHTML = page.map((m) => cellHTML(m, {})).join('');
        libMore.hidden = libShown >= list.length;
        if (!libMore.hidden) libMore.textContent = '더 보기 (' + (list.length - libShown) + '개 남음)';
      }

      document.getElementById('lib-foot-info').textContent =
        '총 ' + MEDIA.length + '개' + (docCount ? ' · 이 글에 ' + docCount + '개 사용' : '');
    }

    const libOverlay = document.getElementById('library-modal');
    function isLibOpen() { return libOverlay.classList.contains('open'); }
    function refresh() {
      recompute();
      renderPanel();
      if (isLibOpen()) renderLibrary();
    }
    function openLibrary(tab) {
      libTab = tab || 'all'; libQuery = ''; libShown = PAGE;
      if (searchInput) searchInput.value = '';
      renderLibrary();
      window.openModal('library-modal');
    }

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

    /* ---- 삭제 (참조 가드) ---- */
    const delModal = document.getElementById('media-del-modal');
    let pendingDel = null;
    function requestDelete(id) {
      const m = byId(id); if (!m) return;
      if (refElsewhere(m)) {
        const other = m.docs.filter((d) => d !== CUR);
        if (window.toast) window.toast('다른 글에서 사용 중이라 삭제할 수 없습니다 (' + other.length + '개 글)', 'err');
        return;
      }
      pendingDel = id;
      document.getElementById('mdel-name').textContent = m.name;
      document.getElementById('mdel-usedwarn').hidden = !usedHere(m);
      window.openModal('media-del-modal');
    }
    function confirmDelete() {
      const id = pendingDel; pendingDel = null;
      window.closeModal(delModal);
      const i = MEDIA.findIndex((m) => m.id === id);
      if (i < 0) return;
      const m = MEDIA[i];
      editor.querySelectorAll('figure[data-media-id="' + id + '"]').forEach((f) => f.remove());
      MEDIA.splice(i, 1); delete SRC[id];
      refresh();
      if (window.toast) window.toast('“' + m.name + '” 라이브러리에서 삭제됨', 'err');
    }

    /* ---- 이벤트 ---- */
    document.getElementById('tt-library').addEventListener('click', () => openLibrary('all'));
    document.getElementById('open-library').addEventListener('click', () => openLibrary('all'));
    grid.addEventListener('click', (e) => { if (e.target.closest('.lib-cell')) openLibrary('doc'); });

    document.querySelectorAll('.lib-tab').forEach((t) =>
      t.addEventListener('click', () => { libTab = t.dataset.tab; libShown = PAGE; renderLibrary(); })
    );
    if (searchInput) searchInput.addEventListener('input', () => { libQuery = searchInput.value; libShown = PAGE; renderLibrary(); });
    libMore.addEventListener('click', () => { libShown += PAGE; renderLibrary(); });

    libGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = e.target.closest('.lib-cell').dataset.id;
      const act = btn.dataset.act;
      if (act === 'locate') { window.closeModal(libOverlay); setTimeout(() => flashFigure(id), 180); }
      else if (act === 'insert') { insertMedia(byId(id)); }
      else if (act === 'del') { requestDelete(id); }
    });
    libEmpty.addEventListener('click', (e) => {
      if (e.target.closest('#lib-empty-upload')) openUpload(true);
    });
    document.getElementById('mdel-confirm').addEventListener('click', confirmDelete);

    /* ---- 업로드 모달 (진행 상태 포함) ---- */
    const imgModal = document.getElementById('image-modal');
    const dropzone = document.getElementById('img-dropzone');
    const uploading = document.getElementById('dz-uploading');
    const progBar = document.getElementById('dz-progress-bar');
    const pct = document.getElementById('dzu-pct');
    const dzuName = document.getElementById('dzu-name');
    const insertBtn = document.getElementById('img-insert-btn');
    const altInput = document.querySelector('#image-modal input.input');
    let returnToLibrary = false;
    let uploadTimer = null;

    function resetUpload() {
      clearInterval(uploadTimer);
      dropzone.hidden = false; uploading.hidden = true;
      progBar.style.width = '0%'; pct.textContent = '0%';
      insertBtn.disabled = false; insertBtn.textContent = '삽입';
    }
    function openUpload(fromLibrary) {
      returnToLibrary = !!fromLibrary;
      resetUpload();
      if (altInput) altInput.value = '';
      window.openModal('image-modal');
    }

    function doUpload() {
      const alt = (altInput && altInput.value.trim()) || '새 이미지';
      const fmtBtn = document.querySelector('#image-modal .seg-full button.on');
      let fmt = fmtBtn ? fmtBtn.dataset.val : 'auto';
      if (fmt === 'auto') fmt = 'webp';
      dzuName.textContent = (alt.length > 22 ? alt.slice(0, 22) + '…' : alt) + ' 업로드 중…';
      dropzone.hidden = true; uploading.hidden = false;
      insertBtn.disabled = true; insertBtn.textContent = '업로드 중…';

      let p = 0;
      clearInterval(uploadTimer);
      uploadTimer = setInterval(() => {
        p = Math.min(100, p + (8 + Math.random() * 16));
        progBar.style.width = p + '%'; pct.textContent = Math.round(p) + '%';
        if (p >= 100) {
          clearInterval(uploadTimer);
          setTimeout(() => finishUpload(alt, fmt), 220);
        }
      }, 110);
    }
    function finishUpload(alt, fmt) {
      const palettes = [
        ['#34506b','#7f9fc0','#dcc39c'], ['#2c3b2f','#5f7f5a','#bcd0a0'],
        ['#3a2730','#7a4a5e','#d49ab0'], ['#243042','#4a6a8a','#a8c4dd']
      ];
      const ext = fmt === 'original' ? 'jpg' : fmt;
      const m = {
        id: 'm' + (nextN++),
        name: 'upload-' + String(Date.now()).slice(-6) + '.' + ext,
        alt: alt, cap: alt, w: 1920, h: 1080,
        mb: +(1.5 + Math.random() * 2).toFixed(1), fmt: fmt,
        created: new Date().toISOString().slice(0, 10),
        stops: palettes[Math.floor(Math.random() * palettes.length)],
        docs: [CUR]
      };
      MEDIA.unshift(m); SRC[m.id] = thumb(m.stops);
      editor.appendChild(buildFigure(m));
      window.closeModal(imgModal);
      resetUpload();
      refresh();
      if (window.toast) window.toast('“' + m.name + '” 업로드 후 본문에 삽입됨', 'ok');
      if (returnToLibrary) { returnToLibrary = false; setTimeout(() => openLibrary('all'), 180); }
    }

    // 저장 포맷 세그먼트 토글 (admin.js 는 .seg 만 처리 → .seg-full 은 여기서)
    const fmtSeg = document.querySelector('#image-modal .seg-full');
    if (fmtSeg) fmtSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      fmtSeg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
    });

    insertBtn.addEventListener('click', doUpload);
    document.getElementById('lib-upload').addEventListener('click', () => { window.closeModal(libOverlay); setTimeout(() => openUpload(true), 160); });
    // 툴바 이미지 버튼 → 일반 업로드 (라이브러리로 복귀하지 않음)
    const toolbarImg = document.querySelector('.tt-toolbar [data-open-modal="image-modal"]');
    if (toolbarImg) toolbarImg.addEventListener('click', () => { returnToLibrary = false; resetUpload(); });
    // 업로드 모달 닫힐 때 상태 초기화
    imgModal.addEventListener('click', (e) => { if (e.target.closest('[data-close-modal]') || e.target === imgModal) setTimeout(resetUpload, 200); });

    /* ---- 본문 편집 실시간 동기화 ---- */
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
