/**
 * 봉봉 아일랜드 Phase 14 — 섬 구역(존) 레이아웃 (24×24~68×68).
 *
 * 섬을 넓히면 RTS 처럼 구역이 한눈에 보이도록 비율로 나눈다:
 *  - 북서쪽 (🌲 숲)        : 목재(나무) 자원 노드 군락
 *  - 북동쪽 (⛰️ 광산)      : 돌 · 철광석 · 금광석 광맥 군락
 *  - 서쪽·남서쪽 (🥬 텃밭) : 채소 자판 군락
 *  - 남동쪽·동쪽 (🐟 낚시터): 해안 물고기 자리 군락
 *  - 나머지(중앙·남쪽 해안) : 상가·부두 구역 (부두 · 돌길 · 테이크아웃 카페 · 텐트/모닥불 · 마케팅 사무실 · 자원 보관함)
 *
 * 구역 사각형은 섬 중앙 기준 고정 오프셋이라 확장(센터 이동) 뒤에도 노드 군락과 함께 같은 자리에 머문다.
 * 바닥 힌트 색과 구역 팻말(캔버스 렌더) · 노드 배치(초기 상태 · 마이그레이션)가 모두 이 표를 쓴다.
 */
import type { ResourceKind6 } from './types';

export type ZoneId = 'forest' | 'mine' | 'veggie' | 'fish' | 'town';

/** 네 구역(상가 구역은 나머지 전체) — 좌표는 타일 포함 범위 */
export interface ZoneRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ZoneInfo {
  id: Exclude<ZoneId, 'town'>;
  /** i18n 키 (한국어 원문) */
  name: string;
  emoji: string;
  /** 기본 바닥 힌트 색 (잔디 위에 은은하게 덧칠) */
  tint: string;
  /** 체커 강조 색 — 홀수 칸에 살짝 더 진하게 (질감) */
  tintAlt: string;
  /** 이 구역의 대표 자원 */
  resource: ResourceKind6;
}

export const ZONE_INFO: Record<Exclude<ZoneId, 'town'>, ZoneInfo> = {
  forest: {
    id: 'forest',
    name: '숲',
    emoji: '🌲',
    tint: 'rgba(34, 104, 62, 0.20)',
    tintAlt: 'rgba(24, 86, 52, 0.24)',
    resource: 'wood',
  },
  mine: {
    id: 'mine',
    name: '광산',
    emoji: '⛰️',
    tint: 'rgba(126, 120, 112, 0.30)',
    tintAlt: 'rgba(100, 94, 88, 0.26)',
    resource: 'stone',
  },
  veggie: {
    id: 'veggie',
    name: '텃밭',
    emoji: '🥬',
    tint: 'rgba(150, 102, 56, 0.24)',
    tintAlt: 'rgba(128, 84, 46, 0.26)',
    resource: 'veggie',
  },
  fish: {
    id: 'fish',
    name: '낚시터',
    emoji: '🐟',
    tint: 'rgba(96, 176, 200, 0.22)',
    tintAlt: 'rgba(72, 152, 182, 0.24)',
    resource: 'fish',
  },
};

/** 구역 순서 (표시·판정 공용) */
export const ZONE_ORDER: Exclude<ZoneId, 'town'>[] = ['forest', 'mine', 'veggie', 'fish'];

/**
 * 섬 크기에서 네 구역 사각형을 계산한다.
 * 구역은 **섬 중앙 기준 고정 오프셋**이라, 섬을 확장(센터 유지 + 사방 확장)해도
 * 구역 · 노드 군락 · 팻말이 함께 같은 자리에 머문다 (바깥 새 땅은 잔디로 남는다).
 *  - 24×24 기준: 숲 0~7,0~7 · 광산 15~23,0~9 · 텃밭 0~7,13~23 · 낚시터 15~23,13~23
 *  - 30×30 기준: 숲 3~10,3~10 · 광산 18~26,3~12 · 텃밭 3~10,16~26 · 낚시터 18~26,16~26
 */
export function zoneRects(width: number, height: number): Record<Exclude<ZoneId, 'town'>, ZoneRect> {
  const w = Math.max(8, Math.floor(width));
  const h = Math.max(8, Math.floor(height));
  const cx = w / 2;
  const cy = h / 2;
  const clampX = (x: number) => Math.max(0, Math.min(w - 1, x));
  const clampY = (y: number) => Math.max(0, Math.min(h - 1, y));
  const rect = (x0: number, y0: number, x1: number, y1: number): ZoneRect => ({
    x0: clampX(Math.floor(x0)),
    x1: clampX(Math.floor(x1)),
    y0: clampY(Math.floor(y0)),
    y1: clampY(Math.floor(y1)),
  });
  return {
    forest: rect(cx - 12, cy - 12, cx - 5, cy - 5),
    mine: rect(cx + 3, cy - 12, cx + 11, cy - 3),
    veggie: rect(cx - 12, cy + 1, cx - 5, cy + 11),
    fish: rect(cx + 3, cy + 1, cx + 11, cy + 11),
  };
}

/** 이 타일이 어느 구역인가 */
export function zoneAt(width: number, height: number, x: number, y: number): ZoneId {
  const rects = zoneRects(width, height);
  for (const id of ZONE_ORDER) {
    const r = rects[id];
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return id;
  }
  return 'town';
}

/** 구역 팻말(캔버스 화면 좌표)을 띄울 격자 위치 — 구역 위쪽 가운데 */
export function zoneLabelAnchor(rect: ZoneRect): { x: number; y: number } {
  return { x: (rect.x0 + rect.x1 + 1) / 2, y: rect.y0 + 0.35 };
}

/**
 * 새 게임 · v9→v10 마이그레이션 뒤 목표로 하는 자원 노드 수 (24×24 기준):
 *  나무 6 · 돌 4 · 철광석 4 · 금광석 4 · 텃밭 채소 5 · 해안 물고기 5 = 28개.
 */
export const NODE_TARGETS: Record<ResourceKind6, number> = {
  wood: 6,
  stone: 4,
  iron: 4,
  gold: 4,
  veggie: 5,
  fish: 5,
};

/** 구역별 노드 종류 — 마이그레이션 보충과 테스트가 함께 쓴다 */
export const ZONE_NODE_KINDS: Record<Exclude<ZoneId, 'town'>, ('tree' | 'rock' | 'iron' | 'gold' | 'veggie' | 'fish')[]> = {
  forest: ['tree'],
  mine: ['rock', 'iron', 'gold'],
  veggie: ['veggie'],
  fish: ['fish'],
};
