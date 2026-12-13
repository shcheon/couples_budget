/**
 * 머리말·로그인·여는 화면의 돈주머니 배지 — 토스 모던 블루 칩 위의 흰 주머니.
 * 바깥 파란 사각형은 CSS(`.brand-icon`·`.login-bag`·`.boot-bag`·`.consent-bag`)가 그리고,
 * 이 SVG 는 그 안에 들어가는 흰 그림만 담는다. 앱 아이콘(public/favicon.svg)과 같은 모양.
 */
export default function MoneyBag({ className = 'brand-bag' }: { className?: string }) {
  return (
    <svg className={className} viewBox="19.5 18.5 25 35" aria-hidden="true" focusable="false">
      <path
        d="M32 26.2c-5 0-10 3.6-12.4 9.1-2 4.3-1.6 10.6.9 13.8 3.1 2.2 7 3.3 11.5 3.3s8.4-1.1 11.5-3.3c2.5-3.2 2.9-9.5.9-13.8-2.4-5.5-7.4-9.1-12.4-9.1Z"
        fill="#FFFFFF"
      />
      <ellipse cx="26.8" cy="37.4" rx="3.2" ry="5.6" transform="rotate(-18 26.8 37.4)" fill="#CFE3FF" opacity=".55" />
      <path d="M27.4 25.4c1.2-3.6 2.9-5.5 4.6-5.5s3.4 1.9 4.6 5.5" fill="#FFFFFF" />
      <path d="M25.6 22.7h12.8" stroke="#FFFFFF" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M27.2 26.2c-3 2-4.9 4.2-5.9 7.1" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M36.8 26.2c3 2 4.9 4.2 5.9 7.1" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="32" cy="23.6" r="2.8" fill="#FFFFFF" />
    </svg>
  );
}
