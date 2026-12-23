// ───────────────────────────────────────────────────────────
// 여정 노드: 파워코드 (솔로연주 비기너 D18 — 2026-11-23, docs/solo-beginner-curriculum.md) — 핵심 노드
//   솔로 과정이지만 반주도 결국 필요해서(사용자 지정) 가장 무난한 파워코드: 1도 + 5도(+ 1도 한 옥타브 위), 표기 C5 = 'C 파이브'.
//   근음은 어느 줄에도 올 수 있지만 중저음을 두껍게 깔아 주는 역할이라 주로 6·5번줄 → 그래서 6·5번줄 음이름을 외워 두면 유용. 외울 범위 = 0~8프렛(9프렛 이상 근음은 잘 안 씀) — 강의 음이름·퀴즈 근음 모두 0~8프렛(사용자 지정 2026-11-24)
//   목표는 잡는 법이 아니라 근음 자리(6·5번줄 음이름)로 여러 key의 파워코드를 잡는 것. 도수는 D4에서 배운 말(1도·5도)
//   출제 코드 10개(사용자 지정): C C# D E F F# G G# A B(D#5·A#5 제외), 근음은 5·6번줄만, 짚기 문제는 세 음형(옥타브는 4·3번줄)만, 이름 문제는 두 음형·세 음형 섞음. 난이도 = 별1 자연음 80%·반음 20%, 별2 50%·50%(반음은 근음 5프렛 안, 첫 5문제 자연음만), 별3 무작위
//   퀴즈 엔진 = 공용 journey-quiz-kit.js
// ───────────────────────────────────────────────────────────
(function () {
  'use strict';
  const J = window.JourneyLesson, K = window.JQuizKit, B = K.board;
  const $ = J.$, em = J.em, fx = J.fx, wait = J.wait, later = J.later;
  const OPEN_MIDI = B.OPEN_MIDI;
  function none() { return Promise.resolve(); }
  function setCls(els, c, on) { els.forEach(function (el) { el.classList.toggle(c, on); }); }
  // 파워코드 자리·소리·퀴즈 = 공용(journey-quiz-types.js)
  const PW = window.JQuizTypes.power();
  const sf = PW.sf, midiK = PW.midiK, shape = PW.shape, chord = PW.chord;
  // 외울 범위 = 0~8프렛(사용자 지정 2026-11-24 — 중저음이라 9프렛 이상 근음은 잘 안 씀)
  const NAT6 = [[0, 'E'], [1, 'F'], [3, 'G'], [5, 'A'], [7, 'B'], [8, 'C']];
  const NAT5 = [[0, 'A'], [2, 'B'], [3, 'C'], [5, 'D'], [7, 'E'], [8, 'F']];

  // ═══════════════════════════ 강의 ═══════════════════════════
  const SMALL = { lo: 0, cols: 9, minF: 0, maxF: 8, fade: false };    // 0~8프렛
  let lecW = 320, curWin = SMALL;
  // 지판 = 스케일 훈련과 같은 칸 비율(B.fit — 앱 전체 동일, 사용자 지정 2026-11-24). 설명 칸 = 넥 높이 최대 140px(보기 좋게 작게)
  function size(win) { return B.fit(win, Math.min(lecW, 340), 140); }
  function build(stage) {
    stage.classList.add('is-jny');
    lecW = stage.clientWidth || (window.innerWidth - 32);
    stage.innerHTML = '<div class="jl-layers"><div class="jl-layer jl-rise n14s-fb" id="n18s-fb"><div class="n18s-name" id="n18s-name"></div><div id="n18s-fbw"></div></div></div>';
    setBoard(SMALL);
  }
  function neck() { return $('n18s-neck'); }
  function setBoard(win, opt) {
    curWin = win;
    const sz = size(win);
    $('n18s-fbw').innerHTML = B.html('n18s-neck', win, sz.w, sz.h, opt);
    neck().addEventListener('click', tap);
  }
  function setName(t) { $('n18s-name').textContent = t || ''; }
  function boardOn() { return fx([$('n18s-fb')], 'is-on', true); }
  function put(k, label, extra) { const p = sf(k), el = B.note(curWin, p[0], p[1], label, extra); neck().appendChild(el); return el; }
  function clearDots() { Array.prototype.forEach.call(neck().querySelectorAll('.fb-note'), function (el) { el.remove(); }); }
  function strFocus(ss, on) { ss.forEach(function (s) { const el = neck().querySelector('.fb-string[data-s="' + s + '"]'); if (el) el.classList.toggle('is-focus', on); }); }
  // 줄 음이름 — 개방현부터 오른쪽으로 하나씩(소리와 함께)
  function names(s, list) {
    const t0 = J.audioT0(), lead = J.leadMs();
    list.forEach(function (x, k) {
      J.note(OPEN_MIDI[s - 1] + x[0], t0 + k * 0.4, 0.4, 0.18);
      later(function () { put(s + '-' + x[0], x[1], 'n2-pop'); }, lead + k * 400);
    });
    return wait(lead + list.length * 400 + 600);
  }
  // 지판을 누르면 그 음
  function tap(e) {
    const p = B.pos(neck(), curWin, e);
    if (p) J.note(OPEN_MIDI[p[0] - 1] + p[1], J.audioT0(), 1.2, 0.5);
  }

  //  강의 최종 목적: 파워코드 = 1도 + 5도(+옥타브), 이름 X5, 근음 = 6·5번줄 음이름, # = 한 칸 오른쪽 — 퀴즈 ① 지판에 잡기 ② 이름 고르기
  const G5 = shape(6, 3, true), F5 = shape(6, 1, true), Fs5 = shape(6, 2, true);
  const ANY = [shape(6, 3), shape(5, 3), shape(4, 3)], ANY_NAME = ['G5', 'C5', 'F5'];   // 같은 모양을 6·5·4번줄 3프렛 근음으로(두 음형 — 0~8프렛 안)
  // 서로 다른 코드라 한 번에 하나만(사용자 지정 2026-11-24 — 겹쳐 두면 헷갈림): 앞 코드 점을 지우고 이름·점·소리
  // 자연음 → 반음 옆(#·b): 자연음 점 파랑 + 소리 → 한 프렛 옆에 새 점(이름, 파랑) + 소리
  function half(from, to, name) {
    setCls(Array.prototype.slice.call(neck().querySelectorAll('.fb-note.n15-root')), 'n15-root', false);   // 앞 예시 파랑은 걷음 — 지금 예시만 파랑
    const fd = neck().querySelector('.fb-note[data-k="' + from + '"]');
    if (fd) fd.classList.add('n15-root');
    J.note(midiK(from), J.audioT0(), 0.6, 0.18);
    later(function () { put(to, name, 'n15-root n2-pop'); J.note(midiK(to), J.audioT0(), 1.2, 0.5); }, J.leadMs() + 700);
    return wait(J.leadMs() + 1900);
  }
  // F5 → F#5 옮기기 — F5 자리에서 한 프렛 오른쪽으로 미끄러지는 점 + 뒤따르는 파란 잔상 2개, 2.6초마다 칸에 있는 동안 계속 반복(사용자 지정 2026-11-24).
  //  도착 자리엔 F#5 점이 그대로 있음. 반복은 J.later라 칸을 넘기면 엔진이 멈춤, 건너뛰는 중엔 돌리지 않음. 소리는 처음 한 번만
  function slideLoop() {
    if (J.skipping()) return;
    slideOnce();
    later(slideLoop, 2600);
  }
  function slideOnce() {
    F5.forEach(function (k) {
      const p = sf(k), to = B.note(curWin, p[0], p[1] + 1, '', '').style.left;
      [0, 1, 2].forEach(function (j) {
        const el = B.note(curWin, p[0], p[1], '', j ? 'n15-root' : '');   // 잔상 = 파랑(사용자 지정)
        el.style.zIndex = 2;
        neck().appendChild(el);
        const a = J.anim(el, [{ left: el.style.left, opacity: 1 - j * 0.3 }, { left: to, opacity: j ? 0 : 1 }], { duration: 700, delay: j * 90, easing: J.EASE_OUT, fill: 'both' });
        a.onfinish = a.oncancel = function () { el.remove(); };
      });
    });
  }
  function one(n) { clearDots(); setName(ANY_NAME[n]); ANY[n].forEach(function (k, i) { put(k, i ? '5' : '1', 'n2-pop'); }); chord(ANY[n]); return wait(J.leadMs() + 1300); }
  // 손가락 운지(사용자 지정 2026-11-24) — 점 안 = 손가락 번호(D1과 같은 1 검지·3 약지·4 소지). 두 음 = 검지·소지, 세 음 = 검지·약지·소지
  function fingers(ks, nums) { clearDots(); ks.forEach(function (k, i) { put(k, nums[i], 'n2-pop'); }); chord(ks); return wait(J.leadMs() + 1700); }
  // F5 → F#5 — 점을 그대로 한 프렛 오른쪽으로 옮김(잔상 slideOnce 한 번) → 도착 자리에 F#5 점
  function moveRight() {
    clearDots();
    if (J.skipping()) { Fs5.forEach(function (k, i) { put(k, i === 1 ? '5' : '1'); }); return Promise.resolve(); }
    slideOnce();
    later(function () { Fs5.forEach(function (k, i) { put(k, i === 1 ? '5' : '1'); }); }, 800);
    return wait(1300);
  }
  const steps = [
    // P1 파워코드
    // 0 핵심: 왜 배우나 — 솔로 과정에서도 반주가 필요. 문구만
    J.chainSteps([
      { text: '솔로연주를 하다 보면\n' + em('반주') + '를 해야 할 때도 꼭 생겨요', run: none },
      { text: '그중에서 가장 무난한 반주법인\n' + em('파워코드') + '를 배워볼게요!', run: none },
    ]),
    // 1 핵심(새 내용): 1도 + 5도 두 음 → 옥타브를 더한 세 음 → 이름 = 근음 + 5, 읽기 '파이브'. 끝 화면 = G5 세 음 + 큰 이름
    Object.assign(J.chainSteps([
      { text: '파워코드는 ' + em('1도') + '와 ' + em('5도') + ',\n두 음만 쓰는 코드예요', scene: 'n18s-fb', enter: function () { setBoard(SMALL); setName(''); }, run: function () {
        return boardOn().then(function () { put(G5[0], '1', 'n2-pop'); put(G5[1], '5', 'n2-pop'); chord(G5.slice(0, 2)); return wait(J.leadMs() + 1700); });
      } },
      { text: '여기에 1도를 ' + em('한 옥타브 위') + '로 더해서\n세 음으로 치기도 해요', run: function () { put(G5[2], '1', 'n2-pop'); chord(G5); return wait(J.leadMs() + 1700); } },
      { text: '표기법은 근음 뒤에 ' + em('5') + '를 붙여서\n' + em('G5') + '라고 쓰고 ' + em('G 파이브') + '코드라고 읽어요!', run: function () { setName('G5'); return wait(800); } },
    ]), { ms: 0 }),
    // P2 근음 자리·운지·음이름(사용자 지정 2026-11-24 문구 전면 수정)
    // 2 핵심(새 내용): 같은 모양을 6·5·4번줄 근음으로(두 음형) → 주로 6·5번줄(중저음) → 손가락 운지. 끝 화면 = G5 세 음 운지(1·3·4)
    Object.assign(J.chainSteps([
      { text: '파워코드는 ' + em('4~6번줄') + ' 근음이라면\n모두 같은 모양으로 잡을 수 있어요!', scene: 'n18s-fb:any', enter: function () { setBoard(SMALL); setName(''); }, run: function () {
        return boardOn().then(function () { return ANY.reduce(function (p, ks, n) { return p.then(function () { return one(n); }); }, Promise.resolve()); });
      } },
      { text: '주로 ' + em('6번줄') + '이나 ' + em('5번줄') + '을 근음으로\n파워코드를 사용하는 경우가 많아요', run: function () { clearDots(); setName(''); strFocus([6, 5], true); return wait(1200); } },
      { text: '파워코드는 ' + em('중저음') + '을\n두껍게 깔아주는 역할이기 때문이에요', run: function () { return one(0).then(function () { return one(1); }); } },
      { text: '손가락 운지는\n다음과 같이 잡아주세요', run: function () { strFocus([6, 5], false); setName('G5'); return fingers(G5.slice(0, 2), ['1', '4']); } },
      { text: '두 음일 땐 ' + em('검지') + '와 ' + em('소지') + '로\n세 음일 땐 ' + em('검지') + '와 ' + em('약지, 소지') + '로 잡아주세요', run: function () { return fingers(G5, ['1', '3', '4']); } },
    ]), { ms: 0 }),
    // 3 핵심(새 내용 — 이 노드에서 외울 것): 모양이 같으니 6·5번줄 음이름만 외우면 됨, 범위 0~8프렛. 끝 화면 = 0~8프렛 6·5번줄 음이름
    Object.assign(J.chainSteps([
      { text: '파워코드는 모양이 같기 때문에', scene: 'n18s-fb:names', enter: function () { setBoard(SMALL); setName(''); }, run: function () { return boardOn().then(function () { strFocus([6, 5], true); return wait(800); }); } },
      { text: em('6번줄') + '과 ' + em('5번줄') + ' 음이름만 외워도\n대부분의 코드를 연주할 수 있어요!', run: function () { return names(6, NAT6).then(function () { return names(5, NAT5); }); } },
      { text: '초반엔 ' + em('0~8프렛') + '까지의 음이름을\n외워두면 유용할 거예요!', run: none },
    ]), { ms: 0 }),
    // 4 핵심(새 내용): 자연음 먼저 → #·b은 자연음에서 찾기(# = 한 프렛 오른쪽, b = 한 프렛 왼쪽). 끝 화면 = 6번줄 자연음 + Ab
    Object.assign(J.chainSteps([
      { text: '우선 #이나 b이 없는\n' + em('자연음') + '을 먼저 외우고', scene: 'n18s-fb:s', enter: function () { setBoard(SMALL); setName(''); }, run: function () {
        return boardOn().then(function () { strFocus([6], true); NAT6.forEach(function (x) { put('6-' + x[0], x[1], 'n2-pop'); }); return wait(1200); });
      } },
      { text: em('#') + '이나 ' + em('b') + '을\n자연음에서 찾아보세요!', run: none },
      { text: em('#') + '이 붙으면 자연음에서 ' + em('반음 위') + ',\n' + em('한 프렛 오른쪽') + '이에요', run: function () { return half('6-1', '6-2', 'F#'); } },
      { text: em('b') + '이 붙으면 ' + em('반음 아래') + ',\n' + em('한 프렛 왼쪽') + '이에요', run: function () { return half('6-5', '6-4', 'Ab'); } },
    ]), { ms: 0 }),
    // 5 핵심(배운 것의 적용): F#5 잡기 — F 자리 → 바로 오른쪽 F# → F5 모양 → 그대로 한 칸 오른쪽 = F#5. 끝 화면 = F#5(옮기는 잔상 반복)
    Object.assign(J.chainSteps([
      { text: em('F#5') + ' 코드를 잡아볼까요?', scene: 'n18s-fb:fs', enter: function () { setBoard(SMALL); setName(''); }, run: function () {
        return boardOn().then(function () { setName('F#5'); strFocus([6], true); NAT6.forEach(function (x) { put('6-' + x[0], x[1], 'n2-pop'); }); return wait(1200); });
      } },
      { text: em('F') + '음을 먼저 외우셨다면\nF음의 바로 오른쪽이 ' + em('F#') + '이겠죠?', run: function () { return half('6-1', '6-2', 'F#'); } },
      { text: '그렇다면 F음을 ' + em('검지') + '로 누르고\n파워코드 모양을 잡은 다음', run: function () {
        clearDots(); strFocus([6], false); setName('F5'); F5.forEach(function (k, i) { put(k, i === 1 ? '5' : '1', 'n2-pop'); }); chord(F5); return wait(J.leadMs() + 1700);
      } },
      { text: '그대로 오른쪽으로\n모두 ' + em('1칸씩') + ' 옮기면!', run: moveRight },
      { text: em('F#5') + ' 코드를 잡았어요!', run: function () { setName('F#5'); chord(Fs5); slideLoop(); return wait(J.leadMs() + 1700); } },
    ]), { ms: 0 }),
    // P3 마무리
    // 6 마무리(사용자 지정 2026-11-24): 쉬운 모양·자주 씀 → 6·5번줄 음이름 → 퀴즈 = 음이름을 자연스럽게 외우게. 끝 화면 = 0~8프렛 6·5번줄 음이름
    Object.assign(J.chainSteps([
      { text: '파워코드는 모양이 쉬운데도 불구하고\n반주에서 ' + em('아주 자주') + ' 쓰여요', scene: 'n18s-fb:end', enter: function () { setBoard(SMALL); setName(''); NAT6.forEach(function (x) { put('6-' + x[0], x[1]); }); NAT5.forEach(function (x) { put('5-' + x[0], x[1]); }); strFocus([6, 5], true); }, run: boardOn },
      { text: '그래서 ' + em('5, 6번줄 음이름') + '만 잘 외워놓는다면\n훨씬 기타가 재밌을 거예요!', run: none },
      { text: '이번 퀴즈는 이 음이름을\n' + em('자연스럽게') + ' 외울 수 있도록 준비했어요', run: none },
      { text: '파워코드를 마스터해서\n재밌는 연주를 즐겨봐요!', run: none },
    ]), { ms: 0 }),
  ];
  const groups = [[0, 1], [2, 3, 4, 5], [6]];
  const MS = { 1: 10920, 2: 21680, 3: 13160, 4: 11960, 5: 15840 };   // 칸 길이(ms) = 측정값(scripts/journey-lesson-timing.js)
  Object.keys(MS).forEach(function (k) { steps[k].ms = MS[k]; });

  // ═══════════════════════════ 퀴즈 ═══════════════════════════
  //  ① place 이름 + 근음 줄 + 음 수 → 지판에 찍고 제출 ② name 지판의 파워코드 → 이름 4지선다. 창 = 정답이 다 보이는 4칸 중 무작위(문제를 만들 때 확정)
  const NODE_ID = 'power-chords';
  function startQuiz() {
    K.start({ nodeId: NODE_ID, clearName: '파워코드', make: PW.make, render: PW.render, title: function (it) { return it.type === 'place' ? '알맞은 자리를 모두 짚어주세요' : '알맞은 답을 고르세요'; } });
  }

  J.register(NODE_ID, { layers: ['n18s-fb'], steps: steps, groups: groups, build: build, doneLabel: '퀴즈 시작!', replayCut: steps.length - 1, quiz: startQuiz, canResume: function () { return K.canResume(NODE_ID); } });
})();
