/**
 * 봉봉 아일랜드 Phase 6 — 손님 시뮬레이션 (GDD §5 · §6 · §10-F ① · §10-G ③④ · 부록 A).
 *
 * 게임 분 1분 단위로 진행하는 순수 함수 모음이다. 배속(1x/2x/4x)·일시정지는 게임 시계가
 * 정하므로 여기서는 "이번에 흐른 게임 분" 만큼만 진행하면 배속·일시정지가 그대로 따라온다.
 *
 *  - 정기 선박(돛단배): 10:00 · 14:00 · 18:00 → 3명씩 하선 (GDD §10-G ③)
 *  - 수시 선박: 09:00~20:00 사이 90게임분마다 2~4명 (정기 선박과 같은 분이면 겹치지 않게 건너뛴다)
 *  - 동선: 부두 → 돌길(1칸/게임 2분 · 돌길 ×1.6 = 0.8칸/게임분) → 카페 앞 대기줄 → 입장(가게 안)
 *    → 처리시간 4게임분(1x 4초) → 반응 말풍선(😍/😐/😤) → 부두로 돌아가 사라짐
 *  - 대기줄 상한 = 가게 수용 인원 × 2 (Lv.1 3명 → 6명), 넘친 손님은 리뷰 없이 돌아간다
 *  - 만족 판정: 시설 기본 만족 확률 Lv.1 45% + 대기줄 4명부터 -4%p/명(최대 -24%p) → 5%~98% 클램핑
 *    → 만족 시 대만족 60% · 보통 30% · 별로 10% / 실패 시 보통 70% · 별로 30% (GDD §10-G ④)
 *  - 매출: 기본 단가 25G × 시설 레벨 보정 × 식자재 등급 배율(Phase 8 전이라 ×1.0) + 대만족 서비스 팁
 *  - 코인 적립은 `applyResourceDelta` 를 거치고, 가게 todaySales · 오늘/누적 방문객 · 리뷰 ·
 *    최근 25개 리뷰 슬라이딩 평균 평판(GDD §6-5)을 함께 갱신한다
 *
 * Phase 7+ (건설·배치), Phase 8 (직원 스킬 보정 · 식자재 등급/신선도/품절), Phase 9 (마케팅 ·
 * 날씨 · 축제 · 특수 손님), Phase 10 (19종 · 군도) 은 여기에 없다.
 */
import { SHOPS } from './dummy';
import { findCafe } from './selectors';
import { applyResourceDelta, REPUTATION_MAX, REPUTATION_MIN } from './resources';
import type {
  Building,
  GuestSimState,
  IslandBoat,
  IslandFx,
  IslandGuest,
  IslandState,
  ReviewEntry,
  ReviewMood,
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
/** 이동 속도 — 잔디 1칸/게임 2분 · 돌길 ×1.6 → 0.8칸/게임분 (GDD §10-G ③) */
export const WALK_TILES_PER_MINUTE = (1 / 2) * 1.6;
/** 배 도착·출발 연출 길이 (게임 분) */
export const BOAT_ARRIVE_MINUTES = 2;
export const BOAT_LEAVE_MINUTES = 2;
/** 반응 말풍선을 띄우고 서 있는 시간 (게임 분) */
export const REACT_MINUTES = 2;
/** 연출이 떠 있는 시간 (게임 분) */
export const FX_BUBBLE_TTL = 2.5;
export const FX_COIN_TTL = 2;
/** 대만족(😍) 서비스 팁 비율 — Phase 6 기본값. 서비스/센스 스킬(+2%/Lv) · 미식가 보너스는 Phase 8·10 */
export const TIP_RATE = 0.2;
/** 평판은 최근 25개 리뷰 슬라이딩 평균 (GDD §6-5 · §10-F ⑥) */
export const REPUTATION_WINDOW = 25;
/** 저장해 두는 최근 리뷰·평판 로그 상한 */
export const MAX_REVIEWS = 50;
export const MAX_REPUTATION_LOG = 50;
/** 손님 그림 종류 (render.ts 의 guest0..guest5) */
export const GUEST_LOOK_COUNT = 6;

/** 시설 레벨 보정 단가 배율 — Lv.1 ×1.0 · Lv.2 ×1.1 · Lv.3 ×1.22 · Lv.4 ×1.36 · Lv.5 ×1.52 (GDD §10-G ⑤) */
const LEVEL_PRICE_MULT = [1.0, 1.1, 1.22, 1.36, 1.52];
/** 시설 기본 만족 확률 — Lv.1 45% · Lv.2 58% · Lv.3 70% · Lv.4 82% · Lv.5 92% (GDD §10-G ④) */
const LEVEL_SATISFACTION = [0.45, 0.58, 0.7, 0.82, 0.92];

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

interface Pt {
  x: number;
  y: number;
}

/** 부두 끝 — 배에서 손님이 내리는 자리 (격자 좌표) */
export const DOCK_END: Pt = { x: 14.6, y: 7.85 };
/** 돛단배가 접안하는 자리 · 멀리서 들어오는 자리 (격자 좌표 — render.ts 가 월드로 바꾼다) */
export const BOAT_DOCK: Pt = { x: 16.9, y: 9.2 };
export const BOAT_FAR: Pt = { x: 33, y: 11.5 };

/**
 * 부두 → 돌길 → 카페 앞 (scene.ts 의 PATH_TILES [11,7]→[10,7]→[10,6]→[9,6]→[9,5]→[8,5]→[8,4] 를 따라간다)
 */
const ENTRY_ROUTE: Pt[] = [
  { x: 13.8, y: 7.75 },
  { x: 12.2, y: 7.6 },
  { x: 11.5, y: 7.5 },
  { x: 10.5, y: 7.5 },
  { x: 10.5, y: 6.5 },
  { x: 9.5, y: 6.5 },
  { x: 9.5, y: 5.5 },
  { x: 8.5, y: 5.5 },
  { x: 8.5, y: 4.5 },
];

/** 서비스 창 앞 자리 (격자 좌표) — 가게에 들고나는 자리에서 반응한다. 대기줄 0번(4.35)과 0.7칸 떨어져 서로 겹치지 않는다 */
export const WINDOW_SPOT: Pt = { x: 6.5, y: 3.62 };

/** 카페 앞 대기줄 자리 6개 (0 = 맨 앞) — 수용 3명 × 2 상한 */
const QUEUE_SLOTS: Pt[] = [
  { x: 6.5, y: 4.35 },
  { x: 7.15, y: 4.6 },
  { x: 7.8, y: 4.68 },
  { x: 8.42, y: 4.95 },
  { x: 8.5, y: 5.5 },
  { x: 9.05, y: 5.85 },
];

/** 반응을 마친 손님이 부두로 돌아가는 길 */
const EXIT_ROUTE: Pt[] = [
  { x: 7.5, y: 4.5 },
  { x: 8.5, y: 4.5 },
  { x: 8.5, y: 5.5 },
  { x: 9.5, y: 5.5 },
  { x: 9.5, y: 6.5 },
  { x: 10.5, y: 6.5 },
  { x: 10.5, y: 7.5 },
  { x: 11.5, y: 7.5 },
  { x: 12.2, y: 7.6 },
  { x: 13.8, y: 7.75 },
  { x: 14.6, y: 7.85 },
];

/* ---------- 게임 규칙 계산 (순수 함수) ---------- */

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** 가게 수용 인원 — Lv.1 3명 · 레벨당 +1명 */
export function shopCapacity(building: Building): number {
  return CAFE_BASE_CAPACITY + Math.max(0, building.level - 1);
}

/** 동시에 처리할 수 있는 슬롯 — 소속 직원 수(인원당 처리 슬롯 +1, GDD §10-G ④), 수용 인원을 넘지 않는다 */
export function processingSlots(state: IslandState, building: Building): number {
  const staff = state.staff.filter((member) => member.shopId === building.id).length;
  return Math.max(1, Math.min(shopCapacity(building), staff));
}

/** 손님 한 명 처리시간 (게임 분) — 4게임분(1x 4초) · 레벨당 -5% (GDD §10-G ⑤). 속도 스킬 보정은 Phase 8 */
export function serviceMinutesFor(building: Building): number {
  const minutes = CAFE_SERVICE_MINUTES * Math.pow(0.95, Math.max(0, building.level - 1));
  return Math.max(1, Math.round(minutes));
}

/** 시설 기본 만족 확률 (GDD §10-G ④) */
export function facilitySatisfactionChance(level: number): number {
  const index = Math.min(LEVEL_SATISFACTION.length - 1, Math.max(0, Math.round(level) - 1));
  return LEVEL_SATISFACTION[index];
}

/**
 * 최종 만족 확률 (Phase 6 범위) — 시설 기본 만족 확률 + 대기줄 보정 → 5%~98% 클램핑.
 * 직원 스킬 · 식자재 등급 · 온기·조명 · 청결도 보정은 Phase 8·9 로 남긴다.
 */
export function satisfactionChance(level: number, queueLength: number): number {
  let chance = facilitySatisfactionChance(level);
  if (queueLength >= 4) chance -= 0.04 * Math.min(6, queueLength - 3); // 4명부터 -4%p/명 (최대 -24%p)
  return clamp(chance, 0.05, 0.98);
}

/**
 * 만족 판정 — 주사위 하나(0~1)로 반응을 가른다.
 * 만족(확률 chance) 안에서 대만족 60% · 보통 30% · 별로 10%, 만족 실패면 보통 70% · 별로 30% (GDD §10-G ④).
 */
export function rollMood(roll: number, chance: number): ReviewMood {
  const love = chance * 0.6;
  const ok = chance * 0.3 + (1 - chance) * 0.7;
  if (roll < love) return 'love';
  if (roll < love + ok) return 'ok';
  return 'bad';
}

/**
 * 한 명 매출 (G) = 기본 단가 × (시설 레벨 보정 × 식자재 등급 배율) + 서비스 팁 (GDD §10-F ①).
 * Phase 6 에는 식자재 등급·신선도 로직(Phase 8)이 없어 배율은 기본값 ×1.0 이다.
 */
export function saleRevenue(level: number, mood: ReviewMood): number {
  const index = Math.min(LEVEL_PRICE_MULT.length - 1, Math.max(0, Math.round(level) - 1));
  const base = Math.round(CAFE_BASE_PRICE * LEVEL_PRICE_MULT[index] * 1.0);
  const tip = mood === 'love' ? Math.round(base * TIP_RATE) : 0;
  return base + tip;
}

/** 최근 25개 리뷰 슬라이딩 평균 (GDD §6-5) — 리뷰가 없으면 지금 평판을 그대로 둔다 */
export function recentAverage(reviews: ReviewEntry[], shopId: string | null, fallback: number): number {
  const list = reviews.filter((review) => shopId === null || review.shopId === shopId).slice(0, REPUTATION_WINDOW);
  if (list.length === 0) return fallback;
  const sum = list.reduce((acc, review) => acc + review.rating, 0);
  return Math.round(clamp(sum / list.length, REPUTATION_MIN, REPUTATION_MAX) * 100) / 100;
}

/* ---------- 초기 상태 ---------- */

/** 새 게임(또는 v2→v3 마이그레이션)의 손님 시뮬레이션 상태 — 지금 시각보다 지난 배는 건너뛴다 */
export function createInitialSim(minute: number = 6 * 60): GuestSimState {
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
  };
}

/** 다음 날 시작 — 오늘 손님·배·연출과 일일 방문객·배 시간표를 리셋한다 (누적 방문객은 유지) */
export function resetGuestDay(state: IslandState): IslandState {
  const sim = state.sim;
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

/** 경로(waypoint 배열)를 따라 남은 이동량을 소모한다 — 지점에 닿으면 다음 지점으로 이어 간다 */
function advanceAlongRoute(guest: IslandGuest, route: Pt[], dist: number): { done: boolean } {
  let remaining = dist;
  while (remaining > 0) {
    const target = route[guest.wp];
    if (!target) return { done: true };
    guest.tx = target.x;
    guest.ty = target.y;
    const res = moveToward(guest.gx, guest.gy, target.x, target.y, remaining);
    guest.gx = res.x;
    guest.gy = res.y;
    if (res.arrived) {
      remaining -= res.moved;
      guest.wp += 1;
    } else {
      remaining = 0;
    }
  }
  return { done: guest.wp >= route.length };
}

/* ---------- 1게임분 진행 ---------- */

function stepMinute(state: IslandState, minute: number): IslandState {
  const sim = state.sim;
  const cafe = findCafe(state);

  let seed = sim.seed;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let boats: IslandBoat[] = sim.boats.map((boat) => ({ ...boat }));
  let guests: IslandGuest[] = sim.guests.map((guest) => ({ ...guest }));
  let fx: IslandFx[] = sim.fx.filter((item) => minute - item.born < item.ttl);
  let nextId = sim.nextId;
  let nextRegularIndex = sim.nextRegularIndex;
  let nextOccasionalMinute = sim.nextOccasionalMinute;
  let todayGuests = sim.todayGuests;
  let totalGuests = sim.totalGuests;

  /* ① 배 도착 —— 정기(10:00 · 14:00 · 18:00 · 3명) + 수시(90게임분마다 2~4명) */
  const spawnBoat = (kind: IslandBoat['kind'], size: number) => {
    boats.push({
      id: nextId++,
      kind,
      remaining: size,
      total: size,
      phase: 'arrive',
      timer: BOAT_ARRIVE_MINUTES,
      duration: BOAT_ARRIVE_MINUTES,
    });
  };
  while (nextRegularIndex < REGULAR_ARRIVAL_MINUTES.length && REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= minute) {
    // 저장을 건너뛰어 시각이 크게 뛴 경우 지난 배를 몰아서 부르지 않는다
    if (minute - REGULAR_ARRIVAL_MINUTES[nextRegularIndex] <= 1) spawnBoat('regular', REGULAR_BOAT_SIZE);
    nextRegularIndex += 1;
  }
  while (nextOccasionalMinute !== null && nextOccasionalMinute <= minute) {
    const at = nextOccasionalMinute;
    const collidesWithRegular = REGULAR_ARRIVAL_MINUTES.includes(at);
    if (at <= OCCASIONAL_LAST_MINUTE && !collidesWithRegular && minute - at <= 1) {
      const span = OCCASIONAL_MAX_GUESTS - OCCASIONAL_MIN_GUESTS + 1;
      spawnBoat('occasional', OCCASIONAL_MIN_GUESTS + Math.floor(rand() * span));
    }
    const nextAt = at + OCCASIONAL_INTERVAL;
    nextOccasionalMinute = nextAt <= OCCASIONAL_LAST_MINUTE ? nextAt : null;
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
        guests.push({
          id: nextId++,
          look: Math.floor(rand() * GUEST_LOOK_COUNT),
          gx: DOCK_END.x,
          gy: DOCK_END.y,
          tx: ENTRY_ROUTE[0].x,
          ty: ENTRY_ROUTE[0].y,
          phase: 'walk',
          timer: 0,
          wp: 0,
          born: minute,
        });
        boat.remaining -= 1;
        todayGuests += 1;
        totalGuests += 1;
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
  const serviceMinutes = cafe ? serviceMinutesFor(cafe) : CAFE_SERVICE_MINUTES;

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

  for (const guest of guests) {
    if (guest.phase === 'walk') {
      const { done } = advanceAlongRoute(guest, ENTRY_ROUTE, WALK_TILES_PER_MINUTE);
      if (done) {
        const waiting = queueList();
        if (waiting.length < queueMax) {
          guest.phase = 'queue';
          guest.slot = waiting.length;
          const spot = QUEUE_SLOTS[Math.min(guest.slot, QUEUE_SLOTS.length - 1)];
          guest.tx = spot.x;
          guest.ty = spot.y;
        } else {
          // 대기줄 상한 초과 — 리뷰는 남기지 않고 돌아간다 (GDD §10-G ③)
          guest.phase = 'leave';
          guest.wp = 0;
        }
      }
    } else if (guest.phase === 'queue') {
      const spot = QUEUE_SLOTS[Math.min(guest.slot ?? 0, QUEUE_SLOTS.length - 1)];
      guest.tx = spot.x;
      guest.ty = spot.y;
      const res = moveToward(guest.gx, guest.gy, spot.x, spot.y, WALK_TILES_PER_MINUTE);
      guest.gx = res.x;
      guest.gy = res.y;
    } else if (guest.phase === 'inside') {
      guest.timer -= 1;
      if (guest.timer <= 0 && cafe) {
        /* ④ 이용 완료 — 만족 판정 · 매출 · 리뷰 · 반응 */
        const chance = satisfactionChance(cafe.level, queueList().length);
        const mood = rollMood(rand(), chance);
        const revenue = saleRevenue(cafe.level, mood);
        coinEarned += revenue;
        salesByShop[cafe.id] = (salesByShop[cafe.id] ?? 0) + revenue;

        const lines = REVIEW_LINES[mood];
        const text = lines[Math.floor(rand() * lines.length)];
        const clockMinute = Math.min(1439, minute % 1440);
        const date = { season: state.time.season, day: state.time.day, year: state.time.year, minute: clockMinute };
        const review: ReviewEntry = {
          id: `rev-${nextId++}`,
          shopId: cafe.id,
          mood,
          rating: MOOD_RATING[mood],
          text,
          at: date,
        };
        reviews = [review, ...reviews].slice(0, MAX_REVIEWS);

        const prevShop = shopRatings[cafe.id] ?? state.resources.reputation;
        const newShop = recentAverage(reviews, cafe.id, prevShop);
        const newIsland = recentAverage(reviews, null, islandRep);
        shopRatings = { ...shopRatings, [cafe.id]: newShop };
        islandRep = newIsland;
        repLog = [
          {
            season: date.season,
            day: date.day,
            year: date.year,
            minute: date.minute,
            island: newIsland,
            shopId: cafe.id,
            delta: Math.round((newShop - prevShop) * 100) / 100,
            reason: text,
          },
          ...repLog,
        ].slice(0, MAX_REPUTATION_LOG);

        const windowSpot = WINDOW_SPOT;
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
        guest.mood = mood;
        guest.slot = undefined;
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
          text: `+${revenue}G`,
          born: minute,
          ttl: FX_COIN_TTL,
        });
      } else if (guest.timer <= 0) {
        guest.phase = 'react';
        guest.timer = REACT_MINUTES;
      }
    } else if (guest.phase === 'react') {
      guest.timer -= 1;
      if (guest.timer <= 0) {
        guest.phase = 'leave';
        guest.wp = 0;
      }
    } else {
      // leave — 부두 끝에 닿으면 사라진다
      const { done } = advanceAlongRoute(guest, EXIT_ROUTE, WALK_TILES_PER_MINUTE);
      if (done) goneGuestIds.add(guest.id);
    }
  }
  if (goneGuestIds.size > 0) guests = guests.filter((guest) => !goneGuestIds.has(guest.id));

  /* ⑤ 대기줄 맨 앞 손님 입장 — 처리 슬롯(직원 수)이 비고 창구 앞에 reacting 손님이 없을 때 */
  if (cafe) {
    const front = queueList()[0];
    if (front && insideCount() + reactCount() < slots) {
      const spot = QUEUE_SLOTS[0];
      if (Math.hypot(front.gx - spot.x, front.gy - spot.y) < 0.08) {
        front.phase = 'inside';
        front.timer = serviceMinutes;
        front.slot = undefined;
        front.gx = WINDOW_SPOT.x;
        front.gy = WINDOW_SPOT.y;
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
    nextId === sim.nextId;
  if (quiet) return state;

  let next: IslandState = {
    ...state,
    buildings,
    reviews,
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
    },
  };
  if (coinEarned > 0 || islandRep !== state.resources.reputation) {
    const delta = Math.round((islandRep - state.resources.reputation) * 100) / 100;
    next = applyResourceDelta(next, { coin: coinEarned, reputation: delta });
  }
  return next;
}

/**
 * 게임 분 `fromMinute` → `toMinute` 사이를 1게임분씩 진행한다.
 * `advanceClock` 이 시계를 옮긴 뒤에 부른다 (시각은 이미 toMinute).
 */
export function advanceGuests(state: IslandState, fromMinute: number, toMinute: number): IslandState {
  const start = Math.floor(fromMinute);
  const end = Math.floor(toMinute);
  let next = state;
  for (let minute = start + 1; minute <= end; minute += 1) {
    next = stepMinute(next, minute);
  }
  return next;
}
