/**
 * 봉봉 아일랜드 — 본토 관광객 배회 + 여객선 시간표 + 고정 현실시간 속도 (2027-01-02).
 *
 * - 여객선(배) 항해: 거리와 상관없이 **일정한 고정 속도(월드 칸/초)** — 항해 시간 = 경로 길이 / 속도
 * - 관광객 걷기: 일꾼처럼 지형과 상관없이 **고정 현실시간 속도(월드 칸/초)**
 * - 여객선 시간표 (항구(부두)가 1개 이상일 때만 운항):
 *     본토 출발 08:00 · 12:00 · 16:00 · 20:00 (4시간 간격 — 왕복 항해(약 3시간 30분)보다 길어 매 출항을 지킨다)
 *     섬 출발   도착 시각 + 정박 12분 (정해진 정박 시간이 차면 귀가 관광객 승선 → 본토로 회항)
 *     본토에서 출발 → 고정 속도로 섬 항구 도착·하선 → 섬 출항 시각에 귀가 관광객 승선 → 본토로 회항
 * - 본토 관광객은 선착장 둘레를 배회하다가 출항 시각이 가까워지면 선착장으로 모여 승선한다.
 */
import { mulberry32 } from './iso';
import { mainlandPier, isMainlandTile } from './mainland';
import { GAME_MINUTES_PER_REAL_SECOND } from './clock';
import type { FerryState, IslandBoat, MainlandTourist } from './types';

export interface Pt {
  x: number;
  y: number;
}

/** 관광객 걷기 속도 — 고정 현실시간 속도 (월드 칸/초). 지형·돌길과 상관없이 언제나 같다 */
export const GUEST_TILES_PER_SEC = 2.4;
/** 여객선(배) 항해 속도 — 고정 현실시간 속도 (월드 칸/초) */
export const FERRY_SPEED_TILES_PER_SEC = 1.5;

/** 현실 초 → 게임 분 */
export function realSecondsToGameMinutes(seconds: number): number {
  return seconds * GAME_MINUTES_PER_REAL_SECOND;
}
/** 게임 분 → 현실 초 */
export function gameMinutesToRealSeconds(minutes: number): number {
  return minutes / GAME_MINUTES_PER_REAL_SECOND;
}
/** 고정 속도(칸/초) → 게임 1분에 걷는 칸 */
export function tilesPerGameMinute(tilesPerSec: number): number {
  return tilesPerSec / GAME_MINUTES_PER_REAL_SECOND;
}

/** 관광객 걷기 — 게임 1분당 칸 */
export const GUEST_TILES_PER_GAME_MINUTE = tilesPerGameMinute(GUEST_TILES_PER_SEC);
/** 여객선 항해 — 게임 1분당 칸 */
export const FERRY_TILES_PER_GAME_MINUTE = tilesPerGameMinute(FERRY_SPEED_TILES_PER_SEC);

/* ---------- 항로 곡선 (render · fogLayer · 항해 시간이 함께 쓴다) ---------- */

/** 살짝 휘는 항로의 매개변수 k(0~1) 지점 */
export function boatCurvePoint(from: Pt, to: Pt, k: number): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const bend = Math.sin(Math.PI * Math.min(1, Math.max(0, k))) * Math.min(1.6, d * 0.12);
  return {
    x: from.x + dx * k + (-dy / d) * bend,
    y: from.y + dy * k + (dx / d) * bend,
  };
}

const ROUTE_SAMPLES = 32;
interface RouteTable {
  key: string;
  params: number[];
  cum: number[];
  length: number;
}
let ROUTE_CACHE: RouteTable | null = null;

function routeTable(from: Pt, to: Pt): RouteTable {
  const key = `${from.x.toFixed(2)},${from.y.toFixed(2)}>${to.x.toFixed(2)},${to.y.toFixed(2)}`;
  if (ROUTE_CACHE && ROUTE_CACHE.key === key) return ROUTE_CACHE;
  const params: number[] = [];
  const cum: number[] = [0];
  let prev = boatCurvePoint(from, to, 0);
  let length = 0;
  for (let i = 1; i <= ROUTE_SAMPLES; i += 1) {
    const k = i / ROUTE_SAMPLES;
    const p = boatCurvePoint(from, to, k);
    length += Math.hypot(p.x - prev.x, p.y - prev.y);
    params.push(k);
    cum.push(length);
    prev = p;
  }
  ROUTE_CACHE = { key, params, cum, length };
  return ROUTE_CACHE;
}

/** 항로 곡선 길이 (칸) */
export function boatRouteLength(from: Pt, to: Pt): number {
  return routeTable(from, to).length;
}

/** 항로 위 호길이 비율 u(0~1) 지점 — 일정한 속도로 미끄러지듯 이동하는 좌표 */
export function boatRoutePointAt(from: Pt, to: Pt, u: number): Pt {
  const table = routeTable(from, to);
  const target = Math.min(1, Math.max(0, u)) * table.length;
  let lo = 0;
  let hi = table.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (table.cum[mid] <= target) lo = mid;
    else hi = mid;
  }
  const seg = table.cum[hi] - table.cum[lo];
  const t = seg > 1e-9 ? (target - table.cum[lo]) / seg : 0;
  const k = lo === 0 ? t / ROUTE_SAMPLES : (lo + t) / ROUTE_SAMPLES;
  return boatCurvePoint(from, to, Math.min(1, Math.max(0, k)));
}

/** 고정 속도 항해에 걸리는 게임 분 — 경로 길이 / 속도 (거리에 비례, 빠르기가 변하지 않는다) */
export function boatTravelGameMinutes(from: Pt, to: Pt, tilesPerSec: number = FERRY_SPEED_TILES_PER_SEC): number {
  const len = boatRouteLength(from, to);
  return Math.max(1, Math.round(realSecondsToGameMinutes(len / Math.max(0.01, tilesPerSec))));
}

/** 배의 지금 위치 (보간 extraMinutes 포함) — phases: arrive(본토→항구) · leave(항구→본토) */
export function boatVisualPosition(
  boat: Pick<IslandBoat, 'phase' | 'timer' | 'duration'>,
  extraMinutes: number,
  boatDock: Pt,
  boatFar: Pt,
): Pt {
  if (boat.phase === 'docked') return { x: boatDock.x, y: boatDock.y };
  const duration = Math.max(1, boat.duration);
  const progress = Math.min(1, Math.max(0, 1 - boat.timer / duration + extraMinutes / duration));
  if (boat.phase === 'arrive') return boatRoutePointAt(boatFar, boatDock, progress);
  return boatRoutePointAt(boatDock, boatFar, progress);
}

/* ---------- 여객선 시간표 ---------- */

export const FERRY_FIRST_MAINLAND_DEPARTURE = 8 * 60; // 08:00
export const FERRY_INTERVAL_MINUTES = 240; // 4시간 간격
export const FERRY_LAST_MAINLAND_DEPARTURE = 20 * 60; // 20:00
export const FERRY_MAINLAND_DEPARTURES: number[] = [8, 12, 16, 20].map((h) => h * 60);
/** 기본 섬 출항 시각 표 (첫 정박 안내용 — 실제 출항은 여객선 도착 + 정박 시간) */
export const FERRY_ISLAND_DEPARTURES: number[] = [8, 12, 16, 20].map((h) => h * 60 + 12);
/** 섬 정박 최소 체류 (게임 분 = 현실 초 × 10) — 하선할 시간 */
export const FERRY_ISLAND_DWELL_MINUTES = 12;
/** 선착장으로 모이기 시작하는 여유 (게임 분) */
export const FERRY_PIER_HEAD_MINUTES = 50;
/** 한 번 출항에 태우는 본토 관광객 수 (고정) */
export const FERRY_TOURISTS_PER_TRIP = 4;
/** 본토 관광객 배회 범위 — 선착장 중심 반경 (칸) */
export const MAINLAND_WANDER_RX = 7;
export const MAINLAND_WANDER_RY = 4;
export const MAINLAND_TOURIST_PAUSE_MIN = 3;
export const MAINLAND_TOURIST_PAUSE_MAX = 10;

/** 시각 minute 이후(포함) 가장 가까운 본토 출항 시각 — 없으면 null */
export function nextMainlandDepartureAtOrAfter(minute: number): number | null {
  for (const at of FERRY_MAINLAND_DEPARTURES) if (at >= minute) return at;
  return null;
}

/** 시각 minute 이후(포함) 가장 가까운 섬 출항 시각 — 없으면 null */
export function nextIslandDepartureAtOrAfter(minute: number): number | null {
  for (const at of FERRY_ISLAND_DEPARTURES) if (at >= minute) return at;
  return null;
}

/** HH:MM 표시 (게임 분) */
export function formatFerryClock(minute: number): string {
  const total = ((Math.round(minute) % 1440) + 1440) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function createInitialFerry(): FerryState {
  return {
    phase: 'mainland',
    timer: 0,
    duration: 0,
    passengers: 0,
    nextMainlandDepart: FERRY_MAINLAND_DEPARTURES[0],
    nextIslandDepart: FERRY_ISLAND_DEPARTURES[0],
    trips: 0,
    carriedToIsland: 0,
    carriedHome: 0,
  };
}

/** 새 날(06:00)의 여객선 — 본토에 정박해 첫 출항(08:00)을 기다린다 */
export function resetFerryForDay(): FerryState {
  return createInitialFerry();
}

/* ---------- 관광객 예산 ---------- */

export const GUEST_BUDGET_MIN = 3000;
export const GUEST_BUDGET_MAX = 15000;
/** 3,000 ~ 15,000G 를 500G 단위로 — 카페 메뉴(2,500 ~ 4,000G)와 어우러지는 범위 */
export function rollGuestBudget(rand: () => number): number {
  const steps = Math.round((GUEST_BUDGET_MAX - GUEST_BUDGET_MIN) / 500);
  return GUEST_BUDGET_MIN + Math.floor(rand() * (steps + 1)) * 500;
}

/* ---------- 본토 관광객 ---------- */

function wanderSpot(width: number, height: number, pier: { harbor: Pt }, rand: () => number): Pt {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const x = pier.harbor.x + (rand() * 2 - 1) * MAINLAND_WANDER_RX;
    const y = pier.harbor.y + 1.5 + rand() * MAINLAND_WANDER_RY;
    const gx = Math.min(width - 0.6, Math.max(0.6, x));
    const gy = Math.min(height - 0.6, Math.max(0.6, y));
    if (isMainlandTile(Math.floor(gx), Math.floor(gy), width, height)) return { x: gx, y: gy };
  }
  return { x: pier.harbor.x, y: pier.harbor.y + 1 };
}

/** 선착장 승선 대기 자리 — 잔교 앞 본토 땅에 줄 서듯 조금씩 옆으로 */
export function mainlandPierSpot(index: number, pier: { harbor: Pt }, width: number, height: number): Pt {
  const side = (index % 4) - 1.5;
  const row = Math.floor(index / 4);
  const x = Math.min(width - 0.6, Math.max(0.6, pier.harbor.x + side * 0.55));
  const y = Math.min(height - 0.6, Math.max(0.6, pier.harbor.y + 0.85 + row * 0.5));
  if (isMainlandTile(Math.floor(x), Math.floor(y), width, height)) return { x, y };
  return { x: pier.harbor.x, y: pier.harbor.y + 0.6 };
}

/**
 * 그날 본토 출발 시각마다 태울 관광객을 만든다 — 선착장 둘레에서 배회하다 출항 시각에 승선.
 * 본토·부두가 없으면 빈 목록. 결정적 난수라 같은 저장은 같은 흐름.
 */
export function spawnMainlandTouristsForDay(
  width: number,
  height: number,
  minute: number,
  seed: number,
  nextIdStart: number,
): { tourists: MainlandTourist[]; nextId: number } {
  const pier = mainlandPier(width, height);
  if (!pier) return { tourists: [], nextId: nextIdStart };
  const rng = mulberry32((seed ^ 0x9e3779b1) >>> 0);
  const tourists: MainlandTourist[] = [];
  let id = nextIdStart;
  for (const departAt of FERRY_MAINLAND_DEPARTURES) {
    if (departAt < minute) continue;
    for (let i = 0; i < FERRY_TOURISTS_PER_TRIP; i += 1) {
      const spot = wanderSpot(width, height, pier, rng);
      tourists.push({
        id: id++,
        look: Math.floor(rng() * 6),
        gx: spot.x,
        gy: spot.y,
        tx: spot.x,
        ty: spot.y,
        phase: 'wander',
        timer: Math.floor(rng() * 4),
        departAt,
        budget: rollGuestBudget(rng),
        seed: Math.floor(rng() * 0x7fffffff),
      });
    }
  }
  return { tourists, nextId: id };
}

/** 본토 관광객 한 명을 고정 속도로 목표까지 옮긴다 — 도착 여부 반환 */
export function moveTouristFixedSpeed(t: MainlandTourist, stepTiles: number): boolean {
  const dx = t.tx - t.gx;
  const dy = t.ty - t.gy;
  const d = Math.hypot(dx, dy);
  if (d <= stepTiles || d < 1e-6) {
    t.gx = t.tx;
    t.gy = t.ty;
    return true;
  }
  t.gx += (dx / d) * stepTiles;
  t.gy += (dy / d) * stepTiles;
  return false;
}

/** 본토 관광객 배회 다음 목적지 — 결정적 씨앗으로 선착장 둘레 땅 */
export function nextWanderTarget(t: MainlandTourist, width: number, height: number): Pt {
  const pier = mainlandPier(width, height);
  if (!pier) return { x: t.gx, y: t.gy };
  t.seed = (Math.imul(t.seed, 1664525) + 1013904223) >>> 0;
  const rng = mulberry32(t.seed);
  return wanderSpot(width, height, pier, rng);
}
