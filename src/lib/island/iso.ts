/**
 * 봉봉 아일랜드 — 아이소메트릭 좌표 기준 (Phase 2 · GDD §3, §13-1 · Phase 7 확장 대응).
 *
 * 타일은 다이아몬드(2.5D) 투영이다. 격자 좌표 (gx, gy) 는 타일 모서리 기준이고,
 * +gx 는 오른쪽 아래, +gy 는 왼쪽 아래로 간다.
 *
 * Phase 7 — 섬 크기가 Lv.1 12×12 에서 Lv.2 16×16 … 으로 넓어지므로 월드 원점은
 * **지금 그려지는 섬의 한가운데**다. `setGridSize(섬 너비, 높이)` 로 기준을 정하고,
 * `gridFromWorld` 로 월드 좌표를 다시 격자 좌표로 되돌린다. 부르지 않으면 시작 섬 12×12.
 */

export const TILE_W = 40;
export const TILE_H = 22;
/** 시작 섬 크기 (기본값) */
export const GRID = 12;
/** 흙 절벽 두께 (world px) — 섬의 두께감 (GDD §13-1 "입체 흙 절벽 3단 단면") */
export const CLIFF = 18;

const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;

/** 지금 월드 원점의 기준이 되는 섬 크기 — 렌더·씬 빌드가 섬 크기에 맞춰 바꾼다 */
let GRID_W = GRID;
let GRID_H = GRID;

export function setGridSize(width: number, height: number): void {
  GRID_W = width > 0 ? width : GRID;
  GRID_H = height > 0 ? height : GRID;
}

export function getGridSize(): { width: number; height: number } {
  return { width: GRID_W, height: GRID_H };
}

export interface Pt {
  x: number;
  y: number;
}

/** 격자 좌표 → 월드 좌표 (섬 한가운데가 원점) */
export function iso(gx: number, gy: number): Pt {
  const ax = gx - GRID_W / 2;
  const ay = gy - GRID_H / 2;
  return { x: (ax - ay) * HALF_W, y: (ax + ay) * HALF_H };
}

/** 월드 좌표 → 격자 좌표 (연속값) — iso 의 역변환 */
export function gridFromWorld(wx: number, wy: number, width: number = GRID_W, height: number = GRID_H): Pt {
  const a = (wx / HALF_W + wy / HALF_H) / 2;
  const b = (wy / HALF_H - wx / HALF_W) / 2;
  return { x: a + width / 2, y: b + height / 2 };
}

/** 타일 (i, j) 한가운데의 월드 좌표 */
export function tileCenter(i: number, j: number): Pt {
  return iso(i + 0.5, j + 0.5);
}

/** 격자 좌표가 시작 섬(12×12, 모서리 4칸을 깎은) 안인가 — Phase 2 기본값 호환용 */
export function isValidTile(i: number, j: number): boolean {
  if (i < 0 || j < 0 || i >= GRID || j >= GRID) return false;
  const corner = (i === 0 || i === GRID - 1) && (j === 0 || j === GRID - 1);
  return !corner;
}

/** 안쪽 잔디 — 가장자리 모래 해변 한 칸을 뺀 10×10 (Phase 2 기본값 호환용) */
export function isGrassTile(i: number, j: number): boolean {
  return i >= 1 && j >= 1 && i <= GRID - 2 && j <= GRID - 2;
}

/** 시드 고정 난수 (같은 섬이 항상 같은 모습이 되게) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TAU = Math.PI * 2;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** #rrggbb → rgb 문자열 조각 */
export function mixHex(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255, ag = (pa >> 8) & 255, ab = pa & 255;
  const br = (pb >> 16) & 255, bg = (pb >> 8) & 255, bb = pb & 255;
  const r = Math.round(lerp(ar, br, k));
  const g = Math.round(lerp(ag, bg, k));
  const bl = Math.round(lerp(ab, bb, k));
  return `rgb(${r}, ${g}, ${bl})`;
}
