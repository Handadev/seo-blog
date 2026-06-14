/* 와우인포 Admin — 브랜드 설정 (사이트명 / 로고 / 파비콘) 컨트롤러
   변경은 draft에 모았다가 "브랜드 저장 및 적용"을 누를 때
   localStorage('wow-branding')에 반영하고 window.applyBranding()으로 즉시 적용한다. */
(function () {
  'use strict';
  if (!document.getElementById('bd-save')) return;
  var $ = function (s) { return document.querySelector(s); };
  var BKEY = 'wow-branding';
  var DEF = { nameKo: '와우인포', nameEn: '', monogram: 'W', logoMode: 'monogram', logoImage: '', favicon: '' };

  function readRaw() { try { return JSON.parse(localStorage.getItem(BKEY) || '{}') || {}; } catch (e) { return {}; } }
  var raw = readRaw();
  var d = {
    nameKo: raw.nameKo || DEF.nameKo,
    nameEn: raw.nameEn || '',
    monogram: raw.monogram || DEF.monogram,
    logoMode: raw.logoMode || DEF.logoMode,
    logoImage: raw.logoImage || '',
    favicon: raw.favicon || ''
  };

  /* ---------- helpers ---------- */
  function readImageFile(file, cb) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { window.toast && window.toast('이미지 파일만 업로드할 수 있습니다', 'err'); return; }
    if (file.size > 2 * 1024 * 1024) { window.toast && window.toast('2MB 이하 이미지를 권장합니다', 'err'); }
    var r = new FileReader();
    r.onload = function () { cb(r.result, file.name); };
    r.readAsDataURL(file);
  }
  function imgDims(src, cb) {
    var im = new Image();
    im.onload = function () { cb(im.naturalWidth, im.naturalHeight); };
    im.onerror = function () { cb(0, 0); };
    im.src = src;
  }
  function extOf(dataURL) {
    var m = /^data:image\/([a-z.+-]+);/i.exec(dataURL || '');
    if (!m) return 'png';
    var t = m[1].toLowerCase();
    if (t.indexOf('svg') > -1) return 'svg';
    if (t.indexOf('icon') > -1 || t.indexOf('ico') > -1) return 'ico';
    if (t === 'jpeg') return 'jpg';
    return t;
  }
  function download(src, name) {
    var a = document.createElement('a');
    a.href = src; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- render ---------- */
  function renderPreview() {
    var mark = $('#bd-mark'), name = $('#bd-name');
    name.textContent = d.nameKo || '와우인포';
    if (d.logoMode === 'image' && d.logoImage) {
      mark.classList.add('has-img'); mark.innerHTML = '<img alt="logo" src="' + d.logoImage + '">';
    } else {
      mark.classList.remove('has-img'); mark.textContent = d.monogram || 'W';
    }
  }
  function renderModes() {
    $('#bd-logo-mode').querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mode === d.logoMode);
    });
    $('#bd-mode-monogram').classList.toggle('hide', d.logoMode !== 'monogram');
    $('#bd-mode-image').classList.toggle('hide', d.logoMode !== 'image');
  }
  function renderLogoCurrent() {
    var box = $('#bd-logo-current');
    if (d.logoImage) {
      box.classList.remove('hide');
      $('#bd-logo-thumb').src = d.logoImage;
      imgDims(d.logoImage, function (w, h) {
        $('#bd-logo-dim').textContent = w ? (w + '×' + h + 'px') : '업로드됨';
      });
    } else {
      box.classList.add('hide');
    }
  }
  function currentFavicon() {
    return d.favicon || (window.wowGenFavicon ? window.wowGenFavicon(d, 128) : '');
  }
  function renderFav() {
    $('#bd-fav-img').src = currentFavicon();
    $('#bd-fav-reset').classList.toggle('hide', !d.favicon);
  }
  function renderAll() { renderPreview(); renderModes(); renderLogoCurrent(); renderFav(); }

  /* ---------- inputs ---------- */
  $('#bd-ko').addEventListener('input', function (e) { d.nameKo = e.target.value; renderPreview(); });
  $('#bd-en').addEventListener('input', function (e) { d.nameEn = e.target.value; });
  $('#bd-mono').addEventListener('input', function (e) {
    d.monogram = e.target.value.trim() || 'W';
    renderPreview(); renderFav();
  });

  /* ---------- logo mode segmented ---------- */
  $('#bd-logo-mode').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    d.logoMode = b.dataset.mode; renderModes(); renderPreview();
  });

  /* ---------- logo image upload ---------- */
  var logoDrop = $('#bd-logo-drop'), logoFile = $('#bd-logo-file');
  logoDrop.addEventListener('click', function () { logoFile.click(); });
  logoDrop.addEventListener('dragover', function (e) { e.preventDefault(); logoDrop.classList.add('drag'); });
  logoDrop.addEventListener('dragleave', function () { logoDrop.classList.remove('drag'); });
  logoDrop.addEventListener('drop', function (e) {
    e.preventDefault(); logoDrop.classList.remove('drag');
    readImageFile(e.dataTransfer.files[0], function (url) { d.logoImage = url; renderLogoCurrent(); renderPreview(); });
  });
  logoFile.addEventListener('change', function (e) {
    readImageFile(e.target.files[0], function (url) { d.logoImage = url; renderLogoCurrent(); renderPreview(); });
    e.target.value = '';
  });
  $('#bd-logo-rm').addEventListener('click', function () {
    d.logoImage = ''; renderLogoCurrent(); renderPreview();
    window.toast && window.toast('로고 이미지를 제거했습니다', 'ok');
  });

  /* ---------- favicon ---------- */
  var favFile = $('#bd-fav-file');
  $('#bd-fav-upload').addEventListener('click', function () { favFile.click(); });
  favFile.addEventListener('change', function (e) {
    readImageFile(e.target.files[0], function (url) { d.favicon = url; renderFav(); });
    e.target.value = '';
  });
  $('#bd-fav-reset').addEventListener('click', function () {
    d.favicon = ''; renderFav();
    window.toast && window.toast('파비콘을 모노그램 자동 생성으로 되돌립니다', 'ok');
  });
  $('#bd-fav-dl').addEventListener('click', function () {
    var src = currentFavicon();
    if (!src) return;
    download(src, 'favicon.' + extOf(src));
    window.toast && window.toast('파비콘을 내려받았습니다', 'ok');
  });

  /* ---------- monogram → favicon download (3-2) ---------- */
  $('#bd-dl-mono').addEventListener('click', function () {
    if (!window.wowGenFavicon) return;
    download(window.wowGenFavicon(d, 256), 'favicon.png');
    window.toast && window.toast('모노그램 파비콘(256px)을 내려받았습니다', 'ok');
  });

  /* ---------- save / reset ---------- */
  $('#bd-save').addEventListener('click', function () {
    if (!(d.nameKo || '').trim()) { window.toast && window.toast('사이트 이름을 입력하세요', 'err'); $('#bd-ko').focus(); return; }
    var obj = {
      nameKo: d.nameKo.trim(),
      nameEn: (d.nameEn || '').trim(),
      monogram: (d.monogram || 'W').trim(),
      logoMode: d.logoMode,
      logoImage: d.logoMode === 'image' ? d.logoImage : (d.logoImage || ''),
      favicon: d.favicon || ''
    };
    try { localStorage.setItem(BKEY, JSON.stringify(obj)); } catch (e) {
      window.toast && window.toast('저장 공간이 부족합니다. 이미지 용량을 줄여주세요', 'err'); return;
    }
    if (window.applyBranding) window.applyBranding();
    renderFav();
    window.toast && window.toast('브랜드가 저장되었습니다 · 모든 페이지에 반영됩니다', 'ok');
  });
  $('#bd-reset').addEventListener('click', function () {
    d = { nameKo: DEF.nameKo, nameEn: '', monogram: 'W', logoMode: 'monogram', logoImage: '', favicon: '' };
    $('#bd-ko').value = d.nameKo; $('#bd-en').value = ''; $('#bd-mono').value = 'W';
    renderAll();
    window.toast && window.toast('기본 브랜드 값으로 되돌렸습니다. 저장하면 적용됩니다', 'ok');
  });

  /* ---------- init field values ---------- */
  $('#bd-ko').value = d.nameKo;
  $('#bd-en').value = d.nameEn;
  $('#bd-mono').value = d.monogram;
  renderAll();
})();
