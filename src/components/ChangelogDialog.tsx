import { useEffect } from 'react';
import { IconClose } from './Icons';
import { CHANGELOG } from '../data/changelog';
import { APP_VERSION } from '../lib/version';
import { useI18n } from '../lib/i18n';

interface ChangelogDialogProps {
  onClose: () => void;
}

/** 변경이력 본문 — 서비스 소개 팝업의 `변경이력` 탭과 아래 팝업이 함께 쓴다. */
export function ChangelogBody() {
  const { t } = useI18n();
  return (
    <>
      <p>{t('버전별로 무엇이 달라졌는지 모아 두었어요. 지금은 {version}을 쓰고 있어요.', { version: APP_VERSION })}</p>

      <ol className="cl-list">
        {CHANGELOG.map((entry, index) => (
          <li className="cl-entry" key={entry.version}>
            <div className="cl-head">
              <b>{entry.version}</b>
              {index === 0 ? <span className="cl-now">{t('지금')}</span> : null}
              <span className="cl-date">{entry.date}</span>
            </div>
            <p className="cl-title">{entry.title}</p>
            <ul className="cl-items">
              {entry.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <p className="invite-note">{t('오래된 버전은 날짜별로 묶어 핵심만 보여 줘요.')}</p>
    </>
  );
}

/** 변경이력만 따로 여는 릴리즈 노트 팝업. */
export default function ChangelogDialog({ onClose }: ChangelogDialogProps) {
  const { t } = useI18n();
  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="dialog-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={onClose} />
      <div className="dialog changelog-dialog" role="dialog" aria-modal="true" aria-labelledby="changelogTitle">
        <div className="invite-head">
          <h3 id="changelogTitle">{t('변경이력')}</h3>
          <button className="icon-btn" type="button" aria-label={t('닫기')} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <ChangelogBody />
      </div>
    </div>
  );
}
