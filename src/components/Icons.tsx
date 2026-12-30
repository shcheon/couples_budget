import type { ReactElement, ReactNode } from 'react';

/**
 * 토스 모던 톤의 라인/듀오톤 아이콘 모음.
 * 24×24 격자, 획은 currentColor 를 따라가므로 배지 색만 바꾸면 같이 물든다.
 * 옅게 채운 면(opacity)을 함께 둬서 작은 크기에서도 형태가 읽히게 했다.
 */

export interface IconProps {
  className?: string;
}

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/* ---------- 화면 곳곳에서 쓰는 기본 아이콘 ---------- */

export function IconPlus({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 5.4v13.2M5.4 12h13.2" />
    </Svg>
  );
}

export function IconImage({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="3.4" y="5" width="17.2" height="14" rx="2.4" />
      <circle cx="8.6" cy="10" r="1.7" />
      <path d="m4.6 17.4 4.6-4.4 3.4 3.2 3-2.8 3.8 3.6" />
    </Svg>
  );
}

export function IconClose({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M6.4 6.4 17.6 17.6M17.6 6.4 6.4 17.6" />
    </Svg>
  );
}

export function IconShare({ className }: IconProps) {
  return (
    <Svg className={className}>
      <circle cx="6" cy="12" r="2.6" />
      <circle cx="17.4" cy="5.6" r="2.6" />
      <circle cx="17.4" cy="18.4" r="2.6" />
      <path d="m8.3 10.8 6.8-3.9M8.3 13.2l6.8 3.9" />
    </Svg>
  );
}

export function IconCheck({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="m5.2 12.6 4.3 4.3L19 7.4" />
    </Svg>
  );
}

export function IconChevron({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="m9.6 5.8 6.2 6.2-6.2 6.2" />
    </Svg>
  );
}

export function IconClock({ className }: IconProps) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.4V12l3.2 2.1" />
    </Svg>
  );
}

export function IconCalendar({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="3.6" y="5.4" width="16.8" height="14.4" rx="2.8" />
      <path d="M3.6 10.2h16.8M8.2 3.6v3.4M15.8 3.6v3.4" />
    </Svg>
  );
}

export function IconList({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <path d="M4.2 6.5h.1M4.2 12h.1M4.2 17.5h.1" strokeWidth={2.6} />
    </Svg>
  );
}

export function IconFilter({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M4 5h16l-6.2 7.1v5.1l-3.6 1.9v-7L4 5Z"
        fill="currentColor"
        fillOpacity=".12"
      />
    </Svg>
  );
}

export function IconUsers({ className }: IconProps) {
  return (
    <Svg className={className}>
      <circle cx="9.2" cy="8.6" r="3" />
      <path d="M3.6 19c0-3.1 2.5-5.2 5.6-5.2s5.6 2.1 5.6 5.2" />
      <path d="M16.2 5.9a3 3 0 0 1 0 5.9M17.6 14.2c2 .5 3.2 2.3 3.2 4.8" />
    </Svg>
  );
}

export function IconEye({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M2.6 12S6 6.4 12 6.4 21.4 12 21.4 12 18 17.6 12 17.6 2.6 12 2.6 12Z" />
      <circle cx="12" cy="12" r="2.7" />
    </Svg>
  );
}

export function IconEyeOff({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M2.6 12S6 6.4 12 6.4 21.4 12 21.4 12 18 17.6 12 17.6 2.6 12 2.6 12Z" />
      <circle cx="12" cy="12" r="2.7" />
      <path d="M4.4 4.4l15.2 15.2" />
    </Svg>
  );
}

export function IconEdit({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M16.9 4.6a2.1 2.1 0 0 1 3 3L8.6 18.9l-4 .9.9-4L16.9 4.6Z" fill="currentColor" fillOpacity=".12" />
      <path d="m14.7 6.8 2.5 2.5" />
    </Svg>
  );
}

export function IconTrash({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M4.6 6.8h14.8M9.4 6.8V4.9c0-.7.5-1.2 1.2-1.2h2.8c.7 0 1.2.5 1.2 1.2v1.9" />
      <path d="M6.6 6.8l.8 12c.05.9.8 1.6 1.7 1.6h5.8c.9 0 1.65-.7 1.7-1.6l.8-12" />
      <path d="M10.2 10.4v6.2M13.8 10.4v6.2" />
    </Svg>
  );
}

export function IconMenu({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M3.8 6.6h16.4M3.8 12h16.4M3.8 17.4h16.4" />
    </Svg>
  );
}

export function IconWallet({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="3.6" y="6.6" width="16.8" height="12.8" rx="3.2" />
      <path d="M3.6 10.6h16.8" />
      <circle cx="16.6" cy="15.2" r="1.2" fill="currentColor" stroke="none" />
      <path d="M6.8 15.2h2.6" />
    </Svg>
  );
}

export function IconRepeat({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M17.5 6.2A7 7 0 0 0 5.6 8.4M6.5 17.8a7 7 0 0 0 11.9-2.2" />
      <path d="M18 3v3.6h-3.6M6 21v-3.6h3.6" />
    </Svg>
  );
}

export function IconBaby({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M10.2 3.4h3.6M10.8 3.4c0 1.8.4 2.6 1.2 3.4.8-.8 1.2-1.6 1.2-3.4" />
      <path d="M8.6 8.2h6.8l.7 11a2 2 0 0 1-2 2.1H9.9a2 2 0 0 1-2-2.1l.7-11Z" fill="currentColor" fillOpacity=".12" />
      <path d="M8.4 12.6h7.2M10.4 16.4h3.2" />
    </Svg>
  );
}

export function IconBanknote({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="2.8" y="6" width="18.4" height="12" rx="2.2" fill="currentColor" fillOpacity=".12" />
      <rect x="2.8" y="6" width="18.4" height="12" rx="2.2" />
      <circle cx="12" cy="12" r="3" />
      <circle cx="6.2" cy="9.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="17.8" cy="14.6" r="1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconCookbook({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 6.2c-1.6-1.5-4-2.2-7-2.2v14.4c3 0 5.4.7 7 2.2 1.6-1.5 4-2.2 7-2.2V4c-3 0-5.4.7-7 2.2Z" fill="currentColor" fillOpacity=".12" />
      <path d="M12 6.2c-1.6-1.5-4-2.2-7-2.2v14.4c3 0 5.4.7 7 2.2 1.6-1.5 4-2.2 7-2.2V4c-3 0-5.4.7-7 2.2Z" />
      <path d="M12 6.2v14.4" />
      <path d="M8.2 8.6c.9-.2 1.7-.1 2.5.3M13.3 8.9c.8-.4 1.6-.5 2.5-.3" />
    </Svg>
  );
}

export function IconIsland({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12.2 17.6c.3-2.6.9-4.6 2-6.4" />
      <path d="M14.2 11.2c-1.6-1.7-3.4-2.2-5.5-1.7 1.4.3 2.6.9 3.5 1.9" />
      <path d="M14.2 11.2c.3-2.1 1.5-3.5 3.6-4.3-.7 1.3-1.2 2.5-1.4 3.9" />
      <path d="M14.2 11.2c1.4-1.3 3.1-1.6 5-.8-1.2.6-2.2 1.3-3 2.2" />
      <path d="M14.2 11.2c-1-1.5-1.2-3-.7-4.7 1 .9 1.7 1.9 2 3.1" />
      <path d="M3.5 17.8c1.3 1.8 3.7 2.8 8.5 2.8s7.2-1 8.5-2.8c-2.4-.9-5.4-1.3-8.5-1.3s-6.1.4-8.5 1.3Z" fill="currentColor" fillOpacity=".14" />
      <path d="M3.5 17.8c2.4-.9 5.4-1.3 8.5-1.3s6.1.4 8.5 1.3" />
    </Svg>
  );
}

export function IconGear({ className }: IconProps) {
  return (
    <Svg className={className}>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <rect
          key={deg}
          x="10.7"
          y="2.9"
          width="2.6"
          height="4.4"
          rx="1"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
      <circle cx="12" cy="12" r="5.6" fill="currentColor" fillOpacity=".12" />
      <circle cx="12" cy="12" r="5.6" />
      <circle cx="12" cy="12" r="2.4" />
    </Svg>
  );
}

/* ---------- 카테고리 아이콘 ---------- */

function IconRice({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M3.6 12.4h16.8c0 4.3-3.7 7.3-8.4 7.3s-8.4-3-8.4-7.3Z" fill="currentColor" fillOpacity=".14" />
      <path d="M3.6 12.4h16.8c0 4.3-3.7 7.3-8.4 7.3s-8.4-3-8.4-7.3Z" />
      <path d="M9 9.2c0-1.1.9-1.6.9-2.8M13 8.7c0-1.2.9-1.8.9-3" />
    </Svg>
  );
}

function IconCup({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M5.4 9.3h9.8v5a4.5 4.5 0 0 1-4.5 4.5h-.8a4.5 4.5 0 0 1-4.5-4.5v-5Z"
        fill="currentColor"
        fillOpacity=".14"
      />
      <path d="M5.4 9.3h9.8v5a4.5 4.5 0 0 1-4.5 4.5h-.8a4.5 4.5 0 0 1-4.5-4.5v-5Z" />
      <path d="M15.2 10.6h1.4a2.35 2.35 0 0 1 0 4.7h-1.4" />
      <path d="M8.6 6.4c0-1 .8-1.4.8-2.4M12 6c0-1.1.8-1.6.8-2.6" />
    </Svg>
  );
}

function IconCart({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M3.2 4.6h2.3l2.2 10h9.7l2-7.3H6.1" />
      <circle cx="9.7" cy="18.5" r="1.35" />
      <circle cx="16.9" cy="18.5" r="1.35" />
    </Svg>
  );
}

function IconHouse({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M4.2 10.4 12 4.2l7.8 6.2V19a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1v-8.6Z"
        fill="currentColor"
        fillOpacity=".12"
      />
      <path d="M4.2 10.4 12 4.2l7.8 6.2V19a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1v-8.6Z" />
      <path d="M9.6 20v-5.2h4.8V20" />
    </Svg>
  );
}

function IconBus({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="4.6" y="4.4" width="14.8" height="13.4" rx="2.6" fill="currentColor" fillOpacity=".12" />
      <rect x="4.6" y="4.4" width="14.8" height="13.4" rx="2.6" />
      <path d="M4.6 10.4h14.8" />
      <path d="M8 17.8v1.8M16 17.8v1.8" />
      <circle cx="8.2" cy="14" r=".9" fill="currentColor" stroke="none" />
      <circle cx="15.8" cy="14" r=".9" fill="currentColor" stroke="none" />
    </Svg>
  );
}

function IconShoppingBag({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M6.4 8.2h11.2l-.9 10.6a1.4 1.4 0 0 1-1.4 1.3H8.7a1.4 1.4 0 0 1-1.4-1.3L6.4 8.2Z"
        fill="currentColor"
        fillOpacity=".12"
      />
      <path d="M6.4 8.2h11.2l-.9 10.6a1.4 1.4 0 0 1-1.4 1.3H8.7a1.4 1.4 0 0 1-1.4-1.3L6.4 8.2Z" />
      <path d="M9.2 8.2V6.6a2.8 2.8 0 0 1 5.6 0v1.6" />
    </Svg>
  );
}

function IconHeart({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M12 20.2S4 15.6 4 10.4A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.8c0 5.2-8 9.8-8 9.8Z"
        fill="currentColor"
        fillOpacity=".12"
      />
      <path d="M12 20.2S4 15.6 4 10.4A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.8c0 5.2-8 9.8-8 9.8Z" />
      <path d="M7.8 12h2.2l1.1-1.9 1.9 3.8 1.1-1.9h2.1" />
    </Svg>
  );
}

function IconGift({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="4" y="9.2" width="16" height="4.2" rx="1" fill="currentColor" fillOpacity=".14" />
      <rect x="4" y="9.2" width="16" height="4.2" rx="1" />
      <path d="M5.6 13.4h12.8v5.4a1.2 1.2 0 0 1-1.2 1.2H6.8a1.2 1.2 0 0 1-1.2-1.2v-5.4Z" />
      <path d="M12 9.2V20" />
      <path d="M12 9.2C10.4 9.2 8 8.9 8 7.1A1.85 1.85 0 0 1 11.3 5.9c.7 1 .7 3.3.7 3.3Z" />
      <path d="M12 9.2c1.6 0 4-.3 4-2.1a1.85 1.85 0 0 0-3.3-1.2c-.7 1-.7 3.3-.7 3.3Z" />
    </Svg>
  );
}

function IconMovie({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="3.6" y="5" width="16.8" height="14" rx="3.2" fill="currentColor" fillOpacity=".12" />
      <rect x="3.6" y="5" width="16.8" height="14" rx="3.2" />
      <path d="m10.2 9.4 4.8 2.6-4.8 2.6V9.4Z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

function IconBed({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M3.6 19.2V8.2" />
      <path d="M3.6 15.4h16.8v3.8" />
      <path d="M20.4 15.4v-2.6a2.2 2.2 0 0 0-2.2-2.2h-7.1v4.8" />
      <path d="M6.4 12.7h2.3a1.6 1.6 0 0 1 1.6 1.6v1.1H6.4v-2.7Z" fill="currentColor" fillOpacity=".2" />
    </Svg>
  );
}

function IconPlane({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M20.4 4.6 4 10.9l5.6 2.1 2.1 5.6 3-5.2 5.7-8.8Z" fill="currentColor" fillOpacity=".12" />
      <path d="M20.4 4.6 4 10.9l5.6 2.1 2.1 5.6 3-5.2 5.7-8.8Z" />
      <path d="m9.6 13 3-1.2" />
    </Svg>
  );
}

function IconTicket({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path
        d="M4.2 8h15.6v2.9a2 2 0 0 0 0 4V18H4.2v-3.1a2 2 0 0 0 0-4V8Z"
        fill="currentColor"
        fillOpacity=".12"
      />
      <path d="M4.2 8h15.6v2.9a2 2 0 0 0 0 4V18H4.2v-3.1a2 2 0 0 0 0-4V8Z" />
      <path d="M14.4 8v10" strokeDasharray="1.6 2.6" />
    </Svg>
  );
}

function IconBriefcase({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect x="3.6" y="7.4" width="16.8" height="11.8" rx="2.6" fill="currentColor" fillOpacity=".12" />
      <rect x="3.6" y="7.4" width="16.8" height="11.8" rx="2.6" />
      <path d="M9 7.4V6.3a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.1M3.6 12.4h16.8" />
    </Svg>
  );
}

function IconBank({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M3.4 9.6 12 4.4l8.6 5.2H3.4Z" fill="currentColor" fillOpacity=".14" />
      <path d="M3.4 9.6 12 4.4l8.6 5.2" />
      <path d="M5.8 12v5.4M9.8 12v5.4M14.2 12v5.4M18.2 12v5.4" />
      <path d="M3.4 19.6h17.2" />
    </Svg>
  );
}

function IconRefresh({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M19.6 12a7.6 7.6 0 1 1-2.3-5.4" />
      <path d="M19.9 4.4v4.4h-4.4" />
    </Svg>
  );
}

function IconTag({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M4.2 4.2h6.6l9 9-6.6 6.6-9-9V4.2Z" fill="currentColor" fillOpacity=".12" />
      <path d="M4.2 4.2h6.6l9 9-6.6 6.6-9-9V4.2Z" />
      <circle cx="8.2" cy="8.2" r="1.25" />
    </Svg>
  );
}

const CATEGORY_ICONS: Record<string, (props: IconProps) => ReactElement> = {
  식비: IconRice,
  일비: IconRice,
  '카페·간식': IconCup,
  '생활·마트': IconCart,
  '주거·공과금': IconHouse,
  '주거·공과': IconHouse,
  '교통·차량': IconBus,
  '쇼핑·미용': IconShoppingBag,
  '의료·건강': IconHeart,
  '경조사·선물': IconGift,
  '경조·선물': IconGift,
  '데이트·여가': IconMovie,
  '문화·여가': IconMovie,
  숙박: IconBed,
  '항공·이동': IconPlane,
  '투어·입장권': IconTicket,
  급여: IconWallet,
  부수입: IconBriefcase,
  '이자·배당': IconBank,
  잔액이월: IconRefresh,
  이월: IconRefresh,
  '잔액 이월': IconRefresh,
  기타: IconTag,
};

/** 카테고리 이름으로 아이콘을 고른다. 모르는 이름은 기타(태그). */
export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Comp = CATEGORY_ICONS[name] ?? IconTag;
  return <Comp className={className} />;
}
