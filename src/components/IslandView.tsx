import { useI18n } from '../lib/i18n';
import { IconMenu } from './Icons';

/**
 * 봉봉 아일랜드 — Phase 1 화면 뼈대 (`docs/BONGBONG_ISLAND_PHASES.md` · GDD §13-2).
 *
 * 이 단계에서는 화면 자리만 잡는다. 날짜·시계·배속·자원 숫자는 전부 더미 표시이고,
 * 섬 캔버스는 플레이스홀더, 하단 버튼은 눌러도 하는 일이 없다.
 * 섬 그리기(Phase 2), 시트(Phase 3), 시간·자원 로직(Phase 5), 저장(Phase 4)은 아직 붙이지 않는다.
 */

interface IslandViewProps {
  /** 상단 바 ☰ — 리치봉봉 사이드 메뉴(서랍)를 연다 */
  onOpenMenu: () => void;
}

/** Phase 1 더미 값 — 화면 자리만 채운다 (실제 계산·저장 없음) */
const DUMMY = {
  day: '봄 12일',
  time: '14:30',
  coin: '12,480',
  material: '320',
  warmth: '86',
  rating: '4.8',
} as const;

const SPEEDS = ['1x', '2x', '4x'] as const;

export default function IslandView({ onOpenMenu }: IslandViewProps) {
  const { t } = useI18n();

  return (
    <section className="isl" aria-label={t('봉봉 아일랜드')}>
      {/* ① 상단 바 48px — ☰ · 날짜 · 시계 · 재생/배속 (더미) */}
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
          <span className="isl-day">{t(DUMMY.day)}</span>
          <span className="isl-clock">{DUMMY.time}</span>
        </div>

        <div className="isl-speed" role="group" aria-label={t('배속')}>
          <span className="isl-play" aria-hidden="true">
            <svg viewBox="0 0 12 12" focusable="false">
              <path d="M3.2 2.2v7.6L9.8 6 3.2 2.2Z" fill="currentColor" />
            </svg>
          </span>
          {SPEEDS.map((speed, index) => (
            <span key={speed} className={index === 0 ? 'isl-speed-pill is-on' : 'isl-speed-pill'}>
              {speed}
            </span>
          ))}
        </div>
      </header>

      {/* ② 자원 바 36px — 코인 · 자재 · 온기 · 평판 (더미 숫자) */}
      <div className="isl-res" role="group" aria-label={t('자원')}>
        <span className="isl-res-item" aria-label={`${t('코인')} ${DUMMY.coin}`}>
          <CoinIcon />
          <b>{DUMMY.coin}</b>
        </span>
        <span className="isl-res-item" aria-label={`${t('자재')} ${DUMMY.material}`}>
          <WoodIcon />
          <b>{DUMMY.material}</b>
        </span>
        <span className="isl-res-item" aria-label={`${t('온기')} ${DUMMY.warmth}`}>
          <WarmIcon />
          <b>{DUMMY.warmth}</b>
        </span>
        <span className="isl-res-item" aria-label={`${t('평판')} ${DUMMY.rating}`}>
          <StarIcon />
          <b>{DUMMY.rating}</b>
        </span>
      </div>

      {/* ③ 섬 캔버스 자리 — Phase 2에서 이 자리에 아이소메트릭 섬이 그려진다 */}
      <div className="isl-canvas">
        <div className="isl-placeholder" role="note">
          <span className="isl-ph-title">{t('섬 화면 자리')}</span>
          <span className="isl-ph-sub">{t('다음 단계에서 이 자리에 섬이 그려져요')}</span>
        </div>
      </div>

      {/* ④ 하단 액션 바 64px — 건설 · 직원 · 마케팅 · 확장 (Phase 1: 눌러도 동작 없음) */}
      <nav className="isl-actions" aria-label={t('봉봉 아일랜드 메뉴')}>
        <button className="isl-action" type="button">
          <span className="isl-act-ico is-build" aria-hidden="true">
            <BuildIcon />
          </span>
          <span className="isl-act-label">{t('건설')}</span>
        </button>
        <button className="isl-action" type="button">
          <span className="isl-act-ico is-staff" aria-hidden="true">
            <StaffIcon />
          </span>
          <span className="isl-act-label">{t('직원')}</span>
        </button>
        <button className="isl-action" type="button">
          <span className="isl-act-ico is-marketing" aria-hidden="true">
            <MarketingIcon />
          </span>
          <span className="isl-act-label">{t('마케팅')}</span>
        </button>
        <button className="isl-action" type="button">
          <span className="isl-act-ico is-expand" aria-hidden="true">
            <ExpandIcon />
          </span>
          <span className="isl-act-label">{t('확장')}</span>
        </button>
      </nav>
    </section>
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
