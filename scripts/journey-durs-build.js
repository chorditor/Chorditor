// 여정 강의 진행 바 칸 길이 표 생성 — 모든 여정·일차·추가 학습을 가상 시계로 재서 journey-lesson-durs.js에 씀(속도감 개선 2026-12-18)
// 사용: node scripts/journey-durs-build.js   — 강의 문구·연출·엔진 타이밍을 바꾼 뒤 다시 실행
//  예전엔 칸마다 ms를 손으로 적어 진행 바 길이를 맞췄음(189곳) — 엔진 규칙이 바뀌면 전부 틀어져서 표로 자동 생성하게 바꿈
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..') + '/';
const FILES = {
  comping: { 1: 'fretboard-reading', 2: 'note-names', 3: 'chord-first', 4: 'stroke-basics', 5: 'little-star', 6: 'cg-chords', 7: 'minor-chords', 8: 'f-chord', 9: 'strum-expand', 10: 'waltz-68', 11: 'money-calypso', 12: 'triads', 13: 'diatonic', 14: 'dominant7', 15: 'pentatonic-forms', 16: 'pentatonic-forms', 17: 'pentatonic-forms', 18: 'pentatonic-forms', 19: 'pentatonic-forms', 20: 'guitar-techniques', 21: 'pentatonic-diagonal' },
  soloing: { 1: 'fretboard-reading', 2: 'note-names', 3: 'tab-chromatic', 4: 'rhythm-basics', 5: 'pentatonic-forms', 6: 'pentatonic-forms', 7: 'pentatonic-forms', 8: 'pentatonic-forms', 9: 'pentatonic-forms', 10: 'rhythm-apply', 11: 'rhythm-apply', 12: 'guitar-techniques', 13: 'pentatonic-diagonal', 14: 'major-forms', 15: 'major-forms', 16: 'major-forms', 17: 'power-chords', 18: 'solo-chords', 19: 'triads', 20: 'dominant7', 21: 'diatonic' },
};
const EXTRA = { soloing: [4, 10, 11, 14, 15, 16], comping: [4, 5, 9, 10, 11] };   // 추가 학습(반대 여정 유저) — shared.js jnyExtraList
const runs = [];
for (const c of ['comping', 'soloing']) for (const d in FILES[c]) {
  runs.push([FILES[c][d], '?day=' + d + '&course=' + c]);
  if (EXTRA[c].includes(+d)) runs.push([FILES[c][d], '?day=' + d + '&course=' + c + '&extra=1']);
}
const table = {}, manual = [];
for (const [file, q] of runs) {
  let outp = '';
  try { outp = execFileSync('node', [ROOT + 'scripts/journey-lesson-timing.js', file, q], { env: Object.assign({}, process.env, { TAG_MS: '1', NO_TABLE: '1' }), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { outp = e.stdout || ''; }
  const line = outp.split('\n').find((l) => l.startsWith('JSON'));
  if (!line) { manual.push(file + q + ' 측정 실패'); continue; }
  const rows = JSON.parse(line.slice(4));
  rows.forEach((r) => { if (r.fs) manual.push(file + q + ' 칸' + r.i + ' FAILSAFE(연출이 안 끝남 — 입력 대기 등. 표에 0 → 엔진이 식으로 계산)'); });
  const m = /day=(\d+)&course=(\w+)(&extra=1)?/.exec(q);
  table[m[2] + '|' + m[1] + (m[3] ? '|x' : '')] = rows.map((r) => (r.fs || r.lock ? 0 : Math.ceil((r.need + 500) / 10) * 10));
}
const out = '// 자동 생성 — node scripts/journey-durs-build.js (손으로 고치지 말 것)\n' +
  '// 여정 강의 진행 바 칸 길이(ms, 문구 선행 포함) — 가상 시계로 잰 실제 길이(scripts/journey-lesson-timing.js). 열쇠 = 여정|일차(|x = 추가 학습)\n' +
  '// 강의 문구·연출을 바꾸면 다시 생성. 칸 수가 다르면 엔진이 이 표를 쓰지 않고 식으로 계산(journey-lesson.js register). 0 = 입력 대기 등 잴 수 없는 칸(식으로 계산)\n' +
  'window.JNY_LESSON_DURS = ' + JSON.stringify(table).replace(/\],"/g, '],\n  "').replace(/^\{/, '{\n  ').replace(/\}$/, '\n}') + ';\n';
fs.writeFileSync(ROOT + 'journey-lesson-durs.js', out);
console.log('variants', Object.keys(table).length);
manual.forEach((m) => console.log('MANUAL', m));
