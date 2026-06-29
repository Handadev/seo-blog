/* =========================================================
   미디어 라이브러리 — 전용 관리 페이지
   · 모든 글에서 업로드한 이미지를 영구 보관·관리
   · 검색 / 사용여부·포맷 필터 / 정렬 / 상세 드로어 / 업로드 / 삭제
   (데모: 실서비스에서는 GET /api/admin/media 페이징 + 업로드 API)
   ========================================================= */
(function () {
  function init() {
    const grid = document.getElementById('ml-grid');
    if (!grid) return;

    /* ---- 영구 라이브러리 데이터 (docs = 이 이미지를 사용 중인 글 제목) ---- */
    const MEDIA = [
      { id:'m1',  name:'ioniq9-front.jpg',         alt:'아이오닉 9 정측면',       w:1920, h:1080, mb:2.4, fmt:'webp',     created:'2026-06-06', stops:['#3b5a7a','#9fb8cf','#e7cda6'], docs:['현대차 아이오닉 9 공개'] },
      { id:'m3',  name:'ioniq9-charging.jpg',      alt:'800V 충전 포트',          w:1600, h:1067, mb:1.8, fmt:'webp',     created:'2026-06-06', stops:['#1f4d44','#2f8a6f','#a8d8c0'], docs:['현대차 아이오닉 9 공개'] },
      { id:'m6',  name:'ioniq9-rear-lights.jpg',   alt:'리어 픽셀 램프',          w:1920, h:1080, mb:2.5, fmt:'avif',     created:'2026-06-06', stops:['#2a1416','#7a1f24','#e8636b'], docs:['현대차 아이오닉 9 공개'] },
      { id:'m2',  name:'ioniq9-interior-3row.jpg', alt:'3열 실내',                w:1920, h:1280, mb:3.1, fmt:'webp',     created:'2026-06-06', stops:['#4a4038','#857565','#d4c4ad'], docs:[] },
      { id:'m22', name:'ioniq9-detail-grille.jpg', alt:'전면 그릴 디테일',        w:1920, h:1280, mb:2.7, fmt:'webp',     created:'2026-06-06', stops:['#2d3340','#5a6678','#c2cad6'], docs:[] },
      { id:'m23', name:'ioniq9-side-profile.jpg',  alt:'측면 실루엣',             w:2400, h:1350, mb:4.1, fmt:'webp',     created:'2026-06-06', stops:['#34506b','#7f9fc0','#dcc39c'], docs:[] },
      { id:'m4',  name:'ioniq9-dashboard.jpg',     alt:'대시보드',                w:1920, h:1080, mb:2.7, fmt:'webp',     created:'2026-06-05', stops:['#1c1f26','#3a3f4d','#cda86a'], docs:['아이오닉 9 디자인 심층 분석'] },
      { id:'m5',  name:'ioniq9-wheel.jpg',         alt:'휠 디테일',               w:1500, h:1500, mb:2.0, fmt:'original', created:'2026-06-05', stops:['#23262b','#4a4f57','#9aa0ab'], docs:[] },
      { id:'m24', name:'ioniq9-night.jpg',         alt:'야간 주행',               w:1920, h:1080, mb:2.9, fmt:'avif',     created:'2026-06-05', stops:['#101521','#26344a','#5f7fae'], docs:[] },
      { id:'m7',  name:'iphone17-pro-heat.jpg',    alt:'아이폰 17 프로 발열 측정', w:2048, h:1365, mb:3.4, fmt:'webp',     created:'2026-06-04', stops:['#2a2a2e','#55555c','#b8b8c0'], docs:['아이폰 17 프로 발열 논란'] },
      { id:'m8',  name:'iphone17-thermal-cam.png', alt:'써모그래피 열화상',       w:1280, h:960,  mb:1.2, fmt:'original', created:'2026-06-04', stops:['#1a0e2e','#7a2d8a','#f0a030'], docs:['아이폰 17 프로 발열 논란'] },
      { id:'m9',  name:'kia-ev5-front.jpg',        alt:'기아 EV5 정면',           w:1920, h:1080, mb:2.6, fmt:'webp',     created:'2026-06-03', stops:['#13261f','#2f6b4f','#9ccfae'], docs:['기아 EV5 국내 출시 임박'] },
      { id:'m10', name:'kia-ev5-interior.jpg',     alt:'기아 EV5 실내',           w:1800, h:1200, mb:2.9, fmt:'webp',     created:'2026-06-03', stops:['#26201a','#5a4a38','#cbb38c'], docs:[] },
      { id:'m11', name:'porsche-macan-ev.jpg',     alt:'포르쉐 마칸 EV',          w:2200, h:1238, mb:3.8, fmt:'avif',     created:'2026-06-02', stops:['#2b1a1d','#7a3b40','#e0a0a4'], docs:['포르쉐 마칸 EV 가격 인하'] },
      { id:'m12', name:'model-y-juniper-1.jpg',    alt:'모델 Y 주니퍼 외장',      w:1920, h:1280, mb:3.0, fmt:'webp',     created:'2026-05-30', stops:['#22282e','#444e58','#cfd6de'], docs:['테슬라 모델 Y 주니퍼 실사용기'] },
      { id:'m13', name:'model-y-juniper-2.jpg',    alt:'모델 Y 후면',             w:1920, h:1280, mb:2.8, fmt:'webp',     created:'2026-05-30', stops:['#2c1518','#6e2b30','#d68a90'], docs:['테슬라 모델 Y 주니퍼 실사용기'] },
      { id:'m14', name:'model-y-interior.jpg',     alt:'모델 Y 실내',             w:1600, h:1067, mb:2.1, fmt:'webp',     created:'2026-05-30', stops:['#1d1f22','#3c4046','#aab0b8'], docs:[] },
      { id:'m15', name:'byd-seal-side.jpg',        alt:'BYD 씰 측면',             w:1920, h:1080, mb:2.5, fmt:'webp',     created:'2026-05-28', stops:['#12283a','#2f5c7e','#a6c4dc'], docs:['BYD 씰 국내 첫 시승'] },
      { id:'m16', name:'galaxy-s26-ultra-cam.jpg', alt:'갤럭시 S26 울트라 카메라', w:2000, h:1333, mb:3.2, fmt:'webp',     created:'2026-05-18', stops:['#201428','#4e2c66','#b890d0'], docs:['갤럭시 S26 울트라 카메라'] },
      { id:'m17', name:'galaxy-s26-zoom-test.jpg', alt:'100배 줌 테스트',         w:1920, h:1080, mb:2.3, fmt:'webp',     created:'2026-05-18', stops:['#1a1a20','#3a3a46','#9a9aaa'], docs:[] },
      { id:'m18', name:'genesis-gv90-front.jpg',   alt:'제네시스 GV90 정면',      w:2048, h:1152, mb:3.6, fmt:'avif',     created:'2026-05-15', stops:['#1c1d22','#3e4150','#c0a878'], docs:['제네시스 GV90 리뷰'] },
      { id:'m19', name:'genesis-gv90-rear.jpg',    alt:'제네시스 GV90 후면',      w:2048, h:1152, mb:3.3, fmt:'avif',     created:'2026-05-15', stops:['#22232a','#474a5a','#a8a0c0'], docs:[] },
      { id:'m20', name:'ev-winter-range-chart.png',alt:'겨울철 주행거리 그래프',   w:1400, h:900,  mb:0.6, fmt:'original', created:'2026-05-22', stops:['#0e1f2e','#21516e','#7fb0cc'], docs:['전기차 겨울철 주행거리'] },
      { id:'m21', name:'800v-charging-curve.png',  alt:'800V 충전 커브',          w:1600, h:1000, mb:0.8, fmt:'original', created:'2026-05-10', stops:['#14261c','#2c6b4a','#90cba6'], docs:[] }
    ];

    let nextN = 30;
    const byId = (id) => MEDIA.find((m) => m.id === id);

    /* ---- 데모 썸네일 ---- */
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
    MEDIA.forEach(srcOf);

    /* ---- 도우미 ---- */
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
    const dimOf = (m) => m.w + '×' + m.h;
    const sizeOf = (m) => m.mb.toFixed(1) + ' MB';
    const fmtLabel = (m) => (m.fmt === 'original' ? '원본' : m.fmt.toUpperCase());
    const isUsed = (m) => m.docs.length > 0;
    const urlOf = (m) => 'https://cdn.wowinfo.kr/media/2026/' + m.name;

    /* ---- 상태 ---- */
    const PAGE = 12;
    let q = '', fUsage = 'all', fFmt = 'all', sort = 'new', shown = PAGE;

    function filtered() {
      let list = MEDIA.slice();
      const s = q.trim().toLowerCase();
      if (s) list = list.filter((m) => m.name.toLowerCase().includes(s) || (m.alt || '').toLowerCase().includes(s));
      if (fUsage === 'used') list = list.filter(isUsed);
      else if (fUsage === 'unused') list = list.filter((m) => !isUsed(m));
      if (fFmt !== 'all') list = list.filter((m) => m.fmt === fFmt);
      if (sort === 'new') list.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
      else if (sort === 'old') list.sort((a, b) => (a.created > b.created ? 1 : a.created < b.created ? -1 : 0));
      else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
      else if (sort === 'size') list.sort((a, b) => b.mb - a.mb);
      return list;
    }

    /* ---- 통계 ---- */
    const stTotal = document.getElementById('st-total');
    const stUsed = document.getElementById('st-used');
    const stUnused = document.getElementById('st-unused');
    const stSize = document.getElementById('st-size');
    const stUnusedCard = document.getElementById('st-unused-card');
    function renderStats() {
      const used = MEDIA.filter(isUsed).length;
      const unused = MEDIA.length - used;
      const total = MEDIA.reduce((s, m) => s + m.mb, 0);
      stTotal.textContent = MEDIA.length;
      stUsed.textContent = used;
      stUnused.textContent = unused;
      stSize.textContent = total.toFixed(1);
      stUnusedCard.classList.toggle('zero', unused === 0);
    }

    /* ---- 그리드 ---- */
    const empty = document.getElementById('ml-empty');
    const more = document.getElementById('ml-more');
    const ICON_GALLERY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.7"/><path d="M21 15l-5-5L5 21"/></svg>';
    const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
    const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg>';

    function cardHTML(m) {
      const used = isUsed(m);
      return (
        '<div class="ml-card" data-id="' + m.id + '">' +
          '<div class="ml-thumb">' +
            '<img src="' + srcOf(m) + '" alt="">' +
            (used
              ? '<span class="ml-badge">' + CHECK + '사용 중</span>'
              : '<span class="ml-badge un">미사용</span>') +
            '<span class="ml-fmt">' + fmtLabel(m) + '</span>' +
          '</div>' +
          '<div class="ml-info">' +
            '<div class="ml-name" title="' + esc(m.name) + '">' + esc(m.name) + '</div>' +
            '<div class="ml-meta">' + dimOf(m) + ' · ' + sizeOf(m) + ' · ' + m.created + '</div>' +
          '</div>' +
        '</div>'
      );
    }

    function render() {
      renderStats();
      const list = filtered();
      const page = list.slice(0, shown);
      if (!list.length) {
        grid.hidden = true; more.hidden = true; empty.hidden = false;
        const searching = q.trim() || fUsage !== 'all' || fFmt !== 'all';
        empty.innerHTML = searching
          ? '<div class="e-ico">' + ICON_SEARCH + '</div><div class="e-ttl">조건에 맞는 이미지가 없습니다</div><div class="e-sub">검색어나 필터를 바꿔보세요.</div>'
          : '<div class="e-ico">' + ICON_GALLERY + '</div><div class="e-ttl">아직 업로드한 이미지가 없습니다</div><div class="e-sub">오른쪽 위 ‘업로드’로 첫 이미지를 추가하세요.</div>';
      } else {
        grid.hidden = false; empty.hidden = true;
        grid.innerHTML = page.map(cardHTML).join('');
        more.hidden = shown >= list.length;
        if (!more.hidden) more.textContent = '더 보기 (' + (list.length - shown) + '개 남음)';
      }
    }

    /* ---- 상세 드로어 ---- */
    const drawer = document.getElementById('ml-drawer');
    const drawerOv = document.getElementById('ml-drawer-ov');
    let curId = null;

    function openDrawer(id) {
      const m = byId(id); if (!m) return;
      curId = id;
      document.getElementById('dr-name').textContent = m.name;
      document.getElementById('dr-img').src = srcOf(m);
      document.getElementById('dr-img').alt = m.alt || '';
      document.getElementById('dr-alt').value = m.alt || '';
      document.getElementById('dr-url').value = urlOf(m);
      document.getElementById('dr-chips').innerHTML =
        (isUsed(m) ? '<span class="ml-dr-chip ok">' + CHECK + ' 사용 중</span>' : '<span class="ml-dr-chip">미사용</span>') +
        '<span class="ml-dr-chip">' + fmtLabel(m) + '</span>' +
        '<span class="ml-dr-chip">' + dimOf(m) + '</span>' +
        '<span class="ml-dr-chip">' + sizeOf(m) + '</span>' +
        '<span class="ml-dr-chip">' + m.created + '</span>';
      const usage = document.getElementById('dr-usage');
      const usageN = document.getElementById('dr-usage-n');
      if (m.docs.length) {
        usageN.textContent = '· ' + m.docs.length + '개';
        usage.innerHTML = m.docs.map((t) =>
          '<a href="editor.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5"/></svg>' +
          esc(t) + '<span class="arr">›</span></a>'
        ).join('');
      } else {
        usageN.textContent = '';
        usage.innerHTML = '<div class="ml-usage-empty">아직 어떤 글에도 사용되지 않았습니다.</div>';
      }
      drawer.classList.add('open'); drawerOv.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
    }
    function closeDrawer() {
      drawer.classList.remove('open'); drawerOv.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true'); curId = null;
    }

    grid.addEventListener('click', (e) => {
      const card = e.target.closest('.ml-card');
      if (card) openDrawer(card.dataset.id);
    });
    document.getElementById('dr-close').addEventListener('click', closeDrawer);
    drawerOv.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer.classList.contains('open')) closeDrawer(); });

    document.getElementById('dr-alt').addEventListener('change', (e) => {
      const m = byId(curId); if (!m) return;
      m.alt = e.target.value.trim();
      if (window.toast) window.toast('대체 텍스트가 저장되었습니다', 'ok');
    });
    document.getElementById('dr-copy').addEventListener('click', () => {
      const v = document.getElementById('dr-url').value;
      if (navigator.clipboard) navigator.clipboard.writeText(v).catch(() => {});
      if (window.toast) window.toast('파일 URL이 복사되었습니다', 'ok');
    });
    document.getElementById('dr-download').addEventListener('click', () => {
      const m = byId(curId); if (!m) return;
      if (window.toast) window.toast('“' + m.name + '” 다운로드를 시작합니다 — 데모', 'ok');
    });

    /* ---- 삭제 ---- */
    const delModal = document.getElementById('del-modal');
    let pendingDel = null;
    document.getElementById('dr-delete').addEventListener('click', () => {
      const m = byId(curId); if (!m) return;
      pendingDel = curId;
      document.getElementById('del-name').textContent = m.name;
      const warn = document.getElementById('del-usedwarn');
      if (isUsed(m)) {
        warn.hidden = false;
        document.getElementById('del-usedwarn-text').textContent =
          '현재 ' + m.docs.length + '개 글에서 사용 중입니다. 삭제하면 해당 글의 이미지도 깨집니다.';
      } else {
        warn.hidden = true;
      }
      window.openModal('del-modal');
    });
    document.getElementById('del-confirm').addEventListener('click', () => {
      const id = pendingDel; pendingDel = null;
      window.closeModal(delModal);
      const i = MEDIA.findIndex((m) => m.id === id);
      if (i < 0) return;
      const m = MEDIA[i];
      MEDIA.splice(i, 1); delete SRC[id];
      closeDrawer();
      render();
      if (window.toast) window.toast('“' + m.name + '” 라이브러리에서 삭제됨', 'err');
    });

    /* ---- 필터/검색/정렬 ---- */
    const search = document.getElementById('ml-search');
    search.addEventListener('input', () => { q = search.value; shown = PAGE; render(); });
    document.getElementById('ml-usage').addEventListener('change', (e) => { fUsage = e.target.value; shown = PAGE; render(); });
    document.getElementById('ml-fmt').addEventListener('change', (e) => { fFmt = e.target.value; shown = PAGE; render(); });
    document.getElementById('ml-sort').addEventListener('change', (e) => { sort = e.target.value; shown = PAGE; render(); });
    more.addEventListener('click', () => { shown += PAGE; render(); });

    /* ---- 업로드 (1장, 모달) ---- */
    const ulModal = document.getElementById('upload-modal');
    const ulDrop = document.getElementById('ul-dropzone');
    const ulFile = document.getElementById('ul-file');
    const ulUp = document.getElementById('ul-uploading');
    const ulBar = document.getElementById('ul-bar');
    const ulPct = document.getElementById('ul-pct');
    const ulName = document.getElementById('ul-name');
    const ulAlt = document.getElementById('ul-alt');
    const ulSubmit = document.getElementById('ul-submit');
    const ulFmt = document.getElementById('ul-fmt');
    let ulTimer = null;
    let pendingFile = null;   // 선택/드롭된 파일

    const PAL = [
      ['#34506b','#7f9fc0','#dcc39c'], ['#2c3b2f','#5f7f5a','#bcd0a0'],
      ['#3a2730','#7a4a5e','#d49ab0'], ['#243042','#4a6a8a','#a8c4dd']
    ];
    const baseName = (fn) => fn.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();

    function resetUpload() {
      clearInterval(ulTimer);
      pendingFile = null;
      ulDrop.hidden = false; ulUp.hidden = true;
      ulBar.style.width = '0%'; ulPct.textContent = '0%';
      ulSubmit.disabled = false; ulSubmit.textContent = '업로드';
      ulDrop.classList.remove('drag');
      ulDrop.querySelector('.dz-main').textContent = '파일을 끌어다 놓거나 클릭해 선택';
      ulFile.value = '';
    }
    document.getElementById('ml-upload-btn').addEventListener('click', () => { resetUpload(); ulAlt.value = ''; window.openModal('upload-modal'); });
    ulModal.addEventListener('click', (e) => { if (e.target.closest('[data-close-modal]') || e.target === ulModal) setTimeout(resetUpload, 200); });
    ulFmt.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      ulFmt.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
    });

    // 모달 내 파일 선택 / 드롭 (1장)
    ulDrop.addEventListener('click', () => ulFile.click());
    ulFile.addEventListener('change', () => { if (ulFile.files[0]) pickFile(ulFile.files[0]); });
    ['dragenter', 'dragover'].forEach((ev) => ulDrop.addEventListener(ev, (e) => { e.preventDefault(); ulDrop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => ulDrop.addEventListener(ev, (e) => { e.preventDefault(); if (ev !== 'dragleave' || e.target === ulDrop) ulDrop.classList.remove('drag'); }));
    ulDrop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f && f.type.startsWith('image/')) pickFile(f); });

    function pickFile(file) {
      pendingFile = file;
      ulDrop.querySelector('.dz-main').textContent = file.name;
      if (!ulAlt.value.trim()) ulAlt.value = baseName(file.name);
    }

    function doUpload() {
      const alt = (ulAlt.value.trim()) || (pendingFile ? baseName(pendingFile.name) : '') || '새 이미지';
      const fmtBtn = ulFmt.querySelector('button.on');
      let fmt = fmtBtn ? fmtBtn.dataset.val : 'auto';
      if (fmt === 'auto') fmt = 'webp';
      ulName.textContent = (alt.length > 22 ? alt.slice(0, 22) + '…' : alt) + ' 업로드 중…';
      ulDrop.hidden = true; ulUp.hidden = false;
      ulSubmit.disabled = true; ulSubmit.textContent = '업로드 중…';
      let p = 0;
      clearInterval(ulTimer);
      ulTimer = setInterval(() => {
        p = Math.min(100, p + (8 + Math.random() * 16));
        ulBar.style.width = p + '%'; ulPct.textContent = Math.round(p) + '%';
        if (p >= 100) { clearInterval(ulTimer); setTimeout(() => finishUpload(alt, fmt), 220); }
      }, 110);
    }
    function finishUpload(alt, fmt) {
      const objUrl = pendingFile ? URL.createObjectURL(pendingFile) : null;
      const mb = pendingFile ? +Math.max(0.1, pendingFile.size / (1024 * 1024)).toFixed(1) : +(1.5 + Math.random() * 2).toFixed(1);
      const ext = fmt === 'original' ? 'jpg' : fmt;
      const stops = PAL[Math.floor(Math.random() * PAL.length)];
      const m = {
        id: 'm' + (nextN++),
        name: 'upload-' + String(Date.now()).slice(-6) + '.' + ext,
        alt: alt, w: 1920, h: 1080,
        mb: mb, fmt: fmt,
        created: new Date().toISOString().slice(0, 10),
        stops: stops, docs: []
      };
      MEDIA.unshift(m); SRC[m.id] = objUrl || thumb(m.stops);
      window.closeModal(ulModal);
      resetUpload();
      shown = PAGE; q = ''; fUsage = 'all'; fFmt = 'all';
      search.value = '';
      document.getElementById('ml-usage').value = 'all';
      document.getElementById('ml-fmt').value = 'all';
      render();
      if (window.toast) window.toast('“' + m.name + '” 업로드 완료', 'ok');
    }
    ulSubmit.addEventListener('click', doUpload);

    /* ---- 화면 드래그&드롭으로 바로 첨부 (여러 장) ---- */
    const MAX_MB = 10;
    const dropmask = document.getElementById('ml-dropmask');
    const pageBody = document.getElementById('ml-page');
    let dragDepth = 0;

    const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');

    window.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      if (ulModal.classList.contains('open')) return;   // 모달 열린 동안은 모달 드롭존이 처리
      dragDepth++;
      dropmask.classList.add('show');
    });
    window.addEventListener('dragover', (e) => { if (hasFiles(e) && dropmask.classList.contains('show')) e.preventDefault(); });
    window.addEventListener('dragleave', (e) => {
      if (!dropmask.classList.contains('show')) return;
      dragDepth--;
      if (dragDepth <= 0) { dragDepth = 0; dropmask.classList.remove('show'); }
    });
    window.addEventListener('drop', (e) => {
      if (!dropmask.classList.contains('show')) return;
      e.preventDefault();
      dragDepth = 0;
      dropmask.classList.remove('show');
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) attachDropped(files);
    });

    // 드롭된 이미지를 즉시 라이브러리에 첨부
    function attachDropped(fileList) {
      const imgs = [...fileList].filter((f) => f.type.startsWith('image/'));
      if (!imgs.length) { if (window.toast) window.toast('이미지 파일만 첨부할 수 있어요', 'warn'); return; }
      let added = 0, rejected = 0;
      // 최신순으로 정렬되도록 역순 unshift
      imgs.forEach((file) => {
        const mb = +Math.max(0.1, file.size / (1024 * 1024)).toFixed(1);
        if (mb > MAX_MB) { rejected++; return; }
        const m = {
          id: 'm' + (nextN++),
          name: file.name,
          alt: baseName(file.name) || '새 이미지',
          w: 1920, h: 1080, mb: mb, fmt: 'webp',
          created: new Date().toISOString().slice(0, 10),
          stops: PAL[Math.floor(Math.random() * PAL.length)], docs: []
        };
        MEDIA.unshift(m); SRC[m.id] = URL.createObjectURL(file);
        added++;
      });
      if (added) {
        shown = PAGE; q = ''; fUsage = 'all'; fFmt = 'all';
        search.value = '';
        document.getElementById('ml-usage').value = 'all';
        document.getElementById('ml-fmt').value = 'all';
        render();
        if (window.toast) window.toast(added > 1 ? added + '개 이미지를 첨부했어요' : '이미지를 첨부했어요', 'ok');
      }
      if (rejected && window.toast) window.toast(rejected + '개는 10MB를 넘어 제외됐어요', 'warn');
    }

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
