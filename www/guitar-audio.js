'use strict';
// ═══════════════════════════════════════════════════════════════
// guitar-audio.js — Tone.js Sampler 공용 오디오 모듈
// 의존: Tone.js (먼저 로드), E2/A2/D3/E4.mp3 샘플 파일
// ═══════════════════════════════════════════════════════════════

const GuitarAudio = (() => {

  // 스트로크 간격 상수 — 연주용(빠름, 노트/코드진행/퀴즈 등)과 샘플용(느림, 보이싱을
  // 하나하나 들려줘야 하는 상황 — 데일리미션 튜토리얼 등)을 명확히 구분
  const STRUM_INTERVAL_SAMPLE = 0.035;

  // 기타 출력 트림(0~1) — 컴프레서 뒤 최종단(_outGain)에 곱해짐. 기타 샘플은 컴프레서(threshold -24dB, ratio 6)를 지나서 벨로시티를 낮춰도
  // 소리가 거의 안 줄어듦 → 다른 소리(피아노 멜로디 등)와 균형을 맞춰야 할 때만 setOutputTrim으로 컴프레서 뒤에서 줄임. panic()이 1로 되돌림
  let _outTrim = 1;

  // 코드 보이싱 인터벌 (root MIDI 기준 반음 오프셋)
  const QUALITY_INTERVALS = {
    'M':    [0,  7, 12, 16, 19],
    'm':    [0,  7, 12, 15, 19],
    '7':    [0,  7, 10, 16, 19],
    'M7':   [0,  7, 11, 16, 19],
    'm7':   [0,  7, 10, 15, 19],
    'dim':  [0,  6, 12, 15, 18],
    'dim7': [0,  6,  9, 12, 15],
    'aug':  [0,  8, 12, 16, 20],
  };

  // Base64 → Blob URL 변환 (CORS 없이 로컬 파일 로드)
  function _base64ToUrl(b64) {
    const binary = atob(b64);
    const bytes  = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
  }

  function _buildSampleUrls() {
    if (typeof GUITAR_SAMPLES === 'undefined') {
      console.error('[GuitarAudio] GUITAR_SAMPLES 없음 — guitar-samples.js 먼저 로드 필요');
      return null;
    }
    const urls = {};
    for (const [note, b64] of Object.entries(GUITAR_SAMPLES)) {
      urls[note] = _base64ToUrl(b64);
    }
    return urls;
  }

  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const midiToName = midi => NOTE_NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

  let _sampler      = null;
  let _ringGain     = null; // 메인 샘플러 전용 게인 (컷 시 즉시 0 → 울림 전부 차단)
  let _cutSampler   = null; // 컷팅 전용 (highpass → 저역↓ 고역↑)
  let _cutFilter    = null;
  let _masterGain   = null;
  let _outGain      = null; // 컴프레서 뒤 최종 출력 게인 — 설정>사운드 마스터 볼륨 적용(압축에 안 먹힘)
  let _ready        = false;
  let _samplerGen   = 0;    // _init 세대 — 버려진 샘플러의 늦은 onload 무시
  let _pending      = [];   // ready 전 요청 큐
  let _lastNotes    = [];   // 마지막 재생된 노트 목록
  let _releaseTimer = null; // 자동 감쇄 타이머

  const SUSTAIN_MS = 3500; // 어택 후 자동 release까지 ms — release envelope 포함 ~4초 이내 감쇄
  const STOP_FADE_SECONDS = 0.06;
  const STOP_SETTLE_MS    = 80;
  const STRUM_RETRIGGER_CUT = 0.03; // 현별 모노 재타격 시 이전 음 damp release(초)

  const _sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function _setMasterGain(value, time) {
    if (!_masterGain) return;
    const param = _masterGain.gain;
    if (param.cancelScheduledValues) param.cancelScheduledValues(time);
    if (param.setValueAtTime) param.setValueAtTime(value, time);
    else param.value = value;
  }

  function _restoreOutput() {
    if (!_masterGain || typeof Tone === 'undefined') return;
    _setMasterGain(1, Tone.now());
    // 설정>사운드 마스터 볼륨 — 컴프레서 뒤 최종단에서 적용(압축이 감소분 안 먹게)
    if (_outGain) {
      const mv = (typeof _getSfxMasterVolume === 'function') ? _getSfxMasterVolume() : 1;
      _outGain.gain.value = mv * _outTrim;
    }
  }

  function _fadeOutOutput(duration) {
    if (!_masterGain || typeof Tone === 'undefined') return;
    const param = _masterGain.gain;
    const now = Tone.now();
    const current = typeof param.value === 'number' ? Math.max(param.value, 0.0001) : 1;
    if (param.cancelScheduledValues) param.cancelScheduledValues(now);
    if (param.setValueAtTime) param.setValueAtTime(current, now);
    if (param.linearRampToValueAtTime) param.linearRampToValueAtTime(0.0001, now + duration);
    else param.value = 0.0001;
  }

  function _scheduleAutoRelease() {
    if (_releaseTimer) clearTimeout(_releaseTimer);
    _releaseTimer = setTimeout(() => {
      if (_lastNotes.length) _sampler.triggerRelease(_lastNotes, Tone.now());
      _lastNotes    = [];
      _releaseTimer = null;
    }, SUSTAIN_MS);
  }

  // 기타 샘플(guitar-samples.js, 1.4MB) 지연 로드 — 페이지가 이 파일을 <script>로 넣지 않았으면 여기서 비동기로 불러온 뒤 _init.
  //  홈처럼 소리가 주된 기능이 아닌 화면은 태그를 빼서 첫 화면을 먼저 그리게 함(2026-11-25 홈 최적화). 소리 요청은 그 사이 _pending에 쌓였다가 준비되면 재생
  let _samplesLoading = false;
  function _loadSamplesThenInit() {
    if (_samplesLoading) return;
    _samplesLoading = true;
    const sc = document.createElement('script');
    sc.src = 'guitar-samples.js';
    sc.onload = () => { _samplesLoading = false; _init(); };
    sc.onerror = () => { _samplesLoading = false; console.error('[GuitarAudio] guitar-samples.js 로드 실패'); };
    document.head.appendChild(sc);
  }

  function _init() {
    if (typeof Tone === 'undefined') {
      console.error('[GuitarAudio] Tone.js 없음 — guitar-audio.js보다 먼저 로드 필요');
      return;
    }
    if (typeof GUITAR_SAMPLES === 'undefined') { _loadSamplesThenInit(); return; }
    const urls = _buildSampleUrls();
    if (!urls) return;
    const _compressor = new Tone.Compressor({
      threshold: -24,
      ratio:      6,
      attack:     0.02,
      release:    0.1,
    }).connect(_outGain = new Tone.Gain(1).toDestination());

    // 500Hz 이하 -3dB
    const _lowShelf = new Tone.Filter({
      type:      'lowshelf',
      frequency:  500,
      gain:      -9,
    }).connect(_compressor);

    // 5000Hz 이상 +1.5dB
    const _highShelf = new Tone.Filter({
      type:      'highshelf',
      frequency:  5000,
      gain:       1.5,
    }).connect(_lowShelf);

    _masterGain = new Tone.Gain(1).connect(_highShelf);
    _fxIn = _highShelf;
    _initTap(urls); // dot 탭 전용 버스(+샘플 버퍼) — _masterGain을 거치지 않고 같은 EQ·컴프레서로 들어감

    // 세대 번호: panic()이 연달아 불리면 버려진 샘플러의 onload가 늦게 와서 새 샘플러가 로드 전인데 _ready를 켜던 문제
    //  (2026-11-24 여정 리듬 듣기 퀴즈 — 문제 전환 하드컷 + earPlay 하드컷이 겹쳐 기타 음이 가끔 안 들림). 현재 세대의 onload만 받음
    const samplerGen = ++_samplerGen;
    _sampler = new Tone.Sampler({
      urls,
      baseUrl: '',
      attack: 0.005,
      release: 0.08,
      onload: () => {
        if (samplerGen !== _samplerGen) return;
        _ready = true;
        _pending.forEach(fn => fn());
        _pending = [];
        _flushReady();
      },
      onerror: e => console.error('[GuitarAudio] 샘플 로드 실패', e),
    }).connect(_ringGain = new Tone.Gain(1).connect(_masterGain));

    // 컷팅 전용 버스: highpass로 저역 제거·고역 강조
    _cutFilter = new Tone.Filter({ type: 'highpass', frequency: 380, Q: 0.5 }).connect(_masterGain);
    _cutSampler = new Tone.Sampler({
      urls, baseUrl: '', attack: 0.002, release: 0.05,
    }).connect(_cutFilter);
  }

  // 오래 켜둔 뒤 컨텍스트가 suspended/interrupted로 멈춰 소리가 안 나던 문제 — 어떤 재생 경로든 재생 직전에 깨운다
  function _ensureRunning() {
    try { if (typeof Tone !== 'undefined' && Tone.getContext().state !== 'running') Tone.start(); } catch (e) {}
  }

  function _run(fn) {
    _ensureRunning();
    if (typeof _sfxMarkPlayed === 'function') _sfxMarkPlayed();   // 공용 클릭음과 겹치지 않게
    if (_ready) fn();
    else _pending.push(fn);
  }

  // 샘플러 로드 완료 대기 (재생 전 스케줄 유실 방지)
  let _readyResolvers = [];
  function ready() {
    return _ready ? Promise.resolve() : new Promise(res => _readyResolvers.push(res));
  }
  function _flushReady() {
    const rs = _readyResolvers; _readyResolvers = [];
    rs.forEach(r => r());
  }

  // rootKey: 0~11 (C=0), semitones: 코드 루트 오프셋, quality: 'M'/'m'/'7' 등
  // C3(MIDI 48) 기준으로 보이싱 계산
  function playChord(rootKey, semitones, quality) {
    _run(() => {
      _restoreOutput();
      const rootMidi  = 48 + rootKey + semitones;
      const intervals = QUALITY_INTERVALS[quality] || QUALITY_INTERVALS['M'];
      const STRUM     = 0.008;
      const notes     = intervals.map(offset => midiToName(rootMidi + offset));
      if (_releaseTimer) clearTimeout(_releaseTimer);
      if (_lastNotes.length) _sampler.triggerRelease(_lastNotes, Tone.now());
      _lastNotes = notes;
      const now0 = Tone.now();
      notes.forEach((note, i) => _sampler.triggerAttack(note, now0 + i * STRUM));
      _scheduleAutoRelease();
    });
  }


  // 코드 에디터/사전용 — MIDI 배열 직접 스트럼
  // atTime(선택): 이 오디오 시각(Tone 컨텍스트 기준 초)에 친다 — 노트 전체 재생처럼 박에 정확히 맞춰 미리 예약할 때.
  //   없으면 지금(Tone.now()). 지난 시각이면(샘플러 준비 대기 등) 지금으로 당긴다.
  function strumNotes(midis, interval, atTime) {
    _run(() => {
      _wakeAudio(); // 복귀 후 컨텍스트가 interrupted/suspended로 남은 경우 대비 (§11 #11)
      _restoreOutput();
      const notes = midis.map(midiToName);
      if (_releaseTimer) clearTimeout(_releaseTimer);
      const now1 = atTime != null ? Math.max(atTime, Tone.now()) : Tone.now();
      if (_lastNotes.length) _sampler.triggerRelease(_lastNotes, now1);
      _lastNotes = notes;
      notes.forEach((note, i) => _sampler.triggerAttack(note, now1 + i * (interval ?? 0.055)));
      _scheduleAutoRelease();
    });
  }

  // 절대시간 스트럼 스케줄러 — 이전 음을 release하지 않아 음이 끊기지 않고 울림
  //   (주법 연습: 전체 비트가 하나의 연결된 아르페지오처럼 들리게 함)
  //   midis: 스트럼할 MIDI 배열, interval: 현 간 딜레이(초),
  //   absTime: Tone.now() 기준 절대 오디오 시각(초) — 드리프트 없는 정밀 스케줄용
  //   dur: 각 노트 길이(초). 지정 시 그 시간 뒤 페이드아웃(triggerAttackRelease). 미지정 시 무한 어택.
  //   releaseSec: release 엔벨로프 길이(초). 길게 주면 자연스러운 감쇄. 미지정 시 기본 유지.
  // endAt(선택): 이 시각에 모든 줄을 한꺼번에 놓음(줄마다 치는 시각이 달라도 끝은 같음 — 코드가 바뀔 때 손으로 줄을 막는 것과 같음). 있으면 dur 대신 씀
  function _doStrum(sampler, midis, interval, absTime, dur, releaseSec, velRange, endAt) {
    if (!sampler) return;
    const notes = midis.map(midiToName);
    const base = interval ?? 0.015;
    const vMin = velRange ? velRange[0] : 0.45;
    const vSpan = (velRange ? velRange[1] : 1.0) - vMin;
    let acc = 0;
    notes.forEach((note, i) => {
      // humanize: 위상 comb 분산 위해 타이밍·간격·벨로시티·피치 전부 랜덤화
      const gap    = i === 0 ? 0 : base * (0.5 + Math.random());   // 현 간격 ±50% 흔듦
      acc += gap;
      const jitter = (Math.random() - 0.5) * 0.012;                // ±6ms 지터
      const vel    = vMin + Math.random() * vSpan;
      const detune = (Math.random() - 0.5) * 16;                   // ±8 cents 디튠
      const t = absTime + acc + jitter;
      // 현별 모노: 같은 현(음) 재타격 시 이전 울림 빠르게 damp → 폴리포니 스택 제거
      sampler.release = STRUM_RETRIGGER_CUT;
      sampler.triggerRelease(note, t);
      if (sampler.detune) sampler.detune.setValueAtTime(detune, t);
      // 새 음 감쇄
      if (releaseSec != null) sampler.release = releaseSec;
      if (endAt != null) sampler.triggerAttackRelease(note, Math.max(0.02, endAt - t), t, vel);
      else if (dur != null) sampler.triggerAttackRelease(note, dur, t, vel);
      else sampler.triggerAttack(note, t, vel);
    });
    return notes;
  }

  function strumAt(midis, interval, absTime, dur, releaseSec, mode, endAt) {
    _run(() => {
      _restoreOutput();
      if (_releaseTimer) { clearTimeout(_releaseTimer); _releaseTimer = null; }
      // 컷으로 0이 된 ring gain을 이 음 시각에 복구
      if (_ringGain) _ringGain.gain.setValueAtTime(1, absTime);
      // 악센트='acc'(0.7~1.0) / 비악센트='weak'(0.4~0.72) / 그 외=원래(null=0.45~1.0)
      const velRange = mode === 'acc' ? [0.7, 1.0]
                     : mode === 'weak' ? [0.4, 0.72]
                     : null;
      const notes = _doStrum(_sampler, midis, interval, absTime, dur, releaseSec, velRange, endAt);
      if (notes) _lastNotes = _lastNotes.concat(notes);
    });
  }

  // 컷팅 스트럼 (highpass 버스 → 저역↓ 고역↑). 6현 전부 짧게 긁음.
  function strumAtCut(midis, interval, absTime, dur, releaseSec) {
    _run(() => {
      _restoreOutput();
      _doStrum(_cutSampler, midis, interval, absTime, dur, releaseSec);
    });
  }

  // 컷팅: 지정 시각에 메인 ring gain을 0으로 → 울리는 음·예약된 음 전부 즉시 차단
  function cutAt(absTime, releaseSec) {
    _run(() => {
      if (_ringGain) {
        const g = _ringGain.gain;
        g.cancelScheduledValues(absTime);
        g.setValueAtTime(0, absTime);
      }
      if (_sampler && _sampler.releaseAll) _sampler.releaseAll(absTime);
    });
  }

  // midi: MIDI 번호 (예: E2=40, A2=45, D3=50, G3=55, B3=59, E4=64)
  function playNote(midi, duration, delay) {
    _run(() => {
      _restoreOutput();
      const note = midiToName(midi);
      // 이전 노트 즉시 release 후 새 노트 attack
      if (_releaseTimer) clearTimeout(_releaseTimer);
      if (_lastNotes.length) _sampler.triggerRelease(_lastNotes, Tone.now());
      _lastNotes = [note];
      _sampler.triggerAttack(note, Tone.now() + (delay ?? 0));
      _scheduleAutoRelease();
    });
  }

  // ── 지판 dot 탭 전용 재생 경로 (2026-10-06) ──────────────────────────────
  // 목표: ① 누르는 즉시, 이전 상황과 무관하게 그 음이 바로 남 ② 줄별 단음(같은 줄의 새 음이 이전 음을 끊음) + 다른 줄끼리는 동시에 울림(실제 기타와 동일).
  // 메인 샘플러(_sampler)·_lastNotes·_masterGain과 상태를 전혀 공유하지 않음 — 공유하면 stop()의 페이드 예약·release와 서로 취소/덮어써서 소리가 씹힘.
  //   · 음마다 자기 소스(Tone.ToneBufferSource)를 만들어 EQ·컴프레서 체인 입구(_fxIn)에 직접 연결(_masterGain 우회 → stop() 페이드의 영향 없음)
  //   · 시각은 Tone.immediate()(오디오 시계 현재) — Tone.now()의 lookAhead(기본 0.1s) 지연 없음
  //   · 샘플 로딩 전에 누른 탭은 버림(뒤늦게 울리면 더 어긋남)
  // stop()/panic()/화면 이탈 시에는 이 경로의 울림도 같이 끊음.
  const TAP_RETRIGGER_FADE = 0.03; // 같은 줄 재타격 시 이전 음 감쇄(초) — STRUM_RETRIGGER_CUT과 동일 개념
  const TAP_RELEASE_FADE   = 0.08; // 자동 감쇄·stop() 시 release(초) — 메인 샘플러 release와 동일
  let _fxIn         = null;        // EQ·컴프레서 체인 입구(_init에서 설정)
  let _tapBus       = null;
  let _tapBufferSet = null;        // Tone.ToneAudioBuffers — panic() 재초기화에도 유지(다시 디코드하지 않음)
  let _tapSamples   = [];          // [{ midi, buf }] 샘플 원음 높이 + 버퍼
  let _tapReady     = false;
  const _tapVoices  = new Map();   // voiceKey(줄 번호) → { src, timer }

  function _initTap(urls) {
    if (!_fxIn) return;
    _tapBus = new Tone.Gain(1).connect(_fxIn);
    if (_tapBufferSet) return;
    _tapReady = false;
    const set = _tapBufferSet = new Tone.ToneAudioBuffers({
      urls, baseUrl: '',
      onload: () => {
        if (set !== _tapBufferSet) return; // 로딩 도중 컨텍스트 교체로 폐기된 세트
        _tapSamples = Object.keys(urls).map(name => ({ midi: Tone.Frequency(name).toMidi(), buf: set.get(name) }));
        _tapReady = _tapSamples.length > 0;
      },
    });
  }

  function _tapEndVoice(voice, t, fade) {
    clearTimeout(voice.timer);
    try { voice.src.fadeOut = fade; voice.src.stop(t); } catch (e) {} // 이미 끝난 소스면 무시
  }

  // 탭 경로의 모든 울림을 fade(초) 동안 끊음
  function _tapStopAll(fade) {
    _artStopAll(fade);   // 주법 울림(artNote)도 같은 탭 버스라 같이
    if (!_tapVoices.size || typeof Tone === 'undefined') return;
    const t = Tone.immediate();
    _tapVoices.forEach(v => _tapEndVoice(v, t, fade));
    _tapVoices.clear();
  }

  // 탭 경로 하드컷 + 버스 폐기(panic·컨텍스트 교체용 — 이후 _init이 버스를 새로 만듦)
  function _tapDispose() {
    _tapVoices.forEach(v => clearTimeout(v.timer));
    _tapVoices.clear();
    _artVoices.clear();   // 주법 울림도 같은 버스 — 버스를 떼면 같이 끊김
    if (_tapBus) { try { _tapBus.disconnect(); _tapBus.dispose(); } catch (e) {} _tapBus = null; }
  }

  // voiceKey: 줄 번호(같은 키의 이전 음을 끊음), midi: MIDI 번호, velocity: 0~1(기본 1)
  function tapNote(voiceKey, midi, velocity) {
    if (typeof Tone === 'undefined' || !_tapReady || !_tapBus) return;
    if (typeof _sfxMarkPlayed === 'function') _sfxMarkPlayed();
    if (Tone.getContext().state !== 'running') { try { Tone.start(); } catch (e) {} } // 브라우저에서 오디오가 잠들어 있으면 깨움(앱은 해당 없음)
    if (_outGain) _outGain.gain.value = (typeof _getSfxMasterVolume === 'function') ? _getSfxMasterVolume() : 1; // 설정>사운드 마스터 볼륨
    const t = Tone.immediate();

    const prev = _tapVoices.get(voiceKey);
    if (prev) { _tapVoices.delete(voiceKey); _tapEndVoice(prev, t, TAP_RETRIGGER_FADE); }

    // 가장 가까운 샘플을 골라 재생 속도로 음높이를 맞춤(Tone.Sampler와 같은 방식)
    let base = _tapSamples[0];
    for (const smp of _tapSamples) if (Math.abs(midi - smp.midi) < Math.abs(midi - base.midi)) base = smp;
    const src = new Tone.ToneBufferSource({
      url: base.buf,
      playbackRate: Math.pow(2, (midi - base.midi) / 12),
      fadeIn: 0.005,
      fadeOut: TAP_RELEASE_FADE,
    }).connect(_tapBus);
    src.onended = () => {}; // 빈 함수라도 지정해야 Tone이 끝난 소스를 자동으로 dispose함
    src.start(t, 0, undefined, velocity ?? 1);

    const voice = { key: voiceKey, src, timer: null };
    voice.timer = setTimeout(() => { // 메인 샘플러와 같은 SUSTAIN_MS 뒤 자동 감쇄
      if (_tapVoices.get(voiceKey) === voice) _tapVoices.delete(voiceKey);
      _tapEndVoice(voice, Tone.immediate(), TAP_RELEASE_FADE);
    }, SUSTAIN_MS);
    _tapVoices.set(voiceKey, voice);
    return voice; // 렛링 OFF(누르는 동안만 울림)에서 손가락을 뗄 때 이 음만 끊기 위한 핸들
  }

  // tapNote가 돌려준 음 하나를 짧은 페이드로 끊음 — 그 사이 같은 줄을 다시 쳐서 이미 끊겼거나 다른 음으로 바뀌었으면 건드리지 않음.
  function tapRelease(voice) {
    if (!voice || typeof Tone === 'undefined') return;
    if (_tapVoices.get(voice.key) === voice) _tapVoices.delete(voice.key);
    _tapEndVoice(voice, Tone.immediate(), TAP_RELEASE_FADE);
  }

  // ── 주법 탭 경로: 해머링·풀링오프·슬라이드 (2026-11-20, 여정 노드20) ─────────────────────────
  // 소리 값은 docs/articulation-test.html에서 사용자가 귀로 확정한 것(2026-11-20):
  //   · 해머링·풀링오프·슬라이드는 새 샘플을 틀지 않는다 — 피크로 친 울림 하나의 재생 속도(음높이)만 바꿈(실제 기타처럼 진동 하나가 이어짐).
  //     새 음 샘플을 겹치면 피크 어택이 다시 나고, 같은 샘플 두 벌이 겹쳐 '솨악'(위상 간섭)이 생겨 기타에서 불가능한 소리가 됨(시험에서 확인, 폐기)
  //   · 손가락이 더하는 에너지 = 같은 울림을 그 순간 살짝 키우고(bump) 8kHz 위를 살짝 밝혔다가(bright) 되돌림.
  //     화이트노이즈 타격음·긁는 소리는 쓰지 않음(거슬림 — 사용자 판단). 밝아지는 대역을 2.5kHz로 내리면 인공적인 '음'이 생김
  //   · 풀링오프 = 앞 음의 배음(기음 ×1.5 위)을 아주 작게 남겨 바디 공명처럼. 개방현 도약은 더 길게
  //   · 슬라이드 = 지나가는 프렛마다 한 칸씩 음높이를 바꾸고 그 순간 음량을 살짝 꺼뜨림(잡음 없이)
  //   · 밴딩 없음(노드20 사용자 지정 — 나중에 생겨도 노드20에서는 쓰지 않음)
  // tap 경로의 버스·버퍼(_tapBus·_tapSamples)를 같이 씀 → panic()/_tapDispose·이탈(_tapStopAll)이 같이 끊음. 줄(key)마다 울림 하나.
  // at(초, 오디오 시계 — Tone.now()와 같은 시계)을 주면 그 시각에 예약(강의 시연), 없으면 지금
  const ART = {
    vel: 1, brightHz: 8000,
    hammer: { glide: 0.004, boost: 1.0, bump: 1.15, bright: 4, rise: 0.006, back: 0.12 },
    pull:   { glide: 0.004, boost: 1.05, bump: 1.25, bright: 2, rise: 0.005, back: 0.15, res: 0.03, resHp: 1.5, resTime: 0.6, resTimeOpen: 2.0 },
    slide:  { msPerFret: 45, smooth: 0.25, dip: 0.94, perFret: 0.95 },
  };
  const _artVoices = new Map();   // key → { src, g, shelf, base, buf, midi, level, t0, rate }
  function _artCtx() { return Tone.getContext().rawContext; }
  function _artAt(at) { const now = _artCtx().currentTime; return (typeof at === 'number' && at > now) ? at : now; }
  const _artRatio = (base, midi) => Math.pow(2, (midi - base) / 12);
  // 샘플 고르기 — phrase(이 동작에서 낼 음 전부)가 있으면 가장 멀리 옮겨야 하는 거리가 가장 작은 샘플(개방현 도약 12→0 등), 없으면 가장 가까운 샘플
  function _artBase(midi, phrase) {
    const notes = phrase && phrase.length ? phrase : [midi];
    const far = s => Math.max(...notes.map(n => Math.abs(n - s.midi)));
    return _tapSamples.reduce((a, b) => far(b) < far(a) ? b : a);
  }
  function _artEnd(v, t, fade) {
    const g = v.g.gain;
    fade = Math.max(fade, 0.002);
    try {
      if (g.cancelAndHoldAtTime) { g.cancelAndHoldAtTime(t); g.linearRampToValueAtTime(0, t + fade); }
      else g.setTargetAtTime(0, t, fade / 5);
      v.src.stop(t + fade + 0.05);
    } catch (e) {}
  }
  // 피크로 친 음(새 울림). 같은 key의 앞 울림은 짧게 끊음. opt: { at, phrase, vel }
  function artNote(key, midi, opt) {
    opt = opt || {};
    if (typeof Tone === 'undefined' || !_tapReady || !_tapBus) return null;
    if (typeof _sfxMarkPlayed === 'function') _sfxMarkPlayed();
    if (Tone.getContext().state !== 'running') { try { Tone.start(); } catch (e) {} }
    if (_outGain) _outGain.gain.value = ((typeof _getSfxMasterVolume === 'function') ? _getSfxMasterVolume() : 1) * _outTrim;
    const c = _artCtx(), t = _artAt(opt.at);
    const prev = _artVoices.get(key);
    if (prev) _artEnd(prev, t, TAP_RETRIGGER_FADE);
    const base = _artBase(midi, opt.phrase), buf = base.buf.get();
    const src = c.createBufferSource();
    src.buffer = buf;
    const rate = _artRatio(base.midi, midi);
    src.playbackRate.setValueAtTime(rate, t);
    const shelf = c.createBiquadFilter();
    shelf.type = 'highshelf'; shelf.frequency.value = ART.brightHz; shelf.gain.value = 0;
    const g = c.createGain();
    const vel = opt.vel ?? ART.vel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.003);
    src.connect(shelf); shelf.connect(g);
    Tone.connect(g, _tapBus);
    src.start(t);
    const v = { key, src, g, shelf, base: base.midi, buf, midi, level: vel, t0: t, rate };
    _artVoices.set(key, v);
    return v;
  }
  // 풀링오프 앞 음의 배음 공명 — 앞 음을 같은 높이·지금 울리는 위치로 한 벌 더 틀어 기음을 걷어내고(하이패스) 아주 작게 서서히 사라지게
  function _artRes(v, t, open) {
    const p = ART.pull, c = _artCtx();
    const src = c.createBufferSource();
    src.buffer = v.buf;
    src.playbackRate.setValueAtTime(v.rate, t);
    const hz = 440 * Math.pow(2, (v.midi - 69) / 12);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = hz * p.resHp; hp.Q.value = 0.7;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000; lp.Q.value = 0.5;
    const g = c.createGain();
    const lv = Math.max(v.level * p.res, 0.0002), len = open ? p.resTimeOpen : p.resTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(lv, t + 0.015);
    g.gain.setTargetAtTime(0, t + 0.015, len / 4);
    src.connect(hp); hp.connect(lp); lp.connect(g);
    Tone.connect(g, _tapBus);
    const pos = Math.min(Math.max(0, (t - v.t0) * v.rate), v.buf.duration - 0.05);   // 앞 음이 지금 울리고 있는 위치(근사)
    try { src.start(t, pos); src.stop(t + len + 0.3); } catch (e) {}
  }
  // 해머링(kind 'hammer')·풀링오프('pull') — key의 울림 하나에서 음높이만 바꿈. opt: { at, open(개방현으로 내려감 — 공명 길게) }
  function artLegato(key, midi, kind, opt) {
    opt = opt || {};
    const v = _artVoices.get(key), p = ART[kind];
    if (!v || !p) return;
    const t = _artAt(opt.at);
    if (kind === 'pull' && p.res > 0) _artRes(v, t, opt.open);
    const level = v.level * p.boost;
    v.rate = _artRatio(v.base, midi);
    v.src.playbackRate.setTargetAtTime(v.rate, t, p.glide / 3);
    v.g.gain.setTargetAtTime(level * p.bump, t, p.rise / 3);
    v.g.gain.setTargetAtTime(level, t + p.rise, p.back / 4);
    v.shelf.gain.setTargetAtTime(p.bright, t, p.rise / 3);
    v.shelf.gain.setTargetAtTime(0, t + p.rise, p.back / 4);
    v.midi = midi; v.level = level;
  }
  // 슬라이드 — key의 울림을 midi까지 한 칸(반음)씩. opt: { at, msPerFret } (지판을 끌 때는 프렛선을 넘을 때마다 한 칸씩 부름 → msPerFret 0에 가깝게)
  function artSlide(key, midi, opt) {
    opt = opt || {};
    const v = _artVoices.get(key);
    if (!v || midi === v.midi) return;
    const p = ART.slide, t = _artAt(opt.at);
    const n = Math.abs(midi - v.midi), dir = midi > v.midi ? 1 : -1;
    const step = (opt.msPerFret ?? p.msPerFret) / 1000;
    const tau = Math.max(step * p.smooth, 0.0008) / 2;
    for (let i = 1; i <= n; i++) {
      const tk = t + step * (i - 0.5);                // 프렛선을 넘는 순간
      v.rate = _artRatio(v.base, v.midi + dir * i);
      v.src.playbackRate.setTargetAtTime(v.rate, tk, tau);
      v.level *= p.perFret;                            // 마찰로 조금씩 줄어듦
      v.g.gain.setTargetAtTime(v.level * p.dip, tk, 0.002);
      v.g.gain.setTargetAtTime(v.level, tk + 0.006, 0.008);
    }
    v.midi = midi;
  }
  // key의 울림을 짧은 페이드로 끊음(손을 다 뗐을 때 — 사용자 지정 소프트컷). opt: { at, fade }
  function artStop(key, opt) {
    opt = opt || {};
    const v = _artVoices.get(key);
    if (!v || typeof Tone === 'undefined') return;
    _artVoices.delete(key);
    _artEnd(v, _artAt(opt.at), opt.fade ?? 0.03);
  }
  function _artStopAll(fade) {
    if (!_artVoices.size || typeof Tone === 'undefined') return;
    const t = _artCtx().currentTime;
    _artVoices.forEach(v => _artEnd(v, t, fade));
    _artVoices.clear();
  }

  // 화면을 떠나면(앱 전환·홈 버튼·페이지 이동) 탭으로 울리던 음을 즉시 끊음
  document.addEventListener('visibilitychange', () => { if (document.hidden) _tapStopAll(0.01); });
  window.addEventListener('pagehide', () => _tapStopAll(0.01));

  // 복귀 시 오디오 깨우기 (docs/ios-build.md §11 #11)
  // iOS는 앱을 백그라운드로 보내면 pagehide가 오고(안드로이드는 페이지 이동 때만 옴), 복귀 후에도 같은 문서가
  // 살아 있어 pagehide에서 건 destination.mute가 남아 무음이 됨. 오디오 컨텍스트도 interrupted로 남을 수 있음.
  function _wakeAudio() {
    if (typeof Tone === 'undefined') return;
    try { Tone.getDestination().mute = false; } catch (e) {}
    try { if (Tone.getContext().state !== 'running') Tone.start(); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) _wakeAudio(); });
  window.addEventListener('pageshow', _wakeAudio);
  // 앱 전환 없이 오래 켜둔 경우엔 위 복귀 이벤트가 안 오므로, 터치할 때마다 멈춰 있으면 다시 깨운다
  document.addEventListener('pointerdown', _ensureRunning, { capture: true, passive: true });

  // 즉시 전체 묵음 (잔향 없이 하드컷) — master gain 즉시 0 + 모든 보이스 release
  function panic() {
    if (_releaseTimer) { clearTimeout(_releaseTimer); _releaseTimer = null; }
    _outTrim = 1;   // 트림은 임시 균형용이라 하드컷하면 원래대로
    _lastNotes = [];
    _ready = false;
    // 오디오 그래프 즉시 절단 → 출력중·예약 사운드 즉시 묵음, 후 dispose + 재초기화
    try { if (_sampler)    _sampler.disconnect(); }    catch (e) {}
    try { if (_cutSampler) _cutSampler.disconnect(); } catch (e) {}
    try { if (_masterGain) _masterGain.disconnect(); } catch (e) {}
    _tapDispose(); // dot 탭 경로도 즉시 절단(_init이 버스를 다시 만듦)
    if (_cutSampler) { _cutSampler.dispose(); _cutSampler = null; }
    if (_cutFilter)  { _cutFilter.dispose();  _cutFilter = null; }
    if (_sampler)    { _sampler.dispose();    _sampler = null; }
    if (_ringGain)   { _ringGain.dispose();   _ringGain = null; }
    if (_masterGain) { _masterGain.dispose(); _masterGain = null; }
    if (_outGain)    { _outGain.dispose();    _outGain = null; }
    _init(); // 재초기화 (다음 재생 대비)
  }

  async function stop(options = {}) {
    if (_releaseTimer) { clearTimeout(_releaseTimer); _releaseTimer = null; }
    const fadeSeconds = options.fadeSeconds ?? STOP_FADE_SECONDS;
    _tapStopAll(fadeSeconds); // dot 탭으로 울리던 음도 같이 끊음
    if (!_sampler || !_lastNotes.length) return;
    _fadeOutOutput(fadeSeconds);
    _sampler.triggerRelease(_lastNotes, Tone.now());
    _lastNotes = [];
    if (options.wait) await _sleep(options.settleMs ?? STOP_SETTLE_MS);
  }

  // Tone.js 로드 완료 후 자동 초기화 (외부 스크립트 onload 이후 실행됨)
  //  샘플이 페이지에 이미 있으면(<script src="guitar-samples.js">) 예전처럼 DOMContentLoaded에 바로.
  //  없으면(지연 로드 화면) 첫 화면을 다 그린 뒤 한가할 때 불러와 초기화 — 그 전에 들어온 재생 요청은 대기했다가 준비되면 울림
  function _autoInit() {
    if (typeof GUITAR_SAMPLES !== 'undefined') { _init(); return; }
    const start = () => {
      if (window.requestIdleCallback) requestIdleCallback(_init, { timeout: 1500 });
      else setTimeout(_init, 300);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _autoInit);
  } else {
    _autoInit();
  }

  async function resume() { await withAudioWakeTimeout(Tone.start()); }   // iOS 복귀 직후 응답이 안 오는 경우가 있어 shared.js 공용 3초 제한

  // 설정>사운드 슬라이더 실시간 조절용 — 재생 중인 소리에 즉시 반영(컴프레서 뒤 최종단)
  function setOutputVolume(v) {
    if (!_outGain) return;
    const mv = Math.max(0, Math.min(1, (typeof v === 'number' ? v : 1)));
    _outGain.gain.value = mv * _outTrim;
  }

  // 기타 출력만 컴프레서 뒤에서 줄임/되돌림(0~1, 1 = 원래). 설정>사운드 마스터 볼륨과 곱해짐
  function setOutputTrim(v) {
    _outTrim = Math.max(0, Math.min(1, (typeof v === 'number' ? v : 1)));
    if (!_outGain) return;
    const mv = (typeof _getSfxMasterVolume === 'function') ? _getSfxMasterVolume() : 1;
    _outGain.gain.value = mv * _outTrim;
  }
  // 피아노 출력 게인(기본 0.6, 컴프레서를 거치지 않음). 샘플러를 새로 만들면(resetPiano·fadeOutPiano 뒤) 기본값으로 돌아감
  function setPianoGain(v) {
    if (_pianoGain && typeof v === 'number') _pianoGain.gain.value = Math.max(0, v);
  }

  // 외부 AudioContext와 동기화 (메트로놈 등) — lookAhead 0으로 지연 제거
  async function syncContext(externalCtx) {
    if (!externalCtx || typeof Tone === 'undefined') return;
    const toneCtx = new Tone.Context({ context: externalCtx, lookAhead: 0 });
    Tone.setContext(toneCtx);
    await withAudioWakeTimeout(Tone.start());
    // 샘플러 재생성
    _ready = false;
    _tapDispose();
    _tapBufferSet = null; _tapSamples = []; _tapReady = false;
    if (_cutSampler) { _cutSampler.dispose(); _cutSampler = null; }
    if (_cutFilter)  { _cutFilter.dispose();  _cutFilter = null; }
    if (_sampler) { _sampler.dispose(); _sampler = null; }
    if (_ringGain) { _ringGain.dispose(); _ringGain = null; }
    if (_masterGain) { _masterGain.dispose(); _masterGain = null; }
    if (_outGain)  { _outGain.dispose();  _outGain = null; }
    if (_pianoSynth) { _pianoSynth.dispose(); _pianoSynth = null; }
    if (_pianoMono)  { _pianoMono.dispose();  _pianoMono = null; }
    if (_pianoMakeup) { _pianoMakeup.dispose(); _pianoMakeup = null; }
    if (_pianoGain)  { _pianoGain.dispose();  _pianoGain = null; }
    _init();
  }

  // ── 피아노 코드 백킹 (스케일 튜토리얼 코드진행 시연 전용, 2026-09-30) ──
  // FluidR3_GM 사운드폰트(gleitz/midi-js-soundfonts) 실사용 — Salamander(콘서트그랜드 녹음)는 너무
  // 고급진 톤이라 반려, 순수 신스 합성은 가짜같다고 반려됨. FluidR3_GM은 범용 GM 사운드폰트라
  // Salamander보다 훨씬 평범한 "디지털 키보드" 톤(2026-09-30, 사용자 확정).
  let _pianoSynth   = null;
  let _pianoMono    = null; // 샘플이 스테레오(좌우 차이가 큼 — 2026-10-31 실측)라 모노로 합쳐 양쪽 똑같이 들리게
  let _pianoMakeup  = null; // 모노 합산으로 줄어드는 음량(약 3dB) 보정
  let _pianoGain    = null;
  let _pianoReady   = false;
  let _pianoPending = [];
  let _pianoGen     = 0; // resetPiano() 후 이전 샘플러의 늦은 onload가 새 상태를 덮어쓰지 않게
  function _initPiano() {
    if (_pianoSynth || typeof Tone === 'undefined') return;
    const gen = ++_pianoGen;
    _pianoGain = new Tone.Gain(0.6).toDestination();
    // 샘플러 → 모노 합산 → 음량 보정 → 출력 게인. Tone.Mono가 없는 구버전이면 기존처럼 바로 연결(폴백)
    let _pianoOut = _pianoGain;
    if (typeof Tone.Mono === 'function') {
      _pianoMakeup = new Tone.Gain(1.4).connect(_pianoGain);
      _pianoMono = new Tone.Mono().connect(_pianoMakeup);
      _pianoOut = _pianoMono;
    }
    _pianoSynth = new Tone.Sampler({
      // 이 사운드폰트는 흰건반(자연음)만 샘플로 제공함(2026-09-30 확인, #/b 샘플 전부 404) —
      // 자연음만 앵커로 주면 Sampler가 나머지(#/b)는 가장 가까운 샘플을 자동 피치시프트해서 재생.
      urls: {
        C3: 'C3.mp3', D3: 'D3.mp3', E3: 'E3.mp3', F3: 'F3.mp3', G3: 'G3.mp3', A3: 'A3.mp3', B3: 'B3.mp3',
        C4: 'C4.mp3', D4: 'D4.mp3', E4: 'E4.mp3', F4: 'F4.mp3', G4: 'G4.mp3', A4: 'A4.mp3',
      },
      baseUrl: 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/acoustic_grand_piano-mp3/', // jsdelivr @gh-pages 버전태그의 '@'이 어딘가에서 encodeURIComponent(%40)되며 400 발생 — GitHub Pages 원본 직결로 우회(2026-09-30)
      release: 1,
      onload: () => {
        if (gen !== _pianoGen) return;
        _pianoReady = true;
        _pianoPending.forEach(fn => fn());
        _pianoPending = [];
      },
    }).connect(_pianoOut);
  }
  // midis: MIDI 배열(코드 구성음), duration: 초(triggerAttackRelease 지속시간)
  // time: 절대 오디오 시각(초, 미지정 시 지금) — 백킹 트랙처럼 미리 예약할 때 사용. velocity: 0~1(미지정 시 Tone 기본)
  function playPianoChord(midis, duration, time, velocity) {
    if (typeof Tone === 'undefined') return;
    _initPiano();
    const run = () => _pianoSynth.triggerAttackRelease(midis.map(midiToName), duration ?? 1.5, time ?? Tone.now(), velocity);
    if (_pianoReady) run(); else _pianoPending.push(run);
  }
  // ── 베이스 기타 (백킹 트랙 전용) — 피아노와 같은 FluidR3_GM 서버의 핑거 일렉베이스 ──
  let _bassSynth   = null;
  let _bassGain    = null;
  let _bassReady   = false;
  let _bassPending = [];
  let _bassGen     = 0;
  function _initBass() {
    if (_bassSynth || typeof Tone === 'undefined') return;
    const gen = ++_bassGen;
    _bassGain = new Tone.Gain(1.0).toDestination();
    _bassSynth = new Tone.Sampler({
      urls: { E1: 'E1.mp3', A1: 'A1.mp3', C2: 'C2.mp3', E2: 'E2.mp3', G2: 'G2.mp3' }, // 나머지 음은 Sampler가 가까운 샘플을 피치시프트
      baseUrl: 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/electric_bass_finger-mp3/',
      release: 0.3,
      onload: () => {
        if (gen !== _bassGen) return;
        _bassReady = true;
        _bassPending.forEach(fn => fn());
        _bassPending = [];
      },
    }).connect(_bassGain);
  }
  // midi: 한 음, duration: 초, time: 절대 오디오 시각(미리 예약), velocity: 0~1
  // gain: 이 음의 음량 배율(기본 1, 1 초과 가능 — 강세용). velocity는 1을 못 넘으므로 출력 게인을 이 음 시작 시각에 맞춰 바꿈(다음 음에서 다시 덮어씀)
  function playBassNote(midi, duration, time, velocity, gain) {
    if (typeof Tone === 'undefined') return;
    _initBass();
    const run = () => {
      const t = time ?? Tone.now();
      if (_bassGain) _bassGain.gain.setValueAtTime(gain ?? 1, t);
      _bassSynth.triggerAttackRelease(midiToName(midi), duration ?? 1, t, velocity);
    };
    if (_bassReady) run(); else _bassPending.push(run);
  }
  function bassReady() {
    if (typeof Tone === 'undefined') return Promise.resolve();
    _initBass();
    return _bassReady ? Promise.resolve() : new Promise(res => _bassPending.push(res));
  }
  // 즉각 무음 + 초기화 (resetPiano와 동일 방식)
  function resetBass() {
    _bassGen++;
    if (_bassSynth) { try { _bassSynth.dispose(); } catch (e) {} _bassSynth = null; }
    if (_bassGain)  { try { _bassGain.dispose();  } catch (e) {} _bassGain  = null; }
    _bassReady = false;
    _bassPending = [];
    _initBass();
  }
  // 피아노 샘플 로드 완료 시 resolve — 예약 재생(백킹 트랙)은 로딩 끝난 뒤에 시작해야 시각이 어긋나지 않음
  function pianoReady() {
    if (typeof Tone === 'undefined') return Promise.resolve();
    _initPiano();
    return _pianoReady ? Promise.resolve() : new Promise(res => _pianoPending.push(res));
  }
  function stopPiano() {
    if (_pianoSynth) _pianoSynth.releaseAll();
  }
  // 즉각 무음 + 초기화 — releaseAll은 release(1s) 꼬리와 미리 예약된 코드가 남아서, 샘플러를 통째로 폐기하고
  // 새로 만듦(샘플은 브라우저 캐시라 재로딩 빠름). 백킹 트랙 정지용.
  function resetPiano() {
    _pianoGen++;
    if (_pianoSynth) { try { _pianoSynth.dispose(); } catch (e) {} _pianoSynth = null; }
    if (_pianoMono)  { try { _pianoMono.dispose();  } catch (e) {} _pianoMono  = null; }
    if (_pianoMakeup) { try { _pianoMakeup.dispose(); } catch (e) {} _pianoMakeup = null; }
    if (_pianoGain)  { try { _pianoGain.dispose();  } catch (e) {} _pianoGain  = null; }
    _pianoReady = false;
    _pianoPending = [];
    _initPiano(); // 다음 재생 대비 미리 로드
  }
  // 짧은 페이드로 끄고(기본 60ms, 기타 stop()과 동일) 샘플러를 폐기·재초기화 — 정상 진행 중 소리를 끊을 때
  // (resetPiano는 하드컷이라 뚝 끊김, stopPiano는 release 1s 꼬리가 남음). 페이드 도중 resetPiano가 따로 불리면 gen이 달라 건너뜀.
  function fadeOutPiano(seconds = 0.06) {
    if (!_pianoSynth || !_pianoGain) return;
    const gen = _pianoGen;
    try { _pianoGain.gain.rampTo(0, seconds); } catch (e) {}
    setTimeout(() => { if (gen === _pianoGen) resetPiano(); }, seconds * 1000 + 20);
  }
  // CDN 샘플 로딩을 미리 시작 — playPianoChord() 첫 호출 시점에 로딩 지연으로 백킹이
  // 늦게 울리는 문제 방지(호출부에서 데모 시작 전 미리 불러둠)
  function warmupPiano() {
    if (typeof Tone === 'undefined') return;
    _initPiano();
  }

  return { playChord, strumNotes, strumAt, strumAtCut, cutAt, playNote, tapNote, tapRelease, artNote, artLegato, artSlide, artStop, stop, panic, ready, resume, syncContext, setOutputVolume, setOutputTrim, setPianoGain, STRUM_INTERVAL_SAMPLE, playPianoChord, pianoReady, stopPiano, resetPiano, fadeOutPiano, warmupPiano, playBassNote, bassReady, resetBass };
})();
