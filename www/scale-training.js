// ═══════════════════════════════════════════════════════════════
// scale-training.js — 스케일 훈련 페이지
// ═══════════════════════════════════════════════════════════════

// ── 프리미엄 전역 스위치 (출시 직전 true로 변경) ─────────────
const PREMIUM_ENABLED = false;

// ── 페이지 닫기 (훈련소로 복귀) ─────────────────────────────
function closeScaleTraining() {
  if (isLeavePracticeOpen()) { hideLeavePracticeModal(); return; } // 진입 확인 모달이 떠 있으면 뒤로가기는 모달만 닫음
  _playTap();
  const shell = document.querySelector('.app-shell');
  if (shell) {
    shell.classList.add('project-exit');
    setTimeout(() => { location.href = 'training.html'; }, 260);
  } else {
    location.href = 'training.html';
  }
}

// 카드가 속한 챕터(.scale-item-list#ch-N) — 이벤트 공통 속성 chapter
function _scaleItemChapter(el) {
  const chapterEl = el.closest('.scale-item-list[id^="ch-"]');
  return chapterEl ? parseInt(chapterEl.id.replace('ch-', ''), 10) : 1;
}

// ── 스케일 아이템 탭 ─────────────────────────────────────────
function onScaleItemTap(el) {
  _playTap();
  const key   = el.dataset.key;
  const level = parseInt(el.dataset.level, 10);

  // 프리미엄 카드 + 무료 플랜 → 구독 모달
  if (PREMIUM_ENABLED && el.dataset.premium === '1' && getPlan() === 'free') {
    // openPlanSheet() 내부에서 이미 paywall_viewed를 트래킹하므로 여기서 중복 트래킹하지 않는다.
    openPlanSheet('scale_premium');
    return;
  }

  analytics.track('scale_item_tapped', { scale_key: key, level, chapter: _scaleItemChapter(el) });
  const shell = document.querySelector('.app-shell');
  const url = `scale-level.html?key=${key}&level=${level}`;
  if (shell) {
    shell.classList.add('project-exit');
    setTimeout(() => { location.href = url; }, 260);
  } else {
    location.href = url;
  }
}

// ── 카드 도수 렌더링 (C키 기준, grid 도수에서 계산) ────────────
// grid 도수(1~7, b2~b7 = 음수)를 도수 라벨로 오름차순 표시.
const _CARD_MAJOR_SEMI = [0, 2, 4, 5, 7, 9, 11];  // 도수 1~7 반음 위치

// 도수(음수=플랫) → 루트 기준 반음(0~11)
function _cardDegreeSemitone(degree) {
  const idx  = (Math.abs(degree) - 1) % 7;
  const base = _CARD_MAJOR_SEMI[idx];
  return (base + (degree < 0 ? -1 : 0) + 12) % 12;
}

// 도수 라벨 (scale-level.js degreeLabel과 동일 — 디테일 페이지 표기 그대로).
// scaleKey별 재즈 표기: 얼터드 1 b9 #9 3 #11 b13 b7 등.
function _cardDegreeLabel(degree, scaleKey) {
  if (degree === -5 && scaleKey === 'lydian') return '#4';
  if (scaleKey === 'altered') {
    if (degree === -2) return 'b9';
    if (degree === -3) return '#9';
    if (degree === -5) return '#11';
    if (degree === -6) return 'b13';
  }
  // 프리지안 도미넌트 = 믹솔리디안 b9 b13 과 동일 음정 → 표기도 동일
  if (scaleKey === 'mixolydian-b9b13' || scaleKey === 'phrygian-dominant') {
    if (degree === -2) return 'b9';
    if (degree === 4)  return '11';
    if (degree === -6) return 'b13';
  }
  if (scaleKey === 'mixolydian-b13') {
    if (degree === 2)  return '9';
    if (degree === 4)  return '11';
    if (degree === -6) return 'b13';
  }
  if (scaleKey === 'lydian-dominant') {
    if (degree === 2)  return '9';
    if (degree === -5) return '#11';
    if (degree === 6)  return '13';
  }
  if (scaleKey === 'locrian-sharp2') {
    if (degree === 2)  return '9';
    if (degree === 4)  return '11';
    if (degree === -6) return 'b13';
  }
  if (scaleKey === 'locrian-sharp6') {
    if (degree === -2) return 'b9';
    if (degree === 4)  return '11';
    if (degree === 6)  return '13';
  }
  return degree < 0 ? 'b' + (-degree) : '' + degree;
}

// Ch.2 세컨더리 도미넌트 카드: 로마자 코드 진행 (세컨더리 도미넌트 → 해결 코드)
const SECONDARY_CARD_ROMAN = {
  'secondary-iv':  ['I7',   'IVM7'],
  'secondary-v':   ['II7',  'V7'],
  'secondary-ii':  ['III7', 'VIm7'],
  'secondary-vi':  ['VI7',  'IIm7'],
  'secondary-iii': ['VII7', 'IIIm7'],
};

function renderScaleCardNotes() {
  document.querySelectorAll('.scale-card-notes').forEach(slot => {
    const card = slot.closest('.scale-item-card');
    if (!card) return;

    // Ch.2: 로마자 코드 진행 표기
    const roman = SECONDARY_CARD_ROMAN[card.dataset.key];
    if (roman) {
      const [from, to] = roman;
      slot.innerHTML =
        `<span class="scale-card-note">${from}</span>` +
        `<span class="scale-card-note scale-card-note--arrow">→</span>` +
        `<span class="scale-card-note">${to}</span>`;
      return;
    }

    const blocks = ScaleData.getBlocks(card.dataset.key);
    if (!blocks.length) return;

    // 모든 폼에서 도수 수집 → 반음 위치별 대표 도수 1개
    const seen = new Map();  // semitone → degree
    blocks.forEach(b => {
      ScaleData.parseGrid(b.grid).notes.forEach(n => {
        const semi = _cardDegreeSemitone(n.degree);
        if (!seen.has(semi)) seen.set(semi, n.degree);
      });
    });

    const scaleKey = card.dataset.key;
    const ordered = [...seen.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]);
    slot.innerHTML = ordered
      .map(d => `<span class="scale-card-note">${_cardDegreeLabel(d, scaleKey)}</span>`)
      .join('');
  });
}

// ── 연습하기 버튼 → 피크 5개 소모 후 레벨 진입 (pop 사운드) ──────
// 소모 성공 직후 sessionStorage 언락을 저장하고 이동 — 이동이 실패해 다시 눌러도 언락이 있으면 재차감 안 함.
// scale-level은 이 언락이 없으면 이 페이지로 되돌려보냄(연습하기 우회 진입 차단), 뒤로가기로 나가면 해제됨.
const SCALE_PRACTICE_PEAK_COST = 5;
const PEAK_CONFIRM_MIN_COST = 4; // 이 소모량 이상이면 진입 전 확인 모달(오탭 방지)
let _practiceEntering = false; // 소모 처리 중 연타로 이중 차감되는 것 방지
function onScalePracticeTap(btn) {
  _playConfirmSfx();
  const card = btn.closest('.scale-item-card');
  if (!card) return;
  let unlocked = false;
  try { unlocked = sessionStorage.getItem(`scale_unlock_${card.dataset.key}_${parseInt(card.dataset.level, 10)}`) === '1'; } catch (e) {}
  // 확인 생략: Pro(소모 없음) / 이미 소모해 언락된 상태 / 잔액 부족이 확실할 때(바로 충전 모달로)
  const skip = unlocked || getPlan() === 'pro'
    || (_peakState.loaded && !_peakBadgeLoading && _peakState.balance < SCALE_PRACTICE_PEAK_COST);   // 다시 받는 중이면 옛 숫자로 부족 판정하지 않음
  if (skip || SCALE_PRACTICE_PEAK_COST < PEAK_CONFIRM_MIN_COST) { _enterScalePractice(btn); return; }
  showLeavePracticeModal(() => _enterScalePractice(btn), {
    title: '연습을 시작할까요?',
    desc: `<span class="peak-confirm-body"><img src="image/peak.svg" alt="피크"><span class="peak-confirm-count">-${SCALE_PRACTICE_PEAK_COST}</span></span>`,
    stopText: '취소',
    continueText: '시작하기',
    confirmOnPrimary: true,
    sfx: null, // 버튼 탭 사운드가 이미 났음
  });
}
async function _enterScalePractice(btn) {
  if (_practiceEntering) return;
  const card  = btn.closest('.scale-item-card');
  if (!card) return;
  const key   = card.dataset.key;
  const level = parseInt(card.dataset.level, 10);

  const unlockKey = `scale_unlock_${key}_${level}`;
  let unlocked = false;
  try { unlocked = sessionStorage.getItem(unlockKey) === '1'; } catch (e) {}
  if (!unlocked) {
    _practiceEntering = true;
    let ok = false;
    try { ok = await consumePeak(SCALE_PRACTICE_PEAK_COST, 'scale'); } finally { _practiceEntering = false; }
    if (!ok) return; // 피크 부족 — consumePeak이 충전 모달을 띄움
    try { sessionStorage.setItem(unlockKey, '1'); } catch (e) {}
  }

  // 복귀 시 이 위치(챕터+레벨)로 되돌아오도록 저장
  const chapterEl = card.closest('.scale-item-list[id^="ch-"]');
  const chapter = chapterEl ? parseInt(chapterEl.id.replace('ch-', ''), 10) : 1;
  try {
    sessionStorage.setItem('scaleReturnState', JSON.stringify({ chapter, level }));
  } catch (e) {}

  analytics.track('scale_item_tapped', { scale_key: key, level, chapter });
  const shell = document.querySelector('.app-shell');
  const url = `scale-level.html?key=${key}&level=${level}`;
  if (shell) {
    shell.classList.add('project-exit');
    setTimeout(() => { location.href = url; }, 260);
  } else {
    location.href = url;
  }
}

// ── 챕터 전환: 선택 챕터의 캐러셀만 표시 + 점 활성 + 헤더 글자 교체. 선택된 캐러셀 반환 ──
function _showChapter(n) {
  document.querySelectorAll('.st-dot').forEach(dot => {
    dot.classList.toggle('active', parseInt(dot.dataset.chapter, 10) === n);
  });
  document.querySelectorAll('.scale-item-list[id^="ch-"]').forEach(list => {
    list.classList.toggle('scale-item-list--hidden', list.id !== `ch-${n}`);
  });
  const list = document.getElementById(`ch-${n}`);
  if (list) {
    document.querySelector('.scale-chapter-num').textContent = `Ch. ${n}`;
    document.querySelector('.scale-chapter-name').textContent = list.dataset.subtitle;
  }
  return list;
}

// ── 챕터 탭: 클릭한 챕터만 표시, 나머지는 완전히 숨김 ───────────
function onChapterTabTap(el) {
  _playTap();
  const list = _showChapter(parseInt(el.dataset.chapter, 10));

  document.querySelector('.cd-main').scrollTo({ top: 0, behavior: 'auto' });

  // 선택 챕터의 캐러셀: 중앙 카드 pop-in (통통 튀는 이징)
  if (list) {
    list.scrollLeft = 0;
    _updateCarouselScale(list);
    const first = list.querySelector('.scale-item-card');
    if (first) {
      first.classList.remove('scale-item-card--popin');
      void first.offsetWidth;   // 리플로우 강제 → 애니메이션 재시작
      first.classList.add('scale-item-card--popin');
      // 애니메이션 fill(both)이 inline transform을 덮어써 원근감 축소가 안 먹히는 문제 방지
      first.addEventListener('animationend', () => {
        first.classList.remove('scale-item-card--popin');
        _updateCarouselScale(list);
      }, { once: true });
    }
  }
}

// ── 캐러셀 원근감: 스냅 기준점(캐러셀 중앙)에서 멀어질수록 카드 축소 ─────
const CAROUSEL_MIN_SCALE   = 0.88;

// CSS scroll-snap-align:center — 카드 중앙이 캐러셀 중앙에 오는 것이 정렬 기준점
// (첫/마지막 카드는 ::before/::after 스페이서가 이 위치에 놓음)
function _snapAnchor(list) {
  const r = list.getBoundingClientRect();
  return r.left + r.width / 2;
}

function _updateCarouselScale(list) {
  const anchor = _snapAnchor(list);
  const first = list.querySelector('.scale-item-card');
  if (!first) return;
  const pitch = first.offsetWidth + (parseFloat(getComputedStyle(list).columnGap) || 0);  // 카드 1장 간격
  let closestCard = null, closestDist = Infinity;
  list.querySelectorAll('.scale-item-card').forEach(card => {
    const rect = card.getBoundingClientRect();
    const dist = Math.abs(rect.left + rect.width / 2 - anchor) / pitch;  // 중앙 0, 바로 옆 카드 1
    const scale = Math.max(CAROUSEL_MIN_SCALE, 1 - dist * (1 - CAROUSEL_MIN_SCALE));
    card.style.transform = `scale(${scale})`;
    card.classList.remove('scale-item-card--selected');
    if (dist < closestDist) { closestDist = dist; closestCard = card; }
  });
  if (closestCard) closestCard.classList.add('scale-item-card--selected');
}

// 해당 카드를 캐러셀 중앙(스냅 기준점)에 맞추는 스크롤 위치 계산
// (카드 transform:scale은 중심 기준이라 getBoundingClientRect 중심값이 안 바뀜)
function _centerScrollLeft(list, card) {
  const lr = list.getBoundingClientRect(), cr = card.getBoundingClientRect();
  return list.scrollLeft + (cr.left + cr.width / 2) - (lr.left + lr.width / 2);
}

// 현재 스크롤 위치에서 가장 가까운 카드로 스냅
function _snapToNearest(list) {
  let best = null, bestDist = Infinity;
  list.querySelectorAll('.scale-item-card').forEach(card => {
    const d = Math.abs(_centerScrollLeft(list, card) - list.scrollLeft);
    if (d < bestDist) { bestDist = d; best = card; }
  });
  if (best) list.scrollTo({ left: _centerScrollLeft(list, best), behavior: 'smooth' });
}

// 마우스 드래그 스크롤(데스크탑) — 터치는 브라우저 기본 스크롤이 처리
function _initCarouselDrag(list) {
  let dragging = false, moved = false, startX = 0, startLeft = 0, savedSnap = '';
  let suppressClickUntil = 0;

  list.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragging = true; moved = false;
    startX = e.clientX;
    startLeft = list.scrollLeft;
  });

  list.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerType !== 'mouse') return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 3) {
      moved = true;
      savedSnap = list.style.scrollSnapType;
      list.style.scrollSnapType = 'none';   // 드래그 중엔 스냅이 방해되므로 해제
      list.classList.add('carousel--dragging');
      try { list.setPointerCapture(e.pointerId); } catch (_) {}
    }
    if (moved) {
      list.scrollLeft = startLeft - dx;
      e.preventDefault();
    }
  });

  const _endDrag = (e) => {
    if (!dragging || e.pointerType !== 'mouse') return;
    dragging = false;
    if (!moved) return;
    list.classList.remove('carousel--dragging');
    suppressClickUntil = performance.now() + 80;  // 드래그 끝의 click이 카드 진입시키는 것 방지
    _snapToNearest(list);
    // 스냅 애니메이션이 끝난 뒤 원래 scroll-snap 복구(중간에 되돌리면 위치가 튄다)
    setTimeout(() => { list.style.scrollSnapType = savedSnap; }, 350);
  };
  list.addEventListener('pointerup', _endDrag);
  list.addEventListener('pointercancel', _endDrag);

  list.addEventListener('click', (ce) => {
    if (performance.now() < suppressClickUntil) { ce.stopPropagation(); ce.preventDefault(); }
  }, { capture: true });
}

function initCarousels() {
  document.querySelectorAll('.scale-item-list').forEach(list => {
    list.scrollLeft = 0;
    _updateCarouselScale(list);
    list.addEventListener('scroll', () => _updateCarouselScale(list), { passive: true });
    _initCarouselDrag(list);
  });
}

// ── 복귀 시 마지막 진입 위치(챕터+레벨) 복원 ──────────────────
// 딥링크(?key=…[&level=…], 푸시 알림·scale-level 직접 진입 되돌림)가 있으면 그 카드가 우선 — 키는 카드마다 유일
function _deepLinkPosition() {
  const params = new URLSearchParams(location.search);
  const key = params.get('key');
  if (!key) return null;
  const card = document.querySelector(`.scale-item-card[data-key="${CSS.escape(key)}"]`);
  const list = card && card.closest('.scale-item-list[id^="ch-"]');
  if (!list) return null;
  return { chapter: parseInt(list.id.replace('ch-', ''), 10), level: parseInt(card.dataset.level, 10) };
}

function restoreLastPosition() {
  let st = _deepLinkPosition();
  if (!st) {
    try { st = JSON.parse(sessionStorage.getItem('scaleReturnState')); } catch (e) {}
  }
  if (!st || !st.chapter) return;
  const list = _showChapter(st.chapter);
  if (list) {
    const card = list.querySelector(`.scale-item-card[data-level="${st.level}"]`);
    if (card) {
      // 해당 레벨 카드를 스냅 기준점(캐러셀 중앙)에 맞춤
      list.scrollLeft = _centerScrollLeft(list, card);
    }
    _updateCarouselScale(list);
  }
}

// ── DOMContentLoaded ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

  // 슬라이드업 진입 애니메이션
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-enter');

  // 연습하기 버튼 피크 뱃지(style.css .cd-btn--peak, .scale-card-practice-btn): 소모량 주입, Pro는 숨김
  document.documentElement.style.setProperty('--cd-btn-peak-cost', SCALE_PRACTICE_PEAK_COST);
  if (getPlan() === 'pro') document.documentElement.classList.add('peak-free');

  // 뒤로가기+피크바는 #main-content > .top-bar 안에 고정 — 모바일/데스크탑 공용, JS 이동 없음.

  lucide.createIcons();

  // 페이지 커버 제거
  const cover = document.getElementById('page-cover');
  if (cover) {
    requestAnimationFrame(() => {
      cover.classList.add('cover-out');
      setTimeout(() => { cover.style.display = 'none'; }, 200);
    });
  }

  renderScaleCardNotes();
  initCarousels();
  restoreLastPosition();

  analytics.track('scale_training_viewed', {});

  // 튜토리얼 진입 팝업 — 2026-09-08 방식 변경으로 잠정 비활성화(코드는 보존, 삭제 안 함)
  /*
  // 페이지 진입 애니메이션(.project-enter, style.css:460, 0.36s) 끝날 때까지 터치 막고,
  // 끝나면 튜토리얼 진입 팝업 표시 — chord-name-quiz.js startLevel()과 동일 패턴
  if (shell) shell.style.pointerEvents = 'none';
  setTimeout(() => {
    if (shell) shell.style.pointerEvents = '';
    const ov = document.getElementById('tutorial-entry-overlay');
    if (!ov) return;
    ov.classList.remove('hidden'); // 지금은 항상 표시(최초방문 판별은 나중에)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      ov.querySelector('.cd-modal')?.classList.add('cd-modal--in');
    }));
  }, 360);
  */
});

// 튜토리얼 진입 팝업 닫기 — cd-modal--in도 같이 떼서 다음에 다시 뜰 때 등장 애니메이션 재생되게 함
function closeTutorialEntryModal() {
  const ov = document.getElementById('tutorial-entry-overlay');
  if (!ov) return;
  ov.classList.add('hidden');
  ov.querySelector('.cd-modal')?.classList.remove('cd-modal--in');
}
