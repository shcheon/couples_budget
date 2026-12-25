import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type TextareaHTMLAttributes,
} from 'react';
import {
  addCookbookMember,
  aiErrorText,
  deleteCookChallenge,
  deleteCookEntry,
  draftFromAi,
  fetchCookbookMembers,
  fetchCookChallenges,
  fetchCookEntries,
  fetchCookFeed,
  fetchMyCookbookSpaces,
  hasGeminiKey,
  syncAiKeys,
  mergeCookFeed,
  newCookId,
  peekChallengesLocal,
  peekCookbookLocal,
  peekCookFeedLocal,
  removeCookbookMember,
  updateCookbookMemberRole,
  upsertCookChallenge,
  upsertCookEntry,
  variationTipsFromAi,
  writeChallengesLocal,
  writeCookbookLocal,
  writeCookFeedLocal,
  type CookChallenge,
  type CookbookMember,
  type CookEntry,
} from '../lib/cookbook';
import {
  COOKBOOK_PHOTO_MAX,
  deleteCookbookPhoto,
  deleteCookbookPhotos,
  joinCookbookPhotoRefs,
  migrateLocalCookbookPhotos,
  peekCookbookPhotoUrls,
  resolveCookbookPhotoUrls,
  splitCookbookPhotoRefs,
  uploadCookbookPhoto,
} from '../lib/cookbookPhotos';
import { currentMonth, dayCore, monthText, pad2, shiftMonth, todayISO } from '../lib/format';
import { isLocalPhoto, isPhotoPermissionDenied, resizePhoto, saveLocalPhoto } from '../lib/tripPhotos';
import type { MemberRole } from '../types';
import { useI18n } from '../lib/i18n';
import DragSheet from './DragSheet';
import PhotoViewer from './PhotoViewer';
import {
  IconCalendar,
  IconCheck,
  IconChevron,
  IconClose,
  IconCookbook,
  IconEdit,
  IconList,
  IconPlus,
  IconShare,
  IconTrash,
} from './Icons';
import InviteDialog, { type InviteMember } from './InviteDialog';
import useReorder from './useReorder';

interface CookbookViewProps {
  ledgerId: string;
  canWrite: boolean;
  /** 게스트 모드 — 기기에만 저장, 초대 없음 */
  localOnly?: boolean;
  myEmail?: string;
  myName?: string;
  ledgerName?: string;
  ledgerRole?: MemberRole | null;
  inviteSignal?: number;
  onCanInviteChange?: (canInvite: boolean) => void;
  onMembersChange?: (names: string[]) => void;
}

type Tab = 'records' | 'challenges' | 'feed';

interface Draft {
  id: string | null;
  date: string;
  title: string;
  ingredients: string;
  steps: string;
  memo: string;
  cookName: string;
  /** 이미 있는 사진 참조들(최대 3장) — 수정·도전에서 옮겨 올 때 채워지고, 한 장씩 뺄 수 있다 */
  photoRefs: string[];
  /** 도전에서 옮겨 온 경우 그 도전 id — 저장하면 도전 목록에서 지운다 */
  fromChallengeId?: string;
}

interface ChallengeDraft {
  id: string | null;
  title: string;
  ingredients: string;
  steps: string;
  memo: string;
  /** 이미 있는 사진 참조들(최대 3장) */
  photoRefs: string[];
}

/** 작성 화면에서 새로 고른 사진 한 장 */
interface PickedPhoto {
  blob: Blob;
  mimeType: string;
  data: string;
  preview: string;
}

/** AI 자동완성 확인 팝업 — 누르면 바로 부르지 않고, 보낼 것·받을 것을 먼저 보여 준다 */
interface AiPick {
  ingredients: boolean;
  steps: boolean;
  /** 기타 — 자유 입력한 추가 요청을 프롬프트에 반영한다 */
  etc: boolean;
  etcText: string;
}

interface AiAsk {
  kind: 'record' | 'challenge' | 'tips';
  /** 자동완성 항목 선택 (요리팁 팝업에는 없음) — 기본값은 비어 있는 항목 체크 */
  pick?: AiPick;
  /** 팝업에 적을 설명 줄들 */
  lines: string[];
  /** 진행 중 프로그레스 아래 문구 */
  busyLabel: string;
  /** 기록 상세 요리팁일 때 대상 기록 */
  entry?: CookEntry;
}

/** 사진 blob 을 AI에 보낼 base64 로 바꾼다 */
const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? (reader.result.split(',')[1] ?? '') : '');
    reader.onerror = () => reject(new Error('사진을 읽지 못했어요.'));
    reader.readAsDataURL(blob);
  });

const dateLabel = (date: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : date;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 달력 한 장의 날짜들(앞뒤 달 날짜는 흐리게) — 일정 달력과 같은 모양 */
function cellsOf(month: string): { date: string; day: number; outside: boolean }[] {
  const [year, m] = month.split('-').map(Number);
  const lead = new Date(year, m - 1, 1).getDay();
  const last = new Date(year, m, 0).getDate();
  const total = Math.ceil((lead + last) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const day = new Date(year, m - 1, 1 - lead + i);
    return {
      date: `${day.getFullYear()}-${pad2(day.getMonth() + 1)}-${pad2(day.getDate())}`,
      day: day.getDate(),
      outside: day.getMonth() !== m - 1,
    };
  });
}

/**
 * 재료·조리법 입력칸 — 줄마다 왼쪽에 불릿/숫자를 보여 준다.
 * 표시는 입력칸 옆 거터에만 있고 실제 값(줄바꿈으로 나눈 텍스트)에는 들어가지 않아
 * 저장 데이터와 상세 화면 목록이 어긋나지 않는다. 긴 줄이 접히면 거터 줄 높이도
 * 숨은 거울(mirror)로 재서 맞추고, 입력칸 스크롤을 따라 거터도 함께 움직인다.
 * 빈 줄은 상세 목록처럼 건너뛰어 번호를 매기되, 마지막 빈 줄은 다음 번호를 미리 보여 준다.
 */
function MarkedTextarea({
  marker,
  value,
  onScroll,
  ...props
}: { marker: 'bullet' | 'number' } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<number[]>([]);
  const text = typeof value === 'string' ? value : '';
  const rows = text.split('\n');

  const syncGutter = () => {
    if (gutterRef.current && areaRef.current) {
      gutterRef.current.style.transform = `translateY(${-areaRef.current.scrollTop}px)`;
    }
  };

  useLayoutEffect(() => {
    const measure = () => {
      const mirror = mirrorRef.current;
      const area = areaRef.current;
      if (!mirror || !area) return;
      // 스크롤바 폭만큼 좁아진 입력칸 너비에 거울을 맞춰 접히는 줄 수를 같게 잰다
      mirror.style.width = `${area.clientWidth}px`;
      const next = Array.from(mirror.children, (child) => (child as HTMLElement).offsetHeight);
      setHeights((prev) =>
        prev.length === next.length && prev.every((height, i) => height === next[i])
          ? prev
          : next,
      );
      syncGutter();
    };
    measure();
    const area = areaRef.current;
    if (!area || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [text]);

  let count = 0;
  const marks = rows.map((row, index) => {
    if (!text) return '';
    const filled = row.trim().length > 0;
    if (filled) count += 1;
    else if (index !== rows.length - 1) return '';
    return marker === 'bullet' ? '•' : `${filled ? count : count + 1}.`;
  });

  return (
    <div className="cb-marked">
      <textarea
        {...props}
        ref={areaRef}
        value={value}
        onScroll={(event) => {
          syncGutter();
          onScroll?.(event);
        }}
      />
      <div className="cb-marked-gutter" aria-hidden="true">
        <div ref={gutterRef}>
          {marks.map((mark, index) => (
            <div key={index} style={heights[index] ? { height: heights[index] } : undefined}>
              {mark}
            </div>
          ))}
        </div>
      </div>
      <div className="cb-marked-mirror" aria-hidden="true" ref={mirrorRef}>
        {rows.map((row, index) => (
          <div key={index}>{row || '\u00a0'}</div>
        ))}
      </div>
    </div>
  );
}

/**
 * 사진 여러 장 — 인스타 게시물처럼 옆으로 넘겨 보고, 점과 장수(1/3)로
 * 몇 장인지·지금 몇 번째인지 보여 준다. 피드 카드와 상세 팝업이 함께 쓴다.
 */
function CookbookPhotoCarousel({
  refs,
  photoUrls,
  label,
  onTap,
}: {
  refs: string[];
  photoUrls: Record<string, string | null>;
  label: string;
  /** 사진 눌러 전체 보기 열기 — 지금 사진 번호를 넘기고, 넘긴 뒤의 클릭은 열기로 치지 않는다 */
  onTap?: (index: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const downXRef = useRef<number | null>(null);
  const [slide, setSlide] = useState(0);
  const shown = Math.min(slide, refs.length - 1);
  const goSlide = (index: number) => {
    const el = trackRef.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior: 'smooth' });
    setSlide(index);
  };
  return (
    <div className="cb-carousel">
      <div
        className="cb-carousel-track"
        ref={trackRef}
        role={onTap ? 'button' : undefined}
        tabIndex={onTap ? 0 : undefined}
        aria-label={
          onTap
            ? `${label} 사진 — 눌러서 전체 보기${refs.length > 1 ? ', 좌우로 넘기기' : ''}`
            : refs.length > 1
              ? `${label} 사진 ${refs.length}장 — 좌우로 넘기기`
              : `${label} 사진`
        }
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.clientWidth > 0) {
            setSlide(
              Math.min(refs.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))),
            );
          }
        }}
        onPointerDown={(event) => {
          downXRef.current = event.clientX;
        }}
        onClick={
          onTap
            ? (event) => {
                if (downXRef.current !== null && Math.abs(event.clientX - downXRef.current) > 12) {
                  return;
                }
                onTap(shown);
              }
            : undefined
        }
        onKeyDown={
          onTap
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onTap(shown);
                }
              }
            : undefined
        }
      >
        {refs.map((ref, index) => (
          <div className="cb-post-photo cb-carousel-slide" key={ref}>
            {photoUrls[ref] ? (
              <img
                src={photoUrls[ref] as string}
                alt=""
                draggable={false}
                loading={index === 0 ? 'eager' : 'lazy'}
                decoding="async"
              />
            ) : (
              <IconCookbook />
            )}
          </div>
        ))}
      </div>
      {refs.length > 1 ? (
        <>
          <span className="cb-carousel-count" aria-hidden="true">
            {shown + 1}/{refs.length}
          </span>
          <span className="cb-carousel-dots">
            {refs.map((ref, index) => (
              <button
                key={ref}
                type="button"
                className={index === shown ? 'is-on' : ''}
                aria-label={`${index + 1}번째 사진 보기`}
                onClick={(event) => {
                  event.stopPropagation();
                  goSlide(index);
                }}
              />
            ))}
          </span>
        </>
      ) : null}
    </div>
  );
}

export default function CookbookView({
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
}: CookbookViewProps) {
  const { t } = useI18n();
  /* 요리일지 공간 — 내 가계부의 요리일지가 기본, 초대받은 공간으로 바꿔 볼 수 있다.
     멤버십은 가계부·재무결산과 따로 관리한다. */
  const [spaceId, setSpaceId] = useState(ledgerId);
  /* AI 자동완성 확인 팝업 — 진행을 눌러야 AI를 부르고, 부르는 동안 프로그레스를 보여 준다 */
  const [aiAsk, setAiAsk] = useState<AiAsk | null>(null);
  const [aiAskBusy, setAiAskBusy] = useState(false);
  const [invitedSpaces, setInvitedSpaces] = useState<CookbookMember[]>([]);
  const [inviting, setInviting] = useState(false);
  const [spaceMembers, setSpaceMembers] = useState<CookbookMember[]>([]);
  const isOwnSpace = spaceId === ledgerId;
  const mySpaceRole: MemberRole | null = isOwnSpace
    ? ledgerRole
    : (invitedSpaces.find((space) => space.ledgerId === spaceId)?.role ?? null);
  const canWrite = isOwnSpace ? ledgerCanWrite : mySpaceRole !== 'viewer';
  const spaceName = isOwnSpace
    ? `${ledgerName || '내 가계부'} 요리일지`
    : invitedSpaces.find((space) => space.ledgerId === spaceId)?.spaceName || '초대받은 요리일지';

  useEffect(() => {
    setSpaceId(ledgerId);
  }, [ledgerId]);

  /* 다른 기기에서 넣은 AI 키를 서버에서 내려받아 둔다 */
  useEffect(() => {
    syncAiKeys();
  }, []);

  useEffect(() => {
    if (localOnly || !myEmail) return;
    let alive = true;
    void fetchMyCookbookSpaces(myEmail).then((spaces) => {
      if (alive) setInvitedSpaces(spaces.filter((space) => space.ledgerId !== ledgerId));
    });
    return () => {
      alive = false;
    };
  }, [localOnly, myEmail, ledgerId]);

  const reloadSpaceMembers = async () => {
    try {
      setSpaceMembers(await fetchCookbookMembers(spaceId));
    } catch {
      setSpaceMembers([]);
    }
  };

  useEffect(() => {
    if (localOnly) return;
    let alive = true;
    fetchCookbookMembers(spaceId)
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

  const canInvite = !localOnly && mySpaceRole === 'owner';
  useEffect(() => {
    onCanInviteChange?.(canInvite);
  }, [canInvite, onCanInviteChange]);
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
      if (!spaceMembers.some((member) => member.email.toLowerCase() === myEmail.toLowerCase())) {
        await addCookbookMember(spaceId, myEmail, myName, 'owner', spaceName).catch(() => undefined);
      }
      await addCookbookMember(spaceId, address, displayName, role, spaceName);
      await reloadSpaceMembers();
      return null;
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : '';
      if (text.includes('duplicate') || text.includes('23505') || text.includes('unique')) {
        return '이미 이 요리일지에 있는 주소예요.';
      }
      if (/cookbook_members|does not exist|schema cache/i.test(text)) {
        return '초대 표가 아직 없어요. supabase/cookbook.sql 실행이 필요해요.';
      }
      return '초대하지 못했어요. 이메일 주소를 확인해 주세요.';
    }
  };

  const handleChangeRole = async (
    member: InviteMember,
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    try {
      await updateCookbookMemberRole(spaceId, member.email, role);
      await reloadSpaceMembers();
      return null;
    } catch {
      return '권한을 바꾸지 못했어요.';
    }
  };

  const handleRemove = async (member: InviteMember): Promise<string | null> => {
    try {
      await removeCookbookMember(spaceId, member.email);
      await reloadSpaceMembers();
      return null;
    } catch {
      return '내보내지 못했어요. 잠시 뒤 다시 해 주세요.';
    }
  };

  /* 기록 — 기기 저장값을 먼저 보여 주고 DB 값이 오면 갈아 끼운다.
     DB 표가 없으면 기기 저장만으로 쓰고 그 사실을 알린다. */
  const [tab, setTab] = useState<Tab>('records');
  const [entries, setEntries] = useState<CookEntry[]>(() => peekCookbookLocal(ledgerId) ?? []);
  const [loading, setLoading] = useState(() => peekCookbookLocal(ledgerId) === null && !localOnly);
  /* null = 아직 DB 확인 전 — 확인 끝나기 전에는 기기 저장 문구를 띄우지 않는다 (v1.19.73) */
  const [synced, setSynced] = useState<boolean | null>(localOnly ? true : null);
  const [selected, setSelected] = useState<CookEntry | null>(null);
  /* 피드에서 연 기록은 보기만 — 다른 공간 기록을 지금 공간 기준으로 고치거나 지우지 않는다 */
  const [selectedReadOnly, setSelectedReadOnly] = useState(false);
  /* 기록 달력 — 보고 있는 달과 고른 날(null이면 그 달 전체) */
  const [calMonth, setCalMonth] = useState(currentMonth);
  const [calDate, setCalDate] = useState<string | null>(null);
  /* 달력 스와이프 애니메이션 — 가계부 달력과 같은 방식.
     손가락을 따라 달력이 움직이고, 놓으면 다음/이전 달이 밀려 들어오거나 제자리로 돌아온다. */
  const calTouchStart = useRef<{ x: number; y: number } | null>(null);
  const calSwipedAt = useRef(0);
  const calViewportRef = useRef<HTMLDivElement>(null);
  const calAnimTimer = useRef<number | null>(null);
  const calAnimating = useRef(false);
  const [calSlide, setCalSlide] = useState<{ x: number; animate: boolean }>({ x: 0, animate: false });
  useEffect(
    () => () => {
      if (calAnimTimer.current) window.clearTimeout(calAnimTimer.current);
    },
    [],
  );
  const calSlideBack = () => setCalSlide({ x: 0, animate: true });
  const finishCalSwipe = (dir: 1 | -1) => {
    const width = calViewportRef.current?.clientWidth ?? 320;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setCalSlide({ x: 0, animate: false });
      setCalMonth((current) => shiftMonth(current, dir));
      setCalDate(null);
      return;
    }
    calAnimating.current = true;
    setCalSlide({ x: dir === 1 ? -width : width, animate: true });
    calAnimTimer.current = window.setTimeout(() => {
      setCalMonth((current) => shiftMonth(current, dir));
      setCalDate(null);
      setCalSlide({ x: dir === 1 ? width : -width, animate: false });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setCalSlide({ x: 0, animate: true });
          calAnimTimer.current = window.setTimeout(() => {
            calAnimating.current = false;
          }, 240);
        });
      });
    }, 205);
  };
  /* 기록 보기 방식 — 달력(달력+그 달 목록) ↔ 리스트(전체 기록 월별 목록). 고른 방식은 기기에 남긴다 */
  const [recordsView, setRecordsView] = useState<'calendar' | 'list'>(() => {
    try {
      return localStorage.getItem('rb_cookbook_records_view') === 'list' ? 'list' : 'calendar';
    } catch {
      return 'calendar';
    }
  });
  /* 리스트 보기 페이징 — 처음 10개만 보여 주고, 아래로 스크롤해 끝이 보이면 10개씩 더 붙인다 */
  const [listVisibleCount, setListVisibleCount] = useState(10);
  const listSentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setListVisibleCount(10);
  }, [spaceId]);
  useEffect(() => {
    if (tab !== 'records' || recordsView !== 'list') return;
    const sentinel = listSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (observed) => {
        if (observed.some((item) => item.isIntersecting)) {
          setListVisibleCount((current) => Math.min(current + 10, entries.length));
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tab, recordsView, entries.length, listVisibleCount]);
  const toggleRecordsView = () => {
    setListVisibleCount(10);
    setRecordsView((current) => {
      const next = current === 'list' ? 'calendar' : 'list';
      try {
        localStorage.setItem('rb_cookbook_records_view', next);
      } catch {
        /* 저장 못 해도 이번 화면 전환은 그대로 */
      }
      return next;
    });
  };
  /* 기록 제목 검색 — 입력하면 달력·리스트 대신 제목이 맞는 기록만 보여 준다 */
  const [recordQuery, setRecordQuery] = useState('');
  /* 작성 화면 사진 순서 — 있는 사진(ref:)과 새로 고른 사진(picked:)을 섞어 끌어서 바꾼다.
     순서를 안 바꾼 동안은 빈 배열이라 있는 사진 먼저, 새 사진 뒤 순서 그대로다. */
  const [recordPhotoOrder, setRecordPhotoOrder] = useState<string[]>([]);
  const [challengePhotoOrder, setChallengePhotoOrder] = useState<string[]>([]);
  const photoReorder = useReorder((listId, next) => {
    if (listId === 'record-photos') setRecordPhotoOrder(next);
    if (listId === 'challenge-photos') setChallengePhotoOrder(next);
  });
  const orderedPhotoKeys = (refs: string[], picked: PickedPhoto[], order: string[]) => {
    const keys = [...refs.map((ref) => `ref:${ref}`), ...picked.map((item) => `picked:${item.preview}`)];
    const kept = order.filter((key) => keys.includes(key));
    return [...kept, ...keys.filter((key) => !kept.includes(key))];
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  /* 도전 — 해먹고 싶은 요리. 기록과 같은 저장 방식(기기 먼저, DB 표 있으면 맞춤) */
  const [challenges, setChallenges] = useState<CookChallenge[]>(
    () => peekChallengesLocal(ledgerId) ?? [],
  );
  const [challengeSynced, setChallengeSynced] = useState<boolean | null>(localOnly ? true : null);
  const [challengeDraft, setChallengeDraft] = useState<ChallengeDraft | null>(null);
  const [challengeError, setChallengeError] = useState('');
  /* 도전 상세 — 기록 상세처럼 가운데 뜨는 팝업으로 보여 주는 도전 */
  const [selectedChallenge, setSelectedChallenge] = useState<CookChallenge | null>(null);
  /* 피드 — 볼 수 있는 모든 요리일지 공간에서 다른 사람이 쓴 기록 (게스트는 없음).
     기기에 저장해 둔 피드를 먼저 보여 주고, DB에서 새로 받은 내역을 합쳐 붙인다. */
  const [feed, setFeed] = useState<CookEntry[]>(() =>
    localOnly ? [] : (peekCookFeedLocal(myEmail) ?? []),
  );
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [feedVisibleCount, setFeedVisibleCount] = useState(10);
  const feedSentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (tab !== 'feed') return;
    setFeedVisibleCount(10);
    if (localOnly) {
      setFeed([]);
      return;
    }
    const cached = peekCookFeedLocal(myEmail) ?? [];
    setFeed(cached);
    let alive = true;
    setFeedLoading(cached.length === 0);
    setFeedError('');
    fetchCookFeed(myEmail)
      .then((list) => {
        if (!alive) return;
        const merged = mergeCookFeed(cached, list);
        setFeed(merged);
        writeCookFeedLocal(myEmail, merged);
      })
      .catch(() => {
        /* 기기 저장분이 있으면 그걸 계속 보여 주고, 없을 때만 오류를 알린다 */
        if (alive && cached.length === 0) {
          setFeedError('피드를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.');
        }
      })
      .finally(() => {
        if (alive) setFeedLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, localOnly, myEmail]);
  useEffect(() => {
    if (tab !== 'feed') return;
    const sentinel = feedSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (observed) => {
        if (observed.some((item) => item.isIntersecting)) {
          setFeedVisibleCount((current) => Math.min(current + 10, feed.length));
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tab, feed.length, feedVisibleCount]);
  /* 기록 사진 참조(local:<id>·버킷 경로)를 화면 주소로 바꾼 값 */
  const [photoUrls, setPhotoUrls] = useState<Record<string, string | null>>({});
  const [photoNote, setPhotoNote] = useState('');
  /* 사진 전체 보기 — 피드·상세에서 사진을 누르면 전체화면으로 연다 (v2.0.36) */
  const [photoViewer, setPhotoViewer] = useState<{
    title: string;
    refs: string[];
    slide: number;
  } | null>(null);
  /* 보이는 기록(달력 목록·상세·수정 중) 사진만 주소를 발급받는다.
     전체 기록을 한꺼번에 발급·다운로드하면 첫 화면이 그만큼 늦어진다. */
  const visiblePhotoRefs = [
    ...(tab === 'records'
      ? entries
          .filter((entry, index) =>
            recordQuery.trim()
              ? entry.title.toLowerCase().includes(recordQuery.trim().toLowerCase())
              : recordsView === 'list'
                ? index < listVisibleCount
                : calDate
                  ? entry.date === calDate
                  : entry.date.startsWith(calMonth),
          )
          .flatMap((entry) => splitCookbookPhotoRefs(entry.photoUrl))
      : []),
    ...splitCookbookPhotoRefs(selected?.photoUrl ?? ''),
    ...(draft?.photoRefs ?? []),
    ...(tab === 'challenges'
      ? challenges.flatMap((challenge) => splitCookbookPhotoRefs(challenge.photoUrl))
      : []),
    ...(tab === 'feed'
      ? feed.slice(0, feedVisibleCount).flatMap((entry) => splitCookbookPhotoRefs(entry.photoUrl))
      : []),
    ...splitCookbookPhotoRefs(selectedChallenge?.photoUrl ?? ''),
    ...(challengeDraft?.photoRefs ?? []),
  ].filter(Boolean);
  const photoRefsKey = [...new Set(visiblePhotoRefs)].join('\n');
  useEffect(() => {
    const refs = photoRefsKey ? photoRefsKey.split('\n') : [];
    if (refs.length === 0) return;
    const peeked = peekCookbookPhotoUrls(refs);
    setPhotoUrls((current) => {
      const next = { ...current };
      refs.forEach((ref, index) => {
        if (peeked[index]) next[ref] = peeked[index];
      });
      return next;
    });
    if (peeked.every(Boolean)) return;
    let alive = true;
    void resolveCookbookPhotoUrls(refs).then((urls) => {
      if (!alive) return;
      setPhotoUrls((current) => {
        const next = { ...current };
        refs.forEach((ref, index) => {
          next[ref] = urls[index];
        });
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [photoRefsKey]);

  useEffect(() => {
    const local = peekCookbookLocal(spaceId) ?? [];
    setEntries(local);
    setSelected(null);
    setSynced(localOnly ? true : null);
    if (localOnly) {
      setSynced(true);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(local.length === 0);
    fetchCookEntries(spaceId)
      .then(async (remote) => {
        if (!alive) return;
        /* 기기에만 있던 기록·기기에서 더 새로 고친 기록은 DB로 올려 합친다
           (표가 처음 생긴 경우, 오프라인에서 고친 경우) */
        const remoteById = new Map(remote.map((entry) => [entry.id, entry]));
        const localNewer = local.filter((entry) => {
          const remoteEntry = remoteById.get(entry.id);
          return !remoteEntry || entry.updatedAt > remoteEntry.updatedAt;
        });
        for (const entry of localNewer) {
          await upsertCookEntry(spaceId, entry).catch(() => undefined);
        }
        if (!alive) return;
        const localNewerIds = new Set(localNewer.map((entry) => entry.id));
        let merged = [
          ...remote.filter((entry) => !localNewerIds.has(entry.id)),
          ...localNewer,
        ].sort(
          (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt),
        );
        setEntries(merged);
        writeCookbookLocal(spaceId, merged);
        setSynced(true);
        /* 기기에만 있던 사진 올리기 — 사진 저장소 SQL 실행 후 진입하면
           local: 참조를 클라우드 경로로 바꿔 함께 보는 사람과 공유한다 */
        if (myEmail && canWrite && merged.some((entry) => splitCookbookPhotoRefs(entry.photoUrl).some(isLocalPhoto))) {
          const changed = await migrateLocalCookbookPhotos(spaceId, merged, myEmail).catch(
            () => [],
          );
          if (!alive || changed.length === 0) return;
          const changedById = new Map(
            changed.map((entry) => [entry.id, { ...entry, updatedAt: new Date().toISOString() }]),
          );
          merged = merged.map((entry) => changedById.get(entry.id) ?? entry);
          setEntries(merged);
          writeCookbookLocal(spaceId, merged);
          setSelected((current) =>
            current ? (changedById.get(current.id) ?? current) : current,
          );
          for (const entry of changedById.values()) {
            await upsertCookEntry(spaceId, entry).catch(() => undefined);
          }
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
    // canWrite·myEmail 은 사진 올리기 판단에만 쓴다 — 공간이 바뀔 때만 다시 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId, localOnly]);

  useEffect(() => {
    const local = peekChallengesLocal(spaceId) ?? [];
    setChallenges(local);
    setChallengeDraft(null);
    setSelectedChallenge(null);
    setChallengeSynced(localOnly ? true : null);
    if (localOnly) {
      setChallengeSynced(true);
      return;
    }
    let alive = true;
    fetchCookChallenges(spaceId)
      .then(async (remote) => {
        if (!alive) return;
        /* 기기에만 있거나 기기에서 더 새로 고친 도전은 DB로 올려 합친다.
           photo_url 칸이 아직 없으면 사진 참조만 기기에 남고 글 내용은 올라간다. */
        const remoteById = new Map(remote.map((item) => [item.id, item]));
        const localNewer = local.filter((item) => {
          const remoteItem = remoteById.get(item.id);
          return !remoteItem || item.updatedAt > remoteItem.updatedAt;
        });
        for (const item of localNewer) {
          await upsertCookChallenge(spaceId, item).catch(() => undefined);
        }
        if (!alive) return;
        const localNewerIds = new Set(localNewer.map((item) => item.id));
        let merged = [...remote.filter((item) => !localNewerIds.has(item.id)), ...localNewer].sort(
          (a, b) => b.updatedAt.localeCompare(a.updatedAt),
        );
        setChallenges(merged);
        writeChallengesLocal(spaceId, merged);
        setChallengeSynced(true);
        /* 기기에만 있던 도전 사진 올리기 — 기록 사진과 같은 방식 */
        if (myEmail && canWrite && merged.some((item) => splitCookbookPhotoRefs(item.photoUrl).some(isLocalPhoto))) {
          const changed = await migrateLocalCookbookPhotos(spaceId, merged, myEmail).catch(
            () => [],
          );
          if (!alive || changed.length === 0) return;
          const changedById = new Map(
            changed.map((item) => [item.id, { ...item, updatedAt: new Date().toISOString() }]),
          );
          merged = merged.map((item) => changedById.get(item.id) ?? item);
          setChallenges(merged);
          writeChallengesLocal(spaceId, merged);
          setSelectedChallenge((current) =>
            current ? (changedById.get(current.id) ?? current) : current,
          );
          for (const item of changedById.values()) {
            await upsertCookChallenge(spaceId, item).catch(() => undefined);
          }
        }
      })
      .catch(() => {
        if (alive) setChallengeSynced(false);
      });
    return () => {
      alive = false;
    };
    // canWrite·myEmail 은 사진 올리기 판단에만 쓴다 — 공간이 바뀔 때만 다시 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId, localOnly]);

  /* 도전 사진 — 기록 사진과 같은 방식(1200px로 줄여 저장, AI 자동완성에도 쓴다).
     이미 있는 사진은 challengeDraft.photoRefs, 새로 고른 사진은 여기 쌓인다. 합쳐 최대 3장. */
  const [challengePhotos, setChallengePhotos] = useState<PickedPhoto[]>([]);
  const [challengeSaving, setChallengeSaving] = useState(false);

  const pickChallengePhotos = async (files: FileList | null) => {
    if (!files?.length || !challengeDraft) return;
    const room = COOKBOOK_PHOTO_MAX - challengeDraft.photoRefs.length - challengePhotos.length;
    if (room <= 0) {
      setChallengeError(`사진은 ${COOKBOOK_PHOTO_MAX}장까지 넣을 수 있어요.`);
      return;
    }
    try {
      const picked: PickedPhoto[] = [];
      for (const file of [...files].slice(0, room)) {
        const blob = await resizePhoto(file);
        const data = await blobToBase64(blob);
        picked.push({ blob, mimeType: 'image/jpeg', data, preview: URL.createObjectURL(blob) });
      }
      setChallengePhotos((current) => [...current, ...picked].slice(0, COOKBOOK_PHOTO_MAX));
      setChallengeError(
        files.length > room ? `사진은 ${COOKBOOK_PHOTO_MAX}장까지 넣을 수 있어요.` : '',
      );
    } catch {
      setChallengeError('사진을 읽지 못했어요. 다른 사진으로 다시 해 주세요.');
    }
  };

  const persistChallenges = (next: CookChallenge[]) => {
    setChallenges(next);
    writeChallengesLocal(spaceId, next);
  };

  const saveChallenge = async () => {
    if (!challengeDraft || challengeSaving) return;
    const title = challengeDraft.title.trim();
    if (!title) {
      setChallengeError('음식 이름을 적어 주세요.');
      return;
    }
    const challengeId = challengeDraft.id ?? newCookId();
    const oldPhotoRefs = splitCookbookPhotoRefs(
      challenges.find((item) => item.id === challengeDraft.id)?.photoUrl ?? '',
    );
    /* 사진 저장 — 기록과 같다. 새로 고른 사진은 클라우드에 올리고, 안 되면 이 기기에 저장한다. */
    const photoRefs = [...challengeDraft.photoRefs];
    const newRefs: string[] = [];
    let deviceOnlyPhoto = false;
    if (challengePhotos.length > 0) {
      setChallengeSaving(true);
      try {
        for (const picked of challengePhotos) {
          if (!localOnly && myEmail) {
            try {
              newRefs.push(
                await uploadCookbookPhoto(spaceId, challengeId, picked.blob, myEmail),
              );
            } catch (failure) {
              if (isPhotoPermissionDenied(failure)) {
                for (const ref of newRefs) void deleteCookbookPhoto(ref).catch(() => undefined);
                setChallengeError('읽기 전용이라 사진을 올릴 수 없어요. 사진을 빼고 저장해 주세요.');
                return;
              }
              newRefs.push(await saveLocalPhoto(picked.blob));
              deviceOnlyPhoto = true;
            }
          } else {
            newRefs.push(await saveLocalPhoto(picked.blob));
            deviceOnlyPhoto = true;
          }
        }
      } catch {
        for (const ref of newRefs) void deleteCookbookPhoto(ref).catch(() => undefined);
        setChallengeError('사진을 저장하지 못했어요. 다른 사진으로 다시 해 주세요.');
        return;
      } finally {
        setChallengeSaving(false);
      }
    }
    const pickedRefByPreview = new Map(challengePhotos.map((item, index) => [item.preview, newRefs[index]]));
    const photoUrl = joinCookbookPhotoRefs(
      orderedPhotoKeys(photoRefs, challengePhotos, challengePhotoOrder)
        .map((key) => (key.startsWith('ref:') ? key.slice(4) : pickedRefByPreview.get(key.slice(7))))
        .filter((ref): ref is string => Boolean(ref)),
    );
    const challenge: CookChallenge = {
      id: challengeId,
      title,
      ingredients: challengeDraft.ingredients.trim(),
      steps: challengeDraft.steps.trim(),
      memo: challengeDraft.memo.trim(),
      photoUrl,
      createdBy: myEmail,
      updatedAt: new Date().toISOString(),
    };
    setPhotoNote(
      deviceOnlyPhoto
        ? localOnly
          ? '사진은 이 기기에만 저장돼요'
          : '사진은 지금 이 기기에만 저장돼요 · 저장소가 준비되면 자동으로 올라가요'
        : '',
    );
    persistChallenges(
      [challenge, ...challenges.filter((item) => item.id !== challenge.id)].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
    setChallengeDraft(null);
    /* 상세 팝업에서 수정했으면 저장한 내용으로 상세도 갈아 끼운다(기록 상세와 같은 흐름) */
    setSelectedChallenge((current) => (current?.id === challenge.id ? challenge : current));
    if (!localOnly) {
      try {
        /* photo_url 칸이 아직 없으면 false — 사진 참조만 이 기기에 남았다는 뜻 */
        setChallengeSynced(await upsertCookChallenge(spaceId, challenge));
      } catch {
        setChallengeSynced(false);
      }
    }
    /* 뺀 옛 사진 정리 */
    for (const ref of oldPhotoRefs) {
      if (!splitCookbookPhotoRefs(challenge.photoUrl).includes(ref)) {
        void deleteCookbookPhoto(ref).catch(() => undefined);
      }
    }
  };

  const removeChallenge = async (challenge: CookChallenge, keepPhoto = false) => {
    persistChallenges(challenges.filter((item) => item.id !== challenge.id));
    setChallengeDraft(null);
    setSelectedChallenge((current) => (current?.id === challenge.id ? null : current));
    if (!localOnly) {
      try {
        await deleteCookChallenge(spaceId, challenge.id);
        setChallengeSynced(true);
      } catch {
        setChallengeSynced(false);
      }
    }
    /* 기록으로 옮겨 간 사진은 기록이 이어 쓰므로 지우지 않는다 */
    if (!keepPhoto && challenge.photoUrl) {
      void deleteCookbookPhotos(challenge.photoUrl).catch(() => undefined);
    }
  };

  const openChallengeAdd = (prefill?: Partial<ChallengeDraft>) => {
    setChallengeError('');
    setChallengePhotos([]);
    setChallengePhotoOrder([]);
    setChallengeDraft({
      id: null,
      title: '',
      ingredients: '',
      steps: '',
      memo: '',
      photoRefs: [],
      ...prefill,
    });
  };

  const openChallengeEdit = (challenge: CookChallenge) => {
    setChallengeError('');
    setChallengePhotos([]);
    setChallengePhotoOrder([]);
    setChallengeDraft({
      id: challenge.id,
      title: challenge.title,
      ingredients: challenge.ingredients,
      steps: challenge.steps,
      memo: challenge.memo,
      photoRefs: splitCookbookPhotoRefs(challenge.photoUrl),
    });
  };

  /* 도전 AI 자동완성 — 기록과 같다. 고른 재료·조리법 항목만 채운다.
     사진은 직접 고른 것만 쓴다(AI가 사진을 구해 붙이지 않는다). */
  const [challengeAiBusy, setChallengeAiBusy] = useState(false);

  const askChallengeAi = () => {
    if (!challengeDraft || challengeAiBusy) return;
    if (!challengeDraft.title.trim() && challengePhotos.length === 0) {
      setChallengeError('음식 이름을 적거나 사진을 골라 주세요.');
      return;
    }
    if (!hasGeminiKey()) {
      setChallengeError('설정 → AI 연결에서 API 키를 먼저 넣어 주세요.');
      return;
    }
    setAiAsk({
      kind: 'challenge',
      busyLabel: 'AI가 채우는 중…',
      lines: ['AI가 도와줄 항목을 골라 주세요.'],
      pick: {
        ingredients: !challengeDraft.ingredients.trim(),
        steps: !challengeDraft.steps.trim(),
        etc: false,
        etcText: '',
      },
    });
  };

  const fillChallengeFromAi = async (pick: AiPick) => {
    if (!challengeDraft || challengeAiBusy) return;
    setChallengeAiBusy(true);
    setChallengeError('');
    try {
      const filled = await draftFromAi({
        title: challengeDraft.title,
        photo: challengePhotos[0]
          ? { mimeType: challengePhotos[0].mimeType, data: challengePhotos[0].data }
          : undefined,
        ingredients: challengeDraft.ingredients,
        steps: challengeDraft.steps,
        memo: challengeDraft.memo,
        want: {
          ingredients: pick.ingredients || (pick.etc && !!pick.etcText.trim()),
          steps: pick.steps || (pick.etc && !!pick.etcText.trim()),
        },
        note: pick.etc ? pick.etcText : '',
      });
      setChallengeDraft((current) =>
        current
          ? {
              ...current,
              title: current.title.trim() || filled.title,
              ingredients:
                pick.ingredients || (pick.etc && pick.etcText.trim())
                  ? filled.ingredients
                  : current.ingredients,
              steps:
                pick.steps || (pick.etc && pick.etcText.trim()) ? filled.steps : current.steps,
            }
          : current,
      );
    } catch (failure) {
      setChallengeError(aiErrorText(failure));
    } finally {
      setChallengeAiBusy(false);
    }
  };

  /* 해먹었으면 기록으로 옮기기 — 기록 저장이 끝나면 도전에서 지운다 */
  const moveChallengeToRecord = (challenge: CookChallenge) => {
    setSelectedChallenge(null);
    openAdd({
      title: challenge.title,
      ingredients: challenge.ingredients,
      steps: challenge.steps,
      memo: challenge.memo,
      photoRefs: splitCookbookPhotoRefs(challenge.photoUrl),
      fromChallengeId: challenge.id,
    });
  };

  const persist = (next: CookEntry[]) => {
    setEntries(next);
    writeCookbookLocal(spaceId, next);
  };

  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!draft || saving) return;
    const title = draft.title.trim();
    if (!title) {
      setError('음식 이름을 적어 주세요.');
      return;
    }
    const entryId = draft.id ?? newCookId();
    const oldPhotoRefs = splitCookbookPhotoRefs(
      entries.find((item) => item.id === draft.id)?.photoUrl ??
        (draft.fromChallengeId
          ? (challenges.find((item) => item.id === draft.fromChallengeId)?.photoUrl ?? '')
          : ''),
    );
    /* 사진 저장 — 새로 고른 사진은 클라우드(비공개 버킷)에 올리고, 표·버킷이 아직 없거나
       게스트·오프라인이면 이 기기(IndexedDB)에 저장해 바로 보여 준다.
       SQL 실행 후 진입하면 기기 사진이 자동으로 올라간다. */
    const newRefs: string[] = [];
    let deviceOnlyPhoto = false;
    if (photos.length > 0) {
      setSaving(true);
      try {
        for (const picked of photos) {
          if (!localOnly && myEmail) {
            try {
              newRefs.push(await uploadCookbookPhoto(spaceId, entryId, picked.blob, myEmail));
            } catch (failure) {
              if (isPhotoPermissionDenied(failure)) {
                for (const ref of newRefs) void deleteCookbookPhoto(ref).catch(() => undefined);
                setError('읽기 전용이라 사진을 올릴 수 없어요. 사진을 빼고 저장해 주세요.');
                return;
              }
              /* 표·버킷이 아직 없거나 오프라인이면 기기 저장으로 물러난다 */
              newRefs.push(await saveLocalPhoto(picked.blob));
              deviceOnlyPhoto = true;
            }
          } else {
            newRefs.push(await saveLocalPhoto(picked.blob));
            deviceOnlyPhoto = true;
          }
        }
      } catch {
        for (const ref of newRefs) void deleteCookbookPhoto(ref).catch(() => undefined);
        setError('사진을 저장하지 못했어요. 다른 사진으로 다시 해 주세요.');
        return;
      } finally {
        setSaving(false);
      }
    }
    const pickedRefByPreview = new Map(photos.map((item, index) => [item.preview, newRefs[index]]));
    const photoUrl = joinCookbookPhotoRefs(
      orderedPhotoKeys(draft.photoRefs, photos, recordPhotoOrder)
        .map((key) => (key.startsWith('ref:') ? key.slice(4) : pickedRefByPreview.get(key.slice(7))))
        .filter((ref): ref is string => Boolean(ref)),
    );
    const entry: CookEntry = {
      id: entryId,
      date: draft.date || todayISO(),
      title,
      ingredients: draft.ingredients.trim(),
      steps: draft.steps.trim(),
      memo: draft.memo.trim(),
      aiTips: entries.find((item) => item.id === entryId)?.aiTips ?? '',
      shared: entries.find((item) => item.id === entryId)?.shared ?? false,
      rating: 0,
      cookName: draft.cookName.trim(),
      photoUrl,
      createdBy: myEmail,
      updatedAt: new Date().toISOString(),
    };
    setPhotoNote(
      deviceOnlyPhoto
        ? localOnly
          ? '사진은 이 기기에만 저장돼요'
          : '사진은 지금 이 기기에만 저장돼요 · 저장소가 준비되면 자동으로 올라가요'
        : '',
    );
    const next = [entry, ...entries.filter((item) => item.id !== entry.id)].sort(
      (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt),
    );
    persist(next);
    const fromChallengeId = draft.fromChallengeId;
    setDraft(null);
    setSelected(entry);
    if (fromChallengeId) {
      const challenge = challenges.find((item) => item.id === fromChallengeId);
      if (challenge) void removeChallenge(challenge, true);
    }
    if (!localOnly) {
      try {
        setSynced(await upsertCookEntry(spaceId, entry));
      } catch {
        setSynced(false);
      }
    }
    /* 뺀 옛 사진 정리 */
    for (const ref of oldPhotoRefs) {
      if (!splitCookbookPhotoRefs(entry.photoUrl).includes(ref)) {
        void deleteCookbookPhoto(ref).catch(() => undefined);
      }
    }
  };

  const remove = async (entry: CookEntry) => {
    persist(entries.filter((item) => item.id !== entry.id));
    setSelected(null);
    setDraft(null);
    if (!localOnly) {
      try {
        await deleteCookEntry(spaceId, entry.id);
        setSynced(true);
      } catch {
        setSynced(false);
      }
    }
    if (entry.photoUrl) void deleteCookbookPhotos(entry.photoUrl).catch(() => undefined);
  };

  const openAdd = (prefill?: Partial<Draft>) => {
    setError('');
    setPhotos([]);
    setRecordPhotoOrder([]);
    setDraft({
      id: null,
      date: todayISO(),
      title: '',
      ingredients: '',
      steps: '',
      memo: '',
      cookName: myName,
      photoRefs: [],
      ...prefill,
    });
  };

  const openEdit = (entry: CookEntry) => {
    setError('');
    setPhotos([]);
    setRecordPhotoOrder([]);
    setDraft({
      id: entry.id,
      date: entry.date || todayISO(),
      title: entry.title,
      ingredients: entry.ingredients,
      steps: entry.steps,
      memo: entry.memo,
      cookName: entry.cookName,
      photoRefs: splitCookbookPhotoRefs(entry.photoUrl),
    });
  };

  /* 고른 사진들 — AI 초안에도 쓰고(첫 장), 기록과 함께 저장한다.
     고를 때 긴 쪽 1200px JPEG 로 줄여 두고 저장·초안에 같은 것을 쓴다.
     이미 있는 사진은 draft.photoRefs, 합쳐 최대 3장. */
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [aiBusy, setAiBusy] = useState(false);

  const pickPhotos = async (files: FileList | null) => {
    if (!files?.length || !draft) return;
    const room = COOKBOOK_PHOTO_MAX - draft.photoRefs.length - photos.length;
    if (room <= 0) {
      setError(`사진은 ${COOKBOOK_PHOTO_MAX}장까지 넣을 수 있어요.`);
      return;
    }
    try {
      const picked: PickedPhoto[] = [];
      for (const file of [...files].slice(0, room)) {
        const blob = await resizePhoto(file);
        const data = await blobToBase64(blob);
        picked.push({ blob, mimeType: 'image/jpeg', data, preview: URL.createObjectURL(blob) });
      }
      setPhotos((current) => [...current, ...picked].slice(0, COOKBOOK_PHOTO_MAX));
      setError(files.length > room ? `사진은 ${COOKBOOK_PHOTO_MAX}장까지 넣을 수 있어요.` : '');
    } catch {
      setError('사진을 읽지 못했어요. 다른 사진으로 다시 해 주세요.');
    }
  };

  const askDraftAi = () => {
    if (!draft || aiBusy) return;
    if (!draft.title.trim() && photos.length === 0) {
      setError('음식 이름을 적거나 사진을 골라 주세요.');
      return;
    }
    if (!hasGeminiKey()) {
      setError('설정 → AI 연결에서 API 키를 먼저 넣어 주세요.');
      return;
    }
    setAiAsk({
      kind: 'record',
      busyLabel: 'AI가 채우는 중…',
      lines: ['AI가 도와줄 항목을 골라 주세요.'],
      pick: {
        ingredients: !draft.ingredients.trim(),
        steps: !draft.steps.trim(),
        etc: false,
        etcText: '',
      },
    });
  };

  const fillDraftFromAi = async (pick: AiPick) => {
    if (!draft || aiBusy) return;
    setAiBusy(true);
    setError('');
    try {
      /* 이미 적어 둔 재료·조리법·메모를 함께 보내 고른 칸만 그 내용에 맞게 채운다.
         사진은 직접 고른 것만 쓰고, AI가 사진을 구해 붙이지 않는다. */
      const filled = await draftFromAi({
        title: draft.title,
        photo: photos[0] ? { mimeType: photos[0].mimeType, data: photos[0].data } : undefined,
        ingredients: draft.ingredients,
        steps: draft.steps,
        memo: draft.memo,
        want: {
          ingredients: pick.ingredients || (pick.etc && !!pick.etcText.trim()),
          steps: pick.steps || (pick.etc && !!pick.etcText.trim()),
        },
        note: pick.etc ? pick.etcText : '',
      });
      setDraft((current) =>
        current
          ? {
              ...current,
              title: current.title.trim() || filled.title,
              ingredients:
                pick.ingredients || (pick.etc && pick.etcText.trim())
                  ? filled.ingredients
                  : current.ingredients,
              steps:
                pick.steps || (pick.etc && pick.etcText.trim()) ? filled.steps : current.steps,
            }
          : current,
      );
    } catch (failure) {
      setError(aiErrorText(failure));
    } finally {
      setAiBusy(false);
    }
  };

  /* AI 요리팁 — 받은 팁은 기록 항목(aiTips)으로 저장해 다시 열어도 보인다 */
  const [tipsBusy, setTipsBusy] = useState(false);
  const [tipsError, setTipsError] = useState('');

  const askTipsAi = (entry: CookEntry) => {
    if (tipsBusy) return;
    if (!hasGeminiKey()) {
      setTipsError('설정 → AI 연결에서 API 키를 먼저 넣어 주세요.');
      return;
    }
    setAiAsk({
      kind: 'tips',
      entry,
      busyLabel: 'AI가 요리팁을 생각하는 중…',
      lines: ['AI가 더 맛있어지는 팁 3~4개를 알려 주고, 기록에 저장해요.'],
    });
  };

  const loadTips = async (entry: CookEntry) => {
    if (tipsBusy) return;
    setTipsBusy(true);
    setTipsError('');
    try {
      const items = await variationTipsFromAi(entry);
      const updated: CookEntry = {
        ...entry,
        aiTips: items.join('\n'),
        updatedAt: new Date().toISOString(),
      };
      const next = entries.map((item) => (item.id === entry.id ? updated : item));
      persist(next);
      setSelected((current) => (current?.id === entry.id ? updated : current));
      if (!localOnly) {
        try {
          setSynced(await upsertCookEntry(spaceId, updated));
        } catch {
          setSynced(false);
        }
      }
    } catch (failure) {
      setTipsError(aiErrorText(failure));
    } finally {
      setTipsBusy(false);
    }
  };

  /* AI 요리팁 지우기 — 내용이 안 맞을 때 팁만 비우고 기록은 그대로 둔다 */
  const clearTips = async (entry: CookEntry) => {
    if (tipsBusy || !entry.aiTips) return;
    const updated: CookEntry = {
      ...entry,
      aiTips: '',
      updatedAt: new Date().toISOString(),
    };
    persist(entries.map((item) => (item.id === entry.id ? updated : item)));
    setSelected((current) => (current?.id === entry.id ? updated : current));
    setTipsError('');
    if (!localOnly) {
      try {
        setSynced(await upsertCookEntry(spaceId, updated));
      } catch {
        setSynced(false);
      }
    }
  };

  /* 피드 공유 켜고 끄기 — 공유하기를 누른 기록만 다른 사람 피드에 보인다 */
  const [shareBusy, setShareBusy] = useState(false);
  const toggleShare = async (entry: CookEntry) => {
    if (shareBusy) return;
    setShareBusy(true);
    const updated: CookEntry = {
      ...entry,
      shared: !entry.shared,
      updatedAt: new Date().toISOString(),
    };
    persist(entries.map((item) => (item.id === entry.id ? updated : item)));
    setSelected((current) => (current?.id === entry.id ? updated : current));
    if (!localOnly) {
      try {
        setSynced(await upsertCookEntry(spaceId, updated));
      } catch {
        setSynced(false);
      }
    }
    setShareBusy(false);
  };

  /* 확인 팝업에서 진행을 누르면 그제야 AI를 부른다. 부르는 동안 팝업에 프로그레스를 보여 주고,
     끝나면(성공이든 오류든) 팝업을 닫아 결과·오류 문구가 원래 화면에 보이게 한다. */
  const runAiAsk = async () => {
    if (!aiAsk || aiAskBusy) return;
    setAiAskBusy(true);
    try {
      const pick = aiAsk.pick ?? { ingredients: true, steps: true, etc: false, etcText: '' };
      if (aiAsk.kind === 'record') await fillDraftFromAi(pick);
      else if (aiAsk.kind === 'challenge') await fillChallengeFromAi(pick);
      else if (aiAsk.entry) await loadTips(aiAsk.entry);
    } finally {
      setAiAskBusy(false);
      setAiAsk(null);
    }
  };

  const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

  /* 제목 검색 결과 — 검색 중에는 달·날짜와 상관없이 맞는 기록을 전부 보여 준다 */
  const recordNeedle = recordQuery.trim().toLowerCase();
  const searchedEntries = recordNeedle
    ? entries.filter((entry) => entry.title.toLowerCase().includes(recordNeedle))
    : entries;

  /* 기록 달력 목록 — 날짜를 고르면 그날만, 안 고르거나 다시 누르면 그 달 전체 */
  const monthEntries = entries.filter((entry) => entry.date.startsWith(calMonth));
  const listedEntries = calDate
    ? entries.filter((entry) => entry.date === calDate)
    : monthEntries;
  const countOn = (date: string) => entries.filter((entry) => entry.date === date).length;

  /* 리스트 보기 — 보여 줄 만큼(10개씩)만 잘라 월별로 묶는다(기록은 날짜 내림차순으로 들어온다) */
  const entriesByMonth: { month: string; items: CookEntry[] }[] = [];
  for (const entry of entries.slice(0, listVisibleCount)) {
    const month = entry.date.slice(0, 7);
    const group = entriesByMonth[entriesByMonth.length - 1];
    if (group && group.month === month) group.items.push(entry);
    else entriesByMonth.push({ month, items: [entry] });
  }

  /* 기록 한 줄 — 달력 보기 목록과 리스트 보기가 같은 줄을 쓴다 */
  const entryRow = (entry: CookEntry) => (
    <button
      key={entry.id}
      type="button"
      className="cb-row"
      onClick={() => {
        setTipsError('');
        setSelectedReadOnly(false);
        setSelected(entry);
      }}
    >
      {thumbWithCount(entry.photoUrl)}
      <span className="cb-row-main">
        <b>{entry.title}</b>
        <small>
          {dateLabel(entry.date)}
          {entry.cookName ? ` · ${entry.cookName}` : ''}
        </small>
      </span>
      {entry.shared ? (
        <span className="cb-shared-check" title="피드에 공유 중" aria-label="피드에 공유 중">
          <IconCheck />
        </span>
      ) : null}
    </button>
  );

  /* 피드 카드 — 다른 사람이 공유한 기록을 인스타 게시물처럼. 사진은 전체 보기, 다른 부분은 상세(보기만) */
  const feedCard = (entry: CookEntry) => {
    const author = entry.cookName || entry.createdBy.split('@')[0] || '요리일지';
    const refs = splitCookbookPhotoRefs(entry.photoUrl);
    const open = () => {
      setTipsError('');
      setSelectedReadOnly(true);
      setSelected(entry);
    };
    return (
      <article key={`${entry.spaceId}-${entry.id}`} className="card cb-feed-card">
        <button type="button" className="cb-feed-main" onClick={open}>
          <span className="cb-post-head cb-feed-head">
            <span className="cb-post-avatar" aria-hidden="true">
              {author.slice(0, 1)}
            </span>
            <span className="cb-post-who">
              <b>{author}</b>
              <small>
                {dateLabel(entry.date)}
              </small>
            </span>
          </span>
        </button>
        {refs.length > 0 ? (
          <CookbookPhotoCarousel
            refs={refs}
            photoUrls={photoUrls}
            label={entry.title}
            onTap={(index) => setPhotoViewer({ title: entry.title, refs, slide: index })}
          />
        ) : (
          <button type="button" className="cb-feed-main" onClick={open} aria-label={`${entry.title} 상세 보기`}>
            <span className="cb-post-photo cb-feed-photo" aria-hidden="true">
              <IconCookbook />
            </span>
          </button>
        )}
        <button type="button" className="cb-feed-main" onClick={open}>
          <span className="cb-feed-body">
            <b>{entry.title}</b>
            {entry.memo ? <span className="cb-feed-memo">{entry.memo}</span> : null}
          </span>
        </button>
      </article>
    );
  };

  /* 목록 썸네일은 첫 장 + 여러 장이면 장수 배지 (인스타 목록의 겹친 사진 표시처럼) */
  const thumbWithCount = (photoUrl: string) => {
    const refs = splitCookbookPhotoRefs(photoUrl);
    const src = refs[0] ? (photoUrls[refs[0]] ?? null) : null;
    return (
      <span className="cb-thumb" aria-hidden="true">
        {src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <IconCookbook />}
        {refs.length > 1 ? <span className="cb-thumb-count">{refs.length}</span> : null}
      </span>
    );
  };

  /* 상세 사진 — 여러 장이면 인스타처럼 넘겨 보고 점·장수가 보인다.
     사진이 없으면 placeholder 를 정한 쪽만 빈 칸을 보여 준다 */
  const detailPhotos = (photoUrl: string, showEmpty: boolean, label: string) => {
    const refs = splitCookbookPhotoRefs(photoUrl);
    if (refs.length === 0) {
      return showEmpty ? (
        <div className="cb-post-photo" aria-hidden="true">
          <IconCookbook />
        </div>
      ) : null;
    }
    return (
      <CookbookPhotoCarousel
        refs={refs}
        photoUrls={photoUrls}
        label={label}
        onTap={(index) => setPhotoViewer({ title: label, refs, slide: index })}
      />
    );
  };

  /* 작성 화면 사진 칸 — 있는 사진·새로 고른 사진을 나란히, 한 장씩 빼기, 최대 3장까지 추가.
     썸네일을 꾹 눌러 끌면 순서가 바뀐다(기록·도전 작성 화면 공통, 여행 사진 격자와 같은 방식). */
  const composePhotos = (options: {
    listId: 'record-photos' | 'challenge-photos';
    order: string[];
    refs: string[];
    picked: PickedPhoto[];
    label: string;
    onRemoveRef: (ref: string) => void;
    onRemovePicked: (index: number) => void;
    onPick: (files: FileList | null) => void;
  }) => {
    const keys = orderedPhotoKeys(options.refs, options.picked, options.order);
    return (
    <div className="cb-compose-photos" data-drag-list={options.listId}>
      {keys.map((key) => {
        const ref = key.startsWith('ref:') ? key.slice(4) : null;
        const pickedIndex = ref === null
          ? options.picked.findIndex((item) => item.preview === key.slice(7))
          : -1;
        const picked = pickedIndex >= 0 ? options.picked[pickedIndex] : null;
        return (
        <span
          className={`cb-compose-thumb ${photoReorder.rowClass(key)}`}
          key={key}
          {...photoReorder.rowProps(options.listId, key, keys, { grid: true })}
        >
          {ref !== null ? (
            photoUrls[ref] ? <img src={photoUrls[ref] as string} alt="" draggable={false} /> : <IconCookbook />
          ) : picked ? (
            <img src={picked.preview} alt="" draggable={false} />
          ) : null}
          <button
            type="button"
            className="cb-compose-thumb-x"
            aria-label="이 사진 빼기"
            data-no-drag
            onClick={() => (ref !== null ? options.onRemoveRef(ref) : options.onRemovePicked(pickedIndex))}
          >
            <IconClose />
          </button>
        </span>
        );
      })}
      {options.refs.length + options.picked.length < COOKBOOK_PHOTO_MAX ? (
        <label className="cb-compose-thumb cb-compose-add">
          <IconCookbook />
          <b>{options.refs.length + options.picked.length === 0 ? '사진 고르기' : '사진 추가'}</b>
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            aria-label={options.label}
            onChange={(event) => {
              options.onPick(event.target.files);
              event.target.value = '';
            }}
          />
        </label>
      ) : null}
    </div>
    );
  };

  return (
    <div className="cb">
      {invitedSpaces.length > 0 ? (
        <div className="rc-spacebar">
          <label className="rc-space-label">
            <span className="sr-only">{t('요리일지 공간 고르기')}</span>
            <select value={spaceId} onChange={(event) => setSpaceId(event.target.value)}>
              <option value={ledgerId}>{t('{name} 요리일지', { name: ledgerName || t('내 가계부') })}</option>
              {invitedSpaces.map((space) => (
                <option key={space.ledgerId} value={space.ledgerId}>
                  {space.spaceName || t('초대받은 요리일지')}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <ol className="tp-stepper cb-stepper" role="tablist" aria-label={t('기록·도전·피드 고르기')}>
        {(
          [
            ['records', '기록'],
            ['challenges', '도전'],
            ['feed', '피드'],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <li key={value} className={`tp-step-unit${tab === value ? ' is-now' : ''}`}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === value}
              className="tp-step-btn"
              onClick={() => setTab(value)}
            >
              <span className="tp-step-lb">{t(label)}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="rc-panel">
        {tab === 'records' ? (
          loading ? (
            <section className="card rc-empty">{t('불러오는 중이에요…')}</section>
          ) : entries.length === 0 ? (
            <section className="card tp-guide-card cb-guide" aria-label={t('요리일지 시작 안내')}>
              <h2>{t('해먹은 요리를 기록해 보세요')}</h2>
              <p>
                {t('음식 이름이나 사진만 넣으면 AI가 재료·조리법 초안을 채워 줘요. 도전 탭에서는 해먹고 싶은 요리의 빈 재료·조리법도 AI로 채울 수 있어요.')}
              </p>
              {canWrite ? (
                <button className="save-btn" type="button" onClick={() => openAdd()}>
                  {t('첫 기록 추가')}
                </button>
              ) : null}
            </section>
          ) : (
            <>
              <div className="cb-searchbar">
              <div className="search cb-search">
                <svg className="search-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                  <circle cx="9" cy="9" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
                  <path d="M13 13.2 17 17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
                </svg>
                <input
                  className="search-input"
                  type="search"
                  autoComplete="off"
                  enterKeyHint="search"
                  placeholder={t('요리 제목으로 찾기')}
                  aria-label={t('요리 제목 검색')}
                  value={recordQuery}
                  onChange={(event) => setRecordQuery(event.target.value)}
                />
                {recordQuery ? (
                  <button
                    className="search-clear"
                    type="button"
                    aria-label={t('검색어 지우기')}
                    onClick={() => setRecordQuery('')}
                  >
                    <IconClose />
                  </button>
                ) : null}
              </div>
              <button
                className="cb-view-btn"
                type="button"
                aria-pressed={recordsView === 'list'}
                aria-label={recordsView === 'list' ? t('달력 보기로 바꾸기') : t('리스트 보기로 바꾸기')}
                onClick={toggleRecordsView}
              >
                {recordsView === 'list' ? <IconCalendar /> : <IconList />}
                {recordsView === 'list' ? t('달력') : t('리스트')}
              </button>
              </div>
              {recordNeedle ? (
                <section className="card cb-list" aria-label={t('검색 결과')}>
                  <h2 className="rc-list-title">
                    {searchedEntries.length
                      ? t('검색 결과 {n}개', { n: searchedEntries.length })
                      : t('검색 결과')}
                  </h2>
                  {searchedEntries.length === 0 ? (
                    <p className="cb-rec-note">
                      {t('제목에 “{q}”이 들어간 기록이 없어요.', { q: recordQuery.trim() })}
                    </p>
                  ) : (
                    searchedEntries.map(entryRow)
                  )}
                </section>
              ) : (
                <>
              {recordsView === 'list' ? (
                <>
                  {entriesByMonth.map((group) => (
                    <section
                      key={group.month}
                      className="card cb-list"
                      aria-label={t('{month} 요리 기록', { month: monthText(group.month) })}
                    >
                      <h2 className="rc-list-title">{monthText(group.month)}</h2>
                      {group.items.map(entryRow)}
                    </section>
                  ))}
                  {listVisibleCount < entries.length ? (
                    <div ref={listSentinelRef} className="cb-list-sentinel" aria-hidden="true" />
                  ) : null}
                </>
              ) : (
                <>
              <section
                className="card cb-cal"
                aria-label="요리 기록 달력"
                onTouchStart={(event) => {
                  const touch = event.touches[0];
                  /* 왼쪽 가장자리 36px는 사이드 메뉴 스와이프 자리라 달 넘기기가 겹치지 않게 비운다 */
                  calTouchStart.current =
                    touch && event.touches.length === 1 && touch.clientX > 36 && !calAnimating.current
                      ? { x: touch.clientX, y: touch.clientY }
                      : null;
                }}
                onTouchMove={(event) => {
                  const start = calTouchStart.current;
                  if (!start) return;
                  const touch = event.touches[0];
                  if (!touch) return;
                  const dx = touch.clientX - start.x;
                  const dy = touch.clientY - start.y;
                  if (Math.abs(dx) <= Math.abs(dy)) {
                    if (calSlide.x !== 0) calSlideBack();
                    return;
                  }
                  if (Math.abs(dx) > 8) calSwipedAt.current = Date.now();
                  setCalSlide({ x: dx, animate: false });
                }}
                onTouchCancel={() => {
                  calTouchStart.current = null;
                  calSlideBack();
                }}
                onTouchEnd={(event) => {
                  /* 좌우 스와이프 — 왼쪽으로 밀면 다음 달, 오른쪽으로 밀면 이전 달 */
                  const start = calTouchStart.current;
                  calTouchStart.current = null;
                  if (!start) return;
                  const touch = event.changedTouches[0];
                  if (!touch) {
                    calSlideBack();
                    return;
                  }
                  const dx = touch.clientX - start.x;
                  const dy = touch.clientY - start.y;
                  if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) {
                    calSlideBack();
                    return;
                  }
                  calSwipedAt.current = Date.now();
                  finishCalSwipe(dx < 0 ? 1 : -1);
                }}
                onClickCapture={(event) => {
                  /* 스와이프 직후 따라오는 누름은 날짜 선택·달 이동으로 실행하지 않는다 */
                  if (Date.now() - calSwipedAt.current < 350) {
                    event.preventDefault();
                    event.stopPropagation();
                  }
                }}
              >
                <div className="cb-cal-head">
                  <button
                    className="sched-nav"
                    type="button"
                    aria-label={t('이전 달')}
                    onClick={() => {
                      setCalMonth(shiftMonth(calMonth, -1));
                      setCalDate(null);
                    }}
                  >
                    <IconChevron className="flip" />
                  </button>
                  <b>{monthText(calMonth)}</b>
                  <button
                    className="sched-nav"
                    type="button"
                    aria-label={t('다음 달')}
                    onClick={() => {
                      setCalMonth(shiftMonth(calMonth, 1));
                      setCalDate(null);
                    }}
                  >
                    <IconChevron />
                  </button>
                </div>
                <div className="ec-viewport" ref={calViewportRef}>
                  <div
                    className={calSlide.animate ? 'ec-slide is-animating' : 'ec-slide'}
                    style={{ transform: `translateX(${calSlide.x}px)` }}
                  >
                <div className="sc-wd" aria-hidden="true">
                  {WEEKDAYS.map((name) => (
                    <span key={name}>{name}</span>
                  ))}
                </div>
                <div className="sc-grid" role="grid" aria-label={`${monthText(calMonth)} 요리 기록 달력`}>
                  {cellsOf(calMonth).map((cell) => {
                    const count = countOn(cell.date);
                    const isOn = cell.date === calDate;
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        role="gridcell"
                        className={[
                          'sc-day',
                          cell.outside ? 'is-out' : '',
                          cell.date === todayISO() ? 'is-today' : '',
                          isOn ? 'is-on' : '',
                          count ? 'has-ev' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        aria-current={isOn ? 'date' : undefined}
                        aria-label={`${dayCore(cell.date)}${count ? ` · 요리 기록 ${count}개` : ''}`}
                        onClick={() => {
                          if (isOn) {
                            setCalDate(null);
                          } else {
                            setCalDate(cell.date);
                            if (cell.outside) setCalMonth(cell.date.slice(0, 7));
                          }
                        }}
                      >
                        <span className="sc-num">{cell.day}</span>
                        {count ? (
                          <span className="sc-dots" aria-hidden="true">
                            {Array.from({ length: Math.min(count, 3) }, (_, index) => (
                              <i key={index} className="dot-time" />
                            ))}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                  </div>
                </div>
              </section>
              <section className="card cb-list" aria-label={t('해먹은 요리 기록')}>
                <h2 className="rc-list-title">
                  {calDate ? dayCore(calDate) : t('{m}월 전체', { m: Number(calMonth.split('-')[1]) })}
                </h2>
                {listedEntries.length === 0 ? (
                  <p className="cb-rec-note">
                    {calDate
                      ? t('이 날은 요리 기록이 없어요. 날짜를 다시 누르면 이 달 전체를 보여 줘요.')
                      : t('이 달에는 요리 기록이 없어요.')}
                  </p>
                ) : (
                  listedEntries.map(entryRow)
                )}
              </section>
                </>
              )}
                </>
              )}
            </>
          )
        ) : tab === 'feed' ? (
          localOnly ? (
            <section className="card tp-guide-card cb-guide" aria-label={t('피드 안내')}>
              <span className="tp-sec-ico cb-guide-ico" aria-hidden="true">
                <IconCookbook />
              </span>
              <h2>{t('다른 사람이 공유한 요리가 모여요')}</h2>
              <p>{t('로그인해서 요리일지에 초대받으면, 함께 보는 사람이 피드에 공유한 기록이 보여요.')}</p>
            </section>
          ) : feedLoading && feed.length === 0 ? (
            <section className="card rc-empty">{t('불러오는 중이에요…')}</section>
          ) : feedError ? (
            <section className="card rc-empty">{feedError}</section>
          ) : feed.length === 0 ? (
            <section className="card tp-guide-card cb-guide" aria-label={t('피드 안내')}>
              <span className="tp-sec-ico cb-guide-ico" aria-hidden="true">
                <IconCookbook />
              </span>
              <h2>{t('아직 공유받은 기록이 없어요')}</h2>
              <p>
                {t('함께 보는 사람이 기록 상세에서 피드에 공유하기를 누른 기록만 여기에 모여요.')}
              </p>
            </section>
          ) : (
            <>
              {feed.slice(0, feedVisibleCount).map(feedCard)}
              {feedVisibleCount < feed.length ? (
                <div ref={feedSentinelRef} className="cb-list-sentinel" aria-hidden="true" />
              ) : null}
            </>
          )
        ) : (
          challenges.length === 0 ? (
            <section className="card tp-guide-card cb-guide" aria-label={t('도전 시작 안내')}>
              <span className="tp-sec-ico cb-guide-ico" aria-hidden="true">
                <IconCookbook />
              </span>
              <h2>{t('해먹고 싶은 요리를 남겨 보세요')}</h2>
              <p>
                {t('언젠가 해먹고 싶은 요리를 적어 두면, 해먹은 뒤 기록으로 바로 옮길 수 있어요.')}
              </p>
              {canWrite ? (
                <button className="save-btn" type="button" onClick={() => openChallengeAdd()}>
                  {t('첫 도전 추가')}
                </button>
              ) : null}
            </section>
          ) : (
            <section className="card cb-list" aria-label={t('해먹고 싶은 요리')}>
              {challenges.map((challenge) => (
                <div key={challenge.id} className="cb-row cb-challenge-row">
                  <button
                    type="button"
                    className="cb-challenge-main"
                    onClick={() => setSelectedChallenge(challenge)}
                  >
                    {thumbWithCount(challenge.photoUrl)}
                    <span className="cb-row-main">
                      <b>{challenge.title}</b>
                      {challenge.memo ? <small>{challenge.memo}</small> : null}
                    </span>
                  </button>
                  {canWrite ? (
                    <button
                      type="button"
                      className="cb-rec-save cb-challenge-move"
                      onClick={() => moveChallengeToRecord(challenge)}
                    >
                      {t('해먹었어요')}
                    </button>
                  ) : null}
                </div>
              ))}
            </section>
          )
        )}
      </div>

      {(synced === false || challengeSynced === false) && !localOnly ? (
        <p className="sync warn">{t('지금은 이 기기에만 저장돼요 · DB 표가 생기면 함께 맞춰져요')}</p>
      ) : null}
      {photoNote ? <p className="sync warn">{photoNote}</p> : null}

      {canWrite && tab === 'records' ? (
        <button className="fab" type="button" aria-label={t('요리 기록 추가')} onClick={() => openAdd()}>
          <IconPlus />
        </button>
      ) : null}

      {canWrite && tab === 'challenges' ? (
        <button
          className="fab"
          type="button"
          aria-label={t('도전 요리 추가')}
          onClick={() => openChallengeAdd()}
        >
          <IconPlus />
        </button>
      ) : null}

      {inviting && !localOnly ? (
        <InviteDialog
          title="요리일지 함께 보기"
          contextName={spaceName}
          members={inviteMembers}
          memberNoun="함께 보는 사람"
          description={`${spaceName}에 초대하거나, 지금 함께 보는 사람의 권한을 봐요. 요리일지에만 따로 저장되고 가계부 함께 쓰는 사람과는 연동되지 않아요.`}
          note="초대한 주소로 로그인하면 요리일지에서 이 공간을 골라 볼 수 있어요."
          myRole={mySpaceRole}
          myEmail={myEmail}
          onClose={() => setInviting(false)}
          onInvite={handleInvite}
          onChangeRole={handleChangeRole}
          onRemove={handleRemove}
        />
      ) : null}

      {/* 기록 상세 — 인스타 게시물처럼 가운데 뜨는 팝업 */}
      {selected && !draft ? (
        <div className="cb-post-wrap">
          <button className="backdrop" type="button" aria-label="닫기" onClick={() => setSelected(null)} />
          <DragSheet
            className="cb-post"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbDetailTitle"
            swipeDownAnywhere
            onClose={() => setSelected(null)}
          >
            <div className="cb-post-head">
              <span className="cb-post-avatar" aria-hidden="true">
                {selected.cookName ? selected.cookName.slice(0, 1) : <IconCookbook />}
              </span>
              <span className="cb-post-who">
                <b>{selected.cookName || '요리일지'}</b>
              </span>
              <div className="tp-sheet-acts">
                {canWrite && !selectedReadOnly && !localOnly ? (
                  <button
                    className={`cb-post-share${selected.shared ? ' is-on' : ''}`}
                    type="button"
                    disabled={shareBusy}
                    aria-pressed={selected.shared}
                    aria-label={selected.shared ? '피드 공유 취소' : '피드에 공유하기'}
                    title={selected.shared ? '피드에 공유 중 · 누르면 공유 취소' : '피드에 공유하기'}
                    onClick={() => void toggleShare(selected)}
                  >
                    <IconShare />
                  </button>
                ) : null}
                {canWrite && !selectedReadOnly ? (
                  <button
                    className="cb-post-edit"
                    type="button"
                    aria-label="이 기록 수정하기"
                    title="이 기록 수정하기"
                    onClick={() => openEdit(selected)}
                  >
                    <IconEdit />
                  </button>
                ) : null}
                {canWrite && !selectedReadOnly ? (
                  <button
                    className="tp-sheet-del"
                    type="button"
                    aria-label="이 기록 삭제하기"
                    title="이 기록 삭제하기"
                    onClick={() => void remove(selected)}
                  >
                    <IconTrash />
                  </button>
                ) : null}
                <button
                  className="cb-post-close"
                  type="button"
                  aria-label="닫기"
                  title="닫기"
                  onClick={() => setSelected(null)}
                >
                  <IconClose />
                </button>
              </div>
            </div>
            {detailPhotos(selected.photoUrl, true, selected.title)}
            <div className="cb-post-body cb-detail">
              <div className="cb-post-title">
                <h3 id="cbDetailTitle">{selected.title}</h3>
                {!selectedReadOnly && canWrite ? (
                  <button
                    type="button"
                    className="cb-ai-btn"
                    disabled={tipsBusy}
                    aria-label="AI 요리팁 받기"
                    title="AI 요리팁 받기"
                    onClick={() => askTipsAi(selected)}
                  >
                    {tipsBusy ? 'AI가 생각하는 중…' : 'AI 요리팁'}
                  </button>
                ) : null}
              </div>

              {tipsError ? (
                <div className="cb-tips">
                  <p className="form-error" role="alert">
                    {tipsError}
                  </p>
                </div>
              ) : null}
              {selected.aiTips ? (
                <section className="cb-ai-tips">
                  <div className="cb-ai-tips-head">
                    <h4>AI 요리팁</h4>
                    {!selectedReadOnly && canWrite ? (
                      <button
                        type="button"
                        className="cb-ai-tips-del"
                        disabled={tipsBusy}
                        aria-label="AI 요리팁 지우기"
                        title="AI 요리팁 지우기"
                        onClick={() => void clearTips(selected)}
                      >
                        지우기
                      </button>
                    ) : null}
                  </div>
                  <ul>
                    {lines(selected.aiTips).map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {selected.ingredients ? (
                <>
                  <h4>재료</h4>
                  <ul>
                    {lines(selected.ingredients).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {selected.steps ? (
                <>
                  <h4>조리법</h4>
                  <ol>
                    {lines(selected.steps).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ol>
                </>
              ) : null}
              {selected.memo ? (
                <>
                  <h4>메모</h4>
                  <p>{selected.memo}</p>
                </>
              ) : null}
              <p className="cb-detail-meta cb-detail-date">{dateLabel(selected.date)}</p>
            </div>
          </DragSheet>
        </div>
      ) : null}

      {/* 기록 추가·수정 */}
      {draft ? (
        <div className="sheet-wrap">
          <button className="backdrop" type="button" aria-label="닫기" onClick={() => setDraft(null)} />
          <DragSheet
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbTitle"
            swipeDownAnywhere
            onClose={() => setDraft(null)}
          >
            <div className="grip" />
            <div className="sheet-head cb-compose-head">
              <span className="cb-post-avatar" aria-hidden="true">
                {draft.cookName ? draft.cookName.slice(0, 1) : <IconCookbook />}
              </span>
              <span className="cb-post-who">
                <b>{draft.cookName || myName || '요리일지'}</b>
                <small id="cbTitle">
                  {draft.id ? '기록 수정' : '새 기록'} · {dateLabel(draft.date)}
                </small>
              </span>
              <div className="tp-sheet-acts">
                <button
                  type="button"
                  className="cb-ai-btn cb-ai-pin"
                  disabled={aiBusy}
                  onClick={askDraftAi}
                >
                  {aiBusy ? 'AI가 채우는 중…' : 'AI 자동완성'}
                </button>
                {draft.id ? (
                  <button
                    className="tp-sheet-del"
                    type="button"
                    aria-label="이 기록 삭제하기"
                    title="이 기록 삭제하기"
                    onClick={() => {
                      const entry = entries.find((item) => item.id === draft.id);
                      if (entry) void remove(entry);
                    }}
                  >
                    <IconTrash />
                  </button>
                ) : null}
                <button
                  className="icon-btn sheet-close is-icon rc-sheet-close"
                  type="button"
                  aria-label="닫기"
                  title="닫기"
                  onClick={() => setDraft(null)}
                >
                  <IconClose />
                </button>
              </div>
            </div>
            <div className="sheet-body">
              <form
                className="entry-form cb-form cb-compose"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                {error ? (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                ) : null}

                {composePhotos({
                  listId: 'record-photos',
                  order: recordPhotoOrder,
                  refs: draft.photoRefs,
                  picked: photos,
                  label: '요리 사진 고르기',
                  onRemoveRef: (ref) =>
                    setDraft({ ...draft, photoRefs: draft.photoRefs.filter((item) => item !== ref) }),
                  onRemovePicked: (index) =>
                    setPhotos((current) => current.filter((_, itemIndex) => itemIndex !== index)),
                  onPick: (files) => void pickPhotos(files),
                })}

                <div className="group cb-caption">
                  <label className="g-label" htmlFor="cbName">
                    음식 이름
                  </label>
                  <input
                    id="cbName"
                    className="text-input cb-caption-title"
                    type="text"
                    maxLength={80}
                    value={draft.title}
                    onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbIngredients">
                    재료
                  </label>
                  <MarkedTextarea
                    marker="bullet"
                    id="cbIngredients"
                    className="text-input cb-textarea"
                    rows={3}
                    maxLength={4000}
                    value={draft.ingredients}
                    onChange={(event) => setDraft({ ...draft, ingredients: event.target.value })}
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbSteps">
                    조리법
                  </label>
                  <MarkedTextarea
                    marker="number"
                    id="cbSteps"
                    className="text-input cb-textarea"
                    rows={4}
                    maxLength={8000}
                    value={draft.steps}
                    onChange={(event) => setDraft({ ...draft, steps: event.target.value })}
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbMemo">
                    메모
                  </label>
                  <textarea
                    id="cbMemo"
                    className="text-input cb-textarea"
                    rows={2}
                    maxLength={1000}
                    value={draft.memo}
                    onChange={(event) => setDraft({ ...draft, memo: event.target.value })}
                  />
                </div>

                <div className="cb-compose-row">
                  <div className="group">
                    <label className="g-label" htmlFor="cbDate">
                      해먹은 날
                    </label>
                    <input
                      id="cbDate"
                      className="text-input"
                      type="date"
                      value={draft.date}
                      onChange={(event) => setDraft({ ...draft, date: event.target.value })}
                    />
                  </div>

                  <div className="group">
                    <label className="g-label" htmlFor="cbCook">
                      만든 사람
                    </label>
                    <input
                      id="cbCook"
                      className="text-input"
                      type="text"
                      maxLength={20}
                      value={draft.cookName}
                      onChange={(event) => setDraft({ ...draft, cookName: event.target.value })}
                    />
                  </div>
                </div>

                <button className="save-btn" type="submit" disabled={saving}>
                  {saving ? '저장 중…' : draft.id ? '수정 저장' : '기록 저장하기'}
                </button>
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}

      {/* 도전 상세 — 기록 상세처럼 가운데 뜨는 팝업. 우측 상단 연필로 수정 시트 */}
      {selectedChallenge && !challengeDraft ? (
        <div className="cb-post-wrap">
          <button
            className="backdrop"
            type="button"
            aria-label="닫기"
            onClick={() => setSelectedChallenge(null)}
          />
          <DragSheet
            className="cb-post"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbChallengeDetailTitle"
            swipeDownAnywhere
            onClose={() => setSelectedChallenge(null)}
          >
            <div className="cb-post-head">
              <span className="cb-post-avatar" aria-hidden="true">
                <IconCookbook />
              </span>
              <span className="cb-post-who">
                <b>도전 요리</b>
              </span>
              <div className="tp-sheet-acts">
                {canWrite ? (
                  <button
                    className="cb-post-edit"
                    type="button"
                    aria-label="이 도전 수정하기"
                    title="이 도전 수정하기"
                    onClick={() => openChallengeEdit(selectedChallenge)}
                  >
                    <IconEdit />
                  </button>
                ) : null}
                {canWrite ? (
                  <button
                    className="tp-sheet-del"
                    type="button"
                    aria-label="이 도전 삭제하기"
                    title="이 도전 삭제하기"
                    onClick={() => void removeChallenge(selectedChallenge)}
                  >
                    <IconTrash />
                  </button>
                ) : null}
                <button
                  className="cb-post-close"
                  type="button"
                  aria-label="닫기"
                  title="닫기"
                  onClick={() => setSelectedChallenge(null)}
                >
                  <IconClose />
                </button>
              </div>
            </div>
            {detailPhotos(selectedChallenge.photoUrl, false, selectedChallenge.title)}
            <div className="cb-post-body cb-detail">
              <div className="cb-post-title">
                <h3 id="cbChallengeDetailTitle">{selectedChallenge.title}</h3>
              </div>
              {selectedChallenge.ingredients ? (
                <>
                  <h4>재료</h4>
                  <ul>
                    {lines(selectedChallenge.ingredients).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {selectedChallenge.steps ? (
                <>
                  <h4>조리법</h4>
                  <ol>
                    {lines(selectedChallenge.steps).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ol>
                </>
              ) : null}
              {selectedChallenge.memo ? (
                <>
                  <h4>메모</h4>
                  <p>{selectedChallenge.memo}</p>
                </>
              ) : null}
              {!selectedChallenge.ingredients &&
              !selectedChallenge.steps &&
              !selectedChallenge.memo ? (
                <p>아직 적어 둔 내용이 없어요. 연필 버튼으로 재료·조리법을 적거나 AI 자동완성을 써 보세요.</p>
              ) : null}
              {canWrite ? (
                <button
                  className="save-btn"
                  type="button"
                  onClick={() => moveChallengeToRecord(selectedChallenge)}
                >
                  해먹었어요
                </button>
              ) : null}
            </div>
          </DragSheet>
        </div>
      ) : null}

      {/* 도전 추가·수정 — 기록 추가·수정과 같은 배치(사진 먼저, 제목·재료·조리법·메모,
          AI 자동완성 핀은 우측 상단). 기록에만 해먹은 날·만든 사람 줄이 더 있다. */}
      {challengeDraft ? (
        <div className="sheet-wrap">
          <button
            className="backdrop"
            type="button"
            aria-label="닫기"
            onClick={() => setChallengeDraft(null)}
          />
          <DragSheet
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbChallengeTitle"
            swipeDownAnywhere
            onClose={() => setChallengeDraft(null)}
          >
            <div className="grip" />
            <div className="sheet-head cb-compose-head">
              <span className="cb-post-avatar" aria-hidden="true">
                <IconCookbook />
              </span>
              <span className="cb-post-who">
                <b>도전 요리</b>
                <small id="cbChallengeTitle">
                  {challengeDraft.id ? '도전 수정' : '새 도전'}
                </small>
              </span>
              <div className="tp-sheet-acts">
                <button
                  type="button"
                  className="cb-ai-btn cb-ai-pin"
                  disabled={challengeAiBusy}
                  onClick={askChallengeAi}
                >
                  {challengeAiBusy ? 'AI가 채우는 중…' : 'AI 자동완성'}
                </button>
                {challengeDraft.id ? (
                  <button
                    className="tp-sheet-del"
                    type="button"
                    aria-label="이 도전 삭제하기"
                    title="이 도전 삭제하기"
                    onClick={() => {
                      const challenge = challenges.find((item) => item.id === challengeDraft.id);
                      if (challenge) void removeChallenge(challenge);
                    }}
                  >
                    <IconTrash />
                  </button>
                ) : null}
                <button
                  className="icon-btn sheet-close is-icon rc-sheet-close"
                  type="button"
                  aria-label="닫기"
                  title="닫기"
                  onClick={() => setChallengeDraft(null)}
                >
                  <IconClose />
                </button>
              </div>
            </div>
            <div className="sheet-body">
              <form
                className="entry-form cb-form cb-compose"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveChallenge();
                }}
              >
                {challengeError ? (
                  <p className="form-error" role="alert">
                    {challengeError}
                  </p>
                ) : null}

                {composePhotos({
                  listId: 'challenge-photos',
                  order: challengePhotoOrder,
                  refs: challengeDraft.photoRefs,
                  picked: challengePhotos,
                  label: '도전 요리 사진 고르기',
                  onRemoveRef: (ref) =>
                    setChallengeDraft({
                      ...challengeDraft,
                      photoRefs: challengeDraft.photoRefs.filter((item) => item !== ref),
                    }),
                  onRemovePicked: (index) =>
                    setChallengePhotos((current) =>
                      current.filter((_, itemIndex) => itemIndex !== index),
                    ),
                  onPick: (files) => void pickChallengePhotos(files),
                })}

                <div className="group cb-caption">
                  <label className="g-label" htmlFor="cbChallengeName">
                    음식 이름
                  </label>
                  <input
                    id="cbChallengeName"
                    className="text-input cb-caption-title"
                    type="text"
                    maxLength={80}
                    value={challengeDraft.title}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, title: event.target.value })
                    }
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbChallengeIngredients">
                    재료
                  </label>
                  <MarkedTextarea
                    marker="bullet"
                    id="cbChallengeIngredients"
                    className="text-input cb-textarea"
                    rows={3}
                    maxLength={4000}
                    value={challengeDraft.ingredients}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, ingredients: event.target.value })
                    }
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbChallengeSteps">
                    조리법
                  </label>
                  <MarkedTextarea
                    marker="number"
                    id="cbChallengeSteps"
                    className="text-input cb-textarea"
                    rows={4}
                    maxLength={8000}
                    value={challengeDraft.steps}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, steps: event.target.value })
                    }
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbChallengeMemo">
                    메모
                  </label>
                  <textarea
                    id="cbChallengeMemo"
                    className="text-input cb-textarea"
                    rows={2}
                    maxLength={1000}
                    value={challengeDraft.memo}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, memo: event.target.value })
                    }
                  />
                </div>

                <button className="save-btn" type="submit" disabled={challengeSaving}>
                  {challengeSaving ? '저장 중…' : challengeDraft.id ? '수정 저장' : '도전 저장'}
                </button>
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}

      {/* AI 자동완성 확인 — 무엇을 보내고 무엇을 받는지 보여 주고, 진행을 눌러야 AI를 부른다.
          부르는 동안에는 프로그레스 바를 보여 주고 취소·바깥 눌러 닫기를 막는다. */}
      {aiAsk ? (
        <div className="dialog-wrap">
          <button
            className="backdrop"
            type="button"
            aria-label="닫기"
            disabled={aiAskBusy}
            onClick={() => setAiAsk(null)}
          />
          <div
            className="dialog cb-ai-ask"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbAiAskTitle"
          >
            <h3 id="cbAiAskTitle">{aiAsk.kind === 'tips' ? 'AI 요리팁' : 'AI 자동완성'}</h3>
            <ul className="cb-ai-ask-lines">
              {aiAsk.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {aiAsk.pick ? (
              <div className="cb-ai-pick">
                {(
                  [
                    ['ingredients', '재료'],
                    ['steps', '조리법'],
                  ] as ['ingredients' | 'steps', string][]
                ).map(([key, label]) => (
                  <label key={key} className="cb-ai-pick-item">
                    <input
                      type="checkbox"
                      checked={aiAsk.pick?.[key] ?? false}
                      disabled={aiAskBusy}
                      onChange={(event) =>
                        setAiAsk((current) =>
                          current?.pick
                            ? { ...current, pick: { ...current.pick, [key]: event.target.checked } }
                            : current,
                        )
                      }
                    />
                    {label}
                  </label>
                ))}
                <label className="cb-ai-pick-item">
                  <input
                    type="checkbox"
                    checked={aiAsk.pick.etc}
                    disabled={aiAskBusy}
                    onChange={(event) =>
                      setAiAsk((current) =>
                        current?.pick
                          ? { ...current, pick: { ...current.pick, etc: event.target.checked } }
                          : current,
                      )
                    }
                  />
                  기타
                </label>
                {aiAsk.pick.etc ? (
                  <input
                    className="cb-ai-etc-input"
                    type="text"
                    value={aiAsk.pick.etcText}
                    disabled={aiAskBusy}
                    placeholder="예: 맵게, 1인분으로"
                    onChange={(event) =>
                      setAiAsk((current) =>
                        current?.pick
                          ? { ...current, pick: { ...current.pick, etcText: event.target.value } }
                          : current,
                      )
                    }
                  />
                ) : null}
              </div>
            ) : null}
            {aiAskBusy ? (
              <div className="cb-ai-progress-wrap">
                <div
                  className="cb-ai-progress"
                  role="progressbar"
                  aria-label={aiAsk.busyLabel}
                >
                  <span />
                </div>
                <p className="cb-ai-progress-label" role="status">
                  {aiAsk.busyLabel}
                </p>
              </div>
            ) : null}
            <div className="dialog-actions">
              <button
                className="d-ghost"
                type="button"
                disabled={aiAskBusy}
                onClick={() => setAiAsk(null)}
              >
                취소
              </button>
              <button
                className="d-primary"
                type="button"
                disabled={
                  aiAskBusy ||
                  (aiAsk.pick
                    ? !aiAsk.pick.ingredients &&
                      !aiAsk.pick.steps &&
                      !(aiAsk.pick.etc && aiAsk.pick.etcText.trim())
                    : false)
                }
                autoFocus
                onClick={() => void runAiAsk()}
              >
                {aiAskBusy ? '진행 중…' : '진행'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {photoViewer ? (
        <PhotoViewer
          name={photoViewer.title}
          photos={photoViewer.refs}
          photoUrls={photoViewer.refs.map((ref) => photoUrls[ref] ?? null)}
          slide={photoViewer.slide}
          onSlideChange={(index) =>
            setPhotoViewer((current) => (current ? { ...current, slide: index } : current))
          }
          onClose={() => setPhotoViewer(null)}
        />
      ) : null}
    </div>
  );
}
