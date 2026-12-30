import { IconClose } from './Icons';
import { useI18n } from '../lib/i18n';
import { ENDING, FESTIVAL } from '../lib/island/dummy';

/**
 * 봉봉 아일랜드 Phase 3 — 시트 밖의 팝업·오버레이 (더미, GDD §13-2 ③).
 *
 *  - FestivalBanner: 캔버스 위 왼쪽에 뜨는 계절 축제 배너 (🌸 벚꽃야시장 · 21~22일 · D-9)
 *  - EndingScreen: 1회차 엔딩 성적표 전체 화면 (Lv.7 · ★4.8 · 누적 5,214명 · [뉴게임+ 시작])
 *  - IslandToast: 자원 바 아래 한 줄 경고·안내 자리 (예: "다음 단계에서 실제로 동작해요")
 *
 * 셋 다 화면 자리만 보여 주는 더미이고, 실제 축제·정산·엔딩 판정은 없다.
 */

/* ---------- 축제 배너 ---------- */

export function FestivalBanner({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <div className="isl-festival" role="status">
      <span className="isl-fest-emoji" aria-hidden="true">{FESTIVAL.emoji}</span>
      <div className="isl-fest-text">
        <b>{t(FESTIVAL.name)}</b>
        <span>{t(FESTIVAL.when)}</span>
      </div>
      <span className="isl-fest-d" aria-label={t('축제까지 {d}', { d: FESTIVAL.dday })}>{FESTIVAL.dday}</span>
      <button type="button" className="isl-fest-x" aria-label={t('축제 배너 닫기')} onClick={onClose}>
        <IconClose />
      </button>
    </div>
  );
}

/* ---------- 엔딩 성적표 (전체 화면) ---------- */

export function EndingScreen({ onClose, onToast }: { onClose: () => void; onToast: (text: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="isl-ending" role="dialog" aria-modal="true" aria-labelledby="islEndingTitle">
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
    </div>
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
