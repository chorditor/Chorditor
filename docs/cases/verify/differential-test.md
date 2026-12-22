# 고치기 전후 비교 검사

- **상태:** 사용 중
- **증상:** 자동 테스트가 없어 "그대로인지" 확인할 수 없음
- **관련 함수·파일:** `scripts/journey-quiz-diff.js`, `scripts/journey-engine-sim.js`
- **원인:** -
- **기본기:** 차분 테스트, 시드 고정, 불변식
- **고친 방법:** 같은 입력을 옛 코드와 새 코드에 넣고 기록 비교. 옛 코드 기준은 git worktree에서 `_dev`로 맞춰 저장
- **확인:** 퀴즈 93판. 지판 읽기 노드는 옛 코드끼리도 흔들림
- **다시 볼 때:** 리팩터링, 공용 파일 수정
- **더 깊게:** `docs/learning/journey-lesson-engine-notes.md` §11
