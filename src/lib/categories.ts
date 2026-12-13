/** 카테고리 이름·이모지·색. 입력 칩과 도넛·범례가 같은 값을 쓴다. */

import type { TxType } from '../types';

export interface CategoryMeta {
  name: string;
  emoji: string;
  color: string;
}

export const EXPENSE_CATEGORIES: readonly CategoryMeta[] = [
  { name: '식비', emoji: '🍚', color: '#BB6647' },
  { name: '카페·간식', emoji: '☕', color: '#CF9C5B' },
  { name: '생활·마트', emoji: '🛒', color: '#859F6F' },
  { name: '주거·공과금', emoji: '🏠', color: '#B98763' },
  { name: '교통·차량', emoji: '🚌', color: '#9E82BF' },
  { name: '쇼핑·미용', emoji: '🛍️', color: '#C084A0' },
  { name: '의료·건강', emoji: '💊', color: '#909962' },
  { name: '경조사·선물', emoji: '🎁', color: '#C46F52' },
  { name: '데이트·여가', emoji: '🎬', color: '#6F93A6' },
  { name: '숙박', emoji: '🏨', color: '#5B8DBE' },
  { name: '항공·이동', emoji: '✈️', color: '#3D9A8B' },
  { name: '투어·입장권', emoji: '🎟️', color: '#D67A9A' },
  { name: '기타', emoji: '📌', color: '#8B8EAD' },
];

export const INCOME_CATEGORIES: readonly CategoryMeta[] = [
  { name: '급여', emoji: '💰', color: '#4E7A62' },
  { name: '부수입', emoji: '💼', color: '#6F93A6' },
  { name: '이자·배당', emoji: '🏦', color: '#CF9C5B' },
  // 지난달 남은 돈을 이번 달로 넘길 때 쓰는 태그
  { name: '잔액이월', emoji: '🔄', color: '#5F7F9A' },
  { name: '기타', emoji: '📌', color: '#8B8EAD' },
];

/** 예전 이름으로 쌓인 기록도 같은 이모지·색으로 보이게. */
const CATEGORY_ALIAS: Record<string, string> = {
  '주거·공과': '주거·공과금',
  '문화·여가': '데이트·여가',
  '경조·선물': '경조사·선물',
  '이월': '잔액이월',
  '잔액 이월': '잔액이월',
};

const BY_NAME = new Map<string, CategoryMeta>();
[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].forEach((meta) => {
  if (!BY_NAME.has(meta.name)) BY_NAME.set(meta.name, meta);
});

const FALLBACK: CategoryMeta = { name: '기타', emoji: '📌', color: '#8B8EAD' };

export function categoryMeta(name: string): CategoryMeta {
  const key = CATEGORY_ALIAS[name] ?? name;
  return BY_NAME.get(key) ?? { ...FALLBACK, name };
}

export function categoriesOf(type: TxType): readonly CategoryMeta[] {
  return type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

export function categoryNames(type: TxType): string[] {
  return categoriesOf(type).map((meta) => meta.name);
}
