/**
 * 머리말 왼쪽의 돈주머니 배지 — 토스 모던 블루 듀오톤.
 * 미니앱 페이지의 SVG 와 같은 그림이다.
 */
export default function MoneyBag({ className = 'brand-bag' }: { className?: string }) {
  return (
    <svg className={className} viewBox="19.5 18.5 25 35" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="moneyBagFill" x1="17" y1="24" x2="49" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5DA4FF" />
          <stop offset=".55" stopColor="#3182F6" />
          <stop offset="1" stopColor="#1B64DA" />
        </linearGradient>
      </defs>
      <path
        d="M32 26.2c-5 0-10 3.6-12.4 9.1-2 4.3-1.6 10.6.9 13.8 3.1 2.2 7 3.3 11.5 3.3s8.4-1.1 11.5-3.3c2.5-3.2 2.9-9.5.9-13.8-2.4-5.5-7.4-9.1-12.4-9.1Z"
        fill="url(#moneyBagFill)"
      />
      <ellipse cx="26.5" cy="37" rx="3.1" ry="5.4" transform="rotate(-18 26.5 37)" fill="#BFDBFF" opacity=".45" />
      <path d="M27.4 25.4c1.2-3.6 2.9-5.5 4.6-5.5s3.4 1.9 4.6 5.5" fill="#3D8CFA" />
      <path d="M25.6 22.7h12.8" stroke="#CFE3FF" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M27.2 26.2c-3 2-4.9 4.2-5.9 7.1" fill="none" stroke="#CFE3FF" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M36.8 26.2c3 2 4.9 4.2 5.9 7.1" fill="none" stroke="#CFE3FF" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="32" cy="23.6" r="3" fill="#9EC5FF" />
      <circle cx="32" cy="23.6" r="1.4" fill="#3E82E8" />
    </svg>
  );
}
