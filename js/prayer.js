/* =====================================================================
 * 기도제목 (이번 주 나눔 안) + 개인별 기도 알림
 *  - 내 기도제목 올리기, 예전에 쓴 내 기도제목 불러오기
 *  - 다른 분의 기도제목을 대신 추가하거나 고치기 (누가 적고 고쳤는지 함께 표시)
 *  - 기도 알림: 사람마다 받을 요일과 시각을 정함. 보내는 일은 서버 함수(push)가 10분마다 확인해서 함
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon, text = U.text;
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var Prayer = window.Prayer = {};

  function shift(week, days) { var d = U.toDate(week); d.setDate(d.getDate() + days); return U.ymd(d); }

  /* ---------- 기도했어요 · 응답받았어요 (이번 주 나눔과 기도나무에서 함께 씀) ---------- */
  Prayer.marksHTML = function (p) {
    if (!p.names) return '';
    var n = p.names.length;
    return '<div class="pr-marks"><div class="pm-btns"><button type="button" class="pm-pray' + (p.me ? ' on' : '') + '" data-mpray="' + esc(p.id) + '" aria-pressed="' + !!p.me + '">' + icon('check') + '기도했어요' + (n ? ' <b>' + n + '</b>' : '') + '</button>' +
      (p.answered_at ? (p.can_undo ? '<button type="button" class="pm-answer on" data-manswer="' + esc(p.id) + '" aria-pressed="true">응답받았어요</button>' : '<span class="pm-answer on">응답받았어요</span>') : '<button type="button" class="pm-answer" data-manswer="' + esc(p.id) + '" aria-pressed="false">응답받았어요</button>') + '</div>' +
      (n || p.answered_at ? '<p class="muted small">' + [n ? esc(p.names.slice(0, 5).join(', ')) + (n > 5 ? ' 외 ' + (n - 5) + '명이' : '님이') + ' 기도했어요' : '', p.answered_at ? U.fmtDate(p.answered_at) + ' 응답' + (p.answered_name && p.answered_name !== p.person_name ? ' (' + esc(p.answered_name) + '님이 표시)' : '') : ''].filter(Boolean).join(' · ') + '</p>' : '') + '</div>';
  };
  // 누르면 바로 바꾸고, 저장이 안 되면 되돌림. find(id) → 기도제목, onChange(기도제목)
  Prayer.bindMarks = function (root, find, onChange) {
    root.onclick = async function (e) {
      var b = e.target.closest('[data-mpray], [data-manswer]'); if (!b || !root.contains(b)) return;
      var pray = b.hasAttribute('data-mpray'), p = find(pray ? b.dataset.mpray : b.dataset.manswer), my = (App.profile() || {}).name || '나'; if (!p || p.saving) return;
      if (!pray && !(await U.confirm(p.answered_at ? '응답 표시를 지울까요?' : p.mine ? '이 기도가 응답됐나요? 나무에 열매가 맺혀요.' : p.person_name + '님의 기도가 응답됐나요? 내 이름과 함께 표시돼요.', p.answered_at ? '지우기' : '응답됐어요', !!p.answered_at))) return;
      var old = { names: p.names, me: p.me, answered_at: p.answered_at, answered_name: p.answered_name, can_undo: p.can_undo }, on = pray ? !p.me : !p.answered_at;
      if (pray) { p.me = on; var i = p.names.lastIndexOf(my); p.names = on ? p.names.concat(my) : p.names.filter(function (_, k) { return k !== i; }); }
      else { p.answered_at = on ? new Date().toISOString() : null; p.answered_name = on ? my : null; p.can_undo = on; }
      p.saving = true; onChange(p);
      try { await App.api.prayers[pray ? 'pray' : 'answer'](p.id, on); if (pray && on) Routine.auto('pray'); if (!pray && on) U.toast('응답을 함께 기뻐해요. 나무에 열매가 맺혔어요.'); }
      catch (err) { Object.assign(p, old); onChange(p); U.toast(U.errMsg(err), 'error'); }
      p.saving = false;
    };
  };

  /* ---------- 목록 ---------- */
  function meta(p) {
    return [U.fmtRel(p.created_at),
      p.created_name && p.created_name !== p.person_name ? p.created_name + '님이 적음' : '',
      p.edited_name ? p.edited_name + '님이 고침' : p.updated_at !== p.created_at ? '수정됨' : ''].filter(Boolean).join(' · ');
  }
  // 한 사람의 기도제목은 한 카드에 모음
  function listHTML(list) {
    var groups = [], by = {};
    list.forEach(function (p) {
      var k = p.user_id || 'n:' + p.person_name;
      if (!by[k]) groups.push(by[k] = { name: p.person_name, mine: p.mine, items: [] });
      by[k].items.push(p);
    });
    return groups.map(function (g) {
      return '<div class="answer prayer"><div class="a-head"><span class="a-avatar">' + esc(g.name.slice(0, 1)) + '</span><span class="a-who">' + esc(g.name) + (g.mine ? ' <small class="chip">나</small>' : '') + '</span>' +
        '<span class="a-tools"><button type="button" data-padd="' + esc(g.mine ? '' : g.name) + '">' + icon('plus') + '추가</button></span></div>' +
        g.items.map(function (p) {
          return '<div class="pr-item"><div class="a-body">' + text(p.body) + '</div><div class="a-foot"><span class="muted small">' + esc(meta(p)) + '</span>' +
            '<span class="a-tools"><button type="button" data-pedit="' + p.id + '">수정</button>' + (p.can_delete ? '<button type="button" data-pdel="' + p.id + '">삭제</button>' : '') + '</span></div><div data-marks="' + p.id + '">' + Prayer.marksHTML(p) + '</div></div>';
        }).join('') + '</div>';
    }).join('');
  }

  function edit(p, done) {
    U.modal({
      title: p.person_name + (p.mine ? '님(나)' : '님') + '의 기도제목', leave: true,
      html: '<form class="form"><textarea name="body" rows="6" maxlength="1000" aria-label="기도제목">' + esc(p.body) + '</textarea>' +
        (p.mine ? '' : '<p class="muted small">고치면 내 이름이 함께 표시돼요.</p>') +
        '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary" type="submit">저장</button></div></form>',
      onMount: function (root, close) {
        var f = root.querySelector('form');
        f.onsubmit = async function (e) {
          e.preventDefault();
          var body = f.body.value.trim(), b = f.querySelector('[type=submit]');
          if (!body) return U.toast('내용을 입력해 주세요.', 'error');
          U.busy(b, true);
          try { await App.api.prayers.save({ id: p.id, body: body, updated_at: p.updated_at }); close(); U.toast('수정했어요.'); done(); }
          catch (err) { U.toast(U.errMsg(err), 'error'); U.busy(b, false); if (err.code === 'changed') { close(); done(); } }
        };
      }
    });
  }

  // 예전에 쓴 내 기도제목 고르기 → 고른 글 목록 (취소하면 null)
  async function pickOld(now) {
    var seen = {}; now.forEach(function (p) { if (p.mine) seen[p.body] = 1; });
    var list = (await App.api.prayers.listMine()).filter(function (p) { if (seen[p.body]) return false; seen[p.body] = 1; return true; });
    if (!list.length) { U.toast('불러올 예전 기도제목이 없어요.'); return null; }
    return U.modal({
      title: '내 예전 기도제목', leave: true,
      html: '<form class="form"><div class="pr-old">' + list.map(function (p, i) {
        return '<label class="check"><input type="checkbox" value="' + i + '"><span><small class="muted">' + esc(U.weekLabel(p.week_of)) + '</small>' + text(p.body) + '</span></label>';
      }).join('') + '</div><div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary" type="submit">불러오기</button></div></form>',
      onMount: function (root, close) {
        root.querySelector('form').onsubmit = function (e) {
          e.preventDefault();
          var on = U.$$('input:checked', root).map(function (x) { return list[+x.value].body; });
          if (!on.length) return U.toast('불러올 기도제목을 골라 주세요.', 'error');
          close(on);
        };
      }
    });
  }

  // opt: { week: 주일 날짜, prev: 그 전 주일 것도 아래에 보여 줄지, onCount(n) }
  Prayer.mount = async function (el, opt) {
    el.innerHTML = '<div data-remind></div>' +
      '<form class="card answer-form pray-form"><div class="chips"><button type="button" class="chip-btn on" data-who="me">내 기도제목</button><button type="button" class="chip-btn" data-who="other">다른 분</button></div>' +
        '<input name="person" maxlength="30" placeholder="누구의 기도제목인가요? (이름)" aria-label="이름" list="pr-names" autocomplete="off" hidden><datalist id="pr-names"></datalist>' +
        '<textarea name="body" rows="3" maxlength="1000" placeholder="함께 기도할 제목을 적어 주세요." aria-label="기도제목"></textarea>' +
        '<div class="af-bar"><button type="button" class="btn btn-sm btn-ghost" data-old>' + icon('refresh') + '예전 것 불러오기</button><button class="btn btn-primary btn-sm" type="submit">' + icon('send') + '올리기</button></div></form>' +
      '<div data-list><div class="loading"><span class="spinner"></span></div></div>';
    Prayer.mountRemind(el.querySelector('[data-remind]'));
    var f = el.querySelector('form'), box = el.querySelector('[data-list]'), now = [], old = [];

    function who(other, name) {
      U.$$('[data-who]', f).forEach(function (b) { b.classList.toggle('on', (b.dataset.who === 'other') === other); });
      f.person.hidden = !other; f.querySelector('[data-old]').hidden = other;
      if (name !== undefined) f.person.value = name;
    }
    U.$$('[data-who]', f).forEach(function (b) { b.onclick = function () { who(b.dataset.who === 'other'); (b.dataset.who === 'other' ? f.person : f.body).focus(); }; });
    f.querySelector('[data-old]').onclick = async function () {
      try { var r = await pickOld(now); if (r) { f.body.value = [f.body.value.trim()].concat(r).filter(Boolean).join('\n').slice(0, 1000); f.body.focus(); } }
      catch (e) { U.toast(U.errMsg(e), 'error'); }
    };
    f.onsubmit = async function (e) {
      e.preventDefault();
      var other = !f.person.hidden, name = f.person.value.trim(), body = f.body.value.trim(), b = f.querySelector('[type=submit]');
      if (other && !name) { f.person.focus(); return U.toast('누구의 기도제목인지 이름을 적어 주세요.', 'error'); }
      if (!body) { f.body.focus(); return U.toast('기도제목을 적어 주세요.', 'error'); }
      U.busy(b, true);
      try { await App.api.prayers.save({ week_of: opt.week, body: body, person_name: other ? name : null }); f.reset(); who(false); U.toast('기도제목을 올렸어요. 함께 기도할게요.'); await load(); }
      catch (err) { U.toast(U.errMsg(err), 'error'); }
      U.busy(b, false);
    };

    async function load() {
      try {
        var r = await Promise.all([App.api.prayers.list(opt.week), opt.prev ? App.api.prayers.list(shift(opt.week, -7)) : []]);
        now = r[0]; old = r[1];
      } catch (e) {
        box.innerHTML = '<div class="empty sm"><p>' + esc(U.errMsg(e)) + '</p><button type="button" class="btn btn-sm btn-ghost" data-again>다시 시도</button></div>';
        box.querySelector('[data-again]').onclick = load; return;
      }
      try { // 기도·응답 표시를 못 불러와도 기도제목은 보이게
        var marks = {}; (await App.api.prayers.marks(opt.prev ? [opt.week, shift(opt.week, -7)] : [opt.week])).forEach(function (m) { marks[m.id] = m; });
        now.concat(old).forEach(function (p) { Object.assign(p, { names: [], me: false, answered_at: null }, marks[p.id]); });
      } catch (e) { console.warn(e); }
      if (opt.onCount) opt.onCount(now.length);
      box.innerHTML = '<div class="answers-head"><h3>' + esc(U.weekLabel(opt.week)) + ' 기도제목 <span class="muted">' + now.length + '</span></h3></div>' +
        (now.length ? '<div class="answers">' + listHTML(now) + '</div>' : '<div class="empty sm">아직 기도제목이 없어요. 첫 기도제목을 나눠 주세요.</div>') +
        (old.length ? '<div class="answers-head"><h3>' + esc(U.weekLabel(shift(opt.week, -7))) + ' 기도제목 <span class="muted">' + old.length + '</span></h3></div><div class="answers">' + listHTML(old) + '</div>' : '');
      var all = now.concat(old), names = {};
      all.forEach(function (p) { if (!p.mine) names[p.person_name] = 1; });
      f.querySelector('datalist').innerHTML = Object.keys(names).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
      var find = function (id) { return all.filter(function (p) { return String(p.id) === id; })[0]; };
      Prayer.bindMarks(box, find, function (p) { var m = box.querySelector('[data-marks="' + CSS.escape(String(p.id)) + '"]'); if (m) m.innerHTML = Prayer.marksHTML(p); });
      U.$$('[data-padd]', box).forEach(function (b) {
        b.onclick = function () { who(!!b.dataset.padd, b.dataset.padd); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(function () { f.body.focus(); }, 350); };
      });
      U.$$('[data-pedit]', box).forEach(function (b) { b.onclick = function () { edit(find(b.dataset.pedit), load); }; });
      U.$$('[data-pdel]', box).forEach(function (b) {
        b.onclick = async function () {
          if (!(await U.confirm('이 기도제목을 삭제할까요?', '삭제', true))) return;
          try { await App.api.prayers.remove(find(b.dataset.pdel).id); U.toast('삭제했어요.'); load(); } catch (e) { U.toast(U.errMsg(e), 'error'); }
        };
      });
    }
    await load();
  };

  /* ---------- 기도 알림 ---------- */
  function timeLabel(t) { var h = +t.slice(0, 2), m = +t.slice(3, 5); return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + '시' + (m ? ' ' + m + '분' : ''); }
  function daysLabel(d) {
    var s = d.slice().sort().join('');
    return s === '0123456' ? '매일' : s === '12345' ? '평일' : s === '06' ? '주말' : '매주 ' + d.slice().sort(function (a, b) { return (a || 7) - (b || 7); }).map(function (x) { return DAYS[x]; }).join('·');
  }
  function when(r) { return daysLabel(r.days) + ' ' + timeLabel(r.at_time); }

  Prayer.mountRemind = async function (el) {
    if (!el) return;
    var r, st = 'unsupported'; try { r = await App.api.prayers.reminder(); } catch (e) { console.warn(e); el.innerHTML = ''; return; }
    try { st = await Push.state(); } catch (e) { }
    var on = r && r.enabled;
    el.innerHTML = '<div class="push-card">' + icon('clock') + '<div><b>기도 알림</b><span>' + (on ? esc(when(r)) + (st === 'on' ? '에 알려 드려요' : ' · 이 기기는 알림이 꺼져 있어요') : '원하는 요일과 시간에 알려 드려요') + '</span></div><button type="button" class="btn btn-sm ' + (on ? 'btn-ghost' : 'btn-primary') + '">' + (on ? '변경' : '설정') + '</button></div>';
    el.querySelector('button').onclick = async function () { await settings(r); Prayer.mountRemind(el); };
  };

  async function settings(r) {
    var st; try { st = await Push.state(); } catch (e) { st = 'unsupported'; }
    var days = r ? r.days.slice() : [0, 1, 2, 3, 4, 5, 6], t = r ? r.at_time : '07:00';
    var opts = function (n, step, cur, f) { var o = ''; for (var i = 0; i < n; i += step) o += '<option value="' + U.pad(i) + '"' + (i === cur ? ' selected' : '') + '>' + f(i) + '</option>'; return o; };
    return U.modal({
      title: '기도 알림', leave: true,
      html: '<form class="form"><label class="switch"><input type="checkbox" role="switch" name="on"' + (!r || r.enabled ? ' checked' : '') + '><i></i><span>기도 알림 받기</span></label>' +
        '<div data-opts><div class="field"><span>요일</span><div class="pr-days">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) { return '<button type="button" class="chip-btn" data-day="' + d + '">' + DAYS[d] + '</button>'; }).join('') + '</div></div>' +
        '<div class="field"><span>시간</span><div class="pr-time"><select name="h" aria-label="시">' + opts(24, 1, +t.slice(0, 2), function (i) { return (i < 12 ? '오전 ' : '오후 ') + (i % 12 || 12) + '시'; }) + '</select><select name="m" aria-label="분">' + opts(60, 10, +t.slice(3, 5), function (i) { return U.pad(i) + '분'; }) + '</select></div></div>' +
        (st === 'on' || st === 'off' ? '' : '<p class="muted small">시간은 지금 정해 둘 수 있어요. 이 기기에서 알림을 받으려면 아래를 확인해 주세요.</p><div data-push></div>') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary" type="submit">저장</button></div></form>',
      onMount: function (root, close) {
        var f = root.querySelector('form'), box = root.querySelector('[data-opts]');
        Push.mount(root.querySelector('[data-push]'));
        function draw() {
          box.hidden = !f.on.checked;
          U.$$('[data-day]', f).forEach(function (b) { var on = days.indexOf(+b.dataset.day) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        }
        U.$$('[data-day]', f).forEach(function (b) { b.onclick = function () { var d = +b.dataset.day; days = days.indexOf(d) >= 0 ? days.filter(function (x) { return x !== d; }) : days.concat(d); draw(); }; });
        f.on.onchange = draw; draw();
        f.onsubmit = async function (e) {
          e.preventDefault();
          if (f.on.checked && !days.length) return U.toast('요일을 하나 이상 골라 주세요.', 'error');
          var b = f.querySelector('[type=submit]'), v = { enabled: f.on.checked, days: days.length ? days : [0, 1, 2, 3, 4, 5, 6], at_time: f.h.value + ':' + f.m.value }, warn = '';
          U.busy(b, true);
          // 휴대폰 권한 창은 버튼을 누른 순간에만 뜨므로 저장보다 먼저
          if (v.enabled && st === 'off') { try { await Push.enable(); st = 'on'; } catch (err) { warn = U.errMsg(err); } }
          try {
            await App.api.prayers.saveReminder(v);
            await Push.sync();
            close(); U.toast(!v.enabled ? '기도 알림을 껐어요.' : st === 'on' ? when(v) + '에 알려 드릴게요.' : '시간은 저장했어요. ' + (warn || '이 기기는 아직 알림을 받을 수 없어요.'), warn ? 'error' : undefined);
          } catch (err) { U.toast(U.errMsg(err), 'error'); U.busy(b, false); }
        };
      }
    });
  }
})();
