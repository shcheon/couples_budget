/**
 * 봉봉 아일랜드 Phase 10 — 자동 발주 도우미 · 청소 로봇 (GDD §8-9 · §8-10 · §10-G ④).
 *
 *  - 해금: 섬 Lv.3 (AUTOMATION_UNLOCK_LEVEL)
 *  - 청소 로봇 2,500G: ON 이면 캔버스 위를 돌아다니며 truncate 쓰레기 1개/게임 10분 자동 소거(+온기 1 · opsLog)
 *  - 자동 발주 도우미 3,000G: ON 이면 10게임분마다 재고가 용량의 20% 이하인 가게에 기본 식자재를 자동 발주
 *    (시세 기준가 1.2배 초과면 다음 날 보류 · 재고 5% 이하는 즉시 발주) — 코인 차감 · 50%까지 채운다(Phase 10 기본값)
 */
import { applyResourceDelta } from './resources';
import { isShopOpen, shopNeedsStock } from './catalog';
import {
  buyIngredient,
  marketPriceFor,
  shopStockTotal,
  stockCapacityFor,
  TRASH_CLEAN_WARMTH,
} from './shopOps';
import { absoluteDay } from './layout';
import { DAY_START_MINUTE } from './clock';
import type { AutomationState, IslandState, OpsLogEntry } from './types';

export const AUTOMATION_UNLOCK_LEVEL = 3;
export const ROBOT_COST = 2500;
export const AUTO_ORDER_COST = 3000;
/** 재고가 용량의 이 비율 이하이면 발주 */
export const AUTO_ORDER_THRESHOLD = 0.2;
/** 재고가 이 비율 이하이면 시세와 무관하게 즉시 발주 */
export const AUTO_ORDER_IMMEDIATE = 0.05;
/** 시세가 기준가의 이 배율을 넘으면 다음 날 보류 */
export const AUTO_ORDER_PRICE_LIMIT = 1.2;
/** 자동 발주로 채우는 목표 (용량의 50%) — GDD에 양이 없어 Phase 10 기본값 */
export const AUTO_ORDER_TARGET = 0.5;
/** 자동 발주 검사 주기 (게임 분) */
export const AUTO_ORDER_INTERVAL = 10;
/** 청소 로봇 — 쓰레기 1개/게임 10분 */
export const ROBOT_CLEAN_INTERVAL = 10;
/** 청소 로봇 이동 속도 (칸/게임분) */
export const ROBOT_SPEED = 0.35;
/** 청소 로봇 청소 거리 */
export const ROBOT_CLEAN_RANGE = 0.6;

export function createInitialAutomation(): AutomationState {
  return {
    autoOrder: { owned: false, enabled: false },
    robot: { owned: false, enabled: false, x: 0, y: 0, lastCleanMinute: null },
    autoOrderCount: 0,
    autoOrderSpent: 0,
    robotCleaned: 0,
  };
}

export interface AutomationResult {
  ok: boolean;
  state: IslandState;
  reason?: 'locked' | 'coin' | 'owned' | 'missing';
  cost?: number;
}

/** 청소 로봇 구매 (Lv.3+) */
export function buyRobot(state: IslandState): AutomationResult {
  if (state.island.level < AUTOMATION_UNLOCK_LEVEL) return { ok: false, state, reason: 'locked' };
  if (state.automation.robot.owned) return { ok: false, state, reason: 'owned' };
  if (state.resources.coin < ROBOT_COST) return { ok: false, state, reason: 'coin', cost: ROBOT_COST };
  const funded = applyResourceDelta(state, { coin: -ROBOT_COST });
  const dock = state.buildings.find((b) => b.kind === 'dock' || b.kind === 'takeout-cafe');
  const x = dock ? dock.x + 0.5 : 5.5;
  const y = dock ? dock.y + 0.5 : 6.5;
  return {
    ok: true,
    cost: ROBOT_COST,
    state: {
      ...funded,
      automation: { ...funded.automation, robot: { ...funded.automation.robot, owned: true, enabled: true, x, y } },
    },
  };
}

/** 청소 로봇 ON/OFF */
export function toggleRobot(state: IslandState): AutomationResult {
  if (!state.automation.robot.owned) return { ok: false, state, reason: 'missing' };
  return {
    ok: true,
    state: { ...state, automation: { ...state.automation, robot: { ...state.automation.robot, enabled: !state.automation.robot.enabled } } },
  };
}

/** 자동 발주 도우미 구매 (Lv.3+) */
export function buyAutoOrder(state: IslandState): AutomationResult {
  if (state.island.level < AUTOMATION_UNLOCK_LEVEL) return { ok: false, state, reason: 'locked' };
  if (state.automation.autoOrder.owned) return { ok: false, state, reason: 'owned' };
  if (state.resources.coin < AUTO_ORDER_COST) return { ok: false, state, reason: 'coin', cost: AUTO_ORDER_COST };
  const funded = applyResourceDelta(state, { coin: -AUTO_ORDER_COST });
  return {
    ok: true,
    cost: AUTO_ORDER_COST,
    state: { ...funded, automation: { ...funded.automation, autoOrder: { owned: true, enabled: true } } },
  };
}

/** 자동 발주 도우미 ON/OFF */
export function toggleAutoOrder(state: IslandState): AutomationResult {
  if (!state.automation.autoOrder.owned) return { ok: false, state, reason: 'missing' };
  return {
    ok: true,
    state: { ...state, automation: { ...state.automation, autoOrder: { ...state.automation.autoOrder, enabled: !state.automation.autoOrder.enabled } } },
  };
}

function nextOpId(log: OpsLogEntry[]): number {
  let max = 0;
  for (const entry of log) {
    const m = /^op-(\d+)$/.exec(entry.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/** 지금 자동 발주를 해야 하는지 — 시세·재고 조건 (가게 하나) */
export function autoOrderDecision(
  state: IslandState,
  shopId: string,
): { order: boolean; qty: number; immediate: boolean; price: number } {
  const building = state.buildings.find((b) => b.id === shopId);
  if (!building || !isShopOpen(building, state.time.season) || !shopNeedsStock(building.kind)) {
    return { order: false, qty: 0, immediate: false, price: 0 };
  }
  const cap = stockCapacityFor(building.level);
  const total = shopStockTotal(state, shopId);
  const ratio = cap > 0 ? total / cap : 1;
  const price = marketPriceFor(state, 'basic');
  const immediate = ratio <= AUTO_ORDER_IMMEDIATE;
  if (ratio > AUTO_ORDER_THRESHOLD) return { order: false, qty: 0, immediate, price };
  // 시세 기준가 1.2배 초과면 다음 날 보류 (재고 5% 이하는 즉시 발주) — 기준가 8G × 1.2 = 9.6G
  if (!immediate && price > 8 * AUTO_ORDER_PRICE_LIMIT) return { order: false, qty: 0, immediate, price };
  const target = Math.max(1, Math.floor(cap * AUTO_ORDER_TARGET));
  return { order: target > total, qty: Math.max(0, target - total), immediate, price };
}

/**
 * 게임 1분 진행 — 자동 발주 도우미 · 청소 로봇.
 * 바뀐 것이 없으면 같은 상태 참조를 돌려준다.
 */
export function advanceAutomation(state: IslandState, minute: number): IslandState {
  const auto = state.automation;
  if (!auto.autoOrder.owned && !auto.robot.owned) return state;
  let next = state;
  let automation = auto;
  let opsLog = next.opsLog;
  let resChanged = false;
  let warmthDelta = 0;

  /* ① 자동 발주 — 10게임분마다 */
  if (automation.autoOrder.owned && automation.autoOrder.enabled && minute % AUTO_ORDER_INTERVAL === 0) {
    for (const building of next.buildings) {
      if (!isShopOpen(building, next.time.season) || !shopNeedsStock(building.kind)) continue;
      const decision = autoOrderDecision(next, building.id);
      if (!decision.order) continue;
      let ordered = 0;
      let spent = 0;
      for (let k = 0; k < decision.qty; k += 1) {
        const res = buyIngredient(next, building.id, 'basic');
        if (!res.ok) break;
        next = res.state;
        ordered += 1;
        spent += res.price ?? 0;
      }
      if (ordered > 0) {
        // buyIngredient 가 이미 코인을 차감했다 — 여기서는 누적 기록만 남긴다
        automation = {
          ...automation,
          autoOrderCount: automation.autoOrderCount + ordered,
          autoOrderSpent: automation.autoOrderSpent + spent,
        };
        const id = nextOpId(opsLog);
        opsLog = [
          {
            id: `op-${id}`,
            kind: 'autoOrder' as const,
            at: { season: next.time.season, day: next.time.day, year: next.time.year, minute: Math.min(1439, minute % 1440) },
            shopId: building.id,
            grade: 'basic' as const,
            qty: ordered,
          },
          ...opsLog,
        ].slice(0, 20);
        resChanged = true;
      }
    }
  }

  /* ② 청소 로봇 — 가장 가까운 쓰레기로 이동, 닿으면 10게임분 간격으로 청소 */
  if (automation.robot.owned && automation.robot.enabled) {
    const robot = automation.robot;
    let rx = robot.x;
    let ry = robot.y;
    let lastClean = robot.lastCleanMinute;
    let cleaned = automation.robotCleaned;
    let trashList = next.trash;
    let moved = false;
    if (trashList.length > 0) {
      let best = trashList[0];
      let bestD = Infinity;
      for (const item of trashList) {
        const d = Math.hypot(item.x + 0.5 - rx, item.y + 0.5 - ry);
        if (d < bestD) {
          bestD = d;
          best = item;
        }
      }
      const tx = best.x + 0.5;
      const ty = best.y + 0.5;
      if (bestD <= ROBOT_CLEAN_RANGE) {
        const canClean = lastClean === null || minute - lastClean >= ROBOT_CLEAN_INTERVAL;
        if (canClean) {
          trashList = trashList.filter((item) => item.id !== best.id);
          lastClean = minute;
          cleaned += 1;
          warmthDelta += TRASH_CLEAN_WARMTH;
          const id = nextOpId(opsLog);
          opsLog = [
            {
              id: `op-${id}`,
              kind: 'robotClean' as const,
              at: { season: next.time.season, day: next.time.day, year: next.time.year, minute: Math.min(1439, minute % 1440) },
              shopId: '',
              grade: 'basic' as const,
              qty: 1,
            },
            ...opsLog,
          ].slice(0, 20);
          moved = true;
        }
      } else {
        const step = Math.min(bestD, ROBOT_SPEED);
        rx += ((tx - rx) / bestD) * step;
        ry += ((ty - ry) / bestD) * step;
        moved = true;
      }
    } else {
      // 쓰레기가 없으면 본섬 카페 앞으로 천천히 돌아온다
      const home = next.buildings.find((b) => b.kind === 'takeout-cafe') ?? next.buildings[0];
      if (home) {
        const hx = home.x + home.w + 0.5;
        const hy = home.y + home.h + 0.5;
        const d = Math.hypot(hx - rx, hy - ry);
        if (d > 0.8) {
          const step = Math.min(d, ROBOT_SPEED);
          rx += ((hx - rx) / d) * step;
          ry += ((hy - ry) / d) * step;
          moved = true;
        }
      }
    }
    if (moved || trashList !== next.trash) {
      automation = {
        ...automation,
        robotCleaned: cleaned,
        robot: { ...automation.robot, x: rx, y: ry, lastCleanMinute: lastClean },
      };
      if (trashList !== next.trash) {
        next = { ...next, trash: trashList };
        resChanged = true;
      }
      resChanged = true;
    }
  }

  if (!resChanged && automation === auto) return state;
  next = { ...next, automation, opsLog };
  if (warmthDelta !== 0) {
    next = applyResourceDelta(next, { warmth: warmthDelta });
  }
  return next;
}

/** 절대 일차 → 다음 날 아침 표시용 (테스트·로그용) */
export function todayAbs(state: IslandState): number {
  return absoluteDay(state.time);
}

/** 오늘 처음 실행 시각 확인용 — 자동 발주 검사 시각 (06:00 = 360) */
export const FIRST_AUTO_ORDER_MINUTE = DAY_START_MINUTE;
