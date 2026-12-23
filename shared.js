// ═══════════════════════════════════════════════════════════════
// shared.js — onboarding.html / home.html 공통 코드
// DOM 조작 없음. 페이지별 함수는 typeof 가드로 호출.
// ═══════════════════════════════════════════════════════════════

// ── 노트 스플릿 뷰 iframe(?embed=1)용 Capacitor 대리 객체 ──────────
// iOS WKWebView는 window.Capacitor를 최상위 프레임에만 주입한다 → iframe 안에서는 isNativePlatform()이 거짓이 돼
// 이미지 저장(공유 시트) 등이 웹 분기로 떨어지고 analytics platform이 'web'으로 찍혔다.
// 부모 객체를 통째로 쓰면 AdMob·appUrlOpen·푸시 리스너가 iframe에서 한 번 더 등록돼 중복 처리되므로,
// 플랫폼 판별과 리스너 없는 플러그인(SaveImage·Share·Browser)만 노출한다.
// Android는 반대로 iframe에도 window.Capacitor가 주입되지만, 네이티브 브리지(@capacitor/android MessageHandler)가
// 최상위 프레임이 아닌 곳의 플러그인 호출을 "Plugin execution is allowed in Main Frame only" 경고만 남기고 버린다 —
// 호출한 쪽 약속은 끝나지도 실패하지도 않아서 노트의 공유 버튼이 눌러도 아무 반응이 없었다(복사는 웹 기능이라 됨).
// 그래서 Android iframe에서도 같은 플러그인(SaveImage·Share·Browser)은 부모 프레임의 객체로 호출을 넘긴다.
(function _embedCapacitorFacade() {
  if (window.parent === window) return;
  if (new URLSearchParams(location.search).get('embed') !== '1') return;
  let pc = null;
  try { pc = window.parent.Capacitor; } catch (_) { return; }
  if (!pc) return;
  const PASS = ['SaveImage', 'Share', 'Browser', 'Media']; // Media = iOS 악보 저장하기(사진 앱 저장, user_project.js _scrapSaveToDevice)
  if (window.Capacitor) {   // Android: 자기 Capacitor는 그대로 두고 위 플러그인만 부모 것으로 바꿔 끼움
    const own = window.Capacitor.Plugins || {};
    try {
      window.Capacitor.Plugins = new Proxy(own, {
        get: (t, name) => (PASS.includes(name) && pc.Plugins?.[name]) ? pc.Plugins[name] : t[name],
      });
    } catch (_) {}
    return;
  }
  window.Capacitor = {
    getPlatform: () => pc.getPlatform(),
    isNativePlatform: () => pc.isNativePlatform(),
    Plugins: new Proxy({}, { get: (_, name) => (PASS.includes(name) ? pc.Plugins?.[name] : undefined) }),
  };
})();

// ── iOS 네이티브 공통 초기화 (docs/ios-build.md §11 #1, #12) ───────
// 안드로이드는 MainActivity에서 setTextZoom(90)을 주는데 iOS엔 없으므로 CSS(.ios-native)로 맞춤.
// 확대 금지는 메타를 iOS 앱에서만 덧붙여 웹·안드로이드는 그대로 둠.
(function _iosNativeInit() {
  if (window.Capacitor?.getPlatform?.() !== 'ios') return;
  document.documentElement.classList.add('ios-native');
  const vp = document.querySelector('meta[name="viewport"]');
  if (vp && !/user-scalable/.test(vp.content)) vp.content += ', maximum-scale=1.0, user-scalable=no';
})();

// ── 복귀 시 화면 배치 재동기화 (docs/ios-build.md §11 #16) ──────────
// iPad는 백그라운드로 갈 때 스냅샷용으로 앱 크기를 세로·가로로 바꾼다. 그 사이 matchMedia 'change'로
// DOM을 옮기는 코드가 한쪽만 실행되고 되돌리는 신호를 놓쳐, 복귀 후 CSS와 DOM 배치가 어긋난다(회전하면 복구).
// 화면 조건에 따라 DOM을 옮기거나 다시 그리는 코드는 onViewportResync(fn)으로 등록 — fn은 여러 번 불려도 안전해야 함.
const _viewportResyncFns = [];
function onViewportResync(fn) { _viewportResyncFns.push(fn); }
if (window.Capacitor?.getPlatform?.() === 'ios') {
  const _run = () => {
    _viewportResyncFns.forEach(fn => { try { fn(); } catch (e) { console.error('resync 실패:', e); } });
    window.dispatchEvent(new Event('resize'));
  };
  // 복귀 직후엔 크기가 아직 확정 전일 수 있어 한 번 더 실행
  const _resync = () => { requestAnimationFrame(_run); setTimeout(_run, 350); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) _resync(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) _resync(); });
}

// ── 상수 ─────────────────────────────────────────────────────
const SUPABASE_URL  ='https://jbvkygeksohlysyvaoab.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impidmt5Z2Vrc29obHlzeXZhb2FiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzOTk5NjgsImV4cCI6MjA5MTk3NTk2OH0.6RSgChy0Yq0H2TJpZPSoMKQ2V-OYfR0XzE1aJBBZkXI';
const APP_VERSION   = '1.5.2';
const SUPABASE_STORAGE_KEY = 'sb-jbvkygeksohlysyvaoab-auth-token';

// 이용약관/개인정보처리방침 버전 — 광고식별자 수집 항목 추가(2026-09) 시 1로 올림.
// subscriptions.terms_version이 이 값보다 낮으면 재동의 관문에서 막는다.
const CURRENT_TERMS_VERSION = 1;

// 개발자 어드민 계정 — 디버그 초기화 버튼 안전잠금 + 광고 강제테스트모드 판정용.
// 실서비스에서 진짜 광고(isTesting:false)로 전환된 뒤에도 이 계정만은 항상 테스트광고를 받아서
// 스스로 실광고를 클릭해 발생하는 "잘못된 트래픽" 정책위반 경고를 피한다.
const ADMIN_USER_ID = '670dccca-b0bc-4ffa-9eb2-07380dcea27e';
function _isAdminUser() { return getStoredAuth().userId === ADMIN_USER_ID; }

// ── 온보딩 관문 판정 ──────────────────────────────────────────
// persona 유무가 완료 여부의 유일한 기준. onboarding.html / home.html 양쪽이
// 같은 판정을 쓰도록 여기 한 곳에만 둔다.
// 2026-08-31: subscriptions.persona 컬럼 삭제(중복값이었음) → user_persona_profile이
// persona의 유일한 소스. 온보딩 완료 시점부터 승급/강등까지 전부 이 테이블 하나만 본다.
//
// ⚠️ fail-closed: 조회가 끝내 실패하면 "온보딩 필요"로 본다. 예전 구현은
// 실패 시 통과시켜서(fail-open) 네트워크 순단만으로 온보딩을 건너뛴 채
// 홈에 진입할 수 있었다(프로필 없는 유저 발생 원인).
// 비로그인은 여기서 판단하지 않는다(호출부가 각자 처리).
async function checkNeedsOnboarding(token, userId, retries = 2) {
  if (!token || !userId) return false;
  return (await checkOnboardingState(token, userId, retries)) !== 'done';
}

// 판정 결과를 3가지로 구분: 'done'(persona 있음) / 'needed'(조회 성공, persona 없음) / 'unknown'(조회 실패).
// 관문(홈·훈련 페이지)은 'unknown'도 막아서 온보딩으로 보내고(fail-closed), 온보딩 페이지는 'unknown'이면
// 설문 대신 다시 시도 화면을 띄운다 — 네트워크가 잠깐 끊긴 것만으로 기존 유저가 설문을 다시 하고
// 페르소나(승급 단계)·닉네임 등이 덮어써지던 문제(2026-11-08) 방지.
async function checkOnboardingState(token, userId, retries = 2) {
  // 토큰이 만료된 채로 조회하면 서버가 401만 반복하고, 그걸 "온보딩을 실제로 안 한 유저"랑
  // 구분을 못 해서 이미 온보딩 끝낸 유저가 온보딩 화면으로 튕기는 버그가 있었음(2026-08-31,
  // 앱을 오래 켜두거나 오랜만에 재개했을 때 토큰 만료로 재현). 조회 전에 만료 여부만 먼저
  // 확인해서 만료면 새 토큰으로 갈아끼운다 — _peakRefreshToken은 이름과 달리 피크 전용이
  // 아니라 그냥 Supabase 세션 리프레시라 여기서도 그대로 재사용 가능.
  try {
    const session = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY) || 'null');
    const now = Math.floor(Date.now() / 1000);
    if (session?.expires_at && session.expires_at <= now) {
      const fresh = await _peakRefreshToken();
      if (fresh) token = fresh;
    }
  } catch (_) {}
  for (let i = 0; i <= retries; i++) {
    try {
      const resp = await fetch(
        `${SUPABASE_URL}/rest/v1/user_persona_profile?user_id=eq.${userId}&select=persona`,
        { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${token}` } }
      );
      if (resp.ok) {
        const rows = await resp.json();
        return (rows.length > 0 && rows[0].persona) ? 'done' : 'needed';
      }
    } catch (_) {}
    if (i < retries) await new Promise(r => setTimeout(r, 400 * (i + 1)));
  }
  return 'unknown';
}

// ── 재동의 관문 판정 ──────────────────────────────────────────
// persona는 이미 있지만(=온보딩은 끝난 유저) terms_version이 낮아서 신규 약관에 아직
// 동의 안 한 경우를 걸러낸다. 온보딩 관문(checkNeedsOnboarding)과 달리 조회 실패 시
// fail-open(통과)로 둔다 — 신규 프로필 생성이 걸린 하드 게이트가 아니라 소급 재동의라,
// 네트워크 순단만으로 기존 유저 전체가 앱을 못 쓰게 막는 건 과함.
async function checkNeedsReConsent(token, userId) {
  if (!token || !userId) return false;
  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&select=terms_version`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${token}` } }
    );
    if (resp.ok) {
      const rows = await resp.json();
      const version = rows.length > 0 ? (rows[0].terms_version || 0) : 0;
      return version < CURRENT_TERMS_VERSION;
    }
  } catch (_) {}
  return false;
}

// localStorage 세션에서 토큰·유저ID 추출 (Android 네이티브 경로용)
function getStoredAuth() {
  try {
    const session = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY) || '{}');
    return { token: session?.access_token || null, userId: session?.user?.id || null };
  } catch (_) {
    return { token: null, userId: null };
  }
}

// ── Analytics SDK ─────────────────────────────────────────────
const analytics = (typeof AnalyticsSDK !== 'undefined')
  ? new AnalyticsSDK({ supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON, appVersion: APP_VERSION, debug: false })
  : { track: () => {}, setScreen: () => {}, setUserId: () => {}, clearUserId: () => {}, assignABVariant: async () => 'control' };

// ── 전역 스크롤 가드 ──────────────────────────────────────────
// 스크롤 중 버튼 오작동 방지. 모든 터치 인터랙션은 isScrolling() 체크 필수.
// Layer 1: pointermove 거리 기반 감지
// Layer 2: 모멘텀 속도 기반 잠금 (setScrolling으로 외부 제어)
(function() {
  let _startY    = 0;
  let _movelock  = false; // Layer 1: pointermove 기반
  let _velolock  = false; // Layer 2: 모멘텀 속도 기반
  let _veloTimer = null;
  const THRESHOLD = 8;

  document.addEventListener('pointerdown', e => {
    _startY   = e.clientY;
    _movelock = false;
  }, { capture: true, passive: true });

  document.addEventListener('pointermove', e => {
    if (!_movelock && Math.abs(e.clientY - _startY) > THRESHOLD) {
      _movelock = true;
    }
  }, { capture: true, passive: true });

  document.addEventListener('pointerup', () => {
    setTimeout(() => { _movelock = false; }, 100);
  }, { capture: true, passive: true });

  // 모멘텀 애니메이션 중 외부에서 잠금 제어
  window.setScrolling = (val, graceMs = 80) => {
    if (val) {
      _velolock = true;
      if (_veloTimer) clearTimeout(_veloTimer);
    } else {
      if (_veloTimer) clearTimeout(_veloTimer);
      if (graceMs === 0) {
        _velolock = false; // 동기 즉시 해제 (pointerdown보다 먼저 처리)
      } else {
        _veloTimer = setTimeout(() => { _velolock = false; }, graceMs);
      }
    }
  };

  window.isScrolling = () => _movelock || _velolock;
})();

// ── 데스크탑 마우스 드래그 스크롤 ─────────────────────────────
// 웹 브라우저에서는 마우스 드래그로 overflow 스크롤이 안 됨 → 휠피커류에 드래그 지원.
// 터치(모바일)는 네이티브 스크롤 그대로 사용 (pointerType 'mouse'만 처리).
function enableMouseDragScroll(el) {
  if (!el || el._mouseDragScroll) return;
  el._mouseDragScroll = true;
  let dragging = false, moved = false, startY = 0, startTop = 0, savedSnap = '';
  let suppressClickUntil = 0;

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragging = true; moved = false;
    startY = e.clientY; startTop = el.scrollTop;
  });

  el.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerType !== 'mouse') return;
    const dy = e.clientY - startY;
    if (!moved && Math.abs(dy) > 3) {
      moved = true;
      savedSnap = el.style.scrollSnapType;
      el.style.scrollSnapType = 'none'; // 드래그 중 snap 간섭 방지
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    }
    if (moved) { el.scrollTop = startTop - dy; e.preventDefault(); }
  });

  const _endDrag = (e) => {
    if (!dragging || e.pointerType !== 'mouse') return;
    dragging = false;
    if (moved) {
      el.style.scrollSnapType = savedSnap; // snap 복원 → 가까운 항목으로 스냅
      suppressClickUntil = performance.now() + 80; // 드래그 직후 click 오작동 차단
    }
  };
  el.addEventListener('pointerup', _endDrag);
  el.addEventListener('pointercancel', _endDrag);

  el.addEventListener('click', (ce) => {
    if (performance.now() < suppressClickUntil) { ce.stopPropagation(); ce.preventDefault(); }
  }, { capture: true });
}
window.enableMouseDragScroll = enableMouseDragScroll;

// ── 네트워크 오프라인 오버레이 ────────────────────────────────
(function() {
  function _showOffline() {
    if (document.getElementById('network-offline-overlay')) return;
    const el = document.createElement('div');
    el.id = 'network-offline-overlay';
    el.innerHTML = `
      <div class="network-offline-box">
        <span class="network-offline-icon">✈︎</span>
        <p class="network-offline-title">인터넷 연결 없음</p>
        <p class="network-offline-desc">네트워크 연결을 확인해주세요</p>
        <button class="network-offline-btn" onclick="location.reload()">새로고침</button>
      </div>`;
    document.body.appendChild(el);
  }
  function _hideOffline() {
    document.getElementById('network-offline-overlay')?.remove();
  }
  window.addEventListener('offline', _showOffline);
  window.addEventListener('online',  _hideOffline);
  if (!navigator.onLine) {
    document.addEventListener('DOMContentLoaded', _showOffline, { once: true });
  }
})();

// ── localStorage 유틸 ─────────────────────────────────────────
function safeSave(key, value) {
  try {
    localStorage.setItem(key, value);
    if (typeof hideStorageWarning === 'function') hideStorageWarning();
  } catch(e) {
    if (e.name === 'QuotaExceededError') {
      if (typeof showStorageWarning === 'function') showStorageWarning();
    }
  }
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isMobileOrTablet() {
  return window.innerWidth <= 1400;
}

// ── 안드로이드 네이티브 뒤로가기 (기본 동작) ──────────────────
// MainActivity가 뒤로가기를 받으면 이 함수를 부른다.
// 기본 규칙: **화면의 뒤로가기 버튼을 누른 것과 똑같이 동작한다.**
// 페이지마다 뒤로 가는 방법이 다르지만(closeTrainingPage·handleBack·requestBack …)
// 전부 #back-btn 에 인라인 핸들러로 붙어 있으므로, 그 버튼에 이벤트를 보내면
// 페이지가 자기 방식대로 알아서 처리한다. 페이지마다 같은 코드를 복붙하지 않는 이유다.
//   home.js / user_project.js 처럼 단계가 여러 겹인 페이지는 이 함수를 재정의한다
//   (shared.js가 먼저 로드되므로 나중 선언이 이긴다).
function handleNativeBack() {
  if (typeof attendScreenBack === 'function' && attendScreenBack()) return;
  const btn = document.getElementById('back-btn');
  // getClientRects: position:fixed 버튼은 offsetParent가 null이라 판정에 못 쓴다
  if (btn && btn.getClientRects().length) {
    // 인라인 핸들러가 걸린 이벤트 종류로 보낸다. 페이지들의 back 함수는 인자를 받지 않아
    // 합성 이벤트로도 안전하다.
    for (const type of ['pointerup', 'pointerdown', 'click']) {
      if (btn.hasAttribute('on' + type)) {
        btn.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true }));
        return;
      }
    }
    btn.click(); // addEventListener로 붙은 경우
    return;
  }
  // 뒤로가기 버튼이 없는(또는 숨겨진) 화면 → 브라우저 히스토리로 물러난다
  history.back();
}

// ── 웹 브라우저 뒤로가기(주소창/제스처)도 네이티브 뒤로가기와 동일하게 처리 ──
// #back-btn이 있는 페이지에서만: 더미 history state를 하나 쌓아두고, popstate가 오면
// 실제 이동은 취소(다시 쌓기)하고 handleNativeBack()으로 위임한다.
// → back-btn 핸들러가 이미 하던 처리(확인 모달 포함)를 그대로 타므로, 버튼마다
//   확인 로직을 새로 심을 필요가 없다. 페이지별 관리 지점은 없음.
document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('back-btn')) return;
  history.pushState({ _backGuard: true }, '');
  window.addEventListener('popstate', () => {
    history.pushState({ _backGuard: true }, '');
    handleNativeBack();
  });
});

// ── 사이드바/하단 네비(홈·노트·프로필 등)로 이탈할 때도 훈련 중이면 확인 ──
// 훈련·연습 중인 페이지는 window._leaveGuardActive를 함수로 정의해 알린다(페이지당 한 줄,
// 예: window._leaveGuardActive = () => _comboInQuiz;). 정의 안 하면 기본적으로 확인 없이 이동 —
// 새 네비 버튼이 추가돼도 이 리스너 하나가 전부 커버하므로 버튼마다 조건을 심을 필요가 없다.
document.addEventListener('click', (e) => {
  if (typeof window._leaveGuardActive !== 'function' || !window._leaveGuardActive()) return;
  const navBtn = e.target.closest('.cd-dockbar-item');
  if (!navBtn) return;
  const m = (navBtn.getAttribute('onclick') || '').match(/location\.href\s*=\s*'([^']+)'/);
  if (!m) return;
  e.preventDefault();
  e.stopPropagation();
  showLeavePracticeModal(() => {
    if (typeof window._clearLeaveGuard === 'function') window._clearLeaveGuard();
    location.href = m[1];
  });
}, true);

// ── iOS 입력 포커스 자동 확대 방지 ────────────────────────────
// iOS(사파리·iOS 크롬 전부 WebKit)는 폰트가 16px보다 작은 입력칸에 포커스가 가면
// 화면을 저절로 확대한다. 유저는 칸을 탭했을 뿐인데 화면이 커지고, 되돌리려면
// 직접 핀치해야 한다 — 그걸 모르면 "화면이 커진 채 안 돌아온다"가 된다.
// 앱 곳곳의 입력칸이 14px이라(.line-text 등) 전역으로 막는다.
//
// 포커스가 있는 동안만 maximum-scale=1 을 걸고 벗어나면 되돌린다.
//   · 항상 걸어두지 않는 이유 — 확대 자체는 접근성 수단이라 평소엔 열어둬야 한다.
//   · iOS는 접근성 때문에 '유저가 직접 하는 핀치'는 이 값과 무관하게 계속 허용한다.
//     즉 자동 확대만 막히고 유저의 확대·축소는 그대로다.
//   · 되돌릴 때 원래 content로 복원하는 과정에서 iOS가 배율을 1로 리셋해주는
//     부수효과도 있어, 이미 확대된 상태에서 빠져나오는 데도 도움이 된다.
function _viewportAutoZoomGuard(lock) {
  const m = document.querySelector('meta[name="viewport"]');
  if (!m) return;
  // 원본 content는 최초 1회만 기억한다(반복 토글로 값이 누적되지 않게).
  const base = m.dataset.vpBase || (m.dataset.vpBase = m.getAttribute('content'));
  m.setAttribute('content', lock ? base + ', maximum-scale=1' : base);
}

// 자동 확대는 16px 미만일 때만 일어난다 — 그 경우에만 건드려서 영향 범위를 좁힌다.
function _autoZoomsOnFocus(el) {
  if (!el) return false;
  const editable = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
  if (!editable) return false;
  return (parseFloat(getComputedStyle(el).fontSize) || 16) < 16;
}

document.addEventListener('focusin', e => {
  if (_autoZoomsOnFocus(e.target)) _viewportAutoZoomGuard(true);
});
document.addEventListener('focusout', () => {
  // 입력칸 사이를 옮겨 다닐 땐 계속 걸어둔다 — focusout이 focusin보다 먼저 온다.
  setTimeout(() => {
    if (!_autoZoomsOnFocus(document.activeElement)) _viewportAutoZoomGuard(false);
  }, 0);
});

// ── 더블탭 확대 전역 보류 + 확대된 상태에서 더블탭하면 원래 크기로 ─────────
// style.css의 html { touch-action: manipulation }로 더블탭 '확대'는 막아 둔 상태다(화면 확대 요구가 있어 폐지가 아니라 보류 — 걷을 땐 그 선언과 이 블록을 같이).
// 그래도 핀치 등으로 이미 확대된 채 안 돌아오는 경우를 대비해, 확대된 상태에서의 더블탭은 배율을 1로 되돌린다.
// 되돌리기는 위 _viewportAutoZoomGuard를 잠깐 걸었다 푸는 방식(풀 때 배율이 1로 리셋됨).
(function _doubleTapZoomReset() {
  const vv = window.visualViewport;
  if (!vv) return;
  let sx = 0, sy = 0, lastT = 0, lastX = 0, lastY = 0;
  document.addEventListener('touchstart', e => {
    if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (e.touches.length || e.changedTouches.length !== 1) return;   // 핀치(손가락 둘) 끝은 제외
    const t = e.changedTouches[0];
    if (vv.scale <= 1.01 || Math.hypot(t.clientX - sx, t.clientY - sy) > 10) { lastT = 0; return; }   // 확대 상태가 아니거나 탭이 아니라 드래그
    const now = Date.now();
    if (now - lastT < 300 && Math.hypot(t.clientX - lastX, t.clientY - lastY) < 40) {
      lastT = 0;
      _viewportAutoZoomGuard(true);
      setTimeout(() => { if (!_autoZoomsOnFocus(document.activeElement)) _viewportAutoZoomGuard(false); }, 60);
    } else { lastT = now; lastX = t.clientX; lastY = t.clientY; }
  }, { passive: true });
})();

// ── 튜토리얼 샌드박스 ─────────────────────────────────────────
// 튜토리얼 중엔 실제 노트·DB를 건드리지 않고 임시 목록 위에서만 동작한다.
//  · 무료 3개 한도에 안 걸림 (loadProjects().length가 0에서 시작)
//  · 기존 유저의 노트가 안 보임 → 아무것도 없는 상태로 설명 가능
//  · 만든 노트는 튜토리얼이 끝나면 사라짐
// sessionStorage라 user_project.html로 넘어가도 유지되고, 탭을 닫으면 알아서 정리된다.
const TUT_SANDBOX_KEY = 'chorditor_tut_sandbox';

function isTutorialSandbox() {
  try { return sessionStorage.getItem(TUT_SANDBOX_KEY) !== null; } catch (e) { return false; }
}
function tutorialSandboxStart() {
  try { sessionStorage.setItem(TUT_SANDBOX_KEY, '[]'); } catch (e) {}
}
function tutorialSandboxEnd() {
  try { sessionStorage.removeItem(TUT_SANDBOX_KEY); } catch (e) {}
}
function _sandboxGet() {
  try { return JSON.parse(sessionStorage.getItem(TUT_SANDBOX_KEY) || '[]'); }
  catch (e) { return []; }
}
function _sandboxSet(projects) {
  try { sessionStorage.setItem(TUT_SANDBOX_KEY, JSON.stringify(projects)); } catch (e) {}
}

// ── 프로젝트 스토리지 ─────────────────────────────────────────
function loadProjects() {
  if (isTutorialSandbox()) return _sandboxGet();
  try { return JSON.parse(localStorage.getItem('chorditor_projects') || '[]'); }
  catch(e) { return []; }
}

function saveProjects(projects) {
  if (isTutorialSandbox()) { _sandboxSet(projects); return; } // 로컬·DB 모두 건드리지 않음
  const prev = loadProjects(); // 덮어쓰기 전에 캡처 — 삭제분·변경분 판정용
  const prevJson = new Map(prev.map(p => [p.id, JSON.stringify(p)]));
  safeSave('chorditor_projects', JSON.stringify(projects));
  const newIds = new Set(projects.map(p => p.id));
  const removedIds = prev.map(p => p.id).filter(id => !newIds.has(id));
  // 전체를 매번 올리지 않는다: 내용이 바뀌었거나 새로 생긴 노트 + 이전 업로드가 실패해 재시도 대기 중인 노트만.
  // (전부 올리면 전송량이 노트 수에 비례하고, 오래된 기기가 저장만 해도 다른 기기의 최신본을 덮어쓴다)
  const pending = _projPendingGet();
  const toUpload = projects.filter(p => pending.has(p.id) || prevJson.get(p.id) !== JSON.stringify(p));
  _syncProjectsToDB(toUpload, removedIds).catch(() => {}); // 비동기 백그라운드, 로컬 흐름은 그대로 동기
}

// ── 프로젝트 DB 백업 미러 + 공유 코드 ───────────────────────────
// 로컬(localStorage)이 계속 source of truth. 저장될 때마다 조용히 DB에 따라가서,
// 앱을 지워도 로그인만 하면 프로젝트(가사 포함)가 복구되게 함.
// 읽기 경로(loadProjects 등)는 그대로 로컬 — 앱 흐름/기존 호출부 수정 없음.
function _authSessionSync() {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!stored) return null;
    const s = JSON.parse(stored);
    return (s?.access_token && s?.user?.id) ? s : null;
  } catch (e) { return null; }
}

// 업로드 실패 재시도 대기 목록 — 요청 직전에 기록(write-ahead)하고 성공하면 지운다.
// 오프라인·토큰 만료 등으로 실패한 노트는 다음 저장 때 내용이 안 바뀌었어도 다시 올라간다.
const PROJ_PENDING_KEY = 'chorditor_proj_pending';
function _projPendingGet() {
  try { return new Set(JSON.parse(localStorage.getItem(PROJ_PENDING_KEY) || '[]')); }
  catch (e) { return new Set(); }
}
function _projPendingSet(set) {
  try {
    if (set.size) localStorage.setItem(PROJ_PENDING_KEY, JSON.stringify([...set]));
    else localStorage.removeItem(PROJ_PENDING_KEY);
  } catch (e) {}
}
function _projPendingAdd(ids) { const s = _projPendingGet(); ids.forEach(id => s.add(id)); _projPendingSet(s); }
function _projPendingRemove(ids) { const s = _projPendingGet(); ids.forEach(id => s.delete(id)); _projPendingSet(s); }

// 삭제 실패 재시도 대기 목록 — 오프라인·토큰 만료로 DB 삭제가 실패하면 다음 로그인 때 DB에 남은 노트가
// 로컬로 복원돼 지운 노트가 되살아났다. 요청 전에 기록하고 DB가 지웠다고 답하면 지운다.
const PROJ_DEL_PENDING_KEY = 'chorditor_proj_del_pending';
function _projDelGet() {
  try { return new Set(JSON.parse(localStorage.getItem(PROJ_DEL_PENDING_KEY) || '[]')); }
  catch (e) { return new Set(); }
}
function _projDelSet(set) {
  try {
    if (set.size) localStorage.setItem(PROJ_DEL_PENDING_KEY, JSON.stringify([...set]));
    else localStorage.removeItem(PROJ_DEL_PENDING_KEY);
  } catch (e) {}
}
function _projDelAdd(ids) { const s = _projDelGet(); ids.forEach(id => s.add(id)); _projDelSet(s); }
function _projDelRemove(ids) { const s = _projDelGet(); ids.forEach(id => s.delete(id)); _projDelSet(s); }

// 업로드는 호출 순서대로 직렬 실행 — 같은 노트의 이전 저장이 뒤늦게 도착해 최신본을 덮어쓰는 것을 막는다.
let _projSyncChain = Promise.resolve();

// projects: 업로드할 노트(전체 목록이 아님). removedIds: DB에서 지울 노트 id.
async function _syncProjectsToDB(projects, removedIds) {
  if (!_authSessionSync()) return; // 비로그인 — 로컬 전용으로 계속 동작
  // 삭제분은 토큰 갱신을 기다리기 전에 먼저 대기 목록에 적어 둔다(그사이 페이지를 떠나도 다음에 다시 보냄)
  if (removedIds && removedIds.length) {
    _projPendingRemove(removedIds);
    _projDelAdd(removedIds);
  }
  const session = await _freshSession();
  if (!session) return;
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON,
    Authorization: 'Bearer ' + session.access_token,
  };
  // 삭제는 직렬 큐를 기다리지 않고 즉시 보낸다 — keepalive: 삭제 직후 location.href로 페이지 이동하는
  // 흐름(deleteProject 등)이 있어서, 큐 뒤에 두면 네비게이션이 이 요청을 끊어 DB row가 안 지워진다.
  // 이번에 지운 노트 + 이전에 삭제가 실패해 대기 중인 노트를 함께 보낸다.
  let delP = Promise.resolve();
  const delIds = [..._projDelGet()];
  if (delIds.length) {
    delP = fetch(`${SUPABASE_URL}/rest/v1/projects?project_id=in.(${delIds.join(',')})`, {
      method: 'DELETE', headers, keepalive: true,
    }).then(r => { if (r.ok) _projDelRemove(delIds); }).catch(() => {});
  }
  if (!projects.length) { await delP; return; }

  const ids = projects.map(p => p.id);
  _projPendingAdd(ids);
  _projSyncChain = _projSyncChain.then(() => delP).then(async () => {
    let ok = false;
    try {
      // code/payload는 여기서 안 보냄 — "공유하기"에서만 채움. 미포함 컬럼은 업서트 시 그대로 유지됨.
      const rows = projects.map(p => ({
        project_id: p.id,
        user_id: session.user.id,
        title: p.name || '',
        content: p,
        pinned: !!p.pinned,
        important: !!p.important,
        updated_at: new Date().toISOString(),
      }));
      // (업서트는 keepalive 안 씀 — 크롬은 keepalive 요청 바디를 64KB로 제한해서
      // content 전체를 보내는 이 요청엔 안 맞음. delete만 페이로드가 작아서 안전하게 적용)
      const res = await fetch(`${SUPABASE_URL}/rest/v1/projects?on_conflict=project_id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      });
      ok = res.ok;
    } catch (e) { /* 오프라인 등 */ }
    if (ok) _projPendingRemove(ids);
    else _projPendingAdd(ids); // 실패 — 재시도 대기 유지(앞선 요청이 지웠을 수 있어 다시 기록)
  });
  await _projSyncChain;
}

const SHARE_CODE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SHARE_CODE16_RE  = /^[0-9A-Za-z]{16}$/;
function _genShareCode16() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => SHARE_CODE_CHARS[b % 62]).join('');
}

// 프로젝트당 공유 코드 1개 고정 — project.shareCode 있으면 재사용(payload만 최신화),
// 없으면 새로 발급. payloadStr은 호출측 buildSharePayload(project) 결과를 그대로 전달.
async function getOrCreateShareCode(project, payloadStr) {
  const session = await _freshSession();
  if (!session) return null; // 공유 DB는 소유자 upsert라 로그인 필요 — 없으면 호출측에서 폴백
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON,
    Authorization: 'Bearer ' + session.access_token,
  };
  const payload = JSON.parse(payloadStr);
  const upsertWithCode = async code => {
    const body = [{
      project_id: project.id,
      user_id: session.user.id,
      title: project.name || '',
      content: project,
      code,
      payload,
      pinned: !!project.pinned,
      important: !!project.important,
      updated_at: new Date().toISOString(),
    }];
    const res = await fetch(`${SUPABASE_URL}/rest/v1/projects?on_conflict=project_id`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(body),
    });
    return res.ok;
  };
  try {
    if (project.shareCode) {
      return (await upsertWithCode(project.shareCode)) ? project.shareCode : null;
    }
    for (let i = 0; i < 5; i++) { // code unique 충돌 시 재시도(사실상 발생 거의 안 함)
      const code = _genShareCode16();
      if (await upsertWithCode(code)) return code;
    }
    return null;
  } catch (e) { return null; }
}

// code로 공유 payload만 조회 (RLS 우회 RPC — 로그인 여부 무관하게 실행 가능)
async function _fetchSharedPayload(code) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_shared_payload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON },
      body: JSON.stringify({ p_code: code }),
    });
    if (!res.ok) return null;
    const payload = await res.json();
    if (!payload) return null;
    return (payload.v === 1 || payload.v === 2) ? payload : null;
  } catch (e) { return null; }
}

// 로그인 시 로컬↔DB 병합: DB에만 있는 프로젝트(재설치/새 기기)는 로컬로 복구,
// 로컬에만 있는 프로젝트(아직 한 번도 동기화 안 됨)는 DB로 업로드.
async function syncProjectsOnLogin() {
  // 튜토리얼 샌드박스 중엔 절대 돌리면 안 됨 — loadProjects()가 시드를 반환해
  // 그걸 실제 DB(projects 테이블)에 업로드해버린다. 샌드박스가 끝난 뒤에도
  // 그 DB row가 남아 다음 로그인 때 로컬로 복구되어 영구 오염된다.
  if (typeof isTutorialSandbox === 'function' && isTutorialSandbox()) return false;
  const session = await _freshSession();
  if (!session) return false;
  const headers = { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + session.access_token };
  const delPending = _projDelGet();   // 지웠는데 DB 삭제가 아직 안 된 노트 — 복원하지 않고 삭제를 다시 보낸다
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/projects?user_id=eq.${session.user.id}&select=project_id,content`,
      { headers }
    );
    if (!res.ok) return false;
    const rows = await res.json();
    const local = loadProjects();
    const dbIds = new Set(rows.map(r => r.project_id));

    let changed = false;
    const newerLocal = []; // 로컬이 DB보다 최신인 노트 → DB로 업로드
    const localIdx = new Map(local.map((p, i) => [p.id, i]));
    rows.forEach(r => {
      if (!r.content || delPending.has(r.project_id)) return;
      const idx = localIdx.has(r.project_id) ? localIdx.get(r.project_id) : -1;
      if (idx === -1) { local.push(r.content); changed = true; return; }
      // 양쪽에 존재: content.updatedAt 비교 last-write-wins (다른 기기에서 편집한 최신본 반영)
      const dbT = r.content.updatedAt || 0;
      const localT = local[idx].updatedAt || 0;
      if (dbT > localT) { local[idx] = r.content; changed = true; }
      else if (localT > dbT) { newerLocal.push(local[idx]); }
    });
    if (changed) {
      safeSave('chorditor_projects', JSON.stringify(local));
      // 재설치 복구·타기기 최신본 반영 시 목록 화면 갱신
      if (typeof renderSidebar === 'function') renderSidebar();
    }

    const missingInDb = local.filter(p => !dbIds.has(p.id));
    const toUpload = missingInDb.concat(newerLocal);
    if (toUpload.length || delPending.size) await _syncProjectsToDB(toUpload, []);   // 삭제 대기분도 여기서 함께 보냄
    return true;   // DB 조회·병합까지 끝남(호출부가 "DB에도 노트가 없다"를 판정할 수 있는 상태)
  } catch (e) { return false; /* 무시 — 다음 로그인 때 재시도 */ }
}

// ── 샘플 노트 (2026-10-31) ────────────────────────────────────────
// 빈 노트로 시작하면 첫 생성 부담이 커서, 노트가 하나도 없는 유저에게 샘플 노트 1개를 심는다(한국어만).
// 조건: 한국어 앱 + 이 계정에서 아직 판정한 적 없음(서버 기록 기준) + (DB 복구까지 끝난 뒤에도) 노트가 0개 → 업데이트 후 첫 홈 진입 때 1회.
// 판정은 계정당 1번만 — 노트가 있었든 없었든 플래그를 세워서, 나중에 노트를 다 지워도 다시 심지 않는다.
// 일반 노트와 똑같이 저장돼 무료 3개 한도에 포함되고 삭제할 수 있다. 가사는 넣지 않고 자리표시('가사입력N')만 둔다(저작권).
// 코드 객체는 코드 사전의 첫 보이싱(오픈 코드 / Bm만 바레)을 libEntryToChord와 같은 규칙으로 변환해 고정해 둔 스냅샷 —
// 코드 카드 렌더 규칙(dots/openMute/barre/voicing/source)이 바뀌면 다시 뽑아야 한다.
const SAMPLE_NOTE_KO = {
  name: '샘플 - 너에게 난 나에게 넌',
  bpm: 74,
  chords: [
  {"name":"G","root":"G","triad":"","seventh":"","func":"","tensions":[],"bass":"","dots":[{"s":0,"f":3,"n":0},{"s":4,"f":2,"n":0},{"s":5,"f":3,"n":0}],"openMute":["open","open","open","open","open","open"],"barre":{},"barreRange":null,"source":"static","fretNumber":2,"fingerNumMode":false,"accidental":"sharp","voicing":{"frets":[3,0,0,0,2,3],"openMute":[null,"open","open","open",null,null],"barre":{},"barreRange":null,"fretNumber":2,"source":"static","fingering":null}},
  {"name":"D","root":"D","triad":"","seventh":"","func":"","tensions":[],"bass":"","dots":[{"s":0,"f":2,"n":0},{"s":1,"f":3,"n":0},{"s":2,"f":2,"n":0}],"openMute":["open","open","open","open","mute","mute"],"barre":{"0":true},"barreRange":null,"source":"static","fretNumber":2,"fingerNumMode":false,"accidental":"sharp","voicing":{"frets":[2,3,2,0,null,null],"openMute":[null,null,null,null,"mute","mute"],"barre":{"0":true},"barreRange":null,"fretNumber":2,"source":"static","fingering":null}},
  {"name":"Em","root":"E","triad":"m","seventh":"","func":"","tensions":[],"bass":"","dots":[{"s":3,"f":2,"n":0},{"s":4,"f":2,"n":0}],"openMute":["open","open","open","open","open","open"],"barre":{"0":true},"barreRange":{"min":0,"max":5},"source":"static","fretNumber":2,"fingerNumMode":false,"accidental":"sharp","voicing":{"frets":[0,0,0,2,2,0],"openMute":[null,null,null,null,null,null],"barre":{"0":true},"barreRange":{"min":0,"max":5},"fretNumber":2,"source":"static","fingering":null}},
  {"name":"Bm","root":"B","triad":"m","seventh":"","func":"","tensions":[],"bass":"","dots":[{"s":0,"f":1,"n":0},{"s":1,"f":2,"n":0},{"s":2,"f":3,"n":0},{"s":3,"f":3,"n":0},{"s":4,"f":1,"n":0}],"openMute":["open","open","open","open","open","mute"],"barre":{"1":true},"barreRange":{"min":0,"max":4},"source":"pattern","fretNumber":3,"fingerNumMode":false,"accidental":"sharp","voicing":{"frets":[2,3,4,4,2,null],"openMute":[null,null,null,null,null,"mute"],"barre":{"2":true},"barreRange":{"min":0,"max":4},"fretNumber":2,"source":"pattern","fingering":null}},
  {"name":"C","root":"C","triad":"","seventh":"","func":"","tensions":[],"bass":"","dots":[{"s":1,"f":1,"n":0},{"s":3,"f":2,"n":0},{"s":4,"f":3,"n":0}],"openMute":["open","open","open","open","open","mute"],"barre":{},"barreRange":null,"source":"static","fretNumber":2,"fingerNumMode":false,"accidental":"sharp","voicing":{"frets":[0,1,0,2,3,null],"openMute":["open",null,"open",null,null,"mute"],"barre":{},"barreRange":null,"fretNumber":2,"source":"static","fingering":null}},
  {"name":"Am","root":"A","triad":"m","seventh":"","func":"","tensions":[],"bass":"","dots":[{"s":1,"f":1,"n":0},{"s":2,"f":2,"n":0},{"s":3,"f":2,"n":0}],"openMute":["open","open","open","open","open","mute"],"barre":{"0":true},"barreRange":{"min":0,"max":4},"source":"static","fretNumber":2,"fingerNumMode":false,"accidental":"sharp","voicing":{"frets":[0,1,2,2,0,null],"openMute":[null,null,null,null,null,"mute"],"barre":{"0":true},"barreRange":{"min":0,"max":4},"fretNumber":2,"source":"static","fingering":null}},
  ],
  // 세로 표시 칸 = 8칸 배열 중 짝수 인덱스(0·2·4·6) → 한 줄에 코드 4개
  lines: [
    { text: '가사입력1', chords: ['G', 'D', 'Em', 'Bm'] },
    { text: '가사입력2', chords: ['C', 'G', 'Am', 'D'] },
  ],
};
function _sampleNoteFlagKey(userId) { return 'chorditor_sample_note_v1_' + userId; }

function buildSampleNote() {
  const byName = {};
  SAMPLE_NOTE_KO.chords.forEach(c => { byName[c.name] = Object.assign({}, JSON.parse(JSON.stringify(c)), { id: genId() }); });
  const arrangement = SAMPLE_NOTE_KO.lines.map(line => {
    const slots = new Array(8).fill(null);
    line.chords.forEach((name, i) => { slots[i * 2] = byName[name].id; });
    return { id: genId(), text: line.text, slots };
  });
  const now = Date.now();
  return {
    id: genId(),
    name: SAMPLE_NOTE_KO.name,
    pinned: false, pinnedOrder: 0,
    important: false, importantOrder: 0,
    capo: 0,
    bpm: SAMPLE_NOTE_KO.bpm,
    createdAt: now,
    updatedAt: now,
    chords: Object.values(byName),
    arrangement,
  };
}

// 계정당 "딱 1번" 보장 — 기록을 서버(Supabase 계정의 user_metadata.sample_note_v1)에 남긴다.
// 로컬 플래그만으로는 재설치·새 기기·앱 데이터 삭제 때 사라져서, 샘플을 지운 유저가 다시 받게 된다. user_metadata는 계정에 붙어 있어 SQL 없이도 기기와 무관하게 유지된다.
//   · 서버 기록을 먼저 남기고(성공해야만) 그다음에 노트를 심는다 → 중간에 앱이 꺼져도 두 번 받는 일은 없다(최악의 경우 못 받을 뿐).
//   · 서버 기록을 읽거나 쓰지 못하면(오프라인·토큰 만료) 심지 않고 다음 접속에 다시 시도한다.
//   · 이미 노트가 있는 계정도 기록만 남긴다 → 나중에 노트를 다 지워도 샘플을 주지 않는다.
const SAMPLE_META_KEY = 'sample_note_v1';
let _sampleSeeding = false;
async function _sampleMetaGet(session) {   // true / false / null(확인 못 함)
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + session.access_token } });
    if (!r.ok) return null;
    const u = await r.json();
    return !!(u && u.user_metadata && u.user_metadata[SAMPLE_META_KEY]);
  } catch (e) { return null; }
}
async function _sampleMetaSet(session) {   // 성공 여부
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { [SAMPLE_META_KEY]: new Date().toISOString() } }),
    });
    return r.ok;
  } catch (e) { return false; }
}

// syncProjectsOnLogin()이 성공한 뒤에만 호출(DB에 노트가 있는데 로컬만 비어 보이는 재설치·새 기기에서 잘못 심지 않도록).
async function seedSampleNoteIfEmpty() {
  if (_sampleSeeding) return false;
  _sampleSeeding = true;
  try {
    if (typeof I18N === 'undefined' || I18N.lang !== 'ko') return false;
    if (typeof isTutorialSandbox === 'function' && isTutorialSandbox()) return false;
    const session = _authSessionSync();
    if (!session) return false;
    const key = _sampleNoteFlagKey(session.user.id);
    if (localStorage.getItem(key)) return false;   // 이 기기에서 이미 판정함(빠른 경로)

    if (loadProjects().length > 0) {               // 이미 노트가 있는 계정 — 서버에 기록만 남기고 끝
      if (await _sampleMetaSet(session)) localStorage.setItem(key, '1');
      return false;
    }
    const had = await _sampleMetaGet(session);
    if (had === null) return false;                // 서버 기록을 확인하지 못함 → 다음 접속에
    if (had) { localStorage.setItem(key, '1'); return false; }   // 다른 기기·이전 설치에서 이미 받음
    if (!(await _sampleMetaSet(session))) return false;          // 기록 먼저(실패하면 심지 않음)
    localStorage.setItem(key, '1');

    const projects = loadProjects();               // 기록하는 동안 노트가 생겼을 수 있으니 한 번 더 확인
    if (projects.length > 0) return false;
    projects.push(buildSampleNote());
    saveProjects(projects);
    if (typeof renderSidebar === 'function') renderSidebar();
    if (typeof populateProjectSelect === 'function') populateProjectSelect();
    if (typeof analytics !== 'undefined') analytics.track('sample_note_seeded', {});
    return true;
  } catch (e) { return false; }
  finally { _sampleSeeding = false; }
}

// ── 플랜 관리 ─────────────────────────────────────────────────
const PLAN_LIMITS = {
  free: { maxProjects: 3,        maxScale: 1 },
  pro:  { maxProjects: Infinity, maxScale: 3 },
};

function getPlan() {
  return localStorage.getItem('chorditor_plan') || 'free';
}

// Pro는 피크가 무제한이라 소모량 표시가 의미 없다 — 루트에 클래스만 걸고
// 실제 숨김은 CSS(.plan-pro .ldp-peak-cost 등)가 한다. 페이지마다 흩어진
// 소모량 마크업을 JS로 일일이 찾지 않기 위한 단일 훅 지점.
function applyPlanClass() {
  document.documentElement.classList.toggle('plan-pro', getPlan() === 'pro');
}
// shared.js는 모든 페이지가 읽으므로 파싱 시점에 한 번 걸어둔다
// (DB에서 플랜을 받아오기 전에도 localStorage 미러 기준으로 즉시 반영).
applyPlanClass();

function setPlan(plan) {
  const prev = localStorage.getItem('chorditor_plan');
  localStorage.setItem('chorditor_plan', plan);
  applyPlanClass();
  if (typeof updateExportScaleOptions === 'function') updateExportScaleOptions();
  if (typeof renderPlanBadge === 'function') renderPlanBadge();
  if (typeof renderPeakBadge === 'function') renderPeakBadge();
  if (prev !== plan && typeof renderSidebar === 'function') renderSidebar();
  // 승급시험 재도전 배지는 Pro면 "무제한", Free면 "n/2"로 표시가 달라진다. 화면이 이미
  // 그려진 상태에서 플랜이 바뀌면(구매 직후·강등) 캐시값이 옛 플랜 기준으로 남으므로 다시 조회.
  if (prev !== plan && typeof _msPromoRefreshAttemptsBadge === 'function') _msPromoRefreshAttemptsBadge();
}

function getPlanLimit(key) {
  return (PLAN_LIMITS[getPlan()] || PLAN_LIMITS.free)[key];
}
function canCreateProject() { return loadProjects().length < getPlanLimit('maxProjects'); }
function canUseScale(scale)  { return scale <= getPlanLimit('maxScale'); }

// Pro→Free 강등으로 노트가 무료 한도를 초과한 상태인지. true면 '중요' 미지정 노트 전부 잠금.
function isNotesLockedState(projects) {
  return getPlan() === 'free' && projects.length > getPlanLimit('maxProjects');
}
function isProjectLocked(project, projects) {
  return isNotesLockedState(projects) && !project.important;
}

// ── 인앱 재화: 일반 피크 (DB 기반, 유저별 30분마다 자동충전) ─────
const PEAK_CAP = 30;
const PEAKBOX_REWARD = 5;

// ── 리워드 광고 통합 설정 (2026-08-31 mission-session.js에 흩어져있던 것까지 전부 합침) ──
// 이유: 클릭 시점에 prepareRewardVideoAd()부터 시작하면 네트워크 로딩 때문에 느림(유저가
// 두 번 눌러야 겨우 뜨는 문제 발생) — 로그인 세션 시작(앱 진입) 시점에 3개 광고단위를
// 전부 미리 로딩해두고, 클릭 시엔 이미 로딩된 걸 즉시 재생하는 구조로 바꿈.
// 네이티브 쪽이 adId별로 따로 캐싱(preparedAds 맵)하는 구조라 3개 동시 preload 안전함
// (showRewardVideoAd({adId})로 어느 걸 보여줄지 명시 가능, @capacitor-community/admob 8.1.0 기준).
const MS_AD_ENABLED = true;
const MS_AD_TESTING = false; // admin 계정은 _adIsTesting()이 _isAdminUser()로 항상 테스트 처리
const PEAK_AD_ENABLED = true; // 피크 완전소진 시 "광고 보고 충전하기". 콘텐츠 무관 공용 게이트라 여기 둠.
const PEAK_AD_TESTING = false;
// ⚠ DEV ONLY — 광고가 안 뜨는 원인 파악용 alert. logcat 확인 불가능한 환경에서 임시로 심음.
const AD_DEBUG_ALERTS = false;
// 광고 단위 ID는 플랫폼별로 다르다(AdMob에서 iOS 앱·Android 앱이 따로 등록됨).
const AD_UNIT_IDS = (window.Capacitor?.getPlatform?.() === 'ios') ? {
  mission_reward:      'ca-app-pub-3016297895973220/7254671386', // 데일리미션 2배 보상 (iOS)
  persona_promo_retry: 'ca-app-pub-3016297895973220/1633185754', // 승급시험 재도전 (iOS)
  peak_recharge:       'ca-app-pub-3016297895973220/7063099698', // 피크 완전소진 충전 (iOS)
} : {
  mission_reward:      'ca-app-pub-3016297895973220/6249417373', // 데일리미션 2배 보상
  persona_promo_retry: 'ca-app-pub-3016297895973220/8572328382', // 승급시험 재도전
  peak_recharge:       'ca-app-pub-3016297895973220/9420279694', // 피크 완전소진 충전
};
const PEAK_AD_UNIT_ID = AD_UNIT_IDS.peak_recharge; // 하위호환(기존 참조부 유지)
const PEAK_AD_RECHARGE_AMOUNT = 3;

// 광고 버튼/문구는 웹(iOS 등 앱이 없는 환경)에서도 그대로 노출하되, 클릭 시 실제 재생 대신
// 이 안내로 막는다 — plan.html 구독 버튼의 웹 폴백과 동일한 정책(2026-09-01).
function _adUnavailableOnWeb() {
  alert('광고 시청은 Android 앱에서만 가능합니다.\nGoogle Play에서 Chorditor를 다운로드하세요.');
}

// 이 세션에서 쓸 isTesting 값 — 둘 중 하나라도 테스트모드거나 어드민 계정이면 전부 테스트로.
// 광고 테스트 계정 — 관리자 외에 테스트 광고만 받는 계정(관리자 디버그 권한은 없음).
// 솔카IOS: iOS 앱이 스토어 출시 전이라 실제 광고 단위가 채워지지 않아 TestFlight 검증용으로 등록(2026-11-02).
const AD_TEST_USER_IDS = ['1e747942-4e5a-436a-bbd8-3419330d0375'];
function _adIsTesting() { return MS_AD_TESTING || PEAK_AD_TESTING || _isAdminUser() || AD_TEST_USER_IDS.includes(getStoredAuth().userId); }

// ── 리워드 광고: 플러그인 표준 이벤트 기반 (2026-08-31 재작성) ──
// 이전엔 showRewardVideoAd()의 Promise 하나로 로딩/재생/보상/닫힘을 전부 추측해서 처리했음.
// 근데 이 Promise는 "보상 획득" 시점에 resolve되는 거지 "광고화면이 실제로 닫힘"이 아니라서,
// 재생 직후(광고 화면이 아직 떠있을 수 있는 시점)에 곧바로 다음 광고를 prepare해버려 네이티브
// SDK 내부 상태가 꼬여 그 광고단위가 그 이후로 아예 안 뜨는 사고로 이어졌음(잘 되다가 갑자기
// 광고 자체가 시작도 안 되는 증상).
// 플러그인이 원래 이 5개 이벤트를 전부 제공하므로(reward-ad-plugin-events.enum.d.ts)
// 그걸 그대로 쓴다 — 이게 업계 표준 패턴:
//   Loaded/FailedToLoad → 로딩 결과   Reward → 보상 지급 시점   Dismissed → 광고화면이
//   실제로 닫힌 시점(여기서만 다음 광고를 다시 채운다)   FailedToShow → 재생 자체 실패
const _adReady   = {}; // adId(우리가 쓰는 광고단위ID) -> 로딩 완료(재생 가능)
const _adLoadedAt = {}; // adId -> 로딩 완료된 시각(ms). 너무 오래 방치된 광고는 재생 시 검은화면만
                         // 나오는 경우가 있어서(2026-08-31, 데일리미션 클리어 2배 광고에서 재현 —
                         // 세션 시작 시 미리 로딩해두고 미션 다 풀 때까지(몇 분) 방치했다가 씀) 신선도를 잰다.
const AD_STALE_MS = 3 * 60 * 1000; // 3분 넘게 방치됐으면 재생 안 하고 새로 로딩
const _adWaiters = {}; // adId -> 로딩 결과를 기다리는 resolve 함수 배열
const _adRealKey = {}; // adId -> 네이티브가 preparedAds에 실제로 저장한 키.
                        // isTesting:true인데 기기가 AdMob "테스트기기"로 등록 안 돼있으면 플러그인이
                        // 우리가 넘긴 adId를 구글 테스트용 ID로 몰래 바꿔서 로드함(AdViewIdHelper.getFinalAdId,
                        // @capacitor-community/admob AdRewardExecutor.java) — onRewardedVideoAdLoaded가
                        // 돌려주는 adUnitId는 그 바뀐 값이라 우리가 원래 요청한 adId와 다를 수 있음.
                        // show() 호출 땐 반드시 이 실제 키를 써야 preparedAds에서 찾아짐(2026-08-31 발견 —
                        // 이거 없이 원래 adId로 show()를 부르면 네이티브가 못 찾고 실패함).
let _adLoadQueue  = []; // 순차 로딩 대기열 — FailedToLoad엔 adId가 안 실려있어서(플러그인 스펙)
                         // 동시에 여러 개를 prepare하면 실패한 게 어느 건지 구분이 안 됨. 그래서 한 번에 하나씩만.
let _adLoadingId  = null; // 지금 로딩 중인adId(우리 쪽 키) — 순차처리라 항상 한 개뿐이라서 이걸로 이벤트를 매칭한다
let _adShowingId  = null; // 지금 화면에 떠있는 adId(우리 쪽 키)
let _adShowSettle = null; // 현재 show() 호출의 resolve — Reward/Dismissed/FailedToShow가 채운다
let _adListenersReady = false;

// 광고 준비 상태를 앱 실행 동안 페이지 사이에서 이어받는다(sessionStorage — 앱이 종료되면 같이 사라져 네이티브 캐시와 같이 간다).
// 이유: 페이지를 열 때마다 광고 3개를 새로 prepare하면 광고 하나당 WebContent 프로세스(약 90MB)가 생겨 쌓여서
//   iOS에서 5분 만에 29개·3.2GB가 되었고 먹통·앱 종료로 이어짐(2026-11-03 크래시 로그). 그래서 이미 받아둔 광고는 이어받고, 막 시작한 로딩은 다시 시작하지 않는다.
const AD_STATE_KEY = 'ad_state_v1';
const AD_PRELOAD_GAP_MS = 25 * 1000;   // 마지막 로딩 시작 후 이 시간 안에는 다른 페이지가 다시 prepare하지 않음
function _adStateRead() {
  try { return JSON.parse(sessionStorage.getItem(AD_STATE_KEY)) || {}; } catch (_) { return {}; }
}
function _adStateWrite(st) {
  try { sessionStorage.setItem(AD_STATE_KEY, JSON.stringify(st)); } catch (_) {}
}
function _adStatePersistReady() {   // 지금 페이지의 준비된 광고를 저장
  const st = _adStateRead();
  st.ready = {};
  Object.keys(_adReady).forEach(id => {
    if (_adReady[id]) st.ready[id] = { real: _adRealKey[id] || id, at: _adLoadedAt[id] || Date.now() };
  });
  _adStateWrite(st);
}
function _adStateRestoreReady() {   // 앞 페이지가 받아둔 신선한 광고를 이어받음
  const ready = _adStateRead().ready || {};
  Object.keys(ready).forEach(id => {
    const r = ready[id];
    if (!r || Date.now() - (r.at || 0) > AD_STALE_MS || _adReady[id]) return;
    _adReady[id] = true; _adRealKey[id] = r.real || id; _adLoadedAt[id] = r.at;
  });
}

function _adFlushWaiters(adId, ok) {
  (_adWaiters[adId] || []).forEach(fn => fn(ok));
  delete _adWaiters[adId];
}
function _adPumpLoadQueue() {
  if (_adLoadingId || !_adLoadQueue.length) return;
  const AdMob = window.Capacitor?.Plugins?.AdMob;
  if (!AdMob) { _adLoadQueue = []; return; }
  _adLoadingId = _adLoadQueue.shift();
  AdMob.prepareRewardVideoAd({ adId: _adLoadingId, isTesting: _adIsTesting() }).catch(() => {});
  // 성공/실패는 Loaded/FailedToLoad 리스너가 처리 — 여기선 큐만 소비
}
// 특정 adId 하나를 백그라운드로 미리 로딩 대기열에 넣는다(이미 준비됐거나 대기 중이면 무시).
function _preloadOne(adId) {
  if (!adId || _adReady[adId] || _adLoadingId === adId || _adLoadQueue.includes(adId)) return;
  _adLoadQueue.push(adId);
  _adPumpLoadQueue();
}
// Pro는 광고가 아예 안 뜬다(2배 자동적용·피크 무제한·승급 재도전 무제한) — 광고 관련
// 로딩/재생/버튼 노출을 판단하는 단일 지점. 각 호출부가 getPlan()을 따로 검사하지 않도록 여기로 모음.
function isAdFreeUser() { return getPlan() === 'pro'; }

// 로그인 세션 시작(AdMob.initialize 성공 직후) 시점에 활성화된 placement 전부 미리 로딩.
function _preloadAllRewardedAds() {
  if (isAdFreeUser()) return; // Pro는 광고를 쓸 일이 없으므로 트래픽·메모리 낭비 방지
  _adRegisterListeners();
  const ids = [];
  if (MS_AD_ENABLED) ids.push(AD_UNIT_IDS.mission_reward, AD_UNIT_IDS.persona_promo_retry);
  if (PEAK_AD_ENABLED) ids.push(AD_UNIT_IDS.peak_recharge);
  if (!ids.some(id => !_adReady[id])) return;                 // 전부 앞 페이지가 받아둠
  const st = _adStateRead();
  if (st.at && Date.now() - st.at < AD_PRELOAD_GAP_MS) return; // 다른 페이지가 방금 로딩을 시작함
  st.at = Date.now();
  _adStateWrite(st);
  ids.forEach(_preloadOne);
}

// 전역 1회만 등록 — 여러 페이지/여러 호출에서 중복 등록되지 않도록 플래그로 막는다.
function _adRegisterListeners() {
  const AdMob = window.Capacitor?.Plugins?.AdMob;
  if (!AdMob || _adListenersReady) return;
  _adListenersReady = true;
  _adStateRestoreReady();

  AdMob.addListener('onRewardedVideoAdLoaded', info => {
    // 순차 로딩이라 지금 로딩 중이던 요청은 항상 _adLoadingId 하나뿐 — 이걸로 매칭한다.
    // info.adUnitId는 테스트ID로 바뀌었을 수 있어서(위 _adRealKey 주석 참고) 매칭 키로 쓰면 안 됨 —
    // 그걸로 매칭하려다 대기열 자체가 영영 멈추는 버그가 있었음(2026-08-31).
    const id = _adLoadingId;
    _adLoadingId = null;
    if (id) {
      _adRealKey[id] = info?.adUnitId || id; // show()에서 이 실제 키로 호출해야 함
      _adReady[id] = true;
      _adLoadedAt[id] = Date.now();
      _adStatePersistReady();
      _adFlushWaiters(id, true);
    }
    _adPumpLoadQueue();
  });
  AdMob.addListener('onRewardedVideoAdFailedToLoad', error => {
    if (AD_DEBUG_ALERTS) console.warn('[AdMob] 로딩 실패:', error);
    const id = _adLoadingId;
    _adLoadingId = null;
    if (id) _adFlushWaiters(id, false);
    _adPumpLoadQueue();
  });
  AdMob.addListener('onRewardedVideoAdReward', () => {
    // 진짜 보상 획득 시점 — 광고화면은 아직 떠있을 수 있으니 다음 로딩은 여기서 걸지 않는다.
    if (_adShowSettle) { _adShowSettle(true); _adShowSettle = null; }
  });
  AdMob.addListener('onRewardedVideoAdDismissed', () => {
    // 광고화면이 실제로 닫힌 시점 — 다음 광고 재적재는 반드시 여기서만.
    if (_adShowSettle) { _adShowSettle(false); _adShowSettle = null; } // 보상 이벤트 없이 닫혔으면(중도이탈) 실패
    const id = _adShowingId; _adShowingId = null;
    if (id) { _adReady[id] = false; _preloadOne(id); }
  });
  AdMob.addListener('onRewardedVideoAdFailedToShow', error => {
    if (AD_DEBUG_ALERTS) console.warn('[AdMob] 재생 실패:', error);
    if (_adShowSettle) { _adShowSettle(false); _adShowSettle = null; }
    const id = _adShowingId; _adShowingId = null;
    if (id) { _adReady[id] = false; _preloadOne(id); }
  });
}

// 로딩 완료까지 대기(이미 로딩돼있으면 즉시 true). timeoutMs 지나도 안 끝나면 실패 처리 —
// 예전엔 이 대기 자체가 없어서 로딩이 하염없이 안 끝나면 버튼이 그냥 멈춰있었음.
function _adWaitForLoad(adId, timeoutMs = 15000) {
  if (_adReady[adId]) return Promise.resolve(true);
  return new Promise(resolve => {
    let settled = false;
    const done = ok => { if (settled) return; settled = true; resolve(ok); };
    (_adWaiters[adId] = _adWaiters[adId] || []).push(done);
    _preloadOne(adId);
    setTimeout(() => done(false), timeoutMs);
  });
}

// 리워드 광고 재생 → 끝까지 봐서 보상 획득 시에만 true.
async function _showRewardedAd(adId, debugTag) {
  // Pro 안전망 — 호출부가 버튼을 숨기는 게 1차 방어이고, 여기가 최종 방어선.
  // (Pro 전환 직후 이미 열려있던 화면의 옛 버튼이 눌리는 경우 등)
  if (isAdFreeUser()) return false;
  const AdMob = window.Capacitor?.Plugins?.AdMob;
  if (!AdMob) { if (AD_DEBUG_ALERTS) console.warn('[AdMob] ' + debugTag + ': Capacitor.Plugins.AdMob 없음'); return false; }
  _adRegisterListeners();

  // 로딩된 지 너무 오래된(3분+) 광고는 재생가능 상태여도 버리고 새로 로딩 — 방치된 광고는
  // 화면전환은 되는데 소재가 검은화면만 나오는 경우가 있음(위 _adLoadedAt 주석 참고)
  if (_adReady[adId] && Date.now() - (_adLoadedAt[adId] || 0) > AD_STALE_MS) {
    _adReady[adId] = false;
  }

  if (!_adReady[adId]) {
    const ok = await _adWaitForLoad(adId);
    if (!ok) { console.warn('[AdMob] ' + debugTag + ': 로딩 실패/타임아웃'); return false; }
  }
  _adReady[adId] = false; // 소비
  _adStatePersistReady();  // 다른 페이지가 이미 쓴 광고를 준비됨으로 착각하지 않게
  _adShowingId = adId;
  const result = new Promise(resolve => { _adShowSettle = resolve; });
  try {
    // 네이티브 preparedAds는 실제 로드된 키(_adRealKey)로 저장돼있어서 우리 쪽 adId를 그대로
    // 넘기면 못 찾는 경우가 있음(위 _adRealKey 선언부 주석 참고) — 반드시 실제 키로 호출.
    await AdMob.showRewardVideoAd({ adId: _adRealKey[adId] || adId });
  } catch (e) {
    // 정상 흐름은 위 이벤트 리스너들이 처리 — 여기 catch는 이벤트 자체가 안 온 예외상황 대비
    console.warn('[AdMob] ' + debugTag + ' show 실패:', e);
    if (_adShowSettle) { _adShowSettle(false); _adShowSettle = null; }
    _adShowingId = null;
  }
  return result;
}

// 리워드 광고 재생 → 끝까지 봐서 보상 획득 시에만 true
async function _playPeakRechargeAd() {
  if (!PEAK_AD_ENABLED) { if (AD_DEBUG_ALERTS) console.warn('[AdMob] PEAK_AD_ENABLED=false라 광고 안 켜짐'); return false; }
  return _showRewardedAd(AD_UNIT_IDS.peak_recharge, 'peak');
}
// 광고 시청 보상 지급 — RPC 우선, 로컬 폴백은 "비로그인/dev"일 때만 성공으로 친다.
// 로그인은 됐는데 RPC가 진짜 실패한 경우(함수 미배포, 네트워크 등)까지 로컬로 조용히
// "성공"인 척하면 화면엔 +3 보였다가 다음 진짜 서버 조회 때 원상복구되는 유령잔액 버그가
// 남는다(2026-08-31 실기기에서 재현됨) — 그 경우는 명확히 실패로 반환한다.
// 반환값: true(정상 반영) / false(진짜 실패 — 호출부가 에러 안내를 띄워야 함)
async function _peakGrantByAd() {
  const { token, userId } = getStoredAuth();
  const r = await _peakRpc('grant_peak_ad');
  if (r && r.ok) {
    _peakState = { ..._peakState, balance: r.balance, peakbox_count: r.peakbox_count, loaded: true };
    renderPeakBadge();
    return true;
  }
  if (!token || !userId) { // 비로그인/dev — 로컬 시뮬레이션은 정상 동작이므로 성공 처리
    const local = _localPeakGet();
    _localPeakSet(local.balance + PEAK_AD_RECHARGE_AMOUNT, local.peakbox_count);
    _peakState = { ..._peakState, balance: (_peakState.balance || 0) + PEAK_AD_RECHARGE_AMOUNT, loaded: true };
    renderPeakBadge();
    return true;
  }
  console.warn('[Peak] grant_peak_ad RPC 실패(로그인 상태) — 잔액 미반영');
  return false;
}

// 리하모니 화성학 피크 환급(정답 5개마다 +1) — consumePeak의 짝.
// 정답이 쌓일 때마다 서버를 부르지 않는다: 화면 숫자만 올리고(잔액 + 대기분) 대기분을 localStorage에 쌓아 두었다가,
// 훈련을 나가거나 클리어할 때 flushPendingRefund가 서버 refund_peak RPC로 한 번에 반영한다. 앱이 꺼져도 대기분이 남아 다음 로드 때 보낸다.
const _PEAK_REFUND_PENDING_KEY = 'chorditor_peak_refund_pending';
let _peakRefundFlushing = false;
let _peakRefundInflight = null;   // 전송 중인 환급 — 잔액 조회(_peakFetch)가 끝나길 기다림

function _peakRefundPending() {
  let n = 0;
  try { n = parseInt(localStorage.getItem(_PEAK_REFUND_PENDING_KEY), 10); } catch (_) {}
  return n > 0 ? n : 0;
}

function _peakRefundPendingSet(n) {
  try { localStorage.setItem(_PEAK_REFUND_PENDING_KEY, String(Math.max(0, n))); } catch (_) {}
}

// 보낸 환급 묶음 {id, n, source} — 보내기 전에 저장하고 답을 받으면 지움. 답을 못 받으면(화면 이동·끊김) 같은 번호로 다시 보내
// 서버가 한 번만 반영(refund_peak_once). 묶음의 n개는 대기분에 들어 있지만 처리됐을 수 있어 퀴즈에서 쓰지 않음
const _PEAK_REFUND_BATCH_KEY = 'chorditor_peak_refund_batch';
function _peakRefundBatch() {
  try { const o = JSON.parse(localStorage.getItem(_PEAK_REFUND_BATCH_KEY) || 'null'); return o && o.id && o.n > 0 ? o : null; } catch (_) { return null; }
}
function _peakRefundBatchSet(o) {
  try { if (o) localStorage.setItem(_PEAK_REFUND_BATCH_KEY, JSON.stringify(o)); else localStorage.removeItem(_PEAK_REFUND_BATCH_KEY); } catch (_) {}
}

// 환급 대기분 추가 + 화면 숫자 즉시 반영. Pro는 소모가 없으니 환급도 없음(false)
function addPendingRefund(amount) {
  if (getPlan() === 'pro') return false;
  _peakRefundPendingSet(_peakRefundPending() + amount);
  renderPeakBadge();
  return true;
}

// 서버(또는 DEV/비로그인 로컬)에 묶음만큼 반영. 잔액 상태만 갱신하고 화면은 호출부가 그림(대기분 차감 전에 그리면 숫자가 두 번 보임).
// true = 반영됨 / false = 반영 안 됨(로그인 상태 RPC 실패 — _peakGrantByAd와 같은 이유로 로컬 성공 처리하지 않음, 대기분을 남겨 다음에 다시 보냄)
async function _sendPeakRefund(batch, source) {
  const amount = batch.n;
  if (APP_VERSION.includes('_dev')) { // DEV 빌드는 소모를 안 하므로 서버·로컬 저장 없이 화면 잔액만 올림(환급 연출 확인용)
    _peakState = { ..._peakState, balance: (_peakState.balance || 0) + amount, loaded: true };
    return true;
  }
  const { token, userId } = getStoredAuth();
  const r = await _peakRpc('refund_peak_once', { p_id: batch.id, p_amount: amount });
  if (r && r.ok) {
    _peakState = { ..._peakState, balance: r.balance, peakbox_count: r.peakbox_count, loaded: true };
    // amount = 서버가 실제로 준 수(환급 한도에 걸리면 requested보다 작음). 이미 반영된 묶음(duplicate)은 다시 기록하지 않음
    if (!r.duplicate) analytics.track('peak_refunded', { amount: r.amount, requested: amount, balance_after: r.balance, training_type: source });
    return true;
  }
  if (!token || !userId) { // 비로그인 — consumePeak의 로컬 폴백과 짝
    const local = _localPeakGet();
    _localPeakSet(local.balance + amount, local.peakbox_count);
    _peakState = { ..._peakState, balance: (_peakState.balance || 0) + amount, loaded: true };
    analytics.track('peak_refunded', { amount, balance_after: _peakState.balance, training_type: source });
    return true;
  }
  console.warn('[Peak] refund_peak_once RPC 실패(로그인 상태) — 대기분·묶음 유지, 다음에 같은 번호로 다시 전송');
  return false;
}

// 대기분 서버 전송(멱등) — 나가기·클리어·이탈(pagehide/백그라운드)·다음 로드에서 호출. 전송 중 중복 호출은 무시, 성공한 만큼만 대기분에서 뺌
async function flushPendingRefund(source) {
  const n = _peakRefundPending();
  if (!n || _peakRefundFlushing) return;
  if (getPlan() === 'pro') { _peakRefundPendingSet(0); _peakRefundBatchSet(null); renderPeakBadge(); return; } // 무료였다가 Pro가 된 경우 — 환급 불필요
  _peakRefundFlushing = true;
  _peakRefundInflight = (async () => {
    try {
      let batch = _peakRefundBatch();   // 답을 못 받은 묶음이 있으면 그것부터(같은 번호)
      if (!batch) { batch = { id: _newRequestId(), n, source }; _peakRefundBatchSet(batch); }
      if (await _sendPeakRefund(batch, batch.source || source)) {
        _peakRefundPendingSet(_peakRefundPending() - batch.n);
        _peakRefundBatchSet(null);
      }
    } finally {
      _peakRefundFlushing = false;
      _peakRefundInflight = null;
    }
  })();
  await _peakRefundInflight;
  renderPeakBadge();
}

// ── 오디오 깨우기·복귀 처리 (앱 전체 공용) ──
// iOS WebKit은 백그라운드에서 돌아온 뒤 ① resume()·Tone.start() 응답이 영영 오지 않거나 ② 상태는 'running'인데 소리가 안 나는 경우가 있다.
// ① 깨우기를 기다리는 곳은 이 함수로 3초까지만 기다린다(못 깨워도 재생 흐름은 계속 진행 — 버튼이 먹통이 되지 않게).
const AUDIO_WAKE_TIMEOUT_MS = 3000;
function withAudioWakeTimeout(promise) {
  return Promise.race([
    Promise.resolve(promise).catch(() => {}),
    new Promise(res => setTimeout(res, AUDIO_WAKE_TIMEOUT_MS)),
  ]);
}
// ② 화면에 돌아오면 상태값을 믿지 않고 멈췄다가 0.25초 뒤 다시 켠다(외부에 보고된 우회법). iOS(앱·사파리)에서만 — 안드로이드는 보고된 문제가 없어 건드리지 않는다.
//   대상: 페이지에서 만든 오디오 장치 전부(만드는 곳에서 registerAudioContext로 등록) + Tone 컨텍스트.
//   이미 멈춤 상태인 장치는 강의 일시정지처럼 일부러 멈춘 것이라 건드리지 않는다(단, 이 처리가 멈춘 채 화면이 다시 숨겨진 장치는 다음 복귀 때 이어서 켠다).
const _audioCtxs = new Set();
function registerAudioContext(ctx) { if (ctx) _audioCtxs.add(ctx); return ctx; }
const _AUDIO_REVIVE_DELAY_MS = 250;
const _audioSuspendedByRevive = new Set();
let _audioReviveTimer = null;
function _isIOSDevice() {
  if (_isIOSNative()) return true;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);   // iPadOS 사파리는 Mac으로 표시됨
}
// 무음 스위치: iOS는 웹 오디오를 '주변음'으로 다뤄 무음 스위치를 켜면 앱 소리가 전부 꺼진다. '재생'으로 바꿔 볼륨 버튼으로만 조절되게 한다.
//  대신 다른 앱에서 듣던 음악은 우리 소리가 나면 멈춘다(2026-12-17 사용자 결정, 네이티브 mixWithOthers 대신 웹 설정 선택). audioSession이 없는 환경은 그대로 둔다.
try { if (navigator.audioSession && _isIOSDevice()) navigator.audioSession.type = 'playback'; } catch (e) {}
function _reviveAudioOnReturn() {
  if (document.hidden || _audioReviveTimer || !_isIOSDevice()) return;   // iOS는 복귀 때 visibilitychange·pageshow가 연달아 와서 진행 중이면 한 번만
  const ctxs = new Set(_audioCtxs);
  try { if (typeof Tone !== 'undefined') ctxs.add(Tone.getContext().rawContext); } catch (e) {}
  const targets = [...ctxs].filter(c => c && c.state !== 'closed' && (c.state !== 'suspended' || _audioSuspendedByRevive.has(c)));
  if (!targets.length) return;
  targets.forEach(c => { _audioSuspendedByRevive.add(c); try { c.suspend().catch(() => {}); } catch (e) {} });
  _audioReviveTimer = setTimeout(() => {
    _audioReviveTimer = null;
    if (document.hidden) return;   // 그사이 다시 나감 — 다음 복귀 때 이어서 켠다
    targets.forEach(c => {
      _audioSuspendedByRevive.delete(c);
      if (c.state !== 'closed') { try { c.resume().catch(() => {}); } catch (e) {} }
    });
  }, _AUDIO_REVIVE_DELAY_MS);
}
document.addEventListener('visibilitychange', _reviveAudioOnReturn);
window.addEventListener('pageshow', _reviveAudioOnReturn);

// 효과음 프리로드 캐시 — 매번 new Audio()의 디스크 로드·디코드 지연 제거.
// 프리로드 안 하면 첫 재생이 100ms+ 늦어 화면전환(페이지 이동)과 레이스로 소리가 잘림.
// ⛔ 안드로이드 WebView는 HTMLAudioElement.volume 설정을 무시한다(하드웨어 볼륨만 적용).
//    → 효과음을 <audio>로 재생하면 설정>사운드 슬라이더가 전혀 안 먹힘(기타음만 조절되는 것처럼 보임).
//    그래서 효과음도 기타음과 동일하게 WebAudio(GainNode) 경로로 재생한다. <audio>는 폴백용.
const _sfxCache = {};
let   _sfxCtx     = null;
const _sfxBuffers = {};
let _sfxPageAt = 0;   // 마지막으로 모달 열림음(page.mp3)이 난 시각
let _sfxLastAt = 0;   // 마지막으로 효과음/악기 소리가 시작된 시각(performance.now) — 공용 상호작용 효과음의 중복 방지용
function _getSfxCtx() {
  if (_sfxCtx) return _sfxCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { _sfxCtx = registerAudioContext(new AC()); } catch (e) { _sfxCtx = null; }
  return _sfxCtx;
}
document.addEventListener('pointerdown', () => { try { if (_sfxCtx && _sfxCtx.state !== 'running') _sfxCtx.resume(); } catch (e) {} }, { capture: true, passive: true });  // 오래 켜둔 뒤 효과음 무음 방지
function _preloadSfx(src) {
  const ctx = _getSfxCtx();
  if (ctx) {
    if (!_sfxBuffers[src] && !_sfxBuffers['_loading_' + src]) {
      _sfxBuffers['_loading_' + src] = true;
      fetch('sound/' + src)
        .then(r => r.arrayBuffer())
        .then(buf => new Promise((res, rej) => ctx.decodeAudioData(buf, res, rej)))
        .then(b => { _sfxBuffers[src] = b; })
        .catch(() => {});
    }
    return null;   // WebAudio 경로가 있으면 <audio>는 만들지 않는다 — 페이지마다 8개씩 만들면 iOS mediaplaybackd에 플레이어가 쌓여(5분에 26개) 먹통·앱 종료로 이어짐(2026-11-03 로그)
  }
  return _sfxAudio(src);
}
// <audio> 폴백 — WebAudio가 없거나 아직 디코드 전일 때만, 쓰는 시점에 하나씩 만든다
function _sfxAudio(src) {
  let a = _sfxCache[src];
  if (!a) { a = new Audio('sound/' + src); a.preload = 'auto'; try { a.load(); } catch (e) {} _sfxCache[src] = a; }
  return a;
}
// 재생. 프리로드된 객체 재사용(currentTime=0으로 재시작) → play() 즉시 시작.
// play() 프로미스 반환 → 호출측이 재생 실패/시작을 감지해 후속 처리(페이지 이동 등) 가능.
// 실제 오디오 게인(진폭). localStorage 'sfx_volume'은 슬라이더 raw값(0~1)이고
// 청각은 로그 스케일이라 raw 그대로 쓰면 중간에서 별로 안 줄어듦 → raw² 지각 곡선 적용.
function _getSfxMasterVolume() {
  const v = parseFloat(localStorage.getItem('sfx_volume'));
  if (isNaN(v)) return 1;
  const raw = Math.max(0, Math.min(1, v));
  return raw * raw;
}
function _playSfx(src, vol) {
  _sfxLastAt = performance.now();
  if (src === 'page.mp3') _sfxPageAt = _sfxLastAt;
  const gain = ((vol == null) ? 1 : vol) * _getSfxMasterVolume();
  // 1순위: WebAudio — 안드로이드 포함 전 플랫폼에서 음량 조절이 실제로 먹는 유일한 경로
  const ctx = _getSfxCtx();
  const buf = _sfxBuffers[src];
  if (ctx && buf) {
    try {
      if (ctx.state !== 'running') ctx.resume();   // suspended뿐 아니라 iOS interrupted도 깨움
      const s = ctx.createBufferSource();
      s.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = gain;
      s.connect(g); g.connect(ctx.destination);
      s.start();
      return Promise.resolve();
    } catch (e) {}
  }
  // 폴백: 디코드 전이거나 WebAudio 미지원 — <audio>(안드로이드는 volume 무시될 수 있음)
  try {
    const a = _sfxAudio(src);
    a.volume = gain;
    a.currentTime = 0;
    const p = a.play();
    return (p && p.catch) ? p.catch(() => {}) : Promise.resolve();
  } catch (e) { return Promise.resolve(); }
}
// 버튼 탭 효과음 — 1.3.0 폐기(조작감 개선 미미). 더 나은 사운드 확보 시 재활성화.
// ── 키 선택기(1줄 가로스크롤) 공용 — scale-level.html / progression-detail.html ──
// key-selector 가로스크롤 — 마우스 드래그로도 스크롤 가능하게(터치는 브라우저 기본 제공).
// 드래그 발생 시 key-btn의 pointerup(키 선택)은 억제(capture 단계에서 stopPropagation).
function initKeySelectorDragScroll(el) {
  let isDown = false;
  let dragged = false;
  let startX = 0;
  let startScroll = 0;

  el.addEventListener('pointerdown', (e) => {
    isDown = true;
    dragged = false;
    startX = e.clientX;
    startScroll = el.scrollLeft;
    el.classList.add('is-dragging');
  });
  el.addEventListener('pointermove', (e) => {
    if (!isDown) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 3) dragged = true;
    el.scrollLeft = startScroll - dx;
  });
  const endDrag = () => {
    isDown = false;
    el.classList.remove('is-dragging');
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointerleave', endDrag);
  el.addEventListener('pointercancel', endDrag);
  // 드래그였으면 key-btn 클릭(키 선택) 무효화
  el.addEventListener('pointerup', (e) => {
    if (dragged) e.stopPropagation();
  }, true);
}

// key-selector 가장자리 흐림 — 더 스크롤할 수 있는 쪽에만 .fade-l/.fade-r (481px~에서만 CSS가 mask로 표시)
function initKeySelectorFade(el) {
  const update = () => {
    el.classList.toggle('fade-l', el.scrollLeft > 1);
    el.classList.toggle('fade-r', el.scrollLeft < el.scrollWidth - el.clientWidth - 1);
  };
  el.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

function _playTap() { return Promise.resolve(); }

// 주요 CTA 버튼(브랜드컬러 적용 버튼) 공용 클릭 효과음 — chord-name-quiz.js
// level-action-btn--primary에서 쓰던 pop.mp3를 토큰화, 동일 CTA군 전체에 적용
// 핸들러가 "pop 내고 모달 열기"를 하는 경우, 모달 열림음(page)이 나면 pop은 건너뛴다 — 한 틱(4ms) 미뤄서 판단
function _playConfirmSfx() {
  const t = performance.now();
  setTimeout(() => { if (_sfxPageAt >= t - 5) return; _playSfx('pop.mp3'); }, 0);
  return Promise.resolve();
}

// ═══ 상호작용 효과음 — 앱 전체 공용(이벤트 위임) ═══
// 예전엔 화면마다 핸들러에 _playConfirmSfx()를 일일이 넣어서, 빠뜨린 화면은 무음이었다(_playTap은 1.3.0에서 꺼짐).
// 이제 탭한 요소를 종류로 판별해 한 곳에서 낸다. 새 화면은 표준 컴포넌트(.cd-btn 등)를 쓰면 아무것도 안 해도 소리가 난다.
//   pop    버튼·칩·토글·눌리는 카드·화면 이동(독 탭, 뒤로가기, 링크) 전부 — 기본값
//   cancel 취소·닫기(.cd-btn--gray, 닫기 X, .test-back-btn …)
//   page   모달·시트·오버레이가 열릴 때(탭 소리가 아니라 열림 감지로 자동 — 아래 MutationObserver)
// 예외: 요소나 조상에 data-sfx="none"(자기 소리를 따로 내는 요소) 또는 "pop|cancel|page"(종류 지정).
// 핸들러가 이미 효과음/악기 소리를 냈으면 겹치지 않게 건너뛴다(_sfxMarkPlayed). 스크롤·드래그(이동 10px↑, 0.6초↑)는 탭이 아니라 무시.
function _sfxMarkPlayed() { _sfxLastAt = performance.now(); }
const _SFX_TAPPABLE = 'button, a[href], [role="button"], [onclick], [onpointerup], .icon-btn, .cd-btn, .sel-btn, .cd-dockbar-item, .cd-cardlist-item, label';
// 자기 소리가 따로 있거나 소리를 내면 안 되는 요소(퀴즈 보기 카드·문제 카드, 지판 음, 캔버스, 슬라이더)
const _SFX_EXCLUDE = '[data-sfx="none"], .ms-quiz-choice-card, .ms-quiz-question-card, .fb-note, .fb-full-neck, .fb-viewport, canvas, input, select, textarea';
function _sfxKind(el) {
  const forced = el.closest('[data-sfx]');
  if (forced) return forced.getAttribute('data-sfx');
  if (el.closest(_SFX_EXCLUDE)) return 'none';
  if (el.closest('.cd-btn--brand, .cd-btn--blue, .cd-btn--red, .cd-btn--peak')) return 'pop';
  const icon = el.closest('.icon-btn');
  if (icon && icon.querySelector('.lucide-x, .ph-x, [data-lucide="x"]')) return 'cancel';
  if (el.closest('.cd-btn--gray, .cd-modal-close, .test-back-btn, .combo-v2-skip-cancel')) return 'cancel';
  return 'pop';
}
function _sfxTarget(start) {
  for (let el = start, i = 0; el && el !== document.body && i < 6; el = el.parentElement, i++) {
    if (el.matches && el.matches(_SFX_TAPPABLE)) return el;
    if (getComputedStyle(el).cursor === 'pointer') return el;   // 표준 클래스가 없는 눌리는 요소(div 카드 등)
  }
  return null;
}
(function _initInteractionSfx() {
  let down = null;
  document.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  }, { capture: true, passive: true });
  document.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !down) return;
    const d = down; down = null;
    const now = performance.now();
    if (now - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
    const el = _sfxTarget(e.target);
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[inert]')) return;
    const kind = _sfxKind(el);
    if (!kind || kind === 'none') return;
    // 핸들러(이 이벤트의 다음 순서)가 직접 소리를 냈는지 한 틱 기다려 확인 — 냈으면 겹치지 않게 건너뜀
    setTimeout(() => {
      if (_sfxLastAt >= d.t - 5) return;
      _playSfx(kind + '.mp3');
    }, 40);
  }, { capture: true, passive: true });

  // 모달·시트·오버레이가 열릴 때 page.mp3 — class에 overlay/modal/sheet가 든 요소가 hidden을 잃거나 --open/--show를 얻는 순간.
  // 유저가 방금(1.2초 안) 조작한 경우만(페이지 진입 때 자동으로 뜨는 안내는 소리 없음). 다른 효과음이 이미 났으면(보상음 등) 겹치지 않게 건너뜀.
  let lastTapAt = 0;
  document.addEventListener('pointerdown', () => { lastTapAt = performance.now(); }, { capture: true, passive: true });
  const MODAL_RE = /overlay|modal|sheet/;
  const MODAL_SKIP = /onboarding-overlay|ob-overlay|ms-dbg|combo-v2|loading|save-check|ms-promo-timeout/;
  let lastModalAt = 0;
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target;
      if (!el || el.nodeType !== 1) continue;
      const cls = typeof el.className === 'string' ? el.className : '';
      if (!MODAL_RE.test(cls) || MODAL_SKIP.test(cls)) continue;
      const old = r.oldValue || '';
      let opened = false;
      if (r.attributeName === 'hidden') {
        opened = r.oldValue !== null && !el.hasAttribute('hidden');
      } else {
        const oldSet = new Set(old.split(/\s+/));
        if (oldSet.has('hidden') && !el.classList.contains('hidden')) opened = true;
        else for (const c of el.classList) { if (/--(open|show)$/.test(c) && !oldSet.has(c)) { opened = true; break; } }
      }
      if (!opened) continue;
      const now = performance.now();
      if (now - lastTapAt > 1200 || now - lastModalAt < 350 || now - _sfxLastAt < 150) continue;   // 같은 모달의 겹침 신호(overlay + 안쪽 시트)도 350ms 안에선 한 번만
      lastModalAt = now;
      _playSfx('page.mp3');
    }
  });
  mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'], attributeOldValue: true });
})();

// 출석 랜덤상자 보상: 2~10 랜덤, 기댓값 3 (최빈값 2). SQL claim_daily_attendance()와 동일 가중치.
const ATTENDANCE_REWARD_WEIGHTS = [5000, 2500, 1250, 625, 313, 156, 78, 39, 39]; // 값 2~10, 합 10000
function _rollAttendanceReward() {
  let roll = Math.random() * 10000;
  for (let i = 0; i < ATTENDANCE_REWARD_WEIGHTS.length; i++) {
    roll -= ATTENDANCE_REWARD_WEIGHTS[i];
    if (roll < 0) return i + 2;
  }
  return 10;
}
// 푸시 딥링크 콜드 스타트: 온보딩(스플래시)에서 피크 잔액을 미리 받아 sessionStorage에 넘겨 두면(peakPreloadSave),
// 목적지 페이지가 첫 렌더부터 실제 값으로 시작한다 — 기본값(PEAK_CAP)으로 그렸다가 응답 후 바뀌어 보이는 것을 막는다.
// 한 번만 쓰고(읽자마자 삭제), 같은 계정이고 60초 안에 받은 값일 때만 인정. 이후 refreshPeakState()가 평소처럼 최신값으로 맞춘다.
const PEAK_PRELOAD_KEY = '_peak_preload';
function _peakPreloadTake() {
  try {
    const raw = sessionStorage.getItem(PEAK_PRELOAD_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PEAK_PRELOAD_KEY);
    const o = JSON.parse(raw), uid = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY))?.user?.id;
    if (!uid || o.uid !== uid || Date.now() - o.t > 60000 || typeof o.balance !== 'number') return null;
    return { balance: o.balance, peakbox_count: o.peakbox_count || 0, loaded: true };
  } catch (_) { return null; }
}
// 마지막으로 받은 피크·상자 값(계정별, 2026-11-26) — 페이지를 열 때마다 기본값 30으로 그렸다가 서버 응답 뒤 바뀌어 보이던 깜빡임 방지.
// 서버(또는 로컬 폴백) 값을 받아 그릴 때마다 저장하고, 다음 페이지는 이 값으로 먼저 그린 뒤 refreshPeakState()가 최신값으로 맞춘다.
const PEAK_LAST_KEY = 'chorditor_peak_last';
function _peakLastTake() {
  try {
    const o = JSON.parse(localStorage.getItem(PEAK_LAST_KEY) || 'null'), uid = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY))?.user?.id;
    if (!o || !uid || o.uid !== uid || typeof o.balance !== 'number') return null;
    return { balance: o.balance, peakbox_count: o.peakbox_count || 0, loaded: false };   // loaded=false: 아직 이번 페이지에서 서버 확인 전
  } catch (_) { return null; }
}
function _peakLastSave() {
  if (!_peakState.loaded || typeof _peakState.balance !== 'number') return;   // 기본값·저장값(확인 전)은 저장하지 않음
  try {
    const uid = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY))?.user?.id;
    if (uid) localStorage.setItem(PEAK_LAST_KEY, JSON.stringify({ uid, balance: _peakState.balance, peakbox_count: _peakState.peakbox_count || 0 }));
  } catch (_) {}
}
let _peakState = _peakPreloadTake() || _peakLastTake() || { balance: PEAK_CAP, peakbox_count: 0, loaded: false };
// 피크 잔액을 서버에서 받아 다음 페이지용 스냅샷으로 저장(화면 렌더·환급 전송 같은 부수 효과 없음)
async function peakPreloadSave() {
  try {
    const uid = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY))?.user?.id;
    const r = uid && await _peakRpc('get_peak_state');
    if (!r) return;
    sessionStorage.setItem(PEAK_PRELOAD_KEY, JSON.stringify({ uid, balance: r.balance, peakbox_count: r.peakbox_count, t: Date.now() }));
  } catch (_) {}
}

function _peakAuth() {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (!parsed?.access_token || !parsed?.user?.id) return null;
    return { accessToken: parsed.access_token };
  } catch (_) { return null; }
}

// 세션 토큰 리프레시 (만료/401 시). 성공 시 새 access_token, 실패 시 null.
// 여러 요청이 동시에 갱신을 부르면 같은 refresh_token으로 여러 번 보내게 되므로, 진행 중인 갱신이 있으면 그 결과를 같이 기다린다.
let _refreshInflight = null;
function _peakRefreshToken() {
  if (!_refreshInflight) {
    _refreshInflight = _peakRefreshTokenOnce().finally(() => { _refreshInflight = null; });
  }
  return _refreshInflight;
}

// 직접 fetch하는 곳(노트 업로드·복원, 출석 조회, 푸시 토큰, 온보딩 저장)용 세션 — 네이티브 앱은 자동 갱신이 꺼져 있어
// 앱을 1시간 넘게 켜 두면 만료된 토큰을 그대로 보내 401로 조용히 실패했다. 만료 1분 전이면 먼저 갱신한다.
// 웹은 supabase-js가 직접 갱신하므로 여기서 갱신하지 않는다(따로 갱신하면 supabase-js가 가진 refresh_token이 무효가 됨).
function _readAuthSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY) || 'null');
    return (s?.access_token && s?.user?.id) ? s : null;
  } catch (_) { return null; }
}
async function _freshSession() {
  const s = _readAuthSession();
  if (!s) return null;
  const now = Math.floor(Date.now() / 1000);
  if (window.Capacitor?.isNativePlatform() && s.expires_at && s.expires_at - 60 <= now) {
    await _peakRefreshToken();
    return _readAuthSession() || s;
  }
  return s;
}

async function _peakRefreshTokenOnce() {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored);
    if (!session?.refresh_token) return null;
    const rr = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (!rr.ok) return null;
    const refreshed = await rr.json();
    if (!refreshed.access_token) return null;
    return saveSessionToStorage(refreshed).access_token;
  } catch (_) { return null; }
}

async function _peakRpc(fnName, body, opts) {
  const auth = _peakAuth();
  if (!auth) return null;

  // 만료된 토큰이면 호출 전에 미리 리프레시
  let token = auth.accessToken;
  try {
    const session = JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY));
    const now = Math.floor(Date.now() / 1000);
    if (session?.expires_at && session.expires_at <= now) {
      const fresh = await _peakRefreshToken();
      if (fresh) token = fresh;
    }
  } catch (_) {}

  const call = async (tk) => {
    return fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON,
        'Authorization': `Bearer ${tk}`,
      },
      body: JSON.stringify(body || {}),
    });
  };

  try {
    let resp = await call(token);
    // 401 = 토큰 만료/무효 → 리프레시 후 1회 재시도
    if (resp.status === 401) {
      const fresh = await _peakRefreshToken();
      if (fresh) resp = await call(fresh);
      else return null;
    }
    if (!resp.ok) return null;
    // void 반환 RPC(delete_own_account)는 성공해도 본문이 비어 있거나 'null'이다 — 본문을 읽으면 null(=실패)로 오판한다
    // (빈 본문은 예전에 고쳤지만 'null' 본문은 여전히 실패로 판정했음). 응답 상태(resp.ok)만으로 성공을 판정한다.
    if (opts && opts.voidOk) return true;
    return await resp.json();
  } catch (_) { return null; }
}

// ── DB 미감지(dev) 폴백: localStorage로만 시뮬레이션. RPC가 null 반환할 때만 사용 ──
const _PEAK_FALLBACK_KEY    = 'chorditor_peak_fallback';
const _PEAKBOX_FALLBACK_KEY = 'chorditor_peakbox_fallback';

function _localPeakGet() {
  let bal = parseInt(localStorage.getItem(_PEAK_FALLBACK_KEY), 10);
  if (isNaN(bal)) bal = PEAK_CAP;
  let box = parseInt(localStorage.getItem(_PEAKBOX_FALLBACK_KEY), 10);
  if (isNaN(box)) box = 0;
  return { balance: bal, peakbox_count: box };
}

function _localPeakSet(balance, peakbox_count) {
  localStorage.setItem(_PEAK_FALLBACK_KEY, String(Math.max(0, balance)));
  localStorage.setItem(_PEAKBOX_FALLBACK_KEY, String(Math.max(0, peakbox_count)));
}

// 서버에서 피크를 받아 _peakState에 반영 — 조회는 이 함수 한 곳(화면은 부른 쪽이 그림). 받은 값을 돌려주고, 못 받으면 null.
//  · 답을 못 받은 환급 묶음이 있으면 먼저 다시 보냄(서버엔 이미 반영됐을 수 있어 대기분까지 더하면 많게 보임)
//  · 환급 전송 중이면 끝난 뒤에 조회(서버엔 반영됐는데 대기분을 아직 안 지워 두 번 더해 보이는 것 방지)
//  · 기다리는 사이 다른 코드가 _peakState를 바꿨으면(객체가 달라짐: 소모·환급·상자 등) 늦게 온 값은 반영하지 않음
//  · 로그인 상태에서 실패하면 지금 값 유지(기본값·기기값으로 바꾸지 않음). 비로그인만 기기 저장값 사용
async function _peakFetch() {
  if (_peakRefundInflight) await _peakRefundInflight.catch(() => {});
  else if (_peakRefundBatch()) await flushPendingRefund('chord_combo').catch(() => {});
  const before = _peakState;
  let r = await _peakRpc('get_peak_state');
  if (!r) {
    if (getStoredAuth().token) return null;
    const local = _localPeakGet();   // dev 폴백: 실제 타이머가 없어 남은 개수 × 30분으로 근사
    r = { balance: local.balance, peakbox_count: local.peakbox_count, seconds_to_full: Math.max(0, PEAK_CAP - local.balance) * 30 * 60 };
  }
  if (_peakState === before) _peakState = { balance: r.balance, peakbox_count: r.peakbox_count, loaded: true };
  return r;
}

async function refreshPeakState() {
  await _peakFetch();
  renderPeakBadge();
  renderPeakboxBadge();
  if (typeof _comboV2InQuiz === 'undefined' || !_comboV2InQuiz) flushPendingRefund('chord_combo');   // 앱이 꺼져서 못 보낸 환급 대기분(훈련 중엔 나갈 때 보냄)
  return _peakState;
}

// 탑바 피크 칸 다시 받기(1.5.3) — 앱이 살아 있는 채로 피크충전 푸시를 눌렀거나, 60초 넘게 뒤에 있다가 돌아왔을 때.
// 받는 동안 숫자 자리에 스피너(충전 전 옛 숫자를 보여 주지 않음). 기존 refreshPeakState는 그대로 두고 따로 둔다:
//  - 받는 중엔 renderPeakBadge/renderPeakboxBadge가 숫자를 쓰지 않음(_peakBadgeLoading) → 끝나면 한 번 그림
//  - 조회·늦은 응답·실패 처리는 _peakFetch
//  - 5초 안에 답이 없으면 스피너를 끝내고 지금 값(늦게 온 답은 도착하면 반영)
//  - 받는 중엔 피크 칸 누르기 막음(상자 모달이 옛 상자 수로 열리지 않게), Pro는 아무것도 안 함
const PEAK_RELOAD_WAIT_MS = 5000;
let _peakBadgeLoading = false;
let _peakBadgeReloadP = null;
function _peakBadgeReload() {
  if (getPlan() === 'pro') return Promise.resolve();
  if (_peakBadgeReloadP) return _peakBadgeReloadP;
  _peakBadgeReloadP = (async () => {
    const els = Array.from(document.querySelectorAll('#currency-peak-count, #currency-peakbox-count'));
    _peakBadgeLoading = true;
    els.forEach(el => {
      el.style.minWidth = el.offsetWidth + 'px';   // 숫자 폭 그대로 — 알약 폭 출렁임 방지(inline span엔 min-width가 안 먹어 inline-flex로)
      el.style.display = 'inline-flex';
      el.style.justifyContent = 'center';
      el.innerHTML = '<span class="onboarding-spinner peak-badge-spinner"></span>';
      const item = el.closest('.currency-item');
      if (item) item.style.pointerEvents = 'none';
    });
    try {
      const fetching = _peakFetch().then(r => { if (r) { renderPeakBadge(); renderPeakboxBadge(); } });   // 늦게 오면 여기서 그림
      await Promise.race([fetching, new Promise(res => setTimeout(res, PEAK_RELOAD_WAIT_MS))]);
    } catch (_) {
    } finally {
      _peakBadgeLoading = false;
      els.forEach(el => {
        el.style.minWidth = '';
        el.style.display = '';
        el.style.justifyContent = '';
        const item = el.closest('.currency-item');
        if (item) item.style.pointerEvents = '';
      });
      renderPeakBadge();
      renderPeakboxBadge();
      _peakBadgeReloadP = null;
    }
    if (typeof _comboV2InQuiz === 'undefined' || !_comboV2InQuiz) flushPendingRefund('chord_combo');   // refreshPeakState와 같은 환급 대기분 처리
  })();
  return _peakBadgeReloadP;
}
// ── 앱 복귀(공용) ─────────────────────────────────────────────
// "앱이 돌아왔다"를 여기서 한 번만 알아낸다. 화면 값이 낡는 곳은 onAppReturn으로 등록 — 인자 { awayMs: 나가 있던 시간, dayChanged: 그사이 KST 날짜가 바뀜 }.
//  복귀 때 visibilitychange·pageshow가 겹쳐 와서, 나갈 때 남긴 기록을 먼저 지운 쪽만 실행한다. 얼마나 나가 있어야 갱신할지는 등록한 쪽이 정한다.
const _returnFns = [];
let _away = null;   // 나가 있는 동안만 { at, day }
function onAppReturn(fn) { _returnFns.push(fn); }
function _runAppReturn() {
  if (document.hidden || !_away) return;
  const away = _away;
  _away = null;
  const info = { awayMs: Date.now() - away.at, dayChanged: _kstToday() !== away.day };
  _returnFns.forEach(fn => { try { fn(info); } catch (e) { console.error('복귀 처리 실패:', e); } });   // 하나가 실패해도 나머지는 실행
  document.documentElement.classList.remove('is-away');   // 갱신(스피너 등)을 시작한 뒤에 가림 해제
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    _away = { at: Date.now(), day: _kstToday() };
    document.documentElement.classList.add('is-away');   // 낡으면 안 되는 값은 나가는 순간 가림(무엇을 가릴지는 style.css) — 돌아온 첫 화면에 옛 값이 안 보이게
  } else _runAppReturn();
});
window.addEventListener('pageshow', _runAppReturn);

// 60초 넘게 뒤에 있다가 돌아오면 피크 다시 받기(그사이 시간 충전·푸시 충전이 반영되게)
onAppReturn(({ awayMs }) => { if (awayMs > 60000 && getStoredAuth().token) _peakBadgeReload(); });

function renderPeakBadge() {
  if (_peakBadgeLoading) return;   // 다시 받는 중 — 스피너 유지(끝나면 _peakBadgeReload가 그림)
  _peakLastSave();
  document.querySelectorAll('#currency-peak-count').forEach(el => {
    el.textContent = getPlan() === 'pro' ? '∞' : `${_peakState.balance + _peakRefundPending()}/${PEAK_CAP}`;   // 환급 대기분(아직 서버에 안 보낸 것)도 미리 보여 줌
  });
}

// 훈련 콘텐츠 진입/재생 시 피크 소모(DB, 서버가 회복 반영 후 판정). 부족하면 false.
// RPC가 null(비로그인/DB 미감지=dev)이면 localStorage 폴백으로 동작.
// source: 어떤 훈련에서 소모를 시도했는지('quiz'/'chord_combo'/'scale'/'progression'/'strum') —
// 피크부족→완충모달 경유 페이월(peak_buffer)의 properties.training_type으로 이어짐.
async function consumePeak(cost, source) {
  if (APP_VERSION.includes('_dev')) return true; // DEV 빌드: 피크 소모 무시(개발 중 확인용). 출시 때 _dev 접미어를 떼면 자동으로 정상 소모
  if (getPlan() === 'pro') return true; // Pro: 피크 무제한 — 소모 없음
  const r = await _peakRpc('consume_peak', { p_cost: cost });
  if (r) {
    _peakState = { balance: r.balance, peakbox_count: r.peakbox_count, loaded: true };
    renderPeakBadge();
    if (!r.ok) {
      analytics.track('peak_insufficient', { cost, balance: r.balance, training_type: source });
      _openPeakInsufficientFunnel(source);
      return false;
    }
    analytics.track('peak_consumed', { cost, balance_after: r.balance, training_type: source });
    return true;
  }

  // 로그인 상태에서 서버 차감이 실패(네트워크 등)하면 기기 잔액에서 몰래 빼지 않는다 —
  // 서버엔 안 빠져서 공짜로 쓰게 되고, 화면 잔액도 서버와 어긋난다(유령 잔액). 시작을 막고 안내만 한다.
  if (getStoredAuth().token) {
    analytics.track('peak_consume_failed', { cost, training_type: source });
    dmToast('연결을 확인한 뒤 다시 시도해 주세요');
    return false;
  }

  const local = _localPeakGet();
  if (local.balance < cost) {
    _peakState = { balance: local.balance, peakbox_count: local.peakbox_count, loaded: true };
    renderPeakBadge();
    analytics.track('peak_insufficient', { cost, balance: local.balance, training_type: source });
    _openPeakInsufficientFunnel(source);
    return false;
  }
  const newBal = local.balance - cost;
  _localPeakSet(newBal, local.peakbox_count);
  _peakState = { balance: newBal, peakbox_count: local.peakbox_count, loaded: true };
  renderPeakBadge();
  analytics.track('peak_consumed', { cost, balance_after: newBal, training_type: source });
  return true;
}

// ── 여정 퀴즈 — 답할 때 피크 소모(2026-11-27 사용자 지정) ──
// 부족 안내(완충 모달)는 퀴즈 화면이 "보이는 피크 수(잔액 + 환급 대기분) 0 + 아직 안 낸 문제로 가는 버튼"일 때만 띄운다.
// 그래서 이 함수는 어떤 경우에도 모달을 띄우지 않는다(완주·오답풀이 화면 위에 부족 모달이 뜨던 버그 방지).
//  ⓪ 서버 잔액이 모자라고 답을 못 받은 환급 묶음이 있으면 그것부터 다시 보냄
//  ① 환급 대기분(보낸 묶음은 빼고)이 있으면 거기서 먼저 뺀다(서버 호출 없음) → "서버 잔액 = 보이는 수 − 대기분"이 유지돼 서버 차감이 거절될 일이 없다
//  ② 대기분이 없을 때만 서버에서 차감. 보이는 숫자는 응답을 기다리지 않고 바로 1 내린다(다음 버튼 판정이 늘 화면 숫자와 같게)
//  ③ 그래도 서버가 거절하면(다른 기기에서 써서 어긋남) 모달 없이 진행하고 기록만 남긴다
async function consumePeakInQuiz(cost, source) {
  if (getPlan() === 'pro') return true;
  if ((_peakState.balance || 0) < cost && _peakRefundBatch()) await (_peakRefundInflight || flushPendingRefund(source)).catch(() => {});
  const batch = _peakRefundBatch();
  if (_peakRefundPending() - (batch ? batch.n : 0) >= cost) {   // 보낸 묶음은 건드리지 않음(답을 받으면 대기분에서 통째로 빠짐)
    _peakRefundPendingSet(_peakRefundPending() - cost);
    renderPeakBadge();
    analytics.track('peak_consumed', { cost, from_pending: true, balance_after: _peakState.balance + _peakRefundPending(), training_type: source });
    return true;
  }
  _peakState = { ..._peakState, balance: (_peakState.balance || 0) - cost };   // 화면 숫자 먼저(서버 응답이 오면 그 값으로 덮음)
  renderPeakBadge();
  if (APP_VERSION.includes('_dev')) return true;   // DEV 빌드: 서버·로컬 잔액은 그대로 두고 화면 숫자만(consumePeak의 DEV 규칙과 같음)
  const r = await _peakRpc('consume_peak', { p_cost: cost });
  if (r) {
    _peakState = { balance: r.balance, peakbox_count: r.peakbox_count, loaded: true };
    renderPeakBadge();
    analytics.track(r.ok ? 'peak_consumed' : 'peak_consume_desync', { cost, balance_after: r.balance, training_type: source });
    return !!r.ok;
  }
  if (getStoredAuth().token) {   // 로그인 상태 서버 실패(네트워크 등) — 기기 잔액에서 몰래 빼지 않음(consumePeak와 같은 이유). 모달·토스트 없이 기록만
    analytics.track('peak_consume_failed', { cost, training_type: source });
    return false;
  }
  const local = _localPeakGet();   // 비로그인 — 기기 잔액
  const newBal = Math.max(0, local.balance - cost);
  _localPeakSet(newBal, local.peakbox_count);
  _peakState = { balance: newBal, peakbox_count: local.peakbox_count, loaded: true };
  renderPeakBadge();
  analytics.track(local.balance >= cost ? 'peak_consumed' : 'peak_consume_desync', { cost, balance_after: newBal, training_type: source });
  return local.balance >= cost;
}

// ── 여정 퀴즈 피크 환급(2026-12-22 사용자 확정 — 환급·부스트 실험 종료) ──
//  문제를 풀 때 1개 소모(전 유저 같음). 정답 5개마다 돌려주는 수는 환급할 때마다 뽑음: 80% = 4개, 20% = 3개.
//  퀴즈 1회 분량을 한 번에 뽑아 qz.refunds에 두고 이어 풀기 기록(SESS_FIELDS)에 저장 — 껐다 켜도 같은 값
const JNY_REFUND_EVERY = 5;          // 정답 이만큼마다 환급(노드·키트의 QZ_REFUND_EVERY와 같은 값)
const JNY_REFUND_HIGH_RATE = 0.8;    // 4개를 돌려받을 확률
function jnyQuizRefunds(qz) {
  if (!Array.isArray(qz.refunds)) qz.refunds = Array.from({ length: Math.floor(qz.qs.length / JNY_REFUND_EVERY) }, () => (Math.random() < JNY_REFUND_HIGH_RATE ? 4 : 3));
  return qz.refunds;
}
function jnyQuizRefundAt(qz, k) { return jnyQuizRefunds(qz)[k] || 0; }   // k번째(0부터) 환급 개수
function jnyQuizNetCost(qz) { return Math.max(0, qz.qs.length - jnyQuizRefunds(qz).reduce((a, b) => a + b, 0)); }   // 퀴즈 1회 최종 순소모
// 서버 get_or_start_boost 응답 처리 — 학습 부스트 시각 저장. 홈(journey.js jnyFetchBoost)과 퀴즈 화면(journey-lesson.js)에서 부름
//  홈을 거치지 않고 퀴즈 화면에서 먼저 받은 경우에도 퀴즈가 부스트 여부를 알 수 있게(2026-12-01 학습 부스트 무료화).
//  신규 가입 판단(시작 − 가입 < 24시간)에 가입 시각을 씀(없으면 '0')
//  sentAt = 요청을 보낸 시각. 답이 JNY_SKEW_MAX_RTT_MS 넘게 걸렸으면 시각 차는 저장하지 않음(앱이 뒤에 있다가 늦게 받으면 그 시간만큼 틀어짐)
const JNY_SKEW_MAX_RTT_MS = 10000;
function jnyApplyBoostResult(r, sentAt) {
  if (!r || !r.ok) return;
  try {
    if (r.end) localStorage.setItem(JNY_BOOST_END_LS, String(r.end));
    if (typeof r.start === 'number') localStorage.setItem(JNY_BOOST_SRV_START_LS, String(r.start));
    if (typeof r.start === 'number' && r.end) localStorage.setItem('chorditor_boost_days', String(Math.max(1, Math.round((r.end - r.start) / 86400000))));   // 부스트 길이(일)
    if (typeof r.now === 'number' && Date.now() - sentAt <= JNY_SKEW_MAX_RTT_MS) localStorage.setItem(JNY_SKEW_LS, String(r.now - Date.now()));
    localStorage.setItem(JNY_BOOST_SIGNUP_LS, String(typeof r.signup_at === 'number' ? r.signup_at : 0));
    const uid = getStoredAuth().userId;
    if (uid) localStorage.setItem(JNY_BOOST_UID_LS, uid);       // 위 값들의 주인 계정 — 한 기기에서 계정을 바꾸면 새 응답 전까지 쓰지 않음(jnyBoostMine)
  } catch (_) {}
}
// 여정 퀴즈 시작·이탈 이벤트(이어 풀기율·중도 포기율). 공용 퀴즈 코드와 노드 파일이 같은 속성으로 남김
function jnyQuizTrack(name, nodeId, qz, extra) {
  if (typeof analytics === 'undefined' || !qz) return;
  analytics.track(name, Object.assign({
    node_id: nodeId, quiz_k: qz.star, phase: qz.phase, idx: qz.idx, done: qz.done,
    total: qz.qs ? qz.qs.length : null, wrong: qz.wrong ? qz.wrong.length : 0, refund_total: qz.qs ? jnyQuizRefunds(qz).reduce((a, b) => a + b, 0) : null,
    boost: jnyQuizBoost(qz),   // 이 퀴즈가 부스트(무료) 퀴즈인가 — 시작 때 정한 값(2026-12-01). 분석에서 무료·유료 퀴즈를 나눔
    course_kind: new URLSearchParams(location.search).get('course'),
    extra: jnyExtraPage(),   // 추가 노드(다른 여정 내용)에서 푼 퀴즈인가 — 여정 구조 개편 2026-12-17
  }, extra || {}));
}
// 퀴즈 화면 진입 때 — 홈을 거치지 않고 들어온 경우에도 서버 값으로 맞춤(dev·비로그인은 건너뜀)
async function jnyRefreshQuizRefund() {
  if (APP_VERSION.includes('_dev')) return;
  const sentAt = Date.now();
  try { jnyApplyBoostResult(await _peakRpc('get_or_start_boost'), sentAt); } catch (_) {}
}

// ── 학습 부스트 = 여정 무료(2026-12-01 사용자 지정) ──
//  부스트(1일·7일) 동안 여정은 Pro와 같은 동작: 퀴즈 피크 소모 없음 · 환급 없음 · 단계별 6시간 대기 없음(journey.js jnyOpenAt). 상자 노드는 그대로 받음.
//  종료 시각은 서버 값(jnyApplyBoostResult가 저장). dev 빌드(서버 없음)는 이 기기에서 처음 본 시각 + 7일.
//  홈(journey.js)과 퀴즈 화면(journey-quiz-kit.js·노드 파일)이 같이 쓰므로 여기 둔다.
const JNY_BOOST_END_LS = 'chorditor_boost_end';           // 서버 종료 시각(ms)
const JNY_BOOST_SRV_START_LS = 'chorditor_boost_srv_start'; // 서버 시작 시각(ms)
const JNY_BOOST_SIGNUP_LS = 'chorditor_boost_signup';      // 가입 시각(ms) — '0' = 알 수 없음/기존 배정 없음
const JNY_BOOST_DEV_START_LS = 'chorditor_boost_start';    // dev 전용: 기기 기준 시작 시각
const JNY_SKEW_LS = 'jnyClockSkew';                         // 서버 시각 − 기기 시각(ms) — journey.js JNY_SKEW_KEY와 같은 키
const JNY_BOOST_UID_LS = 'chorditor_boost_uid';           // 위 값들을 받은 계정 id(1.5.0이 저장한 옛 값엔 없음)
const JNY_BOOST_FREE_SINCE_LS = 'chorditor_boost_free_since';   // 이 기기에서 부스트 무료화 버전(1.5.1~)을 처음 연 시각 — 시작 안내 대상 판정(journey.js jnyBoostIntroDue)
const JNY_BOOST_DEV_MS = 7 * 24 * 60 * 60 * 1000;
try { if (!localStorage.getItem(JNY_BOOST_FREE_SINCE_LS)) localStorage.setItem(JNY_BOOST_FREE_SINCE_LS, String(Date.now())); } catch (_) {}   // 모든 페이지가 shared.js를 먼저 불러오므로 첫 실행 때 한 번 찍힘(가입·부스트 시작보다 먼저)
// 저장된 부스트 값이 지금 로그인한 계정 것인가 — 주인 기록이 없으면(1.5.0이 저장한 옛 값) 그 기기의 계정 것으로 봄, 다른 계정이면 아님
function jnyBoostMine() {
  try {
    const owner = localStorage.getItem(JNY_BOOST_UID_LS);
    if (!owner) return true;
    return owner === getStoredAuth().userId;
  } catch (_) { return false; }
}
function jnyBoostEnd() {   // 서버 종료 시각(ms). 모르면(또는 다른 계정 값이면) 0
  if (!jnyBoostMine()) return 0;
  try { return parseInt(localStorage.getItem(JNY_BOOST_END_LS) || '0', 10) || 0; } catch (_) { return 0; }
}
function jnyBoostKnown() {   // 이 계정에 부스트 기록이 있는가(서버 값을 받았거나 dev)
  return APP_VERSION.includes('_dev') || jnyBoostEnd() > 0;
}
function jnyBoostLeft() {   // 남은 시간(ms). 모르면 0
  if (APP_VERSION.includes('_dev')) {
    let start = 0;
    try { start = parseInt(localStorage.getItem(JNY_BOOST_DEV_START_LS) || '0', 10); } catch (_) {}
    if (!start) { start = Date.now(); try { localStorage.setItem(JNY_BOOST_DEV_START_LS, String(start)); } catch (_) {} }
    return start + JNY_BOOST_DEV_MS - Date.now();
  }
  const end = jnyBoostEnd();
  let skew = 0;
  try { skew = parseInt(localStorage.getItem(JNY_SKEW_LS) || '0', 10) || 0; } catch (_) {}
  return end ? end - (Date.now() + skew) : 0;
}
function jnyBoostOn() { return jnyBoostLeft() > 0; }
function jnyBoostDays() {   // 1 또는 7
  let d = 7;
  try { d = parseInt(localStorage.getItem('chorditor_boost_days') || '7', 10); } catch (_) {}
  return d === 1 ? 1 : 7;
}
// 퀴즈 세션의 부스트 여부 — 퀴즈를 시작하는 순간 정하고, 그 퀴즈가 끝날 때까지(이어 풀기 포함) 바꾸지 않는다.
//  부스트 중에 시작한 퀴즈는 도중에 만료돼도 끝까지 무료(손실 감수, 사용자 지정 2026-12-01). qz.boost는 이어 풀기 저장 필드(SESS_FIELDS)에 들어감.
//  qz.boost 미정(undefined)일 때:
//   · 이미 피크를 낸 문제가 있음(부스트 무료화 전 버전에서 시작한 세션) → false(원래대로 소모·환급)
//   · 지금 부스트 중 → true로 확정
//   · 부스트 기록이 있고 끝났음 → false로 확정
//   · 부스트 기록을 아직 모름(서버 첫 응답 전) → 확정하지 않고 false(응답이 오면 다음 문제부터 판정)
function jnyQuizBoost(qz) {
  if (!qz) return false;
  if (qz.boost === true || qz.boost === false) return qz.boost;
  if (qz.paid && Object.keys(qz.paid).length) { qz.boost = false; return false; }
  if (jnyBoostOn()) { qz.boost = true; return true; }
  if (jnyBoostKnown()) qz.boost = false;
  return false;
}

// ── 여정 퀴즈 이어 풀기 저장(2026-11-27 사용자 지정) — 기기(localStorage)에만, 계정마다 따로 ──
// 어떤 경로로 나가든 저장하고, 마지막으로 답한 때(at)부터 24시간이 지나면 버린다(학습이 끊긴 것으로 봄).
// 화면에 들어오기만 하고 답하지 않으면 at이 그대로라 기한이 늘지 않는다. at이 없는 옛 저장분도 버린다.
const JNY_QUIZ_SESS_TTL_MS = 24 * 60 * 60 * 1000;
// 1.5.3: 과정별로 따로(공통 노드를 두 과정에서 각각 풀 수 있으므로) — jnyQuizSess:<계정>:<과정>:<노드>
function _jnyQuizSessKey(nodeId) { return 'jnyQuizSess:' + (getStoredAuth().userId || 'guest') + ':' + jnyRecKind() + ':' + nodeId; }   // 추가 노드는 기록 공간이 따로(jnyRecKind)
function jnyQuizSessWrite(nodeId, o) {
  try { localStorage.setItem(_jnyQuizSessKey(nodeId), JSON.stringify(o)); } catch (_) {}
}
function jnyQuizSessRead(nodeId) {
  try { localStorage.removeItem('jnyQuizSess:' + nodeId); localStorage.removeItem('jnyQuizSess'); } catch (_) {}   // 계정 구분 전 옛 열쇠(기한 정보 없음) 정리 — 'jnyQuizSess'는 노드 1(fretboard-reading)의 옛 열쇠
  try {   // 과정 구분 전(1.5.2) 열쇠 jnyQuizSess:<계정>:<노드> — 업데이트 순간 풀던 퀴즈를 잃지 않게 지금 과정으로 한 번 옮김(별 단계가 안 맞으면 sessLoad가 버림)
    const oldKey = 'jnyQuizSess:' + (getStoredAuth().userId || 'guest') + ':' + nodeId, old = localStorage.getItem(oldKey);
    if (old !== null) { if (localStorage.getItem(_jnyQuizSessKey(nodeId)) === null) localStorage.setItem(_jnyQuizSessKey(nodeId), old); localStorage.removeItem(oldKey); }
  } catch (_) {}
  try {
    const o = JSON.parse(localStorage.getItem(_jnyQuizSessKey(nodeId)) || 'null');
    if (!o) return null;
    if (!(o.at > 0) || Date.now() - o.at > JNY_QUIZ_SESS_TTL_MS) { jnyQuizSessRemove(nodeId); return null; }
    return o;
  } catch (_) { return null; }
}
function jnyQuizSessRemove(nodeId) {
  try { localStorage.removeItem(_jnyQuizSessKey(nodeId)); } catch (_) {}
}

// ── 챌린지 완주 횟수(2026-12-23) ──
//  기기 기록 = jnyChal:<계정>:<여정> { srv: 서버에 있는 횟수, pend: [{ id, at }] 아직 서버 답을 못 받은 완주, news: 지도에서 아직 안 보여 준 증가의 직전 횟수 }.
//  보이는 횟수 = srv + pend. 완주마다 고유 번호를 붙여 같은 완주를 다시 보내도 서버가 한 번만 센다. 서버 답을 받은 뒤에만 pend에서 뺀다.
//  서버 = sync_journey_challenge(p_items [{ id, course, at }]) → { ok, counts: { comping, soloing } }. 함수가 아직 없으면 pend에 남아 있다가 생긴 뒤 올라감
const JNY_CHAL_SEND_MAX = 100;
function _jnyChalKey(course, uid) { return 'jnyChal:' + (uid || getStoredAuth().userId || 'guest') + ':' + course; }
function _jnyChalRead(key) {
  const o = _jnyMap(key);
  return { srv: Math.max(0, Number(o.srv) || 0), pend: Array.isArray(o.pend) ? o.pend : [], news: typeof o.news === 'number' ? o.news : null };
}
function jnyChalCount(course) { const o = _jnyChalRead(_jnyChalKey(course)); return o.srv + o.pend.length; }
function _newRequestId() {   // 서버가 같은 요청을 알아보는 번호(환급 묶음·챌린지 완주)
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}
// 완주 1번 기록 → 새 횟수. 서버 전송은 기다리지 않음(화면을 떠나면 다음에 다시 보냄)
function jnyChalAdd(course) {
  const key = _jnyChalKey(course), o = _jnyChalRead(key), before = o.srv + o.pend.length;
  o.pend.push({ id: _newRequestId(), at: jnyNow() });
  if (o.news === null) o.news = before;
  _jnySetMap(key, o);
  jnyChalSync();
  return before + 1;
}
// 지도 연출용 — 보여 줄 증가가 있으면 직전 횟수(없으면 null). take = 보여 줬으니 지움
function jnyChalNews(course, take) {
  const key = _jnyChalKey(course), o = _jnyChalRead(key), prev = o.news;
  if (take && prev !== null) { o.news = null; _jnySetMap(key, o); }
  return prev;
}
// 서버와 맞춤 → 보이는 횟수가 바뀌었으면 true. 보낼 것도 없고 챌린지가 아직 안 열렸으면(여정 미완료) 요청하지 않음
let _jnyChalSyncing = null;
function jnyChalSync() {
  if (_jnyChalSyncing) return _jnyChalSyncing;
  _jnyChalSyncing = _jnyChalSyncRun().catch(() => false).finally(() => { _jnyChalSyncing = null; });
  return _jnyChalSyncing;
}
async function _jnyChalSyncRun() {
  const uid = getStoredAuth().userId;
  if (jnyDev() || !uid || typeof _peakRpc !== 'function') return false;
  const items = [];
  let open = false;
  JNY_KINDS.forEach(function (course) {
    _jnyChalRead(_jnyChalKey(course, uid)).pend.forEach(function (x) { if (items.length < JNY_CHAL_SEND_MAX) items.push({ id: x.id, course: course, at: x.at }); });
    const c = jnyCourseView(course).progressCount();
    if (c.all > 0 && c.done >= c.all) open = true;
  });
  if (!items.length && !open) return false;
  const r = await _peakRpc('sync_journey_challenge', { p_items: items });
  if (!r || !r.ok || !r.counts) return false;
  const sent = {};
  items.forEach(function (x) { sent[x.id] = true; });
  let changed = false;
  JNY_KINDS.forEach(function (course) {
    const key = _jnyChalKey(course, uid), o = _jnyChalRead(key), before = o.srv + o.pend.length;   // 답을 기다리는 사이 늘었을 수 있어 다시 읽음
    o.srv = Math.max(0, Number(r.counts[course]) || 0);
    o.pend = o.pend.filter(function (x) { return !sent[x.id]; });
    if (o.srv + o.pend.length !== before) changed = true;
    _jnySetMap(key, o);
  });
  return changed;
}

// ── 여정 반복 연습(2026-12-23) — 지도 카드와 연습 화면(journey-lessons/practice.js)이 같은 조건을 씀 ──
//  node = 이 노드를 마치면 카드가 열림. parts = 화면 안에서 고르는 것마다의 조건 노드.
//  추가 학습에서 node를 마친 유저(다른 여정 내용을 배움)는 parts 전부 열림 — 예: 솔로 유저의 작은 별은 코드를 이미 다 배워 세 키 모두
//  JNY_PRACTICE_ON = 기능 전체 스위치. 1.5.3은 꺼 둠(다듬은 뒤 출시, 사용자 확정 2026-12-23) — 지도 카드도 연습 화면도 안 보임. 켜면 그대로 돌아옴
const JNY_PRACTICE_ON = false;
const JNY_PRACTICES = {
  star:  { node: 'little-star', parts: { A: 'little-star', G: 'cg-chords', C: 'f-chord' } },
  songs: { node: 'waltz-68', parts: {} },
  penta: { node: 'pentatonic-g', parts: { G: 'pentatonic-g', C: 'pentatonic-c', A: 'pentatonic-a', E: 'pentatonic-e', D: 'pentatonic-d' } },
  'penta-rhythm': { node: 'penta-rhythm', parts: {} },
  chroma: { node: 'tab-chromatic', parts: {} },
  'chroma-rhythm': { node: 'chromatic-rhythm', parts: {} },
};
function jnyPracticeOpen(id, course) {
  const P = JNY_PRACTICES[id];
  if (!JNY_PRACTICE_ON || !P || (course !== 'comping' && course !== 'soloing')) return null;
  const done = function (view, nodeId) { const i = view.list.findIndex(function (x) { return x.id === nodeId; }); return i >= 0 && view.unitDone(i); };
  const main = jnyCourseView(course), extra = jnyCourseView((course === 'comping' ? 'soloing' : 'comping') + JNY_EXTRA_SUFFIX);
  const viaExtra = done(extra, P.node), all = jnyDev();
  const parts = {};
  Object.keys(P.parts).forEach(function (k) { parts[k] = all || viaExtra || done(main, P.parts[k]); });
  return { open: all || viaExtra || done(main, P.node), parts: parts };
}

// ── 여정 코스 노드 목록 + 진행 기록 과정별 분리(1.5.3 버그픽스, 2026-12-17) ──
//  문제: 두 과정의 공통 노드가 진행 기록(노드 id 하나)을 같이 써서, 한 과정에서 깬 공통 노드가 다른 과정 지도에서 도착 전부터 완료로 보이고
//  그 다음 노드가 순서를 건너뛰어 열렸음(리뷰 2026-12-15). 해결(사용자 확정):
//   ① 진행 기록(퀴즈 단계·설명 들음·완료 시각·피크 해제)을 과정별 열쇠로 — jnyStars:comping / jnyStars:soloing …
//   ② (여정 구조 개편 2026-12-17, 사용자 확정) 유저는 여정 1개로 고정 — 공통 노드도 여정마다 따로 처음부터. 다른 여정 진행을 옮기지 않는다
//      (예전 ② "공통 노드 도착 자동 완료"는 없앰 — 같은 노드라도 여정마다 강의·퀴즈가 달라 배우지 않은 내용이 완료로 넘어갔음)
//   ③ 옛 기록(1.5.2까지의 jnyStars 등)은 업데이트 때 한 번만 나눠 담음(jnyMigrateLegacy) — 옛 열쇠는 지우지 않음
//  목록: id = 노드 강의 파일 이름이자 진행 기록 열쇠. 강의 페이지(journey-lesson.html)도 쓰도록 journey.js에서 여기로 옮김
const JNY_COURSES = {
  comping: [
    { title: '기타 지판 읽기', id: 'fretboard-reading' },
    { title: '음이름과 메이저스케일', id: 'note-names' },
    { title: '첫 코드 잡아보기', id: 'chord-first' },
    { title: '스트로크 기초', id: 'stroke-basics' },
    { title: '작은 별 연주하기', id: 'little-star' },
    { title: 'C,G코드 학습하기', id: 'cg-chords' },
    { title: '마이너 코드 학습하기', id: 'minor-chords' },
    { title: '약식 F코드 잡기', id: 'f-chord' },
    { title: '주법 확장하기', id: 'strum-expand' },
    { title: '왈츠리듬과 6/8리듬', id: 'waltz-68' },
    { title: '머니코드와 칼립소주법', id: 'money-calypso' },
    { title: '트라이어드 코드', id: 'triads' },
    { title: '다이어토닉 코드의 이해', id: 'diatonic' },
    { title: '도미넌트7 코드', id: 'dominant7' },
    { title: '펜타토닉 스케일 G폼', id: 'pentatonic-g' },   // D15~D19는 강의 파일 하나(journey-lessons/pentatonic-forms.js)를 같이 씀 — id는 진행 기록 열쇠
    { title: '펜타토닉 스케일 C폼', id: 'pentatonic-c' },
    { title: '펜타토닉 스케일 A폼', id: 'pentatonic-a' },
    { title: '펜타토닉 스케일 E폼', id: 'pentatonic-e' },
    { title: '펜타토닉 스케일 D폼', id: 'pentatonic-d' },
    { title: '기타 필수 스킬', id: 'guitar-skills' },   // D20 해머링·풀링오프·슬라이드(journey-lessons/guitar-techniques.js)
    { title: '펜타토닉 대각 연결', id: 'pentatonic-diagonal' },   // D21 마지막 노드 — 대각 패턴 두 가지 + 여정 전체 복습(journey-lessons/pentatonic-diagonal.js)
  ],
  // 솔로연주 비기너(언박싱 솔로잉, 2026-11-23 — docs/solo-beginner-curriculum.md). 공통 노드는 코드반주와 같은 파일·같은 id(진행 기록은 과정별 열쇠로 따로)
  soloing: [
    { title: '기타 지판 읽기', id: 'fretboard-reading' },
    { title: '음이름과 메이저스케일', id: 'note-names' },
    { title: 'TAB악보와 크로메틱', id: 'tab-chromatic' },
    { title: '기초 리듬 훈련', id: 'rhythm-basics' },
    { title: '펜타토닉 스케일 G폼', id: 'pentatonic-g' },
    { title: '펜타토닉 스케일 C폼', id: 'pentatonic-c' },
    { title: '펜타토닉 스케일 A폼', id: 'pentatonic-a' },
    { title: '펜타토닉 스케일 E폼', id: 'pentatonic-e' },
    { title: '펜타토닉 스케일 D폼', id: 'pentatonic-d' },
    { title: '펜타 수직 리듬 훈련', id: 'penta-rhythm' },
    { title: '크로메틱 리듬 훈련', id: 'chromatic-rhythm', noQuiz: true },   // 퀴즈 없는 노드(사용자 지정 2026-11-24) — 강의를 끝까지 보면 완료(퀴즈 단계 1을 강의가 기록)
    { title: '기타 필수 스킬', id: 'guitar-skills' },
    { title: '펜타 대각 이동 훈련', id: 'solo-diagonal' },
    { title: '메이저 스케일 C폼', id: 'major-c' },
    { title: '메이저 스케일 A,G폼', id: 'major-ag' },
    { title: '메이저 스케일 E,D폼', id: 'major-ed' },
    { title: '파워코드', id: 'power-chords' },   // CAGED 시스템(caged)은 언박싱 1일차에서 제외 — 파일은 남겨 둠(사용자 지정 2026-11-24)
    { title: '필수 코드 암기', id: 'solo-chords' },
    { title: '트라이어드 코드', id: 'triads' },
    { title: '도미넌트7 코드', id: 'dominant7' },
    { title: '다이어토닉 코드의 이해', id: 'diatonic' },
  ],
};
const JNY_KINDS = ['comping', 'soloing'];   // 메인 여정(정식 노드)
// 추가 노드(여정 구조 개편 2026-12-17) — 메인 여정 100% 뒤 열리는, 다른 여정에만 있는 노드. 기록 공간은 메인과 따로('<내용 여정>-x').
//  예) 코드반주가 메인인 유저의 추가 노드 = 솔로 노드 중 코드반주에 없는 것, 기록 = 'soloing-x'. 진행도·타이머·피크상자 없음
const JNY_EXTRA_SUFFIX = '-x';
const JNY_REC_KINDS = ['comping', 'soloing', 'comping' + JNY_EXTRA_SUFFIX, 'soloing' + JNY_EXTRA_SUFFIX];   // 진행 기록 공간 전부(서버 동기화·초기화)
const JNY_PROG_BASES = ['jnyStars', 'jnyLecDone', 'jnyDoneAt', 'jnyUnlockAtId'];   // 퀴즈 단계(0~3) / 설명 들음 시각 / 묶음 완료 시각 / 피크 해제 시각
const JNY_SRV_PREFIX = { comping: 'c--', soloing: 's--', 'comping-x': 'xc--', 'soloing-x': 'xs--' };   // 서버 진행 표(journey_progress)의 노드 id 앞 — 서버 함수 변경 없이 과정을 구분(옛 앱의 접두어 없는 행과 따로 저장됨)

// 지금 과정 — 강의 페이지는 주소의 course, 그 외(홈 지도)는 고른 과정
function jnyCourseKind() {
  try { const q = new URLSearchParams(location.search).get('course'); if (q === 'comping' || q === 'soloing') return q; } catch (_) {}
  return (typeof getCurrentCurriculum === 'function' && getCurrentCurriculum().kind === 'soloing') ? 'soloing' : 'comping';
}
// 지금 페이지가 추가 노드인가 — 강의 페이지 주소의 extra=1(홈 지도는 아님)
function jnyExtraPage() { try { return /[?&]extra=1(&|$)/.test(location.search); } catch (_) { return false; } }
// 진행 기록 공간 — 내용 여정(jnyCourseKind: 노드 파일이 문구를 고르는 값)과 따로. 추가 노드면 '<내용 여정>-x'
//  ⚠ 기록에는 반드시 이 값(jnyKey 기본값)을 쓴다. jnyCourseKind로 기록하면 추가 노드 기록이 메인 여정 기록과 섞임
function jnyRecKind() { return jnyCourseKind() + (jnyExtraPage() ? JNY_EXTRA_SUFFIX : ''); }
// 진행 기록 열쇠 — jnyKey('jnyStars') = 'jnyStars:soloing'(추가 노드 페이지면 'jnyStars:soloing-x'). 진행 기록은 반드시 이 함수로 읽고 쓴다(옛 열쇠 직접 사용 금지 — 옮기기 코드 제외)
function jnyKey(base, kind) { return base + ':' + (kind || jnyRecKind()); }
function _jnyMap(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (_) { return {}; } }
function _jnySetMap(key, o) { try { localStorage.setItem(key, JSON.stringify(o)); } catch (_) {} }
function _jnyLoadCourse(kind) { const m = {}; JNY_PROG_BASES.forEach(function (b) { m[b] = _jnyMap(jnyKey(b, kind)); }); return m; }
function _jnySaveCourse(kind, m) { JNY_PROG_BASES.forEach(function (b) { _jnySetMap(jnyKey(b, kind), m[b]); }); }
function _jnyLegacyMaps() { const m = {}; JNY_PROG_BASES.forEach(function (b) { m[b] = _jnyMap(b); }); return m; }
function jnySharedIdSet() {
  const solo = {}; JNY_COURSES.soloing.forEach(function (x) { solo[x.id] = true; });
  const s = {}; JNY_COURSES.comping.forEach(function (x) { if (solo[x.id]) s[x.id] = true; }); return s;
}
function _jnyUnitDoneIn(m, it) { const q = Number(m.jnyStars[it.id]) || 0; return it.noQuiz ? (q >= 1 || !!m.jnyLecDone[it.id]) : q >= 3; }
function _jnyHasRec(m, id) { return (Number(m.jnyStars[id]) || 0) > 0 || !!m.jnyLecDone[id] || !!m.jnyDoneAt[id] || !!m.jnyUnlockAtId[id]; }
function _jnyMinT(a, b) { a = Number(a) || 0; b = Number(b) || 0; return a && b ? Math.min(a, b) : (a || b); }
// src의 id 기록을 dst에 합침 — 단계는 큰 값, 시각은 이른 값(원래 완료한 때를 유지)
function _jnyMergeRec(dst, src, id) {
  const q = Math.max(Number(dst.jnyStars[id]) || 0, Number(src.jnyStars[id]) || 0);
  if (q > 0) dst.jnyStars[id] = q;
  ['jnyLecDone', 'jnyDoneAt', 'jnyUnlockAtId'].forEach(function (b) { const t = _jnyMinT(dst[b][id], src[b][id]); if (t) dst[b][id] = t; });
}
function _jnyMigratedIds(kind) { return _jnyMap('jnyMigratedIds:' + kind); }   // 옮기기로 들어온 노드 — 서버 첫 동기화 때 완료 시각을 옛 서버 시각과 비교(jnySyncProgress)

// ③ 옛 기록 나눠 담기 — 과정마다 1번 노드부터: 비공통 노드는 그 과정 것이라 조건 없이, 공통 노드는 지금 고른 과정에만 + 그 과정에서 앞 노드가 전부 끝나 있을 때만(실제로 도착했던 곳).
//  src 안의 접두어 id(c--·s--: 옛 앱이 서버에서 받아 둔 새 형식 기록)는 그 과정으로 바로 합침. 옛 기록은 지우지 않는다(되돌리기 대비)
// 지금 고른 과정(저장소 직접 — 이 코드는 shared.js 로드 중에 돌아서 아래쪽 getCurrentCurriculum의 상수가 아직 없음). 고른 적 없으면 활동유형(getCurrentCurriculum과 같은 규칙)
function _jnySelKind() {
  try { const c = JSON.parse(localStorage.getItem('chorditor_curriculum') || 'null'); if (c && (c.kind === 'comping' || c.kind === 'soloing')) return c.kind; } catch (_) {}
  try { return localStorage.getItem('user_pref_type') === 'soloing' ? 'soloing' : 'comping'; } catch (_) { return 'comping'; }
}
function jnyMigrateLegacy(src) {
  const shared = jnySharedIdSet();
  JNY_KINDS.forEach(function (kind) {
    const m = _jnyLoadCourse(kind), mig = _jnyMigratedIds(kind), pre = JNY_SRV_PREFIX[kind];
    JNY_PROG_BASES.forEach(function (b) {   // 접두어 id → 이 과정
      Object.keys(src[b] || {}).forEach(function (k) {
        if (k.indexOf(pre) !== 0) return;
        const id = k.slice(pre.length), one = { jnyStars: {}, jnyLecDone: {}, jnyDoneAt: {}, jnyUnlockAtId: {} };
        one[b][id] = src[b][k];
        _jnyMergeRec(m, one, id);
      });
    });
    // 공통 노드는 지금 고른 과정에만(여정 1개 고정 — 옛 기록은 어느 과정에서 배웠는지 알 수 없어서 고른 과정의 것으로 봄). 다른 과정은 처음부터
    const mine = kind === _jnySelKind();
    let reach = true;   // 지금까지 이 과정의 앞 노드가 전부 끝났는가
    JNY_COURSES[kind].forEach(function (it) {
      if (_jnyHasRec(src, it.id) && (!shared[it.id] || (reach && mine))) {
        _jnyMergeRec(m, src, it.id);
        const mk = mig[it.id] || {};   // 어떤 칸을 옮겼는지(시각 칸만 의미 있음) — 나중에 자동 완료로 새로 쓴 칸은 표시가 없어 도착 시각이 유지됨
        ['jnyLecDone', 'jnyDoneAt', 'jnyUnlockAtId'].forEach(function (b) { if (src[b][it.id]) mk[b] = 1; });
        mig[it.id] = mk;
      }
      reach = reach && _jnyUnitDoneIn(m, it);
    });
    _jnySaveCourse(kind, m);
    _jnySetMap('jnyMigratedIds:' + kind, mig);
  });
}
// 이 기기의 옛 기록 — 업데이트 뒤 첫 실행에 한 번(서버 쪽 옛 기록은 jnySyncProgress가 첫 동기화 때 한 번)
(function jnyMigrateLegacyLocal() {
  try {
    if (localStorage.getItem('jnyMigrLocal') === '1') return;
    jnyMigrateLegacy(_jnyLegacyMaps());
    localStorage.setItem('jnyMigrLocal', '1');
  } catch (_) {}
})();

// ── 여정 지도 상태 계산 — 과정(kind)을 받아 계산(1.5.3 리팩터링, 2026-12-17: journey.js에서 옮김, 동작 같음) ──
//  홈 지도(journey.js)와 여정 선택창(curriculum-select.js)이 같은 규칙을 쓰도록 한 곳에 둠. 기록은 부를 때마다 저장소에서 읽는다(예전과 같음).
//  노드 늘리기(2026-11-24): 코스 노드 하나(이하 '묶음') = 설명 노드 + 퀴즈 노드 1·2·3(퀴즈 없는 노드는 설명만). 설명·퀴즈 노드를 합쳐 7개마다 피크상자 노드(7개 셈에 안 넣음).
//  잠금·6시간 타이머(노드 경제 기획안 §1-2): 설명 노드 잠금 = 앞 묶음 미완료, 앞 묶음을 끝낸 순간 + 6시간이 열림 시각. 퀴즈 노드에는 타이머 없음.
//   즉시 해금: 피크 5 → 7 → 10 → 10…(해금 단계). 타이머를 온전히 보낸 노드가 하나라도 생기면 단계는 처음(5)으로.
//   타이머 비교는 jnyNow()(기기 시각 + 서버와의 차이) — 기기 시계를 돌려도 서버 시각 기준
const JNY_BOX_EVERY = 7;
const JNY_WAIT_MS = 6 * 60 * 60 * 1000;
const JNY_UNLOCK_COSTS = [5, 7, 10];   // 해금 단계별 비용, 넘어서면 마지막 값(10) 고정
function jnyDev() { return typeof APP_VERSION !== 'undefined' && APP_VERSION.includes('_dev'); }
function jnyLoad(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; } }
function jnyNow() { return Date.now() + (parseInt(localStorage.getItem(JNY_SKEW_LS) || '0', 10) || 0); }
// 추가 노드에서 빼는 노드 — 노드 id는 메인 여정과 달라도 실제 내용이 메인 여정에서 배운 것과 겹치거나 다음 단계(페르소나)에서 다루는 것(사용자 지정 2026-12-17)
const JNY_EXTRA_SKIP = {
  'soloing-x': ['tab-chromatic', 'solo-diagonal', 'power-chords', 'solo-chords'],             // 코드반주 메인: TAB·크로메틱 불필요 / 펜타 대각은 같은 내용(코드반주 D21)을 배움 / 파워코드는 다음 단계 / 필수 코드 암기는 이미 배움
  'comping-x': ['chord-first', 'cg-chords', 'minor-chords', 'f-chord', 'pentatonic-diagonal'],  // 솔로 메인: 필수 코드 암기로 이미 배운 코드(첫 코드·C,G·약식 F) / 마이너는 필수 코드 암기(만드는 법)·트라이어드(3음 원리)에서 배움 / 펜타 대각은 이미 배움
};
// 추가 노드에서만 바꾸는 노드 이름(사용자 지정 2026-12-17) — 코드반주 메인 유저에겐 '기초 리듬 훈련'의 핵심이 얼터네이트 피킹(앞부분에서 처음 설명)
const JNY_EXTRA_TITLE = {
  'soloing-x': { 'rhythm-basics': '얼터네이트 피킹' },
};
// 추가 노드 목록 — recKind('soloing-x' 등)의 내용 여정 노드 중 반대편(메인) 여정에 없고 빼는 목록에도 없는 것, 순서 그대로. day = 내용 여정 안의 일차(강의 파일·주소용)
function jnyExtraList(recKind) {
  const base = recKind.slice(0, -JNY_EXTRA_SUFFIX.length), main = base === 'soloing' ? 'comping' : 'soloing';
  const skip = {}; JNY_COURSES[main].forEach(function (x) { skip[x.id] = true; });
  (JNY_EXTRA_SKIP[recKind] || []).forEach(function (id) { skip[id] = true; });
  const titles = JNY_EXTRA_TITLE[recKind] || {};
  return JNY_COURSES[base].map(function (it, i) { return Object.assign({}, it, { day: i + 1 }, titles[it.id] ? { title: titles[it.id] } : {}); }).filter(function (it) { return !skip[it.id]; });
}
// kind = 진행 기록 공간(JNY_REC_KINDS). 메인 여정('comping'·'soloing') 또는 추가 노드('…-x' — 설명 노드만, 타이머·피크상자 없음, 순서는 지킴)
function jnyCourseView(kind) {
  const extra = kind.slice(-JNY_EXTRA_SUFFIX.length) === JNY_EXTRA_SUFFIX;
  const content = extra ? kind.slice(0, -JNY_EXTRA_SUFFIX.length) : kind;   // 강의 내용을 가져오는 여정(주소의 course)
  const list = extra ? jnyExtraList(kind) : JNY_COURSES[kind];
  const STARS_KEY = jnyKey('jnyStars', kind), LEC_KEY = jnyKey('jnyLecDone', kind), DONE_KEY = jnyKey('jnyDoneAt', kind), UNLOCK_KEY = jnyKey('jnyUnlockAtId', kind);
  const BOX_KEY = 'jnyBoxClaimed';
  // 지도에 그리는 순서(설명·퀴즈·상자 노드)
  const flat = (function () {
    const a = [];
    let run = 0, box = 0;
    function push(o) { a.push(o); if (!extra && ++run === JNY_BOX_EVERY) { run = 0; a.push({ type: 'box', b: box++ }); } }   // 추가 노드엔 피크상자 없음
    list.forEach(function (it, d) {
      push({ type: 'lec', d: d });
      if (!it.noQuiz && !extra) for (let k = 1; k <= 3; k++) push({ type: 'quiz', d: d, k: k });   // 추가 노드는 설명만(사용자 지정 2026-12-17)
    });
    return a;
  })();
  function stars(i) {
    const item = list[i];
    if (!item) return 0;
    try { return JSON.parse(localStorage.getItem(STARS_KEY) || '{}')[item.id] || 0; } catch (e) { return 0; }
  }
  function boxKey(b) { return kind + ':' + b; }
  function lecDone(d) { const it = list[d]; return !!it && (stars(d) >= 1 || !!jnyLoad(LEC_KEY)[it.id]); }
  function unitDone(d) { const it = list[d]; return !!it && (it.noQuiz || extra ? lecDone(d) : stars(d) >= 3); }   // 묶음 완료 = 마지막 퀴즈 클리어(퀴즈 없는 노드·추가 노드는 설명 끝)
  function boxClaimed(b) { return !!jnyLoad(BOX_KEY)[boxKey(b)]; }
  function itemDone(it) {
    if (it.type === 'lec') return lecDone(it.d);
    if (it.type === 'quiz') return stars(it.d) >= it.k;
    return boxClaimed(it.b);
  }
  function openAt(i) {   // 묶음 i 설명 노드의 열림 시각(ms). 0 = 제한 없음(첫 노드·Pro·기록 없음·피크 해제·추가 노드)
    if (extra || i === 0 || (typeof getPlan === 'function' && getPlan() === 'pro')) return 0;   // 추가 노드엔 타이머 없음(메인 여정 완료 보상)
    if (list[i] && jnyLoad(UNLOCK_KEY)[list[i].id]) return 0;
    const prev = list[i - 1];
    if (!prev || !unitDone(i - 1)) return 0;
    const t1s = jnyLoad(DONE_KEY);
    if (t1s[prev.id] && !jnyDev() && t1s[prev.id] < jnyBoostEnd()) return 0;   // 7일 부스트 중에 끝낸 묶음 → 다음 노드 타이머 없음(끝나도 유지)
    if (!t1s[prev.id]) {   // 완료 시각 기록 전에 끝낸 묶음 — 지금을 완료 시각으로 채움(그때부터 6시간)
      t1s[prev.id] = jnyNow();
      try { localStorage.setItem(DONE_KEY, JSON.stringify(t1s)); } catch (e) {}
    }
    return t1s[prev.id] + JNY_WAIT_MS;
  }
  function nodeState(i) {   // 묶음(설명 노드) 상태: 'locked' | 'timer' | 'open'
    for (let j = 0; j < i; j++) if (!unitDone(j)) return 'locked';   // 1.5.3: 앞 노드가 "전부" 끝나야 열림(예전: 바로 앞만)
    return openAt(i) > jnyNow() ? 'timer' : 'open';
  }
  // 지도 노드 상태 — 설명: nodeState / 퀴즈: 'locked' | 'open'(설명을 들었거나 앞 퀴즈 클리어) / 상자: 'locked'(7개 전) | 'ready'(받을 수 있음) | 'claimed'
  function itemState(it, p) {
    if (it.type === 'lec') return nodeState(it.d);
    if (it.type === 'quiz') return (it.k === 1 ? lecDone(it.d) : stars(it.d) >= it.k - 1) ? 'open' : 'locked';
    if (boxClaimed(it.b)) return 'claimed';
    for (let q = p - 1, n = 0; n < JNY_BOX_EVERY; q--) {   // 바로 앞 설명·퀴즈 노드 7개가 모두 완료
      if (flat[q].type === 'box') continue;
      if (!itemDone(flat[q])) return 'locked';
      n++;
    }
    return 'ready';
  }
  // 진행도 = 클리어한 노드 수(설명 들음·퀴즈 클리어) / 전체(피크상자 노드 제외). 100% = 정식 노드 전부 클리어 — 배너·승급시험 열림·여정 선택창 "완료"가 같이 씀
  //  (여정 구조 개편 2026-12-17 사용자 확정: 예전엔 '열린' 노드 수라 마지막 퀴즈가 열리기만 해도 100%였음)
  function progressCount() {
    let done = 0, all = 0;
    flat.forEach(function (it) { if (it.type === 'box') return; all++; if (itemDone(it)) done++; });
    return { done: done, all: all };
  }
  function unlockCost() {   // 지금 해금 비용 — 마지막으로 타이머를 온전히 보낸 시각 이후에 피크로 해제한 횟수가 단계
    const paid = jnyLoad(UNLOCK_KEY), t1s = jnyLoad(DONE_KEY), now = jnyNow();
    let lastWaited = 0;
    list.forEach(function (item, k) {   // 노드 k+1의 타이머가 피크 해제 없이 끝났으면 그 끝난 시각
      const t1 = t1s[item.id];
      if (t1 && !(list[k + 1] && paid[list[k + 1].id]) && t1 + JNY_WAIT_MS <= now) lastWaited = Math.max(lastWaited, t1 + JNY_WAIT_MS);
    });
    const step = Object.keys(paid).filter(function (k) { return paid[k] > lastWaited; }).length;
    return JNY_UNLOCK_COSTS[Math.min(step, JNY_UNLOCK_COSTS.length - 1)];
  }
  function day(d) { return extra ? list[d].day : d + 1; }   // 강의 페이지 주소의 일차(내용 여정 기준)
  return { kind: kind, extra: extra, content: content, day: day, list: list, flat: flat, stars: stars, boxKey: boxKey, lecDone: lecDone, unitDone: unitDone, boxClaimed: boxClaimed, itemDone: itemDone,
    openAt: openAt, nodeState: nodeState, itemState: itemState, progressCount: progressCount, unlockCost: unlockCost };
}

// ── 콘텐츠앵커 상단 그라데이션 공용 헬퍼 (docs/style-guide.md §16) ────────────────
// daily-mission(#dm-gate)/attendance(.attendance-page)에서 쓰던 "위쪽 옅은 틴트가 다음
// 섹션 시작점에서 정확히 사라지는" 패턴을 공용 함수로 추출(2026-09-08, chord-combo.html
// 신규 적용 때 처음 공용화 — 기존 3곳은 아직 자체 구현 그대로, 손댈 때 이 헬퍼로 교체 예정).
// CSS 쪽은 컨테이너 배경에 다음 형태로 선언:
//   background: linear-gradient(to bottom, var(--fade-top-tint, rgba(58,46,36,0.04)),
//               var(--fade-top-base, var(--bg)) var(--fade-top-end, 300px));
// targetEl이 containerEl 기준 몇 px 지점에 있는지 실측해서 --fade-top-end에 채워 넣는다.
function positionFadeTop(containerEl, targetEl) {
  if (!containerEl || !targetEl) return;
  const end = targetEl.getBoundingClientRect().top - containerEl.getBoundingClientRect().top;
  containerEl.style.setProperty('--fade-top-end', end + 'px');
}
window.positionFadeTop = positionFadeTop;

// ── 앱 크롬(탑바 브랜드 + 데스크탑 사이드바) 자동 주입 ────────────────────────
// 규칙: 데스크탑에서는 어떤 페이지를 가도 탑바(로고·타이틀)와 좌측 사이드바가 home.html과
// 완전히 동일해야 한다. 페이지마다 마크업을 복붙하면 새 페이지를 만들 때마다 빠뜨리므로
// shared.js가 .app-shell을 가진 모든 페이지에 없으면 자동으로 채워 넣는다.
// (home.html은 이미 둘 다 갖고 있어서 자동으로 스킵됨)
// 2026-09-23: 1600px+ 데스크탑 사이드바/탑바 브랜드 시스템 폐기 — 더 이상 아무것도 주입하지 않음
// (예전엔 여기서 .top-bar에 로고+CHORDITOR 브랜드 span을, .app-shell에 좌측 사이드바 nav를 주입했음)
function injectAppChrome() {}

// ── 출석 화면(2026-12-23 디자인 확정) — 흰 화면: 회색 불꽃이 커지며 켜짐 → 문구 → 달력이 1번 칸에서 오늘 칸으로 움직임 → 도장 → [확인].
//  opts.data = 서버 답({day, advanced, reward}). 아직 없으면 불꽃·문구만 먼저 돌고, 답이 오면(attendScreenData) 달력을 그림.
//  opts.onClose(reward) = 닫힌 뒤 이어서 할 일. 화면 터치 = 남은 등장 건너뛰기
const ATT_SCREEN_SCROLL_AT_MS = 2800;   // 달력이 1번 칸에서 오늘 칸으로 움직이기 시작하는 시각(style.css .att-screen 지연값: 불꽃 0.4~1.1 → 제목 1.5 → 아랫줄 1.9 → 달력 2.4)
const ATT_SCREEN_READY_AFTER_MS = 1300;  // 도장을 내리기 시작한 뒤 [확인]이 나타나기까지
let _attScreen = null;              // 떠 있는 화면 { id, setData, back }
function attendShowScreen(opts) {
  if (_attScreen) return;
  opts = opts || {};
  const el = document.createElement('section');
  el.className = 'att-screen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML =
      '<div class="att-screen-main">'
    +   '<img src="image/boost_fire.png" alt="" class="att-screen-fire">'
    +   '<div class="att-screen-title">오늘 연습 완료!</div>'
    +   '<div class="att-screen-sub">기타는 재능보다 꾸준함이에요.<br>오래 치는 사람이 결국 잘 치게 돼요.</div>'
    + '</div>'
    + '<div class="attend-cal-grid dm-cal att-screen-cal"></div>'
    + '<button type="button" class="cd-btn cd-btn--brand att-screen-btn">확인</button>';
  document.body.appendChild(el);
  const grid = el.querySelector('.att-screen-cal');
  const openedAt = performance.now();
  const timers = [];
  let data = null, today = null, scrollTo = 0, raf = 0;
  let stamped = false, sounded = false, ready = false, skipped = false, skipAt = -Infinity, closed = false;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const stopTimers = () => { timers.forEach(clearTimeout); timers.length = 0; cancelAnimationFrame(raf); };
  const sound = () => { if (!sounded) { sounded = true; _playSfx('stamp.mp3'); } };
  const allIn = () => { ready = true; el.classList.add('att-screen--ready'); };
  const stamp = () => {
    if (stamped || !today) return;
    stamped = true;
    today.classList.add('acc-cell--done', 'acc-cell--animate');
    today.insertAdjacentHTML('beforeend', '<span class="acc-stamp"><i data-lucide="guitar"></i></span>');
    if (typeof lucide !== 'undefined') lucide.createIcons();
    later(sound, STAMP_IMPACT_OFFSET_MS);
  };
  const draw = d => {   // 달력 그리기 — 새로 찍는 날은 오늘 칸을 비워 두고, 아니면(이미 출석·25칸) 찍힌 모습 그대로
    let cells = '';
    for (let n = 1; n <= ATTENDANCE_TOTAL_DAYS; n++) {
      const box = ATTENDANCE_MILESTONES[n];
      const done = n < d.day || (n === d.day && !d.advanced);
      cells += '<div class="acc-cell' + (done ? ' acc-cell--done' : '') + (box ? ' acc-cell--milestone' : '') + (n === d.day ? ' acc-cell--today' : '') + '" data-day="' + n + '">'
        + (box ? '<img src="image/gift.png" class="acc-box-icon" alt=""><span class="acc-box-count">' + box + '</span>' : '<span class="acc-day-num">' + n + '</span>')
        + (done ? '<span class="acc-stamp"><i data-lucide="guitar"></i></span>' : '')
        + '</div>';
    }
    grid.innerHTML = cells;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    today = d.advanced ? grid.querySelector('[data-day="' + d.day + '"]') : null;
    const at = grid.querySelector('[data-day="' + d.day + '"]');
    scrollTo = at ? Math.max(0, Math.min(grid.scrollWidth - grid.clientWidth, at.offsetLeft - grid.offsetLeft - grid.clientWidth / 2 + at.offsetWidth / 2)) : 0;   // 그날 칸을 가운데(처음·끝 칸은 움직일 수 있는 데까지)
  };
  const scroll = ms => {
    const t0 = performance.now();
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      grid.scrollLeft = scrollTo * (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  const setData = d => {
    if (closed || data || !d || d.stale || !d.day) return;
    data = d;
    draw(d);
    const wait = Math.max(0, ATT_SCREEN_SCROLL_AT_MS - (performance.now() - openedAt));
    if (skipped) { grid.scrollLeft = scrollTo; stamp(); return; }
    const ms = scrollTo ? Math.min(1000, 500 + scrollTo * 0.6) : 0;   // 멀수록 조금 길게, 최대 1초
    const stampAt = wait + Math.max(0, ms - 300);   // 도장은 0.4초 뒤부터 보이므로(style.css stamp-press) 움직임이 멈춘 직후에 내려옴
    if (ms) later(() => scroll(ms), wait);
    later(stamp, stampAt);
    if (!ready) later(allIn, stampAt + ATT_SCREEN_READY_AFTER_MS);
  };
  const skip = () => {   // 남은 등장을 바로 끝냄
    skipped = true;
    stopTimers();
    if (data) { grid.scrollLeft = scrollTo; stamp(); stopTimers(); if (today) sound(); }
    el.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch (_) {} });
    allIn();
  };
  const onHide = () => { if (document.hidden && !closed) { sounded = true; skip(); } };   // 앱 전환 — 남은 연출·소리를 끊고 끝난 모습으로
  const close = () => {
    if (closed) return;
    closed = true;
    stopTimers();
    document.removeEventListener('visibilitychange', onHide);
    el.remove();
    _attScreen = null;
    if (opts.onClose) opts.onClose(data ? data.reward || 0 : 0);
  };
  document.addEventListener('visibilitychange', onHide);
  let armed = false;   // 이 화면에서 시작한 터치만 받음 — 손을 뗄 때 여는 버튼은 그 터치의 click이 막 뜬 이 화면에 닿아 연출을 건너뛰었다
  el.addEventListener('pointerdown', () => { armed = true; });
  el.addEventListener('click', e => {
    if (closed || !armed) return;
    armed = false;
    if (!ready) { skipAt = performance.now(); skip(); return; }
    if (!e.target.closest('.att-screen-btn') || performance.now() - skipAt < 300) return;   // 건너뛰기 터치 직후의 두 번째 터치는 무시
    close();
  });
  _attScreen = { id: opts.id, setData: setData, back: () => { if (ready) close(); else skip(); } };
  if (opts.data) setData(opts.data);
  later(() => { if (!data) allIn(); }, ATT_SCREEN_SCROLL_AT_MS);   // 답이 아직이면 [확인]부터(인터넷이 끊겨도 막히지 않게)
}
// 늦게 온 서버 답 — 그 요청의 화면이 떠 있으면 달력을 그리고 true
function attendScreenData(id, data) {
  if (!_attScreen || _attScreen.id !== id) return false;
  _attScreen.setData(data);
  return true;
}

// 완료 화면 직전의 관문 — 보여줄 출석이 있으면 화면(→ 5일째면 상자)을 거친 뒤, 없으면 바로 next(). next는 한 번만 불림.
let _attBoxOpen = false;
function attendBox(count, next) {
  const block = e => { e.stopPropagation(); e.preventDefault(); };   // [확인] 연타의 두 번째 터치가 상자 안내를 바로 닫지 않게
  window.addEventListener('click', block, true);
  setTimeout(() => window.removeEventListener('click', block, true), 300);
  _attBoxOpen = true;
  showPeakboxRewardModal(count, () => { _attBoxOpen = false; next(); }, { source: 'attendance_milestone' });
}
function attendGate(next) {
  next = next || function () {};
  if (_attScreen || _attBoxOpen) return;   // 떠 있는 동안의 두 번째 호출은 버림(연타)
  if (window.Tutorial?.isRunning?.()) { next(); return; }   // 튜토리얼은 정해진 곳 밖의 터치를 막음 — 홈에서 보여줌
  let st, show;
  try {
    st = attendLoad();
    show = st.show && st.show.date === _kstToday() ? st.show : null;
    if (show) { st.show = null; _attSave(st); }
    else if (st.box > 0) { const n = st.box; st.box = 0; _attSave(st); attendBox(n, next); return; }
    if (show) attendShowScreen({ id: show.id, data: show.data, onClose: reward => { if (reward > 0) attendBox(reward, next); else next(); } });
    else next();
  } catch (e) { console.error('출석 화면 실패:', e); next(); }
}
// Android·브라우저 뒤로가기 — 출석 화면(또는 그 상자 안내)이 떠 있으면 그것이 먼저 받음
function attendScreenBack() {
  if (_attScreen) { _attScreen.back(); return true; }
  if (_attBoxOpen) { closePeakReveal(); return true; }
  return false;
}

// ⚠ DEV ONLY — 디버그 빌드(APP_VERSION에 '_dev')에서만 뜨는 플로팅 디버그 칩. 출시 때 _dev 접미어를 떼면 코드가 남아 있어도 자동으로 안 뜸.
//   - 피크 추가(+3 / 가득 30): 모든 계정(로그인 서버 grant_peak_ad RPC / 비로그인 로컬) — _peakGrantByAd 재사용
//   - 초기화 3종: 관리자 계정 전용(안전잠금 — 다른 실유저 계정으로 로그인된 채 실수로 눌러 그 사람 데이터를 건드리는 사고 방지)
//   - 칩을 길게(0.4초) 누르면 이동 모드 → 끌어서 아무 데나 옮김, 위치는 localStorage에 저장
const _DBG_CHIP_POS_KEY = 'chorditor_dbg_chip_pos';
function _sharedInitDebugChip() {
  if (document.getElementById('ms-dbg-chip')) return;
  const admin = _isAdminUser();
  const CHIP = 44, EDGE = 8, HOLD_MS = 400, HOLD_SLOP = 8;

  const style = document.createElement('style');
  style.textContent = `
    #ms-dbg-chip {
      position: fixed; right: 16px; bottom: calc(16px + env(safe-area-inset-bottom, 0px));
      width: ${CHIP}px; height: ${CHIP}px; border-radius: 50%; background: rgba(20,20,20,0.85);
      display: flex; align-items: center; justify-content: center; font-size: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3); z-index: 100200; cursor: pointer; user-select: none;
      -webkit-user-select: none; touch-action: none; -webkit-tap-highlight-color: transparent;
      transition: transform 0.12s, box-shadow 0.12s;
    }
    #ms-dbg-chip.ms-dbg-chip--moving { transform: scale(1.18); box-shadow: 0 6px 18px rgba(0,0,0,0.45); }
    #ms-dbg-panel {
      position: fixed; right: 16px; bottom: calc(68px + env(safe-area-inset-bottom, 0px));
      background: rgba(20,20,20,0.92); border-radius: 12px; padding: 10px; z-index: 100201;
      display: none; flex-direction: column; gap: 6px; min-width: 200px;
    }
    #ms-dbg-panel.ms-dbg-panel--open { display: flex; }
    #ms-dbg-panel button {
      all: unset; box-sizing: border-box; width: 100%; padding: 8px 10px; border-radius: 8px;
      color: #fff; font-size: 13px; font-family: 'Pretendard', 'Noto Sans JP', sans-serif; cursor: pointer;
    }
    #ms-dbg-panel button:active { background: rgba(255,255,255,0.15); }
  `;
  document.head.appendChild(style);

  const chip = document.createElement('div');
  chip.id = 'ms-dbg-chip';
  chip.textContent = '🐞';
  document.body.appendChild(chip);

  const panel = document.createElement('div');
  panel.id = 'ms-dbg-panel';
  panel.innerHTML =
    `<button data-action="peak-add" id="ms-dbg-peak-add">피크 +3</button>` +
    `<button data-action="peak-fill">피크 가득 채우기 (${PEAK_CAP})</button>` +
    `<button data-action="quest-toast">퀘스트 알림 미리보기</button>` +
    `<button data-action="boost-intro">부스트 시작 화면 보기</button>` +
    `<button data-action="boost-end">부스트 종료 화면 보기</button>` +
    `<button data-action="att-screen">출석 화면 보기</button>` +
    `<button data-action="att-screen-box">출석 화면 보기 (상자 받는 날)</button>` +
    `<button data-action="journey-reset">여정 노드 초기화 (dev)</button>` +
    (admin
      ? `<button data-action="reset-mission">↺ 데일리미션 초기화</button>` +
        `<button data-action="reset-promo">↺ 승급 도전 횟수 초기화</button>` +
        `<button data-action="reset-attendance">↺ 출석 초기화</button>`
      : '');
  document.body.appendChild(panel);

  // ── 위치: 저장값이 있으면 left/top, 없으면 CSS 기본(우하단) ──
  const clampPos = (x, y) => ({
    x: Math.max(EDGE, Math.min(window.innerWidth  - CHIP - EDGE, x)),
    y: Math.max(EDGE, Math.min(window.innerHeight - CHIP - EDGE, y)),
  });
  const placeChip = (x, y) => {
    const p = clampPos(x, y);
    chip.style.left = p.x + 'px';
    chip.style.top = p.y + 'px';
    chip.style.right = 'auto';
    chip.style.bottom = 'auto';
    return p;
  };
  try {
    const saved = JSON.parse(localStorage.getItem(_DBG_CHIP_POS_KEY) || 'null');
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') placeChip(saved.x, saved.y);
  } catch (e) {}
  window.addEventListener('resize', () => { // 회전·창 크기 변경으로 화면 밖에 나가면 안쪽으로
    if (chip.style.left) { const r = chip.getBoundingClientRect(); placeChip(r.left, r.top); }
    panel.classList.remove('ms-dbg-panel--open');
  });

  // 메뉴는 칩 기준으로 화면 안에 들어오는 쪽(위/아래, 좌/우)으로 연다
  const openPanel = () => {
    const btn = document.getElementById('ms-dbg-peak-add');
    if (btn) btn.textContent = `피크 +3 (현재 ${_peakState.balance}/${PEAK_CAP})`;
    panel.classList.add('ms-dbg-panel--open');
    const c = chip.getBoundingClientRect();
    const pw = panel.offsetWidth, ph = panel.offsetHeight;
    const top = (c.top - ph - 8 >= EDGE) ? c.top - ph - 8 : c.bottom + 8;
    const left = Math.max(EDGE, Math.min(window.innerWidth - pw - EDGE, c.right - pw));
    panel.style.top = top + 'px';
    panel.style.left = left + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  };
  const closePanel = () => panel.classList.remove('ms-dbg-panel--open');

  // ── 길게 눌러 이동 / 짧게 탭하면 메뉴 토글 ──
  let holdTimer = null, moving = false, tapOk = false, downX = 0, downY = 0, offX = 0, offY = 0;
  const endPress = () => { clearTimeout(holdTimer); holdTimer = null; };
  chip.addEventListener('pointerdown', e => {
    moving = false;
    tapOk = true; // 길게 누르기 전에 떼면서 많이 움직이지 않았을 때만 탭으로 인정
    downX = e.clientX; downY = e.clientY;
    const r = chip.getBoundingClientRect();
    offX = e.clientX - r.left; offY = e.clientY - r.top;
    try { chip.setPointerCapture(e.pointerId); } catch (_) {}
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      moving = true;
      tapOk = false;
      closePanel();
      chip.classList.add('ms-dbg-chip--moving');
      if (navigator.vibrate) { try { navigator.vibrate(20); } catch (_) {} }
    }, HOLD_MS);
  });
  chip.addEventListener('pointermove', e => {
    if (!moving) {
      // 길게 누르기 전에 손가락이 많이 움직이면 탭도 이동 모드도 아님
      if (tapOk && Math.hypot(e.clientX - downX, e.clientY - downY) > HOLD_SLOP) { tapOk = false; endPress(); }
      return;
    }
    placeChip(e.clientX - offX, e.clientY - offY);
  });
  chip.addEventListener('pointerup', () => {
    endPress();
    if (moving) {
      moving = false;
      chip.classList.remove('ms-dbg-chip--moving');
      const r = chip.getBoundingClientRect();
      try { localStorage.setItem(_DBG_CHIP_POS_KEY, JSON.stringify({ x: r.left, y: r.top })); } catch (_) {}
      return; // 이동을 끝낸 손가락 뗌은 탭이 아님 — 메뉴 열지 않음
    }
    if (!tapOk) return;
    tapOk = false;
    if (panel.classList.contains('ms-dbg-panel--open')) closePanel(); else openPanel();
  });
  chip.addEventListener('pointercancel', () => {
    endPress();
    moving = false;
    tapOk = false;
    chip.classList.remove('ms-dbg-chip--moving');
  });

  panel.addEventListener('pointerup', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    // 피크 추가는 연속으로 누르기 쉽게 메뉴를 열어둔다
    if (action === 'peak-add') {
      if (!(await _peakGrantByAd())) alert('피크 추가 실패 — 로그인 상태에서 서버 응답이 없었어요.');
      btn.textContent = `피크 +3 (현재 ${_peakState.balance}/${PEAK_CAP})`;
      return;
    }
    if (action === 'peak-fill') {
      for (let i = 0; i < 12 && _peakState.balance < PEAK_CAP; i++) { // +3씩이라 30까지 최대 10번
        if (!(await _peakGrantByAd())) { alert('피크 추가 실패 — 로그인 상태에서 서버 응답이 없었어요.'); break; }
      }
      const addBtn = document.getElementById('ms-dbg-peak-add');
      if (addBtn) addBtn.textContent = `피크 +3 (현재 ${_peakState.balance}/${PEAK_CAP})`;
      return;
    }
    if (action === 'quest-toast') { // 디자인 시안 — 서버·카운터와 무관, 누구나 사용 가능
      closePanel();
      showQuestToast({ name: '코드 맞추기', desc: '누적 5회 완료' });
      return;
    }
    if (action === 'boost-intro' || action === 'boost-end') { // 학습 부스트 안내 화면 강제 표시 — 본 기록·조건과 무관(journey.js, 홈·여정 화면에서만)
      closePanel();
      const fn = action === 'boost-intro' ? window.jnyShowBoostIntro : window.jnyShowBoostEnd;
      if (typeof fn !== 'function') { alert('홈 화면에서 눌러 주세요.'); return; }
      fn({ force: true, trigger: 'debug' });
      return;
    }
    if (action === 'att-screen' || action === 'att-screen-box') { // 출석 화면 시안 — 서버·출석 기록과 무관
      closePanel();
      const box = action === 'att-screen-box';
      attendShowScreen({
        data: { day: box ? 10 : 9, advanced: true, reward: box ? _attReward(10) : 0 },
        onClose: reward => { if (reward > 0) showPeakReveal(null, { icon: 'gift', labelText: '+' + reward + ' 상자', buttonText: '닫기', onButton: closePeakReveal }); },
      });
      return;
    }
    if (action === 'journey-reset') { // 여정 노드 진행 0으로(dev 빌드 전용, journey.js jnyDevResetNodes) — 지도 연출 확인용
      closePanel();
      if (typeof jnyDevResetNodes !== 'function') { alert('홈 화면에서 눌러 주세요.'); return; }
      if (!confirm('이 기기의 여정 노드 진행을 모두 초기화할까요? (두 코스 모두)')) return;
      alert(jnyDevResetNodes() ? '초기화했어요. 노드를 하나씩 깨며 확인하세요.' : 'dev 빌드에서만 동작해요.');
      return;
    }
    closePanel();
    if (!_isAdminUser()) { alert('관리자 계정에서만 사용 가능합니다.'); return; }
    if (action === 'reset-mission')    { await _dbgResetDailyMission(); return; }
    if (action === 'reset-promo')      { await _dbgResetPromoAttempts(); return; }
    if (action === 'reset-attendance') { await _dbgResetAttendance(); return; }
  });
}

// 데일리미션 초기화 — 로컬(오늘 완료/열람/보상 기록) + DB(오늘 도장·랜덤피크박스 날짜)를
// 전부 되돌려서 오늘 다시 처음부터 완료 테스트가 가능하게 한다. att_day 자체(달력 진행칸수)는
// 안 건드림 — 오늘 날짜 기록만 지워서 advance_attendance()/claim_daily_attendance()가 오늘
// 다시 실행되게 하는 것.
// DB의 att_day/att_last_date/att_makeup_left/attendance_claimed_date를 초기화할 때는
// 항상 이 로컬 미러(training_stats)도 같이 지워야 함 — advanceAttendance()가 RPC 실패 시
// 이 로컬 값으로 폴백하는데, DB만 지우고 이걸 안 지우면 "오늘 이미 도장 찍음"으로 잘못
// 남아 도장 연출이 스킵된다(서버/로컬 불일치 버그, 2026-09 발견).
function _dbgResetLocalAttendanceMirror() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  delete s.att_day;
  delete s.att_last_date;
  delete s.att_makeup_left;
  delete s.att_month;
  delete s.att_makeup_last_date;
  delete s.attendance_claimed_date;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function _dbgResetDailyMission() {
  ['ms_today_result', 'ms_today_result_seen', 'ms_reward_claimed', 'chorditor_dm_cleared_date']
    .forEach(k => localStorage.removeItem(k));
  _dbgResetLocalAttendanceMirror();
  const { token, userId } = getStoredAuth();
  if (token && userId === ADMIN_USER_ID) {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}`, {
        method: 'PATCH',
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ att_last_date: null, att_makeup_last_date: null, attendance_claimed_date: null }),
      });
    } catch (e) { console.warn('[Debug] 데일리미션 DB 초기화 실패:', e); }
  }
  alert('데일리미션 초기화 완료 — 새로고침합니다.');
  location.reload();
}

// 승급 도전 횟수 초기화 — user_persona_profile.promo_attempts_used/date를 되돌려 오늘 도전
// 횟수를 다시 2회로 채운다.
async function _dbgResetPromoAttempts() {
  const { token, userId } = getStoredAuth();
  if (!token || userId !== ADMIN_USER_ID) { alert('관리자 계정에서만 사용 가능합니다.'); return; }
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/user_persona_profile?user_id=eq.${userId}`, {
      method: 'PATCH',
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ promo_attempts_used: 0, promo_attempts_date: null }),
    });
    if (!resp.ok) { alert('DB 갱신 실패: ' + resp.status + ' ' + await resp.text()); return; }
  } catch (e) { alert('DB 갱신 예외: ' + (e?.message || e)); return; }
  alert('승급 도전 횟수 초기화 완료 — 새로고침합니다.');
  location.reload();
}

// 출석 초기화 — att_day(달력 진행칸수)를 0으로, att_last_date/att_makeup_left/
// attendance_claimed_date도 전부 처음 상태로. _dbgResetDailyMission은 오늘 완료여부만
// 되돌리고 att_day는 일부러 안 건드리는데(달력 진행 자체를 지우는 건 아니라서),
// 이건 진짜로 출석 기록 자체를 리셋하는 별도 기능이다.
async function _dbgResetAttendance() {
  const { token, userId } = getStoredAuth();
  if (!token || userId !== ADMIN_USER_ID) { alert('관리자 계정에서만 사용 가능합니다.'); return; }
  _dbgResetLocalAttendanceMirror();
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}`, {
      method: 'PATCH',
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        att_day: 0,
        att_last_date: null,
        att_makeup_left: ATTENDANCE_MAKEUP_MAX,
        att_month: _kstMonth(),
        att_makeup_last_date: null,
        attendance_claimed_date: null,
      }),
    });
    if (!resp.ok) { alert('DB 갱신 실패: ' + resp.status + ' ' + await resp.text()); return; }
  } catch (e) { alert('DB 갱신 예외: ' + (e?.message || e)); return; }
  alert('출석 초기화 완료 — 새로고침합니다.');
  location.reload();
}

document.addEventListener('DOMContentLoaded', () => {
  if (APP_VERSION.includes('_dev')) _sharedInitDebugChip(); // 디버그 빌드에서만(관리자 여부와 무관, 초기화 버튼만 관리자 전용)
  injectAppChrome(); // 탑바 브랜드 + 데스크탑 사이드바 — 모든 페이지 공통(DOM 이동 로직보다 먼저)

  if (document.getElementById('currency-peak-count') || document.getElementById('currency-peakbox-count')) {
    renderPeakBadge(); // RPC 응답 전 즉시 렌더 (Pro는 ∞ 즉시 표시) — 값은 마지막으로 받은 값(_peakLastTake), 없으면 기본값
    renderPeakboxBadge();
    refreshPeakState();
  }

  // 리워드 광고 SDK 초기화(2026-08-30) — 피크 게이트가 어느 페이지에서든 뜰 수 있어 전역 1회.
  // 네이티브 플러그인 없는 환경(브라우저 dev)에서는 조용히 스킵.
  if (window.Capacitor?.Plugins?.AdMob) {
    window.Capacitor.Plugins.AdMob.initialize()
      .then(() => {
        _preloadAllRewardedAds(); // 리스너 등록 + 로그인 세션 시작 시 3개 광고 전부 미리 로딩(클릭 대기시간 제거)
      })
      .catch((e) => {
        console.warn('[AdMob] init 실패:', e);
      });
  }

  // 뒤로가기/피크바/퀴즈센터의 desktop-topbar ↔ #main-content > .top-bar 이동은
  // 이제 전 페이지가 각자 page.js에 자체 relocator를 갖고 있어 여기서 처리하지 않는다
  // (과거엔 여기 공통 로직이 있었으나 .main-top-bar 클래스 자체를 없애면서 제거함).

  // 탑바/사이드바 브랜드 버전 — 어느 페이지든 존재하면 채움 (home.html은 home.js가 이미 채우지만 중복 무해)
  const _bannerVer = document.getElementById('home-banner-version');
  if (_bannerVer) _bannerVer.textContent = 'v' + APP_VERSION;
  // 데스크탑 사이드바 — 브랜드 버전/레벨·XP바는 어디서든 안전, 닉네임/플랜은 home.html
  // 자체 로직(loadProfileFromDB)이 없는 서브페이지에서만 별도로 로드
  if (document.getElementById('sidebar-brand-version')) {
    const _v = document.getElementById('sidebar-brand-version');
    if (_v) _v.textContent = 'v' + APP_VERSION;
    renderProfileXp();
    if (typeof loadProfileFromDB !== 'function') loadSidebarUserInfo();
  }
  // 모달용 이미지 프리로드 — 세션 중 모달 첫 오픈 시 아이콘 늦게 뜨는 끊김 방지
  ['image/gift.png', 'image/gift2.png', 'image/peak.svg'].forEach(src => { new Image().src = src; });
  // 효과음 프리로드 — 첫 재생 디코드 지연 제거(화면전환과 레이스 방지)
  ['tap.mp3', 'reward.mp3', 'peakbox_open.mp3', 'stamp.mp3', 'page.mp3', 'pop.mp3', 'pop2.mp3', 'cancel.mp3', 'attendance.mp3'].forEach(_preloadSfx);
  // 퀘스트 목록 프리렌더 — 모달 열기 전에 미리 채워둠 (첫 오픈 즉시 표시)
  if (document.getElementById('quest-modal-body')) renderQuestList();
  // 퀘스트 완료 알림 기준선(이미 수령 가능한 퀘스트를 "알림 완료"로) — 홈에서 한 번, 목록 프리렌더와 겹치지 않게 늦춰서
  if (document.getElementById('quest-modal-body')) setTimeout(() => { if (typeof questToastSeed === 'function') questToastSeed(); }, 3000);
});

// 피크 아이콘 터치 → 완전충전까지 남은시간 라운드박스 팝업 (아이콘 바로 아래)
let _peakTimerInterval = null;
async function openPeakTimerPopup(evt) {
  _playSfx('pop.mp3');
  const anchor = evt.currentTarget;
  closePeakTimerPopup();

  // Pro: 무제한 — 충전 타이머 개념 없음
  if (getPlan() === 'pro') {
    const pop = document.createElement('div');
    pop.className = 'peak-timer-popup';
    pop.id = 'peak-timer-popup';
    pop.innerHTML = `<div class="peak-timer-title">피크 무제한</div>`;
    document.body.appendChild(pop);
    const rect = anchor.getBoundingClientRect();
    pop.style.top = (rect.bottom + 8) + 'px';
    pop.style.right = (window.innerWidth - rect.right) + 'px';
    setTimeout(() => document.addEventListener('click', _peakTimerOutsideClick, { capture: true }), 0);
    return;
  }

  const r = await _peakFetch();
  if (!r) { dmToast('연결을 확인한 뒤 다시 시도해 주세요'); return; }
  renderPeakBadge();
  renderPeakboxBadge();
  closePeakTimerPopup();   // 빠르게 두 번 누른 경우 — 앞 응답이 만든 팝업·타이머를 지우고 하나만

  const balance = r.balance;
  let secondsLeft = r.seconds_to_full || 0;
  const fullAt = Date.now() + secondsLeft * 1000;   // 1초씩 빼지 않고 끝나는 시각으로 계산(뒤에서 타이머가 멈춰도 맞음)

  const pop = document.createElement('div');
  pop.className = 'peak-timer-popup';
  pop.id = 'peak-timer-popup';
  document.body.appendChild(pop);

  const rect = anchor.getBoundingClientRect();
  pop.style.top = (rect.bottom + 8) + 'px';
  pop.style.right = (window.innerWidth - rect.right) + 'px';

  const render = () => {
    if (balance >= PEAK_CAP || secondsLeft <= 0) {
      pop.innerHTML = `<div class="peak-timer-title">피크가 가득 찼어요</div>`;
      return;
    }
    const h = Math.floor(secondsLeft / 3600);
    const m = Math.floor((secondsLeft % 3600) / 60);
    const s = secondsLeft % 60;
    const timeStr = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    pop.innerHTML = `
      <div class="peak-timer-title">완전충전까지</div>
      <div class="peak-timer-time">${timeStr}</div>
    `;
  };
  render();

  if (balance < PEAK_CAP && secondsLeft > 0) {
    _peakTimerInterval = setInterval(() => {
      secondsLeft = Math.max(0, Math.ceil((fullAt - Date.now()) / 1000));
      if (secondsLeft <= 0) { clearInterval(_peakTimerInterval); _peakTimerInterval = null; refreshPeakState(); }
      render();
    }, 1000);
  }

  setTimeout(() => document.addEventListener('click', _peakTimerOutsideClick, { capture: true }), 0);
}

function _peakTimerOutsideClick(e) {
  const pop = document.getElementById('peak-timer-popup');
  if (pop && !pop.contains(e.target)) closePeakTimerPopup();
}

function closePeakTimerPopup() {
  const pop = document.getElementById('peak-timer-popup');
  if (pop) pop.remove();
  if (_peakTimerInterval) { clearInterval(_peakTimerInterval); _peakTimerInterval = null; }
  document.removeEventListener('click', _peakTimerOutsideClick, { capture: true });
}

// ── 인앱 재화: 피크상자 (열면 피크 5개 충전, 오버충전 허용) ───
function renderPeakboxBadge() {
  if (_peakBadgeLoading) return;   // 다시 받는 중 — 스피너 유지
  _peakLastSave();
  document.querySelectorAll('#currency-peakbox-count').forEach(el => {
    el.textContent = String(_peakState.peakbox_count);
  });
}

// 피크상자 사용 모달: 표준 .cd-modal(스타일3 = X + 버튼 2개, 제목 "피크 보충하기" + 설명). 수량 스테퍼로 열 개수를 고르고 [상자 열기].
// [추가 구매] = 피크상자 구매 페이지(openPeakShop). 상자가 0개여도 모달은 열린다(추가 구매 자리 때문에).
let _peakboxQty = 1;
function openPeakboxModal() {
  _playSfx('pop.mp3');
  if (typeof analytics !== 'undefined') analytics.track('peakbox_modal_viewed', { peakbox_count: _peakState.peakbox_count || 0, balance: _peakState.balance || 0 });   // 분석(2026-11-26)
  let ov = document.getElementById('peakbox-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'peakbox-overlay';
    ov.className = 'modal-overlay hidden';
    ov.innerHTML = `
      <div class="cd-modal peakbox-modal" id="peakbox-modal" role="dialog" aria-modal="true" aria-labelledby="peakbox-modal-title">
        <button type="button" class="cd-modal-close" aria-label="닫기" onclick="closePeakboxModal()"><i data-lucide="x"></i></button>
        <div class="peakbox-modal-art" aria-hidden="true"><img class="peakbox-modal-icon" src="image/gift.png" alt=""></div>
        <div class="cd-modal-title" id="peakbox-modal-title">피크 보충하기</div>
        <div class="cd-modal-desc">상자를 열어서 피크를 보충하세요!</div>
        <div class="peakbox-stepper">
          <button type="button" class="peakbox-step" id="peakbox-dec" aria-label="하나 빼기" onclick="_peakboxStep(-1)"><i class="ph-bold ph-minus"></i></button>
          <span class="peakbox-qty" id="peakbox-qty" aria-live="polite">1개</span>
          <button type="button" class="peakbox-step" id="peakbox-inc" aria-label="하나 더하기" onclick="_peakboxStep(1)"><i class="ph-bold ph-plus"></i></button>
        </div>
        <div class="peakbox-reward"><img src="image/peak.svg" alt=""><span id="peakbox-reward-num">+${PEAKBOX_REWARD}</span></div>
        <div class="cd-modal-actions peakbox-actions">
          <button type="button" class="cd-btn cd-btn--blue" id="peakbox-refill-btn" onclick="openPeakShop('peakbox_modal')">추가 구매</button>
          <button type="button" class="cd-btn cd-btn--brand" id="peakbox-use-btn" onclick="_peakboxUse()">상자 열기</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) closePeakboxModal(); });
    if (window.lucide && lucide.createIcons) lucide.createIcons();
  }
  _peakboxQty = _peakState.peakbox_count > 0 ? 1 : 0;
  _peakboxRender();
  const modal = ov.querySelector('#peakbox-modal');
  modal.classList.remove('cd-modal--in');
  ov.classList.remove('hidden');
  requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add('cd-modal--in')));
}
function closePeakboxModal() {
  const ov = document.getElementById('peakbox-overlay');
  if (!ov || ov.classList.contains('hidden')) return;
  ov.querySelector('#peakbox-modal')?.classList.remove('cd-modal--in');
  ov.classList.add('hidden');
}
function _peakboxRender() {
  const have = _peakState.peakbox_count;
  _peakboxQty = Math.max(have > 0 ? 1 : 0, Math.min(_peakboxQty, have));
  const q = document.getElementById('peakbox-qty');
  if (q) q.textContent = _peakboxQty + '개';
  const dec = document.getElementById('peakbox-dec');
  const inc = document.getElementById('peakbox-inc');
  if (dec) dec.disabled = _peakboxQty <= 1;
  if (inc) inc.disabled = _peakboxQty >= have;
  const rw = document.getElementById('peakbox-reward-num');
  if (rw) rw.textContent = '+' + (PEAKBOX_REWARD * _peakboxQty);
  const use = document.getElementById('peakbox-use-btn');
  if (use) use.disabled = _peakboxQty <= 0;
}
function _peakboxStep(d) {
  _peakboxQty += d;
  _peakboxRender();
}
function _peakboxUse() {
  const n = _peakboxQty;
  if (n <= 0) return;
  closePeakboxModal();
  _peakboxOpenN(n);
}
// 상자 n개 실제 개봉 → 결과는 기존 피크 등장 연출(showPeakReveal)로.
async function _peakboxOpenN(n) {
  // 상자 1개 실제 개봉(RPC 우선, 실패 시 로컬 폴백). 성공 시 true.
  const openOnce = async () => {
    const r = await _peakRpc('open_peakbox');
    if (r) {
      if (!r.ok) return false;
      _peakState = { balance: r.balance, peakbox_count: r.peakbox_count, loaded: true };
      return true;
    }
    const local = _localPeakGet();
    if (local.peakbox_count <= 0) return false;
    const newBal = local.balance + PEAKBOX_REWARD;
    const newBox = local.peakbox_count - 1;
    _localPeakSet(newBal, newBox);
    _peakState = { balance: newBal, peakbox_count: newBox, loaded: true };
    return true;
  };
  let opened = 0;
  for (let i = 0; i < n && _peakState.peakbox_count > 0; i++) {
    if (await openOnce()) opened++; else break;
  }
  if (opened > 0) {
    _playSfx('peakbox_open.mp3');
    renderPeakBadge();
    renderPeakboxBadge();
    analytics.track('peakbox_opened', { reward: PEAKBOX_REWARD * opened, balance_after: _peakState.balance });
  }
  const remain = _peakState.peakbox_count;
  if (remain > 0) {
    showPeakReveal(PEAKBOX_REWARD * opened, {
      button2Text: '닫기', onButton2: closePeakReveal,
      buttonText: '계속 열기', onButton: () => { closePeakReveal(); openPeakboxModal(); },
      subText: '피크상자 ' + remain + '개 남음',
    });
  } else {
    showPeakReveal(PEAKBOX_REWARD * opened, {
      buttonText: '닫기', onButton: closePeakReveal,
      subText: '피크상자 0개 남음',
    });
  }
}

// 피크상자 구매 페이지(1회성 결제): 아래에서 올라오는 전체 화면(.settings-page-overlay 재사용) + 표준 탑바(X · 피크상자 · 피크).
// 위 = 플랜 홍보 배너(풀블리드 직사각형, 헤더 'PRO' + 본문. 글자·화살표는 홈 광고 배너 .ad-banner-* 재사용), 아래 = 상자 패키지 4개(요금제 시트 카드 .plan-card 재사용).
// 지금은 디자인만 — 패키지 카드는 결제 동작 없음. 가격은 원화 고정 표기(나중에 스토어 가격으로 교체).
// 피크상자 사용 모달 위에 덮어 열리고, X로 닫으면 아래 모달이 그대로 보인다.
// productId = 스토어(Play Console 소비성 / App Store 소모품)·RevenueCat 상품 ID — 등록한 ID와 같아야 함. price = 스토어 응답 전·웹에서 보이는 기본 표기(원화)
const PEAKSHOP_PACKS = [
  { boxes: 10,  price: '2,900',  productId: 'peakbox_10',  icon: 'image/gift_10.png' },
  { boxes: 30,  price: '6,900',  productId: 'peakbox_30',  icon: 'image/gift_30.png', badge: '추천' },
  { boxes: 50,  price: '9,900',  productId: 'peakbox_50',  icon: 'image/gift_50.png' },
  { boxes: 100, price: '17,900', productId: 'peakbox_100', icon: 'image/gift_100.png' },
];

// ── 피크상자 구매(백엔드 계획서 B6) ──
//  결제는 RevenueCat(구독과 같은 SDK), 상자 지급은 **서버만**: 결제가 확정되면 RevenueCat 웹훅 → Supabase Edge Function이
//  거래 번호당 한 번 지급(환불이면 회수). 앱은 지급하지 않는다.
//  지급이 들어오면 어느 페이지에서든 피크상자 획득 모달(_peakboxGrantCheck). 스토어에 상품이 없으면 '준비 중' 안내.
const PEAKBOX_OFFERING_ID = 'peakbox';   // RevenueCat 오퍼링(구독과 분리)
let _peakshopBusy = false;
function _peakshopNotice(msg) {
  if (typeof showTextToast === 'function') showTextToast(msg); else alert(msg);
}
// RevenueCat 오퍼링에서 상품 ID로 패키지 찾기 — 'peakbox' 오퍼링 우선, 없으면 모든 오퍼링에서
async function _peakshopPackages() {
  if (!window._RC) return {};
  try {
    const res = await window._RC.getOfferings();
    const offerings = res?.offerings ?? res;
    const all = offerings?.all || {};
    const list = [].concat(all[PEAKBOX_OFFERING_ID]?.availablePackages || [],
      ...Object.keys(all).filter(k => k !== PEAKBOX_OFFERING_ID).map(k => all[k].availablePackages || []));
    const map = {};
    PEAKSHOP_PACKS.forEach(k => {
      const pkg = list.find(p => p.product?.identifier === k.productId || p.identifier === k.productId || String(p.product?.identifier || '').startsWith(k.productId + ':'));
      if (pkg) map[k.productId] = pkg;
    });
    return map;
  } catch (e) { console.warn('[Peakshop] 오퍼링 조회 실패:', e); return {}; }
}
// 구매 페이지 가격을 스토어가 알려 준 현지 통화 가격으로(네 상품이 모두 있을 때만 — 통화가 섞여 보이지 않게)
async function _peakshopApplyPrices() {
  const map = await _peakshopPackages();
  if (PEAKSHOP_PACKS.some(k => !map[k.productId]?.product?.priceString)) return;
  PEAKSHOP_PACKS.forEach(k => {
    const el = document.querySelector('.peakshop-item[data-product="' + k.productId + '"] .peakshop-item-price');
    if (el) el.textContent = map[k.productId].product.priceString;
  });
}
// ── 결제 뒤 지급 확인 → 피크상자 획득 모달 (2026-11-26) ──
//  지급은 웹훅이라 몇 초~몇 분 늦을 수 있다. 결제 성공 시 '대기 표시'를 기기에 남기고, 어느 페이지에 있든
//  (shared.js가 모든 페이지에 있음) 서버의 본인 구매 기록(peakbox_purchases, RLS 본인 읽기)에 새 지급 행이 생기면
//  상자 개수를 갱신하면서 획득 모달을 띄운다. 거래 번호별로 한 번만 띄움(본 거래 번호를 기기에 기록).
//  상자 개수 비교가 아니라 구매 행으로 보는 이유: 기다리는 동안 상자를 열거나 다른 보상을 받아도 틀리지 않게.
const PEAKBOX_PENDING_KEY = 'chorditor_peakbox_pending';   // [{ uid, at(ms, 결제 시작 시각) }]
const PEAKBOX_SHOWN_KEY   = 'chorditor_peakbox_shown_tx';  // 획득 모달을 띄운 거래 번호(최근 50개)
const PEAKBOX_PENDING_TTL = 3 * 24 * 3600 * 1000;          // 웹훅이 끝내 안 오면 3일 뒤 대기 표시 정리
let _peakboxGrantTimer = null, _peakboxGrantBusy = false;
function _peakboxJsonGet(key) { try { return JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (_) { return []; } }
function _peakboxPendingList() {
  const now = Date.now();
  const list = _peakboxJsonGet(PEAKBOX_PENDING_KEY).filter(p => p && p.uid && now - p.at < PEAKBOX_PENDING_TTL);
  try { localStorage.setItem(PEAKBOX_PENDING_KEY, JSON.stringify(list)); } catch (_) {}
  return list;
}
function _peakboxAddPending(uid, at) {
  const list = _peakboxPendingList();
  list.push({ uid: uid, at: at });
  try { localStorage.setItem(PEAKBOX_PENDING_KEY, JSON.stringify(list)); } catch (_) {}
  _peakboxScheduleGrantCheck(800);
}
// 다음 확인 시각: 결제 직후 2분은 3초마다, 30분까지는 20초마다, 그 뒤로는 페이지를 열거나 앱으로 돌아올 때만
function _peakboxScheduleGrantCheck(delay) {
  clearTimeout(_peakboxGrantTimer);
  _peakboxGrantTimer = setTimeout(_peakboxGrantCheck, delay);
}
async function _peakboxGrantCheck() {
  _peakboxGrantTimer = null;
  if (_peakboxGrantBusy || document.hidden) return;
  const pending = _peakboxPendingList();
  if (!pending.length) return;
  const sess = typeof _freshSession === 'function' ? await _freshSession() : null;
  const uid = sess?.user?.id;
  const mine = pending.filter(p => p.uid === uid);
  if (!uid || !mine.length) return;
  _peakboxGrantBusy = true;
  try {
    // 획득 연출이 이미 떠 있으면(다른 보상) 겹치지 않게 다음 확인으로 미룸
    const rv = document.getElementById('peak-reveal-overlay');
    if (rv && rv.classList.contains('show')) { _peakboxScheduleGrantCheck(3000); return; }
    const since = new Date(Math.min.apply(null, mine.map(p => p.at)) - 10 * 60 * 1000).toISOString();   // 기기·서버 시계 차이 여유 10분
    let rows = null;
    try {
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/peakbox_purchases?select=transaction_id,boxes,granted_at&user_id=eq.${uid}&granted_at=gte.${encodeURIComponent(since)}&order=granted_at.asc`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${sess.access_token}` } });
      if (resp.ok) rows = await resp.json();
    } catch (_) {}
    const shown = _peakboxJsonGet(PEAKBOX_SHOWN_KEY);
    const fresh = (rows || []).filter(r => r && r.transaction_id && shown.indexOf(r.transaction_id) === -1);
    if (fresh.length) {
      // 새 지급 행 하나 = 대기 표시 하나(오래된 것부터 지움). 여러 건이 한꺼번에 들어오면 합쳐서 한 번에 보여줌
      const n = Math.min(fresh.length, mine.length);
      const take = fresh.slice(0, n);
      const boxes = take.reduce((a, r) => a + (r.boxes || 0), 0);
      try { localStorage.setItem(PEAKBOX_SHOWN_KEY, JSON.stringify(shown.concat(take.map(r => r.transaction_id)).slice(-50))); } catch (_) {}
      const left = _peakboxPendingList();
      mine.sort((a, b) => a.at - b.at).slice(0, n).forEach(p => { const i = left.findIndex(q => q.uid === p.uid && q.at === p.at); if (i !== -1) left.splice(i, 1); });
      try { localStorage.setItem(PEAKBOX_PENDING_KEY, JSON.stringify(left)); } catch (_) {}
      await refreshPeakState();   // 탑바 상자 개수 먼저 갱신
      closePeakShop();
      if (document.getElementById('peakbox-overlay') && !document.getElementById('peakbox-overlay').classList.contains('hidden')) _peakboxRender();
      if (typeof analytics !== 'undefined') analytics.track('peakshop_grant_shown', { boxes: boxes, delay_sec: Math.round((Date.now() - mine[0].at) / 1000) });
      showPeakboxRewardModal(boxes, undefined, { source: 'peakbox_purchase' });
    }
    const still = _peakboxPendingList().filter(p => p.uid === uid);
    if (still.length) {
      const age = Date.now() - Math.max.apply(null, still.map(p => p.at));
      if (age < 2 * 60 * 1000) _peakboxScheduleGrantCheck(3000);
      else if (age < 30 * 60 * 1000) _peakboxScheduleGrantCheck(20000);
    }
  } finally {
    _peakboxGrantBusy = false;
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) _peakboxScheduleGrantCheck(300); });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => _peakboxScheduleGrantCheck(1200));
else _peakboxScheduleGrantCheck(1200);
// 구매 페이지 상자 카드 탭 → 결제
async function _peakshopPackTap(boxes, price) {
  const pack = PEAKSHOP_PACKS.find(k => k.boxes === boxes);
  const ev = { boxes: boxes, product_id: pack ? pack.productId : null, price_krw: Number(String(price).replace(/,/g, '')) || null };
  const track = (name, extra) => { if (typeof analytics !== 'undefined') analytics.track(name, Object.assign({}, ev, extra || {})); };
  track('peakshop_pack_tapped');
  if (!pack || _peakshopBusy) return;
  if (!window.Capacitor?.isNativePlatform?.()) { _peakshopNotice('피크상자 구매는 앱에서 할 수 있어요'); return; }
  const { userId } = getStoredAuth();
  if (!userId) { _peakshopNotice('로그인 후 구매할 수 있어요'); return; }   // 지급은 계정 기준이라 로그인 필수
  if (!window._RC) { _peakshopNotice('결제를 준비하고 있어요. 잠시 후 다시 시도해 주세요'); return; }

  _peakshopBusy = true;
  try {
    await window._RC.logIn({ appUserID: userId }).catch(() => {});   // 웹훅이 이 계정으로 지급하도록(app_user_id = Supabase 유저 id)
    const pkg = (await _peakshopPackages())[pack.productId];
    if (!pkg) { track('peakshop_purchase_failed', { reason: 'product_not_found' }); _peakshopNotice('아직 준비 중인 상품이에요'); return; }
    const startedAt = Date.now();
    track('peakshop_purchase_started', { store_price: pkg.product?.priceString || null, currency: pkg.product?.currencyCode || null });
    await window._RC.purchasePackage({ aPackage: pkg });
    track('peakshop_purchase_completed', { store_price: pkg.product?.priceString || null, currency: pkg.product?.currencyCode || null });
    // 지급(웹훅)이 들어오는 순간 어느 페이지에서든 획득 모달 — _peakboxGrantCheck. 12초 안에 안 오면 지연만 기록(분석용)
    _peakboxAddPending(userId, startedAt);
    setTimeout(() => {
      if (_peakboxPendingList().some(p => p.uid === userId && p.at === startedAt)) {
        track('peakshop_grant_delayed');
        _peakshopNotice('결제가 완료됐어요. 상자가 들어오면 바로 알려드릴게요');
      }
    }, 12000);
  } catch (e) {
    const msg = String(e?.message || e?.code || '').toLowerCase();
    if (msg.includes('cancel')) track('peakshop_purchase_cancelled');
    else {
      track('peakshop_purchase_failed', { reason: e?.message || e?.code || 'unknown' });
      console.error('[Peakshop] 구매 실패:', e);
      _peakshopNotice('결제 중 문제가 생겼어요. 다시 시도해 주세요');
    }
  } finally {
    _peakshopBusy = false;
  }
}
// source = 어디서 열었는지(분석: peakbox_modal 상자 열기 모달 / peak_buffer 피크부족 모달)
function openPeakShop(source) {
  if (typeof analytics !== 'undefined') analytics.track('peakshop_viewed', { source: source || null, peakbox_count: _peakState.peakbox_count || 0, balance: _peakState.balance || 0 });
  let pg = document.getElementById('peakshop-page');
  if (!pg) {
    pg = document.createElement('div');
    pg.id = 'peakshop-page';
    pg.className = 'settings-page-overlay peakshop-page';
    pg.setAttribute('role', 'dialog');
    pg.setAttribute('aria-modal', 'true');
    pg.setAttribute('aria-label', '피크상자 구매');
    const packs = PEAKSHOP_PACKS.map(function (k) {   // 2열, 칸 안은 세로: 상자 그림 + 개수 라벨(.peakshop-label, 받은 에셋 gift_N_labeled.png의 라벨을 CSS로 옮김) 위, 가격 아래
      return `
        <div class="plan-card peakshop-item" role="button" tabindex="0" data-product="${k.productId}" onclick="_peakshopPackTap(${k.boxes}, '${k.price}')">
          ${k.badge ? `<div class="plan-card-badge peakshop-badge">${k.badge}</div>` : ''}
          <div class="peakshop-item-art">
            <img class="peakshop-item-icon" src="${k.icon}" alt="">
            <span class="peakshop-label">${k.boxes}개</span>
          </div>
          <span class="price-amount peakshop-item-price">₩${k.price}</span>
        </div>`;
    }).join('');
    pg.innerHTML = `
      <header class="cd-topbar">
        <button type="button" class="icon-btn cd-topbar-back" aria-label="닫기" onclick="closePeakShop()"><i data-lucide="x"></i></button>
        <div class="topbar-currency" style="margin-left:auto;">
          <div class="currency-item">
            <span class="currency-count" id="currency-peakbox-count">0</span>
            <div class="currency-icon-box"><img src="image/gift.png" alt=""></div>
          </div>
          <div class="currency-item">
            <span class="currency-count" id="currency-peak-count">30/30</span>
            <div class="currency-icon-box"><img src="image/peak.svg" alt=""></div>
          </div>
        </div>
      </header>
      <main class="cd-main">
        <div class="peakshop-banner cd-card">
          <div class="peakshop-banner-head">PRO</div>
          <div class="peakshop-banner-body">
            <div class="ad-banner-text">
              <div class="ad-banner-title peakshop-banner-title">Pro 플랜으로<br>실력을 성장시키세요!</div>
              <div class="ad-banner-desc peakshop-banner-desc">피크·시간 제한 없이 마음껏 연습<br>코디터의 모든 기능을 자유롭게</div>
            </div>
            <img class="peakshop-banner-art" src="image/pro_banner_guitar.png" alt="">
          </div>
          <div class="peakshop-banner-foot">
            <button type="button" class="cd-btn peakshop-banner-btn" onclick="openPlanSheet('peakbox_shop')">플랜 보기</button>
          </div>
        </div>
        <div class="plan-cards peakshop-list">
          <span class="hint">상자 구매</span>
          ${packs}
          <p class="peakshop-note">구매 후 상자를 하나라도 열면 환불할 수 없어요.</p>
        </div>
      </main>`;
    document.body.appendChild(pg);
    if (window.lucide && lucide.createIcons) lucide.createIcons();
  }
  renderPeakBadge();
  renderPeakboxBadge();
  requestAnimationFrame(() => pg.classList.add('settings-page-overlay--open'));
  _peakshopApplyPrices();   // 스토어 현지 통화 가격(상품 등록 뒤). 실패·미등록이면 기본 원화 표기 그대로
}
function closePeakShop() {
  document.getElementById('peakshop-page')?.classList.remove('settings-page-overlay--open');
}

// 피크 등장 연출: 흰색 후광 + 둥둥 떠있는 아이콘. 탭 시 사라짐.
// amount == null → 미개봉(gift 아이콘, 라벨 숨김). opts.buttonText/opts.onButton 로 버튼 커스텀.
function showPeakReveal(amount, opts) {
  opts = opts || {};
  const hasReward = amount != null;
  let ov = document.getElementById('peak-reveal-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'peak-reveal-overlay';
    ov.className = 'peak-reveal-overlay';
    ov.innerHTML = `
      <div class="peak-reveal-stage">
        <div class="peak-reveal-glow"></div>
        <img class="peak-reveal-pick" id="peak-reveal-pick" src="image/peak.svg" alt="">
        <span class="peak-reveal-label" id="peak-reveal-label"></span>
        <div class="peak-reveal-foot" id="peak-reveal-foot">
          <div class="peak-reveal-actions">
            <button type="button" class="peak-reveal-practice" id="peak-reveal-btn2"></button>
            <button type="button" class="peak-reveal-practice" id="peak-reveal-btn"></button>
          </div>
          <span class="peak-reveal-sub" id="peak-reveal-sub"></span>
        </div>
      </div>`;
    document.body.appendChild(ov);
    ov.onclick = (e) => {
      if (e.target.closest('.peak-reveal-practice')) return;
      closePeakReveal();
    };
  }
  _peakRevealClose = opts.onClose || null;
  const gift = opts.icon === 'gift' || (opts.icon !== 'peak' && !hasReward);
  const pick = ov.querySelector('#peak-reveal-pick');
  if (pick) pick.src = gift ? 'image/gift.png' : 'image/peak.svg';
  const lbl = ov.querySelector('#peak-reveal-label');
  if (lbl) {
    const text = opts.labelText != null ? opts.labelText : (hasReward ? '+' + amount + ' 피크' : '');
    lbl.textContent = text;
    lbl.style.visibility = text ? 'visible' : 'hidden';
    lbl.classList.toggle('peak-reveal-label--up', hasReward);
  }
  const btn = ov.querySelector('#peak-reveal-btn');
  if (btn) {
    btn.textContent = opts.buttonText || '바로 사용하기';
    btn.onclick = opts.onButton || (() => { location.href = 'training.html'; });
  }
  const btn2 = ov.querySelector('#peak-reveal-btn2');
  if (btn2) {
    if (opts.button2Text) {
      btn2.textContent = opts.button2Text;
      btn2.onclick = opts.onButton2 || closePeakReveal;
      btn2.style.display = '';
    } else {
      btn2.style.display = 'none';
    }
  }
  const sub = ov.querySelector('#peak-reveal-sub');
  if (sub) {
    sub.textContent = opts.subText || '';
    sub.style.display = opts.subText ? '' : 'none';
  }
  ov.style.display = 'flex';
  // 애니메이션 재트리거
  ov.classList.remove('show');
  void ov.offsetWidth;
  ov.classList.add('show');
}

let _peakRevealClose = null;
function closePeakReveal() {
  const ov = document.getElementById('peak-reveal-overlay');
  if (ov) {
    ov.classList.remove('show');
    setTimeout(() => { ov.style.display = 'none'; }, 250);
  }
  const cb = _peakRevealClose;
  _peakRevealClose = null;
  if (typeof cb === 'function') cb();
}

// 중단 경고 모달 (진행·주법·튜토리얼 공통). onConfirm = 실제 나가기 동작.
// opts로 문구만 갈아끼운다 — 디자인은 항상 동일.
//   confirmOnPrimary: true면 오른쪽(primary) 버튼이 onConfirm을 실행하고 왼쪽은 닫기만 함(진입 확인용, 왼쪽은 회색 중립 톤)
//   sfx: 열릴 때 소리 파일(기본 'cancel.mp3', null이면 무음)
let _leavePracticeOpen = false;
function showLeavePracticeModal(onConfirm, opts) {
  opts = opts || {};
  if (opts.sfx !== null) _playSfx(opts.sfx || 'cancel.mp3');
  let ov = document.getElementById('leave-practice-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'leave-practice-overlay';
    ov.className = 'leave-practice-overlay';
    ov.innerHTML = `
      <div class="leave-practice-modal">
        <div class="leave-practice-title" id="leave-practice-title"></div>
        <div class="leave-practice-desc" id="leave-practice-desc"></div>
        <div class="leave-practice-actions">
          <button class="leave-practice-btn leave-practice-btn--ghost" id="leave-practice-stop"></button>
          <button class="leave-practice-btn leave-practice-btn--primary" id="leave-practice-continue"></button>
        </div>
      </div>`;
    document.body.appendChild(ov);
  }
  ov.querySelector('#leave-practice-title').textContent = opts.title || '연습을 그만두시겠어요?';
  ov.querySelector('#leave-practice-desc').innerHTML    = opts.desc  || (getPlan() === 'pro'
    ? '지금 나가면 연습이 종료돼요.'                          // 유료: 피크 소모 없음
    : '지금 나가면 다시 연습할 때<br>피크를 사용해야 해요.');   // 무료
  ov.querySelector('#leave-practice-stop').textContent     = opts.stopText     || '그만할래요';
  ov.querySelector('#leave-practice-continue').textContent = opts.continueText || '계속할래요';
  ov.style.display = 'flex';
  _leavePracticeOpen = true;
  // 통통 튀는 등장 애니메이션 재트리거 (재오픈 시에도 재생)
  const modal = ov.querySelector('.leave-practice-modal');
  if (modal) {
    modal.classList.toggle('leave-practice-modal--entry', !!opts.confirmOnPrimary);
    modal.style.animation = 'none'; void modal.offsetWidth; modal.style.animation = '';
  }
  const close = () => { ov.style.display = 'none'; _leavePracticeOpen = false; };
  if (opts.confirmOnPrimary) {
    ov.querySelector('#leave-practice-stop').onclick     = () => { _playSfx('cancel.mp3'); close(); };
    ov.querySelector('#leave-practice-continue').onclick  = () => { _playConfirmSfx(); close(); onConfirm(); };
  } else {
    ov.querySelector('#leave-practice-stop').onclick     = () => { close(); onConfirm(); };
    ov.querySelector('#leave-practice-continue').onclick  = () => { _playConfirmSfx(); close(); };
  }
}
function isLeavePracticeOpen() { return _leavePracticeOpen; }
function hideLeavePracticeModal() {
  const ov = document.getElementById('leave-practice-overlay');
  if (ov) ov.style.display = 'none';
  _leavePracticeOpen = false;
}

// ── 사용 통계 (이미지 저장 / 공유 횟수) ───────────────────────
// 로컬 카운터(localStorage) 기반 + subscriptions.stat_images/stat_shares 동기화
const STATS_KEY = 'chorditor_stats';

function getStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
    return { images: raw?.images || 0, shares: raw?.shares || 0, notes: raw?.notes || 0 };
  } catch (e) {
    return { images: 0, shares: 0, notes: 0 };
  }
}

function incrementStat(key) {
  if (key !== 'images' && key !== 'shares' && key !== 'notes') return;
  // 튜토리얼 중 만든 노트·저장한 이미지는 실습이라 누적 통계에 넣지 않는다.
  // 넣으면 노트 생성 퀘스트가 유저가 아무것도 안 만들었는데 달성되고,
  // 프로필의 누적 수치도 실제와 어긋난다. 샌드박스는 튜토리얼이 끝나면 사라지므로
  // 여기서 세어둔 값과 실제 노트 목록이 영영 맞지 않게 된다.
  // XP도 같이 건너뛴다 — 실습 행동에 보상을 주는 자리가 아니다(보상은 스텝 완료로 준다).
  if (typeof isTutorialSandbox === 'function' && isTutorialSandbox()) return;
  try {
    const s = getStats();
    s[key] = (s[key] || 0) + 1;
    localStorage.setItem(STATS_KEY, JSON.stringify(s));
    syncStatsToDB();
    addXp(key === 'images' ? BEHAVE_XP.image : (key === 'notes' ? BEHAVE_XP.note : BEHAVE_XP.share)); // 행동형 XP
  } catch (e) {}
}

// sync_user_stats RPC = 서버측 GREATEST 병합. 블라인드 덮어쓰기 금지
// (재설치/데이터삭제로 로컬이 0인 상태에서 서버 누적값이 초기화되던 버그 방지).
// 병합 결과가 로컬보다 크면 로컬도 끌어올린다 — 이 값이 유일한 복원 경로다.
async function syncStatsToDB() {
  const s = getStats();
  const r = await _peakRpc('sync_user_stats', {
    p_images: s.images, p_shares: s.shares, p_notes: s.notes,
  });
  if (!r) return; // RPC 실패/비로그인 → 로컬만 유지, 다음 호출 때 재시도
  if ((r.images || 0) > s.images || (r.shares || 0) > s.shares || (r.notes || 0) > s.notes) {
    localStorage.setItem(STATS_KEY, JSON.stringify({
      images: Math.max(s.images, r.images || 0),
      shares: Math.max(s.shares, r.shares || 0),
      notes:  Math.max(s.notes,  r.notes  || 0),
    }));
  }
}

let _lastPlanRefresh = 0;
async function refreshPlanFromDB() {
  const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
  if (!stored) return;
  try { if (!JSON.parse(stored)?.access_token) return; } catch { return; }
  const now = Date.now();
  if (now - _lastPlanRefresh < 30_000) return;
  _lastPlanRefresh = now;
  try { await fetchWebPlan(); } catch(e) {}
}

// ── Supabase 클라이언트 ───────────────────────────────────────
let _supabase = null;

async function initSupabase() {
  if (!window.supabase) { console.warn('[Supabase] 라이브러리 로드 안됨'); return; }

  if (window.Capacitor?.isNativePlatform()) {
    _supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
  } else {
    _supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  }

  // Android: OAuth 콜백 딥링크 리스닝
  if (window.Capacitor?.isNativePlatform()) {
    const CapApp = window.Capacitor?.Plugins?.App;
    if (CapApp) {
      CapApp.addListener('appUrlOpen', async ({ url }) => {
        // iOS 공유 링크 딥링크(chorditor://import?code=…) — Android는 MainActivity가 직접 전달하므로 중복 처리 방지로 iOS만
        if (_isIOSNative() && url?.startsWith('chorditor://import')) {
          let code = null;
          try { code = new URL(url.replace('chorditor://', 'https://x.com/')).searchParams.get('code'); } catch (_) {}
          if (code && window._handleShareImport) window._handleShareImport(code);
          return;
        }
        if (!url?.includes('auth-callback')) return;
        try {
          const fakeBase = 'https://x.com/';
          const urlObj   = new URL(url.replace('com.chorditor.app://', fakeBase));
          const code = urlObj.searchParams.get('code');
          const hash = new URLSearchParams((url.split('#')[1] || ''));
          const at = hash.get('access_token');
          const rt = hash.get('refresh_token');
          let session = null;
          if (code) {
            const { data } = await _supabase.auth.exchangeCodeForSession(code);
            session = data?.session;
          } else if (at && rt) {
            const { data } = await _supabase.auth.setSession({ access_token: at, refresh_token: rt });
            session = data?.session;
          }
          if (session?.user) {
            if (window._RC) await window._RC.logIn({ appUserID: session.user.id }).catch(() => {});
            await fetchWebPlan();
            if (typeof renderAuthUI === 'function') renderAuthUI(session.user);
            const CapBrowser = window.Capacitor?.Plugins?.Browser;
            if (CapBrowser) await CapBrowser.close().catch(() => {});
          }
        } catch(e) { console.error('[Auth] 딥링크 처리 실패:', e); }
      });
    }
  }

  // 인증 상태 변화 감지
  _supabase.auth.onAuthStateChange(async (event, session) => {
    if (session?.user) {
      analytics.setUserId(session.user.id);
      // UI 먼저 갱신 (plan/RC 네트워크 대기에 막혀 무한로딩 걸리지 않도록)
      if (typeof renderAuthUI === 'function') renderAuthUI(session.user);
      // 세션 복원/재접속 시에도 SIGNED_IN이 발생할 수 있어 자동 home 이동은 하지 않음
      // (신규 로그인은 redirectTo=home.html로 직접 진입, 재접속은 온보딩 화면 유지)
      if (!window.Capacitor && event === 'SIGNED_IN') {
        _authReady = true;
      }
      if (window._RC) window._RC.logIn({ appUserID: session.user.id }).catch(() => {});
      fetchWebPlan().catch(() => {});
    } else {
      analytics.clearUserId();
      setPlan('free');
      if (typeof renderAuthUI === 'function') renderAuthUI(null);
    }
  });

  // 기존 세션 복원 (웹 전용)
  if (!window.Capacitor?.isNativePlatform()) {
    let session = null;
    try {
      ({ data: { session } } = await _supabase.auth.getSession());
    } catch(e) { console.warn('[Supabase] getSession 실패:', e); }
    if (session?.user) {
      _authReady = true;
      analytics.setUserId(session.user.id);
      // UI 먼저 갱신, plan/RC는 백그라운드 (네트워크 대기로 무한로딩 방지)
      if (typeof renderAuthUI === 'function') renderAuthUI(session.user);
      if (window._RC) window._RC.logIn({ appUserID: session.user.id }).catch(() => {});
      fetchWebPlan().catch(() => {});
    } else {
      if (typeof renderAuthUI === 'function') renderAuthUI(null);
    }
  }
}

// ── 세션 저장 ─────────────────────────────────────────────────
function saveSessionToStorage(rawJson) {
  const session = {
    access_token:  rawJson.access_token,
    refresh_token: rawJson.refresh_token,
    token_type:    rawJson.token_type || 'bearer',
    expires_in:    rawJson.expires_in || 3600,
    expires_at:    rawJson.expires_at || Math.floor(Date.now() / 1000) + (rawJson.expires_in || 3600),
    user:          rawJson.user,
  };
  localStorage.setItem(SUPABASE_STORAGE_KEY, JSON.stringify(session));
  _ensureDataOwner(session.user && session.user.id);   // 1.5.3: 다른 계정으로 로그인했으면 이전 계정 기기 기록을 지움(세션은 남김)
  return session;
}

// ── 프로모션 쿠폰 플랜 만료일 캐시 ────────────────────────────
// get_my_plan은 'pro' 문자열만 반환해서 결제 pro와 프로모션 pro를 구분할 수 없다.
// 플랜 시트의 자동갱신 안내를 분기하려면 출처를 알아야 하므로 만료일을 따로 캐싱.
const PROMO_UNTIL_KEY = 'chorditor_promo_until';

// 플랜 시트 하단 안내(결제 구독 기본값). 프로모션 유저에겐 다른 문구로 교체된다.
const PLAN_CANCEL_INFO_DEFAULT = '구독은 결제일 기준 결제 주기(월간 또는 연간)에 따라 자동으로 갱신되며, 갱신 24시간 전까지 언제든 해지할 수 있습니다. 해지는 Google Play 스토어 > 구독 메뉴에서 가능합니다.';
// iOS: 결제는 구매 확인 시 Apple ID로 청구, 구독 기간 종료 24시간 전까지 해지하지 않으면 자동 갱신, 설정에서 관리·해지(App Store 심사 요구 안내)
const PLAN_CANCEL_INFO_IOS = '구독 결제는 구매 확인 시 Apple ID 계정으로 청구되며, 현재 구독 기간이 끝나기 최소 24시간 전에 해지하지 않으면 같은 기간으로 자동 갱신됩니다. 구독 관리와 해지는 구매 후 설정 > Apple ID(내 이름) > 구독에서 언제든 할 수 있습니다.';

// 유효한 프로모션 플랜이면 만료 Date, 아니면 null (만료 시각 지나면 자동 무효)
function getPromoUntil() {
  const v = localStorage.getItem(PROMO_UNTIL_KEY);
  if (!v) return null;
  const d = new Date(v);
  return d > new Date() ? d : null;
}
function setPromoUntil(iso) {
  if (iso) localStorage.setItem(PROMO_UNTIL_KEY, iso);
  else localStorage.removeItem(PROMO_UNTIL_KEY);
}

async function _fetchPromoUntil(accessToken) {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    const userId = stored ? JSON.parse(stored)?.user?.id : null;
    if (!userId) return;
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&select=promo_plan,promo_expires_at`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': 'Bearer ' + accessToken } }
    );
    if (!resp.ok) return;
    const row = (await resp.json())?.[0];
    setPromoUntil(row?.promo_plan && row?.promo_expires_at ? row.promo_expires_at : null);
  } catch(e) { console.warn('[Plan] promo 만료일 조회 실패:', e); }
}

// ── 프로모션 만료 임박/종료 알림 ───────────────────────────────
// 홈 진입 시(출석 완료 후) 1회. D-3/D-1 각 1회 + 만료 직후 1회.
// 상태는 promo_expires_at(만료 시각) 기준으로 리셋되므로 연장 시 자동 재무장된다.
const PROMO_NOTIFY_KEY = 'chorditor_promo_notify';
const PROMO_WARN_DAYS  = [3, 1]; // 내림차순

function _loadPromoNotifyState() {
  try { return JSON.parse(localStorage.getItem(PROMO_NOTIFY_KEY) || 'null'); }
  catch (_) { return null; }
}
function _savePromoNotifyState(s) {
  localStorage.setItem(PROMO_NOTIFY_KEY, JSON.stringify(s));
}

// true 반환 시 모달을 띄운 것 — 호출부(checkAndShowNotice)에서 다른 팝업과 중첩 방지에 사용.
function checkPromoExpiryNotice() {
  const until = getPromoUntil();

  if (until) {
    const untilIso = until.toISOString();
    let state = _loadPromoNotifyState();
    const daysLeft = Math.ceil((until - Date.now()) / 86400000);

    if (!state || state.expiresAt !== untilIso) {
      // 새 만료 시각(신규 발급 또는 연장) → 재무장.
      // 등록 시점에 이미 3일 미만 남은 짧은 쿠폰은 D-3/D-1 경고를 스킵한다
      // (예: 1일권은 등록 즉시 "내일 끝나요"가 뜨는 게 무의미함). 종료 직후 알림은 그대로 유지.
      state = { expiresAt: untilIso, seen: daysLeft < 3 ? [...PROMO_WARN_DAYS] : [], expiredNotified: false };
    }

    for (const threshold of PROMO_WARN_DAYS) {
      if (daysLeft <= threshold && !state.seen.includes(threshold)) {
        state.seen.push(threshold);
        _savePromoNotifyState(state);
        _showPromoExpiryModal('warn', daysLeft);
        return true;
      }
    }
    _savePromoNotifyState(state);
    return false;
  }

  // 프로모션이 더 이상 유효하지 않음 — 직전까지 추적 중이었다면(=쿠폰을 받았던 적이 있으면) 종료 1회 안내
  const state = _loadPromoNotifyState();
  if (state && !state.expiredNotified) {
    localStorage.removeItem(PROMO_NOTIFY_KEY); // 다음 쿠폰을 위해 완전히 초기화
    _showPromoExpiryModal('expired');
    return true;
  }
  return false;
}

function _showPromoExpiryModal(kind, daysLeft) {
  const icon  = kind === 'expired' ? 'calendar-x' : 'clock';
  const title = kind === 'expired' ? 'Pro 이용 기간이 끝났어요' : `Pro 이용 기간이 ${daysLeft}일 남았어요`;
  const msg   = kind === 'expired'
    ? '프로모션으로 받은 Pro 혜택이 종료됐어요. 계속 이용하시려면 업그레이드해주세요.'
    : `Pro 혜택이 ${daysLeft}일 뒤 종료돼요. 계속 이용하시려면 업그레이드해주세요.`;

  const iconEl = document.getElementById('promo-expiry-modal-icon');
  if (iconEl) iconEl.innerHTML = `<i data-lucide="${icon}"></i>`;
  const titleEl = document.getElementById('promo-expiry-modal-title');
  if (titleEl) titleEl.textContent = title;
  const msgEl = document.getElementById('promo-expiry-modal-message');
  if (msgEl) msgEl.textContent = msg;
  document.getElementById('promo-expiry-modal-overlay')?.classList.remove('hidden');
  if (typeof lucide !== 'undefined') lucide.createIcons();
  if (typeof analytics !== 'undefined') analytics.track('promo_expiry_notice_shown', { kind, days_left: daysLeft ?? null });
}
function closePromoExpiryModal() {
  document.getElementById('promo-expiry-modal-overlay')?.classList.add('hidden');
}
function promoExpiryUpgrade() {
  _playConfirmSfx();
  closePromoExpiryModal();
  if (typeof openPlanSheet === 'function') openPlanSheet('promo_expiry_notice');
}

// 쿠폰 사용 직후 등 즉시 갱신이 필요할 때 호출
async function refreshPromoUntil() {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    const token = stored ? JSON.parse(stored)?.access_token : null;
    if (token) await _fetchPromoUntil(token);
  } catch(_) {}
}

// ── 플랜 fetch ────────────────────────────────────────────────
async function fetchPlanWithToken(accessToken) {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_my_plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON,
        'Authorization': 'Bearer ' + accessToken,
      },
      body: '{}',
    });
    if (resp.ok) {
      const plan = await resp.json();
      if (plan) {
        // _rcConfirmedPro(RC가 "이번 세션에" 직접 확인한 pro)일 때만 서버의 stale free값을
        // 무시하고 self-heal한다 — 구매 직후 set_my_plan RPC 반영 지연 시 재접속마다 기능이
        // 잠기는 버그 대응. localStorage의 그냥 오래된 'pro' 캐시를 기준으로 삼으면 안 됨:
        // revenuecat-webhook이 실제 취소/환불로 DB를 정상적으로 free로 내렸는데 이 가드가
        // 그걸 다시 pro로 되돌려버리는 사고가 났었음(2026-09-01 발견, DB가 도로 pro로 남음).
        if (_rcConfirmedPro && plan !== 'pro') {
          updateSupabasePlan('pro').catch(() => {});
        } else {
          setPlan(plan);
        }
      }
      // pro일 때만 출처 확인 (free/standard는 프로모션일 수 없음)
      if (plan === 'pro' || getPlan() === 'pro') await _fetchPromoUntil(accessToken);
      else setPromoUntil(null);
    }
  } catch(e) { console.warn('[Auth] fetchPlanWithToken 실패:', e); }
}

async function fetchWebPlan() {
  if (window.Capacitor?.isNativePlatform()) {
    try {
      const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
      if (!stored) return;
      const session = JSON.parse(stored);
      if (session.access_token) await fetchPlanWithToken(session.access_token);
    } catch(e) { console.warn('[Auth] fetchWebPlan(Android) 실패:', e); }
    return;
  }
  if (!_supabase) return;
  try {
    const { data, error } = await _supabase.rpc('get_my_plan');
    if (!error && data) {
      setPlan(data);
      if (data === 'pro') await refreshPromoUntil();
      else setPromoUntil(null);
    }
  } catch(e) { console.warn('[Supabase] fetchWebPlan 실패:', e); }
}

// ── 인증 상태 ─────────────────────────────────────────────────
let _authReady    = false;
let _authResolve  = null;
const _authPromise = new Promise(resolve => { _authResolve = resolve; });

// ── iOS Google 로그인 (SocialLogin) ────────────────────────────
// iOS는 GoogleAuth(Capacitor 6용, SPM 비호환) 대신 SocialLogin 사용. 안드로이드 경로는 그대로.
// iOS 구글 SDK는 nonce를 ID 토큰에 넣으므로: 해시는 구글에, 원본은 Supabase에 보내야 검증을 통과한다.
let _iosGoogleInited = false;
function _isIOSNative() { return window.Capacitor?.getPlatform?.() === 'ios'; }

// 네이티브 이미지 저장 공용 진입점. items: [{ base64, fileName }] → 저장(공유)된 개수, 취소면 0.
// 안드로이드: SaveImage 플러그인(갤러리 직접 저장). iOS: SaveImage 플러그인이 없어 공유 시트(→ "이미지 저장")로 대체.
// ⚠ iOS는 사용자 제스처 직후에만 share가 열려 await가 길면 NotAllowedError 가능(docs/ios-build.md §11 #2).
async function saveImagesToDevice(items) {
  if (!_isIOSNative()) {
    for (const it of items) await window.Capacitor.Plugins.SaveImage.saveToGallery(it);
    return items.length;
  }
  const files = items.map(it => {
    const bin = atob(it.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], it.fileName, { type: 'image/png' });
  });
  if (!navigator.canShare?.({ files })) throw new Error('이 기기에서는 이미지 공유를 지원하지 않습니다.');
  try {
    await navigator.share({ files });
    return files.length;
  } catch (e) {
    if (e?.name === 'AbortError') return 0; // 사용자가 공유 시트를 닫음
    throw e;
  }
}
async function iosGoogleSignIn() {
  const SocialLogin = window.Capacitor?.Plugins?.SocialLogin;
  if (!SocialLogin) throw new Error('GoogleAuth 플러그인을 찾을 수 없습니다.');
  if (!_iosGoogleInited) {
    await SocialLogin.initialize({ google: {
      iOSClientId: '495859421223-8r885stvann74g1p7knuso7g6r1rmpm0.apps.googleusercontent.com',
      iOSServerClientId: '495859421223-rkjalna3ckhslfrk12gvbehn69o9j4qe.apps.googleusercontent.com',
      mode: 'online',
    } });
    _iosGoogleInited = true;
  }
  const _hex = (buf) => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  const nonce = _hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashedNonce = _hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  const res = await SocialLogin.login({
    provider: 'google',
    // forcePrompt: 플러그인이 기기에 남은 이전 구글 로그인을 복원(restorePreviousSignIn)하면 새 nonce가 토큰에 안 들어가
    // Supabase가 nonce 불일치로 거절한다 → 항상 계정 선택 경로(signIn)로 가게 한다.
    options: { scopes: ['email', 'profile'], nonce: hashedNonce, forcePrompt: true },
  });
  return { idToken: res?.result?.idToken ?? null, nonce };
}

// iOS Apple 로그인 — SocialLogin 플러그인. 논스(nonce)는 Google과 동일하게 해시값은 플러그인에, 원문은 Supabase에 전달.
// (유료 개발자 계정의 Sign in with Apple capability + Supabase Apple provider 설정이 있어야 동작)
let _iosAppleInited = false;
async function iosAppleSignIn() {
  const SocialLogin = window.Capacitor?.Plugins?.SocialLogin;
  if (!SocialLogin) throw new Error('SocialLogin 플러그인을 찾을 수 없습니다.');
  if (!_iosAppleInited) {
    await SocialLogin.initialize({ apple: {} });
    _iosAppleInited = true;
  }
  const _hex = (buf) => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  const nonce = _hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashedNonce = _hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  const res = await SocialLogin.login({
    provider: 'apple',
    options: { scopes: ['email', 'name'], nonce: hashedNonce },
  });
  return { idToken: res?.result?.idToken ?? null, nonce };
}

// ── Google 로그인 (공통 코어) ──────────────────────────────────
async function signInWithGoogle() {
  if (!_supabase) { console.error('[Auth] Supabase 미초기화'); return; }
  analytics.track('login_started', { method: 'google' });
  if (window.Capacitor?.isNativePlatform()) {
    try {
      const _ios = _isIOSNative();
      const GoogleAuth = window.Capacitor?.Plugins?.GoogleAuth;
      if (!_ios && !GoogleAuth) throw new Error('GoogleAuth 플러그인을 찾을 수 없습니다.');
      if (!_ios) await GoogleAuth.initialize({
        clientId: '495859421223-rkjalna3ckhslfrk12gvbehn69o9j4qe.apps.googleusercontent.com',
        scopes: ['profile', 'email'],
        grantOfflineAccess: true,
      });
      let idToken, _nonce = null;
      if (_ios) {
        ({ idToken, nonce: _nonce } = await iosGoogleSignIn());
      } else {
        const googleUser = await GoogleAuth.signIn();
        idToken = googleUser?.authentication?.idToken ?? googleUser?.idToken;
      }
      if (!idToken) throw new Error('ID 토큰을 받지 못했습니다.');
      const rawResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON },
        body: JSON.stringify(_nonce
          ? { provider: 'google', id_token: idToken, nonce: _nonce }
          : { provider: 'google', id_token: idToken }),
      });
      const rawJson = await rawResp.json();
      if (!rawResp.ok) throw new Error(rawJson?.error_description || 'Supabase 인증 실패');
      const session = saveSessionToStorage(rawJson);
      if (session.user) {
        analytics.setUserId(session.user.id);
        analytics.track('sign_in', { method: 'google' });
        if (window._RC) await window._RC.logIn({ appUserID: session.user.id }).catch(() => {});
        await fetchPlanWithToken(session.access_token);
        if (typeof renderAuthUI === 'function') renderAuthUI(session.user);
      }
    } catch(e) {
      const msg = e?.message || '';
      if (!msg.includes('cancel')) console.error('[Auth] Google 로그인 실패:', e);
    }
  } else {
    await _supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname }
    });
  }
}

async function signInWithApple() {
  if (!_supabase) { console.error('[Auth] Supabase 미초기화'); return; }
  await _supabase.auth.signInWithOAuth({
    provider: 'apple',
    options: { redirectTo: location.origin + location.pathname }
  });
}

// 로그아웃 시 이전 계정의 데이터가 기기에 남지 않게 한다(노트·통계·퀘스트·출석·피크 등 전부).
// 지울 키를 나열하지 않고 "남길 키"만 나열한다 — 나중에 추가되는 키도 기본으로 지워져서 새 계정으로 새지 않는다.
// 남기는 것: 기기 설정(언어·효과음·알림 권한·푸시 토큰 캐시)과 분석용 익명 식별자·실험 배정(계정과 무관한 기기 단위).
const _DEVICE_KEEP_KEYS = new Set([
  'app_lang', 'sfx_volume', 'push_enabled', '_fcm_token',
  'push_off_src', 'push_choice_uid', 'push_perm_seen', 'push_pref_v2', 'push_choice_pending',
  'chorditor_anon_id', 'chorditor_session_id', 'chorditor_session_active', 'chorditor_session_appopen', 'chorditor_engaged_ms',
  'np_perf_log', 'chorditor_dbg_chip_pos', 'chorditor_combo_dev_unlock',
]);
const _DEVICE_KEEP_PREFIX = ['chorditor_ab_', 'CapacitorStorage.'];
function _wipeAccountLocalData() {
  try {
    const rm = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || _DEVICE_KEEP_KEYS.has(k) || _DEVICE_KEEP_PREFIX.some(p => k.startsWith(p))) continue;
      rm.push(k);
    }
    rm.forEach(k => localStorage.removeItem(k));
  } catch (_) {}
  try { sessionStorage.clear(); } catch (_) {}   // location.reload()로는 안 비워진다
}

// ── 기기 기록 주인 확인(1.5.3, 2026-12-17) ──
//  로그아웃·계정 변경 버튼은 위 _wipeAccountLocalData로 지우지만, 로그아웃 없이 계정이 바뀌는 경로(세션 만료 → 로그인 화면에서 다른 계정)는
//  이전 계정의 기기 기록(여정 진행·통계·노트 등)이 남은 채 새 계정으로 서버 동기화돼 섞였다(서버 기록은 큰 값만 남아 되돌릴 수 없음).
//  기기 기록의 주인 계정을 적어 두고, 지금 계정이 주인과 다르면 다른 코드가 읽거나 올리기 전에 계정 기록을 지운다.
//   · 주인이 없으면(비로그인으로 쓰다 처음 로그인, 정상 로그아웃으로 이미 지워짐) 지우지 않고 그 계정을 주인으로 — 지금 동작 그대로
//   · 지울 때 남기는 것: 기기 설정(_DEVICE_KEEP_KEYS·_DEVICE_KEEP_PREFIX) + 로그인 세션(sb-…) — 세션까지 지우면 방금 한 로그인이 풀림.
//     sessionStorage(공유 링크·푸시 목적지 대기값)는 그대로 둠 — 로그인 직후 이어서 써야 하는 값
//  부르는 곳: 페이지 로드(아래, 웹 OAuth는 로그인 뒤 페이지를 새로 불러옴) + saveSessionToStorage(앱 로그인은 페이지 안에서 세션을 저장)
const _DATA_OWNER_KEY = 'chorditor_data_owner';
function _ensureDataOwner(uid) {
  if (!uid) return;
  try {
    const owner = localStorage.getItem(_DATA_OWNER_KEY);
    if (owner && owner !== uid) {
      const rm = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.startsWith('sb-') || _DEVICE_KEEP_KEYS.has(k) || _DEVICE_KEEP_PREFIX.some(p => k.startsWith(p))) continue;
        rm.push(k);
      }
      rm.forEach(k => localStorage.removeItem(k));
    }
    localStorage.setItem(_DATA_OWNER_KEY, uid);
  } catch (_) {}
}
try { _ensureDataOwner(getStoredAuth().userId); } catch (_) {}

// 서버에 못 올라간 노트(오프라인 등)가 있으면 지우기 전에 한 번 더 올린다(세션이 살아 있는 동안에만 가능). 최대 4초.
async function _flushPendingProjects() {
  try {
    const pending = _projPendingGet();
    if (!pending.size && !_projDelGet().size) return;   // 못 올린 노트도, 못 지운 노트도 없음
    const list = loadProjects().filter(p => pending.has(p.id));
    await Promise.race([_syncProjectsToDB(list, []), new Promise(r => setTimeout(r, 4000))]);
  } catch (_) {}
}

// opts.accountDeleted: 계정 삭제 직후 — 서버 계정이 이미 없어서 노트 업로드·푸시 토큰 삭제는 실패할 뿐이라 건너뛴다(최대 7초 대기 제거)
async function signOutWeb(opts) {
  const accountDeleted = !!(opts && opts.accountDeleted);
  analytics.track('sign_out', {});
  analytics.clearUserId();
  if (!accountDeleted) {
    await _flushPendingProjects();
    await _deletePushTokenRow();   // 세션을 지우기 전에(삭제 요청에 토큰이 필요)
  }
  // 튜토리얼 로컬 미러(진행도·A/B 배정)는 user_id로 키잉되지 않는다 —
  // 안 지우면 같은 기기의 다음 계정이 그대로 물려받는다.
  if (typeof Tutorial !== 'undefined') Tutorial.clearLocal();
  if (window.Capacitor?.isNativePlatform()) {
    try {
      const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
      if (stored) {
        const session = JSON.parse(stored);
        fetch(`${SUPABASE_URL}/auth/v1/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON, 'Authorization': 'Bearer ' + session.access_token },
        }).catch(() => {});
      }
    } catch(e) {}
    // iOS: 구글 SDK에 남은 로그인 기록도 해제(안 지우면 다음 로그인이 이전 계정 복원 경로로 간다)
    if (_isIOSNative()) {
      try { await window.Capacitor?.Plugins?.SocialLogin?.logout({ provider: 'google' }); } catch (_) {}
    } else {
      // Android: 구글 로그인 기록도 해제(onboarding.js onboardingSwitchAccount와 동일) — 안 하면 다음 로그인 때
      // 계정 선택 없이 같은 구글 계정으로 바로 들어간다. 홈에선 플러그인 초기화 전일 수 있어 2초만 기다린다
      const GoogleAuth = window.Capacitor?.Plugins?.GoogleAuth;
      if (GoogleAuth) {
        try { await Promise.race([GoogleAuth.signOut().catch(() => {}), new Promise(r => setTimeout(r, 2000))]); } catch (_) {}
      }
    }
    localStorage.removeItem(SUPABASE_STORAGE_KEY);
    _wipeAccountLocalData();
    setPlan('free');
    if (typeof renderAuthUI === 'function') renderAuthUI(null);
    return;
  }
  if (!_supabase) return;
  await _supabase.auth.signOut();
  _wipeAccountLocalData();
  setPlan('free');
  if (typeof renderAuthUI === 'function') renderAuthUI(null);
}

// ── 강제 업데이트 ─────────────────────────────────────────────
function _compareVersion(v1, v2) {
  const clean = v => v.replace(/_.*$/, '');
  const p1 = clean(v1).split('.').map(Number);
  const p2 = clean(v2).split('.').map(Number);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const a = p1[i] ?? 0, b = p2[i] ?? 0;
    if (a < b) return -1;
    if (a > b) return 1;
  }
  return 0;
}

// 스토어 주소 — iOS는 App Store, 그 외(안드로이드·웹)는 Play 스토어.
// iOS 주소는 앱이 App Store에 출시된 뒤부터 열린다(TestFlight 중에는 열리지 않음).
// forReview: iOS 에서 리뷰 작성 화면으로 바로 가는 파라미터를 붙인다.
const IOS_APP_STORE_ID = '6829600015';
// 웹(앱 아님): 안드로이드 브라우저면 Play, 그 외(아이폰·아이패드·PC)는 App Store 다운로드 페이지 —
// 웹 유저는 거의 iOS 유저라 앱 설치로 유도한다(웹 사용자 줄이기). 웹은 리뷰 대신 설치가 목적이라 forReview를 무시.
function _storeUrl(forReview) {
  const platform = window.Capacitor?.getPlatform?.();
  if (platform === 'ios') {
    return 'https://apps.apple.com/app/id' + IOS_APP_STORE_ID + (forReview ? '?action=write-review' : '');
  }
  if (platform === 'android' || /Android/i.test(navigator.userAgent || '')) {
    return 'https://play.google.com/store/apps/details?id=com.chorditor.app';
  }
  return 'https://apps.apple.com/app/id' + IOS_APP_STORE_ID;
}

// 스토어 주소 열기. iOS 앱은 앱 안 브라우저 창(Browser 플러그인) 대신 App Store 앱으로 바로 넘긴다 —
// itms-apps:// 주소로 이동하면 Capacitor가 웹뷰 이동을 막고 시스템(App Store 앱)으로 연다.
function _openStoreUrl(url) {
  try {
    if (_isIOSNative()) { location.href = url.replace(/^https:\/\//, 'itms-apps://'); return; }
    if (window.Capacitor?.Plugins?.Browser) { window.Capacitor.Plugins.Browser.open({ url }); return; }
    window.open(url, '_blank');
  } catch (_) {
    try { window.open(url, '_blank'); } catch (__) {}
  }
}

function openPlayStore() {
  _openStoreUrl(_storeUrl());
}

// 설정 > 앱 리뷰 남기기 — iOS 앱은 App Store 리뷰 작성 화면, 안드로이드 앱은 Play 앱 페이지,
// 웹은 스토어 다운로드 페이지(설치 유도)
function openAppReview() {
  if (typeof analytics !== 'undefined') analytics.track('review_store_opened', { from: 'settings' });
  _openStoreUrl(_storeUrl(true));
}

// onboarding.html은 정적 마크업 있음 → 그대로 사용. 다른 페이지는 마크업이 없어
// 딥링크로 바로 진입해도 강제 업데이트가 노출되도록 동적 생성.
function _ensureForceUpdateOverlay() {
  let el = document.getElementById('force-update-overlay');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'onboarding-overlay hidden';
  el.id = 'force-update-overlay';
  el.innerHTML = `
    <div class="onboarding-card">
      <div class="onboarding-logo">CHORDITOR</div>
      <p class="onboarding-desc" style="margin-bottom:8px;">새로운 버전이 출시되었습니다.</p>
      <p class="onboarding-desc" style="font-size:13px;opacity:0.7;margin-bottom:24px;">계속 사용하려면 최신 버전으로 업데이트해 주세요.</p>
      <button class="onboarding-start-btn" onclick="openPlayStore()">업데이트 하기</button>
    </div>`;
  document.body.appendChild(el);
  return el;
}

// 온보딩 화면뿐 아니라 모든 페이지 진입(딥링크 포함)에서 체크 — initPushNotifications()와
// 같은 전역 DOMContentLoaded 훅에서 호출됨.
// 업데이트가 강제되면 true 반환 — 호출부는 이후 초기화/라우팅을 중단해야 함.
async function checkForceUpdate() {
  if (!window.Capacitor?.isNativePlatform()) return false;
  try {
    // 최소 버전은 플랫폼별 — iOS 는 min_version_ios(행이 없으면 강제하지 않음), 그 외는 min_version.
    const cfgKey = (window.Capacitor?.getPlatform?.() === 'ios') ? 'min_version_ios' : 'min_version';
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/app_config?key=eq.${cfgKey}&select=value`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${SUPABASE_ANON}` } }
    );
    if (!res.ok) return false;
    const data = await res.json();
    const minVersion = data?.[0]?.value;
    if (!minVersion) return false;
    if (_compareVersion(APP_VERSION, minVersion) < 0) {
      _ensureForceUpdateOverlay().classList.remove('hidden');
      return true;
    }
  } catch(e) {}
  return false;
}

// ── 앱 자체 공유(초대) ──────────────────────────────────────────
async function shareApp() {
  const url = _storeUrl();
  const text = I18N.t('Chorditor로 코드 진행을 만들고 연습해보세요!');
  const Share = window.Capacitor?.Plugins?.Share;
  try {
    if (Share) {
      await Share.share({ title: 'Chorditor', text, url });
    } else if (navigator.share) {
      await navigator.share({ title: 'Chorditor', text, url });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text + ' ' + url);
      if (typeof showTextToast === 'function') showTextToast('링크 복사됨!');
    }
    analytics.track('share_initiated', { type: 'app' });
  } catch (e) { /* 사용자가 공유 취소한 경우 등 — 무시 */ }
}

// ── 공유 모달: 코드 아래 아이콘 줄 (링크 복사 / OS 공유) ──────────
// home.js·user_project.js 양쪽 모두 openShareModal()이 share-code-input의
// dataset.shareUrl/projectName을 채워두면 이 두 함수가 그걸 그대로 씀 — 페이지별 중복 불필요.
async function copyShareUrl() {
  document.activeElement?.blur(); // 터치 후 :focus/:hover 눌림 상태로 고정되는 것 방지
  const el = document.getElementById('share-code-input');
  const url = el?.dataset.shareUrl || '';
  if (!url) return;
  if (navigator.clipboard) await navigator.clipboard.writeText(url).catch(() => _fallbackCopy(url));
  else _fallbackCopy(url);
  if (typeof showTextToast === 'function') showTextToast('현재 노트의 앱 링크를 복사했어요!');
  incrementStat('shares');
  analytics.track('share_initiated', { type: 'url' });

  // 복사 아이콘 → 체크 아이콘으로 잠깐 전환해서 복사 완료 피드백(팝 애니메이션은 CSS .copied)
  const btn = document.getElementById('share-copy-url-btn');
  if (btn && !btn.dataset.checking) {
    btn.dataset.checking = '1';
    btn.innerHTML = '<i data-lucide="check"></i>';
    btn.classList.add('copied');
    lucide.createIcons();
    setTimeout(() => {
      btn.innerHTML = '<i data-lucide="copy"></i>';
      btn.classList.remove('copied');
      lucide.createIcons();
      delete btn.dataset.checking;
    }, 1500);
  }
}

async function shareProjectViaOS() {
  document.activeElement?.blur(); // 터치 후 :focus/:hover 눌림 상태로 고정되는 것 방지
  const el = document.getElementById('share-code-input');
  const url = el?.dataset.shareUrl || '';
  if (!url) return;
  // 링크만 보낸다 — 문구(text)·제목(title)을 붙이면 카카오톡 등에 링크와 별개의 메시지가 한 번 더 전송됨.
  // 받는 쪽 미리보기(제목·설명·이미지)는 공유 페이지(share/index.html)의 og 태그가 채운다.
  const Share = window.Capacitor?.Plugins?.Share;
  try {
    if (Share) {
      await Share.share({ url });
    } else if (navigator.share) {
      await navigator.share({ url });
    } else {
      throw new Error('no share api');
    }
    incrementStat('shares');
    analytics.track('share_initiated', { type: 'native' });
  } catch (e) {
    // 사용자가 공유 창을 닫은 경우만 조용히 끝낸다(Android/iOS 플러그인 "Share canceled", 웹 AbortError).
    const msg = String(e?.message || e || '');
    if (/cancel/i.test(msg) || e?.name === 'AbortError') return;
    // 그 외 실패(공유 창이 안 뜸 등)는 이전처럼 삼키지 않는다 — 원인을 logcat에 남기고, 링크를 복사해 공유는 이어지게 한다.
    console.warn('[share] native share failed:', msg);
    if (navigator.clipboard) await navigator.clipboard.writeText(url).catch(() => _fallbackCopy(url));
    else _fallbackCopy(url);
    if (typeof showTextToast === 'function') showTextToast('공유 창을 열지 못해 링크를 복사했어요.');
    analytics.track('share_failed', { type: 'native', reason: msg.slice(0, 120) });
  }
}

// ── 공유 링크/코드로 앱 진입 (Android Activity → WebView, 또는 ?share=/?c= URL) ──
// 어느 페이지(onboarding/home/user_project)에서 도착하든 일단 세션스토리지에 저장만 해두고,
// 실제 처리(코드 파싱 → 새 프로젝트 생성 → 그 프로젝트로 즉시 이동)는 home.js/user_project.js의
// _consumePendingShareCode()가 담당 — 로그인 전(onboarding)에 도착해도 로그인 완료 후
// home.html에서 자동으로 이어서 처리됨(모달로 "기존/새 노트" 선택 안 시킴, 무조건 새 노트로 생성).
const PENDING_SHARE_CODE_KEY = 'np_pending_share_code';
window._handleShareImport = function(rawCode) {
  sessionStorage.setItem(PENDING_SHARE_CODE_KEY, rawCode);
  window._shareEntryHold = true; // 홈: 공지·출석 등 자동 팝업을 홈 탭 복귀 때까지 보류(home.js checkAndShowNotice)
  if (typeof _consumePendingShareCode === 'function') _consumePendingShareCode();
  // 코드 사전은 처리 함수가 없는 별도 페이지 — 저장만 해두면 홈에 갈 때까지 노트가 안 생기므로 홈으로 보내 즉시 처리시킨다
  // (코드 에디터는 작업 중인 코드가 날아갈 수 있어 보내지 않음 — 홈에 돌아갈 때 처리됨)
  else if (_currentPageName() === 'library.html') location.href = 'home.html';
};

// ── RevenueCat (인앱 결제) ─────────────────────────────────────
const REVENUECAT_ANDROID_KEY = 'goog_KNGCSoBxhHnHfZuTVgJoNKglKhM';
const REVENUECAT_IOS_KEY     = 'appl_TtyeVcbMbcFMLgjHwOMvgZwhZEi';   // 공개 SDK 키(앱에 들어가는 값). RevenueCat 'Chorditor iOS'(App Store) 앱
const ENTITLEMENT_PRO  = 'pro_entitlement';
const PRODUCT_PRO      = 'pro_monthly';
const PRODUCT_PRO_YEARLY = 'pro_yearly'; // Play Console/RevenueCat에 상품 등록 필요(배포 전 확인)

let _billingReady = Promise.resolve();

async function initBilling() {
  if (!window.Capacitor?.isNativePlatform()) return;
  _billingReady = (async () => {
    const Purchases = window.Capacitor?.Plugins?.Purchases;
    if (!Purchases) { console.warn('[Billing] Purchases 플러그인 없음'); return; }
    window._RC = Purchases;
    await Purchases.configure({ apiKey: _isIOSNative() ? REVENUECAT_IOS_KEY : REVENUECAT_ANDROID_KEY });   // 플랫폼마다 키가 다름(iOS appl_ / 안드로이드 goog_)
  })();
  try { await _billingReady; }
  catch(e) { console.warn('[Billing] initBilling 실패:', e); }
}

// RC(RevenueCat)가 "이번 세션에" pro 엔타이틀먼트를 직접 확인했는지 — fetchPlanWithToken()의
// self-heal 가드가 이 플래그만 보게 해서, 로컬 localStorage에 남아있는 stale 'pro' 캐시를
// "RC가 방금 확인한 진짜 pro"로 오인하는 사고를 막는다(2026-09-01, 아래 버그 참고).
let _rcConfirmedPro = false;

async function syncPlanFromBilling() {
  if (!window._RC) return;
  try {
    const { customerInfo } = await window._RC.getCustomerInfo();
    const active = customerInfo?.entitlements?.active || {};
    let newPlan;
    // ⚠ pro가 아니면 그냥 return하고 setPlan('free')를 안 하는 이유: 프로모션 쿠폰으로
    // 받은 pro는 RC 결제 엔타이틀먼트가 아니라서 여기서 무조건 free로 내리면 프로모션
    // pro 유저를 잘못 강등시킴. 결제 취소로 인한 free 반영은 revenuecat-webhook이
    // DB에 써주고, fetchPlanWithToken()이 그걸 읽어서 반영한다.
    if (active[ENTITLEMENT_PRO]) { newPlan = 'pro'; _rcConfirmedPro = true; }
    else return;
    setPlan(newPlan);
    await updateSupabasePlan(newPlan);
  } catch(e) { console.warn('[Billing] syncPlanFromBilling 실패:', e); }
}

async function updateSupabasePlan(plan) {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!stored) return;
    const session = JSON.parse(stored);
    if (!session.access_token) return;
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/set_my_plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON,
        'Authorization': 'Bearer ' + session.access_token,
      },
      body: JSON.stringify({ new_plan: plan }),
    });
    if (!resp.ok) console.error('[Billing] updateSupabasePlan RPC 실패:', resp.status);
  } catch(e) { console.error('[Billing] updateSupabasePlan 네트워크 오류:', e); }
}

// ── 플랜 바텀시트 & 결제 함수 ────────────────────────────────

// iOS 결제 도움말 — 마크업의 기본 문구는 Google Play 기준이라 iOS에서는 열 때 Apple ID·설정 기준으로 교체
const BILLING_FAQ_IOS = [
  ['결제는 어떤 계정으로 청구되나요?', 'App Store에 로그인된 Apple ID로 결제됩니다.'],
  ['구독 취소는 어떻게 하나요?', '설정 → 상단의 내 이름 → 구독에서 Chorditor를 선택해 취소할 수 있습니다.'],
  ['환불은 어떻게 받나요?', 'reportaproblem.apple.com에서 Apple에 환불을 요청할 수 있습니다.'],
  ['앱 계정과 Apple ID가 다르면?', '구독은 결제한 Apple ID에 묶여서, 다른 Apple ID로는 구독을 관리할 수 없습니다.'],
  ['구독했는데 앱에서 Free로 표시되면?', '플랜 설명창 하단의 "구매 복원" 버튼을 눌러주세요.'],
];
function openBillingFaq() {
  analytics.track('billing_faq_opened', {});
  if (_isIOSNative()) {
    const body = document.querySelector('#billing-faq-modal .billing-faq-body');
    if (body) {
      body.innerHTML = '';
      BILLING_FAQ_IOS.forEach(function (it) {
        const item = document.createElement('div'); item.className = 'faq-item';
        const q = document.createElement('div'); q.className = 'faq-q'; q.textContent = it[0];
        const a = document.createElement('div'); a.className = 'faq-a'; a.textContent = it[1];
        item.appendChild(q); item.appendChild(a); body.appendChild(item);
      });
    }
  }
  document.getElementById('billing-faq-modal')?.classList.remove('hidden');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closeBillingFaq() {
  document.getElementById('billing-faq-modal')?.classList.add('hidden');
}

async function purchasePlan(planId, cycle) {
  if (!window._RC) {
    alert('결제 초기화 중입니다. 잠시 후 다시 시도해주세요.');
    return;
  }

  // 결제 계정 확인 모달은 제거함(1.3.2.2).
  //   .modal-overlay(z-index 500) < .plan-sheet(5001) 이라 바텀시트에서 구독하기를 누르면
  //   모달이 시트 뒤에 완전히 가려졌다. 유저 눈엔 아무 반응이 없고, 여기서 await로 응답을
  //   기다리므로 결제 자체가 시작되지 않아 매출이 유실됐다.
  //   안내 내용(Play 결제 계정 ≠ 앱 로그인 계정 주의)은 결제 흐름을 막을 만한 것이 아니라
  //   모달을 되살리는 대신 그대로 삭제한다. → 구독하기 = 즉시 결제.

  cycle = cycle === 'yearly' ? 'yearly' : 'monthly';
  const productId = cycle === 'yearly' ? PRODUCT_PRO_YEARLY : PRODUCT_PRO;
  // 매출 분석용 상품 정보(2026-11-27) — 피크상자 구매 이벤트(peakshop_purchase_*)와 같은 키. 가격은 스토어 상품을 찾은 뒤 채움(시작 이벤트엔 상품 id만)
  const prod = { product_id: productId };
  analytics.track('plan_upgrade_started', { from_plan: getPlan(), to_plan: planId, cycle, source: _planSheetSource, ...prod });

  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (stored) {
      const session = JSON.parse(stored);
      if (session.user?.id) await window._RC.logIn({ appUserID: session.user.id }).catch(() => {});
    }
  } catch(e) {}

  try {
    const offeringsResult = await window._RC.getOfferings();
    const offerings = offeringsResult?.offerings ?? offeringsResult;
    const current = offerings?.current ?? null;
    if (!current) throw new Error('상품 정보를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.');

    const pkg = current.availablePackages.find(p =>
      p.identifier === productId || p.product?.identifier?.includes(productId)
    );
    if (!pkg) throw new Error('상품을 찾을 수 없습니다: ' + productId);
    prod.product_id = pkg.product?.identifier || productId;
    prod.store_price = pkg.product?.priceString || null;
    prod.price = typeof pkg.product?.price === 'number' ? pkg.product.price : null;
    prod.currency = pkg.product?.currencyCode || null;

    const purchaseParams = { aPackage: pkg };
    try {
      const { customerInfo: currentInfo } = await window._RC.getCustomerInfo();
      const activeSubs = currentInfo?.activeSubscriptions || [];
      if (activeSubs.length > 0 && !_isIOSNative()) {   // upgradeInfo(oldSKU·prorationMode)는 안드로이드 전용 — iOS는 구독 그룹의 등급이 업그레이드·다운그레이드를 처리
        purchaseParams.upgradeInfo = { oldSKU: activeSubs[0], prorationMode: 1 };
      }
    } catch(e) {}

    const { customerInfo } = await window._RC.purchasePackage(purchaseParams);

    const active = customerInfo?.entitlements?.active || {};
    const newPlan = active[ENTITLEMENT_PRO] ? 'pro' : planId;
    setPlan(newPlan);
    await updateSupabasePlan(newPlan);
    _planCurrentCycle = cycle;
    if (typeof loadProfileFromDB === 'function') loadProfileFromDB().catch(() => {});   // 프로필 카드의 플랜 표시를 바로 갱신(안 하면 화면을 옮겨야 바뀜)

    analytics.track('plan_upgrade_completed', { to_plan: newPlan, cycle, source: _planSheetSource, ...prod });

    // 구독은 항상 바텀시트에서 시작한다(plan.html 삭제로 다른 경로 없음) — 시트만 닫으면 됨
    closePlanSheet();
  } catch(e) {
    const msg = (e?.message || e?.code || '').toLowerCase();
    const isCancelled = msg.includes('cancel');
    if (isCancelled) {
      analytics.track('plan_upgrade_cancelled', { to_plan: planId, cycle, source: _planSheetSource, ...prod });
    } else {
      analytics.track('plan_upgrade_failed', { to_plan: planId, cycle, error: e?.message || 'unknown', source: _planSheetSource, ...prod });
      console.error('[Billing] purchasePlan 실패:', e);
      alert(e?.message || '결제 중 오류가 발생했습니다. 다시 시도해주세요.');
    }
  }
}

async function restorePurchases() {
  if (!window._RC) {
    alert('인앱 결제를 사용할 수 없는 환경입니다.');
    return;
  }
  try {
    await window._RC.restorePurchases();
    await syncPlanFromBilling();
    analytics.track('purchase_restored', { plan: getPlan() });
    alert('구매 내역을 복원했습니다.');
  } catch(e) {
    console.error('[Billing] restorePurchases 실패:', e);
  }
}

// 피크부족 퍼널 — 2026-08-30: A/B 실험(즉시 구독시트 vs 완충모달) 종료, 항상 완충모달로 통일,
// "Pro 플랜 보기" CTA는 그때 제거했었음. 2026-09-07: 광고충전과 구독시트를 대등노출로 재결합 —
// 그만하기 버튼 제거하고 우상단 X로 대체, 그 자리에 "Pro 플랜 보기"(구독시트 오픈) 배치.
function _openPeakInsufficientFunnel(source) {
  if (typeof openPeakBuffer === 'function') openPeakBuffer(source);
}

// _peakBufferSource: 완충모달이 떠있는 동안 어떤 훈련에서 왔는지 들고 있는 값 —
// 모달이 열려있는 시간(광고보기/닫기/플랜보기 중 뭘 누를지 모름) 동안 유지했다가
// _peakBufferOpenPlan()에서 페이월 트래킹에 실어보낸다.
let _peakBufferSource = null;
function openPeakBuffer(source) {
  const ov = document.getElementById('peak-buffer-overlay');
  if (!ov) return;
  _peakBufferSource = source || null;
  if (typeof analytics !== 'undefined') analytics.track('peak_buffer_shown', {});
  setTimeout(() => ov.classList.add('peak-buffer-overlay--open'), 0);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}
function closePeakBuffer() {
  document.getElementById('peak-buffer-overlay')?.classList.remove('peak-buffer-overlay--open');
}
// "충전하기" — 광고 끝까지 봐야 지급. 중간이탈/실패면 아무 일도 안 일어남(모달 유지).
async function _peakBufferWatchAd() {
  _playConfirmSfx();
  if (typeof analytics !== 'undefined') analytics.track('peak_buffer_ad_clicked', {});
  // 버튼은 웹(iOS 등)에서도 그대로 노출 — 네이티브가 아니면 여기서 앱 다운로드 안내로 막고
  // 끝낸다("광고를 끝까지 봐야 충전돼요" 토스트와 겹치지 않게 여기서 먼저 분기)
  if (!window.Capacitor?.Plugins?.AdMob) { _adUnavailableOnWeb(); return; }
  const rewarded = await _playPeakRechargeAd();
  if (!rewarded) {
    if (typeof showTextToast === 'function') showTextToast('광고를 끝까지 봐야 충전돼요');
    return;
  }
  const granted = await _peakGrantByAd();
  closePeakBuffer();
  if (!granted) {
    // DB 반영 실패 — 성공한 척 안 하고 실패로 안내(잔액은 안 건드려서 유령잔액 방지)
    if (typeof showTextToast === 'function') showTextToast('충전에 실패했어요. 다시 시도해주세요.');
    return;
  }
  if (typeof analytics !== 'undefined') {
    analytics.track('peak_recharged_by_ad', { amount: PEAK_AD_RECHARGE_AMOUNT, balance_after: _peakState.balance });
  }
  // DB 확정 반영 후에만 보상 팝업(다른 곳과 동일 컴포넌트 재사용 — 아이콘+"+3 피크" 등장 연출)
  showPeakReveal(PEAK_AD_RECHARGE_AMOUNT, { subText: '광고 보상으로 충전됐어요!' });
}
// "추가 구매" — 완충모달 닫고 피크상자 구매 페이지 오픈 (2026-11-25: [Pro 플랜 보기] 대체)
function _peakBufferOpenShop() {
  if (typeof analytics !== 'undefined') analytics.track('peak_buffer_shop_clicked', { training_type: _peakBufferSource });
  closePeakBuffer();
  openPeakShop('peak_buffer');
}

// 연간/월간 카드 선택 상태 — 카드를 눌러 고르면 하단 CTA 버튼이 그 주기로 결제
let _planSelectedCycle = 'yearly';
function _planSelectCycle(cycle) {
  _planSelectedCycle = cycle === 'monthly' ? 'monthly' : 'yearly';
  document.getElementById('plan-card-yearly')?.classList.toggle('plan-card--highlight', _planSelectedCycle === 'yearly');
  document.getElementById('plan-card-monthly')?.classList.toggle('plan-card--highlight', _planSelectedCycle === 'monthly');
  _planUpdateCta();   // Pro 월간 구독자가 연간 카드를 고르면 "연간으로 변경", 아니면 "현재 플랜"
}

// 지금 스토어 구독의 주기('monthly' | 'yearly' | null=스토어 구독 아님·프로모션 Pro·Free). openPlanSheet가 RevenueCat에서 읽어 채움
let _planCurrentCycle = null;
async function _planLoadCurrentCycle() {
  _planCurrentCycle = null;
  if (getPlan() !== 'pro' || !window.Capacitor?.isNativePlatform()) return;
  try {
    await _billingReady;
    if (!window._RC) return;
    const { customerInfo } = await window._RC.getCustomerInfo();
    const subs = customerInfo?.activeSubscriptions || [];
    if (subs.some(function (s) { return String(s).includes(PRODUCT_PRO_YEARLY); })) _planCurrentCycle = 'yearly';
    else if (subs.some(function (s) { return String(s).includes(PRODUCT_PRO); })) _planCurrentCycle = 'monthly';
  } catch (e) { console.warn('[Billing] 현재 구독 주기 조회 실패:', e); }
  _planUpdateCta();
}
// 플랜 시트 하단 버튼 — Free: 구독하기 / Pro: 현재 플랜(비활성). 단 iOS에서 월간 구독자가 연간 카드를 고르면 업그레이드 버튼
// (같은 구독 그룹에서 연간이 위 등급이라 Apple이 바로 업그레이드·차액 정산. 안드로이드는 이 경로를 아직 검증 안 해서 열지 않음)
function _planUpdateCta() {
  const btn = document.getElementById('plan-sheet-btn-pro');
  if (!btn) return;
  const isNative = !!window.Capacitor?.isNativePlatform();
  if (getPlan() === 'pro') {
    if (_isIOSNative() && _planCurrentCycle === 'monthly' && _planSelectedCycle === 'yearly') {
      btn.textContent = '연간으로 변경';
      btn.disabled = false;
      btn.onclick = () => purchasePlan('pro', 'yearly');
    } else {
      btn.textContent = '현재 플랜';
      btn.disabled = true;
      btn.onclick = null;
    }
    return;
  }
  btn.disabled = false;
  if (isNative) {
    btn.textContent = '구독하기';
    btn.onclick = () => purchasePlan('pro', _planSelectedCycle);
  } else {
    btn.textContent = '앱에서 구독';
    btn.onclick = () => alert('구독은 Android 앱에서 가능합니다.\nGoogle Play에서 Chorditor를 다운로드하세요.');
  }
}

// 플랜 카드 가격을 스토어(Google Play)가 돌려준 값으로 교체 — 유저의 스토어 계정 국가 통화·금액 그대로.
// 마크업의 원화 표기는 기본값(웹, 스토어 응답 전·실패 시)으로만 남는다.
// 연간 카드의 "약 OO/월"·"OO% 할인"은 받아온 연간·월간 금액으로 계산.
let _storePricesPromise = null;
function _fetchStorePrices() {
  if (_storePricesPromise) return _storePricesPromise;
  _storePricesPromise = (async () => {
    await _billingReady;
    if (!window._RC) return null;
    const offeringsResult = await window._RC.getOfferings();
    const offerings = offeringsResult?.offerings ?? offeringsResult;
    const packages = offerings?.current?.availablePackages || [];
    const find = id => packages.find(p => p.identifier === id || p.product?.identifier?.includes(id))?.product || null;
    return { monthly: find(PRODUCT_PRO), yearly: find(PRODUCT_PRO_YEARLY) };
  })().catch(e => {
    console.warn('[Billing] 가격 조회 실패:', e);
    _storePricesPromise = null; // 다음에 시트를 열 때 다시 시도
    return null;
  });
  return _storePricesPromise;
}

async function _applyStorePrices() {
  const prices = await _fetchStorePrices();
  if (!prices) return;
  const { monthly, yearly } = prices;
  // 한쪽만 받아오면 통화가 섞여 보이므로(예: 연간 $, 월간 ₩) 둘 다 있을 때만 교체
  if (!monthly?.priceString || !yearly?.priceString) return;
  // 금액 글자만 교체(뒤의 <small>/년</small>은 그대로 둠)
  const setAmount = (id, product) => {
    const node = document.getElementById(id)?.firstChild;
    if (node && node.nodeType === 3 && product?.priceString) node.nodeValue = product.priceString;
  };
  setAmount('plan-price-yearly', yearly);
  setAmount('plan-price-monthly', monthly);

  const yPrice = Number(yearly?.price);
  const mPrice = Number(monthly?.price);
  const hint  = document.getElementById('plan-hint-yearly');
  const badge = document.getElementById('plan-badge-yearly');
  if (hint && yPrice > 0 && yearly.currencyCode) {
    const perMonth = yPrice / 12;
    let text;
    if (yearly.currencyCode === 'KRW') {
      text = (Math.round(perMonth / 100) * 100).toLocaleString('ko-KR') + '원'; // 기존 표기(약 1,700원)와 같은 형식
    } else {
      try { text = new Intl.NumberFormat(undefined, { style: 'currency', currency: yearly.currencyCode, currencyDisplay: 'narrowSymbol' }).format(perMonth); }
      catch (_) { text = null; }
    }
    if (text) hint.textContent = '약 ' + text + '/월';
  }
  if (badge && yPrice > 0 && mPrice > 0 && yearly.currencyCode === monthly.currencyCode) {
    const pct = Math.round((1 - yPrice / (mPrice * 12)) * 100);
    if (pct > 0 && pct < 100) badge.textContent = pct + '% 할인';
    else badge.style.display = 'none'; // 연간이 더 싸지 않으면 할인 배지를 숨김
  }
}

let _planSheetSource = null;   // 요금제 시트를 연 위치(trigger_source) — 결제 이벤트(plan_upgrade_*)에 같이 남겨 어느 화면에서 결제로 이어졌는지 본다
function openPlanSheet(triggerSource, extraProps) {
  // 노트 스플릿의 악보 iframe(embed=1) 안에서는 시트가 카드 크기에 갇힌다 → 부모(home.html)에 맡겨 화면 전체 기준으로 연다
  if (window.parent !== window && /[?&]embed=1/.test(location.search)) {
    try { window.parent.postMessage({ type: 'plan-sheet-open', triggerSource, extraProps }, '*'); return; } catch (_) {}
  }
  const overlay = document.getElementById('plan-sheet-overlay');
  const sheet   = document.getElementById('plan-sheet');
  if (!sheet) return;
  _planSheetSource = triggerSource || 'unknown';
  if (typeof analytics !== 'undefined') {
    analytics.track('paywall_viewed', { trigger_source: triggerSource || 'unknown', current_plan: getPlan(), ...(extraProps || {}) });
  }

  const isNative = window.Capacitor?.isNativePlatform();

  _planSelectCycle('yearly'); // 시트 열 때마다 추천(연간)부터 기본 선택
  if (isNative) _applyStorePrices();

  _planCurrentCycle = null;
  _planUpdateCta();
  _planLoadCurrentCycle();   // Pro면 현재 구독 주기를 읽어 버튼을 다시 맞춤(응답 전엔 "현재 플랜")

  // 프로모션 쿠폰으로 받은 Pro는 스토어 구독이 아니라 자동갱신·해지가 없다 → 안내 문구 분기
  const cancelInfo = document.getElementById('plan-cancel-info');
  if (cancelInfo) {
    const promoUntil = getPromoUntil();
    cancelInfo.textContent = promoUntil
      ? '프로모션 코드로 받은 Pro 플랜입니다. '
        + promoUntil.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
        + '까지 이용할 수 있으며, 자동 결제나 갱신은 되지 않습니다.'
      : (_isIOSNative() ? PLAN_CANCEL_INFO_IOS : PLAN_CANCEL_INFO_DEFAULT);
  }
  const storeHint = document.getElementById('plan-sheet-store-hint');
  if (storeHint) storeHint.textContent = _isIOSNative() ? '구독은 설정 > Apple ID > 구독에서 언제든지 취소할 수 있습니다.' : '구독은 Google Play에서 언제든지 취소할 수 있습니다.';

  const faqBtn     = document.getElementById('plan-sheet-faq-btn');
  const restoreBtn = document.getElementById('plan-sheet-restore-btn');
  if (faqBtn)     faqBtn.style.display     = isNative ? '' : 'none';
  if (restoreBtn) restoreBtn.style.display = isNative ? '' : 'none';

  // setTimeout(0): 합성 click 이벤트(pointerup 직후 dispatch)가
  // overlay에 도달하지 못하도록 다음 태스크에서 overlay를 활성화
  setTimeout(() => {
    if (overlay) overlay.classList.add('plan-sheet-overlay--open');
    requestAnimationFrame(() => sheet.classList.add('plan-sheet--open'));
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }, 0);
}

function closePlanSheet() {
  document.getElementById('plan-sheet-overlay')?.classList.remove('plan-sheet-overlay--open');
  document.getElementById('plan-sheet')?.classList.remove('plan-sheet--open');
}

function _initPlanSheet() {
  // 이미 주입됐으면 스킵
  if (document.getElementById('plan-sheet')) return;

  const el = document.createElement('div');
  el.innerHTML = `
<div class="plan-sheet-overlay" id="plan-sheet-overlay" onclick="closePlanSheet()"></div>
<div class="plan-sheet" id="plan-sheet">
  <div class="plan-sheet-handle"></div>
  <button class="plan-sheet-close" onclick="closePlanSheet()"><i data-lucide="x"></i></button>
  <div class="plan-sheet-header">
    <span class="plan-sheet-title">Pro 플랜으로 업그레이드</span>
  </div>
  <div class="plan-sheet-inner">
    <div class="plan-sheet-hero">
      <div class="plan-sheet-hero-img"><img src="image/gift2.png" alt=""></div>
      <div class="plan-sheet-hero-text">매일 피크 제한없이<br>사용해보세요!</div>
    </div>
    <div class="plan-feature-box">
      <div class="plan-feature-row"><img class="plan-feature-icon" src="image/peak.svg" alt=""><span>피크 사용량 무제한</span></div>
      <div class="plan-feature-row"><img class="plan-feature-icon" src="image/photo.png" alt=""><span>코드 이미지 고급 설정 개방</span></div>
      <div class="plan-feature-row"><img class="plan-feature-icon" src="image/pencil.png" alt=""><span>노트 무제한, 편리한 저장 기능</span></div>
      <div class="plan-feature-row"><img class="plan-feature-icon" src="image/no_ads.png" alt=""><span>광고 없이 데일리미션 보상 2배</span></div>
      <div class="plan-feature-row"><img class="plan-feature-icon" src="image/badge.png" alt=""><span>승급 시험 재도전 무제한</span></div>
    </div>
    <div class="plan-cards">
      <span class="hint">플랜 정보</span>
      <div class="plan-card" id="plan-card-yearly" onclick="_planSelectCycle('yearly')">
        <div class="plan-card-badge">추천</div>
        <div class="plan-card-name">Pro 연간</div>
        <div class="plan-card-price">
          <div class="price-top">
            <span class="hint" id="plan-hint-yearly">약 2,900원/월</span>
            <span class="price-badge" id="plan-badge-yearly">40% 할인</span>
          </div>
          <span class="price-amount" id="plan-price-yearly">₩35,000<small>/년</small></span>
        </div>
      </div>
      <div class="plan-card" id="plan-card-monthly" onclick="_planSelectCycle('monthly')">
        <div class="plan-card-name">Pro 월간</div>
        <div class="plan-card-price">
          <span class="price-amount" id="plan-price-monthly">₩4,900<small>/월</small></span>
        </div>
      </div>
    </div>
    <div class="plan-page-footer">
      <div class="plan-modal-footer-links">
        <span class="plan-restore-link" id="plan-sheet-faq-btn" onclick="openBillingFaq()" style="display:none">결제 도움말</span>
        <span class="plan-restore-link" id="plan-sheet-restore-btn" onclick="restorePurchases()" style="display:none">구매 복원</span>
      </div>
    </div>
    <div class="plan-legal-group">
      <div class="plan-cancel-info" id="plan-cancel-info">구독은 결제일 기준 결제 주기(월간 또는 연간)에 따라 자동으로 갱신되며, 갱신 24시간 전까지 언제든 해지할 수 있습니다. 해지는 Google Play 스토어 &gt; 구독 메뉴에서 가능합니다.</div>
      <div class="plan-legal-links">
        <span class="plan-legal-link" onclick="openLegalPage('Privacy')">개인정보 처리방침</span>
        <span class="plan-legal-link" onclick="openLegalPage('Terms')">이용약관</span>
      </div>
    </div>
  </div>
  <div class="plan-sheet-footer">
    <button class="btn btn-primary plan-card-btn" id="plan-sheet-btn-pro">구독하기</button>
    <span class="hint" id="plan-sheet-store-hint">구독은 Google Play에서 언제든지 취소할 수 있습니다.</span>
  </div>
</div>
<div class="modal-overlay hidden" id="billing-faq-modal" onclick="closeBillingFaq()">
  <div class="modal billing-faq-modal" onclick="event.stopPropagation()">
    <div class="modal-header">
      <span class="modal-title">결제 도움말</span>
      <button class="icon-btn" onclick="closeBillingFaq()"><i data-lucide="x"></i></button>
    </div>
    <div class="modal-body billing-faq-body">
      <div class="faq-item"><div class="faq-q">결제는 어떤 계정으로 청구되나요?</div><div class="faq-a">플레이스토어에서 앱을 다운받은 계정으로 결제됩니다.</div></div>
      <div class="faq-item"><div class="faq-q">구독 취소는 어떻게 하나요?</div><div class="faq-a">플레이스토어 → 내 프로필 → 결제 및 정기 결제 → 정기 결제에서 취소할 수 있습니다.</div></div>
      <div class="faq-item"><div class="faq-q">환불은 어떻게 받나요?</div><div class="faq-a">플레이스토어 웹사이트 → 내 프로필 → 결제 및 정기 결제 → 예산 및 내역에서 환불 신청 가능합니다.</div></div>
      <div class="faq-item"><div class="faq-q">앱 계정과 Play Store 계정이 다르면?</div><div class="faq-a">플레이스토어 계정의 결제 정보를 사용하게 되어 구독 관리가 어려워질 수 있습니다.</div></div>
      <div class="faq-item"><div class="faq-q">구독했는데 앱에서 Free로 표시되면?</div><div class="faq-a">플랜 설명창 하단의 "구매 복원" 버튼을 눌러주세요.</div></div>
    </div>
  </div>
</div>
<div class="peak-buffer-overlay" id="peak-buffer-overlay" onclick="if(event.target===this)closePeakBuffer()">
  <div class="peak-buffer-modal">
    <button class="peak-buffer-close" onclick="closePeakBuffer()"><i data-lucide="x"></i></button>
    <img class="peak-buffer-icon" src="image/peak.svg" alt="">
    <div class="peak-buffer-title">피크가 부족해요</div>
    <div class="peak-buffer-desc">Pro 플랜이면 피크 걱정 없이<br>무제한으로 연습할 수 있어요!</div>
    <div class="cd-modal-actions">
      <button type="button" class="cd-btn cd-btn--blue" onclick="_peakBufferOpenShop()">추가 구매</button>
      <button type="button" class="cd-btn cd-btn--brand peak-buffer-ad-btn" onclick="_peakBufferWatchAd()">광고 보기<span class="peak-buffer-ad-reward"><img src="image/peak.svg" alt="">+${PEAK_AD_RECHARGE_AMOUNT}</span></button>
    </div>
  </div>
</div>`;
  while (el.firstChild) document.body.appendChild(el.firstChild);
}

document.addEventListener('DOMContentLoaded', _initPlanSheet);

// ── 앱 버전 표시 ──────────────────────────────────────────────
async function initAppVersion() {
  try {
    const el = document.getElementById('app-version');
    if (!el) return;
    const App = window.Capacitor?.Plugins?.App;
    if (App) {
      const { version } = await App.getInfo();
      if (version) el.textContent = 'v' + version;
    } else {
      el.textContent = 'v1.1.0';
    }
  } catch(e) {}
}

// ── 유효 streak (조회 시점 만료 판정) ───────────────────────
// 저장된 streak은 streak_last_counted_date 기준 연속수.
// 마지막 적립일이 오늘/어제가 아니면(=하루 이상 공백) 끊긴 것 → 0.
// (저장값은 그대로 두고 표시·집계 시 파생 계산. 다음 훈련 시 증분 로직이 자동 정정.)
function effectiveStreak(stats) {
  if (!stats || !stats.streak) return 0;
  const last = stats.streak_last_counted_date;
  if (!last) return 0;
  const today     = _kstToday();
  const yesterday = _kstYesterday();
  return (last === today || last === yesterday) ? stats.streak : 0;
}

// ── 훈련 통계 DB → localStorage 복원 ────────────────────────
// 앱 재설치 후 localStorage가 비어있어도 DB 데이터로 복원.
// streak/total/time은 max(local, server) — 되감기 방지.
async function restoreTrainingStatsFromDB() {
  let accessToken = null, userId = null;
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      accessToken  = parsed?.access_token ?? null;
      userId       = parsed?.user?.id     ?? null;
    }
  } catch (_) {}
  if (!accessToken || !userId) return;

  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&select=streak,training_time_min,total_completed,scale_completed,progression_completed,strum_completed,ramp_completed,streak_synced_date,review_rated,user_xp`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${accessToken}` } }
    );
    if (!resp.ok) return;
    const rows = await resp.json();
    if (!rows.length) return;

    const overview = rows[0];
    const local = JSON.parse(localStorage.getItem('training_stats') || '{}');

    // 서버 값이 더 크면 덮어씀 (되감기 방지)
    const merged = { ...local };
    if ((overview.streak            || 0) > (local.streak            || 0))
      merged.streak = overview.streak;
    if ((overview.total_completed   || 0) > (local.total_completed   || 0))
      merged.total_completed = overview.total_completed;
    if ((overview.scale_completed   || 0) > (local.scale_completed   || 0))
      merged.scale_completed = overview.scale_completed;
    if ((overview.progression_completed || 0) > (local.progression_completed || 0))
      merged.progression_completed = overview.progression_completed;
    if ((overview.strum_completed   || 0) > (local.strum_completed   || 0))
      merged.strum_completed = overview.strum_completed;
    if ((overview.ramp_completed    || 0) > (local.ramp_completed    || 0))
      merged.ramp_completed = overview.ramp_completed;
    if ((overview.training_time_min || 0) > (local.training_time_min || 0))
      merged.training_time_min = overview.training_time_min;
    // streak_last_counted_date: 서버 streak이 더 크면 함께 복원
    if ((overview.streak || 0) > (local.streak || 0) && overview.streak_synced_date)
      merged.streak_last_counted_date = overview.streak_synced_date;

    localStorage.setItem('training_stats', JSON.stringify(merged));

    // 경험치 복원: 서버 값이 더 크면 로컬 갱신 (되감기 방지). 위젯 있으면 재렌더.
    const localXp = parseInt(localStorage.getItem('user_xp') || '0', 10);
    if ((overview.user_xp || 0) > localXp) {
      localStorage.setItem('user_xp', String(overview.user_xp));
      if (typeof renderTopbarLevel === 'function') renderTopbarLevel();
      if (typeof renderProfileXp === 'function') renderProfileXp();
    }

    // 서버에서 이미 평가 완료한 유저면 재노출 방지
    if (overview.review_rated) {
      const rs = reviewGetState();
      if (!rs.rated) { rs.rated = true; reviewSetState(rs); }
    }
  } catch (_) {}
}

// ── 훈련 통계 DB 즉시 동기화 ────────────────────────────────
// training_stats localStorage ↔ public.subscriptions.
// sync_training_stats RPC = 서버측 GREATEST 병합(streak만 날짜 기준 최신 채택).
// 블라인드 덮어쓰기 금지: 재설치/데이터삭제로 로컬이 0인 상태에서 서버 누적값이
// 초기화되던 버그 방지. 병합 결과가 로컬보다 크면 로컬도 끌어올린다. 비로그인 시 무시.
async function syncTrainingStatsToDB() {
  const stats = JSON.parse(localStorage.getItem('training_stats') || 'null');
  if (!stats) return;

  const r = await _peakRpc('sync_training_stats', {
    p_streak:                stats.streak            || 0,
    p_streak_date:           stats.streak_last_counted_date || null,
    p_training_time_min:     stats.training_time_min || 0,
    p_total_completed:       stats.total_completed   || 0,
    p_scale_completed:       stats.scale_completed   || 0,
    p_progression_completed: stats.progression_completed || 0,
    p_strum_completed:       stats.strum_completed   || 0,
    p_ramp_completed:        stats.ramp_completed    || 0,
  });
  if (!r) return; // RPC 실패/비로그인 → 로컬만 유지, 다음 호출 때 재시도

  const local = JSON.parse(localStorage.getItem('training_stats') || '{}');
  const take = (key, val) => { if ((val || 0) > (local[key] || 0)) local[key] = val; };
  take('training_time_min',     r.training_time_min);
  take('total_completed',       r.total_completed);
  take('scale_completed',       r.scale_completed);
  take('progression_completed', r.progression_completed);
  take('strum_completed',       r.strum_completed);
  take('ramp_completed',        r.ramp_completed);
  // streak은 서버가 고른 (streak, 날짜) 쌍을 그대로 채택 — 값만 따로 취하면 어긋난다.
  if (r.streak_date && r.streak_date !== local.streak_last_counted_date) {
    local.streak = r.streak;
    local.streak_last_counted_date = r.streak_date;
  } else if ((r.streak || 0) > (local.streak || 0)) {
    local.streak = r.streak;
  }
  localStorage.setItem('training_stats', JSON.stringify(local));
}

// ── 경험치(user_xp) DB 동기화 ────────────────────────────────
// addXp 호출 시마다 sync_user_xp RPC — 서버측 GREATEST(server, local) 원자 병합.
// 블라인드 덮어쓰기 금지: 멀티기기/복원 경쟁에서 높은 값 항상 보존.
// 서버가 더 크면(다른 기기 적립분) 로컬도 서버값으로 올림. 비로그인 시 무시.
async function syncXpToDB() {
  const localXp = parseInt(localStorage.getItem('user_xp') || '0', 10);
  const r = await _peakRpc('sync_user_xp', { p_xp: localXp });
  if (typeof r !== 'number') return; // RPC 실패/비로그인 → 로컬만 유지, 다음 addXp 때 재시도
  if (r > parseInt(localStorage.getItem('user_xp') || '0', 10)) {
    localStorage.setItem('user_xp', String(r));
    if (typeof renderTopbarLevel === 'function') renderTopbarLevel();
    if (typeof renderProfileXp === 'function') renderProfileXp();
  }
}

// ── 전역 훈련시간 적립 (측정 즉시 호출) ─────────────────────
// seconds 누적 → localStorage training_time_min 갱신 + 즉시 DB 동기화.
// 모든 훈련 페이지(스케일·퀴즈·주법·코드진행)에서 공용 사용.
function recordTrainingTime(seconds) {
  if (!seconds || seconds < 6) return; // 6초 미만 무시
  const stats = JSON.parse(localStorage.getItem('training_stats') || '{}');
  stats.training_time_min = Math.round(((stats.training_time_min || 0) + seconds / 60) * 10) / 10;
  localStorage.setItem('training_stats', JSON.stringify(stats));
  syncTrainingStatsToDB();
  if (typeof reviewQualify === 'function' && stats.training_time_min >= 10) reviewQualify('time_10');
}
if (typeof window !== 'undefined') window.recordTrainingTime = recordTrainingTime;

// ── 훈련 세션 카운트 (연속기록 제외) ──────────────────────────
// 4개 훈련(코드맞추기/스케일/코드진행/주법리듬) 공유. today_sessions/total_completed만 갱신.
// 코드맞추기·스케일은 자체적으로 today_sessions 를 갱신하므로(이중 카운트 방지)
// recordTrainingAttendance() 는 자체 갱신이 없는 코드진행·주법리듬에서만 호출한다.
// 연속출석(streak)·출석모달은 접속 시 claimDailyAttendance() 로 완전히 분리됨.
function recordTrainingAttendance() {
  const KEY = 'training_stats';
  const today = _kstToday();
  const stats = JSON.parse(localStorage.getItem(KEY) || '{}');
  if (stats.today_date !== today) {
    stats.today_sessions = 0;
    stats.today_date     = today;
  }
  stats.today_sessions  = (stats.today_sessions  || 0) + 1;
  stats.total_completed = (stats.total_completed || 0) + 1;
  localStorage.setItem(KEY, JSON.stringify(stats));
  if (typeof syncTrainingStatsToDB === 'function') syncTrainingStatsToDB();
}

// 출석 모달 등장 딜레이(ms). 도장 찍힌 후 완료모달까지의 간격 — 절반으로 단축.
const ATTENDANCE_MODAL_DELAY_MS = 325;
const ATTENDANCE_CAL_DELAY_MS = 300;

// 출석 랜덤상자 모달 표시(접속 시 claimDailyAttendance() 에서만 호출). 모달 DOM은 동적 생성.
// reward/newBalance 는 이미 서버(또는 폴백)에서 지급 완료된 값 — 상자 클릭 시 피크 등장 연출로 공개.
// onDone: 유저가 상자를 열어 피크 등장 연출을 닫았을 때만 불린다(연출 opts.onClose 경유).
// 상자를 열지 않고 나가면 안 불린다 — 이 체인 뒤에 붙는 건 다 부가적인 것이라 최선 노력이면 충분하다.
function showTrainingAttendanceModal(streak, reward, newBalance, onDone) {
  setTimeout(function () {
    if (typeof analytics !== 'undefined') analytics.track('training_attendance_achieved', { streak, reward });
    let overlay = document.getElementById('attendance-modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'attendance-modal-overlay';
      overlay.className = 'attendance-modal-overlay';
      document.body.appendChild(overlay);
    }
    overlay.innerHTML =
      '<div class="attendance-modal">' +
        '<div class="attendance-modal-title">출석 완료!</div>' +
        '<button type="button" id="attendance-box" class="attendance-box" aria-label="상자 열기">' +
          '<img src="image/gift.png" class="attendance-box-icon" id="attendance-box-icon" alt="">' +
        '</button>' +
        '<div class="attendance-modal-desc" id="attendance-modal-desc">상자를 눌러 여세요</div>' +
      '</div>';
    void overlay.offsetWidth; // 강제 reflow: 초기 상태(opacity:0/scale) 확정 → --show 전환 시 애니메이션 발동

    let opened = false;
    const box = document.getElementById('attendance-box');
    box.onclick = function () {
      if (opened) return;
      opened = true;
      _playSfx('peakbox_open.mp3');
      overlay.classList.remove('attendance-modal-overlay--show'); // 상자 모달 닫고
      showPeakReveal(reward, { onClose: onDone });                // 피크 등장 연출 공개
      // 공개 시점에 잔량 배지 반영
      _peakState = { ..._peakState, balance: newBalance, loaded: true };
      renderPeakBadge();
      if (typeof analytics !== 'undefined') analytics.track('attendance_box_opened', { reward, balance_after: newBalance });
    };

    overlay.classList.add('attendance-modal-overlay--show');
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }, ATTENDANCE_MODAL_DELAY_MS);
}

function closeTrainingAttendanceModal() {
  const o = document.getElementById('attendance-modal-overlay');
  if (o) o.classList.remove('attendance-modal-overlay--show');
}

// ── 출석 체크(접속 시 1일 1회) → 랜덤상자로 일반피크 지급 ─────────
// home.html 진입(app_open) 시점에만 호출. DB(claim_daily_attendance RPC)가 1일 1회를
// 서버 기준으로 보장하며, RPC 실패(dev/비로그인) 시 localStorage 폴백으로 동작.
// onDone: 이 함수가 무엇을 하든(이미 수령/Pro라 모달 생략/정상 진행) 결국 한 번은 불린다 —
// 상자를 실제로 열어야 불리는 showTrainingAttendanceModal의 onDone과는 성격이 다름에 주의.
async function claimDailyAttendance(onDone) {
  const KEY = 'training_stats';
  const today     = _kstToday();
  const yesterday = _kstYesterday();
  const stats = JSON.parse(localStorage.getItem(KEY) || '{}');

  // 이 기기에서 오늘 이미 처리 — RPC↔폴백 경로 왕복 중복지급 방지
  if (stats.attendance_claimed_date === today) { if (typeof onDone === 'function') onDone(); return; }

  let reward, newBalance;
  const r = await _peakRpc('claim_daily_attendance');
  if (r) {
    if (!r.ok) { // 오늘 이미 수령(다른 기기 등) — 로컬에도 기록해 재시도 차단
      stats.attendance_claimed_date = today;
      localStorage.setItem(KEY, JSON.stringify(stats));
      if (typeof onDone === 'function') onDone();
      return;
    }
    reward     = r.reward;
    newBalance = r.balance;
    stats.attendance_claimed_date = today;
  } else {
    const local = _localPeakGet();
    reward     = _rollAttendanceReward();
    newBalance = local.balance + reward;
    _localPeakSet(newBalance, local.peakbox_count);
    stats.attendance_claimed_date = today;
    stats.att_total = (stats.att_total || 0) + 1; // 누적출석 퀘스트 카운터(폴백)
  }

  // 연속 출석일수 갱신 (클라 로컬, training.html 통계와 공유)
  if (stats.streak_last_counted_date === yesterday) stats.streak = (stats.streak || 0) + 1;
  else if (stats.streak_last_counted_date !== today) stats.streak = 1;
  stats.streak_last_counted_date = today;
  localStorage.setItem(KEY, JSON.stringify(stats));
  if (typeof syncTrainingStatsToDB === 'function') syncTrainingStatsToDB();
  if (typeof reviewQualify === 'function' && (stats.streak || 0) >= 3) reviewQualify('streak_3');

  addXp(BEHAVE_XP.attendance); // 행동형 XP: 일일 출석
  if (getPlan() === 'pro') { if (typeof onDone === 'function') onDone(); return; } // Pro: 피크 무제한 — 랜덤피크 모달 불필요
  showTrainingAttendanceModal(stats.streak, reward, newBalance, onDone);
}

// ── 출석 달력 (25일 도장판, 순환) ─────────────────────────────
// 접속 시 advance_attendance() 로 도장 진행. 5일 배수(5·10·15·20·25) 도달 시
// 피크상자 2·3·3·5·10 즉시 지급 + 획득 모달. 갭은 보충출석(사이클당 3회)으로 이어감.
// DB RPC 우선, 실패(dev/비로그인) 시 localStorage 폴백. claim_daily_attendance(랜덤피크)와 병행.
const ATTENDANCE_TOTAL_DAYS = 25;
const ATTENDANCE_MILESTONES = { 5: 2, 10: 3, 15: 3, 20: 5, 25: 10 };
const ATTENDANCE_MAKEUP_MAX = 3;
let _attState = { day: 0, makeup_left: ATTENDANCE_MAKEUP_MAX, full: false, loaded: false };

function _attReward(day) { return ATTENDANCE_MILESTONES[day] || 0; }
// 앱의 하루 = KST 자정 기준. 서버 SQL(attendance/push/promo)이 모두 Asia/Seoul 기준이므로
// 클라이언트도 동일하게 맞춘다. new Date().toISOString() 은 UTC라 KST 오전 9시에 날짜가
// 바뀌어버리므로 날짜 경계 판정에는 절대 쓰지 말 것.
function _kstToday() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }
function _kstYesterday() { return new Date(Date.now() + 9 * 3600000 - 86400000).toISOString().slice(0, 10); }
function _dayDiff(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
// 'YYYY-MM' → YYYYMM 정수. attendance v2의 att_month(달 리셋 판정용)와 같은 형식.
function _kstMonth() { const t = _kstToday(); return parseInt(t.slice(0, 4) + t.slice(5, 7), 10); }

// dev/비로그인 폴백: training_stats 에 att_day/att_last_date/att_makeup_left/att_month/
// att_makeup_last_date 저장 — SQL v2(advance_attendance_v2/makeup_attendance_v2)의 로컬 미러.
function _localAttGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { day: s.att_day || 0, last: s.att_last_date || null,
           makeup: (s.att_makeup_left == null ? ATTENDANCE_MAKEUP_MAX : s.att_makeup_left),
           month: s.att_month == null ? null : s.att_month,
           makeupLast: s.att_makeup_last_date || null };
}
function _localAttSet(day, last, makeup, month, makeupLast) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.att_day = day; s.att_last_date = last; s.att_makeup_left = makeup;
  s.att_month = month; s.att_makeup_last_date = makeupLast;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

// SQL advance_attendance_v2() 미러 — 월 리셋(연속 불문, 25일 채우면 캡, 달 바뀌면 0으로)
function _localAdvance() {
  const today = _kstToday();
  const month = _kstMonth();
  const a = _localAttGet();
  let day = a.day, mk = a.makeup, amonth = a.month;
  if (amonth !== month) { day = 0; mk = ATTENDANCE_MAKEUP_MAX; amonth = month; }
  if (a.last === today) return { advanced: false, day, makeup_left: mk, reward: 0, already: true };
  if (day >= ATTENDANCE_TOTAL_DAYS) {
    _localAttSet(day, today, mk, amonth, a.makeupLast);
    return { advanced: false, day, makeup_left: mk, reward: 0, full: true };
  }
  day += 1;
  const reward = _attReward(day);
  _localAttSet(day, today, mk, amonth, a.makeupLast);
  if (reward > 0) { const l = _localPeakGet(); _localPeakSet(l.balance, l.peakbox_count + reward); }
  return { advanced: true, day, makeup_left: mk, reward, full: day === ATTENDANCE_TOTAL_DAYS };
}

// SQL makeup_attendance_v3() 미러 — 일일 제한 없이 그 달 아무 때나(정규출석을 한 날도 가능), 월 3회.
// 3회를 다 쓰면 광고를 보고(byAd) 1칸씩 더 채움 — 광고로 채울 땐 남은 횟수를 깎지 않음(이미 0)
function _localMakeup(byAd) {
  const today = _kstToday();
  const month = _kstMonth();
  const a = _localAttGet();
  let day = a.day, mk = a.makeup, amonth = a.month, mlast = a.makeupLast;
  if (amonth !== month) { day = 0; mk = ATTENDANCE_MAKEUP_MAX; amonth = month; mlast = null; }
  if (day >= ATTENDANCE_TOTAL_DAYS) return { ok: false, reason: 'full', day, makeup_left: mk };
  if (mk <= 0 && !byAd) return { ok: false, reason: 'no_left', day, makeup_left: 0 };
  if (mk > 0) mk -= 1;
  day += 1;
  const reward = _attReward(day);
  _localAttSet(day, a.last, mk, amonth, today);
  if (reward > 0) { const l = _localPeakGet(); _localPeakSet(l.balance, l.peakbox_count + reward); }
  return { ok: true, day, makeup_left: mk, reward, full: day === ATTENDANCE_TOTAL_DAYS };
}

// 보충 안내는 하루 한 번만 — 홈에 다시 들어올 때마다 뜨면 성가시다.
const ATT_MAKEUP_PROMPT_KEY = 'att_makeup_prompt_date';
function _makeupPromptShownToday() {
  return localStorage.getItem(ATT_MAKEUP_PROMPT_KEY) === _kstToday();
}
function _markMakeupPrompt() {
  localStorage.setItem(ATT_MAKEUP_PROMPT_KEY, _kstToday());
}

// 도장 진행 — 데일리미션 완료 트리거로 배선됨(mission-session.js의 도장 연출 직전 호출).
// UI(피크상자 획득 연출 등)는 호출부에서 res를 보고 직접 구성한다 — 예전 모달 자동오픈 로직
// (openAttendanceCalendar 연결)은 페이지 전환(attendance.html)으로 대체되며 제거됨.
async function advanceAttendance(onDone) {
  const r = await _peakRpc('advance_attendance_v2');
  let res;
  if (r) {
    res = r;
    if (r.reward > 0) _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else if (getStoredAuth().token) {
    // 로그인 상태에서 RPC가 실패하면 로컬에 몰래 찍지 않는다(makeupAttendance와 동일) — 찍으면 서버엔 출석이 안 남고
    // 다음 서버 조회 때 도장이 사라진다. null을 받은 dmEnsureAttended는 아무것도 적지 않고 다음 기회에 다시 요청한다.
    return null;
  } else {
    res = _localAdvance();   // 비로그인/dev
  }
  _attState = { day: res.day, makeup_left: res.makeup_left, full: !!res.full, loaded: true };
  renderPeakboxBadge();
  if (typeof onDone === 'function') onDone();
  return res;
}

// 읽기 전용 출석 상태 조회(attendance.html 진입용) — advanceAttendance()와 달리 진행을
// 건드리지 않는다(도장은 데일리미션 완료 시점에만 advanceAttendance()가 찍음, 여기서 또
// 찍으면 페이지만 열어도 진행이 앞으로 밀리는 사고가 남). subscriptions를 직접 select만 하고
// 2026-09-01 v2 개편: 월 리셋(달 바뀜 무조건 0) + 25 캡 + 보충출석 하루1회(정규출석 안 한
// 날에만) 규칙을 그대로 미러. att_month가 이번 달과 다르면(v2 첫 사용 포함) 화면엔 리셋된
// 걸로 보여주되 DB/로컬은 여기서 안 건드림(조회 시점에 값을 바꾸면 안 되는 원칙 유지, 실제
// 반영은 advance_attendance_v2()/makeup_attendance_v3()가 호출될 때만).
async function loadAttendanceState() {
  const _s = await _freshSession();
  const token = _s?.access_token || null, userId = _s?.user?.id || null;
  let day, last, makeup, amonth, failed = false;
  if (token && userId) {
    try {
      const resp = await fetch(
        `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&select=att_day,att_last_date,att_makeup_left,att_month`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` } }
      );
      failed = !resp.ok;
      if (resp.ok) {
        const rows = await resp.json();
        if (rows.length) {
          day = rows[0].att_day || 0;
          last = rows[0].att_last_date || null;
          makeup = rows[0].att_makeup_left == null ? ATTENDANCE_MAKEUP_MAX : rows[0].att_makeup_left;
          amonth = rows[0].att_month == null ? null : rows[0].att_month;
        }
      }
    } catch (_) { failed = true; }
  }
  // 로그인 상태의 조회 실패는 "0칸"이 아니라 "모름" — 로그인 유저의 출석은 기기에 저장하지 않아 기기 값을 쓰면 도장이 사라져 보인다
  if (failed) return { failed: true };
  if (day == null) {
    const a = _localAttGet();
    day = a.day; last = a.last; makeup = a.makeup; amonth = a.month;
  }

  const today = _kstToday();
  if (amonth !== _kstMonth()) { day = 0; makeup = ATTENDANCE_MAKEUP_MAX; last = null; }

  const doneToday = last === today;
  const isFull    = day >= ATTENDANCE_TOTAL_DAYS;
  // 보충출석(2026-10-31): 일일 제한 없이 그 달 아무 때나 3회. 3회를 다 쓰면 광고를 보고 1칸씩(Pro는 광고가 없어 불가)
  const canMakeup   = !isFull && makeup > 0;
  const canMakeupAd = !isFull && makeup <= 0 && !isAdFreeUser();
  _attState = { day, makeup_left: makeup, full: isFull, loaded: true };
  return { ..._attState, doneToday, canMakeup, canMakeupAd };
}

// ── 일일 미션 (2026-10-31 개편) ───────────────────────────────
// 페르소나별 랜덤 출제를 버리고, 오늘의 미션 4개 중 2개를 완료하면 출석 도장을 찍는다(attendance.html 한 페이지).
//   코드맞추기 / 스케일 훈련 / 리하모니 화성학 : 페르소나(티어)별 시작 레벨 이상의 레벨 세션 1회 완료(정답 수 무관)
//   코드반주 훈련                              : 페르소나 무관, 주법 재생 5분 누적(하루 KST 기준)
// 완료 보고는 각 훈련 페이지가 호출한다: dailyMissionReport(kind, level) / dailyMissionAddPlay(sec).
// 진행은 기기 로컬(계정별 키, 날짜가 바뀌면 자동 초기화)에 먼저 저장하고 서버(sync_daily_mission)와 맞춘다. 출석 도장 자체는 서버(advanceAttendance)가 하루 1회로 보장.
const DM_REQUIRED = 2;
const DM_KINDS = ['quiz', 'scale', 'combo', 'play'];
const DM_PLAY_GOAL_SEC = 300;
// 티어 1~5 = PERSONA_STAGES 순서(언박싱·굳은살·악보의존·방구석·기타마스터). 값 = 그 훈련에서 미션으로 인정되는 시작 레벨(이상)
//   quiz = 레벨 번호(챌린지 c1~c3는 항상 인정) / scale = 레벨 번호(25·26은 _scaleTierLvl 기준, 즉 2) / combo = 챕터 번호(N-1부터)
const DM_TIER_MIN = { quiz: [1, 2, 5, 7, 8], scale: [1, 2, 3, 8, 14], combo: [1, 2, 4, 6, 9] };
const DM_COMBO_KEY_LEVEL = { 1: 6, 2: 8, 3: 6, 4: 6, 5: 6, 6: 6, 7: 6, 8: 6, 9: 6 };   // chord-combo.js COMBO_V2_REQ(챕터별 종합 레벨)와 같아야 함
const DM_COMBO_KEY_CLEAR_AT = 5;                                                       // chord-combo.js COMBO_V2_CLEAR_AT_KEY와 같아야 함

function _dmUid() { const a = getStoredAuth(); return (a && a.userId) || 'anon'; }
function _dmKey() { return 'dm2_state_' + _dmUid(); }
function dmLoad() {
  const today = _kstToday();
  let o = null;
  try { o = JSON.parse(localStorage.getItem(_dmKey())); } catch (_) {}
  if (!o || o.date !== today) o = { date: today, done: {}, play: 0, attended: false, stamp: null };
  return o;
}
function dmSave(o) { try { localStorage.setItem(_dmKey(), JSON.stringify(o)); } catch (_) {} }
function dmDoneCount(s) { return DM_KINDS.filter(function (k) { return s.done[k]; }).length; }
function dmTier() { return Math.max(0, PERSONA_STAGES.indexOf(getUserPersona())); }   // 0~4

// DB 페르소나(user_persona_profile — home.js loadProfileFromDB와 같은 소스) → 로컬 동기화.
// 첫 접속은 홈보다 이 페이지가 먼저 열려서, 새 기기·재설치·다른 기기에서의 승급 직후엔 로컬 값(기본 unboxing)이 낡았을 수 있다.
// setUserPersona()는 DB에 되쓰기하므로 쓰지 않고 로컬에만 반영. 비로그인·실패·3초 초과는 로컬 값 그대로.
async function dmSyncPersona() {
  const session = await _freshSession();   // 앱을 1시간 넘게 켜 둔 뒤에도 만료된 토큰을 보내지 않게
  const token = session?.access_token, userId = session?.user?.id;
  if (!token || !userId) return;
  const ctl = new AbortController();
  const timer = setTimeout(function () { ctl.abort(); }, 3000);
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/user_persona_profile?user_id=eq.${userId}&select=persona`,
      { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` }, signal: ctl.signal });
    if (!resp.ok) return;
    const rows = await resp.json();
    const p = rows[0] && rows[0].persona;
    if (p && PERSONA_STAGES.indexOf(p) !== -1 && p !== getUserPersona()) localStorage.setItem('user_persona', p);
  } catch (_) {
  } finally {
    clearTimeout(timer);
  }
}

// 리하모니 화성학에서 지금 열려 있는 가장 높은 챕터 — chord-combo.js _comboV2MaxChapter와 같은 규칙(저장된 진행도에서 계산)
function _dmComboOpenChapter() {
  let prog = {};
  try { prog = JSON.parse(localStorage.getItem('chorditor_combo_progress_v1_' + _dmUid())) || {}; } catch (_) {}
  let maxSkip = 0;
  (Array.isArray(prog._skips) ? prog._skips : []).forEach(function (n) { if (n >= 2 && n <= 9 && n > maxSkip) maxSkip = n; });
  if (typeof prog._skip === 'number' && prog._skip >= 2 && prog._skip <= 9 && prog._skip > maxSkip) maxSkip = prog._skip;
  const keyPassed = function (c) {
    if (maxSkip > 0 && c < maxSkip) return true;
    for (let k = c; k <= 9; k++) if ((prog[k + '-' + DM_COMBO_KEY_LEVEL[k]] || 0) >= DM_COMBO_KEY_CLEAR_AT) return true;
    return false;
  };
  for (let n = 9; n >= 2; n--) if (keyPassed(n - 1)) return n;
  return 1;
}
// 티어 시작 챕터가 아직 안 열렸으면(순차 해금) 열린 최고 챕터로 낮춤 — 풀 수 없는 미션이 되지 않게
function dmComboMinChapter() { return Math.min(DM_TIER_MIN.combo[dmTier()], _dmComboOpenChapter()); }
// 화면에 보여줄 훈련별 시작 레벨
function dmMinLevel(kind) { return kind === 'combo' ? dmComboMinChapter() : DM_TIER_MIN[kind][dmTier()]; }

function dmLevelEligible(kind, level) {
  if (kind === 'quiz') {
    if (/^c\d/.test(String(level))) return true;
    return Number(level) >= DM_TIER_MIN.quiz[dmTier()];
  }
  if (kind === 'scale') return _scaleTierLvl(Number(level)) >= DM_TIER_MIN.scale[dmTier()];
  if (kind === 'combo') return parseInt(String(level), 10) >= dmComboMinChapter();
  return false;
}

// 미션 2개 이상 완료 + 아직 오늘 도장 전이면 출석 도장을 찍는다(하루 한 번은 서버가 보장 — 다시 보내도 안전). 연출용 결과는 stamp에 남겨 attendance.html이 보여준다.
//  '출석함'(attended)은 서버가 답한 뒤에만 적는다 — 보내기 전에 적으면 답이 오기 전에 화면이 닫혔을 때 그날 다시 보내지 않아 출석이 빠졌다.
//  보내는 중인지는 저장하지 않고 이 화면의 메모리에만 둔다. 앱이 뒤에 있으면 상한 타이머도 멈추므로, 보낸 지 오래된 요청은 '보내는 중'으로 치지 않는다.
const DM_ATTEND_WAIT_MS = 15000;
let _dmAttending = null;   // { p, day, at }
function _dmStamped(s) { return !!(s.attended && s.stamp); }   // 도장 정보 없이 '출석함'만 있는 옛 기록 = 요청이 도중에 끊긴 것
function dmEnsureAttended() {
  const s = dmLoad();
  if (_dmStamped(s) || dmDoneCount(s) < DM_REQUIRED) return Promise.resolve(null);
  const a = _dmAttending;
  if (a && a.day === s.date && Date.now() - a.at < DM_ATTEND_WAIT_MS) return a.p;   // 동시에 부르면 같은 요청을 기다림
  const cur = { day: s.date, at: Date.now() };
  _dmAttending = cur;
  cur.p = _dmAttend(s.date).finally(function () { if (_dmAttending === cur) _dmAttending = null; });
  return cur.p;
}
async function _dmAttend(day) {
  try {
    const res = await Promise.race([advanceAttendance(), new Promise(function (done) { setTimeout(function () { done(null); }, DM_ATTEND_WAIT_MS); })]);
    if (!res) return null;   // 못 찍음 — 적어 둔 것이 없으니 다음 기회에 다시
    const t = dmLoad();
    if (t.date !== day || _dmStamped(t)) return null;   // 날짜가 바뀌었거나 다른 요청이 먼저 적음
    t.attended = true;
    t.stamp = { day: res.day, advanced: !!res.advanced, reward: res.reward || 0, seen: false };
    dmSave(t);
    if (typeof analytics !== 'undefined') analytics.track('daily_mission_attended', { day: res.day, advanced: !!res.advanced, persona: getUserPersona() });
    return res;
  } catch (_) { return null; }
}
// 못 찍은 도장 다시 요청 — 화면을 열 때와 앱에 돌아왔을 때. 할 것이 없으면 기기 기록만 읽고 끝난다.
function dmRetryAttend() {
  dmEnsureAttended().then(function (res) {
    if (res && res.reward > 0 && typeof refreshPeakState === 'function') refreshPeakState();   // 상자를 받았으면 탑바 숫자도 다시
  });
}
document.addEventListener('DOMContentLoaded', dmRetryAttend);
onAppReturn(dmRetryAttend);

// 서버(sync_daily_mission — supabase/daily_mission.sql)와 맞춤: 기기 상태를 보내고(완료 목록은 합집합, 누적 초는 큰 값) 병합 결과를 기기에 반영.
// 재설치·다른 기기에서도 오늘 진행도가 이어지게 한다. 비로그인·실패는 기기 값만으로 동작하고, 다음 호출 때 전체 상태를 다시 보내므로 놓친 것이 없다.
async function dmSyncServer() {
  try {
    const s = dmLoad();
    const done = DM_KINDS.filter(function (k) { return s.done[k]; });
    const r = await _peakRpc('sync_daily_mission', { p_done: done, p_play_sec: Math.floor(s.play || 0) });
    if (!r || !r.ok) return false;
    const t = dmLoad();   // 응답을 기다리는 사이에 바뀌었을 수 있어 다시 읽어서 병합
    if (t.date !== s.date || (r.date && r.date !== s.date)) return false;   // 날짜가 바뀐 뒤 온 답은 버림(어제 미션이 오늘 것이 되지 않게)
    (r.done || []).forEach(function (k) { if (DM_KINDS.indexOf(k) >= 0) t.done[k] = true; });
    t.play = Math.max(t.play || 0, r.play_sec || 0);
    if (t.play >= DM_PLAY_GOAL_SEC) t.done.play = true;
    dmSave(t);
    await dmEnsureAttended();   // 다른 기기에서 이미 2개를 끝냈다면 여기서 도장
    return true;
  } catch (_) { return false; }
}

// 짧은 안내 토스트 — 페이지마다 따로 정의된 showTextToast는 #text-toast 요소가 있는 홈·에디터·사전에서만 동작해서, 훈련 페이지·오늘의 미션 페이지에서는 아무것도 안 떴다.
// 요소를 직접 만들어 쓰므로 어느 페이지에서나 동작(스타일은 공용 .text-toast).
let _dmToastTimer = null;
function dmToast(msg) {
  try {
    let el = document.getElementById('dm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dm-toast';
      el.className = 'text-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    if (_dmToastTimer) clearTimeout(_dmToastTimer);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    _dmToastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  } catch (_) {}
}

// 관리자 전용 진단(attendance.html 제목 길게 누르기): sync_daily_mission을 직접 불러 서버가 뭐라고 답하는지 그대로 돌려준다.
// _peakRpc는 실패를 조용히 삼켜서(null) 원인을 알 수 없어, 앱에서 콘솔 없이 확인하려고 둔 것. 일반 유저에게는 노출되지 않는다.
async function dmDebugSync() {
  try {
    const raw = localStorage.getItem(SUPABASE_STORAGE_KEY);
    const a = raw ? JSON.parse(raw) : null;
    if (!a || !a.access_token) return '로그인 세션 없음(토큰 없음)';
    const s = dmLoad();
    const done = DM_KINDS.filter(function (k) { return s.done[k]; });
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/sync_daily_mission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON, Authorization: 'Bearer ' + a.access_token },
      body: JSON.stringify({ p_done: done, p_play_sec: Math.floor(s.play || 0) }),
    });
    return '기기 상태: ' + JSON.stringify({ date: s.date, done: done, play: s.play, attended: s.attended }) + ' / 서버 응답: ' + r.status + ' ' + (await r.text()).slice(0, 300);
  } catch (e) { return '호출 실패: ' + (e && e.message); }
}

// 훈련 페이지가 레벨 세션을 끝냈을 때 호출 — 그 훈련 미션이 아직이고 조건 레벨이면 완료 처리
async function dailyMissionReport(kind, level) {
  try {
    const s = dmLoad();
    if (s.done[kind] || !dmLevelEligible(kind, level)) return;
    s.done[kind] = true;
    dmSave(s);
    if (typeof analytics !== 'undefined') analytics.track('daily_mission_done', { kind: kind, level: String(level), persona: getUserPersona(), done_count: dmDoneCount(s) });
    dmSyncServer();             // 서버에도 기록(기다리지 않음 — 도장은 아래 로컬 판정이 바로)
    await dmEnsureAttended();
  } catch (_) {}
}

// 코드반주 훈련: 재생이 멈출 때마다 재생한 초를 누적, 5분이 되면 완료
async function dailyMissionAddPlay(sec) {
  try {
    if (!(sec > 0)) return;
    const s = dmLoad();
    s.play = (s.play || 0) + sec;
    if (s.play >= DM_PLAY_GOAL_SEC && !s.done.play) {
      s.done.play = true;
      if (typeof analytics !== 'undefined') analytics.track('daily_mission_done', { kind: 'play', persona: getUserPersona(), done_count: dmDoneCount(s) });
    }
    dmSave(s);
    dmSyncServer();             // 서버에도 누적 초 기록(기다리지 않음)
    await dmEnsureAttended();
  } catch (_) {}
}

// ── 출석 (1.5.3, 2026-12-23) ─────────────────────────────────
// 콘텐츠 하나를 끝내면 그날 출석: 여정 노드 / 코드맞추기 / 스케일 퀴즈 / 리하모니 화성학 1회, 또는 코드반주 누적 5분.
//   attendReport(kind) → 요청 번호·날짜를 먼저 저장 → attendSend() → attend_v3(같은 번호면 서버가 처음 결과를 다시 줌)
//   보여주는 것은 attendGate(다음 동작) 한 곳 — 완료 화면 직전에서 부른다. 서버 답이 늦게 와도 여기서는 화면을 띄우지 않는다.
// 상태(계정별): day = 마지막으로 보고한 날 / pend = 아직 답을 못 받은 요청 / show = 아직 안 보여준 출석 화면 / box = 화면 뒤에 도착한 상자 / play = 코드반주 누적 초
const ATT_PLAY_GOAL_SEC = 300;
const ATT_SEND_WAIT_MS = 15000;
function _attUid() { const a = getStoredAuth(); return (a && a.userId) || 'anon'; }
function attendLoad(uid) {
  let o = null;
  try { o = JSON.parse(localStorage.getItem('att_state_' + (uid || _attUid()))); } catch (_) {}
  return Object.assign({ day: null, pend: [], show: null, box: 0, play: null }, o);
}
function _attSave(o, uid) { try { localStorage.setItem('att_state_' + (uid || _attUid()), JSON.stringify(o)); } catch (_) {} }
function attendDoneToday() { return attendLoad().day === _kstToday(); }   // 이 기기에서 오늘 콘텐츠를 끝냈는가
function attendPlaySec() { const p = attendLoad().play; return p && p.date === _kstToday() ? p.sec : 0; }

function attendReport(kind) {
  try {
    const st = attendLoad(), today = _kstToday();
    if (st.day === today) return;
    const id = _newRequestId();
    st.day = today;
    st.pend.push({ id: id, day: today, kind: kind });
    st.show = { id: id, date: today, data: null };
    _attSave(st);
    attendSend();
  } catch (_) {}
}

// 코드반주: 재생이 멈출 때마다 초를 누적(기기에만), 5분이 되면 출석
function attendAddPlay(sec) {
  try {
    if (!(sec > 0)) return;
    const st = attendLoad(), today = _kstToday();
    st.play = { date: today, sec: (st.play && st.play.date === today ? st.play.sec : 0) + sec };
    _attSave(st);
    if (st.play.sec >= ATT_PLAY_GOAL_SEC) attendReport('play');
  } catch (_) {}
}

// 못 받은 요청을 오래된 것부터 보냄. 동시에 여러 번 불러도 한 줄로만 — 답을 받은 뒤에만 pend에서 지움
let _attSending = null;
function attendSend() {
  if (!_attSending) _attSending = _attSendAll().finally(function () { _attSending = null; });
  return _attSending;
}
async function _attSendAll() {
  try {
    const uid = _attUid();
    for (;;) {
      if (_attUid() !== uid) return;
      let st = attendLoad(uid);
      // 어제보다 오래된 것은 버림 — 서버가 오늘 출석으로 처리해 버린다
      const keep = st.pend.filter(function (p) { return p.day === _kstToday() || p.day === _kstYesterday(); });
      if (keep.length !== st.pend.length) { st.pend = keep; _attSave(st, uid); }
      const req = st.pend[0];
      if (!req) return;
      let r = await Promise.race([_peakRpc('attend_v3', { p_id: req.id, p_day: req.day }), new Promise(function (done) { setTimeout(function () { done(null); }, ATT_SEND_WAIT_MS); })]);
      if (!r && !getStoredAuth().token) r = Object.assign({ ok: true }, _localAdvance());   // 비로그인/dev
      if (!r || !r.ok || _attUid() !== uid) return;   // 못 받음 — 남겨 두고 다음 기회에
      st = attendLoad(uid);   // 기다리는 사이 바뀌었을 수 있어 다시 읽음
      st.pend = st.pend.filter(function (p) { return p.id !== req.id; });
      const data = { day: r.day, reward: r.advanced ? (r.reward || 0) : 0, advanced: !!r.advanced, already: !!r.already, stale: !!r.stale };
      const skip = !r.advanced;   // 이미 출석함·25칸·지난달 — 아직 안 띄웠으면 띄우지 않음
      if (st.show && st.show.id === req.id) st.show = skip ? null : Object.assign(st.show, { data: data });
      else if (data.reward > 0) st.box = data.reward;   // 화면은 이미 지나감 — 상자 안내만 다음 기회에
      const open = typeof attendScreenData === 'function' && attendScreenData(req.id, data);   // 떠 있는 화면이면 달력을 그림
      if (open) st.box = 0;
      _attSave(st, uid);
      if (data.reward > 0) _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + data.reward };
      if (r.day != null) _attState = { day: r.day, makeup_left: r.makeup_left, full: !!r.full, loaded: true };
      renderPeakboxBadge();
      if (!r.stale && typeof analytics !== 'undefined') analytics.track('daily_mission_attended', { day: r.day, advanced: !!r.advanced, persona: getUserPersona(), trigger: req.kind });
    }
  } catch (_) {}
}
document.addEventListener('DOMContentLoaded', attendSend);
onAppReturn(attendSend);

// 접속 시 출석 플로우 오케스트레이터 (home 진입에서 호출).
// 자동출석(접속=도장) 폐지됨 — 도장은 데일리미션 완료 트리거로 이전 예정(백엔드 작업 별도).
// 매일 랜덤피크 지급도 접속 시 자동지급 폐지 — claimDailyAttendance는 다른 트리거에서
// 재사용할 예정이라 함수 자체는 남겨두고 여기서만 호출을 끊는다.
async function runDailyAttendanceFlow(onAllDone) {
  if (typeof onAllDone === 'function') onAllDone();
  // claimDailyAttendance(onAllDone);
}

// ── 퀘스트 XP 보상 (레벨 경험치, 상자 개수와 무관하게 티어별 개별 설정) ──
// 누적형: 티어 배열 3번째 원소 = XP. _tierXp(테이블, day, 오버플로XP)로 조회.
function _tierXp(tiers, day, overflowXp) {
  for (const t of tiers) if (t[0] === day) return t[2];
  return overflowXp || 0;
}
// 레벨/업적형: 레벨 구간별 XP.
function _scaleLvlXp(lvl)     { lvl = _scaleTierLvl(lvl); return lvl <= 5 ? 100 : (lvl <= 10 ? 150 : (lvl <= 17 ? 300 : 450)); }
function _quizLvlXp(lvl)      { return lvl <= 2 ? 50  : (lvl <= 5 ? 100 : 200); }
function _scalePerfectXp(lvl) { lvl = _scaleTierLvl(lvl); return lvl <= 5 ? 200 : (lvl <= 17 ? 350 : 600); }
function _perfectXp(lvl)      { return lvl <= 2 ? 200 : (lvl <= 8 ? 350 : 600); }
const _CHALLENGE_XP = { c1: 800, c2: 1200, c3: 1800 };

// ── 행동형 XP (사일런트 적립 — 액션 시 화면표시 없음, 프로필 획득표로 확인) ──
const BEHAVE_XP = {
  share: 100,      // 노트 공유 (리퍼럴 효과 — 마케팅 가치 높음)
  note: 50,        // 노트(프로젝트) 생성 (많이 생성하는 컨텐츠가 아니라 고보상)
  attendance: 15,  // 일일 출석
  per10min: 10,    // 훈련시간 10분당 (quiz·scale)
  progression: 10, // 코드 진행 재생 완료
  strum: 10,       // 주법 훈련 완료
  quiz: 5,         // 코드 맞추기 세션 완료
  scale: 5,        // 스케일 훈련 세션 완료
  image: 2,        // 코드 이미지 저장
  combo: 15,       // 리하모니 화성학 세션 완료 (정답 무관)
};

// ── 퀘스트: 누적출석 (평생 총 출석일수, 30일 순환달력과 별개) ──────
// 티어 3·7·14·30·100·200·365·500 → 상자 1·1·2·3·5·5·10·20. 500 이후 매 100일 → 5.
// 진행값(att_total)·수령여부(att_quest_claimed)는 DB(claim_daily_attendance가 +1) 기준,
// 폴백 시 training_stats 에 저장. 카드에는 "다음 티어 1개"만 표시하고 수령하면 갱신.
// 3번째 원소 = XP. 오버플로(500+)는 _tierXp overflowXp=1500.
const ATT_QUEST_TIERS = [[3, 1, 50], [7, 1, 100], [14, 2, 150], [30, 3, 300], [100, 5, 600], [200, 5, 900], [365, 10, 1500], [500, 20, 3000]];

// 마지막 수령 임계(claimed) 기준 다음 티어 {day, reward}. 365 이후 매 100일 상자5.
function _attQuestNext(claimed) {
  for (const [d, r] of ATT_QUEST_TIERS) if (claimed < d) return { day: d, reward: r };
  return { day: claimed + 100, reward: 5 };
}

// 폴백: training_stats 에서 att_total / att_quest_claimed 조회
function _localAttQuestGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { total: s.att_total || 0, claimed: s.att_quest_claimed || 0 };
}
function _localAttQuestSetClaimed(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.att_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

// 누적출석 퀘스트 상태 로드 (RPC 우선, 폴백)
async function loadAttendanceQuest() {
  const r = await _peakRpc('get_attendance_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localAttQuestGet();
  const n = _attQuestNext(l.claimed);
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

// 누적출석 퀘스트 1단계 수령 (RPC 우선, 폴백). 성공 시 상자 지급 + 카드 갱신.
async function claimAttendanceQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(ATT_QUEST_TIERS, (await loadAttendanceQuest()).next_day, 1500);
  const r = await _peakRpc('claim_attendance_quest');
  if (r) {
    if (!r.ok) return; // 미도달
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localAttQuestGet();
    const n = _attQuestNext(l.claimed);
    if (l.total < n.day) return; // 미도달
    _localAttQuestSetClaimed(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList(); // 다음 티어로 갱신
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 코드이미지 저장 (누적 stat_images, 1회성, 반복 없음) ──────
// 티어 1·5·15·30·50·100·200·500·1000 → 상자 1·1·1·2·2·3·3·5·10. 1000 이후 종료.
// 진행값 = 기존 stat_images(순수 이미지 저장 누적), 폴백 시 chorditor_stats.images.
const IMG_QUEST_TIERS = [[1, 1, 30], [5, 1, 50], [15, 1, 100], [30, 2, 150], [50, 2, 250], [100, 3, 350], [200, 3, 500], [500, 5, 900], [1000, 10, 1800]];

// 다음 티어 {day, reward}. 종료 시 day=0.
function _imgQuestNext(claimed) {
  for (const [d, r] of IMG_QUEST_TIERS) if (claimed < d) return { day: d, reward: r };
  return { day: 0, reward: 0 };
}
function _localImgQuestGet() {
  const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
  return { total: s.images || 0, claimed: s.img_quest_claimed || 0 };
}
function _localImgQuestSetClaimed(claimed) {
  const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
  s.img_quest_claimed = claimed;
  localStorage.setItem(STATS_KEY, JSON.stringify(s));
}

async function loadImageQuest() {
  const r = await _peakRpc('get_image_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localImgQuestGet();
  const n = _imgQuestNext(l.claimed);
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

async function claimImageQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(IMG_QUEST_TIERS, (await loadImageQuest()).next_day);
  const r = await _peakRpc('claim_image_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localImgQuestGet();
    const n = _imgQuestNext(l.claimed);
    if (n.day === 0 || l.total < n.day) return;
    _localImgQuestSetClaimed(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 노트 생성 / 노트 공유 (누적, 1회성, 반복 없음) ──────────
// 티어(생성·공유 동일) 1·3·5·10·15·20·30·50 → 상자 1·2·2·2·2·3·3·5. 50 종료.
// 생성 진행값 = stat_notes(프로젝트 생성 시 +1), 공유 = stat_shares(기존). 폴백 chorditor_stats.
const NOTE_QUEST_TIERS = [[1, 1, 50], [3, 2, 100], [5, 2, 150], [10, 2, 200], [15, 2, 250], [20, 3, 300], [30, 3, 450], [50, 5, 750]];

function _noteQuestNext(claimed) {
  for (const [d, r] of NOTE_QUEST_TIERS) if (claimed < d) return { day: d, reward: r };
  return { day: 0, reward: 0 };
}
// kind: 'create' | 'share'. 폴백 진행값·claimed 키 매핑.
function _localNoteQuestGet(kind) {
  const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
  const total = kind === 'create' ? (s.notes || 0) : (s.shares || 0);
  const ck = kind === 'create' ? 'note_quest_claimed' : 'share_quest_claimed';
  return { total, claimed: s[ck] || 0 };
}
function _localNoteQuestSetClaimed(kind, claimed) {
  const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
  s[kind === 'create' ? 'note_quest_claimed' : 'share_quest_claimed'] = claimed;
  localStorage.setItem(STATS_KEY, JSON.stringify(s));
}

async function loadNoteQuest(kind) {
  const fn = kind === 'create' ? 'get_note_create_quest' : 'get_note_share_quest';
  const r = await _peakRpc(fn);
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localNoteQuestGet(kind);
  const n = _noteQuestNext(l.claimed);
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

async function claimNoteQuest(kind) {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(NOTE_QUEST_TIERS, (await loadNoteQuest(kind)).next_day);
  const fn = kind === 'create' ? 'claim_note_create_quest' : 'claim_note_share_quest';
  const r = await _peakRpc(fn);
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localNoteQuestGet(kind);
    const n = _noteQuestNext(l.claimed);
    if (n.day === 0 || l.total < n.day) return;
    _localNoteQuestSetClaimed(kind, n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}
function claimNoteCreateQuest() { return claimNoteQuest('create'); }
function claimNoteShareQuest() { return claimNoteQuest('share'); }

// ── 퀘스트: 누적 훈련시간 (training_time_min 분, 무한 반복) ──────────
// 티어(분) 10·30·60·180·300·600·1800·3000·6000 → 상자 1·1·2·2·2·3·3·5·10.
// 6000분 이후 매 600분 → 상자5. 진행값=training_time_min, 폴백 training_stats.
const TIME_QUEST_TIERS = [[10, 1, 50], [30, 1, 100], [60, 2, 150], [180, 2, 250], [300, 2, 350], [600, 3, 500], [1800, 3, 800], [3000, 5, 1300], [6000, 10, 2500]];

function _timeQuestNext(claimed) {
  for (const [m, r] of TIME_QUEST_TIERS) if (claimed < m) return { day: m, reward: r };
  return { day: claimed + 600, reward: 5 };
}
function _fmtTimeGoal(min) { return min < 60 ? min + '분' : (min / 60) + '시간'; }
function _localTimeQuestGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { total: Math.floor(s.training_time_min || 0), claimed: s.time_quest_claimed || 0 };
}
function _localTimeQuestSetClaimed(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.time_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadTimeQuest() {
  const r = await _peakRpc('get_time_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localTimeQuestGet();
  const n = _timeQuestNext(l.claimed);
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

async function claimTimeQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(TIME_QUEST_TIERS, (await loadTimeQuest()).next_day, 2500);
  const r = await _peakRpc('claim_time_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localTimeQuestGet();
    const n = _timeQuestNext(l.claimed);
    if (l.total < n.day) return;
    _localTimeQuestSetClaimed(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 코드맞추기 누적완료횟수 (quiz sessions_completed 합, 무한반복) ──
// 티어 1·5·15·30·50·100·200·300·400·500 → 상자 1·1·2·2·2·3·3·3·3·5. 500 이후 매 50회 → 2.
// 진행값 = quiz_level_stats 합(폴백 quiz_stats_level*), 수령추적 = quiz_quest_claimed.
const QUIZ_QUEST_TIERS = [[1, 1, 30], [5, 1, 50], [15, 2, 100], [30, 2, 150], [50, 2, 250], [100, 3, 400], [200, 3, 550], [300, 3, 700], [400, 3, 850], [500, 5, 1200]];

function _quizQuestNext(claimed) {
  for (const [d, r] of QUIZ_QUEST_TIERS) if (claimed < d) return { day: d, reward: r };
  return { day: claimed + 50, reward: 2 };
}
// 폴백: quiz_stats_level* 전 레벨·전 모드 sessionsCompleted 합
function _localQuizTotal() {
  let sum = 0;
  for (let n = 0; n < localStorage.length; n++) {
    const k = localStorage.key(n);
    if (!k || !k.startsWith('quiz_stats_level')) continue;
    try {
      const o = JSON.parse(localStorage.getItem(k) || '{}');
      for (const m of ['name-from-diagram', 'diagram-from-name'])
        if (o[m]) sum += o[m].sessionsCompleted || 0;
    } catch (_) {}
  }
  return sum;
}
function _localQuizClaimedGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return s.quiz_quest_claimed || 0;
}
function _localQuizClaimedSet(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.quiz_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadQuizQuest() {
  const r = await _peakRpc('get_quiz_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const total = _localQuizTotal();
  const claimed = _localQuizClaimedGet();
  const n = _quizQuestNext(claimed);
  return { total, claimed, next_day: n.day, next_reward: n.reward };
}

async function claimQuizQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(QUIZ_QUEST_TIERS, (await loadQuizQuest()).next_day, 1200);
  const r = await _peakRpc('claim_quiz_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const total = _localQuizTotal();
    const claimed = _localQuizClaimedGet();
    const n = _quizQuestNext(claimed);
    if (total < n.day) return;
    _localQuizClaimedSet(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 초대 확정 수 ────────────────────────────────────
// 진행값 = referrals 중 confirmed_at 채워진 수(피초대자가 레벨2 도달한 건만).
// 다른 유저 상태에 의존하는 값이라 로컬로 셀 수 없다 — 비로그인/오프라인 시엔
// 카드는 항상 노출하되 진행도만 0/첫티어로 표시(수령은 로그인해야 가능).
const INVITE_QUEST_TIERS = [[1, 3, 200], [3, 5, 400], [5, 8, 700], [10, 15, 1500]];

async function loadInviteQuest() {
  const r = await _peakRpc('get_invite_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  return { total: 0, claimed: 0, next_day: INVITE_QUEST_TIERS[0][0], next_reward: INVITE_QUEST_TIERS[0][1] };
}

async function claimInviteQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const q = await loadInviteQuest();
  if (!q) return;
  const _xpGain = _tierXp(INVITE_QUEST_TIERS, q.next_day, 1500);
  const r = await _peakRpc('claim_invite_quest');
  if (!r || !r.ok) return;
  _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore);
  addXp(_xpGain);
}

// ── 퀘스트: 스케일 훈련 누적완료횟수 (코드맞추기 누적과 동일 티어) ──────
// 진행값 = scale_completed(폴백 training_stats.scale_completed), 수령 = scale_quest_claimed.
function _localScaleQuestGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { total: s.scale_completed || 0, claimed: s.scale_quest_claimed || 0 };
}
function _localScaleQuestSetClaimed(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.scale_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadScaleQuest() {
  const r = await _peakRpc('get_scale_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localScaleQuestGet();
  const n = _quizQuestNext(l.claimed); // 티어 동일
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

async function claimScaleQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(QUIZ_QUEST_TIERS, (await loadScaleQuest()).next_day, 1200);
  const r = await _peakRpc('claim_scale_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localScaleQuestGet();
    const n = _quizQuestNext(l.claimed);
    if (l.total < n.day) return;
    _localScaleQuestSetClaimed(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 스케일 훈련 레벨 첫 완료 (레벨 1~20, 순차, 1회성) ──────────
// 각 레벨 1회 완료 시 clear. 보상 1~5→1, 6~10→2, 11~17→3, 18~20→5. MAX=20.
const SCALE_LVL_MAX = 20;
// 메이저 펜타토닉(25)·메이저 블루스(26)는 기본 레벨(1~5)과 같은 보상 구간 — 서버 supabase/scale_major_levels.sql 과 동기화
function _scaleTierLvl(lvl) { return (lvl === 25 || lvl === 26) ? 2 : lvl; }
function _scaleLvlReward(lvl) { lvl = _scaleTierLvl(lvl); return lvl <= 5 ? 1 : (lvl <= 10 ? 2 : (lvl <= 17 ? 3 : 5)); }

// 스케일 레벨 완료 기록(scale-level.js 제출 완료 시 호출). 폴백은 로컬 stats 사용.
async function markScaleLevelCleared(level) { await _peakRpc('mark_scale_level_cleared', { p_level: level }); }

function _localScaleClearedGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { cleared: s.scale_cleared || {}, claimed: s.scale_lvl_quest_claimed || 0 };
}
function _localScaleLvlClaimedSet(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.scale_lvl_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadScaleLevelQuest() {
  const r = await _peakRpc('get_scale_level_quest');
  if (r) return { next_level: r.next_level, reward: r.reward, done: r.done };
  const l = _localScaleClearedGet();
  const next = l.claimed + 1;
  if (next > SCALE_LVL_MAX) return { next_level: 0, reward: 0, done: false };
  return { next_level: next, reward: _scaleLvlReward(next), done: !!l.cleared[next] };
}

async function claimScaleLevelQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _scaleLvlXp((await loadScaleLevelQuest()).next_level);
  const r = await _peakRpc('claim_scale_level_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localScaleClearedGet();
    const next = l.claimed + 1;
    if (next > SCALE_LVL_MAX || !l.cleared[next]) return;
    _localScaleLvlClaimedSet(next);
    const local = _localPeakGet();
    const reward = _scaleLvlReward(next);
    _localPeakSet(local.balance, local.peakbox_count + reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 코드반주 훈련 누적 횟수 (코드맞추기 누적과 동일 티어) ────────
// 옛 '코드 진행 리스트'와 '주법 리듬 훈련' 퀘스트를 하나로 통합. 카운터는 progression_completed 하나(옛 strum_completed는 서버에서 합산 이관 예정).
// 진행값 = progression_completed(폴백 training_stats.progression_completed), 수령 = progression_quest_claimed.
function _localProgressionQuestGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { total: s.progression_completed || 0, claimed: s.progression_quest_claimed || 0 };
}
function _localProgressionQuestSetClaimed(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.progression_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadProgressionQuest() {
  const r = await _peakRpc('get_progression_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localProgressionQuestGet();
  const n = _quizQuestNext(l.claimed);
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

async function claimProgressionQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(QUIZ_QUEST_TIERS, (await loadProgressionQuest()).next_day, 1200);
  const r = await _peakRpc('claim_progression_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localProgressionQuestGet();
    const n = _quizQuestNext(l.claimed);
    if (l.total < n.day) return;
    _localProgressionQuestSetClaimed(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 점진 가속 목표 BPM 도달 누적 횟수 ────────
// 코드반주 훈련에서 점진 가속을 켜고 시작 BPM에서 올라가 목표 BPM에 닿을 때마다 1회(재생 한 번에 한 번).
// 티어는 코드맞추기 누적과 같고 보상만 다름: [횟수, 상자, XP]. 500회 이후 매 100회마다 상자 3 / 250XP.
// 진행값 = ramp_completed(폴백 training_stats.ramp_completed), 수령 = ramp_quest_claimed.
const RAMP_QUEST_TIERS = [[1, 2, 50], [5, 2, 75], [15, 3, 150], [30, 3, 150], [50, 3, 250], [100, 4, 500], [200, 4, 600], [300, 4, 750], [400, 4, 1000], [500, 6, 1000]];
function _rampQuestNext(claimed) {
  for (const [d, r] of RAMP_QUEST_TIERS) if (claimed < d) return { day: d, reward: r };
  return { day: claimed + 100, reward: 3 };
}
function _localRampQuestGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return { total: s.ramp_completed || 0, claimed: s.ramp_quest_claimed || 0 };
}
function _localRampQuestSetClaimed(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.ramp_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadRampQuest() {
  const r = await _peakRpc('get_ramp_quest');
  if (r) return { total: r.total, claimed: r.claimed, next_day: r.next_day, next_reward: r.next_reward };
  const l = _localRampQuestGet();
  const n = _rampQuestNext(l.claimed);
  return { total: l.total, claimed: l.claimed, next_day: n.day, next_reward: n.reward };
}

async function claimRampQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _tierXp(RAMP_QUEST_TIERS, (await loadRampQuest()).next_day, 250);
  const r = await _peakRpc('claim_ramp_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const l = _localRampQuestGet();
    const n = _rampQuestNext(l.claimed);
    if (l.total < n.day) return;
    _localRampQuestSetClaimed(n.day);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + n.reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + n.reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 스케일 훈련 레벨별 퍼펙트 (반복, 레벨 독립) ────────────────
// 각 레벨 100%정답(오답0) 제출 3회 누적마다 상자. 보상 1~5→3, 6~17→5, 18~20→8. 레벨 1~20.
// 스케일 레벨 이름(scale-training.html 과 동기화 — 변경 시 함께 수정).
const SCALE_LEVEL_NAMES = {
  1: '메이저 스케일', 2: '마이너 펜타토닉 스케일', 3: '마이너 블루스 스케일',
  4: '내추럴 마이너 스케일', 5: '하모닉 마이너 스케일',
  6: '4도 세컨더리 도미넌트', 7: '5도 세컨더리 도미넌트', 8: '6도 세컨더리 도미넌트',
  9: '2도 세컨더리 도미넌트', 10: '3도 세컨더리 도미넌트',
  11: '아이오니안 스케일', 12: '도리안 스케일', 13: '프리지안 스케일',
  14: '리디안 스케일', 15: '믹솔리디안 스케일', 16: '에올리안 스케일', 17: '로크리안 스케일',
  18: '멜로딕 마이너 스케일', 19: '프리지안 도미넌트 스케일', 20: '믹솔리디안 b9 b13 스케일',
  25: '메이저 펜타토닉 스케일', 26: '메이저 블루스 스케일',
};
function _scalePerfectReward(lvl) { lvl = _scaleTierLvl(lvl); return lvl <= 5 ? 3 : (lvl <= 17 ? 5 : 8); }

// 화면에 보이는 스케일 레벨 번호 — 내부 번호(ID, 서버 기록·분석 기준)와 다름.
// 챕터1에 메이저 펜타토닉(ID 25)·메이저 블루스(ID 26)를 끼우면서 기존 레벨의 기록이 어긋나지 않게 ID는 그대로 두고 표시 번호만 바꿈.
// 표시 순서(2026-11-25 메이저 펜타토닉과 메이저 순서 바꿈): 1 = 메이저 펜타토닉(ID 25), 2 = 메이저(ID 1), 3 = 메이저 블루스(ID 26), 4~ = ID 2~(+2).
// scale-training.html 배지·카드 순서와 동기화.
function scaleLevelDisplayNo(id) {
  if (id === 25) return 1;
  if (id === 1) return 2;
  if (id === 26) return 3;
  return id + 2;
}

// 퀘스트 대상 스케일 레벨 ID를 화면 표시 순서로: 25(메이저 펜타토닉), 1(메이저), 26(메이저 블루스), 2~20
const SCALE_QUEST_LEVELS_DISPLAY_ORDER = [25, 1, 26, ...Array.from({ length: SCALE_LVL_MAX - 1 }, (_, i) => i + 2)];

// ── 퀘스트: 신규 레벨(25·26) 첫 완료 — 순차 체인(1~20)과 독립된 1회성 퀘스트 ─────────────
// 서버: get_scale_bonus_quest / claim_scale_bonus_quest (supabase/scale_major_levels.sql). 폴백은 로컬 stats.
const SCALE_BONUS_LEVELS = [25, 26];
function _localScaleBonusClaimedGet() {
  return JSON.parse(localStorage.getItem('training_stats') || '{}').scale_bonus_claimed || {};
}
function _localScaleBonusClaimedSet(obj) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.scale_bonus_claimed = obj;
  localStorage.setItem('training_stats', JSON.stringify(s));
}
async function loadScaleBonusQuest() {
  const r = await _peakRpc('get_scale_bonus_quest');
  if (Array.isArray(r)) return r;
  const cleared = _localScaleClearedGet().cleared;
  const claimed = _localScaleBonusClaimedGet();
  return SCALE_BONUS_LEVELS.map(L => ({ level: L, done: !!cleared[L], claimed: !!claimed[L], reward: _scaleLvlReward(L) }));
}
async function claimScaleBonusQuest(level) {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _scaleLvlXp(level);
  const r = await _peakRpc('claim_scale_bonus_quest', { p_level: level });
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const claimed = _localScaleBonusClaimedGet();
    if (claimed[level] || !_localScaleClearedGet().cleared[level]) return;
    claimed[level] = true;
    _localScaleBonusClaimedSet(claimed);
    const local = _localPeakGet();
    const reward = _scaleLvlReward(level);
    _localPeakSet(local.balance, local.peakbox_count + reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore);
  addXp(_xpGain);
}
// 카드의 onclick은 함수 이름 문자열 + '()' 형식이라 레벨별 래퍼를 둠
function claimScaleBonus25() { return claimScaleBonusQuest(25); }
function claimScaleBonus26() { return claimScaleBonusQuest(26); }

// 스케일 퍼펙트 제출 서버 카운트(scale-level.js 에서 호출). 폴백은 로컬 stat 사용.
async function incrementScalePerfect(level) { await _peakRpc('increment_scale_perfect', { p_level: level }); }

function _localScalePerfectTotal(lvl) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return (s.scale_perfect || {})[lvl] || 0;
}
function _localScalePerfectClaimedGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return s.scale_perfect_claimed || {};
}
function _localScalePerfectClaimedSet(obj) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.scale_perfect_claimed = obj;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadScalePerfectQuest() {
  const r = await _peakRpc('get_scale_perfect_quest');
  if (Array.isArray(r)) return r;
  const claimed = _localScalePerfectClaimedGet();
  const arr = [];
  for (const L of SCALE_QUEST_LEVELS_DISPLAY_ORDER) {
    const total = _localScalePerfectTotal(L);
    arr.push({ level: L, perfect: total, earned: Math.floor(total / 3),
      claimed: claimed[L] || 0, reward: _scalePerfectReward(L) });
  }
  return arr;
}

async function claimScalePerfectQuest(level) {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _scalePerfectXp(level);
  const r = await _peakRpc('claim_scale_perfect_quest', { p_level: level });
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const total = _localScalePerfectTotal(level);
    const claimedObj = _localScalePerfectClaimedGet();
    const claimed = claimedObj[level] || 0;
    if (Math.floor(total / 3) <= claimed) return;
    claimedObj[level] = claimed + 1;
    _localScalePerfectClaimedSet(claimedObj);
    const local = _localPeakGet();
    const reward = _scalePerfectReward(level);
    _localPeakSet(local.balance, local.peakbox_count + reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// 레벨별 퍼펙트 개별 카드(레벨 1~20)
function _scalePerfectCardsHtml(list) {
  return list.map(q => {
    const pending = q.earned - q.claimed;
    const inCycle = q.perfect - q.claimed * 3;
    const tail = pending > 0
      ? '<button class="quest-card-claim" onclick="_playConfirmSfx();claimScalePerfectQuest(' + q.level + ')">수령</button>'
      : '<span class="quest-card-progress">' + Math.min(inCycle, 3) + ' / 3</span>';
    return '<div class="quest-card">' +
        '<div class="quest-card-info">' +
          '<span class="quest-card-title">(반복) ' + (SCALE_LEVEL_NAMES[q.level] || ('레벨 ' + q.level)) + '</span>' +
          '<span class="quest-card-desc">퍼펙트 정답 3회 마다</span>' +
        '</div>' +
        '<div class="quest-card-stats">' +
          _questRewardHtml(q.reward, _scalePerfectXp(q.level)) +
          '<div class="quest-card-progress-col">' + tail + '</div>' +
        '</div>' +
      '</div>';
  }).join('');
}

// ── 퀘스트: 코드맞추기 레벨 첫 완료 (숫자 레벨 1~11, 순차, 1회성) ──────
// 각 레벨 세션 1회 완료 시 수령. 순차 갱신. 보상 1·2→1, 3~5→2, 6+→3. MAX=11.
const QUIZ_LVL_MAX = 11;
function _quizLvlReward(lvl) { return lvl <= 2 ? 1 : (lvl <= 5 ? 2 : 3); }
function _localQuizLvlDone(lvl) {
  const o = JSON.parse(localStorage.getItem('quiz_stats_level' + lvl) || '{}');
  return (o['name-from-diagram']?.sessionsCompleted || 0) + (o['diagram-from-name']?.sessionsCompleted || 0);
}
function _localQuizLvlClaimedGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return s.quiz_lvl_quest_claimed || 0;
}
function _localQuizLvlClaimedSet(claimed) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.quiz_lvl_quest_claimed = claimed;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadQuizLevelQuest() {
  const r = await _peakRpc('get_quiz_level_quest');
  if (r) return { next_level: r.next_level, reward: r.reward, done: r.done };
  const claimed = _localQuizLvlClaimedGet();
  const next = claimed + 1;
  if (next > QUIZ_LVL_MAX) return { next_level: 0, reward: 0, done: 0 };
  return { next_level: next, reward: _quizLvlReward(next), done: _localQuizLvlDone(next) };
}

async function claimQuizLevelQuest() {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _quizLvlXp((await loadQuizLevelQuest()).next_level);
  const r = await _peakRpc('claim_quiz_level_quest');
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const claimed = _localQuizLvlClaimedGet();
    const next = claimed + 1;
    if (next > QUIZ_LVL_MAX || _localQuizLvlDone(next) < 1) return;
    _localQuizLvlClaimedSet(next);
    const local = _localPeakGet();
    const reward = _quizLvlReward(next);
    _localPeakSet(local.balance, local.peakbox_count + reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 코드맞추기 레벨별 퍼펙트 (반복, 레벨 독립, 아코디언) ──────
// 각 레벨 100%정답 3회 누적마다 상자. 보상 1·2→3, 3~8→5, 9~11→8. 숫자 레벨 1~11.
// 진행값 = quiz_stats_level{L} perfectSessions 모드합, 수령추적 = training_stats.perfect_claimed{L:n}.
// 숫자 레벨 1~11 이름(chord-name-quiz.js LEVEL_CONFIGS 와 동기화 — 변경 시 함께 수정).
const QUIZ_LEVEL_NAMES = {
  1: '필수 코드', 2: '하이코드 입문', 3: '코드 꾸미기', 4: '필수 분수코드',
  5: '필수 7th코드', 6: '프렛의 확장', 7: '기능성 & 오픈코드', 8: '7th 코드 정복하기',
  9: '쉘 보이싱 & 드롭 보이싱', 10: '텐션코드', 11: '하이브리드 코드',
};
function _perfectReward(lvl) { return lvl <= 2 ? 3 : (lvl <= 8 ? 5 : 8); }
function _localPerfectLevelTotal(lvl) {
  const o = JSON.parse(localStorage.getItem('quiz_stats_level' + lvl) || '{}');
  return (o['name-from-diagram']?.perfectSessions || 0) + (o['diagram-from-name']?.perfectSessions || 0);
}
function _localPerfectClaimedGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return s.perfect_claimed || {};
}
function _localPerfectClaimedSet(obj) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.perfect_claimed = obj;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadPerfectQuest() {
  const r = await _peakRpc('get_perfect_quest');
  if (Array.isArray(r)) return r;
  const claimed = _localPerfectClaimedGet();
  const arr = [];
  for (let L = 1; L <= 11; L++) {
    const total = _localPerfectLevelTotal(L);
    arr.push({ level: L, perfect: total, earned: Math.floor(total / 3),
      claimed: claimed[L] || 0, reward: _perfectReward(L) });
  }
  return arr;
}

async function claimPerfectQuest(level) {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _perfectXp(level);
  const r = await _peakRpc('claim_perfect_quest', { p_level: level });
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const total = _localPerfectLevelTotal(level);
    const claimedObj = _localPerfectClaimedGet();
    const claimed = claimedObj[level] || 0;
    if (Math.floor(total / 3) <= claimed) return;
    claimedObj[level] = claimed + 1;
    _localPerfectClaimedSet(claimedObj);
    const local = _localPeakGet();
    const reward = _perfectReward(level);
    _localPeakSet(local.balance, local.peakbox_count + reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

// ── 퀘스트: 코드맞추기 챌린지 퍼펙트 (반복, 챌린지 독립) ──────────────
// c1 브론즈·c2 실버·c3 골드. 각 100%정답 3회 누적마다 상자 10·15·20.
// 진행값 = DB challenge_perfect(폴백 quiz_stats_level{ch}.perfectSessions), 수령 = challenge_claimed.
const CHALLENGE_LIST = [
  { ch: 'c1', name: '브론즈 챌린지', reward: 10 },
  { ch: 'c2', name: '실버 챌린지',   reward: 15 },
  { ch: 'c3', name: '골드 챌린지',   reward: 20 },
];

// 세션 종료 시 챌린지 퍼펙트 서버 카운트(chord-name-quiz.js 에서 호출). 폴백은 로컬 stat 사용.
async function incrementChallengePerfect(ch) { await _peakRpc('increment_challenge_perfect', { p_ch: ch }); }

function _localChallengePerfect(ch) {
  const o = JSON.parse(localStorage.getItem('quiz_stats_level' + ch) || '{}');
  return (o['name-from-diagram']?.perfectSessions || 0) + (o['diagram-from-name']?.perfectSessions || 0);
}
function _localChallengeClaimedGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  return s.challenge_claimed || {};
}
function _localChallengeClaimedSet(obj) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.challenge_claimed = obj;
  localStorage.setItem('training_stats', JSON.stringify(s));
}

async function loadChallengeQuest() {
  const r = await _peakRpc('get_challenge_quest');
  if (Array.isArray(r)) return r;
  const claimed = _localChallengeClaimedGet();
  return CHALLENGE_LIST.map(c => {
    const perfect = _localChallengePerfect(c.ch);
    return { ch: c.ch, perfect, earned: Math.floor(perfect / 3),
      claimed: claimed[c.ch] || 0, reward: c.reward };
  });
}

async function claimChallengeQuest(ch) {
  const _boxBefore = _peakState.peakbox_count || 0;
  const _xpGain = _CHALLENGE_XP[ch] || 0;
  const r = await _peakRpc('claim_challenge_quest', { p_ch: ch });
  if (r) {
    if (!r.ok) return;
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else {
    const perfect = _localChallengePerfect(ch);
    const claimedObj = _localChallengeClaimedGet();
    const claimed = claimedObj[ch] || 0;
    if (Math.floor(perfect / 3) <= claimed) return;
    const reward = (CHALLENGE_LIST.find(c => c.ch === ch) || {}).reward || 0;
    claimedObj[ch] = claimed + 1;
    _localChallengeClaimedSet(claimedObj);
    const local = _localPeakGet();
    _localPeakSet(local.balance, local.peakbox_count + reward);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + reward, loaded: true };
  }
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_xpGain); // 레벨 경험치
}

const _CHALLENGE_NAME = { c1: '브론즈 챌린지', c2: '실버 챌린지', c3: '골드 챌린지' };
// 챌린지 퍼펙트 개별 카드(c1~c3)
function _challengeCardsHtml(list) {
  return list.map(q => {
    const pending = q.earned - q.claimed;
    const inCycle = q.perfect - q.claimed * 3;
    const tail = pending > 0
      ? '<button class="quest-card-claim" onclick="_playConfirmSfx();claimChallengeQuest(\'' + q.ch + '\')">수령</button>'
      : '<span class="quest-card-progress">' + Math.min(inCycle, 3) + ' / 3</span>';
    return '<div class="quest-card">' +
        '<div class="quest-card-info">' +
          '<span class="quest-card-title">(반복) ' + (_CHALLENGE_NAME[q.ch] || q.ch) + '</span>' +
          '<span class="quest-card-desc">퍼펙트 정답 3회 마다</span>' +
        '</div>' +
        '<div class="quest-card-stats">' +
          _questRewardHtml(q.reward, _CHALLENGE_XP[q.ch] || 0) +
          '<div class="quest-card-progress-col">' + tail + '</div>' +
        '</div>' +
      '</div>';
  }).join('');
}

// 레벨별 퍼펙트 개별 카드(레벨 1~11)
function _perfectCardsHtml(list) {
  return list.map(q => {
    const pending = q.earned - q.claimed;      // 수령 대기 횟수
    const inCycle = q.perfect - q.claimed * 3;  // 현재 사이클 누적(0~2)
    const tail = pending > 0
      ? '<button class="quest-card-claim" onclick="_playConfirmSfx();claimPerfectQuest(' + q.level + ')">수령</button>'
      : '<span class="quest-card-progress">' + Math.min(inCycle, 3) + ' / 3</span>';
    return '<div class="quest-card">' +
        '<div class="quest-card-info">' +
          '<span class="quest-card-title">(반복) ' + (QUIZ_LEVEL_NAMES[q.level] || ('레벨 ' + q.level)) + '</span>' +
          '<span class="quest-card-desc">퍼펙트 정답 3회 마다</span>' +
        '</div>' +
        '<div class="quest-card-stats">' +
          _questRewardHtml(q.reward, _perfectXp(q.level)) +
          '<div class="quest-card-progress-col">' + tail + '</div>' +
        '</div>' +
      '</div>';
  }).join('');
}

// ── 퀘스트: 리하모니 화성학 (2026-10-30 개편) ──────────────────────────
// 1회성(장 1~9마다): ① 미니강의 수강 완료 ② 종합(키) 레벨 클리어.  반복(장 무관): 레벨 클리어 5회마다.
// 달성 보고는 chord-combo.js 의 동기화 대기열이 report_combo_quest_event 로 보냄(소급 없음). 서버 SQL = supabase/combo_quest.sql. 진행·수령은 로그인 상태에서만.
// 보상 수량은 서버가 정함 — 아래 상자 수는 표시용이라 SQL(_combo_quest_reward)과 같아야 함. XP는 앱에서만 지급.
//   수강: 상자 1·2장=1 / 3~5장=2 / 6~9장=3, XP 50/100/200 (코드맞추기 레벨 첫 완료와 동일)
//   종합: 상자 1·2장=3 / 3~5장=5 / 6~9장=8, XP 200/350/600 (퍼펙트 반복 한 번 몫과 동일)
//   반복: 레벨 클리어 5회마다 상자 5, XP 400
const COMBO_QUEST_CHAPTERS = 9;
const COMBO_QUEST_CLEAR_EVERY = 5;
const COMBO_CHAPTER_NAMES = {
  1: '다이어토닉코드 이해하기', 2: '코드의 기능 이해하기', 3: '코드 꾸미기',
  4: '세컨더리 도미넌트', 5: '릴레이티드 투-마이너', 6: '도미넌트의 대리코드',
  7: '텐션코드', 8: '마이너 다이어토닉', 9: '모달 인터체인지',
};
function _comboQuestTier(ch) { return ch <= 2 ? 0 : (ch <= 5 ? 1 : 2); }
function _comboQuestReward(kind, ch) {
  if (kind === 'clear') return 5;
  return (kind === 'lecture' ? [1, 2, 3] : [3, 5, 8])[_comboQuestTier(ch)];
}
function _comboQuestXp(kind, ch) {
  if (kind === 'clear') return 400;
  return (kind === 'lecture' ? [50, 100, 200] : [200, 350, 600])[_comboQuestTier(ch)];
}

async function loadComboQuests() {
  const r = await _peakRpc('get_combo_quests');
  if (r && r.ok) return r;
  return { lec: {}, key: {}, clears: 0, clears_claimed: 0 };
}

async function claimComboQuest(kind, ch) {
  const _boxBefore = _peakState.peakbox_count || 0;
  const r = await _peakRpc('claim_combo_quest', { p_kind: kind, p_chapter: kind === 'clear' ? null : ch });
  if (!r || !r.ok) return;
  _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  renderPeakboxBadge();
  renderQuestList();
  showPeakboxRewardModal((_peakState.peakbox_count || 0) - _boxBefore); // 수령 → 상자 획득 표시
  addXp(_comboQuestXp(kind, ch)); // 레벨 경험치
}

function _comboQuestCardHtml(kind, ch, title, desc, canClaim, progText) {
  const tail = canClaim
    ? '<button class="quest-card-claim" onclick="_playConfirmSfx();claimComboQuest(\'' + kind + '\',' + (ch || 0) + ')">수령</button>'
    : '<span class="quest-card-progress">' + progText + '</span>';
  return '<div class="quest-card">' +
      '<div class="quest-card-info">' +
        '<span class="quest-card-title">' + title + '</span>' +
        '<span class="quest-card-desc">' + desc + '</span>' +
      '</div>' +
      '<div class="quest-card-stats">' +
        _questRewardHtml(_comboQuestReward(kind, ch), _comboQuestXp(kind, ch)) +
        '<div class="quest-card-progress-col">' + tail + '</div>' +
      '</div>' +
    '</div>';
}

// 리하모니 화성학 퀘스트 카드. all = 목록 전체(수령 가능한 카드 + 종류별 다음 미달성 1개), claimable = 상단 "수령 가능" 목록용
// 값 1 = 달성(수령 가능) / 2 = 수령 완료 / 없음 = 미달성. 수령 완료는 숨김.
function _comboQuestCards(q) {
  const all = [], claimable = [];
  [['lecture', 'lec', '미니강의 수강 완료'], ['key', 'key', '종합 레벨 클리어']].forEach(function (k) {
    const map = q[k[1]] || {};
    let shownNext = false;
    for (let ch = 1; ch <= COMBO_QUEST_CHAPTERS; ch++) {
      const st = map[ch] | 0;
      if (st >= 2) continue;
      const title = ch + '장 ' + COMBO_CHAPTER_NAMES[ch];
      if (st === 1) {
        const html = _comboQuestCardHtml(k[0], ch, title, k[2], true, '');
        all.push(html); claimable.push(html);
      } else if (!shownNext) {
        shownNext = true;
        all.push(_comboQuestCardHtml(k[0], ch, title, k[2], false, '0 / 1'));
      }
    }
  });
  const clears = q.clears | 0, claimed = q.clears_claimed | 0;
  const canClaim = Math.floor(clears / COMBO_QUEST_CLEAR_EVERY) > claimed;
  const rHtml = _comboQuestCardHtml('clear', 0, '(반복) 리하모니 화성학', '레벨 클리어 ' + COMBO_QUEST_CLEAR_EVERY + '회 마다',
    canClaim, Math.min(clears - claimed * COMBO_QUEST_CLEAR_EVERY, COMBO_QUEST_CLEAR_EVERY) + ' / ' + COMBO_QUEST_CLEAR_EVERY);
  all.push(rHtml);
  if (canClaim) claimable.push(rHtml);
  return { all: all, claimable: claimable };
}

// 공통 퀘스트 카드 HTML. next_day=0(완료)이면 빈 문자열.
// progressText: 진행도 표시 오버라이드(미지정 시 total/nextDay).
// 상자 아이콘(상) + XP(하) 세로 스택 리워드 컬럼
function _questRewardHtml(reward, xp) {
  return '<div class="quest-card-reward-col">' +
      '<span class="quest-card-reward"><img class="quest-card-reward-icon" src="image/gift.png" alt=""><span class="quest-card-reward-num">' + reward + '</span></span>' +
      '<span class="quest-card-xp">+' + xp + 'XP</span>' +
    '</div>';
}

function _questCardHtml(title, desc, reward, xp, total, nextDay, claimFn, progressText) {
  if (!nextDay) return '';
  const canClaim = total >= nextDay;
  const prog = progressText || (Math.min(total, nextDay) + ' / ' + nextDay);
  const tail = canClaim
    ? '<button class="quest-card-claim" onclick="_playConfirmSfx();' + claimFn + '()">수령</button>'
    : '<span class="quest-card-progress">' + prog + '</span>';
  return '<div class="quest-card">' +
      '<div class="quest-card-info">' +
        '<span class="quest-card-title">' + title + '</span>' +
        '<span class="quest-card-desc">' + desc + '</span>' +
      '</div>' +
      '<div class="quest-card-stats">' +
        _questRewardHtml(reward, xp) +
        '<div class="quest-card-progress-col">' + tail + '</div>' +
      '</div>' +
    '</div>';
}

// 퀘스트 모달 body에 카드 리스트 렌더 (각 퀘스트 다음 티어 1개)
// nextDay=0(퀘스트 종료)이면 항상 false. 그 외 total>=nextDay면 수령 가능.
function _isClaimable(total, nextDay) { return !!nextDay && total >= nextDay; }

function _questDividerHtml(label) {
  return '<div class="quest-divider"><span class="quest-divider-line"></span>' +
    '<span class="quest-divider-label">' + label + '</span>' +
    '<span class="quest-divider-line"></span></div>';
}

/* ── 경험치/레벨 시스템 (레벨 = 순수 그라인드축, 페르소나와 무관) ── */
// 레벨 L → L+1 필요 XP (구간별 계수). 만렙 50.
function _xpNeed(L) {
  if (L <= 10) return 50 * L;
  if (L <= 25) return 100 * L;
  if (L <= 40) return 210 * L;
  return 500 * L;
}
// 누적 XP → { level, into, need, pct }
function xpToLevel(xp) {
  let lv = 1, acc = 0;
  while (lv < 50) {
    const need = _xpNeed(lv);
    if (xp < acc + need) break;
    acc += need; lv++;
  }
  const need = lv >= 50 ? 0 : _xpNeed(lv);
  const into = xp - acc;
  const pct = lv >= 50 ? 100 : Math.min(100, Math.round(into / need * 100));
  return { level: lv, into: into, need: need, pct: pct };
}

/* ── 페르소나(칭호) 시스템 — 레벨과 완전 독립. 온보딩 선택 + 승급시험/강등(프로필 트랙 클릭)으로만 변경 ── */
// 2026-08-28 결정: 레벨게이트 전부 폐지(PERSONA_UNLOCK_LV/PERSONA_NEXT_GATE_LV 삭제) — guitar_master 포함
// 전 단계가 승급/강등만으로 오르내림. 레벨은 더 이상 페르소나 계산에 관여 안 함.
const PERSONA_STAGES = ['unboxing', 'beginner', 'sheet_reader', 'home_master', 'guitar_master'];
const PERSONA_NAMES = {
  unboxing: '언박싱 1일차',
  beginner: '굳은살 비기너',
  sheet_reader: '악보의존자',
  home_master: '방구석 기타마스터',
  guitar_master: '기타마스터',
};

function getUserPersona() {
  return localStorage.getItem('user_persona') || 'unboxing';
}
function setUserPersona(key) {
  if (PERSONA_STAGES.indexOf(key) === -1) return;
  localStorage.setItem('user_persona', key);
  _syncPersonaToProfile(key); // 승급/강등 즉시 DB반영(fire-and-forget) — user_persona_profile.js 참고
}

// ── 커리큘럼(나의 기타 여정 코스) — 단계(페르소나)별 · 갈래별 이름과 "지금 걷는 코스" ──
// 갈래: comping = 코드반주, soloing = 솔로잉. 이름은 커리큘럼 선택 화면과 홈 배너가 같이 쓴다(여기가 유일한 원본).
const CURRICULUM_KINDS = ['comping', 'soloing'];
const CURRICULUM_NAMES = {
  unboxing:      { comping: '코드반주 비기너',   soloing: '솔로연주 비기너' },
  beginner:      { comping: '코드진행 따라잡기', soloing: '스케일 입문' },
  sheet_reader:  { comping: '코드진행 정복',     soloing: '즉흥연주 기초' },
  home_master:   { comping: '반주이론 정복',     soloing: '즉흥연주 중급' },
  guitar_master: { comping: '고급 화성학 이론',  soloing: '즉흥연주 고급' },
};
const CURRICULUM_STORE_KEY = 'chorditor_curriculum';   // { stage, kind } — 커리큘럼 선택 화면에서 고른 코스

// 지금 걷는 코스 { stage, kind }. 고른 적이 없으면: 단계 = 언박싱(모든 유저가 언박싱 여정부터 — 2026-11-25, 칭호와 무관),
// 갈래 = 활동유형(pref_type)에서 정한다(soloing → 솔로잉, 그 외 comping/harmony/toolkit/없음 → 코드반주. 활동유형은 설문 임시값이고 매달 배치가 갱신한다).
// stage = 지도에 깔린 코스의 단계(콘텐츠가 있는 단계). 여정 등급(getJourneyGrade — 승급시험으로 오름)과는 별개:
// 등급이 올라가도 그 단계 여정이 아직 없으면 지금 코스를 그대로 걷는다.
function getCurrentCurriculum() {
  try {
    const saved = JSON.parse(localStorage.getItem(CURRICULUM_STORE_KEY) || 'null');
    if (saved && PERSONA_STAGES.indexOf(saved.stage) !== -1 && CURRICULUM_KINDS.indexOf(saved.kind) !== -1) return saved;
  } catch (_) {}
  const pref = localStorage.getItem('user_pref_type');
  return { stage: 'unboxing', kind: pref === 'soloing' ? 'soloing' : 'comping' };
}

// ── 여정 등급(2026-11-25) — 페르소나 칭호(getUserPersona, 공통 칭호·데일리 난이도)와 따로 관리 ──
//  모든 유저는 언박싱 등급부터. 여정 승급시험(mission-session.html?promo=1&journey=1)에 합격해야 한 단계씩 오른다.
//  칭호가 기타마스터여도 여정 등급은 언박싱일 수 있다. 두 과정(코드반주·솔로) 공통 하나.
//  ⚠ 지금은 기기 저장만(여정 진행도와 같음) — 서버 저장은 여정 진행 서버 저장 작업 때 같이
const JOURNEY_GRADE_KEY = 'chorditor_journey_grade';
const JOURNEY_GRADES_WITH_CONTENT = ['unboxing'];   // 여정 콘텐츠가 있는 등급 — 없는 등급으로 오르면 '준비 중' 안내(journey-intro.html?soon=등급)
function getJourneyGrade() {
  const g = localStorage.getItem(JOURNEY_GRADE_KEY);
  return PERSONA_STAGES.indexOf(g) !== -1 ? g : 'unboxing';
}
function setJourneyGrade(key) {
  if (PERSONA_STAGES.indexOf(key) === -1) return;
  try { localStorage.setItem(JOURNEY_GRADE_KEY, key); } catch (_) {}
  _pushJourneyState(key, null);
}

// ── 여정 등급·고른 갈래 서버 동기화(B3·B4, supabase/journey_state.sql) ──
//  올리기: RPC save_journey_state(p_grade, p_kind) — 등급은 서버에서 올라가는 방향만, null 인자는 그 칸을 건드리지 않음. 비로그인·dev는 _peakRpc가 null(조용히 건너뜀)
function _pushJourneyState(grade, kind) {
  if (typeof _peakRpc !== 'function') return;
  _peakRpc('save_journey_state', { p_grade: grade || null, p_kind: kind || null }).catch(() => {});
}
//  내려받기: 홈 진입 때(home.js _journeyGate). 서버 등급이 높으면 기기에 반영, 기기가 높으면 서버로 올림(재설치·다른 기기 대비).
//  고른 갈래는 기기에 없을 때만 서버 값을 씀(기기에서 방금 고른 값이 우선), 서버에 없고 기기에 있으면 올림. 실패·시간 초과(3초)는 기기 값 그대로
async function pullJourneyState() {
  const { token, userId } = getStoredAuth();
  if (!token || !userId) return;
  let row = null;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/user_persona_profile?user_id=eq.${userId}&select=journey_grade,journey_kind`,
      { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` }, signal: ctrl ? ctrl.signal : undefined });
    if (t) clearTimeout(t);
    if (!resp.ok) return;
    row = (await resp.json())[0] || {};
  } catch (_) { return; }
  const sIdx = PERSONA_STAGES.indexOf(row.journey_grade), lIdx = PERSONA_STAGES.indexOf(getJourneyGrade());
  if (sIdx > lIdx) { try { localStorage.setItem(JOURNEY_GRADE_KEY, row.journey_grade); } catch (_) {} }
  const chosen = hasChosenJourney();
  if (!chosen && CURRICULUM_KINDS.indexOf(row.journey_kind) !== -1) setCurrentCurriculum('unboxing', row.journey_kind, { local: true });
  const pushGrade = lIdx > Math.max(0, sIdx) ? getJourneyGrade() : null;
  const pushKind = chosen && !row.journey_kind ? getCurrentCurriculum().kind : null;
  if (pushGrade || pushKind) _pushJourneyState(pushGrade, pushKind);
}
// opts.local = true: 기기에만(서버에서 내려받은 값을 반영할 때 — 다시 올리지 않음). 기본은 고른 갈래를 서버에도 저장(B4)
function setCurrentCurriculum(stage, kind, opts) {
  if (PERSONA_STAGES.indexOf(stage) === -1 || CURRICULUM_KINDS.indexOf(kind) === -1) return;
  try { localStorage.setItem(CURRICULUM_STORE_KEY, JSON.stringify({ stage, kind })); } catch (_) {}
  if (!(opts && opts.local)) _pushJourneyState(null, kind);
}
// 여정을 고른 적이 있는지(여정 선택 필수 관문 — 2026-11-25). 기본값(getCurrentCurriculum의 활동유형 추정)은 고른 것으로 치지 않는다
function hasChosenJourney() {
  try {
    const saved = JSON.parse(localStorage.getItem(CURRICULUM_STORE_KEY) || 'null');
    return !!(saved && CURRICULUM_KINDS.indexOf(saved.kind) !== -1);
  } catch (_) { return false; }
}
function getCurrentCurriculumName() {
  const c = getCurrentCurriculum();
  return CURRICULUM_NAMES[c.stage][c.kind];
}

// user_persona_profile은 pref_type/skill_type/engagement_type은 30일 배치갱신이지만
// persona만은 승급/강등 즉시 반영되는 하이브리드 테이블로 씀(유저관리 총집합 테이블).
// 실패해도 조용히 무시 — 다음 30일 배치가 subscriptions.persona에서 다시 복사해가므로
// 게임 흐름을 막을 이유 없음.
function _syncPersonaToProfile(key) {
  try {
    const { token, userId } = getStoredAuth();
    if (!token || !userId) return;
    fetch(`${SUPABASE_URL}/rest/v1/user_persona_profile?on_conflict=user_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({ user_id: userId, persona: key, computed_at: new Date().toISOString() }),
    }).catch(() => {});
  } catch (_) {}
}
// ── 승급시험 하루 도전 횟수(DB기록) ──
// 무료1회 + 광고시청1회 = 총 2회/일, KST 자정 리셋. 로그인 유저는 user_persona_profile의
// promo_attempts_date/promo_attempts_used에 저장(기기 간 동기화됨), 비로그인/dev는
// attendance와 동일 패턴으로 training_stats 로컬 폴백.
const PROMO_DAILY_ATTEMPTS = 2;
function _localPromoAttemptsGet() {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  if (s.promo_attempt_date !== _kstToday()) return { date: _kstToday(), used: 0 };
  return { date: s.promo_attempt_date, used: s.promo_attempt_used || 0 };
}
function _localPromoAttemptsSet(used) {
  const s = JSON.parse(localStorage.getItem('training_stats') || '{}');
  s.promo_attempt_date = _kstToday();
  s.promo_attempt_used = used;
  localStorage.setItem('training_stats', JSON.stringify(s));
}
// Pro는 승급시험 재도전 무제한 — 남은횟수를 Infinity로 돌려서 모든 `<= 0` 소진검사를
// 자연히 통과시킨다. 숫자를 그대로 화면에 찍는 곳(배지·버튼라벨)은 이 함수로 먼저 분기할 것.
function isPromoAttemptsUnlimited() { return getPlan() === 'pro'; }

// 오늘 남은 도전 횟수 조회. 실패 시(네트워크 등) 로컬 폴백값 반환 — 게임 흐름 막지 않음.
async function getPromoAttemptsLeft() {
  if (isPromoAttemptsUnlimited()) return Infinity;
  const today = _kstToday();
  const { token, userId } = getStoredAuth();
  if (!token || !userId) {
    const a = _localPromoAttemptsGet();
    return Math.max(0, PROMO_DAILY_ATTEMPTS - a.used);
  }
  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/user_persona_profile?user_id=eq.${userId}&select=promo_attempts_date,promo_attempts_used`,
      { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` } }
    );
    if (!resp.ok) throw new Error('promo attempts fetch failed');
    const rows = await resp.json();
    const row = rows[0];
    const used = (row && row.promo_attempts_date === today) ? (row.promo_attempts_used || 0) : 0;
    return Math.max(0, PROMO_DAILY_ATTEMPTS - used);
  } catch (_) {
    const a = _localPromoAttemptsGet();
    return Math.max(0, PROMO_DAILY_ATTEMPTS - a.used);
  }
}
// 시도 1회 소진 — 시험 실제 시작 시점(무료 최초 진입, 광고보고 재도전)에 호출. 반환값=소진 후 남은 횟수.
async function consumePromoAttempt() {
  // Pro는 소진 개념 자체가 없다 — DB/로컬 카운트를 건드리지 않는다.
  // (강등 시 그날 쓴 횟수만큼 갑자기 차감돼 보이는 일이 없도록 기록도 남기지 않음)
  if (isPromoAttemptsUnlimited()) return Infinity;
  if (APP_VERSION.includes('_dev')) return getPromoAttemptsLeft();   // DEV 빌드: 확인용으로 횟수를 소진하지 않음(DB·로컬 기록 안 함). 출시 때 _dev 접미어를 떼면 자동으로 정상 소진
  const today = _kstToday();
  const { token, userId } = getStoredAuth();
  if (!token || !userId) {
    const used = _localPromoAttemptsGet().used + 1;
    _localPromoAttemptsSet(used);
    return Math.max(0, PROMO_DAILY_ATTEMPTS - used);
  }
  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/user_persona_profile?user_id=eq.${userId}&select=promo_attempts_date,promo_attempts_used`,
      { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` } }
    );
    const rows = resp.ok ? await resp.json() : [];
    const row = rows[0];
    const prevUsed = (row && row.promo_attempts_date === today) ? (row.promo_attempts_used || 0) : 0;
    const used = prevUsed + 1;
    await fetch(`${SUPABASE_URL}/rest/v1/user_persona_profile?on_conflict=user_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({ user_id: userId, promo_attempts_date: today, promo_attempts_used: used }),
    });
    return Math.max(0, PROMO_DAILY_ATTEMPTS - used);
  } catch (_) {
    const used = _localPromoAttemptsGet().used + 1;
    _localPromoAttemptsSet(used);
    return Math.max(0, PROMO_DAILY_ATTEMPTS - used);
  }
}
// 표시용 페르소나 키: 저장값 그대로 (레벨 무관)
function _effectivePersonaKey() {
  return getUserPersona();
}
function _persona() {
  return PERSONA_NAMES[_effectivePersonaKey()];
}

// 홈 우상단 레벨 위젯 렌더 (즉시, 애니메이션 없음)
function renderTopbarLevel() {
  const el = document.getElementById('topbar-level');
  if (!el) return;
  const xp = parseInt(localStorage.getItem('user_xp') || '0', 10);
  const s = xpToLevel(xp);
  const num = document.getElementById('tbl-num');
  if (num) num.textContent = s.level;
  const per = document.getElementById('hdb-persona');
  if (per) per.textContent = _persona(s.level);
  const fill = document.getElementById('tbl-bar-fill');
  if (fill) fill.style.width = s.pct + '%';
}

// 프로필 탭 레벨/XP바 + 페르소나 렌더
function renderProfileXp() {
  const xp = parseInt(localStorage.getItem('user_xp') || '0', 10);
  const s = xpToLevel(xp);

  const lv = document.getElementById('profile-xp-lv');
  if (lv) lv.textContent = s.level;
  const num = document.getElementById('profile-xp-num');
  const xpText = (s.level >= 50 ? (s.into + ' / ' + s.into) : (s.into + ' / ' + s.need)) + ' XP';
  if (num) num.textContent = xpText;
  const fill = document.getElementById('profile-xp-bar-fill');
  if (fill) fill.style.width = s.pct + '%';

  // 데스크탑 사이드바 XP바 미러
  const sidebarNum = document.getElementById('sidebar-user-xp-num');
  if (sidebarNum) sidebarNum.textContent = xpText;
  const sidebarFill = document.getElementById('sidebar-user-xp-bar-fill');
  if (sidebarFill) sidebarFill.style.width = s.pct + '%';
  const sidebarLv = document.getElementById('sidebar-user-lv');
  if (sidebarLv) sidebarLv.textContent = s.level;

  const pEl = document.getElementById('profile-persona');
  if (pEl) pEl.textContent = _persona(s.level);
  const hp = document.getElementById('hdb-persona');
  if (hp) hp.textContent = _persona(s.level);

  renderPersonaTrack(s.level);
}

// 데스크탑 사이드바 유저 닉네임/플랜 — home.html은 loadProfileFromDB()가 이미 처리하므로
// 그 함수가 없는(=home.html이 아닌) 서브페이지에서만 호출됨
// 내 닉네임: subscriptions.nickname → 구글 계정 이름 → null. 홈 탭 탑바용(캐시 localStorage 'chorditor_nick_cache')
const NICK_CACHE_KEY = 'chorditor_nick_cache';
async function fetchMyNickname() {
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored);
    const token = session?.access_token;
    const userId = session?.user?.id;
    const fallback = session?.user?.user_metadata?.full_name || null;
    if (!token || !userId) return fallback;
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&select=nickname`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${token}` } }
    );
    if (!resp.ok) return fallback;
    const rows = await resp.json();
    const nick = rows[0]?.nickname || fallback;
    if (nick) { try { localStorage.setItem(NICK_CACHE_KEY, nick); } catch (_) {} }
    return nick;
  } catch (_) { return null; }
}

async function loadSidebarUserInfo() {
  const _sv = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!stored) return;
    const session = JSON.parse(stored);
    const token = session?.access_token;
    const userId = session?.user?.id;
    if (!token || !userId) return;

    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&select=nickname,plan,promo_plan,promo_expires_at`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${token}` } }
    );
    if (!resp.ok) return;
    const rows = await resp.json();
    if (!rows.length) return;
    const row = rows[0];

    const nickname = row.nickname || session?.user?.user_metadata?.full_name || '—';
    const promoActive = !!row.promo_plan && !!row.promo_expires_at
      && new Date(row.promo_expires_at) > new Date();
    const plan = promoActive ? row.promo_plan : (row.plan || getPlan() || 'free');
    const planLabel = plan === 'pro' ? 'Pro' : plan === 'standard' ? 'Standard' : 'Free';

    _sv('sidebar-user-name', nickname);
    _sv('sidebar-user-plan', planLabel);
  } catch (e) { console.warn('[Sidebar] 유저정보 로드 실패:', e); }
}

// 페르소나 승급 트랙(5원+선) 렌더: 저장된 persona 기준. 레벨 무관 — 승급시험/강등으로만 이동.
function renderPersonaTrack() {
  const track = document.getElementById('persona-track');
  if (!track) return;
  const curKey = _effectivePersonaKey();
  const curIdx = PERSONA_STAGES.indexOf(curKey);

  const nodes = track.querySelectorAll('.pt-node');
  nodes.forEach((node, i) => {
    node.classList.toggle('done', i < curIdx);
    node.classList.toggle('active', i === curIdx);
    node.classList.remove('eligible');
  });
  const lines = track.querySelectorAll('.pt-line');
  lines.forEach((line, i) => {
    line.classList.toggle('done', i < curIdx);
  });

  // 다음 단계(승급시험 대상)는 항상 하이라이트. home_master→guitar_master 시험도
  // MS_PROMO_TIER_TARGETS.home_master에 구현 완료돼서(2026-08-27) 더 이상 제외 안 함(2026-08-29).
  const nextIdx = curIdx + 1;
  if (nextIdx >= 1 && nextIdx <= 4) {
    nodes[nextIdx]?.classList.add('eligible');
  }

  // eligible(승급 가능) dot 클릭 시 승급시험 진입 / done(지나온) dot 클릭 시 그 단계로 강등 확인
  // — 위임 리스너 1회만 등록
  if (!track.dataset.ptClickBound) {
    track.dataset.ptClickBound = '1';
    track.addEventListener('click', (e) => {
      const doneNode = e.target.closest('.pt-node.done');
      if (doneNode) {
        const targetKey = doneNode.dataset.persona;
        const targetName = PERSONA_NAMES[targetKey];
        if (typeof openConfirmSheet === 'function') {
          openConfirmSheet({
            title: `${targetName}(으)로 내려갈까요?`,
            desc: '지금 단계에서 다루는 문제들의 난이도가 낮아져요.\n내려가면 다시 승급시험을 통과해야 올라올 수 있어요.',
            btnText: '내려가기',
            danger: true,
            onConfirm: () => {
              setUserPersona(targetKey);
              renderPersonaTrack();
              if (typeof renderTopbarLevel === 'function') renderTopbarLevel();
              const pEl = document.getElementById('profile-persona');
              if (pEl) pEl.textContent = PERSONA_NAMES[targetKey];
              const hp = document.getElementById('hdb-persona');
              if (hp) hp.textContent = PERSONA_NAMES[targetKey];
            },
          });
        } else {
          console.warn('[PersonaTrack] openConfirmSheet 없음 — 이 페이지에서는 강등 UI 미지원');
        }
        return;
      }
      const node = e.target.closest('.pt-node.eligible');
      if (node) location.href = 'mission-session.html?promo=1';
    });
  }
}

// XP 적립 + 게이지 상승 애니메이션 (레벨업 시 100%→0%→목표% 순차)
function addXp(amount) {
  if (!amount) return;
  const fill = document.getElementById('tbl-bar-fill');
  const num = document.getElementById('tbl-num');
  const per = document.getElementById('hdb-persona');
  const oldXp = parseInt(localStorage.getItem('user_xp') || '0', 10);
  const newXp = oldXp + amount;
  localStorage.setItem('user_xp', String(newXp));
  syncXpToDB(); // DB 귀속 (fire-and-forget)

  const before = xpToLevel(oldXp);
  const after = xpToLevel(newXp);

  // 바 위젯 유무와 무관하게 숫자/페르소나는 즉시 갱신 (데일리배너 등 바 없는 위젯 대응)
  if (num) num.textContent = after.level;
  if (per) per.textContent = _persona(after.level);

  if (!fill) return; // 바 위젯 없으면(다른 탭 등) 여기서 끝

  const levelUps = after.level - before.level;

  if (levelUps <= 0) {
    fill.style.width = after.pct + '%';
    return;
  }

  // 레벨업 1회 이상: 현재 레벨 채우기 → 0% 리셋 → 다음 레벨 채우기 ... 반복
  let step = 0;
  const runStep = () => {
    if (step === 0) {
      fill.style.width = '100%';
    } else if (step <= levelUps) {
      const lv = before.level + step;
      if (num) num.textContent = lv;
      if (per) per.textContent = _persona(lv);
      fill.style.transition = 'none';
      fill.style.width = '0%';
      // reflow 강제 후 transition 복원
      void fill.offsetWidth;
      fill.style.transition = 'width .4s ease';
      const isLast = step === levelUps;
      fill.style.width = (isLast ? after.pct : 100) + '%';
    }
    if (step < levelUps) {
      step++;
      setTimeout(runStep, 450);
    }
  };
  setTimeout(runStep, 0);
}

async function renderQuestList() {
  const body      = document.getElementById('quest-modal-body');
  const claimBody = document.getElementById('quest-modal-claimable');
  if (!body) return;
  const parts = [];
  const top   = [];

  // 전 퀘스트 병렬 로드 — 직렬 await 16회(왕복 누적 지연) → 동시 발사
  const [a, i, nc, ns, t, qz, ql, pf, cg, sc, sl, spf, pg, rq, cq, iv, sb] = await Promise.all([
    loadAttendanceQuest(), loadImageQuest(), loadNoteQuest('create'), loadNoteQuest('share'),
    loadTimeQuest(), loadQuizQuest(), loadQuizLevelQuest(), loadPerfectQuest(),
    loadChallengeQuest(), loadScaleQuest(), loadScaleLevelQuest(), loadScalePerfectQuest(),
    loadProgressionQuest(), loadRampQuest(), loadComboQuests(),
    loadInviteQuest(), loadScaleBonusQuest(),
  ]);

  const aHtml = _questCardHtml('누적 출석', a.next_day + '일 누적 출석',
    a.next_reward, _tierXp(ATT_QUEST_TIERS, a.next_day, 1500), a.total, a.next_day, 'claimAttendanceQuest');
  parts.push(aHtml);
  if (_isClaimable(a.total, a.next_day)) top.push(aHtml);

  const iHtml = _questCardHtml('코드 이미지 저장', i.next_day + '개 저장',
    i.next_reward, _tierXp(IMG_QUEST_TIERS, i.next_day), i.total, i.next_day, 'claimImageQuest');
  parts.push(iHtml);
  if (_isClaimable(i.total, i.next_day)) top.push(iHtml);

  const ncHtml = _questCardHtml('노트 생성', nc.next_day + '개 생성',
    nc.next_reward, _tierXp(NOTE_QUEST_TIERS, nc.next_day), nc.total, nc.next_day, 'claimNoteCreateQuest');
  parts.push(ncHtml);
  if (_isClaimable(nc.total, nc.next_day)) top.push(ncHtml);

  const nsHtml = _questCardHtml('노트 공유', ns.next_day + '회 공유',
    ns.next_reward, _tierXp(NOTE_QUEST_TIERS, ns.next_day), ns.total, ns.next_day, 'claimNoteShareQuest');
  parts.push(nsHtml);
  if (_isClaimable(ns.total, ns.next_day)) top.push(nsHtml);

  let tProg;
  if (t.next_day < 60) {
    tProg = Math.min(t.total, t.next_day) + ' / ' + t.next_day; // 분
  } else {
    const tGoal = t.next_day / 60;
    tProg = (Math.min(t.total, t.next_day) / 60).toFixed(1) + ' / ' +
      (Number.isInteger(tGoal) ? tGoal : tGoal.toFixed(1)); // 시간
  }
  const tHtml = _questCardHtml('누적 훈련시간', _fmtTimeGoal(t.next_day) + ' 훈련',
    t.next_reward, _tierXp(TIME_QUEST_TIERS, t.next_day, 2500), t.total, t.next_day, 'claimTimeQuest', tProg);
  parts.push(tHtml);
  if (_isClaimable(t.total, t.next_day)) top.push(tHtml);

  const ivHtml = _questCardHtml('친구 초대', iv.next_day + '명 초대 성공',
    iv.next_reward, _tierXp(INVITE_QUEST_TIERS, iv.next_day, 1500), iv.total, iv.next_day, 'claimInviteQuest');
  parts.push(ivHtml);
  if (_isClaimable(iv.total, iv.next_day)) top.push(ivHtml);

  parts.push(_questDividerHtml('코드 맞추기'));

  const qzHtml = _questCardHtml('코드 맞추기', '누적 ' + qz.next_day + '회 완료',
    qz.next_reward, _tierXp(QUIZ_QUEST_TIERS, qz.next_day, 1200), qz.total, qz.next_day, 'claimQuizQuest');
  parts.push(qzHtml);
  if (_isClaimable(qz.total, qz.next_day)) top.push(qzHtml);

  const qlDone = Math.min(ql.done, 1);
  const qlNextDay = ql.next_level ? 1 : 0;
  const qlHtml = _questCardHtml('코드 맞추기 레벨', '레벨' + ql.next_level + ' 첫 완료',
    ql.reward, _quizLvlXp(ql.next_level), qlDone, qlNextDay, 'claimQuizLevelQuest');
  parts.push(qlHtml);
  if (_isClaimable(qlDone, qlNextDay)) top.push(qlHtml);

  parts.push(_perfectCardsHtml(pf));
  const pfClaimable = pf.filter(q => q.earned > q.claimed);
  pfClaimable.forEach(q => top.push(_perfectCardsHtml([q])));

  parts.push(_challengeCardsHtml(cg));
  const cgClaimable = cg.filter(q => q.earned > q.claimed);
  cgClaimable.forEach(q => top.push(_challengeCardsHtml([q])));

  parts.push(_questDividerHtml('스케일훈련'));
  const scHtml = _questCardHtml('스케일 훈련', '누적 ' + sc.next_day + '회 완료',
    sc.next_reward, _tierXp(QUIZ_QUEST_TIERS, sc.next_day, 1200), sc.total, sc.next_day, 'claimScaleQuest');
  parts.push(scHtml);
  if (_isClaimable(sc.total, sc.next_day)) top.push(scHtml);

  const slDone = sl.done ? 1 : 0;
  const slNextDay = sl.next_level ? 1 : 0;
  const slHtml = _questCardHtml('스케일 레벨', '레벨' + scaleLevelDisplayNo(sl.next_level) + ' 첫 완료',
    sl.reward, _scaleLvlXp(sl.next_level), slDone, slNextDay, 'claimScaleLevelQuest');
  parts.push(slHtml);
  if (_isClaimable(slDone, slNextDay)) top.push(slHtml);

  // 신규 레벨(메이저 펜타토닉·메이저 블루스) 첫 완료 — 순차 체인과 별개의 1회성 카드(수령 전까지만 표시)
  (sb || []).filter(q => !q.claimed).forEach(q => {
    const bHtml = _questCardHtml('스케일 레벨', '레벨' + scaleLevelDisplayNo(q.level) + ' 첫 완료',
      q.reward, _scaleLvlXp(q.level), q.done ? 1 : 0, 1, 'claimScaleBonus' + q.level);
    parts.push(bHtml);
    if (q.done) top.push(bHtml);
  });

  parts.push(_scalePerfectCardsHtml(spf));
  const spfClaimable = spf.filter(q => q.earned > q.claimed);
  spfClaimable.forEach(q => top.push(_scalePerfectCardsHtml([q])));

  parts.push(_questDividerHtml('코드반주 훈련'));
  const pgHtml = _questCardHtml('코드반주', '누적 ' + pg.next_day + '회 연주',
    pg.next_reward, _tierXp(QUIZ_QUEST_TIERS, pg.next_day, 1200), pg.total, pg.next_day, 'claimProgressionQuest');
  parts.push(pgHtml);
  if (_isClaimable(pg.total, pg.next_day)) top.push(pgHtml);
  const rqHtml = _questCardHtml('점진 가속', '목표 BPM 도달 ' + rq.next_day + '회',
    rq.next_reward, _tierXp(RAMP_QUEST_TIERS, rq.next_day, 250), rq.total, rq.next_day, 'claimRampQuest');
  parts.push(rqHtml);
  if (_isClaimable(rq.total, rq.next_day)) top.push(rqHtml);

  parts.push(_questDividerHtml('리하모니 화성학'));
  const cqCards = _comboQuestCards(cq);
  parts.push(cqCards.all.join(''));
  cqCards.claimable.forEach(h => top.push(h));

  body.innerHTML = parts.join('');
  if (claimBody) claimBody.innerHTML = top.slice(0, 3).join(''); // 수령 가능 목록 최대 3개
  if (typeof lucide !== 'undefined') lucide.createIcons();

  const dot = document.getElementById('hdb-quest-dot');
  if (dot) dot.hidden = top.length === 0;
  const dot2 = document.getElementById('hs-quest-dot');   // 홈 탭 우상단 퀘스트 버튼의 점
  if (dot2) dot2.hidden = top.length === 0;
}

function openQuestModal() {
  const overlay = document.getElementById('quest-modal-overlay');
  if (!overlay) return;
  overlay.classList.add('quest-modal-overlay--show');
  _playSfx('page.mp3');
  renderQuestList();
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closeQuestModal() {
  const overlay = document.getElementById('quest-modal-overlay');
  if (overlay) overlay.classList.remove('quest-modal-overlay--show');
}

// ── 퀘스트 완료 알림 카드 (우상단, 오른쪽에서 슬라이드) ─────────────────────
// 읽기 전용 표시 컴포넌트: 카운터·수령 RPC는 건드리지 않는다. 탭하면 홈 퀘스트 창을 연다(홈이 아니면 home.html?quest=1로 이동).
// 호출: 훈련이 끝난 곳에서 questToastCheck(그룹) — 아래 "퀘스트 완료 알림: 감지". _dev 디버그 칩 메뉴에서는 샘플 카드를 직접 띄운다.
const QUEST_TOAST_MS = 4500;
let _questToastEl = null, _questToastTimer = null;

function hideQuestToast(immediate) {
  clearTimeout(_questToastTimer);
  const el = _questToastEl;
  if (!el) return;
  _questToastEl = null;
  if (immediate) { el.remove(); return; }
  el.classList.remove('quest-toast--in');
  setTimeout(() => el.remove(), 500);
}

// info: { name: '코드 맞추기', desc: '누적 5회 완료' }
// opts.noNav: true면 탭해도 이동하지 않고 카드만 닫는다(코드반주 재생 중 — 재생을 끊지 않기 위해)
function showQuestToast(info, opts) {
  hideQuestToast(true);
  const el = document.createElement('div');
  el.className = 'quest-toast';
  el.setAttribute('role', 'status');
  el.innerHTML =
    `<img class="quest-toast-icon" src="image/badge.png" alt="">` +
    `<div class="quest-toast-text">` +
      `<div class="quest-toast-title">퀘스트 완료!</div>` +
      `<div class="quest-toast-desc"><b class="quest-toast-name"></b> <span class="quest-toast-detail"></span></div>` +
    `</div>`;
  el.querySelector('.quest-toast-name').textContent = info?.name || '';
  el.querySelector('.quest-toast-detail').textContent = info?.desc || '';
  el.addEventListener('click', () => {
    hideQuestToast();
    if (opts && opts.noNav) return;
    if (document.getElementById('quest-modal-overlay')) openQuestModal();   // 홈: 바로 퀘스트 창
    else location.href = 'home.html?quest=1';                              // 그 외: 홈으로 가서 퀘스트 창 열기(home.js)
  });
  document.body.appendChild(el);
  _questToastEl = el;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('quest-toast--in')));
  _questToastTimer = setTimeout(() => hideQuestToast(), QUEST_TOAST_MS);
}

// ── 퀘스트 완료 알림: 감지 ────────────────────────────────────────────────
// 원칙: 읽기 전용. 카운터를 올리거나 수령 RPC를 부르지 않는다 — 수령·카운트는 기존 경로 그대로 서버가 책임진다.
// 흐름: 훈련 종료 지점이 questToastCheck(그룹)을 부른다 → ① 진행 중인 서버 기록(RPC)이 잠잠해질 때까지 기다림
//       ② 그 그룹의 퀘스트 서버 값을 읽음 ③ "지금 수령 가능한데 아직 안 알린 것"만 카드로 띄움.
// 중복 방지 = (퀘스트+티어) 키를 계정별로 localStorage에 저장(로그아웃 시 _wipeAccountLocalData가 같이 지움).
// 놓쳐도 보상은 안 잃는다 — 홈의 빨간 점과 퀘스트 창 "수령 가능" 목록이 안전망.

// _peakRpc에 "진행 중 호출 수 / 마지막 종료 시각 / 실패 수" 계측만 덧씌운다(반환값·예외는 그대로).
// 실패 수는 로더가 서버 실패 시 기기 값으로 대신 계산하는 경우를 걸러내는 데 쓴다.
let _qtPending = 0, _qtFail = 0, _qtLastEnd = 0;
{
  const _rawPeakRpc = _peakRpc;
  _peakRpc = function (...args) {
    _qtPending++;
    let p;
    try { p = _rawPeakRpc.apply(this, args); } catch (e) { _qtPending--; throw e; }
    return Promise.resolve(p).then(
      r => { if (r == null) _qtFail++; return r; },
      e => { _qtFail++; throw e; }
    ).finally(() => { _qtPending--; _qtLastEnd = Date.now(); });
  };
}

const QT_STORE_PREFIX = 'quest_toast_notified:';
// 훈련 종류 → 확인할 퀘스트 id (훈련시간 't'는 모든 훈련에 포함)
const QT_GROUPS = {
  quiz:        ['qz', 'ql', 'pf', 'cg', 't'],
  scale:       ['sc', 'sl', 'sb', 'spf', 't'],
  progression: ['pg', 'rq', 't'],
  combo:       ['cq'],
};
const QT_ALL = ['a', 'i', 'nc', 'ns', 't', 'iv', 'qz', 'ql', 'pf', 'cg', 'sc', 'sl', 'sb', 'spf', 'pg', 'rq', 'cq'];

function _qtUid() {
  try { return JSON.parse(localStorage.getItem(SUPABASE_STORAGE_KEY))?.user?.id || null; } catch (_) { return null; }
}
function _qtLoad(uid) {   // 저장된 적이 없으면 null(=기준선 필요)
  try {
    const raw = localStorage.getItem(QT_STORE_PREFIX + uid);
    return raw === null ? null : new Set(JSON.parse(raw));
  } catch (_) { return null; }
}
function _qtSave(uid, set) {
  try { localStorage.setItem(QT_STORE_PREFIX + uid, JSON.stringify([...set].slice(-500))); } catch (_) {}
}
const _qtSleep = ms => new Promise(r => setTimeout(r, ms));
// 진행 중인 RPC가 0개이고 마지막 종료 후 400ms가 지날 때까지(최대 8초). 훈련 종료 때 날아가는 기록 RPC가 반영된 뒤에 읽기 위함
async function _qtWaitIdle() {
  const t0 = Date.now();
  for (;;) {
    if (_qtPending === 0 && Date.now() - _qtLastEnd >= 400) return true;
    if (Date.now() - t0 > 8000) return false;
    await _qtSleep(150);
  }
}

// 수령 가능한 항목만 [{ key, name, desc }]로. 누적형은 total >= next_day, 반복형은 earned > claimed.
function _qtTier(id, name, desc, q) {
  return _isClaimable(q.total, q.next_day) ? [{ key: id + ':' + q.next_day, name, desc }] : [];
}
const _QT_LOADERS = {
  a:  async () => { const q = await loadAttendanceQuest(); return _qtTier('a', '누적 출석', q.next_day + '일 누적 출석', q); },
  i:  async () => { const q = await loadImageQuest();      return _qtTier('i', '코드 이미지 저장', q.next_day + '개 저장', q); },
  nc: async () => { const q = await loadNoteQuest('create'); return _qtTier('nc', '노트 생성', q.next_day + '개 생성', q); },
  ns: async () => { const q = await loadNoteQuest('share');  return _qtTier('ns', '노트 공유', q.next_day + '회 공유', q); },
  t:  async () => { const q = await loadTimeQuest();       return _qtTier('t', '누적 훈련시간', _fmtTimeGoal(q.next_day) + ' 훈련', q); },
  iv: async () => { const q = await loadInviteQuest();     return _qtTier('iv', '친구 초대', q.next_day + '명 초대 성공', q); },
  qz: async () => { const q = await loadQuizQuest();       return _qtTier('qz', '코드 맞추기', '누적 ' + q.next_day + '회 완료', q); },
  ql: async () => {
    const q = await loadQuizLevelQuest();
    return (q.next_level && q.done >= 1) ? [{ key: 'ql:' + q.next_level, name: '코드 맞추기 레벨', desc: '레벨' + q.next_level + ' 첫 완료' }] : [];
  },
  pf: async () => (await loadPerfectQuest()).filter(q => q.earned > q.claimed).map(q => ({
    key: 'pf:' + q.level + ':' + q.claimed, name: QUIZ_LEVEL_NAMES[q.level] || ('레벨 ' + q.level), desc: '퍼펙트 정답 3회' })),
  cg: async () => (await loadChallengeQuest()).filter(q => q.earned > q.claimed).map(q => ({
    key: 'cg:' + q.ch + ':' + q.claimed, name: (CHALLENGE_LIST.find(c => c.ch === q.ch) || {}).name || q.ch, desc: '퍼펙트 정답 3회' })),
  sc: async () => { const q = await loadScaleQuest();      return _qtTier('sc', '스케일 훈련', '누적 ' + q.next_day + '회 완료', q); },
  sl: async () => {
    const q = await loadScaleLevelQuest();
    return (q.next_level && q.done) ? [{ key: 'sl:' + q.next_level, name: '스케일 레벨', desc: '레벨' + scaleLevelDisplayNo(q.next_level) + ' 첫 완료' }] : [];
  },
  sb: async () => ((await loadScaleBonusQuest()) || []).filter(q => !q.claimed && q.done).map(q => ({
    key: 'sb:' + q.level, name: '스케일 레벨', desc: '레벨' + scaleLevelDisplayNo(q.level) + ' 첫 완료' })),
  spf: async () => (await loadScalePerfectQuest()).filter(q => q.earned > q.claimed).map(q => ({
    key: 'spf:' + q.level + ':' + q.claimed, name: SCALE_LEVEL_NAMES[q.level] || ('레벨 ' + q.level), desc: '퍼펙트 정답 3회' })),
  pg: async () => { const q = await loadProgressionQuest(); return _qtTier('pg', '코드반주', '누적 ' + q.next_day + '회 연주', q); },
  rq: async () => { const q = await loadRampQuest();        return _qtTier('rq', '점진 가속', '목표 BPM 도달 ' + q.next_day + '회', q); },
  cq: async () => {
    const q = await loadComboQuests(), out = [];
    [['lecture', 'lec', '미니강의 수강 완료'], ['key', 'key', '종합 레벨 클리어']].forEach(k => {
      const map = q[k[1]] || {};
      for (let ch = 1; ch <= COMBO_QUEST_CHAPTERS; ch++) {
        if ((map[ch] | 0) === 1) out.push({ key: 'cq:' + k[0] + ':' + ch, name: ch + '장 ' + COMBO_CHAPTER_NAMES[ch], desc: k[2] });
      }
    });
    const clears = q.clears | 0, claimed = q.clears_claimed | 0;
    if (Math.floor(clears / COMBO_QUEST_CLEAR_EVERY) > claimed) {
      out.push({ key: 'cq:clear:' + claimed, name: '리하모니 화성학', desc: '레벨 클리어 ' + COMBO_QUEST_CLEAR_EVERY + '회' });
    }
    return out;
  },
};
async function _qtCollect(ids) {
  const lists = await Promise.all(ids.map(id => (_QT_LOADERS[id] || (async () => []))()));
  return lists.flat();
}

// 기준선: 이미 수령 가능한 퀘스트는 "알림 완료"로 시드 → 업데이트 직후 한꺼번에 뜨지 않는다. 서버 호출이 하나라도 실패하면 만들지 않는다(기기 값이 섞였을 수 있음).
let _qtRunning = false, _qtQueued = null;
async function _qtSeed(uid) {
  const failBefore = _qtFail;
  const items = await _qtCollect(QT_ALL);
  if (_qtFail !== failBefore) return;
  _qtSave(uid, new Set(items.map(it => it.key)));
}
async function questToastSeed() {   // 홈 진입 시 한 번(저장된 기준선이 있으면 아무것도 안 함)
  const uid = _qtUid();
  if (!uid || !_peakAuth() || isTutorialSandbox() || _qtRunning || _qtLoad(uid) !== null) return;
  _qtRunning = true;
  try { if (await _qtWaitIdle()) await _qtSeed(uid); } catch (_) {} finally { _qtRunning = false; }
}

// group: 'quiz' | 'scale' | 'progression' | 'combo'. opts는 showQuestToast로 그대로 전달.
async function questToastCheck(group, opts) {
  if (isTutorialSandbox() || !_peakAuth()) return;
  const uid = _qtUid();
  if (!uid) return;
  if (_qtRunning) { (_qtQueued = _qtQueued || new Map()).set(group, opts); return; }   // 동시 실행 금지 — 끝난 뒤 한 번 더
  _qtRunning = true;
  try {
    await _qtSleep(600);                       // 기록 RPC가 막 출발할 시간
    if (!(await _qtWaitIdle())) return;
    const known = _qtLoad(uid);
    if (known === null) { await _qtSeed(uid); return; }   // 기준선이 없으면 이번엔 기준선만 만들고 끝
    const failBefore = _qtFail;
    const items = await _qtCollect(QT_GROUPS[group] || []);
    if (_qtFail !== failBefore) return;        // 서버 호출 실패 → 기기 값으로 계산된 결과일 수 있으니 버림
    const fresh = items.filter(it => !known.has(it.key));
    if (!fresh.length || _qtUid() !== uid) return;
    fresh.forEach(it => known.add(it.key));    // 띄우는 시점에 기록
    _qtSave(uid, known);
    showQuestToast(fresh.length === 1 ? { name: fresh[0].name, desc: fresh[0].desc }
                                      : { name: '퀘스트 ' + fresh.length + '개', desc: '완료' }, opts);
  } catch (_) {
  } finally {
    _qtRunning = false;
    if (_qtQueued) { const q = _qtQueued; _qtQueued = null; q.forEach((o, g) => questToastCheck(g, o)); }
  }
}

// ── 경험치 획득 안내 (행동형 레퍼런스표, 프로필 XP바 클릭) ──
// 값은 BEHAVE_XP 단일 소스 참조 → 적립 로직과 항상 일치.
const XP_INFO_ROWS = [
  ['노트 공유',            BEHAVE_XP.share],
  ['노트 생성',            BEHAVE_XP.note],
  ['일일 출석',            BEHAVE_XP.attendance],
  ['훈련 10분당',          BEHAVE_XP.per10min],
  ['코드반주 훈련 (4사이클 완주)', BEHAVE_XP.progression],
  ['주법 훈련',            BEHAVE_XP.strum],
  ['코드 맞추기 완료',      BEHAVE_XP.quiz],
  ['스케일 훈련 완료',      BEHAVE_XP.scale],
  ['코드 이미지 저장',      BEHAVE_XP.image],
  ['리하모니 화성학 완료',    BEHAVE_XP.combo],
];

function openXpInfoModal() {
  const overlay = document.getElementById('xpinfo-overlay');
  const body    = document.getElementById('xpinfo-body');
  if (!overlay || !body) return;
  body.innerHTML = '<table class="xpinfo-table"><tbody>' +
    XP_INFO_ROWS.slice().sort((a, b) => b[1] - a[1]).map(([label, xp]) =>
      '<tr><td class="xpinfo-td-label">' + label + '</td>' +
      '<td class="xpinfo-td-xp">' + xp + 'XP</td></tr>').join('') +
    '</tbody></table>';
  overlay.classList.add('xpinfo-overlay--show');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closeXpInfoModal() {
  const overlay = document.getElementById('xpinfo-overlay');
  if (overlay) overlay.classList.remove('xpinfo-overlay--show');
}

// 보충출석 v2 — 정규출석 안 한 날에만, 하루 1회, 월 3회. 갭 판정 없음(2026-09-01 개편).
// 실패 사유(res.reason: already_regular/already_makeup/full/no_left)는 호출부(attendance.js)가
// 보고 UI 처리(예: full이면 "이번 달 다 채웠어요" 팝업) — 여기선 결과를 그대로 반환만 한다.
// byAd = 3회를 다 쓴 뒤 광고를 보고 채우는 경우(남은 횟수는 그대로 0). 서버 SQL = makeup_attendance_v3
const ATT_MAKEUP_WAIT_MS = 15000;
async function makeupAttendance(byAd) {
  // 답이 끝까지 안 오면 화면 갱신이 계속 미뤄지므로 15초까지만 기다림(광고 시청 시간은 제외). 넘으면 실패 처리 — 서버에 반영됐어도 뒤이은 재조회에서 실제 칸 수로 보임
  const r = await Promise.race([_peakRpc('makeup_attendance_v3', { p_by_ad: !!byAd }), new Promise(done => setTimeout(() => done(null), ATT_MAKEUP_WAIT_MS))]);
  let res;
  if (r) {
    res = r;
    if (r.ok && r.reward > 0) _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + r.reward, loaded: true };
  } else if (getStoredAuth().token) {
    return { ok: false, reason: 'network' };   // 로그인 상태에서 RPC가 실패하면 로컬에 몰래 찍지 않음(다음 서버 조회 때 사라지는 유령 도장 방지)
  } else {
    res = _localMakeup(byAd);   // 비로그인/dev
  }
  if (!res || !res.ok) return res;
  _attState = { day: res.day, makeup_left: res.makeup_left, full: !!res.full, loaded: true };
  renderPeakboxBadge();
  // 재렌더 UI는 호출부(attendance.html) 몫 — 모달 자동오픈 로직은 페이지 전환으로 대체되며 제거됨
  if (res.reward > 0) setTimeout(() => showPeakboxRewardModal(res.reward, undefined, { source: 'attendance_milestone' }), STAMP_ANIM_MS + 150);
  return res;
}

// 보충출석 3회를 다 쓴 뒤: 광고를 끝까지 보면 도장 1칸을 채움(광고 단위는 옛 데일리미션 2배 보상용 mission_reward 재사용).
// 반환은 makeupAttendance와 같은 형태 — reason: 'ad_unavailable'(웹/광고 꺼짐) / 'ad_not_rewarded'(중간 이탈·실패)
async function makeupAttendanceByAd() {
  if (isAdFreeUser()) return { ok: false, reason: 'no_left' };
  if (!MS_AD_ENABLED) return { ok: false, reason: 'ad_unavailable' };
  if (!window.Capacitor?.Plugins?.AdMob) { _adUnavailableOnWeb(); return { ok: false, reason: 'ad_unavailable' }; }
  if (typeof analytics !== 'undefined') analytics.track('attendance_makeup_ad_clicked', {});
  const rewarded = await _showRewardedAd(AD_UNIT_IDS.mission_reward, 'makeup');
  if (!rewarded) return { ok: false, reason: 'ad_not_rewarded' };
  return makeupAttendance(true);
}

// 오늘 칸 도장 찍힘 애니메이션 완료 시각(ms) — style.css delay(0.4s)+duration(0.7s) 합
const STAMP_ANIM_MS = 1100;
// 도장 "쾅" 임팩트 오프셋(ms) — animationstart(delay 경과 후) 기준. ease-in이라 끝(duration)에서 쾅. 소리 싱크용
const STAMP_IMPACT_OFFSET_MS = 700;

// 마일스톤 피크상자 획득 모달. onClose = 확인/닫힘 시 콜백(다음 플로우 연결용).
// 피크상자 획득 연출(마일스톤/보상). gift 아이콘 등장 + '피크상자 +N' 라벨. 확인/탭 시 onClose 실행.
// opts.subText — 수량만으로는 설명이 안 되는 지급 사유를 한 줄 덧붙인다(예: Pro 자동 2배).
// 안 넘기면 기존과 동일하게 수량만 보여준다.
function showPeakboxRewardModal(count, onClose, opts) {
  if (count <= 0) { if (typeof onClose === 'function') onClose(); return; }
  _playSfx('reward.mp3');
  showPeakReveal(null, {
    icon: 'gift',
    labelText: '+' + count + ' 상자',
    subText: (opts && opts.subText) || '',
    buttonText: '닫기',
    onButton: closePeakReveal,
    onClose: onClose,
  });
  if (typeof analytics !== 'undefined') analytics.track('attendance_milestone_reward', { peakbox: count, source: (opts && opts.source) || 'other' });
}

// ── 1.3.0 업데이트 감사 이벤트 (기존 유저 대상 1회성 픽박스 50개 지급) ──
const EVENT_130_TITLE   = '1.3.0 업데이트 감사 이벤트';
const EVENT_130_MESSAGE = '기존 유저 분들에 대한 감사의 마음으로 \n 피크상자 보상을 드립니다!';
const EVENT_130_REWARD  = 50;

// 반환값: 모달을 띄웠으면 true (호출부에서 다른 팝업과 중첩 방지에 사용)
async function checkEventThanks130() {
  const r = await _peakRpc('get_event_130_status');
  if (!r || !r.eligible || r.claimed) return false;
  if (typeof openEventModal !== 'function') return false;
  openEventModal(EVENT_130_TITLE, EVENT_130_MESSAGE, EVENT_130_REWARD);
  if (typeof analytics !== 'undefined') analytics.track('event_130_viewed', {});
  return true;
}

async function claimEventThanks130() {
  _playConfirmSfx();
  if (typeof closeEventModal === 'function') closeEventModal();
  const r = await _peakRpc('claim_event_130_reward');
  if (!r || !r.ok) return;
  _peakState = { ..._peakState, peakbox_count: r.peakbox_count, loaded: true };
  renderPeakboxBadge();
  showPeakboxRewardModal(r.reward, undefined, { source: 'event_130' });
  if (typeof analytics !== 'undefined') analytics.track('event_130_claimed', { reward: r.reward });
}

// ── 1.5.2 버그픽스 보상 (2026-12-12 사용자 지정) — 1.5.2 앱을 연 모든 유저(신규 포함)에게 피크상자 3개, 계정당 1회 ──
//  원인 버그: 여정 점 찍기에서 정답을 전부 찍고 엉뚱한 점을 더 찍으면 오답풀이에서 찍을 자리가 없어 진행 불가(journey-lessons fillKept)
//  트리거: 홈의 공지 체인(home.js checkAndShowNotice) — 여정 선택 관문·부스트 안내를 지난 실제 홈 진입 때만. X 버튼 없음, '보상받기'만
//  서버: get_bugfix_152_status / claim_bugfix_152(계정당 1회). DEV 빌드·비로그인은 기기 저장으로만(모달 확인용)
const BUGFIX_152_TITLE   = '1.5.2 버그픽스 보상';
const BUGFIX_152_MESSAGE = '여정 진행 중 모든 정답을 맞춘 상태에서 다른 부분을 추가로 잘못 클릭했을 때, 오답처리 후 더 이상 진행할 수 없던 문제를 수정하였습니다.';
const BUGFIX_152_REWARD  = 3;
const BUGFIX_152_KEY     = 'chorditor_bugfix_152_claimed';

function _bugfix152Local() { return APP_VERSION.includes('_dev'); }
let _bugfix152Skip = false;   // 이번 페이지에서 수령 실패 — 같은 화면에서 다시 띄우지 않음(다음 홈 진입 때 다시)

async function checkBugfix152() {
  if (!APP_VERSION.startsWith('1.5.2') && !APP_VERSION.includes('_dev')) return false;   // 1.5.2 앱에서만
  if (typeof openEventModal !== 'function') return false;
  if (_bugfix152Skip) return false;
  try { if (localStorage.getItem(BUGFIX_152_KEY)) return false; } catch (_) {}
  if (!_bugfix152Local()) {
    if (!getStoredAuth().token) return false;
    const r = await _peakRpc('get_bugfix_152_status');
    if (!r) return false;   // 조회 실패 — 다음 홈 진입 때 다시
    if (r.claimed) { try { localStorage.setItem(BUGFIX_152_KEY, '1'); } catch (_) {} return false; }
  }
  openEventModal(BUGFIX_152_TITLE, BUGFIX_152_MESSAGE, BUGFIX_152_REWARD, claimBugfix152, '보상받기');
  if (typeof analytics !== 'undefined') analytics.track('bugfix_152_viewed', {});
  return true;
}

let _bugfix152Claiming = false;
async function claimBugfix152() {
  if (_bugfix152Claiming) return;
  _bugfix152Claiming = true;
  _playConfirmSfx();
  if (typeof closeEventModal === 'function') closeEventModal();
  let got = 0;
  if (_bugfix152Local()) {   // DEV: 기기 폴백
    const l = _localPeakGet();
    _localPeakSet(l.balance, l.peakbox_count + BUGFIX_152_REWARD);
    _peakState = { ..._peakState, peakbox_count: (_peakState.peakbox_count || 0) + BUGFIX_152_REWARD, loaded: true };
    got = BUGFIX_152_REWARD;
    try { localStorage.setItem(BUGFIX_152_KEY, '1'); } catch (_) {}
  } else {
    const r = await _peakRpc('claim_bugfix_152');
    if (r && (r.ok || r.reason === 'already')) { try { localStorage.setItem(BUGFIX_152_KEY, '1'); } catch (_) {} }
    if (r && r.ok) { _peakState = { ..._peakState, peakbox_count: r.peakbox_count, loaded: true }; got = r.reward; }
    else { _bugfix152Skip = true; if (!r) dmToast('연결을 확인한 뒤 다시 시도해 주세요');   // 실패 — 받지 않은 채로 두고 다음 홈 진입 때 다시 뜸
    }
  }
  _bugfix152Claiming = false;
  renderPeakboxBadge();
  if (typeof analytics !== 'undefined') analytics.track('bugfix_152_claimed', { reward: got });
  const next = function () { if (typeof checkAndShowNotice === 'function') checkAndShowNotice(); };   // 이어서 남은 공지·출석 흐름
  if (got) showPeakboxRewardModal(got, next, { source: 'bugfix_152' });
  else next();
}

// ── 사운드 볼륨 바텀시트 (home / progression-detail / strum-play 공용) ──────
// 해당 페이지에 sound-sheet 마크업이 있어야 동작. 없는 페이지에서는 호출되지 않음.
function openSoundSheet() {
  _playTap();
  const slider = document.getElementById('sound-volume-slider');
  // 슬라이더는 raw값 표시(getter는 raw² 게인이라 그대로 쓰면 desync)
  if (slider) {
    const raw = parseFloat(localStorage.getItem('sfx_volume'));
    slider.value = isNaN(raw) ? 100 : Math.round(Math.max(0, Math.min(1, raw)) * 100);
  }
  document.getElementById('sound-sheet-overlay').classList.add('gsheet-overlay--open');
  document.getElementById('sound-sheet').classList.add('gsheet--open');
  if (window.lucide) lucide.createIcons();
}

function closeSoundSheet() {
  _stopSoundPreview();
  document.getElementById('sound-sheet-overlay').classList.remove('gsheet-overlay--open');
  document.getElementById('sound-sheet').classList.remove('gsheet--open');
}

// 슬라이더 조작 중 A코드 반복 재생 → 실시간 음량 체감용
let _soundPreviewTimer     = null; // A코드 반복 재생 인터벌
let _soundPreviewStopTimer = null; // 슬라이드 멈춤 감지 후 정지 예약
function _playAPreview() {
  if (typeof GuitarAudio === 'undefined') return;
  if (window._chordSoundPlaying) return; // 코드진행/주법 재생 중엔 A코드 프리뷰 생략(사운드 겹침 방지)
  if (GuitarAudio.resume) GuitarAudio.resume();
  // 오픈 A 메이저 실제 보이싱: A2 E3 A3 C#4 E4 (저음 포함, 에디터 기본값과 동일)
  GuitarAudio.strumNotes([45, 52, 57, 61, 64], 0.02);
}
function _startSoundPreview() {
  if (_soundPreviewTimer) return; // 이미 재생 중이면 중복 시작 방지
  _playAPreview();
  _soundPreviewTimer = setInterval(_playAPreview, 1800); // 울림 유지
}
function _stopSoundPreview() {
  if (_soundPreviewTimer)     { clearInterval(_soundPreviewTimer); _soundPreviewTimer = null; }
  if (_soundPreviewStopTimer) { clearTimeout(_soundPreviewStopTimer); _soundPreviewStopTimer = null; }
  if (typeof GuitarAudio !== 'undefined' && GuitarAudio.stop) GuitarAudio.stop();
}

function onSoundVolumeInput(val) {
  const v = Math.max(0, Math.min(100, parseInt(val, 10) || 0)) / 100;
  localStorage.setItem('sfx_volume', v); // raw 저장
  // 재생 중인 A코드에 즉시 반영(실시간) — 게인은 raw² 지각 곡선
  if (typeof GuitarAudio !== 'undefined' && GuitarAudio.setOutputVolume) GuitarAudio.setOutputVolume(v * v);
  // 슬라이드 감지 → A코드 반복 재생 시작(첫 감지 시), 멈추면 곧 정지
  _startSoundPreview();
  if (_soundPreviewStopTimer) clearTimeout(_soundPreviewStopTimer);
  _soundPreviewStopTimer = setTimeout(_stopSoundPreview, 1400);
}

if (typeof window !== 'undefined') {
  window.openSoundSheet               = openSoundSheet;
  window.closeSoundSheet              = closeSoundSheet;
  window.onSoundVolumeInput           = onSoundVolumeInput;
  window.recordTrainingAttendance     = recordTrainingAttendance;
  window.showTrainingAttendanceModal  = showTrainingAttendanceModal;
  window.closeTrainingAttendanceModal = closeTrainingAttendanceModal;
  window.claimDailyAttendance         = claimDailyAttendance;
  window.advanceAttendance            = advanceAttendance;
  window.runDailyAttendanceFlow       = runDailyAttendanceFlow;
  window.makeupAttendance             = makeupAttendance;
  window._playTap                     = _playTap;
  window.showPeakboxRewardModal       = showPeakboxRewardModal;
  window.openQuestModal               = openQuestModal;
  window.closeQuestModal              = closeQuestModal;
  window.openXpInfoModal              = openXpInfoModal;
  window.closeXpInfoModal             = closeXpInfoModal;
  window.claimAttendanceQuest         = claimAttendanceQuest;
  window.claimImageQuest              = claimImageQuest;
  window.claimNoteCreateQuest         = claimNoteCreateQuest;
  window.claimNoteShareQuest          = claimNoteShareQuest;
  window.claimTimeQuest               = claimTimeQuest;
  window.syncTrainingStatsToDB        = syncTrainingStatsToDB;
  window.claimQuizQuest               = claimQuizQuest;
  window.claimInviteQuest             = claimInviteQuest;
  window.claimQuizLevelQuest          = claimQuizLevelQuest;
  window.claimPerfectQuest            = claimPerfectQuest;
  window.claimChallengeQuest          = claimChallengeQuest;
  window.incrementChallengePerfect    = incrementChallengePerfect;
  window.claimScaleQuest              = claimScaleQuest;
  window.claimScaleLevelQuest         = claimScaleLevelQuest;
  window.claimScaleBonus25            = claimScaleBonus25;
  window.claimScaleBonus26            = claimScaleBonus26;
  window.markScaleLevelCleared        = markScaleLevelCleared;
  window.incrementScalePerfect        = incrementScalePerfect;
  window.claimScalePerfectQuest       = claimScalePerfectQuest;
  window.claimProgressionQuest        = claimProgressionQuest;
  window.claimRampQuest               = claimRampQuest;
  window.renderQuestList              = renderQuestList;
}

// ── FCM 푸시 수신 동의 + 토큰 등록 ──────────────────────────────
// 원칙(hub/submissions/2026-12-01_dev-verify_plan_push-consent-fix.md §10):
//   1. 유저가 직접 한 선택(온보딩 "알림 받기"·"나중에", OS 권한 창, 설정 토글, OS 설정)은 반드시 따르고 유지한다.
//      직접 한 선택은 서버(push_choice)에도 남겨 재설치·새 기기에서도 그대로 쓴다.
//   2. 직접 한 선택이 없을 때만 기본값 = 받음(OS 권한이 허용돼야 실제로 받음. 권한은 따로 묻지 않는다).
//   서버 push_tokens 행은 "기기 값 받음 + OS 권한 허용 + 로그인"일 때만 생기고(push_token_register), 그 밖이면 지운다(push_token_unregister).
//   OS 권한 요청은 온보딩 "알림 받기"와 설정 토글 ON에서만 한다(pushChoose). 앱 실행 때는 확인만 한다.
// 기기 값(로그아웃해도 남음 — _DEVICE_KEEP_KEYS):
//   push_enabled    '1' 받음 / '0' 안 받음 / 없음 = 아직 안 정함
//   push_off_src    끈 출처 'app'(앱에서 직접 끔 — OS 권한과 무관하게 계속 끔) / 'os'(OS 권한 때문에 꺼짐 — OS에서 다시 켜면 켬)
//   push_choice_uid 위 값을 정한 계정. 지금 계정과 다르면 "안 정함"으로 보고 서버 기록을 따른다(다른 계정의 선택을 물려받지 않게)
//   push_perm_seen  이 기기에서 마지막으로 본 OS 권한 상태(OS 설정에서 다시 켰는지 알아보는 데 씀)
//   push_pref_v2    구버전 값 이관을 마친 표시
//   push_choice_pending  서버 기록에 실패한 직접 선택(다음 실행에 다시 보냄)
const FCM_TOKEN_CACHE   = '_fcm_token';
const PUSH_ON_KEY       = 'push_enabled';
const PUSH_SRC_KEY      = 'push_off_src';
const PUSH_UID_KEY      = 'push_choice_uid';
const PUSH_PERM_KEY     = 'push_perm_seen';
const PUSH_MIG_KEY      = 'push_pref_v2';
const PUSH_PENDING_KEY  = 'push_choice_pending';
const PUSH_SYNC_SS      = '_push_sync';        // 이번 실행에서 서버에 맞춘 상태 'uid|on|token' / 'uid|off|token'
const PUSH_PERM_LOG_SS  = '_push_perm_logged'; // push_permission_state 이벤트를 이번 실행에서 보냈는지

function _pushLs(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
function _pushLsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} }
function _pushSs(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }
function _pushSsSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (_) {} }
function _pushTrack(name, props) { try { if (typeof analytics !== 'undefined' && analytics.track) analytics.track(name, props); } catch (_) {} }

// 서버 함수 호출(최대 8초). 실패하면 throw — 호출부가 "등록하지 않는 쪽"으로 처리한다.
async function _pushRpc(fn, body, sess) {
  const s = sess || await _freshSession();
  if (!s?.access_token) throw new Error('no session');
  const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'apikey':         SUPABASE_ANON,
        'Authorization': `Bearer ${s.access_token}`,
      },
      body: JSON.stringify(body || {}),
      signal: ctl ? ctl.signal : undefined,
    });
    if (!r.ok) throw new Error(fn + ' ' + r.status);
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// OS 알림 권한: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' | 'unavailable'(브라우저) | 'error'
// Android 12 이하는 플러그인이 항상 'granted'를 돌려준다(OS 설정에서 꺼도 감지 못 함 — 그때는 OS가 표시를 막는다).
async function _pushPerm() {
  const PN = window.Capacitor?.Plugins?.PushNotifications;
  if (!PN) return 'unavailable';
  try { return (await PN.checkPermissions()).receive || 'prompt'; } catch (_) { return 'error'; }
}

// 이 계정 기준의 기기 값. 아직 안 정했거나 다른 계정이 정한 값이면 null.
// 주인 계정이 없는 값 = 구버전이 남긴 값 → 지금 계정 것으로 본다(_pushResolveRun이 이관한다).
function _pushLocal(uid) {
  const v = _pushLs(PUSH_ON_KEY);
  if (v !== '1' && v !== '0') return null;
  const owner = _pushLs(PUSH_UID_KEY);
  if (owner && owner !== uid) return null;
  return { on: v === '1', src: _pushLs(PUSH_SRC_KEY) === 'os' ? 'os' : 'app' };
}
function _pushSetLocal(on, src, uid) {
  _pushLsSet(PUSH_ON_KEY, on ? '1' : '0');
  _pushLsSet(PUSH_SRC_KEY, on ? null : (src === 'os' ? 'os' : 'app'));
  _pushLsSet(PUSH_UID_KEY, uid || null);
}

// 직접 한 선택을 서버에 기록. 실패하면 보관했다가 다음 실행에 다시 보낸다.
async function _pushRecord(sess, uid, state, src) {
  try {
    await _pushRpc('push_choice_set', { p_state: state, p_source: src }, sess);
    const p = _pushLs(PUSH_PENDING_KEY);
    if (p) { try { if (JSON.parse(p).uid === uid) _pushLsSet(PUSH_PENDING_KEY, null); } catch (_) { _pushLsSet(PUSH_PENDING_KEY, null); } }
    return true;
  } catch (_) {
    if (uid) _pushLsSet(PUSH_PENDING_KEY, JSON.stringify({ uid, state, src }));
    return false;
  }
}

// 토큰 저장 관문 — 서버에 토큰을 올리는 길은 이것 하나다.
// 'registration' 리스너(설정·온보딩의 등록 요청, Android 자동 토큰 갱신) 전부 여기를 지난다.
// 조건: 로그인 + 이 계정의 기기 값 '받음' + OS 권한 허용. 하나라도 아니면 캐시만 하고 끝.
async function _savePushToken(token) {
  if (!token) return;
  _pushLsSet(FCM_TOKEN_CACHE, token);
  const s = await _freshSession();
  const uid = s?.user?.id || null;
  if (!s?.access_token || !uid) return; // 로그인 후 _pushResolve가 다시 등록
  const st = _pushLocal(uid);
  if (!st || !st.on) return;
  if (await _pushPerm() !== 'granted') return;
  const key = uid + '|on|' + token;
  if (_pushSs(PUSH_SYNC_SS) === key) return; // 이번 실행에서 이미 올림
  const platform = window.Capacitor?.getPlatform?.() || 'web';
  // 앱 언어·기기 시간대 — 서버가 푸시 문구 언어와 발송 시각을 정하는 데 씀 (push_tokens_locale.sql)
  const lang = (typeof getLang === 'function') ? getLang() : 'ko';
  let tz = null;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (_) {}
  try {
    await _pushRpc('push_token_register', {
      p_token: token, p_platform: platform, p_lang: lang, p_tz: tz,
      p_nudge:    _pushLs('push_nudge_enabled')    !== '0',
      p_winback:  _pushLs('push_winback_enabled')  !== '0',
      p_peakfull: _pushLs('push_peakfull_enabled') !== '0',
    }, s);
    // 올리는 동안 유저가 끄지 않았는지 다시 확인 — 껐으면 방금 올린 행을 지운다
    const now = _pushLocal(uid);
    if (!now || !now.on) { _pushSyncServer(s, 'denied'); return; }
    _pushSsSet(PUSH_SYNC_SS, key);
  } catch (_) {} // 실패 → 다음 실행에 다시
}

// 기기 값과 OS 권한에 맞춰 서버를 맞춘다.
//   받음 + 허용 → FCM 등록 요청(토큰은 'registration' → _savePushToken)
//   그 밖     → 서버 행 삭제 + 기기 FCM 토큰 폐기(서버 삭제가 실패해도 이 기기로는 더 이상 도착하지 않게)
async function _pushSyncServer(sess, perm) {
  const PN = window.Capacitor?.Plugins?.PushNotifications;
  const uid = sess?.user?.id || null;
  if (!uid) return;
  const st = _pushLocal(uid);
  const token = _pushLs(FCM_TOKEN_CACHE);
  if (st && st.on && perm === 'granted') {
    if (!PN) return;
    if (token && _pushSs(PUSH_SYNC_SS) === uid + '|on|' + token) return; // 이번 실행에서 이미 등록함
    try { await PN.register(); } catch (_) {}
    return;
  }
  if (!token) return; // 이 기기는 토큰을 올린 적이 없거나 이미 폐기함
  const key = uid + '|off|' + token;
  if (_pushSs(PUSH_SYNC_SS) === key) return;
  let serverOk = false;
  try { await _pushRpc('push_token_unregister', { p_token: token }, sess); serverOk = true; } catch (_) {}
  if (PN) { try { await PN.unregister(); } catch (_) {} }
  if (serverOk) {
    _pushLsSet(FCM_TOKEN_CACHE, null); // 다시 켜면 PN.register가 새 토큰을 준다
    _pushSsSet(PUSH_SYNC_SS, key);
  } // 서버 삭제 실패 → 토큰을 남겨 두고 다음 실행에 다시 지운다
}

// 앱 실행(페이지 진입)·앱 복귀 때의 판정 — 직접 한 행동이 아니므로 권한을 요청하지 않는다.
let _pushResolving = null;
let _pushBusy = false; // 직접 선택(pushChoose) 처리 중에는 판정하지 않는다
function _pushResolve() {
  if (_pushBusy) return Promise.resolve();
  if (!_pushResolving) _pushResolving = _pushResolveRun().catch(() => {}).finally(() => { _pushResolving = null; });
  return _pushResolving;
}

async function _pushResolveRun() {
  if (!window.Capacitor?.Plugins?.PushNotifications) return; // 브라우저 등 = FCM 없음
  const s = await _freshSession();
  const uid = s?.user?.id || null;
  if (!s?.access_token || !uid) return; // 비로그인 — 로그인 후 다음 페이지 진입 때 판정
  const perm = await _pushPerm();
  let prevSeen = _pushLs(PUSH_PERM_KEY);

  if (perm !== 'error' && _pushSs(PUSH_PERM_LOG_SS) !== '1') {
    _pushSsSet(PUSH_PERM_LOG_SS, '1');
    _pushTrack('push_permission_state', { state: perm });
  }

  // 서버 기록에 실패했던 직접 선택 다시 보내기
  const pend = _pushLs(PUSH_PENDING_KEY);
  if (pend) { try { const p = JSON.parse(pend); if (p.uid === uid) await _pushRecord(s, uid, p.state, p.src); } catch (_) { _pushLsSet(PUSH_PENDING_KEY, null); } }

  const migPending = _pushLs(PUSH_MIG_KEY) == null;
  const prevRaw = _pushLs(PUSH_ON_KEY);
  let migOk = true;

  // 1) 구버전이 남긴 값(주인 계정 없음) → 서버에 직접 선택으로 기록(§10-5 3)
  //    구버전 '1' = 설정 토글 ON으로만 생김(직접 켬), '0' = 설정 OFF(또는 ON 시도 후 OS 거부 — 구분 불가, 앱 끔으로 취급)
  if ((prevRaw === '1' || prevRaw === '0') && !_pushLs(PUSH_UID_KEY)) {
    if (await _pushRecord(s, uid, prevRaw === '1' ? 'on' : 'off', 'app')) {
      _pushSetLocal(prevRaw === '1', 'app', uid);
      _pushLsSet(PUSH_PENDING_KEY, null);
    } else {
      migOk = false; // 기기 값은 그대로 쓰고(아래), 주인 계정 없이 남겨 다음 실행에 다시 기록
      _pushLsSet(PUSH_PENDING_KEY, null);
    }
  }

  // 2) 이 계정의 기기 값이 없음(재설치·새 기기·다른 계정이 쓰던 기기·구버전에서 한 번도 안 정함) → 서버 기록을 따른다
  let st = _pushLocal(uid);
  if (!st) {
    let rec;
    try { rec = await _pushRpc('push_choice_get', {}, s); }
    catch (_) { return; } // 조회 실패 → 이번 실행은 아무것도 등록하지 않고 다음 실행에 다시
    if (rec && (rec.state === 'on' || rec.state === 'off')) {
      _pushSetLocal(rec.state === 'on', rec.source, uid);
    } else if (perm === 'denied') {
      _pushSetLocal(false, 'os', uid);   // OS 권한 거부 = 직접 거부
      await _pushRecord(s, uid, 'off', 'os');
    } else {
      _pushSetLocal(true, null, uid);    // 직접 한 선택 없음 → 기본 받음(기록하지 않음)
    }
    prevSeen = perm; // 서버 기록을 막 가져온 기기 — 지금 권한을 "바뀐 것"으로 보지 않는다
    st = _pushLocal(uid);
  }

  // 3) OS에서 바꾼 것 감지(§10-4)
  if (st.on && perm === 'denied') {
    _pushSetLocal(false, 'os', uid);     // OS 설정에서 끔
    await _pushRecord(s, uid, 'off', 'os');
  } else if (!st.on && st.src === 'os' && perm === 'granted' && prevSeen && prevSeen !== 'granted') {
    _pushSetLocal(true, null, uid);      // OS 때문에 꺼졌는데 OS 설정에서 다시 켬
    await _pushRecord(s, uid, 'on', 'os');
  }
  if (perm !== 'error' && perm !== 'unavailable') _pushLsSet(PUSH_PERM_KEY, perm);

  if (migPending && migOk) {
    const now = _pushLocal(uid);
    _pushTrack('push_pref_migrated', { prev: prevRaw || '', result: now && now.on ? 'on' : 'off', os: perm });
    _pushLsSet(PUSH_MIG_KEY, '1');
  }

  // 4) 서버 맞추기
  await _pushSyncServer(s, perm);
}

// 유저가 직접 고른 알림 선택 — 온보딩 "알림 받기"(true)·"나중에"(false), 설정 토글 ON(true)·OFF(false).
// on=true면 OS 권한을 요청하고, 허용되지 않으면 끔(출처 os)으로 둔다. { on: 최종 켬 여부, perm: OS 권한 결과 } 반환.
async function pushChoose(on) {
  _pushBusy = true;
  try {
    if (_pushResolving) await _pushResolving;
    const PN = window.Capacitor?.Plugins?.PushNotifications;
    let perm = 'unavailable';
    let finalOn = !!on, src = 'app';
    if (on && PN) {
      try {
        perm = (await PN.checkPermissions()).receive;
        if (perm !== 'granted') perm = (await PN.requestPermissions()).receive;
      } catch (_) { perm = 'error'; }
      if (perm !== 'granted') { finalOn = false; src = 'os'; }
    } else if (PN) {
      perm = await _pushPerm();
    }
    const s = await _freshSession();
    const uid = s?.user?.id || null;
    _pushSetLocal(finalOn, src, uid);
    if (perm !== 'error' && perm !== 'unavailable') _pushLsSet(PUSH_PERM_KEY, perm);
    if (uid && s?.access_token) {
      await _pushRecord(s, uid, finalOn ? 'on' : 'off', src);
      await _pushSyncServer(s, perm);
    }
    return { on: finalOn, perm };
  } finally {
    _pushBusy = false;
  }
}

// 로그아웃 시 이 기기의 푸시 토큰을 계정에서 떼어 낸다 — 안 하면 로그아웃한 기기로 이전 계정 푸시가 계속 간다.
// 기기 토큰 캐시(_fcm_token)는 남기므로 다음 로그인 때 _pushResolve가 새 계정 기준으로 다시 판정한다. 실패해도 로그아웃은 진행(최대 3초).
async function _deletePushTokenRow() {
  try {
    const token = _pushLs(FCM_TOKEN_CACHE);
    if (!token) return;
    const s = await _freshSession();
    if (!s?.access_token) return;
    await Promise.race([
      _pushRpc('push_token_unregister', { p_token: token }, s).catch(() => {}),
      new Promise(r => setTimeout(r, 3000)),
    ]);
    _pushSsSet(PUSH_SYNC_SS, null);
  } catch (_) {}
}

// 설정 > 푸시알림 하위 토글(연습 알림=nudge / 리마인드=winback) 서버 반영.
// col: 'nudge_enabled' | 'winback_enabled'
async function _setPushCategoryPref(col, val) {
  let accessToken = null, userId = null;
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (stored) {
      const p = JSON.parse(stored);
      accessToken = p?.access_token ?? null;
      userId      = p?.user?.id     ?? null;
    }
  } catch (_) {}
  if (!accessToken || !userId) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/push_tokens?user_id=eq.${userId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type':  'application/json',
        'apikey':         SUPABASE_ANON,
        'Authorization': `Bearer ${accessToken}`,
        'Prefer':        'return=minimal',
      },
      body: JSON.stringify({ [col]: val }),
    });
  } catch (_) {}
}

// ── 세션 생존 마커 / 푸시 딥링크 보류 ────────────────────────────
// sessionStorage는 웹뷰가 살아있는 동안만 유지되고 앱 프로세스가 종료되면 사라짐
// → "마지막 세션이 아직 종료되지 않았는가"를 그대로 표현. 웜 진입은 온보딩을 다시 거치지 않는다.
const SESSION_ALIVE_KEY = '_session_alive';
const PUSH_TARGET_KEY   = '_push_target';

function _isSessionAlive() {
  try { return sessionStorage.getItem(SESSION_ALIVE_KEY) === '1'; } catch (_) { return false; }
}
function _markSessionAlive() {
  try { sessionStorage.setItem(SESSION_ALIVE_KEY, '1'); } catch (_) {}
}
function _setPushTarget(url) {
  try { sessionStorage.setItem(PUSH_TARGET_KEY, url); } catch (_) {}
}
function _hasPushTarget() {
  try { return !!sessionStorage.getItem(PUSH_TARGET_KEY); } catch (_) { return false; }
}
function _consumePushTarget() {
  try {
    const url = sessionStorage.getItem(PUSH_TARGET_KEY);
    if (url) sessionStorage.removeItem(PUSH_TARGET_KEY);
    return url;
  } catch (_) { return null; }
}

// 푸시 딥링크로 목적지 페이지에 도착한 경우: 온보딩 스플래시(흰 화면 + 로고)와 같은 모양을 페이지 로드 덮개(#page-cover)에도 입혀
// 스플래시 → 페이지 사이에 로고 없는 빈 덮개가 끼어 깜빡이지 않게 한다. goToHome()이 DEEPLINK_BOOT_KEY를 세우고, 도착한 페이지가 한 번만 쓴다.
const DEEPLINK_BOOT_KEY = '_deeplink_boot';
(function _deeplinkCoverLogo() {
  try {
    if (sessionStorage.getItem(DEEPLINK_BOOT_KEY) !== '1') return;
    sessionStorage.removeItem(DEEPLINK_BOOT_KEY);
    const apply = () => {
      const c = document.getElementById('page-cover');
      if (!c) return;
      c.classList.add('page-cover--logo');
      c.innerHTML = '<img class="onboarding-logo-img" src="image/logo/ios/Chorditor_newlogo_1_crop.svg" alt=""><div class="onboarding-logo">CHORDITOR</div>';
    };
    if (document.getElementById('page-cover')) apply();
    else document.addEventListener('DOMContentLoaded', apply, { once: true });
  } catch (_) {}
})();

// ── 온보딩 라우트 가드 ────────────────────────────────────────
// 정책: 기본 차단(secure by default). 아래 면제 목록에 없는 모든 페이지는
// "로그인 + 온보딩 완료"를 요구한다. 새 페이지를 추가해도 별도 작업 없이
// 보호되고, 빠뜨려서 뚫리는 일이 생기지 않는다.
//
//   index.html      : onboarding.html 로 보내는 리다이렉트 전용
//   onboarding.html : 관문 그 자체
//   home.html       : 결제 초기화·OAuth 콜백·DEV 우회가 얽혀 있어 자체 검사
const ONBOARDING_GATE_EXEMPT = ['index.html', 'onboarding.html', 'home.html'];

function _currentPageName() {
  return location.pathname.split('/').pop() || 'index.html';
}

// 관문 통과 캐시. persona는 한 번 채워지면 다시 비지 않으므로, 통과 이력이 있으면
// 페이지마다 subscriptions를 다시 조회할 필요가 없다(진입 1회당 REST 1~3회 절약).
// user_id를 값으로 저장해 계정이 바뀌면 캐시가 자동으로 무효화되게 한다.
// 캐시를 위조해도 실제 데이터는 RLS가 막으므로 보호 수준은 내려가지 않는다.
const ONBOARDED_KEY = 'chorditor_onboarded';

function _onboardedCached(userId) {
  try { return !!userId && localStorage.getItem(ONBOARDED_KEY) === userId; } catch (_) { return false; }
}
function _setOnboardedCache(userId) {
  try { if (userId) localStorage.setItem(ONBOARDED_KEY, userId); } catch (_) {}
}

// 관문 검사 중 화면 가리기.
//   enforceOnboardingGate()는 await 없이 호출된다(고전 스크립트라 top-level await 불가).
//   가리지 않으면 검사가 끝날 때까지 보호 페이지가 그대로 보이고 조작되며,
//   그 사이 analytics 이벤트까지 나가 분석 데이터가 오염된다.
let _gateRevealTimer = null;
function _hideUntilGate() {
  try {
    document.documentElement.style.visibility = 'hidden';
    // 안전장치 — 조회가 비정상적으로 길어져도 화면이 영영 안 보이는 일은 없게 한다
    _gateRevealTimer = setTimeout(_revealAfterGate, 8000);
  } catch (_) {}
}
function _revealAfterGate() {
  try {
    if (_gateRevealTimer) { clearTimeout(_gateRevealTimer); _gateRevealTimer = null; }
    document.documentElement.style.visibility = '';
  } catch (_) {}
}

// 통과하면 true. 막히면 원래 목적지를 보관하고 온보딩으로 보낸 뒤 false.
// 보관에 PUSH_TARGET_KEY 를 재사용한다 — 온보딩을 마친 goToHome() 이
// 이 값을 소비해 사용자를 원래 가려던 페이지로 되돌려준다.
async function enforceOnboardingGate() {
  if (APP_VERSION.includes('_dev')) return true; // DEV 빌드 우회 (home.js와 동일 정책)
  if (ONBOARDING_GATE_EXEMPT.includes(_currentPageName())) return true;

  const { token, userId } = getStoredAuth();
  if (_onboardedCached(userId) && token) return true; // 통과 이력 있음 — 조회 생략

  _hideUntilGate();
  if (!token || !userId || await checkNeedsOnboarding(token, userId)) {
    _setPushTarget(_currentPageName() + location.search);
    location.replace('onboarding.html'); // 이동하므로 여기서는 화면을 되돌리지 않는다
    return false;
  }
  _setOnboardedCache(userId);
  _revealAfterGate();
  return true;
}

enforceOnboardingGate();

function initPushNotifications() {
  const PN = window.Capacitor?.Plugins?.PushNotifications;
  if (!PN) return; // 브라우저 등 = FCM 없음

  // Android 알림 채널 생성 (없으면 FCM 알림 무시됨)
  try {
    PN.createChannel({
      id: 'chorditor_push',
      name: I18N.t('Chorditor 알림'),
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch (_) {}

  // 토큰 도착(등록 요청·Android 자동 토큰 갱신) → 저장 관문(_savePushToken)이 조건을 확인한 뒤에만 서버에 올린다
  PN.addListener('registration', (t) => { _savePushToken(t && t.value); });
  PN.addListener('registrationError', () => {});

  // 알림 탭 → 딥링크 라우팅 + 진입 마커(analytics entry 귀속)
  PN.addListener('pushNotificationActionPerformed', (action) => {
    const data = (action && action.notification && action.notification.data) || {};
    // 푸시 클릭 귀속 — 발송 종류(넛지/윈백/중단인지형/성적형/연동형) 구분용.
    // data.entry/logId 는 Edge Function 이 발송 시 넣어줌. 랜딩 페이지의 entry(=목적지)와 달리
    // "어떤 푸시였나"를 나타내므로 종류별 CTR 계산은 이 이벤트로만 가능.
    // log_id 는 push_send_log.id → 발송 1건과 클릭을 1:1로 매칭(문구별 CTR 계산용).
    analytics.track('push_opened', { push_type: data.entry || 'unknown', log_id: data.logId || null });
    const setEntry = (v) => { try { localStorage.setItem('_push_entry', v); } catch (_) {} };
    // 세션이 살아있으면(웜) 이미 온보딩 관문을 통과한 상태 → 즉시 이동.
    // 콜드스타트면 목적지만 저장하고 온보딩(강제업데이트·인증·plan 동기화)이 끝난 뒤 이동.
    const go = (url) => {
      if (_isSessionAlive()) location.href = url;
      else _setPushTarget(url);
    };
    if (data.progId != null) {
      setEntry('progression');
      go('chordplay-practice.html?id=' + encodeURIComponent(data.progId)
        + '&key=' + (data.key || 0) + '&flat=' + (data.flat ? 1 : 0));
    } else if (data.progNo != null) {
      // 넛지: no 그룹만 지정 → 코드반주 연습 화면이 해당 no 중 랜덤 진행 선택(선택한 진행은 주소에 고정)
      setEntry('progression');
      go('chordplay-practice.html?no=' + encodeURIComponent(data.progNo));
    } else if (data.quizLevel != null) {
      setEntry('quiz');
      go('chord-name-quiz.html?level=' + encodeURIComponent(data.quizLevel));
    } else if (data.scaleKey != null) {
      setEntry('scale');
      go('scale-training.html?key=' + encodeURIComponent(data.scaleKey)); // 연습하기(피크 소모)를 거치도록 목록에서 해당 카드 선택된 채로 열림
    } else if (data.strumId != null) {
      setEntry('strum');
      go('chordplay.html');   // 주법 단독 훈련 폐기 — 코드반주 훈련 목록으로
    } else if (data.strumLv != null) {
      setEntry('strum');
      go('chordplay.html');   // 주법 단독 훈련 폐기 — 코드반주 훈련 목록으로
    } else if (data.comboChapter != null) {
      // 넛지: chapter 만 지정(콤마로 여러 장 가능) → chord-combo 가 그중 랜덤 장 선택
      setEntry('combo');
      go('chord-combo.html?chapter=' + encodeURIComponent(data.comboChapter)
        + '&difficulty=' + encodeURIComponent(data.comboDifficulty || 'low'));
    } else if (data.trainingHome != null) {
      // 적극형(주간 결산): 특정 레벨 없이 해당 훈련의 메인 목록 페이지로 이동
      const HOME_URL = {
        quiz: 'chord-name-quiz.html', scale: 'scale-training.html',
        progression: 'chordplay.html', strum: 'chordplay.html', combo: 'chord-combo.html',   // 진행·주법 → 코드반주 훈련 목록
      };
      const url = HOME_URL[data.trainingHome];
      if (url) { setEntry(data.trainingHome); go(url); }
    } else if (data.winback != null) {
      setEntry('winback');
      if (!/home\.html/.test(location.pathname)) go('home.html');
    } else if (data.entry === 'peak_full') {
      // 피크충전 푸시(1.5.3): 충전 전 옛 숫자가 보이지 않게.
      //  앱이 꺼져 있었으면 목적지를 홈으로 저장 → 스플래시가 피크를 미리 받아(_preloadForDeepLink) 홈이 처음부터 충전된 수량으로 열림
      //  앱이 살아 있었으면 지금 화면 그대로 두고 피크 칸만 스피너 → 다시 받기(피크 칸이 없는 화면이면 저장값만 새로 고침)
      setEntry('peak_full');
      if (_isSessionAlive()) _peakBadgeReload();
      else _setPushTarget('home.html');
    } else if (data.entry === 'trial_expiry') {
      // 체험권 만료 리마인드 — 홈으로 보내면 checkPromoExpiryNotice()가 "N일 남음" 모달을 띄움
      setEntry('trial_expiry');
      if (!/home\.html/.test(location.pathname)) go('home.html');
    }
  });

  // 앱 실행 판정(권한 요청 없음). 온보딩 페이지에서는 하지 않는다 — 신규 가입자는 알림 안내 화면의 답(pushChoose)이 정한다
  // (Android 12 이하는 권한이 처음부터 허용이라, 여기서 판정하면 알림 화면에 답하기 전에 토큰이 올라간다)
  if (_currentPageName() === 'onboarding.html') return Promise.resolve();
  // 앱 복귀: OS 설정에서 알림을 끄거나 켜고 돌아왔을 수 있다 — 권한 상태가 바뀌었을 때만 다시 판정
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    _pushPerm().then((p) => {
      if (p !== 'error' && p !== 'unavailable' && p !== _pushLs(PUSH_PERM_KEY)) _pushResolve();
    });
  });
  return _pushResolve();
}

// 마이크는 튜너 페이지에서만 연다(그 외 페이지는 일절 접근 금지 — Android가 getUserMedia
// 감지 시 오디오모드를 통화모드로 바꿔버려 볼륨슬라이더가 엉뚱하게 뜨는 문제 재발 방지).
// 홈 사전권한요청은 폐지함.

// ── 앱 버전 동기화: 세션 진입마다 subscriptions.app_version 갱신 ──
// 네이티브 앱 진입 시 1일 1회, 로그인 유저만. checkForceUpdate()와 같은
// 전역 DOMContentLoaded 훅에서 호출.
// 스로틀 키에 버전을 포함시킨다 — 날짜만 쓰면 "구버전으로 접속 → 같은 날 업데이트"한 유저가
// 가드에 걸려 다음날까지 구버전으로 남는다(2026-09-02 실측: 1.3.5 업데이트 당일 유저 미반영).
async function _syncAppVersionToDB() {
  if (!window.Capacitor?.isNativePlatform()) return;
  const stamp = _kstToday() + '_' + APP_VERSION;
  if (localStorage.getItem('_av_synced_date') === stamp) return;

  let accessToken = null, userId = null;
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (stored) {
      const p = JSON.parse(stored);
      accessToken = p?.access_token ?? null;
      userId      = p?.user?.id     ?? null;
    }
  } catch (_) {}
  if (!accessToken || !userId) return;

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type':  'application/json',
        'apikey':         SUPABASE_ANON,
        'Authorization': `Bearer ${accessToken}`,
        'Prefer':        'return=minimal',
      },
      body: JSON.stringify({ app_version: APP_VERSION }),
    });
    localStorage.setItem('_av_synced_date', stamp);
  } catch (_) {}
}

if (typeof window !== 'undefined') {
  window.initPushNotifications = initPushNotifications;
  window._savePushToken = _savePushToken;
  window.pushChoose = pushChoose;
  document.addEventListener('DOMContentLoaded', () => {
    initPushNotifications();
    checkForceUpdate();
    _syncAppVersionToDB();
  });
}

// ── 리뷰/평점 유도 시스템 ───────────────────────────────────
// 조건 충족(qualify)과 노출(show) 분리. 조건은 훈련 흐름 중 채워지고,
// 팝업은 안전한 경계(메인홈 복귀/다음 실행)에서만 reviewMaybeShow()로 노출.
const REVIEW_KEY        = 'review_state';
const REVIEW_STORE_URL  = _storeUrl(true);
const REVIEW_MATURITY_DAYS     = 2;     // 설치 후 최소 경과일
const REVIEW_MATURITY_LAUNCHES = 3;     // 최소 앱 실행 횟수
const REVIEW_COOLDOWN_DAYS      = 14;   // 노출 간 최소 간격
const REVIEW_MAX_PROMPTS        = 3;    // 누적 노출 상한

function reviewGetState() {
  try { return JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}'); }
  catch (_) { return {}; }
}
function reviewSetState(s) {
  try { localStorage.setItem(REVIEW_KEY, JSON.stringify(s)); } catch (_) {}
}

// 앱 실행마다 1회 호출 (성숙도 측정용)
function reviewRegisterLaunch() {
  const s = reviewGetState();
  if (!s.firstSeenMs) s.firstSeenMs = Date.now();
  s.launchCount = (s.launchCount || 0) + 1;
  reviewSetState(s);
}

// 조건 충족 시 호출. 성숙도 가드 통과하면 pending=true (즉시 노출 X)
function reviewQualify(reason) {
  const s = reviewGetState();
  if (s.rated) return;
  if (!s.firstSeenMs) s.firstSeenMs = Date.now();
  const matureDays    = (Date.now() - s.firstSeenMs) >= REVIEW_MATURITY_DAYS * 86400000;
  const matureLaunch  = (s.launchCount || 0) >= REVIEW_MATURITY_LAUNCHES;
  if (matureDays && matureLaunch) {
    s.pending     = true;
    s.lastReason  = reason || '';
    reviewSetState(s);
  }
}

// 안전 시점에서 호출. 게이트 통과 시에만 모달 오픈
function reviewMaybeShow() {
  const s = reviewGetState();
  if (s.rated || !s.pending) return;
  if ((s.promptCount || 0) >= REVIEW_MAX_PROMPTS) return;
  if (Date.now() - (s.lastPromptMs || 0) < REVIEW_COOLDOWN_DAYS * 86400000) return;
  const overlay = document.getElementById('review-modal-overlay');
  if (!overlay) return;
  // 노출 소비
  s.pending     = false;
  s.lastPromptMs = Date.now();
  s.promptCount  = (s.promptCount || 0) + 1;
  reviewSetState(s);
  overlay.classList.remove('hidden');
}

// 모달 응답: 'like' | 'later' | 'dislike'
function reviewRespond(kind) {
  const overlay = document.getElementById('review-modal-overlay');
  if (overlay) overlay.classList.add('hidden');
  const s = reviewGetState();
  if (kind === 'like') {
    s.rated = true;
    reviewSetState(s);
    syncReviewRatedToDB();
    reviewOpenStore();
  } else if (kind === 'dislike') {
    // 다시 조르지 않음 (부정 평가 → 스토어 1점 테러 방지)
    s.rated = true;
    reviewSetState(s);
    syncReviewRatedToDB();
  } else { // later
    s.declinedCount = (s.declinedCount || 0) + 1;
    reviewSetState(s);
  }
}

function reviewOpenStore() {
  _openStoreUrl(REVIEW_STORE_URL);   // iOS 앱은 App Store 앱으로 바로(설정 > 앱 리뷰 남기기와 같은 방식)
}

// review_rated → subscriptions 동기화 (재설치 후 재노출 방지)
async function syncReviewRatedToDB() {
  let accessToken = null, userId = null;
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      accessToken  = parsed?.access_token ?? null;
      userId       = parsed?.user?.id     ?? null;
    }
  } catch (_) {}
  if (!accessToken || !userId) return;

  const headers = {
    'Content-Type':  'application/json',
    'apikey':         SUPABASE_ANON,
    'Authorization': `Bearer ${accessToken}`,
  };
  try {
    const patch = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}`,
      { method: 'PATCH', headers: { ...headers, 'Prefer': 'return=representation' },
        body: JSON.stringify({ review_rated: true }) }
    );
    let rows = [];
    if (patch.ok) rows = await patch.json();
    if (rows.length === 0) {
      await fetch(`${SUPABASE_URL}/rest/v1/subscriptions`, {
        method:  'POST',
        headers: { ...headers, 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ user_id: userId, plan: 'free', status: 'active', review_rated: true }),
      });
    }
  } catch (_) {}
}

if (typeof window !== 'undefined') {
  window.reviewRegisterLaunch = reviewRegisterLaunch;
  window.reviewQualify        = reviewQualify;
  window.reviewMaybeShow      = reviewMaybeShow;
  window.reviewRespond        = reviewRespond;
}

// ── 퀴즈 레벨 통계 DB 동기화 ────────────────────────────────────
// quiz_stats_level{N} localStorage ↔ Supabase quiz_level_stats.
// sync_quiz_level_stat RPC = 서버측 GREATEST 병합(best_speed_sec만 LEAST).
// 블라인드 upsert 금지: 로컬이 비어있는 상태에서 서버 누적값이 초기화되던 버그 방지.
async function syncQuizLevelStatsToDB(levelId) {
  const raw = JSON.parse(localStorage.getItem(`quiz_stats_level${levelId}`) || 'null');
  if (!raw) return;

  const modes = ['name-from-diagram', 'diagram-from-name'];
  let changed = false;

  for (const mode of modes) {
    const s = raw[mode];
    if (!s) continue;
    const r = await _peakRpc('sync_quiz_level_stat', {
      p_level_id:           levelId,
      p_mode:               mode,
      p_total_played:       s.totalPlayed       || 0,
      p_total_correct:      s.totalCorrect      || 0,
      p_sessions_completed: s.sessionsCompleted || 0,
      p_perfect_sessions:   s.perfectSessions   || 0,
      p_best_speed_sec:     s.bestSpeedSec      ?? null,
    });
    if (!r) continue; // RPC 실패 → 로컬만 유지, 다음 완료 때 재시도
    // 병합 결과가 로컬보다 크면 로컬도 끌어올린다
    if ((r.total_played       || 0) > (s.totalPlayed       || 0)) { s.totalPlayed       = r.total_played;       changed = true; }
    if ((r.total_correct      || 0) > (s.totalCorrect      || 0)) { s.totalCorrect      = r.total_correct;      changed = true; }
    if ((r.sessions_completed || 0) > (s.sessionsCompleted || 0)) { s.sessionsCompleted = r.sessions_completed; changed = true; }
    if ((r.perfect_sessions   || 0) > (s.perfectSessions   || 0)) { s.perfectSessions   = r.perfect_sessions;   changed = true; }
    if (r.best_speed_sec !== null && (s.bestSpeedSec == null || r.best_speed_sec < s.bestSpeedSec)) {
      s.bestSpeedSec = r.best_speed_sec; changed = true;
    }
  }

  if (changed) localStorage.setItem(`quiz_stats_level${levelId}`, JSON.stringify(raw));
}

// ── 퀴즈 레벨 통계 DB 복원 ──────────────────────────────────────
// Supabase quiz_level_stats → quiz_stats_level{N} localStorage
// 서버값이 로컬보다 크면 덮어씀 (되감기 방지)
async function restoreQuizLevelStatsFromDB() {
  let accessToken = null, userId = null;
  try {
    const stored = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      accessToken  = parsed?.access_token ?? null;
      userId       = parsed?.user?.id     ?? null;
    }
  } catch (_) {}
  if (!accessToken || !userId) return;

  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/quiz_level_stats?user_id=eq.${userId}&select=level_id,mode,total_played,total_correct,sessions_completed,perfect_sessions,best_speed_sec`,
      { headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${accessToken}` } }
    );
    if (!resp.ok) return;
    const rows = await resp.json();
    if (!rows.length) return;

    // level_id별로 그룹핑 후 localStorage 병합
    const byLevel = {};
    rows.forEach(r => {
      if (!byLevel[r.level_id]) byLevel[r.level_id] = {};
      byLevel[r.level_id][r.mode] = r;
    });

    Object.entries(byLevel).forEach(([levelId, modes]) => {
      const key   = `quiz_stats_level${levelId}`;
      const local = JSON.parse(localStorage.getItem(key) || '{}');
      let changed = false;

      Object.entries(modes).forEach(([mode, db]) => {
        const loc = local[mode] || { totalPlayed:0, totalCorrect:0, sessionsCompleted:0, bestSpeedSec:null };
        const merged = { ...loc };
        if ((db.total_played       || 0) > (loc.totalPlayed       || 0)) { merged.totalPlayed       = db.total_played;       changed = true; }
        if ((db.total_correct      || 0) > (loc.totalCorrect      || 0)) { merged.totalCorrect      = db.total_correct;      changed = true; }
        if ((db.sessions_completed || 0) > (loc.sessionsCompleted || 0)) { merged.sessionsCompleted = db.sessions_completed; changed = true; }
        if ((db.perfect_sessions   || 0) > (loc.perfectSessions   || 0)) { merged.perfectSessions   = db.perfect_sessions;   changed = true; }
        if (db.best_speed_sec !== null && (loc.bestSpeedSec === null || db.best_speed_sec < loc.bestSpeedSec)) {
          merged.bestSpeedSec = db.best_speed_sec; changed = true;
        }
        local[mode] = merged;
      });

      if (changed) localStorage.setItem(key, JSON.stringify(local));
    });
  } catch (_) {}
}

// ═══════════════════════════════════════════════════════════════
// drawVoicingCanvas — 코드 운지 캔버스 공통 드로잉
// voicing: chordsLibrary 엔트리 호환 객체
//   { frets, openMute, barre, barreRange, fretNumber, [chordName] }
// ratio: canvas px / BASE_W (예: 1.0, 0.5 등)
// ═══════════════════════════════════════════════════════════════
const VOICING_CANVAS = (() => {
  const STRINGS    = 6;
  const FRETS      = 4;
  const BASE_PAD_L  = 35;
  const BASE_OPEN_W = 60;
  const BASE_FBW    = 240;
  const BASE_FBH    = 192;
  const BASE_PAD_R  = 95;
  const BASE_PAD_T  = 80;
  const BASE_PAD_B  = 80;
  const BASE_W = BASE_PAD_L + BASE_OPEN_W + BASE_FBW + BASE_PAD_R; // 430
  const BASE_H = BASE_PAD_T + BASE_FBH + BASE_PAD_B;               // 352

  function draw(canvas, voicing, chordName, ratio) {
    const w  = Math.round(BASE_W * ratio);
    const ch = Math.round(BASE_H * ratio);
    canvas.width  = w;
    canvas.height = ch;
    const c = canvas.getContext('2d');

    const tl = Math.round((BASE_PAD_L + BASE_OPEN_W) * ratio);
    const tr = Math.round((BASE_PAD_L + BASE_OPEN_W + BASE_FBW) * ratio);
    const tt = Math.round(BASE_PAD_T * ratio);
    const tb = Math.round((BASE_PAD_T + BASE_FBH) * ratio);
    const fw = (tr - tl) / FRETS;
    const sh = (tb - tt) / (STRINGS - 1);
    const ds = Math.round(sh * 0.95);
    const sc = w / BASE_W;

    c.clearRect(0, 0, w, ch);

    // 너트 — r(프렛번호)>=3이면 다이어그램 시작이 0프렛이 아니므로 두꺼운 선 생략 (r=2까지는 너트 표시)
    const nutW  = Math.max(1, Math.round(9 * sc));
    const lineW = Math.max(1, 3 * sc);
    if (((voicing && voicing.fretNumber) || 0) <= 2) {
      c.fillStyle = '#242729';
      c.fillRect(tl - nutW, tt - lineW / 2, nutW, (tb - tt) + lineW);
    }

    // 프렛선
    c.strokeStyle = '#242729';
    c.lineWidth   = Math.max(1, 3 * sc);
    c.lineCap     = 'butt';
    for (let f = 0; f <= FRETS; f++) {
      const x = tl + f * fw;
      c.beginPath(); c.moveTo(x, tt); c.lineTo(x, tb); c.stroke();
    }

    // 줄선
    for (let s = 0; s < STRINGS; s++) {
      const y = tt + s * sh;
      c.beginPath(); c.moveTo(tl, y); c.lineTo(tr, y); c.stroke();
    }

    if (!voicing) return;

    // 프랫 정규화
    const rawFrets       = voicing.frets;
    const displayFretNum = voicing.fretNumber ?? 0;  // r = 슬롯1 프렛
    const isPattern      = voicing.source === 'pattern';
    // 도트 offset — source로만 결정 (패턴·정적 철저 분리)
    //  pattern: 항상 r-1 → 셀 r,r+1,r+2,r+3 = 슬롯1~4 (token r+k → 슬롯 k+1)
    //           r=0 이면 offset=-1, r=1 이면 0 (clamp 금지: clamp 시 dot 밀림)
    //  static : r>=2 → r-2 (입력 그대로 — dot/프렛번호 직접 지정), 그 외 0
    const offset = isPattern
      ? displayFretNum - 1
      : (displayFretNum >= 2 ? displayFretNum - 2 : 0);
    const frets      = offset ? rawFrets.map(f => f === null ? null : (f === 0 ? 0 : f - offset)) : rawFrets;
    const rawBarre   = voicing.barre || {};
    const barre      = offset
      ? Object.fromEntries(Object.keys(rawBarre).map(k => [+k - offset, true]))
      : rawBarre;
    const openMute   = voicing.openMute || rawFrets.map(f => f === null ? 'mute' : null);
    const barreRange = voicing.barreRange;

    // 바레 커버 계산
    const barreCount = {};
    frets.forEach(f => { if (f !== null && f > 0) barreCount[f] = (barreCount[f] || 0) + 1; });
    const coveredByBarre = new Set();
    Object.keys(barreCount).filter(fk => barreCount[+fk] >= 2 && barre[+fk]).forEach(fk => {
      const f    = +fk;
      const idxs = frets.reduce((acc, v, s) => { if (v === f) acc.push(s); return acc; }, []);
      const minS = barreRange ? barreRange.min : Math.min(...idxs);
      const maxS = barreRange ? barreRange.max : Math.max(...idxs);
      for (let s = minS; s <= maxS; s++) coveredByBarre.add(s);
    });

    // 개방/뮤트
    openMute.forEach((v, s) => {
      if (frets[s] !== null && frets[s] > 0) return;
      if (v !== 'mute' && coveredByBarre.has(s)) return;
      const y = tt + s * sh;
      const x = tl - Math.round(BASE_OPEN_W / 2 * sc);
      if (v === 'mute') {
        const half = ds * 0.38;
        c.save();
        c.strokeStyle = '#242729';
        c.lineWidth   = Math.round(ds * 0.18);
        c.lineCap     = 'round';
        c.beginPath(); c.moveTo(x - half, y - half); c.lineTo(x + half, y + half); c.stroke();
        c.beginPath(); c.moveTo(x + half, y - half); c.lineTo(x - half, y + half); c.stroke();
        c.restore();
      } else if (frets[s] === 0) {
        c.save();
        c.strokeStyle = '#242729';
        c.lineWidth   = Math.max(1, ds * 0.15);
        c.beginPath(); c.arc(x, y, ds * 0.45, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
    });

    // 바레
    const barreFrets = [];
    Object.keys(barreCount).filter(fk => barreCount[+fk] >= 2).map(Number).forEach(f => {
      if (!barre[f]) return;
      const idxs = frets.reduce((acc, v, s) => { if (v === f) acc.push(s); return acc; }, []);
      const minS = barreRange ? barreRange.min : Math.min(...idxs);
      const maxS = barreRange ? barreRange.max : Math.max(...idxs);
      if (maxS <= minS) return;
      barreFrets.push(f);
      const cx   = tl + (f - 0.5) * fw;
      const topY = tt + minS * sh;
      const botY = tt + maxS * sh;
      const r    = ds / 2;
      c.save();
      c.fillStyle = '#242729';
      c.beginPath();
      c.arc(cx, topY, r, Math.PI, 0);
      c.lineTo(cx + r, botY);
      c.arc(cx, botY, r, 0, Math.PI);
      c.lineTo(cx - r, topY);
      c.closePath();
      c.fill();
      c.restore();
    });

    // 도트
    frets.forEach((f, s) => {
      if (f === null || f === 0) return;
      if (barre[f] && barreFrets.includes(f)) return;
      const cx = tl + (f - 0.5) * fw;
      const cy = tt + s * sh;
      c.save();
      c.beginPath();
      c.arc(cx, cy, ds / 2, 0, Math.PI * 2);
      c.fillStyle = '#242729';
      c.fill();
      c.restore();
    });

    // 프렛 번호 라벨 — 슬롯2(프랫보드 2번째 프렛) 위치 고정
    //  pattern: 항상 표시 / 값 = max(2, r+1)
    //  static : 입력 그대로 — r>=2일 때만 r 표시
    const showLabel = isPattern ? true : (displayFretNum >= 2);
    if (showLabel) {
      const labelFret = isPattern ? Math.max(2, displayFretNum + 1) : displayFretNum;
      c.save();
      c.font         = `500 ${Math.round(28 * sc)}px "Pretendard", sans-serif`;
      c.fillStyle    = '#666';
      c.textAlign    = 'center';
      c.textBaseline = 'top';
      c.fillText(String(labelFret), tl + 1.5 * fw, tb + Math.round(28 * sc));
      c.restore();
    }

    // 코드명
    if (chordName) {
      const bSize = Math.round(48 * sc);
      const bY    = tt - Math.round(30 * sc);
      c.save();
      c.fillStyle    = '#242729';
      c.font         = `500 ${bSize}px "Pretendard", sans-serif`;
      c.textAlign    = 'left';
      c.textBaseline = 'alphabetic';
      c.fillText(chordName, tl, bY);
      c.restore();
    }
  }

  return { draw, BASE_W, BASE_H };
})();

// ═══════════════════════════════════════════════════════════════
// chordToVoicing — 에디터 모델 코드 → VoicingCanvas voicing 변환
//   에디터 모델: dots=[{s,f,n}] (f=슬롯위치), barre={슬롯:true}, fretNumber=슬롯2 프렛
//   변환: 절대프렛 = 슬롯f + (fretNumber-2), source='static' (입력 그대로)
//   → VoicingCanvas.draw(canvas, chordToVoicing(chord), { chordName, fingerNumMode, ratio })
// ═══════════════════════════════════════════════════════════════
function chordToVoicing(chord) {
  // 사전/에디터에서 가져온 코드는 원본 보이싱 스냅샷을 그대로 보관 → 재계산 없이 그대로 렌더.
  // (컴포넌트 모델(dots+fretNumber)로 되돌리면 pattern 보이싱의 source별 offset을 표현 못 해 dot이 어긋남)
  if (chord.voicing) return chord.voicing;
  const fn   = (chord.fretNumber >= 2) ? chord.fretNumber : 2;
  const base = fn - 2;  // 슬롯 → 절대프렛
  const frets     = [null, null, null, null, null, null];
  const fingering = [null, null, null, null, null, null];
  const om = chord.openMute || [];
  for (let s = 0; s < 6; s++) frets[s] = (om[s] === 'open') ? 0 : null;  // mute/미지정 → null
  (chord.dots || []).forEach(d => {
    frets[d.s]     = d.f + base;
    fingering[d.s] = (typeof d.n === 'number') ? d.n : null;
  });
  const barre = {};
  Object.entries(chord.barre || {}).forEach(([k, v]) => { if (v) barre[Number(k) + base] = true; });
  return {
    // barreRange(바레가 덮는 현 범위)는 프렛과 무관한 현 인덱스라 offset 불필요 — 저장값 그대로 전달.
    // null이면 VoicingCanvas가 바레 프렛에 dot 있는 현으로만 범위 추정 → 바레 위 손가락 있는 코드(F·B 등)에서 어긋남.
    // source(pattern/static)는 VoicingCanvas의 dot 세로 offset을 좌우함 — 누락 시 pattern 코드가 어긋남.
    frets, openMute: chord.openMute, barre, barreRange: chord.barreRange ?? null,
    fretNumber: fn, source: chord.source || 'static', fingering,
  };
}
if (typeof window !== 'undefined') window.chordToVoicing = chordToVoicing;

// ── 폴드/플립 힌지 띠 토글 (개발자 전용) ──
// 기본은 style.css에서 숨김. Ctrl+Shift+H 로 body.hinge-debug 토글(저장 안 함 — 새로고침하면 다시 숨김).
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey && e.shiftKey && (e.key === 'H' || e.key === 'h'))) return;
  e.preventDefault();
  document.body.classList.toggle('hinge-debug');
});

// ── 그리드 시스템 디버그 오버레이 (docs/style-guide.md §5) ──
// 실제 레이아웃엔 미적용, 눈으로 확인만 하는 용도. 'G' 키로 토글.
// 배포본 일반 유저에게 노출 방지 — localhost거나 ?griddebug=1 붙였을 때만 활성화.
(function () {
  const enabled = ['localhost', '127.0.0.1', ''].includes(location.hostname)
    || new URLSearchParams(location.search).get('griddebug') === '1';
  if (!enabled) return;
  let overlay = null;
  function buildOverlay() {
    overlay = document.createElement('div');
    overlay.id = 'grid-overlay-debug';
    document.body.appendChild(overlay);
  }
  function renderOverlay() {
    if (!overlay) return;
    const cols = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--grid-cols'), 10) || 12;
    overlay.innerHTML = '';
    for (let i = 0; i < cols; i++) overlay.appendChild(document.createElement('span'));
  }
  function toggleOverlay() {
    if (!overlay) buildOverlay();
    overlay.classList.toggle('active');
    if (overlay.classList.contains('active')) renderOverlay();
  }
  window.addEventListener('resize', () => { if (overlay && overlay.classList.contains('active')) renderOverlay(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'g' && e.key !== 'G') return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    toggleOverlay();
  });
})();
