import { initialOf, personTone, shortEmail } from '../lib/people';
import { roleHelp } from '../lib/roles';
import { APP_VERSION } from '../lib/version';
import type { InfoKind } from '../data/info';
import type { MemberRole } from '../types';

interface SettingsViewProps {
  myName: string;
  email: string;
  role: MemberRole | null;
  ledgerName: string | null;
  googleConnected: boolean;
  googleNote: string | null;
  push: {
    supported: boolean;
    hasKey: boolean;
    on: boolean;
    busy: boolean;
    note: string | null;
  };
  onTogglePush: (next: boolean) => void;
  onConnectGoogle: () => void;
  onOpenInvite: () => void;
  onOpenInfo: (kind: InfoKind) => void;
  onSignOut: () => void;
}

/**
 * 설정 — 로그인한 계정과 내 권한, 구글 캘린더 연결, 푸시 알림 켜기/끄기,
 * 서비스 소개 페이지로 가는 길.
 */
export default function SettingsView({
  myName,
  email,
  role,
  ledgerName,
  googleConnected,
  googleNote,
  push,
  onTogglePush,
  onConnectGoogle,
  onOpenInvite,
  onOpenInfo,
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
        {ledgerName ? (
          <p className="set-line">
            {ledgerName} · {role ? roleHelp(role) : '이 가계부의 멤버가 아니에요'}
          </p>
        ) : null}
        {ledgerName ? (
          <button className="set-quick" type="button" onClick={onOpenInvite}>
            <span>함께 쓰는 사람 · 권한 관리</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
        ) : null}
      </section>

      <section className="card set-card" aria-label="구글 캘린더">
        <div className="set-head">
          <h2>구글 캘린더</h2>
          <span className={googleConnected ? 'set-badge is-on' : 'set-badge'}>
            {googleConnected ? '연결됨' : '연결 전'}
          </span>
        </div>
        <p className="set-line">
          {googleConnected
            ? '일정을 넣거나 고치면 구글 캘린더(내 캘린더)에도 함께 반영돼요.'
            : '연결하면 구글 캘린더의 일정을 이 가계부에 가져오고, 여기서 넣은 일정도 구글에 저장돼요.'}
        </p>
        {googleNote ? <p className="set-note">{googleNote}</p> : null}
        <button className="set-btn" type="button" onClick={onConnectGoogle}>
          {googleConnected ? 'Google 캘린더 다시 연결' : 'Google 캘린더 연결'}
        </button>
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
            ? '이 기기로 새 내역·일정 알림을 받아요.'
            : '켜면 함께 쓰는 사람이 내역을 넣었을 때 이 기기로 알림이 와요.'}
        </p>
        {!push.hasKey ? (
          <p className="set-note is-warn">VAPID 키 설정 후 활성화됩니다. (빌드에 VITE_VAPID_PUBLIC_KEY 를 넣어 주세요)</p>
        ) : null}
        {!push.supported ? (
          <p className="set-note is-warn">이 브라우저는 웹 푸시를 지원하지 않아요. 홈 화면에 추가한 앱(Chrome·Edge)에서 켤 수 있어요.</p>
        ) : null}
        {push.note ? <p className="set-note">{push.note}</p> : null}
      </section>

      <section className="card set-card" aria-label="앱 정보">
        <div className="set-head">
          <h2>앱 정보</h2>
          <span className="set-badge">{APP_VERSION}</span>
        </div>
        <button className="set-quick" type="button" onClick={() => onOpenInfo('about')}>
          <span>서비스 소개</span>
          <span className="chev" aria-hidden="true">
            ›
          </span>
        </button>
        <button className="set-quick" type="button" onClick={() => onOpenInfo('privacy')}>
          <span>개인정보처리방침</span>
          <span className="chev" aria-hidden="true">
            ›
          </span>
        </button>
        <button className="set-quick" type="button" onClick={() => onOpenInfo('terms')}>
          <span>이용약관</span>
          <span className="chev" aria-hidden="true">
            ›
          </span>
        </button>
        <p className="set-line is-quiet">
          부부·가족·여행·모임이 함께 쓰는 경비 기록. Google 계정으로 로그인하고, 함께 쓸 사람을 이메일로
          초대해요.
        </p>
      </section>

      <button className="set-signout" type="button" onClick={onSignOut}>
        로그아웃
      </button>
    </>
  );
}
