/**
 * 봉봉 아일랜드 Phase 4 — 초기 상태 팩토리 (GDD §3-2 · §10-G ②④⑥⑦).
 *
 * 새 게임을 시작할 때의 상태를 GDD 확정값 그대로 만든다.
 *  - 섬: Lv.1 `24×24` 시작 섬 (Phase 14 — 숲·광산·텃밭·낚시터 4구역 + 중앙 상가 구역)
 *  - 가게: 테이크아웃 전용 카페 1개(Lv.1) · 직원 1명 소속
 *  - 기본 소품: 텐트 · 모닥불 · 나무 부두 · 돌길(부두 → 카페) · 자원 보관함 · 마케팅 사무실
 *  - 식자재: 기본 등급 30칸
 *  - 자원: 코인 `500G` · 목재 20 · 돌 10 · 온기 10
 *  - 시간: 봄 1일 · 06:00 → 재생 중(시계가 흐른다, Phase 5) · 1x · 아침 조명
 *  - 손님 시뮬레이션(Phase 6): 손님·배 없음 · 오늘/누적 방문객 0 · 첫 정기 10:00 · 첫 수시 09:00
 *
 * 시간·자원 증감 계산은 clock.ts · lighting.ts · resources.ts · guests.ts 에 따로 둔다.
 */
import { createInitialAutomation } from './automation';
import { APPEAL_START } from './appeal';
import { createInitialMeta, startCoinFor } from './catalog';
import { createInitialGather } from './gather';
import { createInitialSim } from './guests';
import { createInitialTouch } from './missions';
import { createInitialMarketing } from './marketing';
import { createInitialWeather, createInitialFlow } from './season';
import { createInitialMarket, createInitialRecovery } from './shopOps';
import type {
  Building,
  GameMeta,
  GameSettings,
  InventoryState,
  IslandGrid,
  IslandSave,
  IslandState,
  ResourceNode,
  ResourcesState,
  Season,
  SkillAxis,
  StaffMember,
  TileTerrain,
  TimeState,
} from './types';

/** 상태 스키마 버전 — 상태 모양이 바뀌면 올리고 storage.ts 의 마이그레이션을 붙인다
 * (v3 = Phase 6 손님 시뮬레이션 · v4 = Phase 7 건설·배치·확장: nodes · 돌길 건물 · 새 BuildingKind
 *  · v5 = Phase 8 가게 운영: trash · market · recovery · opsLog · 리뷰 cause · sim.exitedGuests
 *  · v6 = Phase 9 마케팅·미션·축제·날씨: weather · marketing · flow · touch · sim 특별 손님/바이럴
 *  · v7 = Phase 10 후반 콘텐츠: meta(봉봉 스타·특전·회차) · automation(자동 발주·청소 로봇) · archipelago(Lv.7 군도)
 *         · 손님 다중 가게(shopId·visitsLeft) · 펜션 1박(stay) · 셔틀 · 새 교통수단
 *  · v8 = Phase 11 사운드·연출·백업: settings.sound 확장(enabled · ambient · volume · ambientVolume)
 *  · v9 = Phase 13 자원 채취·매력도: Lv.1 16×16 시작 섬 · 자원 6종 노드 · 자원 보관함·마케팅 사무실 건물
 *         · gather(보관함·일꾼·업그레이드) · appeal(섬 매력도) · marketing.shopAds(가게별 홍보)
 *         · 손님 10점 만족도 누적(queuedAt·satSum·satCount) · 배 크기(size) · 한줄평 fx
 *  · v10 = Phase 14 RTS 자원 채취·섬 확대: Lv.1 24×24(확장 30→36→44→52→60→68) · 구역(숲·광산·텃밭·낚시터)
 *         · 노드별 일꾼 배치(nodeId 고정 · idle) · 추가 자원 보관소(다중 보관소 최단 거리 납품 · 용량 합산) */
export const SCHEMA_VERSION = 10;
/** 새 게임의 첫 저장 리비전 */
export const INITIAL_SAVE_VERSION = 1;

export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** 계절 이름 i18n 키 */
export const SEASON_LABEL_KEYS: Record<Season, string> = {
  spring: '봄',
  summer: '여름',
  autumn: '가을',
  winter: '겨울',
};

export const SKILL_AXES: SkillAxis[] = ['cook', 'speed', 'service'];

/** 시작 섬 크기 — Phase 14: Lv.1 24×24 (숲·광산·텃밭·낚시터 4구역 + 중앙/남쪽 상가·부두 구역이 여유롭게 들어간다) */
export const START_ISLAND = { level: 1, width: 24, height: 24 } as const;

/** 시작 가게 id — 테이크아웃 카페 (건물 kind 와 같다) */
export const CAFE_BUILDING_ID = 'bld-takeout-cafe';
/** Phase 13 — 자원 보관함 건물 id (이동 가능 · 철거 불가) */
export const WAREHOUSE_BUILDING_ID = 'bld-warehouse';
/** Phase 13 — 마케팅 사무실 건물 id (이동 가능 · 철거 불가) */
export const MARKETING_OFFICE_BUILDING_ID = 'bld-marketing-office';

/** 시작 직원의 스킬 Lv.1 (스킬 축별 Lv.1 ~ 10) */
export const START_SKILL_LEVEL = 1;

/** 시작 코인 500G (GDD §3-2 · §10-G ②) */
export const START_COIN = 500;

/** 시작 자원 — 목재 20 · 돌 10 · 온기 10 (GDD §10-G ②) */
export const START_RESOURCES: ResourcesState = {
  coin: START_COIN,
  wood: 20,
  stone: 10,
  steel: 0,
  glass: 0,
  warmth: 10,
  reputation: 3.0,
};

/** 시작 시간 — 봄 1일 06:00, 재생 중, 1x, 아침 조명 */
export const START_TIME: TimeState = {
  season: 'spring',
  day: 1,
  year: 1,
  minute: 6 * 60,
  speed: 1,
  paused: false,
  lighting: 'morning',
};

export const START_SETTINGS: GameSettings = {
  lightingOverride: null,
  reducedMotion: false,
  sound: {
    enabled: true,
    bgm: true,
    sfx: true,
    ambient: true,
    volume: 100,
    bgmVolume: 70,
    sfxVolume: 80,
    ambientVolume: 60,
  },
};

/** 돌길 — 부두 (11~12, 23) 에서 카페 (11, 9) 앞까지 (Phase 14: 24×24 · 11칸) */
export const START_PATH: [number, number][] = [
  [11, 22],
  [11, 21],
  [11, 20],
  [11, 19],
  [11, 18],
  [11, 17],
  [11, 16],
  [11, 15],
  [11, 14],
  [11, 13],
  [11, 12],
];

/**
 * 섬 지형 — 네 모서리는 물, 나머지는 잔디가 바다까지 이어진다 (모래 테두리 없음).
 * Phase 2 렌더러의 `isValidTile` · `isGrassTile` 과 같은 모양이다.
 */
export function buildIslandTiles(width: number, height: number): TileTerrain[][] {
  const tiles: TileTerrain[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: TileTerrain[] = [];
    for (let x = 0; x < width; x += 1) {
      const corner = (x === 0 || x === width - 1) && (y === 0 || y === height - 1);
      if (corner) row.push('water');
      else row.push('grass');
    }
    tiles.push(row);
  }
  return tiles;
}

function buildStartGrid(): IslandGrid {
  const { level, width, height } = START_ISLAND;
  const tiles = buildIslandTiles(width, height);
  for (const [x, y] of START_PATH) {
    if (y >= 0 && y < height && x >= 0 && x < width) tiles[y][x] = 'path';
  }
  return { level, width, height, tiles };
}

/** 시작 배치 (Phase 14 — 24×24) + 돌길 타일을 건물(1×1)로도 둔다 (Phase 7 이동·철거) */
function buildStartBuildings(): Building[] {
  const buildings: Building[] = [
    {
      id: CAFE_BUILDING_ID,
      kind: 'takeout-cafe',
      name: '테이크아웃 카페',
      x: 11,
      y: 9,
      w: 1,
      h: 2,
      todaySales: 0,
      waiting: 0,
    },
    { id: 'bld-tent', kind: 'tent', name: '텐트', x: 7, y: 10, w: 2, h: 2 },
    { id: 'bld-campfire', kind: 'campfire', name: '모닥불', x: 9, y: 12, w: 1, h: 1 },
    { id: 'bld-dock', kind: 'dock', name: '나무 부두', x: 11, y: 23, w: 2, h: 1 },
    // Phase 13 — 시작 자원 보관함(철거 불가 · 이동 가능) · 마케팅 사무실
    { id: WAREHOUSE_BUILDING_ID, kind: 'warehouse', name: '자원 보관함', x: 14, y: 13, w: 2, h: 2 },
    { id: MARKETING_OFFICE_BUILDING_ID, kind: 'marketing-office', name: '마케팅 사무실', x: 15, y: 8, w: 2, h: 2 },
  ];
  // 부두가 덮은 (11,23)·(12,23) 을 뺀 돌길 11칸 — 부두에서 카페 앞까지
  for (const [x, y] of START_PATH) {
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
  return buildings;
}

/**
 * Phase 14 — 시작 섬(24×24)의 자원 노드 28개 (구역별 군락 · 전부 고갈 없음):
 *  🌲 북서쪽 숲    : 나무 6  — (2,2)(4,2)(6,2)(2,4)(4,4)(6,4)
 *  ⛰️ 북동쪽 광산  : 돌 4 — (16,2)(18,2)(20,2)(22,2) · 철광석 4 — (16,4)(18,4)(20,4)(22,4) · 금광석 4 — (16,6)(18,6)(20,6)(22,6)
 *  🥬 서쪽·남서쪽 텃밭 : 채소 5 — (2,15)(4,15)(6,15)(3,17)(5,17)
 *  🐟 남동쪽·동쪽 해안 : 물고기 5 — (17,22)(19,22)(21,22)(22,16)(22,19)
 * 중앙·남쪽(상가·부두 구역)의 잔디는 가게를 지을 빈 땅으로 남긴다.
 */
export const START_NODE_POSITIONS: {
  kind: ResourceNode['kind'];
  x: number;
  y: number;
  variant: string;
}[] = [
  // 🌲 숲 — 나무 (wood)
  { kind: 'tree', x: 2, y: 2, variant: 'pine' },
  { kind: 'tree', x: 4, y: 2, variant: 'round' },
  { kind: 'tree', x: 6, y: 2, variant: 'pine' },
  { kind: 'tree', x: 2, y: 4, variant: 'round' },
  { kind: 'tree', x: 4, y: 4, variant: 'pine' },
  { kind: 'tree', x: 6, y: 4, variant: 'round' },
  // ⛰️ 광산 — 돌 (stone)
  { kind: 'rock', x: 16, y: 2, variant: 'rock' },
  { kind: 'rock', x: 18, y: 2, variant: 'rock' },
  { kind: 'rock', x: 20, y: 2, variant: 'rock' },
  { kind: 'rock', x: 22, y: 2, variant: 'rock' },
  // ⛰️ 광산 — 철광석 (iron)
  { kind: 'iron', x: 16, y: 4, variant: 'iron' },
  { kind: 'iron', x: 18, y: 4, variant: 'iron' },
  { kind: 'iron', x: 20, y: 4, variant: 'iron' },
  { kind: 'iron', x: 22, y: 4, variant: 'iron' },
  // ⛰️ 광산 — 금광석 (gold)
  { kind: 'gold', x: 16, y: 6, variant: 'gold' },
  { kind: 'gold', x: 18, y: 6, variant: 'gold' },
  { kind: 'gold', x: 20, y: 6, variant: 'gold' },
  { kind: 'gold', x: 22, y: 6, variant: 'gold' },
  // 🥬 텃밭 — 채소 (veggie)
  { kind: 'veggie', x: 2, y: 15, variant: 'veggie' },
  { kind: 'veggie', x: 4, y: 15, variant: 'veggie' },
  { kind: 'veggie', x: 6, y: 15, variant: 'veggie' },
  { kind: 'veggie', x: 3, y: 17, variant: 'veggie' },
  { kind: 'veggie', x: 5, y: 17, variant: 'veggie' },
  // 🐟 낚시터 — 해안 물고기 (fish)
  { kind: 'fish', x: 17, y: 22, variant: 'fish' },
  { kind: 'fish', x: 19, y: 22, variant: 'fish' },
  { kind: 'fish', x: 21, y: 22, variant: 'fish' },
  { kind: 'fish', x: 22, y: 16, variant: 'fish' },
  { kind: 'fish', x: 22, y: 19, variant: 'fish' },
];

export function createInitialNodes(): ResourceNode[] {
  const counter: Record<string, number> = {};
  return START_NODE_POSITIONS.map((node) => {
    counter[node.kind] = (counter[node.kind] ?? 0) + 1;
    return {
      id: `node-${node.kind}-${counter[node.kind]}`,
      kind: node.kind,
      x: node.x,
      y: node.y,
      variant: node.variant,
      readyOnDay: 0,
    };
  });
}

function buildStartStaff(): StaffMember[] {
  return [
    {
      id: 'staff-1',
      shopId: CAFE_BUILDING_ID,
      name: '직원 1',
      skills: { cook: START_SKILL_LEVEL, speed: START_SKILL_LEVEL, service: START_SKILL_LEVEL },
    },
  ];
}

/** 기본 식자재 30칸 (GDD §3-2 · §10-G ②) — 기본 등급은 유통기한이 없다 */
function buildStartInventory(): InventoryState {
  return {
    shops: {
      [CAFE_BUILDING_ID]: {
        lots: [{ id: 'lot-1', grade: 'basic', qty: 30, freshDaysLeft: null }],
      },
    },
  };
}

/** 새 게임 상태 — 매번 새 객체를 만든다 (이전 상태와 섞이지 않게).
 * Phase 10 — `meta` 를 넘기면 뉴게임+ 의 별·특전·회차를 계승한다 (⭐1 첫 삽의 축복: 시작 코인 +1,000G/레벨) */
export function createInitialState(meta?: GameMeta): IslandState {
  const time = { ...START_TIME };
  const gameMeta: GameMeta = meta ? { ...meta, perks: { ...meta.perks } } : createInitialMeta();
  const startCoin = startCoinFor(gameMeta);
  const nodes = createInitialNodes();
  return {
    time,
    resources: { ...START_RESOURCES, coin: startCoin },
    island: buildStartGrid(),
    buildings: buildStartBuildings(),
    nodes,
    staff: buildStartStaff(),
    inventory: buildStartInventory(),
    reputation: { shops: { [CAFE_BUILDING_ID]: START_RESOURCES.reputation }, log: [] },
    reviews: [],
    settings: { ...START_SETTINGS, sound: { ...START_SETTINGS.sound } },
    sim: createInitialSim(START_TIME.minute, 0, false),
    trash: [],
    market: createInitialMarket(START_TIME),
    recovery: createInitialRecovery(),
    opsLog: [],
    weather: createInitialWeather(START_TIME),
    marketing: createInitialMarketing(),
    flow: createInitialFlow(),
    touch: createInitialTouch(START_TIME.minute),
    meta: gameMeta,
    automation: createInitialAutomation(),
    archipelago: null,
    // Phase 14 — 일꾼 2명은 시작 보관함 앞(14,13 2×2 남쪽 입구)에서 출발해 가장 가까운 나무·바위 노드에 배치된다
    gather: createInitialGather({ x: 14.5, y: 15.5 }, nodes),
    appeal: APPEAL_START,
  };
}

/** 새 게임 저장 레코드 — save_version 1 · schema_version 10 */
export function createInitialSave(now: Date = new Date()): IslandSave {
  return {
    save_version: INITIAL_SAVE_VERSION,
    schema_version: SCHEMA_VERSION,
    updated_at: now.toISOString(),
    state: createInitialState(),
  };
}

/** 상태 변경을 저장 레코드로 감싼다 — save_version +1 · updated_at 갱신 */
export function makeNextSave(prev: IslandSave, nextState: IslandState, now: Date = new Date()): IslandSave {
  return {
    save_version: prev.save_version + 1,
    schema_version: SCHEMA_VERSION,
    updated_at: now.toISOString(),
    state: nextState,
  };
}
