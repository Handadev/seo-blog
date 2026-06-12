/* 와우인포 Admin — 홈 레이아웃 빌더 */
(function () {
  'use strict';

  const SVG = {
    hero: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="11" rx="2"/><path d="M3 19h12M3 22h8"/></svg>',
    feed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="6" height="6" rx="1"/><path d="M12 5h9M12 8h6"/><rect x="3" y="14" width="6" height="6" rx="1"/><path d="M12 15h9M12 18h6"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    category: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    ranking: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg>',
    ad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 14V10l2 4 2-4v4M15 10v4h2"/></svg>',
    newsletter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>'
  };

  const CATALOG = {
    hero:       { name: '히어로 (헤드라인)', desc: '대표 기사 1건을 크게', icon: SVG.hero, defaults: { title: '오늘의 헤드라인', source: 'manual' } },
    feed:       { name: '게시글 리스트', desc: '썸네일+요약 가로형 리스트', icon: SVG.feed, defaults: { title: '최신 소식', sort: 'latest', category: 'all', count: 5, inAd: true } },
    grid:       { name: '게시글 그리드', desc: '카드형 그리드', icon: SVG.grid, defaults: { title: '추천 기사', sort: 'popular', category: 'all', count: 6, cols: 3 } },
    category:   { name: '카테고리 묶음', desc: '특정 카테고리 최신글', icon: SVG.category, defaults: { title: '자동차', category: '자동차', count: 4, cols: 2 } },
    ranking:    { name: '인기글 랭킹', desc: '조회수 TOP 리스트', icon: SVG.ranking, defaults: { title: '지금 가장 많이 본', count: 5 } },
    ad:         { name: '광고 배너', desc: '문의받은 직접 판매 배너·이미지+링크', icon: SVG.ad, defaults: { format: 'inarticle', image: '', href: '', advertiser: '', alt: '', newtab: true, nofollow: true, start: '', end: '' } },
    newsletter: { name: '뉴스레터 CTA', desc: '구독 유도 박스', icon: SVG.newsletter, defaults: { title: '뉴스레터 구독' } }
  };

  const CATEGORIES = ['all', '자동차', 'IT·테크', '리뷰', '전기차', '모빌리티'];
  const SORTS = { latest: '최신순', popular: '조회수순', title: '제목순' };
  const AD_FORMATS = { leaderboard: '리더보드 970×90', inarticle: '인아티클 336×280', infeed: '인피드 네이티브', box: '사각형 300×250' };

  let uid = 1;
  const seed = () => ([
    { id: uid++, type: 'ad', enabled: true, opts: { format: 'leaderboard', image: '', href: '', advertiser: '', alt: '', newtab: true, nofollow: true, start: '', end: '' } },
    { id: uid++, type: 'hero', enabled: true, opts: { title: '오늘의 헤드라인', source: 'manual' } },
    { id: uid++, type: 'feed', enabled: true, opts: { title: '최신 소식', sort: 'latest', category: 'all', count: 5, inAd: true } },
    { id: uid++, type: 'ad', enabled: true, opts: { format: 'inarticle', image: '', href: '', advertiser: '', alt: '', newtab: true, nofollow: true, start: '', end: '' } },
    { id: uid++, type: 'grid', enabled: true, opts: { title: '주목할 리뷰', sort: 'popular', category: '리뷰', count: 3, cols: 3 } },
    { id: uid++, type: 'category', enabled: false, opts: { title: '자동차', category: '자동차', count: 4, cols: 2 } },
    { id: uid++, type: 'ranking', enabled: false, opts: { title: '지금 가장 많이 본', count: 5 } },
    { id: uid++, type: 'newsletter', enabled: false, opts: { title: '뉴스레터 구독' } }
  ]);

  const LS_KEY = 'wowadmin-home-layout';
  let blocks = seed();
  let dirty = false;
  let device = 'desktop';

  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved && Array.isArray(saved.blocks)) { blocks = saved.blocks; uid = saved.uid || (blocks.length + 1); }
  } catch (e) {}

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function summary(b) {
    const o = b.opts;
    switch (b.type) {
      case 'hero': return (o.source === 'auto' ? '자동 · 최신 헤드라인' : '수동 선택') ;
      case 'feed': return `${SORTS[o.sort]} · ${o.category === 'all' ? '전체' : o.category} · ${o.count}개${o.inAd ? ' · 인피드 광고' : ''}`;
      case 'grid': return `${SORTS[o.sort]} · ${o.category === 'all' ? '전체' : o.category} · ${o.count}개 · ${o.cols}열`;
      case 'category': return `${o.category} · ${o.count}개 · ${o.cols}열`;
      case 'ranking': return `조회수 TOP ${o.count}`;
      case 'ad': {
        const who = o.advertiser ? ' · ' + o.advertiser : '';
        const st = adStatus(o);
        const stTxt = st ? ' · ' + st.label : '';
        return AD_FORMATS[o.format] + who + (o.image ? '' : ' · 이미지 없음') + stTxt;
      }
      case 'newsletter': return '이메일 구독 폼';
      default: return '';
    }
  }
  function blockName(b) {
    if ((b.type === 'category' || b.type === 'feed' || b.type === 'grid') && b.opts.title) return b.opts.title;
    return CATALOG[b.type].name;
  }

  /* ---------------- option editors ---------------- */
  function optRow(label, control) { return `<div class="bc-row"><span class="label">${label}</span><div>${control}</div></div>`; }
  function optRowFull(label, control) { return `<div class="bc-row bc-row-full"><span class="label">${label}</span><div>${control}</div></div>`; }
  function adStatus(o) {
    if (!o || (!o.start && !o.end)) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const s = o.start ? new Date(o.start + 'T00:00:00') : null;
    const e = o.end ? new Date(o.end + 'T00:00:00') : null;
    if (e && e < today) return { key: 'ended', label: '게재 종료' };
    if (s && s > today) return { key: 'scheduled', label: '게재 예정' };
    return { key: 'live', label: '게재중' };
  }
  function imageControl(b) {
    const o = b.opts;
    const dim = AD_FORMATS[o.format] || '';
    if (o.image) {
      return `<div class="ad-img"><img src="${esc(o.image)}" alt="">
        <div class="ad-img-tools">
          <button class="btn sm" data-img-pick="${b.id}">변경</button>
          <button class="btn sm danger-ghost" data-img-clear="${b.id}">제거</button>
        </div></div>
        <input type="file" accept="image/*" data-img-input="${b.id}" hidden>`;
    }
    return `<button type="button" class="dropzone ad-dz" data-img-pick="${b.id}">
        <div class="dz-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 16l-5-5L5 19"/></svg></div>
        <div class="dz-main">배너 이미지 업로드</div>
        <div class="dz-sub">클릭하여 선택 · ${esc(dim)} 권장</div>
      </button>
      <input type="file" accept="image/*" data-img-input="${b.id}" hidden>`;
  }
  function readImageFile(file, cb) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        let w = img.width, h = img.height;
        if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        try { cb(c.toDataURL('image/jpeg', 0.82)); } catch (e) { cb(reader.result); }
      };
      img.onerror = () => cb(reader.result);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  function selectEl(key, map, val) {
    const opts = Object.keys(map).map((k) => `<option value="${k}"${k === val ? ' selected' : ''}>${map[k]}</option>`).join('');
    return `<select class="select" data-opt="${key}">${opts}</select>`;
  }
  function catSelect(val) {
    const opts = CATEGORIES.map((c) => `<option value="${c}"${c === val ? ' selected' : ''}>${c === 'all' ? '전체' : c}</option>`).join('');
    return `<select class="select" data-opt="category">${opts}</select>`;
  }
  function numEl(key, val, min, max) { return `<input class="input" type="number" data-opt="${key}" value="${val}" min="${min}" max="${max}">`; }
  function colSeg(val) {
    return `<div class="seg" data-opt-seg="cols">${[2, 3, 4].map((n) => `<button data-v="${n}"${n === val ? ' class="on"' : ''}>${n}열</button>`).join('')}</div>`;
  }

  function editor(b) {
    const o = b.opts;
    let rows = '';
    if (b.type !== 'ad') rows += optRow('제목', `<input class="input" data-opt="title" value="${esc(o.title || '')}">`);
    if (b.type === 'hero') rows += optRow('기사 선택', selectEl('source', { auto: '자동 · 최신 헤드라인', manual: '수동 선택' }, o.source));
    if (b.type === 'feed' || b.type === 'grid') {
      rows += optRow('정렬', selectEl('sort', SORTS, o.sort));
      rows += optRow('카테고리', catSelect(o.category));
    }
    if (b.type === 'category') rows += optRow('카테고리', catSelect(o.category));
    if (b.type === 'feed' || b.type === 'grid' || b.type === 'category' || b.type === 'ranking') rows += optRow('개수', numEl('count', o.count, 1, 12));
    if (b.type === 'grid' || b.type === 'category') rows += optRow('열 수', colSeg(o.cols));
    if (b.type === 'feed') rows += optRow('인피드 광고', `<button class="switch${o.inAd ? ' on' : ''}" data-opt-switch="inAd"></button>`);
    if (b.type === 'ad') {
      rows += `<div class="bc-note">애드센스 자동 광고는 사이트 전역에 자동으로 붙습니다. 이 블록은 <b>직접 판매(문의받은) 배너</b>를 게재하는 자리입니다.</div>`;
      rows += optRow('형식·크기', selectEl('format', AD_FORMATS, o.format));
      rows += optRowFull('광고 이미지', imageControl(b));
      rows += optRow('광고주', `<input class="input" data-opt="advertiser" value="${esc(o.advertiser || '')}" placeholder="예: 현대모비스">`);
      rows += optRow('연결 링크', `<input class="input" data-opt="href" value="${esc(o.href || '')}" placeholder="https://">`);
      rows += optRow('대체 텍스트', `<input class="input" data-opt="alt" value="${esc(o.alt || '')}" placeholder="광고 설명(접근성)">`);
      rows += optRow('게재 시작', `<input class="input" type="date" data-opt="start" value="${esc(o.start || '')}">`);
      rows += optRow('게재 종료', `<input class="input" type="date" data-opt="end" value="${esc(o.end || '')}">`);
      rows += optRow('새 탭으로', `<button class="switch${o.newtab !== false ? ' on' : ''}" data-opt-switch="newtab"></button>`);
      rows += optRow('nofollow', `<button class="switch${o.nofollow !== false ? ' on' : ''}" data-opt-switch="nofollow"></button>`);
      rows += `<div class="bc-note">유료·제휴 링크는 <code>rel="sponsored nofollow"</code> 적용이 검색엔진 정책에 맞습니다. 신뢰할 수 있는 제휴처에 <b>백링크(링크 주스)를 넘기려면 끄세요.</b></div>`;
    }
    if (b.type === 'newsletter') rows += optRow('설명', `<input class="input" data-opt="desc" value="${esc(o.desc || '매주 핵심 소식을 메일함으로')}">`);
    return rows;
  }

  /* ---------------- block list render ---------------- */
  function renderList() {
    const list = $('#block-list');
    const openIds = new Set([...list.querySelectorAll('.block-card.open')].map((c) => +c.dataset.id));
    list.innerHTML = blocks.map((b, i) => {
      const c = CATALOG[b.type];
      return `<div class="block-card${b.enabled ? '' : ' off'}" data-id="${b.id}" draggable="true">
        <div class="bc-head">
          <span class="bc-handle" title="드래그하여 순서 변경"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg></span>
          <span class="bc-ico">${c.icon}</span>
          <span class="bc-meta"><span class="bc-titleline"><span class="bc-name">${esc(blockName(b))}</span>${statusPill(b)}</span><span class="bc-sum">${esc(summary(b))}</span></span>
          <span class="bc-actions">
            <button class="switch${b.enabled ? ' on' : ''}" data-toggle="${b.id}" title="표시/숨김"></button>
            <button class="icon-btn sm bare bc-expand" data-expand="${b.id}" title="옵션"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></button>
            <button class="icon-btn sm bare" data-remove="${b.id}" title="삭제"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
          </span>
        </div>
        <div class="bc-body">${editor(b)}</div>
      </div>`;
    }).join('');
    openIds.forEach((id) => { const c = list.querySelector(`.block-card[data-id="${id}"]`); if (c) c.classList.add('open'); });
    bindList();
  }

  function bindList() {
    const list = $('#block-list');
    list.querySelectorAll('.block-card').forEach((card) => {
      const id = +card.dataset.id;
      const b = blocks.find((x) => x.id === id);

      card.querySelector('[data-toggle]').addEventListener('click', (e) => { e.stopPropagation(); b.enabled = !b.enabled; markDirty(); renderList(); renderPreview(); });
      card.querySelector('[data-expand]').addEventListener('click', (e) => { e.stopPropagation(); card.classList.toggle('open'); });
      card.querySelector('[data-remove]').addEventListener('click', (e) => { e.stopPropagation(); blocks = blocks.filter((x) => x.id !== id); markDirty(); renderList(); renderPreview(); });

      // option inputs
      card.querySelectorAll('[data-opt]').forEach((inp) => {
        inp.addEventListener('input', () => {
          let v = inp.value;
          if (inp.type === 'number') v = Math.max(+inp.min || 1, Math.min(+inp.max || 99, +v || 1));
          b.opts[inp.dataset.opt] = v;
          if (inp.dataset.opt === 'start' || inp.dataset.opt === 'end') { markDirty(); renderList(); renderPreview(); }
          else { updateCardMeta(card, b); markDirty(); renderPreview(); }
        });
      });
      card.querySelectorAll('[data-opt-switch]').forEach((sw) => {
        sw.addEventListener('click', (e) => { e.stopPropagation(); sw.classList.toggle('on'); b.opts[sw.dataset.optSwitch] = sw.classList.contains('on'); updateCardMeta(card, b); markDirty(); renderPreview(); });
      });
      card.querySelectorAll('[data-opt-seg]').forEach((seg) => {
        seg.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', (e) => {
          e.stopPropagation();
          seg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
          btn.classList.add('on');
          b.opts[seg.dataset.optSeg] = seg.dataset.segStr ? btn.dataset.v : +btn.dataset.v;
          markDirty();
          if (seg.dataset.rerender) { renderList(); renderPreview(); }
          else { updateCardMeta(card, b); renderPreview(); }
        }));
      });

      // direct-ad image upload
      card.querySelectorAll('[data-img-pick]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const inp = card.querySelector(`[data-img-input="${btn.dataset.imgPick}"]`);
        if (inp) inp.click();
      }));
      card.querySelectorAll('[data-img-input]').forEach((inp) => inp.addEventListener('change', () => {
        const file = inp.files && inp.files[0];
        if (!file) return;
        readImageFile(file, (dataUrl) => { b.opts.image = dataUrl; markDirty(); renderList(); renderPreview(); });
      }));
      card.querySelectorAll('[data-img-clear]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation(); b.opts.image = ''; markDirty(); renderList(); renderPreview();
      }));

      // drag reorder
      card.addEventListener('dragstart', (e) => { dragId = id; card.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
      card.addEventListener('dragend', () => { card.classList.remove('dragging'); list.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target')); });
      card.addEventListener('dragover', (e) => { e.preventDefault(); if (id !== dragId) card.classList.add('drop-target'); });
      card.addEventListener('dragleave', () => card.classList.remove('drop-target'));
      card.addEventListener('drop', (e) => {
        e.preventDefault(); card.classList.remove('drop-target');
        if (dragId == null || dragId === id) return;
        const from = blocks.findIndex((x) => x.id === dragId);
        const moved = blocks.splice(from, 1)[0];
        let to = blocks.findIndex((x) => x.id === id);
        const rect = card.getBoundingClientRect();
        if (e.clientY > rect.top + rect.height / 2) to += 1;
        blocks.splice(to, 0, moved);
        dragId = null; markDirty(); renderList(); renderPreview();
      });
    });
  }
  let dragId = null;

  function statusPill(b) {
    if (b.type !== 'ad') return '';
    const st = adStatus(b.opts);
    if (!st) return '';
    return `<span class="ad-pill ${st.key}">${st.label}</span>`;
  }
  function updateCardMeta(card, b) {
    card.querySelector('.bc-name').textContent = blockName(b);
    card.querySelector('.bc-sum').textContent = summary(b);
  }

  /* ---------------- preview render ---------------- */
  function line(cls) { return `<div class="pv-line ${cls || ''}"></div>`; }
  function sectionHead(title) { return `<div class="pvb-section-head"><div class="h" style="width:auto;padding:0 2px;background:none"><span style="font-size:11px;font-weight:800;color:var(--text)">${esc(title)}</span></div><div class="more"></div></div>`; }

  function pvBlock(b) {
    const o = b.opts;
    const cap = (n) => Math.min(n, device === 'mobile' ? 4 : 6);
    switch (b.type) {
      case 'hero':
        return `<div class="pvb"><div class="pvb-label"><span class="dot"></span>${esc(o.title)}</div>
          <div class="pv-hero"><div class="img"></div><div class="tx"><div class="pv-chip"></div>${line('t')}${line('')}${line('sm')}</div></div></div>`;
      case 'feed': {
        let rows = '';
        const total = cap(o.count);
        for (let i = 0; i < total; i++) {
          rows += `<div class="pv-feedrow"><div class="img"></div><div class="tx"><div class="pv-chip"></div>${line('t')}${line('sm')}</div></div>`;
          if (o.inAd && i === 1) rows += `<div class="pv-ad" style="margin:8px 0">AdSense · In-feed</div>`;
        }
        return `<div class="pvb">${sectionHead(o.title)}<div>${rows}</div></div>`;
      }
      case 'grid':
      case 'category': {
        const cols = device === 'mobile' ? 2 : (o.cols || 3);
        let cards = '';
        for (let i = 0; i < cap(o.count); i++) cards += `<div class="pv-card"><div class="img"></div><div class="tx"><div class="pv-chip"></div>${line('t')}${line('sm')}</div></div>`;
        return `<div class="pvb">${sectionHead(o.title)}<div class="pv-gridwrap" style="grid-template-columns:repeat(${cols},1fr)">${cards}</div></div>`;
      }
      case 'ranking': {
        let rows = '';
        for (let i = 0; i < cap(o.count); i++) rows += `<div class="pv-rankrow"><span class="n">${i + 1}</span><div style="flex:1">${line('')}</div></div>`;
        return `<div class="pvb">${sectionHead(o.title)}<div class="pv-rank">${rows}</div></div>`;
      }
      case 'ad': {
        const st = adStatus(o);
        const ended = st && st.key === 'ended';
        if (o.image) return `<div class="pvb"><div class="pv-adimg${ended ? ' ended' : ''}"><img src="${esc(o.image)}" alt="${esc(o.alt || '')}"><span class="pv-adtag">AD${o.advertiser ? ' · ' + esc(o.advertiser) : ''}</span>${ended ? '<span class="pv-adover">게재 종료</span>' : ''}</div></div>`;
        return `<div class="pvb"><div class="pv-ad${o.format === 'box' || o.format === 'inarticle' ? ' tall' : ''}">직접 광고 · ${AD_FORMATS[o.format]} · 이미지 미설정</div></div>`;
      }
      case 'newsletter':
        return `<div class="pvb"><div class="pv-news"><div style="font-size:11px;font-weight:800">${esc(o.title)}</div>${line('sm')}<div style="height:26px;border-radius:6px;background:var(--surface-3)"></div></div></div>`;
      default: return '';
    }
  }

  function renderPreview() {
    const enabled = blocks.filter((b) => b.enabled);
    const body = enabled.length
      ? enabled.map(pvBlock).join('')
      : '<div class="pv-empty">표시할 블록이 없습니다.<br>왼쪽에서 블록을 추가하거나 켜세요.</div>';
    $('#pv-body').innerHTML = body;
    $('#pv-count').textContent = enabled.length + '개 블록 표시 중';
  }

  /* ---------------- dirty / apply / reset ---------------- */
  function markDirty() { dirty = true; $('#dirty-dot').classList.remove('hide'); }
  function apply() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ blocks: blocks, uid: uid })); } catch (e) {}
    dirty = false; $('#dirty-dot').classList.add('hide');
    if (window.toast) window.toast('홈 구성이 적용되었습니다', 'ok');
  }
  function reset() {
    blocks = seed(); dirty = false; $('#dirty-dot').classList.add('hide');
    renderList(); renderPreview();
    if (window.toast) window.toast('기본 구성으로 되돌렸습니다', 'ok');
  }

  /* ---------------- add block ---------------- */
  function buildPicker() {
    const grid = $('#type-grid');
    if (!grid) return;
    grid.innerHTML = Object.keys(CATALOG).map((t) => {
      const c = CATALOG[t];
      return `<button class="type-opt" data-add-type="${t}"><span class="ti">${c.icon}</span><span><h4>${c.name}</h4><p>${c.desc}</p></span></button>`;
    }).join('');
    grid.querySelectorAll('[data-add-type]').forEach((btn) => btn.addEventListener('click', () => {
      const t = btn.dataset.addType;
      blocks.push({ id: uid++, type: t, enabled: true, opts: Object.assign({}, CATALOG[t].defaults) });
      markDirty(); renderList(); renderPreview();
      const ov = document.getElementById('add-modal'); if (ov) ov.classList.remove('open');
      const card = $('#block-list .block-card:last-child');
      if (card) card.scrollIntoView({ block: 'nearest' });
    }));
  }

  /* ---------------- device toggle ---------------- */
  function setDevice(d) {
    device = d;
    document.querySelector('.preview-frame').className = 'preview-frame ' + d;
    document.querySelectorAll('[data-device]').forEach((b) => b.classList.toggle('on', b.dataset.device === d));
    renderPreview();
  }

  /* ---------------- init ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('block-list')) return;
    buildPicker();
    renderList();
    renderPreview();
    $('#apply-btn').addEventListener('click', apply);
    $('#reset-btn').addEventListener('click', reset);
    document.querySelectorAll('[data-device]').forEach((b) => b.addEventListener('click', () => setDevice(b.dataset.device)));
  });
})();
