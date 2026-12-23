// 영어 사전 — 공통(shared.js): 버튼, 피크, 플랜·결제, 퀘스트, 레벨·스케일 이름, 페르소나
// 용어 기준: docs/glossary.md. 열쇠는 화면에 나타나는 한국어 원문 그대로.
(() => {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pl = (n, one, many) => n + ' ' + (Number(n) === 1 ? one : (many || one + 's'));

  I18N.add('en', {
    exact: {
      // ── 공통 버튼 ──
      '확인': 'OK',
      '취소': 'Cancel',
      '저장': 'Save',
      '삭제': 'Delete',
      '닫기': 'Close',
      '다음': 'Next',
      '이전': 'Back',
      '완료': 'Done',
      '건너뛰기': 'Skip',
      '넘어가기': 'Skip',
      '시작하기': 'Start',
      '나중에 할래요': 'Maybe later',
      '나중에 할게요': 'Maybe later',
      '받기': 'Claim',
      '수령': 'Claim',
      '복사': 'Copy',
      '만들기': 'Create',
      '가져오기': 'Import',
      '불러오기': 'Import',
      '업그레이드': 'Upgrade',
      '재생': 'Play',
      '정지': 'Stop',
      '뒤로가기': 'Back',
      '새로고침': 'Refresh',
      '돌아가기': 'Back',
      '초기화': 'Reset',
      '보기': 'View',
      '없음': 'None',

      // ── 네트워크·업데이트 ──
      '인터넷 연결 없음': 'No internet connection',
      '네트워크 연결을 확인해주세요': 'Please check your network connection',
      '새로운 버전이 출시되었습니다.': 'A new version is available.',
      '계속 사용하려면 최신 버전으로 업데이트해 주세요.': 'Please update to the latest version to continue.',
      '업데이트 하기': 'Update',

      // ── 피크 ──
      '피크 무제한': 'Unlimited Picks',
      '피크가 가득 찼어요': 'Your Picks are full',
      '완전충전까지': 'Full in',
      '계속 열기': 'Open another',
      '1개 열기': 'Open 1',
      '5개 열기': 'Open 5',
      '바로 사용하기': 'Use now',
      '연습을 그만두시겠어요?': 'Stop practicing?',
      '지금 나가면 다시 연습할 때': "If you leave now, you'll need",
      '피크를 사용해야 해요.': 'Picks to practice again.',
      '지금 나가면 다시 연습할 때 피크를 사용해야 해요.': "If you leave now, you'll need Picks to practice again.",
      '지금 나가면 연습이 종료돼요.': 'If you leave now, practice will end.',
      '그만할래요': 'Leave',
      '계속할래요': 'Keep going',
      '피크가 부족해요': 'Not enough Picks',
      'Pro 플랜이면 피크 걱정 없이': 'With Pro, practice as much as you like',
      '무제한으로 연습할 수 있어요!': 'without worrying about Picks!',
      '충전하기': 'Refill',
      'Pro 플랜 보기': 'See Pro plan',
      '광고를 끝까지 봐야 충전돼요': 'Watch the full ad to get your refill',
      '충전에 실패했어요. 다시 시도해주세요.': 'Refill failed. Please try again.',
      '광고 보상으로 충전됐어요!': 'Refilled with your ad reward!',
      '광고 시청은 Android 앱에서만 가능합니다. Google Play에서 Chorditor를 다운로드하세요.':
        'Ads are only available in the Android app.\nDownload Chorditor on Google Play.',

      // ── 출석 상자 ──
      '출석 완료!': 'Checked in!',
      '상자 열기': 'Open box',
      '피크 보충하기': 'Refill picks',
      '추가 구매': 'Buy more',
      '상자 구매': 'Buy Pick Boxes',
      '구매 후 상자를 하나라도 열면 환불할 수 없어요.': 'No refunds once you open any box after buying.',
      // 피크상자 구매 페이지·상자 열기 모달·피크부족 모달·구매 안내(2026-11-26)
      '광고 보기': 'Watch ad',
      '상자를 열어서 피크를 보충하세요!': 'Open boxes to refill your Picks!',
      '하나 빼기': 'One less',
      '하나 더하기': 'One more',
      '피크상자 구매': 'Buy Pick Boxes',
      'Pro 플랜으로': 'Grow your skills',
      '실력을 성장시키세요!': 'with the Pro plan!',
      '피크·시간 제한 없이 마음껏 연습': 'Practice freely, no Pick or time limits',
      '코디터의 모든 기능을 자유롭게': 'Use every Chorditor feature',
      '플랜 보기': 'See plans',
      '피크상자 구매는 앱에서 할 수 있어요': 'Pick Boxes can be bought in the app',
      '로그인 후 구매할 수 있어요': 'Log in to buy',
      '결제를 준비하고 있어요. 잠시 후 다시 시도해 주세요': 'Getting payment ready. Please try again in a moment',
      '아직 준비 중인 상품이에요': "This item isn't available yet",
      '결제가 완료됐어요. 상자가 들어오면 바로 알려드릴게요': "Payment complete. We'll let you know as soon as your boxes arrive",
      '결제 중 문제가 생겼어요. 다시 시도해 주세요': 'Something went wrong with the payment. Please try again',
      '상자를 눌러 여세요': 'Tap the box to open it',
      "1.5.2 버그픽스 보상": "1.5.2 Bug Fix Reward",
      "여정 진행 중 모든 정답을 맞춘 상태에서 다른 부분을 추가로 잘못 클릭했을 때, 오답처리 후 더 이상 진행할 수 없던 문제를 수정하였습니다.":
        "Fixed an issue in the Guitar Roadmap where tapping an extra wrong spot after getting every answer right marked it wrong and you couldn't continue.",
      "보상받기": "Claim Reward",
      '1.3.0 업데이트 감사 이벤트': '1.3.0 Update Thank-You Event',
      '기존 유저 분들에 대한 감사의 마음으로': 'To thank our early players,',
      '피크상자 보상을 드립니다!': 'here are some Pick Boxes!',
      '기존 유저 분들에 대한 감사의 마음으로 피크상자 보상을 드립니다!': 'To thank our early players,\nhere are some Pick Boxes!',

      // ── 플랜·결제 ──
      '현재 플랜': 'Current plan',
      '구독하기': 'Subscribe',
      '앱에서 구독': 'Subscribe in the app',
      '구독은 Android 앱에서 가능합니다. Google Play에서 Chorditor를 다운로드하세요.':
        'Subscriptions are available in the Android app.\nDownload Chorditor on Google Play.',
      'Pro 플랜으로 업그레이드': 'Upgrade to Pro',
      '매일 피크 제한없이': 'Unlimited Picks,',
      '사용해보세요!': 'every single day!',
      '피크 사용량 무제한': 'Unlimited Picks',
      '코드 이미지 고급 설정 개방': 'Advanced chord image settings',
      '노트 무제한, 편리한 저장 기능': 'Unlimited Songs and easy saving',
      '여정 대기 시간 없이 바로 학습': 'No waiting on your Guitar Roadmap',
      '승급 시험 재도전 무제한': 'Unlimited Level-Up Test retries',
      '플랜 정보': 'Plans',
      'Pro 연간': 'Pro Yearly',
      'Pro 월간': 'Pro Monthly',
      '약 5,000원/월': '~₩5,000/mo',
      '28% 할인': '28% off',
      '/년': '/yr',
      '/월': '/mo',
      '결제 도움말': 'Billing help',
      '구매 복원': 'Restore purchases',
      '개인정보 처리방침': 'Privacy Policy',
      '이용약관': 'Terms of Service',
      '구독은 Google Play에서 언제든지 취소할 수 있습니다.': 'You can cancel anytime on Google Play.',
      '구독은 결제일 기준 결제 주기(월간 또는 연간)에 따라 자동으로 갱신되며, 갱신 24시간 전까지 언제든 해지할 수 있습니다. 해지는 Google Play 스토어 > 구독 메뉴에서 가능합니다.':
        'Subscriptions renew automatically each billing cycle (monthly or yearly) from your payment date. You can cancel anytime up to 24 hours before renewal, under Google Play Store > Subscriptions.',
      '결제는 어떤 계정으로 청구되나요?': 'Which account gets charged?',
      // 미번역 보충(2026-11-26 UI 점검)
      "구독 결제는 구매 확인 시 Apple ID 계정으로 청구되며, 현재 구독 기간이 끝나기 최소 24시간 전에 해지하지 않으면 같은 기간으로 자동 갱신됩니다. 구독 관리와 해지는 구매 후 설정 > Apple ID(내 이름) > 구독에서 언제든 할 수 있습니다.": "Payment is charged to your Apple ID at confirmation of purchase. Your subscription renews automatically for the same period unless canceled at least 24 hours before the current period ends. You can manage or cancel anytime after purchase in Settings > Apple ID (your name) > Subscriptions.",
      "App Store에 로그인된 Apple ID로 결제됩니다.": "Payments go to the Apple ID signed in to the App Store.",
      "설정 → 상단의 내 이름 → 구독에서 Chorditor를 선택해 취소할 수 있습니다.": "Go to Settings → your name at the top → Subscriptions, choose Chorditor and cancel.",
      "reportaproblem.apple.com에서 Apple에 환불을 요청할 수 있습니다.": "You can request a refund from Apple at reportaproblem.apple.com.",
      "앱 계정과 Apple ID가 다르면?": "What if my app account and Apple ID don't match?",
      "구독은 결제한 Apple ID에 묶여서, 다른 Apple ID로는 구독을 관리할 수 없습니다.": "Subscriptions are tied to the Apple ID that paid, so you can't manage them from a different Apple ID.",
      "구독은 설정 > Apple ID > 구독에서 언제든지 취소할 수 있습니다.": "You can cancel anytime in Settings > Apple ID > Subscriptions.",
      "연간으로 변경": "Switch to yearly",
      '플레이스토어에서 앱을 다운받은 계정으로 결제됩니다.': 'The account you used to download the app from the Play Store.',
      '구독 취소는 어떻게 하나요?': 'How do I cancel my subscription?',
      '플레이스토어 → 내 프로필 → 결제 및 정기 결제 → 정기 결제에서 취소할 수 있습니다.':
        'Go to Play Store → your profile → Payments & subscriptions → Subscriptions.',
      '환불은 어떻게 받나요?': 'How do I get a refund?',
      '플레이스토어 웹사이트 → 내 프로필 → 결제 및 정기 결제 → 예산 및 내역에서 환불 신청 가능합니다.':
        'On the Play Store website, go to your profile → Payments & subscriptions → Budget & history to request one.',
      '앱 계정과 Play Store 계정이 다르면?': 'What if my app account and Play Store account are different?',
      '플레이스토어 계정의 결제 정보를 사용하게 되어 구독 관리가 어려워질 수 있습니다.':
        'Billing uses your Play Store account, which can make your subscription harder to manage.',
      '구독했는데 앱에서 Free로 표시되면?': 'I subscribed, but the app still says Free.',
      '플랜 설명창 하단의 "구매 복원" 버튼을 눌러주세요.': 'Tap "Restore purchases" at the bottom of the plan screen.',
      'Pro 이용 기간이 끝났어요': 'Your Pro access has ended',
      '프로모션으로 받은 Pro 혜택이 종료됐어요. 계속 이용하시려면 업그레이드해주세요.':
        'Your promotional Pro benefits have ended. Upgrade to keep them.',
      '결제 초기화 중입니다. 잠시 후 다시 시도해주세요.': 'Billing is still starting up. Please try again in a moment.',
      '상품 정보를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.': "Couldn't load product info. Please try again in a moment.",
      '결제 중 오류가 발생했습니다. 다시 시도해주세요.': 'Something went wrong with the payment. Please try again.',
      '인앱 결제를 사용할 수 없는 환경입니다.': "In-app purchases aren't available here.",
      '구매 내역을 복원했습니다.': 'Purchases restored.',
      'GoogleAuth 플러그인을 찾을 수 없습니다.': 'Google sign-in is unavailable.',
      'ID 토큰을 받지 못했습니다.': "Couldn't complete Google sign-in.",
      'Supabase 인증 실패': 'Sign-in failed',

      // ── 공유 ──
      'Chorditor로 코드 진행을 만들고 연습해보세요!': 'Build and practice chord progressions with Chorditor!',
      '링크 복사됨!': 'Link copied!',
      '현재 노트의 앱 링크를 복사했어요!': 'Copied the app link to this song!',
      '공유 창을 열지 못해 링크를 복사했어요.': 'Could not open the share menu, so we copied the link.',
      'Chorditor 알림': 'Chorditor notifications',

      // ── 퀘스트 ──
      '퍼펙트 정답 3회 마다': 'Every 3 perfect runs',
      '누적 출석': 'Total check-ins',
      '코드 이미지 저장': 'Save chord images',
      '노트 생성': 'Create Songs',
      '노트 공유': 'Share Songs',
      '누적 훈련시간': 'Total practice time',
      '친구 초대': 'Invite friends',
      '코드 맞추기': 'Chord Quiz',
      '코드 맞추기 레벨': 'Chord Quiz level',
      '스케일훈련': 'Scale Blocks',
      '스케일 훈련': 'Scale Blocks',
      '스케일 레벨': 'Scale Blocks level',
      '코드 진행 리스트': 'Chord Loops',
      '코드 진행': 'Chord Loops',
      '주법 리듬 훈련': 'Strumming Patterns',
      '주법 훈련': 'Strumming',
      '리하모니 화성학': 'Reharm Quiz',
      '일일 출석': 'Daily check-in',
      '훈련 10분당': 'Every 10 min of practice',
      '코드 진행 재생': 'Play a Chord Loop',
      '코드반주 훈련': 'Chord Accompaniment',
      '코드반주': 'Accompaniment',
      '점진 가속': 'Speed Ramp',
      '코드반주 훈련 (4사이클 완주)': 'Chord Accompaniment (4 full cycles)',
      '진행': 'Progression',   // 진행 이름 끝("1564 진행")
      '코드 맞추기 완료': 'Finish a Chord Quiz',
      '스케일 훈련 완료': 'Finish Scale Blocks',
      '리하모니 화성학 완료': 'Finish a Reharm Quiz',

      // ── 코드 맞추기 레벨 이름 ──
      '필수 코드': 'Essential Chords',
      '하이코드 입문': 'Intro to Barre Chords',
      '코드 꾸미기': 'Chord Embellishments',
      '필수 분수코드': 'Essential Slash Chords',
      '필수 7th코드': 'Essential 7th Chords',
      '프렛의 확장': 'Up the Fretboard',
      '기능성 & 오픈코드': 'Functional & Open Chords',
      '7th 코드 정복하기': 'Mastering 7th Chords',
      '쉘 보이싱 & 드롭 보이싱': 'Shell & Drop Voicings',
      '텐션코드': 'Extended Chords',
      '하이브리드 코드': 'Hybrid Chords',
      '브론즈 챌린지': 'Bronze Challenge',
      '실버 챌린지': 'Silver Challenge',
      '골드 챌린지': 'Gold Challenge',

      // ── 리하모니 화성학 장 이름 ──
      '패밀리코드': 'Diatonic Chords',
      '패밀리코드의 대리코드': 'Diatonic Substitutions',
      '세컨더리 도미넌트': 'Secondary Dominants',
      '도미넌트의 대리코드': 'Dominant Substitutions',
      '텐션코드 1': 'Extended Chords 1',
      '마이너 패밀리코드': 'Minor Diatonic Chords',
      '모달 인터체인지': 'Modal Interchange',

      // ── 스케일 이름 ──
      '메이저 스케일': 'Major Scale',
      '메이저 펜타토닉 스케일': 'Major Pentatonic Scale',
      '메이저 블루스 스케일': 'Major Blues Scale',
      '마이너 펜타토닉 스케일': 'Minor Pentatonic Scale',
      '마이너 블루스 스케일': 'Minor Blues Scale',
      '내추럴 마이너 스케일': 'Natural Minor Scale',
      '하모닉 마이너 스케일': 'Harmonic Minor Scale',
      '멜로딕 마이너 스케일': 'Melodic Minor Scale',
      '2도 세컨더리 도미넌트': 'Secondary Dominant of ii',
      '3도 세컨더리 도미넌트': 'Secondary Dominant of iii',
      '4도 세컨더리 도미넌트': 'Secondary Dominant of IV',
      '5도 세컨더리 도미넌트': 'Secondary Dominant of V',
      '6도 세컨더리 도미넌트': 'Secondary Dominant of vi',
      '아이오니안 스케일': 'Ionian Scale',
      '도리안 스케일': 'Dorian Scale',
      '프리지안 스케일': 'Phrygian Scale',
      '리디안 스케일': 'Lydian Scale',
      '믹솔리디안 스케일': 'Mixolydian Scale',
      '에올리안 스케일': 'Aeolian Scale',
      '로크리안 스케일': 'Locrian Scale',
      '프리지안 도미넌트 스케일': 'Phrygian Dominant Scale',
      '믹솔리디안 b9 b13 스케일': 'Mixolydian b9 b13 Scale',
      '믹솔리디안 9 b13 스케일': 'Mixolydian 9 b13 Scale',
      '얼터드 스케일': 'Altered Scale',
      '리디안 도미넌트 스케일': 'Lydian Dominant Scale',
      '로크리안 내추럴6 스케일': 'Locrian Natural 6 Scale',
      '로크리안 내추럴2 스케일': 'Locrian Natural 2 Scale',

      // ── 페르소나 ──
      '언박싱 1일차': 'Day 1 Newbie',
      '굳은살 비기너': 'Callus Builder',
      '악보의존자': 'Tab Player',
      '악보 의존자': 'Tab Player',
      '방구석 기타마스터': 'Bedroom Shredder',
      '기타마스터': 'Guitar Master',
      '지금 단계에서 다루는 문제들의 난이도가 낮아져요.': 'Your questions will get easier.',
      '내려가면 다시 승급시험을 통과해야 올라올 수 있어요.': "To move back up, you'll need to pass the Level-Up Test again.",
      '지금 단계에서 다루는 문제들의 난이도가 낮아져요. 내려가면 다시 승급시험을 통과해야 올라올 수 있어요.':
        "Your questions will get easier.\nTo move back up, you'll need to pass the Level-Up Test again.",
      '내려가기': 'Move down',
    },

    scoped: [
      // 상자 개수 'N개'(상자 열기 모달 수량, 구매 페이지 상자 라벨) — 이 두 자리에서만. 전역 패턴으로 두면 'N개'가 낀 문장(출석 안내 등)의 문장 단위 번역이 깨질 수 있음
      ['.peakshop-label, #peakbox-qty', Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [i + '개', String(i)]))],
      ['.plan-card-badge', { '추천': 'Best value' }],
    ],

    patterns: [
      // 날짜(toLocaleDateString('ko-KR'))
      [/^(\d{4})년 (\d{1,2})월 (\d{1,2})일$/, m => MON[m[2] - 1] + ' ' + m[3] + ', ' + m[1]],
      [/^(\d{1,2})월 (\d{1,2})일$/, m => MON[m[1] - 1] + ' ' + m[2]],

      // 피크
      [/^피크상자 (\d+)개 남음$/, m => pl(m[1], 'Pick Box', 'Pick Boxes') + ' left'],
      [/^(\d+)개 남음$/, '{1} left'],
      [/^\+(\d+) 피크$/, m => '+' + pl(m[1], 'Pick')],
      [/^\+(\d+) 상자$/, m => '+' + pl(m[1], 'Box', 'Boxes')],

      // 플랜
      [/^약 (.+)\/월$/, '~{1}/mo'],
      [/^(\d+)% 할인$/, '{1}% off'],
      [/^Pro 이용 기간이 (\d+)일 남았어요$/, m => 'Your Pro access ends in ' + pl(m[1], 'day')],
      [/^Pro 혜택이 (\d+)일 뒤 종료돼요\. 계속 이용하시려면 업그레이드해주세요\.$/,
        m => 'Your Pro benefits end in ' + pl(m[1], 'day') + '. Upgrade to keep them.'],
      [/^프로모션 코드로 받은 Pro 플랜입니다\. (.+)까지 이용할 수 있으며, 자동 결제나 갱신은 되지 않습니다\.$/,
        "This Pro plan came from a promo code. It's valid through {1} and won't renew or charge you."],
      [/^상품을 찾을 수 없습니다: (.*)$/, 'Product not found: {1}'],
      [/^(.+) 코드 진행을 확인해보세요!$/, 'Check out the {1} chord progression!'],

      // 페르소나
      [/^(.+)\(으\)로 내려갈까요\?$/, 'Move down to {1}?'],

      // 퀘스트
      [/^\(반복\) (.+)$/, '(Repeat) {1}'],
      [/^레벨 ?(\d+)$/, 'Level {1}'],
      [/^제(\d+)장$/, 'Chapter {1}'],
      [/^(\d+)일 누적 출석$/, m => 'Check in ' + pl(m[1], 'day') + ' total'],
      [/^(\d+)개 저장$/, 'Save {1}'],
      [/^(\d+)개 생성$/, 'Create {1}'],
      [/^(\d+)회 공유$/, m => 'Share ' + pl(m[1], 'time')],
      [/^(\d+)분 훈련$/, 'Practice {1} min'],
      [/^([\d.]+)시간 훈련$/, 'Practice {1} hr'],
      [/^(\d+)명 초대 성공$/, m => 'Invite ' + pl(m[1], 'friend')],
      [/^누적 (\d+)회 완료$/, m => 'Complete ' + pl(m[1], 'time')],
      [/^누적 (\d+)회 재생$/, m => 'Play ' + pl(m[1], 'time')],
      [/^누적 (\d+)회 연주$/, m => 'Play ' + pl(m[1], 'time')],
      [/^목표 BPM 도달 (\d+)회$/, m => 'Reach the target BPM ' + pl(m[1], 'time')],
      [/^레벨(\d+) 첫 완료$/, 'Clear Level {1} for the first time'],
      [/^(.+) 첫 완료$/, 'Clear {1} for the first time'],
    ],
  });
})();

// 연결 실패 안내 (2026-11-08 추가)
I18N.add('en', {
  exact: {
    '연결을 확인한 뒤 다시 시도해 주세요': 'Check your connection and try again',
  },
});

// ── 번역 누락 보강 (2026-12-22) ──
I18N.add('en', {
  patterns: [
    [/^(\d+)번째 설명부터$/, 'From step {1}'],
  ],
});
