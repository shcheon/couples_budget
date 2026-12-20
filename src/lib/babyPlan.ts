/**
 * 2세 계획 준비 화면이 기기에 남기는 값.
 *
 * 체크는 항목마다 키를 따로 둔다(`rb_baby_chk:<항목 id>`). 한 키에 목록 전체를 담으면
 * 두 사람이 각자 기기에서 눌렀을 때 서로 덮어쓰고, 하나를 풀려고 저장할 때 나머지가
 * 함께 되돌아간다. 출산예정일과 마지막으로 보던 단계도 따로 남긴다.
 */

import type { BabyStepKey } from '../data/babyPlan';
import { BABY_STEPS } from '../data/babyPlan';
import { guestKey } from './guest';

const K_TICK = 'rb_baby_chk:';
const K_DUE = 'rb_baby_due';
const K_STEP = 'cb_baby_step';

function safeGet(key: string, store: Storage): string {
  try {
    return store.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function safeSet(key: string, value: string, store: Storage): void {
  try {
    if (value) store.setItem(key, value);
    else store.removeItem(key);
  } catch {
    /* 사생활 보호 모드처럼 저장이 막힌 브라우저에서는 이번 화면에서만 기억한다 */
  }
}

/** 체크된 항목 id 모음 */
export function readBabyTicks(ids: readonly string[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const id of ids) {
    if (safeGet(guestKey(K_TICK + id), localStorage) === '1') out[id] = true;
  }
  return out;
}

export function saveBabyTick(id: string, on: boolean): void {
  safeSet(guestKey(K_TICK + id), on ? '1' : '', localStorage);
}

/** 출산예정일 YYYY-MM-DD (없으면 빈 문자열) */
export function readBabyDue(): string {
  const saved = safeGet(guestKey(K_DUE), localStorage);
  return /^\d{4}-\d{2}-\d{2}$/.test(saved) ? saved : '';
}

export function saveBabyDue(value: string): void {
  safeSet(guestKey(K_DUE), value, localStorage);
}

/** 마지막으로 보던 단계 — 앱을 다시 열면 그 단계부터 */
export function readBabyStep(): BabyStepKey {
  const saved = safeGet(K_STEP, sessionStorage);
  const found = BABY_STEPS.find((step) => step.key === saved);
  return found ? found.key : 'ready';
}

export function saveBabyStep(key: BabyStepKey): void {
  safeSet(K_STEP, key, sessionStorage);
}
