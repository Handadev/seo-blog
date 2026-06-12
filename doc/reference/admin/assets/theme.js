/* 와우인포 Admin — 테마 스튜디오 (사이트 전체 톤 조절) */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const LS_KEY = 'wowadmin-theme-config';

  /* ---------------- 데이터 ----------------
     실제 운영에서는 카테고리 목록을 API로 받아옵니다.
     여기서는 카테고리 관리 페이지와 동일한 목록을 사용합니다.
     accent:true 인 카테고리는 강조색을 그대로 따릅니다(리뷰). */
  const CATEGORIES = [
    { slug: 'cars',    name: '자동차'   },
    { slug: 'it-tech', name: 'IT·테크'  },
    { slug: 'reviews', name: '리뷰', accent: true },
    { slug: 'ev',      name: '전기차'   },
    { slug: 'mobility',name: '모빌리티' },
  ];
  const editableCats = () => CATEGORIES.filter((c) => !c.accent);

  // 배경 톤: 중성색의 색조(hue)와 미세 채도(chroma)
  const TONES = {
    warm:    { h: 70,  c: 0.005 },
    neutral: { h: 250, c: 0.0   },
    cool:    { h: 255, c: 0.007 },
  };

  const FONTS = {
    pretendard: { name: 'Pretendard', stack: '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif' },
    system:     { name: '시스템',      stack: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Apple SD Gothic Neo", sans-serif' },
    serif:      { name: '명조 (Serif)', stack: '"Noto Serif KR", "Nanum Myeongjo", Georgia, serif' },
  };

  // 강조색 큐레이션 팔레트
  const ACCENTS = [
    { name: '앰버',     v: 'oklch(0.70 0.16 65)'  },
    { name: '오렌지',   v: 'oklch(0.68 0.17 47)'  },
    { name: '코랄',     v: 'oklch(0.66 0.18 28)'  },
    { name: '로즈',     v: 'oklch(0.62 0.21 14)'  },
    { name: '바이올렛', v: 'oklch(0.56 0.20 300)' },
    { name: '블루',     v: 'oklch(0.60 0.16 250)' },
    { name: '틸',       v: 'oklch(0.62 0.10 200)' },
    { name: '그린',     v: 'oklch(0.60 0.13 155)' },
    { name: '슬레이트', v: 'oklch(0.42 0.02 260)' },
  ];

  // 카테고리 색 선택용 큐레이션(색상환 전반)
  const CAT_SWATCHES = [
    'oklch(0.60 0.13 250)', 'oklch(0.62 0.12 210)', 'oklch(0.60 0.11 195)', 'oklch(0.60 0.13 160)',
    'oklch(0.62 0.14 142)', 'oklch(0.66 0.15 95)',  'oklch(0.66 0.16 55)',  'oklch(0.65 0.18 30)',
    'oklch(0.61 0.20 12)',  'oklch(0.57 0.19 350)', 'oklch(0.56 0.20 300)', 'oklch(0.48 0.02 260)',
  ];

  // 프리셋 — 카테고리 색은 팔레트로 정의해 개수만큼 자동 배정
  const PRESETS = [
    { id: 'amber',    name: '클래식 앰버',   desc: '따뜻한 골드 액센트. 와우인포 기본 톤.',
      accent: 'oklch(0.70 0.16 65)', tone: 'warm', radius: 14, font: 'pretendard', mode: 'light',
      catPalette: ['oklch(0.60 0.13 250)', 'oklch(0.62 0.15 300)', 'oklch(0.60 0.13 160)', 'oklch(0.62 0.12 210)', 'oklch(0.65 0.18 30)', 'oklch(0.57 0.19 350)'] },
    { id: 'midnight', name: '미드나잇 블루', desc: '차분한 블루 + 쿨 그레이. 테크 매체 무드.',
      accent: 'oklch(0.60 0.16 250)', tone: 'cool', radius: 12, font: 'pretendard', mode: 'light',
      catPalette: ['oklch(0.60 0.16 250)', 'oklch(0.56 0.18 285)', 'oklch(0.62 0.11 200)', 'oklch(0.60 0.10 230)', 'oklch(0.58 0.13 160)', 'oklch(0.58 0.16 320)'] },
    { id: 'forest',   name: '포레스트',      desc: '내추럴 그린. 신뢰감 있는 리뷰 톤.',
      accent: 'oklch(0.60 0.13 155)', tone: 'neutral', radius: 14, font: 'pretendard', mode: 'light',
      catPalette: ['oklch(0.60 0.13 155)', 'oklch(0.58 0.11 185)', 'oklch(0.62 0.13 128)', 'oklch(0.56 0.09 215)', 'oklch(0.64 0.13 95)', 'oklch(0.55 0.10 250)'] },
    { id: 'rose',     name: '로즈 매거진',   desc: '명조체 + 로즈 액센트. 잡지 같은 감성.',
      accent: 'oklch(0.62 0.21 14)', tone: 'warm', radius: 6, font: 'serif', mode: 'light',
      catPalette: ['oklch(0.62 0.19 18)', 'oklch(0.64 0.16 42)', 'oklch(0.55 0.20 350)', 'oklch(0.58 0.15 305)', 'oklch(0.60 0.14 250)', 'oklch(0.60 0.13 160)'] },
    { id: 'mono',     name: '모노크롬',      desc: '무채색 미니멀. 각진 모서리로 정제된 느낌.',
      accent: 'oklch(0.34 0.01 260)', tone: 'neutral', radius: 4, font: 'system', mode: 'light',
      catPalette: ['oklch(0.50 0.02 260)', 'oklch(0.62 0.02 260)', 'oklch(0.42 0.02 260)', 'oklch(0.56 0.025 260)', 'oklch(0.46 0.02 260)', 'oklch(0.66 0.02 260)'] },
    { id: 'sunset',   name: '선셋 코랄',     desc: '생기 있는 코랄 + 둥근 모서리.',
      accent: 'oklch(0.66 0.18 32)', tone: 'warm', radius: 20, font: 'pretendard', mode: 'light',
      catPalette: ['oklch(0.65 0.18 30)', 'oklch(0.68 0.16 55)', 'oklch(0.61 0.20 12)', 'oklch(0.66 0.15 80)', 'oklch(0.60 0.15 330)', 'oklch(0.60 0.13 200)'] },
  ];

  // 팔레트를 카테고리 수만큼 순환 배정
  function assignCats(palette) {
    const m = {};
    editableCats().forEach((c, i) => { m[c.slug] = palette[i % palette.length]; });
    return m;
  }

  function defaultState() {
    const p = PRESETS[0];
    return { preset: p.id, accent: p.accent, tone: p.tone, radius: p.radius, font: p.font, mode: p.mode, catColors: assignCats(p.catPalette) };
  }

  /* ---- on-accent contrast (실측 휘도로 흑/백 글자색 결정) ---- */
  const _probe = document.createElement('span');
  _probe.style.cssText = 'position:absolute;left:-9999px';
  function onAccent(color) {
    document.body.appendChild(_probe);
    _probe.style.color = '#000';
    _probe.style.color = color;
    const rgb = getComputedStyle(_probe).color.match(/\d+\.?\d*/g);
    _probe.remove();
    if (!rgb) return '#1c1404';
    const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(+rgb[0]) + 0.7152 * lin(+rgb[1]) + 0.0722 * lin(+rgb[2]);
    return L > 0.42 ? '#1c1404' : '#ffffff';
  }

  /* ---- 전체 색 토큰 파생 ---- */
  function buildTokens(st, mode) {
    const a = st.accent;
    const { h, c } = TONES[st.tone] || TONES.warm;
    const r = +st.radius;
    const t = {
      '--accent': a,
      '--on-accent': onAccent(a),
      '--radius': r + 'px',
      '--radius-sm': Math.max(0, Math.round(r * 0.64)) + 'px',
      '--pv-font': FONTS[st.font].stack,
    };
    if (mode === 'dark') {
      t['--accent-strong'] = `color-mix(in oklch, ${a} 72%, white)`;
      t['--accent-soft']   = `color-mix(in oklch, ${a} 26%, oklch(0.2 0.01 ${h}))`;
      t['--bg']         = `oklch(0.165 ${c + 0.003} ${h})`;
      t['--bg-subtle']  = `oklch(0.185 ${c + 0.003} ${h})`;
      t['--surface']    = `oklch(0.205 ${c + 0.003} ${h})`;
      t['--surface-2']  = `oklch(0.235 ${c + 0.003} ${h})`;
      t['--surface-3']  = `oklch(0.27 ${c + 0.004} ${h})`;
      t['--border']     = `oklch(0.30 ${c + 0.004} ${h})`;
      t['--border-strong'] = `oklch(0.38 ${c + 0.006} ${h})`;
      t['--text']       = `oklch(0.95 0.004 ${h})`;
      t['--text-muted'] = `oklch(0.72 0.01 ${h})`;
      t['--text-faint'] = `oklch(0.58 0.01 ${h})`;
      t['--shadow-sm']  = '0 1px 2px oklch(0 0 0 / 0.4)';
      t['--shadow']     = '0 10px 34px -12px oklch(0 0 0 / 0.6)';
    } else {
      t['--accent-strong'] = `color-mix(in oklch, ${a} 84%, black)`;
      t['--accent-soft']   = `color-mix(in oklch, ${a} 14%, white)`;
      t['--bg']         = '#ffffff';
      t['--bg-subtle']  = `oklch(0.985 ${c} ${h})`;
      t['--surface']    = '#ffffff';
      t['--surface-2']  = `oklch(0.975 ${c} ${h})`;
      t['--surface-3']  = `oklch(0.96 ${c} ${h})`;
      t['--border']     = `oklch(0.915 ${c} ${h})`;
      t['--border-strong'] = `oklch(0.86 ${c} ${h})`;
      t['--text']       = `oklch(0.22 0.006 ${h})`;
      t['--text-muted'] = `oklch(0.52 0.01 ${h})`;
      t['--text-faint'] = `oklch(0.66 0.01 ${h})`;
      t['--shadow-sm']  = '0 1px 2px oklch(0.2 0.02 60 / 0.05)';
      t['--shadow']     = '0 4px 24px -8px oklch(0.2 0.02 60 / 0.14)';
    }
    return t;
  }

  function swatchStripColors(st) {
    const tk = buildTokens(st, 'light');
    return [tk['--accent'], tk['--surface-2'], tk['--surface-3'], tk['--border-strong']];
  }

  /* ---- 카테고리 헬퍼 ---- */
  function catMeta(slug) { return CATEGORIES.find((x) => x.slug === slug) || { slug, name: slug }; }
  function catColor(slug) {
    const c = catMeta(slug);
    if (c.accent) return 'var(--accent)';
    return state.catColors[slug] || 'var(--text-muted)';
  }
  function chipHTML(slug) {
    const c = catMeta(slug);
    if (c.accent) return `<span class="tpv-chip" style="color:var(--accent-strong);background:var(--accent-soft)">${c.name}</span>`;
    const col = catColor(slug);
    return `<span class="tpv-chip" style="color:${col};background:color-mix(in oklch, ${col} 14%, transparent)">${c.name}</span>`;
  }
  function phHTML(slug, extra) {
    return `<div class="tpv-ph ${extra || ''}" style="--ph-c:${catColor(slug)}"></div>`;
  }

  /* ---------------- state ---------------- */
  let state = defaultState();
  let dirty = false;
  let previewMode = 'light';
  let screen = 'home';

  /* ---------------- paint preview tokens ---------------- */
  function paintPreview() {
    const root = $('#tpv-root');
    if (!root) return;
    const tk = buildTokens(state, previewMode);
    root.style.cssText = Object.keys(tk).map((k) => k + ':' + tk[k]).join(';') + ';font-family:var(--pv-font)';
  }

  /* ---------------- preview screens ---------------- */
  const CHROME = '<div class="tpv-chrome"><span class="d"></span><span class="d"></span><span class="d"></span><span class="url">wowinfo.kr</span></div>';
  const HEAD = `<header class="tpv-head">
    <div class="tpv-brand"><span class="m">W</span>와우<b>인포</b></div>
    <nav class="tpv-nav"><a class="on">홈</a><a>자동차</a><a>IT</a><a>리뷰</a></nav>
    <div class="tpv-htools">
      <span class="ib"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>
      <span class="ib"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.5A8.5 8.5 0 1 1 11.5 3a6.5 6.5 0 0 0 9.5 9.5z"/></svg></span>
    </div></header>`;

  function homeScreen() {
    return HEAD + `<div class="tpv-pad">
      <div class="tpv-hero">
        ${phHTML('cars')}
        <div class="tpv-hero-b">
          ${chipHTML('reviews')}
          <h2>제네시스 GV80 페이스리프트, 무엇이 달라졌나</h2>
          <p>한층 정제된 디자인과 새 인포테인먼트, 그리고 가격 인상폭까지 직접 타보며 따져봤다.</p>
          <div class="tpv-meta">김편집 · 2026.06.10</div>
        </div>
      </div>
      <div class="tpv-feed">
        <article class="tpv-post">${phHTML('it-tech')}<div class="b">${chipHTML('it-tech')}<h3>구글, 차량용 제미나이 어시스턴트 국내 정식 출시</h3><p>음성만으로 길안내·공조·음악을 제어하는 차세대 AI 비서가 들어온다.</p><div class="tpv-meta">이기자 · 2026.06.09</div></div></article>
        <article class="tpv-post">${phHTML('ev')}<div class="b">${chipHTML('ev')}<h3>전기 SUV 4파전, 1회 충전 주행거리 실측 비교</h3><p>겨울철 고속 주행에서 실제로 얼마나 갈까. 동일 조건 테스트 결과를 공개한다.</p><div class="tpv-meta">박기자 · 2026.06.08</div></div></article>
      </div>
      <div class="tpv-news"><b>뉴스레터 구독</b><p>매주 핵심 자동차·IT 소식을 메일함으로 받아보세요.</p><div class="row"><span class="inp"></span><span class="btn">구독</span></div></div>
    </div>`;
  }

  function articleScreen() {
    return HEAD + `<div class="tpv-pad tpv-article">
      <div class="tpv-crumb">홈 › 리뷰 › 자동차</div>
      <div class="tpv-cats">${chipHTML('cars')}${chipHTML('reviews')}</div>
      <h1>제네시스 GV80 페이스리프트 심층 리뷰</h1>
      <p class="tpv-dek">달라진 디자인과 주행 감성, 그리고 인상된 가격까지 — 2주간 1,200km를 타며 꼼꼼히 살폈다.</p>
      <div class="tpv-byline"><span class="av">김</span><div><div class="nm">김편집</div><div class="dt">2026.06.10 · 8분 분량</div></div></div>
      ${phHTML('reviews', 'tpv-fig')}
      <p class="tpv-prose">외관에서 가장 먼저 눈에 띄는 건 재해석된 크레스트 그릴이다. 헤드램프와의 경계가 한층 또렷해지면서 <b>전면부 인상</b>이 시원해졌다. 실내로 들어오면 27인치 통합 디스플레이가 시선을 사로잡는다.</p>
      <div class="tpv-quote">"완성도는 한 단계 올라섰고, 가격은 그만큼의 값을 한다."</div>
      <div class="tpv-verdict">
        <div class="tpv-ring"><b>4.5</b></div>
        <div><div class="tpv-stars">★★★★★</div><div class="vt">총평</div><p>주행 질감과 마감 완성도가 동급 최고 수준의 럭셔리 SUV.</p></div>
      </div>
      <div class="tpv-bars">
        <div class="row"><span class="k">디자인</span><div class="track"><i style="width:92%"></i></div><b>4.6</b></div>
        <div class="row"><span class="k">주행성능</span><div class="track"><i style="width:88%"></i></div><b>4.4</b></div>
        <div class="row"><span class="k">가성비</span><div class="track"><i style="width:74%"></i></div><b>3.7</b></div>
      </div>
    </div>`;
  }

  function cardScreen() {
    const order = ['cars', 'it-tech', 'ev', 'mobility', 'reviews', 'cars'];
    const titles = [
      '비교 시승: 국산 대형 SUV 3종',
      '폴더블폰 내구성, 20만 번 접어봤다',
      '겨울철 전기차 실주행 거리 총정리',
      '도심 모빌리티, 전동 스쿠터 5종 비교',
      '무선 이어버드 사운드 블라인드 테스트',
      '하이브리드 vs 디젤, 5년 유지비 계산',
    ];
    const cards = order.map((slug, i) => `<article class="tpv-gcard">${phHTML(slug)}${chipHTML(slug)}<h3>${titles[i]}</h3></article>`).join('');
    const allChips = CATEGORIES.map((c) => chipHTML(c.slug)).join('');
    return HEAD + `<div class="tpv-pad">
      <div class="tpv-sec"><div><div class="eb">EDITOR'S PICK</div><h2>최신 리뷰</h2></div><span class="more">더보기</span></div>
      <div class="tpv-grid">${cards}</div>
      <div class="tpv-divider"></div>
      <div class="tpv-sec"><h2 style="font-size:14px">전체 카테고리</h2></div>
      <div class="tpv-tags" style="gap:7px">${allChips}</div>
      <div class="tpv-news"><b>뉴스레터 구독</b><p>에디터가 고른 이번 주 핵심 기사만 모아 보내드립니다.</p><div class="row"><span class="inp"></span><span class="btn">구독</span></div></div>
    </div>`;
  }

  function renderPreview() {
    const root = $('#tpv-root');
    if (!root) return;
    const body = screen === 'home' ? homeScreen() : screen === 'article' ? articleScreen() : cardScreen();
    root.innerHTML = `<div class="tpv-canvas">${CHROME}<div class="tpv-screen">${body}</div></div>`;
    paintPreview();
  }

  /* ---------------- left controls ---------------- */
  function renderPresets() {
    const grid = $('#preset-grid');
    grid.innerHTML = PRESETS.map((p) => {
      const cols = swatchStripColors({ accent: p.accent, tone: p.tone, radius: p.radius, font: p.font });
      return `<button class="preset-card${state.preset === p.id ? ' on' : ''}" data-preset="${p.id}">
        <div class="pc-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg></div>
        <div class="swatch-strip"><span class="acc" style="background:${cols[0]}"></span><span style="background:${cols[1]}"></span><span style="background:${cols[2]}"></span><span style="background:${cols[3]}"></span></div>
        <div class="pc-name">${p.name}</div>
        <div class="pc-desc">${p.desc}</div>
      </button>`;
    }).join('');
  }

  function renderAccentSwatches() {
    const wrap = $('#accent-swatches');
    const matched = ACCENTS.some((a) => a.v === state.accent);
    wrap.innerHTML = ACCENTS.map((a) =>
      `<button class="swatch-btn${state.accent === a.v ? ' on' : ''}" title="${a.name}" data-accent="${a.v}" style="background:${a.v}"></button>`
    ).join('') +
      `<label class="swatch-custom" title="직접 선택"${!matched ? ' style="border-style:solid;border-color:var(--text)"' : ''}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>
        <input type="color" id="accent-picker"></label>`;
  }

  // 카테고리 수만큼 색 설정 행을 동적 생성
  function renderCats() {
    const wrap = $('#cat-rows');
    if (!wrap) return;
    wrap.innerHTML = CATEGORIES.map((c) => {
      if (c.accent) {
        return `<div class="cat-row locked">
          <div class="cat-id">${chipHTML(c.slug)}<span class="slug mono">${c.slug}</span></div>
          <span class="cat-lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>강조색 사용</span>
        </div>`;
      }
      const cur = state.catColors[c.slug];
      const custom = CAT_SWATCHES.indexOf(cur) === -1;
      const sw = CAT_SWATCHES.map((v) =>
        `<button class="swatch-btn sm${cur === v ? ' on' : ''}" data-cat="${c.slug}" data-v="${v}" style="background:${v}"></button>`
      ).join('');
      return `<div class="cat-row">
        <div class="cat-id">${chipHTML(c.slug)}<span class="slug mono">${c.slug}</span></div>
        <div class="swatches" data-cat-swatches="${c.slug}">${sw}
          <label class="swatch-custom sm" title="직접 선택"${custom ? ' style="border-style:solid;border-color:var(--text)"' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>
            <input type="color" class="cat-picker" data-cat="${c.slug}"></label>
        </div>
      </div>`;
    }).join('');
    const cnt = $('#cat-count');
    if (cnt) cnt.textContent = CATEGORIES.length + '개';
  }

  function syncSegs() {
    document.querySelectorAll('[data-seg]').forEach((seg) => {
      const key = seg.dataset.seg;
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', String(b.dataset.v) === String(state[key])));
    });
    const fontSel = $('#font-select');
    if (fontSel) fontSel.value = state.font;
  }

  function syncAll() { renderPresets(); renderAccentSwatches(); renderCats(); syncSegs(); }

  /* ---------------- mutations ---------------- */
  function markDirty() { dirty = true; $('#dirty-dot').classList.remove('hide'); }

  function applyPreset(id) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    state = { preset: p.id, accent: p.accent, tone: p.tone, radius: p.radius, font: p.font, mode: p.mode, catColors: assignCats(p.catPalette) };
    previewMode = p.mode === 'dark' ? 'dark' : 'light';
    updateModeBtn();
    markDirty(); syncAll(); renderPreview();
    if (window.toast) window.toast(p.name + ' 프리셋 적용', 'ok');
  }

  function detachPreset(key, val) {
    const p = PRESETS.find((x) => x.id === state.preset);
    if (p && p[key] !== undefined && String(p[key]) !== String(val)) state.preset = '';
  }

  function setKey(key, val) {
    state[key] = val;
    detachPreset(key, val);
    markDirty(); syncAll(); renderPreview();
  }

  // 카테고리 색 변경 (스와치 클릭 = 전체 재렌더 / 피커 input = 경량 갱신)
  function setCatColor(slug, val, fromPicker) {
    state.catColors[slug] = val;
    state.preset = '';
    markDirty();
    renderPresets();
    if (fromPicker) { renderPreview(); }
    else { renderCats(); renderPreview(); }
  }

  /* ---------------- preview mode toggle ---------------- */
  function updateModeBtn() {
    const btn = $('#pv-mode');
    if (btn) btn.setAttribute('data-mode', previewMode);
  }

  /* ---------------- apply / reset ---------------- */
  function applyConfig() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
    dirty = false; $('#dirty-dot').classList.add('hide');
    if (window.toast) window.toast('테마가 적용되었습니다 · 공개 사이트에 반영됩니다', 'ok');
  }
  function resetConfig() {
    state = defaultState();
    previewMode = 'light'; updateModeBtn();
    dirty = false; $('#dirty-dot').classList.add('hide');
    syncAll(); renderPreview();
    if (window.toast) window.toast('기본 테마(클래식 앰버)로 되돌렸습니다', 'ok');
  }

  /* ---------------- init ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    if (!$('#tpv-root')) return;
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (saved && saved.accent) {
        state = Object.assign(defaultState(), saved);
        if (!state.catColors) state.catColors = assignCats(PRESETS[0].catPalette);
        // 저장 후 새 카테고리가 생겼다면 기본 색을 채워준다
        editableCats().forEach((c, i) => { if (!state.catColors[c.slug]) state.catColors[c.slug] = PRESETS[0].catPalette[i % PRESETS[0].catPalette.length]; });
        previewMode = state.mode === 'dark' ? 'dark' : 'light';
      }
    } catch (e) {}
    updateModeBtn();
    syncAll();
    renderPreview();

    $('#preset-grid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-preset]'); if (b) applyPreset(b.dataset.preset);
    });

    $('#accent-swatches').addEventListener('click', (e) => {
      const b = e.target.closest('[data-accent]');
      if (b) setKey('accent', b.dataset.accent);
    });

    // category swatch clicks + accent/cat custom pickers (delegated)
    document.addEventListener('click', (e) => {
      const cs = e.target.closest('[data-cat][data-v]');
      if (cs) setCatColor(cs.dataset.cat, cs.dataset.v);
    });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'accent-picker') { setKey('accent', e.target.value); }
      else if (e.target.classList.contains('cat-picker')) { setCatColor(e.target.dataset.cat, e.target.value, true); }
    });

    document.querySelectorAll('[data-seg]').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const key = seg.dataset.seg;
        let v = b.dataset.v;
        if (key === 'radius') v = +v;
        setKey(key, v);
      });
    });

    $('#font-select').addEventListener('change', (e) => setKey('font', e.target.value));

    document.querySelectorAll('.adv-head').forEach((h) => h.addEventListener('click', () => h.parentElement.classList.toggle('open')));

    $('#screen-seg').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $('#screen-seg').querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on'); screen = b.dataset.screen; renderPreview();
    });

    $('#pv-mode').addEventListener('click', () => {
      previewMode = previewMode === 'dark' ? 'light' : 'dark';
      updateModeBtn(); paintPreview();
    });

    $('#apply-btn').addEventListener('click', applyConfig);
    $('#reset-btn').addEventListener('click', resetConfig);
  });
})();
