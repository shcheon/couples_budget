/**
 * 리치봉봉 브랜드 그림 — 핑크 돼지저금통.
 * 세린 님이 그려 보내 준 `piggy-bank-icon.svg`(32×32)와 같은 모양·색을 그대로 옮겼다.
 * 바깥 사각형(연분홍 칩)은 CSS(`.brand-icon`·`.login-bag`·`.boot-bag`·`.consent-bag`)가 그리고,
 * 이 SVG 는 그 안에 들어가는 돼지 그림만 담는다. 앱 아이콘(public/favicon.svg)과 같은 모양.
 */
export default function PiggyBank({ className = 'brand-bag' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {/* 코인 */}
      <circle cx="16" cy="5.5" r="3" fill="#F59E0B" />
      <path d="M16 3.5V7.5" stroke="#FEF3C7" strokeWidth="1.2" strokeLinecap="round" />
      {/* 몸체 */}
      <ellipse cx="16.5" cy="18.5" rx="9.5" ry="7.5" fill="#F472B6" />
      {/* 귀 */}
      <path d="M9.5 13.2L7 10.2C6.6 9.7 7.1 9 7.8 9.2L11.5 10.6" fill="#F472B6" />
      <path d="M21 12L23.5 9.6C24 9.1 24.7 9.6 24.4 10.3L23.2 13.5" fill="#EC4899" />
      {/* 코 */}
      <ellipse cx="6.2" cy="18.2" rx="2.4" ry="3.2" fill="#F9A8D4" />
      <circle cx="5.6" cy="17.5" r="0.65" fill="#BE185D" />
      <circle cx="6.8" cy="18.9" r="0.65" fill="#BE185D" />
      {/* 눈 */}
      <circle cx="11.2" cy="15.8" r="1.15" fill="#831843" />
      {/* 동전 투입구 */}
      <rect x="13.5" y="10.8" width="5.5" height="1.5" rx="0.75" fill="#9D174D" />
      {/* 다리 */}
      <rect x="10" y="24.2" width="3" height="3.2" rx="1.2" fill="#EC4899" />
      <rect x="19" y="24.2" width="3" height="3.2" rx="1.2" fill="#EC4899" />
      {/* 꼬리 */}
      <path
        d="M25.8 16.5C27.4 16 28.2 14.8 27.6 13.8C27 12.9 25.8 13.5 26.2 14.4"
        stroke="#EC4899"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
