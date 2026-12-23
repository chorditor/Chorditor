# 사례집 — 찾아보기

작업 프로세스(`docs/engineering-principles.md` §0-A) 2번 진단에서 먼저 본다. 원칙은 "무엇을 지키나", 사례는 "우리 앱에서 있었던 일", 학습 노트(`docs/learning/`)는 "왜 그런지 깊게".

- 새 사례는 사용자 승인 뒤에 `_template.md` 양식으로 추가하고 이 표에 한 줄 넣는다. 같은 원인이면 기존 파일에 덧붙인다.
- 아직 안 고친 보안·피크 허점은 `hub/cases-private/`에 둔다(저장소 공개).

## 프론트엔드

| 증상 | 기본기 | 사례 |
|---|---|---|
| 건너뛰기 중에 다른 칸으로 이동하면 강의가 꼬임 | 상태 기계(불가능한 상태는 만들 수 없게) | [스위치 6개를 상태 하나로](frontend/state-machine-over-flags.md) |
| 노래가 도는 문구를 터치하면 반응이 없고 몇 초 멎었다 이어짐 | 단일 진실 공급원 | [시계가 둘이라 노래가 멈춤](frontend/two-clocks.md) |
| 다음 문제로 넘어갔는데 앞 문제의 코드·스트로크 소리가 남 | 세대 번호(예약할 때의 번호와 지금 번호가 다르면 버림) | [늦게 도착한 소리 버리기](frontend/late-callback-generation.md) |
| [제출하기]를 두 번 톡톡 누르면 정답을 못 보고 다음 문제로 넘어감 | 연타 거르기(스로틀) | [연타로 정답 화면이 지나감](frontend/double-tap-after-button-change.md) |
| 완주 화면의 아직 안 보이는 [돌아가기]가 눌림. 나가는 중 뒤로가기를 또 누르면 확인 창이 다시 뜸 | 상태 가드(나가는 중이면 받지 않음) | [나가는 중·안 보이는 버튼이 입력을 받음](frontend/input-while-leaving.md) |
| 백그라운드에서 돌아오면 옛 피크 숫자·남은 시간이 보이고, 자정을 넘기면 출석 문구가 어제 것으로 남음 | 원본과 복사본, 낡은 값 가리기, 늦은 응답 버리기 | [돌아왔을 때 낡은 값](frontend/stale-value-on-return.md) |
| 뒤로가기로 돌아오면 강의 화면이 비어 있거나, 방금 끝낸 미션이 완료로 안 보임 | 페이지 생명주기 이해 | [되살아난 페이지가 빈 화면·옛 화면](frontend/restored-page-is-stale.md) |

## 백엔드

| 증상 | 기본기 | 사례 |
|---|---|---|
| 화면의 옛 피크 숫자를 보고 사용을 시도할 수 있음 | 서버가 지금 값으로 다시 판단 | [화면은 안내, 결정은 서버](backend/server-decides.md) |
| 미션을 끝냈는데 출석 도장이 빠지고 "0개만 더 완료하면"이라고 나옴 | 답을 받은 뒤 완료로 기록, 재시도와 멱등성 | [답을 받기 전에 완료로 적음](backend/marked-done-before-answer.md) |
| 기존 유저가 온보딩 화면에서 못 나감 | 스키마 호환성(옛 앱과 새 DB가 같이 산다) | [컬럼을 지워 옛 앱 유저가 온보딩에 갇힘](backend/drop-column-old-app.md) |
| 테이블은 잠겨 있는데 그 테이블로 만든 뷰는 누구나 조회 가능 | 인가(화면이 아니라 DB에서 막기) | [뷰가 행 권한 검사를 우회](backend/view-bypasses-access-rule.md) |
| 재설치 뒤 훈련 시간이 0으로 초기화됨 | 병합(큰 값 유지), 단일 진실 공급원 | [기기 값이 서버 누적 통계를 덮음](backend/stats-overwritten-by-device.md) |

## 좋은 코드

| 증상 | 기본기 | 사례 |
|---|---|---|
| 규칙 하나를 바꾸려면 파일 19개를 고쳐야 하고, 고친 내용이 일부에만 감 | 중복 제거, 계층 분리, 깊은 모듈, 영향 범위 | [퀴즈 엔진 19벌을 1벌로](code/one-engine-not-nineteen.md) |
| 노드가 늘어도 타이밍 규칙은 한 곳에서 바꿔야 함 | 관심사 분리 | [대본과 감독 나누기](code/script-and-director.md) |
| 여러 노드 문제를 섞으면 `type`만 보고는 누가 그릴지 모름 | 이름공간·데이터의 약속(스키마) | [같은 이름 `fill`의 다른 뜻](code/same-name-different-meaning.md) |
| 노드마다 다른 주법 값을 버그로 보고 바꿨다가 되돌림 | 주석에 "왜" 남기기, 고치기 전 결정 기록 찾기 | [이유 있는 차이와 실수 구분](code/intended-or-accidental-difference.md) |

## 기초

| 증상 | 기본기 | 사례 |
|---|---|---|
| 알람 전체를 매번 훑음 | 우선순위 큐(이진 힙), O(log n) | [가장 이른 알람을 힙으로 찾기](basics/heap-for-earliest.md) |
| 반복이 스스로 다시 예약하면 터치 한 번이 끝나지 않을 수 있음 | 종료 보장(상한) | [끝나지 않는 반복 막기](basics/guaranteed-termination.md) |
| 빠진 점 고르기가 모든 조합을 봄 | 완전 탐색·비트마스크, 복잡도는 n의 크기와 함께 | [2ⁿ이어도 괜찮은 경우](basics/exhaustive-search-when-small.md) |
| 보기 순서가 치우치면 정답이 짐작됨 | 피셔-예이츠, O(n) | [공평하게 섞기](basics/fair-shuffle.md) |
| 저장·문제 만들기가 O(n²)·O(n³)로 보임 | "얼마나 큰가 × 얼마나 자주" | [더 빠르게 만들지 않는 판단](basics/do-not-optimize-small.md) |
| 다음 알람이 아직 안 걸렸는데 "알람 없음"으로 판단 | 마이크로태스크와 작업(setTimeout)의 순서 | [약속(Promise)이 끝나기 전에 판단](basics/promise-order.md) |

## 검증

| 증상 | 기본기 | 사례 |
|---|---|---|
| 자동 테스트가 없어 "그대로인지" 확인할 수 없음 | 차분 테스트, 시드 고정, 불변식 | [고치기 전후 비교 검사](verify/differential-test.md) |
| 검사가 실패했을 때 검사가 틀렸는지 앱이 틀렸는지 가려야 함(양쪽 다 있었음) | 검사 기준도 코드 | [검사가 틀린 경우](verify/wrong-test-criteria.md) |
