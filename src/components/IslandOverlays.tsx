import { IconClose } from './Icons';
import { useI18n } from '../lib/i18n';
import { EXPANSION, PERKS } from '../lib/island/dummy';
import { ENDING_LEVEL, endingStatus, perkLevel, PERK_MAX_LEVEL } from '../lib/island/catalog';
import type { IslandState, PerkId } from '../lib/island/types';

/**
 * 봉봉 아일랜드 — 가장자리 배너·엔딩 트레이·토스트 (GDD §13-2 v3.16, 팝업 없음) + Phase 9 실축제 배너
 * + Phase 10 실제 엔딩 성적표 · 봉봉 스타 특전 트리 · 뉴게임+.
 *
 *  - FestivalBanner: 캔버스 왼쪽에 뜨는 계절 축제 배너 — 실제 날짜(state.time)에서 계산
 *  - EndingScreen: 1회차 엔딩 성적표 도크 트레이 — Phase 10 부터 실제 상태(Lv·★·누적 관광객)와
 *    봉봉 스타(⭐) 특전 트리(6종 · 레벨 0~2 · 별 1개로 강화) · 뉴게임+ 시작을 보여 준다.
 *    `preview` 면 미리보기(견본 수치 · 버튼은 안내 토스트)
 *  - IslandToast: 자원 바 아래 한 줄 경고·안내 자리
 */

/* ---------- 축제 배너 ---------- */

export interface FestivalBannerProps {
  emoji: string;
  /** 번역된 축제 이름 */
  name: string;
  /** 번역된 안내 문구 (예: '21~22일 개최 · 재고 준비!') */
  when: string;
  /** 오른쪽 배지 (D-9 · 오늘) */
  badge: string;
  /** 오늘이 축제일(21~22일)인지 */
  active: boolean;
  onClose: () => void;
}

export function FestivalBanner({ emoji, name, when, badge, active, onClose }: FestivalBannerProps) {
  const { t } = useI18n();
  return (
    <div className={active ? 'isl-festival is-active' : 'isl-festival'} role="status" data-festival={active ? '1' : '0'}>
      <span className="isl-fest-emoji" aria-hidden="true">{emoji}</span>
      <div className="isl-fest-text">
        <b>{name}</b>
        <span>{when}</span>
      </div>
      <span className="isl-fest-d" aria-label={t('축제까지 {d}', { d: badge })}>{badge}</span>
      <button type="button" className="isl-fest-x" aria-label={t('축제 배너 닫기')} onClick={onClose}>
        <IconClose />
      </button>
    </div>
  );
}

/* ---------- 축제 시작 중앙 타이틀 (팝업 아님 · 터치 통과 · 잠깐 떴다 사라짐) ---------- */

export function FestivalTitle({ emoji, name }: { emoji: string; name: string }) {
  const { t } = useI18n();
  return (
    <div className="isl-fest-title" role="status" aria-label={t('{name} 시작!', { name })}>
      <span className="isl-fest-title-emoji" aria-hidden="true">{emoji}</span>
      <b>{t('{name} 시작!', { name })}</b>
    </div>
  );
}

/* ---------- 엔딩 성적표 (도크 트레이) — Phase 10 실제 엔딩 + 봉봉 스타 특전 트리 ---------- */

export interface EndingScreenProps {
  state: IslandState;
  /** 미리보기(견본)인지 — 실제 엔딩이면 false */
  preview: boolean;
  onClose: () => void;
  onToast: (text: string) => void;
  /** 뉴게임+ 시작 — 별·특전·회차를 들고 새 섬으로 */
  onNewGamePlus: () => void;
  /** 봉봉 스타 1개로 특전 강화 */
  onSpendStar: (perkId: PerkId) => void;
}

/** 미리보기 견본 수치 (Phase 3 더미 — 실제 엔딩 조건과 같은 숫자) */
const PREVIEW_RATING = '★4.8';
const PREVIEW_VISITORS = 5214;

export function EndingScreen({ state, preview, onClose, onToast, onNewGamePlus, onSpendStar }: EndingScreenProps) {
  const { t } = useI18n();
  const status = endingStatus(state);
  const level = preview ? ENDING_LEVEL : state.island.level;
  const rating = preview ? PREVIEW_RATING : `★${state.resources.reputation.toFixed(1)}`;
  const visitors = preview ? PREVIEW_VISITORS : state.sim.totalGuests;
  const levelName = EXPANSION[Math.min(EXPANSION.length - 1, Math.max(0, level - 1))].name;
  const goals = preview
    ? status.goals.map((goal) => ({ ...goal, done: true }))
    : status.goals;
  const stars = state.meta.stars;
  const round = state.meta.round;
  const atMaxRound = round >= 99;

  return (
    <section className="isl-ending isl-ending-tray" aria-labelledby="islEndingTitle" data-ending={preview ? 'preview' : 'real'}>
      <div className="isl-ending-inner">
        <button type="button" className="isl-ending-x" aria-label={t('닫기')} onClick={onClose}>
          <IconClose />
        </button>

        <span className="isl-ending-trophy" aria-hidden="true">🏆</span>
        <p className="isl-ending-kicker">{preview ? t('1회차 엔딩') : t('엔딩 달성 · {n}회차', { n: round })}</p>
        <h2 id="islEndingTitle">{t('봉봉 섬')}</h2>
        <p className="isl-ending-line">
          Lv.{level} · {rating} · {t('누적 {n}명', { n: visitors.toLocaleString('ko-KR') })}
        </p>

        <div className="isl-ending-tiles">
          <div className="isl-ending-tile">
            <span>{t('섬 레벨')}</span>
            <b>Lv.{level}</b>
            <small>{t(levelName)}</small>
          </div>
          <div className="isl-ending-tile">
            <span>{t('섬 평판')}</span>
            <b>{rating}</b>
            <small>{t('★4.7 이상 달성')}</small>
          </div>
          <div className="isl-ending-tile">
            <span>{t('누적 관광객')}</span>
            <b>{visitors.toLocaleString('ko-KR')}{t('명')}</b>
            <small>{t('5,000명 이상')}</small>
          </div>
        </div>

        <ul className="isl-ending-goals">
          {goals.map((goal) => (
            <li key={goal.key} className={goal.done ? undefined : 'is-off'} data-goal={goal.key} data-done={goal.done ? '1' : '0'}>
              <i aria-hidden="true">{goal.done ? '✓' : '·'}</i>
              <span>{t(goal.label)}</span>
            </li>
          ))}
        </ul>

        {/* Phase 10 — 봉봉 스타(⭐) 영구 특전 6종 · 별 1개로 강화 (0 → 1 → 2) */}
        <div className="isl-stars-row">
          <span className="isl-stars-pill" aria-label={`${t('봉봉 스타')} ${stars}`} data-stars={stars}>
            ⭐ {t('봉봉 스타')} <b>{stars}</b>
          </span>
          <small className="isl-stars-note">{t('⭐ 1개로 특전을 강화해요 · 새 섬으로 이어져요')}</small>
        </div>
        <ul className="isl-perk-list">
          {PERKS.map((perk) => {
            const id = perk.id as PerkId;
            const lv = perkLevel(state, id);
            const maxed = lv >= PERK_MAX_LEVEL;
            const canUpgrade = !preview && stars > 0 && !maxed;
            return (
              <li key={id} className={`isl-perk is-lv${lv}`} data-perk={id} data-perk-lv={lv}>
                <span className="isl-perk-emoji" aria-hidden="true">{perk.emoji}</span>
                <div className="isl-perk-mid">
                  <b className="isl-perk-name">{t(perk.name)}</b>
                  <span className="isl-perk-effect">{t(lv >= 1 ? perk.effect2 : perk.effect)}</span>
                </div>
                <span className="isl-perk-pips" aria-hidden="true">
                  {Array.from({ length: PERK_MAX_LEVEL }, (_, index) => (
                    <i key={index} className={index < lv ? 'is-on' : undefined} />
                  ))}
                </span>
                <button
                  type="button"
                  className={canUpgrade ? 'isl-mini-btn is-perk' : 'isl-mini-btn is-off is-perk'}
                  data-perk-up={id}
                  disabled={preview ? false : !canUpgrade}
                  onClick={() => {
                    if (preview) onToast(t('이 성적표는 미리보기 · 엔딩 조건을 모두 채우면 떠요'));
                    else if (maxed) onToast(t('최고'));
                    else if (stars <= 0) onToast(t('봉봉 스타가 부족해요'));
                    else onSpendStar(id);
                  }}
                >
                  {maxed ? t('최고') : `⭐ ${t('강화')}`}
                </button>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          className="isl-btn is-primary isl-ending-cta"
          data-newgame-plus="1"
          disabled={atMaxRound}
          onClick={() => {
            if (preview) onToast(t('이 성적표는 미리보기 · 엔딩 조건을 모두 채우면 떠요'));
            else onNewGamePlus();
          }}
        >
          {t('뉴게임+ 시작')}
        </button>
        <p className="isl-ending-note">
          {preview
            ? t('이 성적표는 미리보기 · 엔딩 조건을 모두 채우면 떠요')
            : t('새 섬은 건설·확장 비용 +{n}% · 별·특전은 그대로 이어져요', {
                n: Math.min(50, Math.round((Math.min(50, 10 * round) / 100) * 100)),
              })}
        </p>
        {!preview && state.meta.endings > 0 ? (
          <p className="isl-ending-note" data-endings={state.meta.endings}>
            {t('엔딩 달성 {n}회 · 봉봉 스타 ⭐ {s}', { n: state.meta.endings, s: stars })}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/* ---------- 한 줄 토스트 ---------- */

export function IslandToast({ text }: { text: string }) {
  return (
    <p className="isl-toast" role="status" aria-live="polite">
      {text}
    </p>
  );
}
