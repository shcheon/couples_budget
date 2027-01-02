/**
 * 봉봉 아일랜드 — 일꾼 이동·채취 모션의 순수 수학 (2027-01-01 개편).
 *
 * 배경: 현실 1초 = 게임 10분(10배속)이 된 뒤로 시뮬레이션은 게임 분(0.1초)마다 뛰는데,
 * 화면 애니메이션까지 그 속도를 그대로 따라가면 뚝뚝 끊기고 도구질은 한 번도 끝나지 않는다.
 * 그래서 **모션의 위상은 실시간(초) 기준의 보기 좋은 리듬**으로 돌리고,
 * 언제 캐고 언제 옮기는지(시뮬레이션)만 게임 분을 따른다.
 * 여기 있는 함수는 모두 순수 함수다 — 렌더(render.ts)와 말풍선·검증(IslandCanvas.tsx)이 같은 값을 쓴다.
 */
import type { Building, ResourceNode } from './types';

export type Face = 1 | -1;
export const TAU_M = Math.PI * 2;

/* ---------- 걷기 ---------- */

/**
 * 걷기 한 사이클(왼발·오른발 두 걸음) 주기 — 기본 속도(초당 2.7칸)에서 초당 2.0사이클(약 4걸음/초),
 * 한 걸음당 0.675칸의 보폭으로 모든 강화 레벨에서 일정하게 발을 내딛는다 (2027-01-01 2차 튜닝).
 */
export const WALK_BASE_SPEED = 2.7;
export const WALK_STRIDE_HZ = 2.0;
export const WALK_STRIDE_OMEGA = TAU_M * WALK_STRIDE_HZ;

/**
 * 실제 이동 속도(칸/현실 초)에 맞춘 걷기 리듬(사이클/초).
 * 2027-01-01 이동 속도를 현실 초당 2.7칸으로 맞추면서(1차 8칸 → 2칸 → 2차 2.7칸) 걷기 주기를 그대로 두면 다리가
 * 너무 빠르게 저어 미끄러지는(스케이팅) 느낌이 나므로, 속도에 비례해 주기를 맞춰 **한 걸음당 이동 거리**를
 * 모든 강화 레벨에서 일정하게(약 0.675칸) 둔다.
 */
export function walkStrideHz(speedTilesPerSec = WALK_BASE_SPEED): number {
  const s = Number.isFinite(speedTilesPerSec) && speedTilesPerSec > 0 ? speedTilesPerSec : WALK_BASE_SPEED;
  return WALK_STRIDE_HZ * (s / WALK_BASE_SPEED);
}

/** 걷기 위상(rad) — 실시간 t · 일꾼 seed · 실제 이동 속도로만 정해진다 */
export function walkStride(t: number, seed: number, speedTilesPerSec = WALK_BASE_SPEED): number {
  return t * TAU_M * walkStrideHz(speedTilesPerSec) + (seed % 97) * 0.61;
}

/** 걷기 몸통 바운스(px, 위로 +) — 한 걸음마다 한 번 통통 튄다 */
export function walkBob(t: number, seed: number, speedTilesPerSec = WALK_BASE_SPEED): number {
  return Math.abs(Math.sin(walkStride(t, seed, speedTilesPerSec))) * 1.5;
}

/** 마지막 발이 땅에 닿은 뒤 흐른 몫 0~1 — 발걸음 먼지가 이 위상에 맞춰 옅어진다 */
export function walkStepFraction(t: number, seed: number, speedTilesPerSec = WALK_BASE_SPEED): number {
  const p = walkStride(t, seed, speedTilesPerSec) % Math.PI;
  return (p < 0 ? p + Math.PI : p) / Math.PI;
}

/* ---------- 채취 도구질 (나무·돌·철·금) ---------- */

/** 한 번 휘두르는 주기 — 초당 2.1회 (게임에서 한 번 캐는 0.5초 동안 한 번은 온전히 휘두른다) */
export const GATHER_SWING_HZ = 2.1;
/** 도구가 노드에 닿는 사이클 위상 (0~1) */
export const SWING_IMPACT = 0.76;
const WINDUP_END = 0.52;
const RECOVER_START = 0.86;
const SWING_REST = -0.85; // 앞아래로 살짝 든 준비 자세
const SWING_TOP = -1.55; // 머리 위로 치켜든 자세 (자루가 얼굴을 가리지 않게 앞쪽으로)
const SWING_DOWN = 0.82; // 노드에 내리찍은 자세

export interface SwingPose {
  /** 사이클 위상 0~1 */
  cycle: number;
  /** 도구 각도(rad) — 앞(+u)·아래(+v) 기준 */
  angle: number;
  /** 들어 올림 0~1 */
  windup: number;
  /** 내리찍음 0~1 */
  down: number;
  /** 타격 직후 반동 0~1 (닿는 순간 1 → 다음 휘두름 전 0) */
  hit: number;
  /** 타격 이후 흐른 몫 0~1 (타격 전이면 -1) — 조각·먼지가 이 값으로 흩어진다 */
  after: number;
  /** 지금 막 내려찍은 순간인가 */
  impact: boolean;
}

export function swingPhase(t: number, seed: number): number {
  const p = (t * GATHER_SWING_HZ + (seed % 89) * 0.173) % 1;
  return p < 0 ? p + 1 : p;
}

export function gatherSwing(t: number, seed: number): SwingPose {
  const c = swingPhase(t, seed);
  let angle: number;
  let windup = 0;
  let down = 0;
  if (c < WINDUP_END) {
    const k = c / WINDUP_END;
    const e = 1 - Math.pow(1 - k, 3); // 천천히 올렸다가 정점에서 잠깐 멈춰
    angle = SWING_REST + (SWING_TOP - SWING_REST) * e;
    windup = e;
  } else if (c < SWING_IMPACT) {
    const k = (c - WINDUP_END) / (SWING_IMPACT - WINDUP_END);
    const e = k * k; // 빠르게 가속하며 내리찍는다
    angle = SWING_TOP + (SWING_DOWN - SWING_TOP) * e;
    windup = 1 - e;
    down = e;
  } else if (c < RECOVER_START) {
    const k = (c - SWING_IMPACT) / (RECOVER_START - SWING_IMPACT);
    angle = SWING_DOWN - 0.08 * Math.sin(k * Math.PI); // 맞은 뒤 살짝 튕겨 오른다
    down = 1;
  } else {
    const k = (c - RECOVER_START) / (1 - RECOVER_START);
    const e = k * k * (3 - 2 * k);
    angle = SWING_DOWN + (SWING_REST - SWING_DOWN) * e;
    down = 1 - e;
  }
  const after = c >= SWING_IMPACT ? (c - SWING_IMPACT) / (1 - SWING_IMPACT) : -1;
  const hit = after >= 0 ? Math.exp(-after * 3.9) : 0;
  return { cycle: c, angle, windup, down, hit, after, impact: after >= 0 && after < 0.14 };
}

/* ---------- 2027-01-01 — 나무는 도끼질 · 돌·철·금은 곡괭이질 (도구 실루엣 · 궤적 · 리듬 분리) ---------- */

export type HandTool = 'axe' | 'pick';

/** 도끼질 주기 — 초당 1.9회. 짧은 백스윙 → 빠른 대각선 컷 → 잠깐 머무름 → 복귀 */
export const AXE_SWING_HZ = 1.9;
/** 곡괭이질 주기 — 초당 1.55회. 크게 들어 올려 강하게 내려찍고 타격 순간 살짝 멈춘다(히트스톱) */
export const PICK_SWING_HZ = 1.55;
/** 도끼가 나무에 닿는 사이클 위상 · 곡괭이가 광석에 닿는 사이클 위상 */
export const AXE_IMPACT = 0.44;
export const PICK_IMPACT = 0.58;

const AXE_REST = -1.05;  // 도끼 준비 자세 (앞쪽으로 살짝 들고)
const AXE_BACK = -2.35;  // 어깨 뒤로 짧게 당긴 백스윙
const AXE_CUT = 0.38;    // 나무줄기에 대각선으로 베어 넣은 자세 (수평에 가깝게)
const PICK_REST = -1.0;  // 곡괭이 준비 자세
const PICK_TOP = -2.0;   // 머리 위로 크게 치켜든 자세 (자루가 하늘을 향한다)
const PICK_DOWN = 1.22;  // 광석에 강하게 내려찍은 자세 (땅 쪽)

export interface ToolSwingPose extends SwingPose {
  tool: HandTool;
  /** 타격 순간 살짝 멈추는 정도 0~1 (곡괭이 히트스톱) */
  hitstop: number;
  /** 도구 머리의 가로 이동 0~1 — 도끼는 크게(베어 넣기), 곡괭이는 작게(위아래 내려찍기) */
  sweep: number;
}

/** 나무 도끼질 — 어깨 뒤로 짧게 백스윙한 뒤 빠르게 대각선으로 베어 넣는다 */
export function axeSwing(t: number, seed: number): ToolSwingPose {
  const c = ((((t * AXE_SWING_HZ + (seed % 89) * 0.173) % 1) + 1) % 1);
  let angle = AXE_REST;
  let windup = 0;
  let down = 0;
  let sweep = 0;
  if (c < 0.18) {
    // 짧은 백스윙 — 어깨 뒤로 빠르게 당긴다
    const k = c / 0.18;
    const e = 1 - (1 - k) * (1 - k);
    angle = AXE_REST + (AXE_BACK - AXE_REST) * e;
    windup = e;
    sweep = -0.4 * e;
  } else if (c < 0.26) {
    // 백스윙 정점에서 아주 잠깐 버틴다
    angle = AXE_BACK;
    windup = 1;
    sweep = -0.4;
  } else if (c < AXE_IMPACT) {
    // 빠른 컷 — 가속하며 대각선으로 베어 넣는다
    const k = (c - 0.26) / (AXE_IMPACT - 0.26);
    const e = k * k * k;
    angle = AXE_BACK + (AXE_CUT - AXE_BACK) * e;
    windup = 1 - e;
    down = e;
    sweep = -0.4 + 1.4 * e;
  } else if (c < 0.62) {
    // 날이 줄기에 박힌 채 잠깐 머문다 — 살짝 벌어지는 반동
    const k = (c - AXE_IMPACT) / (0.62 - AXE_IMPACT);
    angle = AXE_CUT - 0.08 * Math.sin(k * Math.PI);
    down = 1;
    sweep = 1;
  } else {
    // 다시 들어 올린다
    const k = (c - 0.62) / (1 - 0.62);
    const e = k * k * (3 - 2 * k);
    angle = AXE_CUT + (AXE_REST - AXE_CUT) * e;
    down = 1 - e;
    sweep = 1 - e;
  }
  const after = c >= AXE_IMPACT ? (c - AXE_IMPACT) / (1 - AXE_IMPACT) : -1;
  const hit = after >= 0 ? Math.exp(-after * 4.6) : 0;
  return { cycle: c, angle, windup, down, hit, after, impact: after >= 0 && after < 0.16, tool: 'axe', hitstop: 0, sweep };
}

/** 광석 곡괭이질 — 머리 위로 크게 들어 올렸다가 강하게 내려찍고, 닿는 순간 살짝 멈춘다 */
export function pickSwing(t: number, seed: number): ToolSwingPose {
  const c = ((((t * PICK_SWING_HZ + (seed % 89) * 0.173) % 1) + 1) % 1);
  let angle = PICK_REST;
  let windup = 0;
  let down = 0;
  let sweep = 0;
  let hitstop = 0;
  if (c < 0.34) {
    // 천천히 무겁게 머리 위로 들어 올린다
    const k = c / 0.34;
    const e = 1 - (1 - k) * (1 - k);
    angle = PICK_REST + (PICK_TOP - PICK_REST) * e;
    windup = e;
    sweep = 0.25 * e;
  } else if (c < 0.42) {
    // 정점에서 잠깐 버틴다
    angle = PICK_TOP - 0.05 * Math.sin(((c - 0.34) / 0.08) * Math.PI);
    windup = 1;
    sweep = 0.25;
  } else if (c < PICK_IMPACT) {
    // 강하게 내려찍기 — 뒤로 갈수록 빠르게
    const k = (c - 0.42) / (PICK_IMPACT - 0.42);
    const e = k * k * k;
    angle = PICK_TOP + (PICK_DOWN - PICK_TOP) * e;
    windup = 1 - e;
    down = e;
    sweep = 0.25 - 0.55 * e;
  } else if (c < 0.68) {
    // 히트스톱 — 내려찍은 자리에서 살짝 멈춘다
    angle = PICK_DOWN;
    down = 1;
    hitstop = 1;
    sweep = -0.3;
  } else if (c < 0.78) {
    // 맞은 뒤 살짝 튕겨 오른다
    const k = (c - 0.68) / 0.1;
    angle = PICK_DOWN - 0.14 * Math.sin(k * Math.PI);
    down = 1;
    sweep = -0.3;
  } else {
    // 다시 들어 올린다
    const k = (c - 0.78) / (1 - 0.78);
    const e = k * k * (3 - 2 * k);
    angle = PICK_DOWN + (PICK_REST - PICK_DOWN) * e;
    down = 1 - e;
    sweep = -0.3 * (1 - e);
  }
  const after = c >= PICK_IMPACT ? (c - PICK_IMPACT) / (1 - PICK_IMPACT) : -1;
  const hit = after >= 0 ? Math.exp(-after * 4.2) : 0;
  return { cycle: c, angle, windup, down, hit, after, impact: after >= 0 && after < 0.2, tool: 'pick', hitstop, sweep };
}

/** 자원 종류(일꾼 focus)에 맞는 도구질 — wood=도끼, stone·iron·gold=곡괭이 */
export function toolSwing(t: number, seed: number, tool: HandTool): ToolSwingPose {
  return tool === 'axe' ? axeSwing(t, seed) : pickSwing(t, seed);
}

/** 일꾼 focus(자원 6종) → 손 도구. 채소·물고기는 도구가 따로 없어 null */
export function toolFor(resource: string): HandTool | null {
  if (resource === 'wood') return 'axe';
  if (resource === 'stone' || resource === 'iron' || resource === 'gold') return 'pick';
  return null;
}


/* ---------- 채소 수확 (허리 굽히기 + 호미질) ---------- */

export interface VeggiePose {
  cycle: number;
  /** 허리를 굽힌 정도 0~1 */
  bend: number;
  /** 잡아 당기는 순간의 탄력 0~1 */
  tug: number;
  hit: number;
  after: number;
}

export function veggiePose(t: number, seed: number): VeggiePose {
  const c = swingPhase(t, seed);
  let bend: number;
  if (c < 0.45) {
    const k = c / 0.45;
    bend = k * k * (3 - 2 * k); // 허리를 굽힌다
  } else if (c < 0.62) {
    const k = (c - 0.45) / 0.17;
    bend = 1 - 0.45 * (k * k * (3 - 2 * k)); // 잡아 당겨 살짝 일어선다
  } else {
    const k = (c - 0.62) / 0.38;
    bend = 0.55 * (1 - k * k * (3 - 2 * k)); // 다시 선다
  }
  const after = c >= 0.45 ? (c - 0.45) / (1 - 0.45) : -1;
  const hit = after >= 0 ? Math.exp(-after * 3.2) : 0;
  const tug = c >= 0.45 && c < 0.7 ? Math.sin(((c - 0.45) / 0.25) * Math.PI) : 0;
  return { cycle: c, bend, tug, hit, after };
}

/* ---------- 물고기 낚시 (낚싯대 + 찌) ---------- */

export interface RodPose {
  /** 낚싯대 각도(rad) — 앞(+u)·아래(+v) 기준, 위로 치켜든 음수 */
  angle: number;
  /** 찌가 물리는 반동 0~1 */
  dip: number;
  /** 찌의 느린 흔들림(px) */
  bob: number;
  after: number;
}

export function rodPose(t: number, seed: number): RodPose {
  const sw = gatherSwing(t, seed * 0.5 + 7); // 찌가 물리는 리듬도 실시간 위상
  const sway = Math.sin(t * 1.6 + (seed % 89) * 0.4) * 0.05;
  return {
    angle: -0.95 + sway + 0.14 * sw.hit, // 물릴 때 낚싯대 끝이 살짝 꺾인다
    dip: sw.hit,
    bob: Math.sin(t * 2.2 + (seed % 89) * 0.31) * 0.8,
    after: sw.after,
  };
}

/* ---------- 모닥불 불 쬐기 (idle) ---------- */

/** 일꾼이 걷는 중인 phase (노드로 · 저장고로 · 모닥불로 · 청소 순찰/쓰레기로) */
export function isWorkerMovingPhase(phase: string): boolean {
  return (
    phase === 'toNode' ||
    phase === 'toWarehouse' ||
    phase === 'toCampfire' ||
    phase === 'toPoint' ||
    phase === 'patrol' ||
    phase === 'toTrash'
  );
}

/** 불 쬐는 자세의 현재 모습 — 손 비비기 · 손 내밀기 · 몸 호흡 · 불빛 숨쉬기 모두 실시간 리듬 */
export interface WarmPose {
  /** 두 손을 앞뒤로 비비는 리듬 -1..1 */
  rub: number;
  /** 불 쪽으로 두 손을 내미는 정도 0..1 */
  reach: number;
  /** 몸을 앞뒤로 느리게 흔드는 리듬 -1..1 */
  breathe: number;
  /** 은은한 주황 불빛 호흡 0..1 */
  glow: number;
}

export function warmPose(t: number, seed: number): WarmPose {
  const ph = (seed % 89) * 0.37;
  return {
    rub: Math.sin(t * 4.2 + ph),
    reach: 0.5 + 0.5 * Math.sin(t * 1.6 + ph * 0.7),
    breathe: Math.sin(t * 1.9 + ph),
    glow: 0.55 + 0.45 * Math.sin(t * 2.4 + ph),
  };
}

/** 모닥불 쪽을 바라볼 때의 목표 좌표 — 일꾼 위치에서 가장 가까운 모닥불 중심 (없으면 null) */
export function campfireLookTarget(x: number, y: number, buildings: Building[]): { x: number; y: number } | null {
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of buildings) {
    if (b.kind !== 'campfire') continue;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const d = Math.hypot(cx - x, cy - y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  if (!best) return null;
  return { x: best.x + best.w / 2, y: best.y + best.h / 2 };
}

/* ---------- 저장고 납품 동작 (unload — 2027-01-02 사용자 요청 "자원을 저장고에 넣을때 자연스럽진 않네") ---------- */

export interface UnloadPose {
  /** 상자를 앞으로 내미는 정도 0..1 */
  reach: number;
  /** 고개 숙이며 몸을 앞으로 굽히는 정도 0..1 */
  bend: number;
  /** 상자가 저장고 쪽으로 들어가는 진행 0..1 */
  slide: number;
  /** 손에 남아 있는 상자 크기 배율 1 → 0.38 */
  crateScale: number;
  /** 상자 투명도 1 → 0 */
  crateAlpha: number;
  /** 저장고가 '톡' 받는 바운스 0..1 */
  thump: number;
  /** 상자가 들어간 자리의 반짝임 0..1 */
  pop: number;
}

const smooth01 = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/**
 * 저장고 납품 동작 — 진행도 u(0=도착 직후, 1=완료)에 대한 자세.
 *  ① 0~0.25  상자를 앞으로 내밀며 고개를 숙인다
 *  ② 0.22~0.72 상자가 저장고 쪽으로 쏙 들어가며 작아지고 옅어진다 (툭 사라지지 않는다)
 *  ③ 0.62~1   저장고가 '톡' 받고 반짝이며, 일꾼은 몸을 다시 편다
 */
export function unloadPose(u: number): UnloadPose {
  const k = Math.min(1, Math.max(0, u));
  const reach = k < 0.25 ? smooth01(k / 0.25) : k < 0.8 ? 1 : 1 - smooth01((k - 0.8) / 0.2);
  const bendIn = smooth01(k / 0.3);
  const bendOut = k < 0.68 ? 0 : smooth01((k - 0.68) / 0.32);
  const bend = Math.max(0, bendIn * (1 - bendOut));
  const slide = k <= 0.22 ? 0 : smooth01((k - 0.22) / 0.5);
  const crateScale = 1 - 0.62 * slide;
  const crateAlpha = 1 - smooth01((slide - 0.5) / 0.5);
  const thump = k < 0.62 ? 0 : Math.sin(Math.min(1, (k - 0.62) / 0.38) * Math.PI);
  const pop = k < 0.62 ? 0 : Math.sin(Math.min(1, (k - 0.62) / 0.38) * Math.PI);
  return { reach, bend, slide, crateScale, crateAlpha, thump, pop };
}

/* ---------- 2027-01-02 — 관광객(섬 손님 · 본토 관광객) 걷기 표시 위치 보간 (일꾼 workerDisplayPos 와 같은 방식) ---------- */

/**
 * 표시 위치가 목표를 따라가는 시상수(초) — 일꾼(DISPLAY_TAU 0.04)과 같은 40ms.
 * 현실 1초 = 게임 10분이라 시뮬레이션은 0.1초마다 한 번 뛰는데, 표시 위치는 매 프레임
 * 목표(시뮬레이션 위치 + extraMinutes 만큼 미리 걸은 위치)를 향해 이 시상수로 부드럽게 붙는다.
 * 등속으로 걷는 동안에는 목표도 같은 속도로 움직이므로 **지연(목표보다 살짝 뒤)만 일정하고
 * 속도는 실제 걷기 속도(2.4칸/초) 그대로**다 — 튀거나 순간이동하지 않는다.
 */
export const WALK_DISPLAY_TAU = 0.04;
/** 방향 전환·재배치 뒤 목표를 따라잡을 때 허용하는 최대 속도 배율 (실제 걷기 속도의 1.8배) */
export const WALK_DISPLAY_FOLLOW = 1.8;
/** 이 거리(칸)보다 멀리 떨어진 목표는 정당한 재배치(섬 확장·저장 불러오기·셔틀 하선)로 보고 한 번에 옮긴다 */
export const WALK_DISPLAY_SNAP_TILES = 3;

export interface WalkDisplay {
  x: number;
  y: number;
}

export interface WalkStepResult extends WalkDisplay {
  /** 목표로 한 번에 옮겼는가 (새로 나타남 · 3칸 초과 재배치) */
  snapped: boolean;
}

/**
 * 관광객 표시 위치 한 프레임 전진 — 순수 함수.
 *  - cur 가 없으면(새로 등장) target 그대로
 *  - 목표가 3칸 넘게 멀면(정당한 재배치) target 그대로
 *  - 그 외에는 40ms 지수 스무딩으로 target 쪽으로 당기되, 한 프레임 이동량은
 *    `dt × max(1.2, 속도×1.8)` 칸을 넘지 않는다 (일꾼 workerDisplayPos 와 같은 식)
 *  - dt 가 0 이하면(같은 프레임에 다시 그리기 · 일시정지) 제자리에 머문다
 */
export function smoothWalkStep(
  cur: WalkDisplay | null | undefined,
  target: WalkDisplay,
  dtSeconds: number,
  speedTilesPerSec: number,
  snapTiles: number = WALK_DISPLAY_SNAP_TILES,
): WalkStepResult {
  if (!cur) return { x: target.x, y: target.y, snapped: true };
  const dx = target.x - cur.x;
  const dy = target.y - cur.y;
  const d = Math.hypot(dx, dy);
  if (d > snapTiles) return { x: target.x, y: target.y, snapped: true };
  if (d < 1e-6) return { x: target.x, y: target.y, snapped: false };
  if (!(dtSeconds > 0) || !Number.isFinite(dtSeconds)) return { x: cur.x, y: cur.y, snapped: false };
  const k = 1 - Math.exp(-dtSeconds / WALK_DISPLAY_TAU);
  const maxStep = dtSeconds * Math.max(1.2, speedTilesPerSec * WALK_DISPLAY_FOLLOW);
  const step = Math.min(d * k, maxStep);
  return { x: cur.x + (dx / d) * step, y: cur.y + (dy / d) * step, snapped: false };
}

/* ---------- 몸통 바운스 (렌더 · 말풍선 공용) ---------- */

/** 일꾼의 몸통이 위(+)/아래(-)로 움직이는 양(px). 말풍선·연출이 그림과 같은 값을 쓴다 */
export function workerBodyBob(phase: string, kind: string, t: number, seed: number, speedTilesPerSec = WALK_BASE_SPEED): number {
  if (phase === 'gather') {
    if (kind === 'fish') return 0;
    if (kind === 'veggie') return -0.9 * veggiePose(t, seed).bend; // 굽히면 내려앉는다
    const tool = toolFor(kind) ?? 'pick';
    const sw = toolSwing(t, seed, tool);
    if (tool === 'axe') return 0.32 * sw.windup - 0.55 * sw.down; // 도끼 — 가로로 베니 몸이 덜 주저앉는다
    return 0.85 * sw.windup - 1.35 * sw.down - 0.35 * sw.hitstop; // 곡괭이 — 위로 솟았다가 내려찍으며 깊게 주저앉는다
  }
  if (phase === 'warm') return 0.35 * warmPose(t, seed).breathe;
  if (phase === 'sweep') return 0.55 * Math.abs(Math.sin(t * 5.2 + seed * 0.31));
  if (isWorkerMovingPhase(phase)) return walkBob(t, seed, speedTilesPerSec);
  return 0;
}

/* ---------- 방향 (아이소메트릭 좌우) ---------- */

/** 일꾼 seed — 'worker-12' → 312 (그림·말풍선·노드 타격 위상이 모두 이 값을 쓴다) */
export function workerSeed(id: string): number {
  const n = Number(String(id).replace(/\D/g, ''));
  return 300 + (Number.isFinite(n) && n > 0 ? n : 1);
}

/**
 * 격자 좌표 변화량(dx, dy)이 화면에서 어느 쪽으로 보이는지 — 아이소 화면 x 는 (dx - dy) 에 비례한다.
 * 화면상 거의 세로로만 움직일 때(|dx-dy| 가 작을 때)는 0 을 돌려 "아무 쪽이나 좋다"고 알린다.
 */
export function facingFromDelta(dx: number, dy: number, deadZone = 0.25): Face | 0 {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return 0;
  const sx = dx - dy;
  if (Math.abs(sx) < len * deadZone) return 0;
  return sx > 0 ? 1 : -1;
}

/** 채취 중 바라볼 대상(담당 노드·텃밭·낚시터)의 격자 좌표 — 없으면 null */
export function lookTargetFor(
  worker: { nodeId?: string | null },
  nodes: ResourceNode[],
  buildings: Building[],
): { x: number; y: number } | null {
  const id = worker.nodeId;
  if (!id) return null;
  const n = nodes.find((node) => node.id === id);
  if (n) return { x: n.x + 0.5, y: n.y + 0.5 };
  const b = buildings.find((building) => building.id === id);
  if (b) return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  return null;
}

/**
 * 2027-01-01 — 저장고에 납품하러 마지막 구간(목적지 인접 칸까지 1.25칸 이내)에 들어온 일꾼은
 * 걷는 방향 대신 **저장고 중심**을 바라보게 한다 (사방 어느 면으로 들어와도 납품하는 티가 나게).
 */
export function deliveryLookTarget(
  worker: { phase: string; route?: { x: number; y: number }[]; tx?: number; ty?: number; gx: number; gy: number },
  buildings: Building[],
): { x: number; y: number } | null {
  // 2027-01-02 — 납품 동작(unload) 중에도 저장고를 바라본다
  if (worker.phase !== 'toWarehouse' && worker.phase !== 'unload') return null;
  const route = worker.route ?? [];
  const dest = route.length > 0 ? route[route.length - 1] : { x: worker.tx ?? worker.gx, y: worker.ty ?? worker.gy };
  if (Math.hypot(dest.x - worker.gx, dest.y - worker.gy) > 1.25) return null;
  for (const b of buildings) {
    if (b.kind !== 'warehouse') continue;
    if (dest.x >= b.x - 0.5 && dest.x <= b.x + b.w + 0.5 && dest.y >= b.y - 0.5 && dest.y <= b.y + b.h + 0.5) {
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }
  }
  return null;
}

/**
 * 일꾼이 바라보면 좋은 쪽(1 오른쪽 · -1 왼쪽 · 0 아무 쪽이나).
 *  - 채취·들고 대기(gather·deposit): 담당 노드를 향해 선다
 *  - 이동(toNode·toWarehouse): 가는 방향(표시 위치가 목표를 향해 움직이는 방향)
 *  - 유휴(idle): 0 — 전에 보던 쪽을 그대로 둔다
 */
export function desiredWorkerFace(
  worker: { phase: string; tx?: number; ty?: number; nodeId?: string | null },
  x: number,
  y: number,
  lookAt: { x: number; y: number } | null = null,
  moveDX?: number,
  moveDY?: number,
): Face | 0 {
  if (worker.phase === 'wait') {
    // 대기 자리로 걸어가는 중이면 가는 방향, 자리에 서면 담당 노드를 바라본다
    if (moveDX !== undefined && moveDY !== undefined && Math.hypot(moveDX, moveDY) > 0.05) {
      return facingFromDelta(moveDX, moveDY, 0.25);
    }
    if (!lookAt) return 0;
    return facingFromDelta(lookAt.x - x, lookAt.y - y, 0.3);
  }
  if (worker.phase === 'gather' || worker.phase === 'deposit' || worker.phase === 'unload' || worker.phase === 'warm' || worker.phase === 'sweep') {
    if (!lookAt) return 0;
    return facingFromDelta(lookAt.x - x, lookAt.y - y, 0.3);
  }
  if (isWorkerMovingPhase(worker.phase)) {
    let dx = moveDX ?? (worker.tx ?? x) - x;
    let dy = moveDY ?? (worker.ty ?? y) - y;
    if (Math.hypot(dx, dy) < 0.02) {
      dx = (worker.tx ?? x) - x;
      dy = (worker.ty ?? y) - y;
    }
    return facingFromDelta(dx, dy, 0.25);
  }
  return 0;
}
