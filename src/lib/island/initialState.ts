/**
 * 봉봉 아일랜드 Phase 4 — 초기 상태 팩토리 (GDD §3-2 · §10-G ②④⑥⑦).
 *
 * 새 게임을 시작할 때의 상태를 GDD 확정값 그대로 만든다.
 *  - 섬: Lv.1 `12×12` 시작 섬
 *  - 가게: 테이크아웃 전용 카페 1개(Lv.1) · 직원 1명 소속
 *  - 기본 소품: 텐트 · 모닥불 · 나무 부두 · 돌길(부두 → 카페)
 *  - 식자재: 기본 등급 30칸
 *  - 자원: 코인 `500G` · 목재 20 · 돌 10 · 온기 10
 *  - 시간: 봄 1일 · 06:00 → 재생 중(시계가 흐른다, Phase 5) · 1x · 아침 조명
 *  - 손님 시뮬레이션(Phase 6): 손님·배 없음 · 오늘/누적 방문객 0 · 첫 정기 10:00 · 첫 수시 09:00
 *
 * 시간·자원 증감 계산은 clock.ts · lighting.ts · resources.ts · guests.ts 에 따로 둔다.
 */
import { createInitialSim } from './guests';
import type {
  Building,
  GameSettings,
  InventoryState,
  IslandGrid,
  IslandSave,
  IslandState,
  Mission,
  ResourcesState,
  Season,
  SkillAxis,
  StaffMember,
  TileTerrain,
  TimeState,
} from './types';

/** 상태 스키마 버전 — 상태 모양이 바뀌면 올리고 storage.ts 의 마이그레이션을 붙인다 (v3 = Phase 6 손님 시뮬레이션) */
export const SCHEMA_VERSION = 3;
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

/** 시작 섬 크기 — Lv.1 12×12 */
export const START_ISLAND = { level: 1, width: 12, height: 12 } as const;

/** 시작 가게 id — 테이크아웃 카페 (건물 kind 와 같다) */
export const CAFE_BUILDING_ID = 'bld-takeout-cafe';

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
  sound: { bgm: true, sfx: true, bgmVolume: 70, sfxVolume: 80 },
};

/** 돌길 — 부두 (5~6, 11) 에서 카페 (5, 3) 앞까지 (GDD §10-G ②) */
const START_PATH: [number, number][] = [
  [5, 11],
  [6, 11],
  [5, 10],
  [5, 9],
  [5, 8],
  [5, 7],
  [5, 6],
  [5, 5],
];

/**
 * 섬 지형 — 네 모서리는 물, 가장자리 한 줄은 모래 해변, 안쪽은 잔디.
 * Phase 2 렌더러의 `isValidTile` · `isGrassTile` 과 같은 모양이다.
 */
export function buildIslandTiles(width: number, height: number): TileTerrain[][] {
  const tiles: TileTerrain[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: TileTerrain[] = [];
    for (let x = 0; x < width; x += 1) {
      const corner = (x === 0 || x === width - 1) && (y === 0 || y === height - 1);
      if (corner) row.push('water');
      else if (x === 0 || y === 0 || x === width - 1 || y === height - 1) row.push('sand');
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

/** 시작 배치 (GDD §10-G ② — 좌상단 0,0 기준) */
function buildStartBuildings(): Building[] {
  return [
    {
      id: CAFE_BUILDING_ID,
      kind: 'takeout-cafe',
      name: '테이크아웃 카페',
      x: 5,
      y: 3,
      w: 1,
      h: 2,
      level: 1,
      todaySales: 0,
      waiting: 0,
    },
    { id: 'bld-tent', kind: 'tent', name: '텐트', x: 3, y: 5, w: 2, h: 2, level: 1 },
    { id: 'bld-campfire', kind: 'campfire', name: '모닥불', x: 7, y: 6, w: 1, h: 1, level: 1 },
    { id: 'bld-dock', kind: 'dock', name: '나무 부두', x: 5, y: 11, w: 2, h: 1, level: 1 },
  ];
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

/** 초반 7일 가이드 미션 (GDD §10-G ⑥) */
function buildStartMissions(): Mission[] {
  const mission = (
    id: string,
    day: number,
    title: string,
    goal: number,
    reward: Mission['reward'],
  ): Mission => ({ id, day, title, goal, progress: 0, done: false, claimed: false, reward });

  return [
    mission('day-1', 1, '1일차 · 손님 10명 맞이하기', 10, { coin: 200 }),
    mission('day-2', 2, '2일차 · 돌길 5칸 깔기', 5, { wood: 10 }),
    mission('day-3', 3, '3일차 · 가로등 2개 세우기', 2, { coin: 200 }),
    mission('day-4', 4, '4일차 · 샌드위치집 건설', 1, { wood: 15, stone: 10 }),
    mission('day-5', 5, '5일차 · 평판 ★3.5 달성', 3.5, { coin: 300 }),
    mission('day-6', 6, '6일차 · 로컬 식자재 10칸 구매', 10, { coin: 300 }),
    mission('day-7', 7, '7일차 · 섬 Lv.2 확장', 1, { coin: 500 }),
  ];
}

/** 새 게임 상태 — 매번 새 객체를 만든다 (이전 상태와 섞이지 않게) */
export function createInitialState(): IslandState {
  return {
    time: { ...START_TIME },
    resources: { ...START_RESOURCES },
    island: buildStartGrid(),
    buildings: buildStartBuildings(),
    staff: buildStartStaff(),
    inventory: buildStartInventory(),
    reputation: { shops: { [CAFE_BUILDING_ID]: START_RESOURCES.reputation }, log: [] },
    reviews: [],
    missions: buildStartMissions(),
    settings: { ...START_SETTINGS, sound: { ...START_SETTINGS.sound } },
    sim: createInitialSim(START_TIME.minute),
  };
}

/** 새 게임 저장 레코드 — save_version 1 · schema_version 3 */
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
