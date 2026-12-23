// ═══════════════════════════════════════════════════════════════
// curriculum-select.js — 커리큘럼 선택 화면 (디자인 단계)
// 홈 책 버튼·시작 안내의 "다른 걸 배우고 싶어요"가 연다. 탑바는 X만.
// 가운데: ‹ 단계(페르소나) › 로 좌우 이동 → 아래에 통기타(코드반주) · 일렉기타(솔로잉) 로티 + 그림자 + 커리큘럼 이름.
// 커리큘럼 이름·열림 범위·고르고 난 뒤의 동작은 아직 미정 — 지금은 자리표시.
// ═══════════════════════════════════════════════════════════════

// 단계별 열림 범위 — 여정이 있는 단계(shared.js JOURNEY_GRADES_WITH_CONTENT, 1차: 언박싱만) + 여정 등급으로 올라간 단계까지(여정 구조 개편 2026-12-17:
//  승급 전엔 위 단계 선택 불가, 위 단계 유저가 아래 단계를 고르는 건 가능). 커리큘럼 이름은 shared.js CURRICULUM_NAMES(홈 배너와 같은 원본).
const JCS_GRADE_IDX = Math.max(0, PERSONA_STAGES.indexOf(getJourneyGrade()));
const JCS_STAGES = PERSONA_STAGES.map((key, i) => ({
  key,
  badge: ['badge_1_bronze', 'badge_2_silver', 'badge_3_gold', 'badge_4_diamond', 'badge_5_challenger'][i],
  content: JOURNEY_GRADES_WITH_CONTENT.includes(key),
  reached: i <= JCS_GRADE_IDX,
  get open() { return this.content && this.reached; },
  names: CURRICULUM_NAMES[key],
}));

// ── 여정 1개 고정(여정 구조 개편 2026-12-17, 사용자 확정) ──
//  지금 여정 = 고른 여정(getCurrentCurriculum, 고른 적 없으면 없음). 진행도는 홈 지도와 같은 계산(shared.js jnyCourseView — 클리어 노드 수 / 전체).
//  · 지금 여정은 파란 진행도 숫자·반대편은 회색 비활성, 100%인 여정에 '완료' / 지금 여정이 100%면 반대편 여정은 비활성(다른 여정 내용은 100% 뒤 추가 노드로)
//  · 다른 여정을 고르면 바로 바꾸지 않고 브레이크 모달 — 기록은 여정마다 남고 돌아오면 이어서
//  진행 기록은 아직 단계 구분이 없음(언박싱 여정만 있음) → 진행도·라벨은 기록이 있는 단계(JNY_COURSES = 언박싱)에서만 보임
function _jcsMain() { return hasChosenJourney() ? getCurrentCurriculum() : null; }
function _jcsPct(kind) {
  const c = jnyCourseView(kind).progressCount();
  return c.all ? Math.floor(c.done / c.all * 100) : 0;   // 내림 — 다 끝내기 전엔 100%가 안 나오게(홈 배너와 같음)
}
// 이 단계·여정을 지금 고를 수 없는가 — 지금 여정이 100%면 반대편(같은 단계의 다른 여정)
function _jcsLockedByDone(stageKey, kind) {
  const main = _jcsMain();
  return !!main && main.stage === stageKey && main.kind !== kind && _jcsPct(main.kind) >= 100;
}

// 대표 그림 — 기본은 SVG(안에 CSS 애니메이션 포함: 칩이 둥실, 음표가 차례로 통통).
//   코드반주 = 코드 이름 C·Am·F 칩 / 솔로잉 = 곡선 오선지 위 동요 한 구절
// 같은 이름의 로티 파일(path)을 넣으면 코드 수정 없이 로티가 우선한다. 없으면(404) SVG를 쓴다.
const JCS_ART = {
  comping: { path: 'lottie/course_comping.json', fallback: 'image/course_comping.svg', fallbackClass: '' },
  soloing: { path: 'lottie/course_soloing.json', fallback: 'image/course_soloing.svg', fallbackClass: '' },
};

const JCS_PCT_PX = 52;   // 진행도 숫자 크기 — 숫자 높이는 약 58%(30px)

let _jcsIdx = 0;
let _jcsAnims = [];
let _jcsTimers = [];
let _jcsClosed = false;
let _jcsBusy = false;

function _jcsLater(fn, ms) {
  const id = setTimeout(() => { _jcsTimers = _jcsTimers.filter(t => t !== id); if (!_jcsClosed) fn(); }, ms);
  _jcsTimers.push(id);
}

// 이탈 정리 — 모든 출구(X·pagehide·앱 전환)가 같은 함수를 부른다. 멱등.
function _jcsCleanup() {
  _jcsClosed = true;
  _jcsTimers.forEach(clearTimeout);
  _jcsTimers = [];
  _jcsAnims.forEach(a => { try { a.destroy(); } catch (_) {} });
  _jcsAnims = [];
}

// 어디서 왔는지(?from=intro 면 시작 안내, 그 외는 홈)로 명시적으로 돌아간다.
// history.back()은 쓰지 않는다 — shared.js가 #back-btn이 있는 모든 페이지에 뒤로가기 가드용 더미 history를 쌓아 둬서,
// back()은 이전 페이지가 아니라 그 더미를 되감고 → popstate가 다시 이 함수를 불러 화면에서 못 나가는 루프가 된다.
function closeCurriculumSelect() {
  if (_jcsClosed) return;   // 연타·가드 재호출로 중복 이동 방지
  _jcsCleanup();
  const from = new URLSearchParams(location.search).get('from');
  const dest = from === 'intro' ? 'journey-intro.html' : 'home.html';
  const shell = document.querySelector('.app-shell');
  if (shell) { shell.classList.add('project-exit'); setTimeout(() => { location.href = dest; }, 260); } else location.href = dest;
}

function _jcsMountArt(kind) {
  const box = document.getElementById('jcs-art-' + kind);
  const cfg = JCS_ART[kind];
  const fallback = () => { if (!_jcsClosed) box.innerHTML = `<img class="jcs-art-img ${cfg.fallbackClass}" src="${cfg.fallback}" alt="">`; };
  if (typeof lottie === 'undefined') { fallback(); return; }
  fetch(cfg.path)
    .then(r => { if (!r.ok) throw new Error('no lottie'); return r.json(); })
    .then(data => {
      if (_jcsClosed) return;
      _jcsAnims.push(lottie.loadAnimation({ container: box, renderer: 'svg', loop: true, autoplay: true, animationData: data }));
    })
    .catch(fallback);
}

function _jcsRender() {
  const st = JCS_STAGES[_jcsIdx];
  document.getElementById('jcs-persona-badge').src = 'image/' + st.badge + '.png';
  document.getElementById('jcs-persona-name').textContent = PERSONA_NAMES[st.key];
  const main = _jcsMain(), hasRec = typeof JNY_COURSES !== 'undefined' && st.key === 'unboxing';   // 진행 기록이 있는 단계(위 설명)
  ['comping', 'soloing'].forEach(kind => {
    const el = document.getElementById('jcs-course-' + kind);
    const off = _jcsLockedByDone(st.key, kind);
    const can = st.open && !off;
    el.dataset.open = can ? '1' : '0';
    el.setAttribute('aria-disabled', can ? 'false' : 'true'); // 닫힌 단계·비활성 여정은 앱 공용 탭 효과음도 건너뛴다
    el.classList.toggle('is-off', st.open && off);             // 지금 여정을 끝내 막힌 반대편 여정 — 흐리게
    document.getElementById('jcs-name-' + kind).textContent = st.names[kind]; // 닫힌 단계도 이름은 보인다(흐리게 — CSS data-open=0)
    // 그림 위 = 상태(진행 중|완료), 이름 아래 = 진행도 숫자만 크게(여정 노드와 같은 숫자 모양)
    const show = st.open && hasRec, pct = show ? _jcsPct(kind) : 0;
    const now = !!main && main.stage === st.key && main.kind === kind;
    const state = document.getElementById('jcs-state-' + kind);
    state.textContent = show && pct >= 100 ? '완료' : '';
    const num = document.getElementById('jcs-pct-' + kind);
    num.innerHTML = show ? jnyNumSvg(pct + '%', JCS_PCT_PX) : '';
    if (show) { num.setAttribute('role', 'img'); num.setAttribute('aria-label', '진행도 ' + pct + '%'); } else num.removeAttribute('aria-label');
    num.classList.toggle('is-now', now);
    el.classList.toggle('is-idle', st.open && !!main && main.stage === st.key && !now);
  });
  document.getElementById('jcs-courses').classList.toggle('is-soon', !st.open);
  // 막힌 단계 안내: 여정이 아직 없음 / 여정은 있지만 승급 전
  const soonText = document.getElementById('jcs-soon-text');
  if (soonText) soonText.textContent = st.content ? '승급시험에 합격하면 열려요' : '아직 준비중이에요';
  document.getElementById('jcs-prev').disabled = _jcsIdx === 0;
  document.getElementById('jcs-next').disabled = _jcsIdx === JCS_STAGES.length - 1;
}

// 단계 이동: 아래 두 코스를 옆으로 살짝 밀며 바꾼다(바깥으로 → 내용 교체 → 반대편에서 들어옴)
function jcsMove(dir) {
  const next = _jcsIdx + dir;
  if (_jcsBusy || next < 0 || next >= JCS_STAGES.length) return;
  _jcsBusy = true;
  const wrap = document.getElementById('jcs-courses');
  wrap.style.setProperty('--jcs-shift', (-dir * 24) + 'px');
  wrap.classList.add('jcs-swap-out');
  _jcsLater(() => {
    _jcsIdx = next;
    _jcsRender();
    wrap.style.setProperty('--jcs-shift', (dir * 24) + 'px');
    wrap.classList.remove('jcs-swap-out');
    wrap.classList.add('jcs-swap-pre');
    void wrap.offsetWidth;
    wrap.classList.remove('jcs-swap-pre');
    _jcsLater(() => { _jcsBusy = false; }, 180);
  }, 140);
}

// 코스를 눌렀을 때: 지금 걷는 코스로 저장하고 돌아간다. 다른 여정으로 바꾸는 경우엔 먼저 브레이크 모달
function jcsPick(kind) {
  const st = JCS_STAGES[_jcsIdx];
  if (!st.open || _jcsLockedByDone(st.key, kind)) return;   // 준비 중·승급 전 단계, 지금 여정을 끝내 막힌 반대편 여정은 고를 수 없다
  const main = _jcsMain();
  const pick = () => {
    setCurrentCurriculum(st.key, kind);         // 홈 배너의 커리큘럼 이름이 이 값을 따라간다
    if (typeof analytics !== 'undefined') analytics.track('journey_selected', { kind: kind, stage: st.key, entry: 'book', user_persona: getUserPersona() });   // 분석: 책 아이콘으로 과정 전환
    closeCurriculumSelect();                    // 고른 뒤 처음 온 곳(홈/시작 안내)으로 돌아간다
  };
  if (!main || (main.stage === st.key && main.kind === kind)) { pick(); return; }   // 처음 고르기·지금 여정 그대로는 바로
  // 같은 단계의 다른 여정: 관심이 생겨 옮기려는 경우 — 지금 여정을 마치면 다른 여정도 배울 수 있다고 먼저 알림. 다른 단계: 지금 여정 중단 확인
  const same = main.stage === st.key;
  showLeavePracticeModal(pick, {
    title: '여정을 바꿀까요?',
    desc: same ? '지금 여정의 진행도가 100%가 되면<br>다른 여정의 콘텐츠도 학습할 수 있어요' : '지금 진행 중인 여정을 중단하고<br>새로운 여정을 진행할까요?',
    stopText: '여정 바꾸기',            // 보조 버튼 = 바꾸기(공용 모달 기본: 보조 버튼이 확인 동작)
    continueText: '지금 여정 계속하기', // 주 버튼 = 그대로(브레이크)
    sfx: null,                         // 코스 탭 소리가 이미 났음
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-enter');
  lucide.createIcons();

  const cover = document.getElementById('page-cover');
  if (cover) {
    requestAnimationFrame(() => {
      cover.classList.add('cover-out');
      setTimeout(() => { cover.style.display = 'none'; }, 200);
    });
  }

  // 이탈: 어느 경로로 나가든 로티·타이머를 멈춘다
  window.addEventListener('pagehide', _jcsCleanup);

  _jcsIdx = Math.max(0, PERSONA_STAGES.indexOf(getUserPersona())); // 내 단계에서 시작
  _jcsRender();
  _jcsMountArt('comping');
  _jcsMountArt('soloing');
});
