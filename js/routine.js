/* =====================================================================
 * 매일 루틴 (/tree/routine 과 성도 홈의 '오늘의 루틴')
 *  - 성경 읽기 · 기도 · 큐티를 하루에 한 번씩 체크. 성경책장에 읽은 장을 표시하거나 '기도했어요'를 누르면 저절로 체크됨
 *  - 다른 성도에게는 함께한 사람 수만 보임 (누가 했는지, 순위는 보여 주지 않음)
 *  - 큐티는 하루에 한 글. 나만 보거나 성도와 나눌 수 있고, 나눈 글에는 아멘을 누를 수 있음
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon, text = U.text;
  var KINDS = [['bible', '성경 읽기', 'book'], ['pray', '기도', 'tree'], ['qt', '큐티', 'edit']], DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var Routine = window.Routine = {};
  var drafts = {}, handled = {}; // 저장하지 않은 큐티 글, 오늘 이미 체크를 만진 것 (둘 다 앱을 켜 둔 동안만)

  function today() { return U.ymd(new Date()); }
  function shift(day, n) { var d = U.toDate(day); d.setDate(d.getDate() + n); return U.ymd(d); }
  function key(day, kind) { return [(App.profile() || {}).id, day, kind].join('|'); }
  function dayLabel(day) { var d = U.toDate(day); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DAYS[d.getDay()] + ')'; }
  function has(data, day, kind) { return !!data && (data.mine[day] || []).indexOf(kind) >= 0; }

  // 성경책장·기도에서 부름: 오늘 처음이면 체크하고 알려 줌. 오늘 직접 지운 체크는 다시 넣지 않음
  Routine.auto = async function (kind) {
    var day = today(), k = key(day, kind);
    if (!App.isMember() || handled[k]) return;
    handled[k] = 1;
    try { if (await App.api.routine.check(day, kind, true)) U.toast('오늘의 루틴에도 체크했어요.'); }
    catch (e) { delete handled[k]; console.warn(e); }
  };

  // 카톡 등으로 보내기. 공유 창이 없는 PC 는 복사
  function share(t) {
    var body = t + '\n\n' + Install.installURL(), copy = function () { Install.copy(body, '복사했어요. 카톡에 붙여 넣어 주세요.'); };
    if (!navigator.share) return copy();
    navigator.share({ text: body }).catch(function (e) { if (!e || e.name !== 'AbortError') copy(); });
  }
  function shareNote(n) { share('[인투처치 큐티] ' + dayLabel(n.day) + (n.passage ? '\n' + n.passage : '') + '\n\n' + n.body); }

  function streakText(d) {
    return !d ? '&nbsp;' : d.streak > 1 ? '<b>' + d.streak + '일째</b> 이어 가고 있어요' : d.days ? '지금까지 <b>' + d.days + '일</b> 함께했어요' : '하루에 하나씩, 천천히 시작해 볼까요?';
  }

  /* ---------- 체크판: 홈과 루틴 화면에서 함께 씀 ---------- */
  // opt: { home: 홈이면 true (날짜를 고르지 않음), alive(), onDay(날짜) } → { reload(), day() }
  function board(el, opt) {
    var base = today(), day = base, data = null, pending = 0, failed = null, seq = 0, want = {}; // want: 저장 중인 칸이 마지막에 되어야 할 모습

    function draw() {
      var f = el.contains(document.activeElement) && document.activeElement.dataset, focus = f && (f.kind ? '[data-kind="' + f.kind + '"]' : f.day ? '[data-day="' + f.day + '"]' : ''), week = [];
      for (var i = 6; i >= 0; i--) week.push(shift(base, -i));
      el.innerHTML = '<div class="card rt">' +
        '<div class="rt-head"><h2>' + (day === base ? '오늘의 루틴' : dayLabel(day)) + '</h2>' + (opt.home ? '<a href="#/tree/routine">큐티 쓰기 ' + icon('chevron-right') + '</a>' : '') + '</div>' +
        '<div class="rt-tiles">' + KINDS.map(function (k) {
          var on = has(data, day, k[0]), n = data && (data.counts[day] || {})[k[0]] || 0;
          return '<button type="button" class="rt-tile' + (on ? ' on' : '') + '" data-kind="' + k[0] + '" aria-pressed="' + on + '"' + (data ? '' : ' disabled') + '><i>' + icon(on ? 'check' : k[2]) + '</i><b>' + k[1] + '</b><small>' + (n ? n + '명이 함께' : '&nbsp;') + '</small></button>';
        }).join('') + '</div>' +
        '<div class="rt-week">' + week.map(function (d) {
          var n = data ? (data.mine[d] || []).length : 0, x = U.toDate(d), t = opt.home ? 'span' : 'button';
          return '<' + t + (opt.home ? ' role="img"' : ' type="button" data-day="' + d + '" aria-pressed="' + (d === day) + '"') + ' class="rt-day s' + n + (d === day && !opt.home ? ' on' : '') + '" aria-label="' + dayLabel(d) + ', ' + n + '개 체크"><small>' + (d === base ? '오늘' : DAYS[x.getDay()]) + '</small><i>' + (n === 3 ? icon('check') : n || '') + '</i></' + t + '>';
        }).join('') + '</div>' +
        '<p class="rt-streak">' + (failed ? esc(failed) + ' <button type="button" class="rt-again" data-again>다시 시도</button>' : streakText(data)) + '</p></div>';
      U.$$('[data-kind]', el).forEach(function (b) { b.onclick = function () { toggle(b.dataset.kind); }; });
      U.$$('[data-day]', el).forEach(function (b) { b.onclick = function () { if (day === b.dataset.day) return; day = b.dataset.day; draw(); opt.onDay(day); }; });
      var again = el.querySelector('[data-again]'); if (again) again.onclick = load;
      var back = focus && el.querySelector(focus); if (back) back.focus();
    }
    async function load() {
      var my = ++seq, now = today(), d, err = null, moved = now !== base && day === base; // 켜 둔 채 자정이 지나면 새 오늘로
      try { d = await App.api.routine.home(now); } catch (e) { err = e; }
      if (my !== seq || !opt.alive() || pending) return; // 늦게 온 옛 응답은 버림
      failed = err && !data ? U.errMsg(err) : null; if (err && data) console.warn(err);
      if (d) { data = d; base = now; if (moved || day < shift(now, -6)) { day = now; if (opt.onDay) opt.onDay(day); } }
      draw();
    }
    // 누르면 바로 바꾸고, 저장이 안 되면 되돌림. 같은 칸은 하나씩 저장해서, 빠르게 여러 번 눌러도 마지막 모습으로 남음
    async function toggle(kind) {
      if (today() !== base) { await load(); return U.toast('날짜가 바뀌었어요. 다시 눌러 주세요.'); }
      var d = day, k = key(d, kind), on = !has(data, d, kind), saved = !on, busy = k in want;
      function put(v) {
        if (v === has(data, d, kind)) return;
        var c = data.counts[d] = data.counts[d] || {};
        data.mine[d] = (data.mine[d] || []).filter(function (x) { return x !== kind; }).concat(v ? kind : []); c[kind] = Math.max(0, (c[kind] || 0) + (v ? 1 : -1)); draw();
      }
      handled[k] = 1; want[k] = on; put(on);
      if (busy) return; // 먼저 누른 저장이 끝나면 아래에서 이어서 맞춤
      pending++;
      try { while (saved !== want[k]) { on = want[k]; await App.api.routine.check(d, kind, on); saved = on; } }
      catch (e) { if (opt.alive()) { put(saved); U.toast(U.errMsg(e), 'error'); } }
      delete want[k]; pending--; if (!pending && opt.alive()) load();
    }
    draw(); load();
    return { reload: load, data: function () { return data; } };
  }
  Routine.mountHome = function (el, alive) { board(el, { home: true, alive: alive }); };

  /* ---------- 큐티 쓰기 ---------- */
  // note: 그날 이미 쓴 글 (없으면 null). done(저장한 글, 지웠으면 null)
  function qtForm(el, day, note, done) {
    var k = key(day, 'qt'), v = drafts[k] || { passage: note ? note.passage : '', body: note ? note.body : '', shared: !!(note && note.shared_at) };
    el.innerHTML = '<form class="card answer-form rt-qt"><input name="passage" maxlength="100" autocomplete="off" placeholder="본문 (예: 시편 23편)" aria-label="본문" value="' + esc(v.passage) + '">' +
      '<textarea name="body" rows="6" maxlength="2000" placeholder="마음에 남은 말씀과 묵상을 적어 주세요." aria-label="묵상">' + esc(v.body) + '</textarea>' +
      '<div class="af-bar"><label class="switch sm"><input type="checkbox" name="shared"' + (v.shared ? ' checked' : '') + '><i></i><span>성도와 함께 나누기</span></label><button class="btn btn-primary btn-sm" type="submit">저장</button></div>' +
      '<p class="muted small rt-hint" data-hint></p>' +
      (note ? '<div class="rt-tools"><button type="button" class="btn btn-sm btn-ghost" data-share>' + icon('send') + '카톡 등에 보내기</button><button type="button" class="btn btn-sm btn-ghost" data-del>' + icon('trash') + '지우기</button></div>' : '') + '</form>';
    var f = el.querySelector('form'), hint = f.querySelector('[data-hint]');
    function tell() {
      var was = !!(note && note.shared_at), on = f.shared.checked;
      hint.textContent = on === was && note ? (on ? '성도들에게 이름과 함께 보이고 있어요.' : '나만 볼 수 있어요.') : on ? '저장하면 성도들에게 이름과 함께 보여요.' : was ? '저장하면 다시 나만 볼 수 있어요.' : '나만 볼 수 있게 저장돼요.';
    }
    f.oninput = function () { drafts[k] = { passage: f.passage.value, body: f.body.value, shared: f.shared.checked }; tell(); };
    f.onsubmit = async function (e) {
      e.preventDefault();
      var b = f.querySelector('[type=submit]'), sent = { day: day, passage: f.passage.value.trim(), body: f.body.value.trim(), shared: f.shared.checked };
      if (!sent.body) { f.body.focus(); return U.toast('묵상을 적어 주세요.', 'error'); }
      U.busy(b, true);
      try {
        var n = await App.api.routine.save(sent), d = drafts[k];
        handled[k] = 1;
        if (d && d.body.trim() === sent.body && d.passage.trim() === sent.passage && d.shared === sent.shared) delete drafts[k]; // 저장하는 사이에 더 적은 글은 남겨 둠
        U.toast(n.shared_at ? '저장했어요. 성도들과 함께 나눠요.' : '나만 볼 수 있게 저장했어요.'); done(n);
      } catch (err) { U.toast(U.errMsg(err), 'error'); U.busy(b, false); }
    };
    if (note) {
      f.querySelector('[data-share]').onclick = function () { shareNote(note); };
      f.querySelector('[data-del]').onclick = async function () {
        if (!(await U.confirm(dayLabel(day) + '의 큐티 글을 지울까요? 되돌릴 수 없어요.', '지우기', true))) return;
        try { await App.api.routine.removeNote(note.id); delete drafts[k]; U.toast('지웠어요.'); done(null); } catch (err) { U.toast(U.errMsg(err), 'error'); }
      };
    }
    tell();
  }
  function editNote(note, done) {
    U.modal({ title: dayLabel(note.day) + ' 큐티', leave: true, html: '<div class="rt-edit"></div>', onMount: function (root, close) {
      qtForm(root.querySelector('.rt-edit'), note.day, note, function (n) { close(); done(n); });
    } });
  }

  /* ---------- 화면 ---------- */
  App.route('/tree/routine', async function (ctx) {
    var tab = { feed: 'feed', mine: 'mine' }[ctx.query.tab] || 'day';
    ctx.el.innerHTML = TreeUI.head('routine') + '<section class="container narrow" data-box></section>';
    var box = ctx.el.querySelector('[data-box]');
    if (!App.isMember()) { box.innerHTML = App.isLoggedIn() ? App.pendingNotice() : App.needLogin('로그인하면 성경 읽기·기도·큐티를 매일 체크하고 함께 나눌 수 있어요.'); return; }
    box.innerHTML = '<div class="chips rt-tabs">' + [['day', '체크하기', ''], ['feed', '함께 나누는 큐티', '?tab=feed'], ['mine', '내 큐티', '?tab=mine']].map(function (t) {
      return '<a class="chip-btn' + (t[0] === tab ? ' on' : '') + '" href="#/tree/routine' + t[2] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + '</a>';
    }).join('') + '</div><div data-in></div>';
    await { day: dayView, feed: feedView, mine: mineView }[tab](ctx, box.querySelector('[data-in]'));
  }, { title: '매일 루틴' });

  async function dayView(ctx, el) {
    el.innerHTML = '<div data-board></div><p class="rt-links"><a href="#/tree/bible">' + icon('book') + '성경책장</a><a href="#/tree">' + icon('tree') + '기도나무</a><button type="button" data-share>' + icon('send') + '공유하기</button></p>' +
      '<p class="muted small rt-note">성경책장에 읽은 장을 표시하거나 기도제목에 ‘기도했어요’를 누르면 저절로 체크돼요. 다른 성도에게는 함께한 사람 수만 보여요.</p>' +
      '<div class="answers-head"><h3 data-qt-title></h3></div><div data-qt></div>';
    var day = today(), qt = el.querySelector('[data-qt]'), b = board(el.querySelector('[data-board]'), { alive: ctx.alive, onDay: function (d) { day = d; note(); } });
    async function note() {
      var d = day, n;
      el.querySelector('[data-qt-title]').textContent = (d === today() ? '오늘의' : dayLabel(d)) + ' 큐티'; qt.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      try { n = await App.api.routine.note(d); } catch (e) { if (ctx.alive() && d === day) TreeUI.retry(qt, e, note); return; }
      if (ctx.alive() && d === day) form(d, n);
    }
    function form(d, n) { qtForm(qt, d, n, function (x) { if (!ctx.alive()) return; if (d === day) form(d, x); b.reload(); }); }
    el.querySelector('[data-share]').onclick = function () {
      var data = b.data(), did = KINDS.filter(function (k) { return has(data, day, k[0]); }).map(function (k) { return k[1]; });
      if (!did.length) return U.toast('체크한 것이 있으면 보낼 수 있어요.');
      share('[인투처치 매일 루틴] ' + dayLabel(day) + '\n' + did.join(' · ') + ' 함께했어요!' + (day === today() && data.streak > 1 ? '\n' + data.streak + '일째 이어 가고 있어요.' : ''));
    };
    await note();
  }

  function noteCard(n, foot, tools) {
    return '<div class="answer rt-card" data-note="' + n.id + '"><div class="a-head">' + (n.name ? '<span class="a-avatar">' + esc(n.name.slice(0, 1)) + '</span><span class="a-who">' + esc(n.name) + (n.mine ? ' <small class="chip">나</small>' : '') + '</span>' : '<span class="a-who">' + dayLabel(n.day) + '</span>' + (n.shared_at ? '<small class="chip chip-ok">성도와 나눔</small>' : '<small class="chip">나만 보기</small>')) +
      (n.name ? '<span class="a-time">' + esc(U.fmtRel(n.shared_at)) + '</span>' : '') + '</div>' + (n.passage ? '<p class="rt-verse">' + icon('book') + esc(n.passage) + '</p>' : '') +
      '<div class="a-body">' + text(n.body) + '</div><div class="a-foot">' + foot + '<span class="a-tools">' + tools.map(function (t) { return '<button type="button" data-do="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</span></div></div>';
  }

  async function feedView(ctx, el) {
    var list = [], more = false;
    function amenHTML(n) {
      return n.mine ? '<span class="muted small">' + (n.amens ? n.amens + '명이 아멘했어요' : '') + '</span>' : '<button type="button" class="pm-pray' + (n.amen ? ' on' : '') + '" data-do="amen" aria-pressed="' + !!n.amen + '">' + icon('check') + '아멘' + (n.amens ? ' ' + n.amens : '') + '</button>';
    }
    function draw() {
      el.innerHTML = list.length ? '<div class="answers">' + list.map(function (n) { return noteCard(n, amenHTML(n), n.mine ? [['share', '보내기'], ['edit', '수정']] : App.isAdmin() ? [['down', '내리기']] : []); }).join('') + '</div>' + (more ? '<button type="button" class="btn btn-ghost btn-block" data-more>더 보기</button>' : '')
        : '<div class="empty sm">아직 나눈 큐티가 없어요.<br>큐티를 쓸 때 ‘성도와 함께 나누기’를 켜면 여기에 보여요.</div><p class="tree-add"><a class="btn btn-ghost btn-sm" href="#/tree/routine">' + icon('edit') + '큐티 쓰기</a></p>';
      var m = el.querySelector('[data-more]'); if (m) m.onclick = function () { load(list[list.length - 1].shared_at, m); };
    }
    async function load(before, btn) {
      if (btn) U.busy(btn, true); else el.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      try { var r = await App.api.routine.feed(before); if (!ctx.alive()) return; list = before ? list.concat(r) : r; more = r.length === 20; draw(); }
      catch (e) { if (!ctx.alive()) return; if (btn) { U.busy(btn, false); U.toast(U.errMsg(e), 'error'); } else TreeUI.retry(el, e, function () { load(); }); }
    }
    el.onclick = async function (e) {
      var b = e.target.closest('[data-do]'), c = b && b.closest('[data-note]'); if (!c) return;
      var n = list.filter(function (x) { return String(x.id) === c.dataset.note; })[0]; if (!n || n.saving) return;
      if (b.dataset.do === 'share') return shareNote(n);
      if (b.dataset.do === 'edit') return editNote(n, function () { if (ctx.alive()) load(); });
      if (b.dataset.do === 'down') {
        if (!(await U.confirm(n.name + '님의 큐티를 여기서 내릴까요? 글은 지워지지 않고 쓴 사람만 볼 수 있게 돼요.', '내리기', true))) return;
        try { await App.api.routine.unshare(n.id); list = list.filter(function (x) { return x !== n; }); U.toast('내렸어요.'); if (ctx.alive()) draw(); } catch (err) { U.toast(U.errMsg(err), 'error'); }
        return;
      }
      function put(v) { n.amen = v; n.amens += v ? 1 : -1; var a = el.querySelector('[data-note="' + n.id + '"] [data-do=amen]'); if (a) { var had = a === document.activeElement; a.outerHTML = amenHTML(n); if (had) el.querySelector('[data-note="' + n.id + '"] [data-do=amen]').focus(); } }
      var on = !n.amen; n.saving = true; put(on);
      try { await App.api.routine.amen(n.id, on); } catch (err) { put(!on); U.toast(U.errMsg(err), 'error'); }
      n.saving = false;
    };
    await load();
  }

  async function mineView(ctx, el) {
    var list, shown = 20;
    function draw() {
      el.innerHTML = list.length ? '<div class="answers">' + list.slice(0, shown).map(function (n) { return noteCard(n, '', [['share', '보내기'], ['edit', '수정']]); }).join('') + '</div>' + (list.length > shown ? '<button type="button" class="btn btn-ghost btn-block" data-more>더 보기 (' + (list.length - shown) + ')</button>' : '')
        : '<div class="empty sm">아직 쓴 큐티가 없어요.</div><p class="tree-add"><a class="btn btn-ghost btn-sm" href="#/tree/routine">' + icon('edit') + '오늘 큐티 쓰기</a></p>';
      var m = el.querySelector('[data-more]'); if (m) m.onclick = function () { shown += 20; draw(); };
    }
    async function load() {
      if (!list) el.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      try { list = await App.api.routine.notes(); if (ctx.alive()) draw(); } catch (e) { if (ctx.alive()) TreeUI.retry(el, e, load); }
    }
    el.onclick = function (e) {
      var b = e.target.closest('[data-do]'), c = b && b.closest('[data-note]'), n = c && list.filter(function (x) { return String(x.id) === c.dataset.note; })[0]; if (!n) return;
      if (b.dataset.do === 'share') shareNote(n); else editNote(n, function () { if (ctx.alive()) load(); });
    };
    await load();
  }
})();
