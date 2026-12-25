import { useEffect, useRef, useState } from 'react';
import { IconClose } from './Icons';
import { ChangelogBody } from './ChangelogDialog';
import { INFO_DOCS, type InfoKind } from '../data/info';
import { useI18n } from '../lib/i18n';

interface InfoDialogProps {
  /** 처음 열 문서 */
  initial: InfoKind;
  /** 변경이력 탭도 함께 보여 줄지 — 사이드 패널 `서비스 소개`에서 열 때만 켠다 */
  withChangelog?: boolean;
  onClose: () => void;
}

type InfoTab = InfoKind | 'changelog';

/** 탭 이름은 짧게 — 네 탭이 한 줄에 들어가야 한다. */
const TAB_LABELS: Record<InfoTab, string> = {
  about: '서비스 소개',
  privacy: '개인정보',
  terms: '이용약관',
  changelog: '변경이력',
};

/**
 * 서비스 소개·개인정보처리방침·이용약관(·변경이력)을 탭으로 모아 앱 안에서 바로 보는 팝업.
 * (같은 내용의 정적 페이지는 Google OAuth 브랜딩용으로 public/ 에 그대로 둔다.)
 */
export default function InfoDialog({ initial, withChangelog = false, onClose }: InfoDialogProps) {
  const { t } = useI18n();
  const [kind, setKind] = useState<InfoTab>(initial);
  const doc = kind === 'changelog' ? null : INFO_DOCS[kind];
  const tabs: InfoTab[] = withChangelog
    ? ['about', 'privacy', 'terms', 'changelog']
    : ['about', 'privacy', 'terms'];
  const bodyRef = useRef<HTMLDivElement>(null);

  // 탭을 바꾸면 본문은 맨 위부터 보여 준다.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [kind]);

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
      <div className="dialog info-dialog" role="dialog" aria-modal="true" aria-labelledby="infoTitle">
        <div className="invite-head">
          <h3 id="infoTitle">{doc ? t(doc.title) : t('변경이력')}</h3>
          <button className="icon-btn" type="button" aria-label={t('닫기')} onClick={onClose}>
            <IconClose />
          </button>
        </div>

        <div className="info-tabs" role="tablist" aria-label={t('안내 문서')}>
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={kind === tab}
              className={kind === tab ? 'info-tab is-on' : 'info-tab'}
              onClick={() => setKind(tab)}
            >
              {t(TAB_LABELS[tab])}
            </button>
          ))}
        </div>

        <div className="info-body" role="tabpanel" aria-label={doc ? t(doc.label) : t('변경이력')} ref={bodyRef}>
          {doc === null ? <ChangelogBody /> : null}
          {doc?.meta ? <p className="info-meta">{doc.meta}</p> : null}
          {doc?.sections.map((section, index) => (
            <section className="info-section" key={`${kind}-${index}`}>
              {section.heading ? <h4>{section.heading}</h4> : null}
              {section.paragraphs?.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {section.list ? (
                <ul>
                  {section.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
              {section.table ? (
                <div className="info-table-wrap">
                  <table className="info-table">
                    <thead>
                      <tr>
                        {section.table.head.map((cell) => (
                          <th key={cell}>{cell}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row) => (
                        <tr key={row.join('|')}>
                          {row.map((cell) => (
                            <td key={cell}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ))}
        </div>

        <div className="dr-form-row info-actions">
          <button className="dr-save" type="button" onClick={onClose}>
            {t('확인')}
          </button>
        </div>
      </div>
    </div>
  );
}
