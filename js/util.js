/* 공통 유틸리티 */
(function () {
  var U = {};

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  U.esc = function (s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  U.attr = U.esc;

  // 줄바꿈 유지 + URL 자동 링크
  U.text = function (s) {
    var html = U.esc(s || '');
    html = html.replace(/(https?:\/\/[^\s<]+)/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>';
    });
    return html.replace(/\n/g, '<br>');
  };

  U.pad = function (n) { return n < 10 ? '0' + n : '' + n; };

  U.toDate = function (v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { var p = v.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    return new Date(v);
  };

  U.ymd = function (d) {
    d = U.toDate(d) || new Date();
    return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate());
  };

  U.fmtDate = function (v, withTime) {
    var d = U.toDate(v); if (!d || isNaN(d)) return '';
    var s = d.getFullYear() + '.' + U.pad(d.getMonth() + 1) + '.' + U.pad(d.getDate());
    if (withTime) s += ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
    return s;
  };

  U.fmtRel = function (v) {
    var d = U.toDate(v); if (!d) return '';
    var diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return '방금 전';
    if (diff < 3600) return Math.floor(diff / 60) + '분 전';
    if (diff < 86400) return Math.floor(diff / 3600) + '시간 전';
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + '일 전';
    return U.fmtDate(d);
  };

  // 해당 날짜가 속한 주의 '주일(일요일)' — 일요일이면 그날, 아니면 다가오는 일요일
  U.sundayOf = function (d) {
    d = U.toDate(d) || new Date();
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var add = (7 - x.getDay()) % 7;
    x.setDate(x.getDate() + add);
    return U.ymd(x);
  };
  // 가장 최근 주일 — 일요일이면 그날, 월~토요일이면 지난 일요일
  U.lastSunday = function (d) {
    d = U.toDate(d) || new Date();
    return U.ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()));
  };
  U.weekLabel = function (weekOf) {
    var d = U.toDate(weekOf); if (!d) return '';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 주일';
  };

  // 나눔지 공개 시각: publish_at 이 있으면 그 시각, 없으면 해당 주 월요일 0시
  U.releaseAt = function (q) {
    if (!q) return null;
    if (q.publish_at) return new Date(q.publish_at);
    var d = U.toDate(q.week_of); if (!d) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6);
  };
  U.isReleased = function (q) { var r = U.releaseAt(q); return !!(q && q.published && r && r.getTime() <= Date.now()); };
  U.fmtWhen = function (v) {
    var d = U.toDate(v); if (!d) return '';
    var days = ['일', '월', '화', '수', '목', '금', '토'];
    return (d.getMonth() + 1) + '/' + d.getDate() + '(' + days[d.getDay()] + ') ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
  };
  // <input type="datetime-local"> 값 ↔ ISO
  U.toLocalInput = function (v) { var d = U.toDate(v); if (!d) return ''; return U.ymd(d) + 'T' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); };
  U.fromLocalInput = function (s) { if (!s) return null; var d = new Date(s); return isNaN(d) ? null : d.toISOString(); };

  U.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };

  U.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, me = this; clearTimeout(t); t = setTimeout(function () { fn.apply(me, a); }, ms); };
  };

  /* ---------- 끌어서 순서 바꾸기 (마우스·터치 공용) ----------
   * U.sortable(box, { item, handle, grab, onMove(from, to) })
   *  - handle: 손잡이. 터치는 여기를 잡아야 끌림 (사진을 잡으면 평소처럼 화면이 스크롤됨)
   *  - grab:   마우스는 여기를 바로 끌어도 됨
   *  - 손잡이에서 방향키를 누르면 한 칸씩 이동
   *  - onMove 는 자리가 실제로 바뀐 뒤에만 불림. 목록을 새로 그렸다면 새 box 를 돌려주면 됨
   * 칸 크기가 모두 같은 격자를 전제로 함 */
  U.sortable = function (box, o) {
    function items() { return U.$$(o.item, box); }
    function put(els, from, to) {
      box.insertBefore(els[from], to > from ? els[to].nextSibling : els[to]);
      return o.onMove(from, to) || box;
    }

    box.addEventListener('dragstart', function (e) { e.preventDefault(); });
    box.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!d || !e.target.closest(o.handle)) return;
      e.preventDefault();
      var els = items(), from = els.indexOf(e.target.closest(o.item)), to = from + d;
      if (to < 0 || to >= els.length) return;
      var h = U.$$(o.item, put(els, from, to))[to].querySelector(o.handle);
      if (h) h.focus();
    });

    box.addEventListener('pointerdown', function (e) {
      var byHandle = e.target.closest(o.handle), it = e.target.closest(o.item);
      if (!it || e.button || !e.isPrimary) return;
      if (!byHandle && !(e.pointerType === 'mouse' && e.target.closest(o.grab))) return;
      if (byHandle) e.preventDefault();
      var els = items(), from = els.indexOf(it), to = from, on = false, raf = 0, mid = null;
      var x0 = e.clientX, y0 = e.clientY, s0 = window.scrollY, x = x0, y = y0, pid = e.pointerId;

      function begin() {
        on = true; s0 = window.scrollY;
        mid = els.map(function (el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2 + s0]; });
        box.classList.add('sorting'); it.classList.add('drag');
        try { it.setPointerCapture(pid); } catch (err) { /* 없어도 동작 */ }
        raf = requestAnimationFrame(tick);
      }
      function place() {
        var dx = x - x0, dy = y - y0 + window.scrollY - s0, cx = mid[from][0] + dx, cy = mid[from][1] + dy, best = Infinity, t = from;
        it.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        mid.forEach(function (m, i) { var q = (m[0] - cx) * (m[0] - cx) + (m[1] - cy) * (m[1] - cy); if (q < best) { best = q; t = i; } });
        if (t === to) return;
        to = t;
        els.forEach(function (el, i) {
          if (i === from) return;
          var j = from < i && i <= to ? i - 1 : to <= i && i < from ? i + 1 : i;
          el.style.transform = j === i ? '' : 'translate(' + (mid[j][0] - mid[i][0]) + 'px,' + (mid[j][1] - mid[i][1]) + 'px)';
        });
      }
      // 화면 위·아래 끝으로 가져가면 자동으로 스크롤
      function tick() {
        var r = box.getBoundingClientRect(), up = 110 - y, down = y - (window.innerHeight - 110), v = 0;
        if (up > 0 && r.top < 80) v = -Math.min(18, 2 + up / 5);
        else if (down > 0 && r.bottom > window.innerHeight - 80) v = Math.min(18, 2 + down / 5);
        if (v) { window.scrollBy({ top: v, behavior: 'instant' }); place(); }
        raf = requestAnimationFrame(tick);
      }
      function move(ev) {
        if (ev.pointerId !== pid) return;
        x = ev.clientX; y = ev.clientY;
        if (!on && Math.abs(x - x0) + Math.abs(y - y0) > 5) begin();
        if (on) place();
      }
      function end(commit) {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', cancel);
        document.removeEventListener('keydown', esc);
        cancelAnimationFrame(raf);
        if (!on) return;
        box.classList.remove('sorting'); it.classList.remove('drag');
        els.forEach(function (el) { el.style.transform = ''; });
        // 놓을 때 생기는 클릭으로 사진이 크게 열리지 않게
        var stop = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
        box.addEventListener('click', stop, true);
        setTimeout(function () { box.removeEventListener('click', stop, true); }, 50);
        if (commit && to !== from) put(els, from, to);
      }
      function up(ev) { if (ev.pointerId === pid) end(true); }
      function cancel(ev) { if (ev.pointerId === pid) end(false); }
      function esc(ev) { if (ev.key === 'Escape') end(false); }
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', cancel);
      document.addEventListener('keydown', esc);
    });
  };

  /* ---------- 토스트 ---------- */
  U.toast = function (msg, type) {
    var box = U.$('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast-' + type : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2600);
    setTimeout(function () { el.remove(); }, 3100);
  };

  /* ---------- 모달 ---------- */
  U.modal = function (opts) {
    // opts: {title, html, wide, onMount(root, close), leave: 다른 화면으로 가면(뒤로 가기 등) 닫기}
    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.className = 'modal-wrap';
      wrap.innerHTML =
        '<div class="modal' + (opts.wide ? ' modal-wide' : '') + '" role="dialog" aria-modal="true">' +
        (opts.title ? '<div class="modal-head"><h3>' + U.esc(opts.title) + '</h3><button class="icon-btn" data-close aria-label="닫기">' + U.icon('close') + '</button></div>' : '') +
        '<div class="modal-body">' + (opts.html || '') + '</div></div>';
      document.body.appendChild(wrap);
      document.body.classList.add('no-scroll');
      requestAnimationFrame(function () { wrap.classList.add('show'); });
      function close(val) {
        wrap.classList.remove('show');
        document.body.classList.remove('no-scroll');
        setTimeout(function () { wrap.remove(); }, 200);
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('hashchange', onLeave);
        resolve(val);
      }
      function onKey(e) { if (e.key === 'Escape') close(null); }
      function onLeave() { close(null); }
      if (opts.leave) window.addEventListener('hashchange', onLeave);
      document.addEventListener('keydown', onKey);
      wrap.addEventListener('click', function (e) {
        if (e.target === wrap || e.target.closest('[data-close]')) close(null);
      });
      if (opts.onMount) opts.onMount(wrap.querySelector('.modal'), close);
    });
  };

  U.confirm = function (msg, okLabel, danger) {
    return U.modal({
      title: '확인',
      html: '<p class="confirm-msg">' + U.text(msg) + '</p><div class="modal-actions"><button class="btn btn-ghost" data-close>취소</button><button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + U.esc(okLabel || '확인') + '</button></div>',
      onMount: function (root, close) { root.querySelector('[data-ok]').onclick = function () { close(true); }; }
    }).then(function (v) { return v === true; });
  };

  // notes: 사진마다 아래에 보여 줄 글 (날짜·설명). 없어도 됨
  U.lightbox = function (urls, index, notes) {
    var i = index || 0;
    U.modal({
      wide: true, leave: true,
      html: '<div class="lightbox"><img alt=""><button class="lb-prev" aria-label="이전">' + U.icon('chevron-left') + '</button><button class="lb-next" aria-label="다음">' + U.icon('chevron-right') + '</button><button class="lb-close icon-btn" data-close aria-label="닫기">' + U.icon('close') + '</button><div class="lb-count"><b></b><span></span></div></div>',
      onMount: function (root) {
        root.classList.add('modal-lightbox');
        var img = root.querySelector('img'), cnt = root.querySelector('.lb-count span'), note = root.querySelector('.lb-count b');
        function show() { img.src = urls[i]; note.textContent = (notes && notes[i]) || ''; cnt.textContent = (i + 1) + ' / ' + urls.length; }
        root.querySelector('.lb-prev').onclick = function () { i = (i - 1 + urls.length) % urls.length; show(); };
        root.querySelector('.lb-next').onclick = function () { i = (i + 1) % urls.length; show(); };
        var sx = null;
        img.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
        img.addEventListener('touchend', function (e) {
          if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
          if (Math.abs(dx) > 40) { i = (i + (dx < 0 ? 1 : -1) + urls.length) % urls.length; show(); }
        });
        show();
      }
    });
  };

  /* ---------- 이미지: 업로드 전 리사이즈 ---------- */
  U.resizeImage = function (file, maxSide, quality) {
    maxSide = maxSide || 1600; quality = quality || 0.82;
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) return reject(new Error('이미지 파일만 올릴 수 있어요.'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, maxSide / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.round(w * s); c.height = Math.round(h * s);
        var x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('이미지 변환 실패')); }, 'image/jpeg', quality);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없어요.')); };
      img.src = url;
    });
  };

  /* ---------- 사진을 찍은 날짜 ----------
   * 사진 파일 안의 촬영 정보(EXIF)에서 'YYYY-MM-DD' 로 읽음. 없으면 null
   *  - 크기를 줄이면 이 정보가 사라지므로 원본 파일에서 읽어야 함
   *  - 카카오톡으로 받은 사진이나 화면 캡처에는 대개 들어 있지 않음 */
  function realDate(y, m, d) {
    var t = new Date(+y, +m - 1, +d);
    return +y >= 1990 && t.getMonth() === +m - 1 && t.getDate() === +d && t.getTime() < Date.now() + 864e5 ? y + '-' + m + '-' + d : null;
  }
  function exifDate(buf) {
    var b = new Uint8Array(buf), v = new DataView(buf);
    for (var i = 0; i < b.length - 14; i++) {
      // 'Exif' 0 0 다음에 II(또는 MM) 42 로 시작하는 곳 (JPEG 와 아이폰 HEIC 공통)
      if (b[i] !== 0x45 || b[i + 1] !== 0x78 || b[i + 2] !== 0x69 || b[i + 3] !== 0x66 || b[i + 4] || b[i + 5]) continue;
      var t = i + 6, le = b[t] === 0x49;
      if (v.getUint16(t + 2, le) !== 42) continue;
      var dir = function (off) {
        var o = {}, n = v.getUint16(t + off, le);
        for (var k = 0; k < n; k++) { var p = t + off + 2 + k * 12; o[v.getUint16(p, le)] = v.getUint32(p + 8, le); }
        return o;
      };
      var main = dir(v.getUint32(t + 4, le)), shot = main[0x8769] ? dir(main[0x8769]) : {};
      var at = [shot[0x9003], shot[0x9004], main[0x0132]]; // 찍은 시각 → 디지털로 만든 시각 → 파일 시각
      for (var j = 0; j < at.length; j++) {
        var m = at[j] && /^(\d{4})[:\-/.](\d{2})[:\-/.](\d{2})/.exec(String.fromCharCode.apply(null, b.subarray(t + at[j], t + at[j] + 10)));
        var d = m && realDate(m[1], m[2], m[3]); if (d) return d;
      }
      return null;
    }
    return null;
  }
  U.photoDate = async function (file) {
    var d = null;
    try { d = exifDate(await file.slice(0, 1 << 20).arrayBuffer()); } catch (e) { }
    if (d) return d;
    // 갤럭시·픽셀 카메라는 파일 이름이 찍은 날짜 (20260815_123456.jpg)
    var m = /^(?:IMG_|PXL_)?(\d{4})(\d{2})(\d{2})_\d{6}/.exec(file.name || '');
    return m ? realDate(m[1], m[2], m[3]) : null;
  };

  U.blobToDataURL = function (blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader(); r.onload = function () { resolve(r.result); }; r.onerror = reject; r.readAsDataURL(blob);
    });
  };

  /* ---------- CSV 내보내기 (엑셀 한글 깨짐 방지 BOM 포함) ---------- */
  U.downloadCSV = function (filename, headers, rows) {
    function cell(v) {
      if (v === null || v === undefined) v = '';
      v = String(v).replace(/"/g, '""');
      return /[",\n\r]/.test(v) ? '"' + v + '"' : v;
    }
    var lines = [headers.map(cell).join(',')].concat(rows.map(function (r) { return r.map(cell).join(','); }));
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };

  U.formData = function (form) {
    var o = {};
    U.$$('input, textarea, select', form).forEach(function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else if (el.type === 'file') { /* skip */ }
      else o[el.name] = el.value.trim();
    });
    return o;
  };

  U.busy = function (btn, on) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  };

  U.errMsg = function (e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || '오류가 발생했어요.');
    var map = {
      'Invalid login credentials': '이메일 또는 비밀번호가 맞지 않아요.',
      'Email not confirmed': '이메일 인증이 아직 완료되지 않았어요. 메일함을 확인해 주세요.',
      'User already registered': '이미 가입된 이메일이에요.',
      'Password should be at least 6 characters': '비밀번호는 6자 이상이어야 해요.',
      'Failed to fetch': '인터넷 연결을 확인해 주세요.', 'Load failed': '인터넷 연결을 확인해 주세요.', // 크롬, 사파리
      'new row violates row-level security policy': '권한이 없어요. (로그인/승인 상태를 확인해 주세요)'
    };
    for (var k in map) if (m.indexOf(k) >= 0) return map[k];
    return m;
  };

  /* ---------- 아이콘 (인라인 SVG) ---------- */
  var ICONS = {
    bell: '<path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    browse: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
    tree: '<path d="M12 21.5V11"/><path d="m12 17-3.2-2.8M12 14.6l2.8-2.5"/><path d="M8.4 17.6a4.4 4.4 0 0 1-3-7.7A4.7 4.7 0 0 1 9 4.3a4.5 4.5 0 0 1 7 .3 4.5 4.5 0 0 1 2.9 5.5 4.3 4.3 0 0 1-3.2 7.4"/>',
    news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2V5z"/><path d="M17 8h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 12h7M7 15h4"/>',
    question: '<path d="M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.6-5A8.5 8.5 0 1 1 21 12z"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6"/><circle cx="12" cy="16.6" r=".6" fill="currentColor"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    play: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="m10.3 9 5 3-5 3z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    trio: '<circle cx="12" cy="7.4" r="3.1"/><path d="M6.8 20c.5-4.2 2.6-6.2 5.2-6.2s4.7 2 5.2 6.2"/><circle cx="4.3" cy="10" r="2.1"/><circle cx="19.7" cy="10" r="2.1"/><path d="M1.2 18.2c.2-2 1.3-3.3 3.2-3.3M22.8 18.2c-.2-2-1.3-3.3-3.2-3.3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
    grip: '<path stroke-width="3" stroke-linecap="round" d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
    'to-top': '<path d="M5 4h14M12 20V9M7 13.5l5-5 5 5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    heart: '<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    map: '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
    'chevron-right': '<path d="m9 5 7 7-7 7"/>',
    'chevron-left': '<path d="m15 5-7 7 7 7"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    pin: '<path d="M9 4h6l-1 6 4 4H6l4-4-1-6z"/><path d="M12 14v7"/>',
    cake: '<path d="M4 21h16M5 21v-7.5A2.5 2.5 0 0 1 7.5 11h9a2.5 2.5 0 0 1 2.5 2.5V21"/><path d="M5 16c1.2 1.1 2.3 1.1 3.5 0s2.3-1.1 3.5 0 2.3 1.1 3.5 0 2.3-1.1 3.5 0M12 11V7.5M12 3.2c.9 1 1.3 1.7 1.3 2.3a1.3 1.3 0 0 1-2.6 0c0-.6.4-1.3 1.3-2.3z"/>',
    magnet: '<path d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0z"/><path d="M5 8h4M15 8h4"/>',
    coins: '<circle cx="9" cy="12" r="6"/><path d="M9 9.5v5M15.5 6.3a6 6 0 0 1 0 11.4"/>',
    rocket: '<path d="M12 3c3.5 2.5 4.5 6 4.5 9v4h-9v-4c0-3 1-6.5 4.5-9z"/><circle cx="12" cy="10" r="1.6"/><path d="M7.5 12 5 15v3l2.5-2M16.5 12l2.5 3v3l-2.5-2M10 19.5V21M14 19.5V21"/>',
    shrink: '<path d="m4 4 6 6M10 5v5H5M20 20l-6-6M14 19v-5h5"/>',
    star: '<path d="m12 4 2.4 5.1 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.8l5.6-.7z"/>',
    crown: '<path d="M5 19h14M5 15.5 3.5 7 8 10.5 12 5l4 5.5L20.5 7 19 15.5z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8c-2-4-6-4-6-1.5S10 8 12 8zm0 0c2-4 6-4 6-1.5S14 8 12 8z"/>',
    table: '<circle cx="12" cy="12" r="5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    letter: '<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    install: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.4 8 9 4.6-.6 8-4.5 8-9V6l-8-3z"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.2 6.2A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7z"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h14"/>'
  };
  U.icon = function (name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  };
  U.markSVG = function (cls) {
    return '<svg class="mark' + (cls ? ' ' + cls : '') + '" viewBox="14 14 199 440" fill="currentColor" aria-hidden="true"><circle cx="113.5" cy="48" r="34"/><path fill-rule="evenodd" d="M14 453.6V210a99.5 99.5 0 0 1 199 0v192zM60 328.5V216a53 53 0 0 1 106 0v140.5z"/></svg>';
  };

  window.U = U;
})();
