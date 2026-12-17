/**
 * 카테고리 이름·색. 입력 칩과 비율 막대·범례가 같은 값을 쓴다.
 * 색은 토스 모던 톤에 맞춘 밝고 또렷한 계열 — 같은 계열끼리 이웃하지 않게 배치했다.
 * (아이콘은 `components/Icons.tsx` 의 CategoryIcon 이 이름으로 고른다)
 */

import type { TxType } from '../types';

export interface CategoryMeta {
  name: string;
  color: string;
}

export const EXPENSE_CATEGORIES: readonly CategoryMeta[] = [
  { name: '식비', color: '#FF8A3D' },
  { name: '카페·간식', color: '#FFB020' },
  { name: '생활·마트', color: '#2AC769' },
  { name: '주거·공과금', color: '#6E8AF7' },
  { name: '교통·차량', color: '#00A8E8' },
  { name: '쇼핑·미용', color: '#FF6B9A' },
  { name: '의료·건강', color: '#0FB5A6' },
  { name: '경조사·선물', color: '#F0616D' },
  { name: '데이트·여가', color: '#A259E6' },
  { name: '숙박', color: '#4E7BF7' },
  { name: '항공·이동', color: '#00B3A4' },
  { name: '투어·입장권', color: '#FF7AA8' },
  { name: '기타', color: '#8B95A1' },
];

export const INCOME_CATEGORIES: readonly CategoryMeta[] = [
  { name: '급여', color: '#3182F6' },
  { name: '부수입', color: '#2AC769' },
  { name: '이자·배당', color: '#FFB020' },
  // 지난달 남은 돈을 이번 달로 넘길 때 쓰는 태그
  { name: '잔액이월', color: '#8E7CF0' },
  { name: '기타', color: '#8B95A1' },
];

/** 예전 이름으로 쌓인 기록도 같은 아이콘·색으로 보이게. */
const CATEGORY_ALIAS: Record<string, string> = {
  '주거·공과': '주거·공과금',
  '문화·여가': '데이트·여가',
  '경조·선물': '경조사·선물',
  '이월': '잔액이월',
  '잔액 이월': '잔액이월',
  /* 여행계획은 `식비` 를 `일비` 로 부른다 — 색·아이콘은 같은 분류를 쓴다 (v1.17.2) */
  '일비': '식비',
};

const BY_NAME = new Map<string, CategoryMeta>();
[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].forEach((meta) => {
  if (!BY_NAME.has(meta.name)) BY_NAME.set(meta.name, meta);
});

const FALLBACK: CategoryMeta = { name: '기타', color: '#8B95A1' };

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
