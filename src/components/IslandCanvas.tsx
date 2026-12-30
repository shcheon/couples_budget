import { useEffect, useRef } from 'react';
import { renderIsland } from '../lib/island/render';
import { TILE_W, GRID, clamp } from '../lib/island/iso';

/**
 * 봉봉 아일랜드 Phase 2 — 섬 캔버스.
 *
 * Canvas 2D 로 12×12 아이소메트릭 섬을 그리고, 드래그 이동 · 핀치 줌(PC: 마우스 드래그·휠) 카메라를
 * 붙인다. 조명(낮/저녁)은 부모(IslandView)의 토글 상태를 받아 부드럽게 섞는다.
 * requestAnimationFrame 루프는 언마운트 때 반드시 취소하고, `prefers-reduced-motion` 이면
 * 연속 애니메이션 없이 화면 변화(드래그·줌·조명)가 있을 때만 다시 그린다.
 */

export type IslandLighting = 'day' | 'evening';

interface IslandCanvasProps {
  lighting: IslandLighting;
  /** 지붕 간판 글자 (i18n) */
  signLabel: string;
  /** 캔버스 설명 (스크린리더용) */
  ariaLabel: string;
}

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
  lighting: IslandLighting;
  signLabel: string;
  reduce: boolean;
  time: number;
  mix: number;
  frames: number;
  lastMeta: string;
}

export default function IslandCanvas({ lighting, signLabel, ariaLabel }: IslandCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<State | null>(null);
  const paintRef = useRef<() => void>(() => undefined);

  // lighting / signLabel 변경 시 루프를 다시 만들지 않고 상태만 갱신
  useEffect(() => {
    const S = stateRef.current;
    if (!S) return;
    S.lighting = lighting;
    S.signLabel = signLabel;
    if (S.reduce) {
      S.mix = lighting === 'evening' ? 1 : 0;
      paintRef.current();
    }
  }, [lighting, signLabel]);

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
      signLabel,
      reduce,
      time: 0,
      mix: lighting === 'evening' ? 1 : 0,
      frames: 0,
      lastMeta: '',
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
        mix: S.mix,
        camX: S.cam.x,
        camY: S.cam.y,
        zoom: S.cam.zoom,
        width: S.w,
        height: S.h,
        dpr: S.dpr,
        signLabel: S.signLabel,
      });
      S.frames += 1;
      const meta = `${S.cam.zoom.toFixed(3)}|${S.cam.x.toFixed(1)}|${S.cam.y.toFixed(1)}|${S.mix > 0.5 ? 'evening' : 'day'}`;
      if (meta !== S.lastMeta) {
        S.lastMeta = meta;
        canvas.dataset.zoom = S.cam.zoom.toFixed(3);
        canvas.dataset.camX = S.cam.x.toFixed(1);
        canvas.dataset.camY = S.cam.y.toFixed(1);
        canvas.dataset.lighting = S.mix > 0.5 ? 'evening' : 'day';
      }
      canvas.dataset.frames = String(S.frames);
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
      }
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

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
      pointers.delete(e.pointerId);
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* 이미 풀렸으면 무시 */
      }
      if (pointers.size === 1) {
        const [id, p] = Array.from(pointers.entries())[0];
        drag = { id, x: p.x, y: p.y };
        pinch = null;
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
    const start = last;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const target = S.lighting === 'evening' ? 1 : 0;
      if (S.mix !== target) {
        S.mix += (target - S.mix) * Math.min(1, dt * 6.5);
        if (Math.abs(target - S.mix) < 0.003) S.mix = target;
      }
      S.time = (now - start) / 1000;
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
