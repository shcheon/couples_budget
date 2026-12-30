import { useEffect, useRef } from 'react';
import { renderIsland } from '../lib/island/render';
import { TILE_W, GRID, clamp } from '../lib/island/iso';
import { cafeWindowCenter, hitCafeWorld } from '../lib/island/scene';
import { LIGHTING_BANDS } from '../lib/island/lighting';
import type { GameSpeed, IslandBoat, IslandFx, IslandGuest, Lighting } from '../lib/island/types';

/**
 * 봉봉 아일랜드 Phase 2 — 섬 캔버스 (+ Phase 3: 테이크아웃 카페 짧은 탭 → 가게 관리 시트
 * + Phase 5: 시간대별 조명 크로스페이드 + Phase 6: 손님·배·반응 연출).
 *
 * Canvas 2D 로 12×12 아이소메트릭 섬을 그리고, 드래그 이동 · 핀치 줌(PC: 마우스 드래그·휠) 카메라를
 * 붙인다. 시간대별 조명(아침·낮·저녁·심야·새벽)은 부모(IslandView)가 시각에서 정한 값을 받아
 * 다섯 시간대 가중치를 부드럽게 섞어 그린다 (Phase 5).
 * 짧은 탭(움직임 8px 미만 · 500ms 미만 · 한 손가락)이 카페 건물 위면 onCafeTap 을 부른다 —
 * 드래그·핀치·휠 줌은 그대로 카메라 조작에만 쓴다.
 *
 * Phase 6 — React 상태는 1게임분마다(1x 현실 1초)만 갱신되므로, 캔버스는 자기 rAF 루프에서
 * 그 분 안의 소수 게임 분(`S.extra`)을 따로 쌓아 손님·배·코인 팝업을 미리 당겨 그려 부드럽게
 * 움직이게 한다. 일시정지면 `extra` 가 멈추고, 배속(1x/2x/4x)이면 그만큼 빨리 흐른다.
 * `prefers-reduced-motion` 이면 보간 없이 화면 변화(상태·드래그·줌·조명)가 있을 때만 다시 그린다.
 */

type LightingWeights = Record<Lighting, number>;

/** 다섯 시간대 가중치 — 지금 조명만 1, 나머지 0 */
function singleBand(band: Lighting): LightingWeights {
  const weights = {} as LightingWeights;
  for (const b of LIGHTING_BANDS) weights[b] = b === band ? 1 : 0;
  return weights;
}

interface IslandCanvasProps {
  /** 시간대 조명 — IslandView 가 시각(time.lighting)에서 정해 넘긴다 */
  lighting: Lighting;
  /** 지붕 간판 글자 (i18n) */
  signLabel: string;
  /** 캔버스 설명 (스크린리더용) */
  ariaLabel: string;
  /** Phase 3 — 테이크아웃 카페를 짧게 탭했을 때 (가게 관리 시트 열기) */
  onCafeTap?: () => void;
  /** Phase 6 — 지금 게임 분(정수) · 배속 · 일시정지 */
  minute: number;
  speed: GameSpeed;
  paused: boolean;
  /** Phase 6 — 손님 · 배 · 연출 (state.sim) */
  simGuests: IslandGuest[];
  simBoats: IslandBoat[];
  simFx: IslandFx[];
  /** 가게 안에 손님이 있는지 */
  cafeBusy: boolean;
}

/** 짧은 탭으로 보는 기준 — 이보다 많이 움직이면 드래그 */
const TAP_SLOP = 8;
/** 이보다 오래 누르고 있으면 탭으로 보지 않는다 (ms) */
const TAP_MS = 500;

/** 카메라가 돌아다닐 수 있는 월드 범위 (섬 + 부두/배 주변 바다까지) */
const WORLD = { minX: -330, maxX: 330, minY: -235, maxY: 255 };
const ZOOM_MIN = 0.55;
const ZOOM_MAX = 2.4;

function defaultZoom(w: number, h: number) {
  const fitW = (w * 0.94) / (GRID * TILE_W);
  const fitH = (h * 0.86) / (GRID * 22 + 130);
  return clamp(Math.min(fitW, fitH), ZOOM_MIN, 1.35);
}

/** 카메라 기준점(화면 가운데) — 렌더러의 translate 와 같은 값 */
function centerY(h: number) {
  return h / 2 + h * 0.02;
}

interface Cam {
  x: number;
  y: number;
  zoom: number;
}

interface State {
  cam: Cam;
  camInit: boolean;
  w: number;
  h: number;
  dpr: number;
  lighting: Lighting;
  /** 부드럽게 섞는 시간대별 가중치 (합 1) */
  weights: LightingWeights;
  signLabel: string;
  reduce: boolean;
  time: number;
  frames: number;
  lastMeta: string;
  /** Phase 6 — 지금 게임 분과 그 안에서 흘러간 소수 분(보간용) */
  minute: number;
  extra: number;
  speed: GameSpeed;
  paused: boolean;
  guests: IslandGuest[];
  boats: IslandBoat[];
  fx: IslandFx[];
  cafeBusy: boolean;
}

export default function IslandCanvas({
  lighting,
  signLabel,
  ariaLabel,
  onCafeTap,
  minute,
  speed,
  paused,
  simGuests,
  simBoats,
  simFx,
  cafeBusy,
}: IslandCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<State | null>(null);
  const paintRef = useRef<() => void>(() => undefined);
  const onCafeTapRef = useRef<(() => void) | undefined>(onCafeTap);
  onCafeTapRef.current = onCafeTap;

  // lighting / signLabel 변경 시 루프를 다시 만들지 않고 상태만 갱신
  useEffect(() => {
    const S = stateRef.current;
    if (!S) return;
    S.lighting = lighting;
    S.signLabel = signLabel;
    if (S.reduce) {
      S.weights = singleBand(lighting);
      paintRef.current();
    }
  }, [lighting, signLabel]);

  // Phase 6 — 손님·배·연출·시각 변경을 루프를 다시 만들지 않고 상태에 반영
  useEffect(() => {
    const S = stateRef.current;
    if (!S) return;
    if (minute !== S.minute) {
      S.minute = minute;
      S.extra = 0;
    }
    S.speed = speed;
    S.paused = paused;
    if (paused) S.extra = 0;
    S.guests = simGuests;
    S.boats = simBoats;
    S.fx = simFx;
    S.cafeBusy = cafeBusy;
    if (S.reduce) paintRef.current();
  }, [minute, speed, paused, simGuests, simBoats, simFx, cafeBusy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const S: State = {
      cam: { x: 0, y: 0, zoom: 0.76 },
      camInit: false,
      w: 0,
      h: 0,
      dpr: 1,
      lighting,
      weights: singleBand(lighting),
      signLabel,
      reduce,
      time: 0,
      frames: 0,
      lastMeta: '',
      minute,
      extra: 0,
      speed,
      paused,
      guests: simGuests,
      boats: simBoats,
      fx: simFx,
      cafeBusy,
    };
    stateRef.current = S;

    const clampCam = () => {
      const z = S.cam.zoom;
      const halfW = S.w / (2 * z);
      const halfH = S.h / (2 * z);
      const minX = WORLD.minX + halfW;
      const maxX = WORLD.maxX - halfW;
      S.cam.x = minX > maxX ? (WORLD.minX + WORLD.maxX) / 2 : clamp(S.cam.x, minX, maxX);
      const minY = WORLD.minY + halfH;
      const maxY = WORLD.maxY - halfH;
      S.cam.y = minY > maxY ? (WORLD.minY + WORLD.maxY) / 2 : clamp(S.cam.y, minY, maxY);
    };

    const resetCam = () => {
      S.cam.zoom = defaultZoom(S.w, S.h);
      S.cam.x = 0;
      S.cam.y = 8;
      clampCam();
    };

    const paint = () => {
      if (S.w <= 0 || S.h <= 0) return;
      renderIsland(ctx, {
        time: S.time,
        lightingWeights: S.weights,
        camX: S.cam.x,
        camY: S.cam.y,
        zoom: S.cam.zoom,
        width: S.w,
        height: S.h,
        dpr: S.dpr,
        signLabel: S.signLabel,
        minute: S.minute,
        extraMinutes: S.extra,
        simGuests: S.guests,
        simBoats: S.boats,
        simFx: S.fx,
        cafeBusy: S.cafeBusy,
      });
      S.frames += 1;
      // 지금 가장 크게 섞여 있는 시간대 (전환이 끝나면 보통 목표 시간대)
      let dominant: Lighting = S.lighting;
      let dominantW = -1;
      for (const b of LIGHTING_BANDS) {
        if (S.weights[b] > dominantW) {
          dominantW = S.weights[b];
          dominant = b;
        }
      }
      const meta = `${S.cam.zoom.toFixed(3)}|${S.cam.x.toFixed(1)}|${S.cam.y.toFixed(1)}|${dominant}`;
      if (meta !== S.lastMeta) {
        S.lastMeta = meta;
        canvas.dataset.zoom = S.cam.zoom.toFixed(3);
        canvas.dataset.camX = S.cam.x.toFixed(1);
        canvas.dataset.camY = S.cam.y.toFixed(1);
        canvas.dataset.lighting = dominant;
        // Phase 3 — 카페 창구 중심이 지금 화면 어디에 있는지 (CSS px, 캔버스 기준)
        // 탭 판정·검증 스크립트가 같은 좌표를 쓴다.
        const cafe = cafeWindowCenter();
        canvas.dataset.cafeX = (S.w / 2 + (cafe.x - S.cam.x) * S.cam.zoom).toFixed(1);
        canvas.dataset.cafeY = (centerY(S.h) + (cafe.y - S.cam.y) * S.cam.zoom).toFixed(1);
      }
      canvas.dataset.frames = String(S.frames);
      // Phase 6 — 검증·디버그용: 지금 그려진 손님·배·연출 수와 게임 분
      canvas.dataset.guests = String(S.guests.length);
      canvas.dataset.queued = String(S.guests.filter((g) => g.phase === 'queue').length);
      canvas.dataset.inside = String(S.guests.filter((g) => g.phase === 'inside').length);
      canvas.dataset.reacting = String(S.guests.filter((g) => g.phase === 'react').length);
      canvas.dataset.boats = String(S.boats.length);
      canvas.dataset.fx = String(S.fx.length);
      canvas.dataset.minute = String(S.minute);
      canvas.dataset.busy = S.cafeBusy ? '1' : '0';
      canvas.dataset.paused = S.paused ? '1' : '0';
    };
    paintRef.current = paint;

    /* ---------- 크기 ---------- */
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      if (w === S.w && h === S.h && dpr === S.dpr && S.camInit) return;
      S.w = w;
      S.h = h;
      S.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      if (!S.camInit) {
        S.camInit = true;
        resetCam();
      } else {
        S.cam.zoom = clamp(S.cam.zoom, ZOOM_MIN, ZOOM_MAX);
        clampCam();
      }
      paint();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    /* ---------- 카메라 조작 ---------- */
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { id: number; x: number; y: number } | null = null;
    let pinch: { dist: number; midX: number; midY: number; zoom: number; camX: number; camY: number } | null = null;
    const dragMoved = { moved: false };
    /** 짧은 탭인지 가리는 기준점 — 한 손가락으로 눌러 거의 안 움직이고 빨리 떼면 카페 탭 */
    let tap: { id: number; x: number; y: number; t: number; moved: boolean; multi: boolean } | null = null;

    /** 화면(CSS px) → 월드 좌표 */
    const toWorld = (px: number, py: number) => ({
      x: S.cam.x + (px - S.w / 2) / S.cam.zoom,
      y: S.cam.y + (py - centerY(S.h)) / S.cam.zoom,
    });

    const zoomAt = (px: number, py: number, nextZoom: number) => {
      const z0 = S.cam.zoom;
      const z1 = clamp(nextZoom, ZOOM_MIN, ZOOM_MAX);
      if (z1 === z0) return;
      const cx = S.w / 2;
      const cy = centerY(S.h);
      // 포인터 아래의 월드 지점이 그대로 있도록 카메라를 옮긴다
      const wx = S.cam.x + (px - cx) / z0;
      const wy = S.cam.y + (py - cy) / z0;
      S.cam.zoom = z1;
      S.cam.x = wx - (px - cx) / z1;
      S.cam.y = wy - (py - cy) / z1;
      clampCam();
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== undefined && e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* 일부 브라우저는 캡처를 거부할 수 있다 — 계속 진행 */
      }
      if (pointers.size === 1) {
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        dragMoved.moved = false;
        pinch = null;
        tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, multi: false };
        canvas.classList.add('is-dragging');
      } else if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinch = {
          dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
          zoom: S.cam.zoom,
          camX: S.cam.x,
          camY: S.cam.y,
        };
        drag = null;
        if (tap) tap.multi = true;
      }
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) {
        // 손을 떼고 머리만 올렸을 때 — 카페 위면 손가락 모양으로 바꿔 준다 (PC)
        if (e.pointerType === 'mouse') {
          const rect = canvas.getBoundingClientRect();
          const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
          canvas.style.cursor = hitCafeWorld(w.x, w.y) ? 'pointer' : '';
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP_SLOP) {
        tap.moved = true;
      }

      if (pointers.size >= 2 && pinch) {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const cx = S.w / 2;
        const cy = centerY(S.h);
        const z1 = clamp(pinch.zoom * (dist / pinch.dist), ZOOM_MIN, ZOOM_MAX);
        // 핀치 시작 순간의 가운데 아래 월드 지점이 지금 가운데 아래에 오도록
        const wx = pinch.camX + (pinch.midX - cx) / pinch.zoom;
        const wy = pinch.camY + (pinch.midY - cy) / pinch.zoom;
        S.cam.zoom = z1;
        S.cam.x = wx - (midX - cx) / z1;
        S.cam.y = wy - (midY - cy) / z1;
        clampCam();
        if (S.reduce) paint();
        e.preventDefault();
        return;
      }

      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 0) dragMoved.moved = true;
        S.cam.x -= dx / S.cam.zoom;
        S.cam.y -= dy / S.cam.zoom;
        clampCam();
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (S.reduce) paint();
        e.preventDefault();
      }
    };

    const endPointer = (e: PointerEvent) => {
      const wasTap = tap;
      pointers.delete(e.pointerId);
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* 이미 풀렸으면 무시 */
      }
      if (pointers.size === 0) {
        // 짧은 탭 — 거의 안 움직였고 빨리 뗐을 때만 카페 탭으로 본다
        if (
          e.type === 'pointerup' &&
          wasTap &&
          wasTap.id === e.pointerId &&
          !wasTap.moved &&
          !wasTap.multi &&
          performance.now() - wasTap.t < TAP_MS
        ) {
          const rect = canvas.getBoundingClientRect();
          const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
          if (hitCafeWorld(w.x, w.y)) onCafeTapRef.current?.();
        }
        tap = null;
      }
      if (pointers.size === 1) {
        const [id, p] = Array.from(pointers.entries())[0];
        drag = { id, x: p.x, y: p.y };
        pinch = null;
        tap = null;
      } else if (pointers.size === 0) {
        drag = null;
        pinch = null;
        canvas.classList.remove('is-dragging');
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
      zoomAt(px, py, S.cam.zoom * factor);
      if (S.reduce) paint();
    };

    const onDblClick = () => {
      resetCam();
      if (S.reduce) paint();
    };

    // 두 손가락 핀치 중에는 브라우저 스크롤·확대 제스처를 막는다 (CSS touch-action:none 과 함께)
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length >= 2) e.preventDefault();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('touchstart', onTouch, { passive: false });
    canvas.addEventListener('touchmove', onTouch, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    /* ---------- 애니메이션 루프 ---------- */
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      // Phase 6 — 일시정지면 애니메이션·보간이 멈추고, 배속이면 그만큼 빨리 흐른다
      if (!S.paused) {
        S.time += dt * S.speed;
        S.extra = Math.min(0.95, S.extra + dt * S.speed);
      }
      // 시간대 가중치를 목표 조명 쪽으로 부드럽게 맞춘다 (전환 약 1초)
      const ease = Math.min(1, dt * 5.2);
      let settled = true;
      for (const b of LIGHTING_BANDS) {
        const target = b === S.lighting ? 1 : 0;
        const diff = target - S.weights[b];
        if (Math.abs(diff) > 0.003) {
          S.weights[b] += diff * ease;
          settled = false;
        } else {
          S.weights[b] = target;
        }
      }
      // 합이 1 이 되도록 정규화 (미세 오차 보정)
      if (!settled) {
        let sum = 0;
        for (const b of LIGHTING_BANDS) sum += S.weights[b];
        if (sum > 0.001) for (const b of LIGHTING_BANDS) S.weights[b] /= sum;
      }
      paint();
    };
    if (!reduce) {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', endPointer);
      canvas.removeEventListener('pointercancel', endPointer);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('touchstart', onTouch);
      canvas.removeEventListener('touchmove', onTouch);
      stateRef.current = null;
    };
    // lighting·signLabel 은 위 effect 가 상태만 갱신한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={canvasRef} className="isl-map" role="img" aria-label={ariaLabel} />;
}
