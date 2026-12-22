/* =====================================================================
 * 팝업 공지 — 앱을 켰을 때 뜨는 알림창
 *  - 여러 개면 한 창에서 옆으로 넘겨 봄
 *  - "오늘 하루 보지 않기": 그 글을 이 기기에서 자정까지 숨김
 *  - 휴대폰 알림을 눌러 들어오면(#/?popup=12) 그 글을 바로 보여 줌
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon;
  var LS_HIDE = 'into_popup_hide';      // { 글번호: 'YYYY-MM-DD' }
  var RELAUNCH = 30 * 60 * 1000;        // 30분 넘게 다른 앱에 있다 돌아오면 다시 켠 것으로 봄
  var MAX = 5;
  var QUIET = /^\/(admin|reset|login|signup|forgot|install|mix|scores)(\/|$)/;  // 하던 일을 끊지 않을 화면

  var Popup = window.Popup = {};

  function today() { return U.ymd(new Date()); }
  function hidden() { try { return JSON.parse(localStorage.getItem(LS_HIDE) || '{}') || {}; } catch (e) { return {}; } }
  function hideToday(ids) {
    var t = today(), old = hidden(), o = {};
    Object.keys(old).forEach(function (k) { if (old[k] === t) o[k] = t; });   // 지난 날짜 기록은 정리
    ids.forEach(function (id) { o[id] = t; });
    try { localStorage.setItem(LS_HIDE, JSON.stringify(o)); } catch (e) { }
  }

  // 지금 표시할 기간인지: 'live' | 'soon' | 'ended' | 'off'
  Popup.status = function (p) {
    var now = Date.now();
    if (!p.show_popup) return 'off';
    if (p.starts_at && new Date(p.starts_at).getTime() > now) return 'soon';
    if (p.ends_at && new Date(p.ends_at).getTime() <= now) return 'ended';
    return 'live';
  };

  Popup.linkOk = function (u) { return /^(https?:\/\/|#\/)/.test(u || ''); };

  function slide(p) {
    var link = '';
    if (Popup.linkOk(p.link_url)) {
      var inApp = p.link_url.indexOf('#/') === 0;
      link = '<a class="btn btn-primary btn-block" href="' + esc(p.link_url) + '"' + (inApp ? ' data-close' : ' target="_blank" rel="noopener"') + '>자세히 보기' + icon(inApp ? 'chevron-right' : 'external') + '</a>';
    }
    return '<article class="pop-slide">' +
      (p.image_url ? '<img class="pop-img" src="' + esc(p.image_url) + '" alt="">' : '') +
      '<div class="pop-txt"><h3>' + esc(p.title) + '</h3>' + (p.body ? '<div class="pop-body">' + U.text(p.body) + '</div>' : '') + link + '</div></article>';
  }

  // opt.preview: 관리자 미리보기 (숨김 기록을 남기지 않음)
  Popup.show = function (list, opt) {
    opt = opt || {};
    var many = list.length > 1;
    return U.modal({
      html: '<div class="pop-track"' + (many ? ' tabindex="0"' : '') + '>' + list.map(slide).join('') + '</div>' +
        (many ? '<div class="pop-nav"><button data-prev aria-label="이전 공지">' + icon('chevron-left') + '</button><span aria-live="polite"></span><button data-next aria-label="다음 공지">' + icon('chevron-right') + '</button></div>' : '') +
        '<div class="pop-foot"><button data-today>오늘 하루 보지 않기</button><button data-close>닫기</button></div>',
      onMount: function (root, close) {
        root.classList.add('modal-popup');
        root.setAttribute('aria-label', '공지');
        root.tabIndex = -1; try { root.focus({ preventScroll: true }); } catch (e) { }
        U.$$('.pop-img', root).forEach(function (im) { im.onerror = function () { im.remove(); }; });
        root.querySelector('[data-today]').onclick = function () {
          if (!opt.preview) hideToday(list.map(function (p) { return p.id; }));
          close();
        };
        if (!many) return;
        var track = root.querySelector('.pop-track'), num = root.querySelector('.pop-nav span');
        var prev = root.querySelector('[data-prev]'), next = root.querySelector('[data-next]');
        function at() { return Math.round(track.scrollLeft / (track.clientWidth || 1)); }
        function mark() {
          var i = at(); num.textContent = (i + 1) + ' / ' + list.length;
          prev.disabled = i === 0; next.disabled = i === list.length - 1;
          track.style.height = track.children[i].offsetHeight + 'px';   // 지금 보는 글 높이에 맞춤
        }
        function go(d) { track.scrollTo({ left: (at() + d) * track.clientWidth, behavior: 'smooth' }); }
        prev.onclick = function () { go(-1); }; next.onclick = function () { go(1); };
        track.addEventListener('scroll', mark, { passive: true });
        U.$$('.pop-img', root).forEach(function (im) { im.addEventListener('load', mark); im.addEventListener('error', mark); });
        mark();
      }
    });
  };

  function modalOpen() { return !!document.querySelector('.modal-wrap'); }
  function whenFree() {
    return new Promise(function (resolve) {
      (function wait() { if (modalOpen()) setTimeout(wait, 400); else resolve(); })();
    });
  }

  // 켤 때 볼 글 고르기. 하나라도 보여 줬으면 true (닫힌 뒤에 끝남)
  var running = null, want = null;      // want: 휴대폰 알림을 눌러서 보려는 글번호
  Popup.launch = function () {
    if (!running) running = run().then(function (v) { running = null; return v; }, function (e) { running = null; console.warn('팝업 공지', e); return false; });
    return running;
  };
  async function run() {
    if (App.currentPath() === '/' && App.query().popup) {
      want = App.query().popup;
      history.replaceState(null, '', '#/');                    // 새로고침할 때 또 뜨지 않게
    }
    function busy() { return !want && QUIET.test(App.currentPath()); }
    if (busy()) return false;
    var list = [];
    try { list = await App.api.popups.active(); } catch (e) { console.warn('팝업 공지', e); }
    await whenFree();
    if (busy()) return false;                                  // 기다리는 사이 화면이 바뀐 경우
    var id = want, first = null, hide = hidden(), t = today();
    want = null;
    if (id) { try { first = await App.api.popups.get(id); } catch (e) { U.toast('이미 내려간 공지예요.'); } }
    list = list.filter(function (p) {
      return Popup.status(p) === 'live' && hide[p.id] !== t && !(first && String(p.id) === String(first.id));
    });
    if (first) list.unshift(first);
    if (!list.length) return false;
    await Popup.show(list.slice(0, MAX));
    if (want) await run();                                     // 보는 동안 다른 알림을 누른 경우
    return true;
  }

  Popup.init = function () {
    // 앱이 이미 열려 있을 때 휴대폰 알림을 누르면 서비스워커가 알려 줌
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (!e.data || e.data.type !== 'into-open') return;
        var url = e.data.url || '', m = /[?&]popup=(\d+)/.exec(url);
        if (!m) { if (url.indexOf('#/') >= 0) App.go(url.slice(url.indexOf('#/') + 1)); return; } // 기도 알림 등: 그 화면으로
        want = m[1];
        var open = U.$('.modal-wrap.show .modal-popup .pop-foot [data-close]');
        if (open) open.click();                                // 떠 있던 팝업은 새 글로 바꿈
        Popup.launch();
      });
    }
    var left = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { left = Date.now(); return; }
      if (left && Date.now() - left > RELAUNCH && !modalOpen()) Popup.launch();
      left = 0;
    });
  };
})();
