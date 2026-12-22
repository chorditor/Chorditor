// PreToolUse 훅 — 코드 파일을 고치기 직전에 승인·모델을 확인하게 한다(알림만, 막지 않음).
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { raw += c; });
process.stdin.on('end', () => {
  let file = '';
  try { file = String(JSON.parse(raw).tool_input.file_path || '').replace(/\\/g, '/'); } catch (e) { return; }
  if (!/\.(js|ts|html|css|sql|java|swift)$/i.test(file)) return;
  if (/\/(scratchpad|hub|\.claude)\//i.test(file)) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: '코드 수정 전 확인(docs/engineering-principles.md §0-A): ① 사용자가 승인한 계획이 있는가(판단할 것 없는 작은 수정은 예외) ② 구현 모델은 소넷인가 ③ 계획에 없는 판단이면 멈춘다.',
    },
  }));
});
