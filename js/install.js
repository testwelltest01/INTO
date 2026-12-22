/* =====================================================================
 * 앱 설치(PWA) 유도
 *  - 안드로이드 크롬/삼성인터넷: 설치 창(beforeinstallprompt) 바로 띄우기
 *  - 아이폰 사파리/크롬: 단계별 "홈 화면에 추가" 안내 시트 (iOS 26은 누를 곳을 보여 주는 움직이는 그림)
 *  - 카카오톡·네이버·인스타 등 앱 안 브라우저: 기본 브라우저로 빠져나가기
 *  - PC: 휴대폰으로 찍을 QR 코드
 *  - 처음 방문 시 자동 안내 (닫으면 며칠 동안 다시 안 띄움)
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon;
  var ua = navigator.userAgent || '';
  var LS_DISMISS = 'into_install_dismiss_until';
  var SS_SHOWN = 'into_install_shown';
  var SS_KAKAO = 'into_kakao_escape_tried';

  var env = (function () {
    var ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var iphone = /iPhone|iPod/i.test(ua);
    var android = /Android/i.test(ua);
    var inapp = /KAKAOTALK/i.test(ua) ? 'kakao'
      : /NAVER\(inapp/i.test(ua) ? 'naver'
      : /Instagram/i.test(ua) ? 'instagram'
      : /FBAN|FBAV|FB_IAB/i.test(ua) ? 'facebook'
      : /\bLine\//i.test(ua) ? 'line'
      : /DaumApps/i.test(ua) ? 'daum'
      : /\bBAND\//i.test(ua) ? 'band'
      : /everytimeApp/i.test(ua) ? 'everytime'
      : (android && /; wv\)/.test(ua)) ? 'webview' : '';
    // iOS 26부터 Safari는 주소 정보(UA)에 iOS 버전을 18로 고정해서 보냄 → Safari 버전(Version/26)도 같이 봄.
    // 크롬처럼 Safari 버전이 안 붙는 브라우저는 iOS 26 엔진에 처음 들어간 기능(스크롤 연동 애니메이션)으로 확인.
    var iosVer = Math.max(+(ua.match(/OS (\d+)_/) || [])[1] || 0, ios ? +(ua.match(/Version\/(\d+)/) || [])[1] || 0 : 0);
    if (ios && iosVer >= 18 && iosVer < 26) {
      try { if (CSS.supports('animation-timeline', 'scroll()')) iosVer = 26; } catch (e) { }
    }
    var browser = ios
      ? (/CriOS/i.test(ua) ? 'chrome' : /FxiOS|EdgiOS|OPiOS|Whale|DuckDuckGo/i.test(ua) ? 'other' : inapp ? 'inapp' : 'safari')
      : android ? (/SamsungBrowser/i.test(ua) ? 'samsung' : /Whale/i.test(ua) ? 'whale' : /Firefox/i.test(ua) ? 'firefox' : inapp ? 'inapp' : 'chrome')
      : 'desktop';
    return {
      ios: ios, iphone: iphone, android: android, mobile: ios || android || /Mobi/i.test(ua),
      inapp: inapp, browser: browser, iosVer: iosVer
    };
  })();

  var Install = window.Install = { env: env, deferred: null };

  Install.standalone = function () {
    return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  };
  Install.appURL = function () { return location.origin + location.pathname.replace(/index\.html$/, ''); };
  Install.installURL = function () { return Install.appURL() + '#/install'; };

  // 설치 안내를 보여 줄 수 있는 상황인지
  Install.canShow = function () {
    if (Install.standalone()) return false;
    return env.mobile || !!Install.deferred;
  };

  /* ---------- 앱 안 브라우저에서 빠져나가기 ---------- */
  Install.escapeInApp = function () {
    var here = location.href;
    if (env.inapp === 'kakao') {
      location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(here);
      return true;
    }
    if (env.inapp === 'line') {
      var u = location.origin + location.pathname + (location.search ? location.search + '&' : '?') + 'openExternalBrowser=1' + location.hash;
      location.href = u; return true;
    }
    if (env.android) {
      location.href = 'intent://' + location.host + location.pathname + location.search +
        '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(here) + ';end';
      return true;
    }
    return false; // 아이폰의 다른 앱들은 사용자가 직접 Safari로 열어야 함
  };

  /* ---------- 공유 / 링크 복사 ---------- */
  Install.copy = function (text, msg) {
    var done = function () { U.toast(msg || '링크를 복사했어요.'); };
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    fallback();
    function fallback() {
      var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { U.toast(text); } t.remove();
    }
  };
  Install.share = function () {
    var data = { title: 'INTO CHURCH 인투처치', text: '인투처치 앱 — 이번 주 질문, 교회 소식, 예배 안내', url: Install.installURL() };
    if (navigator.share) return navigator.share(data).catch(function () { });
    Install.copy(data.url, '앱 링크를 복사했어요. 단톡방에 붙여 넣어 주세요.');
  };

  /* ---------- QR 코드 (PC → 휴대폰) ---------- */
  var qrLoading = null;
  function loadQR() {
    if (window.qrcode) return Promise.resolve();
    if (qrLoading) return qrLoading;
    qrLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script'); s.src = 'assets/vendor/qrcode.js';
      s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
    });
    return qrLoading;
  }
  function makeQR(text) { var q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q; }
  Install.qrSVG = function (text) {
    return loadQR().then(function () {
      var q = makeQR(text), n = q.getModuleCount(), d = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
      return '<svg class="qr" viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges" role="img" aria-label="앱 주소 QR 코드"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#423B36"/></svg>';
    });
  };
  // 주보 인쇄용 PNG (로고 + 안내 문구 포함)
  Install.qrPNG = function (text) {
    return loadQR().then(function () {
      var q = makeQR(text), n = q.getModuleCount();
      var W = 1200, H = 1500, pad = 150, cell = Math.floor((W - pad * 2) / n), size = cell * n, ox = (W - size) / 2, oy = 360;
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d');
      x.fillStyle = '#F3F1EC'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#423B36'; x.textAlign = 'center';
      x.font = '700 72px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.fillText('인투처치 앱 설치하기', W / 2, 170);
      x.font = '400 40px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.fillStyle = '#5E5751';
      x.fillText('휴대폰 카메라로 QR 코드를 찍어 주세요', W / 2, 250);
      x.fillStyle = '#fff'; x.fillRect(ox - 30, oy - 30, size + 60, size + 60);
      x.fillStyle = '#423B36';
      for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) if (q.isDark(r, col)) x.fillRect(ox + col * cell, oy + r * cell, cell, cell);
      x.font = '500 38px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.fillText(text.replace(/^https?:\/\//, '').replace(/#\/install$/, ''), W / 2, oy + size + 110);
      x.font = '400 34px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.fillStyle = '#5E5751';
      x.fillText('아이폰: 공유 → 홈 화면에 추가   ·   안드로이드: 앱 설치', W / 2, oy + size + 175);
      return new Promise(function (res) { c.toBlob(res, 'image/png'); });
    });
  };

  /* ---------- 안내 시트 ---------- */
  var SHARE_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  var ADD_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>';
  var DOTS_IC = '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
  var KEBAB_IC = '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';

  function step(n, html) { return '<li><span class="is-n">' + n + '</span><div>' + html + '</div></li>'; }

  /* ---------- 움직이는 설치 안내 (아이폰 iOS 26 · Safari / Chrome) ----------
   * 실제 화면 캡처 대신 단순하게 그린 휴대폰 화면을 장면별로 넘기며, 손가락 표시로 누를 곳을 보여 줌.
   * 장면 = { on: 보이는 층(data-l), tap: 누를 곳(data-t), step: 오른쪽 단계 목록에서 강조할 번호 }
   */
  function svg(d, fill) { return '<svg class="ic" viewBox="0 0 24 24" ' + (fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + '>' + d + '</svg>'; }
  var PAGE_MENU_IC = svg('<path d="M4 7h16M4 12h16M4 17h10"/>');
  var MORE_IC = svg('<path d="m6 9 6 6 6-6"/>');
  var D_BACK = svg('<path d="m15 5-7 7 7 7"/>');
  var D_ARROW_L = svg('<path d="M19 12H5m6-6-6 6 6 6"/>');
  var D_ARROW_R = svg('<path d="M5 12h14m-6-6 6 6-6 6"/>');
  var D_TABS = svg('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>');
  var D_RELOAD = svg('<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"/>');
  var D_COPY = svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>');
  var D_BOOKMARK = svg('<path d="M6 4h12v16l-6-4-6 4z"/>');
  var D_DEVICE = svg('<rect x="3" y="5" width="13" height="10" rx="1.5"/><rect x="16" y="9" width="5" height="10" rx="1"/>');
  var D_GLASSES = svg('<circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14h4"/>');
  var D_SPARK = svg('<path d="M12 3c.6 4.6 3.4 7.4 9 9-5.6 1.6-8.4 4.4-9 9-.6-4.6-3.4-7.4-9-9 5.6-1.6 8.4-4.4 9-9z"/>', true);
  var D_CHECK = svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>');
  var D_PAUSE = svg('<rect x="7" y="5" width="3.5" height="14" rx="1"/><rect x="13.5" y="5" width="3.5" height="14" rx="1"/>', true);
  var D_PLAY = svg('<path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5z"/>', true);

  var DEMOS = {
    safari: {
      lead: '아이폰은 이렇게 설치해요.',
      steps: [
        '주소창 왼쪽 ' + PAGE_MENU_IC + ' 버튼을 누르세요<span class="is-sub">••• 버튼이 보이면 그걸 눌러요</span>',
        '<b>공유</b> ' + SHARE_IC + '를 누르세요',
        '<b>더 보기</b> ' + MORE_IC + ' → <b>홈 화면에 추가</b> ' + ADD_IC,
        '<b>웹 앱으로 열기</b>가 켜진 채로 <b>추가</b>를 누르면 끝!'
      ],
      scenes: [
        { on: 'page', tap: 'menu', step: 0 },
        { on: 'page menu', tap: 'share', step: 1 },
        { on: 'page dim share', tap: 'more', step: 2 },
        { on: 'page dim list', tap: 'add', step: 2 },
        { on: 'dialog', tap: 'ok', step: 3 },
        { on: 'home', step: 3 }
      ]
    },
    chrome: {
      lead: '아이폰 크롬에서는 이렇게 설치해요.',
      steps: [
        '주소창 왼쪽 <b>공유</b> ' + SHARE_IC + ' 버튼을 누르세요',
        '<b>더 보기</b> ' + MORE_IC + ' → <b>홈 화면에 추가</b> ' + ADD_IC,
        '<b>웹 앱으로 열기</b>가 켜진 채로 <b>추가</b>를 누르면 끝!'
      ],
      scenes: [
        { on: 'page', tap: 'share', step: 0 },
        { on: 'page dim share', tap: 'more', step: 1 },
        { on: 'page dim list', tap: 'add', step: 1 },
        { on: 'dialog', tap: 'ok', step: 2 },
        { on: 'home', step: 2 }
      ]
    }
  };

  function demoScreen(kind) {
    var chrome = kind === 'chrome';
    var app = '<img src="assets/icons/icon-192.png" alt="">';
    var status = function (cls) { return '<div class="idm-status' + (cls ? ' ' + cls : '') + '"><b>9:41</b><i></i></div>'; };
    var act = function (ic, label, t) { return '<span class="idm-act"><i' + (t ? ' data-t="' + t + '"' : '') + '>' + ic + '</i>' + label + '</span>'; };
    var rows = function (list) {
      return list.map(function (g) {
        return '<div class="idm-group">' + g.map(function (x) {
          return x === '홈 화면에 추가' ? '<span class="idm-li" data-t="add">' + ADD_IC + x + '</span>' : '<span class="idm-li"><i></i>' + x + '</span>';
        }).join('') + '</div>';
      }).join('');
    };
    var head = '<div class="idm-sh-head">' + app + '<div><b>INTO CHURCH</b><span>into-church-app.vercel.app</span></div></div>';
    var hues = ['#C9B8A6', '#9FB0A3', '#B5A3B8', '#A9B6C4', '#D0B49A', '#A7A19A', '#C4A9A0', '#9EB4B0', '#BFB49B', '#B0A3A0', '#A5ADBC'];
    var keys = function (n) { return '<div>' + new Array(n + 1).join('<i></i>') + '</div>'; };

    return (
      // 1) 브라우저 화면
      '<div class="idl idm-page' + (chrome ? ' chrome' : '') + '" data-l="page">' + status(chrome ? 'dark' : '') +
        (chrome ? '<div class="idm-top"><span class="idm-ib" data-t="share">' + SHARE_IC + '</span><span class="idm-url">into-church-app…</span><span class="idm-ib">' + DOTS_IC + '</span></div>' : '') +
        '<div class="idm-site">' +
          '<div class="idm-brand">' + U.markSVG() + '<b>INTO CHURCH</b><span>앱 설치</span></div>' +
          '<p class="idm-hero">더 깊이,<br>더 가까이,<br>더 낮게</p>' +
          '<i class="idm-line"></i><i class="idm-line"></i><i class="idm-line short"></i>' +
          '<div class="idm-card"></div>' +
        '</div>' +
        (chrome
          ? '<div class="idm-bar chrome"><span>' + D_ARROW_L + '</span><span>' + D_ARROW_R + '</span><span class="idm-plus">+</span><span class="idm-tabs">5</span><span>' + D_SPARK + '</span></div>'
          : '<div class="idm-bar safari"><span class="idm-round">' + D_BACK + '</span><span class="idm-pill"><span class="idm-ib" data-t="menu">' + PAGE_MENU_IC + '</span><em>app.vercel.app</em>' + D_RELOAD + '</span><span class="idm-round">' + D_TABS + '</span></div>') +
      '</div>' +
      '<div class="idl idm-dim" data-l="dim"></div>' +
      // 2) Safari 주소창 메뉴
      (chrome ? '' :
        '<div class="idl idm-menu" data-l="menu">' +
          '<span class="idm-mi">영어로 번역</span>' +
          '<span class="idm-mi sep" data-t="share">' + SHARE_IC + '공유</span>' +
          '<span class="idm-mi">' + D_BOOKMARK + '북마크에 추가</span>' +
          '<span class="idm-mi sep">페이지에서 찾기</span>' +
          '<span class="idm-mi">방해 요소 가리기</span>' +
        '</div>') +
      // 3) 공유 창
      '<div class="idl idm-sheet idm-share" data-l="share">' + head +
        '<div class="idm-row people"><i></i><i></i><i></i><i></i></div>' +
        '<div class="idm-row apps"><i></i><i></i><i></i><i></i></div>' +
        '<div class="idm-row acts">' + act(D_COPY, '복사') + (chrome ? act(D_DEVICE, '보내기') : act(D_BOOKMARK, '북마크')) + act(D_GLASSES, '읽기 목록') + act(MORE_IC, '<b>더 보기</b>', 'more') + '</div>' +
      '</div>' +
      // 4) 더 보기를 누른 목록
      '<div class="idl idm-sheet idm-list" data-l="list">' + head +
        rows(chrome
          ? [['북마크에 추가', 'QR 코드 만들기', '페이지에서 찾기', '인쇄'], ['홈 화면에 추가', '빠른 메모에 추가', 'Safari에서 열기']]
          : [['북마크를 추가할 폴더…', '즐겨찾기에 추가', '빠른 메모에 추가', '페이지에서 찾기', '홈 화면에 추가'], ['마크업', '프린트']]) +
      '</div>' +
      // 5) 홈 화면에 추가 창
      '<div class="idl idm-dialog" data-l="dialog">' + status('dark') +
        '<div class="idm-dl-top"><span class="idm-x">×</span><b>홈 화면에 추가</b><span class="idm-ok" data-t="ok">추가</span></div>' +
        '<div class="idm-dl-app">' + app + '<div><b>인투처치</b><span>https://into-church-app…</span></div></div>' +
        '<div class="idm-dl-tog"><span>웹 앱으로 열기</span><i></i></div>' +
        '<div class="idm-kb">' + keys(10) + keys(9) + keys(7) + '<div><i></i><i class="space"></i><i class="go"></i></div></div>' +
      '</div>' +
      // 6) 홈 화면에 아이콘이 생김
      '<div class="idl idm-home" data-l="home">' + status('dark') +
        '<div class="idm-apps">' + hues.map(function (c) { return '<span><i style="background:' + c + '"></i><em></em></span>'; }).join('') +
          '<span class="idm-new">' + app + '<em>인투처치</em></span></div>' +
        '<div class="idm-done">' + D_CHECK + '설치 완료!</div>' +
        '<div class="idm-dock"><i></i><i></i><i></i><i></i></div>' +
      '</div>' +
      '<span class="idm-finger"></span>'
    );
  }

  Install.demoHTML = function (kind) {
    var d = DEMOS[kind];
    return '<div class="idemo" data-demo="' + kind + '">' +
      '<div class="idemo-side">' +
        '<div class="idemo-phone" aria-hidden="true"><div class="idemo-screen">' + demoScreen(kind) + '</div></div>' +
        '<button type="button" class="idemo-play" data-demo-toggle></button>' +
      '</div>' +
      '<ol class="is-steps idemo-steps">' + d.steps.map(function (s, k) {
        return '<li data-step="' + k + '" tabindex="0"><span class="is-n">' + (k + 1) + '</span><div>' + s + '</div></li>';
      }).join('') + '</ol>' +
    '</div>';
  };

  // scope 안의 .idemo 를 재생. 화면에서 빠지면(모달 닫힘·페이지 이동) 저절로 멈춤
  Install.playDemo = function (scope) {
    var box = scope && scope.querySelector('.idemo');
    if (!box) return;
    var scenes = DEMOS[box.dataset.demo].scenes;
    var screen = box.querySelector('.idemo-screen'), finger = box.querySelector('.idm-finger');
    var layers = U.$$('.idl', screen), steps = U.$$('[data-step]', box), btn = box.querySelector('[data-demo-toggle]');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var i = 0, run = 0, playing = false;

    function show(n) {
      var sc = scenes[n], on = sc.on.split(' ');
      layers.forEach(function (l) { l.classList.toggle('on', on.indexOf(l.dataset.l) >= 0); });
      U.$$('.hit', screen).forEach(function (el) { el.classList.remove('hit'); });
      steps.forEach(function (s, k) {
        s.classList.toggle('on', k === sc.step);
        if (k === sc.step) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
      });
      finger.classList.remove('tap');
      if (!sc.tap) finger.classList.remove('show');
    }
    function target(n) { return scenes[n].tap ? screen.querySelector('[data-t="' + scenes[n].tap + '"]') : null; }
    function point(n) {
      var t = target(n);
      if (!t) return false;
      var s = screen.getBoundingClientRect(), r = t.getBoundingClientRect();
      var hidden = !finger.classList.contains('show');
      finger.style.left = (r.left + r.width / 2 - s.left) + 'px';
      finger.style.top = (r.top + r.height / 2 - s.top) + 'px';
      if (hidden) { void finger.offsetWidth; finger.classList.add('show'); } // 처음 나타날 땐 미끄러지지 않고 그 자리에
      return true;
    }
    function press(n) { var t = target(n); if (t) t.classList.add('hit'); finger.classList.add('tap'); }
    function wait(ms, id) {
      return new Promise(function (res) { setTimeout(function () { res(id === run && box.isConnected); }, ms); });
    }
    async function loop(id) {
      for (;;) {
        show(i);
        if (!(await wait(650, id))) return;
        if (point(i)) {
          if (!(await wait(750, id))) return;
          press(i);
          if (!(await wait(700, id))) return;
        } else if (!(await wait(2400, id))) return;
        i = (i + 1) % scenes.length;
      }
    }
    // 멈춘 상태: 지금 장면에서 누를 곳만 표시
    function still() {
      var id = ++run;
      show(i);
      wait(450, id).then(function (ok) { if (ok) point(i); });
    }
    function setPlaying(p) {
      playing = p;
      btn.innerHTML = p ? D_PAUSE + '<span>멈춤</span>' : D_PLAY + '<span>재생</span>';
      btn.setAttribute('aria-label', p ? '움직이는 안내 멈추기' : '움직이는 안내 재생');
      if (p) loop(++run); else still();
    }
    btn.onclick = function () { setPlaying(!playing); };
    // 멈춘 상태에서 휴대폰 그림을 누르면 다음 장면
    screen.onclick = function () {
      if (playing) return setPlaying(false);
      i = (i + 1) % scenes.length; still();
    };
    steps.forEach(function (s, k) {
      function go() {
        for (var n = 0; n < scenes.length; n++) if (scenes[n].step === k) { i = n; break; }
        if (playing) loop(++run); else still();
      }
      s.onclick = go;
      s.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    setPlaying(!reduce); // '동작 줄이기'를 켠 사람에게는 자동 재생 안 함
  };

  function bodyFor() {
    var appName = { kakao: '카카오톡', naver: '네이버 앱', instagram: '인스타그램', facebook: '페이스북', line: '라인', daum: '다음 앱', band: '밴드', everytime: '에브리타임', webview: '앱' }[env.inapp] || '앱';
    // 1) 앱 안 브라우저
    if (env.inapp) {
      var canAuto = env.inapp === 'kakao' || env.inapp === 'line' || env.android;
      return '<p class="is-lead">지금은 <b>' + appName + ' 안의 브라우저</b>라서 앱을 설치할 수 없어요.<br>' + (env.ios ? '<b>Safari</b>로' : '<b>Chrome</b>으로') + ' 열면 바로 설치할 수 있어요.</p>' +
        (canAuto ? '<button class="btn btn-primary btn-block btn-lg" data-escape>' + icon('external') + (env.ios ? 'Safari로 열기' : 'Chrome으로 열기') + '</button>' : '') +
        '<ol class="is-steps">' +
          (env.ios
            ? step(1, '오른쪽 아래(또는 위)의 ' + DOTS_IC + ' 또는 ' + SHARE_IC + ' 버튼을 누르세요') + step(2, '<b>Safari로 열기</b> (또는 기본 브라우저로 열기)를 누르세요')
            : step(1, '오른쪽 위 ' + KEBAB_IC + ' 메뉴를 누르세요') + step(2, '<b>다른 브라우저로 열기</b>를 누르세요')) +
        '</ol>' +
        '<button class="btn btn-ghost btn-block" data-copy>' + icon('external') + '링크 복사해서 직접 열기</button>';
    }
    // 2) 설치 창을 바로 띄울 수 있는 경우 (안드로이드 크롬, PC 크롬/엣지)
    if (Install.deferred) {
      return '<p class="is-lead">버튼 한 번이면 홈 화면에 인투처치 앱이 생겨요.</p>' +
        '<button class="btn btn-primary btn-block btn-lg" data-prompt>' + icon('install') + '앱 설치하기</button>' +
        '<ul class="is-perks"><li>' + icon('check') + '홈 화면 아이콘으로 바로 열기</li><li>' + icon('check') + '주소창 없이 앱처럼 꽉 찬 화면</li><li>' + icon('check') + '인터넷이 약해도 빠르게 열려요</li></ul>';
    }
    // 3) 아이폰
    if (env.ios) {
      // iOS 26 아이폰의 Safari·Chrome: 움직이는 안내
      if (env.iphone && env.iosVer >= 26 && (env.browser === 'safari' || env.browser === 'chrome')) {
        return '<p class="is-lead">' + DEMOS[env.browser].lead + '</p>' + Install.demoHTML(env.browser);
      }
      var newOS = env.iosVer >= 26;
      if (env.browser === 'safari') {
        return '<p class="is-lead">' + (env.iphone ? '아이폰' : '아이패드') + '은 <b>3단계</b>면 설치돼요.</p><ol class="is-steps">' +
          step(1, env.iphone
            ? '화면 아래 가운데 <b>공유</b> 버튼 ' + SHARE_IC + '을 누르세요'
            : '주소창 옆 <b>공유</b> 버튼 ' + SHARE_IC + '을 누르세요 <span class="is-sub">안 보이면 ' + DOTS_IC + ' → 공유</span>') +
          step(2, '목록을 위로 올려 <b>홈 화면에 추가</b> ' + ADD_IC + '를 누르세요') +
          step(3, (newOS ? '<b>웹 앱으로 열기</b>가 켜진 채로 ' : '') + '오른쪽 위 <b>추가</b>를 누르면 끝!') +
          '</ol>';
      }
      if (env.browser === 'chrome') {
        return '<p class="is-lead">아이폰 크롬에서도 설치할 수 있어요.</p><ol class="is-steps">' +
          step(1, '주소창 옆 <b>공유</b> 버튼 ' + SHARE_IC + '을 누르세요') +
          step(2, '목록을 위로 올려 <b>홈 화면에 추가</b> ' + ADD_IC + '를 누르세요') +
          step(3, '오른쪽 위 <b>추가</b>를 누르면 끝!') + '</ol>';
      }
      return '<p class="is-lead">이 브라우저에서는 설치가 어려워요. <b>Safari</b>로 열어 주세요.</p>' +
        '<button class="btn btn-primary btn-block" data-copy>' + icon('external') + '링크 복사 (Safari에 붙여 넣기)</button>';
    }
    // 4) 안드로이드 (설치 창이 아직 안 뜬 경우: 메뉴로 안내)
    if (env.android) {
      if (env.browser === 'samsung') {
        return '<p class="is-lead">삼성 인터넷에서 설치하는 방법이에요.</p><ol class="is-steps">' +
          step(1, '아래쪽 <b>메뉴(≡)</b>를 누르세요') + step(2, '<b>현재 페이지 추가 → 홈 화면</b>을 누르세요') + step(3, '<b>추가</b>를 누르면 끝!') + '</ol>';
      }
      return '<p class="is-lead">크롬에서 설치하는 방법이에요.</p><ol class="is-steps">' +
        step(1, '오른쪽 위 ' + KEBAB_IC + ' 메뉴를 누르세요') +
        step(2, '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르세요') +
        step(3, '<b>설치</b>를 누르면 끝!') + '</ol>';
    }
    // 5) PC
    return '<p class="is-lead">휴대폰 카메라로 아래 QR 코드를 찍으면 바로 열려요.</p><div class="is-qr" data-qr></div>' +
      '<p class="muted small center">' + esc(Install.installURL().replace(/^https?:\/\//, '')) + '</p>';
  }

  Install.open = function (opts) {
    opts = opts || {};
    try { sessionStorage.setItem(SS_SHOWN, '1'); } catch (e) { }
    var pointer = env.iphone && env.browser === 'safari' && !env.inapp && !Install.deferred && env.iosVer < 26;
    return U.modal({
      html:
        '<div class="install-sheet">' +
          '<div class="is-head"><img src="assets/icons/icon-192.png" alt="" class="is-icon"><div><b>INTO CHURCH 앱 설치</b><span>' + esc(opts.sub || '홈 화면에서 바로 열고, 이번 주 질문을 놓치지 마세요') + '</span></div>' +
          '<button class="icon-btn" data-close aria-label="닫기">' + icon('close') + '</button></div>' +
          bodyFor() +
          '<div class="is-foot"><button class="link-btn" data-later>다음에 할게요</button>' + (opts.auto ? '<button class="link-btn" data-never>다시 보지 않기</button>' : '<button class="link-btn" data-share>' + icon('send') + '다른 사람에게 공유</button>') + '</div>' +
        '</div>' +
        (pointer ? '<div class="is-pointer" aria-hidden="true">' + icon('chevron-right', 'rot90') + '<span>여기 공유 버튼</span></div>' : ''),
      onMount: function (root, close) {
        root.classList.add('modal-install');
        var dismiss = function (days) { try { localStorage.setItem(LS_DISMISS, String(Date.now() + days * 864e5)); } catch (e) { } close(); };
        var q;
        if ((q = root.querySelector('[data-prompt]'))) q.onclick = async function () { close(); await Install.prompt(); };
        if ((q = root.querySelector('[data-escape]'))) q.onclick = function () { Install.escapeInApp(); };
        if ((q = root.querySelector('[data-copy]'))) q.onclick = function () { Install.copy(location.href, '링크를 복사했어요. ' + (env.ios ? 'Safari' : 'Chrome') + ' 주소창에 붙여 넣어 주세요.'); };
        if ((q = root.querySelector('[data-later]'))) q.onclick = function () { dismiss(3); };
        if ((q = root.querySelector('[data-never]'))) q.onclick = function () { dismiss(60); };
        if ((q = root.querySelector('[data-share]'))) q.onclick = function () { Install.share(); };
        if ((q = root.querySelector('[data-qr]'))) Install.qrSVG(Install.installURL()).then(function (svg) { q.innerHTML = svg; }).catch(function () { q.textContent = ''; });
        Install.playDemo(root);
      }
    });
  };

  Install.prompt = async function () {
    var d = Install.deferred;
    if (!d) return Install.open();
    Install.deferred = null;
    d.prompt();
    try {
      var choice = await d.userChoice;
      if (choice && choice.outcome === 'dismissed') U.toast('언제든 메뉴의 "앱 설치"에서 다시 설치할 수 있어요.');
    } catch (e) { }
    if (window.App) App.refreshChrome();
  };

  // 첫 방문 자동 안내
  Install.maybeAuto = function (force) {
    if (Install.standalone()) return;
    var path = (window.App && App.currentPath && App.currentPath()) || '/';
    if (!force && /^\/(admin|login|signup|forgot|reset|install)/.test(path)) return;
    if (env.inapp) {
      // 카카오톡은 세션당 한 번 자동으로 기본 브라우저로 넘김
      var tried = false; try { tried = !!sessionStorage.getItem(SS_KAKAO); } catch (e) { }
      if (env.inapp === 'kakao' && !tried) {
        try { sessionStorage.setItem(SS_KAKAO, '1'); } catch (e) { }
        Install.escapeInApp();
      }
      var shown = false; try { shown = !!sessionStorage.getItem(SS_SHOWN); } catch (e) { }
      if (!shown || force) setTimeout(function () { Install.open({ auto: true, sub: '더 편하게 보려면 기본 브라우저에서 열어 주세요' }); }, 900);
      return;
    }
    if (!env.mobile) return;
    if (!force) {
      var until = 0, was = false;
      try { until = +localStorage.getItem(LS_DISMISS) || 0; was = !!sessionStorage.getItem(SS_SHOWN); } catch (e) { }
      if (was || Date.now() < until) return;
    }
    setTimeout(function () {
      if (Install.standalone() || document.querySelector('.modal-wrap')) return;
      Install.open({ auto: true, sub: force ? '가입을 환영해요! 앱으로 설치하면 더 편해요' : undefined });
    }, force ? 600 : 2500);
  };

  Install.init = function () {
    var h = document.documentElement;
    h.classList.toggle('standalone', Install.standalone());
    h.classList.toggle('ios', env.ios);
    h.classList.toggle('ios26', env.ios && env.iosVer >= 26);
    h.classList.toggle('android', env.android);
    // 화면이 시계 줄 밑까지 올라가는 앱인지 (예전 설정으로 설치한 아이폰 앱) → css/app.css 의 #status-strip
    function clock() {
      var d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:var(--clock);visibility:hidden';
      document.body.appendChild(d); h.classList.toggle('under-clock', d.offsetHeight > 0); d.remove();
    }
    if (env.ios) { clock(); window.addEventListener('resize', clock); window.addEventListener('load', clock); }
    if (env.inapp) h.classList.add('inapp');
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); Install.deferred = e;
      if (window.App && App.shell === 'public') App.refreshChrome();
    });
    window.addEventListener('appinstalled', function () {
      Install.deferred = null; U.toast('앱이 설치됐어요! 홈 화면에서 인투처치를 열어 보세요.');
      if (window.App) App.refreshChrome();
    });
    try {
      window.matchMedia('(display-mode: standalone)').addEventListener('change', function (ev) { h.classList.toggle('standalone', ev.matches); });
    } catch (e) { }
  };

  /* ---------- 설치 안내 페이지 (#/install) — 단톡방/주보에 이 주소를 공유 ---------- */
  App.route('/install', async function (ctx) {
    var installed = Install.standalone();
    var tab = ctx.query.os || (env.ios ? 'ios' : env.android ? 'android' : 'pc');
    var iosBrowser = env.browser === 'chrome' ? 'chrome' : 'safari';
    function steps(t) {
      // 아이폰 탭: iOS 26 화면을 움직이는 그림으로 (예전 iOS 휴대폰으로 보고 있으면 글로만 안내)
      if (t === 'ios' && !(env.ios && env.iosVer < 26)) return '<div class="seg-tabs mini">' + [['safari', 'Safari'], ['chrome', 'Chrome']].map(function (x) {
          return '<a href="#/install?os=ios" class="' + (iosBrowser === x[0] ? 'on' : '') + '" data-ios-browser="' + x[0] + '">' + x[1] + '</a>';
        }).join('') + '</div>' +
        Install.demoHTML(iosBrowser) +
        '<p class="muted small is-note">카카오톡에서 열었다면 먼저 ' + DOTS_IC + ' → <b>Safari로 열기</b>(또는 기본 브라우저로 열기)를 눌러 주세요.</p>';
      if (t === 'ios') return '<ol class="is-steps big">' +
        step(1, '<b>Safari</b>로 이 페이지를 엽니다. (카카오톡에서 열었다면 ' + DOTS_IC + ' → <b>Safari로 열기</b>)') +
        step(2, '화면 아래 <b>공유</b> ' + SHARE_IC + ' 를 누릅니다.') +
        step(3, '<b>홈 화면에 추가</b> ' + ADD_IC + ' → 오른쪽 위 <b>추가</b>') + '</ol>';
      if (t === 'android') return '<ol class="is-steps big">' +
        step(1, '<b>Chrome</b>으로 이 페이지를 엽니다. (카카오톡에서 열었다면 ' + KEBAB_IC + ' → <b>다른 브라우저로 열기</b>)') +
        step(2, '화면 아래에 뜨는 <b>앱 설치</b>를 누르거나, ' + KEBAB_IC + ' 메뉴 → <b>앱 설치</b>를 누릅니다.') +
        step(3, '<b>설치</b>를 누르면 홈 화면에 아이콘이 생겨요.') + '</ol>';
      return '<div class="install-pc"><div class="is-qr big" data-qr></div><div><p><b>휴대폰 카메라로 QR 코드를 찍으세요.</b></p><p class="muted">열린 화면에서 안내에 따라 홈 화면에 추가하면 끝이에요.</p>' +
        (Install.deferred ? '<button class="btn btn-ghost" data-prompt>' + icon('install') + '이 PC에도 설치</button>' : '') + '</div></div>';
    }
    function draw() {
      ctx.el.innerHTML = App.pageHead('인투처치 앱 설치', installed ? '이미 앱으로 보고 계세요 🙌' : '홈 화면에 추가하면 앱처럼 바로 열 수 있어요') +
        '<section class="container narrow">' +
          (installed ? '' : (Install.canShow() ? '<button class="btn btn-primary btn-block btn-lg" data-open>' + icon('install') + '지금 설치하기</button>' : '')) +
          '<div class="seg-tabs plain">' + [['ios', '아이폰'], ['android', '안드로이드'], ['pc', 'PC']].map(function (x) {
            return '<a href="#/install?os=' + x[0] + '" class="' + (tab === x[0] ? 'on' : '') + '" data-tab="' + x[0] + '">' + x[1] + '</a>';
          }).join('') + '</div>' +
          '<div class="card install-guide">' + steps(tab) + '</div>' +
          '<button class="btn btn-ghost btn-block" data-share>' + icon('send') + '다른 사람에게 앱 링크 보내기</button>' +
        '</section>';
      U.$$('[data-tab]', ctx.el).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); tab = a.dataset.tab; draw(); }; });
      U.$$('[data-ios-browser]', ctx.el).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); iosBrowser = a.dataset.iosBrowser; draw(); }; });
      Install.playDemo(ctx.el);
      var q;
      if ((q = ctx.el.querySelector('[data-open]'))) q.onclick = function () { Install.deferred ? Install.prompt() : Install.open(); };
      if ((q = ctx.el.querySelector('[data-prompt]'))) q.onclick = function () { Install.prompt(); };
      if ((q = ctx.el.querySelector('[data-share]'))) q.onclick = Install.share;
      if ((q = ctx.el.querySelector('[data-qr]'))) Install.qrSVG(Install.installURL()).then(function (svg) { q.innerHTML = svg; });
    }
    draw();
  }, { title: '앱 설치' });
})();
