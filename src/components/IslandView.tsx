import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { IconEye, IconMenu } from './Icons';
import IslandCanvas from './IslandCanvas';
import {
  BuildSheet,
  ExpandSheet,
  MarketingSheet,
  PreviewSheet,
  SettleSheet,
  ShopSheet,
  StaffSheet,
  type PreviewKind,
} from './IslandSheets';
import { EndingScreen, FestivalBanner, IslandToast } from './IslandOverlays';
import { SEASON_LABEL_KEYS } from '../lib/island/initialState';
import { formatClock, formatNumber, formatRating, totalMaterials, withLighting } from '../lib/island/selectors';
import { useIslandGame } from '../lib/island/useIslandGame';
import type { GameSpeed, Lighting } from '../lib/island/types';

/**
 * 봉봉 아일랜드 — Phase 1 화면 뼈대 + Phase 2 섬 화면 + Phase 3 시트·팝업 + Phase 4 데이터구조·저장
 * (`docs/BONGBONG_ISLAND_PHASES.md` · GDD §13-2).
 *
 * Phase 4 — 상단 바(날짜·시계·배속), 자원 바(코인·자재·온기·평판), 섬 크기 배지, 카페·건설·직원·
 * 마케팅·확장 시트가 이제 `useIslandGame()` 의 실제 `IslandState` 에서 값을 읽는다.
 * 낮/저녁 조명 토글은 `state.time.lighting` · `settings.lighting` 을 바꿔 localStorage 에 저장되고,
 * 새로고침해도 그대로 남는다. 상태는 바뀌면 바로 저장되고(연달아 바뀌면 디바운스로 합침) 10초마다
 * 자동 저장, 화면을 숨기거나 벗어날 때 남은 저장을 흘려보낸다. 미리보기 시트의 '새 게임(초기화)' 는
 * 확인 팝업을 거쳐 저장을 지우고 초기 상태(GDD §3-2)로 되돌린다.
 * 시계가 흐르거나 자원이 오르내리는 계산, 구매·고용·건설은 Phase 5 이후다.
 */

interface IslandViewProps {
  /** 상단 바 ☰ — 리치봉봉 사이드 메뉴(서랍)를 연다 */
  onOpenMenu: () => void;
}

const SPEEDS: GameSpeed[] = [1, 2, 4];

/** Phase 3 — 열려 있는 바텀시트 (한 번에 하나) */
type SheetKind = 'build' | 'staff' | 'marketing' | 'expand' | 'shop' | 'settle' | 'preview' | null;

/** 한 줄 토스트가 떠 있는 시간(ms) */
const TOAST_MS = 2400;

export default function IslandView({ onOpenMenu }: IslandViewProps) {
  const { t } = useI18n();
  // Phase 4 — 게임 상태와 localStorage 저장 (초기 상태는 GDD §3-2)
  const { state, update, reset } = useIslandGame();
  const { time, resources, island } = state;
  // Phase 3 — 시트·팝업 상태 (화면 상태만)
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [festival, setFestival] = useState(false);
  const [ending, setEnding] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // 바깥 탭·×·쓸어 닫기 말고 Esc 로도 닫는다 (엔딩 → 시트 → 축제 배너 순)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (ending) setEnding(false);
      else if (sheet) setSheet(null);
      else if (festival) setFestival(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [ending, sheet, festival]);

  const closeSheet = useCallback(() => setSheet(null), []);

  // 미리보기 시트에서 고른 팝업 열기 — 시트를 먼저 닫고 정산 시트·축제 배너·엔딩 성적표를 연다
  const pickPreview = useCallback((kind: PreviewKind) => {
    setSheet(null);
    if (kind === 'settle') setSheet('settle');
    else if (kind === 'festival') setFestival(true);
    else setEnding(true);
  }, []);

  // 낮/저녁 조명 — 실제 상태(time.lighting · settings.lighting)를 바꿔 저장한다
  const changeLighting = useCallback(
    (next: Lighting) => {
      update((current) => withLighting(current, next));
    },
    [update],
  );

  // 새 게임(초기화) — 저장을 지우고 초기 상태로 되돌린다
  const handleReset = useCallback(() => {
    reset();
    setSheet(null);
    showToast(t('새 게임을 시작했어요'));
  }, [reset, showToast, t]);

  const lighting = time.lighting;
  const seasonName = t(SEASON_LABEL_KEYS[time.season]);
  const dateLabel = t('{season} {day}일', { season: seasonName, day: time.day });
  const clockLabel = formatClock(time.minute);
  const islandSize = `${island.width}×${island.height}`;
  const materialTotal = totalMaterials(resources);
  const materialBreakdown = `${t('목재')} ${resources.wood} · ${t('돌')} ${resources.stone} · ${t('강철')} ${resources.steel} · ${t('유리')} ${resources.glass}`;

  return (
    <section className={ending ? 'isl is-ending' : 'isl'} aria-label={t('봉봉 아일랜드')}>
      {/* ① 상단 바 48px — ☰ · 날짜 · 시계 · 배속 (state.time) */}
      <header className="isl-top">
        <button
          className="isl-menu"
          type="button"
          aria-label={t('봉봉 아일랜드 메뉴 열기')}
          aria-haspopup="dialog"
          onClick={onOpenMenu}
        >
          <IconMenu />
        </button>

        <div className="isl-when">
          <span className="isl-day">{dateLabel}</span>
          <span className="isl-clock">{clockLabel}</span>
        </div>

        <div className="isl-speed" role="group" aria-label={t('배속')}>
          <span className="isl-play" aria-hidden="true">
            <svg viewBox="0 0 12 12" focusable="false">
              <path d="M3.2 2.2v7.6L9.8 6 3.2 2.2Z" fill="currentColor" />
            </svg>
          </span>
          {SPEEDS.map((speed) => (
            <span key={speed} className={time.speed === speed ? 'isl-speed-pill is-on' : 'isl-speed-pill'}>
              {speed}x
            </span>
          ))}
        </div>
      </header>

      {/* ② 자원 바 36px — 코인 · 자재 · 온기 · 평판 (state.resources) */}
      <div className="isl-res" role="group" aria-label={t('자원')}>
        <span className="isl-res-item" aria-label={`${t('코인')} ${formatNumber(resources.coin)}G`}>
          <CoinIcon />
          <b>{formatNumber(resources.coin)}G</b>
        </span>
        <span className="isl-res-item" aria-label={`${t('자재')} ${materialBreakdown}`} title={materialBreakdown}>
          <WoodIcon />
          <b>{formatNumber(materialTotal)}</b>
        </span>
        <span className="isl-res-item" aria-label={`${t('온기')} ${formatNumber(resources.warmth)}`}>
          <WarmIcon />
          <b>{formatNumber(resources.warmth)}</b>
        </span>
        <span className="isl-res-item" aria-label={`${t('평판')} ${formatRating(resources.reputation)}`}>
          <StarIcon />
          <b>{formatRating(resources.reputation)}</b>
        </span>
      </div>

      {/* ③ 섬 캔버스 — 12×12 아이소메트릭 섬 (드래그 이동 · 핀치/휠 줌 · 카페 짧은 탭 → 가게 관리) */}
      <div className="isl-canvas">
        <IslandCanvas
          lighting={lighting}
          signLabel={t('테이크아웃 카페')}
          ariaLabel={t('봉봉 아일랜드 섬 지도')}
          onCafeTap={() => setSheet('shop')}
        />

        {/* 낮 / 저녁 조명 토글 — 캔버스 위 우측 플로팅 (state.time.lighting 저장) */}
        <div className="isl-light" role="group" aria-label={t('조명 전환')}>
          <button
            type="button"
            className={lighting === 'day' ? 'isl-light-btn is-on' : 'isl-light-btn'}
            aria-pressed={lighting === 'day'}
            onClick={() => changeLighting('day')}
          >
            <SunIcon />
            <span>{t('낮')}</span>
          </button>
          <button
            type="button"
            className={lighting === 'evening' ? 'isl-light-btn is-on' : 'isl-light-btn'}
            aria-pressed={lighting === 'evening'}
            onClick={() => changeLighting('evening')}
          >
            <MoonIcon />
            <span>{t('저녁')}</span>
          </button>
        </div>

        {/* 섬 크기 배지 (state.island) */}
        <span className="isl-size" aria-label={`${t('섬 크기')} ${islandSize}`}>
          {islandSize}
        </span>

        {/* Phase 3 미리보기 — 하루 정산 · 축제 배너 · 엔딩 성적표 + 새 게임(초기화) */}
        <button
          type="button"
          className="isl-preview-btn"
          aria-label={t('미리보기')}
          aria-haspopup="dialog"
          onClick={() => setSheet('preview')}
        >
          <IconEye />
          <span>{t('미리보기')}</span>
        </button>

        {/* Phase 3 축제 배너 (미리보기로 띄운다) */}
        {festival ? <FestivalBanner onClose={() => setFestival(false)} /> : null}
      </div>

      {/* ④ 하단 액션 바 64px — 건설 · 직원 · 마케팅 · 확장 → 바텀시트 */}
      <nav className="isl-actions" aria-label={t('봉봉 아일랜드 메뉴')}>
        <button className="isl-action" type="button" aria-haspopup="dialog" onClick={() => setSheet('build')}>
          <span className="isl-act-ico is-build" aria-hidden="true">
            <BuildIcon />
          </span>
          <span className="isl-act-label">{t('건설')}</span>
        </button>
        <button className="isl-action" type="button" aria-haspopup="dialog" onClick={() => setSheet('staff')}>
          <span className="isl-act-ico is-staff" aria-hidden="true">
            <StaffIcon />
          </span>
          <span className="isl-act-label">{t('직원')}</span>
        </button>
        <button className="isl-action" type="button" aria-haspopup="dialog" onClick={() => setSheet('marketing')}>
          <span className="isl-act-ico is-marketing" aria-hidden="true">
            <MarketingIcon />
          </span>
          <span className="isl-act-label">{t('마케팅')}</span>
        </button>
        <button className="isl-action" type="button" aria-haspopup="dialog" onClick={() => setSheet('expand')}>
          <span className="isl-act-ico is-expand" aria-hidden="true">
            <ExpandIcon />
          </span>
          <span className="isl-act-label">{t('확장')}</span>
        </button>
      </nav>

      {/* 바텀시트 (한 번에 하나) — 실제 상태를 넘긴다 */}
      {sheet === 'build' ? <BuildSheet state={state} onClose={closeSheet} onToast={showToast} /> : null}
      {sheet === 'staff' ? <StaffSheet state={state} onClose={closeSheet} onToast={showToast} /> : null}
      {sheet === 'marketing' ? <MarketingSheet state={state} onClose={closeSheet} onToast={showToast} /> : null}
      {sheet === 'expand' ? <ExpandSheet state={state} onClose={closeSheet} onToast={showToast} /> : null}
      {sheet === 'shop' ? <ShopSheet state={state} onClose={closeSheet} onToast={showToast} /> : null}
      {sheet === 'settle' ? <SettleSheet onClose={closeSheet} onToast={showToast} /> : null}
      {sheet === 'preview' ? (
        <PreviewSheet onClose={closeSheet} onPick={pickPreview} onReset={handleReset} />
      ) : null}

      {/* Phase 3 — 엔딩 성적표 (전체 화면) · 한 줄 토스트 */}
      {ending ? <EndingScreen onClose={() => setEnding(false)} onToast={showToast} /> : null}
      {toast ? <IslandToast key={toast.id} text={toast.text} /> : null}
    </section>
  );
}

/* ---------- 조명 토글 아이콘 (16×16, 선은 currentColor) ---------- */

function SunIcon() {
  return (
    <svg className="isl-light-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="3.1" fill="currentColor" fillOpacity=".22" />
      <path d="M8 1.6v1.7M8 12.7v1.7M1.6 8h1.7M12.7 8h1.7M3.5 3.5l1.2 1.2M11.3 11.3l1.2 1.2M12.5 3.5l-1.2 1.2M4.7 11.3l-1.2 1.2" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className="isl-light-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.7 5.7 0 1 0 6.8 6.8Z" fill="currentColor" fillOpacity=".2" />
    </svg>
  );
}

/* ---------- 자원 아이콘 (20×20, 색은 각자 고정) ---------- */

function CoinIcon() {
  return (
    <svg className="isl-ico is-coin" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="8.4" fill="#ffc53d" stroke="#e09a13" strokeWidth="1.3" />
      <circle cx="10" cy="10" r="5.5" fill="none" stroke="#e7a81e" strokeWidth="1.1" />
      <path
        d="M10 6.9v6.2M8.1 8.4h3.3a1.35 1.35 0 0 1 0 2.7H8.1"
        fill="none"
        stroke="#fff7dd"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WoodIcon() {
  return (
    <svg className="isl-ico is-wood" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect x="2.8" y="6.6" width="11.6" height="6.8" rx="3.2" fill="#b67943" stroke="#8f5a2c" strokeWidth="1.1" />
      <path d="M6 8.4h4.6M6 11.6h3.2" stroke="#8f5a2c" strokeWidth="0.9" strokeLinecap="round" />
      <ellipse cx="14.6" cy="10" rx="2.5" ry="3.4" fill="#ecc18c" stroke="#8f5a2c" strokeWidth="1.1" />
      <ellipse cx="14.6" cy="10" rx="1.1" ry="1.6" fill="none" stroke="#c28e55" strokeWidth="0.9" />
    </svg>
  );
}

function WarmIcon() {
  return (
    <svg className="isl-ico is-warm" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M9 2.4c.7 3.9 2.2 5.4 6.1 6.1-3.9.7-5.4 2.2-6.1 6.1-.7-3.9-2.2-5.4-6.1-6.1C6.8 7.8 8.3 6.3 9 2.4Z"
        fill="#ff9a3d"
        stroke="#e9791c"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M15.2 12.4c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5Z"
        fill="#ffc46b"
      />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg className="isl-ico is-star" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M10 2.5l2.3 4.7 5.2.8-3.8 3.7.9 5.2L10 14.4l-4.6 2.5.9-5.2L2.5 8l5.2-.8L10 2.5Z"
        fill="#ff5c97"
        stroke="#e03879"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ---------- 하단 액션 아이콘 (24×24, 선은 currentColor) ---------- */

function BuildIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 20l7.6-7.6" />
      <path d="M12.6 5.4l3.1-3.1 1.7 1.7-.9 2.7 2.7 2.7 3-1 1.6 1.6-3.3 3.3-7.9-7.9Z" fill="currentColor" fillOpacity=".14" />
    </svg>
  );
}

function StaffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="3.4" fill="currentColor" fillOpacity=".14" />
      <path d="M5 20c.7-3.7 3.4-5.8 7-5.8s6.3 2.1 7 5.8" />
    </svg>
  );
}

function MarketingIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 10.4v3.2l3.2.6V9.8L4 10.4Z" fill="currentColor" fillOpacity=".14" />
      <path d="M7.2 9.8L18 5v14L7.2 14.2V9.8Z" fill="currentColor" fillOpacity=".14" />
      <path d="M9.6 15.4l1 3.4 2.6-.7-1-3.1" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M9.5 4.5H4.5v5M14.5 4.5h5v5M14.5 19.5h5v-5M9.5 19.5H4.5v-5" />
      <path d="M4.5 4.5l5.6 5.6M19.5 4.5l-5.6 5.6M19.5 19.5l-5.6-5.6M4.5 19.5l5.6-5.6" />
    </svg>
  );
}
