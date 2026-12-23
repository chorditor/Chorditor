// ───────────────────────────────────────────────────────────
// practice.js — 여정 반복 연습 화면(2026-12-23). journey-lesson.html?course=…&practice=<id> (지도 카드에서 들어옴)
//   공통 틀: 고르기(키·곡·폼) / 가운데 큰 악보·지판(넘치면 이 영역만 스크롤) / 아래 빠르기·재생·소리 켜고 끄기. 피크·진행도 없음
//   종류(KINDS)는 내용만 넘김: choices() · bpm(선택) · toggles · build(body, sel) → { play(bar, bpm), stop(), redraw() }
//   이탈(CLAUDE.md 0-2): X·뒤로가기·앱 전환·페이지 이동 모두 stopAll(하드컷). 돌아오면 멈춘 채, 재생 버튼으로 하던 마디부터
//   늦게 끝난 준비가 옛 선택을 다시 틀지 않게 세대 번호(seq)
// ───────────────────────────────────────────────────────────
(function () {
  'use strict';
  const J = window.JourneyLesson, QT = window.JQuizTypes, SONGS = window.JnySongs;
  function $(id) { return document.getElementById(id); }
  const q = new URLSearchParams(location.search);
  const ID = q.get('practice'), COURSE = q.get('course');
  const open = typeof jnyPracticeOpen === 'function' ? jnyPracticeOpen(ID, COURSE) : null;
  if (!open || !open.open) { location.replace('home.html'); return; }

  const SAVE_KEY = 'jnyPrac:' + ID;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) {}
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(saved)); } catch (e) {} }
  const chords = function () { return QT.chords(); };

  // ── 지금 코드 / 다음 코드 다이어그램 ──
  function diagHtml() {
    return '<div class="jpr-diags"><div class="jpr-diag jpr-diag--cur"><span class="jpr-diag-label">지금 코드</span><span class="jpr-diag-name" data-no-i18n></span><canvas></canvas></div>' +
      '<div class="jpr-diag jpr-diag--next"><span class="jpr-diag-label">다음 코드</span><span class="jpr-diag-name" data-no-i18n></span><canvas></canvas></div></div>';
  }
  function diagSet(body, cur, next, force) {
    [['.jpr-diag--cur', cur], ['.jpr-diag--next', next]].forEach(function (p) {
      const el = body.querySelector(p[0]), name = p[1] || '';
      if (!el || (!force && el.dataset.c === name)) return;
      el.dataset.c = name;
      el.querySelector('.jpr-diag-name').textContent = name;
      const c = chords()[name];
      if (c) QT.paint(el.querySelector('canvas'), c, c.order.length, true, false, 116);
    });
  }

  // ── 노래 — 작은 별(A·G·C키) / 생일 축하 노래·고요한 밤 ──
  const toggles = { melody: true, guitar: true, backing: true, demo: true };
  function songView(body, make, opt) {
    let bar = 0, first = opt.first;
    const cfg = {
      id: 'jpr-sc', layer: 'jpr-layer', chords: chords, beatMs: 0, unit: 0, grid: opt.pat ? 'jpr-sg' : null,
      melody: function () { return toggles.melody; }, guitar: function () { return toggles.guitar; },
      onChord: function (cur, next, m) { bar = m; diagSet(body, cur, next); },
    };
    let song = null;
    function draw(bpm) {
      opt.tempo(cfg, bpm);
      song = make(cfg);
    }
    draw(opt.bpm);
    body.innerHTML = '<div id="jpr-layer" class="is-on">' + song.html() + '</div>' + diagHtml() + (opt.pat ? QT.strum.html('jpr-sg') : '');
    function strum() {
      if (!opt.pat) return;
      const g = $('jpr-sg'), p = SONGS.PATS[opt.pat];
      QT.strum.set(g, p, true);
      g.dataset.bar = p.s.length * opt.cellMs(cfg);
      QT.strum.place(g);
    }
    strum();
    diagSet(body, first[0], first[1], true);
    body.querySelector('.n5-sc').addEventListener('click', function (e) { const b = e.target.closest('.n5-m'); if (b) play(+b.dataset.m); });
    return {
      play: function (m, bpm) { bar = m; draw(bpm); strum(); song.loop(m, 0); },
      stop: function () { if (song) song.stop(); },
      bar: function () { return bar; },
      redraw: function () { if (opt.pat) QT.strum.place($('jpr-sg')); },
    };
  }

  // ── 스케일 — 펜타 다섯 폼 / 펜타 리듬 / 크로메틱 / 크로메틱 리듬 ──
  //  한 바퀴를 마디 하나씩 미리 예약(반주 시계 기준, 반주를 끄면 오디오 시계). 치는 점 통통 + TAB 숫자 파랑. 칸 계산 = journey-rhythm.js
  const RHY = window.JnyRhythm, B = window.JQuizKit.board;
  const BACK_SCRIPTS = ['drum-sets.js', 'drum-samples.js', 'drum-audio.js', 'backing-track.js'];
  let backLoad = null;
  function loadBacking() {
    if (backLoad) return backLoad;
    backLoad = BACK_SCRIPTS.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (res, rej) {
          const el = document.createElement('script');
          el.src = src; el.onload = res; el.onerror = function () { rej(new Error(src)); };
          document.body.appendChild(el);
        });
      });
    }, Promise.resolve()).catch(function (e) { backLoad = null; console.error('[practice] 반주 불러오기 실패', e); });
    return backLoad;
  }
  function backStop() {
    if (typeof BackingTrack !== 'undefined') BackingTrack.stop();
    if (typeof DrumAudio !== 'undefined' && DrumAudio.stop) DrumAudio.stop();
  }
  function audioNow() { return Tone.getContext().rawContext.currentTime; }
  const OPEN_MIDI = B.OPEN_MIDI;

  // o = { block(고른 것) → [줄, 프렛, 음이름, 도수, 손가락] 낮은 음부터, penta: 되돌아오는 방식, sub(고른 것) 한 박 음 수(박 = BPM),
  //       board: 지판을 그림, tab: TAB을 그림, jam(고른 것) → { prog, key } | null, win(블럭) }
  function scaleView(body, sel, sel2, o) {
    const blk = o.block(sel), sub = o.sub(sel2), cyc = o.oneWay ? blk : RHY.cycle(blk, o.penta), jam = o.jam ? o.jam(sel) : null;
    const win = o.win ? o.win(blk) : (function () {
      const fr = blk.map(function (n) { return n[1]; }), lo = Math.min.apply(null, fr), hi = Math.max.apply(null, fr);
      return { lo: lo - 1, cols: hi - lo + 3, minF: lo, maxF: hi, fade: true };
    })();
    let gen = 0, page = 0, lit = null, barNo = 0;
    body.innerHTML = (jam ? '<div class="jpr-prog" data-no-i18n>' + jam.prog.map(function (c, i) { return '<span class="jpr-pc" data-i="' + i + '">' + c + '</span>'; }).join('') + '</div>' : '') +
      (o.board ? '<div class="jpr-board" id="jpr-board"></div>' : '') + (o.tab ? '<div class="n10s-tab jpr-tab" id="jpr-tab"></div>' : '');
    function width() { return Math.min(body.clientWidth || 320, 560); }
    function neck() { return $('jpr-neck'); }
    function drawBoard() {
      if (!o.board) return;
      const sz = B.fit(win, width(), 180);
      $('jpr-board').innerHTML = B.html('jpr-neck', win, sz.w, sz.h);
      blk.forEach(function (n) { neck().appendChild(B.note(win, n[0], n[1], n[4] || '', n[3] === 1 ? 'n15-root' : '')); });
      neck().addEventListener('click', function (e) {   // 점을 누르면 그 음
        const p = B.pos(neck(), win, e), el = p && dotOf(p[0], p[1]);
        if (!el) return;
        J.note(OPEN_MIDI[p[0] - 1] + p[1], J.audioT0(), 1.2, 0.5);
        pop(el);
      });
    }
    function drawTab() {
      if (!o.tab) return;
      lit = null;
      const ms = RHY.tabMeasures(cyc, sub, page), w = Math.min(width(), 440);
      $('jpr-tab').innerHTML = TabRender.svg(ms, { width: ms.length < RHY.perPage(sub) ? Math.round(w * 0.55) : w });
    }
    function dotOf(s, f) { const n = neck(); return n ? n.querySelector('.fb-note[data-k="' + s + '-' + f + '"]') : null; }
    function pop(el) {
      if (!el) return;
      el.classList.add('fb-note--playing');
      if (el.animate) el.animate([{ transform: 'translate(-50%, -50%) scale(1)' }, { transform: 'translate(-50%, -50%) scale(1.3)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: 300 });
      J.later(function () { el.classList.remove('fb-note--playing'); }, 220);
    }
    function tabOn(m, k) {
      const el = o.tab && $('jpr-tab');
      if (!el) return;
      const q = function (a, b) { return '.tab-n[data-m="' + a + '"][data-i="' + b + '"], .tab-pick[data-m="' + a + '"][data-k="' + b + '"]'; };
      if (lit) el.querySelectorAll(q(lit[0], lit[1])).forEach(function (x) { x.classList.remove('is-on'); });
      el.querySelectorAll(q(m, k)).forEach(function (x) { x.classList.add('is-on'); });
      lit = [m, k];
    }
    function progOn(i) { body.querySelectorAll('.jpr-pc').forEach(function (el) { el.classList.toggle('is-on', +el.dataset.i === i); }); }
    // 마디 하나 = 4×sub음. 다음 마디는 끝나기 0.4초 전에 예약
    function schedBar(g, i, t, bpm) {
      if (g !== gen) return;
      const n = 4 * sub, step = 60 / bpm / sub, dur = step * n, pp = RHY.perPage(sub), tb = i % RHY.bars(cyc.length, sub), m = tb % pp;
      const ms = function (at) { return Math.max(0, (at - audioNow()) * 1000); };
      J.later(function () {
        if (g !== gen) return;
        barNo = i;
        const pg = Math.floor(tb / pp);
        if (pg !== page) { page = pg; drawTab(); }
      }, Math.max(0, ms(t) - 40));
      for (let k = 0; k < n; k++) {
        const nt = cyc[(i * n + k) % cyc.length], at = t + k * step;
        if (toggles.demo) J.note(OPEN_MIDI[nt[0] - 1] + nt[1], at, step * 0.95, 0.1);
        J.later(function () {
          if (g !== gen) return;
          pop(dotOf(nt[0], nt[1]));
          tabOn(m, k);
          if (jam && toggles.backing && typeof BackingTrack !== 'undefined') { const c = BackingTrack.getCurrentChordIndex(); if (c >= 0) progOn(c % jam.prog.length); }
        }, ms(at));
      }
      J.later(function () { schedBar(g, i + 1, t + dur, bpm); }, Math.max(0, ms(t + dur) - 400));
    }
    drawBoard(); drawTab();
    return {
      ready: function () { return jam ? loadBacking() : null; },
      play: function (i, bpm) {
        const g = ++gen;
        barNo = i;
        page = Math.floor((i % RHY.bars(cyc.length, sub)) / RHY.perPage(sub));
        drawTab();
        const go = function (t0) { if (g === gen) schedBar(g, i, t0, bpm); };
        if (jam && toggles.backing && typeof BackingTrack !== 'undefined') {
          BackingTrack.start(function () { return { bpm: bpm, root: 0, level: jam.key }; }, 'basic').then(function (ok) {
            if (g !== gen) return;
            go(ok && BackingTrack.startTime ? BackingTrack.startTime() : audioNow() + 0.1);
          });
        } else go(audioNow() + 0.15);
      },
      stop: function () {
        gen++;
        backStop();
        progOn(-1);
        body.querySelectorAll('.fb-note--playing').forEach(function (el) { el.classList.remove('fb-note--playing'); });
        const el = o.tab && $('jpr-tab');
        if (el) el.querySelectorAll('.is-on').forEach(function (x) { x.classList.remove('is-on'); });
        lit = null;
      },
      bar: function () { return barNo; },
      redraw: function () { drawBoard(); drawTab(); },
      toggle: function () { return true; },   // 소리를 켜고 끄면 처음부터 다시 맞춰 시작
    };
  }
  const FORM_CHOICES = function () { return ['G', 'C', 'A', 'E', 'D'].map(function (k) { return { key: k, label: k + '폼', open: !!open.parts[k] }; }); };
  const RH_LABEL = { 2: '2연음', 3: '3연음', 4: '4연음' };
  const rhythms = function (list) { return list.map(function (n) { return { key: String(n), label: RH_LABEL[n], open: true }; }); };
  const penta = function (F) { return QT.scales.penta[F]; };
  const jamOf = function (F) { return RHY.JAM[F]; };
  const chromaWin = function () { return { lo: 4, cols: 6, minF: 5, maxF: 8, fade: true }; };
  const SCALE_TOGGLES = [{ key: 'backing', label: '반주' }, { key: 'demo', label: '시범' }];

  const STAR_LABEL = { A: 'A키', G: 'G키', C: 'C키' };
  const KINDS = {
    star: {
      title: '작은 별',
      choices: function () { return ['A', 'G', 'C'].map(function (k) { return { key: k, label: STAR_LABEL[k], open: !!open.parts[k] }; }); },
      bpm: function () { return { min: 40, max: 140, def: 70 }; },
      toggles: [{ key: 'melody', label: '멜로디' }, { key: 'guitar', label: '기타' }],
      build: function (body, key, bpm) {
        const bars = SONGS.starBars(key);
        return songView(body, function (cfg) { cfg.key = key; return SONGS.star(cfg); }, {
          bpm: bpm, first: [bars[0][0], bars[1][0]], tempo: function (cfg, v) { cfg.beatMs = 60000 / v; },
        });
      },
    },
    songs: {
      title: '노래 연습',
      choices: function () { return [{ key: 'bday', label: '생일 축하 노래', open: true }, { key: 'night', label: '고요한 밤', open: true }]; },
      bpm: function (sel) { return sel === 'night' ? { min: 20, max: 60, def: 30 } : { min: 40, max: 140, def: 70 }; },
      toggles: [{ key: 'melody', label: '멜로디' }, { key: 'guitar', label: '기타' }],
      build: function (body, sel, bpm) {
        const night = sel === 'night';
        return songView(body, function (cfg) { return night ? SONGS.night(cfg) : SONGS.bday(cfg); }, {
          bpm: bpm, pat: night ? 's12L' : 'w6', first: night ? ['C', 'G'] : ['G', 'D'],
          tempo: function (cfg, v) { cfg.unit = night ? 60000 / v / 3 : 60000 / v; },
          cellMs: function (cfg) { return cfg.unit / 2; },
        });
      },
    },
    penta: {
      title: '펜타 연습',
      choices: FORM_CHOICES,
      bpm: function () { return { min: 40, max: 140, def: 80 }; },
      toggles: SCALE_TOGGLES,
      build: function (body, sel) { return scaleView(body, sel, null, { block: penta, penta: true, sub: function () { return 2; }, board: true, tab: false, jam: jamOf }); },
    },
    'penta-rhythm': {
      title: '펜타 리듬',
      choices: function () { return ['G', 'C', 'A', 'E', 'D'].map(function (k) { return { key: k, label: k + '폼', open: true }; }); },
      subs: rhythms([2, 4]),
      bpm: function () { return { min: 40, max: 140, def: 70 }; },
      toggles: SCALE_TOGGLES,
      build: function (body, sel, bpm, sel2) { return scaleView(body, sel, sel2, { block: penta, penta: true, sub: Number, board: true, tab: true, jam: function () { return { prog: RHY.JAM.G.prog, key: 'jny-penta' }; } }); },
    },
    chroma: {
      title: '크로메틱',
      choices: function () { return []; },
      bpm: function () { return { min: 40, max: 140, def: 70 }; },
      toggles: [{ key: 'demo', label: '시범' }],
      // 한 박에 한 음(강의와 같음) — 1번줄부터 6번줄까지 줄마다 5·6·7·8, 거꾸로 돌아오지 않고 다시 1번줄부터(사용자 지정 2026-11-24)
      build: function (body, sel) {
        return scaleView(body, sel, null, { block: function () { return RHY.CHROMA; }, penta: false, sub: function () { return 1; }, oneWay: true, board: true, tab: true, win: chromaWin });
      },
    },
    'chroma-rhythm': {
      title: '크로메틱 리듬',
      choices: function () { return []; },
      subs: rhythms([2, 3, 4]),
      bpm: function () { return { min: 40, max: 140, def: 70 }; },
      toggles: SCALE_TOGGLES,
      build: function (body, sel, bpm, sel2) { return scaleView(body, sel, sel2, { block: function () { return RHY.CHROMA; }, penta: false, sub: Number, board: false, tab: true, jam: function () { return { prog: [], key: 'jny-chroma' }; } }); },
    },
  };
  const kind = KINDS[ID];
  if (!kind) { location.replace('home.html'); return; }

  // ── 틀 ──
  const shell = document.querySelector('.app-shell');
  document.querySelector('.combo-stage').hidden = true;
  const bar = document.querySelector('.jl-topbar');
  if (bar) bar.classList.add('is-lec');   // 피크 개수 숨김(이 화면은 피크를 쓰지 않음)
  const main = document.createElement('main');
  main.className = 'cd-main jpr-main';
  main.innerHTML = '<header class="cd-head"><div class="cd-title">' + kind.title + '</div><div class="jpr-chips" id="jpr-chips"></div><div class="jpr-chips jpr-chips--sub" id="jpr-subs"></div></header>' +
    '<div class="jpr-body" id="jpr-body"></div>' +
    '<div class="jpr-panel"><div class="jpr-row"><div class="jpr-bpm"><span class="jpr-bpm-val" id="jpr-bpm">0</span><span class="jpr-bpm-lbl">BPM</span></div>' +
    '<button type="button" class="play-btn" id="jpr-play" data-sfx="none" aria-label="재생"><i class="jpr-ico"></i></button></div>' +
    '<div class="bpm-slider-row"><button type="button" class="bpm-nudge-btn" id="jpr-minus" aria-label="BPM 1 내리기">−</button>' +
    '<input class="bpm-slider bpm-slider--inline" id="jpr-slider" type="range" step="1" aria-label="목표 BPM"><button type="button" class="bpm-nudge-btn" id="jpr-plus" aria-label="BPM 1 올리기">+</button></div>' +
    '<div class="jpr-toggles" id="jpr-toggles"></div></div>';
  shell.appendChild(main);

  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  const choices = kind.choices(), subs = kind.subs || [];
  const firstOpen = choices.filter(function (c) { return c.open; })[0];
  let sel = choices.some(function (c) { return c.key === saved.sel && c.open; }) ? saved.sel : firstOpen ? firstOpen.key : ID;
  let sel2 = subs.some(function (c) { return c.key === saved.sel2; }) ? saved.sel2 : subs.length ? subs[0].key : '';
  let view = null, seq = 0, playing = false, bpm = 70, restartT = null, fromBar = 0;

  function range() { return kind.bpm(sel); }
  function savedBpm() {
    const r = range(), v = (saved.bpm || {})[sel];
    return v >= r.min && v <= r.max ? v : r.def;
  }
  function showBpm() {
    const r = range(), s = $('jpr-slider');
    s.min = r.min; s.max = r.max; s.value = bpm;
    s.style.setProperty('--pct', ((bpm - r.min) / (r.max - r.min) * 100) + '%');
    $('jpr-bpm').textContent = bpm;
  }
  function showPlay() {
    const b = $('jpr-play');
    b.querySelector('.jpr-ico').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    b.setAttribute('aria-label', playing ? '일시정지' : '재생');
  }
  // 모든 소리·예약을 즉시 끊음(하드컷). 여러 번 불러도 안전
  function hardCut() {
    if (view) view.stop();
    if (typeof GuitarAudio !== 'undefined') { GuitarAudio.panic(); GuitarAudio.resetPiano(); }
  }
  function stopAll() {
    seq++;
    clearTimeout(restartT);
    if (playing && view) fromBar = view.bar();
    playing = false;
    hardCut();
    showPlay();
  }
  async function audioReady() {
    if (typeof GuitarAudio === 'undefined') return;
    try {
      await GuitarAudio.resume();
      await GuitarAudio.ready();
      GuitarAudio.warmupPiano();
      await GuitarAudio.pianoReady();
    } catch (e) {}
  }
  // m번째 마디부터. 이미 재생 중이면 끊고 다시
  async function play(m) {
    const token = ++seq;
    clearTimeout(restartT);
    playing = true;
    fromBar = m;
    showPlay();
    hardCut();
    await audioReady();
    if (view.ready) await view.ready();
    if (token !== seq) return;   // 기다리는 사이 멈춤·선택 변경·이탈·다른 마디
    J.syncLead();
    view.play(m, bpm);
  }
  function buildView() {
    view = kind.build($('jpr-body'), sel, bpm, sel2);
    $('jpr-body').scrollTop = 0;
  }
  function drawChips() {
    $('jpr-chips').innerHTML = choices.map(function (c) {
      return '<button type="button" class="prog-filter-chip' + (c.key === sel ? ' prog-filter-chip--active' : '') + '" data-k="' + c.key + '"' + (c.open ? '' : ' disabled') + '>' + c.label + '</button>';
    }).join('');
  }
  function drawSubs() {
    $('jpr-subs').innerHTML = subs.map(function (c) {
      return '<button type="button" class="prog-filter-chip' + (c.key === sel2 ? ' prog-filter-chip--active' : '') + '" data-k="' + c.key + '">' + c.label + '</button>';
    }).join('');
  }
  function drawToggles() {
    $('jpr-toggles').innerHTML = kind.toggles.map(function (t) {
      return '<button type="button" class="prog-filter-chip' + (toggles[t.key] ? ' prog-filter-chip--active' : '') + '" data-k="' + t.key + '" aria-pressed="' + !!toggles[t.key] + '">' + t.label + '</button>';
    }).join('');
  }
  function setBpm(v) {
    const r = range();
    bpm = Math.max(r.min, Math.min(r.max, v));
    saved.bpm = saved.bpm || {};
    saved.bpm[sel] = bpm;
    save();
    showBpm();
    if (!playing) return;
    clearTimeout(restartT);
    restartT = setTimeout(function () { play(view.bar()); }, 300);   // 연달아 바꾸면 마지막 값으로 한 번만, 치던 마디부터
  }

  $('jpr-chips').addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b || b.disabled || b.dataset.k === sel) return;
    const was = playing;
    stopAll();
    sel = b.dataset.k;
    saved.sel = sel; save();
    bpm = savedBpm(); fromBar = 0;
    drawChips(); showBpm(); buildView();
    if (was) play(0);
  });
  $('jpr-subs').addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b || b.dataset.k === sel2) return;
    const was = playing;
    stopAll();
    sel2 = b.dataset.k;
    saved.sel2 = sel2; save();
    fromBar = 0;
    drawSubs(); buildView();
    if (was) play(0);
  });
  $('jpr-toggles').addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    toggles[k] = !toggles[k];
    drawToggles();
    if (view.toggle) { if (playing) play(0); return; }   // 스케일 연습 — 반주·시범은 처음부터 맞춰 다시
    if (toggles[k] || typeof GuitarAudio === 'undefined') return;
    if (k === 'guitar') GuitarAudio.panic(); else if (k === 'melody') GuitarAudio.resetPiano();   // 끈 소리는 바로 끊음
  });
  $('jpr-play').addEventListener('click', function () { if (playing) stopAll(); else play(fromBar); });
  $('jpr-slider').addEventListener('input', function (e) { setBpm(+e.target.value); });
  $('jpr-minus').addEventListener('click', function () { setBpm(bpm - 1); });
  $('jpr-plus').addEventListener('click', function () { setBpm(bpm + 1); });

  function leave() { stopAll(); J.goHome(); }
  J.setQuizBack(leave);
  window.addEventListener('pagehide', stopAll);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopAll(); });
  let rt = null;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (view) view.redraw(); }, 150); });

  bpm = savedBpm();
  drawChips(); drawSubs(); drawToggles(); showBpm(); showPlay(); buildView();
})();
