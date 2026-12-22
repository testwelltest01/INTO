/* =====================================================================
 * 휴대폰 알림(Web Push) 켜기·끄기
 *  - 안드로이드·PC: 브라우저에서도 바로 켤 수 있음
 *  - 아이폰: 홈 화면에 추가한 앱에서만 가능 (iOS 16.4 이상)
 *  - 실제 발송은 서버 함수(supabase/functions/push)가 함
 * ===================================================================== */
(function () {
  var icon = U.icon;
  var LS_ON = 'into_push_on', LS_SYNC = 'into_push_sync', LS_ASK = 'into_push_ask_until';
  var Push = window.Push = {};

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } }
  function env() { return (window.Install && Install.env) || {}; }
  function demo() { return App.api.mode === 'demo'; }
  // 오늘 이 사람으로 등록했다는 표시. 날짜나 로그인한 사람이 바뀌면 다시 등록 (기도 알림은 사람을 따라감)
  function mark() { return U.ymd(new Date()) + '|' + ((App.session && App.session.user && App.session.user.id) || ''); }

  function registration() {
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise(function (_, no) { setTimeout(function () { no(new Error('앱을 새로고침한 뒤 다시 시도해 주세요.')); }, 8000); })
    ]);
  }

  // 'on' | 'off' | 'denied' | 'install'(아이폰: 홈 화면 추가 필요) | 'inapp'(카카오톡 등) | 'unsupported'
  Push.state = async function () {
    if (env().inapp) return 'inapp';
    if (env().ios && !Install.standalone()) return 'install';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission !== 'granted' || !get(LS_ON)) return 'off';
    if (demo()) return 'on';
    var reg = await navigator.serviceWorker.getRegistration();
    return reg && await reg.pushManager.getSubscription() ? 'on' : 'off';
  };

  function keyBytes(b64) {
    var s = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, function (c) { return c.charCodeAt(0); });
  }
  function sameKey(sub, bytes) {
    var k = sub.options && sub.options.applicationServerKey; if (!k) return true;
    k = new Uint8Array(k);
    return k.length === bytes.length && k.every(function (v, i) { return v === bytes[i]; });
  }

  async function subscribe(reg) {
    if (demo()) return;                                        // 데모: 서버가 없으니 권한만 받음
    var who = mark();
    var key = keyBytes(await App.api.push.publicKey());
    var sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    var j = sub.toJSON();
    await App.api.push.subscribe({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
    set(LS_SYNC, who);
  }

  // 반드시 버튼을 누른 순간에 불러야 함 (휴대폰이 권한 창을 그때만 띄워 줌)
  Push.enable = async function () {
    var perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error(perm === 'denied' ? '알림이 차단돼 있어요. 휴대폰 설정에서 허용해 주세요.' : '알림을 허용해야 받을 수 있어요.');
    var reg = await registration();
    await subscribe(reg);
    set(LS_ON, '1');
    try { await reg.showNotification('알림이 켜졌어요', { body: '앞으로 인투처치 소식을 이렇게 알려 드릴게요.', icon: 'assets/icons/icon-192.png', badge: 'assets/icons/badge-96.png', tag: 'push-on', data: { url: './#/' } }); } catch (e) { }
  };

  Push.disable = async function () {
    set(LS_ON, null);
    if (demo()) return;
    var reg = await registration(), sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    var endpoint = sub.endpoint;
    await sub.unsubscribe();
    await App.api.push.unsubscribe(endpoint);
  };

  // 켜 둔 기기는 하루 한 번, 그리고 로그인·로그아웃할 때 서버 등록을 새로 고침 (휴대폰이 주소를 바꾸는 경우 대비)
  Push.sync = async function () {
    try {
      if (!get(LS_ON) || demo() || get(LS_SYNC) === mark()) return;
      if (!('PushManager' in window) || !('Notification' in window) || Notification.permission !== 'granted') return;
      await subscribe(await registration());
    } catch (e) { console.warn('알림 등록 갱신', e); }
  };

  /* ---------- 켜기/끄기 카드 ---------- */
  function deniedHelp() {
    if (env().ios) return '아이폰 <b>설정 → 알림 → 인투처치</b>에서 허용해 주세요.';
    if (env().android) return '앱 아이콘을 길게 눌러 <b>앱 정보 → 알림</b>을 허용하거나, 브라우저에서는 주소창 왼쪽 아이콘 → <b>권한 → 알림</b>을 허용해 주세요.';
    return '주소창 왼쪽 아이콘을 눌러 <b>알림</b>을 허용해 주세요.';
  }
  function cardHTML(st) {
    var t = {
      on: ['교회 소식 알림', '이 기기로 알림을 받고 있어요'],
      off: ['교회 소식 알림', '중요한 소식을 휴대폰 알림으로 받아 보세요'],
      denied: ['알림이 차단돼 있어요', deniedHelp()],
      install: ['교회 소식 알림', '아이폰은 홈 화면에 앱을 추가한 뒤, 그 앱에서 켤 수 있어요'],
      inapp: ['교회 소식 알림', '카카오톡 같은 앱 안에서는 켤 수 없어요. 기본 브라우저에서 열어 주세요'],
      unsupported: ['교회 소식 알림', env().ios ? '알림을 받으려면 iOS 16.4 이상이 필요해요' : '이 브라우저는 알림을 지원하지 않아요']
    }[st];
    var act = st === 'on' || st === 'off'
      ? '<label class="switch"><input type="checkbox" role="switch" aria-label="교회 소식 알림 받기"' + (st === 'on' ? ' checked' : '') + '><i></i></label>'
      : st === 'install' || st === 'inapp' ? '<button class="btn btn-sm btn-primary" data-how>방법 보기</button>' : '';
    return '<div class="push-card">' + icon('bell') + '<div><b>' + t[0] + '</b><span>' + t[1] + '</span></div>' + act + '</div>';
  }
  // opt.nudge: 아직 안 켠 사람에게만 보여 줌 (소식 화면)
  Push.mount = async function (el, opt) {
    if (!el) return;
    var st; try { st = await Push.state(); } catch (e) { st = 'unsupported'; }
    if (opt && opt.nudge && st !== 'off' && st !== 'install') { el.innerHTML = ''; return; }
    el.innerHTML = cardHTML(st);
    var how = el.querySelector('[data-how]'); if (how) how.onclick = function () { Install.open(); };
    var sw = el.querySelector('input');
    if (sw) sw.onchange = async function () {
      var on = sw.checked; sw.disabled = true;
      try { await (on ? Push.enable() : Push.disable()); U.toast(on ? '알림을 켰어요.' : '알림을 껐어요.'); }
      catch (e) { U.toast(U.errMsg(e), 'error'); }
      Push.mount(el);
    };
  };
  Push.open = function () {
    return U.modal({ title: '알림 설정', html: '<div data-push></div>', onMount: function (root) { Push.mount(root.querySelector('[data-push]')); } });
  };

  // 홈 화면 앱으로 처음 열었을 때 한 번 권하기 ("나중에"를 누르면 30일 뒤 다시)
  Push.maybeAsk = async function () {
    if (!window.Install || !Install.standalone() || !env().mobile) return;
    if (Date.now() < (+get(LS_ASK) || 0) || /^\/(admin|reset|login|signup|forgot|mix|scores)(\/|$)/.test(App.currentPath())) return;
    if (await Push.state() !== 'off' || Notification.permission !== 'default') return;
    await new Promise(function (r) { setTimeout(r, 1500); });
    if (document.querySelector('.modal-wrap')) return;
    set(LS_ASK, String(Date.now() + 30 * 864e5));
    U.modal({
      html: '<div class="push-ask">' + icon('bell') + '<h3>알림을 받아 볼까요?</h3><p>예배 변경이나 중요한 소식을<br>휴대폰 알림으로 알려 드려요.</p>' +
        '<button class="btn btn-primary btn-block btn-lg" data-on>알림 받기</button><button class="link-btn" data-close>나중에</button></div>',
      onMount: function (root, close) {
        root.querySelector('[data-on]').onclick = async function () {
          var b = this; b.disabled = true;
          try { await Push.enable(); U.toast('알림을 켰어요.'); } catch (e) { U.toast(U.errMsg(e), 'error'); }
          close();
        };
      }
    });
  };
})();
