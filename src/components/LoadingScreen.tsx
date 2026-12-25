import PiggyBank from './PiggyBank';
import { useI18n } from '../lib/i18n';

interface LoadingScreenProps {
  /** 사라질 때는 부드럽게 흐려진다. */
  leaving?: boolean;
}

/**
 * 인증을 확인하거나 가계부 목록을 불러오는 동안 보여 주는 화면.
 * '첫 가계부 만들기' 같은 빈 화면이 잠깐 스쳐 지나가지 않도록,
 * 준비가 끝날 때까지 이 화면만 보여 준다.
 * 단계가 바뀌어도 문구는 '로딩중' 한 줄만 둔다.
 */
export default function LoadingScreen({ leaving }: LoadingScreenProps) {
  const { t } = useI18n();
  return (
    <div className={`boot${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <span className="boot-bag">
        <PiggyBank />
      </span>
      <p className="boot-label">{t('로딩중')}</p>
      <span className="boot-bar" aria-hidden="true">
        <span />
      </span>
    </div>
  );
}
