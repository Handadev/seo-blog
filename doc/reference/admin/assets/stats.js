/* =========================================================
   와우인포 Admin — 통계 페이지 (M26)
   기존 관리자 디자인 언어를 따르는 조회수 통계 화면.
   전량 데모 데이터로 API 응답 형태(§1)를 그대로 소비한다.
   ========================================================= */
(function () {
  'use strict';

  /* ---------- 상수 / 시점 ---------- */
  var TODAY = new Date('2026-07-17T00:00:00');
  var STATS_SINCE = '2026-05-08';                 // 일별 통계 집계 시작일
  var STATS_SINCE_D = new Date(STATS_SINCE + 'T00:00:00');
  var TOTAL_ALLTIME = 1284339;                     // 전체 기간 누적 (기간 합계와 다름)
  var MS = 86400000;

  /* ---------- source 5종 (§1.6) ---------- */
  var SOURCES = [
    { key: 'SEARCH',   label: '검색',      desc: '구글·네이버 등 검색 결과에서 클릭',            v: '--src-search' },
    { key: 'SOCIAL',   label: '소셜',      desc: '인스타·X·페북·카페 등에서 클릭',              v: '--src-social' },
    { key: 'REFERRAL', label: '외부 링크', desc: '커뮤니티·뉴스·다른 블로그 링크에서 클릭',      v: '--src-referral' },
    { key: 'DIRECT',   label: '직접',      desc: '주소 직접 입력·북마크·카톡 등 (출처 없음)',    v: '--src-direct' },
    { key: 'INTERNAL', label: '내부 이동', desc: '우리 사이트 안에서 다른 글로 이동',            v: '--src-internal' }
  ];
  var SRC = {}; SOURCES.forEach(function (s) { SRC[s.key] = s; });
  var srcColor = function (k) { return 'var(' + SRC[k].v + ')'; };

  /* 사이트 전체 source 비율 (§1.5 예시에 정렬) */
  var SITE_SRC_FRAC = { SEARCH: 0.6222, SOCIAL: 0.0415, REFERRAL: 0.1037, DIRECT: 0.2282, INTERNAL: 0.0044 };
  /* source별 호스트 분해 비율 (§1.7 괄호 호스트 포함) */
  var HOST_FRAC = {
    SEARCH:   [['search.naver.com', .42], ['google.com', .31], ['m.search.naver.com', .12], ['search.daum.net', .09], ['bing.com', .04], ['duckduckgo.com', .02]],
    SOCIAL:   [['instagram.com', .34], ['x.com', .24], ['cafe.naver.com', .18], ['facebook.com', .12], ['threads.net', .08], ['band.us', .04]],
    REFERRAL: [['clien.net', .21], ['fmkorea.com', .18], ['dcinside.com', .15], ['bobaedream.co.kr', .13], ['ruliweb.com', .11], ['ppomppu.co.kr', .09], ['blog.naver.com', .07], ['news.naver.com', .05], ['(other)', .01]],
    DIRECT:   [['(direct)', 1]],
    INTERNAL: [['(internal)', 1]]
  };
  var BRACKET = { '(direct)': '직접 유입', '(internal)': '내부 이동', '(other)': '기타' };

  /* ---------- 카테고리 ---------- */
  var CATS = {
    auto:   { name: '자동차',  cls: 'auto' },
    it:     { name: 'IT·테크', cls: 'it' },
    review: { name: '리뷰',    cls: 'review' }
  };

  /* ---------- source 가중치 프리셋 ---------- */
  var W = {
    searchy:   { SEARCH: .72, SOCIAL: .03, REFERRAL: .09, DIRECT: .14, INTERNAL: .02 },
    social:    { SEARCH: .38, SOCIAL: .34, REFERRAL: .12, DIRECT: .13, INTERNAL: .03 },
    community: { SEARCH: .34, SOCIAL: .06, REFERRAL: .44, DIRECT: .14, INTERNAL: .02 },
    direct:    { SEARCH: .40, SOCIAL: .05, REFERRAL: .10, DIRECT: .40, INTERNAL: .05 },
    balanced:  { SEARCH: .55, SOCIAL: .12, REFERRAL: .16, DIRECT: .14, INTERNAL: .03 }
  };

  /* ---------- 글 풀 (§1.3) ---------- */
  // [title, cat, pop, publishedDaysAgo, weightsKey]
  var RAW = [
    ['제습기 고르는 법 — 용량부터 소음까지', 'review', 100, 76, 'searchy'],
    ['현대차 아이오닉 9 공개… 1회 충전 540km', 'auto', 94, 41, 'searchy'],
    ['아이폰 17 프로 발열 논란, 직접 측정해봤다', 'it', 88, 44, 'community'],
    ['테슬라 모델 Y 주니퍼 2주 실사용기', 'review', 82, 22, 'balanced'],
    ['포르쉐 마칸 EV 가격 전격 인하 단행', 'auto', 74, 46, 'searchy'],
    ['BYD 씰, 가성비 전기 세단의 실력', 'review', 68, 33, 'searchy'],
    ['기아 EV5 국내 출시 임박… 보조금 받으면 3천만원대', 'auto', 63, 45, 'searchy'],
    ['갤럭시 S26 울트라 스펙 유출 총정리', 'it', 59, 12, 'social'],
    ['에어컨 전기요금 아끼는 7가지 습관', 'review', 55, 60, 'searchy'],
    ['자율주행 레벨3, 국내 도로에서 가능할까', 'it', 51, 20, 'balanced'],
    ['샤오미 SU7 국내 상륙설, 진짜일까', 'auto', 48, 9, 'community'],
    ['맥북 에어 M5 벤치마크 — 발열과 성능', 'it', 45, 27, 'searchy'],
    ['로봇청소기 물걸레 성능 5종 비교', 'review', 43, 51, 'searchy'],
    ['볼보 EX30 겨울 주행거리 실측', 'auto', 40, 30, 'balanced'],
    ['에어팟 프로 3 노이즈 캔슬링 체감기', 'review', 38, 18, 'social'],
    ['전기차 겨울 충전 팁 — 실내주차 효과', 'auto', 36, 55, 'searchy'],
    ['LG 그램 프로 vs 삼성 갤럭시북', 'it', 34, 24, 'searchy'],
    ['닌텐도 스위치 2 국내 예약 대란 정리', 'it', 32, 6, 'community'],
    ['제네시스 GV90 스파이샷 분석', 'auto', 30, 15, 'balanced'],
    ['식기세척기 12인용 설치 후기', 'review', 28, 63, 'searchy'],
    ['현대차 캐스퍼 일렉트릭 시내주행 리뷰', 'review', 26, 26, 'balanced'],
    ['갤럭시 링 2, 반지형 웨어러블의 진화', 'it', 24, 14, 'social'],
    ['타이어 공기압 경고등, 무시하면 생기는 일', 'auto', 23, 58, 'searchy'],
    ['가정용 빔프로젝터 밝기 비교 가이드', 'review', 21, 48, 'searchy'],
    ['아이패드 프로 M4로 그림 그려봤다', 'review', 19, 21, 'social'],
    ['쏘렌토 하이브리드 실연비 1000km 기록', 'auto', 18, 37, 'balanced'],
    ['공기청정기 필터 교체 주기의 진실', 'review', 17, 66, 'searchy'],
    ['갤럭시 워치 8 배터리 하루 더 갈까', 'it', 16, 11, 'social'],
    ['카니발 하이리무진 오너 6개월 후기', 'review', 15, 40, 'direct'],
    ['테슬라 FSD 국내 도입, 무엇이 바뀌나', 'auto', 14, 8, 'community'],
    ['무선 이어폰 배터리 오래 쓰는 법', 'review', 13, 70, 'searchy'],
    ['모니터 주사율 144Hz 체감 정리', 'it', 12, 34, 'searchy'],
    ['EV6 GT 서킷에서 한계까지', 'review', 11, 29, 'balanced'],
    ['스마트폰 야간 사진 잘 찍는 설정', 'review', 10, 52, 'searchy'],
    ['벤츠 EQE SUV 겨울 히트펌프 효과', 'auto', 9, 42, 'balanced'],
    ['블루투스 스피커 방수 등급 이해하기', 'review', 8, 68, 'searchy'],
    ['갤럭시 탭 S11 키보드 커버 실사용', 'it', 7, 17, 'social'],
    ['하이브리드 vs 전기차, 뭘 사야 할까', 'auto', 7, 47, 'searchy'],
    ['게이밍 노트북 발열 잡는 쿨링패드', 'it', 6, 56, 'searchy'],
    ['전동킥보드 규제 강화, 뭐가 달라지나', 'it', 5, 13, 'community'],
    ['세탁건조기 일체형, 정말 편할까', 'review', 5, 62, 'searchy'],
    ['아반떼 페이스리프트 시승 인상기', 'auto', 4, 31, 'balanced'],
    ['USB-C 충전기 와트수 고르는 법', 'it', 4, 72, 'searchy'],
    ['커피머신 캡슐 vs 전자동 비교', 'review', 3, 65, 'searchy']
  ];
  var POSTS = RAW.map(function (r, i) {
    return {
      id: 42 + i,
      title: r[0], cat: r[1], pop: r[2],
      publishedAt: new Date(TODAY - r[3] * MS),
      w: W[r[4]],
      slug: 'post-' + (42 + i)
    };
  });
  var POP_SUM = POSTS.reduce(function (a, p) { return a + p.pop; }, 0);

  /* ---------- 유틸 ---------- */
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function pct(n, d) { return (n).toFixed(d == null ? 1 : d); }
  function iso(d) { var m = d.getMonth() + 1, dd = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd; }
  function ko(d) { return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function addDays(d, n) { return new Date(d.getTime() + n * MS); }
  function daysBetween(a, b) { return Math.round((b - a) / MS); }
  function noise(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }

  /* 하루 사이트 총 조회수 (집계 시작 이전은 0) */
  function dayTotal(d) {
    if (d < STATS_SINCE_D) return 0;
    var idx = daysBetween(STATS_SINCE_D, d);
    var A = 1180, g = 0.0069;
    var dow = d.getDay();
    var wf = (dow === 0 || dow === 6) ? 0.82 : (dow === 1 ? 1.08 : 1.04);
    var nz = 0.9 + 0.2 * noise(iso(d));
    return Math.round(A * (1 + g * idx) * wf * nz);
  }

  /* 기간 일별 시리즈 */
  function dailySeries(from, to) {
    var out = [], d = new Date(from);
    while (d <= to) { out.push({ date: new Date(d), views: dayTotal(d) }); d = addDays(d, 1); }
    return out;
  }
  function sumViews(series) { return series.reduce(function (a, x) { return a + x.views; }, 0); }

  /* 버킷 집계 (일/주/월) */
  function truncWeek(d) { var x = new Date(d); var dow = (x.getDay() + 6) % 7; return addDays(x, -dow); } // 월요일 시작
  function truncMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function bucketize(series, gran) {
    if (gran === 'day') return series.map(function (x) { return { key: iso(x.date), date: x.date, views: x.views }; });
    var map = [], idx = {};
    series.forEach(function (x) {
      var b = gran === 'week' ? truncWeek(x.date) : truncMonth(x.date);
      var k = iso(b);
      if (idx[k] == null) { idx[k] = map.length; map.push({ key: k, date: b, views: 0 }); }
      map[idx[k]].views += x.views;
    });
    return map;
  }
  function bucketLabel(b, gran) {
    var d = b.date;
    if (gran === 'month') return (d.getMonth() + 1) + '월';
    return (d.getMonth() + 1) + '.' + d.getDate();
  }

  /* ---------- 상태 ---------- */
  var state = {
    preset: '30',            // '7' | '30' | '90' | 'custom'
    from: null, to: null,
    gran: 'day',             // 'day' | 'week' | 'month'
    includeInternal: false,
    hostsExpanded: false,
    sort: { col: 'views', dir: 'desc' },
    page: 1,
    openPost: null
  };
  var PAGE_SIZE = 20;

  function presetRange(p) {
    var to = new Date(TODAY);
    var days = p === '7' ? 7 : p === '90' ? 90 : 30;
    return { from: addDays(to, -(days - 1)), to: to };
  }
  function spanDays() { return daysBetween(state.from, state.to) + 1; }

  /* 단위 활성 규칙 (§4-1) */
  function granEnabled(g) {
    var s = spanDays();
    if (g === 'day') return true;
    if (g === 'week') return s >= 14;
    if (g === 'month') return s >= 60;
    return true;
  }
  function largestEnabledGran() { return granEnabled('month') ? 'month' : granEnabled('week') ? 'week' : 'day'; }

  /* ---------- 데모 로더 (영역별 스켈레톤) ---------- */
  function load(el, skeleton, render, delay) {
    if (!el) return;
    el.innerHTML = skeleton;
    setTimeout(function () { render(el); }, delay == null ? 380 : delay);
  }

  /* =========================================================
     계산: 현재 기간 스냅샷
     ========================================================= */
  function computeSnapshot() {
    var cur = dailySeries(state.from, state.to);
    var span = spanDays();
    var prevTo = addDays(state.from, -1), prevFrom = addDays(prevTo, -(span - 1));
    var prev = dailySeries(prevFrom, prevTo);
    var views = sumViews(cur), prevViews = sumViews(prev);
    return {
      cur: cur, prev: prev, views: views, prevViews: prevViews,
      prevFrom: prevFrom, prevTo: prevTo,
      dailyAvg: views / span,
      deltaPct: prevViews > 0 ? (views - prevViews) / prevViews * 100 : null,
      searchShare: SITE_SRC_FRAC.SEARCH * 100
    };
  }

  /* 사이트 source 합계 (기간 총계 기준, internal 포함 여부 반영) */
  function siteSources(views, includeInternal) {
    var o = {}; SOURCES.forEach(function (s) { o[s.key] = Math.round(views * SITE_SRC_FRAC[s.key]); });
    if (!includeInternal) o.INTERNAL = 0;
    return o;
  }

  /* =========================================================
     렌더: 요약 카드 (§2.2)
     ========================================================= */
  function skelCards() {
    var c = '<div class="skel" style="height:118px;border-radius:var(--radius)"></div>';
    return '<div class="stat-grid">' + c + c + c + c + '</div>';
  }
  function deltaBadge(deltaPct) {
    if (deltaPct == null) return '<span class="delta-badge flat">이전 기간 데이터 없음</span>';
    var up = deltaPct > 0.05, down = deltaPct < -0.05;
    var cls = up ? 'up' : down ? 'down' : 'flat';
    var arrow = up ? '▲' : down ? '▼' : '＝';
    return '<span class="delta-badge ' + cls + '">' + arrow + ' ' + pct(Math.abs(deltaPct)) + '%<span class="dcmp">이전 기간 대비</span></span>';
  }
  function renderCards(el) {
    var s = computeSnapshot();
    var ic = {
      views: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
      avg: '<path d="M3 3v18h18"/><path d="M7 14l3-3 3 3 4-5"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
      total: '<path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/>'
    };
    function card(icon, lbl, num, sub, info) {
      return '<div class="stat">' +
        '<div class="top"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' + icon + '</svg></span>' +
        '<span class="lbl">' + lbl + (info ? ' ' + info : '') + '</span></div>' +
        '<div class="num">' + num + '</div><div class="delta-wrap">' + sub + '</div></div>';
    }
    el.innerHTML = '<div class="stat-grid">' +
      card(ic.views, '기간 조회수', fmt(s.views), deltaBadge(s.deltaPct)) +
      card(ic.avg, '일평균', fmt(s.dailyAvg), '<span class="delta">하루 기준</span>') +
      card(ic.search, '검색 유입', pct(s.searchShare) + '%', '<span class="delta">전체 조회 중 검색 비중</span>') +
      card(ic.total, '총 누적 조회수', fmt(TOTAL_ALLTIME), '<span class="delta">블로그 개설 이후 전체</span>',
        infoIcon('블로그 개설 이후 전체 누적 조회수입니다.<br>일별 통계 집계 시작(<b>' + STATS_SINCE + '</b>) 이전 조회수까지 포함하므로 <b>기간 합계와 일치하지 않습니다.</b>', 'right')) +
      '</div>';
  }

  /* =========================================================
     렌더: 추이 선그래프 (§2.3)
     ========================================================= */
  function renderTrend(el) {
    var buckets = bucketize(state.cur, state.gran);
    var prevBuckets = bucketize(state.prev, state.gran);
    var total = buckets.reduce(function (a, b) { return a + b.views; }, 0);
    if (total === 0) { el.innerHTML = emptyBlock('이 기간에 데이터가 없습니다', '기간을 넓혀 다시 조회해 보세요.'); return; }

    var W = 1000, H = 320, PL = 54, PR = 18, PT = 20, PB = 34;
    var iw = W - PL - PR, ih = H - PT - PB;
    var n = buckets.length;
    var maxV = 0;
    buckets.forEach(function (b) { maxV = Math.max(maxV, b.views); });
    prevBuckets.forEach(function (b) { maxV = Math.max(maxV, b.views); });
    maxV = niceMax(maxV);
    var X = function (i) { return PL + (n === 1 ? iw / 2 : iw * i / (n - 1)); };
    var Y = function (v) { return PT + ih - (v / maxV) * ih; };

    function linePath(bs) {
      return bs.map(function (b, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(b.views).toFixed(1); }).join(' ');
    }
    var curPath = linePath(buckets);
    var areaPath = curPath + ' L' + X(n - 1).toFixed(1) + ' ' + Y(0) + ' L' + X(0).toFixed(1) + ' ' + Y(0) + ' Z';
    var prevPath = prevBuckets.length ? linePath(prevBuckets.slice(0, n)) : '';

    // y grid
    var grid = '', GY = 4;
    for (var g = 0; g <= GY; g++) {
      var v = maxV * g / GY, y = Y(v);
      grid += '<line class="grid-l" x1="' + PL + '" y1="' + y.toFixed(1) + '" x2="' + (W - PR) + '" y2="' + y.toFixed(1) + '"/>';
      grid += '<text class="ax-y" x="' + (PL - 10) + '" y="' + (y + 4).toFixed(1) + '">' + shortNum(v) + '</text>';
    }
    // x labels (thinned)
    var step = Math.ceil(n / 9), xl = '';
    for (var i = 0; i < n; i++) {
      if (i % step === 0 || i === n - 1) xl += '<text class="ax-x" x="' + X(i).toFixed(1) + '" y="' + (H - 12) + '">' + bucketLabel(buckets[i], state.gran) + '</text>';
    }
    // dots for current
    var dots = buckets.map(function (b, i) { return '<circle class="pt" cx="' + X(i).toFixed(1) + '" cy="' + Y(b.views).toFixed(1) + '" r="0"/>'; }).join('');

    el.innerHTML =
      '<div class="card-head"><h3>조회수 추이</h3>' +
        '<div class="chart-legend">' +
          '<span class="lg"><i class="ln cur"></i>현재 기간</span>' +
          '<span class="lg"><i class="ln prev"></i>이전 기간</span>' +
        '</div></div>' +
      '<div class="card-pad"><div class="chart-wrap" id="trend-wrap">' +
        '<svg class="linechart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" id="trend-svg">' +
          grid +
          (prevPath ? '<path class="line-prev" d="' + prevPath + '"/>' : '') +
          '<path class="area" d="' + areaPath + '"/>' +
          '<path class="line-cur" d="' + curPath + '"/>' +
          '<line class="hover-x" id="hx" x1="0" y1="' + PT + '" x2="0" y2="' + (PT + ih) + '" style="opacity:0"/>' +
          dots + xl +
        '</svg>' +
        '<div class="chart-tip" id="trend-tip"></div>' +
      '</div></div>';

    // hover interaction
    var svg = el.querySelector('#trend-svg');
    var wrap = el.querySelector('#trend-wrap');
    var tip = el.querySelector('#trend-tip');
    var hx = el.querySelector('#hx');
    var ptEls = svg.querySelectorAll('.pt');
    svg.addEventListener('mousemove', function (e) {
      var r = svg.getBoundingClientRect();
      var rel = (e.clientX - r.left) / r.width * W;
      var i = Math.round((rel - PL) / (n === 1 ? 1 : iw / (n - 1)));
      i = Math.max(0, Math.min(n - 1, i));
      ptEls.forEach(function (p, k) { p.setAttribute('r', k === i ? 4.5 : 0); });
      hx.setAttribute('x1', X(i)); hx.setAttribute('x2', X(i)); hx.style.opacity = 1;
      var cv = buckets[i].views, pv = prevBuckets[i] ? prevBuckets[i].views : null;
      var dp = (pv != null && pv > 0) ? (cv - pv) / pv * 100 : null;
      var cmp = dp == null ? '<span class="tip-cmp flat">이전 기간 비교 불가</span>'
        : '<span class="tip-cmp ' + (dp >= 0 ? 'up' : 'down') + '">' + (dp >= 0 ? '▲' : '▼') + ' ' + pct(Math.abs(dp)) + '% 이전 대비</span>';
      tip.innerHTML = '<div class="tip-date">' + tipDate(buckets[i], state.gran) + '</div>' +
        '<div class="tip-val">' + fmt(cv) + '<span>회</span></div>' + cmp;
      tip.style.display = 'block';
      var px = X(i) / W * r.width;
      var tw = tip.offsetWidth;
      var left = px - tw / 2; left = Math.max(4, Math.min(wrap.clientWidth - tw - 4, left));
      tip.style.left = left + 'px';
      tip.style.top = (Y(cv) / H * r.height - tip.offsetHeight - 14) + 'px';
    });
    svg.addEventListener('mouseleave', function () {
      tip.style.display = 'none'; hx.style.opacity = 0; ptEls.forEach(function (p) { p.setAttribute('r', 0); });
    });
  }
  function tipDate(b, gran) {
    var d = b.date;
    if (gran === 'month') return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월';
    if (gran === 'week') { var e = addDays(d, 6); return ko(d) + ' ~ ' + ko(e) + ' 주'; }
    var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return ko(d) + ' (' + wd + ')';
  }
  function niceMax(v) { if (v <= 0) return 10; var p = Math.pow(10, Math.floor(Math.log10(v))); var f = v / p; var nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10; return nf * p; }
  function shortNum(v) { if (v >= 1000) return (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k'; return '' + Math.round(v); }

  /* =========================================================
     렌더: 유입 사이트 (막대) + 유입 성격 (도넛) (§2.4)
     ========================================================= */
  function buildHosts(views, includeInternal) {
    var src = siteSources(views, includeInternal);
    var rows = [];
    SOURCES.forEach(function (s) {
      if (!includeInternal && s.key === 'INTERNAL') return;
      var tot = src[s.key];
      HOST_FRAC[s.key].forEach(function (h) { rows.push({ host: h[0], source: s.key, views: Math.round(tot * h[1]) }); });
    });
    rows = rows.filter(function (r) { return r.views > 0; });
    var grand = rows.reduce(function (a, r) { return a + r.views; }, 0);
    rows.forEach(function (r) { r.share = grand ? r.views / grand * 100 : 0; });
    rows.sort(function (a, b) { return b.views - a.views; });
    return rows;
  }
  function isBracket(h) { return h.charAt(0) === '('; }

  function renderHosts(el) {
    var s = computeSnapshot();
    if (s.views === 0) { el.innerHTML = hostsShell(emptyBlock('이 기간에 데이터가 없습니다', '기간을 넓혀 다시 조회해 보세요.')); return; }
    var rows = buildHosts(s.views, state.includeInternal);
    var max = rows[0] ? rows[0].views : 1;
    var shown = state.hostsExpanded ? rows : rows.slice(0, 10);
    var body = shown.map(function (r) {
      var br = isBracket(r.host);
      var info = r.host === '(other)' ? ' ' + infoIcon('하루 고유 유입처 상한(500개)을 넘어 하나로 묶인 나머지입니다.') : '';
      return '<div class="host-row">' +
        '<div class="host-name' + (br ? ' bracket' : '') + '">' + (br ? (BRACKET[r.host] || r.host) : r.host) + info + '</div>' +
        '<span class="src-badge" style="--c:' + srcColor(r.source) + '">' + SRC[r.source].label + '</span>' +
        '<div class="host-bar"><i style="width:' + (r.views / max * 100).toFixed(1) + '%;background:' + srcColor(r.source) + '"></i></div>' +
        '<div class="host-v tnum">' + fmt(r.views) + '</div>' +
        '<div class="host-s tnum">' + pct(r.share) + '%</div>' +
      '</div>';
    }).join('');
    var more = rows.length > 10 ? '<button class="btn sm host-more" id="host-more">' + (state.hostsExpanded ? '접기' : '더 보기 (' + (rows.length - 10) + '개)') + '</button>' : '';
    el.innerHTML = hostsShell('<div class="host-list">' + body + '</div>' + more);
    var mb = el.querySelector('#host-more');
    if (mb) mb.addEventListener('click', function () { state.hostsExpanded = !state.hostsExpanded; renderHosts(el); });
  }
  function hostsShell(inner) {
    return '<div class="card-head"><h3>유입 사이트</h3>' +
      '<label class="incl-toggle" id="incl-1"><span class="cbx' + (state.includeInternal ? ' on' : '') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg></span>내부 이동 포함</label>' +
      '</div><div class="card-pad">' + inner + '</div>';
  }

  function renderDonut(el) {
    var s = computeSnapshot();
    if (s.views === 0) { el.innerHTML = donutShell(emptyBlock('데이터 없음', '')); return; }
    var src = siteSources(s.views, state.includeInternal);
    var order = state.includeInternal ? SOURCES : SOURCES.filter(function (x) { return x.key !== 'INTERNAL'; });
    var total = order.reduce(function (a, x) { return a + src[x.key]; }, 0);
    var R = 52, C = 2 * Math.PI * R, off = 0;
    var segs = order.map(function (x) {
      var frac = total ? src[x.key] / total : 0;
      var len = frac * C;
      var seg = '<circle class="dseg" r="' + R + '" cx="70" cy="70" fill="none" stroke="' + srcColor(x.key) + '" stroke-width="20" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"/>';
      off += len; return seg;
    }).join('');
    var legend = order.map(function (x) {
      var v = src[x.key], p = total ? v / total * 100 : 0;
      return '<div class="lg-row"><span class="lg-dot" style="background:' + srcColor(x.key) + '"></span>' +
        '<span class="lg-lbl">' + x.label + '</span>' +
        '<span class="lg-v tnum">' + fmt(v) + '</span><span class="lg-p tnum">' + pct(p) + '%</span></div>';
    }).join('');
    el.innerHTML = donutShell(
      '<div class="donut-wrap"><div class="donut-ring">' +
        '<svg viewBox="0 0 140 140"><g transform="rotate(-90 70 70)">' + segs + '</g></svg>' +
        '<div class="donut-center"><b class="tnum">' + fmt(total) + '</b><span>총 조회수</span></div>' +
      '</div><div class="donut-legend">' + legend + '</div></div>'
    );
  }
  function donutShell(inner) {
    return '<div class="card-head"><h3>유입 성격</h3>' +
      '<label class="incl-toggle" id="incl-2"><span class="cbx' + (state.includeInternal ? ' on' : '') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg></span>내부 이동 포함</label>' +
      '</div><div class="card-pad">' + inner + '</div>';
  }

  /* =========================================================
     렌더: 글별 조회수 테이블 (§2.5)
     ========================================================= */
  function postViews(p, totalViews) { return Math.round(totalViews * p.pop / POP_SUM); }
  function postSources(p, views) {
    var o = {}, sum = 0;
    SOURCES.forEach(function (s) { o[s.key] = Math.round(views * (p.w[s.key] || 0)); sum += o[s.key]; });
    return o;
  }
  function sortedPosts(totalViews) {
    var arr = POSTS.slice();
    var c = state.sort.col, dir = state.sort.dir === 'asc' ? 1 : -1;
    arr.sort(function (a, b) {
      var va, vb;
      if (c === 'title') { va = a.title; vb = b.title; return va < vb ? -dir : va > vb ? dir : 0; }
      if (c === 'recent') { va = a.publishedAt; vb = b.publishedAt; return (va - vb) * dir; }
      va = postViews(a, totalViews); vb = postViews(b, totalViews); return (va - vb) * dir;
    });
    return arr;
  }
  function stackBar(sources, total, cls) {
    var segs = SOURCES.map(function (s) {
      var v = sources[s.key]; if (!v) return '';
      return '<i style="width:' + (v / total * 100).toFixed(2) + '%;background:' + srcColor(s.key) + '" data-k="' + s.key + '"></i>';
    }).join('');
    return '<div class="stack ' + (cls || '') + '">' + segs + '</div>';
  }
  function arrow(col) {
    if (state.sort.col !== col) return '<span class="arr">▾</span>';
    return '<span class="arr on">' + (state.sort.dir === 'asc' ? '▴' : '▾') + '</span>';
  }
  function renderTable(el) {
    var s = computeSnapshot();
    if (POSTS.length === 0) { el.innerHTML = emptyPosts(); return; }
    if (s.views === 0) { el.innerHTML = '<div class="card"><div class="card-pad">' + emptyBlock('이 기간에 조회된 글이 없습니다', '기간을 넓혀 다시 조회해 보세요.') + '</div></div>'; return; }

    var mobile = window.matchMedia('(max-width:640px)').matches;
    var all = sortedPosts(s.views);
    var total = all.length, pages = Math.ceil(total / PAGE_SIZE);
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * PAGE_SIZE;
    var slice = all.slice(start, start + PAGE_SIZE);

    var html;
    if (mobile) {
      html = '<div class="post-cards">' + slice.map(function (p, i) {
        var v = postViews(p, s.views), sh = p.pop / POP_SUM * 100, ct = CATS[p.cat];
        var src = postSources(p, v);
        return '<div class="pcard" data-post="' + p.id + '">' +
          '<div class="pc-top"><span class="rank-num">' + (start + i + 1) + '</span>' +
          '<span class="pc-title">' + p.title + '</span></div>' +
          '<div class="pc-meta"><span class="chip ' + ct.cls + '"><span class="dot"></span>' + ct.name + '</span>' +
          '<span class="pc-v tnum">' + fmt(v) + '회</span><span class="pc-s tnum faint">' + pct(sh) + '%</span></div>' +
          stackBar(src, v, 'sm') + '</div>';
      }).join('') + '</div>';
    } else {
      var rows = slice.map(function (p, i) {
        var v = postViews(p, s.views), sh = p.pop / POP_SUM * 100, ct = CATS[p.cat];
        var src = postSources(p, v);
        return '<tr data-post="' + p.id + '">' +
          '<td class="rank-col tnum">' + (start + i + 1) + '</td>' +
          '<td class="title-cell">' + p.title + '<div class="sub"><span class="chip ' + ct.cls + '"><span class="dot"></span>' + ct.name + '</span></div></td>' +
          '<td class="num-col tnum">' + fmt(v) + '</td>' +
          '<td class="num-col tnum share-col faint">' + pct(sh) + '%</td>' +
          '<td class="src-col">' + stackBar(src, v) + '</td>' +
        '</tr>';
      }).join('');
      html = '<div class="card"><div class="table-wrap"><table class="tbl stats-tbl"><thead><tr>' +
        '<th class="rank-col">순위</th>' +
        '<th class="sortable" data-sort="title">제목 ' + arrow('title') + '</th>' +
        '<th class="num-col sortable" data-sort="views">조회수 ' + arrow('views') + '</th>' +
        '<th class="num-col share-col">비중</th>' +
        '<th class="src-col">유입 성격</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }
    if (mobile) html = '<div class="card">' + html;

    // pager
    var pager = '<div class="pager">';
    pager += '<button ' + (state.page === 1 ? 'disabled' : '') + ' data-pg="prev">◀</button>';
    var pl = pageList(state.page, pages);
    pl.forEach(function (n) {
      if (n === '…') pager += '<button class="faint" style="border:none;background:transparent" disabled>…</button>';
      else pager += '<button class="' + (n === state.page ? 'on' : '') + '" data-pg="' + n + '">' + n + '</button>';
    });
    pager += '<button ' + (state.page === pages ? 'disabled' : '') + ' data-pg="next">▶</button></div>';
    el.innerHTML = html + '</div>' + (pages > 1 ? pager : '');

    // sort handlers
    el.querySelectorAll('th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var col = th.getAttribute('data-sort');
        if (state.sort.col === col) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
        else { state.sort.col = col; state.sort.dir = col === 'title' ? 'asc' : 'desc'; }
        state.page = 1;
        load(el, skelTable(), renderTable, 260);
      });
    });
    // paging
    el.querySelectorAll('[data-pg]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-pg');
        if (v === 'prev') state.page = Math.max(1, state.page - 1);
        else if (v === 'next') state.page = Math.min(pages, state.page + 1);
        else state.page = +v;
        load(el, skelTable(), renderTable, 240);
      });
    });
    // row/card click → drawer
    el.querySelectorAll('[data-post]').forEach(function (r) {
      r.addEventListener('click', function () { openDrawer(+r.getAttribute('data-post')); });
    });
    // stack hover tooltip
    bindStackTips(el);
  }
  function pageList(cur, pages) {
    var out = [];
    for (var i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || (i >= cur - 1 && i <= cur + 1)) out.push(i);
      else if (out[out.length - 1] !== '…') out.push('…');
    }
    return out;
  }
  function skelTable() {
    var r = '';
    for (var i = 0; i < 8; i++) r += '<div class="skel" style="height:44px;margin:8px 0;border-radius:8px"></div>';
    return '<div class="card"><div class="card-pad">' + r + '</div></div>';
  }
  function emptyPosts() {
    return '<div class="card"><div class="empty"><div class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5"/></svg></div>' +
      '<h3>아직 발행된 글이 없습니다</h3><p>첫 글을 발행하면 이곳에서 조회수를 확인할 수 있습니다.</p>' +
      '<a class="btn primary" href="editor.html">새 글 작성</a></div></div>';
  }

  /* 스택 바 툴팁 */
  var stackTip;
  function bindStackTips(scope) {
    if (!stackTip) { stackTip = document.createElement('div'); stackTip.className = 'stack-tip'; document.body.appendChild(stackTip); }
    scope.querySelectorAll('.stack').forEach(function (st) {
      st.addEventListener('mousemove', function (e) {
        var seg = e.target.closest('i'); if (!seg) { stackTip.style.display = 'none'; return; }
        var k = seg.getAttribute('data-k');
        var w = parseFloat(seg.style.width);
        stackTip.innerHTML = '<span class="st-dot" style="background:' + srcColor(k) + '"></span>' + SRC[k].label + ' <b>' + pct(w) + '%</b>';
        stackTip.style.display = 'flex';
        stackTip.style.left = (e.clientX + 12) + 'px';
        stackTip.style.top = (e.clientY - 34) + 'px';
      });
      st.addEventListener('mouseleave', function () { stackTip.style.display = 'none'; });
    });
  }

  /* =========================================================
     글 상세 드로어 (§3)
     ========================================================= */
  function openDrawer(id) {
    var p = POSTS.find(function (x) { return x.id === id; });
    if (!p) return;
    state.openPost = id;
    setUrlPost(id);
    var ov = document.getElementById('stat-drawer-ov'), dr = document.getElementById('stat-drawer');
    ov.classList.add('open'); dr.classList.add('open'); dr.setAttribute('aria-hidden', 'false');
    renderDrawer(p);
  }
  function closeDrawer() {
    state.openPost = null; setUrlPost(null);
    document.getElementById('stat-drawer-ov').classList.remove('open');
    var dr = document.getElementById('stat-drawer'); dr.classList.remove('open'); dr.setAttribute('aria-hidden', 'true');
  }
  function renderDrawer(p) {
    var s = computeSnapshot();
    var views = postViews(p, s.views);
    var totalAll = Math.round(views * (4.2 + noise(p.slug) * 3.5)); // 누적 > 기간
    var ct = CATS[p.cat];
    var body = document.getElementById('dr-body');

    // 글 일별 시리즈 = 사이트 일별 * 글 비중
    var frac = p.pop / POP_SUM;
    var pseries = state.cur.map(function (d) { return { date: d.date, views: Math.round(d.views * frac) }; });
    var pbuckets = bucketize(pseries, state.gran);

    document.getElementById('dr-title').textContent = p.title;
    document.getElementById('dr-meta').innerHTML =
      '<span class="chip ' + ct.cls + '"><span class="dot"></span>' + ct.name + '</span>' +
      '<span class="dr-dot">·</span><span>발행 ' + iso(p.publishedAt) + '</span>';

    var src = postSources(p, views);
    var srcTotal = SOURCES.reduce(function (a, x) { return a + src[x.key]; }, 0);
    var srcRows = SOURCES.map(function (x) {
      var v = src[x.key]; if (!v) return '';
      return '<div class="dr-src-row"><span class="lg-dot" style="background:' + srcColor(x.key) + '"></span>' +
        '<span class="lg-lbl">' + x.label + '</span><span class="lg-v tnum">' + fmt(v) + '</span>' +
        '<span class="lg-p tnum">' + pct(v / srcTotal * 100) + '%</span></div>';
    }).join('');

    body.innerHTML =
      '<div class="dr-sum">' +
        '<div class="dr-kpi"><span>기간 조회수</span><b class="tnum">' + fmt(views) + '</b></div>' +
        '<div class="dr-kpi"><span>총 누적</span><b class="tnum">' + fmt(totalAll) + '</b></div>' +
      '</div>' +
      '<div class="dr-sec"><label>기간 내 조회수 추이 <em>' + granLabel() + '</em></label>' +
        drawerChart(pbuckets) + '</div>' +
      '<div class="dr-sec"><label>유입 성격</label>' + stackBar(src, srcTotal, 'lg') +
        '<div class="dr-src-list">' + srcRows + '</div></div>';

    document.getElementById('dr-view').href = '../article.html';
    document.getElementById('dr-edit').href = 'editor.html';
  }
  function granLabel() { return state.gran === 'day' ? '일별' : state.gran === 'week' ? '주별' : '월별'; }
  function drawerChart(buckets) {
    var W = 380, H = 130, PT = 8, PB = 18, PL = 6, PR = 6;
    var iw = W - PL - PR, ih = H - PT - PB, n = buckets.length;
    var max = 1; buckets.forEach(function (b) { max = Math.max(max, b.views); });
    if (max <= 0) return '<div class="dr-chart-empty">이 기간에 데이터가 없습니다</div>';
    var X = function (i) { return PL + (n === 1 ? iw / 2 : iw * i / (n - 1)); };
    var Y = function (v) { return PT + ih - v / max * ih; };
    var path = buckets.map(function (b, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(b.views).toFixed(1); }).join(' ');
    var area = path + ' L' + X(n - 1).toFixed(1) + ' ' + (PT + ih) + ' L' + X(0).toFixed(1) + ' ' + (PT + ih) + ' Z';
    return '<svg class="dr-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<path class="area" d="' + area + '"/><path class="line-cur" d="' + path + '"/></svg>';
  }

  /* URL ?post= 복원 */
  function setUrlPost(id) {
    try {
      var u = new URL(window.location.href);
      if (id) u.searchParams.set('post', id); else u.searchParams.delete('post');
      history.replaceState(null, '', u);
    } catch (e) {}
  }

  /* =========================================================
     ⓘ 팝오버 / 인라인 배너 / 빈 블록
     ========================================================= */
  var popId = 0;
  function infoIcon(html, align) {
    var id = 'pop-' + (++popId);
    return '<span class="info-ic" data-pop="' + id + '" tabindex="0" role="button" aria-label="안내">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>' +
      '<span class="info-pop' + (align === 'right' ? ' align-right' : '') + '" id="' + id + '">' + html + '</span></span>';
  }
  function emptyBlock(t, s) {
    return '<div class="mini-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 3v18h18"/><path d="M7 14l3-3 3 3 4-5"/></svg>' +
      '<div class="me-t">' + t + '</div>' + (s ? '<div class="me-s">' + s + '</div>' : '') + '</div>';
  }
  function renderBanner() {
    var el = document.getElementById('stat-banner');
    if (state.from < STATS_SINCE_D) {
      el.innerHTML = '<div class="stat-inline-banner"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>' +
        '<span>일별 통계는 <b>' + STATS_SINCE + '</b>부터 집계됩니다. 그 이전 조회수는 <b>‘총 누적 조회수’</b>에만 포함되며, 그래프에서는 0으로 표시됩니다.</span></div>';
      el.style.display = 'block';
    } else { el.innerHTML = ''; el.style.display = 'none'; }
  }

  /* =========================================================
     컨트롤 바 + 오케스트레이션
     ========================================================= */
  function refreshAll() {
    // 이전 계산 캐시
    var s = computeSnapshot(); state.cur = s.cur; state.prev = s.prev;
    renderBanner();
    load(document.getElementById('region-cards'), skelCards(), renderCards, 300);
    load(document.getElementById('region-trend'), '<div class="card"><div class="card-pad"><div class="skel" style="height:320px;border-radius:8px"></div></div></div>', function (el) {
      el.innerHTML = '<div class="card" id="trend-card"></div>';
      renderTrend(el.querySelector('#trend-card'));
    }, 420);
    load(document.getElementById('region-hosts'), '<div class="card"><div class="card-pad"><div class="skel" style="height:360px;border-radius:8px"></div></div></div>', function (el) {
      el.innerHTML = '<div class="card" id="hosts-card"></div>'; renderHosts(el.querySelector('#hosts-card'));
    }, 460);
    load(document.getElementById('region-donut'), '<div class="card"><div class="card-pad"><div class="skel" style="height:360px;border-radius:8px"></div></div></div>', function (el) {
      el.innerHTML = '<div class="card" id="donut-card"></div>'; renderDonut(el.querySelector('#donut-card'));
    }, 500);
    load(document.getElementById('region-table'), skelTable(), renderTable, 540);
    if (state.openPost) { var p = POSTS.find(function (x) { return x.id === state.openPost; }); if (p) renderDrawer(p); }
  }
  // 유입 영역만 (내부 이동 토글)
  function refreshInflux() {
    load(document.getElementById('region-hosts'), '<div class="card"><div class="card-pad"><div class="skel" style="height:360px;border-radius:8px"></div></div></div>', function (el) {
      el.innerHTML = '<div class="card" id="hosts-card"></div>'; renderHosts(el.querySelector('#hosts-card'));
    }, 300);
    load(document.getElementById('region-donut'), '<div class="card"><div class="card-pad"><div class="skel" style="height:360px;border-radius:8px"></div></div></div>', function (el) {
      el.innerHTML = '<div class="card" id="donut-card"></div>'; renderDonut(el.querySelector('#donut-card'));
    }, 340);
  }
  // 추이 + 드로어 그래프만 (단위 토글)
  function refreshTrend() {
    load(document.getElementById('region-trend'), '<div class="card"><div class="card-pad"><div class="skel" style="height:320px;border-radius:8px"></div></div></div>', function (el) {
      el.innerHTML = '<div class="card" id="trend-card"></div>'; renderTrend(el.querySelector('#trend-card'));
    }, 300);
    if (state.openPost) { var p = POSTS.find(function (x) { return x.id === state.openPost; }); if (p) renderDrawer(p); }
  }

  function syncGranButtons() {
    document.querySelectorAll('#gran-seg button').forEach(function (b) {
      var g = b.getAttribute('data-gran');
      var en = granEnabled(g);
      b.disabled = !en;
      b.classList.toggle('on', state.gran === g);
      b.title = en ? '' : (g === 'week' ? '기간이 짧아 주 단위로 볼 수 없습니다 (14일 이상 필요)' : '기간이 짧아 월 단위로 볼 수 없습니다 (60일 이상 필요)');
    });
  }
  function syncPresetButtons() {
    document.querySelectorAll('#preset-seg button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-preset') === state.preset);
    });
    document.getElementById('custom-range').style.display = state.preset === 'custom' ? 'flex' : 'none';
  }

  function applyPreset(p) {
    state.preset = p;
    if (p !== 'custom') { var r = presetRange(p); state.from = r.from; state.to = r.to; }
    // 단위 폴백
    if (!granEnabled(state.gran)) state.gran = largestEnabledGran();
    syncPresetButtons(); syncGranButtons();
    if (p === 'custom') {
      document.getElementById('cd-from').value = iso(state.from);
      document.getElementById('cd-to').value = iso(state.to);
    }
    state.page = 1; state.hostsExpanded = false;
    refreshAll();
  }
  function applyCustom() {
    var f = document.getElementById('cd-from').value, t = document.getElementById('cd-to').value;
    var err = document.getElementById('cd-err');
    if (!f || !t) return;
    var fd = new Date(f + 'T00:00:00'), td = new Date(t + 'T00:00:00');
    if (fd > td) { err.textContent = '시작일이 종료일보다 늦습니다.'; err.style.display = 'block'; return; }
    if (daysBetween(fd, td) + 1 > 90) { err.textContent = '조회 기간은 최대 90일까지 가능합니다.'; err.style.display = 'block'; return; }
    err.style.display = 'none';
    state.from = fd; state.to = td;
    if (!granEnabled(state.gran)) state.gran = largestEnabledGran();
    syncGranButtons();
    state.page = 1; state.hostsExpanded = false;
    refreshAll();
  }

  /* ---------- init ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var r = presetRange('30'); state.from = r.from; state.to = r.to;

    // preset seg
    document.querySelectorAll('#preset-seg button').forEach(function (b) {
      b.addEventListener('click', function () { applyPreset(b.getAttribute('data-preset')); });
    });
    // gran seg
    document.querySelectorAll('#gran-seg button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        state.gran = b.getAttribute('data-gran'); syncGranButtons(); refreshTrend();
      });
    });
    // custom date
    document.getElementById('cd-from').addEventListener('change', applyCustom);
    document.getElementById('cd-to').addEventListener('change', applyCustom);

    // include-internal 토글 (연동) — 이벤트 위임
    document.addEventListener('click', function (e) {
      var inc = e.target.closest('.incl-toggle');
      if (inc) { state.includeInternal = !state.includeInternal; refreshInflux(); return; }
      // 팝오버
      var ii = e.target.closest('.info-ic');
      if (ii) { e.stopPropagation(); togglePop(ii.getAttribute('data-pop'), ii); return; }
      if (!e.target.closest('.info-pop')) closeAllPops();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeAllPops(); if (state.openPost) closeDrawer(); } });

    // drawer close
    document.getElementById('stat-drawer-ov').addEventListener('click', closeDrawer);
    document.getElementById('dr-close').addEventListener('click', closeDrawer);

    // 반응형 테이블 재렌더
    var mqMobile = window.matchMedia('(max-width:640px)');
    (mqMobile.addEventListener ? mqMobile.addEventListener.bind(mqMobile, 'change') : mqMobile.addListener.bind(mqMobile))(function () {
      renderTable(document.getElementById('region-table'));
    });

    syncPresetButtons(); syncGranButtons();
    refreshAll();

    // URL 복원
    try {
      var pid = +(new URL(location.href).searchParams.get('post'));
      if (pid) setTimeout(function () { openDrawer(pid); }, 600);
    } catch (e) {}
  });

  function togglePop(id, anchor) {
    var pop = document.getElementById(id); if (!pop) return;
    var isOpen = pop.classList.contains('open');
    closeAllPops();
    if (isOpen) return;
    pop.classList.add('open');
    // 화면 밖 방지: 좌우 위치 보정
    pop.style.left = ''; pop.style.right = '';
    var r = pop.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) { pop.style.left = 'auto'; pop.style.right = '0'; }
  }
  function closeAllPops() { document.querySelectorAll('.info-pop.open').forEach(function (p) { p.classList.remove('open'); }); }

})();
