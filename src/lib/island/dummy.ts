/**
 * 봉봉 아일랜드 Phase 3 — 시트·팝업 화면용 더미 데이터 (GDD §8-12 · §10-D · §10-G · §13-2).
 *
 * 화면 자리를 채우는 **가짜 값**만 둔다. 실제 구매·고용·레벨업·저장·시간 계산은
 * Phase 4 이후에 붙인다. 이름·비용·수치는 GDD 확정 수치표(§10-G · §8-12)를 그대로 옮겼고,
 * 문자열은 i18n 키(한국어 원문)로 두어 화면에서 `t()` 로 번역한다.
 */

export type IslandSkill = 'cook' | 'speed' | 'service';

export const SKILLS: Record<IslandSkill, { emoji: string; name: string }> = {
  cook: { emoji: '🍳', name: '조리' },
  speed: { emoji: '⚡', name: '속도' },
  service: { emoji: '🎀', name: '서비스' },
};

export interface DummyShop {
  id: string;
  emoji: string;
  /** i18n 키 (한국어 이름) */
  name: string;
  act: 1 | 2 | 3;
  size: string;
  /** 코인 건설 비용 (0 = 시작 기본 제공) */
  coin: number;
  wood?: number;
  stone?: number;
  steel?: number;
  glass?: number;
  /** 단가 (G) */
  price: number;
  /** 처리 시간(초). 펜션은 stay = true */
  sec?: number;
  stay?: boolean;
  capacity: number;
  /** i18n 키: '{n}명' | '{n}팀' */
  capacityKey: string;
  /** 주력 스킬 */
  skill: IslandSkill[];
  /** 시작부터 영업 중인 가게 */
  owned?: boolean;
}

export const ACTS: Record<1 | 2 | 3, { label: string; theme: string; levels: string; unlockLv: number }> = {
  1: { label: '1막', theme: '작은 포구 카페·밥집 마을', levels: 'Lv.1~2 · 12×12 → 16×16', unlockLv: 1 },
  2: { label: '2막', theme: '소문난 맛집·힐링 타운', levels: 'Lv.3~4 · 20×20 → 26×26', unlockLv: 3 },
  3: { label: '3막', theme: '사계절 리조트 군도', levels: 'Lv.5~7 · 32×32 → 48×48+', unlockLv: 5 },
};

/** 19종 가게·시설 — 막 안의 해금 순서대로 (GDD §8-11 · §8-12) */
export const SHOPS: DummyShop[] = [
  /* 1막 — 작은 포구 카페·밥집 마을 */
  {
    id: 'takeout-cafe', emoji: '🥤', name: '테이크아웃 카페', act: 1, size: '1×2',
    coin: 0, price: 25, sec: 4, capacity: 3, capacityKey: '{n}명', skill: ['speed'], owned: true,
  },
  {
    id: 'sandwich', emoji: '🥪', name: '샌드위치집', act: 1, size: '2×2',
    coin: 600, wood: 12, stone: 8, price: 35, sec: 6, capacity: 4, capacityKey: '{n}명', skill: ['speed'],
  },
  {
    id: 'bakery', emoji: '🥐', name: '베이커리', act: 1, size: '2×2',
    coin: 800, wood: 15, stone: 10, price: 40, sec: 8, capacity: 4, capacityKey: '{n}명', skill: ['cook'],
  },
  {
    id: 'korean', emoji: '🍚', name: '한식집', act: 1, size: '2×2',
    coin: 900, wood: 15, stone: 10, price: 45, sec: 12, capacity: 5, capacityKey: '{n}명', skill: ['speed'],
  },
  {
    id: 'pork', emoji: '🥓', name: '삼겹살집', act: 1, size: '2×2',
    coin: 1200, wood: 20, stone: 15, price: 65, sec: 18, capacity: 4, capacityKey: '{n}명', skill: ['cook'],
  },

  /* 2막 — 소문난 맛집·힐링 타운 */
  {
    id: 'chinese', emoji: '🥡', name: '중국집', act: 2, size: '2×2',
    coin: 1800, wood: 20, stone: 15, price: 70, sec: 14, capacity: 5, capacityKey: '{n}명', skill: ['speed'],
  },
  {
    id: 'drip-coffee', emoji: '☕', name: '드립커피 가게', act: 2, size: '2×2',
    coin: 2200, wood: 18, stone: 12, glass: 8, price: 85, sec: 20, capacity: 3, capacityKey: '{n}명', skill: ['cook'],
  },
  {
    id: 'souvenir', emoji: '🎁', name: '기념품점', act: 2, size: '2×2',
    coin: 1500, wood: 20, stone: 10, glass: 5, price: 55, sec: 7, capacity: 5, capacityKey: '{n}명', skill: ['service'],
  },
  {
    id: 'bathhouse', emoji: '🛁', name: '목욕탕', act: 2, size: '3×3',
    coin: 3500, wood: 25, stone: 35, steel: 10, price: 60, sec: 15, capacity: 6, capacityKey: '{n}명', skill: ['speed'],
  },
  {
    id: 'sushi', emoji: '🍣', name: '일식집', act: 2, size: '2×2',
    coin: 4500, wood: 25, stone: 20, steel: 10, price: 130, sec: 16, capacity: 3, capacityKey: '{n}명', skill: ['cook'],
  },
  {
    id: 'western', emoji: '🍝', name: '양식집', act: 2, size: '3×3',
    coin: 6000, wood: 30, stone: 25, glass: 10, price: 150, sec: 22, capacity: 4, capacityKey: '{n}명', skill: ['service'],
  },
  {
    id: 'observatory', emoji: '🔭', name: '전망대', act: 2, size: '3×3',
    coin: 7000, stone: 30, steel: 25, glass: 20, price: 90, sec: 12, capacity: 8, capacityKey: '{n}명', skill: ['service'],
  },

  /* 3막 — 사계절 리조트 군도 */
  {
    id: 'beef', emoji: '🥩', name: '소고기집', act: 3, size: '3×3',
    coin: 8000, wood: 40, stone: 30, steel: 15, price: 180, sec: 24, capacity: 4, capacityKey: '{n}명', skill: ['cook', 'service'],
  },
  {
    id: 'pension', emoji: '🛏️', name: '펜션', act: 3, size: '3×4',
    coin: 10000, wood: 50, stone: 30, steel: 15, glass: 10, price: 320, stay: true, capacity: 4, capacityKey: '{n}팀', skill: ['service'],
  },
  {
    id: 'onsen', emoji: '♨️', name: '온천', act: 3, size: '3×4',
    coin: 12000, wood: 40, stone: 60, steel: 20, price: 160, sec: 30, capacity: 6, capacityKey: '{n}명', skill: ['service'],
  },
  {
    id: 'museum', emoji: '🏛️', name: '박물관', act: 3, size: '3×4',
    coin: 9500, stone: 45, steel: 20, glass: 25, price: 100, sec: 22, capacity: 10, capacityKey: '{n}명', skill: ['service'],
  },
  {
    id: 'pool', emoji: '🌊', name: '여름 한정 빠지', act: 3, size: '4×4',
    coin: 15000, wood: 60, steel: 25, glass: 15, price: 200, sec: 20, capacity: 12, capacityKey: '{n}명', skill: ['speed', 'service'],
  },
  {
    id: 'garden', emoji: '🍁', name: '가을 식물원', act: 3, size: '4×4',
    coin: 13000, wood: 40, stone: 30, glass: 40, price: 120, sec: 18, capacity: 10, capacityKey: '{n}명', skill: ['service'],
  },
  {
    id: 'ski', emoji: '🎿', name: '겨울 스키장', act: 3, size: '4×4',
    coin: 22000, wood: 50, steel: 50, glass: 20, price: 260, sec: 25, capacity: 14, capacityKey: '{n}명', skill: ['speed', 'service'],
  },
];

/** 지금 섬 상태 (더미) — Lv.1 12×12 · 봄 12일 */
export const ISLAND_STATE = {
  level: 1,
  day: 12,
  coin: '12,480',
  material: '320',
  rating: '4.8',
} as const;

/** 테이크아웃 카페 가게 관리 시트 더미 값 */
export const CAFE = {
  name: '테이크아웃 카페',
  level: 1,
  rating: '4.6',
  waiting: 2,
  todaySales: '1,240',
  stockCap: 30,
  stockTotal: 18,
  /** 재고 등급별 칸 수 (기본 · 로컬 · 프리미엄 · 특산) — 합 18 */
  stockByGrade: [10, 5, 2, 1] as const,
  freshnessDaysLeft: 4,
  freshnessSpan: 7,
  mainSkill: 'speed' as IslandSkill,
  staff: { cook: 1, speed: 3, service: 1 } as Record<IslandSkill, number>,
  staffCount: 1,
  staffMax: 3,
  /** 다음 레벨업 비용 (Lv.2 = 건설비 400G × 0.8) */
  levelUpCost: 320,
  /** 다음 직원 고용비 (2번째 = 800G) */
  hireCost: 800,
} as const;

/**
 * 스킬업 비용 — 다음 레벨 n 기준 `80 × n^1.6 G` 반올림 (GDD §10-G).
 * GDD 예시값과 맞추려고 거듭제곱을 소수 둘째 자리까지 자른 뒤 곱한다
 * (Lv.2 242G · Lv.10 3,185G).
 */
export function skillUpCost(currentLv: number): number {
  const next = Math.min(10, currentLv + 1);
  return Math.round(80 * Number(Math.pow(next, 1.6).toFixed(2)));
}

export interface DummyGrade {
  id: 'basic' | 'local' | 'premium' | 'rare';
  emoji: string;
  name: string;
  /** 기준가 (칸당, G) */
  price: number;
  color: string;
}

/** 식자재 등급 4단계 (GDD §8-1 · §10-G) */
export const GRADES: DummyGrade[] = [
  { id: 'basic', emoji: '🌱', name: '기본', price: 8, color: '#34c77b' },
  { id: 'local', emoji: '🥬', name: '로컬', price: 14, color: '#8bc34a' },
  { id: 'premium', emoji: '🥩', name: '프리미엄', price: 28, color: '#ef5b6b' },
  { id: 'rare', emoji: '🍄', name: '특산', price: 55, color: '#9b6be8' },
];

export interface DummyChannel {
  id: string;
  emoji: string;
  name: string;
  cost: number;
  effect: string;
  term: string;
  tone: 'blue' | 'pink' | 'purple' | 'teal';
}

/** 마케팅 4채널 (GDD §10-G ⑥) */
export const CHANNELS: DummyChannel[] = [
  {
    id: 'flyer', emoji: '📮', name: '전단지 · 우체통 홍보', cost: 300,
    effect: '다음 배 인원 +30%', term: '1일 지속 · 쿨다운 1일', tone: 'blue',
  },
  {
    id: 'sns', emoji: '📱', name: '섬 SNS · 사진 맛집 홍보', cost: 1500,
    effect: '유입 +70% (포토존·온기 높으면 최대 +100%)', term: '2일 지속 · 쿨다운 3일', tone: 'pink',
  },
  {
    id: 'influencer', emoji: '📷', name: '인플루언서 초청', cost: 5000,
    effect: '다음 날 인플루언서 확정 방문', term: '쿨다운 7일', tone: 'purple',
  },
  {
    id: 'cruise', emoji: '🛳️', name: '페스티벌 · 크루즈 제휴', cost: 25000,
    effect: '다음 성수기·축제일에 크루즈 1회 추가 (60명)', term: '쿨다운 14일', tone: 'teal',
  },
];

export interface DummyExpansion {
  lv: number;
  name: string;
  size: string;
  tiles: number;
  coin: number;
  wood?: number;
  stone?: number;
  steel?: number;
  glass?: number;
  /** 이 단계에서 열리는 풍경 (i18n 키) */
  opens?: string;
}

/** 섬 확장 단계 (GDD §3 · §10-D · §10-G) — Lv.6→7 자재는 조정값(강철 1,200 · 유리 800) */
export const EXPANSION: DummyExpansion[] = [
  { lv: 1, name: '시작 섬', size: '12×12', tiles: 144, coin: 0 },
  { lv: 2, name: '마을 초입', size: '16×16', tiles: 256, coin: 500, wood: 30, stone: 20, opens: '첫 가게 거리 · 텃밭 · 돌길 · 가로등 · 우체통' },
  { lv: 3, name: '항구 마을', size: '20×20', tiles: 400, coin: 2000, wood: 100, stone: 80, opens: '식당가 · 여객선 취항 · 풍차 · 광장' },
  { lv: 4, name: '온천·맛집 타운', size: '26×26', tiles: 676, coin: 8000, wood: 300, stone: 250, steel: 50, opens: '온천 · 목욕탕 · 맛집 거리 · 수상비행기 착륙장' },
  { lv: 5, name: '리조트 본섬', size: '32×32', tiles: 1024, coin: 30000, wood: 800, stone: 700, steel: 200, opens: '유리온실 · 노천 온천 · 폭포 · 펜션가 · 열기구 착륙장' },
  { lv: 6, name: '휴양 아일랜드', size: '38×38', tiles: 1444, coin: 80000, steel: 500, glass: 300, opens: '해변 리조트 · 전망대 · 박물관 · 야경 전망 포인트' },
  { lv: 7, name: '대규모 군도', size: '48×48+', tiles: 2304, coin: 200000, steel: 1200, glass: 800, opens: '본섬 + 다리 건너 부속 섬 2~3개 · 크루즈 항구' },
];

export interface DummyReview {
  mood: 'love' | 'ok' | 'bad';
  text: string;
}

/** 한줄 리뷰 더미 (GDD §6-2) */
export const REVIEWS: DummyReview[] = [
  { mood: 'love', text: '노을 보면서 마시는 라떼 미쳤어요!' },
  { mood: 'love', text: '직원분이 너무 친절하고 빨라요!' },
  { mood: 'bad', text: '왔더니 재료 소진이라 헛걸음했어요…' },
  { mood: 'love', text: '재료가 진짜 신선해서 입에서 녹아요!' },
];

/** 하루 정산 더미 (GDD §13-2 ③) */
export const SETTLE = {
  title: '봄 12일 정산',
  sub: '02:00 · 취침 전 하루 정산',
  revenue: '8,420',
  adSpend: '1,500',
  net: '6,920',
} as const;

/** 계절 축제 배너 더미 (GDD §10-C) — 봄 21~22일 벚꽃야시장, 오늘은 봄 12일이라 D-9 */
export const FESTIVAL = {
  emoji: '🌸',
  name: '벚꽃야시장',
  when: '21~22일 개최 · 재고 준비!',
  dday: 'D-9',
} as const;

/** 1회차 엔딩 성적표 더미 (GDD §10-E · §13-2 ③) */
export const ENDING = {
  level: 'Lv.7',
  levelName: '대규모 군도',
  rating: '★4.8',
  visitors: '5,214',
  goals: [
    'Lv.7 군도 도달',
    '섬 평판 ★4.7 이상',
    '누적 관광객 5,000명',
  ],
} as const;
