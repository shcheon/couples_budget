/**
 * 봉봉 아일랜드 Phase 4 — localStorage 저장 · 불러오기 · 스키마 검증 (GDD §11 · §10-G ⑦).
 *
 * - 로컬이 원본이다. `localStorage` 키 하나(`rb_bongbong_island_save`)에 `IslandSave` JSON 을 둔다.
 * - 읽을 때 `schema_version` · `save_version` · 상태 모양을 검사하고, 빠지거나 망가진 칸은
 *   기본값으로 메운다. JSON 자체가 깨졌거나 스키마를 읽을 수 없으면 원본을 따로 남기고
 *   초기 상태로 안전하게 복구한다 (콘솔 오류 없이).
 * - 저장은 상태가 바뀌면 바로 쓰고, 짧은 시간에 연달아 바뀌면 디바운스로 한 번에 합친다.
 *   10초 자동 저장 · `visibilitychange` · `pagehide` 때 남은 저장을 흘려보낸다.
 * - Supabase 자동 백업은 `cloudBackup.ts` — 이 파일은 로컬 저장만 책임진다.
 */
import { DAY_END_MINUTE, DAY_START_MINUTE } from './clock';
import { createInitialAutomation } from './automation';
import { ensureArchipelago } from './archipelago';
import { WORLD_SIZE, homeLand, isBuildingHomeConnected, outerIslandNodes, stampOuterIslands } from './fog';
import { APPEAL_MAX, APPEAL_MIN, APPEAL_START } from './appeal';
import { createInitialMeta, PERK_MAX_LEVEL, PERK_ORDER } from './catalog';
import {
  createInitialGather,
  MAX_GATHER_LEVEL,
  MAX_WORKERS,
  NODE_CAPACITY,
  nodeRemaining,
  RESOURCE_ORDER,
  RESOURCE_NODE_KIND,
} from './gather';
import { createInitialSim } from './guests';
import { cafeShopState, createInitialCafeState, CAFE_MENU_IDS } from './cafe';
import { createInitialFerry, FERRY_ISLAND_DEPARTURE, FERRY_MAINLAND_DEPARTURE } from './ferry';
import { effectiveLighting, isLightingBand, isLightingOverride } from './lighting';
import { createInitialTouch, TOUCH_EVENTS_ENABLED } from './missions';
import { CONTINUOUS_FIRST_MINUTE, CONTINUOUS_INTERVAL, CONTINUOUS_LAST_MINUTE, createInitialMarketing } from './marketing';
import { createInitialFlow, createInitialWeather, rollWeatherForDay } from './season';
import { createInitialMarket, createInitialRecovery } from './shopOps';
import { SHOPS } from './dummy';
import { NODE_TARGETS, zoneRects } from './zones';
import {
  buildIslandTiles,
  createInitialNodes,
  createInitialSave,
  createInitialState,
  SCHEMA_VERSION,
} from './initialState';
import type {
  ArchipelagoState,
  AutomationState,
  Building,
  CafeMenuId,
  CafeShopState,
  CafeState,
  FerryState,
  MainlandTourist,
  CampaignId,
  CampaignState,
  FlowState,
  FreshState,
  GameMeta,
  GameSettings,
  GameSpeed,
  GatherState,
  GatherWorker,
  GuestPhase,
  GuestSimState,
  IngredientGrade,
  InventoryState,
  IslandFx,
  IslandGrid,
  IslandGuest,
  IslandSave,
  IslandState,
  Lighting,
  LightingOverride,
  MarketState,
  MarketingState,
  OpsLogEntry,
  PerkId,
  RecoveryAction,
  RecoveryState,
  ReputationLogEntry,
  ReputationState,
  ResourceKind6,
  ResourceNode,
  ResourcesState,
  ReviewCause,
  ReviewEntry,
  ReviewMood,
  Season,
  ShopAdState,
  SkillAxis,
  StaffMember,
  StockLot,
  TileTerrain,
  TimeState,
  TouchEventItem,
  TouchEventKind,
  TouchState,
  TrashItem,
  WeatherKind,
  WeatherState,
} from './types';

/** 저장 키 — localStorage 에 IslandSave JSON 한 벌을 둔다 */
export const ISLAND_SAVE_KEY = 'rb_bongbong_island_save';
/** 읽지 못한 원본을 따로 남겨 두는 키 (진단·복원 안내용) */
export const ISLAND_CORRUPT_KEY = 'rb_bongbong_island_save_corrupt';

/** 자동 저장 주기 — 10초마다 (GDD §10-G ⑦) */
export const AUTOSAVE_INTERVAL_MS = 10_000;
/** 디바운스 간격 — 연달아 바뀌는 상태를 합쳐 저장한다 */
export const SAVE_DEBOUNCE_MS = 350;

type Rec = Record<string, unknown>;

const isRec = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function num(value: unknown, fallback: number, opts: { min?: number; max?: number; int?: boolean } = {}): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  let n = value;
  if (opts.int) n = Math.round(n);
  if (opts.min !== undefined) n = Math.max(opts.min, n);
  if (opts.max !== undefined) n = Math.min(opts.max, n);
  return n;
}

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

const str = (value: unknown, fallback: string): string =>
  typeof value === 'string' ? value : fallback;

const isSeason = (value: unknown): value is Season =>
  value === 'spring' || value === 'summer' || value === 'autumn' || value === 'winter';

const isLighting = (value: unknown): value is Lighting => isLightingBand(value);

const isGrade = (value: unknown): value is IngredientGrade =>
  value === 'basic' || value === 'local' || value === 'premium' || value === 'rare';

const isMood = (value: unknown): value is ReviewMood =>
  value === 'love' || value === 'ok' || value === 'bad';

const isCause = (value: unknown): value is ReviewCause =>
  value === 'queue' ||
  value === 'soldout' ||
  value === 'trash' ||
  value === 'ingredient' ||
  value === 'skill' ||
  value === 'other';

const isFreshState = (value: unknown): value is FreshState =>
  value === 'none' || value === 'best' || value === 'degraded' || value === 'expired';

const isTerrain = (value: unknown): value is TileTerrain =>
  value === 'grass' || value === 'sand' || value === 'path' || value === 'water';

const BUILDING_KINDS: Building['kind'][] = [
  'takeout-cafe',
  'sandwich',
  'bakery',
  'korean',
  'pork',
  'chinese',
  'drip-coffee',
  'souvenir',
  'bathhouse',
  'sushi',
  'western',
  'observatory',
  'beef',
  'pension',
  'onsen',
  'museum',
  'pool',
  'garden',
  'ski',
  'beach-resort',
  'pojangmacha',
  'izakaya',
  'bar',
  'hof',
  'tent',
  'campfire',
  'dock',
  'stone-path',
  'lamp',
  'bench',
  'tree',
  'flowers',
  'palm',
  'hibiscus',
  'rose',
  'plumeria',
  'fountain',
  'parasol',
  'sunbed',
  'flower-arch',
  'stone-lantern',
  'gazebo',
  'bridge',
  'shuttle-stop',
  'warehouse',
  'vegetable-garden',
  'fishing-spot',
  'marketing-office',
];
const SHOP_KINDS = new Set<string>(SHOPS.map((shop) => shop.id));

const isBuildingKind = (value: unknown): value is Building['kind'] =>
  typeof value === 'string' && (BUILDING_KINDS as string[]).includes(value);

/* ------------------------------------------------------------------ */
/* 상태 검증 (스키마 정규화)                                            */
/* ------------------------------------------------------------------ */

function normalizeTime(raw: unknown, init: TimeState): TimeState {
  const r = isRec(raw) ? raw : {};
  const speed: GameSpeed = r.speed === 2 || r.speed === 4 || r.speed === 10 ? r.speed : 1; // 2027-01-02 배속 버튼(1×·2×·4×·10×)
  return {
    season: isSeason(r.season) ? r.season : init.season,
    day: num(r.day, init.day, { min: 1, max: 28, int: true }),
    year: num(r.year, init.year, { min: 1, max: 9999, int: true }),
    // 06:00(360) 에서 02:00(1560, 24:00 넘김) 사이 — 하루 범위 밖은 06:00 으로 돌린다
    minute: num(r.minute, init.minute, { min: DAY_START_MINUTE, max: DAY_END_MINUTE, int: true }),
    speed,
    paused: bool(r.paused, init.paused),
    // 수동 일시정지 표시(옛 저장에는 없다) — 자동 일시정지와 구분해 돌아왔을 때 재생 여부를 정한다
    ...(r.manualPaused === true ? { manualPaused: true } : {}),
    lighting: isLighting(r.lighting) ? r.lighting : init.lighting,
  };
}

function normalizeResources(raw: unknown, init: ResourcesState): ResourcesState {
  const r = isRec(raw) ? raw : {};
  return {
    coin: num(r.coin, init.coin, { min: 0 }),
    wood: num(r.wood, init.wood, { min: 0 }),
    stone: num(r.stone, init.stone, { min: 0 }),
    steel: num(r.steel, init.steel, { min: 0 }),
    // 옛 저장의 유리 자원은 제거됨 — 읽지 않는다
    warmth: num(r.warmth, init.warmth, { min: 0 }),
    reputation: num(r.reputation, init.reputation, { min: 1, max: 5 }),
  };
}

function normalizeIsland(raw: unknown, init: IslandGrid): IslandGrid {
  const r = isRec(raw) ? raw : {};
  // 옛 저장의 island.level 은 무시한다 (레벨 단계 제거)
  const width = num(r.width, init.width, { min: 4, max: 80, int: true });
  const height = num(r.height, init.height, { min: 4, max: 80, int: true });

  let tiles: TileTerrain[][] | null = null;
  if (Array.isArray(r.tiles) && r.tiles.length === height) {
    const rows: TileTerrain[][] = [];
    let ok = true;
    for (const row of r.tiles) {
      if (!Array.isArray(row) || row.length !== width) {
        ok = false;
        break;
      }
      const cells: TileTerrain[] = [];
      for (const cell of row) {
        if (!isTerrain(cell)) {
          ok = false;
          break;
        }
        cells.push(cell);
      }
      if (!ok) break;
      rows.push(cells);
    }
    if (ok) tiles = rows;
  }
  if (!tiles) {
    tiles = width === init.width && height === init.height ? init.tiles : buildIslandTiles(width, height);
  }
  const reclaimed = num(r.reclaimed, 0, { min: 0, max: 4096, int: true });
  const reclaimedTiles = Array.isArray(r.reclaimedTiles)
    ? [...new Set(r.reclaimedTiles.filter((v): v is string => typeof v === 'string' && /^\d+,\d+$/.test(v)))].slice(0, 4096)
    : [];
  const originX = num(r.originX, 0, { min: -4096, max: 4096, int: true });
  const originY = num(r.originY, 0, { min: -4096, max: 4096, int: true });
  return { width, height, tiles, reclaimed, reclaimedTiles, originX, originY };
}

function normalizeBuilding(value: unknown, index: number): Building | null {
  if (!isRec(value) || !isBuildingKind(value.kind)) return null;
  const building: Building = {
    id: str(value.id, `bld-${value.kind}-${index + 1}`),
    kind: value.kind,
    name: str(value.name, value.kind),
    x: num(value.x, 0, { min: 0, max: 80, int: true }),
    y: num(value.y, 0, { min: 0, max: 80, int: true }),
    w: num(value.w, 1, { min: 1, max: 8, int: true }),
    h: num(value.h, 1, { min: 1, max: 8, int: true }),
  };
  if (SHOP_KINDS.has(value.kind)) {
    building.todaySales = num(value.todaySales, 0, { min: 0 });
    // 옛 저장에는 누적 매출이 없다 — 오늘 매출을 씨앗으로 삼아 이어 쌓는다
    building.totalSales = num(value.totalSales, building.todaySales ?? 0, { min: 0 });
    building.waiting = num(value.waiting, 0, { min: 0, int: true });
  }
  return building;
}

const NODE_KINDS: ResourceNode['kind'][] = ['tree', 'rock', 'iron', 'gold', 'veggie', 'fish'];

function normalizeNode(value: unknown, index: number): ResourceNode | null {
  if (!isRec(value)) return null;
  const kind = NODE_KINDS.includes(value.kind as ResourceNode['kind']) ? (value.kind as ResourceNode['kind']) : null;
  if (!kind) return null;
  return {
    id: str(value.id, `node-${kind}-${index + 1}`),
    kind,
    x: num(value.x, 0, { min: 0, max: 80, int: true }),
    y: num(value.y, 0, { min: 0, max: 80, int: true }),
    variant: str(value.variant, kind === 'tree' ? 'round' : kind),
    readyOnDay: 0,
    remaining: num(value.remaining, NODE_CAPACITY, { min: 0, max: NODE_CAPACITY, int: true }),
    ...(typeof value.tapReadyAt === 'number' && Number.isFinite(value.tapReadyAt)
      ? { tapReadyAt: Math.max(0, Math.round(value.tapReadyAt)) }
      : {}),
  };
}

function normalizeStaff(value: unknown, index: number): StaffMember | null {
  if (!isRec(value)) return null;
  const shopId = str(value.shopId, '');
  if (!shopId) return null;
  const skills = isRec(value.skills) ? value.skills : {};
  const axis = (key: SkillAxis) => num(skills[key], 1, { min: 1, max: 10, int: true });
  return {
    id: str(value.id, `staff-${index + 1}`),
    shopId,
    name: str(value.name, `직원 ${index + 1}`),
    skills: { cook: axis('cook'), speed: axis('speed'), service: axis('service') },
  };
}

function normalizeLot(value: unknown, index: number): StockLot | null {
  if (!isRec(value) || !isGrade(value.grade)) return null;
  const fresh = value.freshDaysLeft;
  return {
    id: str(value.id, `lot-${value.grade}-${index + 1}`),
    grade: value.grade,
    qty: num(value.qty, 0, { min: 0, int: true }),
    freshDaysLeft:
      fresh === null || fresh === undefined ? null : num(fresh, 0, { min: 0, max: 11, int: true }),
  };
}

function normalizeInventory(raw: unknown, init: InventoryState): InventoryState {
  if (!isRec(raw) || !isRec(raw.shops)) return init;
  const shops: InventoryState['shops'] = {};
  for (const [shopId, shopRaw] of Object.entries(raw.shops)) {
    if (!isRec(shopRaw) || !Array.isArray(shopRaw.lots)) continue;
    shops[shopId] = {
      lots: shopRaw.lots.map(normalizeLot).filter((lot): lot is StockLot => lot !== null),
    };
  }
  return { shops };
}

function normalizeReputationLog(value: unknown): ReputationLogEntry | null {
  if (!isRec(value)) return null;
  return {
    season: isSeason(value.season) ? value.season : 'spring',
    day: num(value.day, 1, { min: 1, max: 28, int: true }),
    year: num(value.year, 1, { min: 1, max: 9999, int: true }),
    minute: num(value.minute, 360, { min: 0, max: 1439, int: true }),
    island: num(value.island, 3, { min: 1, max: 5 }),
    shopId: typeof value.shopId === 'string' ? value.shopId : null,
    delta: num(value.delta, 0),
    reason: str(value.reason, ''),
  };
}

function normalizeReputation(raw: unknown, init: ReputationState): ReputationState {
  const r = isRec(raw) ? raw : {};
  const shops: Record<string, number> = {};
  if (isRec(r.shops)) {
    for (const [shopId, rating] of Object.entries(r.shops)) {
      const n = num(rating, NaN, { min: 1, max: 5 });
      if (Number.isFinite(n)) shops[shopId] = n;
    }
  }
  const log = Array.isArray(r.log)
    ? r.log.map(normalizeReputationLog).filter((entry): entry is ReputationLogEntry => entry !== null)
    : init.log;
  return { shops: Object.keys(shops).length > 0 || Array.isArray(r.shops) ? shops : init.shops, log };
}

function normalizeReview(value: unknown, index: number): ReviewEntry | null {
  if (!isRec(value) || !isMood(value.mood)) return null;
  const at = isRec(value.at) ? value.at : {};
  return {
    id: str(value.id, `review-${index + 1}`),
    shopId: str(value.shopId, ''),
    mood: value.mood,
    rating: num(value.rating, 3, { min: 1, max: 5, int: true }),
    text: str(value.text, ''),
    at: {
      season: isSeason(at.season) ? at.season : 'spring',
      day: num(at.day, 1, { min: 1, max: 28, int: true }),
      year: num(at.year, 1, { min: 1, max: 9999, int: true }),
      minute: num(at.minute, 360, { min: 0, max: 1439, int: true }),
    },
    ...(isCause(value.cause) ? { cause: value.cause } : {}),
    ...(typeof value.sat === 'number' && Number.isFinite(value.sat)
      ? { sat: Math.min(10, Math.max(1, Math.round(value.sat))) }
      : {}),
  };
}

function normalizeSettings(raw: unknown, init: GameSettings): GameSettings {
  const r = isRec(raw) ? raw : {};
  const soundRaw = isRec(r.sound) ? r.sound : {};
  const override: LightingOverride | null = isLightingOverride(r.lightingOverride) ? r.lightingOverride : null;
  return {
    lightingOverride: override,
    reducedMotion: bool(r.reducedMotion, init.reducedMotion),
    revealMap: bool(r.revealMap, init.revealMap),
    sound: {
      // Phase 11 — 마스터 · 환경음 · 볼륨(Phase 4 저장에 없던 칸은 기본값으로 메운다)
      enabled: bool(soundRaw.enabled, init.sound.enabled),
      bgm: bool(soundRaw.bgm, init.sound.bgm),
      sfx: bool(soundRaw.sfx, init.sound.sfx),
      ambient: bool(soundRaw.ambient, init.sound.ambient),
      volume: num(soundRaw.volume, init.sound.volume, { min: 0, max: 100, int: true }),
      bgmVolume: num(soundRaw.bgmVolume, init.sound.bgmVolume, { min: 0, max: 100, int: true }),
      sfxVolume: num(soundRaw.sfxVolume, init.sound.sfxVolume, { min: 0, max: 100, int: true }),
      ambientVolume: num(soundRaw.ambientVolume, init.sound.ambientVolume, { min: 0, max: 100, int: true }),
    },
  };
}

/* ---------- Phase 6 — 손님 시뮬레이션 상태 검증 ---------- */

const isGuestPhase = (value: unknown): value is GuestPhase =>
  value === 'walk' ||
  value === 'queue' ||
  value === 'inside' ||
  value === 'react' ||
  value === 'leave' ||
  value === 'stay' ||
  value === 'shuttle' ||
  value === 'stroll';

function normalizeGuest(value: unknown, index: number): IslandGuest | null {
  if (!isRec(value) || !isGuestPhase(value.phase)) return null;
  const guest: IslandGuest = {
    id: num(value.id, index + 1, { min: 1, max: 999999, int: true }),
    look: num(value.look, 0, { min: 0, max: 5, int: true }),
    gx: num(value.gx, 14.6, { min: -8, max: 80 }),
    gy: num(value.gy, 7.85, { min: -8, max: 80 }),
    tx: num(value.tx, 14.6, { min: -8, max: 80 }),
    ty: num(value.ty, 7.85, { min: -8, max: 80 }),
    phase: value.phase,
    timer: num(value.timer, 0, { min: 0, max: 600 }),
    wp: num(value.wp, 0, { min: 0, max: 400, int: true }),
    born: num(value.born, DAY_START_MINUTE, { min: 0, max: DAY_END_MINUTE, int: true }),
  };
  if (value.phase === 'react' && isMood(value.mood)) guest.mood = value.mood;
  if (value.phase === 'queue') guest.slot = num(value.slot, 0, { min: 0, max: 24, int: true });
  // 2027-01-02 (v2.1.118) — 테이크아웃 카페 웨이팅 정원 안의 손님(대기 감점·불만·이탈 없음)
  if (value.queueGrace === true) guest.queueGrace = true;
  if (value.phase === 'inside' && isGrade(value.grade)) guest.grade = value.grade;
  if (value.phase === 'inside' && isFreshState(value.fresh)) guest.fresh = value.fresh;
  // Phase 9 — 특별 손님 · 마케팅 손님 표시
  if (value.special === 'critic' || value.special === 'influencer') guest.special = value.special;
  if (value.boosted === true) guest.boosted = true;
  // Phase 10 — 다중 가게 · 펜션 1박 · 셔틀 · VIP
  if (typeof value.shopId === 'string' && value.shopId) guest.shopId = value.shopId;
  if (typeof value.visitsLeft === 'number' && Number.isFinite(value.visitsLeft)) {
    guest.visitsLeft = num(value.visitsLeft, 0, { min: 0, max: 9, int: true });
  }
  if (typeof value.atStop === 'string' && value.atStop) guest.atStop = value.atStop;
  if (typeof value.destStop === 'string' && value.destStop) guest.destStop = value.destStop;
  if (typeof value.rideTimer === 'number' && Number.isFinite(value.rideTimer)) {
    guest.rideTimer = num(value.rideTimer, 0, { min: 0, max: 60, int: true });
  }
  if (typeof value.stayStartDay === 'number' && Number.isFinite(value.stayStartDay)) {
    guest.stayStartDay = num(value.stayStartDay, 0, { min: 0, max: 100000, int: true });
  }
  if (value.vip === true) guest.vip = true;
  // Phase 13 — 대기 시간·10점 만족도 누적
  if (typeof value.queuedAt === 'number' && Number.isFinite(value.queuedAt)) {
    guest.queuedAt = num(value.queuedAt, 0, { min: 0, max: 14400, int: true });
  }
  if (typeof value.waited === 'number' && Number.isFinite(value.waited)) {
    guest.waited = num(value.waited, 0, { min: 0, max: 1440, int: true });
  }
  if (typeof value.satSum === 'number' && Number.isFinite(value.satSum)) {
    guest.satSum = num(value.satSum, 0, { min: 0, max: 1000, int: true });
  }
  if (typeof value.satCount === 'number' && Number.isFinite(value.satCount)) {
    guest.satCount = num(value.satCount, 0, { min: 0, max: 100, int: true });
  }
  if (value.soldOutHit === true) guest.soldOutHit = true;
  if (typeof value.waited === 'number' && Number.isFinite(value.waited)) {
    guest.waited = num(value.waited, 0, { min: 0, max: 600, int: true });
  }
  if (typeof value.serviceTotal === 'number' && Number.isFinite(value.serviceTotal)) {
    guest.serviceTotal = num(value.serviceTotal, 1, { min: 0.05, max: 600 });
  }
  // 2027-01-02 — 테이크아웃 카페 개편: 예산 · 주문 메뉴 · 항구 승선 대기
  if (typeof value.budget === 'number' && Number.isFinite(value.budget)) {
    guest.budget = num(value.budget, 6000, { min: 0, max: 50000, int: true });
  }
  if (typeof value.menu === 'string' && (CAFE_MENU_IDS as string[]).includes(value.menu)) {
    guest.menu = value.menu as CafeMenuId;
  }
  if (Array.isArray(value.ordered)) {
    const ordered = value.ordered.filter((m): m is CafeMenuId => typeof m === 'string' && (CAFE_MENU_IDS as string[]).includes(m));
    if (ordered.length > 0) guest.ordered = ordered.slice(0, 20);
  }
  if (value.atDock === true) guest.atDock = true;
  // 2027-01-02 — 테이크아웃 컵을 들고 다니며 홀짝 마시는 연출
  if (typeof value.holdingDrink === 'string' && (CAFE_MENU_IDS as string[]).includes(value.holdingDrink)) {
    guest.holdingDrink = value.holdingDrink as CafeMenuId;
  }
  if (typeof value.drinkUntil === 'number' && Number.isFinite(value.drinkUntil)) {
    guest.drinkUntil = num(value.drinkUntil, 0, { min: 0, max: 2000, int: true });
  }
  // 2027-01-02 — 조경 감상 기록 (관광 만족도 가점 · 같은 조경 중복 감상 방지)
  if (typeof value.decorSeen === 'number' && Number.isFinite(value.decorSeen)) {
    guest.decorSeen = num(value.decorSeen, 0, { min: 0, max: 200, int: true });
  }
  if (Array.isArray(value.decorSeenIds)) {
    const ids = value.decorSeenIds.filter((v): v is string => typeof v === 'string' && v.length > 0);
    if (ids.length > 0) guest.decorSeenIds = ids.slice(0, 80);
  }
  // 2027-01-03 (v2.1.119) — 같은 가게 재방문 6시간(360분) 쿨타임 (가게 id → 절대 게임 분)
  if (isRec(value.shopCooldowns)) {
    const cooldowns: Record<string, number> = {};
    for (const [shopId, until] of Object.entries(value.shopCooldowns)) {
      if (!shopId) continue;
      if (typeof until !== 'number' || !Number.isFinite(until)) continue;
      cooldowns[shopId] = num(until, 0, { min: 0, max: 100000000, int: true });
    }
    if (Object.keys(cooldowns).length > 0) guest.shopCooldowns = cooldowns;
  }
  // 2027-01-03 (v2.1.120) — 20:00 밤 선택(숙박 vs 페리 귀가) · 하루 1회 결정 일차 · 밤 숙박 체크인 표시
  if (value.nightChoice === 'stay' || value.nightChoice === 'leave') guest.nightChoice = value.nightChoice;
  if (typeof value.nightDecisionDay === 'number' && Number.isFinite(value.nightDecisionDay)) {
    guest.nightDecisionDay = num(value.nightDecisionDay, 0, { min: 0, max: 100000, int: true });
  }
  if (value.nightLodging === true) guest.nightLodging = true;
  return guest;
}

function normalizeFx(value: unknown, index: number): IslandFx | null {
  if (!isRec(value)) return null;
  const kind = value.kind === 'bubble' || value.kind === 'coin' || value.kind === 'comment' ? value.kind : null;
  if (!kind) return null;
  const fx: IslandFx = {
    id: num(value.id, index + 1, { min: 1, max: 999999, int: true }),
    kind,
    gx: num(value.gx, 6.5, { min: -8, max: 80 }),
    gy: num(value.gy, 3.62, { min: -8, max: 80 }),
    text: str(value.text, ''),
    born: num(value.born, DAY_START_MINUTE, { min: 0, max: DAY_END_MINUTE, int: true }),
    ttl: num(value.ttl, 2, { min: 0.5, max: 80 }),
  };
  if (typeof value.sat === 'number' && Number.isFinite(value.sat)) fx.sat = Math.min(10, Math.max(1, Math.round(value.sat)));
  if (value.appealDir === 'up' || value.appealDir === 'down' || value.appealDir === 'same') fx.appealDir = value.appealDir;
  if (typeof value.res === 'string' && RESOURCE_ORDER.includes(value.res as never)) fx.res = value.res as IslandFx['res'];
  // 2027-01-03 (v2.1.119) — 리뷰/만족 반응 말풍선 현실 1초 표시용 시각(epoch ms)
  if (typeof value.bornMs === 'number' && Number.isFinite(value.bornMs)) fx.bornMs = Math.round(value.bornMs);
  return fx;
}

function normalizeSim(raw: unknown, minute: number, dayIndex: number, influencerInvited: boolean): GuestSimState {
  const fallback = createInitialSim(minute, dayIndex, influencerInvited);
  if (!isRec(raw)) return fallback;
  const guests = Array.isArray(raw.guests)
    ? raw.guests.map(normalizeGuest).filter((g): g is IslandGuest => g !== null).slice(0, 400)
    : [];
  // 2027-01-02 — 옛 랜덤 손님 배(simBoats)는 없앴다. 옛 저장에 남은 배는 안전하게 버리고 늘 빈 배열로 둔다 (여객선 한 척만 운항)
  const boats: GuestSimState['boats'] = [];
  const fx = Array.isArray(raw.fx)
    ? raw.fx.map(normalizeFx).filter((f): f is IslandFx => f !== null).slice(0, 32)
    : [];
  // 2027-01-02 — 본토 관광객 · 여객선 시간표
  const mainlandTourists = Array.isArray(raw.mainlandTourists)
    ? raw.mainlandTourists.map(normalizeTourist).filter((t): t is MainlandTourist => t !== null).slice(0, 80)
    : [];
  const ferry = normalizeFerry(raw.ferry);
  const occasional = raw.nextOccasionalMinute;
  const nextOccasionalMinute =
    occasional === null
      ? null
      : typeof occasional === 'number' && Number.isFinite(occasional)
        ? Math.min(DAY_END_MINUTE, Math.max(0, Math.round(occasional)))
        : fallback.nextOccasionalMinute;
  const flagPair = (value: unknown, fallbackPair: { critic: boolean; influencer: boolean }) => {
    const r = isRec(value) ? value : {};
    return {
      critic: bool(r.critic, fallbackPair.critic),
      influencer: bool(r.influencer, fallbackPair.influencer),
    };
  };
  return {
    guests,
    boats,
    fx,
    todayGuests: num(raw.todayGuests, 0, { min: 0, int: true }),
    totalGuests: num(raw.totalGuests, 0, { min: 0, int: true }),
    nextRegularIndex: num(raw.nextRegularIndex, fallback.nextRegularIndex, { min: 0, max: 3, int: true }),
    nextOccasionalMinute,
    nextId: num(raw.nextId, 1, { min: 1, int: true }),
    seed: num(raw.seed, fallback.seed, { min: 0, max: 0xffffffff, int: true }),
    exitedGuests: num(raw.exitedGuests, 0, { min: 0, int: true }),
    todaySpecial: flagPair(raw.todaySpecial, fallback.todaySpecial),
    specialSpawned: flagPair(raw.specialSpawned, { critic: false, influencer: false }),
    viralBoats: num(raw.viralBoats, 0, { min: 0, max: 3, int: true }),
    mainlandTourists,
    ferry,
    ...(typeof raw.trashAcc === 'number' && Number.isFinite(raw.trashAcc)
      ? { trashAcc: Math.min(1, Math.max(0, raw.trashAcc)) }
      : {}),
  };
}

/** 2027-01-02 — 본토 관광객 한 명 검증 */
function normalizeTourist(value: unknown, index: number): MainlandTourist | null {
  if (!isRec(value)) return null;
  const phase =
    value.phase === 'wander' || value.phase === 'toPier' || value.phase === 'atPier' || value.phase === 'goHome' ? value.phase : null;
  if (!phase) return null;
  return {
    id: num(value.id, index + 1, { min: 1, max: 9999999, int: true }),
    look: num(value.look, 0, { min: 0, max: 5, int: true }),
    gx: num(value.gx, 39, { min: 0, max: 80 }),
    gy: num(value.gy, 76, { min: 0, max: 80 }),
    tx: num(value.tx, 39, { min: 0, max: 80 }),
    ty: num(value.ty, 76, { min: 0, max: 80 }),
    phase,
    timer: num(value.timer, 0, { min: 0, max: 200 }),
    // 하루 1회 출항(08:00)뿐 — 옛 저장의 12:00·16:00·20:00 관광객도 모두 아침 08:00 배로 모은다
    departAt: FERRY_MAINLAND_DEPARTURE,
    budget: num(value.budget, 6000, { min: 0, max: 50000, int: true }),
    seed: num(value.seed, index + 1, { min: 0, max: 0x7fffffff, int: true }),
  };
}

/** 2027-01-02 — 여객선 시간표 상태 검증 (하루 1회 왕복: 08:00 출항 · 22:00 회항) */
function normalizeFerry(raw: unknown): FerryState {
  const base = createInitialFerry();
  if (!isRec(raw)) return base;
  const phase =
    raw.phase === 'to-island' || raw.phase === 'island' || raw.phase === 'to-mainland' ? raw.phase : 'mainland';
  const sailing = phase === 'to-island' || phase === 'to-mainland';
  return {
    phase,
    timer: sailing ? num(raw.timer, 0, { min: 0, max: 600 }) : 0,
    duration: sailing ? num(raw.duration, 0, { min: 0, max: 600 }) : 0,
    passengers: num(raw.passengers, 0, { min: 0, max: 60, int: true }),
    // 2027-01-02 — 섬 항구 정박 중 하선 대기 승객 수. 옛 세이브에는 없으므로 정박 중이면 승객 전원을 하선 대기로 본다
    toUnload:
      raw.toUnload !== undefined
        ? num(raw.toUnload, 0, { min: 0, max: 60, int: true })
        : phase === 'island'
          ? num(raw.passengers, 0, { min: 0, max: 60, int: true })
          : 0,
    // 출항·회항 시각은 하루 1회 표로 고정 (옛 저장의 4시간 간격 시간표는 버린다)
    nextMainlandDepart: FERRY_MAINLAND_DEPARTURE,
    nextIslandDepart: FERRY_ISLAND_DEPARTURE,
    trips: num(raw.trips, 0, { min: 0, int: true }),
    carriedToIsland: num(raw.carriedToIsland, 0, { min: 0, int: true }),
    carriedHome: num(raw.carriedHome, 0, { min: 0, int: true }),
  };
}

/** 2027-01-02 — 테이크아웃 카페 운영 상태 검증 — 테이크아웃 카페 건물마다 기본값을 메운다 */
function normalizeCafeState(raw: unknown, buildings: Building[]): CafeState {
  const base = createInitialCafeState();
  const rawShops = isRec(raw) && isRec(raw.shops) ? raw.shops : {};
  const shops: Record<string, CafeShopState> = { ...base.shops };
  for (const b of buildings) {
    if (b.kind !== 'takeout-cafe') continue;
    const r = isRec(rawShops[b.id]) ? rawShops[b.id] : {};
    shops[b.id] = cafeShopState({ cafe: { shops: { [b.id]: r as unknown as CafeShopState } } }, b.id);
  }
  return { shops };
}

/* ---------- Phase 8 — 가게 운영 상태 검증 ---------- */

function normalizeTrash(value: unknown, index: number): TrashItem | null {
  if (!isRec(value)) return null;
  return {
    id: str(value.id, `trash-${index + 1}`),
    x: num(value.x, 0, { min: 0, max: 80, int: true }),
    y: num(value.y, 0, { min: 0, max: 80, int: true }),
    variant: num(value.variant, 0, { min: 0, max: 2, int: true }),
    bornDay: num(value.bornDay, 0, { min: 0, max: 1000000, int: true }),
  };
}

function normalizeMarket(raw: unknown, init: MarketState): MarketState {
  if (!isRec(raw) || !isRec(raw.prices) || !isRec(raw.prev)) return init;
  const prices = {} as Record<IngredientGrade, number>;
  const prev = {} as Record<IngredientGrade, number>;
  for (const grade of ['basic', 'local', 'premium', 'rare'] as const) {
    const p = num(raw.prices[grade], NaN, { min: 0.5, max: 2 });
    const q = num(raw.prev[grade], NaN, { min: 0.5, max: 2 });
    if (!Number.isFinite(p) || !Number.isFinite(q)) return init;
    prices[grade] = p;
    prev[grade] = q;
  }
  return { dayIndex: num(raw.dayIndex, init.dayIndex, { min: -100000, max: 100000, int: true }), prices, prev };
}

function normalizeRecoveryAction(raw: unknown): RecoveryAction {
  const r = isRec(raw) ? raw : {};
  return {
    activeOnDay:
      typeof r.activeOnDay === 'number' && Number.isFinite(r.activeOnDay) ? Math.round(r.activeOnDay) : null,
    cooldownUntilDay: num(r.cooldownUntilDay, 0, { min: -100000, max: 100000, int: true }),
    shopId: typeof r.shopId === 'string' ? r.shopId : null,
    floorShop:
      typeof r.floorShop === 'number' && Number.isFinite(r.floorShop)
        ? Math.min(5, Math.max(1, r.floorShop))
        : null,
    floorIsland:
      typeof r.floorIsland === 'number' && Number.isFinite(r.floorIsland)
        ? Math.min(5, Math.max(1, r.floorIsland))
        : null,
  };
}

function normalizeRecovery(raw: unknown, init: RecoveryState): RecoveryState {
  if (!isRec(raw)) return init;
  return {
    apology: normalizeRecoveryAction(raw.apology),
    remodeling: normalizeRecoveryAction(raw.remodeling),
  };
}

function normalizeOpsLogEntry(value: unknown, index: number): OpsLogEntry | null {
  const kinds: OpsLogEntry['kind'][] = ['freshDiscard', 'autoOrder', 'robotClean'];
  if (!isRec(value) || !kinds.includes(value.kind as OpsLogEntry['kind']) || !isGrade(value.grade)) return null;
  const at = isRec(value.at) ? value.at : {};
  return {
    id: str(value.id, `op-${index + 1}`),
    kind: value.kind as OpsLogEntry['kind'],
    at: {
      season: isSeason(at.season) ? at.season : 'spring',
      day: num(at.day, 1, { min: 1, max: 28, int: true }),
      year: num(at.year, 1, { min: 1, max: 9999, int: true }),
      minute: num(at.minute, 360, { min: 0, max: 1439, int: true }),
    },
    shopId: str(value.shopId, ''),
    grade: value.grade,
    qty: num(value.qty, 0, { min: 0, int: true }),
  };
}

/* ---------- Phase 9 — 마케팅 · 날씨 · 러시/급감 · 터치 이벤트 상태 검증 ---------- */

const isWeatherKind = (value: unknown): value is WeatherKind =>
  value === 'sunny' || value === 'cloudy' || value === 'rain' || value === 'wind' || value === 'rainbow' || value === 'snow';

function normalizeWeather(raw: unknown, time: TimeState, dayIndex: number): WeatherState {
  const fallback = createInitialWeather(time, dayIndex);
  if (!isRec(raw)) return fallback;
  const today = isWeatherKind(raw.today) ? raw.today : fallback.today;
  const prev = isWeatherKind(raw.prev) ? raw.prev : fallback.prev;
  return {
    dayIndex: num(raw.dayIndex, dayIndex, { min: -100000, max: 100000, int: true }),
    today: raw.dayIndex === dayIndex ? today : rollWeatherForDay(dayIndex, time.season, prev),
    prev,
  };
}

function normalizeCampaign(raw: unknown): CampaignState {
  const r = isRec(raw) ? raw : {};
  const active = r.activeUntilDay;
  return {
    activeUntilDay:
      typeof active === 'number' && Number.isFinite(active) ? Math.round(active) : null,
    cooldownUntilDay: num(r.cooldownUntilDay, 0, { min: -100000, max: 100000, int: true }),
    startedOnDay: typeof r.startedOnDay === 'number' && Number.isFinite(r.startedOnDay) ? Math.round(r.startedOnDay) : null,
  };
}

function normalizeMarketing(raw: unknown): MarketingState {
  const init = createInitialMarketing();
  if (!isRec(raw)) return init;
  const dayOrNull = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
  const ids: CampaignId[] = ['flyer', 'sns', 'influencer', 'cruise'];
  const shopAds: ShopAdState[] = Array.isArray(raw.shopAds)
    ? raw.shopAds
        .filter(isRec)
        .map((ad) => ({
          shopId: str(ad.shopId, ''),
          untilDay: num(ad.untilDay, 0, { min: -100000, max: 100000, int: true }),
          startedOnDay: num(ad.startedOnDay, 0, { min: -100000, max: 100000, int: true }),
          cost: num(ad.cost, 0, { min: 0 }),
        }))
        .filter((ad) => ad.shopId.length > 0)
        .slice(0, 40)
    : [];
  const out: MarketingState = {
    flyer: normalizeCampaign(raw.flyer),
    sns: normalizeCampaign(raw.sns),
    influencer: normalizeCampaign(raw.influencer),
    cruise: normalizeCampaign(raw.cruise),
    todayAdSpend: num(raw.todayAdSpend, 0, { min: 0 }),
    todayExtraSales: num(raw.todayExtraSales, 0, { min: 0 }),
    totalAdSpend: num(raw.totalAdSpend, 0, { min: 0 }),
    influencerVisitDay: dayOrNull(raw.influencerVisitDay),
    cruiseDay: dayOrNull(raw.cruiseDay),
    cruiseDoneDay: dayOrNull(raw.cruiseDoneDay),
    shopAds,
  };
  for (const id of ids) {
    if (!isRec(raw[id])) out[id] = init[id];
  }
  return out;
}

function normalizeFlow(raw: unknown): FlowState {
  if (!isRec(raw)) return createInitialFlow();
  const mode = raw.mode === 'rush' || raw.mode === 'slump' ? raw.mode : 'none';
  return {
    mode,
    activeUntilDay: num(raw.activeUntilDay, 0, { min: -100000, max: 100000, int: true }),
    cooldownUntilDay: num(raw.cooldownUntilDay, 0, { min: -100000, max: 100000, int: true }),
    startedOnDay:
      typeof raw.startedOnDay === 'number' && Number.isFinite(raw.startedOnDay) ? Math.round(raw.startedOnDay) : null,
  };
}

const isTouchKind = (value: unknown): value is TouchEventKind =>
  value === 'shell' || value === 'fish' || value === 'gull' || value === 'crate';

function normalizeTouchEvent(value: unknown, index: number): TouchEventItem | null {
  if (!isRec(value) || !isTouchKind(value.kind)) return null;
  return {
    id: num(value.id, index + 1, { min: 1, max: 999999, int: true }),
    kind: value.kind,
    x: num(value.x, 5.5, { min: 0, max: 80 }),
    y: num(value.y, 5.5, { min: 0, max: 80 }),
    bornMinute: num(value.bornMinute, DAY_START_MINUTE, { min: 0, max: DAY_END_MINUTE, int: true }),
    expiresMinute: num(value.expiresMinute, DAY_END_MINUTE, { min: 0, max: DAY_END_MINUTE + 600, int: true }),
    coin: num(value.coin, 20, { min: 0, max: 1000, int: true }),
    warmth: num(value.warmth, 0, { min: 0, max: 10, int: true }),
    wood: num(value.wood, 0, { min: 0, max: 10, int: true }),
    stone: num(value.stone, 0, { min: 0, max: 10, int: true }),
  };
}

function normalizeTouch(raw: unknown, minute: number): TouchState {
  const fallback = createInitialTouch(minute);
  if (!isRec(raw)) return fallback;
  const events = TOUCH_EVENTS_ENABLED && Array.isArray(raw.events)
    ? raw.events.map(normalizeTouchEvent).filter((e): e is TouchEventItem => e !== null).slice(0, 3)
    : [];
  return {
    events,
    nextAtMinute: num(raw.nextAtMinute, fallback.nextAtMinute, { min: 0, max: DAY_END_MINUTE + 600, int: true }),
    nextId: num(raw.nextId, 1, { min: 1, int: true }),
    rolls: num(raw.rolls, 0, { min: 0, int: true }),
  };
}


/* ---------- Phase 10 — 메타(봉봉 스타·특전·회차) · 자동화 · 군도 ---------- */

function normalizeMeta(raw: unknown): GameMeta {
  const init = createInitialMeta();
  if (!isRec(raw)) return init;
  const perksRaw = isRec(raw.perks) ? raw.perks : {};
  const perks = {} as Record<PerkId, number>;
  for (const id of PERK_ORDER) {
    perks[id] = num(perksRaw[id], 0, { min: 0, max: PERK_MAX_LEVEL, int: true });
  }
  return {
    stars: num(raw.stars, 0, { min: 0, max: 9999, int: true }),
    perks,
    round: num(raw.round, 1, { min: 1, max: 99, int: true }),
    endings: num(raw.endings, 0, { min: 0, max: 9999, int: true }),
    endingSeenRound: num(raw.endingSeenRound, 0, { min: 0, max: 99, int: true }),
  };
}

function normalizeAutomation(raw: unknown): AutomationState {
  const init = createInitialAutomation();
  if (!isRec(raw)) return init;
  const ao = isRec(raw.autoOrder) ? raw.autoOrder : {};
  const rb = isRec(raw.robot) ? raw.robot : {};
  return {
    autoOrder: { owned: bool(ao.owned, false), enabled: bool(ao.enabled, false) },
    robot: {
      owned: bool(rb.owned, false),
      enabled: bool(rb.enabled, false),
      x: num(rb.x, init.robot.x, { min: 0, max: 80 }),
      y: num(rb.y, init.robot.y, { min: 0, max: 80 }),
      lastCleanMinute:
        typeof rb.lastCleanMinute === 'number' && Number.isFinite(rb.lastCleanMinute)
          ? Math.round(rb.lastCleanMinute)
          : null,
    },
    autoOrderCount: num(raw.autoOrderCount, 0, { min: 0, int: true }),
    autoOrderSpent: num(raw.autoOrderSpent, 0, { min: 0 }),
    robotCleaned: num(raw.robotCleaned, 0, { min: 0, int: true }),
  };
}

function normalizeArchipelago(raw: unknown): ArchipelagoState | null {
  if (!isRec(raw)) return null;
  if (!Array.isArray(raw.islets) || !isRec(raw.stops)) return null;
  const islets = raw.islets
    .filter(isRec)
    .map((it, index) => ({
      id: str(it.id, `islet-${index + 1}`),
      x: num(it.x, 1, { min: 0, max: 80, int: true }),
      y: num(it.y, 1, { min: 0, max: 80, int: true }),
      w: num(it.w, 4, { min: 1, max: 8, int: true }),
      h: num(it.h, 4, { min: 1, max: 8, int: true }),
      bridge: bool(it.bridge, false),
      shuttle: bool(it.shuttle, false),
    }));
  const bridgeIds = Array.isArray(raw.bridgeIds) ? raw.bridgeIds.filter((v): v is string => typeof v === 'string') : [];
  const main = str(raw.stops.main, '');
  const islet = str(raw.stops.islet, '');
  if (!main || !islet) return null;
  const sh = isRec(raw.shuttle) ? raw.shuttle : {};
  const phase = sh.phase === 'out' || sh.phase === 'back' ? sh.phase : 'idle';
  return {
    islets,
    bridgeIds,
    stops: { main, islet },
    shuttle: {
      phase,
      timer: num(sh.timer, 0, { min: 0, max: 60, int: true }),
      trips: num(sh.trips, 0, { min: 0, int: true }),
      lastDepartMinute:
        typeof sh.lastDepartMinute === 'number' && Number.isFinite(sh.lastDepartMinute) ? Math.round(sh.lastDepartMinute) : null,
    },
  };
}

/** Phase 13 — 자원 6종 보관함 · 일꾼 · 업그레이드 정규화 */
function normalizeStore(raw: unknown, fallback: Record<ResourceKind6, number>): Record<ResourceKind6, number> {
  const r = isRec(raw) ? raw : {};
  const out = { ...fallback };
  for (const k of RESOURCE_ORDER) out[k] = num(r[k], fallback[k], { min: 0, int: true });
  return out;
}

function normalizeWorker(value: unknown, index: number): GatherWorker | null {
  if (!isRec(value)) return null;
  const focusOk = RESOURCE_ORDER.includes(value.focus as ResourceKind6);
  const focus: GatherWorker['focus'] = value.focus === 'clean' ? 'clean' : focusOk ? (value.focus as ResourceKind6) : 'wood';
  const phase =
    value.phase === 'idle' || value.phase === 'toCampfire' || value.phase === 'warm' || value.phase === 'toNode' || value.phase === 'gather' || value.phase === 'wait' || value.phase === 'toWarehouse' || value.phase === 'unload' || value.phase === 'deposit' || value.phase === 'toPoint' || value.phase === 'patrol' || value.phase === 'toTrash' || value.phase === 'sweep'
      ? value.phase
      : 'toNode';
  const route = Array.isArray(value.route)
    ? value.route
        .filter(isRec)
        .map((p) => ({ x: num(p.x, 0, { min: -8, max: 80 }), y: num(p.y, 0, { min: -8, max: 80 }) }))
        .slice(0, 400)
    : [];
  const carryKind = RESOURCE_ORDER.includes(value.carryKind as ResourceKind6)
    ? (value.carryKind as ResourceKind6)
    : null;
  return {
    id: str(value.id, `worker-${index + 1}`),
    focus,
    phase,
    gx: num(value.gx, 14.5, { min: -8, max: 80 }),
    gy: num(value.gy, 15.5, { min: -8, max: 80 }),
    tx: num(value.tx, 14.5, { min: -8, max: 80 }),
    ty: num(value.ty, 15.5, { min: -8, max: 80 }),
    route,
    wp: num(value.wp, 0, { min: 0, max: 400, int: true }),
    timer: num(value.timer, 0, { min: 0, max: 600, int: true }),
    carryKind,
    carry: num(value.carry, 0, { min: 0, max: 100, int: true }),
    nodeId: typeof value.nodeId === 'string' && value.nodeId ? value.nodeId : null,
    hold: isRec(value.hold) ? { x: num(value.hold.x, 0, { min: 0, max: 80, int: true }), y: num(value.hold.y, 0, { min: 0, max: 80, int: true }) } : null,
    ...(typeof value.waitSince === 'number' && Number.isFinite(value.waitSince)
      ? { waitSince: Math.max(0, Math.round(value.waitSince)) }
      : {}),
    ...(focus === 'clean' && typeof value.cleanTargetId === 'string' && value.cleanTargetId
      ? { cleanTargetId: value.cleanTargetId }
      : {}),
  };
}

function normalizeGather(raw: unknown): GatherState {
  const init = createInitialGather();
  if (!isRec(raw)) return init;
  const parsedWorkers = Array.isArray(raw.workers)
    ? raw.workers.map(normalizeWorker).filter((w): w is GatherWorker => w !== null).slice(0, MAX_WORKERS)
    : init.workers;
  // 스타크래프트식 다중 배치 — 같은 노드에 여러 일꾼이 배정·대기할 수 있으므로 옛 저장의 중복 배치도 그대로 살린다.
  // (한 노드에 동시에 게이지를 채우는 활성 채취자는 1명뿐 — 첫 틱에 advanceGather 가 대기열로 정리한다)
  const workers = parsedWorkers.length > 0 ? parsedWorkers : init.workers;
  // 자원 6종별 채취 강화 — 새 저장은 `resourceLv`, 옛 저장(통합 `gatherSpeedLv`)은 그 레벨을 6종에 그대로 물려준다
  // ( "채취강화는 자원별로" 개편 — 기존에 올려 둔 강화 손실 없음 )
  const legacySpeedLv = num(raw.gatherSpeedLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true });
  const rawResourceLv = isRec(raw.resourceLv) ? raw.resourceLv : {};
  const resourceLvOf = (kind: string) => num(rawResourceLv[kind], legacySpeedLv, { min: 1, max: MAX_GATHER_LEVEL, int: true });
  const resourceLv = {
    wood: resourceLvOf('wood'),
    stone: resourceLvOf('stone'),
    iron: resourceLvOf('iron'),
    gold: resourceLvOf('gold'),
    veggie: resourceLvOf('veggie'),
    fish: resourceLvOf('fish'),
  };
  return {
    store: normalizeStore(raw.store, init.store),
    resourceLv,
    carryLv: num(raw.carryLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true }),
    workerSpeedLv: num(raw.workerSpeedLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true }),
    shopSpeedLv: num(raw.shopSpeedLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true }),
    shopRevenueLv: num(raw.shopRevenueLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true }),
    marketingLv: num(raw.marketingLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true }),
    boatLv: num(raw.boatLv, 1, { min: 1, max: MAX_GATHER_LEVEL, int: true }),
    workers,
    nextWorkerNo: num(raw.nextWorkerNo, Math.max(init.nextWorkerNo, workers.length + 1), { min: 1, max: 999, int: true }),
    totalGathered: normalizeStore(raw.totalGathered, init.totalGathered),
  };
}

function normalizeAppeal(raw: unknown): number {
  const v = num(raw, APPEAL_START, { min: APPEAL_MIN, max: APPEAL_MAX });
  return Math.round(v * 100) / 100;
}

/** 건물 사각형이 다른 건물과 타일로 겹치는가 (ignore 는 빼고 검사) */
function buildingRectHits(buildings: Building[], x: number, y: number, w: number, h: number, ignore?: Building): boolean {
  for (const b of buildings) {
    if (b === ignore) continue;
    if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return true;
  }
  return false;
}

/** 건물을 놓을 수 있는 빈 타일 사각형을 찾는다 — prefer → from 주변 나선 순 · 모닥불 옆 1칸은 피한다 */
function findFreeRectNear(
  island: IslandGrid,
  buildings: Building[],
  nodes: ResourceNode[],
  w: number,
  h: number,
  from: { x: number; y: number },
  prefer?: { x: number; y: number },
): { x: number; y: number } | null {
  const campfires = buildings.filter((b) => b.kind === 'campfire');
  const fits = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x + w > island.width || y + h > island.height) return false;
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        if (island.tiles[y + j]?.[x + i] === 'water') return false;
      }
    }
    if (buildingRectHits(buildings, x, y, w, h)) return false;
    for (const n of nodes) {
      if (n.x >= x && n.x < x + w && n.y >= y && n.y < y + h) return false;
    }
    for (const cf of campfires) {
      // 모닥불 타일과 그 주변 1칸(3×3)에는 건물이 겹쳐 그려지므로 비워 둔다
      if (x < cf.x + cf.w + 1 && x + w > cf.x - 1 && y < cf.y + cf.h + 1 && y + h > cf.y - 1) return false;
    }
    return true;
  };
  if (prefer && fits(prefer.x, prefer.y)) return prefer;
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let y = 0; y <= island.height - h; y += 1) {
    for (let x = 0; x <= island.width - w; x += 1) {
      if (!fits(x, y)) continue;
      const d = Math.hypot(x - from.x, y - from.y);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

/**
 * 저장을 읽을 때 건물 겹침을 정리한다.
 *  - 옛 시작 배치의 저장고(10,11)는 모닥불(9,12) 바로 옆이라 건물 상자가 모닥불 위로 겹쳐 그려졌다 —
 *    현재 시작 자리(13,11)로 옮긴다 (이미 다른 것이 있으면 모닥불과 1칸 이상 띈 가까운 빈 자리)
 *  - 타일이 겹치는 건물은 뒤쪽 건물을 가까운 빈 자리로 옮긴다 (건물은 사라지지 않는다)
 */
function repairBuildingOverlaps(buildings: Building[], nodes: ResourceNode[], island: IslandGrid): void {
  if (buildings.length === 0) return;
  // ⓪ 옛 시작 저장고 — 모닥불과 겹쳐 보이던 자리에서 새 시작 자리로
  const starter = buildings.find((b) => b.id === 'bld-warehouse' && b.kind === 'warehouse');
  if (starter && starter.x === 10 && starter.y === 11 && starter.w === 2 && starter.h === 2) {
    const rest = buildings.filter((b) => b !== starter);
    const spot = findFreeRectNear(island, rest, nodes, starter.w, starter.h, { x: starter.x, y: starter.y }, { x: 13, y: 11 });
    if (spot) { starter.x = spot.x; starter.y = spot.y; }
  }
  // ① 타일·모닥불 주변과 겹치는 건물 — 뒤에 있는 건물부터 가까운 빈 자리로 옮긴다
  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    const others = buildings.filter((_, j) => j !== i);
    let bad = false;
    if (b.x < 0 || b.y < 0 || b.x + b.w > island.width || b.y + b.h > island.height) bad = true;
    // 2027-01-02 해안 바다 낚시터 — 발자국이 전부 바다인 낚시터는 물 위 배치가 정상이다(옮기지 않는다)
    let allWater = true;
    for (let j = 0; j < b.h; j += 1) {
      for (let k = 0; k < b.w; k += 1) {
        if (island.tiles[b.y + j]?.[b.x + k] !== 'water') allWater = false;
      }
    }
    const waterSpot = b.kind === 'fishing-spot' && allWater;
    for (let j = 0; j < b.h && !bad; j += 1) {
      for (let k = 0; k < b.w && !bad; k += 1) {
        if (island.tiles[b.y + j]?.[b.x + k] === 'water' && !waterSpot) bad = true;
      }
    }
    if (!bad && buildingRectHits(others, b.x, b.y, b.w, b.h)) bad = true;
    if (!bad && nodes.some((n) => n.x >= b.x && n.x < b.x + b.w && n.y >= b.y && n.y < b.y + b.h)) bad = true;
    if (!bad) {
      for (const cf of others) {
        if (cf.kind !== 'campfire') continue;
        if (b.x < cf.x + cf.w + 1 && b.x + b.w > cf.x - 1 && b.y < cf.y + cf.h + 1 && b.y + b.h > cf.y - 1) bad = true;
      }
    }
    if (!bad) continue;
    const spot = findFreeRectNear(island, others, nodes, b.w, b.h, { x: b.x, y: b.y });
    if (spot) { b.x = spot.x; b.y = spot.y; }
  }
}

/**
 * 상태 하나를 검사해 빠진 칸을 기본값으로 메운다.
 * 상태 자체가 객체가 아니면 null (읽지 못한 저장으로 본다).
 */
export function normalizeState(raw: unknown): IslandState | null {
  if (!isRec(raw)) return null;
  const init = createInitialState();

  const time = normalizeTime(raw.time, init.time);
  const resources = normalizeResources(raw.resources, init.resources);
  const island = normalizeIsland(raw.island, init.island);

  const buildings = (Array.isArray(raw.buildings)
    ? raw.buildings.map(normalizeBuilding).filter((b): b is Building => b !== null)
    : init.buildings
  ).filter((b) => b.kind !== 'tent'); // 텐트만 맵에서 제거 — 저장고는 자원 탭에서 지은 건물이라 유지
  // 저장고는 초반 기본 건물이 아니다 — 없어도 보충하지 않는다 (자원 탭에서 지어야 텃밭·낚시터 수확물 반납 가능)
  // 2027-01-01 — 잔량 0 노드는 맵·히트박스·목록에서 사라진다. 옛 저장에 remaining <= 0 으로
  // 남아 있으면 읽을 때 자동으로 제거한다 (새로고침해도 다시 나타나지 않는다)
  const rawNodesArr = Array.isArray(raw.nodes) ? raw.nodes : null;
  const rawHadRemaining = rawNodesArr ? rawNodesArr.some((n) => isRec(n) && typeof n.remaining === 'number') : false;
  const nodes = (rawNodesArr
    ? rawNodesArr.map(normalizeNode).filter((n): n is ResourceNode => n !== null)
    : init.nodes
  )
    .filter((n) => n.kind !== 'veggie' && n.kind !== 'fish') // 텃밭·낚시터는 자원 노드가 아니라 건설 건물 — 옛 노드는 제거
    .filter((n) => nodeRemaining(n) > 0); // 잔량 0(바닥) 노드는 제거
  // 돌·철광석·금광석은 맵에 항상 배치돼 있어야 한다 — 옛 저장에 모자라면 북동쪽 광산 구역 빈 칸에 보충
  // (단, remaining 을 기록하던 새 저장에서 0 이 되어 사라진 노드는 다시 채우지 않는다)
  const canReplenishNodes = !rawHadRemaining && !(rawNodesArr && rawNodesArr.length === 0);
  for (const kind of canReplenishNodes ? (['rock', 'iron', 'gold'] as const) : ([] as const)) {
    let have = nodes.filter((n) => n.kind === kind).length;
    if (have >= 4) continue;
    const occupied = new Set<string>();
    for (const b of buildings) for (let j = 0; j < b.h; j += 1) for (let i = 0; i < b.w; i += 1) occupied.add(`${b.x + i},${b.y + j}`);
    for (const n of nodes) occupied.add(`${n.x},${n.y}`);
    const candidates: { x: number; y: number; score: number }[] = [];
    const home = homeLand({ island, buildings });
    for (let y = 1; y < island.height - 1; y += 1) {
      for (let x = 1; x < island.width - 1; x += 1) {
        if (!home.isHome(x, y) || occupied.has(`${x},${y}`)) continue;
        // 북동쪽(광산 구역) 우선, 기존 노드와 너무 붙지 않게
        const gap = nodes.reduce((m, n) => Math.min(m, Math.max(Math.abs(n.x - x), Math.abs(n.y - y))), 99);
        candidates.push({ x, y, score: (island.width - x) + y * 1.6 - Math.min(gap, 3) * 2 });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    for (const c of candidates) {
      if (have >= 4) break;
      if (occupied.has(`${c.x},${c.y}`)) continue;
      let no = have + 1;
      let id = `node-${kind}-${no}`;
      while (nodes.some((n) => n.id === id)) { no += 1; id = `node-${kind}-${no}`; }
      nodes.push({ id, kind, x: c.x, y: c.y, variant: kind, readyOnDay: 0, remaining: NODE_CAPACITY });
      occupied.add(`${c.x},${c.y}`);
      have += 1;
    }
  }
  // 건물 겹침 정리 — 옛 저장의 모닥불·저장고 겹침을 고치고, 타일이 겹치는 건물은 빈 자리로 옮긴다
  repairBuildingOverlaps(buildings, nodes, island);
  const staff = Array.isArray(raw.staff)
    ? raw.staff.map(normalizeStaff).filter((s): s is StaffMember => s !== null)
    : init.staff;
  const inventory = normalizeInventory(raw.inventory, init.inventory);
  const reputation = normalizeReputation(raw.reputation, init.reputation);
  const reviews = Array.isArray(raw.reviews)
    ? raw.reviews.map(normalizeReview).filter((r): r is ReviewEntry => r !== null)
    : init.reviews;
  const settings = normalizeSettings(raw.settings, init.settings);
  const trash = Array.isArray(raw.trash)
    ? raw.trash.map(normalizeTrash).filter((t): t is TrashItem => t !== null).slice(0, 48)
    : init.trash;
  const market = normalizeMarket(raw.market, createInitialMarket(time));
  const recovery = normalizeRecovery(raw.recovery, init.recovery);
  const opsLog = Array.isArray(raw.opsLog)
    ? raw.opsLog.map(normalizeOpsLogEntry).filter((e): e is OpsLogEntry => e !== null).slice(0, 20)
    : init.opsLog;
  const marketing = normalizeMarketing(raw.marketing);
  const dayIndex = (time.year - 1) * 112 + ['spring', 'summer', 'autumn', 'winter'].indexOf(time.season) * 28 + (time.day - 1);
  const sim = normalizeSim(raw.sim, time.minute, dayIndex, marketing.influencerVisitDay === dayIndex);
  const weather = normalizeWeather(raw.weather, time, dayIndex);
  const flow = normalizeFlow(raw.flow);
  const touch = normalizeTouch(raw.touch, time.minute);
  const meta = normalizeMeta(raw.meta);
  const automation = normalizeAutomation(raw.automation);
  const archipelago = normalizeArchipelago(raw.archipelago);
  // Phase 13 — 자원 보관함·일꾼 · 섬 매력도
  const gatherRaw = normalizeGather(raw.gather);
  // 사라진 노드를 담당하던 일꾼은 같은 종류의 남은 노드로 자동 재할당 — 들고 있으면 먼저 저장고로(납품 후 그 노드로),
  // 같은 종류가 하나도 없을 때만 배치 해제(유휴 → 모닥불)한다.
  const liveNodeIds = new Set<string>([
    ...nodes.map((n) => n.id),
    ...buildings.filter((b) => b.kind === 'vegetable-garden' || b.kind === 'fishing-spot').map((b) => b.id),
  ]);
  const homeForTargets = homeLand({ island, buildings });
  const buildingInHome = (b: Building): boolean => isBuildingHomeConnected({ island, buildings }, b, homeForTargets);
  const nearestLiveTargetId = (focus: ResourceKind6, gx: number, gy: number): string | null => {
    if (focus === 'veggie' || focus === 'fish') {
      const want = focus === 'veggie' ? 'vegetable-garden' : 'fishing-spot';
      let best: { id: string; d: number } | null = null;
      for (const b of buildings) {
        if (b.kind !== want || !buildingInHome(b)) continue;
        const d = Math.hypot(b.x + b.w / 2 - gx, b.y + b.h / 2 - gy);
        if (!best || d < best.d) best = { id: b.id, d };
      }
      return best ? best.id : null;
    }
    const wantKind = RESOURCE_NODE_KIND[focus];
    let best: { id: string; d: number } | null = null;
    for (const n of nodes) {
      if (n.kind !== wantKind || nodeRemaining(n) <= 0) continue;
      if (!homeForTargets.isHome(n.x, n.y)) continue;
      const d = Math.hypot(n.x + 0.5 - gx, n.y + 0.5 - gy);
      if (!best || d < best.d) best = { id: n.id, d };
    }
    return best ? best.id : null;
  };
  const gather: GatherState = gatherRaw.workers.some((w) => w.nodeId && !liveNodeIds.has(w.nodeId))
    ? {
        ...gatherRaw,
        workers: gatherRaw.workers.map((w) => {
          if (!w.nodeId || liveNodeIds.has(w.nodeId)) return w;
          if (w.focus === 'clean') {
            return { ...w, nodeId: null, phase: 'patrol' as GatherWorker['phase'], route: [], wp: 0, timer: 0, waitSince: undefined, tx: w.gx, ty: w.gy };
          }
          const nextId = nearestLiveTargetId(w.focus, w.gx, w.gy);
          if (w.carry > 0 && w.carryKind) {
            // 들고 있으면 저장고로 그대로 출발 — 납품 뒤 nextId 가 있으면 그 노드로 복귀한다
            return { ...w, nodeId: nextId, phase: 'toWarehouse' as GatherWorker['phase'], route: [], wp: 0, timer: 0, waitSince: undefined };
          }
          if (!nextId) {
            return { ...w, nodeId: null, phase: 'idle' as GatherWorker['phase'], route: [], wp: 0, timer: 0, waitSince: undefined, tx: w.gx, ty: w.gy };
          }
          return { ...w, nodeId: nextId, phase: 'toNode' as GatherWorker['phase'], route: [], wp: 0, timer: 0, waitSince: undefined, tx: w.gx, ty: w.gy };
        }),
      }
    : gatherRaw;
  const appeal = normalizeAppeal(raw.appeal);
  // 2027-01-02 — 테이크아웃 카페 운영 상태
  const cafe = normalizeCafeState(raw.cafe, buildings);
  // 2027-01-02 — 나무 부두 업그레이드 Lv.1~100 (없으면 Lv.1 — 옛 세이브 호환)
  const dockUpgradeLv = num(raw.dockUpgradeLv, 1, { min: 1, max: 100, int: true });
  // 2027-01-02 — 조경 감상 누적 점수 (옛 저장에는 없다)
  const decorViewedRaw = num(raw.decorViewed, 0, { min: 0, max: 9999999 });
  const decorViewed = decorViewedRaw > 0 ? decorViewedRaw : undefined;

  // 조명은 언제나 지금 시각의 시간대(또는 미리보기 오버라이드)에서 다시 계산한다 (Phase 5)
  time.lighting = effectiveLighting(time.minute, null);

  const state: IslandState = {
    time,
    resources,
    island,
    buildings,
    nodes,
    staff,
    inventory,
    reputation,
    reviews,
    settings,
    sim,
    trash,
    market,
    recovery,
    opsLog,
    weather,
    marketing,
    flow,
    touch,
    meta,
    automation,
    archipelago,
    gather,
    appeal,
    cafe,
    dockUpgradeLv,
    ...(decorViewed !== undefined ? { decorViewed } : {}),
  };
  // 큰 섬인데 군도 정보가 없는 옛 저장이면 군도를 만들어 준다
  return ensureArchipelago(state);
}

/* ------------------------------------------------------------------ */
/* 스키마 마이그레이션 (schema_version 이 낮을 때 순차 변환)             */
/* ------------------------------------------------------------------ */

/**
 * `from` → `from + 1` 로 상태를 바꾸는 함수들.
 *  - v2 (Phase 5): 시간대 자동 조명 · 수동 미리보기(settings.lightingOverride) · 시계 재생
 *  - v3 (Phase 6): 손님 시뮬레이션 상태(state.sim) — 지금 시각 기준으로 다음 배 시간표를 채운다
 *  - v4 (Phase 7): 자재 채집 노드(state.nodes) · 돌길 타일을 1×1 stone-path 건물로 추가
 *  - v5 (Phase 8): 가게 운영 — trash · market(오늘 시세) · recovery · opsLog · sim.exitedGuests 추가
 *  - v6 (Phase 9): 마케팅 · 날씨 · 러시/급감 · 30초 터치 이벤트 · sim 특별 손님/바이럴 추가
 *  - v7 (Phase 10): meta(봉봉 스타·특전·회차) · automation(자동 발주·청소 로봇) · archipelago(Lv.7 군도) 추가
 *  - v8 (Phase 11): settings.sound 확장 — 마스터 enabled · volume · ambient · ambientVolume 추가
 *  - v10 (Phase 14): 24×24 구역 섬 센터 확장 · 외곽 자원 클러스터 보충 · 일꾼 노드 배치(nodeId)
 */
/** Phase 13 — 마이그레이션용 빈 타일 찾기 (건물·노드와 겹치지 않고 물이 아닌 곳) */
function migrationFreeSpot(
  island: Rec,
  buildings: Rec[],
  nodes: Rec[],
  w: number,
  h: number,
  prefer: 'any' | 'beach' = 'any',
): { x: number; y: number } | null {
  const W = num(island.width, 16, { min: 4, max: 80, int: true });
  const H = num(island.height, 16, { min: 4, max: 80, int: true });
  const tiles = Array.isArray(island.tiles) ? (island.tiles as unknown[]) : [];
  const terrain = (x: number, y: number): string => {
    const row = tiles[y];
    if (!Array.isArray(row)) return 'grass';
    const t = row[x];
    return typeof t === 'string' ? t : 'grass';
  };
  const occupied = (x: number, y: number): boolean => {
    for (const b of buildings) {
      const bx = num(b.x, 0, { int: true });
      const by = num(b.y, 0, { int: true });
      const bw = num(b.w, 1, { int: true });
      const bh = num(b.h, 1, { int: true });
      if (x >= bx && x < bx + bw && y >= by && y < by + bh) return true;
    }
    for (const n of nodes) {
      if (num(n.x, -1, { int: true }) === x && num(n.y, -1, { int: true }) === y) return true;
    }
    return false;
  };
  const fits = (x: number, y: number, want: 'any' | 'beach'): boolean => {
    if (x < 0 || y < 0 || x + w > W || y + h > H) return false;
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const tx = x + i;
        const ty = y + j;
        const t = terrain(tx, ty);
        if (t === 'water' || t === 'path') return false;
        if (want === 'beach' && t !== 'sand') return false;
        if (occupied(tx, ty)) return false;
      }
    }
    return true;
  };
  if (prefer === 'beach') {
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (fits(x, y, 'beach')) return { x, y };
    // v2.1.37 부터 모래 테두리가 없어졌다 — 물에 닿은 가장자리 잔디를 해안 자리로 쓴다
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const shore =
          terrain(x - 1, y) === 'water' || terrain(x + 1, y) === 'water' ||
          terrain(x, y - 1) === 'water' || terrain(x, y + 1) === 'water' ||
          x === 0 || y === 0 || x === W - 1 || y === H - 1;
        if (shore && fits(x, y, 'any')) return { x, y };
      }
    }
  }
  for (let y = 1; y < H - h; y += 1) {
    for (let x = 1; x < W - w; x += 1) {
      if (terrain(x, y) === 'grass' && fits(x, y, 'any')) return { x, y };
    }
  }
  for (let y = 0; y < H - h; y += 1) for (let x = 0; x < W - w; x += 1) if (fits(x, y, 'any')) return { x, y };
  return null;
}

const MIGRATIONS: Record<number, (state: unknown) => unknown> = {
  2: (state) => {
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    const settings: Rec = isRec(state.settings) ? { ...state.settings } : {};
    //  v1 의 settings.lighting('day' | 'evening') 은 버리고 자동 시간대 조명(null)으로 시작한다
    delete settings.lighting;
    settings.lightingOverride = null;
    next.settings = settings;
    const time: Rec = isRec(state.time) ? { ...state.time } : {};
    //  v1 저장은 늘 일시정지 상태였다 — Phase 5 부터 시계가 흐른다
    time.paused = false;
    next.time = time;
    return next;
  },
  3: (state) => {
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    if (!isRec(state.sim)) {
      const time: Rec = isRec(state.time) ? state.time : {};
      const minute =
        typeof time.minute === 'number' && Number.isFinite(time.minute)
          ? Math.min(DAY_END_MINUTE, Math.max(DAY_START_MINUTE, time.minute))
          : DAY_START_MINUTE;
      next.sim = createInitialSim(minute);
    }
    return next;
  },
  4: (state) => {
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    if (!Array.isArray(state.nodes)) next.nodes = createInitialNodes(0);
    // 기존 저장의 돌길 타일(path) 은 건물 기록이 없었으므로 1×1 stone-path 건물을 채워 준다
    const islandRec = isRec(state.island) ? state.island : null;
    const buildings: Rec[] = Array.isArray(state.buildings)
      ? (state.buildings as unknown[]).filter(isRec).map((b) => ({ ...b }))
      : [];
    if (islandRec && Array.isArray(islandRec.tiles)) {
      const covered = new Set<string>();
      for (const b of buildings) {
        const bx = typeof b.x === 'number' ? b.x : 0;
        const by = typeof b.y === 'number' ? b.y : 0;
        const bw = typeof b.w === 'number' ? b.w : 1;
        const bh = typeof b.h === 'number' ? b.h : 1;
        for (let j = 0; j < bh; j += 1) for (let i = 0; i < bw; i += 1) covered.add(`${bx + i},${by + j}`);
      }
      const rows = islandRec.tiles as unknown[];
      for (let y = 0; y < rows.length; y += 1) {
        const row = rows[y];
        if (!Array.isArray(row)) continue;
        for (let x = 0; x < row.length; x += 1) {
          if (row[x] !== 'path' || covered.has(`${x},${y}`)) continue;
          buildings.push({
            id: `bld-path-${x}-${y}`,
            kind: 'stone-path',
            name: '돌길',
            x,
            y,
            w: 1,
            h: 1,
          });
        }
      }
    }
    next.buildings = buildings;
    return next;
  },
  5: (state) => {
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    if (!Array.isArray(next.trash)) next.trash = [];
    if (!isRec(next.market)) {
      const time: Rec = isRec(state.time) ? state.time : {};
      next.market = createInitialMarket({
        season: isSeason(time.season) ? time.season : 'spring',
        day: typeof time.day === 'number' && Number.isFinite(time.day) ? Math.max(1, Math.min(28, Math.round(time.day))) : 1,
        year: typeof time.year === 'number' && Number.isFinite(time.year) ? Math.max(1, Math.round(time.year)) : 1,
      });
    }
    if (!isRec(next.recovery)) next.recovery = createInitialRecovery();
    if (!Array.isArray(next.opsLog)) next.opsLog = [];
    if (isRec(next.sim) && typeof next.sim.exitedGuests !== 'number') {
      next.sim = { ...next.sim, exitedGuests: 0 };
    }
    return next;
  },
  6: (state) => {
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    const time: Rec = isRec(state.time) ? state.time : {};
    const season = isSeason(time.season) ? time.season : 'spring';
    const day = typeof time.day === 'number' && Number.isFinite(time.day) ? Math.max(1, Math.min(28, Math.round(time.day))) : 1;
    const year = typeof time.year === 'number' && Number.isFinite(time.year) ? Math.max(1, Math.round(time.year)) : 1;
    const minute =
      typeof time.minute === 'number' && Number.isFinite(time.minute)
        ? Math.min(DAY_END_MINUTE, Math.max(DAY_START_MINUTE, Math.round(time.minute)))
        : DAY_START_MINUTE;
    const dayIndex = (year - 1) * 112 + ['spring', 'summer', 'autumn', 'winter'].indexOf(season) * 28 + (day - 1);
    if (!isRec(next.weather)) next.weather = createInitialWeather({ season, day, year });
    if (!isRec(next.marketing)) next.marketing = createInitialMarketing();
    if (!isRec(next.flow)) next.flow = createInitialFlow();
    if (!isRec(next.touch)) next.touch = createInitialTouch(minute);
    if (isRec(next.sim)) {
      const sim = { ...next.sim };
      if (!isRec(sim.todaySpecial)) sim.todaySpecial = createInitialSim(minute, dayIndex, false).todaySpecial;
      if (!isRec(sim.specialSpawned)) sim.specialSpawned = { critic: false, influencer: false };
      if (typeof sim.viralBoats !== 'number') sim.viralBoats = 0;
      next.sim = sim;
    }
    return next;
  },
  7: (state) => {
    // Phase 10 — 메타·자동화·군도 보충 (손님·배 새 필드는 normalize 가 기본값으로 메운다)
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    if (!isRec(next.meta)) next.meta = createInitialMeta();
    if (!isRec(next.automation)) next.automation = createInitialAutomation();
    if (next.archipelago === undefined) next.archipelago = null;
    return next;
  },
  8: (state) => {
    // Phase 11 — 소리 설정 확장: 기존 bgm·sfx·bgmVolume·sfxVolume 은 그대로 두고 새 칸만 채운다
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    const settings: Rec = isRec(state.settings) ? { ...state.settings } : {};
    const sound: Rec = isRec(settings.sound) ? { ...settings.sound } : {};
    if (typeof sound.enabled !== 'boolean') sound.enabled = true;
    if (typeof sound.ambient !== 'boolean') sound.ambient = true;
    if (typeof sound.volume !== 'number' || !Number.isFinite(sound.volume)) sound.volume = 100;
    if (typeof sound.ambientVolume !== 'number' || !Number.isFinite(sound.ambientVolume)) sound.ambientVolume = 60;
    settings.sound = sound;
    next.settings = settings;
    return next;
  },
  9: (state) => {
    // Phase 13 — 자원 6종 노드 · 자원 보관함 · 마케팅 사무실 · gather · appeal · shopAds
    //  · Lv.1 12×12 저장을 16×16 으로 센터 확장(기존 건물·노드·손님 좌표 보존) · 연속 수시 배 시간표로 전환
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    const islandRec = isRec(state.island) ? { ...state.island } : null;

    /* ① Lv.1 12×12 → 16×16 센터 확장 */
    let ox = 0;
    let oy = 0;
    let expanded12 = false;
    if (
      islandRec &&
      islandRec.level === 1 &&
      numeralWidth(islandRec.width) === 12 &&
      numeralWidth(islandRec.height) === 12
    ) {
      const newW = 16;
      const newH = 16;
      ox = 2;
      oy = 2;
      expanded12 = true;
      const oldTiles = Array.isArray(islandRec.tiles) ? (islandRec.tiles as unknown[]) : [];
      const oldBuildings = Array.isArray(state.buildings) ? state.buildings.filter(isRec) : [];
      const oldDock = oldBuildings.find((b) => b.kind === 'dock');
      const dx0 = oldDock ? num(oldDock.x, 5, { int: true }) : 5;
      const dy0 = oldDock ? num(oldDock.y, 11, { int: true }) : 11;
      const dw = oldDock ? num(oldDock.w, 2, { int: true }) : 2;
      const dh = oldDock ? num(oldDock.h, 1, { int: true }) : 1;
      const tiles = buildIslandTiles(newW, newH);
      for (let j = 0; j < 12; j += 1) {
        const row = Array.isArray(oldTiles[j]) ? (oldTiles[j] as unknown[]) : [];
        for (let i = 0; i < 12; i += 1) {
          const t = row[i];
          if (t !== 'grass' && t !== 'path') continue;
          // 부두가 덮고 있던 타일은 새 부두 자리로 옮기므로 옛 자리는 잔디로 둔다
          if (i >= dx0 && i < dx0 + dw && j >= dy0 && j < dy0 + dh) continue;
          tiles[j + oy][i + ox] = t;
        }
      }
      islandRec.width = newW;
      islandRec.height = newH;
      islandRec.tiles = tiles;
      // 한 칸씩 산 땅 좌표(v2.1.31+)도 함께 센터 이동
      if (Array.isArray(islandRec.reclaimedTiles)) {
        islandRec.reclaimedTiles = (islandRec.reclaimedTiles as unknown[])
          .filter((v): v is string => typeof v === 'string' && /^\d+,\d+$/.test(v))
          .map((k) => {
            const [x, y] = k.split(',').map(Number);
            return `${x + ox},${y + oy}`;
          });
      }
      next.island = islandRec;

      const buildings = Array.isArray(state.buildings) ? state.buildings.filter(isRec).map((b) => ({ ...b })) : [];
      next.buildings = buildings.map((b) =>
        b.kind === 'dock'
          ? { ...b, x: 7, y: 15, w: 2, h: 1 }
          : { ...b, x: num(b.x, 0, { int: true }) + ox, y: num(b.y, 0, { int: true }) + oy },
      );
      const nodes = Array.isArray(state.nodes) ? state.nodes.filter(isRec).map((n) => ({ ...n })) : [];
      next.nodes = nodes.map((n) => ({ ...n, x: num(n.x, 0, { int: true }) + ox, y: num(n.y, 0, { int: true }) + oy }));
      if (Array.isArray(state.trash)) {
        next.trash = state.trash
          .filter(isRec)
          .map((t) => ({ ...t, x: num(t.x, 0, { int: true }) + ox, y: num(t.y, 0, { int: true }) + oy }));
      }
      if (isRec(state.sim)) {
        const sim: Rec = { ...state.sim };
        if (Array.isArray(sim.guests)) {
          sim.guests = sim.guests.filter(isRec).map((g) => ({
            ...g,
            gx: num(g.gx, 0) + ox,
            gy: num(g.gy, 0) + oy,
            tx: num(g.tx, 0) + ox,
            ty: num(g.ty, 0) + oy,
            route: undefined,
            routeGoal: undefined,
          }));
        }
        if (Array.isArray(sim.fx)) {
          sim.fx = sim.fx.filter(isRec).map((f) => ({ ...f, gx: num(f.gx, 0) + ox, gy: num(f.gy, 0) + oy }));
        }
        next.sim = sim;
      }
      if (isRec(state.automation) && isRec(state.automation.robot)) {
        const robot: Rec = { ...state.automation.robot };
        robot.x = num(robot.x, 0) + ox;
        robot.y = num(robot.y, 0) + oy;
        next.automation = { ...state.automation, robot };
      }
    }
    void expanded12;

    /* ② 보관함 · 마케팅 사무실 건물 보충 */
    const island = isRec(next.island) ? next.island : { width: 16, height: 16, tiles: [] };
    const buildings: Rec[] = Array.isArray(next.buildings) ? next.buildings.filter(isRec).map((b) => ({ ...b })) : [];
    next.buildings = buildings;

    /* ③ 자원 6종 노드 보충 (없는 종류만 3개씩 — 나무·돌은 기존 것 유지) */
    const nodes: Rec[] = Array.isArray(next.nodes)
      ? next.nodes.filter(isRec).map((n) => ({ ...n, readyOnDay: 0 }))
      : createInitialNodes(0).map((n) => ({ ...n }));
    const haveKinds = new Set(nodes.map((n) => n.kind));
    const addKinds: Array<{ kind: ResourceNode['kind']; variant: string }> = [
      { kind: 'iron', variant: 'iron' },
      { kind: 'gold', variant: 'gold' },
    ];
    for (const add of addKinds) {
      if (haveKinds.has(add.kind)) continue;
      for (let k = 0; k < 3; k += 1) {
        const spot = migrationFreeSpot(island, buildings, nodes, 1, 1, add.kind === 'fish' ? 'beach' : 'any');
        if (!spot) break;
        nodes.push({
          id: `node-${add.kind}-m${k + 1}`,
          kind: add.kind,
          x: spot.x,
          y: spot.y,
          variant: add.variant,
          readyOnDay: 0,
        });
      }
    }
    next.nodes = nodes;

    /* ④ gather · appeal · marketing.shopAds */
    if (!isRec(next.gather)) {
      const wh = buildings.find((b) => b.kind === 'warehouse');
      const start = wh
        ? { x: num(wh.x, 10, { int: true }) + 0.5, y: num(wh.y, 9, { int: true }) + num(wh.h, 2, { int: true }) + 0.5 }
        : { x: 10.5, y: 11.5 };
      next.gather = createInitialGather(start);
    }
    if (typeof next.appeal !== 'number' || !Number.isFinite(next.appeal)) next.appeal = APPEAL_START;
    const marketing: Rec = isRec(next.marketing) ? { ...next.marketing } : { ...createInitialMarketing() };
    if (!Array.isArray(marketing.shopAds)) marketing.shopAds = [];
    next.marketing = marketing;

    /* ⑤ 수시 배 시간표를 Phase 13 연속 시간표로 전환 (지난 배를 몰아 부르지 않는다) */
    if (isRec(next.sim)) {
      const time = isRec(next.time) ? next.time : {};
      const minute = typeof time.minute === 'number' && Number.isFinite(time.minute) ? time.minute : 360;
      let nextAt: number | null = CONTINUOUS_FIRST_MINUTE;
      if (minute >= CONTINUOUS_FIRST_MINUTE) {
        nextAt = CONTINUOUS_FIRST_MINUTE + (Math.floor((minute - CONTINUOUS_FIRST_MINUTE) / CONTINUOUS_INTERVAL) + 1) * CONTINUOUS_INTERVAL;
      }
      if (nextAt !== null && nextAt > CONTINUOUS_LAST_MINUTE) nextAt = null;
      next.sim = { ...next.sim, nextOccasionalMinute: nextAt };
    }
    return next;
  },
  10: (state) => {
    // Phase 14 — RTS 자원 채취 · 24×24 구역 섬 · 노드별 일꾼 배치 · 다중 자원 보관소 (레벨 단계 없음)
    //  ① 24×24 보다 작은 섬(v9 16×16 등)을 센터 유지 + 사방 확장 → 24×24 로 (기존 건물·코인·재고·직원·리뷰 100% 보존)
    //  ② 부두를 새 남쪽 해안 중앙으로 옮기고, 부두 ↔ 기존 돌길 사이를 돌길로 이어 준다
    //  ③ 새 외곽 구역(숲·광산·텃밭·낚시터)에 자원 클러스터를 목표 수까지 안전 보충 (기존 노드 유지)
    //  ④ 일꾼마다 담당 노드(nodeId)를 배정 (옛 '집중 자원' → 그 자원의 가장 가까운 노드)
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    const islandRec = isRec(state.island) ? { ...state.island } : null;
    let expanded = false;
    let ox = 0;
    let oy = 0;
    let newW = 16;
    let newH = 16;
    let oldW = 16;
    let oldH = 16;

    if (islandRec) {
      oldW = num(islandRec.width, 16, { min: 4, max: 80, int: true });
      oldH = num(islandRec.height, 16, { min: 4, max: 80, int: true });
      // Phase 14 — 24×24 보다 작은 섬(v9 16×16 · 옛 12×12)을 중앙 유지 + 사방 확장으로 24×24 로 (레벨 없음)
      // 24×24 보다 큰 저장(옛 확장 저장 · 땅을 많이 산 저장)은 그대로 둔다 — 구역은 중앙 기준이라 어디서든 맞는다
      newW = Math.max(oldW, 24);
      newH = Math.max(oldH, 24);
      if (newW !== oldW || newH !== oldH) {
        expanded = true;
        ox = Math.floor((newW - oldW) / 2);
        oy = Math.floor((newH - oldH) / 2);
        const oldTiles = Array.isArray(islandRec.tiles) ? (islandRec.tiles as unknown[]) : [];
        const tiles = buildIslandTiles(newW, newH);
        for (let j = 0; j < oldH; j += 1) {
          const row = Array.isArray(oldTiles[j]) ? (oldTiles[j] as unknown[]) : [];
          for (let i = 0; i < oldW; i += 1) {
            const t = row[i];
            if (t !== 'grass' && t !== 'path' && t !== 'sand') continue;
            const nx = i + ox;
            const ny = j + oy;
            if (nx >= 0 && ny >= 0 && nx < newW && ny < newH) tiles[ny][nx] = t;
          }
        }
        islandRec.width = newW;
        islandRec.height = newH;
        islandRec.tiles = tiles;
        islandRec.originX = num(islandRec.originX, 0, { min: -4096, max: 4096, int: true }) - ox;
        islandRec.originY = num(islandRec.originY, 0, { min: -4096, max: 4096, int: true }) - oy;
        if (Array.isArray(islandRec.reclaimedTiles)) {
          islandRec.reclaimedTiles = (islandRec.reclaimedTiles as unknown[])
            .filter((v): v is string => typeof v === 'string' && /^\d+,\d+$/.test(v))
            .map((k) => {
              const [x, y] = k.split(',').map(Number);
              return `${x + ox},${y + oy}`;
            });
        }
        next.island = islandRec;

        // 건물 — 부두는 새 남쪽 해안 중앙으로, 나머지는 센터 이동
        const newDockX = Math.floor(newW / 2) - 1;
        const newDockY = newH - 1;
        const oldBuildings = Array.isArray(state.buildings) ? state.buildings.filter(isRec) : [];
        const oldDock = oldBuildings.find((b) => b.kind === 'dock');
        const buildings: Rec[] = oldBuildings.map((b) =>
          b.kind === 'dock'
            ? { ...b, x: newDockX, y: newDockY, w: 2, h: 1 }
            : { ...b, x: num(b.x, 0, { min: 0, max: 80, int: true }) + ox, y: num(b.y, 0, { min: 0, max: 80, int: true }) + oy },
        );
        const nodes: Rec[] = Array.isArray(state.nodes)
          ? state.nodes.filter(isRec).map((n) => ({
              ...n,
              x: num(n.x, 0, { min: 0, max: 80, int: true }) + ox,
              y: num(n.y, 0, { min: 0, max: 80, int: true }) + oy,
              readyOnDay: 0,
            }))
          : createInitialNodes(0).map((n) => ({ ...n }));

        // 부두 ↔ 기존 돌길 연결 — 옛 부두가 있던 줄부터 새 부두 바로 위까지 돌길 타일 + stone-path 건물
        if (oldDock) {
          const taken = new Set<string>();
          for (const b of buildings) {
            const bx = num(b.x, 0, { int: true });
            const by = num(b.y, 0, { int: true });
            const bw = num(b.w, 1, { int: true });
            const bh = num(b.h, 1, { int: true });
            for (let j = 0; j < bh; j += 1) for (let i = 0; i < bw; i += 1) taken.add(`${bx + i},${by + j}`);
          }
          for (const n of nodes) taken.add(`${num(n.x, -1, { int: true })},${num(n.y, -1, { int: true })}`);
          const startY = num(oldDock.y, oldH - 1, { int: true }) + oy;
          for (let y = startY; y < newDockY; y += 1) {
            if (y < 0 || y >= newH || newDockX < 0 || newDockX >= newW) continue;
            if (taken.has(`${newDockX},${y}`)) continue;
            tiles[y][newDockX] = 'path';
            buildings.push({ id: `bld-path-${newDockX}-${y}`, kind: 'stone-path', name: '돌길', x: newDockX, y, w: 1, h: 1 });
            taken.add(`${newDockX},${y}`);
          }
          // 옛 부두가 덮고 있던 자리(센터 이동된 줄)는 잔디로 — 위에서 옛 부두 타일은 복사되지 않았지만 안전하게
          const oldDockX = num(oldDock.x, 0, { int: true }) + ox;
          const oldDockY = num(oldDock.y, 0, { int: true }) + oy;
          if (oldDockY >= 0 && oldDockY < newH) {
            for (let i = 0; i < 2; i += 1) {
              const tx = oldDockX + i;
              if (tx >= 0 && tx < newW && tiles[oldDockY][tx] === 'water') tiles[oldDockY][tx] = 'grass';
            }
          }
        }
        next.buildings = buildings;
        next.nodes = nodes;

        if (Array.isArray(state.trash)) {
          next.trash = state.trash.filter(isRec).map((t) => ({
            ...t,
            x: num(t.x, 0, { int: true }) + ox,
            y: num(t.y, 0, { int: true }) + oy,
          }));
        }
        if (isRec(state.sim)) {
          const sim: Rec = { ...state.sim };
          if (Array.isArray(sim.guests)) {
            sim.guests = sim.guests.filter(isRec).map((g) => ({
              ...g,
              gx: num(g.gx, 0) + ox,
              gy: num(g.gy, 0) + oy,
              tx: num(g.tx, 0) + ox,
              ty: num(g.ty, 0) + oy,
              route: undefined,
              routeGoal: undefined,
            }));
          }
          if (Array.isArray(sim.fx)) {
            sim.fx = sim.fx.filter(isRec).map((f) => ({ ...f, gx: num(f.gx, 0) + ox, gy: num(f.gy, 0) + oy }));
          }
          next.sim = sim;
        }
        if (isRec(state.touch) && Array.isArray(state.touch.events)) {
          next.touch = {
            ...state.touch,
            events: state.touch.events.filter(isRec).map((e) => ({
              ...e,
              x: num(e.x, 0) + ox,
              y: num(e.y, 0) + oy,
            })),
          };
        }
        if (isRec(state.automation) && isRec(state.automation.robot)) {
          const robot: Rec = { ...state.automation.robot };
          robot.x = num(robot.x, 0) + ox;
          robot.y = num(robot.y, 0) + oy;
          next.automation = { ...state.automation, robot };
        }
        if (isRec(state.gather) && Array.isArray(state.gather.workers)) {
          next.gather = {
            ...state.gather,
            workers: state.gather.workers.filter(isRec).map((w) => ({
              ...w,
              gx: num(w.gx, 0) + ox,
              gy: num(w.gy, 0) + oy,
              tx: num(w.tx, 0) + ox,
              ty: num(w.ty, 0) + oy,
              route: [],
              wp: 0,
            })),
          };
        }
      }
    }

    /* ② 자원 보관함(시작 보관소) · 마케팅 사무실은 v9 에서 이미 있다 — 없을 때만 보충 */
    const islandNow = isRec(next.island)
      ? (next.island as Rec)
      : { width: newW, height: newH, tiles: buildIslandTiles(newW, newH) };
    const rawW = num(islandNow.width, newW, { min: 4, max: 80, int: true });
    const rawH = num(islandNow.height, newH, { min: 4, max: 80, int: true });
    const buildingsNow: Rec[] = Array.isArray(next.buildings) ? next.buildings.filter(isRec).map((b) => ({ ...b })) : [];
    let nodesNow: Rec[] = Array.isArray(next.nodes) ? next.nodes.filter(isRec).map((n) => ({ ...n })) : [];

    /* ③ 새 외곽 구역에 자원 클러스터 안전 보충 (확장한 경우 · 기존 노드는 그대로 유지) */
    if (expanded) {
      const rects = zoneRects(rawW, rawH);
      const zoneOfResource: Record<string, keyof typeof rects> = {
        wood: 'forest',
        stone: 'mine',
        iron: 'mine',
        gold: 'mine',
        fish: 'fish',
      };
      const kindToResource: Record<string, string> = {
        tree: 'wood',
        rock: 'stone',
        iron: 'iron',
        gold: 'gold',
        fish: 'fish',
      };
      const usedIds = new Set(nodesNow.map((n) => String(n.id ?? '')));
      const taken = new Set<string>();
      for (const b of buildingsNow) {
        const bx = num(b.x, 0, { int: true });
        const by = num(b.y, 0, { int: true });
        const bw = num(b.w, 1, { int: true });
        const bh = num(b.h, 1, { int: true });
        for (let j = 0; j < bh; j += 1) for (let i = 0; i < bw; i += 1) taken.add(`${bx + i},${by + j}`);
      }
      for (const n of nodesNow) taken.add(`${num(n.x, -1, { int: true })},${num(n.y, -1, { int: true })}`);
      const tilesNow = Array.isArray(islandNow.tiles) ? (islandNow.tiles as unknown[]) : [];
      const terrainAt = (x: number, y: number): string => {
        const row = tilesNow[y];
        if (!Array.isArray(row)) return 'water';
        const t = row[x];
        return typeof t === 'string' ? t : 'water';
      };
      // 기존 노드와 너무 붙지 않게 (체비쇼프 거리 2 이상) 먼저, 부족하면 완화
      const farFromNodes = (x: number, y: number, minGap: number): boolean =>
        nodesNow.every((n) => {
          const nx = num(n.x, -99, { int: true });
          const ny = num(n.y, -99, { int: true });
          return Math.max(Math.abs(nx - x), Math.abs(ny - y)) >= minGap;
        });
      const usedZoneTiles = new Set<string>();
      for (const kind of ['tree', 'rock', 'iron', 'gold'] as const) {
        const res = kindToResource[kind];
        const target = NODE_TARGETS[res as keyof typeof NODE_TARGETS] ?? 0;
        let have = nodesNow.filter((n) => n.kind === kind).length;
        if (have >= target) continue;
        const rect = rects[zoneOfResource[res]];
        // 바깥 띠(옛 섬 바깥 = 새 외곽) 우선 → 구역 안 전체
        const inOld = (x: number, y: number) => x >= ox && x < ox + oldW && y >= oy && y < oy + oldH;
        const candidates: { x: number; y: number; outer: number }[] = [];
        for (let y = rect.y0; y <= rect.y1; y += 1) {
          for (let x = rect.x0; x <= rect.x1; x += 1) {
            if (x < 0 || y < 0 || x >= rawW || y >= rawH) continue;
            const t = terrainAt(x, y);
            if (t === 'water' || t === 'path') continue;
            if (taken.has(`${x},${y}`)) continue;
            if (x === 0 && y === 0) continue;
            if (x === rawW - 1 && y === 0) continue;
            if (x === 0 && y === rawH - 1) continue;
            if (x === rawW - 1 && y === rawH - 1) continue;
            candidates.push({ x, y, outer: inOld(x, y) ? 1 : 0 });
          }
        }
        candidates.sort((a, b) => a.outer - b.outer || a.y - b.y || a.x - b.x);
        // 구역 안에서 고르게 퍼지게 — 이미 고른 새 노드 수를 기준으로 간격 두고 선택
        for (const minGap of [3, 2, 1]) {
          for (const c of candidates) {
            if (have >= target) break;
            const key = `${c.x},${c.y}`;
            if (usedZoneTiles.has(key)) continue;
            if (taken.has(key)) continue;
            if (minGap > 1 && !farFromNodes(c.x, c.y, minGap)) continue;
            if (minGap > 1 && [...usedZoneTiles].some((k) => {
              const [ux, uy] = k.split(',').map(Number);
              return Math.max(Math.abs(ux - c.x), Math.abs(uy - c.y)) < minGap;
            })) continue;
            let mNo = 1;
            let id = `node-${kind}-m${mNo}`;
            while (usedIds.has(id)) {
              mNo += 1;
              id = `node-${kind}-m${mNo}`;
            }
            usedIds.add(id);
            usedZoneTiles.add(key);
            taken.add(key);
            nodesNow.push({
              id,
              kind,
              x: c.x,
              y: c.y,
              variant: kind === 'tree' ? (have % 2 === 0 ? 'pine' : 'round') : kind,
              readyOnDay: 0,
            });
            have += 1;
          }
          if (have >= target) break;
        }
      }
    }
    next.buildings = buildingsNow;
    next.nodes = nodesNow;

    /* ④ 일꾼 → 담당 노드(nodeId) 배정: 옛 '집중 자원(focus)' 의 가장 가까운 노드 */
    const wh = buildingsNow.find((b) => b.kind === 'warehouse');
    const startPt = wh
      ? {
          x: num(wh.x, 10, { int: true }) + num(wh.w, 2, { int: true }) / 2,
          y: num(wh.y, 9, { int: true }) + num(wh.h, 2, { int: true }) + 0.5,
        }
      : { x: rawW / 2, y: rawH / 2 };
    const kindForRes: Record<string, string> = {
      wood: 'tree',
      stone: 'rock',
      iron: 'iron',
      gold: 'gold',
      fish: 'fish',
    };
    const cleanNodes = nodesNow.map((n) => ({
      id: String(n.id ?? ''),
      kind: String(n.kind ?? 'tree'),
      x: num(n.x, 0, { int: true }),
      y: num(n.y, 0, { int: true }),
      variant: String(n.variant ?? 'round'),
      readyOnDay: 0,
    }));
    const gRaw = isRec(next.gather) ? next.gather : null;
    if (!gRaw) {
      next.gather = createInitialGather(startPt, cleanNodes as unknown as ResourceNode[]);
    } else {
      const workersRaw: Rec[] = Array.isArray(gRaw.workers) ? gRaw.workers.filter(isRec) : [];
      const workers = workersRaw.map((w, idx) => {
        const copy: Rec = { ...w };
        const wx = num(w.gx, startPt.x);
        const wy = num(w.gy, startPt.y);
        const focus = typeof w.focus === 'string' && focusKeyOk(w.focus) ? w.focus : 'wood';
        copy.focus = focus;
        let nodeId = typeof w.nodeId === 'string' && cleanNodes.some((n) => n.id === w.nodeId) ? w.nodeId : null;
        if (!nodeId) {
          const wantKind = kindForRes[focus] ?? 'tree';
          let best: { id: string; d: number } | null = null;
          for (const n of cleanNodes) {
            if (n.kind !== wantKind) continue;
            const d = Math.hypot(n.x + 0.5 - wx, n.y + 0.5 - wy);
            if (!best || d < best.d) best = { id: n.id, d };
          }
          nodeId = best ? best.id : null;
        }
        const carry = num(w.carry, 0, { min: 0, int: true });
        copy.nodeId = nodeId;
        copy.carry = carry;
        copy.route = [];
        copy.wp = 0;
        if (carry <= 0) {
          const wasGather = w.phase === 'gather' && !!nodeId;
          copy.phase = nodeId ? (wasGather ? 'gather' : 'toNode') : 'idle';
          copy.timer = wasGather ? num(w.timer, 1, { min: 1, max: 600, int: true }) : 0;
          copy.carryKind = null;
        } else {
          // 아직 나르는 자원이 있으면 내려놓을 때까지 그대로 진행
          copy.phase = w.phase === 'deposit' ? 'deposit' : 'toWarehouse';
        }
        if (!copy.id) copy.id = `worker-${idx + 1}`;
        return copy;
      });
      next.gather = {
        ...gRaw,
        workers,
        nextWorkerNo: num(gRaw.nextWorkerNo, Math.max(2, workers.length + 1), { min: 1, max: 999, int: true }),
      };
    }
    return next;
  },
  11: (state) => {
    // 전장의 안개 — 80×80 월드 지도: 기존 섬을 한가운데로 옮기고(모든 좌표 함께 이동),
    // 네 모서리 바다에 안개 속 자원 섬 4개를 찍는다. 땅으로 이어져야 밝혀지고 채취 가능.
    if (!isRec(state)) return state;
    const next: Rec = { ...state };
    const islandRec = isRec(state.island) ? { ...state.island } : null;
    if (!islandRec) return next;
    const oldW = num(islandRec.width, 24, { min: 4, max: WORLD_SIZE, int: true });
    const oldH = num(islandRec.height, 24, { min: 4, max: WORLD_SIZE, int: true });
    const ox = Math.floor((WORLD_SIZE - oldW) / 2);
    const oy = Math.floor((WORLD_SIZE - oldH) / 2);
    const oldTiles = Array.isArray(islandRec.tiles) ? (islandRec.tiles as unknown[]) : [];
    const tiles: TileTerrain[][] = Array.from({ length: WORLD_SIZE }, () =>
      Array.from({ length: WORLD_SIZE }, () => 'water' as TileTerrain),
    );
    for (let j = 0; j < oldH; j += 1) {
      const row = Array.isArray(oldTiles[j]) ? (oldTiles[j] as unknown[]) : [];
      for (let i = 0; i < oldW; i += 1) {
        const t = row[i];
        if (t === 'grass' || t === 'path' || t === 'sand') tiles[j + oy][i + ox] = t;
      }
    }
    stampOuterIslands(tiles);
    islandRec.width = WORLD_SIZE;
    islandRec.height = WORLD_SIZE;
    islandRec.tiles = tiles;
    islandRec.originX = num(islandRec.originX, 0, { min: -4096, max: 4096, int: true }) - ox;
    islandRec.originY = num(islandRec.originY, 0, { min: -4096, max: 4096, int: true }) - oy;
    if (Array.isArray(islandRec.reclaimedTiles)) {
      islandRec.reclaimedTiles = (islandRec.reclaimedTiles as unknown[])
        .filter((v): v is string => typeof v === 'string' && /^\d+,\d+$/.test(v))
        .map((k) => {
          const [x, y] = k.split(',').map(Number);
          return `${x + ox},${y + oy}`;
        });
    }
    next.island = islandRec;

    const shift = (v: Rec): Rec => ({
      ...v,
      x: num(v.x, 0, { int: true }) + ox,
      y: num(v.y, 0, { int: true }) + oy,
    });
    const buildings: Rec[] = Array.isArray(state.buildings) ? state.buildings.filter(isRec).map(shift) : [];
    next.buildings = buildings;
    const nodes: Rec[] = Array.isArray(state.nodes) ? state.nodes.filter(isRec).map(shift) : [];
    // 안개 섬 노드 추가 — 이미 건물·노드가 있는 칸은 건너뛴다
    const taken = new Set<string>();
    for (const b of buildings) {
      const bx = num(b.x, 0, { int: true });
      const by = num(b.y, 0, { int: true });
      const bw = num(b.w, 1, { int: true });
      const bh = num(b.h, 1, { int: true });
      for (let j = 0; j < bh; j += 1) for (let i = 0; i < bw; i += 1) taken.add(`${bx + i},${by + j}`);
    }
    for (const n of nodes) taken.add(`${num(n.x, -1, { int: true })},${num(n.y, -1, { int: true })}`);
    const usedIds = new Set(nodes.map((n) => String(n.id ?? '')));
    for (const fogNode of outerIslandNodes(NODE_CAPACITY)) {
      if (taken.has(`${fogNode.x},${fogNode.y}`) || usedIds.has(fogNode.id)) continue;
      if (tiles[fogNode.y]?.[fogNode.x] === 'water') continue;
      nodes.push({ ...fogNode });
      taken.add(`${fogNode.x},${fogNode.y}`);
    }
    next.nodes = nodes;
    if (Array.isArray(state.trash)) next.trash = state.trash.filter(isRec).map(shift);
    if (isRec(state.sim)) {
      const sim: Rec = { ...state.sim };
      if (Array.isArray(sim.guests)) {
        sim.guests = sim.guests.filter(isRec).map((g) => ({
          ...g,
          gx: num(g.gx, 0) + ox,
          gy: num(g.gy, 0) + oy,
          tx: num(g.tx, 0) + ox,
          ty: num(g.ty, 0) + oy,
          route: undefined,
          routeGoal: undefined,
        }));
      }
      if (Array.isArray(sim.fx)) {
        sim.fx = sim.fx.filter(isRec).map((f) => ({ ...f, gx: num(f.gx, 0) + ox, gy: num(f.gy, 0) + oy }));
      }
      next.sim = sim;
    }
    if (isRec(state.touch) && Array.isArray(state.touch.events)) {
      next.touch = {
        ...state.touch,
        events: state.touch.events.filter(isRec).map((e) => ({ ...e, x: num(e.x, 0) + ox, y: num(e.y, 0) + oy })),
      };
    }
    if (isRec(state.automation) && isRec(state.automation.robot)) {
      const robot: Rec = { ...state.automation.robot };
      robot.x = num(robot.x, 0) + ox;
      robot.y = num(robot.y, 0) + oy;
      next.automation = { ...state.automation, robot };
    }
    if (isRec(state.gather) && Array.isArray(state.gather.workers)) {
      next.gather = {
        ...state.gather,
        workers: state.gather.workers.filter(isRec).map((w) => ({
          ...w,
          gx: num(w.gx, 0) + ox,
          gy: num(w.gy, 0) + oy,
          tx: num(w.tx, 0) + ox,
          ty: num(w.ty, 0) + oy,
          route: [],
          wp: 0,
        })),
      };
    }
    if (isRec(state.archipelago) && Array.isArray(state.archipelago.islets)) {
      next.archipelago = {
        ...state.archipelago,
        islets: state.archipelago.islets.filter(isRec).map(shift),
      };
    }
    return next;
  },
  12: (state) => {
    // 2027-01-02 — 테이크아웃 카페 개편: 카페 운영 상태 · 손님 예산 · 본토 관광객·여객선 시간표를 더한다
    // (없는 칸은 normalizeState 가 기본값으로 메운다 — 기존 저장 좌표·기능은 그대로)
    if (!isRec(state)) return state;
    return { ...state };
  },
};

/** v10 마이그레이션 — 저장된 focus 값이 자원 6종인지 */
function focusKeyOk(v: string): boolean {
  return v === 'wood' || v === 'stone' || v === 'iron' || v === 'gold' || v === 'veggie' || v === 'fish';
}

function numeralWidth(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : -1;
}

function migrateState(state: unknown, fromVersion: number): unknown | null {
  let current = state;
  for (let version = fromVersion; version < SCHEMA_VERSION; version += 1) {
    const step = MIGRATIONS[version + 1];
    if (!step) return null;
    current = step(current);
  }
  return current;
}

/* ------------------------------------------------------------------ */
/* 저장 레코드 검증                                                     */
/* ------------------------------------------------------------------ */

/**
 * 저장 레코드 하나를 검사한다. `save_version` · `schema_version` · `state` 가 갖춰지지
 * 않았거나 더 높은 스키마면 null (읽지 못한 저장 → 초기 상태로 복구).
 */
export function normalizeSave(raw: unknown, now: Date = new Date()): IslandSave | null {
  if (!isRec(raw)) return null;

  const schemaVersion = raw.schema_version;
  const saveVersion = raw.save_version;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) return null;
  if (typeof saveVersion !== 'number' || !Number.isInteger(saveVersion) || saveVersion < 1) return null;
  if (schemaVersion > SCHEMA_VERSION) return null;

  let stateRaw: unknown = raw.state;
  if (schemaVersion < SCHEMA_VERSION) {
    const migrated = migrateState(stateRaw, schemaVersion);
    if (migrated === null) return null;
    stateRaw = migrated;
  }

  const state = normalizeState(stateRaw);
  if (!state) return null;

  const updatedAt =
    typeof raw.updated_at === 'string' && !Number.isNaN(Date.parse(raw.updated_at))
      ? raw.updated_at
      : now.toISOString();

  return {
    save_version: saveVersion,
    schema_version: SCHEMA_VERSION,
    updated_at: updatedAt,
    state,
  };
}

/* ------------------------------------------------------------------ */
/* 읽기 · 쓰기                                                          */
/* ------------------------------------------------------------------ */

export interface LoadResult {
  save: IslandSave;
  /** 저장을 읽지 못해 초기 상태로 복구했는지 */
  recovered: boolean;
  reason: 'missing' | 'corrupt' | 'ok';
}

/** localStorage 에 저장 레코드를 쓴다. 막히면 false (게임은 계속 돈다) */
export function writeIslandSave(save: IslandSave): boolean {
  try {
    window.localStorage.setItem(ISLAND_SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** 저장과 손상 원본을 함께 지운다 — 새 게임(초기화) */
export function clearIslandSave(): void {
  try {
    window.localStorage.removeItem(ISLAND_SAVE_KEY);
    window.localStorage.removeItem(ISLAND_CORRUPT_KEY);
  } catch {
    /* localStorage 를 쓸 수 없으면 지울 것도 없다 */
  }
}

/**
 * 저장을 읽는다. 없으면 초기 상태를 만들어 두고, JSON 이 깨졌거나 스키마가 맞지 않으면
 * 원본을 `ISLAND_CORRUPT_KEY` 에 남긴 뒤 초기 상태로 안전하게 복구한다.
 */
export function loadIslandSave(): LoadResult {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(ISLAND_SAVE_KEY);
  } catch {
    return { save: createInitialSave(), recovered: false, reason: 'missing' };
  }

  if (raw === null) {
    const save = createInitialSave();
    writeIslandSave(save);
    return { save, recovered: false, reason: 'missing' };
  }

  let parsed: unknown = null;
  let parsedOk = true;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsedOk = false;
  }
  const normalized = parsedOk ? normalizeSave(parsed) : null;

  if (!normalized) {
    try {
      window.localStorage.setItem(ISLAND_CORRUPT_KEY, raw);
    } catch {
      /* 손상 원본을 남기지 못해도 복구는 계속한다 */
    }
    const save = createInitialSave();
    writeIslandSave(save);
    return { save, recovered: true, reason: 'corrupt' };
  }

  //  빠진 칸을 메우거나 스키마를 옮겼으면 고친 저장을 다시 써 둔다
  if (canonical(parsed) !== canonical(normalized)) writeIslandSave(normalized);

  return { save: normalized, recovered: false, reason: 'ok' };
}

/** 키 순서를 맞춰 비교하기 위한 문자열 — 내용이 같은지 볼 때만 쓴다 */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isRec(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/* ------------------------------------------------------------------ */
/* 저장 엔진 — 즉시 저장 + 디바운스 + 10초 자동 저장 + 화면 이탈 저장      */
/* ------------------------------------------------------------------ */

export interface SaveEngine {
  /**
   * 상태 변경 저장. 첫 변경은 바로 쓰고(즉시 저장), 짧은 시간 안에 연달아 바뀌면
   * 디바운스로 모았다가 한 번에 쓴다.
   */
  requestSave(save: IslandSave): 'saved' | 'scheduled';
  /** 디바운스를 건너뛰고 바로 쓴다 (초기화 직후 등) */
  saveImmediate(save: IslandSave): boolean;
  /** 남은 저장을 지금 흘려보낸다 (10초 자동 저장 · visibilitychange · pagehide · 언마운트) */
  flush(latest?: IslandSave): boolean;
  dispose(): void;
}

export function createSaveEngine(initialWrittenVersion = -1): SaveEngine {
  let pending: IslandSave | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  //  방금 읽어 온 저장의 리비전 — 화면 이탈 때 바뀐 것이 없으면 다시 쓰지 않는다
  let lastWrittenVersion = initialWrittenVersion;
  let lastWriteAt = 0;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const write = (save: IslandSave): boolean => {
    const ok = writeIslandSave(save);
    if (ok) {
      lastWrittenVersion = save.save_version;
      lastWriteAt = Date.now();
    }
    return ok;
  };

  return {
    requestSave(save) {
      pending = save;
      const now = Date.now();
      if (now - lastWriteAt >= SAVE_DEBOUNCE_MS) {
        clearTimer();
        pending = null;
        write(save);
        return 'saved';
      }
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        const target = pending;
        pending = null;
        if (target && target.save_version > lastWrittenVersion) write(target);
      }, SAVE_DEBOUNCE_MS);
      return 'scheduled';
    },

    saveImmediate(save) {
      clearTimer();
      pending = null;
      return write(save);
    },

    flush(latest) {
      clearTimer();
      const target = pending ?? latest ?? null;
      pending = null;
      if (!target) return false;
      if (target.save_version <= lastWrittenVersion) return true;
      return write(target);
    },

    dispose() {
      clearTimer();
      pending = null;
    },
  };
}
