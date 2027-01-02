/**
 * 봉봉 아일랜드 — 가게별 맞춤 재고(식자재/소모품) 품목 이름.
 *
 * 게임 내부의 재고 구조는 그대로 4등급(`basic / local / premium / rare`)이다.
 * 등급별 구매 기준가(8/14/28/55G) · 매일 시세(0.8~1.3배) · 판매가 배율(×1.0~2.4) ·
 * 신선도(프리미엄·특산 7일) · 손님 소모 순서 · 저장 데이터(schema 9)는 하나도 바꾸지 않고,
 * 화면에 보여 주는 **섹션 제목 + 4등급 품목명 + 이모지**만 가게 성격에 맞게 바꿔 보여 준다.
 *
 *  - 19종 가게·시설(`SHOPS`) 전부에 각각의 프로필이 있다.
 *  - 이름은 i18n 키(한국어 원문)로 쓰고, 화면에서 `t(profile.grades[grade].name)` 로 번역한다.
 *  - 모르는 kind 는 공용 fallback(기본/로컬/프리미엄/특산)으로 돌아간다.
 */
import type { IngredientGrade, ShopBuildingKind } from './types';

export interface ShopStockItem {
  /** 품목 이모지 */
  emoji: string;
  /** i18n 키 (한국어 원문) */
  name: string;
}

export interface ShopStockProfile {
  /** 재고 섹션 이모지 · i18n 키 (한국어 원문) */
  sectionEmoji: string;
  sectionName: string;
  /** 4등급(basic/local/premium/rare) 품목 */
  grades: Record<IngredientGrade, ShopStockItem>;
  /** 가게별 맞춤 프로필인지 (false = 공용 fallback) */
  specific: boolean;
}

/** 공용 fallback — 가게 종류를 모를 때만 쓴다 (19종 가게는 모두 아래 맞춤 프로필 사용) */
export const GENERIC_STOCK_PROFILE: ShopStockProfile = {
  sectionEmoji: '🍽️',
  sectionName: '식자재',
  grades: {
    basic: { emoji: '🌱', name: '기본' },
    local: { emoji: '🥬', name: '로컬' },
    premium: { emoji: '🥩', name: '프리미엄' },
    rare: { emoji: '🍄', name: '특산' },
  },
  specific: false,
};

/** 19종 가게·시설 성격에 맞춘 재고 섹션 제목 + 4등급 품목명 (GDD 4등급·시세·신선도 수치는 그대로) */
export const SHOP_STOCK_PROFILES: Record<ShopBuildingKind, ShopStockProfile> = {
  'takeout-cafe': {
    sectionEmoji: '☕',
    sectionName: '원두·음료 재료',
    grades: {
      basic: { emoji: '🥤', name: '원두·컵' },
      local: { emoji: '🥛', name: '시럽·우유' },
      premium: { emoji: '🫘', name: '스페셜티 원두' },
      rare: { emoji: '✨', name: '싱글오리진 에디션' },
    },
    specific: true,
  },
  sandwich: {
    sectionEmoji: '🥪',
    sectionName: '빵·토핑 재료',
    grades: {
      basic: { emoji: '🍞', name: '식빵·햄·채소' },
      local: { emoji: '🥖', name: '치아바타·생모짜렐라' },
      premium: { emoji: '🧀', name: '바질페스토·잠봉' },
      rare: { emoji: '🍖', name: '수제 부라타·하몽' },
    },
    specific: true,
  },
  bakery: {
    sectionEmoji: '🥐',
    sectionName: '밀가루·제빵 재료',
    grades: {
      basic: { emoji: '🌾', name: '밀가루·버터' },
      local: { emoji: '🥛', name: '발효종·생크림' },
      premium: { emoji: '🍫', name: '프랑스산 밀가루·발로나 초콜릿' },
      rare: { emoji: '🧈', name: 'AOP 고메 버터·바닐라빈' },
    },
    specific: true,
  },
  korean: {
    sectionEmoji: '🍚',
    sectionName: '쌀·반찬 재료',
    grades: {
      basic: { emoji: '🍚', name: '기본 반찬·쌀' },
      local: { emoji: '🌿', name: '제철 나물·된장' },
      premium: { emoji: '🍲', name: '지역 한정식 재료' },
      rare: { emoji: '🥘', name: '궁중 특산 식재료' },
    },
    specific: true,
  },
  pork: {
    sectionEmoji: '🥓',
    sectionName: '고기·반찬',
    grades: {
      basic: { emoji: '🥓', name: '수입 삼겹살' },
      local: { emoji: '🐖', name: '한돈 삼겹살' },
      premium: { emoji: '🍖', name: '숙성 통삼겹' },
      rare: { emoji: '🏆', name: '제주 흑돼지 특선' },
    },
    specific: true,
  },
  chinese: {
    sectionEmoji: '🥡',
    sectionName: '면·소스·야채',
    grades: {
      basic: { emoji: '🍜', name: '면·춘장·야채' },
      local: { emoji: '🥟', name: '수타면·돼지고기' },
      premium: { emoji: '🦐', name: '해산물·굴소스' },
      rare: { emoji: '🦞', name: '랍스터·제비집 특선' },
    },
    specific: true,
  },
  'drip-coffee': {
    sectionEmoji: '☕',
    sectionName: '원두·로스팅',
    grades: {
      basic: { emoji: '🫘', name: '하우스 원두' },
      local: { emoji: '🔥', name: '로스터리 원두' },
      premium: { emoji: '☕', name: '핸드드립 싱글오리진' },
      rare: { emoji: '🌺', name: '게이샤 스페셜 랏' },
    },
    specific: true,
  },
  souvenir: {
    sectionEmoji: '🎁',
    sectionName: '기념품·굿즈',
    grades: {
      basic: { emoji: '🔑', name: '봉봉 키링·엽서' },
      local: { emoji: '🍯', name: '섬 특산 잼·쿠키' },
      premium: { emoji: '🏺', name: '핸드메이드 공예품' },
      rare: { emoji: '🎨', name: '아티스트 콜라보 한정판' },
    },
    specific: true,
  },
  bathhouse: {
    sectionEmoji: '🛁',
    sectionName: '어메니티·소모품',
    grades: {
      basic: { emoji: '🧺', name: '타월·비누' },
      local: { emoji: '🌿', name: '쑥·유황 입욕제' },
      premium: { emoji: '🧴', name: '아로마·바디케어' },
      rare: { emoji: '🏆', name: '한방 스파 어메니티' },
    },
    specific: true,
  },
  sushi: {
    sectionEmoji: '🍣',
    sectionName: '어패류·초밥 재료',
    grades: {
      basic: { emoji: '🍙', name: '기본 초밥·우동 재료' },
      local: { emoji: '🐟', name: '활어·생와사비' },
      premium: { emoji: '🍣', name: '숙성 사시미 세트' },
      rare: { emoji: '🐠', name: '오마카세 참치·성게' },
    },
    specific: true,
  },
  western: {
    sectionEmoji: '🍝',
    sectionName: '파스타·스테이크 재료',
    grades: {
      basic: { emoji: '🍝', name: '건면 파스타·소스' },
      local: { emoji: '🧀', name: '생면·치즈' },
      premium: { emoji: '🥩', name: '드라이에이징 스테이크' },
      rare: { emoji: '🍷', name: '트러플·캐비아 코스' },
    },
    specific: true,
  },
  observatory: {
    sectionEmoji: '🔭',
    sectionName: '관측·안내 용품',
    grades: {
      basic: { emoji: '🔭', name: '망원경 렌즈·안내판' },
      local: { emoji: '🗺️', name: '스타차트·오디오 가이드' },
      premium: { emoji: '🔍', name: '프리미엄 쌍안경·야간 투어' },
      rare: { emoji: '🌌', name: 'VIP 전망 라운지 키트' },
    },
    specific: true,
  },
  beef: {
    sectionEmoji: '🥩',
    sectionName: '한우·숙성육',
    grades: {
      basic: { emoji: '🥩', name: '미국산 등심' },
      local: { emoji: '🇰🇷', name: '한우 1등급' },
      premium: { emoji: '🍖', name: '한우 1+ 숙성육' },
      rare: { emoji: '🏆', name: '한우 1++ 특수부위' },
    },
    specific: true,
  },
  pension: {
    sectionEmoji: '🛏️',
    sectionName: '침구·어메니티',
    grades: {
      basic: { emoji: '🛏️', name: '침구·수건' },
      local: { emoji: '🧴', name: '어메니티·커피믹스' },
      premium: { emoji: '🕯️', name: '프리미엄 리넨·아로마' },
      rare: { emoji: '🍷', name: '스위트 룸서비스 와인·조식' },
    },
    specific: true,
  },
  onsen: {
    sectionEmoji: '♨️',
    sectionName: '입욕·어메니티',
    grades: {
      basic: { emoji: '💧', name: '유황수·타월' },
      local: { emoji: '🌿', name: '천연 미네랄 입욕제' },
      premium: { emoji: '👘', name: '프리미엄 유카타·케어' },
      rare: { emoji: '🏯', name: '히노키 황실 스파 세트' },
    },
    specific: true,
  },
  museum: {
    sectionEmoji: '🏛️',
    sectionName: '안내·굿즈',
    grades: {
      basic: { emoji: '🎫', name: '팸플릿·티켓' },
      local: { emoji: '🎧', name: '도슨트 오디오 키트' },
      premium: { emoji: '🛍️', name: '기획전 굿즈·도록' },
      rare: { emoji: '🖼️', name: 'VIP 큐레이션 패키지' },
    },
    specific: true,
  },
  pool: {
    sectionEmoji: '🌊',
    sectionName: '수상 레저 용품',
    grades: {
      basic: { emoji: '🦺', name: '구명조끼·튜브' },
      local: { emoji: '🏄', name: '웨이크보드 줄·왁스' },
      premium: { emoji: '🛶', name: '프리미엄 보드·슈트' },
      rare: { emoji: '🛥️', name: 'VIP 요트·파티 키트' },
    },
    specific: true,
  },
  garden: {
    sectionEmoji: '🍁',
    sectionName: '원예·식물 재료',
    grades: {
      basic: { emoji: '🪴', name: '원예 흙·물뿌리개' },
      local: { emoji: '🌱', name: '허브·화분 묘목' },
      premium: { emoji: '🌿', name: '희귀 관엽·테라리움' },
      rare: { emoji: '💐', name: '시즌 특별 화훼 컬렉션' },
    },
    specific: true,
  },
  ski: {
    sectionEmoji: '🎿',
    sectionName: '장비·리프트',
    grades: {
      basic: { emoji: '🎿', name: '대여 스키·고글' },
      local: { emoji: '🥾', name: '부츠·핫팩 세트' },
      premium: { emoji: '🏂', name: '프리미엄 카빙 장비' },
      rare: { emoji: '🎟️', name: '시즌 패스·VIP 라운지 키트' },
    },
    specific: true,
  },
  'beach-resort': {
    sectionEmoji: '🏖',
    sectionName: '비치 용품',
    grades: {
      basic: { emoji: '🩴', name: '비치 슬리퍼·수건' },
      local: { emoji: '🛟', name: '튜브·아쿠아슈즈' },
      premium: { emoji: '🏄', name: '서핑보드·파라솔 세트' },
      rare: { emoji: '⛱️', name: '프라이빗 비치 카바나 키트' },
    },
    specific: true,
  },
  pojangmacha: {
    sectionEmoji: '🏮',
    sectionName: '포장마차 재료',
    grades: {
      basic: { emoji: '🍢', name: '어묵·오뎅 꼬치' },
      local: { emoji: '🌶️', name: '국산 고춧가루·떡' },
      premium: { emoji: '🦑', name: '통통 오징어·해산물' },
      rare: { emoji: '🥘', name: '포장마차 시그니처 세트' },
    },
    specific: true,
  },
  izakaya: {
    sectionEmoji: '🍶',
    sectionName: '사케·꼬치',
    grades: {
      basic: { emoji: '🍢', name: '야키토리 꼬치' },
      local: { emoji: '🍶', name: '준마이 사케' },
      premium: { emoji: '🐟', name: '참치 사시미' },
      rare: { emoji: '🏮', name: '명주·특선 오마카세' },
    },
    specific: true,
  },
  bar: {
    sectionEmoji: '🍸',
    sectionName: '칵테일·주류',
    grades: {
      basic: { emoji: '🍋', name: '레몬·토닉워터' },
      local: { emoji: '🍷', name: '하우스 와인' },
      premium: { emoji: '🥃', name: '싱글몰트 위스키' },
      rare: { emoji: '🍾', name: '빈티지 샴페인' },
    },
    specific: true,
  },
  hof: {
    sectionEmoji: '🍺',
    sectionName: '생맥주·안주',
    grades: {
      basic: { emoji: '🍺', name: '생맥주 통' },
      local: { emoji: '🍗', name: '국산 닭·감자' },
      premium: { emoji: '🍟', name: '수제 안주 플래터' },
      rare: { emoji: '🍻', name: '수제 크래프트 맥주' },
    },
    specific: true,
  },
};

/** 19종 가게 종류 목록 (프로필 키 순서 = SHOPS 정의 순서) */
export const STOCK_PROFILE_KINDS: ShopBuildingKind[] = [
  'takeout-cafe',
  'sandwich',
  'bakery',
  'korean',
  'pork',
  'chinese',
  'drip-coffee',
  'souvenir',
  'bathhouse',
  'sushi',
  'western',
  'observatory',
  'beef',
  'pension',
  'onsen',
  'museum',
  'pool',
  'garden',
  'ski',
  'beach-resort',
  'pojangmacha',
  'izakaya',
  'bar',
  'hof',
];

/** 가게 종류의 재고 프로필 — 모르는 kind(소품·길·창고 등)는 공용 fallback */
export function shopStockProfile(kind: string | null | undefined): ShopStockProfile {
  if (kind && Object.prototype.hasOwnProperty.call(SHOP_STOCK_PROFILES, kind)) {
    return SHOP_STOCK_PROFILES[kind as ShopBuildingKind];
  }
  return GENERIC_STOCK_PROFILE;
}

/** 가게 종류의 재고 섹션 제목 (이모지 + i18n 키) */
export function shopStockSection(kind: string | null | undefined): { emoji: string; name: string } {
  const p = shopStockProfile(kind);
  return { emoji: p.sectionEmoji, name: p.sectionName };
}

/** 가게 종류 + 등급의 품목 (이모지 + i18n 키) */
export function shopStockItem(kind: string | null | undefined, grade: IngredientGrade): ShopStockItem {
  return shopStockProfile(kind).grades[grade];
}

/** 가게 종류 + 등급의 품목 이름 i18n 키 */
export function shopStockItemName(kind: string | null | undefined, grade: IngredientGrade): string {
  return shopStockItem(kind, grade).name;
}

/** 가게 종류 + 등급의 품목 이모지 */
export function shopStockItemEmoji(kind: string | null | undefined, grade: IngredientGrade): string {
  return shopStockItem(kind, grade).emoji;
}

/** 그 가게가 맞춤 재고 프로필을 쓰는지 (19종 가게·시설 = true, 소품 등 = false) */
export function hasShopStockProfile(kind: string | null | undefined): boolean {
  return shopStockProfile(kind).specific;
}
