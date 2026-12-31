/* =====================================================================
 * 데모 모드 데이터 레이어 — 브라우저 localStorage 에 저장
 *  config.js 에 Supabase 정보가 없을 때 자동으로 사용됩니다.
 *  (Supabase 모드와 동일한 함수 이름/동작을 흉내 냅니다)
 * ===================================================================== */
window.createDemoApi = function (DEFAULTS) {
  var KEY = 'into_demo_db_v3';
  var SKEY = 'into_demo_session_v1';
  var listeners = [];

  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function now() { return new Date().toISOString(); }
  function hash(pw) { // 데모 전용(보안 목적 아님)
    var h = 0; pw = 'into:' + pw;
    for (var i = 0; i < pw.length; i++) { h = ((h << 5) - h + pw.charCodeAt(i)) | 0; }
    return 'h' + (h >>> 0).toString(36);
  }

  function seedDB() {
    var t = Date.now();
    var ago = function (days, hours) { return new Date(t - days * 864e5 - (hours || 0) * 36e5).toISOString(); };
    var thisSunday = U.sundayOf(new Date());
    var lastSunday = U.ymd(new Date(U.toDate(thisSunday).getTime() - 7 * 864e5));
    var db = {
      seq: { profiles: 10, notices: 10, weekly_questions: 10, answers: 10, qna: 10, inquiries: 10, photos: 100, scores: 1, setlists: 1 },
      profiles: [
        { id: 'u-admin', email: 'admin@into.demo', pw: hash('into1234'), name: '관리자', phone: '010-0000-0000', role: 'admin', status: 'active', created_at: ago(30) },
        { id: 'u-member', email: 'member@into.demo', pw: hash('into1234'), name: '김인투', phone: '010-1234-5678', role: 'member', status: 'active', teams: ['worship'], created_at: ago(12) },
        { id: 'u-2', email: 'grace@into.demo', pw: hash('into1234'), name: '이은혜', phone: '', role: 'member', status: 'active', created_at: ago(8) },
        { id: 'u-3', email: 'hope@into.demo', pw: hash('into1234'), name: '박소망', phone: '010-2222-3333', role: 'member', status: 'pending', created_at: ago(1) }
      ],
      content: {},
      notices: [
        { id: 1, title: '인투처치 앱이 열렸어요', body: '홈 화면에 추가해서 앱처럼 사용해 보세요.\n매주 [이번 주 질문]에 나눔을 남기고, 궁금한 것은 [질문 게시판]에 올려 주세요.', image_url: '', link_url: '', pinned: true, published: true, created_at: ago(2) },
        { id: 2, title: '주일 예배 안내', body: '매주 주일 오후 2시 INTO WORSHIP, 오후 3시 INTO TABLE로 모입니다.\n장소: STEADFAST COFFEE & WORKS (성남시 분당구 판교공원로2길 22, 1층)', image_url: 'assets/photos/thumb/gallery-01.jpg', link_url: '', pinned: false, published: true, created_at: ago(5) }
      ],
      weekly_questions: [
        { id: 1, week_of: lastSunday, title: '말씀이 육신이 되어', sermon_title: '말씀이 육신이 되어', preacher: '김윤호 목사', scripture: '요한복음 1:14', scripture_text: '', body: '하나님은 멀리서 지켜보지 않으시고 우리 동네로 이사 오셨습니다.', questions: ['지난 한 주, 내 일상 속에서 하나님을 느꼈던 순간은 언제였나요?', '내가 "멀리서 지켜보기만" 하고 있는 관계가 있다면 어디일까요?'], application: '', prayer: '서로의 나눔을 듣고 한 사람씩 기도해 주세요.', image_url: '', attachment_url: '', attachment_name: '', publish_at: null, published: true, allow_anonymous: true, closed: false, created_at: ago(9) },
        { id: 2, week_of: thisSunday, title: '더 낮은 곳으로', sermon_title: '더 낮은 곳으로', preacher: '김윤호 목사', scripture: '빌립보서 2:6-8', scripture_text: '그는 근본 하나님의 본체시나 하나님과 동등됨을 취할 것으로 여기지 아니하시고 오히려 자기를 비워 종의 형체를 가지사 사람들과 같이 되셨고 사람의 모양으로 나타나사 자기를 낮추시고 죽기까지 복종하셨으니 곧 십자가에 죽으심이라 (개역한글)', body: '예수님은 높은 곳에 머물지 않고 가장 낮은 곳으로 들어오셨습니다. 복음은 언제나 아래로 흐릅니다.', questions: ['오늘 말씀에서 마음에 남은 한 구절은 무엇인가요? 왜 그 말씀이 남았나요?', '이번 주, 내가 "더 낮은 곳"으로 들어갈 수 있는 자리는 어디일까요?', '이번 한 주 실천할 한 가지를 나눠 주세요.'], application: '이번 주 내가 먼저 찾아갈 한 사람: ', prayer: '오른쪽에 앉은 사람을 위해 한 문장씩 기도해 주세요.', image_url: 'assets/photos/thumb/gallery-06.jpg', attachment_url: '', attachment_name: '', publish_at: null, published: true, allow_anonymous: true, closed: false, created_at: ago(1) },
        { id: 3, week_of: U.ymd(new Date(U.toDate(thisSunday).getTime() + 7 * 864e5)), title: '(예약) 다음 주 나눔지', sermon_title: '(예약) 다음 주 나눔지', preacher: '김윤호 목사', scripture: '', scripture_text: '', body: '', questions: [], application: '', prayer: '', image_url: '', attachment_url: '', attachment_name: '', publish_at: new Date(U.toDate(thisSunday).getTime() + 7 * 864e5 + 14 * 36e5).toISOString(), published: true, allow_anonymous: true, closed: false, created_at: ago(0, 1) }
      ],
      answers: [
        { id: 1, question_id: 1, user_id: 'u-2', author_name: '이은혜', body: '야근하고 들어오는 길에 동료가 건넨 따뜻한 커피 한 잔이요. 작은 친절 속에서 위로를 느꼈어요.', image_url: '', is_anonymous: false, created_at: ago(6) },
        { id: 2, question_id: 1, user_id: 'u-member', author_name: '익명', body: '아이를 재우고 혼자 식탁에 앉아 있던 밤, 오랜만에 기도가 나왔습니다.', image_url: '', is_anonymous: true, created_at: ago(5) },
        { id: 3, question_id: 2, question_no: 2, user_id: 'u-2', author_name: '이은혜', body: '회사에서 늘 혼자 점심 먹는 신입 동료에게 이번 주에는 먼저 말을 걸어 보려고 해요.', image_url: '', is_anonymous: false, created_at: ago(0, 5) }
      ],
      answer_likes: [{ answer_id: 1, user_id: 'u-member' }, { answer_id: 1, user_id: 'u-admin' }, { answer_id: 3, user_id: 'u-admin' }],
      qna: [
        { id: 1, user_id: 'u-member', author_name: '김인투', title: 'INTO TABLE은 처음 와도 참여할 수 있나요?', body: '예배 후에 모이는 INTO TABLE이 궁금합니다. 처음 방문한 사람도 함께해도 될까요?', image_url: '', is_private: false, reply: '물론입니다! 예배 후 오후 3시에 함께 식탁에 둘러앉아요. 처음 오신 분도 편하게 오시면 됩니다.', replied_at: ago(3), created_at: ago(4) },
        { id: 2, user_id: 'u-2', author_name: '이은혜', title: '개인적인 기도 제목이 있어요', body: '목사님께만 나누고 싶은 기도 제목입니다.', image_url: '', is_private: true, reply: null, replied_at: null, created_at: ago(1) }
      ],
      inquiries: [
        { id: 1, name: '홍길동', phone: '010-5555-6666', email: '', kind: '예배 참석', preferred_date: thisSunday, message: '판교에서 일하는 직장인인데 주일 예배에 참석해 보고 싶어요.', status: 'new', admin_memo: '', created_at: ago(0, 3) }
      ],
      scores: [],
      setlists: [],
      score_files: {},
      photos: DEFAULTS.photos.map(function (p, i) { var o = clone(p); o.id = i + 1; o.created_at = ago(20); return o; })
    };
    db.seq.photos = db.photos.length + 1;
    return db;
  }

  var db;
  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
    if (!db) { db = seedDB(); persist(); }
    return db;
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw new Error('브라우저 저장 공간이 가득 찼어요. (데모 모드) 사진 수를 줄여 주세요.'); }
  }
  function nextId(t) { var d = load(); var id = d.seq[t] || 1; d.seq[t] = id + 1; return id; }
  function find(t, id) { return load()[t].filter(function (r) { return String(r.id) === String(id); })[0]; }

  function sessionId() { try { return localStorage.getItem(SKEY); } catch (e) { return null; } }
  function me() {
    var id = sessionId(); if (!id) return null;
    var p = find('profiles', id);
    if (!p || p.status === 'withdrawn' || p.status === 'blocked') return null;
    return p;
  }
  function isAdmin() { var p = me(); return !!(p && p.role === 'admin' && p.status === 'active'); }
  function isMember() { var p = me(); return !!(p && p.status === 'active'); }
  function inTeam(t) { var p = me(); return !!(p && p.status === 'active' && (p.role === 'admin' || (p.teams || []).indexOf(t) >= 0)); }
  function needAdmin() { if (!isAdmin()) throw new Error('관리자만 할 수 있어요.'); }
  function needTeam() { if (!inTeam('worship')) throw new Error('찬양팀과 관리자만 할 수 있어요.'); }
  function needMember() {
    var p = me();
    if (!p) throw new Error('로그인이 필요해요.');
    if (p.status === 'pending') throw new Error('관리자 승인 후 이용할 수 있어요.');
    if (p.status !== 'active') throw new Error('이용이 제한된 계정이에요.');
    return p;
  }
  function gone(id) { var p = id && find('profiles', id); return !!p && p.status === 'blocked'; }   // 내보낸 사람: 남긴 글을 모두에게 숨김
  function publicProfile(p) { if (!p) return null; var o = clone(p); delete o.pw; return o; }
  function emit() { var s = sessionSnapshot(); listeners.forEach(function (cb) { try { cb(s); } catch (e) { } }); }
  function sessionSnapshot() { var p = me(); return p ? { user: { id: p.id, email: p.email }, profile: publicProfile(p) } : null; }
  function delay(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 60); }); }
  function byDesc(k) { return function (a, b) { return a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0; }; }

  function thisSunday() { return U.sundayOf(new Date()); }
  function popups() { var d = load(); if (!d.popups) d.popups = []; return d.popups; }  // 예전 데모 데이터에는 없던 표

  function wallet(id) { var d = load(), all = d.game_wallets = d.game_wallets || {}; return all[id] || (all[id] = { points: id === 'u-member' ? 45 : 0, skins: [], skin: null, recent: [] }); }

  // 달력 예시: 이번 달에 볼 것이 있도록 오늘을 기준으로 만듦
  function events() {
    var d = load(); if (d.events) return d.events;
    var day = function (n) { var t = new Date(); return U.ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)); }, sun = U.toDate(thisSunday()), first = U.ymd(new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() - 84)), id = 0;
    var row = function (title, kind, s, t, st, et, place, memo, rep, by) { return { id: ++id, title: title, kind: kind, starts_on: s, ends_on: t, start_time: st, end_time: et, place: place, memo: memo, repeats: rep, repeat_until: null, created_by: by, created_at: now() }; };
    d.events = [row('INTO WORSHIP', 'worship', first, first, '14:00', '15:00', 'STEADFAST COFFEE & WORKS', null, 'week', 'u-admin'), row('INTO TABLE', 'meet', first, first, '15:00', null, 'STEADFAST COFFEE & WORKS', '예배 후에 조별로 나눔을 해요.', 'week', 'u-admin'),
      row('수련회', 'event', day(5), day(7), '10:00', '17:00', '가평', '준비물: 세면도구, 편한 옷', null, 'u-admin'), row('판교 점심 번개', 'meet', day(1), day(1), '12:00', '13:00', '판교역 1번 출구', '직장인 누구나 오세요!', null, 'u-2'), row('성탄 연습', 'etc', day(0), day(0), '19:30', null, null, null, null, 'u-member')];
    d.seq.events = id + 1;
    [['u-admin', day(3)], ['u-2', day(9)]].forEach(function (x) { var p = find('profiles', x[0]); if (p && !p.birthday) { p.birthday = x[1].slice(5); p.birthday_open = true; } });
    persist(); return d.events;
  }

  // 설교 퀴즈 예시: 이번 주 나눔지에 세 문제
  function quizzes() {
    var d = load(); if (d.quizzes) return d;
    var cur = d.weekly_questions.filter(U.isReleased).sort(byDesc('week_of'))[0];
    d.quizzes = {}; d.quiz_results = [];
    if (cur && /2:6/.test(cur.scripture || '')) {
      d.quizzes[cur.id] = [
        { type: 'choice', q: '예수님은 자기를 비워 어떤 모습을 가지셨나요?', options: ['왕의 모습', '종의 모습', '제사장의 모습', '천사의 모습'], answer: 1, note: '“자기를 비워 종의 형체를 가지사” (빌립보서 2:7)' },
        { type: 'ox', q: '예수님은 십자가에 죽기까지 복종하셨다.', options: ['O', 'X'], answer: 0, note: '빌립보서 2장 8절 말씀이에요.' },
        { type: 'choice', q: '빌립보서를 쓴 사람은 누구인가요?', options: ['베드로', '요한', '바울'], answer: 2, note: '' }
      ];
      d.quiz_results = [{ question_id: cur.id, user_id: 'u-2', picks: [1, 0, 2] }, { question_id: cur.id, user_id: 'u-admin', picks: [1, 0, 1] }];
    }
    persist(); return d;
  }
  function quizScore(items, picks) { return items.filter(function (x, i) { return x.answer === picks[i]; }).length; }
  function quizOf(id) { return quizzes().quiz_results.filter(function (r) { return String(r.question_id) === String(id) && (find('profiles', r.user_id) || {}).status === 'active'; }); }

  // 매일 루틴 예시: 지난 며칠의 체크와 함께 나눈 큐티
  function dayAgo(n) { var t = new Date(); return U.ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() - n)); }
  function routines() {
    var d = load(); if (d.routine_checks) return d;
    var c = d.routine_checks = [], at = function (n) { return new Date(Date.now() - n * 36e5).toISOString(); };
    [['u-member', 1, 'bible pray qt'], ['u-member', 2, 'pray'], ['u-member', 3, 'bible qt'], ['u-member', 5, 'pray'], ['u-2', 0, 'bible pray qt'], ['u-2', 1, 'qt'], ['u-admin', 0, 'pray qt'], ['u-admin', 1, 'bible']].forEach(function (x) { x[2].split(' ').forEach(function (k) { c.push({ user_id: x[0], day: dayAgo(x[1]), kind: k }); }); });
    d.qt_notes = [
      { id: 1, user_id: 'u-member', day: dayAgo(3), passage: '마태복음 11:28-30', body: '쉬라고 부르시는 말씀이 오늘따라 크게 들렸다. 혼자 다 해내려던 마음을 내려놓는다.', shared_at: null },
      { id: 2, user_id: 'u-admin', day: dayAgo(1), passage: '시편 1편', body: '복 있는 사람은 시냇가에 심은 나무 같다고 합니다. 빨리 자라는 것보다 어디에 뿌리내렸는지가 먼저라는 걸 배웁니다.', shared_at: at(20) },
      { id: 3, user_id: 'u-2', day: dayAgo(0), passage: '빌립보서 4:6-7', body: '아무것도 염려하지 말라는 말씀 앞에서, 염려 대신 감사한 일 세 가지를 적어 봤어요.', shared_at: at(1) }
    ];
    d.qt_amens = [{ note_id: 2, user_id: 'u-2' }]; d.seq.qt_notes = 4;
    persist(); return d;
  }
  function openNote(id) { var n = routines().qt_notes.filter(function (x) { return x.id === id && x.shared_at && (find('profiles', x.user_id) || {}).status === 'active'; })[0]; if (!n) throw new Error('지금은 볼 수 없는 글이에요.'); return n; }

  function prayers() {
    var d = load(); if (d.prayers) return d.prayers;
    var last = U.ymd(new Date(U.toDate(thisSunday()).getTime() - 7 * 864e5)), t = now();
    var row = function (id, week, uid, name, body, by) { return { id: id, week_of: week, user_id: uid, person_name: name, body: body, created_by: by || uid, created_name: by ? '관리자' : name, edited_name: null, created_at: t, updated_at: t }; };
    var m = find('profiles', 'u-member');
    d.prayers = [row('p1', last, 'u-member', m ? m.name : '성도', '새로 시작한 일에 지혜를 주시도록'), row('p2', last, null, '박새봄', '부모님의 건강을 위해', 'u-admin'), row('p3', thisSunday(), null, '박새봄', '이번 주 면접을 담대하게 볼 수 있도록', 'u-admin')];
    // 기도나무가 비어 보이지 않게 예전 주의 예시도 함께
    var old = ['가족의 구원을 위해', '새 직장에 잘 적응하도록', '아이들이 건강하게 자라도록', '수술이 잘 되고 회복되도록', '말씀을 매일 읽는 습관', '진로를 정하는 데 지혜를', '이웃과의 관계 회복', '교회 새가족이 잘 정착하도록'], who = ['박새봄', '서지우', '최다온', '관리자', '정하늘', '한결'];
    d.prayer_checks = {}; d.prayer_answers = {};
    for (var i = 0; i < 34; i++) {
      var name = who[i % who.length], id = 'o' + i, wk = U.ymd(new Date(U.toDate(thisSunday()).getTime() - (2 + Math.floor(i / 5)) * 7 * 864e5));
      d.prayers.unshift(row(id, wk, name === '관리자' ? 'u-admin' : null, name, old[i % old.length], 'u-admin'));
      d.prayer_checks[id] = [[], ['u-2'], ['u-admin', 'u-2'], ['u-member'], ['u-member', 'u-2'], ['u-admin', 'u-2', 'u-member']][(i * 5 + (i >> 2)) % 6];
      if (i % 5 === 3) d.prayer_answers[id] = { by: 'u-admin', at: t };
    }
    persist(); return d.prayers;
  }
  function checks() { prayers(); var d = load(); if (!d.prayer_checks) d.prayer_checks = {}; if (!d.prayer_answers) d.prayer_answers = {}; return d; }
  function bible() {
    var d = load(); if (d.bible) return d.bible;
    var up = function (n) { return Array.from({ length: n }, function (_, i) { return i + 1; }); };
    d.bible = { 'u-2': { 1: up(50), 2: up(40), 3: up(27), 4: up(20), 8: up(4), 19: up(72), 20: up(31), 40: up(28), 41: up(16), 42: up(24), 43: up(21), 44: up(9), 45: up(16), 50: up(4), 59: up(5), 62: up(2) },
      'u-member': { 1: up(12), 19: up(23), 43: up(21), 45: up(5), 65: up(1) }, 'u-admin': { 1: up(50), 2: up(18), 17: up(10), 23: up(30), 40: up(28), 66: up(8) } };
    persist(); return d.bible;
  }

  var api = {
    mode: 'demo',

    auth: {
      current: function () { return delay(sessionSnapshot()); },
      isBlocked: function () { return gone(sessionId()); },
      onChange: function (cb) { listeners.push(cb); },
      signUp: async function (o) {
        var d = load();
        var email = (o.email || '').toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('이메일 형식을 확인해 주세요.');
        if ((o.password || '').length < 6) throw new Error('비밀번호는 6자 이상이어야 해요.');
        if (d.profiles.some(function (p) { return p.email === email; })) throw new Error('이미 가입된 이메일이에요.');
        var settings = (await api.content.getAll()).settings || {};
        var p = { id: 'u-' + U.uid(), email: email, pw: hash(o.password), name: o.name || email.split('@')[0], phone: o.phone || '', birthday: o.birthday || null, birthday_open: o.birthday_open !== false, role: 'member', status: settings.require_approval ? 'pending' : 'active', created_at: now() };
        d.profiles.push(p); persist();
        localStorage.setItem(SKEY, p.id); emit();
        return { needsConfirm: false, profile: publicProfile(p) };
      },
      signIn: async function (email, password) {
        var d = load(); email = (email || '').toLowerCase();
        var p = d.profiles.filter(function (x) { return x.email === email; })[0];
        if (!p || p.pw !== hash(password)) throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
        if (p.status === 'blocked') throw new Error('이용이 제한된 계정이에요. 교회로 문의해 주세요.');
        if (p.status === 'withdrawn') throw new Error('탈퇴한 계정이에요.');
        localStorage.setItem(SKEY, p.id); emit();
        return publicProfile(p);
      },
      signOut: async function () { localStorage.removeItem(SKEY); emit(); },
      resetPassword: async function () { throw new Error('데모 모드에서는 비밀번호 재설정 메일이 발송되지 않아요. (Supabase 연결 후 사용 가능)'); },
      updatePassword: async function (pw) {
        var p = me(); if (!p) throw new Error('로그인이 필요해요.');
        if ((pw || '').length < 6) throw new Error('비밀번호는 6자 이상이어야 해요.');
        p.pw = hash(pw); persist();
      }
    },

    profiles: {
      updateMe: async function (o) {
        var p = me(); if (!p) throw new Error('로그인이 필요해요.');
        if (o.name !== undefined) p.name = o.name;
        ['phone', 'birthday', 'birthday_open'].forEach(function (k) { if (o[k] !== undefined) p[k] = o[k]; });
        persist(); emit(); return publicProfile(p);
      },
      withdraw: async function () {
        var p = me(); if (!p) return;
        var rt = routines(), mine = function (x) { return x.user_id !== p.id; }; quizzes().quiz_results = quizzes().quiz_results.filter(mine); ['routine_checks', 'qt_notes', 'qt_amens'].forEach(function (t) { rt[t] = rt[t].filter(mine); });
        p.status = 'withdrawn'; p.name = '탈퇴한 회원'; p.phone = ''; p.birthday = null;
        persist(); localStorage.removeItem(SKEY); emit();
      },
      list: async function () { needAdmin(); return load().profiles.map(publicProfile).sort(byDesc('created_at')); },
      update: async function (id, o) {
        needAdmin(); var p = find('profiles', id); if (!p) throw new Error('회원을 찾을 수 없어요.');
        ['name', 'phone', 'role', 'status', 'teams'].forEach(function (k) { if (o[k] !== undefined) p[k] = o[k]; });
        persist(); emit(); return publicProfile(p);
      },
      remove: async function (id) {
        needAdmin(); var d = load();
        if (gone(id)) { // 내보낸 사람: 숨겨 둔 일정과 대신 적은 기도제목이 다시 보이지 않게 함께 지움
          d.events = events().filter(function (e) { return e.created_by !== id; });
          d.prayers = prayers().filter(function (a) { return a.created_by !== id; });
        }
        d.profiles = d.profiles.filter(function (p) { return p.id !== id; });
        d.answers = d.answers.filter(function (a) { return a.user_id !== id; });
        d.qna = d.qna.filter(function (a) { return a.user_id !== id; });
        d.prayers = prayers().filter(function (a) { return a.user_id !== id; });
        ['routine_checks', 'qt_notes', 'qt_amens'].forEach(function (t) { routines()[t] = routines()[t].filter(function (a) { return a.user_id !== id; }); });
        quizzes().quiz_results = quizzes().quiz_results.filter(function (a) { return a.user_id !== id; });
        d.removals = (d.removals || []).filter(function (r) { return r.user_id !== id; });
        persist();
      },
      kick: async function (id, reason) {
        needAdmin(); var d = load(), p = find('profiles', id);
        if (p.id === me().id) throw new Error('나 자신은 내보낼 수 없어요.');
        if (p.role === 'admin') throw new Error('관리자 권한을 먼저 해제해 주세요.');
        if (p.status !== 'active' && p.status !== 'pending') throw new Error('이미 내보냈거나 탈퇴한 회원이에요.');
        (d.removals = d.removals || []).unshift({ id: U.uid(), user_id: id, reason: reason, prev_status: p.status, removed_by: me().name, removed_at: now(), restored_by: null, restored_at: null });
        p.status = 'blocked'; persist();
      },
      restore: async function (id) {
        needAdmin(); var p = find('profiles', id), r = (load().removals || []).filter(function (x) { return x.user_id === id && !x.restored_at; })[0];
        if (!gone(id)) throw new Error('내보낸 회원이 아니에요.');
        if (r) { r.restored_by = me().name; r.restored_at = now(); }
        p.status = r ? r.prev_status : 'active'; persist();
      },
      removals: async function (id) { needAdmin(); return clone((load().removals || []).filter(function (r) { return r.user_id === id; })); },
      removedPosts: async function (id) {
        needAdmin(); if (!gone(id)) return [];
        var d = load(), by = function (k) { return function (x) { return x[k] === id; }; }, as = function (kind, f) { return function (x) { return { kind: kind, body: f(x), created_at: x.created_at }; }; };
        return d.answers.filter(by('user_id')).map(as('나눔', function (x) { return x.body; }))
          .concat(d.qna.filter(by('user_id')).map(as('질문', function (x) { return x.title + '\n' + x.body; })),
            prayers().filter(function (x) { return x.user_id === id || x.created_by === id; }).map(as('기도제목', function (x) { return x.body; })),
            events().filter(by('created_by')).map(as('일정', function (x) { return x.title + (x.memo ? '\n' + x.memo : ''); })),
            routines().qt_notes.filter(function (x) { return x.user_id === id && x.shared_at; }).map(as('큐티', function (x) { return x.passage + '\n' + x.body; }))).sort(byDesc('created_at'));
      }
    },

    content: {
      getAll: async function () {
        var d = load(), out = clone(DEFAULTS.content);
        Object.keys(d.content || {}).forEach(function (k) { out[k] = Object.assign({}, out[k] || {}, d.content[k]); });
        return out;
      },
      set: async function (key, value) { needAdmin(); load().content[key] = clone(value); persist(); }
    },

    notices: {
      list: async function (opt) {
        var all = opt && opt.all && isAdmin();
        return clone(load().notices.filter(function (n) { return all || n.published; })
          .sort(function (a, b) { return (b.pinned - a.pinned) || (a.created_at < b.created_at ? 1 : -1); }));
      },
      get: async function (id) { var n = find('notices', id); if (!n || (!n.published && !isAdmin())) throw new Error('글을 찾을 수 없어요.'); return clone(n); },
      save: async function (o) {
        needAdmin(); var d = load(), n;
        if (o.id) { n = find('notices', o.id); Object.assign(n, o, { updated_at: now() }); }
        else { n = Object.assign({ pinned: false, published: true, image_url: '', link_url: '' }, o, { id: nextId('notices'), created_at: now() }); d.notices.push(n); }
        persist(); return clone(n);
      },
      remove: async function (id) { needAdmin(); var d = load(); d.notices = d.notices.filter(function (n) { return String(n.id) !== String(id); }); persist(); }
    },

    popups: {
      active: async function () { return clone(popups().filter(function (p) { return Popup.status(p) === 'live'; }).sort(byDesc('created_at'))); },
      list: async function () { needAdmin(); return clone(popups().slice().sort(byDesc('created_at'))); },
      get: async function (id) {
        var p = popups().filter(function (x) { return String(x.id) === String(id); })[0];
        if (!p || (!isAdmin() && !p.show_popup && !p.pushed_at)) throw new Error('공지를 찾을 수 없어요.');
        return clone(p);
      },
      save: async function (o) {
        needAdmin(); var list = popups(), p;
        if (o.id) { p = list.filter(function (x) { return String(x.id) === String(o.id); })[0]; Object.assign(p, o, { updated_at: now() }); }
        else { p = Object.assign({ show_popup: true, pushed_at: null, push_count: 0 }, o, { id: nextId('popups'), created_at: now() }); list.push(p); }
        persist(); return clone(p);
      },
      remove: async function (id) { needAdmin(); var d = load(); d.popups = popups().filter(function (p) { return String(p.id) !== String(id); }); persist(); }
    },

    // 데모에는 알림 서버가 없어서 '이 기기'에만 시험 알림을 띄움
    push: {
      publicKey: async function () { return null; },
      subscribe: async function () { },
      unsubscribe: async function () { },
      deviceCount: async function () { return await Push.state() === 'on' ? 1 : 0; },
      send: async function (id) {
        needAdmin(); var p = popups().filter(function (x) { return String(x.id) === String(id); })[0];
        p.pushed_at = now(); p.push_count = 1; persist();
        var reg = await navigator.serviceWorker.ready;
        await reg.showNotification(p.title, { body: p.body, icon: 'assets/icons/icon-192.png', badge: 'assets/icons/badge-96.png', tag: 'popup-' + p.id, data: { url: './#/?popup=' + p.id } });
        return { sent: 1, failed: 0, removed: 0 };
      }
    },

    game: {
      ranks: async function () {
        var p = me(), d = load(), s = d.game_scores = d.game_scores || { 'u-2': 412, 'u-admin': 187 };
        if (!p || p.status !== 'active') return [];
        var rows = Object.keys(s).map(function (id) { var x = find('profiles', id); return x && x.status === 'active' ? { name: x.name, best: s[id], skin: (d.game_score_skins = d.game_score_skins || { 'u-2': 'cat', 'u-admin': 'dino' })[id] || null, mine: id === p.id, user_id: isAdmin() ? id : null } : null; }).filter(Boolean).sort(byDesc('best'));
        rows.forEach(function (r, i) { r.rank = i && rows[i - 1].best === r.best ? rows[i - 1].rank : i + 1; });
        return delay(rows);
      },
      finish: async function (run, score, skin) {
        var p = needMember(), d = load(), s = d.game_scores = d.game_scores || {}, w = wallet(p.id), gain = w.recent.indexOf(run) >= 0 ? 0 : Math.floor(score / 100);
        if (score > (s[p.id] || 0)) { (d.game_score_skins = d.game_score_skins || {})[p.id] = skin === 'dino' || w.skins.indexOf(skin) >= 0 ? skin : null; s[p.id] = score; }
        if (w.recent.indexOf(run) < 0) { w.points += gain; w.recent.unshift(run); w.recent = w.recent.slice(0, 30); }
        persist(); return { best: s[p.id], gained: gain, points: w.points };
      },
      wallet: async function () { var w = wallet(needMember().id); return delay({ points: w.points, skins: w.skins.slice(), skin: w.skin }); },
      skin: async function (id, buy) {
        var w = wallet(needMember().id), a = Animals.get(id); if (id !== 'dino' && !a) throw new Error('없는 동물이에요.');
        if (a && w.skins.indexOf(id) < 0) {
          if (!buy) throw new Error('아직 사지 않은 동물이에요.');
          if (w.points < a.price) throw new Error('포인트가 모자라요.');
          w.points -= a.price; w.skins.push(id);
        }
        w.skin = a ? id : null; persist(); return api.game.wallet();
      }
    },

    routine: {
      home: async function (day) {
        var p = needMember(), from = U.toDate(day), mine = {}, counts = {}, days = {}; from.setDate(from.getDate() - 6); from = U.ymd(from);
        routines().routine_checks.forEach(function (c) {
          if (c.day > day || (find('profiles', c.user_id) || {}).status !== 'active') return;
          if (c.user_id === p.id) days[c.day] = 1;
          if (c.day < from) return;
          if (c.user_id === p.id) (mine[c.day] = mine[c.day] || []).push(c.kind);
          if (c.day < dayAgo(7) || c.day > dayAgo(-1)) return;
          var n = counts[c.day] = counts[c.day] || {}; n[c.kind] = (n[c.kind] || 0) + 1;
        });
        var t = U.toDate(day), streak = 0; if (!days[day]) t.setDate(t.getDate() - 1);
        while (days[U.ymd(t)]) { streak++; t.setDate(t.getDate() - 1); }
        return delay({ mine: mine, counts: counts, streak: streak, days: Object.keys(days).length });
      },
      check: async function (day, kind, on) {
        var p = needMember(), d = routines(), rest = d.routine_checks.filter(function (c) { return !(c.user_id === p.id && c.day === day && c.kind === kind); }), had = rest.length < d.routine_checks.length;
        if (day < dayAgo(7) || day > dayAgo(-1)) throw new Error('지난 7일 안의 날만 체크할 수 있어요.');
        if (had === !!on) return delay(false);
        d.routine_checks = on ? rest.concat({ user_id: p.id, day: day, kind: kind }) : rest; persist(); return delay(true);
      },
      note: async function (day) { return (await api.routine.notes()).filter(function (n) { return n.day === day; })[0] || null; },
      notes: async function () { var p = needMember(); return delay(clone(routines().qt_notes.filter(function (n) { return n.user_id === p.id; }).sort(byDesc('day')))); },
      save: async function (o) {
        var p = needMember(), d = routines(), n = d.qt_notes.filter(function (x) { return x.user_id === p.id && x.day === o.day; })[0], near = o.day >= dayAgo(7) && o.day <= dayAgo(-1);
        if (!n && !near) throw new Error('지난 7일 안의 큐티만 새로 쓸 수 있어요.');
        if (!n) d.qt_notes.push(n = { id: d.seq.qt_notes++, user_id: p.id, day: o.day, shared_at: null, created_at: now() });
        n.passage = o.passage; n.body = o.body; n.shared_at = o.shared ? n.shared_at || now() : null; persist();
        if (near) await api.routine.check(o.day, 'qt', true);
        return clone(n);
      },
      removeNote: async function (id) { var p = needMember(), d = routines(); d.qt_notes = d.qt_notes.filter(function (n) { return !(n.id === id && n.user_id === p.id); }); persist(); },
      feed: async function (before) {
        var p = needMember(), d = routines(), ok = function (id) { return (find('profiles', id) || {}).status === 'active'; };
        return delay(d.qt_notes.filter(function (n) { return n.shared_at && ok(n.user_id) && (!before || n.shared_at < before); }).sort(byDesc('shared_at')).slice(0, 20).map(function (n) {
          var a = d.qt_amens.filter(function (x) { return x.note_id === n.id && ok(x.user_id); });
          return { id: n.id, name: find('profiles', n.user_id).name, mine: n.user_id === p.id, day: n.day, passage: n.passage, body: n.body, shared_at: n.shared_at, amens: a.length, amen: a.some(function (x) { return x.user_id === p.id; }) };
        }));
      },
      amen: async function (id, on) { var p = needMember(), d = routines(); openNote(id); d.qt_amens = d.qt_amens.filter(function (x) { return !(x.note_id === id && x.user_id === p.id); }).concat(on ? { note_id: id, user_id: p.id } : []); persist(); },
      unshare: async function (id) { needAdmin(); routines().qt_notes.forEach(function (n) { if (n.id === id) n.shared_at = null; }); persist(); }
    },

    bible: {
      shelf: async function () {
        var p = needMember(), b = bible(), all = {}, out = { together: {}, mine: clone(b[p.id] || {}), people: [] };
        Object.keys(b).forEach(function (id) {
          var u = find('profiles', id), books = {}, sum = 0; if (!u || u.status !== 'active') return;
          Object.keys(b[id]).forEach(function (k) { books[k] = b[id][k].length; sum += books[k]; b[id][k].forEach(function (c) { (all[k] = all[k] || {})[c] = 1; }); });
          if (sum) out.people.push({ name: u.name, mine: id === p.id, total: sum, books: books });
        });
        Object.keys(all).forEach(function (k) { out.together[k] = Object.keys(all[k]).length; });
        out.people.sort(byDesc('total')); return delay(out);
      },
      mark: async function (book, add, remove) {
        var p = needMember(), b = bible(), m = b[p.id] = b[p.id] || {}, s = {};
        (m[book] || []).concat(add).forEach(function (c) { s[c] = 1; }); remove.forEach(function (c) { delete s[c]; });
        m[book] = Object.keys(s).map(Number); if (!m[book].length) delete m[book]; persist(); return clone(m[book] || []);
      }
    },

    prayers: {
      list: async function (week) {
        var p = needMember();
        return delay(clone(prayers().filter(function (x) { return x.week_of === week && !gone(x.user_id) && !gone(x.created_by); })).map(function (x) { x.mine = x.user_id === p.id; x.can_delete = x.mine || x.created_by === p.id || isAdmin(); return x; }));
      },
      listMine: async function () { var p = needMember(); return clone(prayers().filter(function (x) { return x.user_id === p.id; }).sort(byDesc('week_of'))); },
      save: async function (o) {
        var p = needMember(), x;
        if (o.id) {
          x = prayers().filter(function (y) { return y.id === o.id; })[0];
          if (!x || x.updated_at !== o.updated_at) throw Object.assign(new Error('그 사이 다른 분이 고치거나 지웠어요. 새로 불러왔으니 확인해 주세요.'), { code: 'changed' });
          x.body = o.body; x.updated_at = now(); x.edited_name = x.user_id === p.id ? null : p.name;
        } else {
          var same = o.person_name ? load().profiles.filter(function (y) { return y.name === o.person_name && y.status === 'active'; }) : [p], t = now();
          x = { id: 'p' + U.uid(), week_of: o.week_of, user_id: same.length === 1 ? same[0].id : null, person_name: o.person_name || p.name, body: o.body, created_by: p.id, created_name: p.name, edited_name: null, created_at: t, updated_at: t };
          prayers().push(x);
        }
        persist(); return clone(x);
      },
      remove: async function (id) { needMember(); var d = load(); d.prayers = prayers().filter(function (x) { return x.id !== id; }); persist(); },
      marks: async function (weeks) {
        var p = needMember(), d = checks();
        return prayers().filter(function (x) { return !weeks || weeks.indexOf(x.week_of) >= 0; }).map(function (x) {
          var c = (d.prayer_checks[x.id] || []).filter(function (u) { return find('profiles', u) && !gone(u); }), a = d.prayer_answers[x.id];
          return { id: x.id, names: c.map(function (u) { return find('profiles', u).name; }), me: c.indexOf(p.id) >= 0, answered_at: a ? a.at : null, answered_name: a ? (find('profiles', a.by) || {}).name : null, can_undo: !!a && (isAdmin() || [a.by, x.user_id, x.created_by].indexOf(p.id) >= 0) };
        });
      },
      tree: async function () {
        var p = needMember(), by = {}; (await api.prayers.marks()).forEach(function (m) { by[m.id] = m; });
        return delay(clone(prayers().filter(function (x) { return !gone(x.user_id) && !gone(x.created_by); })).map(function (x) { x.mine = x.user_id === p.id; return Object.assign(x, by[x.id]); }).sort(byDesc('week_of')));
      },
      pray: async function (id, on) { var p = needMember(), d = checks(), c = (d.prayer_checks[id] || []).filter(function (u) { return u !== p.id; }); d.prayer_checks[id] = on ? c.concat(p.id) : c; persist(); },
      answer: async function (id, on) { var p = needMember(), d = checks(); if (on) d.prayer_answers[id] = { by: p.id, at: now() }; else delete d.prayer_answers[id]; persist(); },
      reminder: async function () { var p = me(); return p && (load().prayer_reminders || {})[p.id] || null; },
      saveReminder: async function (o) { var p = needMember(), d = load(); (d.prayer_reminders = d.prayer_reminders || {})[p.id] = clone(o); persist(); }
    },

    // 데모에서는 유튜브 대신 예시 영상
    calendar: {
      range: async function (from, to) {
        var p = needMember();
        var ev = events().filter(function (e) { return !gone(e.created_by) && e.starts_on <= to && (e.repeats ? !e.repeat_until || e.repeat_until >= from || e.ends_on >= from : e.ends_on >= from); }).map(function (e) {
          var o = clone(e), by = find('profiles', e.created_by); o.author = by ? by.name : null; o.can_edit = isAdmin() || e.created_by === p.id; delete o.created_by; return o;
        });
        var bd = load().profiles.filter(function (x) { return x.status === 'active' && x.birthday && x.birthday_open !== false; }).map(function (x) { return { name: x.name, birthday: x.birthday, mine: x.id === p.id }; });
        return delay({ events: ev, birthdays: bd });
      },
      save: async function (o) {
        var p = needMember(), all = events(), d = load(), e;
        if (o.id) { e = all.filter(function (x) { return x.id === o.id; })[0]; if (!e || !(isAdmin() || e.created_by === p.id)) throw new Error('이미 지워졌거나 고칠 수 없는 일정이에요.'); }
        else { e = { id: d.seq.events++, created_by: p.id, created_at: now() }; all.push(e); }
        Object.assign(e, o, { id: e.id }); persist(); return delay({ id: e.id });
      },
      remove: async function (id) {
        var p = needMember(), d = load(), e = events().filter(function (x) { return x.id === id; })[0];
        if (!e || !(isAdmin() || e.created_by === p.id)) throw new Error('이미 지워졌거나 지울 수 없는 일정이에요.');
        d.events = d.events.filter(function (x) { return x.id !== id; }); persist();
      }
    },

    youtube: {
      status: async function () { return delay({ live: null, next: null }); },
      all: async function () {
        var pics = ['slide-05', 'gallery-10', 'slide-10', 'gallery-08', 'slide-04', 'slide-06'], sun = U.toDate(thisSunday()).getTime();
        return delay({ channel: { title: '인투처치', url: '' }, live: null, next: null, videos: pics.map(function (p, i) {
          var u = 'assets/photos/' + p + '.jpg', at = new Date(sun - (i + 1) * 7 * 86400000);
          return { id: 'demo' + i, demo: true, title: '[예시] ' + U.weekLabel(at) + ' 예배', state: 'none', at: at.toISOString(), sec: 3600 + i * 241, embed: true, thumb: u, cover: u };
        }) });
      }
    },

    questions: {
      list: async function (opt) {
        var all = opt && opt.all && isAdmin();
        return clone(load().weekly_questions.filter(function (q) { return all || U.isReleased(q); }).sort(byDesc('week_of')));
      },
      get: async function (id) { var q = find('weekly_questions', id); if (!q || (!U.isReleased(q) && !isAdmin())) throw new Error('나눔지를 찾을 수 없어요. (공개 전이거나 삭제됨)'); return clone(q); },
      current: async function () {
        var list = await api.questions.list();
        return list[0] || null;
      },
      save: async function (o) {
        needAdmin(); var d = load(), q;
        if (o.id) { q = find('weekly_questions', o.id); Object.assign(q, o, { updated_at: now() }); }
        else { q = Object.assign({ published: true, allow_anonymous: true, closed: false, body: '', scripture: '', image_url: '', questions: [] }, o, { id: nextId('weekly_questions'), created_at: now() }); d.weekly_questions.push(q); }
        persist(); return clone(q);
      },
      remove: async function (id) {
        needAdmin(); var d = load();
        d.weekly_questions = d.weekly_questions.filter(function (q) { return String(q.id) !== String(id); });
        var ids = d.answers.filter(function (a) { return String(a.question_id) === String(id); }).map(function (a) { return a.id; });
        d.answers = d.answers.filter(function (a) { return String(a.question_id) !== String(id); });
        d.answer_likes = d.answer_likes.filter(function (l) { return ids.indexOf(l.answer_id) < 0; });
        delete quizzes().quizzes[id]; d.quiz_results = d.quiz_results.filter(function (r) { return String(r.question_id) !== String(id); });
        persist();
      }
    },

    quiz: {
      get: async function (id) {
        var d = quizzes(), items = d.quizzes[id], w = find('weekly_questions', id), open = !!w && U.isReleased(w), p = me(); if (!items || (!open && !isAdmin())) return delay(null);
        if (!p || p.status !== 'active') return delay({ count: items.length });
        var r = quizOf(id), mine = r.filter(function (x) { return x.user_id === p.id; })[0];
        return delay(clone({ count: items.length, open: open, done: !!mine, people: r.length, picks: mine ? mine.picks : null, score: mine ? quizScore(items, mine.picks) : null,
          items: items.map(function (x) { return mine ? x : { type: x.type, q: x.q, options: x.options }; }) }));
      },
      submit: async function (id, picks) {
        var p = needMember(), d = quizzes(), items = d.quizzes[id], w = find('weekly_questions', id), gain = 0; if (!items || !w || !U.isReleased(w)) throw new Error('지금은 풀 수 없는 퀴즈예요.');
        if (picks.length !== items.length) throw new Error('모든 문제에 답해 주세요.');
        if (!quizOf(id).some(function (r) { return r.user_id === p.id; })) { d.quiz_results.push({ question_id: +id, user_id: p.id, picks: picks.slice() }); gain = quizScore(items, picks); wallet(p.id).points += gain; persist(); }
        return Object.assign(await api.quiz.get(id), { gained: gain });
      },
      edit: async function (id) {
        needAdmin(); var items = quizzes().quizzes[id] || [], r = quizOf(id);
        return delay(clone({ items: items, people: r.length, solved: quizzes().quiz_results.some(function (x) { return String(x.question_id) === String(id); }), right: items.map(function (x, i) { return r.filter(function (y) { return y.picks[i] === x.answer; }).length; }) }));
      },
      save: async function (id, items) {
        needAdmin(); var d = quizzes(), old = d.quizzes[id], shape = function (l) { return JSON.stringify(l.map(function (x) { return [x.type, x.options.length]; })); };
        if (old && d.quiz_results.some(function (x) { return String(x.question_id) === String(id); }) && shape(old) !== shape(items)) throw new Error('이미 푼 사람이 있어서 문제 수와 보기 수는 바꿀 수 없어요.');
        if (items.length) d.quizzes[id] = clone(items); else delete d.quizzes[id]; persist();
      }
    },

    answers: {
      listByQuestion: async function (qid) {
        if (!isMember()) return null; // null = 로그인 필요
        var d = load(), p = me(), admin = isAdmin();
        return d.answers.filter(function (a) { return String(a.question_id) === String(qid) && !gone(a.user_id); })
          .sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; })
          .map(function (a) {
            var o = clone(a);
            var likes = d.answer_likes.filter(function (l) { return l.answer_id === a.id && !gone(l.user_id); });
            o.like_count = likes.length;
            o.liked = likes.some(function (l) { return l.user_id === p.id; });
            o.mine = a.user_id === p.id;
            if (admin) { var au = find('profiles', a.user_id); o.real_name = au ? au.name : ''; }
            return o;
          });
      },
      listMine: async function () {
        var p = me(); if (!p) return [];
        var d = load();
        return d.answers.filter(function (a) { return a.user_id === p.id; }).sort(byDesc('created_at')).map(function (a) {
          var o = clone(a); var q = find('weekly_questions', a.question_id); o.question_title = q ? q.title : ''; o.week_of = q ? q.week_of : ''; return o;
        });
      },
      save: async function (o) {
        var p = needMember(), d = load(), a;
        var q = find('weekly_questions', o.question_id);
        if (!q || !U.isReleased(q)) throw new Error('아직 공개되지 않은 나눔지예요.');
        if (o.is_anonymous && !q.allow_anonymous) o.is_anonymous = false;
        if (o.id) {
          a = find('answers', o.id);
          if (!a || (a.user_id !== p.id && !isAdmin())) throw new Error('수정 권한이 없어요.');
          a.body = o.body; a.image_url = o.image_url || ''; a.is_anonymous = !!o.is_anonymous; a.question_no = o.question_no || null; a.updated_at = now();
        } else {
          if (q.closed) throw new Error('나눔이 마감된 질문이에요.');
          a = { id: nextId('answers'), question_id: q.id, question_no: o.question_no || null, user_id: p.id, body: o.body, image_url: o.image_url || '', is_anonymous: !!o.is_anonymous, created_at: now() };
          d.answers.push(a);
        }
        var au = find('profiles', a.user_id);
        a.author_name = a.is_anonymous ? '익명' : (au ? au.name : '');
        persist(); return clone(a);
      },
      remove: async function (id) {
        var p = me(), a = find('answers', id);
        if (!a || !p || (a.user_id !== p.id && !isAdmin())) throw new Error('삭제 권한이 없어요.');
        var d = load();
        d.answers = d.answers.filter(function (x) { return x.id !== a.id; });
        d.answer_likes = d.answer_likes.filter(function (l) { return l.answer_id !== a.id; });
        persist();
      },
      toggleLike: async function (id) {
        var p = needMember(), d = load(); id = +id;
        var has = d.answer_likes.some(function (l) { return l.answer_id === id && l.user_id === p.id; });
        if (has) d.answer_likes = d.answer_likes.filter(function (l) { return !(l.answer_id === id && l.user_id === p.id); });
        else d.answer_likes.push({ answer_id: id, user_id: p.id });
        persist(); return !has;
      },
      counts: async function () {
        needAdmin(); var c = {};
        load().answers.forEach(function (a) { c[a.question_id] = (c[a.question_id] || 0) + 1; });
        return c;
      }
    },

    qna: {
      list: async function () {
        var p = me(), admin = isAdmin(), member = isMember();
        if (!p) return null;
        return clone(load().qna.filter(function (q) { return !gone(q.user_id) && (admin || q.user_id === p.id || (!q.is_private && member)); }).sort(byDesc('created_at')))
          .map(function (q) { q.mine = q.user_id === p.id; return q; });
      },
      get: async function (id) {
        var p = me(), q = find('qna', id);
        if (!q || !p || gone(q.user_id)) throw new Error('글을 찾을 수 없어요.');
        if (!(isAdmin() || q.user_id === p.id || (!q.is_private && isMember()))) throw new Error('비공개 글이에요.');
        var o = clone(q); o.mine = q.user_id === p.id; return o;
      },
      listMine: async function () { var p = me(); if (!p) return []; return clone(load().qna.filter(function (q) { return q.user_id === p.id; }).sort(byDesc('created_at'))); },
      save: async function (o) {
        var p = needMember(), d = load(), q;
        if (o.id) {
          q = find('qna', o.id);
          if (!q || (q.user_id !== p.id && !isAdmin())) throw new Error('수정 권한이 없어요.');
          q.title = o.title; q.body = o.body; q.is_private = !!o.is_private; q.image_url = o.image_url || ''; q.updated_at = now();
        } else {
          q = { id: nextId('qna'), user_id: p.id, author_name: p.name, title: o.title, body: o.body, image_url: o.image_url || '', is_private: !!o.is_private, reply: null, replied_at: null, created_at: now() };
          d.qna.push(q);
        }
        persist(); return clone(q);
      },
      reply: async function (id, text) {
        needAdmin(); var q = find('qna', id);
        q.reply = text || null; q.replied_at = text ? now() : null; persist(); return clone(q);
      },
      remove: async function (id) {
        var p = me(), q = find('qna', id);
        if (!q || !p || (q.user_id !== p.id && !isAdmin())) throw new Error('삭제 권한이 없어요.');
        var d = load(); d.qna = d.qna.filter(function (x) { return x.id !== q.id; }); persist();
      }
    },

    inquiries: {
      create: async function (o) {
        if (!o.name) throw new Error('이름을 입력해 주세요.');
        var d = load();
        var r = { id: nextId('inquiries'), name: o.name, phone: o.phone || '', email: o.email || '', kind: o.kind || '예배 참석', preferred_date: o.preferred_date || null, message: o.message || '', status: 'new', admin_memo: '', created_at: now() };
        d.inquiries.push(r); persist(); return { id: r.id };
      },
      list: async function () { needAdmin(); return clone(load().inquiries.sort(byDesc('created_at'))); },
      update: async function (id, o) { needAdmin(); var r = find('inquiries', id); Object.assign(r, o, { updated_at: now() }); persist(); return clone(r); },
      remove: async function (id) { needAdmin(); var d = load(); d.inquiries = d.inquiries.filter(function (r) { return String(r.id) !== String(id); }); persist(); }
    },

    photos: {
      list: async function () { return clone(load().photos.sort(function (a, b) { return (b.sort || 0) - (a.sort || 0) || (a.created_at < b.created_at ? 1 : -1); })); },
      add: async function (o) {
        needAdmin(); var d = load();
        var maxSort = d.photos.reduce(function (m, p) { return Math.max(m, p.sort || 0); }, 0);
        var p = Object.assign({ caption: '', tag: '', thumb_url: '' }, o, { id: nextId('photos'), sort: maxSort + 1, created_at: now() });
        d.photos.push(p); persist(); return clone(p);
      },
      update: async function (id, o) { needAdmin(); var p = find('photos', id); Object.assign(p, o); persist(); return clone(p); },
      reorder: async function (ids) { needAdmin(); ids.forEach(function (id, i) { find('photos', id).sort = ids.length - i; }); persist(); },
      remove: async function (id) { needAdmin(); var d = load(); d.photos = d.photos.filter(function (p) { return String(p.id) !== String(id); }); persist(); }
    },

    storage: {
      // 데모: 이미지를 작게 줄여 dataURL 로 저장
      upload: async function (blob) {
        needAdmin();
        var small = blob.size > 350000 ? await U.resizeImage(new File([blob], 'x.jpg', { type: 'image/jpeg' }), 1000, 0.72) : blob;
        return U.blobToDataURL(small);
      }
    },

    scores: {
      list: async function () {
        if (!isMember()) return [];
        return clone((load().scores || []).slice().sort(function (a, b) { return a.title < b.title ? -1 : a.title > b.title ? 1 : 0; }));
      },
      get: async function (id) { needMember(); var r = find('scores', id); if (!r) throw new Error('악보를 찾을 수 없어요.'); return clone(r); },
      save: async function (o) {
        needTeam(); var d = load(); d.scores = d.scores || []; var r;
        if (o.id) { r = find('scores', o.id); Object.assign(r, o, { updated_at: now() }); }
        else { r = Object.assign({ sort_order: 0, pages: [] }, o, { id: nextId('scores'), created_at: now() }); d.scores.push(r); }
        persist(); return clone(r);
      },
      remove: async function (id) {
        needAdmin(); var d = load(), r = find('scores', id);
        d.scores = d.scores.filter(function (x) { return String(x.id) !== String(id); });
        if (r && d.score_files) { delete d.score_files[r.file_path]; (r.pages || []).forEach(function (p) { delete d.score_files[p]; }); }
        (d.setlists || []).forEach(function (sl) { sl.items = (sl.items || []).filter(function (it) { return String(it.score_id) !== String(id); }); });
        persist();
      },
      uploadFile: async function (file) {
        needTeam();
        if (file.size > 2.5 * 1024 * 1024) throw new Error('데모 모드에서는 2.5MB 이하 PDF만 올릴 수 있어요. (실제 운영에서는 30MB까지)');
        var d = load(); d.score_files = d.score_files || {};
        var path = 'demo/' + U.uid() + '.pdf';
        d.score_files[path] = await U.blobToDataURL(file); persist();
        return { path: path, size: file.size, name: file.name };
      },
      // 페이지 이미지 한 장 (여러 곡 PDF를 나눈 경우)
      uploadImage: async function (blob, path) {
        needTeam();
        var d = load(); d.score_files = d.score_files || {};
        path = 'demo/' + path;
        d.score_files[path] = await U.blobToDataURL(blob);
        try { persist(); } catch (e) { delete d.score_files[path]; throw new Error('데모 모드 저장 공간이 가득 찼어요. 실제 운영(Supabase)에서는 제한이 없어요.'); }
        return path;
      },
      removeFiles: async function (paths) { var d = load(); if (d.score_files) { (paths || []).forEach(function (p) { delete d.score_files[p]; }); persist(); } },
      removeFile: async function (path) { return api.scores.removeFiles([path]); },
      fetchBlob: async function (path) {
        needMember();
        var url = (load().score_files || {})[path]; if (!url) throw new Error('파일을 찾을 수 없어요.');
        return (await fetch(url)).blob();
      },
      fetchFile: async function (row) { return (await api.scores.fetchBlob(row.file_path)).arrayBuffer(); }
    },

    // 콘티: 날짜별 곡 순서
    setlists: {
      list: async function () {
        if (!isMember()) return [];
        return clone((load().setlists || []).slice().sort(byDesc('worship_date')));
      },
      get: async function (id) { needMember(); var d = load(); d.setlists = d.setlists || []; var r = find('setlists', id); if (!r) throw new Error('콘티를 찾을 수 없어요.'); return clone(r); },
      save: async function (o) {
        needTeam(); var d = load(); d.setlists = d.setlists || []; var r;
        if (!o.id && !o.worship_date) throw new Error('콘티 날짜를 정해 주세요.');
        if (o.id) { r = find('setlists', o.id); Object.assign(r, o, { updated_at: now() }); }
        else { r = Object.assign({ title: '', memo: '', items: [] }, o, { id: nextId('setlists'), created_at: now(), updated_at: now() }); d.setlists.push(r); }
        persist(); return clone(r);
      },
      remove: async function (id) { needAdmin(); var d = load(); d.setlists = (d.setlists || []).filter(function (x) { return String(x.id) !== String(id); }); persist(); }
    },

    // 나눔 조 나누기 (데모: 이 브라우저의 다른 탭끼리 실시간으로 맞춰짐)
    mix: (function () {
      var MK = 'into_demo_mix_v1';
      function rd() { try { return JSON.parse(localStorage.getItem(MK) || 'null') || { rooms: [], members: [], tokens: {}, seq: 1 }; } catch (e) { return { rooms: [], members: [], tokens: {}, seq: 1 }; } }
      function wr(m) { localStorage.setItem(MK, JSON.stringify(m)); try { new BroadcastChannel('into-mix').postMessage(Date.now()); } catch (e) { } }
      function room(m, id) { return m.rooms.filter(function (r) { return r.id === id; })[0]; }
      function canHost(r) { var p = me(); return !!(p && (r.host_id === p.id || p.role === 'admin')); }
      function needRoomHost(m, id) { var r = room(m, id); if (!r) throw new Error('방을 찾을 수 없어요.'); if (!canHost(r)) throw new Error('방을 연 사람만 할 수 있어요.'); return r; }
      var M = {
        listOpen: async function () {
          if (!isMember()) return [];
          var since = Date.now() - 12 * 3600 * 1000;
          return clone(rd().rooms.filter(function (r) { return r.status !== 'closed' && new Date(r.created_at).getTime() > since; }).sort(byDesc('created_at')));
        },
        open: async function (o) {
          needMember(); var m = rd(), code;
          var used = m.rooms.filter(function (r) { return r.status !== 'closed'; }).map(function (r) { return r.code; });
          do { code = String(1000 + Math.floor(Math.random() * 9000)); } while (used.indexOf(code) >= 0);
          var r = { id: 'mix-' + U.uid(), code: code, title: o.title || '나눔 조 나누기', host_id: me().id, status: 'open', group_count: o.group_count || 3, groups: [], round: 0, created_at: now(), updated_at: now() };
          m.rooms.push(r); wr(m); return clone(r);
        },
        byCode: async function (code) {
          var r = rd().rooms.filter(function (x) { return x.code === String(code) && x.status !== 'closed'; }).sort(byDesc('created_at'))[0];
          if (!r) return null; if (!isMember()) return { id: r.id, code: r.code, title: r.title, status: r.status, guest_only: true };
          return clone(r);
        },
        get: async function (id) { var r = room(rd(), id); if (!r || !isMember()) throw new Error('방을 찾을 수 없어요.'); return clone(r); },
        members: async function (id) { if (!isMember()) return []; return clone(rd().members.filter(function (x) { return x.room_id === id; })); },
        join: async function (id) {
          needMember(); var m = rd(), r = room(m, id), p = me();
          if (!r || r.status === 'closed') throw new Error('이미 끝난 조 나누기예요.');
          var ex = m.members.filter(function (x) { return x.room_id === id && x.user_id === p.id; })[0];
          if (ex) return clone(ex);
          var x = { id: m.seq++, room_id: id, user_id: p.id, name: p.name, is_leader: false, added_by_host: false, created_at: now() };
          m.members.push(x); wr(m); return clone(x);
        },
        leave: async function (id) { var m = rd(), p = me(); m.members = m.members.filter(function (x) { return !(x.room_id === id && p && x.user_id === p.id); }); wr(m); },
        addName: async function (id, name) {
          var m = rd(); needRoomHost(m, id); name = String(name || '').trim();
          if (!name) throw new Error('이름을 적어 주세요.');
          var x = { id: m.seq++, room_id: id, user_id: null, name: name.slice(0, 20), is_leader: false, added_by_host: true, created_at: now() };
          m.members.push(x); wr(m); return clone(x);
        },
        setLeader: async function (memberId, v) {
          var m = rd(), x = m.members.filter(function (y) { return y.id === memberId; })[0]; if (!x) return;
          needRoomHost(m, x.room_id); x.is_leader = !!v; wr(m);
        },
        remove: async function (memberId) {
          var m = rd(), x = m.members.filter(function (y) { return y.id === memberId; })[0]; if (!x) return;
          needRoomHost(m, x.room_id); m.members = m.members.filter(function (y) { return y !== x; }); wr(m);
        },
        update: async function (id, patch) { var m = rd(), r = needRoomHost(m, id); Object.assign(r, patch, { updated_at: now() }); wr(m); return clone(r); },
        guestJoin: async function (code, name) {
          var m = rd(); name = String(name || '').trim();
          if (!name || name.length > 20) throw new Error('이름을 1~20자로 적어 주세요.');
          var r = m.rooms.filter(function (x) { return x.code === String(code).trim() && x.status !== 'closed'; }).sort(byDesc('created_at'))[0];
          if (!r) throw new Error('참가 코드를 찾을 수 없어요. 숫자 4자리를 다시 확인해 주세요.');
          var x = { id: m.seq++, room_id: r.id, user_id: null, name: name, is_leader: false, added_by_host: false, created_at: now() }, tok = U.uid();
          m.members.push(x); m.tokens[x.id] = tok; wr(m);
          return { room_id: r.id, code: r.code, member_id: x.id, token: tok };
        },
        guestState: async function (memberId, token) {
          var m = rd(); if (m.tokens[memberId] !== token) return null;
          var x = m.members.filter(function (y) { return y.id === memberId; })[0]; if (!x) return null;
          var r = room(m, x.room_id); if (!r) return null;
          return { room: clone(r), me: x.id, members: clone(m.members.filter(function (y) { return y.room_id === r.id; })) };
        },
        guestLeave: async function (memberId, token) { var m = rd(); if (m.tokens[memberId] !== token) return; m.members = m.members.filter(function (y) { return y.id !== memberId; }); delete m.tokens[memberId]; wr(m); },
        // 데모 전용: 가상 참가자 넣기
        demoFill: async function (id, n) {
          var m = rd(); needRoomHost(m, id);
          var names = ['김은혜', '박소망', '이믿음', '최기쁨', '정평강', '강온유', '조사랑', '윤충성', '장자비', '임화평', '한양선', '오절제', '서빛나', '신하늘', '권새롬', '황다윗', '안요셉', '송한나', '류에스더', '전다니엘'];
          var have = m.members.filter(function (x) { return x.room_id === id; }).map(function (x) { return x.name; });
          names.filter(function (nm) { return have.indexOf(nm) < 0; }).slice(0, n || 8).forEach(function (nm) {
            m.members.push({ id: m.seq++, room_id: id, user_id: null, name: nm, is_leader: false, added_by_host: false, created_at: now() });
          });
          wr(m);
        },
        subscribe: function (id, cb) {
          var bc = null, t = setInterval(cb, 2500);
          function onStorage(e) { if (e.key === MK) cb(); }
          window.addEventListener('storage', onStorage);
          try { bc = new BroadcastChannel('into-mix'); bc.onmessage = cb; } catch (e) { }
          return function () { clearInterval(t); window.removeEventListener('storage', onStorage); if (bc) bc.close(); };
        }
      };
      return M;
    })(),

    stats: async function () {
      needAdmin(); var d = load(), wk = Date.now() - 7 * 864e5;
      var cur = await api.questions.current();
      return {
        members: d.profiles.filter(function (p) { return p.status === 'active' || p.status === 'pending'; }).length,
        pending: d.profiles.filter(function (p) { return p.status === 'pending'; }).length,
        newMembers: d.profiles.filter(function (p) { return new Date(p.created_at).getTime() > wk; }).length,
        inquiriesNew: d.inquiries.filter(function (r) { return r.status === 'new'; }).length,
        qnaWaiting: d.qna.filter(function (q) { return !q.reply; }).length,
        currentQuestion: cur,
        currentAnswers: cur ? d.answers.filter(function (a) { return a.question_id === cur.id; }).length : 0
      };
    },

    resetDemo: function () { localStorage.removeItem(KEY); localStorage.removeItem(SKEY); db = null; }
  };
  return api;
};
