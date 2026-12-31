/* =====================================================================
 * 앱 코어: 데이터 모드 선택, 로그인 상태, 라우터, 레이아웃(공개/관리자)
 * ===================================================================== */
(function () {
  var $ = U.$, esc = U.esc, icon = U.icon;

  var App = window.App = {
    api: null,
    content: null,
    session: null,          // { user, profile } | null
    routes: [],
    shell: null,            // 'public' | 'admin'
    renderId: 0
  };

  /* ---------- 권한 헬퍼 ---------- */
  App.profile = function () { return App.session && App.session.profile; };
  App.isLoggedIn = function () { return !!App.session; };
  App.isMember = function () { var p = App.profile(); return !!(p && p.status === 'active'); };
  App.isAdmin = function () { var p = App.profile(); return !!(p && p.role === 'admin' && p.status === 'active'); };
  App.canEditScores = function () { return App.inTeam('worship'); };   // 콘티·악보 만들기·수정: 찬양팀 + 관리자 (DB 정책 015 와 같게)

  /* ---------- 라우팅 ---------- */
  // App.route('/news/:id', handler, { admin: true, auth: true, title: '...' })
  //  team: 'worship' 을 admin 과 함께 쓰면 그 팀도 들어올 수 있음
  App.route = function (pattern, handler, opts) {
    var keys = [];
    var re = new RegExp('^' + pattern.replace(/\/:(\w+)/g, function (_, k) { keys.push(k); return '/([^/]+)'; }) + '/?$');
    App.routes.push({ pattern: pattern, re: re, keys: keys, handler: handler, opts: opts || {} });
  };

  App.go = function (path, replace) {
    var h = '#' + path;
    if (replace) { history.replaceState(null, '', h); App.render(); }
    else if (location.hash === h) App.render();
    else location.hash = h;
  };

  App.currentPath = function () {
    var h = location.hash || '';
    if (h.indexOf('#/') !== 0) return '/';
    return decodeURIComponent(h.slice(1).split('?')[0]) || '/';
  };
  App.query = function () {
    var h = location.hash, i = h.indexOf('?'), q = {};
    if (i < 0) return q;
    h.slice(i + 1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ''); });
    return q;
  };

  // 화면을 떠날 때 정리할 일 (예: 악보 뷰어의 화면 켜 두기 해제)
  App._leave = [];
  App.onLeave = function (fn) { App._leave.push(fn); };

  App.render = async function () {
    var myId = ++App.renderId;
    var leaving = App._leave; App._leave = [];
    leaving.forEach(function (fn) { try { fn(); } catch (e) { } });
    document.body.classList.remove('viewer-mode');
    var path = App.currentPath();
    var match = null, params = {};
    for (var i = 0; i < App.routes.length; i++) {
      var r = App.routes[i], m = path.match(r.re);
      if (m) { match = r; r.keys.forEach(function (k, j) { params[k] = decodeURIComponent(m[j + 1]); }); break; }
    }
    if (!match) { App.go('/', true); return; }

    var o = match.opts;
    if ((o.auth || o.admin) && !App.isLoggedIn()) { App.go('/login?next=' + encodeURIComponent(path), true); return; }
    if (o.admin && !App.isAdmin() && !(o.team && App.inTeam(o.team))) { U.toast('관리자만 접근할 수 있어요.', 'error'); App.go('/', true); return; }

    App.mountShell(o.admin ? 'admin' : 'public');
    var el = App.shell === 'admin' ? $('#admin-view') : $('#view');
    App.setActiveNav(path); Live.paint();
    if (App.shell === 'admin') $('#admin-title').textContent = o.title || '관리자';
    document.title = (o.title ? o.title + ' · ' : '') + 'INTO CHURCH';
    el.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
    if (!o.keepScroll) window.scrollTo(0, 0);
    try {
      var ctx = { params: params, query: App.query(), el: el, path: path, alive: function () { return myId === App.renderId; } };
      await match.handler(ctx);
    } catch (e) {
      console.error(e);
      if (myId === App.renderId) el.innerHTML = '<div class="container empty"><p>문제가 발생했어요.</p><p class="muted small">' + esc(U.errMsg(e)) + '</p><a class="btn btn-ghost" href="#/">홈으로</a></div>';
    }
    document.body.classList.remove('drawer-open');
  };

  /* ---------- 레이아웃 ---------- */
  var PUBLIC_NAV = [
    ['/', '홈'], ['/about', '우리는 인투처치입니다'], ['/worship', '주일 예배 안내'],
    ['/community', '예배와 공동체'], ['/foundation', 'FOUNDATION']
  ];
  var APP_NAV = [['/news', '교회 소식'], ['/calendar', '달력'], ['/q', '이번 주 나눔'], ['/q/board', '질문 게시판'], ['/mix', '나눔 조 나누기'], ['/tree', '기도나무'], ['/tree/bible', '성경책장'], ['/tree/routine', '매일 루틴'], ['/videos', '영상'], ['/gallery', '갤러리'], ['/contact', '예배 문의']];

  // 소식·달력·영상·갤러리는 '둘러보기' 하나로 모음 (PC 위 메뉴와 하단 탭)
  var TOP_NAV = [['/q', '이번 주 나눔'], ['/tree', '기도나무'], ['/news', '둘러보기']];
  // 방문자(로그인 전 · 승인 대기 중)에게는 볼 수 있는 것만. 나눔지 읽기와 조 나누기 참가는 방문자도 됨
  var VISITOR_NAV = [['/contact', '예배 문의'], ['/news', '교회 소식'], ['/videos', '영상'], ['/gallery', '갤러리'], ['/q', '이번 주 말씀'], ['/mix', '나눔 조 나누기']];
  var VISITOR_TOP = [['/news', '둘러보기'], ['/contact', '예배 문의']];
  App.browseTabs = function (on) {
    return '<div class="seg-tabs container">' + [['/news', '교회 소식'], ['/calendar', '달력'], ['/videos', '영상'], ['/gallery', '갤러리']].filter(function (n) { return n[0] !== '/calendar' || on === n[0] || App.isMember(); }).map(function (n) { return '<a href="#' + n[0] + '" class="' + (on === n[0] ? 'on' : '') + '">' + n[1] + '</a>'; }).join('') + '</div>';
  };

  App.brandHTML = function () {
    return '<a href="#/" class="brand" aria-label="INTO CHURCH 홈">' +
      '<img class="brand-logo logo-dark" src="assets/logo-dark.png" alt="">' +
      '<img class="brand-logo logo-light" src="assets/logo-light.png" alt=""></a>';
  };

  App.mountShell = function (type) {
    if (App.shell === type) { App.refreshChrome(); return; }
    App.shell = type;
    var root = $('#app');
    document.body.classList.toggle('is-admin', type === 'admin');
    if (type === 'public') {
      root.innerHTML =
        App.demoBanner() +
        '<header class="topbar" id="topbar">' +
          '<div class="topbar-in">' + App.brandHTML() +
            '<nav class="topnav" id="topnav" aria-label="주 메뉴"></nav>' +
            '<div class="top-actions" id="top-actions"></div>' +
          '</div>' +
        '</header>' +
        '<main id="view" class="view"></main>' +
        '<footer id="footer" class="footer"></footer>' +
        '<nav class="tabbar" id="tabbar" aria-label="하단 메뉴"></nav>' +
        '<div class="drawer" id="drawer" aria-hidden="true"></div>' +
        '<div class="drawer-dim" id="drawer-dim"></div>';
      $('#drawer-dim').onclick = function () { document.body.classList.remove('drawer-open'); };
    } else {
      root.innerHTML =
        App.demoBanner() +
        '<div class="admin">' +
          '<aside class="admin-side" id="admin-side">' +
            '<a href="#/admin' + (App.isAdmin() ? '' : '/scores') + '" class="admin-brand"><img src="assets/logo-light.png" alt=""><span>' + (App.isAdmin() ? '관리자' : '찬양팀') + '</span></a>' +
            '<nav class="admin-nav">' + App.adminNavHTML() + '</nav>' +
            '<div class="admin-side-foot">' +
              '<a href="#/" class="admin-link">' + icon('home') + '<span>사이트로 돌아가기</span></a>' +
              '<button class="admin-link" data-logout>' + icon('logout') + '<span>로그아웃</span></button>' +
            '</div>' +
          '</aside>' +
          '<div class="admin-main">' +
            '<header class="admin-top">' +
              '<button class="icon-btn admin-menu-btn" id="admin-menu-btn" aria-label="메뉴">' + icon('menu') + '</button>' +
              '<h1 id="admin-title">관리자</h1>' +
              '<div class="admin-top-right"><span class="admin-who" id="admin-who"></span><a class="btn btn-ghost btn-sm" href="#/">사이트 보기</a></div>' +
            '</header>' +
            '<div id="admin-view" class="admin-view"></div>' +
          '</div>' +
          '<div class="admin-dim" id="admin-dim"></div>' +
        '</div>';
      $('#admin-menu-btn').onclick = function () { document.body.classList.toggle('admin-nav-open'); };
      $('#admin-dim').onclick = function () { document.body.classList.remove('admin-nav-open'); };
      $('#admin-side').addEventListener('click', function (e) {
        if (e.target.closest('a')) document.body.classList.remove('admin-nav-open');
      });
    }
    App.bindLogout(root);
    App.refreshChrome();
  };

  App.adminNavHTML = function () {
    var items = [
      ['/admin', 'chart', '대시보드'],
      ['/admin/questions', 'book', '나눔지'],
      ['/admin/scores', 'music', '찬양팀 콘티·악보'],
      ['/admin/qna', 'mail', '질문 게시판'],
      ['/admin/notices', 'news', '교회 소식'],
      ['/admin/popups', 'bell', '팝업 · 알림'],
      ['/admin/gallery', 'image', '갤러리'],
      ['/admin/inquiries', 'phone', '예배 문의'],
      ['/admin/members', 'users', '회원 관리'],
      ['/admin/content', 'edit', '사이트 콘텐츠'],
      ['/admin/settings', 'settings', '설정']
    ];
    if (!App.isAdmin()) items = items.filter(function (n) { return n[0] === '/admin/scores'; });   // 찬양팀은 콘티·악보만
    return items.map(function (n) {
      return '<a href="#' + n[0] + '" data-nav="' + n[0] + '" class="admin-link">' + icon(n[1]) + '<span>' + n[2] + '</span><em class="badge" data-badge="' + n[0] + '"></em></a>';
    }).join('');
  };

  App.tab = function (path, ic, label, show) {
    return '<a href="#' + path + '" data-nav="' + path + '" class="tab" aria-label="' + label + '">' + icon(ic) + (show ? '<span>' + label + '</span>' : '') + '</a>';
  };
  // 위 메뉴(PC)와 하단 탭: 성도용과 방문자용. 로그인·승인·로그아웃으로 바뀔 때만 다시 그림
  function paintNav() {
    var bar = $('#tabbar'), kind = App.isMember() ? 'member' : App.isLoggedIn() ? 'pending' : 'guest';
    if (!bar || bar.dataset.kind === kind) return;
    var member = kind === 'member', link = function (n) { return '<a href="#' + n[0] + '" data-nav="' + n[0] + '">' + n[1] + '</a>'; };
    bar.dataset.kind = kind; bar.classList.toggle('visitor', !member);
    bar.innerHTML = member
      ? App.tab('/', 'home', '홈') + App.tab('/q', 'trio', '나눔') +
        '<a href="#/tree" data-nav="/tree" class="tab tab-tree" aria-label="나무"><i>' + icon('tree') + '</i></a>' +
        App.tab('/news', 'browse', '둘러보기') + App.tab('/me', 'user', 'MY')
      : App.tab('/', 'home', '홈', true) + App.tab('/worship', 'calendar', '예배 안내', true) + App.tab('/contact', 'mail', '문의하기', true) + App.tab('/news', 'browse', '둘러보기', true) +
        (kind === 'pending' ? App.tab('/me', 'user', 'MY', true) : App.tab('/login', 'user', '로그인', true));
    $('#topnav').innerHTML = PUBLIC_NAV.map(link).join('') + '<span class="topnav-sep"></span>' + (member ? TOP_NAV : VISITOR_TOP).map(link).join('');
    Live.paint();
  }

  App.demoBanner = function () {
    if (App.api.mode !== 'demo') return '';
    return '<div class="demo-banner">데모 모드 · 데이터가 이 기기에만 저장돼요 <button data-demo-help>로그인 안내</button></div>';
  };

  App.setActiveNav = function (path) {
    U.$$('[data-nav]').forEach(function (a) {
      var n = a.getAttribute('data-nav');
      var on = n === '/' || n === '/admin' ? path === n : (path === n || path.indexOf(n + '/') === 0);
      if (n === '/admin/scores' && path.indexOf('/admin/setlists') === 0) on = true;
      if (n === '/q' && path.indexOf('/q/board') === 0 && a.closest('.topnav')) on = false;
      if (n === '/q' && path.indexOf('/mix') === 0 && a.closest('.tabbar')) on = true;
      if (n === '/news' && /^\/(calendar|videos|gallery)/.test(path) && a.closest('.tabbar, .topnav')) on = true;
      if (n === '/tree' && path !== n && a.closest('.drawer')) on = false;
      if (n === '/me' && (path === '/login' || path === '/signup')) on = true;
      if (n === '/login' && path === '/signup') on = true;
      a.classList.toggle('active', on);
    });
  };

  App.refreshChrome = function () {
    var p = App.profile();
    if (App.shell === 'public') {
      var acts = $('#top-actions');
      if (acts) {
        acts.innerHTML =
          (App.canInstall() ? '<button class="install-pill" data-install-top>' + icon('install') + '<span>앱 설치</span></button>' : '') +
          (App.isAdmin() ? '<a href="#/admin" class="btn btn-sm btn-outline-top hide-sm">' + icon('settings') + '<span>관리</span></a>' : '') +
          (p ? '<a href="#/me" class="top-user hide-sm">' + icon('user') + '<span>' + esc(p.name || 'MY') + '</span></a>'
             : '<a href="#/login" class="top-user hide-sm">' + icon('user') + '<span>로그인</span></a>') +
          '<button class="icon-btn menu-btn" id="menu-btn" aria-label="전체 메뉴">' + icon('menu') + '</button>';
        $('#menu-btn').onclick = App.openDrawer;
        var ip = acts.querySelector('[data-install-top]'); if (ip) ip.onclick = App.install;
      }
      paintNav();
      App.renderFooter();
      App.renderDrawer();
    } else {
      var who = $('#admin-who'); if (who && p) who.textContent = p.name + ' 님';
      App.refreshBadges();
    }
    var help = document.querySelector('[data-demo-help]');
    if (help) help.onclick = App.demoHelp;
  };

  App.refreshBadges = async function (force) {
    if (!App.isAdmin()) return;
    var now = Date.now();
    if (!force && App._badgeAt && now - App._badgeAt < 15000) return;
    App._badgeAt = now;
    try {
      var s = await App.api.stats();
      var set = function (k, v) { var b = document.querySelector('[data-badge="' + k + '"]'); if (b) { b.textContent = v || ''; b.style.display = v ? '' : 'none'; } };
      set('/admin/inquiries', s.inquiriesNew); set('/admin/qna', s.qnaWaiting); set('/admin/members', s.pending);
      U.$$('.badge').forEach(function (b) { if (!b.textContent) b.style.display = 'none'; });
    } catch (e) { }
  };

  App.renderDrawer = function () {
    var d = $('#drawer'); if (!d) return;
    var p = App.profile(), member = App.isMember();
    d.innerHTML =
      '<div class="drawer-head">' + App.brandHTML() + '<button class="icon-btn" data-close-drawer aria-label="닫기">' + icon('close') + '</button></div>' +
      '<div class="drawer-user">' + (p
        ? '<div><strong>' + esc(p.name) + '</strong> 님' + (p.status === 'pending' ? ' <span class="chip chip-warn">승인 대기</span>' : '') + '<div class="muted small">' + esc(p.email || '') + '</div></div><a href="#/me" class="btn btn-sm btn-ghost">MY</a>'
        : '<div class="muted">로그인하고 나눔에 참여해 보세요</div><a href="#/login" class="btn btn-sm btn-primary">로그인</a>') + '</div>' +
      '<div class="drawer-group"><div class="drawer-label">INTO CHURCH</div>' +
        PUBLIC_NAV.concat(member ? [['/welcome', '처음 오신 분께']] : []).map(function (n) { return '<a href="#' + n[0] + '" data-nav="' + n[0] + '">' + n[1] + '</a>'; }).join('') + '</div>' +
      '<div class="drawer-group"><div class="drawer-label">함께하기</div>' +
        (member ? APP_NAV : VISITOR_NAV).map(function (n) { return '<a href="#' + n[0] + '" data-nav="' + n[0] + '">' + n[1] + '</a>'; }).join('') + '</div>' +
      (member ? '<div class="drawer-group"><div class="drawer-label">찬양팀</div><a href="#/scores" data-nav="/scores">' + icon('music') + ' 콘티·악보 보기</a>' +
        (App.canEditScores() ? '<a href="#/admin/scores">' + icon('edit') + ' 콘티·악보 수정</a>' : '') + '</div>' : '') +
      (App.isAdmin() ? '<div class="drawer-group"><a href="#/admin" class="drawer-admin">' + icon('settings') + ' 관리자 페이지</a></div>' : '') +
      '<div class="drawer-group">' +
        (App.canInstall() ? '<button class="drawer-install" data-install>' + icon('install') + ' 앱 설치 (홈 화면에 추가)</button>' : '') +
        '<button data-share-app>' + icon('send') + ' 앱 링크 공유하기</button>' +
        '<button data-push-open>' + icon('bell') + ' 알림 설정</button>' +
        '<a href="#/install">' + icon('phone') + ' 앱 설치 안내</a>' +
      '</div>';
    d.querySelector('[data-close-drawer]').onclick = function () { document.body.classList.remove('drawer-open'); };
    var ib = d.querySelector('[data-install]'); if (ib) ib.onclick = function () { document.body.classList.remove('drawer-open'); App.install(); };
    var sb = d.querySelector('[data-share-app]'); if (sb) sb.onclick = function () { window.Install && Install.share(); };
    d.querySelector('[data-push-open]').onclick = function () { document.body.classList.remove('drawer-open'); Push.open(); };
    App.setActiveNav(App.currentPath());
  };
  App.openDrawer = function () { document.body.classList.add('drawer-open'); };

  App.renderFooter = function () {
    var f = $('#footer'); if (!f) return;
    var c = App.content.church || {};
    f.innerHTML =
      '<div class="container footer-in">' +
        '<div class="footer-logo">' + U.markSVG() + '<div><strong>INTO</strong><span>CHURCH</span></div></div>' +
        '<div class="footer-info">' +
          '<p><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a><span class="dot">·</span>' + esc(c.website) + '<span class="dot">·</span>담임목사 : ' + esc(c.pastor) + '</p>' +
          '<p>' + esc(c.office) + '</p>' +
          '<p>' + esc(c.name) + ' ' + esc(c.nameEn) + '<span class="dot">·</span>' + esc(c.affiliation) + '<span class="dot">·</span>고유번호 ' + esc(c.regNo) + '</p>' +
        '</div>' +
      '</div>';
    f.querySelector('.footer-logo').onpointerup = secretTap;
  };
  // 숨은 게임: 맨 아래 INTO CHURCH 그림을 연속으로(1초 안에 다음 것) 6번 누르면 게임 고르는 창이 열림
  //  - 휴대폰은 빠르게 두드리면 click 을 하나로 합쳐 버리므로, 손가락을 뗀 횟수(pointerup)를 셈
  var taps = 0, tapAt = 0;
  function secretTap(e) {
    if (e.button) return;
    taps = Date.now() - tapAt < 1000 ? taps + 1 : 1; tapAt = Date.now();
    if (taps >= 6) { taps = 0; setTimeout(pickGame, 80); } // 마지막 누름이 새 화면의 버튼에 닿지 않게 잠깐 뒤에
  }
  // 게임을 더 넣을 때는 여기에 한 줄 추가 (url 이 http 로 시작하면 새 창으로 열림)
  var GAMES = [
    { url: '#/game', icon: 'play', name: '공룡 점프', desc: '선인장과 새를 피해 달리며 동전을 모아요' },
    { url: 'https://testwelltest01.github.io/simya-post-office/', icon: 'mail', name: '심야 우체국', desc: '봉투를 뜯어 고양이 우표 엽서를 모아요' }
  ];
  function pickGame() {
    U.modal({
      title: '게임 고르기', leave: true,
      html: '<div class="game-pick">' + GAMES.map(function (g) {
        var out = /^http/.test(g.url);
        return '<a href="' + esc(g.url) + '"' + (out ? ' target="_blank" rel="noopener"' : '') + ' data-close>' + icon(g.icon) +
          '<span><strong>' + esc(g.name) + '</strong><small>' + esc(g.desc) + '</small></span>' + icon(out ? 'external' : 'chevron-right') + '</a>';
      }).join('') + '</div>',
      onMount: function (root) { // 6번보다 더 두드려도 게임이 눌리거나 창이 닫히지 않게 잠깐 막음
        var wrap = root.parentNode; wrap.style.pointerEvents = 'none';
        setTimeout(function () { wrap.style.pointerEvents = ''; }, 500);
      }
    });
  }

  App.bindLogout = function (root) {
    root.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-logout]'); if (!b) return;
      e.preventDefault();
      await App.api.auth.signOut();
      if (window.Scores) Scores.clearCache();
      App.session = null; U.toast('로그아웃했어요.');
      App.go('/');
    });
  };

  App.demoHelp = function () {
    U.modal({
      title: '데모 모드 안내',
      html: '<p>지금은 서버(Supabase) 연결 없이 <b>이 브라우저에만</b> 데이터가 저장되는 미리보기 모드예요.</p>' +
        '<div class="demo-accounts"><div><b>관리자</b><code>admin@into.demo</code><code>into1234</code></div><div><b>성도</b><code>member@into.demo</code><code>into1234</code></div></div>' +
        '<p class="muted small">README의 안내대로 config.js에 Supabase 주소/키를 넣으면 실제 회원가입·DB 저장으로 동작합니다.</p>' +
        '<div class="modal-actions"><button class="btn btn-ghost" data-reset>데모 데이터 초기화</button><a class="btn btn-primary" href="#/login" data-close>로그인하러 가기</a></div>',
      onMount: function (root, close) {
        root.querySelector('[data-reset]').onclick = async function () {
          if (!(await U.confirm('데모 데이터를 처음 상태로 되돌릴까요?'))) return;
          App.api.resetDemo(); location.hash = '#/'; location.reload();
        };
      }
    });
  };

  /* ---------- 설치(PWA) — 실제 로직은 js/install.js ---------- */
  App.isStandalone = function () { return window.Install ? Install.standalone() : false; };
  App.canInstall = function () { return window.Install ? Install.canShow() : false; };
  App.install = function () { if (!window.Install) return; return Install.deferred ? Install.prompt() : Install.open(); };

  /* ---------- 공용 렌더 헬퍼 ---------- */
  App.pageHead = function (title, sub, extra) {
    return '<section class="page-head container"><h1>' + esc(title) + '</h1>' + (sub ? '<p class="page-sub">' + sub + '</p>' : '') + (extra || '') + '</section>';
  };
  App.needLogin = function (msg) {
    var next = encodeURIComponent(App.currentPath());
    return '<div class="card login-card">' + icon('lock') + '<p>' + esc(msg || '로그인한 성도만 볼 수 있어요.') + '</p>' +
      '<div class="row-gap"><a class="btn btn-primary" href="#/login?next=' + next + '">로그인</a><a class="btn btn-ghost" href="#/signup?next=' + next + '">회원가입</a></div></div>';
  };
  App.pendingNotice = function () {
    return '<div class="card notice-card">' + icon('clock') + '<div><b>가입 승인 대기 중</b><p class="muted small">관리자가 승인하면 나눔·기도·달력 같은 성도 기능이 열려요.</p></div></div>';
  };

  // 파일 고르기 공통: opts.btn 은 올리는 동안 로딩으로 바뀌는 버튼
  //  - 로딩은 파일을 실제로 고른 뒤에만 켬. 선택창에서 취소하면 알려 주지 않는 브라우저가 있어, 먼저 켜 두면 끝나지 않음

  //  - 고르는 칸은 화면에 붙여 둠(보이지 않게). 붙이지 않으면 아이폰에서 사진을 골라도 알려 주지 않을 때가 있음
  function picker(accept, multiple, done) {
    var old = document.getElementById('file-picker'), inp = document.createElement('input'); if (old) old.remove();
    inp.type = 'file'; inp.id = 'file-picker'; inp.accept = accept; inp.multiple = !!multiple; inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true');
    inp.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    inp.onchange = function () { var files = Array.prototype.slice.call(inp.files || []); inp.remove(); done(files); };
    document.body.appendChild(inp); inp.click();
  }

  // 이미지 선택 → 리사이즈 → 업로드 → URL. opts.onPick(파일들): 사진을 고른 순간 (아직 올라가기 전)
  App.pickAndUpload = function (opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      picker('image/*', opts.multiple, async function (files) {
        if (!files.length) return resolve(null);
        if (opts.onPick) opts.onPick(files);
        U.busy(opts.btn, true);
        var out = [];
        for (var i = 0; i < files.length; i++) {
          try {
            if (opts.onProgress) opts.onProgress(i + 1, files.length);
            var blob = await U.resizeImage(files[i], opts.max || 1600, 0.82);
            var url = await App.api.storage.upload(blob, opts.folder);
            var thumb = null;
            if (opts.thumb) {
              var tb = await U.resizeImage(files[i], 520, 0.74);
              thumb = await App.api.storage.upload(tb, opts.folder);
            }
            out.push({ url: url, thumb_url: thumb, name: files[i].name, taken_on: await U.photoDate(files[i]) });
          } catch (e) { U.toast(U.errMsg(e), 'error'); }
        }
        U.busy(opts.btn, false);
        resolve(opts.multiple ? out : out[0] || null);
      });
    });
  };

  /* ---------- 시작 ---------- */
  function loadScript(src) {
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src; s.onload = function () { resolve(true); }; s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
  }

  // 앱 화면 확대 고정: 두 손가락 확대·두 번 탭 확대·입력칸 자동 확대 방지
  // 같은 자리를 빠르게 여러 번 눌러 쓰는 단추 (달 넘기기, 숫자 +/-, 확대, 순서 바꾸기, 사진 넘기기, 게임 상점)
  var REPEAT = '[data-go="1"], [data-go="-1"], [data-step], [data-prev], [data-next], [data-zoom], [data-vz], [data-vn], [data-mv], [data-qmv], [data-buy], .lb-prev, .lb-next';
  App.lockZoom = function () {
    var mobile = (window.Install && Install.env.mobile) || ('ontouchstart' in window);
    if (!mobile) return; // PC 브라우저의 Ctrl+휠 확대는 그대로 둠 (접근성)
    document.documentElement.classList.add('no-zoom');
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
      document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
    });
    document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    // 같은 자리를 두 번 누른 것만 버림(확대, 저장 두 번 되는 것 방지). 다른 자리를 이어 누른 것과 REPEAT 는 그대로 받음
    var last = 0, x = 0, y = 0;
    document.addEventListener('touchend', function (e) {
      var now = Date.now(), p = e.changedTouches[0], t = e.target, far = t.closest('button, a, label') ? 24 : 50;
      var same = now - last < 300 && Math.abs(p.clientX - x) < far && Math.abs(p.clientY - y) < far;
      if (same && !t.closest('input, textarea, select, [contenteditable], ' + REPEAT)) e.preventDefault();
      last = now; x = p.clientX; y = p.clientY;
    }, { passive: false });
  };

  // 내보낸 계정: 로그아웃하고 짧게만 안내 (사유는 보여 주지 않음)
  function blockedNotice() {
    if (window.Scores) Scores.clearCache();
    var mail = (App.content.church || {}).email;
    U.modal({ title: '안내', html: '<p class="confirm-msg">이용이 제한된 계정이에요. 교회로 문의해 주세요.</p>' + (mail ? '<p class="muted small"><a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a></p>' : '') +
      '<div class="modal-actions"><button class="btn btn-primary" data-close>확인</button></div>' });
  }
  function kicked() { App.session = null; App.api.auth.signOut().catch(function () { }); App.shell = null; App.go('/', true); blockedNotice(); }
  // 앱을 켜 둔 채로 내보내졌거나 승인됐는지 1분에 한 번까지만 확인 (화면을 옮기거나 앱으로 돌아왔을 때). 자료는 DB 가 바로 막음
  //  unsure: 앱을 켤 때 인터넷이 끊겨 로그인 상태를 못 읽음 → 다시 이어지면 바로 확인해서 성도 화면으로 돌아감
  var checkedAt = 0, unsure = false;
  App.recheck = async function () {
    if (!(App.session || unsure) || Date.now() - checkedAt < (unsure ? 3000 : 60000)) return;
    checkedAt = Date.now();
    var snap; try { snap = await App.api.auth.current(); } catch (e) { return; }
    if (!(App.session || unsure)) return;
    unsure = false;
    if (!snap && App.api.auth.isBlocked()) return kicked();
    var was = App.profile() || {}, now = snap && snap.profile || {};
    App.session = snap;
    if (was.status === now.status && was.role === now.role) return;
    App.refreshChrome();
    if (was.status === 'pending' && now.status === 'active') U.toast('가입이 승인됐어요. 환영합니다!');
    if (!writing()) App.render();   // 보고 있던 화면도 성도용과 방문자용이 다름 (홈·나무·달력·나눔 등)
  };
  // 새로 그리면 지워질 것이 있는지: 쓰던 글, 하고 있는 게임
  function writing() {
    var path = App.currentPath();
    return path === '/game' || !/^\/(login|signup)$/.test(path) && U.$$('.view input, .view textarea').some(function (x) { return /^(checkbox|radio)$/.test(x.type) ? x.checked !== x.defaultChecked : x.type !== 'hidden' && x.value !== x.defaultValue; });
  }

  App.start = async function () {
    var cfg = window.INTO_CONFIG || {};
    App.lockZoom();
    var wantSB = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
    if (wantSB && !window.supabase) await loadScript(cfg.SUPABASE_SDK || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
    var useSB = wantSB && window.supabase;
    if (wantSB && !window.supabase) {
      $('#app').innerHTML = '<div class="container empty" style="padding-top:30vh"><p>서버에 연결할 수 없어요.</p><p class="muted small">인터넷 연결을 확인한 뒤 다시 열어 주세요.</p><button class="btn btn-primary" onclick="location.reload()">다시 시도</button></div>';
      return;
    }
    if (window.Install) Install.init();
    App.api = useSB ? window.createSupabaseApi(window.INTO_DEFAULTS, { url: cfg.SUPABASE_URL, anonKey: cfg.SUPABASE_ANON_KEY })
                    : window.createDemoApi(window.INTO_DEFAULTS);

    // Supabase 인증 메일 링크(#access_token=...)는 SDK가 처리하도록 잠시 대기
    var authHash = /access_token=|error_description=|type=recovery/.test(location.hash);
    var recovery = /type=recovery/.test(location.hash);

    try { App.content = await App.api.content.getAll(); }
    catch (e) { App.content = JSON.parse(JSON.stringify(window.INTO_DEFAULTS.content)); }
    try { App.session = await App.api.auth.current(); } catch (e) { App.session = null; unsure = true; }
    checkedAt = Date.now();
    if (App.api.auth.isBlocked()) { App.api.auth.signOut().catch(function () { }); blockedNotice(); }

    App.api.auth.onChange(function (snap, event) {
      if (!snap && App.session && App.api.auth.isBlocked()) { kicked(); return; }
      App.session = snap;
      if (event === 'PASSWORD_RECOVERY') { App.go('/reset', true); return; }
      App.refreshChrome(); Push.sync();
    });

    if (authHash) {
      var errm = (location.hash.match(/error_description=([^&]+)/) || [])[1];
      history.replaceState(null, '', location.pathname + (recovery ? '#/reset' : '#/'));
      if (errm) U.toast(decodeURIComponent(errm.replace(/\+/g, ' ')), 'error');
      else if (!recovery) U.toast('이메일 인증이 완료됐어요. 환영합니다!');
    }

    window.addEventListener('hashchange', App.render);
    window.addEventListener('hashchange', App.recheck);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) App.recheck(); });
    window.addEventListener('online', App.recheck);
    window.addEventListener('scroll', function () {
      // 아이폰 앱에서는 시계 줄과 색이 어긋나지 않게 헤더를 밝은 색 그대로 두고 그림자만 줌 (시계 줄이 어두운 예전 앱만 예외)
      var t = $('#topbar'), h = document.documentElement.classList;
      if (t) t.classList.toggle(h.contains('standalone') && h.contains('ios') && (h.contains('ios26') || !h.contains('under-clock')) ? 'raised' : 'scrolled', window.scrollY > 8);
    }, { passive: true });

    // 서비스워커: https 배포 환경에서 등록 (로컬 개발 중에는 ?sw=1 일 때만 → 캐시 때문에 수정이 안 보이는 일 방지)
    var canSW = 'serviceWorker' in navigator && /^https?:$/.test(location.protocol);
    var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (canSW && (!isLocal || location.search.indexOf('sw=1') >= 0)) {
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('SW 등록 실패', e); });
    }

    Popup.init();
    await App.render();
    Push.sync(); Live.start();
    // 켤 때 뜨는 창은 한 번에 하나씩: 팝업 공지 → (닫으면) 앱 설치 안내 또는 알림 권하기
    var inapp = window.Install && Install.env.inapp;
    if (inapp) { Install.maybeAuto(); await new Promise(function (r) { setTimeout(r, 1500); }); } // 카카오톡 등은 브라우저로 넘기는 안내가 먼저
    var shown = await Popup.launch();
    if (window.Install && !inapp) Install.maybeAuto();
    if (!shown) Push.maybeAsk();
  };
})();
