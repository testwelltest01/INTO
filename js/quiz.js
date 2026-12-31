/* =====================================================================
 * 설교 퀴즈 (나눔지마다 하나)
 *  - 성도: 나눔지 아래에서 풀고, 한 번 내면 바로 정답과 해설을 봄. 맞힌 문제마다 게임 포인트 1점
 *  - 정답과 해설은 답을 낸 뒤에만 DB 에서 내려옴. 다른 성도에게는 푼 사람 수만 보임
 *  - 관리자: 나눔지 편집 화면에서 직접 쓰거나, 정해진 형식의 글을 붙여 넣음 (Quiz.parse)
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon, text = U.text, OX = ['O', 'X'], MAX = 10;
  var Quiz = window.Quiz = {};
  var drafts = {}; // 아직 내지 않은 답 (앱을 켜 둔 동안만). 나눔을 올려 화면이 새로 그려져도 남음

  /* ---------- 풀기 ---------- */
  // 나눔지와 함께 부름. 퀴즈를 못 불러와도 나눔지는 보이게, 오류는 { error } 로 돌려줌
  Quiz.load = async function (id) { try { return await App.api.quiz.get(id); } catch (e) { return { error: e }; } };

  // d: Quiz.load 의 결과 (퀴즈가 없으면 null)
  Quiz.mount = function (el, id, d, alive) {
    var key = (App.profile() || {}).id + '|' + id;
    function head(sub) { return '<div class="qz-head"><h3 tabindex="-1">설교 퀴즈</h3><span class="muted small">' + sub + '</span></div>'; }

    function draw() {
      if (!d) { el.innerHTML = ''; return; }
      if (d.error) {
        el.innerHTML = App.isMember() ? '<section class="card qz">' + head('') + '<p class="muted small">퀴즈를 불러오지 못했어요. ' + esc(U.errMsg(d.error)) + ' <button type="button" class="rt-again">다시 시도</button></p></section>' : '';
        var again = el.querySelector('button'); if (again) again.onclick = async function () { again.disabled = true; d = await Quiz.load(id); if (alive()) draw(); };
        return;
      }
      var n = d.count + '문제' + (d.people ? ' · ' + d.people + '명이 풀었어요' : '');
      if (!d.items) {
        el.innerHTML = '<section class="card qz">' + head(n) + '<p class="muted small">' + (App.isLoggedIn() ? '승인된 성도가 풀 수 있어요.' : '로그인한 성도가 풀 수 있어요. <a href="#/login?next=' + encodeURIComponent(App.currentPath()) + '">로그인</a>') + '</p></section>';
        return;
      }
      if (d.done) return result(n);
      var mine = drafts[key] = drafts[key] || {};
      el.innerHTML = '<form class="card qz">' + head(n) + '<ol class="qz-list">' + d.items.map(function (x, i) {
        return '<li><fieldset><legend><i>' + (i + 1) + '</i>' + text(x.q) + '</legend><div class="qz-opts' + (x.type === 'ox' ? ' ox' : '') + '">' + x.options.map(function (o, j) {
          return '<label><input type="radio" name="q' + i + '" value="' + j + '"' + (mine[i] === j ? ' checked' : '') + '><span>' + esc(o) + '</span></label>';
        }).join('') + '</div></fieldset></li>';
      }).join('') + '</ol><button class="btn btn-primary btn-block" type="submit"' + (d.open ? '' : ' disabled') + '>답 내기</button>' +
        '<p class="muted small qz-tip">' + (d.open ? '한 번 내면 바꿀 수 없어요. 맞힌 문제마다 게임 포인트 1점을 받아요.' : '미리 보기예요. 나눔지가 공개되면 풀 수 있어요.') + '</p></form>';
      var f = el.querySelector('form');
      f.onchange = function (e) { mine[+e.target.name.slice(1)] = +e.target.value; };
      f.onsubmit = async function (e) {
        e.preventDefault();
        var picks = d.items.map(function (x, i) { return mine[i]; }), left = picks.indexOf(undefined), b = f.querySelector('[type=submit]');
        if (left >= 0) { f['q' + left][0].focus(); f.querySelectorAll('li')[left].scrollIntoView({ block: 'center', behavior: 'smooth' }); return U.toast((left + 1) + '번 문제의 답을 골라 주세요.', 'error'); }
        U.busy(b, true); f.classList.add('sent');
        try {
          var r = await App.api.quiz.submit(id, picks);
          delete drafts[key]; d = r;
          if (r.gained) U.toast('게임 포인트 ' + r.gained + '점을 받았어요.');
          if (alive()) { draw(); var h = el.querySelector('h3'); h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        } catch (err) { U.toast(U.errMsg(err), 'error'); U.busy(b, false); f.classList.remove('sent'); }
      };
    }
    function result(n) {
      el.innerHTML = '<section class="card qz">' + head(n) + '<p class="qz-score"><b>' + d.count + '문제 중 ' + d.score + '문제</b>를 맞혔어요' + (d.score === d.count ? '. 모두 맞혔어요!' : '') + '</p>' +
        '<ol class="qz-list">' + d.items.map(function (x, i) {
          var me = d.picks[i], ok = me === x.answer;
          return '<li><p class="qz-q"><i class="' + (ok ? 'ok" role="img" aria-label="맞음' : 'no" role="img" aria-label="틀림') + '">' + icon(ok ? 'check' : 'close') + '</i><span>' + (i + 1) + '. ' + text(x.q) + '</span></p><ul class="qz-opts' + (x.type === 'ox' ? ' ox' : '') + '">' + x.options.map(function (o, j) {
            return '<li class="' + (j === x.answer ? 'ok' : j === me ? 'no' : '') + '"><span>' + esc(o) + '</span>' + (j === x.answer ? '<small>' + (ok ? '정답 · 내 답' : '정답') + '</small>' : j === me ? '<small>내 답</small>' : '') + '</li>';
          }).join('') + '</ul>' + (x.note ? '<p class="qz-note">' + text(x.note) + '</p>' : '') + '</li>';
        }).join('') + '</ol></section>';
    }
    draw();
  };

  /* ---------- 붙여 넣은 글 읽기 ---------- */
  // 1. 문제 / ① 보기 / 정답: 2 / 해설: … → { items, skipped: 읽지 못한 줄 }
  var CIRC = '①②③④⑤⑥⑦⑧⑨⑩', O_ = '[OoＯ○◯⭕]', X_ = '[XxＸ×✕❌]';
  var R_ANS = /^\[?(?:정답|답|answer)\]?\s*(?:[:：=\-]|은\s|는\s|\s)\s*(.+)$/i, R_NOTE = /^\[?(?:해설|설명|풀이|이유)\]?\s*(?:[:：=\-]|\s)\s*(.+)$/;
  var R_OX = new RegExp('\\s*[\\[(]\\s*' + O_ + '\\s*[/,|·]?\\s*' + X_ + '\\s*(?:퀴즈|문제)?\\s*[\\])]\\s*'), R_OXLINE = new RegExp('^\\(?\\s*' + O_ + '\\s*[/,|·]\\s*' + X_ + '\\s*\\)?$');
  function mark(s) { // 줄 앞의 번호: st 는 번호 모양 (같은 문제의 보기는 모양이 같아야 함)
    var m;
    if ((m = /^([①-⑩])\s*(.+)$/.exec(s))) return { st: 'c', n: CIRC.indexOf(m[1]) + 1, t: m[2] };
    if ((m = /^\((\d{1,2})\)\s*(.+)$/.exec(s))) return { st: 'p', n: +m[1], t: m[2] };
    if ((m = /^(\d{1,2})\)\s*(.+)$/.exec(s))) return { st: 'b', n: +m[1], t: m[2] };
    if ((m = /^(\d{1,2})\s*[.．](?!\d)\s*(.+)$/.exec(s))) return { st: 'd', n: +m[1], t: m[2] };
    if ((m = /^(\d{1,2})\s*번\s*(?:문제)?\s*[.):：]?\s*(.+)$/.exec(s))) return { st: 'n', n: +m[1], t: m[2] };
    if ((m = /^\(?([A-Ea-e])\s*[.)]\s*(.+)$/.exec(s))) return { st: 'l', n: 'abcde'.indexOf(m[1].toLowerCase()) + 1, t: m[2], opt: true };
    if ((m = /^\(?([가나다라마])\s*[.)]\s*(.+)$/.exec(s))) return { st: 'g', n: '가나다라마'.indexOf(m[1]) + 1, t: m[2], opt: true };
    return null;
  }
  Quiz.parse = function (src) {
    var items = [], skipped = [], cur = null, last = '';
    function open(t) { cur = { q: t, options: [], ans: '', note: '', st: '', ox: false }; items.push(cur); last = 'q'; }
    function option(m) { if (cur.options.length < 5) { cur.st = m.st; cur.options.push(m.t); } else skipped.push(m.t); last = 'o'; }
    function answer(v) {
      var p = v.split(/[\s,.(/|]*(?:해설|설명|풀이)\s*[:：]\s*/); cur.ans = p[0].trim(); last = 'a';
      if (p[1]) { cur.note = p.slice(1).join(' ').replace(/\)$/, ''); last = 'n'; }
    }
    String(src || '').split(/\r?\n/).forEach(function (raw) {
      var s = raw.replace(/\*\*|__|`/g, '').replace(/^[\s>#]+/, '').trim(), m;
      if (!s || /^[-=_*~·\s]{3,}$/.test(s)) { if (last !== 'q' || (cur && cur.q)) last = ''; return; }
      var b = /^[-•*·]\s+(.+)$/.exec(s); if (b) { s = b[1]; if (cur && cur.q && !cur.ans && !mark(s) && !R_ANS.test(s) && !R_NOTE.test(s) && (!cur.options.length || cur.st === 'u')) return option({ st: 'u', t: s }); }
      if (cur && (m = R_ANS.exec(s))) return answer(m[1]);
      if (cur && (m = R_NOTE.exec(s))) { cur.note = m[1]; last = 'n'; return; }
      if (cur && R_OXLINE.test(s)) { cur.ox = true; last = 'o'; return; }
      if ((m = /^\[?(?:문제|퀴즈|Q)\s*\.?\s*(\d{1,2})\s*번?\s*\]?\s*[.):：]?\s*(.*)$/i.exec(s))) return open(m[2]);
      if (cur && s[0] === '①') return s.split(/(?=[①-⑩])/).forEach(function (t) { var o = mark(t.trim()); if (o) option(o); });
      if ((m = mark(s))) {
        var isOpt = cur && cur.q && !cur.ans && (cur.options.length ? m.st === cur.st && m.n === cur.options.length + 1 : m.n === 1);
        if (isOpt) return option(m);
        if (!m.opt && m.st !== 'c') return open(m.t);
      }
      if (last === 'q') cur.q = (cur.q + ' ' + s).trim();
      else if (last === 'n') cur.note += '\n' + s;
      else skipped.push(s);
    });
    items = items.filter(function (x) { return x.q || x.options.length; });
    items.splice(MAX).forEach(function (x) { skipped.push(x.q); });
    return { skipped: skipped, items: items.map(function (x) {
      var q = x.q.replace(/^[\[(]\s*(?:객관식|선택형|사지선다)\s*[\])]\s*/, ''), a = x.ans.replace(/^[\[("'“‘]+/, '').trim(), i = null, m;
      if (R_OX.test(q)) { q = q.replace(R_OX, ' ').trim(); x.ox = true; }
      var yes = new RegExp('^(?:' + O_ + '(?![A-Za-z가-힣])|참|맞|그렇|예$|네$)').test(a), no = new RegExp('^(?:' + X_ + '(?![A-Za-z가-힣])|거짓|틀|아니)').test(a);
      var ox = x.options.length === 2 && new RegExp('^' + O_).test(x.options[0]) && new RegExp('^' + X_).test(x.options[1]);
      if (ox || (!x.options.length && (x.ox || yes || no))) {
        if (ox && !yes && !no) { m = /^([①②12])/.exec(a); if (m) { yes = /[①1]/.test(m[1]); no = !yes; } }
        return { type: 'ox', q: q, options: OX.slice(), answer: yes ? 0 : no ? 1 : null, note: x.note };
      }
      if ((m = /^([①-⑩])/.exec(a))) i = CIRC.indexOf(m[1]);
      else if ((m = /^(\d)(?=$|[\s.,)]|번)(?!.*[①-⑩])/.exec(a))) i = m[1] - 1;
      else if ((m = /^([A-Ea-e])(?=$|[\s.,)])/.exec(a))) i = 'abcde'.indexOf(m[1].toLowerCase());
      else if (x.st === 'g' && (m = /^([가나다라마])(?=$|[\s.,)])/.exec(a))) i = '가나다라마'.indexOf(m[1]);
      else { i = x.options.indexOf(a.replace(/["'”’)\]]+$/, '')); }
      return { type: 'choice', q: q, options: x.options.length ? x.options : ['', '', '', ''], answer: i !== null && i >= 0 && i < x.options.length ? i : null, note: x.note };
    }) };
  };

  // 챗GPT 등에 붙여 넣을 요청문. s: 지금 적어 둔 나눔지 내용
  Quiz.request = function (s) {
    var parts = [['설교 제목', s.title], ['본문 말씀', s.scripture], ['본문 내용', s.scripture_text], ['말씀 요약', s.body]].filter(function (p) { return (p[1] || '').trim(); }).map(function (p) { return '[' + p[0] + ']\n' + p[1].trim(); });
    if (!(s.body || '').trim()) parts.push('[설교 내용]\n(여기에 설교 원고나 요약을 붙여 주세요)');
    return '아래 설교 내용으로 교회 성도들이 함께 풀 퀴즈를 만들어 주세요.\n' +
      '- 3~5문제. 객관식(보기 4개)과 O/X를 섞어 주세요.\n- 아래에 적힌 내용에서만 내고, 정답은 하나로 분명하게 해 주세요.\n- 해설은 한두 문장으로 써 주세요.\n- 다른 말은 덧붙이지 말고 아래 형식 그대로 적어 주세요.\n\n' +
      '1. 문제\n① 보기\n② 보기\n③ 보기\n④ 보기\n정답: 2\n해설: 설명\n\n2. 문제 (O/X)\n정답: O\n해설: 설명\n\n----------\n' + parts.join('\n\n');
  };

  /* ---------- 편집 (관리자) ---------- */
  function blank() { return { type: 'choice', q: '', options: ['', '', '', ''], answer: null, note: '' }; }
  // 저장할 모양으로 정리. 비워 둔 문제와 보기는 뺌 → { items } 또는 { error }
  Quiz.clean = function (st) {
    var out = [], error = '';
    st.items.forEach(function (x, i) {
      if (error) return;
      var q = x.q.trim(), note = x.note.trim(), o = [], a = null;
      if (x.type === 'ox') { o = OX.slice(); a = x.answer; }
      else x.options.forEach(function (t, j) { t = t.trim(); if (!t && !st.solved) return; if (x.answer === j) a = o.length; o.push(t); });
      if (!st.solved && !q && !note && (x.type === 'ox' ? a === null : !o.length)) return;
      var p = (i + 1) + '번 퀴즈';
      error = !q ? p + '의 문제를 적어 주세요.' : q.length > 300 ? p + '의 문제가 너무 길어요. (300자까지)' : o.length < 2 ? p + '의 보기를 2개 넘게 적어 주세요.' : o.indexOf('') >= 0 ? p + '의 빈 보기를 채워 주세요.' :
        o.some(function (t) { return t.length > 200; }) ? p + '의 보기가 너무 길어요. (200자까지)' : note.length > 1000 ? p + '의 해설이 너무 길어요. (1000자까지)' : a === null ? p + '의 정답을 골라 주세요.' : '';
      out.push({ type: x.type, q: q, options: o, answer: a, note: note });
    });
    return error ? { error: error } : { items: out };
  };
  // st: { items, people, solved, right }. 적는 대로 st 에 바로 담음. sheet(): 요청문에 넣을 나눔지 내용
  Quiz.editor = function (el, st, sheet) {
    function draw(focus) {
      var lock = st.solved;
      el.innerHTML = (lock ? '<p class="callout small">' + st.people + '명이 풀었어요. 문제 수와 보기 수는 바꿀 수 없어요. 정답을 고치면 점수는 다시 계산되고, 이미 준 포인트는 그대로예요.</p>' : '') +
        (st.skipped && st.skipped.length ? '<div class="callout small"><b>읽지 못한 줄이 있어요. 필요한 내용이면 직접 적어 주세요.</b><ul>' + st.skipped.slice(0, 8).map(function (t) { return '<li>' + esc(t.length > 80 ? t.slice(0, 80) + '…' : t) + '</li>'; }).join('') + (st.skipped.length > 8 ? '<li>외 ' + (st.skipped.length - 8) + '줄</li>' : '') + '</ul></div>' : '') +
        st.items.map(function (x, i) {
          var ox = x.type === 'ox', right = lock && st.people ? '<small class="muted">맞힌 사람 ' + (st.right[i] || 0) + '/' + st.people + '명</small>' : '';
          return '<div class="qz-edit" data-i="' + i + '"><div class="qz-edit-head"><span class="qn">' + (i + 1) + '</span><div class="seg">' + [['choice', '객관식'], ['ox', 'OX']].map(function (t) {
            return '<label><input type="radio" name="qz-t' + i + '" value="' + t[0] + '"' + (x.type === t[0] ? ' checked' : '') + (lock ? ' disabled' : '') + '><span>' + t[1] + '</span></label>';
          }).join('') + '</div>' + right + (lock ? '' : '<button type="button" class="icon-btn danger-text" data-rm aria-label="' + (i + 1) + '번 퀴즈 삭제">' + icon('trash') + '</button>') + '</div>' +
            '<textarea rows="2" maxlength="300" data-q placeholder="문제를 적어 주세요" aria-label="' + (i + 1) + '번 문제">' + esc(x.q) + '</textarea>' +
            '<p class="muted small">정답인 보기의 동그라미를 눌러 주세요.' + (x.answer === null && (x.q || ox) ? ' <b class="danger-text">정답이 아직 없어요.</b>' : '') + '</p>' +
            '<div class="qz-edit-opts' + (ox ? ' ox' : '') + '">' + x.options.map(function (o, j) {
              return '<div><label><input type="radio" name="qz-a' + i + '" value="' + j + '"' + (x.answer === j ? ' checked' : '') + ' aria-label="보기 ' + (j + 1) + '번이 정답"><span></span>' + (ox ? '<b>' + o + '</b>' : '') + '</label>' +
                (ox ? '' : '<input maxlength="200" data-o="' + j + '" value="' + esc(o) + '" placeholder="보기 ' + (j + 1) + '" aria-label="보기 ' + (j + 1) + '">' + (lock || x.options.length < 3 ? '' : '<button type="button" class="icon-btn" data-orm="' + j + '" aria-label="보기 ' + (j + 1) + ' 빼기">' + icon('close') + '</button>')) + '</div>';
            }).join('') + '</div>' + (ox || lock || x.options.length > 4 ? '' : '<button type="button" class="link-btn" data-oadd>' + icon('plus') + '보기 추가</button>') +
            '<textarea rows="2" maxlength="1000" data-n placeholder="해설 (답을 낸 뒤에 보여요. 비워 둬도 돼요)" aria-label="' + (i + 1) + '번 해설">' + esc(x.note) + '</textarea></div>';
        }).join('') +
        (lock ? '' : '<div class="qz-edit-tools">' + (st.items.length < MAX ? '<button type="button" class="btn btn-sm btn-ghost" data-add>' + icon('plus') + '문제 추가</button>' : '') +
          '<button type="button" class="btn btn-sm btn-ghost" data-paste>' + icon('letter') + '붙여넣기</button><button type="button" class="btn btn-sm btn-ghost" data-ask>' + icon('send') + '요청문 복사</button></div>' +
          '<small class="muted">나눔지가 공개되면 퀴즈도 함께 공개돼요. 챗GPT 등으로 만들려면 [요청문 복사]를 눌러 거기에 붙여 넣고, 나온 답을 [붙여넣기]에 넣어 주세요. 맞는 내용인지 꼭 확인해 주세요.</small>');
      if (focus) { var t = el.querySelector(focus); if (t) t.focus(); }
    }
    el.oninput = function (e) {
      var t = e.target, box = t.closest('[data-i]'), x = box && st.items[+box.dataset.i]; if (!x) return;
      if (t.dataset.q !== undefined) x.q = t.value; else if (t.dataset.n !== undefined) x.note = t.value; else if (t.dataset.o !== undefined) x.options[+t.dataset.o] = t.value;
    };
    el.onchange = function (e) {
      var t = e.target, box = t.closest('[data-i]'), i = box && +box.dataset.i, x = box && st.items[i]; if (!x || t.type !== 'radio') return;
      if (t.name === 'qz-a' + i) { x.answer = +t.value; var w = box.querySelector('b.danger-text'); if (w) w.remove(); return; }
      if (t.value === x.type) return;
      if (t.value === 'ox') { x.kept = x.options; x.options = OX.slice(); } else x.options = x.kept || blank().options; // 잘못 눌러도 적은 보기는 남음
      x.type = t.value; x.answer = null; draw('[data-i="' + i + '"] [name="qz-t' + i + '"]:checked');
    };
    el.onclick = async function (e) {
      var b = e.target.closest('button'), box = b && b.closest('[data-i]'), i = box && +box.dataset.i, x = box && st.items[i]; if (!b) return;
      var k = b.dataset;
      if (k.add !== undefined) { st.items.push(blank()); return draw('[data-i="' + (st.items.length - 1) + '"] [data-q]'); }
      if (k.oadd !== undefined) { x.options.push(''); return draw('[data-i="' + i + '"] [data-o="' + (x.options.length - 1) + '"]'); }
      if (k.orm !== undefined) { var j = +k.orm; x.options.splice(j, 1); x.answer = x.answer === j ? null : x.answer > j ? x.answer - 1 : x.answer; return draw('[data-i="' + i + '"] [data-o="' + Math.min(j, x.options.length - 1) + '"]'); }
      if (k.rm !== undefined) {
        if ((x.q || x.note || x.options.join('') !== (x.type === 'ox' ? 'OX' : '')) && !(await U.confirm((i + 1) + '번 퀴즈를 뺄까요?', '빼기', true))) return;
        st.items.splice(st.items.indexOf(x), 1); return draw();
      }
      if (k.ask !== undefined) return Install.copy(Quiz.request(sheet()), '요청문을 복사했어요.');
      if (k.paste !== undefined) paste();
    };
    function paste() {
      var has = st.items.some(function (x) { return x.q; });
      U.modal({
        title: '퀴즈 붙여넣기', leave: true,
        html: '<form class="form"><textarea name="t" rows="12" aria-label="붙여 넣을 퀴즈" placeholder="1. 예수님이 취하신 모습은?\n① 왕\n② 종\n③ 제사장\n④ 천사\n정답: 2\n해설: 빌립보서 2장 7절\n\n2. 겸손은 자기를 낮추는 것이다. (O/X)\n정답: O"></textarea>' +
          (has ? '<p class="muted small">지금 적혀 있는 문제는 새로 넣은 문제로 바뀌어요.</p>' : '') + '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary">넣기</button></div></form>',
        onMount: function (root, close) {
          var f = root.querySelector('form'); f.t.focus();
          f.onsubmit = function (e) {
            e.preventDefault(); e.stopPropagation();
            var r = Quiz.parse(f.t.value);
            if (!r.items.length) return U.toast('문제를 찾지 못했어요. 1. 처럼 번호로 시작하는지 확인해 주세요.', 'error');
            st.items = r.items; st.skipped = r.skipped; close(); draw();
            var no = r.items.filter(function (x) { return x.answer === null; }).length;
            U.toast(r.items.length + '문제를 넣었어요.' + (no ? ' 정답이 없는 문제가 ' + no + '개 있어요.' : ' 정답을 확인해 주세요.'));
          };
        }
      });
    }
    draw();
  };
})();
