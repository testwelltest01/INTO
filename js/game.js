/* =====================================================================
 * 공룡 점프 게임 (메뉴에는 없음. 맨 아래 INTO CHURCH 그림을 연속으로 6번 누르면 열림 → js/app.js 의 footer)
 *  - DinoEngine : 화면과 상관없는 게임 계산 (점프, 장애물, 충돌, 점수, 동전, 상점)
 *  - /game      : 그리기, 누르기, 순위표
 *  동전은 점수와 따로 셈. 1000점마다 나오는 상점에서 쓰고, 한 판이 끝나면 동전과 산 물건은 사라짐
 *  점수 100점마다 포인트 1점이 계정에 쌓이고(DB 의 game_finish), 포인트로 동물을 사서 공룡 대신 달림 (그림은 js/animals.js)
 *  순위에는 한 사람에 하나, 개인 최고점만 올라감 (더 높은 점수만 받음)
 * ===================================================================== */
(function () {
  var esc = U.esc, icon = U.icon;

  /* ---------- 게임 계산 ---------- */
  // 거리는 화면 크기와 상관없는 단위. 어떤 기기에서도 장애물이 보이는 거리와 빠르기가 같음
  var W = 460, H = 200, GROUND = 24, X = 30;
  var STEP = 1 / 120;                       // 계산하는 간격(초). 화면에서는 한 화면의 시간에 딱 맞게 조금 늘이거나 줄여 씀
  var START = 270, MAX = 660, ACCEL = 3.2;  // 초당 거리, 빨라지는 정도
  var GRAVITY = 2600, JUMP = 720, CUT = 420, MIN_H = 40;
  var MAX_SCORE = 99999;
  // 부딪히는 부분 [왼쪽, 아래, 오른쪽, 위] — 그림보다 조금 작게 해서 억울하지 않게
  var DINO_BOX = [[10, 0, 24, 8], [6, 6, 28, 28], [20, 24, 37, 41]];
  var KIND = { small: { w: 16, h: 30 }, big: { w: 22, h: 44 }, bird: { w: 36, h: 24 } };

  /* ---------- 상점 ---------- */
  var SHOP_EVERY = 1000, COIN_R = 7, MAX_SHIELD = 3, SMALL = 0.7, SAFE = 1.2;
  var FLY = 300 / 0.034, FLY_Y = 78;        // 로켓: 300점만큼의 거리, 나는 높이
  // until: 다음 상점까지만 이어지는 것
  var ITEMS = [
    { id: 'shield', name: '방어막 1회', icon: 'shield', price: 40, desc: '한 번 부딪혀도 괜찮아요 (최대 3개)' },
    { id: 'rocket', name: '로켓 출발', icon: 'rocket', price: 60, desc: '300점을 장애물 위로 날아가요' },
    { id: 'jump2', name: '이중 점프', icon: 'double-up', price: 50, desc: '공중에서 한 번 더 뛰어요', until: true },
    { id: 'small', name: '꼬마 변신', icon: 'shrink', price: 40, desc: '몸이 작아져서 피하기 쉬워요', until: true },
    { id: 'slow', name: '숨 고르기', icon: 'clock', price: 30, desc: '달리는 속도를 20% 늦춰요' },
    { id: 'magnet', name: '동전 자석', icon: 'magnet', price: 30, desc: '가까운 동전이 끌려와요', until: true },
    { id: 'twice', name: '동전 두 배', icon: 'coins', price: 30, desc: '동전 하나가 두 개가 돼요', until: true },
    { id: 'hat', name: '깜짝 모자', icon: 'crown', price: 10, desc: '어떤 모자가 나올지 몰라요' }
  ];

  window.DinoEngine = function (rand) {
    rand = rand || Math.random;
    var g = { w: W, h: H, ground: GROUND, x: X, y: 0, vy: 0, time: 0, dist: 0, speed: START, score: 0, over: false, obs: [],
      coins: [], money: 0, shop: null, open: false, bought: {}, shield: 0, safe: 0, fly: 0, hat: 0, jump2: false, small: false, magnet: false, twice: false };
    var next = 520, let_go = false, fast = false, want = 0, again = false, shopAt = SHOP_EVERY, coming = false;

    function spawn() {
      var r = rand(), kind = g.score >= 250 && r < 0.25 ? 'bird' : r < 0.62 ? 'small' : 'big', k = KIND[kind], n = 1;
      if (kind !== 'bird') n = 1 + Math.floor(rand() * (g.speed < 330 ? 1.35 : g.speed > (kind === 'small' ? 400 : 480) ? 3 : 2));
      // 새: 낮게 날면 뛰어넘고, 높게 날면 그대로 지나감
      var o = { kind: kind, n: n, x: W + 10, y: kind === 'bird' ? (rand() < 0.5 ? 8 : 58) : 0, w: k.w * n, h: k.h, v: kind === 'bird' ? 40 : 0 };
      g.obs.push(o);
      next = o.w + g.speed * (0.85 + rand() * 0.9); // 뛰고 내려온 뒤 다시 뛸 시간은 늘 남김
      coinsFor(o);
    }
    // 동전: 뛰어넘는 길을 따라 둥글게, 또는 장애물 사이 땅에 한 줄로. 동전을 먹으려다 부딪히는 자리에는 두지 않음
    function coinsFor(o) {
      var r = rand(), i, mid = o.x + o.w / 2;
      if (r < 0.36 && o.y < 40) for (i = -2; i <= 2; i++) { var t = i * 26 / g.speed; g.coins.push({ x: mid + i * 26, y: 106 - 1300 * t * t, v: o.v }); }
      else if (r < 0.58) for (i = -1; i <= 1; i++) g.coins.push({ x: o.x + (o.w + next) / 2 + i * 24, y: 16, v: 0 });
      // 높은 동전: 장애물 사이가 넉넉할 때만. 한 번 더 뛰거나 자석이 있어야 닿음
      else if (next > o.w + g.speed * 1.3) for (i = -1; i <= 1; i++) g.coins.push({ x: o.x + (o.w + next) / 2 + i * 24, y: 112 - i * i * 4, v: 0 });
    }
    function moveCoins(v, dt) {
      var cx = X + 20, cy = g.y + 20;
      g.coins.forEach(function (n) {
        if (n.got) { n.got += dt; n.y += 90 * dt; return; }
        n.x -= (v + n.v) * dt;
        var dx = cx - n.x, dy = cy - n.y, d = Math.sqrt(dx * dx + dy * dy);
        if (g.magnet && d < 150 && d > 1) { n.x += dx / d * 520 * dt; n.y += dy / d * 520 * dt; }
        if (Math.abs(dx) < 17 + COIN_R && Math.abs(dy) < 21 + COIN_R) { n.got = dt; g.money += g.twice ? 2 : 1; }
      });
      g.coins = g.coins.filter(function (n) { return n.x > -20 && !(n.got > 0.3); });
    }
    function hit(o) {
      var a = o.kind === 'bird' ? [o.x + 4, o.y + 5, o.x + o.w - 4, o.y + o.h - 5] : [o.x + 3, 0, o.x + o.w - 3, o.h - 3];
      var z = g.small ? SMALL : 1;
      return DINO_BOX.some(function (b) { return X + b[0] * z < a[2] && X + b[2] * z > a[0] && g.y + b[1] * z < a[3] && g.y + b[3] * z > a[1]; });
    }
    g.jump = function () {
      if (g.fly > 0) return;
      if (g.y > 0 && g.jump2 && !again) { again = true; g.vy = JUMP * 0.9; let_go = false; fast = false; want = 0; return; }
      if (g.y > 0) { want = 0.1; return; }
      g.vy = JUMP; g.y = 0.01; let_go = false; fast = false; want = 0; again = false;
    };
    g.release = function () { let_go = true; };       // 짧게 누르면 낮게 뜀
    g.drop = function () { if (g.y > 0) fast = true; }; // 아래 화살표: 빨리 내려오기
    g.step = function (dt) {
      dt = dt || STEP;
      if (g.over || g.open) return;
      g.time += dt; want -= dt; g.safe = Math.max(0, g.safe - dt);
      g.speed = Math.min(MAX, g.speed + ACCEL * dt);
      var v = g.speed * (g.fly > 0 ? 2 : 1);
      g.dist += v * dt; g.score = Math.min(MAX_SCORE, Math.floor(g.dist * 0.034));
      if (g.fly > 0) {
        g.fly -= v * dt; g.y += (FLY_Y - g.y) * 6 * dt; g.vy = 0;
        if (g.fly <= 0) { g.fly = 0; g.safe = SAFE; } // 내려앉는 동안은 부딪히지 않음
      } else if (g.y > 0) {
        if (let_go && g.y >= MIN_H && g.vy > CUT) g.vy = CUT;
        var pull = GRAVITY * (fast ? 3 : 1) * dt; g.y += (g.vy - pull / 2) * dt; g.vy -= pull; // 걸음 길이가 달라도 뛰는 높이는 같음
        if (g.y <= 0) { g.y = 0; g.vy = 0; fast = false; if (want > 0) g.jump(); } // 내려오기 직전에 누른 것도 받아 줌
      }
      if (!coming && g.score >= shopAt) coming = true;
      if (!coming) { next -= v * dt; if (next <= 0) spawn(); }
      g.obs.forEach(function (o) {
        o.x -= (v + o.v) * dt;
        if (g.over || g.fly > 0 || g.safe > 0 || !hit(o)) return;
        if (g.shield) { g.shield--; g.safe = SAFE; } else g.over = true;
      });
      if (g.obs.length && g.obs[0].x + g.obs[0].w < -10) g.obs.shift();
      moveCoins(v, dt);
      // 상점: 남은 장애물이 다 지나가면 가게가 다가오고, 땅에 서서 가게 앞에 닿으면 열림
      if (g.shop) { g.shop.x -= v * dt; if (g.shop.x < -120) g.shop = null; }
      if (coming && !g.over) {
        if (!g.shop && !g.obs.length && g.fly <= 0) g.shop = { x: W + 10 };
        if (g.shop && g.shop.x <= X + 50 && g.y === 0) { g.open = true; g.bought = {}; ITEMS.forEach(function (i) { if (i.until) g[i.id] = false; }); }
      }
    };
    // 살 수 없는 까닭. 살 수 있으면 ''
    g.why = function (id) {
      var i = ITEMS.filter(function (x) { return x.id === id; })[0];
      return !g.open || !i ? '닫힘' : id === 'shield' && g.shield >= MAX_SHIELD ? '가득 참' : id !== 'shield' && g.bought[id] ? '샀어요' : g.money < i.price ? '동전 부족' : '';
    };
    g.buy = function (id) {
      if (g.why(id)) return false;
      ITEMS.forEach(function (i) { if (i.id === id) { g.money -= i.price; if (i.until) g[id] = true; } });
      g.bought[id] = (g.bought[id] || 0) + 1;
      if (id === 'shield') g.shield++;
      if (id === 'slow') g.speed = Math.max(START, g.speed * 0.8);
      if (id === 'hat') g.hat = 1 + (g.hat ? (g.hat + Math.floor(rand() * 2)) % 3 : Math.floor(rand() * 3)); // 늘 다른 모자로
      return true;
    };
    g.leave = function () {
      if (!g.open) return;
      g.open = coming = false; shopAt = (Math.floor(g.score / SHOP_EVERY) + 1) * SHOP_EVERY;
      next = Math.max(520, g.speed * 1.4);        // 다시 달릴 준비를 할 시간
      if (g.bought.rocket) g.fly = FLY;
    };
    return g;
  };
  window.DinoEngine.STEP = STEP; window.DinoEngine.ITEMS = ITEMS;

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
  // 색이 있는 그림: 글자마다 색 하나
  var COLOR = { G: '#C28E2C', D: '#8F6414', R: '#B5413A', W: '#FFFFFF', P: '#C2577A', S: '#3D6E9E', O: '#D9772E', L: '#6F8F6D', B: '#8A8079' };
  var COIN = ['..GGG..', '.GGGGG.', 'GGGDGGG', 'GGGDGGG', 'GGGDGGG', '.GGGGG.', '..GGG..'];
  var HATS = [
    ['...RRRRR...', '..RRRRRRR..', 'WWRRRRRRRR.', 'WW.RRRRRRR.', '..WWWWWWWWW'],
    ['..G..G..G..', '..GG.G.GG..', '..GGGGGGG..', '..GRGGGRG..'],
    ['.....G.....', '.....P.....', '....PPP....', '....GPG....', '...PPPPP...', '..PPGPGPP..']
  ];
  var FLAME = [['..OO', 'GOOO', '.GOO', '..OO'], ['.OOO', '..GO', 'GOOO', '..OO']];
  var CLOUD = ['........####..........', '......########..##....', '...##############.###.', '.####################.', '######################'];
  var ART = Object.assign({ cloud: CLOUD, coin: COIN, hat1: HATS[0], hat2: HATS[1], hat3: HATS[2], flame0: FLAME[0], flame1: FLAME[1] }, SPRITE);
  // 빠르게 흘러가는 장애물은 연한 색으로: 진하면 화면마다 건너뛰는 것이 도드라져 끊겨 보이고 눈이 아픔
  [['small', 'L'], ['big', 'L'], ['bird1', 'B'], ['bird2', 'B']].forEach(function (a) { ART[a[0]] = ART[a[0]].map(function (r) { return r.replace(/#/g, a[1]); }); });
  var BLUR = 0.7;   // 한 화면에 움직이는 거리의 몇 배만큼 번지게 할지 (0 이면 번지지 않음)

  /* ---------- 화면 ---------- */
  function uid() { return (App.session && App.session.user && App.session.user.id) || 'guest'; }
  function get(k) { try { return +localStorage.getItem(k + uid()) || 0; } catch (e) { return 0; } }
  function put(k, v) { try { v ? localStorage.setItem(k + uid(), v) : localStorage.removeItem(k + uid()); } catch (e) { } }
  var BEST = 'into-dino-best:', WAIT = 'into-dino-wait:'; // 이 기기의 내 최고점 / 예전 버전에서 순위에 못 올린 점수
  var SKIN = 'into-dino-skin:', RUNS = 'into-dino-runs:';  // 쓰고 있는 동물 / 아직 서버에 못 보낸 판들
  function uuid() { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = Math.random() * 16 | 0; return (ch === 'x' ? r : r & 3 | 8).toString(16); }); }
  function runs(key) { try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; } }
  function saveRuns(key, list) { try { list.length ? localStorage.setItem(key, JSON.stringify(list.slice(-200))) : localStorage.removeItem(key); } catch (e) { } }

  // 주소가 #/game?fps=1 일 때만: 이 기기에서 화면이 얼마나 고르게 나오는지 적어 줌 (버벅일 때 까닭을 찾는 용도)
  function fps(el) {
    var list = [], work = 0, at = 0, me = document.querySelector('script[src*="js/game.js"]'), gpu = '';
    try { var gl = document.createElement('canvas').getContext('webgl'), ex = gl && gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl ? gl.getParameter(ex ? ex.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : '없음'; } catch (e) { }
    el.style.cssText = 'white-space:pre-line;color:var(--ink)'; el.textContent = '달리기 시작하면 2초마다 측정값이 나와요.';
    return function (gap, ms) {
      if (gap > 0) { list.push(gap); work = Math.max(work, ms); at += gap; }
      if (at < 2000) return;
      var a = list.slice().sort(function (x, y) { return x - y; }), mid = a[a.length >> 1], late = a.filter(function (x) { return x > mid * 1.5; }).length, cv = document.querySelector('.dino canvas');
      el.textContent = '측정 (버전 ' + (me ? me.src.split('v=')[1] : '?') + ')\n1초에 ' + Math.round(list.length / at * 1000) + '장 · 보통 간격 ' + mid.toFixed(1) + 'ms · 가장 긴 간격 ' + a[a.length - 1].toFixed(0) + 'ms\n늦은 화면 ' + late + '/' + a.length + ' · 그리는 시간 최대 ' + work.toFixed(1) + 'ms\n화면 배율 ' + window.devicePixelRatio + ' · 그림 ' + (cv ? cv.width + '×' + cv.height : '') + '\n그래픽: ' + gpu;
      list = []; work = at = 0;
    };
  }

  App.route('/game', async function (ctx) {
    var touch = window.matchMedia('(pointer: coarse)').matches;
    ctx.el.innerHTML = App.pageHead('공룡 점프', '선인장과 새를 피해 달리며 동전을 모아 보세요.') +
      '<section class="container narrow game">' +
        '<div class="dino" data-stage><canvas aria-label="공룡 점프 게임 화면" role="img"></canvas><div class="dino-msg" aria-live="polite"></div></div>' +
        '<button type="button" class="btn btn-primary dino-pad" data-pad>점프</button>' +
        '<div class="dino-bag" data-bag hidden></div>' +
        '<p class="muted small dino-help">' + (touch ? '화면이나 점프 버튼을 누르면' : '스페이스바나 화면을 누르면') + ' 뛰어요. 길게 누르면 높이, 짧게 누르면 낮게 뛰고, 높이 나는 새는 뛰지 말고 지나가세요. 모은 동전은 1000점마다 나오는 상점에서 써요.</p>' +
        '<div data-zoo></div>' +
        '<div data-board></div>' +
      '</section>';
    var stage = ctx.el.querySelector('[data-stage]'), cv = stage.querySelector('canvas'), msg = stage.querySelector('.dino-msg'), pad = ctx.el.querySelector('[data-pad]'), bag = ctx.el.querySelector('[data-bag]'), bagKey = '';
    var c = cv.getContext('2d', { alpha: false }), art = {}, k = 1, ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#423B36', paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#F3F1EC';
    var g = DinoEngine(), mode = 'ready', best = get(BEST), frame = 0, last = 0, lock = 0, mine = 0, purse = null, skin = null, sending = null, gap = 1 / 60, meter = ctx.query.fps ? fps(ctx.el.querySelector('.dino-help')) : null;
    try { skin = App.isMember() && Animals.get(localStorage.getItem(SKIN + uid())) ? localStorage.getItem(SKIN + uid()) : null; } catch (e) { }

    /* 그리기 */
    // 그림은 z 배 크기로 한 번만 만들어 둠. 매번 점을 새로 찍으면 느리고, 움직일 때 가장자리가 지글거림
    // 둘레에 빈 점 하나를 둠: 그래야 점과 점 사이에 놓일 때 가장자리가 고르게 걸쳐서 부드럽게 흐름
    function bake(name, z) {
      var rows = ART[name], cv = document.createElement('canvas'), x = cv.getContext('2d'), at = function (n) { return Math.round(n * 2 * z); };
      cv.width = at(rows[0].length) + 2; cv.height = at(rows.length) + 2;
      rows.forEach(function (r, j) { for (var i = 0; i < r.length; i++) if (r[i] !== '.') { x.fillStyle = COLOR[r[i]] || ink; x.fillRect(1 + at(i), 1 + at(j), at(i + 1) - at(i), at(j + 1) - at(j)); } });
      return cv;
    }
    // 옆으로 n 점만큼 번진 그림. 1초에 60장인 화면에서 한 장에 10~20점씩 건너뛰는 것이 영화처럼 이어져 보이게 함
    function smear(name, z, n) {
      var rows = ART[name], cv = document.createElement('canvas'), x = cv.getContext('2d'), at = function (v) { return Math.round(v * 2 * z); }, w = at(rows[0].length), wide = w + n - 1;
      cv.width = wide + 2; cv.height = at(rows.length) + 2;
      var im = x.createImageData(wide, at(rows.length)), d = im.data;
      rows.forEach(function (r, j) {
        var line = [], sum = [0, 0, 0, 0], i, q, y, px;
        for (i = 0; i < r.length; i++) { px = r[i] === '.' ? null : parseInt((COLOR[r[i]] || ink).slice(1), 16); for (q = at(i); q < at(i + 1); q++) line[q] = px == null ? null : [px >> 16, px >> 8 & 255, px & 255, 1]; }
        for (q = 0; q < wide; q++) {
          for (i = 0; i < 4; i++) sum[i] += (line[q] ? line[q][i] : 0) - (q >= n && line[q - n] ? line[q - n][i] : 0);
          if (sum[3] > 0) for (y = at(j); y < at(j + 1); y++) { px = (y * wide + q) * 4; for (i = 0; i < 3; i++) d[px + i] = sum[i] / sum[3]; d[px + 3] = sum[3] / n * 255; }
        }
      });
      x.putImageData(im, 1, 1); return cv;
    }
    function snap(n) { return Math.round(n * k) / k; }  // 화면의 점에 맞춤 (서 있는 것만. 흘러가는 것을 맞추면 8점, 8점, 9점씩 움직여 떨려 보임)
    function flow(name, x, y, alpha, n) {
      n = n > 1 ? n : 1; var key = name + n, s = art[key] || (art[key] = n > 1 ? smear(name, k, n) : bake(name, k)), old = c.globalAlpha;
      if (alpha != null) c.globalAlpha = old * alpha;
      c.drawImage(s, x - (1 + (n - 1) / 2) / k, snap(y) - 1 / k, s.width / k, s.height / k); c.globalAlpha = old;
    }
    function put_art(name, x, y, alpha) { flow(name, snap(x), y, alpha); }
    // 왼쪽 아래가 (0, 0) 인 자리에 공룡이나 동물
    function face(x, id, pose) { if (id) return Animals.draw(x, id, pose); if (x === c) return put_art(pose, 0, -40); var s = bake(pose, 3); x.drawImage(s, -1 / 3, -40 - 1 / 3, s.width / 3, s.height / 3); }
    function drawShop(x, floor) {
      var i, top = floor - 58;
      c.save(); c.translate(x, 0); c.fillStyle = paper; c.fillRect(0, top + 12, 72, 46); c.strokeStyle = ink; c.lineWidth = 2; c.strokeRect(1, top + 12, 70, 45);
      for (i = 0; i < 9; i++) { c.fillStyle = i % 2 ? paper : COLOR.R; c.fillRect(i * 8.5 - 2, top, 8.5, 14); } c.strokeRect(-2, top, 76.5, 14);
      c.fillStyle = ink; c.fillRect(46, floor - 28, 16, 28); c.strokeRect(9, floor - 32, 28, 17); put_art('coin', 16, floor - 30);
      c.fillStyle = ink; c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText('상점', 36, top - 4); c.restore();
    }
    function drawDino(floor) {
      var y = floor - g.y, fly = g.fly > 0;
      if (g.safe > 0) c.globalAlpha = 0.65 + 0.25 * Math.cos(g.time * 9);   // 부딪힌 뒤 잠깐 은은하게 흐려짐
      c.save(); c.translate(snap(X), g.y ? y + 1 : snap(y + 1)); if (g.small) c.scale(SMALL, SMALL);
      if (fly) { c.translate(20, -20); c.rotate(0.22); c.translate(-20, 20); put_art('flame' + Math.floor(g.time * 10) % 2, -8, -18); }
      var pose = fly || mode !== 'run' || g.y > 0 ? 'stand' : Math.floor(g.time * 12) % 2 ? 'run1' : 'run2';   // 빨라져도 다리가 어지럽게 깜빡이지 않게
      face(c, skin, pose);
      if (g.hat) put_art('hat' + g.hat, skin ? 16 : 18, (skin ? Animals.get(skin).top * 2 : 0) - 38 - HATS[g.hat - 1].length * 2);
      c.restore(); c.globalAlpha = 1;
      if (g.shield) { var z = g.small ? SMALL : 1; c.save(); c.strokeStyle = COLOR.S; c.lineWidth = 1.5; for (var i = 0; i < g.shield; i++) { c.globalAlpha = 0.9 - i * 0.25; c.beginPath(); c.arc(X + 20 * z, y - 20 * z, 27 * z + i * 3.5, 0, 7); c.stroke(); } c.restore(); }
    }
    // 지금 쓰고 있는 물건
    function drawBag() {
      var list = [g.shield ? ['shield', '방어막 ' + g.shield] : 0].concat(ITEMS.map(function (i) { return i.until && g[i.id] ? [i.icon, i.name] : 0; })).filter(Boolean), key = list.join();
      if (key === bagKey) return; bagKey = key; bag.hidden = !list.length;
      bag.innerHTML = list.map(function (x) { return '<span>' + icon(x[0]) + x[1] + '</span>'; }).join('');
    }
    function num(n) { return ('0000' + n).slice(-5); }
    function draw() {
      var floor = H - GROUND, i, x, n = mode === 'run' && !g.over ? Math.round(g.speed * (g.fly > 0 ? 2 : 1) * gap * k * BLUR) : 1;   // 멈춰 있을 때는 또렷하게
      c.setTransform(k, 0, 0, k, 0, 0); c.imageSmoothingEnabled = true; c.fillStyle = paper; c.fillRect(0, 0, W, H); c.fillStyle = ink;
      for (i = 0; i < 3; i++) { x = ((i * 230 + 90 - g.dist * 0.12) % 690 + 690) % 690 - 60; flow('cloud', x, [40, 66, 28][i], 0.16); }
      c.fillRect(0, floor, W, 1.5);
      // 땅의 줄무늬. 한 화면에 움직이는 거리보다 길어야 이어져 흐르는 것처럼 보임 (짧으면 건너뛰며 깜빡임)
      c.globalAlpha = 0.28;
      for (i = Math.floor(g.dist / 90) - 1; i * 90 < g.dist + W; i++) { var s = (i * 7919 % 97 + 97) % 97; c.fillRect(i * 90 - g.dist + s % 40, snap(floor + 6 + s % 3 * 5), 28 + s % 23, 1.5); }
      c.globalAlpha = 1;
      if (g.shop) { drawShop(g.shop.x, floor); c.fillStyle = ink; }
      g.obs.forEach(function (o) {
        if (o.kind === 'bird') return flow(Math.floor(g.time * 5) % 2 ? 'bird1' : 'bird2', o.x, floor - o.y - o.h, 1, n);
        for (var j = 0; j < o.n; j++) flow(o.kind, o.x + j * o.w / o.n, floor - o.h + 1, 1, n);
      });
      g.coins.forEach(function (o) { flow('coin', o.x - 7, floor - o.y - 7, o.got ? Math.max(0, 1 - o.got / 0.3) : 1, o.got ? 1 : n); });
      c.fillStyle = ink; drawDino(floor); c.fillStyle = ink; drawBag();
      c.font = '600 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'; c.textAlign = 'right'; c.textBaseline = 'top';
      var blink = mode === 'run' && g.score >= 100 && g.score % 100 < 8 && Math.floor(g.time * 6) % 2; // 100점마다 깜빡
      if (!blink) c.fillText(num(g.score), W - 10, 10);
      if (g.time > 0) { put_art('coin', 10, 9); c.fillStyle = ink; c.textAlign = 'left'; c.fillText(g.money, 29, 10); c.textAlign = 'right'; }
      if (best) { c.globalAlpha = 0.55; c.fillText('최고 ' + num(best), W - 62, 10); c.globalAlpha = 1; }
    }
    function fit() {
      var w = cv.clientWidth; if (!w) return;
      var d = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(w * d); cv.height = Math.round(w * d * H / W); k = cv.width / W; art = {}; draw();
    }
    function say(title, sub) { msg.innerHTML = title ? '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') : ''; }

    /* 진행 */
    // 화면이 바뀌는 간격(초)을 최근 화면들에서 알아내어 그 배수로 맞춤. 시계가 조금씩 흔들려도 화면마다 같은 거리를 움직임
    var gaps = [], debt = 0;
    function even(s) {
      gaps.push(s); if (gaps.length > 15) gaps.shift();
      var mid = gaps.slice().sort(function (a, b) { return a - b; })[gaps.length >> 1], near = gaps.filter(function (x) { return Math.abs(x - mid) < mid * 0.3; });
      gap = near.reduce(function (a, b) { return a + b; }, 0) / near.length; var n = Math.round(s / gap);
      if (gaps.length < 5 || !n || Math.abs(s - n * gap) > gap * 0.35) return s;
      debt += s - n * gap; var pay = debt * 0.05; debt -= pay;  // 어긋난 만큼은 조금씩 갚아서 실제 시간과 벌어지지 않게
      return n * gap + pay;
    }
    function loop(t) {
      if (mode !== 'run') return;
      // 지난 시간을 남김없이 나눠 씀. 남겨 두면 화면마다 움직이는 거리가 들쭉날쭉해서 버벅여 보임
      var s = Math.max(0, Math.min(0.1, (t - last) / 1000)), n, i, t0 = meter && performance.now(), real = t - last; last = t;
      if (s) { s = even(s); n = Math.max(1, Math.round(s / STEP)); }
      for (i = 0; s && i < n && !g.over && !g.open; i++) g.step(s / n);
      draw();
      if (meter) meter(real, performance.now() - t0);
      if (g.open) return openShop();
      if (g.over) return finish();
      frame = requestAnimationFrame(loop);
    }
    function openShop() {
      mode = 'shop';
      U.modal({
        title: '동전 상점', leave: true,
        html: '<p class="shop-top"><span class="shop-money"></span><span class="muted small">' + g.score + '점까지 왔어요. 쉬었다 가세요!</span></p><div class="shop-list"></div><div class="shop-go"><button type="button" class="btn btn-primary btn-block" data-close>계속 달리기</button></div>',
        onMount: function (root) {
          var wrap = root.parentNode, box = root.querySelector('.shop-list');
          // 뛰려고 누르던 손가락이나 스페이스바에 물건이 사지거나 창이 닫히지 않게: 손가락은 잠깐 막고, 키보드는 창 자체에 둠(Tab 으로 고름)
          wrap.style.pointerEvents = 'none'; setTimeout(function () { wrap.style.pointerEvents = ''; }, 600);
          root.tabIndex = -1; root.style.outline = 'none'; root.focus({ preventScroll: true });
          root.addEventListener('keydown', function (e) { if (e.target === root && e.code === 'Space') e.preventDefault(); });
          function show() {
            root.querySelector('.shop-money').innerHTML = icon('coins') + '<b>' + g.money + '</b>';
            box.innerHTML = ITEMS.map(function (i) {
              var why = g.why(i.id), n = i.until ? ' <em>다음 상점까지</em>' : i.id === 'shield' && g.shield ? ' <em class="have">' + g.shield + '개 있음</em>' : '';
              return '<button type="button" class="shop-item' + (why === '샀어요' ? ' got' : '') + '" data-buy="' + i.id + '"' + (why ? ' disabled' : '') + '><span class="shop-i">' + icon(i.icon) + '</span><span class="shop-t"><b>' + i.name + n + '</b><small>' + i.desc + '</small></span><span class="shop-p">' + (why && why !== '동전 부족' ? why : icon('coins') + i.price) + '</span></button>';
            }).join('');
            U.$$('[data-buy]', box).forEach(function (b) { b.onclick = function () { if (g.buy(b.dataset.buy)) { show(); draw(); var f = box.querySelector('[data-buy="' + b.dataset.buy + '"]'); (f && !f.disabled ? f : root).focus({ preventScroll: true }); } }; });
          }
          show();
        }
      }).then(function () { if (mode !== 'shop') return; g.leave(); run(); });
    }
    function run() { mode = 'run'; say(''); pad.textContent = '점프'; last = performance.now(); gaps = []; debt = 0; frame = requestAnimationFrame(loop); }
    function press() {
      if (mode === 'run') return g.jump();
      if (mode === 'shop') return;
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
      var gain = App.isMember() ? Math.floor(s / 100) : 0;
      say(head, (gain ? '포인트 +' + gain + ' · ' : '') + again);
      if (!App.isMember() || (!gain && s <= mine)) return;
      queue(s); var better = s > mine;
      try { await send(); if (ctx.alive()) { zoo(); if (better) board(); } }
      catch (e) { console.warn(e); if (mode === 'over') say(head, '기록과 포인트는 다음에 열 때 올릴게요. ' + again); }
    }
    function queue(s) { var key = RUNS + uid(); saveRuns(key, runs(key).concat({ id: uuid(), score: s })); }
    // 끝난 판을 하나씩 서버로. 끊기면 남겨 두었다가 다음에 다시 보냄
    function send() { return sending || (sending = flush().finally(function () { sending = null; })); }
    async function flush() {
      var key = RUNS + uid(), one, r;
      while ((one = runs(key)[0])) {
        try { r = await App.api.game.finish(one.id, one.score); mine = Math.max(mine, r.best); if (purse) purse.points = r.points; }
        catch (e) { if (e.code !== 'P0001') throw e; console.warn(e); } // 서버가 받지 않는 기록은 버림
        saveRuns(key, runs(key).filter(function (x) { return x.id !== one.id; }));
      }
    }

    /* 포인트와 동물 */
    function setPurse(w) { purse = w; skin = Animals.get(w.skin) ? w.skin : null; try { skin ? localStorage.setItem(SKIN + uid(), skin) : localStorage.removeItem(SKIN + uid()); } catch (e) { } if (mode !== 'run') draw(); zoo(); }
    function thumbs(root) {
      U.$$('canvas[data-face]', root).forEach(function (t) { var x = t.getContext('2d'), z = 3; t.width = 46 * z; t.height = 46 * z; x.scale(z, z); x.translate(3, 43); face(x, t.dataset.face === 'dino' ? null : t.dataset.face, 'stand'); });
    }
    function zoo() {
      var box = ctx.el.querySelector('[data-zoo]'); if (!box) return; if (!purse) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="zoo-card"><canvas data-face="' + (skin || 'dino') + '" aria-hidden="true"></canvas><div><b>' + icon('star') + purse.points + ' 포인트</b><span>점수 100점마다 1포인트가 쌓여요</span></div><button type="button" class="btn btn-sm btn-ghost">동물 고르기</button></div>';
      thumbs(box); box.querySelector('button').onclick = function () { this.blur(); pause(); pickAnimal(); };
    }
    function pickAnimal() {
      U.modal({
        title: '동물 친구들', leave: true, html: '<p class="shop-top"><span class="shop-money"></span><span class="muted small">부딪히는 크기는 모두 같아요</span></p><div class="zoo"></div>',
        onMount: function (root) {
          var box = root.querySelector('.zoo'), busy = false;
          function show() {
            root.querySelector('.shop-money').innerHTML = icon('star') + '<b>' + purse.points + '</b>';
            box.innerHTML = [{ id: 'dino', name: '공룡', price: 0 }].concat(Animals.list).map(function (a) {
              var on = (skin || 'dino') === a.id, own = !a.price || purse.skins.indexOf(a.id) >= 0;
              return '<button type="button" class="zoo-item' + (on ? ' on' : '') + (own ? '' : purse.points >= a.price ? ' can' : ' far') + '" data-a="' + a.id + '" aria-pressed="' + on + '"><canvas data-face="' + a.id + '" aria-hidden="true"></canvas><b>' + a.name + '</b><small>' + (on ? '쓰는 중' : own ? '고르기' : icon('star') + a.price) + '</small></button>';
            }).join('');
            thumbs(box);
            U.$$('[data-a]', box).forEach(function (b) { b.onclick = function () { choose(b.dataset.a); }; });
          }
          async function choose(id) {
            if (busy || id === (skin || 'dino')) return;
            var a = Animals.get(id), own = !a || purse.skins.indexOf(id) >= 0;
            if (!own && purse.points < a.price) return U.toast((a.price - purse.points) + '포인트가 더 필요해요.', 'error');
            if (!own && !(await U.confirm(a.name + ' 스킨을 ' + a.price + '포인트로 살까요?', '사기'))) return;
            busy = true;
            try { setPurse(await App.api.game.skin(id, !own)); if (!own) U.toast(a.name + ' 친구가 생겼어요!'); show(); } catch (e) { U.toast(U.errMsg(e), 'error'); }
            busy = false;
          }
          show();
        }
      });
    }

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
    App.onLeave(function () {
      // 달리다가 나가도 거기까지의 점수와 포인트는 남김
      if (/run|pause|shop/.test(mode) && g.score >= 100) { if (g.score > best) put(BEST, g.score); if (App.isMember()) { queue(g.score); send().catch(function (e) { console.warn(e); }); } }
      mode = 'left'; cancelAnimationFrame(frame); on.forEach(function (x) { x[0].removeEventListener(x[1], x[2]); });
    });

    /* 순위표 */
    async function board() {
      var box = ctx.el.querySelector('[data-board]'), list;
      if (!App.isMember()) {
        box.innerHTML = App.isLoggedIn() ? '<div class="card notice-card">' + icon('clock') + '<div><b>가입 승인 대기 중</b><p class="muted small">승인되면 순위에 오르고 포인트로 동물을 살 수 있어요.</p></div></div>' : App.needLogin('로그인하면 순위에 오르고 포인트를 모아 동물을 살 수 있어요.');
        return;
      }
      try {
        list = await App.api.game.ranks();
        var me = list.filter(function (r) { return r.mine; })[0]; mine = me ? me.best : 0;
        if (get(WAIT) > mine) queue(get(WAIT)); put(WAIT, 0);
        if (runs(RUNS + uid()).length) { await send(); list = await App.api.game.ranks(); }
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
    if (App.isMember() && ctx.alive()) try { var w = await App.api.game.wallet(); if (ctx.alive()) setPurse(w); } catch (e) { console.warn(e); }
  }, { title: '게임' });
})();
