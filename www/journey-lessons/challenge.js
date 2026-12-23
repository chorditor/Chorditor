// ───────────────────────────────────────────────────────────
// challenge.js — 챌린지 노드(여정 완료 뒤의 전체 복습). 강의 없이 25문제 퀴즈 하나.
//   난이도는 퀴즈 3 수준 하나, 유형별 개수는 여정마다 고정 + 내용·순서 무작위(기획 문서 '챌린지 노드 결정').
//   문제 만들기·화면은 journey-quiz-types.js 공용 유형을 그대로 씀. type 이름이 유형끼리 겹쳐(name·fill·deg) 문제마다 담당 표시 own을 따로 붙임
//   완주해도 여정 진행 기록은 남기지 않음(record: false). 이어 풀기(24시간)·피크·오답풀이는 다른 퀴즈와 같음
// ───────────────────────────────────────────────────────────
(function () {
  'use strict';
  const K = window.JQuizKit, QT = window.JQuizTypes, J = window.JourneyLesson, S = window.JnyStrum;
  const SOLO = /[?&]course=soloing/.test(location.search);
  const NODE_ID = 'challenge';
  const CHORDS = ['C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em', 'C7', 'D7', 'E7', 'G7', 'A7', 'B7'];   // 맞추기·점 찍기 = 기초 9 + 도미넌트7 6(양 여정 모두 배움)
  const THIRDS = ['A', 'Am', 'D', 'Dm', 'E', 'Em'], SEVENS = ['C7', 'D7', 'E7', 'G7', 'A7', 'B7'];
  const FORMS = ['G', 'C', 'A', 'E', 'D'];
  const CFG = SOLO
    ? { name: 1, find: 1, pfill: 2, proot: 1, pdeg: 1, diag: 1, mfill: 2, mroot: 1, mdeg: 1, place: 2, pname: 1, pick: 2, fill: 2, kind: 1, third: 1, b7: 1, pair: 2, blank: 2 }
    : { name: 1, find: 1, pick: 3, fill: 2, prog: 2, ear: 3, kind: 1, third: 1, b7: 1, pair: 2, blank: 2, pfill: 3, proot: 1, pdeg: 1, diag: 1 };

  const chords = function () { return QT.chords(); };
  const paint = function () { return QT.paint.apply(null, arguments); };
  const rnd = K.rnd, shuffle = K.shuffle;
  function take(n, pool) { const out = []; let p = []; for (let k = 0; k < n; k++) { if (!p.length) p = shuffle(pool.slice()); out.push(p.pop()); } return out; }   // 풀이 남아 있는 동안 겹치지 않게

  // ── 유형 ──
  const SND = QT.sound({ chords: chords, midis: function (c) { return S.midis(c, 'all'); }, playQ: function (it) { playQ(it); } });
  const FILL = QT.fill({ chords: chords, paint: paint });
  const PICK = QT.pick({ chords: chords, paint: paint, paintQ: function () { return FILL.paintQ.apply(null, arguments); }, autoPlay: SND.autoPlay });
  const PROG = QT.prog({ chords: chords, paint: paint, playChord: SND.playChord, fourBars: true });
  const EAR = QT.ear({
    pats: function () { return S.PATS; }, chord: function () { return chords().E; }, sound: SND, autoPlay: SND.autoPlay,
    card: function () { return QT.strum.html(null, 'n9q-sg'); }, paint: function (g, p) { QT.strum.set(g, p, true); QT.strum.place(g); },
  });
  const NOTES = QT.notes({ id: 'chq' });
  const DIA = QT.diatonic({ keys: SOLO ? 'triad' : 'seventh', blankType: 'dfill' });   // 5도 = 여정에서 배운 대로(코드반주 G7 / 솔로 G)
  const KIND = QT.kind({ formula: QT.formula });
  const THIRD = QT.tone({ chords: chords, strOf: function (c) { return QT.toneStr(c, [3, 4]); }, what: '3음을' });
  const B7 = QT.tone({ chords: chords, strOf: function (c) { return QT.toneStr(c, [10]); }, what: 'b7음을' });
  const POWER = QT.power();
  // 블럭 지판 — 펜타(고를 때만 소리)·메이저(누를 때마다)·대각 패턴(빈자리만)
  const QUIET = { always: false, dur: 1.4, rel: 0.6 };
  const PENTA = QT.blocks({ table: QT.scales.penta, label: function (F) { return '펜타토닉 ' + F + '폼'; }, sound: QUIET });
  const MAJOR = QT.blocks({ table: QT.scales.major, label: function (F) { return '메이저 스케일 ' + F + '폼'; } });
  const PAT_TABLE = {};
  [1, 2].forEach(function (p) {   // 대각 패턴 [줄, [프렛…]] → [줄, 프렛, 음이름, 도수]. 근음(C) 표시만 필요해 도수는 C = 1, 나머지 0
    PAT_TABLE[p] = [];
    QT.scales.diagonal[p].forEach(function (row) { row[1].forEach(function (f) { PAT_TABLE[p].push([row[0], f, '', (S.OPEN_MIDI[row[0] - 1] + f) % 12 === 0 ? 1 : 0]); }); });
  });
  const DIAG = QT.blocks({ table: PAT_TABLE, label: function (p) { return '패턴' + p; }, sound: QUIET, flat: true });
  const BOARDS = { penta: PENTA, major: MAJOR, diag: DIAG };

  // ── 문제 ──
  function tag(own, q) { q.own = own; return q; }
  function make() {
    const c = CFG, qs = [];
    const add = function (own, q) { qs.push(tag(own, q)); };
    if (c.name) add('notes', NOTES.mkName(rnd(12)));
    if (c.find) add('notes', NOTES.mkFind([0, 2, 4, 5, 7, 9, 11][rnd(7)]));
    PICK.mk(take(c.pick, CHORDS), CHORDS).forEach(function (q) { add('pick', q); });
    const fc = take(c.fill, CHORDS), miss = FILL.fillMiss(3, c.fill), used = {};
    for (let k = 0; k < c.fill; k++) add('fill', FILL.pickFill(fc[k], miss[k], used, fc));
    if (c.prog) take(c.prog, Object.keys(QT.money.progs)).forEach(function (id) { add('prog', { type: 'prog', prog: id, seq: QT.money.progs[id].slice(), choices: QT.money.choices[id.charAt(0)].slice() }); });
    if (c.ear) take(c.ear, Object.keys(S.PATS)).forEach(function (id) {
      const other = shuffle(Object.keys(S.PATS).filter(function (x) { return x !== id; }))[0];
      add('ear', { type: 'ear', pat: id, answer: id, choices: shuffle([id, other]) });
    });
    add('kind', { type: 'deg', variant: rnd(2) ? 'f2t' : 't2f', answer: ['C', 'Cm', 'Caug', 'Cdim'][rnd(4)] });
    add('third', { type: 'third', chord: THIRDS[rnd(THIRDS.length)] });
    add('b7', { type: 'b7', chord: SEVENS[rnd(SEVENS.length)] });
    // 다이어토닉 — 4문제 중 1문제만 D key(퀴즈 3 비율)
    const pairs = [], prev = { p: null }, dia = [];
    for (let k = 0; k < c.pair; k++) dia.push(DIA.mkPair(pairs));
    for (let k = 0; k < c.blank; k++) dia.push(DIA.mkBlank(prev));
    const dKey = rnd(dia.length);
    dia.forEach(function (q, i) { q.key = i === dKey ? 'D' : 'C'; add('dia', q); });
    // 지판 — 퀴즈 3 수준 빈칸 4~6. 빈칸은 폼·패턴이 겹치지 않게
    const blankN = function () { return 4 + rnd(3); };
    take(c.pfill, FORMS).forEach(function (F) { add('penta', PENTA.mkFill(F, blankN())); });
    if (c.proot) add('penta', PENTA.mkRoot(FORMS[rnd(5)]));
    if (c.pdeg) add('penta', PENTA.mkDeg(FORMS[rnd(5)], [2, 3, 5, 6][rnd(4)]));
    if (c.mfill) take(c.mfill, FORMS).forEach(function (F) { add('major', MAJOR.mkFill(F, blankN())); });
    if (c.mroot) add('major', MAJOR.mkRoot(FORMS[rnd(5)]));
    if (c.mdeg) add('major', MAJOR.mkDeg(FORMS[rnd(5)], [4, 7, 2, 3, 5, 6][rnd(6)]));
    if (c.diag) add('diag', DIAG.mkFill(1 + rnd(2), blankN()));
    if (c.place) take(c.place, POWER.pool).forEach(function (P) { add('power', POWER.one('place', P)); });
    if (c.pname) add('power', POWER.one('name'));
    return order(qs);
  }
  // 같은 유형이 연달아 나오지 않게 — 무작위로 섞고, 붙는 곳이 있으면 다시 섞음. 지판 빈자리(펜타·메이저·대각)는 화면이 같아 한 유형으로 봄
  function kindOf(q) { return q.type === 'fill' && BOARDS[q.own] ? 'blank-board' : q.own + ':' + q.type; }
  function order(qs) {
    let out = shuffle(qs.slice());
    for (let t = 0; t < 1000 && out.some(function (q, i) { return i && kindOf(q) === kindOf(out[i - 1]); }); t++) out = shuffle(qs.slice());
    return out;
  }

  // ── 화면 — own별로 그리기·제출·다시 풀기를 맡김 ──
  function playQ(it) { if (it.own === 'ear') EAR.play(it); else SND.playChord(it.chord); }
  function stopSound() {   // 모든 유형의 소리를 끊음(CLAUDE.md 0-7) — SND.stop이 하드컷(panic)까지
    DIA.stop();
    SND.stop();
  }
  const TITLES = { pick: '알맞은 답을 고르세요', fill: '알맞은 답을 찍어주세요', prog: '알맞은 답을 고르세요', ear: '알맞은 답을 고르세요', kind: '알맞은 답을 고르세요', third: '알맞은 답을 눌러주세요', b7: '알맞은 답을 눌러주세요' };
  function title(it) {
    if (it.own === 'notes') return it.type === 'name' ? '알맞은 답을 고르세요' : '알맞은 답을 모두 고르세요';
    if (it.own === 'dia') return it.type === 'pair' ? '같은 짝끼리 이어주세요' : it.reverse ? '빈칸에 알맞은 도수를 배치하세요' : '빈칸에 알맞은 코드를 배치하세요';
    if (BOARDS[it.own]) return '알맞은 답을 모두 고르세요';
    if (it.own === 'power') return it.type === 'place' ? '알맞은 자리를 모두 짚어주세요' : '알맞은 답을 고르세요';
    return TITLES[it.own];
  }
  function render(it, ui) {
    const box = ui.box;
    if (BOARDS[it.own]) return BOARDS[it.own].render(it, ui);
    if (it.own === 'power') return POWER.render(it, ui);
    if (it.own === 'notes') return NOTES.render(it, box);
    if (it.own === 'pick') return PICK.render(it, box);
    if (it.own === 'fill') { FILL.reset(); return FILL.render(it, box); }
    if (it.own === 'prog') return PROG.render(it, box);
    if (it.own === 'ear') return EAR.render(it, box);
    if (it.own === 'kind') return KIND.render(it, box);
    if (it.own === 'third') return THIRD.render(it, box);
    if (it.own === 'b7') return B7.render(it, box);
    DIA.render(it, box);
  }
  function submit(it) {   // ui.submit을 안 쓰는 유형
    if (it.own === 'notes') NOTES.submit(it);
    else if (it.own === 'fill') { if (FILL.count()) FILL.fillJudge(); }
    else if (it.own === 'dia') DIA.submit(it);
  }
  const OWNS = ['notes', 'pick', 'fill', 'prog', 'ear', 'kind', 'third', 'b7', 'dia', 'penta', 'major', 'diag', 'power'];
  K.start({
    nodeId: NODE_ID, clearName: '챌린지', star: 3, record: false,
    make: make, render: render, title: title, submit: submit,
    done: function () { return '챌린지 · ' + jnyChalAdd(SOLO ? 'soloing' : 'comping') + '번째 완주'; },
    retry: function () { if (K.api.cur().own === 'dia') DIA.retry(); else K.api.render(); },
    accept: function (o) { return o.qs.every(function (q) { return q && OWNS.indexOf(q.own) >= 0; }); },
    stop: stopSound, stopCuts: true,
  });
})();
