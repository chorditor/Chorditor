// ───────────────────────────────────────────────────────────
// journey-songs.js — 여정의 노래(작은 별 A·G·C키, 생일 축하 노래, 고요한 밤). 강의(노드 5·6·8·10)와 반복 연습이 같이 씀 (2026-12-23 강의 파일에서 옮김)
//   곡 데이터·악보·재생만 담당. 문구·다이어그램·주법 칸 같은 화면은 쓰는 쪽 몫.
//   시계·예약·소리는 강의 엔진 것(window.JourneyLesson의 later·now·leadMs·piano)과 journey-strum.js를 그대로 씀
//   JnySongs.star(cfg) / JnySongs.bday(cfg) / JnySongs.night(cfg) → { html(), bind(), loop(startBar, ready), stop(), clear(), jump(m), live(), mark(b) }
//     cfg = { id: 악보 요소 id, layer: 마디 터치 뒤 다시 틀어도 되는지 보는 요소 id(.is-on), chords(): 코드 표 }
//     bday·night는 grid: 재생 위치선을 그릴 주법 칸 id(없으면 안 그림), unit: 박 위치 한 칸 ms(빠르기 바꿀 때)
//     star는 key: 'A' | 'G' | 'C', beatMs(빠르기 바꿀 때)
//     연습 화면용(없으면 그대로): melody()·guitar() 거짓이면 그 소리를 내지 않음 / onChord(지금 코드, 다음 코드, 마디)
//   불러오는 순서: journey-strum.js 뒤, 노드 파일 앞
// ───────────────────────────────────────────────────────────
window.JnySongs = (function () {
  'use strict';
  function J() { return window.JourneyLesson; }
  const S = window.JnyStrum;
  function $(id) { return document.getElementById(id); }
  function q(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function setCls(els, c, on) { els.forEach(function (el) { el.classList.toggle(c, on); }); }
  function later(fn, ms) { return J().later(fn, ms); }
  function sweepLater(gridId) { S.sweepLater(gridId, +$(gridId).dataset.bar); }

  const SONG_GUITAR_TRIM = 0.3, SONG_PIANO_GAIN = 1.4;   // 리하모니 강의 작은별과 같은 값(멜로디가 기타에 묻히지 않게)
  const ICON_ACC = window.JQuizTypes.strum.ACC;
  const Q70 = 60000 / 70, DQ50 = 60000 / 50;   // 3/4·4/4의 박(4분음표, 70bpm) / 6/8의 박(점4분음표 = 세 칸, 50bpm)
  const E30 = 60000 / 30 / 3;   // 고요한 밤 빠르기 — 6/8 점4분음표 30bpm의 8분음표(약 667ms, 2026-11-21 40 → 30bpm). 헛 스트로크 주법 시연(s12L)도 이 빠르기(사용자 지정 2026-11-21)
  const TUNE_PATS = Object.assign({
    s12L: { s: 'D--UDUD--UDU', acc: [0, 6], mid: [6], g: 6, cell: E30 / 2 },   // 강의 시연·고요한 밤 — s12와 같은 주법, 노래 빠르기(퀴즈는 s12 그대로)
  }, S.PATS);


  // ── 작은 별 — 12마디(한 마디 = 4박, 코드 칸 = 2박씩 둘). 사용자 지정 코드 진행·가사. 멜로디는 A키(A3 = 57부터) 기준이고 다른 키는 옮김 ──
  //  4비트 다운 스트로크(강박 = 마디 첫 박 + 코드가 바뀌는 박) + 피아노 멜로디 + 가사·코드 칸 강조. 끝 마디 다음은 1마디, 마디 터치 = 그 마디부터
  const STAR_A = [['A', 'A'], ['D', 'A'], ['D', 'A'], ['E', 'A'], ['A', 'D'], ['A', 'E'], ['A', 'D'], ['A', 'E'], ['A', 'A'], ['D', 'A'], ['D', 'A'], ['E', 'A']];
  const STAR_KEYS = { A: { map: { A: 'A', D: 'D', E: 'E' }, shift: 0 }, G: { map: { A: 'G', D: 'C', E: 'D' }, shift: -2 }, C: { map: { A: 'C', D: 'F', E: 'G' }, shift: 3 } };
  const STAR_BPM = 70;
  const LY1 = ['반짝반짝', '작은 별', '아름답게', '비치네'], LY2 = ['동쪽 하늘', '에서도', '서쪽 하늘', '에서도'];
  const STAR_LY = LY1.concat(LY2, LY1);
  const M1 = [[57, 1], [57, 1], [64, 1], [64, 1]], M2 = [[66, 1], [66, 1], [64, 2]], M3 = [[62, 1], [62, 1], [61, 1], [61, 1]], M4 = [[59, 1], [59, 1], [57, 2]];
  const M5 = [[64, 1], [64, 1], [62, 1], [62, 1]], M6 = [[61, 1], [61, 1], [59, 2]];
  const STAR_MEL = [M1, M2, M3, M4, M5, M6, M5, M6, M1, M2, M3, M4];   // 마디별 [MIDI(A키), 박 수] — 가사 한 글자 = 한 음
  function starBars(key) { return STAR_A.map(function (bar) { return bar.map(function (c) { return STAR_KEYS[key].map[c]; }); }); }

  function star(cfg) {
    const CH = starBars(cfg.key), shift = STAR_KEYS[cfg.key].shift, BEATS = CH.length * 4;
    const NOTES = [];   // { midi, beat(곡 처음부터), len } — 가사 글자 순번과 같은 순서
    STAR_MEL.forEach(function (bar, m) { let b = m * 4; bar.forEach(function (nt) { NOTES.push({ midi: nt[0] + shift, beat: b, len: nt[1] }); b += nt[1]; }); });
    function beat() { return cfg.beatMs || 60000 / STAR_BPM; }
    function chordAt(b) { return CH[Math.floor(b / 4)][b % 4 < 2 ? 0 : 1]; }
    // 악보 — 한 줄 4마디씩 3줄(사용자 표기 그대로). 마디 하나 = 버튼. 코드는 칸(2박) 시작 위치, 가사는 마디 시작에 왼쪽 정렬
    function html() {
      let h = '<div class="n5-sc" id="' + cfg.id + '" data-sfx="none">', si = 0;   // data-sfx: 마디 터치에 앱 공통 버튼 효과음(pop)을 내지 않음(사용자 지정 — shared.js _sfxKind)
      for (let r = 0; r < 3; r++) {
        h += '<div class="lec6-row"><i class="lec6-ln"></i><i class="lec6-bar is-end is-l"></i><i class="lec6-bar is-end is-r"></i>';
        for (let k = 1; k < 4; k++) h += '<i class="lec6-bar n5-mb" style="--k:' + k + '"></i>';
        for (let k = 0; k < 4; k++) {
          const m = r * 4 + k;
          h += '<button type="button" class="n5-m" data-m="' + m + '" style="--k:' + k + '">' +
            CH[m].map(function (id, j) { return '<span class="n5-ch" data-s="' + (m * 2 + j) + '">' + id + '</span>'; }).join('') +
            '<span class="n5-ly">' + STAR_LY[m].split('').map(function (ch) { return ch === ' ' ? ' ' : '<span class="lec-syl" data-i="' + (si++) + '">' + (typeof I18N !== 'undefined' ? I18N.syl('mid', si - 15, ch) : ch) + '</span>'; }).join('') + '</span></button>';
        }
        h += '</div>';
      }
      return h + '</div>';
    }
    function mark(b) {   // 지금 박 b의 코드 칸 파랑 + 가사(부른 글자 진하게, 지금 글자 파랑)
      const slot = Math.floor(b / 2);
      if (cfg.onChord) {
        const cur = chordAt(b);
        let next = cur;
        for (let k = 1; k < BEATS && next === cur; k++) next = chordAt((b + k) % BEATS);
        cfg.onChord(cur, next, Math.floor(b / 4));
      }
      q('#' + cfg.id + ' .n5-ch').forEach(function (el) { el.classList.toggle('is-hot', +el.dataset.s === slot); });
      q('#' + cfg.id + ' .lec-syl').forEach(function (el) {
        const nt = NOTES[+el.dataset.i];
        el.classList.toggle('is-on', nt.beat <= b && b < nt.beat + nt.len);
        el.classList.toggle('is-sung', nt.beat + nt.len <= b);
      });
    }
    function clear() {
      setCls(q('#' + cfg.id + ' .n5-ch'), 'is-hot', false);
      setCls(q('#' + cfg.id + ' .lec-syl'), 'is-on', false);
      setCls(q('#' + cfg.id + ' .lec-syl'), 'is-sung', false);
    }
    let gen = 0, tickAt = 0;
    function live() { return tickAt && J().now() - tickAt < 2 * beat(); }   // 재생이 돌고 있는 칸에서만 마디 터치가 먹음("다음"이 타이머를 지우면 멈춤)
    function loop(startBar, ready) {
      if (J().skipping()) return Promise.resolve();
      const g = ++gen, alive = function () { return g === gen; }, ms = beat();
      if (typeof J().songMix === 'function') J().songMix(SONG_GUITAR_TRIM, SONG_PIANO_GAIN);
      clear();
      const start = startBar * 4, at = function (n) { return cfg.chords()[chordAt((start + n) % BEATS)]; };
      return S.loop(ms, function (n) {
        const b = (start + n) % BEATS, id = chordAt(b);
        // 강박 = 마디 첫 박 + 코드가 바뀌는 박(마디 안에서 3박째에 코드가 바뀌면 강약강약, 한 마디가 한 코드면 강약약약 — 사용자 지정 2026-11-15).
        //  법칙이 아니라 이 반주의 선택: 일반적으로 코드가 바뀔 때 강박으로 전환을 확실히 하지만 때에 따라 약박·업 스트로크도 씀(D5 강의 7번 칸에서 안내)
        const strong = b % 4 === 0 || chordAt(b) !== chordAt(b - 1);
        const toNext = b % 4 === 0 && chordAt(b + 2) !== id ? 2 : 4 - b % 4;   // 다음 강박까지 박 수(코드가 바뀌는 3박째 강박 또는 다음 마디 첫 박) — 그때까지 울림
        if (!cfg.guitar || cfg.guitar()) S.play(strong ? ['all', 'acc', toNext * ms] : ['w4', 'weak', 0], at, n, ms);
        if (!cfg.melody || cfg.melody()) NOTES.forEach(function (nt) { if (nt.beat === b) J().piano(nt.midi, J().audioT0(), nt.len * ms / 1000 * 0.95); });
        later(function () { if (alive()) mark(b); }, J().leadMs());
        tickAt = J().now();
      }, ready, null, alive);
    }
    function stop() { gen++; tickAt = 0; clear(); }   // 재생을 멈춤(이후 예약 무시)
    // 마디 터치 — 울리고 있는 소리(기타·피아노, 예약된 음 포함)를 전부 즉시 끊고(사용자 지정) 그 마디부터 다시.
    //  하드컷은 샘플러를 새로 만들므로 준비가 끝난 뒤 시작. 기다리는 사이 칸이 바뀌었거나 다른 마디를 또 눌렀으면 시작하지 않음
    function jump(m) {
      stop();
      const g = gen;
      if (typeof GuitarAudio === 'undefined') return;
      GuitarAudio.panic(); GuitarAudio.resetPiano();
      Promise.all([GuitarAudio.ready(), GuitarAudio.pianoReady()]).then(function () {
        if (g !== gen || J().skipping() || !$(cfg.layer).classList.contains('is-on')) return;
        loop(m, 0);
      });
    }
    function bind() { $(cfg.id).addEventListener('click', function (e) { const bt = e.target.closest('.n5-m'); if (bt && live()) jump(+bt.dataset.m); }); }
    return { html: html, mark: mark, clear: clear, loop: loop, stop: stop, jump: jump, live: live, bind: bind, barTicks: 4, lead: 0 };
  }

  // ── 노래 반주(2026-11-21 사용자 지정) — 생일 축하 노래(3/4, P1)·고요한 밤(6/8, P2) 공용. 악보 표기·가사 나눔은 사용자 표기 그대로.
  //  재생 = 피아노 멜로디 + 이 노드 주법(strokeOf 그대로). 마디 중간에 코드가 바뀌는 칸이 주법상 강세가 아니면 예외로 강세 + 악보 그 코드 위에 강세 기호(사용자 지정).
  //  D5 작은 별과 같이 다음으로 넘어갈 때까지 반복, 마디 터치 = 그 마디부터(안내 문구 없음 — 사용자 지정). 못갖춘마디(박 위치 음수)는 1마디부터 틀 때만 앞에, 반복 땐 마지막 마디 끝에
  //  cfg: id(악보) · song(외국어 가사 이름 — locales/<언어>/journey.js) · layer · grid(주법 칸) · pat(주법) · unit(박 위치 한 칸 ms — 주법 한 칸 = unit/2) · U(마디당 unit 수) · ch(마디별 unit마다 코드, '-' = 앞 코드) · ly(마디별 가사, [왼쪽, 오른쪽] = 양 끝) · notes(글자별 { beat, len, parts: [[MIDI, 박 위치, 길이]] })
  function lyHtml(song, txt, cls, start) {   // 가사 한 덩어리 — 글자마다 순번(data-i). 외국어는 순번의 음절로 바꿈(띄어쓰기는 음절에 들어 있어 한국어 빈칸은 뺌)
    let si = start;
    const tr = typeof I18N !== 'undefined' && !!(I18N.data.lyrics && I18N.data.lyrics[song]);
    return '<span class="n5-ly' + (cls ? ' ' + cls : '') + '">' + txt.split('').map(function (ch) { return ch === ' ' ? (tr ? '' : ' ') : '<span class="lec-syl" data-i="' + (si++) + '">' + (tr ? I18N.syl(song, si - 1, ch) : ch) + '</span>'; }).join('') + '</span>';
  }
  function tune(cfg) {
    const p = TUNE_PATS[cfg.pat], CPU = 2, cell = cfg.unit / CPU, BAR = cfg.U * CPU, TOTAL = cfg.ch.length * cfg.U;   // CPU = unit 하나에 주법 칸 2개
    const minBeat = Math.min(0, Math.min.apply(null, cfg.notes.map(function (n) { return n.beat; })));
    function chordAt(m, u) { const b = cfg.ch[m]; for (let k = u; k >= 0; k--) if (b[k] !== '-') return k; return 0; }   // 그 unit에 울리는 코드가 적힌 자리
    function exAcc(u) { return u > 0 && p.acc.indexOf(u * CPU) < 0; }   // 마디 중간 코드 전환인데 주법상 강세 칸이 아님 → 예외 강세
    function html() {   // 악보 — D5 scoreHtml과 같은 마크업(마디 = 버튼). 코드 이름은 그 unit 위치(마디 폭의 1/U씩)
      let h = '<div class="n5-sc n10-sc" id="' + cfg.id + '" data-sfx="none" data-no-i18n>', si = 0;   // data-sfx: 마디 터치에 앱 공통 버튼 효과음을 내지 않음(D5와 같음) / data-no-i18n: 음절 하나씩 찾는 작은 별 가사 번역(.lec-syl)이 이 노래의 같은 글자('아')에 섞이지 않게(외국어 가사는 lyHtml이 순번으로 넣음)
      for (let r = 0; r < cfg.ch.length / 4; r++) {
        h += '<div class="lec6-row"><i class="lec6-ln"></i><i class="lec6-bar is-end is-l"></i><i class="lec6-bar is-end is-r"></i>';
        for (let k = 1; k < 4; k++) h += '<i class="lec6-bar n5-mb" style="--k:' + k + '"></i>';
        for (let k = 0; k < 4; k++) {
          const m = r * 4 + k, ly = cfg.ly[m];
          h += '<button type="button" class="n5-m" data-m="' + m + '" style="--k:' + k + '">' +
            cfg.ch[m].map(function (id, u) {
              if (id === '-') return '';
              const pos = 'left:calc(' + u + ' * 100% / ' + cfg.U + ' + 4px)';
              return (exAcc(u) ? '<span class="n10-acc" style="' + pos + '">' + ICON_ACC + '</span>' : '') + '<span class="n5-ch" data-s="' + (m * cfg.U + u) + '" style="' + pos + '">' + id + '</span>';
            }).join('');
          if (typeof ly === 'string') { h += lyHtml(cfg.song, ly, '', si); si += ly.replace(/ /g, '').length; }
          else { h += lyHtml(cfg.song, ly[0], '', si); si += ly[0].length; h += lyHtml(cfg.song, ly[1], 'n10-lyr', si); si += ly[1].length; }
          h += '</button>';
        }
        h += '</div>';
      }
      return h + '</div>';
    }
    function codeAt(u) { const t = ((u % TOTAL) + TOTAL) % TOTAL, m = Math.floor(t / cfg.U); return cfg.ch[m][chordAt(m, t % cfg.U)]; }
    function mark(b) {   // 박 위치 b의 코드 칸 파랑(그 코드가 울리는 동안) + 가사(부른 글자 진하게, 지금 글자 파랑). 다음 회 못갖춘마디부터는 가사를 새 회로
      if (b >= 0 && cfg.onChord) {
        const u = Math.floor(b), cur = codeAt(u);
        let next = cur;
        for (let k = 1; k < TOTAL && next === cur; k++) next = codeAt(u + k);
        cfg.onChord(cur, next, Math.floor((u % TOTAL) / cfg.U));
      }
      if (b >= 0) {
        const m = Math.floor(b / cfg.U), slot = m * cfg.U + chordAt(m, Math.floor(b % cfg.U));
        q('#' + cfg.id + ' .n5-ch').forEach(function (el) { el.classList.toggle('is-hot', +el.dataset.s === slot); });
      }
      const eb = b >= TOTAL + minBeat ? b - TOTAL : b;
      q('#' + cfg.id + ' .lec-syl').forEach(function (el) {
        const nt = cfg.notes[+el.dataset.i];
        el.classList.toggle('is-on', nt.beat <= eb && eb < nt.beat + nt.len);
        el.classList.toggle('is-sung', nt.beat + nt.len <= eb);
      });
    }
    function clear() { q('#' + cfg.id + ' .n5-ch, #' + cfg.id + ' .lec-syl').forEach(function (el) { el.classList.remove('is-hot', 'is-on', 'is-sung'); }); }
    function pianoAt(b, wrap) { if (cfg.melody && !cfg.melody()) return; cfg.notes.forEach(function (nt) { nt.parts.forEach(function (pt) { if ((wrap ? (pt[1] + TOTAL) % TOTAL : pt[1]) === b) J().piano(pt[0], J().audioT0(), pt[2] * cfg.unit / 1000 * 0.95); }); }); }
    // 재생 — D5 songLoop와 같은 구조(시계 보정·세대 번호·J().later). startBar부터, ready = 이만큼 칸을 치면 다음 문구로(재생은 계속)
    let gen = 0, tickAt = 0;
    function live() { return tickAt && J().now() - tickAt < 4 * cell; }   // 재생이 돌고 있는 칸에서만 마디 터치가 먹음
    function loop(startBar, ready) {
      if (J().skipping()) return Promise.resolve();
      const g = ++gen, alive = function () { return g === gen; };
      const lead = startBar === 0 ? -minBeat * CPU : 0;   // 1마디부터면 못갖춘마디 칸 먼저
      if (typeof J().songMix === 'function') J().songMix(SONG_GUITAR_TRIM, SONG_PIANO_GAIN);
      clear();
      const chAt = function (x) { x %= TOTAL * CPU; const m = Math.floor(x / BAR); return cfg.chords()[cfg.ch[m][chordAt(m, Math.floor(x % BAR / CPU))]]; };   // 칸 번호 → 코드
      return S.loop(cell, function (n) {
        const t = n - lead;
        let b;
        if (t < 0) { b = t / CPU; pianoAt(b, false); }   // 못갖춘마디 — 멜로디만
        else {
          const ct = (startBar * BAR + t) % (TOTAL * CPU), m = Math.floor(ct / BAR), i = ct % BAR, u = Math.floor(i / CPU);
          b = ct / CPU;
          let st = !cfg.guitar || cfg.guitar() ? S.strokeOf(p, i, true) : null;
          if (st && i % CPU === 0 && cfg.ch[m][u] !== '-' && exAcc(u)) st = ['all', 'acc', (BAR - i) * cell];   // 예외 강세(다음 마디 첫 칸까지 울림)
          S.play(st, chAt, ct, cell);
          if (i === 0 && cfg.grid) sweepLater(cfg.grid);
          pianoAt(b, true);   // 못갖춘마디 음은 반복 땐 마지막 마디 끝에
        }
        later(function () { if (alive()) mark(b); }, J().leadMs());
        tickAt = J().now();
      }, ready, null, alive);
    }
    function stop() { gen++; tickAt = 0; clear(); }
    // 마디 터치 — 울리는 소리(기타·피아노, 예약된 음 포함)를 즉시 끊고 그 마디부터 다시(D5 songJump 그대로). 준비가 끝난 뒤 시작, 그사이 칸이 바뀌었거나 또 눌렀으면 시작하지 않음
    function jump(m) {
      stop();
      const g = gen;
      if (typeof GuitarAudio === 'undefined') return;
      GuitarAudio.panic(); GuitarAudio.resetPiano();
      Promise.all([GuitarAudio.ready(), GuitarAudio.pianoReady()]).then(function () {
        if (g !== gen || J().skipping() || !$(cfg.layer).classList.contains('is-on')) return;
        loop(m, 0);
      });
    }
    function bind() { $(cfg.id).addEventListener('click', function (e) { const bt = e.target.closest('.n5-m'); if (bt && live()) jump(+bt.dataset.m); }); }
    return { html: html, loop: loop, stop: stop, bind: bind, barTicks: BAR, lead: -minBeat * CPU };
  }
  function seqNotes(list) {   // 글자별 [[MIDI, 길이], …](붙임줄 = 한 글자에 음 여럿)을 처음부터 이어 붙여 박 위치로
    let t = 0;
    return list.map(function (syl) {
      const beat = t, parts = syl.map(function (pt) { const r = [pt[0], t, pt[1]]; t += pt[1]; return r; });
      return { beat: beat, len: t - beat, parts: parts };
    });
  }
  // 생일 축하 노래 — G키 3/4, unit = 4분음표(70bpm), 주법 D-DUDU. 7마디 셋째 박 D = 예외 강세
  function bday(o) { return tune({ id: o.id, song: 'bday', layer: o.layer, grid: o.grid, chords: o.chords, melody: o.melody, guitar: o.guitar, onChord: o.onChord, pat: 'w6', unit: o.unit || Q70, U: 3,
    ch: ['G - -', 'D - -', 'D - -', 'G - -', 'G - -', 'C - -', 'G - D', 'G - -'].map(function (b) { return b.split(' '); }),
    ly: ['생일 축하합니', ['다', '생일'], '축하합니', ['다', '사랑'], '하는 당', ['신의', '생일'], '축하합니', '다'],
    // [MIDI, 박 위치(1마디 첫 박 = 0, 못갖춘마디는 음수), 박 수] — G키: D4 62 · E4 64 · F#4 66 · G4 67 · A4 69 · B4 71 · C5 72 · D5 74. 반복할 땐 마지막 '다' 뒤에 다음 회 못갖춘마디가 들어가 '다'는 2박
    notes: [[62, -1, .5], [62, -.5, .5],
      [64, 0, 1], [62, 1, 1], [67, 2, .5], [67, 2.5, .5], [66, 3, 2], [62, 5, .5], [62, 5.5, .5],
      [64, 6, 1], [62, 7, 1], [69, 8, .5], [69, 8.5, .5], [67, 9, 2], [62, 11, .5], [62, 11.5, .5],
      [74, 12, 1], [71, 13, 1], [67, 14, 1], [66, 15, 1], [64, 16, 1], [72, 17, .5], [72, 17.5, .5],
      [71, 18, 1], [67, 19, 1], [69, 20, .5], [69, 20.5, .5], [67, 21, 2]].map(function (n) { return { beat: n[1], len: n[2], parts: [n] }; }) }); }
  // 고요한 밤 거룩한 밤 — C키 6/8, unit = 8분음표(점4분음표 30bpm), 주법 D--UDUD--UDU(s12L). 11마디 넷째 8분음표 G는 주법상 중간 강세 칸이라 예외 강세 없음
  //  멜로디 = 보통 쓰는 C키 선율(C4 60 · D4 62 · E4 64 · F4 65 · G4 67 · A4 69 · B4 71 · C5 72 · D5 74 · E5 76 · F5 77). 한 글자에 음 둘 = 붙임줄(모·아·도·릴·다·잔)
  function night(o) { return tune({ id: o.id, song: 'night', layer: o.layer, grid: o.grid, chords: o.chords, melody: o.melody, guitar: o.guitar, onChord: o.onChord, pat: 's12L', unit: o.unit || E30, U: 6,
    ch: ['C - - - - -', 'C - - - - -', 'G - - - - -', 'C - - - - -', 'F - - - - -', 'C - - - - -', 'F - - - - -', 'C - - - - -', 'G - - - - -', 'C - - - - -', 'C - - G - -', 'C - - - - -'].map(function (b) { return b.split(' '); }),
    ly: ['고요한 밤', '거룩한 밤', '어둠에', '묻힌 밤', '주의 부모', '앉아서', '감사 기도', '드릴 때', '아기 잘도 잔', '다', '아기 잘도 잔', '다'],
    notes: seqNotes([
      [[67, 1.5]], [[69, .5]], [[67, 1]], [[64, 3]],            // 고요한 밤
      [[67, 1.5]], [[69, .5]], [[67, 1]], [[64, 3]],            // 거룩한 밤
      [[74, 2]], [[74, 1]], [[71, 3]],                          // 어둠에
      [[72, 2]], [[72, 1]], [[67, 3]],                          // 묻힌 밤
      [[69, 2]], [[69, 1]], [[72, 1.5]], [[71, .5], [69, 1]],   // 주의 부모
      [[67, 1.5]], [[69, .5], [67, 1]], [[64, 3]],              // 앉아서
      [[69, 2]], [[69, 1]], [[72, 1.5]], [[71, .5], [69, 1]],   // 감사 기도
      [[67, 1.5]], [[69, .5], [67, 1]], [[64, 3]],              // 드릴 때
      [[74, 2]], [[74, 1]], [[77, 1.5]], [[74, .5]], [[71, 1]], // 아기 잘도 잔
      [[72, 3], [76, 3]],                                       // 다
      [[72, 1.5]], [[67, .5]], [[64, 1]], [[67, 1.5]], [[65, .5], [62, 1]],   // 아기 잘도 잔
      [[60, 6]],                                                // 다
    ]) }); }

  return { star: star, bday: bday, night: night, starBars: starBars, PATS: TUNE_PATS };
})();
