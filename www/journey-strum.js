// ───────────────────────────────────────────────────────────
// 여정 공용 — 주법·코드진행 재생 도구 (2026-12-22, 노드마다 복사돼 있던 재생 코드를 한 곳으로)
//   무엇을 칠지 계산(줄 고르기 · 주법 칸 → 스트로크 · 울릴 길이)과 강의용 반복 재생을 담당. 악보·다이어그램 같은 화면은 노드 몫.
//   코드가 바뀌면 앞 코드를 끊는 규칙이 이 안에 있음 — 노드는 "몇 번째 칸에 어떤 코드인지"만 넘기면 됨(빠뜨릴 수 없게).
//   시계는 강의 엔진 것(J.later · J.now) — 일시정지·화면 터치 당기기·칸 이동이 그대로 먹음. 코드반주 훈련(chordplay-practice.js)은 자기 시계를 따로 씀
//   불러오는 순서: journey-lesson.js 뒤, 노드 파일 앞(journey-lesson.html)
// ───────────────────────────────────────────────────────────
window.JnyStrum = (function () {
  'use strict';
  // ── 줄 — 코드 데이터 배열은 1번줄(맨 위) → 6번줄 순서 ──
  const OPEN_MIDI = [64, 59, 55, 50, 45, 40];
  //  all 6→1번줄 / up6 1→6번줄 / w4 4→1번줄(약박) / l3 6→4번줄(8비트 다운의 약박) / u3 1→3번줄(업 스트로크)
  const ORDER = { all: [5, 4, 3, 2, 1, 0], up6: [0, 1, 2, 3, 4, 5], w4: [3, 2, 1, 0], l3: [5, 4, 3], u3: [0, 1, 2] };
  function midis(c, kind) {   // 안 울리는 줄(X)은 뺌
    return ORDER[kind || 'all'].filter(function (s) { return c.frets[s] !== null; }).map(function (s) { return OPEN_MIDI[s] + c.frets[s]; });
  }

  // ── 스트로크 = [줄 선택, 세기('acc' 강 / 'weak' 약 / undefined 보통), 울릴 길이(ms, 0 = 1초), 칼립소 소리인지] ──
  // 주법 p: s = 칸(D 다운 / U 업 / - 헛 스트로크), acc = 강세 칸(0부터), mid = 중간 강세 칸, weak = 약한 다운의 줄 선택(없으면 w4), cell = 한 칸 길이(ms), tr = 칼립소 소리
  //  강세 = 모든 줄, 다음 강세까지 울림(약박에서 안 치는 저음이 중간에 '뚝' 끊기지 않게) / 중간 강세 = 모든 줄 보통 세기 / 약한 다운 = w4 / 업 = u3 약하게 / 강세 없이 칠 땐 다운 = 모든 줄 보통 세기
  //  칼립소 = 마디 끝까지 울림(코드반주 훈련과 같은 소리)
  // ── 여정에서 배우는 주법 표 — 강의와 퀴즈가 같이 씀. 노드 9·10·11 공용. 노드 21의 ca·s6·s12는 별개의 주법이라 그 파일에 따로 있음(사용자 확정 2026-12-22) ──
  //  s = 칸(D·U·헛 '-'), acc = 강세 칸, g = 몇 칸씩 묶는지, cell = 한 칸 ms
  const Q70 = 60000 / 70, DQ50 = 60000 / 50;   // 3/4·4/4의 박(4분음표, 70bpm) / 6/8의 박(점4분음표 = 세 칸, 50bpm)
  const PATS = {
    ca: { s: 'D-DU-UDU', acc: [2, 6], g: 2, cell: 60000 / 80 / 2, tr: true },   // 칼립소 — 80bpm, 2·4번째 박 강세(사용자 지정 2026-11-21). tr = 코드반주 훈련 소리
    w3: { s: 'DDD', acc: [0], g: 0, cell: Q70 },   // 3/4
    w6: { s: 'D-DUDU', acc: [0], g: 2, cell: Q70 / 2 },   // 3/4 쪼갠 박자
    s6: { s: 'DDDDDD', acc: [0, 3], mid: [3], g: 3, cell: DQ50 / 3 },   // 6/8 강약약중약약 — mid = 중간 강세 칸
    s12: { s: 'D--UDUD--UDU', acc: [0, 6], mid: [6], g: 6, cell: DQ50 / 6 },   // 6/8 D - - UDU | D - - UDU(사용자 지정 2026-11-21)
    d8: { s: 'DDDDDDDD', acc: [2, 6], g: 2, cell: Q70 / 2, weak: 'l3' },   // 8비트 다운
    du: { s: 'DUDUDUDU', acc: [0, 4], g: 2, cell: Q70 / 2 },   // 8비트 다운업
    gh: { s: 'D-DUD-DU', acc: [0, 4], g: 2, cell: Q70 / 2 },   // 헛 스트로크
  };

  function strokeOf(p, i, accOn) {   // 칸 i의 스트로크. 헛 스트로크면 null
    const ch = p.s.charAt(i), k = p.acc.indexOf(i), n = p.s.length;
    if (ch === '-') return null;
    if (!p.acc.length) accOn = false;   // 강세 없는 주법
    if (p.tr) return [ch === 'U' ? 'u3' : 'all', !accOn ? undefined : k >= 0 ? 'acc' : ch === 'U' ? 'weak' : undefined, (n - i) * p.cell, true];
    if (accOn && k >= 0) {
      const nx = k + 1 < p.acc.length ? p.acc[k + 1] : p.acc[0] + n;
      return ['all', p.mid && p.mid.indexOf(i) >= 0 ? undefined : 'acc', (nx - i) * p.cell];
    }
    if (ch === 'U') return ['u3', 'weak', 0];
    return accOn ? [p.weak || 'w4', 'weak', 0] : ['all', undefined, 0];
  }
  // 스트로크 → 소리 값. iv = 줄 사이 간격(초), dur = 울릴 길이, rel = 끝 여운. 칼립소 값은 코드반주 훈련(STRUM_STROKE_SEC·STRUM_NOTE_RELEASE) 그대로
  function soundOf(st) {
    if (st[3]) return { iv: 0.005, dur: st[2] / 1000, rel: 0.1 };
    return { iv: 0.012, dur: st[2] ? st[2] / 1000 + 0.05 : 1.0, rel: 0.3 };
  }

  // ── 코드가 바뀌는 순간 앞 코드를 끊음(사용자 지정 2026-12-22) — 실제 기타도 코드를 바꾸는 찰나에 줄이 뮤트됨 ──
  //  예약한 음은 나중에 골라 끊을 수 없어(cutAt은 새 코드까지 막음) 칠 때 끝나는 시각을 미리 정함(guitar-audio.js strumAt의 endAt — 모든 줄을 한꺼번에 놓음).
  //  뮤트는 귀에 띄지 않아야 함: 새 코드는 치는 시각보다 약 0.02초 뒤에 들리기 시작하므로 그때까지 앞 코드를 살려 두고(CUT_LATE) 새 소리에 묻혀 빠르게 사라지게(CUT_REL).
  //  실제 샘플로 잰 값(2026-12-22) — 코드가 바뀌기 0.06초 전에 끊었을 땐 소리가 -37dB까지 꺼졌다 켜져 빈 틈이 들렸음. 지금은 꺼짐 없이 이어지고 앞 코드는 0.06초 안에 사라짐
  const CUT_LATE = 0.02, CUT_REL = 0.03;
  function needSec(sd) { return sd.dur + sd.rel; }   // 다음 코드까지 이만큼 남아 있으면 끊을 필요 없음
  function cutAtChange(sd, left) {   // left = 다음 코드까지 남은 시간(초), null = 안 바뀜. until = 친 시각부터 놓을 때까지(초)
    if (left == null || needSec(sd) <= left) return sd;
    return { iv: sd.iv, dur: sd.dur, rel: CUT_REL, until: left + CUT_LATE };
  }

  // ── 강의 재생 ──
  function J() { return window.JourneyLesson; }
  // 스트로크 하나를 지금 침. chord = 코드 하나(안 바뀜) 또는 함수(칸 번호 → 코드) — 함수면 n번째 칸부터 앞을 보고 코드가 바뀌는 칸에서 끊음
  //  cell = 칸 하나 길이(ms), iv = 줄 사이 간격을 바꿀 때(느린 시범)
  const SLOW_IV = 0.04;   // 줄이 하나씩 들리는 느린 시범
  function play(st, chord, n, cell, iv) {
    if (!st) return;
    const at = typeof chord === 'function' ? chord : null, c = at ? at(n) : chord;
    let sd = soundOf(st), left = null;
    if (at) for (let k = 1; (k - 1) * cell / 1000 < needSec(sd); k++) if (at(n + k) !== c) { left = k * cell / 1000; break; }
    sd = cutAtChange(sd, left);
    J().strum(midis(c, st[0]), J().audioT0(), sd.dur, sd.rel, st[1], iv == null ? sd.iv : iv, sd.until);
  }
  function ring(c) { J().strum(midis(c), J().audioT0(), 2.2, 1.0); }   // 코드 소리 한 번(길게)

  // 다음으로 넘어갈 때까지 계속 재생. fn(n) = n번째 칸 / ready = 이만큼 재생하면 "다음" 켜짐(그 뒤로도 계속) / stop = 이만큼 재생하면 멈춤 / alive = 거짓이면 끝(마디 터치로 새로 시작 등)
  //  끊긴 재생(건너뛰기·칸 이동)도 끝낸 것으로 — 안 그러면 '다음'이 엔진 안전 시간(20초) 뒤에야 켜짐. 모든 지연이 J.later라 칸 이동·이탈·일시정지에서 엔진이 한꺼번에 정리
  function loop(ms, fn, ready, stop, alive) {
    if (J().skipping()) return Promise.resolve();
    let n = 0, t0 = J().now(), done;
    const p = new Promise(function (r) { done = r; });
    (function tick() {
      if ((alive && !alive()) || J().skipping()) { done(); return; }
      const now = J().now();
      if (now - (t0 + n * ms) > ms) t0 = now - n * ms;   // 일시정지 뒤 복귀처럼 크게 밀렸으면 지금부터 다시 맞춤
      fn(n);
      n++;
      if (n === ready) done();
      if (n === stop) return;
      J().later(tick, Math.max(0, t0 + n * ms - J().now()));
    })();
    return p;
  }

  // 주법 칸의 재생 위치 세로선 — 한 마디(barMs)에 한 번 왼쪽 → 오른쪽, 소리와 맞춰 시작. r = 줄 번호(주법 칸이 두 줄인 화면)
  function sweepLater(gridId, barMs, r) {
    J().later(function () {
      const g = document.getElementById(gridId), ph = g.querySelector('.strum-playhead'), row = g.querySelectorAll('.strum-beat-grid')[r || 0];
      const a = row.firstElementChild, b = row.lastElementChild;
      ph.style.transition = 'none';
      ph.style.top = a.offsetTop + 'px';
      ph.style.height = a.offsetHeight + 'px';
      ph.style.left = a.offsetLeft + 'px';
      ph.style.opacity = '1';
      void ph.offsetWidth;
      ph.style.transition = 'left ' + barMs + 'ms linear, opacity 0.12s';
      ph.style.left = (b.offsetLeft + b.offsetWidth) + 'px';
    }, J().leadMs());
  }

  // ── 미리 예약하는 재생 ──
  // 코드를 차례로 — items = [{ m: midi 배열, at: 시작(초, t0 기준), dur, rel, mode }]. 코드마다 다음 코드가 시작될 때 끊음. out = 소리 내는 함수(강의 J.strum / 퀴즈 GuitarAudio)
  function sequence(items, t0, out) {
    items.forEach(function (it, i) {
      const nx = items[i + 1], sd = cutAtChange({ iv: 0.012, dur: it.dur, rel: it.rel }, nx ? nx.at - it.at : null);
      out(it.m, t0 + it.at, sd.dur, sd.rel, it.mode, sd.iv, sd.until);
    });
  }
  function lectureOut(m, t, dur, rel, mode, iv, until) { J().strum(m, t, dur, rel, mode, iv, until); }
  function quizOut(m, t, dur, rel, mode, iv, until) { GuitarAudio.strumAt(m, iv, t, dur, rel, mode, until == null ? undefined : t + until); }
  // 퀴즈 '주법 소리' — 코드 하나로 bars마디(강의와 같은 소리)
  function patternAt(p, c, t0, bars) {
    for (let b = 0; b < bars * p.s.length; b++) {
      const st = strokeOf(p, b % p.s.length, true), sd = st && soundOf(st);
      if (st) quizOut(midis(c, st[0]), t0 + b * p.cell / 1000, sd.dur, sd.rel, st[1], sd.iv);
    }
  }

  return { PATS: PATS, OPEN_MIDI: OPEN_MIDI, SLOW_IV: SLOW_IV, midis: midis, strokeOf: strokeOf, play: play, ring: ring, loop: loop, sweepLater: sweepLater, sequence: sequence, lectureOut: lectureOut, quizOut: quizOut, patternAt: patternAt };
})();
