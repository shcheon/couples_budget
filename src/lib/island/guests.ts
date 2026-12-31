/**
 * 봉봉 아일랜드 Phase 6 — 손님 시뮬레이션 (GDD §5 · §6 · §10-F ① · §10-G ③④ · 부록 A).
 * Phase 8 — 가게 운영: 직원 스킬 · 식자재 등급/신선도 소모 · 품절 헛걸음 · 악평 원인 · 쓰레기.
 *
 * 게임 분 1분 단위로 진행하는 순수 함수 모음이다. 배속(1x/2x/4x)·일시정지는 게임 시계가
 * 정하므로 여기서는 "이번에 흐른 게임 분" 만큼만 진행하면 배속·일시정지가 그대로 따라온다.
 *
 *  - 정기 선박(돛단배): 10:00 · 14:00 · 18:00 → 3명씩 하선 (GDD §10-G ③)
 *  - 수시 선박: 09:00~20:00 사이 90게임분마다 2~4명 (정기 선박과 같은 분이면 겹치지 않게 건너뛴다)
 *  - 동선: 부두 → 돌길(1칸/게임 2분 · 돌길 ×1.6 = 0.8칸/게임분) → 카페 앞 대기줄 → 입장(가게 안)
 *    → 처리시간(기본 4게임분 · 레벨 -5% · 속도 스킬 -3%/Lv) → 반응 말풍선(😍/😐/😤) → 부두로 돌아가 사라짐
 *  - 입장할 때 식자재 1칸 소모(최상 등급 우선 · 같은 등급이면 먼저 상하는 묶음부터) — 재고가 없으면
 *    품절: 들어가지 못하고 헛걸음 😤 악평 1점(매출 없음, GDD §8-4)
 *  - 만족 확률(Phase 8): 시설 기본 + 직원 조리/서비스 스킬 + 식자재 등급·신선도 보정
 *    − 대기줄 4명부터 -4%p/명(최대 -24%p) − 쓰레기 방치 감점 + 사과 할인/리모델링 데이 → 5%~98% 클램프
 *  - 매출 = 기본 단가 × 시설 레벨 보정 × 식자재 등급 배율 × (사과 할인 ? 0.8 : 1) + 대만족 서비스 팁
 *  - 평판은 최근 25개 리뷰 슬라이딩 평균 (가게별 · 섬 전체) — 리모델링 데이 당일은 평판 하한 +0.2
 *  - 악평에는 원인(cause: queue · soldout · trash · ingredient · skill · other)을 남긴다 (GDD §6-3)
 *  - 손님 10명이 떠날 때마다 섬 길 옆에 쓰레기 1개가 생긴다 (GDD §10-G ④)
 *
 * Phase 9 — 이벤트 통합 (GDD §2-2 · §5-4 · §9 · §10-C · §10-G ①③⑥):
 *  - 관광객 유입 배율 = 마케팅(전단지 ×1.3 · SNS ×1.7~2.0) × 날씨 × 계절 구간(비수기 ×0.7 · 성수기 ×1.4 · 축제 ×2.2)
 *    × 러시/급감(★4.5+ ×1.8 · ★2.5 이하 ×0.4) → 배 정원에 곱한다
 *  - 수시 선박 간격은 평판 ★4.0+ 이면 60게임분, 아니면 90게임분 (GDD §10-G ③)
 *  - 특별 손님: 미식가 하루 8% · 인플루언서 하루 5% (+ 마케팅 인플루언서 초청은 다음 날 확정) —
 *    돛단배를 타고 오고, 대만족 시 바이럴(다음 배 인원 ×2 · 상한은 교통수단 정원 ×2) · 불만족 시 1점 악평 3개
 *    · 미식가는 프리미엄·특산에 대만족하면 고액 팁 +50% 와 평판 +0.1 (GDD에 수치가 없어 Phase 9 기본값, 문서화)
 *  - 페스티벌·크루즈 제휴를 쓰면 다음 축제일 11:00 에 대형 크루즈 1척(60명)이 추가 입항한다
 *  - 광고·바이럴로 늘어난 배에서 온 손님(`boosted`)이 낸 매출은 `marketing.todayExtraSales` 에 쌓인다 (ROI)
 *
 * Phase 10 (19종 · 군도) 은 여기에 없다.
 */
import { SHOPS } from './dummy';
import { mulberry32 } from './iso';
import { findCafe } from './selectors';
import { applyResourceDelta } from './resources';
import {
  advanceMinuteEvents,
  applyMissionEvent,
} from './missions';
import {
  CRUISE_ARRIVAL_MINUTE,
  CRUISE_GUESTS,
  cruiseDueToday,
  marketingInflow,
} from './marketing';
import {
  flowInflowMult,
  occasionalIntervalFor,
  seasonInflowMult,
  weatherInflowMult,
} from './season';
import {
  addTrashItem,
  classifyBadCause,
  consumeStockOneFromLots,
  freshStateOf,
  recentAverageRating,
  rollMood,
  saleBreakdown,
  satisfactionBreakdown,
  serviceMinutesFor,
  shopDef,
  TRASH_PER_EXITS,
  type SaleBreakdown,
  type SatisfactionBreakdown,
} from './shopOps';
import {
  dockAnchors,
  findRoute,
  GRASS_TILES_PER_MINUTE,
  PATH_TILES_PER_MINUTE,
  queueLayout,
  speedAtTile,
  absoluteDay,
  type Pt,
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
  SpecialGuestKind,
} from './types';

const CAFE_SHOP = SHOPS.find((shop) => shop.id === 'takeout-cafe')!;

/** 테이크아웃 카페 기본 단가 25G (GDD §8-12 #9 · §10-G) */
export const CAFE_BASE_PRICE = CAFE_SHOP.price;
/** 처리시간 4초(1x) = 게임 4분 (GDD §8-12 #9 — 1x 현실 1초 = 게임 1분) */
export const CAFE_SERVICE_MINUTES = CAFE_SHOP.sec ?? 4;
/** 수용 인원 Lv.1 3명 (GDD §8-12 #9 · 레벨당 +1명 §10-G ⑤) */
export const CAFE_BASE_CAPACITY = CAFE_SHOP.capacity;
/** 대기줄 상한 = 수용 인원의 2배 (GDD §10-G ③) */
export const QUEUE_MAX_MULTIPLIER = 2;
/** 정기 돛단배 도착 시각 — 10:00 · 14:00 · 18:00 (게임 분) */
export const REGULAR_ARRIVAL_MINUTES = [10 * 60, 14 * 60, 18 * 60];
/** 정기 돛단배 정원 3명 (GDD §10-G ③) */
export const REGULAR_BOAT_SIZE = 3;
/** 수시 선박 첫 도착 09:00 · 90게임분마다 · 20:00 까지 (GDD §10-G ③) */
export const OCCASIONAL_FIRST_MINUTE = 9 * 60;
export const OCCASIONAL_INTERVAL = 90;
export const OCCASIONAL_LAST_MINUTE = 20 * 60;
export const OCCASIONAL_MIN_GUESTS = 2;
export const OCCASIONAL_MAX_GUESTS = 4;
/** 이동 속도 — 잔디 1칸/게임 2분(0.5칸/분) · 돌길 ×1.6(0.8칸/분) (GDD §10-G ③) */
export const WALK_TILES_PER_MINUTE = PATH_TILES_PER_MINUTE;
export { GRASS_TILES_PER_MINUTE, PATH_TILES_PER_MINUTE };
/** 배 도착·출발 연출 길이 (게임 분) */
export const BOAT_ARRIVE_MINUTES = 2;
export const BOAT_LEAVE_MINUTES = 2;
/** 반응 말풍선을 띄우고 서 있는 시간 (게임 분) */
export const REACT_MINUTES = 2;
/** 연출이 떠 있는 시간 (게임 분) */
export const FX_BUBBLE_TTL = 2.5;
export const FX_COIN_TTL = 2;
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

/** 가게 수용 인원 — Lv.1 기본(카페 3명) · 레벨당 +1명 */
export function shopCapacity(building: { kind: IslandState['buildings'][number]['kind']; level: number }): number {
  const base = shopDef(building.kind)?.capacity ?? CAFE_BASE_CAPACITY;
  return base + Math.max(0, building.level - 1);
}

/** 동시에 처리할 수 있는 슬롯 — 소속 직원 수(인원당 처리 슬롯 +1, GDD §10-G ④), 수용 인원을 넘지 않는다 */
export function processingSlots(state: IslandState, building: IslandState['buildings'][number]): number {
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
  };
}

/** 다음 날 시작 — 오늘 손님·배·연출과 일일 방문객·배 시간표를 리셋하고 오늘의 특별 손님을 굴린다
 * (누적 방문객·떠난 손님 수는 유지) */
export function resetGuestDay(state: IslandState): IslandState {
  const sim = state.sim;
  const dayIndex = absoluteDay(state.time);
  const invited = state.marketing.influencerVisitDay === dayIndex;
  return {
    ...state,
    sim: {
      ...sim,
      guests: [],
      boats: [],
      fx: [],
      todayGuests: 0,
      nextRegularIndex: 0,
      nextOccasionalMinute: OCCASIONAL_FIRST_MINUTE,
      todaySpecial: rollDailySpecial(dayIndex, invited),
      specialSpawned: { critic: false, influencer: false },
      viralBoats: 0,
    },
    buildings: state.buildings.map((building) =>
      building.waiting === undefined || building.waiting === 0 ? building : { ...building, waiting: 0 },
    ),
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

/** 경로(waypoint 배열)를 따라 남은 이동량을 소모한다 — 지금 타일 속도(돌길 ×1.6)로 */
function advanceAlongRoute(state: IslandState, guest: IslandGuest, route: Pt[], gameMinutes: number): { done: boolean } {
  let budget = gameMinutes * speedAtTile(state.island, guest.gx, guest.gy);
  let idx = 0;
  while (budget > 1e-9) {
    const target = route[idx];
    if (!target) return { done: true };
    guest.tx = target.x;
    guest.ty = target.y;
    const res = moveToward(guest.gx, guest.gy, target.x, target.y, budget);
    guest.gx = res.x;
    guest.gy = res.y;
    if (res.arrived) {
      budget -= res.moved;
      idx += 1;
    } else {
      budget = 0;
    }
  }
  return { done: idx >= route.length };
}

/* ---------- 1게임분 진행 ---------- */

function stepMinute(state: IslandState, minute: number): IslandState {
  const sim = state.sim;
  const cafe = findCafe(state);
  // Phase 7 — 지금 실제 배치에서 부두·입구·대기줄·창구 자리를 계산한다
  const dock = dockAnchors(state.island, state.buildings);
  const q = cafe ? queueLayout(state, cafe) : null;
  const queueSpots = q ? q.slots : [dock.dockEnd];
  const windowSpot = q ? q.windowSpot : dock.dockEnd;
  const entranceTile = q ? q.entrance : null;

  let seed = sim.seed;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let boats: IslandBoat[] = sim.boats.map((boat) => ({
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
  // Phase 9 — 마케팅 · 바이럴 · 특별 손님
  let marketing = state.marketing;
  let marketingChanged = false;
  let viralBoats = sim.viralBoats;
  let specialSpawned = sim.specialSpawned;
  let disembarked = 0;
  const today = absoluteDay(state.time);

  /* ① 배 도착 —— 정기(10:00 · 14:00 · 18:00) + 수시(★4.0+ 60분 · 그 외 90게임분마다) + 크루즈 제휴 ·
   *    Phase 9 — 정원에 마케팅 × 날씨 × 계절 구간/축제 × 러시/급감 배율을 곱한다 */
  const inflow = marketingInflow(state);
  const inflowMult =
    inflow.mult *
    weatherInflowMult(state.weather.today) *
    seasonInflowMult(state.time) *
    flowInflowMult(state.flow, today);
  const spawnBoat = (kind: IslandBoat['kind'], baseSize: number) => {
    let size = Math.max(1, Math.round(baseSize * inflowMult));
    let boosted = inflow.flyer || inflow.sns || kind === 'cruise';
    if (viralBoats > 0) {
      // 바이럴 — 다음 배 인원 ×2 (상한: 교통수단 정원 ×2)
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
      timer: BOAT_ARRIVE_MINUTES,
      duration: BOAT_ARRIVE_MINUTES,
      ...(specialQueue.length > 0 ? { specialQueue } : {}),
      ...(boosted ? { boosted: true } : {}),
    });
  };
  while (nextRegularIndex < REGULAR_ARRIVAL_MINUTES.length && REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= minute) {
    // 저장을 건너뛰어 시각이 크게 뛴 경우 지난 배를 몰아서 부르지 않는다
    if (minute - REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= 1) spawnBoat('regular', REGULAR_BOAT_SIZE);
    nextRegularIndex += 1;
  }
  const occasionalInterval = occasionalIntervalFor(state);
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
  // Phase 9 — 페스티벌·크루즈 제휴: 예약된 날 11:00 에 크루즈 1척(60명) 추가 입항
  if (cruiseDueToday(state, today) && minute >= CRUISE_ARRIVAL_MINUTE && minute <= CRUISE_ARRIVAL_MINUTE + 1) {
    spawnBoat('cruise', CRUISE_GUESTS);
    marketing = { ...marketing, cruiseDoneDay: today };
    marketingChanged = true;
  }

  /* ② 배 진행 — arrive(2분) → docked(손님 수 + 1분, 한 명씩 하선) → leave(2분) */
  const leavingBoatIds = new Set<number>();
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
        guests.push({
          id: nextId++,
          look: Math.floor(rand() * GUEST_LOOK_COUNT),
          gx: dock.dockEnd.x,
          gy: dock.dockEnd.y,
          tx: dock.dockEnd.x,
          ty: dock.dockEnd.y,
          phase: 'walk',
          timer: 0,
          wp: 0,
          born: minute,
          ...(special ? { special } : {}),
          ...(boat.boosted ? { boosted: true } : {}),
        });
        boat.remaining -= 1;
        todayGuests += 1;
        totalGuests += 1;
        disembarked += 1;
      }
      boat.timer -= 1;
      if (boat.timer <= 0) {
        boat.phase = 'leave';
        boat.timer = BOAT_LEAVE_MINUTES;
        boat.duration = BOAT_LEAVE_MINUTES;
      }
    } else {
      boat.timer -= 1;
      if (boat.timer <= 0) leavingBoatIds.add(boat.id);
    }
  }
  if (leavingBoatIds.size > 0) boats = boats.filter((boat) => !leavingBoatIds.has(boat.id));

  /* ③ 손님 진행 */
  const capacity = cafe ? shopCapacity(cafe) : 0;
  const slots = cafe ? processingSlots(state, cafe) : 0;
  const queueMax = capacity * QUEUE_MAX_MULTIPLIER;
  const serviceMinutes = cafe ? serviceMinutesFor(state, cafe) : CAFE_SERVICE_MINUTES;

  const queueList = () =>
    guests.filter((guest) => guest.phase === 'queue').sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  const insideCount = () => guests.filter((guest) => guest.phase === 'inside').length;
  const reactCount = () => guests.filter((guest) => guest.phase === 'react').length;

  // 대기줄 번호를 앞에서부터 다시 매긴다 (맨 앞이 빠지면 뒤 손님이 한 칸씩 당겨진다)
  queueList().forEach((guest, index) => {
    guest.slot = index;
  });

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

  /** 리뷰 한 건 기록 — 최근 25개 슬라이딩 평균 평판 갱신 (+ 리모델링 데이 평판 하한) */
  const recordReview = (shopId: string, mood: ReviewMood, rating: number, text: string, cause: ReviewCause | undefined) => {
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

  for (const guest of guests) {
    if (guest.phase === 'walk') {
      // 실제 부두 → 지금 지형·건물 위에서 다시 찾은 최단 경로 → 카페 입구
      if (!entranceTile) {
        guest.phase = 'leave';
        guest.wp = 0;
      } else {
        const route = findRoute(state, { x: guest.gx, y: guest.gy }, entranceTile);
        const { done } = advanceAlongRoute(state, guest, route, 1);
        if (done) {
          const waiting = queueList();
          if (waiting.length < queueMax) {
            guest.phase = 'queue';
            guest.slot = waiting.length;
            const spot = queueSpots[Math.min(guest.slot, queueSpots.length - 1)];
            guest.tx = spot.x;
            guest.ty = spot.y;
          } else {
            // 대기줄 상한 초과 — 리뷰는 남기지 않고 돌아간다 (GDD §10-G ③)
            guest.phase = 'leave';
            guest.wp = 0;
          }
        }
      }
    } else if (guest.phase === 'queue') {
      const spot = queueSpots[Math.min(guest.slot ?? 0, queueSpots.length - 1)];
      guest.tx = spot.x;
      guest.ty = spot.y;
      const res = moveToward(guest.gx, guest.gy, spot.x, spot.y, 1 * speedAtTile(state.island, guest.gx, guest.gy));
      guest.gx = res.x;
      guest.gy = res.y;
    } else if (guest.phase === 'inside') {
      guest.timer -= 1;
      if (guest.timer <= 0 && cafe) {
        /* ④ 이용 완료 — 만족 판정(Phase 8 보정 합산 + Phase 9 특별 손님) · 등급별 매출 · 리뷰 · 반응 */
        const grade: IngredientGrade = guest.grade ?? 'basic';
        const fresh: FreshState = guest.fresh ?? freshStateOf(grade, null);
        const special = guest.special;
        const breakdown: SatisfactionBreakdown = satisfactionBreakdown(state, cafe, {
          queueLength: queueList().length,
          grade,
          fresh,
          special,
        });
        const mood = rollMood(rand(), breakdown.chance);
        const sale: SaleBreakdown = saleBreakdown(state, cafe, { mood, grade, fresh, special });
        coinEarned += sale.total;
        salesByShop[cafe.id] = (salesByShop[cafe.id] ?? 0) + sale.total;
        if (guest.boosted) {
          // Phase 9 — 광고·바이럴로 늘어난 배에서 온 손님의 매출 = 정산 '추가 매출' (ROI)
          marketing = { ...marketing, todayExtraSales: marketing.todayExtraSales + sale.total };
          marketingChanged = true;
        }

        const cause: ReviewCause | undefined = mood === 'bad' ? classifyBadCause(breakdown) : undefined;
        let text = pickReviewText(mood, grade, cause, rand);
        // Phase 9 — 특별 손님: 대만족 → 바이럴 / 미식가 고액 팁·평판 보너스 · 불만족 → 1점 악상 3개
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
        recordReview(cafe.id, mood, MOOD_RATING[mood], text, cause);
        if (special === 'critic' && mood === 'love' && (grade === 'premium' || grade === 'rare')) {
          // 미식가 고액 팁(판매가 +50%)은 sale.criticBonus, 여기는 평판 +0.1 보너스
          shopRatings = {
            ...shopRatings,
            [cafe.id]: Math.min(5, Math.round(((shopRatings[cafe.id] ?? islandRep) + 0.1) * 100) / 100),
          };
          islandRep = Math.min(5, Math.round((islandRep + 0.1) * 100) / 100);
        }
        if (special && mood === 'bad') {
          for (let k = 1; k < SPECIAL_BAD_REVIEW_COUNT; k += 1) {
            recordReview(cafe.id, 'bad', 1, text, cause);
          }
        }

        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.mood = mood;
        guest.slot = undefined;
        guest.grade = undefined;
        guest.fresh = undefined;
        guest.special = undefined;
        guest.boosted = undefined;
        guest.gx = windowSpot.x;
        guest.gy = windowSpot.y;
        guest.tx = windowSpot.x;
        guest.ty = windowSpot.y;
        fx.push({ id: nextId++, kind: 'bubble', gx: windowSpot.x, gy: windowSpot.y, text: mood, born: minute, ttl: FX_BUBBLE_TTL });
        fx.push({
          id: nextId++,
          kind: 'coin',
          gx: windowSpot.x,
          gy: windowSpot.y,
          text: `+${sale.total}G`,
          born: minute,
          ttl: FX_COIN_TTL,
        });
      } else if (guest.timer <= 0) {
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.grade = undefined;
        guest.fresh = undefined;
        guest.special = undefined;
        guest.boosted = undefined;
      }
    } else if (guest.phase === 'react') {
      guest.timer -= 1;
      if (guest.timer <= 0) {
        guest.phase = 'leave';
        guest.wp = 0;
      }
    } else {
      // leave — 지금 배치의 부두 끝까지 돌아가 사라진다
      const route = findRoute(state, { x: guest.gx, y: guest.gy }, dock.dockTile);
      const { done } = advanceAlongRoute(state, guest, route, 1);
      if (done) goneGuestIds.add(guest.id);
    }
  }
  if (goneGuestIds.size > 0) {
    guests = guests.filter((guest) => !goneGuestIds.has(guest.id));
    exitedGuests += goneGuestIds.size;
    // Phase 8 — 손님 10명이 떠날 때마다 쓰레기 1개 (GDD §10-G ④)
    const before = Math.floor(sim.exitedGuests / TRASH_PER_EXITS);
    const after = Math.floor(exitedGuests / TRASH_PER_EXITS);
    for (let k = 0; k < after - before; k += 1) trash = addTrashItem(state, trash);
  }

  /* ⑤ 대기줄 맨 앞 손님 입장 — 처리 슬롯(직원 수)이 비고 창구 앞에 reacting 손님이 없을 때 */
  if (cafe) {
    const front = queueList()[0];
    if (front && insideCount() + reactCount() < slots) {
      const spot = queueSpots[0];
      if (Math.hypot(front.gx - spot.x, front.gy - spot.y) < 0.08) {
        // Phase 8 — 입장할 때 식자재 1칸 소모 · 재고가 없으면 품절 헛걸음
        const lots = inventory.shops[cafe.id]?.lots ?? [];
        const taken = consumeStockOneFromLots(lots);
        if (taken.soldOut) {
          recordReview(cafe.id, 'bad', 1, SOLD_OUT_REVIEW_TEXT, 'soldout');
          front.phase = 'react';
          front.timer = REACT_MINUTES;
          front.mood = 'bad';
          front.slot = undefined;
          front.gx = windowSpot.x;
          front.gy = windowSpot.y;
          front.tx = windowSpot.x;
          front.ty = windowSpot.y;
          fx.push({ id: nextId++, kind: 'bubble', gx: windowSpot.x, gy: windowSpot.y, text: 'bad', born: minute, ttl: FX_BUBBLE_TTL });
        } else {
          inventory = { shops: { ...inventory.shops, [cafe.id]: { lots: taken.lots } } };
          inventoryChanged = true;
          front.phase = 'inside';
          front.timer = serviceMinutes;
          front.slot = undefined;
          front.gx = windowSpot.x;
          front.gy = windowSpot.y;
          front.tx = windowSpot.x;
          front.ty = windowSpot.y;
          front.grade = taken.grade;
          front.fresh = taken.fresh;
        }
      }
    }
  }

  /* ⑥ 가게 대기 인원 · 오늘 매출 */
  const waitingCount = queueList().length;
  const buildings = state.buildings.map((building) => {
    const add = salesByShop[building.id] ?? 0;
    const waiting = building.kind === 'takeout-cafe' ? waitingCount : building.waiting;
    const sameWaiting = (building.waiting ?? 0) === (waiting ?? 0);
    if (add === 0 && sameWaiting) return building;
    return {
      ...building,
      ...(building.todaySales !== undefined ? { todaySales: (building.todaySales ?? 0) + add } : {}),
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
    disembarked === 0 &&
    trash === state.trash;
  if (quiet) return state;

  let next: IslandState = {
    ...state,
    buildings,
    inventory,
    trash,
    reviews,
    marketing,
    reputation: { shops: shopRatings, log: repLog },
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
    },
  };
  if (coinEarned > 0 || islandRep !== state.resources.reputation) {
    const delta = Math.round((islandRep - state.resources.reputation) * 100) / 100;
    next = applyResourceDelta(next, { coin: coinEarned, reputation: delta });
  }
  // Phase 9 — 1일차 미션(손님 10명 맞이하기): 하선한 손님 수만큼 진행
  for (let k = 0; k < disembarked; k += 1) next = applyMissionEvent(next, { type: 'guestArrived' });
  return next;
}

/**
 * 게임 분 `fromMinute` → `toMinute` 사이를 1게임분씩 진행한다.
 * `advanceClock` 이 시계를 옮긴 뒤에 부른다 (시각은 이미 toMinute).
 * Phase 9 — 매 분 손님 진행 뒤에 러시/급감 판정 · 30초 터치 이벤트 · 평판 미션을 이어서 진행한다.
 */
export function advanceGuests(state: IslandState, fromMinute: number, toMinute: number): IslandState {
  const start = Math.floor(fromMinute);
  const end = Math.floor(toMinute);
  let next = state;
  for (let minute = start + 1; minute <= end; minute += 1) {
    next = stepMinute(next, minute);
    next = advanceMinuteEvents(next, minute);
  }
  return next;
}
