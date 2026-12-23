// ───────────────────────────────────────────────────────────
// 여정 노드: 왈츠리듬과 6/8리듬 (코드반주 D10)
//   D9(strum-expand.js)를 복사해 내용만 바꿈(2026-11-16 사용자 기획) + 퀴즈 코드맞추기(D8)·코드 채우기(D7) 유형을 가져옴. 설명 단계 + 퀴즈.
//   목적(사용자 지정): 4/4 밖의 박자 두 가지와 그 주법(강세 포함)을 익힘
//     3/4박자 왈츠 — DDD(첫 박 강세) / D-DUDU(첫 박 강세, 한 박 = 두 칸)
//     6/8박자 — DDD DDD(강약약중약약) / D--UDUD--UDU(세 칸 묶음을 다시 둘로 = 12칸, 강약약중약약 — 2026-11-21) + 노래(생일 축하 노래 3/4·고요한 밤 6/8)
//   빠르기: 3/4 = 70bpm(4분음표, D4·D9와 같음) / 6/8 = 50bpm(점4분음표 = 세 칸 묶음 — 코드반주 훈련 6/8 기본값과 같은 기준, 사용자 지정)
//   화면: D9와 같음(위 E 다이어그램, 아래 주법 칸). 칸 수가 주법마다 달라(3·6·12칸) 주법이 바뀔 때 칸을 새로 그림. 박 구분선 = 코드반주 훈련 .strum-beat-grid--gN
//   층·요소 id는 n10-*, 주법 칸 CSS는 D9 .n9-sg 공용 + 12칸만 칸을 줄임(.is-c12)
// ───────────────────────────────────────────────────────────
(function () {
  'use strict';
  const K = window.JQuizKit;
  const verdict = K.api.verdict, cur = K.api.cur, qBtn = K.api.qBtn;   // 퀴즈 진행(피크·저장·오답풀이·완주)은 공용 키트가 맡음
  const QT = window.JQuizTypes.fill({ chords: function () { return chords(); }, paint: function () { return paint.apply(null, arguments); }, nums: true });   // 점 찍기 = 공용 유형(journey-quiz-types.js)
  const fillMiss = QT.fillMiss, pickFill = QT.pickFill, paintQ = QT.paintQ, fillJudge = QT.fillJudge;
  const J = window.JourneyLesson, S = window.JnyStrum;   // S = 주법·코드진행 재생 공용(journey-strum.js)
  const $ = J.$, em = J.em, fx = J.fx, wait = J.wait, later = J.later;
  const EXTRA = typeof jnyExtraPage === 'function' && jnyExtraPage();   // 추가 노드(솔로 메인 유저 — 3연음은 솔로 '기초 리듬 훈련'에서 배움, 퀴즈 없음. 사용자 지정 2026-12-18)

  // ── 코드 데이터 — 강의 = E, 퀴즈 = 기초 코드 9가지(D8과 같은 운지). 배열은 사전 순서 = 1번줄(맨 위) → 6번줄 ──
  const OPEN_MIDI = S.OPEN_MIDI;   // 1→6번줄
  function chords() { return window.JQuizTypes.chords(); }   // 코드 표 = 공용(journey-quiz-types.js)

  // ── 소리 — 줄 선택(D9와 같음): 'all' 6→1번줄 / 'w4' 1~4번줄(4→1) / 'l3' 6~4번줄(6→4, D9 8비트 다운의 약박) / 'u3' 1~3번줄(1→3, 업 스트로크). 안 울리는 줄(X)은 뺌 ──
  const strokeMidis = S.midis;

  // ── 주법 — s = 칸(D 다운 / U 업 / - 헛 스트로크), acc = 강세 칸(0부터), g = 굵은 구분선 간격(코드반주 훈련 strumGroupSize와 같은 값, 0 = 없음), cell = 한 칸 길이(ms) ──
  //  이 노드(사용자 지정 2026-11-16): w3 = 3/4 DDD / w6 = 3/4 D-DUDU / s6 = 6/8 DDD DDD / s12 = 6/8 D--UDUD--UDU(2026-11-21 변경)
  //  D9 주법(퀴즈 주법 듣기에 같이 나옴): d8 = 8비트 다운(2·4박 강세, 약박 6~4번줄) / du = 8비트 다운업 / gh = D-DUD-DU
  const Q70 = 60000 / 70, DQ50 = 60000 / 50;   // 3/4·4/4의 박(4분음표, 70bpm) / 6/8의 박(점4분음표 = 세 칸, 50bpm)
  const PATS = Object.assign({   // 주법 표 = 공용(journey-strum.js) + 이 노드 강의에서만 쓰는 셋
    s12L: window.JnySongs.PATS.s12L,   // 강의 시연·고요한 밤 — s12와 같은 주법, 노래 빠르기(journey-songs.js. 퀴즈는 s12 그대로)
    e6: { s: 'DDDDDD', acc: [], g: 0, cell: DQ50 / 3 },   // 6/8 첫 소개 — 8분음표 6개(묶음 없이)
    e6g2: { s: 'DDDDDD', acc: [], g: 2, cell: DQ50 / 3 },   // 묶음 비교 — 3/4처럼 2개씩
  }, window.JnyStrum.PATS);
  const PAT_IDS = ['w3', 'w6', 's6', 's12'];   // 퀴즈 주법 듣기 풀 = 이 노드 3/4·6/8 주법 4개만(2026-11-21 사용자 지정 — 4/4 D9 주법은 뺌. d8·du·gh 정의는 이어 풀기 옛 기록용으로 남김)
  function barMs(p) { return p.s.length * p.cell; }
  function play(p, i, accOn) { S.play(S.strokeOf(p, i, accOn), chords().E, i, p.cell); }   // E코드 하나로 칸 i


  function sgridHtml(id, cls) { return window.JQuizTypes.strum.html(id, cls); }   // 주법 칸 = 공용(journey-quiz-types.js)
  function setPat(g, p, accOn) { window.JQuizTypes.strum.set(g, p, accOn); g.dataset.bar = barMs(p); }   // bar = 재생 위치선이 한 마디에 걸리는 시간
  function accMarks(g, list) { window.JQuizTypes.strum.accMarks(g, list); }
  function placeVm(g) { window.JQuizTypes.strum.place(g); }

  // ── 다이어그램 — E 하나(점·손가락 번호까지 캔버스). 위 영역 160px 안, 지판 가운데 = 무대 가운데(D4 §4-22) ──
  const DZ_H = 160, FB_CX = 225, FB_BOTTOM = 274, HALF_SPAN = FB_CX - 35;
  function stageW() { const st = $('combo-v2-lec-stage'); return (st && st.clientWidth) || (window.innerWidth - 32); }
  function dw() { const B = VoicingCanvas; return Math.max(100, Math.min(stageW() * B.BASE_W / (2 * HALF_SPAN), DZ_H * B.BASE_W / FB_BOTTOM)); }
  function drawV(cv, c, w) {
    const e = c.entry, dpr = window.devicePixelRatio || 1;
    VoicingCanvas.draw(cv, {
      frets: e.frets, openMute: e.openMute, barre: e.barre || {}, barreRange: e.barreRange || null,
      fretNumber: e.fretNumber, patternR: e.patternR, slotFret: e.slotFret, source: e.source, fingering: c.fing,
    }, { chordName: c.name, fingerNumMode: true, ratio: w * dpr / VoicingCanvas.BASE_W, transparent: true });
    cv.style.width = w + 'px';
    cv.style.height = 'auto';
  }
  function paintDiag() {
    const cv = $('n10-cv'), box = $('n10-cw');
    if (!cv) return;
    const w = dw();
    drawV(cv, chords().E, w);
    box.style.width = w + 'px';
    box.style.marginLeft = -(FB_CX / VoicingCanvas.BASE_W * w) + 'px';
  }

  let resizeOn = false;
  function build(stage) {
    stage.classList.add('is-jny');   // 무대·문구 위치는 다른 노드와 같음(220px, 본문 가운데 정렬)
    stage.innerHTML = '<div class="jl-layers">' +
      '<div class="jl-layer n4-full" id="n10-beats"><div class="n4-stack"><div class="n4-dz"><div class="n4-cw" id="n10-cw"><canvas id="n10-cv"></canvas></div></div><div class="n4-sz">' + sgridHtml('n10-sg') + '</div></div></div>' +
      // 생일 축하 노래 2줄 + 3/4 D-DUDU 주법 칸(2026-11-21 사용자 지정, D9 작은 별 층과 같은 배치) — 빈 무대에 새로 나타나는 장면이라 밑에서 올라옴(.jl-rise)
      '<div class="jl-layer jl-rise n4-full n5-song" id="n10-song"><div class="n4-stack"><div class="n4-dz n9-sdz">' + BDAY.html() + '</div><div class="n4-sz">' + sgridHtml('n10-sg2') + '</div></div></div>' +
      // 고요한 밤 3줄 + 6/8 D--UDUD--UDU 주법 칸(2026-11-21 사용자 지정) — 악보가 3줄이라 위 영역 높이 = 악보 높이
      '<div class="jl-layer jl-rise n4-full n5-song" id="n10-song2"><div class="n4-stack"><div class="n4-dz n9-sdz n10-sdz3">' + SNIGHT.html() + '</div><div class="n4-sz">' + sgridHtml('n10-sg3') + '</div></div></div>' +
      // 마무리 — 배운 두 주법(왈츠 D-DUDU · 6/8 D--UDUD--UDU)을 이름과 함께 위아래로(2026-11-21 사용자 지정). 빈 무대에 새로 나타나는 장면이라 밑에서 올라옴
      '<div class="jl-layer jl-rise n4-full" id="n10-sum"><div class="n10-sum"><div class="n10-si"><span class="n10-sl">왈츠 주법</span>' + sgridHtml('n10-sg4') + '</div><div class="n10-si"><span class="n10-sl">6/8박자 주법</span>' + sgridHtml('n10-sg5') + '</div></div></div>' +
      '</div>';
    paintDiag(); setPat(grid(), PATS.w3, false); setPat($('n10-sg2'), PATS.w6, true); setPat($('n10-sg3'), PATS.s12L, true); setPat($('n10-sg4'), PATS.w6, true); setPat($('n10-sg5'), PATS.s12, true);
    BDAY.bind(); SNIGHT.bind();
    if (!resizeOn) {
      resizeOn = true;
      window.addEventListener('resize', function () { paintDiag(); fitSz(); q('.n9-sg').forEach(placeVm); });
    }
  }

  // ── 화면 도구(D4와 같음) ──
  function q(sel) { return Array.prototype.slice.call(document.querySelectorAll('#combo-v2-lec-stage ' + sel)); }
  function grid() { return $('n10-sg'); }
  // 아래 영역(.n4-sz) 높이 = 다이어그램 아래 끝 ~ 본문 아래 끝의 여백 전체(§4-22). 주법 칸은 이 여백의 상하 가운데
  function fitSz() {
    const st = $('combo-v2-lec-stage'), body = st && st.parentNode;
    if (!body) return;
    const bot = body.getBoundingClientRect().bottom;
    q('.n4-sz').forEach(function (sz) {
      const top = sz.previousElementSibling.getBoundingClientRect().bottom;
      sz.style.height = Math.max(80, Math.round(bot - top)) + 'px';
    });
  }
  function show(id, prepare) {   // 이전 층은 엔진이 칸 시작에서 이미 껐음(scene) — 준비(그리기) 뒤 켜기만
    if (prepare) prepare();
    fitSz();
    q('.n9-sg').forEach(placeVm);
    return fx([$(id)], 'is-on', true);
  }
  function none() { return Promise.resolve(); }
  // 재생 위치 세로선 — D4 sweep과 같음(한 마디에 한 번 왼쪽 → 오른쪽, 한 마디 길이는 주법마다 — setPat이 data-bar에 적음)
  function sweepLater(gridId) { S.sweepLater(gridId, +$(gridId).dataset.bar); }   // 재생 위치 세로선(소리와 맞춰 시작). 한 마디 길이는 setPat이 data-bar에 적음
  function clearHit() { q('.strum-playhead').forEach(function (ph) { ph.style.transition = 'none'; ph.style.opacity = '0'; }); }
  // 층 준비 — 주법 pid, 강세 기호 켤지
  function prep(pid, accOn) { return function () { paintDiag(); setPat(grid(), PATS[pid], accOn); clearHit(); }; }
  // 칸 상태 맞추기(칸 시작 enter) — 앞 칸의 반복이 끊겨도 이 칸의 시작 화면으로
  function settle(pid, accOn) { return function () { clearHit(); setPat(grid(), PATS[pid], accOn); }; }

  // ── 박자 — 한 마디 보여 주기(barPat) / 계속 재생(loopPat). 한 칸 길이 = 주법의 cell ──
  function barPat(pid, accOn) {
    const p = PATS[pid];
    return (function step(i) {
      if (i >= p.s.length) return wait(400);
      play(p, i, accOn);
      if (i === 0) sweepLater('n10-sg');
      return wait(p.cell).then(function () { return step(i + 1); });
    })(0);
  }
  // 다음으로 넘어갈 때까지 계속 재생(D4 loopTicks 그대로). fn(n) = n번째 틱 / ready = 이만큼 재생하면 "다음" 켜짐(그 뒤로도 계속) / stop = 이만큼 재생하면 멈춤(없으면 계속 — D9와 같음)
  const loopTicks = S.loop;   // 다음으로 넘어갈 때까지 계속 재생
  function loopPat(pid, accOn) {   // 한 마디 뒤 "다음" 켜짐
    const p = PATS[pid], n = p.s.length;
    return loopTicks(p.cell, function (t) { const i = t % n; play(p, i, accOn); if (i === 0) sweepLater('n10-sg'); }, n);
  }

  // ── 노래 반주 — 곡·악보·재생은 공용(journey-songs.js, 반복 연습과 같이 씀) ──
  const BDAY = window.JnySongs.bday({ id: 'n10-sc', layer: 'n10-song', grid: 'n10-sg2', chords: function () { return chords(); } });
  const SNIGHT = window.JnySongs.night({ id: 'n10-sc2', layer: 'n10-song2', grid: 'n10-sg3', chords: function () { return chords(); } });

  // ── 단계 — 칸 하나 = 멈춤 지점. 각 칸의 "핵심"은 주석 ──
  //  강의 최종 목적: 3/4(왈츠)·6/8 박자를 알고, 네 가지 주법(DDD / D-DUDU / DDD DDD / D--UDUD--UDU)을 강세를 넣어 친다
  const steps = [
    // P1 3/4박자 왈츠
    // 0 핵심(새 내용): 3/4 = 한 마디에 박 3개, 그 리듬 = 왈츠. 끝 화면 = E + DDD(3칸)
    //  (2026-11-21 사용자 지정: 앞 두 칸을 합침 — 3배수 박자 → 3/4 DDD → 첫 박 강세 = 왈츠)
    Object.assign(J.chainSteps([
      { text: '지금까지는 한 마디에\n4배수 박자를 배웠어요', run: none },
      { text: '이번엔 한 마디의 박이\n' + em('3배수') + '인 박자를 배워볼게요!', run: none },
      { text: '먼저 ' + em('3/4박자') + ' 주법을 배워볼게요!', scene: 'n10-beats:w3', run: function () { return show('n10-beats', prep('w3', false)).then(function () { return barPat('w3', false); }); } },
      { text: '3/4박자는 ' + em('첫 박') + '에 강세를 넣어주세요\n이런 리듬을 ' + em('왈츠') + '리듬이라고도 해요!', run: function () {
        accMarks(grid(), PATS.w3.acc);
        return wait(600).then(function () { return barPat('w3', true); });
      } },
    ]), { ms: 15263 }),
    // 1 핵심: 강약약 반복(강세 = 모든 줄, 약박 = 1~4번줄)
    { text: em('강약약') + '강세를 신경쓰면서\n원하는 만큼 연습하고 넘어가 주세요!', ms: 4000, enter: settle('w3', true), run: function () { return loopPat('w3', true); } },
    // 2 핵심(배운 것의 적용 — D9 8비트·헛 스트로크): 한 박을 8분음표 두 칸으로 → D-DUDU, 첫 박 둘째 칸은 헛 스트로크. 끝 화면 = 6칸(2칸마다 박 구분선) + 첫 칸 강세
    Object.assign(J.chainSteps([
      { text: '3/4박자도 박자를 8분음표로 쪼개볼게요', scene: 'n10-beats:w6', run: function () { return show('n10-beats', prep('w6', true)); } },
      { text: '첫 박엔 ' + em('헛스트로크') + '를 넣어서\n리듬감을 살려주세요!', run: function () { return barPat('w6', true); } },
    ]), { ms: 6252 }),
    // 3 핵심(적용): 3/4 대표곡 생일 축하 노래에 D-DUDU — 다음으로 넘어갈 때까지 반복, 마디 터치 = 그 마디부터(사용자 지정 2026-11-21). 끝 화면 = 악보 2줄 + 주법 칸
    Object.assign(J.chainSteps([
      { text: '3/4박자의 대표적인 노래는\n생일 축하 노래가 있어요!', scene: 'n10-song', enter: clearHit, run: function () { return show('n10-song', function () { BDAY.stop(); setPat($('n10-sg2'), PATS.w6, true); }); } },
      { text: '노래를 통해 3/4박자를 익혀봅시다!', run: function () { return BDAY.loop(0, BDAY.lead + BDAY.barTicks); } },   // 못갖춘마디 + 한 마디 뒤 다음 문구(재생은 계속)
      { text: '마지막의 ' + em('D코드') + '는 강세를 주세요!', run: none },   // 7마디 셋째 박 D — 코드가 바뀌는 곳이라 예외로 강세(사용자 지정)
    ]), { ms: 9680 }),

    // P2 6/8박자 (2026-11-21 사용자 문구로 다시 짬)
    // 4 핵심(새 내용): 6/8 = 8분음표 6개, 3/4와의 차이 = 묶음(2개씩 vs 3개씩) → 강약약중약약. 끝 화면 = DDD DDD(3칸마다 굵은 구분선) + 1·4번째 칸 강세
    Object.assign(J.chainSteps([
      { text: '다음은 6/8박자를 배워볼게요!\n한 마디에 8분음표 6개가 들어가요', scene: 'n10-beats:s6', run: function () { return show('n10-beats', prep('e6', false)).then(function () { return barPat('e6', false); }); } },
      { text: '6/8박자와 3/4박자는 비슷해보이지만\n강세의 차이가 있어요!', run: none },
      // 묶음 비교 — 같은 6칸을 2개씩(3/4) 보여 준 뒤 3개씩(6/8)으로
      { text: '3/4박자는 ' + em('2개씩') + ' 묶고\n6/8박자는 ' + em('3개씩') + ' 묶어요', run: function () {
        setPat(grid(), PATS.e6g2, false);
        return wait(1500).then(function () { setPat(grid(), PATS.s6, false); return wait(1500); });
      } },
      EXTRA ? { text: '3개씩 묶이는 느낌은\n' + em('3연음') + '과 같아요', run: none } : null,   // 추가 노드만 — 솔로에서 배운 3연음을 이어받음
      { text: '6/8박자의 강세는\n' + em('강약약중약약') + '이에요!', run: function () { accMarks(grid(), PATS.s6.acc); return wait(600).then(function () { return barPat('s6', true); }); } },
    ].filter(Boolean)), { ms: EXTRA ? 19800 : 16880 }),   // 추가 노드 측정값(3연음 문구 추가 후)
    // 5 핵심: 중간 강세는 자유 — 3개씩 묶이는 느낌에 집중(강약약중약약 반복)
    Object.assign(J.chainSteps([
      { text: em('중간') + '강세는 명확히 정해진 방법이 있진 않아요', enter: settle('s6', true), run: function () { return loopPat('s6', true); } },
      { text: '강세를 어떻게 주느냐에 따라\n각자만의 스타일이 생기는거예요!', run: none },
      { text: '지금은 박자가 ' + em('3개씩') + ' 묶이는\n느낌에 집중해주세요', run: none },
    ]), { ms: 9760 }),
    // 6 핵심(적용): 쪼개기 + 헛 스트로크 → D--UDUD--UDU(노래 빠르기로 시연). 끝 화면 = 12칸 + 1·7번째 칸 강세
    Object.assign(J.chainSteps([
      { text: '6/8박자도 박자를 쪼개볼게요!', scene: 'n10-beats:s12', run: function () { return show('n10-beats', prep('s12L', true)); } },
      { text: '마찬가지로 헛스트로크를 적절히 넣으면\n리듬감있는 주법을 만들 수 있어요!', run: function () { return barPat('s12L', true); } },
    ]), { ms: 7200 }),
    // 7 핵심(적용): 대표곡 고요한 밤 — 반복, 마디 터치 = 그 마디부터(2026-11-21 사용자 지정으로 별도 스텝). 끝 화면 = 악보 3줄 + 주법 칸
    Object.assign(J.chainSteps([
      { text: '6/8박자의 대표적인 노래는\n' + em('고요한 밤 거룩한 밤') + '이 있어요', scene: 'n10-song2', enter: clearHit, run: function () { return show('n10-song2', function () { SNIGHT.stop(); setPat($('n10-sg3'), PATS.s12L, true); }); } },
      { text: '천천히 연습해보면서\n6/8박자 주법을 익혀보세요~!', run: function () { return SNIGHT.loop(0, SNIGHT.barTicks); } },   // 한 마디 뒤 "다음"(재생은 계속)
    ]), { ms: 7667 }),
    // 8 핵심: 수고 인사 + 배운 것(3/4·6/8 주법) → 퀴즈 안내(주법 + 코드 암기 복습 — 사용자 문구 2026-11-21). 끝 화면 = 왈츠·6/8 주법 칸 둘(악보 대신 — 사용자 지정)
    Object.assign(J.chainSteps([
      { text: '수고하셨어요!\n3/4박자와 6/8박자 주법을 배우셨어요~!', scene: 'n10-sum', enter: clearHit, run: function () { return show('n10-sum'); } },
      { text: EXTRA ? '두 노래로 ' + em('3박 묶음 느낌') + '에\n익숙해질 때까지 연습해보세요!' : '이제 새로 배운 주법과 코드 암기를\n복습하는 시간을 가져봅시다!', run: none },   // 추가 학습엔 퀴즈 없음(사용자 지정 2026-12-18)
    ]), { ms: 7200 }),
  ];
  const groups = [[0, 1, 2, 3], [4, 5, 6, 7, 8]];

  // ── 퀴즈가 쓰는 D3 도구 ──
  function paint() { return window.JQuizTypes.paint.apply(null, arguments); }   // 코드 그리기 = 공용

  function midisOf(c) { return strokeMidis(c, 'all'); }   // 울리는 줄 6번줄 → 1번줄(D3 midisOf와 같음)

  // ═══════════════════════════════════════════════════════════════
  // 퀴즈 — D9(strum-expand.js) 퀴즈 엔진을 복사해 유형만 바꿈(코드맞추기 = D8, 코드 채우기 = D7에서 가져옴). 별 진행·피크·오답풀이·이어 풀기·오버레이는 D1~D9와 같음
  //   유형(사용자 지정 2026-11-16):
  //     ① ear — 소리 듣고 주법 고르기 2지선다: 이 노드 3/4·6/8 주법 4개 풀(2026-11-21 — 4/4 D9 주법 3개는 뺌). 보기 = 정답 + 나머지 셋 중 하나(무작위 — 사용자 결정). 소리 = E코드 두 마디(3/4 100bpm · 6/8 50bpm)
  //     ② pick — 코드 맞추기 4지선다(기초 코드 9가지, D8과 같은 화면): 다이어그램 → 이름 / 이름 → 다이어그램
  //     ③ fill — 빠진 점 찍기(기초 코드 9가지, D7과 같은 화면·규칙: 별 1·2 = 1개, 별 3 = 2개 또는 3개). F 바레(1번 손가락 1·2번줄)는 두 줄 모두 점으로 찍고,
  //        제출 전엔 바레 표시 없이 점만 — 정답이면 그 두 점이 바레 막대로 바뀜(사용자 지정)
  //   문제 수(사용자 지정): 별 1 15 / 별 2 20 / 별 3 20, 주법 : 코드(맞추기 + 채우기) = 1 : 1(8 : 4·3 / 10 : 5·5 / 10 : 5·5 — 2026-11-16 세 유형 균등에서 바꿈, 15문제의 남는 1개는 주법)
  //   저장: 별 수 = jnyStars(노드 id별), 하던 퀴즈 = jnyQuizSess:waltz-68
  // ═══════════════════════════════════════════════════════════════
  const QZ_STAR_CFG = { 1: { n: 15, ear: 8, pick: 4, fill: 3 }, 2: { n: 20, ear: 10, pick: 5, fill: 5 }, 3: { n: 20, ear: 10, pick: 5, fill: 5 } };   // 별 → 문제 수 / 유형별 문제 수
  const NODE_ID = 'waltz-68';
  let qz = null;   // 세션 { star, qs, idx, wrong[], phase: 'main'|'review', rvPos, done, judged, canRetry, paid{}, correct, refunded, short }
  // ── 이어 풀기 — 새로고침·앱 종료·백그라운드 뒤에도 하던 퀴즈를 그 문제부터. 문제(순서·보기·짝)·진행·틀린 목록·피크 지불 기록을 이 기기에 저장 ──


  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }


  function balanced(n, pool) { const o = rnd(pool.length), a = []; for (let k = 0; k < n; k++) a.push(pool[(k + o) % pool.length]); return shuffle(a); }   // 풀 안에서 고르게(나머지는 무작위 시작점에서)
  const QZ_CHORDS = ['C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em'];   // pick·fill 풀 = 기초 코드 9가지
  function makeQuestions(star) {
    const cfg = QZ_STAR_CFG[star], qs = [];
    // ① 주법 듣기 — 정답 주법을 고루, 보기 = 정답 + 나머지 셋 중 하나(순서 섞음)
    balanced(cfg.ear, PAT_IDS).forEach(function (pid) {
      const other = shuffle(PAT_IDS.filter(function (x) { return x !== pid; }))[0];
      qs.push({ type: 'ear', pat: pid, answer: pid, choices: shuffle([pid, other]) });
    });
    // ② 코드 맞추기 — D8 그대로(보기 = 정답 + 나머지 여덟 중 셋)
    qs.push.apply(qs, QP.mk(balanced(cfg.pick, QZ_CHORDS), QZ_CHORDS));
    // ③ 코드 채우기 — D7 규칙(별 1·2 = 1개, 별 3 = 2개 또는 3개 — 손가락이 2개뿐인 코드(Em)는 최대 2개)
    const fc = balanced(cfg.fill, QZ_CHORDS);
    const miss = fillMiss(star, cfg.fill), used = {};   // 채울 노트 수(별 1 = 2 / 별 2 = 3~4 / 별 3 = 5~6)
    for (let k = 0; k < cfg.fill; k++) qs.push(pickFill(fc[k], miss[k], used, fc));
    // 채우기는 섞인 자리 그대로 두고, 빠진 손가락 수가 적은 것부터 나오게 순서만 바꿈(D7과 같음)
    const mixed = shuffle(qs), fills = mixed.filter(function (q) { return q.type === 'fill'; });
    fills.forEach(function (q, i) { q._i = i; });
    fills.sort(function (x, y) { return x.miss - y.miss || x._i - y._i; });
    fills.forEach(function (q) { delete q._i; });
    let fi = 0;
    return J.noRepeat(mixed.map(function (q) { return q.type === 'fill' ? fills[fi++] : q; }), function (q) { return q.type === 'fill' ? q.miss : null; });   // 같은 문제가 바로 다음에 나오지 않게(엔진 noRepeat — 전 노드 공통). 점 찍기의 쉬운 것부터 순서는 지킴
  }

  // ── 소리 — 정답(상승)·오답(하강) 벨: 리하모니(chord-combo.js comboPlaySound)와 같은 소리 ──

  // ── 화면 — 리하모니 문제 화면(#combo-view-quiz-v2) 틀: 헤드(타이틀 + 오답풀기 배지) / 본문 / 하단 버튼 ──
  //  ear = 코드 맞추기 문제 화면 템플릿(문제 카드 + 말풍선 + 보기 카드) — 보기 2개는 주법 칸이라 한 줄에 하나씩. 누르는 즉시 채점, 버튼은 채점 뒤 '다음'
  //  pick = D8과 같음(4지선다) / fill = 안내 카드 + 다이어그램(빠진 점을 눌러 찍기) + 제출하기(D7과 같음)
  const QZ_TITLES = { ear: '알맞은 답을 고르세요', pick: '알맞은 답을 고르세요', fill: '알맞은 답을 찍어주세요' };   // 타이틀은 일반 문구(사용자 지정) — 문제 내용은 카드에

  // 안내 카드 — 리하모니 _comboV2BuildInfoCard와 같은 3줄(앞 문구 / 강조 / 뒤 문구). mid가 없으면 2줄
  function infoCard(head, mid, tail) {
    return '<div class="combo-v2-info-card cd-card"><p class="combo-v2-info-text"><span>' + head + '</span>' + (mid ? '<b><span>' + mid + '</span></b>' : '') + '<span>' + tail + '</span></p></div>';
  }


  // ── 소리 — 코드 소리·자동 재생은 공용(journey-quiz-types.js). 하드컷 = SND.stop()(CLAUDE.md 0-7)
  const SND = window.JQuizTypes.sound({
    chords: function () { return chords(); }, midis: function (c) { return midisOf(c); },
    playQ: function (it) { playQ(it); },
  });
  const playChord = SND.playChord, autoPlay = SND.autoPlay;
  const EAR = window.JQuizTypes.ear({
    pats: function () { return PATS; }, chord: function () { return chords().E; }, sound: SND, autoPlay: autoPlay,
    card: function () { return sgridHtml(null, 'n9q-sg'); }, paint: function (g, p) { setPat(g, p, true); placeVm(g); },
  });
  const QP = window.JQuizTypes.pick({
    chords: function () { return chords(); }, paint: function () { return paint.apply(null, arguments); },
    paintQ: function () { return paintQ.apply(null, arguments); }, autoPlay: autoPlay,
  });
  function playQ(it) { if (it.type === 'ear') EAR.play(it); else playChord(it.chord); }
  function stopSound() {
    SND.stop();
  }

  function render() {
    const it = cur(), box = $('jq-content');
    QT.reset();
    $('jq-title').textContent = QZ_TITLES[it.type];
    $('jq-review-badge').hidden = qz.phase !== 'review';
    if (it.type === 'ear') {   // 주법 듣기 — 공용 유형(journey-quiz-types.js)
      EAR.render(it, box);
    } else if (it.type === 'pick') {   // 코드 맞추기 — 공용 유형(journey-quiz-types.js)
      QP.render(it, box);
    } else {   // 점 찍기
      QT.render(it, box);   // 점 찍기 화면 = 공용
    }
    qBtn('제출하기', false);
  }

  // 피크 1개 소모 후 문제를 보여 줌. 부족하면(앱 공용 완충 모달이 뜸) 이 문제에서 멈추고 "이어서 풀기"로 다시 시도
  // ── 피크 — 답할 때 1개 차감(사용자 지정 2026-11-12: 문제가 나올 때가 아니라 답을 낼 때. 진입만으로는 빠지지 않음) ──

  // ── 점 찍기 — 다이어그램의 칸(1~4프렛 × 6줄)을 누르면 점 + 그 자리 소리, 같은 자리를 다시 누르면 지움. 한 줄에는 점 하나(다른 프렛을 누르면 옮겨 감).


  // ── 오버레이 — 리하모니 화성학(chord-combo.js)과 같은 시스템: 오답풀이 안내 / 완주(트로피·칭찬·색종이) ──

  function startQuiz() {
    K.start({
      nodeId: NODE_ID, clearName: '왈츠리듬과 6/8리듬',
      bind: function (q) { qz = q; },
      make: function (star) {  return makeQuestions(star); },
      render: function () { render(); },
      title: function (it) { return QZ_TITLES[it.type]; },
      submit: function () { if (cur().type === 'fill' && QT.count()) fillJudge(); },
      stop: stopSound, stopCuts: true,
    });
  }



  J.register('waltz-68', { layers: ['n10-beats', 'n10-song', 'n10-song2', 'n10-sum'], steps: steps, groups: groups, build: build, doneLabel: '퀴즈 시작!', replayCut: EXTRA ? undefined : 8, quiz: startQuiz, canResume: function () { return K.canResumeNode(NODE_ID); } });   // 8 = 마무리(퀴즈 안내) 칸 — 설명 다시듣기에선 빼고 종료
})();
