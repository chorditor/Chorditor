// 스페인어 사전 — 공통(shared.js): 버튼, 피크, 플랜·결제, 퀘스트, 레벨·스케일 이름, 페르소나
// 용어 기준: docs/glossary.md. 열쇠는 화면에 나타나는 한국어 원문 그대로.
// 초안(원어민 검수 전). 중남미 중립(es-419) + tú, 성별 중립 표현.
(() => {
  const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const pl = (n, one, many) => n + ' ' + (Number(n) === 1 ? one : (many || one + 's'));

  I18N.add('es', {
    exact: {
      // ── 공통 버튼 ──
      '확인': 'Aceptar',
      '취소': 'Cancelar',
      '저장': 'Guardar',
      '삭제': 'Eliminar',
      '닫기': 'Cerrar',
      '다음': 'Siguiente',
      '이전': 'Atrás',
      '완료': 'Listo',
      '건너뛰기': 'Omitir',
      '넘어가기': 'Omitir',
      '시작하기': 'Empezar',
      '나중에 할래요': 'Quizás luego',
      '나중에 할게요': 'Quizás luego',
      '받기': 'Reclamar',
      '수령': 'Reclamar',
      '복사': 'Copiar',
      '만들기': 'Crear',
      '가져오기': 'Importar',
      '불러오기': 'Importar',
      '업그레이드': 'Mejorar',
      '재생': 'Reproducir',
      '정지': 'Detener',
      '뒤로가기': 'Atrás',
      '새로고침': 'Actualizar',
      '돌아가기': 'Volver',
      '초기화': 'Restablecer',
      '보기': 'Ver',
      '없음': 'Ninguno',

      // ── 네트워크·업데이트 ──
      '인터넷 연결 없음': 'Sin conexión a internet',
      '네트워크 연결을 확인해주세요': 'Revisa tu conexión de red',
      '새로운 버전이 출시되었습니다.': 'Hay una nueva versión disponible.',
      '계속 사용하려면 최신 버전으로 업데이트해 주세요.': 'Actualiza a la última versión para continuar.',
      '업데이트 하기': 'Actualizar',

      // ── 피크 ──
      '피크 무제한': 'Púas ilimitadas',
      '피크가 가득 찼어요': 'Tus púas están llenas',
      '완전충전까지': 'Llenas en',
      '계속 열기': 'Abrir otra',
      '1개 열기': 'Abrir 1',
      '5개 열기': 'Abrir 5',
      '바로 사용하기': 'Usar ahora',
      '연습을 그만두시겠어요?': '¿Dejar de practicar?',
      '지금 나가면 다시 연습할 때': 'Si sales ahora, necesitarás',
      '피크를 사용해야 해요.': 'púas para volver a practicar.',
      '지금 나가면 다시 연습할 때 피크를 사용해야 해요.': 'Si sales ahora, necesitarás púas para volver a practicar.',
      '지금 나가면 연습이 종료돼요.': 'Si sales ahora, la práctica termina.',
      '그만할래요': 'Salir',
      '계속할래요': 'Seguir',
      '피크가 부족해요': 'No tienes suficientes púas',
      'Pro 플랜이면 피크 걱정 없이': 'Con Pro, practica todo lo que quieras',
      '무제한으로 연습할 수 있어요!': '¡sin preocuparte por las púas!',
      '충전하기': 'Recargar',
      'Pro 플랜 보기': 'Ver plan Pro',
      '광고를 끝까지 봐야 충전돼요': 'Mira el anuncio completo para recargar',
      '충전에 실패했어요. 다시 시도해주세요.': 'No se pudo recargar. Inténtalo de nuevo.',
      '광고 보상으로 충전됐어요!': '¡Recarga lista con tu recompensa!',
      '광고 시청은 Android 앱에서만 가능합니다. Google Play에서 Chorditor를 다운로드하세요.':
        'Los anuncios solo están disponibles en la app de Android.\nDescarga Chorditor en Google Play.',

      // ── 출석 상자 ──
      '출석 완료!': '¡Check-in hecho!',
      '상자 열기': 'Abrir cajita',
      '피크 보충하기': 'Recargar púas',
      '추가 구매': 'Comprar más',
      '상자 구매': 'Comprar cajitas',
      '구매 후 상자를 하나라도 열면 환불할 수 없어요.': 'Si abres cualquier cajita después de comprar, no hay reembolso.',
      // 피크상자 구매 페이지·상자 열기 모달·피크부족 모달·구매 안내(2026-11-26)
      '광고 보기': 'Ver anuncio',
      '상자를 열어서 피크를 보충하세요!': '¡Abre cajitas para recargar tus púas!',
      '하나 빼기': 'Una menos',
      '하나 더하기': 'Una más',
      '피크상자 구매': 'Comprar Cajitas de Púas',
      'Pro 플랜으로': 'Haz crecer tu nivel',
      '실력을 성장시키세요!': '¡con el plan Pro!',
      '피크·시간 제한 없이 마음껏 연습': 'Practica sin límites de púas ni de tiempo',
      '코디터의 모든 기능을 자유롭게': 'Usa todas las funciones de Chorditor',
      '플랜 보기': 'Ver planes',
      '피크상자 구매는 앱에서 할 수 있어요': 'Las Cajitas de Púas se compran en la app',
      '로그인 후 구매할 수 있어요': 'Inicia sesión para comprar',
      '결제를 준비하고 있어요. 잠시 후 다시 시도해 주세요': 'Estamos preparando el pago. Inténtalo de nuevo en un momento',
      '아직 준비 중인 상품이에요': 'Este producto aún no está disponible',
      '결제가 완료됐어요. 상자가 들어오면 바로 알려드릴게요': 'Pago completado. Te avisaremos en cuanto lleguen tus cajitas',
      '결제 중 문제가 생겼어요. 다시 시도해 주세요': 'Hubo un problema con el pago. Inténtalo de nuevo',
      '상자를 눌러 여세요': 'Toca la cajita para abrirla',
      "1.5.2 버그픽스 보상": "Recompensa por la corrección 1.5.2",
      "여정 진행 중 모든 정답을 맞춘 상태에서 다른 부분을 추가로 잘못 클릭했을 때, 오답처리 후 더 이상 진행할 수 없던 문제를 수정하였습니다.":
        "Corregimos un error en Mi Camino con la Guitarra: si tocabas otro punto de más después de acertar todas las respuestas, se marcaba como incorrecto y no podías continuar.",
      "보상받기": "Recibir recompensa",
      '1.3.0 업데이트 감사 이벤트': 'Evento de agradecimiento 1.3.0',
      '기존 유저 분들에 대한 감사의 마음으로': 'Para agradecer a quienes ya nos acompañaban,',
      '피크상자 보상을 드립니다!': '¡aquí van unas Cajitas de Púas!',
      '기존 유저 분들에 대한 감사의 마음으로 피크상자 보상을 드립니다!': 'Para agradecer a quienes ya nos acompañaban,\n¡aquí van unas Cajitas de Púas!',

      // ── 플랜·결제 ──
      '현재 플랜': 'Plan actual',
      '구독하기': 'Suscribirme',
      '앱에서 구독': 'Suscribirme en la app',
      '구독은 Android 앱에서 가능합니다. Google Play에서 Chorditor를 다운로드하세요.':
        'Las suscripciones están disponibles en la app de Android.\nDescarga Chorditor en Google Play.',
      'Pro 플랜으로 업그레이드': 'Mejorar a Pro',
      '매일 피크 제한없이': 'Púas sin límite,',
      '사용해보세요!': '¡todos los días!',
      '피크 사용량 무제한': 'Púas ilimitadas',
      '코드 이미지 고급 설정 개방': 'Ajustes avanzados de imagen de acordes',
      '노트 무제한, 편리한 저장 기능': 'Canciones ilimitadas y guardado fácil',
      '광고 없이 데일리미션 보상 2배': 'Recompensa ×2 del Reto Diario, sin anuncios',
      '승급 시험 재도전 무제한': 'Reintentos ilimitados de la Prueba de Ascenso',
      '플랜 정보': 'Planes',
      'Pro 연간': 'Pro anual',
      'Pro 월간': 'Pro mensual',
      '약 5,000원/월': '~₩5,000/mes',
      '28% 할인': '28% menos',
      '/년': '/año',
      '/월': '/mes',
      '결제 도움말': 'Ayuda con pagos',
      '구매 복원': 'Restaurar compras',
      '개인정보 처리방침': 'Política de Privacidad',
      '이용약관': 'Términos de Servicio',
      '구독은 Google Play에서 언제든지 취소할 수 있습니다.': 'Puedes cancelar cuando quieras en Google Play.',
      '구독은 결제일 기준 결제 주기(월간 또는 연간)에 따라 자동으로 갱신되며, 갱신 24시간 전까지 언제든 해지할 수 있습니다. 해지는 Google Play 스토어 > 구독 메뉴에서 가능합니다.':
        'La suscripción se renueva automáticamente en cada ciclo de pago (mensual o anual) a partir de tu fecha de pago. Puedes cancelarla en cualquier momento hasta 24 horas antes de la renovación, en Google Play Store > Suscripciones.',
      '결제는 어떤 계정으로 청구되나요?': '¿A qué cuenta se cobra?',
      // 미번역 보충(2026-11-26 UI 점검)
      "구독 결제는 구매 확인 시 Apple ID 계정으로 청구되며, 현재 구독 기간이 끝나기 최소 24시간 전에 해지하지 않으면 같은 기간으로 자동 갱신됩니다. 구독 관리와 해지는 구매 후 설정 > Apple ID(내 이름) > 구독에서 언제든 할 수 있습니다.": "El pago se cobra a tu Apple ID al confirmar la compra. La suscripción se renueva automáticamente por el mismo periodo salvo que la canceles al menos 24 horas antes de que termine el periodo actual. Puedes gestionarla o cancelarla cuando quieras en Ajustes > Apple ID (tu nombre) > Suscripciones.",
      "App Store에 로그인된 Apple ID로 결제됩니다.": "Se cobra a la Apple ID con la que iniciaste sesión en el App Store.",
      "설정 → 상단의 내 이름 → 구독에서 Chorditor를 선택해 취소할 수 있습니다.": "Ve a Ajustes → tu nombre arriba → Suscripciones, elige Chorditor y cancela.",
      "reportaproblem.apple.com에서 Apple에 환불을 요청할 수 있습니다.": "Puedes pedir un reembolso a Apple en reportaproblem.apple.com.",
      "앱 계정과 Apple ID가 다르면?": "¿Y si mi cuenta de la app y mi Apple ID son distintas?",
      "구독은 결제한 Apple ID에 묶여서, 다른 Apple ID로는 구독을 관리할 수 없습니다.": "La suscripción queda ligada a la Apple ID que pagó, así que no puedes gestionarla desde otra Apple ID.",
      "구독은 설정 > Apple ID > 구독에서 언제든지 취소할 수 있습니다.": "Puedes cancelar cuando quieras en Ajustes > Apple ID > Suscripciones.",
      "연간으로 변경": "Cambiar a anual",
      '플레이스토어에서 앱을 다운받은 계정으로 결제됩니다.': 'A la cuenta con la que descargaste la app en Play Store.',
      '구독 취소는 어떻게 하나요?': '¿Cómo cancelo mi suscripción?',
      '플레이스토어 → 내 프로필 → 결제 및 정기 결제 → 정기 결제에서 취소할 수 있습니다.':
        'Ve a Play Store → tu perfil → Pagos y suscripciones → Suscripciones.',
      '환불은 어떻게 받나요?': '¿Cómo pido un reembolso?',
      '플레이스토어 웹사이트 → 내 프로필 → 결제 및 정기 결제 → 예산 및 내역에서 환불 신청 가능합니다.':
        'En el sitio web de Play Store, ve a tu perfil → Pagos y suscripciones → Presupuesto e historial para solicitarlo.',
      '앱 계정과 Play Store 계정이 다르면?': '¿Y si mi cuenta de la app y la de Play Store son distintas?',
      '플레이스토어 계정의 결제 정보를 사용하게 되어 구독 관리가 어려워질 수 있습니다.':
        'El cobro usa tu cuenta de Play Store, y eso puede complicar la gestión de tu suscripción.',
      '구독했는데 앱에서 Free로 표시되면?': 'Me suscribí, pero la app sigue mostrando Free.',
      '플랜 설명창 하단의 "구매 복원" 버튼을 눌러주세요.': 'Toca "Restaurar compras" al final de la pantalla de planes.',
      'Pro 이용 기간이 끝났어요': 'Tu acceso Pro terminó',
      '프로모션으로 받은 Pro 혜택이 종료됐어요. 계속 이용하시려면 업그레이드해주세요.':
        'Tus beneficios Pro de promoción terminaron. Mejora tu plan para conservarlos.',
      '결제 초기화 중입니다. 잠시 후 다시 시도해주세요.': 'Los pagos aún se están preparando. Inténtalo de nuevo en un momento.',
      '상품 정보를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.': 'No se pudo cargar la información del producto. Inténtalo de nuevo en un momento.',
      '결제 중 오류가 발생했습니다. 다시 시도해주세요.': 'Algo salió mal con el pago. Inténtalo de nuevo.',
      '인앱 결제를 사용할 수 없는 환경입니다.': 'Las compras en la app no están disponibles aquí.',
      '구매 내역을 복원했습니다.': 'Compras restauradas.',
      'GoogleAuth 플러그인을 찾을 수 없습니다.': 'El inicio de sesión con Google no está disponible.',
      'ID 토큰을 받지 못했습니다.': 'No se pudo completar el inicio de sesión con Google.',
      'Supabase 인증 실패': 'Error al iniciar sesión',

      // ── 공유 ──
      'Chorditor로 코드 진행을 만들고 연습해보세요!': '¡Crea y practica progresiones de acordes con Chorditor!',
      '링크 복사됨!': '¡Enlace copiado!',
      '현재 노트의 앱 링크를 복사했어요!': '¡Copiamos el enlace de esta canción en la app!',
      '공유 창을 열지 못해 링크를 복사했어요.': 'No se pudo abrir el menú para compartir, así que copiamos el enlace.',
      'Chorditor 알림': 'Notificaciones de Chorditor',

      // ── 퀘스트 ──
      '퍼펙트 정답 3회 마다': 'Cada 3 rondas perfectas',
      '누적 출석': 'Check-ins totales',
      '코드 이미지 저장': 'Guardar imágenes de acordes',
      '노트 생성': 'Crear canciones',
      '노트 공유': 'Compartir canciones',
      '누적 훈련시간': 'Tiempo total de práctica',
      '친구 초대': 'Invitar amistades',
      '코드 맞추기': 'Quiz de Acordes',
      '코드 맞추기 레벨': 'Nivel de Quiz de Acordes',
      '스케일훈련': 'Bloques de Escalas',
      '스케일 훈련': 'Bloques de Escalas',
      '스케일 레벨': 'Nivel de Bloques de Escalas',
      '코드 진행 리스트': 'Progresiones',
      '코드 진행': 'Progresiones',
      '주법 리듬 훈련': 'Patrones de Rasgueo',
      '주법 훈련': 'Rasgueo',
      '리하모니 화성학': 'Quiz de Reharm',
      '일일 출석': 'Check-in diario',
      '훈련 10분당': 'Cada 10 min de práctica',
      '코드 진행 재생': 'Reproducir una progresión',
      '코드반주 훈련': 'Acompañamiento de Acordes',
      '코드반주': 'Acompañamiento',
      '점진 가속': 'Aceleración gradual',
      '코드반주 훈련 (4사이클 완주)': 'Acompañamiento de Acordes (4 ciclos completos)',
      '진행': 'Progresión',   // 진행 이름 끝("1564 진행")
      '코드 맞추기 완료': 'Completar un Quiz de Acordes',
      '스케일 훈련 완료': 'Completar Bloques de Escalas',
      '리하모니 화성학 완료': 'Completar un Quiz de Reharm',

      // ── 코드 맞추기 레벨 이름 ──
      '필수 코드': 'Acordes Esenciales',
      '하이코드 입문': 'Intro a la Cejilla',
      '코드 꾸미기': 'Adornos de Acordes',
      '필수 분수코드': 'Acordes Slash Esenciales',
      '필수 7th코드': 'Acordes de Séptima Esenciales',
      '프렛의 확장': 'Más Allá de los Primeros Trastes',
      '기능성 & 오픈코드': 'Acordes Funcionales y Abiertos',
      '7th 코드 정복하기': 'Domina los Acordes de Séptima',
      '쉘 보이싱 & 드롭 보이싱': 'Voicings Shell y Drop',
      '텐션코드': 'Acordes con Tensiones',
      '하이브리드 코드': 'Acordes Híbridos',
      '브론즈 챌린지': 'Desafío Bronce',
      '실버 챌린지': 'Desafío Plata',
      '골드 챌린지': 'Desafío Oro',

      // ── 리하모니 화성학 장 이름 ──
      '패밀리코드': 'Acordes Diatónicos',
      '패밀리코드의 대리코드': 'Sustituciones Diatónicas',
      '세컨더리 도미넌트': 'Dominantes Secundarias',
      '도미넌트의 대리코드': 'Sustituciones de Dominante',
      '텐션코드 1': 'Acordes con Tensiones 1',
      '마이너 패밀리코드': 'Acordes Diatónicos Menores',
      '모달 인터체인지': 'Intercambio Modal',

      // ── 스케일 이름 ──
      '메이저 스케일': 'Escala Mayor',
      '메이저 펜타토닉 스케일': 'Escala Pentatónica Mayor',
      '메이저 블루스 스케일': 'Escala de Blues Mayor',
      '마이너 펜타토닉 스케일': 'Escala Pentatónica Menor',
      '마이너 블루스 스케일': 'Escala de Blues Menor',
      '내추럴 마이너 스케일': 'Escala Menor Natural',
      '하모닉 마이너 스케일': 'Escala Menor Armónica',
      '멜로딕 마이너 스케일': 'Escala Menor Melódica',
      '2도 세컨더리 도미넌트': 'Dominante Secundaria de ii',
      '3도 세컨더리 도미넌트': 'Dominante Secundaria de iii',
      '4도 세컨더리 도미넌트': 'Dominante Secundaria de IV',
      '5도 세컨더리 도미넌트': 'Dominante Secundaria de V',
      '6도 세컨더리 도미넌트': 'Dominante Secundaria de vi',
      '아이오니안 스케일': 'Escala Jónica',
      '도리안 스케일': 'Escala Dórica',
      '프리지안 스케일': 'Escala Frigia',
      '리디안 스케일': 'Escala Lidia',
      '믹솔리디안 스케일': 'Escala Mixolidia',
      '에올리안 스케일': 'Escala Eolia',
      '로크리안 스케일': 'Escala Locria',
      '프리지안 도미넌트 스케일': 'Escala Frigia Dominante',
      '믹솔리디안 b9 b13 스케일': 'Escala Mixolidia b9 b13',
      '믹솔리디안 9 b13 스케일': 'Escala Mixolidia 9 b13',
      '얼터드 스케일': 'Escala Alterada',
      '리디안 도미넌트 스케일': 'Escala Lidia Dominante',
      '로크리안 내추럴6 스케일': 'Escala Locria Natural 6',
      '로크리안 내추럴2 스케일': 'Escala Locria Natural 2',

      // ── 페르소나 ──
      '언박싱 1일차': 'Estrenando Guitarra',
      '굳은살 비기너': 'Callos en Construcción',
      '악보의존자': 'Amante de las Tabs',
      '악보 의존자': 'Amante de las Tabs',
      '방구석 기타마스터': 'Guitarrista de Cuarto',
      '기타마스터': 'Guitar Master',
      '지금 단계에서 다루는 문제들의 난이도가 낮아져요.': 'Tus preguntas serán más fáciles.',
      '내려가면 다시 승급시험을 통과해야 올라올 수 있어요.': 'Para volver a subir tendrás que pasar otra vez la Prueba de Ascenso.',
      '지금 단계에서 다루는 문제들의 난이도가 낮아져요. 내려가면 다시 승급시험을 통과해야 올라올 수 있어요.':
        'Tus preguntas serán más fáciles.\nPara volver a subir tendrás que pasar otra vez la Prueba de Ascenso.',
      '내려가기': 'Bajar',
    },

    scoped: [
      // 상자 개수 'N개'(상자 열기 모달 수량, 구매 페이지 상자 라벨) — 이 두 자리에서만. 전역 패턴으로 두면 'N개'가 낀 문장(출석 안내 등)의 문장 단위 번역이 깨질 수 있음
      ['.peakshop-label, #peakbox-qty', Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [i + '개', String(i)]))],
      ['.plan-card-badge', { '추천': 'Mejor precio' }],
    ],

    patterns: [
      // 날짜(toLocaleDateString('ko-KR'))
      [/^(\d{4})년 (\d{1,2})월 (\d{1,2})일$/, m => Number(m[3]) + ' ' + MON[m[2] - 1] + ' ' + m[1]],
      [/^(\d{1,2})월 (\d{1,2})일$/, m => Number(m[2]) + ' ' + MON[m[1] - 1]],

      // 피크
      [/^피크상자 (\d+)개 남음$/, m => (Number(m[1]) === 1 ? 'Queda 1 Cajita de Púas' : 'Quedan ' + m[1] + ' Cajitas de Púas')],
      [/^(\d+)개 남음$/, m => (Number(m[1]) === 1 ? 'Queda 1' : 'Quedan ' + m[1])],
      [/^\+(\d+) 피크$/, m => '+' + pl(m[1], 'púa')],
      [/^\+(\d+) 상자$/, m => '+' + pl(m[1], 'cajita')],

      // 플랜
      [/^약 (.+)\/월$/, '~{1}/mes'],
      [/^(\d+)% 할인$/, '{1}% menos'],
      [/^Pro 이용 기간이 (\d+)일 남았어요$/, m => 'Tu acceso Pro termina en ' + pl(m[1], 'día')],
      [/^Pro 혜택이 (\d+)일 뒤 종료돼요\. 계속 이용하시려면 업그레이드해주세요\.$/,
        m => 'Tus beneficios Pro terminan en ' + pl(m[1], 'día') + '. Mejora tu plan para conservarlos.'],
      [/^프로모션 코드로 받은 Pro 플랜입니다\. (.+)까지 이용할 수 있으며, 자동 결제나 갱신은 되지 않습니다\.$/,
        'Este plan Pro viene de un código promocional. Es válido hasta el {1} y no se renueva ni genera cobros.'],
      [/^상품을 찾을 수 없습니다: (.*)$/, 'Producto no encontrado: {1}'],
      [/^(.+) 코드 진행을 확인해보세요!$/, '¡Mira la progresión de acordes {1}!'],

      // 페르소나
      [/^(.+)\(으\)로 내려갈까요\?$/, '¿Bajar a {1}?'],

      // 퀘스트
      [/^\(반복\) (.+)$/, '(Repetible) {1}'],
      [/^레벨 ?(\d+)$/, 'Nivel {1}'],
      [/^제(\d+)장$/, 'Capítulo {1}'],
      [/^(\d+)일 누적 출석$/, m => pl(m[1], 'día') + ' de check-in en total'],
      [/^(\d+)개 저장$/, 'Guardar {1}'],
      [/^(\d+)개 생성$/, 'Crear {1}'],
      [/^(\d+)회 공유$/, m => 'Compartir ' + pl(m[1], 'vez', 'veces')],
      [/^(\d+)분 훈련$/, 'Practicar {1} min'],
      [/^([\d.]+)시간 훈련$/, 'Practicar {1} h'],
      [/^(\d+)명 초대 성공$/, m => 'Invitar a ' + pl(m[1], 'persona')],
      [/^누적 (\d+)회 완료$/, m => 'Completar ' + pl(m[1], 'vez', 'veces')],
      [/^누적 (\d+)회 재생$/, m => 'Reproducir ' + pl(m[1], 'vez', 'veces')],
      [/^누적 (\d+)회 연주$/, m => 'Tocar ' + pl(m[1], 'vez', 'veces')],
      [/^목표 BPM 도달 (\d+)회$/, m => 'Llegar al BPM objetivo ' + pl(m[1], 'vez', 'veces')],
      [/^레벨(\d+) 첫 완료$/, 'Completar el Nivel {1} por primera vez'],
      [/^(.+) 첫 완료$/, 'Completar {1} por primera vez'],
    ],
  });
})();

// 연결 실패 안내 (2026-11-08 추가)
I18N.add('es', {
  exact: {
    '연결을 확인한 뒤 다시 시도해 주세요': 'Revisa tu conexión e inténtalo de nuevo',
  },
});

// ── 번역 누락 보강 (2026-12-22) ──
I18N.add('es', {
  patterns: [
    [/^(\d+)번째 설명부터$/, 'Desde el paso {1}'],
  ],
});
