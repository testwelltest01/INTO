/* =====================================================================
 * 공룡 점프 게임 (메뉴에는 없음. 맨 아래 INTO CHURCH 그림을 연속으로 6번 누르면 열림 → js/app.js 의 footer)
 *  - DinoEngine : 화면과 상관없는 게임 계산 (점프, 장애물, 충돌, 점수)
 *  - /game      : 그리기, 누르기, 순위표
 *  순위에는 한 사람에 하나, 개인 최고점만 올라감 (DB 의 game_submit 이 더 높은 점수만 받음)
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon;

  /* ---------- 게임 계산 ---------- */
  // 거리는 화면 크기와 상관없는 단위. 어떤 기기에서도 장애물이 보이는 거리와 빠르기가 같음
  var W = 460, H = 200, GROUND = 24, X = 30;
  var STEP = 1 / 120;                       // 화면 주사율(60·120Hz)과 상관없이 같은 간격으로 계산
  var START = 270, MAX = 660, ACCEL = 3.2;  // 초당 거리, 빨라지는 정도
  var GRAVITY = 2600, JUMP = 720, CUT = 420, MIN_H = 40;
  var MAX_SCORE = 99999;
  // 부딪히는 부분 [왼쪽, 아래, 오른쪽, 위] — 그림보다 조금 작게 해서 억울하지 않게
  var DINO_BOX = [[10, 0, 24, 8], [6, 6, 28, 28], [20, 24, 37, 41]];
  var KIND = { small: { w: 16, h: 30 }, big: { w: 22, h: 44 }, bird: { w: 36, h: 24 } };

  window.DinoEngine = function (rand) {
    rand = rand || Math.random;
    var g = { w: W, h: H, ground: GROUND, x: X, y: 0, vy: 0, time: 0, dist: 0, speed: START, score: 0, over: false, obs: [] };
    var next = 520, let_go = false, fast = false, want = 0;

    function spawn() {
      var r = rand(), kind = g.score >= 250 && r < 0.25 ? 'bird' : r < 0.62 ? 'small' : 'big', k = KIND[kind], n = 1;
      if (kind !== 'bird') n = 1 + Math.floor(rand() * (g.speed < 330 ? 1.35 : g.speed > (kind === 'small' ? 400 : 480) ? 3 : 2));
      // 새: 낮게 날면 뛰어넘고, 높게 날면 그대로 지나감
      var o = { kind: kind, n: n, x: W + 10, y: kind === 'bird' ? (rand() < 0.5 ? 8 : 58) : 0, w: k.w * n, h: k.h, v: kind === 'bird' ? 40 : 0 };
      g.obs.push(o);
      next = o.w + g.speed * (0.85 + rand() * 0.9); // 뛰고 내려온 뒤 다시 뛸 시간은 늘 남김
    }
    function hit(o) {
      var a = o.kind === 'bird' ? [o.x + 4, o.y + 5, o.x + o.w - 4, o.y + o.h - 5] : [o.x + 3, 0, o.x + o.w - 3, o.h - 3];
      return DINO_BOX.some(function (b) { return X + b[0] < a[2] && X + b[2] > a[0] && g.y + b[1] < a[3] && g.y + b[3] > a[1]; });
    }
    g.jump = function () { if (g.y > 0) { want = 0.1; return; } g.vy = JUMP; g.y = 0.01; let_go = false; fast = false; want = 0; };
    g.release = function () { let_go = true; };       // 짧게 누르면 낮게 뜀
    g.drop = function () { if (g.y > 0) fast = true; }; // 아래 화살표: 빨리 내려오기
    g.step = function () {
      if (g.over) return;
      g.time += STEP; want -= STEP;
      g.speed = Math.min(MAX, g.speed + ACCEL * STEP);
      g.dist += g.speed * STEP; g.score = Math.min(MAX_SCORE, Math.floor(g.dist * 0.034));
      if (g.y > 0) {
        if (let_go && g.y >= MIN_H && g.vy > CUT) g.vy = CUT;
        g.vy -= GRAVITY * (fast ? 3 : 1) * STEP; g.y += g.vy * STEP;
        if (g.y <= 0) { g.y = 0; g.vy = 0; fast = false; if (want > 0) g.jump(); } // 내려오기 직전에 누른 것도 받아 줌
      }
      next -= g.speed * STEP; if (next <= 0) spawn();
      g.obs.forEach(function (o) { o.x -= (g.speed + o.v) * STEP; if (hit(o)) g.over = true; });
      if (g.obs.length && g.obs[0].x + g.obs[0].w < -10) g.obs.shift();
    };
    return g;
  };
  window.DinoEngine.STEP = STEP;

  /* ---------- 그림 (점 하나 = 2) ---------- */
  var BODY = [
    '...........######...', '..........########..', '........#.##.#####..', '.........#########..', '......#..#########..', '.......#.#####......', '.......#######.###..', '.....#.######.......',
    '......########......', '#....##########.....', '##..########.#......', '#############.......', '############........', '.###########........', '..#########.........', '...########.........'];
  var SPRITE = {
    run1: BODY.concat(['...###.###..........', '...##...##..........', '...##....#..........', '...###..............']),
    run2: BODY.concat(['...###.###..........', '...##...##..........', '....#...##..........', '........###.........']),
    stand: BODY.concat(['...###.###..........', '...##...##..........', '...##...##..........', '...###..###.........']),
    small: ['...##...', '..####..', '..####..', '..####.#', '#.####.#', '#.####.#', '#.######', '#.#####.', '######..', '.#####..', '..####..', '..####..', '..####..', '..####..', '..####..'],
    big: ['....###....', '...#####...', '...#####...', '...#####...', '...#####.#.', '#..#####.##', '##.#####.##', '##.#####.##', '##.#####.##', '##.#####.##', '##.########', '##.#######.', '########...', '.#######...', '...#####...', '...#####...', '...#####...', '...#####...', '...#####...', '...#####...', '...#####...', '...#####...'],
    bird1: ['........#.........', '........##........', '........###.......', '..###...####......', '.##.##..#####.....', '######.##########.', '....#############.', '......#########...', '.......######.....', '..................', '..................', '..................'],
    bird2: ['..................', '..................', '..................', '..###.............', '.##.##............', '######.##########.', '....#############.', '......#########...', '.......######.....', '.......####.......', '.......###........', '.......#..........']
  };
  var CLOUD = ['........####..........', '......########..##....', '...##############.###.', '.####################.', '######################'];
  function path(rows) {
    var p = new Path2D();
    rows.forEach(function (r, y) { r.replace(/#+/g, function (m, x) { p.rect(x * 2, y * 2, m.length * 2, 2); return m; }); });
    return p;
  }

  /* ---------- 화면 ---------- */
  function uid() { return (App.session && App.session.user && App.session.user.id) || 'guest'; }
  function get(k) { try { return +localStorage.getItem(k + uid()) || 0; } catch (e) { return 0; } }
  function put(k, v) { try { v ? localStorage.setItem(k + uid(), v) : localStorage.removeItem(k + uid()); } catch (e) { } }
  var BEST = 'into-dino-best:', WAIT = 'into-dino-wait:'; // 이 기기의 내 최고점 / 아직 순위에 못 올린 점수

  App.route('/game', async function (ctx) {
    var touch = window.matchMedia('(pointer: coarse)').matches;
    ctx.el.innerHTML = App.pageHead('공룡 점프', '선인장과 새를 피해 멀리 달려 보세요.') +
      '<section class="container narrow game">' +
        '<div class="dino" data-stage><canvas aria-label="공룡 점프 게임 화면" role="img"></canvas><div class="dino-msg" aria-live="polite"></div></div>' +
        '<button type="button" class="btn btn-primary dino-pad" data-pad>점프</button>' +
        '<p class="muted small dino-help">' + (touch ? '화면이나 점프 버튼을 누르면' : '스페이스바나 화면을 누르면') + ' 뛰어요. 길게 누르면 높이, 짧게 누르면 낮게 뛰고, 높이 나는 새는 뛰지 말고 지나가세요.</p>' +
        '<div data-board></div>' +
      '</section>';
    var stage = ctx.el.querySelector('[data-stage]'), cv = stage.querySelector('canvas'), msg = stage.querySelector('.dino-msg'), pad = ctx.el.querySelector('[data-pad]');
    var c = cv.getContext('2d'), art = {}, k = 1, ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#423B36';
    Object.keys(SPRITE).forEach(function (n) { art[n] = path(SPRITE[n]); }); art.cloud = path(CLOUD);
    var g = DinoEngine(), mode = 'ready', best = get(BEST), frame = 0, last = 0, left = 0, lock = 0, mine = 0;

    /* 그리기 */
    function put_art(name, x, y, alpha) { c.save(); c.globalAlpha = alpha || 1; c.translate(x, y); c.fill(art[name]); c.restore(); }
    function num(n) { return ('0000' + n).slice(-5); }
    function draw() {
      var floor = H - GROUND, i, x;
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H); c.fillStyle = ink;
      for (i = 0; i < 3; i++) { x = ((i * 230 + 90 - g.dist * 0.12) % 690 + 690) % 690 - 60; put_art('cloud', x, [40, 66, 28][i], 0.16); }
      c.fillRect(0, floor, W, 1.5);
      var from = Math.floor(g.dist / 26);
      for (i = from; i < from + 20; i++) { var s = (i * 7919) % 97; c.globalAlpha = 0.45; c.fillRect(i * 26 - g.dist + s % 20, floor + 5 + s % 13, 3 + s % 7, 1.5); }
      c.globalAlpha = 1;
      g.obs.forEach(function (o) {
        if (o.kind === 'bird') return put_art(Math.floor(g.time * 5) % 2 ? 'bird1' : 'bird2', o.x, floor - o.y - o.h);
        for (var j = 0; j < o.n; j++) put_art(o.kind, o.x + j * o.w / o.n, floor - o.h + 1);
      });
      put_art(mode !== 'run' || g.y > 0 ? 'stand' : Math.floor(g.dist / 22) % 2 ? 'run1' : 'run2', X, floor - 40 - g.y + 1);
      c.font = '600 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'; c.textAlign = 'right'; c.textBaseline = 'top';
      var blink = mode === 'run' && g.score >= 100 && g.score % 100 < 8 && Math.floor(g.time * 6) % 2; // 100점마다 깜빡
      if (!blink) c.fillText(num(g.score), W - 10, 10);
      if (best) { c.globalAlpha = 0.55; c.fillText('최고 ' + num(best), W - 62, 10); c.globalAlpha = 1; }
    }
    function fit() {
      var w = cv.clientWidth; if (!w) return;
      var d = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(w * d); cv.height = Math.round(w * d * H / W); k = cv.width / W; draw();
    }
    function say(title, sub) { msg.innerHTML = title ? '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') : ''; }

    /* 진행 */
    function loop(t) {
      if (mode !== 'run') return;
      left += Math.min(0.1, (t - last) / 1000); last = t;
      while (left >= STEP && !g.over) { g.step(); left -= STEP; }
      draw();
      if (g.over) return finish();
      frame = requestAnimationFrame(loop);
    }
    function run() { mode = 'run'; say(''); pad.textContent = '점프'; last = performance.now(); left = 0; frame = requestAnimationFrame(loop); }
    function press() {
      if (mode === 'run') return g.jump();
      if (mode === 'pause') return run();
      if (Date.now() < lock) return;              // 부딪힌 순간 누르고 있던 손가락으로 바로 다시 시작되지 않게
      if (mode === 'over') g = DinoEngine();
      run(); g.jump();
    }
    function pause() { if (mode !== 'run') return; mode = 'pause'; cancelAnimationFrame(frame); say('잠깐 멈췄어요', '누르면 이어서 달려요'); pad.textContent = '이어서 하기'; }
    async function finish() {
      var s = g.score, record = s > best;
      mode = 'over'; lock = Date.now() + 600; pad.textContent = '다시 하기';
      if (record) { best = s; put(BEST, s); draw(); }
      var head = (record ? '새 최고 기록 ' : '') + s + '점', again = '누르면 다시 시작해요';
      say(head, again);
      if (!App.isMember() || s <= mine) return;
      try { await send(s); if (ctx.alive()) board(); }
      catch (e) { console.warn(e); if (s > get(WAIT)) put(WAIT, s); if (mode === 'over') say(head, '순위에는 다음에 열 때 올릴게요. ' + again); }
    }
    async function send(s) { mine = await App.api.game.submit(s); if (get(WAIT) <= mine) put(WAIT, 0); }

    /* 누르기 */
    function down(e) { if (e.button) return; e.preventDefault(); press(); }
    function up() { g.release(); }
    stage.addEventListener('pointerdown', down); pad.addEventListener('pointerdown', down);
    pad.addEventListener('click', function (e) { if (!e.detail) press(); }); // 키보드로 누른 경우
    function onKey(e) {
      var jump = e.code === 'Space' || e.code === 'ArrowUp', drop = e.code === 'ArrowDown';
      if (!(jump || drop) || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) || document.querySelector('.modal-wrap') || document.body.classList.contains('drawer-open')) return;
      if (drop) { if (mode === 'run') { e.preventDefault(); g.drop(); } return; }
      e.preventDefault(); if (!e.repeat) press();
    }
    function onKeyUp(e) { if (e.code === 'Space' || e.code === 'ArrowUp') up(); }
    function onHide() { if (document.hidden) pause(); }
    var on = [[window, 'pointerup', up], [window, 'pointercancel', up], [window, 'keydown', onKey], [window, 'keyup', onKeyUp], [window, 'blur', pause], [window, 'resize', fit], [document, 'visibilitychange', onHide]];
    on.forEach(function (x) { x[0].addEventListener(x[1], x[2]); });
    App.onLeave(function () { mode = 'left'; cancelAnimationFrame(frame); on.forEach(function (x) { x[0].removeEventListener(x[1], x[2]); }); });

    /* 순위표 */
    async function board() {
      var box = ctx.el.querySelector('[data-board]'), list;
      if (!App.isMember()) {
        box.innerHTML = App.isLoggedIn() ? '<div class="card notice-card">' + icon('clock') + '<div><b>가입 승인 대기 중</b><p class="muted small">승인되면 순위를 보고 내 최고점을 올릴 수 있어요.</p></div></div>' : App.needLogin('로그인하면 순위를 보고 내 최고점을 올릴 수 있어요.');
        return;
      }
      try {
        list = await App.api.game.ranks();
        var me = list.filter(function (r) { return r.mine; })[0]; mine = me ? me.best : 0;
        if (get(WAIT) > mine) { await send(get(WAIT)); list = await App.api.game.ranks(); }
      } catch (e) {
        if (!ctx.alive() || (!list && box.querySelector('.rank'))) return; // 보던 순위는 그대로 둠
        if (!list) {
          box.innerHTML = '<div class="empty sm"><p>' + esc(U.errMsg(e)) + '</p><button type="button" class="btn btn-sm btn-ghost" data-again>순위 다시 불러오기</button></div>';
          box.querySelector('[data-again]').onclick = board; return;
        }
      }
      if (!ctx.alive()) return;
      if (mine > best) { best = mine; put(BEST, best); if (mode !== 'run') draw(); }
      box.innerHTML = '<div class="answers-head"><h3>순위 <span class="muted">' + list.length + '</span></h3><span class="muted small">개인 최고점만 올라가요</span></div>' +
        (list.length ? '<ol class="list-card ranks">' + list.map(function (r) {
          return '<li class="rank' + (r.mine ? ' me' : '') + '"><span class="rank-no' + (r.rank <= 3 ? ' top' : '') + '">' + r.rank + '</span><span class="rank-name">' + esc(r.name) + (r.mine ? ' <small class="chip">나</small>' : '') + '</span><b>' + r.best + '</b>' +
            (App.isAdmin() && r.user_id ? '<button type="button" class="icon-btn" data-del="' + esc(r.user_id) + '" data-name="' + esc(r.name) + '" aria-label="' + esc(r.name) + ' 점수 삭제">' + icon('trash') + '</button>' : '') + '</li>';
        }).join('') + '</ol>' : '<div class="empty sm">아직 기록이 없어요. 첫 기록을 남겨 보세요.</div>');
      U.$$('[data-del]', box).forEach(function (b) {
        b.onclick = async function () {
          if (!(await U.confirm(b.dataset.name + '님의 점수를 순위에서 지울까요?', '삭제', true))) return;
          try { await App.api.game.remove(b.dataset.del); U.toast('삭제했어요.'); board(); } catch (e) { U.toast(U.errMsg(e), 'error'); }
        };
      });
    }

    say('누르면 시작해요', touch ? '' : '스페이스바도 돼요'); pad.textContent = '시작'; fit();
    await board();
  }, { title: '게임' });
})();
