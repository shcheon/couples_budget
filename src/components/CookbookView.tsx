import { useEffect, useRef, useState } from 'react';
import {
  addCookbookMember,
  aiErrorText,
  deleteCookChallenge,
  deleteCookEntry,
  draftFromAi,
  fetchCookbookMembers,
  fetchCookChallenges,
  fetchCookEntries,
  fetchMyCookbookSpaces,
  hasGeminiKey,
  newCookId,
  peekChallengesLocal,
  peekCookbookLocal,
  recommendFromAi,
  removeCookbookMember,
  updateCookbookMemberRole,
  upsertCookChallenge,
  upsertCookEntry,
  variationTipsFromAi,
  writeChallengesLocal,
  writeCookbookLocal,
  type CookChallenge,
  type CookbookMember,
  type CookEntry,
  type CookRecommendation,
} from '../lib/cookbook';
import {
  deleteCookbookPhoto,
  migrateLocalCookbookPhotos,
  peekCookbookPhotoUrls,
  resolveCookbookPhotoUrls,
  uploadCookbookPhoto,
} from '../lib/cookbookPhotos';
import { currentMonth, dayCore, monthText, pad2, shiftMonth, todayISO } from '../lib/format';
import { isLocalPhoto, isPhotoPermissionDenied, resizePhoto, saveLocalPhoto } from '../lib/tripPhotos';
import type { MemberRole } from '../types';
import DragSheet from './DragSheet';
import { IconChevron, IconClose, IconCookbook, IconEdit, IconPlus, IconTrash } from './Icons';
import InviteDialog, { type InviteMember } from './InviteDialog';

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

type Tab = 'records' | 'challenges' | 'recommend';

interface Draft {
  id: string | null;
  date: string;
  title: string;
  ingredients: string;
  steps: string;
  memo: string;
  cookName: string;
  /** 도전에서 옮겨 온 경우 그 도전 id — 저장하면 도전 목록에서 지운다 */
  fromChallengeId?: string;
}

interface ChallengeDraft {
  id: string | null;
  title: string;
  ingredients: string;
  steps: string;
  memo: string;
}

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
  /* 쿡북 공간 — 내 가계부의 쿡북이 기본, 초대받은 공간으로 바꿔 볼 수 있다.
     멤버십은 가계부·재무결산과 따로 관리한다. */
  const [spaceId, setSpaceId] = useState(ledgerId);
  const [invitedSpaces, setInvitedSpaces] = useState<CookbookMember[]>([]);
  const [inviting, setInviting] = useState(false);
  const [spaceMembers, setSpaceMembers] = useState<CookbookMember[]>([]);
  const isOwnSpace = spaceId === ledgerId;
  const mySpaceRole: MemberRole | null = isOwnSpace
    ? ledgerRole
    : (invitedSpaces.find((space) => space.ledgerId === spaceId)?.role ?? null);
  const canWrite = isOwnSpace ? ledgerCanWrite : mySpaceRole !== 'viewer';
  const spaceName = isOwnSpace
    ? `${ledgerName || '내 가계부'} 쿡북`
    : invitedSpaces.find((space) => space.ledgerId === spaceId)?.spaceName || '초대받은 쿡북';

  useEffect(() => {
    setSpaceId(ledgerId);
  }, [ledgerId]);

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
        return '이미 이 쿡북에 있는 주소예요.';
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
  /* 기록 달력 — 보고 있는 달과 고른 날(null이면 그 달 전체) */
  const [calMonth, setCalMonth] = useState(currentMonth);
  const [calDate, setCalDate] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  /* 도전 — 해먹고 싶은 요리. 기록과 같은 저장 방식(기기 먼저, DB 표 있으면 맞춤) */
  const [challenges, setChallenges] = useState<CookChallenge[]>(
    () => peekChallengesLocal(ledgerId) ?? [],
  );
  const [challengeSynced, setChallengeSynced] = useState<boolean | null>(localOnly ? true : null);
  const [challengeDraft, setChallengeDraft] = useState<ChallengeDraft | null>(null);
  const [challengeError, setChallengeError] = useState('');
  /* 기록 사진 참조(local:<id>·버킷 경로)를 화면 주소로 바꾼 값 */
  const [photoUrls, setPhotoUrls] = useState<Record<string, string | null>>({});
  const [photoNote, setPhotoNote] = useState('');
  /* 보이는 기록(달력 목록·상세·수정 중) 사진만 주소를 발급받는다.
     전체 기록을 한꺼번에 발급·다운로드하면 첫 화면이 그만큼 늦어진다. */
  const visiblePhotoRefs = [
    ...(tab === 'records'
      ? entries
          .filter((entry) => (calDate ? entry.date === calDate : entry.date.startsWith(calMonth)))
          .map((entry) => entry.photoUrl)
      : []),
    selected?.photoUrl ?? '',
    draft ? (entries.find((entry) => entry.id === draft.id)?.photoUrl ?? '') : '',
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
        if (myEmail && canWrite && merged.some((entry) => isLocalPhoto(entry.photoUrl))) {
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
    setChallengeSynced(localOnly ? true : null);
    if (localOnly) {
      setChallengeSynced(true);
      return;
    }
    let alive = true;
    fetchCookChallenges(spaceId)
      .then(async (remote) => {
        if (!alive) return;
        const remoteIds = new Set(remote.map((item) => item.id));
        const localOnlyItems = local.filter((item) => !remoteIds.has(item.id));
        for (const item of localOnlyItems) {
          await upsertCookChallenge(spaceId, item).catch(() => undefined);
        }
        if (!alive) return;
        const merged = [...remote, ...localOnlyItems].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        );
        setChallenges(merged);
        writeChallengesLocal(spaceId, merged);
        setChallengeSynced(true);
      })
      .catch(() => {
        if (alive) setChallengeSynced(false);
      });
    return () => {
      alive = false;
    };
  }, [spaceId, localOnly]);

  const persistChallenges = (next: CookChallenge[]) => {
    setChallenges(next);
    writeChallengesLocal(spaceId, next);
  };

  const saveChallenge = async () => {
    if (!challengeDraft) return;
    const title = challengeDraft.title.trim();
    if (!title) {
      setChallengeError('음식 이름을 적어 주세요.');
      return;
    }
    const challenge: CookChallenge = {
      id: challengeDraft.id ?? newCookId(),
      title,
      ingredients: challengeDraft.ingredients.trim(),
      steps: challengeDraft.steps.trim(),
      memo: challengeDraft.memo.trim(),
      createdBy: myEmail,
      updatedAt: new Date().toISOString(),
    };
    persistChallenges(
      [challenge, ...challenges.filter((item) => item.id !== challenge.id)].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
    setChallengeDraft(null);
    if (!localOnly) {
      try {
        await upsertCookChallenge(spaceId, challenge);
        setChallengeSynced(true);
      } catch {
        setChallengeSynced(false);
      }
    }
  };

  const removeChallenge = async (challenge: CookChallenge) => {
    persistChallenges(challenges.filter((item) => item.id !== challenge.id));
    setChallengeDraft(null);
    if (!localOnly) {
      try {
        await deleteCookChallenge(spaceId, challenge.id);
        setChallengeSynced(true);
      } catch {
        setChallengeSynced(false);
      }
    }
  };

  const openChallengeAdd = (prefill?: Partial<ChallengeDraft>) => {
    setChallengeError('');
    setChallengeDraft({ id: null, title: '', ingredients: '', steps: '', memo: '', ...prefill });
  };

  const openChallengeEdit = (challenge: CookChallenge) => {
    setChallengeError('');
    setChallengeDraft({
      id: challenge.id,
      title: challenge.title,
      ingredients: challenge.ingredients,
      steps: challenge.steps,
      memo: challenge.memo,
    });
  };

  /* 해먹었으면 기록으로 옮기기 — 기록 저장이 끝나면 도전에서 지운다 */
  const moveChallengeToRecord = (challenge: CookChallenge) => {
    openAdd({
      title: challenge.title,
      ingredients: challenge.ingredients,
      steps: challenge.steps,
      memo: challenge.memo,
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
    const oldPhotoUrl = entries.find((item) => item.id === draft.id)?.photoUrl ?? '';
    /* 사진 저장 — 클라우드(비공개 버킷)에 올리고, 표·버킷이 아직 없거나
       게스트·오프라인이면 이 기기(IndexedDB)에 저장해 바로 보여 준다.
       SQL 실행 후 진입하면 기기 사진이 자동으로 올라간다. */
    let photoUrl = photoRemoved ? '' : oldPhotoUrl;
    let deviceOnlyPhoto = false;
    if (photo) {
      setSaving(true);
      try {
        if (!localOnly && myEmail) {
          try {
            photoUrl = await uploadCookbookPhoto(spaceId, entryId, photo.blob, myEmail);
          } catch (failure) {
            if (isPhotoPermissionDenied(failure)) {
              setError('읽기 전용이라 사진을 올릴 수 없어요. 사진을 빼고 저장해 주세요.');
              return;
            }
            /* 표·버킷이 아직 없거나 오프라인이면 기기 저장으로 물러난다 */
            photoUrl = await saveLocalPhoto(photo.blob);
            deviceOnlyPhoto = true;
          }
        } else {
          photoUrl = await saveLocalPhoto(photo.blob);
          deviceOnlyPhoto = true;
        }
      } catch {
        setError('사진을 저장하지 못했어요. 다른 사진으로 다시 해 주세요.');
        return;
      } finally {
        setSaving(false);
      }
    }
    const entry: CookEntry = {
      id: entryId,
      date: draft.date || todayISO(),
      title,
      ingredients: draft.ingredients.trim(),
      steps: draft.steps.trim(),
      memo: draft.memo.trim(),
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
      if (challenge) void removeChallenge(challenge);
    }
    if (!localOnly) {
      try {
        await upsertCookEntry(spaceId, entry);
        setSynced(true);
      } catch {
        setSynced(false);
      }
    }
    /* 사진을 바꿨거나 뺐으면 옛 사진 정리 */
    if (oldPhotoUrl && oldPhotoUrl !== entry.photoUrl) {
      void deleteCookbookPhoto(oldPhotoUrl).catch(() => undefined);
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
    if (entry.photoUrl) void deleteCookbookPhoto(entry.photoUrl).catch(() => undefined);
  };

  const openAdd = (prefill?: Partial<Draft>) => {
    setError('');
    setPhoto(null);
    setPhotoRemoved(false);
    setDraft({
      id: null,
      date: todayISO(),
      title: '',
      ingredients: '',
      steps: '',
      memo: '',
      cookName: myName,
      ...prefill,
    });
  };

  const openEdit = (entry: CookEntry) => {
    setError('');
    setPhoto(null);
    setPhotoRemoved(false);
    setDraft({
      id: entry.id,
      date: entry.date || todayISO(),
      title: entry.title,
      ingredients: entry.ingredients,
      steps: entry.steps,
      memo: entry.memo,
      cookName: entry.cookName,
    });
  };

  /* 고른 사진 — AI 초안에도 쓰고, 기록과 함께 저장한다.
     고를 때 긴 쪽 1200px JPEG 로 줄여 두고 저장·초안에 같은 것을 쓴다. */
  const [photo, setPhoto] = useState<{
    blob: Blob;
    mimeType: string;
    data: string;
    preview: string;
  } | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const blob = await resizePhoto(file);
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === 'string' ? (reader.result.split(',')[1] ?? '') : '');
        reader.onerror = () => reject(new Error('사진을 읽지 못했어요.'));
        reader.readAsDataURL(blob);
      });
      setPhoto({ blob, mimeType: 'image/jpeg', data, preview: URL.createObjectURL(blob) });
      setPhotoRemoved(false);
      setError('');
    } catch {
      setError('사진을 읽지 못했어요. 다른 사진으로 다시 해 주세요.');
    }
  };

  const fillDraftFromAi = async () => {
    if (!draft || aiBusy) return;
    if (!draft.title.trim() && !photo) {
      setError('음식 이름을 적거나 사진을 골라 주세요.');
      return;
    }
    setAiBusy(true);
    setError('');
    try {
      const filled = await draftFromAi(
        draft.title,
        photo ? { mimeType: photo.mimeType, data: photo.data } : undefined,
      );
      setDraft((current) =>
        current
          ? {
              ...current,
              title: current.title.trim() || filled.title,
              ingredients: filled.ingredients || current.ingredients,
              steps: filled.steps || current.steps,
            }
          : current,
      );
    } catch (failure) {
      setError(aiErrorText(failure));
    } finally {
      setAiBusy(false);
    }
  };

  /* AI 추천 */
  const [recommendations, setRecommendations] = useState<CookRecommendation[] | null>(null);
  const [recBusy, setRecBusy] = useState(false);
  const [recError, setRecError] = useState('');
  const [recPromptOpen, setRecPromptOpen] = useState(false);
  const [recKind, setRecKind] = useState('');
  const [recKindUsed, setRecKindUsed] = useState('');

  const loadRecommendations = async (kind: string) => {
    if (recBusy) return;
    setRecKindUsed(kind.trim());
    setRecBusy(true);
    setRecError('');
    try {
      setRecommendations(await recommendFromAi(entries, kind));
    } catch (failure) {
      setRecError(aiErrorText(failure));
    } finally {
      setRecBusy(false);
    }
  };

  /* AI 셰프의 조언 */
  const [tips, setTips] = useState<{ entryId: string; items: string[] } | null>(null);
  const [tipsBusy, setTipsBusy] = useState(false);
  const [tipsError, setTipsError] = useState('');

  const loadTips = async (entry: CookEntry) => {
    if (tipsBusy) return;
    setTipsBusy(true);
    setTipsError('');
    try {
      setTips({ entryId: entry.id, items: await variationTipsFromAi(entry) });
    } catch (failure) {
      setTipsError(aiErrorText(failure));
    } finally {
      setTipsBusy(false);
    }
  };

  const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

  /* 기록 달력 목록 — 날짜를 고르면 그날만, 안 고르거나 다시 누르면 그 달 전체 */
  const monthEntries = entries.filter((entry) => entry.date.startsWith(calMonth));
  const listedEntries = calDate
    ? entries.filter((entry) => entry.date === calDate)
    : monthEntries;
  const countOn = (date: string) => entries.filter((entry) => entry.date === date).length;

  return (
    <div className="cb">
      {invitedSpaces.length > 0 ? (
        <div className="rc-spacebar">
          <label className="rc-space-label">
            <span className="sr-only">쿡북 공간 고르기</span>
            <select value={spaceId} onChange={(event) => setSpaceId(event.target.value)}>
              <option value={ledgerId}>{`${ledgerName || '내 가계부'} 쿡북`}</option>
              {invitedSpaces.map((space) => (
                <option key={space.ledgerId} value={space.ledgerId}>
                  {space.spaceName || '초대받은 쿡북'}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <ol className="tp-stepper cb-stepper" role="tablist" aria-label="기록·도전·AI 추천 고르기">
        {(
          [
            ['records', '기록'],
            ['challenges', '도전'],
            ['recommend', 'AI 추천'],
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
              <span className="tp-step-lb">{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="rc-panel">
        {tab === 'records' ? (
          loading ? (
            <section className="card rc-empty">불러오는 중이에요…</section>
          ) : entries.length === 0 ? (
            <section className="card tp-guide-card cb-guide" aria-label="쿡북 시작 안내">
              <span className="tp-sec-ico cb-guide-ico" aria-hidden="true">
                <IconCookbook />
              </span>
              <h2>해먹은 요리를 기록해 보세요</h2>
              <p>
                음식 이름이나 사진만 넣으면 AI가 재료·조리법 초안을 채워 줘요. 기록이 쌓이면
                취향에 맞는 새 요리도 추천받을 수 있어요.
              </p>
              {canWrite ? (
                <button className="save-btn" type="button" onClick={() => openAdd()}>
                  첫 기록 추가
                </button>
              ) : null}
            </section>
          ) : (
            <>
              <section className="card cb-cal" aria-label="요리 기록 달력">
                <div className="cb-cal-head">
                  <button
                    className="sched-nav"
                    type="button"
                    aria-label="이전 달"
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
                    aria-label="다음 달"
                    onClick={() => {
                      setCalMonth(shiftMonth(calMonth, 1));
                      setCalDate(null);
                    }}
                  >
                    <IconChevron />
                  </button>
                </div>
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
              </section>
              <section className="card cb-list" aria-label="해먹은 요리 기록">
                <h2 className="rc-list-title">
                  {calDate ? dayCore(calDate) : `${Number(calMonth.split('-')[1])}월 전체`}
                </h2>
                {listedEntries.length === 0 ? (
                  <p className="cb-rec-note">
                    {calDate
                      ? '이 날은 요리 기록이 없어요. 날짜를 다시 누르면 이 달 전체를 보여 줘요.'
                      : '이 달에는 요리 기록이 없어요.'}
                  </p>
                ) : (
                  listedEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className="cb-row"
                      onClick={() => {
                        setTips(null);
                        setTipsError('');
                        setSelected(entry);
                      }}
                    >
                      <span className="cb-thumb" aria-hidden="true">
                        {entry.photoUrl && photoUrls[entry.photoUrl] ? (
                          <img src={photoUrls[entry.photoUrl] as string} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <IconCookbook />
                        )}
                      </span>
                      <span className="cb-row-main">
                        <b>{entry.title}</b>
                        <small>
                          {dateLabel(entry.date)}
                          {entry.cookName ? ` · ${entry.cookName}` : ''}
                        </small>
                      </span>
                    </button>
                  ))
                )}
              </section>
            </>
          )
        ) : tab === 'challenges' ? (
          challenges.length === 0 ? (
            <section className="card tp-guide-card cb-guide" aria-label="도전 시작 안내">
              <span className="tp-sec-ico cb-guide-ico" aria-hidden="true">
                <IconCookbook />
              </span>
              <h2>해먹고 싶은 요리를 남겨 보세요</h2>
              <p>
                언젠가 해먹고 싶은 요리를 적어 두면, 해먹은 뒤 기록으로 바로 옮길 수 있어요.
              </p>
              {canWrite ? (
                <button className="save-btn" type="button" onClick={() => openChallengeAdd()}>
                  첫 도전 추가
                </button>
              ) : null}
            </section>
          ) : (
            <section className="card cb-list" aria-label="해먹고 싶은 요리">
              {challenges.map((challenge) => (
                <div key={challenge.id} className="cb-row cb-challenge-row">
                  <button
                    type="button"
                    className="cb-challenge-main"
                    onClick={() => openChallengeEdit(challenge)}
                  >
                    <span className="cb-thumb" aria-hidden="true">
                      <IconCookbook />
                    </span>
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
                      해먹었어요
                    </button>
                  ) : null}
                </div>
              ))}
            </section>
          )
        ) : (
          <section className="card cb-rec" aria-label="AI 요리 추천">
            <h2 className="rc-list-title">AI 추천</h2>
            <p className="cb-rec-note">
              {recKindUsed
                ? `'${recKindUsed}' 종류로 골라 줘요. 아래 + 버튼으로 종류를 바꿀 수 있어요.`
                : entries.length > 0
                  ? `해먹은 기록 ${entries.length}건을 바탕으로 좋아할 만한 새 요리를 골라 줘요. 아래 + 버튼으로 음식 종류를 정할 수도 있어요.`
                  : '아직 기록이 없어 무난한 집밥으로 추천해요. 아래 + 버튼으로 음식 종류를 정할 수도 있어요.'}
            </p>
            {!hasGeminiKey() ? (
              <p className="cb-rec-note">설정에서 Gemini API 키를 먼저 넣어 주세요.</p>
            ) : null}
            <button
              className="save-btn"
              type="button"
              disabled={recBusy}
              onClick={() => void loadRecommendations(recKindUsed)}
            >
              {recBusy ? '추천 고르는 중…' : recommendations ? '다시 추천받기' : '추천받기'}
            </button>
            {recError ? (
              <p className="form-error" role="alert">
                {recError}
              </p>
            ) : null}
            {recommendations?.map((item) => (
              <article key={item.title} className="cb-rec-item">
                <h3>{item.title}</h3>
                {item.reason ? <p className="cb-rec-reason">{item.reason}</p> : null}
                {item.ingredients ? (
                  <>
                    <h4>재료</h4>
                    <ul>
                      {lines(item.ingredients).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {item.steps ? (
                  <>
                    <h4>조리법</h4>
                    <ol>
                      {lines(item.steps).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ol>
                  </>
                ) : null}
                {canWrite ? (
                  <button
                    type="button"
                    className="cb-rec-save"
                    onClick={() =>
                      openAdd({
                        title: item.title,
                        ingredients: item.ingredients,
                        steps: item.steps,
                      })
                    }
                  >
                    이 요리로 기록 추가
                  </button>
                ) : null}
              </article>
            ))}
          </section>
        )}
      </div>

      {(synced === false || challengeSynced === false) && !localOnly ? (
        <p className="sync warn">지금은 이 기기에만 저장돼요 · DB 표가 생기면 함께 맞춰져요</p>
      ) : null}
      {photoNote ? <p className="sync warn">{photoNote}</p> : null}

      {canWrite && tab === 'records' ? (
        <button className="fab" type="button" aria-label="요리 기록 추가" onClick={() => openAdd()}>
          <IconPlus />
        </button>
      ) : null}

      {canWrite && tab === 'challenges' ? (
        <button
          className="fab"
          type="button"
          aria-label="도전 요리 추가"
          onClick={() => openChallengeAdd()}
        >
          <IconPlus />
        </button>
      ) : null}

      {tab === 'recommend' ? (
        <button
          className="fab"
          type="button"
          aria-label="음식 종류 정해서 추천받기"
          onClick={() => {
            setRecKind(recKindUsed);
            setRecPromptOpen(true);
          }}
        >
          <IconPlus />
        </button>
      ) : null}

      {inviting && !localOnly ? (
        <InviteDialog
          title="쿡북 함께 보기"
          contextName={spaceName}
          members={inviteMembers}
          memberNoun="함께 보는 사람"
          description={`${spaceName}에 초대하거나, 지금 함께 보는 사람의 권한을 봐요. 쿡북에만 따로 저장되고 가계부 함께 쓰는 사람과는 연동되지 않아요.`}
          note="초대한 주소로 로그인하면 쿡북에서 이 공간을 골라 볼 수 있어요."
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
                <b>{selected.cookName || '쿡북'}</b>
                <small>{dateLabel(selected.date)}</small>
              </span>
              <div className="tp-sheet-acts">
                {canWrite ? (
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
                {canWrite ? (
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
            <div className="cb-post-photo" aria-hidden="true">
              {selected.photoUrl && photoUrls[selected.photoUrl] ? (
                <img src={photoUrls[selected.photoUrl] as string} alt="" decoding="async" />
              ) : (
                <IconCookbook />
              )}
            </div>
            <div className="cb-post-body cb-detail">
              <div className="cb-post-title">
                <h3 id="cbDetailTitle">{selected.title}</h3>
              </div>
              <p className="cb-detail-meta">
                {dateLabel(selected.date)}
                {selected.cookName ? ` · ${selected.cookName}` : ''}
              </p>

              <div className="cb-tips">
                <button
                  type="button"
                  className="cb-ai-btn"
                  disabled={tipsBusy}
                  onClick={() => void loadTips(selected)}
                >
                  {tipsBusy ? '셰프가 생각하는 중…' : 'AI 셰프의 조언'}
                </button>
                {tipsError ? (
                  <p className="form-error" role="alert">
                    {tipsError}
                  </p>
                ) : null}
                {tips?.entryId === selected.id ? (
                  <ul>
                    {tips.items.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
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
                <b>{draft.cookName || myName || '쿡북'}</b>
                <small id="cbTitle">
                  {draft.id ? '기록 수정' : '새 기록'} · {dateLabel(draft.date)}
                </small>
              </span>
              <div className="tp-sheet-acts">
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

                {/* 인스타 게시물처럼 사진 먼저 크게, 아래에 설명을 적는다 */}
                <label className="cb-compose-photo">
                  {photo?.preview ||
                  (!photoRemoved &&
                    photoUrls[entries.find((item) => item.id === draft.id)?.photoUrl ?? '']) ? (
                    <>
                      <img
                        src={
                          photo?.preview ||
                          (photoUrls[
                            entries.find((item) => item.id === draft.id)?.photoUrl ?? ''
                          ] as string)
                        }
                        alt=""
                      />
                      <span className="cb-compose-photo-chip">다른 사진 고르기</span>
                    </>
                  ) : (
                    <>
                      <IconCookbook />
                      <b>사진 고르기</b>
                      <span className="cb-compose-photo-hint">
                        해먹은 요리 사진을 골라 주세요
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    aria-label="요리 사진 고르기"
                    onChange={(event) => void pickPhoto(event.target.files?.[0])}
                  />
                </label>
                <p className="cb-photo-note">
                  고른 사진은 기록과 함께 저장되고, AI 초안을 만들 때도 써요.
                  {photo ||
                  (!photoRemoved && entries.find((item) => item.id === draft.id)?.photoUrl) ? (
                    <>
                      {' '}
                      <button
                        type="button"
                        className="cb-photo-remove"
                        onClick={() => {
                          setPhoto(null);
                          setPhotoRemoved(true);
                        }}
                      >
                        사진 빼기
                      </button>
                    </>
                  ) : null}
                </p>

                <div className="group cb-caption">
                  <label className="sr-only" htmlFor="cbName">
                    음식 이름
                  </label>
                  <input
                    id="cbName"
                    className="text-input cb-caption-title"
                    type="text"
                    maxLength={80}
                    placeholder="음식 이름을 적어 주세요"
                    value={draft.title}
                    onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  />
                </div>

                <button
                  type="button"
                  className="cb-ai-btn"
                  disabled={aiBusy}
                  onClick={() => void fillDraftFromAi()}
                >
                  {aiBusy ? 'AI가 초안 쓰는 중…' : 'AI로 재료·조리법 초안 채우기'}
                </button>

                <div className="group">
                  <label className="g-label" htmlFor="cbIngredients">
                    재료
                  </label>
                  <textarea
                    id="cbIngredients"
                    className="text-input cb-textarea"
                    rows={3}
                    maxLength={4000}
                    placeholder={'한 줄에 하나씩\n예: 김치 300g'}
                    value={draft.ingredients}
                    onChange={(event) => setDraft({ ...draft, ingredients: event.target.value })}
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbSteps">
                    조리법
                  </label>
                  <textarea
                    id="cbSteps"
                    className="text-input cb-textarea"
                    rows={4}
                    maxLength={8000}
                    placeholder={'한 줄에 한 단계씩\n예: 김치를 볶는다'}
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
                    placeholder="다음에 바꿀 점 같은 메모"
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
                    placeholder="예: 승현"
                    value={draft.cookName}
                    onChange={(event) => setDraft({ ...draft, cookName: event.target.value })}
                  />
                </div>

                </div>

                <button className="save-btn" type="submit" disabled={saving}>
                  {saving ? '저장 중…' : draft.id ? '수정 저장' : '기록 공유하기'}
                </button>
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}

      {/* 도전 추가·수정 */}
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
            onClose={() => setChallengeDraft(null)}
          >
            <div className="grip" />
            <div className="sheet-head">
              <h3 id="cbChallengeTitle">도전 요리 {challengeDraft.id ? '수정' : '추가'}</h3>
              <div className="tp-sheet-acts">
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
                className="entry-form cb-form"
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

                <div className="group">
                  <label className="g-label" htmlFor="cbChallengeName">
                    음식 이름
                  </label>
                  <input
                    id="cbChallengeName"
                    className="text-input"
                    type="text"
                    maxLength={80}
                    placeholder="예: 라자냐"
                    value={challengeDraft.title}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, title: event.target.value })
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
                    placeholder="왜 해먹고 싶은지, 참고 링크 같은 메모"
                    value={challengeDraft.memo}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, memo: event.target.value })
                    }
                  />
                </div>

                <div className="group">
                  <label className="g-label" htmlFor="cbChallengeIngredients">
                    재료
                  </label>
                  <textarea
                    id="cbChallengeIngredients"
                    className="text-input cb-textarea"
                    rows={4}
                    maxLength={4000}
                    placeholder={'알면 적어 두세요. 한 줄에 하나씩'}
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
                  <textarea
                    id="cbChallengeSteps"
                    className="text-input cb-textarea"
                    rows={5}
                    maxLength={8000}
                    placeholder={'알면 적어 두세요. 한 줄에 한 단계씩'}
                    value={challengeDraft.steps}
                    onChange={(event) =>
                      setChallengeDraft({ ...challengeDraft, steps: event.target.value })
                    }
                  />
                </div>

                <button className="save-btn" type="submit">
                  저장
                </button>
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}

      {/* 음식 종류 정해서 추천받기 */}
      {recPromptOpen ? (
        <div className="sheet-wrap">
          <button
            className="backdrop"
            type="button"
            aria-label="닫기"
            onClick={() => setRecPromptOpen(false)}
          />
          <DragSheet
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbRecKindTitle"
            onClose={() => setRecPromptOpen(false)}
          >
            <div className="grip" />
            <div className="sheet-head">
              <h3 id="cbRecKindTitle">어떤 음식을 추천받을까요?</h3>
              <div className="tp-sheet-acts">
                <button
                  className="icon-btn sheet-close is-icon rc-sheet-close"
                  type="button"
                  aria-label="닫기"
                  title="닫기"
                  onClick={() => setRecPromptOpen(false)}
                >
                  <IconClose />
                </button>
              </div>
            </div>
            <div className="sheet-body">
              <form
                className="entry-form cb-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  setRecPromptOpen(false);
                  void loadRecommendations(recKind);
                }}
              >
                <div className="group">
                  <label className="g-label" htmlFor="cbRecKind">
                    음식 종류
                  </label>
                  <input
                    id="cbRecKind"
                    className="text-input"
                    type="text"
                    maxLength={60}
                    autoFocus
                    placeholder="예: 매운 국물 요리, 파스타, 간단한 안주"
                    value={recKind}
                    onChange={(event) => setRecKind(event.target.value)}
                  />
                  <p className="cb-rec-note">
                    비워 두면 해먹은 기록을 바탕으로 골라 줘요.
                  </p>
                </div>
                <button className="save-btn" type="submit" disabled={recBusy}>
                  {recBusy ? '추천 고르는 중…' : '이 종류로 추천받기'}
                </button>
              </form>
            </div>
          </DragSheet>
        </div>
      ) : null}
    </div>
  );
}
