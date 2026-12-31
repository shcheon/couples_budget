import { IconClose } from './Icons';
import { useI18n } from '../lib/i18n';
import { ENDING } from '../lib/island/dummy';

/**
 * 봉봉 아일랜드 — 가장자리 배너·엔딩 트레이·토스트 (GDD §13-2 v3.16, 팝업 없음) + Phase 9 실축제 배너.
 *
 *  - FestivalBanner: 캔버스 왼쪽에 뜨는 계절 축제 배너 — Phase 9 부터 실제 날짜(state.time)에서 계산한
 *    계절 축제를 보여 준다 (평소 D-day 카운트다운 · 21~22일에는 '오늘' 활성 축제 모드)
 *  - EndingScreen: 1회차 엔딩 성적표 도크 트레이 (더미 — Phase 10)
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

/* ---------- 엔딩 성적표 (도크 트레이) ---------- */

export function EndingScreen({ onClose, onToast }: { onClose: () => void; onToast: (text: string) => void }) {
  const { t } = useI18n();
  return (
    <section className="isl-ending isl-ending-tray" aria-labelledby="islEndingTitle">
      <div className="isl-ending-inner">
        <button type="button" className="isl-ending-x" aria-label={t('닫기')} onClick={onClose}>
          <IconClose />
        </button>

        <span className="isl-ending-trophy" aria-hidden="true">🏆</span>
        <p className="isl-ending-kicker">{t('1회차 엔딩')}</p>
        <h2 id="islEndingTitle">{t('봉봉 섬')}</h2>
        <p className="isl-ending-line">
          {ENDING.level} · {ENDING.rating} · {t('누적 {n}명', { n: ENDING.visitors })}
        </p>

        <div className="isl-ending-tiles">
          <div className="isl-ending-tile">
            <span>{t('섬 레벨')}</span>
            <b>{ENDING.level}</b>
            <small>{t(ENDING.levelName)}</small>
          </div>
          <div className="isl-ending-tile">
            <span>{t('섬 평판')}</span>
            <b>{ENDING.rating}</b>
            <small>{t('★4.7 이상 달성')}</small>
          </div>
          <div className="isl-ending-tile">
            <span>{t('누적 관광객')}</span>
            <b>{ENDING.visitors}{t('명')}</b>
            <small>{t('5,000명 이상')}</small>
          </div>
        </div>

        <ul className="isl-ending-goals">
          {ENDING.goals.map((goal) => (
            <li key={goal}>
              <i aria-hidden="true">✓</i>
              <span>{t(goal)}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="isl-btn is-primary isl-ending-cta"
          onClick={() => onToast(t('다음 단계에서 실제로 동작해요'))}
        >
          {t('뉴게임+ 시작')}
        </button>
        <p className="isl-ending-note">{t('이 성적표는 미리보기 · 엔딩 조건을 모두 채우면 떠요')}</p>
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
