import { useEffect } from 'react';
import { IconClose } from './Icons';
import { CHANGELOG } from '../data/changelog';
import { APP_VERSION } from '../lib/version';

interface ChangelogDialogProps {
  onClose: () => void;
}

/** 사이드 서랍 아래 `변경이력` 이 여는 릴리즈 노트. */
export default function ChangelogDialog({ onClose }: ChangelogDialogProps) {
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
      <button className="backdrop" type="button" aria-label="닫기" onClick={onClose} />
      <div className="dialog changelog-dialog" role="dialog" aria-modal="true" aria-labelledby="changelogTitle">
        <div className="invite-head">
          <h3 id="changelogTitle">변경이력</h3>
          <button className="icon-btn" type="button" aria-label="닫기" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <p>버전별로 무엇이 달라졌는지 모아 두었어요. 지금은 {APP_VERSION}을 쓰고 있어요.</p>

        <ol className="cl-list">
          {CHANGELOG.map((entry, index) => (
            <li className="cl-entry" key={entry.version}>
              <div className="cl-head">
                <b>{entry.version}</b>
                {index === 0 ? <span className="cl-now">지금</span> : null}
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

        <p className="invite-note">자세한 기록은 저장소의 CHANGELOG.md 에도 있어요.</p>
      </div>
    </div>
  );
}
