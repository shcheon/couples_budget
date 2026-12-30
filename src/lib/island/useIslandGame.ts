/**
 * 봉봉 아일랜드 Phase 4 — 게임 상태 훅.
 *
 * 화면(`IslandView`)은 이 훅에서 읽은 `state` 를 그대로 보여 주고, 바꿀 때는 `update()`
 * 로 새 상태를 만든다. 상태가 바뀌면 저장 레코드(`save_version` +1 · `updated_at`)로 감싸
 * localStorage 에 저장한다.
 *
 *  - 상태 변경 저장: 첫 변경은 즉시, 연달아 바뀌면 디바운스로 합쳐서 (`createSaveEngine`)
 *  - 10초마다 자동 저장 (`AUTOSAVE_INTERVAL_MS`)
 *  - `visibilitychange`(숨김) · `pagehide` · 화면을 벗어날 때 남은 저장을 바로 흘려보낸다
 *  - `reset()`: 저장을 지우고 초기 상태(GDD §3-2)로 되돌린다
 *
 * 시간이 흐르거나 자원이 오르내리는 계산(Phase 5 이후)은 없다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createInitialSave, makeNextSave, SCHEMA_VERSION } from './initialState';
import {
  AUTOSAVE_INTERVAL_MS,
  clearIslandSave,
  createSaveEngine,
  loadIslandSave,
  type SaveEngine,
} from './storage';
import type { IslandSave, IslandState } from './types';

export interface IslandGame {
  /** 저장 레코드 전체 (save_version · schema_version · updated_at · state) */
  save: IslandSave;
  /** 게임 상태 */
  state: IslandState;
  /** 상태를 바꾼다 — 저장은 첫 변경 즉시 / 연달아 바뀌면 디바운스 */
  update: (recipe: (state: IslandState) => IslandState) => void;
  /** 새 게임(초기화) — 저장을 지우고 초기 상태로 되돌린다 */
  reset: () => void;
}

export function useIslandGame(): IslandGame {
  // 처음 한 번만 localStorage 에서 읽는다 (없거나 깨졌으면 초기 상태로 복구)
  const loadedRef = useRef<IslandSave | null>(null);
  if (loadedRef.current === null) loadedRef.current = loadIslandSave().save;
  const [save, setSave] = useState<IslandSave>(loadedRef.current);
  const latestRef = useRef<IslandSave>(save);
  const engineRef = useRef<SaveEngine | null>(null);
  if (engineRef.current === null) {
    // 이미 저장된 리비전을 알고 시작한다 — 바뀐 것이 없으면 화면을 벗어나도 다시 쓰지 않는다
    engineRef.current = createSaveEngine(loadedRef.current.save_version);
  }
  const engine = engineRef.current;

  const commit = useCallback(
    (nextState: IslandState) => {
      const next = makeNextSave(latestRef.current, nextState);
      latestRef.current = next;
      setSave(next);
      engine.requestSave(next);
    },
    [engine],
  );

  const update = useCallback(
    (recipe: (state: IslandState) => IslandState) => {
      commit(recipe(latestRef.current.state));
    },
    [commit],
  );

  const reset = useCallback(() => {
    // 저장을 지우고 초기 상태를 새 저장으로 바로 쓴다
    clearIslandSave();
    const fresh = createInitialSave();
    latestRef.current = fresh;
    setSave(fresh);
    engine.saveImmediate(fresh);
  }, [engine]);

  // 10초마다 자동 저장 + 화면을 숨기거나 벗어날 때 남은 저장을 바로 쓴다
  useEffect(() => {
    const interval = window.setInterval(() => {
      engine.flush(latestRef.current);
    }, AUTOSAVE_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') engine.flush(latestRef.current);
    };
    const onPageHide = () => {
      engine.flush(latestRef.current);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      engine.flush(latestRef.current);
      engine.dispose();
    };
  }, [engine]);

  return { save, state: save.state, update, reset };
}

/** 현재 schema_version — 화면·문서 확인용 */
export const ISLAND_SCHEMA_VERSION = SCHEMA_VERSION;
