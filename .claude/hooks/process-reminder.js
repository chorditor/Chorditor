// UserPromptSubmit 훅 — 수정·계획·쿼리 요청이면 작업 프로세스를 답하기 직전에 다시 상기시킨다.
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { raw += c; });
process.stdin.on('end', () => {
  let prompt = '';
  try { prompt = String(JSON.parse(raw).prompt || ''); } catch (e) { return; }
  const re = /수정|구현|만들|고쳐|고치|바꿔|바꾸|추가해|계획|설계|기획|리팩|쿼리|SQL|작업/i;
  if (!re.test(prompt)) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: '작업 프로세스(docs/engineering-principles.md §0-A): 읽기 → 진단(docs/cases/README.md 먼저, 프론트엔드·백엔드·좋은 코드·기초 네 묶음) → 설계 → 설명(구조 그림·함수 카드·기본기 설명) → 승인 → 구현 → 검증 → 보고. 논의·계획은 오퍼스, 구현은 소넷. 문구·색·숫자 하나처럼 판단할 것이 없는 수정은 예외(공용 파일 동작·저장 데이터·서버·피크·결제는 예외 아님).',
    },
  }));
});
