// ───────────────────────────────────────────────────────────
// journey-rhythm.js — 블럭·크로메틱 리듬 연습의 계산(강의 노드 10·11 rhythm-apply.js와 반복 연습이 같이 씀, 2026-12-23 강의 파일에서 옮김)
//   JnyRhythm.CHROMA [줄, 프렛, 음이름, 도수, 손가락] / cycle(블럭, 펜타인가) 한 바퀴 / bars(한 바퀴 길이, sub) 루프 마디 수
//   perPage(sub) 한 화면 마디 수 / tabMeasures(한 바퀴, sub, page) TAB 마디(TabRender.svg에 넘김)
// ───────────────────────────────────────────────────────────
window.JnyRhythm = (function () {
  'use strict';
  const CHROMA = [];   // 크로메틱 — 1번줄 → 6번줄(솔로는 1·2번줄이 중심 — 사용자 지정 2026-11-24), 5~8프렛, 손가락 = 프렛 − 4
  [1, 2, 3, 4, 5, 6].forEach(function (s) { [5, 6, 7, 8].forEach(function (f) { CHROMA.push([s, f, '', 0, f - 4]); }); });
  // ── 끝없는 상하행(사용자 지정 2026-11-24 — 블럭을 계속 올라갔다 내려오기를 반복) ──
  //  한 바퀴 = 맨 위·맨 아래 음을 한 번씩만(2n−2음: 펜타 22 · 크로메틱 46). 마디마다 4×sub음씩 이어 치면
  //  lcm(한 바퀴, 한 마디 음 수)만큼 돌아야 마디 첫 음이 다시 맞음 → 타브 마디 수 = 펜타 11 · 크로메틱 23(리듬과 관계없이)
  //  크로메틱은 줄 순서만 되돌아옴(줄마다 늘 1234 — 5678프렛): 1→6번줄 하행 후 5→1번줄 상행, 다시 2→6번줄 … (끝 줄은 되풀이하지 않음) = 한 바퀴 10줄 40음 → 2연음·4연음 5마디, 3연음 10마디
  function cycle(b, penta) {
    if (penta) return b.concat(b.slice(1, -1).reverse());
    const out = [];
    [1, 2, 3, 4, 5, 6, 5, 4, 3, 2].forEach(function (st) { b.forEach(function (n) { if (n[0] === st) out.push(n); }); });
    return out;
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function perPage(sub) { return sub >= 3 ? 1 : 2; }   // 한 화면 마디 수 — 3·4연음은 음이 많아 한 마디씩(두 자리 숫자가 겹치지 않게)
  //  마디 수가 홀수인데 한 화면이 두 마디면(2연음 — 펜타 11마디·크로메틱 5마디) 두 바퀴(22·10마디)를 한 루프로 — 마지막 화면이 한 마디로 줄지 않고 늘 두 마디씩(사용자 지정 2026-11-24)
  function bars(len, sub) { const nb = len / gcd(len, 4 * sub); return nb % perPage(sub) ? nb * 2 : nb; }
  const TAB_D = { 1: 2, 2: 1, 3: 2 / 3, 4: 0.5 };   // 음 길이(8분음표 수) — 4·8·12(셋잇단)·16비트
  function tabMeasures(cyc, sub, page) {
    const pp = perPage(sub), nb = bars(cyc.length, sub), n = 4 * sub, ms = [];
    for (let m = page * pp; m < Math.min(nb, page * pp + pp); m++) {
      const notes = [], rh = [];
      for (let k = 0; k < n; k++) { const nt = cyc[(m * n + k) % cyc.length]; notes.push({ s: nt[0], f: nt[1] }); rh.push({ n: k, d: TAB_D[sub], p: k % 2 ? 'U' : 'D' }); }
      ms.push({ notes: notes, marks: [], rhythm: rh });
    }
    return ms;
  }
  // 펜타 폼별 반주 — 진행(화면에 보이는 코드)과 backing-track.js 열쇠(사용자 지정 2026-11-23)
  const JAM = {
    G: { prog: ['C', 'Am', 'F', 'G'], key: 'jny-penta' }, C: { prog: ['Dm', 'G', 'C', 'Am'], key: 'jny-penta-c' }, A: { prog: ['F', 'G', 'Em', 'Am'], key: 'jny-penta-a' },
    E: { prog: ['C', 'G', 'Am', 'F'], key: 'jny-penta-e' }, D: { prog: ['Am', 'Em', 'F', 'G'], key: 'jny-penta-d' },
  };
  return { JAM: JAM, CHROMA: CHROMA, cycle: cycle, bars: bars, perPage: perPage, tabMeasures: tabMeasures };
})();
