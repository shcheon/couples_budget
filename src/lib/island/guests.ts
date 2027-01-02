/**
 * 봉봉 아일랜드 Phase 6 — 손님 시뮬레이션 (GDD §5 · §6 · §10-F ① · §10-G ③④ · 부록 A).
 * Phase 8 — 가게 운영: 직원 스킬 · 식자재 등급/신선도 소모 · 품절 헛걸음 · 악평 원인 · 쓰레기.
 * Phase 9 — 이벤트: 마케팅·날씨·계절/축제·러시/급감 유입 배율 · 특별 손님 · 크루즈 제휴.
 * Phase 10 — 후반 콘텐츠 (GDD §8-7 · §8-8 · §8-11 · §10-F ③⑤ · §10-G ③⑤):
 *  - 19종 가게·시설 전체로 손님 배분 — 손님은 2~4곳을 골고루 방문(같은 가게만 있으면 1곳).
 *    가게 선택 가중치: 품절 ×0.3 · 같은 가게 2호점부터 -15%/호(최대 -45%) · 대기줄이 덜 붐비는 곳 우선 ·
 *    비/눈 실내 ×1.5(중국집 비 오는 날 ×2) · 겨울 온천·목욕탕 ×1.5 · 무지개 전망대 ×2
 *    대기줄 상한(수용×2)을 넘으면 다른 가게로 자동 분산, 갈 곳이 없으면 리뷰 없이 퇴장
 *  - 시즌 한정 시설은 비시즌에 선택에서 빠진다 (유지비·평판 감점 없음)
 *  - 식자재 소모: §8-12 (소고기집·일식집 2칸, 전망대·박물관·빠지·식물원·스키장 0칸)
 *  - 교통 진화(§5-1 · §10-G ③): 돛단배 3명(10:00·14:00·18:00 · 늘) → 여객선 12명(Lv.3 · 11:00·16:00) →
 *    수상비행기 16명(Lv.5 · 12:00) → 열기구 VIP 2명(Lv.5 · 맑은 날 17:00 · 바람·비 중단) →
 *    대형 크루즈 60명(Lv.7 · 성수기·축제일 11:00 하루 한 번)
 *  - 펜션 1박 체류(§8-8): 체크인 → 밤 'stay'(숙박 정원 = 수용 4팀+레벨) → 다음 날 06:00 이후
 *    아침 리뷰(조명 30%·청결 25%·온기 20%·서비스 25%) → 아침 재방문 1곳 → 퇴장
 *  - Lv.7 군도: 다리로 이어진 섬은 걸어서, 셔틀 섬은 정류장에서 30게임분마다 오는 셔틀(정원 12명·무료)로 건넌다
 *  - 엔딩 조건을 채우면 evaluateEnding 이 봉봉 스타 ⭐ +1 을 기록한다
 */
import { SHOPS } from './dummy';
import { mulberry32 } from './iso';
import { findCafe } from './selectors';
import { applyResourceDelta } from './resources';
import { advanceMinuteEvents } from './missions';
import { advanceAutomation } from './automation';
import {
  branchDemandFactor,
  evaluateEnding,
  isShopOpen,
  marketingPerkMultiplier,
  shopStockUse,
} from './catalog';
import {
  compAt,
  isShuttleDeparture,
  landmassMap,
  SHUTTLE_CAPACITY,
  SHUTTLE_RIDE_MINUTES,
  shuttleStops,
  type Landmasses,
} from './archipelago';
import { CRUISE_ARRIVAL_MINUTE, CRUISE_GUESTS, cruiseDueToday, marketingInflow, isShopPromoted, SHOP_AD_ROUTING_MULT, CONTINUOUS_FIRST_MINUTE, CONTINUOUS_INTERVAL, CONTINUOUS_LAST_MINUTE, CONTINUOUS_MIN_GUESTS, CONTINUOUS_MAX_GUESTS } from './marketing';
import { flowInflowMult, seasonInflowMult, weatherInflowMult } from './season';
import {
  appealDeltaFor,
  appealDirection,
  appealInflowMult,
  clampAppeal,
  guestFinalSatisfaction,
  moodForSatisfaction,
  ratingForSatisfaction,
  visitSatisfaction,
  entertainmentScore,
} from './appeal';
import { pickGuestComment } from './comments';
import { advanceGather } from './gather';
import { boatTransportMult } from './upgrades';
import {
  cafeAffordableMenus,
  cafeCheapestUnlockedPrice,
  cafeMenu,
  cafeOrderMinutesFor,
  cafeSlotsFor,
  DEFAULT_CAFE_MENU,
} from './cafe';
import {
  createInitialFerry,
  FERRY_ISLAND_DWELL_MINUTES,
  FERRY_PIER_HEAD_MINUTES,
  FERRY_LAST_MAINLAND_DEPARTURE,
  GUEST_BUDGET_MAX,
  GUEST_BUDGET_MIN,
  GUEST_TILES_PER_GAME_MINUTE,
  boatTravelGameMinutes,
  mainlandPierSpot,
  moveTouristFixedSpeed,
  nextMainlandDepartureAtOrAfter,
  nextWanderTarget,
  resetFerryForDay,
  rollGuestBudget,
  spawnMainlandTouristsForDay,
} from './ferry';
import { mainlandPier } from './mainland';
import {
  addTrashItem,
  classifyBadCause,
  consumeStockFromLots,
  freshStateOf,
  recentAverageRating,
  saleBreakdown,
  satisfactionBreakdown,
  serviceMinutesFor,
  shopDef,
  shopSkillLevel,
  isShopKind,
  shopBasePrice,
  stayCapacityFor,
  TRASH_PER_EXITS,
  type SaleBreakdown,
  type SatisfactionBreakdown,
} from './shopOps';
import {
  dockAnchors,
  findRoute,
  GRASS_TILES_PER_MINUTE,
  PATH_TILES_PER_MINUTE,
  queueSlotsFor,
  speedAtTile,
  absoluteDay,
  type Pt,
  type TileXY,
} from './layout';
import type {
  FreshState,
  GuestSimState,
  IngredientGrade,
  InventoryState,
  IslandBoat,
  IslandFx,
  IslandGuest,
  IslandState,
  ReviewCause,
  ReviewEntry,
  ReviewMood,
  Season,
  SpecialGuestKind,
  StockLot,
} from './types';

const CAFE_SHOP = SHOPS.find((shop) => shop.id === 'takeout-cafe')!;

/** 테이크아웃 카페 기본 단가 25G (GDD §8-12 #9 · §10-G) */
export const CAFE_BASE_PRICE = CAFE_SHOP.price;
/** 처리시간 4게임분 (GDD §8-12 #9 — 현실 1초 = 게임 10분이라 현실 0.4초) */
export const CAFE_SERVICE_MINUTES = CAFE_SHOP.sec ?? 4;
/** 수용 인원 Lv.1 3명 (GDD §8-12 #9 · 레벨당 +1명 §10-G ⑤) */
export const CAFE_BASE_CAPACITY = CAFE_SHOP.capacity;
/** 대기줄 상한 = 수용 인원의 2배 (GDD §10-G ③) */
export const QUEUE_MAX_MULTIPLIER = 2;
/** 테이크아웃 가게 — 창구에서 한 명씩 주문·수령한다 (직원이 많아도 줄은 한 줄, 조리만 빨라짐) */
export const TAKEOUT_KINDS = new Set(['takeout-cafe', 'sandwich', 'bakery', 'drip-coffee']);
/** 주문 접수 단계 길이 (게임 분) — 나머지는 조리 시간 */
export const ORDER_MINUTES = 1;
/** 영업 종료 시각 (게임 분) — 이 뒤에는 새 주문을 받지 않는다 (밤 시설 제외) */
export const SHOP_CLOSE_MINUTE = 22 * 60;
const NIGHT_KINDS = new Set(['pension', 'onsen', 'bathhouse', 'observatory', 'western']);
/** 지금 주문을 받는 가게인가 — 영업시간이 지났으면 거절한다 */
export function shopAcceptingOrders(kind: string, minute: number): boolean {
  return NIGHT_KINDS.has(kind) || minute < SHOP_CLOSE_MINUTE;
}
/** 대기줄 인내 한계 (게임 분) — 손님마다 조금씩 다르다. 넘으면 줄을 떠나 이탈 */
export function queuePatience(guestId: number): number {
  return 14 + (guestId % 7);
}
/** 정기 돛단배 도착 시각 — 10:00 · 14:00 · 18:00 (게임 분) */
export const REGULAR_ARRIVAL_MINUTES = [10 * 60, 14 * 60, 18 * 60];
/** 정기 돛단배 정원 3명 (GDD §10-G ③) */
export const REGULAR_BOAT_SIZE = 3;
/** Phase 13 — 끊임없는 수시 배: 06:30 ~ 01:00 30게임분마다 2~3명 (배율로 스케일) */
export const OCCASIONAL_FIRST_MINUTE = CONTINUOUS_FIRST_MINUTE;
export const OCCASIONAL_INTERVAL = CONTINUOUS_INTERVAL;
export const OCCASIONAL_LAST_MINUTE = CONTINUOUS_LAST_MINUTE;
export const OCCASIONAL_MIN_GUESTS = CONTINUOUS_MIN_GUESTS;
export const OCCASIONAL_MAX_GUESTS = CONTINUOUS_MAX_GUESTS;

/** Phase 13 — 배 크기 등급: 작은 배 1~4 · 중간 배 5~14 · 큰 배 15명+ */
export function boatSizeFor(passengers: number): 'small' | 'medium' | 'large' {
  if (passengers <= 4) return 'small';
  if (passengers <= 14) return 'medium';
  return 'large';
}

/* ---------- Phase 10 — 교통 진화 (GDD §5-1 · §10-G ③) ---------- */
/** 여객선 — Lv.3 해금 · 12명 · 11:00 · 16:00 */
export const FERRY_LEVEL = 3;
export const FERRY_GUESTS = 12;
export const FERRY_ARRIVAL_MINUTES = [11 * 60, 16 * 60];
/** 수상비행기 — Lv.5 해금 · 16명 · 12:00 1회 */
export const SEAPLANE_LEVEL = 5;
export const SEAPLANE_GUESTS = 16;
export const SEAPLANE_ARRIVAL_MINUTE = 12 * 60;
/** 열기구 — Lv.5 해금 · VIP 2명 · 맑은 날 17:00 (바람·비·눈이면 중단) */
export const BALLOON_LEVEL = 5;
export const BALLOON_VIP_GUESTS = 2;
export const BALLOON_ARRIVAL_MINUTE = 17 * 60;
/** 대형 크루즈 — Lv.7 해금 · 성수기(21~28일) · 60명 · 11:00 하루 한 번 */
export const CRUISE_LEVEL = 7;
export const CRUISE_NATURAL_GUESTS = 60;
export const PEAK_START_DAY = 21;

export type TransportStage = 'sailboat' | 'ferry' | 'seaplane' | 'balloon' | 'cruise';

export interface TransportInfo {
  stage: TransportStage;
  /** 지금 해금된 교통수단 (GDD §5-1 순서) */
  unlocked: TransportStage[];
  nextStage: TransportStage | null;
  nextLevel: number | null;
}

const TRANSPORT_ORDER: TransportStage[] = ['sailboat', 'ferry', 'seaplane', 'balloon', 'cruise'];

/** 섬 레벨에 따른 교통 진화 단계 — 돛단배(Lv.1) → 여객선(Lv.3) → 수상비행기·열기구(Lv.5) → 대형 크루즈(Lv.7) */
export function transportInfo(state: Pick<IslandState, 'island'>): TransportInfo {
  void state;
  // 섬 레벨 해금 게이트 없음 — 모든 교통수단 처음부터 운항 (일정·날씨·성수기 조건만 유지)
  return { stage: 'cruise', unlocked: [...TRANSPORT_ORDER], nextStage: null, nextLevel: null };
}

/**
 * 2027-01-02 — 관광객 걷기 속도는 일꾼처럼 **고정 현실시간 속도(월드 칸/초)** 로 이동한다.
 * (지형·돌길에 따라 빨라지고 느려지지 않는다 — ferry.ts GUEST_TILES_PER_SEC 1.6칸/초 = 게임 1분당 0.16칸)
 */
export const WALK_TILES_PER_MINUTE = GUEST_TILES_PER_GAME_MINUTE;
export { GRASS_TILES_PER_MINUTE, PATH_TILES_PER_MINUTE };
export { GUEST_BUDGET_MIN, GUEST_BUDGET_MAX };
/** 배 도착·출발 연출 길이 (게임 분) — 지도 바깥 먼 바다에서 오가므로 그만큼 길게 */
export const BOAT_ARRIVE_MINUTES = 10;
export const BOAT_LEAVE_MINUTES = 9;
/** 반응 말풍선을 띄우고 서 있는 시간 (게임 분) */
export const REACT_MINUTES = 2;
/** 연출이 떠 있는 시간 (게임 분) */
export const FX_BUBBLE_TTL = 20;
export const FX_COIN_TTL = 16;
/** 대만족(😍) 서비스 팁 기본 비율 — 서비스 스킬(+2%/Lv · 주력 ×1.5)이 shopOps.tipRateFor 에서 더한다 */
export const TIP_RATE = 0.2;
/** 평판은 최근 25개 리뷰 슬라이딩 평균 (GDD §6-5 · §10-F ⑥) */
export const REPUTATION_WINDOW = 25;
/** 저장해 두는 최근 리뷰·평판 로그 상한 */
export const MAX_REVIEWS = 50;
export const MAX_REPUTATION_LOG = 50;
/** 손님 그림 종류 (render.ts 의 guest0..guest5) */
export const GUEST_LOOK_COUNT = 6;

/** 반응별 평점 — 😍 5 · 😐 3 · 😤 1 */
export const MOOD_RATING: Record<ReviewMood, number> = { love: 5, ok: 3, bad: 1 };

/** 한줄 리뷰 문구 (GDD §6-2 · §8-7 ②) — i18n 키(한국어 원문) */
export const REVIEW_LINES: Record<ReviewMood, string[]> = {
  love: [
    '줄 안 기다리고 바로 받아서 좋아요',
    '라떼 향이 진하고 부드러워요!',
    '노을 보면서 마시는 라떼 미쳤어요!',
    '바다 바람 맞으며 한 잔, 최고예요!',
  ],
  ok: ['무난하게 한 잔 마시기 좋아요', '그럭저럭 괜찮은 카페예요', '잠깐 쉬어 가기 좋은 곳이에요'],
  bad: ['웨이팅이 너무 길어서 그냥 나옴…', '줄이 길어서 지쳤어요', '기다린 것에 비해 아쉬웠어요'],
};

/** Phase 10 — 19종 가게·시설별 대표 😍 리뷰 (GDD §8-7 · i18n 키) — 테이크아웃 카페는 REVIEW_LINES.love 사용 */
export const SHOP_LOVE_LINES: Record<string, string[]> = {
  'takeout-cafe': REVIEW_LINES.love,
  pork: ['석쇠 소리가 이미 맛이에요'],
  beef: ['입에서 녹아요, 비싼 값 합니다'],
  korean: ['주먹밥 하나까지 정성이 느껴져요'],
  sushi: ['활어가 살아있어요!'],
  western: ['야경 보면서 마시는 와인, 인생…'],
  sandwich: ['줄이 금방 풀리는데 맛도 최고'],
  chinese: ['비 오는 날 짜장면은 국룰이죠'],
  'drip-coffee': ['드립 원두 향이 화면 밖으로…'],
  bakery: ['아침에 갓 구운 빵 냄새가 최고'],
  souvenir: ['인생샷 건짐! 엽서 사갑니다'],
  onsen: ['별빛 아래 노천탕, 인생 목욕…'],
  bathhouse: ['스키 타고 뜨끈한 탕에 바나나우유 최고!'],
  observatory: ['밤 별이 진짜 예뻐요'],
  pension: ['숙소가 예뻐서 아침이 기다려지는'],
  museum: ['비 오는 날 이런 곳이 최고였어요'],
  pool: ['수상레저에 일곱 빛깔 물보라!'],
  garden: ['단풍 터널이 인생샷 명소…'],
  ski: ['설산 슬로프가 진짜 스키장급…'],
};

/** Phase 10 — 펜션 아침 리뷰 (숙소 컨디션 기반 · GDD §8-8) */
export const PENSION_MORNING_LINES: Record<ReviewMood, string[]> = {
  love: ['숙소가 포근해서 아침까지 푹 잤어요!', '밤 풍경도 좋고 침구도 최고였어요!'],
  ok: ['무난한 하룻밤이었어요', '잘 자다 갑니다, 아침 공기가 좋네요'],
  bad: ['밤에 좀 춥고 어수선했어요…', '숙소 주변이 정신없어서 아침까지 피곤했어요'],
};

/** Phase 8 — 품절 헛걸음 악평 1점 문구 (GDD §8-4 · §6-2) */
export const SOLD_OUT_REVIEW_TEXT = '왔더니 재료 소진이라 헛걸음했어요…';

/** Phase 8 — 등급 좋은 식자재로 대만족하면 나오는 리뷰 (GDD §8-1) */
export const GRADE_LOVE_LINES: Partial<Record<IngredientGrade, string[]>> = {
  local: ['재료가 신선해서 입에서 녹아요!'],
  premium: ['프리미엄 재료라 맛이 확실히 달라요!'],
  rare: ['이런 특산 재료는 처음이에요! 인생 카페!'],
};

/** Phase 8 — 악평 원인별 문구 (GDD §6-2 · §6-3) */
export const CAUSE_BAD_LINES: Record<ReviewCause, string[]> = {
  queue: REVIEW_LINES.bad,
  soldout: [SOLD_OUT_REVIEW_TEXT],
  trash: ['가게 주변이 지저분해서 별로였어요'],
  ingredient: ['재료 맛이 평범해서 아쉬웠어요'],
  skill: ['직원 응대가 느리고 서툴렀어요'],
  other: ['다시 오기는 글쎄요…'],
};

/* ---------- 게임 규칙 계산 (순수 함수) ---------- */

/** 가게 수용 인원 — 기본값 고정 (건물 레벨 없음) */
export function shopCapacity(building: { kind: IslandState['buildings'][number]['kind'] }): number {
  return shopDef(building.kind)?.capacity ?? CAFE_BASE_CAPACITY;
}

/** 동시에 처리할 수 있는 슬롯 — 소속 직원 수(인원당 처리 슬롯 +1, GDD §10-G ④), 수용 인원을 넘지 않는다 */
export function processingSlots(state: IslandState, building: IslandState['buildings'][number]): number {
  // 2027-01-02 개편 — 테이크아웃 카페: 동시 제조 슬롯 = min(고객 응대 동시 주문 수, 커피머신 대수)
  if (building.kind === 'takeout-cafe') return cafeSlotsFor(state, building.id);
  // 다른 테이크아웃 가게는 창구 한 줄 — 한 명씩 주문받고 조리해서 건넨다
  if (TAKEOUT_KINDS.has(building.kind)) return 1;
  const staff = state.staff.filter((member) => member.shopId === building.id).length;
  return Math.max(1, Math.min(shopCapacity(building), staff));
}

/** 리뷰 문구 고르기 — 등급 좋은 식자재의 대만족 / 악평 원인별 문구를 우선한다 */
export function pickReviewText(mood: ReviewMood, grade: IngredientGrade, cause: ReviewCause | undefined, rand: () => number): string {
  if (mood === 'love') {
    const gradeLines = GRADE_LOVE_LINES[grade];
    if (gradeLines && gradeLines.length > 0) return gradeLines[Math.floor(rand() * gradeLines.length)];
    const lines = REVIEW_LINES.love;
    return lines[Math.floor(rand() * lines.length)];
  }
  if (mood === 'bad' && cause) {
    const lines = CAUSE_BAD_LINES[cause];
    if (lines && lines.length > 0) return lines[Math.floor(rand() * lines.length)];
  }
  const lines = REVIEW_LINES[mood];
  return lines[Math.floor(rand() * lines.length)];
}

/** Phase 10 — 가게 종류별 리뷰 문구 — 대만족이면 그 가게 대표 문구(등급 문구 우선), 그 외는 공용 */
export function pickReviewTextForShop(
  kind: string,
  mood: ReviewMood,
  grade: IngredientGrade,
  cause: ReviewCause | undefined,
  rand: () => number,
): string {
  if (mood === 'love') {
    const gradeLines = GRADE_LOVE_LINES[grade];
    if (gradeLines && gradeLines.length > 0) return gradeLines[Math.floor(rand() * gradeLines.length)];
    const lines = SHOP_LOVE_LINES[kind] ?? REVIEW_LINES.love;
    return lines[Math.floor(rand() * lines.length)];
  }
  if (mood === 'bad' && cause) {
    const lines = CAUSE_BAD_LINES[cause];
    if (lines && lines.length > 0) return lines[Math.floor(rand() * lines.length)];
  }
  const lines = REVIEW_LINES[mood];
  return lines[Math.floor(rand() * lines.length)];
}

/** Phase 9 — 특별 손님 출현 확률 (GDD §10-G ③): 미식가 하루 8% · 인플루언서 하루 5% */
export const SPECIAL_CRITIC_CHANCE = 0.08;
export const SPECIAL_INFLUENCER_CHANCE = 0.05;
/** 불만족 시 1점 악평 개수 (GDD §10-G ③) */
export const SPECIAL_BAD_REVIEW_COUNT = 3;
/** 바이럴로 다음 배가 ×2 되는 최대 횟수 (Phase 9 기본값) */
export const MAX_VIRAL_BOATS = 3;
/** 한 배 최대 정원 상한 (크루즈 60명 × 배율 대비) */
export const MAX_BOAT_PASSENGERS = 150;

/** Phase 9 — 특별 손님 리뷰 문구 */
export const INFLUENCER_VIRAL_LINES = [
  '인플루언서가 반해서 SNS에 올렸어요! 순식간에 핫플 등극!',
  '인플루언서의 사진 한 장에 다음 배가 두 배로 와요!',
];
export const CRITIC_PRAISE_LINES = [
  '미식가가 극찬한 그 맛! 다음엔 줄 서서라도 올게요',
  '미식가의 입맛을 사로잡았어요! 프리미엄 재료 인정!',
];
export const CRITIC_BAD_LINES = ['미식가가 고개를 저었어요… 기대에 못 미쳤나 봐요'];
export const INFLUENCER_BAD_LINES = ['인플루언서가 실망해서 악평을 남겼어요… 소문이 안 좋아요'];

/** Phase 9 — 하루 특별 손님 결정 (절대 일차 시드 · 결정적) — 인플루언서 초청이 있으면 확정 */
export function rollDailySpecial(dayIndex: number, influencerInvited: boolean): { critic: boolean; influencer: boolean } {
  const seed = ((Math.imul(dayIndex + 53, 2654435761) >>> 0) ^ 0x2c1b3c6d) >>> 0;
  const rng = mulberry32(seed);
  const critic = rng() < SPECIAL_CRITIC_CHANCE;
  const influencer = rng() < SPECIAL_INFLUENCER_CHANCE || influencerInvited;
  return { critic, influencer };
}

/* ---------- Phase 10 — 펜션 아침 리뷰 컨디션 (GDD §8-8 · §10-G ⑤) ---------- */

/** 아침 리뷰 가중치 — 조명 30% · 청결 25% · 온기 20% · 서비스 25% (GDD §10-G ⑤) */
export const PENSION_WEIGHTS = { lighting: 0.3, clean: 0.25, warmth: 0.2, service: 0.25 } as const;
/** 반경 3칸 안 가로등·모닥불 — 2개면 조명 만점 */
export const PENSION_LIGHT_RADIUS = 3;
export const PENSION_LIGHT_FULL = 2;
/** 온기 만점 기준 */
export const PENSION_WARMTH_FULL = 60;

export interface PensionCondition {
  /** 0~1 주변 조명 점수 */
  lighting: number;
  /** 0~1 청결 점수 (방치 쓰레기 감점) */
  clean: number;
  /** 0~1 온기 점수 */
  warmth: number;
  /** 0~1 서비스 스킬 점수 */
  service: number;
  score: number;
  /** 0.05~0.98 아침 만족 확률 (Phase 10 기본 공식: 0.2 + 0.8 × score) */
  chance: number;
}

/** 펜션 아침 만족 판정 재료 — 밤 사이 숙소 주변 조명·청결·온기·서비스 */
export function pensionMorningCondition(state: IslandState, building: IslandState['buildings'][number]): PensionCondition {
  const cx = building.x + building.w / 2;
  const cy = building.y + building.h / 2;
  let lights = 0;
  for (const b of state.buildings) {
    if (b.kind !== 'lamp' && b.kind !== 'campfire') continue;
    const dx = Math.abs(b.x + b.w / 2 - cx);
    const dy = Math.abs(b.y + b.h / 2 - cy);
    if (dx <= PENSION_LIGHT_RADIUS + building.w / 2 && dy <= PENSION_LIGHT_RADIUS + building.h / 2) lights += 1;
  }
  const lighting = Math.min(1, lights / PENSION_LIGHT_FULL);
  const clean = Math.max(0, 1 - 0.1 * state.trash.length);
  const warmth = Math.min(1, Math.max(0, state.resources.warmth / PENSION_WARMTH_FULL));
  const service = Math.max(0, Math.min(1, (shopSkillLevel(state, building.id, 'service') - 1) / 9));
  const score =
    PENSION_WEIGHTS.lighting * lighting +
    PENSION_WEIGHTS.clean * clean +
    PENSION_WEIGHTS.warmth * warmth +
    PENSION_WEIGHTS.service * service;
  const chance = Math.min(0.98, Math.max(0.05, 0.2 + 0.8 * score));
  return { lighting, clean, warmth, service, score, chance };
}

/* ---------- 초기 상태 ---------- */

/** 새 게임(또는 v2→v3 마이그레이션)의 손님 시뮬레이션 상태 — 지금 시각보다 지난 배는 건너뛴다 */
export function createInitialSim(minute: number = 6 * 60, dayIndex: number = 0, influencerInvited: boolean = false): GuestSimState {
  let nextRegularIndex = 0;
  while (
    nextRegularIndex < REGULAR_ARRIVAL_MINUTES.length &&
    REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= minute
  ) {
    nextRegularIndex += 1;
  }
  let nextOccasionalMinute: number | null = OCCASIONAL_FIRST_MINUTE;
  if (minute >= OCCASIONAL_FIRST_MINUTE) {
    const steps = Math.floor((minute - OCCASIONAL_FIRST_MINUTE) / OCCASIONAL_INTERVAL) + 1;
    nextOccasionalMinute = OCCASIONAL_FIRST_MINUTE + steps * OCCASIONAL_INTERVAL;
  }
  if (nextOccasionalMinute !== null && nextOccasionalMinute > OCCASIONAL_LAST_MINUTE) nextOccasionalMinute = null;
  const todaySpecial = rollDailySpecial(dayIndex, influencerInvited);
  return {
    guests: [],
    boats: [],
    fx: [],
    todayGuests: 0,
    totalGuests: 0,
    nextRegularIndex,
    nextOccasionalMinute,
    nextId: 1,
    seed: 20261231,
    exitedGuests: 0,
    todaySpecial,
    specialSpawned: { critic: false, influencer: false },
    viralBoats: 0,
    mainlandTourists: [],
    ferry: createInitialFerry(),
  };
}

/** 다음 날 시작 — 오늘 손님·배·연출과 일일 방문객·배 시간표를 리셋한다 (누적 방문객·떠난 손님 수 유지).
 * Phase 10 — 펜션에서 1박 중인 손님(phase 'stay')은 그대로 남아 아침에 리뷰를 남긴다 · 셔틀 보트는 대기로 돌아간다 */
export function resetGuestDay(state: IslandState): IslandState {
  const sim = state.sim;
  const dayIndex = absoluteDay(state.time);
  const invited = state.marketing.influencerVisitDay === dayIndex;
  const stays = sim.guests
    .filter((g) => g.phase === 'stay')
    .map((g) => ({ ...g, visitsLeft: 0, timer: 0 }));
  // 2027-01-02 — 새 날: 본토 관광객·여객선 시간표를 다시 연다 (부두가 있을 때만)
  const hasDock = state.buildings.some((b) => b.kind === 'dock');
  const touristSeed = Math.floor(Math.max(0, Math.min(0xffffffff, sim.seed + dayIndex * 7919 + 13)));
  const spawned = hasDock
    ? spawnMainlandTouristsForDay(state.island.width, state.island.height, 6 * 60, touristSeed, sim.nextId)
    : { tourists: [], nextId: sim.nextId };
  return {
    ...state,
    sim: {
      ...sim,
      guests: stays,
      boats: [],
      fx: [],
      todayGuests: 0,
      nextRegularIndex: 0,
      nextOccasionalMinute: OCCASIONAL_FIRST_MINUTE,
      todaySpecial: rollDailySpecial(dayIndex, invited),
      specialSpawned: { critic: false, influencer: false },
      viralBoats: 0,
      nextId: spawned.nextId,
      mainlandTourists: spawned.tourists,
      ferry: resetFerryForDay(),
    },
    buildings: state.buildings.map((building) =>
      building.waiting === undefined || building.waiting === 0 ? building : { ...building, waiting: 0 },
    ),
    archipelago: state.archipelago
      ? { ...state.archipelago, shuttle: { ...state.archipelago.shuttle, phase: 'idle', timer: 0 } }
      : state.archipelago,
  };
}

/* ---------- 이동 도우미 ---------- */

function moveToward(
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  dist: number,
): { x: number; y: number; moved: number; arrived: boolean } {
  const dx = tx - gx;
  const dy = ty - gy;
  const d = Math.hypot(dx, dy);
  if (d <= dist || d < 1e-6) return { x: tx, y: ty, moved: d, arrived: true };
  const k = dist / d;
  return { x: gx + dx * k, y: gy + dy * k, moved: dist, arrived: false };
}

/** 경로(waypoint 배열)를 따라 남은 이동량을 소모한다 — 고정 현실시간 속도 */
function advanceAlongRoute(_state: IslandState, guest: IslandGuest, gameMinutes: number): { done: boolean } {
  const route = guest.route ?? [];
  // 고정 현실시간 속도 — 지형(잔디·돌길)과 상관없이 같은 속도로 걷는다
  let budget = gameMinutes * GUEST_TILES_PER_GAME_MINUTE;
  while (budget > 1e-9) {
    const target = route[guest.wp];
    if (!target) return { done: true };
    guest.tx = target.x;
    guest.ty = target.y;
    const res = moveToward(guest.gx, guest.gy, target.x, target.y, budget);
    guest.gx = res.x;
    guest.gy = res.y;
    if (res.arrived) {
      budget -= res.moved;
      guest.wp += 1;
    } else {
      budget = 0;
    }
  }
  return { done: guest.wp >= route.length };
}

/** 목적지가 같으면 저장된 경로를 계속 따라간다 — 매 분 재계산해 되돌아가는 움직임 방지 */
function ensureRoute(
  guest: IslandGuest,
  goalKey: string,
  plan: () => { route: Pt[]; stopId?: string; destStopId?: string },
): { stopId?: string; destStopId?: string } {
  if (guest.route && guest.routeGoal?.startsWith(`${goalKey}|`) && guest.wp < guest.route.length) {
    const stop = guest.routeGoal.slice(goalKey.length + 1).split(':');
    return stop[0] === 'stop' ? { stopId: stop[1], destStopId: stop[2] } : {};
  }
  const made = plan();
  guest.route = made.route;
  guest.wp = 0;
  guest.routeGoal =
    made.stopId && made.destStopId ? `${goalKey}|stop:${made.stopId}:${made.destStopId}` : `${goalKey}|`;
  return made;
}

function clearRoute(guest: IslandGuest) {
  guest.route = undefined;
  guest.routeGoal = undefined;
  guest.wp = 0;
}

/* ---------- Phase 10 — 다중 가게 손님 배분 ---------- */

/** 손님 배분에 쓰는 가게 하나의 정보 (한 게임 분 동안 고정) */
interface ShopRuntime {
  b: IslandState['buildings'][number];
  entrance: TileXY;
  windowSpot: Pt;
  slots: Pt[];
  capacity: number;
  queueMax: number;
  serviceMinutes: number;
  stockUse: number;
  isPension: boolean;
  stayCap: number;
}

function buildShopRuntimes(state: IslandState): Map<string, ShopRuntime> {
  const map = new Map<string, ShopRuntime>();
  for (const b of state.buildings) {
    if (!isShopOpen(b, state.time.season)) continue;
    const capacity = shopCapacity(b);
    const queueMax = Math.max(1, capacity * QUEUE_MAX_MULTIPLIER);
    const layout = queueSlotsFor(state, b, Math.min(24, queueMax));
    map.set(b.id, {
      b,
      entrance: layout.entrance,
      windowSpot: layout.windowSpot,
      slots: layout.slots,
      capacity,
      queueMax,
      serviceMinutes: serviceMinutesFor(state, b),
      stockUse: shopStockUse(b.kind),
      isPension: b.kind === 'pension',
      stayCap: stayCapacityFor(b),
    });
  }
  return map;
}

/** 비 오는 날 실내로 보는 가게 (야외 시설은 제외) */
function isIndoorShop(kind: string): boolean {
  return kind !== 'pool' && kind !== 'garden' && kind !== 'ski' && kind !== 'observatory';
}

export interface ShopChoiceOptions {
  excludeId?: string;
  /** 가게별 지금 대기줄 길이 */
  queueLenOf: (shopId: string) => number;
}

/**
 * 손님 한 명이 갈 다음 가게를 고른다 (가중치 추첨 · 결정적 rand).
 *  - 같은 가게 2호점부터 -15%/호 (최대 -45%) — 도배 방지
 *  - 품절 가게 ×0.3 (재고 소모 0 시설은 품절 없음)
 *  - 비/눈 실내 ×1.5 · 비 오는 날 중국집 ×2 · 겨울 온천·목욕탕 ×1.5 · 무지개 전망대 ×2
 *  - 대기줄이 덜 붐비는 가게 우선: × 1 / (1 + 대기/상한) · 상한이 찬 가게는 후보에서 뺀다 (자동 분산)
 */
export function chooseGuestShop(
  state: IslandState,
  runtimes: Map<string, ShopRuntime>,
  rand: () => number,
  opts: ShopChoiceOptions,
): IslandState['buildings'][number] | null {
  const weather = state.weather.today;
  const season: Season = state.time.season;
  const candidates: { b: IslandState['buildings'][number]; w: number }[] = [];
  for (const rt of runtimes.values()) {
    const b = rt.b;
    if (b.id === opts.excludeId) continue;
    if (!shopAcceptingOrders(b.kind, state.time.minute)) continue; // 영업 종료 — 주문 안 받음
    const queueLen = opts.queueLenOf(b.id);
    if (queueLen >= rt.queueMax) continue; // 자동 분산 — 대기줄이 찬 가게는 건너뛴다
    let w = 1;
    w *= branchDemandFactor(state, b);
    if (rt.stockUse > 0 && isSoldOutLots(state.inventory.shops[b.id]?.lots ?? [])) w *= 0.3;
    if (weather === 'rain' || weather === 'snow') {
      if (isIndoorShop(b.kind)) w *= 1.5;
      if (weather === 'rain' && b.kind === 'chinese') w *= 2;
    }
    if (season === 'winter' && (b.kind === 'onsen' || b.kind === 'bathhouse')) w *= 1.5;
    if (weather === 'rainbow' && b.kind === 'observatory') w *= 2;
    // Phase 13 — 마케팅 사무실 가게별 개별 홍보: 그 가게 유입 가중치 ×2
    if (isShopPromoted(state, b.id, absoluteDay(state.time))) w *= SHOP_AD_ROUTING_MULT;
    w *= 1 / (1 + queueLen / Math.max(1, rt.queueMax));
    if (w > 0) candidates.push({ b, w });
  }
  if (candidates.length === 0) return null;
  const total = candidates.reduce((sum, c) => sum + c.w, 0);
  let roll = rand() * total;
  for (const c of candidates) {
    roll -= c.w;
    if (roll <= 0) return c.b;
  }
  return candidates[candidates.length - 1].b;
}

function isSoldOutLots(lots: StockLot[]): boolean {
  const pick = lots.find((lot) => lot.qty > 0 && freshStateOf(lot.grade, lot.freshDaysLeft) !== 'expired');
  return !pick;
}

/** 방문 1회당(최초 1곳 + 추가) 총 2~4곳 — 추가 방문 횟수 1~3 */
function rollExtraVisits(rand: () => number): number {
  return 1 + Math.floor(rand() * 3);
}

/* ---------- 1게임분 진행 ---------- */

function stepMinute(state: IslandState, minute: number): IslandState {
  const sim = state.sim;
  const today = absoluteDay(state.time);
  const dock = dockAnchors(state.island, state.buildings);
  const runtimes = buildShopRuntimes(state);
  const shopById = new Map(state.buildings.map((b) => [b.id, b]));

  let seed = sim.seed;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 2027-01-02 — 여객선 시간표 · 본토 관광객 상태
  let ferry = sim.ferry ? { ...sim.ferry } : createInitialFerry();
  let mainlandTourists = (sim.mainlandTourists ?? []).map((t) => ({ ...t }));
  let ferryChanged = false;
  // 부두가 없으면 배는 아예 나오지 않는다 — 옛 저장·철거로 남은 배도 즉시 치운다
  let boats: IslandBoat[] = (state.buildings.some((b) => b.kind === 'dock') ? sim.boats : []).map((boat) => ({
    ...boat,
    ...(boat.specialQueue ? { specialQueue: [...boat.specialQueue] } : {}),
  }));
  let guests: IslandGuest[] = sim.guests.map((guest) => ({ ...guest }));
  let fx: IslandFx[] = sim.fx.filter((item) => minute - item.born < item.ttl);
  let nextId = sim.nextId;
  let nextRegularIndex = sim.nextRegularIndex;
  let nextOccasionalMinute = sim.nextOccasionalMinute;
  let todayGuests = sim.todayGuests;
  let totalGuests = sim.totalGuests;
  let exitedGuests = sim.exitedGuests;
  let marketing = state.marketing;
  let marketingChanged = false;
  let viralBoats = sim.viralBoats;
  let specialSpawned = sim.specialSpawned;
  let disembarked = 0;
  let appeal = state.appeal;
  let appealDelta = 0;

  /* ⓪ Lv.7 군도 셔틀 보트 — 30게임분마다 출발(정원 12명 · 무료) */
  let archipelago = state.archipelago;
  let archChanged = false;
  const stops = shuttleStops(state);
  if (archipelago && stops && archipelago.shuttle) {
    const shuttle = { ...archipelago.shuttle };
    if (shuttle.phase === 'idle' && isShuttleDeparture(minute)) {
      let boarded = 0;
      for (const g of guests) {
        if (g.phase !== 'shuttle' || g.rideTimer !== undefined) continue;
        if (boarded >= SHUTTLE_CAPACITY) break;
        if (g.atStop && g.destStop && g.atStop !== g.destStop) {
          g.rideTimer = SHUTTLE_RIDE_MINUTES;
          boarded += 1;
        }
      }
      if (boarded > 0) {
        shuttle.phase = 'out';
        // 손님 rideTimer 와 같은 박자 — 출발한 분에 1분이 흐르므로 남은 시간은 2-1
        shuttle.timer = SHUTTLE_RIDE_MINUTES - 1;
        shuttle.trips += 1;
        shuttle.lastDepartMinute = minute;
        archChanged = true;
      }
    } else if (shuttle.phase === 'out') {
      shuttle.timer -= 1;
      if (shuttle.timer <= 0) {
        shuttle.phase = 'back';
        shuttle.timer = SHUTTLE_RIDE_MINUTES;
      }
      archChanged = true;
    } else if (shuttle.phase === 'back') {
      shuttle.timer -= 1;
      if (shuttle.timer <= 0) {
        shuttle.phase = 'idle';
        shuttle.timer = 0;
      }
      archChanged = true;
    }
    if (archChanged) archipelago = { ...archipelago, shuttle };
  }

  /* ① 배 도착 —— 돛단배(정기·수시) + Phase 10 교통 진화: 여객선(Lv.3) · 수상비행기(Lv.5) · 열기구 VIP(Lv.5) ·
   *    대형 크루즈(Lv.7 성수기·축제일 · 마케팅 예약) — 정원에 마케팅 × 날씨 × 계절 구간/축제 × 러시/급감 배율 */
  const inflow = marketingInflow(state);
  const inflowMult =
    inflow.mult *
    weatherInflowMult(state.weather.today) *
    seasonInflowMult(state.time) *
    flowInflowMult(state.flow, today) *
    // Phase 13 — 섬 매력도: 낮은 매력도면 배가 작고 사람이 적게, 높으면 중간·큰 배로 스케일업
    appealInflowMult(state.appeal);
  const hasDock = state.buildings.some((b) => b.kind === 'dock');
  const spawnBoat = (
    kind: IslandBoat['kind'],
    baseSize: number,
    extra: { vip?: boolean } = {},
  ) => {
    // 부두를 짓기 전에는 관광객 배가 들어오지 않는다
    if (!hasDock) return;
    let size = Math.max(1, Math.round(baseSize * inflowMult * boatTransportMult(state.gather)));
    let boosted = inflow.flyer || inflow.sns || kind === 'cruise';
    if (viralBoats > 0) {
      size = Math.min(baseSize * 2, size * 2);
      viralBoats -= 1;
      boosted = true;
    }
    size = Math.min(MAX_BOAT_PASSENGERS, Math.max(1, size));
    const specialQueue: SpecialGuestKind[] = [];
    const canHostSpecial = kind === 'regular' || (kind === 'occasional' && nextRegularIndex >= REGULAR_ARRIVAL_MINUTES.length);
    if (canHostSpecial) {
      if (sim.todaySpecial.critic && !specialSpawned.critic) {
        specialQueue.push('critic');
        specialSpawned = { ...specialSpawned, critic: true };
      }
      if (sim.todaySpecial.influencer && !specialSpawned.influencer) {
        specialQueue.push('influencer');
        specialSpawned = { ...specialSpawned, influencer: true };
      }
    }
    boats.push({
      id: nextId++,
      kind,
      remaining: size,
      total: size,
      phase: 'arrive',
      // 2027-01-02 — 배 항해는 거리와 상관없이 고정 현실시간 속도(칸/초): 항해 시간 = 항로 길이 / 속도
      timer: boatTravelGameMinutes(dock.boatFar, dock.boatDock),
      duration: boatTravelGameMinutes(dock.boatFar, dock.boatDock),
      size: boatSizeFor(size),
      ...(specialQueue.length > 0 ? { specialQueue } : {}),
      ...(boosted ? { boosted: true } : {}),
      ...(extra.vip ? { vip: true } : {}),
    });
  };
  while (nextRegularIndex < REGULAR_ARRIVAL_MINUTES.length && REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= minute) {
    // 저장을 건너뛰어 시각이 크게 뛴 경우 지난 배를 몰아서 부르지 않는다
    if (minute - REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= 1) spawnBoat('regular', REGULAR_BOAT_SIZE);
    nextRegularIndex += 1;
  }
  const occasionalInterval = CONTINUOUS_INTERVAL;
  while (nextOccasionalMinute !== null && nextOccasionalMinute <= minute) {
    const at = nextOccasionalMinute;
    const collidesWithRegular = REGULAR_ARRIVAL_MINUTES.includes(at);
    if (at <= OCCASIONAL_LAST_MINUTE && !collidesWithRegular && minute - at <= 1) {
      const span = OCCASIONAL_MAX_GUESTS - OCCASIONAL_MIN_GUESTS + 1;
      spawnBoat('occasional', OCCASIONAL_MIN_GUESTS + Math.floor(rand() * span));
    }
    const nextAt = at + occasionalInterval;
    nextOccasionalMinute = nextAt <= OCCASIONAL_LAST_MINUTE ? nextAt : null;
  }
  // Phase 10 — 교통 진화 (GDD §10-G ③): 여객선 12명(Lv.3 · 11:00·16:00) · 수상비행기 16명(Lv.5 · 12:00)
  if (FERRY_ARRIVAL_MINUTES.includes(minute)) {
    spawnBoat('ferry', FERRY_GUESTS);
  }
  if (minute === SEAPLANE_ARRIVAL_MINUTE) {
    spawnBoat('seaplane', SEAPLANE_GUESTS);
  }
  // 열기구 VIP 2명 — Lv.5 · 맑은 날(맑음·무지개) 17:00 · 바람·비·눈이면 중단
  if (minute === BALLOON_ARRIVAL_MINUTE && (state.weather.today === 'sunny' || state.weather.today === 'rainbow')) {
    spawnBoat('balloon', BALLOON_VIP_GUESTS, { vip: true });
  }
  // 대형 크루즈 60명 — Lv.7 성수기·축제일 11:00 하루 한 번 + 마케팅 예약 크루즈
  const naturalCruise =
    state.time.day >= PEAK_START_DAY && minute === CRUISE_ARRIVAL_MINUTE && marketing.cruiseDoneDay !== today;
  if ((cruiseDueToday(state, today) || naturalCruise) && minute >= CRUISE_ARRIVAL_MINUTE && minute <= CRUISE_ARRIVAL_MINUTE + 1) {
    spawnBoat('cruise', kindSizeFor('cruise'));
    marketing = { ...marketing, cruiseDoneDay: today };
    marketingChanged = true;
  }

  /* ② 배 진행 — arrive(6분, 바다에서 들어와 정박) → docked(손님 수 + 1분, 한 명씩 하선) → leave(5분) */
  const leavingBoatIds = new Set<number>();
  const queueLenOf = (shopId: string) => guests.filter((g) => g.phase === 'queue' && g.shopId === shopId).length;

  /* ②-1 2027-01-02 — 본토 관광객 배회 + 여객선 시간표 (항구(부두)가 1개 이상일 때만 운항) */
  const ferryPier = mainlandPier(state.island.width, state.island.height);
  const ferryBoardedIds = new Set<number>();
  const FW = state.island.width;
  const FH = state.island.height;
  if (!hasDock || !ferryPier) {
    // 항구 0개 — 여객선은 절대 운항하지 않고 본토 관광객도 없다
    if (ferry.phase !== 'mainland' || ferry.passengers !== 0 || ferry.timer !== 0) {
      ferry = { ...ferry, phase: 'mainland', timer: 0, duration: 0, passengers: 0 };
      ferryChanged = true;
    }
    if (mainlandTourists.length > 0) {
      mainlandTourists = [];
      ferryChanged = true;
    }
  } else {
    // 부두가 새로 지어졌거나 새 날 — 오늘 남은 본토 출항 시각의 관광객을 채운다
    if (!mainlandTourists.some((t) => t.departAt >= minute) && minute < FERRY_LAST_MAINLAND_DEPARTURE) {
      const seeded = spawnMainlandTouristsForDay(FW, FH, minute, (sim.seed + today * 7919 + minute) >>> 0, nextId);
      if (seeded.tourists.length > 0) {
        mainlandTourists = [...mainlandTourists, ...seeded.tourists];
        nextId = seeded.nextId;
        ferryChanged = true;
      }
    }
    const travelMinutes = boatTravelGameMinutes(dock.boatDock, dock.boatFar);
    // 본토 관광객 배회 — 고정 현실시간 속도(칸/초). 출항 시각이 가까워지면 선착장으로 모인다
    mainlandTourists.forEach((t, index) => {
      if (t.phase === 'wander') {
        if (minute >= t.departAt - FERRY_PIER_HEAD_MINUTES) {
          const spot = mainlandPierSpot(index, ferryPier, FW, FH);
          t.tx = spot.x;
          t.ty = spot.y;
          t.phase = 'toPier';
        } else if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) {
          t.timer -= 1;
          if (t.timer <= 0) {
            const target = nextWanderTarget(t, FW, FH);
            t.tx = target.x;
            t.ty = target.y;
            t.timer = 3 + Math.floor(rand() * 8);
          }
        }
      } else if (t.phase === 'toPier') {
        if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) {
          t.phase = 'atPier';
          t.tx = t.gx;
          t.ty = t.gy;
        }
      } else {
        t.tx = t.gx;
        t.ty = t.gy;
      }
    });
    // 여객선 운항 — 본토 출항 → 섬 하선·체류 → 섬 출항 → 본토 회항
    if (ferry.phase === 'mainland') {
      if (ferry.nextMainlandDepart < minute) {
        ferry.nextMainlandDepart = nextMainlandDepartureAtOrAfter(minute) ?? 26 * 60 + 60;
      }
      if (minute >= ferry.nextMainlandDepart && minute - ferry.nextMainlandDepart <= 1) {
        let boarded = 0;
        mainlandTourists = mainlandTourists.filter((t) => {
          if (t.phase === 'atPier' && t.departAt <= ferry.nextMainlandDepart + 1) {
            boarded += 1;
            return false;
          }
          return true;
        });
        ferry = {
          ...ferry,
          phase: 'to-island',
          passengers: boarded,
          timer: travelMinutes,
          duration: travelMinutes,
          carriedToIsland: ferry.carriedToIsland + boarded,
        };
        ferryChanged = true;
      }
    } else if (ferry.phase === 'to-island') {
      ferry.timer -= 1;
      if (ferry.timer <= 0) {
        ferry.phase = 'island';
        ferry.timer = 0;
        ferry.duration = 0;
        // 섬 출항 시각 = 도착 + 정해진 정박 시간 (고정)
        ferry.nextIslandDepart = minute + FERRY_ISLAND_DWELL_MINUTES;
      }
      ferryChanged = true;
    } else if (ferry.phase === 'island') {
      ferry.timer += 1;
      if (ferry.passengers > 0) {
        // 한 명씩 하선 — 예산을 들고 섬에 온다
        const target = chooseGuestShop(state, runtimes, rand, { queueLenOf });
        guests.push({
          id: nextId++,
          look: Math.floor(rand() * GUEST_LOOK_COUNT),
          gx: dock.dockEnd.x + (((nextId * 37) % 5) - 2) * 0.14,
          gy: dock.dockEnd.y + (((nextId * 53) % 5) - 2) * 0.1,
          tx: dock.dockEnd.x,
          ty: dock.dockEnd.y,
          phase: 'walk',
          timer: 0,
          wp: 0,
          born: minute,
          budget: rollGuestBudget(rand),
          ...(target ? { shopId: target.id, visitsLeft: rollExtraVisits(rand) } : {}),
        });
        ferry.passengers -= 1;
        todayGuests += 1;
        totalGuests += 1;
        disembarked += 1;
      }
      ferryChanged = true;
      if (minute >= ferry.nextIslandDepart && ferry.passengers === 0) {
        // 섬 출항 — 항구에서 귀가를 기다리는 관광객이 승선한다
        let boarding = 0;
        for (const g of guests) {
          if (g.phase === 'leave' && g.atDock && !ferryBoardedIds.has(g.id)) {
            ferryBoardedIds.add(g.id);
            boarding += 1;
          }
        }
        ferry = {
          ...ferry,
          phase: 'to-mainland',
          passengers: boarding,
          timer: travelMinutes,
          duration: travelMinutes,
          carriedHome: ferry.carriedHome + boarding,
        };
        ferryChanged = true;
      }
    } else if (ferry.phase === 'to-mainland') {
      ferry.timer -= 1;
      if (ferry.timer <= 0) {
        ferry = {
          ...ferry,
          phase: 'mainland',
          passengers: 0,
          timer: 0,
          duration: 0,
          trips: ferry.trips + 1,
          nextMainlandDepart: nextMainlandDepartureAtOrAfter(minute) ?? 26 * 60 + 60,
        };
      }
      ferryChanged = true;
    }
  }

  for (const boat of boats) {
    if (boat.phase === 'arrive') {
      boat.timer -= 1;
      if (boat.timer <= 0) {
        boat.phase = 'docked';
        boat.duration = boat.remaining + 1;
        boat.timer = boat.duration;
      }
    } else if (boat.phase === 'docked') {
      if (boat.remaining > 0) {
        const special = boat.specialQueue && boat.specialQueue.length > 0 ? boat.specialQueue.shift() : undefined;
        // Phase 10 — 다중 가게 배분: 내릴 때 갈 가게를 고른다 (대기줄이 덜 붐비는 곳 우선 · 몰리면 자동 분산)
        const target = chooseGuestShop(state, runtimes, rand, { queueLenOf });
        guests.push({
          id: nextId++,
          look: Math.floor(rand() * GUEST_LOOK_COUNT),
          gx: dock.dockEnd.x + (((nextId * 37) % 5) - 2) * 0.14,
          gy: dock.dockEnd.y + (((nextId * 53) % 5) - 2) * 0.1,
          tx: dock.dockEnd.x,
          ty: dock.dockEnd.y,
          phase: 'walk',
          timer: 0,
          wp: 0,
          born: minute,
          budget: rollGuestBudget(rand),
          ...(target ? { shopId: target.id, visitsLeft: rollExtraVisits(rand) } : {}),
          ...(special ? { special } : {}),
          ...(boat.boosted ? { boosted: true } : {}),
          ...(boat.vip ? { vip: true } : {}),
        });
        boat.remaining -= 1;
        todayGuests += 1;
        totalGuests += 1;
        disembarked += 1;
      }
      boat.timer -= 1;
      if (boat.timer <= 0) {
        boat.phase = 'leave';
        // 귀항도 같은 고정 속도 — 거리 비례 항해 시간
        const leaveMinutes = boatTravelGameMinutes(dock.boatDock, dock.boatFar);
        boat.timer = leaveMinutes;
        boat.duration = leaveMinutes;
      }
    } else {
      boat.timer -= 1;
      if (boat.timer <= 0) leavingBoatIds.add(boat.id);
    }
  }
  if (leavingBoatIds.size > 0) boats = boats.filter((boat) => !leavingBoatIds.has(boat.id));

  /* ③ 손님 진행 */
  const queueOf = (shopId: string) =>
    guests.filter((guest) => guest.phase === 'queue' && guest.shopId === shopId).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  const insideCount = (shopId: string) => guests.filter((guest) => guest.phase === 'inside' && guest.shopId === shopId).length;
  const reactCount = (shopId: string) => guests.filter((guest) => guest.phase === 'react' && guest.shopId === shopId).length;
  const stayCount = (shopId: string) => guests.filter((guest) => guest.phase === 'stay' && guest.shopId === shopId).length;

  // 2027-01-02 — 관광객 걷기 속도는 고정 현실시간 속도
  void speedAtTile;
  // 대기줄 번호를 가게별로 앞에서부터 다시 매긴다
  for (const shopId of runtimes.keys()) {
    queueOf(shopId).forEach((guest, index) => {
      guest.slot = index;
    });
  }

  let reviews = state.reviews;
  let shopRatings = state.reputation.shops;
  let repLog = state.reputation.log;
  let islandRep = state.resources.reputation;
  let coinEarned = 0;
  const salesByShop: Record<string, number> = {};
  const goneGuestIds = new Set<number>();
  let inventory: InventoryState = state.inventory;
  let inventoryChanged = false;
  let trash = state.trash;

  const remodeling = state.recovery.remodeling;
  const remodelingActive = remodeling.activeOnDay === today;

  // Phase 10 — 군도 연결 요소 (셔틀 필요 여부 판정)
  const comps: Landmasses | null = archipelago ? landmassMap(state.island) : null;
  const compMainStop = comps && stops ? compAt(comps, stops.main.x + 0.5, stops.main.y + 0.5) : -1;
  const compIsletStop = comps && stops ? compAt(comps, stops.islet.x + 0.5, stops.islet.y + 0.5) : -1;

  /** 지금 위치에서 목표(가게 입구 또는 부두)까지 — 다른 육지면 셔틀 정류장으로 */
  const routeToward = (
    guest: IslandGuest,
    goalTile: TileXY,
  ): { route: Pt[]; stopId?: string; destStopId?: string } => {
    const from = { x: guest.gx, y: guest.gy };
    if (comps && stops) {
      const cg = compAt(comps, from.x, from.y);
      const ct = compAt(comps, goalTile.x + 0.5, goalTile.y + 0.5);
      if (cg >= 0 && ct >= 0 && cg !== ct) {
        const fromStop = cg === compMainStop ? stops.main : cg === compIsletStop ? stops.islet : null;
        const toStop = fromStop === stops.main ? stops.islet : fromStop === stops.islet ? stops.main : null;
        if (fromStop && toStop) {
          return {
            route: findRoute(state, from, { x: fromStop.x, y: fromStop.y }),
            stopId: fromStop.id,
            destStopId: toStop.id,
          };
        }
      }
    }
    return { route: findRoute(state, from, goalTile) };
  };

  /** Phase 13 — 컴팩트 한줄평 말풍선 추가 (한 번에 최근 5개까지만 — 48×48 스트레스에도 부담 없게) */
  const pushCommentFx = (
    gx: number,
    gy: number,
    commentKey: string,
    sat: number,
    dir: 'up' | 'down' | 'same',
  ) => {
    let commentCount = 0;
    for (const it of fx) if (it.kind === 'comment') commentCount += 1;
    if (commentCount >= 5) {
      let dropIdx = -1;
      for (let i = 0; i < fx.length; i += 1) {
        if (fx[i].kind === 'comment') {
          dropIdx = i;
          break;
        }
      }
      if (dropIdx >= 0) fx.splice(dropIdx, 1);
    }
    fx.push({
      id: nextId++,
      kind: 'comment',
      gx,
      gy,
      text: commentKey,
      born: minute,
      ttl: FX_BUBBLE_TTL,
      sat,
      appealDir: dir,
    });
  };

  const recordReview = (shopId: string, mood: ReviewMood, rating: number, text: string, cause: ReviewCause | undefined, sat?: number) => {
    const clockMinute = Math.min(1439, minute % 1440);
    const date = { season: state.time.season, day: state.time.day, year: state.time.year, minute: clockMinute };
    const review: ReviewEntry = {
      id: `rev-${nextId++}`,
      shopId,
      mood,
      rating,
      text,
      at: date,
      ...(cause ? { cause } : {}),
      ...(sat !== undefined ? { sat } : {}),
    };
    reviews = [review, ...reviews].slice(0, MAX_REVIEWS);
    const prevShop = shopRatings[shopId] ?? state.resources.reputation;
    let newShop = recentAverageRating(reviews, shopId, prevShop);
    let newIsland = recentAverageRating(reviews, null, islandRep);
    if (remodelingActive) {
      if (remodeling.shopId === shopId && remodeling.floorShop !== null) newShop = Math.max(newShop, remodeling.floorShop);
      if (remodeling.floorIsland !== null) newIsland = Math.max(newIsland, remodeling.floorIsland);
      newShop = Math.min(5, Math.round(newShop * 100) / 100);
      newIsland = Math.min(5, Math.round(newIsland * 100) / 100);
    }
    shopRatings = { ...shopRatings, [shopId]: newShop };
    islandRep = newIsland;
    repLog = [
      {
        season: date.season,
        day: date.day,
        year: date.year,
        minute: date.minute,
        island: newIsland,
        shopId,
        delta: Math.round((newShop - prevShop) * 100) / 100,
        reason: text,
      },
      ...repLog,
    ].slice(0, MAX_REPUTATION_LOG);
  };

  /** 이용 완료 — 만족 판정 · 매출 · 리뷰 · 반응 (가게 공용) */
  const completeVisit = (guest: IslandGuest, rt: ShopRuntime) => {
    const b = rt.b;
    const grade: IngredientGrade = guest.grade ?? 'basic';
    const fresh: FreshState = guest.fresh ?? freshStateOf(grade, null);
    const special = guest.special;
    const breakdown: SatisfactionBreakdown = satisfactionBreakdown(state, b, {
      queueLength: queueOf(b.id).length,
      grade,
      fresh,
      special,
      vip: guest.vip,
    });
    // Phase 13 — 10점 만점 만족도: 웨이팅·속도 / 음식·서비스 품질 / 유흥·즐길 거리
    const waitedMinutes = Math.max(0, guest.waited ?? 0);
    // 2027-01-02 — 테이크아웃 카페: 주문한 메뉴 가격으로 결제 · 제작 속도는 메뉴 기본 시간 기준
    const isCafe = b.kind === 'takeout-cafe';
    const menuId = isCafe ? guest.menu ?? DEFAULT_CAFE_MENU : undefined;
    const satResult = visitSatisfaction(state, b, {
      waitedMinutes,
      grade,
      fresh,
      ...(menuId ? { menu: menuId } : {}),
    });
    const sat = satResult.score;
    const mood: ReviewMood = moodForSatisfaction(sat);
    const sale: SaleBreakdown = saleBreakdown(state, b, {
      mood,
      grade,
      fresh,
      special,
      vip: guest.vip,
      ...(menuId ? { menu: menuId } : {}),
    });
    // 2027-01-02 — 만족도 기반 예산 소비: 결제한 만큼 예산이 줄고, 다 쓰면(살 메뉴가 없으면) 귀가
    const prevBudget = guest.budget ?? GUEST_BUDGET_MAX;
    guest.budget = Math.max(0, prevBudget - sale.total);
    if (menuId) guest.ordered = [...(guest.ordered ?? []), menuId];
    coinEarned += sale.total;
    salesByShop[b.id] = (salesByShop[b.id] ?? 0) + sale.total;
    if (guest.boosted) {
      marketing = { ...marketing, todayExtraSales: marketing.todayExtraSales + sale.total };
      marketingChanged = true;
    }

    const cause: ReviewCause | undefined = mood === 'bad' ? classifyBadCause(breakdown) : undefined;
    let text = pickReviewTextForShop(b.kind, mood, grade, cause, rand);
    if (special === 'influencer' && mood === 'love') {
      text = INFLUENCER_VIRAL_LINES[Math.floor(rand() * INFLUENCER_VIRAL_LINES.length)];
      viralBoats = Math.min(MAX_VIRAL_BOATS, viralBoats + 1);
    } else if (special === 'critic' && mood === 'love') {
      text = CRITIC_PRAISE_LINES[Math.floor(rand() * CRITIC_PRAISE_LINES.length)];
    } else if (special === 'critic' && mood === 'bad') {
      text = CRITIC_BAD_LINES[Math.floor(rand() * CRITIC_BAD_LINES.length)];
    } else if (special === 'influencer' && mood === 'bad') {
      text = INFLUENCER_BAD_LINES[Math.floor(rand() * INFLUENCER_BAD_LINES.length)];
    }
    recordReview(b.id, mood, ratingForSatisfaction(sat), text, cause, sat);
    // Phase 10 — ⭐5 입소문 체질: 광고 손님 악평 가중치 +20%/레벨 확률로 악평 1건 추가
    if (guest.boosted && mood === 'bad' && marketingPerkMultiplier(state.meta) > 1) {
      const extraChance = marketingPerkMultiplier(state.meta) - 1;
      if (rand() < extraChance) recordReview(b.id, 'bad', 1, text, cause, sat);
    }
    if (special === 'critic' && mood === 'love' && (grade === 'premium' || grade === 'rare')) {
      shopRatings = {
        ...shopRatings,
        [b.id]: Math.min(5, Math.round(((shopRatings[b.id] ?? islandRep) + 0.1) * 100) / 100),
      };
      islandRep = Math.min(5, Math.round((islandRep + 0.1) * 100) / 100);
    }
    if (special && mood === 'bad') {
      for (let k = 1; k < SPECIAL_BAD_REVIEW_COUNT; k += 1) {
        recordReview(b.id, 'bad', 1, text, cause, sat);
      }
    }

    // Phase 13 — 관광객 개인 누적 (떠날 때 최종 10점 만족도 → 매력도)
    guest.satSum = (guest.satSum ?? 0) + sat;
    guest.satCount = (guest.satCount ?? 0) + 1;

    guest.phase = 'react';
    guest.timer = REACT_MINUTES;
    guest.mood = mood;
    guest.slot = undefined;
    guest.serviceTotal = undefined;
    guest.grade = undefined;
    guest.fresh = undefined;
    guest.special = undefined;
    guest.boosted = undefined;
    guest.vip = undefined;
    guest.waited = undefined;
    guest.queuedAt = undefined;
    guest.menu = undefined;
    guest.gx = rt.windowSpot.x;
    guest.gy = rt.windowSpot.y;
    guest.tx = rt.windowSpot.x;
    guest.ty = rt.windowSpot.y;
    clearRoute(guest);
    // Phase 13 — 컴팩트 한줄평 말풍선 (10점 만족도 + 랜덤 멘트)
    pushCommentFx(rt.windowSpot.x, rt.windowSpot.y, pickGuestComment(sat, satResult, rand), sat, appealDirection(sat));
    fx.push({
      id: nextId++,
      kind: 'coin',
      gx: rt.windowSpot.x,
      gy: rt.windowSpot.y,
      text: `+${sale.total}G`,
      born: minute,
      ttl: FX_COIN_TTL,
    });
  };

  /** 2027-01-02 — 이 예산으로 주문할 수 있는 테이크아웃 카페 건물 (영업 중 · 줄 여유 · 해금 메뉴 있음) */
  const affordableCafeBuilding = (budget: number, excludeId?: string): IslandState['buildings'][number] | null => {
    for (const rt of runtimes.values()) {
      if (rt.b.kind !== 'takeout-cafe') continue;
      if (excludeId && rt.b.id === excludeId) continue;
      if (!shopAcceptingOrders(rt.b.kind, minute)) continue;
      if (queueLenOf(rt.b.id) >= rt.queueMax) continue;
      if (cafeAffordableMenus(state, rt.b.id, budget).length === 0) continue;
      return rt.b;
    }
    return null;
  };

  for (const guest of guests) {
    if (ferryBoardedIds.has(guest.id)) continue;
    if (guest.phase === 'walk') {
      let rt = guest.shopId ? runtimes.get(guest.shopId) : undefined;
      if (!rt) {
        // 가게가 사라졌거나(철거·비시즌) 아직 정하지 않았으면 새로 고른다
        if (guest.shopId !== undefined && !shopById.has(guest.shopId)) guest.shopId = undefined;
        const alt = chooseGuestShop(state, runtimes, rand, { queueLenOf });
        if (!alt) {
          guest.phase = 'leave';
          guest.wp = 0;
          guest.shopId = undefined;
          continue;
        }
        guest.shopId = alt.id;
        if (guest.visitsLeft === undefined) guest.visitsLeft = rollExtraVisits(rand);
        rt = runtimes.get(alt.id)!;
      }
      const plan = ensureRoute(guest, `shop:${rt.b.id}`, () => routeToward(guest, rt.entrance));
      const { done } = advanceAlongRoute(state, guest, 1);
      if (done) {
        if (plan.stopId && plan.destStopId) {
          // 셔틀 정류장에 도착 — 셔틀을 기다린다
          guest.phase = 'shuttle';
          guest.atStop = plan.stopId;
          guest.destStop = plan.destStopId;
          guest.rideTimer = undefined;
          guest.tx = guest.gx;
          guest.ty = guest.gy;
        } else {
          const waiting = queueOf(rt.b.id);
          const soldOut =
            rt.stockUse > 0 && isSoldOutLots(inventory.shops[rt.b.id]?.lots ?? []);
          // 2027-01-02 — 테이크아웃 카페: 예산으로 살 수 있는 해금 메뉴가 없으면 주문 없이 항구로 돌아간다
          if (rt.b.kind === 'takeout-cafe' && cafeAffordableMenus(state, rt.b.id, guest.budget ?? GUEST_BUDGET_MAX).length === 0) {
            guest.phase = 'leave';
            guest.atDock = false;
            guest.visitsLeft = 0;
            guest.shopId = undefined;
            guest.wp = 0;
            clearRoute(guest);
            continue;
          }
          if (!shopAcceptingOrders(rt.b.kind, minute) || soldOut) {
            // 주문 거절 — 영업 종료/재고 없음. 무조건 받아주지 않는다 (악평 남기고 다른 곳/퇴장)
            // Phase 13 — 10점 만족도: 품절 헛걸음은 품질 1점 → 낮은 점수 · 매력도 하락 · 한줄평
            const soSat = visitSatisfaction(state, rt.b, {
              waitedMinutes: Math.max(0, guest.waited ?? 0),
              grade: 'basic',
              fresh: 'none',
              soldOut: true,
            }).score;
            recordReview(
              rt.b.id,
              'bad',
              ratingForSatisfaction(soSat),
              soldOut ? SOLD_OUT_REVIEW_TEXT : '영업이 끝나서 주문을 못 받았어요…',
              soldOut ? 'soldout' : 'other',
              soSat,
            );
            guest.satSum = (guest.satSum ?? 0) + soSat;
            guest.satCount = (guest.satCount ?? 0) + 1;
            if (soldOut) guest.soldOutHit = true;
            guest.phase = 'react';
            guest.timer = REACT_MINUTES;
            guest.mood = 'bad';
            guest.tx = guest.gx;
            guest.ty = guest.gy;
            clearRoute(guest);
            pushCommentFx(
              rt.windowSpot.x,
              rt.windowSpot.y,
              pickGuestComment(
                soSat,
                { soldOut, waitScore: 5, speedScore: 5, funScore: entertainmentScore(state), qualityScore: 1 },
                rand,
              ),
              soSat,
              appealDirection(soSat),
            );
          } else if (waiting.length < rt.queueMax) {
            // 줄 맨 뒤에 선다 — 순서대로 한 명씩 주문·수령
            guest.phase = 'queue';
            clearRoute(guest);
            guest.slot = waiting.length;
            guest.waited = 0;
            guest.queuedAt = minute;
            const spot = rt.slots[Math.min(guest.slot, rt.slots.length - 1)];
            guest.tx = spot.x;
            guest.ty = spot.y;
          } else {
            // 대기줄이 꽉 참 — 덜 붐비는 다른 가게로 가거나, 갈 곳이 없으면 실망하고 떠난다
            const alt = chooseGuestShop(state, runtimes, rand, { excludeId: rt.b.id, queueLenOf });
            if (alt) {
              guest.shopId = alt.id;
            } else {
              const qSat = visitSatisfaction(state, rt.b, { waitedMinutes: Math.max(0, guest.waited ?? 0), grade: 'basic', fresh: 'none' }).score;
              recordReview(rt.b.id, 'bad', ratingForSatisfaction(qSat), '줄이 너무 길어서 그냥 나왔어요…', 'queue', qSat);
              guest.satSum = (guest.satSum ?? 0) + qSat;
              guest.satCount = (guest.satCount ?? 0) + 1;
              guest.phase = 'react';
              guest.timer = REACT_MINUTES;
              guest.mood = 'bad';
              guest.visitsLeft = 0;
              guest.tx = guest.gx;
              guest.ty = guest.gy;
              clearRoute(guest);
              fx.push({ id: nextId++, kind: 'bubble', gx: rt.windowSpot.x, gy: rt.windowSpot.y, text: 'bad', born: minute, ttl: FX_BUBBLE_TTL });
            }
          }
        }
      }
    } else if (guest.phase === 'shuttle') {
      if (guest.rideTimer !== undefined) {
        guest.rideTimer -= 1;
        if (guest.rideTimer <= 0) {
          guest.rideTimer = undefined;
          const dest = guest.destStop ? shopById.get(guest.destStop) : undefined;
          guest.atStop = undefined;
          guest.destStop = undefined;
          if (dest) {
            guest.gx = dest.x + 0.5;
            guest.gy = dest.y + 0.5;
            guest.tx = guest.gx;
            guest.ty = guest.gy;
          }
          if (guest.shopId === undefined) guest.phase = 'leave';
          else guest.phase = 'walk';
          guest.wp = 0;
        }
      } else if (guest.atStop) {
        // 정류장에 도착한 자리 그대로 서서 기다린다 (매 분 정류장 중앙으로 끌어당기면 순간이동처럼 보인다)
        guest.tx = guest.gx;
        guest.ty = guest.gy;
      } else {
        guest.phase = 'walk';
      }
    } else if (guest.phase === 'stay') {
      // Phase 10 — 펜션 1박 체류: 다음 날 06:00 이후 아침 리뷰 (숙소 컨디션: 조명 30 · 청결 25 · 온기 20 · 서비스 25)
      const b = guest.shopId ? shopById.get(guest.shopId) : undefined;
      if (!b) {
        guest.phase = 'leave';
        guest.shopId = undefined;
        continue;
      }
      if (guest.stayStartDay !== undefined && today > guest.stayStartDay) {
        const rt = runtimes.get(b.id);
        const windowSpot = rt ? rt.windowSpot : { x: guest.gx, y: guest.gy };
        const cond = pensionMorningCondition(state, b);
        const grade: IngredientGrade = guest.grade ?? 'basic';
        const fresh: FreshState = guest.fresh ?? freshStateOf(grade, null);
        // Phase 13 — 10점 만족도 (펜션은 기다림 0 · 숙소 컨디션은 기존 chance 를 ± 로 반영)
        const satBase = visitSatisfaction(state, b, { waitedMinutes: 0, grade, fresh });
        const condShift = Math.round((cond.chance - 0.5) * 4);
        const sat = Math.min(10, Math.max(1, satBase.score + condShift));
        const mood = moodForSatisfaction(sat);
        const sale = saleBreakdown(state, b, { mood, grade, fresh, special: guest.special, vip: guest.vip });
        coinEarned += sale.total;
        salesByShop[b.id] = (salesByShop[b.id] ?? 0) + sale.total;
        if (guest.boosted) {
          marketing = { ...marketing, todayExtraSales: marketing.todayExtraSales + sale.total };
          marketingChanged = true;
        }
        const cause: ReviewCause | undefined = mood === 'bad' ? (cleanLow(cond) ? 'trash' : 'other') : undefined;
        const lines = PENSION_MORNING_LINES[mood];
        let text = lines[Math.floor(rand() * lines.length)];
        if (guest.special === 'critic' && mood === 'bad') text = CRITIC_BAD_LINES[0];
        if (guest.special === 'influencer' && mood === 'bad') text = INFLUENCER_BAD_LINES[0];
        recordReview(b.id, mood, ratingForSatisfaction(sat), text, cause, sat);
        guest.satSum = (guest.satSum ?? 0) + sat;
        guest.satCount = (guest.satCount ?? 0) + 1;
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.mood = mood;
        guest.visitsLeft = 1; // 아침 재방문 1곳 (베이커리·카페·온천 등)
        guest.stayStartDay = undefined;
        guest.grade = undefined;
        guest.fresh = undefined;
        guest.special = undefined;
        guest.boosted = undefined;
        guest.vip = undefined;
        guest.gx = windowSpot.x;
        guest.gy = windowSpot.y;
        guest.tx = windowSpot.x;
        guest.ty = windowSpot.y;
        pushCommentFx(windowSpot.x, windowSpot.y, pickGuestComment(sat, satBase, rand), sat, appealDirection(sat));
        fx.push({ id: nextId++, kind: 'coin', gx: windowSpot.x, gy: windowSpot.y, text: `+${sale.total}G`, born: minute, ttl: FX_COIN_TTL });
      }
    } else if (guest.phase === 'queue') {
      const rt = guest.shopId ? runtimes.get(guest.shopId) : undefined;
      if (!rt) {
        guest.phase = 'walk';
        guest.slot = undefined;
        continue;
      }
      // 줄이 너무 오래 걸리면 이탈한다 (맨 앞 손님은 주문 직전이라 제외)
      guest.waited = (guest.waited ?? 0) + 1;
      if ((guest.slot ?? 0) > 0 && guest.waited > queuePatience(guest.id)) {
        const qSat = visitSatisfaction(state, rt.b, { waitedMinutes: Math.max(0, guest.waited ?? 0), grade: 'basic', fresh: 'none' }).score;
        recordReview(rt.b.id, 'bad', ratingForSatisfaction(qSat), '줄이 너무 길어서 그냥 나왔어요…', 'queue', qSat);
        guest.satSum = (guest.satSum ?? 0) + qSat;
        guest.satCount = (guest.satCount ?? 0) + 1;
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.mood = 'bad';
        guest.slot = undefined;
        guest.waited = undefined;
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        clearRoute(guest);
        fx.push({ id: nextId++, kind: 'bubble', gx: guest.gx, gy: guest.gy, text: 'bad', born: minute, ttl: FX_BUBBLE_TTL });
        continue;
      }
      const spot = rt.slots[Math.min(guest.slot ?? 0, rt.slots.length - 1)];
      guest.tx = spot.x;
      guest.ty = spot.y;
      const res = moveToward(guest.gx, guest.gy, spot.x, spot.y, GUEST_TILES_PER_GAME_MINUTE);
      guest.gx = res.x;
      guest.gy = res.y;
    } else if (guest.phase === 'inside') {
      guest.timer -= 1;
      const rt = guest.shopId ? runtimes.get(guest.shopId) : undefined;
      if (guest.timer <= 0 && rt) {
        completeVisit(guest, rt);
      } else if (guest.timer <= 0) {
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.grade = undefined;
        guest.fresh = undefined;
        guest.special = undefined;
        guest.boosted = undefined;
        guest.vip = undefined;
      }
    } else if (guest.phase === 'react') {
      guest.timer -= 1;
      if (guest.timer <= 0) {
        // 2027-01-02 — 만족도 기반 예산 소비:
        //  불만(😤, 만족도 기준 미달)이면 돈을 더 쓰지 않고 바로 항구로 가서 배를 타고 떠난다
        //  만족(😍/😐)이면 남은 예산으로 살 메뉴가 있을 때까지 즐겁게 소비한다
        const satisfied = guest.mood !== 'bad';
        const budget = guest.budget ?? GUEST_BUDGET_MAX;
        const canSpend = satisfied && guestCanAffordMore(state, budget);
        const leaveNow = () => {
          guest.phase = 'leave';
          guest.atDock = false;
          guest.wp = 0;
          guest.visitsLeft = 0;
          guest.shopId = undefined;
          clearRoute(guest);
        };
        if (!canSpend) {
          leaveNow();
        } else {
          const lastKind = guest.shopId ? shopById.get(guest.shopId)?.kind : undefined;
          const visitsLeft = guest.visitsLeft ?? 0;
          if (lastKind === 'takeout-cafe') {
            // 같은 카페에 다시 줄 서거나, 다른 가게가 있으면 그곳으로
            const alt = chooseGuestShop(state, runtimes, rand, { excludeId: guest.shopId, queueLenOf });
            const same =
              guest.shopId && runtimes.has(guest.shopId) && cafeAffordableMenus(state, guest.shopId, budget).length > 0
                ? shopById.get(guest.shopId) ?? null
                : null;
            const target = alt ?? same;
            if (target) {
              guest.shopId = target.id;
              guest.phase = 'walk';
              guest.wp = 0;
              clearRoute(guest);
            } else {
              leaveNow();
            }
          } else if (visitsLeft > 0) {
            const alt = chooseGuestShop(state, runtimes, rand, { excludeId: guest.shopId, queueLenOf });
            if (alt) {
              guest.visitsLeft = visitsLeft - 1;
              guest.shopId = alt.id;
              guest.phase = 'walk';
              guest.wp = 0;
              clearRoute(guest);
            } else {
              const cafeTarget = affordableCafeBuilding(budget, guest.shopId);
              if (cafeTarget) {
                guest.shopId = cafeTarget.id;
                guest.phase = 'walk';
                guest.wp = 0;
                clearRoute(guest);
              } else {
                leaveNow();
              }
            }
          } else {
            // 남은 예산으로 카페 메뉴를 살 수 있으면 카페로 소비하러 간다
            const cafeTarget = affordableCafeBuilding(budget, guest.shopId);
            if (cafeTarget) {
              guest.shopId = cafeTarget.id;
              guest.phase = 'walk';
              guest.wp = 0;
              clearRoute(guest);
            } else {
              leaveNow();
            }
          }
        }
      }
    } else {
      // leave — 부두로 돌아가 여객선 시간표에 맞춰 승선한다 (다른 섬이면 셔틀로 본섬까지)
      if (guest.atDock) {
        // 항구에 도착 — 정해진 여객선 출항 시각에 승선한다 (ferry 블록에서 처리)
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        continue;
      }
      const plan = ensureRoute(guest, 'dock', () => routeToward(guest, dock.dockTile));
      const { done } = advanceAlongRoute(state, guest, 1);
      if (done && plan.stopId && plan.destStopId) {
        guest.phase = 'shuttle';
        guest.atStop = plan.stopId;
        guest.destStop = plan.destStopId;
        guest.rideTimer = undefined;
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        clearRoute(guest);
      } else if (done) {
        guest.atDock = true;
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        guest.wp = 0;
        clearRoute(guest);
      }
    }
  }
  // 여객선 출항으로 본토로 돌아간 관광객 — 섬 체류 종료 처리
  for (const id of ferryBoardedIds) goneGuestIds.add(id);
  // 유닛 겹침 금지 없음 — 스타크래프트처럼 최대한 붙을 수 있게 강제 분리를 두지 않는다 (2027-01-02)
  if (goneGuestIds.size > 0) {
    // Phase 13 — 떠나는 관광객마다 최종 10점 만족도 → 섬 매력도 증감 (≥6 ↑ · <6 ↓) + 한줄평 말풍선
    for (const gone of guests) {
      if (!goneGuestIds.has(gone.id)) continue;
      const finalSat = guestFinalSatisfaction(gone.satSum ?? 0, gone.satCount ?? 0, gone.soldOutHit === true);
      appealDelta += appealDeltaFor(finalSat);
      const dir = appealDirection(finalSat);
      pushCommentFx(
        gone.gx,
        gone.gy,
        pickGuestComment(finalSat, { soldOut: gone.soldOutHit === true, waitScore: 5, speedScore: 5, funScore: entertainmentScore(state), qualityScore: 5 }, rand),
        finalSat,
        dir,
      );
    }
    appeal = clampAppeal(state.appeal + appealDelta);
    guests = guests.filter((guest) => !goneGuestIds.has(guest.id));
    exitedGuests += goneGuestIds.size;
    // Phase 8 — 손님 10명이 떠날 때마다 쓰레기 1개 (GDD §10-G ④)
    const before = Math.floor(sim.exitedGuests / TRASH_PER_EXITS);
    const after = Math.floor(exitedGuests / TRASH_PER_EXITS);
    for (let k = 0; k < after - before; k += 1) trash = addTrashItem(state, trash);
  }

  /* ⑤ 가게별 대기줄 맨 앞 손님 입장 — 처리 슬롯(직원 수)이 비었을 때 (펜션은 숙박 정원만큼 체크인) */
  for (const rt of runtimes.values()) {
    const b = rt.b;
    const front = queueOf(b.id)[0];
    if (rt.isPension) {
      if (!front || stayCount(b.id) >= rt.stayCap) continue;
      const spot = rt.slots[0];
      if (Math.hypot(front.gx - spot.x, front.gy - spot.y) >= 0.08) continue;
      // 체크인 — 식자재(어메니티) 1칸 소모
      let grade: IngredientGrade = 'basic';
      let fresh: FreshState = 'none';
      if (rt.stockUse > 0) {
        const lots = inventory.shops[b.id]?.lots ?? [];
        const taken = consumeStockFromLots(lots, rt.stockUse);
        if (!taken.ok) {
          const waited = Math.max(0, minute - (front.queuedAt ?? minute));
          const soSat = visitSatisfaction(state, b, { waitedMinutes: waited, grade: 'basic', fresh: 'none', soldOut: true }).score;
          recordReview(b.id, 'bad', ratingForSatisfaction(soSat), SOLD_OUT_REVIEW_TEXT, 'soldout', soSat);
          front.satSum = (front.satSum ?? 0) + soSat;
          front.satCount = (front.satCount ?? 0) + 1;
          front.soldOutHit = true;
          front.phase = 'react';
          front.timer = REACT_MINUTES;
          front.mood = 'bad';
          front.slot = undefined;
          front.gx = rt.windowSpot.x;
          front.gy = rt.windowSpot.y;
          front.tx = rt.windowSpot.x;
          front.ty = rt.windowSpot.y;
    clearRoute(front);
          front.queuedAt = undefined;
          pushCommentFx(rt.windowSpot.x, rt.windowSpot.y, pickGuestComment(soSat, { soldOut: true, waitScore: 5, speedScore: 5, funScore: entertainmentScore(state), qualityScore: 1 }, rand), soSat, appealDirection(soSat));
          continue;
        }
        inventory = { shops: { ...inventory.shops, [b.id]: { lots: taken.lots } } };
        inventoryChanged = true;
        grade = taken.grade;
        fresh = taken.fresh;
      }
      front.phase = 'stay';
      front.slot = undefined;
      front.tx = front.gx;
      front.ty = front.gy; clearRoute(front);
      front.grade = grade;
      front.fresh = fresh;
      front.stayStartDay = today;
      continue;
    }
    /** 대기줄 맨 앞 손님 한 명을 가게 안으로 들인다 — 성공하면 true */
    const enterShop = (front: IslandGuest): boolean => {
      // 2027-01-02 테이크아웃 카페 — 동시 제조 슬롯 = min(고객 응대 동시 주문 수, 커피머신 대수): 여러 잔을 병렬 제조
      if (b.kind === 'takeout-cafe') {
        if (insideCount(b.id) >= cafeSlotsFor(state, b.id)) return false;
      } else if (insideCount(b.id) + reactCount(b.id) >= processingSlots(state, b)) return false;
      const spot = rt.slots[0];
      if (Math.hypot(front.gx - spot.x, front.gy - spot.y) >= 0.08) return false;
      let grade: IngredientGrade = 'basic';
      let fresh: FreshState = 'none';
      if (rt.stockUse > 0) {
        const lots = inventory.shops[b.id]?.lots ?? [];
        const taken = consumeStockFromLots(lots, rt.stockUse);
        if (!taken.ok) {
          const waited = Math.max(0, minute - (front.queuedAt ?? minute));
          const soSat = visitSatisfaction(state, b, { waitedMinutes: waited, grade: 'basic', fresh: 'none', soldOut: true }).score;
          recordReview(b.id, 'bad', ratingForSatisfaction(soSat), SOLD_OUT_REVIEW_TEXT, 'soldout', soSat);
          front.satSum = (front.satSum ?? 0) + soSat;
          front.satCount = (front.satCount ?? 0) + 1;
          front.soldOutHit = true;
          front.phase = 'react';
          front.timer = REACT_MINUTES;
          front.mood = 'bad';
          front.slot = undefined;
          front.gx = rt.windowSpot.x;
          front.gy = rt.windowSpot.y;
          front.tx = rt.windowSpot.x;
          front.ty = rt.windowSpot.y;
          clearRoute(front);
          front.queuedAt = undefined;
          pushCommentFx(rt.windowSpot.x, rt.windowSpot.y, pickGuestComment(soSat, { soldOut: true, waitScore: 5, speedScore: 5, funScore: entertainmentScore(state), qualityScore: 1 }, rand), soSat, appealDirection(soSat));
          return false;
        }
        inventory = { shops: { ...inventory.shops, [b.id]: { lots: taken.lots } } };
        inventoryChanged = true;
        grade = taken.grade;
        fresh = taken.fresh;
      }
      // 주문 접수(1분) → 조리(나머지) — 손님은 창구 앞에서 기다리고, 완료되면 수령한다
      front.phase = 'inside';
      if (b.kind === 'takeout-cafe') {
        // 2027-01-02 — 해금 메뉴 중 예산으로 살 수 있는 것을 주문, 제작 시간 = 기본 × 직원 배율 × (1 - 요리 숙련도 %)
        const affordable = cafeAffordableMenus(state, b.id, front.budget ?? GUEST_BUDGET_MAX);
        const pick = affordable[Math.floor(rand() * affordable.length)] ?? cafeMenu(DEFAULT_CAFE_MENU)!;
        front.menu = pick.id;
        const orderMinutes = cafeOrderMinutesFor(state, b.id, pick.id);
        front.timer = orderMinutes;
        front.serviceTotal = orderMinutes;
      } else {
        front.timer = rt.serviceMinutes;
        front.serviceTotal = rt.serviceMinutes;
      }
      front.waited = undefined;
      front.slot = undefined;
      // Phase 13 — 대기줄에선 뒤 입장까지 기다린 게임 분 (10점 만족도의 웨이팅 점수)
      front.waited = Math.max(0, minute - (front.queuedAt ?? minute));
      front.queuedAt = undefined;
      front.gx = rt.windowSpot.x;
      front.gy = rt.windowSpot.y;
      front.tx = rt.windowSpot.x;
      front.ty = rt.windowSpot.y;
      clearRoute(front);
      front.grade = grade;
      front.fresh = fresh;
      return true;
    };

    if (b.kind === 'takeout-cafe') {
      // 병렬 제조 — 슬롯이 비어 있는 만큼 대기줄 맨 앞에서 여러 명이 한꺼번에 주문한다
      let enterGuard = 0;
      while (enterGuard < 8) {
        enterGuard += 1;
        const nextFront = queueOf(b.id)[0];
        if (!nextFront) break;
        const entered = enterShop(nextFront);
        // 대기줄 번호를 앞에서부터 다시 매긴다
        queueOf(b.id).forEach((guest, index) => {
          guest.slot = index;
        });
        if (!entered) break;
      }
    } else {
      if (!front) continue;
      enterShop(front);
    }
  }

  /* ⑥ 가게 대기 인원 · 오늘 매출 */
  const buildings = state.buildings.map((building) => {
    const add = salesByShop[building.id] ?? 0;
    const waiting = runtimes.has(building.id) ? queueOf(building.id).length : building.waiting;
    const sameWaiting = (building.waiting ?? 0) === (waiting ?? 0);
    if (add === 0 && sameWaiting) return building;
    return {
      ...building,
      ...(building.todaySales !== undefined ? { todaySales: (building.todaySales ?? 0) + add } : {}),
      // 누적 매출 — 날이 바뀌어도 계속 쌓인다 (2027-01-02 "오늘 매출 말고 누적 매출만")
      ...(add > 0 ? { totalSales: (building.totalSales ?? building.todaySales ?? 0) + add } : {}),
      ...(building.waiting !== undefined && !sameWaiting ? { waiting } : {}),
    };
  });

  /* 변화가 하나도 없으면 상태를 그대로 둔다 (조용한 분 — React 리렌더·저장을 줄인다) */
  const specialChanged =
    specialSpawned.critic !== sim.specialSpawned.critic ||
    specialSpawned.influencer !== sim.specialSpawned.influencer ||
    viralBoats !== sim.viralBoats;
  const quiet =
    guests.length === 0 &&
    sim.guests.length === 0 &&
    boats.length === 0 &&
    sim.boats.length === 0 &&
    fx.length === 0 &&
    sim.fx.length === 0 &&
    todayGuests === sim.todayGuests &&
    nextRegularIndex === sim.nextRegularIndex &&
    nextOccasionalMinute === sim.nextOccasionalMinute &&
    nextId === sim.nextId &&
    exitedGuests === sim.exitedGuests &&
    !inventoryChanged &&
    !marketingChanged &&
    !specialChanged &&
    !archChanged &&
    !ferryChanged &&
    (sim.ferry !== undefined && sim.ferry.phase === ferry.phase && sim.ferry.timer === ferry.timer && sim.ferry.passengers === ferry.passengers) &&
    (sim.mainlandTourists !== undefined && sim.mainlandTourists.length === mainlandTourists.length) &&
    appeal === state.appeal &&
    disembarked === 0 &&
    trash === state.trash &&
    Object.keys(salesByShop).length === 0 &&
    islandRep === state.resources.reputation &&
    coinEarned === 0;
  if (quiet) return state;

  let next: IslandState = {
    ...state,
    buildings,
    inventory,
    trash,
    reviews,
    marketing,
    reputation: { shops: shopRatings, log: repLog },
    archipelago,
    appeal,
    sim: {
      guests,
      boats,
      fx,
      todayGuests,
      totalGuests,
      nextRegularIndex,
      nextOccasionalMinute,
      nextId,
      seed,
      exitedGuests,
      todaySpecial: sim.todaySpecial,
      specialSpawned,
      viralBoats,
      mainlandTourists,
      ferry,
    },
  };
  if (coinEarned > 0 || islandRep !== state.resources.reputation) {
    const delta = Math.round((islandRep - state.resources.reputation) * 100) / 100;
    next = applyResourceDelta(next, { coin: coinEarned, reputation: delta });
  }
  return next;
}

function cleanLow(cond: PensionCondition): boolean {
  return cond.clean < 0.7;
}

function kindSizeFor(kind: IslandBoat['kind']): number {
  if (kind === 'cruise') return CRUISE_GUESTS;
  if (kind === 'ferry') return FERRY_GUESTS;
  if (kind === 'seaplane') return SEAPLANE_GUESTS;
  if (kind === 'balloon') return BALLOON_VIP_GUESTS;
  return REGULAR_BOAT_SIZE;
}

/**
 * 게임 분 `fromMinute` → `toMinute` 사이를 1게임분씩 진행한다.
 * `advanceClock` 이 시계를 옮긴 뒤에 부른다 (시각은 이미 toMinute).
 * Phase 9 — 매 분 손님 진행 뒤에 러시/급감 판정 · 30초 터치 이벤트 · 평판 미션을 이어서 진행한다.
 * Phase 10 — 자동 발주 도우미 · 청소 로봇 · 엔딩 판정도 이어서 진행한다.
 */
export function advanceGuests(state: IslandState, fromMinute: number, toMinute: number): IslandState {
  const start = Math.floor(fromMinute);
  const end = Math.floor(toMinute);
  let next = state;
  for (let minute = start + 1; minute <= end; minute += 1) {
    next = stepMinute(next, minute);
    next = advanceMinuteEvents(next, minute);
    next = advanceAutomation(next, minute);
    // Phase 13 — 일꾼 왕복 채취 (노드 ↔ 자원 보관함)
    next = advanceGather(next, minute);
    next = evaluateEnding(next);
  }
  return next;
}

/** 모든 가게 중 가장 싼 판매가 — 이보다 예산이 적으면 더 이상 아무것도 살 수 없다 (카페는 해금 메뉴 최저가) */
export function minSpendPriceFor(state: IslandState): number {
  let min = Number.POSITIVE_INFINITY;
  for (const b of state.buildings) {
    if (!isShopKind(b.kind)) continue;
    if (b.kind === 'takeout-cafe') min = Math.min(min, cafeCheapestUnlockedPrice(state, b.id));
    else min = Math.min(min, shopBasePrice(b.kind));
  }
  return min;
}

/** 2027-01-02 — 만족한 관광객이 남은 예산으로 메뉴를 더 살 수 있는가 */
export function guestCanAffordMore(state: IslandState, budget: number): boolean {
  return budget >= minSpendPriceFor(state);
}

/** 다른 곳에서 쓰는 카페 조회 (기존 export 유지) */
export function primaryCafe(state: IslandState): IslandState['buildings'][number] | undefined {
  return findCafe(state);
}
