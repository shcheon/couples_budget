/**
 * 봉봉 아일랜드 — Phase 7 실시간 섬 씬 빌더 (GDD §3 · §3-1 · §13-1).
 *
 * Phase 2~6 의 고정 `PATH_TILES` · `LAYOUT` 상수를 버리고, **지금 게임 상태**
 * (`state.island.tiles` · `state.buildings` · `state.nodes`)에서 섬 그림을 통째로
 * 다시 만든다. 플레이어가 건물을 짓고·옮기고·철거하고 섬을 넓히면 Canvas 가
 * 그대로 따라 그린다.
 *
 *  - 지형: 타일 `grass`·`sand`·`path`·`water` 에서 모래 해변·잔디 체커·3단 흙 절벽·물가
 *    거품 고리(rim)·풀숲·모래 점·깃돌(돌길 타일)을 만든다
 *  - 건물: 가게(5종) · 텐트 · 모닥불 · 부두 · 돌길 · 가로등 · 벤치 · 나무 · 꽃
 *  - 채집 노드: 나무(목재) · 바위(돌) — 채집 후 재생 전이면 그루터기/작은 돌로
 *  - 꾸밈: 빈 잔디 타일에 시드 고정 덤불·꽃 (터치 대상 아님)
 *  - 불빛: 가게 창문 · 모닥불 · 부두 등대 · 가로등 · 배
 */
import {
  TILE_W,
  TILE_H,
  CLIFF,
  iso,
  tileCenter,
  setGridSize,
  mulberry32,
  TAU,
  type Pt,
} from './iso';
import { dockAnchors, shopHeight, shopWindowWorld } from './layout';
import { homeLand } from './fog';
import { hasMainland, isMainlandTile, mainlandDecor, mainlandPaveKind, mainlandPier, mainlandRoadLines } from './mainland';
import { ZONE_ORDER, zoneRects } from './zones';
import { SHOPS } from './dummy';

const SHOP_IDS = new Set<string>(SHOPS.map((shop) => shop.id));
import { NODE_CAPACITY } from './gather';
import type { Building, IslandGrid, ResourceNode, TileTerrain } from './types';

export type PropKind =
  | 'shop'
  | 'cafe'
  | 'tent'
  | 'campfire'
  | 'dock'
  | 'boat'
  | 'roundTree'
  | 'pine'
  | 'palm'
  | 'bush'
  | 'flowers'
  | 'rock'
  | 'lantern'
  | 'sign'
  | 'crate'
  | 'cooler'
  | 'fence'
  | 'bench'
  | 'char'
  | 'stump'
  | 'trash'
  | 'bridge'
  | 'shuttleStop'
  | 'robot'
  | 'warehouse'
  | 'marketingOffice'
  | 'veggie'
  | 'fish'
  | 'worker'
  /** 2027-01-02 — 지도 가장자리 본토(언덕·등대·선착장) — 그리기 전용 */
  | 'hill'
  | 'lighthouse'
  | 'harbor'
  /** 2027-01-02 — 본토 항구 도시: 도시 건물 · 가로등 · 여객선 대기 정류장 · 대기줄 바닥 표시 · 탑승구 아치 · 볼라드 */
  | 'cityBlock'
  | 'cityLamp'
  | 'shelter'
  | 'queuePad'
  | 'gate'
  | 'bollard'
  /** 2027-01-02 — 조경·휴식 개별 아이템 (히비스커스·장미·플루메리아·분수대·파라솔·썬베드·꽃 아치·석등·정자) */
  | 'decor'
  /** 2027-01-03 (v2.1.119) — 해수욕장 (알록달록 파라솔 · 비치 타월 · 튜브 · 서핑보드 · 목재 아치/데크) */
  | 'beachResort';

export interface PropDef {
  kind: PropKind;
  /** 땅에 닿는 지점 (world) */
  x: number;
  y: number;
  /** 2027-01-02 — 본토 선착장 대기줄 순번 (1부터). 있으면 머리 위에 작은 번호 말풍선을 그린다 */
  queueNo?: number;
  /** 앞뒤 정렬 키 — 클수록 앞(아래) */
  depth: number;
  seed: number;
  scale?: number;
  variant?: string;
  /** 상자형 건물·가구: 밑면 한 변의 격자 칸 수 */
  fw?: number;
  fd?: number;
  h?: number;
  /** 상자형의 앞쪽 아래 모서리 격자 좌표 */
  gx0?: number;
  gy0?: number;
  /** Phase 6 — 걸어가는 손님 */
  walk?: boolean;
  face?: 1 | -1;
  /** 이동 방향(화면 기준) — 위=뒷모습·아래=앞모습·좌우=옆모습으로 그린다 */
  dir?: 'up' | 'down' | 'left' | 'right';
  /** 손님 등장 페이드인 투명도 (0~1) */
  alpha?: number;
  /** Phase 7 — 원본 건물 id (탭·바운스 연출 연결) */
  buildingId?: string;
  /** Phase 7 — 원본 채집 노드 id */
  nodeId?: string;
  /** 자원 노드 종류 — 자원 배지 표시용 (tree/rock/iron/gold/veggie/fish) */
  resourceKind?: string;
  /** 자원 노드 잔량 (100,000 한정) — 배지 표시용 */
  nodeRemaining?: number;
  /** Phase 7 — i18n 전 간판 이름 (한국어 키) */
  label?: string;
  /** Phase 13 — 일꾼: 위상 · 실고 있는 자원 */
  workerPhase?: string;
  carryKind?: string;
  /** 채취 진행률 0~1 (머리 위 프로그레스바) */
  gatherProgress?: number;
  /** 저장고 납품 동작 진행률 0~1 (2027-01-02 — 상자를 저장고로 쏙 넣는 연출) */
  unloadProgress?: number;
  /** 일꾼 걷는 방향(월드 단위 벡터) — 발걸음 먼지가 뒤로 흩날리게 */
  moveX?: number;
  moveY?: number;
  /** 일꾼 이동 속도(칸/현실 초) — 걷기 스트라이드 주기를 실제 속도에 맞춘다 */
  walkSpeed?: number;
  /** 이 노드·건물을 캐고 있는 일꾼의 seed — 도구가 닿는 순간 노드가 흔들리게 (render.ts) */
  gathererSeed?: number;
  /** 배에 타고 있는 승객 수 (입항·정박 중 표시) */
  passengers?: number;
  /** 배가 이동 중인지 (물살 자국 표시) */
  boatMoving?: boolean;
  /** 2027-01-02 — 테이크아웃 카페에서 산 음료를 들고 다니는 관광객 (메뉴 id: americano/cappuccino/latte/ade) */
  drink?: string;
}

/** 저녁에 따뜻하게 빛나는 자리 (world) */
export interface LightDef {
  x: number;
  y: number;
  r: number;
  /** "r, g, b" */
  color: string;
  /** 저녁 밝기 */
  alpha: number;
  /** 낮에도 은은하게 (모닥불) */
  dayAlpha?: number;
  flicker?: boolean;
}

export interface StoneDef {
  cx: number;
  cy: number;
  path: Path2D;
  fill: string;
}

export interface FringeBlob {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface FlowerDef {
  x: number;
  y: number;
  palette: number;
  seed: number;
  count: number;
}

export interface RimVertex {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

export interface ZonePathDef {
  id: string;
  /** 짝수 칸 */
  path: Path2D;
  /** 홀수 칸 (체커 살짝 진하게) */
  altPath: Path2D;
}

export interface SceneData {
  gridW: number;
  gridH: number;
  /** 깊이 정렬용 — depth = y / HH + depthOffset = gx + gy */
  depthOffset: number;
  tiles: TileTerrain[][];
  sandPath: Path2D;
  /** 2027-01-03 (v2.1.119) — 모래사장(beach) 타일 체커 A/B — 따뜻한 금빛 모래 질감 */
  sandA: Path2D;
  sandB: Path2D;
  grassA: Path2D;
  grassB: Path2D;
  /** 2027-01-02 — 본토 도시 바닥: 일반 보도 체커(A/B) · 해안 산책로 체커 · 광장 체커 · 아스팔트 도로 · 도로 중앙선 */
  cityPaveA: Path2D;
  cityPaveB: Path2D;
  cityPromenadeA: Path2D;
  cityPromenadeB: Path2D;
  cityPlazaA: Path2D;
  cityPlazaB: Path2D;
  cityRoad: Path2D;
  cityRoadLine: Path2D;
  cliffTop: Path2D;
  cliffMid: Path2D;
  cliffLow: Path2D;
  shadowPath: Path2D;
  tufts: Path2D;
  specks: Path2D;
  fringe: FringeBlob[];
  stones: StoneDef[];
  /** 물가 거품 루프 — 섬마다 한 바퀴씩 (섬과 섬 사이를 잇는 실선을 막는다) */
  rim: RimVertex[];
  rimLoops: RimVertex[][];
  flowers: FlowerDef[];
  /** Phase 14 — 구역(숲·광산·텃밭·낚시터) 바닥 힌트 경로 (육지 타일만) */
  zonePaths: ZonePathDef[];
  props: PropDef[];
  lights: LightDef[];
  dockEnd: Pt;
  boatDock: Pt;
  boatFar: Pt;
  dockTile: { x: number; y: number };
}

/* ---------- 작은 도우미 ---------- */

function gridPoint(gx: number, gy: number): Pt {
  return iso(gx, gy);
}

function hash2(i: number, j: number, salt = 0): number {
  let h = (Math.imul(i + 17, 73856093) ^ Math.imul(j + 29, 19349663) ^ Math.imul(salt + 1, 83492791)) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

function propAt(kind: PropKind, gx: number, gy: number, extra: Partial<PropDef> = {}): PropDef {
  const p = iso(gx, gy);
  return { kind, x: p.x, y: p.y, depth: gx + gy, seed: Math.round(gx * 97 + gy * 53), ...extra };
}

/** 상자형 건물은 앞쪽 아래 모서리(Bt)를 기준으로 앉힌다 */
function boxProp(
  kind: PropKind,
  b: { gx0: number; gy0: number; fw: number; fd: number; h?: number },
  extra: Partial<PropDef> = {},
): PropDef {
  const p = iso(b.gx0 + b.fw, b.gy0 + b.fd);
  return {
    kind,
    x: p.x,
    y: p.y,
    depth: b.gx0 + b.gy0 + b.fd,
    seed: 1,
    fw: b.fw,
    fd: b.fd,
    h: b.h,
    gx0: b.gx0,
    gy0: b.gy0,
    ...extra,
  };
}

/**
 * 건물 하나 → 그리기 소품 (철거 애니메이션에서 사라진 건물을 그대로 무너뜨릴 때 쓴다).
 * buildScene 의 건물 분기와 같은 모양·시드를 만든다. 꽃·돌길은 소품이 없어 null.
 */
export function buildingProp(b: Building): PropDef | null {
  if (b.kind === 'beach-resort') {
    return boxProp('beachResort', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h, h: shopHeight(b.kind) },
      { variant: 'beach-resort', buildingId: b.id, label: b.name, seed: hash2(b.x, b.y, 67) % 1000 });
  }
  if (SHOP_IDS.has(b.kind) || b.kind === 'marketing-office') {
    return boxProp('shop', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h, h: shopHeight(b.kind) },
      { variant: b.kind, buildingId: b.id, label: b.name, seed: hash2(b.x, b.y, 11) % 1000 });
  }
  switch (b.kind) {
    case 'bridge': return propAt('bridge', b.x + 0.5, b.y + 0.5, { buildingId: b.id, seed: hash2(b.x, b.y, 41) % 1000 });
    case 'tent': return boxProp('tent', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h }, { buildingId: b.id, seed: 1 });
    case 'campfire': return propAt('campfire', b.x + 0.5, b.y + 0.5, { variant: 'fire', buildingId: b.id, seed: 71 });
    case 'dock': return propAt('dock', b.x + b.w, b.y + b.h, { depth: b.x + b.y + b.h, variant: 'dock', fw: b.w, fd: b.h, gx0: b.x, gy0: b.y, buildingId: b.id, seed: 1 });
    case 'lamp': return propAt('lantern', b.x + 0.5, b.y + 0.5, { scale: 1.05, buildingId: b.id, variant: 'lamp', seed: hash2(b.x, b.y, 3) % 1000 });
    case 'bench': return propAt('bench', b.x + 0.5, b.y + 0.62, { scale: 1.05, buildingId: b.id, seed: hash2(b.x, b.y, 5) % 1000 });
    // 2027-01-02 지시 "나무 장식은 야자수 같은걸로 바꿔" — 조경용 나무는 열대 야자수 (채취용 wood 노드는 그대로)
    case 'tree': return propAt('palm', b.x + 0.5, b.y + 0.55, { scale: 0.86 + ((hash2(b.x, b.y, 1) % 20) / 100), buildingId: b.id, seed: hash2(b.x, b.y, 9) % 1000 });
    case 'shuttle-stop': return propAt('shuttleStop', b.x + 0.5, b.y + 0.55, { buildingId: b.id, seed: hash2(b.x, b.y, 43) % 1000 });
    case 'warehouse': return boxProp('warehouse', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h, h: 26 },
      { variant: 'warehouse', buildingId: b.id, label: b.name, seed: hash2(b.x, b.y, 47) % 1000 });
    case 'vegetable-garden': return boxProp('veggie', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h }, { buildingId: b.id, variant: 'veggie', seed: hash2(b.x, b.y, 53) % 1000 });
    case 'fishing-spot': return propAt('fish', b.x + b.w / 2, b.y + b.h / 2 + 0.12, { buildingId: b.id, variant: 'fish', scale: 1.9, seed: hash2(b.x, b.y, 59) % 1000 });
    default: return null;
  }
}

/* ---------- 씬 만들기 ---------- */

export function buildScene(island: IslandGrid, buildings: Building[], nodes: ResourceNode[], day: number = 0): SceneData {
  const W = island.width;
  const H = island.height;
  setGridSize(W, H);
  const tiles = island.tiles;
  // 2027-01-02 — 지도 가장자리 본토: 저장 데이터(타일)는 바다 그대로 두고 그리기에서만 육지로 취급한다
  const mainlandOn = hasMainland(W, H);
  const isMainland = (i: number, j: number): boolean => mainlandOn && isMainlandTile(i, j, W, H);
  // 잔디 텍스처 패턴 좌표 — 땅을 사서 격자가 밀려도 origin 이 반대로 밀려 무늬가 그대로다
  const originX = island.originX ?? 0;
  const originY = island.originY ?? 0;
  const tileRng = (i: number, j: number, salt: number) => mulberry32(hash2(i + originX, j + originY, salt));

  const isLand = (i: number, j: number): boolean =>
    i >= 0 && j >= 0 && i < W && j < H && (tiles[j][i] !== 'water' || isMainland(i, j));
  // 잔디 판정 — 옛 세이브의 모래(sand) 타일도 잔디로 그려 모래 테두리를 없앤다.
  // 2027-01-02 — 본토는 잔디가 아니라 항구 도시의 포장 광장·대로다 (cityPaveA/B · cityRoad 로 따로 그린다)
  const isGrass = (i: number, j: number): boolean =>
    i >= 0 && j >= 0 && i < W && j < H && tiles[j][i] !== 'water' && tiles[j][i] !== 'sand' && !isMainland(i, j);
  /** 2027-01-03 (v2.1.119) — 모래사장 타일 */
  const isSand = (i: number, j: number): boolean =>
    i >= 0 && j >= 0 && i < W && j < H && tiles[j][i] === 'sand' && !isMainland(i, j);

  const sandPath = new Path2D();
  const sandA = new Path2D();
  const sandB = new Path2D();
  const grassA = new Path2D();
  const grassB = new Path2D();
  const cityPaveA = new Path2D();
  const cityPaveB = new Path2D();
  const cityPromenadeA = new Path2D();
  const cityPromenadeB = new Path2D();
  const cityPlazaA = new Path2D();
  const cityPlazaB = new Path2D();
  const cityRoad = new Path2D();
  const cityRoadLine = new Path2D();
  const cliffTop = new Path2D();
  const cliffMid = new Path2D();
  const cliffLow = new Path2D();
  const shadowPath = new Path2D();
  const tufts = new Path2D();
  const specks = new Path2D();

  const addDiamond = (p: Path2D, cx: number, cy: number, grow = 0) => {
    const hw = TILE_W / 2 + grow;
    const hh = TILE_H / 2 + grow * (TILE_H / TILE_W);
    p.moveTo(cx, cy - hh);
    p.lineTo(cx + hw, cy);
    p.lineTo(cx, cy + hh);
    p.lineTo(cx - hw, cy);
    p.closePath();
  };

  const addCliffBand = (p: Path2D, a: Pt, b: Pt, d0: number, d1: number) => {
    p.moveTo(a.x, a.y + d0);
    p.lineTo(b.x, b.y + d0);
    p.lineTo(b.x, b.y + d1);
    p.lineTo(a.x, a.y + d1);
    p.closePath();
  };

  // 1) 타일 · 모래 · 잔디 체커 · 절벽 · 물그림자
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isLand(i, j)) continue;
      const c = tileCenter(i, j);
      addDiamond(shadowPath, c.x, c.y + CLIFF + 5, 5);
      if (isGrass(i, j)) {
        addDiamond((i + originX + j + originY) % 2 === 0 ? grassA : grassB, c.x, c.y, 0.6);
      } else if (isSand(i, j)) {
        addDiamond((i + originX + j + originY) % 2 === 0 ? sandA : sandB, c.x, c.y, 0.6);
      } else if (isMainland(i, j)) {
        // 본토 도시 바닥 — 해안 산책로 · 광장 · 도로 · 보도 (격자 체커)
        const kind = mainlandPaveKind(i, j, W, H);
        const even = (i + originX + j + originY) % 2 === 0;
        if (kind === 'road') addDiamond(cityRoad, c.x, c.y, 0.6);
        else if (kind === 'promenade') addDiamond(even ? cityPromenadeA : cityPromenadeB, c.x, c.y, 0.6);
        else if (kind === 'plaza') addDiamond(even ? cityPlazaA : cityPlazaB, c.x, c.y, 0.6);
        else addDiamond(even ? cityPaveA : cityPaveB, c.x, c.y, 0.6);
      }
      // 절벽면 (물 쪽으로 떨어지는 앞쪽 두 면)
      if (!isLand(i + 1, j)) {
        const a = iso(i + 1, j);
        const b = iso(i + 1, j + 1);
        addCliffBand(cliffTop, a, b, 0, CLIFF * 0.42);
        addCliffBand(cliffMid, a, b, CLIFF * 0.42, CLIFF * 0.74);
        addCliffBand(cliffLow, a, b, CLIFF * 0.74, CLIFF);
      }
      if (!isLand(i, j + 1)) {
        const a = iso(i + 1, j + 1);
        const b = iso(i, j + 1);
        addCliffBand(cliffTop, a, b, 0, CLIFF * 0.42);
        addCliffBand(cliffMid, a, b, CLIFF * 0.42, CLIFF * 0.74);
        addCliffBand(cliffLow, a, b, CLIFF * 0.74, CLIFF);
      }
    }
  }

  // 2) 섬 바깥 테두리 루프 (물결·거품용)
  const adj = new Map<string, [number, number][]>();
  const addEdge = (a: [number, number], b: [number, number]) => {
    const ka = `${a[0]},${a[1]}`;
    const kb = `${b[0]},${b[1]}`;
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka)!.push(b);
    adj.get(kb)!.push(a);
  };
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isLand(i, j)) continue;
      if (!isLand(i, j - 1)) addEdge([i, j], [i + 1, j]);
      if (!isLand(i - 1, j)) addEdge([i, j], [i, j + 1]);
      if (!isLand(i + 1, j)) addEdge([i + 1, j], [i + 1, j + 1]);
      if (!isLand(i, j + 1)) addEdge([i + 1, j + 1], [i, j + 1]);
    }
  }
  // 섬이 여럿(본섬 + 안개 속 자원 섬 + 본토)이면 테두리 루프도 섬마다 따로 돈다
  const rim: RimVertex[] = [];
  const rimLoops: RimVertex[][] = [];
  {
    const visited = new Set<string>();
    for (const startKey of adj.keys()) {
      if (visited.has(startKey)) continue;
      const loop: Pt[] = [];
      let prev = '';
      let cur = startKey;
      for (let n = 0; n < 4000; n += 1) {
        visited.add(cur);
        const [gx, gy] = cur.split(',').map(Number);
        loop.push(iso(gx, gy));
        const next = (adj.get(cur) ?? []).find((q) => `${q[0]},${q[1]}` !== prev);
        if (!next) break;
        prev = cur;
        cur = `${next[0]},${next[1]}`;
        if (cur === startKey) break;
      }
      if (loop.length <= 3) continue;
      const centroid = loop.reduce((acc, q) => ({ x: acc.x + q.x / loop.length, y: acc.y + q.y / loop.length }), { x: 0, y: 0 });
      const oneLoop: RimVertex[] = [];
      for (let k = 0; k < loop.length; k += 1) {
        const p = loop[k];
        const a = loop[(k - 1 + loop.length) % loop.length];
        const b = loop[(k + 1) % loop.length];
        const e1 = { x: p.x - a.x, y: p.y - a.y };
        const e2 = { x: b.x - p.x, y: b.y - p.y };
        const n1 = normOut(e1, { x: p.x - centroid.x, y: p.y - centroid.y });
        const n2 = normOut(e2, { x: p.x - centroid.x, y: p.y - centroid.y });
        const nx = n1.x + n2.x;
        const ny = n1.y + n2.y;
        const len = Math.hypot(nx, ny) || 1;
        const v = { x: p.x, y: p.y, nx: nx / len, ny: ny / len };
        oneLoop.push(v);
        rim.push(v);
      }
      rimLoops.push(oneLoop);
    }
  }

  // 점유 타일 (꾸밈 제외용) — 건물 발자국 · 노드 · 돌길 타일
  const occupied = new Set<string>();
  const mark = (i: number, j: number) => occupied.add(`${i},${j}`);
  for (const b of buildings) {
    for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) mark(b.x + i, b.y + j);
  }
  for (const n of nodes) mark(n.x, n.y);
  for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) if (tiles[j][i] === 'path') mark(i, j);

  // 3) 잔디 가장자리 프린지 · 풀숲 · 모래 점 — 타일마다 패턴 좌표 시드라 땅을 사도 기존 무늬가 안 바뀐다
  const fringe: FringeBlob[] = [];
  const GRASS_COLORS = ['#abda87', '#8fcc77'];
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isGrass(i, j)) continue;
      const rng = tileRng(i, j, 21);
      const c = tileCenter(i, j);
      const nbrs: [number, number][] = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]];
      for (const [ni, nj] of nbrs) {
        if (isGrass(ni, nj)) continue;
        const nc = tileCenter(ni, nj);
        for (let s = 1; s <= 4; s += 1) {
          const t = s / 5;
          const bx = c.x + (nc.x - c.x) * t + (rng() - 0.5) * 4;
          const by = c.y + (nc.y - c.y) * t + (rng() - 0.5) * 2.5;
          const r = 3.2 + rng() * 3.4;
          fringe.push({ x: bx + (c.x - bx) * 0.25, y: by + (c.y - by) * 0.25, r, color: GRASS_COLORS[(i + originX + j + originY + s) % 2] });
        }
      }
    }
  }

  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isGrass(i, j) || occupied.has(`${i},${j}`)) continue;
      const rng = tileRng(i, j, 22);
      const c = tileCenter(i, j);
      const n = 1 + Math.floor(rng() * 2);
      for (let k = 0; k < n; k += 1) {
        const gx = c.x + (rng() - 0.5) * (TILE_W - 16);
        const gy = c.y + (rng() - 0.5) * (TILE_H - 10);
        const hgt = 3 + rng() * 2;
        tufts.moveTo(gx - 2.4, gy);
        tufts.lineTo(gx - 0.6, gy - hgt);
        tufts.moveTo(gx, gy);
        tufts.lineTo(gx + 0.2, gy - hgt - 1);
        tufts.moveTo(gx + 2.4, gy);
        tufts.lineTo(gx + 1, gy - hgt);
      }
    }
  }

  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isLand(i, j) || isGrass(i, j) || isMainland(i, j)) continue;
      const rng = tileRng(i, j, 23);
      const c = tileCenter(i, j);
      for (let k = 0; k < 4; k += 1) {
        const x = c.x + (rng() - 0.5) * (TILE_W - 14);
        const y = c.y + (rng() - 0.5) * (TILE_H - 8);
        specks.moveTo(x + 1.1, y);
        specks.arc(x, y, 0.9 + rng() * 0.9, 0, TAU);
      }
    }
  }

  // 4) 돌길 — `tiles[y][x] === 'path'` 인 타일마다 살짝 비뚤어진 깃돌
  const stones: StoneDef[] = [];
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (tiles[j][i] !== 'path') continue;
      const stoneRng = tileRng(i, j, 24);
      const c = tileCenter(i, j);
      const p = new Path2D();
      const hw = TILE_W / 2 - 4.2;
      const hh = TILE_H / 2 - 2.8;
      const jit = () => (stoneRng() - 0.5) * 4.2;
      const v: [number, number][] = [
        [jit() * 0.8, -hh + jit() * 0.3],
        [hw * 0.55, -hh * 0.42 + jit() * 0.5],
        [hw + jit() * 0.5, jit() * 0.5],
        [hw * 0.55, hh * 0.42 + jit() * 0.5],
        [jit() * 0.8, hh + jit() * 0.3],
        [-hw * 0.55, hh * 0.42 + jit() * 0.5],
        [-hw + jit() * 0.5, jit() * 0.5],
        [-hw * 0.55, -hh * 0.42 + jit() * 0.5],
      ];
      const n = v.length;
      const m0x = (v[n - 1][0] + v[0][0]) / 2;
      const m0y = (v[n - 1][1] + v[0][1]) / 2;
      p.moveTo(c.x + m0x, c.y + m0y);
      for (let k = 0; k < n; k += 1) {
        const cur = v[k];
        const next = v[(k + 1) % n];
        const mx = (cur[0] + next[0]) / 2;
        const my = (cur[1] + next[1]) / 2;
        p.quadraticCurveTo(c.x + cur[0], c.y + cur[1], c.x + mx, c.y + my);
      }
      p.closePath();
      stones.push({ cx: c.x, cy: c.y, path: p, fill: stoneRng() < 0.5 ? '#d9d2c5' : '#cfc7ba' });
    }
  }

  // 4-1) 본토 도로 중앙선 — 하버 애비뉴와 센트럴 스트리트를 따라 노란 점선 (mainland.ts 배치 기준)
  if (mainlandOn) {
    for (const seg of mainlandRoadLines(W, H)) {
      const a = gridPoint(seg.x0, seg.y0);
      const b = gridPoint(seg.x1, seg.y1);
      cityRoadLine.moveTo(a.x, a.y);
      cityRoadLine.lineTo(b.x, b.y);
    }
  }

  // 4-2) Phase 14 — 구역(숲·광산·낚시터) 바닥 힌트: 구역 안 육지 타일을 은은한 색으로 덧칠
  const zonePaths: ZonePathDef[] = [];
  {
    const rects = zoneRects(W, H);
    for (const id of ZONE_ORDER) {
      const r = rects[id];
      const path = new Path2D();
      const altPath = new Path2D();
      for (let j = Math.max(0, r.y0); j <= Math.min(H - 1, r.y1); j += 1) {
        for (let i = Math.max(0, r.x0); i <= Math.min(W - 1, r.x1); i += 1) {
          if (!isLand(i, j)) continue;
          const c = tileCenter(i, j);
          addDiamond((i + originX + j + originY) % 2 === 0 ? path : altPath, c.x, c.y, 0.6);
        }
      }
      zonePaths.push({ id, path, altPath });
    }
  }

  // 5) 꾸밈 꽃 — 빈 잔디 타일에 시드 고정으로 드문드문
  const flowers: FlowerDef[] = [];
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isGrass(i, j) || occupied.has(`${i},${j}`)) continue;
      const h = hash2(i + originX, j + originY, 7);
      if (h % 100 >= 9) continue;
      const c = tileCenter(i, j);
      flowers.push({
        x: c.x + ((h >> 8) % 15) - 7,
        y: c.y + ((h >> 13) % 9) - 4,
        palette: h % 5,
        seed: h % 1000000,
        count: 3 + (h % 3),
      });
    }
  }

  // 6) 오브젝트 — 건물에서
  const props: PropDef[] = [];
  const lights: LightDef[] = [];
  const anchors = dockAnchors(island, buildings);
  const dayNow = day;
  void dayNow;

  let tentBuilding: Building | undefined;
  let campfireBuilding: Building | undefined;

  for (const b of buildings) {
    if (b.kind === 'beach-resort') {
      // 2027-01-03 (v2.1.119) — 해수욕장: 상자 건물 대신 휴양지 소품(파라솔·타월·튜브·서핑보드·아치 데크)
      props.push(
        boxProp('beachResort', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h, h: shopHeight(b.kind) }, {
          variant: 'beach-resort',
          buildingId: b.id,
          label: b.name,
          seed: hash2(b.x, b.y, 67) % 1000,
        }),
      );
      const bc = iso(b.x + b.w / 2, b.y + b.h / 2);
      lights.push({ x: bc.x, y: bc.y - 14, r: 70, color: '255, 224, 156', alpha: 0.32 });
      continue;
    }
    if (SHOP_IDS.has(b.kind) || b.kind === 'marketing-office') {
      // Phase 10 — 19종 가게·시설 공용 (팔레트는 render.ts SHOP_LOOKS)
      const h = shopHeight(b.kind);
      props.push(
        boxProp(
          'shop',
          { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h, h },
          {
            variant: b.kind,
            buildingId: b.id,
            label: b.name,
            seed: hash2(b.x, b.y, 11) % 1000,
          },
        ),
      );
      const win = shopWindowWorld(b);
      const big = b.w >= 3;
      lights.push({ x: win.x, y: win.y, r: big ? 96 : 76, color: '255, 200, 116', alpha: 0.42 });
      lights.push({ x: win.x, y: win.y - 10, r: 24, color: '255, 235, 190', alpha: 0.32 });
      continue;
    }
    switch (b.kind) {
      case 'bridge': {
        props.push(
          propAt('bridge', b.x + 0.5, b.y + 0.5, { buildingId: b.id, seed: hash2(b.x, b.y, 41) % 1000 }),
        );
        break;
      }
      case 'tent': {
        tentBuilding = b;
        props.push(boxProp('tent', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h }, { buildingId: b.id, seed: 1 }));
        break;
      }
      case 'campfire': {
        campfireBuilding = b;
        props.push(
          propAt('campfire', b.x + 0.5, b.y + 0.5, { variant: 'fire', buildingId: b.id, seed: 71 }),
        );
        break;
      }
      case 'dock': {
        props.push(
          propAt('dock', b.x + b.w, b.y + b.h, {
            depth: b.x + b.y + b.h,
            variant: 'dock',
            fw: b.w,
            fd: b.h,
            gx0: b.x,
            gy0: b.y,
            buildingId: b.id,
            seed: 1,
          }),
        );
        break;
      }
      case 'stone-path':
        break;
      case 'lamp': {
        const p = propAt('lantern', b.x + 0.5, b.y + 0.5, {
          scale: 1.05,
          buildingId: b.id,
          variant: 'lamp',
          seed: hash2(b.x, b.y, 3) % 1000,
        });
        props.push(p);
        lights.push({ x: p.x, y: p.y - 25, r: 46, color: '255, 196, 108', alpha: 0.52 });
        break;
      }
      case 'bench': {
        props.push(
          propAt('bench', b.x + 0.5, b.y + 0.62, {
            scale: 1.05,
            buildingId: b.id,
            seed: hash2(b.x, b.y, 5) % 1000,
          }),
        );
        break;
      }
      case 'tree': {
        // 2027-01-02 지시 "나무 장식은 야자수 같은걸로 바꿔" — 조경용 나무는 열대 야자수 (채취용 wood 노드는 그대로 유지)
        props.push(
          propAt('palm', b.x + 0.5, b.y + 0.55, {
            scale: 0.86 + ((hash2(b.x, b.y, 1) % 20) / 100),
            buildingId: b.id,
            seed: hash2(b.x, b.y, 9) % 1000,
          }),
        );
        break;
      }
      case 'flowers': {
        const c = tileCenter(b.x, b.y);
        flowers.push({
          x: c.x,
          y: c.y,
          palette: hash2(b.x, b.y, 13) % 5,
          seed: hash2(b.x, b.y, 17) % 1000000,
          count: 6,
        });
        break;
      }
      // 2027-01-02 — 조경·휴식 개별 아이템: 야자수(palm) · 꽃 3종 · 분수대·파라솔·썬베드·꽃 아치·석등·정자
      case 'palm': {
        props.push(
          propAt('palm', b.x + 0.5, b.y + 0.55, {
            scale: 0.92 + ((hash2(b.x, b.y, 1) % 20) / 100),
            buildingId: b.id,
            seed: hash2(b.x, b.y, 9) % 1000,
          }),
        );
        break;
      }
      case 'hibiscus':
      case 'rose':
      case 'plumeria':
      case 'fountain':
      case 'parasol':
      case 'sunbed':
      case 'flower-arch':
      case 'stone-lantern':
      case 'gazebo': {
        // 큰 랜드마크(분수대·정자·꽃 아치)일수록 조금 크게 그려 존재감을 살린다
        const decorScale =
          b.kind === 'gazebo' ? 1.4 : b.kind === 'fountain' ? 1.32 : b.kind === 'flower-arch' ? 1.22 :
          b.kind === 'stone-lantern' ? 1.16 : b.kind === 'parasol' ? 1.14 : b.kind === 'sunbed' ? 1.12 : 1;
        const p = propAt('decor', b.x + 0.5, b.y + 0.58, {
          variant: b.kind,
          scale: decorScale,
          buildingId: b.id,
          seed: hash2(b.x, b.y, 71 + b.x) % 1000,
        });
        props.push(p);
        if (b.kind === 'stone-lantern') {
          lights.push({ x: p.x, y: p.y - 15, r: 46, color: '255, 198, 112', alpha: 0.55, dayAlpha: 0.05 });
        }
        break;
      }
      case 'shuttle-stop': {
        const p = propAt('shuttleStop', b.x + 0.5, b.y + 0.55, { buildingId: b.id, seed: hash2(b.x, b.y, 43) % 1000 });
        props.push(p);
        lights.push({ x: p.x, y: p.y - 22, r: 34, color: '255, 210, 130', alpha: 0.4 });
        break;
      }
      case 'vegetable-garden': {
        // 텃밭 건물 — 2×2(4칸) 부지 전체를 채우는 밭 (일꾼이 밭을 일구고 수확해 저장고에 반납하면 코인이 쌓인다)
        props.push(boxProp('veggie', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h }, {
          buildingId: b.id, variant: 'veggie', seed: hash2(b.x, b.y, 53) % 1000,
        }));
        break;
      }
      case 'fishing-spot': {
        // 낚시터 건물 — 일꾼이 낚시해 물고기를 보관함에 넣는다
        // 2027-01-02 해안 바다 낚시터: 발자국이 물이면 수상 데크·잔교(짐을 싣는 쪽 = 육지 해안 방향)로 그리고,
        // 육지에 지은 기존 낚시터는 종전 그대로 낚시 말뚝·그물 그림을 그린다.
        let onWater = false;
        for (let j = 0; j < b.h && !onWater; j += 1) {
          for (let i = 0; i < b.w && !onWater; i += 1) {
            if (tiles[b.y + j]?.[b.x + i] === 'water') onWater = true;
          }
        }
        if (onWater) {
          // 육지 해안이 맞닿은 방향 (남 → 서 → 동 → 북 우선) — 잔교를 그쪽으로 냈다가 그대로 연결
          const home = homeLand({ island, buildings });
          const sideHasLand = (side: 's' | 'w' | 'e' | 'n'): boolean => {
            if (side === 's') {
              for (let i = 0; i < b.w; i += 1) if (home.isHome(b.x + i, b.y + b.h)) return true;
            } else if (side === 'n') {
              for (let i = 0; i < b.w; i += 1) if (home.isHome(b.x + i, b.y - 1)) return true;
            } else if (side === 'w') {
              for (let j = 0; j < b.h; j += 1) if (home.isHome(b.x - 1, b.y + j)) return true;
            } else {
              for (let j = 0; j < b.h; j += 1) if (home.isHome(b.x + b.w, b.y + j)) return true;
            }
            return false;
          };
          let dir = '';
          for (const side of ['s', 'w', 'e', 'n'] as const) {
            if (sideHasLand(side)) { dir = side; break; }
          }
          props.push(boxProp('fish', { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h }, {
            buildingId: b.id, variant: `fishWater:${dir}`, seed: hash2(b.x, b.y, 59) % 1000,
          }));
        } else {
          props.push(propAt('fish', b.x + b.w / 2, b.y + b.h / 2 + 0.12, {
            buildingId: b.id, variant: 'fish', scale: 1.9, seed: hash2(b.x, b.y, 59) % 1000,
          }));
        }
        break;
      }
      case 'warehouse': {
        // Phase 13 — 자원 보관함 (창고 건물)
        props.push(
          boxProp(
            'warehouse',
            { gx0: b.x, gy0: b.y, fw: b.w, fd: b.h, h: 26 },
            { variant: 'warehouse', buildingId: b.id, label: b.name, seed: hash2(b.x, b.y, 47) % 1000 },
          ),
        );
        break;
      }
      default:
        break;
    }
  }

  // 7) 자원 노드 — 나무·돌·철광석·금광석·해안 물고기 (텃밭은 건설 건물)
  for (const n of nodes) {
    const seed = hash2(n.x, n.y, 21) % 1000;
    if (n.kind === 'tree') {
      const kind: PropKind = n.variant === 'pine' ? 'pine' : n.variant === 'palm' ? 'palm' : 'roundTree';
      props.push(
        propAt(kind, n.x + 0.5, n.y + 0.55, {
          nodeId: n.id,
          resourceKind: n.kind,
          nodeRemaining: Math.max(0, Math.min(NODE_CAPACITY, Math.round(n.remaining ?? NODE_CAPACITY))),
          scale: 0.92 + ((seed % 15) / 100),
          seed,
        }),
      );
    } else if (n.kind === 'rock' || n.kind === 'iron' || n.kind === 'gold') {
      props.push(
        // propAt 은 격자 좌표를 받는다 — 예전엔 이미 월드 좌표인 c.x·c.y 를 넘겨 광석 노드가
        // 섬 밖(먼 아래)에 그려져 보이지 않았다 (2027-01-01 수정: 다른 노드처럼 격자 좌표로)
        propAt('rock', n.x + 0.5, n.y + 0.51, {
          nodeId: n.id,
          resourceKind: n.kind,
          nodeRemaining: Math.max(0, Math.min(NODE_CAPACITY, Math.round(n.remaining ?? NODE_CAPACITY))),
          variant: n.kind === 'rock' ? 'rock' : n.kind,
          scale: 1.45 + ((seed % 10) / 100),
          seed,
        }),
      );
    } else if (n.kind === 'veggie') {
      props.push(propAt('veggie', n.x + 0.5, n.y + 0.62, { nodeId: n.id, resourceKind: n.kind, variant: 'veggie', scale: 1.15, seed }));
    } else {
      // 해안 물고기 — 모래 해변의 낚시 자리
      props.push(propAt('fish', n.x + 0.5, n.y + 0.62, { nodeId: n.id, resourceKind: n.kind, variant: 'fish', scale: 1.15, seed }));
    }
  }

  // 8) 꾸밈 덤불 — 빈 잔디 타일에 드문드문
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!isGrass(i, j) || occupied.has(`${i},${j}`)) continue;
      const h = hash2(i, j, 31);
      if (h % 100 >= 5) continue;
      props.push(
        propAt('bush', i + 0.5, j + 0.62, {
          scale: 0.75 + ((h % 20) / 100),
          seed: h % 1000,
        }),
      );
    }
  }

  // 8-2) 지도 가장자리 본토 — 2027-01-02 항구 도시: 선착장(잔교·매표소) · 등대 · 도시 건물 · 가로등 · 벤치 · 가로수 · 대기 정류장 · 대기줄 표시 (그리기 전용, 항상 보임)
  const mainlandP = mainlandOn ? mainlandPier(W, H) : null;
  if (mainlandP) {
    for (const d of mainlandDecor(W, H)) {
      if (d.kind === 'harbor') {
        props.push(propAt('harbor', d.gx, d.gy, { variant: 'harbor', seed: d.seed, gx0: d.gx, gy0: d.gy }));
      } else if (d.kind === 'lighthouse') {
        const p = propAt('lighthouse', d.gx, d.gy, { variant: 'lighthouse', scale: d.scale ?? 1, seed: d.seed });
        props.push(p);
        lights.push({ x: p.x, y: p.y - 62, r: 58, color: '255, 226, 150', alpha: 0.5, dayAlpha: 0.1 });
      } else if (d.kind === 'hill') {
        props.push(propAt('hill', d.gx, d.gy, { variant: d.variant ?? 'hillA', scale: d.scale ?? 1, seed: d.seed }));
      } else if (d.kind === 'cityBlock') {
        props.push(propAt('cityBlock', d.gx, d.gy, { variant: d.variant ?? 'townhouse', scale: d.scale ?? 1, seed: d.seed }));
      } else if (d.kind === 'cityLamp') {
        const p = propAt('cityLamp', d.gx, d.gy, { variant: 'lamp', scale: d.scale ?? 1, seed: d.seed });
        props.push(p);
        lights.push({ x: p.x, y: p.y - 28, r: 42, color: '255, 214, 140', alpha: 0.46, dayAlpha: 0.04 });
      } else if (d.kind === 'shelter') {
        const p = propAt('shelter', d.gx, d.gy, { variant: 'shelter', scale: d.scale ?? 1, seed: d.seed });
        props.push(p);
        lights.push({ x: p.x, y: p.y - 26, r: 38, color: '255, 224, 150', alpha: 0.4, dayAlpha: 0.05 });
      } else if (d.kind === 'queuePad') {
        // 대기줄 바닥 표시는 관광객보다 먼저(깊이 -0.6) 그려 발밑에 깔리게
        props.push(propAt('queuePad', d.gx, d.gy, { variant: 'queuePad', seed: d.seed, depth: d.gx + d.gy - 0.6 }));
      } else if (d.kind === 'gate') {
        // 탑승구 아치는 대기줄 4명 모두보다 뒤(깊이 -1.0)에 그려 관광객을 가리지 않게
        props.push(propAt('gate', d.gx, d.gy, { variant: 'gate', scale: d.scale ?? 1, seed: d.seed, depth: d.gx + d.gy - 1 }));
      } else if (d.kind === 'bollard') {
        props.push(propAt('bollard', d.gx, d.gy, { variant: 'bollard', scale: d.scale ?? 1, seed: d.seed }));
      } else if (d.kind === 'bench') {
        props.push(propAt('bench', d.gx, d.gy, { variant: 'city', scale: d.scale ?? 1, seed: d.seed }));
      } else {
        props.push(propAt(d.kind, d.gx, d.gy, { variant: d.kind === 'pine' ? 'pine' : 'round', scale: d.scale ?? 1, seed: d.seed }));
      }
    }
  }

  // 9) 배 · 주민 캐릭터 — 부두(항구)가 있을 때만 정박 배 소품이 보인다 (없으면 배 자체가 없음)
  if (anchors.dock) {
    props.push(
      propAt('boat', anchors.boatDock.x, anchors.boatDock.y, {
        variant: 'boat',
        depth: anchors.boatDock.x + anchors.boatDock.y,
        seed: 1,
      }),
    );
  }
  if (tentBuilding) {
    const tx = tentBuilding.x + tentBuilding.w / 2 - 0.1;
    const ty = tentBuilding.y + tentBuilding.h + 0.35;
    props.push(propAt('char', tx, ty, { variant: 'scarf', seed: 95 }));
  }

  // 10) 불빛 — 모닥불 · 부두 등대 · 배
  if (campfireBuilding) {
    const cfw = iso(campfireBuilding.x + 0.5, campfireBuilding.y + 0.5);
    lights.push({ x: cfw.x, y: cfw.y - 9, r: 82, color: '255, 150, 70', alpha: 0.62, dayAlpha: 0.14, flicker: true });
  }
  const dockBuilding = anchors.dock;
  if (dockBuilding) {
    const dockLamp = iso(dockBuilding.x + dockBuilding.w - 0.12, dockBuilding.y + dockBuilding.h - 0.1);
    lights.push({ x: dockLamp.x, y: dockLamp.y - 27, r: 46, color: '255, 198, 110', alpha: 0.52 });
  }
  if (dockBuilding) {
    const boatW = iso(anchors.boatDock.x, anchors.boatDock.y);
    lights.push({ x: boatW.x + 16, y: boatW.y - 24, r: 24, color: '255, 196, 110', alpha: 0.26 });
  }

  return {
    gridW: W,
    gridH: H,
    depthOffset: (W + H) / 2,
    tiles,
    sandPath,
    sandA,
    sandB,
    grassA,
    grassB,
    cityPaveA,
    cityPaveB,
    cityPromenadeA,
    cityPromenadeB,
    cityPlazaA,
    cityPlazaB,
    cityRoad,
    cityRoadLine,
    cliffTop,
    cliffMid,
    cliffLow,
    shadowPath,
    tufts,
    specks,
    fringe,
    stones,
    rim,
    rimLoops,
    flowers,
    zonePaths,
    props,
    lights,
    dockEnd: anchors.dockEnd,
    boatDock: anchors.boatDock,
    boatFar: anchors.boatFar,
    dockTile: anchors.dockTile,
  };
}

/** 상자형 모서리 — bt 는 앞쪽 아래 모서리(Bt) */
export function boxCorners(x: number, y: number, fw: number, fd: number) {
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  const bt = { x, y };
  const right = { x: x + fd * hw, y: y - fd * hh };
  const left = { x: x - fw * hw, y: y - fw * hh };
  const top = { x: x + (fd - fw) * hw, y: y - (fw + fd) * hh };
  return { bt, right, left, top };
}

/** 2027-01-02 — 가게 건물 시각 높이 배율: 충돌 발자국(격자)은 그대로 두고 그리는 키·지붕 볼륨만 1.24배(+2px) 키워 존재감을 살린다 */
export const SHOP_VISUAL_SCALE = 1.24;
export function shopVisualHeight(h: number): number {
  return Math.round(h * SHOP_VISUAL_SCALE) + 2;
}

/** 상자형 앞벽 한가운데의 월드 좌표 (창문·김 위치) */
export function propWindowCenter(p: PropDef): Pt {
  const fw = p.fw ?? 1;
  const fd = p.fd ?? 2;
  const h = p.h ?? 32;
  const gx0 = p.gx0 ?? 0;
  const gy0 = p.gy0 ?? 0;
  const base = iso(gx0 + fw * 0.45, gy0 + fd);
  return { x: base.x, y: base.y - shopVisualHeight(h) * 0.46 };
}

/** 모서리 평면의 바깥쪽 수직 법선 (e 의 오른쪽) */
function normOut(e: { x: number; y: number }, p: { x: number; y: number }): { x: number; y: number } {
  let nx = e.y;
  let ny = -e.x;
  if (nx * p.x + ny * p.y < 0) {
    nx = -nx;
    ny = -ny;
  }
  const len = Math.hypot(nx, ny) || 1;
  return { x: nx / len, y: ny / len };
}

// 사용하지 않는 import 경고 방지 (gridPoint 는 디버그용으로 남겨 둔다)
void gridPoint;
