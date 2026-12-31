/**
 * 봉봉 아일랜드 Phase 10 — Lv.7 군도 (부속 섬 · 연결 다리 · 셔틀 보트) — GDD §3 · §8-11 · §10-F ⑤ · §10-G ③.
 *
 * Lv.6 → Lv.7 로 넓어질 때(expandIsland · Phase 14: 60×60 → 68×68) 새 바깥 띠를 바다로 바꾸고 그 바다에
 * 부속 섬 3개를 만든다:
 *  - A (북서 · 다리 연결): 4×4 섬 · 2칸짜리 다리(bridge 건물 + 돌길 타일)로 본섬과 이어진다 — 손님이 걸어서 건넌다
 *  - B (북동 · 셔틀 연결): 4×4 섬 · 다리 없음 · 본섬 정류장 ↔ 섬 정류장을 셔틀 보트가 30게임분마다 오간다(정원 12명 · 무료)
 *  - C (남서 · 풍경): 4×4 섬 · 구조물 없음
 * 부두는 남쪽 해안(23~24, 47)으로 옮겨지고, 부두에서 본섬까지 2칸 폭 돌길 둑(23~24, 43~46)으로 이어진다.
 *
 * 손님이 다른 섬 가게에 가려면: 같은 육지면 걸어서(findRoute) · 다리로 이어진 섬이면 걸어서 ·
 * 셔틀 섬이면 정류장에서 기다렸다 셔틀을 타고 건너간다(rideTimer).
 */
import { mulberry32 } from './iso';
import type { ArchipelagoState, Building, IslandGrid, IslandState, ShuttleState } from './types';

/** 군도 시작 레벨 */
export const ARCHIPELAGO_LEVEL = 7;
/** 셔틀 보트 간격 (게임 분) */
export const SHUTTLE_INTERVAL = 30;
/** 셔틀 보트 정원 */
export const SHUTTLE_CAPACITY = 12;
/** 셔틀 건너는 시간 (게임 분) */
export const SHUTTLE_RIDE_MINUTES = 2;

export function createInitialShuttle(): ShuttleState {
  return { phase: 'idle', timer: 0, trips: 0, lastDepartMinute: null };
}

export interface IsletDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bridge: boolean;
  shuttle: boolean;
}

/** Lv.7 기준 부속 섬 자리 (바다 띠 안 — 섬 크기에 상대적으로 따라간다) */
export function archipelagoIslets(width: number, height: number): IsletDef[] {
  return [
    { id: 'islet-a', x: 1, y: 1, w: 4, h: 4, bridge: true, shuttle: false },
    { id: 'islet-b', x: width - 5, y: 1, w: 4, h: 4, bridge: false, shuttle: true },
    { id: 'islet-c', x: 1, y: height - 5, w: 4, h: 4, bridge: false, shuttle: false },
  ];
}

function isFreeLand(state: { buildings: Building[]; nodes: { x: number; y: number }[]; island: IslandGrid }, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= state.island.width || y >= state.island.height) return false;
  if (state.island.tiles[y][x] === 'water') return false;
  if (state.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) return false;
  if (state.nodes.some((n) => n.x === x && n.y === y)) return false;
  return true;
}

function nextShuttleStopId(state: { buildings: Building[] }, tile: string): string {
  const base = `bld-shuttle-stop-${tile}`;
  const used = new Set(state.buildings.map((b) => b.id));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

function nextBridgeId(state: { buildings: Building[] }, x: number, y: number): string {
  const base = `bld-bridge-${x}-${y}`;
  const used = new Set(state.buildings.map((b) => b.id));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/**
 * Lv.7 확장 직후 상태에 군도를 만든다 — `oldW`·`oldH` 는 확장 전 섬 크기(38×38).
 * 새 바깥 띠를 바다로 바꾸고 부속 섬·다리·셔틀 정류장·부두 둑을 놓는다.
 */
export function applyArchipelago(state: IslandState, oldW: number, oldH: number): IslandState {
  const { width: W, height: H } = state.island;
  const ox = Math.floor((W - oldW) / 2);
  const oy = Math.floor((H - oldH) / 2);
  const tiles = state.island.tiles.map((row) => row.slice());

  // ① 새 바깥 띠 = 바다
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const inOld = x >= ox && x < ox + oldW && y >= oy && y < oy + oldH;
      if (!inOld) tiles[y][x] = 'water';
    }
  }

  // ② 부속 섬 3개 — 4×4 잔디
  const islets = archipelagoIslets(W, H);
  for (const islet of islets) {
    for (let j = 0; j < islet.h; j += 1) {
      for (let i = 0; i < islet.w; i += 1) {
        const x = islet.x + i;
        const y = islet.y + j;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const edge = i === 0 || j === 0 || i === islet.w - 1 || j === islet.h - 1;
        tiles[y][x] = edge ? 'grass' : 'grass';
      }
    }
  }

  const addedBuildings: Building[] = [];
  const bridgeIds: string[] = [];
  const work = { ...state, island: { ...state.island, tiles }, buildings: [...state.buildings] };

  // ③ 다리 — 부속 섬 A 남동쪽 모서리에서 본섬 북서쪽 모서리까지 2칸 (돌길 타일 + bridge 건물)
  const a = islets.find((i) => i.bridge)!;
  const bridgeCells: [number, number][] = [
    [a.x + a.w - 1, a.y + a.h],
    [ox, oy],
  ];
  for (const [x, y] of bridgeCells) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    tiles[y][x] = 'path';
    const id = nextBridgeId(work, x, y);
    const bridge: Building = { id, kind: 'bridge', name: '다리', x, y, w: 1, h: 1 };
    addedBuildings.push(bridge);
    bridgeIds.push(id);
    work.buildings.push(bridge);
  }

  // ④ 부두 둑 — 부두(남쪽 해안 가운데)에서 본섬 남쪽 해안까지 2칸 폭 돌길
  const dock = work.buildings.find((b) => b.kind === 'dock');
  const dx = dock ? dock.x : Math.floor(W / 2) - 1;
  const dw = dock ? dock.w : 2;
  const dockRow = dock ? dock.y : H - 1;
  for (let x = dx; x < dx + dw; x += 1) {
    for (let y = oy + oldH; y < dockRow; y += 1) {
      if (x >= 0 && y >= 0 && x < W && y < H && tiles[y][x] === 'water') tiles[y][x] = 'path';
    }
  }
  // 부두가 놓인 타일은 잔디(육지)로 되돌린다
  if (dock) {
    for (let i = 0; i < dock.w; i += 1) {
      for (let j = 0; j < dock.h; j += 1) {
        const x = dock.x + i;
        const y = dock.y + j;
        if (x >= 0 && y >= 0 && x < W && y < H) tiles[y][x] = 'grass';
      }
    }
  }

  // ⑤ 셔틀 정류장 — 본섬 정류장(섬 B 가까운 본섬 가장자리) · 섬 B 정류장(섬 B 남쪽 가장자리)
  const b = islets.find((i) => i.shuttle)!;
  work.island = { ...state.island, tiles };
  const mainCandidates: [number, number][] = [];
  for (let k = 0; k < 6; k += 1) {
    mainCandidates.push([ox + oldW - 1 - (k % 3), oy + Math.floor(k / 3)]);
    mainCandidates.push([ox + oldW - 1 - (k % 3), oy + 1 + Math.floor(k / 3)]);
  }
  let mainTile: [number, number] | null = null;
  for (const [x, y] of mainCandidates) {
    if (isFreeLand(work, x, y)) {
      mainTile = [x, y];
      break;
    }
  }
  if (!mainTile) mainTile = [ox + oldW - 2, oy + 1];
  const isletTile: [number, number] = [b.x + 1, b.y + b.h - 1];

  const mainStop: Building = {
    id: nextShuttleStopId(work, `${mainTile[0]}-${mainTile[1]}`),
    kind: 'shuttle-stop',
    name: '셔틀 정류장',
    x: mainTile[0],
    y: mainTile[1],
    w: 1,
    h: 1,
  };
  addedBuildings.push(mainStop);
  work.buildings.push(mainStop);
  const isletStop: Building = {
    id: nextShuttleStopId(work, `${isletTile[0]}-${isletTile[1]}`),
    kind: 'shuttle-stop',
    name: '셔틀 정류장',
    x: isletTile[0],
    y: isletTile[1],
    w: 1,
    h: 1,
  };
  addedBuildings.push(isletStop);
  work.buildings.push(isletStop);

  const archipelago: ArchipelagoState = {
    islets: islets.map((i) => ({ ...i })),
    bridgeIds,
    stops: { main: mainStop.id, islet: isletStop.id },
    shuttle: createInitialShuttle(),
  };

  return {
    ...state,
    island: { ...state.island, tiles },
    buildings: [...state.buildings, ...addedBuildings],
    archipelago,
  };
}

/** 저장을 읽을 때 — 이미 Lv.7 인데 군도 정보가 없으면 새로 만든다 (v6 저장 호환)
 * Phase 13 — Lv.7 이 48×48 → 52×52 로 넓어져(확장 전 44×44) 옛 48×48 저장도 그대로 읽는다 */
export function ensureArchipelago(state: IslandState): IslandState {
  if (state.archipelago || state.island.level < ARCHIPELAGO_LEVEL || state.island.width < 48) return state;
  // Phase 14 — Lv.7 이 68×68 로 넓어져(확장 전 60×60) · 옛 52×52(44) · 48×48(38) 저장도 그대로 읽는다
  const oldW = state.island.width >= 68 ? 60 : state.island.width >= 52 ? 44 : 38;
  const oldH = oldW;
  return applyArchipelago(state, oldW, oldH);
}

/* ---------- 육지 연결 요소 (다리로 이어진 섬은 같은 요소) ---------- */

export interface Landmasses {
  width: number;
  height: number;
  /** comp[y * W + x] — 물이면 -1 */
  comp: Int16Array;
  count: number;
}

/** 물이 아닌 타일(육지 · 돌길 · 다리)의 연결 요소 — BFS */
export function landmassMap(island: IslandGrid): Landmasses {
  const { width: W, height: H, tiles } = island;
  const comp = new Int16Array(W * H);
  comp.fill(-1);
  let count = 0;
  const queue: number[] = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const start = y * W + x;
      if (tiles[y][x] === 'water' || comp[start] !== -1) continue;
      const id = count;
      count += 1;
      comp[start] = id;
      queue.length = 0;
      queue.push(start);
      for (let head = 0; head < queue.length; head += 1) {
        const idx = queue[head];
        const cx = idx % W;
        const cy = (idx - cx) / W;
        const nbrs: [number, number][] = [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ];
        for (const [nx, ny] of nbrs) {
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const nIdx = ny * W + nx;
          if (tiles[ny][nx] === 'water' || comp[nIdx] !== -1) continue;
          comp[nIdx] = id;
          queue.push(nIdx);
        }
      }
    }
  }
  return { width: W, height: H, comp, count };
}

export function compAt(m: Landmasses, gx: number, gy: number): number {
  const x = Math.floor(gx);
  const y = Math.floor(gy);
  if (x < 0 || y < 0 || x >= m.width || y >= m.height) return -1;
  return m.comp[y * m.width + x] ?? -1;
}

/* ---------- 셔틀 정류장 ---------- */

export interface ShuttleStops {
  main: Building;
  islet: Building;
}

export function shuttleStops(state: IslandState): ShuttleStops | null {
  const arch = state.archipelago;
  if (!arch) return null;
  const main = state.buildings.find((b) => b.id === arch.stops.main && b.kind === 'shuttle-stop');
  const islet = state.buildings.find((b) => b.id === arch.stops.islet && b.kind === 'shuttle-stop');
  if (!main || !islet) return null;
  return { main, islet };
}

/** 셔틀 출발 시각인가 — 하루 시작 06:00(360)부터 30게임분마다 */
export function isShuttleDeparture(minute: number): boolean {
  if (minute < 360) return false;
  return (minute - 360) % SHUTTLE_INTERVAL === 0;
}

/** 셔틀 보트 위치 (격자 좌표) — 렌더 보간용 */
export function shuttleBoatPos(stops: ShuttleStops, shuttle: ShuttleState, extraMinutes = 0): { x: number; y: number } {
  const from = { x: stops.main.x + 0.5, y: stops.main.y + 0.5 };
  const to = { x: stops.islet.x + 0.5, y: stops.islet.y + 0.5 };
  if (shuttle.phase === 'idle') return from;
  const d = Math.max(1, SHUTTLE_RIDE_MINUTES);
  const elapsed = SHUTTLE_RIDE_MINUTES - Math.max(0, shuttle.timer) + extraMinutes;
  const k = Math.min(1, Math.max(0, elapsed / d));
  const eased = 0.5 - Math.cos(Math.PI * k) / 2; // 양끝 가속·감속
  const a = shuttle.phase === 'out' ? from : to;
  const b = shuttle.phase === 'out' ? to : from;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.sin(Math.PI * eased) * Math.min(1.2, dist * 0.1); // 살짝 휘는 항로
  return {
    x: a.x + dx * eased + (-dy / dist) * bend,
    y: a.y + dy * eased + (dx / dist) * bend,
  };
}

/** 렌더용 — 섬 이름표 대신 쓰는 결정적 장식 시드 */
export function isletSeed(islet: IsletDef): number {
  const rng = mulberry32((islet.x * 131 + islet.y * 977) >>> 0);
  return Math.floor(rng() * 10000);
}
