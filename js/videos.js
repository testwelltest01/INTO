/* =====================================================================
 * 실시간 예배 · 영상 (유튜브 채널)
 *  - 앱이 열려 있는 동안 1분마다 라이브 여부를 확인해 홈·영상 화면과 '영상' 탭에 표시
 *  - 영상 화면(#/videos): 실시간 예배 현황 + 채널의 모든 영상
 *  유튜브 조회는 서버 함수(supabase/functions/youtube)가 대신 하고, 여기서는 결과만 받음
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon;
  var CHANNEL = 'https://www.youtube.com/@인투처치';
  var EVERY = 60000;
  var state = null, checkedAt = 0, stopped = false, watchers = [];
  var Live = window.Live = {};

  function when(v) {
    var d = new Date(v), h = d.getHours(), m = d.getMinutes();
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + '일월화수목금토'[d.getDay()] + ') ' + (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + '시' + (m ? ' ' + m + '분' : '');
  }
  function length(sec) {
    if (!sec) return '';
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
    return (h ? h + ':' + U.pad(m) : m) + ':' + U.pad(sec % 60);
  }

  /* ---------- 재생 ---------- */
  Live.play = function (v) {
    var link = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
    if (v.demo) { U.toast('데모 모드의 예시 영상이에요.'); return; }
    if (!v.embed) { window.open(link, '_blank', 'noopener'); return; } // 유튜브에서만 볼 수 있게 해 둔 영상
    var onHash;
    U.modal({
      title: v.state === 'live' ? '실시간 예배' : v.state === 'upcoming' ? '예정된 실시간 예배' : '영상', wide: true,
      html: '<div class="vd-frame"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.id) + '?playsinline=1&rel=0&autoplay=1" title="' + esc(v.title) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>' +
        '<h4 class="vd-now">' + esc(v.title) + '</h4><div class="vd-now-row"><span class="muted small">' + esc(v.state === 'none' ? U.fmtDate(v.at) : when(v.at) + ' 시작') + '</span>' +
        '<a class="btn btn-sm btn-ghost" href="' + esc(link) + '" target="_blank" rel="noopener">' + icon('external') + '유튜브에서 열기</a></div>',
      onMount: function (root, close) { root.classList.add('modal-video'); onHash = function () { close(null); }; window.addEventListener('hashchange', onHash); }
    }).then(function () { window.removeEventListener('hashchange', onHash); });
  };

  /* ---------- 실시간 예배 현황 ---------- */
  // 화면에 <div data-live="…"></div> 를 두면 상태가 바뀔 때마다 채워짐
  //   top: 라이브 중일 때만 (홈 맨 위) / rest: 라이브가 아닐 때만 (홈 중간) / full: 항상 (영상 화면)
  Live.paint = function () {
    U.$$('[data-nav="/videos"]').forEach(function (a) { a.classList.toggle('is-live', !!(state && state.live)); });
    U.$$('[data-live]').forEach(function (box) {
      var at = box.dataset.live, full = at === 'full', v = state && (state.live || state.next), html = '';
      if (at === (state && state.live ? 'rest' : 'top')) {
        html = '';
      } else if (state && state.live) {
        html = '<button type="button" class="live-card"><span class="live-pic"><img src="' + esc(v.cover || v.thumb) + '" alt=""><i class="live-play"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11.5-7z"/></svg></i></span>' +
          '<span class="live-t"><em class="live-badge">LIVE</em><b>지금 실시간 예배 중이에요</b><small>' + esc(v.title) + '</small></span></button>';
      } else if (v) {
        html = '<button type="button" class="live-row"><span class="live-i">' + icon('calendar') + '</span><span class="live-t"><b>' + esc(when(v.at)) + ' 실시간 예배 예정</b><small>' + esc(v.title) + '</small></span>' + icon('chevron-right') + '</button>';
      } else if (state) {
        var t = '<span class="live-i">' + icon('play') + '</span><span class="live-t"><b>지금은 실시간 예배가 없어요</b><small>' + (full ? '예배가 시작되면 여기에 바로 나와요' : '지난 예배 영상 보기') + '</small></span>';
        html = full ? '<div class="live-row">' + t + '</div>' : '<a class="live-row" href="#/videos">' + t + icon('chevron-right') + '</a>';
      }
      if (box._html === html) return;
      box._html = html; box.innerHTML = html; box.hidden = !html;
      var b = box.querySelector('button'); if (b) b.onclick = function () { Live.play(v); };
    });
  };

  function same(a, b) { return JSON.stringify([a && a.live, a && a.next]) === JSON.stringify([b && b.live, b && b.next]); }
  function set(s) {
    var changed = !same(state, s);
    state = s; checkedAt = Date.now(); Live.paint();
    if (changed) watchers.forEach(function (w) { w(); });
  }

  async function check() {
    if (stopped || document.visibilityState !== 'visible' || Date.now() - checkedAt < EVERY - 1000) return;
    checkedAt = Date.now();
    try { set(await App.api.youtube.status()); }
    catch (e) {
      if (e.code === 'no_key') stopped = true; // 아직 연결 전이면 더 묻지 않음
      if (state) set(null);                    // 확인이 안 되면 '라이브 중'을 남겨 두지 않음
    }
  }
  Live.start = function () {
    check(); setInterval(check, EVERY);
    document.addEventListener('visibilitychange', check);
  };

  /* ---------- 영상 화면 ---------- */
  function card(v, i) {
    var tag = v.state === 'live' ? '<em class="live-badge">LIVE</em>' : v.state === 'upcoming' ? '<em class="vd-len">예정</em>' : v.sec ? '<em class="vd-len">' + length(v.sec) + '</em>' : '';
    return '<button type="button" class="vd" data-v="' + i + '"><span class="vd-pic"><img src="' + esc(v.thumb) + '" alt="" loading="' + (i < 6 ? 'eager' : 'lazy') + '">' + tag + '</span>' +
      '<span class="vd-t"><b>' + esc(v.title) + '</b><small>' + esc(v.state === 'none' ? U.fmtDate(v.at) : when(v.at)) + '</small></span></button>';
  }

  App.route('/videos', async function (ctx) {
    ctx.el.innerHTML = App.pageHead('예배 영상') + '<section class="container videos"><div data-live="full" hidden></div><div data-list><div class="loading"><span class="spinner"></span></div></div></section>';
    Live.paint();
    var box = ctx.el.querySelector('[data-list]'), has = false;

    async function load() {
      try {
        var r = await App.api.youtube.all(), list = r.videos || [];
        if (!ctx.alive()) return;
        has = true; set({ live: r.live, next: r.next });
        box.innerHTML = '<div class="section-row"><h2 class="section-title sm">모든 영상 <small>' + list.length + '</small></h2><a class="more" href="' + esc(r.channel.url || CHANNEL) + '" target="_blank" rel="noopener">유튜브 채널 ' + icon('external') + '</a></div>' +
          (list.length ? '<div class="vd-grid">' + list.map(card).join('') + '</div>' : '<div class="empty">아직 올라온 영상이 없어요.</div>');
        U.$$('[data-v]', box).forEach(function (b) { b.onclick = function () { Live.play(list[+b.dataset.v]); }; });
      } catch (e) {
        console.warn(e);
        if (!ctx.alive() || has) return; // 이미 보고 있는 목록은 그대로 둠
        box.innerHTML = '<div class="empty"><p>' + esc(U.errMsg(e)) + '</p>' +
          (e.code === 'no_key' && App.isAdmin() ? '<p class="small">관리자 안내: Supabase의 Edge Functions → Secrets에 YOUTUBE_API_KEY를 넣으면 나와요.</p>' : '') +
          '<div class="row-gap center"><button type="button" class="btn btn-ghost" data-again>다시 시도</button><a class="btn btn-primary" href="' + CHANNEL + '" target="_blank" rel="noopener">유튜브 채널 열기</a></div></div>';
        box.querySelector('[data-again]').onclick = function () { box.innerHTML = '<div class="loading"><span class="spinner"></span></div>'; load(); };
      }
    }
    // 보고 있는 동안 라이브가 시작되거나 끝나면 목록도 새로 받음
    var again = function () { if (has) load(); };
    watchers.push(again);
    App.onLeave(function () { watchers = watchers.filter(function (w) { return w !== again; }); });
    await load();
  }, { title: '예배 영상' });
})();
