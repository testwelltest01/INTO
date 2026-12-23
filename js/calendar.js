/* =====================================================================
 * 달력 (둘러보기 > 달력)  /calendar
 *  - 교회 일정과 성도 생일을 한 달씩 보고, 날짜를 누르면 그날 일정이 아래에 나옴
 *  - 승인된 성도 누구나 일정 등록, 고치고 지우는 것은 등록한 사람과 관리자만 (DB 규칙: migrations/013)
 *  - 홈의 작은 달력: Calendar.homeHTML / Calendar.mountHome
 *  - 생일 입력 칸(회원가입, MY)도 여기 있음: Calendar.bdayHTML / Calendar.bindBday / Calendar.readBday
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon, text = U.text;
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var KINDS = { worship: '예배', meet: '모임', event: '행사', etc: '기타' };
  var REPEATS = { week: '매주', month: '매월', year: '매년' };
  var LANES = 3;           // 한 칸에 보여 주는 일정 수. 넘치면 +n
  var seen = null;         // 마지막으로 보던 달과 날짜 (다른 화면에 다녀와도 그대로)

  /* ---------- 날짜 계산: 'YYYY-MM-DD' ↔ 날 번호 ---------- */
  function num(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; }
  function str(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function ymd(y, m, d) { return y + '-' + U.pad(m) + '-' + U.pad(d); }
  function lastDay(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function dow(s) { return (num(s) + 4) % 7; }   // 1970-01-01 은 목요일
  function dayLabel(s) { var p = s.split('-'); return +p[1] + '월 ' + +p[2] + '일 ' + DAYS[dow(s)] + '요일'; }
  function timeLabel(t) { var h = +t.slice(0, 2), m = +t.slice(3, 5); return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + U.pad(m); }

  // 일정 하나가 from~to 사이에 나오는 날들. 매월 31일처럼 그 달에 없는 날은 건너뜀
  function occurs(e, from, to) {
    var s = num(e.starts_on), len = num(e.ends_on) - s, a = num(from), z = num(to), until = e.repeat_until ? num(e.repeat_until) : Infinity, out = [];
    function add(n) { if (n >= s && n <= until && n <= z && n + len >= a) out.push({ e: e, s: str(n), t: str(n + len) }); }
    if (!e.repeats) add(s);
    else if (e.repeats === 'week') { for (var n = s + Math.max(0, Math.floor((a - len - s) / 7)) * 7; n <= Math.min(z, until); n += 7) add(n); }
    else {
      var p = e.starts_on.split('-'), f = str(a - len).split('-'), y = +f[0], m = +f[1];
      for (var i = 0; i < 16; i++, m++) {
        if (m > 12) { m = 1; y++; }
        if ((e.repeats === 'month' || m === +p[1]) && +p[2] <= lastDay(y, m)) add(num(ymd(y, m, +p[2])));
      }
    }
    return out;
  }
  // 2월 29일 생일은 윤년이 아니면 28일에
  function bdayOn(b, y) { return b.birthday === '02-29' && lastDay(y, 2) === 28 ? y + '-02-28' : y + '-' + b.birthday; }

  // 화면에 그릴 것들: 생일과 일정을 날짜순으로 (여러 날 → 생일 → 하루 종일 → 시간순)
  function itemsOf(data, from, to) {
    var out = [];
    data.events.forEach(function (e) { out = out.concat(occurs(e, from, to)); });
    data.birthdays.forEach(function (b) {
      for (var y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) { var d = bdayOn(b, y); if (d >= from && d <= to) out.push({ b: b, s: d, t: d }); }
    });
    var key = function (x) { return (x.s < x.t ? '0' : x.b ? '1' : '2') + (x.e && x.e.start_time || ''); };
    return out.sort(function (a, b) { return a.s < b.s ? -1 : a.s > b.s ? 1 : key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0; });
  }
  function on(items, d) {
    return items.filter(function (x) { return x.s <= d && x.t >= d; }).sort(function (a, b) {
      var k = function (x) { return x.b ? '0' : x.s < d || !x.e.start_time ? '1' : '2' + x.e.start_time; }; return k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0;
    });
  }

  function gridHTML(y, m, items, sel, today) {
    var first = ymd(y, m, 1), a = num(first) - dow(first), weeks = Math.ceil((dow(first) + lastDay(y, m)) / 7), h = '';
    for (var w = 0; w < weeks; w++) {
      var from = str(a + w * 7), to = str(a + w * 7 + 6), used = [[], [], [], [], [], [], []], hid = [0, 0, 0, 0, 0, 0, 0], bars = '', days = '';
      items.filter(function (x) { return x.s <= to && x.t >= from; }).forEach(function (x) {
        var c0 = Math.max(0, num(x.s) - num(from)), c1 = Math.min(6, num(x.t) - num(from)), lane = 0, c;
        for (; lane < LANES; lane++) { for (c = c0; c <= c1 && !used[c][lane]; c++); if (c > c1) break; }
        if (lane === LANES) { for (c = c0; c <= c1; c++) hid[c]++; return; }
        for (c = c0; c <= c1; c++) used[c][lane] = 1;
        bars += '<span class="cal-bar k-' + (x.b ? 'bday' : x.e.kind) + (x.s < from ? ' cut-l' : '') + (x.t > to ? ' cut-r' : '') + '" style="grid-area:' + (lane + 2) + '/' + (c0 + 1) + '/auto/' + (c1 + 2) + '">' + (x.b ? icon('cake') + esc(x.b.name) : esc(x.e.title)) + '</span>';
      });
      for (var i = 0; i < 7; i++) {
        var d = str(num(from) + i), n = on(items, d).length;
        days += '<button type="button" class="cal-day' + (+d.slice(5, 7) !== m ? ' out' : '') + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + (d === today ? ' today' : '') + (d === sel ? ' sel' : '') + '" data-d="' + d + '" style="grid-column:' + (i + 1) + '" aria-pressed="' + (d === sel) + '" aria-label="' + dayLabel(d) + (d === today ? ', 오늘' : '') + (n ? ', ' + n + '개' : '') + '"><b>' + +d.slice(8) + '</b></button>' +
          (hid[i] ? '<span class="cal-more" style="grid-area:' + (LANES + 2) + '/' + (i + 1) + '">+' + hid[i] + '</span>' : '');
      }
      h += '<div class="cal-week">' + days + bars + '</div>';
    }
    return '<div class="cal-grid"><div class="cal-dow">' + DAYS.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' + h + '</div>';
  }

  /* ---------- 일정 글로 쓰기 ---------- */
  function span(e, s, t) {
    var d = function (x) { return +x.slice(5, 7) + '월 ' + +x.slice(8) + '일(' + DAYS[dow(x)] + ')'; };
    if (s === t) return d(s) + ' ' + (e.start_time ? timeLabel(e.start_time) + (e.end_time ? ' ~ ' + timeLabel(e.end_time) : '') : '하루 종일');
    return d(s) + (e.start_time ? ' ' + timeLabel(e.start_time) : '') + ' ~ ' + d(t) + (e.end_time ? ' ' + timeLabel(e.end_time) : '');
  }
  function repeatLabel(e) { return e.repeats ? REPEATS[e.repeats] + ' 반복' + (e.repeat_until ? ' (' + U.fmtDate(e.repeat_until) + '까지)' : '') : ''; }
  function rowHTML(x, i, d) {
    if (x.b) return '<div class="cal-row k-bday"><i></i><span class="cal-when">' + icon('cake') + '</span><span class="cal-what"><b>' + esc(x.b.name) + '님 생일</b>' + (x.b.mine ? '<small>생일 축하해요!</small>' : '') + '</span></div>';
    var e = x.e, when = x.s < x.t ? (d === x.s && e.start_time ? timeLabel(e.start_time) + '<br>부터' : d === x.t && e.end_time ? timeLabel(e.end_time) + '<br>까지' : (num(d) - num(x.s) + 1) + '일째') : e.start_time ? timeLabel(e.start_time) : '하루 종일';
    return '<button type="button" class="cal-row k-' + e.kind + '" data-i="' + i + '"><i></i><span class="cal-when">' + when + '</span><span class="cal-what"><b>' + esc(e.title) + '</b><small>' + [KINDS[e.kind], esc(e.place || ''), e.repeats ? REPEATS[e.repeats] : ''].filter(Boolean).join(' · ') + '</small></span>' + icon('chevron-right', 'lr-arrow') + '</button>';
  }

  /* ---------- 화면 ---------- */
  App.route('/calendar', async function (ctx) {
    var me = App.profile(), member = !!me && me.status === 'active', today = U.ymd(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(ctx.query.d || '') && str(num(ctx.query.d)) === ctx.query.d) seen = ctx.query.d;   // 홈의 작은 달력에서 누른 날짜
    var sel = seen || today, y = +sel.slice(0, 4), m = +sel.slice(5, 7), data = { events: [], birthdays: [] }, items = [], turn = 0;
    ctx.el.innerHTML = App.pageHead('둘러보기') + App.browseTabs('/calendar') +
      '<section class="container narrow cal">' + (member ? '<div data-mybday></div>' : App.isLoggedIn() ? App.pendingNotice() : App.needLogin('로그인하면 교회 일정과 성도 생일을 볼 수 있어요.')) +
        '<div class="cal-top"><button type="button" class="icon-btn" data-go="-1" aria-label="이전 달">' + icon('chevron-left') + '</button><h2 aria-live="polite"></h2><button type="button" class="icon-btn" data-go="1" aria-label="다음 달">' + icon('chevron-right') + '</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-today>오늘</button>' + (member ? '<button type="button" class="btn btn-sm btn-primary" data-new aria-label="일정 등록">' + icon('plus') + '<span>일정</span>등록</button>' : '') + '</div>' +
        '<div data-grid></div><div data-day></div><div data-month></div></section>';
    var q = function (s) { return ctx.el.querySelector(s); };

    function draw() {
      seen = sel;
      q('.cal-top h2').textContent = y + '년 ' + m + '월';
      q('[data-grid]').innerHTML = gridHTML(y, m, items, sel, today);
      U.$$('[data-d]', ctx.el).forEach(function (b) {
        b.onclick = function () { sel = b.dataset.d; if (+sel.slice(5, 7) !== m) { y = +sel.slice(0, 4); m = +sel.slice(5, 7); load(); } else draw(); var n = q('[data-d="' + sel + '"]'); if (n) n.focus({ preventScroll: true }); };
      });
      if (!member) return;
      var list = on(items, sel), bd = items.filter(function (x) { return x.b && +x.s.slice(5, 7) === m; });
      q('[data-day]').innerHTML = '<h3 class="sub-title">' + dayLabel(sel) + '</h3>' + (list.length ? '<div class="cal-list">' + list.map(function (x, i) { return rowHTML(x, i, sel); }).join('') + '</div>' : '<div class="empty sm">등록된 일정이 없어요.</div>');
      U.$$('[data-i]', ctx.el).forEach(function (b) { b.onclick = function () { detail(list[b.dataset.i]); }; });
      q('[data-month]').innerHTML = bd.length ? '<h3 class="sub-title">' + m + '월 생일 <span class="muted">' + bd.length + '</span></h3><div class="cal-bdays">' + bd.map(function (x) { return '<span>' + icon('cake') + '<b>' + esc(x.b.name) + '</b> ' + +x.s.slice(8) + '일</span>'; }).join('') + '</div>' : '';
    }
    async function load() {
      var first = ymd(y, m, 1), from = str(num(first) - 6), to = str(num(first) + 41), my = ++turn;
      items = member ? itemsOf(data, from, to) : []; draw();   // 이미 받아 둔 것으로 먼저 그림
      if (!member) return;
      try { var d = await App.api.calendar.range(from, to); if (my !== turn || !ctx.alive()) return; data = d; items = itemsOf(d, from, to); draw(); }
      catch (e) {
        if (my !== turn || !ctx.alive()) return;
        q('[data-day]').innerHTML = '<div class="empty sm"><p>' + esc(U.errMsg(e)) + '</p><button type="button" class="btn btn-sm btn-ghost" data-again>다시 시도</button></div>'; q('[data-again]').onclick = load;
      }
    }
    function go(n) {
      m += n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
      sel = today.slice(0, 7) === y + '-' + U.pad(m) ? today : ymd(y, m, 1); load();
    }
    function saved(o) { sel = o.starts_on; y = +sel.slice(0, 4); m = +sel.slice(5, 7); load(); }

    function detail(x) {
      var e = x.e;
      U.modal({
        title: e.title, leave: true,
        html: '<dl class="cal-info"><dt>' + icon('clock') + '</dt><dd>' + span(e, x.s, x.t) + (e.repeats ? '<small>' + repeatLabel(e) + '</small>' : '') + '</dd>' + (e.place ? '<dt>' + icon('map') + '</dt><dd>' + esc(e.place) + '</dd>' : '') + (e.memo ? '<dt>' + icon('edit') + '</dt><dd>' + text(e.memo) + '</dd>' : '') + '</dl>' +
          '<p class="muted small"><span class="cal-kind k-' + e.kind + '">' + KINDS[e.kind] + '</span>' + (e.author ? esc(e.author) + '님이 등록했어요' : '') + '</p>' +
          (e.can_edit ? '<div class="modal-actions"><button type="button" class="btn btn-ghost danger-text" data-del>삭제</button><button type="button" class="btn btn-primary" data-edit>수정</button></div>' : ''),
        onMount: function (root, close) {
          if (!e.can_edit) return;
          root.querySelector('[data-edit]').onclick = function () { close(); form(e); };
          root.querySelector('[data-del]').onclick = async function () {
            if (!(await U.confirm('"' + e.title + '" 일정을 지울까요?' + (e.repeats ? '\n반복되는 날짜가 모두 함께 지워져요.' : ''), '삭제', true))) return;
            try { await App.api.calendar.remove(e.id); close(); U.toast('일정을 지웠어요.'); load(); } catch (err) { U.toast(U.errMsg(err), 'error'); }
          };
        }
      });
    }

    function form(e) {
      var o = e || { kind: 'meet', starts_on: sel, ends_on: sel, start_time: '14:00', end_time: '', repeats: null };
      U.modal({
        title: e ? '일정 수정' : '일정 등록', leave: true,
        html: '<form class="form ev-form" novalidate><label class="field"><span>제목 <em>*</em></span><input name="title" maxlength="80" value="' + esc(o.title || '') + '" placeholder="예: 청년부 모임"></label>' +
          '<div class="field"><span>종류</span><div class="chips" role="radiogroup" aria-label="종류">' + Object.keys(KINDS).map(function (k) { return '<label class="ev-kind k-' + k + '"><input type="radio" name="kind" value="' + k + '"' + (k === o.kind ? ' checked' : '') + '><span>' + KINDS[k] + '</span></label>'; }).join('') + '</div></div>' +
          '<label class="switch"><input type="checkbox" role="switch" name="all"' + (o.start_time ? '' : ' checked') + '><i></i><span>하루 종일</span></label>' +
          '<div class="field"><span>시작 <em>*</em></span><div class="ev-when"><input type="date" name="s" aria-label="시작 날짜" value="' + o.starts_on + '"><input type="time" name="st" aria-label="시작 시간" value="' + (o.start_time || '14:00') + '"></div></div>' +
          '<div class="field"><span>끝 <small class="muted" data-hint>(시간은 비워도 돼요)</small></span><div class="ev-when"><input type="date" name="t" aria-label="끝나는 날짜" value="' + o.ends_on + '"><input type="time" name="et" aria-label="끝나는 시간" value="' + (o.end_time || '') + '"></div></div>' +
          '<label class="field"><span>장소</span><input name="place" maxlength="100" value="' + esc(o.place || '') + '"></label>' +
          '<div class="field"><span>반복</span><div class="ev-when"><select name="rep" aria-label="반복"><option value="">반복 안 함</option>' + Object.keys(REPEATS).map(function (k) { return '<option value="' + k + '"' + (k === o.repeats ? ' selected' : '') + '>' + REPEATS[k] + '</option>'; }).join('') + '</select>' +
          '<label class="ev-until"><span>언제까지</span><input type="date" name="until" aria-label="반복 끝나는 날" value="' + (o.repeat_until || '') + '"></label></div><small class="muted" data-rep-hint></small></div>' +
          '<label class="field"><span>메모</span><textarea name="memo" rows="3" maxlength="2000">' + esc(o.memo || '') + '</textarea></label>' +
          '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary" type="submit">' + (e ? '저장' : '등록') + '</button></div></form>',
        onMount: function (root, close) {
          var f = root.querySelector('form'), days = num(o.ends_on) - num(o.starts_on);
          function show() {
            f.st.hidden = f.et.hidden = f.all.checked; f.querySelector('[data-hint]').hidden = f.all.checked;
            f.querySelector('.ev-until').hidden = !f.rep.value;
            f.querySelector('[data-rep-hint]').textContent = !f.rep.value ? '' : (f.until.value ? '' : '비워 두면 계속 반복해요. ') + (f.rep.value === 'month' && +f.s.value.slice(8) > 28 ? +f.s.value.slice(8) + '일이 없는 달은 건너뛰어요. ' : '') + (f.rep.value === 'year' && f.s.value.slice(5) === '02-29' ? '2월 29일이 없는 해는 건너뛰어요. ' : '') + (e ? '수정하면 반복되는 날짜가 모두 바뀌어요.' : '');
          }
          // 시작 날짜를 옮기면 끝 날짜도 같은 만큼 따라감
          f.s.onchange = function () { if (f.s.value) f.t.value = str(num(f.s.value) + days); show(); };
          f.t.onchange = function () { if (f.s.value && f.t.value) days = Math.max(0, num(f.t.value) - num(f.s.value)); };
          f.all.onchange = f.rep.onchange = f.until.onchange = show; show();
          f.onsubmit = async function (ev) {
            ev.preventDefault();
            var all = f.all.checked, v = {
              title: f.title.value.trim(), kind: f.kind.value, starts_on: f.s.value, ends_on: f.t.value || f.s.value, start_time: all ? null : f.st.value || null, end_time: all ? null : f.et.value || null,
              place: f.place.value.trim() || null, memo: f.memo.value.trim() || null, repeats: f.rep.value || null, repeat_until: f.rep.value && f.until.value || null
            }, bad = !v.title ? '제목을 적어 주세요.' : !v.starts_on ? '시작 날짜를 골라 주세요.' : v.ends_on < v.starts_on ? '끝나는 날짜가 시작보다 빨라요.' : num(v.ends_on) - num(v.starts_on) > 60 ? '한 일정은 60일까지 넣을 수 있어요.'
              : !all && !v.start_time ? '시작 시간을 고르거나 "하루 종일"을 켜 주세요.' : v.end_time && v.ends_on === v.starts_on && v.end_time <= v.start_time ? '끝나는 시간이 시작보다 빨라요.'
                : v.repeats && num(v.ends_on) - num(v.starts_on) >= (v.repeats === 'week' ? 7 : 28) ? '반복하기에는 일정이 너무 길어요.' : v.repeat_until && v.repeat_until < v.starts_on ? '반복이 끝나는 날이 시작보다 빨라요.' : '';
            if (bad) return U.toast(bad, 'error');
            if (e) v.id = e.id;
            var b = f.querySelector('[type=submit]'); U.busy(b, true);
            try { await App.api.calendar.save(v); close(); U.toast(e ? '일정을 고쳤어요.' : '일정을 등록했어요.'); if (ctx.alive()) saved(v); }
            catch (err) { U.toast(U.errMsg(err), 'error'); U.busy(b, false); }
          };
        }
      });
    }

    // 아직 생일을 등록하지 않은 성도에게
    function askBday() {
      var box = q('[data-mybday]'), later = false; try { later = localStorage.getItem('into_bday_later') === '1'; } catch (e) { }
      if (!box || me.birthday || later) { if (box) box.innerHTML = ''; return; }
      box.innerHTML = '<div class="cal-ask">' + icon('cake') + '<span>내 생일을 등록하고 함께 축하해요</span><button type="button" class="btn btn-sm btn-primary" data-reg>생일 등록</button><button type="button" class="icon-btn" data-later aria-label="닫기">' + icon('close') + '</button></div>';
      box.querySelector('[data-later]').onclick = function () { try { localStorage.setItem('into_bday_later', '1'); } catch (e) { } box.innerHTML = ''; };
      box.querySelector('[data-reg]').onclick = function () {
        U.modal({
          title: '내 생일', leave: true,
          html: '<form class="form" novalidate>' + Calendar.bdayHTML(null, true, true) + '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary" type="submit">등록</button></div></form>',
          onMount: function (root, close) {
            var f = root.querySelector('form'); Calendar.bindBday(f);
            f.onsubmit = async function (ev) {
              ev.preventDefault(); var v = Calendar.readBday(f); if (!v) return U.toast('생일의 월과 일을 골라 주세요.', 'error');
              try { await App.api.profiles.updateMe({ birthday: v, birthday_open: f.birthday_open.checked }); App.session = await App.api.auth.current(); me = App.profile() || me; close(); U.toast('생일을 등록했어요.'); if (ctx.alive()) { askBday(); load(); } }
              catch (err) { U.toast(U.errMsg(err), 'error'); }
            };
          }
        });
      };
    }

    U.$$('[data-go]', ctx.el).forEach(function (b) { b.onclick = function () { go(+b.dataset.go); }; });
    q('[data-today]').onclick = function () { sel = today; y = +sel.slice(0, 4); m = +sel.slice(5, 7); load(); };
    if (member) { q('[data-new]').onclick = function () { form(null); }; askBday(); }
    // 옆으로 밀어서 달 넘기기
    var g = q('[data-grid]'), t0 = null;
    g.addEventListener('touchstart', function (e) { t0 = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
    g.addEventListener('touchend', function (e) {
      if (!t0) return; var dx = e.changedTouches[0].clientX - t0[0], dy = e.changedTouches[0].clientY - t0[1]; t0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    });
    await load();
  }, { title: '달력' });

  /* ---------- 홈의 작은 달력: 이번 달(일정 있는 날에 점)과 다가오는 일정. 승인된 성도에게만 ---------- */
  function miniHTML(items, today) {
    var y = +today.slice(0, 4), m = +today.slice(5, 7), h = '';
    for (var d = 1; d <= lastDay(y, m); d++) {
      var s = ymd(y, m, d), list = on(items, s), kinds = list.map(function (x) { return x.b ? 'bday' : x.e.kind; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).slice(0, 3), w = dow(s);
      h += '<a href="#/calendar?d=' + s + '" class="' + (w === 0 ? 'sun' : w === 6 ? 'sat' : '') + (s === today ? ' today' : s < today ? ' past' : '') + '"' + (d === 1 ? ' style="grid-column:' + (w + 1) + '"' : '') + ' aria-label="' + dayLabel(s) + (s === today ? ', 오늘' : '') + (list.length ? ', ' + list.length + '개' : '') + '"><b>' + d + '</b><i>' + kinds.map(function (k) { return '<u class="k-' + k + '"></u>'; }).join('') + '</i></a>';
    }
    return DAYS.map(function (x) { return '<span>' + x + '</span>'; }).join('') + h;
  }
  function nextHTML(items, today) {
    var tomorrow = str(num(today) + 1), short = function (s) { return +s.slice(5, 7) + '.' + +s.slice(8) + ' (' + DAYS[dow(s)] + ')'; };
    // 매주 하는 예배가 목록을 다 차지하지 않게 반복 일정은 가장 가까운 한 번만
    var ids = {}, list = items.filter(function (x) { if (x.t < today || x.e && ids[x.e.id]) return false; if (x.e) ids[x.e.id] = 1; return true; }).slice(0, 5);
    if (!list.length) return '<div class="hc-none">다가오는 일정이 없어요</div>';
    return list.map(function (x) {
      var s = x.s < today ? today : x.s, side = x.b ? '생일' : x.s < x.t ? '~ ' + short(x.t) : x.e.start_time ? timeLabel(x.e.start_time) : '하루 종일';
      return '<a class="hc-row k-' + (x.b ? 'bday' : x.e.kind) + '" href="#/calendar?d=' + s + '"><span class="hc-d">' + (s === today ? '오늘' : s === tomorrow ? '내일' : short(s)) + '</span><u></u><b>' + (x.b ? esc(x.b.name) + '님' : esc(x.e.title)) + '</b><small>' + side + '</small></a>';
    }).join('');
  }
  function homeHTML() {
    var p = App.profile(); if (!p || p.status !== 'active') return '';
    var today = U.ymd(new Date());
    return '<section class="container home-cal"><div class="hc"><div class="hc-top"><h2>' + +today.slice(5, 7) + '월</h2><a href="#/calendar" class="more">달력 보기 ' + icon('chevron-right') + '</a></div><div class="hc-grid">' + miniHTML([], today) + '</div><div class="hc-next" aria-label="다가오는 일정"></div></div></section>';
  }
  async function mountHome(root, alive) {
    var box = root.querySelector('.hc'); if (!box) return;
    var today = U.ymd(new Date()), to = str(num(today) + 40), next = box.querySelector('.hc-next');
    try {
      var from = today.slice(0, 8) + '01', d = await App.api.calendar.range(from, to); if (!alive()) return;
      var items = itemsOf(d, from, to);
      box.querySelector('.hc-grid').innerHTML = miniHTML(items, today); next.innerHTML = nextHTML(items, today);
    } catch (e) { if (alive()) next.innerHTML = '<div class="hc-none">일정을 불러오지 못했어요</div>'; }
  }

  /* ---------- 생일 입력 칸 (회원가입 · MY · 달력에서 함께 씀) ---------- */
  window.Calendar = {
    homeHTML: homeHTML, mountHome: mountHome,
    bdayHTML: function (value, open, required) {
      var p = (value || '-').split('-'), opt = function (n, cur, u, word) { var h = '<option value="">' + word + '</option>'; for (var i = 1; i <= n; i++) h += '<option value="' + U.pad(i) + '"' + (U.pad(i) === cur ? ' selected' : '') + '>' + i + u + '</option>'; return h; };
      return '<div class="field"><span>생일' + (required ? ' <em>*</em>' : '') + '</span><div class="bday"><select name="bm" aria-label="태어난 달">' + opt(12, p[0], '월', '월') + '</select><select name="bd" aria-label="태어난 날">' + opt(31, p[1], '일', '일') + '</select></div></div>' +
        '<label class="check"><input type="checkbox" name="birthday_open"' + (open === false ? '' : ' checked') + '><span>성도들이 보는 달력에 내 생일 표시</span></label>';
    },
    // 고른 달에 없는 날(2월 30일 등)은 못 고르게
    bindBday: function (f) {
      function fit() { var n = f.bm.value ? lastDay(2024, +f.bm.value) : 31; U.$$('option', f.bd).forEach(function (o) { o.hidden = o.disabled = +o.value > n; }); if (+f.bd.value > n) f.bd.value = ''; }
      f.bm.onchange = fit; fit();
    },
    // 'MM-DD'. 둘 다 비었으면 null, 하나만 골랐으면 ''
    readBday: function (f) { return f.bm.value && f.bd.value ? f.bm.value + '-' + f.bd.value : f.bm.value || f.bd.value ? '' : null; },
    label: function (v) { return v ? +v.slice(0, 2) + '월 ' + +v.slice(3) + '일' : ''; }
  };
})();
