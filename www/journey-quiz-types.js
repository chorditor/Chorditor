// ───────────────────────────────────────────────────────────
// journey-quiz-types.js — 여정 퀴즈의 문제 유형(여러 노드가 같이 쓰는 것). 진행(피크·저장·오답풀이)은 journey-quiz-kit.js
//   코드 표 JQuizTypes.chords() · 코드 그리기 JQuizTypes.paint(cv, chord, placed, …) — 노드 강의·퀴즈가 같이 씀
//   점 찍기(fill): JQuizTypes.fill({ chords, paint, nums }) → 문제 만들기(mkFill·pickFill·fillMiss)와 문제 화면(render)·채점(fillTap·fillJudge) 등
//     chords() = 노드의 코드 표, paint = 노드의 코드 그리기, nums = 다이어그램에 손가락 번호를 보일지
//   코드 소리(sound): JQuizTypes.sound({ chords, midis, playQ }) → playChord·autoPlay·stop(하드컷)·gen. playQ를 안 주면 코드 소리
//   코드 맞추기(pick): JQuizTypes.pick({ chords, paint, paintQ, autoPlay, plain }) → mk(정답 코드들, 보기 풀 또는 함수)·render(it, box). plain = 스피커 없는 앞 노드 모양
//   코드진행(prog): JQuizTypes.prog({ chords, paint, playChord, fourBars }) → render(it, box). it.seq = 누를 순서, it.choices = 보기 코드. fourBars = 마디 4개·보기 4개 모양
//   다이어토닉 짝짓기·빈칸: JQuizTypes.diatonic({ keys: 'triad'|'seventh', blankType }) → mkPair·mkBlank·render·submit·retry·stop·owns. 표는 JQuizTypes.keys
//   주법 듣기(ear): JQuizTypes.ear({ pats, card, paint, chord }) → play(it)·render(it, box). it.pat = 들려줄 주법, it.choices = 보기 주법. 칸 그리기는 노드 강의의 것을 넘김
//   주법 칸(strum): JQuizTypes.strum.html(id, cls)·set(칸, 주법, 강세)·accMarks·place·ACC
//   블럭 지판 문제(blocks): JQuizTypes.blocks({ table, label }) → mkFill(폼, 빈칸 수)·mkRoot·mkDeg(폼, 도수)·render(it, ui)
//   음 찾을 줄 JQuizTypes.toneStr(코드, 반음들) · 트라이어드 도수 JQuizTypes.triadDeg·formula(종류) · 파워코드 문제 하나 = power().one('place'|'name', pool 항목)
//   음 찾기(tone): JQuizTypes.tone({ chords, strOf, what }) → render(it, box). 3음·b7음
//   코드 종류↔도수(kind): JQuizTypes.kind({ formula }) → render(it, box)
//   음이름(notes): JQuizTypes.notes({ id }) → mkName(pc)·mkFind(pc)·render(it, box)·submit(it)
//   지판 고르기(board): JQuizTypes.board() → attach(view)·submit(it). 문제 = JQuizTypes.blanks(블럭, 수)·degrees(블럭, 도수). 스케일 표 = JQuizTypes.scales
//   파워코드(power): JQuizTypes.power() → make(별)·render(it, ui)·shape·sf·midiK·chord
//   고친 뒤에는 node scripts/journey-quiz-diff.js 로 전후를 비교
// ───────────────────────────────────────────────────────────
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ── 코드 소리 — 코드 맞추기(chord-name-quiz.js)와 같은 방식: 문제가 나오면 0.18초 뒤 1회 자동 재생(그 사이 답했거나 넘어갔으면 안 냄), 문제 카드를 누르면 다시 ──
  function sound(env) {
    const K = window.JQuizKit;
    let autoTimer = null, chordGen = 0;   // chordGen: 하드컷 뒤 늦게 도착하는 코드 소리 막기
    async function playChord(name) {
      if (typeof GuitarAudio === 'undefined') return;
      const midis = env.midis(env.chords()[name]);
      if (!midis.length) return;
      const gen = chordGen;
      if (GuitarAudio.resume) { try { await GuitarAudio.resume(); } catch (e) {} }
      if (gen !== chordGen) return;   // 기다리는 사이 하드컷됨(문제 전환·이탈) → 이 소리는 이전 맥락 소리라 내지 않음(CLAUDE.md 0-7)
      GuitarAudio.strumNotes(midis, 0.008);
    }
    function playQ(it) { if (env.playQ) env.playQ(it); else playChord(it.chord); }
    function autoPlay(it) {
      const qz = K.api.state, cur = K.api.cur;
      clearTimeout(autoTimer);
      autoTimer = setTimeout(function () {
        autoTimer = null;
        if (!qz() || qz().judged || qz().quit || qz().over || cur() !== it) return;
        playQ(it);
      }, 180);
      const card = $('jq-content').querySelector('.ms-quiz-question-card');
      if (card) card.addEventListener('pointerup', function () { if (qz() && !qz().over && cur() === it) playQ(it); });
    }
    function stop() {
      clearTimeout(autoTimer);
      autoTimer = null;
      chordGen++;
      if (typeof GuitarAudio !== 'undefined' && GuitarAudio.panic) GuitarAudio.panic();   // 하드컷 — 앞 소리·꼬리·예약을 즉시 끊음
    }
    return { playChord: playChord, autoPlay: autoPlay, stop: stop, gen: function () { return chordGen; } };
  }

  // ── 코드 맞추기 — 다이어그램 → 이름(d2n) / 이름 → 다이어그램(n2d), 누르는 즉시 채점 ──
  const ICON_SOUND = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>';
  const SPEAKER = '<button type="button" class="combo-v2-speaker" aria-label="지금 코드 듣기">' + ICON_SOUND + '</button>';
  const TOUCH_HINT = '터치해서 소리도 들어보세요!';
  function diagCanvas(chord) { return '<canvas class="n3q-cv" data-chord="' + chord + '"></canvas>'; }

  function pick(env) {
    const plain = !!env.plain;
    // 문제 — 본 순서: 문제 형태 섞기 → 문제마다 (오답 뽑기) → 보기 섞기
    function mk(answers, choices) {
      const pv = shuffle(Array.from({ length: answers.length }, function (_, k) { return k % 2 ? 'd2n' : 'n2d'; }));
      return answers.map(function (c, k) {
        const list = typeof choices === 'function' ? choices(c) : [c].concat(shuffle(choices.filter(function (x) { return x !== c; })).slice(0, 3));
        return { type: 'pick', variant: pv[k], chord: c, choices: shuffle(list), answer: c };
      });
    }
    function render(it, box) {
      const chords = env.chords;
      if (it.variant === 'd2n') {
        box.innerHTML = '<div class="ms-quiz-question-card jq-qcard jq-qcard--diag' + (plain ? '' : ' n5q-card') + '">' + (plain ? '' : SPEAKER) + diagCanvas(it.chord) + '<span class="jq-qask">' + TOUCH_HINT + '</span></div>' +
          '<div class="jq-cq-answer"><div class="jq-bubble">알맞은 코드 이름을 고르세요</div><div class="ms-quiz-choices jq-cq-choices">' +
          it.choices.map(function (c) { return '<button type="button" class="ms-quiz-choice-card ms-quiz-choice-card--text" data-v="' + c + '">' + c + '</button>'; }).join('') + '</div></div>';
        env.paintQ(box.querySelector('.n3q-cv'), chords()[it.chord], chords()[it.chord].order, Math.min(box.clientWidth - 64, 240));
      } else {
        const head = plain
          ? '<div class="ms-quiz-question-card jq-qcard"><span class="jq-qsub">코드 이름</span>'
          : '<div class="ms-quiz-question-card jq-qcard n5q-card">' + SPEAKER;
        box.innerHTML = head + '<span class="ms-quiz-question-name">' + it.chord + '</span><span class="jq-qask">' + TOUCH_HINT + '</span></div>' +
          '<div class="jq-cq-answer"><div class="jq-bubble">알맞은 코드 다이어그램을 고르세요</div><div class="ms-quiz-choices jq-cq-choices jq-cq-choices--diag' + (plain ? '' : ' jq-cq-choices--diag4') + '">' +   // 4지선다 — 카드 크기는 이름 보기 카드와 같게
          it.choices.map(function (c) { return '<div class="ms-quiz-choice-card" data-v="' + c + '"><div class="ms-quiz-choice-canvas-slot">' + diagCanvas(c) + '</div></div>'; }).join('') + '</div></div>';
        box.querySelectorAll('.n3q-cv').forEach(function (cv) {
          const c = chords()[cv.dataset.chord], w = Math.max(60, Math.floor(cv.parentNode.clientWidth));
          if (plain) env.paintQ(cv, c, c.order, w);
          else env.paint(cv, c, c.order.length, false, false, w, null, 40);   // 점·O·X만 / 프렛 번호는 기본(28)보다 크게 40(작은 4지선다 보기)
        });
      }
      window.JQuizKit.api.bindChoices(it.answer);
      env.autoPlay(it);
    }
    return { mk: mk, render: render };
  }

  // ── 코드진행 — 위 = 악보(코드 이름만, 지금 누를 칸 파랑), 아래 = 보기 다이어그램(이름·손가락 번호 없음) ──
  //  누를 때마다 지금 칸에 바로 정오(초록·빨강), 다음 칸으로(틀려도 되돌리기 없음 — 사용자 지정). 다 누르면 채점(전부 맞아야 정답). 채점 뒤 '다음'은 직접 누름
  //  오답풀이(CLAUDE.md 0-8): 틀린 칸에서 멈춤 — 빨강 뒤 그 칸에 화살표가 그대로 남고, 맞는 코드를 누를 때까지 그 칸을 반복
  const PROG_FRET_PX = 10;   // 보기 다이어그램의 프렛 번호 글자 크기(실제 화면 px, 사용자 지정 2026-11-15 — 다이어그램 폭과 상관없이 같은 크기)
  function shake(el) { el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); }   // 다시 틀려도 처음부터 다시 떨림
  function prog(env) {
    const K = window.JQuizKit, fourBars = !!env.fourBars;
    let picked = [], ngTimer = null;
    function tap(b) {
      const qz = K.api.state();
      if (!qz || qz.judged) return;
      const it = K.api.cur(), k = picked.length;
      if (k >= it.seq.length) return;
      env.playChord(b.dataset.v);   // 누른 코드 소리 — 틀려도 누른 그대로(사용자 지정)
      const slots = $('jq-content').querySelectorAll('.n5q-ch');
      const hitOk = b.dataset.v === it.seq[k];
      clearTimeout(ngTimer);
      if (!hitOk && qz.phase === 'review') {   // 오답풀이 — 칸은 그대로, 잠깐 빨강 후 다시 지금 칸(파랑 + 화살표)
        const el = slots[k];
        el.classList.add('is-ng');
        shake(el);
        ngTimer = setTimeout(function () { if (el.isConnected && picked.length === k) el.classList.remove('is-ng'); }, 500);
        return;
      }
      picked.push(b.dataset.v);
      slots[k].classList.remove('is-cur', 'is-ng');
      slots[k].classList.add(hitOk ? 'is-ok' : 'is-ng');
      if (!hitOk) shake(slots[k]);   // 칸마다 정답·오답음은 내지 않음(사용자 지정 2026-11-15 — 취소). 정답·오답음은 다 누른 뒤 채점 때 한 번
      if (k + 1 < it.seq.length) { slots[k + 1].classList.add('is-cur'); return; }
      $('jq-content').querySelector('.jq-cq-choices').classList.add('is-locked');
      K.api.verdict(picked.every(function (v, i) { return v === it.seq[i]; }));
    }
    function render(it, box) {
      picked = [];
      let sc = '<div class="lec6-row n5q-row"><i class="lec6-ln"></i><i class="lec6-bar is-end is-l"></i><i class="lec6-bar is-end is-r"></i>';
      (fourBars ? [1, 2, 3] : [2]).forEach(function (k) { sc += '<i class="lec6-bar n5-mb" style="--k:' + k + '"></i>'; });
      it.seq.forEach(function (c, k) { sc += '<span class="n5q-ch' + (k === 0 ? ' is-cur' : '') + '" style="--k:' + k + '">' + c + '</span>'; });
      // 문제 카드 — 좌상단 스피커. 카드 아무 곳이나 누르면 지금 맞춰야 할 코드 소리(힌트 — 사용자 지정). 위 = 문제 안내, 아래 = 힌트 소리 안내
      box.innerHTML = '<div class="ms-quiz-question-card jq-qcard n5q-card n5q-pcard">' + SPEAKER +
        '<span class="jq-qsub">주어진 코드진행 순서대로 클릭하세요!</span><div class="n5q-sc">' + sc + '</div></div><span class="jq-qask n5q-hint">터치하면 현재 코드를 들을 수 있어요!</span></div>' +
        '<div class="jq-cq-answer"><div class="jq-bubble">알맞은 코드 다이어그램을 고르세요</div><div class="ms-quiz-choices jq-cq-choices jq-cq-choices--diag ' + (fourBars ? 'jq-cq-choices--diag4' : 'n5q-choices n5q-pchoices') + '">' +
        it.choices.map(function (c) { return '<div class="ms-quiz-choice-card" data-v="' + c + '"><div class="ms-quiz-choice-canvas-slot">' + diagCanvas(c) + '</div></div>'; }).join('') + '</div></div>';
      box.querySelectorAll('.n3q-cv').forEach(function (cv) {
        const c = env.chords()[cv.dataset.chord];
        const w = Math.floor(cv.parentNode.clientWidth);
        env.paint(cv, c, c.order.length, false, false, w, null, PROG_FRET_PX * VoicingCanvas.BASE_W / w);   // 점·O·X만. 폭 = 보기 칸 폭, 프렛 번호만 화면 크기 10px 고정
      });
      box.querySelector('.jq-cq-choices').addEventListener('click', function (e) { const b = e.target.closest('.ms-quiz-choice-card'); if (b) tap(b); });
      box.querySelector('.n5q-card').addEventListener('pointerup', function () {
        const qz = K.api.state();
        if (qz && !qz.over && K.api.cur() === it && picked.length < it.seq.length) env.playChord(it.seq[picked.length]);
      });
    }
    return { render: render };
  }

  // ── 다이어토닉 표 — 강의와 퀴즈가 같이 씀. triad = 3화음, seventh = 5도만 7화음(G7). 소리 = 줄 6→1, -1 = 안 침. 문제 데이터는 C key 이름, 화면·소리만 그 문제의 key로 ──
  const KEYS = {
    triad: {
      DIA: [
    { deg: 'I', chord: 'C', w: 5 }, { deg: 'IIm', chord: 'Dm', w: 4 }, { deg: 'IIIm', chord: 'Em', w: 3 }, { deg: 'IV', chord: 'F', w: 5 },
    { deg: 'V', chord: 'G', w: 5 }, { deg: 'VIm', chord: 'Am', w: 4 }, { deg: 'VIIdim', chord: 'Bdim', w: 1, only3: true },
  ],
      VOICINGS: {   // 오픈 보이싱(줄 6→1, -1 = 안 침) — 퀴즈 빈칸형 진행 소리도 이것으로
    C: [-1, 3, 2, 0, 1, 0], Dm: [-1, -1, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0], F: [1, 3, 3, 2, 1, 1],
    G: [3, 2, 0, 0, 0, 3], Am: [-1, 0, 2, 2, 1, 0], Bdim: [-1, 2, 3, 4, 3, -1],
  },
      VOICINGS_D: {   // D key 다이어토닉 소리(줄 6→1, -1 = 안 침) — 열쇠는 같은 도수의 C key 이름(D·Em·F#m·G·A·Bm·C#dim)
    C: [-1, -1, 0, 2, 3, 2], Dm: [0, 2, 2, 0, 0, 0], Em: [2, 4, 4, 2, 2, 2], F: [3, 2, 0, 0, 0, 3],
    G: [-1, 0, 2, 2, 2, 0], Am: [-1, 2, 4, 4, 3, 2], Bdim: [-1, 4, 5, 6, 5, -1],
  },
      NAMES_C: ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'], NAMES_D: ['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#dim'],
    },
    seventh: {
      DIA: [
    { deg: 'I', chord: 'C', w: 5 }, { deg: 'IIm', chord: 'Dm', w: 4 }, { deg: 'IIIm', chord: 'Em', w: 3 }, { deg: 'IV', chord: 'F', w: 5 },
    { deg: 'V7', chord: 'G7', w: 5 }, { deg: 'VIm', chord: 'Am', w: 4 }, { deg: 'VIIdim', chord: 'Bdim', w: 1, only3: true },
  ],
      VOICINGS: {
    C: [-1, 3, 2, 0, 1, 0], Dm: [-1, -1, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0], F: [1, 3, 3, 2, 1, 1],
    G: [3, 2, 0, 0, 0, 3], G7: [3, 2, 0, 0, 0, 1], Am: [-1, 0, 2, 2, 1, 0], Bdim: [-1, 2, 3, 4, 3, -1],
  },
      VOICINGS_D: {
    C: [-1, -1, 0, 2, 3, 2], Dm: [0, 2, 2, 0, 0, 0], Em: [2, 4, 4, 2, 2, 2], F: [3, 2, 0, 0, 0, 3],
    G7: [-1, 0, 2, 0, 2, 0], Am: [-1, 2, 4, 4, 3, 2], Bdim: [-1, 4, 5, 6, 5, -1],
  },
      NAMES_C: ['C', 'Dm', 'Em', 'F', 'G7', 'Am', 'Bdim'], NAMES_D: ['D', 'Em', 'F#m', 'G', 'A7', 'Bm', 'C#dim'],
    },
  };

  // ── 다이어토닉 짝짓기(pair)·빈칸(blank) — 리하모니 화성학과 같은 조작: 고른 뒤 제출. 오답풀이(CLAUDE.md 0-8)는 같은 화면에서 맞힐 때까지 ──
  const PAIR3_RATE = 0.7, REVERSE_RATE = 0.2;   // 짝 3개 문제 비율(나머지 4개) / 빈칸형을 반대(도수)로 — chord-combo.js와 같음
  const PAIR_COLORS = ['var(--icon-blue)', 'var(--icon-purple)', 'var(--icon-yellow)', 'var(--icon-pink)'];
  const PLAY_STEP_SEC = 60 / 120 * 2, AUTOPLAY_MS = 250;   // 120 BPM, 코드당 2박 / 문제 진입 후 자동 1회
  const PROGS = [['F', 'G', 'C', 'C'], ['Dm', 'G', 'C', 'C'], ['F', 'G', 'Am', 'Am'], ['C', 'F', 'G', 'C'], ['C', 'G', 'Am', 'F'], ['C', 'Am', 'F', 'G'], ['C', 'Am', 'Dm', 'G'],
    ['F', 'G', 'C', 'Am'], ['F', 'G', 'Am', 'C'], ['F', 'G', 'Em', 'Am'], ['F', 'C', 'Am', 'G'], ['Am', 'C', 'F', 'G'], ['Am', 'C', 'Dm', 'G'], ['Am', 'G', 'F', 'G'],
    ['Am', 'Em', 'F', 'G'], ['Am', 'F', 'C', 'G'], ['Dm', 'G', 'C', 'Am'], ['Dm', 'G', 'Am', 'C'], ['Dm', 'G', 'Em', 'Am'], ['Em', 'Am', 'F', 'G'], ['Em', 'Am', 'Dm', 'G']];   // 코드반주 기초·C key·다이어토닉 3화음 진행
  function weightedPick(items, n) {   // 가중치 비례 비복원 추출(chord-combo.js _comboV2WeightedPick)
    const pool = items.slice(), out = [];
    while (out.length < n && pool.length) {
      let r = Math.random() * pool.reduce(function (a, x) { return a + x.w; }, 0), i = 0;
      while (i < pool.length - 1 && r >= pool[i].w) { r -= pool[i].w; i++; }
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }
  // 도수 표기 — 로마숫자 크게 + 퀄리티(m·dim·7) 작게(CSS .rm .rn .rq 공용)
  function roman(deg) { const m = /^([IV]+)(.*)$/.exec(deg); return '<span class="rm"><span class="rn">' + m[1] + '</span>' + (m[2] ? '<span class="rq">' + m[2] + '</span>' : '') + '</span>'; }

  // env = { keys: 'triad' | 'seventh', blankType: 저장되는 빈칸 문제의 유형 이름 }
  function diatonic(env) {
    const K = window.JQuizKit, T = KEYS[env.keys], blankType = env.blankType, DIA = T.DIA;
    const OPEN = K.board.OPEN_MIDI.slice().reverse();   // 6→1번줄
    const qz = K.api.state, cur = K.api.cur, qBtn = K.api.qBtn, verdict = K.api.verdict;
    // 진행 표는 3화음 기준 — 7화음 세트는 5도만 G7로
    const progs = env.keys === 'seventh' ? PROGS.map(function (p) { return p.map(function (c) { return c === 'G' ? 'G7' : c; }); }) : PROGS;
    let pairSel = null, pairs = [], sel = null;
    const play = { gen: 0, on: false, timer: null, auto: null };

    function diaByChord(c) { return DIA.filter(function (x) { return x.chord === c; })[0]; }
    function degOfChord(c) { return diaByChord(c).deg; }
    function nm(c, key) { return key === 'D' ? T.NAMES_D[T.NAMES_C.indexOf(c)] : c; }   // key가 없는 예전 저장분은 C
    function fmt(v, reverse, key) { return reverse ? roman(v) : nm(v, key); }
    function midis(frets) { const out = []; frets.forEach(function (f, i) { if (f >= 0) out.push(OPEN[i] + f); }); return out; }

    // ── 문제 ──
    function mkPair(used) {   // used = 이 판에서 이미 낸 조합
      let pick, key, guard = 0;
      do {
        pick = weightedPick(DIA, Math.random() < PAIR3_RATE ? 3 : 4);
        if (pick.length > 3 && pick.some(function (x) { return x.only3; })) {   // 4개짜리에 VIIdim이 뽑히면 나머지 중 하나를 빼서 3개로
          const rest = pick.filter(function (x) { return !x.only3; });
          pick.splice(pick.indexOf(rest[rnd(rest.length)]), 1);
        }
        key = pick.map(function (x) { return x.deg; }).sort().join();
      } while (used.indexOf(key) >= 0 && ++guard < 50);
      used.push(key);
      return { type: 'pair', left: shuffle(pick.map(function (x) { return x.deg; })), right: shuffle(pick.map(function (x) { return x.deg; })) };
    }
    function mkBlank(prev) {   // prev = { p: 직전 진행 } — 같은 진행 연속 방지
      const cands = progs.filter(function (p) { return p !== prev.p; });
      const prog = cands[rnd(cands.length)];
      prev.p = prog;
      const distinct = prog.filter(function (c, i) { return prog.indexOf(c) === i; }).map(diaByChord);
      const ans = weightedPick(distinct, 1)[0];
      const spots = [];
      prog.forEach(function (c, i) { if (c === ans.chord) spots.push(i); });
      const reverse = Math.random() < REVERSE_RATE;
      const val = function (x) { return reverse ? x.deg : x.chord; };
      const wrong = shuffle(DIA.filter(function (x) { return x !== ans; })).slice(0, 2).map(val);
      return { type: blankType, prog: prog.slice(), target: spots[rnd(spots.length)], reverse: reverse, answer: val(ans), choices: shuffle(wrong.concat([val(ans)])) };
    }

    // ── 빈칸형 정답 진행 소리 — 하드컷(CLAUDE.md 0-7)은 노드 stopSound가 stop()을 부름. 예약은 세대 번호로 무시 ──
    function stop() {
      play.gen++;
      clearTimeout(play.timer); clearTimeout(play.auto);
      play.timer = play.auto = null; play.on = false;
      document.querySelectorAll('#jq-content .combo-v2-speaker.is-playing').forEach(function (el) { el.classList.remove('is-playing'); });
    }
    function playProg() {
      if (play.on) { K.api.stopSound(); return; }   // 스피커를 다시 누르면 멈춤
      const it = cur(), S = window.JnyStrum;
      if (!qz() || it.type !== blankType || typeof GuitarAudio === 'undefined') return;
      const names = it.prog.map(function (c, i) { return i === it.target && !it.reverse ? it.answer : c; });   // 반대 문제는 칸이 코드 이름 그대로
      const gen = ++play.gen;
      Promise.resolve().then(function () { return GuitarAudio.resume && GuitarAudio.resume(); }).then(function () { return GuitarAudio.ready && GuitarAudio.ready(); }).catch(function () {}).then(function () {
        if (gen !== play.gen || !qz() || qz().quit || qz().over || cur() !== it) return;   // 기다리는 사이 정리·이탈·문제 전환
        const t0 = Tone.now() + 0.08, V = it.key === 'D' ? T.VOICINGS_D : T.VOICINGS;
        S.sequence(names.map(function (c, i) { return { m: midis(V[c]), at: i * PLAY_STEP_SEC, dur: PLAY_STEP_SEC * 0.92, rel: 0.35 }; }), t0, S.quizOut);
        play.on = true;
        const btn = $('jq-content').querySelector('.combo-v2-speaker');
        if (btn) btn.classList.add('is-playing');
        play.timer = setTimeout(function () { play.on = false; play.timer = null; if (btn) btn.classList.remove('is-playing'); }, names.length * PLAY_STEP_SEC * 1000 + 400);   // 정상 종료 → 상태만 되돌림
      });
    }

    // ── 화면 ──
    function card(head, tail, speaker) {
      return '<div class="combo-v2-info-card cd-card">' + (speaker ? '<button type="button" class="combo-v2-speaker" aria-label="코드 진행 듣기">' + ICON_SOUND + '</button>' : '') +
        '<p class="combo-v2-info-text"><span>' + head.replace(/^(\S+ key)/, '<strong>$1</strong>') + '</span><span>' + tail + '</span></p></div>';
    }
    function render(it, box) {
      pairSel = null; pairs = []; sel = null;
      if (it.type === 'pair') {
        const col = function (side) {
          return '<div class="combo-v2-pair-col" data-side="' + side + '">' + it[side].map(function (d) {
            return '<button type="button" class="combo-v2-pair-card cd-card" data-pair="' + d + '">' + (side === 'left' ? nm(DIA.filter(function (x) { return x.deg === d; })[0].chord, it.key) : roman(d)) + '</button>';
          }).join('') + '</div>';
        };
        box.innerHTML = card((it.key || 'C') + ' key 다이어토닉 코드를', '짝지어 주세요') + '<div class="combo-v2-pairs jq-pairs">' + col('left') + col('right') + '</div>';
        box.querySelector('.jq-pairs').addEventListener('click', function (e) { const c = e.target.closest('.combo-v2-pair-card'); if (c && !c.classList.contains('is-ok')) pairTap(c); });   // 오답풀이 재도전 중 맞힌 짝은 그대로
        return;
      }
      // 보통: 칸에 코드 이름 / 아래 도수 힌트. 반대: 칸에 도수 / 아래 코드 이름 힌트
      const blanks = it.prog.map(function (c, i) {
        const t = i === it.target, deg = degOfChord(c);
        return '<div class="combo-v2-blank ' + (t ? 'is-target' : 'is-fixed') + '"><div class="combo-v2-blank-slot">' + (t ? '' : '<span class="combo-v2-fixed-text">' + (it.reverse ? roman(deg) : nm(c, it.key)) + '</span>') + '</div>' +
          '<div class="combo-v2-blank-deg' + (it.reverse ? ' is-chord' : '') + '">' + (it.reverse ? nm(c, it.key) : roman(deg)) + '</div></div>';
      }).join('');
      box.innerHTML = card((it.key || 'C') + ' key 다이어토닉 코드에서', it.reverse ? '빈칸에 알맞은 도수를 채워주세요' : '빈칸에 알맞은 코드를 채워주세요', true) +
        '<div class="combo-v2-blanks-wrap"><div class="combo-v2-blanks" id="jq-blanks">' + blanks + '</div></div>' +
        '<div class="combo-v2-choices" id="jq-choices">' + it.choices.map(function (v) { return '<button type="button" class="combo-v2-chip combo-v2-chip--choice cd-card" data-v="' + v + '">' + fmt(v, it.reverse, it.key) + '</button>'; }).join('') + '</div>';
      box.querySelector('.combo-v2-speaker').addEventListener('click', playProg);
      $('jq-choices').addEventListener('click', function (e) { const b = e.target.closest('.combo-v2-chip--choice'); if (b) choose(b); });
      play.auto = setTimeout(function () { play.auto = null; if (qz() && !qz().judged && cur() === it) playProg(); }, AUTOPLAY_MS);
    }

    // ── 짝 맞추기: 카드 탭 → 반대편 카드 탭 = 짝, 짝인 카드를 다시 탭하면 풀림. 다 짝지으면 제출 ──
    function pairTap(card) {
      if (qz().judged) return;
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
    // ── 빈칸: 보기를 탭하면 빈칸에 칩(다른 보기 = 선택 변경), 제출하기로 채점 ──
    function target(popped) {
      const it = cur(), slot = $('jq-blanks').querySelector('.is-target .combo-v2-blank-slot');
      slot.innerHTML = sel == null ? '' : '<div class="combo-v2-chip cd-card' + (popped ? ' combo-block--pop' : '') + '">' + fmt(sel, it.reverse, it.key) + '</div>';
    }
    function choose(b) {
      if (qz().judged || b.classList.contains('is-miss') || b.dataset.v === sel) return;   // 오답풀이에서 이미 틀린 보기는 다시 못 고름
      if (typeof _playConfirmSfx === 'function') _playConfirmSfx();
      sel = b.dataset.v;
      $('jq-choices').querySelectorAll('.combo-v2-chip--choice').forEach(function (c) { c.classList.toggle('is-sel', c === b); });
      target(true);
      qBtn('제출하기', true);
    }
    function blankJudge() {
      const it = cur(), ok = sel === it.answer;
      const chip = $('jq-blanks').querySelector('.is-target .combo-v2-chip');
      if (chip) chip.classList.add(ok ? 'is-ok' : 'is-ng');
      const deg = $('jq-blanks').querySelector('.is-target .combo-v2-blank-deg');   // 채점 후 정답 도수를 칩 색과 같은 색으로(반대 문제는 코드 이름 힌트 색만)
      if (deg) { if (!it.reverse) deg.innerHTML = roman(degOfChord(it.answer)); deg.classList.add(ok ? 'is-ok' : 'is-ng'); }
      $('jq-choices').classList.add('is-locked');
      verdict(ok);
    }

    function owns(it) { return it.type === 'pair' || it.type === blankType; }
    // 제출하기 — 문제 소리를 끊고 채점
    function submit(it) {
      if (it.type === 'pair') { K.api.stopSound(); pairJudge(); }
      else if (it.type === blankType && sel != null) { K.api.stopSound(); blankJudge(); }
    }
    // 오답풀이 재도전 — 연결형은 맞힌 짝을 남기고 틀린 짝만 풀림, 빈칸형은 틀린 보기를 연한 오답색으로 막고 빈칸을 비움
    function retry() {
      K.api.stopSound();
      const it = cur();
      if (!$('jq-content').querySelector(it.type === 'pair' ? '.jq-pairs' : '#jq-blanks')) { K.api.render(); return; }   // 이어 풀기로 막 들어옴(화면이 없음)
      qz().judged = false;
      qz().canRetry = false;
      if (it.type === 'pair') {
        pairs = pairs.filter(function (p) {
          if (p.a.dataset.pair === p.b.dataset.pair) return true;
          [p.a, p.b].forEach(function (c) { c.classList.remove('is-ng'); c.style.removeProperty('--pair-c'); });
          return false;
        });
        $('jq-content').querySelector('.jq-pairs').classList.remove('is-locked');
      } else {
        $('jq-choices').querySelectorAll('.combo-v2-chip--choice').forEach(function (b) { if (b.dataset.v === sel) { b.classList.remove('is-sel'); b.classList.add('is-miss'); } });
        sel = null;
        $('jq-choices').classList.remove('is-locked');
        const deg = $('jq-blanks').querySelector('.is-target .combo-v2-blank-deg');   // 채점 때 채운 정답 도수를 원래 힌트로
        if (deg) { deg.classList.remove('is-ok', 'is-ng'); if (!it.reverse) deg.innerHTML = roman(degOfChord(it.prog[it.target])); }
        target(false);
      }
      qBtn('제출하기', false);
    }
    return { mkPair: mkPair, mkBlank: mkBlank, render: render, submit: submit, retry: retry, stop: stop, owns: owns };
  }

  // ── 머니코드 진행 — 강의·퀴즈·챌린지가 같이 씀. 퀴즈 보기 = 그 키의 1·4·5·6도, 순서 고정(사용자 지정) ──
  const MONEY = {
    progs: {
      c1: ['C', 'G', 'Am', 'F'], c2: ['C', 'Am', 'F', 'G'], c3: ['F', 'G', 'Am', 'C'],
      g1: ['G', 'D', 'Em', 'C'], g2: ['G', 'Em', 'C', 'D'], g3: ['C', 'D', 'Em', 'G'],
    },
    choices: { c: ['C', 'F', 'G', 'Am'], g: ['G', 'C', 'D', 'Em'] },
  };

  // ── 주법 듣기 — 소리를 듣고 주법 고르기: 문제 카드(스피커 아이콘) + 보기 2개(주법 칸, 한 줄에 하나). 문제가 나오면 1회 자동 재생, 카드를 누르면 다시 ──
  const EAR_HINT = '터치해서 다시 들어보세요!';
  const EAR_BARS = 2;   // 주법 소리 = 두 마디
  const EAR_Q44 = 60000 / 90, EAR_Q34 = 60000 / 100;   // 퀴즈 빠르기: 4/4 90bpm · 3/4 100bpm(사용자 지정 2026-11-16) · 6/8은 주법 표 그대로(50bpm)
  function earPat(p) {
    if (p.s.length === 8) return Object.assign({}, p, { cell: EAR_Q44 / 2 });   // 4/4 — 한 칸 = 반 박
    if (p.s.length === 3 || (p.s.length === 6 && p.g === 2)) return Object.assign({}, p, { cell: EAR_Q34 * 3 / p.s.length });   // 3/4 — DDD 한 칸 = 한 박 / D-DUDU 한 칸 = 반 박
    return p;
  }
  // env = { pats() 주법 표, card() 빈 주법 칸 마크업, paint(칸 요소, 주법) 칸에 주법 그리기, chord() 소리 낼 코드, sound, autoPlay }
  function ear(env) {
    const K = window.JQuizKit;
    // 다시 들을 때는 앞 재생(예약된 칸 포함)을 하드컷하고 처음부터(CLAUDE.md 0-7), 준비(ready)를 기다려 예약
    function play(it) {
      K.api.stopSound();
      if (typeof GuitarAudio === 'undefined') return;
      const gen = env.sound.gen(), p = earPat(env.pats()[it.pat]), c = env.chord(), qz = K.api.state;
      Promise.resolve(GuitarAudio.resume ? GuitarAudio.resume() : null).catch(function () {}).then(function () { return GuitarAudio.ready(); }).then(function () {
        if (gen !== env.sound.gen() || !qz() || qz().quit || qz().over || K.api.cur() !== it) return;   // 기다리는 사이 하드컷·문제 전환·이탈
        window.JnyStrum.patternAt(p, c, Tone.now() + 0.1, EAR_BARS);   // 강의와 같은 소리
      });
    }
    function render(it, box) {
      box.innerHTML = '<div class="ms-quiz-question-card jq-qcard"><span class="jq-qsub">주법 소리</span><span class="n4q-ico n4q-ico--q">' + ICON_SOUND + '</span><span class="jq-qask">' + EAR_HINT + '</span></div>' +
        '<div class="jq-cq-answer"><div class="jq-bubble">들리는 주법을 고르세요</div><div class="ms-quiz-choices jq-cq-choices n9q-choices">' +
        it.choices.map(function (c) { return '<div class="ms-quiz-choice-card" data-v="' + c + '">' + env.card() + '</div>'; }).join('') + '</div></div>';
      box.querySelectorAll('.n9q-choices .ms-quiz-choice-card').forEach(function (card) { env.paint(card.querySelector('.n9-sg'), env.pats()[card.dataset.v]); });
      K.api.bindChoices(it.answer);
      env.autoPlay(it);
    }
    return { play: play, render: render };
  }

  // ── 코드 표 — 노드 강의·퀴즈가 같이 씀(트라이어드 노드만 다른 운지라 따로). 이름마다 { name, entry(코드 사전 항목), frets, fing(줄별 손가락), order(쓰는 손가락) } ──
  //  운지: C x32x1x / G 32xxx4(사용자 표기 'x32xx4'는 6번줄 3번 손가락이 빠진 오기로 봄) / F xx3211 / 마이너 Am·Dm·Em은 사전 기본 운지가 사용자 지정과 같음 / 도미넌트7은 사용자 지정 운지
  let CHORD_TABLE = null;
  function chordOf(name, fing) {   // 사전은 근음별 목록. 같은 이름의 static·2프렛 운지 중 첫째(B7은 패턴형 x2120x가 먼저라 걸러야 함)
    const e = window.chordsLibrary[name.charAt(0)].filter(function (x) { return x.name === name && x.source === 'static' && x.slotFret === 2; })[0];
    const f = fing || e.fingerings[0];
    const nums = f.filter(function (x) { return x; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();   // 바레(같은 손가락 여러 줄)는 한 번만
    return { name: e.name, entry: e, frets: e.frets, fing: f, order: nums };
  }
  function chordTable() {
    if (!CHORD_TABLE) CHORD_TABLE = { E: chordOf('E'), A: chordOf('A', [null, 4, 3, 2, null, null]), D: chordOf('D', [1, 3, 2, null, null, null]),
      C: chordOf('C', [null, 1, null, 2, 3, null]), G: chordOf('G', [4, null, null, null, 2, 3]), F: chordOf('F', [1, 1, 2, 3, null, null]),
      Am: chordOf('Am'), Dm: chordOf('Dm'), Em: chordOf('Em'),
      C7: chordOf('C7', [null, 1, 4, 2, 3, null]), D7: chordOf('D7', [3, 1, 2, null, null, null]), E7: chordOf('E7', [null, null, 1, null, 2, null]),
      G7: chordOf('G7', [1, null, null, null, 2, 3]), A7: chordOf('A7', [null, 3, null, 2, null, null]), B7: chordOf('B7', [4, null, 3, 1, 2, null]) };
    return CHORD_TABLE;
  }
  // 캔버스 하나에 코드 그리기 — w = 화면 폭(px), mc = 줄별 O·X 표시 색(선택)
  function drawChord(cv, chord, placed, nums, name, w, mc, fretLabelSize, hideOpen) {   // fretLabelSize: 프렛 번호 글자 크기(기준 440폭 단위, 없으면 기본 28)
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

  const QD = { x0: 105, fw: 60, y0: 80, sh: 38.4, dot: 36.48, ox: 70 };   // voicing-canvas.js 기준 치수(440×352)
  const QD_W = 300;   // 다이어그램 폭(최대) — 높이 240px

  // ── 다이어그램에서 음 찾기(3음·b7음) — 점·O·X만 보이는 다이어그램에서 소리 나는 자리를 누르면 그 음이 울리고 바로 채점 ──
  //  오답풀이(CLAUDE.md 0-8): 틀리면 그 점만 빨강으로 남기고(정답은 보여 주지 않음) 같은 화면에서 맞힐 때까지. 틀린 점의 빨강은 맞힌 뒤에도 유지
  // env = { chords() 코드 표, strOf(코드) 정답 줄(0 = 1번줄), what 안내 카드의 강조 말('3음을'·'b7음을') }
  function tone(env) {
    const K = window.JQuizKit, J = window.JourneyLesson, OPEN_MIDI = K.board.OPEN_MIDI;
    let miss = [];   // 오답풀이 중 이 문제에서 틀리게 누른 줄들
    function paint(cv, c, w, colors) {   // 손가락 번호·코드 이름 없음 — 코드 이름은 안내 카드에. 정답·오답은 점 자체 색
      const e = c.entry, dpr = window.devicePixelRatio || 1;
      VoicingCanvas.draw(cv, { frets: e.frets, openMute: e.openMute, barre: {}, barreRange: null, fretNumber: e.fretNumber, patternR: e.patternR, slotFret: e.slotFret, source: e.source, fingering: [null, null, null, null, null, null] },
        { chordName: null, fingerNumMode: false, ratio: w * dpr / VoicingCanvas.BASE_W, transparent: true, dotColors: colors || null });
      cv.style.width = w + 'px';
      cv.style.height = 'auto';
    }
    function colorAt(s, col) { const a = [null, null, null, null, null, null]; a[s] = col; return a; }
    // 줄 = 세로 위치, 그 줄 음 자리의 가로 칸 안을 눌렀을 때만 받음(뮤트 줄·빈 칸은 무시). 개방현 = 너트 왼쪽 O 자리
    function pos(e, c) {
      const r = $('n3q-wrap').querySelector('canvas').getBoundingClientRect();
      const bx = (e.clientX - r.left) / r.width * VoicingCanvas.BASE_W, by = (e.clientY - r.top) / r.height * VoicingCanvas.BASE_H;
      const s = Math.round((by - QD.y0) / QD.sh);
      if (s < 0 || s > 5 || c.frets[s] == null) return -1;
      const f = c.frets[s], lo = f === 0 ? QD.ox - QD.fw / 2 : QD.x0 + (f - 1) * QD.fw, hi = f === 0 ? QD.x0 : QD.x0 + f * QD.fw;
      return bx >= lo && bx <= hi ? s : -1;
    }
    function tap(e) {
      const qz = K.api.state();
      if (!qz || qz.judged) return;
      const it = K.api.cur(), c = env.chords()[it.chord], s = pos(e, c);
      if (s < 0) return;
      J.note(OPEN_MIDI[s] + c.frets[s], J.audioT0(), 1.4, 0.6);   // 누른 자리 음(틀려도)
      const ans = env.strOf(c), ok = s === ans, cv = $('n3q-wrap').querySelector('canvas');
      if (qz.phase === 'review' && !ok) {
        if (miss.indexOf(s) < 0) miss.push(s);
        const col = [null, null, null, null, null, null];
        miss.forEach(function (x) { col[x] = '#FF3B30'; });
        paint(cv, c, parseFloat(cv.style.width), col);
        setTimeout(function () { const q = K.api.state(); if (q && !q.quit && !q.judged) K.judgeSound(false); }, 250);   // 누른 음이 먼저, 오답음은 조금 뒤
        return;
      }
      const col = colorAt(ans, '#34C759');   // 정답 초록 · 누른 오답 빨강
      if (!ok) col[s] = '#FF3B30';
      miss.forEach(function (x) { col[x] = '#FF3B30'; });
      paint(cv, c, parseFloat(cv.style.width), col);
      K.api.verdict(ok, 250);
    }
    function render(it, box) {
      box.innerHTML = K.api.infoCard(it.chord + '코드에서', env.what, '찾아 눌러주세요') +
        '<div class="jq-board"><div class="n3q-wrap" id="n3q-wrap"><canvas class="n3q-cv"></canvas><div class="n3q-dots" id="n3q-dots"></div></div></div>';
      const w = Math.min(box.clientWidth, QD_W);
      $('n3q-wrap').style.width = w + 'px';
      $('n3q-wrap').style.setProperty('--n3q-w', w + 'px');
      paint(box.querySelector('.n3q-cv'), env.chords()[it.chord], w);
      miss = [];
      $('n3q-wrap').addEventListener('click', tap);
    }
    return { render: render };
  }

  // ── 코드 종류 ↔ 도수 4지선다 — f2t = 도수를 보고 종류 / t2f = 종류를 보고 도수. 보기 순서 고정(사용자 지정) ──
  // env = { formula(종류 id) → '1 b3 5' }
  const KINDS = ['C', 'Cm', 'Caug', 'Cdim'], KIND_LABEL = { C: 'M', Cm: 'm', Caug: 'aug', Cdim: 'dim' };
  function kind(env) {
    function render(it, box) {
      const K = window.JQuizKit, f2t = it.variant === 'f2t';
      const items = KINDS.map(function (t) { return { v: t, label: f2t ? KIND_LABEL[t] : env.formula(t) }; });
      box.innerHTML = f2t ? K.api.cardHtml('', env.formula(it.answer), '', '어떤 코드일까요?', items, true)
        : K.api.cardHtml('', KIND_LABEL[it.answer], '', '알맞은 도수를 고르세요', items, true);
      K.api.bindChoices(it.answer);
    }
    return { render: render };
  }

  // ── 음이름 — name: 음이름 ↔ 계이름 4지선다 / find: 0~3프렛 지판에서 그 음(자연음)이 있는 자리를 전부 골라 제출 ──
  //  지판 = 스케일 훈련 퀴즈 지판(.fb-*): 개방현 = 빈 동그라미 + 왼쪽 튜닝 음, 1~3프렛 고스트, 4프렛 칸 흐림
  // env = { id: 지판 요소 id 앞글자 }
  const PC_NAT = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };
  const SYL = { C: '도', D: '레', E: '미', F: '파', G: '솔', A: '라', B: '시' };
  const NOTE_FRETS = 3, NOTE_COLS = NOTE_FRETS + 2;   // 개방현 칸 + 1~3프렛 + 흐려지는 4프렛 칸
  const NOTE_REF_W = 360, NOTE_REF_COLS = 7, NOTE_MAX_W = 520, NOTE_NECK_H = (NOTE_REF_W / 2.3 - 2.25) * 6 / 5;   // 스케일 훈련 칸 비율
  const NOTE_STRING_W = [1, 1.5, 2, 2.5, 3, 3.5], NOTE_OPEN = ['E', 'B', 'G', 'D', 'A', 'E'];   // 1→6번줄
  function isBlackPc(pc) { return PC_NAT[pc] === undefined; }
  function spell(pc, acc) { return !isBlackPc(pc) ? PC_NAT[pc] : acc === 'b' ? PC_NAT[(pc + 1) % 12] + 'b' : PC_NAT[(pc + 11) % 12] + '#'; }
  function sylOf(name) { return SYL[name[0]] + name.slice(1); }   // C# → 도#, Db → 레b
  function noteX(f) { return (f + 0.5) / NOTE_COLS * 100; }
  function noteY(s) { return (s - 0.5) / 6 * 100; }
  function noteBoard(id, availW) {
    const scale = Math.min(availW || NOTE_REF_W, NOTE_MAX_W) / NOTE_REF_W, colW = NOTE_REF_W * scale / NOTE_REF_COLS, nut = 100 / NOTE_COLS;
    let h = '';
    for (let s = 1; s <= 6; s++) h += '<div class="fb-string" data-s="' + s + '" style="top:' + noteY(s) + '%;height:' + NOTE_STRING_W[s - 1] + 'px;left:calc(' + nut + '% + 2 * var(--fbu))"></div>';
    h += '<div class="fb-nut-line" style="left:' + nut + '%"></div>';
    for (let c = 2; c < NOTE_COLS; c++) h += '<div class="fb-fret-line" style="left:' + (c / NOTE_COLS * 100) + '%"></div>';
    h += '<div class="fb-dot" style="left:' + noteX(3) + '%;top:50%"></div>';
    for (let s = 1; s <= 6; s++) {
      h += '<div class="fb-open-hint" data-s="' + s + '" style="left:' + noteX(0) + '%;top:' + noteY(s) + '%"></div>';
      h += '<span class="n2-tune" style="left:' + noteX(0) + '%;top:' + noteY(s) + '%">' + NOTE_OPEN[s - 1] + '</span>';
      for (let f = 1; f < NOTE_COLS - 1; f++) h += '<div class="fb-note fb-note--ghost" style="left:' + noteX(f) + '%;top:' + noteY(s) + '%"></div>';
    }
    return '<div class="fb-full-wrapper n2-sfb n2-fbfade degrees-on" style="width:' + (colW * NOTE_COLS) + 'px;--fbu:' + (NOTE_NECK_H / 160 * scale) + 'px;--fbs:' + scale + ';--n2-fade:' + colW + 'px">' +
      '<div class="fb-full-neck" id="' + id + '">' + h + '</div>' +
      '<div class="fb-full-nums"><div class="fb-fret-num" style="left:' + noteX(3) + '%">3</div></div></div>';
  }
  function noteDot(s, f, cls) {
    const el = document.createElement('div');
    el.className = 'fb-note ' + cls;   // 개방현 자리도 같은 점
    el.style.left = noteX(f) + '%';
    el.style.top = noteY(s) + '%';
    return el;
  }
  function notes(env) {
    const K = window.JQuizKit, J = window.JourneyLesson, OPEN_MIDI = K.board.OPEN_MIDI;
    let sel = {}, nk = null;   // 고른 자리 '줄-프렛' → 점
    // 보기 4개는 서로 다른 음(같은 음의 #/b 표기가 같이 나오지 않게), 문제 음의 #/b 표기를 정답도 그대로
    function mkName(pc) {
      const toSyl = rnd(2) === 0;   // true = 음이름을 보고 계이름 고르기
      const set = [pc];
      while (set.length < 4) { const p = rnd(12); if (set.indexOf(p) < 0) set.push(p); }
      const names = set.map(function (p) { return spell(p, rnd(2) ? '#' : 'b'); });
      const show = function (nm) { return toSyl ? sylOf(nm) : nm; };
      return { type: 'name', toSyl: toSyl, q: toSyl ? names[0] : sylOf(names[0]), answer: show(names[0]), choices: shuffle(names.map(show)) };
    }
    // 0~3프렛에서 그 음이 있는 자리 전부가 정답
    function mkFind(pc) {
      const ans = [];
      for (let s = 1; s <= 6; s++) for (let f = 0; f <= NOTE_FRETS; f++) if ((OPEN_MIDI[s - 1] + f) % 12 === pc) ans.push(s + '-' + f);
      return { type: 'find', name: PC_NAT[pc], ans: ans };
    }
    function hint(s, show) { const h = nk.querySelector('.fb-open-hint[data-s="' + s + '"]'); if (h) h.style.display = show ? '' : 'none'; }
    // 칸을 누르면 점 + 그 자리 소리, 다시 누르면 지움(개방현은 빈 동그라미를 가리고 점). 하나라도 고르면 제출하기
    function tap(e) {
      const qz = K.api.state();
      if (!qz || qz.judged) return;
      const r = nk.getBoundingClientRect();
      const f = Math.floor((e.clientX - r.left) / r.width * NOTE_COLS), s = Math.floor((e.clientY - r.top) / r.height * 6) + 1;
      if (f < 0 || f > NOTE_FRETS || s < 1 || s > 6) return;   // 흐려지는 마지막 칸은 무시
      const k = s + '-' + f;
      if (sel[k]) { sel[k].remove(); delete sel[k]; if (!f) hint(s, true); }
      else {
        J.note(OPEN_MIDI[s - 1] + f, J.audioT0(), 1.4, 0.6);
        if (!f) hint(s, false);
        sel[k] = noteDot(s, f, 'fb-note--placed');
        nk.appendChild(sel[k]);
      }
      K.api.qBtn('제출하기', Object.keys(sel).length > 0);
    }
    function render(it, box) {
      sel = {};
      if (it.type === 'name') {
        box.innerHTML = K.api.cardHtml(it.toSyl ? '음이름' : '계이름', it.q, '', it.toSyl ? '알맞은 계이름을 고르세요' : '알맞은 음이름을 고르세요',
          it.choices.map(function (c) { return { v: c, label: c }; }), true);
        K.api.bindChoices(it.answer);
        return;
      }
      box.innerHTML = K.api.infoCard('표시된 곳에서', it.name + '음을', '모두 찾아주세요') + '<div class="jq-board" id="' + env.id + '-slot"></div>';
      $(env.id + '-slot').innerHTML = noteBoard(env.id + '-neck', K.board.quizW());
      nk = $(env.id + '-neck');
      nk.addEventListener('click', tap);
    }
    // 제출 — 고른 자리 = 정답 자리 전부일 때만 정답. 맞게 고름 = 초록, 잘못 고름 = 빨강, 못 찾은 자리 = 점선 원
    function submit(it) {
      const picked = Object.keys(sel);
      if (it.type !== 'find' || !picked.length) return;
      const ok = picked.length === it.ans.length && picked.every(function (k) { return it.ans.indexOf(k) >= 0; });
      picked.forEach(function (k) { sel[k].classList.remove('fb-note--placed'); sel[k].classList.add(it.ans.indexOf(k) >= 0 ? 'fb-note--correct' : 'fb-note--wrong'); });
      it.ans.forEach(function (k) {
        if (sel[k]) return;
        const sf = k.split('-');
        if (+sf[1] === 0) hint(+sf[0], false);
        nk.appendChild(noteDot(+sf[0], +sf[1], 'fb-note--missed'));
      });
      K.api.verdict(ok);
    }
    return { mkName: mkName, mkFind: mkFind, render: render, submit: submit };
  }

  // ── 스케일 표 — 강의와 퀴즈가 같이 씀 ──
  //  penta·major = 폼별 블럭 [줄, 프렛, 음이름, 도수, 손가락(펜타만)] 낮은 음부터 / diagonal = 대각 패턴, 줄마다 [줄, [프렛…]]
  const SCALES = {
    penta: {
      G: [[6, 5, 'A', 6, 1], [6, 8, 'C', 1, 4], [5, 5, 'D', 2, 1], [5, 7, 'E', 3, 3], [4, 5, 'G', 5, 1], [4, 7, 'A', 6, 3], [3, 5, 'C', 1, 1], [3, 7, 'D', 2, 3], [2, 5, 'E', 3, 1], [2, 8, 'G', 5, 4], [1, 5, 'A', 6, 1], [1, 8, 'C', 1, 4]],
      C: [[6, 12, 'E', 3, 1], [6, 15, 'G', 5, 4], [5, 12, 'A', 6, 1], [5, 15, 'C', 1, 4], [4, 12, 'D', 2, 1], [4, 14, 'E', 3, 3], [3, 12, 'G', 5, 1], [3, 14, 'A', 6, 3], [2, 13, 'C', 1, 2], [2, 15, 'D', 2, 4], [1, 12, 'E', 3, 1], [1, 15, 'G', 5, 4]],
      A: [[6, 3, 'G', 5, 1], [6, 5, 'A', 6, 3], [5, 3, 'C', 1, 1], [5, 5, 'D', 2, 3], [4, 2, 'E', 3, 1], [4, 5, 'G', 5, 4], [3, 2, 'A', 6, 1], [3, 5, 'C', 1, 4], [2, 3, 'D', 2, 1], [2, 5, 'E', 3, 3], [1, 3, 'G', 5, 1], [1, 5, 'A', 6, 3]],
      E: [[6, 8, 'C', 1, 2], [6, 10, 'D', 2, 4], [5, 7, 'E', 3, 1], [5, 10, 'G', 5, 4], [4, 7, 'A', 6, 1], [4, 10, 'C', 1, 4], [3, 7, 'D', 2, 1], [3, 9, 'E', 3, 3], [2, 8, 'G', 5, 1], [2, 10, 'A', 6, 3], [1, 8, 'C', 1, 1], [1, 10, 'D', 2, 3]],
      D: [[6, 10, 'D', 2, 1], [6, 12, 'E', 3, 3], [5, 10, 'G', 5, 1], [5, 12, 'A', 6, 3], [4, 10, 'C', 1, 1], [4, 12, 'D', 2, 3], [3, 9, 'E', 3, 1], [3, 12, 'G', 5, 4], [2, 10, 'A', 6, 1], [2, 13, 'C', 1, 4], [1, 10, 'D', 2, 1], [1, 12, 'E', 3, 3]],
    },
    major: {
      C: [[6, 12, 'E', 3], [6, 13, 'F', 4], [6, 15, 'G', 5], [5, 12, 'A', 6], [5, 14, 'B', 7], [5, 15, 'C', 1], [4, 12, 'D', 2], [4, 14, 'E', 3], [4, 15, 'F', 4], [3, 12, 'G', 5], [3, 14, 'A', 6], [2, 12, 'B', 7], [2, 13, 'C', 1], [2, 15, 'D', 2], [1, 12, 'E', 3], [1, 13, 'F', 4], [1, 15, 'G', 5]],
      A: [[6, 3, 'G', 5], [6, 5, 'A', 6], [5, 2, 'B', 7], [5, 3, 'C', 1], [5, 5, 'D', 2], [4, 2, 'E', 3], [4, 3, 'F', 4], [4, 5, 'G', 5], [3, 2, 'A', 6], [3, 4, 'B', 7], [3, 5, 'C', 1], [2, 3, 'D', 2], [2, 5, 'E', 3], [2, 6, 'F', 4], [1, 3, 'G', 5], [1, 5, 'A', 6]],
      G: [[6, 5, 'A', 6], [6, 7, 'B', 7], [6, 8, 'C', 1], [5, 5, 'D', 2], [5, 7, 'E', 3], [5, 8, 'F', 4], [4, 5, 'G', 5], [4, 7, 'A', 6], [3, 4, 'B', 7], [3, 5, 'C', 1], [3, 7, 'D', 2], [2, 5, 'E', 3], [2, 6, 'F', 4], [2, 8, 'G', 5], [1, 5, 'A', 6], [1, 7, 'B', 7], [1, 8, 'C', 1]],
      E: [[6, 7, 'B', 7], [6, 8, 'C', 1], [6, 10, 'D', 2], [5, 7, 'E', 3], [5, 8, 'F', 4], [5, 10, 'G', 5], [4, 7, 'A', 6], [4, 9, 'B', 7], [4, 10, 'C', 1], [3, 7, 'D', 2], [3, 9, 'E', 3], [3, 10, 'F', 4], [2, 8, 'G', 5], [2, 10, 'A', 6], [1, 7, 'B', 7], [1, 8, 'C', 1], [1, 10, 'D', 2]],
      D: [[6, 10, 'D', 2], [6, 12, 'E', 3], [6, 13, 'F', 4], [5, 10, 'G', 5], [5, 12, 'A', 6], [4, 9, 'B', 7], [4, 10, 'C', 1], [4, 12, 'D', 2], [3, 9, 'E', 3], [3, 10, 'F', 4], [3, 12, 'G', 5], [2, 10, 'A', 6], [2, 12, 'B', 7], [2, 13, 'C', 1], [1, 10, 'D', 2], [1, 12, 'E', 3]],
    },
    diagonal: {
      1: [[6, [3, 5]], [5, [3, 5, 7]], [4, [5, 7]], [3, [5, 7, 9]], [2, [8, 10]], [1, [8, 10, 12]]],
      2: [[6, [8, 10, 12]], [5, [10, 12]], [4, [10, 12, 14]], [3, [12, 14]], [2, [13, 15, 17]], [1, [15, 17]]],
    },
  };

  // ── 지판 고르기 — 빈자리 채우기(fill·pfill·ffill) / 근음·도수 찾기: 자리를 골라 제출 ──
  //  그리기·크기·소리 규칙은 노드마다 다름(사용자 지정) → 노드가 지판을 그리고 아래 view를 넘김. 여기는 고르기·채점·문제 만들기만
  //  view = { neck, keys(블럭의 '줄-프렛' 전부), pos(e) → [줄, 프렛] | null, note(줄, 프렛, 클래스) → 점, dot(키) → 이미 그린 점, sound: { always, dur, rel } }
  //    sound.always = 누를 때마다 소리(지우기·블럭 밖 포함). 아니면 새로 고를 때와 이미 찍힌 점만
  function keyOf(n) { return n[0] + '-' + n[1]; }
  function blanks(blk, m) { return shuffle(blk.map(keyOf)).slice(0, m).sort(); }   // 블럭에서 m자리를 비움 = 정답
  function degrees(blk, d) { return blk.filter(function (n) { return n[3] === d; }).map(keyOf).sort(); }   // 그 도수 자리 전부(1 = 근음)
  function isFill(it) { return it.type === 'fill' || it.type === 'pfill' || it.type === 'ffill'; }
  function board() {
    let sel = {}, view = null;
    function tap(e) {
      const K = window.JQuizKit, J = window.JourneyLesson, OPEN_MIDI = K.board.OPEN_MIDI;
      const qz = K.api.state();
      if (!qz || qz.judged) return;
      const p = view.pos(e);
      if (!p) return;
      const it = K.api.cur(), k = p[0] + '-' + p[1], fill = isFill(it), inBlock = view.keys.indexOf(k) >= 0;
      const onBlock = inBlock && !(fill && it.ans.indexOf(k) >= 0), snd = view.sound;   // onBlock = 화면에 이미 찍혀 있는 점
      const note = function () { J.note(OPEN_MIDI[p[0] - 1] + p[1], J.audioT0(), snd.dur, snd.rel); };
      if (snd.always) note();
      if (fill && onBlock) { if (!snd.always) note(); return; }   // 이미 있는 점 = 소리만(고르기 아님 — 사용자 지정 2026-11-19)
      if (!fill && !onBlock) return;
      if (sel[k]) {
        if (fill) sel[k].remove(); else sel[k].classList.remove('n15-sel');
        delete sel[k];
      } else {
        if (!snd.always) note();
        if (fill) { sel[k] = view.note(p[0], p[1], 'fb-note--placed'); view.neck.appendChild(sel[k]); }
        else { sel[k] = view.dot(k); sel[k].classList.add('n15-sel'); }
      }
      K.api.qBtn('제출하기', Object.keys(sel).length > 0);
    }
    function attach(v) { view = v; sel = {}; view.neck.addEventListener('click', tap); }
    // 제출 — 고른 자리 = 정답 자리 전부일 때만 정답. 맞게 고름 = 초록, 잘못 고름 = 빨강, 못 찾은 자리 = 점선 원(근음·도수는 원래 점을 점선 원으로)
    function submit(it) {
      const picked = Object.keys(sel);
      if (!picked.length) return;
      const ok = picked.length === it.ans.length && picked.every(function (k) { return it.ans.indexOf(k) >= 0; });
      picked.forEach(function (k) { sel[k].classList.remove('fb-note--placed', 'n15-sel'); sel[k].classList.add(it.ans.indexOf(k) >= 0 ? 'fb-note--correct' : 'fb-note--wrong'); });
      it.ans.forEach(function (k) {
        if (sel[k]) return;
        const sf = k.split('-');
        if (isFill(it)) view.neck.appendChild(view.note(+sf[0], +sf[1], 'fb-note--missed'));
        else view.dot(k).className = 'fb-note fb-note--missed';
      });
      window.JQuizKit.api.verdict(ok);
    }
    return { attach: attach, submit: submit };
  }

  // ── 파워코드 — place: 이름·근음 줄·음 수를 보고 다이어그램에 찍기 / name: 다이어그램의 파워코드 이름 4지선다 ──
  // ── 주법 칸 — 다운·업 기호 + 강세 기호. 노드 10·11·21(강의·주법 듣기)과 챌린지가 같이 씀 ──
  const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  const ICON_DOWN = SVG_OPEN + '><line x1="18.75" y1="5.25" x2="5.25" y2="5.25" stroke-width="6"/><line x1="3.75" y1="5.25" x2="3.75" y2="20.25" stroke-width="3"/><line x1="20.25" y1="5.25" x2="20.25" y2="20.25" stroke-width="3"/></svg>';
  const ICON_UP = SVG_OPEN + ' stroke-width="3"><polyline points="3 3.75 12 20.25 21 3.75"/></svg>';
  const ICON_ACC = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 2 16 6 2 10"/></svg>';
  function strumHtml(id, cls) { return '<div class="strum-play-grid n4-sg n9-sg' + (cls ? ' ' + cls : '') + '"' + (id ? ' id="' + id + '"' : '') + '></div>'; }
  // 주법 p로 칸을 새로 그림(헛 스트로크 = 흐린 기호, 방향은 칸 자리대로 — 짝수 칸 다운·홀수 칸 업, 훈련 strumCellHtml과 같음) + 강세 기호(accOn). 강세 기호 위치는 칸을 그린 뒤 실측(strumPlace)
  function strumSet(g, p, accOn) {
    let cells = '', vms = '';
    for (let i = 0; i < p.s.length; i++) {
      const ch = p.s.charAt(i);
      cells += '<div class="strum-beat-cell"><span class="strum-ico' + (ch === '-' ? ' strum-ico--ghost' : '') + '">' + (ch === 'D' || (ch === '-' && i % 2 === 0) ? ICON_DOWN : ICON_UP) + '</span></div>';   // 헛 스트로크 기호 방향 = 그 칸의 손 방향(짝수 칸 다운·홀수 칸 업 — D--UDU의 셋째 칸은 흐린 다운)
      vms += '<span class="n4-vm n9-vm" data-i="' + i + '">' + ICON_ACC + '</span>';
    }
    g.innerHTML = vms + '<div class="strum-beat-grid' + (p.g ? ' strum-beat-grid--g' + p.g : '') + '">' + cells + '</div><div class="strum-playhead"></div>';
    g.classList.toggle('is-c12', p.s.length > 8);   // 12칸은 칸을 줄여 무대·보기 카드 폭에 넣음(CSS)
    strumAccMarks(g, accOn ? p.acc : []);
    strumPlace(g);
  }
  function strumAccMarks(g, list) { g.querySelectorAll('.n9-vm').forEach(function (el) { el.classList.toggle('is-in', list.indexOf(+el.dataset.i) >= 0); }); }
  function strumPlace(g) {   // 강세 기호를 칸 가운데 위에(구분선 굵기가 칸마다 달라 실측)
    const cs = g.querySelectorAll('.strum-beat-cell');
    g.querySelectorAll('.n9-vm').forEach(function (el) { const c = cs[+el.dataset.i]; if (!c) return; el.style.left = (c.offsetLeft + c.offsetWidth / 2) + 'px'; });
  }

  // ── 다이어그램에서 찾을 음이 있는 줄(0 = 1번줄) — ivs = 근음에서의 반음 수(3음 = [3, 4], b7음 = [10]). 근음은 코드 이름 첫 글자(# · b 없는 코드만) ──
  const TONE_ROOT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, TONE_OPEN = [64, 59, 55, 50, 45, 40];
  function toneStr(c, ivs) {
    const r = TONE_ROOT[c.name.charAt(0)];
    for (let s = 0; s < 6; s++) { const f = c.frets[s]; if (f != null && ivs.indexOf(((TONE_OPEN[s] + f - r) % 12 + 12) % 12) >= 0) return s; }
    return -1;
  }
  // ── 트라이어드 도수 ──
  const TRIAD_DEG = { C: ['1', '3', '5'], Cm: ['1', 'b3', '5'], Caug: ['1', '3', '#5'], Cdim: ['1', 'b3', 'b5'] };
  function formula(t) { return TRIAD_DEG[t].join(' '); }   // '1 b3 5' — '-' 없이 숫자 사이 반각 공백(en space) 하나만(사용자 지정 2026-11-17)

  let blockFit = null, blockRT = null;   // 지금 화면에 있는 블럭 지판의 크기 맞춤(blocks가 문제를 그릴 때 넣음)
  window.addEventListener('resize', function () {
    clearTimeout(blockRT);
    blockRT = setTimeout(function () { if (blockFit && $('n14q-slot')) blockFit(); }, 120);
  });

  // ── 블럭 지판 문제 — 빈자리(fill)·근음(root)·도수(deg). 지판은 화면에 들어가는 최대 크기(사용자 지정 2026-11-24 — 비율은 스케일 훈련 칸 비율) ──
  // env = { table: 폼별 [줄, 프렛, 음이름, 도수] 표, label(폼): 안내 카드에 쓸 이름(예: '메이저 스케일 C폼'),
  //         flat: 대각 패턴 모양(패턴이 있는 프렛만 — 양 끝 흐림·빈자리 표시 없음, 폭 = 본문 폭 전체), sound: 누를 때 소리 규칙(없으면 누를 때마다) }
  function blocks(env) {
    const K = window.JQuizKit, B = K.board, BOARD = board();
    const flat = !!env.flat, sound = env.sound || { always: true, dur: 1.2, rel: 0.5 };
    function winOf(F) {
      const fr = env.table[F].map(function (n) { return n[1]; }), lo = Math.min.apply(null, fr), hi = Math.max.apply(null, fr);
      return flat ? { lo: lo, cols: hi - lo + 1, minF: lo, maxF: hi, fade: false } : { lo: lo - 1, cols: hi - lo + 3, minF: lo, maxF: hi, fade: true };
    }
    function mkFill(F, m) { return { type: 'fill', form: F, ans: blanks(env.table[F], m) }; }
    function mkRoot(F) { return { type: 'root', form: F, ans: degrees(env.table[F], 1) }; }
    function mkDeg(F, d) { return { type: 'deg', form: F, deg: d, ans: degrees(env.table[F], d) }; }
    //  폭 = 본문 폭 가득, 높이 = 본문 영역에서 안내 카드·지판 위아래 여백(.jq-board 24px×2)을 뺀 나머지. 빈 슬롯을 넣은 뒤 재서 정함
    function size(w) {
      const box = $('jq-content'), slot = $('n14q-slot'), board = slot.parentNode;
      if (flat) return { w: box.clientWidth || B.quizW(), h: Math.round(Math.min((box.clientWidth || B.quizW()) * 0.45, 200)) };
      const card = board.previousElementSibling;
      const bs = getComputedStyle(board);
      const avail = box.getBoundingClientRect().bottom - (card ? card.getBoundingClientRect().bottom : box.getBoundingClientRect().top) - parseFloat(bs.paddingTop) - parseFloat(bs.paddingBottom);
      if (!box.clientWidth) return B.fit(w, B.quizW(), 190);   // 아직 화면에 안 그려진 경우(크기를 잴 수 없음) — 예전 크기
      return B.fit(w, box.clientWidth, Math.max(120, avail / (188 / 160)));   // 넥 + 프렛 번호(--fbu 188) — 아주 낮은 화면에서도 넥 120px은 둠(넘치면 cd-main 스크롤)
    }
    function render(it, ui) {
      const F = env.table[it.form], w = winOf(it.form);
      const fill = it.type === 'fill', name = env.label(it.form);
      const shown = F.map(keyOf).filter(function (k) { return !fill || it.ans.indexOf(k) < 0; }), ghost = [];
      if (fill && !flat) for (let s = 1; s <= 6; s++) for (let f = w.minF; f <= w.maxF; f++) if (shown.indexOf(s + '-' + f) < 0) ghost.push(s + '-' + f);
      const card = fill ? ui.infoCard('빈자리를 채워서', name + '을', '완성해주세요')
        : it.type === 'root' ? ui.infoCard(name + '에서', '근음을', '모두 찾아주세요')
        : ui.infoCard('근음을 기준으로', it.deg + '도 음을', '모두 찾아주세요');
      ui.box.innerHTML = card + '<div class="jq-board"><div id="n14q-slot"></div></div>';
      const sz = size(w);
      $('n14q-slot').innerHTML = B.html('n14q-neck', w, sz.w, sz.h, { ghost: ghost });
      const nk = $('n14q-neck'), els = {};
      F.forEach(function (n) {
        const k = keyOf(n);
        if (fill && it.ans.indexOf(k) >= 0) return;
        els[k] = B.note(w, n[0], n[1], '', n[3] === 1 && it.type !== 'root' ? 'fb-note--root' : '');
        nk.appendChild(els[k]);
      });
      BOARD.attach({ neck: nk, keys: F.map(keyOf), sound: sound, dot: function (k) { return els[k]; },
        pos: function (e) { return B.pos(nk, w, e); }, note: function (s, f, cls) { return B.note(w, s, f, '', cls); } });
      ui.submit(function () { BOARD.submit(it); });
      blockFit = function () {   // 회전·창 크기 변경 — 지판 크기만 다시(고른 점·채점 표시는 % 위치라 그대로)
        const qb = document.querySelector('#n14q-slot .jqk-sfb');
        if (!qb) return;
        qb.style.display = 'none';   // size는 빈 슬롯을 재는 것이 전제 — 옛 지판 높이가 섞이지 않게 잠깐 치움
        const z = size(w);
        qb.style.display = '';
        qb.style.width = z.w + 'px';
        qb.style.setProperty('--fbu', (z.h / 160) + 'px');
        qb.style.setProperty('--n15-fade', (z.w / w.cols * 0.7) + 'px');
      };
    }
    return { mkFill: mkFill, mkRoot: mkRoot, mkDeg: mkDeg, render: render };
  }
  function power() {
    const K = window.JQuizKit, J = window.JourneyLesson, OPEN_MIDI = K.board.OPEN_MIDI;
    function sf(k) { const a = k.split('-'); return [+a[0], +a[1]]; }
    function midiK(k) { const p = sf(k); return OPEN_MIDI[p[0] - 1] + p[1]; }

    // 파워코드 자리 — 근음 줄 s·프렛 r: [근음, 5도(한 줄 위 +2), 옥타브(두 줄 위 +2)]
    function shape(s, r, three) { const a = [s + '-' + r, (s - 1) + '-' + (r + 2)]; if (three) a.push((s - 2) + '-' + (r + 2)); return a; }
    function chord(keys) { const ms = keys.slice().sort(function (a, b) { return sf(b)[0] - sf(a)[0]; }).map(midiK); J.strum(ms, J.audioT0(), 1.6, 0.6); }

    const POOL = [['C', 0], ['C#', 1], ['D', 2], ['E', 4], ['F', 5], ['F#', 6], ['G', 7], ['G#', 8], ['A', 9], ['B', 11]];
    const CFG = { 1: { place: 9, name: 6 }, 2: { place: 12, name: 8 }, 3: { place: 12, name: 8 } };
    function rootFret(pc, s) { return (pc - (s === 6 ? 4 : 9) + 12) % 12; }   // 0 = 개방현
    //  근음 자리 = 0~8프렛만(강의에서 외운 범위). 원하는 줄이 9프렛 이상이면 다른 줄로(POOL 10개 모두 6·5번줄 중 하나는 0~8프렛 안)
    function rootStr(pc, s) { return rootFret(pc, s) <= 8 ? s : 11 - s; }
    function mkQ(type, P, s, three) {
      s = rootStr(P[1], s);
      // 창 = 4프렛, 근음이 2번째 칸(lo = r − 1 — 다이어그램 2번째 칸 규칙, 사용자 지정 2026-11-24). 근음 0·1프렛이면 0~3·1~4프렛 창
      const r = rootFret(P[1], s), lo = r === 0 ? 0 : Math.max(1, r - 1);
      const win = { lo: lo, cols: 4, minF: lo, maxF: lo + 3, fade: false };
      return { type: type, name: P[0] + '5', s: s, three: three, ans: shape(s, r, three).sort(), win: win };
    }
    function cycle(n, pool) { const out = []; let p = []; for (let k = 0; k < n; k++) { if (!p.length) p = K.shuffle(pool.slice()); out.push(p.pop()); } return out; }
    // 난이도(사용자 지정 2026-11-24): 별1 = 자연음 80%·반음(#) 20%, 별2 = 50%·50% — 반음은 근음 5프렛 안 자리로만, 첫 5문제는 자연음만 / 별3 = 완전 무작위(코드·근음 줄·음 수)
    const NAT = POOL.filter(function (P) { return P[0].indexOf('#') < 0; }), SHP = POOL.filter(function (P) { return P[0].indexOf('#') >= 0; });
    const SHARP_RATE = { 1: 0.2, 2: 0.5 };
    function sharpStr(P) { return [6, 5].filter(function (s) { return rootFret(P[1], s) <= 5; })[0]; }   // C#5 = 5번줄 4 · F#5 = 6번줄 2 · G#5 = 6번줄 4
    function withChoices(q, P) {   // 이름 고르기 보기 4개
      const others = K.shuffle(POOL.filter(function (x) { return x[0] !== P[0]; })).slice(0, 3).map(function (x) { return x[0] + '5'; });
      q.answer = q.name; q.choices = K.shuffle([q.name].concat(others));
      return q;
    }
    // 문제 하나(퀴즈 3 수준 — 근음 줄 무작위) — 챌린지용. type = 'place'(짚기) | 'name'(이름), P = names 중 하나(없으면 무작위)
    function one(type, P) {
      P = P || POOL[K.rnd(POOL.length)];
      const s = K.rnd(2) ? 5 : 6;
      return type === 'place' ? mkQ('place', P, s, true) : withChoices(mkQ('name', P, s, K.rnd(2) === 1), P);
    }
    function make(star) {
      const c = CFG[star], n = c.place + c.name, rand = star >= 3;
      // 유형 순서 — 남은 수가 많은 쪽, 같으면 바로 앞과 다른 쪽(spread와 같은 기준)
      const types = [];
      for (let k = 0, pl = c.place, nm = c.name, prev = ''; k < n; k++) {
        let t = pl > nm ? 'place' : nm > pl ? 'name' : (prev === 'place' ? 'name' : 'place');
        if (t === prev && (t === 'place' ? nm : pl) > 0) t = t === 'place' ? 'name' : 'place';
        if (t === 'place') pl--; else nm--;
        types.push(t); prev = t;
      }
      // 코드 순서
      let chords;
      if (rand) chords = cycle(n, POOL);
      else {
        const ns = Math.round(n * SHARP_RATE[star]);
        chords = cycle(5, NAT).concat(K.shuffle(cycle(n - 5 - ns, NAT).concat(cycle(ns, SHP))));
      }
      const list = [];
      let pc = 0, nc = 0;
      types.forEach(function (t, k) {
        const P = chords[k], sharp = P[0].indexOf('#') >= 0;
        let q;
        if (t === 'place') {
          q = mkQ('place', P, rand ? (K.rnd(2) ? 5 : 6) : sharp ? sharpStr(P) : (pc % 2 ? 5 : 6), true);   // 짚기 문제 = 항상 세 음(옥타브까지, 사용자 지정 2026-11-24 — 편의상 통일)
          pc++;
        } else {
          q = mkQ('name', P, rand ? (K.rnd(2) ? 5 : 6) : sharp ? sharpStr(P) : (nc % 2 ? 6 : 5), rand ? K.rnd(2) === 1 : nc % 3 === 0);
          withChoices(q, P);
          nc++;
        }
        list.push(q);
      });
      // 같은 문제가 연달아 나오지 않게 — 첫 5문제(자연음만)와 나머지는 서로 섞이지 않음
      return J.noRepeat(list, rand ? null : function (q) { return list.indexOf(q) < 5 ? 0 : 1; });
    }

    // 이어 풀기로 되살린 옛 문제(2026-11-24 이전: 7칸 창, 9프렛 이상 근음, 두 음 짚기)를 지금 규칙(4프렛 창, 근음 0~8프렛, 짚기는 세 음)으로 다시 맞춤 — 코드 이름·문제 유형·보기는 그대로
    function upgrade(it) {
      if (it.type === 'place' && !it.three) { it.three = true; it.win = null; }
      if (it.win && it.win.cols === 4) return;
      const P = POOL.filter(function (x) { return x[0] + '5' === it.name; })[0];
      if (!P) return;
      const q = mkQ(it.type, P, it.s, it.three);
      it.s = q.s; it.ans = q.ans; it.win = q.win;
    }
    // 퀴즈 지판 = 코드 다이어그램(사용자 지정 2026-11-24 — 4프렛 창을 가로 지판으로 키우면 너무 커서 코드 맞추기와 같은 다이어그램으로).
    //  그리기 = VoicingCanvas(코드 사전·D3 퀴즈와 같음), 찍은 점 = D3 점 찍기(.n3q-dot)와 같은 DOM 점·같은 색. 창 4프렛 = 다이어그램 4칸 그대로:
    //  2번째 칸 = 근음 프렛(번호 표시). 근음 0·1프렛이면 1~4프렛 칸(너트) + 개방현 근음은 너트 왼쪽 자리
    const QD_W = 300;   // 다이어그램 폭(최대) — 자리 짚기 = D3 점 찍기와 같음(높이 240px)
    const QD_NAME_W = 200;   // 이름 고르기 = 보기만 하는 다이어그램이라 작게(높이 160px) — 보기 4개·다음 버튼까지 한 화면에(사용자 지정 2026-11-24, 360×771에서 버튼이 잘림)
    const QD = { x0: 105, fw: 60, y0: 80, sh: 38.4, dot: 36.48 };   // voicing-canvas.js 기준 치수(440×352): 프렛 칸 폭·시작 x / 줄 간격·1번줄 y / 점 지름
    // 근음 = 프렛 번호가 적힌 2번째 칸(사용자 지정 2026-11-24 — 코드 사전 2번째 칸 규칙과 같음). 근음이 0·1프렛이면 2번째 칸에 둘 수 없어 1~4프렛 칸(너트, 개방현 근음은 너트 왼쪽)
    function rootOf(it) { return sf(it.ans.filter(function (k) { return sf(k)[0] === it.s; })[0])[1]; }
    function slotOf(it) { return Math.max(2, rootOf(it)); }
    function drawDiag(cv, it, keys, wpx, rootHi, name) {
      const fr = [null, null, null, null, null, null];
      (keys || []).forEach(function (k) { const p = sf(k); fr[p[0] - 1] = p[1]; });
      const dpr = window.devicePixelRatio || 1, hi = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim() || '#4f7cff';
      VoicingCanvas.draw(cv, { frets: fr, openMute: keys ? null : fr.map(function () { return null; }), slotFret: slotOf(it), source: 'static' }, {
        ratio: wpx * dpr / VoicingCanvas.BASE_W, transparent: true, chordName: name || null,   // 짚기 문제 = 좌상단에 코드 이름(사용자 지정 2026-11-24 — 빈 다이어그램이 허전해서)
        dotColors: rootHi ? fr.map(function (f, i) { return i + 1 === it.s ? hi : null; }) : null,   // 이름 문제 = 근음 점 파랑(이전 지판 퀴즈의 근음 표시 그대로)
      });
      cv.style.width = wpx + 'px';
      cv.style.height = 'auto';
    }
    // 누른 자리 → [줄, 실제 프렛] / 점 놓을 위치 — 다이어그램 칸 k(1~4) = 실제 프렛 k + (slotFret − 2), 너트 왼쪽 개방현 칸 = 0프렛(근음이 개방현일 때만)
    function diagPos(wrap, it, e) {
      const r = wrap.querySelector('canvas').getBoundingClientRect();
      const bx = (e.clientX - r.left) / r.width * VoicingCanvas.BASE_W, by = (e.clientY - r.top) / r.height * VoicingCanvas.BASE_H;
      const s = Math.round((by - QD.y0) / QD.sh) + 1, off = slotOf(it) - 2;
      let f;
      if (bx < QD.x0) { if (bx < QD.x0 - 70 || rootOf(it) > 0) return null; f = 0; }
      else { const k = Math.floor((bx - QD.x0) / QD.fw) + 1; if (k > VoicingCanvas.FRETS) return null; f = k + off; }
      return s < 1 || s > 6 ? null : [s, f];
    }
    function dotHtml(it, k, cls) {
      const p = sf(k), f = p[1], x = f === 0 ? QD.x0 - 35 : QD.x0 + (f - (slotOf(it) - 2) - 0.5) * QD.fw;
      return '<span class="n3q-dot ' + cls + (f === 0 ? ' is-open' : '') + '" style="left:' + x / VoicingCanvas.BASE_W * 100 + '%;top:' + (QD.y0 + (p[0] - 1) * QD.sh) / VoicingCanvas.BASE_H * 100 + '%;width:' + QD.dot * (f === 0 ? 1.05 : 1) / VoicingCanvas.BASE_W * 100 + '%"></span>';
    }
    function render(it, ui) {
      upgrade(it);
      const slot = '<div class="jq-board"><div class="n3q-wrap" id="n18q-wrap"><canvas class="n3q-cv"></canvas><div class="n3q-dots" id="n18q-dots"></div></div></div>';
      if (it.type === 'name') {
        ui.box.innerHTML = ui.infoCard('이 파워코드의', '이름', '은 무엇일까요?') + slot +
          '<div class="jq-cq-answer"><div class="ms-quiz-choices jq-cq-choices">' + it.choices.map(function (x) { return '<button type="button" class="ms-quiz-choice-card ms-quiz-choice-card--text" data-v="' + x + '">' + x + '</button>'; }).join('') + '</div></div>';
      } else {
        ui.box.innerHTML = ui.infoCard(it.name + ' 파워코드를', it.s + '번줄 근음 · ' + (it.three ? '세 음' : '두 음'), '으로 짚어주세요') + slot;
      }
      const maxW = it.type === 'name' ? QD_NAME_W : QD_W, wrap = $('n18q-wrap'), wpx = Math.min(ui.box.clientWidth || maxW, maxW);
      wrap.style.width = wpx + 'px';
      wrap.style.setProperty('--n3q-w', wpx + 'px');
      if (it.type === 'name') {
        drawDiag(wrap.querySelector('canvas'), it, it.ans, wpx, true);
        wrap.addEventListener('click', function () { if (!ui.judged()) chord(it.ans); });   // 다이어그램을 누르면 그 코드 소리
        ui.bindChoices(it.answer);
        return;
      }
      drawDiag(wrap.querySelector('canvas'), it, null, wpx, false, it.name);
      const sel = {};   // 줄 → 찍은 자리('줄-프렛'). 한 줄에는 점 하나(다른 프렛을 누르면 옮겨 감), 같은 자리를 다시 누르면 지움 — D3 점 찍기와 같음
      function dots() { $('n18q-dots').innerHTML = Object.keys(sel).map(function (s) { return dotHtml(it, sel[s], 'is-sel'); }).join(''); }
      wrap.addEventListener('click', function (e) {
        if (ui.judged()) return;
        const p = diagPos(wrap, it, e);
        if (!p) return;
        const k = p[0] + '-' + p[1];
        if (sel[p[0]] === k) delete sel[p[0]];
        else { sel[p[0]] = k; J.note(OPEN_MIDI[p[0] - 1] + p[1], J.audioT0(), 1.2, 0.5); }
        dots();
        ui.ready(Object.keys(sel).length > 0);
      });
      ui.submit(function () {
        const picked = Object.keys(sel).map(function (s) { return sel[s]; });
        const ok = picked.length === it.ans.length && picked.every(function (k) { return it.ans.indexOf(k) >= 0; });
        let h = picked.map(function (k) { return dotHtml(it, k, it.ans.indexOf(k) >= 0 ? 'is-ok' : 'is-ng'); }).join('');
        it.ans.forEach(function (k) { if (picked.indexOf(k) < 0) h += dotHtml(it, k, 'is-miss'); });
        $('n18q-dots').innerHTML = h;
        if (ok) chord(it.ans);
        ui.verdict(ok);
      });
    }

    return { make: make, one: one, pool: POOL, render: render, shape: shape, sf: sf, midiK: midiK, chord: chord };
  }

  function fill(env) {
    const K = window.JQuizKit, J = window.JourneyLesson, OPEN_MIDI = K.board.OPEN_MIDI;
    const chords = env.chords, paint = env.paint, nums = !!env.nums;
    const qz = K.api.state, cur = K.api.cur, qBtn = K.api.qBtn, verdict = K.api.verdict;
    function label(fing, sf) { return nums ? fing[sf[0] - 1] : ''; }   // 채점 뒤 점에 손가락 번호를 쓰는 노드만
    let fillSel = {};   // 줄(1~6) → 찍은 프렛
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
    // 퀴즈 다이어그램 — 강의와 같은 paint(코드 사전 그리기). given = 찍혀 보일 손가락 번호들(손가락 번호는 보임, 코드명은 숨김 — 정답이 보이지 않게).
    //  바레 막대는 같은 프렛에 점이 2개 이상 보일 때만 그려짐(voicing-canvas.js) — F 1번 손가락이 빠지면 막대도 안 보임
    // 빠진 점 — 손가락 단위로 빼고, 정답은 줄 단위(바레 손가락은 덮는 줄 전부 — F 1번 = 1·2번줄 1프렛 두 점, 사용자 지정)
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
    function paintQ(cv, chord, given, w, givenOpen) {   // givenOpen = 이미 보이는 개방현 줄(1~6). 생략하면(보기 그림·옛 저장 세션) 개방현 O는 전부 보임
      const hide = givenOpen ? chord.frets.map(function (f, s) { return f === 0 && givenOpen.indexOf(s + 1) < 0 ? s : -1; }).filter(function (s) { return s >= 0; }) : null;
      paint(cv, Object.assign({}, chord, { order: given }), given.length, nums, false, w, null, undefined, hide);
    }   // 손가락 번호 생략(사용자 지정 2026-11-16 — 강의와 같음)
    function diagCard(chord) { return '<canvas class="n3q-cv" data-chord="' + chord + '"></canvas>'; }
    function fillDots() {
      $('n3q-dots').innerHTML = keptHtml(cur()) + Object.keys(fillSel).map(function (s) { return dotHtml(+s, fillSel[s], 'is-sel'); }).join('');
    }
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
    // 정답 바레 막대 — 색은 정답 점과 같은 .is-ok, 모양은 voicing-canvas.js 바레(폭 = 점 지름, 첫 줄~끝 줄 + 양끝 반원). 첫 줄 점 크기(--bar-h0)에서 아래로 늘어남(style.css n3q-barre-grow)
    function barreHtml(c, n) {
      const sp = fingerSpan(c, n);
      return '<span class="n3q-dot is-ok n3q-barre" style="left:' + (QD.x0 + (c.frets[sp[0]] - 0.5) * QD.fw) / VoicingCanvas.BASE_W * 100 + '%;top:' + (QD.y0 + sp[0] * QD.sh - QD.dot / 2) / VoicingCanvas.BASE_H * 100 + '%;--bar-h0:' + QD.dot / VoicingCanvas.BASE_H * 100 + '%;width:' + QD.dot / VoicingCanvas.BASE_W * 100 + '%;height:' + ((sp[1] - sp[0]) * QD.sh + QD.dot) / VoicingCanvas.BASE_H * 100 + '%"></span>';
    }
    // 오답풀이 — 앞서 맞힌 점(본 문제·앞선 다시 풀기)은 정답색으로 남겨 두고 다시 누를 수 없게, 나머지 자리만 찍게 함(사용자 지정 2026-11-21 — CLAUDE.md 0-8 '틀린 그 지점에서 교정')
    function fillKept(it) {
      if (!(qz() && qz().phase === 'review' && it.kept)) return [];
      // 예외(사용자 지정 2026-12-12): 정답 자리를 전부 맞히고 엉뚱한 점까지 찍어 틀린 문제는 남길 점이 정답 전부라 찍을 자리가 없어 막힘 → 남긴 점을 비우고 처음부터 다시 전부 찍게 함(저장된 이어 풀기 세션도 화면을 띄울 때 적용)
      if (it.ans.every(function (k) { return it.kept.indexOf(k) >= 0; })) return [];
      return it.kept;
    }
    function keptStrings(it) { const o = {}; fillKept(it).forEach(function (k) { o[k.split('-')[0]] = true; }); return o; }
    function keptHtml(it) { const fing = chords()[it.chord].fing; return fillKept(it).map(function (k) { const sf = k.split('-'); return dotHtml(+sf[0], +sf[1], 'is-ok', label(fing, sf)); }).join(''); }
    function fillTap(e) {
      if (!qz() || qz().judged) return;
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
      const fing = chords()[it.chord].fing;
      let h = kept.map(function (k) { const sf = k.split('-'); return dotHtml(+sf[0], +sf[1], 'is-ok', label(fing, sf)); }).join('');
      picked.forEach(function (k) { const sf = k.split('-'), hit = it.ans.indexOf(k) >= 0; h += dotHtml(+sf[0], +sf[1], hit ? 'is-ok' : 'is-ng', hit ? label(fing, sf) : ''); });
      it.ans.forEach(function (k) { if (picked.indexOf(k) < 0 && kept.indexOf(k) < 0) { const sf = k.split('-'); h += dotHtml(+sf[0], +sf[1], 'is-miss', label(fing, sf)); } });
      $('n3q-dots').innerHTML = h;
      verdict(ok);
      if (ok) barreSettle(it);
    }
    // F 바레 — 정답이면 찍은 두 점(1·2번줄)이 바레 막대로 바뀜(사용자 지정: 제출 전엔 점만). 정답 점을 잠깐 보여 준 뒤 점 층에 정답색 막대를 얹고 그 줄의 점은 사라짐(캔버스 막대는 검정이라 다시 그리지 않음)
    const BARRE_SETTLE_MS = 500;
    function barreSettle(it) {
      const c = chords()[it.chord];
      const bf = c.order.filter(function (n) { const sp = fingerSpan(c, n); return it.given.indexOf(n) < 0 && sp[1] > sp[0]; });
      if (!bf.length) return;
      const strs = [];
      bf.forEach(function (n) { const sp = fingerSpan(c, n); for (let s = sp[0]; s <= sp[1]; s++) if (c.fing[s] === n) strs.push(s + 1); });
      const tok = qz();
      setTimeout(function () {
        const wrap = $('n3q-wrap');
        if (qz() !== tok || qz().quit || qz().over || cur() !== it || !wrap) return;   // 그 사이 다음 문제·이탈
        $('n3q-dots').querySelectorAll('.n3q-dot').forEach(function (el) { if (strs.indexOf(+el.dataset.s) >= 0) el.classList.add('is-gone'); });
        $('n3q-dots').insertAdjacentHTML('afterbegin', bf.map(function (n) { return barreHtml(c, n); }).join(''));   // 점보다 아래에 — 점이 사라진 뒤 막대가 첫 줄에서 아래로 늘어남
      }, BARRE_SETTLE_MS);
    }

    // 문제 화면 — 안내 카드 + 다이어그램. 고른 점·채점은 fillTap·fillJudge
    function render(it, box) {
      box.innerHTML = K.api.infoCard(it.chord + '코드의', '빠진 점을', '찍어주세요') +
        '<div class="jq-board"><div class="n3q-wrap" id="n3q-wrap">' + diagCard(it.chord) + '<div class="n3q-dots" id="n3q-dots"></div></div></div>';
      const w = Math.min(box.clientWidth, QD_W);
      $('n3q-wrap').style.width = w + 'px';
      $('n3q-wrap').style.setProperty('--n3q-w', w + 'px');
      paintQ(box.querySelector('.n3q-cv'), chords()[it.chord], it.given, w, it.givenOpen);
      $('n3q-wrap').addEventListener('click', fillTap);
      fillDots();   // 오답풀이면 앞서 맞힌 점을 정답색으로
    }
    return {
      render: render, mkFill: mkFill, pickFill: pickFill, fillMiss: fillMiss, paintQ: paintQ, diagCard: diagCard, fillTap: fillTap, fillDots: fillDots, fillJudge: fillJudge,
      dotHtml: dotHtml, fingerIdx: fingerIdx, fingerSpan: fingerSpan, QD: QD, QD_W: QD_W,
      reset: function () { fillSel = {}; }, count: function () { return Object.keys(fillSel).length; },
    };
  }

  window.JQuizTypes = { money: MONEY, strum: { html: strumHtml, set: strumSet, accMarks: strumAccMarks, place: strumPlace, ACC: ICON_ACC }, toneStr: toneStr, triadDeg: TRIAD_DEG, formula: formula, blocks: blocks, chords: chordTable, paint: drawChord, fill: fill, pick: pick, sound: sound, prog: prog, diatonic: diatonic, keys: KEYS, ear: ear, earPat: earPat, tone: tone, kind: kind, notes: notes, power: power, board: board, blanks: blanks, degrees: degrees, scales: SCALES };
})();
