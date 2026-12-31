/**
 * 봉봉 아일랜드 Phase 9 — 초반 7일 가이드 미션 · 30초 터치 이벤트 · 매 분 이벤트 진행 (GDD §10-F ④ · §10-G ⑥).
 *
 * 초반 7일 미션 (GDD §10-G ⑥ 확정값 — initialState.ts 의 missions 와 같은 목록):
 *  1일 손님 10명(200G) · 2일 돌길 5칸(목재 10) · 3일 가로등 2개(200G) · 4일 샌드위치집 건설(자재 목15·돌10)
 *  5일 평판 ★3.5(300G) · 6일 식자재 로컬 10칸 구매(300G) · 7일 섬 Lv.2 확장(500G)
 *
 * 미션 진행은 실제 행동에서 자동으로 쌓인다 (`applyMissionEvent` — 채집 아님, 배치·구매·확장·손님·평판):
 *  - guestArrived: 하선한 손님 1명 → 1일차
 *  - placed kind: 돌길 → 2일차(+1 · 시작 돌길 6칸은 세지 않고 새로 깐 칸만) · 가로등 → 3일차(+1) · 샌드위치집 → 4일차(1)
 *  - boughtIngredient local: 로컬 식자재 1칸 구매 → 6일차(+1)
 *  - expanded level: 섬 Lv.2 이상 → 7일차(1)
 *  - reputation: 섬 평판 → 5일차(진행도 = 평판)
 * 완료(done)는 진행도가 목표 이상이 될 때 켜지고, 보상은 `claimMission` 으로 직접 받는다.
 *
 * 30초 터치 이벤트 (GDD §10-G ⑥ 확정값):
 *  - 게임 30분(=1x 현실 30초)마다 35% 확률로 1개 발생 · 화면에 최대 3개 · 120게임분 뒤 사라짐
 *  - 조개 20~60G · 낚시 30~90G · 황금 갈매기 150G(+온기 2) · 표류 상자(목재 3·돌 2 + 10G) — 표류 상자의
 *    자재 보너스는 GDD에 없는 Phase 9 기본값(문서화)
 *  - 톡 탭하면 코인·온기·자재 보너스 + 코인 팝업 연출
 */
import { mulberry32 } from './iso';
import { absoluteDay } from './layout';
import { applyResourceDelta } from './resources';
import { rushThresholdFor } from './catalog';
import { evaluateFlowMode } from './season';
import type {
  BuildingKind,
  IngredientGrade,
  IslandState,
  Mission,
  MissionReward,
  TouchEventItem,
  TouchEventKind,
  TouchState,
} from './types';

/* ---------- 초반 7일 가이드 미션 ---------- */

export type MissionEvent =
  | { type: 'guestArrived' }
  | { type: 'placed'; kind: BuildingKind }
  | { type: 'boughtIngredient'; grade: IngredientGrade }
  | { type: 'expanded'; level: number }
  | { type: 'reputation'; value: number };

const EPS = 1e-6;

function updateMission(missions: Mission[], id: string, updater: (m: Mission) => Mission): Mission[] {
  let changed = false;
  const next = missions.map((m) => {
    if (m.id !== id) return m;
    const updated = updater(m);
    if (updated !== m) changed = true;
    return updated;
  });
  return changed ? next : missions;
}

function progressTo(m: Mission, progress: number): Mission {
  const p = Math.max(m.progress, progress);
  if (Math.abs(p - m.progress) < EPS) return m;
  const done = m.done || p + EPS >= m.goal;
  return { ...m, progress: p, done };
}

/** 실제 행동 하나를 미션 진행에 반영한다 — 변화가 없으면 같은 상태 참조 */
export function applyMissionEvent(state: IslandState, event: MissionEvent): IslandState {
  let missions = state.missions;
  switch (event.type) {
    case 'guestArrived':
      missions = updateMission(missions, 'day-1', (m) => (m.progress >= m.goal ? m : progressTo(m, m.progress + 1)));
      break;
    case 'placed': {
      if (event.kind === 'stone-path') {
        missions = updateMission(missions, 'day-2', (m) => progressTo(m, m.progress + 1));
      } else if (event.kind === 'lamp') {
        missions = updateMission(missions, 'day-3', (m) => progressTo(m, m.progress + 1));
      } else if (event.kind === 'sandwich') {
        missions = updateMission(missions, 'day-4', (m) => progressTo(m, 1));
      }
      break;
    }
    case 'boughtIngredient': {
      if (event.grade === 'local') {
        missions = updateMission(missions, 'day-6', (m) => progressTo(m, m.progress + 1));
      }
      break;
    }
    case 'expanded': {
      if (event.level >= 2) missions = updateMission(missions, 'day-7', (m) => progressTo(m, 1));
      break;
    }
    case 'reputation': {
      const value = Math.round(event.value * 10) / 10;
      missions = updateMission(missions, 'day-5', (m) => progressTo(m, value));
      break;
    }
    default:
      break;
  }
  if (missions === state.missions) return state;
  return { ...state, missions };
}

/** 섬 평판을 5일차 미션에 맞춘다 (평판이 오르내릴 때마다) */
export function syncReputationMission(state: IslandState): IslandState {
  return applyMissionEvent(state, { type: 'reputation', value: state.resources.reputation });
}

export interface ClaimResult {
  ok: boolean;
  state: IslandState;
  reward?: MissionReward;
  reason?: 'missing' | 'notDone' | 'claimed';
  mission?: Mission;
}

/** 완료한 미션 보상 받기 — 코인·자재를 `applyResourceDelta` 로 더하고 claimed = true */
export function claimMission(state: IslandState, missionId: string): ClaimResult {
  const mission = state.missions.find((m) => m.id === missionId);
  if (!mission) return { ok: false, state, reason: 'missing' };
  if (mission.claimed) return { ok: false, state, reason: 'claimed', mission };
  if (!mission.done) return { ok: false, state, reason: 'notDone', mission };
  const reward = mission.reward;
  const funded = applyResourceDelta(state, {
    coin: reward.coin ?? 0,
    wood: reward.wood ?? 0,
    stone: reward.stone ?? 0,
    steel: reward.steel ?? 0,
    glass: reward.glass ?? 0,
  });
  const missions = funded.missions.map((m) => (m.id === missionId ? { ...m, claimed: true } : m));
  return { ok: true, state: { ...funded, missions }, reward, mission: { ...mission, claimed: true } };
}

export interface MissionSummary {
  total: number;
  done: number;
  claimed: number;
  /** 보상 받을 수 있는 미션 수 */
  claimable: number;
  /** 지금 가장 먼저 할 미션 — 미완료 중 첫 번째 (없으면 null) */
  next: Mission | null;
}

export function missionSummary(state: IslandState): MissionSummary {
  const total = state.missions.length;
  const done = state.missions.filter((m) => m.done).length;
  const claimed = state.missions.filter((m) => m.claimed).length;
  const claimable = state.missions.filter((m) => m.done && !m.claimed).length;
  const next = state.missions.find((m) => !m.done) ?? state.missions.find((m) => !m.claimed) ?? null;
  return { total, done, claimed, claimable, next };
}

/** 보상 요약 문구용 — 예: {coin:200} → '+200G' · {wood:10} → '+목재 10' */
export function rewardParts(reward: MissionReward): { key: 'coin' | 'wood' | 'stone' | 'steel' | 'glass'; amount: number }[] {
  const parts: { key: 'coin' | 'wood' | 'stone' | 'steel' | 'glass'; amount: number }[] = [];
  for (const key of ['coin', 'wood', 'stone', 'steel', 'glass'] as const) {
    const amount = reward[key];
    if (amount && amount > 0) parts.push({ key, amount });
  }
  return parts;
}

/* ---------- 30초 터치 이벤트 (GDD §10-G ⑥) ---------- */

/** 게임 30분(=1x 현실 30초)마다 주사위를 굴린다 */
export const TOUCH_INTERVAL_MINUTES = 30;
/** 35% 확률로 1개 발생 */
export const TOUCH_CHANCE = 0.35;
/** 화면에 최대 3개까지 쌓임 */
export const TOUCH_MAX = 3;
/** 떠 있는 시간 (게임 분) — 2게임 시간 (Phase 9 기본값) */
export const TOUCH_LIFETIME_MINUTES = 120;

export const TOUCH_KINDS: TouchEventKind[] = ['shell', 'fish', 'gull', 'crate'];

/** 보상 범위 (GDD §10-G ⑥: 조개 20~60G · 낚시 30~90G · 황금 갈매기 150G · 표류 상자 Phase 9 기본값) */
export const TOUCH_REWARD = {
  shell: { coinMin: 20, coinMax: 60, warmth: 0, wood: 0, stone: 0 },
  fish: { coinMin: 30, coinMax: 90, warmth: 0, wood: 0, stone: 0 },
  gull: { coinMin: 150, coinMax: 150, warmth: 2, wood: 0, stone: 0 },
  crate: { coinMin: 10, coinMax: 10, warmth: 0, wood: 3, stone: 2 },
} as const;

/**
 * Phase 12 — 0원 루프 안전장치 ("소규모 재정비 모드", GDD §10-B).
 * 코인이 기본 식자재 1칸 값(8G)에도 못 미치고, 쓸 수 있는 식자재 재고도 바닥이면
 * 매출·구매가 모두 막혀 0원에 갇힌다. 이때는 다음 30분 터치 주사위를 확정으로 띄워
 * (조개·낚시·황금 갈매기·표류 상자 — 최소 10G) 다시 일어설 씨앗을 보장한다.
 */
export const RELIEF_COIN_THRESHOLD = 8;

export function reliefModeActive(state: Pick<IslandState, 'resources' | 'inventory'>): boolean {
  if (state.resources.coin >= RELIEF_COIN_THRESHOLD) return false;
  for (const shop of Object.values(state.inventory.shops)) {
    for (const lot of shop.lots) {
      if (lot.qty <= 0) continue;
      const expired = lot.freshDaysLeft !== null && lot.freshDaysLeft <= 0;
      if (!expired) return false;
    }
  }
  return true;
}

export function createInitialTouch(minute: number = 6 * 60): TouchState {
  return { events: [], nextAtMinute: minute + TOUCH_INTERVAL_MINUTES, nextId: 1, rolls: 0 };
}

/** 다음 날 아침 리셋 — 남은 이벤트 버리고 06:30 부터 다시 굴린다 */
export function resetTouchDay(minute: number = 6 * 60): TouchState {
  return { events: [], nextAtMinute: minute + TOUCH_INTERVAL_MINUTES, nextId: 1, rolls: 0 };
}

/** 떠 있을 자리 — 물이 아니고 건물·노드·쓰레기가 없는 타일 가운데 (해변 모래를 조금 더 자주) */
function pickTouchSpot(state: IslandState, rng: () => number): { x: number; y: number } | null {
  const { width: W, height: H, tiles } = state.island;
  const blocked = new Set<string>();
  for (const b of state.buildings) {
    for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) blocked.add(`${b.x + i},${b.y + j}`);
  }
  for (const n of state.nodes) blocked.add(`${n.x},${n.y}`);
  for (const t of state.trash) blocked.add(`${t.x},${t.y}`);
  for (const e of state.touch.events) blocked.add(`${Math.floor(e.x)},${Math.floor(e.y)}`);
  const sand: { x: number; y: number }[] = [];
  const any: { x: number; y: number }[] = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const terrain = tiles[y]?.[x];
      if (!terrain || terrain === 'water' || blocked.has(`${x},${y}`)) continue;
      any.push({ x: x + 0.5, y: y + 0.5 });
      if (terrain === 'sand') sand.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  const pool = sand.length > 0 && rng() < 0.6 ? sand : any;
  if (pool.length === 0) return null;
  return pool[Math.floor(rng() * pool.length)];
}

function makeTouchEvent(state: IslandState, rng: () => number, minute: number): TouchEventItem | null {
  const spot = pickTouchSpot(state, rng);
  if (!spot) return null;
  const kindRoll = rng();
  const kind: TouchEventKind = kindRoll < 0.34 ? 'shell' : kindRoll < 0.68 ? 'fish' : kindRoll < 0.84 ? 'gull' : 'crate';
  const spec = TOUCH_REWARD[kind];
  const coin = spec.coinMin + Math.floor(rng() * (spec.coinMax - spec.coinMin + 1));
  return {
    id: state.touch.nextId,
    kind,
    x: spot.x,
    y: spot.y,
    bornMinute: minute,
    expiresMinute: minute + TOUCH_LIFETIME_MINUTES,
    coin,
    warmth: spec.warmth,
    wood: spec.wood,
    stone: spec.stone,
  };
}

export interface TouchTapResult {
  ok: boolean;
  state: IslandState;
  event?: TouchEventItem;
  reason?: 'missing';
}

/** 터치 이벤트를 톡 탭 — 보상(코인·온기·자재)을 주고 이벤트를 지운다 */
export function tapTouchEvent(state: IslandState, id: number): TouchTapResult {
  const event = state.touch.events.find((e) => e.id === id);
  if (!event) return { ok: false, state, reason: 'missing' };
  const funded = applyResourceDelta(state, {
    coin: event.coin,
    warmth: event.warmth,
    wood: event.wood,
    stone: event.stone,
  });
  return {
    ok: true,
    state: { ...funded, touch: { ...funded.touch, events: funded.touch.events.filter((e) => e.id !== id) } },
    event,
  };
}

/**
 * 게임 1분이 흐를 때의 Phase 9 이벤트 — advanceGuests 가 매 분 `stepMinute` 뒤에 부른다.
 *  ① 러시/급감 판정 (평판 문턱 · 2일 지속 · 3일 쿨다운)
 *  ② 30초 터치 이벤트 주사위(35% · 최대 3개)와 만료
 *  ③ 평판 미션 진행도
 * 바뀐 것이 없으면 같은 상태 참조를 돌려준다.
 */
export function advanceMinuteEvents(state: IslandState, minute: number): IslandState {
  let next = state;

  // ① 러시 모드 / 손님 급감
  const today = absoluteDay(next.time);
  const flow = evaluateFlowMode(next.flow, next.resources.reputation, today, rushThresholdFor(next.meta));
  if (flow !== next.flow) next = { ...next, flow };

  // ② 30초 터치 이벤트 — 굴릴 시각이 됐으면 기존 것부터 정리하고 주사위를 굴린다
  let touch = next.touch;
  let touchChanged = false;
  const alive = touch.events.filter((e) => minute < e.expiresMinute);
  if (alive.length !== touch.events.length) {
    touch = { ...touch, events: alive };
    touchChanged = true;
  }
  if (minute >= touch.nextAtMinute) {
    const dayIndex = absoluteDay(next.time);
    let events = touch.events;
    let nextAtMinute = touch.nextAtMinute;
    let nextId = touch.nextId;
    let rolls = touch.rolls;
    let guard = 0;
    while (minute >= nextAtMinute && guard < 8) {
      guard += 1;
      const seed = (((dayIndex + 17) * 2246822519 + (rolls + 1) * 3266489917) >>> 0) >>> 0;
      const rng = mulberry32(seed);
      const roll = rng();
      // Phase 12 — 0원 루프(코인 < 8G · 식자재 0칸)면 주사위를 확정으로 (소규모 재정비 모드)
      const relief = reliefModeActive(next);
      if ((roll < TOUCH_CHANCE || relief) && events.length < TOUCH_MAX) {
        const created = makeTouchEvent({ ...next, touch: { ...touch, events, nextId } }, rng, nextAtMinute);
        if (created) {
          events = [...events, created];
          nextId += 1;
        }
      }
      rolls += 1;
      nextAtMinute += TOUCH_INTERVAL_MINUTES;
    }
    touch = { events, nextAtMinute, nextId, rolls };
    touchChanged = true;
  }
  if (touchChanged) next = { ...next, touch };

  // ③ 평판 미션 진행도 (5일차 ★3.5)
  next = syncReputationMission(next);
  return next;
}

/** 터치 이벤트 보상 문구 — 예: '+42G' · '+150G · 온기 +2' · '+10G · 목재 +3 · 돌 +2' */
export function touchRewardLabel(event: Pick<TouchEventItem, 'coin' | 'warmth' | 'wood' | 'stone'>): string {
  const parts: string[] = [];
  if (event.coin > 0) parts.push(`+${event.coin}G`);
  if (event.warmth > 0) parts.push(`온기 +${event.warmth}`);
  if (event.wood > 0) parts.push(`목재 +${event.wood}`);
  if (event.stone > 0) parts.push(`돌 +${event.stone}`);
  return parts.join(' · ');
}

/** 터치 이벤트 이름 (i18n 키) */
export const TOUCH_LABEL: Record<TouchEventKind, string> = {
  shell: '떠밀려온 조개',
  fish: '낚시',
  gull: '황금 갈매기',
  crate: '표류 상자',
};
