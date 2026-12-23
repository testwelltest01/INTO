/* =====================================================================
 * 공룡 게임의 동물 친구들 (포인트로 사는 스킨)
 *  - 값은 DB 의 game_skin_price 와 같아야 함 (실제 계산은 서버가 함)
 *  - 그림은 한 글자가 점 하나. 부딪히는 크기는 모든 동물이 공룡과 같아서 유리하거나 불리하지 않음
 * ===================================================================== */
(function () {
  var N = 20, M = 1;  // 그림 크기(점), 테두리 자리
  var LINE = '#423B36';
  var LEG4 = {
    stand: ['...LL.LL...LL.LL....', '...LL.LL...LL.LL....', '...LL.LL...LL.LL....'],
    run1: ['..LLL.LLL.LLL.LLL...', '..LL....L.LL....LL..', '.LL.......L.....LL..'],
    run2: ['....LLL.....LLL.....', '.....LLL....LLLL....', '....LL.L....L.LL....']
  };
  var LEG2 = {
    stand: ['.......OO..OO.......', '.......O...O........', '.......OOO.OOO......'],
    run1: ['......OO...OO.......', '.....OO.....OO......', '....OOO......OO.....'],
    run2: ['.......OO.OO........', '........O.O.........', '........OOOOO.......']
  };
  // K 눈·코, 나머지 글자는 동물마다 정한 색
  var LIST = [
    { id: 'chick', name: '병아리', price: 10, top: 2, legs: LEG2, color: { A: '#F5CB45', B: '#E0A92C', O: '#E07B2E', P: '#F0A08A' }, art: [
      '....................', '............A.A.....', '............AAA.....', '..........AAAAAAA...', '.........AAAAAAAAA..', '.........AAAAAKKAA..', '.........AAAAAKKAOO.', '.........AAAAAAAAOOO', '..A......AAAPPAAAOO.',
      '..AA.AAAAAAAAAAAA...', '..AAAAAAAAAAAAAA....', '...AAAABBBBBAAAA....', '...AAABBBBBAAAAA....', '....AAABBBAAAAAA....', '....AAAAAAAAAAA.....', '.....AAAAAAAAA......', '.......AAAAA........'] },
    { id: 'rabbit', name: '토끼', price: 15, top: 5, legs: LEG4, color: { A: '#FFFFFF', B: '#F2B8C0', L: '#F1ECE4', P: '#F2B8C0' }, art: [
      '..........AA..AA....', '..........ABA.ABA...', '..........ABA.ABA...', '..........ABA.ABA...', '..........ABAAABA...', '..........AAAAAAAA..', '.........AAAAAAAAAA.', '.........AAAKKAAKKA.', '.........AAAKKAAKKA.',
      '.........AAPAABAAPA.', '..........AAAAAAAA..', '.AA.AAAAAAAAAAAAA...', 'AAAAAAAAAAAAAAAA....', 'AAAAAAAAAAAAAAAA....', '.AAAAAAAAAAAAAAA....', '...AAAAAAAAAAAAA....', '...AAAAAAAAAAAA.....'] },
    { id: 'cat', name: '고양이', price: 20, top: 3, legs: LEG4, color: { A: '#8E959E', B: '#5F6670', L: '#8E959E', W: '#FFFFFF', G: '#8BC34A', P: '#F2A7B0' }, art: [
      '....................', '.........A......A...', '.........AA....AA...', '.........APA..APA...', '.........AAABBAAAA..', '.........AAABBAAAAA.', '.........AAGKAAGKAA.', '.A.......AAGKAAGKAA.', '.AA......AWWWPPWWWA.',
      '..AA.....AAWWWWWWA..', '..AA......AAAAAAA...', '..AAAABAABAABAAA....', '...AAABAABAABAAA....', '...AAABAABAABAAA....', '...AAAAAAAAAAAAA....', '...AAAAAWWWWWAAA....', '...AAAWWWWWWWAA.....'] },
    { id: 'dog', name: '강아지', price: 25, top: 4, legs: LEG4, color: { A: '#D9A066', B: '#8A5A33', L: '#D9A066', W: '#FFF6E8', R: '#D9534F' }, art: [
      '....................', '....................', '..........AAAAAAA...', '.........BAAAAAAAB..', '........BBAAAAAAABB.', '........BBAAAAAAABB.', '........BBAKKAKKABB.', '.A......BBAKKAKKABB.', '.AA.....BBAWWWWWABB.',
      '..AA.....BWWKKKWWB..', '..AA......WWWKWWW...', '..AAAAAAAAARRRRR....', '...AAAAAAAAAAAAA....', '...ABBBAAAAAAAAA....', '...ABBBBAAAAAAAA....', '...AABBAAWWWWAAA....', '...AAAAWWWWWWAA.....'] },
    { id: 'penguin', name: '펭귄', price: 30, top: 2, legs: LEG2, color: { A: '#2F3E55', W: '#FFFFFF', O: '#EE9A2E', P: '#F3B6A6' }, art: [
      '....................', '..........AAAAA.....', '.........AAAAAAAA...', '........AAAAAAAAAA..', '........AAAWWAAWWA..', '........AAWKKWWKKW..', '........AAWKKWWKKW..', '........AAWWWOOOOW..', '........AAPPWWOOPP..',
      '.......AAAAWWWWWW...', '......AAAAWWWWWWW...', '.....AAAAWWWWWWWWA..', '.....AAAAWWWWWWWWAA.', '....AAAAAWWWWWWWWAA.', '....A.AAAWWWWWWWWA..', '......AAAAWWWWWWA...', '.......AAAAWWWWA....'] },
    { id: 'sheep', name: '양', price: 40, top: 3, legs: LEG4, color: { A: '#FFFDF6', B: '#E5DDCB', F: '#6B5648', L: '#6B5648', W: '#FFFFFF', P: '#C98F86' }, art: [
      '....................', '...........AA.AA....', '..........AAAAAAAA..', '.........AAAAAAAAAA.', '.........AAAAAAAAAA.', '........FFAFFFFFFAFF', '.........FAFWKFWKAF.', '...AA.AA..FFWKFWKF..', '..AAAAAAA.FFFFFFFF..',
      '.AAAAAAAAAFFFPPFFF..', '.AAABAAAAAAFFFFFF...', 'AAAAAAABAAAAFFFF....', 'AAABAAAAAABAAAAA....', 'AAAAAABAAAAAABAA....', '.AAAAAAAAABAAAAA....', '.AAABAAAAAAAAAA.....', '..AA.AAA.AAA.AA.....'] },
    { id: 'fox', name: '여우', price: 50, top: 4, legs: LEG4, color: { A: '#E07A34', B: '#4A3A33', L: '#4A3A33', W: '#FFF8EE' }, art: [
      '....................', '.........B......B...', '.........BB....BB...', '.........AAA..AAA...', '.........AAAAAAAA...', '.........AAAAAAAAA..', '.........AAKKAAKKA..', '.AA......WAKKAAKKWW.', 'AAAA.....WWWAAAAWWW.',
      'WAAAA.....WWWKKWWW..', 'WWAAA......WWWWWW...', 'WWAAAAAAAAAAWWWA....', '.WAAAAAAAAAAWWAA....', '..AAAAAAAAAAAAAA....', '...AAAAAAAAAAAAA....', '...AAAAAWWWWAAAA....', '...AAAAWWWWWAAA.....'] },
    { id: 'panda', name: '판다', price: 60, top: 3, legs: LEG4, color: { A: '#FFFFFF', B: '#3A3633', L: '#3A3633', W: '#FFFFFF', P: '#F0B9B4' }, art: [
      '....................', '.........BB.....BB..', '........BBBB...BBBB.', '........BBAAAAAAABB.', '.........AAAAAAAAA..', '........AAAAAAAAAAA.', '........AABBBAABBBA.', '........ABBWBAABWBA.', '........ABBBBAABBBA.',
      '........APPAABBAAPP.', '.........AAAAAAAAA..', '...AAAABBBBAAAAA....', '..AAAAABBBBBBBBB....', '..AAAAAABBBBBBBB....', '..AAAAAABBBBBBB.....', '...AAAAAABBBBBB.....', '...AAAAAAAAAAA......'] },
    { id: 'lion', name: '사자', price: 80, top: 2, legs: LEG4, color: { A: '#EDB24C', B: '#9A5426', L: '#EDB24C', W: '#FFF1D6' }, art: [
      '..........BBBBBB....', '........BBBBBBBBBB..', '.......BBBBBBBBBBBB.', '.......BBBAAAAAABBBB', '......BBBAAAAAAAABBB', '......BBAAAAAAAAAABB', '.BB...BBAAKKAAKKAABB', 'BBBB..BBAAKKAAKKAABB', '.BB...BBAAWWWWWWAABB',
      '..A...BBBAWWKKWWABBB', '..A....BBBWWWWWWBBB.', '..AAAAAABBBBBBBBBB..', '...AAAAAABBBBBBBB...', '...AAAAAAABBBBBA....', '...AAAAAAAAABAAA....', '...AAAAAWWWWAAAA....', '...AAAAWWWWWAAA.....'] },
    { id: 'unicorn', name: '유니콘', price: 120, top: 5, legs: LEG4, color: { A: '#FFFFFF', G: '#E8B83A', R: '#F28C9C', Y: '#F7D774', C: '#86C5E8', V: '#B79AE0', L: '#EFE8F6', P: '#F7C1CC', B: '#D9CCEA' }, art: [
      '...............GG...', '..............GG....', '..............GG....', '..........AA.GG.....', '........RRAAAAAA....', '.......RRYYAAAAAA...', '.......RYYCAAAAAAA..', '......RRYCCAAKKAAA..', '......RYYCVAAKKAAAA.',
      '.RR...RYCCVAAAAAPPP.', 'RRYY..RYCVVAAAAAPKP.', 'RYYCAAAYCVAAAAAAPP..', 'RYCVAAAACVAAAA......', '.YCVAAAAAAAAAAA.....', '..CVAAAAAAAAAAA.....', '...AAAAAAAAAAAA.....', '...AAAAAAAAAAA......'] }
  ];

  var made = {};
  // 그림을 점 크기 그대로 한 번만 만들어 두고 늘려서 씀. 밝은 동물도 잘 보이게 둘레에 테두리
  function sheet(id, pose) {
    var key = id + pose; if (made[key]) return made[key];
    var a = LIST.filter(function (x) { return x.id === id; })[0]; if (!a) return null;
    var rows = a.art.concat(a.legs[pose]), cv = document.createElement('canvas'), c, x, y;
    var at = function (x, y) { return (rows[y] || '')[x] || '.'; };
    cv.width = cv.height = N + M * 2; c = cv.getContext('2d');
    for (y = -M; y < N + M; y++) for (x = -M; x < N + M; x++) {
      var ch = at(x, y), edge = ch === '.' && [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some(function (q) { return q !== '.'; });
      if (ch === '.' && !edge) continue;
      c.fillStyle = edge || ch === 'K' ? LINE : a.color[ch]; c.fillRect(x + M, y + M, 1, 1);
    }
    return (made[key] = cv);
  }

  window.Animals = {
    list: LIST,
    get: function (id) { return LIST.filter(function (x) { return x.id === id; })[0] || null; },
    // 왼쪽 아래가 (0, 0) 인 자리에 40 x 40 크기로
    draw: function (c, id, pose) { var s = sheet(id, pose); if (!s) return; c.imageSmoothingEnabled = false; c.drawImage(s, -M * 2, -(N + M) * 2, (N + M * 2) * 2, (N + M * 2) * 2); }
  };
})();
