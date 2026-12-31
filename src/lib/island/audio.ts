/**
 * 봉봉 아일랜드 Phase 11 — Web Audio API 코드 합성 사운드 (GDD §12 · §10-G ⑦).
 *
 * 외부 MP3 없이 오실레이터·노이즈·필터만으로 소리를 만든다(용량·저작권 걱정 0):
 *  - BGM: 섬나라 관광지 루프 — 우쿨렐레풍 스트럼 + 스틸드럼/마림바풍 멜로디 + 셰이커(C → G → Am → F, 96 BPM 8분음표 8마디). **배속(1x/2x/4x)과 무관하게 항상 1x 고정**
 *    (`bgmStepSeconds` 는 게임 배속을 받지 않는다 — GDD §12).
 *  - 환경음: 파도 · 바람 · 새소리 · 귀뚜라미 · 비 — 시간대(`lighting`)와 날씨(`weather`)·계절에 따라
 *    섞이는 정도가 바뀐다(`ambientMixFor`).
 *  - 효과음: 코인 · 배치 · 철거 · 레벨업 · 채집 · 청소 · 터치 보상 · 배 뱃고동 · 알림 · 엔딩.
 *
 * 안전 규칙:
 *  - `AudioContext` 는 사용자 제스처(첫 탭·키) 뒤 `unlock()` 때만 만든다(iOS Safari 자동재생 차단 대응).
 *  - 브라우저가 오디오를 막거나 꺼져 있어도 예외를 밖으로 던지지 않는다 — 실패는 조용히 세기만 한다(콘솔 오류 0).
 *  - 탭 숨김(`visibilitychange`) · 섬 화면 이탈(언마운트) 시 오디오를 자동으로 멈춘다(`setHidden` / `setActive`).
 *  - `prefers-reduced-motion` 이면 새소리·귀뚜라미 같은 움직이는 환경음 타격을 끈다.
 *  - 설정은 `state.settings.sound` 에 저장·복원된다(`SoundSettings`).
 */
import type { Lighting, Season, SoundSettings, WeatherKind } from './types';

/** 볼륨 기본값 — GDD §10-G ⑦: BGM 70 · 효과음 80 (마스터 100 · 환경음 60) */
export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  enabled: true,
  bgm: true,
  sfx: true,
  ambient: true,
  volume: 100,
  bgmVolume: 70,
  sfxVolume: 80,
  ambientVolume: 60,
};

/** BGM 템포 — 게임 배속과 무관한 고정 1x 템포 (GDD §12) */
export const BGM_BPM = 96;
/** 8분음표 한 칸 길이(초) — `bgmStepSeconds` 가 게임 배속을 받지 않으므로 2x/4x 에서도 그대로다 */
export const BGM_STEP_SECONDS = 60 / BGM_BPM / 2;

/** 게임 배속이 무엇이든 BGM 한 칸 길이는 항상 같다 (1x 고정) */
export function bgmStepSeconds(_gameSpeed?: number): number {
  return BGM_STEP_SECONDS;
}

export function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** 0~100 볼륨 → 0~1 게인 (사람 귀에 자연스러운 제곱 곡선) */
export function gainFromVolume(volume: number): number {
  const v = clampVolume(volume, 0) / 100;
  return v <= 0 ? 0 : Math.round(v * v * 1000) / 1000;
}

/** 마스터 게인 — 꺼져 있으면 0 */
export function effectiveMasterGain(settings: SoundSettings): number {
  if (!settings.enabled) return 0;
  return gainFromVolume(settings.volume);
}

/** BGM·효과음·환경음 각 레이어 게인 (0~1) — 마스터 × 해당 토글 × 볼륨 */
export function layerGain(settings: SoundSettings, layer: 'bgm' | 'sfx' | 'ambient'): number {
  const master = effectiveMasterGain(settings);
  if (master <= 0) return 0;
  if (!settings[layer]) return 0;
  const vol =
    layer === 'bgm' ? settings.bgmVolume : layer === 'sfx' ? settings.sfxVolume : settings.ambientVolume;
  return Math.round(master * gainFromVolume(vol) * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/* 환경음 믹스 — 시간대 · 날씨 · 계절                                    */
/* ------------------------------------------------------------------ */

export const AMBIENT_LAYERS = ['waves', 'wind', 'birds', 'crickets', 'rain'] as const;
export type AmbientLayer = (typeof AMBIENT_LAYERS)[number];
export type AmbientMix = Record<AmbientLayer, number>;

const round2 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;

/**
 * 지금 시간대·날씨·계절에 맞는 환경음 세기(0~1).
 *  - 파도: 늘 조금씩, 비·바람이면 조금 더 거세게
 *  - 바람: 바람 날씨에 크게, 비 오는 날 조금
 *  - 새소리: 아침·낮에 크게, 밤·새벽엔 0 · 비/눈/흐림이면 작게 · 겨울엔 드물게
 *  - 귀뚜라미: 저녁부터 새벽까지, 비·눈이면 0
 *  - 비: 비 날씨에 크게, 눈 날씨엔 작게(눈 내리는 소리)
 */
export function ambientMixFor(lighting: Lighting, weather: WeatherKind, season: Season): AmbientMix {
  const night = lighting === 'night';
  const dawn = lighting === 'dawn';
  const evening = lighting === 'evening';
  const morning = lighting === 'morning';
  const day = lighting === 'day';

  const wet = weather === 'rain';
  const snow = weather === 'snow';
  const windy = weather === 'wind';

  const waves = 0.42 + (wet ? 0.12 : 0) + (windy ? 0.14 : 0) + (night || dawn ? 0.06 : 0);
  const wind = 0.16 + (windy ? 0.55 : 0) + (wet || snow ? 0.1 : 0) + (night || dawn ? 0.04 : 0);

  let birds = morning ? 0.5 : day ? 0.55 : evening ? 0.25 : 0;
  if (wet || snow) birds *= 0.2;
  else if (weather === 'cloudy') birds *= 0.5;
  if (season === 'winter') birds *= 0.35;
  else if (season === 'autumn') birds *= 0.75;
  else if (season === 'summer') birds *= 1;

  let crickets = evening ? 0.28 : night ? 0.62 : dawn ? 0.45 : 0;
  if (wet || snow) crickets = 0;
  if (season === 'winter') crickets *= 0.35;

  const rain = wet ? 0.34 : snow ? 0.14 : weather === 'cloudy' ? 0.02 : 0; // 추적추적 — 시끄럽지 않게 낮게

  return {
    waves: round2(waves),
    wind: round2(wind),
    birds: round2(birds),
    crickets: round2(crickets),
    rain: round2(rain),
  };
}

/* ------------------------------------------------------------------ */
/* 효과음                                                                */
/* ------------------------------------------------------------------ */

export const SFX_KINDS = [
  'coin',
  'place',
  'demolish',
  'levelup',
  'gather',
  'clean',
  'touchReward',
  'boatHorn',
  'notify',
  'ending',
] as const;
export type SfxKind = (typeof SFX_KINDS)[number];

export function isSfxKind(value: unknown): value is SfxKind {
  return typeof value === 'string' && (SFX_KINDS as readonly string[]).includes(value);
}

export interface SfxSpec {
  /** [주파수 Hz, 시작 오프셋(초), 길이(초), 파형, 세기] 목록 */
  notes: [number, number, number, OscillatorType, number][];
}

const SFX_SPECS: Record<SfxKind, SfxSpec> = {
  coin: {
    notes: [
      [988, 0, 0.09, 'triangle', 0.24],
      [1319, 0.07, 0.16, 'triangle', 0.22],
    ],
  },
  place: {
    notes: [
      [196, 0, 0.14, 'triangle', 0.3],
      [392, 0.02, 0.08, 'sine', 0.14],
    ],
  },
  demolish: {
    notes: [
      [320, 0, 0.12, 'sawtooth', 0.16],
      [110, 0.05, 0.22, 'triangle', 0.26],
    ],
  },
  levelup: {
    notes: [
      [523.25, 0, 0.14, 'triangle', 0.2],
      [659.25, 0.09, 0.14, 'triangle', 0.2],
      [783.99, 0.18, 0.14, 'triangle', 0.2],
      [1046.5, 0.27, 0.3, 'triangle', 0.22],
    ],
  },
  gather: {
    notes: [
      [520, 0, 0.07, 'sine', 0.2],
      [700, 0.05, 0.1, 'sine', 0.18],
    ],
  },
  clean: {
    notes: [
      [760, 0, 0.07, 'sine', 0.16],
      [960, 0.06, 0.12, 'sine', 0.16],
    ],
  },
  touchReward: {
    notes: [
      [987.77, 0, 0.1, 'triangle', 0.22],
      [1318.5, 0.08, 0.1, 'triangle', 0.22],
      [1567.98, 0.16, 0.28, 'triangle', 0.24],
    ],
  },
  boatHorn: {
    notes: [
      [110, 0, 0.7, 'triangle', 0.28],
      [164.81, 0.02, 0.65, 'sine', 0.16],
    ],
  },
  notify: {
    notes: [
      [783.99, 0, 0.12, 'sine', 0.2],
      [987.77, 0.11, 0.22, 'sine', 0.2],
    ],
  },
  ending: {
    notes: [
      [523.25, 0, 0.16, 'triangle', 0.22],
      [659.25, 0.12, 0.16, 'triangle', 0.22],
      [783.99, 0.24, 0.16, 'triangle', 0.22],
      [1046.5, 0.36, 0.2, 'triangle', 0.24],
      [1318.5, 0.5, 0.45, 'triangle', 0.26],
    ],
  },
};

export function sfxSpecFor(kind: SfxKind): SfxSpec {
  return SFX_SPECS[kind];
}

/* ------------------------------------------------------------------ */
/* BGM 루프 — 섬나라 관광지풍 8마디 8분음표 64칸 (항상 1x 템포)          */
/* 우쿨렐레 스트럼 + 스틸드럼/마림바 멜로디 + 셰이커, 밝은 C장조          */
/* ------------------------------------------------------------------ */

/** 마디별 코드 (MIDI 음번호) — C · G · Am · F 두 번, 마지막은 G 로 돌아간다 */
const BGM_CHORDS: number[][] = [
  [60, 64, 67, 72], // C
  [59, 62, 67, 71], // G
  [57, 60, 64, 69], // Am
  [57, 60, 65, 69], // F
  [60, 64, 67, 72], // C
  [59, 62, 67, 71], // G
  [57, 60, 65, 69], // F
  [59, 62, 67, 74], // G
];

/** 마디별 멜로디 8칸 (MIDI 음번호, null 은 쉼) — 스틸드럼풍 펜타토닉 */
const BGM_MELODY: (number | null)[][] = [
  [76, null, 79, 76, 74, null, 72, null],
  [74, null, 71, null, 74, 79, null, 74],
  [76, null, 72, 76, 81, null, 76, null],
  [77, null, 76, 72, 74, null, 72, null],
  [76, null, 79, 76, 81, null, 79, 76],
  [74, null, 79, null, 74, 71, null, 74],
  [77, 76, null, 72, 74, null, 69, null],
  [71, null, 74, null, 79, null, null, null],
];

export const BGM_LOOP_STEPS = BGM_CHORDS.length * 8;

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export interface BgmStepNote {
  freq: number;
  /** 베이스 · 우쿨렐레 스트럼 · 스틸드럼 멜로디 · 셰이커 */
  role: 'bass' | 'ukulele' | 'melody' | 'shaker';
  /** 0~1 상대 세기 */
  gain: number;
  /** 칸 시작에서 늦추는 시간(초) — 스트럼이 줄을 긁듯 번지는 간격 */
  offset?: number;
}

/** BGM 한 칸(8분음표)에서 울릴 음 — 순수 함수라 배속과 무관함을 단위 검사로 확인한다 */
export function bgmStepNotes(step: number): BgmStepNote[] {
  const s = ((Math.round(step) % BGM_LOOP_STEPS) + BGM_LOOP_STEPS) % BGM_LOOP_STEPS;
  const bar = Math.floor(s / 8);
  const beat = s % 8;
  const chord = BGM_CHORDS[bar];
  const out: BgmStepNote[] = [];
  // 베이스 — 1·3박 루트, 2·4박은 가볍게 5도
  if (beat === 0 || beat === 4) out.push({ freq: midiToFreq(chord[0] - 24), role: 'bass', gain: 0.32 });
  if (beat === 2 || beat === 6) out.push({ freq: midiToFreq(chord[2] - 24), role: 'bass', gain: 0.18 });
  // 우쿨렐레 스트럼 — 매 박 코드음을 아래→위(엇박은 위→아래)로 긁는다
  const order = beat % 2 === 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
  order.forEach((idx, i) => {
    out.push({ freq: midiToFreq(chord[idx]), role: 'ukulele', gain: beat % 2 === 0 ? 0.11 : 0.085, offset: i * 0.016 });
  });
  // 셰이커 — 8분음표마다, 엇박을 조금 세게
  out.push({ freq: 0, role: 'shaker', gain: beat % 2 === 0 ? 0.05 : 0.09 });
  const mel = BGM_MELODY[bar][beat];
  if (mel !== null) out.push({ freq: midiToFreq(mel), role: 'melody', gain: 0.16 });
  return out;
}

/* ------------------------------------------------------------------ */
/* 엔진 — 브라우저에서만 실제 소리를 낸다 (없으면 조용히 아무것도 안 함)     */
/* ------------------------------------------------------------------ */

export interface AudioScene {
  lighting: Lighting;
  weather: WeatherKind;
  season: Season;
}

export interface IslandAudioDebug {
  supported: boolean;
  contextState: 'none' | 'suspended' | 'running' | 'closed' | 'interrupted';
  unlocked: boolean;
  hidden: boolean;
  active: boolean;
  reduceMotion: boolean;
  bgmStepSeconds: number;
  bgmBpm: number;
  bgmRunning: boolean;
  scene: AudioScene;
  ambient: AmbientMix;
  layers: Record<AmbientLayer, number>;
  sfxPlayed: number;
  lastSfx: SfxKind | null;
  errors: number;
  settings: SoundSettings;
}

type AudioCtxCtor = new () => AudioContext;

function audioContextCtor(): AudioCtxCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  const ctor = w.AudioContext ?? w.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

function prefersReducedMotionNow(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  } catch {
    return false;
  }
}

export class IslandAudio {
  private settings: SoundSettings = { ...DEFAULT_SOUND_SETTINGS };
  private scene: AudioScene = { lighting: 'day', weather: 'sunny', season: 'spring' };
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private layerNodes: Partial<Record<AmbientLayer, { gain: GainNode }>> = {};
  private noiseBuffer: AudioBuffer | null = null;
  private timers: ReturnType<typeof setInterval>[] = [];
  private unlocked = false;
  private hidden = false;
  private active = true;
  private reduceMotion = false;
  private bgmRunning = false;
  private bgmStepIndex = 0;
  private nextBgmTime = 0;
  private nextBirdAt = 0;
  private nextCricketAt = 0;
  private nextRainDropAt = 0;
  private sfxPlayed = 0;
  private lastSfx: SfxKind | null = null;
  private errors = 0;
  private listeners = new Set<() => void>();
  private gestureCleanup: (() => void) | null = null;

  constructor(settings?: Partial<SoundSettings>) {
    if (settings) this.settings = { ...DEFAULT_SOUND_SETTINGS, ...settings };
    this.reduceMotion = prefersReducedMotionNow();
  }

  /* ---------- 구독 (화면 상태 표시용) ---------- */

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        /* 화면 구독자 오류는 소리와 상관없이 무시 */
      }
    }
  }

  /* ---------- 설정 · 장면 ---------- */

  setSettings(raw: Partial<SoundSettings> | SoundSettings): void {
    const prev = this.settings;
    const merged: SoundSettings = {
      enabled: raw.enabled !== false,
      bgm: raw.bgm !== false,
      sfx: raw.sfx !== false,
      ambient: raw.ambient !== false,
      volume: clampVolume(raw.volume, prev.volume),
      bgmVolume: clampVolume(raw.bgmVolume, prev.bgmVolume),
      sfxVolume: clampVolume(raw.sfxVolume, prev.sfxVolume),
      ambientVolume: clampVolume(raw.ambientVolume, prev.ambientVolume),
    };
    const same =
      merged.enabled === prev.enabled &&
      merged.bgm === prev.bgm &&
      merged.sfx === prev.sfx &&
      merged.ambient === prev.ambient &&
      merged.volume === prev.volume &&
      merged.bgmVolume === prev.bgmVolume &&
      merged.sfxVolume === prev.sfxVolume &&
      merged.ambientVolume === prev.ambientVolume;
    const enabledChanged = merged.enabled !== prev.enabled;
    this.settings = merged;
    if (!same) {
      this.applyGains();
      if (enabledChanged) this.syncContextState();
      else this.syncScheduler();
      this.notify();
    }
  }

  getSettings(): SoundSettings {
    return { ...this.settings };
  }

  setScene(scene: Partial<AudioScene>): void {
    const next = { ...this.scene, ...scene };
    if (
      next.lighting === this.scene.lighting &&
      next.weather === this.scene.weather &&
      next.season === this.scene.season
    ) {
      return;
    }
    this.scene = next;
    this.applyAmbientMix();
    this.notify();
  }

  setReducedMotion(reduce: boolean): void {
    if (this.reduceMotion === reduce) return;
    this.reduceMotion = reduce;
    if (reduce) this.nextBirdAt = 0;
    this.applyAmbientMix();
    this.syncScheduler();
    this.notify();
  }

  /** 탭 숨김 · 섬 화면 이탈 — 오디오를 멈추고(서스펜드) 다시 돌아오면 이어 흐른다 */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.syncContextState();
    this.notify();
  }

  /** 섬 화면에 있는지 (언마운트 시 false → 자동 pause) */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.syncContextState();
    this.notify();
  }

  private shouldSound(): boolean {
    return this.unlocked && !this.hidden && this.active && this.settings.enabled;
  }

  private syncContextState(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (!this.shouldSound()) {
        this.stopScheduler();
        if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
      } else {
        if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
        this.applyGains();
        this.applyAmbientMix();
        this.startScheduler();
      }
    } catch {
      this.errors += 1;
    }
  }

  /** 사용자 제스처에서 호출 — AudioContext 를 만들고 깨운다 (iOS Safari 필수) */
  unlock(): boolean {
    const Ctor = audioContextCtor();
    if (!Ctor) return false;
    try {
      if (!this.ctx) {
        const ctx = new Ctor();
        this.ctx = ctx;
        const master = ctx.createGain();
        master.gain.value = 1;
        master.connect(ctx.destination);
        this.master = master;
        const bgm = ctx.createGain();
        bgm.gain.value = 0;
        bgm.connect(master);
        this.bgmGain = bgm;
        const sfx = ctx.createGain();
        sfx.gain.value = 0;
        sfx.connect(master);
        this.sfxGain = sfx;
        const amb = ctx.createGain();
        amb.gain.value = 0;
        amb.connect(master);
        this.ambientGain = amb;
        this.buildAmbientNodes();
        this.nextBgmTime = ctx.currentTime + 0.08;
        this.bgmStepIndex = 0;
      }
      this.unlocked = true;
      this.reduceMotion = prefersReducedMotionNow();
      this.applyGains();
      this.applyAmbientMix();
      if (this.shouldSound()) {
        if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
        this.startScheduler();
      }
      this.notify();
      return true;
    } catch {
      this.errors += 1;
      return false;
    }
  }

  /** 첫 탭·키 입력에 한 번 깨우고, 탭 숨김 뒤 돌아올 때 다시 깨울 수 있게 등록 */
  attachGestureUnlock(target: EventTarget | null = typeof window !== 'undefined' ? window : null): () => void {
    if (!target) return () => undefined;
    if (this.gestureCleanup) return this.gestureCleanup;
    const handler = () => {
      const state: string = this.ctx ? String(this.ctx.state) : 'none';
      if (!this.unlocked || state === 'suspended' || state === 'interrupted') {
        if (this.settings.enabled) this.unlock();
      }
      if (!document.hidden && !this.hidden && this.active && this.unlocked && this.ctx && state !== 'running') {
        this.syncContextState();
      }
    };
    const events = ['pointerdown', 'touchstart', 'keydown'] as const;
    for (const ev of events) target.addEventListener(ev, handler, { passive: true });
    const cleanup = () => {
      for (const ev of events) target.removeEventListener(ev, handler);
      this.gestureCleanup = null;
    };
    this.gestureCleanup = cleanup;
    if (typeof window !== 'undefined') {
      (window as unknown as { __islAudioDebug?: () => IslandAudioDebug }).__islAudioDebug = () => this.debug();
    }
    return cleanup;
  }

  /* ---------- 게인 · 노드 ---------- */

  private applyGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const masterGain = effectiveMasterGain(this.settings);
      this.master?.gain.setTargetAtTime(masterGain, ctx.currentTime, 0.03);
      this.bgmGain?.gain.setTargetAtTime(layerGain(this.settings, 'bgm'), ctx.currentTime, 0.05);
      this.sfxGain?.gain.setTargetAtTime(layerGain(this.settings, 'sfx'), ctx.currentTime, 0.03);
      this.ambientGain?.gain.setTargetAtTime(layerGain(this.settings, 'ambient'), ctx.currentTime, 0.05);
    } catch {
      this.errors += 1;
    }
  }

  private noise(): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    try {
      //  결정적 잡음 — 같은 소리가 재현되도록 씨앗을 고정
      const length = Math.floor(ctx.sampleRate * 2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 1234567;
      for (let i = 0; i < length; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 0xffffffff) * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      this.errors += 1;
      return null;
    }
  }

  private buildAmbientNodes(): void {
    const ctx = this.ctx;
    const amb = this.ambientGain;
    const buffer = this.noise();
    if (!ctx || !amb || !buffer) return;
    try {
      const makeLayer = (filterType: BiquadFilterType, freq: number, q: number) => {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(amb);
        src.start();
        return { gain };
      };
      this.layerNodes.waves = makeLayer('lowpass', 430, 0.6);
      this.layerNodes.wind = makeLayer('bandpass', 620, 0.8);
      this.layerNodes.rain = makeLayer('lowpass', 850, 0.4); // 고역 노이즈를 깎아 부드러운 추적추적 질감으로
    } catch {
      this.errors += 1;
    }
  }

  private ambientMixNow(): AmbientMix {
    const base = ambientMixFor(this.scene.lighting, this.scene.weather, this.scene.season);
    if (!this.reduceMotion) return base;
    //  움직임 줄이기 — 주기적으로 튀는 생물 소리는 끄고 잔잔한 물·바람만 남긴다
    return { ...base, birds: 0, crickets: 0 };
  }

  private applyAmbientMix(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const mix = this.ambientMixNow();
    try {
      for (const layer of ['waves', 'wind', 'rain'] as const) {
        const node = this.layerNodes[layer];
        if (!node) continue;
        node.gain.gain.setTargetAtTime(mix[layer] * (layer === 'rain' ? 0.3 : 0.5), ctx.currentTime, 0.4);
      }
    } catch {
      this.errors += 1;
    }
  }

  /* ---------- 스케줄러 ---------- */

  private syncScheduler(): void {
    if (this.shouldSound()) this.startScheduler();
    else this.stopScheduler();
  }

  private startScheduler(): void {
    if (this.timers.length > 0) return;
    if (!this.ctx || !this.shouldSound()) return;
    const timer = setInterval(() => this.tick(), 180);
    this.timers = [timer];
  }

  private stopScheduler(): void {
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
    this.bgmRunning = false;
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.shouldSound()) return;
    try {
      const now = ctx.currentTime;
      // BGM — 1x 고정 템포. 다음 0.6초 안에 들어올 음을 미리 예약한다
      if (this.settings.bgm && this.bgmGain) {
        this.bgmRunning = true;
        if (this.nextBgmTime < now) this.nextBgmTime = now + 0.05;
        let guard = 0;
        while (this.nextBgmTime < now + 0.6 && guard < 12) {
          this.scheduleBgmStep(this.bgmStepIndex, this.nextBgmTime);
          this.bgmStepIndex = (this.bgmStepIndex + 1) % BGM_LOOP_STEPS;
          this.nextBgmTime += bgmStepSeconds();
          guard += 1;
        }
      } else {
        this.bgmRunning = false;
      }

      // 환경음 — 시간대·날씨에 맞게 게인을 천천히 흔들고, 새·귀뚜라미 소리를 간격으로 낸다
      const mix = this.ambientMixNow();
      if (this.settings.ambient && this.ambientGain) {
        const swell = 0.78 + 0.22 * Math.sin(now * 0.55);
        for (const layer of ['waves', 'wind', 'rain'] as const) {
          const node = this.layerNodes[layer];
          if (!node) continue;
          const wobble = layer === 'waves' ? swell : 0.88 + 0.12 * Math.sin(now * 0.9 + (layer === 'wind' ? 1.3 : 2.1));
          node.gain.gain.setTargetAtTime(mix[layer] * (layer === 'rain' ? 0.3 : 0.5) * wobble, now, 0.25);
        }
        if (mix.birds > 0.04) {
          if (this.nextBirdAt === 0) this.nextBirdAt = now + 1.2;
          if (now >= this.nextBirdAt) {
            this.playBirdChirp(now, mix.birds);
            this.nextBirdAt = now + (this.reduceMotion ? 9 : 2.8 + Math.random() * 2.8);
          }
        } else {
          this.nextBirdAt = 0;
        }
        if (mix.crickets > 0.04) {
          if (this.nextCricketAt === 0) this.nextCricketAt = now + 0.8;
          if (now >= this.nextCricketAt) {
            this.playCricket(now, mix.crickets);
            this.nextCricketAt = now + (this.reduceMotion ? 9 : 1.0 + Math.random() * 0.9);
          }
        } else {
          this.nextCricketAt = 0;
        }
        // 비 — 간헐적 물방울 똑똑 소리 (추적추적)
        if (mix.rain > 0.1) {
          if (this.nextRainDropAt === 0) this.nextRainDropAt = now + 0.6;
          if (now >= this.nextRainDropAt) {
            this.playRainDrop(now, mix.rain);
            this.nextRainDropAt = now + (this.reduceMotion ? 4 : 0.7 + Math.random() * 1.6);
          }
        } else {
          this.nextRainDropAt = 0;
        }
      }
    } catch {
      this.errors += 1;
    }
  }

  private scheduleBgmStep(step: number, when: number): void {
    const ctx = this.ctx;
    const out = this.bgmGain;
    if (!ctx || !out) return;
    for (const note of bgmStepNotes(step)) {
      const start = when + (note.offset ?? 0);
      try {
        if (note.role === 'shaker') {
          const buffer = this.noise();
          if (!buffer) continue;
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.value = 6500;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(note.gain * 0.5, start + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
          src.connect(filter);
          filter.connect(gain);
          gain.connect(out);
          src.start(start, (step % 16) * 0.11);
          src.stop(start + 0.12);
          continue;
        }
        // 우쿨렐레: 삼각파 플럭 + 옥타브 배음, 짧게 끊어진다
        // 멜로디(스틸드럼/마림바): 사인파 + 금속성 배음(2.76배), 맑게 울린다
        const partials: [number, number, OscillatorType][] =
          note.role === 'ukulele'
            ? [[1, 1, 'triangle'], [2, 0.35, 'sine']]
            : note.role === 'melody'
              ? [[1, 1, 'sine'], [2.76, 0.22, 'sine'], [5.4, 0.06, 'sine']]
              : [[1, 1, 'triangle']];
        const dur =
          note.role === 'ukulele' ? 0.3 : note.role === 'melody' ? bgmStepSeconds() * 2.4 : bgmStepSeconds() * 1.9;
        const attack = note.role === 'bass' ? 0.02 : 0.005;
        for (const [mult, level, type] of partials) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.value = note.freq * mult;
          const peak = note.gain * 0.5 * level;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(peak, start + attack);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
          osc.connect(gain);
          gain.connect(out);
          osc.start(start);
          osc.stop(start + dur + 0.05);
        }
      } catch {
        this.errors += 1;
      }
    }
  }

  private playRainDrop(when: number, level: number): void {
    const ctx = this.ctx;
    const out = this.ambientGain;
    if (!ctx || !out) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = 900 + Math.random() * 700;
      osc.frequency.setValueAtTime(base, when);
      osc.frequency.exponentialRampToValueAtTime(base * 0.55, when + 0.09);
      const peak = 0.028 * level;
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(peak, when + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
      osc.connect(gain);
      gain.connect(out);
      osc.start(when);
      osc.stop(when + 0.13);
    } catch {
      this.errors += 1;
    }
  }

  private playBirdChirp(when: number, level: number): void {
    const ctx = this.ctx;
    const out = this.ambientGain;
    if (!ctx || !out) return;
    try {
      const chirps = 2;
      for (let i = 0; i < chirps; i += 1) {
        const start = when + i * 0.14;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const base = 2250 + Math.random() * 500;
        osc.frequency.setValueAtTime(base, start);
        osc.frequency.exponentialRampToValueAtTime(base * 1.35, start + 0.05);
        osc.frequency.exponentialRampToValueAtTime(base * 0.95, start + 0.11);
        const peak = 0.06 * level;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
        osc.connect(gain);
        gain.connect(out);
        osc.start(start);
        osc.stop(start + 0.14);
      }
    } catch {
      this.errors += 1;
    }
  }

  private playCricket(when: number, level: number): void {
    const ctx = this.ctx;
    const out = this.ambientGain;
    if (!ctx || !out) return;
    try {
      const pulses = 3;
      for (let i = 0; i < pulses; i += 1) {
        const start = when + i * 0.07;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 4300 + (i % 2) * 180;
        const peak = 0.035 * level;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
        osc.connect(gain);
        gain.connect(out);
        osc.start(start);
        osc.stop(start + 0.06);
      }
    } catch {
      this.errors += 1;
    }
  }

  /* ---------- 효과음 ---------- */

  playSfx(kind: SfxKind): boolean {
    this.lastSfx = kind;
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || !this.shouldSound() || !this.settings.sfx) return false;
    try {
      const spec = sfxSpecFor(kind);
      const t0 = ctx.currentTime + 0.005;
      for (const [freq, offset, dur, type, level] of spec.notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0 + offset);
        gain.gain.setValueAtTime(0.0001, t0 + offset);
        gain.gain.linearRampToValueAtTime(level * 0.6, t0 + offset + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + dur);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t0 + offset);
        osc.stop(t0 + offset + dur + 0.04);
      }
      this.sfxPlayed += 1;
      this.notify();
      return true;
    } catch {
      this.errors += 1;
      return false;
    }
  }

  /* ---------- 진단 ---------- */

  debug(): IslandAudioDebug {
    const layers: Record<AmbientLayer, number> = { waves: 0, wind: 0, birds: 0, crickets: 0, rain: 0 };
    const mix = this.ambientMixNow();
    for (const layer of AMBIENT_LAYERS) {
      layers[layer] = layer === 'birds' || layer === 'crickets' ? mix[layer] : (this.layerNodes[layer]?.gain.gain.value ?? 0);
    }
    return {
      supported: audioContextCtor() !== null,
      contextState: this.ctx ? (this.ctx.state as IslandAudioDebug['contextState']) : 'none',
      unlocked: this.unlocked,
      hidden: this.hidden,
      active: this.active,
      reduceMotion: this.reduceMotion,
      bgmStepSeconds: BGM_STEP_SECONDS,
      bgmBpm: BGM_BPM,
      bgmRunning: this.bgmRunning,
      scene: { ...this.scene },
      ambient: mix,
      layers,
      sfxPlayed: this.sfxPlayed,
      lastSfx: this.lastSfx,
      errors: this.errors,
      settings: { ...this.settings },
    };
  }

  /** 화면을 완전히 떠날 때 — 타이머 정리 · 컨텍스트 닫기 */
  dispose(): void {
    this.stopScheduler();
    this.gestureCleanup?.();
    this.gestureCleanup = null;
    try {
      void this.ctx?.close().catch(() => undefined);
    } catch {
      /* 이미 닫혔으면 무시 */
    }
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.layerNodes = {};
    this.noiseBuffer = null;
    this.unlocked = false;
    this.listeners.clear();
  }
}

let singleton: IslandAudio | null = null;

/** 섬 화면 전체가 함께 쓰는 오디오 하나 (모듈 로드만으로는 AudioContext 를 만들지 않는다) */
export function getIslandAudio(): IslandAudio {
  if (!singleton) singleton = new IslandAudio();
  return singleton;
}
