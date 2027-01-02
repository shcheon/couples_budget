/**
 * 봉봉 아일랜드 — 지도 좌측 하단 모서리 본토(육지)와 본토 선착장 (2027-01-02 사용자 요청).
 *
 * "지도에서 제일 가장자리에 큰 육지를 보여주고 거기서 배가 출발해서 섬나라에 항구로 와서
 *  관광객으로 내려줘야해" · "단 항구가 지어졌을때만 배가 와야해"
 * · 2027-01-02 추가 요청 "그리고 본토는 지도의 좌측 하단에 배치해"
 *
 * - 80×80 월드 지도의 **좌측 하단(남서쪽 가장자리)** 에 큰 본토 대륙을 그린다.
 *   80×80 격자에서 아래쪽(행 60~79)·왼쪽(열 20~58)에 자리 잡고, 가운데 큰 머리(반도)가
 *   북쪽(위)으로 솟아 선착장이 바다를 향한다. 기본 섬 남쪽 해안(부두)이 바라보는 바다 건너편이라,
 *   부두가 있으면 본토 선착장에서 여객선이 출발해 본섬 항구로 들어오고 관광객을 내려 준 뒤 다시 본토로 돌아간다.
 * - 남서 숲섬(6..17, 64..73)과 남동 황금섬(62..73, 64..73)은 건드리지 않고
 *   물 간격을 넉넉히 비워 둔다 (숲섬과 4칸, 황금섬과 4칸 이상).
 * - 본토는 **그리기 전용**이다 — `island.tiles`(게임 저장 데이터)는 건드리지 않는다.
 *   (땅 사기·건설·채취·전장의 안개 연결 판정은 종전 그대로 본섬·자원 섬에만 적용된다.)
 * - 전장의 안개에서도 본토는 늘 보이도록 안개 마스크가 본토 둘레를 부드럽게 비운다.
 */
import { TILE_W, TILE_H } from './iso';

/** 본토가 있는 월드 최소 크기 (80×80 월드 전용 — 옛 작은 격자에는 그리지 않는다) */
export const MAINLAND_MIN_GRID = 64;
/**
 * 2027-01-02 추가 요청 "본토랑 섬이 너무 가까워 좀 떨어뜨려줘" — 본토를 섬들에서 멀리:
 *  - 본토 실제 육지는 30~49열 (양끝 둥근 잔향 제외) — 남서 숲섬(6..17)과 12칸, 남동 황금섬(62..73)과 12칸 바다
 *  - 본토 북쪽 해안 최소 행은 66행(반도 정상) — 본섬 남쪽(51행)과 14칸 바다
 *  - 80×80 월드와 기존 저장 좌표(본섬 28..51 · 자원 섬 4개)는 그대로 두고 본토(그리기 전용)만 남쪽·가운데로 옮겼다
 */
/** 본토 왼쪽 끝 열 — 남서 숲섬(6..17)과 12칸 바다를 비우고 27열부터(잔향 끝 실제 육지는 30열부터) */
export const MAINLAND_X0 = 27;
/** 본토 오른쪽 끝 열 — 남동 황금섬(62..73)과 12칸 바다를 비우고 52열까지(실제 육지는 49열까지) */
export const MAINLAND_X1 = 52;
/** 기본 해안선 — 지도 아래 가장자리에서 2칸 위(78행)부터 끝(79행)까지 */
export const MAINLAND_DEPTH = 2;
/** 북쪽으로 불쑥 솟은 큰 머리(반도) 중심 열 · 반폭(칸) · 높이(칸) */
export const HEADLAND_CENTER = 39.5;
export const HEADLAND_HALF = 10;
export const HEADLAND_RISE = 12;
/** 선착장이 있는 열 */
export const PIER_X = 39;
/** 양끝 잔향이 잦아드는 폭 (열) */
export const MAINLAND_EDGE_FADE = 3;
/** 안개가 본토 둘레를 밝혀 주는 반경 (칸) */
export const MAINLAND_REVEAL_RADIUS = 2;
/** 타일 한 칸 옆 중심까지의 월드 거리 (대각선 반지름) — 안개 소프트 원 반지름 기준 */
export const TILE_STEP = Math.hypot(TILE_W / 2, TILE_H / 2);

/**
 * 본토 해안선 — 열 x 에서 가장 위(북쪽)에 있는 본토 행. 본토가 없는 열이면 height.
 * 지도 아래 가장자리(y=79)까지가 육지이고, 가운데(HEADLAND_CENTER)에 큰 머리가 북쪽으로 솟는다.
 * 좌우 끝은 둥글게 잦아들며, 남서 숲섬(6..17, 64..73) · 남동 황금섬(62..73, 64..73)과는
 * 물 간격을 넉넉히(4칸 이상) 비워 둔다.
 */
export function mainlandTop(x: number, width: number, height: number): number {
  if (width < MAINLAND_MIN_GRID || height < MAINLAND_MIN_GRID) return height;
  if (x < MAINLAND_X0 || x > MAINLAND_X1) return height;
  let top = height - MAINLAND_DEPTH; // 78
  // 큰 머리(반도) — 가운데가 가장 높고 양옆으로 완만하게 내려간다
  const u = (x - HEADLAND_CENTER) / HEADLAND_HALF;
  if (Math.abs(u) < 1) top -= HEADLAND_RISE * 0.5 * (1 + Math.cos(Math.PI * u));
  // 왼쪽 끝·오른쪽 끝은 둥글게 — 서서히 가늘어지며 물로 잦아든다
  if (x < MAINLAND_X0 + MAINLAND_EDGE_FADE) top += (MAINLAND_X0 + MAINLAND_EDGE_FADE - x) * 1.6;
  if (x > MAINLAND_X1 - MAINLAND_EDGE_FADE) top += (x - (MAINLAND_X1 - MAINLAND_EDGE_FADE)) * 1.6;
  const r = Math.round(top);
  return r >= height ? height : r;
}

/** 이 칸이 본토(그리기 전용 육지)인가 */
export function isMainlandTile(x: number, y: number, width: number, height: number): boolean {
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  return y >= mainlandTop(x, width, height);
}

let CELLS_CACHE: { key: string; cells: { x: number; y: number }[] } | null = null;

/** 본토 칸 목록 (캐시) */
export function mainlandCells(width: number, height: number): { x: number; y: number }[] {
  const key = `${width}x${height}`;
  if (CELLS_CACHE && CELLS_CACHE.key === key) return CELLS_CACHE.cells;
  const cells: { x: number; y: number }[] = [];
  for (let x = 0; x < width; x += 1) {
    const top = mainlandTop(x, width, height);
    for (let y = top; y < height; y += 1) cells.push({ x, y });
  }
  CELLS_CACHE = { key, cells };
  return cells;
}

let REVEAL_CACHE: { key: string; dist: Int16Array } | null = null;

/**
 * 전장의 안개용 — 본토에서 몇 칸 떨어졌는지 (0=본토, 1..MAINLAND_REVEAL_RADIUS=둘레 바다, -1=안개).
 * 본토는 늘 보이는 지형이라 안개 마스크가 이 거리만큼 부드럽게 비운다.
 */
export function mainlandReveal(width: number, height: number): Int16Array {
  const key = `${width}x${height}`;
  if (REVEAL_CACHE && REVEAL_CACHE.key === key) return REVEAL_CACHE.dist;
  const dist = new Int16Array(width * height);
  dist.fill(-1);
  const cells = mainlandCells(width, height);
  const queue: number[] = [];
  for (const c of cells) {
    const idx = c.y * width + c.x;
    dist[idx] = 0;
    queue.push(idx);
  }
  for (let head = 0; head < queue.length; head += 1) {
    const idx = queue[head];
    const d = dist[idx];
    if (d >= MAINLAND_REVEAL_RADIUS) continue;
    const cx = idx % width;
    const cy = (idx - cx) / width;
    const nbrs: [number, number][] = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    for (const [nx, ny] of nbrs) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (dist[nIdx] !== -1) continue;
      dist[nIdx] = d + 1;
      queue.push(nIdx);
    }
  }
  REVEAL_CACHE = { key, dist };
  return dist;
}

export interface MainlandPier {
  /** 선착장 나무 잔교가 바다로 뻗는 열 */
  x: number;
  /** 해안선 행 (이 행부터 육지) */
  shoreY: number;
  /** 잔교 시작점 — 해안선 위 격자 좌표 (그리기 기준) */
  harbor: { x: number; y: number };
  /** 여객선 접안 자리 (격자 좌표) — 물 위, 잔교 끝 */
  berth: { x: number; y: number };
  /** 등대 자리 (격자 좌표) */
  lighthouse: { x: number; y: number };
}

/** 본토 선착장 좌표 — 작은 월드(옛 격자)면 null */
export function mainlandPier(width: number, height: number): MainlandPier | null {
  if (width < MAINLAND_MIN_GRID || height < MAINLAND_MIN_GRID) return null;
  const shoreY = mainlandTop(PIER_X, width, height);
  if (shoreY >= height) return null;
  return {
    x: PIER_X,
    shoreY,
    harbor: { x: PIER_X + 0.5, y: shoreY + 0.02 },
    berth: { x: PIER_X + 0.5, y: shoreY - 2.3 },
    lighthouse: { x: 45.4, y: 77.2 },
  };
}

/** 여객선이 출발·회항하는 본토 선착장 접안 자리 (격자 좌표) — 없으면 null */
export function mainlandBerth(width: number, height: number): { x: number; y: number } | null {
  const pier = mainlandPier(width, height);
  return pier ? { ...pier.berth } : null;
}

export interface MainlandDecor {
  kind: 'hill' | 'lighthouse' | 'harbor' | 'roundTree' | 'pine';
  gx: number;
  gy: number;
  scale?: number;
  variant?: string;
  seed: number;
}

/**
 * 본토 위 꾸밈(언덕·등대·선착장·나무) 목록 — 결정적 좌표. scene.ts 가 소품으로 올린다.
 * 깊이 정렬은 gx+gy 를 따르므로 먼 쪽(언덕)·앞쪽(나무·등대) 순서가 자연스럽게 잡힌다.
 */
export function mainlandDecor(width: number, height: number): MainlandDecor[] {
  const pier = mainlandPier(width, height);
  if (!pier) return [];
  const land = (x: number, y: number) => isMainlandTile(Math.floor(x), Math.floor(y), width, height);
  const decor: MainlandDecor[] = [];
  const push = (kind: MainlandDecor['kind'], gx: number, gy: number, seed: number, scale?: number, variant?: string) => {
    if (!land(gx, gy)) return;
    decor.push({ kind, gx, gy, seed, ...(scale !== undefined ? { scale } : {}), ...(variant ? { variant } : {}) });
  };
  // 선착장(잔교 + 매표소) 과 등대 — 좌측 하단 대륙의 머리 둘레
  decor.push({ kind: 'harbor', gx: pier.harbor.x, gy: pier.harbor.y, seed: 501 });
  push('lighthouse', pier.lighthouse.x, pier.lighthouse.y, 505, 1);
  // 큰 머리 위 언덕들 — 새 자리(30~49열 · 66~79행)에 맞춰 가운데·왼쪽·오른쪽에 크기를 달리해 겹겹이
  push('hill', 39.6, 69.2, 511, 1.25, 'hillA');
  push('hill', 35.4, 74.2, 513, 0.95, 'hillB');
  push('hill', 43.4, 70.6, 517, 0.85, 'hillB');
  push('hill', 46.4, 75.2, 519, 1.0, 'hillA');
  // 나무 — 머리 둘레와 양옆 해안 가장자리에 드문드문
  push('pine', 32.4, 77.8, 521, 0.95);
  push('roundTree', 36.4, 72.6, 523, 0.95);
  push('pine', 37.6, 70.6, 525, 0.9);
  push('roundTree', 38.6, 70.4, 527, 1.0);
  push('pine', 41.4, 67.6, 529, 0.9);
  push('roundTree', 44.6, 71.8, 531, 0.95);
  push('pine', 47.4, 77.6, 533, 0.9);
  push('roundTree', 33.6, 78.4, 535, 0.95);
  push('pine', 41.6, 72.4, 537, 0.9);
  push('roundTree', 42.4, 78.2, 539, 0.95);
  push('pine', 39.4, 77.8, 541, 0.9);
  push('roundTree', 35.6, 78.2, 543, 0.95);
  push('pine', 47.6, 75.4, 545, 0.9);
  push('roundTree', 45.6, 78.4, 547, 0.95);
  return decor;
}

/** 본토가 있는 월드인가 */
export function hasMainland(width: number, height: number): boolean {
  return width >= MAINLAND_MIN_GRID && height >= MAINLAND_MIN_GRID;
}
