// UserPromptSubmit 훅 — 원인·버그 질문이면 CLAUDE.md 규칙 0-9를 답하기 직전에 다시 상기시킨다.
// stdin: {"prompt": "...", ...}  /  stdout: hookSpecificOutput.additionalContext (해당 없으면 아무것도 출력 안 함)
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { raw += c; });
process.stdin.on('end', () => {
  let prompt = '';
  try { prompt = String(JSON.parse(raw).prompt || ''); } catch (e) { return; }
  const re = /원인|버그|오류|에러|왜|안\s*들|안\s*돼|안\s*되|안\s*나|제보|진단|조사|가능성/;
  if (!re.test(prompt)) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: 'CLAUDE.md 규칙 0-9: 원인·동작을 답하기 전에 화면이 불러오는 파일(외부 CDN 포함)·관련 함수 정의와 호출처 전부·앱↔서버 연결(RPC·fetch·await)·플랫폼 설정(Capacitor·iOS·Android 네이티브)·같은 원인이 닿는 다른 화면을 끝까지 읽고, 읽은 것만 사실로 말할 것. 못 읽은 것은 "미확인" 표시, 외부 자료는 출처와 함께 구분.',
    },
  }));
});
