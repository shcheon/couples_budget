/**
 * 재무결산 — 정기수입/지출 · 비정기 수입 · 연간 결산 (v1.19.11, 개편 v1.19.14, 레이아웃 v1.19.15).
 * 자동 등록은 하지 않는다. 연도·사람(함께 보는 사람)으로 걸러 보고, 항목을 눌러 고친다.
 * 공용 핀은 비정기에서만 쓴다 — 비정기 공용은 목록·대시보드·연간 합계·추이에 넣고,
 * 정기 공용 항목은 데이터는 남기되 표시·합계에서 뺀다.
 * 초기 데이터는 노션 `정기수입/정기지출`·`인센티브` DB에서 가져온 2022~2026년 목록.
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { currencyUnit, formatAmount } from '../lib/format';
import { getCurrency } from '../lib/currency';
import { useMaskRecurring } from '../lib/maskRecurring';
import {
  deleteRecurringItem,
  loadRecurring,
  newRecurringId,
  peekRecurringLocal,
  saveRecurringItem,
  saveRecurringItems,
  sortRecurring,
  type RecurringItem,
  type RecurringKind,
} from '../lib/recurring';
import {
  addRecurringMember,
  fetchMyRecurringSpaces,
  fetchRecurringMembers,
  removeRecurringMember,
  updateRecurringMemberRole,
  type RecurringMember,
} from '../lib/recurringMembers';
import type { MemberRole } from '../types';
import { useI18n } from '../lib/i18n';
import DragSheet from './DragSheet';
import useReorder from './useReorder';
import InviteDialog, { type InviteMember } from './InviteDialog';
import { IconCheck, IconChevron, IconClose, IconFilter, IconList, IconPlus, IconTrash } from './Icons';

interface RecurringViewProps {
  ledgerId: string;
  canWrite: boolean;
  /** 게스트 모드 — DB 없이 이 기기에만 저장, 초대 숨김 */
  localOnly?: boolean;
  myEmail?: string;
  myName?: string;
  ledgerName?: string;
  /** 가계부에서의 내 역할 — 재무결산 초대 주인장 판별에 쓴다 */
  ledgerRole?: MemberRole | null;
  /** 머리 제목 옆 초대 아이콘(App)을 누를 때마다 값이 커진다 — 초대 창을 연다 */
  inviteSignal?: number;
  /** 초대 가능 여부(주인장)를 App 머리에 알려 초대 아이콘 표시를 정한다 */
  onCanInviteChange?: (canInvite: boolean) => void;
  /** 지금 재무결산을 함께 보는 사람 이름 — App 머리 아바타 표시용 */
  onMembersChange?: (names: string[]) => void;
}

/* 이름 선택지는 고정하지 않고 재무결산 멤버(함께 보는 사람) 이름에서 가져온다.
   멤버를 아직 못 읽었으면 기존 항목에 적힌 이름, 그것도 없으면 아래 기본값을 쓴다. */
const FALLBACK_PEOPLE = ['승현', '세린'];
type Mode = 'transfer' | 'regular' | 'bonus' | 'annual';
/* 목록 그룹 — 이체현황 항목은 월간 정기 항목과 데이터가 따로다 */
type ListGroup = 'regular' | 'bonus' | 'transfer';
const groupOf = (item: RecurringItem): ListGroup =>
  item.transfer ? 'transfer' : item.regular ? 'regular' : 'bonus';

/* 추이 그래프 단위 — 우측 상단에 표기하고 사용자가 고른다. 막대 위 숫자는 단위 없이 숫자만. */
type TrendUnit = 'won' | 'man' | 'eok';
const TREND_UNITS: { value: TrendUnit; divisor: number }[] = [
  { value: 'won', divisor: 1 },
  { value: 'man', divisor: 10_000 },
  { value: 'eok', divisor: 100_000_000 },
];
/* 추이 단위 이름 — 고른 화폐 단위를 따른다 (원: 원·만원·억원 / 그 밖: USD·만 USD·억 USD) */
const trendUnitLabel = (value: TrendUnit): string => {
  const unit = currencyUnit();
  if (value === 'won') return unit;
  const head = value === 'man' ? '만' : '억';
  return getCurrency() === 'KRW' && unit === '원' ? `${head}${unit}` : `${head} ${unit}`;
};
const TREND_UNIT_STORE = 'rb_trend_unit';
const loadTrendUnit = (): TrendUnit => {
  try {
    const saved = localStorage.getItem(TREND_UNIT_STORE);
    if (saved === 'won' || saved === 'man' || saved === 'eok') return saved;
  } catch {
    /* localStorage 가 막히면 기본값 */
  }
  return 'man';
};
const trendAmount = (value: number, unit: TrendUnit) => {
  const divisor = TREND_UNITS.find((u) => u.value === unit)?.divisor ?? 1;
  if (divisor === 1) return formatAmount(value);
  const scaled = value / divisor;
  const abs = Math.abs(scaled);
  /* 자릿수는 크기에 맞춘다 — 억원 단위 작은 금액(예: 269,220원 = 0.0027억)이
     0 으로 보이거나 0.09·0.1처럼 자릿수가 들쭉날쭉하지 않게 한다 */
  const digits = abs >= 1000 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : abs >= 0.1 ? 3 : 4;
  const [int, frac = ''] = Math.abs(scaled).toFixed(digits).split('.');
  const trimmed = frac.replace(/0+$/, '');
  return `${scaled < 0 ? '-' : ''}${formatAmount(Number(int))}${trimmed ? `.${trimmed}` : ''}`;
};

/* 추이 그래프 종류 — 막대/꺾은선 중 사용자가 고른다 */
type TrendChart = 'bar' | 'line';
const TREND_CHART_STORE = 'rb_trend_chart';
const loadTrendChart = (): TrendChart => {
  try {
    if (localStorage.getItem(TREND_CHART_STORE) === 'line') return 'line';
  } catch {
    /* localStorage 가 막히면 기본값 */
  }
  return 'bar';
};

/* 목록 정렬 — 기본순(꾹 눌러 바꾼 순서) · 용도순 · 금액순. 월간·비정기 따로 기억한다.
   용도·금액 칩을 다시 누르면 오름/내림이 바뀐다. */
type ListSortKey = 'default' | 'purpose' | 'amount';
interface ListSort {
  key: ListSortKey;
  dir: 'asc' | 'desc';
}
const loadListSort = (store: string): ListSort => {
  try {
    const saved = localStorage.getItem(store);
    if (saved === 'purpose:asc' || saved === 'purpose:desc') {
      return { key: 'purpose', dir: saved.endsWith('desc') ? 'desc' : 'asc' };
    }
    if (saved === 'amount:asc' || saved === 'amount:desc') {
      return { key: 'amount', dir: saved.endsWith('desc') ? 'desc' : 'asc' };
    }
  } catch {
    /* localStorage 가 막히면 기본순 */
  }
  return { key: 'default', dir: 'asc' };
};
const saveListSort = (store: string, sort: ListSort) => {
  try {
    if (sort.key === 'default') localStorage.removeItem(store);
    else localStorage.setItem(store, `${sort.key}:${sort.dir}`);
  } catch {
    /* 저장 못 해도 이번 화면 정렬은 된다 */
  }
};
const applyListSort = (list: RecurringItem[], sort: ListSort): RecurringItem[] => {
  if (sort.key === 'default') return list;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const main =
      sort.key === 'purpose'
        ? a.purpose.localeCompare(b.purpose, 'ko')
        : a.amount - b.amount;
    return (
      sign * main ||
      a.purpose.localeCompare(b.purpose, 'ko') ||
      a.name.localeCompare(b.name, 'ko')
    );
  });
};

interface Draft {
  id: string | null;
  regular: boolean;
  /** 이체현황 전용 항목인지 — 월간 정기 항목과 데이터가 따로다 */
  transfer: boolean;
  name: string;
  purpose: string;
  kind: RecurringKind;
  amount: string;
  year: string;
}

export default function RecurringView({
  ledgerId,
  canWrite: ledgerCanWrite,
  localOnly = false,
  myEmail = '',
  myName = '',
  ledgerName = '',
  ledgerRole = null,
  inviteSignal = 0,
  onCanInviteChange,
  onMembersChange,
}: RecurringViewProps) {
  const { t } = useI18n();
  /* 재무결산 공간 — 내 가계부의 재무결산이 기본, 초대받은 공간으로 바꿔 볼 수 있다.
     멤버십은 가계부와 따로 관리한다 (초대해도 가계부 멤버십에 영향 없음). */
  const [spaceId, setSpaceId] = useState(ledgerId);
  const [invitedSpaces, setInvitedSpaces] = useState<RecurringMember[]>([]);
  const [inviting, setInviting] = useState(false);
  const [spaceMembers, setSpaceMembers] = useState<RecurringMember[]>([]);
  const isOwnSpace = spaceId === ledgerId;
  const mySpaceRole: MemberRole | null = isOwnSpace
    ? ledgerRole
    : (invitedSpaces.find((space) => space.ledgerId === spaceId)?.role ?? null);
  const canWrite = isOwnSpace ? ledgerCanWrite : mySpaceRole !== 'viewer';
  const spaceName = isOwnSpace
    ? `${ledgerName || '내 가계부'} 재무결산`
    : invitedSpaces.find((space) => space.ledgerId === spaceId)?.spaceName || '초대받은 재무결산';

  useEffect(() => {
    setSpaceId(ledgerId);
  }, [ledgerId]);

  useEffect(() => {
    if (localOnly || !myEmail) return;
    let alive = true;
    void fetchMyRecurringSpaces(myEmail).then((spaces) => {
      if (alive) setInvitedSpaces(spaces.filter((space) => space.ledgerId !== ledgerId));
    });
    return () => {
      alive = false;
    };
  }, [localOnly, myEmail, ledgerId]);

  const reloadSpaceMembers = async () => {
    try {
      setSpaceMembers(await fetchRecurringMembers(spaceId));
    } catch {
      setSpaceMembers([]);
    }
  };

  /* 머리 타이틀에 함께 보는 사람을 띄우려면 초대 창을 열기 전에도 멤버를 읽어 둔다 */
  useEffect(() => {
    if (localOnly) return;
    let alive = true;
    fetchRecurringMembers(spaceId)
      .then((members) => {
        if (alive) setSpaceMembers(members);
      })
      .catch(() => {
        if (alive) setSpaceMembers([]);
      });
    return () => {
      alive = false;
    };
  }, [localOnly, spaceId]);

  useEffect(() => {
    const names = spaceMembers.map((member) => member.displayName || member.email.split('@')[0]);
    onMembersChange?.(names.length > 0 ? names : myName ? [myName] : []);
  }, [spaceMembers, myName, onMembersChange]);

  /* 초대 단추는 다른 메뉴처럼 머리 제목 옆(App)에 둔다 — 가능 여부만 알려 준다 */
  const canInvite = !localOnly && mySpaceRole === 'owner';
  useEffect(() => {
    onCanInviteChange?.(canInvite);
  }, [canInvite, onCanInviteChange]);
  /* 화면이 새로 열릴 때 옛 신호로 초대 팝업이 다시 뜨지 않게, 처음 본 신호값은 무시한다
     (여행 상세와 같은 방식) */
  const seenInviteSignal = useRef(inviteSignal);
  useEffect(() => {
    if (!inviteSignal || inviteSignal === seenInviteSignal.current) return;
    seenInviteSignal.current = inviteSignal;
    if (canInvite) {
      setInviting(true);
      void reloadSpaceMembers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteSignal]);

  const inviteMembers: InviteMember[] = (
    spaceMembers.length > 0
      ? spaceMembers
      : myEmail
        ? [{ ledgerId: spaceId, email: myEmail, displayName: myName || myEmail.split('@')[0], role: 'owner' as const, spaceName }]
        : []
  ).map((member) => ({
    id: member.email,
    email: member.email,
    displayName: member.displayName,
    role: member.role,
  }));

  const handleInvite = async (
    address: string,
    displayName: string,
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    if (localOnly) return '게스트 모드에서는 초대할 수 없어요. 로그인하면 함께 쓸 수 있어요.';
    try {
      /* 주인장 자기 행이 아직 없으면 먼저 넣는다 (이미 있으면 넘어간다) */
      if (!spaceMembers.some((member) => member.email.toLowerCase() === myEmail.toLowerCase())) {
        await addRecurringMember(spaceId, myEmail, myName, 'owner', spaceName).catch(() => undefined);
      }
      await addRecurringMember(spaceId, address, displayName, role, spaceName);
      await reloadSpaceMembers();
      return null;
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : '';
      if (text.includes('duplicate') || text.includes('23505') || text.includes('unique')) {
        return '이미 이 재무결산에 있는 주소예요.';
      }
      if (/recurring_members|does not exist|schema cache/i.test(text)) {
        return '초대 표가 아직 없어요. supabase/recurring_members.sql 실행이 필요해요.';
      }
      return '초대하지 못했어요. 이메일 주소를 확인해 주세요.';
    }
  };

  const handleChangeRole = async (
    member: InviteMember,
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    try {
      await updateRecurringMemberRole(spaceId, member.email, role);
      await reloadSpaceMembers();
      return null;
    } catch {
      return '권한을 바꾸지 못했어요.';
    }
  };

  const handleRemove = async (member: InviteMember): Promise<string | null> => {
    try {
      await removeRecurringMember(spaceId, member.email);
      await reloadSpaceMembers();
      return null;
    } catch {
      return '내보내지 못했어요. 잠시 뒤 다시 해 주세요.';
    }
  };

  /* 기기 저장값을 먼저 바로 보여 주고 DB 값이 오면 갈아 끼운다 (숫자 늦게 뜨지 않게) */
  const [items, setItems] = useState<RecurringItem[]>(
    () => peekRecurringLocal(spaceId, localOnly) ?? [],
  );
  const [loading, setLoading] = useState(() => peekRecurringLocal(spaceId, localOnly) === null);
  const [synced, setSynced] = useState(true);
  const [person, setPerson] = useState<string>('전체');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [draft, setDraft] = useState<Draft | null>(null);
  /* 다른 연도 항목 복사 — 추가 화면 안에서 원본 연도를 골라 항목을 골라 복사한다.
     copyPicked 가 null 이면 중복 아닌 항목 전체가 기본 선택이다. */
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyYear, setCopyYear] = useState<number | null>(null);
  const [copyPicked, setCopyPicked] = useState<ReadonlySet<string> | null>(null);
  const [mode, setMode] = useState<Mode>('regular');
  /* 목록 정렬 — 월간·비정기 카드가 각자 기억한다 */
  const [regularSort, setRegularSort] = useState<ListSort>(() =>
    loadListSort('rb_rc_sort_regular'),
  );
  const [bonusSort, setBonusSort] = useState<ListSort>(() => loadListSort('rb_rc_sort_bonus'));
  const [transferSort, setTransferSort] = useState<ListSort>(() =>
    loadListSort('rb_rc_sort_transfer'),
  );
  /* 카드 우측 상단 필터 단추를 누르면 열리는 정렬 고르기 메뉴 */
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortOf = (group: ListGroup) =>
    group === 'regular' ? regularSort : group === 'bonus' ? bonusSort : transferSort;
  const changeListSort = (group: ListGroup, key: ListSortKey) => {
    const cur = sortOf(group);
    /* 같은 항목을 다시 고르면 방향만 뒤집고, 새로 고르면 용도는 가나다순·금액은 큰 순부터 */
    const next: ListSort =
      key === 'default'
        ? { key, dir: 'asc' }
        : cur.key === key
          ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' }
          : { key, dir: key === 'amount' ? 'desc' : 'asc' };
    if (group === 'regular') setRegularSort(next);
    else if (group === 'bonus') setBonusSort(next);
    else setTransferSort(next);
    saveListSort(`rb_rc_sort_${group}`, next);
  };
  /* 연도별 추이 그래프 — 기본은 접혀 있고 제목 줄을 누르면 펼쳐진다 */
  /* 연간 탭 연도별 합계 범위 — 시작·끝 연도를 골라 그 구간만 보여 주고 합계도 구간만 더한다.
     null 이면 데이터 있는 전체 연도. 기기에 기억해 다시 열어도 유지한다. */
  const [yearRange, setYearRange] = useState<{ from: number | null; to: number | null }>(() => {
    try {
      const saved = localStorage.getItem('rb_rc_year_range');
      const match = saved?.match(/^(\d{4}):(\d{4})$/);
      if (match) return { from: Number(match[1]), to: Number(match[2]) };
    } catch {
      /* localStorage 가 막히면 전체 범위 */
    }
    return { from: null, to: null };
  });
  const changeYearRange = (from: number | null, to: number | null) => {
    setYearRange({ from, to });
    try {
      if (from === null || to === null) localStorage.removeItem('rb_rc_year_range');
      else localStorage.setItem('rb_rc_year_range', `${from}:${to}`);
    } catch {
      /* 저장 못 해도 이번 화면에서는 고른 범위를 쓴다 */
    }
  };
  const [trendOpen, setTrendOpen] = useState(false);
  /* 연도별 합계 — 추이 카드 우상단 리스트 아이콘을 누르면 그래프가 사라지고 리스트로 스위칭된다.
     기본은 그래프고, 탭을 바꾸면 다시 그래프로 돌아간다 */
  const [yearSumOpen, setYearSumOpen] = useState(false);
  /* 연도별 합계 리스트 사람 선택 — 전체가 기본이고, 고른 사람 금액만 연도별로 보여 준다 */
  const [yearSumPerson, setYearSumPerson] = useState<string>('전체');
  useEffect(() => {
    setYearSumOpen(false);
  }, [mode]);
  /* 연간 탭은 사람 선택이 따로 없어 추이 그래프 안에서 전체/사람별을 고른다 */
  const [annualTrendPerson, setAnnualTrendPerson] = useState<string>('전체');
  const [trendUnit, setTrendUnit] = useState<TrendUnit>(loadTrendUnit);
  const changeTrendUnit = (unit: TrendUnit) => {
    setTrendUnit(unit);
    try {
      localStorage.setItem(TREND_UNIT_STORE, unit);
    } catch {
      /* 저장 못 해도 이번 화면에서는 바뀐 단위를 쓴다 */
    }
  };
  const [trendChart, setTrendChart] = useState<TrendChart>(loadTrendChart);
  const changeTrendChart = (chart: TrendChart) => {
    setTrendChart(chart);
    try {
      localStorage.setItem(TREND_CHART_STORE, chart);
    } catch {
      /* 저장 못 해도 이번 화면에서는 바뀐 종류를 쓴다 */
    }
  };
  /* 추이 그래프 연도 창 — 모든 탭 3개 연도씩 보여 주고
     그래프를 좌우로 스와이프하면 한 해씩 넘어간다. null 이면 고른 연도가 보이는
     마지막 구간을 기본으로 잡는다. 탭·사람이 바뀌면 기본 구간으로 되돌린다. */
  const [trendStart, setTrendStart] = useState<number | null>(null);
  useEffect(() => {
    setTrendStart(null);
  }, [mode, person, annualTrendPerson]);
  const trendTouch = useRef<{ x: number; y: number } | null>(null);
  const trendSwipedAt = useRef(0);
  /* 대시보드 카드 좌우 스와이프 — 연도 이동 */
  const dashTouch = useRef<{ x: number; y: number } | null>(null);
  const dashSwipedAt = useRef(0);
  const trendPrevYear = useRef(year);
  const [error, setError] = useState('');
  /* 설정에서 켜는 금액 가리기 — 켜면 숫자가 별표로 보이고, 카드를 누르면 그 카드만 보인다.
     보여 준 카드는 화면을 떠나거나 탭을 바꾸면 다시 가려진다. */
  const [maskOn] = useMaskRecurring();
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    setRevealed(new Set());
  }, [maskOn, mode]);
  const amt = (card: string, value: number) =>
    maskOn && !revealed.has(card) ? '***' : formatAmount(value);
  const cardClick = (card: string) => (event: MouseEvent) => {
    /* 범위 고르기처럼 금액과 상관없는 조작은 가려진 상태에서도 바로 된다 */
    if ((event.target as HTMLElement).closest('[data-mask-exempt]')) return;
    if (!maskOn) return;
    if (!revealed.has(card)) {
      /* 가려진 카드의 첫 누름은 숫자만 보여 주고, 안쪽 버튼·선택은 실행하지 않는다 */
      event.preventDefault();
      event.stopPropagation();
      setRevealed(new Set(revealed).add(card));
    } else if (!(event.target as HTMLElement).closest('button, select, input, a, label')) {
      const next = new Set(revealed);
      next.delete(card);
      setRevealed(next);
    }
  };

  useEffect(() => {
    let alive = true;
    const cached = peekRecurringLocal(spaceId, localOnly);
    if (cached !== null) {
      setItems(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    loadRecurring(spaceId, canWrite, localOnly)
      .then((loaded) => {
        if (!alive) return;
        setItems(loaded.items);
        setSynced(loaded.synced);
        const years = loaded.items.map((item) => item.year);
        if (years.length && !years.includes(new Date().getFullYear())) {
          setYear(Math.max(...years));
        }
      })
      .catch(() => {
        if (alive) setSynced(false);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [spaceId, canWrite, localOnly]);

  const years = useMemo(() => {
    const set = new Set(items.map((item) => item.year));
    set.add(year);
    return [...set].sort((a, b) => b - a);
  }, [items, year]);

  /* 함께 보는 사람 이름 — 항목 추가·수정 폼의 이름 선택지 */
  const memberNames = useMemo(() => {
    const names = spaceMembers.map(
      (member) => member.displayName || member.email.split('@')[0],
    );
    return [...new Set(names.filter(Boolean))];
  }, [spaceMembers]);

  /* 사람 핀(칩)·사람별 보기·연간 결산 대상은 초대된 사람(재무결산 멤버) 기준이다.
     아직 초대 전이거나 게스트 모드라 멤버가 없을 때만 기존 항목 이름을 쓴다. */
  const people = useMemo(() => {
    if (memberNames.length > 0) return memberNames;
    const names: string[] = [];
    for (const item of items) {
      if (item.name && item.name !== '공용' && !names.includes(item.name)) names.push(item.name);
    }
    if (names.length === 0 && myName) names.push(myName);
    if (names.length === 0) return FALLBACK_PEOPLE;
    /* 멤버를 읽어 오기 전에도 순서가 뒤집히지 않게 내 이름(주인장)을 앞에 둔다 —
       멤버가 도착하면 주인장 먼저 순서와 같아진다 */
    const mine = names.findIndex(
      (name) => myName && (name === myName || myName.includes(name) || name.includes(myName)),
    );
    if (mine > 0) names.unshift(...names.splice(mine, 1));
    return names;
  }, [memberNames, items, myName]);

  /* 항목 이름이 멤버 표시 이름과 조금 달라도(승현 ↔ 천승현) 같은 사람으로 본다 */
  const matchesPerson = (itemName: string, personName: string) =>
    itemName === personName ||
    (itemName.length >= 2 && personName.includes(itemName)) ||
    (personName.length >= 2 && itemName.includes(personName));

  /* 추가·수정 폼 이름 칩도 같은 기준 — 초대된 사람 중에서 고른다.
     공용 핀은 비정기 항목에서만 고를 수 있다 (월간은 기존대로 공용 제외) */
  const bonusPeople = people.includes('공용') ? people : [...people, '공용'];
  const namesFor = (regular: boolean) => (regular ? people : bonusPeople);

  /* 고른 사람이 초대 목록에 없으면(멤버를 읽어 온 뒤 등) 전체로 되돌린다 */
  useEffect(() => {
    if (person !== '전체' && person !== '공용' && !people.includes(person)) setPerson('전체');
  }, [people, person]);
  /* 공용은 비정기 전용 선택이라 월간으로 가면 전체로 되돌린다 */
  useEffect(() => {
    if ((mode === 'regular' || mode === 'transfer') && person === '공용') setPerson('전체');
  }, [mode, person]);
  useEffect(() => {
    if (
      annualTrendPerson !== '전체' &&
      annualTrendPerson !== '공용' &&
      !people.includes(annualTrendPerson)
    ) {
      setAnnualTrendPerson('전체');
    }
  }, [people, annualTrendPerson]);
  useEffect(() => {
    if (
      yearSumPerson !== '전체' &&
      yearSumPerson !== '공용' &&
      !people.includes(yearSumPerson)
    ) {
      setYearSumPerson('전체');
    }
  }, [people, yearSumPerson]);
  /* 공용은 월간 합계에 없어 월간으로 가면 전체로 되돌린다 */
  useEffect(() => {
    if (mode === 'regular' && yearSumPerson === '공용') setYearSumPerson('전체');
  }, [mode, yearSumPerson]);

  const visible = useMemo(
    () =>
      sortRecurring(
        items.filter(
          (item) =>
            item.year === year &&
            !(item.regular && item.name === '공용') &&
            (person === '전체' || matchesPerson(item.name, person)),
        ),
      ),
    [items, year, person],
  );
  const regularVisible = applyListSort(
    visible.filter((item) => groupOf(item) === 'regular'),
    regularSort,
  );
  const transferVisible = applyListSort(
    visible.filter((item) => groupOf(item) === 'transfer'),
    transferSort,
  );
  const bonuses = applyListSort(
    visible.filter((item) => groupOf(item) === 'bonus'),
    bonusSort,
  );
  /* 월간 상단 대시보드 — 전체 금액의 수입·지출·저축액.
     전체를 고르면 전체 줄 아래 사람별로, 사람을 고르면 그 사람 줄만 보여 준다. */
  const monthlyFor = (name: string | null, forYear: number = year, transfer = false) => {
    const rows = items.filter(
      (item) =>
        item.year === forYear &&
        item.regular &&
        (item.transfer === true) === transfer &&
        item.name !== '공용' &&
        (name === null || matchesPerson(item.name, name)),
    );
    const inc = rows.filter((i) => i.kind === 'income').reduce((sum, i) => sum + i.amount, 0);
    const exp = rows.filter((i) => i.kind === 'expense').reduce((sum, i) => sum + i.amount, 0);
    return { name: name ?? '전체', income: inc, expense: exp, balance: inc - exp };
  };
  const monthlyRows =
    person === '전체' ? [monthlyFor(null), ...people.map((name) => monthlyFor(name))] : [monthlyFor(person)];
  /* 이체현황 상단 합계 — 이체 전용 항목만으로 같은 표를 만든다 */
  const transferRows =
    person === '전체'
      ? [monthlyFor(null, year, true), ...people.map((name) => monthlyFor(name, year, true))]
      : [monthlyFor(person, year, true)];
  /* 비정기 상단 대시보드 — 월간·연간 표처럼 구분·수입·지출·저축액.
     전체를 고르면 전체 줄 아래 사람별로, 사람을 고르면 그 사람 줄만 (v1.19.52) */
  const bonusFor = (name: string | null, forYear: number = year) => {
    const rows = items.filter(
      (item) =>
        item.year === forYear &&
        groupOf(item) === 'bonus' &&
        (name === null || matchesPerson(item.name, name)),
    );
    const income = rows.filter((i) => i.kind === 'income').reduce((sum, i) => sum + i.amount, 0);
    const expense = rows.filter((i) => i.kind === 'expense').reduce((sum, i) => sum + i.amount, 0);
    return { name: name ?? '전체', income, expense, saving: income - expense };
  };
  /* 공용 핀은 비정기에서 무조건 있어야 한다 — 폼·목록 칩(bonusPeople)에 항상 있고,
     대시보드 공용 줄도 특정 사람을 골랐을 때 사라지지 않게 함께 보여 준다 */
  const bonusRows =
    person === '전체'
      ? [bonusFor(null), ...bonusPeople.map((name) => bonusFor(name))]
      : person === '공용'
        ? [bonusFor('공용')]
        : [bonusFor(person), bonusFor('공용')];

  /* 연간 결산 — 정기 항목은 월 합계 × 12, 비정기 수입은 그해 합계 그대로 */
  const annualFor = (name: string | null, forYear: number = year) => {
    const rows = items.filter(
      (item) =>
        item.year === forYear &&
        !item.transfer &&
        !(item.regular && item.name === '공용') &&
        (name === null || matchesPerson(item.name, name)),
    );
    const regIncome =
      rows.filter((item) => item.regular && item.kind === 'income').reduce((sum, i) => sum + i.amount, 0) * 12;
    const regExpense =
      rows.filter((item) => item.regular && item.kind === 'expense').reduce((sum, i) => sum + i.amount, 0) * 12;
    const bonus = rows
      .filter((item) => !item.regular && item.kind === 'income')
      .reduce((sum, i) => sum + i.amount, 0);
    const bonusExpense = rows
      .filter((item) => !item.regular && item.kind === 'expense')
      .reduce((sum, i) => sum + i.amount, 0);
    const incomeTotal = regIncome + bonus;
    const expenseTotal = regExpense + bonusExpense;
    return {
      regIncome,
      regExpense,
      bonus,
      incomeTotal,
      expenseTotal,
      saving: incomeTotal - expenseTotal,
    };
  };
  /* 연간 상단 대시보드 — 전체 줄 아래 사람별 수입·지출·저축액 (월간 표와 같은 모양) */
  const annualRows = [
    { name: '전체', ...annualFor(null) },
    ...bonusPeople.map((name) => ({ name, ...annualFor(name) })),
  ];
  /* 연도별 합계 — 월간·비정기·연간 모두 연도별 추이 리스트에서 보여 준다.
     전체가 기본이고, 사람을 고르면 그 사람 금액만 보여 준다 (공용은 비정기·연간만).
     월간은 월 합계, 비정기는 그해 합계, 연간은 연간 합계로 추이 그래프와 같은 값이다.
     시작·끝 연도로 범위를 지정하면 그 구간 연도만 보여 주고,
     맨 아래 합계 줄은 보이는 구간 연도를 더한 값이다. */
  /* 사람을 골라 그 사람 연도가 없어도 리스트 버튼·사람 선택은 남아야 한다 */
  const yearSumHasData = items.some((item) =>
    mode === 'bonus'
      ? groupOf(item) === 'bonus'
      : mode === 'regular'
        ? item.regular && !item.transfer && item.name !== '공용'
        : !item.transfer && !(item.regular && item.name === '공용'),
  );
  const yearSumDataYears = [
    ...new Set(
      items
        .filter(
          (item) =>
            (yearSumPerson === '전체' || matchesPerson(item.name, yearSumPerson)) &&
            (mode === 'bonus'
              ? groupOf(item) === 'bonus'
              : mode === 'regular'
                ? item.regular && !item.transfer && item.name !== '공용'
                : !item.transfer && !(item.regular && item.name === '공용')),
        )
        .map((item) => item.year),
    ),
  ].sort((a, b) => a - b);
  const rangeMin = yearSumDataYears[0];
  const rangeMax = yearSumDataYears[yearSumDataYears.length - 1];
  /* 저장해 둔 범위가 지금 데이터 밖이면 데이터 안으로 당겨서 쓴다 */
  const rangeFrom =
    rangeMin === undefined
      ? undefined
      : Math.min(Math.max(yearRange.from ?? rangeMin, rangeMin), rangeMax);
  const rangeTo =
    rangeMax === undefined
      ? undefined
      : Math.max(Math.min(yearRange.to ?? rangeMax, rangeMax), rangeFrom ?? rangeMin);
  const rangeNarrowed =
    rangeFrom !== undefined && (rangeFrom !== rangeMin || rangeTo !== rangeMax);
  const yearSumRows = yearSumDataYears
    .filter((forYear) => rangeFrom === undefined || (forYear >= rangeFrom && forYear <= (rangeTo ?? forYear)))
    .sort((a, b) => b - a)
    .map((forYear) => {
      if (mode === 'bonus') {
        const row = bonusFor(yearSumPerson === '전체' ? null : yearSumPerson, forYear);
        return { year: forYear, income: row.income, expense: row.expense, saving: row.saving };
      }
      if (mode === 'regular') {
        const row = monthlyFor(yearSumPerson === '전체' ? null : yearSumPerson, forYear);
        return { year: forYear, income: row.income, expense: row.expense, saving: row.balance };
      }
      const row = annualFor(yearSumPerson === '전체' ? null : yearSumPerson, forYear);
      return { year: forYear, income: row.incomeTotal, expense: row.expenseTotal, saving: row.saving };
    });
  const yearSumTotal = yearSumRows.reduce(
    (sum, row) => ({
      income: sum.income + row.income,
      expense: sum.expense + row.expense,
      saving: sum.saving + row.saving,
    }),
    { income: 0, expense: 0, saving: 0 },
  );
  /* 연도별 합계 숫자가 1억 단위면 대시보드처럼 함께 줄여 다 보이게 한다 */
  const yearSumLong =
    (!maskOn || revealed.has('yearSum')) &&
    [...yearSumRows, yearSumTotal].some((row) =>
      [row.income, row.expense, row.saving].some((value) => Math.abs(value) >= 100_000_000),
    );
  /* 상단 숫자가 1억 단위(9자리)면 세 숫자 크기를 함께 줄여 다 보이게 한다 */
  const summaryLong =
    (!maskOn || revealed.has('summary')) &&
    (mode === 'annual'
      ? annualRows.some((row) =>
          [row.incomeTotal, row.expenseTotal, row.saving].some(
            (value) => Math.abs(value) >= 100_000_000,
          ),
        )
      : mode === 'bonus'
        ? bonusRows.some((row) =>
            [row.income, row.expense, row.saving].some((value) => Math.abs(value) >= 100_000_000),
          )
        : (mode === 'transfer' ? transferRows : monthlyRows).some((row) =>
            [row.income, row.expense, row.balance].some((value) => Math.abs(value) >= 100_000_000),
          ));

  /* 연도별 추이 — 지금 탭 기준으로, 사람을 골랐으면 그 사람 금액만.
     월간은 월 합계, 비정기는 그해 총수입, 연간은 수입·지출·저축액이다.
     연간 탭은 목록 사람 선택이 없어 추이 카드 안에서 고른 사람을 쓴다. */
  const trendPerson =
    mode === 'annual'
      ? annualTrendPerson === '전체'
        ? null
        : annualTrendPerson
      : person === '전체'
        ? null
        : person;
  const trendYears = [
    ...new Set(
      items
        .filter(
          (item) =>
            !item.transfer &&
            !(item.regular && item.name === '공용') &&
            (trendPerson === null || matchesPerson(item.name, trendPerson)) &&
            (mode === 'annual' || groupOf(item) === mode),
        )
        .map((item) => item.year),
    ),
  ].sort((a, b) => a - b);
  const trendSeries: { label: string; color: string; values: number[] }[] =
    mode === 'bonus'
      ? [
          {
            label: '수입',
            color: 'var(--terra)',
            values: trendYears.map((y) => bonusFor(trendPerson, y).income),
          },
          {
            label: '지출',
            color: 'var(--ink-3)',
            values: trendYears.map((y) => bonusFor(trendPerson, y).expense),
          },
          {
            label: '저축액',
            color: 'var(--green)',
            values: trendYears.map((y) => bonusFor(trendPerson, y).saving),
          },
        ]
      : mode === 'annual'
        ? [
            {
              label: '수입',
              color: 'var(--terra)',
              values: trendYears.map((y) => annualFor(trendPerson, y).incomeTotal),
            },
            {
              label: '지출',
              color: 'var(--ink-3)',
              values: trendYears.map((y) => annualFor(trendPerson, y).expenseTotal),
            },
            {
              label: '저축액',
              color: 'var(--green)',
              values: trendYears.map((y) => annualFor(trendPerson, y).saving),
            },
          ]
        : [
            {
              label: '수입',
              color: 'var(--terra)',
              values: trendYears.map((y) => monthlyFor(trendPerson, y).income),
            },
            {
              label: '지출',
              color: 'var(--ink-3)',
              values: trendYears.map((y) => monthlyFor(trendPerson, y).expense),
            },
            {
              label: '저축액',
              color: 'var(--green)',
              values: trendYears.map((y) => monthlyFor(trendPerson, y).balance),
            },
          ];
  /* 보이는 연도 구간만 그린다 — 모든 탭 3개 연도.
     기본 구간은 고른 연도가 오른쪽 끝에 오게 잡고, 스와이프로 한 해씩 옮긴다. */
  const trendWindowSize = 3;
  const trendMaxStart = Math.max(0, trendYears.length - trendWindowSize);
  const trendYearIndex = trendYears.indexOf(year);
  const trendDefaultStart = Math.min(
    trendMaxStart,
    Math.max(0, (trendYearIndex >= 0 ? trendYearIndex : trendYears.length - 1) - trendWindowSize + 1),
  );
  const trendStartIndex = Math.min(trendMaxStart, Math.max(0, trendStart ?? trendDefaultStart));
  const trendVisibleYears = trendYears.slice(trendStartIndex, trendStartIndex + trendWindowSize);
  const trendVisibleSeries = trendSeries.map((series) => ({
    ...series,
    values: series.values.slice(trendStartIndex, trendStartIndex + trendWindowSize),
  }));
  /* 위쪽 연도 선택으로 연도를 바꿨는데 그 연도가 구간 밖에 있으면 구간을 따라 옮긴다.
     스와이프로 구간만 옮긴 경우는 고른 연도가 밖에 있어도 되돌리지 않는다. */
  useEffect(() => {
    if (trendPrevYear.current === year) return;
    trendPrevYear.current = year;
    const index = trendYears.indexOf(year);
    if (index < 0) return;
    setTrendStart((start) => {
      const current = Math.min(trendMaxStart, Math.max(0, start ?? trendDefaultStart));
      if (index >= current && index < current + trendWindowSize) return start;
      return Math.min(trendMaxStart, Math.max(0, index - trendWindowSize + 1));
    });
    // trendYears·구간 값은 연도가 바뀐 그 렌더의 값을 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);
  const trendMasked = maskOn && !revealed.has('trend');
  /* 연도별 합계 리스트 — 추이 카드 안에서 그래프와 스위칭해 보여 준다 (v2.0.24) */
  const yearSumBody = (
    <div
      className={`rc-year-sum${yearSumLong ? ' is-long' : ''}`}
      aria-label={t('연도별 수입·지출·저축액 합계')}
      onClickCapture={cardClick('yearSum')}
    >
        <div className="rc-year-sum-head">
          <span className="rc-list-title">{t('연도별 합계')}</span>
          <div className="rc-year-range" data-mask-exempt>
            <label>
              <span className="sr-only">{t('합계 시작 연도')}</span>
              <select
                value={rangeFrom}
                onChange={(event) => {
                  const from = Number(event.target.value);
                  /* 시작이 끝보다 뒤면 끝도 함께 당겨 범위가 뒤집히지 않게 한다 */
                  changeYearRange(from, Math.max(from, rangeTo ?? from));
                }}
              >
                {yearSumDataYears.map((option) => (
                  <option key={option} value={option}>
                    {t('{year}년', { year: option })}
                  </option>
                ))}
              </select>
            </label>
            <span aria-hidden="true">~</span>
            <label>
              <span className="sr-only">{t('합계 끝 연도')}</span>
              <select
                value={rangeTo}
                onChange={(event) => {
                  const to = Number(event.target.value);
                  changeYearRange(Math.min(to, rangeFrom ?? to), to);
                }}
              >
                {yearSumDataYears.map((option) => (
                  <option key={option} value={option}>
                    {t('{year}년', { year: option })}
                  </option>
                ))}
              </select>
            </label>
            {rangeNarrowed ? (
              <button
                type="button"
                className="rc-year-range-all"
                onClick={() => changeYearRange(null, null)}
              >
                {t('전체')}
              </button>
            ) : null}
          </div>
        </div>
        <div
          className="chips rc-trend-people"
          role="tablist"
          aria-label={t('연도별 합계 사람 고르기')}
          data-mask-exempt
          onClick={(event) => event.stopPropagation()}
        >
          {['전체', ...(mode === 'regular' ? people : bonusPeople)].map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={yearSumPerson === tab}
              className={yearSumPerson === tab ? 'p-chip is-on' : 'p-chip'}
              onClick={() => setYearSumPerson(tab)}
            >
              {tab === '전체' ? t('전체') : tab}
            </button>
          ))}
        </div>
        {yearSumRows.length === 0 ? (
          <p className="rc-none">{t('고른 사람의 연도별 데이터가 없어요.')}</p>
        ) : null}
        <div className="rc-month-head">
          <span>{t('연도')}</span>
          <span>{t('수입')}</span>
          <span>{t('지출')}</span>
          <span>{t('저축액')}</span>
        </div>
        {yearSumRows.map((row) => (
          <button
            type="button"
            key={row.year}
            className={`rc-month-row rc-year-sum-row${row.year === year ? ' is-selected' : ''}`}
            aria-label={t('{year}년으로 보기', { year: row.year })}
            onClick={() => setYear(row.year)}
          >
            <span>{t('{year}년', { year: row.year })}</span>
            <span className="m-value inc"><b>{amt('yearSum', row.income)}</b><i>{currencyUnit()}</i></span>
            <span className="m-value exp"><b>{amt('yearSum', row.expense)}</b><i>{currencyUnit()}</i></span>
            <span className={`m-value${row.saving < 0 ? ' is-neg' : ' inc'}`}>
              <b>{amt('yearSum', row.saving)}</b><i>{currencyUnit()}</i>
            </span>
          </button>
        ))}
        <div className="rc-month-row is-total">
          <span>{t('합계')}</span>
          <span className="m-value inc"><b>{amt('yearSum', yearSumTotal.income)}</b><i>{currencyUnit()}</i></span>
          <span className="m-value exp"><b>{amt('yearSum', yearSumTotal.expense)}</b><i>{currencyUnit()}</i></span>
          <span className={`m-value${yearSumTotal.saving < 0 ? ' is-neg' : ' inc'}`}>
            <b>{amt('yearSum', yearSumTotal.saving)}</b><i>{currencyUnit()}</i>
          </span>
        </div>
    </div>
  );

  const trendCard = (
    <section className="card rc-trend" aria-label={t('연도별 추이 그래프')}>
      <div className="rc-trend-head">
        <button
          type="button"
          className="rc-trend-toggle"
          aria-expanded={trendOpen}
          onClick={() => setTrendOpen(!trendOpen)}
        >
          <span className="rc-list-title">{t('연도별 추이')}</span>
        </button>
        {yearSumHasData ? (
          <button
            type="button"
            className={`rc-sort-btn rc-year-sum-btn${yearSumOpen ? ' is-on' : ''}`}
            aria-label={t('연도별 합계 리스트 보기')}
            aria-pressed={yearSumOpen}
            title={t('연도별 합계')}
            onClick={() => {
              if (!yearSumOpen) setTrendOpen(true);
              setYearSumOpen(!yearSumOpen);
            }}
          >
            <IconList />
          </button>
        ) : null}
        <button
          type="button"
          className="rc-trend-chev-btn"
          aria-label={trendOpen ? t('연도별 추이 접기') : t('연도별 추이 펼치기')}
          aria-expanded={trendOpen}
          onClick={() => setTrendOpen(!trendOpen)}
        >
          <IconChevron className={trendOpen ? 'rc-trend-chev is-open' : 'rc-trend-chev'} />
        </button>
      </div>
      {trendOpen ? (
        yearSumOpen && yearSumHasData ? (
          yearSumBody
        ) : (
        <>
          {mode === 'annual' ? (
            <div
              className="chips rc-trend-people"
              role="tablist"
              aria-label={t('연간 추이 사람 고르기')}
              onClick={(event) => event.stopPropagation()}
            >
              {['전체', ...bonusPeople].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={annualTrendPerson === tab}
                  className={annualTrendPerson === tab ? 'p-chip is-on' : 'p-chip'}
                  onClick={() => setAnnualTrendPerson(tab)}
                >
                  {tab === '전체' ? t('전체') : tab}
                </button>
              ))}
            </div>
          ) : null}
          {trendYears.length === 0 ? (
            <p className="rc-none">{t('보여 줄 연도별 데이터가 없어요.')}</p>
          ) : (
          <div
            className="rc-trend-body"
            onTouchStart={(event) => {
              const touch = event.touches[0];
              trendTouch.current = { x: touch.clientX, y: touch.clientY };
            }}
            onTouchEnd={(event) => {
              /* 좌우 스와이프 — 왼쪽으로 밀면 다음 연도 구간, 오른쪽으로 밀면 이전 구간.
                 세로 스크롤과 헷갈리지 않게 가로 움직임이 더 클 때만 넘긴다. */
              const start = trendTouch.current;
              trendTouch.current = null;
              if (!start) return;
              const touch = event.changedTouches[0];
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
              trendSwipedAt.current = Date.now();
              setTrendStart(
                Math.min(trendMaxStart, Math.max(0, trendStartIndex + (dx < 0 ? 1 : -1))),
              );
            }}
            onClickCapture={(event) => {
              /* 스와이프 직후 따라오는 누름은 연도 선택·금액 가리기 토글로 실행하지 않는다 */
              if (Date.now() - trendSwipedAt.current < 350) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
            onClick={() => {
              /* 금액 가리기가 켜져 있으면 그래프를 눌러 숫자만 보여 주고 다시 누르면 가린다 */
              if (!maskOn) return;
              const next = new Set(revealed);
              if (next.has('trend')) next.delete('trend');
              else next.add('trend');
              setRevealed(next);
            }}
          >
            <div className="rc-trend-top">
              <div className="rc-trend-legend" aria-hidden="true">
                {trendSeries.map((series) => (
                  <span key={series.label}>
                    <i style={{ background: series.color }} />
                    {series.label}
                  </span>
                ))}
              </div>
              <div className="rc-trend-ctrls" onClick={(event) => event.stopPropagation()}>
                <div className="rc-trend-kind" role="tablist" aria-label={t('그래프 종류')}>
                  {(
                    [
                      ['bar', '막대'],
                      ['line', '꺾은선'],
                    ] as [TrendChart, string][]
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="tab"
                      aria-selected={trendChart === value}
                      className={trendChart === value ? 'is-on' : ''}
                      onClick={() => changeTrendChart(value)}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <label className="rc-trend-unit">
                  {t('단위')}
                  <select
                    value={trendUnit}
                    aria-label={t('그래프 단위')}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => changeTrendUnit(event.target.value as TrendUnit)}
                  >
                    {TREND_UNITS.map((unit) => (
                      <option key={unit.value} value={unit.value}>
                        {trendUnitLabel(unit.value)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            {(() => {
              const W = 340;
              const top = 30;
              const bottom = 22;
              const all = trendVisibleSeries.flatMap((series) => series.values);
              const max = Math.max(0, ...all);
              const min = Math.min(0, ...all);
              /* 세로 축 눈금 — 보여 줄 데이터 범위에 맞춰 간격을 유동적으로 고른다.
                 200·500·1000·2000처럼 2·5·10 단위 간격 중에서 눈금이 최대 8개
                 (구간 7개)가 되는 가장 촘촘한 간격을 쓴다. 비정기 전체처럼
                 200이면 눈금 16개로 촘촘하고 2000이면 두세 개뿐인 범위에서는
                 그 사이인 500 간격이 골라진다. */
              const divisor =
                TREND_UNITS.find((unit) => unit.value === trendUnit)?.divisor ?? 1;
              const scaledMin = min / divisor;
              const scaledMax = max / divisor;
              const scaledRange = scaledMax - scaledMin || 1;
              let scaledStep = 2 * 10 ** Math.floor(Math.log10(scaledRange / 7));
              while (
                Math.ceil(scaledMax / scaledStep) - Math.floor(scaledMin / scaledStep) >
                7
              ) {
                const mantissa = scaledStep / 10 ** Math.floor(Math.log10(scaledStep));
                scaledStep *= mantissa < 3 ? 2.5 : 2;
              }
              const step = scaledStep * divisor;
              const axisMin = Math.floor(min / step) * step;
              let axisMax = Math.ceil(max / step) * step;
              if (axisMax <= axisMin) axisMax = axisMin + step;
              const ticks: number[] = [];
              for (let tick = axisMin; tick <= axisMax + step / 2; tick += step) ticks.push(tick);
              const tickLabels = ticks.map((tick) =>
                trendMasked ? '***' : trendAmount(tick, trendUnit),
              );
              /* 눈금이 많으면 눈금 금액이 겹치지 않게 그래프를 높인다 */
              const plotH = Math.max(156, (ticks.length - 1) * 13);
              const H = top + bottom + plotH;
              /* 눈금 금액이 들어갈 만큼 왼쪽 여백을 잡는다 */
              const left = Math.min(
                82,
                Math.max(36, Math.max(...tickLabels.map((label) => label.length)) * 5 + 10),
              );
              const range = axisMax - axisMin || 1;
              const yOf = (value: number) => top + ((axisMax - value) / range) * plotH;
              const zeroY = yOf(0);
              const groupW = (W - left - 6) / trendVisibleYears.length;
              const centerX = (groupIndex: number) => left + groupIndex * groupW + groupW / 2;
              /* 3개 연도씩만 보여 주니 막대 사이 간격을 넓게 잡는다 (비정기는 막대 하나라 넓게) */
              const barGap = trendVisibleSeries.length > 1 ? 6 : 4;
              const barW = Math.max(
                6,
                Math.min(
                  trendVisibleSeries.length > 1 ? 19 : 28,
                  (groupW * 0.78 - barGap * (trendVisibleSeries.length - 1)) /
                    trendVisibleSeries.length,
                ),
              );
              /* 막대·꺾은선 위 금액 숫자 — 같은 연도 항목끼리 값이 비슷하면 겹치므로,
                 글자 폭을 어림해 겹치는 숫자를 위아래로 밀어 떼어 놓는다 */
              const trendLabels = trendVisibleYears.flatMap((trendYear, groupIndex) => {
                const barsW = trendVisibleSeries.length * barW + barGap * (trendVisibleSeries.length - 1);
                const startX = centerX(groupIndex) - barsW / 2;
                return trendVisibleSeries.map((series, seriesIndex) => {
                  const value = series.values[groupIndex];
                  const text = trendMasked ? '***' : trendAmount(value, trendUnit);
                  return {
                    key: `${trendYear}-${series.label}`,
                    text,
                    color: series.color,
                    x:
                      trendChart === 'line'
                        ? centerX(groupIndex)
                        : startX + seriesIndex * (barW + barGap) + barW / 2,
                    y: value >= 0 ? yOf(value) - 5 : yOf(value) + 13,
                    width: text.length * 4.8 + 2,
                  };
                });
              });
              for (const label of trendLabels) {
                label.x = Math.min(
                  W - 6 - label.width / 2,
                  Math.max(left + label.width / 2, label.x),
                );
                label.y = Math.min(H - bottom + 8, Math.max(11, label.y));
              }
              for (let pass = 0; pass < 160; pass += 1) {
                let moved = false;
                for (let i = 0; i < trendLabels.length; i += 1) {
                  for (let j = i + 1; j < trendLabels.length; j += 1) {
                    const a = trendLabels[i];
                    const b = trendLabels[j];
                    const overlapX = (a.width + b.width) / 2 + 2 - Math.abs(a.x - b.x);
                    const overlapY = 11 - Math.abs(a.y - b.y);
                    if (overlapX <= 0 || overlapY <= 0) continue;
                    const dir = a.y <= b.y ? -1 : 1;
                    a.y = Math.min(H - bottom + 8, Math.max(11, a.y + (dir * overlapY) / 2));
                    b.y = Math.min(H - bottom + 8, Math.max(11, b.y - (dir * overlapY) / 2));
                    moved = true;
                  }
                }
                if (!moved) break;
              }
              return (
                <svg
                  className="rc-trend-svg"
                  viewBox={`0 0 ${W} ${H}`}
                  role="img"
                  aria-label={`${trendVisibleYears[0]}년부터 ${trendVisibleYears[trendVisibleYears.length - 1]}년까지 연도별 추이`}
                >
                  {/* 세로 축 눈금 — 눈금마다 금액과 옅은 가로선 */}
                  {ticks.map((tick, tickIndex) => (
                    <g key={tick}>
                      <line
                        x1={left}
                        x2={W - 6}
                        y1={yOf(tick)}
                        y2={yOf(tick)}
                        className={tick === 0 ? 'rc-trend-axis' : 'rc-trend-grid'}
                      />
                      <text
                        x={left - 5}
                        y={yOf(tick) + 3}
                        textAnchor="end"
                        className="rc-trend-tick"
                      >
                        {tickLabels[tickIndex]}
                      </text>
                    </g>
                  ))}
                  <line x1={left} x2={left} y1={top - 6} y2={H - bottom} className="rc-trend-axis" />
                  {trendChart === 'line'
                    ? trendVisibleSeries.map((series) => (
                        <g key={series.label}>
                          {trendVisibleYears.length > 1 ? (
                            <polyline
                              points={series.values
                                .map((value, groupIndex) => `${centerX(groupIndex)},${yOf(value)}`)
                                .join(' ')}
                              fill="none"
                              strokeWidth={2}
                              strokeLinejoin="round"
                              strokeLinecap="round"
                              style={{ stroke: series.color }}
                            />
                          ) : null}
                          {series.values.map((value, groupIndex) => (
                            <g key={trendVisibleYears[groupIndex]}>
                              <circle
                                cx={centerX(groupIndex)}
                                cy={yOf(value)}
                                r={3}
                                style={{ fill: series.color }}
                              />
                            </g>
                          ))}
                        </g>
                      ))
                    : trendVisibleYears.map((trendYear, groupIndex) => {
                        const barsW = trendVisibleSeries.length * barW + barGap * (trendVisibleSeries.length - 1);
                        const startX = centerX(groupIndex) - barsW / 2;
                        return trendVisibleSeries.map((series, seriesIndex) => {
                          const value = series.values[groupIndex];
                          const x = startX + seriesIndex * (barW + barGap);
                          const y = yOf(value);
                          return (
                            <g key={`${trendYear}-${series.label}`}>
                              <rect
                                x={x}
                                y={Math.min(y, zeroY)}
                                width={barW}
                                height={Math.max(1.5, Math.abs(zeroY - y))}
                                rx={3}
                                style={{ fill: series.color }}
                              />
                            </g>
                          );
                        });
                      })}
                  {/* 금액 숫자는 막대·선 위에 한 층으로 얹는다 (겹침을 떼어 둔 위치) */}
                  {trendLabels.map((label) => (
                    <text
                      key={label.key}
                      x={label.x}
                      y={label.y}
                      textAnchor="middle"
                      className="rc-trend-val"
                      style={{ fill: label.color }}
                    >
                      {label.text}
                    </text>
                  ))}
                  {/* 연도 누름 영역 — 막대·꺾은선 위에 투명하게 얹는다 */}
                  {trendVisibleYears.map((trendYear, groupIndex) => (
                    <g
                      key={trendYear}
                      className="rc-trend-group"
                      role="button"
                      tabIndex={0}
                      aria-label={`${trendYear}년 데이터 보기`}
                      aria-pressed={trendYear === year}
                      onClick={(event) => {
                        /* 연도를 누르면 그 연도 데이터로 바꾼다. 금액 가리기 토글은 실행하지 않는다 */
                        event.stopPropagation();
                        setYear(trendYear);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setYear(trendYear);
                        }
                      }}
                    >
                      <rect
                        x={left + groupIndex * groupW}
                        y={0}
                        width={groupW}
                        height={H}
                        className="rc-trend-hit"
                      />
                      <text
                        x={centerX(groupIndex)}
                        y={H - 6}
                        textAnchor="middle"
                        className={trendYear === year ? 'rc-trend-year is-now' : 'rc-trend-year'}
                      >
                        {trendYear}
                      </text>
                    </g>
                  ))}
                </svg>
              );
            })()}
            </div>
          )}
        </>
        )
      ) : null}
    </section>
  );

  const openAdd = (regular = true, transfer = false) => {
    setError('');
    setCopyOpen(false);
    setCopyYear(null);
    setCopyPicked(null);
    setDraft({
      id: null,
      regular,
      transfer,
      name: person === '전체' || (regular && person === '공용') ? namesFor(regular)[0] : person,
      purpose: '',
      kind: regular ? 'expense' : 'income',
      amount: '',
      year: String(year),
    });
  };

  const openEdit = (item: RecurringItem) => {
    if (!canWrite) return;
    setError('');
    setDraft({
      id: item.id,
      regular: item.regular,
      transfer: item.transfer === true,
      name: namesFor(item.regular).find((name) => matchesPerson(item.name, name)) ?? item.name,
      purpose: item.purpose,
      kind: item.kind,
      amount: item.amount ? String(item.amount) : '',
      year: String(item.year),
    });
  };

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    const purpose = draft.purpose.trim();
    const amount = Number(draft.amount.replace(/[^0-9]/g, ''));
    const draftYear = Number(draft.year);
    if (!name) return setError('이름을 적어 주세요.');
    if (!purpose) return setError('용도를 적어 주세요.');
    if (!Number.isFinite(amount) || amount < 0) return setError('금액을 적어 주세요.');
    if (!Number.isInteger(draftYear) || draftYear < 2000 || draftYear > 2100)
      return setError('연도를 확인해 주세요.');
    const item: RecurringItem = {
      id: draft.id ?? newRecurringId(),
      name,
      purpose,
      kind: draft.kind,
      amount,
      year: draftYear,
      /* 매월 며칠 입력은 없앴다 — 기존 항목에 있던 값은 지우지 않고 그대로 둔다 */
      day: draft.id ? (items.find((cur) => cur.id === draft.id)?.day ?? null) : null,
      regular: draft.regular,
      transfer: draft.transfer,
      sortOrder: draft.id
        ? (items.find((cur) => cur.id === draft.id)?.sortOrder ?? null)
        : Math.max(
            -10,
            ...items
              .filter(
                (cur) =>
                  cur.year === draftYear &&
                  cur.regular === draft.regular &&
                  (cur.transfer === true) === draft.transfer,
              )
              .map((cur) => cur.sortOrder ?? -10),
          ) + 10,
    };
    const next = sortRecurring(
      draft.id ? items.map((cur) => (cur.id === draft.id ? item : cur)) : [...items, item],
    );
    setItems(next);
    setDraft(null);
    setYear(draftYear);
    setMode(item.transfer ? 'transfer' : item.regular ? 'regular' : 'bonus');
    setSynced(await saveRecurringItem(spaceId, next, item, localOnly));
  };

  const remove = async () => {
    if (!draft?.id) return;
    const next = items.filter((item) => item.id !== draft.id);
    setItems(next);
    setDraft(null);
    setSynced(await deleteRecurringItem(spaceId, next, draft.id, localOnly));
  };

  /* 다른 연도 항목 복사 — 추가 화면에서만. 지금 탭 종류(정기/비정기) 항목만,
     복사 대상 연도는 추가 화면의 연도 칸 값이다. 대상 연도에 이미 같은
     이름·용도·수입/지출 항목이 있으면 중복으로 보고 빼고 복사한다. */
  const copyTargetYear = draft && !draft.id ? Number(draft.year) : NaN;
  const copyTargetValid =
    Number.isInteger(copyTargetYear) && copyTargetYear >= 2000 && copyTargetYear <= 2100;
  const copySourceYears = draft
    ? [
        ...new Set(
          items
            .filter(
              (item) =>
                item.regular === draft.regular &&
                (item.transfer === true) === draft.transfer &&
                !(draft.regular && item.name === '공용') &&
                item.year !== copyTargetYear,
            )
            .map((item) => item.year),
        ),
      ].sort((a, b) => b - a)
    : [];
  const copyFromYear =
    copyYear !== null && copySourceYears.includes(copyYear)
      ? copyYear
      : (copySourceYears.find((option) => option === copyTargetYear - 1) ??
        copySourceYears.find((option) => option < copyTargetYear) ??
        copySourceYears[0] ??
        null);
  const copyCandidates =
    draft && copyFromYear !== null
      ? sortRecurring(
          items.filter(
            (item) =>
              item.regular === draft.regular &&
              (item.transfer === true) === draft.transfer &&
              !(draft.regular && item.name === '공용') &&
              item.year === copyFromYear,
          ),
        )
      : [];
  const sameItem = (a: RecurringItem, b: RecurringItem) =>
    a.kind === b.kind && a.purpose === b.purpose && matchesPerson(a.name, b.name);
  const copyDuplicateIds = new Set<string>();
  copyCandidates.forEach((candidate, index) => {
    const inTarget = items.some(
      (item) =>
        item.regular === candidate.regular &&
        (item.transfer === true) === (candidate.transfer === true) &&
        item.year === copyTargetYear &&
        sameItem(item, candidate),
    );
    const earlier = copyCandidates.slice(0, index).some((other) => sameItem(other, candidate));
    if (inTarget || earlier) copyDuplicateIds.add(candidate.id);
  });
  const copyPickedIds =
    copyPicked ??
    new Set(copyCandidates.filter((item) => !copyDuplicateIds.has(item.id)).map((item) => item.id));
  const copyChosen = copyCandidates.filter(
    (item) => copyPickedIds.has(item.id) && !copyDuplicateIds.has(item.id),
  );

  const copyItems = async () => {
    if (!draft || draft.id || !copyTargetValid || copyChosen.length === 0) return;
    const copyBase =
      Math.max(
        -10,
        ...items
          .filter(
            (cur) =>
              cur.year === copyTargetYear &&
              cur.regular === draft.regular &&
              (cur.transfer === true) === draft.transfer,
          )
          .map((cur) => cur.sortOrder ?? -10),
      ) + 10;
    const added: RecurringItem[] = copyChosen.map((item, index) => ({
      ...item,
      id: newRecurringId(),
      year: copyTargetYear,
      sortOrder: copyBase + index * 10,
    }));
    const next = sortRecurring([...items, ...added]);
    setItems(next);
    setDraft(null);
    setCopyOpen(false);
    setYear(copyTargetYear);
    setMode(draft.transfer ? 'transfer' : draft.regular ? 'regular' : 'bonus');
    setSynced(await saveRecurringItems(spaceId, next, added, localOnly));
  };

  /* 목록 항목 꾹 눌러 끌어 순서 바꾸기 — 보이는 목록(사람 필터 포함)의 새 순서를
     같은 연도·정기/비정기 전체 목록 자리에 끼워 넣고, 전체에 순서 값을 매겨 저장한다.
     그래야 사람을 걸러 본 상태에서 바꿔도 안 보이는 항목 순서가 흐트러지지 않는다. */
  const reorder = useReorder((listId, nextKeys) => {
    if (!canWrite) return;
    const listGroup: ListGroup =
      listId === 'rc-transfer' ? 'transfer' : listId === 'rc-bonus' ? 'bonus' : 'regular';
    const group = sortRecurring(
      items.filter((item) => item.year === year && groupOf(item) === listGroup),
    );
    const visibleIds = new Set(nextKeys);
    let slot = 0;
    const reorderedGroup = group.map((item) => {
      if (!visibleIds.has(item.id)) return item;
      const nextId = nextKeys[slot];
      slot += 1;
      return group.find((cur) => cur.id === nextId) ?? item;
    });
    const withOrder = reorderedGroup.map((item, index) => ({ ...item, sortOrder: index * 10 }));
    const byId = new Map(withOrder.map((item) => [item.id, item]));
    const next = sortRecurring(items.map((item) => byId.get(item.id) ?? item));
    /* 용도·금액순으로 보던 중 끌었으면 기본순으로 바꿔 바꾼 순서가 바로 보이게 한다 */
    if (sortOf(listGroup).key !== 'default') changeListSort(listGroup, 'default');
    setItems(next);
    void saveRecurringItems(spaceId, next, withOrder, localOnly).then(setSynced);
  });

  /* 사람 이름 선택은 상단 탭이 아니라 목록 카드 안에서 한다 — 고른 사람 내역만 보인다 */
  const personChips = (
    <div className="chips rc-card-people" role="tablist" aria-label={t('사람 이름 고르기')}>
      {['전체', ...(mode === 'bonus' ? bonusPeople : people)].map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={person === tab}
          className={person === tab ? 'p-chip is-on' : 'p-chip'}
          onClick={() => setPerson(tab)}
        >
          {tab === '전체' ? t('전체') : tab}
        </button>
      ))}
    </div>
  );

  /* 목록 카드 머리 — 제목 왼쪽, 우측 상단 필터 단추를 누르면 정렬 기준을 고른다.
     용도·금액순일 때 끌어서 순서를 바꾸면 기본순으로 바뀌어 바꾼 순서가 보인다 */
  const listHead = (group: ListGroup, title: string) => {
    const cur = sortOf(group);
    const curLabel =
      cur.key === 'default'
        ? t('기본순')
        : `${cur.key === 'purpose' ? t('용도순') : t('금액순')} ${cur.dir === 'asc' ? '↑' : '↓'}`;
    return (
      <div className="rc-list-head">
        <h2 className="rc-list-title">{t(title)}</h2>
        <div className="rc-sort-wrap">
          <button
            type="button"
            className={`rc-sort-btn${cur.key !== 'default' ? ' is-on' : ''}`}
            aria-label={t('{title} 정렬 고르기 (지금 {cur})', { title: t(title), cur: curLabel })}
            aria-haspopup="menu"
            aria-expanded={sortMenuOpen}
            onClick={() => setSortMenuOpen((open) => !open)}
          >
            <IconFilter />
          </button>
          {sortMenuOpen ? (
            <>
              <button
                type="button"
                className="rc-sort-backdrop"
                aria-label="정렬 고르기 닫기"
                onClick={() => setSortMenuOpen(false)}
              />
              <div
                className="rc-sort-menu"
                role="menu"
                aria-label={t('{title} 정렬 고르기', { title: t(title) })}
              >
                {(
                  [
                    ['default', '기본순'],
                    ['purpose', '용도순'],
                    ['amount', '금액순'],
                  ] as [ListSortKey, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={cur.key === key}
                    className={`rc-sort-item${cur.key === key ? ' is-on' : ''}`}
                    onClick={() => {
                      changeListSort(group, key);
                      setSortMenuOpen(false);
                    }}
                  >
                    <span className="rc-sort-check">
                      {cur.key === key ? <IconCheck /> : null}
                    </span>
                    {t(label)}
                    {cur.key === key && key !== 'default'
                      ? cur.dir === 'asc'
                        ? ' ↑'
                        : ' ↓'
                      : ''}
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    );
  };

  const row = (item: RecurringItem, list: RecurringItem[]) => {
    return (
    <button
      key={item.id}
      type="button"
      className={`rc-row${reorder.rowClass(item.id) ? ` ${reorder.rowClass(item.id)}` : ''}`}
      onClick={() => openEdit(item)}
      disabled={!canWrite}
      {...(canWrite
        ? reorder.rowProps(`rc-${groupOf(item)}`, item.id, list.map((cur) => cur.id))
        : {})}
    >
      <span
        className={
          people.findIndex((name) => matchesPerson(item.name, name)) === 0
            ? 'rc-pin is-hyun'
            : people.findIndex((name) => matchesPerson(item.name, name)) === 1
              ? 'rc-pin is-serin'
              : 'rc-pin'
        }
      >
        {item.name}
      </span>
      <span className="rc-row-main">
        <b>{item.purpose}</b>
      </span>
      <span className={item.kind === 'income' ? 'rc-amt is-inc' : 'rc-amt is-exp'}>
        {item.kind === 'income' ? '+' : '-'}
        {amt('list', item.amount)} {currencyUnit()}
      </span>
    </button>
    );
  };

  return (
    <div className={maskOn ? 'rc is-masked' : 'rc'}>
      {!localOnly && invitedSpaces.length > 0 ? (
        <div className="rc-spacebar">
          <label className="rc-space-label">
            <span className="sr-only">{t('재무결산 공간 고르기')}</span>
            <select value={spaceId} onChange={(event) => setSpaceId(event.target.value)}>
              <option value={ledgerId}>{t('{name} 재무결산', { name: ledgerName || t('내 가계부') })}</option>
              {invitedSpaces.map((space) => (
                <option key={space.ledgerId} value={space.ledgerId}>
                  {space.spaceName || t('초대받은 재무결산')}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {/* 여행 상세처럼 탭을 맨 위에 둔다 */}
      <ol className="tp-stepper rc-stepper" role="tablist" aria-label={t('이체현황·월간·비정기·연간 고르기')}>
        {(
          [
            ['transfer', '이체현황'],
            ['regular', '월간'],
            ['bonus', '비정기'],
            ['annual', '연간'],
          ] as [Mode, string][]
        ).map(([value, label]) => (
          <li key={value} className={`tp-step-unit${mode === value ? ' is-now' : ''}`}>
            <button
              className="tp-step-btn"
              role="tab"
              type="button"
              aria-selected={mode === value}
              aria-current={mode === value ? 'step' : undefined}
              onClick={() => setMode(value)}
            >
              <span className="tp-step-lb">{t(label)}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="rc-panel">
      {/* 연도 바꾸기 · 합계 — 한 카드 안에 (사람 선택은 목록 카드에서) */}
      <section
        className="card rc-tools dash"
        aria-label="연도 고르기, 합계"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          /* 왼쪽 가장자리 36px는 사이드 메뉴 스와이프 자리, 연도 버튼·선택칸 위에서는
             스와이프를 시작하지 않는다 */
          dashTouch.current =
            touch &&
            event.touches.length === 1 &&
            touch.clientX > 36 &&
            !(event.target as HTMLElement).closest('button, select')
              ? { x: touch.clientX, y: touch.clientY }
              : null;
        }}
        onTouchEnd={(event) => {
          /* 좌우 스와이프 — 왼쪽으로 밀면 다음 연도, 오른쪽으로 밀면 이전 연도.
             세로 스크롤과 헷갈리지 않게 가로 움직임이 더 클 때만 넘긴다. */
          const start = dashTouch.current;
          dashTouch.current = null;
          if (!start) return;
          const touch = event.changedTouches[0];
          if (!touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
          dashSwipedAt.current = Date.now();
          setYear((current) => current + (dx < 0 ? 1 : -1));
        }}
        onClickCapture={(event) => {
          /* 스와이프 직후 따라오는 누름은 금액 가리기 토글로 실행하지 않는다 */
          if (Date.now() - dashSwipedAt.current < 350) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          cardClick('summary')(event);
        }}
      >
        <div className="rc-year">
          <button
            type="button"
            className="month-btn"
            aria-label={t('이전 연도')}
            onClick={() => setYear(year - 1)}
          >
            ‹
          </button>
          <label className="rc-year-label">
            <span className="sr-only">{t('연도')}</span>
            <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {years.map((option) => (
                <option key={option} value={option}>
                  {t('{year}년', { year: option })}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="month-btn"
            aria-label={t('다음 연도')}
            onClick={() => setYear(year + 1)}
          >
            ›
          </button>
        </div>
        {/* 월 정기수입/지출 합계 — 연도 선택과 같은 카드, 연간에서는 전체·사람별 대시보드 */}
        <div
          className={`rc-summary${mode === 'annual' ? ' is-annual' : ''}${summaryLong ? ' is-long' : ''}`}
        >
        {mode === 'annual' ? (
          <div aria-label={t('{year}년 연간 전체·사람별 수입·지출·저축액', { year })}>
            <div className="rc-month-head">
              <span>{t('구분')}</span>
              <span>{t('수입')}</span>
              <span>{t('지출')}</span>
              <span>{t('저축액')}</span>
            </div>
            {annualRows.map((row) => (
              <div
                className={`rc-month-row${row.name === '전체' ? ' is-total' : ''}`}
                key={row.name}
              >
                <span>{row.name === '전체' ? t('전체') : row.name}</span>
                <span className="m-value inc"><b>{amt('summary', row.incomeTotal)}</b><i>{currencyUnit()}</i></span>
                <span className="m-value exp"><b>{amt('summary', row.expenseTotal)}</b><i>{currencyUnit()}</i></span>
                <span className={`m-value${row.saving < 0 ? ' is-neg' : ' inc'}`}>
                  <b>{amt('summary', row.saving)}</b><i>{currencyUnit()}</i>
                </span>
              </div>
            ))}
          </div>
        ) : mode === 'bonus' ? (
          <div aria-label={t('{year}년 비정기 전체·이름별 수입·지출·저축액', { year })}>
            <div className="rc-month-head">
              <span>{t('구분')}</span>
              <span>{t('수입')}</span>
              <span>{t('지출')}</span>
              <span>{t('저축액')}</span>
            </div>
            {bonusRows.map((row) => (
              <div
                className={`rc-month-row${row.name === '전체' ? ' is-total' : ''}`}
                key={row.name}
              >
                <span>{row.name === '전체' ? t('전체') : row.name}</span>
                <span className="m-value inc"><b>{amt('summary', row.income)}</b><i>{currencyUnit()}</i></span>
                <span className="m-value exp"><b>{amt('summary', row.expense)}</b><i>{currencyUnit()}</i></span>
                <span className={`m-value${row.saving < 0 ? ' is-neg' : ' inc'}`}>
                  <b>{amt('summary', row.saving)}</b><i>{currencyUnit()}</i>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div
            aria-label={
              mode === 'transfer'
                ? t('{year}년 이체 수입·지출·저축액', { year })
                : t('{year}년 월 정기수입·정기지출·저축액', { year })
            }
          >
            <div className="rc-month-head">
              <span>{t('구분')}</span>
              <span>{t('수입')}</span>
              <span>{t('지출')}</span>
              <span>{t('저축액')}</span>
            </div>
            {(mode === 'transfer' ? transferRows : monthlyRows).map((row) => (
              <div
                className={`rc-month-row${row.name === '전체' ? ' is-total' : ''}`}
                key={row.name}
              >
                <span>{row.name === '전체' ? t('전체') : row.name}</span>
                <span className="m-value inc"><b>{amt('summary', row.income)}</b><i>{currencyUnit()}</i></span>
                <span className="m-value exp"><b>{amt('summary', row.expense)}</b><i>{currencyUnit()}</i></span>
                <span className={`m-value${row.balance < 0 ? ' is-neg' : ' inc'}`}>
                  <b>{amt('summary', row.balance)}</b><i>{currencyUnit()}</i>
                </span>
              </div>
            ))}
          </div>
        )}
        </div>
      </section>

      {mode === 'transfer' ? null : trendCard}

      {loading ? (
        <section className="card rc-empty">{t('불러오는 중이에요…')}</section>
      ) : mode === 'annual' ? null : mode === 'regular' || mode === 'transfer' ? (
        <section
          className="card rc-list"
          aria-label={mode === 'transfer' ? t('이체 수입/지출 목록') : t('정기수입/지출 목록')}
          onClickCapture={cardClick('list')}
        >
          {mode === 'transfer' ? listHead('transfer', '이체 수입/지출') : listHead('regular', '정기수입/지출')}
          {personChips}
          {(mode === 'transfer' ? transferVisible : regularVisible).length > 0 ? (
            <div data-drag-list={mode === 'transfer' ? 'rc-transfer' : 'rc-regular'}>
              {(mode === 'transfer' ? transferVisible : regularVisible).map((item) =>
                row(item, mode === 'transfer' ? transferVisible : regularVisible),
              )}
            </div>
          ) : (
            <p className="rc-none">
              {t('{year}년', { year })}{person === '전체' ? '' : ` ${person}`}{' '}
              {mode === 'transfer' ? t('이체 수입·지출이 없어요.') : t('정기수입·정기지출이 없어요.')}
            </p>
          )}
        </section>
      ) : (
        <section className="card rc-list" aria-label={t('비정기 수입/지출 목록')} onClickCapture={cardClick('list')}>
          {listHead('bonus', '비정기 수입/지출')}
          {personChips}
          {bonuses.length > 0 ? (
            <div data-drag-list="rc-bonus">{bonuses.map((item) => row(item, bonuses))}</div>
          ) : (
            <p className="rc-none">
              {t('{year}년', { year })}{person === '전체' ? '' : ` ${person}`} {t('비정기 수입·지출이 없어요.')}
            </p>
          )}
        </section>
      )}

      </div>

      {!synced ? (
        <p className="sync warn">{t('지금은 이 기기에만 저장돼요 · DB 표가 생기면 함께 맞춰져요')}</p>
      ) : null}

      {canWrite && mode !== 'annual' ? (
        <button
          className="fab"
          type="button"
          aria-label={
            mode === 'bonus' ? t('비정기 항목 추가') : mode === 'transfer' ? t('이체 항목 추가') : t('정기 항목 추가')
          }
          onClick={() => openAdd(mode !== 'bonus', mode === 'transfer')}
        >
          <IconPlus />
        </button>
      ) : null}

      {inviting && !localOnly ? (
        <InviteDialog
          title="재무결산 함께 보기"
          contextName={spaceName}
          members={inviteMembers}
          memberNoun="함께 보는 사람"
          description={`${spaceName}에 초대하거나, 지금 함께 보는 사람의 권한을 봐요. 재무결산에만 따로 저장되고 가계부 함께 쓰는 사람과는 연동되지 않아요.`}
          note="초대한 주소로 로그인하면 재무결산에서 이 공간을 골라 볼 수 있어요."
          myRole={mySpaceRole}
          myEmail={myEmail}
          onClose={() => setInviting(false)}
          onInvite={handleInvite}
          onChangeRole={handleChangeRole}
          onRemove={handleRemove}
        />
      ) : null}

      {draft ? (
        <div className="sheet-wrap">
          <button
            className="backdrop"
            type="button"
            aria-label={t('닫기')}
            onClick={() => setDraft(null)}
          />
          <DragSheet
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rcTitle"
            onClose={() => setDraft(null)}
          >
            <div className="grip" />
            <div className="sheet-head">
              <h3 id="rcTitle">{t(draft.transfer ? (draft.id ? '이체 항목 수정' : '이체 항목 추가') : draft.regular ? (draft.id ? '정기 항목 수정' : '정기 항목 추가') : draft.id ? '비정기 항목 수정' : '비정기 항목 추가')}</h3>
              {/* 다른 수정 팝업처럼 글자 단추 대신 우상단 휴지통 하나로 */}
              <div className="tp-sheet-acts">
                {draft.id ? (
                  <button
                    className="tp-sheet-del"
                    type="button"
                    aria-label={t('이 항목 삭제하기')}
                    title={t('이 항목 삭제하기')}
                    onClick={() => void remove()}
                  >
                    <IconTrash />
                  </button>
                ) : null}
                <button
                  className="icon-btn sheet-close is-icon rc-sheet-close"
                  type="button"
                  aria-label={t('닫기')}
                  title={t('닫기')}
                  onClick={() => setDraft(null)}
                >
                  <IconClose />
                </button>
              </div>
            </div>
            <div className="sheet-body">
              <form
                className="entry-form rc-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                {/* 다른 연도 항목을 복사할 때는 용도·금액을 입력하지 않는다 — 복사 목록만 보여 준다 */}
                {copyOpen ? null : (
                <>
                {/* 정기/비정기는 탭에서 정해진다 — 폼에서 바꾸지 않는다 */}
                <div className="seg" role="tablist" aria-label={t('수입·지출 고르기')}>
                  {(
                    [
                      ['income', '수입'],
                      ['expense', '지출'],
                    ] as [RecurringKind, string][]
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      data-type={kind}
                      className={draft.kind === kind ? 'seg-btn is-on' : 'seg-btn'}
                      onClick={() => setDraft({ ...draft, kind })}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>

                <div className="group">
                  <span className="g-label">{t('이름')}</span>
                  <div className="chips">
                    {(namesFor(draft.regular).includes(draft.name)
                      ? namesFor(draft.regular)
                      : [...namesFor(draft.regular), draft.name]
                    ).map((name) => (
                      <button
                        key={name}
                        type="button"
                        className={draft.name === name ? 'p-chip is-on' : 'p-chip'}
                        onClick={() => setDraft({ ...draft, name })}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="rcPurpose">
                    {t('용도')}
                  </label>
                  <input
                    id="rcPurpose"
                    className="text-input"
                    type="text"
                    maxLength={80}
                    placeholder={t('예: 월급, 휴대폰 요금')}
                    value={draft.purpose}
                    onChange={(event) => setDraft({ ...draft, purpose: event.target.value })}
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="rcAmount">
                    {t('금액')}
                  </label>
                  <input
                    id="rcAmount"
                    className="amount-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={draft.amount ? formatAmount(Number(draft.amount)) : ''}
                    onChange={(event) =>
                      setDraft({ ...draft, amount: event.target.value.replace(/[^0-9]/g, '') })
                    }
                  />
                </div>

                </>
                )}

                <div className="group">
                  <label className="g-label" htmlFor="rcYear">
                    {t('연도')}
                  </label>
                  <input
                    id="rcYear"
                    className="text-input"
                    type="number"
                    inputMode="numeric"
                    min={2000}
                    max={2100}
                    value={draft.year}
                    onChange={(event) => setDraft({ ...draft, year: event.target.value })}
                  />
                </div>

                {/* 다른 연도 항목 복사 — 추가할 때만, 지금 탭 종류 항목만 복사한다 */}
                {!draft.id && copySourceYears.length > 0 ? (
                  <div className="group rc-copy">
                    <button
                      type="button"
                      className="rc-copy-toggle"
                      aria-expanded={copyOpen}
                      onClick={() => { setCopyOpen(!copyOpen); setError(''); }}
                    >
                      {t('다른 연도 항목 복사')} {copyOpen ? t('접기') : ''}
                    </button>
                    {copyOpen ? (
                      <>
                        <div className="chips rc-copy-years" role="tablist" aria-label={t('복사할 연도 고르기')}>
                          {copySourceYears.map((option) => (
                            <button
                              key={option}
                              type="button"
                              role="tab"
                              aria-selected={copyFromYear === option}
                              className={copyFromYear === option ? 'p-chip is-on' : 'p-chip'}
                              onClick={() => {
                                setCopyYear(option);
                                setCopyPicked(null);
                              }}
                            >
                              {t('{year}년', { year: option })}
                            </button>
                          ))}
                        </div>
                        <p className="rc-copy-note">
                          {copyTargetValid
                            ? t('{from}년 항목을 {to}년으로 복사해요. {to}년에 이미 있는 항목은 빼고 복사해요.', { from: copyFromYear, to: copyTargetYear })
                            : t('복사할 연도를 먼저 확인해 주세요.')}
                        </p>
                        <div className="rc-copy-list">
                          {copyCandidates.map((item) => {
                            const duplicate = copyDuplicateIds.has(item.id);
                            return (
                              <label
                                key={item.id}
                                className={`rc-copy-row${duplicate ? ' is-dup' : ''}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={!duplicate && copyPickedIds.has(item.id)}
                                  disabled={duplicate || !copyTargetValid}
                                  onChange={(event) => {
                                    const next = new Set(copyPickedIds);
                                    if (event.target.checked) next.add(item.id);
                                    else next.delete(item.id);
                                    setCopyPicked(next);
                                  }}
                                />
                                <span
                                  className={
                                    people.findIndex((name) => matchesPerson(item.name, name)) === 0
                                      ? 'rc-pin is-hyun'
                                      : people.findIndex((name) =>
                                            matchesPerson(item.name, name),
                                          ) === 1
                                        ? 'rc-pin is-serin'
                                        : 'rc-pin'
                                  }
                                >
                                  {item.name}
                                </span>
                                <span className="rc-row-main">
                                  <b>{item.purpose}</b>
                                  {duplicate ? <small>{t('이미 있음')}</small> : null}
                                </span>
                                <span className={item.kind === 'income' ? 'rc-amt is-inc' : 'rc-amt is-exp'}>
                                  {item.kind === 'income' ? '+' : '-'}
                                  {amt('list', item.amount)} {currencyUnit()}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          className="rc-copy-btn"
                          disabled={!copyTargetValid || copyChosen.length === 0}
                          onClick={() => void copyItems()}
                        >
                          {copyTargetValid ? t('선택한 {n}건 {year}년으로 복사하기', { n: copyChosen.length, year: copyTargetYear }) : t('선택한 {n}건 복사하기', { n: copyChosen.length })}
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : null}

                {error ? (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                ) : null}

                {copyOpen ? null : (
                  <button className="save-btn" type="submit">
                    {t('저장')}
                  </button>
                )}
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}
    </div>
  );
}
