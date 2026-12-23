// ═══════════════════════════════════════════════════════════════
// journey.js — 나의 기타 여정 (경로 화면) — UI 껍데기
// 6줄 사인파 곡선 + 교차점 노드(눕힌 디스크). 노드 = 설명 노드(순번 숫자 — journey-numbers.js) · 퀴즈 노드('1-1' 작은 숫자) · 7개마다 피크상자 노드(노드 늘리기 2026-11-24, 별 호는 보류).
// 노드를 누르면 말풍선(제목 + 시작하기/퀴즈 풀기 → 노드 강의·퀴즈). 잠긴 노드 = 자물쇠, 타이머 노드 = 남은 시간(누르면 피크 즉시 해금).
// 노드 x/y와 줄 곡선은 같은 사인 함수로 계산한다.
// ═══════════════════════════════════════════════════════════════

const JNY_N = 4;          // 반 파장당 노드 수
const JNY_S = 96;         // 노드 간격(px)
const JNY_Y0 = 40;        // 첫 노드 y (헤더 카드 아래부터의 값)
const JNY_REF_W = 360;
// 노드 p의 y — 추가 노드(정식 노드 뒤)는 '추가 학습' 머리 칸 하나만큼 내려 둠(구역 구분)
function jnyNodeY(p) { return JNY_Y0 + p * JNY_S + (p >= JNY_MAIN_LEN ? JNY_S : 0); }

// 코스 노드 목록 — shared.js JNY_COURSES로 옮김(1.5.3: 강의 페이지·여정 선택창도 같은 목록을 씀). 순번(0부터) = 일차 - 1
//  id = 노드 강의 파일 이름(journey-lessons/<id>.js)이자 진행 기록 열쇠(과정별 — shared.js jnyKey)
const JNY_COURSE_COMPING = JNY_COURSES.comping;
const JNY_COURSE_SOLOING = JNY_COURSES.soloing;
// 지금 걷는 코스 — 커리큘럼 선택 화면에서 고른 갈래(shared.js getCurrentCurriculum). 솔로잉이면 솔로 목록, 그 외는 코드반주
const JNY_COURSE_KIND = (typeof getCurrentCurriculum === 'function' && getCurrentCurriculum().kind === 'soloing') ? 'soloing' : 'comping';
const JNY_COURSE = JNY_COURSE_KIND === 'soloing' ? JNY_COURSE_SOLOING : JNY_COURSE_COMPING;
const JNY_COUNT = JNY_COURSE.length;   // 노드 수 = 코스 목록 길이(하드코딩 금지 — 사용자 지정 2026-11-20). 노드를 추가하면 목록만 늘리면 됨
const JNY_STARS_KEY = jnyKey('jnyStars', JNY_COURSE_KIND);   // 1.5.3: 진행 기록은 과정별 열쇠(shared.js jnyKey)
const JNY_CHAL_TOP = 40;    // 챌린지 완주 라벨 윗변(노드 중심에서 px)
const JNY_BUBBLE_W = 240;   // 말풍선 폭(px)
// ⚠ DEV ONLY(사용자 지정 2026-11-25) — dev 빌드(APP_VERSION에 '_dev')는 이 기기 여정 기록을 한 번 '전부 클리어(진행도 100%)'로 맞춤(확인용).
//  두 코스 모두: 모든 노드 설명 들음 + 퀴즈 1·2·3 클리어(퀴즈 없는 노드는 설명만), 완료 시각 7시간 전(타이머 없이 열린 상태).
//  상자 받음·강의 위치·처음 본 연출·이어 풀기 기록은 지움(상자는 받을 수 있는 상태로). 고른 여정(chorditor_curriculum)은 그대로.
//  (이전: 'n32-v1' = 3-2까지 클리어, 'reset-v1' = 전체 초기화)
//  한 번만(JNY_DEV_SEED 값이 바뀌면 다시) — 그 뒤 진행은 그대로 남음. 출시 때 _dev를 떼면 자동으로 꺼짐
const JNY_DEV_SEED = 'all-clear-v2';   // v2(1.5.3): 과정별 열쇠에 시드
// jnyDev()는 shared.js로 옮김(1.5.3 — 여정 지도 상태 계산과 같이)
(function jnyDevSeed() {
  if (!jnyDev()) return;
  try {
    if (localStorage.getItem('jnyDevSeed') === JNY_DEV_SEED) return;
    const past = Date.now() - 7 * 60 * 60 * 1000;
    JNY_KINDS.forEach(function (kind) {
      const stars = {}, lec = {}, done = {};
      JNY_COURSES[kind].forEach(function (it) { stars[it.id] = it.noQuiz ? 1 : 3; lec[it.id] = past; done[it.id] = past; });
      localStorage.setItem(jnyKey('jnyStars', kind), JSON.stringify(stars));
      localStorage.setItem(jnyKey('jnyLecDone', kind), JSON.stringify(lec));
      localStorage.setItem(jnyKey('jnyDoneAt', kind), JSON.stringify(done));
      localStorage.removeItem(jnyKey('jnyUnlockAtId', kind));
      localStorage.removeItem(jnyKey('jnyLessonHeard', kind));   // 강의 위치(1.5.3 과정별)
    });
    ['jnyStar1At', 'jnyUnlockAt', 'jnyUnlockAtId', 'jnyBoxClaimed', 'jnyLessonHeard'].forEach(function (k) { localStorage.removeItem(k); });
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('jnyQuizSess:') === 0 || k.indexOf('jnySeen:') === 0) localStorage.removeItem(k); });
    localStorage.setItem('jnyDevSeed', JNY_DEV_SEED);
  } catch (e) {}
})();
// ⚠ DEV ONLY — 디버그 패널 '여정 노드 초기화'(shared.js). 이 기기의 여정 진행을 0으로(두 코스 모두): 별·설명 들음·완료 시각·피크 해제·상자 수령·강의 위치·이어 풀기·처음 본 연출 기록을 지움.
//  지도 연출(채움·열림) 확인용 — 지운 뒤 노드를 하나씩 깨며 확인. 고른 여정은 그대로. 위 dev 시드는 다시 돌지 않게 현재 값으로 표시해 둠
function jnyDevResetNodes() {
  if (!jnyDev()) return false;
  try {
    ['jnyStars', 'jnyLecDone', 'jnyDoneAt', 'jnyStar1At', 'jnyUnlockAt', 'jnyUnlockAtId', 'jnyBoxClaimed', 'jnyLessonHeard'].forEach(function (k) { localStorage.removeItem(k); });
    JNY_REC_KINDS.forEach(function (kind) { JNY_PROG_BASES.concat(['jnyLessonHeard']).forEach(function (b) { localStorage.removeItem(jnyKey(b, kind)); }); localStorage.removeItem('jnyMigratedIds:' + kind); });   // 1.5.3 과정별 기록(추가 노드 포함)
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('jnyQuizSess') === 0 || k.indexOf('jnySeen:') === 0 || k.indexOf('jnyCourseDoneSeen:') === 0 || k.indexOf('jnyChal:') === 0) localStorage.removeItem(k); });   // 여정 완료 화면도 다시 보이게
    localStorage.setItem('jnyDevSeed', JNY_DEV_SEED);
  } catch (e) { return false; }
  if (document.getElementById('journey-nodes')) renderJourney();
  return true;
}
// ── 지도 상태 계산 = shared.js jnyCourseView(지금 과정) — 1.5.3 리팩터링으로 옮김(규칙 설명도 거기). 아래 이름들은 지도 화면 코드가 그대로 부르도록 남긴 연결
const JNY_VIEW = jnyCourseView(JNY_COURSE_KIND);
function jnyStars(i) { return JNY_VIEW.stars(i); }

// ── 노드 늘리기(2026-11-24, hub/submissions/2026-11-24_dev-plan_journey-node-expansion.md) ──
//  코스 노드(JNY_COURSE, 이하 '묶음') 하나 = 설명 노드 + 퀴즈 노드 1·2·3(퀴즈 노드 k = 예전 별 k 퀴즈). 퀴즈 없는 노드(noQuiz)는 설명 노드만.
//  설명·퀴즈 노드를 합쳐 7개마다 피크상자 노드(7개 셈에 안 넣음). 지도에 그리는 순서 = JNY_FLAT.
//  저장: 퀴즈 노드 k 클리어 = jnyStars[id] ≥ k(그대로) / 설명 들음 = jnyLecDone[id](강의 엔진이 기록) / 묶음 완료 시각 = jnyDoneAt[id](퀴즈 3 클리어, 퀴즈 없는 노드는 설명 끝) / 상자 수령 = jnyBoxClaimed['코스:순번']
// 추가 노드(여정 구조 개편 2026-12-17) — 메인 여정을 100% 마치면 정식 노드 아래에 '추가 학습' 구역으로 이어 그림. 반대편 여정에만 있는 노드, 기록 공간 따로('…-x').
//  지도 항목에 x: true. 타이머·피크상자 없음, 진행도(배너·승급시험)에 안 들어감, 순서는 지킴(앞 추가 노드를 끝내야 다음이 열림)
const JNY_XVIEW = jnyCourseView((JNY_COURSE_KIND === 'soloing' ? 'comping' : 'soloing') + JNY_EXTRA_SUFFIX);
const JNY_MAIN_LEN = JNY_VIEW.flat.length + 1;   // 정식 구역 칸 수(정식 노드 + 완결 노드 하나) — 그 뒤 칸이 추가 노드
// 완결 노드(type 'final', 사용자 지정 2026-12-17) — 정식 노드 끝(21-3 다음)에 하나. 챌린지 노드(journey-lessons/challenge.js). 추가 학습 끝엔 없음(설명만이라 — 2026-12-17)
//  메인 여정을 전부 클리어하면 열림. 진행도·피크상자 셈에는 안 들어감(JNY_VIEW 밖에서 붙임). 번호 없이 깃발 아이콘
function jnyMainDone() { const c = JNY_VIEW.progressCount(); return c.all > 0 && c.done >= c.all; }
// ⚠ DEV ONLY(사용자 지정 2026-12-17) — dev 빌드(APP_VERSION에 '_dev')는 잠금 순서를 우회: 추가 학습 구역을 늘 보이고, 잠긴 설명·퀴즈 노드도 눌러서 바로 들어감
//  (지도의 잠금 모양은 그대로 — 잠금 표시도 확인할 수 있게). 타이머 노드는 그대로(dev는 피크 해제가 소모 없이 열림). 출시 때 _dev를 떼면 자동으로 꺼짐
function jnyDevOpen() { return jnyDev(); }
function jnyBuildFlat() {
  const main = JNY_VIEW.flat.concat([{ type: 'final' }]);
  if (!(jnyMainDone() || jnyDevOpen())) return main;
  return main.concat(JNY_XVIEW.flat.map(function (it) { return Object.assign({ x: true }, it); }));
}
function jnyFinalOpen() { return jnyMainDone() || jnyDevOpen(); }   // DEV: 챌린지 노드 시험용으로 여정을 안 마쳐도 열림(2026-12-22 사용자 지정) — 출시 빌드는 여정 완료 뒤
let JNY_FLAT = jnyBuildFlat();   // 지도에 그리는 순서(설명·퀴즈·상자 노드 + 추가 노드) — 그릴 때마다 다시(그 사이 메인 여정을 마칠 수 있음)
function jnyViewOf(it) { return it && it.x ? JNY_XVIEW : JNY_VIEW; }
// 지도에 보이는 노드 번호 — 추가 노드는 정식 노드 다음 번호부터 이어서(사용자 지정 2026-12-17: 21개면 22부터)
function jnyNodeNum(it) { return (it.x ? JNY_COURSE.length : 0) + it.d + 1; }
const JNY_LEC_KEY = jnyKey('jnyLecDone', JNY_COURSE_KIND);
const JNY_BOX_KEY = 'jnyBoxClaimed';
function jnyBoxKey(b) { return JNY_VIEW.boxKey(b); }
function jnyLecDone(d) { return JNY_VIEW.lecDone(d); }
function jnyUnitDone(d) { return JNY_VIEW.unitDone(d); }
function jnyBoxClaimed(b) { return JNY_VIEW.boxClaimed(b); }
function jnyItemDone(it) { return it.type === 'final' ? false : jnyViewOf(it).itemDone(it); }   // 완결 노드는 아직 할 것이 없어 클리어 없음

// ── 잠금·6시간 타이머 (노드 경제 기획안 §1-2 — 해금 시점만 노드 늘리기 기획안 §3으로 바뀜) ──
//  설명 노드: 잠금 = 직전 묶음 미완료. 직전 묶음을 끝낸 순간 + 6시간이 열림 시각, 그 전까지 타이머. 퀴즈 노드에는 타이머 없음(앞 노드만 끝내면 열림).
//  즉시 해금: 피크 5 → 7 → 10 → 10…(해금 단계). 타이머를 온전히 보낸 노드가 하나라도 생기면 단계는 처음(5)으로.
//  저장: 이 기기 localStorage — jnyDoneAt[노드 id](묶음 완료 시각, 노드 퀴즈·강의가 기록) / jnyUnlockAtId[노드 id](피크로 해제한 시각).
//  서버 동기화(B2, supabase/journey_progress.sql): 홈 진입 때 jnySyncProgress가 기기 기록을 올리고 서버 값(시각 = 서버에 처음 들어온 서버 시각)으로 덮는다.
//  타이머 비교는 jnyNow()(기기 시각 + 서버와의 차이)로 — 기기 시계를 돌려도 서버 시각 기준으로 계산. 피버타임(부스트)은 아직 없음
const JNY_STAR1_KEY = jnyKey('jnyDoneAt', JNY_COURSE_KIND);   // 이름은 옛 그대로(별 1 시각 → 묶음 완료 시각으로 뜻이 바뀜)
const JNY_UNLOCK_KEY = jnyKey('jnyUnlockAtId', JNY_COURSE_KIND);   // 노드 id 기준(2026-11-26). 옛 'jnyUnlockAt'은 과정 안 순번 기준이라 코드반주·솔로가 섞였음 → 아래에서 한 번 옮김
const JNY_SKEW_KEY = 'jnyClockSkew';      // 서버 시각 − 기기 시각(ms), 동기화 때 갱신
// jnyNow()는 shared.js로 옮김(같은 열쇠 jnyClockSkew)
(function jnyMigrateUnlock() {   // 옛 순번 기록 → 지금 과정의 노드 id로(여정 미출시라 기록은 개발 기기에만 있음)
  try {
    const old = JSON.parse(localStorage.getItem('jnyUnlockAt') || 'null');
    if (!old) return;
    const cur = JSON.parse(localStorage.getItem('jnyUnlockAtId') || '{}') || {};   // 옛(과정 구분 전) 열쇠로 — 과정별 나누기는 shared.js jnyMigrateLegacy
    Object.keys(old).forEach(function (i) { const it = JNY_COURSE[Number(i)]; if (it && !cur[it.id]) cur[it.id] = old[i]; });
    localStorage.setItem('jnyUnlockAtId', JSON.stringify(cur));
    localStorage.removeItem('jnyUnlockAt');
  } catch (e) {}
})();
// 6시간·해금 비용·jnyLoad는 shared.js(JNY_WAIT_MS·JNY_UNLOCK_COSTS·jnyLoad)
function jnyOpenAt(i) { return JNY_VIEW.openAt(i); }
function jnyNodeState(i) { return JNY_VIEW.nodeState(i); }
function jnyItemState(it, p) {
  if (it && it.type === 'final') return jnyFinalOpen() ? 'open' : 'locked';
  return it && it.x ? JNY_XVIEW.itemState(it, p - JNY_MAIN_LEN) : JNY_VIEW.itemState(it, p);
}
function jnyUnlockCost() { return JNY_VIEW.unlockCost(); }
function jnyFmtLeft(ms) {   // 5:59:59
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
// 자물쇠 아이콘(lucide lock 모양을 인라인으로 — 리사이즈 다시 그리기에도 lucide.createIcons 없이 보이게)
// 퀴즈 노드 글자 크기 — 'N-k'(설명 노드 순번-퀴즈 단계)를 설명 노드 숫자(38)보다 살짝 작게(사용자 지정 2026-11-24, 덤벨 아이콘 대신)
const JNY_FLAG_SVG = '<svg class="journey-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/></svg>';   // 완결 노드 깃발(lucide flag)
const JNY_QUIZ_NUM_PX = 26;   // 2026-11-25 30 → 26(퀴즈 노드 디스크 58×44에 맞춰 조금 더 작게)
const JNY_LOCK_SVG ='<svg class="journey-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

// 타이머 글자 1초마다 갱신. 다 되면 경로를 다시 그려 열림 상태로
let _jnyTick = null;
function jnyTickTimers() {   // 1초마다 + 앱에 돌아온 순간
  const els = document.querySelectorAll('#journey-nodes .journey-timer');
  if (!els.length) { clearInterval(_jnyTick); _jnyTick = null; return; }
  const now = jnyNow();
  let ended = false;
  els.forEach(function (el) {
    const left = Number(el.dataset.openAt) - now;
    if (left <= 0) ended = true; else el.textContent = jnyFmtLeft(left);
  });
  if (ended && !_jnyLaterTimer) jnyRedraw();   // 이미 미뤄 둔 다시 그리기가 있으면 거기서 함께 반영
}
function jnyTickStart() {
  clearInterval(_jnyTick);
  _jnyTick = null;
  if (!document.querySelector('#journey-nodes .journey-timer')) return;
  _jnyTick = setInterval(function () { if (!document.hidden) jnyTickTimers(); }, 1000);
}

// 타이머 중인 노드를 누름 → 앱 공용 피크 소모 확인 모달(리하모니·스케일 훈련 진입과 같은 방식: 제목 + 피크 아이콘 "-N" + [취소][시작하기])
function jnyAskUnlock(i) {
  if (typeof showLeavePracticeModal !== 'function') return;
  const cost = jnyUnlockCost();
  jnyTrack('journey_unlock_prompted', { node_id: JNY_COURSE[i] ? JNY_COURSE[i].id : null, day: i + 1, cost: cost });
  showLeavePracticeModal(function () { jnyUnlock(i, cost); }, {
    title: '지금 바로 열까요?',
    desc: '<span class="peak-confirm-body"><img src="image/peak.svg" alt="피크"><span class="peak-confirm-count">-' + cost + '</span></span>'
      + '<span class="journey-unlock-note">피크를 소모해서<br>기다림 없이 진도를 나가요!</span>',
    stopText: '취소',
    continueText: '시작하기',
    confirmOnPrimary: true,
    sfx: null,   // 노드 탭 소리가 이미 났음
  });
}
async function jnyUnlock(i, cost) {
  if (jnyNodeState(i) !== 'timer') { renderJourney(); return; }   // 시트를 띄운 사이 타이머가 끝남
  if (typeof APP_VERSION !== 'undefined' && APP_VERSION.includes('_dev')) {
    // DEV 빌드: 공용 consumePeak는 소모 없이 통과(shared.js 규칙) → 화면 숫자만 흉내(퀴즈와 같은 방식, 서버·로컬 잔액은 그대로)
    if (typeof _peakState !== 'undefined') {
      if ((_peakState.balance || 0) < cost) { if (typeof openPeakBuffer === 'function') openPeakBuffer('journey'); return; }
      _peakState = Object.assign({}, _peakState, { balance: (_peakState.balance || 0) - cost });
      if (typeof renderPeakBadge === 'function') renderPeakBadge();
    }
  } else if (typeof consumePeak === 'function' && !(await consumePeak(cost, 'journey'))) return;   // 부족하면 consumePeak가 부족 안내를 띄움
  const o = jnyLoad(JNY_UNLOCK_KEY);
  if (JNY_COURSE[i]) o[JNY_COURSE[i].id] = Date.now();   // 서버 동기화 때 서버 시각으로 바뀜
  jnyTrack('journey_unlocked_by_peak', { node_id: JNY_COURSE[i] ? JNY_COURSE[i].id : null, day: i + 1, cost: cost });
  try { localStorage.setItem(JNY_UNLOCK_KEY, JSON.stringify(o)); } catch (e) {}
  renderJourney();
  if (JNY_COURSE[i]) jnyStartNode(i);   // 내용이 있는 노드면 바로 시작
}
// ⏸ 별 표시 보류(노드 늘리기 2026-11-24) — 아래 별 호는 지금 그리지 않음(renderJourney에서 부르지 않음). 별 시스템을 되살릴 때 다시 씀
// 노드 아래 별 3개 — 노드 아래 테두리에 겹쳐(오버레이) 호(arc) 모양으로: 가운데 별이 가장 아래, 양옆 별은 노드 곡선을 따라 올라가며 안쪽으로 5° 기울임.
//  딴 별 = 노랑, 못 딴 별 = 빈 별(노드 옆면과 같은 회색 — 잠긴 노드에도 표시, 노드 경제 기획안 §1-7).
//  모양: 꼭짓점이 둥근 별(같은 색 굵은 선 + 둥근 이음). 입체감: 아래로 2px 내린 진한 바닥층 + 위가 밝은 그라데이션 앞면 + 왼쪽 위 반사광
const JNY_STAR_PATH = 'M12 3.2l2.6 5.3 5.8.85-4.2 4.1 1 5.8L12 16.5l-5.2 2.75 1-5.8-4.2-4.1 5.8-.85z';
function jnyStarDefs() {   // 그라데이션은 경로 화면에 한 번만
  return '<svg class="journey-star-defs" width="0" height="0" aria-hidden="true"><defs>' +
    '<linearGradient id="jstar-on" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE36B"/><stop offset="1" stop-color="#F2BE00"/></linearGradient>' +
    '<linearGradient id="jstar-off" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6F5F2"/><stop offset="1" stop-color="#E3E1DC"/></linearGradient>' +
    '</defs></svg>';
}
function jnyStarsHtml(x, y, n) {
  let h = '';
  [[-24, 26, 5], [0, 32, 0], [24, 26, -5]].forEach(function (p, k) {   // [가로 위치, 노드 중심에서 아래로, 기울기°] — 노드(68×52) 아래 테두리(중심+26~34)에 걸침. 양옆 별만 안쪽(가운데 쪽)으로 5°
    const on = k < n;
    h += '<svg class="journey-star' + (on ? ' is-on' : '') + '" viewBox="0 0 24 24" aria-hidden="true" style="left:' + (x + p[0]).toFixed(1) + 'px;top:' + (y + p[1]) + 'px;transform:translate(-50%, -50%) rotate(' + p[2] + 'deg)">' +
      '<path class="journey-star-base" d="' + JNY_STAR_PATH + '" transform="translate(0 1.6)"/>' +
      '<path class="journey-star-face" d="' + JNY_STAR_PATH + '" fill="url(#jstar-' + (on ? 'on' : 'off') + ')" stroke="url(#jstar-' + (on ? 'on' : 'off') + ')"/>' +
      '<path class="journey-star-shine" d="M9.6 9.3l1.6-3.1"/>' +
      '</svg>';
  });
  return h;
}

// 지도에 그리는 내용의 요약(노드마다 잠금·타이머·완료) — 서버와 맞춘 뒤 달라졌을 때만 다시 그리려고
let _jnyDrawnSig = null;
let _jnyLaterTimer = null;   // 지도가 가려져 있는 동안 온 변경 — 다시 보이면 그림
// 말풍선이 열려 있거나, 창·안내 화면이 지도를 덮고 있거나, 다른 화면으로 나가는 중. 창 종류를 나열하지 않고 '지도 가운데를 누르면 지도가 눌리는가'로 봄
function jnyMapCovered() {
  if (_jnyBubbleIdx >= 0 || document.querySelector('.app-shell.project-exit')) return true;
  const sc = document.getElementById('journey-nodes')?.closest('.journey-body, .journey-page .cd-body');
  if (!sc) return false;
  const r = sc.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, (Math.max(r.top, 0) + Math.min(r.bottom, window.innerHeight)) / 2);
  return !!top && !sc.contains(top);
}
function jnyMapSig() {
  return jnyBuildFlat().map(function (it, p) {
    const st = jnyItemState(it, p);
    return st + (jnyItemDone(it) ? '+' : '') + (st === 'timer' ? '@' + jnyOpenAt(it.d) : '') + (it.type === 'final' ? '#' + jnyChalCount(JNY_COURSE_KIND) : '');
  }).join(',');
}
// 보던 중에 다시 그리기 — 열려 있던 말풍선은 다시 엶(새로 클리어한 노드 연출이 시작되면 열지 않음)
function jnyRedraw() {
  const i = _jnyBubbleIdx;
  renderJourney();
  if (i >= 0 && !_jnyRenderPending && !document.querySelector('#journey-nodes .journey-node--prefill')) jnyOpenBubble(i);
}
function jnyRedrawIfChanged() {
  const nodesEl = document.getElementById('journey-nodes');
  if (!nodesEl || !nodesEl.parentElement.clientWidth) return;   // 다른 탭 — 홈 탭을 열 때 다시 그림(home.js switchTab)
  if (jnyMapSig() === _jnyDrawnSig) { clearInterval(_jnyLaterTimer); _jnyLaterTimer = null; jnyRenderPromoBtn(); return; }
  if (jnyMapCovered()) {   // 누르려던 버튼이 사라지거나, 창 뒤에서 연출이 지나가거나, 창 위에 완료 화면이 뜨지 않게
    if (!_jnyLaterTimer) _jnyLaterTimer = setInterval(function () { if (!jnyMapCovered()) jnyRedrawIfChanged(); }, 500);
    return;
  }
  renderJourney();
}

function renderJourney() {
  if (_jnyNewsPlaying) { _jnyRenderPending = true; return; }   // 채움·열림 연출 중 — 끝난 뒤 한 번(jnyShowNews)
  const stage = document.getElementById('journey-stage');
  const svg = document.getElementById('journey-svg');
  const nodesEl = document.getElementById('journey-nodes');
  if (!stage || !svg || !nodesEl) return;

  const W = Math.min(stage.parentElement.clientWidth || JNY_REF_W, 420);
  const k = W / JNY_REF_W;
  const CX = W / 2;
  const A = Math.min(64 * k, W / 2 - 34 - 8); // 노드가 화면 밖으로 나가지 않게
  const G = 5;          // 줄 퍼짐
  const T = 1.4;        // 줄 두께(6번줄 기준)
  const LINES = 6;
  const H = JNY_N * JNY_S;
  JNY_FLAT = jnyBuildFlat();
  const total = jnyNodeY(JNY_FLAT.length - 1) + JNY_Y0;   // 노드 늘리기: 설명·퀴즈·상자 노드 전부(JNY_FLAT) + 추가 학습 구역 머리 칸

  stage.style.width = W + 'px';
  stage.style.height = total + 'px';
  stage.dataset.h = total;   // 말풍선이 경로 끝 아래로 나가면 잠깐 늘렸다가 닫을 때 이 높이로 되돌림(jnyFitBubble)
  svg.setAttribute('width', W);
  svg.setAttribute('height', total);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + total);

  let paths = '';
  // 곡선 = 사인. 예전엔 4px마다 점을 찍은 꺾은선(줄당 점 2,000개+)이라 스크롤 때 새로 보이는 영역을 그릴 때마다 무거웠음(2026-11-25 홈 최적화).
  //  지금은 노드 간격(JNY_S)마다 3차 베지어 한 조각 — 양 끝의 위치·기울기를 사인과 똑같이 맞춰(에르미트) 모양은 같고 조각 수는 노드 수 정도
  const SEG = JNY_S;
  // 줄 구간 — 추가 학습 구역이 있으면 정식 구역(첫 노드 ~ 완결 노드)과 추가 구역(첫 추가 노드 ~ 마지막 추가 노드)을 따로 그려 '추가 학습' 머리 칸에서 줄이 끊김(사용자 지정 2026-12-17).
  //  구간은 늘 처음·마지막 노드의 가운데에서 시작·끝 — 줄 끝이 노드 원판 밑에 숨어 끝자락이 보이지 않음(예전엔 마지막 노드 아래로 JNY_Y0만큼 삐져나왔음)
  const lastY = jnyNodeY(JNY_FLAT.length - 1);
  const spans = JNY_FLAT.length > JNY_MAIN_LEN ? [[JNY_Y0, jnyNodeY(JNY_MAIN_LEN - 1)], [jnyNodeY(JNY_MAIN_LEN), lastY]] : [[JNY_Y0, lastY]];
  for (let i = 0; i < LINES; i++) {
    const amp = A + (i - (LINES - 1) / 2) * G;
    const fx = function (y) { return CX + amp * Math.sin(Math.PI * (y - JNY_Y0) / H); };
    const dx = function (y) { return amp * Math.cos(Math.PI * (y - JNY_Y0) / H) * Math.PI / H; };   // dx/dy
    let d = '';
    spans.forEach(function (sp) {
      d += 'M' + fx(sp[0]).toFixed(1) + ' ' + sp[0];   // 구간 첫 노드부터 시작 — 그 이전엔 줄 없음
      for (let y0 = sp[0]; y0 < sp[1]; y0 += SEG) {
        const y1 = Math.min(sp[1], y0 + SEG), h = (y1 - y0) / 3;
        d += 'C' + (fx(y0) + dx(y0) * h).toFixed(1) + ' ' + (y0 + h).toFixed(1) + ' '
          + (fx(y1) - dx(y1) * h).toFixed(1) + ' ' + (y1 - h).toFixed(1) + ' '
          + fx(y1).toFixed(1) + ' ' + y1;
      }
    });
    const w = T - T * 0.5 * (i / (LINES - 1));
    paths += '<path d="' + d + '" fill="none" stroke="#e3e1dc" stroke-width="' + w.toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  svg.innerHTML = paths;

  let html = '';
  JNY_FLAT.forEach(function (it, p) {
    const y = jnyNodeY(p);
    const x = CX + A * Math.sin(Math.PI * (y - JNY_Y0) / H);   // 곡선과 같은 식(추가 학습 머리 칸만큼 내려간 노드도 곡선 위)
    if (p === JNY_MAIN_LEN) {   // 추가 학습 구분선 — 위 요소(완주 라벨, 없으면 깃발 원판)의 아래끝과 첫 추가 노드 윗변의 정확히 가운데
      const above = jnyNodeY(p - 1) + (jnyChalCount(JNY_COURSE_KIND) ? JNY_CHAL_TOP + 24 : 34);   // 라벨 높이 24 / 원판 아래끝(옆면 포함) 34
      html += '<div class="journey-extra-head" style="top:' + ((above + y - 26) / 2) + 'px">추가 학습</div>';   // 26 = 원판 반높이
    }
    const st = jnyItemState(it, p);
    let inner, cls = 'journey-node journey-node--' + it.type + ' journey-node--' + st + (it.x ? ' journey-node--extra' : '');
    if (it.type === 'final') {
      // 완결 노드 — 설명 노드와 같은 원판에 깃발 아이콘(lucide flag, 자물쇠와 같은 크기 .journey-lock). 잠김 = 기본 회색, 열림 = 연한 파랑 테두리. 챌린지 자리라 클리어 채색 없음
      inner = JNY_FLAG_SVG;
      const n = jnyChalCount(JNY_COURSE_KIND);
      if (n) cls += ' journey-node--clear';   // 한 번이라도 완주 = 파랑(진행도·연출 순서에는 안 들어감 — jnyItemDone은 그대로)
      else if (st === 'open') cls += ' journey-node--unlocked';
      if (n) html += '<div class="journey-chal-count" style="left:' + x.toFixed(1) + 'px;top:' + (y + JNY_CHAL_TOP) + 'px">' + n + '회 완주</div>';
    } else if (it.type === 'box') {
      // 피크상자 노드 — 피크바 상자 이미지. 7개 전 = 흑백, 받을 수 있음 = 컬러 + 반짝임, 받은 뒤 = 수령 완료(옅게)
      inner = '<img class="journey-box-img" src="image/gift.png" alt="">' + (st === 'ready' ? '<span class="journey-box-spark" aria-hidden="true"></span>' : '');
    } else {
      // 설명 노드: 잠금 = 자물쇠 / 타이머 = 남은 시간(노드 위 오버레이, 노드 밖으로 넘쳐도 됨) / 그 외 = 설명 노드 순번(퀴즈 노드는 번호를 세지 않음)
      // 퀴즈 노드: '1-1'처럼 설명 노드 순번-퀴즈 단계, 숫자보다 살짝 작게. 잠금이면 설명 노드와 같은 자물쇠(사용자 지정 2026-11-25)
      inner = st === 'locked' && it.type !== 'lec' ? JNY_LOCK_SVG   // 잠긴 설명 노드는 번호를 그대로 보임(회색 = 기본 노드 색) — 어떤 커리큘럼이 있는지 미리 보게. 퀴즈 노드는 자물쇠 그대로
        : it.type === 'quiz' ? jnyNumSvg(jnyNodeNum(it) + '-' + it.k, JNY_QUIZ_NUM_PX)
        : st === 'timer' ? '<span class="journey-timer" data-open-at="' + jnyOpenAt(it.d) + '">' + jnyFmtLeft(jnyOpenAt(it.d) - jnyNow()) + '</span>'
        : jnyNumSvg(jnyNodeNum(it));
      // 클리어(설명 들음·퀴즈 클리어) = 채색(파랑 디스크 + 흰 글자) / 열림(아직 안 함) = 테두리만 연한 파랑(기획안 §1-7)
      const clear = jnyItemDone(it);
      if (clear) cls += ' journey-node--clear';
      else if (st === 'open') cls += ' journey-node--unlocked';
    }
    html += '<div class="' + cls + '" data-idx="' + p + '" data-sfx="pop2" style="left:' + x.toFixed(1) + 'px;top:' + y + 'px">' + inner + '</div>';
  });
  html += jnyTrainBannersHtml(W, CX, A, G);   // 곡선 반대편 빈 자리의 훈련 연계 배너
  nodesEl.innerHTML = html;   // 다시 그리면 열려 있던 말풍선도 함께 사라진다. 별 호는 보류(노드 늘리기 2026-11-24)
  _jnyBubbleIdx = -1;
  _jnyDrawnSig = jnyMapSig();
  clearInterval(_jnyLaterTimer);
  _jnyLaterTimer = null;
  jnyWatchAnims(nodesEl);
  jnyTickStart();
  renderJourneyProgress();   // 노드 상태(열림·타이머 끝·피크 해제)가 바뀔 때마다 진행도 숫자도 같이
  jnyCourseDoneGate();   // 메인 여정을 막 마쳤으면 완료 화면(부스트 안내 뒤, 지도 연출 앞)
  if (jnyShowNews() || jnyShowChalNews()) _jnyEntering = false; else jnyFocusIfExpired();   // 방금 클리어한 노드로 스크롤 + 새로 열린 노드 연출(지도를 다시 보는 순간 한 번). 없으면 홈 세션이 만료됐을 때 지금 할 노드로

  // 홈 탭의 '다른 커리큘럼 보기' 버튼(노드 영역 좌상단): 윗변을 1번 노드의 윗변에 맞춘다(스크롤 맨 위 기준 위치로 고정)
  const switchBtn = document.getElementById('journey-switch-btn');
  const firstNode = nodesEl.querySelector('.journey-node');
  if (switchBtn && firstNode && stage.offsetTop) {
    const top = (stage.offsetTop + firstNode.offsetTop) + 'px';
    switchBtn.style.top = top;
    const side = document.getElementById('journey-side');   // 우상단 세로 버튼 묶음도 같은 높이에서 시작
    if (side) side.style.top = top;
    const promoBtn = document.getElementById('journey-promo-btn');   // 승급시험 버튼 = 책 아래 24px(책 44px + 간격 24px)
    if (promoBtn) promoBtn.style.top = 'calc(' + top + ' + 44px + var(--space-6))';
  }
  jnyRenderPromoBtn();
  jnyRenderBoost();
  jnyLogHomeView();
}

// ── 분석 이벤트(2026-11-26 여정 텍소노미 — docs/analytics-journey-taxonomy.md) ──
function jnyTrack(name, props) {
  if (typeof analytics === 'undefined') return;
  analytics.track(name, Object.assign({ course_kind: JNY_COURSE_KIND }, props || {}));
}
function jnyItemProps(it) {   // 지도 노드 하나 → 공통 속성
  if (!it) return {};
  if (it.type === 'box') return { item_type: 'box', box_index: it.b };
  if (it.type === 'final') return { item_type: 'final' };
  const v = jnyViewOf(it), item = v.list[it.d];
  return { item_type: it.type === 'quiz' ? 'quiz' : 'lecture', node_id: item ? item.id : null, day: item ? v.day(it.d) : null, quiz_k: it.type === 'quiz' ? it.k : null, extra: !!it.x };
}
let _jnyViewLogged = false;   // 홈 지도 노출은 페이지 로드당 한 번
function jnyLogHomeView() {
  if (_jnyViewLogged) return;
  const nodesEl = document.getElementById('journey-nodes');
  if (!nodesEl || !nodesEl.parentElement.clientWidth) return;   // 숨은 홈 탭이면 보일 때(다시 그릴 때) 기록
  _jnyViewLogged = true;
  const c = jnyProgressCount();
  jnyTrack('journey_home_viewed', {
    journey_grade: typeof getJourneyGrade === 'function' ? getJourneyGrade() : null,
    progress_pct: c.all ? Math.floor(c.done / c.all * 100) : 0,
    boost_active: jnyBoostLeft() > 0,
  });
}

// ── 여정 진행도 서버 동기화(B2, supabase/journey_progress.sql) — 홈 진입 때 한 번(home.js _journeyGate) ──
//  기기 기록(퀴즈 단계·설명 들음·완료 시각·피크 해제) 전체를 노드 id별로 올리고, 서버가 합친 결과로 기기 기록을 맞춘다.
//  서버 규칙: 퀴즈 단계는 큰 값, 시각은 서버에 처음 들어온 서버 시각(이후 불변). 서버 시각과 기기 시각 차이는 jnyClockSkew로 저장해 타이머(jnyNow)에 반영.
//  1.5.3 과정별 분리: 노드 id 앞에 과정 접두어(c--·s-- — shared.js JNY_SRV_PREFIX)를 붙여 올린다(서버 함수는 그대로 — 다른 id라 다른 행).
//   · 접두어 없는 서버 행 = 옛 앱(1.5.2까지)의 기록 → 과정 기록에 직접 넣지 않고, 계정마다 첫 동기화 때 한 번 옛 기록 나누기(jnyMigrateLegacy)의 원본으로만 씀
//   · 옮겨 온 기록(jnyMigratedIds)의 시각은 새 행 시각(처음 올린 지금)과 옛 행 시각 중 이른 값 — 업데이트 직후 이미 끝낸 노드에 6시간 타이머가 새로 걸리지 않게
//   · 응답을 기다리는 사이 다른 코드(퀴즈·강의 완료 등)가 쓴 기록을 덮지 않게, 합치기 직전에 기기 기록을 다시 읽는다
//  비로그인(_peakRpc가 null)·dev 빌드(가짜 진행도 시드가 실제 계정에 올라가지 않게)는 건너뜀. 실패해도 기기 기록 그대로
//  겹쳐 부를 수 있음(답을 기다리던 중 앱을 나갔다 온 경우) — 마지막에 보낸 것의 답만 반영. 서버는 큰 단계·처음 시각을 지켜 겹쳐 보내도 결과가 같음
let _jnySyncSeq = 0;
async function jnySyncProgress() {
  jnyChalSync().then(function (changed) { if (changed) jnyRedrawIfChanged(); });   // 챌린지 완주 횟수(못 보낸 완주 올리기 + 서버 횟수 받기)
  if (jnyDev() || typeof _peakRpc !== 'function') return;
  const seq = ++_jnySyncSeq;
  try {
    const items = [];
    JNY_REC_KINDS.forEach(function (kind) {   // 메인 여정 2개 + 추가 노드 2개
      const m = _jnyLoadCourse(kind), ids = {};
      JNY_PROG_BASES.forEach(function (b) { Object.keys(m[b]).forEach(function (k) { ids[k] = true; }); });
      Object.keys(ids).forEach(function (id) {
        const sid = JNY_SRV_PREFIX[kind] + id;
        if (!/^[a-z0-9-]{1,40}$/.test(sid)) return;
        items.push({ id: sid, q: Math.max(0, Math.min(3, Number(m.jnyStars[id]) || 0)), lec: !!m.jnyLecDone[id], done: !!m.jnyDoneAt[id], unlock: !!m.jnyUnlockAtId[id] });
      });
    });
    const t0 = Date.now();
    const r = await _peakRpc('sync_journey_progress', { p_items: items.slice(0, 100) });
    if (seq !== _jnySyncSeq || !r || !r.ok || !Array.isArray(r.items)) return;   // 늦게 온 옛 답은 버림(시각 차를 엉뚱하게 재지 않게)
    if (typeof r.now === 'number' && Date.now() - t0 <= JNY_SKEW_MAX_RTT_MS) {   // 응답 왕복 절반을 빼서 서버 시각 − 기기 시각(늦게 온 답으로는 재지 않음)
      try { localStorage.setItem(JNY_SKEW_KEY, String(Math.round(r.now - (t0 + Date.now()) / 2))); } catch (e) {}
    }
    const FIELD = { jnyLecDone: 'lec', jnyDoneAt: 'done', jnyUnlockAtId: 'unlock' };
    const legacySrv = { jnyStars: {}, jnyLecDone: {}, jnyDoneAt: {}, jnyUnlockAtId: {} }, byKind = {};
    JNY_REC_KINDS.forEach(function (k) { byKind[k] = []; });
    r.items.forEach(function (it) {
      if (!it || !it.id) return;
      const kind = JNY_REC_KINDS.find(function (k) { return it.id.indexOf(JNY_SRV_PREFIX[k]) === 0; });
      if (kind) { byKind[kind].push(Object.assign({}, it, { id: it.id.slice(JNY_SRV_PREFIX[kind].length) })); return; }
      if (it.q) legacySrv.jnyStars[it.id] = it.q;
      Object.keys(FIELD).forEach(function (b) { if (it[FIELD[b]]) legacySrv[b][it.id] = it[FIELD[b]]; });
    });
    const uid = (typeof getStoredAuth === 'function' && getStoredAuth().userId) || '';
    if (uid && localStorage.getItem('jnyMigrSrv:' + uid) !== '1') {   // 계정마다 한 번 — 다른 기기·재설치로 서버에만 있던 옛 기록도 나눠 담음
      jnyMigrateLegacy(legacySrv);
      try { localStorage.setItem('jnyMigrSrv:' + uid, '1'); } catch (e) {}
    }
    JNY_REC_KINDS.forEach(function (kind) {
      const m = _jnyLoadCourse(kind), mig = _jnyMigratedIds(kind);   // 합치기 직전에 다시 읽음
      byKind[kind].forEach(function (it) {
        if ((it.q || 0) > (Number(m.jnyStars[it.id]) || 0)) m.jnyStars[it.id] = it.q;
        Object.keys(FIELD).forEach(function (b) {
          const sv = it[FIELD[b]];
          if (!sv) return;
          m[b][it.id] = (mig[it.id] && mig[it.id][b]) ? _jnyMinT(_jnyMinT(sv, legacySrv[b][it.id]), m[b][it.id]) : sv;
        });
      });
      _jnySaveCourse(kind, m);
    });
    jnyRedrawIfChanged();   // 다른 기기 진행·서버 시각 반영
    jnyChalSync().then(function (changed) { if (changed) jnyRedrawIfChanged(); });   // 재설치·새 기기: 맨 위에서는 여정이 미완료로 보여 횟수를 안 물었음 — 진행을 받은 뒤 한 번 더
  } catch (e) {}
}

// ── 화면 밖 노드의 반복 애니메이션 멈춤(2026-11-25 홈 최적화) ──
//  계속 움직이는 노드(열린 노드 둥둥·받을 수 있는 상자 흔들림·반짝임)는 화면에 보일 때만 움직이고, 스크롤로 벗어나면 .is-offscreen으로 멈춘다(CSS animation-play-state)
let _jnyAnimIO = null;
function jnyWatchAnims(nodesEl) {
  if (_jnyAnimIO) { _jnyAnimIO.disconnect(); _jnyAnimIO = null; }
  if (typeof IntersectionObserver === 'undefined') return;
  const els = nodesEl.querySelectorAll('.journey-node--unlocked, .journey-node--box.journey-node--ready');
  if (!els.length) return;
  _jnyAnimIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.target.classList.toggle('is-offscreen', !e.isIntersecting); });
  }, { root: nodesEl.closest('.journey-body, .cd-body') || null, rootMargin: '80px 0px' });
  els.forEach(function (el) { el.classList.add('is-offscreen'); _jnyAnimIO.observe(el); });
}

// ── 7일 부스트(홈 우상단 퀘스트 아래, 백엔드 계획서 B5 — supabase/journey_boost.sql) ──
//  계정당 한 번: 이번 버전을 처음 연 순간(홈 진입 때 get_or_start_boost) 서버 시각으로 7일 시작. 요금제와 무관하게 시계는 흐른다
//  (Pro 중에 7일이 지나면 나중에 Free가 돼도 부스트 없음 — 사용자 지정 2026-11-26).
//  효과: 앞 묶음 완료 시각 < 종료 시각이면 다음 설명 노드의 6시간 타이머 없음(jnyOpenAt). 끝나도 그때 열린 노드는 계속 열림.
//  2026-12-01: 부스트 동안 여정 퀴즈 피크 소모·환급도 없음(Pro와 같은 동작 — shared.js jnyQuizBoost). 시작 안내·종료 안내 화면은 아래 jnyBoostEntry.
//  표시: 불꽃 아래 남은 '일:시:분'. Pro(원래 타이머 없음)·종료 뒤·서버 값을 아직 모를 때는 숨김.
//  남은 시간·종료 시각·길이는 shared.js(jnyBoostLeft·jnyBoostEnd·jnyBoostDays — 퀴즈 화면과 같이 씀). 서버 값 저장은 shared.js jnyApplyBoostResult.
//  dev 빌드(로그인 우회)는 서버를 부르지 않고 이 기기에서 처음 본 시각 + 7일(타이머 면제는 서버 종료 시각만 봄)
let _jnyBoostTick = null;
let _jnyBoostLive = false;   // 이 화면에서 부스트 남은 시간이 보인 적이 있음 — 보이다가 끝난 경우만 0:00:00:00으로 남기려고(jnyRenderBoost)
// 서버에서 시작(처음이면)·조회 — 홈 진입 때 한 번(home.js _journeyGate). 비로그인·dev는 건너뜀
//  진행 중인 요청이 있으면 그 약속을 그대로 돌려줌(시작 안내가 응답을 기다릴 수 있게)
let _jnyBoostFetch = null;
function jnyFetchBoost() {
  if (_jnyBoostFetch) return _jnyBoostFetch;
  if (jnyDev() || typeof _peakRpc !== 'function') return Promise.resolve();
  _jnyBoostFetch = (async function () {
    try {
      const prev = jnyBoostEnd(), sentAt = Date.now();
      const r = await _peakRpc('get_or_start_boost');
      if (typeof jnyApplyBoostResult === 'function') jnyApplyBoostResult(r, sentAt);   // 환급량·부스트 시각 저장, 실험 배정 이벤트(shared.js)
      if (!r || !r.ok || !r.end) return;
      if (r.started) jnyTrack('journey_boost_started', { boost_end: new Date(r.end).toISOString(), plan: typeof getPlan === 'function' ? getPlan() : null });
      if (document.getElementById('journey-nodes')) { if (prev !== r.end) renderJourney(); else jnyRenderBoost(); }   // 종료 시각을 처음 알게 되면 타이머 면제가 바뀌니 지도도 다시
    } catch (e) {
    } finally { _jnyBoostFetch = null; }
  })();
  return _jnyBoostFetch;
}
function jnyFmtBoost(ms) {   // 일:시:분:초 — D:HH:MM:SS(일은 한 자리, 부스트는 최대 7일), 예) 6:23:59:07
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = function (n) { return String(n).padStart(2, '0'); };
  return Math.floor(s / 86400) + ':' + p(Math.floor(s % 86400 / 3600)) + ':' + p(Math.floor(s % 3600 / 60)) + ':' + p(s % 60);
}
function jnyRenderBoost() {
  const btn = document.getElementById('hs-boost');
  const el = document.getElementById('hs-boost-time');
  if (!btn || !el) return;
  const left = jnyBoostLeft();
  const isPro = typeof getPlan === 'function' && getPlan() === 'pro';
  if (left > 0) _jnyBoostLive = true;
  // 끝난 뒤에는 보이지 않음 — 예외: 이 화면에서 부스트가 켜진 채 보이다가 끝난 경우엔 종료 안내가 뜰 때까지 0:00:00:00으로 남김(말없이 사라지지 않게). 안내가 뜨는 즉시 사라짐(부스트는 일회성)
  const hold = left <= 0 && _jnyBoostLive && !_jnyBoostScreen && jnyBoostEndDue();
  btn.hidden = isPro || !(left > 0 || hold);   // Pro는 원래 타이머가 없어 부스트를 보여 주지 않음(시계는 계속 흐름)
  el.textContent = jnyFmtBoost(left);
  const label = jnyBoostDays() + '일 부스트';   // 접근성 이름(화면엔 남은 시간만 보임) — i18n이 속성 변화를 보고 번역
  if (btn.getAttribute('aria-label') !== label && !(window.I18N && I18N.t && btn.getAttribute('aria-label') === I18N.t(label))) btn.setAttribute('aria-label', label);
  if (left > 0 && !_jnyBoostTick) _jnyBoostTick = setInterval(function () { if (!document.hidden) jnyRenderBoost(); }, 1000);   // 초 단위 표시라 1초마다(화면이 가려진 동안은 건너뜀 — 돌아오면 다음 틱에 맞춰짐)
  if (left <= 0 && _jnyBoostTick) { clearInterval(_jnyBoostTick); _jnyBoostTick = null; }
}

// ── 학습 부스트 시작·종료 안내 화면(2026-12-01 사용자 지정) ──
//  흰 전체 화면(탑바·독바 없음), 요소가 차례로 등장(퀴즈 오버레이와 같은 .combo-v2-seq 연출).
//  시작 안내: 신규 유저(부스트 시작 − 가입 < 24시간)만, 생애 첫 홈 진입 때 한 번. 기존 유저는 실험 조건이라 띄우지 않음. 자동 재생 뒤 홈으로 부드럽게 사라짐.
//  종료 안내: 부스트가 끝난 모든 유저에게 한 번. 트리거 = 홈 진입(앱을 다시 열거나 다른 화면에서 홈으로 올 때) + 지도 노드 터치(홈에 머무는 동안 끝난 경우).
//   다른 화면에서 쓰던 중에는 띄우지 않음(퀴즈 도중 만료는 그 퀴즈를 끝까지 무료로 두고, 홈에 돌아올 때 안내).
//  Pro는 둘 다 띄우지 않음. 본 기록은 계정별(이 기기). dev 빌드는 디버그 칩으로 강제 표시(force — 본 기록 안 남김).
//  홈의 공지·출석·튜토리얼 자동 팝업은 이 화면이 끝날 때까지 기다림(home.js checkAndShowNotice가 window._jnyBoostScreen을 기다림).
// 홈 진입 판단(jnyBoostEntry)이 끝났다는 신호 — 지도 연출(jnyShowNews)이 기다림. 홈이 아닌 화면(journey.html)은 바로,
//  홈인데 판단이 시작되지 않으면(초기화가 늦거나 중간에 멈춤) 8초 뒤 그냥 진행
let _jnyEntryResolve = null, _jnyEntrySafety = null;
const _jnyEntryReady = new Promise(function (r) { _jnyEntryResolve = r; });
document.addEventListener('DOMContentLoaded', function () {
  if (typeof _journeyGate !== 'function') { _jnyEntryResolve(); return; }
  _jnyEntrySafety = setTimeout(_jnyEntryResolve, 8000);
});
const JNY_BOOST_INTRO_SEEN = 'chorditor_boost_intro_seen:';   // + 계정 id
const JNY_BOOST_END_SEEN = 'chorditor_boost_end_seen:';
const JNY_NEW_USER_MS = 24 * 60 * 60 * 1000;   // 가입 뒤 이 안에 부스트가 시작됐으면 신규 유저
const JNY_BOOST_INTRO_HOLD_MS = 1500;          // 마지막 혜택 줄이 다 뜬 뒤 머무는 시간 — 그다음 홈으로
let _jnyBoostScreen = null;   // 떠 있는 화면 { el, close }
function _jnyBoostAcct() { return (typeof getStoredAuth === 'function' && getStoredAuth().userId) || 'guest'; }
function _jnyBoostSeen(prefix) { try { return !!localStorage.getItem(prefix + _jnyBoostAcct()); } catch (e) { return false; } }
function _jnyBoostMarkSeen(prefix) { try { localStorage.setItem(prefix + _jnyBoostAcct(), String(Date.now())); } catch (e) {} }
function _jnyIsPro() { return typeof getPlan === 'function' && getPlan() === 'pro'; }
// 시작 안내 대상 = 이번 버전(부스트 무료화, 1.5.1~)에서 부스트를 처음 받은 신규 가입자. 두 조건 모두:
//  ① 부스트 시작 시각 ≥ 이 기기에서 1.5.1을 처음 연 시각(서버 시각으로 환산, 여유 10분) — 1.5.0 때 이미 부스트를 받은 유저 제외
//  ② 부스트 시작 − 가입 < 24시간 — 1.5.0을 건너뛰고 1.5.1에서 처음 부스트를 받는 기존 가입자 제외
//  가입 시각은 실험 배정 기록에서 오므로 배정이 없으면(실험이 꺼져 있을 때 시작) 대상 아님
const JNY_BOOST_FREE_SINCE_SLACK_MS = 10 * 60 * 1000;
function jnyBoostIntroDue() {
  if (jnyDev() || _jnyIsPro() || _jnyBoostSeen(JNY_BOOST_INTRO_SEEN) || !jnyBoostMine() || !jnyBoostOn()) return false;
  let start = 0, signup = 0, since = 0, skew = 0;
  try {
    start = parseInt(localStorage.getItem(JNY_BOOST_SRV_START_LS) || '0', 10) || 0;
    signup = parseInt(localStorage.getItem(JNY_BOOST_SIGNUP_LS) || '0', 10) || 0;
    since = parseInt(localStorage.getItem(JNY_BOOST_FREE_SINCE_LS) || '0', 10) || 0;
    skew = parseInt(localStorage.getItem(JNY_SKEW_LS) || '0', 10) || 0;
  } catch (e) {}
  if (!start || !signup || !since) return false;
  return start >= since + skew - JNY_BOOST_FREE_SINCE_SLACK_MS && start - signup < JNY_NEW_USER_MS;
}
function jnyBoostIntroUndecided() {   // 이 계정의 서버 응답을 아직 못 받아 신규 여부를 모름(가입 시각 저장 전이거나 다른 계정 값)
  if (jnyDev() || _jnyIsPro() || _jnyBoostSeen(JNY_BOOST_INTRO_SEEN)) return false;
  try { return localStorage.getItem(JNY_BOOST_SIGNUP_LS) === null || localStorage.getItem(JNY_BOOST_UID_LS) !== getStoredAuth().userId; } catch (e) { return false; }
}
function jnyBoostEndDue() {
  return !_jnyIsPro() && jnyBoostKnown() && !jnyBoostOn() && !_jnyBoostSeen(JNY_BOOST_END_SEEN);
}

// 홈 진입 — 띄울 화면이 있으면 띄우고, 닫힐 때 끝나는 약속을 돌려줌(home.js _journeyGate). 끝나면(화면이 닫히거나 띄울 게 없으면) 지도 연출 시작 신호
async function jnyBoostEntry() {
  clearTimeout(_jnyEntrySafety);
  try {
    await _jnyBoostEntryDecide();
    // 못 본 출석(연주 중 앱 종료·튜토리얼 중 완료)은 부스트 안내 다음에 — 공지·지도 연출은 이 함수가 끝나기를 기다림. 공유 링크로 들어온 때는 미룸
    await window._shareLaunchCheck;
    if (!window._shareEntryHold && typeof attendGate === 'function') await new Promise(function (res) { attendGate(res); });
  } finally { _jnyEntryResolve(); }
}
async function _jnyBoostEntryDecide() {
  if (jnyBoostEndDue()) return jnyShowBoostEnd({ trigger: 'home' });
  if (jnyBoostIntroDue()) return jnyShowBoostIntro();
  if (!jnyBoostIntroUndecided()) return;
  // 처음 받는 서버 응답을 잠깐(최대 2.5초) 기다려 신규 여부를 판단 — 그 사이 홈은 그대로 보이고, 늦으면 건너뜀(다음 홈 진입 때 다시)
  await Promise.race([jnyFetchBoost(), new Promise(function (res) { setTimeout(res, 2500); })]);
  if (_jnyBoostScreen) return;
  if (jnyBoostEndDue()) return jnyShowBoostEnd({ trigger: 'home' });
  if (jnyBoostIntroDue()) return jnyShowBoostIntro();
}
// 지도 노드를 눌렀을 때(홈에 머무는 동안 끝난 경우) — 종료 안내를 띄웠으면 true(노드 동작은 멈춤)
function jnyBoostEndGate() {
  if (_jnyBoostScreen) return true;
  if (!jnyBoostEndDue()) return false;
  jnyCloseBubble();
  jnyShowBoostEnd({ trigger: 'node' });
  return true;
}
// 안드로이드 뒤로가기 — 시작 안내는 건너뛰기, 종료 안내는 [괜찮아요]와 같음. 화면이 있었으면 true(home.js handleNativeBack)
function jnyBoostScreenBack() {
  if (!_jnyBoostScreen) return false;
  _jnyBoostScreen.close('back');
  return true;
}

// 혜택 두 줄 — 리하모니 첫 접속 페이지의 혜택 줄(.combo-v2-welcome-sub)과 같은 모양, 앞에 작은 아이콘
const JNY_BOOST_PERKS_HTML =
  '<div class="combo-v2-welcome-sub boost-screen-perk"><img src="image/peak.svg" alt="" class="boost-screen-perk-icon"><span>피크 소모 없음</span></div>'
  + '<div class="combo-v2-welcome-sub boost-screen-perk"><svg class="boost-screen-perk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span>단계별 6시간 대기 없음</span></div>';
const JNY_BOOST_SEQ_MS = 5300;       // 시작 안내: 마지막 혜택 줄까지 다 뜨는 시각(style.css .boost-screen 지연값: 불꽃 0.2 → 타이틀 0.9 → 리드 1.9 → 혜택 3.1·4.3, 각 1초)
const JNY_BOOST_END_SEQ_MS = 6500;   // 종료 안내: 불꽃이 꺼지는 연출(0.2~2.1s) 뒤로 문구가 1.2초씩 밀림(타이틀 2.1 → 리드 3.1 → 혜택 4.3·5.5)

// 화면 공통 — 골격은 리하모니 건너뛰기 테스트 안내·첫 접속 시작 페이지(.combo-v2-skip-page / #combo-v2-welcome)와 같음.
//  요소 등장은 CSS 지연 애니메이션(첫 접속 페이지와 같은 투명도 등장, 1.2초 간격). 터치하면 남은 등장을 바로 끝냄.
//  눌린 손가락이 이 화면 위에서 시작된 경우만 터치로 봄 — 화면을 띄운 터치(디버그 버튼 pointerup 뒤의 click 등)가 이어서 건너뛰기로 처리되지 않게
function _jnyBoostScreenOpen(html, opts) {
  _jnyBoostScreenKill();
  const el = document.createElement('section');
  el.className = 'combo-v2-skip-page boost-screen ' + opts.cls;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = html;
  document.body.appendChild(el);
  let resolve;
  const st = { el: el, closed: false, allIn: false, timer: null, done: new Promise(function (r) { resolve = r; }) };
  const reveal = function () {   // 등장이 다 끝난 상태
    if (st.allIn || st.closed) return;
    st.allIn = true;
    clearTimeout(st.timer);
    if (opts.onAllIn) opts.onAllIn();
  };
  st.timer = setTimeout(reveal, opts.seqMs || JNY_BOOST_SEQ_MS);
  st.skip = function () {   // 남은 등장을 바로 끝냄. 이미 다 떴으면 false
    if (st.closed || st.allIn) return false;
    if (typeof el.getAnimations === 'function') el.getAnimations({ subtree: true }).forEach(function (an) { try { an.finish(); } catch (_) {} });
    reveal();
    return true;
  };
  st.close = function (how) {   // 사라지는 연출 뒤 제거(멱등) — 첫 접속 페이지 닫기와 같은 .is-out
    if (st.closed) return;
    st.closed = true;
    clearTimeout(st.timer);
    if (opts.onClose) opts.onClose(how);
    el.classList.add('is-out');
    let gone = false;
    const remove = function () { if (gone) return; gone = true; el.remove(); if (_jnyBoostScreen === st) _jnyBoostScreen = null; resolve(how); };
    el.addEventListener('animationend', function h(ev) { if (ev.target !== el) return; el.removeEventListener('animationend', h); remove(); });
    setTimeout(remove, 600);   // animationend가 안 오는 환경 대비
  };
  let armed = false;
  el.addEventListener('pointerdown', function () { armed = true; });
  el.addEventListener('click', function (e) {
    if (!armed || st.closed) return;
    armed = false;
    if (opts.onTap) opts.onTap(e);
  });
  _jnyBoostScreen = st;
  return st;
}
function _jnyBoostScreenKill() {   // 이전 화면이 남아 있으면 연출 없이 바로 제거
  const s = _jnyBoostScreen;
  if (!s) return;
  s.closed = true;
  clearTimeout(s.timer);
  s.el.remove();
  _jnyBoostScreen = null;
}

// 시작 안내 — 불꽃 팝 → "N일 동안 학습 부스트!" → "막힘없이…" → 혜택 두 줄 → 잠시 머문 뒤 홈으로(첫 접속 페이지처럼 처음부터 바로 덮음).
//  터치: 등장 중이면 바로 다 띄우고, 다 뜬 뒤엔 홈으로
function jnyShowBoostIntro(o) {
  const force = !!(o && o.force);
  const days = jnyBoostDays();
  if (!force) _jnyBoostMarkSeen(JNY_BOOST_INTRO_SEEN);   // 띄우는 순간 기록(중간에 앱이 꺼져도 다시 뜨지 않게)
  jnyTrack('journey_boost_intro_viewed', { boost_days: days, forced: force });
  const html =
    '<div class="combo-v2-skip-main"><div class="combo-v2-welcome-body">'
    + '<img src="image/boost_fire.png" alt="" class="boost-screen-fire">'
    + '<div class="combo-v2-skip-text">' + days + '일 동안 학습 부스트!</div>'
    + '<div class="combo-v2-welcome-list">'
    + '<div class="combo-v2-welcome-lead">막힘없이 원하는 만큼 학습해보세요!</div>'
    + JNY_BOOST_PERKS_HTML
    + '</div></div></div>';
  let holdTimer = null;
  const st = _jnyBoostScreenOpen(html, {
    cls: 'boost-screen--intro',
    onAllIn: function () { holdTimer = setTimeout(function () { st.close('auto'); }, JNY_BOOST_INTRO_HOLD_MS); },
    onClose: function () { clearTimeout(holdTimer); },
    onTap: function () { if (!st.skip()) st.close('tap'); },
  });
  return st.done;
}

// 종료 안내 — 꺼진 불꽃(로티 자리, 지금은 회색 영역) → "학습 부스트가 끝났어요" → Pro 소개(혜택 두 줄). 하단 [Pro 알아보기] / [괜찮아요] — 건너뛰기 테스트 안내 페이지와 같은 버튼 묶음
function jnyShowBoostEnd(o) {
  const force = !!(o && o.force);
  const trigger = (o && o.trigger) || 'home';
  const days = jnyBoostDays();
  if (!force) _jnyBoostMarkSeen(JNY_BOOST_END_SEEN);
  jnyRenderBoost();   // 종료 안내가 뜨는 즉시 홈의 0:00:00:00 불꽃을 지움
  jnyTrack('journey_boost_end_viewed', { boost_days: days, trigger: trigger, forced: force });
  const html =
    '<div class="combo-v2-skip-main"><div class="combo-v2-welcome-body">'
    + '<img src="image/boost_fire.png" alt="" class="boost-screen-fire boost-screen-fire--out">'   // 꺼지는 불꽃 — 같은 불꽃 이미지가 팝 → 흔들림 → 작아지며 회색(CSS, 2026-12-01). 로티를 받으면 이 자리만 교체
    + '<div class="combo-v2-skip-text">학습 부스트가 끝났어요</div>'
    + '<div class="combo-v2-welcome-list">'
    + '<div class="combo-v2-welcome-lead">Pro로 부스트 혜택을 계속 누려보세요</div>'
    + JNY_BOOST_PERKS_HTML
    + '</div></div></div>'
    + '<div class="combo-v2-skip-actions">'
    + '<button type="button" class="cd-btn cd-btn--brand combo-v2-skip-start" data-act="pro">Pro 알아보기</button>'
    + '<button type="button" class="combo-v2-skip-cancel" data-act="dismiss">괜찮아요</button>'
    + '</div>';
  const st = _jnyBoostScreenOpen(html, {
    cls: 'boost-screen--end', seqMs: JNY_BOOST_END_SEQ_MS,
    onClose: function (how) { jnyTrack('journey_boost_end_action', { boost_days: days, action: how, forced: force }); },
    onTap: function (e) {
      const b = e.target.closest('[data-act]');
      if (!b) { st.skip(); return; }
      if (b.dataset.act === 'pro') {
        if (typeof _playConfirmSfx === 'function') _playConfirmSfx();
        st.close('pro');
        st.done.then(function () { if (typeof openPlanSheet === 'function') openPlanSheet('boost_end', { boost_days: days }); });
      } else {
        if (typeof _playSfx === 'function') _playSfx('cancel.mp3');   // 건너뛰기 테스트 [취소]와 같은 소리
        st.close('dismiss');
      }
    },
  });
  return st.done;
}

// ── 여정 완료 화면(여정 구조 개편 2026-12-17, 사용자 지정) — 메인 여정을 100%(전부 클리어) 마친 뒤 지도에 처음 들어올 때 한 번 ──
//  추가 학습이 열렸다는 것과 그 성격(반대편 여정에서 아직 안 배운 내용 · 타이머 없음 · 진행도와 무관)을 알림. 계정·여정마다 한 번(띄우는 순간 기록).
//  화면 틀 = 학습 부스트 시작 안내(_jnyBoostScreenOpen — 줄마다 차례로 떠오름, 터치 = 남은 등장 건너뛰기 → 한 번 더 = 닫기, Android 뒤로가기도 같은 처리).
//  부스트 안내 판단(_jnyEntryReady)이 끝난 뒤에 띄우고, 지도 연출(jnyShowNews — 첫 추가 노드가 열리며 그쪽으로 스크롤)은 이 화면이 닫힌 뒤에 시작
const JNY_DONE_SEEN = 'jnyCourseDoneSeen:';   // + 계정 id + ':' + 과정
const JNY_DONE_SEQ_MS = 7700;                 // 마지막 목록 줄까지 다 뜨는 시각(style.css .boost-screen--done 지연값: 트로피 0.2 → 제목 0.9 → 첫 줄 1.9 → 목록 3.1·4.3·5.5·6.7, 각 1초)
let _jnyDoneScreen = null;                    // 띄운 완료 화면이 닫힐 때 풀리는 약속(없으면 null)
function _jnyDoneKey() { return JNY_DONE_SEEN + _jnyBoostAcct() + ':' + JNY_COURSE_KIND; }
function jnyCourseDoneDue() { try { return jnyMainDone() && !localStorage.getItem(_jnyDoneKey()); } catch (e) { return false; } }
// 지도를 그릴 때 부름 — 띄울 때면 부스트 판단 뒤에 띄우도록 예약(한 번만)
function jnyCourseDoneGate() {
  if (_jnyDoneScreen || !jnyCourseDoneDue()) return;
  try { localStorage.setItem(_jnyDoneKey(), String(Date.now())); } catch (e) {}   // 띄우기로 한 순간 기록(중간에 앱이 꺼져도 다시 뜨지 않게 — 부스트 안내와 같음)
  _jnyDoneScreen = _jnyEntryReady.then(jnyShowCourseDone);
}
// 지도 연출이 기다리는 것 — 부스트 판단 + (띄웠으면) 완료 화면 닫힘
function jnyAfterEntry() { return _jnyEntryReady.then(function () { return _jnyDoneScreen; }); }
function jnyShowCourseDone() {
  const other = JNY_COURSE_KIND === 'soloing' ? 'comping' : 'soloing';
  const names = (typeof CURRICULUM_NAMES !== 'undefined' && CURRICULUM_NAMES.unboxing) || {};
  jnyTrack('journey_course_done_viewed', { extra_count: JNY_XVIEW.list.length });
  const ic = function (body) { return '<svg class="boost-screen-perk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'; };
  const line = function (icon, text) { return '<div class="combo-v2-welcome-sub boost-screen-perk">' + ic(icon) + '<span>' + text + '</span></div>'; };
  const html =
    '<div class="combo-v2-skip-main"><div class="combo-v2-welcome-body">'
    + '<img src="image/trophy.png" alt="" class="boost-screen-fire">'
    + '<div class="combo-v2-skip-text">' + (names[JNY_COURSE_KIND] || '') + ' 여정 완료!</div>'
    + '<div class="combo-v2-welcome-list">'
    + '<div class="combo-v2-welcome-lead">여정을 모두 마쳤어요! 정말 고생하셨어요</div>'
    + line('<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>', '추가 학습이 열렸어요')   // lucide book-open
    + line('<path d="m12 3-1.9 5.8a2 2 0 0 1-1.287 1.288L3 12l5.8 1.9a2 2 0 0 1 1.288 1.287L12 21l1.9-5.8a2 2 0 0 1 1.287-1.288L21 12l-5.8-1.9a2 2 0 0 1-1.288-1.287Z"/>', (names[other] || '') + ' 여정 중 아직 배우지 않은 내용이에요')   // lucide sparkle
    + line('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>', '기다리는 시간 없이 바로 이어서 들을 수 있어요')   // 부스트 '대기 없음'과 같은 시계
    + line('<path d="M20 6 9 17l-5-5"/>', '진행도와 상관없이 원하는 만큼 배워보세요')   // lucide check
    + '</div></div></div>';
  const st = _jnyBoostScreenOpen(html, {
    cls: 'boost-screen--intro boost-screen--done',
    seqMs: JNY_DONE_SEQ_MS,
    onTap: function () { if (!st.skip()) st.close('tap'); },
  });
  return st.done;
}

// ── 승급시험 버튼(홈 책 버튼 아래) ──
//  '여정 등급'의 시험(사용자 지정 2026-11-25) — 칭호(페르소나)와 따로 관리하는 여정 등급(shared.js getJourneyGrade)의 다음 단계 시험.
//  → mission-session.html?promo=1&journey=1(출제·합격 처리 모두 여정 등급 기준). 합격하면 여정 등급이 오르고, 칭호가 그보다 낮으면 칭호도 같이 오른다.
//  열림(사용자 지정 2026-11-25): 여정 등급 < 칭호 = 언제든 / 여정 등급 = 칭호 = 지금 여정 진행도 100%(배너 진행도와 같은 값) 뒤 / 마지막 단계(기타마스터) = 잠김.
//  단, 다음 등급의 여정이 아직 없으면(준비중) 위 조건과 상관없이 잠김
//  잠김: 흑백 + 자물쇠, 눌러도 반응 없음.
function jnyPromoOpen() {
  const g = PERSONA_STAGES.indexOf(getJourneyGrade()), u = PERSONA_STAGES.indexOf(getUserPersona());
  if (g >= PERSONA_STAGES.length - 1) return false;
  if (!JOURNEY_GRADES_WITH_CONTENT.includes(PERSONA_STAGES[g + 1])) return false;   // 다음 등급 여정이 아직 없으면(라벨 '준비중') 잠김 — 사용자 지정 2026-11-25
  if (g < u) return true;
  // 같을 때: 지도에 깔린 코스가 그 등급의 여정일 때만 진행도를 본다. 등급의 여정이 아직 없어 아래 등급 코스를 걷는 중이면(준비 중) 잠김 —
  //  안 그러면 이미 100%인 아래 등급 지도로 다음 시험이 또 열려, 콘텐츠 없이 연달아 승급할 수 있음
  if (getCurrentCurriculum().stage !== getJourneyGrade()) return false;
  const c = jnyProgressCount();
  return c.all > 0 && c.done >= c.all;
}
function jnyRenderPromoBtn() {
  const btn = document.getElementById('journey-promo-btn');
  if (!btn) return;
  btn.classList.toggle('is-locked', !jnyPromoOpen());
  // 라벨: 다음 등급의 여정이 아직 없으면 '준비중'(사용자 지정 2026-11-25), 있으면 '승급시험'. 열림·잠김은 위 규칙 그대로
  const next = PERSONA_STAGES[PERSONA_STAGES.indexOf(getJourneyGrade()) + 1];
  const label = btn.querySelector('.journey-promo-label');
  if (label) label.textContent = next && !JOURNEY_GRADES_WITH_CONTENT.includes(next) ? '준비중' : '승급시험';
}
function jnyOpenPromo() {
  jnyTrack('journey_promo_btn_tapped', { open: jnyPromoOpen(), journey_grade: getJourneyGrade(), user_persona: getUserPersona() });
  if (!jnyPromoOpen()) return;   // 잠김: 아무 반응 없음(토스트 없음 — 사용자 지정 2026-11-25)
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-exit');
  setTimeout(() => { location.href = 'mission-session.html?promo=1&journey=1'; }, 260);
}

// ── 훈련 연계 배너(2026-11-25) — 관련 노드 옆, 6줄 곡선이 반대쪽 끝으로 휘어 비는 자리에 작은 카드. 누르면 그 훈련으로 ──
//  구성(사용자 지정): [타이틀] / [훈련 세부내용] (해금 조건 줄은 뺌 — 해금 전엔 옅게, 눌러도 반응 없음). 내용은 아래 표만 고치면 된다.
//   at = 배너를 둘 노드 번호(1부터, 범위면 가운데 노드), after = 이 노드(묶음)를 마치면 해금, title·detail = 화면 문구, url = 훈련 화면
//   money: true = 세부내용·이동을 머니코드 진행 랜덤으로(jnyMoneyPick)
//  자리: 노드 at의 묶음(설명 + 퀴즈 1·2·3) 안에서 곡선이 가장 멀리 휜 노드를 골라 그 반대편, 그 노드 높이 가운데
const JNY_TRAIN_BANNERS = {
  comping: [
    { at: 8,  after: 8,  title: '코드 맞추기',     detail: '필수 코드',               url: 'chord-name-quiz.html' },   // 레벨 1 이름(chord-name-quiz.js LEVEL_CONFIGS id '1')
    { at: 11, after: 11, title: '코드반주 훈련',   money: true },   // 세부내용·이동 = 노드 11에서 배운 머니코드 진행 중 하나(세션마다 랜덤, jnyMoneyPick)
    { at: 13, after: 13, title: '리하모니 화성학', detail: '다이어토닉 코드의 이해',  url: 'chord-combo.html' },
    { at: 17, after: 19, title: '스케일 훈련',     detail: '메이저 펜타토닉 스케일',  url: 'scale-training.html' },   // 노드 15~19
  ],
  soloing: [
    { at: 7,  after: 9,  title: '스케일 훈련',     detail: '메이저 펜타토닉 스케일',  url: 'scale-training.html' },   // 노드 5~9
    { at: 15, after: 16, title: '스케일 훈련',     detail: '메이저 스케일',           url: 'scale-training.html' },   // 노드 14~16
    { at: 18, after: 18, title: '코드 맞추기',     detail: '필수 코드',               url: 'chord-name-quiz.html' },
    { at: 21, after: 21, title: '리하모니 화성학', detail: '다이어토닉 코드의 이해',  url: 'chord-combo.html' },
  ],
};
const JNY_TRAIN_BANNER_MAX_W = 168;
// 반복 연습 카드(2026-12-23) — 같은 자리 규칙, node = 옆에 둘 노드 id(x: 추가 학습 구역의 노드). 열림 조건 = shared.js jnyPracticeOpen(연습 화면과 같음)
const JNY_PRACTICE_CARDS = {
  comping: [
    { practice: 'star', node: 'little-star', title: '작은 별' },
    { practice: 'songs', node: 'waltz-68', title: '노래 연습' },
    { practice: 'penta', node: 'pentatonic-g', title: '펜타 연습' },
    { practice: 'penta-rhythm', node: 'penta-rhythm', title: '펜타 리듬', x: true },
    { practice: 'chroma-rhythm', node: 'chromatic-rhythm', title: '크로메틱 리듬', x: true },
  ],
  soloing: [
    { practice: 'chroma', node: 'tab-chromatic', title: '크로메틱' },
    { practice: 'penta', node: 'pentatonic-g', title: '펜타 연습' },
    { practice: 'penta-rhythm', node: 'penta-rhythm', title: '펜타 리듬' },
    { practice: 'chroma-rhythm', node: 'chromatic-rhythm', title: '크로메틱 리듬' },
    { practice: 'star', node: 'little-star', title: '작은 별', x: true },
    { practice: 'songs', node: 'waltz-68', title: '노래 연습', x: true },
  ],
};
// 훈련·연습에서 돌아온 지도가 눌렀던 카드 자리로 가게(한 번). 지도를 불러오면 문은 바로 비움(shared.js takeDoor)
let _jnyReturnCard = (takeDoor() || {}).card || null;
// 머니코드 진행(노드 11 '머니코드와 칼립소주법'에서 배운 3가지 × 배운 키 C·G) — 코드반주 훈련 연습 화면(chordplay-practice.html)으로 바로.
//  고른 값은 세션(sessionStorage — 앱·탭을 새로 열 때까지) 동안 유지, 새 세션이면 다시 랜덤
const JNY_MONEY_PROGS = [
  { id: 'I-V-VIm-IV', C: 'C G Am F', G: 'G D Em C' },
  { id: 'I-VIm-IV-V', C: 'C Am F G', G: 'G Em C D' },
  { id: 'IV-V-VIm-I', C: 'F G Am C', G: 'C D Em G' },
];
const JNY_MONEY_KEY = 'jnyMoneyPick';
function jnyMoneyPick() {
  let pick = null;
  try { pick = JSON.parse(sessionStorage.getItem(JNY_MONEY_KEY) || 'null'); } catch (e) {}
  if (!pick || !JNY_MONEY_PROGS[pick.i] || (pick.k !== 'C' && pick.k !== 'G')) {
    pick = { i: Math.floor(Math.random() * JNY_MONEY_PROGS.length), k: Math.random() < 0.5 ? 'C' : 'G' };
    try { sessionStorage.setItem(JNY_MONEY_KEY, JSON.stringify(pick)); } catch (e) {}
  }
  const pr = JNY_MONEY_PROGS[pick.i];
  return { detail: pr[pick.k], url: 'chordplay-practice.html?id=' + encodeURIComponent(pr.id) + '&key=' + (pick.k === 'G' ? 7 : 0) + '&flat=0' };
}
function jnyTrainBannersHtml(W, CX, A, G) {
  let html = '';
  (JNY_TRAIN_BANNERS[JNY_COURSE_KIND] || []).concat((JNY_PRACTICE_ON && JNY_PRACTICE_CARDS[JNY_COURSE_KIND]) || []).forEach(function (bn) {
    if (bn.money) bn = Object.assign({}, bn, jnyMoneyPick());
    const d = bn.practice ? (bn.x ? JNY_XVIEW : JNY_VIEW).list.findIndex(function (n) { return n.id === bn.node; }) : bn.at - 1;
    if (d < 0 || (!bn.practice && !JNY_COURSE[d])) return;
    const waveAt = function (p) { return Math.sin(Math.PI * (jnyNodeY(p) - JNY_Y0) / (JNY_N * JNY_S)); };   // 추가 학습 노드는 머리 칸만큼 내려가 있어 y로 계산
    let best = -1, bestAbs = -1;
    JNY_FLAT.forEach(function (it, p) {
      if (it.type === 'box' || !!it.x !== !!bn.x || it.d !== d) return;
      const a = Math.abs(waveAt(p));
      if (a > bestAbs) { bestAbs = a; best = p; }
    });
    if (best < 0) return;
    const sin = waveAt(best);
    const curveX = CX + A * sin;
    const reach = 2.5 * G + 34 + 12;   // 곡선 바깥 줄(퍼짐 2.5×G) + 노드 반폭 34 + 여유 12
    // 곡선이 오른쪽에 있으면 왼쪽 [0, curveX − reach], 왼쪽에 있으면 오른쪽 [curveX + reach, W]
    const lo = sin >= 0 ? 0 : curveX + reach, hi = sin >= 0 ? curveX - reach : W;
    const free = hi - lo;
    if (free < (bn.practice ? 96 : 120)) return;   // 너무 좁으면 생략(작은 화면 대비). 연습 카드는 유일한 입구라 두 줄이 되더라도 보임(360px 추가 학습 24번 옆 약 110px)
    const bw = Math.min(JNY_TRAIN_BANNER_MAX_W, free - 8);
    const left = lo + (free - bw) / 2;
    const y = jnyNodeY(best);
    const pr = bn.practice ? jnyPracticeOpen(bn.practice, JNY_COURSE_KIND) : null;
    const open = bn.practice ? !!(pr && pr.open) : jnyUnitDone(bn.after - 1);
    if (bn.practice) bn = Object.assign({ detail: '반복 연습', url: 'journey-lesson.html?course=' + JNY_COURSE_KIND + '&practice=' + bn.practice }, bn);
    html += '<button type="button" class="journey-train-banner cd-card' + (open ? '' : ' is-locked') + '" style="left:' + left.toFixed(1) + 'px;top:' + y + 'px;width:' + bw.toFixed(1) + 'px"'
      + ' data-url="' + bn.url + '" data-card="' + (bn.practice || 't' + bn.at) + '"' + (bn.practice ? ' data-practice="' + bn.practice + '"' : '') + ' onclick="jnyOpenTraining(this)">'
      + '<span class="jtb-title">' + bn.title + '</span>'
      + (bn.detail ? '<span class="jtb-detail">' + bn.detail + '</span>' : '')
      + '</button>';
  });
  return html;
}
function jnyOpenTraining(btn) {
  jnyCloseBubble();
  jnyTrack('journey_train_banner_tapped', { training_url: (btn.dataset.url || '').split('?')[0], locked: btn.classList.contains('is-locked') });
  if (btn.classList.contains('is-locked')) return;   // 해금 전엔 반응 없음
  const url = btn.dataset.url;
  rememberDoor(url, _currentPageName(), btn.dataset.card);
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-exit');
  setTimeout(() => { location.href = url; }, 260);
}

// 진행도(배너 오른쪽 큰 숫자 + '진행도' 라벨) = 클리어한 노드 수 / 전체 노드 수(2026-12-17 여정 구조 개편 — 예전 2026-11-20은 열린 노드 수). 노드 상태가 바뀌면 renderJourney가 다시 부름
//  노드 늘리기(2026-11-24): 설명·퀴즈 노드를 셈(피크상자 노드는 보상이라 빼고)
function jnyProgressCount() { return JNY_VIEW.progressCount(); }   // 진행도 = 클리어한 노드 수 / 전체(피크상자 노드 제외) — 배너 진행도와 승급시험 열림(100%)이 같이 씀
function renderJourneyProgress(done, total) {
  const c = jnyProgressCount();
  const d = done ?? c.done, t = total ?? c.all;
  // 퍼센트 + 게이지(2026-11-25 — 노드가 늘어 '81' 같은 전체 수는 학습자에게 부담이라 비율로만). 내림 — 다 열기 전엔 100%가 안 나오게
  const pct = t > 0 ? Math.floor(d / t * 100) : 0;
  const elPct = document.getElementById('jhs-pct');
  const elFill = document.getElementById('jhs-fill');
  if (elPct) elPct.textContent = pct + '%';
  if (elFill) elFill.style.width = pct + '%';
}

// ── 노드 말풍선: 노드를 누르면 아래에 [제목 + 시작하기]. 같은 노드를 다시 누르거나 바깥을 누르면 닫힌다 ──
let _jnyBubbleIdx = -1;

function jnyCloseBubble() {
  document.getElementById('journey-bubble')?.remove();
  _jnyBubbleIdx = -1;
  jnyFitBubble();
}
// 말풍선이 경로(스테이지) 아래 끝을 넘으면 스테이지를 말풍선 아래 끝까지 늘림 — 맨 아래 노드의 말풍선이 스크롤 영역 끝(하단 독바 바로 위)에서 잘리지 않게(사용자 지적 2026-11-20).
//  늘린 만큼 스크롤할 수 있게 되고, 그 아래 스크롤 영역 아래 여백(.journey-body padding-bottom 24px)이 독바와의 간격·그림자 자리. 닫으면 원래 높이
function jnyFitBubble() {
  const stage = document.getElementById('journey-stage');
  if (!stage || !stage.dataset.h) return;
  const base = +stage.dataset.h, b = document.getElementById('journey-bubble');
  const need = b ? b.offsetTop + b.offsetHeight : 0;
  stage.style.height = Math.max(base, need) + 'px';
}

// 잠긴 설명 노드(묶음 d)의 해금 조건 문구 — 직전 묶음(d−1, 화면 번호 d)의 완료. 퀴즈 있는 묶음 = 마지막 퀴즈(d-3) 클리어, 퀴즈 없는 묶음 = 설명 끝까지 듣기(jnyUnitDone과 같은 기준)
function jnyLockCond(d, v) {   // v: 그 노드의 계산(메인 JNY_VIEW / 추가 노드 JNY_XVIEW). 문구 속 번호 = 지도에 보이는 번호(jnyNodeNum)
  const prev = (v || JNY_VIEW).list[d - 1];
  if (prev && v === JNY_XVIEW) d += JNY_COURSE.length;   // 추가 노드는 정식 노드 다음 번호
  if (!prev) return '';
  return prev.noQuiz || v === JNY_XVIEW ? d + '번 설명을 들으면 열려요' : d + '-3 퀴즈 클리어 시 열려요';   // 추가 노드는 설명만
}
function jnyOpenBubble(i) {
  const nodesEl = document.getElementById('journey-nodes');
  const node = nodesEl?.querySelector('.journey-node[data-idx="' + i + '"]');
  const fi = JNY_FLAT[i];   // i = 지도 노드 순번(JNY_FLAT)
  const fin = !!fi && fi.type === 'final';   // 완결 노드 — 제목 '챌린지' + [퀴즈 풀기](잠김: 비활성 + 열림 조건). 기록이 없어 '다시 풀기'로 바뀌지 않음
  const v = jnyViewOf(fi), item = fi && (fin ? { title: '챌린지' } : v.list[fi.d]);
  if (!node || !item || fi.type === 'box') return;
  jnyCloseBubble();
  const W = nodesEl.parentElement.clientWidth;
  const x = node.offsetLeft, y = node.offsetTop;   // 노드 중심(노드는 margin으로 중심 정렬)
  const bw = JNY_BUBBLE_W;
  const left = Math.max(8, Math.min(x - bw / 2, W - bw - 8));
  const el = document.createElement('div');
  el.id = 'journey-bubble';
  el.className = 'journey-bubble';
  el.style.left = left + 'px';
  el.style.width = bw + 'px';
  el.style.top = (y + 46) + 'px';   // 노드 아래끝(옆면 포함 약 y+34) 밑 + 꼬리 자리 12(별 호 보류 — 노드 늘리기 2026-11-24)
  el.style.setProperty('--jb-tail-x', (x - left) + 'px');
  // 말풍선(노드 늘리기 2026-11-24): 설명 노드 = 처음 [시작하기](설명 → 퀴즈 1), 들은 뒤 [설명 다시듣기] 하나 / 퀴즈 노드 = 제목 아래 '퀴즈 k' + [퀴즈 풀기], 클리어 뒤 [다시 풀기](그 노드 난이도 그대로)
  //  '퀴즈'는 따로 span(번역 사전이 숫자 없는 낱말로 찾게)
  const btn = function (label, args) { return '<button type="button" class="cd-btn cd-btn--blue journey-bubble-btn" onclick="jnyStartNode(' + args + (fi.x ? ', true' : '') + ')">' + label + '</button>'; };   // 추가 노드는 넷째 인자 true
  const lockedLec = fi.type === 'lec' && jnyItemState(fi, i) === 'locked' && !jnyDevOpen();   // 잠긴 설명 노드 — 제목은 보여 주고(어떤 내용인지 미리 파악) 버튼은 비활성 + 해금 조건
  el.innerHTML = '<div class="journey-bubble-head"><div class="journey-bubble-title">' + item.title + '</div>'
    + (fi.type === 'quiz' ? '<div class="journey-bubble-prog"><span>퀴즈</span> ' + fi.k + '</div>' : '')
    + (fin && jnyChalCount(JNY_COURSE_KIND) ? '<div class="journey-bubble-prog">' + jnyChalCount(JNY_COURSE_KIND) + '회 완주</div>' : '') + '</div>'
    + (fin
      ? (jnyFinalOpen()
        ? '<button type="button" class="cd-btn cd-btn--blue journey-bubble-btn" onclick="jnyStartChallenge()">퀴즈 풀기</button>'
        : '<button type="button" class="cd-btn cd-btn--gray journey-bubble-btn journey-bubble-btn--lock" disabled>여정을 모두 마치면 열려요</button>')
      : lockedLec
      ? '<button type="button" class="cd-btn cd-btn--gray journey-bubble-btn journey-bubble-btn--lock" disabled>' + jnyLockCond(fi.d, v) + '</button>'
      : fi.type === 'quiz'
      ? btn(jnyItemDone(fi) ? '다시 풀기' : '퀴즈 풀기', fi.d + ', &quot;quiz&quot;, ' + fi.k)
      : v.lecDone(fi.d) ? btn('설명 다시듣기', fi.d + ', &quot;replay&quot;, null') : btn('시작하기', fi.d + ', null, null'));
  nodesEl.appendChild(el);
  _jnyBubbleIdx = i;
  jnyFitBubble();   // 스크롤(jnyScrollToNode)보다 먼저 — 늘린 높이로 스크롤 끝을 계산하게
}

// 시작하기 — 노드 강의 페이지(journey-lesson.html)로. 코스는 지금 코드반주만 있음.
// i = 묶음 순번(JNY_COURSE, 추가 노드면 추가 노드 목록 안 순번). mode: 없음 = 처음(강의 → 퀴즈 1) / 'quiz' = 퀴즈 노드 k(star=k — 그 단계 퀴즈만, journey-lesson.js quizStar) / 'replay' = 설명만 다시
// x: 추가 노드 — 주소 = 내용 여정(course)·그 여정 안 일차 + extra=1(강의 페이지가 기록을 추가 노드 공간에 함 — shared.js jnyRecKind)
function jnyStartNode(i, mode, k, x) {
  if (jnyBoostEndGate()) return;   // 말풍선을 연 뒤 부스트가 끝난 경우에도 종료 안내 먼저
  const v = x ? JNY_XVIEW : JNY_VIEW;
  if (!mode && v.nodeState(i) === 'locked' && !jnyDevOpen()) return;   // 잠긴 설명 노드는 시작하지 않음(말풍선 버튼은 비활성이지만 어떤 경로로도 막음)
  jnyCloseBubble();
  jnyTrack('journey_node_started', { node_id: v.list[i] ? v.list[i].id : null, day: v.list[i] ? v.day(i) : null, mode: mode || 'first', quiz_k: k || null, extra: !!x });
  const url = 'journey-lesson.html?course=' + v.content + '&day=' + v.day(i) + (mode ? '&' + mode + '=1' : '') + (k ? '&star=' + k : '') + (x ? '&extra=1' : '');
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-exit');
  setTimeout(() => { location.href = url; }, 260);
}

// 챌린지 — 강의 없이 바로 퀴즈. 주소 = 고른 여정(course) + challenge=1
function jnyStartChallenge() {
  if (jnyBoostEndGate()) return;
  if (!jnyFinalOpen()) return;
  jnyCloseBubble();
  jnyTrack('journey_node_started', { node_id: 'challenge', day: null, mode: 'quiz', quiz_k: 3, extra: false });
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-exit');
  setTimeout(() => { location.href = 'journey-lesson.html?course=' + JNY_VIEW.content + '&challenge=1'; }, 260);
}

// ── 지도로 돌아왔을 때: 방금 클리어한 노드로 스크롤 + 새로 열린 노드 연출(노드 늘리기 2026-11-24 — 퀴즈 1을 마치면 지도로 나옴) ──
//  지도에서 마지막으로 본 진행(완료한 노드 수 / 잠금이 풀린 노드 수 — 둘 다 앞에서부터 차례로 차는 값)을 코스별로 기억해 두고, 다시 그릴 때 늘었으면 한 번 보여 줌.
//  강의·퀴즈 어느 쪽에서 끝났든(퀴즈 1·2·3, 퀴즈 없는 노드의 설명) 같은 경로. 처음 보는 지도(기록 없음)는 지금 위치만 기록. 폭이 0(숨은 홈 탭)이면 건너뜀(보일 때 home.js가 다시 그림)
const JNY_SEEN_KEY = 'jnySeen:' + JNY_COURSE_KIND;
// 2026-12-01 사용자 지정: 홈을 거치지 않고(완주 화면 [다음 학습]) 노드를 여러 개 이어서 깬 뒤 돌아오면, 그동안 클리어한 노드를 '클리어한 순서대로' 하나씩
//  그 노드로 스크롤 → 파랗게 채워지는 연출(--filling) → 다음 노드 … 마지막에 새로 열린(아직 안 한) 노드가 열리는 연출(--opening).
//  연출 전에는 채울 노드를 옅은 회색(--prefill), 열릴 노드를 옅게(--pre) 둔다. 노드 하나면 스크롤 한 번 + 채움 + 열림(예전 연출에 채움만 더함).
//  지도를 터치하면 남은 연출을 한 번에 끝냄(노드가 많아도 기다리지 않게). 학습 부스트 안내 화면이 떠 있으면 닫힌 뒤에 시작(안 보이는 동안 지나가지 않게).
//  다시 그려지면(renderJourney) 진행 중인 연출은 토큰으로 무시.
const JNY_FILL_OVERLAP_MS = 80;   // 한 노드가 차오르기 시작한 뒤 다음 노드로 스크롤을 시작하기까지 — 노드당 간격 = 스크롤 + 이 값 + 안정 대기(약 0.4~0.5초)로 채움(0.65초)이 끝나기 전에 다음 노드가 이어 차오름(맞물림)
// 2026-12-24 사용자 지정: 여러 개를 하나씩 채우면 너무 김(다시 로그인하면 35개에 13초) → 이 수 이상이면 멈추지 않고 한 번에 훑으며 차오름. 몇 개든 채움까지 약 1.5초
const JNY_SWEEP_FROM = 4;    // 이 수부터 한 번에 훑기(3개까지는 노드마다)
const JNY_SWEEP_MS = 900;    // 훑는 시간(마지막 노드가 차오르는 0.65초가 뒤에 붙음)
let _jnyNewsTok = 0;
let _jnyNewsPlaying = false;   // 채움·열림 연출이 도는 동안 — 이때 지도를 다시 그리면 진행 중인 연출이 끊기고 남은 노드가 한꺼번에 채워져 보이므로 renderJourney가 미뤘다가 끝난 뒤 한 번 그림
let _jnyRenderPending = false;
function jnyShowNews() {
  const nodesEl = document.getElementById('journey-nodes');
  if (!nodesEl || !nodesEl.parentElement.clientWidth) return false;
  const tok = ++_jnyNewsTok;
  const donePos = [];
  const opened = [];
  JNY_FLAT.forEach(function (it, p) {
    if (it.type === 'box') return;
    if (jnyItemDone(it)) donePos.push(p);
    if (jnyItemState(it, p) !== 'locked') opened.push(p);
  });
  const done = donePos.length, unl = opened.length;
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(JNY_SEEN_KEY) || 'null'); } catch (e) {}
  const saveSeen = function () { try { localStorage.setItem(JNY_SEEN_KEY, JSON.stringify({ done: done, unl: unl })); } catch (e) {} };
  if (!seen || done <= seen.done || !done) { saveSeen(); return false; }
  const nodeAt = function (p) { return nodesEl.querySelector('.journey-node[data-idx="' + p + '"]'); };
  const fills = donePos.slice(seen.done || 0);   // 지난번 지도를 본 뒤 클리어한 노드(진행은 앞에서부터 차례로 차므로 앞의 seen.done개는 이미 본 것)
  const opens = opened.slice(seen.unl || 0).filter(function (p) { return fills.indexOf(p) < 0; });   // 이번에 열렸고 아직 안 한 노드(지금 할 노드 — 타이머 상태로 열린 설명 노드 포함)
  fills.forEach(function (p) { nodeAt(p)?.classList.add('journey-node--prefill'); });
  opens.forEach(function (p) { nodeAt(p)?.classList.add('journey-node--pre'); });
  // 시작 위치 = 이미 클리어했던 마지막 노드(없으면 처음 채울 노드). 페이지를 새로 불러오면 지도는 맨 위(노드 1)에서 시작하므로, 연출이 거기서부터 미끄러져 내려오지 않게 바로 옮겨 둔다
  //  (부스트 안내 판단을 기다리는 동안에도 이 위치에 있음)
  const anchor = nodeAt(seen.done > 0 ? donePos[seen.done - 1] : fills[0]);
  if (anchor) jnyScrollToNode(anchor, true);
  let finished = false;
  const fillOne = function (p) {
    const el = nodeAt(p);
    if (!el || !el.classList.contains('journey-node--prefill')) return;
    el.classList.remove('journey-node--prefill');
    el.classList.add('journey-node--filling');
    el.addEventListener('animationend', function h(e) { if (e.target !== el) return; el.removeEventListener('animationend', h); el.classList.remove('journey-node--filling'); });
  };
  const openOne = function (p) {
    const el = nodeAt(p);
    if (!el || !el.classList.contains('journey-node--pre')) return;
    el.classList.remove('journey-node--pre');
    el.classList.add('journey-node--opening');
    el.addEventListener('animationend', function h(e) { if (e.target !== el) return; el.removeEventListener('animationend', h); el.classList.remove('journey-node--opening'); });
  };
  const finishAll = function () {   // 터치 스킵 — 남은 채움·열림을 한 번에(연출 없이 최종 모습으로)
    if (finished || tok !== _jnyNewsTok) return;
    finished = true;
    fills.forEach(function (p) { nodeAt(p)?.classList.remove('journey-node--prefill'); });
    opens.forEach(function (p) { nodeAt(p)?.classList.remove('journey-node--pre'); });
    const last = nodeAt(opens.length ? opens[opens.length - 1] : fills[fills.length - 1]);
    if (last) jnyScrollToNode(last);
  };
  const body = nodesEl.closest('.journey-body, .journey-page .cd-body');
  const onTouch = function () { finishAll(); };
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const alive = function () { return !finished && tok === _jnyNewsTok; };
  // 첫 노드 자리에서 마지막 노드 자리까지 한 번에 미끄러지며, 지나간 만큼 채움(스크롤과 채움이 같은 진행률을 씀)
  const sweep = function () {
    return new Promise(function (res) {
      const last = nodeAt(fills[fills.length - 1]);
      if (!body || !last) { fills.forEach(fillOne); res(); return; }
      const from = body.scrollTop;
      jnyScrollToNode(last, true);
      const to = body.scrollTop;
      body.scrollTop = from;
      const t0 = performance.now();
      let n = 0;
      (function tick() {
        if (!alive()) { res(); return; }   // 터치로 건너뛰었거나 다시 그려짐 — 스크롤을 더 건드리지 않음
        const t = Math.min(1, (performance.now() - t0) / JNY_SWEEP_MS), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(2 - 2 * t, 2) / 2;
        body.scrollTop = from + (to - from) * e;
        while (n < Math.ceil(e * fills.length)) fillOne(fills[n++]);
        if (t < 1) requestAnimationFrame(tick); else res();
      })();
    });
  };
  const run = async function () {
    if (tok !== _jnyNewsTok) return;   // 기다리는 사이 다시 그려짐 — 새로 그린 쪽이 다시 연출(본 기록을 아직 안 남겨서 같은 노드로)
    saveSeen();   // 연출을 실제로 시작할 때 기록(기다리는 사이 다시 그려지거나 떠나도 다음에 다시 보여 줌)
    _jnyNewsPlaying = true;
    if (body) body.addEventListener('pointerdown', onTouch, { once: true, capture: true });
    try {
      // 클리어한 순서대로 한 노드씩: 그 노드로 스크롤(도착을 기다림) → 채움 시작 → 채움이 끝나기 전에 다음 노드로 이어감. 많으면 한 번에 훑음
      const many = fills.length >= JNY_SWEEP_FROM;
      if (many) await sweep();
      for (let i = 0; !many && i < fills.length; i++) {
        if (!alive()) return;
        const el = nodeAt(fills[i]);
        if (el) { jnyScrollToNode(el); await jnyScrollSettled(body, 1200); }
        if (!alive()) return;
        fillOne(fills[i]);
        await sleep(JNY_FILL_OVERLAP_MS);
      }
      if (!alive()) return;
      // 마지막 — 새로 열린 노드(지금 할 노드)가 열리고 거기서 멈춤
      if (opens.length) {
        const first = nodeAt(opens[0]);
        if (first) { jnyScrollToNode(first); await jnyScrollSettled(body, 1200); }
        if (!alive()) return;
        opens.forEach(function (p, n) { setTimeout(function () { if (alive()) openOne(p); }, n * 160); });
        await sleep((opens.length - 1) * 160 + 700);
      } else {
        await sleep(700);   // 마지막 채움이 끝날 때까지
      }
    } finally {
      finished = true;
      if (body) body.removeEventListener('pointerdown', onTouch, { capture: true });
      _jnyNewsPlaying = false;
      if (_jnyRenderPending) { _jnyRenderPending = false; renderJourney(); }   // 연출 중에 미뤄 둔 다시 그리기
    }
  };
  // 학습 부스트 시작·종료 안내 판단·화면이 끝난 뒤에 시작(홈은 지도를 그 판단보다 먼저 그림 — 흰 화면 뒤에서 연출이 지나가지 않게)
  jnyAfterEntry().then(run);   // 부스트 안내·여정 완료 화면이 끝난 뒤
  jnyHomeTouch();   // 연출로 보여 준 것도 홈 세션 시작
  return true;
}

// ── 홈 세션 만료 → 지금 할 노드로(사용자 지정 2026-11-25) ──
//  세션 = 홈(여정 지도)에서 마지막으로 조작(스크롤·탭)한 뒤 30분 안(분석 세션 analytics-sdk.js SESSION_TIMEOUT_MS와 같은 기준). 페이지를 새로 불러오면(앱 재시작·강의에서 돌아옴) 기록이 없으니 만료.
//  만료 뒤 홈 탭을 보는 순간 '가장 마지막 활성 노드'(잠금이 풀린 마지막 설명·퀴즈 노드 = 지금 할 노드, 타이머 중인 설명 노드 포함)를 화면 가운데로 바로 옮김. 세션 안이면 보던 위치 그대로.
//  방금 클리어한 노드 연출(jnyShowNews)이 있으면 그쪽이 먼저(renderJourney)
const JNY_HOME_SESSION_MS = 30 * 60 * 1000;
let _jnyHomeLast = 0;   // 메모리에만 — 페이지를 새로 불러오면 0(= 만료)
let _jnyEntering = false;   // 홈 탭을 막 보여 주는 중(home.js switchTab·journey.html 진입이 jnyMarkEnter로 켬) — 그때만 판단. 크기 변경·타이머 끝·상자 수령 같은 다시 그리기에선 스크롤을 옮기지 않음
function jnyMarkEnter() { _jnyEntering = true; }
function jnyHomeTouch() { _jnyHomeLast = Date.now(); }
function jnyFocusIfExpired() {
  const nodesEl = document.getElementById('journey-nodes');
  if (!_jnyEntering || !nodesEl || !nodesEl.parentElement.clientWidth) return;   // 숨은 홈 탭(폭 0)은 건너뜀 — 보일 때 home.js가 다시 그림
  _jnyEntering = false;
  const card = _jnyReturnCard && nodesEl.querySelector('.journey-train-banner[data-card="' + _jnyReturnCard + '"]');
  _jnyReturnCard = null;
  if (card) { jnyHomeTouch(); jnyScrollToNode(card, true); return; }
  const expired = !_jnyHomeLast || Date.now() - _jnyHomeLast > JNY_HOME_SESSION_MS;
  jnyHomeTouch();
  if (!expired) return;
  let last = -1;
  JNY_FLAT.forEach(function (it, p) { if (it.type !== 'box' && !(it.type === 'final' && !jnyMainDone()) && jnyItemState(it, p) !== 'locked') last = p; });   // DEV로만 열린 완결 노드는 들어올 때 스크롤 대상에서 뺌(지금 진행 위치로 가게)
  const node = last >= 0 && nodesEl.querySelector('.journey-node[data-idx="' + last + '"]');
  if (node) jnyScrollToNode(node, true);
}
// 홈 지도에서의 조작 = 세션 이어짐(스크롤은 거품이 안 올라와 캡처로 받음)
document.addEventListener('scroll', function (e) { if (e.target && e.target.closest && e.target.closest('.journey-body, .journey-page .cd-body')) jnyHomeTouch(); }, true);
document.addEventListener('pointerdown', function (e) { if (e.target.closest?.('.journey-body, .journey-page .cd-body')) jnyHomeTouch(); }, true);

// 챌린지를 완주하고 지도로 돌아온 때 — 깃발 노드로 스크롤 → 횟수가 직전 값에서 새 값으로 바뀌며 라벨이 한 번 커짐(첫 완주면 원판도 파랗게 차오름).
//  다른 기기의 완주를 받아온 경우는 news가 없어 숫자만 바뀜. 돌려주는 값 = 연출을 맡았는지(맡았으면 홈 세션 스크롤을 건너뜀)
function jnyShowChalNews() {
  const nodesEl = document.getElementById('journey-nodes');
  if (!nodesEl || !nodesEl.parentElement.clientWidth) return false;
  const prev = jnyChalNews(JNY_COURSE_KIND);
  const node = nodesEl.querySelector('.journey-node--final'), label = nodesEl.querySelector('.journey-chal-count');
  if (prev === null || !node || !label) return false;
  const now = label.textContent;
  if (prev) label.textContent = prev + '회 완주';
  else { label.style.visibility = 'hidden'; node.classList.add('journey-node--prefill'); }
  jnyScrollToNode(node, true);
  jnyAfterEntry().then(async function () {
    if (!node.isConnected) return;   // 그 사이 다시 그려짐 — 새로 그린 쪽이 다시 연출
    jnyChalNews(JNY_COURSE_KIND, true);
    jnyScrollToNode(node);
    await jnyScrollSettled(node.closest('.journey-body, .journey-page .cd-body'), 1200);
    if (!node.isConnected) return;
    if (!prev) { node.classList.remove('journey-node--prefill'); node.classList.add('journey-node--filling'); }
    label.textContent = now;
    label.style.visibility = '';
    label.classList.add('is-pop');
  });
  jnyHomeTouch();
  return true;
}

// 피크상자 노드 받기 — 상자 1개(노드 늘리기 2026-11-24). 서버 RPC(계정당 키 1회 — supabase/journey_peakbox.sql) 우선, 로그인 전·DB 미감지면 기기 폴백(앱 공용 퀘스트 수령과 같은 방식)
let _jnyClaiming = false;
async function jnyClaimBox(b) {
  if (_jnyClaiming || jnyBoxClaimed(b)) return;
  _jnyClaiming = true;
  try {
    const key = jnyBoxKey(b);
    const r = typeof _peakRpc === 'function' ? await _peakRpc('claim_journey_peakbox', { p_key: key }) : null;
    let got = 0;
    jnyTrack('journey_box_claimed', { box_index: b, result: r ? (r.ok ? 'ok' : (r.reason || 'failed')) : (typeof getStoredAuth === 'function' && getStoredAuth().token && !jnyDev() ? 'network_failed' : 'local') });
    if (r) {
      if (!r.ok && r.reason !== 'already') return;   // 그 밖의 실패(계정 행 없음 등)는 받지 않은 채로 둠
      if (r.ok) { got = 1; if (typeof _peakState !== 'undefined') _peakState = Object.assign({}, _peakState, { peakbox_count: r.peakbox_count != null ? r.peakbox_count : (_peakState.peakbox_count || 0) + 1, loaded: true }); }
    } else if (typeof getStoredAuth === 'function' && getStoredAuth().token && !jnyDev()) {
      return;   // 로그인 유저인데 서버 응답 실패(네트워크 등) — 기기에만 주면 서버 값에 덮여 사라지므로(유령 상자) 받지 않은 채로 두고 다시 누르게 함
    } else if (typeof _localPeakGet === 'function') {   // 비로그인·dev: 기기 폴백
      const l = _localPeakGet();
      _localPeakSet(l.balance, l.peakbox_count + 1);
      if (typeof _peakState !== 'undefined') _peakState = Object.assign({}, _peakState, { peakbox_count: (_peakState.peakbox_count || 0) + 1, loaded: true });
      got = 1;
    }
    const o = jnyLoad(JNY_BOX_KEY);
    o[key] = Date.now();   // 'already'(다른 기기에서 받음)도 받은 것으로
    try { localStorage.setItem(JNY_BOX_KEY, JSON.stringify(o)); } catch (e) {}
    if (typeof renderPeakboxBadge === 'function') renderPeakboxBadge();
    renderJourney();
    if (got && typeof showPeakboxRewardModal === 'function') showPeakboxRewardModal(got);
  } finally { _jnyClaiming = false; }
}

// 노드를 누르면 그 노드로 자동 스크롤(사용자 지정 2026-11-15) — 노드(+ 별 + 열린 말풍선) 묶음이 스크롤 영역의 세로 가운데에 오도록 부드럽게.
//  스크롤 영역 = 노드를 감싼 .journey-body(홈 탭) 또는 .cd-body(journey.html 단독 페이지). 맨 위·맨 아래 노드는 브라우저가 스크롤 끝에서 멈춤
function jnyScrollToNode(node, instant) {   // instant: 애니메이션 없이 바로(홈 세션 만료 뒤 처음 보여 줄 때)
  const sc = node.closest('.journey-body, .journey-page .cd-body');
  if (!sc) return;
  const scR = sc.getBoundingClientRect(), nR = node.getBoundingClientRect();
  const bubble = document.getElementById('journey-bubble');
  const top = nR.top;
  const bottom = bubble ? bubble.getBoundingClientRect().top + bubble.offsetHeight : nR.bottom + 20;   // 말풍선이 없으면 노드 아래 별 호까지(노드 아래 약 20px). 말풍선은 위쪽 기준으로 커지며 나타나 등장 중 높이가 작게 재지므로 실제 높이(offsetHeight)로
  const target = sc.scrollTop + (top + bottom) / 2 - (scR.top + scR.height / 2);
  sc.scrollTo({ top: Math.max(0, target), behavior: instant ? 'auto' : 'smooth' });
}

// 부드러운 스크롤이 멈출 때까지 기다림(sc = 스크롤 영역). 움직임이 시작됐다면 60ms 동안 안 변할 때, 아예 안 움직이면 180ms 뒤에, 어떤 경우든 maxMs 안에 끝남 — 연출이 고정 시계가 아니라 실제 스크롤 도착에 맞춰 진행
function jnyScrollSettled(sc, maxMs) {
  return new Promise(function (res) {
    if (!sc) { res(); return; }
    const t0 = performance.now();
    let last = sc.scrollTop, since = t0, moved = false;
    (function tick() {
      const now = performance.now(), cur = sc.scrollTop;
      if (cur !== last) { last = cur; since = now; moved = true; }
      if ((moved && now - since >= 60) || (!moved && now - t0 >= 180) || now - t0 >= maxMs) { res(); return; }
      requestAnimationFrame(tick);
    })();
  });
}

document.addEventListener('click', e => {
  const node = e.target.closest?.('.journey-node');
  if (node && node.closest('#journey-nodes')) {
    if (jnyBoostEndGate()) return;   // 홈에 머무는 동안 부스트가 끝났으면 노드보다 종료 안내 먼저(바뀐 동작 — 피크·대기 — 을 알리기 전에 실행하지 않음)
    const i = Number(node.dataset.idx);   // 지도 노드 순번(JNY_FLAT)
    const it = JNY_FLAT[i];
    if (!it) return;
    const st = jnyItemState(it, i);
    jnyTrack('journey_node_tapped', Object.assign(jnyItemProps(it), { state: st }));
    if (it.type === 'box') { jnyCloseBubble(); jnyScrollToNode(node); if (st === 'ready') jnyClaimBox(it.b); return; }   // 상자 노드는 말풍선 없음 — 받을 수 있으면 바로 받기, 아니면 스크롤만
    if (st === 'locked' && it.type !== 'lec' && it.type !== 'final' && !jnyDevOpen()) { jnyCloseBubble(); jnyScrollToNode(node); return; }   // 완결 노드는 잠겨도 말풍선(열림 조건)   // 잠긴 퀴즈 노드는 아무것도 열지 않음(스크롤만). 잠긴 설명 노드는 아래에서 비활성 말풍선(제목 + 해금 조건)
    if (st === 'timer') { jnyCloseBubble(); jnyScrollToNode(node); jnyAskUnlock(it.d); return; }   // 타이머는 설명 노드에만(묶음 순번으로 해제)
    if (i === _jnyBubbleIdx) jnyCloseBubble(); else { jnyOpenBubble(i); jnyScrollToNode(node); }   // 말풍선을 닫는 탭은 스크롤 안 함
    return;
  }
  if (_jnyBubbleIdx >= 0 && !e.target.closest?.('#journey-bubble')) jnyCloseBubble();
});

function closeJourney() {
  _playTap();
  const shell = document.querySelector('.app-shell');
  if (shell) {
    shell.classList.add('project-exit');
    setTimeout(() => { location.href = 'home.html'; }, 260);
  } else {
    location.href = 'home.html';
  }
}

// 앱 복귀(shared.js onAppReturn): 남은 시간 글자는 바로, 진행도는 60초 넘게 나갔을 때 서버와 다시 맞춤
if (typeof onAppReturn === 'function') onAppReturn(function (info) {
  jnyTickTimers();
  jnyRenderBoost();
  if (info.awayMs > 60000 && getStoredAuth().token) jnySyncProgress();
});

document.addEventListener('DOMContentLoaded', () => {
  let _rt = null;
  window.addEventListener('resize', () => { clearTimeout(_rt); _rt = setTimeout(renderJourney, 120); });

  // 홈 탭(home.html)에 임베드된 경우: 페이지 초기화(커버·진입 애니메이션)는 home.js 몫이고,
  // 경로 렌더는 홈 탭이 보일 때 home.js가 renderJourney()를 부른다(숨겨진 동안은 폭이 0이라 재야 한다).
  if (!document.body.classList.contains('journey-page')) return;

  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-enter');

  jnyMarkEnter();   // 단독 페이지 진입 = 새 홈 세션
  renderJourney();

  lucide.createIcons();

  const cover = document.getElementById('page-cover');
  if (cover) {
    requestAnimationFrame(() => {
      cover.classList.add('cover-out');
      setTimeout(() => { cover.style.display = 'none'; }, 200);
    });
  }
});
