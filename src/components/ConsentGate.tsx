import { useState } from 'react';
import InfoDialog from './InfoDialog';
import PiggyBank from './PiggyBank';
import type { InfoKind } from '../data/info';
import { useI18n } from '../lib/i18n';

interface ConsentGateProps {
  email: string;
  onAgree: () => void;
  onDecline: () => void;
}

/**
 * 로그인에 성공한 뒤, 이 계정으로 아직 동의 기록이 없을 때 한 번 보여 주는 화면.
 * 개인정보처리방침과 이용약관을 확인하고 `동의하고 시작하기`를 누르면 장부로 들어간다.
 */
export default function ConsentGate({ email, onAgree, onDecline }: ConsentGateProps) {
  const { t } = useI18n();
  const [agree, setAgree] = useState(false);
  const [info, setInfo] = useState<InfoKind | null>(null);

  return (
    <div className="consent">
      <div className="consent-card" role="dialog" aria-modal="true" aria-labelledby="consentTitle">
        <span className="consent-bag">
          <PiggyBank />
        </span>
        <h1 id="consentTitle">{t('시작하기 전에 확인해 주세요')}</h1>
        <p className="consent-sub">
          {t('{email} 계정으로 들어왔어요. 리치봉봉을 쓰려면 아래 두 문서를 한 번 확인해 주세요.', { email })}
        </p>

        <ul className="consent-points">
          <li>
            <b>{t('무엇을 받나요')}</b>
            <span>{t('Google 로그인의 이메일·이름(프로필). 일정관리를 연결할 때만 캘린더 일정 권한을 따로 물어봐요.')}</span>
          </li>
          <li>
            <b>{t('어디에 쓰나요')}</b>
            <span>{t('함께 쓰는 가계부의 내역·일정을 저장하고 보여 주는 데만 써요. 광고나 판매에는 쓰지 않아요.')}</span>
          </li>
          <li>
            <b>{t('어디에 두나요')}</b>
            <span>{t('Supabase(Postgres)에 저장하고, 그 가계부 멤버만 읽고 쓸 수 있게 막아 두었어요.')}</span>
          </li>
          <li>
            <b>{t('언제 지울 수 있나요')}</b>
            <span>{t('기록은 앱에서 직접 지울 수 있고, 가계부에서 나가면 더 이상 볼 수 없어요.')}</span>
          </li>
        </ul>

        <div className="consent-links">
          <button type="button" onClick={() => setInfo('privacy')}>
            {t('개인정보처리방침 보기')}
          </button>
          <button type="button" onClick={() => setInfo('terms')}>
            {t('서비스 이용약관 보기')}
          </button>
        </div>

        <label className="consent-check">
          <input
            type="checkbox"
            checked={agree}
            onChange={(event) => setAgree(event.target.checked)}
          />
          <span>
            {t('개인정보처리방침과 서비스 이용약관을 확인했고, 이에 동의합니다. (필수)')}
          </span>
        </label>

        <button className="save-btn consent-agree" type="button" disabled={!agree} onClick={onAgree}>
          {t('동의하고 시작하기')}
        </button>
        <button className="consent-decline" type="button" onClick={onDecline}>
          {t('동의하지 않고 나가기')}
        </button>
      </div>
      {info ? <InfoDialog initial={info} onClose={() => setInfo(null)} /> : null}
    </div>
  );
}
