// ───────────────────────────────────────────────────────────
// journey-quiz-types.js — 여정 퀴즈의 문제 유형(여러 노드가 같이 쓰는 것). 진행(피크·저장·오답풀이)은 journey-quiz-kit.js
//   점 찍기(fill): JQuizTypes.fill({ chords, paint, nums }) → 문제 만들기(mkFill·pickFill·fillMiss)와 화면(paintQ·diagCard·fillTap·fillDots·fillJudge)
//     chords() = 노드의 코드 표, paint = 노드의 코드 그리기, nums = 다이어그램에 손가락 번호를 보일지
//   코드 소리(sound): JQuizTypes.sound({ chords, midis, playQ }) → playChord·autoPlay·stop(하드컷)·gen. playQ를 안 주면 코드 소리
//   코드 맞추기(pick): JQuizTypes.pick({ chords, paint, paintQ, autoPlay, plain }) → mk(정답 코드들, 보기 풀 또는 함수)·render(it, box). plain = 스피커 없는 앞 노드 모양
//   코드진행(prog): JQuizTypes.prog({ chords, paint, playChord, fourBars }) → render(it, box). it.seq = 누를 순서, it.choices = 보기 코드. fourBars = 마디 4개·보기 4개 모양
//   다이어토닉 짝짓기·빈칸: JQuizTypes.diatonic({ keys: 'triad'|'seventh', blankType }) → mkPair·mkBlank·render·submit·retry·stop·owns. 표는 JQuizTypes.keys
//   주법 듣기(ear): JQuizTypes.ear({ pats, card, paint, chord }) → play(it)·render(it, box). it.pat = 들려줄 주법, it.choices = 보기 주법. 칸 그리기는 노드 강의의 것을 넘김
//   음 찾기(tone): JQuizTypes.tone({ chords, strOf, what }) → render(it, box). 3음·b7음
//   코드 종류↔도수(kind): JQuizTypes.kind({ formula }) → render(it, box)
//   음이름(notes): JQuizTypes.notes({ id }) → mkName(pc)·mkFind(pc)·render(it, box)·submit(it)
//   지판 고르기(board): JQuizTypes.board() → attach(view)·submit(it). 문제 = JQuizTypes.blanks(블럭, 수)·degrees(블럭, 도수). 스케일 표 = JQuizTypes.scales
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
      $('n3q-dots').innerHTML = keptHtml(cur()) + Object.keys(fillSel).map(function (s) { return dotHtml(+s, fillSel[s], ''); }).join('');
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
    // F 바레 — 정답이면 찍은 두 점(1·2번줄)이 바레 막대로 바뀜(사용자 지정: 제출 전엔 점만). 정답 점을 잠깐 보여 준 뒤 다이어그램을 손가락까지 다시 그리고(막대) 그 줄의 점은 사라짐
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
        const cv = wrap.querySelector('canvas');
        paintQ(cv, c, it.given.concat(bf), parseFloat(cv.style.width));
        $('n3q-dots').querySelectorAll('.n3q-dot').forEach(function (el) { if (strs.indexOf(+el.dataset.s) >= 0) el.classList.add('is-gone'); });
      }, BARRE_SETTLE_MS);
    }

    return {
      mkFill: mkFill, pickFill: pickFill, fillMiss: fillMiss, paintQ: paintQ, diagCard: diagCard, fillTap: fillTap, fillDots: fillDots, fillJudge: fillJudge,
      dotHtml: dotHtml, fingerIdx: fingerIdx, fingerSpan: fingerSpan, QD: QD, QD_W: QD_W,
      reset: function () { fillSel = {}; }, count: function () { return Object.keys(fillSel).length; },
    };
  }

  window.JQuizTypes = { fill: fill, pick: pick, sound: sound, prog: prog, diatonic: diatonic, keys: KEYS, ear: ear, earPat: earPat, tone: tone, kind: kind, notes: notes, board: board, blanks: blanks, degrees: degrees, scales: SCALES };
})();
