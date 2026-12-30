/**
 * 봉봉 아일랜드 Phase 4 — 게임 상태 타입 (GDD §3-2 · §11 · 부록 B · §10-G).
 *
 * 화면이 읽고 `localStorage` 에 저장하는 게임 상태의 모양만 정한다. 시간이 흐르거나
 * 손님이 오가고 자원이 오르내리는 계산(Phase 5 이후)은 여기에 없다.
 *
 * 저장 레코드(`IslandSave`)는 GDD 부록 B 의 `bongbong_saves` 행과 같은 모양으로
 * `save_version` · `schema_version` · `updated_at` 을 상태(`state`) 바깥에 둔다.
 * 나중에 Supabase 백업(Phase 11)으로 옮길 때 `state` 만 jsonb 칸에 넣으면 된다.
 */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * 시간대별 조명 — 아침 · 낮 · 저녁(노을) · 심야 · 새벽 (GDD §2-1 · Phase 5)
 * 06:00~08:50 아침 · 09:00~16:50 낮 · 17:00~19:50 저녁 · 20:00~23:50 심야 · 00:00~02:00 새벽
 */
export type Lighting = 'morning' | 'day' | 'evening' | 'night' | 'dawn';

/** 수동 미리보기 조명 — 낮 / 저녁 (자동 시간대 조명 위에 덮어쓴다). null 이면 자동 */
export type LightingOverride = 'day' | 'evening';

/** 배속 — 1x / 2x / 4x (GDD §2) */
export type GameSpeed = 1 | 2 | 4;

/** 직원 스킬 3축 (GDD §7-1) */
export type SkillAxis = 'cook' | 'speed' | 'service';

/** 식자재 등급 4단계 (GDD §8-1) */
export type IngredientGrade = 'basic' | 'local' | 'premium' | 'rare';

/** 섬 타일 지형 */
export type TileTerrain = 'grass' | 'sand' | 'path' | 'water';

/** 시작 상태에 있는 건물·시설 종류 — 가게는 `SHOPS` 의 id 와 같다 */
export type BuildingKind = 'takeout-cafe' | 'tent' | 'campfire' | 'dock';

/** 한줄 리뷰 반응 (GDD §6-2) */
export type ReviewMood = 'love' | 'ok' | 'bad';

/** 시간 상태 — 하루 범위 06:00 → 02:00, 현실 10초 = 게임 10분 (GDD §2) */
export interface TimeState {
  season: Season;
  /** 계절 안의 일차 (1 ~ 28) */
  day: number;
  year: number;
  /** 자정 기준 분 — 06:00 은 360 */
  minute: number;
  speed: GameSpeed;
  /** 앱/메뉴를 닫으면 시간이 멈춘다 (GDD §2) */
  paused: boolean;
  /** 지금 보이는 조명 — 자동이면 시간대에서, 미리보기 중이면 `settings.lightingOverride` 에서 나온다 */
  lighting: Lighting;
}

/** 자원 — 코인 · 자재 4종 · 온기 · 평판 (GDD §4 · §10-G ②) */
export interface ResourcesState {
  coin: number;
  wood: number;
  stone: number;
  steel: number;
  glass: number;
  warmth: number;
  /** 섬 전체 평판 (★1.0 ~ 5.0) */
  reputation: number;
}

/** 섬 타일 — Lv.1 12×12 에서 Lv.7 48×48+ 까지 (GDD §3) */
export interface IslandGrid {
  level: number;
  width: number;
  height: number;
  /** tiles[y][x] — 0,0 이 좌상단 */
  tiles: TileTerrain[][];
}

/** 배치된 건물·시설 */
export interface Building {
  id: string;
  kind: BuildingKind;
  /** i18n 키 (한국어 이름) */
  name: string;
  /** 좌상단 격자 좌표 */
  x: number;
  y: number;
  /** 차지하는 칸 수 (GDD §10-G ②) */
  w: number;
  h: number;
  level: number;
  /** 가게만 — 오늘 매출 (G) */
  todaySales?: number;
  /** 가게만 — 지금 대기 중인 손님 수 */
  waiting?: number;
}

/** 직원 — 가게별 소속 · 스킬 3축 (GDD §7) */
export interface StaffMember {
  id: string;
  /** 소속 가게 id */
  shopId: string;
  /** i18n 키 또는 이름 */
  name: string;
  /** 축별 Lv.1 ~ 10 */
  skills: Record<SkillAxis, number>;
}

/** 식자재 보관 묶음 — 등급과 신선도 슬롯 (GDD §8-1 · §8-2) */
export interface StockLot {
  id: string;
  grade: IngredientGrade;
  /** 남은 칸 수 */
  qty: number;
  /** 신선도 남은 일수 — null 이면 유통기한 없음(기본 · 로컬), 0 이면 폐기 */
  freshDaysLeft: number | null;
}

export interface ShopStock {
  lots: StockLot[];
}

/** 가게별 식자재 재고 */
export interface InventoryState {
  /** 가게 id → 재고 */
  shops: Record<string, ShopStock>;
}

/** 평판 변화 기록 (평판 로그) */
export interface ReputationLogEntry {
  season: Season;
  day: number;
  year: number;
  minute: number;
  /** 변화 뒤 섬 전체 평판 */
  island: number;
  /** 변화가 있던 가게 id — 섬 전체면 null */
  shopId: string | null;
  delta: number;
  /** i18n 키 또는 짧은 사유 */
  reason: string;
}

/** 평판 — 섬 전체 평판은 `resources.reputation`, 여기에는 가게별 평판과 로그 */
export interface ReputationState {
  /** 가게 id 별 평판 (★1.0 ~ 5.0) */
  shops: Record<string, number>;
  /** 평판 변화 로그 — 최신이 앞 */
  log: ReputationLogEntry[];
}

/** 한줄 리뷰 로그 한 건 (GDD §6-2) */
export interface ReviewEntry {
  id: string;
  shopId: string;
  mood: ReviewMood;
  /** 1 ~ 5 */
  rating: number;
  /** i18n 키 (한국어 원문) */
  text: string;
  at: { season: Season; day: number; year: number; minute: number };
}

export interface MissionReward {
  coin?: number;
  wood?: number;
  stone?: number;
  steel?: number;
  glass?: number;
}

/** 미션 — 초반 7일 가이드 미션 (GDD §10-G ⑥) */
export interface Mission {
  id: string;
  /** 일차 (1 ~ 7) */
  day: number;
  /** i18n 키 */
  title: string;
  goal: number;
  progress: number;
  done: boolean;
  claimed: boolean;
  reward: MissionReward;
}

/** 소리 설정 — BGM·효과음 각각 0~100 (GDD §10-G ⑦) */
export interface SoundSettings {
  bgm: boolean;
  sfx: boolean;
  bgmVolume: number;
  sfxVolume: number;
}

export interface GameSettings {
  /** 수동 미리보기 조명 — null 이면 시간대 자동 조명 (Phase 5) */
  lightingOverride: LightingOverride | null;
  reducedMotion: boolean;
  sound: SoundSettings;
}

/** 게임 상태 전체 — `localStorage` 저장 레코드의 `state` */
export interface IslandState {
  time: TimeState;
  resources: ResourcesState;
  island: IslandGrid;
  buildings: Building[];
  staff: StaffMember[];
  inventory: InventoryState;
  reputation: ReputationState;
  reviews: ReviewEntry[];
  missions: Mission[];
  settings: GameSettings;
}

/** 저장 레코드 — GDD 부록 B `bongbong_saves` 행의 로컬 판 */
export interface IslandSave {
  /** 저장 리비전 — 저장할 때마다 +1 (충돌 판정용, GDD §10-G ⑦) */
  save_version: number;
  /** 상태 스키마 버전 — 상태 모양이 바뀌면 올린다 */
  schema_version: number;
  /** 마지막 저장 시각 (ISO 8601) */
  updated_at: string;
  state: IslandState;
}
