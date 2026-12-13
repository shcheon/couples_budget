import { initialOf, personTone, shortEmail } from '../lib/people';

interface SettingsViewProps {
  myName: string;
  email: string;
  push: {
    supported: boolean;
    hasKey: boolean;
    on: boolean;
    busy: boolean;
    /** 테스트 알림을 보내는 중인지 */
    testing: boolean;
    note: string | null;
  };
  onTogglePush: (next: boolean) => void;
  onTestPush: () => void;
  onSignOut: () => void;
}

/**
 * My Page — 내 계정(이메일)과 푸시 알림(+테스트 알림), 로그아웃만.
 * 푸시 알림 스위치와 로그아웃은 이 화면에만 있다(사이드 메뉴에는 없다).
 * 가계부 권한 관리는 각 가계부의 `초대`(사람+) 창에서 하고,
 * 서비스 소개·약관·변경이력은 사이드 패널 맨 아래에 있습니다.
 */
export default function SettingsView({
  myName,
  email,
  push,
  onTogglePush,
  onTestPush,
  onSignOut,
}: SettingsViewProps) {
  const pushDisabled = push.busy || !push.supported || !push.hasKey;

  return (
    <>
      <section className="card set-card" aria-label="내 계정">
        <div className="set-me">
          <span className={`av av-lg av-${personTone(myName)}`} aria-hidden="true">
            {initialOf(myName)}
          </span>
          <span className="set-me-txt">
            <b>{myName}</b>
            <i>{shortEmail(email)}</i>
          </span>
        </div>
      </section>

      <section className="card set-card" aria-label="알림">
        <div className="set-head">
          <h2>알림</h2>
          <label className={push.on ? 'switch is-on' : 'switch'}>
            <input
              type="checkbox"
              role="switch"
              aria-label="웹 푸시 알림"
              checked={push.on}
              disabled={pushDisabled}
              onChange={(event) => onTogglePush(event.target.checked)}
            />
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
          </label>
        </div>
        <p className="set-line">
          {push.on
            ? '이 기기로 새 내역 알림을 받아요.'
            : '켜면 함께 쓰는 사람이 내역을 넣었을 때 이 기기로 알림이 와요.'}
        </p>
        {!push.hasKey ? (
          <p className="set-note is-warn">VAPID 키 설정 후 활성화됩니다.</p>
        ) : null}
        {!push.supported ? (
          <p className="set-note is-warn">이 브라우저는 웹 푸시를 지원하지 않아요.</p>
        ) : null}
        {push.note ? <p className="set-note">{push.note}</p> : null}
        {push.on ? (
          <button
            className="set-test"
            type="button"
            onClick={onTestPush}
            disabled={push.busy || push.testing}
          >
            {push.testing ? '보내는 중…' : '테스트 알림 보내기'}
          </button>
        ) : null}
      </section>

      <button className="set-signout" type="button" onClick={onSignOut}>
        로그아웃
      </button>
    </>
  );
}
