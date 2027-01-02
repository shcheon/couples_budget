/**
 * 봉봉 아일랜드 — 전장의 안개 · 큰 월드 지도 (2027-01-02 사용자 요청).
 *
 * "지도에서 현재 기본 섬 이외에 영역은 블랙으로 가려주고 땅을 넓힐수록 블랙 영역이
 *  보이도록해. 마치 스타크래프트처럼 지도에서 맵을 밝히는 느낌이야."
 * "그래서 지도를 가능하면 크게 만들어야해"
 * "또다른 섬을 만들어주고 그 섬에 자원을 배치해줘야해"
 * "섬과 섬이 이어져야 그 섬에서 자원을 채취할 수 있는거야"
 *
 * - 월드 격자는 저장 상한과 같은 80×80. 기본 섬(24×24)은 한가운데에 있고,
 *   네 모서리 쪽 바다에 자원 섬 4개가 안개 속에 숨어 있다.
 * - 밝혀지는 영역 = 본섬과 **땅으로 이어진** 육지 + 그 둘레 몇 칸.
 *   땅을 한 칸씩 사서 다리를 놓으면 안개가 그만큼 걷히고, 다른 섬에 닿으면
 *   그 섬 전체가 이어진 육지가 되어 밝혀진다.
 * - 이어지지 않은 섬의 자원은 채취할 수 없고, 건물도 지을 수 없고,
 *   땅 사기도 본섬 쪽에서만 이어 나갈 수 있다.
 */
import { landmassMap } from './archipelago';
import type { Building, IslandGrid, ResourceNode, ResourceNodeKind, TileTerrain } from './types';

/** 월드 지도 크기 — 저장 정규화 상한(80)과 같다 */
export const WORLD_SIZE = 80;
/** 기본 섬 크기 */
export const HOME_SIZE = 24;
/** 기본 섬 좌상단 (월드 한가운데) */
export const HOME_OFFSET = (WORLD_SIZE - HOME_SIZE) / 2;
/** 이어진 육지 둘레로 밝혀지는 반경 (칸) — 그 바깥 2칸은 점점 검어지는 경계 */
export const FOG_REVEAL_RADIUS = 3;

export interface OuterIslandDef {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  nodes: { kind: ResourceNodeKind; dx: number; dy: number; variant: string }[];
}

/** 안개 속 자원 섬 4개 — 기본 섬 가장자리에서 바다 10칸을 건너야 닿는다 */
export const OUTER_ISLANDS: OuterIslandDef[] = [
  {
    id: 'nw', name: '북서 숲섬', x: 6, y: 6, w: 12, h: 10,
    nodes: [
      { kind: 'tree', dx: 2, dy: 2, variant: 'pine' },
      { kind: 'tree', dx: 5, dy: 2, variant: 'round' },
      { kind: 'tree', dx: 8, dy: 2, variant: 'pine' },
      { kind: 'tree', dx: 2, dy: 5, variant: 'round' },
      { kind: 'tree', dx: 5, dy: 5, variant: 'pine' },
      { kind: 'tree', dx: 8, dy: 5, variant: 'round' },
      { kind: 'rock', dx: 3, dy: 7, variant: 'rock' },
      { kind: 'rock', dx: 7, dy: 7, variant: 'rock' },
    ],
  },
  {
    id: 'ne', name: '북동 광산섬', x: 62, y: 6, w: 12, h: 10,
    nodes: [
      { kind: 'rock', dx: 2, dy: 2, variant: 'rock' },
      { kind: 'rock', dx: 5, dy: 2, variant: 'rock' },
      { kind: 'rock', dx: 8, dy: 2, variant: 'rock' },
      { kind: 'iron', dx: 2, dy: 5, variant: 'iron' },
      { kind: 'iron', dx: 5, dy: 5, variant: 'iron' },
      { kind: 'iron', dx: 8, dy: 5, variant: 'iron' },
      { kind: 'gold', dx: 3, dy: 7, variant: 'gold' },
      { kind: 'gold', dx: 6, dy: 7, variant: 'gold' },
      { kind: 'gold', dx: 9, dy: 7, variant: 'gold' },
    ],
  },
  {
    id: 'sw', name: '남서 숲섬', x: 6, y: 64, w: 12, h: 10,
    nodes: [
      { kind: 'tree', dx: 2, dy: 2, variant: 'round' },
      { kind: 'tree', dx: 5, dy: 2, variant: 'pine' },
      { kind: 'tree', dx: 8, dy: 2, variant: 'round' },
      { kind: 'tree', dx: 3, dy: 5, variant: 'pine' },
      { kind: 'rock', dx: 6, dy: 5, variant: 'rock' },
      { kind: 'rock', dx: 9, dy: 5, variant: 'rock' },
      { kind: 'iron', dx: 4, dy: 7, variant: 'iron' },
      { kind: 'iron', dx: 7, dy: 7, variant: 'iron' },
    ],
  },
  {
    id: 'se', name: '남동 황금섬', x: 62, y: 64, w: 12, h: 10,
    nodes: [
      { kind: 'iron', dx: 2, dy: 2, variant: 'iron' },
      { kind: 'iron', dx: 5, dy: 2, variant: 'iron' },
      { kind: 'iron', dx: 8, dy: 2, variant: 'iron' },
      { kind: 'gold', dx: 2, dy: 5, variant: 'gold' },
      { kind: 'gold', dx: 5, dy: 5, variant: 'gold' },
      { kind: 'gold', dx: 8, dy: 5, variant: 'gold' },
      { kind: 'gold', dx: 4, dy: 7, variant: 'gold' },
      { kind: 'rock', dx: 7, dy: 7, variant: 'rock' },
    ],
  },
];

/** 섬 모양 — 모서리를 깎은 둥근 직사각형인지 */
function inIslandShape(def: OuterIslandDef, dx: number, dy: number): boolean {
  if (dx < 0 || dy < 0 || dx >= def.w || dy >= def.h) return false;
  const cornerCut = (cx: number, cy: number) => dx === cx && dy === cy;
  if (cornerCut(0, 0) || cornerCut(def.w - 1, 0) || cornerCut(0, def.h - 1) || cornerCut(def.w - 1, def.h - 1)) return false;
  if ((dx === 0 || dx === def.w - 1) && (dy === 1 || dy === def.h - 2)) return false;
  if ((dy === 0 || dy === def.h - 1) && (dx === 1 || dx === def.w - 2)) return false;
  return true;
}

/** 자원 섬 땅을 타일 격자에 찍는다 — 이미 땅인 칸(플레이어가 산 땅 등)은 건드리지 않는다 */
export function stampOuterIslands(tiles: TileTerrain[][]): void {
  for (const def of OUTER_ISLANDS) {
    for (let dy = 0; dy < def.h; dy += 1) {
      for (let dx = 0; dx < def.w; dx += 1) {
        if (!inIslandShape(def, dx, dy)) continue;
        const x = def.x + dx;
        const y = def.y + dy;
        if (tiles[y]?.[x] === 'water') tiles[y][x] = 'grass';
      }
    }
  }
}

/** 자원 섬 노드 목록 (새 게임·마이그레이션 공용) */
export function outerIslandNodes(capacity: number): ResourceNode[] {
  const out: ResourceNode[] = [];
  for (const def of OUTER_ISLANDS) {
    def.nodes.forEach((n, i) => {
      out.push({
        id: `node-fog-${def.id}-${i + 1}`,
        kind: n.kind,
        x: def.x + n.dx,
        y: def.y + n.dy,
        variant: n.variant,
        readyOnDay: 0,
        remaining: capacity,
      });
    });
  }
  return out;
}

/* ---------- 본섬과 이어진 육지 ---------- */

export interface HomeLand {
  width: number;
  height: number;
  /** 본섬과 이어진 육지 칸 수 */
  count: number;
  /** dist[y*W+x] — 이어진 육지에서 몇 칸 떨어졌는지 (0=육지 자체, -1=안개 속) */
  dist: Int16Array;
  isHome: (x: number, y: number) => boolean;
}

let CACHE: { tiles: TileTerrain[][]; seed: string; result: HomeLand } | null = null;

/**
 * 본섬(모닥불이 있는 육지)과 땅으로 이어진 영역을 계산한다.
 * 모닥불이 없으면 저장고 → 섬 중앙 → 가장 큰 육지 순으로 본섬을 정한다.
 * 타일 배열이 그대로면 캐시를 재사용한다 (렌더·판정에서 매 프레임 불러도 싸다).
 */
export function homeLand(state: { island: IslandGrid; buildings: Building[] }): HomeLand {
  const { island, buildings } = state;
  const anchor =
    buildings.find((b) => b.kind === 'campfire') ??
    buildings.find((b) => b.kind === 'warehouse') ??
    buildings[0];
  const seed = anchor ? `${anchor.kind}:${anchor.x},${anchor.y}` : 'none';
  if (CACHE && CACHE.tiles === island.tiles && CACHE.seed === seed) return CACHE.result;

  const { width: W, height: H } = island;
  const masses = landmassMap(island);
  let homeId = -1;
  if (anchor) {
    for (let j = 0; j < anchor.h && homeId < 0; j += 1) {
      for (let i = 0; i < anchor.w && homeId < 0; i += 1) {
        const x = anchor.x + i;
        const y = anchor.y + j;
        if (x >= 0 && y >= 0 && x < W && y < H) homeId = masses.comp[y * W + x];
      }
    }
  }
  if (homeId < 0) {
    // 중앙 칸 → 가장 큰 육지
    const cx = Math.floor(W / 2);
    const cy = Math.floor(H / 2);
    homeId = masses.comp[cy * W + cx];
  }
  if (homeId < 0 && masses.count > 0) {
    const sizes = new Array<number>(masses.count).fill(0);
    for (const c of masses.comp) if (c >= 0) sizes[c] += 1;
    homeId = sizes.indexOf(Math.max(...sizes));
  }

  const dist = new Int16Array(W * H);
  dist.fill(-1);
  let count = 0;
  const queue: number[] = [];
  for (let idx = 0; idx < W * H; idx += 1) {
    if (masses.comp[idx] === homeId && homeId >= 0) {
      dist[idx] = 0;
      count += 1;
      queue.push(idx);
    }
  }
  const maxDist = FOG_REVEAL_RADIUS + 2;
  for (let head = 0; head < queue.length; head += 1) {
    const idx = queue[head];
    const d = dist[idx];
    if (d >= maxDist) continue;
    const cx = idx % W;
    const cy = (idx - cx) / W;
    const nbrs: [number, number][] = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    for (const [nx, ny] of nbrs) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nIdx = ny * W + nx;
      if (dist[nIdx] !== -1) continue;
      dist[nIdx] = d + 1;
      queue.push(nIdx);
    }
  }

  const result: HomeLand = {
    width: W,
    height: H,
    count,
    dist,
    isHome: (x, y) => x >= 0 && y >= 0 && x < W && y < H && dist[y * W + x] === 0,
  };
  CACHE = { tiles: island.tiles, seed, result };
  return result;
}

/** 이 칸이 본섬과 땅으로 이어져 있는가 (채취·건설 가능 판정) */
export function isHomeConnected(
  state: { island: IslandGrid; buildings: Building[] },
  x: number,
  y: number,
): boolean {
  return homeLand(state).isHome(x, y);
}

/**
 * 전장의 안개 — 건물이 본섬과 이어져 있는가.
 * 2027-01-02 낚시터 해안 바다 건설 개편: 낚시터는 물 위에 지어질 수 있고, 그 물 타일이
 * 본섬과 땅으로 이어진 육지 타일에 4방향으로 맞닿아 있으면 이어진 대상으로 본다.
 * (육지에 지은 기존 낚시터·텃밭 등도 종전처럼 발자국 안에 본섬 육지가 있으면 연결)
 */
export function isBuildingHomeConnected(
  state: { island: IslandGrid; buildings: Building[] },
  b: Building,
  home: HomeLand = homeLand(state),
): boolean {
  const { width: W, height: H, tiles } = state.island;
  for (let j = 0; j < b.h; j += 1) {
    for (let i = 0; i < b.w; i += 1) {
      const x = b.x + i;
      const y = b.y + j;
      if (home.isHome(x, y)) return true;
      if (x < 0 || y < 0 || x >= W || y >= H || tiles[y][x] !== 'water') continue;
      if (
        home.isHome(x - 1, y) || home.isHome(x + 1, y) ||
        home.isHome(x, y - 1) || home.isHome(x, y + 1)
      ) return true;
    }
  }
  return false;
}
