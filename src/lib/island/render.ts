/**
 * 봉봉 아일랜드 — Phase 2 Canvas 2D 아이소메트릭 렌더러 (GDD §13-1) + Phase 5 조명 + Phase 6 손님.
 *
 * 그림 에셋 없이 코드로만 그린다: 잔잔한 바다·물결 거품·12×12 섬(잔디 체커·모래 해변·
 * 3단 흙 절벽)·고정 배치 오브젝트(카페·텐트·모닥불·부두·돛단배·돌길·나무·꽃)·
 * 작은 캐릭터들. Phase 5 부터 시간대별 조명(아침·낮·저녁·심야·새벽)을 가중치
 * (`lightingWeights`) 로 부드럽게 섞어 그린다 — 저녁 노을, 별밤(별·달), 새벽 은하수.
 *
 * Phase 6 — 손님 시뮬레이션 연출:
 *  - 손님(`simGuests`)을 부두→돌길→카페 대기줄→반응 위치에 그린다. 캔버스가 만든 소수 분
 *    (`extraMinutes`) 만큼 이동을 미리 당겨 그려 1초에 한 번 갱신돼도 부드럽게 걷는다
 *  - 도착/출발 손님 배(`simBoats`)는 없앴다 — 2027-01-02 부터 손님은 본토↔섬 여객선 한 척(`simFerry`)으로만 온다
 *  - 반응 말풍선(😍/😐/😤 — 벡터 얼굴)과 코인 팝업(`+25G`)은 조명 오버레이 위에 떠오른다
 *  - 화면 밖에 있는 손님·배·팝업은 그리지 않는다 (뷰포트 컬링)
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
  clamp,
} from './iso';
import {
  buildScene,
  buildingProp,
  boxCorners,
  propWindowCenter,
  shopVisualHeight,
  type SceneData,
  type PropDef,
  type RimVertex,
} from './scene';
import { LIGHTING_BANDS } from './lighting';
import {
  fireflyCount,
  fireflyLevel,
  glowBreath,
  meteorState,
  petalCount,
  petalDepthFactor,
  summerGlintCount,
  summerGlintLevel,
} from './ambientFx';
import { shuttleBoatPos } from './archipelago';
import { dockAnchors } from './layout';
import { dockVisualTier } from './dock';
import { OUTER_ISLANDS, FOG_REVEAL_RADIUS, homeLand } from './fog';
import { TILE_STEP, hasMainland, mainlandBerth, mainlandRevealCells } from './mainland';
import {
  FERRY_SPEED_TILES_PER_SEC,
  GUEST_TILES_PER_GAME_MINUTE,
  GUEST_TILES_PER_SEC,
  ferryVisualPosition,
} from './ferry';
import { CARRY_SPEED_MULT, GATHER_MINUTES, NODE_CAPACITY, RESOURCE_INFO, UNLOAD_MINUTES, WORKER_SPEED, workerDisplayPos } from './gather';
import { DEMOLISH_GLYPH_PATHS } from './glyphs';
import { GAME_MINUTES_PER_REAL_SECOND } from './clock';
import {
  gatherSwing,
  veggiePose,
  rodPose,
  warmPose,
  campfireLookTarget,
  isWorkerMovingPhase,
  walkStride,
  walkStepFraction,
  workerSeed,
  workerBodyBob,
  lookTargetFor,
  deliveryLookTarget,
  unloadPose,
  smoothWalkStep,
  type SwingPose,
} from './motion';
import type {
  ArchipelagoState,
  Building,
  GatherWorker,
  IslandBoat,
  IslandFx,
  MainlandTourist,
  FerryState,
  IslandGrid,
  IslandGuest,
  Lighting,
  ResourceNode,
  ResourceKind6,
  ReviewMood,
  Season,
  TouchEventItem,
  TrashItem,
  WeatherKind,
} from './types';

const HW = TILE_W / 2;
const HH = TILE_H / 2;

export interface GhostPreview {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: string;
  valid: boolean;
}

export interface BuildFxState {
  id: number;
  buildingId: string;
  /** build=건설 바운스·망치질, demolish=와장창 무너짐 (건물 스냅샷을 그대로 주저앉힌다) */
  mode?: 'build' | 'demolish';
  /** 철거된 건물 스냅샷 — 상태에서는 이미 지워졌으므로 연출용으로 들고 온다 */
  building?: Building;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 → 1 (다 그리면 null 로 넘긴다) */
  progress: number;
}

export interface IslandViewState {
  /** 애니메이션 시간(초). 움직임 줄이기 설정이면 0 고정 */
  time: number;
  /** 날씨 파티클 전용 시간 (일시정지 중에도 흐름) */
  weatherTime?: number;
  /**
   * Phase 11 — 반딧불이·유성·꽃잎 깊이·여름 물결 반짝임·글로우 호흡 전용 시간(초).
   * 움직임 줄이기(`prefers-reduced-motion` 또는 settings.reducedMotion)면 Canvas 가 멈춰 둔다(정지 프레임).
   */
  ambientTime?: number;
  /** Phase 11 — 움직임 줄이기 (정지 프레임) */
  reduceMotion?: boolean;
  /** 2027-01-02 — 맵 전체 밝히기 (전장의 안개 레이어를 그리지 않는다) */
  revealMap?: boolean;
  /** 시간대별 조명 가중치 (아침·낮·저녁·심야·새벽 — 합이 1) */
  lightingWeights: Record<Lighting, number>;
  camX: number;
  camY: number;
  zoom: number;
  /** css 픽셀 크기 */
  width: number;
  height: number;
  dpr: number;
  /** 간판 글자 (i18n) */
  signLabel: string;
  /** Phase 6 — 지금 게임 분(정수)과 그 안에서 흘러간 소수 게임 분 (캔버스가 보간) */
  minute: number;
  extraMinutes: number;
  /** 2027-01-02 — 본토 관광객 · 여객선 시간표 */
  simTourists?: MainlandTourist[];
  simFerry?: FerryState | null;
  /** 2027-01-02 — 나무 부두 업그레이드 레벨 Lv.1~6 (부두 외형 단계별 업그레이드) */
  dockUpgradeLv?: number;
  /** 2027-01-03 (v2.1.119) — 부두 외형 단계 변신 연출(연기 펑 + 반짝이, ~1.2초 · 현실 시각 born) */
  dockEvolveFx?: { id: number; born: number; tier: number } | null;
  /** Phase 6 — 손님 · 배 · 연출 (state.sim) */
  simGuests: IslandGuest[];
  simBoats: IslandBoat[];
  simFx: IslandFx[];
  /** 가게 안에 손님이 있는지 — 창문을 밝히고 김을 낸다 */
  cafeBusy: boolean;
  /** Phase 7 — 실제 섬 상태로 그린다 */
  island: IslandGrid;
  buildings: Building[];
  nodes: ResourceNode[];
  /** 절대 게임 일차 — 노드 재생 그림 판정 */
  rasterDay: number;
  /** 건물 kind → 번역된 간판 이름 */
  labels: Record<string, string>;
  /** 건설 고스트 미리보기 */
  ghost: GhostPreview | null;
  /** 편집 선택 강조 */
  selectedId: string | null;
  /** 건설·철거 연출 (바운스 + 망치질·먼지) */
  buildFx: BuildFxState | null;
  
  trash: TrashItem[];
  /** Phase 8 — 품절 상태인 가게 건물 id — 가게 위 품절 팻말 */
  soldOutIds: string[];
  /** Phase 8 — 품절 팻말 문구 (i18n) */
  soldOutLabel: string;
  /** Phase 9 — 오늘 날씨 · 계절 연출 */
  weather: WeatherKind;
  season: Season;
  /** 축제일(21~22일) — 계절별 축제 파티클을 가득 뿌린다 */
  festival?: boolean;
  /** Phase 9 — 30초 터치 이벤트 (반짝이는 조개·낚시·황금 갈매기·표류 상자) */
  touchEvents: TouchEventItem[];
  /** Phase 10 — 안에 손님이 있어 창문이 밝아지는 가게 건물 id (19종 공용) */
  busyShopIds?: string[];
  /** Phase 10 — 펜션 숙박 중인 팀 수 (buildingId → 팀) */
  stayCounts?: Record<string, number>;
  /** Phase 10 — 비시즌 휴업 중인 시설 id · 팻말 문구 */
  offSeasonIds?: string[];
  offSeasonLabel?: string;
  /** Phase 10 — 청소 로봇 위치 (격자) */
  robot?: { x: number; y: number } | null;
  /** Phase 10 — Lv.7 군도 (셔틀 보트 렌더용) */
  archipelago?: ArchipelagoState | null;
  /** 한 칸씩 땅 사기 모드 — 살 수 있는 바다 칸 하이라이트 */
  highlightTiles?: { x: number; y: number }[];
  /** 하이라이트 종류 — buy 초록 +, delete 빨강 − */
  highlightKind?: 'buy' | 'delete';
  /** 선택한 배치 항목 위 철거 아이콘 — confirm이면 한 번 더 누르면 철거 */
  demolishIcon?: { confirm: boolean; label: string } | null;
  /** Phase 13 — 일꾼 (노드 ↔ 보관함 왕복 채취) */
  workers?: GatherWorker[];
  workerSpeed?: number;
  /** 채취 1회 총 시간 (게임 분) — 진행바 계산용 (옛 값 · 자원별 값이 없을 때만 씀) */
  workerGatherMinutes?: number;
  /** 2027-01-01 — 자원 6종별 채취 시간(게임 분) — 머리 위 게이트가 그 일꾼이 캐는 자원의 강화 레벨을 따른다 */
  workerGatherMinutesByResource?: Partial<Record<ResourceKind6, number>>;
  /** 2027-01-01 — 건설·이동 모드: 섬 타일 위에 격자선(칸 경계)을 보여 준다 */
  buildGrid?: boolean;
  selectedNodeId?: string | null;
  /** Phase 13 — 마케팅 사무실 가게별 홍보 중인 가게 id · 배지 문구 */
  promotedIds?: string[];
  promotedLabel?: string;
  /** Phase 13 — i18n 번역기 (한줄평 말풍선 텍스트) */
  fxLabel?: (key: string) => string;
  /** 2027-01-02 — 일꾼 이동 명령(땅 탭) 클릭 마커 — 누른 자리에 잠깐 퍼졌다 사라진다 (~0.7초) */
  moveMarker?: { x: number; y: number; born: number } | null;
}

let SCENE: SceneData | null = null;
let SCENE_KEY = '';

/* ---------- Phase 12 — 정적 레이어 오프스크린 캐시 (성능) ----------
 * 큰 섬(48×48+)에 건물·손님이 많으면 매 프레임 다시 래스터하던
 *  ① 바다 배경 그라디언트 두 겹(화면 크기만 바뀌면 다시 그림)
 *  ② 물속 그림자 + 섬 바닥(절벽·모래·잔디 체커·돌길·꽃)
 * 을 오프스크린 캔버스에 한 번 그려 두고, 평소 프레임은 비트맵 한 장만 그려 넣는다.
 * ②는 섬 크기·건물·노드(씬)나 카메라·줌·화면 크기가 바뀔 때만 다시 그린다.
 * 그림 순서(물속 그림자→물가 거품→섬 바닥)와 결과는 그대로다.
 */
function makeOffscreen(w: number, h: number): HTMLCanvasElement | OffscreenCanvas | null {
  const pw = Math.max(1, Math.round(w));
  const ph = Math.max(1, Math.round(h));
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(pw, ph);
  return null;
}

let SEA_CACHE: HTMLCanvasElement | OffscreenCanvas | null = null;
let SEA_KEY = '';
let BASE_CACHE: HTMLCanvasElement | OffscreenCanvas | null = null;
let BASE_KEY = '';
let SHALLOW_CACHE: HTMLCanvasElement | OffscreenCanvas | null = null;
let SHALLOW_KEY = '';

/** 수심 그라데이션 월드 경계 — 본섬·자원 섬·남쪽 가장자리 본토 해안이 모두 들어오는 범위 */
const SHALLOW_BOX = { x0: -1700, x1: 780, y0: -980, y1: 1160 };

/**
 * 2027-01-02 — 진짜 바다 수심 그라데이션(얕은 바다 띠) — 해안선 루프를 따라 여러 겹의 부드러운 띠를 그려
 *   해안 얕은 에메랄드/아쿠아 → 터콰이즈 → 깊은 코발트/네이비로 이어지는 물빛을 만든다.
 *   월드 좌표 기준 오프스크린 캔버스(씬이 바뀔 때만 한 번) → 매 프레임은 비트맵 한 장만 그려 가볍다.
 *   (물가 거품 drawShore 보다 아래, 물결선보다 위에 깔린다 — drawSea 에서 그린다)
 */
function shallowLayer(S: SceneData, sceneSig: string): HTMLCanvasElement | OffscreenCanvas | null {
  if (SHALLOW_CACHE && SHALLOW_KEY === sceneSig) return SHALLOW_CACHE;
  const sc = 0.5;
  const c = makeOffscreen((SHALLOW_BOX.x1 - SHALLOW_BOX.x0) * sc, (SHALLOW_BOX.y1 - SHALLOW_BOX.y0) * sc);
  if (!c) return null;
  const g = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g) return null;
  g.setTransform(sc, 0, 0, sc, -SHALLOW_BOX.x0 * sc, -SHALLOW_BOX.y0 * sc);
  g.clearRect(SHALLOW_BOX.x0, SHALLOW_BOX.y0, SHALLOW_BOX.x1 - SHALLOW_BOX.x0, SHALLOW_BOX.y1 - SHALLOW_BOX.y0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const loops = S.rimLoops && S.rimLoops.length > 0 ? S.rimLoops : [S.rim];
  // 바깥(넓고 푸른)에서 안쪽(좁고 밝은 온록빛)으로 — 겹쳐 그려 자연스러운 수심 그라데이션
  const bands: [number, string][] = [
    [280, 'rgba(8, 92, 128, 0.50)'],
    [210, 'rgba(13, 120, 148, 0.56)'],
    [150, 'rgba(20, 152, 164, 0.64)'],
    [100, 'rgba(36, 190, 184, 0.74)'],
    [58, 'rgba(84, 224, 208, 0.82)'],
    [26, 'rgba(162, 246, 230, 0.86)'],
    [9, 'rgba(226, 255, 246, 0.55)'],
  ];
  for (const loop of loops) {
    if (loop.length <= 3) continue;
    g.beginPath();
    g.moveTo(loop[0].x, loop[0].y);
    for (let i = 1; i < loop.length; i += 1) g.lineTo(loop[i].x, loop[i].y);
    g.closePath();
    for (const [wid, col] of bands) {
      g.lineWidth = wid;
      g.strokeStyle = col;
      g.stroke();
    }
  }
  SHALLOW_CACHE = c;
  SHALLOW_KEY = sceneSig;
  return c;
}

/** 바다 배경 그라디언트(정적) — 화면 크기·dpr 이 바뀔 때만 다시 그린다 */
function seaLayer(w: number, h: number, dpr: number): HTMLCanvasElement | OffscreenCanvas | null {
  const key = `${w}x${h}@${dpr}`;
  if (SEA_CACHE && SEA_KEY === key) return SEA_CACHE;
  const c = makeOffscreen(w * dpr, h * dpr);
  if (!c) return null;
  const g2 = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g2) return null;
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 2027-01-02 — 진짜 열대 바다: 먼 바다 깊은 코발트/네이비 → 수평선 쪽은 조금 밝은 터콰이즈 블루
  const g = g2.createLinearGradient(w * 0.1, 0, w * 0.35, h);
  g.addColorStop(0, '#167a9c');
  g.addColorStop(0.32, '#0f6389');
  g.addColorStop(0.66, '#0c4d75');
  g.addColorStop(1, '#093a5e');
  g2.fillStyle = g;
  g2.fillRect(0, 0, w, h);
  // 햇살이 내려앉은 듯한 밝은 물빛
  const rg = g2.createRadialGradient(w * 0.3, h * 0.14, 0, w * 0.3, h * 0.14, Math.max(w, h) * 0.62);
  rg.addColorStop(0, 'rgba(120, 226, 232, 0.22)');
  rg.addColorStop(1, 'rgba(120, 226, 232, 0)');
  g2.fillStyle = rg;
  g2.fillRect(0, 0, w, h);
  SEA_CACHE = c;
  SEA_KEY = key;
  return c;
}

/** 물속 그림자 + 섬 바닥(정적) — 씬·카메라·줌·화면 크기가 바뀔 때만 다시 그린다 */
function baseLayer(S: SceneData, v: IslandViewState, sceneSig: string): HTMLCanvasElement | OffscreenCanvas | null {
  const key = `${sceneSig}|${v.width}x${v.height}@${v.dpr}|${v.camX.toFixed(2)},${v.camY.toFixed(2)},${v.zoom.toFixed(3)}|${v.buildGrid ? 1 : 0}`;
  if (BASE_CACHE && BASE_KEY === key) return BASE_CACHE;
  const c = makeOffscreen(v.width * v.dpr, v.height * v.dpr);
  if (!c) return null;
  const g2 = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g2) return null;
  g2.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  g2.clearRect(0, 0, v.width, v.height);
  g2.translate(v.width / 2, v.height / 2 + v.height * 0.02);
  g2.scale(v.zoom, v.zoom);
  g2.translate(-v.camX, -v.camY);
  g2.fillStyle = 'rgba(5, 52, 82, 0.30)';
  g2.fill(S.shadowPath);
  drawIslandBase(g2 as CanvasRenderingContext2D, S, !!v.buildGrid);
  BASE_CACHE = c;
  BASE_KEY = key;
  return c;
}

/* ---------- 전장의 안개 (2027-01-02) ----------
 * 본섬과 땅으로 이어진 육지 + 둘레 FOG_REVEAL_RADIUS 칸만 밝고, 그 바깥은 블랙.
 * 땅을 사서 이어 나갈수록 밝혀지는 영역이 함께 넓어진다.
 *
 * 2027-01-02 — 사용자 요청 "맵에서 어두운 부분이 너무 각져보이는데 둥글둥그랗게 보여지게":
 *  타일 마름모를 그대로 잘라내지 않고, 밝은 자리의 **둥근 소프트 원(radial gradient)** 들을 겹쳐
 *  안개 마스크를 만든다. 합집합의 테두리가 둥글고 몽글몽글하게 부드러워진다.
 *  마스크는 월드 좌표 기준이라 카메라를 움직여도 다시 만들지 않고(캐시),
 *  화면 쪽 안개 이미지만 카메라·줌이 바뀔 때 마스크를 옮겨 그린다.
 *
 *  지도 가장자리 본토도 늘 보이도록 본토 둘레를 같은 방식으로 비운다.
 */
let FOG_CACHE: HTMLCanvasElement | OffscreenCanvas | null = null;
let FOG_KEY = '';

interface FogMask {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  halfX: number;
  halfY: number;
}
let FOG_MASK: FogMask | null = null;
let FOG_MASK_TILES: IslandGrid['tiles'] | null = null;
let FOG_MASK_BUILDINGS: Building[] | null = null;
let FOG_MASK_DIMS = '';
/** 마스크를 새로 만들 때마다 올린다 — 화면 안개 캐시 키에 들어간다 */
let FOG_MASK_GEN = 0;

/** 셀 해시 0..1 — 안개 테두리 반지름을 조금씩 흔들어 몽글몽글하게 */
function fogHash01(i: number, j: number, salt = 0): number {
  let h = (Math.imul(i + 31, 374761393) ^ Math.imul(j + 17, 668265263) ^ Math.imul(salt + 7, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 안개 마스크에 밝은 원 하나를 판다 — 가운데는 꽉 차고 가장자리는 투명으로 스며든다 */
function fogDisc(
  g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  soft: number,
) {
  if (radius <= 0.5) return;
  const inner = Math.max(0, Math.min(1, 1 - soft / radius));
  const grad = g.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(inner, 'rgba(255,255,255,1)');
  grad.addColorStop(Math.min(1, inner + (1 - inner) * 0.45), 'rgba(255,255,255,0.72)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.fill();
}

/** 월드 좌표 기준 전장의 안개 마스크 (밝은 곳=투명, 흰 원이 파낸 부분) — 타일·건물이 바뀔 때만 다시 만든다 */
function fogMaskLayer(v: IslandViewState): FogMask | null {
  const W = v.island.width;
  const H = v.island.height;
  const dims = `${W}x${H}`;
  if (
    FOG_MASK &&
    FOG_MASK_TILES === v.island.tiles &&
    FOG_MASK_BUILDINGS === v.buildings &&
    FOG_MASK_DIMS === dims
  ) return FOG_MASK;

  // 2027-01-02 — 안개 마스크 캔버스: 80×80 월드 전체(마름모 ±1600·±880) + 남쪽 맵 경계 너머 바다(밝힘)까지 덮는다
  const worldHalfX = ((W + H) / 2) * (TILE_W / 2);
  const worldHalfY = ((W + H) / 2) * (TILE_H / 2);
  const bigWorld = hasMainland(W, H);
  const halfX = bigWorld ? Math.max(worldHalfX + 150 + CLIFF, 2060) : worldHalfX + 150 + CLIFF;
  const halfY = bigWorld ? Math.max(worldHalfY + 150 + CLIFF, 1800) : worldHalfY + 150 + CLIFF;
  const MS = bigWorld ? 0.42 : 0.5; // 월드 px → 마스크 px (½ 해상도면 충분하고 가볍다)
  const c = makeOffscreen(halfX * 2 * MS, halfY * 2 * MS);
  if (!c) return null;
  const g = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g) return null;
  // 월드 좌표 그대로 그리도록 변환 — 점 (x,y) → 마스크 픽셀 ((x+halfX)·MS, (y+halfY)·MS)
  g.setTransform(MS, 0, 0, MS, halfX * MS, halfY * MS);
  g.clearRect(-halfX, -halfY, halfX * 2, halfY * 2);

  // 1) 본섬과 땅으로 이어진 육지 둘레 — 거리(d)가 가까울수록 큰 원으로 파낸다
  const home = homeLand({ island: v.island, buildings: v.buildings });
  for (let j = 0; j < home.height; j += 1) {
    for (let i = 0; i < home.width; i += 1) {
      const d = home.dist[j * home.width + i];
      if (d < 0 || d > FOG_REVEAL_RADIUS) continue;
      const c2 = tileCenter(i, j);
      const base = (FOG_REVEAL_RADIUS - d + 0.55) * TILE_STEP + 16;
      // 가장 바깥 고리일수록 반지름을 크게 흔들어 둥글둥글한 물결 테두리
      const jitter = 0.78 + 0.44 * fogHash01(i, j, 3);
      fogDisc(g, c2.x, c2.y, base * jitter, 16);
    }
  }

  // 2) 지도 가장자리 본토 — 늘 보이는 지형이라 둘레 바다와 남쪽 맵 경계 너머 바다까지 부드럽게 비워 준다
  if (bigWorld) {
    for (const mc of mainlandRevealCells(W, H)) {
      const c2 = tileCenter(mc.x, mc.y);
      const jitter = 0.86 + 0.26 * fogHash01(mc.x, mc.y, 11);
      fogDisc(g, c2.x, c2.y, mc.rad * jitter, mc.soft);
    }
  }

  // 3) 항구(부두)가 있을 때만 — 본토 선착장 ↔ 부두 앞 접안 자리 사이 여객선 항로 물길을 부드럽게 밝힌다.
  //    (부두가 없으면 배도 항로도 없다 — 안개는 본토와 본섬 두 덩어리 뿐)
  const dock = v.buildings.find((b) => b.kind === 'dock');
  const berth = dock && hasMainland(W, H) ? mainlandBerth(W, H) : null;
  if (dock && berth) {
    const anchors = dockAnchors(v.island, v.buildings);
    const from = berth;
    const to = anchors.boatDock;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const N = Math.max(6, Math.ceil(d * 1.7)); // 0.6칸 간격으로 소프트 원을 이어 항로를 만든다
    for (let k = 0; k <= N; k += 1) {
      const kk = k / N;
      // boatVisualPos 와 같은 살짝 휘는 항로 곡선
      const bend = Math.sin(Math.PI * kk) * Math.min(1.6, d * 0.12);
      const gx = from.x + dx * kk + (-dy / d) * bend;
      const gy = from.y + dy * kk + (dx / d) * bend;
      const c2 = iso(gx, gy);
      const jitter = 0.84 + 0.3 * fogHash01(Math.round(gx * 4), Math.round(gy * 4), 17);
      fogDisc(g, c2.x, c2.y, (2.05 * TILE_STEP + 12) * jitter, 20);
    }
  }

  // 4) 이어지지 않은 자원 섬 — 남쪽 바다·본토 둘레 밝힘이 숨은 자원 섬까지 번지지 않도록 안개를 다시 덮는다
  if (bigWorld) {
    const home2 = homeLand({ island: v.island, buildings: v.buildings });
    for (const def of OUTER_ISLANDS) {
      let connected = false;
      for (let dy = 0; dy < def.h && !connected; dy += 1) {
        for (let dx = 0; dx < def.w; dx += 1) {
          if (home2.isHome(def.x + dx, def.y + dy)) {
            connected = true;
            break;
          }
        }
      }
      if (connected) continue;
      const pTop = iso(def.x, def.y);
      const pRight = iso(def.x + def.w, def.y);
      const pLeft = iso(def.x, def.y + def.h);
      const pBottom = iso(def.x + def.w, def.y + def.h);
      const cx = (pTop.x + pRight.x + pLeft.x + pBottom.x) / 4;
      const cy = (pTop.y + pRight.y + pLeft.y + pBottom.y) / 4;
      const rx = Math.max(Math.abs(pRight.x - pTop.x), Math.abs(pLeft.x - pBottom.x)) / 2 + 40;
      const ry = Math.max(Math.abs(pBottom.y - pTop.y), Math.abs(pRight.y - pLeft.y)) / 2 + 30;
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.translate(cx, cy);
      g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, rx * 0.72, 0, 0, rx);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  FOG_MASK = { canvas: c, halfX, halfY };
  FOG_MASK_TILES = v.island.tiles;
  FOG_MASK_BUILDINGS = v.buildings;
  FOG_MASK_DIMS = dims;
  FOG_MASK_GEN += 1;
  return FOG_MASK;
}

function fogLayer(v: IslandViewState, sceneSig: string): HTMLCanvasElement | OffscreenCanvas | null {
  void sceneSig;
  const mask = fogMaskLayer(v);
  if (!mask) return null;
  const key = `${v.width}x${v.height}@${v.dpr}|${v.camX.toFixed(2)},${v.camY.toFixed(2)},${v.zoom.toFixed(3)}|${FOG_MASK_GEN}`;
  if (FOG_CACHE && FOG_KEY === key) return FOG_CACHE;
  const c = makeOffscreen(v.width * v.dpr, v.height * v.dpr);
  if (!c) return null;
  const g2 = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g2) return null;
  g2.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  g2.clearRect(0, 0, v.width, v.height);
  g2.fillStyle = '#000000';
  g2.fillRect(0, 0, v.width, v.height);
  // 밝혀진 영역(마스크의 흰 원)을 구멍 뚫듯 지운다 (destination-out)
  g2.save();
  g2.translate(v.width / 2, v.height / 2 + v.height * 0.02);
  g2.scale(v.zoom, v.zoom);
  g2.translate(-v.camX, -v.camY);
  g2.globalCompositeOperation = 'destination-out';
  g2.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in g2) g2.imageSmoothingQuality = 'high';
  g2.drawImage(mask.canvas as CanvasImageSource, -mask.halfX, -mask.halfY, mask.halfX * 2, mask.halfY * 2);
  g2.restore();
  FOG_CACHE = c;
  FOG_KEY = key;
  return c;
}

/** Phase 12 — 씬 키 단축 판정: 상태 배열이 그대로면(참조 동일) 문자열을 다시 만들지 않는다 */
let LAST_ISLAND: IslandGrid | null = null;
let LAST_BUILDINGS: Building[] | null = null;
let LAST_NODES: ResourceNode[] | null = null;
let LAST_RASTER_DAY = -1;
let LAST_DOCK_LV = -1;

/**
 * 씬 캐시 키 — 노드 `remaining`(잔량)을 포함한다. 잔량이 빠지면 일꾼이 캐서 노드 배열이 새로
 * 만들어져도 키가 그대로라 씬(`SCENE`)을 다시 만들지 않고, 맵 위 자원 배지의 숫자가 100 에
 * 머문다 (2027-01-01 수정: "자원을 캐면 현재 자원의 숫자가 깍여야 해").
 */
export function sceneKey(v: IslandViewState): string {
  const tilesSig = v.island.tiles.map((row) => row.map((t) => t[0]).join('')).join('/');
  const bSig = v.buildings
    .map((b) => `${b.id}:${b.kind}:${b.x},${b.y},${b.w},${b.h}:${b.name}`)
    .join('|');
  const nSig = v.nodes.map((n) => `${n.id}:${n.kind}:${n.x},${n.y}:${n.readyOnDay}:${n.remaining ?? NODE_CAPACITY}`).join('|');
  return `${v.island.width}x${v.island.height}@${v.island.originX ?? 0},${v.island.originY ?? 0}:${v.rasterDay}:${v.dockUpgradeLv ?? 1}:${tilesSig}:${bSig}:${nSig}`;
}

export function getScene(): SceneData {
  if (!SCENE) SCENE = buildScene({ width: 12, height: 12, tiles: [] } as unknown as IslandGrid, [], []);
  return SCENE;
}

/* ---------- 바다 물결 데이터 (시드 고정) ---------- */

interface Wave {
  u: number;
  v: number;
  len: number;
  amp: number;
  speed: number;
  phase: number;
  alpha: number;
  thick: number;
}

const WAVES: Wave[] = (() => {
  const r = mulberry32(9191);
  const out: Wave[] = [];
  for (let i = 0; i < 78; i += 1) {
    out.push({
      u: r(),
      v: r(),
      len: 9 + r() * 16,
      amp: 1.1 + r() * 2.2,
      speed: 2.5 + r() * 7,
      phase: r() * TAU,
      alpha: 0.13 + r() * 0.28,
      thick: 1.1 + r() * 0.9,
    });
  }
  return out;
})();

const SPARKS = (() => {
  const r = mulberry32(555);
  return Array.from({ length: 26 }, () => ({ u: r(), v: r(), phase: r() * TAU, size: 0.8 + r() * 1.1 }));
})();
const SWELLS = (() => {
  const r = mulberry32(4242);
  return Array.from({ length: 14 }, () => ({
    u: r(),
    v: r(),
    len: 70 + r() * 120,
    amp: 3 + r() * 5,
    speed: 3 + r() * 6,
    phase: r() * TAU,
    alpha: 0.05 + r() * 0.07,
    thick: 2.4 + r() * 3.2,
  }));
})();

/* ---------- 공통 그리기 도우미 ---------- */

function ellipseFill(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function groundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a = 0.2) {
  ellipseFill(ctx, x, y, rx, ry, `rgba(20, 68, 52, ${a})`);
}

/**
 * 2027-01-02 — 등각 발자국(boxCorners)에 맞춘 자연스러운 그림자 (사용자 지시 "자연스러운 그림자로 바꿔").
 * 동그란 타원 대신 건물·벤치의 등각 발자국 모양을 그대로 따라가고, 바깥으로 한 결 번지게 깐다.
 */
function isoBoxShadow(
  ctx: CanvasRenderingContext2D,
  c: { bt: { x: number; y: number }; right: { x: number; y: number }; left: { x: number; y: number }; top: { x: number; y: number } },
  alpha = 0.2,
  dx = 1.2,
  dy = 1.2,
  grow = 0.16,
) {
  const pts = [c.left, c.top, c.right, c.bt];
  const cx = (c.left.x + c.top.x + c.right.x + c.bt.x) / 4;
  const cy = (c.left.y + c.top.y + c.right.y + c.bt.y) / 4;
  const poly = (k: number, a: number) => {
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const px = cx + (pt.x - cx) * k + dx;
      const py = cy + (pt.y - cy) * k + dy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = `rgba(20, 68, 52, ${a})`;
    ctx.fill();
  };
  poly(1 + grow, alpha * 0.45);
  poly(1, alpha);
}

function rrPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/* ---------- 렌더 진입점 ---------- */

export function renderIsland(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  setGridSize(v.island.width, v.island.height);
  // Phase 12 — 상태 배열이 그대로면(참조 동일) 씬 키 문자열을 다시 만들지 않는다
  if (!SCENE || v.island !== LAST_ISLAND || v.buildings !== LAST_BUILDINGS || v.nodes !== LAST_NODES || v.rasterDay !== LAST_RASTER_DAY || (v.dockUpgradeLv ?? 1) !== LAST_DOCK_LV) {
    const key = sceneKey(v);
    if (!SCENE || key !== SCENE_KEY) {
      SCENE = buildScene(v.island, v.buildings, v.nodes, v.rasterDay);
      SCENE_KEY = key;
    }
    LAST_ISLAND = v.island;
    LAST_BUILDINGS = v.buildings;
    LAST_NODES = v.nodes;
    LAST_RASTER_DAY = v.rasterDay;
    LAST_DOCK_LV = v.dockUpgradeLv ?? 1;
  }
  const S = SCENE;
  const { width: w, height: h, dpr } = v;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  drawSea(ctx, S, v, SCENE_KEY);

  // 물가 거품(움직임) — 섬 바닥보다 먼저 그려 바닥이 거품 안쪽을 덮게 한다 (원래 순서 그대로)
  ctx.save();
  ctx.translate(w / 2, h / 2 + h * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);
  drawShore(ctx, S, v);
  ctx.restore();

  // 물속 그림자 + 섬 바닥 — Phase 12 정적 레이어 캐시 비트맵 (같은 그림) → 선택 강조 → 오브젝트(앞뒤 정렬) → 고스트
  const baseImg = baseLayer(S, v, SCENE_KEY);
  if (baseImg) {
    ctx.drawImage(baseImg as CanvasImageSource, 0, 0, w, h);
  } else {
    ctx.save();
    ctx.translate(w / 2, h / 2 + h * 0.02);
    ctx.scale(v.zoom, v.zoom);
    ctx.translate(-v.camX, -v.camY);
    ctx.fillStyle = 'rgba(5, 52, 82, 0.30)';
    ctx.fill(S.shadowPath);
    drawIslandBase(ctx, S, !!v.buildGrid);
    ctx.restore();
  }

  // 카메라 — 월드 좌표계로 전환
  ctx.save();
  ctx.translate(w / 2, h / 2 + h * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);

  drawSelection(ctx, v);
  // 2027-01-01 — 건설·이동 모드: 칸 경계 격자선 (바닥 위 · 건물과 고스트 아래)
  drawBuildGrid(ctx, v);
  drawProps(ctx, S, v);

  ctx.restore();

  // 전장의 안개 — 이어지지 않은 영역은 블랙으로 가린다 (하이라이트·고스트는 안개 위에)
  // 2027-01-02 설정 '맵 전체 밝히기' ON 이면 안개 레이어를 건너뛰고 전체 맵을 보여 준다
  const fogImg = v.revealMap ? null : fogLayer(v, SCENE_KEY);
  if (fogImg) ctx.drawImage(fogImg as CanvasImageSource, 0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2 + h * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);
  drawLandHighlights(ctx, v);
  drawGhost(ctx, v);
  ctx.restore();

  // 조명: 시간대 오버레이 + 따뜻한 글로우
  drawLighting(ctx, S, v);

  // Phase 9 — 계절 색감·낙엽·벚꽃·눈·비·바람·무지개 연출
  drawSeasonWeather(ctx, v);

  // 2027-01-03 (v2.1.119) — 부두 외형 단계 변신 연출 (하얀 연기 펑 + 금빛/하얀 반짝이 · ~1.2초)
  if (v.dockEvolveFx) {
    ctx.save();
    ctx.translate(w / 2, h / 2 + h * 0.02);
    ctx.scale(v.zoom, v.zoom);
    ctx.translate(-v.camX, -v.camY);
    drawDockEvolve(ctx, S, v);
    ctx.restore();
  }

  // Phase 11 — 저녁·심야·새벽 반딧불이 & 가끔 흐르는 유성 (움직임 줄이기면 ambientTime 이 멈춰 정지한다)
  drawNightAmbientFx(ctx, v);

  // 2027-01-02 사용자 요청 "건물마다 가게이름 텍스트 안넣어도 돼" · "저장고를 저장고라고 텍스트가 없어도 돼":
  //  맵 위 건물 이름표(명패)를 그리지 않는다 (이름은 건물 탭 시 여는 시트 헤더에만). 철거 말풍선만 그린다
  drawDemolishIcon(ctx, v);

  // Phase 9 — 특별 손님 왕관/카메라 배지 · 터치 이벤트 (조명 위에 또렷하게)
  drawSpecialBadges(ctx, S, v);
  drawCookingPills(ctx, S, v);
  if (v.touchEvents.length > 0) drawTouchEvents(ctx, S, v);

  // Phase 6 — 반응 말풍선 · 코인 팝업은 조명 위에 또렷하게 그린다
  if (v.simFx.length > 0) drawSimFx(ctx, v);

  // Phase 7 — 건설 망치질·먼지 파편
  if (v.buildFx) drawBuildFx(ctx, v);

  // 2027-01-02 — 일꾼 이동 명령 클릭 마커 (0.7초 퍼졌다 사라짐)
  if (v.moveMarker) drawMoveMarker(ctx, v);
}

/** 일꾼 이동 명령 — 탭한 좌표에 잠깐 나타나는 클릭 마커 (퍼지는 원형 링 + 아래 화살표) */
function drawDockEvolve(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState) {
  const fx = v.dockEvolveFx;
  if (!fx) return;
  const dur = v.reduceMotion ? 520 : 1200;
  const age = performance.now() - fx.born;
  if (age < 0 || age >= dur) return;
  const k = Math.max(0, Math.min(1, age / dur));
  const ease = 1 - Math.pow(1 - k, 2.4);
  const fade = Math.max(0, 1 - k);
  const dock = S.props.find((pr) => pr.kind === 'dock');
  if (!dock) return;
  const cx = dock.x;
  const cy = dock.y - 12;
  // ① 퍼지는 하얀 연기 뭉게 — 도크 위/주변이 뽁 하고 부푼다
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const puffCount = 9;
  for (let i = 0; i < puffCount; i += 1) {
    const ang = (i / puffCount) * TAU + 0.5;
    const spread = 6 + ease * (20 + (i % 3) * 7);
    const px = cx + Math.cos(ang) * spread * 1.35;
    const py = cy + Math.sin(ang) * spread * 0.7 - ease * (8 + (i % 2) * 6);
    const r = (8 + (i % 4) * 2.5) * (0.55 + ease * 1.05);
    const a = Math.pow(fade, 1.15) * 0.92;
    const g = ctx.createRadialGradient(px, py - r * 0.25, r * 0.1, px, py, r);
    g.addColorStop(0, `rgba(255,255,255,${(a * 0.95).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(246,248,252,${(a * 0.72).toFixed(3)})`);
    g.addColorStop(1, 'rgba(232,238,248,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
  // 가운데 뽁 터지는 큰 연기
  if (k < 0.55) {
    const r0 = 10 + ease * 26;
    const a0 = Math.min(1, (1 - k / 0.55) * 0.95);
    const g0 = ctx.createRadialGradient(cx, cy - 4, r0 * 0.1, cx, cy - 4, r0);
    g0.addColorStop(0, `rgba(255,255,255,${a0.toFixed(3)})`);
    g0.addColorStop(0.6, `rgba(244,248,255,${(a0 * 0.6).toFixed(3)})`);
    g0.addColorStop(1, 'rgba(240,245,255,0)');
    ctx.fillStyle = g0;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, r0, 0, TAU);
    ctx.fill();
  }
  // ② 반짝이는 금빛/하얀 별 스파클 — 바깥으로 퍼지며 반짝
  const starColors = ['#fff7c2', '#ffd966', '#ffffff', '#ffe9a0'];
  for (let i = 0; i < 14; i += 1) {
    const ang = (i / 14) * TAU + k * 1.4 + (i % 3) * 0.4;
    const rad = 8 + ease * (18 + (i % 4) * 8);
    const sx = cx + Math.cos(ang) * rad * 1.3;
    const sy = cy + Math.sin(ang) * rad * 0.68 - ease * (6 + (i % 3) * 5);
    const tw = 0.55 + 0.45 * Math.sin(k * Math.PI * (3 + (i % 3)) + i);
    const size = (2.6 + (i % 3) * 1.5) * (0.7 + Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.9);
    const a = Math.max(0, Math.sin(Math.min(1, k * 1.08) * Math.PI)) * tw;
    if (a <= 0.02) continue;
    drawSparkleStar(ctx, sx, sy, size, starColors[i % starColors.length], a);
  }
  // ③ 퍼지는 빛 링 — 변신 순간의 반짝
  if (k < 0.7) {
    const rr = 10 + ease * 42;
    const ra = (1 - k / 0.7) * 0.65;
    ctx.strokeStyle = `rgba(255,236,160,${ra.toFixed(3)})`;
    ctx.lineWidth = 2.2 - k * 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, rr * 1.15, rr * 0.6, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** 반짝이 별(4갈래) — 금빛/하얀 스파클 */
function drawSparkleStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.32;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = alpha * 0.5;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawMoveMarker(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  const m = v.moveMarker;
  if (!m) return;
  const dur = 720;
  const age = v.reduceMotion ? dur * 0.35 : performance.now() - m.born;
  if (age < 0 || age >= dur) return;
  const k = Math.max(0, Math.min(1, age / dur));
  const ease = 1 - Math.pow(1 - k, 2.2);
  const alpha = k < 0.14 ? k / 0.14 : Math.max(0, 1 - (k - 0.14) / 0.86);
  const { width: w, height: h, dpr } = v;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(w / 2, h / 2 + h * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);
  const c = tileCenter(m.x, m.y);
  // 2027-01-02 — 화면이 작게 보이는 기본 줌에서도 마커가 또렷하게 보이도록
  // 링 굵기·최소 반지름을 화면 기준(px)으로 잡는다 (확대하면 예전 크기 그대로).
  const inv = 1 / Math.max(0.22, v.zoom);
  // 퍼져 나가는 원형 링 (아이소 타원) 2겹 — 바깥 링은 늦게 따라온다
  const rx = Math.max(5 + ease * (TILE_W / 2 - 2), (7.5 + ease * 7.5) * inv);
  // 어두운 받침 링 — 잔디·모래 위에서도 초록 링이 뜨게
  ctx.strokeStyle = `rgba(12, 60, 34, ${(alpha * 0.4).toFixed(3)})`;
  ctx.lineWidth = Math.max(4.4, 4.2 * inv);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, rx * (TILE_H / TILE_W), 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = `rgba(46, 204, 113, ${(alpha * 0.95).toFixed(3)})`;
  ctx.lineWidth = Math.max(2.4, 2.2 * inv);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, rx * (TILE_H / TILE_W), 0, 0, TAU);
  ctx.stroke();
  const k2 = Math.max(0, k - 0.16) / 0.84;
  const e2 = 1 - Math.pow(1 - k2, 2.2);
  const rx2 = Math.max(4 + e2 * (TILE_W / 3.4), (4.5 + e2 * 5.5) * inv);
  ctx.strokeStyle = `rgba(120, 235, 170, ${(alpha * 0.55).toFixed(3)})`;
  ctx.lineWidth = Math.max(1.8, 1.5 * inv);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx2, rx2 * (TILE_H / TILE_W), 0, 0, TAU);
  ctx.stroke();
  // 가운데 점
  const dotR = Math.max(4.2, 2.6 * inv);
  ctx.fillStyle = `rgba(46, 204, 113, ${(alpha * 0.95).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, dotR, dotR * 0.55, 0, 0, TAU);
  ctx.fill();
  // 위에서 아래로 톡 내려오는 화살표 머리
  const py = c.y - Math.max(18, 15 * inv) - (1 - ease) * 9 * Math.max(1, 0.7 * inv);
  const as = Math.max(1, 0.8 * inv);
  ctx.fillStyle = `rgba(46, 204, 113, ${alpha.toFixed(3)})`;
  ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
  ctx.lineWidth = Math.max(1.2, 1.1 * inv);
  ctx.beginPath();
  ctx.moveTo(c.x, py + 6 * as);
  ctx.lineTo(c.x - 6.5 * as, py - 4.5 * as);
  ctx.lineTo(c.x + 6.5 * as, py - 4.5 * as);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* ---------- Phase 7 — 선택 강조 · 고스트 미리보기 · 건설 연출 ---------- */

function drawTileOutline(ctx: CanvasRenderingContext2D, tx: number, ty: number, fill: string, stroke: string, lineWidth = 1.6) {
  const c = tileCenter(tx, ty);
  const hw = TILE_W / 2 - 1.6;
  const hh = TILE_H / 2 - 1.1;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - hh);
  ctx.lineTo(c.x + hw, c.y);
  ctx.lineTo(c.x, c.y + hh);
  ctx.lineTo(c.x - hw, c.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawSelection(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  if (!v.selectedId) return;
  const b = v.buildings.find((item) => item.id === v.selectedId);
  if (!b) return;
  for (let j = 0; j < b.h; j += 1) {
    for (let i = 0; i < b.w; i += 1) {
      drawTileOutline(ctx, b.x + i, b.y + j, 'rgba(255, 214, 84, 0.26)', 'rgba(255, 252, 220, 0.95)', 1.8);
    }
  }
}

/** 선택 말풍선 배치 — 이름표와 철거 말풍선이 겹치지 않게 화면 좌표로 쌓는다.
 *  예전엔 이름표는 월드 좌표(줌 따라 크기 변함), 철거 아이콘은 화면 고정이라
 *  줌에 따라 서로 겹치거나 멀어져 이상하게 보였다. */
export interface DemolishBubbleRect { x: number; y: number; w: number; h: number; tailX: number; flipped: boolean }

function demolishBubbleWidth(confirm: boolean, label: string): number {
  if (!confirm) return 46;
  let textW = 0;
  for (const ch of label) textW += ch.charCodeAt(0) > 0x1100 ? 13 : 7.5;
  return Math.max(118, Math.ceil(textW) + 52);
}

/** 건물 중심의 화면 좌표와 말풍선이 붙을 지붕 위 지점 */
function buildingScreenAnchor(b: Building, camX: number, camY: number, zoom: number, width: number, height: number) {
  const c = tileCenter(b.x + (b.w - 1) / 2, b.y + (b.h - 1) / 2);
  const cx = width / 2 + (c.x - camX) * zoom;
  const cy = height / 2 + height * 0.02 + (c.y - camY) * zoom;
  const roofY = cy - Math.max(30, (44 + b.h * 9) * zoom);
  return { cx, cy, roofY };
}

/** 철거 말풍선 사각형(화면 좌표) — 그리기와 캔버스 탭 판정이 같은 계산을 쓴다.
 *  화면 가장자리·상단 HUD에 잘리지 않게 안쪽으로 붙이고, 위 공간이 없으면 건물 아래로 뒤집는다. */
export function demolishBubbleRect(
  b: Building, camX: number, camY: number, zoom: number, width: number, height: number,
  confirm: boolean, label: string,
): DemolishBubbleRect {
  const { cx, cy, roofY } = buildingScreenAnchor(b, camX, camY, zoom, width, height);
  const w = demolishBubbleWidth(confirm, label);
  const h = 44;
  // 이름표(높이 24) 위에 철거 말풍선 — 간격 8
  let centerY = roofY - 14 - 8 - h / 2;
  let flipped = false;
  if (centerY - h / 2 < 92) {
    flipped = true;
    centerY = cy + Math.max(26, (30 + b.h * 7) * zoom) + 14 + 8 + h / 2;
  }
  const x = clamp(cx, w / 2 + 6, Math.max(w / 2 + 6, width - w / 2 - 6));
  const y = clamp(centerY, 92 + h / 2, Math.max(92 + h / 2, height - 120));
  return { x, y, w, h, tailX: clamp(cx, x - w / 2 + 16, x + w / 2 - 16), flipped };
}

/** 선택한 배치 항목 위에 뜨는 철거 말풍선 — 둥근 말풍선 + 건물 쪽 꼬리, 화면 고정 크기 */
function drawDemolishIcon(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  if (!v.demolishIcon || !v.selectedId) return;
  const b = v.buildings.find((item) => item.id === v.selectedId);
  if (!b) return;
  const confirm = v.demolishIcon.confirm;
  const label = confirm ? v.demolishIcon.label : '';
  const r = demolishBubbleRect(b, v.camX, v.camY, v.zoom, v.width, v.height, confirm, label);
  const x = r.x - r.w / 2;
  const y = r.y - r.h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(90, 20, 10, 0.32)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  // 꼬리 — 건물(이름표) 쪽을 가리킨다
  ctx.fillStyle = confirm ? '#dc2626' : '#e2483a';
  ctx.beginPath();
  if (r.flipped) {
    ctx.moveTo(r.tailX - 8, y + 2); ctx.lineTo(r.tailX + 8, y + 2); ctx.lineTo(r.tailX, y - 9);
  } else {
    ctx.moveTo(r.tailX - 8, y + r.h - 2); ctx.lineTo(r.tailX + 8, y + r.h - 2); ctx.lineTo(r.tailX, y + r.h + 9);
  }
  ctx.closePath();
  ctx.fill();
  rrPath(ctx, x, y, r.w, r.h, 15);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255, 248, 235, 0.95)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 철거 아이콘 — 해체 망치 (v2.1.87: 기존 휴지통 모양에서 교체, 버튼·제거 모드와 같은 글리프)
  const ix = confirm ? x + 23 : r.x;
  if (typeof Path2D !== 'undefined') {
    const glyph = new Path2D();
    for (const d of DEMOLISH_GLYPH_PATHS) glyph.addPath(new Path2D(d));
    ctx.save();
    ctx.translate(ix - 12, r.y - 12);
    ctx.scale(1, 1);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.15;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(glyph);
    ctx.restore();
  }
  if (confirm) {
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 40, r.y + 0.5);
  }
  ctx.restore();
}

function drawLandHighlights(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  if (!v.highlightTiles?.length) return;
  const pulse = 0.5 + 0.5 * Math.sin(v.time * 3.2);
  const del = v.highlightKind === 'delete';
  for (const t of v.highlightTiles) {
    drawTileOutline(
      ctx, t.x, t.y,
      del ? `rgba(248, 113, 113, ${0.28 + pulse * 0.18})` : `rgba(120, 230, 170, ${0.22 + pulse * 0.16})`,
      del ? 'rgba(255, 220, 220, 0.9)' : 'rgba(220, 255, 235, 0.85)',
      1.4,
    );
    const c = tileCenter(t.x, t.y);
    ctx.save();
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(del ? '−' : '+', c.x, c.y + 0.5);
    ctx.restore();
  }
}

function drawGhost(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  const g = v.ghost;
  if (!g) return;
  const fill = g.valid ? 'rgba(52, 199, 123, 0.46)' : 'rgba(239, 68, 68, 0.46)';
  const stroke = g.valid ? 'rgba(232, 255, 242, 0.96)' : 'rgba(255, 228, 228, 0.96)';
  const pulse = 0.5 + 0.5 * Math.sin(v.time * 5.2);
  for (let j = 0; j < g.h; j += 1) {
    for (let i = 0; i < g.w; i += 1) {
      drawTileOutline(ctx, g.x + i, g.y + j, fill, stroke, 1.7 + pulse * 0.5);
    }
  }
}

/**
 * 2027-01-01 — 건설·이동 모드에서 섬의 땅 타일(잔디·돌길) 위에 칸 경계 격자선을 그린다.
 * "건물 지을때 칸을 보여주고" — 선명하지만 은은하게: 밝은 선 + 살짝 어두운 그림자 선을 겹쳐
 * 낮·밤 어느 조명에서도 칸이 읽히고, 선 굵기는 화면에서 1px 정도로 일정하다.
 */
function drawBuildGrid(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  if (!v.buildGrid) return;
  const { island } = v;
  const lw = Math.max(0.55, 1 / Math.max(0.05, v.zoom));
  const hw = TILE_W / 2 - 0.4;
  const hh = TILE_H / 2 - 0.25;
  const home = homeLand({ island, buildings: v.buildings });
  ctx.save();
  ctx.lineJoin = 'round';
  for (let j = 0; j < island.height; j += 1) {
    for (let i = 0; i < island.width; i += 1) {
      if (!home.isHome(i, j)) continue;
      const c = tileCenter(i, j);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - hh);
      ctx.lineTo(c.x + hw, c.y);
      ctx.lineTo(c.x, c.y + hh);
      ctx.lineTo(c.x - hw, c.y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(28, 52, 44, 0.26)';
      ctx.lineWidth = lw * 1.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 253, 232, 0.62)';
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export interface GhostActionAnchor {
  /** 버튼 묶음의 가로 중심 (화면 px) */
  x: number;
  /** 버튼 묶음의 아랫변 (화면 px) — CSS translate(-50%, -100%) 로 고스트 위에 붙인다 */
  y: number;
  /** 위가 아니라 건물 아래(발치)에 뒤집어 붙였는지 */
  flipped: boolean;
}

/**
 * 2027-01-01 — 탭해 고정한 고스트 건물 "바로 위"에 뜨는 [✓ 확정] [✕ 취소] 버튼의 앵커.
 * 고스트가 차지하는 타일 묶음의 맨 위 꼭짓점 바로 위에 붙여 "이 건물 위"라는 느낌을 살린다.
 * 화면 밖·상단 HUD·하단 도크에 가리지 않도록 안쪽으로 클램프하고, 위 공간이 없으면 건물 아래로 뒤집는다.
 */
export function ghostActionAnchor(
  g: { x: number; y: number; w: number; h: number },
  camX: number, camY: number, zoom: number, width: number, height: number,
): GhostActionAnchor {
  const BAR_W = 168;
  const BAR_H = 34;
  const mid = tileCenter(g.x + (g.w - 1) / 2, g.y + (g.h - 1) / 2);
  const topTile = tileCenter(g.x, g.y);
  const botTile = tileCenter(g.x + g.w - 1, g.y + g.h - 1);
  const originY = height / 2 + height * 0.02;
  const cx = width / 2 + (mid.x - camX) * zoom;
  const topY = originY + (topTile.y - TILE_H / 2 - camY) * zoom;
  const botY = originY + (botTile.y + TILE_H / 2 - camY) * zoom;
  const x = clamp(cx, BAR_W / 2 + 8, Math.max(BAR_W / 2 + 8, width - BAR_W / 2 - 8));
  let flipped = false;
  let y = topY - 6;
  if (y - BAR_H < 96) {
    flipped = true;
    y = botY + 8 + BAR_H;
  }
  y = clamp(y, 96 + BAR_H, Math.max(96 + BAR_H, height - 96));
  return { x: Math.round(x), y: Math.round(y), flipped };
}

function drawBuildFx(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  const f = v.buildFx;
  if (!f) return;
  const k = clamp(f.progress, 0, 1);
  const center = iso(f.x + f.w / 2, f.y + f.h / 2);
  ctx.save();
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  ctx.translate(v.width / 2, v.height / 2 + v.height * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);

  // 먼지·나무 파편
  const rng = mulberry32((Math.imul(f.id, 2654435761) >>> 0) || 1);
  for (let i = 0; i < 11; i += 1) {
    const ang = (i / 11) * TAU + rng() * 0.55;
    const dist = 7 + k * 28 + rng() * 6;
    const px = center.x + Math.cos(ang) * dist;
    const py = center.y - 3 - Math.sin(ang) * dist * 0.55 - k * 9;
    const r = (2.8 + rng() * 2.2) * (1 - k * 0.55);
    ctx.globalAlpha = Math.max(0, 1 - k) * 0.88;
    ctx.fillStyle = i % 3 === 0 ? '#f4e5bb' : i % 3 === 1 ? '#d9c7a0' : '#ffd98a';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }

  if (f.mode === 'demolish') {
    // 와장창 — 잔해 조각이 튀어 중력으로 떨어지고, 먼지구름이 퍼지며, 잔해 더미가 남았다 사라진다
    const rng2 = mulberry32((Math.imul(f.id, 2246822519) >>> 0) || 7);
    const spread = Math.max(f.w, f.h) * 16;
    for (let i = 0; i < 26; i += 1) {
      const ang = rng2() * TAU;
      const speed = 14 + rng2() * (22 + spread);
      const delay = rng2() * 0.18;
      const tt = clamp((k - delay) / 0.75, 0, 1);
      if (tt <= 0) continue;
      const px = center.x + Math.cos(ang) * speed * tt;
      const py = center.y - 14 - Math.sin(tt * Math.PI) * (16 + rng2() * 22) + tt * tt * 26;
      const size = 2.5 + rng2() * 5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + tt * (3 + rng2() * 5));
      ctx.globalAlpha = Math.max(0, 1 - k * 0.9) * 0.95;
      ctx.fillStyle = ['#b08968', '#8d6e63', '#d7ccc8', '#a1887f', '#c9a227'][i % 5];
      ctx.fillRect(-size / 2, -size / 3, size, size * 0.66);
      ctx.restore();
    }
    // 먼지구름
    for (let i = 0; i < 9; i += 1) {
      const a2 = (i / 9) * TAU + rng2() * 0.6;
      const dist = 6 + k * (26 + spread * 0.7);
      const px = center.x + Math.cos(a2) * dist;
      const py = center.y - 2 - k * 10 + Math.sin(a2) * dist * 0.35;
      const r = 7 + k * 17 + rng2() * 5;
      ctx.globalAlpha = Math.max(0, 0.5 - k * 0.5);
      ctx.fillStyle = '#e8dcc8';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    }
    // 잔해 더미
    const pile = clamp((k - 0.35) / 0.3, 0, 1);
    if (pile > 0) {
      ctx.globalAlpha = Math.max(0, 1 - clamp((k - 0.8) / 0.2, 0, 1)) * 0.9;
      for (let i = 0; i < 12; i += 1) {
        const ox = (rng2() - 0.5) * (26 + spread * 1.6) * pile;
        const oy = (rng2() - 0.5) * 12 * pile;
        const size = 3 + rng2() * 5;
        ctx.fillStyle = ['#a1887f', '#8d6e63', '#bcaaa4'][i % 3];
        ctx.beginPath();
        ctx.ellipse(center.x + ox, center.y + 3 + oy, size, size * 0.55, rng2(), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // 망치질 — 위에서 톡톡 내려치는 망치
  ctx.globalAlpha = Math.max(0, 1 - k * 0.85);
  const swing = Math.sin(k * Math.PI * 3) * 0.5 * (1 - k * 0.35);
  ctx.save();
  ctx.translate(center.x + 12, center.y - 26 - Math.sin(k * Math.PI) * 6);
  ctx.rotate(-0.55 + swing);
  ctx.fillStyle = '#8f5e33';
  rrPath(ctx, -2, -14, 4, 17, 1.5);
  ctx.fill();
  ctx.fillStyle = '#6c757d';
  rrPath(ctx, -7.5, -21, 15, 7.5, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  rrPath(ctx, -6.4, -20, 12.8, 2.2, 1);
  ctx.fill();
  ctx.restore();

  // 퍼지는 고리
  ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
  ctx.strokeStyle = 'rgba(255, 245, 210, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, 8 + k * 28, (8 + k * 28) * 0.55, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/* ---------- 바다 ---------- */

function drawSea(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState, sceneSig: string) {
  const { width: w, height: h, time: t, dpr } = v;
  const seaBg = seaLayer(w, h, dpr);
  if (seaBg) {
    // Phase 12 — 정적 바다 배경은 캐시 비트맵 한 장으로 (깊은 코발트 그라디언트)
    ctx.drawImage(seaBg as CanvasImageSource, 0, 0, w, h);
  } else {
    const g = ctx.createLinearGradient(w * 0.1, 0, w * 0.35, h);
    g.addColorStop(0, '#167a9c');
    g.addColorStop(0.32, '#0f6389');
    g.addColorStop(0.66, '#0c4d75');
    g.addColorStop(1, '#093a5e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rg = ctx.createRadialGradient(w * 0.3, h * 0.14, 0, w * 0.3, h * 0.14, Math.max(w, h) * 0.62);
    rg.addColorStop(0, 'rgba(120, 226, 232, 0.22)');
    rg.addColorStop(1, 'rgba(120, 226, 232, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  // 2027-01-02 — 수심 그라데이션: 해안을 따라 얕은 에메랄드/아쿠아 → 터콰이즈 → 깊은 코발트로 퍼지는 얕은 바다 띠
  const shallow = shallowLayer(S, sceneSig);
  if (shallow) {
    ctx.save();
    ctx.translate(w / 2, h / 2 + h * 0.02);
    ctx.scale(v.zoom, v.zoom);
    ctx.translate(-v.camX, -v.camY);
    ctx.drawImage(shallow as CanvasImageSource, SHALLOW_BOX.x0, SHALLOW_BOX.y0, SHALLOW_BOX.x1 - SHALLOW_BOX.x0, SHALLOW_BOX.y1 - SHALLOW_BOX.y0);
    ctx.restore();
  }

  // 잔잔한 물결 결 — 화면을 천천히 흐른다 (수심 그라데이션 위에 깔리는 물결·햇빛 반짝임)
  const span = w + 80;
  const k = clamp(w / 390, 0.7, 1.8);
  ctx.lineCap = 'round';
  // ① 아주 느리게 흐르는 큰 너울 — 은은한 푸른 빛결
  for (const wv of SWELLS) {
    const x = (((wv.u * span + t * wv.speed) % span) + span) % span - 60;
    const y = wv.v * h + Math.sin(t * 0.25 + wv.phase) * 5;
    const len = wv.len * k;
    const breathe = 0.65 + 0.35 * Math.sin(t * 0.35 + wv.phase);
    ctx.strokeStyle = `rgba(140, 232, 238, ${wv.alpha * breathe})`;
    ctx.lineWidth = wv.thick * k;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y - wv.amp, x + len * 0.62, y + wv.amp * 0.8, x + len, y - wv.amp * 0.2);
    ctx.stroke();
  }
  // ② 잔물결선 — 흰살이 살랑이는 잔결 (아래 푸른 그림자 한 줄 + 흰 선)
  for (const wv of WAVES) {
    const x = (((wv.u * span + t * wv.speed) % span) + span) % span - 40;
    const y = wv.v * h + Math.sin(t * 0.5 + wv.phase) * 2.4;
    const len = wv.len * k;
    const breathe = 0.75 + 0.25 * Math.sin(t * 0.9 + wv.phase);
    ctx.strokeStyle = `rgba(6, 42, 72, ${wv.alpha * 0.9 * breathe})`;
    ctx.lineWidth = wv.thick * k + 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y + 1.5);
    ctx.quadraticCurveTo(x + len * 0.5, y - wv.amp * 1.6 + 1.5, x + len, y + 1.5);
    ctx.stroke();
    ctx.strokeStyle = `rgba(236, 253, 255, ${wv.alpha * breathe})`;
    ctx.lineWidth = wv.thick * k;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y - wv.amp * 1.6, x + len, y);
    ctx.stroke();
    // 꼬리 한 줄
    ctx.beginPath();
    ctx.moveTo(x + len * 1.15, y + 1.5);
    ctx.quadraticCurveTo(x + len * 1.4, y - 0.4, x + len * 1.65, y + 1.5);
    ctx.stroke();
  }

  // ③ 햇빛 반짝임 — 반짝이는 물빛 점 + 길게 미끄러지는 글린트
  for (const s of SPARKS) {
    const a = Math.max(0, Math.sin(t * 1.2 + s.phase));
    if (a < 0.05) continue;
    const gx = s.u * w + Math.sin(t * 0.3 + s.phase) * 4;
    const gy = s.v * h + Math.cos(t * 0.27 + s.phase) * 2;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.12 + a * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(gx, gy, s.size * k * 1.9, s.size * k * 0.7, -0.2, 0, TAU);
    ctx.fill();
  }
}

/* ---------- 물가 거품 · 물결 고리 ---------- */

function offsetRim(loop: RimVertex[], dist: number): { x: number; y: number }[] {
  return loop.map((p) => ({ x: p.x + p.nx * dist, y: p.y + CLIFF * 0.8 + p.ny * dist * 0.65 }));
}

function drawShore(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState) {
  const t = v.time;
  // 2027-01-02 — 섬마다 루프를 따로 그린다. 예전에는 모든 섬의 림을 한 경로로 이어 그려
  // 섬과 섬 사이가 실선으로 가로질러 연결됐다 ("섬이랑 섬 사이에 실선 안이어줘도되").
  const loops = S.rimLoops && S.rimLoops.length > 0 ? S.rimLoops : [S.rim];
  const trace = (pts: { x: number; y: number }[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const loop of loops) {
    if (loop.length <= 3) continue;

    // 1) 넓고 흐린 흰 물살
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 7;
    trace(offsetRim(loop, 4));
    ctx.stroke();

    // 2) 또렷한 거품 띠
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2.6;
    trace(offsetRim(loop, 9 + Math.sin(t * 0.8) * 1.2));
    ctx.stroke();

    // 3) 점선 물결 — 천천히 흐른다
    ctx.setLineDash([11, 20]);
    ctx.lineDashOffset = -t * 15;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 2.1;
    trace(offsetRim(loop, 16 + Math.sin(t * 0.7 + 1.2) * 3));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.lineDashOffset = 0;

  // 물가에서 퍼지는 잔물결 고리 — 루프마다 따로 (섬 사이를 건너가지 않는다)
  for (const loop of loops) {
    for (let k = 2; k < loop.length; k += 5) {
      const p = loop[k];
      const ph = (k * 0.173) % 1;
      const r = (t * 0.2 + ph) % 1;
      const rx = 9 + r * 30;
      const ry = rx * (TILE_H / TILE_W);
      const a = (1 - r) * 0.5 * Math.min(1, r * 6);
      if (a <= 0.01) continue;
      ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x + p.nx * 12, p.y + CLIFF * 0.8 + p.ny * 8, rx, ry, 0, 0, TAU);
      ctx.stroke();
    }
  }
}

/* ---------- 섬 바닥 (절벽·모래·잔디·돌길·꽃) ---------- */

function drawIslandBase(ctx: CanvasRenderingContext2D, S: SceneData, showChecker = false) {
  // 흙 절벽 3단 단면
  ctx.fillStyle = '#a9744f';
  ctx.fill(S.cliffLow);
  ctx.fillStyle = '#c08a5c';
  ctx.fill(S.cliffMid);
  ctx.fillStyle = '#d9a877';
  ctx.fill(S.cliffTop);

  // 잔디 — 2027-01-02 사용자 요청 "건물 지을 때만 격자무늬 있게 해":
  //  평소 맵(일반 플레이)은 매끈한 풀밭 한 색(#a9dc8c) · 건설/이동/땅 구매(선택) 모드에서만 체커(#b7e39a/#9bd67f)를 보여 준다
  ctx.fillStyle = showChecker ? '#b7e39a' : '#a9dc8c';
  ctx.fill(S.grassA);
  ctx.fillStyle = showChecker ? '#9bd67f' : '#a9dc8c';
  ctx.fill(S.grassB);

  // 2027-01-03 (v2.1.119) — 모래사장 타일: 따뜻한 금빛 모래 + 부드러운 체커 질감
  if (S.sandA) {
    ctx.fillStyle = showChecker ? '#f7dfa6' : '#f4d898';
    ctx.fill(S.sandA);
    ctx.fillStyle = showChecker ? '#efd28e' : '#edd08a';
    ctx.fill(S.sandB);
  }

  // 2027-01-02 — 본토 항구 도시 바닥: 깔끔한 석재·베이지·슬레이트 톤
  //   일반 보도(체커) → 해안 산책로(밝은 석재 띠) → 광장(벽돌빛 석재 체커) → 슬레이트 아스팔트 도로 → 중앙 점선
  ctx.fillStyle = '#e2dccf';
  ctx.fill(S.cityPaveA);
  ctx.fillStyle = '#d8d1c2';
  ctx.fill(S.cityPaveB);
  ctx.fillStyle = '#efeade';
  ctx.fill(S.cityPromenadeA);
  ctx.fillStyle = '#e6e0d2';
  ctx.fill(S.cityPromenadeB);
  ctx.fillStyle = '#dcd4c3';
  ctx.fill(S.cityPlazaA);
  ctx.fillStyle = '#d1c8b5';
  ctx.fill(S.cityPlazaB);
  ctx.fillStyle = '#8e9aa6';
  ctx.fill(S.cityRoad);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.95)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([8, 7]);
  ctx.stroke(S.cityRoadLine);
  ctx.restore();

  // 잔디 가장자리 — 모서리에 겹친 둥근 풀잎
  for (const b of S.fringe) {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
  }

  // 풀숲 결
  ctx.strokeStyle = 'rgba(106, 180, 92, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.stroke(S.tufts);

  // 돌길 — 깃돌
  for (const st of S.stones) {
    ctx.save();
    ctx.translate(0, 2.2);
    ctx.fillStyle = 'rgba(36, 70, 46, 0.20)';
    ctx.fill(st.path);
    ctx.restore();
    ctx.fillStyle = st.fill;
    ctx.fill(st.path);
    ctx.strokeStyle = 'rgba(150, 139, 124, 0.75)';
    ctx.lineWidth = 1.1;
    ctx.stroke(st.path);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(st.cx - 4, st.cy - 2.5, 6.5, 2.1, 0, 0, TAU);
    ctx.fill();
  }

  // 꽃
  for (const f of S.flowers) drawFlowerCluster(ctx, f.x, f.y, f.palette, f.seed, f.count);
}

const PETAL: { petal: string; core: string }[] = [
  { petal: '#ff5a6e', core: '#ffd447' }, // 코랄 히비스커스
  { petal: '#ff4f9a', core: '#ffe066' }, // 핫핑크 히비스커스
  { petal: '#fff6e3', core: '#ffcf3d' }, // 크림 플루메리아
  { petal: '#ff8a3d', core: '#ffe066' }, // 오렌지 히비스커스
  { petal: '#e8478a', core: '#ffd76b' }, // 마젠타 플루메리아
];

/**
 * 2027-01-02 — 꽃·장식 초목을 이국적인 열대 꽃으로 (사용자 지시 "꽃도 이국적인스타일로 바꿔 너무 잡초같아").
 *   짙은 열대 잎사귀 위에 코랄·핫핑크 히비스커스 / 노란 중심 크림 플루메리아를 피우고,
 *   잡초 같은 가는 줄기·자잘한 점은 없엤다.
 */
function drawFlowerCluster(ctx: CanvasRenderingContext2D, x: number, y: number, palette: number, seed: number, count: number) {
  const rng = mulberry32(seed);
  const col = PETAL[palette % PETAL.length];
  ctx.lineCap = 'round';
  // 풍성한 짙은 열대 잎사귀 — 꽃들 밑에 깔린 잎 3~4장
  const leaves = 3 + (count % 2);
  for (let i = 0; i < leaves; i += 1) {
    const a = -2.9 + i * (3.1 / Math.max(1, leaves - 1)) + (rng() - 0.5) * 0.25;
    const len = 8 + rng() * 4.5;
    ctx.save();
    ctx.translate(x + (rng() - 0.5) * 5, y + 2.2);
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#1f7a4d' : '#2a9160';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.44, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.44, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 60, 36, 0.38)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.92, 0);
    ctx.stroke();
    ctx.restore();
  }
  // 열대 꽃 — 크고 동글동글한 꽃잎 5장 + 노란 중심 · 수술대
  for (let i = 0; i < count; i += 1) {
    const ox = (rng() - 0.5) * 14;
    const oy = (rng() - 0.5) * 7;
    const r = 2.9 + rng() * 1.5;
    const fx = x + ox;
    const fy = y + oy - 1.6;
    ctx.fillStyle = col.petal;
    for (let p = 0; p < 5; p += 1) {
      const a = (p / 5) * TAU + i * 0.7;
      ctx.beginPath();
      ctx.ellipse(fx + Math.cos(a) * r * 0.7, fy + Math.sin(a) * r * 0.58, r * 0.72, r * 0.56, a, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(140, 24, 66, 0.2)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 1.32, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = col.core;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 0.44, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = col.core;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + r * 0.7, fy - r * 0.58);
    ctx.stroke();
    ctx.fillStyle = '#fff3a8';
    ctx.beginPath();
    ctx.arc(fx + r * 0.7, fy - r * 0.58, 0.85, 0, TAU);
    ctx.fill();
  }
}

/* ---------- 오브젝트 (깊이 정렬) ---------- */

/** 격자 이동량 → 화면 기준 4방향 (위=뒷모습·아래=앞모습·좌우=옆모습) */
function screenDir(dx: number, dy: number): 'up' | 'down' | 'left' | 'right' | undefined {
  const sx = (dx - dy) * HW;
  const sy = (dx + dy) * HH;
  if (Math.hypot(sx, sy) < 1e-4) return undefined;
  if (Math.abs(sx) > Math.abs(sy)) return sx > 0 ? 'right' : 'left';
  return sy > 0 ? 'down' : 'up';
}

function drawProps(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState) {
  const t = v.time;
  // 부두(항구)가 없으면 배는 아예 그리지 않는다 — 장식용 정박 배 소품 포함.
  // 2027-01-02 — 옛 랜덤 손님 배(simBoats)는 없앴다: 다니는 배는 여객선(simFerry) 한 척뿐이다.
  // 고정 정박 배 소품은 여객선과 자리가 겹치므로 늘 숨긴다 (여객선은 boatDock 자리에 따로 그린다).
  const hasDock = v.buildings.some((b) => b.kind === 'dock');
  const list: PropDef[] = S.props.filter((p) => p.kind !== 'boat');

  // 화면 밖 컬링 — 손님·배·연출이 많아져도 보이는 것만 그린다
  const halfW = v.width / 2 / v.zoom;
  const halfH = v.height / 2 / v.zoom;
  const inView = (x: number, y: number, margin = 70) =>
    Math.abs(x - v.camX) <= halfW + margin && Math.abs(y - v.camY) <= halfH + margin;

  // 손님 — stay(펜션 1박)·셔틀 탑승 중만 그리지 않는다.
  // inside(주문·조리 대기)는 창구 앞에 서 있는 모습 그대로 보여 준다 (사라졌다 나타나면 순간이동처럼 보인다)
  const frameDt = guestFrameDt(v);
  const seenGuests = new Set<number>();
  for (const g of v.simGuests) {
    seenGuests.add(g.id);
    if (g.phase === 'stay') continue;
    if (g.phase === 'shuttle' && g.rideTimer !== undefined) {
      guestDisplay.delete(g.id); // 셔틀에서 내릴 때 바다를 가로질러 미끄러지지 않게
      continue;
    }
    const pos = smoothedGuestPos(g, v, S, frameDt);
    const w = iso(pos.x, pos.y);
    if (!inView(w.x, w.y, 60)) continue;
    // 2027-01-02 — 실제로 좌표가 이동 중일 때만 걷기 모션 (서 있을 때는 가만히 서 있는 자세)
    const targetDist = Math.hypot(g.tx - pos.x, g.ty - pos.y);
    const hasRoute = !!(g.route && g.wp < g.route.length);
    const walking =
      g.phase === 'queue'
        ? targetDist > 0.05
        : (g.phase === 'walk' || g.phase === 'leave' || g.phase === 'stroll') && (hasRoute || targetDist > 0.05);
    // 화면 x 는 (gx - gy) 에 비례한다 — 향하는 쪽으로 고개를 돌린다
    const dir = g.tx - pos.x - (g.ty - pos.y);
    const face: 1 | -1 = Math.abs(dir) > 0.05 ? (dir > 0 ? 1 : -1) : 1;
    // 하선 직후에는 살짝 페이드인 — 배에서 뿅 나타나지 않게
    const age = v.minute + v.extraMinutes - g.born;
    const alpha = age >= 0 && age < 0.6 ? Math.max(0.15, age / 0.6) : 1;
    list.push({
      kind: 'char',
      x: w.x,
      y: w.y,
      depth: w.y / HH + S.depthOffset + 0.02,
      seed: 200 + g.id,
      variant: guestVariant(g.look, g.budget),
      walk: walking,
      face,
      dir: walking ? screenDir(g.tx - pos.x, g.ty - pos.y) : undefined,
      alpha,
      ...(g.holdingDrink ? { drink: g.holdingDrink } : {}),
    });
  }
  for (const id of guestDisplay.keys()) {
    if (!seenGuests.has(id)) guestDisplay.delete(id);
  }

  // 2027-01-02 — 본토 관광객 — 선착장 둘레를 배회하다 출항 시각이 가까워지면 선착장으로 모여 승선한다 (고정 속도)
  // 일꾼·섬 손님과 같은 40ms 지수 스무딩으로 표시 위치를 이어 걸어 — 프레임 사이에 튀지 않는다.
  const seenTourists = new Set<number>();
  for (const tm of v.simTourists ?? []) {
    seenTourists.add(tm.id);
    let px = tm.gx;
    let py = tm.gy;
    if (v.extraMinutes > 0 && tm.phase !== 'atPier') {
      const dx = tm.tx - px;
      const dy = tm.ty - py;
      const d = Math.hypot(dx, dy);
      const step = Math.min(d, v.extraMinutes * GUEST_TILES_PER_GAME_MINUTE);
      if (d > 1e-6) {
        px += (dx / d) * step;
        py += (dy / d) * step;
      }
    }
    const curT = touristDisplay.get(tm.id);
    const dispT = v.reduceMotion
      ? { x: px, y: py }
      : smoothWalkStep(curT ?? null, { x: px, y: py }, frameDt, GUEST_TILES_PER_SEC);
    touristDisplay.set(tm.id, { x: dispT.x, y: dispT.y, clock: v.time });
    const w = iso(dispT.x, dispT.y);
    const moving = tm.phase !== 'atPier' && Math.hypot(tm.tx - dispT.x, tm.ty - dispT.y) > 0.05;
    const mdir = tm.tx - dispT.x - (tm.ty - dispT.y);
    const face: 1 | -1 = moving ? (mdir > 0 ? 1 : -1) : 1;
    if (!inView(w.x, w.y, 60)) continue;
    list.push({
      kind: 'char',
      x: w.x,
      y: w.y,
      depth: w.y / HH + S.depthOffset + 0.02,
      seed: 400 + tm.id,
      variant: guestVariant(tm.look, tm.budget),
      walk: moving,
      face,
      dir: moving ? screenDir(tm.tx - dispT.x, tm.ty - dispT.y) : undefined,
    });
  }
  for (const id of touristDisplay.keys()) {
    if (!seenTourists.has(id)) touristDisplay.delete(id);
  }

  // 2027-01-02 — 여객선 한 척 (본토 선착장 ↔ 섬 항구, 하루 1회 왕복 08:00 출항 · 22:00 회항)
  //   배는 이 한 척뿐이다 — 옛 랜덤 손님 배(simBoats)는 그리지 않는다.
  //   항해 중에는 ferryVisualPosition 이 항로 호길이 기준 등속으로 위치를 돌려준다 (끊김·순간이동 없음).
  if (hasDock && v.simFerry) {
    const fs = v.simFerry;
    const fpos = ferryVisualPosition(fs, v.extraMinutes, S.boatDock, S.boatFar);
    // 일꾼·관광객과 같은 40ms 지수 스무딩 — 프레임 끊김으로 extraMinutes 가 튀어도 배가 순간이동하지 않는다
    let disp = fpos;
    if (v.reduceMotion) {
      ferryDisplay = null;
    } else {
      const step = smoothWalkStep(ferryDisplay, fpos, frameDt, FERRY_SPEED_TILES_PER_SEC);
      ferryDisplay = { x: step.x, y: step.y, clock: v.time };
      disp = { x: step.x, y: step.y };
    }
    const fw = iso(disp.x, disp.y);
    if (inView(fw.x, fw.y, 140)) {
      list.push({
        kind: 'boat',
        x: fw.x,
        y: fw.y,
        depth: fw.y / HH + S.depthOffset,
        seed: 4242,
        variant: 'boatM',
        passengers: fs.passengers,
        boatMoving: fs.phase === 'to-island' || fs.phase === 'to-mainland',
      });
    }
  }

  // Phase 13 — 일꾼 (노드 ↔ 자원 보관함 왕복 · 자원 상자 · 자원별 채취 동작)
  const gathererSeeds = new Map<string, number>();
  if (v.workers && v.workers.length > 0) {
    for (const worker of v.workers) {
      // 대기열 자리로 걸어가는 중인 wait 도 걷기 모션 (자리에 서면 idle 준비 자세)
      const moving = isWorkerMovingPhase(worker.phase) || (worker.phase === 'wait' && worker.route.length > worker.wp);
      // 채취·들고 대기 중에는 담당 노드를, 불 쬐는 중에는 모닥불을 바라본다 — 표시 위치·방향을 한 번에 받는다
      const look = worker.phase === 'gather' || worker.phase === 'wait' || worker.phase === 'deposit'
        ? lookTargetFor(worker, v.nodes, v.buildings)
        : worker.phase === 'warm'
          ? campfireLookTarget(worker.gx, worker.gy, v.buildings)
          : worker.phase === 'sweep' || worker.phase === 'toTrash'
            ? { x: worker.tx, y: worker.ty }
            : deliveryLookTarget(worker, v.buildings);
      const dp = workerDisplayPos(worker, v.extraMinutes, v.workerSpeed, v.time, `${v.island.width}x${v.island.height}`, v.reduceMotion, look);
      const gx = dp.x;
      const gy = dp.y;
      const w = iso(gx, gy);
      // 채취 중이면 대상 노드·건물이 도구 타격에 맞춰 흔들리도록 seed 를 넘긴다
      if (worker.phase === 'gather' && worker.nodeId) gathererSeeds.set(worker.nodeId, workerSeed(worker.id));
      if (!inView(w.x, w.y, 50)) continue;
      // 걷는 방향(월드 단위 벡터) — 발걸음 먼지가 뒤로 흩날리게
      let moveX = 0;
      let moveY = 0;
      if (moving) {
        const wdx = ((worker.tx - gx) - (worker.ty - gy)) * HW;
        const wdy = ((worker.tx - gx) + (worker.ty - gy)) * HH;
        const wl = Math.hypot(wdx, wdy);
        if (wl > 1e-4) {
          moveX = wdx / wl;
          moveY = wdy / wl;
        }
      }
      // 2027-01-02 — 모닥불 뒤쪽(12시 방향) 자리에서 불을 쬐는 일꾼은 모닥불보다 뒤 깊이라 가려졌다.
      //  불 쬐는 중(warm)이면서 모닥불보다 뒤 깊이면 모닥불 바로 앞 깊이로 올려 머리·몸이 가리지 않게 한다.
      let depthBias = 0;
      if (worker.phase === 'warm') {
        const cf = v.buildings.find(
          (b) => b.kind === 'campfire' && Math.abs(b.x + 0.5 - gx) <= 6 && Math.abs(b.y + 0.5 - gy) <= 6,
        );
        if (cf) {
          const baseDepth = gx + gy;
          const campDepth = cf.x + cf.y + 1;
          if (baseDepth < campDepth) depthBias = campDepth - baseDepth + 0.04 + (baseDepth % 1) * 0.001;
        }
      }
      list.push({
        kind: 'worker',
        x: w.x,
        y: w.y,
        depth: w.y / HH + S.depthOffset + 0.03 + depthBias,
        seed: workerSeed(worker.id),
        variant: worker.focus,
        workerPhase: worker.phase,
        gatherProgress:
          worker.phase === 'gather' && worker.focus !== 'clean'
            ? Math.min(1, Math.max(0, 1 - (worker.timer - v.extraMinutes) / Math.max(1, v.workerGatherMinutesByResource?.[worker.focus] ?? v.workerGatherMinutes ?? GATHER_MINUTES[0])))
            : undefined,
        carryKind: worker.carry > 0 && worker.carryKind ? worker.carryKind : undefined,
        unloadProgress:
          worker.phase === 'unload'
            ? Math.min(1, Math.max(0, 1 - (worker.timer - v.extraMinutes) / UNLOAD_MINUTES))
            : undefined,
        walk: moving,
        walkSpeed: (v.workerSpeed ?? WORKER_SPEED) * GAME_MINUTES_PER_REAL_SECOND * (worker.carry > 0 && worker.carryKind ? CARRY_SPEED_MULT : 1),
        face: dp.face,
        dir: moving ? screenDir(worker.tx - gx, worker.ty - gy) : undefined,
        moveX,
        moveY,
      });
    }
    if (gathererSeeds.size > 0) {
      for (let i = 0; i < list.length; i += 1) {
        const p = list[i];
        const id = p.nodeId ?? p.buildingId;
        if (!id) continue;
        const gs = gathererSeeds.get(id);
        if (gs !== undefined) list[i] = { ...p, gathererSeed: gs };
      }
    }
  }

  // Phase 10 — Lv.7 군도 셔틀 보트 (본섬 정류장 ↔ 셔틀 섬 정류장)
  if (v.archipelago && v.archipelago.shuttle) {
    const mainStop = v.buildings.find((b) => b.id === v.archipelago!.stops.main);
    const isletStop = v.buildings.find((b) => b.id === v.archipelago!.stops.islet);
    if (mainStop && isletStop) {
      const sp = shuttleBoatPos({ main: mainStop, islet: isletStop }, v.archipelago.shuttle, v.extraMinutes);
      const w = iso(sp.x, sp.y);
      if (inView(w.x, w.y, 120)) {
        list.push({
          kind: 'boat',
          x: w.x,
          y: w.y,
          depth: w.y / HH + S.depthOffset,
          seed: 4242,
          variant: 'shuttle',
        });
      }
    }
  }

  // Phase 10 — 청소 로봇
  if (v.robot) {
    const w = tileCenter(v.robot.x, v.robot.y);
    if (inView(w.x, w.y, 40)) {
      list.push({
        kind: 'robot',
        x: w.x,
        y: w.y + 3,
        depth: w.y / HH + S.depthOffset + 0.04,
        seed: 7,
        variant: 'robot',
      });
    }
  }

  // Phase 8 — 섬 위 쓰레기 (길 옆 타일 위에 작게)
  for (const item of v.trash) {
    const c = tileCenter(item.x, item.y);
    if (!inView(c.x, c.y, 40)) continue;
    list.push({
      kind: 'trash',
      x: c.x,
      y: c.y + 3,
      depth: c.y / HH + S.depthOffset + 0.03,
      seed: item.variant + 1,
      variant: `trash${item.variant % 3}`,
    });
  }

  // 철거 연출 — 이미 지워진 건물을 스냅샷으로 다시 세워 두고 무너뜨린다
  const demolishFx = v.buildFx?.mode === 'demolish' ? v.buildFx : null;
  if (demolishFx?.building && !list.some((p) => p.buildingId === demolishFx.buildingId)) {
    const ghost = buildingProp(demolishFx.building);
    if (ghost) list.push(ghost);
  }

  list.sort((a, b) => a.depth - b.depth);

  // 2027-01-02 — 저장고 납품 피드백: 짐을 내려놓는(unload) 일꾼 곁의 저장고가 '톡' 튀고 반짝인다
  const depositFxByBuilding = new Map<string, { thump: number; pop: number }>();
  if (v.workers && v.workers.length > 0) {
    for (const wk of v.workers) {
      if (wk.phase !== 'unload') continue;
      const u = Math.min(1, Math.max(0, 1 - (wk.timer - v.extraMinutes) / UNLOAD_MINUTES));
      const pose = unloadPose(u);
      if (pose.thump <= 0.01) continue;
      let bestB: Building | null = null;
      let bestD = Infinity;
      for (const b of v.buildings) {
        if (b.kind !== 'warehouse') continue;
        const d = Math.hypot(b.x + b.w / 2 - wk.gx, b.y + b.h / 2 - wk.gy);
        if (d < bestD && d <= 3.2) { bestD = d; bestB = b; }
      }
      if (bestB) depositFxByBuilding.set(bestB.id, { thump: pose.thump, pop: pose.pop });
    }
  }

  for (const p of list) {
    // Phase 7 — 방금 놓은 건물만 살짝 튀는 스케일 바운스
    let bounce = 1;
    let collapsing = false;
    const fx = v.buildFx;
    if (fx && p.buildingId === fx.buildingId && fx.progress >= 0 && fx.progress < 1) {
      if (fx.mode === 'demolish') {
        // 와장창 — 처음엔 흔들리다 땅으로 주저앉으며 옆으로 퍼지고 기울어진다
        collapsing = true;
        const k = fx.progress;
        const fall = clamp((k - 0.1) / 0.5, 0, 1);
        const ease = fall * fall;
        const shake = k < 0.22 ? Math.sin(k * 90) * 1.6 * (1 - k / 0.22) : 0;
        const dir = p.seed % 2 === 0 ? 1 : -1;
        ctx.save();
        ctx.translate(p.x + shake, p.y);
        ctx.rotate(dir * 0.07 * ease);
        ctx.scale(1 + 0.32 * ease, Math.max(0.06, 1 - 0.94 * ease));
        ctx.translate(-p.x, -p.y);
        if (k > 0.72) ctx.globalAlpha = Math.max(0, 1 - (k - 0.72) / 0.28);
      } else {
        bounce = 1 + 0.17 * Math.sin(fx.progress * Math.PI);
      }
    }
    if (bounce !== 1) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(bounce, bounce);
      ctx.translate(-p.x, -p.y);
    }
    if (p.alpha !== undefined && p.alpha < 1) ctx.globalAlpha = p.alpha;
    // 2027-01-02 — "자원을 저장고에 넣을 때 불룩 커지게 안 올려도 돼": 납품 순간 저장고 본체는 커지거나 흔들리지 않는다
    // (상자 내려놓기 동작·+N 코인 팝업은 그대로 유지)
    switch (p.kind) {
      case 'shop':
      case 'cafe':
        drawShop(ctx, p, v);
        break;
      case 'tent':
        drawTent(ctx, p);
        break;
      case 'campfire':
        drawCampfire(ctx, p, t);
        break;
      case 'dock':
        drawDock(ctx, p, t, v.dockUpgradeLv ?? 1, dockNightFactor(v));
        break;
      case 'boat':
        drawBoat(ctx, p, v.weatherTime ?? t);
        break;
      case 'roundTree':
        drawRoundTree(ctx, p, t);
        break;
      case 'pine':
        drawPine(ctx, p, t);
        break;
      case 'palm':
        drawPalm(ctx, p, t);
        break;
      case 'bush':
        drawBush(ctx, p, t);
        break;
      case 'rock':
        drawRock(ctx, p, t);
        break;
      case 'lantern':
        drawLantern(ctx, p);
        break;
      case 'sign':
        drawSign(ctx, p);
        break;
      case 'crate':
        drawCrate(ctx, p);
        break;
      case 'cooler':
        drawCooler(ctx, p);
        break;
      case 'fence':
        drawFence(ctx, p);
        break;
      case 'bench':
        drawBench(ctx, p);
        break;
      case 'decor':
        drawDecor(ctx, p, t);
        break;
      case 'beachResort':
        drawBeachResort(ctx, p, t);
        break;
      case 'char':
        drawChar(ctx, p, t);
        break;
      case 'stump':
        drawStump(ctx, p);
        break;
      case 'trash':
        drawTrash(ctx, p);
        break;
      case 'bridge':
        drawBridge(ctx, p);
        break;
      case 'shuttleStop':
        drawShuttleStop(ctx, p);
        break;
      case 'robot':
        drawRobot(ctx, p, t);
        break;
      case 'worker':
        drawWorker(ctx, p, t);
        break;
      case 'warehouse':
      case 'marketingOffice':
        drawShop(ctx, p, v);
        break;
      case 'veggie':
        drawVeggie(ctx, p, t);
        break;
      case 'fish':
        drawFish(ctx, p, t);
        break;
      case 'hill':
        drawMainlandHill(ctx, p);
        break;
      case 'lighthouse':
        drawLighthouse(ctx, p, t);
        break;
      case 'harbor':
        drawHarbor(ctx, p, t);
        break;
      case 'cityBlock':
        drawCityBlock(ctx, p, t);
        break;
      case 'cityLamp':
        drawCityLamp(ctx, p, t);
        break;
      case 'shelter':
        drawFerryShelter(ctx, p, t);
        break;
      case 'queuePad':
        drawQueuePad(ctx, p);
        break;
      case 'gate':
        drawBoardingGate(ctx, p, t);
        break;
      case 'bollard':
        drawBollard(ctx, p);
        break;
      default:
        break;
    }
    // 2027-01-02 — 여객선 탑승 인원 숫자 배지 (배 위 작은 캡슐) — 0명이면 숨김
    if (p.kind === 'boat' && (p.variant === 'boatM' || p.variant === 'ferry') && (p.passengers ?? 0) > 0) {
      drawFerryPassengerBadge(ctx, p.x, p.y - 66, p.passengers ?? 0);
    }
    if (p.alpha !== undefined && p.alpha < 1) ctx.globalAlpha = 1;
    // 2027-01-02 — 저장고가 불룩 커지던 스케일 바운스 제거: 건물 본체는 고정 크기, 위로 퍼지는 링 반짝임만 남긴다
    const depFx = p.kind === 'warehouse' && p.buildingId ? depositFxByBuilding.get(p.buildingId) : undefined;
    if (depFx && depFx.pop > 0.02) {
      // 저장고 위로 톡 퍼지는 따뜻한 링 + 반짝이
      const ry = p.y - 30;
      const rx = p.x;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 240, 180, ${(0.75 * depFx.pop).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rx, ry, 5 + 11 * (1 - depFx.pop), 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 250, 214, ${(0.9 * depFx.pop).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(rx + 9, ry - 8, 1.5 * depFx.pop + 0.6, 0, TAU);
      ctx.arc(rx - 8, ry - 5, 1.2 * depFx.pop + 0.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (bounce !== 1 || collapsing) ctx.restore();
    // 자원 노드는 자원이라고 티 나게 — 머리 위 자원 아이콘 배지
    if (p.resourceKind) drawResourceBadge(ctx, p, t);
  }

  // Phase 13 — 마케팅 사무실 가게별 홍보 배지 (홍보 중인 가게 위 작은 pill)
  if (v.promotedIds && v.promotedIds.length > 0 && v.promotedLabel) {
    for (const b of v.buildings) {
      if (!v.promotedIds.includes(b.id)) continue;
      const w = iso(b.x + 0.5, b.y + b.h);
      if (!inView(w.x, w.y, 80)) continue;
      drawPromoBadge(ctx, w.x, w.y - 52 - Math.sin(t * 2.4 + b.x) * 2, v.promotedLabel);
    }
  }
}


/** 금광석·코인 아이콘 — 상단 HUD 코인(CoinIcon)과 같은 동전 그림 (2027-01-02 사용자 요청 "금광석 이미지는 코인으로") */
function drawCoinGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 20;
  ctx.save();
  ctx.translate(x - 10 * s, y - 10 * s);
  ctx.scale(s, s);
  ctx.beginPath(); ctx.arc(10, 10, 8.4, 0, TAU);
  ctx.fillStyle = '#f59e0b'; ctx.fill();
  ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(10, 10, 5.5, 0, TAU);
  ctx.strokeStyle = '#fcd34d'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 6.9); ctx.lineTo(10, 13.1);
  ctx.moveTo(8.1, 8.4); ctx.lineTo(11.4, 8.4);
  ctx.arc(11.4, 9.75, 1.35, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(8.1, 11.1);
  ctx.strokeStyle = '#fff7dd'; ctx.lineWidth = 1.35; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

/** 목재(통나무) 아이콘 — 상단 HUD WoodIcon 과 같은 그림 */
function drawWoodGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 20;
  ctx.save();
  ctx.translate(x - 10 * s, y - 10 * s);
  ctx.scale(s, s);
  rrPath(ctx, 2.8, 6.6, 11.6, 6.8, 3.2);
  ctx.fillStyle = '#b45309'; ctx.fill();
  ctx.strokeStyle = '#7c3a0a'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, 8.4); ctx.lineTo(10.6, 8.4); ctx.moveTo(6, 11.6); ctx.lineTo(9.2, 11.6);
  ctx.strokeStyle = '#f3c68f'; ctx.lineWidth = 0.9; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(14.6, 10, 2.5, 3.4, 0, 0, TAU);
  ctx.fillStyle = '#f3c68f'; ctx.fill(); ctx.strokeStyle = '#7c3a0a'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(14.6, 10, 1.1, 1.6, 0, 0, TAU);
  ctx.strokeStyle = '#b45309'; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.restore();
}

/** 돌 아이콘 — 상단 HUD StoneIcon 과 같은 그림 */
function drawStoneGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 20;
  ctx.save();
  ctx.translate(x - 10 * s, y - 10 * s);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(3, 14.5); ctx.lineTo(5.5, 7); ctx.lineTo(11, 4); ctx.lineTo(16.5, 7.5); ctx.lineTo(17, 14.5); ctx.lineTo(12, 16.5); ctx.lineTo(6.5, 16.5); ctx.closePath();
  ctx.fillStyle = '#64748b'; ctx.fill(); ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5.5, 7); ctx.lineTo(10, 10); ctx.lineTo(16.5, 7.5); ctx.moveTo(10, 10); ctx.lineTo(10, 16.5);
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

/** 철광석 아이콘 — 곡괭이 이모지 대신 진한 잿빛 광석(금속 결 박힌 돌)을 직접 그린다 */
function drawIronOreIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 24;
  ctx.save();
  ctx.translate(x - 12 * s, y - 12 * s);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(4, 16); ctx.lineTo(6.5, 8.5); ctx.lineTo(12, 5); ctx.lineTo(18.5, 7.5);
  ctx.lineTo(20.5, 14); ctx.lineTo(17, 19.5); ctx.lineTo(8, 20); ctx.closePath();
  ctx.fillStyle = '#55585e'; ctx.fill();
  ctx.strokeStyle = '#33363b'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(200,204,210,0.95)'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8.2, 10.2); ctx.lineTo(10.4, 9.2);
  ctx.moveTo(13.8, 9.4); ctx.lineTo(16.2, 10.2);
  ctx.moveTo(9.6, 15.6); ctx.lineTo(12.2, 15);
  ctx.moveTo(14.8, 14.8); ctx.lineTo(17, 16);
  ctx.stroke();
  ctx.fillStyle = '#e8ebef';
  ctx.beginPath(); ctx.arc(15.6, 11.6, 1.15, 0, TAU); ctx.fill();
  ctx.restore();
}


/**
 * 자원 하나를 캔버스 위에 그린다 — 상단 HUD(ResourceIcon)와 맵 배지가 같은 공통 그림을 쓴다.
 * 2027-01-02 사용자 요청 "상단의 상태바의 자원 이미지랑 실제 자원 이미지랑 맞춰야 해" · "금광석 이미지는 코인으로".
 */
export function drawResourceGlyph(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, size: number) {
  if (kind === 'iron') { drawIronOreIcon(ctx, x, y, size); return; }
  if (kind === 'gold' || kind === 'coin') { drawCoinGlyph(ctx, x, y, size); return; }
  if (kind === 'wood' || kind === 'tree') { drawWoodGlyph(ctx, x, y, size); return; }
  if (kind === 'stone' || kind === 'rock') { drawStoneGlyph(ctx, x, y, size); return; }
  const emoji = kind === 'veggie' ? '🥬' : kind === 'fish' ? '🐟' : kind;
  ctx.font = `${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, x, y);
}

const RESOURCE_BADGE_KINDS = new Set(['tree', 'rock', 'iron', 'gold', 'veggie', 'fish']);

/**
 * 자원 노드 머리 위 배지 — 흰 원 + 자원 그림, 살짝 둥실.
 * 2027-01-01 사용자 요청("자원은 클릭하기전에 자원 개수 안보여줘도되") — 맵 위 상시 숫자(잔량) 표시를
 * 없앴다. 잔여 개수는 노드를 탭했을 때 뜨는 미니 팝업(IslandView `isl-node-pop`)에서만 보인다.
 */
function drawResourceBadge(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const kind = p.resourceKind ?? '';
  if (!RESOURCE_BADGE_KINDS.has(kind)) return;
  const bob = Math.sin(t * 2 + p.seed) * 1.5;
  const x = p.x;
  const mineral = kind === 'rock' || kind === 'iron' || kind === 'gold';
  const y = p.y - (p.kind === 'pine' || p.kind === 'palm' || p.kind === 'roundTree' ? 52 : mineral ? 42 : 34) + bob;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, mineral ? 12.5 : 10, 0, Math.PI * 2);
  ctx.fillStyle = kind === 'gold' ? 'rgba(255,244,196,0.98)' : kind === 'iron' ? 'rgba(232,232,234,0.98)' : 'rgba(255,252,240,0.95)';
  ctx.fill();
  ctx.strokeStyle = kind === 'gold' ? '#d99a16' : kind === 'iron' ? '#4a4d52' : mineral ? '#767676' : 'rgba(120,90,40,0.55)';
  ctx.lineWidth = mineral ? 2.2 : 1.4;
  ctx.stroke();
  drawResourceGlyph(ctx, kind, x, y + 0.5, mineral ? 17 : 14);
  ctx.restore();
}

/** Phase 8 — 섬 위 쓰레기 (구겨진 종이봉지 · 쓰러진 컵 · 봉투) — 탭해서 청소 */
function drawTrash(ctx: CanvasRenderingContext2D, p: PropDef) {
  const x = p.x;
  const y = p.y;
  const variant = p.variant ?? 'trash0';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.5, 1.5);
  ctx.translate(-x, -y);
  groundShadow(ctx, x, y + 1.5, 9, 4, 0.2);
  if (variant === 'trash1') {
    // 쓰러진 컵
    ctx.save();
    ctx.translate(x, y - 5);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#fff7ea';
    rrPath(ctx, -6, -6, 12, 12, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#c9a87b';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e0703a';
    ctx.fillRect(-6, -1.4, 12, 2.8);
    ctx.restore();
    ctx.restore();
    return;
  }
  if (variant === 'trash2') {
    // 비닐봉투
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 2);
    ctx.quadraticCurveTo(x - 8, y - 12, x - 2, y - 12);
    ctx.quadraticCurveTo(x + 1, y - 15, x + 4, y - 11);
    ctx.quadraticCurveTo(x + 9, y - 8, x + 7, y - 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(160, 170, 185, 0.75)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = '#5fa8e0';
    ctx.beginPath();
    ctx.arc(x, y - 6.4, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }
  // 구긴 종이뭉치 (기본)
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 3);
  ctx.lineTo(x - 5, y - 11);
  ctx.lineTo(x + 1, y - 13);
  ctx.lineTo(x + 6, y - 10);
  ctx.lineTo(x + 7, y - 3);
  ctx.lineTo(x + 2, y - 1);
  ctx.lineTo(x - 3, y - 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c7b9a2';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160, 140, 110, 0.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 3.4, y - 7);
  ctx.lineTo(x + 1.2, y - 9);
  ctx.lineTo(x + 3.6, y - 5);
  ctx.stroke();
  ctx.restore();
}

/** Phase 7 — 채집한 나무 그루터기 */
function drawStump(ctx: CanvasRenderingContext2D, p: PropDef) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  groundShadow(ctx, x, y + 1.5, 10 * s, 4.5 * s, 0.18);
  ctx.fillStyle = '#8a5a36';
  ctx.beginPath();
  ctx.ellipse(x, y - 3 * s, 8 * s, 4.2 * s, 0, 0, TAU);
  ctx.fill();
  ctx.fillRect(x - 8 * s, y - 3 * s, 16 * s, 4 * s);
  ctx.fillStyle = '#d6a56d';
  ctx.beginPath();
  ctx.ellipse(x, y - 4 * s, 7 * s, 3.4 * s, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 90, 46, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y - 4 * s, 4 * s, 1.9 * s, 0, 0, TAU);
  ctx.stroke();
}

/* ---------- Phase 6 — 손님·배 위치 (소수 분 보간) ---------- */

/** 손님이 지금 게임 분에서 `extraMinutes` 만큼 더 갔을 때의 격자 좌표 (걷는 중이면 목적지 쪽으로 미리 당긴다) */
function guestVisualPos(guest: IslandGuest, extraMinutes: number, _S: SceneData): { x: number; y: number } {
  const moving = guest.phase === 'walk' || guest.phase === 'leave' || guest.phase === 'stroll' || guest.phase === 'queue';
  if (!moving || extraMinutes <= 0) return { x: guest.gx, y: guest.gy };
  // 2027-01-02 — 손님 걷기: 고정 현실시간 속도(월드 칸/초) — 지형·돌길과 상관없이 같은 속도
  let budget = extraMinutes * GUEST_TILES_PER_GAME_MINUTE;
  let x = guest.gx;
  let y = guest.gy;
  // 저장된 경로를 그대로 따라 미리 걷는다 — 모서리에서 멈췄다 튀는 움직임 방지
  const targets =
    guest.route && guest.wp < guest.route.length ? guest.route.slice(guest.wp) : [{ x: guest.tx, y: guest.ty }];
  for (const target of targets) {
    const dx = target.x - x;
    const dy = target.y - y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    if (d <= budget) {
      x = target.x;
      y = target.y;
      budget -= d;
    } else {
      x += (dx / d) * budget;
      y += (dy / d) * budget;
      budget = 0;
      break;
    }
  }
  return { x, y };
}


/**
 * 관광객(섬 손님 · 본토 관광객) 표시 위치 캐시.
 * 시뮬레이션은 1게임분(현실 0.1초) 단위로 뛰고, 그 사이는 `extraMinutes` 만큼 미리 걸은 위치를
 * 목표로 삼는다. 표시 위치는 일꾼(workerDisplayPos)과 같은 40ms 지수 스무딩(motion.ts smoothWalkStep)으로
 * 목표를 따라가 — 실제 걷기 속도(2.4칸/초) 그대로 일정하게 걷고, 모서리·방향 전환·재배치에서도 튀지 않는다.
 * 2027-01-02 이전에는 최대 이동량을 게임 분 단위 속도(GUEST_TILES_PER_GAME_MINUTE×3 = 0.72칸/초)로 잘못 잡아
 * 표시가 목표에 3칸 넘게 뒤처질 때마다 스냅(순간이동)했다 — 단위를 현실 초(칸/초)로 바로잡았다.
 */
const guestDisplay = new Map<number, { x: number; y: number; clock: number }>();
const touristDisplay = new Map<number, { x: number; y: number; clock: number }>();
let ferryDisplay: { x: number; y: number; clock: number } | null = null;
let guestDisplayClock = -1;
let guestDisplayGrid = '';

function guestFrameDt(v: IslandViewState): number {
  const clock = v.time;
  const grid = `${v.island.width}x${v.island.height}`;
  if (grid !== guestDisplayGrid) {
    // 땅 구매·확장으로 좌표가 통째로 밀린 프레임 — 섬과 함께 스냅한다
    guestDisplayGrid = grid;
    guestDisplay.clear();
    touristDisplay.clear();
  }
  const dt = guestDisplayClock < 0 ? 0 : Math.min(0.1, Math.max(0, clock - guestDisplayClock));
  guestDisplayClock = clock;
  return dt;
}

function smoothedGuestPos(
  guest: IslandGuest,
  v: IslandViewState,
  S: SceneData,
  frameDt: number,
): { x: number; y: number } {
  const target = guestVisualPos(guest, v.extraMinutes, S);
  const cur = guestDisplay.get(guest.id);
  if (v.reduceMotion) {
    guestDisplay.set(guest.id, { x: target.x, y: target.y, clock: v.time });
    return target;
  }
  const step = smoothWalkStep(cur ?? null, target, frameDt, GUEST_TILES_PER_SEC);
  guestDisplay.set(guest.id, { x: step.x, y: step.y, clock: v.time });
  return { x: step.x, y: step.y };
}

/**
 * 검증용 — 지금 화면에 그려진 관광객(섬 손님 · 본토 관광객)의 표시 격자 좌표 스냅샷.
 * 렌더가 실제로 쓴 스무딩 결과 그대로라 Playwright 연속 프레임 실측에 쓴다.
 */
export function walkDisplaySnapshot(): {
  guests: { id: number; x: number; y: number }[];
  tourists: { id: number; x: number; y: number }[];
  ferry: { x: number; y: number } | null;
} {
  return {
    guests: Array.from(guestDisplay.entries()).map(([id, p]) => ({ id, x: p.x, y: p.y })),
    tourists: Array.from(touristDisplay.entries()).map(([id, p]) => ({ id, x: p.x, y: p.y })),
    ferry: ferryDisplay ? { x: ferryDisplay.x, y: ferryDisplay.y } : null,
  };
}

/* ---------- 가게 (5종 공용 — 카페·샌드위치·베이커리·한식·삼겹살) ---------- */

interface ShopLook {
  wall: string;
  wallShade: string;
  trim: string;
  roof: string;
  roofEdge: string;
  awnA: string;
  awnB: string;
  sign: string;
}

const SHOP_LOOKS: Record<string, ShopLook> = {
  'takeout-cafe': {
    wall: '#d19b62', wallShade: '#b27b46', trim: '#8f5c30', roof: '#d9a66b', roofEdge: '#96632f',
    awnA: '#f07c36', awnB: '#fff3dd', sign: '#5c3415',
  },
  sandwich: {
    wall: '#e6cb95', wallShade: '#cfae72', trim: '#8f6a3a', roof: '#c9a26b', roofEdge: '#9b7644',
    awnA: '#2f9e96', awnB: '#fff9ec', sign: '#3b4a24',
  },
  bakery: {
    wall: '#f2d3b3', wallShade: '#d9b48c', trim: '#8f5c3c', roof: '#c98f62', roofEdge: '#9a6741',
    awnA: '#ef7fa5', awnB: '#fff5f0', sign: '#5a2f3d',
  },
  korean: {
    wall: '#e0bc8c', wallShade: '#c39c68', trim: '#7a5430', roof: '#8c6a4a', roofEdge: '#6a4c32',
    awnA: '#4e9a55', awnB: '#fff8e8', sign: '#2f3f20',
  },
  pork: {
    wall: '#cf9271', wallShade: '#ad7254', trim: '#7c4a30', roof: '#7d4d38', roofEdge: '#5c3626',
    awnA: '#d94b4b', awnB: '#fff4e0', sign: '#4a1f1f',
  },
  chinese: {
    wall: '#e2b06e', wallShade: '#c08d4e', trim: '#7a4a20', roof: '#a8322c', roofEdge: '#7d201c',
    awnA: '#c9302c', awnB: '#ffe9b8', sign: '#5a1712',
  },
  'drip-coffee': {
    wall: '#c9a98a', wallShade: '#a8896b', trim: '#5c3d26', roof: '#6d4a33', roofEdge: '#4c3222',
    awnA: '#7a5236', awnB: '#f6ecdc', sign: '#38251a',
  },
  souvenir: {
    wall: '#f0d6d0', wallShade: '#d4b3ac', trim: '#8a5460', roof: '#d98aa8', roofEdge: '#b2607f',
    awnA: '#e26b96', awnB: '#fff6fa', sign: '#5c2c42',
  },
  bathhouse: {
    wall: '#d8d3c2', wallShade: '#b9b3a0', trim: '#5a6b74', roof: '#7c8b95', roofEdge: '#5c6a73',
    awnA: '#4f93b8', awnB: '#f2fbff', sign: '#26414f',
  },
  sushi: {
    wall: '#e9e1cf', wallShade: '#c9c0ab', trim: '#33414a', roof: '#45535e', roofEdge: '#2c3840',
    awnA: '#2f6f9e', awnB: '#f7fbff', sign: '#1d2f3c',
  },
  western: {
    wall: '#e8cfb0', wallShade: '#caae8a', trim: '#6a4630', roof: '#9a4f3c', roofEdge: '#733626',
    awnA: '#a8473f', awnB: '#fbf0df', sign: '#43201a',
  },
  observatory: {
    wall: '#cfd8e4', wallShade: '#a9b5c5', trim: '#3c4c63', roof: '#4f6480', roofEdge: '#364861',
    awnA: '#3f6ca8', awnB: '#eef5ff', sign: '#1f2c44',
  },
  beef: {
    wall: '#e0bfa0', wallShade: '#c09c7c', trim: '#5a3320', roof: '#6d3a2a', roofEdge: '#4b2418',
    awnA: '#b03a2e', awnB: '#fdf1e2', sign: '#3d1710',
  },
  pension: {
    wall: '#f3e2cc', wallShade: '#d6c2a6', trim: '#8a6a4a', roof: '#c47a56', roofEdge: '#9c5738',
    awnA: '#e88a5a', awnB: '#fff8ee', sign: '#4f2e1d',
  },
  onsen: {
    wall: '#d6c7b5', wallShade: '#b5a591', trim: '#5a4636', roof: '#8c6b52', roofEdge: '#684c38',
    awnA: '#c2603e', awnB: '#fff3e6', sign: '#3a2518',
  },
  museum: {
    wall: '#e6e1d4', wallShade: '#c5beae', trim: '#6a6558', roof: '#8f8a7a', roofEdge: '#6b6658',
    awnA: '#7b7462', awnB: '#f8f5ec', sign: '#3a362c',
  },
  pool: {
    wall: '#bfe3ec', wallShade: '#96c9d6', trim: '#2f7f99', roof: '#3fa9c9', roofEdge: '#2b7f99',
    awnA: '#28a3c9', awnB: '#f0fcff', sign: '#134b5e',
  },
  garden: {
    wall: '#e7d4a8', wallShade: '#c8b485', trim: '#7a5a34', roof: '#c98a3c', roofEdge: '#9c6527',
    awnA: '#d9772f', awnB: '#fff5e2', sign: '#4a3518',
  },
  'marketing-office': {
    wall: '#dbe7f5', wallShade: '#b3c6de', trim: '#3c5a80', roof: '#4a7ab5', roofEdge: '#33597f',
    awnA: '#f0873c', awnB: '#fff6ea', sign: '#1f3a5c',
  },
  ski: {
    wall: '#dfe9f2', wallShade: '#bccbd9', trim: '#4f6b85', roof: '#6f94b8', roofEdge: '#4e7195',
    awnA: '#3f80c2', awnB: '#f4fbff', sign: '#1e3a57',
  },
  // Phase 13 — 자원 보관함 · 마케팅 사무실 (상점 공용 그리기 재사용)
  warehouse: {
    wall: '#c89a63', wallShade: '#a97b48', trim: '#6f4a28', roof: '#8f5c34', roofEdge: '#6b4224',
    awnA: '#e0a63a', awnB: '#fff3dd', sign: '#4a2c14',
  },
  marketingOffice: {
    wall: '#bfe0e8', wallShade: '#9cc5d0', trim: '#2f6f86', roof: '#3f9ab8', roofEdge: '#2c748d',
    awnA: '#f06292', awnB: '#fff5fa', sign: '#1f4452',
  },
  // 2027-01-03 (v2.1.120) — 🍻 주점 4종: 포장마차(붉은 천막) · 이자카야(등롱) · 바(네온) · 호프집(황금 맥주)
  pojangmacha: {
    wall: '#c9483c', wallShade: '#a3352d', trim: '#5c211b', roof: '#dd5a4a', roofEdge: '#a83a2e',
    awnA: '#e5493c', awnB: '#ffe9c4', sign: '#3d1410',
  },
  izakaya: {
    wall: '#6a4a34', wallShade: '#543827', trim: '#2c1a10', roof: '#7a2f28', roofEdge: '#571e1a',
    awnA: '#c0392b', awnB: '#fff0d0', sign: '#2a1510',
  },
  bar: {
    wall: '#3c3c58', wallShade: '#2d2d44', trim: '#16161f', roof: '#26263c', roofEdge: '#15152a',
    awnA: '#b84fd4', awnB: '#eafcff', sign: '#f7f0ff',
  },
  hof: {
    wall: '#d8a35e', wallShade: '#b8823f', trim: '#6b431f', roof: '#8a5a2c', roofEdge: '#613b1a',
    awnA: '#f2b632', awnB: '#fff8e3', sign: '#3a2410',
  },
};

/* ==========================================================================
   2027-01-02 — 간판 픽토그램 (건물 이름 글자가 빠진 간판 판의 주인공)
   사용자 지시: "건물에 텍스트가 빠져서 ... 으로 되어 있는데 디자인을 다 바꿔줘봐" —
   점 3개 대신 건물 종류마다 한눈에 알아보는 미니 그림 (커피컵 · 빵 · 상자 · 침대 · 깃발 등).
   좌표: 간판 가운데를 원점으로 한 -10..10 상자 (r = 반지름 배율 · 글자색 = look.sign).
   ========================================================================== */
function drawSignPictogram(
  ctx: CanvasRenderingContext2D,
  variant: string,
  cx: number,
  cy: number,
  r: number,
  look: ShopLook,
) {
  const ink = look.sign;
  const accent = look.awnA;
  const u = r / 10;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(u, u);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const steam = (sx: number, sy: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx - 2.3, sy - h * 0.4, sx, sy - h * 0.62);
    ctx.quadraticCurveTo(sx + 2.3, sy - h * 0.84, sx, sy - h);
    ctx.stroke();
  };
  const star = (sx: number, sy: number, rad: number) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? rad : rad * 0.45;
      const px = sx + Math.cos(a) * rr;
      const py = sy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  switch (variant) {
    case 'takeout-cafe': {
      // 테이크아웃 컵 + 빨대 + 김
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-5.4, -2.6); ctx.lineTo(5.4, -2.6); ctx.lineTo(4, 8.2); ctx.lineTo(-4, 8.2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6.6, -2.6); ctx.lineTo(6.6, -2.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4.4, -5.4); ctx.lineTo(4.4, -5.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1.8, -5.4); ctx.lineTo(5, -9); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-4.9, 0.4); ctx.lineTo(4.9, 0.4); ctx.lineTo(4.5, 3.4); ctx.lineTo(-4.5, 3.4);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'drip-coffee': {
      // 통 원두 + 김
      ctx.save();
      ctx.rotate(-0.45);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.ellipse(0, 1.2, 5.2, 7.2, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.bezierCurveTo(2.8, -1.5, -2.8, 3, 0, 7.4); ctx.stroke();
      ctx.restore();
      break;
    }
    case 'sandwich': {
      // 세모 샌드위치
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-8.6, 6.2); ctx.lineTo(0, -7.2); ctx.lineTo(8.6, 6.2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5.2, 2.4); ctx.lineTo(5.2, 2.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3.2, 2.4); ctx.quadraticCurveTo(-2.2, 0.4, -1.2, 2.4); ctx.stroke();
      break;
    }
    case 'bakery': {
      // 갓 구운 빵 + 칼집
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-8.4, 4.2);
      ctx.quadraticCurveTo(-8.4, -5.6, 0, -5.6);
      ctx.quadraticCurveTo(8.4, -5.6, 8.4, 4.2);
      ctx.quadraticCurveTo(0, 8.2, -8.4, 4.2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      for (const dx of [-3.6, 0, 3.6]) {
        ctx.beginPath(); ctx.moveTo(dx - 1.5, -1.6); ctx.lineTo(dx + 1.5, 1.8); ctx.stroke();
      }
      break;
    }
    case 'korean': {
      // 밥그릇 + 김
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-7.2, 0.4); ctx.quadraticCurveTo(-7.2, 7.6, 0, 7.6); ctx.quadraticCurveTo(7.2, 7.6, 7.2, 0.4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.6, 0.4); ctx.lineTo(8.6, 0.4); ctx.stroke();
      steam(-2.8, -2.4, 4.4); steam(2.2, -2.8, 5);
      break;
    }
    case 'pork': {
      // 꼬치구이
      ctx.beginPath(); ctx.moveTo(-8.8, 7.6); ctx.lineTo(8.8, -7.6); ctx.stroke();
      ctx.fillStyle = accent;
      for (const [px, py] of [[-4.2, 3.4], [0, -0.2], [4.2, -3.8]] as const) {
        ctx.beginPath(); ctx.ellipse(px, py, 3.3, 2.7, -0.78, 0, TAU); ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'beef': {
      // 스테이크
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.ellipse(0, 1, 8.2, 5.9, -0.16, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3.6, -1.2); ctx.quadraticCurveTo(0, 1.4, 3.8, -0.8); ctx.stroke();
      break;
    }
    case 'chinese': {
      // 탑 지붕 + 처마 기둥
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-9, -1.4); ctx.lineTo(0, -8.4); ctx.lineTo(9, -1.4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6.2, -1.4); ctx.lineTo(-6.2, 7); ctx.moveTo(6.2, -1.4); ctx.lineTo(6.2, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.4, 7.6); ctx.lineTo(8.4, 7.6); ctx.stroke();
      break;
    }
    case 'sushi': {
      // 초밥 (니기리)
      ctx.fillStyle = '#fff8e9';
      ctx.beginPath(); rrPath(ctx, -6.2, -0.6, 12.4, 6.4, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.ellipse(0, -2.2, 7.4, 3.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2.4, -3.4); ctx.lineTo(2.4, -2.6); ctx.stroke();
      break;
    }
    case 'western': {
      // 접시 + 포크와 나이프
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.ellipse(0, 1, 7.4, 4.6, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8e9';
      ctx.beginPath(); ctx.ellipse(0, 1, 4.2, 2.4, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = ink;
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(-9, 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(-10.6, -5); ctx.moveTo(-9, -8); ctx.lineTo(-7.4, -5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9.2, -8); ctx.lineTo(9.2, 8); ctx.stroke();
      break;
    }
    case 'souvenir': {
      // 선물 상자 + 리본
      ctx.fillStyle = accent;
      ctx.beginPath(); rrPath(ctx, -6.4, -1.4, 12.8, 8.6, 1.6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); rrPath(ctx, -7.4, -4.4, 14.8, 3.6, 1.6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -4.4); ctx.lineTo(0, 7.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(-2.4, -6.4, 2, 0.2, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(2.4, -6.4, 2, -Math.PI * 0.5, Math.PI * 0.8); ctx.stroke();
      break;
    }
    case 'bathhouse': {
      // 욕조 + 김
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-8.2, 1.6); ctx.lineTo(8.2, 1.6); ctx.lineTo(6.2, 7.8); ctx.lineTo(-6.2, 7.8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.2, 1.6); ctx.lineTo(8.2, 1.6); ctx.stroke();
      steam(-4.2, -1, 4.6); steam(0, -1.4, 5.2); steam(4.2, -1, 4.6);
      break;
    }
    case 'onsen': {
      // 온천 — 연못 + 김 3줄기
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.ellipse(0, 5.6, 8.2, 3.2, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 5.6, 4.4, 1.5, 0, 0, TAU); ctx.stroke();
      steam(-4.6, -0.4, 5.2); steam(0, -1.2, 6); steam(4.6, -0.4, 5.2);
      break;
    }
    case 'pension': {
      // 침대 + 베개 + 별
      ctx.fillStyle = accent;
      ctx.beginPath(); rrPath(ctx, -8, 1.2, 16, 4.6, 1.6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, -5.6); ctx.lineTo(-8, 5.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -1.4); ctx.lineTo(8, 5.8); ctx.stroke();
      ctx.fillStyle = '#fff8e9';
      ctx.beginPath(); rrPath(ctx, -6.6, -2.4, 5.6, 3.4, 1.4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      star(3.4, -4.6, 3.2);
      break;
    }
    case 'observatory': {
      // 돔 전망대 + 망원경 + 별
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(0, 3.4, 8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.6, 3.4); ctx.lineTo(8.6, 3.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, 3.4); ctx.lineTo(-5, 7.8); ctx.moveTo(5, 3.4); ctx.lineTo(5, 7.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.6, 7.8); ctx.lineTo(8.6, 7.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2.6, -1.6); ctx.lineTo(4.4, -6); ctx.stroke();
      ctx.fillStyle = ink;
      star(6.4, -7.4, 2.2);
      break;
    }
    case 'museum': {
      // 고전 건물 — 박공 + 기둥 3개
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-9.2, -1.8); ctx.lineTo(0, -8.2); ctx.lineTo(9.2, -1.8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.4, 7.8); ctx.lineTo(8.4, 7.8); ctx.moveTo(-7, 5.8); ctx.lineTo(7, 5.8); ctx.stroke();
      for (const px of [-4.8, 0, 4.8]) {
        ctx.beginPath(); ctx.moveTo(px, -0.6); ctx.lineTo(px, 5.2); ctx.stroke();
      }
      break;
    }
    case 'pool': {
      // 여름 빠지 — 파라솔 + 물결
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(0, 0.8, 8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0.8); ctx.lineTo(0, 6.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8.6, 7.6); ctx.quadraticCurveTo(-6.4, 5.6, -4.2, 7.6); ctx.quadraticCurveTo(-2, 9.6, 0.2, 7.6); ctx.stroke();
      break;
    }
    case 'garden': {
      // 가을 식물원 — 단풍 꽃
      ctx.fillStyle = accent;
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i * TAU) / 5;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 5, -1.4 + Math.sin(a) * 5, 3.1, 0, TAU); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(0, -1.4, 2.4, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(0, 2.6); ctx.lineTo(0, 8.4); ctx.stroke();
      break;
    }
    case 'ski': {
      // 겨울 스키장 — 눈 덮인 산
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-9.4, 7.6); ctx.lineTo(-1, -7.6); ctx.lineTo(7.6, 7.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(-4.6, -1); ctx.lineTo(-1, -7.6); ctx.lineTo(2.8, -1.2); ctx.lineTo(0.6, 0); ctx.lineTo(-1.2, -1.6); ctx.closePath(); ctx.fill();
      break;
    }
    case 'marketing-office': {
      // 확성기 + 소리
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-8.4, -1.6); ctx.lineTo(2.6, -6.2); ctx.lineTo(2.6, 4.6); ctx.lineTo(-8.4, 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5.8, 0.4); ctx.lineTo(-4.6, 5.2); ctx.lineTo(-1.6, 4.4); ctx.stroke();
      ctx.beginPath(); ctx.arc(4.4, -0.8, 3.4, -0.7, 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(4.4, -0.8, 6, -0.6, 0.6); ctx.stroke();
      break;
    }
    case 'pojangmacha': {
      // 포장마차 — 어묵 꼬치 + 김
      ctx.beginPath(); ctx.moveTo(-8.8, 8.2); ctx.lineTo(8.8, -8.2); ctx.stroke();
      ctx.fillStyle = accent;
      for (const [px, py] of [[-4.2, 3.8], [0, 0], [4.2, -3.8]] as const) {
        ctx.beginPath(); ctx.ellipse(px, py, 3.4, 2.5, -0.78, 0, TAU); ctx.fill(); ctx.stroke();
      }
      steam(-5.4, -3.2, 4.6); steam(2.8, -6, 4.2);
      break;
    }
    case 'izakaya': {
      // 이자카야 — 매달린 붉은 등롱
      ctx.fillStyle = accent;
      rrPath(ctx, -4.8, -5.8, 9.6, 12.6, 4.4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      rrPath(ctx, -5.8, -7.8, 11.6, 2.6, 1); ctx.fill();
      rrPath(ctx, -5.4, 6.6, 10.8, 2.4, 1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4.8, -0.8); ctx.lineTo(4.8, -0.8); ctx.moveTo(-4.8, 2.6); ctx.lineTo(4.8, 2.6); ctx.stroke();
      break;
    }
    case 'bar': {
      // 바 — 칵테일 마티니 잔 + 올리브
      ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(8, -6); ctx.lineTo(0, 2.4); ctx.closePath(); ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 2.4); ctx.lineTo(0, 7.6); ctx.moveTo(-4.4, 7.6); ctx.lineTo(4.4, 7.6); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(-2.2, -2.6, 1.8, 0, TAU); ctx.fill();
      ctx.strokeStyle = ink; ctx.beginPath(); ctx.moveTo(-2.2, -2.6); ctx.lineTo(5.2, -7.8); ctx.stroke();
      break;
    }
    case 'hof': {
      // 호프집 — 거품 넘치는 생맥주 머그컵
      ctx.fillStyle = accent;
      rrPath(ctx, -6.6, -4.2, 11.6, 12.2, 2.4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, -1); ctx.quadraticCurveTo(9.6, -0.4, 5, 5.6); ctx.stroke();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.arc(-4.4, -5.4, 2.4, 0, TAU); ctx.arc(-0.8, -6.4, 2.8, 0, TAU); ctx.arc(2.8, -5.4, 2.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = ink;
      ctx.beginPath(); ctx.moveTo(-4.4, 0.2); ctx.lineTo(2.4, 0.2); ctx.moveTo(-4.4, 3.4); ctx.lineTo(2.4, 3.4); ctx.stroke();
      break;
    }
    case 'warehouse':
    case 'marketingOffice': {
      // 저장고 — 나무 상자 + X자 버팀목
      ctx.fillStyle = accent;
      ctx.beginPath(); rrPath(ctx, -7.6, -5.4, 15.2, 13, 1.8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7.6, 0.2); ctx.lineTo(7.6, 0.2); ctx.moveTo(-6.8, -4.6); ctx.lineTo(6.8, 6.8); ctx.moveTo(6.8, -4.6); ctx.lineTo(-6.8, 6.8); ctx.stroke();
      break;
    }
    default: {
      star(0, 0, 7.4);
      break;
    }
  }
  ctx.restore();
}

/**
 * 2027-01-03 (v2.1.120) — 🏖 해수욕장: 모래사장 바닥을 덮지 않고 **모래 위에 직접** 펼치는 비치 소품!
 *  (사용자 요청 "해수욕장은 건물처럼 덮어씌우는 개념이 아니야 · 모래사장에서만 짓게 해")
 *  파라솔 · 비치 타월 · 튜브 · 서핑보드 · 줄 깃발 · 안전요원 망루 · 아치 간판 — 전부 투명하게 모래를 살려 그린다.
 *  가로(4×2) · 세로(2×4) 어느 방향이든 발자국(fw×fd) 비율에 맞춰 소품을 배치한다.
 */
function drawBeachResort(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const fw = p.fw ?? 4;
  const fd = p.fd ?? 2;
  const gx0 = p.gx0 ?? 0;
  const gy0 = p.gy0 ?? 0;
  const cx = iso(gx0 + fw / 2, gy0 + fd / 2).x;
  const cy = iso(gx0 + fw / 2, gy0 + fd / 2).y;
  const sway = Math.sin(t * 1.4 + p.seed) * 0.6;
  // 발자국 안의 비율 좌표(0~1) → 월드 좌표 (가로·세로 모두 대응)
  const fx = (u: number) => gx0 + fw * u;
  const fy = (v: number) => gy0 + fd * v;
  const at = (u: number, v: number, lift = 0) => {
    const q = iso(fx(u), fy(v));
    return { x: q.x, y: q.y - lift };
  };
  // ① 비치 타월 2장 (줄무늬) — 모래 위에 살포시
  const towel = (u: number, v: number, c1: string, c2: string) => {
    const q = at(u, v, 0.5);
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.transform(1, 0.55, -1, 0.55, 0, 0);
    ctx.fillStyle = 'rgba(90, 66, 30, 0.16)';
    rrPath(ctx, -6.6, -4.4, 13.2, 8.8, 2);
    ctx.fill();
    ctx.fillStyle = c1;
    rrPath(ctx, -6, -4, 12, 8, 2);
    ctx.fill();
    ctx.fillStyle = c2;
    for (let k = -5; k < 6; k += 3.2) ctx.fillRect(k, -4, 1.3, 8);
    ctx.restore();
  };
  towel(0.2, 0.74, '#ff8fa3', '#fff1e6');
  towel(0.74, 0.82, '#6ec6ff', '#ffffff');
  // ② 튜브 (도넛 링) — 타월 옆에 살짝 눕혀 빛난다
  {
    const q = at(0.4, 0.78, 1.6);
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.scale(1, 0.62);
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 4; k += 1) {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 6, k * (TAU / 4), k * (TAU / 4) + 0.42); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffe9d6';
    ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // ③ 서핑보드 2개 — 뒤쪽에 세워 둔 알록달록 보드
  const board = (u: number, v: number, fill: string, stripe: string, tilt: number) => {
    const q = at(u, v, 0);
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(90, 66, 30, 0.18)';
    ctx.beginPath(); ctx.ellipse(2.4, 2.2, 3.4, 3.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(0, -13, 3.6, 14, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = stripe;
    ctx.beginPath(); ctx.ellipse(0, -13, 1.0, 13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-1.4, -18, 0.9, 5.5, 0.1, 0, TAU); ctx.fill();
    ctx.restore();
  };
  board(0.08, 0.34, '#ffd166', '#ef476f', -0.16);
  board(0.13, 0.22, '#4cc9f0', '#ffffff', 0.1);
  // ④ 알록달록 파라솔 3개 — 모래 위에 직접 꽂힌 우산
  const umbrella = (u: number, v: number, colors: [string, string], poleH: number) => {
    const q = at(u, v, 0);
    ctx.fillStyle = 'rgba(70, 54, 24, 0.2)';
    ctx.beginPath(); ctx.ellipse(q.x + 3, q.y + 1.4, 11, 4.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f5f1e6';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(q.x + sway * 0.4, q.y - poleH);
    ctx.stroke();
    const topX = q.x + sway * 0.4;
    const topY = q.y - poleH;
    ctx.fillStyle = '#e8d9b8';
    ctx.beginPath(); ctx.arc(topX, topY - 1.6, 1.4, 0, TAU); ctx.fill();
    const R = 12.5;
    for (let k = 0; k < 6; k += 1) {
      const a0 = Math.PI + (k / 6) * Math.PI;
      const a1 = Math.PI + ((k + 1) / 6) * Math.PI;
      ctx.fillStyle = colors[k % 2];
      ctx.beginPath();
      ctx.moveTo(topX, topY + 0.8);
      ctx.lineTo(topX + Math.cos(a0) * R, topY + Math.sin(a0) * R * 0.78 + 2.2);
      ctx.quadraticCurveTo(topX + Math.cos((a0 + a1) / 2) * R * 1.02, topY + Math.sin((a0 + a1) / 2) * R * 0.78 - 1.2, topX + Math.cos(a1) * R, topY + Math.sin(a1) * R * 0.78 + 2.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.ellipse(topX - 4, topY - 4.6, 3.6, 1.7, -0.5, 0, TAU); ctx.fill();
  };
  umbrella(0.22, 0.42, ['#ff6b8a', '#fff6ea'], 24);
  umbrella(0.8, 0.56, ['#4cc9f0', '#fff6ea'], 21);
  umbrella(0.56, 0.3, ['#ffd166', '#fff6ea'], 20);
  // ⑤ 줄 깃발(가랜드) — 뒤쪽 기둥 2개 사이로 알록달록 삼각 깃발
  {
    const a = at(0.3, 0.12, 0);
    const b2 = at(0.7, 0.12, 0);
    const poleH = 27;
    ctx.strokeStyle = '#b07a45';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(a.x, a.y - poleH);
    ctx.moveTo(b2.x, b2.y); ctx.lineTo(b2.x, b2.y - poleH);
    ctx.stroke();
    ctx.strokeStyle = '#7a5a3a';
    ctx.lineWidth = 1.1;
    const midY = (a.y + b2.y) / 2 - poleH + 7;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - poleH + 2);
    ctx.quadraticCurveTo((a.x + b2.x) / 2, midY, b2.x, b2.y - poleH + 2);
    ctx.stroke();
    const cols = ['#ff6b6b', '#ffd166', '#4cc9f0', '#5cbf7a', '#ff8fb0', '#b388ff', '#ff9b3d'];
    for (let i = 1; i < 10; i += 1) {
      const k = i / 10;
      const qx = (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * ((a.x + b2.x) / 2) + k * k * b2.x;
      const qy = (1 - k) * (1 - k) * (a.y - poleH + 2) + 2 * (1 - k) * k * midY + k * k * (b2.y - poleH + 2);
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.moveTo(qx - 3.2, qy);
      ctx.lineTo(qx + 3.2, qy);
      ctx.lineTo(qx + sway * 0.5, qy + 7.2);
      ctx.closePath();
      ctx.fill();
    }
  }
  // ⑥ 안전요원 망루 — 뒤쪽 오른편 작은 목재 타워 (빨간 지붕 + 깃발)
  {
    const w0 = at(0.84, 0.26, 0);
    const towerH = 20;
    ctx.strokeStyle = '#a06a3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w0.x - 7, w0.y); ctx.lineTo(w0.x - 4.4, w0.y - towerH);
    ctx.moveTo(w0.x + 7, w0.y); ctx.lineTo(w0.x + 4.4, w0.y - towerH);
    ctx.moveTo(w0.x - 5, w0.y - 6); ctx.lineTo(w0.x + 5.4, w0.y - 14);
    ctx.moveTo(w0.x + 5, w0.y - 6); ctx.lineTo(w0.x - 5.4, w0.y - 14);
    ctx.stroke();
    // 플랫폼 + 난간
    ctx.fillStyle = '#c98f54';
    rrPath(ctx, w0.x - 8.4, w0.y - towerH - 3, 16.8, 4, 1.4);
    ctx.fill();
    ctx.strokeStyle = '#8a5a30';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w0.x - 7.4, w0.y - towerH - 3); ctx.lineTo(w0.x - 7.4, w0.y - towerH - 9);
    ctx.moveTo(w0.x + 7.4, w0.y - towerH - 3); ctx.lineTo(w0.x + 7.4, w0.y - towerH - 9);
    ctx.moveTo(w0.x - 7.4, w0.y - towerH - 8); ctx.lineTo(w0.x + 7.4, w0.y - towerH - 8);
    ctx.stroke();
    // 지붕 (빨강·흰 줄무늬)
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#e5493c' : '#fff7e6';
      ctx.beginPath();
      ctx.moveTo(w0.x - 9 + i * 4.5, w0.y - towerH - 9);
      ctx.lineTo(w0.x - 6.4 + i * 4.5, w0.y - towerH - 16);
      ctx.lineTo(w0.x - 1.9 + i * 4.5, w0.y - towerH - 16);
      ctx.lineTo(w0.x - 4.5 + i * 4.5, w0.y - towerH - 9);
      ctx.closePath();
      ctx.fill();
    }
    // 깃발
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(w0.x + 6.4, w0.y - towerH - 15);
    ctx.lineTo(w0.x + 6.4, w0.y - towerH - 26);
    ctx.stroke();
    ctx.fillStyle = '#ff7a59';
    ctx.beginPath();
    ctx.moveTo(w0.x + 6.4, w0.y - towerH - 26);
    ctx.lineTo(w0.x + 14 + sway * 1.2, w0.y - towerH - 23.6);
    ctx.lineTo(w0.x + 6.4, w0.y - towerH - 20.6);
    ctx.closePath();
    ctx.fill();
  }
  // ⑦ 작은 목재 아치 간판 (뒤쪽 가운데) + 파도 무늬
  {
    const aL = at(0.4, 0.16, 0);
    const aR = at(0.55, 0.16, 0);
    const h = 30;
    ctx.strokeStyle = '#b07a45';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(aL.x, aL.y); ctx.lineTo(aL.x, aL.y - h);
    ctx.moveTo(aR.x, aR.y); ctx.lineTo(aR.x, aR.y - h);
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(aL.x, aL.y - h);
    ctx.quadraticCurveTo((aL.x + aR.x) / 2, aL.y - h - 9, aR.x, aR.y - h);
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    const sx0 = (aL.x + aR.x) / 2;
    const sy0 = aL.y - h - 4;
    rrPath(ctx, sx0 - 8, sy0 - 5, 16, 9, 2);
    ctx.fill();
    ctx.strokeStyle = '#b07a45';
    ctx.lineWidth = 1;
    rrPath(ctx, sx0 - 8, sy0 - 5, 16, 9, 2);
    ctx.stroke();
    ctx.strokeStyle = '#3fa6d8';
    ctx.lineWidth = 1.1;
    for (const dy of [-1.4, 1.2]) {
      ctx.beginPath();
      ctx.moveTo(sx0 - 5, sy0 + dy);
      ctx.quadraticCurveTo(sx0 - 2.5, sy0 + dy - 1.6, sx0, sy0 + dy);
      ctx.quadraticCurveTo(sx0 + 2.5, sy0 + dy + 1.6, sx0 + 5, sy0 + dy);
      ctx.stroke();
    }
  }
  // ⑧ 반짝이는 바닷바람 포인트
  const sp = 0.5 + 0.5 * Math.sin(t * 2.1 + p.seed);
  ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.4 * sp).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(cx - 12 + sway, cy - 26, 1.1 + sp * 0.5, 0, TAU);
  ctx.arc(cx + 15 - sway, cy - 18, 0.9 + sp * 0.4, 0, TAU);
  ctx.fill();
}

function drawShop(ctx: CanvasRenderingContext2D, p: PropDef, v: IslandViewState) {
  const fw = p.fw ?? 2;
  const fd = p.fd ?? 2;
  const hBase = p.h ?? 30;
  // 2027-01-02 — "가게 건물은 좀 커져도 되니까 건물을 진짜 이쁘게": 발자국(격자)은 그대로 두고 그리는 키를 1.24배로
  const h = shopVisualHeight(hBase);
  const variant = p.variant ?? 'takeout-cafe';
  const look = SHOP_LOOKS[variant] ?? SHOP_LOOKS['takeout-cafe'];
  const c = boxCorners(p.x, p.y, fw, fd);
  const e = 0.22; // 처마 오버행 (칸) — 지붕이 벽 밖으로 살짝 나온다
  const busy =
    (p.buildingId !== undefined && (v.busyShopIds ?? []).includes(p.buildingId)) ||
    (variant === 'takeout-cafe' && v.cafeBusy);
  const offSeason = p.buildingId !== undefined && (v.offSeasonIds ?? []).includes(p.buildingId);
  const glass = offSeason ? '#cfd6dc' : busy ? '#fffbe4' : '#ffe9b4';
  const t = v.time;

  // 땅 그림자 (처마 그늘까지 조금 넉넉하게)
  ctx.fillStyle = 'rgba(20, 70, 55, 0.24)';
  ctx.beginPath();
  ctx.moveTo(c.top.x + 5, c.top.y + 6);
  ctx.lineTo(c.right.x + 8, c.right.y + 6);
  ctx.lineTo(c.bt.x + 4, c.bt.y + 8);
  ctx.lineTo(c.left.x - 6, c.left.y + 6);
  ctx.closePath();
  ctx.fill();

  /* ---------- 오른쪽(+gx) 벽면 ---------- */
  ctx.save();
  ctx.transform(-HW, HH, 0, -1, c.right.x, c.right.y);
  ctx.fillStyle = look.wallShade;
  ctx.fillRect(0, 0, fd, h);
  // 벽 패널 결
  ctx.fillStyle = 'rgba(60, 34, 14, 0.18)';
  for (let u = 0.3; u < fd; u += 0.3) ctx.fillRect(u, 3.2, 0.028, h - 5.4);
  // 하단 석재 터
  ctx.fillStyle = 'rgba(255, 244, 226, 0.16)';
  ctx.fillRect(0, 0, fd, 3.2);
  ctx.fillStyle = 'rgba(40, 24, 10, 0.24)';
  ctx.fillRect(0, 3.2, fd, 0.45);
  // 측면 창 — 나무 틀 + 유리 + 반사광
  const swN = fd >= 1.8 ? 2 : 1;
  for (let k = 0; k < swN; k += 1) {
    const su = (fd / swN) * (k + 0.5) - 0.3;
    const sv = h * 0.46;
    ctx.fillStyle = look.trim;
    rrPath(ctx, su - 0.05, sv - 0.5, 0.72, h * 0.32 + 1.0, 1.2);
    ctx.fill();
    ctx.fillStyle = glass;
    rrPath(ctx, su + 0.03, sv, 0.56, h * 0.32 - 0.1, 0.8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.moveTo(su + 0.1, sv + h * 0.3);
    ctx.lineTo(su + 0.26, sv + h * 0.3);
    ctx.lineTo(su + 0.44, sv + 0.4);
    ctx.lineTo(su + 0.3, sv + 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = look.trim;
    ctx.fillRect(su + 0.3, sv, 0.04, h * 0.32 - 0.1);
  }
  // 배수관
  ctx.fillStyle = look.roofEdge;
  ctx.fillRect(fd - 0.12, 2.6, 0.08, h - 5.4);
  // 처마 그늘
  ctx.fillStyle = 'rgba(30, 16, 6, 0.30)';
  ctx.fillRect(0, h - 2.8, fd, 2.8);
  // 위에서 비치는 살짝 밝은 벽
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(0, h * 0.45, fd, h * 0.5);
  ctx.restore();

  /* ---------- 앞(+gy) 벽면 ---------- */
  ctx.save();
  ctx.transform(HW, HH, 0, -1, c.left.x, c.left.y);
  ctx.fillStyle = look.wall;
  ctx.fillRect(0, 0, fw, h);
  // 세로 판자 결
  ctx.fillStyle = 'rgba(120, 74, 38, 0.16)';
  for (let u = 0.36; u < fw; u += 0.36) ctx.fillRect(u, 3.4, 0.028, h - 6.2);
  // 하단 석재 터 + 밝은 턱
  ctx.fillStyle = look.wallShade;
  ctx.fillRect(0, 0, fw, 3.3);
  ctx.fillStyle = 'rgba(255, 246, 230, 0.42)';
  ctx.fillRect(0, 3.3, fw, 0.5);
  // 모서리 기둥
  ctx.fillStyle = look.trim;
  ctx.fillRect(0, 3.3, 0.14, h - 3.3);
  ctx.fillRect(fw - 0.14, 3.3, 0.14, h - 3.3);
  // 층 구분 띠 (2층집 느낌)
  const twoStory = h >= 36;
  const floorY = Math.round(h * 0.56);
  if (twoStory) {
    ctx.fillStyle = look.trim;
    ctx.fillRect(0, floorY, fw, 0.9);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.fillRect(0, floorY + 0.9, fw, 0.28);
    // 2층 작은 창 2개
    const n2 = fw >= 2 ? 2 : 1;
    for (let k = 0; k < n2; k += 1) {
      const u2 = (fw / n2) * (k + 0.5) - (n2 === 2 ? 0.24 : 0.2);
      const w2 = n2 === 2 ? 0.48 : 0.4;
      ctx.fillStyle = look.trim;
      rrPath(ctx, u2 - 0.04, floorY + 2.0, w2 + 0.08, h - floorY - 4.0, 1.1);
      ctx.fill();
      ctx.fillStyle = glass;
      rrPath(ctx, u2 + 0.02, floorY + 2.3, w2, h - floorY - 4.6, 0.8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.moveTo(u2 + 0.07, floorY + 2.3 + (h - floorY - 4.6) * 0.9);
      ctx.lineTo(u2 + 0.2, floorY + 2.3 + (h - floorY - 4.6) * 0.9);
      ctx.lineTo(u2 + 0.36, floorY + 2.4);
      ctx.lineTo(u2 + 0.26, floorY + 2.4);
      ctx.closePath();
      ctx.fill();
      // 창 아래 작은 화분 상자
      ctx.fillStyle = '#8a5a30';
      ctx.fillRect(u2 - 0.02, floorY + 1.5, w2 + 0.04, 0.55);
      ctx.fillStyle = '#4fae62';
      ctx.fillRect(u2 + 0.02, floorY + 1.9, w2 - 0.04, 0.42);
      ctx.fillStyle = k % 2 === 0 ? '#ff6b8a' : '#ffd15c';
      ctx.beginPath();
      ctx.arc(u2 + w2 * 0.3, floorY + 2.2, 0.07, 0, TAU);
      ctx.arc(u2 + w2 * 0.72, floorY + 2.15, 0.06, 0, TAU);
      ctx.fill();
    }
  }

  // 서비스 창 (1층)
  const hasDoor = fw >= 1.6;
  const doorW = hasDoor ? Math.min(0.62, fw * 0.28) : 0;
  const doorU = fw - doorW - 0.12;
  const winU = hasDoor ? 0.2 : Math.max(0.1, fw * 0.14);
  const winW = hasDoor ? Math.max(0.5, doorU - winU - 0.12) : Math.max(0.5, fw - winU * 2);
  const winV = 5.4;
  const winH = Math.max(10, Math.min(floorY - 6.2, h * 0.36));
  // 창틀 (나무 프레임)
  ctx.fillStyle = look.trim;
  rrPath(ctx, winU - 0.09, winV - 0.9, winW + 0.18, winH + 1.9, 1.2);
  ctx.fill();
  ctx.fillStyle = look.wall;
  // 창 안 유리
  ctx.fillStyle = glass;
  ctx.fillRect(winU, winV, winW, winH);
  // 유리 반짝임 (사선 하이라이트 2줄)
  ctx.save();
  ctx.beginPath();
  ctx.rect(winU, winV, winW, winH);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.moveTo(winU + winW * 0.16, winV); ctx.lineTo(winU + winW * 0.36, winV);
  ctx.lineTo(winU + winW * 0.08, winV + winH); ctx.lineTo(winU - winW * 0.1, winV + winH);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(winU + winW * 0.56, winV); ctx.lineTo(winU + winW * 0.64, winV);
  ctx.lineTo(winU + winW * 0.36, winV + winH); ctx.lineTo(winU + winW * 0.28, winV + winH);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 창살 (세로 기둥 1~2개)
  const mull = winW >= 1.2 ? 2 : 1;
  ctx.fillStyle = look.trim;
  for (let k = 1; k <= mull; k += 1) ctx.fillRect(winU + (winW * k) / (mull + 1) - 0.025, winV, 0.05, winH);
  // 선반·진열
  ctx.fillStyle = 'rgba(150, 95, 45, 0.42)';
  ctx.fillRect(winU, winV + winH * 0.55, winW, 0.5);
  const shelfCount = Math.max(2, Math.round(winW * 2));
  for (let k = 0; k < shelfCount; k += 1) {
    const ju = winU + winW * ((k + 0.5) / shelfCount);
    const jr = Math.min(0.13, winW / (shelfCount * 3));
    ctx.fillStyle = k % 2 === 0 ? look.awnA : look.trim;
    ctx.beginPath();
    ctx.ellipse(ju, winV + winH * 0.78, jr, 2.4, 0, 0, TAU);
    ctx.fill();
  }
  // 창 아래 화분 상자
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(winU - 0.06, winV - 1.35, winW + 0.12, 0.6);
  ctx.fillStyle = '#3f9a58';
  ctx.fillRect(winU, winV - 0.95, winW, 0.42);
  ctx.fillStyle = look.awnA;
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    ctx.arc(winU + winW * (0.2 + k * 0.3), winV - 0.75, 0.07, 0, TAU);
    ctx.fill();
  }
  // 문 — 나무 프레임 + 유리 + 손잡이 + 문 앞 계단
  if (hasDoor) {
    const dv = 3.35;
    const dh = Math.min(h * 0.44, floorY - 5.2 + 2);
    ctx.fillStyle = look.trim;
    rrPath(ctx, doorU - 0.05, dv - 0.15, doorW + 0.1, dh + 0.3, 1.1);
    ctx.fill();
    ctx.fillStyle = look.roofEdge;
    ctx.fillRect(doorU + 0.02, dv, doorW - 0.04, dh);
    // 문 유리창
    ctx.fillStyle = glass;
    rrPath(ctx, doorU + 0.1, dv + dh * 0.45, doorW - 0.2, dh * 0.48, 0.8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.moveTo(doorU + 0.14, dv + dh * 0.45 + dh * 0.4);
    ctx.lineTo(doorU + 0.22, dv + dh * 0.45 + dh * 0.4);
    ctx.lineTo(doorU + 0.34, dv + dh * 0.5);
    ctx.lineTo(doorU + 0.26, dv + dh * 0.5);
    ctx.closePath();
    ctx.fill();
    // 손잡이
    ctx.fillStyle = '#ffd977';
    ctx.beginPath();
    ctx.arc(doorU + doorW - 0.13, dv + dh * 0.42, 0.06, 0, TAU);
    ctx.fill();
    // 문 앞 계단
    ctx.fillStyle = '#d6cbb8';
    ctx.fillRect(doorU - 0.08, 0, doorW + 0.16, 3.3);
  }

  // 차양 (줄무늬 패브릭 + 스캘럽 끝 + 그림자)
  const awY = twoStory ? floorY + 0.5 : Math.round(h * 0.63);
  const awH = Math.min(8.4, h * 0.22);
  const stripes = Math.max(4, Math.round(fw / 0.26));
  const sw = fw / stripes;
  // 차양이 벽에 드리우는 그림자
  ctx.fillStyle = 'rgba(50, 28, 10, 0.20)';
  ctx.fillRect(0, awY - awH - 0.6, fw, awH);
  for (let k = 0; k < stripes; k += 1) {
    const u0 = k * sw;
    ctx.fillStyle = k % 2 === 0 ? look.awnA : look.awnB;
    ctx.fillRect(u0, awY, sw, awH);
    ctx.beginPath();
    ctx.ellipse(u0 + sw / 2, awY, sw / 2, 2.2, 0, 0, TAU);
    ctx.fill();
  }
  // 차양 윗부분 하이라이트 띠와 아래 그늘
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(0, awY + awH - 1.4, fw, 0.7);
  ctx.fillStyle = 'rgba(60, 34, 14, 0.18)';
  ctx.fillRect(0, awY + awH - 0.6, fw, 0.6);
  // 차양 지지대
  ctx.fillStyle = look.trim;
  ctx.fillRect(0, awY + awH - 0.2, 0.07, awH * 0.7);
  ctx.fillRect(fw - 0.07, awY + awH - 0.2, 0.07, awH * 0.7);

  // 처마 그늘 (벽 맨 위)
  ctx.fillStyle = 'rgba(30, 16, 6, 0.30)';
  ctx.fillRect(0, h - 2.6, fw, 2.6);
  ctx.restore();

  // 손님이 있으면 김이 모락모락
  if (busy) {
    const win = propWindowCenter(p);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      const phase = (t * 0.55 + i * 0.37) % 1;
      const sx = win.x - 8 + i * 8;
      const sy = win.y - 34 - phase * 16;
      ctx.globalAlpha = (1 - phase) * 0.7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 3 * Math.sin(t * 2 + i), sy - 4, sx, sy - 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 지붕 (처마 돌출 + 기와 결 + 용마루 + 굴뚝) ---------- */
  ctx.save();
  ctx.transform(HW, HH, -HW, HH, c.top.x, c.top.y - h);
  const ru0 = -e;
  const rv0 = -e;
  const rw = fw + e * 2;
  const rd = fd + e * 2;
  ctx.fillStyle = look.roof;
  ctx.fillRect(ru0, rv0, rw, rd);
  // 기와 줄 — 가로 방향 음영/하이라이트 줄
  for (let vv = rv0 + 0.12; vv < rv0 + rd; vv += 0.22) {
    ctx.fillStyle = 'rgba(40, 24, 10, 0.16)';
    ctx.fillRect(ru0 + 0.06, vv, rw - 0.12, 0.055);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(ru0 + 0.06, vv + 0.055, rw - 0.12, 0.05);
  }
  // 기와 마루 골 — 세로 방향 줄
  for (let uu = ru0 + 0.16; uu < ru0 + rw; uu += 0.24) {
    ctx.fillStyle = 'rgba(40, 24, 10, 0.10)';
    ctx.fillRect(uu, rv0 + 0.08, 0.04, rd - 0.16);
  }
  // 용마루 — 지붕 가운데를 가로지르는 둥근 마루 (밑그림 + 하이라이트)
  const ridgeAlongU = fw >= fd;
  if (ridgeAlongU) {
    const vc = rv0 + rd * 0.5;
    ctx.fillStyle = look.roofEdge;
    ctx.fillRect(ru0 + 0.16, vc - 0.16, rw - 0.32, 0.32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fillRect(ru0 + 0.2, vc - 0.1, rw - 0.4, 0.08);
  } else {
    const uc = ru0 + rw * 0.5;
    ctx.fillStyle = look.roofEdge;
    ctx.fillRect(uc - 0.16, rv0 + 0.16, 0.32, rd - 0.32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fillRect(uc - 0.1, rv0 + 0.2, 0.08, rd - 0.4);
  }
  // 처마 끝 테두리 (fascia) — 어두운 선 + 안쪽 밝은 띠
  ctx.strokeStyle = look.roofEdge;
  ctx.lineWidth = 0.11;
  ctx.strokeRect(ru0 + 0.02, rv0 + 0.02, rw - 0.04, rd - 0.04);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 0.05;
  ctx.strokeRect(ru0 + 0.12, rv0 + 0.12, rw - 0.24, rd - 0.24);
  ctx.restore();

  // 굴뚝 — 지붕 위 작은 벽돌 굴뚝 (지붕 윗면에 서서 연기)
  if (fw >= 1.6) {
    const cgx = (p.gx0 ?? 0) + fw * 0.74;
    const cgy = (p.gy0 ?? 0) + fd * 0.26;
    const cb = iso(cgx, cgy);
    const topY = cb.y - h - 13;
    const cw2 = 4.6;
    // 왼쪽 면
    ctx.fillStyle = look.wallShade;
    ctx.beginPath();
    ctx.moveTo(cb.x - cw2, topY + 4); ctx.lineTo(cb.x, topY + 7.5); ctx.lineTo(cb.x, cb.y - h + 2); ctx.lineTo(cb.x - cw2, cb.y - h - 1.5);
    ctx.closePath(); ctx.fill();
    // 오른쪽 면
    ctx.fillStyle = look.wall;
    ctx.beginPath();
    ctx.moveTo(cb.x, topY + 7.5); ctx.lineTo(cb.x + cw2, topY + 4); ctx.lineTo(cb.x + cw2, cb.y - h - 1.5); ctx.lineTo(cb.x, cb.y - h + 2);
    ctx.closePath(); ctx.fill();
    // 굴뚝 뚜껑
    ctx.fillStyle = look.roofEdge;
    ctx.beginPath();
    ctx.moveTo(cb.x, topY + 1.4); ctx.lineTo(cb.x + cw2 + 1, topY + 4); ctx.lineTo(cb.x, topY + 7.4); ctx.lineTo(cb.x - cw2 - 1, topY + 4);
    ctx.closePath(); ctx.fill();
    // 연기 (가게가 바쁠 때)
    if (busy) {
      ctx.fillStyle = 'rgba(255, 252, 244, 0.6)';
      for (let k = 0; k < 2; k += 1) {
        const ph = (t * 0.4 + k * 0.5) % 1;
        ctx.globalAlpha = (1 - ph) * 0.55;
        ctx.beginPath();
        ctx.arc(cb.x + Math.sin(t * 1.4 + k) * 2.2, topY + 1 - ph * 12, 2.2 + ph * 2.6, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- 지붕 간판 ---------- */
  const gx0 = p.gx0 ?? 0;
  const gy0 = p.gy0 ?? 0;
  const leftBase = iso(gx0 + 0.04, gy0 + fd - 0.04);
  const faceW = fw * HW;
  const signW = Math.max(50, faceW - 2);
  const over = Math.max(0, signW - faceW) / 2;
  const signH = 27;
  const signTop = { x: leftBase.x - over, y: leftBase.y - (h + 30) - over * (HH / HW) };
  // 2027-01-02 사용자 요청 "건물마다 가게이름 텍스트 안넣어도 돼" — 간판 판(장식 그림)은 그대로 두고 가게 이름 글자만 뺀다
  ctx.save();
  ctx.transform(1, HH / HW, 0, 1, signTop.x, signTop.y);
  // 간판 지지 기둥
  ctx.fillStyle = look.trim;
  ctx.fillRect(signW * 0.12, signH - 1, 2.8, 11);
  ctx.fillRect(signW * 0.85, signH - 1, 2.8, 11);
  // 간판 판 + 위 작은 처마
  ctx.fillStyle = look.trim;
  rrPath(ctx, -1, -2.6, signW + 2, signH + 3.4, 2.2);
  ctx.fill();
  ctx.fillStyle = '#fff8e9';
  rrPath(ctx, 2.0, 2.0, signW - 4.0, signH - 4.0, 1.6);
  ctx.fill();
  ctx.fillStyle = look.awnA;
  ctx.fillRect(3.2, signH - 5.2, signW - 6.4, 2.2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(3.2, signH - 3.0, signW - 6.4, 0.6);
  // 픽토그램 — 건물 종류별 귀여운 미니 그림 (텍스트 없음)
  ctx.strokeStyle = 'rgba(120, 80, 34, 0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(3.4, 3.4, signW - 6.8, signH - 9.4);
  drawSignPictogram(ctx, variant, signW / 2, signH / 2 - 1.2, 9.8, look);
  // 전구 점 2개
  ctx.fillStyle = busy ? '#ffd75e' : 'rgba(150, 105, 50, 0.55)';
  for (const bx of [signW * 0.09, signW * 0.91]) {
    ctx.beginPath();
    ctx.arc(bx, signH - 6.6, 1.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Phase 10 — 펜션 숙박 인원 배지 (숙박 중인 팀)
  const stayN = p.buildingId ? v.stayCounts?.[p.buildingId] ?? 0 : 0;
  if (stayN > 0) {
    const win = propWindowCenter(p);
    ctx.save();
    ctx.fillStyle = 'rgba(38, 56, 92, 0.86)';
    rrPath(ctx, win.x - 26, win.y - 74, 54, 18, 8);
    ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 10px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
    ctx.fillText(`🛏 ${stayN}팀`, win.x + 1, win.y - 64.5, 50);
    ctx.restore();
  }

  // Phase 10 — 비시즌 휴업 팻말 (시즌 한정 시설 — 자리 유지 · 유지비·평판 감점 없음)
  if (offSeason && p.buildingId) {
    drawOffSeasonSign(ctx, p, v.offSeasonLabel ?? '시즌 휴업');
  }

  // 2027-01-03 (v2.1.120) — 🍻 주점 4종 특색 장식: 붉은 천막(포장마차) · 등롱(이자카야·포장마차) · 네온(바) · 전구줄(호프집)
  if (variant === 'pojangmacha' || variant === 'izakaya' || variant === 'bar' || variant === 'hof') {
    const pubNight = dockNightFactor(v);
    const along = (k: number, lift: number) => {
      const q = iso(gx0 + 0.08 + (fw - 0.16) * k, gy0 + fd - 0.04);
      return { x: q.x, y: q.y - lift };
    };
    if (variant === 'pojangmacha') {
      // 붉은 비닐 천막 차양 — 앞벽 위로 뻗은 포장마차 지붕
      const a0 = along(0, h * 1.24 + 4);
      const a1 = along(1, h * 1.24 + 4);
      ctx.fillStyle = 'rgba(30, 10, 8, 0.28)';
      ctx.beginPath();
      ctx.moveTo(a0.x, a0.y + 2); ctx.lineTo(a1.x, a1.y + 2); ctx.lineTo(a1.x + 10, a1.y + 16); ctx.lineTo(a0.x - 10, a0.y + 16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d9453c';
      ctx.beginPath();
      ctx.moveTo(a0.x - 4, a0.y - 4); ctx.lineTo(a1.x + 4, a1.y - 4); ctx.lineTo(a1.x + 12, a1.y + 10); ctx.lineTo(a0.x - 12, a0.y + 10);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 226, 186, 0.75)';
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 4; i += 1) {
        const m0 = along(i / 4, h * 1.24 + 4);
        ctx.beginPath();
        ctx.moveTo(m0.x, m0.y - 3);
        ctx.lineTo(m0.x + (i < 2 ? -8 : 8) * (i === 2 ? 0 : 1) + (i === 1 ? -6 : i === 3 ? 6 : 0), m0.y + 9);
        ctx.stroke();
      }
    }
    if (variant === 'izakaya' || variant === 'pojangmacha') {
      // 처마에 매달린 붉은 등롱 2개 (밤에는 은은한 불빛)
      for (const k of [0.2, 0.8]) {
        const q = along(k, h * 1.24 - 2);
        ctx.strokeStyle = '#2a1710';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x, q.y + 5); ctx.stroke();
        ctx.fillStyle = variant === 'izakaya' ? '#e5493c' : '#ff9b3d';
        rrPath(ctx, q.x - 4.4, q.y + 5, 8.8, 10.6, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 240, 190, 0.85)';
        rrPath(ctx, q.x - 2.4, q.y + 7.2, 4.8, 6.2, 2.2);
        ctx.fill();
        ctx.fillStyle = '#2a1710';
        rrPath(ctx, q.x - 5.0, q.y + 3.8, 10.0, 1.8, 0.8);
        ctx.fill();
        rrPath(ctx, q.x - 4.4, q.y + 15.2, 8.8, 1.6, 0.7);
        ctx.fill();
        if (pubNight > 0.05) {
          const g = ctx.createRadialGradient(q.x, q.y + 10, 0, q.x, q.y + 10, 20);
          g.addColorStop(0, `rgba(255, 150, 90, ${(0.55 * pubNight).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 150, 90, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(q.x, q.y + 10, 20, 0, TAU);
          ctx.fill();
        }
      }
    }
    if (variant === 'bar') {
      // 네온 간판 빛 — 마젠타·시안 네온 테두리 + 밤에 번지는 발광
      const sW = Math.max(50, fw * HW - 2);
      const sTop = { x: leftBase.x - Math.max(0, sW - fw * HW) / 2, y: leftBase.y - (h + 30) };
      ctx.save();
      ctx.transform(1, HH / HW, 0, 1, sTop.x, sTop.y);
      ctx.shadowColor = '#ff5be0';
      ctx.shadowBlur = 8 + pubNight * 12;
      ctx.strokeStyle = '#ff7ae6';
      ctx.lineWidth = 1.8;
      rrPath(ctx, 1.4, 0.4, sW - 2.8, 24.2, 4);
      ctx.stroke();
      ctx.shadowColor = '#5ff0ff';
      ctx.strokeStyle = '#7df2ff';
      ctx.lineWidth = 1.2;
      rrPath(ctx, 4.4, 3.4, sW - 8.8, 17.8, 3);
      ctx.stroke();
      ctx.restore();
      const ctr = along(0.5, h * 1.24 - 8);
      if (pubNight > 0.05) {
        const g = ctx.createRadialGradient(ctr.x, ctr.y, 0, ctr.x, ctr.y, 44);
        g.addColorStop(0, `rgba(255, 110, 230, ${(0.32 * pubNight).toFixed(3)})`);
        g.addColorStop(0.6, `rgba(110, 220, 255, ${(0.16 * pubNight).toFixed(3)})`);
        g.addColorStop(1, 'rgba(110, 220, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(ctr.x, ctr.y, 44, 0, TAU);
        ctx.fill();
      }
    }
    if (variant === 'hof') {
      // 처마 전구 줄 + 노란 어닝 포인트
      const a0 = along(0, h * 1.24 - 2);
      const a1 = along(1, h * 1.24 - 2);
      ctx.strokeStyle = '#5c3a1c';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(a0.x, a0.y + 2);
      ctx.quadraticCurveTo((a0.x + a1.x) / 2, (a0.y + a1.y) / 2 + 8, a1.x, a1.y + 2);
      ctx.stroke();
      for (let i = 1; i <= 6; i += 1) {
        const k = i / 7;
        const bx = a0.x + (a1.x - a0.x) * k;
        const by = a0.y + (a1.y - a0.y) * k + 2 + Math.sin(k * Math.PI) * 6;
        const on = pubNight > 0.1;
        ctx.fillStyle = on ? '#ffe27a' : 'rgba(255, 226, 122, 0.55)';
        ctx.beginPath();
        ctx.arc(bx, by + 2, 2.1, 0, TAU);
        ctx.fill();
        if (on) {
          const g = ctx.createRadialGradient(bx, by + 2, 0, bx, by + 2, 12);
          g.addColorStop(0, `rgba(255, 226, 122, ${(0.5 * pubNight).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 226, 122, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(bx, by + 2, 12, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  // 2027-01-02 — 재고 기능 제거: 품절 팻말(맵 배지) 없음
}

/** Phase 10 — 가게 앞에 세우는 '시즌 휴업/준비 중' 팻말 (남색 판) */
function drawOffSeasonSign(ctx: CanvasRenderingContext2D, p: PropDef, label: string) {
  const fw = p.fw ?? 1;
  const fd = p.fd ?? 2;
  const h = p.h ?? 30;
  const c = boxCorners(p.x, p.y, fw, fd);
  const px = c.left.x + 12;
  const py = c.left.y - h * 0.3;
  ctx.save();
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 5, c.left.y - 2);
  ctx.lineTo(px - 5, py - 7);
  ctx.stroke();
  ctx.fillStyle = '#f2f6fb';
  rrPath(ctx, px - 34, py - 22, 70, 19, 4);
  ctx.fill();
  ctx.strokeStyle = '#4a6b94';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#2f4f7a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 9px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';
  ctx.fillText(label, px + 1, py - 12, 64);
  ctx.restore();
}

/* ---------- 텐트 ---------- */

function drawTent(ctx: CanvasRenderingContext2D, p: PropDef) {
  const fw = p.fw ?? 2;
  const fd = p.fd ?? 2;
  const c = boxCorners(p.x, p.y, fw, fd);
  const { left, right, bt } = c;

  // 그림자
  ctx.fillStyle = 'rgba(20, 70, 55, 0.2)';
  ctx.beginPath();
  ctx.moveTo(c.top.x + 2, c.top.y + 5);
  ctx.lineTo(right.x + 5, right.y + 5);
  ctx.lineTo(bt.x + 3, bt.y + 7);
  ctx.lineTo(left.x - 4, left.y + 5);
  ctx.closePath();
  ctx.fill();

  // 돔 실루엣 — 밑면은 L → Bt → R, 꼭대기는 발자국 한가운데 위
  const midX = (left.x + right.x) / 2;
  const peak = { x: midX, y: (left.y + right.y) / 2 - 46 };
  const dome = () => {
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.bezierCurveTo(left.x + 2, left.y - 34, midX - 26, peak.y - 4, peak.x, peak.y);
    ctx.bezierCurveTo(midX + 26, peak.y - 4, right.x - 2, right.y - 34, right.x, right.y);
    ctx.lineTo(bt.x, bt.y);
    ctx.closePath();
  };
  dome();
  ctx.fillStyle = '#f58a3c';
  ctx.fill();

  // 오른쪽 그늘면
  ctx.save();
  dome();
  ctx.clip();
  ctx.fillStyle = '#db722d';
  ctx.beginPath();
  ctx.moveTo(peak.x, peak.y - 6);
  ctx.lineTo(right.x + 12, right.y + 4);
  ctx.lineTo(bt.x + 6, bt.y + 10);
  ctx.lineTo(peak.x - 2, peak.y + 16);
  ctx.closePath();
  ctx.fill();
  // 윗면 밝은 하이라이트
  ctx.fillStyle = 'rgba(255, 205, 150, 0.45)';
  ctx.beginPath();
  ctx.ellipse(peak.x - 16, peak.y + 16, 17, 10, -0.5, 0, TAU);
  ctx.fill();
  // 이음선
  ctx.strokeStyle = 'rgba(150, 70, 22, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(peak.x, peak.y + 2);
  ctx.quadraticCurveTo(peak.x - 22, peak.y + 26, left.x + 4, left.y - 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(peak.x, peak.y + 2);
  ctx.quadraticCurveTo(peak.x + 20, peak.y + 26, right.x - 4, right.y - 2);
  ctx.stroke();
  ctx.restore();

  // 출입구 — 앞면(L→Bt)에 아치로 뚫린 어두운 문
  const dx = bt.x - left.x;
  const dy = bt.y - left.y;
  const p1 = { x: left.x + dx * 0.36, y: left.y + dy * 0.36 };
  const p2 = { x: left.x + dx * 0.84, y: left.y + dy * 0.84 };
  const dm = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  ctx.fillStyle = '#5a2b12';
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.quadraticCurveTo(dm.x - 5, dm.y - 27, dm.x, dm.y - 25);
  ctx.quadraticCurveTo(dm.x + 5, dm.y - 27, p2.x, p2.y);
  ctx.closePath();
  ctx.fill();
  // 걷어 올린 문 자망
  ctx.fillStyle = '#f9a35c';
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.quadraticCurveTo(dm.x - 4, dm.y - 21, dm.x, dm.y - 24);
  ctx.lineTo(dm.x + 1, dm.y - 14);
  ctx.quadraticCurveTo(dm.x - 6, dm.y - 14, p1.x + 3, p1.y - 2);
  ctx.closePath();
  ctx.fill();
  // 밑단
  ctx.strokeStyle = 'rgba(120, 56, 18, 0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(bt.x, bt.y);
  ctx.lineTo(right.x, right.y);
  ctx.stroke();
}

/* ---------- 모닥불 ---------- */

function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, hgt: number, wid: number, sway: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - wid, y);
  ctx.bezierCurveTo(x - wid, y - hgt * 0.45, x - wid * 0.3 + sway, y - hgt * 0.7, x + sway, y - hgt);
  ctx.bezierCurveTo(x + wid * 0.4 + sway, y - hgt * 0.62, x + wid, y - hgt * 0.4, x + wid, y);
  ctx.closePath();
  ctx.fill();
}

function drawCampfire(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const x = p.x;
  const y = p.y;
  groundShadow(ctx, x, y + 2, 27, 11.5, 0.22);

  const stoneCount = 9;
  const stonePos = (i: number) => {
    const ang = (i / stoneCount) * TAU + 0.35;
    return { sx: x + Math.cos(ang) * 21, sy: y + Math.sin(ang) * 9.5 + 1, front: Math.sin(ang) >= 0 };
  };
  const drawStone = (i: number) => {
    const { sx, sy } = stonePos(i);
    ctx.fillStyle = '#a8a39a';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 6.2, 4.4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c8c3b9';
    ctx.beginPath();
    ctx.ellipse(sx - 1, sy - 1.2, 3.9, 2.5, 0, 0, TAU);
    ctx.fill();
  };

  for (let i = 0; i < stoneCount; i += 1) if (!stonePos(i).front) drawStone(i);

  // 장작
  ctx.lineCap = 'round';
  const logs: [number, number, number, number][] = [
    [-11, 2, 10, -5],
    [-10, -4, 11, 3],
    [-2, 6, 2, -9],
  ];
  for (const [ax, ay, bx, by] of logs) {
    ctx.strokeStyle = '#6e4526';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(x + ax, y + ay);
    ctx.lineTo(x + bx, y + by);
    ctx.stroke();
    ctx.strokeStyle = '#8f5f36';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + ax, y + ay - 0.9);
    ctx.lineTo(x + bx, y + by - 0.9);
    ctx.stroke();
  }

  // 은은하게 흔들리는 불꽃
  const flick = 1 + Math.sin(t * 8.3) * 0.08 + Math.sin(t * 13.7 + 1) * 0.05;
  const sway = Math.sin(t * 6.1) * 1.7;
  drawFlame(ctx, x, y - 1.5, 15.5 * flick, 8.6, sway, '#ff7a2e');
  drawFlame(ctx, x, y - 1.5, 11.5 * flick, 6.0, sway * 0.8 + Math.sin(t * 9.1) * 0.6, '#ffb23c');
  drawFlame(ctx, x, y - 1.5, 7.4 * flick, 3.6, sway * 0.5, '#ffe97e');

  for (let i = 0; i < stoneCount; i += 1) if (stonePos(i).front) drawStone(i);
}

/* ---------- 나무 부두 ---------- */

/** 밤·저녁에 부두 랜턴이 켜지는 정도 0~1 */
function dockNightFactor(v: IslandViewState): number {
  const w = v.lightingWeights;
  return Math.min(1, (w.night ?? 0) + (w.dawn ?? 0) * 0.8 + (w.evening ?? 0) * 0.6);
}

function drawDock(ctx: CanvasRenderingContext2D, p: PropDef, t = 0, rawLevel = 1, night = 0) {
  const len = p.fw ?? 2;
  const wid = p.fd ?? 1;
  const gx0 = p.gx0 ?? 0;
  const gy0 = p.gy0 ?? 0;
  const c = boxCorners(p.x, p.y, len, wid);
  const deckTop = 3; // 물 위로 살짝 뜬 상판 (월드 y 기준)

  const post = (gx: number, gy: number, tall = false) => {
    const pt = iso(gx, gy);
    const top = pt.y - (tall ? 30 : 9);
    const bottom = pt.y + CLIFF + 3;
    ctx.fillStyle = '#8f5e33';
    rrPath(ctx, pt.x - 2.6, top, 5.2, bottom - top, 2.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 34, 14, 0.35)';
    rrPath(ctx, pt.x + 0.4, top + 1, 2.2, bottom - top - 1, 1);
    ctx.fill();
    ctx.fillStyle = '#d6a069';
    ctx.beginPath();
    ctx.ellipse(pt.x, top + 0.5, 2.6, 1.5, 0, 0, TAU);
    ctx.fill();
  };

  // 1) 안쪽(뒤) 기둥
  post(gx0 + 0.18, gy0 + 0.06);
  post(gx0 + len - 0.16, gy0 + 0.06);
  post(gx0 + len * 0.5, gy0 + 0.06);

  // 2) 상판 윗면
  ctx.save();
  ctx.transform(HW, HH, -HW, HH, c.top.x, c.top.y - deckTop);
  ctx.fillStyle = '#c58c54';
  ctx.fillRect(0, 0, len, wid);
  for (let u = 0; u < len; u += 0.255) {
    ctx.fillStyle = (Math.round(u / 0.255) % 2 === 0) ? '#cf965b' : '#bf864e';
    ctx.fillRect(u, 0, 0.24, wid);
    ctx.fillStyle = 'rgba(84, 50, 22, 0.4)';
    ctx.fillRect(u + 0.24, 0, 0.018, wid);
  }
  ctx.fillStyle = 'rgba(255, 220, 170, 0.28)';
  ctx.fillRect(0, 0, len, 0.06);
  ctx.restore();

  // 3) 상판 옆면 두께
  ctx.save();
  ctx.transform(HW, HH, 0, 1, c.left.x, c.left.y - deckTop);
  ctx.fillStyle = '#8a5a31';
  ctx.fillRect(0, 0, len, 5.5);
  ctx.fillStyle = 'rgba(40, 22, 8, 0.3)';
  ctx.fillRect(0, 4, len, 1.5);
  ctx.restore();
  ctx.save();
  ctx.transform(-HW, HH, 0, 1, c.right.x, c.right.y - deckTop);
  ctx.fillStyle = '#764b29';
  ctx.fillRect(0, 0, wid, 5.5);
  ctx.restore();

  // 4) 앞쪽 기둥 (부두 앞 모서리)
  post(gx0 + 0.18, gy0 + wid - 0.07);
  post(gx0 + len - 0.1, gy0 + wid - 0.07);
  post(gx0 + len * 0.5, gy0 + wid - 0.07);
  post(gx0 + len - 0.1, gy0 + 0.06, true); // 끝 등대 기둥

  // 5) 끝 등대 불 — 작은 등롱
  const lamp = iso(gx0 + len - 0.12, gy0 + wid - 0.1);
  ctx.fillStyle = '#84512c';
  rrPath(ctx, lamp.x - 4.2, lamp.y - 31, 8.4, 9.5, 2.2);
  ctx.fill();
  ctx.fillStyle = '#ffe4a2';
  rrPath(ctx, lamp.x - 2.8, lamp.y - 29.4, 5.6, 6.4, 1.4);
  ctx.fill();
  ctx.fillStyle = '#84512c';
  ctx.beginPath();
  ctx.moveTo(lamp.x - 5.4, lamp.y - 31);
  ctx.lineTo(lamp.x, lamp.y - 36.5);
  ctx.lineTo(lamp.x + 5.4, lamp.y - 31);
  ctx.closePath();
  ctx.fill();

  // 6) 밧줄 뭉치
  const rope = iso(gx0 + 0.55, gy0 + wid - 0.5);
  ellipseFill(ctx, rope.x, rope.y - deckTop - 0.5, 4.4, 2.2, '#e6cf9e');
  ellipseFill(ctx, rope.x, rope.y - deckTop - 1.4, 2.6, 1.3, '#cdb27c');

  // 7) 2027-01-02 — 부두 업그레이드 Lv.1~6 단계별 외형 (Lv.1 소박한 기본 나무 부두)
  drawDockUpgrades(ctx, p, deckTop, rawLevel, t, night);
}

/**
 * 나무 부두 업그레이드 레벨별 외형 (2027-01-02 사용자 요청 "각 레벨별로 생긴 외형을 바꿔줘야 해").
 *  Lv.1 소박한 기본 나무 부두
 *  Lv.2 난간 보강 + 구명튜브 + 밧줄 말뚝
 *  Lv.3 양쪽 랜턴 기둥(밤 점등) + 작은 차양
 *  Lv.4 석조/콘크리트 보강 기초 + 대기 벤치 + 화분
 *  Lv.5 파란/크림 여객선 터미널 지붕 + 깃발 + 표지판
 *  Lv.6 대형 그랜드 항구 터미널 (아치 · 등대풍 상단 조명 · 깃발 라인 · 석재 프롬나드 마감)
 */
function drawDockUpgrades(
  ctx: CanvasRenderingContext2D,
  p: PropDef,
  deckTop: number,
  rawLevel: number,
  t: number,
  night: number,
) {
  const level = dockVisualTier(rawLevel);
  if (level < 2) return;
  const len = p.fw ?? 2;
  const wid = p.fd ?? 1;
  const gx0 = p.gx0 ?? 0;
  const gy0 = p.gy0 ?? 0;
  const c = boxCorners(p.x, p.y, len, wid);
  const topAt = (gx: number, gy: number, lift = 0) => {
    const q = iso(gx, gy);
    return { x: q.x, y: q.y - deckTop - lift };
  };

  /* ---------- 2027-01-03 (v2.1.120) — 바다 쪽 잔교(길목) · 정박 데크 확장 ----------
   * 사용자 요청 "부두가 레벨이 올라가면 바다쪽으로 길목이 생기고 배가 정박할 수 있는 공간이 더 화려해줘야 해"
   *  Lv.2~6: 바다 쪽(+gy)으로 뻗는 나무 잔교가 단계마다 길어지고, 끝 정박 데크 · 볼라드 · 등불 ·
   *          어닝 · 파란 카펫 · 아치 · 깃발이 단계별로 더해진다 (Lv.1 은 기본 부두 그대로). */
  {
    const pierLen = level >= 6 ? 1.22 : level >= 5 ? 1.06 : level >= 4 ? 0.88 : level >= 3 ? 0.64 : 0.42;
    const endDeckW = level >= 6 ? 1.56 : level >= 5 ? 1.34 : level >= 4 ? 1.12 : 0;
    const endDeckL = level >= 4 ? 0.5 : 0;
    const jw = level >= 4 ? 0.46 : 0.36;
    const xc = gx0 + len * 0.5;
    const px0 = xc - jw;
    const px1 = xc + jw;
    const py0 = gy0 + wid;
    const py1 = py0 + pierLen;
    const lerpPt = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const pierPost = (gx: number, gy: number, topH = 0) => {
      const q = iso(gx, gy);
      const top = q.y - deckTop - topH;
      const bottom = q.y + CLIFF + 2;
      ctx.fillStyle = '#8f5e33';
      rrPath(ctx, q.x - 2.4, top, 4.8, bottom - top, 2);
      ctx.fill();
      ctx.fillStyle = '#d6a069';
      ctx.beginPath();
      ctx.ellipse(q.x, top + 0.5, 2.4, 1.3, 0, 0, TAU);
      ctx.fill();
    };
    // ① 잔교 상판(나무 플랭크) — 바다 위로 뻗는다
    const tL = topAt(px0, py0, 0);
    const tT = topAt(px1, py0, 0);
    const tR = topAt(px1, py1, 0);
    const tB = topAt(px0, py1, 0);
    // 옆면 두께
    ctx.fillStyle = '#7d512b';
    ctx.beginPath();
    ctx.moveTo(tB.x, tB.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(tR.x, tR.y + 5);
    ctx.lineTo(tB.x, tB.y + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a31';
    ctx.beginPath();
    ctx.moveTo(tT.x, tT.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(tR.x, tR.y + 5);
    ctx.lineTo(tT.x, tT.y + 5);
    ctx.closePath();
    ctx.fill();
    // 상판 플랭크 줄무늬
    const steps = Math.max(4, Math.round(pierLen / 0.13));
    for (let i = 0; i < steps; i += 1) {
      const k0 = i / steps;
      const k1 = (i + 1) / steps;
      const a0 = lerpPt(tL, tB, k0);
      const b0 = lerpPt(tT, tR, k0);
      const b1 = lerpPt(tT, tR, k1);
      const a1 = lerpPt(tL, tB, k1);
      ctx.fillStyle = i % 2 === 0 ? '#c58c54' : '#b9814a';
      ctx.beginPath();
      ctx.moveTo(a0.x, a0.y);
      ctx.lineTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.lineTo(a1.x, a1.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 50, 22, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.stroke();
    }
    // ② 잔교 기둥 (양쪽 가장자리)
    for (let k = 0; k <= steps; k += 2) {
      const v = (k / steps) * pierLen;
      pierPost(px0 + 0.04, py0 + Math.min(pierLen - 0.02, v));
      pierPost(px1 - 0.04, py0 + Math.min(pierLen - 0.02, v));
    }
    // ③ Lv.4+ — 끝 정박 데크(넓어진 플랫폼) + 석재 테두리
    if (endDeckW > 0) {
      const ex0 = xc - endDeckW / 2;
      const ex1 = xc + endDeckW / 2;
      const ey0 = py1;
      const ey1 = py1 + endDeckL;
      const eA = topAt(ex0, ey0, 0.02);
      const eB = topAt(ex1, ey0, 0.02);
      const eC = topAt(ex1, ey1, 0.02);
      const eD = topAt(ex0, ey1, 0.02);
      ctx.fillStyle = '#6f4a2a';
      ctx.beginPath();
      ctx.moveTo(eD.x, eD.y);
      ctx.lineTo(eC.x, eC.y);
      ctx.lineTo(eC.x, eC.y + 6);
      ctx.lineTo(eD.x, eD.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#855b34';
      ctx.beginPath();
      ctx.moveTo(eB.x, eB.y);
      ctx.lineTo(eC.x, eC.y);
      ctx.lineTo(eC.x, eC.y + 6);
      ctx.lineTo(eB.x, eB.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = level >= 5 ? '#cdbfa4' : '#c58c54';
      ctx.beginPath();
      ctx.moveTo(eA.x, eA.y);
      ctx.lineTo(eB.x, eB.y);
      ctx.lineTo(eC.x, eC.y);
      ctx.lineTo(eD.x, eD.y);
      ctx.closePath();
      ctx.fill();
      // 데크 플랭크 줄
      ctx.strokeStyle = 'rgba(70, 50, 26, 0.35)';
      ctx.lineWidth = 0.9;
      for (let i = 1; i < 5; i += 1) {
        const a = lerpPt(eA, eD, i / 5);
        const b = lerpPt(eB, eC, i / 5);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // ④ Lv.5+ — 정박 데크 파란 카펫 (부두 앞 → 잔교 → 데크)
      if (level >= 5) {
        const cwHalf = 0.16;
        const ca = topAt(xc - cwHalf, gy0 + wid * 0.4, 0.04);
        const cb = topAt(xc + cwHalf, gy0 + wid * 0.4, 0.04);
        const cc = topAt(xc + cwHalf, ey1 - 0.06, 0.04);
        const cd = topAt(xc - cwHalf, ey1 - 0.06, 0.04);
        ctx.fillStyle = level >= 6 ? '#2f7fb5' : '#3a8fc4';
        ctx.beginPath();
        ctx.moveTo(ca.x, ca.y);
        ctx.lineTo(cb.x, cb.y);
        ctx.lineTo(cc.x, cc.y);
        ctx.lineTo(cd.x, cd.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffd76b';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ca.x, ca.y);
        ctx.lineTo(cb.x, cb.y);
        ctx.moveTo(cd.x, cd.y);
        ctx.lineTo(cc.x, cc.y);
        ctx.stroke();
      }
      // ⑤ Lv.6 — 정박 데크 금색 난간 · 앵커 볼라드
      if (level >= 6) {
        ctx.strokeStyle = 'rgba(255, 215, 107, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(eA.x, eA.y - 5);
        ctx.lineTo(eB.x, eB.y - 5);
        ctx.moveTo(eB.x, eB.y - 5);
        ctx.lineTo(eC.x, eC.y - 5);
        ctx.moveTo(eC.x, eC.y - 5);
        ctx.lineTo(eD.x, eD.y - 5);
        ctx.moveTo(eD.x, eD.y - 5);
        ctx.lineTo(eA.x, eA.y - 5);
        ctx.stroke();
        for (const [gx, gy] of [[ex0, ey0], [ex1, ey0], [ex1, ey1], [ex0, ey1]] as const) {
          const q = topAt(gx, gy, 5);
          ctx.fillStyle = '#5c4a2a';
          rrPath(ctx, q.x - 1.8, q.y - 7, 3.6, 8, 1.2);
          ctx.fill();
          ctx.fillStyle = '#ffd76b';
          ctx.beginPath();
          ctx.arc(q.x, q.y - 7.4, 2.2, 0, TAU);
          ctx.fill();
        }
      }
    }
    // ⑥ 볼라드(계선 말뚝) — 잔교 양쪽 가장자리
    const bollards: [number, number][] = level >= 3 ? [[px0 + 0.05, py0 + pierLen * 0.55], [px1 - 0.05, py0 + pierLen * 0.55]] : [];
    if (level >= 2) {
      bollards.push([px0 + 0.05, py0 + 0.08], [px1 - 0.05, py0 + 0.08]);
      if (level >= 5) bollards.push([px0 + 0.05, py1 - 0.04], [px1 - 0.05, py1 - 0.04]);
    }
    for (const [bx, by] of bollards) {
      const q = topAt(bx, by, 0);
      ctx.fillStyle = '#4b3a28';
      rrPath(ctx, q.x - 2.4, q.y - 8, 4.8, 9, 1.8);
      ctx.fill();
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath();
      ctx.ellipse(q.x, q.y - 8, 2.6, 1.4, 0, 0, TAU);
      ctx.fill();
      // 밧줄 고리
      ctx.strokeStyle = '#e6cf9e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(q.x, q.y - 3.6, 3.4, 1.6, 0, 0, TAU);
      ctx.stroke();
    }
    // ⑦ 잔교 등불 — Lv.3+ 끝등 1개, Lv.5+ 양쪽 2개, Lv.6+ 데크 모서리 2개 더
    const pierLamp = (gx: number, gy: number, h = 17) => {
      const base = topAt(gx, gy, 0);
      ctx.fillStyle = '#6b4422';
      rrPath(ctx, base.x - 1.7, base.y - h, 3.4, h + 2, 1.3);
      ctx.fill();
      const lx = base.x;
      const ly = base.y - h - 3.4;
      ctx.fillStyle = night > 0.2 ? '#fff3c2' : '#ffe4a2';
      rrPath(ctx, lx - 3.2, ly - 3.4, 6.4, 6.6, 1.8);
      ctx.fill();
      ctx.fillStyle = '#3f2a14';
      rrPath(ctx, lx - 3.8, ly - 4.6, 7.6, 1.8, 0.8);
      ctx.fill();
      if (night > 0.05) {
        const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 22);
        glow.addColorStop(0, `rgba(255, 232, 150, ${(0.6 * night).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(255, 232, 150, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 22, 0, TAU);
        ctx.fill();
      }
    };
    pierLamp(xc, py1 - (level >= 4 ? 0.06 : 0.04), level >= 6 ? 22 : 17);
    if (level >= 5) {
      const ey = py0 + pierLen;
      pierLamp(px0 - 0.02, ey, 19);
      pierLamp(px1 + 0.02, ey, 19);
    }
    // ⑧ Lv.5+ — 잔교 위 파란 아치 게이트 · Lv.6 — 깃발 라인
    if (level >= 5) {
      const gx = xc - jw - 0.04;
      const gr = xc + jw + 0.04;
      const g0 = topAt(gx, py0 + 0.18, 0);
      const g1 = topAt(gr, py0 + 0.18, 0);
      ctx.strokeStyle = level >= 6 ? '#2f7fb5' : '#4a9fcf';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(g0.x, g0.y);
      ctx.lineTo(g0.x, g0.y - 15);
      ctx.lineTo(g1.x, g1.y - 15);
      ctx.lineTo(g1.x, g1.y);
      ctx.stroke();
      ctx.fillStyle = level >= 6 ? '#ffd76b' : '#fff7e6';
      ctx.beginPath();
      ctx.arc((g0.x + g1.x) / 2, (g0.y + g1.y) / 2 - 15, 2.2, 0, TAU);
      ctx.fill();
      // 어닝(차양) Lv.5+ — 정박 데크 위 줄무늬 천막
      const aw = topAt(xc, py1 + 0.08, 0);
      const awW = level >= 6 ? 26 : 20;
      ctx.fillStyle = 'rgba(20, 50, 70, 0.2)';
      rrPath(ctx, aw.x - awW / 2 + 1.5, aw.y - 16 + 1.5, awW, 4, 2);
      ctx.fill();
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#fff7e6' : '#4a9fcf';
        rrPath(ctx, aw.x - awW / 2 + (awW / 6) * i, aw.y - 16, awW / 6, 4.2, 0.8);
        ctx.fill();
      }
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(aw.x - awW / 2 + 1, aw.y - 16);
      ctx.lineTo(aw.x - awW / 2 + 1, aw.y - 1);
      ctx.moveTo(aw.x + awW / 2 - 1, aw.y - 16);
      ctx.lineTo(aw.x + awW / 2 - 1, aw.y - 1);
      ctx.stroke();
      if (level >= 6) {
        // 깃발 라인 — 잔교 아치 → 데크 어닝
        const f0 = { x: (g0.x + g1.x) / 2, y: (g0.y + g1.y) / 2 - 17 };
        const f1 = { x: aw.x, y: aw.y - 17 };
        ctx.strokeStyle = '#5c3a1c';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(f0.x, f0.y);
        ctx.quadraticCurveTo((f0.x + f1.x) / 2, (f0.y + f1.y) / 2 + 5, f1.x, f1.y);
        ctx.stroke();
        const cols = ['#e5493c', '#ffd76b', '#4a9fcf', '#5cbf7a', '#ff8fb0'];
        for (let i = 1; i < 6; i += 1) {
          const k = i / 6;
          const fx = (1 - k) * (1 - k) * f0.x + 2 * (1 - k) * k * ((f0.x + f1.x) / 2) + k * k * f1.x;
          const fy = (1 - k) * (1 - k) * f0.y + 2 * (1 - k) * k * ((f0.y + f1.y) / 2 + 5) + k * k * f1.y;
          ctx.fillStyle = cols[i % cols.length];
          ctx.beginPath();
          ctx.moveTo(fx - 2.2, fy);
          ctx.lineTo(fx + 2.2, fy);
          ctx.lineTo(fx, fy + 5.2);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  /* Lv.2+ — 난간 보강 + 구명튜브 + 밧줄 말뚝 */
  {
    const railH = level >= 5 ? 11 : 8;
    const rail = '#8a5a31';
    const railLight = '#c8965f';
    // 앞·뒤 난간 기둥 (양 끝 + 가운데)
    for (const gy of [gy0 + 0.08, gy0 + wid - 0.08]) {
      const xs = [gx0 + 0.12, gx0 + len * 0.5, gx0 + len - 0.12];
      let prev: { x: number; y: number } | null = null;
      for (const gx of xs) {
        const b = topAt(gx, gy, 0);
        ctx.fillStyle = rail;
        rrPath(ctx, b.x - 1.7, b.y - railH, 3.4, railH + 2, 1.2);
        ctx.fill();
        ctx.fillStyle = railLight;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y - railH, 1.8, 1.1, 0, 0, TAU);
        ctx.fill();
        if (prev) {
          ctx.strokeStyle = rail;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y - railH + 2.5);
          ctx.lineTo(b.x, b.y - railH + 2.5);
          ctx.moveTo(prev.x, prev.y - railH + 6.2);
          ctx.lineTo(b.x, b.y - railH + 6.2);
          ctx.stroke();
        }
        prev = b;
      }
    }
    // 밧줄 말뚝 2개 + 밧줄 늘어짐 (앞 모서리)
    for (const gx of [gx0 + 0.55, gx0 + len - 0.45]) {
      const q = topAt(gx, gy0 + wid - 0.06, 0);
      ctx.fillStyle = '#6f4524';
      rrPath(ctx, q.x - 2, q.y - 9, 4, 10, 1.5);
      ctx.fill();
      ctx.fillStyle = '#e6cf9e';
      rrPath(ctx, q.x - 2.6, q.y - 8, 5.2, 2.4, 1.1);
      ctx.fill();
    }
    ctx.strokeStyle = '#e6cf9e';
    ctx.lineWidth = 1.5;
    const r1 = topAt(gx0 + 0.55, gy0 + wid - 0.06, 6);
    const r2 = topAt(gx0 + len - 0.45, gy0 + wid - 0.06, 6);
    ctx.beginPath();
    ctx.moveTo(r1.x, r1.y);
    ctx.quadraticCurveTo((r1.x + r2.x) / 2, (r1.y + r2.y) / 2 + 5.5, r2.x, r2.y);
    ctx.stroke();
    // 구명튜브 (난간 옆)
    const ring = topAt(gx0 + len - 0.2, gy0 + 0.22, railH - 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 4.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e5493c';
    for (const a of [0.3, 1.87, 3.44, 5.01]) {
      ctx.beginPath();
      ctx.arc(ring.x + Math.cos(a) * 3.1, ring.y + Math.sin(a) * 3.1, 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 1.7, 0, TAU);
    ctx.fill();
  }

  /* Lv.3+ — 양쪽 랜턴 기둥(밤 점등) + 작은 차양 */
  if (level >= 3) {
    const lanternPost = (gx: number, gy: number) => {
      const base = topAt(gx, gy, 0);
      const h = 30;
      ctx.fillStyle = '#7a4b25';
      rrPath(ctx, base.x - 2.2, base.y - h, 4.4, h + 2, 1.6);
      ctx.fill();
      ctx.fillStyle = '#a86b3c';
      rrPath(ctx, base.x - 1.2, base.y - h + 1, 1.6, h - 2, 0.8);
      ctx.fill();
      // 등롱
      const lx = base.x;
      const ly = base.y - h - 6;
      ctx.fillStyle = '#4d3118';
      rrPath(ctx, lx - 5.4, ly - 6.4, 10.8, 3.2, 1.4);
      ctx.fill();
      ctx.fillStyle = night > 0.2 ? '#fff0b8' : '#ffe4a2';
      rrPath(ctx, lx - 4.2, ly - 3.6, 8.4, 8.2, 2.2);
      ctx.fill();
      ctx.fillStyle = '#4d3118';
      rrPath(ctx, lx - 5.2, ly + 4.4, 10.4, 2.6, 1.2);
      ctx.fill();
      if (night > 0.05) {
        const glow = ctx.createRadialGradient(lx, ly + 0.5, 0, lx, ly + 0.5, 26);
        glow.addColorStop(0, `rgba(255, 232, 150, ${(0.55 * night).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(255, 232, 150, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly + 0.5, 26, 0, TAU);
        ctx.fill();
      }
    };
    lanternPost(gx0 + 0.12, gy0 + 0.16);
    lanternPost(gx0 + len - 0.12, gy0 + wid - 0.16);
    // 작은 차양 — 상판 가운데 위 줄무늬 천막
    ctx.save();
    ctx.transform(HW, HH, -HW, HH, c.top.x, c.top.y - deckTop - 23);
    const aw0 = len * 0.26;
    const awW = len * 0.48;
    const awD = wid * 0.9;
    ctx.fillStyle = 'rgba(20, 50, 70, 0.18)';
    ctx.fillRect(aw0 + 1.5, 2, awW, awD);
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#fff7e6' : '#4a9fcf';
      ctx.fillRect(aw0 + (awW / 4) * i, 0, awW / 4, awD);
    }
    ctx.fillStyle = '#2f7fb5';
    ctx.fillRect(aw0, awD - 0.05, awW, 0.06);
    ctx.restore();
  }

  /* Lv.4+ — 석조/콘크리트 보강 기초 + 대기 벤치 + 화분 */
  if (level >= 4) {
    // 석조 기초 — 상판 옆면 아래로 회색 석재 블록 띠
    ctx.save();
    ctx.transform(HW, HH, 0, 1, c.left.x, c.left.y - deckTop + 5.5);
    ctx.fillStyle = '#b9b4a8';
    ctx.fillRect(0, 0, len, 8);
    ctx.fillStyle = 'rgba(70, 66, 58, 0.35)';
    for (let u = 0; u <= len; u += 0.32) ctx.fillRect(u, 0, 0.02, 8);
    ctx.fillRect(0, 3.6, len, 1.2);
    ctx.restore();
    ctx.save();
    ctx.transform(-HW, HH, 0, 1, c.right.x, c.right.y - deckTop + 5.5);
    ctx.fillStyle = '#a39e92';
    ctx.fillRect(0, 0, wid, 8);
    ctx.fillStyle = 'rgba(70, 66, 58, 0.35)';
    for (let u = 0; u <= wid; u += 0.32) ctx.fillRect(u, 0, 0.02, 8);
    ctx.restore();
    // 대기 벤치 — 상판 왼편에 나무 벤치
    const bench = topAt(gx0 + 0.48, gy0 + 0.42, 0);
    // 2027-01-02 사용자 지시 "자연스러운 그림자로 바꿔" — 동그란 타원 대신 데크 등각 방향을 따라가는 얇고 부드러운 사선 그림자
    ctx.save();
    ctx.translate(bench.x, bench.y - 0.6);
    ctx.transform(1, HH / HW, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(30, 24, 12, 0.14)';
    rrPath(ctx, -7.8, -1.2, 15.8, 5, 2.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 24, 12, 0.14)';
    rrPath(ctx, -6.6, 0.8, 13.6, 3.6, 1.8);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#8b5a2e';
    rrPath(ctx, bench.x - 7, bench.y - 7, 14, 2.8, 1.2);
    ctx.fill();
    ctx.fillStyle = '#a86b3c';
    rrPath(ctx, bench.x - 6.5, bench.y - 3.4, 13, 2.6, 1.1);
    ctx.fill();
    ctx.fillStyle = '#5c3a1c';
    ctx.fillRect(bench.x - 6, bench.y - 4.5, 1.8, 5);
    ctx.fillRect(bench.x + 4.2, bench.y - 4.5, 1.8, 5);
    // 화분 2개
    for (const gxf of [gx0 + len - 0.34, gx0 + len - 0.62]) {
      const pot = topAt(gxf, gy0 + wid - 0.22, 0);
      ctx.fillStyle = '#b4643e';
      ctx.beginPath();
      ctx.moveTo(pot.x - 3.2, pot.y - 4.5);
      ctx.lineTo(pot.x + 3.2, pot.y - 4.5);
      ctx.lineTo(pot.x + 2.2, pot.y + 0.5);
      ctx.lineTo(pot.x - 2.2, pot.y + 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4fa35a';
      ctx.beginPath();
      ctx.arc(pot.x, pot.y - 6, 3.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff8fb0';
      ctx.beginPath();
      ctx.arc(pot.x - 1.4, pot.y - 7.2, 1.1, 0, TAU);
      ctx.arc(pot.x + 1.6, pot.y - 6.2, 1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(pot.x + 0.2, pot.y - 8.4, 1, 0, TAU);
      ctx.fill();
    }
  }

  /* Lv.5+ — 파란/크림 여객선 터미널 지붕 + 깃발 + 표지판 */
  if (level >= 5) {
    const tp = topAt(gx0 + len * 0.5, gy0 + 0.42, 0);
    const big = level >= 6;
    const bw = big ? 42 : 34;
    const bh = big ? 24 : 20;
    // 터미널 벽체 (크림)
    ctx.fillStyle = '#fbf3df';
    rrPath(ctx, tp.x - bw / 2, tp.y - bh, bw, bh + 5, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 95, 55, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 유리창
    ctx.fillStyle = '#8fd3ea';
    for (let i = 0; i < 3; i += 1) {
      rrPath(ctx, tp.x - bw / 2 + 5 + i * ((bw - 12) / 3), tp.y - bh + 7, (bw - 16) / 3, 8, 1.6);
      ctx.fill();
    }
    // 파란 지붕 (둥근 박공)
    ctx.fillStyle = '#2f7fb5';
    ctx.beginPath();
    ctx.moveTo(tp.x - bw / 2 - 4, tp.y - bh + 2);
    ctx.lineTo(tp.x - bw / 2 + 3, tp.y - bh - 9);
    ctx.lineTo(tp.x + bw / 2 - 3, tp.y - bh - 9);
    ctx.lineTo(tp.x + bw / 2 + 4, tp.y - bh + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5aa7d4';
    ctx.beginPath();
    ctx.moveTo(tp.x - bw / 2 + 3, tp.y - bh - 9);
    ctx.lineTo(tp.x + bw / 2 - 3, tp.y - bh - 9);
    ctx.lineTo(tp.x + bw / 2 - 7, tp.y - bh - 5.5);
    ctx.lineTo(tp.x - bw / 2 + 7, tp.y - bh - 5.5);
    ctx.closePath();
    ctx.fill();
    // 크림 띠 장식
    ctx.fillStyle = '#fff7e6';
    ctx.fillRect(tp.x - bw / 2 + 1, tp.y - bh + 1, bw - 2, 2.4);
    // 표지판 (크림 판 + 파란 글자 대신 ⛴ 픽토)
    ctx.fillStyle = '#fff7e6';
    rrPath(ctx, tp.x - 13, tp.y - bh - 7.2, 26, 8.4, 2.4);
    ctx.fill();
    ctx.strokeStyle = '#2f7fb5';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#2f7fb5';
    ctx.font = '800 6.5px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⛴ FERRY', tp.x, tp.y - bh - 2.8);
    // 깃발 — 지붕 위 깃대 + 바람에 펄럭이는 깃발
    const flagX = tp.x + bw / 2 - 6;
    const flagY = tp.y - bh - 9;
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(flagX, flagY + 2);
    ctx.lineTo(flagX, flagY - 15);
    ctx.stroke();
    const wave = Math.sin(t * 3.2) * 1.6;
    ctx.fillStyle = level >= 6 ? '#e5493c' : '#f0a33a';
    ctx.beginPath();
    ctx.moveTo(flagX, flagY - 15);
    ctx.quadraticCurveTo(flagX + 8, flagY - 14 + wave, flagX + 13, flagY - 11 - wave * 0.5);
    ctx.quadraticCurveTo(flagX + 7, flagY - 8 + wave, flagX, flagY - 6);
    ctx.closePath();
    ctx.fill();
  }

  /* Lv.6 — 대형 그랜드 항구 터미널: 아치 · 등대풍 상단 조명 · 깃발 라인 · 석재 프롬나드 마감 */
  if (level >= 6) {
    // 석재 프롬나드 — 상판 가장자리 밝은 석재 테두리 + 타일 줄눈
    ctx.save();
    ctx.transform(HW, HH, -HW, HH, c.top.x, c.top.y - deckTop);
    ctx.strokeStyle = '#efe7d2';
    ctx.lineWidth = 0.085;
    ctx.strokeRect(0.06, 0.06, len - 0.12, wid - 0.12);
    ctx.strokeStyle = 'rgba(255, 248, 226, 0.55)';
    ctx.lineWidth = 0.03;
    for (let u = 0.22; u < len; u += 0.22) {
      ctx.beginPath();
      ctx.moveTo(u, 0.08);
      ctx.lineTo(u, wid - 0.08);
      ctx.stroke();
    }
    ctx.restore();
    // 아치 입구 — 앞쪽 입구 두 기둥 + 반원 아치
    const arch = topAt(gx0 + len * 0.5, gy0 + wid - 0.02, 0);
    ctx.fillStyle = '#d9cdb2';
    rrPath(ctx, arch.x - 15, arch.y - 20, 5, 20, 1.6);
    ctx.fill();
    rrPath(ctx, arch.x + 10, arch.y - 20, 5, 20, 1.6);
    ctx.fill();
    ctx.strokeStyle = '#2f7fb5';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(arch.x, arch.y - 19, 13.2, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath();
    ctx.arc(arch.x, arch.y - 27.5, 2.4, 0, TAU);
    ctx.fill();
    // 등대풍 상단 조명 — 터미널 지붕 위 작은 등대 탑
    const tp = topAt(gx0 + len * 0.5, gy0 + 0.42, 0);
    const lx = tp.x;
    const topY = tp.y - 20 - 9 - 9; // 지붕 꼭대기 위
    ctx.fillStyle = '#f4ede0';
    rrPath(ctx, lx - 5.2, topY - 10, 10.4, 13, 2.2);
    ctx.fill();
    ctx.fillStyle = '#e5493c';
    rrPath(ctx, lx - 5.2, topY - 4.5, 10.4, 3, 1);
    ctx.fill();
    ctx.fillStyle = '#2f7fb5';
    ctx.beginPath();
    ctx.moveTo(lx - 7, topY - 10);
    ctx.lineTo(lx, topY - 17);
    ctx.lineTo(lx + 7, topY - 10);
    ctx.closePath();
    ctx.fill();
    // 랜턴 불빛
    ctx.fillStyle = night > 0.2 ? '#fff6cc' : '#ffe4a2';
    rrPath(ctx, lx - 3.4, topY - 7.4, 6.8, 6.4, 1.6);
    ctx.fill();
    if (night > 0.05) {
      const g = ctx.createRadialGradient(lx, topY - 4.2, 0, lx, topY - 4.2, 30);
      g.addColorStop(0, `rgba(255, 240, 170, ${(0.6 * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 240, 170, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, topY - 4.2, 30, 0, TAU);
      ctx.fill();
    }
    // 깃발 라인 — 왼쪽 랜턴 기둥 ↔ 오른쪽 랜턴 기둥 사이 삼각 깃발
    const p1 = topAt(gx0 + 0.12, gy0 + 0.16, 34);
    const p2 = topAt(gx0 + len - 0.12, gy0 + wid - 0.16, 34);
    ctx.strokeStyle = '#5c3a1c';
    ctx.lineWidth = 1.1;
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2 + 7;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(midX, midY, p2.x, p2.y);
    ctx.stroke();
    const flagCols = ['#e5493c', '#ffd76b', '#4a9fcf', '#5cbf7a', '#ff8fb0'];
    for (let i = 1; i < 8; i += 1) {
      const k = i / 8;
      const fx = (1 - k) * (1 - k) * p1.x + 2 * (1 - k) * k * midX + k * k * p2.x;
      const fy = (1 - k) * (1 - k) * p1.y + 2 * (1 - k) * k * midY + k * k * p2.y;
      ctx.fillStyle = flagCols[i % flagCols.length];
      ctx.beginPath();
      ctx.moveTo(fx - 2.6, fy);
      ctx.lineTo(fx + 2.6, fy);
      ctx.lineTo(fx, fy + 6.2);
      ctx.closePath();
      ctx.fill();
    }
    // 금색 난간 장식
    ctx.strokeStyle = 'rgba(255, 215, 107, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(arch.x - 20, arch.y - 0.5);
    ctx.lineTo(arch.x + 20, arch.y - 0.5);
    ctx.stroke();
  }
}

/* ---------- 지도 가장자리 본토 — 언덕 · 등대 · 본토 선착장(잔교) (2027-01-02) ---------- */

/** 본토의 크고 둥근 언덕 — 겹친 두 돔과 잔디 결 */
function drawMainlandHill(ctx: CanvasRenderingContext2D, p: PropDef) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  // 뒤쪽 산등성이 (진한 초록)
  ctx.fillStyle = '#7cc47a';
  ctx.beginPath();
  ctx.moveTo(x - 46 * s, y + 2);
  ctx.quadraticCurveTo(x - 36 * s, y - 30 * s, x - 14 * s, y - 46 * s);
  ctx.quadraticCurveTo(x - 2 * s, y - 54 * s, x + 8 * s, y - 46 * s);
  ctx.quadraticCurveTo(x + 34 * s, y - 32 * s, x + 46 * s, y + 2);
  ctx.closePath();
  ctx.fill();
  // 앞쪽 돔 (밝은 초록)
  ctx.fillStyle = '#96d787';
  ctx.beginPath();
  ctx.moveTo(x - 32 * s, y + 3);
  ctx.quadraticCurveTo(x - 22 * s, y - 22 * s, x - 2 * s, y - 30 * s);
  ctx.quadraticCurveTo(x + 16 * s, y - 24 * s, x + 28 * s, y + 3);
  ctx.closePath();
  ctx.fill();
  // 윗면 햇살 · 아래 그늘
  ctx.fillStyle = 'rgba(232, 250, 210, 0.55)';
  ctx.beginPath();
  ctx.ellipse(x - 6 * s, y - 36 * s, 12 * s, 5 * s, -0.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(70, 140, 80, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 6 * s, y + 1, 34 * s, 7 * s, 0, 0, TAU);
  ctx.fill();
  // 잔디 결 점
  ctx.fillStyle = 'rgba(86, 160, 92, 0.55)';
  for (let i = 0; i < 5; i += 1) {
    const hx = x + (-22 + i * 11) * s;
    const hy = y - (12 + ((i * 7) % 12)) * s;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 3.2 * s, 1.5 * s, 0.3, 0, TAU);
    ctx.fill();
  }
}

/** 본토 등대 — 흰 탑에 빨간 띠, 꼭대기 불빛 */
function drawLighthouse(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  ellipseFill(ctx, x, y + 2, 16 * s, 5 * s, 'rgba(20, 70, 50, 0.22)');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // 탑 몸통 (아래는 넓고 위는 좁게)
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-7, -50);
  ctx.lineTo(7, -50);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ctx.fillStyle = '#f7f4ec';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 96, 110, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 빨간 띠 두 줄
  ctx.fillStyle = '#e2574a';
  ctx.beginPath();
  ctx.moveTo(-8.6, -13); ctx.lineTo(-8.2, -22); ctx.lineTo(8.2, -22); ctx.lineTo(8.6, -13); ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7.6, -36); ctx.lineTo(-7.3, -44); ctx.lineTo(7.3, -44); ctx.lineTo(7.6, -36); ctx.closePath();
  ctx.fill();
  // 문 · 창
  ctx.fillStyle = '#7a4f28';
  rrPath(ctx, -3.4, -11, 6.8, 11, 2.4);
  ctx.fill();
  ctx.fillStyle = '#ffe7a1';
  ctx.fillRect(-2.4, -31, 4.8, 5);
  // 갤러리 난간
  ctx.fillStyle = '#5c6470';
  rrPath(ctx, -9.5, -54, 19, 4, 1.6);
  ctx.fill();
  // 등탑 유리실 + 불빛
  ctx.fillStyle = '#fff3c4';
  rrPath(ctx, -6, -65, 12, 11, 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 224, 130, ${0.55 + 0.35 * Math.sin(t * 2.2 + p.seed)});`;
  rrPath(ctx, -3.6, -63, 7.2, 7.4, 1.6);
  ctx.fill();
  // 빨간 지붕
  ctx.fillStyle = '#d9503f';
  ctx.beginPath();
  ctx.moveTo(-8.6, -65);
  ctx.lineTo(0, -77);
  ctx.lineTo(8.6, -65);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38424c';
  ctx.beginPath();
  ctx.arc(0, -78, 1.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * 본토 선착장 — 바다로 뻗은 나무 잔교와 매표소. 여객선은 잔교 끝(berth)에 접안한다.
 * p.gx0 = 잔교 한가운데 열, p.gy0 = 해안선 행.
 */
function drawHarbor(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const cx = p.gx0 ?? p.x;
  const gy0 = p.gy0 ?? p.y;
  const gxL = cx - 0.5;
  const gyT = gy0 - 2.3; // 잔교 끝 (물 쪽, -gy)
  const deckLen = 1.0; // +gx 방향 폭
  const deckWid = 2.55; // +gy 방향 길이 (끝 → 해안)
  const deckTop = 4;
  const top = iso(gxL, gyT);

  const post = (gx: number, gy: number, tall = false) => {
    const pt = iso(gx, gy);
    const tp = pt.y - (tall ? 18 : 8);
    const bottom = pt.y + 9;
    ctx.fillStyle = '#8f5e33';
    rrPath(ctx, pt.x - 2.2, tp, 4.4, bottom - tp, 2);
    ctx.fill();
    ctx.fillStyle = '#d6a069';
    ctx.beginPath();
    ctx.ellipse(pt.x, tp + 0.5, 2.2, 1.2, 0, 0, TAU);
    ctx.fill();
  };

  // 1) 물속 기둥 (뒤쪽 끝)
  post(gxL + 0.12, gyT + 0.1);
  post(gxL + deckLen - 0.12, gyT + 0.1);
  post(gxL + deckLen * 0.5, gyT + 0.1);

  // 2) 잔교 상판 — 비스듬한 나무 판자
  ctx.save();
  ctx.transform(HW, HH, -HW, HH, top.x, top.y - deckTop);
  ctx.fillStyle = '#c58c54';
  ctx.fillRect(0, 0, deckLen, deckWid);
  for (let v = 0; v < deckWid; v += 0.17) {
    ctx.fillStyle = Math.round(v / 0.17) % 2 === 0 ? '#cf965b' : '#bd844c';
    ctx.fillRect(0, v, deckLen, 0.16);
    ctx.fillStyle = 'rgba(84, 50, 22, 0.4)';
    ctx.fillRect(0, v + 0.16, deckLen, 0.013);
  }
  ctx.fillStyle = 'rgba(255, 220, 170, 0.3)';
  ctx.fillRect(0, 0, deckLen, 0.05);
  ctx.restore();

  // 3) 상판 옆면 두께 (앞쪽 두 면) — +gy 쪽 면과 +gx 쪽 면
  ctx.save();
  ctx.transform(-HW, HH, 0, 1, iso(gxL + deckLen, gyT).x, iso(gxL + deckLen, gyT).y - deckTop);
  ctx.fillStyle = '#8a5a31';
  ctx.fillRect(0, 0, deckWid, 5.2);
  ctx.restore();
  ctx.save();
  ctx.transform(HW, HH, 0, 1, iso(gxL, gyT + deckWid).x, iso(gxL, gyT + deckWid).y - deckTop);
  ctx.fillStyle = '#764b29';
  ctx.fillRect(0, 0, deckLen, 5.2);
  ctx.restore();

  // 4) 앞쪽 기둥 (물가 쪽)
  post(gxL + 0.12, gy0 - 0.08);
  post(gxL + deckLen - 0.12, gy0 - 0.08);
  // 잔교 끝 기둥 두 개는 등불 기둥
  const lamp = iso(gxL + deckLen - 0.12, gyT + 0.12);
  ctx.fillStyle = '#ffe4a2';
  rrPath(ctx, lamp.x - 2.6, lamp.y - 18, 5.2, 6, 1.4);
  ctx.fill();

  // 5) 매표소 — 해안 쪽 작은 오두막
  const bx = cx + 0.5;
  const by = gy0 + 0.2;
  const bw = 0.95;
  const bd = 0.62;
  const wallH = 15;
  const a = iso(bx, by); // 뒤(꼭대기) 모서리
  const r = iso(bx + bw, by); // +gx 모서리
  const l = iso(bx, by + bd); // +gy 모서리
  const f = iso(bx + bw, by + bd); // 앞 모서리
  ellipseFill(ctx, f.x, f.y + 2, 22, 7, 'rgba(20, 70, 50, 0.2)');
  // +gx 면 (오른쪽 벽)
  ctx.beginPath();
  ctx.moveTo(r.x, r.y); ctx.lineTo(f.x, f.y); ctx.lineTo(f.x, f.y - wallH); ctx.lineTo(r.x, r.y - wallH); ctx.closePath();
  ctx.fillStyle = '#e7d3b1'; ctx.fill();
  ctx.strokeStyle = 'rgba(120, 86, 48, 0.55)'; ctx.lineWidth = 1; ctx.stroke();
  // +gy 면 (왼쪽 벽) — 창문
  ctx.beginPath();
  ctx.moveTo(l.x, l.y); ctx.lineTo(f.x, f.y); ctx.lineTo(f.x, f.y - wallH); ctx.lineTo(l.x, l.y - wallH); ctx.closePath();
  ctx.fillStyle = '#d8c09b'; ctx.fill();
  ctx.stroke();
  // 창문
  const mid = { x: (l.x + f.x) / 2, y: (l.y + f.y) / 2 };
  ctx.fillStyle = '#ffe7a1';
  ctx.beginPath();
  ctx.moveTo(mid.x - 7, mid.y - 4); ctx.lineTo(mid.x + 2, mid.y + 1); ctx.lineTo(mid.x + 2, mid.y - 8); ctx.lineTo(mid.x - 7, mid.y - 13); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 86, 48, 0.7)'; ctx.lineWidth = 0.9; ctx.stroke();
  // 지붕 — 4각 기와(빨강)
  const roofLift = wallH + 5;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - roofLift); ctx.lineTo(r.x, r.y - roofLift); ctx.lineTo(f.x, f.y - roofLift); ctx.lineTo(l.x, l.y - roofLift); ctx.closePath();
  ctx.fillStyle = '#d9503f'; ctx.fill();
  ctx.strokeStyle = 'rgba(110, 34, 26, 0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - roofLift); ctx.lineTo(l.x, l.y - roofLift); ctx.lineTo(f.x, f.y - roofLift + 4); ctx.lineTo(r.x, r.y - roofLift + 4); ctx.closePath();
  ctx.fillStyle = 'rgba(120, 30, 22, 0.28)'; ctx.fill();

  // 6) 잔교 끝 물결에 떠 있는 작은 부표 두 개
  const bob = Math.sin(t * 2.1 + p.seed) * 1.6;
  const buoy = (gx: number, gy: number, col: string) => {
    const q = iso(gx, gy);
    ellipseFill(ctx, q.x, q.y + 1, 4.2, 1.8, 'rgba(255,255,255,0.5)');
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(q.x, q.y - 2 + bob * 0.4, 3, 0, TAU);
    ctx.fill();
  };
  buoy(gxL + deckLen + 0.55, gyT + 0.3, '#e2574a');
  buoy(gxL - 0.5, gyT + 0.45, '#f2f2f2');
}

/* ---------- 2027-01-02 — 본토 항구 도시 (도시 건물 · 가로등 · 여객선 대기 정류장 · 대기줄 표시) ---------- */

interface CityLook {
  wall: string;
  wallShade: string;
  roof: string;
  roofEdge: string;
  trim: string;
  sign: string;
  awning: string;
  awningB: string;
  glass: string;
  floors: number;
  h: number;
  /** 건물 앞면 폭(칸) · 옆면 깊이(칸) */
  w: number;
  d: number;
  /** shop: 차양+간판+진열창 · glass: 여객터미널(큰 유리창+블루 캐노피) · shed: 창고(큰 미닫이 문) */
  style: 'shop' | 'glass' | 'shed';
}

/**
 * 2027-01-02 — "본토는 정말 가지런하게 만들어진 항구도시의 일부를 보여줘야해":
 * 본섬의 따뜻한 자연·목재 톤과 뚜렷하게 대비되는 **석재·베이지 벽 + 슬레이트 지붕 + 항구 블루 포인트**.
 * 8채 스카이라인이 같은 지붕선 리듬(낮음·중간·높음·낮음 …)과 같은 창문 격자를 공유한다.
 */
const CITY_LOOKS: Record<string, CityLook> = {
  townhouse: { wall: '#ded7c8', wallShade: '#c2b9a7', roof: '#5c6a78', roofEdge: '#434f5c', trim: '#7b8590', sign: '#3f5f7a', awning: '#4a8fb5', awningB: '#f3f8fb', glass: '#bcd8ea', floors: 2, h: 34, w: 0.9, d: 0.58, style: 'shop' },
  shop: { wall: '#ece5d5', wallShade: '#cfc6b2', roof: '#46607a', roofEdge: '#31465c', trim: '#6c7a88', sign: '#2f6f96', awning: '#3b86b8', awningB: '#f6fbff', glass: '#cfe6f4', floors: 2, h: 36, w: 0.92, d: 0.58, style: 'shop' },
  hotel: { wall: '#f0ebe0', wallShade: '#d2cab8', roof: '#3f5670', roofEdge: '#2c3f55', trim: '#6a7785', sign: '#24425c', awning: '#2f74a4', awningB: '#f2f8fc', glass: '#c4def0', floors: 4, h: 54, w: 0.9, d: 0.58, style: 'shop' },
  terminal: { wall: '#eae6dc', wallShade: '#cbc6b9', roof: '#3a6a8c', roofEdge: '#28506d', trim: '#647888', sign: '#1f5d85', awning: '#2f86bd', awningB: '#eef8fd', glass: '#9fd2ef', floors: 1, h: 30, w: 1.08, d: 0.66, style: 'glass' },
  bakery: { wall: '#f2ebdb', wallShade: '#d4cbb7', roof: '#5a6f82', roofEdge: '#414f5e', trim: '#7c8590', sign: '#8a5a3c', awning: '#d9a05b', awningB: '#fdf8ef', glass: '#ffeeb8', floors: 2, h: 34, w: 0.9, d: 0.58, style: 'shop' },
  warehouse: { wall: '#d9d5cb', wallShade: '#bdb8ab', roof: '#56636f', roofEdge: '#3e4954', trim: '#6f7a85', sign: '#3d5568', awning: '#4d8fb0', awningB: '#eef4f8', glass: '#cfe0ea', floors: 1, h: 26, w: 1.02, d: 0.62, style: 'shed' },
  cafeHouse: { wall: '#e7ebe4', wallShade: '#c9d0c4', roof: '#4f7078', roofEdge: '#365057', trim: '#6b7a7e', sign: '#2e6b6a', awning: '#4f9a94', awningB: '#f2fbfa', glass: '#ffe7a1', floors: 2, h: 34, w: 0.9, d: 0.58, style: 'shop' },
};

/** 본토 도시 건물 — 등각 상자 건물: 창문 격자 · 지붕 파라펫 · 차양/간판(또는 터미널 유리창/창고 문) · 옥상 설비 */
function drawCityBlock(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const look = CITY_LOOKS[p.variant ?? 'townhouse'] ?? CITY_LOOKS.townhouse;
  const s = p.scale ?? 1;
  const fw = look.w * s;
  const fd = look.d * s;
  const c = boxCorners(p.x, p.y, fw, fd);
  const h = look.h * s;
  const floorH = look.style === 'shop' ? (h - 9) / look.floors : 0;
  void t;

  // 땅 그림자
  ellipseFill(ctx, p.x + 1, p.y + 2.5, 27 * s, 8.5 * s, 'rgba(40, 46, 54, 0.2)');

  /* 오른쪽(+gx) 벽면 — 그늘진 옆면 */
  ctx.save();
  ctx.transform(-HW, HH, 0, -1, c.right.x, c.right.y);
  ctx.fillStyle = look.wallShade;
  ctx.fillRect(0, 0, fd, h);
  // 사이딩 줄눈 (석재 블록)
  ctx.fillStyle = 'rgba(70, 80, 90, 0.14)';
  for (let v = 5; v < h; v += 5) ctx.fillRect(0, v, fd, 0.58);
  ctx.fillStyle = look.trim;
  ctx.fillRect(0, 0, fd, 3.4);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 3.4, fd, 0.7);
  // 옆면 창문 (층별 2개)
  const sideWinW = 0.17;
  if (look.style === 'shop') {
    for (let f = 1; f < look.floors; f += 1) {
      for (let k = 0; k < 2; k += 1) {
        const u = fd * (0.2 + k * 0.42);
        const v = 5 + f * floorH + floorH * 0.22;
        ctx.fillStyle = '#3d4d5c';
        ctx.fillRect(u - 0.03, v - 0.8, sideWinW + 0.06, floorH * 0.5 + 1.6);
        ctx.fillStyle = (p.seed + f * 3 + k) % 4 === 0 ? look.glass : '#ffe7a1';
        ctx.fillRect(u, v, sideWinW, floorH * 0.5);
      }
    }
  } else if (look.style === 'glass') {
    ctx.fillStyle = look.glass;
    ctx.fillRect(fd * 0.14, 6, fd * 0.72, h * 0.52);
    ctx.strokeStyle = look.roofEdge;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(fd * 0.14, 6, fd * 0.72, h * 0.52);
  } else {
    ctx.fillStyle = '#3f4a55';
    ctx.fillRect(fd * 0.2, 4.4, fd * 0.6, h * 0.56);
  }
  ctx.restore();

  /* 앞(+gy) 벽면 — 정렬된 창문 격자 · 출입구 · 처마 띠 */
  ctx.save();
  ctx.transform(HW, HH, 0, -1, c.left.x, c.left.y);
  ctx.fillStyle = look.wall;
  ctx.fillRect(0, 0, fw, h);
  // 석재 블록 줄눈
  ctx.fillStyle = 'rgba(70, 80, 90, 0.09)';
  for (let v = 5; v < h; v += 5) ctx.fillRect(0, v, fw, 0.5);
  ctx.fillStyle = look.trim;
  ctx.fillRect(0, 0, fw, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(0, 4, fw, 0.8);

  if (look.style === 'shop') {
    // 2층 이상 창문 — 3열 정렬
    for (let f = 1; f < look.floors; f += 1) {
      for (let k = 0; k < 3; k += 1) {
        const u = fw * (0.13 + k * 0.28);
        const v = 5.2 + f * floorH + floorH * 0.2;
        ctx.fillStyle = '#3d4d5c';
        ctx.fillRect(u - 0.03, v - 1, fw * 0.16 + 0.06, floorH * 0.5 + 1.8);
        ctx.fillStyle = (p.seed + f * 5 + k * 2) % 4 === 0 ? look.glass : '#ffe7a1';
        ctx.fillRect(u, v, fw * 0.16, floorH * 0.5);
        // 창틀 십자
        ctx.fillStyle = 'rgba(61, 77, 92, 0.55)';
        ctx.fillRect(u + fw * 0.07, v, 0.02, floorH * 0.5);
        ctx.fillRect(u, v + floorH * 0.23, fw * 0.16, 0.34);
      }
    }
    // 1층 차양 (줄무늬) — 같은 높이·같은 줄 수
    const awY = Math.max(5.2, floorH * 0.72);
    const awH = Math.min(6.2, floorH * 0.3);
    const stripes = 5;
    const sw = fw / stripes;
    for (let k = 0; k < stripes; k += 1) {
      ctx.fillStyle = k % 2 === 0 ? look.awning : look.awningB;
      ctx.fillRect(k * sw, awY, sw, awH);
      ctx.beginPath();
      ctx.ellipse(k * sw + sw / 2, awY, sw / 2, 1.5, 0, 0, TAU);
      ctx.fill();
    }
    // 출입문 + 진열창
    const doorH = Math.max(3.4, Math.min(awY - 4.2, 9.4));
    ctx.fillStyle = look.trim;
    ctx.fillRect(fw * 0.58, 4, fw * 0.24, doorH + 0.8);
    ctx.fillStyle = '#3c4a57';
    ctx.fillRect(fw * 0.595, 4, fw * 0.2, doorH);
    ctx.fillStyle = '#ffe7a1';
    ctx.fillRect(fw * 0.12, 4.8, fw * 0.36, Math.max(2.8, Math.min(awY - 5.4, 8.4)));
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(fw * 0.12, 4.8, fw * 0.36, Math.max(2.8, Math.min(awY - 5.4, 8.4)));
    // 간판 띠 (지붕 아래 — 모든 건물 같은 높이)
    ctx.fillStyle = look.sign;
    ctx.fillRect(fw * 0.12, h - 6.4, fw * 0.76, 4.4);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (let k = 0; k < 3; k += 1) ctx.fillRect(fw * (0.22 + k * 0.2), h - 4.8, fw * 0.1, 1.5);
  } else if (look.style === 'glass') {
    // 여객터미널 — 큰 항구 블루 유리창 2개 + 블루 캐노피 띠 + 흰 간판
    for (let k = 0; k < 2; k += 1) {
      const u = fw * (0.1 + k * 0.44);
      const v = 7;
      ctx.fillStyle = look.roofEdge;
      ctx.fillRect(u - 0.03, v - 0.9, fw * 0.36 + 0.06, h * 0.44 + 1.8);
      ctx.fillStyle = look.glass;
      ctx.fillRect(u, v, fw * 0.36, h * 0.44);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(u + fw * 0.02, v + 0.6);
      ctx.lineTo(u + fw * 0.14, v + 0.6);
      ctx.lineTo(u + fw * 0.06, v + h * 0.44 - 0.6);
      ctx.lineTo(u - fw * 0.02 + fw * 0.02, v + h * 0.44 - 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = look.roofEdge;
      ctx.fillRect(u + fw * 0.175, v, 0.025, h * 0.44);
    }
    // 캐노피 띠
    ctx.fillStyle = look.awning;
    ctx.fillRect(0, h - 8.4, fw, 3.6);
    ctx.fillStyle = look.awningB;
    ctx.fillRect(0, h - 9.2, fw, 0.9);
    // 중앙 입구
    ctx.fillStyle = look.roofEdge;
    ctx.fillRect(fw * 0.41, 4, fw * 0.18, 7.6);
    ctx.fillStyle = '#ffe7a1';
    ctx.fillRect(fw * 0.43, 4.6, fw * 0.14, 6.4);
    // ⛴ 간판
    ctx.fillStyle = '#ffffff';
    const sw = fw * 0.3;
    rrPath(ctx, fw / 2 - sw / 2, h - 5.4, sw, 4.6, 1.8);
    ctx.fill();
    ctx.fillStyle = look.sign;
    ctx.font = '800 6.2px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⛴ FERRY', fw / 2, h - 2.9);
  } else {
    // 창고 — 큰 미닫이 문 + 작은 창
    ctx.fillStyle = look.roofEdge;
    ctx.fillRect(fw * 0.28, 4, fw * 0.44, h * 0.62);
    ctx.fillStyle = '#4b5865';
    ctx.fillRect(fw * 0.3, 4.4, fw * 0.4, h * 0.6);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let v = 6; v < 4 + h * 0.6; v += 3.4) ctx.fillRect(fw * 0.3, v, fw * 0.4, 0.5);
    ctx.fillStyle = '#ffe7a1';
    ctx.fillRect(fw * 0.08, 8, fw * 0.12, 5);
    ctx.fillRect(fw * 0.8, 8, fw * 0.12, 5);
  }
  ctx.restore();

  /* 지붕 + 파라펫(지붕선) + 옥상 설비 */
  const lift = h + 2.2;
  ctx.beginPath();
  ctx.moveTo(c.top.x, c.top.y - lift);
  ctx.lineTo(c.right.x, c.right.y - lift);
  ctx.lineTo(c.bt.x, c.bt.y - lift);
  ctx.lineTo(c.left.x, c.left.y - lift);
  ctx.closePath();
  ctx.fillStyle = look.roof;
  ctx.fill();
  ctx.strokeStyle = look.roofEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  // 파라펫 — 지붕 가장자리 한 겹 밝게
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.moveTo(c.top.x, c.top.y - lift);
  ctx.lineTo(c.right.x, c.right.y - lift);
  ctx.lineTo((c.right.x + c.bt.x) / 2, (c.right.y + c.bt.y) / 2 - lift);
  ctx.lineTo((c.top.x + c.left.x) / 2, (c.top.y + c.left.y) / 2 - lift);
  ctx.closePath();
  ctx.fill();
  // 처마 앞선 (지붕 앞 모서리 — 모든 건물 같은 두께)
  ctx.strokeStyle = 'rgba(20, 34, 48, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(c.left.x, c.left.y - lift + 1);
  ctx.lineTo(c.bt.x, c.bt.y - lift + 1);
  ctx.lineTo(c.right.x, c.right.y - lift + 1);
  ctx.stroke();
  // 옥상 설비 (물탱크 / 공조기 / 환기구 — seed 로 종류, 높이는 낮게)
  const rx = (c.top.x + c.right.x + c.left.x + c.bt.x) / 4;
  const ry = (c.top.y + c.right.y + c.left.y + c.bt.y) / 4 - lift;
  const rd = p.seed % 3;
  if (rd === 0) {
    ctx.fillStyle = '#8c98a4';
    ctx.fillRect(rx - 5, ry - 7, 5, 8);
    ctx.fillStyle = '#5c6975';
    ctx.fillRect(rx - 6, ry - 8.4, 7, 1.8);
  } else if (rd === 1) {
    ctx.fillStyle = '#b3bfc9';
    rrPath(ctx, rx - 6, ry - 6, 12, 6, 1.8);
    ctx.fill();
    ctx.fillStyle = '#7e8c99';
    ctx.beginPath();
    ctx.ellipse(rx, ry - 6, 6, 2.2, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = '#7a8894';
    rrPath(ctx, rx - 2.6, ry - 7, 5.2, 7, 1.4);
    ctx.fill();
    ctx.fillStyle = '#a9b6c1';
    ctx.beginPath();
    ctx.ellipse(rx, ry - 7, 2.6, 1.1, 0, 0, TAU);
    ctx.fill();
  }
}

/** 여객선 탑승구 아치 — 잔교 입구의 항구 블루 아치 게이트 (두 기둥 + ⛴ FERRY 간판) */
function drawBoardingGate(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(s, s);
  // 기둥 그림자
  ellipseFill(ctx, -25, 1.5, 7, 2.6, 'rgba(30, 44, 56, 0.22)');
  ellipseFill(ctx, 25, 1.5, 7, 2.6, 'rgba(30, 44, 56, 0.22)');
  // 두 기둥 (석재 받침 + 항구 블루 기둥)
  for (const dx of [-25, 25]) {
    ctx.fillStyle = '#cfd6dc';
    rrPath(ctx, dx - 4.6, -6, 9.2, 7, 2);
    ctx.fill();
    ctx.fillStyle = '#2f7fb5';
    rrPath(ctx, dx - 3.2, -34, 6.4, 29, 2.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(dx - 2.4, -33, 1.6, 27);
  }
  // 아치 상단 빔
  ctx.beginPath();
  ctx.moveTo(-31, -34);
  ctx.quadraticCurveTo(0, -46, 31, -34);
  ctx.lineTo(31, -27.5);
  ctx.quadraticCurveTo(0, -39.5, -31, -27.5);
  ctx.closePath();
  ctx.fillStyle = '#2f7fb5';
  ctx.fill();
  ctx.strokeStyle = '#1e5a84';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 흰 간판 판 + ⛴
  rrPath(ctx, -19, -41.5, 38, 13.5, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#1e5a84';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#1e5a84';
  ctx.font = '800 8px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⛴ FERRY', 0, -34.2);
  // 작은 깃발 (산들바람)
  const wave = Math.sin(t * 2.2 + p.seed) * 1.4;
  ctx.fillStyle = '#e2574a';
  ctx.beginPath();
  ctx.moveTo(25, -46);
  ctx.quadraticCurveTo(33, -45 + wave, 38, -43.5 + wave * 0.6);
  ctx.lineTo(25, -40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 볼라드(차단 기둥) — 광장 경계에 같은 간격으로 선 흰 석재 기둥 (파란 띠) */
function drawBollard(ctx: CanvasRenderingContext2D, p: PropDef) {
  const s = p.scale ?? 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(s, s);
  groundShadow(ctx, 0, 1, 4.2, 1.7, 0.2);
  ctx.fillStyle = '#eef1f3';
  rrPath(ctx, -2.6, -9.5, 5.2, 10, 2.2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 106, 120, 0.6)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.fillStyle = '#2f7fb5';
  ctx.fillRect(-2.6, -6.8, 5.2, 1.9);
  ctx.fillStyle = '#aeb9c3';
  ctx.beginPath();
  ctx.ellipse(0, -9.5, 2.6, 1.1, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 본토 가로등 — 가는 기둥 + 은은하게 숨 쉬는 전구 (밤에는 scene lights 가 불빛을 얹는다) */
function drawCityLamp(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(s, s);
  groundShadow(ctx, 0, 1.2, 6.5, 2.4, 0.22);
  ctx.fillStyle = '#47535e';
  rrPath(ctx, -1.6, -27, 3.2, 28, 1.4);
  ctx.fill();
  ctx.fillStyle = '#36414b';
  rrPath(ctx, -3.4, -3.4, 6.8, 4.4, 1.6);
  ctx.fill();
  const glow = 0.75 + 0.25 * Math.sin(t * 2.6 + p.seed);
  ctx.fillStyle = `rgba(255, 231, 161, ${glow.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, -29.5, 3.9, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#36414b';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#36414b';
  rrPath(ctx, -4.8, -34.2, 9.6, 2.8, 1.4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -35.2, 1.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 여객선 대기 정류장 — 청록 캐노피 + 나무 벤치 + ⛴ 표지판 (잔교 옆 광장) */
function drawFerryShelter(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ellipseFill(ctx, 0, 3, 27, 9, 'rgba(30, 50, 60, 0.18)');
  // 바닥 매트
  ctx.fillStyle = '#ece6d9';
  ctx.beginPath();
  ctx.ellipse(0, 2, 24, 7.5, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 110, 95, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 벤치
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(-13, -5, 2.2, 6);
  ctx.fillRect(10.8, -5, 2.2, 6);
  ctx.fillStyle = '#b07a45';
  rrPath(ctx, -15, -9.5, 30, 4.6, 1.8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(-14, -9.2, 28, 1.2);
  // 기둥
  ctx.fillStyle = '#5d6a76';
  ctx.fillRect(-19, -26, 2.4, 27);
  ctx.fillRect(16.6, -26, 2.4, 27);
  // 캐노피 지붕
  ctx.beginPath();
  ctx.moveTo(-27, -24);
  ctx.lineTo(-2, -34);
  ctx.lineTo(27, -24);
  ctx.lineTo(22, -17.5);
  ctx.lineTo(-22, -17.5);
  ctx.closePath();
  ctx.fillStyle = '#2f8f86';
  ctx.fill();
  ctx.strokeStyle = '#1f6862';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-20, -19.4, 40, 1.4);
  // ⛴ 표지판 (기둥 + 흰 판)
  ctx.fillStyle = '#4a5560';
  ctx.fillRect(20.5, -38, 2.2, 40);
  rrPath(ctx, 9, -50, 26, 16, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#2f8f86';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#1f6f68';
  ctx.font = '700 10px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⛴', 22, -41.6);
  void t;
  ctx.restore();
}

/** 선착장 대기줄 바닥 표시 — 잔교 앞 광장에 그려 둔 밝은 대기 구역(점선 테두리) + 발자국 네 곳 */
function drawQueuePad(ctx: CanvasRenderingContext2D, p: PropDef) {
  ctx.save();
  ctx.translate(p.x, p.y);
  // 잔교 앞 광장에 놓인 등각 사각형 (대기줄 반경 1.3칸 × 0.55칸)
  const corners: [number, number][] = [
    [-1.28, -0.52],
    [1.28, -0.52],
    [1.28, 0.52],
    [-1.28, 0.52],
  ];
  ctx.beginPath();
  corners.forEach(([dgx, dgy], i) => {
    const px = (dgx - dgy) * HW;
    const py = (dgx + dgy) * HH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 250, 235, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(47, 143, 134, 0.72)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  // 발자국 네 곳 — 관광객 네 명이 1렬로 서는 자리 (간격 0.62칸)
  for (let i = 0; i < 4; i += 1) {
    const dgx = (i - 1.5) * 0.62;
    const dgy = -0.05;
    const fx = (dgx - dgy) * HW;
    const fy = (dgx + dgy) * HH + 2.4;
    ctx.fillStyle = 'rgba(47, 143, 134, 0.42)';
    ctx.beginPath();
    ctx.ellipse(fx - 2.2, fy, 2.2, 1.4, 0.3, 0, TAU);
    ctx.ellipse(fx + 2.2, fy + 0.6, 2.2, 1.4, 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 배 (돛단배 · 여객선 · 수상비행기 · 열기구 · 크루즈 · 셔틀) ---------- */

/** 물에 떠 있는 느낌 — 위아래 둥실거림 + 살짝 기울기. 배마다 seed 로 위상을 어긋나게 한다. */
function boatFloat(p: PropDef, t: number, amp: number, speed: number, tiltAmp: number) {
  const phase = ((p.seed * 37) % 628) / 100;
  const bob =
    Math.sin(t * speed + phase) * amp +
    Math.sin(t * speed * 0.57 + phase * 1.31) * amp * 0.38;
  const tilt = Math.sin(t * speed * 0.83 + phase + 0.7) * tiltAmp;
  const swell = bob / (amp * 1.38); // -1(가라앉음) ~ 1(떠오름)
  return { bob, tilt, swell };
}

/** 배 그림자 + 물결 고리 — 배가 떠오르면 그림자는 작고 옅어지고 고리는 넓어진다 */
function boatWater(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  swell: number,
) {
  const sh = 1 - swell * 0.08;
  ellipseFill(ctx, x, y, rx * 0.92 * sh, ry * 0.92 * sh, `rgba(10, 50, 70, ${0.2 - swell * 0.05})`);
  const ring = 1 + swell * 0.07;
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * ring, ry * ring, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 1.5, rx * 1.28 * ring, ry * 1.28 * ring, 0, 0, TAU);
  ctx.stroke();
}


/** 굴뚝 연기 — 옅은 동그라미가 위로 퍼지며 사라진다 */
function funnelSmoke(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number) {
  for (let i = 0; i < 4; i += 1) {
    const k = ((t * 0.35 + i / 4 + (seed % 10) / 10) % 1);
    ctx.fillStyle = `rgba(240, 244, 248, ${0.34 * (1 - k)})`;
    ctx.beginPath();
    ctx.arc(x + k * 9, y - k * 17, 2.2 + k * 4.6, 0, TAU);
    ctx.fill();
  }
}

/** 선체 옆 둥근 창문(포트홀) 줄 */
function portholes(ctx: CanvasRenderingContext2D, x0: number, y: number, n: number, gap: number, r = 2) {
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = '#dff2ff';
    ctx.beginPath(); ctx.arc(x0 + i * gap, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 50, 75, 0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
  }
}

/** 갑판 난간 — 기둥 + 가로줄 */
function railing(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number) {
  ctx.strokeStyle = 'rgba(90, 110, 125, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, y); ctx.lineTo(x1, y);
  for (let x = x0; x <= x1; x += 6) { ctx.moveTo(x, y); ctx.lineTo(x, y + 4); }
  ctx.stroke();
}

/** 구명튜브 — 빨강/흰 */
function lifeRing(ctx: CanvasRenderingContext2D, x: number, y: number, r = 3.4) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e5493c';
  for (const a of [0.4, 1.97, 3.54, 5.11]) {
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.42, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#f7f3e8';
  ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill();
}

/** 뱃머리 물보라 거품 — 수면선 양쪽 */
function bowFoam(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, t: number, seed: number) {
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const k = 0.75 + Math.sin(t * 2.2 + seed + side) * 0.25;
    ctx.beginPath();
    ctx.moveTo(x + side * w * 0.55, y);
    ctx.quadraticCurveTo(x + side * w * 0.85, y + 2.5, x + side * w * k, y + 5);
    ctx.stroke();
  }
}

/** 배 갑판 위 승객들 — 작은 머리·몸통, 배와 함께 둥실거린다 */
function drawPassengers(ctx: CanvasRenderingContext2D, count: number, x: number, y: number, spread: number, t: number, seed: number) {
  const n = Math.min(count, 10);
  if (n <= 0) return;
  const colors = ['#e5493c', '#3a8fc4', '#f2b632', '#5cb85c', '#f06292', '#7b61b8', '#ff8f6b', '#2f9e8f'];
  for (let i = 0; i < n; i += 1) {
    const px = n === 1 ? x : x - spread / 2 + (spread * i) / (n - 1);
    const py = y + Math.sin(t * 2.2 + seed + i * 1.7) * 0.8;
    ctx.fillStyle = colors[(seed + i) % colors.length];
    rrPath(ctx, px - 2.6, py - 5, 5.2, 6, 2);
    ctx.fill();
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath();
    ctx.arc(px, py - 8, 3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = i % 2 ? '#5a4636' : '#2e2a26';
    ctx.beginPath();
    ctx.arc(px, py - 9.2, 3, Math.PI, TAU);
    ctx.fill();
  }
}

/** 이동 중인 배 뒤 물살 자국 */
function boatWake(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  if (!p.boatMoving) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const k = ((t * 0.9 + i / 3) % 1);
    ctx.lineWidth = 2 - k;
    ctx.globalAlpha = 0.55 * (1 - k);
    ctx.beginPath();
    ctx.ellipse(p.x + 18 + k * 46, p.y + 10 + k * 7, 14 + k * 26, 4 + k * 7, 0.18, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBoat(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  // Phase 13 — 인원수 등급: 작은 배(1~4) 돛단배 · 중간 배(5~14) 여객선 · 큰 배(15명+) 크루즈
  boatWake(ctx, p, t);
  if (p.variant === 'ferry' || p.variant === 'boatM') return drawFerry(ctx, p, t);
  if (p.variant === 'seaplane') return drawSeaplane(ctx, p, t);
  if (p.variant === 'balloon') return drawBalloon(ctx, p, t);
  if (p.variant === 'cruise' || p.variant === 'boatL') return drawCruise(ctx, p, t);
  if (p.variant === 'shuttle') return drawShuttleBoat(ctx, p, t);
  return drawSailBoat(ctx, p, t);
}

/** 2027-01-02 — 여객선 배 위 탑승 인원 숫자 배지 (작은 남색 캡슐 · 흰 테두리 · 흰 숫자) */
function drawFerryPassengerBadge(ctx: CanvasRenderingContext2D, x: number, y: number, passengers: number) {
  const label = String(passengers);
  ctx.save();
  // 부드러운 그림자
  ctx.fillStyle = 'rgba(8, 26, 44, 0.28)';
  rrPath(ctx, x - 13, y - 9.5 + 1.4, 26, 19, 9.5);
  ctx.fill();
  // 남색 캡슐 + 흰 테두리
  ctx.fillStyle = '#123b5c';
  rrPath(ctx, x - 13, y - 10, 26, 19, 9.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 숫자
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 11.5px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
  ctx.fillText(label, x, y + 0.6);
  ctx.restore();
}

/**
 * 2027-01-03 (v2.1.120) — 여객선 창문 승객 실루엣.
 * 탑승 인원(`passengers`)이 0명이면 빈 유리창, 늘어날수록 창문 안에 귀여운 사람 머리·어깨 실루엣이
 * 왼쪽 창부터 차례로 채워진다 (5개 창문 × 2자리 = 10명 + 2층 조타실 선장 1명).
 */
function drawFerryWindows(ctx: CanvasRenderingContext2D, passengers: number, t: number, seed: number) {
  const glassTop = '#c9edf8';
  const glassBot = '#7fc0da';
  const pane = (wx: number, wy: number, ww: number, wh: number) => {
    const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, glassTop);
    g.addColorStop(1, glassBot);
    ctx.fillStyle = g;
    rrPath(ctx, wx, wy, ww, wh, 1.4);
    ctx.fill();
    ctx.strokeStyle = '#3a86b8';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // 유리 반사광
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(wx + 0.9, wy + wh - 0.8);
    ctx.lineTo(wx + ww * 0.45, wy + 1.0);
    ctx.lineTo(wx + ww * 0.68, wy + 1.0);
    ctx.lineTo(wx + 2.0, wy + wh - 0.8);
    ctx.closePath();
    ctx.fill();
  };
  const shirts = ['#e5493c', '#f2b632', '#5cb85c', '#f06292', '#7b61b8', '#ff8f6b', '#2f9e8f', '#3a8fc4', '#e97ab5', '#d9a441'];
  const skins = ['#ffd9b3', '#f7cfa5', '#ffe2c4', '#f2c39b'];
  const hairs = ['#3a2c22', '#5a4636', '#2e2a26', '#6d4a33', '#4a3528'];
  const n = Math.round(Math.max(0, passengers));
  const filled = Math.min(10, n);
  // 1층 창문 5개 — 왼쪽부터 2자리씩 채워진다
  let slot = 0;
  for (let i = 0; i < 5; i += 1) {
    const wx = -22.2 + i * 9.3;
    const wy = -29.6;
    const ww = 6.2;
    const wh = 8.8;
    pane(wx, wy, ww, wh);
    for (let k = 0; k < 2; k += 1) {
      if (slot >= filled) break;
      const idx = slot;
      slot += 1;
      const bob = Math.sin(t * 2.4 + seed + idx * 1.37) * 0.45;
      const hx = wx + (k === 0 ? ww * 0.32 : ww * 0.69);
      const hy = wy + wh - 3.1 + bob;
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx + 0.4, wy + 0.4, ww - 0.8, wh - 0.8);
      ctx.clip();
      // 어깨(옷)
      ctx.fillStyle = shirts[(seed + idx * 3) % shirts.length];
      ctx.beginPath();
      ctx.ellipse(hx, hy + 3.0, 2.35, 2.15, 0, 0, TAU);
      ctx.fill();
      // 얼굴
      ctx.fillStyle = skins[(seed + idx) % skins.length];
      ctx.beginPath();
      ctx.arc(hx, hy, 1.55, 0, TAU);
      ctx.fill();
      // 머리카락
      ctx.fillStyle = hairs[(seed + idx * 2) % hairs.length];
      ctx.beginPath();
      ctx.arc(hx, hy - 0.35, 1.55, Math.PI, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  // 2층 조타실 창 — 탑승객이 있으면 선장 실루엣(모자 쓴 머리)이 보인다
  const bx = -10;
  const by = -40.4;
  const bw = 20;
  const bh = 5.6;
  const bg = ctx.createLinearGradient(0, by, 0, by + bh);
  bg.addColorStop(0, glassTop);
  bg.addColorStop(1, glassBot);
  ctx.fillStyle = bg;
  rrPath(ctx, bx, by, bw, bh, 1.2);
  ctx.fill();
  ctx.strokeStyle = '#3a86b8';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  if (n > 0) {
    const cx = bx + bw * 0.5;
    const cy = by + bh - 2.6 + Math.sin(t * 2.0 + seed) * 0.3;
    ctx.fillStyle = '#274b6d';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2.4, 3.1, 2.0, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath();
    ctx.arc(cx, cy, 1.7, 0, TAU);
    ctx.fill();
    // 선장 모자
    ctx.fillStyle = '#ffffff';
    rrPath(ctx, cx - 2.3, cy - 2.5, 4.6, 1.9, 0.8);
    ctx.fill();
    ctx.fillStyle = '#1f3a57';
    rrPath(ctx, cx - 1.5, cy - 1.2, 3.0, 0.9, 0.4);
    ctx.fill();
  }
}

/** Phase 10/13 — 중간 배 (5~14명 · 여객선): 흰 1층 객실 + 조타실 + 굴뚝 (작은 돛단배보다 크고 큰 관광선보다 작다) */
function drawFerry(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const { bob, tilt, swell } = boatFloat(p, t, 3.2, 1.15, 0.022);
  const x = p.x;
  const y = p.y;
  boatWater(ctx, x, y + 11, 40, 14, swell);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(tilt);
  // 선체
  ctx.beginPath();
  ctx.moveTo(-38, -6);
  ctx.lineTo(-26, -15);
  ctx.lineTo(22, -15);
  ctx.lineTo(40, -3);
  ctx.lineTo(32, 10);
  ctx.lineTo(-8, 13);
  ctx.lineTo(-30, 7);
  ctx.closePath();
  ctx.fillStyle = '#2f6f9a';
  ctx.fill();
  // 흰 상갑판 1층
  ctx.fillStyle = '#f7f3e8';
  rrPath(ctx, -26, -32, 50, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#3a8fc4';
  ctx.fillRect(-24, -18, 46, 3);
  // 2층 조타실
  ctx.fillStyle = '#ffffff';
  rrPath(ctx, -14, -44, 28, 14, 3);
  ctx.fill();
  // 창문 — 빈 창은 유리, 탑승객 수만큼 창문 안에 사람 실루엣이 차례로 찬다 (2027-01-03 v2.1.120)
  drawFerryWindows(ctx, p.passengers ?? 0, t, p.seed);
  // 굴뚝
  ctx.fillStyle = '#d9503f';
  ctx.fillRect(8, -52, 6, 10);
  ctx.fillStyle = '#38424c';
  ctx.fillRect(7, -54, 8, 3);
  funnelSmoke(ctx, 11, -56, t, p.seed);
  // 디테일 — 선체 음영·포트홀·난간·구명튜브·뱃머리 거품
  ctx.fillStyle = 'rgba(10, 40, 65, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-30, 7); ctx.lineTo(32, 10); ctx.lineTo(24, 13); ctx.lineTo(-8, 13); ctx.closePath(); ctx.fill();
  portholes(ctx, -18, 1, 6, 8, 2.1);
  railing(ctx, -25, 23, -34);
  lifeRing(ctx, 26, -24);
  bowFoam(ctx, 0, 12, 42, t, p.seed);
  ctx.restore();
}

/** Phase 10 — 수상비행기 (16명 · Lv.5): 부주 + 프로펠러 */
function drawSeaplane(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const x = p.x;
  const y = p.y;
  const { bob, tilt, swell } = boatFloat(p, t, 2.8, 1.7, 0.03);
  boatWater(ctx, x, y + 9, 30, 10, swell);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(tilt);
  // 부주 (float)
  ctx.fillStyle = '#e7e2d6';
  rrPath(ctx, -24, 4, 48, 6, 3);
  ctx.fill();
  // 동체
  ctx.fillStyle = '#f4f7fa';
  rrPath(ctx, -30, -12, 58, 14, 7);
  ctx.fill();
  ctx.strokeStyle = '#8aa2b8';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#3f88c5';
  ctx.fillRect(-28, -3, 54, 3);
  // 꼬리
  ctx.beginPath();
  ctx.moveTo(-28, -10);
  ctx.lineTo(-40, -22);
  ctx.lineTo(-40, -6);
  ctx.closePath();
  ctx.fillStyle = '#3f88c5';
  ctx.fill();
  // 날개
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.lineTo(14, -26);
  ctx.lineTo(22, -24);
  ctx.lineTo(4, -10);
  ctx.closePath();
  ctx.fill();
  // 프로펠러
  const spin = Math.sin(t * 30) * 10;
  ctx.strokeStyle = '#5a6b7a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, -5);
  ctx.lineTo(28 + spin, -5 - Math.abs(spin) * 0.4);
  ctx.stroke();
  ctx.fillStyle = '#c95040';
  ctx.beginPath();
  ctx.arc(28, -5, 2.6, 0, TAU);
  ctx.fill();
  portholes(ctx, -18, -7, 5, 8, 2);
  bowFoam(ctx, 0, 9, 30, t, p.seed);
  drawPassengers(ctx, p.passengers ?? 0, -4, -13, 30, t, p.seed);
  ctx.restore();
}

/** Phase 10 — 열기구 (VIP 2명 · Lv.5): 하늘에 떠 있는 기구와 바구니 */
function drawBalloon(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const { bob, tilt, swell } = boatFloat(p, t, 4.2, 1.1, 0.03);
  const x = p.x + Math.sin(t * 0.7 + ((p.seed * 37) % 628) / 100) * 3;
  const y = p.y - 64 + bob;
  ctx.save();
  // 그림자 (물 위) — 높이 오르면 작고 옅어진다
  const sh = 1 - swell * 0.12;
  ellipseFill(ctx, p.x, p.y + 8, 18 * sh, 6 * sh, `rgba(10, 50, 70, ${0.22 - swell * 0.06})`);
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.translate(-x, -y);
  // 기구 몸통
  const grad = ctx.createLinearGradient(x - 22, y, x + 22, y);
  grad.addColorStop(0, '#ff8f6b');
  grad.addColorStop(0.5, '#ffd36b');
  grad.addColorStop(1, '#6fb6ff');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y - 26, 22, 26, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y - 52);
  ctx.quadraticCurveTo(x - 8, y - 26, x - 2, y - 2);
  ctx.moveTo(x, y - 52);
  ctx.quadraticCurveTo(x + 8, y - 26, x + 2, y - 2);
  ctx.stroke();
  // 밧줄
  ctx.strokeStyle = '#6b5535';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 2);
  ctx.lineTo(x - 6, y + 12);
  ctx.moveTo(x + 8, y - 2);
  ctx.lineTo(x + 6, y + 12);
  ctx.stroke();
  // 바구니
  ctx.fillStyle = '#a8703f';
  rrPath(ctx, x - 9, y + 11, 18, 12, 3);
  ctx.fill();
  ctx.strokeStyle = '#7a4f28';
  ctx.stroke();
  drawPassengers(ctx, p.passengers ?? 0, x, y + 12, 9, t, p.seed);
  ctx.restore();
}

/** Phase 10 — 대형 크루즈 (60명 · Lv.7): 3층 흰 여객선 */
function drawCruise(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const { bob, tilt, swell } = boatFloat(p, t, 3.8, 0.85, 0.016);
  const x = p.x;
  const y = p.y;
  boatWater(ctx, x, y + 15, 58, 18, swell);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(tilt);
  // 선체
  ctx.beginPath();
  ctx.moveTo(-56, -4);
  ctx.lineTo(-40, -18);
  ctx.lineTo(34, -18);
  ctx.lineTo(58, -2);
  ctx.lineTo(46, 14);
  ctx.lineTo(-14, 18);
  ctx.lineTo(-44, 10);
  ctx.closePath();
  ctx.fillStyle = '#1f4f78';
  ctx.fill();
  ctx.fillStyle = '#e8eef5';
  ctx.fillRect(-40, -12, 76, 6);
  // 3층 객실
  ctx.fillStyle = '#fbf9f2';
  rrPath(ctx, -42, -36, 78, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#ffe7a1';
  for (let i = 0; i < 8; i += 1) ctx.fillRect(-36 + i * 9, -32, 5, 5);
  ctx.fillStyle = '#f1ede2';
  rrPath(ctx, -32, -50, 60, 15, 4);
  ctx.fill();
  ctx.fillStyle = '#ffe7a1';
  for (let i = 0; i < 6; i += 1) ctx.fillRect(-26 + i * 9, -46, 5, 5);
  ctx.fillStyle = '#ffffff';
  rrPath(ctx, -18, -62, 32, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd76b';
  ctx.fillRect(-13, -58, 22, 4);
  // 굴뚝
  ctx.fillStyle = '#2a3a4a';
  ctx.fillRect(6, -72, 8, 12);
  ctx.fillStyle = '#e5493c';
  ctx.fillRect(5, -74, 10, 4);
  funnelSmoke(ctx, 10, -76, t, p.seed);
  // 디테일 — 선체 음영·포트홀 2줄·난간·구명튜브·물보라
  ctx.fillStyle = 'rgba(8, 30, 55, 0.3)';
  ctx.beginPath();
  ctx.moveTo(-44, 10); ctx.lineTo(46, 14); ctx.lineTo(34, 18); ctx.lineTo(-14, 18); ctx.closePath(); ctx.fill();
  portholes(ctx, -32, 2, 9, 8, 2.2);
  railing(ctx, -41, 35, -38);
  railing(ctx, -31, 27, -52);
  lifeRing(ctx, 40, -26, 3.8);
  lifeRing(ctx, -38, -26, 3.8);
  bowFoam(ctx, 0, 16, 60, t, p.seed);
  drawPassengers(ctx, p.passengers ?? 0, -2, -63, 44, t, p.seed);
  ctx.restore();
}

/** Phase 10 — 군도 셔틀 보트 (정원 12명) — 작은 초록 보트 */
function drawShuttleBoat(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const { bob, tilt, swell } = boatFloat(p, t, 3, 1.9, 0.04);
  const x = p.x;
  const y = p.y;
  boatWater(ctx, x, y + 7, 21, 7.5, swell);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(tilt);
  ctx.beginPath();
  ctx.moveTo(-18, -2);
  ctx.lineTo(-11, -9);
  ctx.lineTo(10, -9);
  ctx.lineTo(20, -1);
  ctx.lineTo(15, 6);
  ctx.lineTo(-4, 8);
  ctx.lineTo(-14, 4);
  ctx.closePath();
  ctx.fillStyle = '#2f8f6f';
  ctx.fill();
  ctx.fillStyle = '#f5f1e2';
  ctx.fillRect(-12, -14, 20, 7);
  ctx.fillStyle = '#ffe7a1';
  ctx.fillRect(-9, -12, 5, 3);
  ctx.fillRect(-2, -12, 5, 3);
  ctx.fillStyle = '#ffd76b';
  ctx.beginPath();
  ctx.arc(10, -14, 2, 0, TAU);
  ctx.fill();
  // 디테일 — 지붕·포트홀·구명튜브·물보라
  ctx.fillStyle = '#1f6f52';
  ctx.fillRect(-13, -17, 22, 3);
  portholes(ctx, -8, 1, 4, 6, 1.5);
  lifeRing(ctx, 13, -10, 2.8);
  bowFoam(ctx, 0, 7, 22, t, p.seed);
  drawPassengers(ctx, p.passengers ?? 0, -2, -17, 18, t, p.seed);
  ctx.restore();
}

/* ---------- 다리 · 셔틀 정류장 · 청소 로봇 (Phase 10) ---------- */

function drawBridge(ctx: CanvasRenderingContext2D, p: PropDef) {
  const c = tileCenter(Math.floor(p.x), Math.floor(p.y));
  const hw = TILE_W / 2 - 2;
  const hh = TILE_H / 2 - 1.6;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - hh);
  ctx.lineTo(c.x + hw, c.y);
  ctx.lineTo(c.x, c.y + hh);
  ctx.lineTo(c.x - hw, c.y);
  ctx.closePath();
  ctx.fillStyle = '#c08a52';
  ctx.fill();
  ctx.strokeStyle = '#7a4f28';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 판자 줄
  ctx.strokeStyle = 'rgba(110, 70, 36, 0.55)';
  ctx.lineWidth = 1;
  for (let k = -2; k <= 2; k += 1) {
    ctx.beginPath();
    ctx.moveTo(c.x - hw + Math.abs(k) * 6 + 8, c.y + k * 5.2);
    ctx.lineTo(c.x + hw - Math.abs(k) * 6 - 8, c.y + k * 5.2);
    ctx.stroke();
  }
  // 난간 기둥
  ctx.fillStyle = '#8f5c30';
  ctx.fillRect(c.x - hw + 4, c.y - hh + 5, 3, 12);
  ctx.fillRect(c.x + hw - 7, c.y - hh + 5, 3, 12);
  ctx.restore();
}

function drawShuttleStop(ctx: CanvasRenderingContext2D, p: PropDef) {
  const x = p.x;
  const y = p.y;
  ctx.save();
  groundShadow(ctx, x, y + 1, 11, 4.5, 0.18);
  // 작은 부두 판
  ctx.fillStyle = '#b9824e';
  rrPath(ctx, x - 13, y - 7, 26, 9, 2);
  ctx.fill();
  ctx.strokeStyle = '#7a4f28';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 기둥 + 표지판
  ctx.fillStyle = '#6f4a28';
  ctx.fillRect(x - 1.5, y - 34, 3, 28);
  ctx.fillStyle = '#2f8f6f';
  rrPath(ctx, x - 13, y - 44, 26, 14, 3);
  ctx.fill();
  ctx.fillStyle = '#fff8e6';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 40);
  ctx.lineTo(x - 1, y - 37);
  ctx.lineTo(x - 6, y - 34);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 6, y - 40);
  ctx.lineTo(x + 1, y - 37);
  ctx.lineTo(x + 6, y - 34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRobot(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const x = p.x;
  const y = p.y + Math.sin(t * 5) * 0.9;
  ctx.save();
  groundShadow(ctx, x, y + 1, 9, 3.5, 0.2);
  // 바퀴 달린 몸통
  ctx.fillStyle = '#dfe7ee';
  rrPath(ctx, x - 8, y - 13, 16, 13, 4);
  ctx.fill();
  ctx.strokeStyle = '#9fb1c0';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 눈
  ctx.fillStyle = '#2f6f9a';
  ctx.beginPath();
  ctx.arc(x - 3, y - 8, 1.8, 0, TAU);
  ctx.arc(x + 3, y - 8, 1.8, 0, TAU);
  ctx.fill();
  // 안테나
  ctx.strokeStyle = '#8aa2b8';
  ctx.beginPath();
  ctx.moveTo(x, y - 13);
  ctx.lineTo(x, y - 18);
  ctx.stroke();
  ctx.fillStyle = '#ff6b6b';
  ctx.beginPath();
  ctx.arc(x, y - 19, 2, 0, TAU);
  ctx.fill();
  // 청소 브러시
  ctx.fillStyle = '#7fd0c0';
  ctx.fillRect(x - 13, y - 6, 5, 3);
  ctx.restore();
}

/* ---------- 대기(idle) 애니메이션 — 가만히 서 있을 때 ---------- */

/**
 * 서 있는 사람의 대기 움직임 — 숨쉬기 · 무게중심 흔들림 · 둘러보기 · 가끔 기지개 · 눈 깜빡임.
 * seed 마다 주기·위상이 달라서 여러 명이 같은 동작을 동시에 하지 않는다.
 * t 가 0 으로 고정된 정지 프레임(움직임 줄이기)에서는 중립 자세를 돌려준다.
 */
export interface IdleMotion {
  /** 숨쉬기 -1~1 (상체가 살짝 오르내린다) */
  breathe: number;
  /** 무게중심 좌우 흔들림 -1~1 */
  sway: number;
  /** 둘러보기 -1~1 (양끝에서 잠깐 머문다) */
  look: number;
  /** 기지개 0~1 (가끔 한 번, 팔을 머리 위로) */
  stretch: number;
  /** 눈 깜빡이는 중인지 */
  blink: boolean;
}

const IDLE_NEUTRAL: IdleMotion = { breathe: 0, sway: 0, look: 0, stretch: 0, blink: false };

function idleHash(seed: number, salt: number): number {
  const s = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function idleMotion(t: number, seed: number, allowStretch = true): IdleMotion {
  if (!(t > 0)) return IDLE_NEUTRAL;
  const ph = idleHash(seed, 1) * TAU;
  const breathe = Math.sin(t * 1.9 + ph);
  const sway = Math.sin(t * 0.85 + ph * 1.7);
  const look = Math.tanh(2.4 * Math.sin(t * 0.5 + ph * 2.3));
  // 기지개 — 9~15초에 한 번, 1.7초 동안 팔을 쭉 올렸다 내린다
  let stretch = 0;
  if (allowStretch) {
    const period = 9 + idleHash(seed, 2) * 6;
    const cyc = (t + idleHash(seed, 3) * period) % period;
    if (cyc < 1.7) {
      const k = Math.sin((cyc / 1.7) * Math.PI);
      stretch = k * k * (3 - 2 * k);
    }
  }
  // 눈 깜빡임 — 2.8~4.6초에 한 번, 0.13초
  const blinkPeriod = 2.8 + idleHash(seed, 4) * 1.8;
  const blink = (t + idleHash(seed, 5) * blinkPeriod) % blinkPeriod < 0.13;
  return { breathe, sway, look, stretch, blink };
}

/**
 * 일꾼 머리 위치의 대기 오프셋 — 말풍선이 머리 위를 따라갈 때 그림과 같은 값을 쓴다.
 * (걷기·채취 흔들림은 말풍선 쪽에서 따로 더한다)
 */
export function workerIdleHeadOffset(t: number, seed: number, allowStretch = true): { x: number; y: number } {
  const m = idleMotion(t, seed, allowStretch);
  return {
    x: m.sway * 0.7 + m.look * 0.9,
    y: -m.breathe * 0.45 - m.stretch * 2.2,
  };
}

/** Phase 13 (2027-01-01 개편) — 일꾼 그리기: 걷기·채취·운반이 모두 실시간 리듬으로 움직이는 작은 작업복 캐릭터 */
function armStroke(ctx: CanvasRenderingContext2D, sx: number, sy: number, hx: number, hy: number, w = 2.2) {
  ctx.strokeStyle = '#e8b98a';
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(hx, hy);
  ctx.stroke();
}

/** 운반 중인 자원 상자 — 몸 앞에 두 손으로 든 작은 나무 상자 (자원 글리프 포함) */
function drawCarriedCrate(ctx: CanvasRenderingContext2D, kind: string, cx: number, cy: number) {
  const w = 16;
  const h = 12;
  ctx.save();
  ctx.fillStyle = '#cf9350';
  rrPath(ctx, cx - w / 2, cy - h / 2, w, h, 2.6);
  ctx.fill();
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 널빤지 선
  ctx.strokeStyle = 'rgba(120, 78, 38, 0.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 + 1.2, cy - 1.6);
  ctx.lineTo(cx + w / 2 - 1.2, cy - 1.6);
  ctx.moveTo(cx - 3.6, cy - h / 2 + 0.8);
  ctx.lineTo(cx - 3.6, cy + h / 2 - 0.8);
  ctx.moveTo(cx + 3.8, cy - h / 2 + 0.8);
  ctx.lineTo(cx + 3.8, cy + h / 2 - 0.8);
  ctx.stroke();
  // 자원 글리프
  const gy = cy - 0.4;
  if (kind === 'wood') {
    ctx.fillStyle = '#a8693a';
    ctx.beginPath();
    ctx.arc(cx - 3.6, gy, 2.2, 0, TAU);
    ctx.arc(cx + 0.2, gy - 0.3, 2.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ecc18c';
    ctx.beginPath();
    ctx.arc(cx - 3.6, gy, 1.0, 0, TAU);
    ctx.arc(cx + 0.2, gy - 0.3, 1.1, 0, TAU);
    ctx.fill();
  } else if (kind === 'fish') {
    ctx.fillStyle = '#4a9fd8';
    ctx.beginPath();
    ctx.ellipse(cx - 0.4, gy, 4.6, 2.5, -0.15, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 3.4, gy);
    ctx.lineTo(cx + 6.2, gy - 2.4);
    ctx.lineTo(cx + 6.2, gy + 2.4);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'veggie') {
    ctx.fillStyle = '#5cb85c';
    ctx.beginPath();
    ctx.ellipse(cx, gy, 3.6, 2.8, 0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2f8f4f';
    ctx.fillRect(cx - 0.9, gy - 4.2, 1.8, 2.2);
  } else {
    // 돌·철·금 — 각진 광석 덩이
    ctx.fillStyle = kind === 'gold' ? '#f2b632' : kind === 'iron' ? '#5f7ba8' : '#8f9aa4';
    ctx.beginPath();
    ctx.moveTo(cx - 3.6, gy + 1.8);
    ctx.lineTo(cx - 2.6, gy - 2.0);
    ctx.lineTo(cx + 0.6, gy - 3.0);
    ctx.lineTo(cx + 3.2, gy - 0.8);
    ctx.lineTo(cx + 2.4, gy + 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(cx - 1.4, gy - 1.6, 1.1, 0, TAU);
    ctx.fill();
  }
  // 손 — 상자 옆을 감싼다
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(cx - 5.4, cy - 1.0, 1.9, 0, TAU);
  ctx.arc(cx + 5.4, cy + 0.6, 1.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * Phase 13 (2027-01-01 개편) — 일꾼 그리기.
 * 로컬 좌표(발밑 원점 · +x 바라보는 앞 · +y 아래)로 옮겨 그려 좌우 반전(face)과 몸통 기울기(lean)를
 * 한 번만 적용한다. 걷기는 두 다리를 번갈아 내딛고 팔을 반대로 흔들며 몸이 통통 튄다(먼지 퍼프는 아주 옅게).
 * 채취는 자원별 동작이 다르다 — 나무 도끼질 · 광석 곡괭이질(들어 올렸다 빠르게 내리찍기),
 * 채소 허리 굽히기+호미질, 물고기 낚싯대 드리우기+찌. 자원을 들고 갈 땐 몸 앞에 상자를 안정적으로 든다.
 */
/** 2027-01-02 사용자 요청 "일꾼들이 자원을 캘 때마다 복장을 바꿔줘" — 담당/운반 자원에 따른 작업복 */
type WorkerOutfit = 'default' | 'lumber' | 'miner' | 'farmer' | 'fisher';

interface WorkerLook {
  body: string;
  bodyShade: string;
  trim: string;
  pocket: string;
  strap: string;
  hat: 'straw' | 'beanie' | 'hardhat' | 'bucket';
  hatMain: string;
  hatDark: string;
  hatBand?: string;
  flannel?: boolean;
  /** 2027-01-02 — 작업 바지 색 (없으면 기존 갈색 작업화 바지) */
  pants?: string;
  pantsShade?: string;
}

const WORKER_LOOKS: Record<WorkerOutfit, WorkerLook> = {
  // 유휴·모닥불(warm/idle) — 기존 기본 일꾼 복장 (초록 작업복 + 밀집모자)
  default: { body: '#3f9a78', bodyShade: '#2e7a5f', trim: '#2e7a5f', pocket: '#358a6a', strap: '#8a5a33', hat: 'straw', hatMain: '#e8c66a', hatDark: '#c9a94c' },
  // 나무(wood) — 벌목꾼: 차분한 벽돌·버건디 플란넬 셔츠 + 진청 데님 작업바지 + 갈색 가죽 벨트 + 짙은 차콜/네이비 니트 비니
  lumber: { body: '#8e3b35', bodyShade: '#6f2c28', trim: '#5c3d28', pocket: '#7e342f', strap: '#5c3d28', hat: 'beanie', hatMain: '#2c3645', hatDark: '#1e2632', hatBand: '#a84a40', flannel: true, pants: '#354d6b', pantsShade: '#293c54' },
  // 돌·철·금(stone/iron/gold) — 광부: 남색 작업복 + 노란 안전모 (철·금은 헤드램프 반짝)
  miner: { body: '#3b56a0', bodyShade: '#2c4280', trim: '#24376b', pocket: '#34509a', strap: '#f2b632', hat: 'hardhat', hatMain: '#f8c21c', hatDark: '#d39a08', hatBand: '#33415c' },
  // 채소(veggie) — 농부: 초록 멜빵바지 + 밀짚모자
  farmer: { body: '#5aa845', bodyShade: '#3f8233', trim: '#356f2b', pocket: '#4f9a3d', strap: '#c79a54', hat: 'straw', hatMain: '#f1d27a', hatDark: '#cfa94e', hatBand: '#3f8233' },
  // 물고기(fish) — 어부: 파란 조끼 + 베이지/네이비 버킷햇
  fisher: { body: '#4c8fd6', bodyShade: '#3571b3', trim: '#2a5b94', pocket: '#3f82c8', strap: '#e9e1cf', hat: 'bucket', hatMain: '#e7d8b6', hatDark: '#b8a47c', hatBand: '#274a78' },
};

/** 2027-01-02 — 일꾼 작업복 목록: 실제로 일하는(채취·운반) 상태에서만 그 자원의 복장을 입는다.
 *  idle · warm · toCampfire · toPoint 처럼 일하지 않는 상태는 task/focus 에 이전 자원이 남아 있어도 항상 기본 복장. */
const WORK_OUTFIT_PHASES = new Set(['toNode', 'gather', 'wait', 'toWarehouse', 'unload', 'deposit']);
/** 지금 복장 — 일하는 중에만 운반 중인 자원(있으면) 또는 담당 자원의 복장, 그 밖엔 기본 일꾼 복장 */
export function workerOutfitFor(phase: string, focus: string, carryKind?: string): WorkerOutfit {
  if (!WORK_OUTFIT_PHASES.has(phase)) return 'default';
  const kind = carryKind ?? focus;
  if (kind === 'wood') return 'lumber';
  if (kind === 'stone' || kind === 'iron' || kind === 'steel' || kind === 'gold') return 'miner';
  if (kind === 'veggie') return 'farmer';
  if (kind === 'fish') return 'fisher';
  return 'default';
}

function drawWorker(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const x = p.x;
  const y = p.y;
  const phase = p.workerPhase ?? 'toNode';
  const gathering = phase === 'gather';
  const warming = phase === 'warm';
  const waiting = phase === 'wait';
  const unloading = phase === 'unload';
  /** 2027-01-03 (v2.1.119) — 🧹 청소: 빗자루로 쓰레기를 쓸어 담는 모션 */
  const sweeping = phase === 'sweep';
  const walking = !!p.walk && !gathering;
  const carrying = !!p.carryKind;
  const idle = !gathering && !walking && !warming && !unloading && !sweeping;
  const un = unloading ? unloadPose(p.unloadProgress ?? 0) : null;
  const toolKind = p.variant ?? 'wood';
  // 2027-01-02 — 자원별 작업복: 벌목꾼(wood) · 광부(stone/iron/gold) · 농부(veggie) · 어부(fish) · 기본(warm/idle)
  const outfitKind = workerOutfitFor(phase, toolKind, p.carryKind);
  const look = WORKER_LOOKS[outfitKind];
  const minerLamp =
    outfitKind === 'miner' &&
    (toolKind === 'iron' || toolKind === 'gold' || p.carryKind === 'iron' || p.carryKind === 'gold');
  const face: 1 | -1 = p.face ?? 1;
  const seed = p.seed;
  // 이동 방향별 모습 — 위=뒷모습 · 아래=앞모습 · 좌우=옆모습 (채취·대기는 기존 모습)
  const dirBack = walking && p.dir === 'up';
  const dirFront = walking && p.dir === 'down';
  const dirSide = walking && (p.dir === 'left' || p.dir === 'right');
  const dirVert = dirBack || dirFront;

  // ---------- 모션 값 (실시간 위상) ----------
  const walkSpeed = p.walkSpeed;
  const bob = workerBodyBob(phase, toolKind, t, seed, walkSpeed); // 위(+)/아래(-)
  // 대기열(wait)은 기지개 없이 숨쉬기·두리번거리기만 하는 준비 자세 — 채취 스윙은 없다
  const idleM = idle ? idleMotion(t, seed, !carrying && phase !== 'deposit' && !waiting) : IDLE_NEUTRAL;
  const stride = walkStride(t, seed, walkSpeed);
  const swing: SwingPose | null = gathering && toolKind !== 'fish' && toolKind !== 'veggie' ? gatherSwing(t, seed) : null;
  const veg = gathering && toolKind === 'veggie' ? veggiePose(t, seed) : null;
  const rod = gathering && toolKind === 'fish' ? rodPose(t, seed) : null;
  const warm = warming ? warmPose(t, seed) : null;

  // 몸 기울기(앞으로 +) — 걷기는 살짝 앞으로, 도구질은 내리찍을 때, 채소는 허리를 굽힌다, 불 쬐기는 모닥불 쪽으로 살짝
  let lean = 0;
  if (walking) lean = dirVert ? Math.sin(stride) * 0.035 : 0.05 + 0.03 * Math.sin(stride * 2) + (carrying ? -0.06 : 0);
  else if (swing) lean = 0.04 + 0.2 * swing.down;
  else if (veg) lean = 0.06 + 0.78 * veg.bend;
  else if (warm) lean = 0.09 + 0.035 * warm.breathe;
  else if (sweeping) lean = 0.14 + 0.08 * Math.sin(t * 5.2 + seed * 0.31);
  else if (un) lean = 0.04 + 0.34 * un.bend;
  else if (idle) lean = (waiting ? 0.035 : 0) + idleM.sway * 0.02;

  // ---------- 그림자 · 발걸음 먼지 (땅에 고정) ----------
  groundShadow(ctx, x, y + 1.5, 7.5 + (carrying ? 1.8 : 0), 3.2, 0.2);
  if (walking && (p.moveX || p.moveY)) {
    const a = walkStepFraction(t, seed, walkSpeed);
    const mx = p.moveX ?? 0;
    const my = p.moveY ?? 0;
    const alpha = 0.24 * (1 - a) * (1 - a);
    if (alpha > 0.01) {
      const px = x - mx * (1.5 + 8.5 * a);
      const py = y + 1.4 - my * (1.5 + 8.5 * a) * 0.5;
      ctx.fillStyle = `rgba(228, 211, 180, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px - my * 2.0, py, 1.5 + 2.0 * a, 0.9 + 1.0 * a, 0, 0, TAU);
      ctx.ellipse(px + my * 2.2, py + 0.5, 1.1 + 1.4 * a, 0.7 + 0.7 * a, 0, 0, TAU);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(face, 1); // 로컬 좌표: 원점=발밑, +x=바라보는 앞, +y=아래

  const hipY = -6.2;
  ctx.lineCap = 'round';

  // ---------- 다리 ----------
  let nearFoot = { x: 2.2, y: 0.1 };
  let farFoot = { x: -2.0, y: 0.1 };
  if (walking && dirVert) {
    // 앞·뒷모습 — 좌우 발을 번갈아 들어 올리며 걷는다
    nearFoot = { x: 2.5, y: 0.1 - Math.max(0, Math.sin(stride)) * 2.4 };
    farFoot = { x: -2.5, y: 0.1 - Math.max(0, -Math.sin(stride)) * 2.4 };
  } else if (walking) {
    const a = Math.sin(stride) * 0.55;
    nearFoot = { x: Math.sin(a) * 6.3, y: hipY + Math.cos(a) * 6.3 };
    farFoot = { x: Math.sin(-a) * 6.3, y: hipY + Math.cos(-a) * 6.3 };
  } else if (gathering || carrying) {
    nearFoot = { x: 3.0, y: 0.2 };
    farFoot = { x: -2.6, y: 0.2 };
  }
  const leg = (fx: number, fy: number, color: string, w: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(dirVert ? fx * 0.55 : 0, hipY);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.fillStyle = '#3d2d1f';
    ctx.beginPath();
    ctx.ellipse(fx + (dirVert ? 0 : 0.9), fy, dirVert ? 1.7 : 2.0, 1.1, 0, 0, TAU);
    ctx.fill();
  };
  leg(farFoot.x, farFoot.y, look.pantsShade ?? '#4a3828', 2.1);
  leg(nearFoot.x, nearFoot.y, look.pants ?? '#5a4634', 2.4);

  // ---------- 상체 (골반 기준으로 기울인다) ----------
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(lean);

  const shX = 3.2;
  const shY = -8.6;

  // 먼 쪽 팔 (몸 뒤) — 하는 일에 맞춰 미리 정한다
  if (swing) {
    armStroke(ctx, -3.0, -8.4, -5.8, -4.2 + swing.windup * 1.6, 2.1);
  } else if (un) {
    // 저장고 납품 — 먼 쪽 팔도 앞으로 모아 상자를 저장고 쪽에 밀어 넣는다
    armStroke(ctx, -3.2, shY, 4.2 + 5.2 * un.slide, -4.8 - 1.0 * un.slide, 2.1);
  } else if (sweeping) {
    // 🧹 청소 — 먼 쪽 팔도 빗자루 자루를 한아 잡는다
    const sw = Math.sin(t * 5.2 + seed * 0.31);
    armStroke(ctx, -3.0, shY, 5.2 + sw * 2.2, -3.2, 2.1);
  } else if (carrying && dirVert) {
    // 앞·뒷모습 운반 — 왼쪽 팔은 상자 왼쪽을 받친다 (뒷모습은 몸에 가려 손만 보인다)
    armStroke(ctx, -3.4, shY, -7.6, -4.4 + (walking ? Math.sin(stride) * 0.3 : 0), 2.1);
  } else if (carrying) {
    // 상자를 받치는 먼 쪽 팔 (상자에 가려진다)
    armStroke(ctx, -3.2, shY, 9.0, -4.8 + (walking ? Math.sin(stride) * 0.3 : 0), 2.1);
  } else if (veg) {
    armStroke(ctx, -3.0, -8.4, -1.6 + 2.4 * veg.bend, -2.0 + 3.2 * veg.bend, 2.1);
  } else if (rod) {
    armStroke(ctx, -2.6, -8.0, 1.6, -5.6, 2.1);
  } else if (warm) {
    // 불 쬐기 — 먼 쪽 팔도 앞으로 모아 두 손을 불 쪽에 뻗는다
    armStroke(ctx, -3.0, -8.4, 5.8, -4.8 + warm.rub * 0.65, 2.1);
  } else if (idle) {
    // 대기 팔 — 숨쉬기에 맞춰 살랑이고, 기지개 때는 머리 위로
    for (const side of [-1, 1] as const) {
      const sx0 = side * 3.1;
      const restX = side * 6.3;
      const restY = -2.4 + idleM.breathe * 0.6 * side;
      const upX = side * 4.6;
      const upY = -21.5;
      armStroke(ctx, sx0, -8.4, restX + (upX - restX) * idleM.stretch, restY + (upY - restY) * idleM.stretch, 2.1);
    }
  } else if (walking && dirVert) {
    // 앞·뒷모습 걷기 — 왼쪽 팔을 몸 옆에서 앞뒤로 흔든다 (손 높이가 오르내린다)
    armStroke(ctx, -3.4, -8.4, -6.4, -2.6 + Math.sin(stride) * 1.5, 2.1);
  } else if (walking) {
    // 걷기 — 다리와 반대로 흔드는 먼 쪽 팔
    const a = -Math.sin(stride) * 0.6;
    armStroke(ctx, -3.1, -8.4, -3.1 + Math.sin(a) * 6.0, -8.4 + Math.cos(a) * 6.0, 2.1);
  }

  // 몸통 (자원별 작업복) — 기지개 때는 살짝 길어진다
  const bodyTop = -10.6 - idleM.stretch * 0.6;
  const bodyH = 11.2 + idleM.stretch * 0.6;
  ctx.fillStyle = look.body;
  rrPath(ctx, -5.2, bodyTop, 10.4, bodyH, 3.4);
  ctx.fill();
  if (look.flannel) {
    // 벌목꾼 — 빨간 플란넬 체크 무늬
    ctx.save();
    rrPath(ctx, -5.2, bodyTop, 10.4, bodyH, 3.4);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 214, 198, 0.5)';
    for (const gx of [-3.6, -0.2, 3.2]) ctx.fillRect(gx, bodyTop, 1.5, bodyH);
    for (const gy of [-9.2, -6.4, -3.8]) ctx.fillRect(-5.4, gy, 10.8, 1.3);
    ctx.restore();
  } else if (outfitKind === 'miner') {
    // 광부 — 남색 작업복 위 노란 멜빵끈 두 줄
    ctx.fillStyle = look.strap;
    ctx.fillRect(-3.9, bodyTop + 0.2, 1.4, 5.4);
    ctx.fillRect(2.5, bodyTop + 0.2, 1.4, 5.4);
  } else if (outfitKind === 'farmer') {
    // 농부 — 초록 멜빵바지: 밝은 셔츠 소매 위에 멜빵끈
    ctx.fillStyle = 'rgba(255, 248, 225, 0.9)';
    ctx.fillRect(-5.0, bodyTop + 0.6, 10.0, 2.2);
    ctx.fillStyle = look.strap;
    ctx.fillRect(-3.6, bodyTop + 0.2, 1.3, 5.8);
    ctx.fillRect(2.3, bodyTop + 0.2, 1.3, 5.8);
  } else if (outfitKind === 'fisher') {
    // 어부 — 하늘색 조끼 위 흰 셔츠 소매 라인
    ctx.fillStyle = 'rgba(240, 249, 255, 0.92)';
    ctx.fillRect(-5.0, bodyTop + 5.4, 10.0, 1.6);
  }
  ctx.fillStyle = look.trim;
  ctx.fillRect(-5.2, -3.3, 10.4, 2);
  if (dirFront) {
    // 앞모습 — 단추 줄과 가슴 주머니 (플란넬은 단추만)
    if (!look.flannel) {
      ctx.fillStyle = look.trim;
      ctx.fillRect(-0.5, -10.2, 1, 6.6);
    }
    ctx.fillStyle = look.flannel ? '#ffe9d6' : '#eaf6ef';
    for (const by of [-9.2, -7.2, -5.2]) { ctx.beginPath(); ctx.arc(0, by, 0.55, 0, TAU); ctx.fill(); }
    ctx.fillStyle = look.pocket;
    rrPath(ctx, 1.8, -9.4, 2.6, 2.4, 0.6); ctx.fill();
  } else if (dirBack) {
    // 뒷모습 — 어깨끈 X자와 등판 그늘
    ctx.fillStyle = 'rgba(10, 20, 30, 0.22)';
    rrPath(ctx, -5.2, -10.6, 10.4, 11.2, 3.4); ctx.fill();
    ctx.strokeStyle = look.strap;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-3.6, -10.2); ctx.lineTo(3.6, -3.8);
    ctx.moveTo(3.6, -10.2); ctx.lineTo(-3.6, -3.8);
    ctx.stroke();
  }

  // 머리 — 대기 중에는 둘러보는 쪽으로 살짝 움직인다
  const hx = dirVert ? 0 : 0.4 + idleM.look * 0.9;
  const hy = -13.9 - idleM.stretch * 0.5 + idleM.breathe * 0.3;
  ctx.fillStyle = '#f6d3ad';
  ctx.beginPath();
  ctx.arc(hx, hy, 4.4, 0, TAU);
  ctx.fill();
  if (dirBack) {
    // 뒷모습 — 얼굴이 보이지 않게 머리 뒤를 머리카락으로 덮는다
    ctx.fillStyle = '#5a3a22';
    ctx.beginPath();
    ctx.arc(hx, hy + 0.5, 4.35, 0, TAU);
    ctx.fill();
  }
  if (dirSide) {
    // 옆모습 — 코가 앞쪽으로 살짝 나온다
    ctx.fillStyle = '#f6d3ad';
    ctx.beginPath();
    ctx.arc(hx + 4.3, hy + 0.7, 1.15, 0, TAU);
    ctx.fill();
  }
  // 모자 — 자원별 작업복: 밀짚모자(기본·농부) · 비니(벌목꾼) · 안전모(광부) · 버킷햇(어부)
  if (look.hat === 'beanie') {
    ctx.fillStyle = look.hatMain;
    ctx.beginPath();
    ctx.arc(hx, hy - 2.5, 4.1, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(hx - 4.1, hy - 3.4, 8.2, 3.3);
    ctx.fillStyle = look.hatDark;
    for (const rx of [-2.9, -1.0, 0.9, 2.8]) ctx.fillRect(hx + rx - 0.35, hy - 3.2, 0.7, 2.9);
    if (look.hatBand) {
      ctx.fillStyle = look.hatBand;
      ctx.beginPath();
      ctx.arc(hx, hy - 6.9, 1.5, 0, TAU);
      ctx.fill();
    }
  } else if (look.hat === 'hardhat') {
    ctx.fillStyle = look.hatMain;
    ctx.beginPath();
    ctx.arc(hx, hy - 2.4, 4.4, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx + (dirSide ? 1.2 : 0), hy - 2.2, dirSide ? 6.6 : 5.1, 1.7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = look.hatDark;
    ctx.fillRect(hx - 0.75, hy - 6.5, 1.5, 3.7);
    if (minerLamp) {
      // 철·금광석 광부 — 안전모 헤드램프 반짝
      const lx = hx + (dirSide ? 3.4 : 0);
      ctx.fillStyle = '#fffbe0';
      ctx.beginPath();
      ctx.arc(lx, hy - 3.5, 1.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 236, 140, 0.95)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 242, 170, 0.35)';
      ctx.beginPath();
      ctx.arc(lx, hy - 3.5, 2.9, 0, TAU);
      ctx.fill();
    }
  } else if (look.hat === 'bucket') {
    ctx.fillStyle = look.hatMain;
    ctx.beginPath();
    ctx.moveTo(hx - 3.4, hy - 5.8);
    ctx.lineTo(hx + 3.4, hy - 5.8);
    ctx.lineTo(hx + 4.3, hy - 2.4);
    ctx.lineTo(hx - 4.3, hy - 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx + (dirSide ? 1.1 : 0), hy - 2.3, dirSide ? 6.9 : 6.3, 1.9, 0, 0, TAU);
    ctx.fill();
    if (look.hatBand) {
      ctx.fillStyle = look.hatBand;
      ctx.fillRect(hx - 3.8, hy - 4.4, 7.6, 1.3);
    }
  } else {
    // 밀짚모자 (기본 일꾼 · 농부)
    ctx.fillStyle = look.hatMain;
    ctx.beginPath();
    ctx.ellipse(hx + (dirSide ? 1.1 : 0), hy - 2.9, dirSide ? 7.0 : 6.4, 2.3, idleM.look * 0.08, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx, hy - 3.9, 3.7, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = look.hatDark;
    ctx.fillRect(hx - 3.6, hy - 4.5, 7.2, 1.2);
    if (look.hatBand) {
      ctx.fillStyle = look.hatBand;
      ctx.fillRect(hx - 3.6, hy - 3.4, 7.2, 0.9);
    }
  }
  // 눈 — 뒷모습은 없고, 앞모습은 양눈, 옆모습은 한 눈. 깜빡이거나 기지개 켤 때는 감는다
  const eyeXs = dirBack ? [] : dirFront ? [-1.6, 1.6] : dirSide ? [2.7] : [1.3, 3.0];
  if (idleM.blink || idleM.stretch > 0.55) {
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 0.9;
    for (const ex of eyeXs) {
      ctx.beginPath();
      ctx.moveTo(hx + ex + idleM.look * 1.1 - 0.8, hy + 0.1);
      ctx.lineTo(hx + ex + idleM.look * 1.1 + 0.8, hy + 0.1);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    for (const ex of eyeXs) ctx.arc(hx + ex + idleM.look * 1.1, hy + 0.1, 0.75, 0, TAU);
    ctx.fill();
    if (dirFront) {
      // 앞모습 — 볼터치와 입
      ctx.fillStyle = 'rgba(255, 130, 130, 0.45)';
      ctx.beginPath();
      ctx.arc(hx - 3.1, hy + 1.6, 1.0, 0, TAU);
      ctx.arc(hx + 3.1, hy + 1.6, 1.0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#8a5a44';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(hx, hy + 1.5, 1.1, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  // ---------- 하는 일별 앞쪽 팔·도구 ----------
  if (swing) {
    const armLen = 7.0;
    const toolLen = toolKind === 'wood' ? 12.5 : 12;
    const th = swing.angle;
    // 들어 올릴수록 어깨가 앞·위로 — 자루가 얼굴을 가로지르지 않고 머리 위로 치켜 올라간다
    const shoulderX = shX + 3.6 * swing.windup;
    const shoulderY = shY - 2.4 * swing.windup;
    const handX = shoulderX + Math.cos(th) * armLen;
    const handY = shoulderY + Math.sin(th) * armLen;
    const tipX = handX + Math.cos(th) * toolLen;
    const tipY = handY + Math.sin(th) * toolLen;
    // 도구 (손을 중심으로 각도만큼 돌려 그린다)
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(th);
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2.8, 0);
    ctx.lineTo(toolLen, 0);
    ctx.stroke();
    if (toolKind === 'wood') {
      // 도끼날
      ctx.fillStyle = '#b9c4cc';
      ctx.beginPath();
      ctx.moveTo(toolLen - 2.0, -1.4);
      ctx.lineTo(toolLen + 4.4, -3.8);
      ctx.lineTo(toolLen + 5.0, 3.2);
      ctx.lineTo(toolLen - 2.0, 2.0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7b8791';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      // 곡괭이 — 자루 끝에서 양쪽으로 휜 쇠머리
      ctx.strokeStyle = '#8d99a5';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(toolLen - 5.0, -3.2);
      ctx.quadraticCurveTo(toolLen + 0.4, 1.6, toolLen + 4.8, -2.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(toolLen - 3.2, -1.9);
      ctx.quadraticCurveTo(toolLen + 0.4, 0.7, toolLen + 3.2, -1.5);
      ctx.stroke();
    }
    ctx.restore();
    // 휘두르는 팔 (도구 자루를 쥔 손까지)
    armStroke(ctx, shoulderX, shoulderY, handX, handY, 2.4);
    // 타격 순간 파편 — 자원 색 조각이 튀었다 흩어진다
    if (swing.after >= 0 && swing.after < 1) {
      const a2 = swing.after;
      const chipColors: Record<string, string[]> = {
        wood: ['#c98d54', '#8a5a33', '#6fbf5a'],
        stone: ['#b9b9b9', '#d9d9d9', '#8f8f8f'],
        iron: ['#aab0b8', '#d5dae0', '#7d8087'],
        gold: ['#f6c945', '#ffe9a6', '#d99a16'],
      };
      const cols = chipColors[toolKind] ?? chipColors.stone;
      for (let i = 0; i < 4; i += 1) {
        const ang = -1.2 + i * 0.46;
        const dist = 2 + a2 * (6 + i * 1.7);
        const px = tipX + Math.cos(ang) * dist;
        const py = tipY + Math.sin(ang) * dist + a2 * a2 * 8;
        ctx.globalAlpha = Math.max(0, 1 - a2) * 0.95;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath();
        ctx.arc(px, py, 1.5 * (1 - a2 * 0.45), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (swing.impact) {
        // 닿는 순간의 짧은 반짝임
        ctx.strokeStyle = 'rgba(255, 238, 176, 0.9)';
        ctx.lineWidth = 1.4;
        const r = 2.5 + a2 * 16;
        for (let i = 0; i < 4; i += 1) {
          const a3 = (i / 4) * TAU + 0.6;
          ctx.beginPath();
          ctx.moveTo(tipX + Math.cos(a3) * r * 0.45, tipY + Math.sin(a3) * r * 0.45);
          ctx.lineTo(tipX + Math.cos(a3) * r, tipY + Math.sin(a3) * r);
          ctx.stroke();
        }
      }
    }
  } else if (veg) {
    // 채소 — 허리를 굽히고 호미로 캐낸 뒤 잡아 당긴다
    const armA = 0.25 + 0.85 * veg.bend;
    const handX = shX + Math.cos(armA) * 6.2;
    const handY = shY + Math.sin(armA) * 6.2;
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(armA + 0.45);
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2.2, 0);
    ctx.lineTo(8.5, 0);
    ctx.stroke();
    ctx.strokeStyle = '#9aa4ad';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(8.5, 0);
    ctx.lineTo(11.0, 2.6);
    ctx.stroke();
    ctx.restore();
    armStroke(ctx, shX, shY, handX, handY, 2.4);
    if (veg.after >= 0 && veg.after < 1) {
      const a2 = veg.after;
      for (let i = 0; i < 3; i += 1) {
        const ang = -1.5 + i * 0.5;
        const dist = 2 + a2 * (5 + i * 1.8);
        ctx.globalAlpha = Math.max(0, 1 - a2) * 0.95;
        ctx.fillStyle = i === 1 ? '#8a5c38' : '#5cb85c';
        ctx.beginPath();
        ctx.arc(handX + Math.cos(ang) * dist, handY + Math.sin(ang) * dist + a2 * a2 * 7, 1.4, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  } else if (rod) {
    // 물고기 — 낚싯대를 앞으로 치켜들고 찌를 물가에 드리운다
    const groundY = -hipY; // 이 프레임에서 땅(물가) 높이
    const handX = 2.6;
    const handY = -6.0;
    const rodLen = 19;
    const tipX = handX + Math.cos(rod.angle) * rodLen;
    const tipY = handY + Math.sin(rod.angle) * rodLen;
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(handX - Math.cos(rod.angle) * 3, handY - Math.sin(rod.angle) * 3);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    // 낚싯줄 — 찌까지 살짝 늘어졌다
    const bobY = groundY - 0.6 + rod.bob + rod.dip * 1.8;
    const bobX = tipX + 2.6;
    ctx.strokeStyle = 'rgba(246, 250, 255, 0.85)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo(tipX + 3.2, (tipY + bobY) / 2, bobX, bobY);
    ctx.stroke();
    // 물결 고리 — 천천히 퍼지고, 물릴 때 진해진다
    const rip = ((t * 1.05 + (seed % 83) * 0.17) % 1 + 1) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${(0.5 * (1 - rip) * (0.6 + 0.4 * rod.dip)).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(bobX, groundY + 0.6, 3 + rip * 6, 1.2 + rip * 2.2, 0, 0, TAU);
    ctx.stroke();
    if (rod.dip > 0.25) {
      ctx.strokeStyle = `rgba(255,255,255,${(0.6 * rod.dip).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(bobX, groundY + 0.6, 2 + (1 - rod.dip) * 4, 0.8 + (1 - rod.dip) * 1.4, 0, 0, TAU);
      ctx.stroke();
    }
    // 찌 (빨강·흰색)
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(bobX, bobY - 0.6, 1.7, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bobX, bobY - 0.6, 1.7, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    armStroke(ctx, shX, shY, handX, handY, 2.4);
  } else if (warm) {
    // 불 쬐기 — 두 손을 앞쪽으로 모아 살짝 위아래로 비비며 모닥불을 쫜다
    const handX = shX + 5.4 + warm.reach * 1.4;
    const handY = shY + 4.2 - warm.rub * 0.9;
    armStroke(ctx, shX, shY, handX, handY, 2.3);
    // 두 손 · 손끝에 맺히는 온기
    ctx.fillStyle = '#f6d3ad';
    ctx.beginPath();
    ctx.arc(handX, handY, 2.0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 196, 110, 0.85)';
    ctx.beginPath();
    ctx.arc(handX + 1.0, handY - 0.4, 1.0, 0, TAU);
    ctx.fill();
    // 은은한 주황 불빛 림 — 손 앞에 번지는 따뜻한 기운 (과하지 않게)
    const gx2 = 10.4;
    const gy2 = -4.6;
    const gr = 12 + warm.glow * 2.4;
    const grad = ctx.createRadialGradient(gx2, gy2, 0.5, gx2, gy2, gr);
    grad.addColorStop(0, `rgba(255, 178, 86, ${(0.26 + 0.12 * warm.glow).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(255, 160, 70, ${(0.12 + 0.05 * warm.glow).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx2, gy2, gr, 0, TAU);
    ctx.fill();
  } else if (un) {
    // 저장고 납품 — ① 상자를 앞으로 내밀며 고개 숙이고 ② 상자가 저장고 쪽으로 쏙 들어가며 작아진다 ③ 반짝임
    const push = 5.6 + 5.8 * un.slide + 0.9 * un.reach;
    const cx = push;
    const cy = -2.0 - 1.6 * un.slide;
    if (un.crateAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = un.crateAlpha;
      ctx.translate(cx, cy);
      ctx.scale(un.crateScale, un.crateScale);
      drawCarriedCrate(ctx, p.carryKind!, 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    // 상자를 미는 앞쪽 팔
    armStroke(ctx, shX, shY, cx + 1.4, cy - 2.4, 2.3);
    if (un.pop > 0.02) {
      const px = cx + 2.2;
      const py = cy - 1.4;
      const rr = 3 + 5.5 * (1 - un.pop);
      ctx.strokeStyle = `rgba(255, 238, 170, ${(0.85 * un.pop).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, rr, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 248, 210, ${(0.9 * un.pop).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px + rr * 0.75, py - rr * 0.65, 1.1 + 0.6 * un.pop, 0, TAU);
      ctx.arc(px - rr * 0.65, py - rr * 0.9, 0.9 + 0.5 * un.pop, 0, TAU);
      ctx.fill();
    }
  } else if (sweeping) {
    // 🧹 빗자루질 — 자루를 양손으로 잡고 좌우로 쓸어 담는다 + 먼지 반짝
    const sw = Math.sin(t * 5.2 + seed * 0.31);
    const handX = shX + 3.6 + sw * 2.0;
    const handY = shY + 6.2;
    const floorY = -hipY + 0.8; // 발밑 높이
    const bristleX = handX + 6.4 + sw * 4.4;
    // 자루 (나무 손잡이)
    ctx.strokeStyle = '#a06a35';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handX - 1.6, handY - 2.2);
    ctx.lineTo(bristleX, floorY - 1.6);
    ctx.stroke();
    // 빗자루 솔 달린 부분 (노란 볏짚)
    ctx.fillStyle = '#e6c15a';
    ctx.beginPath();
    ctx.moveTo(bristleX - 2.2, floorY - 2.6);
    ctx.lineTo(bristleX + 4.2, floorY - 2.6);
    ctx.lineTo(bristleX + 6.4 + sw * 1.4, floorY + 0.8);
    ctx.lineTo(bristleX - 0.6 + sw * 1.4, floorY + 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b98d2f';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(bristleX + 0.4, floorY - 1.6);
    ctx.lineTo(bristleX + 1.6 + sw * 1.4, floorY + 0.8);
    ctx.moveTo(bristleX + 2.4, floorY - 1.6);
    ctx.lineTo(bristleX + 3.8 + sw * 1.4, floorY + 0.8);
    ctx.stroke();
    // 자루를 잡은 앞쪽 팔
    armStroke(ctx, shX, shY, handX, handY, 2.4);
    // 쓸어 담는 자리의 작은 먼지·반짝
    if (Math.abs(sw) > 0.45) {
      const a = Math.min(1, (Math.abs(sw) - 0.45) / 0.4);
      ctx.globalAlpha = 0.85 * a;
      ctx.fillStyle = '#f4ecd8';
      ctx.beginPath();
      ctx.arc(bristleX + 6.2 + sw * 1.6, floorY - 1.2, 1.5 + a, 0, TAU);
      ctx.arc(bristleX + 8.6 - sw * 1.0, floorY - 3.4, 1.1 + a * 0.8, 0, TAU);
      ctx.arc(bristleX + 4.6, floorY - 5.0, 0.9 + a * 0.6, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 반짝임 (작은 별)
    ctx.fillStyle = 'rgba(255, 240, 150, 0.9)';
    ctx.beginPath();
    ctx.arc(bristleX + 3.0, floorY - 7.2, 0.95 + 0.35 * Math.abs(sw), 0, TAU);
    ctx.fill();
  } else if (carrying && dirBack) {
    // 뒷모습 운반 — 상자는 몸 앞에 있어 몸 뒤에서는 양쪽 가장자리만 살짝 보인다
    const swayX = walking ? Math.sin(stride) * 0.35 : 0;
    drawCarriedCrate(ctx, p.carryKind!, swayX, -1.2);
    // 몸통을 다시 덮어 상자 가운데를 가린다 (등판·끈 유지 — 자원별 작업복 색)
    ctx.fillStyle = look.body;
    rrPath(ctx, -5.2, -10.6, 10.4, 11.2, 3.4); ctx.fill();
    ctx.fillStyle = 'rgba(10, 20, 30, 0.22)';
    rrPath(ctx, -5.2, -10.6, 10.4, 11.2, 3.4); ctx.fill();
    ctx.fillStyle = look.trim;
    ctx.fillRect(-5.2, -3.3, 10.4, 2);
    ctx.strokeStyle = look.strap;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-3.6, -10.2); ctx.lineTo(3.6, -3.8);
    ctx.moveTo(3.6, -10.2); ctx.lineTo(-3.6, -3.8);
    ctx.stroke();
    armStroke(ctx, 3.4, shY, 7.6, -4.4 + (walking ? Math.sin(stride) * 0.3 : 0), 2.3);
  } else if (carrying && dirFront) {
    // 앞모습 운반 — 상자를 복부 가운데에 든다
    const swayX = walking ? Math.sin(stride) * 0.35 : 0;
    drawCarriedCrate(ctx, p.carryKind!, swayX, -1.4);
    armStroke(ctx, 3.4, shY, 7.6 + swayX, -4.4, 2.3);
  } else if (carrying) {
    // 자원 상자 — 두 손으로 복부 앞에 안정적으로 든다 (몸이 튀면 같이 따라 움직인다)
    const swayX = walking ? Math.sin(stride) * 0.35 : idleM.breathe * 0.25;
    drawCarriedCrate(ctx, p.carryKind!, 6.2 + swayX, -1.4 + idleM.breathe * 0.2);
    armStroke(ctx, shX, shY, 4.6 + swayX, -4.6, 2.3);
  } else if (walking && dirVert) {
    // 앞·뒷모습 걷기 — 오른쪽 팔은 왼쪽과 반대로 흔든다
    armStroke(ctx, 3.4, -8.4, 6.4, -2.6 - Math.sin(stride) * 1.5, 2.3);
  } else if (walking) {
    // 걷기 — 다리와 반대로 흔드는 앞쪽 팔
    const a = Math.sin(stride) * 0.6;
    armStroke(ctx, shX, shY, shX + Math.sin(a) * 6.0, shY + Math.cos(a) * 6.0, 2.3);
  }
  ctx.restore(); // 상체
  ctx.restore(); // 일꾼 전체

  // ---------- 채취 중 머리 위 게이지 ----------
  if (gathering && p.gatherProgress !== undefined) {
    const bw = 26;
    const bh = 4.6;
    const bx = x - bw / 2;
    const by = y - bob - 35;
    ctx.fillStyle = 'rgba(58, 42, 26, 0.55)';
    rrPath(ctx, bx - 1, by - 1, bw + 2, bh + 2, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
    rrPath(ctx, bx, by, bw, bh, 2.3);
    ctx.fill();
    if (p.gatherProgress > 0) {
      ctx.fillStyle = '#57b96a';
      rrPath(ctx, bx, by, Math.max(bh, bw * p.gatherProgress), bh, 2.3);
      ctx.fill();
    }
  }
}

/** 채취 중인 노드의 타격 위상 — 도구가 닿는 순간 노드가 살짝 흔들리고 조각이 튄다 */
function nodeHitPose(p: PropDef, t: number): { hit: number; after: number } | null {
  if (p.gathererSeed === undefined) return null;
  if (p.resourceKind === 'veggie') {
    const v = veggiePose(t, p.gathererSeed);
    return v.after >= 0 ? { hit: v.hit, after: v.after } : null;
  }
  if (p.resourceKind === 'fish') {
    const r = rodPose(t, p.gathererSeed);
    return r.after >= 0 ? { hit: r.dip, after: r.after } : null;
  }
  const s = gatherSwing(t, p.gathererSeed);
  return s.after >= 0 ? { hit: s.hit, after: s.after } : null;
}

/** 노드 타격 조각(나뭇잎·돌가루·금가루) — 타격 직후 after 0~1 동안 위쪽으로 흩어져 떨어진다 */
function drawNodeHitSpecks(ctx: CanvasRenderingContext2D, cx: number, cy: number, after: number, colors: string[]): void {
  ctx.save();
  for (let i = 0; i < colors.length; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const ang = -Math.PI / 2 + side * (0.3 + i * 0.2);
    const dist = 2 + after * (8 + i * 2.2);
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist * 0.75 + after * after * 7;
    ctx.globalAlpha = Math.max(0, 0.95 * (1 - after));
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.arc(px, py, 1.5 - after * 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Phase 13 — 텃밭 채소 노드: 흙상자에 줄줄이 자란 채소 */
function drawVeggie(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  // 2027-01-02 사용자 요청 "텃밭 크기는 4칸이면 실제 지으면 한 칸 텃밭만 나오는데 맞춰줘"
  // — fp(2×2) 부지 전체를 꽉 채우는 텃밭: 울타리 · 4구역 이랑 · 작물 · 표지판
  const x = p.x;
  const y = p.y;
  const fw = p.fw ?? 2;
  const fd = p.fd ?? 2;
  const c = boxCorners(x, y, fw, fd);
  const center = { x: (c.bt.x + c.top.x) / 2, y: (c.bt.y + c.top.y) / 2 };
  const lerpPt = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
  });
  const inset = (pt: { x: number; y: number }, k: number) => lerpPt(pt, center, k);
  // 부지 안의 (u, v) 격자 좌표 → 월드 좌표 (u: +gx 방향 0..fw, v: +gy 방향 0..fd)
  const plotPoint = (u: number, v: number) => ({
    x: c.top.x + (c.right.x - c.top.x) * (u / fw) + (c.left.x - c.top.x) * (v / fd),
    y: c.top.y + (c.right.y - c.top.y) * (u / fw) + (c.left.y - c.top.y) * (v / fd),
  });
  const hitPose = nodeHitPose(p, t);
  const shaking = hitPose !== null && hitPose.hit > 0.01;
  ctx.save();
  if (shaking) {
    ctx.translate(center.x, center.y);
    ctx.rotate(0.025 * hitPose!.hit * Math.sin(hitPose!.after * 40));
    ctx.translate(-center.x, -center.y);
  }
  // 땅 그림자 — 2×2 다이아몬드 전체
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 12, 44, 19, 0, 0, TAU);
  ctx.fillStyle = 'rgba(20, 70, 55, 0.24)';
  ctx.fill();

  const diamond = (a: { x: number; y: number }, b: { x: number; y: number }, cc: { x: number; y: number }, d: { x: number; y: number }) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(cc.x, cc.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
  };

  // 흙 받침 — 부지 전체(2×2) 다이아몬드
  diamond(c.top, c.right, c.bt, c.left);
  ctx.fillStyle = '#6e4a2c';
  ctx.fill();
  ctx.strokeStyle = '#4f331c';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 안쪽 밭흙 (가장자리 울타리 두께만큼 살짝 안으로)
  const it = inset(c.top, 0.09), ir = inset(c.right, 0.09), ib = inset(c.bt, 0.09), il = inset(c.left, 0.09);
  diamond(it, ir, ib, il);
  ctx.fillStyle = '#8a5c38';
  ctx.fill();

  // 4구역(2×2) 이랑 — 구역마다 살짝 다른 흙결
  for (let qu = 0; qu < fw; qu += 1) {
    for (let qv = 0; qv < fd; qv += 1) {
      const qa = plotPoint(qu + 0.12, qv + 0.12);
      const qb = plotPoint(qu + 0.88, qv + 0.12);
      const qc = plotPoint(qu + 0.88, qv + 0.88);
      const qd = plotPoint(qu + 0.12, qv + 0.88);
      diamond(qa, qb, qc, qd);
      ctx.fillStyle = (qu + qv) % 2 === 0 ? '#9a6a42' : '#91613b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(78, 50, 26, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 이랑 고랑 2줄
      ctx.strokeStyle = 'rgba(78, 50, 26, 0.35)';
      ctx.lineWidth = 1;
      for (const k of [0.36, 0.64]) {
        const a = plotPoint(qu + k, qv + 0.2);
        const b = plotPoint(qu + k, qv + 0.8);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      // 작물 4그루 — 구역마다 다른 채소(초록 잎 + 주황·빨강 열매)
      for (const du of [0.3, 0.7]) {
        for (const dv of [0.28, 0.72]) {
          const pos = plotPoint(qu + du, qv + dv);
          const sway = Math.sin(t * 1.5 + p.seed + qu * 1.7 + qv * 2.3 + du * 5 + dv * 7) * 0.7;
          const r = 3.6;
          ctx.fillStyle = '#4fa64f';
          ctx.beginPath(); ctx.arc(pos.x + sway, pos.y - 4.2, r, 0, TAU); ctx.fill();
          ctx.fillStyle = '#7fd07f';
          ctx.beginPath(); ctx.arc(pos.x + sway - 1.1, pos.y - 5.4, r * 0.66, 0, TAU); ctx.fill();
          // 열매 — 구역별 색 (주황 당근 · 빨강 토마토 · 노랑 옥수수 · 연두 배추)
          const berry = (qu + qv) % 4 === 0 ? '#f2a33a' : (qu + qv) % 4 === 1 ? '#e8563f' : (qu + qv) % 4 === 2 ? '#f5cf49' : '#a8d86b';
          ctx.fillStyle = berry;
          ctx.beginPath(); ctx.arc(pos.x + sway + 1.7, pos.y - 2.5, 1.5, 0, TAU); ctx.fill();
        }
      }
    }
  }

  // 울타리 — 부지 네 변을 따라 밝은 나무 말뚝 + 가로대
  const fence = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const posts = Math.max(2, Math.round(len / 22));
    // 가로대 2줄
    for (const lift of [4, 8]) {
      ctx.strokeStyle = lift === 4 ? '#d9b27a' : '#c79a5e';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - lift); ctx.lineTo(b.x, b.y - lift);
      ctx.stroke();
    }
    // 말뚝
    for (let i = 0; i <= posts; i += 1) {
      const k = i / posts;
      const px = a.x + dx * k;
      const py = a.y + dy * k;
      ctx.fillStyle = '#e6c48f';
      rrPath(ctx, px - 1.8, py - 11, 3.6, 12, 1.4);
      ctx.fill();
      ctx.strokeStyle = '#8a5f34';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  };
  fence(c.top, c.right);
  fence(c.right, c.bt);
  fence(c.bt, c.left);
  fence(c.left, c.top);

  // 앞 모서리 표지판 — 작은 나무 팻말 (텃밭 표시)
  const signX = c.bt.x - (c.bt.x - c.left.x) * 0.28;
  const signY = c.bt.y - (c.bt.y - c.left.y) * 0.28;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(signX - 1.2, signY - 15, 2.4, 14);
  rrPath(ctx, signX - 8, signY - 23, 16, 10, 2.5);
  ctx.fillStyle = '#f3e2b8';
  ctx.fill();
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#4fa64f';
  ctx.beginPath(); ctx.arc(signX - 3.4, signY - 18.4, 2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(signX + 0.2, signY - 17.4, 1.7, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8563f';
  ctx.beginPath(); ctx.arc(signX + 3.8, signY - 18.6, 1.6, 0, TAU); ctx.fill();

  if (shaking && hitPose!.after < 1) drawNodeHitSpecks(ctx, center.x, center.y - 6, hitPose!.after, ['#5cb85c', '#8a5c38', '#7fd07f']);
  ctx.restore();
}

/** Phase 13 — 해안 물고기 노드: 모래 해변의 낚시 자리 (통나무 말뚝 · 그물 · 파란 물고기) */
function drawFish(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  if ((p.variant ?? '').startsWith('fishWater')) {
    drawFishWater(ctx, p, t);
    return;
  }
  const x = p.x;
  const y = p.y;
  const hitPose = nodeHitPose(p, t);
  const hit = hitPose ? hitPose.hit : 0;
  const bounce = Math.sin(t * 2.6 + p.seed) * 1.2 + hit * 1.6;
  ctx.save();
  if (hit > 0.01) {
    // 물릴 때 낚시 자리가 살짝 출렁 — 물결 고리가 한 번 더 퍼진다
    ctx.strokeStyle = `rgba(255,255,255,${(0.65 * hit).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x + 4, y - 2, 10 + (1 - hit) * 8, 3.4 + (1 - hit) * 2.6, 0, 0, TAU);
    ctx.stroke();
  }
  groundShadow(ctx, x, y + 1, 13, 5, 0.18);
  // 낚시 말뚝
  ctx.fillStyle = '#8a5a36';
  ctx.fillRect(x - 11, y - 20, 3, 20);
  ctx.fillStyle = '#6f4426';
  ctx.fillRect(x - 12, y - 22, 5, 3);
  // 그물 (삼각)
  ctx.strokeStyle = 'rgba(90, 70, 40, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 19);
  ctx.lineTo(x + 12, y - 9);
  ctx.lineTo(x - 9, y - 2);
  ctx.closePath();
  ctx.stroke();
  for (let k = 1; k <= 3; k += 1) {
    const tt = k / 4;
    ctx.beginPath();
    ctx.moveTo(x - 9 + (12 - -9) * 0.15 * k, y - 19 + 10 * tt);
    ctx.lineTo(x - 9 + 21 * tt, y - 19 + 17 * tt);
    ctx.stroke();
  }
  // 물고기 (튀는 중)
  const fx = x + 4;
  const fy = y - 12 + bounce;
  ctx.fillStyle = '#4a9fd8';
  ctx.beginPath();
  ctx.ellipse(fx, fy, 7, 3.4, -0.3, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(fx + 5.5, fy - 1.2);
  ctx.lineTo(fx + 10, fy - 4.4);
  ctx.lineTo(fx + 10, fy + 2.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(fx - 3.4, fy - 0.8, 1.1, 0, TAU);
  ctx.fill();
  // 물결 고리
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(x + 4, y - 2, 10 + bounce, 3.4, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/**
 * 2027-01-02 해안 바다 낚시터 — 2×2 물 타일 위에 둥둥 뜬 나무 데크 · 육지 쪽 잔교 · 낚싯대/찌/물결.
 * 일꾼은 옆 육지 해안 타일에 서서 이 데크 쪽으로 낚시한다.
 */
function drawFishWater(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const fw = p.fw ?? 2;
  const fd = p.fd ?? 2;
  const c = boxCorners(p.x, p.y, fw, fd);
  const center = { x: (c.top.x + c.bt.x) / 2, y: (c.top.y + c.bt.y) / 2 };
  const hitPose = nodeHitPose(p, t);
  const hit = hitPose ? hitPose.hit : 0;
  const bob = Math.sin(t * 1.7 + p.seed * 0.01) * 1.1 + hit * 1.2;
  const dir = (p.variant ?? '').split(':')[1] ?? '';
  const plotPoint = (u: number, v: number) => ({
    x: c.top.x + (c.right.x - c.top.x) * (u / fw) + (c.left.x - c.top.x) * (v / fd),
    y: c.top.y + (c.right.y - c.top.y) * (u / fw) + (c.left.y - c.top.y) * (v / fd),
  });
  const quad = (u0: number, v0: number, u1: number, v1: number, dy = 0) => {
    const a = plotPoint(u0, v0);
    const b = plotPoint(u1, v0);
    const cc = plotPoint(u1, v1);
    const d = plotPoint(u0, v1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y + dy); ctx.lineTo(b.x, b.y + dy); ctx.lineTo(cc.x, cc.y + dy); ctx.lineTo(d.x, d.y + dy);
    ctx.closePath();
  };

  ctx.save();
  // 1) 수면 물결 고리 — 데크 둘레로 천천히 퍼졌다 사라진다
  for (let i = 0; i < 3; i += 1) {
    const ph = (t * 0.32 + i / 3 + (p.seed % 11) / 11) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${(0.34 * (1 - ph)).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y + 3, 42 + ph * 12, 21 + ph * 6, 0, 0, TAU);
    ctx.stroke();
  }
  if (hit > 0.01) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.6 * hit).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y + 3, 34 + (1 - hit) * 14, 17 + (1 - hit) * 7, 0, 0, TAU);
    ctx.stroke();
  }
  // 물 아래 어두운 그림자
  quad(0.16, 0.16, 1.84, 1.84, 7);
  ctx.fillStyle = 'rgba(8, 46, 70, 0.26)';
  ctx.fill();

  // 2) 육지 쪽 잔교 — 해안 방향으로 데크 밖까지 이어진 나무 판자
  if (dir) {
    const strip = dir === 's' ? [0.72, 1.28, 1.72, 2.52]
      : dir === 'n' ? [0.72, 1.28, -0.52, 0.28]
        : dir === 'e' ? [1.72, 2.52, 0.72, 1.28]
          : [-0.52, 0.28, 0.72, 1.28];
    ctx.save();
    ctx.translate(0, bob);
    quad(strip[0], strip[2], strip[1], strip[3], 5);
    ctx.fillStyle = '#6e4526';
    ctx.fill();
    quad(strip[0], strip[2], strip[1], strip[3], 0);
    ctx.fillStyle = '#c9945c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 56, 26, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let k = 1; k < 4; k += 1) {
      const kk = k / 4;
      ctx.beginPath();
      if (dir === 's' || dir === 'n') {
        const v = strip[2] + (strip[3] - strip[2]) * kk;
        const a = plotPoint(strip[0], v);
        const b = plotPoint(strip[1], v);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      } else {
        const u = strip[0] + (strip[1] - strip[0]) * kk;
        const a = plotPoint(u, strip[2]);
        const b = plotPoint(u, strip[3]);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3) 수상 데크 — 2×2 부지 안쪽을 나무 판자로 덮은 둥둥 뜬 발판
  ctx.save();
  ctx.translate(0, bob);
  quad(0.18, 0.18, 1.82, 1.82, 5);
  ctx.fillStyle = '#6e4526';
  ctx.fill();
  const rows = 8;
  for (let k = 0; k < rows; k += 1) {
    const v0 = 0.18 + ((1.82 - 0.18) * k) / rows;
    const v1 = 0.18 + ((1.82 - 0.18) * (k + 1)) / rows;
    quad(0.18, v0, 1.82, v1, 0);
    ctx.fillStyle = k % 2 === 0 ? '#c9945c' : '#bd8750';
    ctx.fill();
    ctx.strokeStyle = 'rgba(88, 54, 24, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  // 테두리 기둥 4모서리
  const post = (u: number, v: number) => {
    const pt = plotPoint(u, v);
    ctx.fillStyle = '#8f5e33';
    rrPath(ctx, pt.x - 2.6, pt.y - 12, 5.2, 15, 2.2);
    ctx.fill();
    ctx.fillStyle = '#d6a069';
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y - 12, 2.6, 1.5, 0, 0, TAU); ctx.fill();
  };
  post(0.22, 0.22);
  post(1.78, 0.22);
  post(1.78, 1.78);
  post(0.22, 1.78);
  // 앞쪽 난간 밧줄
  const railA = plotPoint(0.22, 1.78);
  const railB = plotPoint(1.78, 1.78);
  ctx.strokeStyle = 'rgba(226, 190, 140, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(railA.x, railA.y - 8); ctx.lineTo(railB.x, railB.y - 8); ctx.stroke();

  // 물고기 바구니 — 데크 왼쪽
  const crate = plotPoint(0.52, 0.55);
  ctx.fillStyle = '#a9713f';
  rrPath(ctx, crate.x - 5, crate.y - 8, 10, 8, 1.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 42, 18, 0.6)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.fillStyle = '#4a9fd8';
  ctx.beginPath(); ctx.ellipse(crate.x, crate.y - 9.5, 4, 1.8, -0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8f5ff';
  ctx.beginPath(); ctx.ellipse(crate.x - 0.6, crate.y - 9.8, 2.2, 0.8, -0.2, 0, TAU); ctx.fill();
  ctx.restore();

  // 4) 낚싯대 · 실 · 찌 · 가끔 튀는 물고기 (데크와 함께 둥실)
  ctx.save();
  ctx.translate(0, bob);
  const rodBase = plotPoint(1.02, 0.72);
  const rodTip = { x: rodBase.x + 16, y: rodBase.y - 34 };
  const bobPoint = dir === 'e' ? plotPoint(-0.14, 1.0) : plotPoint(2.14, 1.0);
  const sway = Math.sin(t * 2.2 + p.seed * 0.03);
  const bobY = bobPoint.y - 1 + sway * 1.6;
  // 찌 주변 잔물결
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(bobPoint.x, bobPoint.y + 1, 8 + (sway + 1) * 2, 3.2 + (sway + 1) * 0.8, 0, 0, TAU);
  ctx.stroke();
  // 낚싯대
  ctx.strokeStyle = '#6b4226';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rodBase.x, rodBase.y - 2);
  ctx.quadraticCurveTo(rodBase.x + 4, rodBase.y - 24, rodTip.x, rodTip.y);
  ctx.stroke();
  // 낚싯줄
  ctx.strokeStyle = 'rgba(240,248,255,0.85)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(rodTip.x, rodTip.y);
  ctx.quadraticCurveTo((rodTip.x + bobPoint.x) / 2, rodTip.y + 12, bobPoint.x, bobY - 3);
  ctx.stroke();
  // 찌 — 위 빨강 아래 흰색
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(bobPoint.x, bobY, 3.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e64a3b';
  ctx.beginPath(); ctx.arc(bobPoint.x, bobY, 3.2, Math.PI, 0); ctx.fill();
  // 가끔 물고기가 찌 옆으로 튀어 오른다
  const cyc = (t * 0.42 + (p.seed % 7) / 7) % 1;
  if (cyc < 0.26) {
    const k = cyc / 0.26;
    const fx = bobPoint.x - 2 + Math.sin(k * Math.PI) * 6;
    const fy = bobPoint.y - 4 - Math.sin(k * Math.PI) * 15;
    ctx.fillStyle = '#4a9fd8';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 6.4, 3.1, -0.5 + k * 0.9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx + 5, fy); ctx.lineTo(fx + 9.6, fy - 3.4); ctx.lineTo(fx + 9.6, fy + 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(fx - 3.2, fy - 0.6, 1, 0, TAU); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

/** Phase 13 — 개별 홍보 중인 가게 위 작은 배지 (홍보 중) */
function drawPromoBadge(ctx: CanvasRenderingContext2D, x: number, y: number, label: string) {
  ctx.save();
  ctx.font = '800 9px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(label).width;
  const w = tw + 20;
  ctx.fillStyle = 'rgba(240, 98, 146, 0.94)';
  rrPath(ctx, x - w / 2, y - 9, w, 17, 8.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(x - w / 2 + 4, y - 3, 3, 6);
  ctx.fillRect(x - w / 2 + 8, y - 2, 2, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, x + 6, y + 0.5, w - 16);
  ctx.restore();
}

function drawSailBoat(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const { bob, tilt, swell } = boatFloat(p, t, 3.6, 1.5, 0.045);
  const x = p.x;
  const y = p.y;

  // 그림자 + 물결 고리 (둥실거림과 동기화)
  boatWater(ctx, x, y + 9, 34, 12.5, swell);

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(tilt);

  // 선체
  const hull = () => {
    ctx.beginPath();
    ctx.moveTo(-30, -4);
    ctx.lineTo(-18, -14);
    ctx.lineTo(12, -14);
    ctx.lineTo(30, -2);
    ctx.lineTo(24, 9);
    ctx.lineTo(-4, 12);
    ctx.lineTo(-24, 6);
    ctx.closePath();
  };
  hull();
  ctx.fillStyle = '#2c7192';
  ctx.fill();
  ctx.save();
  hull();
  ctx.clip();
  // 흰 띠 · 갑판
  ctx.fillStyle = '#f1e7d3';
  ctx.fillRect(-36, -7, 72, 3);
  ctx.fillStyle = '#b9824e';
  ctx.beginPath();
  ctx.moveTo(-23, -6);
  ctx.lineTo(-15, -11);
  ctx.lineTo(10, -11);
  ctx.lineTo(24, -3);
  ctx.lineTo(19, 4);
  ctx.lineTo(-4, 7);
  ctx.lineTo(-19, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(70, 40, 18, 0.35)';
  ctx.fillRect(-36, 2, 72, 2);
  ctx.restore();

  // 선미 짐칸 · 등롱
  ctx.fillStyle = '#9a6638';
  rrPath(ctx, 12, -13, 11, 7, 2);
  ctx.fill();
  ctx.fillStyle = '#ffe4a2';
  ctx.beginPath();
  ctx.arc(18.5, -15.5, 2.4, 0, TAU);
  ctx.fill();

  // 돛대
  ctx.strokeStyle = '#8a5a34';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, -11);
  ctx.lineTo(2, -60);
  ctx.stroke();

  // 앞돛 (작은 삼각돛)
  ctx.fillStyle = '#f3ead6';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(-16, -21);
  ctx.lineTo(0, -19);
  ctx.closePath();
  ctx.fill();

  // 큰 돛
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(5, -58);
  ctx.quadraticCurveTo(24, -42, 27, -18);
  ctx.lineTo(5, -17);
  ctx.closePath();
  ctx.fill();
  // 돛 주름
  ctx.strokeStyle = 'rgba(190, 170, 140, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(6, -44);
  ctx.quadraticCurveTo(16, -40, 22, -34);
  ctx.moveTo(6, -30);
  ctx.quadraticCurveTo(14, -28, 23, -24);
  ctx.stroke();
  // 곰 얼굴 엠블럼
  ctx.fillStyle = '#e8b56d';
  ctx.beginPath();
  ctx.arc(14.5, -35, 5.2, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(10.8, -39.4, 2.0, 0, TAU);
  ctx.arc(18.2, -39.4, 2.0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f8ddb0';
  ctx.beginPath();
  ctx.ellipse(14.5, -33.6, 2.5, 1.9, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.beginPath();
  ctx.arc(12.6, -36, 0.75, 0, TAU);
  ctx.arc(16.4, -36, 0.75, 0, TAU);
  ctx.arc(14.5, -34.2, 0.8, 0, TAU);
  ctx.fill();

  // 깃발
  ctx.fillStyle = '#f0873c';
  ctx.beginPath();
  ctx.moveTo(2.5, -61);
  ctx.lineTo(15, -57);
  ctx.lineTo(2.5, -53.5);
  ctx.closePath();
  ctx.fill();

  // 디테일 — 돛 밧줄·선체 음영·포트홀·물보라
  ctx.strokeStyle = 'rgba(120, 90, 55, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2, -59); ctx.lineTo(27, -18);
  ctx.moveTo(2, -59); ctx.lineTo(-24, -8);
  ctx.moveTo(5, -17); ctx.lineTo(24, -6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(10, 45, 70, 0.25)';
  ctx.beginPath();
  ctx.moveTo(-24, 6); ctx.lineTo(24, 9); ctx.lineTo(18, 11); ctx.lineTo(-4, 12); ctx.closePath(); ctx.fill();
  portholes(ctx, -14, 0, 4, 8, 1.7);
  bowFoam(ctx, 0, 11, 34, t, p.seed);
  drawPassengers(ctx, p.passengers ?? 0, -9, -11, 20, t, p.seed);

  ctx.restore();
}

/* ---------- 나무 · 덤불 ---------- */

function drawRoundTree(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  const sway = Math.sin(t * 0.8 + p.seed) * 1.4 * s;
  const hitPose = nodeHitPose(p, t);
  const shaking = hitPose !== null && hitPose.hit > 0.01;
  ctx.save();
  if (shaking) {
    // 도끼가 닿는 순간 나무가 살짝 흔들린다
    ctx.translate(x, y);
    ctx.rotate(0.045 * hitPose!.hit * Math.sin(hitPose!.after * 42));
    ctx.translate(-x, -y);
  }
  groundShadow(ctx, x + 1, y + 1.5, 21 * s, 9.5 * s, 0.2);

  // 줄기
  ctx.fillStyle = '#8a5a36';
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, y);
  ctx.lineTo(x - 2.6 * s, y - 22 * s);
  ctx.lineTo(x + 2.6 * s, y - 22 * s);
  ctx.lineTo(x + 4 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(60, 34, 14, 0.3)';
  ctx.beginPath();
  ctx.moveTo(x + 0.8 * s, y);
  ctx.lineTo(x + 0.4 * s, y - 22 * s);
  ctx.lineTo(x + 2.6 * s, y - 22 * s);
  ctx.lineTo(x + 4 * s, y);
  ctx.closePath();
  ctx.fill();

  const rng = mulberry32(p.seed);
  const cx = x + sway;
  const cy = y - 34 * s;
  // 어두운 밑동
  ctx.fillStyle = '#4da364';
  for (const [ox, oy, r] of [[0, 4, 19], [-13, 9, 12], [13, 9, 12]] as const) {
    ctx.beginPath();
    ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, TAU);
    ctx.fill();
  }
  // 중간 톤
  ctx.fillStyle = '#63b873';
  for (const [ox, oy, r] of [[-4, 0, 15.5], [10, 3, 10.5], [-12, 4, 9]] as const) {
    ctx.beginPath();
    ctx.arc(cx + (ox + (rng() - 0.5) * 3) * s, cy + oy * s, r * s, 0, TAU);
    ctx.fill();
  }
  // 밝은 잎
  ctx.fillStyle = '#7cc984';
  for (const [ox, oy, r] of [[-8, -4, 9], [2, 1, 7.5]] as const) {
    ctx.beginPath();
    ctx.arc(cx + (ox + (rng() - 0.5) * 2) * s, cy + oy * s, r * s, 0, TAU);
    ctx.fill();
  }
  // 하이라이트
  ctx.fillStyle = '#a5e09b';
  ctx.beginPath();
  ctx.arc(cx - 10 * s, cy - 7 * s, 4.6 * s, 0, TAU);
  ctx.arc(cx - 2 * s, cy - 5 * s, 3.2 * s, 0, TAU);
  ctx.fill();
  if (shaking && hitPose!.after < 1) drawNodeHitSpecks(ctx, x, cy - 4 * s, hitPose!.after, ['#6fbf5a', '#4da364', '#8fdb93']);
  ctx.restore();
}

function drawPine(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  const sway = Math.sin(t * 0.7 + p.seed) * 0.9 * s;
  const hitPose = nodeHitPose(p, t);
  const shaking = hitPose !== null && hitPose.hit > 0.01;
  ctx.save();
  if (shaking) {
    // 도끼가 닿는 순간 소나무가 살짝 흔들린다
    ctx.translate(x, y);
    ctx.rotate(0.045 * hitPose!.hit * Math.sin(hitPose!.after * 42));
    ctx.translate(-x, -y);
  }
  groundShadow(ctx, x + 1, y + 1.5, 16 * s, 7.5 * s, 0.2);

  ctx.fillStyle = '#7d5030';
  ctx.fillRect(x - 2.2 * s, y - 10 * s, 4.4 * s, 10 * s);

  const layers: [number, number, number, string][] = [
    [11, 30, 12.5, '#2f8058'],
    [23, 27, 10.5, '#3a9266'],
    [35, 23, 8.4, '#4ea876'],
  ];
  for (const [baseUp, width, hgt, col] of layers) {
    const by = y - baseUp * s;
    const bx = x + sway * (baseUp / 30);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(bx, by - hgt * s * 1.55);
    ctx.lineTo(bx + width * s, by);
    ctx.quadraticCurveTo(bx + width * 0.45 * s, by - 2.4 * s, bx, by + 0.8 * s);
    ctx.quadraticCurveTo(bx - width * 0.45 * s, by - 2.4 * s, bx - width * s, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.beginPath();
    ctx.moveTo(bx, by - hgt * s * 1.55);
    ctx.lineTo(bx - width * s, by);
    ctx.quadraticCurveTo(bx - width * 0.4 * s, by - 3 * s, bx - 1 * s, by);
    ctx.closePath();
    ctx.fill();
  }
  if (shaking && hitPose!.after < 1) drawNodeHitSpecks(ctx, x, y - 24 * s, hitPose!.after, ['#6fae7c', '#3a9266', '#9fdca8']);
  ctx.restore();
}

function drawPalm(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  const sway = Math.sin(t * 0.9 + p.seed) * 1.6;
  const hitPose = nodeHitPose(p, t);
  const shaking = hitPose !== null && hitPose.hit > 0.01;
  ctx.save();
  if (shaking) {
    ctx.translate(x, y);
    ctx.rotate(0.04 * hitPose!.hit * Math.sin(hitPose!.after * 42));
    ctx.translate(-x, -y);
  }
  // 2027-01-02 — 야자수다운 잎 그림자: 타원 대신 잎사귀가 바닥에 드리운 듯한 부드러운 그림자
  ctx.save();
  ctx.translate(x + 5 * s, y + 1.4 * s);
  for (const [ang, len] of [[-0.55, 15], [0.12, 18], [0.78, 14], [-1.15, 10]] as const) {
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(20, 68, 52, 0.13)';
    ctx.beginPath();
    ctx.ellipse(len * 0.55 * s, 0, len * 0.55 * s, 2.6 * s, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(20, 68, 52, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 4.6 * s, 2.2 * s, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 살짝 휜 갈색 마디 기둥 (베지어 곡선)
  const tx = x + 5 * s + sway * 0.3;
  const ty = y - 33 * s;
  const P0 = { x, y };
  const P1 = { x: x - 6 * s, y: y - 17 * s };
  const P2 = { x: tx, y: ty };
  const bez = (u: number) => ({
    x: (1 - u) * (1 - u) * P0.x + 2 * (1 - u) * u * P1.x + u * u * P2.x,
    y: (1 - u) * (1 - u) * P0.y + 2 * (1 - u) * u * P1.y + u * u * P2.y,
  });
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 20; i += 1) {
    const pt = bez(i / 20);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = '#8f6239';
  ctx.lineWidth = 6.4 * s;
  ctx.stroke();
  ctx.strokeStyle = '#b08253';
  ctx.lineWidth = 3.6 * s;
  ctx.beginPath();
  for (let i = 0; i <= 20; i += 1) {
    const pt = bez(i / 20);
    const hx = pt.x - 1.5 * s;
    if (i === 0) ctx.moveTo(hx, pt.y);
    else ctx.lineTo(hx, pt.y);
  }
  ctx.stroke();
  // 마디 링 5개
  for (let k = 1; k <= 5; k += 1) {
    const u = k / 6;
    const pt = bez(u);
    const nxt = bez(Math.min(1, u + 0.02));
    const ang = Math.atan2(nxt.y - pt.y, nxt.x - pt.x);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(84, 50, 24, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.3 * s, 3.1 * s, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 풍성한 초록 잎사귀 9장 — 갈라진 잎결과 가운데 잎줄기
  const angles = [-2.95, -2.5, -2.0, -1.48, -0.98, -0.5, -0.05, 0.42, 0.86];
  ctx.save();
  ctx.translate(tx, ty);
  angles.forEach((ang, i) => {
    const a = ang + sway * 0.012 * (i % 2 === 0 ? 1 : -1);
    const len = (19 + (i % 3) * 4) * s;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const nx = -dy;
    const ny = dx;
    const droop = len * 0.3;
    const tipx = dx * len;
    const tipy = dy * len + droop;
    ctx.fillStyle = i % 3 === 0 ? '#3f9460' : i % 3 === 1 ? '#55aa68' : '#7cc987';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dx * len * 0.5 + nx * 8.4 * s, dy * len * 0.5 + ny * 8.4 * s + droop * 0.25 - 2.2 * s, tipx, tipy);
    ctx.quadraticCurveTo(dx * len * 0.5 - nx * 6.6 * s, dy * len * 0.5 - ny * 6.6 * s + droop * 0.25 - 2.2 * s, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(26, 82, 46, 0.34)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dx * len * 0.5, dy * len * 0.5 + droop * 0.1, tipx, tipy);
    ctx.stroke();
  });
  // 작은 코코넛 3개 + 하이라이트
  ellipseFill(ctx, -3.4 * s, 2.4 * s, 2.5 * s, 2.5 * s, '#7a4a27');
  ellipseFill(ctx, 0.8 * s, 3.5 * s, 2.5 * s, 2.5 * s, '#8c5a33');
  ellipseFill(ctx, 4.4 * s, 1.9 * s, 2.2 * s, 2.2 * s, '#6d4022');
  ellipseFill(ctx, -4.1 * s, 1.6 * s, 0.9 * s, 0.9 * s, 'rgba(255, 232, 190, 0.35)');
  ctx.restore();
  if (shaking && hitPose!.after < 1) drawNodeHitSpecks(ctx, x + 5 * s, y - 31 * s, hitPose!.after, ['#6fae7c', '#55aa68', '#9fdca8']);
  ctx.restore();
}

function drawBush(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  const sway = Math.sin(t * 1.1 + p.seed) * 0.5;
  groundShadow(ctx, x, y + 1.5, 12 * s, 5.5 * s, 0.16);
  ctx.fillStyle = '#57a96b';
  for (const [ox, oy, r] of [[0, -5, 8.5], [-7, -3, 6.2], [7, -3, 6.2]] as const) {
    ctx.beginPath();
    ctx.arc(x + ox * s + sway, y + oy * s, r * s, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#74bf7e';
  ctx.beginPath();
  ctx.arc(x - 2 * s + sway, y - 7 * s, 5.4 * s, 0, TAU);
  ctx.arc(x + 5 * s + sway, y - 5 * s, 3.6 * s, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#9bda96';
  ctx.beginPath();
  ctx.arc(x - 4 * s + sway, y - 9 * s, 2.4 * s, 0, TAU);
  ctx.fill();
  // 작은 꽃망울
  const rng = mulberry32(p.seed + 3);
  for (let k = 0; k < 3; k += 1) {
    ctx.fillStyle = k === 0 ? '#ffd447' : '#fff4e0';
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * 14 * s, y - (2 + rng() * 7) * s, 1.5 * s, 0, TAU);
    ctx.fill();
  }
}

/* ---------- 바위 · 소품 ---------- */

function drawRock(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  const water = p.variant === 'water';
  const hitPose = nodeHitPose(p, t);
  const shaking = hitPose !== null && hitPose.hit > 0.01;
  if (shaking) {
    // 곡괭이가 닿는 순간 광석이 살짝 튀고 불꽃·돌가루가 흩어진다
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.03 * hitPose!.hit * Math.sin(hitPose!.after * 46));
    ctx.translate(-x, -y);
  }
  if (water) {
    // 물위의 잔물결
    const pulse = 1 + Math.sin(t * 1.4 + p.seed) * 0.06;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 15 * s * pulse, 6 * s * pulse, 0, 0, TAU);
    ctx.stroke();
  } else {
    groundShadow(ctx, x, y + 2, 10 * s, 4.5 * s, 0.18);
  }
  const ore = p.variant === 'iron' ? 'iron' : p.variant === 'gold' ? 'gold' : null;
  const mineral = !!p.resourceKind && (p.resourceKind === 'rock' || p.resourceKind === 'iron' || p.resourceKind === 'gold');
  if (mineral && !water) {
    // 지도에서 바로 보이게 — 자원색 바닥 링이 천천히 맥동한다
    const pulse = 1 + Math.sin(t * 2.6 + p.seed) * 0.08;
    ctx.save();
    ctx.strokeStyle = ore === 'gold' ? 'rgba(140,140,140,0.85)' : ore === 'iron' ? 'rgba(64,67,72,0.9)' : 'rgba(128,128,128,0.8)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(x, y + 2.5 * s, 15 * s * pulse, 6.5 * s * pulse, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = ore === 'gold' ? 'rgba(190,190,190,0.45)' : ore === 'iron' ? 'rgba(120,124,130,0.45)' : 'rgba(185,185,185,0.45)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2.5 * s, 13 * s * pulse, 5.4 * s * pulse, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = ore === 'gold' ? '#8f8f8f' : ore === 'iron' ? '#55585e' : '#9a9a9a';
  ctx.beginPath();
  ctx.moveTo(x - 10 * s, y + 1);
  ctx.quadraticCurveTo(x - 11 * s, y - 6 * s, x - 4 * s, y - 8.5 * s);
  ctx.quadraticCurveTo(x + 3 * s, y - 11 * s, x + 8 * s, y - 5 * s);
  ctx.quadraticCurveTo(x + 11 * s, y - 1 * s, x + 8 * s, y + 2.5 * s);
  ctx.quadraticCurveTo(x, y + 4 * s, x - 10 * s, y + 1);
  ctx.closePath();
  ctx.fill();
  if (mineral) {
    ctx.strokeStyle = ore === 'gold' ? '#5c5c5c' : ore === 'iron' ? '#33363b' : '#666666';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.fillStyle = ore === 'gold' ? '#bcbcbc' : ore === 'iron' ? '#7d8087' : '#c6c6c6';
  ctx.beginPath();
  ctx.ellipse(x - 2 * s, y - 5.5 * s, 5.5 * s, 2.6 * s, -0.25, 0, TAU);
  ctx.fill();
  // 광석 결 — 돌은 회색, 철광석은 진한 잿빛 회색, 금광석은 회색 돌에 금 조각이 박혀 번쩍인다
  if (mineral) {
    const flecks: [number, number, number][] = [[-5, -4, 2.1], [0.5, -6.5, 2.5], [4.5, -2.5, 1.9], [-1.5, -1, 1.6], [6.5, -5, 1.4]];
    for (const [fx, fy, fr] of flecks) {
      ctx.fillStyle = ore === 'gold' ? '#f6c945' : ore === 'iron' ? '#8b8f96' : '#dedede';
      ctx.beginPath();
      ctx.ellipse(x + fx * s, y + fy * s, fr * s, fr * 0.72 * s, -0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(x + (fx - fr * 0.35) * s, y + (fy - fr * 0.3) * s, fr * 0.32 * s, 0, TAU);
      ctx.fill();
    }
    {
      const tw = 0.55 + 0.45 * Math.sin(t * 3.2 + p.seed);
      ctx.strokeStyle = ore === 'gold' ? `rgba(255, 224, 130, ${tw.toFixed(2)})` : ore === 'iron' ? `rgba(220, 222, 226, ${tw.toFixed(2)})` : `rgba(255, 255, 255, ${tw.toFixed(2)})`;
      ctx.lineWidth = 1.3;
      const sxp = x + 2 * s;
      const syp = y - 9 * s;
      ctx.beginPath();
      ctx.moveTo(sxp - 3.4 * s, syp); ctx.lineTo(sxp + 3.4 * s, syp);
      ctx.moveTo(sxp, syp - 3.4 * s); ctx.lineTo(sxp, syp + 3.4 * s);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(90, 84, 76, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 1 * s, y + 1.5 * s, 7 * s, 2.0 * s, 0.05, 0, TAU);
  ctx.fill();
  if (shaking) {
    if (hitPose!.after < 1) {
      const spark = ore === 'gold'
        ? ['#ffe07a', '#f6c945', '#fff6c8', '#ffd34d']
        : ore === 'iron'
          ? ['#d7dbe2', '#aab0b8', '#fff6c8', '#c8ccd4']
          : ['#dcdcdc', '#b9b9b9', '#fff6c8', '#cfcfcf'];
      drawNodeHitSpecks(ctx, x, y - 7 * s, hitPose!.after, spark);
    }
    ctx.restore();
  }
}

function drawLantern(ctx: CanvasRenderingContext2D, p: PropDef) {
  const s = p.scale ?? 1;
  const x = p.x;
  const y = p.y;
  groundShadow(ctx, x, y + 1, 6 * s, 2.6 * s, 0.2);
  // 기둥
  ctx.fillStyle = '#96663a';
  rrPath(ctx, x - 1.9 * s, y - 26 * s, 3.8 * s, 26 * s, 1.6 * s);
  ctx.fill();
  ctx.fillStyle = 'rgba(60, 34, 14, 0.3)';
  rrPath(ctx, x + 0.2 * s, y - 25 * s, 1.5 * s, 24.5 * s, 0.8 * s);
  ctx.fill();
  // 팔
  ctx.fillStyle = '#84512c';
  ctx.fillRect(x - 5 * s, y - 25 * s, 8 * s, 2 * s);
  // 등롱
  ctx.fillStyle = '#84512c';
  rrPath(ctx, x - 9.5 * s, y - 23.5 * s, 7.2 * s, 8.4 * s, 1.8 * s);
  ctx.fill();
  ctx.fillStyle = '#ffdf9c';
  rrPath(ctx, x - 8.4 * s, y - 22.3 * s, 5 * s, 5.8 * s, 1.2 * s);
  ctx.fill();
  ctx.fillStyle = '#84512c';
  ctx.beginPath();
  ctx.moveTo(x - 10.6 * s, y - 23.5 * s);
  ctx.lineTo(x - 5.9 * s, y - 27.5 * s);
  ctx.lineTo(x - 1.2 * s, y - 23.5 * s);
  ctx.closePath();
  ctx.fill();
}

function drawSign(ctx: CanvasRenderingContext2D, p: PropDef) {
  const x = p.x;
  const y = p.y;
  groundShadow(ctx, x, y + 1.5, 11, 4.5, 0.18);

  // A자 받침 다리
  ctx.strokeStyle = '#7c4f2b';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 9, y - 22);
  ctx.lineTo(x + 4, y + 2);
  ctx.stroke();

  // 앞면 판 (앞 벽면과 같은 기울기)
  ctx.save();
  ctx.transform(HW, HH, 0, -1, x - 10, y + 1);
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(0, 0, 0.95, 24);
  ctx.fillStyle = '#fff6e2';
  ctx.fillRect(0.08, 2, 0.79, 20);
  // 컵 아이콘
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(0.27, 6, 0.3, 7);
  ctx.beginPath();
  ctx.ellipse(0.42, 6, 0.15, 1.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff6e2';
  ctx.fillRect(0.25, 6, 0.34, 0.7);
  ctx.fillStyle = '#8a5a30';
  ctx.beginPath();
  ctx.ellipse(0.6, 9.4, 0.065, 2.1, 0, 0, TAU);
  ctx.fill();
  // 김
  ctx.fillStyle = 'rgba(138, 90, 48, 0.6)';
  ctx.fillRect(0.34, 15, 0.04, 3);
  ctx.fillRect(0.46, 16, 0.04, 3);
  ctx.restore();
}

function drawCrate(ctx: CanvasRenderingContext2D, p: PropDef) {
  const x = p.x;
  const y = p.y;
  groundShadow(ctx, x, y + 1.5, 11, 4.5, 0.2);
  const s = 0.42;
  const h = 11;
  const c = boxCorners(x, y, s, s);
  // 오른면
  ctx.fillStyle = '#9a6636';
  ctx.beginPath();
  ctx.moveTo(c.right.x, c.right.y); ctx.lineTo(c.bt.x, c.bt.y);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.closePath(); ctx.fill();
  // 왼면
  ctx.fillStyle = '#b67c46';
  ctx.beginPath();
  ctx.moveTo(c.left.x, c.left.y); ctx.lineTo(c.bt.x, c.bt.y);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.left.x, c.left.y - h);
  ctx.closePath(); ctx.fill();
  // 윗면
  ctx.fillStyle = '#d19a60';
  ctx.beginPath();
  ctx.moveTo(c.top.x, c.top.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.left.x, c.left.y - h);
  ctx.closePath(); ctx.fill();
  // 판자 줄
  ctx.strokeStyle = 'rgba(90, 54, 22, 0.4)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(c.left.x, c.left.y - h * 0.5);
  ctx.lineTo(c.bt.x, c.bt.y - h * 0.5);
  ctx.lineTo(c.right.x, c.right.y - h * 0.5);
  ctx.stroke();
}

function drawCooler(ctx: CanvasRenderingContext2D, p: PropDef) {
  const x = p.x;
  const y = p.y;
  groundShadow(ctx, x, y + 1.5, 10, 4.2, 0.2);
  const s = 0.4;
  const h = 8.5;
  const c = boxCorners(x, y, s, s);
  ctx.fillStyle = '#3f85b5';
  ctx.beginPath();
  ctx.moveTo(c.right.x, c.right.y); ctx.lineTo(c.bt.x, c.bt.y);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5aa7d6';
  ctx.beginPath();
  ctx.moveTo(c.left.x, c.left.y); ctx.lineTo(c.bt.x, c.bt.y);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.left.x, c.left.y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#eef5f8';
  ctx.beginPath();
  ctx.moveTo(c.top.x, c.top.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.left.x, c.left.y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c5dbe6';
  ctx.beginPath();
  ctx.moveTo(c.top.x, c.top.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.left.x, c.left.y - h);
  ctx.closePath(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#eef5f8'; ctx.stroke();
}

function drawFence(ctx: CanvasRenderingContext2D, p: PropDef) {
  const pts = [
    iso(0.52, 2.25),
    iso(0.52, 3.15),
    iso(0.52, 4.05),
  ];
  groundShadow(ctx, p.x, p.y + 3, 20, 7, 0.14);
  // 가로대
  ctx.strokeStyle = '#b07a46';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y - 11);
  ctx.lineTo(pts[2].x, pts[2].y - 11);
  ctx.moveTo(pts[0].x, pts[0].y - 6);
  ctx.lineTo(pts[2].x, pts[2].y - 6);
  ctx.stroke();
  for (const q of pts) {
    ctx.fillStyle = '#96663a';
    rrPath(ctx, q.x - 2.4, q.y - 16, 4.8, 16, 1.6);
    ctx.fill();
    ctx.fillStyle = '#c99460';
    ctx.beginPath();
    ctx.ellipse(q.x, q.y - 16, 2.4, 1.3, 0, 0, TAU);
    ctx.fill();
  }
}

/**
 * 2027-01-02 — 조경·휴식 개별 아이템 (휴양지 분위기):
 *   🌺 히비스커스 · 🌹 장미 · 🌼 플루메리아 · ⛲ 분수대 · 🏖 비치 파라솔 · 🛏 썬베드 · 🌸 꽃 아치 · 🏮 석등 · 🛕 정자
 * 모두 코드로만 그린다. 분수대 물줄기·파라솔 그림자·석등 불빛은 시간(t)에 따라 살랑인다.
 */
function drawDecor(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const sc = p.scale ?? 1;
  if (sc !== 1) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sc, sc);
    ctx.translate(-p.x, -p.y);
  }
  drawDecorBody(ctx, p, t);
  if (sc !== 1) ctx.restore();
}

function drawDecorBody(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  const variant = p.variant ?? 'hibiscus';
  const x = p.x;
  const y = p.y;
  const seed = p.seed;
  const rng = mulberry32((seed + 17) >>> 0);

  if (variant === 'hibiscus' || variant === 'rose' || variant === 'plumeria') {
    // 잎 덤불 — 초록 잎 뭉치 위에 꽃
    const leafCol = variant === 'rose' ? '#2f7f4a' : '#2c9a63';
    const leafCol2 = variant === 'rose' ? '#256640' : '#1f7d52';
    ellipseFill(ctx, x, y + 1, 10, 4.6, 'rgba(18,58,42,0.22)');
    const leaves: [number, number, number][] = [[-5, -1, 5.4], [4.6, -0.6, 5.0], [0, -2.6, 6.2]];
    for (const [lx, ly, r] of leaves) ellipseFill(ctx, x + lx, y + ly, r, r * 0.72, leafCol2);
    ellipseFill(ctx, x - 2, y - 3.4, 5.4, 3.8, leafCol);
    ellipseFill(ctx, x + 3.2, y - 3.2, 4.6, 3.4, leafCol);
    const flowers: [number, number, number][] = [[-3.6, -5.4, 1.0], [3.4, -5.0, 0.92], [0.2, -7.8, 1.05], [-0.6, -3.8, 0.8], [4.4, -7.0, 0.72]];
    for (let i = 0; i < flowers.length; i += 1) {
      const [fx, fy, s] = flowers[i];
      const sway = Math.sin(t * 1.4 + i + seed) * 0.4;
      const cx = x + fx + sway;
      const cy = y + fy;
      if (variant === 'hibiscus') {
        // 히비스커스 — 선명한 코랄/핫핑크 5장 꽃잎 + 노란 중심
        const petal = i % 2 === 0 ? '#ff5a7a' : '#ff7a45';
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * TAU + 0.3;
          ellipseFill(ctx, cx + Math.cos(a) * 2.3 * s, cy + Math.sin(a) * 1.9 * s, 2.0 * s, 1.6 * s, petal);
        }
        ellipseFill(ctx, cx, cy, 1.2 * s, 1.1 * s, '#ffd447');
        ellipseFill(ctx, cx, cy, 0.55 * s, 0.5 * s, '#b3352e');
      } else if (variant === 'rose') {
        // 장미 — 진빨강 풍성한 꽃잎 나선 + 짙은 중심
        ellipseFill(ctx, cx, cy, 2.7 * s, 2.5 * s, '#c81e3a');
        ellipseFill(ctx, cx - 0.4 * s, cy - 0.5 * s, 1.9 * s, 1.7 * s, '#e33a55');
        ctx.strokeStyle = '#8f1229';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(cx, cy, 1.2 * s, 0.4, 4.4);
        ctx.stroke();
        ellipseFill(ctx, cx + 0.2 * s, cy, 0.55 * s, 0.55 * s, '#ff8a9c');
      } else {
        // 플루메리아 — 크림빛 꽃잎 5장 + 노란 중심
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * TAU + 0.62;
          ellipseFill(ctx, cx + Math.cos(a) * 2.6 * s, cy + Math.sin(a) * 2.1 * s, 2.2 * s, 1.7 * s, '#fff6e2');
        }
        ellipseFill(ctx, cx, cy, 1.25 * s, 1.1 * s, '#ffd447');
        ellipseFill(ctx, cx, cy, 0.5 * s, 0.45 * s, '#ff9d2e');
      }
    }
    // 잔디 밑 풀잎 몇 가닥
    ctx.strokeStyle = '#2a9a5f';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k += 1) {
      const gx0 = x - 6 + k * 5.4;
      ctx.beginPath();
      ctx.moveTo(gx0, y + 1.4);
      ctx.quadraticCurveTo(gx0 + 1.0, y - 2.4, gx0 + 2.6 + Math.sin(t * 1.8 + k) * 0.6, y - 4.2);
      ctx.stroke();
    }
    return;
  }

  if (variant === 'parasol') {
    // 비치 파라솔 — 알록달록 줄무늬 우산 + 나무 기둥 + 은은한 그림자
    ellipseFill(ctx, x + 3, y + 1.6, 10.5, 4.2, 'rgba(18,58,42,0.20)');
    // 기둥
    ctx.strokeStyle = '#b98a52';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 21);
    ctx.stroke();
    // 우산 살대
    const topY = y - 25;
    const sway = Math.sin(t * 1.1 + seed) * 0.5;
    ctx.save();
    ctx.translate(x + sway, 0);
    const rx = 13.5;
    const ry = 6.4;
    // 우산 조각 (부채꼴 8조각 교대 색)
    for (let k = 0; k < 8; k += 1) {
      const a0 = Math.PI + (k / 8) * Math.PI;
      const a1 = Math.PI + ((k + 1) / 8) * Math.PI;
      ctx.fillStyle = k % 2 === 0 ? '#ff6f61' : '#fff5e2';
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(Math.cos(a0) * rx, topY + 8 + Math.sin(a0) * ry);
      ctx.lineTo(Math.cos(a1) * rx, topY + 8 + Math.sin(a1) * ry);
      ctx.closePath();
      ctx.fill();
    }
    // 우산 아래 그늘 띠 + 꼭지
    ctx.fillStyle = 'rgba(120,70,30,0.18)';
    ctx.beginPath();
    ctx.ellipse(0, topY + 8, rx, ry, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6, topY + 4.4);
    ctx.quadraticCurveTo(0, topY + 1.8, 6, topY + 4.4);
    ctx.stroke();
    ellipseFill(ctx, 0, topY - 0.4, 1.4, 1.2, '#ffd447');
    ctx.restore();
    return;
  }

  if (variant === 'sunbed') {
    // 썬베드 — 원목 라운저 + 파스텔 비치 타월 + 미니 베개
    ellipseFill(ctx, x + 2, y + 1.4, 11, 4.0, 'rgba(18,58,42,0.2)');
    // 원목 프레임 (비스듬한 등받이)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.1);
    // 다리
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(-9.4, -4.2, 2.0, 4.6);
    ctx.fillRect(6.6, -4.2, 2.0, 4.6);
    // 매트리스(라운저)
    ctx.fillStyle = '#d9a05f';
    rrPath(ctx, -11, -8.2, 21, 4.2, 1.8);
    ctx.fill();
    // 등받이 (비스듬히 세운 머리 쪽)
    ctx.fillStyle = '#c98f52';
    ctx.beginPath();
    ctx.moveTo(-11, -8.2);
    ctx.lineTo(-14.4, -14.4);
    ctx.lineTo(-10.0, -15.2);
    ctx.lineTo(-6.6, -8.2);
    ctx.closePath();
    ctx.fill();
    // 파스텔 비치 타월 (줄무늬)
    const towel = ['#8fd7e8', '#fff2f6', '#8fd7e8', '#fff2f6'];
    for (let k = 0; k < 4; k += 1) {
      ctx.fillStyle = towel[k];
      ctx.fillRect(-6.2 + k * 3.2, -8.4, 3.0, 4.0);
    }
    // 미니 베개
    rrPath(ctx, -13.4, -13.6, 5.0, 2.8, 1.3);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    return;
  }

  if (variant === 'flower-arch') {
    // 꽃 아치 — 포토존 아치 + 덩굴 + 꽃 장식
    ellipseFill(ctx, x + 1, y + 1.2, 10, 3.8, 'rgba(18,58,42,0.2)');
    const postH = 23;
    // 두 기둥
    ctx.strokeStyle = '#a97a45';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 6.4, y);
    ctx.lineTo(x - 6.4, y - postH + 2);
    ctx.moveTo(x + 6.4, y);
    ctx.lineTo(x + 6.4, y - postH + 2);
    ctx.stroke();
    // 아치 곡선
    ctx.strokeStyle = '#b98a52';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 6.4, y - postH + 2);
    ctx.quadraticCurveTo(x, y - postH - 6.4, x + 6.4, y - postH + 2);
    ctx.stroke();
    // 덩굴 (초록 잎 줄기)
    ctx.strokeStyle = '#2f9a5c';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - 6.6, y - 1);
    ctx.lineTo(x - 6.6, y - postH + 2);
    ctx.quadraticCurveTo(x, y - postH - 7.4, x + 6.6, y - postH + 2);
    ctx.lineTo(x + 6.6, y - 1);
    ctx.stroke();
    // 잎·꽃들
    const archPts: [number, number][] = [
      [-6.8, -3], [-6.6, -9], [-6.4, -15], [-5.0, -19.6], [-2.6, -22.6], [0, -23.6], [2.6, -22.6], [5.0, -19.6], [6.4, -15], [6.6, -9], [6.8, -3],
    ];
    for (let i = 0; i < archPts.length; i += 1) {
      const [ax, ay] = archPts[i];
      const sway = Math.sin(t * 1.3 + i * 0.7 + seed) * 0.5;
      ellipseFill(ctx, x + ax + sway, y + ay + 1.2, 2.1, 1.4, i % 2 === 0 ? '#3aa866' : '#2a8a54');
      const pc = ['#ff6f9c', '#ffd447', '#fff6e2', '#ff8a5c'][i % 4];
      ellipseFill(ctx, x + ax + sway, y + ay, 1.5, 1.3, pc);
      if (i % 2 === 0) ellipseFill(ctx, x + ax + sway, y + ay, 0.55, 0.5, '#c9821e');
    }
    // 아치 아래 반짝임 (살짝)
    const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + seed);
    ctx.strokeStyle = `rgba(255, 250, 210, ${(0.35 + 0.45 * tw).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 1.6, y - 28); ctx.lineTo(x + 1.6, y - 28);
    ctx.moveTo(x, y - 29.6); ctx.lineTo(x, y - 26.4);
    ctx.stroke();
    return;
  }

  if (variant === 'stone-lantern') {
    // 석등 — 아기자기한 정원 석등 (밤에 따뜻한 불빛)
    ellipseFill(ctx, x + 1, y + 1.2, 7.5, 3.0, 'rgba(18,58,42,0.22)');
    // 받침 돌
    ellipseFill(ctx, x, y - 1.2, 5.6, 2.6, '#b9b2a4');
    ellipseFill(ctx, x, y - 2.4, 5.6, 2.4, '#d6cfc0');
    // 기둥
    ctx.fillStyle = '#c9c2b3';
    rrPath(ctx, x - 1.7, y - 11.4, 3.4, 9.2, 1.0);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,80,64,0.25)';
    ctx.fillRect(x + 0.4, y - 11.4, 1.3, 9.2);
    // 불 들어오는 등 부분
    ctx.fillStyle = '#9d9686';
    rrPath(ctx, x - 4.0, y - 18.4, 8.0, 7.2, 1.4);
    ctx.fill();
    const flick = 0.75 + 0.25 * Math.sin(t * 4.2 + seed);
    const lit = ctx.createRadialGradient(x, y - 15.0, 0, x, y - 15.0, 5.4);
    lit.addColorStop(0, `rgba(255, 238, 170, ${(0.98 * flick).toFixed(3)})`);
    lit.addColorStop(0.55, `rgba(255, 196, 96, ${(0.8 * flick).toFixed(3)})`);
    lit.addColorStop(1, 'rgba(255, 170, 60, 0.12)');
    ctx.fillStyle = lit;
    rrPath(ctx, x - 2.7, y - 17.4, 5.4, 5.2, 1.0);
    ctx.fill();
    // 창살
    ctx.strokeStyle = '#8a8274';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y - 17.4); ctx.lineTo(x, y - 12.2);
    ctx.moveTo(x - 2.7, y - 15.0); ctx.lineTo(x + 2.7, y - 15.0);
    ctx.stroke();
    // 지붕 돌 (작은 육각 지붕)
    ctx.fillStyle = '#8f8878';
    ctx.beginPath();
    ctx.moveTo(x - 5.8, y - 18.2);
    ctx.lineTo(x, y - 23.6);
    ctx.lineTo(x + 5.8, y - 18.2);
    ctx.quadraticCurveTo(x, y - 16.6, x - 5.8, y - 18.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(x - 3.2, y - 19.6);
    ctx.lineTo(x, y - 22.6);
    ctx.lineTo(x + 1.0, y - 22.4);
    ctx.lineTo(x - 2.0, y - 19.2);
    ctx.closePath();
    ctx.fill();
    ellipseFill(ctx, x, y - 24.0, 1.4, 1.2, '#7e7768');
    return;
  }

  if (variant === 'fountain') {
    // 분수대 — 석조 원형 분수 + 살랑이는 물줄기
    ellipseFill(ctx, x + 2, y + 2, 16, 8.0, 'rgba(18,58,42,0.2)');
    // 바깥 석조 테두리
    ellipseFill(ctx, x, y - 2.2, 14.5, 7.4, '#c3bcae');
    ellipseFill(ctx, x, y - 4.4, 14.5, 7.4, '#e6dfd0');
    ellipseFill(ctx, x, y - 4.4, 12.0, 5.9, '#b8e9ec');
    // 물 (수면) — 살랑이는 물결
    const water = ctx.createRadialGradient(x, y - 5.2, 1, x, y - 5.2, 11.5);
    water.addColorStop(0, '#a9f3ec');
    water.addColorStop(0.55, '#5fd6d8');
    water.addColorStop(1, '#3fb1c6');
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.ellipse(x, y - 4.6, 11.6, 5.5, 0, 0, TAU);
    ctx.fill();
    // 수면 물결 고리 (퍼지는)
    for (let k = 0; k < 2; k += 1) {
      const rr = (t * 0.35 + k * 0.5) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${(0.5 * (1 - rr)).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y - 4.6, 3 + rr * 8.6, 1.4 + rr * 4.0, 0, 0, TAU);
      ctx.stroke();
    }
    // 가운데 기둥 + 위 그릇
    ctx.fillStyle = '#d6cfc0';
    rrPath(ctx, x - 2.2, y - 13.0, 4.4, 9.0, 1.2);
    ctx.fill();
    ctx.fillStyle = '#efe9db';
    ctx.beginPath();
    ctx.ellipse(x, y - 13.4, 6.0, 2.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#bfeef0';
    ctx.beginPath();
    ctx.ellipse(x, y - 13.8, 4.6, 1.7, 0, 0, TAU);
    ctx.fill();
    // 기둥 위 물대
    ctx.fillStyle = '#e6dfd0';
    rrPath(ctx, x - 1.3, y - 21.0, 2.6, 7.4, 1.0);
    ctx.fill();
    ellipseFill(ctx, x, y - 21.6, 2.4, 1.6, '#d6cfc0');
    // 물줄기 — 위에서 둥글게 쏟아지는 아치 물줄기 (살랑임)
    ctx.strokeStyle = 'rgba(236, 255, 252, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let k = -2; k <= 2; k += 1) {
      if (k === 0) continue;
      const spread = k * 4.6;
      const wave = Math.sin(t * 3.6 + k * 1.4) * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y - 22.6);
      ctx.quadraticCurveTo(x + spread * 0.7 + wave, y - 25.8 - Math.abs(k) * 0.8, x + spread, y - 14.6);
      ctx.stroke();
    }
    // 중앙 분수 물기둥
    const jet = 3.2 + Math.sin(t * 5.2) * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y - 22.8);
    ctx.lineTo(x, y - 22.8 - jet);
    ctx.stroke();
    // 물방울 반짝임
    for (let k = 0; k < 4; k += 1) {
      const ph = (t * 0.9 + k * 0.25) % 1;
      const dx = (k - 1.5) * 5.4;
      const dy = -22 - Math.sin(ph * Math.PI) * 7;
      ctx.fillStyle = `rgba(255,255,255,${(0.7 * (1 - ph)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 1.0, 0, TAU);
      ctx.fill();
    }
    // 석조 받침 하이라이트
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(x, y - 4.6, 14.3, 7.1, 0, Math.PI * 1.08, Math.PI * 1.72);
    ctx.stroke();
    return;
  }

  if (variant === 'gazebo') {
    // 정자 — 원목 기둥 4개 + 기와 지붕 + 바닥 데크 + 벤치
    ellipseFill(ctx, x + 2, y + 2.4, 17, 8.0, 'rgba(18,58,42,0.24)');
    // 바닥 데크 (마름모)
    ctx.fillStyle = '#caa06a';
    ctx.beginPath();
    ctx.moveTo(x, y - 8.4);
    ctx.lineTo(x + 13, y - 2.6);
    ctx.lineTo(x, y + 3.2);
    ctx.lineTo(x - 13, y - 2.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.35)';
    ctx.lineWidth = 0.9;
    for (let k = -2; k <= 2; k += 1) {
      ctx.beginPath();
      ctx.moveTo(x - 13 + Math.abs(k) * 0, y - 2.6 + k * 1.1);
      ctx.lineTo(x + 13, y - 2.6 + k * 1.1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, y - 8.4);
    ctx.lineTo(x + 13, y - 2.6);
    ctx.lineTo(x, y + 0.1);
    ctx.lineTo(x - 13, y - 2.6);
    ctx.closePath();
    ctx.fill();
    // 기둥 4개 (뒤 2 + 앞 2)
    const postH = 22;
    const post = (px: number, py: number, dark: boolean) => {
      ctx.fillStyle = dark ? '#8f5c30' : '#c98f52';
      ctx.fillRect(px - 1.3, py - postH, 2.6, postH);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(px - 1.3, py - postH, 0.9, postH);
    };
    post(x - 9.0, y - 5.6, true);
    post(x + 9.0, y - 5.6, true);
    // 정자 안 벤치 (뒤쪽)
    ctx.fillStyle = '#a9743f';
    rrPath(ctx, x - 7.4, y - 9.0, 14.8, 2.6, 1.2);
    ctx.fill();
    ctx.fillStyle = '#c98f52';
    rrPath(ctx, x - 7.0, y - 11.6, 14.0, 2.0, 1.0);
    ctx.fill();
    post(x - 11.2, y - 2.4, false);
    post(x + 11.2, y - 2.4, false);
    // 난간 (앞 두 기둥 사이)
    ctx.strokeStyle = '#b9824c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 11.2, y - 8.4);
    ctx.lineTo(x - 2.4, y - 4.4);
    ctx.moveTo(x + 2.4, y - 4.4);
    ctx.lineTo(x + 11.2, y - 8.4);
    ctx.stroke();
    // 지붕 — 두툼한 팔작/기와 지붕 (마름모 + 윗면)
    const roofY = y - 6.4 - postH;
    // 처마 아래 그늘
    ctx.fillStyle = 'rgba(40,24,10,0.25)';
    ctx.beginPath();
    ctx.moveTo(x, roofY - 1.0);
    ctx.lineTo(x + 17.5, roofY + 3.6);
    ctx.lineTo(x, roofY + 8.4);
    ctx.lineTo(x - 17.5, roofY + 3.6);
    ctx.closePath();
    ctx.fill();
    // 기와 지붕 윗면
    const roofGrad = ctx.createLinearGradient(x, roofY - 9, x, roofY + 6);
    roofGrad.addColorStop(0, '#d0574a');
    roofGrad.addColorStop(0.6, '#b23a33');
    roofGrad.addColorStop(1, '#8f2a28');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(x, roofY - 9.4);
    ctx.lineTo(x + 17.5, roofY + 2.4);
    ctx.lineTo(x, roofY + 7.6);
    ctx.lineTo(x - 17.5, roofY + 2.4);
    ctx.closePath();
    ctx.fill();
    // 기와 골 — 중심에서 처마로 퍼지는 선 4줄
    ctx.strokeStyle = 'rgba(60,16,14,0.28)';
    ctx.lineWidth = 0.9;
    for (let k = 1; k <= 3; k += 1) {
      const f = k / 4;
      ctx.beginPath();
      ctx.moveTo(x, roofY - 9.4 + 16.0 * f);
      ctx.lineTo(x + 17.5 * f, roofY + 2.4 + 5.2 * f);
      ctx.moveTo(x, roofY - 9.4 + 16.0 * f);
      ctx.lineTo(x - 17.5 * f, roofY + 2.4 + 5.2 * f);
      ctx.stroke();
    }
    // 용마루 + 꼭지
    ctx.fillStyle = '#7d2422';
    rrPath(ctx, x - 2.0, roofY - 11.8, 4.0, 3.0, 1.2);
    ctx.fill();
    ellipseFill(ctx, x, roofY - 12.4, 1.7, 1.5, '#ffd166');
    // 처마 하이라이트
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(x - 17.5, roofY + 2.4);
    ctx.lineTo(x, roofY - 9.4);
    ctx.lineTo(x + 17.5, roofY + 2.4);
    ctx.stroke();
    return;
  }

  // 알 수 없는 variant — 작은 관목으로 대체
  ellipseFill(ctx, x, y, 6, 4, '#3d9a5c');
  void rng;
}

function drawBench(ctx: CanvasRenderingContext2D, p: PropDef) {
  const x = p.x;
  const y = p.y;
  const fw = 0.8;
  const fd = 0.2;
  const h = 8;
  const c = boxCorners(x, y, fw, fd);
  // 2027-01-02 사용자 지시 "자연스러운 그림자로 바꿔" — 동그란 타원 대신 벤치 등각 발자국을 따라가는 얇고 은은한 그림자
  isoBoxShadow(ctx, c, 0.2, 1.4, 1.4, 0.2);
  // 다리
  ctx.fillStyle = '#7d5030';
  ctx.fillRect(c.left.x - 1, c.left.y - 5, 3, 5);
  ctx.fillRect(c.bt.x - 1, c.bt.y - 5, 3, 5);
  ctx.fillRect(c.right.x - 1, c.right.y - 5, 3, 5);
  // 윗판 두께 면
  ctx.fillStyle = '#9a6636';
  ctx.beginPath();
  ctx.moveTo(c.left.x, c.left.y - h); ctx.lineTo(c.bt.x, c.bt.y - h);
  ctx.lineTo(c.bt.x, c.bt.y - h + 3); ctx.lineTo(c.left.x, c.left.y - h + 3);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a5a30';
  ctx.beginPath();
  ctx.moveTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.lineTo(c.right.x, c.right.y - h + 3); ctx.lineTo(c.bt.x, c.bt.y - h + 3);
  ctx.closePath(); ctx.fill();
  // 윗면
  ctx.fillStyle = '#cf9a63';
  ctx.beginPath();
  ctx.moveTo(c.top.x, c.top.y - h); ctx.lineTo(c.right.x, c.right.y - h);
  ctx.lineTo(c.bt.x, c.bt.y - h); ctx.lineTo(c.left.x, c.left.y - h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90, 54, 22, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo((c.left.x + c.top.x) / 2, (c.left.y + c.top.y) / 2 - h);
  ctx.lineTo((c.bt.x + c.right.x) / 2, (c.bt.y + c.right.y) / 2 - h);
  ctx.stroke();
}

/* ---------- 작은 캐릭터 ---------- */

interface CharLook {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  hat?: 'straw' | 'cap';
  apron?: string;
  tray?: boolean;
  hairLong?: boolean;
  scarf?: string;
}

const LOOKS: Record<string, CharLook> = {
  straw: { skin: '#ffd9b6', hair: '#5a3a22', shirt: '#f6c34c', pants: '#4f6d8f', hat: 'straw' },
  pink: { skin: '#ffe0c2', hair: '#ff8fb4', shirt: '#ffd6e2', pants: '#8f6bb0', hairLong: true },
  cap: { skin: '#ffd9b6', hair: '#33261d', shirt: '#6fa8dc', pants: '#3f5d7a', hat: 'cap' },
  scarf: { skin: '#ffd9b6', hair: '#4a3524', shirt: '#8fc67a', pants: '#6b5a44', scarf: '#e2694f' },
  // Phase 6 — 손님 6종 (다섯 색 옷 + 모자·긴머리·스카프로 구별)
  guest0: { skin: '#ffd9b6', hair: '#3b2b20', shirt: '#6fa8dc', pants: '#3f5d7a', hat: 'straw' },
  guest1: { skin: '#ffe0c2', hair: '#4a3524', shirt: '#f6c34c', pants: '#54657a', hairLong: true },
  guest2: { skin: '#ffd9b6', hair: '#33261d', shirt: '#ff9fb8', pants: '#7a5a8f', hat: 'cap' },
  guest3: { skin: '#f7c9a3', hair: '#5a3a22', shirt: '#8fc67a', pants: '#6b5a44', scarf: '#e2694f' },
  guest4: { skin: '#ffd9b6', hair: '#2f2a26', shirt: '#b58be8', pants: '#4f5d7a' },
  guest5: { skin: '#ffe0c2', hair: '#7a4b2a', shirt: '#f28b5c', pants: '#5a4636', hat: 'cap' },
};

/** 2027-01-02 사용자 요청 "돈많은 관광객 거지관광객 일반 관광객 즉 돈에 따라 관광객 생김새를 다르게" — 보유금 계층 */
type GuestTier = 'broke' | 'normal' | 'rich';

function guestTierOf(budget: number | undefined): GuestTier {
  const b = budget ?? 8000;
  if (b < 3000) return 'broke';
  if (b >= 15000) return 'rich';
  return 'normal';
}

/** 관광객 외형 variant — 일반은 기존 guest{look}, 거지·부자는 계층 접두사를 붙인다 */
function guestVariant(look: number, budget: number | undefined): string {
  const tier = guestTierOf(budget);
  return tier === 'normal' ? `guest${look}` : `guest_${tier}_${look}`;
}

/** 계층별 옷차림 — 거지/알뜰은 수수한 회색·갈색(모자·스카프 없음), 부자는 짙은 네이비·버건디·크림 코트 */
function tierLook(base: CharLook, tier: Exclude<GuestTier, 'normal'>, lookIndex: number): CharLook {
  if (tier === 'broke') {
    return {
      skin: base.skin,
      hair: base.hair,
      shirt: lookIndex % 2 === 0 ? '#8d8377' : '#7d7468',
      pants: lookIndex % 2 === 0 ? '#6a6055' : '#59524a',
      hairLong: lookIndex % 2 === 1 ? base.hairLong : undefined,
    };
  }
  // 부자/VIP — 짙은 네이비 · 버건디 · 크림 코트 (관광객 번호로 색이 조금씩 다르다)
  const coats: { shirt: string; pants: string }[] = [
    { shirt: '#213a63', pants: '#1b2433' },
    { shirt: '#7a2440', pants: '#2a2229' },
    { shirt: '#e6d5ad', pants: '#33405a' },
  ];
  const c = coats[lookIndex % coats.length];
  return {
    skin: base.skin,
    hair: base.hair,
    shirt: c.shirt,
    pants: c.pants,
    hairLong: base.hairLong,
  };
}

/** 2027-01-02 — 테이크아웃 음료 컵 색 (메뉴별로 한눈에 구분) */
const DRINK_CUP_LOOK: Record<string, { liquid: string; lid: string; straw: string; label: string }> = {
  americano: { liquid: '#4a2c18', lid: '#3a2415', straw: '#d9a066', label: '#c9996a' },
  cappuccino: { liquid: '#c99b6b', lid: '#f6ead8', straw: '#8b5a2b', label: '#f1dfc4' },
  latte: { liquid: '#e9cfa4', lid: '#fbf1e1', straw: '#7a4a28', label: '#f3e2c8' },
  ade: { liquid: '#ffa93d', lid: '#fff3d6', straw: '#3fc98a', label: '#58d79a' },
};

function drawChar(ctx: CanvasRenderingContext2D, p: PropDef, t: number) {
  // 2027-01-02 — 보유금 계층(broke/normal/rich)별 외형: variant 가 guest_{tier}_{look} 면 그 옷차림으로
  const variantName = p.variant ?? 'straw';
  const tierMatch = /^guest_(broke|rich)_(\d)$/.exec(variantName);
  const guestTier: GuestTier = tierMatch ? (tierMatch[1] as GuestTier) : 'normal';
  const baseLook = tierMatch ? LOOKS[`guest${tierMatch[2]}`] ?? LOOKS.guest0 : LOOKS[variantName] ?? LOOKS.straw;
  const look = tierMatch ? tierLook(baseLook, guestTier as Exclude<GuestTier, 'normal'>, Number(tierMatch[2])) : baseLook;
  const walking = p.walk === true;
  const facing = p.face ?? 1;
  const x = p.x;
  const y = p.y;
  // 2027-01-02 — 관광객은 서 있을 때 가만히 서 있는 자세(다리·팔·몸통 정지). 일하는 직원(쟁반)만 대기 동작을 쓴다
  const isGuestChar = variantName.startsWith('guest');
  const m = walking ? IDLE_NEUTRAL : isGuestChar ? IDLE_NEUTRAL : idleMotion(t, p.seed, !look.tray);
  const bob = walking ? -Math.abs(Math.sin(t * 8.5)) * 2.2 : 0;
  const step = walking ? Math.sin(t * 8.5) * 1.8 : 0;
  // 이동 방향별 모습 — 위=뒷모습 · 아래=앞모습 · 좌우=옆모습
  const dirBack = walking && p.dir === 'up';
  const dirFront = walking && p.dir === 'down';
  const dirSide = walking && (p.dir === 'left' || p.dir === 'right');
  const dirVert = dirBack || dirFront;
  const faceOff = dirVert ? 0 : facing * 0.5;

  // 그림자
  ellipseFill(ctx, x, y + 0.5, 5.6, 2.6, 'rgba(18, 58, 42, 0.26)');

  ctx.save();
  ctx.translate(x, y + bob);

  // 다리 — 앞·뒷모습은 좌우 다리를 번갈아 들고, 옆모습은 앞뒤로 내딛는다
  ctx.fillStyle = look.pants;
  if (dirVert) {
    const liftL = Math.max(0, Math.sin(t * 8.5)) * 2.2;
    const liftR = Math.max(0, -Math.sin(t * 8.5)) * 2.2;
    rrPath(ctx, -3.2, -6.5 - liftL, 2.8, 6.5, 1.2);
    ctx.fill();
    rrPath(ctx, 0.4, -6.5 - liftR, 2.8, 6.5, 1.2);
    ctx.fill();
  } else {
    rrPath(ctx, -3.2 + step, -6.5, 2.8, 6.5, 1.2);
    ctx.fill();
    rrPath(ctx, 0.4 - step, -6.5, 2.8, 6.5, 1.2);
    ctx.fill();
  }

  // 상체 — 대기 중에는 숨쉬기·흔들림·기지개를 따라간다
  ctx.save();
  ctx.translate(m.sway * 0.7, -m.breathe * 0.5 - m.stretch * 1.7);

  // 거지/알뜰형 — 등 뒤에 멘 작은 천 보따리 (몸통보다 먼저 그려 뒤에 놓인다)
  if (guestTier === 'broke') {
    const bx = -5.4 - facing * 0.6;
    ctx.fillStyle = '#a99476';
    ctx.beginPath();
    ctx.ellipse(bx, -12.2 + (walking ? Math.sin(t * 8.5) * 0.5 : 0), 3.6, 4.3, -0.25, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7c6a52';
    ctx.beginPath();
    ctx.ellipse(bx, -15.9, 1.6, 1.0, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#8a6f4e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx, -16.4);
    ctx.lineTo(bx + facing * 2.6, -17.2);
    ctx.stroke();
  }

  // 몸통 (기지개 때는 살짝 길어진다)
  ctx.fillStyle = look.shirt;
  rrPath(ctx, -4.8, -17.5 - m.stretch * 0.9, 9.6, 11.6 + m.stretch * 0.9, 3.4);
  ctx.fill();
  if (guestTier === 'rich') {
    // 부자/VIP — 코트 깃(라펠)과 허리띠 라인
    if (!dirBack) {
      ctx.fillStyle = 'rgba(255, 248, 224, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-0.2, -17.4);
      ctx.lineTo(-3.4, -14.4);
      ctx.lineTo(-0.2, -12.2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0.2, -17.4);
      ctx.lineTo(3.4, -14.4);
      ctx.lineTo(0.2, -12.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(-4.6, -10.2, 9.2, 1.1);
  }
  if (look.apron && !dirBack) {
    ctx.fillStyle = look.apron;
    rrPath(ctx, -3.2, -16.2, 6.4, 10.6, 2);
    ctx.fill();
  }
  if (look.scarf) {
    ctx.fillStyle = look.scarf;
    rrPath(ctx, -4.2, -18.6, 8.4, 3.2, 1.5);
    ctx.fill();
    if (dirBack) {
      // 뒷모습 — 스카프 자락이 등 뒤로 늘어진다
      rrPath(ctx, -1.6, -16.2, 3.2, 6.4, 1.4);
      ctx.fill();
    }
  }
  // 2027-01-02 — 테이크아웃 음료를 한 손에 들고 가끔 홀짝 마신다 (걷기·정지 모두)
  const drink = p.drink;
  let drinkHand: { x: number; y: number } | null = null;
  let sip = 0;
  if (drink) {
    const cycle = 3.6;
    const ph = (((t + ((p.seed % 13) * 0.31)) % cycle) + cycle) % cycle / cycle;
    sip = ph < 0.24 ? Math.sin((ph / 0.24) * Math.PI) : 0;
  }
  // 팔 — 걸을 땐 앞뒤로 흔들고, 대기 중엔 살랑이다 기지개 때 머리 위로 올라간다
  for (const side of [-1, 1] as const) {
    let handX: number;
    let handY: number;
    if (look.tray && side === facing) {
      handX = 6.8 * facing;
      handY = -14.2;
    } else if (drink && side === facing) {
      // 음료를 든 앞손 — 걸으면 살짝 흔들고, 마실 때는 입 쪽으로 올린다
      const restX = 6.3 * facing + (walking ? (side < 0 ? step : -step) * 0.7 : 0);
      const restY = -8.4 + (walking ? -Math.abs(Math.sin(t * 8.5)) * 0.5 : 0);
      handX = restX + (4.6 * facing - restX) * sip;
      handY = restY + (-19.8 - restY) * sip;
    } else if (walking && dirVert) {
      // 앞·뒷모습 — 팔을 몸 옆에서 앞뒤로 흔든다
      handX = side * 6.2;
      handY = -8.5 + (side < 0 ? step : -step) * 0.9;
    } else if (walking) {
      handX = side * 6.2 + (side < 0 ? step : -step);
      handY = -8.5;
    } else {
      const restX = side * 6.4;
      const restY = -8.5 + m.breathe * 0.7 * side;
      handX = restX + (side * 5.8 - restX) * m.stretch;
      handY = restY + (-26.5 - restY) * m.stretch;
    }
    ctx.strokeStyle = look.shirt;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 4.6, -14);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.fillStyle = look.skin;
    ctx.beginPath();
    ctx.arc(handX, handY, 1.5, 0, TAU);
    ctx.fill();
    if (drink && side === facing) drinkHand = { x: handX, y: handY };
  }

  // 2027-01-02 — 한 손에 든 미니 테이크아웃 컵 (뚜껑 + 빨대 + 메뉴 색 음료). 마실 땐 살짝 기울인다
  if (drink && drinkHand) {
    const dxc = drinkHand.x;
    const dyc = drinkHand.y;
    const tp = DRINK_CUP_LOOK[drink] ?? DRINK_CUP_LOOK.americano;
    ctx.save();
    ctx.translate(dxc, dyc);
    ctx.rotate(-facing * sip * 0.55);
    const topW = 2.1;
    const botW = 1.55;
    const cupH = 5.4;
    // 컵 몸통
    ctx.fillStyle = '#fffaf1';
    ctx.beginPath();
    ctx.moveTo(-topW, -cupH * 0.45);
    ctx.lineTo(topW, -cupH * 0.45);
    ctx.lineTo(botW, cupH * 0.55);
    ctx.lineTo(-botW, cupH * 0.55);
    ctx.closePath();
    ctx.fill();
    // 메뉴 색 음료 띠
    ctx.fillStyle = tp.liquid;
    ctx.beginPath();
    ctx.moveTo(-topW * 0.86, -cupH * 0.18);
    ctx.lineTo(topW * 0.86, -cupH * 0.18);
    ctx.lineTo(botW * 0.9, cupH * 0.5);
    ctx.lineTo(-botW * 0.9, cupH * 0.5);
    ctx.closePath();
    ctx.fill();
    // 컵 슬리브/라벨
    ctx.fillStyle = tp.label;
    ctx.fillRect(-topW * 0.82, -cupH * 0.02, topW * 1.64, 1.3);
    // 뚜껑
    ctx.fillStyle = tp.lid;
    rrPath(ctx, -topW - 0.55, -cupH * 0.45 - 1.7, (topW + 0.55) * 2, 1.9, 0.85);
    ctx.fill();
    // 빨대
    ctx.strokeStyle = tp.straw;
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.35, -cupH * 0.45 - 1.4);
    ctx.lineTo(1.35, -cupH * 0.45 - 3.8);
    ctx.stroke();
    ctx.restore();
  }

  // 부자/VIP — 금빛 쇼핑백 (앞손에 들고 반짝임)
  if (guestTier === 'rich') {
    const bagX = (walking ? 6.0 * facing + (dirVert ? step * 0.4 * facing : 0) : 6.4 * facing);
    const bagY = -7.6 + (walking ? -Math.abs(Math.sin(t * 8.5)) * 0.6 : m.breathe * 0.3);
    ctx.fillStyle = '#f0b429';
    rrPath(ctx, bagX - 1.9, bagY - 2.6, 3.8, 5.2, 0.9);
    ctx.fill();
    ctx.strokeStyle = '#b9820c';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(bagX, bagY - 2.6, 1.5, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a3';
    ctx.fillRect(bagX - 1.1, bagY - 1.2, 2.2, 0.8);
    // 반짝이 포인트
    const tw = 0.55 + 0.45 * Math.sin(t * 4.2 + (p.seed % 7));
    ctx.strokeStyle = `rgba(255, 240, 170, ${(0.55 + 0.45 * tw).toFixed(3)})`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(bagX + 3.6, bagY - 3.6); ctx.lineTo(bagX + 5.4, bagY - 5.2);
    ctx.moveTo(bagX + 4.4, bagY - 4.6); ctx.lineTo(bagX + 5.6, bagY - 3.4);
    ctx.stroke();
  }

  // 쟁반
  if (look.tray) {
    ctx.fillStyle = '#d9a05f';
    ctx.beginPath();
    ctx.ellipse(7.4 * facing, -15.2, 5, 1.9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    rrPath(ctx, 6.2 * facing - 1.4, -19.4, 2.8, 3.4, 0.8);
    ctx.fill();
    ctx.fillStyle = '#8a5a30';
    rrPath(ctx, 6.2 * facing - 1.6, -19.8, 3.2, 1, 0.5);
    ctx.fill();
  }

  // 머리 — 대기 중에는 둘러보는 쪽으로 살짝 돌아가고 기운다
  ctx.save();
  ctx.translate(m.look * 0.9, -m.stretch * 0.6);
  ctx.rotate(m.look * 0.04);
  if (look.hairLong) {
    ctx.fillStyle = look.hair;
    rrPath(ctx, -6.2, -26, 12.4, 12, 5.5);
    ctx.fill();
  }
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(0, -21.6, 5.7, 0, TAU);
  ctx.fill();
  if (dirBack) {
    // 뒷모습 — 얼굴 대신 머리 뒤 전체가 머리카락으로 덮인다
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.arc(0, -21.2, 5.75, 0, TAU);
    ctx.fill();
  }
  if (dirSide) {
    // 옆모습 — 코가 바라보는 쪽으로 나온다
    ctx.fillStyle = look.skin;
    ctx.beginPath();
    ctx.arc(facing * 5.6, -20.7, 1.25, 0, TAU);
    ctx.fill();
  }
  // 머리카락
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  ctx.arc(0, -22.4, 5.9, Math.PI * 0.98, Math.PI * 2.02);
  ctx.quadraticCurveTo(0, -22.2, -5.9, -22.2);
  ctx.closePath();
  ctx.fill();
  // 눈·볼 — 뒷모습은 없고, 앞모습은 양눈, 옆모습은 한 눈. 깜빡이거나 기지개 켤 때는 눈을 감는다
  const eyeXs = dirBack ? [] : dirSide ? [facing * 3.4] : [-1.9, 1.9];
  if (m.blink || m.stretch > 0.55) {
    ctx.strokeStyle = '#3b2a20';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    for (const ex of eyeXs) {
      ctx.beginPath();
      ctx.moveTo(ex + faceOff + m.look * 1.2 - 0.85, -21.0);
      ctx.lineTo(ex + faceOff + m.look * 1.2 + 0.85, -21.0);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#3b2a20';
    ctx.beginPath();
    for (const ex of eyeXs) ctx.arc(ex + faceOff + m.look * 1.2, -21.0, 0.78, 0, TAU);
    ctx.fill();
  }
  if (!dirBack) {
    ctx.fillStyle = 'rgba(255, 130, 130, 0.45)';
    ctx.beginPath();
    if (dirSide) {
      ctx.arc(facing * 3.6, -19.6, 1.0, 0, TAU);
    } else {
      ctx.arc(-3.4 + faceOff, -19.6, 1.0, 0, TAU);
      ctx.arc(3.4 + faceOff, -19.6, 1.0, 0, TAU);
    }
    ctx.fill();
  }
  if (dirFront) {
    // 앞모습 — 입
    ctx.strokeStyle = '#8a5a44';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, -19.9, 1.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // 부자/VIP — 선글라스 (앞·옆모습) 과 작은 금빛 왕관
  if (guestTier === 'rich' && !dirBack) {
    ctx.fillStyle = '#1b1d24';
    if (dirSide) {
      rrPath(ctx, facing * 2.0 - 2.4, -22.3, 4.6, 2.4, 1.1);
      ctx.fill();
    } else {
      rrPath(ctx, -3.9 + faceOff + m.look * 1.2, -22.3, 3.5, 2.4, 1.1);
      ctx.fill();
      rrPath(ctx, 0.4 + faceOff + m.look * 1.2, -22.3, 3.5, 2.4, 1.1);
      ctx.fill();
      ctx.fillRect(-0.6 + faceOff + m.look * 1.2, -21.7, 1.2, 0.8);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect((dirSide ? facing * 2.0 - 1.5 : -3.1 + faceOff + m.look * 1.2), -21.8, 1.2, 0.7);
  }
  if (guestTier === 'rich') {
    // 작은 금빛 왕관
    ctx.fillStyle = '#f6c53a';
    ctx.beginPath();
    ctx.moveTo(-3.6, -27.2);
    ctx.lineTo(-3.9, -31.2);
    ctx.lineTo(-1.8, -29.2);
    ctx.lineTo(0, -31.9);
    ctx.lineTo(1.8, -29.2);
    ctx.lineTo(3.9, -31.2);
    ctx.lineTo(3.6, -27.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe98f';
    ctx.fillRect(-3.5, -27.6, 7.0, 1.1);
    ctx.fillStyle = '#e14b6a';
    ctx.beginPath();
    ctx.arc(0, -28.9, 0.75, 0, TAU);
    ctx.fill();
  }

  // 모자
  if (look.hat === 'straw') {
    ctx.fillStyle = '#e9c05a';
    ctx.beginPath();
    ctx.ellipse(dirSide ? facing * 1.2 : 0, -25.2, dirSide ? 9.0 : 8.4, 2.9, m.look * 0.07, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f7d97a';
    ctx.beginPath();
    ctx.arc(0, -25.4, 4.9, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c9934b';
    ctx.fillRect(-4.9, -26.4, 9.8, 1.2);
  } else if (look.hat === 'cap') {
    ctx.fillStyle = '#4a89c8';
    ctx.beginPath();
    ctx.arc(0, -24.4, 5.9, Math.PI * 1.02, Math.PI * 1.98);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(facing * 3.4, -24.2, 4.4, 1.5, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

/* ---------- 조명: 시간대별 오버레이 + 따뜻한 글로우 ---------- */

interface BandLook {
  /** multiply 합성 오버레이 — 위·중간·아래 색과 세기 */
  tint: { top: string; mid: string; bottom: string; alpha: number } | null;
  /** screen 합성 하늘 기운 */
  glow: { top: string; mid: string; alpha: number } | null;
  /** 전체 어스름 덧칠 */
  dusk: { color: string; alpha: number } | null;
  /** 비네트 */
  vignette: { color: string; alpha: number } | null;
  /** 불빛(카페 창문·모닥불·등롱·등대) 세기 0..1 */
  lights: number;
  /** 별 (0..1) */
  stars: number;
  /** 은하수 (0..1) */
  galaxy: number;
  /** 달 (0..1) — 심야에 가장 또렷하고 새벽에는 은은하게 잦아든다 */
  moon: number;
}

/**
 * 시간대별 조명 룩 — Phase 5 구간(GDD §2-1).
 *  아침 복숭아빛 · 낮 맑음 · 저녁 노을+점등 · 심야 별밤 · 새벽 은하수
 */
const BAND_LOOKS: Record<Lighting, BandLook> = {
  morning: {
    tint: { top: '255, 190, 150', mid: '255, 214, 186', bottom: '170, 192, 226', alpha: 0.5 },
    glow: { top: '255, 168, 108', mid: '255, 200, 150', alpha: 0.22 },
    dusk: { color: '40, 36, 80', alpha: 0.05 },
    vignette: { color: '60, 46, 70', alpha: 0.16 },
    lights: 0.18,
    stars: 0,
    galaxy: 0,
    moon: 0,
  },
  day: { tint: null, glow: null, dusk: null, vignette: null, lights: 0, stars: 0, galaxy: 0, moon: 0 },
  evening: {
    tint: { top: '255, 190, 140', mid: '244, 172, 170', bottom: '150, 158, 218', alpha: 0.55 },
    glow: { top: '255, 140, 86', mid: '214, 112, 128', alpha: 0.36 },
    dusk: { color: '24, 26, 78', alpha: 0.06 },
    vignette: { color: '18, 22, 66', alpha: 0.14 },
    lights: 1,
    stars: 0.1,
    galaxy: 0,
    moon: 0.22,
  },
  night: {
    tint: { top: '128, 152, 214', mid: '96, 118, 184', bottom: '64, 84, 148', alpha: 0.62 },
    glow: { top: '120, 160, 255', mid: '90, 120, 220', alpha: 0.1 },
    dusk: { color: '10, 16, 52', alpha: 0.22 },
    vignette: { color: '8, 12, 44', alpha: 0.26 },
    lights: 1,
    stars: 1,
    galaxy: 0.25,
    moon: 1,
  },
  dawn: {
    // 새벽 — 심야의 짙은 남보라에서 밝은 여명 쪽으로 부드럽게 스며드는 톤
    tint: { top: '140, 142, 216', mid: '152, 166, 230', bottom: '126, 144, 206', alpha: 0.58 },
    glow: { top: '196, 176, 255', mid: '150, 160, 240', alpha: 0.17 },
    dusk: { color: '16, 22, 66', alpha: 0.16 },
    vignette: { color: '12, 16, 54', alpha: 0.18 },
    lights: 0.7,
    stars: 0.45,
    galaxy: 0.62,
    moon: 0.4,
  },
};

/** 밤하늘 별 — 시드 고정 (같은 밤은 늘 같은 별) */
const STARS = (() => {
  const r = mulberry32(7777);
  return Array.from({ length: 46 }, () => ({
    u: r(),
    v: r(),
    phase: r() * TAU,
    size: 0.6 + r() * 1.2,
    bright: 0.35 + r() * 0.55,
  }));
})();

/* ---------- 2027-01-02 — 저녁·심야 조명 오버레이 텍스처 캐시 (프레임 최적화) ----------
 * 매 프레임 화면 전체(390×844@2x = 780×1688)에 그라디언트를 다시 칠하면 소프트웨어 래스터에서
 * 한 장에 2~2.5ms 씩(곱하기 틴트 · 스크린 글로우 · 비네트 · 은하수) 저녁·심야에만 프레임이 떨어진다.
 * 시간대(밴드)마다 한 번 그려 둔 비트맵을 캐시해 두고 프레임마다 drawImage + globalAlpha 로 얹는다.
 * 그라디언트를 픽셀마다 새로 평가하지 않아 같은 그림이 훨씬 싸게 나온다.
 */
const LIGHT_TEX = new Map<string, HTMLCanvasElement | OffscreenCanvas>();

function lightTex(
  key: string,
  w: number,
  h: number,
  dpr: number,
  paint: (g: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement | OffscreenCanvas | null {
  const k = `${key}|${w}x${h}@${dpr}`;
  const hit = LIGHT_TEX.get(k);
  if (hit) return hit;
  if (LIGHT_TEX.size > 48) LIGHT_TEX.clear();
  const c = makeOffscreen(w * dpr, h * dpr);
  if (!c) return null;
  const g = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(g as unknown as CanvasRenderingContext2D, w, h);
  LIGHT_TEX.set(k, c);
  return c;
}

/** 방사형 불빛 스프라이트 — 색 하나당 한 번만 그린다 (반지름·깜빡임은 그릴 때 스케일·알파로) */
const GLOW_SPRITES = new Map<string, HTMLCanvasElement | OffscreenCanvas>();
const GLOW_SPRITE_PX = 128;
function glowSprite(color: string): HTMLCanvasElement | OffscreenCanvas | null {
  const hit = GLOW_SPRITES.get(color);
  if (hit) return hit;
  if (GLOW_SPRITES.size > 24) GLOW_SPRITES.clear();
  const c = makeOffscreen(GLOW_SPRITE_PX, GLOW_SPRITE_PX);
  if (!c) return null;
  const g = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g) return null;
  const r = GLOW_SPRITE_PX / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, `rgba(${color}, 1)`);
  grad.addColorStop(0.35, `rgba(${color}, 0.5)`);
  grad.addColorStop(0.7, `rgba(${color}, 0.18)`);
  grad.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, GLOW_SPRITE_PX, GLOW_SPRITE_PX);
  GLOW_SPRITES.set(color, c);
  return c;
}

/** 달 스프라이트 — 후광(5단) + 원반을 한 장에 구워 둔다 (반지름 66px 기준) */
const MOON_SPRITE_PX = 140;
let MOON_SPRITE: HTMLCanvasElement | OffscreenCanvas | null | undefined;
function moonSprite(): HTMLCanvasElement | OffscreenCanvas | null {
  if (MOON_SPRITE !== undefined) return MOON_SPRITE;
  const c = makeOffscreen(MOON_SPRITE_PX, MOON_SPRITE_PX);
  if (!c) { MOON_SPRITE = null; return null; }
  const g = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g) { MOON_SPRITE = null; return null; }
  const ox = MOON_SPRITE_PX / 2;
  const oy = MOON_SPRITE_PX / 2;
  const haloR = 66;
  const hg = g.createRadialGradient(ox, oy, 9 * 0.4, ox, oy, haloR);
  hg.addColorStop(0, 'rgba(214, 224, 255, 0.15)');
  hg.addColorStop(0.28, 'rgba(194, 208, 255, 0.085)');
  hg.addColorStop(0.58, 'rgba(180, 196, 252, 0.04)');
  hg.addColorStop(0.82, 'rgba(170, 186, 246, 0.014)');
  hg.addColorStop(1, 'rgba(170, 186, 246, 0)');
  g.fillStyle = hg;
  g.beginPath();
  g.arc(ox, oy, haloR, 0, TAU);
  g.fill();
  const r = 9;
  const dg = g.createRadialGradient(ox - r * 0.22, oy - r * 0.25, r * 0.1, ox, oy, r);
  dg.addColorStop(0, 'rgba(250, 246, 224, 0.78)');
  dg.addColorStop(0.55, 'rgba(242, 240, 220, 0.62)');
  dg.addColorStop(0.82, 'rgba(226, 230, 236, 0.32)');
  dg.addColorStop(1, 'rgba(214, 224, 246, 0)');
  g.fillStyle = dg;
  g.beginPath();
  g.arc(ox, oy, r, 0, TAU);
  g.fill();
  MOON_SPRITE = c;
  return c;
}

/** 별밤·새벽 — 별(반짝임)·달·은하수 띠 (screen 합성) */
function drawNightSky(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, stars: number, galaxy: number, dpr = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  if (galaxy > 0.002) {
    // 은하수 띠 — 밴드당 한 번 그린 텍스처를 globalAlpha=galaxy 로 얹는다
    const gtex = lightTex('galaxy', w, h, dpr, (g, ww, hh) => {
      const gr = g.createLinearGradient(0, 0, ww, hh * 0.7);
      gr.addColorStop(0, 'rgba(0, 0, 0, 0)');
      gr.addColorStop(0.35, 'rgba(176, 156, 255, 0.16)');
      gr.addColorStop(0.55, 'rgba(140, 170, 255, 0.22)');
      gr.addColorStop(0.75, 'rgba(176, 156, 255, 0.12)');
      gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, hh * 0.05);
      g.lineTo(ww, hh * 0.35);
      g.lineTo(ww, hh * 0.62);
      g.lineTo(0, hh * 0.28);
      g.closePath();
      g.fill();
    });
    if (gtex) {
      ctx.globalAlpha = Math.min(1, galaxy);
      ctx.drawImage(gtex as CanvasImageSource, 0, 0, w, h);
      ctx.globalAlpha = 1;
    } else {
      const g = ctx.createLinearGradient(0, 0, w, h * 0.7);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(0.35, `rgba(176, 156, 255, ${0.16 * galaxy})`);
      g.addColorStop(0.55, `rgba(140, 170, 255, ${0.22 * galaxy})`);
      g.addColorStop(0.75, `rgba(176, 156, 255, ${0.12 * galaxy})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.05);
      ctx.lineTo(w, h * 0.35);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(0, h * 0.28);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (stars > 0.002) {
    for (const s of STARS) {
      const tw = 0.72 + 0.28 * Math.sin(t * 2.2 + s.phase);
      const a = s.bright * stars * tw;
      if (a <= 0.01) continue;
      ctx.fillStyle = `rgba(232, 238, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(s.u * w, s.v * h * 0.58, s.size, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 달빛 — 2027-01-01 개선: 경계선 없는 다단 그라데이션 달 + 넓고 옅은 은빛 후광.
 *  - 달 원반도 radial gradient 로 가장자리를 부드럽게 날려(Draw hard circle 경계 제거)
 *  - 후광은 5단계로 아주 천천히 사라져 띠·원 테두리가 보이지 않는다
 *  - 새벽(dawn>0)에는 달이 살짝 아래로 기울며 크기·밝기가 옅어져 여명에 자연스럽게 묻힌다
 */
function drawMoon(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, moon: number, dawn: number) {
  if (moon <= 0.002) return;
  const mx = w * (0.16 - 0.03 * dawn);
  const my = h * (0.12 + 0.14 * dawn);
  const breathe = 0.94 + 0.06 * Math.sin(t * 0.7);
  const r = 9 * (1 - 0.14 * dawn);
  // 2027-01-02 — 후광·원반은 한 번 구운 스프라이트를 스케일·알파로 얹는다 (매 프레임 radial gradient 2장 제거)
  const sprite = moonSprite();
  if (sprite) {
    const s = (1 - 0.15 * dawn) * breathe;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(1, moon);
    ctx.translate(mx, my);
    ctx.scale(s, s);
    ctx.drawImage(sprite as CanvasImageSource, -MOON_SPRITE_PX / 2, -MOON_SPRITE_PX / 2, MOON_SPRITE_PX, MOON_SPRITE_PX);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // 넓고 옅은 은빛 후광 — 5단 그라데이션
  const haloR = (66 - 10 * dawn) * breathe;
  const hg = ctx.createRadialGradient(mx, my, r * 0.4, mx, my, haloR);
  hg.addColorStop(0, `rgba(214, 224, 255, ${(0.15 * moon).toFixed(4)})`);
  hg.addColorStop(0.28, `rgba(194, 208, 255, ${(0.085 * moon).toFixed(4)})`);
  hg.addColorStop(0.58, `rgba(180, 196, 252, ${(0.04 * moon).toFixed(4)})`);
  hg.addColorStop(0.82, `rgba(170, 186, 246, ${(0.014 * moon).toFixed(4)})`);
  hg.addColorStop(1, 'rgba(170, 186, 246, 0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(mx, my, haloR, 0, TAU);
  ctx.fill();
  // 달 원반 — 가장자리를 부드럽게 날린 은은한 크림빛
  const dg = ctx.createRadialGradient(mx - r * 0.22, my - r * 0.25, r * 0.1, mx, my, r);
  dg.addColorStop(0, `rgba(250, 246, 224, ${(0.78 * moon).toFixed(4)})`);
  dg.addColorStop(0.55, `rgba(242, 240, 220, ${(0.62 * moon).toFixed(4)})`);
  dg.addColorStop(0.82, `rgba(226, 230, 236, ${(0.32 * moon).toFixed(4)})`);
  dg.addColorStop(1, 'rgba(214, 224, 246, 0)');
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(mx, my, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * Phase 9 — 계절 연출 (봄 벚꽃잎 · 여름 햇살 · 가을 단풍잎 · 겨울 설원) + 날씨 연출
 * (비 빗줄기 · 눈송이 · 흐림 · 바람 · 무지개). 그림 에셋 없이 시간(t)으로만 움직인다.
 */
function drawSeasonWeather(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  const { width: w, height: h } = v;
  const t = v.time;
  const season = v.season;
  const weather = v.weather;
  if (w <= 0 || h <= 0) return;

  ctx.save();

  // 계절 색감 — 섬 전체에 옅게 입힌다
  if (season === 'spring') {
    ctx.fillStyle = 'rgba(255, 172, 204, 0.06)';
    ctx.fillRect(0, 0, w, h);
  } else if (season === 'summer') {
    ctx.fillStyle = 'rgba(255, 232, 140, 0.05)';
    ctx.fillRect(0, 0, w, h);
  } else if (season === 'autumn') {
    ctx.fillStyle = 'rgba(255, 146, 58, 0.08)';
    ctx.fillRect(0, 0, w, h);
  } else {
    // 겨울 — 설원 빛
    ctx.fillStyle = 'rgba(218, 236, 255, 0.13)';
    ctx.fillRect(0, 0, w, h);
  }

  // 날씨 배경 기운
  if (weather === 'cloudy') {
    ctx.fillStyle = 'rgba(96, 106, 126, 0.14)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i += 1) {
      const cx = ((i * 190 + t * 9 + 60) % (w + 160)) - 80;
      const cy = 30 + i * 26;
      ctx.fillStyle = 'rgba(236, 240, 248, 0.30)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56 + i * 8, 16 + i * 2, 0, 0, TAU);
      ctx.ellipse(cx + 34, cy + 4, 38, 13, 0, 0, TAU);
      ctx.fill();
    }
  } else if (weather === 'rain') {
    // 비 — 곧게 일자로만 내린다. 바람 기울기·흔들림 없이 수직 직선이고,
    // 방울마다 길이·속도·투명도만 다르게 흩뜨려 규칙적인 줄무늬를 피한다.
    ctx.fillStyle = 'rgba(52, 72, 102, 0.14)';
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    const layers = [
      { count: 55, depth: 0.45 },
      { count: 45, depth: 0.75 },
      { count: 30, depth: 1.15 },
    ];
    for (let layer = 0; layer < layers.length; layer += 1) {
      const { count, depth } = layers[layer];
      for (let i = 0; i < count; i += 1) {
        const seed = mulberry32(i * 389 + layer * 7919 + 7);
        const sx = seed(); const phase = seed();
        const sp = (430 + seed() * 340) * depth;
        const len = (9 + seed() * 15) * depth;
        const alpha = (0.10 + seed() * 0.30) * depth;
        const spanY = h + 80;
        const x = sx * w;
        const y = (((phase * spanY + t * sp) % spanY) + spanY) % spanY - 40;
        ctx.strokeStyle = `rgba(205, 228, 252, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.8 + depth * 0.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + len);
        ctx.stroke();
      }
    }
    // 바닥 물결 — 절제해서 작고 옅게만
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i += 1) {
      const seed = mulberry32(i * 104729 + 3);
      const sx = seed(); const sy = 0.35 + seed() * 0.6;
      const cyc = (t * (0.9 + seed() * 0.9) + seed()) % 1;
      const r = (2 + seed() * 3) + cyc * (5 + seed() * 6);
      ctx.strokeStyle = `rgba(205, 230, 255, ${((1 - cyc) * 0.18).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sx * w, sy * h, r, r * 0.32, 0, 0, TAU);
      ctx.stroke();
    }
  } else if (weather === 'wind') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i += 1) {
      const x = ((t * (150 + i * 20) + i * 110) % (w + 160)) - 80;
      const y = 60 + i * 52 + Math.sin(t * 3 + i) * 10;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 26, y - 8, x + 52, y + 2);
      ctx.stroke();
    }
  } else if (weather === 'rainbow') {
    const colors = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'];
    const cx = w * 0.76;
    const cy = h * 0.9;
    ctx.lineWidth = 5;
    for (let i = 0; i < colors.length; i += 1) {
      ctx.strokeStyle = colors[i];
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(cx, cy, 150 - i * 5.4, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 떠다니는 잎·꽃잎·눈송이 — 계절 + 날씨 (Phase 11: 3겹 깊이감 + 앞뒤 흔들림)
  const ambientT = v.ambientTime ?? t;
  const petalTotal = petalCount(season) + (v.festival && (season === 'spring' || season === 'autumn') ? 55 : 0);
  for (let i = 0; i < petalTotal; i += 1) {
    const seed = mulberry32(i * 977 + 13);
    const sx = seed();
    const sy = seed();
    const spin = seed() * TAU;
    const depth = petalDepthFactor(i);
    const speed = (20 + seed() * 26) * depth;
    const x = ((sx * w + Math.sin(ambientT * 0.8 + i) * 22 + ambientT * 9 * depth) % (w + 30)) - 15;
    const y = ((sy * h + ambientT * speed) % (h + 30)) - 15;
    const flutter = Math.cos(ambientT * 1.6 + spin);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin + ambientT * 1.3);
    ctx.scale(depth * (0.72 + 0.28 * Math.abs(flutter)), depth);
    ctx.globalAlpha = Math.min(1, 0.42 + 0.46 * depth);
    if (season === 'spring') {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 190, 214, 0.92)' : 'rgba(255, 222, 236, 0.88)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.4, 2.4, 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 118, 44, 0.92)' : 'rgba(222, 170, 44, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-4.8, 0);
      ctx.lineTo(0, -3.8);
      ctx.lineTo(4.8, 0);
      ctx.lineTo(0, 3.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // 눈송이 — 겨울이면 늘 조금, 눈 날씨면 가득
  const snowfall = v.festival && season === 'winter' ? 95 : season === 'winter' || weather === 'snow' ? (weather === 'snow' ? 46 : 16) : 0;
  if (snowfall > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    for (let i = 0; i < snowfall; i += 1) {
      const seed = mulberry32(i * 613 + 31);
      const sx = seed();
      const sy = seed();
      const r = 1.1 + seed() * 1.9;
      const x = ((sx * w + Math.sin(t * 1.1 + i * 0.7) * 14) % (w + 12)) - 6;
      const y = ((sy * h + t * (26 + (i % 5) * 8)) % (h + 12)) - 6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }

  // 여름 불꽃축제 — 주기적으로 터지는 불꽃 (축제일에만)
  if (v.festival && season === 'summer') {
    const colors = ['#ffd166', '#ff6b9d', '#6bcbff', '#95e06c', '#c39bff'];
    for (let b = 0; b < 3; b += 1) {
      const cycle = 2.9;
      const ph = ((t + b * 1.03) % cycle) / cycle;
      if (ph > 0.72) continue;
      const seed = mulberry32(b * 331 + Math.floor((t + b * 1.03) / cycle) * 17 + 5);
      const cx = w * (0.22 + seed() * 0.56);
      const cy = h * (0.14 + seed() * 0.22);
      const col = colors[Math.floor(seed() * colors.length)];
      const fade = 1 - ph / 0.72;
      ctx.strokeStyle = col;
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i += 1) {
        const ang = (i / 26) * TAU + seed() * 0.2;
        const dist = ph * (46 + seed() * 34);
        const gx = cx + Math.cos(ang) * dist;
        const gy = cy + Math.sin(ang) * dist + ph * ph * 26;
        ctx.globalAlpha = fade * (0.45 + seed() * 0.55);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(gx - Math.cos(ang) * 5, gy - Math.sin(ang) * 5);
        ctx.lineTo(gx, gy);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // 여름 맑은 날 햇살 + Phase 11: 여름 낮 물결 반짝임(Sun glint)
  if (season === 'summer' && weather === 'sunny') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createLinearGradient(w * 0.86, 0, w * 0.5, h * 0.66);
    g.addColorStop(0, 'rgba(255, 240, 170, 0.34)');
    g.addColorStop(1, 'rgba(255, 240, 170, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * 0.86, 0);
    ctx.lineTo(w * 1.02, 0);
    ctx.lineTo(w * 0.62, h * 0.66);
    ctx.lineTo(w * 0.4, h * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const glintLevel = summerGlintLevel(season, weather, v.lightingWeights);
  if (glintLevel > 0.02) {
    const glintCount = summerGlintCount(season, weather, v.lightingWeights);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < glintCount; i += 1) {
      const seed = mulberry32(i * 1297 + 71);
      const sx = seed();
      const sy = seed();
      const phase = seed() * TAU;
      const tw = Math.sin(ambientT * 2.6 + phase);
      if (tw < 0.55) continue;
      const k = (tw - 0.55) / 0.45;
      // 섬을 피해 바다 쪽(위쪽 띠·좌우 가장자리)에만 반짝이를 둔다
      const side = i % 3;
      const x = side === 0 ? sx * w : side === 1 ? sx * w * 0.16 : w - sx * w * 0.16;
      const y = side === 0 ? h * (0.03 + sy * 0.17) : h * (0.12 + sy * 0.5);
      const r = 2.2 + k * 3.4;
      ctx.strokeStyle = `rgba(255, 250, 214, ${0.35 + 0.5 * k * glintLevel})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r * 0.7);
      ctx.lineTo(x, y + r * 0.7);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 255, 240, ${0.5 + 0.4 * k * glintLevel})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + k * 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Phase 11 — 저녁·심야·새벽 반딧불이 + 가끔 흐르는 유성(별똥별) (GDD §2-1 · §13-1).
 * `ambientTime` 이 멈춰 있으면(움직임 줄이기) 반딧불이는 제자리에서 빛나기만 하고 유성은 0초라 꺼져 있다.
 */
function drawNightAmbientFx(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  const { width: w, height: h, lightingWeights: W } = v;
  if (w <= 0 || h <= 0) return;
  const t = v.ambientTime ?? v.time;

  // 유성 — 심야·새벽에만 6.5~10초 주기로 한 번씩 지나간다
  const meteor = meteorState(t, W);
  if (meteor.active) {
    const p = meteor.progress;
    const startX = w * (0.62 + (meteor.cycle % 3) * 0.03);
    const startY = h * 0.05;
    const dx = -w * 0.5;
    const dy = h * 0.24;
    const headX = startX + dx * p;
    const headY = startY + dy * p;
    const tailX = headX - dx * 0.16;
    const tailY = headY - dy * 0.16;
    const alpha = Math.sin(Math.PI * Math.min(1, p)) * 0.9;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(headX, headY, tailX, tailY);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.35, `rgba(190, 220, 255, ${alpha * 0.75})`);
    g.addColorStop(1, 'rgba(190, 220, 255, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(headX, headY);
    ctx.lineTo(tailX, tailY);
    ctx.stroke();
    const hg = ctx.createRadialGradient(headX, headY, 0, headX, headY, 9);
    hg.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    hg.addColorStop(0.4, `rgba(200, 225, 255, ${alpha * 0.5})`);
    hg.addColorStop(1, 'rgba(200, 225, 255, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(headX, headY, 9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 반딧불이 — 저녁 0.3 · 심야 1 · 새벽 0.55 세기에 따라 개수가 늘고 천천히 떠다닌다
  const level = fireflyLevel(W);
  if (level <= 0.02) return;
  const count = fireflyCount(W);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i += 1) {
    const seed = mulberry32(i * 733 + 19);
    const u = seed();
    const vv = seed();
    const phase = seed() * TAU;
    const speed = 0.35 + seed() * 0.5;
    const bx = w * (0.12 + u * 0.76) + Math.sin(t * speed + phase) * 20;
    const by = h * (0.24 + vv * 0.56) + Math.cos(t * speed * 0.8 + phase * 1.3) * 14;
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * (1.1 + speed) + phase));
    const a = level * pulse * 0.62;
    const r = 5.5 + pulse * 3.5;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    g.addColorStop(0, `rgba(235, 255, 170, ${a})`);
    g.addColorStop(0.35, `rgba(190, 240, 120, ${a * 0.5})`);
    g.addColorStop(1, 'rgba(170, 230, 100, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(250, 255, 205, ${Math.min(1, a * 1.15)})`;
    ctx.beginPath();
    ctx.arc(bx, by, 1.0 + pulse * 0.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Phase 9 — 특별 손님 왕관(미식가) · 카메라(인플루언서) 배지 — 조명 위에 또렷하게 */
function drawSpecialBadges(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState) {
  const { width: w, height: h, dpr } = v;
  const halfW = w / 2 / v.zoom + 60;
  const halfH = h / 2 / v.zoom + 80;
  for (const g of v.simGuests) {
    if (!g.special || g.phase === 'stay') continue;
    const pos = guestDisplay.get(g.id) ?? guestVisualPos(g, v.extraMinutes, S);
    const p = iso(pos.x, pos.y);
    if (Math.abs(p.x - v.camX) > halfW || Math.abs(p.y - v.camY) > halfH) continue;
    const sx = w / 2 + (p.x - v.camX) * v.zoom;
    const sy = h / 2 + h * 0.02 + (p.y - v.camY) * v.zoom - 40 * v.zoom;
    const bob = Math.sin(v.time * 3.4 + g.id) * 1.6;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(sx, sy + bob);
    const r = 9.5;
    if (g.special === 'critic') {
      // 미식가 — 황금 왕관
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#c98a08';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = 'rgba(255, 248, 224, 0.95)';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.moveTo(-6, 3.6);
      ctx.lineTo(-6.6, -3.2);
      ctx.lineTo(-2.8, -0.6);
      ctx.lineTo(0, -5);
      ctx.lineTo(2.8, -0.6);
      ctx.lineTo(6.6, -3.2);
      ctx.lineTo(6, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e63e77';
      ctx.beginPath();
      ctx.arc(0, 1.2, 1.2, 0, TAU);
      ctx.fill();
    } else {
      // 인플루언서 — 카메라 + 반짝임
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = 'rgba(243, 233, 255, 0.96)';
      ctx.fill();
      ctx.strokeStyle = '#7c4fd6';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      rrPath(ctx, -5.6, -3.4, 11.2, 8, 2);
      ctx.fillStyle = '#7c4fd6';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0.6, 2.5, 0, TAU);
      ctx.fillStyle = '#fff6ff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0.6, 1.2, 0, TAU);
      ctx.fillStyle = '#7c4fd6';
      ctx.fill();
      // 반짝임 별
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(7.8, -8.2);
      ctx.lineTo(8.9, -6);
      ctx.lineTo(11.2, -5.2);
      ctx.lineTo(8.9, -4.4);
      ctx.lineTo(7.8, -2);
      ctx.lineTo(6.7, -4.4);
      ctx.lineTo(4.4, -5.2);
      ctx.lineTo(6.7, -6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * 주문 접수 → 조리 진행 표시 — 창구에서 기다리는 손님 머리 위에 단계 아이콘과 진행 바.
 * 첫 1게임분은 주문 접수(🧾), 나머지는 조리(🍳)이며 바가 차면 수령한다.
 */
function drawCookingPills(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState) {
  const { width: w, height: h, dpr } = v;
  for (const g of v.simGuests) {
    if (g.phase !== 'inside') continue;
    const total = Math.max(1, g.serviceTotal ?? g.timer);
    const elapsed = Math.min(total, Math.max(0, total - g.timer + v.extraMinutes));
    const ordering = elapsed < 1;
    const pos = guestDisplay.get(g.id) ?? guestVisualPos(g, v.extraMinutes, S);
    const p = iso(pos.x, pos.y);
    const sx = w / 2 + (p.x - v.camX) * v.zoom;
    const sy = h / 2 + h * 0.02 + (p.y - v.camY) * v.zoom - 46 * v.zoom;
    if (sx < -40 || sx > w + 40 || sy < -30 || sy > h + 30) continue;
    const bob = ordering ? 0 : Math.sin(v.time * 7 + g.id * 1.7) * 1.4; // 조리 중 들썩이는 모션
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(sx, sy + bob);
    // 알약 배경
    ctx.fillStyle = 'rgba(255, 251, 240, 0.96)';
    ctx.strokeStyle = ordering ? '#c9a86a' : '#e08a3c';
    ctx.lineWidth = 1.2;
    rrPath(ctx, -17, -11, 34, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ordering ? '🧾' : '🍳', -8, -1);
    // 진행 바
    const k = Math.min(1, elapsed / total);
    ctx.fillStyle = 'rgba(120, 90, 60, 0.22)';
    rrPath(ctx, 0, -3.5, 13, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = ordering ? '#c9a86a' : '#f08c2e';
    if (k > 0.04) {
      rrPath(ctx, 0, -3.5, Math.max(3, 13 * k), 5, 2.5);
      ctx.fill();
    }
    // 조리 김 — 위로 솔솔
    if (!ordering) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i += 1) {
        const ph = (v.time * 0.9 + i * 0.5 + g.id * 0.13) % 1;
        const x = -11 + i * 6;
        ctx.globalAlpha = (1 - ph) * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, -12 - ph * 7);
        ctx.quadraticCurveTo(x + 2.4, -15 - ph * 7, x, -18 - ph * 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}

/** Phase 9 — 터치 이벤트 (조개 · 낚시 · 황금 갈매기 · 표류 상자) — 반짝이는 금빛 고리와 아이콘 */
function drawTouchEvents(ctx: CanvasRenderingContext2D, _S: SceneData, v: IslandViewState) {
  const { width: w, height: h, dpr } = v;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(w / 2, h / 2 + h * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);
  const now = v.minute + v.extraMinutes;
  for (const e of v.touchEvents) {
    const remaining = e.expiresMinute - now;
    if (remaining <= 0) continue;
    const p = iso(e.x, e.y);
    const fade = Math.max(0, Math.min(1, remaining / 12));
    const pulse = 0.5 + 0.5 * Math.sin(v.time * 4.2 + e.id * 1.7);
    const cx = p.x;
    const cy = p.y - 10 - pulse * 2.4;
    ctx.save();
    ctx.globalAlpha = fade;
    // 반짝이는 금빛 고리
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22 + pulse * 5);
    grad.addColorStop(0, 'rgba(255, 236, 150, 0.75)');
    grad.addColorStop(0.55, 'rgba(255, 210, 80, 0.28)');
    grad.addColorStop(1, 'rgba(255, 210, 80, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 22 + pulse * 5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.65 + 0.3 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 14 + pulse * 2, 0, TAU);
    ctx.stroke();
    ctx.translate(cx, cy);
    if (e.kind === 'shell') {
      ctx.fillStyle = '#ffb8cf';
      ctx.strokeStyle = '#e2668f';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.arc(0, 2, 8, Math.PI * 1.12, Math.PI * 1.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(0, -5.4);
      ctx.moveTo(0, 7);
      ctx.lineTo(-4.4, -3.6);
      ctx.moveTo(0, 7);
      ctx.lineTo(4.4, -3.6);
      ctx.stroke();
    } else if (e.kind === 'fish') {
      ctx.fillStyle = '#6ec1ff';
      ctx.strokeStyle = '#2c7fc4';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(-1, 0, 8, 4.8, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(6.4, 0);
      ctx.lineTo(11, -4.4);
      ctx.lineTo(11, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1c3f66';
      ctx.beginPath();
      ctx.arc(-4.4, -1, 1.1, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'gull') {
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#c98a08';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.quadraticCurveTo(-5, -7.5, 0, -0.8);
      ctx.quadraticCurveTo(5, -7.5, 11, -2);
      ctx.quadraticCurveTo(5, -1.2, 0, 3.2);
      ctx.quadraticCurveTo(-5, -1.2, -11, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8a1f';
      ctx.beginPath();
      ctx.moveTo(0, -0.8);
      ctx.lineTo(2.4, -4.6);
      ctx.lineTo(-2.4, -4.6);
      ctx.closePath();
      ctx.fill();
    } else {
      rrPath(ctx, -8, -5.6, 16, 12, 2.4);
      ctx.fillStyle = '#c9925a';
      ctx.fill();
      ctx.strokeStyle = '#8a5a2a';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, -1.4);
      ctx.lineTo(8, -1.4);
      ctx.moveTo(0, -5.6);
      ctx.lineTo(0, 6.4);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawLighting(ctx: CanvasRenderingContext2D, S: SceneData, v: IslandViewState) {
  const { width: w, height: h, lightingWeights: W, dpr } = v;
  const t = v.time;

  // 시간대 오버레이 — 가중치가 있는 시간대만 그린다 (전환 중에는 둘이 섞인다)
  for (const band of LIGHTING_BANDS) {
    const wt = W[band] ?? 0;
    if (wt <= 0.001) continue;
    const look = BAND_LOOKS[band];

    if (look.tint) {
      // 곱하기 합성 — 섬과 바다에 그 시간대의 빛을 입힌다 (밴드별 1회 구운 텍스처 + globalAlpha=wt)
      const tint = look.tint;
      const tex = lightTex(`tint:${band}`, w, h, dpr, (g, ww, hh) => {
        const lg = g.createLinearGradient(ww * 0.15, 0, ww * 0.4, hh);
        lg.addColorStop(0, `rgba(${tint.top}, ${tint.alpha})`);
        lg.addColorStop(0.46, `rgba(${tint.mid}, ${tint.alpha})`);
        lg.addColorStop(1, `rgba(${tint.bottom}, ${tint.alpha})`);
        g.fillStyle = lg;
        g.fillRect(0, 0, ww, hh);
      });
      if (tex) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = wt;
        ctx.drawImage(tex as CanvasImageSource, 0, 0, w, h);
        ctx.restore();
      } else {
        const k = wt * look.tint.alpha;
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        const g = ctx.createLinearGradient(w * 0.15, 0, w * 0.4, h);
        g.addColorStop(0, `rgba(${look.tint.top}, ${k})`);
        g.addColorStop(0.46, `rgba(${look.tint.mid}, ${k})`);
        g.addColorStop(1, `rgba(${look.tint.bottom}, ${k})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    if (look.glow || look.galaxy > 0.002) {
      // 하늘 빛 글로우 + 은하수 — 둘 다 스크린 합성이라 밴드별로 한 장에 합쳐 한 번만 블렌드한다
      const glow = look.glow;
      const gal = look.galaxy;
      const gtex = lightTex(`screen:${band}`, w, h, dpr, (g, ww, hh) => {
        if (glow) {
          const hg = g.createLinearGradient(0, 0, 0, hh * 0.6);
          hg.addColorStop(0, `rgba(${glow.top}, ${glow.alpha})`);
          hg.addColorStop(0.45, `rgba(${glow.mid}, ${glow.alpha * 0.5})`);
          hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          g.fillStyle = hg;
          g.fillRect(0, 0, ww, hh * 0.6);
        }
        if (gal > 0.002) {
          const gg = g.createLinearGradient(0, 0, ww, hh * 0.7);
          gg.addColorStop(0, 'rgba(0, 0, 0, 0)');
          gg.addColorStop(0.35, `rgba(176, 156, 255, ${0.16 * gal})`);
          gg.addColorStop(0.55, `rgba(140, 170, 255, ${0.22 * gal})`);
          gg.addColorStop(0.75, `rgba(176, 156, 255, ${0.12 * gal})`);
          gg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          g.fillStyle = gg;
          g.beginPath();
          g.moveTo(0, hh * 0.05);
          g.lineTo(ww, hh * 0.35);
          g.lineTo(ww, hh * 0.62);
          g.lineTo(0, hh * 0.28);
          g.closePath();
          g.fill();
        }
      });
      if (gtex) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = wt;
        ctx.drawImage(gtex as CanvasImageSource, 0, 0, w, h);
        ctx.restore();
      } else {
        if (look.glow) {
          const k = wt * look.glow.alpha;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const hg = ctx.createLinearGradient(0, 0, 0, h * 0.6);
          hg.addColorStop(0, `rgba(${look.glow.top}, ${k})`);
          hg.addColorStop(0.45, `rgba(${look.glow.mid}, ${k * 0.5})`);
          hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = hg;
          ctx.fillRect(0, 0, w, h * 0.6);
          ctx.restore();
        }
        if (wt * look.galaxy > 0.002) drawNightSky(ctx, w, h, t, 0, wt * look.galaxy, dpr);
      }
    }

    if (look.dusk || look.vignette) {
      // 어스름 덧칠 + 비네트 — 둘 다 어두운 source-over 층이라 한 장에 합쳐 한 번만 얹는다
      const dusk = look.dusk;
      const vig = look.vignette;
      const dtex = lightTex(`dark:${band}`, w, h, dpr, (g, ww, hh) => {
        if (dusk) {
          g.fillStyle = `rgba(${dusk.color}, ${dusk.alpha})`;
          g.fillRect(0, 0, ww, hh);
        }
        if (vig) {
          const vg = g.createRadialGradient(ww / 2, hh * 0.5, Math.min(ww, hh) * 0.38, ww / 2, hh * 0.5, Math.max(ww, hh) * 0.72);
          vg.addColorStop(0, `rgba(${vig.color}, 0)`);
          vg.addColorStop(1, `rgba(${vig.color}, ${vig.alpha})`);
          g.fillStyle = vg;
          g.fillRect(0, 0, ww, hh);
        }
      });
      if (dtex) {
        ctx.save();
        ctx.globalAlpha = wt;
        ctx.drawImage(dtex as CanvasImageSource, 0, 0, w, h);
        ctx.restore();
      } else {
        if (look.dusk) {
          ctx.fillStyle = `rgba(${look.dusk.color}, ${wt * look.dusk.alpha})`;
          ctx.fillRect(0, 0, w, h);
        }
        if (look.vignette) {
          const vg = ctx.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.38, w / 2, h * 0.5, Math.max(w, h) * 0.72);
          vg.addColorStop(0, `rgba(${look.vignette.color}, 0)`);
          vg.addColorStop(1, `rgba(${look.vignette.color}, ${wt * look.vignette.alpha})`);
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, w, h);
        }
      }
    }

    const stars = wt * look.stars;
    if (stars > 0.002) drawNightSky(ctx, w, h, t, stars, 0, dpr);
  }

  // 달빛 — 시간대 가중치를 합쳐 한 번만 그린다 (심야→새벽 크로스페이드에 위치·밝기가 함께 잦아든다)
  let moonPower = 0;
  for (const band of LIGHTING_BANDS) moonPower += (W[band] ?? 0) * BAND_LOOKS[band].moon;
  if (moonPower > 0.002) drawMoon(ctx, w, h, t, moonPower, W.dawn ?? 0);

  // 불빛 세기 — 시간대 가중치 × 그 시간대의 점등 정도
  let lightsPower = 0;
  for (const band of LIGHTING_BANDS) lightsPower += (W[band] ?? 0) * BAND_LOOKS[band].lights;

  // 따뜻한 방사형 글로우 (더하기 합성) — Phase 11: 창문·모닥불·가로등·등대가 천천히 호흡한다
  if (lightsPower > 0.001) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const oy = h / 2 + h * 0.02;
    const breathT = v.ambientTime ?? t;
    for (const L of S.lights) {
      const breath = glowBreath(breathT, L.x * 0.05 + L.y * 0.03);
      const fl = L.flicker ? 0.86 + 0.14 * Math.sin(t * 9.2) * Math.sin(t * 5.1 + 0.7) : 1;
      const base = L.dayAlpha ?? 0;
      const a = (base + (L.alpha - base) * lightsPower) * (L.flicker ? fl : breath);
      if (a <= 0.004) continue;
      const sx = w / 2 + (L.x - v.camX) * v.zoom;
      const sy = oy + (L.y - v.camY) * v.zoom;
      const r = L.r * v.zoom * (L.flicker ? fl : breath) * (0.94 + 0.06 * Math.sin(breathT * 1.7 + L.x * 0.05));
      if (r <= 0.5) continue;
      // 2027-01-02 — 색 하나당 한 번 구운 방사형 스프라이트를 스케일·globalAlpha 로 얹는다
      const sprite = glowSprite(L.color);
      if (sprite) {
        ctx.globalAlpha = a;
        ctx.drawImage(sprite as CanvasImageSource, sx - r, sy - r, r * 2, r * 2);
        continue;
      }
      ctx.globalAlpha = 1;
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      grad.addColorStop(0, `rgba(${L.color}, ${a})`);
      grad.addColorStop(0.35, `rgba(${L.color}, ${a * 0.5})`);
      grad.addColorStop(0.7, `rgba(${L.color}, ${a * 0.18})`);
      grad.addColorStop(1, `rgba(${L.color}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* ---------- Phase 6 — 반응 말풍선 · 코인 팝업 ---------- */

const REACTION_LOOK: Record<ReviewMood, { bubble: string; border: string; face: string; ink: string }> = {
  love: { bubble: '#fff0f5', border: '#ff6f9c', face: '#ffd0de', ink: '#e63e77' },
  ok: { bubble: '#f4f7fa', border: '#93a7ba', face: '#e3ebf2', ink: '#5a6f83' },
  bad: { bubble: '#fff2ec', border: '#e2663c', face: '#ffdccb', ink: '#c7481f' },
};

/** 반응 말풍선 — 😍 하트 눈 · 😐 점 눈 · 😤 > < 눈 (이모지 폰트 없이도 또렷하게 벡터로 그린다) */
function drawReactionBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mood: ReviewMood,
  scale: number,
  alpha: number,
) {
  const look = REACTION_LOOK[mood];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // 꼬리
  ctx.fillStyle = look.border;
  ctx.beginPath();
  ctx.moveTo(-4.5, 8);
  ctx.lineTo(0, 15.5);
  ctx.lineTo(5.5, 8);
  ctx.closePath();
  ctx.fill();

  // 말풍선 몸통
  rrPath(ctx, -15, -14, 30, 24, 10);
  ctx.fillStyle = look.border;
  ctx.fill();
  rrPath(ctx, -13, -12, 26, 20, 8);
  ctx.fillStyle = look.bubble;
  ctx.fill();

  // 얼굴
  ctx.fillStyle = look.face;
  ctx.beginPath();
  ctx.arc(0, -2, 9, 0, TAU);
  ctx.fill();

  ctx.fillStyle = look.ink;
  ctx.strokeStyle = look.ink;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';

  if (mood === 'love') {
    const heart = (hx: number, hy: number) => {
      ctx.beginPath();
      ctx.moveTo(hx, hy + 2.6);
      ctx.bezierCurveTo(hx - 3.4, hy - 0.4, hx - 1.8, hy - 2.8, hx, hy - 1.0);
      ctx.bezierCurveTo(hx + 1.8, hy - 2.8, hx + 3.4, hy - 0.4, hx, hy + 2.6);
      ctx.closePath();
      ctx.fill();
    };
    heart(-4.2, -3.2);
    heart(4.2, -3.2);
    ctx.beginPath();
    ctx.arc(0, 1.2, 3.6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (mood === 'ok') {
    ctx.beginPath();
    ctx.arc(-3.6, -3.4, 1.2, 0, TAU);
    ctx.arc(3.6, -3.4, 1.2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3.2, 2.6);
    ctx.lineTo(3.2, 2.6);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-5.4, -5.5);
    ctx.lineTo(-2.6, -3.4);
    ctx.lineTo(-5.4, -1.3);
    ctx.moveTo(5.4, -5.5);
    ctx.lineTo(2.6, -3.4);
    ctx.lineTo(5.4, -1.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 5.2, 3.6, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    // 짜증 김
    ctx.fillStyle = '#ffd0b8';
    ctx.beginPath();
    ctx.arc(11.5, -10.5, 2.2, 0, TAU);
    ctx.arc(14.6, -14.5, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 코인 팝업 — `+25G` 가 위로 떠오르며 사라진다.
 * 2027-01-02 추가 요청 — 금광석·텃밭 채소·낚시 물고기 저장고 납품도 **공통 코인 아이콘(drawResourceGlyph('coin')) + `+N`**
 * 한 세트가 깔끔하게 떠올랐다 페이드된다 (흩날리는 다중 코인 drawRisingCoins 는 되살리지 않는다).
 */
function drawCoinPopup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  k: number,
  alpha: number,
  color = '#f08a12',
  icon?: 'coin',
) {
  const rise = k * 16;
  const scale = k < 0.18 ? 0.78 + 0.34 * (k / 0.18) : 1.07 - 0.07 * Math.min(1, (k - 0.18) / 0.22);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x + 28, y - rise);
  ctx.scale(scale, scale);
  ctx.font = '800 14px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const iconSize = 16;
  const gap = 3;
  const textWidth = ctx.measureText(text).width;
  const total = (icon ? iconSize + gap : 0) + textWidth;
  const startX = -total / 2;
  if (icon === 'coin') {
    // 공통 코인 아이콘 — 흰 테두리 위에 또렷하게
    drawResourceGlyph(ctx, 'coin', startX + iconSize / 2, 0.5, iconSize);
  }
  const tx = startX + (icon ? iconSize + gap : 0) + textWidth / 2;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 252, 235, 0.96)';
  ctx.strokeText(text, tx, 0);
  ctx.fillStyle = color;
  ctx.fillText(text, tx, 0);
  ctx.restore();
}

/** 반응 말풍선 · 코인 팝업 — 조명 오버레이 위에 또렷하게 그린다 */
function drawSimFx(ctx: CanvasRenderingContext2D, v: IslandViewState) {
  const { width: w, height: h, dpr } = v;
  const halfW = w / 2 / v.zoom;
  const halfH = h / 2 / v.zoom;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(w / 2, h / 2 + h * 0.02);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-v.camX, -v.camY);
  for (const fx of v.simFx) {
    // 2027-01-03 (v2.1.119) — 관광객 리뷰/만족 반응 말풍선(comment · bubble)은 배속과 무관한 현실 시간 1.0초만 보여 준다
    const reviewBubble = (fx.kind === 'comment' || fx.kind === 'bubble') && fx.bornMs !== undefined;
    const age = reviewBubble
      ? ((Date.now() - (fx.bornMs as number)) / 1000) * (fx.kind === 'comment' ? 1 : 1)
      : v.minute + v.extraMinutes - fx.born;
    const ttl = reviewBubble ? 1.0 : fx.ttl;
    if (age < 0 || age >= ttl) continue;
    const p = iso(fx.gx, fx.gy);
    if (Math.abs(p.x - v.camX) > halfW + 60 || Math.abs(p.y - v.camY) > halfH + 80) continue;
    const k = Math.max(0, Math.min(1, age / ttl));
    if (fx.kind === 'bubble') {
      const mood: ReviewMood = fx.text === 'love' ? 'love' : fx.text === 'bad' ? 'bad' : 'ok';
      const pop = Math.min(1, age * 7);
      const scale = 0.55 + 0.45 * (1 - Math.pow(1 - pop, 3));
      const alpha = k > 0.78 ? Math.max(0, (1 - k) / 0.22) : 1;
      drawReactionBubble(ctx, p.x, p.y - 40 - k * 4, mood, scale, alpha);
    } else if (fx.kind === 'comment') {
      // Phase 13 — 작고 깔끔한 컴팩트 한줄평 pill (10점 만족도 + 랜덤 멘트 + 매력도 ↑↓), 부드러운 페이드아웃
      const text = v.fxLabel ? v.fxLabel(fx.text) : fx.text;
      const pop = Math.min(1, age * 6);
      const scale = 0.72 + 0.28 * (1 - Math.pow(1 - pop, 3));
      const alpha = k > 0.72 ? Math.max(0, (1 - k) / 0.28) : 1;
      drawCommentBubble(ctx, p.x, p.y - 38 - k * 9, text, fx.sat ?? 0, fx.appealDir ?? 'same', scale, alpha);
    } else {
      const alpha = k > 0.62 ? Math.max(0, (1 - k) / 0.38) : 1;
      // 2027-01-02 — 금광석 · 채소 · 물고기 납품은 모두 코인으로 통일:
      // 흩날리는 코인 여러 개 없이 깔끔한 `+숫자` 텍스트 하나만 띄운다.
      const coinPop = fx.res === 'gold' || fx.res === 'veggie' || fx.res === 'fish';
      const popColor = coinPop ? '#e08a12' : fx.res ? RESOURCE_INFO[fx.res].color : undefined;
      if (fx.res === 'iron') drawIronOreIcon(ctx, p.x + 12, p.y - 28 - k * 18, 15);
      // 금광석 · 채소 · 물고기 납품은 모두 [공통 코인 아이콘] + +N 한 세트로 통일
      drawCoinPopup(ctx, p.x, p.y - 28, fx.text, k, alpha, popColor, coinPop ? 'coin' : undefined);
    }
  }
  ctx.restore();
}

/** Phase 13 — 컴팩트 한줄평 말풍선: `와 존맛! 8/10 ↑` — 작은 폰트 · 작은 pill · 꼬리 */
function drawCommentBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  sat: number,
  dir: 'up' | 'down' | 'same',
  scale: number,
  alpha: number,
) {
  const happy = sat >= 6;
  const border = happy ? '#ff7aa8' : '#e2663c';
  const bg = happy ? 'rgba(255, 246, 250, 0.96)' : 'rgba(255, 243, 236, 0.96)';
  const ink = happy ? '#5a2440' : '#6b2c14';
  const arrow = dir === 'up' ? '↑' : dir === 'down' ? '↓' : '';
  const arrowColor = dir === 'up' ? '#2f9a62' : '#c7481f';
  const full = sat > 0 ? `${text} ${sat}/10${arrow ? ` ${arrow}` : ''}` : text;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.font = '700 9px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const textW = ctx.measureText(full).width;
  const w = Math.max(34, Math.min(150, textW + 14));
  const h = 16;
  // 꼬리
  ctx.fillStyle = border;
  ctx.beginPath();
  ctx.moveTo(-4, h / 2 - 1);
  ctx.lineTo(0, h / 2 + 6);
  ctx.lineTo(5, h / 2 - 1);
  ctx.closePath();
  ctx.fill();
  // pill
  rrPath(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fillStyle = border;
  ctx.fill();
  rrPath(ctx, -w / 2 + 1.4, -h / 2 + 1.4, w - 2.8, h - 2.8, 6.6);
  ctx.fillStyle = bg;
  ctx.fill();
  // 텍스트 (말풍선 안에 꽉 차게 — 넘치면 축소)
  ctx.fillStyle = ink;
  ctx.fillText(full, -w / 2 + 7, 0.5, w - 14);
  if (arrow) {
    // 화살표 색 포인트는 별도 강조 없이도 배경과 대비되도록 밑줄 점으로 표시
    ctx.fillStyle = arrowColor;
    ctx.beginPath();
    ctx.arc(-w / 2 + 3.4, 0, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
