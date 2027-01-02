import type { ResourceKind6 } from '../lib/island/types';

/**
 * 자원 아이콘 — 상단 HUD · 맵 배지 · 미니 팝업 · 목록이 모두 이 공통 정의를 쓴다.
 * 2027-01-02 사용자 요청:
 *  - "금광석 이미지는 코인으로" → gold 는 상단 HUD 코인과 같은 동전 그림
 *  - "상단의 상태바의 자원 이미지랑 실제 자원 이미지랑 맞춰야 해" → 나무·돌·철광석도 HUD 와 같은 그림
 *  - 철광석은 이모지가 없어 진한 잿빛 광석(금속 결 박힌 돌)으로 직접 그린다
 *  - 채소·물고기는 이모지 그대로
 */
export function ResourceIcon({ kind, size = 22 }: { kind: ResourceKind6; size?: number }) {
  if (kind === 'veggie') return <span aria-hidden="true">🥬</span>;
  if (kind === 'fish') return <span aria-hidden="true">🐟</span>;
  const common = { width: size, height: size, 'aria-hidden': true as const, style: { verticalAlign: '-0.18em' as const } };
  if (kind === 'gold') {
    return (
      <svg {...common} viewBox="0 0 20 20" focusable="false">
        <circle cx="10" cy="10" r="8.4" fill="#f59e0b" stroke="#b45309" strokeWidth="1.3" />
        <circle cx="10" cy="10" r="5.5" fill="none" stroke="#fcd34d" strokeWidth="1.1" />
        <path
          d="M10 6.9v6.2M8.1 8.4h3.3a1.35 1.35 0 0 1 0 2.7H8.1"
          fill="none"
          stroke="#fff7dd"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'wood') {
    return (
      <svg {...common} viewBox="0 0 20 20" focusable="false">
        <rect x="2.8" y="6.6" width="11.6" height="6.8" rx="3.2" fill="#b45309" stroke="#7c3a0a" strokeWidth="1.1" />
        <path d="M6 8.4h4.6M6 11.6h3.2" stroke="#f3c68f" strokeWidth="0.9" strokeLinecap="round" />
        <ellipse cx="14.6" cy="10" rx="2.5" ry="3.4" fill="#f3c68f" stroke="#7c3a0a" strokeWidth="1.1" />
        <ellipse cx="14.6" cy="10" rx="1.1" ry="1.6" fill="none" stroke="#b45309" strokeWidth="0.9" />
      </svg>
    );
  }
  if (kind === 'stone') {
    return (
      <svg {...common} viewBox="0 0 20 20" focusable="false">
        <path d="M3 14.5 5.5 7 11 4l5.5 3.5L17 14.5 12 16.5H6.5Z" fill="#64748b" stroke="#334155" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M5.5 7 10 10l6.5-2.5M10 10v6.5" fill="none" stroke="#cbd5e1" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    );
  }
  // iron — 진한 잿빛 광석 (캔버스 drawIronOreIcon 과 같은 그림)
  return (
    <svg {...common} viewBox="0 0 24 24" focusable="false">
      <path d="M4 16 L6.5 8.5 L12 5 L18.5 7.5 L20.5 14 L17 19.5 L8 20 Z" fill="#55585e" stroke="#33363b" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6.5 8.5 L12 12 L18.5 7.5 M12 12 L11 19.8" fill="none" stroke="#33363b" strokeWidth="1.1" opacity="0.55" />
      <path d="M8.2 10.2 l2.2 -1 M13.8 9.4 l2.4 0.8 M9.6 15.6 l2.6 -0.6 M14.8 14.8 l2.2 1.2" stroke="#c8ccd2" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="15.6" cy="11.6" r="1.15" fill="#e8ebef" />
      <circle cx="9.2" cy="13.4" r="0.9" fill="#aeb4bc" />
    </svg>
  );
}
