// 강의 칸 실제 길이 측정 — 가상 시계로 엔진 타이밍(journey-lesson.js goGroup·chainSteps)을 그대로 흉내 내서 각 칸이 끝나는 시각을 재고, 진행 바 칸 길이(durs)와 비교
// 사용: node scripts/journey-lesson-timing.js <노드파일이름> [URL 검색어]   (예: cg-chords / pentatonic-forms ?day=16) — 가이드 docs/journey-lesson-guide.md §2-1
//  EARLY = 마커가 칸 끝에 먼저 닿아 멈춤(실제 칸이 durs보다 150ms 넘게 김) / LATE = 마커가 늦게 도착(300ms 넘게 짧음) / LOCK = 입력 대기 칸(측정 대상 아님)
//  new = 이 칸에 넣을 ms(실제 길이 − 문구 선행). 엔진 상수·chainSteps·durs 식을 journey-lesson.js에서 복사해 둠 — 엔진의 타이밍 규칙을 바꾸면 여기도 같이 고칠 것
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..') + '/';
const name = process.argv[2];
let src = fs.readFileSync(ROOT + 'journey-lessons/' + name + '.js', 'utf8');
// TAG_MS=1: ms 숫자 글자마다 아주 작은 꼬리표(번호 × 1e-6)를 붙여 실행 — 칸의 ms가 소스의 어느 글자에서 왔는지 찾기 위함(scripts/journey-ms-rewrite.js). 길이에는 영향 없음
const TAGS = [];
if (process.env.TAG_MS) src = src.replace(/\bms: (\d+(?:\.\d+)?)/g, (m, v, off) => { TAGS.push({ off, v: +v }); return 'ms: ' + (+v + TAGS.length * 1e-6); });
const lib = fs.readFileSync(ROOT + 'chords-library.js', 'utf8');
const vox = fs.readFileSync(ROOT + 'chord-voicings.js', 'utf8');

// ── 가상 시계 ──
let now = 0, seqN = 0;
let Q = [];
function sched(fn, ms) { const r = { at: now + Math.max(0, ms || 0), fn, id: ++seqN }; Q.push(r); return r.id; }
function unsched(id) { Q = Q.filter((r) => r.id !== id); }
const flush = () => new Promise((r) => setImmediate(r));
async function runUntil(pred, limit) {
  for (let k = 0; k < 20; k++) await flush();
  while (!pred()) {
    if (!Q.length) return false;
    Q.sort((a, b) => a.at - b.at || a.id - b.id);
    const r = Q.shift();
    if (r.at > limit) { Q.unshift(r); return false; }
    now = r.at;
    try { r.fn(); } catch (e) { console.log('  ERR cb', e.message); }
    for (let k = 0; k < 20; k++) await flush();
  }
  return true;
}

// ── 가짜 DOM — querySelectorAll은 지금까지 넣은 innerHTML 조각에서 선택자에 맞는 태그 수만큼 요소를 돌려줌 ──
const HTML = {};
function pool() { return Object.values(HTML).join(''); }
function tagMatch(tag, comp) {
  const cls = (tag.match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/);
  for (const c of comp.cls) if (cls.indexOf(c) < 0) return false;
  for (const a of comp.attrs) {
    const m = tag.match(new RegExp('\\s' + a[0] + '="([^"]*)"'));
    if (!m) return false;
    if (a[1] != null && m[1] !== a[1]) return false;
  }
  if (comp.id) { const m = tag.match(/\sid="([^"]*)"/); if (!m || m[1] !== comp.id) return false; }
  if (comp.tag && !new RegExp('^<' + comp.tag + '\\b').test(tag)) return false;
  return true;
}
function parseComp(s) {
  s = s.trim().split(/\s+|>/).filter(Boolean).pop() || '';
  const comp = { cls: [], attrs: [], id: null, tag: null };
  s.replace(/\[([\w-]+)(?:="([^"]*)")?\]/g, (_, k, v) => { comp.attrs.push([k, v == null ? null : v]); return ''; })
    .replace(/:[\w-]+(\([^)]*\))?/g, '')
    .replace(/#([\w-]+)/g, (_, k) => { comp.id = k; return ''; })
    .replace(/\.([\w-]+)/g, (_, k) => { comp.cls.push(k); return ''; })
    .replace(/^([a-z]+)/, (_, k) => { comp.tag = k; return ''; });
  return comp;
}
function count(sel) {
  const tags = pool().match(/<[a-z][^>]*>/g) || [];
  let n = 0;
  sel.split(',').forEach((part) => { const c = parseComp(part); tags.forEach((t) => { if (tagMatch(t, c)) n++; }); });
  return n;
}
function mkAnim(opts) {
  const o = typeof opts === 'number' ? { duration: opts } : (opts || {});
  const a = { playState: 'running', onfinish: null, oncancel: null, effect: { getComputedTiming: () => ({ progress: 0 }) } };
  let res; a.finished = new Promise((r) => { res = r; });
  const total = (o.delay || 0) + (o.duration || 0) * (o.iterations === Infinity ? 1e9 : (o.iterations || 1));
  const id = sched(() => { if (a.playState !== 'running') return; a.playState = 'finished'; res(a); if (a.onfinish) a.onfinish(); }, total);
  a.cancel = () => { unsched(id); a.playState = 'idle'; if (a.oncancel) a.oncancel(); };
  a.pause = () => {}; a.play = () => {}; a.finish = () => {}; a.reverse = () => {}; a.commitStyles = () => {}; a.persist = () => {};
  return a;
}
const RECT = { left: 0, top: 0, width: 328, height: 200, right: 328, bottom: 200, x: 0, y: 0 };
function El(id) {
  const cls = new Set(), ls = {};
  const el = {
    id, dataset: {}, isConnected: true, hidden: false, disabled: false, value: '', textContent: '', clientWidth: 328, clientHeight: 400, offsetWidth: 328, offsetHeight: 40, offsetTop: 0, offsetLeft: 0, scrollWidth: 328, width: 440, height: 352,
    style: new Proxy({ setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, { get: (t, k) => (k in t ? t[k] : ''), set: () => true }),
    classList: { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; }, contains: (c) => cls.has(c) },
    get innerHTML() { return HTML[id] || ''; }, set innerHTML(v) { HTML[id] = String(v); },
    insertAdjacentHTML(_, v) { HTML[id] = (HTML[id] || '') + v; },
    getBoundingClientRect: () => RECT, getContext: () => new Proxy({}, { get: (t, k) => (k === 'canvas' ? el : k === 'measureText' ? () => ({ width: 10 }) : () => {}) }),
    animate: (f, o) => mkAnim(o), getAnimations: () => [],
    addEventListener(ev, h) { ls[ev] = h; if (ev === 'animationend' || ev === 'transitionend') sched(() => h({ target: el, propertyName: 'opacity' }), 500); },
    removeEventListener() {}, appendChild(c) { if (c && typeof c.onload === "function") setImmediate(c.onload); return c; }, removeChild() {}, remove() {}, insertBefore(c) { return c; }, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, focus() {}, blur() {}, click() {}, scrollTo() {}, scrollIntoView() {},
    querySelector: (s) => El('q:' + s), querySelectorAll: (s) => Array.from({ length: count(s) }, (_, k) => El('qa' + k + ':' + s)),
    closest: () => null, contains: () => false, matches: () => false, cloneNode() { return El(id + '+'); },
    parentNode: null, parentElement: null, children: [], childNodes: [], firstElementChild: null, lastElementChild: null, nextElementSibling: null, previousElementSibling: null,
  };
  el.parentNode = el.parentElement = new Proxy({}, { get: (t, k) => (k === 'getBoundingClientRect' ? () => RECT : k === 'querySelectorAll' ? el.querySelectorAll : k === 'querySelector' ? el.querySelector : k === 'classList' ? el.classList : k === 'style' ? el.style : k === 'clientWidth' ? 328 : k === 'insertBefore' || k === 'appendChild' ? (c) => c : undefined) });   // insertBefore: 노드12(triads) 칸 0 힌트 — 없으면 연출이 중간에 오류로 끝나 길이가 짧게 재짐
  el.previousElementSibling = { getBoundingClientRect: () => RECT };
  el.firstElementChild = el.lastElementChild = { getBoundingClientRect: () => RECT, style: el.style, offsetTop: 0, offsetLeft: 0, offsetWidth: 30, offsetHeight: 30 };
  return el;
}
const ELS = {};
const doc = {
  getElementById: (id) => ELS[id] || (ELS[id] = El(id)),
  querySelector: (s) => El('dq:' + s), querySelectorAll: (s) => Array.from({ length: count(s) }, (_, k) => El('dqa' + k + ':' + s)),
  createElement: (t) => El('new-' + t + (++seqN)), addEventListener() {}, removeEventListener() {}, body: El('body'), documentElement: El('html'), fonts: { ready: Promise.resolve() }, hidden: false,
};

// ── 엔진 흉내(journey-lesson.js 값 그대로) ──
const CAPTION_LEAD_MS = 500, AUTO_GAP_MS = 200, MIN_STEP_MS = 2000, CAPTION_GAP_MIN_MS = 2000, STEP_FAILSAFE_MS = 20000, LINE_MS = 1100, FADE_MS = 400, LEAD_MS = 220;
function captionGapMs(text) { const n = String(text || '').replace(/<[^>]*>/g, '').replace(/\s+/g, '').length; return Math.min(4000, Math.max(2000, 400 + n * 100)); }   // 엔진 journey-lesson.js와 동일
const later = (fn, ms) => sched(fn, ms);
const wait = (ms) => new Promise((r) => sched(r, ms));
function capOf(s) {   // 엔진 stepCapMs와 동일
  if (s.seq) return Math.max(MIN_STEP_MS, (s.text.split('\n').length - 1) * LINE_MS + 700);
  const gap = s.gap != null ? Math.min(4000, Math.max(2000, s.gap)) : captionGapMs(s.text);
  return Math.max(CAPTION_LEAD_MS, gap - AUTO_GAP_MS);
}
function chainSteps(list) {
  const first = list[0], last = list[list.length - 1];
  const guarded = (s) => { try { return Promise.resolve(s.run()).catch((e) => console.log('  ERR run', e.message)); } catch (e) { console.log('  ERR run', e.message); return Promise.resolve(); } };
  return {
    text: first.text, seq: first.seq, enter: first.enter, scene: first.scene, gap: first.gap, failsafe: STEP_FAILSAFE_MS * list.length, _subs: list.length,
    est: (() => { const part = (s) => (s === last && !s.seq ? (s.ms || 0) : Math.max(capOf(s) - CAPTION_LEAD_MS, s.ms || 0)); return list.slice(1).reduce((a, s) => a + AUTO_GAP_MS + CAPTION_LEAD_MS + part(s), part(first)); })(),
    run() {
      const hold = (s) => (s === last && !s.seq ? guarded(s) : Promise.all([guarded(s), wait(Math.max(0, capOf(s) - CAPTION_LEAD_MS)), wait(s.ms || 0)]));
      let p = hold(first);
      list.slice(1).forEach((s) => {
        p = p.then(() => wait(AUTO_GAP_MS)).then(() => { if (s.enter) s.enter(); return wait(CAPTION_LEAD_MS); })
          .then(() => hold(s));
      });
      return p;
    },
  };
}
function fx(els, classes, on, stagger) {
  const st = stagger || 0;
  els.forEach((el) => [].concat(classes).forEach((c) => el.classList.toggle(c, on)));
  return wait(Math.max(0, els.length - 1) * st + FADE_MS);
}
function swap(el, apply, delay) { return new Promise((res) => { const a1 = mkAnim({ duration: 150, delay: delay || 0 }); a1.onfinish = () => { apply(); const a2 = mkAnim({ duration: 200 }); a2.onfinish = res; }; }); }
const spin = (el, apply, delay) => new Promise((res) => { const a1 = mkAnim({ duration: 220, delay: delay || 0 }); a1.onfinish = () => { apply(); const a2 = mkAnim({ duration: 220 }); a2.onfinish = res; }; });
const J = {
  $: (id) => doc.getElementById(id), em: (s) => '<span class="lec-em">' + s + '</span>', an: (s) => s, wait, later, anim: (el, f, o) => mkAnim(o), fx, swap, spin, chainSteps,
  strum() {}, note() {}, piano() {}, audioT0: () => 0, songMix() {}, leadMs: () => LEAD_MS, skipping: () => false, EASE_IN: '', EASE_OUT: '', FADE_MS, CAPTION_LEAD_MS,
  register: (id, d) => { J.def = d; }, setQuizBack() {}, goHome() {}, capLine() {}, zoomable() {}, now: () => now,
};
const GA = new Proxy({}, { get: (t, k) => (k === 'ready' || k === 'pianoReady' || k === 'resume' ? () => Promise.resolve() : () => {}) });
const win = { JourneyLesson: J, innerWidth: 360, innerHeight: 760, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ opacity: '1', animationName: 'none', getPropertyValue: () => '' }), matchMedia: () => ({ matches: false, addEventListener() {} }) };
const ctx = {
  window: win, document: doc, console, Math, JSON, Promise, Array, Object, String, Number, Set, Map,
  performance: { now: () => now }, Date: Object.assign(function () { return new Date(now); }, { now: () => now }),
  setTimeout: (fn, ms) => sched(fn, ms), clearTimeout: unsched, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: (fn) => sched(() => fn(now), 16), cancelAnimationFrame: unsched,
  getComputedStyle: win.getComputedStyle, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, location: { search: process.argv[3] || '' },   // 3번째 인자 = URL 검색어(한 파일이 day로 노드를 고르는 경우 — 예 pentatonic-forms '?day=16')
  GuitarAudio: GA, Tone: { now: () => 0 }, VoicingCanvas: { BASE_W: 440, BASE_H: 352, FRETS: 4, draw() {} }, lucide: { createIcons() {} },
};
vm.createContext(ctx);
vm.runInContext('var window=this.window; function chordNoteName(){return "X";} ' + vox, ctx);
// 1.5.3 과정별 진행 기록 열쇠(shared.js jnyCourseKind·jnyKey와 같은 결과) — 노드 파일이 불러올 때 바로 씀. 샌드박스에 URLSearchParams가 없어 정규식으로 course를 읽음
vm.runInContext('function jnyCourseKind() { var m = /[?&]course=(comping|soloing)/.exec(location.search); return m ? m[1] : "comping"; } function jnyKey(base, kind) { return base + ":" + (kind || jnyCourseKind()); } function jnyExtraPage() { return /[?&]extra=1(&|$)/.test(location.search); }', ctx);   // jnyExtraPage: 추가 노드 주소(extra=1) — 노드가 추가 노드용 칸을 고름(rhythm-basics 등)
vm.runInContext(lib, ctx);
win.chordsLibrary = ctx.window.chordsLibrary || ctx.chordsLibrary;
['tab-render.js', 'fret-gesture.js', 'journey-quiz-kit.js', 'journey-quiz-types.js'].forEach((p) => vm.runInContext(fs.readFileSync(ROOT + p, 'utf8'), ctx));   // 노드20(guitar-techniques)이 쓰는 공용 부품 — 타브악보·지판 주법 감지
if (fs.existsSync(ROOT + 'journey-strum.js')) vm.runInContext('var window=this.window; ' + fs.readFileSync(ROOT + 'journey-strum.js', 'utf8'), ctx);   // 주법·코드진행 재생 공용
vm.runInContext('var window=this.window; ' + src, ctx);
const def = J.def;

(async () => {
  def.build(doc.getElementById('combo-v2-lec-stage'));
  // 엔진 register와 동일 — 표(journey-lesson-durs.js)에 칸 수가 맞는 값이 있으면 그것, 없으면 식(속도감 개선 2026-12-18). NO_TABLE=1이면 식만(표 생성용 측정)
  let tbl = null;
  if (!process.env.NO_TABLE) { try { const T = {}; new Function('window', fs.readFileSync(ROOT + 'journey-lesson-durs.js', 'utf8'))(T); const m = /day=(\d+)&course=(\w+)(&extra=1)?/.exec(process.argv[3] || ''); tbl = m && T.JNY_LESSON_DURS[m[2] + '|' + m[1] + (m[3] ? '|x' : '')]; } catch (e) {} }
  const useTbl = tbl && tbl.length === def.steps.length;
  const durs = def.durs || def.steps.map((st, i) => (useTbl && tbl[i] > 0 ? tbl[i] : CAPTION_LEAD_MS + (st.ms != null ? st.ms : st.est != null ? st.est : 0)));
  const out = [];
  for (let gi = 0; gi < def.groups.length; gi++) {
    for (const i of def.groups[gi]) {
      const st = def.steps[i];
      Q = [];   // 앞 칸의 남은 예약(계속 재생 루프 등)은 엔진이 "다음"에서 지움
      const t0 = now;
      let runEnd = null, done = false;
      if (st.enter) try { st.enter(); } catch (e) { console.log('  ERR enter', e.message); }
      const capMs = capOf(st);   // 엔진 stepCapMs와 동일
      const fsMs = st.failsafe || STEP_FAILSAFE_MS;
      let fsHit = false;
      const run = wait(CAPTION_LEAD_MS).then(() => { try { return Promise.resolve(st.run()).catch((e) => console.log('  ERR run', i, e.message)); } catch (e) { console.log('  ERR run', i, e.message); } }).then(() => { runEnd = now - t0; });
      const fsP = wait(Math.min(fsMs, 60000)).then(() => { fsHit = true; });
      Promise.all([Promise.race([run, fsP]), wait(st.seq ? capMs : 0)]).then(() => { done = true; });   // 엔진: 칸의 끝 = 연출이 끝난 순간(문구 시간·ms를 기다리지 않음)
      await runUntil(() => done, t0 + 70000);
      const actual = now - t0;
      const d = durs[i], diff = actual - d;
      out.push({ i, g: gi, d, actual, runEnd, fsHit: fsHit && runEnd === null, lock: !!st.lock, ms: st.ms, t: String(st.text || '').split(String.fromCharCode(10)).join(' ').slice(0, 26), subs: st._subs || 1 });
    }
  }
  let bad = 0;
  out.forEach((r) => {
    const flag = r.lock ? 'LOCK' : r.fsHit ? 'FAILSAFE' : r.actual - r.d > 150 ? 'EARLY' : r.d - r.actual > 300 ? 'LATE' : 'ok';
    if (flag === 'EARLY' || flag === 'LATE' || flag === 'FAILSAFE') bad++;
    console.log(String(r.i).padStart(2), 'g' + r.g, 'subs' + r.subs, 'ms=' + String(r.ms).padEnd(6), 'new=' + String(r.actual - CAPTION_LEAD_MS).padEnd(6), 'durs=' + String(r.d).padEnd(6), 'actual=' + String(r.actual).padEnd(6), 'run=' + String(r.runEnd).padEnd(6), flag, r.t || '');
  });
  if (process.env.TAG_MS) console.log('JSON' + JSON.stringify(out.map((r) => { const k = r.ms != null ? Math.round((r.ms % 1) * 1e6) : 0; return { i: r.i, tag: k > 0 && k <= TAGS.length ? k : 0, off: k > 0 && k <= TAGS.length ? TAGS[k - 1].off : -1, old: k > 0 && k <= TAGS.length ? TAGS[k - 1].v : r.ms, need: Math.round(r.actual - CAPTION_LEAD_MS), d: r.d, lock: r.lock, fs: r.fsHit, t: r.t }; })));
  console.log(name, 'mismatch', bad);
  process.exit(0);
})();
