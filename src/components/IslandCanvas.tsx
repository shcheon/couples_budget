import { useEffect, useRef } from 'react';
import { demolishBubbleRect, drawResourceGlyph, ghostActionAnchor, renderIsland, walkDisplaySnapshot, workerIdleHeadOffset, type GhostPreview } from '../lib/island/render';
import { TILE_W, TILE_H, clamp, gridFromWorld, iso as isoPoint, setGridSize } from '../lib/island/iso';
import {
  dockAnchors,
  hitTest,
  hitTouchEvent,
  hitTrash,
  shopWindowWorld,
  type Pt,
} from '../lib/island/layout';
import { ferryVisualPosition, GUEST_TILES_PER_GAME_MINUTE } from '../lib/island/ferry';
import { isShopKind } from '../lib/island/shopOps';
import { CARRY_SPEED_MULT, GATHER_MINUTES, WORKER_SPEED, workerDisplayPos } from '../lib/island/gather';
import { workerBodyBob, workerSeed, lookTargetFor, gatherSwing, campfireLookTarget, deliveryLookTarget } from '../lib/island/motion';
import { GAME_MINUTES_PER_REAL_SECOND } from '../lib/island/clock';
import { HOME_SIZE, homeLand } from '../lib/island/fog';
import { MAINLAND_MIN_GRID, MAINLAND_X0, MAINLAND_X1, hasMainland, mainlandTop } from '../lib/island/mainland';
import { LIGHTING_BANDS } from '../lib/island/lighting';
import { fireflyCount, meteorState, petalCount, summerGlintCount } from '../lib/island/ambientFx';
import type {
  ArchipelagoState,
  Building,
  GameSpeed,
  GatherWorker,
  IslandBoat,
  MainlandTourist,
  FerryState,
  IslandFx,
  IslandGrid,
  IslandGuest,
  Lighting,
  ResourceKind6,
  ResourceNode,
  Season,
  TouchEventItem,
  TrashItem,
  WeatherKind,
} from '../lib/island/types';

/**
 * 봉봉 아일랜드 — 섬 캔버스 (Phase 2 · 3 · 5 · 6 · 7).
 *
 * Phase 7 — Canvas 가 `state.island` · `state.buildings` · `state.nodes` 에서 실시간으로
 * 섬을 그린다. 드래그·핀치·휠 줌 카메라 위에 다음 조작을 얹는다:
 *  - 건설 모드: 손가락·마우스가 가리키는 타일에 고스트(초록=가능 · 빨강=불가)를
 *    띄우고, 짧게 탭하면 확정(`onTileTap`)
 *  - 일반 모드: 카페 탭 → 가게 관리 시트, 배치된 항목 탭 → 선택(위에 철거 아이콘),
 *    자원 노드 탭 → 채취 패널(일꾼 지정)
 *  - 편집 모드: 모든 건물·소품(카페 포함)을 탭해 선택
 *  - 건설·철거 직후 바운스 + 망치질·먼지 파편 연출 (`buildFx`)
 */

type LightingWeights = Record<Lighting, number>;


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
  ctx.beginPath(); ctx.arc(15.6, 11.6, 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** 자원 아이콘 한 칸 — 공통 자원 그림(나무·돌·철광석·금광석=코인) 또는 이모지 글자 */
function drawResourceIcon(ctx: CanvasRenderingContext2D, icon: string, x: number, y: number, size: number) {
  if (icon === 'iron-ore') { drawIronOreIcon(ctx, x, y, size); return; }
  if (icon === 'wood' || icon === 'stone' || icon === 'iron' || icon === 'gold' || icon === 'veggie' || icon === 'fish') {
    drawResourceGlyph(ctx, icon, x, y, size);
    return;
  }
  ctx.font = `${size}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(icon, x, y);
}

/**
 * 모닥불 탭 판정 — 실제로 그려진 범위(돌 둘레 타원 + 불꽃) 안을 눌렀을 때만 잡힌다.
 * 예전처럼 타일 위로 44px 를 훑으면 모닥불 근처 땅·둘레에 앉은 일꾼을 눌러도
 * 모닥불이 열려서, 모닥불 자체를 눌렀을 때만 클릭되게 그림 크기에 맞춘다
 * (render.ts drawCampfire: 돌 둘레 반경 x 21+돌 6, 불꽃 높이 약 17).
 */
function campfireAtPoint(buildings: Building[], wx: number, wy: number): Building | undefined {
  for (const b of buildings) {
    if (b.kind !== 'campfire') continue;
    const c = isoPoint(b.x + b.w / 2, b.y + b.h / 2);
    const dx = wx - c.x;
    const ground = (dx / 27) ** 2 + ((wy - (c.y + 1)) / 13) ** 2 <= 1;
    const flame = (dx / 11) ** 2 + ((wy - (c.y - 8)) / 11) ** 2 <= 1;
    if (ground || flame) return b;
  }
  return undefined;
}

function singleBand(band: Lighting): LightingWeights {
  const weights = {} as LightingWeights;
  for (const b of LIGHTING_BANDS) weights[b] = b === band ? 1 : 0;
  return weights;
}

export interface CanvasTool {
  type: 'place' | 'move' | 'land' | 'landDelete' | 'beach' | 'beachDelete';
  kind: string;
  w: number;
  h: number;
  /** 2027-01-03 (v2.1.120) — 해수욕장 가로(4×2) ↔ 세로(2×4) 회전 방향 */
  rotated?: boolean;
  buildingId?: string;
}

export interface CanvasUpgradeFxProp {
  id: number;
  /** 강화 종류 이모지 (🎒 채취량 · 🏃 인부 속도 · 자원별 채취 강화 이모지) */
  icon: string;
}

export interface CanvasOrderFxProp {
  id: number;
  workerId: string;
  /** 캐러 가는 자원 이미지 (이모지) */
  icon: string;
}

export interface CanvasBuildFxProp {
  id: number;
  buildingId: string;
  mode?: 'build' | 'demolish';
  building?: Building;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 2027-01-01 — 탭해 고정한 고스트 위에 붙는 [✓ 확정] [✕ 취소] 버튼의 화면 좌표 (px) */
export interface CanvasGhostUi {
  x: number;
  y: number;
  valid: boolean;
}

/** 2027-01-01 — 탭한 자원 노드 위에 붙는 잔여량 미니 팝업의 화면 좌표 (px) */
export interface CanvasNodeUi {
  x: number;
  y: number;
  nodeId: string;
}

interface IslandCanvasProps {
  lighting: Lighting;
  signLabel: string;
  ariaLabel: string;
  /** Phase 8 — 가게(5종) 탭 → 그 가게 관리 시트 */
  onShopTap?: (id: string) => void;
  /** 마케팅 사무실 탭 → 마케팅 사무실 트레이 */
  onMarketingTap?: (id: string) => void;
  minute: number;
  speed: GameSpeed;
  paused: boolean;
  simGuests: IslandGuest[];
  simBoats: IslandBoat[];
  simFx: IslandFx[];
  /** 2027-01-02 — 본토 관광객 · 여객선 시간표 */
  simTourists?: MainlandTourist[];
  simFerry?: FerryState | null;
  cafeBusy: boolean;
  // Phase 7
  island: IslandGrid;
  buildings: Building[];
  nodes: ResourceNode[];
  /** 절대 게임 일차 — 노드 재생 그림 판정 */
  rasterDay: number;
  labels: Record<string, string>;
  editMode: boolean;
  tool: CanvasTool | null;
  selectedId: string | null;
  buildFx: CanvasBuildFxProp | null;
  /** 인력 강화 직후 — 모든 일꾼 머리 위 이모지 말풍선 + 황금 기운 오라 */
  upgradeFx?: CanvasUpgradeFxProp | null;
  /** 자원 지시 직후 — 그 일꾼 머리 위 자원 이미지 말풍선이 잠깐 떴다 사라진다 */
  orderFx?: CanvasOrderFxProp | null;
  checkPlace: (x: number, y: number) => boolean;
  onTileTap: (x: number, y: number) => void;
  /** 2027-01-01 — 탭해 고정한 미리보기 위치 (있으면 그 자리에 고스트를 고정하고 버튼 좌표를 알린다) */
  ghostPin?: { x: number; y: number } | null;
  /** 고스트 위 [✓ 확정] [✕ 취소] 버튼 앵커 (없으면 null) */
  onGhostUi?: (ui: CanvasGhostUi | null) => void;
  /** 탭한 자원 노드 위 잔여량 미니 팝업 앵커 (없으면 null) */
  onNodeUi?: (ui: CanvasNodeUi | null) => void;
  onBuildingTap: (id: string) => void;
  onNodeTap: (id: string) => void;
  /** 2027-01-03 (v2.1.119) — 부두 외형 단계 변신 연출(연기 펌 + 반짝이 ~1.2초) */
  dockEvolveFx?: { id: number; born: number; tier: number } | null;
  /** 2027-01-03 (v2.1.119) — 맵 위 관광객 탭 → 미니 정보 팝업(보유 현금 · 현재 만족도) */
  onGuestTap?: (guestId: number, sx: number, sy: number) => void;
  onWorkerTap?: (id: string) => void;
  selectedWorkerId?: string | null;
  /** 2027-01-02 — 자원 탭 일꾼 목록에서 누른 일꾼 위치로 카메라를 옮긴다 */
  focusRequest?: { x: number; y: number; seq: number } | null;
  onWorkerAssign?: (workerId: string, kind: string) => void;
  /** 말풍선 🔥 버튼 — 일꾼을 모닥불로 보낸다 */
  onWorkerCampfire?: (workerId: string) => void;
  /** 일꾼 선택 후 땅바닥 탭 — 그 타일로 이동 명령 */
  onWorkerMoveTo?: (workerId: string, x: number, y: number) => void;
  /** 2027-01-02 — 일꾼 선택 후 자원 노드·텃밭·낚시터 탭 — 팝업 없이 그 대상으로 바로 배정 */
  onWorkerAssignTarget?: (workerId: string, targetId: string) => void;
  onBackgroundTap: () => void;
  // Phase 8 — 쓰레기 · 품절
  trash: TrashItem[];
  soldOutIds: string[];
  soldOutLabel: string;
  /** 2027-01-02 — 나무 부두 업그레이드 레벨 Lv.1~6 (부두 외형 단계 — renderIsland) */
  dockUpgradeLv?: number;
  onTrashTap: (id: string) => void;
  // Phase 9 — 날씨 · 계절 · 30초 터치 이벤트
  weather: WeatherKind;
  season: Season;
  festival?: boolean;
  touchEvents: TouchEventItem[];
  onTouchTap: (id: number) => void;
  // Phase 11 — 반딧불이·유성·꽃잎·물결 반짝임·글로우 호흡 (움직임 줄이기 설정)
  reducedMotion?: boolean;
  /** 2027-01-02 — 설정 '맵 전체 밝히기' — 전장의 안개 레이어를 끈다 */
  revealMap?: boolean;
  // Phase 10 — 19종 가게 창문 불빛 · 펜션 숙박 · 비시즌 휴업 팻말 · 청소 로봇 · 군도 셔틀 · 교통 단계
  busyShopIds: string[];
  stayCounts: Record<string, number>;
  offSeasonIds: string[];
  offSeasonLabel: string;
  robot: { x: number; y: number } | null;
  archipelago: ArchipelagoState | null;
  transportStage: string;
  highlightTiles?: { x: number; y: number }[];
  highlightKind?: 'buy' | 'delete';
  /** 선택한 배치 항목 위 철거 아이콘 표시 여부·확인 단계·라벨 */
  canDemolish?: boolean;
  demolishConfirm?: boolean;
  demolishLabel?: string;
  onDemolishTap?: () => void;
  /** Phase 13 — 일꾼 · 홍보 배지 · 한줄평 번역 */
  workers: GatherWorker[];
  workerSpeed?: number;
  /** 2027-01-01 — 자원 6종별 채취 시간(게임 분) — 게이트 분모가 그 일꾼이 캐는 자원의 강화 레벨을 따른다 */
  workerGatherMinutesByResource?: Partial<Record<ResourceKind6, number>>;
  /** Phase 14 — 자원 노드 시트를 연 노드 id (강조) */
  selectedNodeId?: string | null;
  promotedIds: string[];
  promotedLabel: string;
  fxLabel: (key: string) => string;
  /** 2027-01-02 — 일꾼 이동 명령 클릭 마커 (탭한 좌표에 0.7초 퍼졌다 사라짐) */
  moveMarker?: { x: number; y: number; born: number } | null;
}

const TAP_SLOP = 8;
const TAP_MS = 500;
const ZOOM_MAX = 2.4;
/** 건설 연출 길이 (ms) */
const BUILD_FX_MS = 650;
const DEMOLISH_FX_MS = 1150;

/** 섬 전체가 화면 안에 들어오는 줌 — 섬이 커질수록 작아진다 (48×48이면 약 0.19) */
function fitZoom(cw: number, ch: number, gw: number, gh: number) {
  const fitW = (cw * 0.96) / (((gw + gh) / 2) * TILE_W);
  const fitH = (ch * 0.82) / (((gw + gh) / 2) * TILE_H + 170);
  return Math.min(fitW, fitH);
}

function defaultZoom(cw: number, ch: number, gw: number, gh: number) {
  // 2027-01-03 (v2.1.119) — 처음부터 본섬(기본 섬) 기준으로 큼직하게 확대해서 시작 (최대 줌아웃은 그대로)
  if (hasMainland(gw, gh)) {
    const homeW = HOME_SIZE * TILE_W; // 등각 투영 본섬 가로 폭 (px) — (24+24)×20
    const homeH = HOME_SIZE * TILE_H;
    const z = Math.min((cw * 0.98) / homeW, (ch * 0.56) / homeH);
    return clamp(z, 0.32, 0.72);
  }
  return clamp(fitZoom(cw, ch, Math.min(gw, 30), Math.min(gh, 30)), 0.08, 1.35);
}

/** 2027-01-03 — 80×80 월드 첫 진입 카메라 중심: 본섬(HOME_OFFSET ~ +HOME_SIZE) 한가운데 */
function initialHomeCam(L: { island: IslandGrid; buildings: Building[] }): { x: number; y: number } {
  try {
    const home = homeLand(L);
    const W = L.island.width;
    const H = L.island.height;
    let gx0 = Infinity;
    let gx1 = -Infinity;
    let gy0 = Infinity;
    let gy1 = -Infinity;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (!home.isHome(x, y)) continue;
        if (x < gx0) gx0 = x;
        if (x > gx1) gx1 = x;
        if (y < gy0) gy0 = y;
        if (y > gy1) gy1 = y;
      }
    }
    if (Number.isFinite(gx0)) {
      const cx = (gx0 + gx1 + 1) / 2;
      const cy = (gy0 + gy1 + 1) / 2;
      return { x: (cx - cy) * (TILE_W / 2), y: (cx + cy - W) * (TILE_H / 2) + 4 };
    }
  } catch {
    /* 폴백 — 월드 중앙 */
  }
  return { x: 0, y: 4 };
}

/** 최소 줌 — 2027-01-02 사용자 요청 "맵을 축소하면 본토가 너무 잘려 보여서 이상해 · 축소했을 때 맵의 제일 끝에 배치" /
 *  "맵 사이즈가 너무 커지면 이상하니까":
 *  80×80 월드(전장의 안개)에서는 **홈 뷰** — 남쪽 가장자리에 맞닿은 본토(좌하단)와 본섬(위)이 한 화면에
 *  시원하게 들어오는 프레임을 최대로 축소한 상태로 쓴다. (작은 월드는 종전처럼 내용 맞춤 줌) */
interface WorldBox { minX: number; maxX: number; minY: number; maxY: number }

/** 80×80 월드 최대 줌아웃 배율 — 화면 가로에 월드 1500px 이 들어온다 (390 → 0.26) */
export function homeViewZoom(cw: number): number {
  return clamp(cw / 1500, 0.15, 0.62);
}

/** 80×80 월드 최대 줌아웃 때 카메라 — 본섬(월드 0,0)은 가운데 오른쪽·위에, 남쪽 가장자리 본토는 화면 좌하단에 깔린다 */
function homeViewCam(cw: number, ch: number, z: number): { x: number; y: number } {
  return { x: -(0.153 * cw) / z, y: -(0.038 * ch) / z };
}

/** 실제로 보이는 내용(본섬과 이어진 땅 + 본토 항구도시)의 월드 좌표 경계 (건물 지붕·절벽·물결 여유 포함) */
function contentWorldBounds(L: { island: IslandGrid; buildings: Building[] }): WorldBox {
  const { island } = L;
  const W = island.width;
  const H = island.height;
  let gx0 = Infinity;
  let gx1 = -Infinity;
  let gy0 = Infinity;
  let gy1 = -Infinity;
  try {
    const home = homeLand(L);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (!home.isHome(x, y)) continue;
        if (x < gx0) gx0 = x;
        if (x > gx1) gx1 = x;
        if (y < gy0) gy0 = y;
        if (y > gy1) gy1 = y;
      }
    }
  } catch {
    /* 폴백 — 계산 실패 시 월드 전체 */
  }
  if (!Number.isFinite(gx0)) {
    gx0 = 0;
    gy0 = 0;
    gx1 = Math.max(0, W - 1);
    gy1 = Math.max(0, H - 1);
  }
  // 본토 항구도시(그리기 전용) — 큰 월드(80×80)에만 그린다. 맵 아래 가장자리 끝까지 본토다
  if (W >= MAINLAND_MIN_GRID && H >= MAINLAND_MIN_GRID) {
    gx0 = Math.min(gx0, MAINLAND_X0);
    gx1 = Math.max(gx1, MAINLAND_X1);
    gy1 = Math.max(gy1, H - 1);
    let top = H - 1;
    for (let x = MAINLAND_X0; x <= MAINLAND_X1; x += 1) top = Math.min(top, mainlandTop(x, W, H));
    gy0 = Math.min(gy0, top);
  }
  // 격자 범위의 네 모서리(연속 좌표)를 월드 좌표로 — iso() 와 같은 공식 (섬 한가운데가 원점)
  const toWorld = (gx: number, gy: number) => ({ x: (gx - gy) * (TILE_W / 2), y: (gx + gy - W) * (TILE_H / 2) });
  const pts = [toWorld(gx0, gy0), toWorld(gx1 + 1, gy0), toWorld(gx0, gy1 + 1), toWorld(gx1 + 1, gy1 + 1)];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  // 여유 — 절벽 두께·건물 지붕/간판 높이·둘레 물결
  return {
    minX: Math.min(...xs) - 44,
    maxX: Math.max(...xs) + 44,
    minY: Math.min(...ys) - 76,
    maxY: Math.max(...ys) + 76,
  };
}

/** 내용(본섬+해협+본토)이 화면에 꽉 들어오는 줌 — 상단 HUD·하단 도크에 가리지 않는 영역 기준 */
function contentFitZoom(cw: number, ch: number, box: WorldBox) {
  const padX = 10;
  const fitW = Math.max(1, cw - padX * 2) / Math.max(1, box.maxX - box.minX);
  const usableH = Math.max(140, ch - 96 - 104);
  const fitH = usableH / Math.max(1, box.maxY - box.minY);
  return Math.min(fitW, fitH);
}

/** 최소 줌 — 80×80 월드는 홈 뷰(남쪽 가장자리 본토 좌하단 + 본섬), 작은 월드는 내용 맞춤 줌 */
function zoomMin(cw: number, ch: number, L: { island: IslandGrid; buildings: Building[] }) {
  if (hasMainland(L.island.width, L.island.height)) return homeViewZoom(cw);
  return Math.min(0.55, Math.max(0.1, contentFitZoom(cw, ch, contentWorldBounds(L))));
}

function worldBounds(gw: number, gh: number) {
  const halfX = ((gw + gh) / 2) * (TILE_W / 2) + 130;
  const halfY = ((gw + gh) / 2) * (TILE_H / 2) + 130;
  return { minX: -halfX, maxX: halfX, minY: -halfY - 40, maxY: halfY + 170 };
}

/** 카메라 기준점(화면 가운데) — 렌더러의 translate 와 같은 값 */
function centerY(h: number) {
  return h / 2 + h * 0.02;
}

/** 일꾼 걷기 모션 속도(현실 칸/초) — 자원을 들고 있으면 시뮬레이션과 같이 0.9배로 묵직하다 */
function workerAnimSpeed(wk: GatherWorker, baseSpeed: number | undefined): number {
  return (baseSpeed ?? WORKER_SPEED) * GAME_MINUTES_PER_REAL_SECOND * (wk.carry > 0 && wk.carryKind ? CARRY_SPEED_MULT : 1);
}

interface Cam {
  x: number;
  y: number;
  zoom: number;
}

interface FxRun {
  id: number;
  start: number;
}

interface State {
  cam: Cam;
  camInit: boolean;
  w: number;
  h: number;
  dpr: number;
  lighting: Lighting;
  weights: LightingWeights;
  reduce: boolean;
  time: number;
  /** 날씨 파티클 전용 시간 — 게임이 멈춰도 비·눈은 계속 내린다 */
  weatherTime: number;
  /** Phase 11 — 반딧불이·유성·꽃잎·반짝임 전용 시간 — 움직임 줄이기면 멈춘다 */
  ambientTime: number;
  frames: number;
  lastMeta: string;
  minute: number;
  extra: number;
  /** 화면용 연속 게임 분 — 상태 시계(minute)와 따로 실시간으로 흐른다 (extra = visMinute - minute) */
  visMinute: number;
  speed: GameSpeed;
  paused: boolean;
  /** 캔버스가 들고 있는 고스트 (포인터 이벤트에서 갱신) */
  ghost: GhostPreview | null;
  /** 지금 그려지고 있는 섬 크기 — 바뀌면 카메라를 새 섬에 맞춘다 */
  drawnW: number;
  drawnH: number;
  fxRun: FxRun | null;
  fxDoneId: number;
  lastCafeSig: string;
  /** 말풍선이 붙은 일꾼 id · 등장 시각 — 선택이 바뀌면 팝 애니메이션 재생 */
  bubbleWorkerId: string | null;
  bubbleBorn: number;
  /** 자원 지시 말풍선 연출 — prop id 가 바뀌면 시작 */
  orderFxRun: { id: number; workerId: string; icon: string; born: number } | null;
  /** 이미 재생이 끝난 자원 지시 연출 id — prop 이 남아 있어도 다시 재생하지 않는다 */
  orderFxDoneId: number;
  /** 인력 강화 연출 — prop id 가 바뀌면 시작 */
  upgradeFxRun: { id: number; icon: string; born: number } | null;
  /** 이미 재생이 끝난 인력 강화 연출 id — prop 이 남아 있어도 다시 재생하지 않는다 */
  upgradeFxDoneId: number;
  /** 마지막으로 알린 고스트 버튼 앵커 서명 — 같은 값이면 콜백을 다시 부르지 않는다 */
  lastGhostUi: string;
  lastNodeUi: string;
  /** 마지막으로 처리한 카메라 포커스 요청 번호 */
  focusSeq: number;
}

export default function IslandCanvas(props: IslandCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<State | null>(null);
  const paintRef = useRef<() => void>(() => undefined);
  // 이벤트 핸들러가 항상 최신 props 를 읽도록 — 렌더마다 갱신
  const liveRef = useRef(props);
  liveRef.current = props;

  const tool = props.tool;
  const islandW = props.island.width;
  const islandH = props.island.height;
  const buildFxProp = props.buildFx;

  // reduce 모드에서도 props 가 바뀌면 한 장 다시 그린다
  useEffect(() => {
    const S = stateRef.current;
    if (S && S.reduce) paintRef.current();
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mediaReduce =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const S: State = {
      cam: { x: 0, y: 8, zoom: 0.76 },
      camInit: false,
      w: 0,
      h: 0,
      dpr: 1,
      lighting: props.lighting,
      weights: singleBand(props.lighting),
      reduce: mediaReduce || !!props.reducedMotion,
      time: 0,
      weatherTime: 0,
      ambientTime: 0,
      frames: 0,
      lastMeta: '',
      minute: props.minute,
      extra: 0,
      visMinute: props.minute,
      speed: props.speed,
      paused: props.paused,
      ghost: null,
      drawnW: props.island.width,
      drawnH: props.island.height,
      fxRun: null,
      fxDoneId: -1,
      lastCafeSig: '',
      bubbleWorkerId: null,
      bubbleBorn: 0,
      orderFxRun: null,
      orderFxDoneId: -1,
      upgradeFxRun: null,
      upgradeFxDoneId: -1,
      lastGhostUi: '',
      lastNodeUi: '',
      focusSeq: 0,
    };
    stateRef.current = S;

    const clampCam = () => {
      const L = liveRef.current;
      const bounds = worldBounds(L.island.width, L.island.height);
      const z = S.cam.zoom;
      // 2027-01-02 — 최대로 축소하면(내용 맞춤 줌) 본섬+해협+본토 항구도시를 화면 가운데에 놓는다.
      //  본토 도시가 화면 밖으로 잘려 보이지 않고 맵 가장자리(왼쪽 아래 끝)까지 온전히 보인다
      if (z <= zoomMinNow() + 0.0005) {
        // 80×80 월드 — 홈 뷰: 남쪽 가장자리 본토가 화면 좌하단에 붙고 본섬이 위에 온다
        if (hasMainland(L.island.width, L.island.height)) {
          const hc = homeViewCam(S.w, S.h, z);
          S.cam.x = hc.x;
          S.cam.y = hc.y;
          return;
        }
        const box = contentWorldBounds(L);
        S.cam.x = (box.minX + box.maxX) / 2;
        S.cam.y = (box.minY + box.maxY) / 2;
        return;
      }
      const halfW = S.w / (2 * z);
      const halfH = S.h / (2 * z);
      const minX = bounds.minX + halfW;
      const maxX = bounds.maxX - halfW;
      S.cam.x = minX > maxX ? (bounds.minX + bounds.maxX) / 2 : clamp(S.cam.x, minX, maxX);
      const minY = bounds.minY + halfH;
      const maxY = bounds.maxY - halfH;
      S.cam.y = minY > maxY ? (bounds.minY + bounds.maxY) / 2 : clamp(S.cam.y, minY, maxY);
    };

    const resetCam = () => {
      const L = liveRef.current;
      S.cam.zoom = defaultZoom(S.w, S.h, L.island.width, L.island.height);
      // 2027-01-03 (v2.1.119) — 시작하면 본섬 기준으로 큼직하게 확대 + 본섬 가운데를 바라본다
      const c = hasMainland(L.island.width, L.island.height) ? initialHomeCam(L) : { x: 0, y: 8 };
      S.cam.x = c.x;
      S.cam.y = c.y;
      clampCam();
    };

    const zoomMinNow = () => zoomMin(S.w, S.h, liveRef.current);

    /** 화면(CSS px) → 월드 좌표 */
    const toWorld = (px: number, py: number) => ({
      x: S.cam.x + (px - S.w / 2) / S.cam.zoom,
      y: S.cam.y + (py - centerY(S.h)) / S.cam.zoom,
    });

    const tileFromClient = (clientX: number, clientY: number) => {
      const L = liveRef.current;
      const rect = canvas.getBoundingClientRect();
      const w = toWorld(clientX - rect.left, clientY - rect.top);
      const g = gridFromWorld(w.x, w.y, L.island.width, L.island.height);
      return { tx: Math.floor(g.x), ty: Math.floor(g.y) };
    };

    const updateGhost = (clientX: number, clientY: number) => {
      const L = liveRef.current;
      if (!L.tool) {
        if (S.ghost) S.ghost = null;
        return;
      }
      // 탭해 고정한 미리보기가 있으면 그 자리를 유지한다 (포인터를 움직여도 고스트가 따라오지 않는다)
      if (L.ghostPin) {
        S.ghost = { x: L.ghostPin.x, y: L.ghostPin.y, w: L.tool.w, h: L.tool.h, kind: L.tool.kind, valid: L.checkPlace(L.ghostPin.x, L.ghostPin.y) };
        if (S.reduce) paint();
        return;
      }
      const { tx, ty } = tileFromClient(clientX, clientY);
      const valid = L.checkPlace(tx, ty);
      S.ghost = { x: tx, y: ty, w: L.tool.w, h: L.tool.h, kind: L.tool.kind, valid };
      if (S.reduce) paint();
    };

    const paint = () => {
      if (S.w <= 0 || S.h <= 0) return;
      const L = liveRef.current;

      // 섬 크기가 바뀌면 (확장) 새 섬에 맞춰 카메라 초기화
      if (L.island.width !== S.drawnW || L.island.height !== S.drawnH) {
        const bigJump = Math.abs(L.island.width - S.drawnW) > 1 || Math.abs(L.island.height - S.drawnH) > 1;
        S.drawnW = L.island.width;
        S.drawnH = L.island.height;
        S.ghost = null;
        if (S.w > 0 && S.h > 0) {
          if (bigJump) {
            // 레벨 확장 — 섬 전체가 보이게 가운데로 다시 맞춘다
            resetCam();
          } else {
            // 한 칸씩 땅 사기/지우기 — 카메라 줌·위치 그대로 유지 (살 때마다 축소 금지)
          }
        }
      }
      if (!L.tool && S.ghost) S.ghost = null;
      // 2027-01-02 — 자원 탭 일꾼 목록에서 누른 일꾼으로 카메라 이동
      if (L.focusRequest && L.focusRequest.seq !== S.focusSeq) {
        S.focusSeq = L.focusRequest.seq;
        const wp = isoPoint(L.focusRequest.x, L.focusRequest.y);
        S.cam.x = wp.x;
        S.cam.y = wp.y;
        S.cam.zoom = Math.min(ZOOM_MAX, Math.max(S.cam.zoom, 0.9));
        clampCam();
      }
      // 2027-01-01 — 탭해 고정한 미리보기: 그 자리에 고스트를 고정하고, 바로 위에 뜰 [✓ 확정] [✕ 취소] 버튼 좌표를 알린다
      const pinned = !!(L.tool && L.ghostPin && (L.tool.type === 'place' || L.tool.type === 'move'));
      if (pinned && L.tool && L.ghostPin) {
        S.ghost = {
          x: L.ghostPin.x, y: L.ghostPin.y, w: L.tool.w, h: L.tool.h, kind: L.tool.kind,
          valid: L.checkPlace(L.ghostPin.x, L.ghostPin.y),
        };
      }
      if (L.onGhostUi) {
        if (pinned && L.tool && L.ghostPin) {
          const anchor = ghostActionAnchor(
            { x: L.ghostPin.x, y: L.ghostPin.y, w: L.tool.w, h: L.tool.h },
            S.cam.x, S.cam.y, S.cam.zoom, S.w, S.h,
          );
          const uiSig = `${anchor.x},${anchor.y},${S.ghost && S.ghost.valid ? 1 : 0},${L.tool.w}x${L.tool.h},${L.tool.rotated ? 1 : 0}`;
          if (uiSig !== S.lastGhostUi) {
            S.lastGhostUi = uiSig;
            L.onGhostUi({ x: anchor.x, y: anchor.y, valid: !!(S.ghost && S.ghost.valid) });
          }
        } else if (S.lastGhostUi !== '') {
          S.lastGhostUi = '';
          L.onGhostUi(null);
        }
      }
      // 2027-01-01 — 탭한 자원 노드 바로 위에 붙는 잔여량 미니 팝업의 화면 좌표.
      // 카메라를 움직여도 노드를 따라가고, 화면 밖·HUD·하단 도크에 가리지 않게 클램프한다.
      if (L.onNodeUi) {
        const nd = L.selectedNodeId ? L.nodes.find((n) => n.id === L.selectedNodeId) : undefined;
        if (nd) {
          const wp = isoPoint(nd.x + 0.5, nd.y + 0.5);
          const lift = nd.kind === 'tree' ? 74 : 62;
          let ax = S.w / 2 + (wp.x - S.cam.x) * S.cam.zoom;
          let ay = centerY(S.h) + (wp.y - lift - S.cam.y) * S.cam.zoom;
          ax = clamp(ax, 58, Math.max(58, S.w - 58));
          ay = clamp(ay, 120, Math.max(120, S.h - 108));
          const sig = `${nd.id}:${ax.toFixed(1)},${ay.toFixed(1)}`;
          if (sig !== S.lastNodeUi) {
            S.lastNodeUi = sig;
            L.onNodeUi({ x: ax, y: ay, nodeId: nd.id });
          }
        } else if (S.lastNodeUi !== '') {
          S.lastNodeUi = '';
          L.onNodeUi(null);
        }
      }

      // 건설 연출 — buildFx prop 이 바뀌면 망치질 시작
      if (L.buildFx) {
        if (!S.fxRun || S.fxRun.id !== L.buildFx.id) {
          S.fxRun = { id: L.buildFx.id, start: performance.now() };
          S.fxDoneId = -1;
        }
      }
      let buildFx: (CanvasBuildFxProp & { progress: number }) | null = null;
      if (L.buildFx && S.fxRun && S.fxRun.id === L.buildFx.id) {
        const progress = (performance.now() - S.fxRun.start) / (L.buildFx.mode === 'demolish' ? DEMOLISH_FX_MS : BUILD_FX_MS);
        if (progress < 1) {
          buildFx = { ...L.buildFx, progress: Math.max(0, progress) };
        }
      }

      renderIsland(ctx, {
        time: S.time,
        lightingWeights: S.weights,
        camX: S.cam.x,
        camY: S.cam.y,
        zoom: S.cam.zoom,
        width: S.w,
        height: S.h,
        dpr: S.dpr,
        signLabel: L.signLabel,
        minute: S.minute,
        extraMinutes: S.extra,
        simGuests: L.simGuests,
        simBoats: L.simBoats,
        simFx: L.simFx,
        simTourists: L.simTourists ?? [],
        simFerry: L.simFerry ?? null,
        cafeBusy: L.cafeBusy,
        island: L.island,
        buildings: L.buildings,
        nodes: L.nodes,
        rasterDay: L.rasterDay,
        labels: L.labels,
        ghost: L.tool ? S.ghost : null,
        // 2027-01-01 건설·이동 모드 + 2027-01-02 땅 구매(선택) 모드: 섬 타일 칸 경계 격자선 · 체커
        buildGrid: !!L.tool,
        selectedId: L.selectedId,
        buildFx,
        trash: L.trash,
        soldOutIds: L.soldOutIds,
        soldOutLabel: L.soldOutLabel,
        dockUpgradeLv: L.dockUpgradeLv ?? 1,
        dockEvolveFx: L.dockEvolveFx ?? null,
        weather: L.weather,
        season: L.season,
        festival: L.festival,
        touchEvents: L.touchEvents,
        weatherTime: S.weatherTime,
        ambientTime: S.ambientTime,
        reduceMotion: S.reduce,
        revealMap: L.revealMap,
        busyShopIds: L.busyShopIds,
        stayCounts: L.stayCounts,
        offSeasonIds: L.offSeasonIds,
        offSeasonLabel: L.offSeasonLabel,
        robot: L.robot,
        archipelago: L.archipelago,
        highlightTiles: L.highlightTiles,
        highlightKind: L.highlightKind,
        demolishIcon: L.canDemolish && !L.tool ? { confirm: !!L.demolishConfirm, label: L.demolishLabel ?? '' } : null,
        workers: L.workers,
        workerSpeed: L.workerSpeed,
        workerGatherMinutesByResource: L.workerGatherMinutesByResource,
        selectedNodeId: L.selectedNodeId ?? null,
        promotedIds: L.promotedIds,
        promotedLabel: L.promotedLabel,
        fxLabel: L.fxLabel,
        moveMarker: L.moveMarker ?? null,
      });
      // 선택한 일꾼 위 말풍선 — 자원 아이콘을 눌러 작업 지시.
      // 일꾼 그림과 같은 표시 위치(보간 포함)를 써서 머리 위에 붙어 실시간으로 따라간다.
      if (L.selectedWorkerId) {
        const wk = L.workers.find((w) => w.id === (L.selectedWorkerId));
        if (wk) {
          if (S.bubbleWorkerId !== wk.id) {
            S.bubbleWorkerId = wk.id;
            S.bubbleBorn = performance.now();
          }
          const look = wk.phase === 'gather' || wk.phase === 'wait' || wk.phase === 'deposit'
            ? lookTargetFor(wk, L.nodes, L.buildings)
            : wk.phase === 'warm'
              ? campfireLookTarget(wk.gx, wk.gy, L.buildings)
              : wk.phase === 'sweep' || wk.phase === 'toTrash'
                ? { x: wk.tx, y: wk.ty }
                : deliveryLookTarget(wk, L.buildings);
          const vp = workerDisplayPos(wk, S.extra, L.workerSpeed, S.time, `${L.island.width}x${L.island.height}`, S.reduce, look);
          const wp = isoPoint(vp.x, vp.y);
          // 일꾼 그림의 걷기·채취 바운스(bob)와 대기 움직임(숨쉬기·기지개)까지 같이 따라간다
          const seed = workerSeed(wk.id);
          const bob = workerBodyBob(wk.phase, wk.focus, S.time, seed, workerAnimSpeed(wk, L.workerSpeed));
          const idleOff =
            wk.phase === 'gather' || wk.phase === 'toNode' || wk.phase === 'toWarehouse' || wk.phase === 'toCampfire' || wk.phase === 'warm' || wk.phase === 'toPoint'
              ? { x: 0, y: 0 }
              : workerIdleHeadOffset(S.time, seed, !(wk.carry > 0 && wk.carryKind) && wk.phase !== 'deposit' && wk.phase !== 'wait');
          const sx = S.w / 2 + (wp.x + idleOff.x - S.cam.x) * S.cam.zoom;
          const sy = centerY(S.h) + (wp.y - bob + idleOff.y - S.cam.y) * S.cam.zoom;
          const icons = ['wood','stone','iron','gold','veggie','fish','🧹','🔥'];
          const bw = icons.length * 34 + 12;
          // 꼬리 끝이 모자 바로 위를 가리키고, 말풍선 몸통은 화면 안에 머문다.
          // 위 공간이 없으면(상단 HUD에 잘림) 일꾼 아래로 뒤집어 띄운다.
          const headY = sy - 30 * S.cam.zoom - 4;
          const flipped = headY - 56 < 92;
          const tipY = flipped ? sy + 16 * S.cam.zoom + 4 : headY;
          const bx = clamp(sx - bw / 2, 6, Math.max(6, S.w - bw - 6));
          const by = flipped ? tipY + 12 : tipY - 56;
          const tailX = clamp(sx, bx + 16, bx + bw - 16);
          // 등장 팝 — 꼬리 끝을 기준으로 살짝 커지며 떠오른다
          const age = S.reduce ? 1 : Math.min(1, (performance.now() - S.bubbleBorn) / 220);
          const ease = 1 - Math.pow(1 - age, 3);
          const scale = 0.82 + 0.18 * ease + Math.sin(ease * Math.PI) * 0.04;
          ctx.save();
          ctx.globalAlpha = ease;
          ctx.translate(tailX, tipY + (flipped ? -1 : 1) * (1 - ease) * 8);
          ctx.scale(scale, scale);
          ctx.translate(-tailX, -tipY);
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.strokeStyle = 'rgba(0,0,0,0.18)';
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, 44, 14);
          ctx.fill(); ctx.stroke();
          ctx.beginPath();
          if (flipped) {
            ctx.moveTo(tailX - 7, by + 1); ctx.lineTo(tailX + 7, by + 1); ctx.lineTo(tailX, tipY);
          } else {
            ctx.moveTo(tailX - 7, by + 43); ctx.lineTo(tailX + 7, by + 43); ctx.lineTo(tailX, tipY);
          }
          ctx.closePath(); ctx.fill();
          ctx.font = '22px sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          icons.forEach((ic, i) => drawResourceIcon(ctx, ic, bx + 6 + i * 34 + 17, by + 23, 22));
          ctx.restore();
          canvas.dataset.workerBubble = `${bx.toFixed(0)},${by.toFixed(0)},${bw},44`;
        } else {
          S.bubbleWorkerId = null;
          delete canvas.dataset.workerBubble;
        }
      } else {
        S.bubbleWorkerId = null;
        delete canvas.dataset.workerBubble;
      }
      // 인력 강화 연출 — 모든 일꾼 머리 위에 강화 이모지 말풍선이 떠오르고
      // 황금 기운 오라가 몸을 감싼다 (일꾼마다 살짝씩 시차를 둔다)
      if (L.upgradeFx && L.upgradeFx.id !== S.upgradeFxDoneId && (!S.upgradeFxRun || S.upgradeFxRun.id !== L.upgradeFx.id)) {
        S.upgradeFxRun = { id: L.upgradeFx.id, icon: L.upgradeFx.icon, born: performance.now() };
      }
      if (S.upgradeFxRun) {
        const totalMs = S.reduce ? 900 : 2100;
        const elapsed = performance.now() - S.upgradeFxRun.born;
        if (elapsed > totalMs + L.workers.length * 130) {
          S.upgradeFxDoneId = S.upgradeFxRun.id;
          S.upgradeFxRun = null;
          delete canvas.dataset.upgradeFx;
        } else {
          const upgradeIcon = S.upgradeFxRun.icon;
          canvas.dataset.upgradeFx = upgradeIcon;
          L.workers.forEach((wk, wi) => {
            const age = S.reduce ? 0.35 : (elapsed - wi * 130) / totalMs;
            if (age < 0 || age > 1) return;
            const vp = workerDisplayPos(wk, S.extra, L.workerSpeed, S.time, `${L.island.width}x${L.island.height}`, S.reduce);
            const wp = isoPoint(vp.x, vp.y);
            const seed = workerSeed(wk.id);
            const bob = workerBodyBob(wk.phase, wk.focus, S.time, seed, workerAnimSpeed(wk, L.workerSpeed));
            const idleOff =
              wk.phase === 'gather' || wk.phase === 'toNode' || wk.phase === 'toWarehouse' || wk.phase === 'toCampfire' || wk.phase === 'warm' || wk.phase === 'toPoint'
                ? { x: 0, y: 0 }
                : workerIdleHeadOffset(S.time, seed, !(wk.carry > 0 && wk.carryKind) && wk.phase !== 'deposit' && wk.phase !== 'wait');
            const sx = S.w / 2 + (wp.x + idleOff.x - S.cam.x) * S.cam.zoom;
            const sy = centerY(S.h) + (wp.y - bob + idleOff.y - S.cam.y) * S.cam.zoom;
            const z = Math.max(0.55, S.cam.zoom);
            // 등장·퇴장 페이드
            const fade = S.reduce ? 0.9 : Math.min(1, age / 0.16) * (age > 0.72 ? Math.max(0, 1 - (age - 0.72) / 0.28) : 1);
            if (fade <= 0) return;
            ctx.save();
            // 황금 기운 — 몸을 감싸는 빛나는 오라 (아래쪽이 넓은 물방울형 글로우)
            const pulse = S.reduce ? 0 : Math.sin((S.time * 6 + seed) ) * 0.08;
            const auraR = 30 * z * (1 + pulse + (S.reduce ? 0 : age * 0.12));
            const grad = ctx.createRadialGradient(sx, sy - 14 * z, 2, sx, sy - 14 * z, auraR);
            grad.addColorStop(0, `rgba(255, 236, 160, ${0.55 * fade})`);
            grad.addColorStop(0.55, `rgba(255, 196, 64, ${0.32 * fade})`);
            grad.addColorStop(1, 'rgba(255, 170, 0, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(sx, sy - 14 * z, auraR * 0.78, auraR * 1.12, 0, 0, Math.PI * 2);
            ctx.fill();
            // 발밑 황금 링
            ctx.strokeStyle = `rgba(255, 193, 37, ${0.85 * fade})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.ellipse(sx, sy + 3 * z, 20 * z * (1 + pulse), 8.5 * z * (1 + pulse), 0, 0, Math.PI * 2);
            ctx.stroke();
            // 위로 떠오르는 황금 반짝임
            if (!S.reduce) {
              for (let i = 0; i < 7; i += 1) {
                const ph = (age * 1.6 + ((seed * (i + 3)) % 10) / 10) % 1;
                const ang = (i / 7) * Math.PI * 2 + seed;
                const px = sx + Math.cos(ang) * 17 * z * (1 - ph * 0.35);
                const py = sy + 2 * z - ph * 46 * z;
                ctx.globalAlpha = fade * (1 - ph);
                ctx.fillStyle = '#ffd54a';
                ctx.beginPath();
                ctx.arc(px, py, 2.1 * z, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.globalAlpha = 1;
            }
            // 머리 위 말풍선 — 강화 이모지가 살짝 떠오르며 팝
            const rise = S.reduce ? 0 : Math.min(1, age / 0.3) * 10;
            const pop = S.reduce ? 1 : age < 0.18 ? 0.5 + (age / 0.18) * 0.62 : 1.12 - Math.min(0.12, (age - 0.18) * 0.25);
            const bw = 40 * pop;
            const bh = 36 * pop;
            const tipY = sy - 34 * z - rise;
            const bx = clamp(sx - bw / 2, 6, Math.max(6, S.w - bw - 6));
            const by = Math.max(6, tipY - bh - 9);
            const tailX = clamp(sx, bx + 12, bx + bw - 12);
            ctx.globalAlpha = fade;
            ctx.fillStyle = 'rgba(255,251,230,0.97)';
            ctx.strokeStyle = 'rgba(217, 164, 32, 0.9)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, bh, 13 * pop);
            ctx.fill(); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(tailX - 6, by + bh - 1); ctx.lineTo(tailX + 6, by + bh - 1); ctx.lineTo(tailX, tipY);
            ctx.closePath(); ctx.fill();
            drawResourceIcon(ctx, upgradeIcon, bx + bw / 2, by + bh / 2 + 1, Math.round(21 * pop));
            ctx.restore();
          });
        }
      }
      // 자원 지시 말풍선 — 캐러 가는 자원 이미지가 일꾼 머리 위에 잠깐 떴다 사라진다
      if (L.orderFx && L.orderFx.id !== S.orderFxDoneId && (!S.orderFxRun || S.orderFxRun.id !== L.orderFx.id)) {
        S.orderFxRun = { id: L.orderFx.id, workerId: L.orderFx.workerId, icon: L.orderFx.icon, born: performance.now() };
      }
      if (S.orderFxRun) {
        const totalMs = S.reduce ? 900 : 1500;
        const age = (performance.now() - S.orderFxRun.born) / totalMs;
        const wk = L.workers.find((w) => w.id === S.orderFxRun!.workerId);
        if (age >= 1 || !wk) {
          S.orderFxDoneId = S.orderFxRun.id;
          S.orderFxRun = null;
          delete canvas.dataset.orderFx;
        } else {
          canvas.dataset.orderFx = S.orderFxRun.icon;
          const vp = workerDisplayPos(wk, S.extra, L.workerSpeed, S.time, `${L.island.width}x${L.island.height}`, S.reduce);
          const wp = isoPoint(vp.x, vp.y);
          const seed = workerSeed(wk.id);
          const bob = workerBodyBob(wk.phase, wk.focus, S.time, seed, workerAnimSpeed(wk, L.workerSpeed));
          const sx = S.w / 2 + (wp.x - S.cam.x) * S.cam.zoom;
          const sy = centerY(S.h) + (wp.y - bob - S.cam.y) * S.cam.zoom;
          const fade = S.reduce ? 0.95 : Math.min(1, age / 0.14) * (age > 0.68 ? Math.max(0, 1 - (age - 0.68) / 0.32) : 1);
          const pop = S.reduce ? 1 : age < 0.18 ? 0.55 + (age / 0.18) * 0.55 : 1.1 - Math.min(0.1, (age - 0.18) * 0.2);
          const bw = 40 * pop;
          const bh = 36 * pop;
          const tipY = sy - 34 * Math.max(0.55, S.cam.zoom) - (S.reduce ? 0 : Math.min(1, age / 0.35) * 8);
          const bx = clamp(sx - bw / 2, 6, Math.max(6, S.w - bw - 6));
          const by = Math.max(6, tipY - bh - 9);
          const tailX = clamp(sx, bx + 12, bx + bw - 12);
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.fillStyle = 'rgba(255,255,255,0.97)';
          ctx.strokeStyle = 'rgba(0,0,0,0.18)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 13 * pop);
          ctx.fill(); ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(tailX - 6, by + bh - 1); ctx.lineTo(tailX + 6, by + bh - 1); ctx.lineTo(tailX, tipY);
          ctx.closePath(); ctx.fill();
          drawResourceIcon(ctx, S.orderFxRun.icon, bx + bw / 2, by + bh / 2 + 1, Math.round(21 * pop));
          ctx.restore();
        }
      }
      S.frames += 1;
      // 일꾼 이동 클릭 마커 활성 여부 (검증용 데이터셋)
      if (L.moveMarker && performance.now() - L.moveMarker.born < 720) {
        canvas.dataset.moveMarker = `${L.moveMarker.x},${L.moveMarker.y}`;
      } else if (canvas.dataset.moveMarker) {
        delete canvas.dataset.moveMarker;
      }

      // 지금 가장 크게 섞여 있는 시간대
      let dominant: Lighting = S.lighting;
      let dominantW = -1;
      for (const b of LIGHTING_BANDS) {
        if (S.weights[b] > dominantW) {
          dominantW = S.weights[b];
          dominant = b;
        }
      }

      // 카페 창구 중심 화면 좌표 (검증·탭 스크립트가 같은 좌표를 쓴다)
      setGridSize(L.island.width, L.island.height);
      const cafe = L.buildings.find((b) => b.kind === 'takeout-cafe');
      let cafePos: Pt | null = null;
      if (cafe) {
        const win = shopWindowWorld(cafe);
        cafePos = {
          x: S.w / 2 + (win.x - S.cam.x) * S.cam.zoom,
          y: centerY(S.h) + (win.y - S.cam.y) * S.cam.zoom,
        };
      }
      const cafeSig = cafe ? `${cafe.id}:${cafe.x},${cafe.y}:${cafe.w},${cafe.h}` : '';
      const ghostSig = S.ghost ? `${S.ghost.x},${S.ghost.y},${S.ghost.valid ? 1 : 0}` : '';
      const meta = `${S.cam.zoom.toFixed(3)}|${S.cam.x.toFixed(1)}|${S.cam.y.toFixed(1)}|${dominant}|${L.island.width}x${L.island.height}|${L.buildings.length}|${L.nodes.length}|${L.nodes.filter((n) => n.readyOnDay <= L.rasterDay).length}|${L.rasterDay}|${cafeSig}|${ghostSig}|${L.selectedId ?? ''}|${L.selectedNodeId ?? ''}|${L.tool ? `${L.tool.type}:${L.ghostPin ? 1 : 0}` : L.editMode ? 'edit' : 'normal'}`;
      if (meta !== S.lastMeta) {
        S.lastMeta = meta;
        canvas.dataset.zoom = S.cam.zoom.toFixed(3);
        canvas.dataset.camX = S.cam.x.toFixed(1);
        canvas.dataset.camY = S.cam.y.toFixed(1);
        canvas.dataset.lighting = dominant;
        canvas.dataset.grid = `${L.island.width}x${L.island.height}`;
        canvas.dataset.buildings = String(L.buildings.length);
        canvas.dataset.nodes = String(L.nodes.length);
        canvas.dataset.nodesReady = String(L.nodes.filter((n) => n.readyOnDay <= L.rasterDay).length);
        canvas.dataset.ghost = ghostSig;
        canvas.dataset.ghostPinned = L.ghostPin && L.tool ? '1' : '0';
        canvas.dataset.buildGrid = L.tool ? '1' : '0';
        canvas.dataset.mode = L.tool ? L.tool.type : L.editMode ? 'edit' : 'normal';
        canvas.dataset.tool = L.tool ? `${L.tool.type}:${L.tool.kind}:${L.tool.buildingId ?? ''}` : '';
        if (cafePos) {
          canvas.dataset.cafeX = cafePos.x.toFixed(1);
          canvas.dataset.cafeY = cafePos.y.toFixed(1);
        } else {
          delete canvas.dataset.cafeX;
          delete canvas.dataset.cafeY;
        }
      }
      canvas.dataset.frames = String(S.frames);
      canvas.dataset.guests = String(L.simGuests.length);
      canvas.dataset.queued = String(L.simGuests.filter((g) => g.phase === 'queue').length);
      canvas.dataset.inside = String(L.simGuests.filter((g) => g.phase === 'inside').length);
      canvas.dataset.reacting = String(L.simGuests.filter((g) => g.phase === 'react').length);
      canvas.dataset.boats = String(L.simBoats.length);
      canvas.dataset.tourists = String((L.simTourists ?? []).length);
      canvas.dataset.ferryPhase = L.simFerry?.phase ?? '';
      canvas.dataset.ferryPassengers = String(L.simFerry?.passengers ?? 0);
      canvas.dataset.ferryBadge = (L.simFerry?.passengers ?? 0) > 0 ? String(L.simFerry?.passengers ?? 0) : '';
      canvas.dataset.ferryTrips = String(L.simFerry?.trips ?? 0);
      // 검증용 — 여객선 표시 격자 좌표 (항해 중에는 항로 호길이 기준 등속 위치, render.ts 와 같은 값)
      if (L.simFerry && L.buildings.some((b) => b.kind === 'dock')) {
        // 그림에 실제로 쓰인 표시 위치(스무딩 포함) — 없으면 원래 항로 위치
        const snapFerry = walkDisplaySnapshot().ferry;
        const fa = dockAnchors(L.island, L.buildings);
        const fp = snapFerry ?? ferryVisualPosition(L.simFerry, S.extra, fa.boatDock, fa.boatFar);
        canvas.dataset.ferryX = fp.x.toFixed(3);
        canvas.dataset.ferryY = fp.y.toFixed(3);
        canvas.dataset.ferryTimer = String(L.simFerry.timer);
        canvas.dataset.ferryDuration = String(L.simFerry.duration);
      } else {
        delete canvas.dataset.ferryX;
        delete canvas.dataset.ferryY;
        delete canvas.dataset.ferryTimer;
        delete canvas.dataset.ferryDuration;
      }
      // 검증용 — 화면에 그려진 관광객(섬 손님 · 본토 관광객)의 표시 격자 좌표 (스무딩 결과 그대로)
      {
        const snap = walkDisplaySnapshot();
        canvas.dataset.guestGrid = snap.guests.map((p) => `${p.id}:${p.x.toFixed(3)}:${p.y.toFixed(3)}`).join(';');
        canvas.dataset.touristGrid = snap.tourists.map((p) => `${p.id}:${p.x.toFixed(3)}:${p.y.toFixed(3)}`).join(';');
      }
      canvas.dataset.goneGuests = String(L.simFx.filter((f) => f.kind === 'comment').length);
      canvas.dataset.fx = String(L.simFx.length);
      canvas.dataset.fxText = L.simFx.map((f) => `${f.kind}:${f.text}${f.res ? `:${f.res}` : ''}`).join('|');
      canvas.dataset.minute = String(S.minute);
      canvas.dataset.busy = L.cafeBusy ? '1' : '0';
      canvas.dataset.paused = S.paused ? '1' : '0';
      canvas.dataset.fxRun = buildFx ? '1' : '0';
      // Phase 11 — 반딧불이·유성·여름 반짝임·움직임 줄이기 (정지 프레임 확인용)
      canvas.dataset.ambientTime = S.ambientTime.toFixed(2);
      canvas.dataset.reduceMotion = S.reduce ? '1' : '0';
      canvas.dataset.fireflies = String(fireflyCount(S.weights));
      canvas.dataset.meteor = meteorState(S.ambientTime, S.weights).active ? '1' : '0';
      canvas.dataset.glint = String(summerGlintCount(L.season, L.weather, S.weights));
      canvas.dataset.petals = String(petalCount(L.season));
      // Phase 8 — 쓰레기 개수 · 품절 가게 id · 첫 쓰레기 화면 좌표
      canvas.dataset.trash = String(L.trash.length);
      canvas.dataset.soldOut = L.soldOutIds.join(',');
      // Phase 9 — 날씨 · 계절 · 터치 이벤트 개수/첫 이벤트 화면 좌표
      canvas.dataset.weather = L.weather;
      canvas.dataset.season = L.season;
      // Phase 10 — 19종 · 펜션 숙박 · 비시즌 휴업 · 청소 로봇 · 군도 · 교통 진화
      canvas.dataset.stay = String(L.simGuests.filter((g) => g.phase === 'stay').length);
      canvas.dataset.busyShops = L.busyShopIds.join(',');
      canvas.dataset.offSeason = L.offSeasonIds.join(',');
      canvas.dataset.robot = L.robot ? '1' : '0';
      if (L.robot) {
        const rw = isoPoint(L.robot.x, L.robot.y);
        canvas.dataset.robotX = (S.w / 2 + (rw.x - S.cam.x) * S.cam.zoom).toFixed(1);
        canvas.dataset.robotY = (centerY(S.h) + (rw.y - 6 - S.cam.y) * S.cam.zoom).toFixed(1);
      } else {
        delete canvas.dataset.robotX;
        delete canvas.dataset.robotY;
      }
      canvas.dataset.archipelago = L.archipelago ? '1' : '0';
      canvas.dataset.shuttle = L.archipelago ? L.archipelago.shuttle.phase : 'none';
      canvas.dataset.shuttleTrips = L.archipelago ? String(L.archipelago.shuttle.trips) : '0';
      canvas.dataset.transport = L.transportStage;
      canvas.dataset.boatKinds = String(L.simBoats.length);
      // Phase 13 — 배 크기 등급 · 일꾼 · 홍보 중인 가게 · 한줄평 말풍선 수
      canvas.dataset.boatSizes = L.simBoats.map((b) => b.size ?? (b.total <= 4 ? 'small' : b.total <= 14 ? 'medium' : 'large')).join(',');
      canvas.dataset.boatTotals = L.simBoats.map((b) => b.total).join(',');
      canvas.dataset.workers = String(L.workers.length);
      // Phase 14 — 자원 보관소 수 · 배치된 노드 수(일꾼 배지) · 선택 노드 · 구역
      canvas.dataset.depots = '0';
      canvas.dataset.assignedNodes = String(new Set(L.workers.map((w) => w.nodeId).filter(Boolean)).size);
      canvas.dataset.idleWorkers = String(L.workers.filter((w) => !w.nodeId).length);
      canvas.dataset.selectedNode = L.selectedNodeId ?? '';
      // 검증용 — 자원 노드별 잔여량 (맵 위 배지 숫자와 같은 상태 값)
      canvas.dataset.nodeRemaining = L.nodes.map((n) => `${n.id}:${n.remaining ?? ''}`).join(';');
      canvas.dataset.zones = 'forest,mine,fish';
      canvas.dataset.workerCarry = String(L.workers.filter((w) => w.carry > 0).length);
      canvas.dataset.workerPhases = L.workers.map((w) => w.phase).join(',');
      // 검증용 — 일꾼별 격자 좌표·나르는 양·화면 좌표 (그림과 같은 보간 포함)
      canvas.dataset.workerGrid = L.workers
        .map((w) => `${w.id}:${w.gx.toFixed(2)}:${w.gy.toFixed(2)}:${w.carry}:${w.carryKind ?? ''}:${w.nodeId ?? ''}`)
        .join(';');
      canvas.dataset.workerScreen = L.workers
        .map((w) => {
          const vp = workerDisplayPos(w, S.extra, L.workerSpeed, S.time, `${L.island.width}x${L.island.height}`, S.reduce);
          const wp = isoPoint(vp.x, vp.y);
          const sx = S.w / 2 + (wp.x - S.cam.x) * S.cam.zoom;
          const sy = centerY(S.h) + (wp.y - 14 - S.cam.y) * S.cam.zoom;
          return `${w.id}:${sx.toFixed(1)}:${sy.toFixed(1)}`;
        })
        .join(';');
      // 검증용 — 일꾼별 바라보는 쪽 (1 오른쪽 · -1 왼쪽) · 화면 표시 좌표(보간 포함)
      canvas.dataset.workerFace = L.workers
        .map((w) => {
          const look = w.phase === 'gather' || w.phase === 'wait' || w.phase === 'deposit'
            ? lookTargetFor(w, L.nodes, L.buildings)
            : w.phase === 'warm'
              ? campfireLookTarget(w.gx, w.gy, L.buildings)
              : deliveryLookTarget(w, L.buildings);
          const vp = workerDisplayPos(w, S.extra, L.workerSpeed, S.time, `${L.island.width}x${L.island.height}`, S.reduce, look);
          return `${w.id}:${vp.face}:${vp.x.toFixed(3)}:${vp.y.toFixed(3)}`;
        })
        .join(';');
      // 검증용 — 일꾼별 도구질 위상 (cycle 0~1 · after 타격 후 흐른 몫, 타격 전이면 -1)
      canvas.dataset.workerSwing = L.workers
        .map((w) => {
          const sw = gatherSwing(S.time, workerSeed(w.id));
          return `${w.id}:${sw.cycle.toFixed(3)}:${sw.after.toFixed(3)}`;
        })
        .join(';');
      // 검증용 — 일꾼별 채취 게이지 진행률 0~1 (render.ts 의 머리 위 게이지와 같은 식) · 채취 중이 아니면 -1
      canvas.dataset.workerGather = L.workers
        .map((w) => {
          const mins = w.focus === 'clean' ? 1 : Math.max(1, L.workerGatherMinutesByResource?.[w.focus] ?? GATHER_MINUTES[0]);
          const p = w.phase === 'gather' ? Math.min(1, Math.max(0, 1 - (w.timer - S.extra) / mins)) : -1;
          return `${w.id}:${w.phase}:${w.timer}:${p.toFixed(3)}`;
        })
        .join(';');
      canvas.dataset.promoted = L.promotedIds.join(',');
      canvas.dataset.comments = String(L.simFx.filter((f) => f.kind === 'comment').length);
      canvas.dataset.special = String(L.simGuests.filter((g) => g.special).length);
      canvas.dataset.touch = String(L.touchEvents.length);
      if (L.touchEvents.length > 0) {
        const ev = L.touchEvents[0];
        const w = isoPoint(ev.x, ev.y);
        canvas.dataset.touchX = (S.w / 2 + (w.x - S.cam.x) * S.cam.zoom).toFixed(1);
        canvas.dataset.touchY = (centerY(S.h) + (w.y - 10 - S.cam.y) * S.cam.zoom).toFixed(1);
        canvas.dataset.touchKind = ev.kind;
      } else {
        delete canvas.dataset.touchX;
        delete canvas.dataset.touchY;
        delete canvas.dataset.touchKind;
      }
      if (L.trash.length > 0) {
        const item = L.trash[0];
        const w = isoPoint(item.x + 0.5, item.y + 0.5);
        canvas.dataset.trashX = (S.w / 2 + (w.x - S.cam.x) * S.cam.zoom).toFixed(1);
        canvas.dataset.trashY = (centerY(S.h) + (w.y - 5 - S.cam.y) * S.cam.zoom).toFixed(1);
      } else {
        delete canvas.dataset.trashX;
        delete canvas.dataset.trashY;
      }
    };
    paintRef.current = paint;

    /* ---------- 크기 ---------- */
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      if (w === S.w && h === S.h && dpr === S.dpr && S.camInit) return;
      S.w = w;
      S.h = h;
      S.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      if (!S.camInit) {
        S.camInit = true;
        resetCam();
      } else {
        S.cam.zoom = clamp(S.cam.zoom, zoomMinNow(), ZOOM_MAX);
        clampCam();
      }
      paint();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    /* ---------- 카메라 조작 ---------- */
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { id: number; x: number; y: number } | null = null;
    let pinch: { dist: number; midX: number; midY: number; zoom: number; camX: number; camY: number } | null = null;
    let tap: { id: number; x: number; y: number; t: number; moved: boolean; multi: boolean; bubble?: boolean } | null = null;
    let panStarted = false;

    const zoomAt = (px: number, py: number, nextZoom: number) => {
      const z0 = S.cam.zoom;
      const z1 = clamp(nextZoom, zoomMinNow(), ZOOM_MAX);
      if (z1 === z0) return;
      const cx = S.w / 2;
      const cy = centerY(S.h);
      const wx = S.cam.x + (px - cx) / z0;
      const wy = S.cam.y + (py - cy) / z0;
      S.cam.zoom = z1;
      S.cam.x = wx - (px - cx) / z1;
      S.cam.y = wy - (py - cy) / z1;
      clampCam();
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== undefined && e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* 일부 브라우저는 캡처를 거부할 수 있다 — 계속 진행 */
      }
      if (pointers.size === 1) {
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        pinch = null;
        tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, multi: false };
        // 말풍선 위에서 시작한 터치는 화면 드래그로 끌지 않는다 (아이콘 탭 전용)
        // 말풍선은 움직이는 일꾼을 따라가므로 판정을 넉넉하게 잡는다
        {
          const rect = canvas.getBoundingClientRect();
          const px = e.clientX - rect.left; const py = e.clientY - rect.top;
          // 말풍선 몸통에서 시작한 터치는 드래그로 끌지 않는다 (꼬리·일꾼 머리까지 넓히면 오지시됨)
          if (liveRef.current.selectedWorkerId && canvas.dataset.workerBubble) {
            const [bx, by, bw, bh] = canvas.dataset.workerBubble.split(',').map(Number);
            if (px >= bx - 6 && px <= bx + bw + 6 && py >= by - 6 && py <= by + bh + 6) tap.bubble = true;
          }
          // 철거 말풍선도 마찬가지 — 누른 채 끌면 화면이 끌리지 않는다
          const L0 = liveRef.current;
          if (!tap.bubble && !L0.tool && L0.canDemolish && L0.selectedId) {
            const sel = L0.buildings.find((b) => b.id === L0.selectedId);
            if (sel) {
              const r = demolishBubbleRect(sel, S.cam.x, S.cam.y, S.cam.zoom, S.w, S.h, !!L0.demolishConfirm, L0.demolishLabel ?? '');
              if (Math.abs(px - r.x) <= r.w / 2 + 6 && Math.abs(py - r.y) <= r.h / 2 + 6) tap.bubble = true;
            }
          }
        }
        canvas.classList.add('is-dragging');
        panStarted = false;
        if (liveRef.current.tool) updateGhost(e.clientX, e.clientY);
      } else if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinch = {
          dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
          zoom: S.cam.zoom,
          camX: S.cam.x,
          camY: S.cam.y,
        };
        drag = null;
        if (tap) tap.multi = true;
      }
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      const L = liveRef.current;
      if (!pointers.has(e.pointerId)) {
        // 마우스가 눌리지 않은 채 지나갈 때 — 고스트 갱신 + 커서 모양
        if (L.tool) updateGhost(e.clientX, e.clientY);
        if (e.pointerType === 'mouse') {
          if (L.tool) {
            canvas.style.cursor = 'crosshair';
          } else {
            const rect = canvas.getBoundingClientRect();
            const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
            const touchHit = hitTouchEvent(L.touchEvents, w.x, w.y);
            const trashHit = hitTrash(L.trash, w.x, w.y);
            if (touchHit !== null || trashHit) {
              canvas.style.cursor = 'pointer';
            } else {
              const hit = hitTest({ island: L.island, buildings: L.buildings, nodes: L.nodes }, w.x, w.y, !L.editMode, L.editMode);
              canvas.style.cursor = hit || (!L.editMode && campfireAtPoint(L.buildings, w.x, w.y)) ? 'pointer' : '';
            }
          }
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP_SLOP) {
        tap.moved = true;
      }
      if (L.tool) updateGhost(e.clientX, e.clientY);

      if (pointers.size >= 2 && pinch) {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const cx = S.w / 2;
        const cy = centerY(S.h);
        const z1 = clamp(pinch.zoom * (dist / pinch.dist), zoomMinNow(), ZOOM_MAX);
        const wx = pinch.camX + (pinch.midX - cx) / pinch.zoom;
        const wy = pinch.camY + (pinch.midY - cy) / pinch.zoom;
        S.cam.zoom = z1;
        S.cam.x = wx - (midX - cx) / z1;
        S.cam.y = wy - (midY - cy) / z1;
        clampCam();
        if (S.reduce) paint();
        e.preventDefault();
        return;
      }

      if (drag && drag.id === e.pointerId && !(tap && tap.id === e.pointerId && tap.bubble)) {
        // 작은 떨림은 무시하고, 임계값을 넘은 뒤부터 손가락을 그대로 따라간다
        if (!panStarted) {
          if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
          panStarted = true;
          drag.x = e.clientX; drag.y = e.clientY;
          return;
        }
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        S.cam.x -= dx / S.cam.zoom;
        S.cam.y -= dy / S.cam.zoom;
        clampCam();
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (S.reduce) paint();
        e.preventDefault();
      }
    };

    const endPointer = (e: PointerEvent) => {
      const L = liveRef.current;
      const wasTap = tap;
      pointers.delete(e.pointerId);
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* 이미 풀렸으면 무시 */
      }
      const isShortTap =
        e.type === 'pointerup' &&
        !!wasTap &&
        wasTap.id === e.pointerId &&
        !wasTap.moved &&
        !wasTap.multi &&
        performance.now() - wasTap.t < TAP_MS;

      if (pointers.size === 0 && isShortTap) {
        const { tx, ty } = tileFromClient(e.clientX, e.clientY);
        if (L.tool) {
          // 고스트를 탭한 자리로 맞추고 확정
          updateGhost(e.clientX, e.clientY);
          L.onTileTap(tx, ty);
        } else {
          const rect = canvas.getBoundingClientRect();
          const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
          const touchHit = L.touchEvents.length > 0 ? hitTouchEvent(L.touchEvents, w.x, w.y) : null;
          const trashHit = hitTrash(L.trash, w.x, w.y);
          const tapPx = e.clientX - rect.left;
          const tapPy = e.clientY - rect.top;
          // 2027-01-03 (v2.1.119) — 맵 위 관광객 탭: 몸통 화면 좌표를 기준으로 가장 가까운 관광객을 찾는다 (미니 정보 팝업)
          let guestHit: IslandGuest | undefined;
          let guestDist = 999;
          if (L.onGuestTap && L.simGuests.length > 0) {
            let gDist = 26;
            for (const gg of L.simGuests) {
              if (gg.phase === 'stay' || (gg.phase === 'shuttle' && gg.rideTimer !== undefined)) continue;
              let gx0 = gg.gx;
              let gy0 = gg.gy;
              if (S.extra > 0) {
                const ddx = gg.tx - gx0;
                const ddy = gg.ty - gy0;
                const dd = Math.hypot(ddx, ddy);
                const step = Math.min(dd, S.extra * GUEST_TILES_PER_GAME_MINUTE);
                if (dd > 1e-6) { gx0 += (ddx / dd) * step; gy0 += (ddy / dd) * step; }
              }
              const gp = isoPoint(gx0, gy0);
              const gsx = S.w / 2 + (gp.x - S.cam.x) * S.cam.zoom;
              const gsy = centerY(S.h) + (gp.y - 12 - S.cam.y) * S.cam.zoom;
              const gd = Math.hypot(tapPx - gsx, tapPy - gsy);
              if (gd < gDist) { gDist = gd; guestDist = gd; guestHit = gg; }
            }
          }
          // 일꾼 우선 선택 — 몸통은 땅 지점보다 위에 그려지므로 화면 좌표(몸통 중심)로 판정한다.
          // 타일 기준으로 잡으면 보관함 앞에 선 일꾼을 눌러도 뒤 타일(보관함)이 잡힌다.
          let workerHit: GatherWorker | undefined;
          let workerDist = 34; // 화면 px — 손가락으로 누르기 넉넉하게
          for (const wk of L.workers) {
            const vp = workerDisplayPos(wk, S.extra, L.workerSpeed, S.time, `${L.island.width}x${L.island.height}`, S.reduce);
            const wp = isoPoint(vp.x, vp.y);
            const sx = S.w / 2 + (wp.x - S.cam.x) * S.cam.zoom;
            const sy = centerY(S.h) + (wp.y - 14 - S.cam.y) * S.cam.zoom;
            const d = Math.hypot(tapPx - sx, tapPy - sy);
            if (d < workerDist) { workerDist = d; workerHit = wk; }
          }
          // 말풍선 아이콘 탭 — 자원 지시만 하고 끝낸다. 큰 패널(노드·보관함)이
          // 뒤에서 열리지 않게, 말풍선에서 시작한 탭은 여기로 흡수한다.
          // 단, 몸통 밖에서 손을 떼면 지시하지 않고 취소로 흡수한다 (가장자리 자원 오지시 방지).
          if (L.selectedWorkerId && L.onWorkerAssign && canvas.dataset.workerBubble) {
            const [bx, by, bw, bh] = canvas.dataset.workerBubble.split(',').map(Number);
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const inBubble = px >= bx - 6 && px <= bx + bw + 6 && py >= by - 6 && py <= by + bh + 6;
            if (inBubble || wasTap.bubble) {
              if (inBubble) {
                const kinds = ['wood','stone','iron','gold','veggie','fish','clean'];
                const idx = Math.min(7, Math.max(0, Math.floor((px - bx - 6) / 34)));
                if (idx === 7) L.onWorkerCampfire?.(L.selectedWorkerId);
                else L.onWorkerAssign(L.selectedWorkerId, kinds[idx]);
              }
              tap = null; drag = null;
              canvas.classList.remove('is-dragging');
              return;
            }
          }
          // 철거 말풍선 탭 — 그린 사각형과 같은 판정 (확인 상태 넓어진 만큼 전부 눌린다)
          if (!L.tool && L.canDemolish && L.selectedId) {
            const sel = L.buildings.find((bb) => bb.id === L.selectedId);
            if (sel) {
              const r = demolishBubbleRect(sel, S.cam.x, S.cam.y, S.cam.zoom, S.w, S.h, !!L.demolishConfirm, L.demolishLabel ?? '');
              if (Math.abs(tapPx - r.x) <= r.w / 2 + 6 && Math.abs(tapPy - r.y) <= r.h / 2 + 6) {
                L.onDemolishTap?.();
                tap = null; drag = null;
                canvas.classList.remove('is-dragging');
                return;
              }
            }
          }
          const hit = hitTest(
            { island: L.island, buildings: L.buildings, nodes: L.nodes },
            w.x,
            w.y,
            !L.editMode,
            L.editMode,
          );
          // 모닥불은 그려진 본체(돌 둘레·불꽃)를 눌렀을 때만 잡힌다 — 근처 땅이나
          // 둘레에 앉은 일꾼을 눌렀는데 모닥불이 열리면 안 된다.
          const campfireAt = !L.editMode ? campfireAtPoint(L.buildings, w.x, w.y) : undefined;
          if (touchHit !== null) {
            L.onTouchTap(touchHit);
          } else if (trashHit) {
            L.onTrashTap(trashHit);
          } else if (hit && hit.type === 'node') {
            // 2027-01-02 — 일꾼을 선택한 상태에서 자원 노드를 탭하면 잔여량 팝업 없이
            // 곧바로 그 노드로 배정해 채취한다 ("일꾼 눌러서 자원 누르면 그 자원을 캐도록 해")
            if (L.selectedWorkerId && L.onWorkerAssignTarget) {
              L.onWorkerAssignTarget(L.selectedWorkerId, hit.id);
            } else {
              // 2027-01-01 — 자원 노드를 탭하면 잔여량 미니 팝업만. 일꾼이 옆에 서 있어도
              // (기본 줌에서는 일꾼과 노드가 화면에서 10px 남짓) 노드 탭이 일꾼에게 가려지지 않게 노드 우선
              L.onNodeTap(hit.id);
            }
          } else if (campfireAt && !(workerHit && workerDist < 16)) {
            // 모닥불 본체/불꽃 탭 — 시트를 연다. 단, 앞줄에 앉은 일꾼 몸통을
            // 정확히 눌렀으면(몸통 중심 16px 안) 그 일꾼이 우선이다.
            L.onBuildingTap(campfireAt.id);
          } else if (guestHit && L.onGuestTap && !L.selectedWorkerId && (!workerHit || guestDist < workerDist)) {
            // 관광객이 일꾼보다 가까이 눌렸으면 관광객 우선
            // 2027-01-03 (v2.1.119) — 관광객 탭: 작고 깔끔한 미니 정보 팝업(보유 현금 + 현재 만족도)
            const rect2 = canvas.getBoundingClientRect();
            L.onBackgroundTap();
            L.onGuestTap(guestHit.id, e.clientX - rect2.left, e.clientY - rect2.top - 16);
          } else if (workerHit && L.onWorkerTap) {
            L.onWorkerTap(workerHit.id);
          } else {
            if (hit) {
              const building = L.buildings.find((b) => b.id === hit.id);
              // 2027-01-02 — 일꾼 선택 후 텃밭·낚시터 시설을 탭하면 팝업 없이 바로 그 시설로 배정
              if (
                building &&
                L.selectedWorkerId &&
                L.onWorkerAssignTarget &&
                (building.kind === 'vegetable-garden' || building.kind === 'fishing-spot')
              ) {
                L.onWorkerAssignTarget(L.selectedWorkerId, building.id);
              } else if (building && !L.editMode && isShopKind(building.kind)) L.onShopTap?.(building.id);
              else if (building && !L.editMode && building.kind === 'marketing-office') L.onMarketingTap?.(building.id);
              else L.onBuildingTap(hit.id);
            } else if (L.selectedWorkerId && L.onWorkerMoveTo) {
              // 일꾼 선택 후 땅바닥 탭 — 그 자리로 이동 명령
              L.onWorkerMoveTo(L.selectedWorkerId, tx, ty);
            } else {
              L.onBackgroundTap();
            }
          }
        }
      }
      if (pointers.size === 0) tap = null;

      if (pointers.size === 1) {
        const [id, p] = Array.from(pointers.entries())[0];
        drag = { id, x: p.x, y: p.y };
        pinch = null;
        tap = null;
      } else if (pointers.size === 0) {
        drag = null;
        pinch = null;
        canvas.classList.remove('is-dragging');
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
      zoomAt(px, py, S.cam.zoom * factor);
      if (S.reduce) paint();
    };

    const onTouch = (e: TouchEvent) => {
      if (e.touches.length >= 2) e.preventDefault();
    };
    const onContext = (e: Event) => e.preventDefault();

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouch, { passive: false });
    canvas.addEventListener('touchmove', onTouch, { passive: false });
    canvas.addEventListener('contextmenu', onContext);

    /* ---------- 애니메이션 루프 ---------- */
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const L = liveRef.current;
      const rawDt = Math.max(0, (now - last) / 1000);
      const dt = Math.min(0.05, rawDt);
      last = now;
      // 날씨 파티클은 일시정지·reduce 모드에서도 계속 움직인다 (비가 계속 와야 한다)
      S.weatherTime += dt;
      S.reduce = mediaReduce || !!L.reducedMotion;
      // Phase 11 — 반딧불이·유성·꽃잎·글로우 호흡은 움직임 줄이기면 멈춘다 (정지 프레임)
      if (!S.reduce) S.ambientTime += dt;
      if (!S.paused && !S.reduce) {
        S.time += dt * S.speed;
        // 화면용 연속 게임 분 — 실제 경과를 그대로 흘려보낸다 (프레임이 끊겼다고 dt 를 깎지 않는다).
        // 상태 시계(L.minute)는 게임 분이 바뀔 때마다 한꺼번에 오므로, 보간은
        // `extra = 화면 분 - 상태 분` 으로 잡아 분이 바뀌는 순간에도 위치가 끊기지 않게 한다
        // (예전처럼 분이 바뀔 때 0 으로 리셋하면 상태 갱신이 한 프레임 늦을 때 살짝 뒤로 튄다).
        S.visMinute += Math.min(0.5, rawDt) * S.speed * GAME_MINUTES_PER_REAL_SECOND;
      }
      // 상태 시계가 크게 점프했으면(저장 불러오기·날짜 넘김·재개) 화면 분을 상태에 맞춘다
      if (S.visMinute === undefined || Math.abs(S.visMinute - L.minute) > 1.5) S.visMinute = L.minute;
      S.minute = L.minute;
      S.extra = S.reduce ? 0 : clamp(S.visMinute - L.minute, 0, 1.25);
      S.speed = L.speed;
      S.paused = L.paused;
      S.lighting = L.lighting;
      // 시간대 가중치 크로스페이드
      const ease = Math.min(1, dt * 5.2);
      let settled = true;
      for (const b of LIGHTING_BANDS) {
        const target = b === S.lighting ? 1 : 0;
        const diff = target - S.weights[b];
        if (Math.abs(diff) > 0.003) {
          S.weights[b] += diff * ease;
          settled = false;
        } else {
          S.weights[b] = target;
        }
      }
      if (!settled) {
        let sum = 0;
        for (const b of LIGHTING_BANDS) sum += S.weights[b];
        if (sum > 0.001) for (const b of LIGHTING_BANDS) S.weights[b] /= sum;
      }
      paint();
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', endPointer);
      canvas.removeEventListener('pointercancel', endPointer);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onTouch);
      canvas.removeEventListener('touchmove', onTouch);
      canvas.removeEventListener('contextmenu', onContext);
      stateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // props 변경 (섬 상태·선택·도구) 시 즉시 한 장 다시 그리게 (reduce 모드가 아니어도 다음 프레임에 반영됨)
  useEffect(() => {
    if (stateRef.current && stateRef.current.reduce) paintRef.current();
  }, [tool, islandW, islandH, buildFxProp, props.trash, props.soldOutIds, props.reducedMotion]);

  return <canvas ref={canvasRef} className="isl-map" role="img" aria-label={props.ariaLabel} />;
}
