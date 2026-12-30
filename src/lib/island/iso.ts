/**
 * 봉봉 아일랜드 — 아이소메트릭 좌표 기준 (Phase 2 · GDD §3, §13-1).
 *
 * 타일은 다이아몬드(2.5D) 투영이다. 격자 좌표 (gx, gy) 는 타일 모서리 기준으로
 * 0..12 범위이고, +gx 는 오른쪽 아래, +gy 는 왼쪽 아래로 간다.
 * 월드 원점은 12×12 섬의 한가운데다.
 */

export const TILE_W = 40;
export const TILE_H = 22;
export const GRID = 12;
/** 흙 절벽 두께 (world px) — 섬의 두께감 (GDD §13-1 "입체 흙 절벽 3단 단면") */
export const CLIFF = 18;

const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;
/** 격자 중심 (6,6) 의 y 를 원점으로 옮긴다 */
const ORIGIN_Y = (GRID / 2) * TILE_H;

export interface Pt {
  x: number;
  y: number;
}

/** 격자 좌표 → 월드 좌표 (섬 중심이 원점) */
export function iso(gx: number, gy: number): Pt {
  return { x: (gx - gy) * HALF_W, y: (gx + gy) * HALF_H - ORIGIN_Y };
}

/** 타일 (i, j) 한가운데의 월드 좌표 */
export function tileCenter(i: number, j: number): Pt {
  return iso(i + 0.5, j + 0.5);
}

/** 격자 좌표가 시작 섬(모서리 4칸을 깎은 12×12) 안인가 */
export function isValidTile(i: number, j: number): boolean {
  if (i < 0 || j < 0 || i >= GRID || j >= GRID) return false;
  const corner = (i === 0 || i === GRID - 1) && (j === 0 || j === GRID - 1);
  return !corner;
}

/** 안쪽 잔디 — 가장자리 모래 해변 한 칸을 뺀 10×10 */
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
