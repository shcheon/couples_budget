import MoneyBag from './MoneyBag';

interface LoadingScreenProps {
  /** 하는 일을 한 줄로 (기본: 장부를 펴는 중…) */
  label?: string;
  /** 사라질 때는 부드럽게 흐려진다. */
  leaving?: boolean;
}

/**
 * 인증을 확인하거나 가계부 목록을 불러오는 동안 보여 주는 화면.
 * '첫 가계부 만들기' 같은 빈 화면이 잠깐 스쳐 지나가지 않도록,
 * 준비가 끝날 때까지 이 화면만 보여 준다.
 */
export default function LoadingScreen({ label = '장부를 펴는 중…', leaving }: LoadingScreenProps) {
  return (
    <div className={`boot${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <span className="boot-bag">
        <MoneyBag />
      </span>
      <p className="boot-label">{label}</p>
      <span className="boot-bar" aria-hidden="true">
        <span />
      </span>
      <p className="boot-hint">살림 기록을 가져오고 있어요</p>
    </div>
  );
}
