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
import { isShopPromoted, SHOP_AD_ROUTING_MULT } from './marketing';
import {
  appealDeltaFor,
  appealDirection,
  clampAppeal,
  decorViewScore,
  DECOR_VIEW_RADIUS,
  guestFinalSatisfaction,
  moodForSatisfaction,
  ratingForSatisfaction,
  visitSatisfaction,
  entertainmentScore,
} from './appeal';
import { pickGuestComment } from './comments';
import { advanceGather } from './gather';
import {
  cafeAffordableMenus,
  cafeCheapestUnlockedPrice,
  cafeMenu,
  cafeOrderMinutesFor,
  cafeShopState,
  cafeSlotsFor,
  cafeWaitingCapFor,
  DEFAULT_CAFE_MENU,
} from './cafe';
import { ferryCapacity, ferrySpawnCount } from './dock';
import {
  createInitialFerry,
  FERRY_BOARDING_START,
  FERRY_ISLAND_DEPARTURE,
  FERRY_MAINLAND_DEPARTURE,
  GUEST_BUDGET_MAX,
  GUEST_BUDGET_MIN,
  GUEST_TILES_PER_GAME_MINUTE,
  boatTravelGameMinutes,
  mainlandHomeTarget,
  mainlandPierSpot,
  moveTouristFixedSpeed,
  nextWanderTarget,
  resetFerryForDay,
  rollGuestBudget,
  spawnMainlandTouristsForDay,
} from './ferry';
import { mainlandPier } from './mainland';
import {
  addTrashItem,
  classifyBadCause,
  freshStateOf,
  MAX_TRASH,
  recentAverageRating,
  recentShopReviewRating,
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
import { applyQualityGradeToReview, qualityGradeDistribution, rollQualityGrade } from './qualityGrade';
import {
  dockAnchors,
  findRoute,
  GRASS_TILES_PER_MINUTE,
  PATH_TILES_PER_MINUTE,
  queueSlotsFor,
  speedAtTile,
  isWalkableTile,
  absoluteDay,
  type Pt,
  type TileXY,
} from './layout';
import type {
  CafeMenuId,
  FreshState,
  GuestSimState,
  IngredientGrade,
  InventoryState,
  IslandBoat,
  IslandFx,
  IslandGuest,
  IslandState,
  MainlandTourist,
  ReviewCause,
  ReviewEntry,
  ReviewMood,
  Season,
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
/**
 * 2027-01-03 (v2.1.120) 사용자 요청 "음식점이랑 카페는 20시에 영업 종료해야해 웨이팅으로 못한사람은 끝이야"
 *  — 음식점·카페는 20:00에 영업 종료(다음 날 06:00 재개장). 다른 시설은 기존 영업시간 그대로.
 */
export const FOOD_CAFE_CLOSE_MINUTE = 20 * 60;
/** 20:00 마감 대상 — 건설 탭 '음식점' 7종 + '카페' 3종(테이크아웃 카페·드립커피·베이커리) */
export const FOOD_CAFE_KINDS: readonly string[] = [
  'sandwich', 'korean', 'pork', 'chinese', 'sushi', 'western', 'beef',
  'takeout-cafe', 'drip-coffee', 'bakery',
];
/** 음식점·카페 가게인가 — 20:00에 즉시 마감한다 */
export function isFoodOrCafeShop(kind: string): boolean {
  return FOOD_CAFE_KINDS.includes(kind);
}
/** 22:00까지 영업하는 밤 시설(숙박·야간 관광) */
const NIGHT_KINDS = new Set(['pension', 'onsen', 'bathhouse', 'observatory']);
/** 지금 주문을 받는 가게인가 — 영업시간이 지났으면 거절한다 */
export function shopAcceptingOrders(kind: string, minute: number): boolean {
  // 2027-01-03 (v2.1.120) — 음식점·카페는 20:00 영업 종료 (19:59까지 입장 가능 · 20:00부터 무조건 마감 · 다음 날 06:00 재개장)
  if (isFoodOrCafeShop(kind)) return minute < FOOD_CAFE_CLOSE_MINUTE;
  return NIGHT_KINDS.has(kind) || minute < SHOP_CLOSE_MINUTE;
}
/**
 * 2027-01-03 (v2.1.120) — 20:00 관광객 밤 선택: 숙소 숙박(stay) vs 페리 타고 본토 귀가(leave)
 *  — 20:00~22:00(여객선 섬 항구 정박 중) 사이에 자유롭게 돌아다니는 관광객이 하루 1회 결정한다.
 */
export const NIGHT_DECISION_START = 20 * 60;
/** 숙박 시설 종류 — 펜션 · 온천 (현재 계절 오픈 상태인 것만 후보) */
export const LODGING_KINDS: readonly string[] = ['pension', 'onsen'];
/** 숙박 시설인가 */
export function isLodgingKind(kind: string): boolean {
  return LODGING_KINDS.includes(kind);
}
/** 지금이 관광객 밤 선택 창구인가 — 20:00~22:00 이고 여객선이 섬 항구에 정박 중 */
export function isNightDecisionWindow(minute: number, ferry: { phase: string }): boolean {
  return minute >= NIGHT_DECISION_START && minute < FERRY_ISLAND_DEPARTURE && ferry.phase === 'island';
}
/**
 * 숙박 선택 확률 — 최소 50%, 부유할수록(보유금/숙박료)·만족도가 높을수록 올라간다 (최대 95%).
 *  예: 숙박료 딱 맞는 돈 + 만족도 보통 → 60% · 큰손 + 만족도 높음 → 95%
 */
export function nightStayChance(budget: number, fee: number, avgSat: number | null): number {
  const wealth = Math.min(1, Math.max(0, (budget - fee) / Math.max(1, fee * 4)));
  const sat = avgSat === null ? 0.5 : Math.min(1, Math.max(0, avgSat / 10));
  return Math.min(0.95, Math.max(0.5, 0.5 + 0.25 * wealth + 0.2 * sat));
}
/** 대기줄 인내 한계 (게임 분) — 손님마다 조금씩 다르다. 넘으면 줄을 떠나 이탈 */
export function queuePatience(guestId: number): number {
  return 14 + (guestId % 7);
}
/**
 * 2027-01-02 사용자 지시 "돈 다 쓰고 나면 그냥 섬을 돌아다니다가 20시부터 페리에 탑승을 하게 해. 본토로 돌아갈 사람만
 * 페리에 타고 집에 가고, 돈이 더 있는 관광객은 놀다가 가고 싶을 때 가는 거야"
 *  — 섬 항구 승선 창구: 20:00(1200) ~ 22:00(1320) · 여객선이 섬 항구에 정박해 있을 때만
 */
export const ISLAND_BOARDING_START = 20 * 60;
/** 지금이 섬 항구 승선 창구인가 — 20:00~22:00 이고 여객선이 섬에 정박 중 */
export function isIslandBoardingWindow(minute: number, ferry: { phase: string }): boolean {
  return minute >= ISLAND_BOARDING_START && minute < FERRY_ISLAND_DEPARTURE && ferry.phase === 'island';
}
/**
 * 2027-01-02 (v2.1.118) — 본토의 밤 (22:00 ~ 다음 날 06:00).
 *  이 시간에는 본토 거리의 모든 관광객이 아파트(집)로 걸어 들어가 귀가한다 (`goHome` → 도착 시 제거).
 *  `minute` 은 06:00(=360)~다음날 02:00(=1560) 범위라 1440 시간제로 접어 판정한다.
 */
export function isMainlandNight(minute: number): boolean {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return m >= 22 * 60 || m < 6 * 60;
}
/* ---------- 2027-01-02 — 교통은 본토 ↔ 섬 항구 여객선 1척(하루 1회 왕복 08:00 · 22:00)뿐이다 ----------
 * 옛 랜덤 손님 배(정기 돛단배 · 수시 배 · 여객선 12명 · 수상비행기 · 열기구 · 크루즈)는 없앴다.
 * (ferry.ts FERRY_MAINLAND_DEPARTURE · FERRY_ISLAND_DEPARTURE · guests.ts stepMinute 여객선 블록) */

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
 * (지형·돌길에 따라 빨라지고 느려지지 않는다 — ferry.ts GUEST_TILES_PER_SEC 2.4칸/초 = 게임 1분당 0.24칸)
 */
export const WALK_TILES_PER_MINUTE = GUEST_TILES_PER_GAME_MINUTE;
export { GRASS_TILES_PER_MINUTE, PATH_TILES_PER_MINUTE };
export { GUEST_BUDGET_MIN, GUEST_BUDGET_MAX };
/** 반응 말풍선을 띄우고 서 있는 시간 (게임 분) */
export const REACT_MINUTES = 2;
/** 2027-01-02 — 테이크아웃 음료를 들고 다니며 홀짝 마시는 시간 (게임 분) — 사면 이만큼 유지, 다시 사면 새것으로 */
export const DRINK_HOLD_MINUTES = 150;
/** 연출이 떠 있는 시간 (게임 분) */
export const FX_BUBBLE_TTL = 20;
export const FX_COIN_TTL = 16;
/**
 * 2027-01-03 (v2.1.119) — 관광객 리뷰/만족 반응 말풍선은 **배속과 무관한 현실 시간 1.0초**만 보여 준다.
 * (10× 배속에서도 순식간에 사라지지 않고, 1×에서도 길게 남지 않는다)
 */
export const FX_REVIEW_BUBBLE_MS = 1000;
/**
 * 2027-01-03 (v2.1.119) — 같은 가게 재방문 쿨타임: 6시간 = 360게임분.
 * 관광객이 한 가게 이용을 마치면 그 가게는 360게임분 뒤에야 다시 이용할 수 있다.
 */
export const SHOP_REVISIT_COOLDOWN_MINUTES = 360;
/** 쓰레기 리뷰 감점은 appeal.visitSatisfaction 에서 비율로 적용 (shopOps.trashReviewPenalty) */
/**
 * 2027-01-03 (v2.1.119) — 섬에 관광객이 있을 때 시간에 걸쳐 천천히 생기는 쓰레기.
 * 목표량은 현재 관광객 인원의 약 30% (`Math.ceil(guestCount * 0.3)`), 하루 영업 시간(06:00~22:00 = 960분)에
 * 걸쳐 서서히 쌓인다 (과도한 폭주 방지 — MAX_TRASH 상한).
 */
export const TRASH_SPAWN_FRACTION = 0.3;
export const TRASH_SPAWN_SPAN_MINUTES = 960;
export function trashSpawnTarget(guestCount: number): number {
  return Math.max(0, Math.ceil(Math.max(0, guestCount) * TRASH_SPAWN_FRACTION));
}
/** 가게 id 쿨타임이 지금(절대 게임 분) 아직 남았는가 — true 면 재방문 불가 */
export function isShopOnCooldown(
  cooldowns: Record<string, number> | undefined,
  shopId: string,
  nowAbsMinute: number,
): boolean {
  if (!cooldowns) return false;
  const until = cooldowns[shopId];
  return typeof until === 'number' && Number.isFinite(until) && until > nowAbsMinute;
}
/** 관광객 리뷰/만족 반응 말풍선인가 (현실 1초 표시 대상) */
export function isReviewBubbleFx(fx: Pick<IslandFx, 'kind'>): boolean {
  return fx.kind === 'comment' || fx.kind === 'bubble';
}
/** 대만족(😍) 서비스 팁 기본 비율 — 서비스 스킬(+2%/Lv · 주력 ×1.5)이 shopOps.tipRateFor 에서 더한다 */
export const TIP_RATE = 0.2;
/** 평판은 최근 25개 리뷰 슬라이딩 평균 (GDD §6-5 · §10-F ⑥) */
export const REPUTATION_WINDOW = 25;
/** 저장해 두는 최근 리뷰·평판 로그 상한 */
export const MAX_REVIEWS = 50;
export const MAX_REPUTATION_LOG = 50;
/** 손님 그림 종류 (render.ts 의 guest0..guest5) */
export const GUEST_LOOK_COUNT = 6;

/**
 * 2027-01-03 (v2.1.120) — 관광객이 물 타일(육지 밖)로 나가지 않게 하는 안전 가드.
 * 사용자 신고 "관광객이 육지 밖으로 튀어나가는 버그" — 산책·가게 이동·대기·귀가·도착 등
 * 모든 이동 뒤에 좌표가 물 타일이면 직전 육지 자리로 되돌리고, 직전 자리도 없으면 가장 가까운 육지로 복귀시킨다.
 */
export function isGuestPositionOnLand(state: Pick<IslandState, 'island'>, x: number, y: number): boolean {
  const { island } = state;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= island.width || ty >= island.height) return false;
  return island.tiles[ty]?.[tx] !== undefined && island.tiles[ty][tx] !== 'water';
}
/** 관광객을 육지 안으로 안전 복귀시킨다 — 옮겼으면 true */
export function clampGuestToLand(
  state: IslandState,
  guest: IslandGuest,
  previous?: { x: number; y: number },
): boolean {
  if (isGuestPositionOnLand(state, guest.gx, guest.gy)) return false;
  if (previous && isGuestPositionOnLand(state, previous.x, previous.y)) {
    guest.gx = previous.x;
    guest.gy = previous.y;
  } else {
    const W = state.island.width;
    const H = state.island.height;
    const sx = Math.min(W - 1, Math.max(0, Math.floor(Number.isFinite(guest.gx) ? guest.gx : W / 2)));
    const sy = Math.min(H - 1, Math.max(0, Math.floor(Number.isFinite(guest.gy) ? guest.gy : H / 2)));
    let found: { x: number; y: number } | null = null;
    for (let r = 1; r <= 12 && !found; r += 1) {
      for (let dy = -r; dy <= r && !found; dy += 1) {
        for (let dx = -r; dx <= r && !found; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = sx + dx;
          const ty = sy + dy;
          if (isGuestPositionOnLand(state, tx + 0.5, ty + 0.5) && isWalkableTile(state, tx, ty)) {
            found = { x: tx + 0.5, y: ty + 0.5 };
          }
        }
      }
    }
    guest.gx = found ? found.x : sx + 0.5;
    guest.gy = found ? found.y : sy + 0.5;
  }
  guest.tx = guest.gx;
  guest.ty = guest.gy;
  clearRoute(guest);
  return true;
}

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
  'beach-resort': ['파라솔 아래서 불어오는 바닷바람, 최고의 휴가예요!'],
  pojangmacha: ['어묵 국물에 떡볶이, 밤바다 포장마차 최고!'],
  izakaya: ['노릇한 꼬치 한 점에 사케 한 잔, 분위기 미쳤어요'],
  bar: ['조명 예쁜 바에서 칵테일 한 잔… 인생샷 건짐!'],
  hof: ['시원한 생맥주에 바삭한 안주, 못 참지!'],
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

/** 새 게임(또는 v2→v3 마이그레이션)의 손님 시뮬레이션 상태 — 옛 랜덤 배 시간표 칸은 비워 둔다 (2027-01-02 여객선 1척만 운항) */
export function createInitialSim(minute: number = 6 * 60, dayIndex: number = 0, influencerInvited: boolean = false): GuestSimState {
  void minute;
  const nextRegularIndex = 0;
  const nextOccasionalMinute: number | null = null;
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
  // 2027-01-02 — 새 날: 본토 관광객·여객선 시간표를 다시 연다 (항구(부두) 유무와 상관없이 본토 관광객은 늘 배회한다)
  const dayOffset = Math.floor(Math.abs(dayIndex * 7919 + 13));
  const touristSeed = Math.floor(Math.max(0, Math.min(0xffffffff, sim.seed + dayOffset)));
  const spawned = spawnMainlandTouristsForDay(state.island.width, state.island.height, 6 * 60, touristSeed, sim.nextId, ferrySpawnCount(state, touristSeed));
  return {
    ...state,
    sim: {
      ...sim,
      guests: stays,
      boats: [],
      fx: [],
      todayGuests: 0,
      nextRegularIndex: 0,
      nextOccasionalMinute: null,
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
    // 2027-01-02 (v2.1.118) — 테이크아웃 카페 대기줄 상한 = 웨이팅 정원(`waitingCap` · Lv.1~20, 최대 20명)
    const queueMax = b.kind === 'takeout-cafe' ? cafeWaitingCapFor(state, b.id) : Math.max(1, capacity * QUEUE_MAX_MULTIPLIER);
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
  /** 2027-01-02 — 관광객 남은 보유금(budget). 주면 그 돈으로 살 수 있는 가게·메뉴만 고른다 */
  budget?: number;
  /** 2027-01-03 (v2.1.119) — 관광객의 가게별 6시간 재방문 쿨타임 (가게 id → 절대 게임 분) */
  cooldowns?: Record<string, number>;
  /** 지금 절대 게임 분 — 쿨타임 판정 기준 */
  nowAbsMinute?: number;
  /** 2027-01-03 (v2.1.120) — 지금 하루 시각(게임 분). 20:00 마감 판정을 한 틱 안에서도 정확히 하려고 쓴다 (없으면 state.time.minute) */
  minute?: number;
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
  const nowMinute = opts.minute ?? state.time.minute;
  const candidates: { b: IslandState['buildings'][number]; w: number }[] = [];
  for (const rt of runtimes.values()) {
    const b = rt.b;
    if (b.id === opts.excludeId) continue;
    // 2027-01-03 (v2.1.119) — 같은 가게 재방문 6시간(360분) 쿨타임: 남은 동안은 무조건 제외
    if (isShopOnCooldown(opts.cooldowns, b.id, opts.nowAbsMinute ?? 0)) continue;
    // 2027-01-03 (v2.1.120) — 음식점·카페는 20:00부터 무조건 제외 (영업 종료 — 주문 안 받음)
    if (!shopAcceptingOrders(b.kind, nowMinute)) continue;
    // 2027-01-02 — 보유금에 맞는 곳만: 카페는 살 수 있는 해금 메뉴가 있어야, 다른 가게는 기본가 이상 있어야
    if (opts.budget !== undefined) {
      if (b.kind === 'takeout-cafe') {
        if (cafeAffordableMenus(state, b.id, opts.budget).length === 0) continue;
      } else if (opts.budget < shopBasePrice(b.kind)) {
        continue;
      }
    }
    const queueLen = opts.queueLenOf(b.id);
    if (queueLen >= rt.queueMax) continue; // 자동 분산 — 대기줄이 찬 가게는 건너뛴다
    let w = 1;
    w *= branchDemandFactor(state, b);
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

/** 방문 1회당(최초 1곳 + 추가) 총 2~4곳 — 추가 방문 횟수 1~3 */
function rollExtraVisits(rand: () => number): number {
  return 1 + Math.floor(rand() * 3);
}

/* ---------- 1게임분 진행 ---------- */

function stepMinute(state: IslandState, minute: number): IslandState {
  const sim = state.sim;
  const today = absoluteDay(state.time);
  /** 2027-01-03 (v2.1.119) — 지금 절대 게임 분 (6시간 재방문 쿨타임 판정 기준) */
  const nowAbsMinute = today * 1440 + minute;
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
  // 옛 랜덤 손님 배(simBoats)는 없앴다 — 옛 저장에 남은 배도 첫 틱에서 즉시 치운다 (sim.boats 는 늘 빈 배열)
  let boats: IslandBoat[] = [];
  let guests: IslandGuest[] = sim.guests.map((guest) => ({ ...guest }));
  let fx: IslandFx[] = sim.fx.filter((item) =>
    isReviewBubbleFx(item) && item.bornMs !== undefined
      ? Date.now() - item.bornMs < FX_REVIEW_BUBBLE_MS
      : minute - item.born < item.ttl,
  );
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
  // 2027-01-02 — 조경 감상: 걷던 관광객이 조경 반경 2.6칸 안을 지나가면 감상 점수가 오른다
  let decorViewed = state.decorViewed ?? 0;
  let decorViewedChanged = false;
  const decorSpots: { id: string; x: number; y: number; score: number }[] = [];
  for (const b of state.buildings) {
    const sc = decorViewScore(b.kind);
    if (sc > 0) decorSpots.push({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2, score: sc });
  }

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

  /* ① 배 도착 — 2027-01-02: 옛 랜덤 손님 배(simBoats: 돛단배·수시배·여객선 12명·수상비행기·열기구·크루즈)는 완전히 없앴다.
   *    손님은 오직 본토 선착장 ↔ 섬 항구 여객선 한 척(simFerry · 하루 1회 왕복 08:00 출항 / 22:00 회항)으로만 온다.
   *    부두를 짓기 전에는 배가 나오지 않는다 — 옛 저장·철거로 남은 배도 즉시 치운다 (sim.boats 는 늘 빈 배열). */
  const hasDock = state.buildings.some((b) => b.kind === 'dock');
  const queueLenOf = (shopId: string) => guests.filter((g) => g.phase === 'queue' && g.shopId === shopId).length;

  /* ② 본토 관광객 배회 + 여객선 시간표 (2027-01-02 — 하루 1회 왕복: 08:00 본토 출항 / 22:00 섬 회항) */
  const ferryPier = mainlandPier(state.island.width, state.island.height);
  const ferryBoardedIds = new Set<number>();
  const FW = state.island.width;
  const FH = state.island.height;
  const resetIdleFerry = () => {
    if (
      ferry.phase !== 'mainland' ||
      ferry.passengers !== 0 ||
      ferry.timer !== 0 ||
      ferry.duration !== 0 ||
      ferry.nextMainlandDepart !== FERRY_MAINLAND_DEPARTURE ||
      ferry.nextIslandDepart !== FERRY_ISLAND_DEPARTURE
    ) {
      ferry = {
        ...ferry,
        phase: 'mainland',
        timer: 0,
        duration: 0,
        passengers: 0,
        toUnload: 0,
        nextMainlandDepart: FERRY_MAINLAND_DEPARTURE,
        nextIslandDepart: FERRY_ISLAND_DEPARTURE,
      };
      ferryChanged = true;
    }
  };
  if (!ferryPier) {
    // 작은 월드(본토 없음) — 여객선도 본토 관광객도 없다
    resetIdleFerry();
    if (mainlandTourists.length > 0) {
      mainlandTourists = [];
      ferryChanged = true;
    }
  } else {
    // ②-1 본토 관광객 — 항구(부두) 유무와 상관없이 본토 육지를 배회한다 (승선·출항은 부두가 있을 때만)
    //  2027-01-02 — 귀가(goHome) 중인 사람은 "배를 기다리는 관광객" 이 아니다 (도시로 걸어 들어가면 사라진다)
    const activeTouristCount = () => mainlandTourists.filter((t) => t.phase !== 'goHome').length;
    // 2027-01-02 (v2.1.118) — 본토의 밤(22:00~06:00)에는 새 관광객이 나오지 않는다 (거리가 조용하다)
    if (activeTouristCount() === 0 && !isMainlandNight(minute)) {
      const seedA = (sim.seed + today * 7919 + minute) >>> 0;
      const seeded = spawnMainlandTouristsForDay(FW, FH, minute, seedA, nextId, ferrySpawnCount(state, seedA));
      if (seeded.tourists.length > 0) {
        // 귀가 중인 사람(goHome)은 그대로 두고 새로 배회할 손님만 뒤에 붙인다
        mainlandTourists = [...mainlandTourists, ...seeded.tourists];
        nextId = seeded.nextId;
        ferryChanged = true;
      }
    }
    /** 본토로 돌아온 사람을 도시 건물 앞으로 걸어가게 한다 (goHome) */
    const sendTouristHome = (t: MainlandTourist) => {
      const home = mainlandHomeTarget(t.id, FW, FH);
      t.tx = home.x;
      t.ty = home.y;
      t.phase = 'goHome';
      t.timer = 0;
    };
    const homeArrived = new Set<number>();
    mainlandTourists.forEach((t, index) => {
      if (t.phase === 'goHome') {
        // 2027-01-02 사용자 요청 "페리가 섬에서 본토로 도착했을 때 사람은 다 내려서 집으로 가야지"
        //  — 고정 속도(2.4칸/초)로 본토 도시 건물 앞까지 걸어간 뒤 도착하면 사라진다
        if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) homeArrived.add(t.id);
        return;
      }
      // 2027-01-02 (v2.1.118) — 본토도 22:00~06:00 밤 시간에는 모든 관광객이 아파트(집)로 걸어 들어가 귀가한다
      //  (선착장 대기·배회 중인 사람 모두 `goHome` → 문 앞에 닿으면 목록에서 제거 — 밤 거리는 조용하다)
      if (isMainlandNight(minute)) {
        sendTouristHome(t);
        if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) homeArrived.add(t.id);
        return;
      }
      // 2027-01-02 사용자 요청 "본토에서 섬으로 가는 배를 탈 때 06시부터 탑승 시작해" /
      //   "08시 이후에는 페리가 이미 떠난 후니까 대기하는 사람은 없어도 돼"
      //  — 선착장 대기·승선은 06:00~08:00 (배가 본토에 정박 중일 때) 뿐이다.
      //    그 밖의 시간(야간·새벽 · 08:00 출항 후)에는 선착장에 서 있지 않는다 — 남아 있으면 집으로 돌아간다
      const departureMinute = minute >= t.departAt && minute - t.departAt <= 1;
      const boardingWindow =
        hasDock && ferry.phase === 'mainland' && ((minute >= FERRY_BOARDING_START && minute < t.departAt) || departureMinute);
      if ((t.phase === 'atPier' || t.phase === 'toPier') && !boardingWindow) {
        sendTouristHome(t);
        if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) homeArrived.add(t.id);
        return;
      }
      if (t.phase === 'atPier') {
        t.tx = t.gx;
        t.ty = t.gy;
        return;
      }
      // 06:00(360)부터 선착장으로 모인다 — 부두가 있고 배가 본토에 있을 때만
      if (
        t.phase === 'wander' &&
        hasDock &&
        ferry.phase === 'mainland' &&
        minute >= FERRY_BOARDING_START &&
        minute < t.departAt
      ) {
        const spot = mainlandPierSpot(index, ferryPier, FW, FH);
        t.tx = spot.x;
        t.ty = spot.y;
        t.phase = 'toPier';
      }
      if (t.phase === 'toPier') {
        if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) {
          t.phase = 'atPier';
          t.tx = t.gx;
          t.ty = t.gy;
        }
      } else if (t.phase === 'wander') {
        // 고정 현실시간 속도(2.4칸/초)로 배회하고, 목적지에 닿으면 잠시 쉬었다가 다음 땅으로
        if (moveTouristFixedSpeed(t, GUEST_TILES_PER_GAME_MINUTE)) {
          t.timer -= 1;
          if (t.timer <= 0) {
            const target = nextWanderTarget(t, FW, FH);
            t.tx = target.x;
            t.ty = target.y;
            t.timer = 3 + Math.floor(rand() * 8);
          }
        }
      }
    });
    if (homeArrived.size > 0) {
      // 귀가 완료 — 도시 건물 앞에 닿은 사람은 목록에서 사라진다
      mainlandTourists = mainlandTourists.filter((t) => !homeArrived.has(t.id));
      ferryChanged = true;
    }

    if (!hasDock) {
      // 항구 0개 — 여객선은 절대 운항하지 않는다 (운항 중이던 배는 즉시 회수)
      resetIdleFerry();
    } else {
      // ②-2 여객선 운영 — 08:00 본토 출항 → 섬 항구 하선·22:00까지 정박 → 22:00 회항 → 본토 대기
      const travelMinutes = boatTravelGameMinutes(dock.boatDock, dock.boatFar);
      if (ferry.phase === 'mainland') {
        // 다음 출항은 언제나 아침 08:00 한 번뿐
        if (ferry.nextMainlandDepart !== FERRY_MAINLAND_DEPARTURE) {
          ferry.nextMainlandDepart = FERRY_MAINLAND_DEPARTURE;
          ferryChanged = true;
        }
        // 2027-01-02 사용자 요청 "본토에서 섬으로 가는 배를 탈 때 06시부터 탑승 시작해" —
        //  본토에서의 승선은 06:00(360)부터 08:00 출항 전까지. 그 전(야간·새벽)에는 빈 배로 대기하고
        //  선착장에 사람이 있어도 태우지 않는다 (전날 돌아온 배는 passengers 0).
        const boardingOpen = minute >= FERRY_BOARDING_START && minute < ferry.nextMainlandDepart;
        const instantCap = ferryCapacity(state);
        if (boardingOpen && ferry.passengers < instantCap) {
          let added = 0;
          mainlandTourists = mainlandTourists.filter((t) => {
            if (t.phase === 'atPier' && ferry.passengers + added < instantCap) {
              added += 1;
              return false;
            }
            return true;
          });
          if (added > 0) {
            ferry = {
              ...ferry,
              passengers: ferry.passengers + added,
              carriedToIsland: ferry.carriedToIsland + added,
            };
            ferryChanged = true;
          }
        }
        if (minute >= ferry.nextMainlandDepart && minute - ferry.nextMainlandDepart <= 1) {
          const cap = ferryCapacity(state);
          // 08:00 정시 — 미리 타고 있던 인원 + 그때까지 선착장에 남은 인원(정원 한도)을 태우고 출항
          let boarded = ferry.passengers;
          mainlandTourists = mainlandTourists.filter((t) => {
            if (t.phase === 'atPier' && boarded < cap) {
              boarded += 1;
              return false;
            }
            return true;
          });
          // 2027-01-02 사용자 요청 "08시 이후에는 페리가 이미 떠난 후니까 대기하는 사람은 없어도 돼"
          //  — 정원이 차 못 탔거나 선착장으로 오던 사람은 선착장에 남지 않고 도시 건물로 돌아간다 (goHome)
          for (const t of mainlandTourists) {
            if (t.phase === 'atPier' || t.phase === 'toPier') sendTouristHome(t);
          }
          const extra = boarded - ferry.passengers;
          ferry = {
            ...ferry,
            phase: 'to-island',
            passengers: boarded,
            // 섬에 내릴 사람 — 섬 정박 중 20:00~22:00 에 타는 귀가 관광객과 나누어 센다
            toUnload: boarded,
            timer: travelMinutes,
            duration: travelMinutes,
            carriedToIsland: ferry.carriedToIsland + extra,
          };
          ferryChanged = true;
          // 배가 떠난 뒤에도 본토에는 다음 날 08:00에 탈 다음 손님들이 배회한다 (귀가 중인 사람은 제외)
          if (!mainlandTourists.some((t) => t.phase !== 'goHome')) {
            const seedB = (sim.seed + today * 7919 + minute + 1) >>> 0;
            const next = spawnMainlandTouristsForDay(FW, FH, minute, seedB, nextId, ferrySpawnCount(state, seedB));
            if (next.tourists.length > 0) {
              // 귀가 중인 사람(goHome)은 그대로 두고 다음 날 손님만 뒤에 붙인다
              mainlandTourists = [...mainlandTourists, ...next.tourists];
              nextId = next.nextId;
            }
          }
        }
      } else if (ferry.phase === 'to-island') {
        ferry.timer -= 1;
        if (ferry.timer <= 0) {
          ferry.phase = 'island';
          ferry.timer = 0;
          ferry.duration = 0;
          // 저녁 22:00 회항까지 섬 항구에 정박
          ferry.nextIslandDepart = FERRY_ISLAND_DEPARTURE;
        }
        ferryChanged = true;
      } else if (ferry.phase === 'island') {
        const unloadLeft = ferry.toUnload ?? 0;
        if (unloadLeft > 0) {
          // 도착하면 한 명씩 하선 — 예산을 들고 섬에서 하루 종일 자유 관광(카페 등 소비)
          // 2027-01-02 — 관광객마다 보유금이 다르다(거지형·일반·부자형): 예산에 맞는 가게만 고른다
          const guestBudget = rollGuestBudget(rand);
          const target = chooseGuestShop(state, runtimes, rand, { queueLenOf, budget: guestBudget, minute });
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
            budget: guestBudget,
            ...(target ? { shopId: target.id, visitsLeft: rollExtraVisits(rand) } : {}),
          });
          ferry = {
            ...ferry,
            passengers: Math.max(0, ferry.passengers - 1),
            toUnload: unloadLeft - 1,
          };
          todayGuests += 1;
          totalGuests += 1;
          disembarked += 1;
        }
        // 2027-01-02 — 20:00~22:00 승선 창구: 부두에서 귀가를 기다리는(leave + atDock) 관광객만 바로 탑승.
        //   탑승 즉시 섬 목록에서 제거(ferryBoardedIds) + ferry.passengers += 1. 예산이 남아 만족한 관광객은 계속 섬에서 논다
        if (minute >= ISLAND_BOARDING_START && minute < FERRY_ISLAND_DEPARTURE) {
          let boardedNow = 0;
          for (const g of guests) {
            if (g.phase === 'leave' && g.atDock && !ferryBoardedIds.has(g.id)) {
              ferryBoardedIds.add(g.id);
              boardedNow += 1;
            }
          }
          if (boardedNow > 0) {
            ferry = {
              ...ferry,
              passengers: ferry.passengers + boardedNow,
              carriedHome: ferry.carriedHome + boardedNow,
            };
          }
        }
        ferryChanged = true;
        if (minute >= ferry.nextIslandDepart) {
          // 22:00 정시 회항 — 항구에서 남은 귀가 관광객을 마저 태우고 출항 (0명이어도 배는 떠난다)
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
            passengers: ferry.passengers + boarding,
            toUnload: 0,
            timer: travelMinutes,
            duration: travelMinutes,
            carriedHome: ferry.carriedHome + boarding,
          };
          ferryChanged = true;
        }
      } else if (ferry.phase === 'to-mainland') {
        ferry.timer -= 1;
        if (ferry.timer <= 0) {
          // 2027-01-02 사용자 요청 "페리가 섬에서 본토로 도착했을 때 사람은 다 내려서 집으로 가야지"
          //  — 접안 즉시 타고 있던 승객 전원이 본토 선착장에 내려(passengers 0 → 빈 배 · 배지 숨김)
          //     각자 본토 도시 건물 앞으로 고정 속도(2.4칸/초)로 걸어가 도착하면 사라진다 (goHome)
          const landing = ferry.passengers;
          const homeTrips = ferry.trips + 1;
          for (let i = 0; i < landing; i += 1) {
            const spot = mainlandPierSpot(i, ferryPier, FW, FH);
            const home = mainlandHomeTarget(nextId, FW, FH);
            mainlandTourists.push({
              id: nextId++,
              look: Math.floor(rand() * GUEST_LOOK_COUNT),
              gx: spot.x,
              gy: spot.y,
              tx: home.x,
              ty: home.y,
              phase: 'goHome',
              timer: 0,
              departAt: FERRY_MAINLAND_DEPARTURE,
              budget: rollGuestBudget(rand),
              seed: Math.floor(rand() * 0x7fffffff),
            });
          }
          ferry = {
            ...ferry,
            phase: 'mainland',
            passengers: 0,
            toUnload: 0,
            timer: 0,
            duration: 0,
            trips: homeTrips,
            nextMainlandDepart: FERRY_MAINLAND_DEPARTURE,
          };
          ferryChanged = true;
        } else {
          ferryChanged = true;
        }
      }
    }
  }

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
  /** 2027-01-02 (v2.1.118) — 카페 메뉴별 누적 매출액 (가게 id → 메뉴 id → G) */
  const menuSalesByShop: Record<string, Partial<Record<CafeMenuId, number>>> = {};
  const goneGuestIds = new Set<number>();
  let inventory: InventoryState = state.inventory;
  let inventoryChanged = false;
  let trash = state.trash;
  /** 2027-01-03 (v2.1.119) — 관광객 수의 약 30% 수준으로 시간에 걸쳐 서서히 생기는 쓰레기 누적 카운터 */
  let trashAcc = sim.trashAcc ?? 0;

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
      bornMs: Date.now(),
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
    const prevShop = shopRatings[shopId] ?? 0;
    // 2027-01-02 — 건물 평점은 실제 방문 리뷰만의 평균 (초기 별점·시드 없음, 리뷰 0건이면 0 → `—`)
    let newShop = recentShopReviewRating(reviews, shopId);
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
    // 2027-01-02 (v2.1.118) — 테이크아웃 카페 웨이팅 정원 안의 손님(queueGrace)은 오래 기다려도 대기 감점 0
    const waitedMinutes = guest.queueGrace ? 0 : Math.max(0, guest.waited ?? 0);
    // 2027-01-02 — 테이크아웃 카페: 주문한 메뉴 가격으로 결제 · 제작 속도는 메뉴 기본 시간 기준
    const isCafe = b.kind === 'takeout-cafe';
    const menuId = isCafe ? guest.menu ?? DEFAULT_CAFE_MENU : undefined;
    const satResult = visitSatisfaction(state, b, {
      waitedMinutes,
      grade,
      fresh,
      ...(menuId ? { menu: menuId } : {}),
      ...(guest.decorSeen ? { decorBonus: Math.min(2, guest.decorSeen * 0.25) } : {}),
    });
    let sat = satResult.score;
    // 2027-01-03 (v2.1.119) — 테이크아웃 카페: 숙련도 기반 5등급 정규분포 품질(SS·A·B·C·D)을 먼저 뽑는다.
    //  SS → 무조건 만점(10점·★5) · D → 무조건 최하점(1점·★1) · A/B/C → 기존 만족도 + 응대 Lv.100 미만이면 만점 불가
    if (isCafe) {
      const csNow = cafeShopState(state, b.id);
      const gradeRoll = rollQualityGrade(qualityGradeDistribution(csNow.cookLv), rand);
      sat = applyQualityGradeToReview(sat, gradeRoll, csNow.responseLv).score;
    }
    // 2027-01-03 (v2.1.119) — 가게 이용을 마치면 같은 가게 재방문 6시간(360게임분) 쿨타임을 건다
    guest.shopCooldowns = {
      ...(guest.shopCooldowns ?? {}),
      [b.id]: nowAbsMinute + SHOP_REVISIT_COOLDOWN_MINUTES,
    };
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
    // 2027-01-02 — 테이크아웃 카페에서 산 음료는 한 손에 들고 다니며 가끔 홀짝 마신다 (메뉴 색 컵)
    if (isCafe && menuId) {
      guest.holdingDrink = menuId;
      guest.drinkUntil = minute + DRINK_HOLD_MINUTES;
    }
    coinEarned += sale.total;
    salesByShop[b.id] = (salesByShop[b.id] ?? 0) + sale.total;
    // 2027-01-02 (v2.1.118) — 메뉴별 누적 매출액 (카페 시트 '생산 능력' 메뉴 카드에 표시)
    if (isCafe && menuId) {
      const byMenu = (menuSalesByShop[b.id] ??= {});
      byMenu[menuId] = (byMenu[menuId] ?? 0) + sale.total;
    }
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
        [b.id]: Math.min(5, Math.round((recentShopReviewRating(reviews, b.id) + 0.1) * 100) / 100),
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
    guest.queueGrace = undefined;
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
  const affordableCafeBuilding = (budget: number, excludeId?: string, guest?: IslandGuest): IslandState['buildings'][number] | null => {
    for (const rt of runtimes.values()) {
      if (rt.b.kind !== 'takeout-cafe') continue;
      if (excludeId && rt.b.id === excludeId) continue;
      if (isShopOnCooldown(guest?.shopCooldowns, rt.b.id, nowAbsMinute)) continue;
      if (!shopAcceptingOrders(rt.b.kind, minute)) continue;
      if (queueLenOf(rt.b.id) >= rt.queueMax) continue;
      if (cafeAffordableMenus(state, rt.b.id, budget).length === 0) continue;
      return rt.b;
    }
    return null;
  };

  /* ---------- 2027-01-03 (v2.1.120) — 20:00 밤 선택: 숙소 숙박(stay) vs 페리 타고 본토 귀가(leave) ---------- */
  /** 지금까지 방문 만족도 평균 (방문 전이면 null) */
  const avgSatOf = (guest: IslandGuest): number | null =>
    guest.satCount && guest.satCount > 0 ? (guest.satSum ?? 0) / guest.satCount : null;
  /** 이 관광객이 묵을 수 있는 숙소 후보 — 계절 오픈 · 정원 여유 · 숙박료 이상 보유 */
  const nightLodgingCandidates = (guest: IslandGuest): ShopRuntime[] => {
    const budget = guest.budget ?? GUEST_BUDGET_MAX;
    const out: ShopRuntime[] = [];
    for (const rt of runtimes.values()) {
      if (!isLodgingKind(rt.b.kind)) continue;
      if (!isShopOpen(rt.b, state.time.season)) continue;
      if (budget < shopBasePrice(rt.b.kind)) continue;
      const occupied = guests.filter(
        (g) => g.shopId === rt.b.id && (g.phase === 'stay' || (g.nightChoice === 'stay' && g.phase === 'walk')),
      ).length;
      if (occupied >= rt.stayCap) continue;
      out.push(rt);
    }
    return out;
  };
  /** 밤 숙박 체크인 — 숙박 매출(코인 + 숙소 누적 매출) · 숙소 리뷰 기록 → 아침까지 stay(숙소 안에서 취침) */
  const checkInNightLodging = (guest: IslandGuest, rt: ShopRuntime) => {
    const b = rt.b;
    const cond = pensionMorningCondition(state, b);
    const satBase = visitSatisfaction(state, b, { waitedMinutes: 0, grade: 'basic', fresh: 'none' });
    const condShift = Math.round((cond.chance - 0.5) * 4);
    const sat = Math.min(10, Math.max(1, satBase.score + condShift));
    const mood = moodForSatisfaction(sat);
    const sale = saleBreakdown(state, b, { mood, grade: 'basic', fresh: 'none', special: guest.special, vip: guest.vip });
    const prevBudget = guest.budget ?? GUEST_BUDGET_MAX;
    guest.budget = Math.max(0, prevBudget - sale.total);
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
    guest.phase = 'stay';
    guest.nightChoice = 'stay';
    guest.nightLodging = true;
    guest.stayStartDay = today;
    guest.mood = mood;
    guest.visitsLeft = 0;
    guest.grade = undefined;
    guest.fresh = undefined;
    guest.special = undefined;
    guest.boosted = undefined;
    guest.vip = undefined;
    guest.slot = undefined;
    guest.waited = undefined;
    guest.queueGrace = undefined;
    guest.queuedAt = undefined;
    guest.atDock = false;
    guest.timer = 0;
    guest.wp = 0;
    guest.holdingDrink = undefined;
    guest.drinkUntil = undefined;
    guest.gx = rt.windowSpot.x;
    guest.gy = rt.windowSpot.y;
    guest.tx = rt.windowSpot.x;
    guest.ty = rt.windowSpot.y;
    clearRoute(guest);
    pushCommentFx(rt.windowSpot.x, rt.windowSpot.y, pickGuestComment(sat, satBase, rand), sat, appealDirection(sat));
    fx.push({ id: nextId++, kind: 'coin', gx: rt.windowSpot.x, gy: rt.windowSpot.y, text: `+${sale.total}G`, born: minute, ttl: FX_COIN_TTL });
  };
  /** 밤 선택 — 숙소가 있고 숙박료를 낼 수 있으면 확률(nightStayChance ≥ 50%)로 숙박, 아니면/또는 귀가 */
  const decideNight = (guest: IslandGuest) => {
    guest.nightDecisionDay = today;
    const budget = guest.budget ?? GUEST_BUDGET_MAX;
    const candidates = nightLodgingCandidates(guest);
    let chosen: ShopRuntime | null = null;
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(rand() * candidates.length)] ?? candidates[0];
      const fee = shopBasePrice(pick.b.kind);
      if (rand() < nightStayChance(budget, fee, avgSatOf(guest))) chosen = pick;
    }
    guest.slot = undefined;
    guest.waited = undefined;
    guest.queueGrace = undefined;
    guest.queuedAt = undefined;
    guest.atDock = false;
    guest.timer = 0;
    guest.wp = 0;
    guest.visitsLeft = 0;
    clearRoute(guest);
    if (chosen) {
      // 숙박 — 숙소로 걸어가 체크인
      guest.nightChoice = 'stay';
      guest.shopId = chosen.b.id;
      guest.phase = 'walk';
      return;
    }
    // 숙소 없음 · 숙박료 부족 · 귀가 선택 — 부두로 걸어가 20:00~22:00 페리 탑승 → 22:00 본토 귀가
    guest.nightChoice = 'leave';
    guest.shopId = undefined;
    guest.phase = 'leave';
    guest.tx = guest.gx;
    guest.ty = guest.gy;
  };
  /** 밤 결정 창구이고 아직 오늘 결정 전이면 결정한다 (이미 결정했으면 false) */
  const maybeDecideNight = (guest: IslandGuest): boolean => {
    if (!isNightDecisionWindow(minute, ferry)) return false;
    if (guest.nightDecisionDay === today) return false;
    decideNight(guest);
    return true;
  };

  /**
   * 2027-01-02 — 섬을 돌아다니는 관광객: 산책(stroll) 목적지는 지금 선 육지(같은 섬)에서 **걸어 다닐 수 있는
   * 아무 땅 한 칸**. 처음 불릴 때 한 번만 모아 두고(걷는 칸이 바뀌지 않는다) 무작위로 고른다 —
   * 예전처럼 제자리 주변 ±9칸만 맴돌지 않고 섬 여기저기를 활발하게 돌아다닌다. (군도에서는 다른 섬으로 건너가지 않는다)
   */
  let strollTilePool: TileXY[] | null = null;
  const strollWalkableTiles = (): TileXY[] => {
    if (strollTilePool) return strollTilePool;
    const W = state.island.width;
    const H = state.island.height;
    const out: TileXY[] = [];
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (state.island.tiles[y]?.[x] === 'water') continue;
        if (!isWalkableTile(state, x, y)) continue;
        out.push({ x, y });
      }
    }
    strollTilePool = out;
    return out;
  };
  const pickStrollTile = (guest: IslandGuest): TileXY | null => {
    const tiles = strollWalkableTiles();
    if (tiles.length === 0) return null;
    const homeComp = comps ? compAt(comps, guest.gx, guest.gy) : -1;
    let best: TileXY | null = null;
    let bestScore = -1;
    for (let attempt = 0; attempt < 28; attempt += 1) {
      const t = tiles[Math.floor(rand() * tiles.length)];
      const cx = t.x + 0.5;
      const cy = t.y + 0.5;
      if (comps && homeComp >= 0 && compAt(comps, cx, cy) !== homeComp) continue;
      const d = Math.hypot(cx - guest.gx, cy - guest.gy);
      if (d < 2.5) continue;
      // 8~18칸 정도의 적당한 산책 거리를 좋아한다 — 너무 먼 곳 말고는 조금 더 먼 쪽을 고른다
      const score = d <= 18 ? d : Math.max(0, 34 - d);
      if (score > bestScore) {
        bestScore = score;
        best = t;
        if (score >= 9) break;
      }
    }
    return best;
  };
  /** 가게를 이용하지 않는 관광객을 산책으로 보낸다 (20:00 승선 창구면 그대로 귀가 시작) */
  const sendToStroll = (guest: IslandGuest) => {
    // 2027-01-03 (v2.1.120) — 20:00~22:00 밤 결정 창구: 아직 결정 전이면 숙소 숙박 vs 귀가를 먼저 고른다
    if (maybeDecideNight(guest)) return;
    if (isIslandBoardingWindow(minute, ferry)) {
      guest.phase = 'leave';
      guest.atDock = false;
      guest.wp = 0;
      guest.timer = 0;
      guest.shopId = undefined;
      guest.visitsLeft = 0;
      clearRoute(guest);
      return;
    }
    guest.phase = 'stroll';
    guest.atDock = false;
    guest.wp = 0;
    guest.timer = 0;
    guest.shopId = undefined;
    guest.visitsLeft = 0;
    guest.tx = guest.gx;
    guest.ty = guest.gy;
    clearRoute(guest);
  };

  /* 2027-01-03 (v2.1.120) — 20:00 음식점·카페 영업 종료: 주문·제조 중이 아닌 대기줄(queue) 손님은
   *  결제·제조 없이 즉시 마감 해산한다 (리뷰 없음 · 아래 밤 선택으로 이동한다). */
  if (minute >= FOOD_CAFE_CLOSE_MINUTE) {
    for (const g of guests) {
      if (ferryBoardedIds.has(g.id)) continue;
      if (g.phase !== 'queue' || !g.shopId) continue;
      const b = shopById.get(g.shopId);
      if (!b || !isFoodOrCafeShop(b.kind)) continue;
      g.phase = 'stroll';
      g.slot = undefined;
      g.waited = undefined;
      g.queueGrace = undefined;
      g.queuedAt = undefined;
      g.shopId = undefined;
      g.visitsLeft = 0;
      g.atDock = false;
      g.timer = 0;
      g.tx = g.gx;
      g.ty = g.gy;
      clearRoute(g);
    }
  }

  // 2027-01-03 (v2.1.120) — 물 타일 안전 가드용 직전 좌표 (이번 분에 물 밖으로 나가면 되돌린다)
  const guestPrevPos = new Map<number, { x: number; y: number }>();
  for (const guest of guests) guestPrevPos.set(guest.id, { x: guest.gx, y: guest.gy });
  for (const guest of guests) {
    if (ferryBoardedIds.has(guest.id)) continue;
    // 들고 있던 테이크아웃 음료는 시간이 지나면(다 마시면) 사라진다
    if (guest.holdingDrink && minute >= (guest.drinkUntil ?? 0)) {
      guest.holdingDrink = undefined;
      guest.drinkUntil = undefined;
    }
    // 2027-01-03 (v2.1.120) — 20:00~22:00 밤 결정: 자유롭게 돌아다니는(산책·이동·새로 해산된) 관광객은
    //   하루 1회 숙소 숙박 vs 페리 귀가를 고른다 — 고른 뒤 이번 분부터 바로 새 목적지로 움직인다
    if (guest.phase === 'stroll' || guest.phase === 'walk') maybeDecideNight(guest);
    // 2027-01-02 — 조경 감상: 지나가는 길(걷기·산책·대기줄)에 반경 2.6칸 안의 조경을 감상한다 (같은 관광객·같은 조경은 한 번만)
    if (decorSpots.length > 0 && guest.phase !== 'inside' && guest.phase !== 'stay' && guest.phase !== 'shuttle') {
      for (const spot of decorSpots) {
        let seen = guest.decorSeenIds;
        if (seen && seen.includes(spot.id)) continue;
        if (Math.hypot(spot.x - guest.gx, spot.y - guest.gy) > DECOR_VIEW_RADIUS) continue;
        if (!seen) {
          seen = [];
          guest.decorSeenIds = seen;
        }
        seen.push(spot.id);
        if (seen.length > 80) seen.shift();
        guest.decorSeen = Math.min(200, (guest.decorSeen ?? 0) + spot.score);
        decorViewed += spot.score;
        decorViewedChanged = true;
      }
    }
    if (guest.phase === 'walk') {
      // 2027-01-03 (v2.1.120) — 20:00 밤 선택으로 숙소에 가는 길: 숙소 입구에 닿으면 바로 체크인한다 (대기줄 없음)
      if (guest.nightChoice === 'stay' && guest.shopId) {
        const stayRt = runtimes.get(guest.shopId);
        const fallbackLeave = () => {
          guest.nightChoice = 'leave';
          guest.shopId = undefined;
          guest.visitsLeft = 0;
          guest.atDock = false;
          guest.wp = 0;
          guest.timer = 0;
          guest.phase = isIslandBoardingWindow(minute, ferry) ? 'leave' : 'stroll';
          clearRoute(guest);
        };
        if (!stayRt || !isLodgingKind(stayRt.b.kind) || !isShopOpen(stayRt.b, state.time.season)) {
          // 숙소가 사라졌다(철거·비시즌) — 귀가로 전환
          fallbackLeave();
          continue;
        }
        const plan = ensureRoute(guest, `lodging:${stayRt.b.id}`, () => routeToward(guest, stayRt.entrance));
        const { done } = advanceAlongRoute(state, guest, 1);
        if (!done) continue;
        if (plan.stopId && plan.destStopId) {
          // 다른 섬의 숙소 — 셔틀 정류장에서 기다린다
          guest.phase = 'shuttle';
          guest.atStop = plan.stopId;
          guest.destStop = plan.destStopId;
          guest.rideTimer = undefined;
          guest.tx = guest.gx;
          guest.ty = guest.gy;
          continue;
        }
        const occupied = guests.filter((g) => g.shopId === stayRt.b.id && g.phase === 'stay').length;
        if (occupied >= stayRt.stayCap) {
          // 만실 — 귀가로 전환
          fallbackLeave();
          continue;
        }
        checkInNightLodging(guest, stayRt);
        continue;
      }
      let rt = guest.shopId ? runtimes.get(guest.shopId) : undefined;
      if (!rt) {
        // 가게가 사라졌거나(철거·비시즌) 아직 정하지 않았으면 새로 고른다
        if (guest.shopId !== undefined && !shopById.has(guest.shopId)) guest.shopId = undefined;
        const alt = chooseGuestShop(state, runtimes, rand, {
          queueLenOf,
          budget: guest.budget ?? GUEST_BUDGET_MAX,
          cooldowns: guest.shopCooldowns,
          nowAbsMinute,
          minute,
        });
        if (!alt) {
          // 상가를 이용할 곳이 없다 — 제자리에 멈추거나 사라지지 않고 섬을 산책한다 (20:00~22:00 이면 부두로)
          sendToStroll(guest);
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
          // 2027-01-02 — 재고 기능 제거: 재고 0이어도 품절 없이 정상 주문·판매한다.
          // 2027-01-02 — 테이크아웃 카페: 예산으로 살 수 있는 해금 메뉴가 없으면 주문 없이 항구로 돌아간다
          // 2027-01-02 — 보유금에 맞는 것만: 살 수 있는 게 없는 가게면 주문 없이 조용히 돌아간다 (불만 리뷰 없음)
          const arriveBudget = guest.budget ?? GUEST_BUDGET_MAX;
          const cannotAfford =
            rt.b.kind === 'takeout-cafe'
              ? cafeAffordableMenus(state, rt.b.id, arriveBudget).length === 0
              : arriveBudget < shopBasePrice(rt.b.kind);
          if (cannotAfford) {
            // 살 수 있는 게 없다 — 바로 떠나지 않고 섬을 돌아다닌다
            sendToStroll(guest);
            continue;
          }
          if (!shopAcceptingOrders(rt.b.kind, minute)) {
            // 2027-01-03 (v2.1.120) — 도착했더니 영업 종료(20:00 음식점·카페 마감 등): 불만 리뷰 없이 산책·밤 선택으로
            sendToStroll(guest);
            continue;
          } else if (waiting.length < rt.queueMax) {
            // 줄 맨 뒤에 선다 — 순서대로 한 명씩 주문·수령
            guest.phase = 'queue';
            clearRoute(guest);
            guest.slot = waiting.length;
            guest.waited = 0;
            guest.queuedAt = minute;
            // 2027-01-02 (v2.1.118) — 테이크아웃 카페 대기 정원(`waitingCap`) 안의 손님은 오래 기다려도
            //   대기 감점·불만·이탈 없이 얌전히 기다린다 (정원을 넘는 손님만 기존 인내·이탈 처리)
            guest.queueGrace = rt.b.kind === 'takeout-cafe' && guest.slot < rt.queueMax;
            const spot = rt.slots[Math.min(guest.slot, rt.slots.length - 1)];
            guest.tx = spot.x;
            guest.ty = spot.y;
          } else {
            // 대기줄이 꽉 참 — 덜 붐비는 다른 가게로 가거나, 갈 곳이 없으면 실망하고 떠난다
            const alt = chooseGuestShop(state, runtimes, rand, {
              excludeId: rt.b.id,
              queueLenOf,
              budget: guest.budget ?? GUEST_BUDGET_MAX,
              cooldowns: guest.shopCooldowns,
              nowAbsMinute,
              minute,
            });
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
              fx.push({ id: nextId++, kind: 'bubble', gx: rt.windowSpot.x, gy: rt.windowSpot.y, text: 'bad', born: minute, ttl: FX_BUBBLE_TTL, bornMs: Date.now() });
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
        if (guest.nightLodging) {
          // 2027-01-03 (v2.1.120) — 20:00 밤 숙박객: 체크인 때 숙박 매출·리뷰를 이미 기록했다 —
          //   아침(06:00~08:00)에 같은 섬에서 깨어 관광을 다시 시작한다 (shopCooldowns 는 밤새 자연 경과)
          guest.phase = 'react';
          guest.timer = REACT_MINUTES;
          guest.visitsLeft = 1;
          guest.stayStartDay = undefined;
          guest.nightLodging = undefined;
          guest.nightChoice = undefined;
          guest.grade = undefined;
          guest.fresh = undefined;
          guest.special = undefined;
          guest.boosted = undefined;
          guest.vip = undefined;
          guest.atDock = false;
          guest.slot = undefined;
          guest.waited = undefined;
          guest.queueGrace = undefined;
          guest.queuedAt = undefined;
          guest.gx = windowSpot.x;
          guest.gy = windowSpot.y;
          guest.tx = windowSpot.x;
          guest.ty = windowSpot.y;
          clearRoute(guest);
          const wakeSat = guest.mood === 'love' ? 9 : guest.mood === 'bad' ? 3 : 6;
          pushCommentFx(
            windowSpot.x,
            windowSpot.y,
            pickGuestComment(wakeSat, { soldOut: false, waitScore: 5, speedScore: 5, funScore: entertainmentScore(state), qualityScore: 5 }, rand),
            wakeSat,
            appealDirection(wakeSat),
          );
          continue;
        }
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
        guest.queueGrace = undefined;
        continue;
      }
      // 줄이 너무 오래 걸리면 이탈한다 (맨 앞 손님은 주문 직전이라 제외)
      // 2027-01-02 (v2.1.118) — 테이크아웃 카페 대기 정원(`waitingCap`) 안의 손님(`queueGrace`)은
      //   아무리 기다려도 이탈·불만 없이 얌전히 기다린다. 정원을 넘는 손님만 기존 인내 한계 처리
      guest.waited = (guest.waited ?? 0) + 1;
      const cafeGrace = rt.b.kind === 'takeout-cafe' && (guest.queueGrace === true || (guest.slot ?? 0) < rt.queueMax);
      if ((guest.slot ?? 0) > 0 && !cafeGrace && guest.waited > queuePatience(guest.id)) {
        const qSat = visitSatisfaction(state, rt.b, { waitedMinutes: Math.max(0, guest.waited ?? 0), grade: 'basic', fresh: 'none' }).score;
        recordReview(rt.b.id, 'bad', ratingForSatisfaction(qSat), '줄이 너무 길어서 그냥 나왔어요…', 'queue', qSat);
        guest.satSum = (guest.satSum ?? 0) + qSat;
        guest.satCount = (guest.satCount ?? 0) + 1;
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.mood = 'bad';
        guest.slot = undefined;
        guest.waited = undefined;
        guest.queueGrace = undefined;
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        clearRoute(guest);
        fx.push({ id: nextId++, kind: 'bubble', gx: guest.gx, gy: guest.gy, text: 'bad', born: minute, ttl: FX_BUBBLE_TTL, bornMs: Date.now() });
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
        // 2027-01-03 (v2.1.120) — 20:00~22:00 밤 결정 창구면 다음 가게로 가지 않고 밤 선택(숙박 vs 귀가)부터
        if (maybeDecideNight(guest)) continue;
        // 2027-01-02 — 만족도 기반 예산 소비:
        //  불만(😤, 만족도 기준 미달)이면 돈을 더 쓰지 않고 바로 항구로 가서 배를 타고 떠난다
        //  만족(😍/😐)이면 남은 예산으로 살 메뉴가 있을 때까지 즐겁게 소비한다
        const satisfied = guest.mood !== 'bad';
        const budget = guest.budget ?? GUEST_BUDGET_MAX;
        const canSpend = satisfied && guestCanAffordMore(state, budget);
        const leaveNow = () => {
          // 2027-01-02 — 예산을 다 쓴 관광객도 20:00 전에는 부두로 가지 않고 섬을 돌아다닌다 (stroll)
          sendToStroll(guest);
        };
        if (!canSpend) {
          leaveNow();
        } else {
          const lastKind = guest.shopId ? shopById.get(guest.shopId)?.kind : undefined;
          const visitsLeft = guest.visitsLeft ?? 0;
          if (lastKind === 'takeout-cafe') {
            // 같은 카페에 다시 줄 서거나, 다른 가게가 있으면 그곳으로
            const alt = chooseGuestShop(state, runtimes, rand, { excludeId: guest.shopId, queueLenOf, budget, cooldowns: guest.shopCooldowns, nowAbsMinute, minute });
            const same =
              guest.shopId &&
              runtimes.has(guest.shopId) &&
              !isShopOnCooldown(guest.shopCooldowns, guest.shopId, nowAbsMinute) &&
              shopAcceptingOrders(shopById.get(guest.shopId)?.kind ?? '', minute) &&
              cafeAffordableMenus(state, guest.shopId, budget).length > 0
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
            const alt = chooseGuestShop(state, runtimes, rand, { excludeId: guest.shopId, queueLenOf, budget, cooldowns: guest.shopCooldowns, nowAbsMinute, minute });
            if (alt) {
              guest.visitsLeft = visitsLeft - 1;
              guest.shopId = alt.id;
              guest.phase = 'walk';
              guest.wp = 0;
              clearRoute(guest);
            } else {
              const cafeTarget = affordableCafeBuilding(budget, guest.shopId, guest);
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
            const cafeTarget = affordableCafeBuilding(budget, guest.shopId, guest);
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
    } else if (guest.phase === 'leave') {
      // 2027-01-02 — 부두로 가서 여객선을 타는 것은 20:00~22:00 (배가 섬 항구에 정박 중) 뿐이다.
      //   그 전(08:00~20:00)에는 부두로 가지 않고 섬을 산책하며 기다린다 (stroll)
      //   — "돈 다 쓰고 나면 그냥 섬을 돌아다니다가 20시부터 페리에 탑승을 하게 해"
      if (!isIslandBoardingWindow(minute, ferry)) {
        guest.phase = 'stroll';
        guest.atDock = false;
        guest.timer = 0;
        guest.shopId = undefined;
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        clearRoute(guest);
        continue;
      }
      // leave — 부두로 돌아가 20:00~22:00 승선 창구에 배를 타고 떠난다 (다른 섬이면 셔틀로 본섬까지)
      if (guest.atDock) {
        // 항구에 도착 — 승선 창구(20:00~22:00) 안이면 ferry 블록이 바로 태운다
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
        // 부두에 도착해 배를 기다리는 동안에는 들고 있던 음료를 다 마셨다
        guest.holdingDrink = undefined;
        guest.drinkUntil = undefined;
        clearRoute(guest);
      }
    } else {
      // stroll — 2027-01-02: 20:00 전에는 섬 안을 천천히 돌아다니며 산책·구경한다.
      //   20:00 승선 창구가 열리면 부두로 출발한다 (leave)
      if (isIslandBoardingWindow(minute, ferry)) {
        guest.phase = 'leave';
        guest.atDock = false;
        guest.wp = 0;
        guest.timer = 0;
        clearRoute(guest);
        continue;
      }
      if (guest.timer > 0) {
        guest.timer -= 1;
        guest.tx = guest.gx;
        guest.ty = guest.gy;
        continue;
      }
      if (!guest.route || guest.wp >= guest.route.length) {
        // 새 산책 목적지 — 지금 있는 육지 안의 무작위 땅 (군도 셔틀은 타지 않는다)
        const target = pickStrollTile(guest);
        clearRoute(guest);
        if (!target) {
          guest.timer = 3;
          guest.tx = guest.gx;
          guest.ty = guest.gy;
          continue;
        }
        guest.route = routeToward(guest, target).route;
        guest.routeGoal = 'stroll|';
        guest.wp = 0;
        if (guest.route.length === 0) {
          clearRoute(guest);
          guest.timer = 2 + Math.floor(rand() * 3);
          continue;
        }
      }
      const { done } = advanceAlongRoute(state, guest, 1);
      if (done) {
        // 목적지에 닿으면 잠깐 구경 → 다시 다음 산책지로 (짧게 멈췄다가 금방 또 걷는다)
        clearRoute(guest);
        guest.timer = 2 + Math.floor(rand() * 4);
        guest.tx = guest.gx;
        guest.ty = guest.gy;
      }
    }
  }
  // 2027-01-03 (v2.1.120) — 모든 이동·위치 갱신 뒤 안전 가드: 관광객이 물 타일(육지 밖)에 있으면 즉시 육지로 되돌린다
  //   (본토 관광객 · 여객선 탑승 순간은 제외 — 섬에 남은 관광객만)
  for (const guest of guests) {
    if (ferryBoardedIds.has(guest.id)) continue;
    if (guest.phase === 'stay') continue;
    if (guest.phase === 'shuttle' && guest.rideTimer !== undefined) continue;
    clampGuestToLand(state, guest, guestPrevPos.get(guest.id));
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
  }

  /* 2027-01-03 (v2.1.119) — 쓰레기 생성: 관광객이 섬에 있을 때 **시간에 걸쳐 천천히** 생긴다.
   * 목표량은 지금 관광객 인원의 약 30% (`Math.ceil(guests.length * 0.3)`) 수준 — 하루 영업 시간(960분)에
   * 걸쳐 조금씩 쌓이고, MAX_TRASH 상한을 넘지 않는다. (기존 "10명 퇴장당 1개"는 폭주 방지를 위해 폐지) */
  if (guests.length > 0 && trash.length < MAX_TRASH) {
    trashAcc += (guests.length * TRASH_SPAWN_FRACTION) / TRASH_SPAWN_SPAN_MINUTES;
    let guard = 0;
    while (trashAcc >= 1 && trash.length < MAX_TRASH && guard < 8) {
      const added = addTrashItem(state, trash);
      if (added === trash) break;
      trash = added;
      trashAcc -= 1;
      guard += 1;
    }
    if (trashAcc > 1) trashAcc = 1;
  } else if (trash.length >= MAX_TRASH) {
    trashAcc = 0;
  }
  void TRASH_PER_EXITS;

  /* ⑤ 가게별 대기줄 맨 앞 손님 입장 — 처리 슬롯(직원 수)이 비었을 때 (펜션은 숙박 정원만큼 체크인) */
  for (const rt of runtimes.values()) {
    const b = rt.b;
    const front = queueOf(b.id)[0];
    if (rt.isPension) {
      if (!front || stayCount(b.id) >= rt.stayCap) continue;
      const spot = rt.slots[0];
      if (Math.hypot(front.gx - spot.x, front.gy - spot.y) >= 0.08) continue;
      // 체크인 — 2027-01-02 재고 기능 제거: 식자재 소모 없이 기본 등급으로 입실
      const grade: IngredientGrade = 'basic';
      const fresh: FreshState = 'none';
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
      // 2027-01-02 재고 기능 제거: 재고 소모·품절 없음 — 누가 와도 정상 주문한다 (기본 등급)
      const grade: IngredientGrade = 'basic';
      const fresh: FreshState = 'none';
      // 주문 접수(1분) → 조리(나머지) — 손님은 창구 앞에서 기다리고, 완료되면 수령한다
      front.phase = 'inside';
      if (b.kind === 'takeout-cafe') {
        // 2027-01-02 — 해금 메뉴 중 예산으로 살 수 있는 것을 주문, 제작 시간 = 기본 × 직원 배율 × (1 - 요리 숙련도 %)
        const affordable = cafeAffordableMenus(state, b.id, front.budget ?? GUEST_BUDGET_MAX);
        if (affordable.length === 0) {
          // 살 수 있는 메뉴가 없다 — 주문 없이 조용히 산책으로 (돈 못 썼다고 불만 리뷰 없음)
          sendToStroll(front);
          return true;
        }
        const pick = affordable[Math.floor(rand() * affordable.length)] ?? cafeMenu(DEFAULT_CAFE_MENU)!;
        front.menu = pick.id;
        const orderMinutes = cafeOrderMinutesFor(state, b.id, pick.id);
        front.timer = orderMinutes;
        front.serviceTotal = orderMinutes;
      } else {
        if ((front.budget ?? GUEST_BUDGET_MAX) < shopBasePrice(b.kind)) {
          // 보유금이 기본가보다 적다 — 주문 없이 조용히 산책으로
          sendToStroll(front);
          return true;
        }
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
    !decorViewedChanged &&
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
    // 2027-01-02 — 본토 관광객은 한 명이라도 배회·이동·승선 대기가 바뀌면 상태를 갱신해야 한다
    // (예전에는 개수만 비교해, 섬에 손님이 없을 때 본토 관광객이 걷는 움직임이 통째로 버려졌다 — 그래서 안 돌아다녔다)
    sim.mainlandTourists !== undefined &&
    sim.mainlandTourists.length === mainlandTourists.length &&
    mainlandTourists.every((t, i) => {
      const o = sim.mainlandTourists[i];
      return (
        !!o &&
        o.id === t.id &&
        o.gx === t.gx &&
        o.gy === t.gy &&
        o.tx === t.tx &&
        o.ty === t.ty &&
        o.phase === t.phase &&
        o.timer === t.timer &&
        o.seed === t.seed
      );
    }) &&
    appeal === state.appeal &&
    disembarked === 0 &&
    trash === state.trash &&
    trashAcc === (sim.trashAcc ?? 0) &&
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
    ...(decorViewedChanged ? { decorViewed } : {}),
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
      trashAcc,
    },
  };
  if (coinEarned > 0 || islandRep !== state.resources.reputation) {
    const delta = Math.round((islandRep - state.resources.reputation) * 100) / 100;
    next = applyResourceDelta(next, { coin: coinEarned, reputation: delta });
  }
  // 2027-01-02 (v2.1.118) — 테이크아웃 카페 메뉴별 누적 매출액을 `state.cafe.shops[id].menuSales` 에 쌓는다
  if (Object.keys(menuSalesByShop).length > 0) {
    const shops = { ...(state.cafe?.shops ?? {}) };
    for (const [shopId, byMenu] of Object.entries(menuSalesByShop)) {
      const cs = cafeShopState(state, shopId);
      const merged: Partial<Record<CafeMenuId, number>> = { ...(cs.menuSales ?? {}) };
      for (const [menuId, amount] of Object.entries(byMenu)) {
        if (!amount) continue;
        const key = menuId as CafeMenuId;
        merged[key] = (merged[key] ?? 0) + amount;
      }
      shops[shopId] = { ...cs, menuSales: merged };
    }
    next = { ...next, cafe: { shops } };
  }
  return next;
}

function cleanLow(cond: PensionCondition): boolean {
  return cond.clean < 0.7;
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
