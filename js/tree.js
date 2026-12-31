/* =====================================================================
 * 함께 자라는 나무 (하단 가운데 나무 버튼)
 *  - /tree       기도나무 : 기도제목 하나가 잎 하나. 기도한 사람이 많을수록 짙어지고, 내가 기도했으면 ✓, 응답되면 열매
 *  - /tree/routine 매일 루틴 : js/routine.js
 *  - /tree/bible 성경책장 : 66권이 책등. 읽은 만큼 물들고, 다 읽으면 금띠. 누가 얼마나 읽었는지 함께 보임
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon, text = U.text;

  function tabs(on) {
    return '<div class="seg-tabs container"><a href="#/tree" class="' + (on === 'tree' ? 'on' : '') + '">기도나무</a><a href="#/tree/bible" class="' + (on === 'bible' ? 'on' : '') + '">성경책장</a><a href="#/tree/routine" class="' + (on === 'routine' ? 'on' : '') + '">매일 루틴</a></div>';
  }
  function head(on) { return App.pageHead('함께 자라는 나무') + tabs(on); }
  function retry(el, e, again) {
    el.innerHTML = '<div class="empty sm"><p>' + esc(U.errMsg(e)) + '</p><button type="button" class="btn btn-sm btn-ghost" data-again>다시 시도</button></div>';
    el.querySelector('[data-again]').onclick = again;
  }
  window.TreeUI = { head: head, retry: retry }; // js/routine.js 에서 함께 씀

  /* =================== 기도나무 =================== */
  // 가지: 굵기, 곡선(시작·조절점 2개·끝). 잎자루는 가장 가까운 가지에서 뻗음
  var BRANCH = [
    [9, 158, 240, 140, 214, 110, 208, 82, 190], [9, 204, 232, 224, 208, 254, 204, 282, 184], [8, 181, 264, 181, 220, 177, 168, 182, 84],
    [5, 118, 208, 100, 188, 94, 158, 92, 118], [5, 246, 204, 264, 182, 268, 152, 270, 114], [5, 180, 196, 160, 172, 146, 132, 140, 74],
    [5, 180, 180, 204, 156, 218, 120, 224, 72], [4, 92, 194, 68, 188, 50, 176, 34, 156], [4, 272, 190, 294, 184, 312, 172, 328, 152]
  ];
  var BLOB = [[108, 118, 76], [252, 116, 76], [180, 82, 80], [180, 156, 96], [62, 158, 52], [298, 154, 52]];
  var LEAF = 'M0 .5C.42 .3 .44 -.2 0 -.5C-.44 -.2 -.42 .3 0 .5Z';
  function at(b, t) { // 가지 곡선 위의 점
    var u = 1 - t, f = function (i) { return u * u * u * b[i] + 3 * u * u * t * b[i + 2] + 3 * u * t * t * b[i + 4] + t * t * t * b[i + 6]; };
    return [f(1), f(2)];
  }
  var ANCHOR = []; BRANCH.forEach(function (b) { [0.35, 0.55, 0.75, 0.9, 1].forEach(function (t) { ANCHOR.push(at(b, t)); }); });

  // 잎 자리: 오래된 기도제목은 안쪽, 새 기도제목은 가지 끝. 많아지면 잎이 작아짐
  function place(n) {
    var cx = 180, cy = 146, rx = 160, up = 132, down = 84, size = Math.max(10, Math.min(30, 1.06 * Math.sqrt(Math.PI * rx * (up + down) / 2 / Math.max(n, 1)))), out = [];
    for (var i = 0; i < n; i++) {
      var r = Math.sqrt((i + 0.6) / (n + 0.2)), a = i * 2.39996 + 0.6, s = Math.sin(a), x = cx + r * rx * Math.cos(a), y = cy + r * (s < 0 ? up : down) * s;
      var tilt = Math.atan2(x - cx, cy + 70 - y) * 180 / Math.PI + ((i * 37) % 40 - 20);
      out.push({ x: x, y: y, a: tilt, s: size });
    }
    return out;
  }
  function state(p) { var n = p.names.length; return p.answered_at ? 'fruit' : !n ? 'bud' : n === 1 ? 'l1' : n < 4 ? 'l2' : 'l3'; }
  function leafHTML(p, o) {
    var st = state(p), check = p.me ? '<path class="ck" d="M-.17 .02L-.04 .15L.2 -.14"/>' : '';
    if (st === 'fruit') return '<path class="stem" d="M0 -.3C.02 -.42 .08 -.5 .14 -.56"/><path class="cap" d="M.1 -.5C.24 -.66 .42 -.62 .5 -.5C.38 -.38 .22 -.36 .1 -.5Z"/><circle class="fruit" r=".4"/><path class="shine" d="M-.22 -.08A.24 .24 0 0 1 -.04 -.25"/>' + check;
    return '<path class="leaf ' + st + '" d="' + LEAF + '"/><path class="vein" d="M0 .5V-.24"/>' + (check ? '<g transform="rotate(' + (-o.a).toFixed(1) + ')">' + check + '</g>' : '');
  }
  function treeSVG(list, deco) {
    var spots = place(list.length), twigs = '', leaves = '';
    list.forEach(function (p, i) {
      var o = spots[i], fruit = state(p) === 'fruit', rad = o.a * Math.PI / 180, bx = o.x - (fruit ? 0 : Math.sin(rad) * o.s * 0.5), by = o.y + (fruit ? -o.s * 0.5 : Math.cos(rad) * o.s * 0.5);
      if (list.length <= 140) {
        var near = ANCHOR.reduce(function (m, q) { var d = (q[0] - bx) * (q[0] - bx) + (q[1] - by) * (q[1] - by); return d < m[0] ? [d, q] : m; }, [1e9])[1];
        twigs += 'M' + near[0].toFixed(1) + ' ' + near[1].toFixed(1) + 'Q' + ((near[0] + bx) / 2).toFixed(1) + ' ' + (Math.min(near[1], by) + Math.abs(near[1] - by) * 0.2).toFixed(1) + ' ' + bx.toFixed(1) + ' ' + by.toFixed(1);
      }
      leaves += '<g transform="translate(' + o.x.toFixed(1) + ' ' + o.y.toFixed(1) + ') rotate(' + (fruit ? 0 : o.a).toFixed(1) + ') scale(' + o.s.toFixed(1) + ')"' + (deco ? '' : ' data-leaf="' + esc(p.id) + '"') + '><g class="lf" style="animation-delay:' + Math.round(i / list.length * 500) + 'ms">' + leafHTML(p, o) + '</g></g>';
    });
    return '<svg viewBox="0 0 360 388" class="tree-svg" role="img" aria-label="기도나무">' +
      '<ellipse cx="180" cy="374" rx="112" ry="9" class="ground"/>' + BLOB.map(function (b) { return '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="' + b[2] + '" class="blob"/>'; }).join('') +
      '<path class="trunk" d="M142 377C164 366 170 340 168 302C167 268 154 238 126 215L131 205C156 220 174 240 181 262C187 242 204 220 232 203L237 212C208 232 195 262 193 302C192 340 198 366 220 377C204 373 192 375 181 375C170 375 158 373 142 377Z"/>' +
      BRANCH.map(function (b) { return '<path class="branch" stroke-width="' + b[0] + '" d="M' + b[1] + ' ' + b[2] + 'C' + b.slice(3).join(' ') + '"/>'; }).join('') +
      '<path class="twig" d="' + twigs + '"/>' + leaves + '</svg>';
  }

  var KINDS = [['all', '전체', ''], ['bud', '기도를 기다려요', 'bud'], ['leaf', '함께 기도 중', 'l2'], ['fruit', '응답받았어요', 'fruit'], ['me', '내가 기도했어요', 'me']];
  function match(p, k) { var s = state(p); return k === 'all' || (k === 'me' ? p.me : k === 'leaf' ? s[0] === 'l' : s === k); }
  function mark(k) { // 갈래 버튼 안의 작은 그림
    if (!k) return '';
    return '<svg viewBox="-.62 -.66 1.24 1.24" class="tree-key" aria-hidden="true">' + leafHTML({ names: k === 'bud' ? [] : [1, 2], me: k === 'me', answered_at: k === 'fruit' }, { a: 0 }) + '</svg>';
  }

  App.route('/tree', async function (ctx) {
    ctx.el.innerHTML = head('tree') + '<section class="container narrow" data-box><div class="loading"><span class="spinner"></span></div></section>';
    var box = ctx.el.querySelector('[data-box]'), list = [], kind = 'all', shown = 20;
    if (!App.isMember()) {
      box.innerHTML = '<div class="card tree-card deco">' + treeSVG([0, 1, 2, 5, 3, 1, 0, 2, 6, 1, 3, 2, 0, 4].map(function (n, i) { return { names: new Array(n), me: false, answered_at: i % 6 === 4 }; }), true) + '</div>' +
        (App.isLoggedIn() ? App.pendingNotice() : App.needLogin('로그인하면 함께 기도하고 나무를 키울 수 있어요.'));
      return;
    }
    function find(id) { return list.filter(function (p) { return String(p.id) === String(id); })[0]; }

    async function load() {
      try { list = await App.api.prayers.tree(); } catch (e) { if (ctx.alive()) retry(box, e, load); return; }
      if (!ctx.alive()) return;
      box.innerHTML = '<div class="card tree-card"><div data-tree></div><p class="tree-tip muted small" data-tip></p></div><div class="chips tree-kinds" data-kinds></div><div data-list></div>';
      paint(true); drawList();
      box.querySelector('[data-tree]').onclick = function (e) { // 잎이 작아도 누르기 쉽게, 누른 곳에서 가장 가까운 잎을 엶
        var svg = this.querySelector('svg'), r = svg.getBoundingClientRect(), k = 360 / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k, spots = place(list.length), best = -1, min = 26 * 26;
        spots.forEach(function (o, i) { var d = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y); if (d < min) { min = d; best = i; } });
        if (best >= 0) open(ordered()[best]);
      };
    }
    function ordered() { return list.slice().reverse(); } // 오래된 것부터 (가운데 → 가지 끝)

    function paint(first) {
      var tree = box.querySelector('[data-tree]'), n = function (k) { return list.filter(function (p) { return match(p, k); }).length; };
      tree.innerHTML = treeSVG(ordered()); tree.classList.toggle('grow', !!first);
      tree.querySelector('svg').setAttribute('aria-label', '기도나무. 기도제목 ' + list.length + '개 중 ' + n('fruit') + '개 응답, ' + n('me') + '개는 내가 기도함');
      U.$$('[data-leaf]', tree).forEach(function (g) { g.classList.toggle('dim', !match(find(g.dataset.leaf), kind)); });
      box.querySelector('[data-tip]').textContent = list.length ? '기도제목 하나가 잎 하나예요. 함께 기도할수록 짙어지고, 응답되면 열매가 맺혀요. 잎을 누르면 기도제목이 열려요.' : '아직 잎이 없어요. 첫 기도제목을 나눠 주세요.';
      var ks = box.querySelector('[data-kinds]');
      ks.innerHTML = KINDS.map(function (k) { return '<button type="button" class="chip-btn' + (k[0] === kind ? ' on' : '') + '" data-kind="' + k[0] + '" aria-pressed="' + (k[0] === kind) + '">' + mark(k[2]) + k[1] + ' <b>' + n(k[0]) + '</b></button>'; }).join('');
      U.$$('[data-kind]', ks).forEach(function (b) { b.onclick = function () { kind = b.dataset.kind; shown = 20; paint(); drawList(); }; });
    }

    function card(p) {
      return '<div class="answer prayer" data-card="' + esc(p.id) + '"><div class="a-head"><span class="a-avatar">' + esc(p.person_name.slice(0, 1)) + '</span><span class="a-who">' + esc(p.person_name) + (p.mine ? ' <small class="chip">나</small>' : '') + '</span><span class="muted small tree-week">' + esc(U.weekLabel(p.week_of)) + '</span></div>' +
        '<div class="a-body">' + text(p.body) + '</div>' + Prayer.marksHTML(p) + '</div>';
    }
    function drawList() {
      var el = box.querySelector('[data-list]'), l = list.filter(function (p) { return match(p, kind); });
      el.innerHTML = (l.length ? '<div class="answers">' + l.slice(0, shown).map(card).join('') + '</div>' + (l.length > shown ? '<button type="button" class="btn btn-ghost btn-block" data-more>더 보기 (' + (l.length - shown) + ')</button>' : '')
        : '<div class="empty sm">' + (list.length ? '여기에 해당하는 기도제목이 없어요.' : '기도제목은 이번 주 나눔에서 올릴 수 있어요.') + '</div>') +
        '<p class="tree-add"><a class="btn btn-ghost btn-sm" href="#/q?tab=prayer">' + icon('plus') + '기도제목 올리기</a></p>';
      var more = el.querySelector('[data-more]'); if (more) more.onclick = function () { shown += 20; drawList(); };
      Prayer.bindMarks(el, find, function (p) { // 누른 카드만 바꿔서 보던 자리가 움직이지 않게
        var c = el.querySelector('[data-card="' + CSS.escape(String(p.id)) + '"] .pr-marks'); if (c) c.outerHTML = Prayer.marksHTML(p); paint();
      });
    }
    function open(p) {
      var changed = false;
      U.modal({ title: p.person_name + (p.mine ? '님(나)' : '님') + '의 기도제목', leave: true, html: '<div class="tree-open">' + card(p) + '</div>', onMount: function (root) {
        var w = root.querySelector('.tree-open'); Prayer.bindMarks(w, function () { return p; }, function () { changed = true; w.querySelector('.pr-marks').outerHTML = Prayer.marksHTML(p); paint(); });
      } }).then(function () { if (changed && ctx.alive()) drawList(); });
    }
    await load();
  }, { title: '기도나무' });

  /* =================== 성경책장 =================== */
  // [갈래 색, [이름, 장 수] …] 순서는 성경 순서
  var GROUPS = [
    ['#8A3D32', '창세기 50 출애굽기 40 레위기 27 민수기 36 신명기 34'],
    ['#8F5A1E', '여호수아 24 사사기 21 룻기 4 사무엘상 31 사무엘하 24 열왕기상 22 열왕기하 25 역대상 29 역대하 36 에스라 10 느헤미야 13 에스더 10'],
    ['#566A40', '욥기 42 시편 150 잠언 31 전도서 12 아가 8'],
    ['#35646A', '이사야 66 예레미야 52 예레미야애가 5 에스겔 48 다니엘 12'],
    ['#465A80', '호세아 14 요엘 3 아모스 9 오바댜 1 요나 4 미가 7 나훔 3 하박국 3 스바냐 3 학개 2 스가랴 14 말라기 4'],
    ['#7B3A50', '마태복음 28 마가복음 16 누가복음 24 요한복음 21 사도행전 28'],
    ['#5C4A78', '로마서 16 고린도전서 16 고린도후서 13 갈라디아서 6 에베소서 6 빌립보서 4 골로새서 4 데살로니가전서 5 데살로니가후서 3 디모데전서 6 디모데후서 4 디도서 3 빌레몬서 1'],
    ['#3A6650', '히브리서 13 야고보서 5 베드로전서 5 베드로후서 3 요한일서 5 요한이서 1 요한삼서 1 유다서 1'],
    ['#423B36', '요한계시록 22']
  ];
  var BOOKS = []; GROUPS.forEach(function (g) { var w = g[1].split(' '); for (var i = 0; i < w.length; i += 2) BOOKS.push({ no: BOOKS.length + 1, name: w[i], len: +w[i + 1], color: g[0] }); });
  var TOTAL = BOOKS.reduce(function (s, b) { return s + b.len; }, 0);
  window.BibleBooks = BOOKS;

  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function mix(a, b, t) { a = rgb(a); b = rgb(b); return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ')'; }
  function step(n, len) { return !n ? 0 : n >= len ? 4 : n / len < 1 / 3 ? 1 : n / len < 2 / 3 ? 2 : 3; }
  var TONE = [0, 0.2, 0.4, 0.86, 1]; // 안 읽음 → 완독. 글자가 읽히도록 중간 색은 건너뜀
  function paintOf(b, s) { return 'background-color:' + mix('#F0ECE4', b.color, TONE[s]) + ';color:' + (s > 2 ? '#F8F5EF' : '#423B36'); }
  function bookWidth(b) { return 23 + Math.round(12 * Math.sqrt(b.len / 150)); } // 두꺼운 책은 넓게
  function bookHeight(b) { return 98 + (b.no * 7) % 13; }
  function pct(n) { var p = n / TOTAL * 100; return !n ? '0%' : p < 1 ? '1% 미만' : Math.floor(p) + '%'; }
  function done(books) { return BOOKS.filter(function (b) { return (books[b.no] || 0) >= b.len; }).length; }

  App.route('/tree/bible', async function (ctx) {
    ctx.el.innerHTML = head('bible') + '<section class="container narrow" data-box><div class="loading"><span class="spinner"></span></div></section>';
    var box = ctx.el.querySelector('[data-box]'), data = { together: {}, mine: {}, people: [] }, view = 'all', member = App.isMember();

    function myCounts() { var c = {}; Object.keys(data.mine).forEach(function (k) { c[k] = data.mine[k].length; }); return c; }
    function counts() { return view === 'all' ? data.together : view === 'me' ? myCounts() : view.books; }
    function readers(no) { return data.people.filter(function (p) { return p.books[no]; }); }

    function shelfHTML(from, to, title) {
      var c = counts(), books = BOOKS.slice(from, to), full = books.filter(function (b) { return (c[b.no] || 0) >= b.len; }).length;
      return '<div class="answers-head"><h3>' + title + ' <span class="muted">' + books.length + '권</span></h3><span class="muted small">완독 ' + full + '권</span></div><div class="shelf">' + books.map(function (b) {
        var n = c[b.no] || 0, s = step(n, b.len), who = view === 'all' ? readers(b.no).length : 0;
        return '<button type="button" class="book s' + s + '" data-book="' + b.no + '" style="width:' + bookWidth(b) + 'px" aria-label="' + b.name + ', ' + b.len + '장 중 ' + n + '장 읽음' + (who ? ', ' + who + '명이 읽음' : '') + '"><span class="spine" style="height:' + bookHeight(b) + 'px;' + paintOf(b, s) + '"><span class="bk-name">' + b.name + '</span>' + (who ? '<span class="bk-who">' + who + '</span>' : '') + '</span></button>';
      }).join('') + '</div>';
    }
    function draw() {
      var c = counts(), sum = BOOKS.reduce(function (s, b) { return s + (c[b.no] || 0); }, 0), picked = typeof view === 'object';
      var sample = { color: '#566A40' };
      box.innerHTML = (member ? '' : (App.isLoggedIn() ? App.pendingNotice() : App.needLogin('로그인하면 읽은 장을 표시하고 함께 책장을 채울 수 있어요.'))) +
        '<div class="chips"><button type="button" class="chip-btn' + (view === 'all' ? ' on' : '') + '" data-view="all">우리 함께</button><button type="button" class="chip-btn' + (view === 'me' ? ' on' : '') + '" data-view="me">나</button>' + (picked ? '<button type="button" class="chip-btn on" data-view="all" aria-label="' + esc(view.name) + '님 책장 닫기">' + esc(view.name) + ' ✕</button>' : '') + '</div>' +
        '<div class="shelf-sum"><b>' + pct(sum) + '</b><span>' + (view === 'all' ? '함께 읽은 장' : picked ? esc(view.name) + '님이 읽은 장' : '내가 읽은 장') + ' ' + sum + ' / ' + TOTAL + '</span><div class="bar"><i style="width:' + (sum / TOTAL * 100).toFixed(1) + '%"></i></div><p class="muted small">' + (picked ? esc(view.name) + '님이 읽은 만큼 물든 책장이에요.' : '책을 누르면 읽은 장을 표시하고, 누가 읽었는지 볼 수 있어요.') + '</p></div>' +
        shelfHTML(0, 39, '구약') + shelfHTML(39, 66, '신약') +
        '<div class="shelf-key muted small"><span>안 읽음</span>' + [0, 1, 2, 3, 4].map(function (s) { return '<i class="s' + s + '" style="' + paintOf(sample, s) + '"></i>'; }).join('') + '<span>다 읽음</span></div>' +
        (view === 'all' ? '<p class="muted small shelf-note">책 아래 숫자는 그 책을 읽은 사람 수예요. 다 읽으면 금띠가 둘러져요.</p>' : '') +
        (member ? '<div class="answers-head"><h3>누가 읽고 있나요 <span class="muted">' + data.people.length + '</span></h3></div>' + (data.people.length ? '<div class="list-card readers">' + data.people.map(function (p, i) {
          var full = done(p.books);
          return '<button type="button" class="reader" data-person="' + i + '"><span class="a-avatar">' + esc(p.name.slice(0, 1)) + '</span><span class="rd-main"><span class="rd-top"><b>' + esc(p.name) + (p.mine ? ' <small class="chip">나</small>' : '') + '</b><span class="muted small">' + p.total + '장' + (full ? ' · 완독 ' + full + '권' : '') + '</span></span><span class="bar"><i style="width:' + (p.total / TOTAL * 100).toFixed(1) + '%"></i></span></span></button>';
        }).join('') + '</div>' : '<div class="empty sm">아직 읽은 사람이 없어요. 책을 눌러 첫 장을 표시해 보세요.</div>') : '');
      U.$$('[data-view]', box).forEach(function (b) { b.onclick = function () { view = b.dataset.view; draw(); }; });
      U.$$('[data-person]', box).forEach(function (b) { b.onclick = function () { var p = data.people[+b.dataset.person]; view = p.mine ? 'me' : p; draw(); box.scrollIntoView({ block: 'start', behavior: 'smooth' }); }; });
      U.$$('[data-book]', box).forEach(function (b) { b.onclick = function () { if (member) openBook(BOOKS[b.dataset.book - 1]); else U.toast('로그인하면 읽은 장을 표시할 수 있어요.'); }; });
    }

    async function load() {
      if (member) {
        try { data = await App.api.bible.shelf(); } catch (e) { if (ctx.alive()) retry(box, e, load); return; }
        if (typeof view === 'object') view = data.people.filter(function (p) { return p.name === view.name && !p.mine; })[0] || 'all';
      }
      if (ctx.alive()) draw();
    }

    // 책 한 권: 읽은 장 표시. 누르면 바로 칠하고, 잠깐 모았다가 한 번에 저장 (바뀐 장만 보냄)
    function openBook(b) {
      var on = {}, saved = {}, timer = 0, busy = null, touched = false, hint = 0;
      (data.mine[b.no] || []).forEach(function (c) { on[c] = saved[c] = 1; });
      var others = readers(b.no).filter(function (p) { return !p.mine; }), unit = b.no === 19 ? '편' : '장';
      function flush() {
        clearTimeout(timer);
        if (busy) return busy.then(flush);
        var add = [], del = []; for (var c = 1; c <= b.len; c++) { if (on[c] && !saved[c]) add.push(c); if (!on[c] && saved[c]) del.push(c); }
        if (!add.length && !del.length) return Promise.resolve();
        busy = App.api.bible.mark(b.no, add, del).then(function () { add.forEach(function (c) { saved[c] = 1; }); del.forEach(function (c) { delete saved[c]; }); touched = true; if (add.length) Routine.auto('bible'); }, function (e) {
          add.forEach(function (c) { delete on[c]; }); del.forEach(function (c) { on[c] = 1; }); hint = 0; U.toast(U.errMsg(e), 'error'); if (redraw) redraw();
        }).then(function () { busy = null; });
        return busy;
      }
      var redraw = null;
      U.modal({
        title: b.name, leave: true,
        html: '<div class="book-open"><div class="bo-top"><b data-n></b><span class="bo-tools"><button type="button" class="btn btn-sm btn-ghost" data-all></button></span></div><div class="bar"><i data-bar></i></div><p class="muted small">읽은 ' + (unit === '편' ? '편을' : '장을') + ' 눌러 표시해 주세요.</p><div class="chs">' +
          Array.from({ length: b.len }, function (_, i) { return '<button type="button" data-ch="' + (i + 1) + '" aria-label="' + (i + 1) + unit + '">' + (i + 1) + '</button>'; }).join('') + '</div><button type="button" class="btn btn-sm btn-ghost btn-block" data-range hidden></button><h4>누가 읽었나요</h4><div data-who></div></div>',
        onMount: function (root) {
          var q = function (s) { return root.querySelector(s); };
          redraw = function () {
            var n = Object.keys(on).length, gap = hint && Array.from({ length: hint - 1 }, function (_, i) { return i + 1; }).some(function (c) { return !on[c]; });
            q('[data-n]').textContent = n >= b.len ? '다 읽었어요!' : n + ' / ' + b.len + unit; q('[data-bar]').style.width = n / b.len * 100 + '%'; q('[data-bar]').style.background = b.color;
            q('[data-all]').textContent = n >= b.len ? '모두 지우기' : '모두 읽음';
            U.$$('[data-ch]', root).forEach(function (x) { var y = !!on[x.dataset.ch]; x.classList.toggle('on', y); x.setAttribute('aria-pressed', String(y)); x.style.background = y ? b.color : ''; });
            q('[data-range]').hidden = !gap; q('[data-range]').textContent = '1~' + hint + unit + ' 모두 읽음으로 표시';
            var who = (n ? [{ name: (App.profile() || {}).name || '나', mine: true, n: n }] : []).concat(others.map(function (p) { return { name: p.name, n: p.books[b.no] }; })).sort(function (x, y) { return y.n - x.n; });
            q('[data-who]').innerHTML = who.length ? '<ul class="bo-who">' + who.map(function (p) { return '<li><span>' + esc(p.name) + (p.mine ? ' <small class="chip">나</small>' : '') + '</span><span class="bar"><i style="width:' + p.n / b.len * 100 + '%;background:' + b.color + '"></i></span><span class="muted small">' + (p.n >= b.len ? '완독' : p.n + unit) + '</span></li>'; }).join('') + '</ul>' : '<p class="muted small">아직 읽은 사람이 없어요.</p>';
          };
          function change(f) { f(); redraw(); clearTimeout(timer); timer = setTimeout(flush, 400); }
          root.querySelector('.chs').onclick = function (e) { var x = e.target.closest('[data-ch]'); if (!x) return; var c = +x.dataset.ch; change(function () { if (on[c]) { delete on[c]; hint = 0; } else { on[c] = 1; hint = c; } }); };
          q('[data-range]').onclick = function () { change(function () { for (var c = 1; c <= hint; c++) on[c] = 1; hint = 0; }); };
          q('[data-all]').onclick = async function () {
            var full = Object.keys(on).length >= b.len; if (full && !(await U.confirm(b.name + '에 표시한 것을 모두 지울까요?', '모두 지우기', true))) return;
            change(function () { hint = 0; on = {}; if (!full) for (var c = 1; c <= b.len; c++) on[c] = 1; });
          };
          redraw();
        }
      }).then(async function () { redraw = null; await flush(); if (touched && ctx.alive()) load(); });
    }
    await load();
  }, { title: '성경책장' });
})();
