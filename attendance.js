// ═══════════════════════════════════════════════════════════════
// attendance.js — 출석 페이지 (1.5.3, 2026-12-23)
//   출석 기록·전송·출석 화면은 shared.js 출석 블록(attendReport / attendSend / attendGate). 이 페이지는 연속 기록·달력·보충출석·내 기록을 보여 준다.
// ═══════════════════════════════════════════════════════════════

// 닫기 복귀지점: 홈 탭 우상단 버튼(?from=home)에서 온 경우는 홈 탭, 그 외(도구 탭 카드)는 도구 탭
const _attHomeUrl = new URLSearchParams(location.search).get('from') === 'home' ? 'home.html' : 'home.html?tab=tools';

// ── 닫기 (홈으로 복귀) ────────────────────────────────────────
function closeAttendancePage() {
  if (_attPick) { attCloseMakeup(); return; }   // Android 뒤로가기 = 확인 창부터 닫기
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
let _attViewMonth = null;     // 보고 있는 달('YYYY-MM'). null = 이번 달
let _attPick = null;          // 보충출석 확인 창에 올린 날짜
let _attPop = null;           // 다음 그리기에서 도장 연출을 할 날짜

const _attSet = (id, text) => { const el = document.getElementById(id); if (el && el.textContent !== text) el.textContent = text; };   // 같으면 안 건드림
function _attDates() { return ((_attInfo && _attInfo.days) || []).map(x => x.day); }

// 불꽃·연속 일·연속 주·오늘 상태
function renderAttendanceHero() {
  const today = _kstToday();
  const s = _attInfo ? attStreak(_attDates(), today) : null;
  document.getElementById('att-fire')?.classList.toggle('att-fire--off', !_attDoneToday);
  _attSet('att-streak', s ? s.day + '일 연속' : '–');
  _attSet('att-weeks', !s ? '' : s.week > 0 ? s.week + '주째 이어서 하고 있어요' : '이번 주부터 시작해 볼까요?');
  const pend = !_attDoneToday && attendLoad().pend.length;
  const failed = !_attInfo && _attLoadFailed;
  _attSet('attendance-status', (pend || failed) ? '연결을 확인한 뒤 다시 시도해 주세요'   // 콘텐츠는 끝냈는데 서버에 못 찍음
    : _attDoneToday ? '오늘 출석 완료!' : _attInfo ? '오늘 하나만 끝내면 돼요' : '');
  const howto = document.getElementById('att-howto');
  if (howto) howto.hidden = _attDoneToday || !_attInfo;
}

function _attMonthShift(month, n) {
  const k = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return Math.floor(k / 12) + '-' + String(k % 12 + 1).padStart(2, '0');
}

function attMoveMonth(n) {
  _playTap();
  const now = _kstToday().slice(0, 7);
  const next = _attMonthShift(_attViewMonth || now, n);
  _attViewMonth = next >= now ? null : next;
  renderAttendanceCalendar();
}

function renderAttendanceCalendar() {
  const grid = document.getElementById('attendance-cal-grid');
  if (!grid) return;
  const today = _kstToday(), now = today.slice(0, 7), month = _attViewMonth || now;
  const recs = {};
  ((_attInfo && _attInfo.days) || []).forEach(x => { recs[x.day] = x; });
  const first = month + '-01';
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  let html = ATT_WEEKDAYS.map(w => '<span class="acal-w">' + w + '</span>').join('') + '<span></span>'.repeat(attWeekdayOf(first));
  for (let k = 0; k < count; k++) { const date = attDateAdd(first, k); html += attCalCell(date, recs[date], today); }
  if (grid._html !== html) { grid._html = html; grid.innerHTML = html; }
  if (_attPop) { grid.querySelector('[data-date="' + _attPop + '"]')?.classList.add('pop'); _attPop = null; grid._html = null; }
  _attSet('attendance-month', Number(month.slice(5, 7)) + '월');
  const oldest = _attDates().reduce((m, d) => (d < m ? d : m), today).slice(0, 7);
  const prev = document.getElementById('att-prev'), nextBtn = document.getElementById('att-next');
  if (prev) prev.disabled = month <= oldest;
  if (nextBtn) nextBtn.disabled = month >= now;
}

// 달력 아래 두 줄: 이번 달 출석·다음 상자 / 보충출석
function renderAttendanceLines() {
  const month = _kstToday().slice(0, 7);
  if (!_attInfo) { ['att-count', 'att-next-box', 'att-makeup', 'att-makeup-hint'].forEach(id => _attSet(id, '')); return; }
  const n = _attDates().filter(d => d.slice(0, 7) === month).length;
  _attSet('att-count', '이번 달 ' + n + '번 출석');
  const next = Object.keys(ATTENDANCE_MILESTONES).map(Number).find(d => d > _attInfo.day);
  _attSet('att-next-box', next ? '다음 상자까지 ' + (next - _attInfo.day) + '번' : '이번 달 상자를 모두 받았어요');
  _attSet('att-makeup', _attInfo.makeup_left > 0 ? '보충출석 ' + _attInfo.makeup_left + '번 남음' : '이번 달 보충출석을 모두 썼어요');
  _attSet('att-makeup-hint', _attInfo.makeup_left > 0 ? '빠진 날을 눌러 채워요' : '');
}

function _attFmtTime(min) {
  const m = Math.floor(min || 0);
  return m < 60 ? m + '분' : Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + (m % 60) + '분' : '');
}
function renderAttendanceRecords() {
  _attSet('att-rec-best', _attInfo ? attStreak(_attDates(), _kstToday()).best + '일' : '–');
  let stats = {};
  try { stats = JSON.parse(localStorage.getItem('training_stats') || '{}'); } catch (_) {}
  _attSet('att-rec-time', _attFmtTime(stats.training_time_min));
  _attSet('att-rec-nodes', (jnyCourseView('comping').progressCount().done + jnyCourseView('soloing').progressCount().done) + '개');
}

// ── 보충출석: 이번 달의 빠진 지난 날을 눌러 확인 창 → 채우기 (월 3회, 무료·Pro 같음) ──
function _attCanPick(date) {
  const today = _kstToday();
  return !!_attInfo && _attInfo.canMakeup && date < today && date.slice(0, 7) === today.slice(0, 7) && !_attDates().includes(date);
}

function attOpenMakeup(date) {
  if (_attBusy) return;
  attNewDay();   // 켜 둔 채 날짜·달이 바뀐 화면에서 누른 경우 — 새 날 상태로 판단
  if (!_attCanPick(date)) return;
  _playTap();
  _attPick = date;
  const today = _kstToday(), before = attStreak(_attDates(), today), after = attStreak(_attDates().concat(date), today);
  const gain = after.day > before.day ? before.day + '일 연속이 ' + after.day + '일 연속으로 늘어나요.'
    : after.week > before.week ? before.week + '주 연속이 ' + after.week + '주 연속으로 늘어나요.'
    : '이날 출석이 달력에 채워져요.';
  document.getElementById('att-makeup-title').textContent = Number(date.slice(5, 7)) + '월 ' + Number(date.slice(8)) + '일을 채울까요?';
  document.getElementById('att-makeup-desc').innerHTML = '<span>보충출석 1번을 써요.</span><br><span></span>';
  document.querySelector('#att-makeup-desc span:last-child').textContent = gain;
  document.querySelector('#attendance-cal-grid [data-date="' + date + '"]')?.classList.add('pick');
  document.getElementById('att-makeup-overlay').classList.remove('hidden');
  requestAnimationFrame(() => requestAnimationFrame(() => { if (_attPick) document.getElementById('att-makeup-modal').classList.add('cd-modal--in'); }));
}

function attCloseMakeup() {
  _attPick = null;
  document.getElementById('att-makeup-overlay')?.classList.add('hidden');
  document.getElementById('att-makeup-modal')?.classList.remove('cd-modal--in');
  document.querySelector('#attendance-cal-grid .pick')?.classList.remove('pick');
}

// 성공하면 그 날짜에 원이 채워지며 도장 소리. 상자 획득 팝업은 shared.js makeupAttendance()가 자체 딜레이로 띄운다.
// 정규출석과 별개라 성공해도 _attDoneToday는 안 바꾼다.
async function attConfirmMakeup() {
  const date = _attPick;
  attCloseMakeup();
  if (!date || _attBusy) return;
  _attBusy = true;
  _attDeferred = true;   // 보충이 끝나면 서버와 다시 맞춤(실패처럼 보였지만 반영된 보충 포함)
  _attSeq++;   // 보내 둔 조회는 보충 전 값이라 버림
  try {
    const res = await makeupAttendance(date);
    attNewDay();
    if (!res || !res.ok) {
      if (res && res.reason === 'network') dmToast('보충출석에 실패했어요. 다시 시도해주세요.');
      return;
    }
    if (_attInfo) {
      const days = _attInfo.days.filter(x => x.day !== date).concat({ day: date, kind: 'makeup', reward: res.reward || 0 });
      _attInfo = _attInfoOf(res.day, res.makeup_left, days);
    }
    _attPop = date;
    _attRenderAll();
    if (typeof _playSfx === 'function') setTimeout(() => _playSfx('stamp.mp3'), 200);
  } finally {
    _attBusyEnd();
  }
}

// 다른 화면(훈련 등)에 갔다가 뒤로가기로 돌아오면 iOS는 페이지를 캐시(bfcache)에서 그대로 되살려서 DOMContentLoaded가 다시 안 돈다 —
// 그러면 미션 목록이 갔다 오기 전 상태 그대로라 방금 깬 미션이 "완료" 아닌 채로 보였다. 되살려진 경우엔 처음부터 다시 그린다.
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
// ── 갱신: 처음 열 때와 앱에 돌아왔을 때 같은 순서 ────────────
function _attInfoOf(day, left, days) {
  return { day, makeup_left: left, full: day >= ATTENDANCE_TOTAL_DAYS, doneToday: _attDoneToday, canMakeup: left > 0, days };
}

function _attRenderAll() {
  renderPlayProgress();
  renderAttendanceHero();
  renderAttendanceCalendar();
  renderAttendanceLines();
  renderAttendanceRecords();
}

// 화면이 지난 날 것이면 인터넷을 기다리지 않고 새 날로 그림(달이 바뀌었으면 0칸·보충 3회)
function attNewDay() {
  const today = _kstToday();
  if (!_attDrawnDay || _attDrawnDay === today) return;
  const monthChanged = _attDrawnDay.slice(0, 7) !== today.slice(0, 7);
  _attDrawnDay = today;
  _attSeq++;   // 어제 보낸 조회는 버림
  _attDoneToday = false;
  attCloseMakeup();
  if (monthChanged) _attViewMonth = null;
  if (_attInfo) _attInfo = _attInfoOf(monthChanged ? 0 : _attInfo.day, monthChanged ? ATTENDANCE_MAKEUP_MAX : _attInfo.makeup_left, _attInfo.days);
  _attRenderAll();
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
    renderAttendanceHero();
    return;
  }

  _attDrawnDay = _kstToday();
  _attDoneToday = state.failed ? false : state.doneToday;
  _attRenderAll();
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
  document.getElementById('attendance-cal-grid').addEventListener('click', e => {
    const cell = e.target.closest('.acal-day');
    if (cell) attOpenMakeup(cell.dataset.date);
  });

  await attSync();
  attendGate();   // 아직 못 본 출석이 있으면(연주 중 앱 종료 등) 여기서 보여줌
});
