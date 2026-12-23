// ═══════════════════════════════════════════════════════════════
// attendance.js — 출석 페이지 (1.5.3, 2026-12-23)
//   출석 기록·전송·출석 화면은 shared.js 출석 블록(attendReport / attendSend / attendGate). 이 페이지는 달력·보충출석·출석 방법을 보여 주기만 한다.
// ═══════════════════════════════════════════════════════════════

// 닫기 복귀지점: 홈 탭 우상단 버튼(?from=home)에서 온 경우는 홈 탭, 그 외(도구 탭 카드)는 도구 탭
const _attHomeUrl = new URLSearchParams(location.search).get('from') === 'home' ? 'home.html' : 'home.html?tab=tools';

// ── 닫기 (홈으로 복귀) ────────────────────────────────────────
function closeAttendancePage() {
  _playTap();
  const shell = document.querySelector('.app-shell');
  if (shell) {
    shell.classList.add('project-exit');
    setTimeout(() => { location.href = _attHomeUrl; }, 260);
  } else {
    location.href = _attHomeUrl;
  }
}

// ── 출석 방법 아래 코드반주 진행 시간 ────────────────────────
function _attFmtSec(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}
function renderPlayProgress() {
  const el = document.getElementById('att-play-time');
  if (el) el.textContent = _attFmtSec(Math.min(attendPlaySec(), ATT_PLAY_GOAL_SEC)) + ' / ' + _attFmtSec(ATT_PLAY_GOAL_SEC);
}

// ── 출석 달력 (실제 DB값 — shared.js loadAttendanceState()/_attState 기준) ──
// 도장은 콘텐츠를 끝낸 시점에 shared.js attendReport()가 이미 찍었다. 여기는 조회 전용(보충출석만 여기서 찍음).
let _attDoneToday = false;
let _attInfo = null;   // 마지막으로 받은 출석 상태(loadAttendanceState() 결과). 받은 적 없으면 null
let _attLoadFailed = false;   // 마지막 조회가 실패함 — 다음 복귀 때 나가 있던 시간과 상관없이 다시 시도
let _attDrawnDay = null;      // 화면을 그린 KST 날짜('YYYY-MM-DD') — 오늘과 다르면 화면이 지난 날 것
let _attSeq = 0;              // 조회 번호 — 늦게 온 옛 조회 결과를 버림
let _attBusy = false;         // 보충출석 중 — 그사이 온 갱신은 끝난 뒤로 미룸
let _attDeferred = false;
let _statusKey = '', _monthText = '', _makeupKey = '';
let _calStamped = null, _calToday = null;

function renderAttendanceStatus() {
  const el = document.getElementById('attendance-status');
  if (!el) return;
  const text = _attDoneToday ? '오늘은 출석을 완료했어요'
    : attendLoad().pend.length ? '연결을 확인한 뒤 다시 시도해 주세요'   // 콘텐츠는 끝냈는데 서버에 못 찍음
    : '아직 오늘 출석을 못했어요';
  let hintText = '';
  if (_attInfo && !_attInfo.full) {
    if (_attInfo.makeup_left > 0) hintText = '이번 달 아무 때나 ' + _attInfo.makeup_left + '회 더 보충출석할 수 있어요';
    else if (_attInfo.canMakeupAd) hintText = '보충출석 3회를 다 썼어요. 광고를 보면 1칸씩 더 채울 수 있어요';
    else hintText = '이번 달 보충출석을 모두 썼어요';
  } else if (!_attInfo && _attLoadFailed) {
    hintText = '연결을 확인한 뒤 다시 시도해 주세요';
  }
  if (hintText === text) hintText = '';   // 연결 안내를 두 줄로 보이지 않게
  const key = text + '|' + hintText + '|' + _attDoneToday;
  if (key === _statusKey) return;
  _statusKey = key;
  el.textContent = text;
  el.classList.toggle('dm-att-status--done', _attDoneToday);
  const hint = document.getElementById('dm-att-hint');
  if (hint) hint.textContent = hintText;
}

function renderAttendanceMonth() {
  const el = document.getElementById('attendance-month');
  if (!el) return;
  const text = Number(_kstToday().slice(5, 7)) + '월 출석';
  if (text === _monthText) return;
  _monthText = text;
  el.textContent = text;
}

// 보충출석(2026-10-31 개편): 항상 보이는 버튼. 일일 제한 없이 그 달 아무 때나 3회(정규출석을 한 날도 가능).
// 3회를 다 쓰면 버튼이 "광고 보고 보충출석"으로 바뀌어 광고를 끝까지 보면 1칸씩 채움. Pro는 광고가 없어 3회까지만.
// 상태는 loadAttendanceState()의 canMakeup / canMakeupAd — _attInfo에 담김.
function renderAttendanceMakeup() {
  const btn = document.getElementById('attendance-makeup-btn');
  const labelEl = document.getElementById('attendance-makeup-label');
  const countEl = document.getElementById('attendance-makeup-count');
  if (!btn) return;
  const byAd = !!_attInfo && _attInfo.makeup_left <= 0 && _attInfo.canMakeupAd;
  const disabled = !_attInfo || !(_attInfo.canMakeup || byAd);   // 상태를 모르면 누를 수 없음
  const left = _attInfo ? _attInfo.makeup_left : '';
  const key = disabled + '|' + byAd + '|' + left;
  if (key === _makeupKey) return;
  _makeupKey = key;
  btn.disabled = disabled;
  if (labelEl) labelEl.textContent = byAd ? '광고 보고 보충출석' : '보충출석';
  if (countEl) { countEl.hidden = byAd || !_attInfo; countEl.textContent = left; }
}

function showAttendanceFullModal() {
  document.getElementById('attendance-full-modal-overlay')?.classList.remove('hidden');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}
function closeAttendanceFullModal() {
  _playConfirmSfx();
  document.getElementById('attendance-full-modal-overlay')?.classList.add('hidden');
}

// 이미 떠있는 달력의 해당 칸에 직접 도장을 찍는다 — mission-session.js _msRunStampFlow()와
// 동일 CSS(.acc-cell--done/.acc-stamp/.acc-cell--animate, stamp-press 키프레임)·타이밍
// (STAMP_ANIM_MS=1100ms, STAMP_IMPACT_OFFSET_MS=700ms) 재사용. 모달 없이 그 자리에서 연출.
function _attAnimateStamp(day) {
  return new Promise(resolve => {
    const grid = document.getElementById('attendance-cal-grid');
    const cell = grid?.querySelector(`.acc-cell[data-day="${day}"]`);
    if (!cell || cell.classList.contains('acc-cell--done')) { resolve(); return; }
    cell.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    cell.classList.add('acc-cell--done');
    _calStamped = (_calStamped === day - 1) ? day : null;   // 화면이 두 칸 이상 뒤처졌으면 비워 둬서 뒤이어 전체를 다시 그림
    const stamp = document.createElement('span');
    stamp.className = 'acc-stamp';
    stamp.innerHTML = '<i data-lucide="guitar"></i>';
    cell.appendChild(stamp);
    if (typeof lucide !== 'undefined') lucide.createIcons();
    cell.classList.add('acc-cell--animate');
    if (typeof _playSfx === 'function') setTimeout(() => _playSfx('stamp.mp3'), STAMP_IMPACT_OFFSET_MS);
    setTimeout(resolve, STAMP_ANIM_MS);
  });
}

// 보충출석 클릭 → 남은 횟수가 있으면 shared.js makeupAttendance(), 3회를 다 썼으면 광고 시청 후 makeupAttendanceByAd().
// 성공하면 그 자리에서 도장 연출 → 재렌더. 마일스톤(피크상자) 획득 팝업은 shared.js makeupAttendance()가 자체 딜레이로 이미 띄워준다.
// 정규출석과 별개 트랙이라(같은 날 정규출석 여부는 안 건드림) 성공해도 _attDoneToday는 안 바꾼다.
async function attendanceMakeupClick() {
  if (_attBusy) return;
  attNewDay();   // 켜 둔 채 날짜·달이 바뀐 화면에서 누른 경우 — 새 날 상태로 판단(새 달이면 광고가 아니라 무료 횟수)
  _attBusy = true;
  _attDeferred = true;   // 보충이 끝나면 서버와 다시 맞춤(아래에서 버리는 조회, 실패처럼 보였지만 반영된 보충)
  _attSeq++;   // 보내 둔 조회는 보충 전 값이라 버림
  const btn = document.getElementById('attendance-makeup-btn');
  if (btn) btn.disabled = true;
  _makeupKey = '';
  try {
    const res = (_attInfo && _attInfo.makeup_left > 0) ? await makeupAttendance(false) : await makeupAttendanceByAd();
    attNewDay();
    if (!res || !res.ok) {
      if (res && res.reason === 'full') showAttendanceFullModal();
      else if (res && res.reason === 'ad_not_rewarded') dmToast('광고를 끝까지 봐야 채워져요');
      else if (res && res.reason === 'network') dmToast('보충출석에 실패했어요. 다시 시도해주세요.');
      renderAttendanceMakeup(); // 실패해도 버튼 상태는 _attInfo 기준으로 다시 계산
      return;
    }

    _playConfirmSfx();
    await _attAnimateStamp(res.day);
    const state = await _attRead(); // canMakeup 등 최신 상태 재조회
    _attLoadFailed = !!state.failed;
    if (!state.failed) { _attInfo = state; _attDoneToday = state.doneToday; }
    else _attInfo = _attInfoOf(res.day, res.makeup_left);
    renderAttendanceCalendar(_attInfo.day);
    renderAttendanceStatus();
    renderAttendanceMakeup();
  } finally {
    _attBusyEnd();
  }
}

// stamped = 화면에 도장이 찍힌 상태로 보일 칸 수(연출 전이면 오늘 도장 직전까지)
function renderAttendanceCalendar(stamped) {
  const grid = document.getElementById('attendance-cal-grid');
  if (!grid) return;

  const today = _attDoneToday ? stamped : Math.min(stamped + 1, ATTENDANCE_TOTAL_DAYS); // 오늘 칸
  const boxSvg = '<img src="image/gift.png" class="acc-box-icon" alt="">';

  if (stamped === _calStamped) {
    if (today !== _calToday) {
      grid.querySelectorAll('.acc-cell--today').forEach(c => c.classList.remove('acc-cell--today'));
      grid.querySelector(`.acc-cell[data-day="${today}"]`)?.classList.add('acc-cell--today');
      _calToday = today;
    }
    return;
  }
  _calStamped = stamped;
  _calToday = today;

  let html = '';
  for (let d = 1; d <= ATTENDANCE_TOTAL_DAYS; d++) {
    const done      = d <= stamped;
    const milestone = ATTENDANCE_MILESTONES[d];
    const cls = ['acc-cell'];
    if (done) cls.push('acc-cell--done');
    if (milestone) cls.push('acc-cell--milestone');
    if (d === today) cls.push('acc-cell--today');
    const base = milestone
      ? boxSvg + '<span class="acc-box-count">' + milestone + '</span>'
      : '<span class="acc-day-num">' + d + '</span>';
    const inner = base + (done ? '<span class="acc-stamp"><i data-lucide="guitar"></i></span>' : '');
    html += '<div class="' + cls.join(' ') + '" data-day="' + d + '">' + inner + '</div>';
  }
  grid.innerHTML = html;
  if (typeof lucide !== 'undefined') lucide.createIcons();

  const todayEl = grid.querySelector('.acc-cell--today');
  if (todayEl) {
    requestAnimationFrame(() => {
      const target = todayEl.offsetLeft - (grid.clientWidth / 2) + (todayEl.offsetWidth / 2);
      grid.scrollTo({ left: Math.max(0, target), behavior: 'auto' });
    });
  }

  initGridMouseDrag(grid);
}

// 데스크탑 마우스 드래그로도 가로스크롤 가능하게 (터치는 overflow-x:auto가 기본 처리)
function initGridMouseDrag(grid) {
  if (grid._dragInit) return;
  grid._dragInit = true;
  let dragging = false, startX = 0, startScroll = 0;

  grid.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    dragging = true;
    startX = e.clientX;
    startScroll = grid.scrollLeft;
    grid.classList.add('attend-cal-grid--dragging');
  });
  grid.addEventListener('pointermove', e => {
    if (!dragging) return;
    grid.scrollLeft = startScroll - (e.clientX - startX);
  });
  const endDrag = () => { dragging = false; grid.classList.remove('attend-cal-grid--dragging'); };
  grid.addEventListener('pointerup', endDrag);
  grid.addEventListener('pointerleave', endDrag);
}

// 다른 화면(훈련 등)에 갔다가 뒤로가기로 돌아오면 iOS는 페이지를 캐시(bfcache)에서 그대로 되살려서 DOMContentLoaded가 다시 안 돈다 —
// 그러면 미션 목록이 갔다 오기 전 상태 그대로라 방금 깬 미션이 "완료" 아닌 채로 보였다. 되살려진 경우엔 처음부터 다시 그린다.
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
// ── 갱신: 처음 열 때와 앱에 돌아왔을 때 같은 순서 ────────────
function _attInfoOf(day, left) {
  const full = day >= ATTENDANCE_TOTAL_DAYS;
  return { day, makeup_left: left, full, doneToday: _attDoneToday, canMakeup: !full && left > 0, canMakeupAd: !full && left <= 0 && !isAdFreeUser() };
}

// 연출 중 재조회는 5초까지만 — 답이 없으면 실패로 보고 연출을 끝냄(계속 기다리면 이후 갱신이 전부 막힘)
function _attRead() {
  return Promise.race([loadAttendanceState(), new Promise(res => setTimeout(() => res({ failed: true }), 5000))]);
}

function _attRenderAll(stamped) {
  renderPlayProgress();
  renderAttendanceMonth();
  if (stamped != null) renderAttendanceCalendar(stamped);
  renderAttendanceStatus();
  renderAttendanceMakeup();
}

// 화면이 지난 날 것이면 인터넷을 기다리지 않고 새 날로 그림(달이 바뀌었으면 0칸·보충 3회)
function attNewDay() {
  const today = _kstToday();
  if (!_attDrawnDay || _attDrawnDay === today) return;
  const monthChanged = _attDrawnDay.slice(0, 7) !== today.slice(0, 7);
  _attDrawnDay = today;
  _attSeq++;   // 어제 보낸 조회는 버림
  _attDoneToday = false;
  if (_attInfo) _attInfo = _attInfoOf(monthChanged ? 0 : _attInfo.day, monthChanged ? ATTENDANCE_MAKEUP_MAX : _attInfo.makeup_left);
  _attRenderAll(_attInfo ? _attInfo.day : null);
}

// 못 보낸 출석을 보내고 서버 상태를 그림
async function attSync() {
  const seq = ++_attSeq;
  await attendSend();
  const state = await loadAttendanceState();
  if (seq !== _attSeq) return;   // 더 새 조회가 있거나 보충출석이 시작됨

  _attLoadFailed = !!state.failed;
  if (!state.failed) _attInfo = state;
  if (state.failed && _attDrawnDay) {   // 보던 화면 유지
    renderPlayProgress();
    renderAttendanceStatus();
    return;
  }

  _attDrawnDay = _kstToday();
  _attDoneToday = state.failed ? false : state.doneToday;
  _attRenderAll(_attInfo ? _attInfo.day : null);
  _attUncover();
}

let _attUncovered = false;
function _attUncover() {
  const cover = document.getElementById('page-cover');
  if (!cover || _attUncovered) return;
  _attUncovered = true;
  requestAnimationFrame(() => {
    cover.classList.add('cover-out');
    setTimeout(() => { cover.style.display = 'none'; }, 200);
  });
}

function _attRefresh() {
  if (_attBusy) { _attDeferred = true; return; }
  attNewDay();
  if (_attDrawnDay) renderPlayProgress();
  attSync();
}

function _attBusyEnd() {
  _attBusy = false;
  attNewDay();
  if (_attDeferred) { _attDeferred = false; _attRefresh(); }
}

// 앱 복귀(shared.js onAppReturn): 날짜가 바뀌었거나 지난 조회가 실패했으면 바로, 아니면 60초 넘게 나갔을 때 갱신
onAppReturn(({ awayMs }) => {
  const stale = _attDrawnDay && _attDrawnDay !== _kstToday();
  if (stale || _attLoadFailed || attendLoad().pend.length || awayMs > 60000) _attRefresh();
});

// ── DOMContentLoaded ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {

  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-enter');

  lucide.createIcons();

  await attSync();
  attendGate();   // 아직 못 본 출석이 있으면(연주 중 앱 종료 등) 여기서 보여줌
});
