/**
 * 봉봉 아일랜드 — 지도 좌측 하단 모서리 본토(육지)와 본토 선착장 (2027-01-02 사용자 요청).
 *
 * "지도에서 제일 가장자리에 큰 육지를 보여주고 거기서 배가 출발해서 섬나라에 항구로 와서
 *  관광객으로 내려줘야해" · "단 항구가 지어졌을때만 배가 와야해"
 * · 2027-01-02 추가 요청 "그리고 본토는 지도의 좌측 하단에 배치해"
 * · 2027-01-02 재요청 "근데 내가 본토는 맵 가장자리에 위치시켜라고 했지 않아?" —
 *   본토를 80×80 월드의 **남쪽 가장자리(gy = 79행)에 맞닿은 큰 대륙/반도**로 다시 세웠다.
 *
 * - 80×80 월드 지도의 **좌측 하단(남서쪽 맨 끝 가장자리)** — 남쪽 경계(79행)에 남쪽 해안이
 *   그대로 맞닿고, 가운데 큰 반도(머리)가 북쪽(위)으로 솟아 선착장이 바다를 향한다.
 *   본섬(28..51, 28..51) 남쪽 해안과는 10칸 해협, 남서 숲섬(6..17, 64..73)·남동 황금섬(62..73, 64..73)과는
 *   각각 10칸 이상 바다를 비운다.
 * - 본토는 **그리기 전용**이다 — `island.tiles`(게임 저장 데이터)는 건드리지 않는다.
 *   (땅 사기·건설·채취·전장의 안개 연결 판정은 종전 그대로 본섬·자원 섬에만 적용된다.)
 * - 전장의 안개에서도 본토는 늘 보이고, 본토 해안 바깥 바다(남쪽 맵 경계 너머 바다까지)를
 *   부드럽게 밝혀 — 검은 허공에 둥둥 떠 보이지 않고 맵 남쪽 끝 가장자리에 붙은 대륙으로 보인다.
 */
import { TILE_W, TILE_H } from './iso';

/** 본토가 있는 월드 최소 크기 (80×80 월드 전용 — 옛 작은 격자에는 그리지 않는다) */
export const MAINLAND_MIN_GRID = 64;
/**
 * 2027-01-02 최종 배치 — 본토는 남쪽 가장자리(79행)에 남쪽 해안이 맞닿은 큰 반도 대륙.
 *  - 실제 육지 29~51열 (양끝 잔향 제외) — 남서 숲섬(6..17)과 11칸, 남동 황금섬(62..73)과 10칸 바다
 *  - 반도 정상은 63행 — 본섬 남쪽(51행)과 11칸 해협
 *  - 80×80 월드와 기존 저장 좌표(본섬 28..51 · 자원 섬 4개)는 그대로 두고 본토(그리기 전용)만 다시 세웠다
 */
/** 본토 왼쪽 끝 열 */
export const MAINLAND_X0 = 27;
/** 본토 오른쪽 끝 열 */
export const MAINLAND_X1 = 52;
/**
 * 2027-01-02 — 남쪽 가장자리에 맞닿는 대륙: 79행까지가 육지이고, 가운데는 63행까지 북쪽으로 솟는다.
 * (옛 MAINLAND_DEPTH 2칸 띠 → 깊이 16~17칸의 큰 대륙으로 키웠다)
 */
export const MAINLAND_DEPTH = 2;
/** 반도 정상(가운데)의 해안선 행 — 이 행부터 남쪽 끝(79행)까지가 육지 */
export const MAINLAND_TOP_ROW = 63;
/** 반도 평평한 정상 구간 반폭 (칸) — 가운데 이 폭은 해안선이 63행으로 나란하다 */
export const HEADLAND_PLATEAU = 5.5;
/** 반도 머리 중심 열 · 반폭(칸) */
export const HEADLAND_CENTER = 39.5;
export const HEADLAND_HALF = 13;
/** 양끝 잔향이 잦아드는 폭 (열) */
export const MAINLAND_EDGE_FADE = 3;
/** 양끝 열의 최소 깊이 비율 — 반도 양옆 해안이 78행 부근으로 낮게 깔린다 */
export const MAINLAND_EDGE_MIN = 0.12;
/** 선착장이 있는 열 */
export const PIER_X = 39;
/** 본토 해안 바깥 바다를 밝히는 폭 (칸) — 얕은 바다 띠 + 거품이 보이는 만큼 */
export const MAINLAND_REVEAL_RADIUS = 5;
/** 남쪽 맵 경계(80행) 너머 바다까지 밝히는 남쪽 바다 폭 (칸, 부드럽게 잦아든다) */
export const MAINLAND_SOUTH_SEA = 62;
/** 안개가 본토 둘레를 밝혀 주는 반경 (칸) — 옛 이름 호환 */
export const MAINLAND_REVEAL_FADE = 3;
/** 타일 한 칸 옆 중심까지의 월드 거리 (대각선 반지름) — 안개 소프트 원 반지름 기준 */
export const TILE_STEP = Math.hypot(TILE_W / 2, TILE_H / 2);

/**
 * 본토 해안선 — 열 x 에서 가장 위(북쪽)에 있는 본토 행. 본토가 없는 열이면 height.
 * 남쪽 가장자리(79행)까지가 육지이고, 가운데(HEADLAND_CENTER)에 평평한 정상이 있는 큰 반도가 북쪽으로 솟는다.
 * 좌우 끝은 둥글게 낮아지며, 남서 숲섬 · 남동 황금섬과는 바다를 넉넉히(10칸 이상) 비워 둔다.
 */
export function mainlandTop(x: number, width: number, height: number): number {
  if (width < MAINLAND_MIN_GRID || height < MAINLAND_MIN_GRID) return height;
  if (x < MAINLAND_X0 || x > MAINLAND_X1) return height;
  const u = Math.abs((x - HEADLAND_CENTER) / HEADLAND_HALF);
  if (u >= 1) return height;
  // 반도 모양 — 가운데 평평한 정상(plateau) → 양옆은 완만한 코사인 곡선으로 바다에 잦아든다
  const uu = Math.max(0.42, u);
  const f = uu <= 0.42 ? 1 : 0.5 * (1 + Math.cos(Math.PI * ((uu - 0.42) / (1 - 0.42))));
  const depth = Math.max(MAINLAND_EDGE_MIN, f);
  let top = height - (height - MAINLAND_TOP_ROW) * depth;
  // 양끝 둥글게 — 서서히 가늘어지며 물로 잦아든다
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
 * 전장의 안개용 — 월드 안 칸이 본토에서 몇 칸 떨어졌는지 (0=본토, 1..MAINLAND_REVEAL_RADIUS=둘레 바다, -1=안개).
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

let REVEAL_CELLS_CACHE: { key: string; cells: { x: number; y: number; rad: number; soft: number }[] } | null = null;

/**
 * 안개를 비울 칸 목록 — 월드 안 본토 둘레 바다 + **남쪽 맵 경계(80행) 너머 바다**까지.
 *  - 월드 안: 본토에서 MAINLAND_REVEAL_RADIUS 칸 이내 — 칸마다 원 반지름(rad)을 줄여 부드럽게
 *  - 월드 밖 남쪽 바다: 80행 아래로 이어지는 바다 — 남쪽 가장자리에 맞닿은 대륙이 검은 허공에
 *    떠 보이지 않도록, 해안 절벽 아래 바다를 화면 아래까지 넓게(부드럽게 잦아들며) 밝힌다.
 * rad = 안개를 비울 소프트 원 반지름(월드 px), soft = 가장자리 페이드 두께(월드 px).
 */
export function mainlandRevealCells(width: number, height: number): { x: number; y: number; rad: number; soft: number }[] {
  const key = `${width}x${height}`;
  if (REVEAL_CELLS_CACHE && REVEAL_CELLS_CACHE.key === key) return REVEAL_CELLS_CACHE.cells;
  const cells: { x: number; y: number; rad: number; soft: number }[] = [];
  const dist = mainlandReveal(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const d = dist[y * width + x];
      if (d < 0 || d > MAINLAND_REVEAL_RADIUS) continue;
      cells.push({ x, y, rad: (MAINLAND_REVEAL_RADIUS - d + 0.75) * TILE_STEP + 16, soft: 16 });
    }
  }
  // 남쪽 바다 — 80행 너머로 이어지는 바다(맵 밖). 굵은 간격(3칸)으로 큰 원을 겹쳐 빠르게 채운다
  const x0 = MAINLAND_X0 - 6;
  const x1 = width + 44;
  const yEnd = height + MAINLAND_SOUTH_SEA;
  for (let y = height; y <= yEnd; y += 3) {
    for (let x = x0; x <= x1; x += 3) {
      // 최대 줌아웃 화면에 들어오는 범위(월드 y ≤ 1700 · x ≤ 900)만 — 마스크 캔버스를 키우지 않고 가볍게
      const wy = (x + y - width) * (TILE_H / 2);
      const wx = (x - y) * (TILE_W / 2);
      if (wy > 1700 || wx > 900 || wx < -1900) continue;
      // 남쪽 해안 바로 아래(gy=80)는 꽉 차게, 멀어질수록 원을 줄여 안개로 잔잔히 잦아든다
      const dv = (y - height) / MAINLAND_SOUTH_SEA;
      const dxEdge = Math.min((x - x0) / 9, (x1 - x) / 9, 1);
      const rv = dv <= 0.68 ? 1 : Math.max(0.2, 1 - 0.8 * ((dv - 0.68) / 0.32));
      const r = rv * (0.35 + 0.65 * Math.max(0, dxEdge));
      if (r <= 0.08) continue;
      cells.push({ x, y, rad: (3.3 * TILE_STEP) * (0.5 + 0.5 * r) + 14, soft: 26 });
    }
  }
  REVEAL_CELLS_CACHE = { key, cells };
  return cells;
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
    lighthouse: { x: 49.2, y: 74.4 },
  };
}

/** 여객선이 출발·회항하는 본토 선착장 접안 자리 (격자 좌표) — 없으면 null */
export function mainlandBerth(width: number, height: number): { x: number; y: number } | null {
  const pier = mainlandPier(width, height);
  return pier ? { ...pier.berth } : null;
}

export interface MainlandDecor {
  /** 본토를 계획된 항구 도시로: 도시 건물(cityBlock) · 가로등(cityLamp) · 볼라드(bollard) · 여객선 탑승구 아치(gate) · 대기 정류장(shelter) · 대기줄 바닥 표시(queuePad) · 벤치(bench) · 가로수(roundTree/pine) · 등대(lighthouse) · 선착장(harbor) */
  kind: 'hill' | 'lighthouse' | 'harbor' | 'roundTree' | 'pine' | 'cityBlock' | 'cityLamp' | 'shelter' | 'queuePad' | 'bench' | 'gate' | 'bollard';
  gx: number;
  gy: number;
  scale?: number;
  variant?: string;
  seed: number;
}

/** 본토 바닥 종류 — 산책로(프롬나드) · 광장 · 도로 · 일반 보도 */
export type MainlandPave = 'promenade' | 'plaza' | 'road' | 'street';

/**
 * 항구 도시 배치 기준 행 — 반도 정상 해안선(63행)을 기준으로 도시 격자를 놓는다.
 *  해안 산책로(해안선 2칸 띠) → 광장 → 센트럴 스트리트 → 하버 애비뉴 → 도시 블록 → 남쪽 스카이라인 → 남쪽 공원 길.
 * 모두 잔교 중심(39.5열)을 축으로 좌우 대칭이다.
 */
const CITY = {
  plaza: { x0: 37, x1: 42, y0: 3, y1: 5 },
  street: { x0: 38, x1: 41, y0: 6, y1: 8 },
  avenue: { x0: 31, x1: 48, y0: 9, y1: 10 },
  lampsAvenueY: 8.72,
  sideRow: 11.72,
  skylineRow: 14.4,
  parkRow: 16.2,
} as const;

/**
 * 2027-01-02 — "본토는 정말 가지런하게 만들어진 항구도시의 일부를 보여줘야해":
 * 해안을 따라 반듯한 **산책로(프롬나드, 해안선에서 2칸 띠)**, 그 안쪽에 **광장(열 37~42 · 행 해안+3~+5)**,
 * 잔교로 이어지는 **센트럴 스트리트(열 38~41 · 해안+6~+8)**, **하버 애비뉴(행 해안+9~+10 · 열 31~48)**.
 * 나머지 본토 땅은 일반 보도 포장.
 */
export function mainlandPaveKind(x: number, y: number, width: number, height: number): MainlandPave {
  const top = mainlandTop(x, width, height);
  if (y - top <= 1) return 'promenade';
  const s = mainlandTop(PIER_X, width, height);
  if (y >= s + CITY.avenue.y0 && y <= s + CITY.avenue.y1 && x >= CITY.avenue.x0 && x <= CITY.avenue.x1) return 'road';
  if (x >= CITY.street.x0 && x <= CITY.street.x1 && y >= s + CITY.street.y0 && y <= s + CITY.street.y1) return 'road';
  if (x >= CITY.plaza.x0 && x <= CITY.plaza.x1 && y >= s + CITY.plaza.y0 && y <= s + CITY.plaza.y1) return 'plaza';
  return 'street';
}

/** 도로 중앙선 좌표 (그리기용) — 하버 애비뉴 가로선 + 센트럴 스트리트 세로선 */
export function mainlandRoadLines(width: number, height: number): { x0: number; y0: number; x1: number; y1: number }[] {
  if (width < MAINLAND_MIN_GRID || height < MAINLAND_MIN_GRID) return [];
  const s = mainlandTop(PIER_X, width, height);
  if (s >= height) return [];
  return [
    { x0: CITY.avenue.x0 + 0.4, y0: s + (CITY.avenue.y0 + CITY.avenue.y1 + 1) / 2, x1: CITY.avenue.x1 + 0.6, y1: s + (CITY.avenue.y0 + CITY.avenue.y1 + 1) / 2 },
    { x0: PIER_X + 0.5, y0: s + (CITY.avenue.y0 + CITY.avenue.y1 + 1) / 2, x1: PIER_X + 0.5, y1: s + CITY.plaza.y0 - 0.3 },
  ];
}

/**
 * 본토 위 꾸밈 — 2027-01-02 "본토는 항구 도시처럼": 가지런한 격자 도시 블록.
 *  - 남쪽 스카이라인 한 줄: 8채가 정확히 2칸 간격 — 좌우 대칭(관광 숍 · 타운하우스 · 호텔 · 여객터미널)
 *  - 하버 애비뉴 양옆 블록: 2채씩 좌우 대칭
 *  - 산책로·대로변 가로등/가로수/벤치/볼라드 · 남쪽 해안 공원 길의 작은 나무들
 *  - 잔교 입구 여객선 탑승구 아치 · 잔교 앞 광장의 대기줄 표시 · 대기 정류장
 * 모두 결정적 좌표(그리기 전용). 깊이 정렬은 gx+gy.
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
  const shore = pier.shoreY;
  /** 해안 산책로 위의 같은 비율 자리 (해안선 + 0.9칸) */
  const promY = (gx: number) => Math.min(height - 0.8, mainlandTop(Math.floor(gx), width, height) + 0.9);
  /** 39.5열(잔교 축)을 기준으로 한 좌우 대칭 쌍 */
  const mirror = (gx: number) => 79 - gx;

  // 선착장(잔교 + 매표소) 과 등대 — 반도의 머리 끝
  decor.push({ kind: 'harbor', gx: pier.harbor.x, gy: pier.harbor.y, seed: 501 });
  push('lighthouse', pier.lighthouse.x, pier.lighthouse.y, 505, 1);
  // 여객선 탑승구 아치 — 잔교 입구(대기줄 바로 뒤)
  push('gate', 39.3, shore + 0.95, 509, 1, 'gate');
  // 대기줄 바닥 표시 (잔교 바로 앞 산책로 — 관광객 4명이 1렬로 서는 자리)
  push('queuePad', pier.harbor.x, pier.harbor.y + 1.4, 503);
  // 여객선 대기 정류장(캐노피+벤치+⛴ 표지판) — 광장 서쪽 가장자리
  push('shelter', 36.6, shore + CITY.plaza.y0 + 0.3, 507, 1, 'shelter');

  // ① 남쪽 스카이라인 — 8채 정확히 2칸 간격 · 좌우 대칭(관광 숍 · 타운하우스 · 호텔 · 여객터미널)
  const skylineX = [32.5, 34.5, 36.5, 38.5, 40.5, 42.5, 44.5, 46.5];
  const skylineV = ['townhouse', 'shop', 'hotel', 'terminal', 'terminal', 'hotel', 'shop', 'townhouse'];
  skylineX.forEach((gx, i) => push('cityBlock', gx, shore + CITY.skylineRow, 611 + i * 2, 1, skylineV[i]));
  // ② 하버 애비뉴 양옆 블록 — 2채씩 좌우 대칭
  const sideWest: [number, string][] = [[35.0, 'shop'], [37.0, 'townhouse']];
  for (const [gx, v] of sideWest) {
    push('cityBlock', gx, shore + CITY.sideRow, 631 + Math.round(gx * 3), 1, v);
    push('cityBlock', mirror(gx), shore + CITY.sideRow, 633 + Math.round(gx * 3), 1, v);
  }
  // ②-2 가운데 블록 — 광장 남쪽·센트럴 스트리트 양옆(관광 숍 · 카페풍 타운하우스) 좌우 대칭
  push('cityBlock', 34.6, shore + CITY.sideRow + 0.1, 637, 1, 'townhouse');
  push('cityBlock', mirror(34.6), shore + CITY.sideRow + 0.1, 638, 1, 'townhouse');

  // ③ 산책로 가로등 — 해안선을 따라 같은 비율(해안 + 0.9칸)로 좌우 대칭 6개
  const promLightX = [33.6, 35.6, 37.2];
  for (const gx of promLightX) {
    push('cityLamp', gx, promY(gx), 641 + Math.round(gx * 2));
    push('cityLamp', mirror(gx), promY(mirror(gx)), 643 + Math.round(gx * 2));
  }
  // 하버 애비뉴 북쪽 보도 가로등 — 정확히 2칸 간격
  for (const gx of [32.6, 34.6, 36.6, 42.4, 44.4, 46.4]) push('cityLamp', gx, shore + CITY.lampsAvenueY, 651 + Math.round(gx * 2));
  // 남쪽 스카이라인 앞 보도 가로등 — 2칸 간격
  for (const gx of [33.5, 35.5, 37.5, 41.5, 43.5, 45.5]) push('cityLamp', gx, shore + CITY.skylineRow - 0.9, 655 + Math.round(gx * 2));

  // ④ 가로수 — 산책로 가장자리 좌우 대칭 4그루
  for (const gx of [34.6, 36.4]) {
    push('roundTree', gx, promY(gx) + 0.1, 661 + Math.round(gx * 2), 0.78);
    push('roundTree', mirror(gx), promY(mirror(gx)) + 0.1, 663 + Math.round(gx * 2), 0.78);
  }
  // ④-2 남쪽 해안 공원 길 — 맵 남쪽 가장자리를 따라 작은 가로수 좌우 대칭 6그루
  for (const gx of [33.2, 35.4, 37.6]) {
    push('roundTree', gx, shore + CITY.parkRow, 665 + Math.round(gx * 2), 0.66);
    push('roundTree', mirror(gx), shore + CITY.parkRow, 667 + Math.round(gx * 2), 0.66);
  }
  // ⑤ 벤치 — 광장 남쪽 가장자리와 애비뉴 북쪽 보도에 좌우 대칭 4개
  for (const gx of [37.6, 41.4]) push('bench', gx, shore + CITY.plaza.y1 + 0.4, 671 + Math.round(gx * 2), 0.92, 'city');
  for (const gx of [33.4, 45.6]) push('bench', gx, shore + CITY.lampsAvenueY + 0.1, 673 + Math.round(gx * 2), 0.92, 'city');
  // ⑥ 볼라드(차단 기둥) — 광장 남쪽 경계를 따라 같은 간격 8개
  const bolY = shore + CITY.street.y0 + 0.35;
  for (const gx of [37.7, 38.2, 38.7, 39.2, 39.8, 40.3, 40.8, 41.3]) push('bollard', gx, bolY, 681 + Math.round(gx * 10), 1, 'bollard');
  // ⑦ 해안 포인트 — 반도 동쪽 끝 등대 언덕 위 바람개비 나무·서쪽 끝 전망 나무
  push('roundTree', 47.6, shore + 0.9, 691, 0.7);
  push('roundTree', 31.4, shore + 0.9, 693, 0.7);
  return decor;
}

/** 본토가 있는 월드인가 */
export function hasMainland(width: number, height: number): boolean {
  return width >= MAINLAND_MIN_GRID && height >= MAINLAND_MIN_GRID;
}

/**
 * 2027-01-02 (v2.1.118) — 본토 관광객이 아침에 나오고 저녁에 들어가는 **아파트(집) 문 앞** 좌표.
 *  본토 항구 도시의 주거용 도시 건물(`townhouse` 연립주택 · `hotel` 아파트형 숙소) 앞마당(북쪽, 더 작은 행)이다.
 *  관광객은 여기서 스폰되어 거리로 걸어 나오고, 22:00~06:00 밤에는 여기로 걸어 들어가 사라진다.
 */
export interface MainlandDoor {
  gx: number;
  gy: number;
  /** 도시 건물 변형 (`townhouse` | `hotel`) */
  variant: string;
  seed: number;
}

export function mainlandApartmentDoors(width: number, height: number): MainlandDoor[] {
  const doors: MainlandDoor[] = [];
  for (const d of mainlandDecor(width, height)) {
    if (d.kind !== 'cityBlock') continue;
    if (d.variant !== 'townhouse' && d.variant !== 'hotel') continue;
    // 건물은 남쪽(큰 행)에 서 있으므로 문 앞은 북쪽(더 작은 행) 쪽이다
    const gy = Math.min(height - 0.8, Math.max(0.8, d.gy - 1.05));
    const gx = Math.min(width - 0.8, Math.max(0.8, d.gx));
    if (isMainlandTile(Math.floor(gx), Math.floor(gy), width, height)) {
      doors.push({ gx, gy, variant: d.variant ?? 'townhouse', seed: d.seed });
    }
  }
  return doors;
}
