/**
 * 봉봉 아일랜드 Phase 5 — 게임 상태 훅 (+ 게임 시계 · 자동 일시정지).
 *
 * 화면(`IslandView`)은 이 훅에서 읽은 `state` 를 그대로 보여 주고, 바꿀 때는 `update()`
 * 로 새 상태를 만든다. 상태가 바뀌면 저장 레코드(`save_version` +1 · `updated_at`)로 감싸
 * localStorage 에 저장한다.
 *
 * Phase 4 부터:
 *  - 상태 변경 저장: 첫 변경은 즉시, 연달아 바뀌면 디바운스로 합쳐서 (`createSaveEngine`)
 *  - 10초마다 자동 저장 (`AUTOSAVE_INTERVAL_MS`)
 *  - `visibilitychange`(숨김) · `pagehide` · 화면을 벗어날 때 남은 저장을 바로 흘려보낸다
 *  - `reset()`: 저장을 지우고 초기 상태(GDD §3-2)로 되돌린다
 *
 * Phase 5 — 게임 시계:
 *  - 재생 중이면(requestAnimationFrame) 현실 경과 × 10 으로 게임 분을 쌓아 1게임분마다 진행
 *    (현실 1초 = 게임 10분 — 하루 1,200게임분 = 현실 120초 · GDD §2)
 *  - 02:00 에 닿으면 `advanceClock` 이 시계를 멈추고(`paused = true`) 하루 정산이 열린다
 *  - 앱·메뉴를 벗어나면(화면 숨김 · pagehide · 화면 전환으로 언마운트) 자동 일시정지하고
 *    멈춘 시점을 바로 저장한다 — 보고 있지 않을 때 시간이 흘러 손해 보는 일 없음 (GDD §2)
 *  - **돌아오면 자동으로 이어서 재생**한다(`visibilitychange` visible · `pageshow` · `focus`).
 *    02:00 정산 정지와 사용자가 직접 멈춘 수동 일시정지(`time.manualPaused`)는 그대로 둔다
 *    — 자동 일시정지와 수동 일시정지를 구분하기 위해 `manualPaused` 를 함께 저장한다
 *
 * Phase 6 — 손님 시뮬레이션:
 *  - 1게임분마다 `advanceWorld` 로 시계와 손님(배 · 대기줄 · 매출 · 리뷰)을 함께 진행한다
 *    (배속 1x/2x/4x 는 게임 분으로 흐르고, 일시정지면 아무것도 움직이지 않는다)
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { gameMinutesForRealMs, isDayEnd } from './clock';
import { createInitialSave, makeNextSave, SCHEMA_VERSION } from './initialState';
import { advanceWorld } from './world';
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
  /** Phase 11 — 서버 백업에서 채택한 저장으로 통째로 바꾼다 (클라우드 백업) */
  replace: (save: IslandSave) => void;
}

/**
 * 시계가 한 번에 건너뛸 수 있는 최대 현실 경과 (ms).
 * 현실 1초 = 게임 10분(100ms/게임분)이라 100ms 로 묶으면 한 프레임에 최대 1게임분만 진행된다 —
 * 프레임이 끊긴 뒤 여러 게임분이 한 번에 진행돼 손님이·일꾼이 순간이동하는 일을 막는다 (끊긴 만큼 게임은 살짝 느려질 뿐).
 */
const MAX_FRAME_MS = 100;

export function useIslandGame(): IslandGame {
  // 처음 한 번만 localStorage 에서 읽는다 (없거나 깨졌으면 초기 상태로 복구)
  const loadedRef = useRef<IslandSave | null>(null);
  if (loadedRef.current === null) loadedRef.current = loadIslandSave().save;
  const [save, setSave] = useState<IslandSave>(loadedRef.current);
  const latestRef = useRef<IslandSave>(save);
  /** 언마운트로 섬을 벗어날 때 자동 일시정지를 예약하는 타이머 (StrictMode 되감기 대비) */
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
      const prev = latestRef.current.state;
      const next = recipe(prev);
      //  바뀐 것이 없으면 저장하지 않는다 (같은 배속·같은 조명을 다시 눌렀을 때)
      if (next === prev) return;
      commit(next);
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

  /**
   * Phase 11 — Supabase 백업이 더 최신일 때 그 저장으로 갈아탄다.
   * 자동 일시정지 상태로 저장된 백업을 채택했으면(수동 일시정지·02:00 정산이 아니면) 바로 이어서 재생한다.
   */
  const replace = useCallback(
    (next: IslandSave) => {
      let target = next;
      const t = next.state.time;
      if (t.paused && !isDayEnd(t.minute) && !t.manualPaused && !isHidden()) {
        target = { ...next, state: { ...next.state, time: { ...t, paused: false } } };
      }
      latestRef.current = target;
      setSave(target);
      engine.saveImmediate(target);
    },
    [engine],
  );

  /** 지금 시계를 멈추고(paused = true) 바로 저장 — 화면을 벗어날 때 (GDD §2 자동 일시정지) */
  const pauseAndSave = useCallback(
    (updateUi: boolean) => {
      const cur = latestRef.current;
      if (cur.state.time.paused) {
        engine.flush(cur);
        return;
      }
      const nextState: IslandState = { ...cur.state, time: { ...cur.state.time, paused: true } };
      const next = makeNextSave(cur, nextState);
      latestRef.current = next;
      if (updateUi) setSave(next);
      engine.saveImmediate(next);
    },
    [engine],
  );

  /**
   * 화면으로 돌아왔을 때 이어서 재생한다 — **자동 일시정지로 멈춘 경우만**.
   *  - 02:00 하루 정산 정지(`isDayEnd`)는 그대로 둔다
   *  - 사용자가 직접 멈춘 수동 일시정지(`time.manualPaused`)도 그대로 둔다
   */
  const resumeIfAutoPaused = useCallback(() => {
    const cur = latestRef.current;
    const t = cur.state.time;
    if (!t.paused || isDayEnd(t.minute) || t.manualPaused) return;
    if (isHidden()) return;
    const nextState: IslandState = { ...cur.state, time: { ...t, paused: false } };
    const next = makeNextSave(cur, nextState);
    latestRef.current = next;
    setSave(next);
    engine.requestSave(next);
  }, [engine]);

  // 게임 시계 — 재생 중이면 매 프레임(gameMinutesForRealMs) 쌓아 1게임분마다 상태를 진행한다
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let accum = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(MAX_FRAME_MS, Math.max(0, now - last));
      last = now;
      const cur = latestRef.current;
      const time = cur.state.time;
      if (isHidden()) {
        accum = 0;
        return;
      }
      // 옛 저장이 02:00 정지 상태로 남아 있으면 수동 일시정지가 아닌 한 바로 다음 날 06:00 으로 넘긴다
      if (time.paused && isDayEnd(time.minute) && !time.manualPaused) {
        const rolled = advanceWorld(cur.state, 1);
        if (rolled !== cur.state) {
          const next = makeNextSave(cur, rolled);
          latestRef.current = next;
          setSave(next);
          engine.requestSave(next);
        }
        accum = 0;
        return;
      }
      if (time.paused) {
        accum = 0;
        return;
      }
      // 2027-01-02 — 배속(time.speed: 1×·2×·4×·10×)만큼 게임 분을 빠르게 쌓는다
      //  (게임 시계·여객선·관광객·일꾼·리뷰 흐름이 모두 이 게임 분을 따라 함께 빨라진다)
      accum += gameMinutesForRealMs(dt, time.speed);
      if (accum < 1) return;
      const whole = Math.floor(accum);
      accum -= whole;
      const nextState = advanceWorld(cur.state, whole);
      if (nextState === cur.state) return;
      const next = makeNextSave(cur, nextState);
      latestRef.current = next;
      setSave(next);
      engine.requestSave(next);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  // 10초마다 자동 저장 + 화면을 숨기거나 벗어날 때 자동 일시정지 · 남은 저장을 바로 쓴다
  useEffect(() => {
    //  개발 모드 StrictMode 의 되감기에서도 안전하게 — 마운트가 다시 붙으면 예약된 이탈 저장을 취소한다
    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }

    const interval = window.setInterval(() => {
      engine.flush(latestRef.current);
    }, AUTOSAVE_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') pauseAndSave(true);
      else resumeIfAutoPaused();
    };
    const onPageHide = () => {
      pauseAndSave(true);
    };
    const onPageShow = () => {
      resumeIfAutoPaused();
    };
    const onFocus = () => {
      resumeIfAutoPaused();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onFocus);
      engine.flush(latestRef.current);
      engine.dispose();
      // 화면 전환(언마운트)으로 섬을 벗어나면 자동 일시정지 + 저장.
      // 개발 모드 StrictMode 의 되감기(cleanup → setup)에서는 바로 다시 마운트되므로
      // 다음 틱까지 기다렸다가 정말 떠났을 때만 저장한다.
      if (leaveTimerRef.current !== null) clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = setTimeout(() => {
        leaveTimerRef.current = null;
        pauseAndSave(false);
      }, 0);
    };
  }, [engine, pauseAndSave, resumeIfAutoPaused]);

  return { save, state: save.state, update, reset, replace };
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

/** 현재 schema_version — 화면·문서 확인용 */
export const ISLAND_SCHEMA_VERSION = SCHEMA_VERSION;
