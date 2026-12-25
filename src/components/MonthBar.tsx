import { IconChevron } from './Icons';
import { monthText } from '../lib/format';
import { useI18n } from '../lib/i18n';

interface MonthBarProps {
  month: string;
  onPrev: () => void;
  onNext: () => void;
}

/** ‹ 2026년 12월 › — 한 달씩 옮겨 본다. */
export default function MonthBar({ month, onPrev, onNext }: MonthBarProps) {
  const { t } = useI18n();
  return (
    <section className="card month" role="group" aria-label={t('월 이동')}>
      <button className="month-btn" type="button" aria-label={t('이전 달')} onClick={onPrev}>
        <IconChevron className="flip" />
      </button>
      <div className="month-label">{monthText(month)}</div>
      <button className="month-btn" type="button" aria-label={t('다음 달')} onClick={onNext}>
        <IconChevron />
      </button>
    </section>
  );
}
