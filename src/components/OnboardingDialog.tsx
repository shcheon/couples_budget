import { useEffect, type ReactElement } from 'react';
import PiggyBank from './PiggyBank';
import { IconCalendar, IconMenu, IconPlus, IconUsers } from './Icons';
import { useI18n } from '../lib/i18n';

interface OnboardingDialogProps {
  onDone: () => void;
}

const TIPS: { icon: ReactElement; titleKey: string; bodyKey: string }[] = [
  {
    icon: <IconPlus />,
    titleKey: '내역은 + 로',
    bodyKey: '오른쪽 아래 + 버튼을 누르면 아래에서 추가 시트가 올라와 지출·수입을 한 줄로 남길 수 있어요.',
  },
  {
    icon: <IconCalendar />,
    titleKey: '날짜를 누르면 그 날 세부 내역',
    bodyKey: '지출 달력에서 날짜를 누르면 그 날 내역이 달력 바로 아래에 나옵니다. 한 번 더 누르면 이 달 전체로 돌아와요.',
  },
  {
    icon: <IconUsers />,
    titleKey: '함께 쓰기',
    bodyKey: '오른쪽 위 초대(사람+) 아이콘으로 이메일 초대·권한을, 오른쪽 아래 공유 버튼으로 1시간 보기 링크를 만들어요.',
  },
  {
    icon: <IconMenu />,
    titleKey: '메뉴는 다섯 칸',
    bodyKey: '왼쪽 메뉴(또는 화면 왼쪽 가장자리에서 오른쪽으로 쓸기) → ① 가계부 · ② 일정관리 · ③ 2세 계획 준비 · ④ 여행계획 · ⑤ 설정 으로 이동해요.',
  },
];

/**
 * 약관 동의 뒤, 그 계정으로 처음 들어왔을 때 한 번만 보여 주는 사용 안내.
 */
export default function OnboardingDialog({ onDone }: OnboardingDialogProps) {
  const { t } = useI18n();
  useEffect(() => {
    document.body.classList.add('is-locked');
    return () => document.body.classList.remove('is-locked');
  }, []);

  return (
    <div
      className="onboarding"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboardingTitle"
      onClick={(event) => {
        /* 카드 바깥을 누르면 시작하기와 같이 닫는다 */
        if (event.target === event.currentTarget) onDone();
      }}
    >
      <div className="onboarding-card">
        <span className="consent-bag">
          <PiggyBank />
        </span>
        <h1 id="onboardingTitle">{t('처음 오셨네요!')}</h1>
        <p className="onboarding-sub">{t('세 가지만 알면 바로 시작할 수 있어요.')}</p>

        <ul className="onboarding-list">
          {TIPS.map((tip) => (
            <li key={tip.titleKey}>
              <span className="ob-ico" aria-hidden="true">
                {tip.icon}
              </span>
              <span className="ob-txt">
                <b>{t(tip.titleKey)}</b>
                <i>{t(tip.bodyKey)}</i>
              </span>
            </li>
          ))}
        </ul>

        <button className="save-btn onboarding-start" type="button" onClick={onDone}>
          {t('시작하기')}
        </button>
        <p className="onboarding-foot">{t('이 안내는 다시 보이지 않아요.')}</p>
      </div>
    </div>
  );
}
