// 여정 퀴즈 차분 검사 — 진짜 화면(헤드리스 크롬)에서 퀴즈를 끝까지 풀며 화면·채점·피크·저장을 기록하고, 고치기 전 기록과 비교
// 사용: node scripts/journey-quiz-diff.js save            — 지금 코드의 기록을 기준으로 저장
//       node scripts/journey-quiz-diff.js check           — 지금 코드를 기준과 비교(다르면 첫 차이 출력)
//   뒤에 노드 이름을 주면 그 노드만. 무작위·시각은 고정(같은 코드면 항상 같은 기록). 기준 파일 = %TEMP%/jny-quiz-diff/
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..').replace(/\\/g, '/') + '/';
const OUT = path.join(os.tmpdir(), 'jny-quiz-diff').replace(/\\/g, '/') + '/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const RUNS = [   // [여정, 일차] — 퀴즈가 있는 노드 파일 중 자체 엔진을 쓰는 것
  ['comping', 1], ['comping', 2], ['comping', 3], ['comping', 4], ['comping', 5], ['comping', 6], ['comping', 7], ['comping', 8], ['comping', 9], ['comping', 10], ['comping', 11],
  ['comping', 12], ['comping', 13], ['comping', 14], ['comping', 15], ['comping', 20], ['comping', 21], ['soloing', 13], ['soloing', 18], ['soloing', 20],
  ['soloing', 3], ['soloing', 14], ['soloing', 15], ['soloing', 16], ['soloing', 17], ['soloing', 19],
  ['comping', 16], ['comping', 17], ['comping', 18], ['comping', 19], ['soloing', 5],
];
const SEEDS = [1, 2, 3];   // 3 = 중간에 새로고침해 이어 풀기

// 페이지보다 먼저 도는 고정 장치
function preamble(seed) {
  let s = seed * 2654435761 >>> 0;
  Math.random = function () { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let clock = 1700000000000; Date.now = function () { return clock; };
  window.__tick = function (ms) { clock += ms; };
  try { if (!sessionStorage.getItem('__re')) { localStorage.clear(); localStorage.setItem('app_lang', 'ko'); } } catch (e) {}
  window.__snd = []; window.__drw = [];   // 소리 호출·코드 그림 — 화면 글자에 안 나타나는 것
  window.__err = []; window.addEventListener('error', function (e) { window.__err.push(String(e.message)); });
}

// 페이지가 다 뜬 뒤 도는 운전기
function driver(seed) {
  const log = [], R = (function () { let s = seed * 40503 >>> 0; return function () { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; })();
  const $ = function (id) { return document.getElementById(id); };
  if (sessionStorage.getItem('__re')) Array.prototype.push.apply(log, JSON.parse(sessionStorage.getItem('__re')).concat(['RELOAD']));
  const known = {};   // 문제 → 정답(채점 화면에서 배운 것) — 오답풀이를 끝낼 수 있게
  const sleep = function (ms) { return new Promise(function (r) { window.__tick(ms); setTimeout(r, ms); }); };
  const clean = function (el) { return el ? el.innerHTML.replace(/\s(style|width|height|data-lucide|data-s)="[^"]*"/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '') : ''; };
  const styles = function () { return Array.prototype.map.call($('jq-content').querySelectorAll('.fb-full-wrapper, .fb-note, .fb-string, .fb-fret-line, .fb-dot, .n3q-wrap, .n3q-dot'), function (e) { return (e.getAttribute('style') || '').replace(/(\d+\.\d{3})\d+/g, '$1'); }).join(';'); };
  const hash = function (str) { let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33 ^ str.charCodeAt(i)) >>> 0; return h.toString(36); };
  const snap = function (tag) {
    let saved = '';
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf('jnyQuizSess:') === 0 || k.indexOf('jnyStars') === 0 || k === 'chorditor_peak_refund_pending') saved += k + '=' + localStorage.getItem(k) + ';'; }
    const b = $('jq-btn'), c = $('jq-content');
    log.push([tag, $('jq-title').textContent, b.textContent, b.disabled ? 1 : 0, b.className, $('jq-fill').style.width, $('jq-review-badge').hidden ? 0 : 1,
      c.textContent.replace(/\s+/g, ' ').trim().slice(0, 90), hash(clean(c)), hash(saved), '모양 ' + hash(styles()), (window._peakState && window._peakState.balance) || 0,
      '그림 ' + window.__drw.length + ':' + hash(window.__drw.splice(0).join(';')), '소리 ' + window.__snd.splice(0).join(' ')].join('|'));
  };
  const click = function (el, x, y) {
    const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, clientX: x == null ? r.left + r.width / 2 : x, clientY: y == null ? r.top + r.height / 2 : y, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 };
    el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('click', o));
  };
  let lastKey = '';
  const shown = function () { return Array.prototype.map.call($('jq-content').querySelectorAll('.fb-note[data-k]:not(.fb-note--ghost)'), function (n) { return n.dataset.k; }).join(); };   // 같은 문구라도 빈자리가 다른 지판 문제를 구분
  const qkey = function () { const c = $('jq-content'); const card = c.querySelector('.combo-v2-info-card, .ms-quiz-question-card'); return $('jq-title').textContent + '#' + (card ? card.textContent : '') + '#' + Array.prototype.map.call(c.querySelectorAll('canvas[data-chord]'), function (v) { return v.dataset.chord; }).join() + '#' + shown(); };
  // 터치를 받는 요소 — 감싼 상자가 아니라 안쪽 지판(리스너가 지판에 있음)
  function findBoard() {
    const c = $('jq-content');
    return c.querySelector('#n3q-wrap canvas') || c.querySelector('#n18q-wrap canvas') || c.querySelector('[id$="-neck"]') || c.querySelector('.fb-full-neck') || c.querySelector('#n3q-wrap, .n2-sfb');
  }
  // 헤드리스 가상 시간에서는 CSS 애니메이션 끝 신호가 안 올 때가 있어 직접 보냄(오버레이 등장·사라짐)
  function endAnims() {
    const ov = $('combo-v2-overlay'), list = Array.prototype.slice.call(ov.querySelectorAll('.combo-v2-seq.is-in'));
    if (ov.classList.contains('is-out')) list.push(ov);
    list.forEach(function (el) { el.dispatchEvent(new AnimationEvent('animationend')); });
  }
  function answer() {
    const c = $('jq-content'), key = lastKey = qkey();
    if (window.__gest && window.__gest.enabled()) return gesture();
    const cards = Array.prototype.slice.call(c.querySelectorAll('.ms-quiz-choice-card:not(.is-locked), .combo-v2-pair-card:not(.is-ok), .combo-v2-chip--choice:not(.is-ng), [data-v]:not(.combo-v2-blank)'));
    if (cards.length) {
      const fresh = cards.filter(function (x) { return !/(^| )is-/.test(x.className); });   // 이미 고른 짝은 다시 누르면 풀림
      if (fresh.length) cards.splice.apply(cards, [0, cards.length].concat(fresh));
      const k = known[key] && R() < 0.5 && cards.find   // 알아도 절반은 다시 틀림 — 오답풀이의 다시 풀기 경로를 밟게
      (function (x) { return x.dataset.v === known[key]; });
      return click(k || cards[Math.floor(R() * cards.length)]);
    }
    const board = findBoard();
    if (!board) return;
    const r = board.getBoundingClientRect();
    if (known[key] && known[key].length && R() < 0.5) { known[key].forEach(function (p) { click(board, r.left + p[0] * r.width, r.top + p[1] * r.height); }); return; }
    const n = 1 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) click(board, r.left + R() * r.width, r.top + R() * r.height);
  }
  // 기타 필수 스킬 — 손가락 주법은 터치 대신 감지 결과를 직접 넣음(가끔 일부러 틀림)
  function gesture() {
    const ev = function (type, s, f, from) { window.__gest.onEvent({ type: type, s: s, f: f, from: from }); }, wrong = R() < 0.25;
    const k = Object.keys(localStorage).find(function (x) { return x.indexOf('jnyQuizSess:') === 0; }), o = JSON.parse(localStorage.getItem(k)), it = o.qs[o.phase === 'review' ? o.wrong[o.rvPos] : o.idx];
    if (it.type === 'tab') {
      const T = { 1: [[3], ['hammer', 5]], 2: [[5], ['pull', 3]], 4: [[3], ['hammer', 5], ['pull', 3]], 5: [[3], ['slide', 5]], 6: [[5], ['slide', 3]] }[it.m];
      ev('pick', 2, T[0][0]);
      if (wrong) return ev(T[1][0] === 'slide' ? 'hammer' : 'slide', 2, T[1][1], T[0][0]);
      for (let i = 1, p = T[0][0]; i < T.length; i++) { ev(T[i][0], 2, T[i][1], p); p = T[i][1]; }
      return;
    }
    for (let g = 0; g < 6; g++) {
      const d = Array.prototype.map.call($('jq-content').querySelectorAll('.n20-cur'), function (x) { return x.dataset.k.split('-').map(Number); }).sort(function (a, b) { return a[1] - b[1]; });
      if (d.length < 2) return;
      const a = it.up ? d[0] : d[1], b = it.up ? d[1] : d[0];
      ev('pick', a[0], a[1]); ev(it.tech, a[0], b[1], a[1]);
    }
  }
  function learn() {
    const c = $('jq-content'), key = lastKey;   // 채점 뒤엔 화면이 바뀌므로 답할 때의 열쇠
    const ok = c.querySelector('.ms-quiz-choice-card--correct');
    if (ok) { known[key] = ok.dataset.v; return; }
    const board = findBoard();
    const dots = c.querySelectorAll('.n3q-dot.is-ok, .n3q-dot.is-miss, .fb-note--correct, .fb-note--missed');
    if (!board || !dots.length) return;
    const r = board.getBoundingClientRect();
    known[key] = Array.prototype.map.call(dots, function (d) { const q = d.getBoundingClientRect(); return [(q.left + q.width / 2 - r.left) / r.width, (q.top + q.height / 2 - r.top) / r.height]; });
  }
  (async function () {
    await sleep(600);
    let ovn = 0;
    for (let step = 0; step < 600; step++) {
      if (seed === 3 && step === 7 && !sessionStorage.getItem('__re')) { sessionStorage.setItem('__re', JSON.stringify(log)); location.reload(); return; }
      if (!$('combo-v2-overlay').hidden && !$('combo-v2-clear').hidden) { snap('CLEAR:' + $('combo-v2-clear-level').textContent); break; }
      if (!$('combo-v2-overlay').hidden) { endAnims(); await sleep(1500); if (++ovn % 40 === 0) log.push('OVERLAY ' + $('combo-v2-overlay').className + ' clear.hidden=' + $('combo-v2-clear').hidden + ' step=' + step); continue; }
      const b = $('jq-btn');
      if (b.textContent === '제출하기') { answer(); await sleep(120); if (!b.disabled && b.textContent === '제출하기') click(b); await sleep(700); learn(); snap('a'); }
      else if (!b.disabled) { click(b); await sleep(400); snap('n'); }
      else { answer(); await sleep(700); }
    }
    const pre = document.createElement('pre'); pre.id = '__log';
    pre.textContent = '@@' + log.join('\n') + '\nERR:' + Array.from(new Set(window.__err)).join(' / ') + '@@';
    document.body.appendChild(pre);
  })();
}

function page(seed) {
  let html = fs.readFileSync(ROOT + 'journey-lesson.html', 'utf8');
  html = html.replace(/<script src="https:\/\/[^"]*supabase[^"]*"><\/script>/, '').replace(/<head>/, '<head><base href="file:///' + encodeURI(ROOT) + '"><script>(' + preamble + ')(' + seed + ')</script>');
  html = html.replace(/<script src="fret-gesture\.js"><\/script>/, '<script src="fret-gesture.js"></script><script>(function(){const a=FretGesture.attach;FretGesture.attach=function(el,o){const g=a(el,o);if(o&&o.enabled)window.__gest=o;const d=g.detach;g.detach=function(){if(window.__gest===o)window.__gest=null;return d.apply(g,arguments)};return g};FretGesture.play=function(){}})();</script>');
  // 소리는 끄고 호출만 흉내
  html = html.replace(/<script src="guitar-audio\.js"><\/script>/, '<script src="guitar-audio.js"></script><script>Object.keys(GuitarAudio).forEach(function(k){if(typeof GuitarAudio[k]==="function")GuitarAudio[k]=function(){var a=Array.prototype.slice.call(arguments);if((k==="strumAt"||k==="playNote"||k==="strumNotes")&&a.length>2)a[2]="t";if(k==="strumAt"&&a[6]!=null)a[6]="t";window.__snd.push(k+(a.length?JSON.stringify(a,function(_,v){return typeof v==="number"?Math.round(v*1000)/1000:v}):""));return Promise.resolve()}});</script>');
  // 코드 그림은 캔버스라 글자로 안 남음 → 그리기에 넘긴 값을 기록
  html = html.replace(/<script src="voicing-canvas\.js"><\/script>/, '<script src="voicing-canvas.js"></script><script>(function(){const d=VoicingCanvas.draw;VoicingCanvas.draw=function(cv,v,o){window.__drw.push(JSON.stringify([v,o]));return d.apply(this,arguments)}})();</script>');
  return html.replace('</body>', '<script>window.addEventListener("load",function(){(' + driver + ')(' + seed + ')});</script></body>');
}

function run(course, day, seed) {
  const file = OUT + 'p' + seed + '.html', profile = OUT + 'prof-' + course + day + '-' + seed;
  const url = 'file:///' + file + '?course=' + course + '&day=' + day + '&quiz=1&star=3';
  return new Promise(function (res) {
    let out = '';
    const p = spawn(CHROME, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--user-data-dir=' + profile, '--window-size=420,900', '--virtual-time-budget=600000', '--dump-dom', url]);
    const kill = setTimeout(function () { p.kill(); }, 60000);
    p.stdout.setEncoding('utf8');   // 한글이 조각 경계에서 깨지지 않게
    p.stdout.on('data', function (d) { out += d; });
    p.on('close', function () {
      clearTimeout(kill);
      const m = /<pre id="__log">@@([\s\S]*?)@@<\/pre>/.exec(out);
      res(m ? m[1] : 'NO LOG');
    });
  });
}

(async function () {
  const mode = process.argv[2], only = process.argv.slice(3);
  fs.mkdirSync(OUT, { recursive: true });
  SEEDS.forEach(function (s) { fs.writeFileSync(OUT + 'p' + s + '.html', page(s)); });
  const names = {};
  const src = fs.readFileSync(ROOT + 'journey-lesson.js', 'utf8');
  ['comping', 'soloing'].forEach(function (c) { const m = new RegExp(c + ': \\{ 1: [^}]*\\}').exec(src); names[c] = eval('({' + m[0] + '})')[c]; });
  const jobs = [];
  RUNS.forEach(function (r) { SEEDS.forEach(function (seed) { const n = names[r[0]][r[1]]; if (!only.length || only.indexOf(n) >= 0) jobs.push({ c: r[0], d: r[1], seed: seed, name: n }); }); });
  let bad = 0, done = 0, cleared = 0;
  async function worker() {
    for (;;) {
      const j = jobs.shift();
      if (!j) return;
      const log = await run(j.c, j.d, j.seed), base = OUT + j.c + '-' + j.d + '-' + j.seed + '.log';
      const lines = log.split('\n'), tag = j.name + ' ' + j.c + j.d + ' #' + j.seed;
      done++; if (log.indexOf('\nCLEAR:') >= 0) cleared++;
      if (mode === 'save') { fs.writeFileSync(base, log); console.log(tag, lines.length - 1, '줄', log.indexOf('\nCLEAR:') >= 0 ? '완주' : '중간까지', lines[lines.length - 1].slice(0, 120)); continue; }
      const old = fs.existsSync(base) ? fs.readFileSync(base, 'utf8').split('\n') : [];
      let i = 0; while (i < lines.length && lines[i] === old[i]) i++;
      if (i < lines.length || lines.length !== old.length) { bad++; console.log('다름', tag, i + 1, '번째\n   전:', (old[i] || '(없음)').slice(0, 220), '\n   후:', (lines[i] || '(없음)').slice(0, 220)); }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  console.log('실행', done, '완주', cleared, mode === 'check' ? '다른 것 ' + bad : '');
  process.exit(bad ? 1 : 0);
})();
