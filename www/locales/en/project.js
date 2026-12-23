// 영어 사전 — 노트 편집(user_project.html / user_project.js), 계정 삭제 안내(delete-account.html)
I18N.add('en', {
  exact: {
    // ── 노트 편집 ──
    '저장하기': 'Save',
    '팔레트 저장': 'Save palette',
    '텍스트 복사': 'Copy text',
    // 미번역 보충(2026-11-26 UI 점검)
    "팔레트 코드 한 번에 저장": "Save all palette chords",
    "목록 펼치기": "Show list",
    "일시정지": "Pause",
    '마디 정보 수정': 'Edit bar info',
    '기본값': 'Default',
    '박자': 'Time signature',
    '카포': 'Capo',
    '마디 수': 'Bars',
    '1마디': '1 bar',
    '2마디': '2 bars',
    '이 설정을 모든 줄에 적용': 'Apply to all lines',
    '코드 추가': 'Add chord',
    '노트가 없습니다.': 'No Songs yet.',
    '노트 이름을 입력하세요:': 'Enter a Song name:',
    '중요 항목은 최대 3개까지 등록할 수 있습니다.': 'You can mark up to 3 as important.',
    '코드슬롯 표시': 'Show chord slots',
    '코드슬롯 숨기기': 'Hide chord slots',
    '행 메뉴': 'Line menu',
    '줄 추가': 'Add a line',
    '위에 줄 추가': 'Add line above',
    '아래에 줄 추가': 'Add line below',
    '현재 줄 복사': 'Copy this line',
    '코드 슬롯 초기화': 'Clear chord slots',
    '이 줄 삭제': 'Delete this line',
    '지원하지 않는 마디 수입니다.': 'Unsupported number of bars.',
    '코드 팔레트 접기/펼치기': 'Collapse/expand chord palette',
    '저장할 코드가 없습니다.': 'No chords to save.',
    '이 코드를 삭제하시겠습니까?': 'Delete this chord?',

    // ── 악보 저장하기 모달(user_project.html #scrap-modal, 2026-11-26) ──
    '악보 저장하기': 'Save sheet music',
    '방향': 'Orientation',
    '세로': 'Portrait',
    '가로': 'Landscape',
    '비율': 'Aspect ratio',
    '페이지 분할': 'Split page',
    '안 나눔': 'No split',
    '2분할': '2 columns',
    '선택 완료': 'Done',
    '옵션 변경': 'Change options',
    '제목 없음': 'Untitled',
    '저장하지 못했어요. 사진 접근 권한을 확인해 주세요.': "Couldn't save. Please check photo access permission.",

    // ── 튜토리얼 시드·선물 노트(가사는 저작권이 소멸한 동요) ──
    '작은 별': 'Twinkle Twinkle',
    '연습 중인 곡': 'Work in progress',
    '반짝반짝 작은 별': 'Twinkle twinkle little star',
    '아름답게 비치네': 'How I wonder what you are',
    '동쪽 하늘에서도': 'Up above the world so high',
    '서쪽 하늘에서도': 'Like a diamond in the sky',

    // ── 계정 삭제 안내 ──
    '계정 및 데이터 삭제 안내 — Chorditor': 'Account and Data Deletion — Chorditor',
    '계정 및 데이터 삭제 안내': 'Account and Data Deletion',
    '코디터 Chorditor (com.chorditor.app)': 'Chorditor (com.chorditor.app)',
    '삭제 요청 방법': 'How to request deletion',
    '아래 이메일로': 'To request account deletion, email',
    '앱에 로그인할 때 사용한 구글 계정 주소': 'the Google account address you use to sign in',
    '를 보내 계정 삭제를 요청할 수 있습니다.': ' to the address below.',
    '제목: [Chorditor] 계정 삭제 요청': 'Subject: [Chorditor] Account deletion request',
    '본인 확인 후': 'After verifying your identity, we process it',
    '영업일 기준 7일 이내': 'within 7 business days',
    '에 처리되며, 완료 시 회신을 드립니다.': " and reply when it's done.",
    '삭제되는 데이터': 'Data that is deleted',
    '계정 정보 (구글 로그인 이메일, 프로필 이름)': 'Account info (Google sign-in email, profile name)',
    '작성한 노트(코드 악보) 및 공유 링크': 'Your Songs (chord charts) and share links',
    '훈련소 학습 기록·통계': 'Practice Room history and stats',
    '앱 사용 분석 데이터': 'App usage analytics',
    '푸시 알림 토큰': 'Push notification tokens',
    '삭제된 데이터는 복구할 수 없습니다.': 'Deleted data cannot be recovered.',
    '보관되는 데이터': 'Data that is kept',
    '구독 결제 기록: 전자상거래법 등 관련 법령에 따라 법정 보관 기간 동안 보관 후 파기됩니다. (결제 자체는 Google Play에서 처리되며, 구독 해지는 Google Play > 정기 결제에서 별도로 진행해 주세요.)':
      'Subscription payment records: kept for the legally required period under applicable law (such as e-commerce regulations), then destroyed. (Payments are processed by Google Play. To cancel a subscription, go to Google Play > Subscriptions.)',
    '이 페이지는 Google Play 데이터 보안 정책에 따른 계정 삭제 안내 페이지입니다.':
      "This page explains account deletion as required by Google Play's data safety policy.",
  },
  patterns: [
    // 악보 저장하기 — 미리보기 장수·일부 저장 실패 안내
      [/^총 (\d+)장 · 1페이지 미리보기$/, m => m[1] + (m[1] === '1' ? ' page' : ' pages') + ' in total · Page 1 preview'],
      [/^(\d+)장 중 (\d+)장만 저장했어요\. 사진 접근 권한을 확인해 주세요\.$/, m => 'Saved only ' + m[2] + ' of ' + m[1] + ' pages. Please check photo access permission.'],
  ],
});

// ── 번역 누락 보강 (2026-12-22) ──
I18N.add('en', {
  exact: {
    "가로 스크롤 모드": "Horizontal scroll mode",
    "이 기기에서는 이미지 공유를 지원하지 않습니다.": "Image sharing isn't supported on this device.",
  },
});
