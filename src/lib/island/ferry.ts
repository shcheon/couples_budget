/**
 * 봉봉 아일랜드 — 본토 관광객 배회 + 여객선 1일 1회 왕복(08:00 · 22:00) + 고정 현실시간 속도 (2027-01-02).
 *
 * - 여객선(배) 항해: 거리와 상관없이 **일정한 고정 속도(월드 칸/초 = 1.5칸/초)** — 항해 시간 = 항로 호길이 / 속도
 * - 관광객 걷기: 일꾼처럼 지형과 상관없이 **고정 현실시간 속도(월드 칸/초 = 2.4칸/초)**
 * - 여객선 시간표 — **하루 딱 1회 왕복** (항구(부두)가 1개 이상일 때만 운항):
 *     아침 08:00  본토 선착장 출항 → 본토 관광객 승선 → 섬 항구 도착·하선 (섬에서 하루 종일 자유 관광)
 *     저녁 22:00  섬 항구 회항 → 항구에서 귀가를 기다리는 관광객 승선 → 본토 선착장 도착 → 다음 날 08:00까지 대기
 *   배는 섬 항구에 08:00 출항 후 도착 시각부터 22:00까지 줄곧 정박해 있다.
 * - 본토 관광객은 **항구(부두) 유무와 상관없이** 본토 육지를 배회한다. 부두가 있을 때만 08:00 출항이 가까워지면
 *   선착장으로 모여 승선한다. (하루 종일 본토에 다음 손님들이 배회한다)
 */
import { mulberry32 } from './iso';
import { mainlandPier, isMainlandTile, mainlandTop, mainlandDecor, mainlandApartmentDoors } from './mainland';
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

/**
 * 여객선 표시 위치 (보간 extraMinutes 포함) — 항해 중에는 항로 호길이 비율만큼 일정한 속도로 움직인다.
 *  - mainland: 본토 선착장 접안 자리(boatFar)에 정박
 *  - island: 섬 항구 접안 자리(boatDock)에 정박 (도착 ~ 22:00)
 *  - to-island / to-mainland: timer 가 1게임분마다 1씩 줄고, extraMinutes 로 그 사이를 미리 당겨 그린다
 */
export function ferryVisualPosition(
  ferry: Pick<FerryState, 'phase' | 'timer' | 'duration'>,
  extraMinutes: number,
  boatDock: Pt,
  boatFar: Pt,
): Pt {
  if (ferry.phase === 'mainland') return { x: boatFar.x, y: boatFar.y };
  if (ferry.phase === 'island') return { x: boatDock.x, y: boatDock.y };
  const duration = Math.max(1, ferry.duration);
  const progress = Math.min(1, Math.max(0, 1 - ferry.timer / duration + extraMinutes / duration));
  return ferry.phase === 'to-island'
    ? boatRoutePointAt(boatFar, boatDock, progress)
    : boatRoutePointAt(boatDock, boatFar, progress);
}

/* ---------- 여객선 시간표 — 하루 딱 1회 왕복 (08:00 출항 / 22:00 회항) ---------- */

/** 아침 본토 출항 시각 — 08:00 하루 한 번 */
export const FERRY_MAINLAND_DEPARTURE = 8 * 60;
/** 저녁 섬 회항 시각 — 22:00 하루 한 번 */
export const FERRY_ISLAND_DEPARTURE = 22 * 60;
/** 본토 출항 시각 표 (하루 1회: 08:00) */
export const FERRY_MAINLAND_DEPARTURES: number[] = [FERRY_MAINLAND_DEPARTURE];
/** 섬 출항(회항) 시각 표 (하루 1회: 22:00) */
export const FERRY_ISLAND_DEPARTURES: number[] = [FERRY_ISLAND_DEPARTURE];
/**
 * 2027-01-02 사용자 요청 "본토에서 섬으로 가는 배를 탈 때 06시부터 탑승 시작해" —
 * 본토 선착장 승선 시작 시각(06:00). 06:00~08:00 사이에만 선착장으로 모여 배에 오르고,
 * 08:00 에 출항한다. 그 전(야간·새벽)에는 빈 배로 본토에 정박해 기다린다.
 */
export const FERRY_BOARDING_START = 6 * 60;
/** 선착장으로 모이기 시작하는 여유 (게임 분) — 08:00 출항 120게임분 전(06:00)부터 */
export const FERRY_PIER_HEAD_MINUTES = FERRY_MAINLAND_DEPARTURE - FERRY_BOARDING_START;
/** 한 번 출항에 태우는 본토 관광객 수 (기본 Lv.1 기준 — 부두 업그레이드 Lv.1~6 에서는 4~9명) */
export const FERRY_TOURISTS_PER_TRIP = 4;
/** 본토 관광객 배회 범위 — 선착장 중심 반경 (칸) */
export const MAINLAND_WANDER_RX = 7;
export const MAINLAND_WANDER_RY = 4;
export const MAINLAND_TOURIST_PAUSE_MIN = 3;
export const MAINLAND_TOURIST_PAUSE_MAX = 10;

/** 시각 minute 이후(포함) 가장 가까운 본토 출항 시각 — 오늘 출항이 지났으면 null */
export function nextMainlandDepartureAtOrAfter(minute: number): number | null {
  for (const at of FERRY_MAINLAND_DEPARTURES) if (at >= minute) return at;
  return null;
}

/** 시각 minute 이후(포함) 가장 가까운 섬 출항 시각 — 오늘 회항이 지났으면 null */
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
    toUnload: 0,
    nextMainlandDepart: FERRY_MAINLAND_DEPARTURE,
    nextIslandDepart: FERRY_ISLAND_DEPARTURE,
    trips: 0,
    carriedToIsland: 0,
    carriedHome: 0,
  };
}

/** 새 날(06:00)의 여객선 — 본토에 정박해 08:00 출항을 기다린다 */
export function resetFerryForDay(): FerryState {
  return createInitialFerry();
}

/* ---------- 관광객 예산 ---------- */

export const GUEST_BUDGET_MIN = 3000;
export const GUEST_BUDGET_MAX = 15000;
/**
 * 2027-01-02 사용자 요청 "관광객들마다 가진 보유금은 다달라 거지도 잇고 부자도 잇고":
 * 관광객 보유금 3계층 분포 —
 *  - 알뜰/거지형 15%: 0 ~ 3,000G (500 단위)
 *  - 일반 관광객 70%: 3,000 ~ 15,000G (500 단위)
 *  - 부자/큰손 15%: 15,000 ~ 50,000G (1,000 단위)
 */
export const GUEST_BUDGET_RICH_MAX = 50000;
export const GUEST_BUDGET_POOR_RATE = 0.15;
export const GUEST_BUDGET_RICH_RATE = 0.15;

export function rollGuestBudget(rand: () => number): number {
  const tier = rand();
  if (tier < GUEST_BUDGET_POOR_RATE) {
    // 알뜰/거지형 — 0 ~ 3,000G 미만 (0,500,…,2,500)
    const steps = Math.max(1, Math.round(GUEST_BUDGET_MIN / 500)); // 6
    return Math.floor(rand() * steps) * 500;
  }
  if (tier >= 1 - GUEST_BUDGET_RICH_RATE) {
    // 부자/큰손 — 15,000 ~ 50,000G (경계 15,000 부터는 부자 계층)
    const steps = Math.round((GUEST_BUDGET_RICH_MAX - GUEST_BUDGET_MAX) / 1000) + 1; // 36
    return GUEST_BUDGET_MAX + Math.floor(rand() * steps) * 1000;
  }
  // 일반 관광객 — 3,000 ~ 15,000G 미만 (3,000,3,500,…,14,500)
  const steps = Math.round((GUEST_BUDGET_MAX - GUEST_BUDGET_MIN) / 500); // 24
  return GUEST_BUDGET_MIN + Math.floor(rand() * steps) * 500;
}

/* ---------- 본토 관광객 ---------- */

/**
 * 본토 육지 위 배회 지점 — 선착장 둘레 반경(MAINLAND_WANDER_RX·RY) 안이되
 * **실제 본토 육지(그 잔디·언덕이 그려지는 땅) 안**으로 해안선(mainlandTop)에 맞춰 자른다.
 * (예전에는 둘레가 반도 바깥 바다까지 넓어 대부분 물이라 버려지고, 12번 실패하면 모두 선착장 앞 한 점에 뭉쳤다)
 */
function wanderSpot(width: number, height: number, pier: { harbor: Pt }, rand: () => number): Pt {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const x = pier.harbor.x + (rand() * 2 - 1) * MAINLAND_WANDER_RX;
    const gx = Math.min(width - 0.7, Math.max(0.7, x));
    // 그 열의 해안선 행 — 육지는 이 행부터 아래(남쪽)로 이어진다
    const top = mainlandTop(Math.floor(gx), width, height);
    if (top >= height) continue;
    const yMin = Math.max(top + 0.75, pier.harbor.y + 1.4);
    const yMax = Math.min(height - 0.7, top + MAINLAND_WANDER_RY + 2.2);
    if (yMax <= yMin) continue;
    const gy = yMin + rand() * (yMax - yMin);
    if (isMainlandTile(Math.floor(gx), Math.floor(gy), width, height)) return { x: gx, y: gy };
  }
  return { x: pier.harbor.x, y: Math.min(height - 0.7, pier.harbor.y + 1.4) };
}

/* ---------- 선착장 대기줄 (2027-01-02 — "본토에서 관광객들이 섬으로 가기 위해 배 편에서 웨이팅하는 거") ---------- */

/** 대기줄 한 줄의 인원 — 4명까지는 잔교 앞에 깔끔하게 1렬로 선다 (넘으면 뒤에 2렬째) */
export const MAINLAND_QUEUE_PER_ROW = 4;
/** 대기줄 옆 간격 (칸) — 어깨가 살짝 닿을 정도로 질서 정연하게 */
export const MAINLAND_QUEUE_STEP = 0.62;

/**
 * 선착장 승선 대기 자리 — 잔교 바로 앞 광장에 줄 서듯 나란히.
 * 0~3번은 잔교 앞 1렬(가운데 = 잔교 열), 4번부터는 한 걸음 뒤 2렬.
 * 모두 본토 육지(잔디 대신 포장 광장) 위의 좌표다.
 */
export function mainlandPierSpot(index: number, pier: { harbor: Pt }, width: number, height: number): Pt {
  const row = Math.floor(index / MAINLAND_QUEUE_PER_ROW);
  const col = index % MAINLAND_QUEUE_PER_ROW;
  const x = Math.min(width - 0.7, Math.max(0.7, pier.harbor.x + (col - (MAINLAND_QUEUE_PER_ROW - 1) / 2) * MAINLAND_QUEUE_STEP));
  // 해안선 첫 칸(shoreY)을 넘어선 광장 위 — harbor.y(shoreY+0.02) + 1.35 이상이면 반올림한 해안선 안이다
  const y = Math.min(height - 0.7, Math.max(0.7, pier.harbor.y + 1.35 + row * 0.56));
  if (isMainlandTile(Math.floor(x), Math.floor(y), width, height)) return { x, y };
  return { x: pier.harbor.x, y: Math.min(height - 0.7, pier.harbor.y + 1.4) };
}

/**
 * 그날 본토 출발 시각(08:00)에 태울 관광객을 만든다 — 선착장 둘레 본토 땅에서 배회하다 출항 시각에 승선.
 * 본토가 없는 작은 월드면 빈 목록. 결정적 난수라 같은 저장은 같은 흐름.
 */
export function spawnMainlandTouristsForDay(
  width: number,
  height: number,
  minute: number,
  seed: number,
  nextIdStart: number,
  /** 2027-01-02 — 부두 업그레이드 Lv.1~6 여객선 최대 탑승 인원 (Lv.1 4명 → Lv.6 9명) */
  touristsPerTrip: number = FERRY_TOURISTS_PER_TRIP,
): { tourists: MainlandTourist[]; nextId: number } {
  const pier = mainlandPier(width, height);
  if (!pier) return { tourists: [], nextId: nextIdStart };
  const rng = mulberry32((seed ^ 0x9e3779b1) >>> 0);
  const tourists: MainlandTourist[] = [];
  let id = nextIdStart;
  // 본토 대기줄 시각 표시 상한 12명 — 성능 유지 (탑승 인원 자체는 부두 정원까지 배 위 숫자 배지로)
  const perTrip = Math.max(1, Math.min(12, Math.round(touristsPerTrip)));
  // 2027-01-02 (v2.1.118) — 관광객은 본토 주거 도시 건물(아파트) 문 앞에서 스폰되어 거리로 걸어 나온다
  const doors = mainlandApartmentDoors(width, height);
  for (const departAt of FERRY_MAINLAND_DEPARTURES) {
    if (departAt < minute - 1) continue;
    for (let i = 0; i < perTrip; i += 1) {
      const spot = wanderSpot(width, height, pier, rng);
      const door = doors.length > 0 ? doors[Math.floor(rng() * doors.length) % doors.length] : null;
      tourists.push({
        id: id++,
        look: Math.floor(rng() * 6),
        gx: door ? door.gx : spot.x,
        gy: door ? door.gy : spot.y,
        tx: spot.x,
        ty: spot.y,
        phase: 'wander',
        timer: Math.floor(rng() * 2),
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

/** 본토 관광객 배회 다음 목적지 — 결정적 씨앗으로 선착장 둘레 본토 땅 */
export function nextWanderTarget(t: MainlandTourist, width: number, height: number): Pt {
  const pier = mainlandPier(width, height);
  if (!pier) return { x: t.gx, y: t.gy };
  t.seed = (Math.imul(t.seed, 1664525) + 1013904223) >>> 0;
  const rng = mulberry32(t.seed);
  return wanderSpot(width, height, pier, rng);
}

/**
 * 2027-01-02 사용자 요청 "페리가 섬에서 본토로 도착했을 때 사람은 다 내려서 집으로 가야지" —
 * 본토로 돌아온 귀가 승객이 걸어 들어갈 본토 항구 도시의 건물(도시 블록) 앞 자리.
 * 관광객 id 로 결정적으로 고르고, 이름 앞 길(도로·광장 쪽)으로 들어간다.
 */
export function mainlandHomeTarget(touristId: number, width: number, height: number): Pt {
  const pier = mainlandPier(width, height);
  if (!pier) return { x: 0, y: 0 };
  // 2027-01-02 (v2.1.118) — 먼저 본토 아파트(주거 도시 건물) 문 앞으로 귀가시킨다
  const doors = mainlandApartmentDoors(width, height);
  if (doors.length > 0) {
    const d = doors[Math.abs(Math.floor(touristId) * 7 + 3) % doors.length];
    return { x: d.gx, y: d.gy };
  }
  const blocks = mainlandDecor(width, height).filter((d) => d.kind === 'cityBlock');
  if (blocks.length > 0) {
    const b = blocks[Math.abs(Math.floor(touristId) * 7 + 3) % blocks.length];
    // 건물은 남쪽(행 74.5 · 78.65)에 서 있으므로 앞마당은 북쪽(더 작은 행) 쪽이다
    const gy = Math.min(height - 0.8, Math.max(0.8, b.gy - 1.05));
    const gx = Math.min(width - 0.8, Math.max(0.8, b.gx));
    if (isMainlandTile(Math.floor(gx), Math.floor(gy), width, height)) return { x: gx, y: gy };
  }
  // 건물 좌표가 없으면 선착장 앞 광장 안쪽으로
  return { x: pier.harbor.x, y: Math.min(height - 0.8, pier.harbor.y + 2.2) };
}
