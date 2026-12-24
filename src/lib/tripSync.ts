/**
 * 여행계획 DB 동기화 (v1.18.62)
 *
 * 화면(TravelPlanView)은 지금처럼 localStorage 를 읽고 쓴다. 이 파일이 그
 * localStorage 모양과 Supabase 정규 표(trips · trip_members · trip_days ·
 * trip_schedule_items · trip_transport · trip_stays · trip_foods · trip_costs ·
 * trip_check_groups · trip_check_items) 사이를 오간다.
 *
 * 원칙
 * - 표가 없거나(SQL 미실행) 네트워크·권한 오류면 로컬 동작을 유지하되,
 *   마지막 오류를 남겨 여행 목록 배너로 보여 준다 (v1.18.67).
 * - 진입 시 서버 우선: 내가 멤버인 여행을 내려받아 localStorage 를 덮는다.
 *   로컬에만 있는 여행은 DB 로 올려 마이그레이션한다.
 * - 변경 시 스냅샷 push: 그 여행의 행들을 upsert 하고, 스냅샷에 없는 행은 지운다.
 * - 가계부(ledgers · ledger_members) 표는 절대 건드리지 않는다.
 * - 노션 샘플 여행(src/data/sampleTrips.ts)은 진입 동기화 때 로그인한 사용자
 *   소유로 한 번 올리고, 이미 DB 에 있으면 원격 값을 우선한다(덮어쓰지 않음).
 *   원격 id 는 `<샘플 id>@<주인 이메일>` 로 나눠 사용자끼리 충돌하지 않는다.
 *   일반 여행도 원격 id 에 주인 이메일을 붙여(`trip-xxx@<이메일>`) 충돌을 피하고,
 *   초대받은 사람 화면에서는 원격 id 를 그대로 로컬 id 로 쓴다.
 */

import { supabase } from './supabase';
import { SAMPLE_TRIPS, sampleTripOf } from '../data/sampleTrips';


/* ------------------------------------------------------- 동기화 오류 표시 */

/** 마지막 동기화 실패 — 여행 목록 상단 배너가 이걸 보여 준다 (스크린샷 제보용) */
export interface TripSyncError {
  table: string;
  op: string;
  code: string;
  message: string;
  details?: string;
  hint?: string;
  at: string;
}

let lastSyncError: TripSyncError | null = null;
let syncErrorSeq = 0;
const syncErrorListeners = new Set<(error: TripSyncError | null) => void>();

export function getTripSyncError(): TripSyncError | null {
  return lastSyncError;
}

export function subscribeTripSyncError(
  listener: (error: TripSyncError | null) => void,
): () => void {
  syncErrorListeners.add(listener);
  return () => syncErrorListeners.delete(listener);
}

function notifySyncError(): void {
  syncErrorListeners.forEach((listener) => listener(lastSyncError));
}

interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

function reportSyncError(table: string, op: string, error: unknown): void {
  const err = (error ?? {}) as PostgrestLikeError;
  lastSyncError = {
    table,
    op,
    code: err.code ?? '',
    message: err.message ?? String(error ?? '알 수 없는 오류'),
    details: err.details || undefined,
    hint: err.hint || undefined,
    at: new Date().toISOString(),
  };
  syncErrorSeq += 1;
  console.warn('[tripSync]', table, op, lastSyncError.code, lastSyncError.message);
  notifySyncError();
}

function clearSyncError(): void {
  if (!lastSyncError) return;
  lastSyncError = null;
  notifySyncError();
}

/* ------------------------------------------------------------------ 모양 */

export interface SyncTrip {
  id: string;
  name: string;
  start: string;
  end: string;
  route: string;
  emoji?: string;
  dateText?: string;
  color?: string;
  /** 사용자가 카드 색상을 직접 골랐는지 (로컬 전용, DB 에는 안 올림) */
  colorChosen?: boolean;
  overview?: string;
  /** 여행 나라 ISO 코드 두 글자 (v2.0.24) — 빈 문자열은 지운 상태 */
  country?: string;
  /**
   * 여행 사진 참조 목록 — 클라우드 경로는 trip_photos 표에서, `local:` 참조는
   * 이 기기 저장분이라 동기화 때 로컬 값을 그대로 이어 붙인다 (v1.19.63)
   */
  photos?: string[];
  /** DB trips.id — 아직 올린 적 없으면 없다 */
  remoteId?: string;
  /** DB trips.owner_email — 초대받은 여행은 초대한 사람 */
  ownerEmail?: string;
}

export interface SyncMate {
  id: string;
  tripId: string;
  email: string;
  displayName: string;
  role: 'owner' | 'editor' | 'viewer';
  invitedBy?: string;
  createdAt: string;
}

export interface SyncTransportCard {
  id: string;
  key: string;
  emoji: string;
  title: string;
  state: string;
  rows: { label: string; lines: string[] }[];
  amount?: number;
  costCategory?: string;
  person?: string;
  when?: string;
  flightType?: 'round' | 'oneway';
  returnMode?: 'same' | 'diff';
  legs?: {
    dir?: string;
    carrier: string;
    route?: string;
    departAt?: string;
    arriveAt?: string;
    memo?: string;
    amount?: number;
    amountNote?: string;
  }[];
  form?: Record<string, string>;
}

export interface SyncStay {
  id: string;
  name: string;
  area: string;
  nights: string;
  dates: string;
  checkIn?: string;
  checkOut?: string;
  memo?: string;
  price: number;
  form?: Record<string, string>;
}

export interface SyncFood {
  id: string;
  date: string;
  name: string;
  category?: string;
  person: string;
  amount: number;
  memo?: string;
  form?: Record<string, string>;
}

export interface SyncCost {
  id: string;
  title: string;
  memo?: string;
  amount: number;
  category: string;
  person: string;
  date: string;
  extra?: boolean;
}

export interface SyncSchedule {
  id?: string;
  day: number;
  time?: string;
  endTime?: string;
  tag: string;
  title: string;
  memo?: string;
}

export interface SyncCheck {
  id: string;
  group: string;
  label: string;
  note?: string;
  done: boolean;
}

/** 한 여행의 로컬 상태 전체 — TravelPlanInner 상태와 같은 모양 */
export interface TripSnapshot {
  mates: SyncMate[];
  extraTransport: SyncTransportCard[];
  transportEdits: Record<string, SyncTransportCard>;
  hiddenTransport: string[];
  deletedTransport: string[];
  extraStays: SyncStay[];
  stayEdits: Record<string, SyncStay>;
  hiddenStays: string[];
  deletedStays: string[];
  extraDays: SyncSchedule[];
  schedEdits: Record<string, SyncSchedule>;
  hiddenSched: string[];
  dayTitles: Record<string, string>;
  extraFoods: SyncFood[];
  foodEdits: Record<string, SyncFood>;
  hiddenFoods: string[];
  extraCosts: SyncCost[];
  extraChecks: SyncCheck[];
  extraGroups: { key: string; emoji: string; title: string }[];
  hiddenChecks: string[];
  hiddenShops: string[];
  checked: Record<string, boolean>;
  shopsDone: Record<string, boolean>;
  orderMap: Record<string, string[]>;
}

const ITALY_ID = 'italy-2025';
const CHILD_TABLES = [
  'trip_days',
  'trip_schedule_items',
  'trip_transport',
  'trip_stays',
  'trip_foods',
  'trip_costs',
  'trip_check_groups',
  'trip_check_items',
] as const;

const DEFAULT_GROUPS = [
  { key: 'book', emoji: '🎟️', title: '예약·티켓' },
  { key: 'money', emoji: '💱', title: '환전·통신' },
  { key: 'pack', emoji: '🧳', title: '준비물' },
  { key: 'last', emoji: '🏁', title: '출발 전 마무리' },
  { key: 'shop', emoji: '🛍️', title: '쇼핑' },
];

/* ------------------------------------------------------- localStorage 읽기 */

function readRaw(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}
function readList<T>(key: string): T[] {
  const parsed = readRaw(key);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}
function readMap<T>(key: string): Record<string, T> {
  const parsed = readRaw(key);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, T>)
    : {};
}
function writeLocal(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 공간이 막힌 브라우저는 이번 화면에서만 유지 */
  }
}

/** 여행별 저장 키 — 이탈리아는 예전 키 그대로, 나머지는 여행 id 를 붙인다 */
function keyOf(tripId: string, base: string): string {
  return tripId === ITALY_ID ? base : `${base}_${tripId}`;
}

export const CHECK_DONE_KEY = 'rb_trip_check_done';
export function checkDoneKeyOf(tripId: string): string {
  return keyOf(tripId, CHECK_DONE_KEY);
}

/** localStorage 에서 한 여행의 스냅샷을 읽는다 (마이그레이션 업로드용) */
export function readLocalSnapshot(trip: SyncTrip, myName: string, myEmail: string): TripSnapshot {
  const k = (base: string) => keyOf(trip.id, base);
  const done = readMap<{ checked?: Record<string, boolean>; shopsDone?: Record<string, boolean> }>(
    checkDoneKeyOf(trip.id),
  ) as { checked?: Record<string, boolean>; shopsDone?: Record<string, boolean> };
  const mates = readList<SyncMate>(`rb_trip_mates_v2_${trip.id}`).filter(
    (mate) => mate && mate.tripId === trip.id,
  );
  return {
    mates: mates.length
      ? mates
      : [
          {
            id: `${trip.id}:owner`,
            tripId: trip.id,
            email: trip.ownerEmail || myEmail,
            displayName: myName || '나',
            role: 'owner',
            createdAt: '',
          },
        ],
    extraTransport: readList(k('rb_trip_transport_add')),
    transportEdits: readMap(k('rb_trip_transport_edit')),
    hiddenTransport: [],
    deletedTransport: [...new Set([...readList<string>(k('rb_trip_transport_deleted')), ...readList<string>(k('rb_trip_transport_hide'))])],
    extraStays: readList(k('rb_trip_stay_add')),
    stayEdits: readMap(k('rb_trip_stay_edit')),
    hiddenStays: [],
    deletedStays: [...new Set([...readList<string>(k('rb_trip_stay_deleted')), ...readList<string>(k('rb_trip_stay_hide'))])],
    extraDays: readList(k('rb_trip_sched_add')),
    schedEdits: readMap(k('rb_trip_sched_edit')),
    hiddenSched: readList(k('rb_trip_sched_hide')),
    dayTitles: readMap(k('rb_trip_day_titles')),
    extraFoods: readList(k('rb_trip_food_add')),
    foodEdits: readMap(k('rb_trip_food_edit')),
    hiddenFoods: readList(k('rb_trip_food_hide')),
    extraCosts: readList(k('rb_trip_cost_add')),
    extraChecks: readList(k('rb_trip_check_add')),
    extraGroups: readList(k('rb_trip_check_groups')),
    hiddenChecks: readList(k('rb_trip_check_hide')),
    hiddenShops: readList(k('rb_trip_shop_hide')),
    checked: done.checked ?? {},
    shopsDone: done.shopsDone ?? {},
    orderMap: readMap(k('rb_trip_order')),
  };
}


/* ------------------------------------------------------------------ 도우미 */

const lower = (text: string) => text.trim().toLowerCase();
const isEmail = (text: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text.trim());

/** trips.country 칸이 아직 없는 DB(SQL 실행 전) 오류인지 (v2.0.24) */
function isMissingCountryColumn(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === 'PGRST204' ||
    e.code === '42703' ||
    /country/.test(String(e.message ?? ''))
  );
}

/** 원격 trips.id — 주인 이메일을 붙여 사용자끼리 충돌하지 않게 한다 */
function remoteIdOf(trip: SyncTrip, myEmail: string): string {
  if (trip.remoteId) return trip.remoteId;
  const owner = lower(trip.ownerEmail || myEmail);
  return owner ? `${trip.id}@${owner}` : trip.id;
}

function sortOf(order: string[] | undefined, key: string, index: number): number {
  const at = order ? order.indexOf(key) : -1;
  return at >= 0 ? at : 1000 + index;
}

/** `MM.DD` 표시 날짜 → ISO 날짜 (연도는 여행 시작 연도, 연말연시 여행은 다음 해로) */
function isoFromShown(shown: string, trip: SyncTrip): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(shown.trim());
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const match = /^(\d{1,2})\.(\d{1,2})$/.exec(shown.trim());
  if (!match) return null;
  const year = Number(trip.start.slice(0, 4));
  const month = Number(match[1]);
  const startMonth = Number(trip.start.slice(5, 7));
  const useYear = month < startMonth && startMonth >= 11 ? year + 1 : year;
  const day = Number(match[2]);
  const date = new Date(Date.UTC(useYear, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${useYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shownFromIso(iso: string | null | undefined): string {
  if (!iso) return '날짜 미정';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[2]}.${match[3]}` : '날짜 미정';
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function transportKindOf(card: { emoji?: string }): 'flight' | 'car' | 'transit' {
  if (['🚘', '🚗'].includes(card.emoji ?? '')) return 'car';
  if (['🚆', '🚊', '🚄', '🚕', '🚌', '🚐', '🅿️'].includes(card.emoji ?? '')) return 'transit';
  return 'flight';
}

/** 체크인·아웃 시간은 `HH:MM` 하나만 DB에 남긴다 (`10:00 이전` 같은 표기 정리, v1.19.11) */
const clockOf = (raw?: string): string => {
  const match = /(\d{1,2}):(\d{2})/.exec(String(raw ?? ''));
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '';
};

const intOf = (value: number | undefined): number =>
  Number.isFinite(value) ? Math.round(value as number) : 0;

const TAGS = ['이동', '관광', '식사', '쇼핑', '기타'];
const STATES = ['예약완료', '예약필요', '미정'];

/* ------------------------------------------------------------- 행 만들기 */

type Row = Record<string, unknown>;

function buildRows(trip: SyncTrip, remoteId: string, snap: TripSnapshot): Record<string, Row[]> {
  const sample = sampleTripOf(trip.id);
  const rid = (localId: string) => `${remoteId}:${localId}`;
  const sampleRid = (key: string) => `${remoteId}:sample:${key}`;

  /* 일차 제목 */
  const dayCount = Math.max(
    1,
    Math.round((Date.parse(trip.end) - Date.parse(trip.start)) / 86400000) + 1,
  );
  const tripDays: Row[] = [];
  for (let day = 1; day <= dayCount; day += 1) {
    const title =
      (snap.dayTitles[String(day)] ?? '').trim() ||
      (sample?.days[day - 1]?.title ?? '');
    if (title) tripDays.push({ trip_id: remoteId, day_no: day, title: title.slice(0, 50) });
  }

  /* 일정 — 샘플(고친 값·숨김 반영) + 직접 추가 */
  const schedule: Row[] = [];
  if (sample) {
    sample.days.forEach((d) => {
      d.items.forEach((orig, index) => {
        const key = `${d.day}-${index}`;
        const edited = snap.schedEdits[key];
        const item = edited ?? { day: d.day, time: orig.time, endTime: orig.endTime, tag: orig.tag, title: orig.title, memo: orig.memo };
        schedule.push({
          id: sampleRid(key),
          trip_id: remoteId,
          day_no: Math.max(1, item.day || d.day),
          start_time: item.time ?? '',
          end_time: item.endTime ?? '',
          tag: TAGS.includes(item.tag) ? item.tag : '기타',
          title: item.title || orig.title,
          memo: item.memo ?? '',
          state: STATES.includes(orig.state) ? orig.state : '미정',
          sort_order: index,
          is_hidden: snap.hiddenSched.includes(key),
        });
      });
    });
  }
  snap.extraDays.forEach((extra, index) => {
    if (!extra.id) return;
    schedule.push({
      id: rid(extra.id),
      trip_id: remoteId,
      day_no: Math.max(1, extra.day || 1),
      start_time: extra.time ?? '',
      end_time: extra.endTime ?? '',
      tag: TAGS.includes(extra.tag) ? extra.tag : '기타',
      title: extra.title || '일정',
      memo: extra.memo ?? '',
      state: '미정',
      sort_order: 1000 + index,
      is_hidden: false,
    });
  });

  /* 경비 — 항공편·렌트카·현지 교통 */
  const transportRow = (
    rowId: string,
    card: SyncTransportCard,
    hidden: boolean,
    orderKey: string,
    index: number,
    deleted = false,
  ): Row => ({
    id: rowId,
    trip_id: remoteId,
    kind: transportKindOf(card),
    title: card.title ?? '',
    state: card.state ?? '',
    amount: intOf(card.amount),
    cost_category: card.costCategory ?? '',
    person: card.person || '공용',
    flight_type: card.flightType === 'round' || card.flightType === 'oneway' ? card.flightType : null,
    return_mode: card.returnMode === 'same' || card.returnMode === 'diff' ? card.returnMode : null,
    legs: card.legs ?? [],
    rows: card.rows ?? [],
    form: {
      ...(card.form ?? {}),
      _sync: { emoji: card.emoji, key: card.key, when: card.when ?? '', state: card.state ?? '', deleted: deleted ? '1' : '' },
    },
    sort_order: sortOf(snap.orderMap[transportKindOf(card)], orderKey, index),
    is_hidden: hidden,
  });
  const transport: Row[] = [];
  if (sample) {
    sample.transport.forEach((sample, index) => {
      const edited = snap.transportEdits[sample.key];
      const legsAmount = (sample.legs ?? []).reduce((sum, leg) => sum + (leg.amount ?? 0), 0);
      const rowAmount = sample.rows
        .filter((row) => row.label === '요금')
        .flatMap((row) => row.lines)
        .reduce(
          (sum, line) =>
            sum + [...line.matchAll(/([0-9][0-9,]*)원/g)].reduce((acc, m) => acc + Number(m[1].replace(/,/g, '')), 0),
          0,
        );
      const card: SyncTransportCard = edited
        ? { ...edited, amount: edited.amount || legsAmount || sample.amount || rowAmount }
        : {
            id: sample.key,
            key: sample.key,
            emoji: sample.emoji,
            title: sample.title,
            state: sample.state,
            rows: sample.rows,
            legs: sample.legs,
            amount: legsAmount || sample.amount || rowAmount,
            person: '공용',
          };
      transport.push(transportRow(sampleRid(sample.key), card, snap.hiddenTransport.includes(sample.key) || snap.deletedTransport.includes(sample.key), sample.key, index, snap.deletedTransport.includes(sample.key)));
    });
  }
  snap.extraTransport.forEach((card, index) => {
    if (card.id) transport.push(transportRow(rid(card.id), card, false, card.key || card.id, index));
  });

  /* 경비 — 숙소 */
  const stayRow = (rowId: string, stay: SyncStay, hidden: boolean, orderKey: string, index: number, deleted = false): Row => {
    const startDate =
      (stay.form?.startDate && /^\d{4}-\d{2}-\d{2}/.test(stay.form.startDate)
        ? stay.form.startDate.slice(0, 10)
        : null) ?? isoFromShown((stay.dates ?? '').split('~')[0] ?? '', trip);
    const nights = Number((stay.nights ?? '').replace(/\D/g, '')) || 0;
    return {
      id: rowId,
      trip_id: remoteId,
      name: stay.name || '숙소',
      area: stay.area ?? '',
      check_in_date: startDate,
      check_out_date: startDate && nights > 0 ? addDays(startDate, nights) : startDate,
      check_in_time: clockOf(stay.checkIn),
      check_out_time: clockOf(stay.checkOut),
      memo: stay.memo ?? '',
      price: intOf(stay.price),
      person: '공용',
      form: { ...(stay.form ?? {}), _sync: { nights: stay.nights ?? '', dates: stay.dates ?? '', deleted: deleted ? '1' : '' } },
      sort_order: sortOf(snap.orderMap.stay, orderKey, index),
      is_hidden: hidden,
    };
  };
  const stays: Row[] = [];
  if (sample) {
    sample.stays.forEach((sample, index) => {
      const key = `stay-${index}`;
      const stay = snap.stayEdits[key] ?? { id: key, ...sample };
      stays.push(stayRow(sampleRid(key), stay, snap.hiddenStays.includes(key) || snap.deletedStays.includes(key), key, index, snap.deletedStays.includes(key)));
    });
  }
  snap.extraStays.forEach((stay, index) => {
    if (stay.id) stays.push(stayRow(rid(stay.id), stay, false, stay.id, index));
  });

  /* 일비 — 샘플(노션 환전·충전·슈퍼썸머 카드, 고친 값·숨김 반영) + 직접 추가.
     trip_foods 에 is_hidden 칸이 없어 숨김은 form._sync.hidden 으로 남긴다. */
  const foodRow = (rowId: string, food: SyncFood, hidden: boolean, index: number): Row => ({
    id: rowId,
    trip_id: remoteId,
    spent_on:
      (food.form?.date && /^\d{4}-\d{2}-\d{2}/.test(food.form.date) ? food.form.date.slice(0, 10) : null) ??
      isoFromShown(food.date, trip) ??
      trip.start,
    name: food.name || '일비',
    category: food.category || '식비',
    person: food.person || '공용',
    amount: intOf(food.amount),
    memo: food.memo ?? '',
    form: { ...(food.form ?? {}), _sync: { date: food.date, hidden: hidden ? '1' : '' } },
    sort_order: sortOf(snap.orderMap.food, food.id, index),
  });
  const foods: Row[] = [];
  if (sample) {
    sample.dailyItems.forEach((item, index) => {
      const food: SyncFood = snap.foodEdits[item.id] ?? {
        id: item.id,
        date: item.date,
        name: item.name,
        category: item.category,
        person: item.person,
        amount: item.amount,
        memo: item.memo,
        form: { date: item.isoDate },
      };
      foods.push(foodRow(sampleRid(`food-${item.id}`), food, snap.hiddenFoods.includes(item.id), index));
    });
  }
  snap.extraFoods
    .filter((food) => food.id)
    .forEach((food, index) => foods.push(foodRow(rid(food.id), food, false, 100 + index)));
  /* 샘플 경비(노션 지출내역)는 trip_costs 행으로 올리지 않는다 (v1.19.110).
     경비 탭 카드와 짝지어진 항목은 카드 행(trip_transport·trip_stays)으로 이미
     올라가고, 짝지어지지 않은 항목은 정산에만 남는 연동 안 된 데이터라 지운다.
     예전에 올라간 sample:cost- 행은 push 때 deleteStale 로 지워진다. */
  /* 일비와 같은 항목이 경비 목록에도 있으면 올리지 않는다. 분류·결제자가 복사본 쪽에서
     다르게 남아 있어도 잡히게 제목·금액만으로 판정하고, 고친 샘플 일비도 포함한다 (v1.19.108) */
  const foodLikes = [
    ...snap.extraFoods,
    ...Object.values(snap.foodEdits),
    ...(sample?.dailyItems ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      person: item.person,
      amount: item.amount,
    })),
  ];
  const costs: Row[] = snap.extraCosts
    .filter(
      (cost) =>
        cost.id &&
        !foodLikes.some(
          (food) =>
            cost.id === food.id ||
            ((cost.title || '').trim().replace(/\s+/g, ' ') ===
              food.name.trim().replace(/\s+/g, ' ') &&
              intOf(cost.amount) === intOf(food.amount)),
        ),
    )
    .map((cost) => ({
      id: rid(cost.id),
      trip_id: remoteId,
      title: cost.title || '여행 경비',
      memo: cost.memo ?? '',
      amount: intOf(cost.amount),
      category: cost.category || '기타',
      person: cost.person || '공용',
      spent_on: isoFromShown(cost.date, trip),
    }));

  /* 체크 분류 · 항목 */
  const builtinGroups = sample
    ? [...sample.checks.map((g) => ({ key: g.key, emoji: g.emoji, title: g.title })), { key: 'shop', emoji: '🛍️', title: '쇼핑' }]
    : DEFAULT_GROUPS;
  const groupMap = new Map<string, { key: string; emoji: string; title: string }>();
  [...builtinGroups, ...snap.extraGroups].forEach((group) => {
    if (group.key && !groupMap.has(group.key)) groupMap.set(group.key, group);
  });
  snap.extraChecks.forEach((item) => {
    if (item.group && !groupMap.has(item.group)) {
      groupMap.set(item.group, { key: item.group, emoji: '📌', title: item.group });
    }
  });
  const groups: Row[] = [...groupMap.values()].map((group, index) => ({
    trip_id: remoteId,
    group_key: group.key,
    title: group.title,
    emoji: group.emoji ?? '',
    sort_order: sortOf(snap.orderMap['check-groups'], group.key, index),
  }));

  const checkItems: Row[] = [];
  if (sample) {
    sample.checks.forEach((group) => {
      group.items.forEach((item, index) => {
        checkItems.push({
          id: sampleRid(item.id),
          trip_id: remoteId,
          group_key: group.key,
          label: item.label,
          note: item.note ?? '',
          done: snap.checked[item.id] ?? item.done,
          sort_order: sortOf(snap.orderMap[`check-${group.key}`], item.id, index),
          is_hidden: snap.hiddenChecks.includes(item.id),
        });
      });
    });
    sample.shops.forEach((item, index) => {
      checkItems.push({
        id: sampleRid(item.id),
        trip_id: remoteId,
        group_key: 'shop',
        label: item.label,
        note: '',
        done: Boolean(snap.shopsDone[item.id]),
        sort_order: sortOf(snap.orderMap['check-shop'], item.id, index),
        is_hidden: snap.hiddenShops.includes(item.id),
      });
    });
  }
  snap.extraChecks.forEach((item, index) => {
    if (!item.id || !item.group) return;
    const orderKey = item.group === 'shop' ? 'check-shop' : `check-${item.group}`;
    checkItems.push({
      id: rid(item.id),
      trip_id: remoteId,
      group_key: item.group,
      label: item.label || '항목',
      note: item.note ?? '',
      done: Boolean(item.done),
      sort_order: sortOf(snap.orderMap[orderKey], item.id, index),
      is_hidden: false,
    });
  });

  return {
    trip_days: tripDays,
    trip_schedule_items: schedule,
    trip_transport: transport,
    trip_stays: stays,
    trip_foods: foods,
    trip_costs: costs,
    trip_check_groups: groups,
    trip_check_items: checkItems,
  };
}

/* ------------------------------------------------------------------- push */

async function upsertRows(table: string, rows: Row[], onConflict: string): Promise<boolean> {
  if (rows.length === 0) return true;
  /* 같은 충돌 키가 한 배치에 두 번 있으면 Postgres 가 통째로 거부한다
     (ON CONFLICT DO UPDATE cannot affect row a second time) — 뒤엣것만 남긴다 */
  const cols = onConflict.split(',');
  const deduped = [
    ...new Map(rows.map((row) => [cols.map((col) => String(row[col] ?? '')).join('\u0000'), row])).values(),
  ];
  const { error } = await supabase.from(table).upsert(deduped, { onConflict });
  if (error) reportSyncError(table, 'upsert', error);
  return !error;
}

/** 스냅샷에 없는 행 지우기 — 삭제 실패는 조용히 넘긴다(다음 push 에서 다시 시도) */
async function deleteStale(
  table: string,
  remoteId: string,
  keepIds: Set<string>,
  idColumn = 'id',
): Promise<void> {
  const { data, error } = await supabase.from(table).select(idColumn).eq('trip_id', remoteId);
  if (error || !Array.isArray(data)) {
    if (error) reportSyncError(table, 'select(정리)', error);
    return;
  }
  const stale = (data as unknown as Record<string, unknown>[])
    .map((row) => String(row[idColumn] ?? ''))
    .filter((id) => id && !keepIds.has(id));
  for (const id of stale) {
    const { error: deleteError } = await supabase
      .from(table)
      .delete()
      .eq('trip_id', remoteId)
      .eq(idColumn, id);
    if (deleteError) reportSyncError(table, 'delete(정리)', deleteError);
  }
}

function myRoleOf(snap: TripSnapshot, myEmail: string): string | null {
  const mine = snap.mates.find((mate) => lower(mate.email) === lower(myEmail));
  return mine?.role ?? null;
}

/**
 * 한 여행 스냅샷을 DB 에 올린다. 성공하면 원격 id, 실패(표 없음·권한·viewer)면 null.
 * viewer 는 쓰지 않는다. 주인 이메일은 바꾸지 않는다.
 */
export async function pushTripSnapshot(
  trip: SyncTrip,
  snap: TripSnapshot,
  myEmail: string,
  myName: string,
): Promise<string | null> {
  if (!isEmail(myEmail)) {
    reportSyncError('trips', 'push', { message: '로그인 이메일이 없어 동기화할 수 없어요' });
    return null;
  }
  if (myRoleOf(snap, myEmail) === 'viewer') return null;
  const seqAtStart = syncErrorSeq;
  /* 아직 DB 에 없는 여행은 trips_insert 정책(owner_email = 로그인 이메일) 때문에
     주인이 나여야 한다. 로컬에 남은 ownerEmail 이 다른 사람이면 첫 업로드가
     RLS 에 막히므로, 원격 id 가 없을 때는 나를 주인으로 올린다. */
  /* 샘플 여행은 내 소유 행(<id>@내 이메일)으로 올린다 — 다른 이메일이 주인으로
     남은 로컬 값이 있으면 trips_insert 정책에 막힌다. 단 초대받은 샘플
     (원격 id 주인이 다른 사람)은 그 행을 그대로 쓴다. */
  const sample = sampleTripOf(trip.id);
  const invitedSample = Boolean(
    sample && trip.remoteId && trip.remoteId !== `${sample.trip.id}@${lower(myEmail)}`,
  );
  const ownerEmail =
    sample && !invitedSample
      ? lower(myEmail)
      : trip.remoteId
        ? lower(trip.ownerEmail || snap.mates.find((m) => m.role === 'owner')?.email || myEmail)
        : lower(myEmail);
  const remoteId =
    sample && !invitedSample
      ? `${sample.trip.id}@${ownerEmail}`
      : remoteIdOf({ ...trip, ownerEmail }, myEmail);
  /* 샘플 카드 색상 — 직접 고른 색이 없으면 목록 순서대로 지정된 색을 쓴다 */
  const pushColor =
    sample && !trip.colorChosen && (!trip.color || trip.color === 'orange')
      ? sample.trip.color
      : trip.color;
  try {
    /* 내 샘플 행(<id>@내 이메일)이 DB 에 있는데 owner_email 이 다른 값이면
       upsert 의 update 경로가 RLS(can_edit_trip)에 막혀 42501 이 난다.
       앱 권한으로는 주인 값을 고칠 수 없으니(SQL 필요) 조용히 건너뛴다. */
    if (sample && !invitedSample) {
      const { data: existing } = await supabase
        .from('trips')
        .select('id,owner_email')
        .eq('id', remoteId)
        .maybeSingle();
      if (existing && lower(String(existing.owner_email ?? '')) !== ownerEmail) return null;
    }
    const tripRow = {
      id: remoteId,
      owner_email: ownerEmail,
      name: trip.name,
      start_date: trip.start,
      end_date: trip.end,
      route: trip.route ?? '',
      color: ['orange', 'teal', 'blue', 'purple', 'pink', 'green', 'navy', 'brown'].includes(
        pushColor ?? '',
      )
        ? pushColor
        : 'orange',
      emoji: trip.emoji ?? '',
      overview: (trip.overview ?? '').slice(0, 500),
      /* 샘플 여행은 지정 나라를, 직접 지운 상태('')는 그대로 올린다 */
      country: trip.country ?? sample?.trip.country ?? '',
      is_sample: Boolean(sample),
    };
    let { error: tripError } = await supabase
      .from('trips')
      .upsert(tripRow, { onConflict: 'id' });
    if (tripError && isMissingCountryColumn(tripError)) {
      /* country 칸이 아직 없으면(SQL 실행 전) 나라만 빼고 다시 올린다 —
         나라는 기기에 남아 있고 SQL 실행 후 다음 동기화 때 올라간다 */
      const { country: _country, ...withoutCountry } = tripRow;
      ({ error: tripError } = await supabase
        .from('trips')
        .upsert(withoutCountry, { onConflict: 'id' }));
    }
    if (tripError) {
      /* 보이지 않는 내 샘플 행(owner_email 불일치)과의 충돌은 위 사전 확인으로
         못 잡는다. 오류 배너를 계속 띄우지 않고 조용히 건너뛴다.
         근본 해결은 supabase/fix_sample_trip_owners.sql 실행. */
      const code = String((tripError as { code?: string }).code ?? '');
      if (sample && !invitedSample && code === '42501') return null;
      reportSyncError('trips', 'upsert', { ...tripError, details: `id=${remoteId} owner=${ownerEmail} me=${lower(myEmail)}` });
      return null;
    }

    /* 함께 보는 사람 — 이메일 있는 사람만, 주인 행은 항상 포함 */
    const mates = snap.mates.filter((mate) => isEmail(mate.email));
    if (!mates.some((mate) => lower(mate.email) === ownerEmail)) {
      mates.unshift({
        id: `${trip.id}:owner`,
        tripId: trip.id,
        email: ownerEmail,
        displayName: ownerEmail === lower(myEmail) ? myName || '나' : ownerEmail,
        role: 'owner',
        createdAt: '',
      });
    }
    const memberRows = mates.map((mate) => ({
      trip_id: remoteId,
      email: lower(mate.email),
      display_name: mate.displayName || mate.email,
      role: ['owner', 'editor', 'viewer'].includes(mate.role) ? mate.role : 'editor',
      invited_by: mate.invitedBy && isEmail(mate.invitedBy) ? lower(mate.invitedBy) : lower(myEmail),
    }));
    /* 멤버 행은 바뀐 것만 올린다 — RLS 가 주인 행 수정·남의 행 수정을 막아서
       전체 upsert 하면 편집자 push 가 통째로 실패한다 */
    const { data: existingMembers, error: memberError } = await supabase
      .from('trip_members')
      .select('email,display_name,role,invited_by')
      .eq('trip_id', remoteId);
    if (memberError || !Array.isArray(existingMembers)) {
      if (memberError) reportSyncError('trip_members', 'select', memberError);
      return null;
    }
    const existingByEmail = new Map(
      (existingMembers as RemoteMemberRow[]).map((row) => [lower(row.email), row]),
    );
    const iAmOwner = ownerEmail === lower(myEmail);
    for (const row of memberRows) {
      const existing = existingByEmail.get(row.email);
      if (
        existing &&
        existing.display_name === row.display_name &&
        existing.role === row.role
      ) {
        continue;
      }
      if (existing && !iAmOwner && lower(existing.invited_by ?? '') !== lower(myEmail)) continue;
      if (existing && existing.role === 'owner') continue;
      const { error: mateError } = await supabase
        .from('trip_members')
        .upsert(row, { onConflict: 'trip_id,email' });
      if (mateError) {
        reportSyncError('trip_members', 'upsert', mateError);
        return null;
      }
    }
    await deleteStale('trip_members', remoteId, new Set(memberRows.map((row) => row.email)), 'email');

    const rowsByTable = buildRows(trip, remoteId, snap);
    /* 분류가 먼저 있어야 체크 항목 FK 가 통과한다 */
    const order = [
      'trip_days', 'trip_schedule_items', 'trip_transport', 'trip_stays',
      'trip_foods', 'trip_costs', 'trip_check_groups', 'trip_check_items',
    ];
    for (const table of order) {
      const rows = rowsByTable[table];
      const conflict = table === 'trip_days' ? 'trip_id,day_no' : table === 'trip_check_groups' ? 'trip_id,group_key' : 'id';
      if (!(await upsertRows(table, rows, conflict))) return null;
      const keep = new Set(
        rows.map((row) =>
          table === 'trip_days'
            ? String(row.day_no)
            : table === 'trip_check_groups'
              ? String(row.group_key)
              : String(row.id),
        ),
      );
      const idColumn = table === 'trip_days' ? 'day_no' : table === 'trip_check_groups' ? 'group_key' : 'id';
      await deleteStale(table, remoteId, keep, idColumn);
    }
    if (syncErrorSeq === seqAtStart) clearSyncError();
    return remoteId;
  } catch (error) {
    reportSyncError('trips', 'push', error);
    return null;
  }
}

/**
 * 사진 업로드 전에 여행 행(trips)만 DB 에 있는지 보장한다.
 *
 * 사진 행(trip_photos)은 trips 행을 가리키므로 그 행만 있으면 올릴 수 있는데,
 * 예전에는 전체 스냅샷 push(pushTripFromLocal)가 성공해야만 업로드를 시도했다.
 * 일정·경비 등 자식 표 하나라도 실패하면 사진까지 기기 저장으로 물러났다.
 * 여기서는 여행 행과 내 멤버 행만 확인·생성하고, 자식 표는 건드리지 않는다.
 * 행이 이미 있으면(초대받은 여행 포함) 그대로 쓰고, 사진 권한 판정은
 * trip_photos 정책(can_edit_trip)에 맡긴다.
 */
export async function ensureTripRowForPhoto(
  trip: SyncTrip,
  myEmail: string,
  myName: string,
): Promise<string | null> {
  if (!isEmail(myEmail)) return null;
  const me = lower(myEmail);
  const sample = sampleTripOf(trip.id);
  const invitedSample = Boolean(
    sample && trip.remoteId && trip.remoteId !== `${sample.trip.id}@${me}`,
  );
  const remoteId =
    sample && !invitedSample
      ? `${sample.trip.id}@${me}`
      : remoteIdOf(trip, myEmail);
  try {
    const { data: existing, error: selectError } = await supabase
      .from('trips')
      .select('id,owner_email')
      .eq('id', remoteId)
      .maybeSingle();
    if (selectError) return trip.remoteId ?? null;
    if (existing) {
      const owner = lower(String(existing.owner_email ?? ''));
      /* 내 샘플 행(<id>@내 이메일)인데 주인 값이 다른 사람으로 남은 경우 —
         전체 push 는 이 행을 건너뛰어 사진이 영영 기기에만 남았다.
         내 멤버 행(editor)을 넣어 can_edit_trip 을 통과하게 복구한다.
         (trip_members_insert 정책이 invited_by = 본인인 행을 허용한다) */
      if (sample && !invitedSample && owner !== me) {
        await supabase.from('trip_members').upsert(
          {
            trip_id: remoteId,
            email: me,
            display_name: myName || me,
            role: 'editor',
            invited_by: me,
          },
          { onConflict: 'trip_id,email' },
        );
      }
      return remoteId;
    }
    /* 행이 없으면 만든다. 초대받은 여행(owner 가 다른 사람)의 행이 안 보이는
       경우(권한 없음)에는 insert 정책(owner = 로그인 이메일)에 막혀 null 이 된다. */
    const ownerEmail = invitedSample
      ? lower(trip.ownerEmail || '')
      : trip.remoteId && trip.ownerEmail && lower(trip.ownerEmail) !== me
        ? lower(trip.ownerEmail)
        : me;
    if (ownerEmail !== me) return null;
    const insertRow = {
      id: remoteId,
      owner_email: me,
      name: trip.name,
      start_date: trip.start,
      end_date: trip.end,
      route: trip.route ?? '',
      color: ['orange', 'teal', 'blue', 'purple', 'pink', 'green', 'navy', 'brown'].includes(
        trip.color ?? '',
      )
        ? trip.color
        : 'orange',
      emoji: trip.emoji ?? '',
      overview: (trip.overview ?? '').slice(0, 500),
      country: trip.country ?? sample?.trip.country ?? '',
      is_sample: Boolean(sample),
    };
    let { error: insertError } = await supabase.from('trips').insert(insertRow);
    if (insertError && isMissingCountryColumn(insertError)) {
      const { country: _country, ...withoutCountry } = insertRow;
      ({ error: insertError } = await supabase.from('trips').insert(withoutCountry));
    }
    if (insertError) {
      /* 동시에 다른 경로가 먼저 만들었으면 그 행을 쓴다 */
      const { data: raced } = await supabase
        .from('trips')
        .select('id')
        .eq('id', remoteId)
        .maybeSingle();
      return raced ? remoteId : null;
    }
    await supabase.from('trip_members').upsert(
      {
        trip_id: remoteId,
        email: me,
        display_name: myName || me,
        role: 'owner',
        invited_by: me,
      },
      { onConflict: 'trip_id,email' },
    );
    return remoteId;
  } catch {
    return trip.remoteId ?? null;
  }
}

/** localStorage 스냅샷으로 올리기 (여행 추가·수정 직후) */
export async function pushTripFromLocal(
  trip: SyncTrip,
  myEmail: string,
  myName: string,
): Promise<string | null> {
  return pushTripSnapshot(trip, readLocalSnapshot(trip, myName, myEmail), myEmail, myName);
}

/**
 * 여행 나가기 — 본인 멤버 행을 지운다. 주인이 나가면 남은 멤버에게 주인 자리를
 * 넘기고, 아무도 없으면 여행 자체를 지운다(하위 표는 cascade).
 */
export async function leaveTripRemote(trip: SyncTrip, myEmail: string): Promise<void> {
  if (!isEmail(myEmail)) {
    reportSyncError('trip_members', '나가기', { message: '로그인 이메일이 없어 동기화할 수 없어요' });
    return;
  }
  const remoteId = remoteIdOf(trip, myEmail);
  try {
    const { data: members, error } = await supabase
      .from('trip_members')
      .select('email,role')
      .eq('trip_id', remoteId);
    if (error || !Array.isArray(members)) {
      if (error) reportSyncError('trip_members', 'select(나가기)', error);
      return;
    }
    const others = (members as { email: string; role: string }[]).filter(
      (member) => lower(member.email) !== lower(myEmail),
    );
    const iAmOwner =
      lower(trip.ownerEmail || '') === lower(myEmail) ||
      (members as { email: string; role: string }[]).some(
        (member) => lower(member.email) === lower(myEmail) && member.role === 'owner',
      );
    if (iAmOwner && others.length === 0) {
      const { error: deleteError } = await supabase.from('trips').delete().eq('id', remoteId);
      if (deleteError) reportSyncError('trips', 'delete(나가기)', deleteError);
      return;
    }
    if (iAmOwner && others.length > 0) {
      const next = others.find((member) => member.role === 'editor') ?? others[0];
      const { error: ownerError } = await supabase
        .from('trips')
        .update({ owner_email: lower(next.email) })
        .eq('id', remoteId);
      if (ownerError) reportSyncError('trips', 'update(주인 넘기기)', ownerError);
      const { error: roleError } = await supabase
        .from('trip_members')
        .update({ role: 'owner' })
        .eq('trip_id', remoteId)
        .eq('email', lower(next.email));
      if (roleError) reportSyncError('trip_members', 'update(주인 넘기기)', roleError);
    }
    const { error: leaveError } = await supabase
      .from('trip_members')
      .delete()
      .eq('trip_id', remoteId)
      .eq('email', lower(myEmail));
    if (leaveError) reportSyncError('trip_members', 'delete(나가기)', leaveError);
  } catch (error) {
    reportSyncError('trip_members', '나가기', error);
  }
}

/* ------------------------------------------------------------------- pull */

interface RemoteTripRow {
  id: string;
  owner_email: string;
  name: string;
  start_date: string;
  end_date: string;
  route: string;
  color: string;
  emoji: string;
  overview: string;
  /** country 칸이 아직 없는 DB(SQL 실행 전)면 undefined */
  country?: string;
  is_sample: boolean;
}
interface RemoteMemberRow {
  trip_id: string;
  email: string;
  display_name: string;
  role: 'owner' | 'editor' | 'viewer';
  invited_by: string | null;
  created_at: string;
}

function syncMeta(form: unknown): Record<string, string> {
  if (form && typeof form === 'object') {
    const meta = (form as Record<string, unknown>)._sync;
    if (meta && typeof meta === 'object') return meta as Record<string, string>;
  }
  return {};
}
function formOf(form: unknown): Record<string, string> {
  if (!form || typeof form !== 'object') return {};
  const out: Record<string, string> = {};
  Object.entries(form as Record<string, unknown>).forEach(([key, value]) => {
    if (key !== '_sync' && typeof value === 'string') out[key] = value;
  });
  return out;
}

/** 내려받은 행들을 그 여행의 localStorage 키에 쓴다 (서버 우선) */
function writeSnapshotLocal(
  trip: SyncTrip,
  remoteId: string,
  members: RemoteMemberRow[],
  children: Record<string, Row[]>,
): void {
  const sample = sampleTripOf(trip.id);
  const k = (base: string) => keyOf(trip.id, base);
  const strip = (rowId: string) => rowId.slice(remoteId.length + 1);
  const bySort = (rows: Row[]) =>
    [...rows].sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));

  const mates: SyncMate[] = members.map((member) => ({
    id: `${trip.id}:${lower(member.email)}`,
    tripId: trip.id,
    email: lower(member.email),
    displayName: member.display_name || member.email,
    role: member.role,
    invitedBy: member.invited_by ?? undefined,
    createdAt: member.created_at ?? '',
  }));
  writeLocal(`rb_trip_mates_v2_${trip.id}`, mates);

  /* 일차 제목 — 샘플 제목과 같은 값은 직접 고친 값으로 남기지 않는다 */
  const dayTitles: Record<string, string> = {};
  (children.trip_days ?? []).forEach((row) => {
    const day = Number(row.day_no);
    const title = String(row.title ?? '').trim();
    if (!title) return;
    if (sample && sample.days[day - 1]?.title === title) return;
    /* 옛 10자 제한으로 잘려 올라간 샘플 제목은 직접 고친 값으로 보지 않는다
       — 샘플 전체 제목이 표시되고 다음 push 때 DB 도 복원된다 */
    const sampleTitle = sample?.days[day - 1]?.title ?? '';
    if (sampleTitle.length > 10 && title === sampleTitle.slice(0, 10).trim()) return;
    dayTitles[String(day)] = title;
  });
  writeLocal(k('rb_trip_day_titles'), dayTitles);

  /* 일정 */
  const extraDays: SyncSchedule[] = [];
  const schedEdits: Record<string, SyncSchedule> = {};
  const hiddenSched: string[] = [];
  bySort(children.trip_schedule_items ?? []).forEach((row) => {
    const localId = strip(String(row.id));
    const values: SyncSchedule = {
      day: Number(row.day_no) || 1,
      time: String(row.start_time ?? '') || undefined,
      endTime: String(row.end_time ?? '') || undefined,
      tag: String(row.tag ?? '기타'),
      title: String(row.title ?? ''),
      memo: String(row.memo ?? '') || undefined,
    };
    if (localId.startsWith('sample:')) {
      const key = localId.slice('sample:'.length);
      /* 샘플 원본과 같은 행은 고친 값으로 남기지 않는다 — 앱 업데이트로 샘플이
         바로잡히면 옛 DB 행이 그 값을 덮지 않게 (v1.19.11) */
      const [dayNo, itemIndex] = key.split('-').map(Number);
      const orig = sample?.days.find((d) => d.day === dayNo)?.items[itemIndex];
      const sameAsSample =
        orig &&
        values.day === dayNo &&
        (values.time ?? '') === (orig.time ?? '') &&
        (values.endTime ?? '') === (orig.endTime ?? '') &&
        values.tag === orig.tag &&
        values.title === orig.title &&
        (values.memo ?? '') === (orig.memo ?? '');
      if (!sameAsSample) schedEdits[key] = values;
      if (row.is_hidden) hiddenSched.push(key);
    } else {
      extraDays.push({ id: localId, ...values });
    }
  });
  writeLocal(k('rb_trip_sched_add'), extraDays);
  writeLocal(k('rb_trip_sched_edit'), schedEdits);
  writeLocal(k('rb_trip_sched_hide'), hiddenSched);

  /* 경비 — 교통 카드 */
  const extraTransport: SyncTransportCard[] = [];
  const transportEdits: Record<string, SyncTransportCard> = {};
  const hiddenTransport: string[] = [];
  const deletedTransport: string[] = [];
  const orderMap: Record<string, string[]> = {};
  bySort(children.trip_transport ?? []).forEach((row) => {
    const localId = strip(String(row.id));
    const meta = syncMeta(row.form);
    const sampleKey = localId.startsWith('sample:') ? localId.slice('sample:'.length) : null;
    const card: SyncTransportCard = {
      id: sampleKey ?? localId,
      key: meta.key || sampleKey || localId,
      emoji: meta.emoji || (row.kind === 'car' ? '🚘' : row.kind === 'transit' ? '🚆' : '✈️'),
      title: String(row.title ?? ''),
      state: String(row.state ?? meta.state ?? ''),
      rows: Array.isArray(row.rows) ? (row.rows as SyncTransportCard['rows']) : [],
      amount: Number(row.amount ?? 0),
      costCategory: String(row.cost_category ?? '') || undefined,
      person: String(row.person ?? '공용'),
      when: meta.when || undefined,
      flightType: (row.flight_type as SyncTransportCard['flightType']) ?? undefined,
      returnMode: (row.return_mode as SyncTransportCard['returnMode']) ?? undefined,
      legs: Array.isArray(row.legs) ? (row.legs as SyncTransportCard['legs']) : undefined,
      form: formOf(row.form),
    };
    const kind = String(row.kind ?? 'flight');
    (orderMap[kind] ??= []).push(card.key);
    if (sampleKey) {
      /* 수정 폼을 거치지 않은 샘플 행(form 이 비어 있음)은 고친 값으로 남기지 않는다.
         그래야 앱 업데이트로 바로잡은 샘플 데이터가 옛 DB 행에 덮이지 않고,
         다음 push 때 DB 행도 새 샘플 값으로 맞춰진다 (v1.19.11) */
      if (Object.keys(card.form ?? {}).length > 0) transportEdits[sampleKey] = card;
      if (meta.deleted === '1' || row.is_hidden) deletedTransport.push(sampleKey);
    } else {
      extraTransport.push(card);
    }
  });
  writeLocal(k('rb_trip_transport_add'), extraTransport);
  writeLocal(k('rb_trip_transport_edit'), transportEdits);
  writeLocal(k('rb_trip_transport_hide'), hiddenTransport);
  writeLocal(k('rb_trip_transport_deleted'), deletedTransport);

  /* 경비 — 숙소 */
  const extraStays: SyncStay[] = [];
  const stayEdits: Record<string, SyncStay> = {};
  const hiddenStays: string[] = [];
  const deletedStays: string[] = [];
  bySort(children.trip_stays ?? []).forEach((row) => {
    const localId = strip(String(row.id));
    const meta = syncMeta(row.form);
    const sampleKey = localId.startsWith('sample:') ? localId.slice('sample:'.length) : null;
    const stay: SyncStay = {
      id: sampleKey ?? localId,
      name: String(row.name ?? ''),
      area: String(row.area ?? ''),
      nights: meta.nights ?? '',
      dates: meta.dates ?? '',
      checkIn: String(row.check_in_time ?? '') || undefined,
      checkOut: String(row.check_out_time ?? '') || undefined,
      memo: String(row.memo ?? '') || undefined,
      price: Number(row.price ?? 0),
      form: formOf(row.form),
    };
    (orderMap.stay ??= []).push(stay.id);
    if (sampleKey) {
      if (Object.keys(stay.form ?? {}).length > 0) stayEdits[sampleKey] = stay;
      if (meta.deleted === '1' || row.is_hidden) deletedStays.push(sampleKey);
    } else {
      extraStays.push(stay);
    }
  });
  writeLocal(k('rb_trip_stay_add'), extraStays);
  writeLocal(k('rb_trip_stay_edit'), stayEdits);
  writeLocal(k('rb_trip_stay_hide'), hiddenStays);
  writeLocal(k('rb_trip_stay_deleted'), deletedStays);

  /* 일비 — 샘플 행(sample:food-)은 고친 값·숨김으로, 나머지는 직접 추가분으로 */
  const extraFoods: SyncFood[] = [];
  const foodEdits: Record<string, SyncFood> = {};
  const hiddenFoods: string[] = [];
  bySort(children.trip_foods ?? []).forEach((row) => {
    const meta = syncMeta(row.form);
    const localId = strip(String(row.id));
    const sampleKey = localId.startsWith('sample:food-') ? localId.slice('sample:food-'.length) : null;
    const food: SyncFood = {
      id: sampleKey ?? localId,
      date: meta.date || shownFromIso(String(row.spent_on ?? '')),
      name: String(row.name ?? ''),
      category: String(row.category ?? '식비'),
      person: String(row.person ?? '공용'),
      amount: Number(row.amount ?? 0),
      memo: String(row.memo ?? '') || undefined,
      form: formOf(row.form),
    };
    (orderMap.food ??= []).push(food.id);
    if (sampleKey) {
      const orig = sample?.dailyItems.find((item) => item.id === sampleKey);
      const sameAsSample =
        orig &&
        food.name === orig.name &&
        food.category === orig.category &&
        food.person === orig.person &&
        food.amount === orig.amount &&
        (food.memo ?? '') === (orig.memo ?? '') &&
        (food.form?.date ?? orig.isoDate) === orig.isoDate;
      if (!sameAsSample) foodEdits[sampleKey] = food;
      if (meta.hidden === '1') hiddenFoods.push(sampleKey);
    } else {
      extraFoods.push(food);
    }
  });
  writeLocal(k('rb_trip_food_add'), extraFoods);
  writeLocal(k('rb_trip_food_edit'), foodEdits);
  writeLocal(k('rb_trip_food_hide'), hiddenFoods);
  /* 일비와 같은 항목이 경비 행으로도 남아 있으면 경비 쪽 복사본은 버린다 —
     일비 탭 기타 항목이 정산 경비에 잡히던 잔재 정리 (v1.19.106) */
  const foodLikes = [
    ...extraFoods,
    ...Object.values(foodEdits),
    ...(sample?.dailyItems ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      person: item.person,
      amount: item.amount,
    })),
  ];
  const extraCosts: SyncCost[] = (children.trip_costs ?? [])
    .filter((row) => !strip(String(row.id)).startsWith('sample:cost-'))
    .map((row) => ({
    id: strip(String(row.id)),
    title: String(row.title ?? ''),
    memo: String(row.memo ?? '') || undefined,
    amount: Number(row.amount ?? 0),
    category: String(row.category ?? '기타'),
    person: String(row.person ?? '공용'),
    date: shownFromIso(row.spent_on ? String(row.spent_on) : null),
    extra: true,
  }))
    .filter(
      (cost) =>
        !foodLikes.some(
          (food) =>
            cost.id === food.id ||
            (cost.title.trim().replace(/\s+/g, ' ') === food.name.trim().replace(/\s+/g, ' ') &&
              cost.amount === food.amount),
        ),
    );
  writeLocal(k('rb_trip_cost_add'), extraCosts);

  /* 체크 분류 · 항목 */
  const builtinKeys = new Set(
    sample ? [...sample.checks.map((g) => g.key), 'shop'] : [],
  );
  const groupRows = bySort(children.trip_check_groups ?? []);
  orderMap['check-groups'] = groupRows.map((row) => String(row.group_key));
  const extraGroups = groupRows
    .filter((row) => !builtinKeys.has(String(row.group_key)))
    .map((row) => ({
      key: String(row.group_key),
      emoji: String(row.emoji ?? '📌'),
      title: String(row.title ?? ''),
    }));
  writeLocal(k('rb_trip_check_groups'), extraGroups);

  const extraChecks: SyncCheck[] = [];
  const hiddenChecks: string[] = [];
  const hiddenShops: string[] = [];
  const checked: Record<string, boolean> = {};
  const shopsDone: Record<string, boolean> = {};
  bySort(children.trip_check_items ?? []).forEach((row) => {
    const localId = strip(String(row.id));
    const group = String(row.group_key ?? '');
    const orderKey = group === 'shop' ? 'check-shop' : `check-${group}`;
    if (localId.startsWith('sample:')) {
      const itemId = localId.slice('sample:'.length);
      (orderMap[orderKey] ??= []).push(itemId);
      if (group === 'shop') {
        shopsDone[itemId] = Boolean(row.done);
        if (row.is_hidden) hiddenShops.push(itemId);
      } else {
        checked[itemId] = Boolean(row.done);
        if (row.is_hidden) hiddenChecks.push(itemId);
      }
    } else {
      (orderMap[orderKey] ??= []).push(localId);
      extraChecks.push({
        id: localId,
        group,
        label: String(row.label ?? ''),
        note: String(row.note ?? '') || undefined,
        done: Boolean(row.done),
      });
    }
  });
  writeLocal(k('rb_trip_check_add'), extraChecks);
  writeLocal(k('rb_trip_check_hide'), hiddenChecks);
  writeLocal(k('rb_trip_shop_hide'), hiddenShops);
  writeLocal(checkDoneKeyOf(trip.id), { checked, shopsDone });
  writeLocal(k('rb_trip_order'), orderMap);
}

/**
 * 샘플 경비·일비 행 맞추기 (v1.18.75) — 앱 업데이트로 샘플 항목이 늘거나
 * 줄어도 이미 DB 에 올라간 여행은 원격 우선이라 옛 행이 남는다. 화면·합산은
 * 샘플 데이터가 기준이라 바로 고쳐지지만, DB 도 따라오게 진입 때 맞춘다.
 * 경비(sample:cost-) 행은 경비 탭 카드와 연동되지 않은 데이터라 더 이상
 * 만들지 않고, 예전에 올라간 행은 진입 때 지운다 (v1.19.110). 일비
 * (sample:food-)는 고친 값·숨김이 있을 수 있어 빠진 행만 넣고 기존 행은
 * 건드리지 않으며, 샘플에서 빠진 행은 지운다. 주인일 때만 돌려 초대받은
 * 사람의 진입이 주인 DB 를 바꾸지 않게 한다.
 */
async function reconcileSampleCostFoodRows(
  remoteId: string,
  sample: NonNullable<ReturnType<typeof sampleTripOf>>,
  children: Record<string, Row[]>,
): Promise<void> {
  const strip = (rowId: string) => rowId.slice(remoteId.length + 1);

  const remoteCosts = (children.trip_costs ?? []).filter((row) =>
    strip(String(row.id)).startsWith('sample:cost-'),
  );
  for (const row of remoteCosts) {
    const { error } = await supabase
      .from('trip_costs')
      .delete()
      .eq('trip_id', remoteId)
      .eq('id', String(row.id));
    if (error) reportSyncError('trip_costs', 'delete(연동 안 된 샘플 경비)', error);
  }

  const remoteFoodIds = new Set(
    (children.trip_foods ?? [])
      .map((row) => strip(String(row.id)))
      .filter((localId) => localId.startsWith('sample:food-'))
      .map((localId) => localId.slice('sample:food-'.length)),
  );
  const wantFoodIds = new Set(sample.dailyItems.map((item) => item.id));
  const missingFoods: Row[] = sample.dailyItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !remoteFoodIds.has(item.id))
    .map(({ item, index }) => ({
      id: `${remoteId}:sample:food-${item.id}`,
      trip_id: remoteId,
      spent_on: item.isoDate,
      name: item.name,
      category: item.category,
      person: item.person,
      amount: intOf(item.amount),
      memo: item.memo ?? '',
      form: { date: item.isoDate, _sync: { date: item.date, hidden: '' } },
      sort_order: 1000 + index,
    }));
  if (missingFoods.length > 0) await upsertRows('trip_foods', missingFoods, 'id');
  for (const staleId of remoteFoodIds) {
    if (wantFoodIds.has(staleId)) continue;
    const { error } = await supabase
      .from('trip_foods')
      .delete()
      .eq('trip_id', remoteId)
      .eq('id', `${remoteId}:sample:food-${staleId}`);
    if (error) reportSyncError('trip_foods', 'delete(샘플 맞추기)', error);
  }
}

export interface EnterSyncResult {
  userTrips: SyncTrip[];
  /** 숨긴 샘플 여행 id 목록 (나가기로 숨긴 것) */
  hiddenSampleIds: string[];
}

/**
 * 여행계획 진입 동기화 — 서버 우선 pull + 로컬 전용 여행 마이그레이션.
 * 노션 샘플 여행은 DB 에 없을 때만 로그인한 사용자 소유로 한 번 올리고,
 * 이미 있으면 원격 값을 우선한다. 숨긴 샘플은 올리지도 보여 주지도 않는다.
 * 표가 없거나 오류면 null (호출 쪽은 로컬 상태 그대로 쓴다).
 */
export async function syncTripsOnEnter(args: {
  myEmail: string;
  myName: string;
  userTrips: SyncTrip[];
  hiddenSampleIds: string[];
}): Promise<EnterSyncResult | null> {
  const { myEmail, myName } = args;
  if (!isEmail(myEmail)) {
    reportSyncError('trips', '진입 동기화', { message: '로그인 이메일이 없어 동기화할 수 없어요' });
    return null;
  }
  const hidden = new Set(args.hiddenSampleIds);
  const seqAtStart = syncErrorSeq;
  try {
    const { data: tripRows, error: tripError } = await supabase.from('trips').select('*');
    if (tripError || !Array.isArray(tripRows)) {
      if (tripError) reportSyncError('trips', 'select', tripError);
      return null;
    }
    const remote = tripRows as RemoteTripRow[];
    const remoteIds = remote.map((row) => row.id);

    let members: RemoteMemberRow[] = [];
    if (remoteIds.length > 0) {
      const { data, error } = await supabase
        .from('trip_members')
        .select('*')
        .in('trip_id', remoteIds);
      if (error || !Array.isArray(data)) {
        if (error) reportSyncError('trip_members', 'select', error);
        return null;
      }
      members = data as RemoteMemberRow[];
    }
    const membersOf = (remoteId: string) => members.filter((m) => m.trip_id === remoteId);
    const localById = new Map(args.userTrips.map((trip) => [trip.id, trip]));

    /* 원격 여행 → 로컬 여행 모양. 샘플 여행 행은 샘플 id 를 로컬 id 로 쓴다.
       내 샘플 행과 초대받은 샘플 행이 둘 다 있으면 내 것을 우선한다. */
    const sampleRemoteOf = (sampleId: string) =>
      remote.find((row) => row.id === `${sampleId}@${lower(myEmail)}`) ??
      remote.find((row) => row.id.startsWith(`${sampleId}@`));
    const chosenSampleRows = new Set(
      SAMPLE_TRIPS.map((sample) => sampleRemoteOf(sample.trip.id)?.id).filter(Boolean),
    );
    const toLocal = (row: RemoteTripRow): SyncTrip => {
      const sample = sampleTripOf(row.id);
      const mine = lower(row.owner_email) === lower(myEmail);
      const localId = sample
        ? sample.trip.id
        : mine && row.id.endsWith(`@${lower(myEmail)}`)
          ? row.id.slice(0, row.id.length - lower(myEmail).length - 1)
          : row.id;
      const localSaved = sample ? localById.get(sample.trip.id) : localById.get(localId);
      return {
        id: localId,
        name: row.name,
        start: row.start_date,
        end: row.end_date,
        route: row.route ?? '',
        emoji: row.emoji || undefined,
        /* 직접 고른 색 우선, 아니면 지정 색상(원격 기본 orange 는 지정 색으로) */
        color:
          localSaved?.colorChosen && localSaved.color
            ? localSaved.color
            : sample && (!row.color || row.color === 'orange')
              ? sample.trip.color
              : row.color || 'orange',
        colorChosen: localSaved?.colorChosen,
        overview: row.overview || undefined,
        /* country 칸이 아직 없으면(undefined) 기기 값·샘플 지정 나라를 유지하고,
           칸이 있으면 빈 문자열(지운 상태)까지 서버 값을 따른다 */
        country:
          row.country !== undefined
            ? row.country || (sample && localSaved?.country === undefined ? sample.trip.country ?? '' : row.country)
            : localSaved?.country ?? sample?.trip.country,
        remoteId: row.id,
        ownerEmail: lower(row.owner_email),
      };
    };
    const remoteLocal = new Map(remote.map((row) => [row.id, toLocal(row)]));

    /* 로컬 전용 여행 마이그레이션 — 원격에 없는 것만 올린다.
       remoteId 가 있는데 원격에 없으면 다른 기기에서 나갔거나 지워진 것으로 보고 버린다.
       샘플 여행은 숨기지 않았고 원격에 없을 때만 올린다. */
    const uploaded: SyncTrip[] = [];
    const localCandidates: SyncTrip[] = [...args.userTrips];
    SAMPLE_TRIPS.forEach((sample) => {
      if (hidden.has(sample.trip.id) || localById.has(sample.trip.id)) return;
      localCandidates.push({ ...sample.trip });
    });
    for (const local of localCandidates) {
      const sample = sampleTripOf(local.id);
      if (sample && hidden.has(sample.trip.id)) continue;
      const expectedRemote = remoteIdOf(local, myEmail);
      if (remoteLocal.has(expectedRemote)) continue;
      if (sample && sampleRemoteOf(sample.trip.id)) continue;
      if (local.remoteId && !sample) continue;
      const snap = readLocalSnapshot(local, myName, myEmail);
      /* 샘플은 원격에 없는 remoteId 가 로컬에 남아 있어도 새로 올린다 */
      const toPush =
        sample && local.remoteId && !remoteLocal.has(local.remoteId)
          ? { ...local, remoteId: undefined }
          : local;
      const remoteId = await pushTripSnapshot(toPush, snap, myEmail, myName);
      if (remoteId) {
        uploaded.push({ ...local, remoteId, ownerEmail: lower(myEmail) });
      } else {
        /* 올리지 못하면 로컬 여행은 그대로 둔다 (다음 진입 때 다시 시도) */
        uploaded.push(local);
      }
    }

    /* 원격 자식 표 내려받기 — 하나라도 실패하면 로컬을 덮지 않는다.
       숨긴 샘플과, 내 샘플 행에 밀린 초대 샘플 행은 받지 않는다. */
    const pullRows = remote.filter((row) => {
      const sample = sampleTripOf(row.id);
      if (!sample) return true;
      if (hidden.has(sample.trip.id)) return false;
      return chosenSampleRows.has(row.id);
    });
    const pullIds = pullRows.map((row) => row.id);
    const childrenByTrip = new Map<string, Record<string, Row[]>>();
    if (pullIds.length > 0) {
      for (const table of CHILD_TABLES) {
        const { data, error } = await supabase.from(table).select('*').in('trip_id', pullIds);
        if (error || !Array.isArray(data)) {
          if (error) reportSyncError(table, 'select', error);
          return null;
        }
        (data as unknown as Row[]).forEach((row) => {
          const tripId = String(row.trip_id);
          const bucket = childrenByTrip.get(tripId) ?? {};
          (bucket[table] ??= []).push(row);
          childrenByTrip.set(tripId, bucket);
        });
      }
    }

    /* 여행 사진 목록 — 표가 아직 없으면(SQL 실행 전) 조용히 건너뛰고
       기기에만 있는 사진 참조만 유지한다. 사진 때문에 여행 동기화 전체가
       실패하면 안 되므로 오류를 동기화 배너로 올리지 않는다. */
    const photoPathsByTrip = new Map<string, string[]>();
    let photoListLoaded = false;
    if (pullIds.length > 0) {
      const { data: photoRows, error: photoError } = await supabase
        .from('trip_photos')
        .select('trip_id, storage_path, sort_order, created_at')
        .in('trip_id', pullIds)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (!photoError && Array.isArray(photoRows)) {
        photoListLoaded = true;
        (photoRows as { trip_id: string; storage_path: string }[]).forEach((photo) => {
          const bucket = photoPathsByTrip.get(photo.trip_id) ?? [];
          bucket.push(photo.storage_path);
          photoPathsByTrip.set(photo.trip_id, bucket);
        });
      }
    }

    const userTrips: SyncTrip[] = [];
    for (const row of pullRows) {
      const local = remoteLocal.get(row.id) as SyncTrip;
      /* 클라우드 사진 뒤에 아직 못 올린 기기 사진(local:)을 이어 붙인다.
         목록을 못 읽었으면(표 없음·일시 오류) 로컬 참조를 그대로 둔다. */
      const savedPhotos = localById.get(local.id)?.photos ?? [];
      local.photos = photoListLoaded
        ? [
            ...new Set([
              ...(photoPathsByTrip.get(row.id) ?? []),
              ...savedPhotos.filter((ref) => ref.startsWith('local:')),
            ]),
          ]
        : savedPhotos;
      writeSnapshotLocal(local, row.id, membersOf(row.id), childrenByTrip.get(row.id) ?? {});
      userTrips.push(local);
      /* 샘플 경비·일비가 앱 업데이트로 바뀌었으면 주인 DB 행도 맞춘다 */
      const sample = sampleTripOf(row.id);
      if (sample && lower(row.owner_email) === lower(myEmail)) {
        await reconcileSampleCostFoodRows(row.id, sample, childrenByTrip.get(row.id) ?? {});
        /* 지정 색상을 DB 에도 맞춘다 (직접 고른 색이 있으면 건드리지 않는다) */
        const localSaved = localById.get(sample.trip.id);
        if (
          !localSaved?.colorChosen &&
          sample.trip.color &&
          (!row.color || row.color === 'orange') &&
          row.color !== sample.trip.color
        ) {
          await supabase.from('trips').update({ color: sample.trip.color }).eq('id', row.id);
        }
      }
    }
    /* 마이그레이션했거나 아직 못 올린 로컬 여행은 목록에 남긴다 */
    uploaded.forEach((trip) => {
      if (!userTrips.some((item) => item.id === trip.id)) userTrips.push(trip);
    });
    userTrips.sort((a, b) => b.start.localeCompare(a.start));
    writeLocal('rb_trips', userTrips);
    if (syncErrorSeq === seqAtStart) clearSyncError();
    return { userTrips, hiddenSampleIds: [...hidden] };
  } catch (error) {
    reportSyncError('trips', '진입 동기화', error);
    return null;
  }
}
