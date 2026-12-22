// 강의 엔진(journey-lesson.js) 실제 코드를 가짜 시계·가짜 DOM에서 돌리는 시나리오 검사 — 화면 터치·일시정지·앱 전환·이전/다음·칸 터치를 섞어 눌러 보며
//  ① 오류(예외)·불변식 위반이 없는지 ② 두 엔진 파일의 동작 기록(문구가 뜬 시각, '다음'이 켜진 시각)이 같은지(리팩터링 전후 비교) 확인 (2026-12-21)
// 사용:
//   node scripts/journey-engine-sim.js <엔진파일> <노드파일이름> "<URL 검색어>" <시드> [동작수]      → 기록(JSON) 한 줄 출력
//   node scripts/journey-engine-sim.js --compare <엔진A> <엔진B>                                    → 노드 여러 개 × 시드 여러 개로 A·B 기록을 비교
// 가짜 시계·가짜 DOM은 scripts/journey-lesson-timing.js의 것을 그대로 읽어 씀(한 곳에서만 관리 — let/const를 var로 바꿔 이 파일 범위에 올림)
const fs = require('fs'), vm = require('vm'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..') + '/';

if (process.argv[2] === '--compare') {
  const A = process.argv[3], B = process.argv[4];
  const cases = [
    ['stroke-basics', '?day=4&course=comping'], ['stroke-basics', '?day=4&course=comping&extra=1'], ['little-star', '?day=5&course=comping'],
    ['rhythm-basics', '?day=4&course=soloing'], ['strum-expand', '?day=9&course=comping'], ['waltz-68', '?day=10&course=comping'],
    ['money-calypso', '?day=11&course=comping&extra=1'], ['major-forms', '?day=16&course=soloing&extra=1'], ['triads', '?day=12&course=comping'],
    ['fretboard-reading', '?day=1&course=comping'], ['guitar-techniques', '?day=20&course=comping'], ['pentatonic-forms', '?day=15&course=comping'],
  ];
  let same = 0, diff = 0, errs = 0, checkFail = 0;
  for (const [file, q] of cases) for (let seed = 1; seed <= 6; seed++) {
    const run = (eng) => { try { return execFileSync('node', [__filename, eng, file, q, String(seed)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 120000 }).trim().split('\n').pop(); } catch (e) { return 'CRASH ' + (e.stdout || '').slice(-300); } };
    const a = run(A), b = run(B);
    const ja0 = safe(a), jb0 = safe(b), ea = ja0 && ja0.errors.length ? ja0.errors : null, eb = !jb0 ? ['결과 없음: ' + b.slice(0, 200)] : jb0.errors.length ? jb0.errors : null;
    const newErr = eb && eb.filter((e) => !(ea || []).includes(e));   // A에도 있던 오류는 가짜 DOM 한계(예: data-* 값이 없음) — B에서 새로 생긴 것만
    if (newErr && newErr.length) { errs++; console.log('ERR(B)', file, q, 'seed', seed, newErr.slice(0, 3).join(' | ')); }
    if (a === b) same++;
    else { diff++; if (!process.env.QUIET) { console.log('DIFF', file, q, 'seed', seed); const ja = safe(a), jb = safe(b); if (ja && jb) firstDiff(ja.trace, jb.trace); else console.log('  A:', a.slice(0, 200), '\n  B:', b.slice(0, 200)); } }
    if (ea && !eb) console.log('  (A만 오류)', ea.slice(0, 3).join(' | '));
    if (jb0 && jb0.checks && jb0.checks.length) { console.log('CHECK(B)', file, q, 'seed', seed, jb0.checks.slice(0, 4).join(' | ')); checkFail++; }
  }
  console.log('same', same, 'diff', diff, 'newErrorsB', errs, 'checkFailB', checkFail);
  process.exit(0);
}
function safe(s) { try { return JSON.parse(s); } catch (e) { return null; } }
function firstDiff(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) { console.log('  #' + i, '\n  A:', JSON.stringify(a[i]), '\n  B:', JSON.stringify(b[i])); return; }
}

// ── 한 번 실행 ──
const ENGINE = process.argv[2], name = process.argv[3], SEARCH = process.argv[4] || '', SEED = +process.argv[5] || 1, NACT = +process.argv[6] || 220;
const tsrc = fs.readFileSync(ROOT + 'scripts/journey-lesson-timing.js', 'utf8');
const envText = tsrc.slice(tsrc.indexOf('// ── 가상 시계 ──'), tsrc.indexOf('// ── 엔진 흉내')).replace(/^(let|const) /gm, 'var ').replace("console.log('  ERR cb', e.message);", "errors.push('cb: ' + e.message + ' ' + String(e.stack || '').split('\\n').slice(1, 3).join(' ').replace(/\\s+/g, ' ').slice(0, 220));");   // 타이머 안에서 난 오류도 기록(출력 대신)
eval(envText);   // now·Q·sched·unsched·flush·runUntil·HTML·El·ELS·doc·mkAnim 등

// 이벤트 리스너를 모아 두는 가짜 DOM 보강 — 엔진이 붙인 click·visibilitychange·pagehide를 시나리오가 직접 부름
const LS = {};   // 'el:<id>:<ev>' · 'doc:<ev>' · 'win:<ev>' → [handler]
const El0 = El;
El = function (id) {
  const el = El0(id);
  el.addEventListener = (ev, h) => { (LS['el:' + id + ':' + ev] = LS['el:' + id + ':' + ev] || []).push(h); };
  if (/^dq:#combo-v2-lec-text/.test(id)) { const ia = el.insertAdjacentHTML; el.insertAdjacentHTML = (p, v) => { ia(p, v); log('capline', String(v).replace(/<[^>]*>/g, '').trim().slice(0, 14)); }; }   // 노드가 문구 아래 덧붙이는 줄(J.capLine)
  const ds = el.dataset; el.dataset = new Proxy(ds, { get: (t, k) => (k in t ? t[k] : '0') });   // 가짜 DOM엔 data-* 값이 없음 → '0'(노드가 data-i로 배열을 읽다 undefined로 죽는 가짜 오류 방지)
  el.closest = (sel) => (sel.indexOf('.lec-pbar') >= 0 && /^lec-pbar/.test(id) ? el : null);
  return el;
};
doc.addEventListener = (ev, h) => { (LS['doc:' + ev] = LS['doc:' + ev] || []).push(h); };
doc.getAnimations = () => [];
let hidden = false;
Object.defineProperty(doc, 'hidden', { get: () => hidden });
const trace = [], errors = [], checks = [];
let lecClosed = false;   // 강의가 끝나 퀴즈로 넘어간 뒤의 오류는 검사 대상 밖(퀴즈 코드 + 가짜 DOM 한계)
const _push = errors.push.bind(errors);
errors.push = (...a) => (lecClosed ? errors.length : _push(...a));
const log = (k, v) => trace.push([Math.round(now), k, v]);
// 문구·'다음' 상태 기록
const capEl = doc.getElementById('combo-v2-lec-text');
const capDesc = Object.getOwnPropertyDescriptor(capEl, 'innerHTML');
Object.defineProperty(capEl, 'innerHTML', { get: capDesc.get, set: (v) => { capDesc.set(v); log('cap', String(v).replace(/<[^>]*>/g, '').slice(0, 18)); } });
['lec-pbar-next', 'combo-v2-lec-next'].forEach((id) => {
  const el = doc.getElementById(id); let d = true;
  Object.defineProperty(el, 'disabled', { get: () => d, set: (v) => { if (!!v !== d) { d = !!v; if (id === 'lec-pbar-next') log('next', d ? 'off' : 'on'); } } });
});
const ctxState = { state: 'running' };
const rawCtx = { get state() { return ctxState.state; }, suspend() { ctxState.state = 'suspended'; log('audio', 'suspend'); return Promise.resolve(); }, resume() { ctxState.state = 'running'; log('audio', 'resume'); return Promise.resolve(); } };
const GA2 = new Proxy({}, { get: (t, k) => (k === 'ready' || k === 'pianoReady' || k === 'resume' ? () => Promise.resolve() : k === 'panic' ? () => log('panic', 1) : () => {}) });
const win2 = { innerWidth: 360, innerHeight: 760, devicePixelRatio: 1, addEventListener(ev, h) { (LS['win:' + ev] = LS['win:' + ev] || []).push(h); }, removeEventListener() {}, getComputedStyle: () => ({ opacity: '1', cursor: 'auto', animationName: 'none', getPropertyValue: () => '' }), matchMedia: () => ({ matches: false, addEventListener() {} }) };
const ctx = {
  window: win2, document: doc, console: { log() {}, warn() {}, error: (...a) => errors.push(a.map((x) => (x && x.message) || String(x)).join(' ').slice(0, 160)) },
  Math, JSON, Promise, Array, Object, String, Number, Set, Map, URLSearchParams, parseInt,
  performance: { now: () => now }, Date: Object.assign(function () { return new Date(now); }, { now: () => now }),
  setTimeout: (fn, ms) => sched(fn, ms), clearTimeout: unsched, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: (fn) => sched(() => fn(now), 16), cancelAnimationFrame: unsched,
  getComputedStyle: win2.getComputedStyle, localStorage: { _s: {}, getItem(k) { return this._s[k] || null; }, setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; } },
  navigator: {}, location: { search: SEARCH, href: '' }, GuitarAudio: GA2, Tone: { now: () => now / 1000, getContext: () => ({ rawContext: rawCtx, lookAhead: 0.1 }) },
  DrumAudio: new Proxy({}, { get: (t, k) => (k === 'ready' || k === 'load' ? () => Promise.resolve() : () => {}) }), DRUM_SETS: {},
  VoicingCanvas: { BASE_W: 440, BASE_H: 352, FRETS: 4, draw() {} }, lucide: { createIcons() {} }, APP_VERSION: '1.5.3',
};
ctx.window.document = doc;
vm.createContext(ctx);
const run = (code, label) => { try { vm.runInContext(code, ctx); } catch (e) { errors.push('load ' + label + ': ' + e.message); } };
run('var window=this.window; function chordNoteName(){return "X";} ' + fs.readFileSync(ROOT + 'chord-voicings.js', 'utf8'), 'vox');
run('function jnyCourseKind() { var m = /[?&]course=(comping|soloing)/.exec(location.search); return m ? m[1] : "comping"; } function jnyKey(base, kind) { return base + ":" + (kind || jnyCourseKind()); } function jnyExtraPage() { return /[?&]extra=1(&|$)/.test(location.search); } function jnyQuizSessWrite() {} function jnyQuizSessRead() { return null; } function jnyQuizSessClear() {}', 'jny');
run(fs.readFileSync(ROOT + 'chords-library.js', 'utf8'), 'lib');
ctx.window.chordsLibrary = ctx.window.chordsLibrary || ctx.chordsLibrary;
['tab-render.js', 'fret-gesture.js', 'journey-quiz-kit.js', 'journey-quiz-types.js', 'journey-lesson-durs.js'].forEach((p) => run(fs.readFileSync(ROOT + p, 'utf8'), p));
run('var window=this.window; ' + fs.readFileSync(path.resolve(ENGINE), 'utf8'), 'engine');
if (fs.existsSync(ROOT + 'journey-strum.js')) run('var window=this.window; ' + fs.readFileSync(ROOT + 'journey-strum.js', 'utf8'), 'strum');   // 주법·코드진행 재생 공용
run('var window=this.window; ' + fs.readFileSync(ROOT + 'journey-lessons/' + name + '.js', 'utf8'), 'node');

// ── 시드 고정 난수(같은 시드 = 같은 동작 순서 → 두 엔진을 똑같이 누름) ──
let s = SEED * 2654435761 % 4294967296;
const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const fire = (key, e) => (LS[key] || []).forEach((h) => { try { h(e || {}); } catch (err) { errors.push('handler ' + key + ': ' + err.message); } });
// 진짜 브라우저처럼 버튼 클릭은 강의 화면까지 거품처럼 올라감(이벤트 버블링) — 버튼 처리 뒤 강의 화면 리스너도 부름
const btnTarget = { closest: (sel) => (/button|lec-pbar/.test(sel) ? {} : null), parentElement: null, id: 'btn' };
const fireBtn = (key, e) => { fire(key, e); fire('el:combo-v2-lecture:click', { target: btnTarget }); };
const target = { closest: () => null, parentElement: null, id: 'stage-blank' };
async function advanceTo(t) { let hit = false; sched(() => { hit = true; }, t - now); await runUntil(() => hit, t); }

// 비정상 입력 한 묶음: 2~12개 동작을 ① 같은 순간(사이에 아무것도 안 돌게) ② 약속 한 박자씩(마이크로태스크) ③ 0~40ms 간격 중 하나로 몰아서 누름
//  동작 = 화면 터치 / 지판 같은 누르는 요소 터치 / 진행 바 다음·이전·칸 / 아래 '다음' 버튼 / 정지 버튼 / 앱 전환
const neckTarget = { closest: (sel) => (/-neck/.test(sel) ? {} : null), parentElement: null, id: 'n-neck' };
function act(k) {
  switch (k) {
    case 0: log('x', 'tap'); fire('el:combo-v2-lecture:click', { target }); break;
    case 1: log('x', 'neck'); fire('el:combo-v2-lecture:click', { target: neckTarget }); break;
    case 2: log('x', 'next'); fireBtn('el:lec-pbar-next:click'); break;
    case 3: log('x', 'prev'); fireBtn('el:lec-pbar-prev:click'); break;
    case 4: log('x', 'play'); fireBtn('el:lec-pbar-play:click'); break;
    case 5: log('x', 'next2'); fireBtn('el:combo-v2-lec-next:click'); break;
    case 6: { const segs = (HTML['lec-pbar-segs'] || '').match(/data-step="(\d+)"/g) || []; if (segs.length) { const st = +segs[Math.floor(rnd() * segs.length)].match(/\d+/)[0]; log('x', 'seg' + st); fireBtn('el:lec-pbar-segs:click', { target: { closest: () => ({ dataset: { step: st } }) } }); } break; }
    case 7: hidden = !hidden; log('x', hidden ? 'hide' : 'show'); fire('doc:visibilitychange'); break;
  }
}
async function chaos() {
  const n = 2 + Math.floor(rnd() * 11), how = Math.floor(rnd() * 3);
  const mash = rnd() < 0.4 ? Math.floor(rnd() * 8) : -1;   // 40%는 같은 버튼만 마구(연타)
  log('chaos', ['same-tick', 'microtask', 'ms'][how] + ' x' + n + (mash >= 0 ? ' mash' + mash : ''));
  for (let i = 0; i < n; i++) {
    act(mash >= 0 ? mash : Math.floor(rnd() * 8));
    if (how === 1) await null;
    else if (how === 2) await advanceTo(now + Math.floor(rnd() * 40));
  }
  if (hidden && rnd() < 0.7) { hidden = false; log('x', 'show'); fire('doc:visibilitychange'); }
  await advanceTo(now + 2500);
  invariants('after chaos');
}
// 불변식 — 어떤 입력 뒤에도 성립해야 하는 것
function invariants(where) {
  const st = ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state();
  if (!st || !st.open) return;
  if (!st.holds.length && ['line', 'group', 'seek', 'blank'].includes(st.mode)) checks.push(where + ': 2.5초 뒤에도 빨리감기·이동 상태 ' + st.mode + ' @' + now + ' ' + JSON.stringify(st));
  if (st.holds.includes('hidden') !== hidden) checks.push(where + ': 앱 전환 멈춤 이유 불일치(hidden=' + hidden + ' holds=' + st.holds + ') @' + now);
  if (st.pend > 2000) checks.push(where + ': 예약이 쌓임 ' + st.pend + ' @' + now);
  const nb = doc.getElementById('lec-pbar-next');
  if (st.mode === 'done' && nb.disabled && !st.holds.length) checks.push(where + ': 칸 끝인데 다음 버튼 꺼짐 @' + now);
}

(async () => {
  (function watchClose() { const st = ctx.window.JourneyLesson && ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state(); if (st && !st.open && now > 1500) { lecClosed = true; return; } sched(watchClose, 50); })();
  await advanceTo(1500);
  for (let n = 0; n < NACT; n++) {
    await advanceTo(now + 80 + Math.floor(rnd() * 900));
    const so = ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state();
    if (so && !so.open) { log('end', 'lecture closed'); break; }   // 강의가 끝나 퀴즈로 넘어감 — 검사 대상(강의 엔진) 밖
    let p = rnd();
    if (process.env.ONLY === 'next') p = 0.4;                       // 시나리오 고정: 다음만
    if (process.env.ONLY === 'tapnext') p = p < 0.5 ? 0.1 : 0.4;    // 시나리오 고정: 터치·다음만
    if (p < 0.30) {
      log('act', 'tap');
      const st0 = ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state();
      const n0 = trace.length;
      fire('el:combo-v2-lecture:click', { target });
      // 검사 ①: 터치로 시작한 문구 당기기는 반드시 끝남(가상 시간 1초 안에 'line' 상태가 풀림)
      await advanceTo(now + 1000);
      const st1 = ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state();
      if (st1 && st1.mode === 'line') checks.push('line 안 끝남 @' + now + ' step' + st1.step);
      // 검사 ②: 재생 중(멈춤 아님·입력 대기 아님)에 터치했으면 1초 안에 새 문구가 뜨거나 '다음'이 켜짐 — 단, 당긴 뒤 문구가 이미 다음 것이면 기록에 cap이 있음
      const lastCap = (trace.slice(0, n0).filter((x) => x[1] === 'cap').pop() || [-1e9])[0];
      const fresh = now - 1000 - lastCap < 300;   // 문구가 뜬 지 0.3초 안의 터치는 일부러 무시(연타 방지)
      if (st0 && st0.mode === 'play' && !st0.holds.length && !st0.locked && st0.open && !fresh && st0.pend > 0) {   // pend 0 = 알람 없이 입력·소리 준비를 기다리는 중(당길 것이 없음)
        const moved = trace.slice(n0).some((x) => x[1] === 'cap' || (x[1] === 'next' && x[2] === 'on'));
        if (!moved && st1 && st1.step === st0.step && st1.mode === 'play') checks.push('터치 무반응 @' + now + ' step' + st0.step);
      }
    }
    else if (p < 0.55) { log('act', 'next'); fireBtn('el:lec-pbar-next:click'); }
    else if (p < 0.62) { log('act', 'prev'); fireBtn('el:lec-pbar-prev:click'); }
    else if (p < 0.72) { log('act', 'play');
      const S = () => ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state(), p0 = S();
      fireBtn('el:lec-pbar-play:click');
      const p1 = S();
      // 검사 ③: 정지 버튼 — 재생 중(이동·빨리감기 아님)이면 눌렀을 때 정지, 정지 중이면 재생
      if (p0 && p0.open && !['line', 'group', 'seek', 'blank'].includes(p0.mode) && p0.step >= 0) {
        const was = p0.holds.includes('user'), is = p1.holds.includes('user');
        if (was === is) checks.push('정지 버튼 무반응 @' + now + ' ' + (was ? '정지→정지' : '재생→재생'));
      } }
    else if (p < 0.77) { hidden = !hidden; log('act', hidden ? 'hide' : 'show'); fire('doc:visibilitychange'); }
    else if (p < 0.80) { const segs = (HTML['lec-pbar-segs'] || '').match(/data-step="(\d+)"/g) || []; if (segs.length) { const st = +segs[Math.floor(rnd() * segs.length)].match(/\d+/)[0]; log('act', 'seg' + st); fireBtn('el:lec-pbar-segs:click', { target: { closest: () => ({ dataset: { step: st } }) } }); } }
    // 나머지 20%: 아무것도 안 함(그냥 기다림)
    // ── 비정상 입력(2026-12-21): 연타·동시 입력·두 손가락 — 몇 번에 한 번씩 섞음 ──
    if (rnd() < 0.35) await chaos();
  }
  if (hidden) { hidden = false; fire('doc:visibilitychange'); }
  await advanceTo(now + 60000);
  if (ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state().holds.includes('user')) fire('el:lec-pbar-play:click');   // 마지막에 정지 버튼이 눌린 채면 풀고 끝 상태 확인
  await advanceTo(now + 60000);
  const fin = ctx.window.JourneyLesson._state && ctx.window.JourneyLesson._state();
  if (fin && fin.open && fin.holds.length) checks.push('끝에 멈춤 이유 남음 ' + fin.holds.join(','));
  if (fin && fin.open && ['line', 'group', 'seek', 'blank'].includes(fin.mode)) checks.push('끝에 빨리감기 상태 남음 ' + fin.mode);
  console.log(JSON.stringify({ errors, checks, trace }));
  process.exit(0);
})();
