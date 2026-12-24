// iOS 빌드가 'Mac을 배정받지 못해' 취소된 경우에만 같은 실행을 다시 건다. ios-retry.yml이 부른다.
//  · 판단 근거 = GitHub이 작업에 남기는 알림 문구. 빌드 오류·사람이 누른 취소는 다시 걸지 않음
//  · 다시 건 뒤 Mac을 받으면 끝(그다음은 빌드의 몫). 또 못 받으면 상한까지 반복
//  · 다시 걸어도 실행 번호(=빌드 번호)는 그대로
//  로컬 확인: RUN_ID=<실행 id> DRY_RUN=1 node .github/scripts/ios-retry.js
'use strict';
const REPO = process.env.GITHUB_REPOSITORY || 'chorditor/Chorditor';
const RUN_ID = process.env.RUN_ID;
const DRY_RUN = process.env.DRY_RUN === '1';
const MAX_ATTEMPTS = 4;                 // 처음 1번 + 다시 3번
const POLL_MS = 60 * 1000;
const NOT_ACQUIRED = 'was not acquired by Runner';

async function api(path, method) {
  const headers = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const res = await fetch(path.startsWith('http') ? path : 'https://api.github.com/repos/' + REPO + path, { method: method || 'GET', headers });
  if (!res.ok) throw new Error((method || 'GET') + ' ' + path + ' → ' + res.status);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 지금 시도의 상태: 'waiting'(아직 Mac 대기) / 'acquired'(Mac을 받음) / 'no-runner'(못 받고 끝남) / 'other'(그 밖의 종료)
async function state() {
  const run = await api('/actions/runs/' + RUN_ID);
  const jobs = (await api('/actions/runs/' + RUN_ID + '/jobs')).jobs || [];
  const attempt = run.run_attempt;
  if (jobs.some((j) => (j.steps || []).length > 0)) return { kind: 'acquired', attempt };
  if (run.status !== 'completed') return { kind: 'waiting', attempt };
  for (const j of jobs) {
    const notes = await api(j.check_run_url + '/annotations');
    if (notes.some((n) => String(n.message).includes(NOT_ACQUIRED))) return { kind: 'no-runner', attempt };
  }
  return { kind: 'other', attempt };
}

(async () => {
  if (!RUN_ID) throw new Error('RUN_ID가 없음');
  let retried = 0;   // 이번에 다시 건 시도 번호(새 시도가 보이기 전의 옛 결과를 또 처리하지 않게)
  for (;;) {
    const s = await state();
    console.log('시도 ' + s.attempt + ' — ' + s.kind);
    if (s.kind === 'acquired' || s.kind === 'other') return;
    if (s.kind === 'no-runner' && s.attempt > retried) {
      if (s.attempt >= MAX_ATTEMPTS) throw new Error('Mac을 ' + MAX_ATTEMPTS + '번 모두 배정받지 못함 — 나중에 직접 다시 걸어야 함');
      if (DRY_RUN) return console.log('(DRY_RUN) 다시 걸 대상');
      await api('/actions/runs/' + RUN_ID + '/rerun', 'POST');
      retried = s.attempt;
      console.log('다시 걸었음');
    }
    await sleep(POLL_MS);
  }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
