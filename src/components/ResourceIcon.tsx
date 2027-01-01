import { RESOURCE_INFO } from '../lib/island/gather';
import type { ResourceKind6 } from '../lib/island/types';

/** 자원 아이콘 — 철광석은 이모지가 없어 진한 잿빛 광석(금속 결 박힌 돌)으로 직접 그린다 */
export function ResourceIcon({ kind, size = 22 }: { kind: ResourceKind6; size?: number }) {
  if (kind !== 'iron') return <>{RESOURCE_INFO[kind].emoji}</>;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ verticalAlign: '-0.18em' }}>
      <path d="M4 16 L6.5 8.5 L12 5 L18.5 7.5 L20.5 14 L17 19.5 L8 20 Z" fill="#55585e" stroke="#33363b" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6.5 8.5 L12 12 L18.5 7.5 M12 12 L11 19.8" fill="none" stroke="#33363b" strokeWidth="1.1" opacity="0.55" />
      <path d="M8.2 10.2 l2.2 -1 M13.8 9.4 l2.4 0.8 M9.6 15.6 l2.6 -0.6 M14.8 14.8 l2.2 1.2" stroke="#c8ccd2" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="15.6" cy="11.6" r="1.15" fill="#e8ebef" />
      <circle cx="9.2" cy="13.4" r="0.9" fill="#aeb4bc" />
    </svg>
  );
}
