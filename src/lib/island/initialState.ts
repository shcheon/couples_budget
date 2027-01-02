/**
 * 봉봉 아일랜드 Phase 4 — 초기 상태 팩토리 (GDD §3-2 · §10-G ②④⑥⑦).
 *
 * 새 게임을 시작할 때의 상태를 GDD 확정값 그대로 만든다.
 *  - 월드: 80×80 큰 지도 한가운데 24×24 기본 섬 (숲·광산 3구역 + 중앙 상가·부두 구역),
 *    네 모서리 바다에는 전장의 안개에 가린 자원 섬 4개 (fog.ts — 땅으로 이어져야 채취 가능)
 *  - 기본 세팅: 일꾼 1명 · 모닥불만 (보관함·부두·가게는 전부 건설로 짓는다)
 *  - 식자재: 기본 등급 30칸
 *  - 자원: 코인 `800G` · 목재 20 · 돌 10 · 온기 10
 *  - 시간: 봄 1일 · 06:00 → 재생 중(시계가 흐른다, Phase 5) · 1x · 아침 조명
 *  - 손님 시뮬레이션(Phase 6): 손님·배 없음 · 오늘/누적 방문객 0 · 첫 정기 10:00 · 첫 수시 09:00
 *
 * 시간·자원 증감 계산은 clock.ts · lighting.ts · resources.ts · guests.ts 에 따로 둔다.
 */
import { createInitialAutomation } from './automation';
import { APPEAL_START } from './appeal';
import { createInitialCafeState } from './cafe';
import { createInitialMeta, startCoinFor } from './catalog';
import { HOME_OFFSET, HOME_SIZE, WORLD_SIZE, outerIslandNodes, stampOuterIslands } from './fog';
import { createInitialGather, NODE_CAPACITY } from './gather';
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
 *  · v10 = Phase 14 RTS 자원 채취: 24×24 시작 섬(4구역) · 노드별 일꾼 고정 배치(idle) · 추가 자원 보관소(다중 보관소 최단 거리 · 용량 합산)
 *  · v11 = 전장의 안개: 80×80 월드 지도 한가운데 기본 섬 · 안개 속 자원 섬 4개 (땅으로 이어져야 채취 가능)
 *  · v12 = 테이크아웃 카페 개편(요리 숙련도·고객 응대·커피머신·메뉴 해금) · 관광객 예산 · 본토 관광객·여객선 시간표 */
export const SCHEMA_VERSION = 12;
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

/** 기본 섬 크기 — 24×24 (북서 숲 · 북동 광산 + 중앙/남쪽 상가·부두 구역). 월드 지도는 80×80 (fog.ts) */
export const START_ISLAND = { width: HOME_SIZE, height: HOME_SIZE } as const;

/** 시작 가게 id — 테이크아웃 카페 (건물 kind 와 같다) */
export const CAFE_BUILDING_ID = 'bld-takeout-cafe';
/** Phase 13 — 자원 보관함 건물 id (이동 가능 · 철거 불가) */
export const WAREHOUSE_BUILDING_ID = 'bld-warehouse';
/** Phase 13 — 마케팅 사무실 건물 id (이동 가능 · 철거 불가) */
export const MARKETING_OFFICE_BUILDING_ID = 'bld-marketing-office';

/** 시작 직원의 스킬 Lv.1 (스킬 축별 Lv.1 ~ 10) */
export const START_SKILL_LEVEL = 1;

/** 시작 코인 800G — 초반에 일꾼을 바로 고용(10G)하고도 건설 자금이 남는다 */
export const START_COIN = 800;

/** 시작 자원 — 목재 20 · 돌 10 · 온기 10 (GDD §10-G ②) */
export const START_RESOURCES: ResourcesState = {
  coin: START_COIN,
  wood: 20,
  stone: 10,
  steel: 0,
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
  revealMap: false,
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
  // 80×80 월드 — 바다 위에 기본 섬(한가운데 24×24)과 안개 속 자원 섬 4개를 찍는다
  const tiles: TileTerrain[][] = Array.from({ length: WORLD_SIZE }, () =>
    Array.from({ length: WORLD_SIZE }, () => 'water' as TileTerrain),
  );
  const home = buildIslandTiles(HOME_SIZE, HOME_SIZE);
  for (let y = 0; y < HOME_SIZE; y += 1) {
    for (let x = 0; x < HOME_SIZE; x += 1) {
      tiles[HOME_OFFSET + y][HOME_OFFSET + x] = home[y][x];
    }
  }
  stampOuterIslands(tiles);
  return { width: WORLD_SIZE, height: WORLD_SIZE, tiles };
}

/** 시작 배치 — 일꾼 1명 · 모닥불 · 간격을 띄운 저장고 (텐트 없음).
 * 저장고는 텃밭·낚시터 수확물 반납 지점이고, 자원 탭에서 더 지을 수 있다. */
function buildStartBuildings(): Building[] {
  return [
    { id: 'bld-campfire', kind: 'campfire', name: '모닥불', x: HOME_OFFSET + 9, y: HOME_OFFSET + 12, w: 1, h: 1 },
    { id: WAREHOUSE_BUILDING_ID, kind: 'warehouse', name: '저장고', x: HOME_OFFSET + 13, y: HOME_OFFSET + 11, w: 2, h: 2 },
  ];
}

/**
 * Phase 14 — 시작 섬(24×24)의 자원 노드 23개 (구역별 군락 · 전부 고갈 없음):
 *  🌲 북서쪽 숲       : 나무 6  — (2,2)(4,2)(6,2)(2,4)(4,4)(6,4)
 *  ⛰️ 북동쪽 광산     : 돌 4 (16,2)(18,2)(20,2)(22,2) · 철광석 4 (16,4)(18,4)(20,4)(22,4) · 금광석 4 (16,6)(18,6)(20,6)(22,6)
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
  // 낚시터·부두는 초반 기본이 아니다 — 건설에서 해안에 지어야 한다
];

/**
 * 기본 섬 자원 노드 — 월드 좌표(기본 섬 오프셋 포함).
 * 옛 스키마 마이그레이션(v4·v9·v10)은 아직 작은 격자 기준이라 offset 0 으로 부른다.
 */
export function createInitialNodes(offset: number = HOME_OFFSET): ResourceNode[] {
  const counter: Record<string, number> = {};
  return START_NODE_POSITIONS.map((node) => {
    counter[node.kind] = (counter[node.kind] ?? 0) + 1;
    return {
      id: `node-${node.kind}-${counter[node.kind]}`,
      kind: node.kind,
      x: node.x + offset,
      y: node.y + offset,
      variant: node.variant,
      readyOnDay: 0,
      remaining: NODE_CAPACITY,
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
  // 기본 섬 노드 + 안개 속 자원 섬 노드 (이어지기 전에는 채취 불가 — gather.ts 판정)
  const nodes = [...createInitialNodes(), ...outerIslandNodes(NODE_CAPACITY)];
  return {
    time,
    resources: { ...START_RESOURCES, coin: startCoin },
    island: buildStartGrid(),
    buildings: buildStartBuildings(),
    nodes,
    staff: buildStartStaff(),
    inventory: buildStartInventory(),
    // 2027-01-02 — 건물 평점은 실제 방문 리뷰만 (초기 별점·시드 없음 → 리뷰 0건이면 `—`)
    reputation: { shops: {}, log: [] },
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
    // 시작 일꾼 1명은 모닥불 옆에서 출발한다 (자동 지정 없음 — 유휴 대기)
    gather: createInitialGather({ x: HOME_OFFSET + 9.5, y: HOME_OFFSET + 13.5 }, nodes),
    appeal: APPEAL_START,
    cafe: createInitialCafeState(),
    dockUpgradeLv: 1,
  };
}

/** 새 게임 저장 레코드 — save_version 1 · schema_version 5 */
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
