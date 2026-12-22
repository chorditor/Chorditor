// ───────────────────────────────────────────────────────────
// 여정 노드: 필수 코드 암기 (솔로연주 비기너 D20 — 2026-11-23, docs/solo-beginner-curriculum.md) — 핵심 노드
//   dominant7.js(코드반주 D14)를 복사해 내용만 바꿈 — 다이어그램 전환 도구(snapDiag·morph·seqMove)·도수 점(b7On → 3음)·퀴즈 엔진(맞추기·점 찍기·음 찾기) 그대로.
//   목표(사용자 지정): C D E F G A Dm Em Am 암기. 2026-11-24 순서 변경으로 D18(트라이어드 D19보다 앞) — 마이너는 메이저에서 손가락만 바꿔 만들고 3음은 말하지 않음(퀴즈 ③ 3음 찾기도 뺌)
//   코드 다이어그램을 여기서 처음 봄 → 점·손가락 번호·O·X를 한 칸씩 짚고 시작. 운지·데이터는 D14와 같음(기초 9가지)
// ───────────────────────────────────────────────────────────
(function () {
  'use strict';
  const K = window.JQuizKit;
  const verdict = K.api.verdict, cur = K.api.cur, qBtn = K.api.qBtn, judgeSound = K.judgeSound;   // 퀴즈 진행(피크·저장·오답풀이·완주)은 공용 키트가 맡음
  const J = window.JourneyLesson, S = window.JnyStrum;   // S = 주법·코드진행 재생 공용(journey-strum.js)
  const $ = J.$, em = J.em, fx = J.fx, wait = J.wait, later = J.later;
  const FADE_MS = J.FADE_MS, SPREAD_MS = 500;

  // ── 코드 데이터 — 기초 9가지(앞 노드와 같은 운지) + 도미넌트7 여섯 코드. 배열은 사전 순서 = 1번줄(맨 위) → 6번줄 ──
  const OPEN_MIDI = S.OPEN_MIDI;   // 1→6번줄
  function pick(name) {   // 사전은 근음별 목록. 같은 이름의 static·2프렛 운지 중 첫째(B7은 패턴형 x2120x가 먼저라 static으로 거름)
    const root = name.charAt(0);
    return window.chordsLibrary[root].filter(function (e) { return e.name === name && e.source === 'static' && e.slotFret === 2; })[0];
  }
  function mk(name, fing) {
    const e = pick(name);
    const f = fing || e.fingerings[0];
    const nums = f.filter(function (x) { return x; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();   // 바레(같은 손가락 여러 줄)는 한 번만
    return { name: e.name, entry: e, frets: e.frets, fing: f, order: nums };
  }
  let CHORDS = null;
  function chords() {
    if (!CHORDS) CHORDS = { E: mk('E'), A: mk('A', [null, 4, 3, 2, null, null]), D: mk('D', [1, 3, 2, null, null, null]),
      C: mk('C', [null, 1, null, 2, 3, null]), G: mk('G', [4, null, null, null, 2, 3]), F: mk('F', [1, 1, 2, 3, null, null]),
      Am: mk('Am'), Dm: mk('Dm'), Em: mk('Em'),   // 기초 9가지 — D11과 같은 운지
      C7: mk('C7', [null, 1, 4, 2, 3, null]), D7: mk('D7', [3, 1, 2, null, null, null]), E7: mk('E7', [null, null, 1, null, 2, null]),
      G7: mk('G7', [1, null, null, null, 2, 3]), A7: mk('A7', [null, 3, null, 2, null, null]), B7: mk('B7', [4, null, 3, 1, 2, null]) };   // 사용자 지정 운지
    return CHORDS;
  }
  const SEVENS = ['A', 'Am', 'D', 'Dm', 'E', 'Em'];   // ③ 3음 찾기 코드(사용자 지정 — D·E·A 계열만)
  const ROOT_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function b7Str(c) {   // 이 노드 = 3음이 있는 줄(0 = 1번줄) — 메이저 4반음 · 마이너 3반음. D·Dm·E·Em·A·Am 모두 한 줄뿐(점검 스크립트로 확인)
    const r = ROOT_PC[c.name.charAt(0)], iv = /m$/.test(c.name) ? 3 : 4;
    for (let s = 0; s < 6; s++) { const f = c.frets[s]; if (f != null && ((OPEN_MIDI[s] + f - r) % 12 + 12) % 12 === iv) return s; }
    return -1;
  }
  function fingerIdx(c, n) {   // n번 손가락이 누르는 줄(0 = 1번줄, 바레면 첫 줄), 안 쓰면 -1
    for (let s = 0; s < 6; s++) if (c.fing[s] === n && c.frets[s]) return s;
    return -1;
  }
  function fingerSpan(c, n) {   // n번 손가락이 덮는 줄 범위 [첫 줄, 끝 줄] — 바레가 아니면 둘이 같음(D8과 같음)
    const a = fingerIdx(c, n);
    let b = a;
    for (let s = a + 1; s < 6; s++) if (c.fing[s] === n && c.frets[s]) b = s;
    return [a, b];
  }

  // ── 소리 ──
  const strokeMidis = S.midis;
  function ring(id) { S.ring(chords()[id]); }
  // 다이어토닉 격자·퀴즈 ③ 진행 소리 — 오픈 보이싱(줄 6→1, -1 = 안 침). 열쇠 = C key 이름(5도는 G7). D key는 같은 도수 자리(A7 등)
  const OPEN_STRINGS = [40, 45, 50, 55, 59, 64];
  function fretsToMidis(frets) { const out = []; frets.forEach(function (f, i) { if (f >= 0) out.push(OPEN_STRINGS[i] + f); }); return out; }
  const VOICINGS = {
    C: [-1, 3, 2, 0, 1, 0], Dm: [-1, -1, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0], F: [1, 3, 3, 2, 1, 1],
    G: [3, 2, 0, 0, 0, 3], G7: [3, 2, 0, 0, 0, 1], Am: [-1, 0, 2, 2, 1, 0], Bdim: [-1, 2, 3, 4, 3, -1],
  };
  const VOICINGS_D = {
    C: [-1, -1, 0, 2, 3, 2], Dm: [0, 2, 2, 0, 0, 0], Em: [2, 4, 4, 2, 2, 2], F: [3, 2, 0, 0, 0, 3],
    G7: [-1, 0, 2, 0, 2, 0], Am: [-1, 2, 4, 4, 3, 2], Bdim: [-1, 4, 5, 6, 5, -1],
  };

  // ── 다이어토닉 격자(D13과 같은 부품 .lec-grid — 코드명 → 번호 → 음 4줄. 4번째 줄은 5도 열에만 F) ──
  const C_NAMES = ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'];
  const ROMANS = ['I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VIIdim'];
  const ROWS = { 1: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], 2: ['E', 'F', 'G', 'A', 'B', 'C', 'D'], 3: ['G', 'A', 'B', 'C', 'D', 'E', 'F'] };
  function romanHtml(r) { const m = /^([IV]+)(.*)$/.exec(r); return m[1] + (m[2] ? '<span class="lec-rq">' + m[2] + '</span>' : ''); }
  function q(sel) { return Array.prototype.slice.call(document.querySelectorAll('#combo-v2-lec-stage ' + sel)); }
  function grid() { return $('lec-grid'); }
  function cols() { return q('#lec-grid .lec-col'); }
  function rowOf(row) { return q('#lec-grid .lec-note[data-row="' + row + '"]'); }
  function notes3() { return rowOf(1).concat(rowOf(2), rowOf(3)); }
  function nums() { return q('#lec-grid .lec-num'); }
  function names() { return q('#lec-grid .lec-name'); }
  function colNotes(i) { return [1, 2, 3, 4].map(function (r) { return rowOf(r)[i]; }); }
  function hot(i) {
    const g = grid();
    if (!g) return;
    g.classList.toggle('is-playing', i >= 0);
    cols().forEach(function (c, j) { c.classList.toggle('is-hot', j === i); });
  }
  function setCls(els, c, on) { els.forEach(function (el) { if (el) [].concat(c).forEach(function (x) { el.classList.toggle(x, on); }); }); }
  // D13 마지막 모습(이름·로마숫자 진하게, 음은 줄어들고 옅게) — 바로 그림(칸을 다시 볼 때도 같은 시작 화면)
  function gridFull() {
    const nm = names(), ns = nums();
    nm.forEach(function (el, i) { el.textContent = C_NAMES[i]; });
    ns.forEach(function (el, i) { el.innerHTML = romanHtml(ROMANS[i]); });
    [1, 2, 3].forEach(function (r) { rowOf(r).forEach(function (el, i) { el.textContent = ROWS[r][i]; }); });
    rowOf(4).forEach(function (el, i) { el.textContent = i === 4 ? 'F' : ' '; });
    grid().classList.add('is-spread');
    grid().classList.remove('is-count');
    setCls(nm.concat(ns, notes3(), rowOf(4)), ['is-focus', 'is-dim', 'is-faint'], false);
    setCls(rowOf(4), 'is-in', false);
    setCls(notes3(), 'is-dim', true);
    return fx(nm.concat(ns, notes3()), 'is-in', true);
  }
  // 다이어토닉 소리 — C Dm Em F G(7) Am Bdim + 첫 코드 한 번 더(D13과 같은 빠르기). five = 5도 자리 보이싱
  function playDia(five) {
    const t0 = J.audioT0(), lead = J.leadMs(), SLOT = 750, seq = C_NAMES.map(function (c, i) { return i === 4 ? five : c; });
    S.sequence(seq.concat(seq[0]).map(function (c, k) { return { m: fretsToMidis(VOICINGS[c]), at: k * SLOT / 1000, dur: k === 7 ? 1.7 : 0.72, rel: k === 7 ? 1.0 : 0.4 }; }), t0, S.lectureOut);
    for (let k = 0; k < 8; k++) {
      const i = k % 7;
      later(function () { hot(i); }, lead + k * SLOT);
    }
    later(function () { hot(-1); }, lead + 8 * SLOT + 400);
    return wait(lead + 8 * SLOT + 400 + FADE_MS);
  }

  // ── 다이어그램(D7과 같은 도구) — 캔버스 3장 겹침 + 손가락 점 4개(DOM) + 개방현 b7 점 하나(DOM, .n12-open) ──
  const QD = { x0: 105, fw: 60, y0: 80, sh: 38.4, dot: 36.48, ox: 70 };   // voicing-canvas.js 기준 치수(440×352), ox = 개방현 O 자리
  const DIAG = { t: { cv: 'n14-ct', wrap: 'n14-cwt', dots: 'n14-dtt', id: null, noOpen: -1 } };
  function stageW() { const st = $('combo-v2-lec-stage'); return (st && st.clientWidth) || (window.innerWidth - 32); }
  const FB_CX = 225, FB_BOTTOM = 274, HALF_SPAN = FB_CX - 35, DZ_H = 160;
  function dw() { const sw = stageW(), B = VoicingCanvas; return Math.max(100, Math.min(sw * B.BASE_W / (2 * HALF_SPAN), DZ_H * B.BASE_W / FB_BOTTOM)); }
  //  full = 점(손가락 번호)까지 캔버스에(정리 층) / colors = 줄별 점 색(dotColors — 점 자체를 칠함) / noOpen = 캔버스 O를 그리지 않을 줄(그 자리는 DOM 점)
  //  nums = false면 점에 손가락 번호를 쓰지 않음(정리 층 — 손가락 번호와 도수를 섞지 않음, 가이드 §4-31)
  function drawV(cv, c, w, full, colors, noOpen, nums) {
    const e = (c || chords().E).entry, dpr = window.devicePixelRatio || 1, none6 = [null, null, null, null, null, null];
    VoicingCanvas.draw(cv, {
      frets: c ? e.frets.map(function (f) { return f > 0 && !full ? null : f; }) : none6,
      openMute: c ? e.openMute.map(function (v, s) { return s === noOpen ? null : v; }) : none6, barre: c && full ? e.barre || {} : {}, barreRange: c && full ? e.barreRange || null : null,   // 바레 막대는 점을 캔버스에 그릴 때만(D8과 같음)
      fretNumber: e.fretNumber, patternR: e.patternR, slotFret: e.slotFret, source: e.source, fingering: c && nums !== false ? c.fing : none6,
    }, { chordName: c ? c.name : null, fingerNumMode: nums !== false, ratio: w * dpr / VoicingCanvas.BASE_W, transparent: true, dotColors: colors || null });
    cv.style.width = w + 'px';
    cv.style.height = 'auto';
  }
  function cssBlue() { return getComputedStyle(document.documentElement).getPropertyValue('--blue').trim() || '#4f7cff'; }
  function colorAt(s, col) { const a = [null, null, null, null, null, null]; a[s] = col; return a; }
  function paintDiag(k, id) {
    const d = DIAG[k], cv = $(d.cv);
    if (id !== undefined) d.id = id;
    if (!cv || !d.id) return;
    const c = chords()[d.id], w = dw(), box = $(d.wrap);
    drawV(box.querySelector('.n4-base'), null, w);
    drawV(cv, c, w, false, null, d.noOpen);
    box.style.width = w + 'px';
    box.style.marginLeft = -(FB_CX / VoicingCanvas.BASE_W * w) + 'px';
    box.style.setProperty('--n4-w', w + 'px');
  }
  const DIAG_FADE_MS = 500;
  function fadeDiag(k, id, dur) {
    const d = DIAG[k], cv = $(d.cv), box = $(d.wrap), old = box && box.querySelector('.n4-old');
    if (!old || !d.id || d.id === id || J.skipping()) { paintDiag(k, id); return; }
    old.width = cv.width; old.height = cv.height; old.style.width = cv.style.width;
    old.getContext('2d').drawImage(cv, 0, 0);
    paintDiag(k, id);
    J.anim(old, [{ opacity: 1 }, { opacity: 0 }], { duration: dur || DIAG_FADE_MS, easing: 'ease' });
    J.anim(cv, [{ opacity: 0 }, { opacity: 1 }], { duration: dur || DIAG_FADE_MS, easing: 'ease' });
  }
  function dotEl(k, n) { return document.querySelector('#' + DIAG[k].dots + ' [data-f="' + n + '"]'); }
  function putDot(k, n, id) {
    const el = dotEl(k, n);
    if (!el) return;
    const s = id ? fingerIdx(chords()[id], n) : -1;
    if (s < 0) { el.classList.remove('is-on'); return; }
    const sp = fingerSpan(chords()[id], n);   // 바레 = 덮는 줄 범위의 가운데에, 그 범위만큼 세로로 늘인 알약(D8 f-chord.js와 같음 — CSS .n8-dots)
    const l = (QD.x0 + (chords()[id].frets[s] - 0.5) * QD.fw) / VoicingCanvas.BASE_W * 100 + '%';
    const t = (QD.y0 + (sp[0] + sp[1]) / 2 * QD.sh) / VoicingCanvas.BASE_H * 100 + '%';
    const h = (QD.dot + (sp[1] - sp[0]) * QD.sh) / VoicingCanvas.BASE_H * 100 + '%';
    if (!el.classList.contains('is-on')) { el.classList.add('is-snap'); el.style.left = l; el.style.top = t; el.style.height = h; void el.offsetWidth; el.classList.remove('is-snap'); }
    else { el.style.left = l; el.style.top = t; el.style.height = h; }
    el.classList.add('is-on');
  }
  function putChordDots(k, id) { [1, 2, 3, 4].forEach(function (n) { putDot(k, n, fingerIdx(chords()[id], n) >= 0 ? id : null); }); }
  // 처음 보여 줄 때 — 이동 없이 곧바로 완성 모양(§4-24). 도수 표시(줄 점·개방현 점)는 걷고 손가락 번호 점으로
  function snapDiag(k, id) {
    DIAG[k].noOpen = -1;
    q('.n14-m').forEach(function (el) { el.classList.add('is-snap'); el.classList.remove('is-on', 'n7-hot'); void el.offsetWidth; el.classList.remove('is-snap'); });
    paintDiag(k, id);
    const els = [1, 2, 3, 4].map(function (n) { return dotEl(k, n); }).filter(Boolean);
    els.forEach(function (el) { el.classList.add('is-snap'); el.classList.remove('n7-hot'); });
    putChordDots(k, id);
    els.forEach(function (el) { void el.offsetWidth; el.classList.remove('is-snap'); });
  }
  // 아는 코드 → 도미넌트7 — 자리가 바뀌는 손가락이 먼저(lead), 떼는·놓는 손가락이 그다음(swap), O·X·코드 이름은 마지막(D7 seqMove 그대로)
  const SEQ_GAP = { lead: 250, swap: 400 };
  function seqMove(k, to) {
    $(DIAG[k].wrap).style.setProperty('--n4-sp', 1);
    const from = chords()[DIAG[k].id], dest = chords()[to];
    const uses = function (c, n) { return fingerIdx(c, n) >= 0; };
    const F = [1, 2, 3, 4];
    const move = F.filter(function (n) { const a = fingerIdx(from, n), b = fingerIdx(dest, n); return a >= 0 && b >= 0 && (a !== b || from.frets[a] !== dest.frets[b]); });
    const swapF = F.filter(function (n) { return uses(from, n) !== uses(dest, n); });
    let t = 0;
    [['lead', move], ['swap', swapF]].forEach(function (g) {
      if (!g[1].length) return;
      later(function () { g[1].forEach(function (n) { putDot(k, n, uses(dest, n) ? to : null); }); }, t);
      t += SEQ_GAP[g[0]];
    });
    later(function () { fadeDiag(k, to, DIAG_FADE_MS); }, t);
    return t + DIAG_FADE_MS;
  }
  function diffF(a, b) {
    const A = chords()[a], B = chords()[b];
    return [1, 2, 3, 4].filter(function (n) { const x = fingerIdx(A, n), y = fingerIdx(B, n); return x !== y || (x >= 0 && A.frets[x] !== B.frets[y]); });
  }
  const HOT_LEAD_MS = 700;   // 바뀌는 손가락을 파랑으로 짚어 준 뒤 움직이기까지(D7과 같음)
  function morph(base, seven) {
    snapDiag('t', base);
    diffF(base, seven).forEach(function (n) { const el = dotEl('t', n); if (el) el.classList.add('n7-hot'); });
    return wait(HOT_LEAD_MS).then(function () {
      const ms = seqMove('t', seven);
      later(function () { ring(seven); }, ms);
      return wait(ms + J.leadMs() + 2000);
    });
  }
  // b7 칸 — 점의 글자를 손가락 번호에서 도수로 통째로 바꿈(사용자 지정 2026-11-17: 손가락 번호와 도수를 한 화면에 섞지 않음 — 가이드 §4-31).
  //  손가락 번호 점은 걷고, 소리 나는 줄마다 도수 점(1·3·5·b7): 누르는 줄 = 검은 점, 개방현 = 캔버스 O 위에 숫자만(D12 .n12-open).
  //  b7은 점 자체가 파랑(§4-27) — 개방현 b7은 캔버스 O를 빼고 그 자리 점을 파랑으로 채움. + b7 음 한 번
  const DEG_LAB = { 0: '1', 3: 'b3', 4: '3', 7: '5', 10: 'b7' };   // 마이너 3음 = b3(D19와 같은 표기)
  function degLab(c, s) { return DEG_LAB[((OPEN_MIDI[s] + c.frets[s] - ROOT_PC[c.name.charAt(0)]) % 12 + 12) % 12]; }
  function b7On(id) {
    const c = chords()[id], b = b7Str(c);
    [1, 2, 3, 4].forEach(function (n) { const el = dotEl('t', n); if (el) el.classList.remove('is-on', 'n7-hot'); });
    DIAG.t.noOpen = c.frets[b] === 0 ? b : -1;
    paintDiag('t');
    for (let s = 0; s < 6; s++) {
      const el = document.querySelector('#' + DIAG.t.dots + ' .n14-m[data-s="' + s + '"]'), f = c.frets[s];
      if (!el) continue;
      if (f == null) { el.classList.remove('is-on'); continue; }
      el.classList.add('is-snap');
      el.style.left = (f === 0 ? QD.ox : QD.x0 + (f - 0.5) * QD.fw) / VoicingCanvas.BASE_W * 100 + '%';
      el.style.top = (QD.y0 + s * QD.sh) / VoicingCanvas.BASE_H * 100 + '%';
      el.classList.toggle('n12-open', f === 0);
      el.classList.toggle('n7-hot', s === b);
      el.textContent = degLab(c, s);
      void el.offsetWidth;
      el.classList.remove('is-snap');
      el.classList.add('is-on');
    }
    J.note(OPEN_MIDI[b] + c.frets[b], J.audioT0(), 1.8, 0.8);
  }
  function b7Run(id) { return function () { b7On(id); return wait(J.leadMs() + 1800); }; }

  // 정리 층 — 여섯 코드 3×2(G7 C7 D7 / E7 A7 B7), 점까지 캔버스, b7 점만 파랑(dotColors — 개방현은 O 대신 채운 점). D8 정리 층(.n8-all)과 같은 배치
  const ALL_ROWS = [['G7', 'C7', 'D7'], ['E7', 'A7', 'B7']];
  const ALL_W_MAX = 120;
  let allHot = false;
  function paintAll(hotOn) {
    if (hotOn !== undefined) allHot = hotOn;
    const B = VoicingCanvas, wa = Math.max(80, Math.min(stageW() / 3 * B.BASE_W / (2 * HALF_SPAN), ALL_W_MAX)), blue = cssBlue();
    q('#n14-all .n5-trio').forEach(function (row) { row.style.height = Math.ceil(wa * B.BASE_H / B.BASE_W) + 'px'; });
    q('#n14-all canvas').forEach(function (cv) {
      const c = chords()[cv.dataset && cv.dataset.c];
      if (!c) return;
      drawV(cv, c, wa, true, allHot ? colorAt(b7Str(c), blue) : null, -1, false);   // 손가락 번호 없이 점만 — b7 점만 파랑(번호와 도수를 섞지 않음, §4-31)
      cv.style.marginLeft = -(FB_CX / B.BASE_W * wa) + 'px';
    });
  }
  function trioHtml(ids) { return '<div class="n5-trio">' + ids.map(function (id) { return '<div class="n5-tc"><canvas data-c="' + id + '"></canvas></div>'; }).join('') + '</div>'; }
  function dotsHtml() {
    const w = 'width:' + QD.dot / VoicingCanvas.BASE_W * 100 + '%';
    return [1, 2, 3, 4].map(function (n) { return '<span class="n4-dot" data-f="' + n + '" style="' + w + '">' + n + '</span>'; }).join('') +
      [0, 1, 2, 3, 4, 5].map(function (s) { return '<span class="n4-dot n14-m" data-s="' + s + '" style="' + w + '"></span>'; }).join('');   // 도수 점(b7 칸) — 줄마다 하나
  }

  let resizeOn = false;
  function build(stage) {
    stage.classList.add('is-jny');
    let colHtml = '';
    for (let i = 0; i < 7; i++) {
      colHtml += '<div class="lec-col"><span class="lec-name">&nbsp;</span><span class="lec-num">&nbsp;</span><div class="lec-stack">' +
        [1, 2, 3, 4].map(function (r) { return '<span class="lec-note" data-row="' + r + '">&nbsp;</span>'; }).join('') + '</div></div>';
    }
    stage.innerHTML = '<div class="jl-layers">' +
      '<div class="jl-layer" id="n14-grid"><div class="lec-grid" id="lec-grid">' + colHtml + '</div></div>' +
      '<div class="jl-layer n4-full" id="n14-dg"><div class="n4-stack"><div class="n4-dz"><div class="n4-cw" id="' + DIAG.t.wrap + '"><canvas class="n4-base"></canvas><canvas class="n4-cur" id="' + DIAG.t.cv + '"></canvas><canvas class="n4-old"></canvas><div class="n4-dots n8-dots" id="' + DIAG.t.dots + '">' + dotsHtml() + '</div></div></div></div></div>' +
      '<div class="jl-layer jl-rise" id="n20s-names"><div class="n7-names"><div class="n7-nrow"><span>C</span><span>D</span><span>E</span><span>F</span><span>G</span><span>A</span></div><div class="n7-nrow"><span>Dm</span><span>Em</span><span>Am</span></div></div></div>' +
      '<div class="jl-layer n4-full" id="n14-all"><div class="n8-all">' + ALL_ROWS.map(trioHtml).join('') + '</div></div>' +
      '</div>';
    snapDiag('t', 'E'); paintAll(false);
    if (!resizeOn) {
      resizeOn = true;
      window.addEventListener('resize', function () { paintDiag('t'); paintAll(); });
    }
  }
  function show(id, prepare) {
    if (prepare) prepare();
    return fx([$(id)], 'is-on', true);
  }
  function none() { return Promise.resolve(); }

  // 코드 한 칸 — [아는 코드 모양 + 소리(복습)] → [바뀌는 손가락만 파랑 → 옮김 → 7코드 소리] → [b7 점 + b7 음]. 끝 화면 = 7코드 + b7 점
  //  ms(진행 바 칸 길이용, 연출 시작부터 끝까지) — 모양 칸 = 나타남 400 + lead 220 + 2000 / 바꾸기 칸 = 파랑 700 + 옮기기(seqMove: 자리 이동 250 · 떼기·놓기 400 · 마무리 500) + lead 220 + 2000.
  //   측정 스크립트(scripts/journey-lesson-timing.js)로 확인한 값과 같음(lead는 스크립트 기준 220)
  function morphMs(base, seven) {
    const A = chords()[base], B = chords()[seven], F = [1, 2, 3, 4];
    const mv = F.some(function (n) { const a = fingerIdx(A, n), b = fingerIdx(B, n); return a >= 0 && b >= 0 && (a !== b || A.frets[a] !== B.frets[b]); });
    const sw = F.some(function (n) { return (fingerIdx(A, n) >= 0) !== (fingerIdx(B, n) >= 0); });
    return HOT_LEAD_MS + (mv ? SEQ_GAP.lead : 0) + (sw ? SEQ_GAP.swap : 0) + DIAG_FADE_MS + 220 + 2000;
  }
  //  extra = b7 뒤에 이어 붙일 구성 단계(C7의 5음 생략 안내)
  function chordChain(base, seven, baseText, morphText, b7Text, extra) {
    return J.chainSteps([
      { text: baseText, scene: 'n14-dg:' + seven, ms: 2620, run: function () { return show('n14-dg', function () { snapDiag('t', base); }).then(function () { ring(base); return wait(J.leadMs() + 2000); }); } },
      { text: morphText, ms: morphMs(base, seven), run: function () { return morph(base, seven); } },
      { text: b7Text, run: b7Run(seven) },
    ].concat(extra || []));
  }

  // ── 단계 — 칸 하나 = 멈춤 지점. 각 칸의 "핵심"(새 내용 / 배운 것의 복습·적용)은 주석 ──
  //  강의 최종 목적: 도미넌트7 = 1·3·5·b7, 다이어토닉의 5도(V7) / 여섯 코드 운지 + 코드마다 b7 자리(퀴즈 ①②③)
  function dg(id) { return show('n14-dg', function () { snapDiag('t', id); }).then(function () { ring(id); return wait(J.leadMs() + 2000); }); }
  //  강의 최종 목적: 다이어그램 읽기 → 메이저 6개 → 마이너 3개(손가락만 바꿔 만듦 — 3음은 D19) → 9가지 이름 암기(퀴즈 ① 맞추기 ② 점 찍기)
  const steps = [
    // P1 메이저 6가지 — 한 코드 = 한 칸(사용자 지정 2026-11-24). E·A 칸에서 다이어그램 읽는 법(점·숫자·O·X), F 칸에서 바레
    // 0 핵심(새 내용): 오늘 목표 + 다이어그램 점 = 누르는 자리, 숫자 = 손가락 번호(D1). 끝 화면 = E
    J.chainSteps([
      { text: '이번 시간에는 반주에 꼭 필요한\n' + em('기초 코드 9가지') + '를 외워볼게요', run: none },
      { text: '먼저 ' + em('E코드') + '예요', scene: 'n14-dg:E', run: function () { return dg('E'); } },
      { text: '검은 점은 ' + em('누르는 자리') + ',\n점 안의 숫자는 ' + em('손가락 번호') + '예요', run: none },
    ]),
    // 1 핵심(새 내용): O = 개방현, X = 치지 않는 줄. 끝 화면 = A
    J.chainSteps([
      { text: '다음은 ' + em('A코드') + '예요', scene: 'n14-dg:A', run: function () { return dg('A'); } },
      { text: '왼쪽의 ' + em('O') + '는 개방현,\n' + em('X') + '는 치지 않는 줄이에요', run: none },
    ]),
    // 2~4 나머지 메이저 — 완성 모양 + 소리(한 코드씩)
    { text: em('D코드') + '예요', scene: 'n14-dg:D', run: function () { return dg('D'); } },
    { text: em('C코드') + '예요', scene: 'n14-dg:C', run: function () { return dg('C'); } },
    { text: em('G코드') + '예요', scene: 'n14-dg:G', run: function () { return dg('G'); } },
    // F — 바레(새 내용)
    J.chainSteps([
      { text: em('F코드') + '는 ' + em('1번 손가락') + ' 하나로\n1번줄과 2번줄을 함께 눌러요', scene: 'n14-dg:F', run: function () { return dg('F'); } },
      { text: '이것을 ' + em('바레') + '라고 해요', run: none },
    ]),
    // P2 마이너 3가지 — 메이저에서 손가락만 바꿔 만들기(사용자 지정 2026-11-24). 3음 개념은 다음 노드(D19 트라이어드)에서 → 여기선 도수 표시 없이
    //  바뀌는 손가락만 파랑 → 옮김 → 마이너 소리(morph). 끝 화면 = 마이너 코드(손가락 번호)
    // 6 핵심(새 내용): A → Am(2·3번 그대로, 4번을 떼고 1번으로 2번줄 1프렛) + 이름 뒤 m = 마이너
    J.chainSteps([
      { text: '이번엔 손가락 하나만 바꿔서\n' + em('마이너 코드') + '를 만들어볼게요', scene: 'n14-dg:Am', run: function () { return dg('A'); } },
      { text: em('A코드') + '에서 ' + em('2번, 3번 손가락') + '은 그대로 두고', run: none },
      { text: em('4번 손가락') + '을 떼고 ' + em('1번 손가락') + '으로\n' + em('2번줄 1프렛') + '을 잡으면...', run: function () { return morph('A', 'Am'); } },
      { text: em('Am코드') + '예요!\n이름 뒤의 ' + em('m') + '은 마이너라는 뜻이에요', run: none },
    ]),
    // 7 핵심: D → Dm(2·3번 그대로, 1번만 1번줄 1프렛으로)
    J.chainSteps([
      { text: '이번엔 ' + em('D코드') + '에서 출발해볼게요', scene: 'n14-dg:Dm', run: function () { return dg('D'); } },
      { text: '2번, 3번 손가락은 그대로 두고\n' + em('1번 손가락') + '만 ' + em('1번줄 1프렛') + '으로 옮기면...', run: function () { return morph('D', 'Dm'); } },
      { text: em('Dm코드') + '예요!', run: none },
    ]),
    // 8 핵심: E → Em(2·3번 그대로, 1번만 뗌)
    J.chainSteps([
      { text: '마지막으로 ' + em('E코드') + '예요', scene: 'n14-dg:Em', run: function () { return dg('E'); } },
      { text: '2번, 3번 손가락은 그대로 두고\n' + em('1번 손가락') + '만 떼면...', run: function () { return morph('E', 'Em'); } },
      { text: em('Em코드') + '예요!', run: none },
    ]),
    // P3 마무리 — 9가지 이름 + 퀴즈 안내
    // 9 핵심: 마무리 — 메이저 6 + 마이너 3 = 기초 코드 → 앞으로 만날 코드의 기반 → 퀴즈로 꼭 암기(문구 사용자 지정 2026-11-24)
    J.chainSteps([
      { text: '이렇게 메이저 6가지와\n마이너 3가지 ' + em('기초 코드') + '를 모두 배웠어요!', scene: 'n20s-names', run: function () { return show('n20s-names'); } },
      { text: '이 코드들이 앞으로 만날\n코드의 ' + em('기반') + '이 돼요', run: none },
      { text: em('필수 중의 필수') + ' 코드이기 때문에\n퀴즈를 통해서 꼭 암기해주세요!', run: none },
    ]),
  ];
  const groups = [[0, 1, 2, 3, 4, 5], [6, 7, 8], [9]];   // P1 메이저 6 / P2 마이너 3 / P3 마무리
  const MS = { 0: 10500, 1: 5900, 2: 2620, 3: 2620, 4: 2620, 6: 14760, 7: 10100, 8: 10240 };   // 칸 길이(ms) = 측정값(scripts/journey-lesson-timing.js)
  Object.keys(MS).forEach(function (k) { steps[k].ms = MS[k]; });

  // ── 퀴즈가 쓰는 D3 도구 ──
  // 캔버스 하나에 코드 그리기 — D3(chord-first.js) paint 그대로(코드진행 보기가 씀). w = 화면 폭(px), mc = 줄별 O·X 표시 색(선택)
  function paint(cv, chord, placed, nums, name, w, mc, fretLabelSize, hideOpen) {   // fretLabelSize: 프렛 번호 글자 크기(기준 440폭 단위, 없으면 기본 28)
    const dpr = window.devicePixelRatio || 1;
    let v = null;
    if (chord) {   // library.js _drawLibCanvas와 같은 필드. 아직 안 놓인 손가락의 점만 뺌(frets null + openMute null = 아무 표시 없음)
      const e = chord.entry, shown = chord.order.slice(0, placed);
      v = {
        frets:      e.frets.map(function (f, s) { return (f > 0 && shown.indexOf(chord.fing[s]) < 0) || (f === 0 && hideOpen && hideOpen.indexOf(s) >= 0) ? null : f; }),   // hideOpen: 점 찍기에서 아직 안 찍힌 개방현 줄 — O를 숨김
        openMute:   e.openMute,
        barre:      e.barres && e.barres[0] || e.barre || {},
        barreRange: e.barreRanges && e.barreRanges[0] || e.barreRange || null,
        fretNumber: e.fretNumber, patternR: e.patternR, slotFret: e.slotFret, source: e.source,
        fingering:  chord.fing,
      };
    }
    VoicingCanvas.draw(cv, v, { markColors: mc, chordName: chord && name ? chord.name : null, fingerNumMode: !!nums, ratio: w * dpr / VoicingCanvas.BASE_W, transparent: true, fretLabelSize: fretLabelSize });
    cv.style.width = w + 'px';
    cv.style.height = 'auto';
  }

  function midisOf(c) { return strokeMidis(c, 'all'); }   // 울리는 줄 6번줄 → 1번줄(D3 midisOf와 같음)
  // ═══════════════════════════════════════════════════════════════
  // 퀴즈 — D11(money-calypso.js) 퀴즈 엔진(별 진행·피크·오답풀이·이어 풀기·오버레이·코드 맞추기·점 찍기)에 D12 찾아 누르기·D13 다이어토닉을 더함
  //   유형(사용자 지정 2026-11-17):
  //     ① 기초 코드 9가지 + 도미넌트7 여섯 = 15코드 전부 혼합 — pick 코드 맞추기 4지선다(D11과 같음) / fill 빠진 점 찍기(D11과 같음, F 바레 규칙 그대로)
  //     ② b7 — 여섯 코드 중 하나의 다이어그램(점·O·X만)에서 b7음을 찾아 누름(D12 3음 찾기와 같은 방식 — 누르는 즉시 채점 + 누른 음, 오답풀이는 틀린 점 빨강 유지)
  //     ③ 다이어토닉 — D13 문제(연결형·빈칸형)에서 5도만 V7(C key G7 · D key A7). D key는 D13과 같게 별 2 약 10% · 별 3 약 25%(③ 문제 수 기준), 퀴즈 맨 뒤에(C key 앞 · D key 뒤)
  //   문제 수(사용자 지정): 별 1 15 / 별 2 20 / 별 3 20. 유형 나눔 잠정값(①·②·③ 균등): 별 1 5·5·5(① = 맞추기 3 + 채우기 2) / 별 2 7·6·7(4 + 3) / 별 3 7·6·7(3 + 4)
  //   저장: 별 수 = jnyStars(노드 id별), 하던 퀴즈 = jnyQuizSess:dominant7
  // ═══════════════════════════════════════════════════════════════
  const QZ_STAR_CFG = { 1: { n: 15, pick: 8, fill: 7, b7: 0, dia: 0 }, 2: { n: 20, pick: 10, fill: 10, b7: 0, dia: 0 }, 3: { n: 20, pick: 9, fill: 11, b7: 0, dia: 0 } };   // 사용자 지정 2026-11-24: 3음은 다음 노드(D19 트라이어드)에서 → ③ 3음 찾기 뺌, ① 맞추기·점 찍기 둘로 나눔
  const QZ_D_RATE = { 1: 0, 2: 0.1, 3: 0.25 };   // 별 → ③ 중 D key 비율(D13과 같음)
  const NODE_ID = 'solo-chords';
  let qz = null;   // 세션 { star, qs, idx, wrong[], phase: 'main'|'review', rvPos, done, judged, canRetry, paid{}, correct, refunded, short }
  // ── 이어 풀기 — 새로고침·앱 종료·백그라운드 뒤에도 하던 퀴즈를 그 문제부터. 문제(순서·보기·짝)·진행·틀린 목록·피크 지불 기록을 이 기기에 저장 ──

  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const ICON_SOUND = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>';
  function balanced(n, pool) { const o = rnd(pool.length), a = []; for (let k = 0; k < n; k++) a.push(pool[(k + o) % pool.length]); return shuffle(a); }   // 풀 안에서 고르게(나머지는 무작위 시작점에서)
  const QZ_CHORDS = ['C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em'];   // ①② 풀 = 기초 9가지   // ① 풀 = 기초 9 + 도미넌트7 6
  // ③ 다이어토닉(D13과 같은 데이터, 5도만 V7·G7)
  const DIA = [
    { deg: 'I', chord: 'C', w: 5 }, { deg: 'IIm', chord: 'Dm', w: 4 }, { deg: 'IIIm', chord: 'Em', w: 3 }, { deg: 'IV', chord: 'F', w: 5 },
    { deg: 'V7', chord: 'G7', w: 5 }, { deg: 'VIm', chord: 'Am', w: 4 }, { deg: 'VIIdim', chord: 'Bdim', w: 1, only3: true },
  ];
  const C_NAMES7 = ['C', 'Dm', 'Em', 'F', 'G7', 'Am', 'Bdim'], D_NAMES7 = ['D', 'Em', 'F#m', 'G', 'A7', 'Bm', 'C#dim'];
  function diaByChord(c) { return DIA.filter(function (x) { return x.chord === c; })[0]; }
  function nm(c, key) { return key === 'D' ? D_NAMES7[C_NAMES7.indexOf(c)] : c; }   // 화면 표시 — 문제 데이터(C key 이름)를 그 문제의 key로
  const PAIR3_RATE = 0.7, REVERSE_RATE = 0.2;   // D13과 같음
  // D13 진행 21개(코드반주 기초 C key 3화음)에서 G만 G7로
  const PROGS = [['F', 'G', 'C', 'C'], ['Dm', 'G', 'C', 'C'], ['F', 'G', 'Am', 'Am'], ['C', 'F', 'G', 'C'], ['C', 'G', 'Am', 'F'], ['C', 'Am', 'F', 'G'], ['C', 'Am', 'Dm', 'G'],
    ['F', 'G', 'C', 'Am'], ['F', 'G', 'Am', 'C'], ['F', 'G', 'Em', 'Am'], ['F', 'C', 'Am', 'G'], ['Am', 'C', 'F', 'G'], ['Am', 'C', 'Dm', 'G'], ['Am', 'G', 'F', 'G'],
    ['Am', 'Em', 'F', 'G'], ['Am', 'F', 'C', 'G'], ['Dm', 'G', 'C', 'Am'], ['Dm', 'G', 'Am', 'C'], ['Dm', 'G', 'Em', 'Am'], ['Em', 'Am', 'F', 'G'], ['Em', 'Am', 'Dm', 'G']]
    .map(function (p) { return p.map(function (c) { return c === 'G' ? 'G7' : c; }); });
  function weightedPick(items, n) {
    const pool = items.slice(), out = [];
    while (out.length < n && pool.length) {
      let r = Math.random() * pool.reduce(function (a, x) { return a + x.w; }, 0), i = 0;
      while (i < pool.length - 1 && r >= pool[i].w) { r -= pool[i].w; i++; }
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }
  function makePair(used) {
    let pick, key, guard = 0;
    do {
      pick = weightedPick(DIA, Math.random() < PAIR3_RATE ? 3 : 4);
      if (pick.length > 3 && pick.some(function (x) { return x.only3; })) {
        const rest = pick.filter(function (x) { return !x.only3; });
        pick.splice(pick.indexOf(rest[rnd(rest.length)]), 1);
      }
      key = pick.map(function (x) { return x.deg; }).sort().join();
    } while (used.indexOf(key) >= 0 && ++guard < 50);
    used.push(key);
    return { type: 'pair', left: shuffle(pick.map(function (x) { return x.deg; })), right: shuffle(pick.map(function (x) { return x.deg; })) };
  }
  function makeDFill(prev) {
    const cands = PROGS.filter(function (p) { return p !== prev.p; });
    const prog = cands[rnd(cands.length)];
    prev.p = prog;
    const distinct = prog.filter(function (c, i) { return prog.indexOf(c) === i; }).map(diaByChord);
    const ans = weightedPick(distinct, 1)[0];
    const spots = [];
    prog.forEach(function (c, i) { if (c === ans.chord) spots.push(i); });
    const reverse = Math.random() < REVERSE_RATE;
    const val = function (x) { return reverse ? x.deg : x.chord; };
    const wrong = shuffle(DIA.filter(function (x) { return x !== ans; })).slice(0, 2).map(val);
    return { type: 'dfill', prog: prog.slice(), target: spots[rnd(spots.length)], reverse: reverse, answer: val(ans), choices: shuffle(wrong.concat([val(ans)])) };
  }
  function makeQuestions(star) {
    const cfg = QZ_STAR_CFG[star], qs = [];
    // ① 코드 맞추기 — 보기 = 정답 + 나머지 열넷 중 셋(D11과 같은 방식)
    const pc = balanced(cfg.pick, QZ_CHORDS), pv = shuffle(Array.from({ length: cfg.pick }, function (_, k) { return k % 2 ? 'd2n' : 'n2d'; }));
    for (let k = 0; k < cfg.pick; k++) {
      const others = shuffle(QZ_CHORDS.filter(function (c) { return c !== pc[k]; })).slice(0, 3);
      qs.push({ type: 'pick', variant: pv[k], chord: pc[k], choices: shuffle([pc[k]].concat(others)), answer: pc[k] });
    }
    // ① 코드 채우기 — D11 규칙(별 1·2 = 1개, 별 3 = 2개 또는 3개 — 손가락이 2개뿐인 코드는 최대 2개)
    const fc = balanced(cfg.fill, QZ_CHORDS);
    const miss = fillMiss(star, cfg.fill), usedF = {};   // 채울 노트 수(별 1 = 2 / 별 2 = 3~4 / 별 3 = 5~6)
    for (let k = 0; k < cfg.fill; k++) qs.push(pickFill(fc[k], miss[k], usedF, fc));
    // ② b7 찾기 — 여섯 코드를 고루
    balanced(cfg.b7, SEVENS).forEach(function (c) { qs.push({ type: 'b7', chord: c }); });
    // ③ 다이어토닉 — 연결형·빈칸형 반반(홀수면 한쪽이 하나 더, 무작위), 뒤쪽 nD개가 D key
    const nPair = cfg.dia % 2 ? (cfg.dia - 1) / 2 + rnd(2) : cfg.dia / 2;
    const used = [], prev = { p: null };
    const dia = shuffle(Array.from({ length: cfg.dia }, function (_, k) { return k < nPair ? 'pair' : 'dfill'; })).map(function (k) { return k === 'pair' ? makePair(used) : makeDFill(prev); });
    const nD = Math.round(cfg.dia * QZ_D_RATE[star]);
    dia.forEach(function (q, i) { q.key = i >= cfg.dia - nD ? 'D' : 'C'; });
    // 순서: C key 문제 전부(유형 섞음, 채우기는 빠진 점이 적은 것부터 — D11과 같음) → D key 문제(사용자 지정 — C key 앞, D key 뒤)
    const mixed = shuffle(qs.concat(dia.filter(function (q) { return q.key === 'C'; }))), fills = mixed.filter(function (q) { return q.type === 'fill'; });
    fills.forEach(function (q, i) { q._i = i; });
    fills.sort(function (x, y) { return x.miss - y.miss || x._i - y._i; });
    fills.forEach(function (q) { delete q._i; });
    let fi = 0;
    const front = J.noRepeat(mixed.map(function (q) { return q.type === 'fill' ? fills[fi++] : q; }), function (q) { return q.type === 'fill' ? q.miss : null; });
    return front.concat(J.noRepeat(dia.filter(function (q) { return q.key === 'D'; })));   // 같은 문제가 바로 다음에 나오지 않게(엔진 noRepeat) — 앞·뒤 묶음을 따로 돌려 C/D 경계를 넘지 않음
  }
  // 빠진 점 — 손가락 단위로 빼고, 정답은 줄 단위(바레 손가락은 덮는 줄 전부 — D11과 같음)
  // 점 찍기(2026-11-20 전 노드 공통 — 노드 3 규칙): 코드의 소리 나는 노트(누르는 점 + 개방현 O) 중 miss개를 비워 둠. 개방현도 빠질 수 있음(너트 왼쪽 칸을 눌러 찍음).
  //  빼는 단위 = 손가락(바레 손가락은 덮는 줄 전부 한 번에) 또는 개방현 한 줄. 노트 수(줄 수)가 miss에 가장 가까운 조합 중 무작위. 노트가 모자라면 전부.
  //  given = 이미 찍혀 있는 손가락 번호들, givenOpen = 이미 보이는 개방현 줄(1~6), ans = 빠진 노트 자리 '줄-프렛'(개방현은 프렛 0), miss = 실제 빠진 노트 수
  function mkFill(name, miss) {
    const c = chords()[name], units = [];
    c.order.forEach(function (n) { const ss = []; for (let s = 0; s < 6; s++) if (c.fing[s] === n && c.frets[s] > 0) ss.push(s); if (ss.length) units.push({ n: n, ss: ss }); });
    for (let s = 0; s < 6; s++) if (c.frets[s] === 0 && !(c.entry.openMute && c.entry.openMute[s] === 'mute')) units.push({ n: 0, ss: [s] });
    const total = units.reduce(function (a, u) { return a + u.ss.length; }, 0), m = Math.min(miss, total);
    let best = [], bestD = Infinity;
    for (let mask = 1; mask < (1 << units.length); mask++) {
      let cnt = 0;
      units.forEach(function (u, i) { if (mask & (1 << i)) cnt += u.ss.length; });
      const d = Math.abs(cnt - m);
      if (d < bestD) { bestD = d; best = [mask]; } else if (d === bestD) best.push(mask);
    }
    const mask = best[Math.floor(Math.random() * best.length)];
    const gone = units.filter(function (u, i) { return mask & (1 << i); }), keep = units.filter(function (u, i) { return !(mask & (1 << i)); });
    const ans = [];
    gone.forEach(function (u) { u.ss.forEach(function (s) { ans.push((s + 1) + '-' + c.frets[s]); }); });
    return { type: 'fill', chord: name, given: keep.filter(function (u) { return u.n > 0; }).map(function (u) { return u.n; }), givenOpen: keep.filter(function (u) { return u.n === 0; }).map(function (u) { return u.ss[0] + 1; }), ans: ans, miss: ans.length };
  }
  // 채울 노트 수(2026-11-20 전 노드 공통): 별 1 = 2개 / 별 2 = 3~4개 / 별 3 = 5~6개(반반, 코드 노트 수보다 많으면 전부)
  function fillMiss(star, n) {
    const lo = star === 1 ? 2 : star === 2 ? 3 : 5;
    return star === 1 ? Array.from({ length: n }, function () { return 2; }) : shuffle(Array.from({ length: n }, function (_, k) { return k < Math.floor(n / 2) ? lo : lo + 1; }));
  }
  // 같은 점 찍기 문제(코드 + 빠진 자리)를 가능하면 두 번 내지 않음 — 선호 코드에서 안 쓴 문제를 먼저, 바닥나면 같은 풀의 다른 코드에서. 다 바닥났을 때만 겹침
  function pickFill(pref, miss, used, pool) {
    const order = [pref].concat(shuffle(pool.filter(function (x, i) { return x !== pref && pool.indexOf(x) === i; })));
    for (let ci = 0; ci < order.length; ci++) for (let t = 0; t < 40; t++) {
      const q = mkFill(order[ci], miss), k = q.chord + ':' + q.ans.slice().sort().join(',');
      if (!used[k]) { used[k] = true; return q; }
    }
    return mkFill(pref, miss);
  }
  const QD_W = 300;   // 점 찍기·b7 찾기 다이어그램 폭(최대)
  function paintQ(cv, chord, given, w, givenOpen) {   // givenOpen = 이미 보이는 개방현 줄(1~6). 생략하면(보기 그림·옛 저장 세션) 개방현 O는 전부 보임
    const hide = givenOpen ? chord.frets.map(function (f, s) { return f === 0 && givenOpen.indexOf(s + 1) < 0 ? s : -1; }).filter(function (s) { return s >= 0; }) : null;
    paint(cv, Object.assign({}, chord, { order: given }), given.length, false, false, w, null, undefined, hide);
  }   // 손가락 번호 생략(D11과 같음)
  function paintB(cv, c, w, colors) {   // b7 찾기 — 점·O·X만(손가락 번호·코드 이름 없음 — 코드 이름은 안내 카드에). 정답·오답은 점 자체 색(dotColors)
    const e = c.entry, dpr = window.devicePixelRatio || 1;
    VoicingCanvas.draw(cv, { frets: e.frets, openMute: e.openMute, barre: {}, barreRange: null, fretNumber: e.fretNumber, patternR: e.patternR, slotFret: e.slotFret, source: e.source, fingering: [null, null, null, null, null, null] },
      { chordName: null, fingerNumMode: false, ratio: w * dpr / VoicingCanvas.BASE_W, transparent: true, dotColors: colors || null });
    cv.style.width = w + 'px';
    cv.style.height = 'auto';
  }
  function diagCard(chord) { return '<canvas class="n3q-cv" data-chord="' + chord + '"></canvas>'; }
  // 도수 표기 — 로마숫자 크게 + 퀄리티 작게(D13과 같은 마크업)
  function roman(deg) { const m = /^([IV]+)(.*)$/.exec(deg); return '<span class="rm"><span class="rn">' + m[1] + '</span>' + (m[2] ? '<span class="rq">' + m[2] + '</span>' : '') + '</span>'; }
  function fmt(v, reverse, key) { return reverse ? roman(v) : nm(v, key); }
  function degOfChord(c) { return diaByChord(c).deg; }

  // ── 소리 — 정답(상승)·오답(하강) 벨: 리하모니(chord-combo.js comboPlaySound)와 같은 소리 ──
  // ── 화면 — 리하모니 문제 화면(#combo-view-quiz-v2) 틀 ──
  const QZ_TITLES = { pick: '알맞은 답을 고르세요', fill: '알맞은 답을 찍어주세요', b7: '알맞은 답을 눌러주세요', pair: '같은 짝끼리 이어주세요', dfill: '빈칸에 알맞은 코드를 배치하세요', dfillRev: '빈칸에 알맞은 도수를 배치하세요' };
  // 안내 카드 — 3줄(앞 문구 / 강조 / 뒤 문구, mid가 없으면 2줄). speaker = 좌상단 스피커(③ 빈칸형). 앞 문구의 "C key"만 진하게(D13)
  function infoCard(head, mid, tail, speaker) {
    return '<div class="combo-v2-info-card cd-card">' + (speaker ? '<button type="button" class="combo-v2-speaker" aria-label="코드 진행 듣기">' + ICON_SOUND + '</button>' : '') +
      '<p class="combo-v2-info-text"><span>' + head.replace(/^(\S+ key)/, '<strong>$1</strong>') + '</span>' + (mid ? '<b><span>' + mid + '</span></b>' : '') + '<span>' + tail + '</span></p></div>';
  }
  function bindChoices() {
    $('jq-content').querySelector('.jq-cq-choices').addEventListener('click', function (e) { const b = e.target.closest('.ms-quiz-choice-card'); if (b) cardJudge(b); });
  }
  // ── 소리 — 코드 맞추기 코드 소리(playChord — D8과 같음, 문제가 나오면 1회 자동 재생 + 카드 터치) ──
  const TOUCH_HINT = '터치해서 소리도 들어보세요!';   // 코드 맞추기와 같은 안내
  //  문제가 나오면 0.18초 뒤 1회 자동 재생(그 사이 답했거나 다음 문제로 넘어갔으면 재생 안 함), 문제 카드를 누르면 다시, 보기를 고르는 순간 문제 소리는 바로 끊음
  let autoTimer = null, chordGen = 0;   // chordGen: 하드컷 뒤 늦게 도착하는 코드 소리 막기
  async function playChord(name) {
    if (typeof GuitarAudio === 'undefined') return;
    const midis = midisOf(chords()[name]);
    if (!midis.length) return;
    const gen = chordGen;
    if (GuitarAudio.resume) { try { await GuitarAudio.resume(); } catch (e) {} }
    if (gen !== chordGen) return;   // 기다리는 사이 하드컷됨(문제 전환·이탈) → 이 소리는 이전 맥락 소리라 내지 않음(CLAUDE.md 0-7)
    GuitarAudio.strumNotes(midis, 0.008);
  }
  // ③ 빈칸형 정답 진행 소리(D13과 같음 — 120 BPM 코드당 2박, 문제 진입 후 자동 1회, 스피커를 다시 누르면 멈춤)
  const PLAY_STEP_SEC = 60 / 120 * 2, AUTOPLAY_MS = 250;
  const play = { gen: 0, on: false, timer: null, auto: null };
  function playProg() {
    if (play.on) { stopSound(); return; }
    const it = cur();
    if (!qz || it.type !== 'dfill' || typeof GuitarAudio === 'undefined') return;
    const names = it.prog.map(function (c, i) { return i === it.target && !it.reverse ? it.answer : c; });
    const gen = ++play.gen;
    Promise.resolve().then(function () { return GuitarAudio.resume && GuitarAudio.resume(); }).then(function () { return GuitarAudio.ready && GuitarAudio.ready(); }).catch(function () {}).then(function () {
      if (gen !== play.gen || !qz || qz.quit || qz.over || cur() !== it) return;   // 기다리는 사이 정리·이탈·문제 전환
      const t0 = Tone.now() + 0.08, V = it.key === 'D' ? VOICINGS_D : VOICINGS;
      S.sequence(names.map(function (c, i) { return { m: fretsToMidis(V[c]), at: i * PLAY_STEP_SEC, dur: PLAY_STEP_SEC * 0.92, rel: 0.35 }; }), t0, S.quizOut);
      play.on = true;
      const btn = $('jq-content').querySelector('.combo-v2-speaker');
      if (btn) btn.classList.add('is-playing');
      play.timer = setTimeout(function () { play.on = false; play.timer = null; if (btn) btn.classList.remove('is-playing'); }, names.length * PLAY_STEP_SEC * 1000 + 400);
    });
  }
  // 하드컷(CLAUDE.md 0-7) — 문제 전환·보기 고르기·제출·다시 풀기·오답풀이 진입·완주·이탈. 코드 소리 자동 재생·진행 소리 예약도 함께
  function playQ(it) { playChord(it.chord); }
  function stopSound() {
    clearTimeout(autoTimer); autoTimer = null;
    chordGen++;
    play.gen++;
    clearTimeout(play.timer); clearTimeout(play.auto);
    play.timer = play.auto = null; play.on = false;
    document.querySelectorAll('#jq-content .combo-v2-speaker.is-playing').forEach(function (el) { el.classList.remove('is-playing'); });
    if (typeof GuitarAudio !== 'undefined' && GuitarAudio.panic) GuitarAudio.panic();
  }
  function autoPlay(it) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      autoTimer = null;
      if (!qz || qz.judged || qz.quit || qz.over || cur() !== it) return;
      playQ(it);
    }, 180);
    const card = $('jq-content').querySelector('.ms-quiz-question-card');
    if (card) card.addEventListener('pointerup', function () { if (qz && !qz.over && cur() === it) playQ(it); });
  }

  let pairSel = null, pairs = [], dfSel = null, b7Miss = [];
  function render() {
    stopSound();   // 앞 문제 소리·예약을 하드컷 — 새 문제는 무음에서 시작(CLAUDE.md 0-7)
    const it = cur(), box = $('jq-content');
    fillSel = {}; pairSel = null; pairs = []; dfSel = null; b7Miss = [];
    $('jq-title').textContent = it.type === 'dfill' && it.reverse ? QZ_TITLES.dfillRev : QZ_TITLES[it.type];
    $('jq-review-badge').hidden = qz.phase !== 'review';
    if (it.type === 'pick' && it.variant === 'd2n') {   // 다이어그램을 보고 이름 고르기(D11과 같음)
      box.innerHTML = '<div class="ms-quiz-question-card jq-qcard jq-qcard--diag n5q-card"><button type="button" class="combo-v2-speaker" aria-label="지금 코드 듣기">' + ICON_SOUND + '</button>' + diagCard(it.chord) + '<span class="jq-qask">' + TOUCH_HINT + '</span></div>' +
        '<div class="jq-cq-answer"><div class="jq-bubble">알맞은 코드 이름을 고르세요</div><div class="ms-quiz-choices jq-cq-choices">' +
        it.choices.map(function (c) { return '<button type="button" class="ms-quiz-choice-card ms-quiz-choice-card--text" data-v="' + c + '">' + c + '</button>'; }).join('') + '</div></div>';
      paintQ(box.querySelector('.n3q-cv'), chords()[it.chord], chords()[it.chord].order, Math.min(box.clientWidth - 64, 240));
      bindChoices();
      autoPlay(it);
    } else if (it.type === 'pick') {   // 이름을 보고 다이어그램 고르기(D11과 같음)
      box.innerHTML = '<div class="ms-quiz-question-card jq-qcard n5q-card"><button type="button" class="combo-v2-speaker" aria-label="지금 코드 듣기">' + ICON_SOUND + '</button><span class="ms-quiz-question-name">' + it.chord + '</span><span class="jq-qask">' + TOUCH_HINT + '</span></div>' +
        '<div class="jq-cq-answer"><div class="jq-bubble">알맞은 코드 다이어그램을 고르세요</div><div class="ms-quiz-choices jq-cq-choices jq-cq-choices--diag jq-cq-choices--diag4">' +
        it.choices.map(function (c) { return '<div class="ms-quiz-choice-card" data-v="' + c + '"><div class="ms-quiz-choice-canvas-slot">' + diagCard(c) + '</div></div>'; }).join('') + '</div></div>';
      box.querySelectorAll('.n3q-cv').forEach(function (cv) {
        const c = chords()[cv.dataset.chord];
        paint(cv, c, c.order.length, false, false, Math.max(60, Math.floor(cv.parentNode.clientWidth)), null, 40);
      });
      bindChoices();
      autoPlay(it);
    } else if (it.type === 'fill') {   // 점 찍기(D11과 같음)
      box.innerHTML = infoCard(it.chord + '코드의', '빠진 점을', '찍어주세요') +
        '<div class="jq-board"><div class="n3q-wrap" id="n3q-wrap">' + diagCard(it.chord) + '<div class="n3q-dots" id="n3q-dots"></div></div></div>';
      const w = Math.min(box.clientWidth, QD_W);
      $('n3q-wrap').style.width = w + 'px';
      $('n3q-wrap').style.setProperty('--n3q-w', w + 'px');
      paintQ(box.querySelector('.n3q-cv'), chords()[it.chord], it.given, w, it.givenOpen);
      $('n3q-wrap').addEventListener('click', fillTap);
      fillDots();   // 오답풀이면 앞서 맞힌 점을 정답색으로
    } else if (it.type === 'b7') {   // b7 찾기(D12 3음 찾기와 같은 화면)
      box.innerHTML = infoCard(it.chord + '코드에서', '3음을', '찾아 눌러주세요') +
        '<div class="jq-board"><div class="n3q-wrap" id="n3q-wrap"><canvas class="n3q-cv"></canvas><div class="n3q-dots" id="n3q-dots"></div></div></div>';
      const w = Math.min(box.clientWidth, QD_W);
      $('n3q-wrap').style.width = w + 'px';
      $('n3q-wrap').style.setProperty('--n3q-w', w + 'px');
      paintB(box.querySelector('.n3q-cv'), chords()[it.chord], w);
      $('n3q-wrap').addEventListener('click', b7Tap);
    } else if (it.type === 'pair') {   // ③ 연결형(D13과 같음)
      const col = function (side) {
        return '<div class="combo-v2-pair-col" data-side="' + side + '">' + it[side].map(function (d) {
          return '<button type="button" class="combo-v2-pair-card cd-card" data-pair="' + d + '">' + (side === 'left' ? nm(DIA.filter(function (x) { return x.deg === d; })[0].chord, it.key) : roman(d)) + '</button>';
        }).join('') + '</div>';
      };
      box.innerHTML = infoCard((it.key || 'C') + ' key 다이어토닉 코드를', '', '짝지어 주세요') + '<div class="combo-v2-pairs jq-pairs">' + col('left') + col('right') + '</div>';
      box.querySelector('.jq-pairs').addEventListener('click', function (e) { const c = e.target.closest('.combo-v2-pair-card'); if (c && !c.classList.contains('is-ok')) pairTap(c); });
    } else {   // ③ 빈칸형(D13과 같음)
      const blanks = it.prog.map(function (c, i) {
        const t = i === it.target, deg = degOfChord(c);
        return '<div class="combo-v2-blank ' + (t ? 'is-target' : 'is-fixed') + '"><div class="combo-v2-blank-slot">' + (t ? '' : '<span class="combo-v2-fixed-text">' + (it.reverse ? roman(deg) : nm(c, it.key)) + '</span>') + '</div>' +
          '<div class="combo-v2-blank-deg' + (it.reverse ? ' is-chord' : '') + '">' + (it.reverse ? nm(c, it.key) : roman(deg)) + '</div></div>';
      }).join('');
      box.innerHTML = infoCard((it.key || 'C') + ' key 다이어토닉 코드에서', '', it.reverse ? '빈칸에 알맞은 도수를 채워주세요' : '빈칸에 알맞은 코드를 채워주세요', true) +
        '<div class="combo-v2-blanks-wrap"><div class="combo-v2-blanks" id="jq-blanks">' + blanks + '</div></div>' +
        '<div class="combo-v2-choices" id="jq-choices">' + it.choices.map(function (v) { return '<button type="button" class="combo-v2-chip combo-v2-chip--choice cd-card" data-v="' + v + '">' + fmt(v, it.reverse, it.key) + '</button>'; }).join('') + '</div>';
      box.querySelector('.combo-v2-speaker').addEventListener('click', playProg);
      $('jq-choices').addEventListener('click', function (e) { const b = e.target.closest('.combo-v2-chip--choice'); if (b) dfChoose(b); });
      play.auto = setTimeout(function () { play.auto = null; if (qz && !qz.judged && cur() === it) playProg(); }, AUTOPLAY_MS);
    }
    qBtn('제출하기', false);
  }

  // ── 피크 — 답할 때 1개 차감(사용자 지정 2026-11-12: 문제가 나올 때가 아니라 답을 낼 때. 진입만으로는 빠지지 않음) ──
  function cardJudge(b) {
    if (!qz || qz.judged) return;
    stopSound();   // 보기를 고르면 문제 소리는 바로 끊음
    const it = cur(), ok = b.dataset.v === it.answer;
    $('jq-content').querySelectorAll('.ms-quiz-choice-card').forEach(function (c) {
      if (c.dataset.v === it.answer) c.classList.add('ms-quiz-choice-card--correct');
      else if (c === b) c.classList.add('ms-quiz-choice-card--wrong');
    });
    $('jq-content').querySelector('.jq-cq-choices').classList.add('is-locked');
    verdict(ok);
  }
  // ── 점 찍기 — 다이어그램의 칸(1~4프렛 × 6줄)을 누르면 점 + 그 자리 소리, 같은 자리를 다시 누르면 지움. 한 줄에는 점 하나(다른 프렛을 누르면 옮겨 감).
  //  이미 찍혀 있는 줄은 건드릴 수 없음. 칸 위치는 voicing-canvas.js 기준 치수(기준 폭 440×352): 프렛 칸 폭 60·시작 x 105 / 줄 간격 38.4·1번줄 y 80 / 점 지름 36.48(= 폭의 8.29%)
  let fillSel = {};   // 줄(1~6) → 찍은 프렛
  function givenStrings(it) { const c = chords()[it.chord], o = {}; it.given.forEach(function (n) { const sp = fingerSpan(c, n); for (let s = sp[0]; s <= sp[1]; s++) if (c.fing[s] === n) o[s + 1] = true; }); (it.givenOpen || []).forEach(function (st) { o[st] = true; }); (c.entry && c.entry.openMute || []).forEach(function (m, s) { if (m === 'mute') o[s + 1] = true; });   /* 뮤트 줄(X)도 누를 수 없음(2026-12-12 사용자 지정) */ return o; }   // 바레 손가락은 덮는 줄 전부
  function fillPos(e) {
    const r = $('n3q-wrap').querySelector('canvas').getBoundingClientRect();
    const bx = (e.clientX - r.left) / r.width * VoicingCanvas.BASE_W, by = (e.clientY - r.top) / r.height * VoicingCanvas.BASE_H;
    const f = bx < QD.x0 ? (bx >= QD.x0 - 70 ? 0 : -1) : Math.floor((bx - QD.x0) / QD.fw) + 1, s = Math.round((by - QD.y0) / QD.sh) + 1;   // 너트 왼쪽 개방현 칸(70px) = 프렛 0
    return f < 0 || f > VoicingCanvas.FRETS || s < 1 || s > 6 ? null : [s, f];
  }
  function dotHtml(s, f, cls, label) {
    return '<span class="n3q-dot ' + cls + (f === 0 ? ' is-open' : '') + '" data-s="' + s + '" style="left:' + (f === 0 ? QD.x0 - 35 : QD.x0 + (f - 0.5) * QD.fw) / VoicingCanvas.BASE_W * 100 + '%;top:' + (QD.y0 + (s - 1) * QD.sh) / VoicingCanvas.BASE_H * 100 + '%;width:' + QD.dot * (f === 0 ? 1.05 : 1) / VoicingCanvas.BASE_W * 100 + '%">' + (label || '') + '</span>';
  }
  function fillDots() {
    $('n3q-dots').innerHTML = keptHtml(cur()) + Object.keys(fillSel).map(function (s) { return dotHtml(+s, fillSel[s], ''); }).join('');
  }
  // 오답풀이 — 앞서 맞힌 점(본 문제·앞선 다시 풀기)은 정답색으로 남겨 두고 다시 누를 수 없게, 나머지 자리만 찍게 함(사용자 지정 2026-11-21 — CLAUDE.md 0-8 '틀린 그 지점에서 교정')
  function fillKept(it) {
    if (!(qz && qz.phase === 'review' && it.kept)) return [];
    // 예외(사용자 지정 2026-12-12): 정답 자리를 전부 맞히고 엉뚱한 점까지 찍어 틀린 문제는 남길 점이 정답 전부라 찍을 자리가 없어 막힘 → 남긴 점을 비우고 처음부터 다시 전부 찍게 함(저장된 이어 풀기 세션도 화면을 띄울 때 적용)
    if (it.ans.every(function (k) { return it.kept.indexOf(k) >= 0; })) return [];
    return it.kept;
  }
  function keptStrings(it) { const o = {}; fillKept(it).forEach(function (k) { o[k.split('-')[0]] = true; }); return o; }
  function keptHtml(it) { const fing = chords()[it.chord].fing; return fillKept(it).map(function (k) { const sf = k.split('-'); return dotHtml(+sf[0], +sf[1], 'is-ok', ''); }).join(''); }
  function fillTap(e) {
    if (!qz || qz.judged) return;
    const p = fillPos(e), it = cur();
    if (!p || givenStrings(it)[p[0]] || keptStrings(it)[p[0]]) return;
    if (fillSel[p[0]] === p[1]) delete fillSel[p[0]];
    else { fillSel[p[0]] = p[1]; J.note(OPEN_MIDI[p[0] - 1] + p[1], J.audioT0(), 1.4, 0.6); }
    fillDots();
    qBtn('제출하기', Object.keys(fillSel).length > 0);
  }
  // 제출 — 빠진 점을 정확히 그 자리에 전부 찍었을 때만 정답. 표시: 맞은 점 초록(--ok) / 틀린 점 빨강(--ng) / 못 찾은 자리 점선 원(--miss)
  function fillJudge() {
    const it = cur(), picked = Object.keys(fillSel).map(function (s) { return s + '-' + fillSel[s]; });
    const kept = fillKept(it);   // 남겨 둔 점(오답풀이) — 찍은 점과 합쳐 빠진 자리를 전부 채우면 정답
    const ok = picked.every(function (k) { return it.ans.indexOf(k) >= 0; }) && it.ans.every(function (k) { return picked.indexOf(k) >= 0 || kept.indexOf(k) >= 0; });
    it.kept = (it.kept || []).concat(picked.filter(function (k) { return it.ans.indexOf(k) >= 0 && (it.kept || []).indexOf(k) < 0; }));   // 맞힌 점 기록(오답풀이에서 남김)
    let h = kept.map(function (k) { const sf = k.split('-'); return dotHtml(+sf[0], +sf[1], 'is-ok', ''); }).join('');
    // 채점 뒤 정답 자리에도 손가락 번호는 쓰지 않음(사용자 지정 2026-11-16 — 노드11은 번호 생략)
    picked.forEach(function (k) { const sf = k.split('-'), hit = it.ans.indexOf(k) >= 0; h += dotHtml(+sf[0], +sf[1], hit ? 'is-ok' : 'is-ng', ''); });
    it.ans.forEach(function (k) { if (picked.indexOf(k) < 0 && kept.indexOf(k) < 0) { const sf = k.split('-'); h += dotHtml(+sf[0], +sf[1], 'is-miss', ''); } });
    $('n3q-dots').innerHTML = h;
    verdict(ok);
    if (ok) barreSettle(it);
  }
  // F 바레 — 정답이면 찍은 두 점(1·2번줄)이 바레 막대로 바뀜(사용자 지정: 제출 전엔 점만). 정답 점을 잠깐 보여 준 뒤 다이어그램을 손가락까지 다시 그리고(막대) 그 줄의 점은 사라짐
  const BARRE_SETTLE_MS = 500;
  function barreSettle(it) {
    const c = chords()[it.chord];
    const bf = c.order.filter(function (n) { const sp = fingerSpan(c, n); return it.given.indexOf(n) < 0 && sp[1] > sp[0]; });
    if (!bf.length) return;
    const strs = [];
    bf.forEach(function (n) { const sp = fingerSpan(c, n); for (let s = sp[0]; s <= sp[1]; s++) if (c.fing[s] === n) strs.push(s + 1); });
    const tok = qz;
    setTimeout(function () {
      const wrap = $('n3q-wrap');
      if (qz !== tok || qz.quit || qz.over || cur() !== it || !wrap) return;   // 그 사이 다음 문제·이탈
      const cv = wrap.querySelector('canvas');
      paintQ(cv, c, it.given.concat(bf), parseFloat(cv.style.width));
      $('n3q-dots').querySelectorAll('.n3q-dot').forEach(function (el) { if (strs.indexOf(+el.dataset.s) >= 0) el.classList.add('is-gone'); });
    }, BARRE_SETTLE_MS);
  }
  // ② b7 찾기 — 소리 나는 자리(누르는 점 = 그 프렛 칸, 개방현 = 너트 왼쪽 O 자리)를 누르면 그 음이 울리고 바로 채점(D12 thirdTap과 같음).
  //  오답풀이(CLAUDE.md 0-8): 틀리면 그 점만 빨강으로 남기고(정답은 보여 주지 않음) 같은 화면에서 맞힐 때까지. 틀린 점의 빨강은 맞힌 뒤에도 유지
  function b7Pos(e, c) {
    const r = $('n3q-wrap').querySelector('canvas').getBoundingClientRect();
    const bx = (e.clientX - r.left) / r.width * VoicingCanvas.BASE_W, by = (e.clientY - r.top) / r.height * VoicingCanvas.BASE_H;
    const s = Math.round((by - QD.y0) / QD.sh);
    if (s < 0 || s > 5 || c.frets[s] == null) return -1;
    const f = c.frets[s], lo = f === 0 ? QD.ox - QD.fw / 2 : QD.x0 + (f - 1) * QD.fw, hi = f === 0 ? QD.x0 : QD.x0 + f * QD.fw;
    return bx >= lo && bx <= hi ? s : -1;
  }
  function b7Tap(e) {
    if (!qz || qz.judged) return;
    const it = cur(), c = chords()[it.chord], s = b7Pos(e, c);
    if (s < 0) return;
    J.note(OPEN_MIDI[s] + c.frets[s], J.audioT0(), 1.4, 0.6);   // 누른 자리 음(틀려도)
    const ans = b7Str(c), ok = s === ans, cv = $('n3q-wrap').querySelector('canvas');
    if (qz.phase === 'review' && !ok) {
      if (b7Miss.indexOf(s) < 0) b7Miss.push(s);
      const col = [null, null, null, null, null, null];
      b7Miss.forEach(function (x) { col[x] = '#FF3B30'; });
      paintB(cv, c, parseFloat(cv.style.width), col);
      setTimeout(function () { if (qz && !qz.quit && !qz.judged) judgeSound(false); }, 250);
      return;
    }
    const col = colorAt(ans, '#34C759');   // 정답 초록 · 누른 오답 빨강 — 점(개방현은 O 대신 채운 점) 자체를 칠함
    if (!ok) col[s] = '#FF3B30';
    b7Miss.forEach(function (x) { col[x] = '#FF3B30'; });
    paintB(cv, c, parseFloat(cv.style.width), col);
    verdict(ok, 250);
  }
  // ③ 연결형 — D13과 같은 조작(카드 탭 → 반대편 카드 탭 = 짝, 짝을 다시 탭하면 풀림, 다 짝지으면 제출)
  const PAIR_COLORS = ['var(--icon-blue)', 'var(--icon-purple)', 'var(--icon-yellow)', 'var(--icon-pink)'];
  function pairTap(card) {
    if (qz.judged) return;
    if (typeof _playConfirmSfx === 'function') _playConfirmSfx();
    const side = function (c) { return c.parentNode.dataset.side; };
    const ex = pairs.find(function (p) { return p.a === card || p.b === card; });
    if (ex) {
      [ex.a, ex.b].forEach(function (c) { c.classList.remove('is-paired'); c.style.removeProperty('--pair-c'); });
      pairs.splice(pairs.indexOf(ex), 1);
    } else if (pairSel && side(pairSel) !== side(card)) {
      const used = pairs.map(function (p) { return p.color; });
      const color = PAIR_COLORS.find(function (c) { return used.indexOf(c) < 0; }) || PAIR_COLORS[0];
      const a = side(card) === 'left' ? card : pairSel, b = a === card ? pairSel : card;
      [a, b].forEach(function (c) { c.classList.remove('is-sel'); c.classList.add('is-paired'); c.style.setProperty('--pair-c', color); });
      pairs.push({ a: a, b: b, color: color });
      pairSel = null;
    } else {
      if (pairSel) pairSel.classList.remove('is-sel');
      pairSel = card;
      card.classList.add('is-sel');
      return;
    }
    if (pairSel) { pairSel.classList.remove('is-sel'); pairSel = null; }
    qBtn('제출하기', pairs.length === cur().left.length);
  }
  function pairJudge() {
    let all = true;
    pairs.forEach(function (p) {
      const ok = p.a.dataset.pair === p.b.dataset.pair;
      if (!ok) all = false;
      [p.a, p.b].forEach(function (c) { c.classList.remove('is-paired'); c.classList.add(ok ? 'is-ok' : 'is-ng'); });
    });
    $('jq-content').querySelector('.jq-pairs').classList.add('is-locked');
    verdict(all);
  }
  // ③ 빈칸형 — 보기를 탭하면 빈칸에 칩(다른 보기 = 선택 변경), 제출하기로 채점(D13과 같음)
  function dfTarget(popped) {
    const it = cur(), slot = $('jq-blanks').querySelector('.is-target .combo-v2-blank-slot');
    slot.innerHTML = dfSel == null ? '' : '<div class="combo-v2-chip cd-card' + (popped ? ' combo-block--pop' : '') + '">' + fmt(dfSel, it.reverse, it.key) + '</div>';
  }
  function dfChoose(b) {
    if (qz.judged || b.classList.contains('is-miss') || b.dataset.v === dfSel) return;
    if (typeof _playConfirmSfx === 'function') _playConfirmSfx();
    dfSel = b.dataset.v;
    $('jq-choices').querySelectorAll('.combo-v2-chip--choice').forEach(function (c) { c.classList.toggle('is-sel', c === b); });
    dfTarget(true);
    qBtn('제출하기', true);
  }
  function dfJudge() {
    const it = cur(), ok = dfSel === it.answer;
    const chip = $('jq-blanks').querySelector('.is-target .combo-v2-chip');
    if (chip) chip.classList.add(ok ? 'is-ok' : 'is-ng');
    const deg = $('jq-blanks').querySelector('.is-target .combo-v2-blank-deg');
    if (deg) { if (!it.reverse) deg.innerHTML = roman(degOfChord(it.answer)); deg.classList.add(ok ? 'is-ok' : 'is-ng'); }
    $('jq-choices').classList.add('is-locked');
    verdict(ok);
  }
  // ③ 오답풀이 재도전(CLAUDE.md 0-8, D13과 같음) — 연결형은 맞힌 짝을 남기고 틀린 짝만 풀림, 빈칸형은 틀린 보기를 연한 오답색으로 막고 빈칸을 비움
  function retry() {
    stopSound();
    const it = cur();
    if (!$('jq-content').querySelector(it.type === 'pair' ? '.jq-pairs' : '#jq-blanks')) { render(); return; }   // 이어 풀기로 막 들어옴(화면이 없음)
    qz.judged = false;
    qz.canRetry = false;
    if (it.type === 'pair') {
      pairs = pairs.filter(function (p) {
        if (p.a.dataset.pair === p.b.dataset.pair) return true;
        [p.a, p.b].forEach(function (c) { c.classList.remove('is-ng'); c.style.removeProperty('--pair-c'); });
        return false;
      });
      $('jq-content').querySelector('.jq-pairs').classList.remove('is-locked');
    } else {
      $('jq-choices').querySelectorAll('.combo-v2-chip--choice').forEach(function (b) { if (b.dataset.v === dfSel) { b.classList.remove('is-sel'); b.classList.add('is-miss'); } });
      dfSel = null;
      $('jq-choices').classList.remove('is-locked');
      const deg = $('jq-blanks').querySelector('.is-target .combo-v2-blank-deg');
      if (deg) { deg.classList.remove('is-ok', 'is-ng'); if (!it.reverse) deg.innerHTML = roman(degOfChord(it.prog[it.target])); }
      dfTarget(false);
    }
    qBtn('제출하기', false);
  }


  // ── 오버레이 — 리하모니 화성학(chord-combo.js)과 같은 시스템: 오답풀이 안내 / 완주(트로피·칭찬·색종이) ──

  function acceptSaved(o) {
      if (o.qs.some(function (x) { return x && x.type === 'b7'; })) return false;   // 3음 찾기가 들어 있던 옛 저장분(2026-11-24 뺌)은 새로
    return true;
  }
  function startQuiz() {
    K.start({
      nodeId: NODE_ID, clearName: '필수 코드 암기',
      bind: function (q) { qz = q; },
      make: function (star) {  return makeQuestions(star); },
      render: function () { render(); },
      title: function (it) { return QZ_TITLES[it.type]; },
      submit: function () { const it = cur(); if (it.type === 'fill' && Object.keys(fillSel).length) fillJudge();
      else if (it.type === 'pair') { stopSound(); pairJudge(); }
      else if (it.type === 'dfill' && dfSel != null) { stopSound(); dfJudge(); } },
      retry: function () { const t = cur().type; if (t === 'pair' || t === 'dfill') retry(); else render(); },
      stop: stopSound,
      accept: acceptSaved,
    });
  }



  J.register(NODE_ID, { layers: ['n14-grid', 'n14-dg', 'n14-all', 'n20s-names'], steps: steps, groups: groups, build: build, doneLabel: '퀴즈 시작!', replayCut: steps.length - 1, quiz: startQuiz, canResume: function () { return K.canResumeNode(NODE_ID, acceptSaved); } });   // 마지막 = 퀴즈 안내 칸
})();
