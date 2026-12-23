// ═══════════════════════════════════════════════════════════════
// training.js — 훈련소 페이지
// ═══════════════════════════════════════════════════════════════

takeDoor();   // 훈련소에 온 순간 여정 카드의 문은 끝남 — 여기서 들어가는 훈련은 훈련소로 돌아옴

// ── 훈련소 닫기 (홈으로 복귀) ────────────────────────────────
function closeTrainingPage() {
  _playTap();
  const shell = document.querySelector('.app-shell');
  if (shell) {
    shell.classList.add('project-exit');
    setTimeout(() => { location.href = 'home.html?tab=tools'; }, 260);
  } else {
    location.href = 'home.html?tab=tools';
  }
}

// ── 훈련 카드 탭 ────────────────────────────────────────────
function onTrainingCardTap(key) {
  analytics.track('training_card_tapped', { key });
  if (key === 'chord-name') {
    const shell = document.querySelector('.app-shell');
    if (shell) {
      shell.classList.add('project-exit');
      setTimeout(() => { location.href = 'chord-name-quiz.html'; }, 260);
    } else {
      location.href = 'chord-name-quiz.html';
    }
    return;
  }
  if (key === 'scale') {
    const shell = document.querySelector('.app-shell');
    if (shell) {
      shell.classList.add('project-exit');
      setTimeout(() => { location.href = 'scale-training.html'; }, 260);
    } else {
      location.href = 'scale-training.html';
    }
    return;
  }
  if (key === 'chordplay') {
    const shell = document.querySelector('.app-shell');
    if (shell) {
      shell.classList.add('project-exit');
      setTimeout(() => { location.href = 'chordplay.html'; }, 260);
    } else {
      location.href = 'chordplay.html';
    }
    return;
  }
  if (key === 'reharmony') {
    const shell = document.querySelector('.app-shell');
    if (shell) {
      shell.classList.add('project-exit');
      setTimeout(() => { location.href = 'chord-combo.html'; }, 260);
    } else {
      location.href = 'chord-combo.html';
    }
    return;
  }
  console.log('training:', key);
}

// ── 훈련 시간 포맷 ───────────────────────────────────────────
function formatTrainingTime(min) {
  if (!min || min <= 0) return '—';
  if (min < 60) return `${min.toFixed(1)}<span class="stat-unit"> 분</span>`;
  return `${(min / 60).toFixed(1)}<span class="stat-unit"> 시간</span>`;
}

// ── 통계 로드 ────────────────────────────────────────────────
function loadTrainingStats() {
  const stats    = JSON.parse(localStorage.getItem('training_stats') || 'null');
  const streakEl = document.getElementById('stat-streak');
  const timeEl   = document.getElementById('stat-time');
  const totalEl  = document.getElementById('stat-total');

  if (!stats) {
    if (streakEl) streakEl.textContent = '0';
    if (timeEl)   timeEl.textContent   = '—';
    if (totalEl)  totalEl.textContent  = '0';
    return;
  }
  if (streakEl) streakEl.textContent = effectiveStreak(stats);
  if (timeEl)   timeEl.innerHTML     = formatTrainingTime(stats.training_time_min);
  if (totalEl)  totalEl.textContent  = stats.total_completed   ?? 0;
}

// flushTrainingStatsToDB → shared.js의 syncTrainingStatsToDB()로 통합됨

// 훈련 카드 이름 — 마크업의 줄바꿈(<br>)은 두 줄이 필요할 때만 쓴다. 카드가 이름을 한 줄에 담을 만큼 넓으면 한 줄로(한국어만, CSS가 --one으로 처리)
function _fitCardNames() {
  document.querySelectorAll('.training-card-name').forEach(el => {
    el.classList.add('training-card-name--one');
    const card = el.closest('.training-card');
    if (!card) return;
    const cs = getComputedStyle(card);
    const avail = card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (el.scrollWidth > avail) el.classList.remove('training-card-name--one');
  });
}
window.addEventListener('resize', _fitCardNames);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(_fitCardNames);

// ── DOMContentLoaded ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  _fitCardNames();

  // 슬라이드업 진입 애니메이션
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.add('project-enter');

  lucide.createIcons();

  // 뒤로가기(#back-btn)는 #main-content > .top-bar 안에 고정 — 모바일/데스크탑 공용,
  // JS로 옮기지 않음. desktop-topbar는 로고 전용 껍데기(데스크탑만 노출, 절대 안 건드림).

  // 페이지 커버 제거
  const cover = document.getElementById('page-cover');
  if (cover) {
    requestAnimationFrame(() => {
      cover.classList.add('cover-out');
      setTimeout(() => { cover.style.display = 'none'; }, 200);
    });
  }

  // DB→localStorage 복원 후 UI 갱신 (앱 재설치 시 데이터 복구)
  restoreTrainingStatsFromDB().then(() => {
    loadTrainingStats();
    syncTrainingStatsToDB();
  });

  // 퀴즈 레벨 통계 복원
  if (typeof restoreQuizLevelStatsFromDB === 'function') restoreQuizLevelStatsFromDB();

  // 훈련소 진입 이벤트
  const _stats = JSON.parse(localStorage.getItem('training_stats') || 'null');
  analytics.track('training_page_viewed', {
    streak:            effectiveStreak(_stats),
    total_completed:   _stats?.total_completed   ?? 0,
    training_time_min: _stats?.training_time_min ?? 0,
  });

  // 훈련 카드 터치 이벤트 (slop 8px 이내만 탭으로 인정)
  document.querySelectorAll('.training-card:not(.training-card--soon)').forEach(card => {
    let _startX = 0, _startY = 0, _moved = false;

    card.addEventListener('pointerdown', e => {
      _startX = e.clientX;
      _startY = e.clientY;
      _moved  = false;
    });

    card.addEventListener('pointermove', e => {
      if (Math.abs(e.clientX - _startX) > 8 || Math.abs(e.clientY - _startY) > 8) {
        _moved = true;
      }
    });

    card.addEventListener('pointerup', () => {
      if (!_moved) {
        _playTap();
        window.Tutorial?.notify(`trainingcard:${card.dataset.key}`);
        onTrainingCardTap(card.dataset.key);
      }
    });
  });

  // 튜토리얼 진행 중이면 이어받기 — 통계·카드가 다 그려진 뒤라야 대상 위치가 잡힌다
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (typeof Tutorial !== 'undefined') Tutorial.resume();
  }));
});
