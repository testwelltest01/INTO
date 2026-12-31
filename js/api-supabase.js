/* =====================================================================
 * Supabase 모드 데이터 레이어
 *  config.js 의 SUPABASE_URL / SUPABASE_ANON_KEY 가 채워지면 사용됩니다.
 *  권한은 supabase/schema.sql 의 RLS 정책이 서버에서 강제합니다.
 * ===================================================================== */
window.createSupabaseApi = function (DEFAULTS, cfg) {
  var sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  var BUCKET = 'media';
  var state = { profile: null, user: null };
  var listeners = [];

  function ok(res) { if (res.error) throw res.error; return res.data; }
  function pick(o, keys) { var r = {}; keys.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k] === '' && /_url$|_date$|_at$/.test(k) ? null : o[k]; }); return r; }
  function redirectURL() { return location.origin + location.pathname; }
  function thisSunday() { return U.sundayOf(new Date()); }
  function isAdmin() { return !!(state.profile && state.profile.role === 'admin' && state.profile.status === 'active'); }
  function canEditScores() { return isAdmin() || (isMember() && (state.profile.teams || []).indexOf('worship') >= 0); }
  function isMember() { return !!(state.profile && state.profile.status === 'active'); }
  function needMember() {
    if (!state.user) throw new Error('로그인이 필요해요.');
    if (state.profile && state.profile.status === 'pending') throw new Error('관리자 승인 후 이용할 수 있어요.');
    if (!isMember()) throw new Error('이용이 제한된 계정이에요.');
  }

  async function snapshot() {
    var s = ok(await sb.auth.getSession()).session;
    if (!s) { state.user = null; state.profile = null; return null; }
    state.user = s.user;
    var p = ok(await sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle());
    state.blocked = !!p && p.status === 'blocked';
    if (!p || p.status === 'withdrawn' || state.blocked) {
      await sb.auth.signOut(); state.user = null; state.profile = null; return null;
    }
    state.profile = p;
    return { user: { id: s.user.id, email: s.user.email }, profile: p };
  }

  sb.auth.onAuthStateChange(function (event) {
    // supabase-js 권고: 콜백 안에서 바로 다른 호출을 하지 않고 다음 틱으로 미룸
    setTimeout(async function () {
      var snap = null;
      try { snap = await snapshot(); } catch (e) { }
      listeners.forEach(function (cb) { try { cb(snap, event); } catch (e) { } });
    }, 0);
  });

  var FIELDS = {
    notices: ['title', 'body', 'image_url', 'link_url', 'pinned', 'published'],
    weekly_questions: ['week_of', 'title', 'body', 'scripture', 'image_url', 'published', 'allow_anonymous', 'closed',
      'sermon_title', 'preacher', 'scripture_text', 'questions', 'application', 'prayer', 'attachment_url', 'attachment_name', 'publish_at'],
    inquiries: ['name', 'phone', 'email', 'kind', 'preferred_date', 'message'],
    photos: ['url', 'thumb_url', 'caption', 'tag', 'sort', 'taken_on'],
    scores: ['title', 'artist', 'song_key', 'memo', 'worship_date', 'sort_order', 'file_path', 'file_name', 'file_size', 'page_count', 'pages', 'youtube_url'],
    setlists: ['worship_date', 'title', 'memo', 'items'],
    events: ['title', 'kind', 'starts_on', 'ends_on', 'start_time', 'end_time', 'place', 'memo', 'repeats', 'repeat_until'],
    popups: ['title', 'body', 'image_url', 'link_url', 'show_popup', 'starts_at', 'ends_at']
  };

  async function saveRow(table, o) {
    var row = pick(o, FIELDS[table]);
    if (o.id) return ok(await sb.from(table).update(row).eq('id', o.id).select().single());
    return ok(await sb.from(table).insert(row).select().single());
  }

  // 알림 서버 함수 부르기 (실패하면 서버가 적어 준 한글 안내를 그대로 보여 줌)
  async function callPush(body) {
    var r = await sb.functions.invoke('push', { body: body });
    if (!r.error) return r.data;
    var msg = '';
    try { msg = (await r.error.context.json()).error; } catch (e) { }
    throw new Error(msg || '알림 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  // 유튜브 서버 함수 부르기. code 'no_key' 는 아직 유튜브 키를 넣지 않은 상태
  async function callYoutube(body) {
    var r = await sb.functions.invoke('youtube', { body: body });
    if (!r.error) return r.data;
    var d = {};
    try { d = await r.error.context.json(); } catch (e) { }
    var err = new Error(d.error || '영상을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'); err.code = d.code;
    throw err;
  }

  var api = {
    mode: 'supabase',
    client: sb,

    auth: {
      current: snapshot,
      isBlocked: function () { return !!state.blocked; },   // 마지막으로 확인했을 때 내보낸 계정이었는지
      onChange: function (cb) { listeners.push(cb); },
      signUp: async function (o) {
        var data = ok(await sb.auth.signUp({
          email: o.email, password: o.password,
          options: { data: { name: o.name, phone: o.phone || null, birthday: o.birthday || null, birthday_open: o.birthday_open !== false }, emailRedirectTo: redirectURL() }
        }));
        if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error('이미 가입된 이메일이에요.');
        if (!data.session) return { needsConfirm: true };
        return { needsConfirm: false, profile: (await snapshot() || {}).profile };
      },
      signIn: async function (email, password) {
        var u = ok(await sb.auth.signInWithPassword({ email: email, password: password })).user;
        var p = ok(await sb.from('profiles').select('*').eq('id', u.id).maybeSingle());
        if (!p && state.blocked) throw new Error('이용이 제한된 계정이에요. 교회로 문의해 주세요.'); // 위의 상태 확인(snapshot)이 먼저 로그아웃시킨 때
        if (!p) { await sb.auth.signOut(); throw new Error('회원 정보를 찾을 수 없어요. 관리자에게 문의해 주세요.'); }
        if (p.status === 'blocked') { await sb.auth.signOut(); throw new Error('이용이 제한된 계정이에요. 교회로 문의해 주세요.'); }
        if (p.status === 'withdrawn') { await sb.auth.signOut(); throw new Error('탈퇴한 계정이에요.'); }
        state.profile = p;
        return p;
      },
      signOut: async function () { await sb.auth.signOut(); state.user = null; state.profile = null; },
      resetPassword: async function (email) {
        ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectURL() }));
      },
      updatePassword: async function (pw) { ok(await sb.auth.updateUser({ password: pw })); }
    },

    profiles: {
      updateMe: async function (o) {
        if (!state.user) throw new Error('로그인이 필요해요.');
        var p = ok(await sb.from('profiles').update(pick(o, ['name', 'phone', 'birthday', 'birthday_open'])).eq('id', state.user.id).select().single());
        state.profile = p; return p;
      },
      withdraw: async function () {
        if (!state.user) return;
        ok(await sb.from('prayers').delete().eq('user_id', state.user.id)); // 기도제목은 남기지 않음
        ok(await sb.from('prayer_reminders').delete().eq('user_id', state.user.id));
        ok(await sb.from('game_scores').delete().eq('user_id', state.user.id));
        ok(await sb.rpc('quiz_forget')); // 퀴즈 기록과 게임 포인트는 함께 지움 (migrations/019)
        ok(await sb.from('prayer_checks').delete().eq('user_id', state.user.id));
        ok(await sb.from('bible_reads').delete().eq('user_id', state.user.id));
        ok(await sb.from('qt_amens').delete().eq('user_id', state.user.id));
        ok(await sb.from('qt_notes').delete().eq('user_id', state.user.id));
        ok(await sb.from('routine_checks').delete().eq('user_id', state.user.id));
        ok(await sb.from('profiles').update({ status: 'withdrawn', name: '탈퇴한 회원', phone: null, birthday: null }).eq('id', state.user.id));
        await api.auth.signOut();
      },
      list: async function () { return ok(await sb.from('profiles').select('*').order('created_at', { ascending: false })); },
      update: async function (id, o) { return ok(await sb.from('profiles').update(pick(o, ['name', 'phone', 'role', 'status', 'teams'])).eq('id', id).select().single()); },
      remove: async function (id) { ok(await sb.from('profiles').delete().eq('id', id)); },
      // 내보내기·다시 받기: 기록과 함께 DB 함수로만 바뀜 (migrations/017)
      kick: async function (id, reason) { ok(await sb.rpc('member_remove', { p_user: id, p_reason: reason })); },
      restore: async function (id) { ok(await sb.rpc('member_restore', { p_user: id })); },
      removals: async function (id) { return ok(await sb.from('member_removals').select('*').eq('user_id', id).order('removed_at', { ascending: false })); },
      removedPosts: async function (id) { return ok(await sb.rpc('member_removed_posts', { p_user: id })); }
    },

    content: {
      getAll: async function () {
        var rows = [];
        try { rows = ok(await sb.from('site_content').select('key,value')); } catch (e) { console.warn(e); }
        var out = JSON.parse(JSON.stringify(DEFAULTS.content));
        rows.forEach(function (r) { out[r.key] = Object.assign({}, out[r.key] || {}, r.value || {}); });
        return out;
      },
      set: async function (key, value) { ok(await sb.from('site_content').upsert({ key: key, value: value })); }
    },

    notices: {
      list: async function (opt) {
        var q = sb.from('notices').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false });
        if (!(opt && opt.all)) q = q.eq('published', true);
        return ok(await q);
      },
      get: async function (id) {
        var n = ok(await sb.from('notices').select('*').eq('id', id).maybeSingle());
        if (!n) throw new Error('글을 찾을 수 없어요.'); return n;
      },
      save: function (o) { return saveRow('notices', o); },
      remove: async function (id) { ok(await sb.from('notices').delete().eq('id', id)); }
    },

    // 앱을 켤 때 뜨는 팝업 공지 (휴대폰 알림 내용도 같은 글을 사용)
    popups: {
      active: async function () {
        return ok(await sb.from('popups').select('*').eq('show_popup', true)
          .or('ends_at.is.null,ends_at.gt.' + new Date().toISOString()).order('created_at', { ascending: false }).limit(20));
      },
      list: async function () { return ok(await sb.from('popups').select('*').order('created_at', { ascending: false })); },
      get: async function (id) {
        var p = ok(await sb.from('popups').select('*').eq('id', id).maybeSingle());
        if (!p) throw new Error('공지를 찾을 수 없어요.'); return p;
      },
      save: function (o) { return saveRow('popups', o); },
      remove: async function (id) { ok(await sb.from('popups').delete().eq('id', id)); }
    },

    // 휴대폰 알림 (Edge Function 'push')
    push: {
      publicKey: async function () { return (await callPush({ action: 'key' })).key; },
      subscribe: async function (s) { ok(await sb.rpc('push_subscribe', { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth })); },
      unsubscribe: async function (endpoint) { ok(await sb.rpc('push_unsubscribe', { p_endpoint: endpoint })); },
      deviceCount: async function () { return ok(await sb.rpc('push_device_count')) || 0; },
      send: async function (id) { return callPush({ action: 'send', id: id }); }
    },

    // 성경책장: 읽은 장은 DB 함수로 더하고 뺌
    bible: {
      shelf: async function () { needMember(); return ok(await sb.rpc('bible_shelf')); },
      mark: async function (book, add, remove) { needMember(); return ok(await sb.rpc('bible_mark', { p_book: book, p_add: add, p_remove: remove })); }
    },

    // 설교 퀴즈: 정답은 답을 낸 뒤에만 내려옴 (migrations/019). 방문자는 문제 수만 받음
    quiz: {
      get: async function (id) { return ok(await sb.rpc('quiz_get', { p_question_id: id })); },
      submit: async function (id, picks) { needMember(); return ok(await sb.rpc('quiz_submit', { p_question_id: id, p_picks: picks })); },
      edit: async function (id) { // 관리자: 정답까지 있는 문제와 문제별 맞힌 사람 수
        var r = await Promise.all([sb.from('quizzes').select('items').eq('question_id', id).maybeSingle(), sb.rpc('quiz_stats', { p_question_id: id })]), q = ok(r[0]), s = ok(r[1]);
        return { items: q ? q.items : [], people: s.people, solved: s.solved, right: s.right };
      },
      save: async function (id, items) { ok(await sb.rpc('quiz_save', { p_question_id: id, p_items: items })); }
    },

    // 매일 루틴과 큐티: 자기 글만 직접 읽고 지움. 적는 것과 함께 나눈 글은 DB 함수로 (migrations/018)
    routine: {
      home: async function (day) { needMember(); return ok(await sb.rpc('routine_home', { p_day: day })); },
      check: async function (day, kind, on) { needMember(); return ok(await sb.rpc('routine_check', { p_day: day, p_kind: kind, p_on: on })); },
      note: async function (day) { needMember(); return ok(await sb.from('qt_notes').select('id,day,passage,body,shared_at').eq('user_id', state.user.id).eq('day', day).maybeSingle()); },
      notes: async function () { needMember(); return ok(await sb.from('qt_notes').select('id,day,passage,body,shared_at').eq('user_id', state.user.id).order('day', { ascending: false })); },
      save: async function (o) { needMember(); return ok(await sb.rpc('qt_save', { p_day: o.day, p_passage: o.passage, p_body: o.body, p_shared: o.shared })); },
      removeNote: async function (id) { needMember(); ok(await sb.from('qt_notes').delete().eq('id', id).eq('user_id', state.user.id)); },
      feed: async function (before) { needMember(); return ok(await sb.rpc('qt_feed', { p_before: before || null })); },
      amen: async function (id, on) { needMember(); ok(await sb.rpc('qt_amen', { p_id: id, p_on: on })); },
      unshare: async function (id) { ok(await sb.rpc('qt_unshare', { p_id: id })); }
    },

    // 공룡 점프 순위: 점수는 DB 함수로만 올라가고, 개인 최고점보다 낮으면 무시됨
    game: {
      ranks: async function () { return ok(await sb.rpc('game_ranks')) || []; },
      // 한 판이 끝날 때(점수, 그때 쓴 동물): { best, gained, points }. 같은 판을 다시 보내도 포인트는 한 번만 쌓임
      finish: async function (run, score, skin) { needMember(); return ok(await sb.rpc('game_finish', { p_run: run, p_score: score, p_skin: skin || null })); },
      wallet: async function () { needMember(); return ok(await sb.rpc('game_wallet')); },
      skin: async function (id, buy) { needMember(); return ok(await sb.rpc('game_skin', { p_skin: id, p_buy: !!buy })); }
    },

    // 기도제목: 승인된 성도끼리 보고, 서로 추가·수정. 적고 고친 사람 이름은 DB 가 채움
    prayers: {
      list: async function (week) {
        needMember();
        return ok(await sb.from('prayers').select('*').eq('week_of', week).order('created_at', { ascending: true })).map(function (p) {
          p.mine = p.user_id === state.user.id;
          p.can_delete = p.mine || p.created_by === state.user.id || isAdmin(); return p;
        });
      },
      listMine: async function () { needMember(); return ok(await sb.from('prayers').select('*').eq('user_id', state.user.id).order('week_of', { ascending: false }).order('created_at', { ascending: true }).limit(60)); },
      save: async function (o) {
        needMember();
        if (!o.id) return ok(await sb.from('prayers').insert({ week_of: o.week_of, body: o.body, user_id: o.person_name ? null : state.user.id, person_name: o.person_name || state.profile.name || '이름 없음' }).select().single());
        // 여러 사람이 함께 고치므로, 내가 연 뒤에 바뀌었으면 덮어쓰지 않음
        var r = ok(await sb.from('prayers').update({ body: o.body }).eq('id', o.id).eq('updated_at', o.updated_at).select());
        if (!r.length) throw Object.assign(new Error('그 사이 다른 분이 고치거나 지웠어요. 새로 불러왔으니 확인해 주세요.'), { code: 'changed' });
        return r[0];
      },
      remove: async function (id) { if (!ok(await sb.from('prayers').delete().eq('id', id).select('id')).length) throw new Error('지울 수 없는 기도제목이에요.'); },
      // 기도했어요·응답 표시. weeks 가 없으면 지금까지 전부
      marks: async function (weeks) { needMember(); return ok(await sb.rpc('prayer_marks', { p_weeks: weeks || null })) || []; },
      // 기도나무: 최근 기도제목부터 500개
      tree: async function () {
        needMember();
        var r = await Promise.all([sb.from('prayers').select('id,week_of,user_id,person_name,body,created_at').order('week_of', { ascending: false }).order('created_at', { ascending: false }).limit(500), sb.rpc('prayer_marks', { p_weeks: null })]), by = {};
        (ok(r[1]) || []).forEach(function (m) { by[m.id] = m; });
        return ok(r[0]).map(function (p) { return Object.assign(p, { mine: p.user_id === state.user.id, names: [], me: false, answered_at: null }, by[p.id]); });
      },
      pray: async function (id, on) {
        needMember();
        ok(await (on ? sb.from('prayer_checks').upsert({ prayer_id: id, user_id: state.user.id }, { onConflict: 'prayer_id,user_id', ignoreDuplicates: true }) : sb.from('prayer_checks').delete().eq('prayer_id', id).eq('user_id', state.user.id)));
      },
      answer: async function (id, on) {
        needMember();
        ok(await (on ? sb.from('prayer_answers').upsert({ prayer_id: id, user_id: state.user.id }, { onConflict: 'prayer_id', ignoreDuplicates: true }) : sb.from('prayer_answers').delete().eq('prayer_id', id)));
      },
      reminder: async function () { return state.user ? ok(await sb.from('prayer_reminders').select('enabled,days,at_time').eq('user_id', state.user.id).maybeSingle()) : null; },
      saveReminder: async function (o) { needMember(); ok(await sb.from('prayer_reminders').upsert({ user_id: state.user.id, enabled: o.enabled, days: o.days, at_time: o.at_time })); }
    },

    // 실시간 예배·영상 목록 (Edge Function 'youtube')
    // 달력: 교회 일정과 성도 생일 (누가 보고 고칠 수 있는지는 DB 규칙이 정함)
    calendar: {
      range: async function (from, to) { needMember(); return ok(await sb.rpc('calendar', { p_from: from, p_to: to })); },
      save: async function (o) {
        needMember(); var row = pick(o, FIELDS.events);
        if (!o.id) return ok(await sb.from('events').insert(row).select('id').single());
        var r = ok(await sb.from('events').update(row).eq('id', o.id).select('id'));
        if (!r.length) throw new Error('이미 지워졌거나 고칠 수 없는 일정이에요.');
        return r[0];
      },
      remove: async function (id) { needMember(); if (!ok(await sb.from('events').delete().eq('id', id).select('id')).length) throw new Error('이미 지워졌거나 지울 수 없는 일정이에요.'); }
    },

    youtube: {
      status: function () { return callYoutube({}); },
      all: function () { return callYoutube({ all: true }); }
    },

    questions: {
      list: async function (opt) {
        var q = sb.from('weekly_questions').select('*').order('week_of', { ascending: false });
        if (opt && opt.all) return ok(await q);
        // 공개 시점은 DB 정책(RLS)이 막고, 화면에서도 한 번 더 걸러 줌
        return ok(await q.eq('published', true)).filter(U.isReleased);
      },
      get: async function (id) {
        var q = ok(await sb.from('weekly_questions').select('*').eq('id', id).maybeSingle());
        if (!q) throw new Error('나눔지를 찾을 수 없어요. (공개 전이거나 삭제됨)'); return q;
      },
      current: async function () {
        var rows = ok(await sb.from('weekly_questions').select('*').eq('published', true).order('week_of', { ascending: false }).limit(4));
        return rows.filter(U.isReleased)[0] || null;
      },
      save: function (o) { return saveRow('weekly_questions', o); },
      remove: async function (id) { ok(await sb.from('weekly_questions').delete().eq('id', id)); }
    },

    answers: {
      listByQuestion: async function (qid) {
        if (!isMember()) return null;
        var rows = ok(await sb.from('answers').select('*').eq('question_id', qid).order('created_at', { ascending: true }));
        var ids = rows.map(function (a) { return a.id; });
        var likes = ids.length ? ok(await sb.from('answer_likes').select('answer_id,user_id').in('answer_id', ids)) : [];
        var names = {};
        if (isAdmin() && rows.length) {
          var uids = rows.map(function (a) { return a.user_id; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; });
          ok(await sb.from('profiles').select('id,name').in('id', uids)).forEach(function (p) { names[p.id] = p.name; });
        }
        var uid = state.user && state.user.id;
        return rows.map(function (a) {
          var mine = likes.filter(function (l) { return l.answer_id === a.id; });
          a.like_count = mine.length;
          a.liked = mine.some(function (l) { return l.user_id === uid; });
          a.mine = a.user_id === uid;
          if (isAdmin()) a.real_name = names[a.user_id] || '';
          return a;
        });
      },
      listMine: async function () {
        if (!state.user) return [];
        var rows = ok(await sb.from('answers').select('*, weekly_questions(title, week_of)').eq('user_id', state.user.id).order('created_at', { ascending: false }));
        return rows.map(function (a) { var q = a.weekly_questions || {}; a.question_title = q.title; a.week_of = q.week_of; return a; });
      },
      save: async function (o) {
        needMember();
        var row = { body: o.body, image_url: o.image_url || null, is_anonymous: !!o.is_anonymous, question_no: o.question_no || null };
        if (o.id) return ok(await sb.from('answers').update(row).eq('id', o.id).select().single());
        row.question_id = o.question_id; row.user_id = state.user.id;
        return ok(await sb.from('answers').insert(row).select().single());
      },
      remove: async function (id) { ok(await sb.from('answers').delete().eq('id', id)); },
      toggleLike: async function (id) {
        needMember();
        var uid = state.user.id;
        var has = ok(await sb.from('answer_likes').select('answer_id').eq('answer_id', id).eq('user_id', uid)).length > 0;
        if (has) ok(await sb.from('answer_likes').delete().eq('answer_id', id).eq('user_id', uid));
        else ok(await sb.from('answer_likes').insert({ answer_id: id, user_id: uid }));
        return !has;
      },
      counts: async function () {
        var c = {};
        ok(await sb.from('answers').select('question_id')).forEach(function (a) { c[a.question_id] = (c[a.question_id] || 0) + 1; });
        return c;
      }
    },

    qna: {
      list: async function () {
        if (!state.user) return null;
        var uid = state.user.id;
        return ok(await sb.from('qna').select('*').order('created_at', { ascending: false })).map(function (q) { q.mine = q.user_id === uid; return q; });
      },
      get: async function (id) {
        var q = ok(await sb.from('qna').select('*').eq('id', id).maybeSingle());
        if (!q) throw new Error('글을 찾을 수 없거나 비공개 글이에요.');
        q.mine = state.user && q.user_id === state.user.id; return q;
      },
      listMine: async function () {
        if (!state.user) return [];
        return ok(await sb.from('qna').select('*').eq('user_id', state.user.id).order('created_at', { ascending: false }));
      },
      save: async function (o) {
        needMember();
        var row = { title: o.title, body: o.body, is_private: !!o.is_private, image_url: o.image_url || null };
        if (o.id) return ok(await sb.from('qna').update(row).eq('id', o.id).select().single());
        row.user_id = state.user.id;
        return ok(await sb.from('qna').insert(row).select().single());
      },
      reply: async function (id, text) { return ok(await sb.from('qna').update({ reply: text || null }).eq('id', id).select().single()); },
      remove: async function (id) { ok(await sb.from('qna').delete().eq('id', id)); }
    },

    inquiries: {
      // 비로그인 사용자는 select 권한이 없으므로 결과를 돌려받지 않는 insert 사용
      create: async function (o) { ok(await sb.from('inquiries').insert(pick(o, FIELDS.inquiries))); return {}; },
      list: async function () { return ok(await sb.from('inquiries').select('*').order('created_at', { ascending: false })); },
      update: async function (id, o) { return ok(await sb.from('inquiries').update(pick(o, ['status', 'admin_memo'])).eq('id', id).select().single()); },
      remove: async function (id) { ok(await sb.from('inquiries').delete().eq('id', id)); }
    },

    photos: {
      list: async function () { return ok(await sb.from('photos').select('*').order('sort', { ascending: false }).order('created_at', { ascending: false })); },
      add: async function (o) {
        var top = ok(await sb.from('photos').select('sort').order('sort', { ascending: false }).limit(1));
        o.sort = ((top[0] && top[0].sort) || 0) + 1;
        return ok(await sb.from('photos').insert(pick(o, FIELDS.photos)).select().single());
      },
      update: async function (id, o) { return ok(await sb.from('photos').update(pick(o, ['caption', 'tag', 'sort', 'taken_on'])).eq('id', id).select().single()); },
      // ids: 앞에서부터의 순서. 그 사이 지워진 사진은 건너뛰고, 새로 올라온 사진은 맨 앞에 둠
      reorder: async function (ids) {
        var rows = ok(await sb.from('photos').select('id,url,sort').order('sort', { ascending: false }).order('created_at', { ascending: false }));
        var at = {}; ids.forEach(function (id, i) { at[id] = i + 1; });
        var changed = rows.slice().sort(function (a, b) { return (at[a.id] || 0) - (at[b.id] || 0) || rows.indexOf(a) - rows.indexOf(b); })
          .map(function (r, i) { return { id: r.id, url: r.url, sort: rows.length - i, was: r.sort }; })
          .filter(function (r) { return r.sort !== r.was; })
          .map(function (r) { return { id: r.id, url: r.url, sort: r.sort }; });
        if (changed.length) ok(await sb.from('photos').upsert(changed)); // 한 번에 저장 (일부만 바뀌는 일 없음)
      },
      remove: async function (id) {
        var p = ok(await sb.from('photos').select('url,thumb_url').eq('id', id).maybeSingle());
        ok(await sb.from('photos').delete().eq('id', id));
        var mark = '/storage/v1/object/public/' + BUCKET + '/';
        var paths = [p && p.url, p && p.thumb_url].filter(function (u) { return u && u.indexOf(mark) >= 0; })
          .map(function (u) { return decodeURIComponent(u.split(mark)[1].split('?')[0]); });
        if (paths.length) await sb.storage.from(BUCKET).remove(paths);
      }
    },

    storage: {
      upload: async function (blob, folder) {
        if (!isAdmin()) throw new Error('사진은 관리자만 올릴 수 있어요.');
        var name = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        var path = isAdmin() ? 'admin/' + (folder || 'misc') + '/' + name : 'members/' + state.user.id + '/' + name;
        ok(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000', upsert: false }));
        return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
    },

    // 찬양팀 악보 (비공개 버킷 'scores') — PDF 원본 또는 페이지 이미지 목록
    scores: {
      list: async function () {
        return ok(await sb.from('scores').select('*').order('title', { ascending: true }));
      },
      get: async function (id) {
        var r = ok(await sb.from('scores').select('*').eq('id', id).maybeSingle());
        if (!r) throw new Error('악보를 찾을 수 없어요.'); return r;
      },
      save: function (o) { return saveRow('scores', o); },
      remove: async function (id) {
        var r = ok(await sb.from('scores').select('file_path, pages').eq('id', id).maybeSingle());
        ok(await sb.from('scores').delete().eq('id', id));   // 콘티에서는 DB 트리거가 자동으로 빼 줌
        var paths = r ? [r.file_path].concat(r.pages || []).filter(Boolean) : [];
        if (paths.length) await sb.storage.from('scores').remove(paths);
      },
      uploadFile: async function (file) {
        if (!canEditScores()) throw new Error('악보는 찬양팀과 관리자만 올릴 수 있어요.');
        if (file.size > 30 * 1024 * 1024) throw new Error('30MB 이하 PDF만 올릴 수 있어요.');
        var d = new Date(), path = d.getFullYear() + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.pdf';
        ok(await sb.storage.from('scores').upload(path, file, { contentType: 'application/pdf', cacheControl: '3600', upsert: false }));
        return { path: path, size: file.size, name: file.name };
      },
      uploadImage: async function (blob, path) {
        if (!canEditScores()) throw new Error('악보는 찬양팀과 관리자만 올릴 수 있어요.');
        ok(await sb.storage.from('scores').upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000', upsert: false }));
        return path;
      },
      removeFiles: async function (paths) { paths = (paths || []).filter(Boolean); if (paths.length) await sb.storage.from('scores').remove(paths); },
      removeFile: async function (path) { if (path) await sb.storage.from('scores').remove([path]); },
      fetchBlob: async function (path) { return ok(await sb.storage.from('scores').download(path)); },
      fetchFile: async function (row) { return (await api.scores.fetchBlob(row.file_path)).arrayBuffer(); }
    },

    // 콘티: 날짜별 곡 순서 (items = [{score_id, key, memo}])
    setlists: {
      list: async function () {
        return ok(await sb.from('setlists').select('*').order('worship_date', { ascending: false }).order('id', { ascending: false }));
      },
      get: async function (id) {
        var r = ok(await sb.from('setlists').select('*').eq('id', id).maybeSingle());
        if (!r) throw new Error('콘티를 찾을 수 없어요.'); return r;
      },
      save: function (o) {
        if (!o.id && !o.worship_date) return Promise.reject(new Error('콘티 날짜를 정해 주세요.'));
        return saveRow('setlists', o);
      },
      remove: async function (id) { ok(await sb.from('setlists').delete().eq('id', id)); }
    },

    // 나눔 조 나누기 (Supabase Realtime + 혹시 몰라 주기적으로 다시 읽기)
    mix: {
      listOpen: async function () {
        if (!isMember()) return [];
        var since = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
        return ok(await sb.from('mix_rooms').select('*').neq('status', 'closed').gte('created_at', since).order('created_at', { ascending: false }));
      },
      open: async function (o) {
        needMember(); var uid = state.user.id;
        for (var i = 0; i < 6; i++) {
          var code = String(1000 + Math.floor(Math.random() * 9000));
          var r = await sb.from('mix_rooms').insert({ code: code, title: o.title || '나눔 조 나누기', host_id: uid, group_count: o.group_count || 3 }).select().single();
          if (!r.error) return r.data;
          if (r.error.code !== '23505') throw r.error;
        }
        throw new Error('참가 코드를 만들지 못했어요. 다시 시도해 주세요.');
      },
      byCode: async function (code) {
        if (!isMember()) return { code: String(code), guest_only: true };
        return ok(await sb.from('mix_rooms').select('*').eq('code', String(code)).neq('status', 'closed').order('created_at', { ascending: false }).limit(1).maybeSingle());
      },
      get: async function (id) { var r = ok(await sb.from('mix_rooms').select('*').eq('id', id).maybeSingle()); if (!r) throw new Error('방을 찾을 수 없어요.'); return r; },
      members: async function (id) { return ok(await sb.from('mix_members').select('id, room_id, user_id, name, is_leader, added_by_host, created_at').eq('room_id', id).order('created_at').order('id')); },
      join: async function (id) {
        needMember(); var p = state.profile, r = await sb.from('mix_members').insert({ room_id: id, user_id: p.id, name: p.name || '이름 없음' }).select('id, room_id, user_id, name, is_leader, added_by_host, created_at').single();
        if (!r.error) return r.data;
        if (r.error.code === '23505') return ok(await sb.from('mix_members').select('id, room_id, user_id, name, is_leader, added_by_host, created_at').eq('room_id', id).eq('user_id', p.id).single());
        throw r.error;
      },
      leave: async function (id) { var p = state.profile; if (!p) return; ok(await sb.from('mix_members').delete().eq('room_id', id).eq('user_id', p.id)); },
      addName: async function (id, name) {
        name = String(name || '').trim(); if (!name) throw new Error('이름을 적어 주세요.');
        return ok(await sb.from('mix_members').insert({ room_id: id, name: name.slice(0, 20), added_by_host: true }).select('id').single());
      },
      setLeader: async function (memberId, v) { ok(await sb.from('mix_members').update({ is_leader: !!v }).eq('id', memberId)); },
      remove: async function (memberId) { ok(await sb.from('mix_members').delete().eq('id', memberId)); },
      update: async function (id, patch) { return ok(await sb.from('mix_rooms').update(patch).eq('id', id).select().single()); },
      guestJoin: async function (code, name) { return ok(await sb.rpc('mix_guest_join', { p_code: String(code), p_name: name })); },
      guestState: async function (memberId, token) { return ok(await sb.rpc('mix_guest_state', { p_member_id: memberId, p_token: token })); },
      guestLeave: async function (memberId, token) { ok(await sb.rpc('mix_guest_leave', { p_member_id: memberId, p_token: token })); },
      subscribe: function (id, cb) {
        var ch = null, t = setInterval(cb, 5000);
        try {
          ch = sb.channel('mix-' + id + '-' + Math.random().toString(36).slice(2, 7))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'mix_rooms', filter: 'id=eq.' + id }, cb)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'mix_members', filter: 'room_id=eq.' + id }, cb)
            .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'mix_members' }, cb)
            .subscribe();
        } catch (e) { }
        return function () { clearInterval(t); if (ch) try { sb.removeChannel(ch); } catch (e) { } };
      }
    },

    stats: async function () {
      function cnt(q) { return q.then(function (r) { if (r.error) throw r.error; return r.count || 0; }); }
      var wk = new Date(Date.now() - 7 * 864e5).toISOString();
      var cur = await api.questions.current();
      var res = await Promise.all([
        cnt(sb.from('profiles').select('id', { count: 'exact', head: true }).in('status', ['active', 'pending'])),
        cnt(sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
        cnt(sb.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', wk)),
        cnt(sb.from('inquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')),
        cnt(sb.from('qna').select('id', { count: 'exact', head: true }).is('reply', null)),
        cur ? cnt(sb.from('answers').select('id', { count: 'exact', head: true }).eq('question_id', cur.id)) : Promise.resolve(0)
      ]);
      return { members: res[0], pending: res[1], newMembers: res[2], inquiriesNew: res[3], qnaWaiting: res[4], currentQuestion: cur, currentAnswers: res[5] };
    }
  };
  return api;
};
