/**
 * 봉봉 아일랜드 Phase 9 — 마케팅 4채널 (GDD §9 · §10-G ⑥).
 *
 * 게임 상태를 바꾸지 않는 순수 함수 모음이다. 수치는 GDD §10-G ⑥ 확정값 그대로:
 *  - 전단지/우체통  300G  · 다음 배 인원 +30%                    · 1일 지속 / 쿨다운 1일
 *  - 섬 SNS       1,500G · 유입 +70% (온기가 높으면 최대 +100%)   · 2일 지속 / 쿨다운 3일
 *  - 인플루언서 초청 5,000G · 다음 날 인플루언서 확정 방문          · 쿨다운 7일
 *  - 페스티벌·크루즈 25,000G · 다음 성수기·축제일(21~22일)에 크루즈 1회 추가(60명) · 쿨다운 14일
 *
 * 광고비는 시작할 때 코인에서 차감(`applyResourceDelta`, 0 하한)하고 `todayAdSpend` 에 쌓여
 * 02:00 정산 영수증의 '광고비' 행에 그대로 나온다. 광고·바이럴로 늘어난 배에서 온 손님이
 * 낸 매출은 `todayExtraSales` 에 쌓여 '추가 매출'(ROI) 행이 된다.
 */
import { absoluteDay } from './layout';
import { marketingPerkMultiplier } from './catalog';
import { openShopBuildings, shopNeedsStock } from './catalog';
import { applyResourceDelta } from './resources';
import type { CampaignId, CampaignState, IslandState, MarketingState } from './types';

export interface CampaignSpec {
  id: CampaignId;
  emoji: string;
  /** i18n 키 (한국어 이름) */
  name: string;
  cost: number;
  /** 효과 지속 일수 (0 = 즉시 예약형: 인플루언서 초청·크루즈 제휴) */
  durationDays: number;
  cooldownDays: number;
  tone: 'blue' | 'pink' | 'purple' | 'teal';
}

export const CAMPAIGN_SPEC: Record<CampaignId, CampaignSpec> = {
  flyer: { id: 'flyer', emoji: '📮', name: '전단지 · 우체통 홍보', cost: 300, durationDays: 1, cooldownDays: 1, tone: 'blue' },
  sns: { id: 'sns', emoji: '📱', name: '섬 SNS · 사진 맛집 홍보', cost: 1500, durationDays: 2, cooldownDays: 3, tone: 'pink' },
  influencer: { id: 'influencer', emoji: '📷', name: '인플루언서 초청', cost: 5000, durationDays: 0, cooldownDays: 7, tone: 'purple' },
  cruise: { id: 'cruise', emoji: '🛳️', name: '페스티벌 · 크루즈 제휴', cost: 25000, durationDays: 0, cooldownDays: 14, tone: 'teal' },
};

export const CAMPAIGN_ORDER: CampaignId[] = ['flyer', 'sns', 'influencer', 'cruise'];

/** 전단지 — 다음 배 인원 +30% */
export const FLYER_GUEST_MULT = 1.3;
/** SNS — 유입 +70% · 온기가 높으면 최대 +100% (warmth 0~100 → +0~30%p) */
export const SNS_BASE_MULT = 1.7;
export const SNS_MAX_BONUS = 0.3;
export const SNS_WARMTH_FULL = 100;
/** 크루즈 제휴 — 추가 크루즈 1척 정원 60명 */
export const CRUISE_GUESTS = 60;
/** 크루즈 입항 시각 11:00 (게임 분) */
export const CRUISE_ARRIVAL_MINUTE = 11 * 60;

function emptyCampaign(): CampaignState {
  return { activeUntilDay: null, cooldownUntilDay: 0, startedOnDay: null };
}

export function createInitialMarketing(): MarketingState {
  return {
    flyer: emptyCampaign(),
    sns: emptyCampaign(),
    influencer: emptyCampaign(),
    cruise: emptyCampaign(),
    todayAdSpend: 0,
    todayExtraSales: 0,
    totalAdSpend: 0,
    influencerVisitDay: null,
    cruiseDay: null,
    cruiseDoneDay: null,
  };
}

function campaignOf(marketing: MarketingState, id: CampaignId): CampaignState {
  return marketing[id];
}

export interface CampaignStatus {
  id: CampaignId;
  spec: CampaignSpec;
  /** 지금 효과가 켜져 있는지 (오늘이 지속 기간 안) */
  active: boolean;
  /** 남은 지속 일수 (오늘 포함) */
  activeDaysLeft: number;
  /** 쿨다운 남은 일수 (0 이면 다시 쓸 수 있음) */
  cooldownLeft: number;
  /** 예약된 방문·입항 절대 일차 (있으면) */
  scheduledDay: number | null;
  /** 예약일까지 남은 일수 */
  scheduledDaysLeft: number | null;
  canStart: boolean;
  cost: number;
  /** 왜 못 쓰는지 (canStart 가 false 일 때) */
  blocked: 'coin' | 'cooldown' | 'scheduled' | null;
}

/** 채널 하나의 지금 상태 — 마케팅 시트 · 버튼 활성 상태에 쓴다 */
export function campaignStatus(state: IslandState, id: CampaignId): CampaignStatus {
  const today = absoluteDay(state.time);
  const spec = CAMPAIGN_SPEC[id];
  const c = campaignOf(state.marketing, id);
  const active = c.activeUntilDay !== null && today <= c.activeUntilDay;
  const activeDaysLeft = active && c.activeUntilDay !== null ? c.activeUntilDay - today + 1 : 0;
  const cooldownLeft = Math.max(0, c.cooldownUntilDay - today);
  let scheduledDay: number | null = null;
  if (id === 'influencer') {
    const d = state.marketing.influencerVisitDay;
    if (d !== null && d >= today) scheduledDay = d;
  } else if (id === 'cruise') {
    const d = state.marketing.cruiseDay;
    if (d !== null && d >= today && state.marketing.cruiseDoneDay !== d) scheduledDay = d;
  }
  const scheduledDaysLeft = scheduledDay !== null ? scheduledDay - today : null;
  let blocked: CampaignStatus['blocked'] = null;
  if (active) blocked = 'scheduled';
  else if (scheduledDay !== null) blocked = 'scheduled';
  else if (cooldownLeft > 0) blocked = 'cooldown';
  else if (state.resources.coin < spec.cost) blocked = 'coin';
  return {
    id,
    spec,
    active,
    activeDaysLeft,
    cooldownLeft,
    scheduledDay,
    scheduledDaysLeft,
    canStart: blocked === null,
    cost: spec.cost,
    blocked,
  };
}

/** 다음 축제일(21~22일)의 절대 일차 — 오늘 다음으로 오는 21일 또는 22일 */
export function nextFestivalAbsDay(todayAbs: number): number {
  for (let d = todayAbs + 1; d <= todayAbs + 28; d += 1) {
    const dayOfSeason = (((d % 28) + 28) % 28) + 1;
    if (dayOfSeason === 21 || dayOfSeason === 22) return d;
  }
  return todayAbs + 1;
}

export interface CampaignResult {
  ok: boolean;
  state: IslandState;
  reason?: 'coin' | 'cooldown' | 'scheduled' | 'missing' | 'no-office';
  cost?: number;
  /** 인플루언서 방문 예약 일차 · 크루즈 입항 예약 일차 */
  scheduledDay?: number;
}

/** 마케팅 캠페인 시작 — 코인 차감 · 효과/예약 설정 · 쿨다운 · 오늘 광고비 누적 */
export function startCampaign(state: IslandState, id: CampaignId): CampaignResult {
  const spec = CAMPAIGN_SPEC[id];
  if (!spec) return { ok: false, state, reason: 'missing' };
  // 마케팅은 마케팅 오피스 건물이 있어야 실행할 수 있다
  if (!state.buildings.some((b) => b.kind === 'marketing-office')) {
    return { ok: false, state, reason: 'no-office', cost: spec.cost };
  }
  const status = campaignStatus(state, id);
  if (!status.canStart) {
    const reason = status.blocked === 'coin' ? 'coin' : status.blocked === 'scheduled' ? 'scheduled' : 'cooldown';
    return { ok: false, state, reason, cost: spec.cost };
  }
  const today = absoluteDay(state.time);
  const funded = applyResourceDelta(state, { coin: -spec.cost });
  const nextCampaign: CampaignState = {
    activeUntilDay: spec.durationDays > 0 ? today + spec.durationDays - 1 : null,
    cooldownUntilDay: today + spec.cooldownDays,
    startedOnDay: today,
  };
  const marketing: MarketingState = {
    ...funded.marketing,
    [id]: nextCampaign,
    todayAdSpend: funded.marketing.todayAdSpend + spec.cost,
    totalAdSpend: funded.marketing.totalAdSpend + spec.cost,
  };
  let scheduledDay: number | undefined;
  if (id === 'influencer') {
    scheduledDay = today + 1;
    marketing.influencerVisitDay = scheduledDay;
  } else if (id === 'cruise') {
    scheduledDay = nextFestivalAbsDay(today);
    marketing.cruiseDay = scheduledDay;
    marketing.cruiseDoneDay = null;
  }
  return { ok: true, state: { ...funded, marketing }, cost: spec.cost, scheduledDay };
}

/** 전단지 효과가 오늘 켜져 있는지 — 다음 배 인원 +30% */
export function flyerActive(state: IslandState, today: number): boolean {
  const c = state.marketing.flyer;
  return c.activeUntilDay !== null && today <= c.activeUntilDay;
}

/** SNS 효과가 오늘 켜져 있는지 — 유입 +70%~100% */
export function snsActive(state: IslandState, today: number): boolean {
  const c = state.marketing.sns;
  return c.activeUntilDay !== null && today <= c.activeUntilDay;
}

/** SNS 유입 배율 — 1.7 + 온기 보너스(최대 +0.3 → 2.0) */
export function snsGuestMult(state: IslandState): number {
  const ratio = Math.max(0, Math.min(1, state.resources.warmth / SNS_WARMTH_FULL));
  return SNS_BASE_MULT + SNS_MAX_BONUS * ratio;
}

export interface MarketingInflow {
  /** 관광객 유입에 곱하는 배율 — 전단지 ×1.3 · SNS ×1.7~2.0 */
  mult: number;
  flyer: boolean;
  sns: boolean;
}

/** 지금 켜져 있는 마케팅 채널을 합친 유입 배율 · 광고로 늘어난 손님인지 표시용 */
export function marketingInflow(state: IslandState): MarketingInflow {
  const today = absoluteDay(state.time);
  const flyer = flyerActive(state, today);
  const sns = snsActive(state, today);
  let mult = 1;
  if (flyer) mult *= FLYER_GUEST_MULT;
  if (sns) mult *= snsGuestMult(state);
  // Phase 10 — ⭐5 입소문 체질: 마케팅 효과 +20%/레벨
  if (flyer || sns) mult *= marketingPerkMultiplier(state.meta);
  return { mult, flyer, sns };
}

/** 크루즈가 오늘 입항 예정인지 (하루 한 번 · 11:00) */
export function cruiseDueToday(state: IslandState, today: number): boolean {
  return state.marketing.cruiseDay === today && state.marketing.cruiseDoneDay !== today;
}

/** 마케팅 시트의 준비 경고 — 지금 재고·직원으로 감당할 수 있는지 (GDD §9-3) */
export interface ReadinessWarning {
  stock: number;
  staff: number;
  /** 예상 손님 (오늘 남은 정기·수시 배 × 유입 배율 어림) */
  expectedGuests: number;
  risky: boolean;
}

export function readinessFor(state: IslandState): ReadinessWarning {
  // Phase 10 — 영업 중인 가게 전체(식자재 쓰는 가게)의 재고·직원 합 · 섬 레벨에 따라 늘어나는 교통수단까지 어림
  const shops = openShopBuildings(state);
  let stock = 0;
  for (const b of shops) {
    if (!shopNeedsStock(b.kind)) continue;
    stock += (state.inventory.shops[b.id]?.lots ?? []).reduce((sum, lot) => sum + lot.qty, 0);
  }
  const staff = shops.reduce((sum, b) => sum + state.staff.filter((m) => m.shopId === b.id).length, 0);
  const inflow = marketingInflow(state).mult;
  const regularLeft = Math.max(0, 3 - state.sim.nextRegularIndex);
  let occasionalLeft = 0;
  if (state.sim.nextOccasionalMinute !== null) {
    occasionalLeft = Math.max(0, Math.floor((20 * 60 - state.sim.nextOccasionalMinute) / 90) + 1);
  }
  const level = state.island.level;
  void level;
  const transportGuests = 24 + 18; // 교통수단 레벨 해금 없음
  const expectedGuests = Math.round((regularLeft * 3 + occasionalLeft * 3 + transportGuests) * inflow);
  const risky = expectedGuests > stock || expectedGuests > staff * 12;
  return { stock, staff, expectedGuests, risky };
}
