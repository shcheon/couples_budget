/**
 * 봉봉 아일랜드 — 30초 터치 이벤트 · 매 분 이벤트 진행 (GDD §10-F ④ · §10-G ⑥).
 * (초반 7일 가이드 미션은 사용자 지시로 제거됨)
 *
 * 30초 터치 이벤트 (GDD §10-G ⑥ 확정값):
 *  - 게임 30분(=1x 현실 30초)마다 35% 확률로 1개 발생 · 화면에 최대 3개 · 120게임분 뒤 사라짐
 *  - 조개 20~60G · 낚시 30~90G · 황금 갈매기 150G(+온기 2) · 표류 상자(목재 3·돌 2 + 10G) — 표류 상자의
 *    자재 보너스는 GDD에 없는 Phase 9 기본값(문서화)
 *  - 톡 탭하면 코인·온기·자재 보너스 + 코인 팝업 연출
 */
import { mulberry32 } from './iso';
import { homeLand } from './fog';
import { absoluteDay } from './layout';
import { applyResourceDelta } from './resources';
import { rushThresholdFor } from './catalog';
import { evaluateFlowMode } from './season';
import type {
  IslandState,
  TouchEventItem,
  TouchEventKind,
  TouchState,
} from './types';

/* ---------- 30초 터치 이벤트 (GDD §10-G ⑥) ---------- */

/**
 * 2027-01-01 사용자 요청 "중간중간에 ㅇ보너스 처럼 말풍선 같은거 안나와도되" —
 * 맵에 주기적으로 뜨는 랜덤 보너스(떠밀려온 조개 · 낚시 · 황금 갈매기 · 표류 상자) 자동 발생을 끈다.
 * 이미 떠 있던 이벤트와 옛 저장의 이벤트도 다음 틱·불러오기에서 정리된다.
 */
export const TOUCH_EVENTS_ENABLED = false;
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
  const home = homeLand(state);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const terrain = tiles[y]?.[x];
      // 전장의 안개 속 섬에는 뜨지 않는다 — 본섬과 이어진 땅에만
      if (!terrain || terrain === 'water' || blocked.has(`${x},${y}`) || !home.isHome(x, y)) continue;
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
 * 바뀐 것이 없으면 같은 상태 참조를 돌려준다.
 */
export function advanceMinuteEvents(state: IslandState, minute: number): IslandState {
  let next = state;

  // ① 러시 모드 / 손님 급감
  const today = absoluteDay(next.time);
  const flow = evaluateFlowMode(next.flow, next.resources.reputation, today, rushThresholdFor(next.meta));
  if (flow !== next.flow) next = { ...next, flow };

  // ② 30초 터치 이벤트 — 2027-01-01 자동 발생 끔 (TOUCH_EVENTS_ENABLED = false). 떠 있던 것도 정리
  let touch = next.touch;
  let touchChanged = false;
  if (!TOUCH_EVENTS_ENABLED) {
    if (touch.events.length > 0) {
      touch = { ...touch, events: [] };
      touchChanged = true;
    }
  } else {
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
  }
  if (touchChanged) next = { ...next, touch };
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
