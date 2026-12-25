/**
 * 여행계획 — 노션 스타일 일정 · 교통 · 예약 · 체크 · 경비 (🇮🇹 이탈리아 여행 샘플 목업).
 *
 * - 여행 데이터는 localStorage 에 두고 src/lib/tripSync.ts 가 Supabase 정규 표와 동기화한다
 *   (표가 없으면 로컬만으로 동작). 승현 님 노션의 이탈리아 여행 기록(2025.06, 12박 13일)을
 *   샘플 데이터로 옮겨 목록 카드와 상세 5카테고리를 보여 준다(src/data/tripItaly.ts).
 * - 여행 목록: 지난 여행 카드(🇮🇹 이탈리아 여행) · 예정된 여행 빈 상태 · 우하단 원형 `+` 플로팅 버튼
 * - 여행 상세: 위쪽 한 줄 5카테고리 스텝퍼(일정 · 교통 · 예약 · 체크 · 경비)
 *   — 「영어스피킹」 튜토리얼 5단계 스텝퍼와 같은 배치로 390px 에서도 다섯 칸이 한 줄에 들어간다.
 * - 1번 `일정` 탭 = 대시보드(여행명 · 날짜/박수 · 루트 · 준비율 · 핵심 요약) + 그 아래 일자별 상세 일정.
 *   다른 탭은 뒤로가기 + 제목 한 줄만 두어 대시보드가 두 번 겹치지 않게 한다.
 * - ✅ 체크 항목과 🛍️ 쇼핑 리스트는 눌러서 토글할 수 있고, 준비율이 함께 바뀐다.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import DragSheet from './DragSheet';
import PhotoViewer from './PhotoViewer';
import EdgeSwipeBack from './EdgeSwipeBack';
import TripDateField from './TripDatePicker';
import useReorder, { type ReorderRowProps } from './useReorder';
import { CategoryIcon, IconChevron, IconClose, IconImage, IconTrash } from './Icons';
import {
  deleteTripPhoto,
  isLocalPhoto,
  isPhotoPermissionDenied,
  migrateLocalTripPhotos,
  peekPhotoUrls,
  resizePhoto,
  resolvePhotoUrls,
  saveLocalPhoto,
  updateTripPhotoOrder,
  uploadTripPhoto,
} from '../lib/tripPhotos';
import { EXPENSE_CATEGORIES, categoryMeta } from '../lib/categories';
import { guestKey } from '../lib/guest';
import InviteDialog from './InviteDialog';
import {
  checkDoneKeyOf,
  getTripSyncError,
  ensureTripRowForPhoto,
  leaveTripRemote,
  pushTripFromLocal,
  pushTripSnapshot,
  subscribeTripSyncError,
  syncTripsOnEnter,
  type TripSnapshot,
  type TripSyncError,
} from '../lib/tripSync';
import { formatAmount } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { countryFlag, countryName, searchCountries } from '../lib/countries';
import { personTone } from '../lib/people';
import type { TripCheckItem, TripDay, TripTag } from '../data/tripItaly';
import { SAMPLE_TRIPS, isSampleTripId, sampleTripOf } from '../data/sampleTrips';

type TripTabKey = 'plan' | 'budget' | 'food' | 'check' | 'settle' | 'photos';

/** 위쪽 한 줄 스텝퍼의 다섯 카테고리 — key 는 탭, label 은 스텝퍼 글씨 */
/** 상단 6칸 탭 — v1.17.2 부터 `경비`(항공편·렌트카·현지 교통·숙소)와 `정산`(가계부 양식)으로 나뉜다 */
const TABS: { key: TripTabKey; label: string; emoji: string }[] = [
  { key: 'plan', label: '일정', emoji: '📅' },
  { key: 'budget', label: '경비', emoji: '🧾' },
  { key: 'food', label: '일비', emoji: '🍽️' },
  { key: 'check', label: '체크', emoji: '✅' },
  { key: 'settle', label: '정산', emoji: '💰' },
  { key: 'photos', label: '사진', emoji: '🖼️' },
];

/** 사용자가 추가한 여행 — localStorage(rb_trips)에 남는다 (v1.18.20) */
interface UserTrip {
  id: string;
  name: string;
  start: string;
  end: string;
  route: string;
  emoji?: string;
  dateText?: string;
  /** 여행 개요 (최대 500자) */
  overview?: string;
  /** 여행 나라 ISO 코드 두 글자 (예: JP) — 국기 표기에 쓴다 (v2.0.24) */
  country?: string;
  /**
   * 여행 사진 참조 목록 — 피드 카드에서 좌우로 넘긴다 (v1.19.63).
   * `local:<id>` 는 이 기기 저장, 그 외는 비공개 버킷 경로 (src/lib/tripPhotos.ts)
   */
  photos?: string[];
  /** DB trips.id — 동기화한 적 있으면 남는다 (tripSync) */
  remoteId?: string;
  /** DB trips.owner_email — 초대받은 여행은 초대한 사람 */
  ownerEmail?: string;
}

const TRIPS_KEY = 'rb_trips';
const TRIP_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function tripNights(trip: { start: string; end: string }): number {
  const ms = Date.parse(`${trip.end}T00:00:00Z`) - Date.parse(`${trip.start}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86400000));
}
function tripDateText(trip: { start: string; end: string }): string {
  const fmt = (iso: string, withYear: boolean) => {
    const [y, m, d] = iso.split('-').map(Number);
    const md = `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}(${TRIP_WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
    return withYear ? `${y}.${md}` : md;
  };
  const nights = tripNights(trip);
  const sameYear = trip.start.slice(0, 4) === trip.end.slice(0, 4);
  return `${fmt(trip.start, true)} ~ ${fmt(trip.end, !sameYear)} · ${nights}박 ${nights + 1}일`;
}
/**
 * 여행 목록 피드 카드 (v1.19.62 인스타식, v1.19.63 사진 넣기) — 머리줄 · 큰 사진
 * 자리(좌우 넘기기) · 설명으로 구성한다. 등록된 사진이 없으면 큰 표지 자리 없이
 * 한 줄 목록으로 보여 준다(v2.0.5). 사진 단추를 누르면 사진
 * 넣기·지우기 시트가 열리고, 사진을 누르면 전체 보기가 열리며(v2.0.36),
 * 머리줄·설명 등 다른 부분을 누르면 상세 일정으로 들어간다.
 * 사진은 클라우드(비공개 버킷)에 올리되, 표·버킷이 아직 없거나 게스트면
 * 이 기기에만 저장한다(src/lib/tripPhotos.ts).
 */
function TripFeedCard({
  item,
  priority = false,
  todayIso,
  myEmail,
  myName,
  onOpen,
  onPhotosChange,
  notify,
}: {
  item: UserTrip;
  /** 목록 첫 카드 — 첫 사진만 즉시 불러오고 나머지는 화면에 가까워질 때 불러온다 */
  priority?: boolean;
  todayIso: string;
  myEmail: string;
  myName: string;
  onOpen: () => void;
  onPhotosChange: (photos: string[], remoteId?: string) => void;
  notify: (message: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [slide, setSlide] = useState(0);
  const [trackTouched, setTrackTouched] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const photos = (item.photos ?? []).filter(Boolean);
  const photosKey = photos.join('\n');
  const [photoUrls, setPhotoUrls] = useState<(string | null)[]>(() => peekPhotoUrls(photos));
  useEffect(() => {
    let cancelled = false;
    if (photos.length === 0) {
      setPhotoUrls([]);
      return;
    }
    const peeked = peekPhotoUrls(photos);
    setPhotoUrls(peeked);
    if (peeked.every(Boolean)) return;
    void resolvePhotoUrls(photos).then((urls) => {
      if (!cancelled) setPhotoUrls(urls);
    });
    return () => {
      cancelled = true;
    };
    // photosKey 가 사진 목록의 정체성이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photosKey]);

  const slideCount = photos.length;
  const shownSlide = Math.min(slide, Math.max(0, slideCount - 1));
  const upcoming = item.end >= todayIso;
  const dday = Math.round((Date.parse(`${item.start}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400000);
  const status = !upcoming ? '' : item.start > todayIso ? `D-${dday}` : '여행 중';
  const hasLocalOnly = photos.some(isLocalPhoto);

  const goSlide = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
  };

  /* 사진을 누르면 전체 보기로 연다. 스와이프한 뒤의 클릭은 열지 않는다. */
  const openViewer = () => {
    if (!photoUrls[shownSlide]) return;
    setViewerOpen(true);
  };

  const closeViewer = useCallback(() => {
    setViewerOpen(false);
    // 전체 보기에서 넘긴 사진 위치를 목록 카드에도 맞춘다
    const track = trackRef.current;
    if (track) track.scrollTo({ left: shownSlide * track.clientWidth, behavior: 'auto' });
  }, [shownSlide]);

  const addFiles = async (files: FileList | null) => {
    const picked = files ? Array.from(files).filter((file) => file.type.startsWith('image/')) : [];
    if (picked.length === 0 || busy) return;
    setBusy(true);
    const next = [...photos];
    let added = 0;
    let deviceOnly = false;
    let deviceOnlyReason = '';
    let denied = false;
    let failed = 0;
    /* 사진 행이 가리킬 여행 행(trips)만 먼저 보장한다. 전체 스냅샷 push 가
       자식 표 하나 때문에 실패해도 사진까지 기기 저장으로 물러나지 않게,
       여행 행·내 멤버 행만 확인·생성하는 경로를 쓴다(ensureTripRowForPhoto).
       원격 id 가 로컬에 남아 있어도 행이 없거나 주인 값이 어긋난 경우가 있어
       항상 확인한다. */
    let remoteId = item.remoteId;
    if (myEmail) {
      remoteId =
        (await ensureTripRowForPhoto(item, myEmail, myName).catch(() => null)) ?? remoteId;
      if (!remoteId) deviceOnlyReason = '여행 행을 DB에 만들지 못했어요';
    }
    for (const file of picked) {
      try {
        const blob = await resizePhoto(file);
        if (remoteId && myEmail) {
          try {
            next.push(await uploadTripPhoto(remoteId, blob, next.length, myEmail));
            added += 1;
            continue;
          } catch (error) {
            const stage = (error as { photoStage?: string })?.photoStage;
            /* 읽기 전용(viewer)이라 행 자체가 막힌 경우만 사진을 버린다.
               행은 들어갔는데 파일이 막힌 경우(버킷·버킷 정책)는 기기에 남겨
               다음 진입 마이그레이션으로 다시 올린다. */
            if (isPhotoPermissionDenied(error) && stage !== 'storage') {
              denied = true;
              continue;
            }
            /* 그 밖의 실패(표·버킷 없음, 여행 행 없음 FK, 일시 오류)는
               사진을 잃지 않게 기기에 저장하고 사유를 토스트에 남긴다 */
            deviceOnlyReason = String(
              (error as { message?: string })?.message ?? '사진 저장소가 준비되지 않았어요',
            ).slice(0, 80);
          }
        }
        next.push(await saveLocalPhoto(blob));
        added += 1;
        deviceOnly = true;
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    if (added > 0) onPhotosChange(next, remoteId);
    if (denied && added > 0) notify('읽기 전용이라 일부 사진은 올리지 못했어요');
    else if (denied) notify('읽기 전용이라 사진을 올릴 수 없어요');
    else if (added > 0 && deviceOnly)
      notify(
        deviceOnlyReason
          ? `지금은 이 기기에만 저장돼요 (${deviceOnlyReason})`
          : '지금은 이 기기에만 저장돼요',
      );
    else if (added > 0) notify(`사진 ${added}장을 넣었어요`);
    else if (failed > 0) notify('사진을 넣지 못했어요');
  };

  const removePhoto = async (ref: string) => {
    if (busy) return;
    setBusy(true);
    onPhotosChange(photos.filter((photo) => photo !== ref));
    await deleteTripPhoto(ref).catch(() => undefined);
    setBusy(false);
    notify('사진을 지웠어요');
  };

  /* 사진 시트 격자를 꾹 눌러 끌어 순서 바꾸기 — 상세 사진 탭과 같은 방식 */
  const sheetReorder = useReorder((_listId, next) => {
    const currentRef = photos[shownSlide];
    onPhotosChange(next);
    const nextSlide = Math.max(0, next.indexOf(currentRef));
    setSlide(nextSlide);
    requestAnimationFrame(() => {
      const track = trackRef.current;
      if (track) track.scrollTo({ left: nextSlide * track.clientWidth, behavior: 'auto' });
    });
    const cloudCount = next.filter((ref) => !isLocalPhoto(ref)).length;
    if (myEmail && cloudCount > 0) {
      void updateTripPhotoOrder(next)
        .then((changed) => {
          if (changed < cloudCount) notify('읽기 전용이라 순서는 이 기기에만 바뀌어요');
        })
        .catch(() => notify('순서를 서버에 저장하지 못했어요'));
    }
  });

  return (
    <article className={`tp-feed-card${photos.length === 0 ? ' is-list' : ''}`}>
      <div className="tp-feed-list-row">
        <button className="tp-feed-head" type="button" onClick={onOpen} aria-label={`${item.name} 상세 일정 보기`}>
          {photos.length > 0 ? (
            <span className="tp-feed-avatar" aria-hidden="true">
              {item.emoji || item.name.trim().slice(0, 1) || '여'}
            </span>
          ) : null}
          <span className="tp-feed-who">
            <b>
              {item.country ? <span className="tp-country-flag" aria-label={countryName(item.country)}>{countryFlag(item.country)} </span> : null}
              {item.name}
            </b>
            <small>{tripDateText(item)}</small>
            {photos.length === 0 && (item.route || item.overview?.trim()) ? (
              <small>{item.route || item.overview?.trim()}</small>
            ) : null}
          </span>
          {status ? <span className="tp-feed-status">{status}</span> : null}
        </button>
        {photos.length === 0 ? (
          <button
            className="tp-feed-photo-btn is-list"
            type="button"
            aria-label={`${item.name} 사진 넣기`}
            onClick={() => setSheetOpen(true)}
          >
            <IconImage />
            <span>사진</span>
          </button>
        ) : null}
      </div>

      {photos.length > 0 ? (
        <>
      <div className="tp-feed-media">
        <div
          className="tp-feed-track"
          ref={trackRef}
          role="button"
          tabIndex={0}
          aria-label={`${item.name} 사진 — 눌러서 전체 보기, 좌우로 넘기기`}
          onScroll={(event) => {
            const el = event.currentTarget;
            if (el.clientWidth > 0) setSlide(Math.min(slideCount - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
          }}
          onPointerDown={(event) => {
            tapStartRef.current = { x: event.clientX, y: event.clientY };
            setTrackTouched(true);
          }}
          onClick={(event) => {
            const start = tapStartRef.current;
            tapStartRef.current = null;
            /* 좌우로 넘긴 뒤의 클릭은 전체 보기를 열지 않는다 */
            if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
            openViewer();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openViewer();
            }
          }}
        >
          {photos.map((ref, index) => {
                const url = photoUrls[index];
                return (
                  <div
                    className={`tp-feed-slide${url ? '' : ' is-placeholder is-v0'}`}
                    key={`${ref}-${index}`}
                  >
                    {url ? (
                      <img
                        src={url}
                        alt={`${item.name} 사진 ${index + 1}`}
                        draggable={false}
                        /* 지금 사진과 바로 옆 사진은 미리 불러 둔다 — 옆 사진까지
                           지연 로딩이면 스와이프했을 때 빈 화면이 먼저 보인다 */
                        loading={
                          (priority && index <= 1) ||
                          (trackTouched && Math.abs(index - slide) <= 1)
                            ? 'eager'
                            : 'lazy'
                        }
                        decoding="async"
                      />
                    ) : (
                      <>
                        <span className="tp-feed-slide-ico" aria-hidden="true">
                          <IconImage />
                        </span>
                        <b>{item.name}</b>
                        <span>사진을 불러오는 중이에요</span>
                      </>
                    )}
                  </div>
                );
              })}
        </div>
        {slideCount > 1 ? (
          <>
            <span className="tp-feed-count" aria-hidden="true">
              {shownSlide + 1}/{slideCount}
            </span>
            <span className="tp-feed-dots">
              {Array.from({ length: slideCount }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  className={index === shownSlide ? 'is-on' : ''}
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
        <button
          className="tp-feed-photo-btn"
          type="button"
          aria-label={`${item.name} 사진 넣기·지우기`}
          onClick={(event) => {
            event.stopPropagation();
            setSheetOpen(true);
          }}
        >
          <IconImage />
          <span>사진</span>
        </button>
      </div>

      <button className="tp-feed-caption" type="button" onClick={onOpen}>
        <b>
          {item.country ? <span className="tp-country-flag" aria-label={countryName(item.country)}>{countryFlag(item.country)} </span> : null}
          {item.name}
        </b>
        <span>{item.overview?.trim() || item.route || tripDateText(item)}</span>
      </button>
        </>
      ) : null}

      {viewerOpen ? (
        <PhotoViewer
          name={item.name}
          photos={photos}
          photoUrls={photoUrls}
          slide={shownSlide}
          onSlideChange={setSlide}
          onClose={closeViewer}
        />
      ) : null}

      {sheetOpen ? (
        <div className="sheet-wrap">
          <button className="backdrop" type="button" aria-label="닫기" onClick={() => setSheetOpen(false)} />
          <DragSheet
            className="sheet tp-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`tripPhotosTitle-${item.id}`}
            onClose={() => setSheetOpen(false)}
          >
            <div className="grip" />
            <div className="sheet-head">
              <h3 id={`tripPhotosTitle-${item.id}`}>{item.name} 사진</h3>
              <button
                className="tp-sheet-x"
                type="button"
                aria-label="닫기"
                title="닫기"
                onClick={() => setSheetOpen(false)}
              >
                <IconClose />
              </button>
            </div>
            <div className="sheet-body">
              {photos.length > 0 ? (
                <div className="tp-photo-grid" data-drag-list={`trip-feed-photos-${item.id}`}>
                  {photos.map((ref, index) => (
                    <div
                      className={`tp-photo-cell tp-photos-cell ${sheetReorder.rowClass(ref)}`}
                      key={`${ref}-${index}`}
                      aria-label={`${index + 1}번째 사진 — 꾹 눌러 끌어 순서 바꾸기`}
                      {...sheetReorder.rowProps(`trip-feed-photos-${item.id}`, ref, photos, { grid: true })}
                    >
                      {photoUrls[index] ? (
                        <img src={photoUrls[index] as string} alt={`${item.name} 사진 ${index + 1}`} loading="lazy" decoding="async" draggable={false} />
                      ) : (
                        <span className="tp-photo-cell-empty" aria-hidden="true">
                          <IconImage />
                        </span>
                      )}
                      <button
                        className="tp-photo-del"
                        type="button"
                        data-no-drag
                        aria-label={`${index + 1}번째 사진 지우기`}
                        title="지우기"
                        disabled={busy}
                        onClick={() => void removePhoto(ref)}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="tp-photo-empty">아직 사진이 없어요. 아래 단추로 넣어 보세요.</p>
              )}
              <input
                ref={fileRef}
                className="tp-photo-input"
                type="file"
                accept="image/*"
                multiple
                aria-label="사진 고르기"
                onChange={(event) => {
                  void addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <button
                className="tp-form-save tp-photo-add"
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                {busy ? '넣는 중…' : '사진 넣기'}
              </button>
              <p className="tp-photo-note">
                {!myEmail
                  ? '게스트 모드라 사진은 이 기기에만 저장돼요.'
                  : hasLocalOnly
                    ? '일부 사진은 아직 이 기기에만 있어요. 사진 저장소가 준비되면 자동으로 올라가요.'
                    : '사진은 함께 보는 사람만 볼 수 있게 저장돼요.'}
              </p>
            </div>
          </DragSheet>
        </div>
      ) : null}
    </article>
  );
}

/** 여행 상세 사진 탭 — 인스타처럼 좌우로 넘겨 보고, 아래 격자에서 골라 이동한다 (v2.0.30).
 *  추가·삭제·보기와 격자 꾹 눌러 끌어 순서 바꾸기(v2.0.37). 사진 저장 경로는 목록 피드 카드와 같다. */
function TripPhotosPanel({
  item,
  myEmail,
  myName,
  onPhotosChange,
  notify,
}: {
  item: UserTrip;
  myEmail: string;
  myName: string;
  onPhotosChange: (photos: string[], remoteId?: string) => void;
  notify: (message: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [slide, setSlide] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const photos = (item.photos ?? []).filter(Boolean);
  const photosKey = photos.join('\n');
  const [photoUrls, setPhotoUrls] = useState<(string | null)[]>(() => peekPhotoUrls(photos));
  useEffect(() => {
    let cancelled = false;
    if (photos.length === 0) {
      setPhotoUrls([]);
      return;
    }
    const peeked = peekPhotoUrls(photos);
    setPhotoUrls(peeked);
    if (peeked.every(Boolean)) return;
    void resolvePhotoUrls(photos).then((urls) => {
      if (!cancelled) setPhotoUrls(urls);
    });
    return () => {
      cancelled = true;
    };
    // photosKey 가 사진 목록의 정체성이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photosKey]);

  const slideCount = photos.length;
  const shownSlide = Math.min(slide, Math.max(0, slideCount - 1));
  const hasLocalOnly = photos.some(isLocalPhoto);

  const goSlide = (index: number) => {
    setSlide(index);
    // 격자에서 누르면 애니메이션 없이 바로 이동, 스와이프할 때만 자연스럽게 넘어간다
    trackRef.current?.scrollTo({ left: index * trackRef.current.clientWidth, behavior: 'auto' });
  };

  /* 큰 사진을 누르면 전체 보기로 연다. 스와이프한 뒤의 클릭은 열지 않는다. */
  const openViewer = () => {
    if (!photoUrls[shownSlide]) return;
    setViewerOpen(true);
  };

  const closeViewer = useCallback(() => {
    setViewerOpen(false);
    // 전체 보기에서 넘긴 사진 위치를 사진 탭에도 맞춘다
    const track = trackRef.current;
    if (track) track.scrollTo({ left: shownSlide * track.clientWidth, behavior: 'auto' });
  }, [shownSlide]);

  const addFiles = async (files: FileList | null) => {
    const picked = files ? Array.from(files).filter((file) => file.type.startsWith('image/')) : [];
    if (picked.length === 0 || busy) return;
    setBusy(true);
    const next = [...photos];
    let added = 0;
    let deviceOnly = false;
    let deviceOnlyReason = '';
    let denied = false;
    let failed = 0;
    let remoteId = item.remoteId;
    if (myEmail) {
      remoteId =
        (await ensureTripRowForPhoto(item, myEmail, myName).catch(() => null)) ?? remoteId;
      if (!remoteId) deviceOnlyReason = '여행 행을 DB에 만들지 못했어요';
    }
    for (const file of picked) {
      try {
        const blob = await resizePhoto(file);
        if (remoteId && myEmail) {
          try {
            next.push(await uploadTripPhoto(remoteId, blob, next.length, myEmail));
            added += 1;
            continue;
          } catch (error) {
            const stage = (error as { photoStage?: string })?.photoStage;
            if (isPhotoPermissionDenied(error) && stage !== 'storage') {
              denied = true;
              continue;
            }
            deviceOnlyReason = String(
              (error as { message?: string })?.message ?? '사진 저장소가 준비되지 않았어요',
            ).slice(0, 80);
          }
        }
        next.push(await saveLocalPhoto(blob));
        added += 1;
        deviceOnly = true;
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    if (added > 0) onPhotosChange(next, remoteId);
    if (denied && added > 0) notify('읽기 전용이라 일부 사진은 올리지 못했어요');
    else if (denied) notify('읽기 전용이라 사진을 올릴 수 없어요');
    else if (added > 0 && deviceOnly)
      notify(
        deviceOnlyReason
          ? `지금은 이 기기에만 저장돼요 (${deviceOnlyReason})`
          : '지금은 이 기기에만 저장돼요',
      );
    else if (added > 0) notify(`사진 ${added}장을 넣었어요`);
    else if (failed > 0) notify('사진을 넣지 못했어요');
  };

  /* 격자 사진을 꾹 눌러 끌어 순서 바꾸기 — 기기에 먼저 반영하고 서버 순서도 맞춘다.
     보고 있던 사진은 새 자리로 따라가고, 읽기 전용이라 서버에 못 쓰면 안내한다. */
  const reorder = useReorder((_listId, next) => {
    const currentRef = photos[shownSlide];
    onPhotosChange(next);
    const nextSlide = Math.max(0, next.indexOf(currentRef));
    setSlide(nextSlide);
    requestAnimationFrame(() => {
      const track = trackRef.current;
      if (track) track.scrollTo({ left: nextSlide * track.clientWidth, behavior: 'auto' });
    });
    const cloudCount = next.filter((ref) => !isLocalPhoto(ref)).length;
    if (myEmail && cloudCount > 0) {
      void updateTripPhotoOrder(next)
        .then((changed) => {
          if (changed < cloudCount) notify('읽기 전용이라 순서는 이 기기에만 바뀌어요');
        })
        .catch(() => notify('순서를 서버에 저장하지 못했어요'));
    }
  });

  const removeCurrent = async () => {
    const ref = photos[shownSlide];
    if (!ref || busy) return;
    setBusy(true);
    onPhotosChange(photos.filter((photo) => photo !== ref));
    await deleteTripPhoto(ref).catch(() => undefined);
    setBusy(false);
    notify('사진을 지웠어요');
  };

  return (
    <section className="card tp-photos-card" aria-label={`${item.name} 사진`}>
      {photos.length > 0 ? (
        <>
          <div className="tp-feed-media tp-photos-media">
            <div
              className="tp-feed-track"
              ref={trackRef}
              aria-label={`${item.name} 사진 — 눌러서 전체 보기, 좌우로 넘기기`}
              onPointerDown={(event) => {
                tapStartRef.current = { x: event.clientX, y: event.clientY };
              }}
              onClick={(event) => {
                const start = tapStartRef.current;
                tapStartRef.current = null;
                // 스와이프로 넘긴 뒤의 클릭은 전체 보기를 열지 않는다
                if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
                openViewer();
              }}
              onScroll={(event) => {
                const el = event.currentTarget;
                if (el.clientWidth > 0)
                  setSlide(Math.min(slideCount - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
              }}
            >
              {photos.map((ref, index) => {
                const url = photoUrls[index];
                return (
                  <div className={`tp-feed-slide${url ? '' : ' is-placeholder tp-photos-placeholder'}`} key={`${ref}-${index}`}>
                    {url ? (
                      <img
                        src={url}
                        alt={`${item.name} 사진 ${index + 1}`}
                        draggable={false}
                        loading={Math.abs(index - shownSlide) <= 1 ? 'eager' : 'lazy'}
                        decoding="async"
                      />
                    ) : (
                      <>
                        <span className="tp-feed-slide-ico" aria-hidden="true">
                          <IconImage />
                        </span>
                        <span>사진을 불러오는 중이에요</span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            {slideCount > 1 ? (
              <>
                <span className="tp-feed-count" aria-hidden="true">
                  {shownSlide + 1}/{slideCount}
                </span>
                <span className="tp-feed-dots">
                  {Array.from({ length: slideCount }, (_, index) => (
                    <button
                      key={index}
                      type="button"
                      className={index === shownSlide ? 'is-on' : ''}
                      aria-label={`${index + 1}번째 사진 보기`}
                      onClick={() => goSlide(index)}
                    />
                  ))}
                </span>
              </>
            ) : null}
            <button
              className="tp-photo-del tp-photos-del"
              type="button"
              aria-label="지금 사진 지우기"
              title="지우기"
              disabled={busy}
              onClick={() => void removeCurrent()}
            >
              <IconTrash />
            </button>
          </div>
          <div className="tp-photo-grid tp-photos-grid" data-drag-list="trip-photos">
            {photos.map((ref, index) => (
              <button
                className={`tp-photo-cell tp-photos-cell${index === shownSlide ? ' is-on' : ''} ${reorder.rowClass(ref)}`}
                type="button"
                key={`${ref}-${index}`}
                aria-label={`${index + 1}번째 사진 보기 — 꾹 눌러 끌어 순서 바꾸기`}
                aria-current={index === shownSlide ? 'true' : undefined}
                onClick={() => goSlide(index)}
                {...reorder.rowProps('trip-photos', ref, photos, { grid: true })}
              >
                {photoUrls[index] ? (
                  <img src={photoUrls[index] as string} alt="" loading="lazy" decoding="async" draggable={false} />
                ) : (
                  <span className="tp-photo-cell-empty" aria-hidden="true">
                    <IconImage />
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="tp-photo-empty">아직 사진이 없어요. 아래 단추로 넣어 보세요.</p>
      )}
      <input
        ref={fileRef}
        className="tp-photo-input"
        type="file"
        accept="image/*"
        multiple
        aria-label="사진 고르기"
        onChange={(event) => {
          void addFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <button
        className="tp-form-save tp-photo-add"
        type="button"
        disabled={busy}
        onClick={() => fileRef.current?.click()}
      >
        {busy ? '넣는 중…' : '사진 넣기'}
      </button>
      <p className="tp-photo-note">
        {!myEmail
          ? '게스트 모드라 사진은 이 기기에만 저장돼요.'
          : hasLocalOnly
            ? '일부 사진은 아직 이 기기에만 있어요. 사진 저장소가 준비되면 자동으로 올라가요.'
            : '사진은 함께 보는 사람만 볼 수 있게 저장돼요.'}
      </p>
      {viewerOpen ? (
        <PhotoViewer
          name={item.name}
          photos={photos}
          photoUrls={photoUrls}
          slide={shownSlide}
          onSlideChange={setSlide}
          onClose={closeViewer}
        />
      ) : null}
    </section>
  );
}

function buildTripDays(trip: UserTrip): TripDay[] {
  return Array.from({ length: tripNights(trip) + 1 }, (_, i) => {
    const date = addIsoDays(trip.start, i);
    const [y, m, d] = date.split('-').map(Number);
    const wd = TRIP_WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return {
      day: i + 1,
      date,
      dateText: `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')} (${wd})`,
      label: `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}(${wd})`,
      title: '',
      items: [],
    };
  });
}

const TAG_CLASS: Record<TripTag, string> = {
  이동: 'move',
  관광: 'sight',
  식사: 'food',
  쇼핑: 'shop',
  기타: 'etc',
};

/** 일정 태그 — v1.17.0 부터 콤보박스 대신 눌러서 고르는 칩이고, `기타` 가 붙었다. */
const TRIP_TAGS: TripTag[] = ['이동', '관광', '식사', '쇼핑', '기타'];

function tagClassOf(tag: string): string {
  return TAG_CLASS[tag as TripTag] ?? 'etc';
}

/**
 * 시간 칸 — 숫자만 받아 최대 네 자리, 세 번째 숫자부터 콜론을 넣는다.
 * `0930` → `09:30`, `1405` → `14:05` (이미 `09:30` 이면 그대로 둔다).
 */

function formatClock(raw: string): string {
  const text = String(raw ?? '');
  const parts = text.split(':');
  if (parts.length === 2) {
    const hour = parts[0].replace(/\D/g, '').slice(0, 2);
    const minute = parts[1].replace(/\D/g, '').slice(0, 2);
    return minute ? `${hour}:${minute}` : hour;
  }
  const digits = text.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** 저장할 때 쓰는 시간값 — 빈 칸은 `없음`(undefined) */
function clockValue(raw: string): string | undefined {
  const text = formatClock(raw).trim();
  return text || undefined;
}

/** 체크인 시간은 시간 하나만 — `15:00 - 18:00` · `16:00 이후` 같은 값은 앞 시간만 남긴다 (v1.19.6) */
function firstClock(raw: string): string {
  const match = /(\d{1,2}):(\d{2})/.exec(String(raw ?? ''));
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/** 시간 범위 검증 — 비어 있으면 통과, 있으면 00:00~23:59 형식이어야 한다 (v1.18.45) */
function isValidClock(raw: string): boolean {
  const text = formatClock(raw).trim();
  if (!text) return true;
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function clockMinutes(raw: string): number | null {
  if (!isValidClock(raw) || !formatClock(raw).trim()) return null;
  const [hour, minute] = formatClock(raw).split(':').map(Number);
  return hour * 60 + minute;
}

/** 시작·종료 시간 쌍 검증 — 잘못된 칸 키와 안내 문구를 돌려준다 */
function validateClockPair(
  startRaw: string,
  endRaw: string,
  startKey: string,
  endKey: string,
  startLabel: string,
  endLabel: string,
  allowEndBeforeStart = false,
): { key: string; message: string } | null {
  if (!isValidClock(startRaw)) return { key: startKey, message: `${startLabel}은 00:00~23:59 사이로 입력해 주세요.` };
  if (!isValidClock(endRaw)) return { key: endKey, message: `${endLabel}은 00:00~23:59 사이로 입력해 주세요.` };
  const start = clockMinutes(startRaw);
  const end = clockMinutes(endRaw);
  if (!allowEndBeforeStart && start !== null && end !== null && end < start) {
    return { key: endKey, message: `${endLabel}은 ${startLabel}보다 빠를 수 없어요.` };
  }
  return null;
}

/** 항목 순서 — `경비` · `일비` · `체크` 에서 꾸 눌러 끌어 바꾼 순서를 목록별로 둔다 (v1.18.0) */
const ORDER_KEY = 'rb_trip_order';

/** 저장한 순서대로 정렬 — 순서에 없는 항목(새로 추가)은 뒤에 원래 차례대로 */
function orderedBy<T>(items: T[], keys: string[] | undefined, keyOf: (item: T) => string): T[] {
  if (!keys || keys.length === 0) return items;
  const pos = new Map(keys.map((key, index) => [key, index]));
  return items
    .map((item, index) => ({
      item,
      index,
      at: pos.has(keyOf(item)) ? (pos.get(keyOf(item)) as number) : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.at - b.at || a.index - b.index)
    .map((entry) => entry.item);
}

/** 일비 내역의 날짜 → 정렬용 숫자 (`2025-06-08` · `06.08` → 608, 날짜 미정·모름 → 0) (v1.18.3) */
function foodOrderDateKey(food: TripExtraFood): number {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(food.form?.date ?? '').trim());
  if (iso) return Number(iso[2]) * 100 + Number(iso[3]);
  const shown = /^(\d{1,2})\.(\d{1,2})/.exec(String(food.date ?? '').trim());
  if (shown) return Number(shown[1]) * 100 + Number(shown[2]);
  return 0;
}

/** 일비 내역 순서 — 날짜 내림차순이 기본이고, 꾸 눌러 바꾼 순서가 있으면 그 순서를 지킨다.
    저장된 순서에 없는 내역(새로 적은 것)은 자기 날짜보다 오래된 첫 내역 앞에 끼어든다 (v1.18.3) */
function orderFoods(items: TripExtraFood[], keys: string[] | undefined): TripExtraFood[] {
  const byDate = [...items].sort((a, b) => foodOrderDateKey(b) - foodOrderDateKey(a));
  if (!keys || keys.length === 0) return byDate;
  const byId = new Map(byDate.map((food) => [food.id, food]));
  const listed = keys.map((key) => byId.get(key)).filter((food): food is TripExtraFood => Boolean(food));
  byDate
    .filter((food) => !keys.includes(food.id))
    .forEach((food) => {
      const at = listed.findIndex((other) => foodOrderDateKey(other) < foodOrderDateKey(food));
      if (at < 0) listed.push(food);
      else listed.splice(at, 0, food);
    });
  return listed;
}

/** 메모 칸의 최대 글자 수 — 줄바꿈을 살려 이만큼까지 (v1.18.0) */
const MEMO_MAX = 500;

/** 메모로 그리는 칸 — `memo` · `outMemo` · `inMemo` */
function isMemoKey(key: string): boolean {
  return key === 'memo' || /Memo$/.test(key);
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * 일시 칸 값(`2025-06-05T12:20`)을 카드에 쓸 `06.05(목) 12:20` 으로.
 * 시각이 없는 값(`2025-06-05` · `2025-06-05T1`)은 날짜만 `06.05(목)` 으로 — 예전에 시각이 반만
 * 저장된 값이 카드에서 `2025-06-05T1` 같은 글자로 새지 않게 한다. (v1.17.2 · v1.18.3)
 * 이미 글자로 적힌 값(`6/5(목) 12:20`)은 그대로 돌려준다.
 */
function formatWhen(raw: string): string {
  const text = String(raw ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(text);
  if (!match) return text;
  const [, year, month, day, hour, minute] = match;
  const weekday = WEEKDAYS[new Date(Number(year), Number(month) - 1, Number(day)).getDay()];
  return hour && minute ? `${month}.${day}(${weekday}) ${hour}:${minute}` : `${month}.${day}(${weekday})`;
}

/** `<input type="date">` 값(`2025-06-07`)을 `06.07` 로 — 일비 날짜 표시 (v1.17.2) */
/* 달력 금액 — 만 단위로 줄이지 않고 숫자로 다 보여 준다 */
function compactWon(value: number): string {
  return formatAmount(value);
}

function formatDay(raw: string): string {
  const text = String(raw ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return text;
  return `${match[2]}.${match[3]}`;
}

/** `숙박 시작일` + `숙박일` → `06.05(목) ~ 06.08(일)` (시작일만 있으면 `06.05(목)`) — v1.18.0 */
function stayRange(start: string, nights: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(start ?? '').trim());
  const count = Number(String(nights ?? '').replace(/\D/g, ''));
  if (!match) return '';
  const [, year, month, day] = match;
  const from = new Date(Number(year), Number(month) - 1, Number(day));
  const head = `${month}.${day}(${WEEKDAYS[from.getDay()]})`;
  if (!count) return head;
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + count);
  const tail = `${String(to.getMonth() + 1).padStart(2, '0')}.${String(to.getDate()).padStart(2, '0')}(${WEEKDAYS[to.getDay()]})`;
  return `${head} ~ ${tail}`;
}

/** 저장된 숙박 일정 글자(`06.05~06.08`)를 `06.05(목) ~ 06.08(일)` 로 — 샘플·예전 값도 같은 모양 (v1.18.0) */
function stayDatesText(text?: string, yearText = '2025'): string {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  const year = Number(yearText.slice(0, 4)) || 2025;
  /* 샘플 숙소 날짜는 ISO 범위(`2026-03-12 ~ 2026-03-15`)로 들어 있다 (v1.19.11) */
  const isoRange = /^(\d{4})-(\d{2})-(\d{2})(?:\s*~\s*(\d{4})-(\d{2})-(\d{2}))?/.exec(raw);
  if (isoRange) {
    const head = new Date(Number(isoRange[1]), Number(isoRange[2]) - 1, Number(isoRange[3]));
    const headText = `${isoRange[2]}.${isoRange[3]}(${WEEKDAYS[head.getDay()]})`;
    if (!isoRange[4]) return headText;
    const tail = new Date(Number(isoRange[4]), Number(isoRange[5]) - 1, Number(isoRange[6]));
    return `${headText} ~ ${isoRange[5]}.${isoRange[6]}(${WEEKDAYS[tail.getDay()]})`;
  }
  const sample = /^(\d{1,2})\.(\d{1,2})(?:\s*\([^)]*\))?\s*[~-]\s*(\d{1,2})\.(\d{1,2})/.exec(raw);
  if (sample) {
    const head = new Date(year, Number(sample[1]) - 1, Number(sample[2]));
    const tail = new Date(year, Number(sample[3]) - 1, Number(sample[4]));
    return `${sample[1].padStart(2, '0')}.${sample[2].padStart(2, '0')}(${WEEKDAYS[head.getDay()]}) ~ ${sample[3]
      .padStart(2, '0')}.${sample[4].padStart(2, '0')}(${WEEKDAYS[tail.getDay()]})`;
  }
  const one = /^(\d{1,2})\.(\d{1,2})/.exec(raw);
  if (one) {
    const day = new Date(year, Number(one[1]) - 1, Number(one[2]));
    return `${one[1].padStart(2, '0')}.${one[2].padStart(2, '0')}(${WEEKDAYS[day.getDay()]})`;
  }
  return raw;
}

function won(value: number): string {
  return `${value.toLocaleString('ko-KR')}원`;
}

/** `06.05(목) 12:20` 같은 카드 일시 → `<input type="datetime-local">` 값 `2025-06-05T12:20` (v1.17.3) */
function toDatetimeInput(text?: string, yearText = '2025'): string {
  const raw = String(text ?? '').trim();
  /* 샘플·DB 값은 `2026-03-12 13:40`(공백) · `2026-03-12T13:40` · 날짜만(`2024-06-04`)이 섞여 있다.
     공백 구분을 못 읽어 수정 팝업 일시 칸이 비던 문제 (v1.19.5) */
  const iso = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(raw);
  if (iso) return `${iso[1]}T${iso[2] ?? '00'}:${iso[3] ?? '00'}`;
  const match = /^(\d{1,2})[./](\d{1,2})(?:\([^)]*\))?\s+(\d{1,2}):(\d{2})/.exec(raw);
  if (!match) return '';
  const year = yearText.slice(0, 4);
  const hh = match[3].padStart(2, '0');
  return `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}T${hh}:${match[4]}`;
}

/** `06.07` 같은 표시 날짜 → `<input type="date">` 값 `2025-06-07` (v1.17.3) */
function toDateInput(text?: string, yearText = '2025'): string {
  const raw = String(text ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const match = /^(\d{1,2})\.(\d{1,2})/.exec(raw);
  if (!match) return '';
  const year = yearText.slice(0, 4);
  return `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`;
}

/**
 * 카드의 `6/8(일) 10:00 · 로마 테르미니역` · `06.08(일) 10:00 · 지점` · `2025-06-08T10:00 · 지점`
 * → [일시 칸 값, 지점 이름] — 샘플·예전에 추가한 렌트카를 수정 팝업으로 다시 열 때 쓴다.
 * 앞머리가 일시가 아니면(지점만 적힌 카드) 통째로 지점 이름으로 본다. (v1.18.3)
 */
function parseCarStop(text?: string, yearText = '2025'): [string, string] {
  const raw = String(text ?? '').trim();
  if (!raw) return ['', ''];
  const [head, ...tail] = raw.split('·');
  const headText = head.trim();
  const place = tail.join('·').trim();
  const year = yearText.slice(0, 4);
  /* 일시 칸 값 그대로 — `2025-06-08T10:00` · `2025-06-08` */
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(headText);
  if (iso) {
    const clock = iso[4] && iso[5] ? `T${iso[4]}:${iso[5]}` : '';
    return [`${iso[1]}-${iso[2]}-${iso[3]}${clock}`, place];
  }
  /* 카드에 적힌 글자 — `6/8(일) 10:00` · `06.08(일) 10:00` */
  const written = /^(\d{1,2})[./](\d{1,2})(?:\([^)]*\))?\s+(\d{1,2}):(\d{2})/.exec(headText);
  if (written) {
    const mon = written[1].padStart(2, '0');
    const day = written[2].padStart(2, '0');
    return [`${year}-${mon}-${day}T${written[3].padStart(2, '0')}:${written[4]}`, place];
  }
  /* 날짜만 — `6/8(일)` · `06.08(일)` */
  const dayOnly = /^(\d{1,2})[./](\d{1,2})(?:\([^)]*\))?$/.exec(headText);
  if (dayOnly) {
    return [`${year}-${dayOnly[1].padStart(2, '0')}-${dayOnly[2].padStart(2, '0')}`, place];
  }
  return ['', raw];
}

/** `06.05~06.08` · `3박` → [숙박 시작일 `2025-06-05`, 숙박일 `3`] (샘플 숙소 수정 값) */
function parseStayDates(dates?: string, nights?: string, yearText = '2025'): [string, string] {
  const count = String(nights ?? '').replace(/\D/g, '');
  const raw = String(dates ?? '').trim();
  /* 샘플 숙소 날짜는 ISO 범위(`2026-03-12 ~ 2026-03-15`)라 앞 날짜를 그대로 쓴다.
     예전에는 `MM.DD` 만 읽어 이탈리아 외 숙소 수정 폼의 숙박 시작일이 비었다 (v1.19.11) */
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (iso) return [iso[1], count];
  const match = /^(\d{1,2})\.(\d{1,2})/.exec(raw);
  if (!match) return ['', count];
  const startYear = Number(yearText.slice(0, 4)) || 2025;
  const startMonth = Number(yearText.slice(5, 7)) || 1;
  const month = Number(match[1]);
  const year = month < startMonth && startMonth >= 11 ? startYear + 1 : startYear;
  return [`${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`, count];
}

/**
 * 저장해 둔 form 값을 카드에서 거꾸로 만든 값 위에 얹는다 (v1.19.5).
 * DB에서 받아온 샘플 카드는 form 이 빈 객체(`_sync`만 있던 값)라, form 이 있으면
 * 그대로 쓰던 예전 방식에서는 수정 팝업이 통째로 비었다. 빈 칸은 카드 값으로 채운다.
 */
function mergeFormValues(
  base: Record<string, string>,
  form?: Record<string, string>,
): Record<string, string> {
  const values = { ...base };
  Object.entries(form ?? {}).forEach(([key, value]) => {
    if (typeof value === 'string' && value.trim()) values[key] = value;
  });
  return values;
}

/** 교통 카드 한 개를 수정 팝업의 입력값으로 — 저장해 둔 form 이 있으면 그것, 없으면(샘플·예전 추가분) 카드에서 거꾸로 만든다 (v1.17.3) */
function transportFormValues(card: TripMoveCard & { form?: Record<string, string> }, yearText = '2025'): Record<string, string> {
  if (card.legs && card.legs.length > 0) {
    const [out, inn] = card.legs;
    const values: Record<string, string> = {
      flightType: card.flightType ?? (card.legs.length > 1 ? 'round' : 'oneway'),
      onewayDir: out.dir === '오는 편' ? 'in' : 'out',
      outCarrier: out.carrier ?? '',
      outRoute: out.route ?? '',
      outDepartAt: toDatetimeInput(out.departAt, yearText),
      outArriveAt: toDatetimeInput(out.arriveAt, yearText),
      outMemo: out.memo ?? '',
      amount: card.amount || out.amount ? String(card.amount || out.amount) : '',
    };
    if (inn) {
      values.inCarrier = inn.carrier ?? '';
      values.inRoute = inn.route ?? '';
      values.inDepartAt = toDatetimeInput(inn.departAt, yearText);
      values.inArriveAt = toDatetimeInput(inn.arriveAt, yearText);
      values.inMemo = inn.memo ?? '';
    }
    /* 저장된 form(직접 입력값)이 있으면 그 값을 우선하고, 빈 칸은 카드 값으로 채운다 */
    return mergeFormValues(values, card.form);
  }
  const linesOf = (label: string) => card.rows.find((row) => row.label === label)?.lines ?? [];
  if (card.emoji === '🚘') {
    const [pickupAt, pickupPlace] = parseCarStop(linesOf('픽업')[0], yearText);
    const returnLines = linesOf('반납');
    const [returnAt, returnPlace] = parseCarStop(returnLines[0], yearText);
    const known = new Set(['차량', '픽업', '반납', '메모']);
    const extra = [
      ...returnLines.slice(1),
      linesOf('픽업')[1],
      ...card.rows.filter((row) => !known.has(row.label)).flatMap((row) => row.lines),
    ]
      .filter(Boolean)
      .join(' / ');
    const amount = card.amount || numberFrom(linesOf('요금').join(' '));
    return mergeFormValues(
      {
        company: card.title,
        model: linesOf('차량')[0] ?? '',
        pickupAt,
        pickupPlace,
        returnAt,
        returnMode: card.returnMode ?? (pickupPlace && returnPlace && pickupPlace !== returnPlace ? 'diff' : 'same'),
        returnPlace,
        amount: amount ? String(amount) : '',
        memo: linesOf('메모')[0] || extra,
      },
      card.form,
    );
  }
  /* 현지 교통 폼은 수단·금액·메모뿐이라, 카드의 다른 줄(노선·예산 등)은 메모로 옮겨
     수정 후 저장해도 사라지지 않게 한다 (v1.19.11) */
  const transitMemo = card.rows
    .flatMap((row) => row.lines.map((line) => (row.label === '메모' ? line : `${row.label} · ${line}`)))
    .filter(Boolean)
    .join('\n');
  return mergeFormValues(
    {
      mode: (TRANSIT_MODES as readonly string[]).includes(card.title) ? card.title : TRANSIT_MODES[0],
      fare: card.amount ? String(card.amount) : linesOf('요금')[0] ?? '',
      memo: transitMemo,
    },
    card.form,
  );
}

/** 숙소 한 줄을 수정 팝업의 입력값으로 (v1.17.3) */
function stayFormValues(stay: TripStayView & { form?: Record<string, string> }, yearText = '2025'): Record<string, string> {
  const [startDate, nights] = parseStayDates(stay.dates, stay.nights, yearText);
  const values = mergeFormValues(
    {
      name: stay.name,
      startDate,
      nights,
      checkIn: stay.checkIn ?? '',
      checkOut: stay.checkOut ?? '',
      price: stay.price ? String(stay.price) : '',
      area: stay.area ?? '',
      memo: stay.memo ?? '',
    },
    stay.form,
  );
  /* 체크인 시간은 앞 시간 하나만 폼에 보이게 (범위·`이후` 표기 정리) */
  return { ...values, checkIn: firstClock(values.checkIn ?? ''), checkOut: firstClock(values.checkOut ?? '') };
}

/** 일비 한 줄을 수정 팝업의 입력값으로 (v1.17.3) */
function foodFormValues(food: TripExtraFood & { form?: Record<string, string> }, yearText = '2025'): Record<string, string> {
  const category = food.category ?? '식비';
  return mergeFormValues(
    {
      date: toDateInput(food.date, yearText),
      name: food.name,
      category,
      person: food.person || '공용',
      amount: food.amount ? String(food.amount) : '',
      memo: food.memo ?? '',
    },
    food.form,
  );
}

/** 일정 한 줄 — 세 줄 템플릿: ① `12:20 - 18:30`(비면 생략) ② `[이동]` 일정내용 ③ 메모(있을 때만).
    누르면 일정 수정 팝업이 열린다(샘플·직접 추가한 일정 모두). */
function TripTimelineRow({
  item,
  onEdit,
}: {
  item: { time?: string; endTime?: string; tag: TripTag; title: string; memo?: string };
  onEdit: () => void;
}) {
  const time = item.time ? `${item.time}${item.endTime ? ` - ${item.endTime}` : ''}` : '';
  return (
    <li className="tp-tl-row">
      <span className="tp-tl-rail" aria-hidden="true">
        <i className="tp-tl-dot" />
      </span>
      <button
        className="tp-tl-body tp-tl-edit"
        type="button"
        aria-label={`${item.title} 일정 수정`}
        onClick={onEdit}
      >
        {time ? <span className="tp-tl-time">{time}</span> : null}
        <span className="tp-tl-line">
          <span className={`tp-tl-tag is-${tagClassOf(item.tag)}`}>[{item.tag}]</span>
          <span className="tp-tl-title">{item.title}</span>
        </span>
        {item.memo ? <span className="tp-tl-note">{item.memo}</span> : null}
      </button>
    </li>
  );
}

/** 항공편 구분 — 왕복(가는 편 + 오는 편) / 편도(한 블록) (v1.17.1) */
type TripFlightType = 'round' | 'oneway';
/** 렌트카 반납 방식 — 같은 곳 반납 / 다른 곳 반납 (v1.17.1) */
type TripCarReturnMode = 'same' | 'diff';

/**
 * 항공편 한 편 — v1.17.2 부터 카드에서 ①`가는 편 · 항공사` / 오른쪽 금액 ②`구간 + 일시` ③메모 세 줄로 그린다.
 * 왕복이면 가는 편 · 오는 편 두 블록이고, 오는 편 오른쪽에는 `(가는편 요금 포함)` 이 붙는다.
 */
interface TripFlightLeg {
  /** `가는 편` · `오는 편` — 편도도 둘 중 고른 쪽 이름으로 적는다 (v1.18.4) */
  dir?: string;
  carrier: string;
  /** `ICN → FCO` — 화면에서는 출발/도착 구간으로 나눠 일시 앞에 붙인다 */
  route?: string;
  departAt?: string;
  arriveAt?: string;
  memo?: string;
  /** 금액 — 왕복은 가는 편 줄에만 총액 한 번 */
  amount?: number;
  /** 오는 편 오른쪽 글자 — `(가는편 요금 포함)` */
  amountNote?: string;
}

/** 교통 카드 한 개 — 예약 탭 `숙소 리스트`와 같은 모양을 쓰려고 줄만 펴 둔다. */
interface TripMoveCard {
  key: string;
  emoji: string;
  title: string;
  /** 항공편은 편별 블록(legs)으로 그린다 (v1.17.2) */
  legs?: TripFlightLeg[];
  /** 카드에는 상태 글자(`예약완료` · `현장 결제` · `예약 필요` · `직접 추가`)를 띄우지 않는다 (v1.17.1) */
  state?: string;
  /** `+` 로 추가한 카드만 금액을 갖는다 (샘플은 줄 안에 금액이 적혀 있다) */
  amount?: number;
  /** 항공편 구분 — 왕복/편도 (카드 태그로는 띄우지 않는다, v1.18.5) */
  flightType?: TripFlightType;
  /** 렌트카 반납 방식 — 제목 옆 `같은 곳 반납` / `다른 곳 반납` 배지 */
  returnMode?: TripCarReturnMode;
  rows: { label: string; lines: string[] }[];
}

/** 교통 카드에 펼쳐 보일 한 줄 — `dir` 이 있으면 앞에 `가는 편` / `오는 편` 배지가 붙는다 */
interface MoveLine {
  text: string;
  dir?: string;
}

/** `라벨 · 값` 을 한 줄씩 모두 펴서 — v1.17.1 부터 접기 없이 카드에 전부 보여 준다 */
function moveLines(card: TripMoveCard): MoveLine[] {
  const out: MoveLine[] = [];
  card.rows.forEach((row) => {
    // 금액은 오른쪽에 따로 서므로 줄에서 뺀다.
    if (card.amount && row.label === '금액') return;
    const dir = row.label === '가는 편' || row.label === '오는 편' ? row.label : undefined;
    row.lines.forEach((line, index) => {
      const text = (index === 0 && row.label && !dir ? `${row.label} · ${line}` : line).trim();
      if (text) out.push(index === 0 && dir ? { text, dir } : { text });
    });
  });
  return out;
}

/** `ICN → FCO` 를 출발·도착 구간으로 — 화살표가 없으면 빈 값 */
function routeEnds(route?: string): [string, string] {
  const match = /^(.*?)(?:→|->|~)(.*)$/.exec(String(route ?? '').trim());
  if (!match) return ['', ''];
  return [match[1].trim(), match[2].trim()];
}

/** 항공편 한 편의 둘째 줄 — `06.05(목) 12:20 → 06.05(목) 18:30`
    (출발·도착 구간은 편 이름 줄에 따로 보여 준다, v1.17.4) */
function legWhenText(leg: TripFlightLeg): string {
  /* 저장값은 ISO 일시(`2026-03-12 13:40`) — 카드에는 `03.12(목) 13:40` 으로 (v1.19.11) */
  return [leg.departAt, leg.arriveAt].filter(Boolean).map((text) => formatWhen(text as string)).join(' → ');
}

/** `ICN → FCO` 를 뒤집어 `FCO → ICN` — 오는 편 구간이 비었을 때 쓴다 (v1.17.4) */
function reverseRoute(route?: string): string {
  const raw = String(route ?? '').trim();
  const [from, to] = routeEnds(raw);
  return from && to ? `${to} → ${from}` : raw;
}

/** 교통 카드의 갈래 — v1.17.2 부터 교통 탭을 이 셋으로 나눠 보여 준다 */
type TransportKind = 'flight' | 'car' | 'transit';

/** 카드가 어느 영역인지 — 아이콘(emoji)으로 가른다(샘플·직접 추가 모두) */
function transportKindOf(card: { emoji?: string }): TransportKind {
  if (['🚘', '🚗'].includes(card.emoji ?? '')) return 'car';
  if (['🚆', '🚊', '🚄', '🚕', '🚌', '🚐', '🅿️'].includes(card.emoji ?? '')) return 'transit';
  return 'flight';
}

/** 교통 탭의 세 영역 — 항공편 · 렌트카 · 현지 교통 */
const TRANSPORT_SECTIONS: { kind: TransportKind; emoji: string; title: string; empty: string }[] = [
  { kind: 'flight', emoji: '✈️', title: '항공편', empty: '아직 등록한 항공편이 없어요.' },
  { kind: 'car', emoji: '🚘', title: '렌트카', empty: '아직 등록한 렌트카가 없어요.' },
  { kind: 'transit', emoji: '🚆', title: '현지 교통', empty: '아직 등록한 현지 교통이 없어요.' },
];

/** 현지 교통 태그 — 노선 대신 이 셋 중에서 고른다 (v1.18.0) */
const TRANSIT_MODES = ['택시', '기차', '지하철'] as const;

/** 태그 색 — 택시(노랑) · 기차(파랑) · 지하철(초록) */
function transitTone(mode: string): string {
  if (mode === '택시') return 'taxi';
  if (mode === '기차') return 'train';
  if (mode === '지하철') return 'metro';
  return 'etc';
}

/** 제목 옆에 붙는 구분 배지 — 렌트카 반납 방식 (항공편 왕복/편도 태그는 v1.18.5 부터 띄우지 않는다) */
function moveKindLabel(card: TripMoveCard): string | null {
  if (card.returnMode === 'same') return '왕복';
  if (card.returnMode === 'diff') return '편도';
  /* 샘플·예전 추가분 — 픽업/반납 지점에서 거꾸로 가른다 (v1.17.4) */
  if (transportKindOf(card) === 'car') {
    const { stops } = carStopParts(card);
    const [pickup, back] = stops;
    if (pickup.place && back.place) return pickup.place === back.place ? '왕복' : '편도';
  }
  return null;
}

/** 렌트카 카드의 픽업·반납 — `06.08(일) 10:00` / `로마 테르미니역` 으로 가른다.
    일시가 앞에 없는 카드(지점만 적힌 예전 값)는 통째로 지점 이름이다 (v1.17.4 · v1.18.3) */
function carStopLine(text?: string): { place: string; at: string } {
  const raw = String(text ?? '').trim();
  if (!raw) return { place: '', at: '' };
  const [iso, place] = parseCarStop(raw);
  if (!iso) return { place: place || raw, at: '' };
  /* 일시 칸 값은 카드와 같은 `06.08(일) 10:00` 으로, 이미 글자로 적힌 값은 그대로 */
  const head = raw.split('·')[0].trim();
  const at = /^\d{4}-\d{2}-\d{2}/.test(head) ? formatWhen(iso) : head;
  return { place, at };
}

/** 렌트카 카드 한 장 — 픽업·반납 두 줄 + 나머지(요금·준비물) 한 줄 (v1.17.4) */
function carStopParts(card: TripMoveCard): {
  model: string;
  stops: { label: string; place: string; at: string; memo: string }[];
  memo: string;
} {
  const linesOf = (label: string) => card.rows.find((row) => row.label === label)?.lines ?? [];
  const returnLines = linesOf('반납');
  const pickup = carStopLine(linesOf('픽업')[0]);
  const back = carStopLine(returnLines[0]);
  return {
    model: linesOf('차량')[0] ?? '',
    stops: [
      { label: '픽업', place: pickup.place, at: pickup.at, memo: linesOf('픽업').slice(1).join(' · ') },
      { label: '반납', place: back.place, at: back.at, memo: returnLines.slice(1).join(' · ') },
    ],
    memo: [...linesOf('요금'), ...linesOf('준비물'), ...linesOf('메모')].filter(Boolean).join(' · '),
  };
}

/** 숙소 데이터 — 샘플(TripStay)과 직접 추가(TripExtraStay)가 같은 모양으로 그려진다 */
interface TripStayView {
  id?: string;
  name: string;
  area: string;
  nights: string;
  dates: string;
  checkIn?: string;
  checkOut?: string;
  memo?: string;
  price: number;
}

/**
 * 숙소 한 줄 — v1.17.2 템플릿 4줄.
 * ① `[3박] 숙소명` / 오른쪽 금액 (항공편·렌트카와 같은 머리, v1.17.4)
 * ② `06.05(목) ~ 06.08(일)  IN 14:00  OUT 11:00`(v1.18.2 — 시각은 날짜 바로 옆에) ④ 메모 · 주소
 * v1.18.2 — 카드 겉면의 ✕ 삭제 단추는 없애고, 눌러서 여는 수정 팝업 우상단 휴지통으로 통일.
 */
function TripStayItem({
  stay,
  onEdit,
  dragProps,
  dragClass,
  yearText,
}: {
  stay: TripStayView;
  onEdit?: () => void;
  yearText?: string;
  /** 꾸 눌러 끌어 순서 바꾸기 — 목록이 붙여 주는 이벤트 (v1.18.0) */
  dragProps?: ReorderRowProps;
  dragClass?: string;
}) {
  const hasTime = Boolean(stay.checkIn || stay.checkOut);
  return (
    <li
      className={`tp-stay-item${onEdit ? ' tp-edit-tap' : ''}${dragClass ? ` ${dragClass}` : ''}`}
      {...dragProps}
      onClick={onEdit}
      role={onEdit ? 'button' : undefined}
      tabIndex={onEdit ? 0 : undefined}
      aria-label={onEdit ? `${stay.name} 숙소 수정` : undefined}
      onKeyDown={
        onEdit
          ? (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onEdit();
            }
          : undefined
      }
    >
      <div className="tp-stay-top tp-move-top">
        <div className="tp-move-main">
          <span className="tp-move-kind">{stay.nights || '박수 미정'}</span>
          <b>{stay.name}</b>
        </div>
        <span className="tp-move-side">
          <span className="tp-stay-price">{stay.price ? won(stay.price) : '금액 미정'}</span>
        </span>
      </div>
      {stay.dates || hasTime ? (
        /* v1.18.2 — 날짜(`06.05(목) ~ 06.08(일)`) 바로 옆에 `IN 14:00` `OUT 11:00` 을 나란히.
           좁은 화면에서는 시각 묶음이 다음 줄로 내려가도록 flex-wrap. */
        <p className="tp-stay-meta tp-stay-when">
          {stay.dates ? <span className="tp-stay-dates">{stayDatesText(stay.dates, yearText)}</span> : null}
          {hasTime ? (
            <span className="tp-stay-inout">
              {stay.checkIn ? (
                <span>
                  <i>IN</i> {firstClock(stay.checkIn) || stay.checkIn}
                </span>
              ) : null}
              {stay.checkOut ? (
                <span>
                  <i>OUT</i> {stay.checkOut}
                </span>
              ) : null}
            </span>
          ) : null}
        </p>
      ) : null}
      {stay.area ? <p className="tp-stay-note tp-stay-addr">{stay.area}</p> : null}
      {stay.memo ? <p className="tp-stay-note">{stay.memo}</p> : null}
    </li>
  );
}

/**
 * 교통 내역 한 줄 — 예약 탭 `숙소 리스트`(.tp-stay-item)와 같은 카드 리스트 양식.
 * 제목(+구분 배지) 왼쪽 · 금액은 오른쪽.
 * 항공편은 편별 블록(.tp-leg: `가는 편 · 항공사` / 구간 + 일시 / 메모)으로 그린다 (v1.17.2).
 * 상태 배지(`예약완료` · `현장 결제` · `직접 추가` 등)는 v1.17.1 부터 표시하지 않는다.
 */
function TripMoveItem({
  card,
  onEdit,
  dragProps,
  dragClass,
}: {
  card: TripMoveCard;
  onEdit?: () => void;
  /** 꾸 눌러 끌어 순서 바꾸기 — 목록이 붙여 주는 이벤트 (v1.18.0) */
  dragProps?: ReorderRowProps;
  dragClass?: string;
}) {
  const legs = card.legs ?? [];
  const kindOf = transportKindOf(card);
  const carParts = kindOf === 'car' ? carStopParts(card) : null;
  /** 현지 교통 — 숙소처럼 수단 태그(택시·기차·지하철)가 카드 이름이고 노선 줄은 받지 않는다 (v1.18.0) */
  const transitMode =
    kindOf === 'transit' && (TRANSIT_MODES as readonly string[]).includes(card.title) ? card.title : '';
  const transitMemo = transitMode
    ? (card.rows.find((row) => row.label === '메모')?.lines ?? []).join(' ')
    : '';
  const lines = legs.length > 0 || carParts || transitMode ? [] : moveLines(card);
  const kind = moveKindLabel(card);
  const showHeaderPrice = legs.length === 0 && Boolean(card.amount);
  /* 항공편은 카드 맨 위 출발·도착 구간 제목을 띄우지 않는다 — 구간은 편별 줄에만 (v1.18.6) */
  const showHeader = kindOf !== 'flight' || showHeaderPrice;
  /* 항공편·렌트카·현지 교통 카드는 제목 앞 이모지 없이 — 구간·업체 이름만 왼쪽부터 (v1.17.4 · v1.18.0) */
  const bareTitle = card.emoji === '✈️' || card.emoji === '🚘' || Boolean(transitMode);
  /* 렌트카는 업체 · 차종을 한 제목으로 (v1.17.4) */
  const title = carParts && carParts.model ? `${card.title} · ${carParts.model}` : card.title;
  return (
    <li
      className={`tp-stay-item tp-move-item${onEdit ? ' tp-edit-tap' : ''}${dragClass ? ` ${dragClass}` : ''}`}
      {...dragProps}
      onClick={onEdit}
      role={onEdit ? 'button' : undefined}
      tabIndex={onEdit ? 0 : undefined}
      aria-label={onEdit ? `${card.title} 수정` : undefined}
      onKeyDown={
        onEdit
          ? (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onEdit();
            }
          : undefined
      }
    >
      {showHeader ? (
      <div className="tp-stay-top tp-move-top">
        <div className="tp-move-main">
          {transitMode ? (
            <>
              <span className={`tp-move-kind tp-transit-tag is-${transitTone(transitMode)}`}>{transitMode}</span>
              {/* v1.18.3 — 현지 교통은 수단 태그 바로 옆에 메모를 붙인다(좁은 화면에서는 아래줄로 내려간다) */}
              {transitMemo ? <span className="tp-transit-memo">{transitMemo}</span> : null}
            </>
          ) : kind ? (
            <span className="tp-move-kind">{kind}</span>
          ) : null}
          {transitMode || kindOf === 'flight' ? null : (
            <b>
              {bareTitle ? null : (
                <>
                  <span aria-hidden="true">{card.emoji}</span>{' '}
                </>
              )}
              {title}
            </b>
          )}
        </div>
        <span className="tp-move-side">
          {showHeaderPrice ? <span className="tp-stay-price">{won(card.amount as number)}</span> : null}
        </span>
      </div>
      ) : null}
      {legs.map((leg, index) => {
        const when = legWhenText(leg);
        /* 편마다 자기 구간을 — 오는 편 구간이 비었으면 가는 편을 뒤집어 쓴다 (v1.17.4) */
        const route = leg.route || (leg.dir === '오는 편' ? reverseRoute(card.title) : card.title);
        return (
          <div className="tp-leg" key={`${card.key}-leg-${index}`}>
            <div className="tp-leg-top">
              {/* v1.17.6 — 항공사는 오른쪽 끝이 아니라 구간 바로 옆에 나란히 둔다 */}
              <b className="tp-leg-name">
                {leg.dir ? <span className="tp-move-dir">{leg.dir}</span> : null}
                <span className="tp-leg-route">{route || leg.carrier}</span>
                {route && leg.carrier ? <span className="tp-leg-carrier">{leg.carrier}</span> : null}
              </b>
              <span className="tp-leg-side">
                {leg.amount ? <span className="tp-stay-price">{won(leg.amount)}</span> : null}
                {leg.amountNote ? <span className="tp-leg-note">{leg.amountNote}</span> : null}
              </span>
            </div>
            {when ? <p className="tp-leg-when">{when}</p> : null}
            {leg.memo ? <p className="tp-leg-memo">{leg.memo}</p> : null}
          </div>
        );
      })}
      {/* 렌트카 픽업 · 반납은 각각 한 블록씩 — 태그 + 지점 / 날짜·시간 (v1.18.7) */}
      {carParts
        ? carParts.stops.map((stop) => (
            <div className="tp-leg" key={`${card.key}-${stop.label}`}>
              <div className="tp-leg-top">
                <b className="tp-leg-name">
                  <span className="tp-move-dir">{stop.label}</span>
                  <span className="tp-leg-route">{stop.place || '지점 미정'}</span>
                </b>
              </div>
              {stop.at ? <p className="tp-leg-when">{stop.at}</p> : null}
              {stop.memo ? <p className="tp-leg-memo">{stop.memo}</p> : null}
            </div>
          ))
        : null}
      {carParts && carParts.memo ? <p className="tp-leg-memo tp-move-extra">{carParts.memo}</p> : null}
      {lines.map((line, index) => (
        <p
          className={index === 0 || line.dir ? 'tp-stay-meta' : 'tp-stay-note'}
          key={`${card.key}-${index}`}
        >
          {line.dir ? <span className="tp-move-dir">{line.dir}</span> : null}
          {line.text}
        </p>
      ))}
    </li>
  );
}

/** `+` 로 직접 추가한 체크 항목 — localStorage(rb_trip_check_add)에 남는다. */
interface TripExtraCheck {
  id: string;
  /** 넣은 분류 키 — tripChecks 의 key 또는 'shop' */
  group: string;
  label: string;
  note?: string;
  done: boolean;
}

const EXTRA_CHECK_KEY = 'rb_trip_check_add';
/** `+ 새 분류` 로 만든 체크 분류 — `rb_trip_check_groups` (v1.17.2) */
const EXTRA_GROUP_KEY = 'rb_trip_check_groups';
/** 기본 제공 체크 · 쇼핑 항목을 지운 자리 — 키만 남겨 되살릴 수 있게 한다 (v1.18.0) */
const HIDDEN_CHECK_KEY = 'rb_trip_check_hide';
const HIDDEN_SHOP_KEY = 'rb_trip_shop_hide';
/** `+ 새 분류` 칩의 값 */
const NEW_GROUP = '__new__';
type TripCheckGroup = { key: string; emoji: string; title: string };


function readScheduleEdits(key = SCHED_EDIT_KEY): TripScheduleEditMap {
  try {
    const raw = window.localStorage.getItem(guestKey(key));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as TripScheduleEditMap) : {};
  } catch {
    return {};
  }
}

function readDayTitles(key = DAY_TITLE_KEY): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(guestKey(key));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const titles: Record<string, string> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([key, value]) => {
      if (typeof value === 'string' && value.trim()) titles[key] = value.trim();
    });
    return titles;
  } catch {
    return {};
  }
}

function readHiddenSchedule(key = SCHED_HIDE_KEY): string[] {
  try {
    const raw = window.localStorage.getItem(guestKey(key));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

function readExtraChecks(key = EXTRA_CHECK_KEY): TripExtraCheck[] {
  try {
    const raw = window.localStorage.getItem(guestKey(key));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TripExtraCheck =>
        Boolean(item) &&
        typeof (item as TripExtraCheck).id === 'string' &&
        typeof (item as TripExtraCheck).label === 'string' &&
        typeof (item as TripExtraCheck).group === 'string',
    );
  } catch {
    return [];
  }
}

interface TravelPlanViewProps {
  /** 상세 화면을 열었는지 — App 이 머리 초대·나가기 아이콘을 가리려고 함께 본다 */
  detailOpen?: boolean;
  onDetailOpenChange?: (open: boolean) => void;
  /** App 머리 `여행계획` 제목 옆 초대 아이콘을 누를 때마다 값이 커진다 — 초대 창을 연다 (v1.18.8) */
  inviteSignal?: number;
  leaveSignal?: number;
  /** 로그인한 나 — 여행별 함께 보는 사람의 주인으로 남긴다 (가계부 멤버와 별개) */
  myName?: string;
  myEmail?: string;
  /** 지금 여행의 함께 보는 사람 이름 — App 머리 아바타 표시용 */
  onMatesChange?: (names: string[]) => void;
  /** 진입 동기화가 끝났는지 — 끝나기 전에는 DB 에 올리지 않는다 (서버 우선 pull 보호) */
  syncReady?: boolean;
  /** 지금 보고 있는 여행 (v1.18.20) */
  trip: UserTrip;
  userTrips: UserTrip[];
  onSelectTrip: (trip: UserTrip) => void;
  onAddTrip: (trip: UserTrip) => void;
  onUpdateTrip: (trip: UserTrip) => void;
  /** 사진 목록만 바꾼다 — 여행 전체 스냅샷 push 없이 로컬 목록만 갱신 (v1.19.63) */
  onUpdateTripPhotos: (trip: UserTrip, photos: string[], remoteId?: string) => void;
  onLeaveTrip: (trip: UserTrip) => void;
  /** 상세 탭 — 동기화 remount에도 유지되게 바깥 껍데기가 들고 있다 */
  tab: TripTabKey;
  onTabChange: (tab: TripTabKey) => void;
}

/* ───────────── `+` 팝업으로 직접 추가하는 항목 ─────────────
   교통·예약·일정 모두 「예시 카드와 같은 모양」으로 저장한다:
   교통·투어는 제목·상태·라벨/줄 묶음(카드), 숙소는 숙소 리스트 한 줄, 일정은 일차별 타임라인 한 줄. */
interface TripExtraCard {
  id: string;
  key: string;
  emoji: string;
  title: string;
  state: string;
  rows: { label: string; lines: string[] }[];
  /** 경비 탭에 자동으로 남길 때 쓰는 값 (금액이 0/없으면 경비에 넣지 않는다) */
  amount?: number;
  costCategory?: string;
  person?: string;
  when?: string;
  /** 항공편 구분 — 왕복(가는 편 + 오는 편) / 편도 (v1.17.1) */
  flightType?: TripFlightType;
  /** 렌트카 반납 방식 — 같은 곳 반납 / 다른 곳 반납 (v1.17.1) */
  returnMode?: TripCarReturnMode;
  /** 항공편 편별 블록 — 카드에서 `가는 편 · 항공사` / 구간+일시 / 메모 (v1.17.2) */
  legs?: TripFlightLeg[];
  /** 추가·수정 팝업에 넣었던 입력값 — 수정 팝업을 그대로 다시 채운다 (v1.17.3) */
  form?: Record<string, string>;
}

/** 일비 탭에서 `+` 로 적은 한 끼 — 정산 탭에 `일비 연동` 으로 함께 남는다. */
interface TripExtraFood {
  id: string;
  date: string;
  name: string;
  /** 가계부 분류 이름 그대로 — 비어 있으면 `식비` (v1.18.2) */
  category?: string;
  person: string;
  amount: number;
  memo?: string;
  form?: Record<string, string>;
}

interface TripExtraStay {
  id: string;
  name: string;
  /** 주소 */
  area: string;
  /** `3박` */
  nights: string;
  /** 숙박일정 — `06.05~06.08` */
  dates: string;
  checkIn?: string;
  checkOut?: string;
  memo?: string;
  price: number;
  form?: Record<string, string>;
}

interface TripExtraDay {
  id: string;
  day: number;
  time?: string;
  endTime?: string;
  tag: TripTag;
  title: string;
  memo?: string;
}

/** 일정 수정 팝업이 다루는 값 — 샘플 일정 덮어쓰기(rb_trip_sched_edit)와 직접 추가한 일정(rb_trip_sched_add) 모두 같은 모양 */
interface TripScheduleValues {
  day: number;
  time?: string;
  endTime?: string;
  tag: TripTag;
  title: string;
  memo?: string;
}

type TripScheduleEditMap = Record<string, TripScheduleValues>;

interface TripScheduleEditForm {
  kind: 'default' | 'extra';
  /** default: `${원래일차}-${원래순번}`, extra: TripExtraDay.id */
  key: string;
  values: {
    day: string;
    /** 그 일차의 제목 — 저장하면 rb_trip_day_titles 에 남는다 */
    dayTitle: string;
    time: string;
    endTime: string;
    tag: TripTag;
    title: string;
    memo: string;
  };
}

interface TripTimelineEntry {
  kind: 'default' | 'extra';
  key: string;
  item: TripScheduleValues;
}

/** 샘플 일정을 고친 값 — 키 `${day}-${index}` */
const SCHED_EDIT_KEY = 'rb_trip_sched_edit';
/** 샘플 일정에서 숨긴 키 목록 */
const SCHED_HIDE_KEY = 'rb_trip_sched_hide';
/** 일차 제목을 직접 고친 값 — 키 `${일차}` → 제목, 비우면 샘플 제목으로 돌아간다 */
const DAY_TITLE_KEY = 'rb_trip_day_titles';

type AddKind = 'schedule' | 'flight' | 'car' | 'transit' | 'stay' | 'food' | 'cost';

/** `YYYY-MM-DD` 에 며칠을 더한 날짜 — 항공편 도착 일시 상한을 종료일 다음 날로 계산한다 (v1.17.3) */
function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** 여행 기간 — 일시 칸(datetime-local)의 min · max (v1.17.2) */
type AddTabKey = 'plan' | 'budget';

interface AddField {
  key: string;
  label: string;
  options?: { value: string; label: string }[];
  /** 같은 id 를 가진 칸끼리 한 줄 2열(.tp-field-row)로 묶는다 */
  row?: string;
  /** 시간 칸 — 숫자만 받아 네 자리에서 `09:30` 으로 바꾼다 */
  clock?: boolean;
  /** 날짜·시간을 한 번에 고르는 칸 — `<input type="datetime-local">` (v1.17.2) */
  datetime?: boolean;
  /** 날짜만 고르는 칸 — `<input type="date">` (숙박 시작일) */
  date?: boolean;
  /** 날짜 범위 — 여행 기간 밖은 저장하지 못한다 (일비 날짜, v1.17.2) */
  min?: string;
  max?: string;
  /** 숫자만 받는 칸(숙박일) — `inputMode="numeric"` */
  numeric?: boolean;
  /** 금액 칸 — 숫자만 남겨 천 단위 콤마를 자동으로 넣는다 (v1.17.4) */
  money?: boolean;
  /** 저장에 꼭 필요한 칸 — 라벨 옆에 `*` 를 붙인다 (v1.17.2) */
  required?: boolean;
  /** 고를 것이 없는 자리(일차) — 입력 대신 읽기 전용 배지로 보여 준다 */
  fixed?: boolean;
  /** 태그 칩 묶음 */
  tags?: boolean;
  /** 칩으로 고르는 값 — 고르면 아래 칸들이 바뀐다 (항공편 왕복/편도, 렌트카 반납 방식) */
  choices?: { value: string; label: string }[];
  /** 카테고리 칩 — 가계부 분류 아이콘·색 점과 함께 고른다 (일비 카테고리, v1.18.2) */
  chips?: { value: string; label: string }[];
  /** 입력 칸이 아닌 블록 제목 — `가는 편` · `오는 편` (.tp-flight-sec) */
  section?: boolean;
}

/** 일비 카테고리 — 가계부 분류 이름을 그대로 쓰고, 여행에서 잘 쓰는 것만 추린다 (v1.18.2) */
const FOOD_CATEGORIES = ['식비', '카페·간식', '생활·마트', '교통·차량', '쇼핑·미용', '투어·입장권', '기타'] as const;

/* 경비 · 체크 화면 분류 아이콘 — 일비 카테고리와 같은 형태(색 바탕 둥근 칸 + 선 아이콘)로 맞춘다 (v1.18.12) */
const SECTION_CATEGORY: Record<string, string> = {
  flight: '항공·이동',
  car: '교통·차량',
  transit: '교통·차량',
  stay: '숙박',
};
/* 정산 경비 종류 이름 → 경비 탭 아이콘 분류 (항공편·렌트카·현지 교통·숙소) */
const EXPENSE_ICON_CATEGORY: Record<string, string> = {
  항공편: '항공·이동',
  렌트카: '교통·차량',
  '현지 교통': '교통·차량',
  숙소: '숙박',
};
const CHECK_CATEGORY: Record<string, string> = {
  book: '투어·입장권',
  money: '급여',
  pack: '생활·마트',
  last: '기타',
  shop: '쇼핑·미용',
};
function SectionIcon({ category }: { category: string }) {
  const meta = categoryMeta(category);
  return (
    <span
      className="tp-sec-ico"
      aria-hidden="true"
      style={{ color: meta.color, background: `${meta.color}1f` }}
    >
      <CategoryIcon name={category} />
    </span>
  );
}

/** 탭마다 고를 수 있는 종류 — v1.17.2 부터 `경비` 탭 하나에서 항공편 · 렌트카 · 현지 교통 · 숙소를 모두 추가한다 */
const ADD_KINDS: Record<AddTabKey, { key: AddKind; label: string; emoji: string }[]> = {
  plan: [{ key: 'schedule', label: '일정', emoji: '📅' }],
  budget: [
    { key: 'flight', label: '항공편', emoji: '✈️' },
    { key: 'car', label: '렌트카', emoji: '🚘' },
    { key: 'transit', label: '현지 교통', emoji: '🚆' },
    { key: 'stay', label: '숙소', emoji: '🏝️' },
  ],
};

/** 종류별 입력값 — 예시 카드에 보이는 값을 그대로 받는다.
    v1.17.0 부터 일정처럼 교통도 `날짜 · 시간` 을 한 줄 2열로 받고, 메모의 `(선택)` 꼬리표는 띄지 않는다. */
const ADD_FIELDS: Record<AddKind, AddField[]> = {
  schedule: [
    /* 일차는 그 일차 화면에서 + 를 누르므로 고르지 않고 보여 주기만 한다 */
    { key: 'day', label: '일차', fixed: true },
    { key: 'dayTitle', label: '일차 제목' },
    { key: 'title', label: '일정 내용' },
    { key: 'time', label: '시작 시간', clock: true, row: 'time' },
    { key: 'endTime', label: '종료 시간', clock: true, row: 'time' },
    { key: 'tag', label: '태그', tags: true },
    { key: 'memo', label: '메모' },
  ],
  flight: [],
  car: [],
  /* v1.18.0 — 현지 교통은 노선을 받지 않고, 수단을 택시 · 기차 · 지하철 태그로 고른다 */
  transit: [
    {
      key: 'mode',
      label: '수단',
      choices: TRANSIT_MODES.map((mode) => ({ value: mode, label: mode })),
    },
    { key: 'fare', label: '금액', money: true },
    { key: 'memo', label: '메모' },
  ],
  stay: [
    { key: 'name', label: '숙소명' },
    /* v1.17.2 — `숙박 시작일` + `숙박일`, `체크인 시간` + `체크아웃 시간` 을 각각 한 줄 2열로 */
    {
      key: 'startDate',
      label: '숙박 시작일',
      date: true,
      row: 'stayDate',
    },
    { key: 'nights', label: '숙박일', numeric: true, row: 'stayDate' },
    { key: 'checkIn', label: '체크인 시간', clock: true, row: 'stayTime' },
    { key: 'checkOut', label: '체크아웃 시간', clock: true, row: 'stayTime' },
    { key: 'price', label: '금액', money: true },
    { key: 'area', label: '주소' },
    { key: 'memo', label: '메모' },
  ],
  food: [
    /* v1.17.2 — 날짜는 여행 기간 안에서만 고른다 */
    { key: 'date', label: '날짜', date: true },
    /* v1.18.2 — `식당` 라벨을 `내역명` 으로 (카페·교통·쇼핑도 적을 수 있게) */
    { key: 'name', label: '내역명' },
    { key: 'category', label: '카테고리', chips: FOOD_CATEGORIES.map((name) => ({ value: name, label: name })) },
    {
      key: 'person',
      label: '결제자',
      options: [
        { value: '승현', label: '승현' },
        { value: '세린', label: '세린' },
        { value: '공용', label: '공용' },
      ],
    },
    { key: 'amount', label: '금액', money: true },
    { key: 'memo', label: '메모' },
  ],
  /* 경비는 모두 공용으로 표시하므로 결제자 칸이 없다 (v2.0.5) */
  cost: [
    { key: 'amount', label: '금액', money: true },
    { key: 'title', label: '항목' },
    {
      key: 'category',
      label: '카테고리',
      options: EXPENSE_CATEGORIES.map((c) => ({ value: c.name, label: c.name })),
    },
    { key: 'date', label: '날짜', date: true },
    { key: 'memo', label: '메모' },
  ],
};

/**
 * 항공편 한 블록(가는 편 · 오는 편 · 편도)의 칸 — prefix 로 값 키를 가른다.
 * 출발·도착은 v1.17.2 부터 `날짜` + `시간` 두 칸 대신 `datetime-local` 한 칸(`*DepartAt` · `*ArriveAt`)이다.
 */
function flightLegFields(prefix: 'out' | 'in'): AddField[] {
  return [
    { key: `${prefix}Carrier`, label: '항공사' },
    { key: `${prefix}Route`, label: '출발 · 도착 구간' },
    {
      key: `${prefix}DepartAt`,
      label: '출발 일시',
      datetime: true,
      row: 'legTime',
    },
    {
      key: `${prefix}ArriveAt`,
      label: '도착 일시',
      datetime: true,
      row: 'legTime',
    },
    { key: `${prefix}Memo`, label: '메모' },
  ];
}

/**
 * 항공편 칸 — `왕복` 은 가는 편/오는 편 두 블록, `편도` 는 한 블록.
 * 편도는 그 한 편이 가는 편인지 오는 편인지 고르는 메뉴를 함께 둔다 (v1.18.4).
 * 금액은 v1.17.2 부터 편마다 두지 않고 맨 아래 `금액` 한 칸(왕복이면 총액)만 받는다.
 */
function flightFields(values: Record<string, string>): AddField[] {
  const round = (values.flightType ?? 'round') === 'round';
  const head: AddField = {
    key: 'flightType',
    label: '구분',
    choices: [
      { value: 'round', label: '왕복' },
      { value: 'oneway', label: '편도' },
    ],
  };
  const amount: AddField = { key: 'amount', label: '금액', money: true };
  if (!round) {
    /* 편도 — 가는 편/오는 편 중 하나를 고르고, 그 한 편만 받는다 */
    return [
      head,
      {
        key: 'onewayDir',
        label: '편 선택',
        choices: [
          { value: 'out', label: '가는 편' },
          { value: 'in', label: '오는 편' },
        ],
      },
      { key: 'outCarrier', label: '항공사' },
      { key: 'outRoute', label: '출발 · 도착 구간' },
      { key: 'outDepartAt', label: '출발 일시', datetime: true, row: 'legTime' },
      { key: 'outArriveAt', label: '도착 일시', datetime: true, row: 'legTime' },
      amount,
      { key: 'outMemo', label: '메모' },
    ];
  }
  return [
    head,
    { key: 'outHead', label: '가는 편', section: true },
    ...flightLegFields('out'),
    { key: 'inHead', label: '오는 편', section: true },
    ...flightLegFields('in'),
    amount,
  ];
}

/** 렌트카 칸 — `같은 곳 반납` 은 지점 1칸, `다른 곳 반납` 은 픽업/반납 지점 2칸.
    픽업 · 반납 시각은 v1.17.2 부터 `datetime-local` 한 칸(`pickupAt` · `returnAt`)이다. */
function carFields(values: Record<string, string>): AddField[] {
  const same = (values.returnMode ?? 'same') === 'same';
  const placeFields: AddField[] = same
    ? [{ key: 'pickupPlace', label: '픽업 · 반납 지점' }]
    : [
        { key: 'pickupPlace', label: '픽업 지점', row: 'carPlace' },
        { key: 'returnPlace', label: '반납 지점', row: 'carPlace' },
      ];
  return [
    { key: 'company', label: '업체' },
    { key: 'model', label: '차종' },
    { key: 'pickupAt', label: '픽업 일시', datetime: true, row: 'carStop' },
    { key: 'returnAt', label: '반납 일시', datetime: true, row: 'carStop' },
    {
      key: 'returnMode',
      label: '구분',
      choices: [
        { value: 'same', label: '왕복' },
        { value: 'diff', label: '편도' },
      ],
    },
    ...placeFields,
    { key: 'amount', label: '금액', money: true },
    { key: 'memo', label: '메모' },
  ];
}

/** 종류별 칸 — 항공편·렌트카는 고른 칩(왕복/편도, 반납 방식)에 따라 칸이 바뀐다 */
function addFieldsFor(kind: AddKind, values: Record<string, string>): AddField[] {
  if (kind === 'flight') return flightFields(values);
  if (kind === 'car') return carFields(values);
  return ADD_FIELDS[kind];
}

/** 저장에 꼭 필요한 칸들 — 항공편 왕복은 가는 편 · 오는 편 구간 둘 다 (v1.17.2) */
function requiredKeys(kind: AddKind, values: Record<string, string>): string[] {
  if (kind === 'flight') {
    const round = (values.flightType ?? 'round') === 'round';
    return round ? ['outRoute', 'inRoute'] : ['outRoute'];
  }
  const required = ADD_REQUIRED[kind];
  return required ? [required] : [];
}

/** 비어 있는 필수 칸들의 라벨 — 없으면 빈 배열 */
function missingRequiredLabels(kind: AddKind, values: Record<string, string>): string[] {
  const fields = addFieldsFor(kind, values);
  return requiredKeys(kind, values)
    .filter((key) => !pick(values, key))
    .map((key) => fields.find((field) => field.key === key)?.label ?? '필수 항목');
}

/** 저장에 꼭 필요한 칸이 비어 있으면 그 라벨을 돌려준다 (v1.17.2 — 누락된 것 모두) */
function missingRequiredLabel(kind: AddKind, values: Record<string, string>): string | null {
  const labels = missingRequiredLabels(kind, values);
  return labels.length > 0 ? labels.join(' · ') : null;
}

/** 저장에 꼭 필요한 칸 */
const ADD_REQUIRED: Record<AddKind, string> = {
  schedule: 'title',
  flight: 'outRoute',
  car: 'company',
  transit: 'mode',
  stay: 'name',
  food: 'name',
  cost: 'amount',
};

const ADD_HEADING: Record<AddKind, string> = {
  schedule: '일정 추가',
  flight: '항공편 추가',
  car: '렌트카 추가',
  transit: '현지 교통 추가',
  stay: '숙소 추가',
  food: '일비 추가',
  cost: '경비 추가',
};

const EXTRA_KEYS = {
  transport: 'rb_trip_transport_add',
  stay: 'rb_trip_stay_add',
  schedule: 'rb_trip_sched_add',
  cost: 'rb_trip_cost_add',
  food: 'rb_trip_food_add',
  /** 샘플 항공편·렌트카 고친 값(키 → 카드)과 숨긴 샘플 키 (v1.17.3) */
  transportEdit: 'rb_trip_transport_edit',
  transportHide: 'rb_trip_transport_hide',
  transportDeleted: 'rb_trip_transport_deleted',
  /** 샘플 숙소 고친 값(`stay-0` …)과 숨긴 샘플 키 (v1.17.3) */
  stayEdit: 'rb_trip_stay_edit',
  stayHide: 'rb_trip_stay_hide',
  stayDeleted: 'rb_trip_stay_deleted',
  /** 샘플 일비(노션 환전·충전) 고친 값과 숨긴 샘플 키 (v1.18.69) */
  foodEdit: 'rb_trip_food_edit',
  foodHide: 'rb_trip_food_hide',
} as const;

/** 함께 보는 사람은 여행마다 따로 — `rb_trip_mates_<여행 id>` */
const MATES_KEY_PREFIX = 'rb_trip_mates_';
/** v1.16.x 까지 여행 목록 전체가 같이 쓰던 키 — 처음 한 번만 옮겨 온다 */

function matesKeyOf(tripId: string): string {
  return `${MATES_KEY_PREFIX}${tripId}`;
}

/** 여행별 함께 보는 사람 — 가계부 멤버(ledger_members)와 완전히 별개 구조 (v1.18.41) */
export interface TripMate {
  id: string;
  tripId: string;
  email: string;
  displayName: string;
  role: 'owner' | 'editor' | 'viewer';
  invitedBy?: string;
  createdAt: string;
}

const MATES_V2_PREFIX = 'rb_trip_mates_v2_';

function readTripMates(tripId: string, myName: string, myEmail: string): TripMate[] {
  const owner: TripMate = {
    id: `${tripId}:owner`,
    tripId,
    email: myEmail,
    displayName: myName || '나',
    role: 'owner',
    createdAt: '',
  };
  const saved = readList<TripMate>(`${MATES_V2_PREFIX}${tripId}`).filter(
    (mate) => mate && mate.tripId === tripId && mate.displayName,
  );
  if (saved.length > 0) {
    return saved.some((mate) => mate.role === 'owner') ? saved : [owner, ...saved];
  }
  /* 예전 이름 목록에서 옮겨 오되, 기본값으로 박혀 있던 승현·세린 쌍은 연동으로 보지 않는다 */
  const legacy = readList<string>(matesKeyOf(tripId));
  const isLegacyDefault = legacy.length === 2 && legacy.includes('승현') && legacy.includes('세린');
  const migrated = (isLegacyDefault ? [] : legacy)
    .filter((name) => name && name !== owner.displayName && name !== myEmail)
    .map((name) => ({
      id: `${tripId}:${name}`,
      tripId,
      email: name.includes('@') ? name : '',
      displayName: name,
      role: 'editor' as const,
      createdAt: '',
    }));
  return [owner, ...migrated];
}

/** 경비 탭에 쓰는 한 줄 — 가계부 내역(.tx)과 같은 모양 */
interface TripCostEntry {
  id: string;
  title: string;
  memo?: string;
  /** 정산 내역 아래줄들 — 숙소는 숙박 시작일(박수) → 메모 순서 (v1.19.4) */
  detailLines?: string[];
  amount: number;
  /** 가계부와 같은 카테고리 이름 (EXPENSE_CATEGORIES) */
  category: string;
  person: string;
  /** 화면에 보이는 날짜 — 예: 06.07 */
  date: string;
  /** `+` 로 직접 적은 경비만 지울 수 있다 */
  extra?: boolean;
  /** 경비 · 일비에서 자동으로 넘어온 줄 — 원래 탭에서만 지운다 */
  source?: 'transport' | 'booking' | 'food';
  sourceId?: string;
}

function readList<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(guestKey(key));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/** `키 → 값` 객체로 저장한 것(샘플 고친 값) — 없거나 깨졌으면 빈 객체 (v1.17.3) */
function readMap<T>(key: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(guestKey(key));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function pick(values: Record<string, string>, key: string): string {
  return (values[key] ?? '').trim();
}

/** 비어 있지 않은 칸만 `라벨 / 줄` 로 */
function rowsOf(pairs: [string, string][]): { label: string; lines: string[] }[] {
  return pairs.filter(([, value]) => Boolean(value)).map(([label, value]) => ({ label, lines: [value] }));
}

function numberFrom(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

/** 금액 칸에 쓸 글자 — 숫자만 남겨 천 단위 콤마 (`1000000` · `1,000,000` → `1,000,000`) (v1.17.4) */
function moneyInput(text: string): string {
  const digits = String(text ?? '')
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '');
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return out;
}

function defaultValues(kind: AddKind, day: number, dayTitle = '', tripStart = '2025-01-01'): Record<string, string> {
  const values: Record<string, string> = {};
  addFieldsFor(kind, {}).forEach((field) => {
    if (field.options && field.options.length > 0) values[field.key] = field.options[0].value;
    if (field.choices && field.choices.length > 0) values[field.key] = field.choices[0].value;
    if (field.chips && field.chips.length > 0) values[field.key] = field.chips[0].value;
  });
  if (kind === 'schedule') {
    values.day = String(day);
    values.dayTitle = dayTitle;
    values.tag = '관광';
  }
  /* 항공편 편도 기본값 — 가는 편 (편도를 누르면 선택 메뉴가 이 값으로 열린다, v1.18.4) */
  if (kind === 'flight') values.onewayDir = 'out';
  /* 일비 날짜 기본값 — 여행 첫날 (v1.17.2) */
  if (kind === 'food') values.date = tripStart;
  return values;
}

/** 팝업의 칸을 줄 단위로 — 같은 `row` 를 가진 칸(시작/종료 시간, 날짜/시간 등)은 한 줄 2열에 묶는다 */
function addFieldRows(kind: AddKind, values: Record<string, string>): AddField[][] {
  const rows: AddField[][] = [];
  addFieldsFor(kind, values).forEach((field) => {
    if (field.section || field.choices || field.chips) {
      rows.push([field]);
      return;
    }
    const last = rows[rows.length - 1];
    if (field.row && last && last[0].row === field.row) {
      last.push(field);
      return;
    }
    rows.push([field]);
  });
  return rows;
}

/** 같은 팝업에서 고를 수 있는 종류들 (일정·경비처럼 한 종류뿐이면 칩을 그리지 않는다) */
function addKindTabs(kind: AddKind): { key: AddKind; label: string; emoji: string }[] {
  const groups = Object.values(ADD_KINDS);
  return groups.find((list) => list.some((item) => item.key === kind)) ?? [];
}

function saveList(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(guestKey(key), JSON.stringify(value));
  } catch {
    /* 저장 공간이 막힌 브라우저는 이번 화면에서만 유지 */
  }
}

/** 교통 팝업 입력 → 예시 카드와 같은 모양 (날짜 · 시간은 한 칸씩 받아 `06.05(목) 12:20` 로 합친다) */
function buildTransportCard(kind: 'flight' | 'car' | 'transit', values: Record<string, string>, id: string): TripExtraCard {
  if (kind === 'car') {
    /* v1.17.1 — 반납 방식(returnMode): 같은 곳이면 픽업 지점을 반납 지점으로도 쓴다 */
    const same = (values.returnMode ?? 'same') === 'same';
    const pickupAt = formatWhen(pick(values, 'pickupAt'));
    const returnAt = formatWhen(pick(values, 'returnAt'));
    const pickupPlace = pick(values, 'pickupPlace');
    const returnPlace = same ? pickupPlace : pick(values, 'returnPlace');
    const pickup = [pickupAt, pickupPlace].filter(Boolean).join(' · ');
    const back = [returnAt, returnPlace].filter(Boolean).join(' · ');
    return {
      id,
      key: id,
      emoji: '🚘',
      title: pick(values, 'company'),
      state: '직접 추가',
      amount: numberFrom(pick(values, 'amount')),
      costCategory: '교통·차량',
      person: '공용',
      when: pickupAt || undefined,
      returnMode: same ? 'same' : 'diff',
      rows: rowsOf([
        ['차종', pick(values, 'model')],
        ['픽업', pickup],
        ['반납', back],
        ['메모', pick(values, 'memo')],
      ]),
      /* v1.18.3 — 입력값을 그대로 저장해 수정 팝업이 카드 글자를 다시 뜯지 않게 한다 */
      form: { ...values },
    };
  }
  if (kind === 'transit') {
    /* v1.18.0 — 현지 교통은 숙소처럼 수단 태그 · 금액 · 메모만 */
    const mode = pick(values, 'mode') || TRANSIT_MODES[0];
    return {
      id,
      key: id,
      emoji: '🚆',
      title: mode,
      state: '직접 추가',
      amount: numberFrom(pick(values, 'fare')),
      costCategory: '교통·차량',
      person: '공용',
      when: undefined,
      rows: pick(values, 'memo') ? [{ label: '메모', lines: pick(values, 'memo').split('\n').map((line) => line.trim()).filter(Boolean) }] : [],
      form: { ...values },
    };
  }
  /* v1.17.1 — 항공편 구분(flightType): 왕복은 가는 편 + 오는 편 두 블록, 편도는 한 블록.
     금액은 v1.17.2 부터 팝업의 `금액` 한 칸(왕복은 총액)을 그대로 쓰고, 카드에는 편별 블록(legs)으로 그린다. */
  const round = (values.flightType ?? 'round') === 'round';
  const amount = numberFrom(pick(values, 'amount'));
  const outDepartAt = pick(values, 'outDepartAt').replace('T', ' ');
  const outLeg: TripFlightLeg = {
    /* 편도는 고른 쪽(가는 편/오는 편) 이름으로 카드에 적는다 (v1.18.4) */
    dir: round || values.onewayDir !== 'in' ? '가는 편' : '오는 편',
    carrier: pick(values, 'outCarrier'),
    route: pick(values, 'outRoute'),
    departAt: outDepartAt,
    arriveAt: pick(values, 'outArriveAt').replace('T', ' '),
    memo: pick(values, 'outMemo'),
    amount: amount || undefined,
  };
  const legs: TripFlightLeg[] = round
    ? [
        outLeg,
        {
          dir: '오는 편',
          carrier: pick(values, 'inCarrier'),
          route: pick(values, 'inRoute') || reverseRoute(pick(values, 'outRoute')),
          departAt: pick(values, 'inDepartAt').replace('T', ' '),
          arriveAt: pick(values, 'inArriveAt').replace('T', ' '),
          memo: pick(values, 'inMemo'),
          amountNote: '(가는편 요금 포함)',
        },
      ]
    : [outLeg];
  return {
    id,
    key: id,
    emoji: '✈️',
    title: pick(values, 'outRoute'),
    state: '직접 추가',
    amount,
    costCategory: '항공·이동',
    person: '공용',
    when: outDepartAt ? formatWhen(outDepartAt) : undefined,
    flightType: round ? 'round' : 'oneway',
    legs,
    rows: [],
    form: { ...values },
  };
}

/** 숙소 팝업 입력 → 숙소 리스트 한 줄 */
/** 숙소 팝업 입력 → 숙소 한 줄 (v1.17.2 — 숙박일정 · 체크인/아웃 시간 · 주소) */
function buildStay(values: Record<string, string>, id: string): TripExtraStay {
  const nights = pick(values, 'nights').replace(/\D/g, '');
  return {
    id,
    name: pick(values, 'name'),
    area: pick(values, 'area'),
    nights: nights ? `${nights}박` : '',
    dates: stayRange(pick(values, 'startDate'), nights),
    checkIn: clockValue(firstClock(pick(values, 'checkIn'))),
    checkOut: clockValue(firstClock(pick(values, 'checkOut'))),
    memo: pick(values, 'memo') || undefined,
    price: numberFrom(pick(values, 'price')),
    form: { ...values, checkIn: firstClock(pick(values, 'checkIn')), checkOut: firstClock(pick(values, 'checkOut')) },
  };
}

/** 일비 팝업 입력 → 일비 내역 한 줄 (정산에 `일비 연동` 으로 남는다) */
function buildFood(values: Record<string, string>, id: string): TripExtraFood {
  return {
    id,
    date: formatDay(pick(values, 'date')) || '날짜 미정',
    name: pick(values, 'name'),
    category: pick(values, 'category') || '식비',
    person: pick(values, 'person') || '공용',
    amount: numberFrom(pick(values, 'amount')),
    memo: pick(values, 'memo') || undefined,
    form: { ...values },
  };
}

/** 경비 팝업 입력 → 가계부 내역 한 줄 */
function buildCost(values: Record<string, string>, id: string): TripCostEntry {
  return {
    id,
    title: pick(values, 'title') || '여행 경비',
    memo: pick(values, 'memo') || undefined,
    amount: numberFrom(pick(values, 'amount')),
    category: pick(values, 'category') || '기타',
    person: '공용',
    date: formatDay(pick(values, 'date')) || '날짜 미정',
    extra: true,
  };
}

function TravelPlanInner({ detailOpen, onDetailOpenChange, inviteSignal, leaveSignal, myName = '나', myEmail = '', onMatesChange, syncReady = false, trip, userTrips, onSelectTrip, onAddTrip, onUpdateTrip, onUpdateTripPhotos, onLeaveTrip, tab, onTabChange: setTab }: TravelPlanViewProps) {
  const { t } = useI18n();
  const sample = sampleTripOf(trip.id);
  const isItaly = trip.id === 'italy-2025';
  /** 여행별 저장 키 — 이탈리아는 예전 키 그대로, 새 여행은 여행 id 를 붙인다 */
  const k = (base: string) => (isItaly ? base : `${base}_${trip.id}`);
  const tripDays = sample && sample.days.length ? sample.days : buildTripDays(trip);
  const tripTransport = sample?.transport ?? [];
  const tripStays = sample?.stays ?? [];
  const tripChecks = sample?.checks ?? [];
  const tripCheckItems: TripCheckItem[] = tripChecks.flatMap((group) => group.items);
  const tripShops = sample?.shops ?? [];
  const checkGroups: TripCheckGroup[] = sample
    ? [...sample.checks.map((group) => ({ key: group.key, emoji: group.emoji, title: group.title })), { key: 'shop', emoji: '🛍️', title: '쇼핑' }]
    : [
        { key: 'book', emoji: '🎟️', title: '예약·티켓' },
        { key: 'money', emoji: '💱', title: '환전·통신' },
        { key: 'pack', emoji: '🧳', title: '준비물' },
        { key: 'last', emoji: '🏁', title: '출발 전 마무리' },
        { key: 'shop', emoji: '🛍️', title: '쇼핑' },
      ];
  /* DB 동기화 마지막 실패 — 여행 목록 상단 배너로 보여 준다 (v1.18.67) */
  const [syncError, setSyncError] = useState<TripSyncError | null>(() => getTripSyncError());
  useEffect(() => subscribeTripSyncError(setSyncError), []);
  const [tripForm, setTripForm] = useState<{ name: string; start: string; end: string; route: string; overview: string; country: string; countryQuery: string; editing?: boolean } | null>(null);
  const [countryListOpen, setCountryListOpen] = useState(false);
  /* 나라 목록 바깥을 누르면 목록만 닫힌다 (다른 누름은 그대로 실행된다) */
  useEffect(() => {
    if (!countryListOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.tp-country-field')) setCountryListOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [countryListOpen]);
  const [tripFormError, setTripFormError] = useState('');
  /** false = 여행 목록, true = 여행 상세 */
  const [tripOpenState, setTripOpenState] = useState(false);
  const tripOpen = detailOpen ?? tripOpenState;
  const setTripOpen = useCallback(
    (open: boolean) => {
      setTripOpenState(open);
      onDetailOpenChange?.(open);
    },
    [onDetailOpenChange],
  );
  /** App 없이 단독으로 띄웠을 때(미리보기 등)를 위한 자체 `목록으로` 단추 — 앱 안에서는 왼쪽 가장자리 스와이프로 돌아간다 */
  const ownBackButton = onDetailOpenChange === undefined;
  /** 정산 달력에서 고른 날(MM.DD) — 아래 내역이 그날 일비로 바뀐다 (v1.18.11) */
  const [settleDay, setSettleDay] = useState<string | null>(null);
  const [settleListTab, setSettleListTab] = useState<'expense' | 'food'>('expense');
  /** 일차 제목을 그 자리에서 고치는 중 — 일차 번호와 입력값 (v1.18.18) */
  const [dayTitleEdit, setDayTitleEdit] = useState<{ day: number; value: string } | null>(null);
  const [day, setDay] = useState(0);
  /** 목록별 항목 순서 — `경비` · `일비` · `체크` 에서 꾸 눌러 끌어 바꾼 순서 (v1.18.0) */
  const [orderMap, setOrderMap] = useState<Record<string, string[]>>(() => readMap<string[]>(k(ORDER_KEY)));
  const reorder = useReorder((listId, next) => setOrderMap((cur) => ({ ...cur, [listId]: next })));
  /** `+` 플로팅 버튼이 여는 추가 메뉴 시트 */
  /** 체크 항목 추가 팝업 — null 이면 닫힘 */
  const [checkForm, setCheckForm] = useState<{ group: string; label: string; note: string; newGroup: string } | null>(
    null,
  );
  const [checkError, setCheckError] = useState(false);
  /** `+` 로 직접 추가한 체크 항목 (localStorage 저장) */
  const [extraChecks, setExtraChecks] = useState<TripExtraCheck[]>(() => readExtraChecks(k(EXTRA_CHECK_KEY)));
  /** `+ 새 분류` 로 만든 체크 분류 (localStorage 저장) */
  const [extraGroups, setExtraGroups] = useState<TripCheckGroup[]>(() => readList(k(EXTRA_GROUP_KEY)));
  /** 접어 둔 체크 분류 — 헤더 오른쪽 화살표 단추로 접고 편다 (v1.17.2) */
  const [foldedGroups, setFoldedGroups] = useState<string[]>([]);
  /** 지운 기본 제공 체크 · 쇼핑 항목 (v1.18.0) */
  const [hiddenChecks, setHiddenChecks] = useState<string[]>(() => readList<string>(k(HIDDEN_CHECK_KEY)));
  const [hiddenShops, setHiddenShops] = useState<string[]>(() => readList<string>(k(HIDDEN_SHOP_KEY)));
  /** 사용자가 만든 분류 삭제 확인 — 헤더를 길게 누르면 열린다 (v1.18.0) */
  const [groupDelete, setGroupDelete] = useState<TripCheckGroup | null>(null);
  /** 길게 누르기 타이머 */
  const pressTimer = useRef<number | null>(null);
  const pressOrigin = useRef({ x: 0, y: 0 });
  /** `+` 팝업으로 추가한 교통 · 투어 · 숙소 · 일정 · 경비 (모두 localStorage 저장) */
  const [extraTransport, setExtraTransport] = useState<TripExtraCard[]>(() => readList(k(EXTRA_KEYS.transport)));
  const [extraStays, setExtraStays] = useState<TripExtraStay[]>(() => readList(k(EXTRA_KEYS.stay)));
  const [extraDays, setExtraDays] = useState<TripExtraDay[]>(() => readList(k(EXTRA_KEYS.schedule)));
  /** 샘플 일정을 고친 값(rb_trip_sched_edit)과 숨긴 샘플 일정(rb_trip_sched_hide) */
  const [schedEdits, setSchedEdits] = useState<TripScheduleEditMap>(() => readScheduleEdits(k(SCHED_EDIT_KEY)));
  const [hiddenSched, setHiddenSched] = useState<string[]>(() => readHiddenSchedule(k(SCHED_HIDE_KEY)));
  /** 일차 제목을 직접 고친 값(rb_trip_day_titles) — 없으면 샘플 제목을 쓴다 */
  const [dayTitles, setDayTitles] = useState<Record<string, string>>(() => readDayTitles(k(DAY_TITLE_KEY)));
  /** 일정 수정 팝업 — null 이면 닫힘 */
  const [editForm, setEditForm] = useState<TripScheduleEditForm | null>(null);
  const [editError, setEditError] = useState(false);
  const [editErrorMsg, setEditErrorMsg] = useState<string | null>(null);
  const [extraCosts, setExtraCosts] = useState<TripCostEntry[]>(() => readList(k(EXTRA_KEYS.cost)));
  const [extraFoods, setExtraFoods] = useState<TripExtraFood[]>(() => readList(k(EXTRA_KEYS.food)));
  /** 샘플 항공편·렌트카·숙소 고친 값과 숨긴 샘플 키 (v1.17.3) */
  const [transportEdits, setTransportEdits] = useState<Record<string, TripExtraCard>>(() =>
    readMap<TripExtraCard>(k(EXTRA_KEYS.transportEdit)),
  );
  const [stayEdits, setStayEdits] = useState<Record<string, TripExtraStay>>(() => readMap<TripExtraStay>(k(EXTRA_KEYS.stayEdit)));
  /* 경비 삭제는 즉시 최종 삭제 — 예전에 숨김으로 남은 것도 삭제된 것으로 본다 (v1.18.86) */
  const [deletedTransportSamples, setDeletedTransportSamples] = useState<string[]>(() => [
    ...new Set([...readList<string>(k(EXTRA_KEYS.transportDeleted)), ...readList<string>(k(EXTRA_KEYS.transportHide))]),
  ]);
  const [deletedStaySamples, setDeletedStaySamples] = useState<string[]>(() => [
    ...new Set([...readList<string>(k(EXTRA_KEYS.stayDeleted)), ...readList<string>(k(EXTRA_KEYS.stayHide))]),
  ]);
  const [foodEdits, setFoodEdits] = useState<Record<string, TripExtraFood>>(() =>
    readMap<TripExtraFood>(k(EXTRA_KEYS.foodEdit)),
  );
  const [hiddenFoodSamples, setHiddenFoodSamples] = useState<string[]>(() => readList<string>(k(EXTRA_KEYS.foodHide)));
  /** 함께 보는 사람 — 여행마다 따로, 가계부 멤버와 별개 (rb_trip_mates_v2_<tripId>) */
  const [mates, setMates] = useState<TripMate[]>(() => readTripMates(trip.id, myName, myEmail));
  const [inviteOpen, setInviteOpen] = useState(false);
  /* 머리 제목 옆 초대 아이콘(App) → 초대 창 열기 (v1.18.8).
     여행을 바꿔 화면이 새로 열릴 때 옛 신호로 팝업이 다시 뜨지 않게,
     처음 본 신호값은 무시하고 그 뒤에 바뀐 신호에만 연다. */
  const seenInviteSignal = useRef(inviteSignal ?? 0);
  useEffect(() => {
    if (!inviteSignal || inviteSignal === seenInviteSignal.current) return;
    seenInviteSignal.current = inviteSignal;
    setInviteOpen(true);
  }, [inviteSignal]);
  const [askLeaveTrip, setAskLeaveTrip] = useState(false);
  const seenLeaveSignal = useRef(leaveSignal ?? 0);
  useEffect(() => {
    if (!leaveSignal || leaveSignal === seenLeaveSignal.current) return;
    seenLeaveSignal.current = leaveSignal;
    setAskLeaveTrip(true);
  }, [leaveSignal]);
  /** 추가 팝업 — null 이면 닫힘. edit 가 있으면 수정 팝업(기존 입력 칸에 지금 값을 채워 연다, v1.17.3) */
  const [addForm, setAddForm] = useState<{
    kind: AddKind;
    values: Record<string, string>;
    edit?: { source: 'extra' | 'sample'; id: string };
  } | null>(null);
  const [addError, setAddError] = useState(false);
  /** 저장을 눌렀을 때 비어 있던 필수 칸 — 빨간 테두리(.is-invalid) (v1.17.2) */
  const [invalidKeys, setInvalidKeys] = useState<string[]>([]);
  /** 필수 누락이 아닌 오류 문구(여행 기간 밖 날짜 등) — 없으면 기본 문구 */
  const [addErrorMsg, setAddErrorMsg] = useState<string | null>(null);
  /** 추가 팝업의 스크롤 영역 — 종류를 바꿀 때마다 맨 위로 돌린다 */
  const sheetBodyRef = useRef<HTMLDivElement>(null);

  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    const saved = readMap<{ checked?: Record<string, boolean> }>(checkDoneKeyOf(trip.id)) as {
      checked?: Record<string, boolean>;
    };
    return saved.checked ?? Object.fromEntries(tripCheckItems.map((item) => [item.id, item.done]));
  });
  const [shopsDone, setShopsDone] = useState<Record<string, boolean>>(() => {
    const saved = readMap<{ shopsDone?: Record<string, boolean> }>(checkDoneKeyOf(trip.id)) as {
      shopsDone?: Record<string, boolean>;
    };
    return saved.shopsDone ?? {};
  });

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    },
    [],
  );

  /* 추가 메뉴 시트 · 체크 항목 팝업 · 항목 추가 팝업 · 일정 수정 팝업이 열려 있는 동안 뒤 화면 스크롤을 잠근다 */
  useEffect(() => {
    if (!checkForm && !addForm && !inviteOpen && !editForm) return;
    document.body.classList.add('is-locked');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setCheckForm(null);
      setAddForm(null);
      setInviteOpen(false);
      setEditForm(null);
      setEditError(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [checkForm, addForm, inviteOpen, editForm]);

  /* 직접 추가한 체크 항목은 기기에 남긴다 — 다음에 열어도 목록과 준비율이 그대로 */
  useEffect(() => {
    try {
      window.localStorage.setItem(guestKey(k(EXTRA_CHECK_KEY)), JSON.stringify(extraChecks));
    } catch {
      /* 저장 공간이 막힌 브라우저는 이번 화면에서만 유지 */
    }
  }, [extraChecks]);

  /* `+` 로 추가한 교통 · 투어 · 숙소 · 일정 · 경비도 기기에 남긴다 */
  useEffect(() => saveList(k(EXTRA_GROUP_KEY), extraGroups), [extraGroups]);
  useEffect(() => saveList(k(HIDDEN_CHECK_KEY), hiddenChecks), [hiddenChecks]);
  useEffect(() => saveList(k(HIDDEN_SHOP_KEY), hiddenShops), [hiddenShops]);
  useEffect(() => saveList(k(EXTRA_KEYS.transport), extraTransport), [extraTransport]);
  useEffect(() => saveList(k(EXTRA_KEYS.stay), extraStays), [extraStays]);
  useEffect(() => saveList(k(EXTRA_KEYS.schedule), extraDays), [extraDays]);
  useEffect(() => saveList(k(EXTRA_KEYS.cost), extraCosts), [extraCosts]);
  useEffect(() => saveList(k(EXTRA_KEYS.food), extraFoods), [extraFoods]);
  useEffect(() => saveList(k(EXTRA_KEYS.transportEdit), transportEdits), [transportEdits]);
  useEffect(() => saveList(k(EXTRA_KEYS.stayEdit), stayEdits), [stayEdits]);
  useEffect(() => saveList(k(EXTRA_KEYS.transportDeleted), deletedTransportSamples), [deletedTransportSamples]);
  useEffect(() => saveList(k(EXTRA_KEYS.stayDeleted), deletedStaySamples), [deletedStaySamples]);
  useEffect(() => saveList(k(EXTRA_KEYS.foodEdit), foodEdits), [foodEdits]);
  useEffect(() => saveList(k(EXTRA_KEYS.foodHide), hiddenFoodSamples), [hiddenFoodSamples]);
  useEffect(() => saveList(k(ORDER_KEY), orderMap), [orderMap]);
  useEffect(() => saveList(`${MATES_V2_PREFIX}${trip.id}`, mates), [mates, trip.id]);
  useEffect(() => onMatesChange?.(mates.map((mate) => mate.displayName)), [mates, onMatesChange]);
  useEffect(() => saveList(k(SCHED_EDIT_KEY), schedEdits), [schedEdits]);
  useEffect(() => saveList(k(SCHED_HIDE_KEY), hiddenSched), [hiddenSched]);
  useEffect(() => saveList(k(DAY_TITLE_KEY), dayTitles), [dayTitles]);
  useEffect(
    () => saveList(checkDoneKeyOf(trip.id), { checked, shopsDone }),
    [checked, shopsDone, trip.id],
  );

  /* DB 동기화 — 상태가 바뀌면 잠깐 모았다가 스냅샷을 올린다 (v1.18.62).
     진입 pull 이 끝나기 전(syncReady=false)과 처음 그릴 때는 올리지 않아
     서버 값을 낡은 로컬 값으로 덮지 않는다. 표가 없으면 조용히 실패한다. */
  const syncSnapshot: TripSnapshot = {
    mates,
    extraTransport,
    transportEdits,
    hiddenTransport: [],
    deletedTransport: deletedTransportSamples,
    extraStays,
    stayEdits,
    hiddenStays: [],
    deletedStays: deletedStaySamples,
    extraDays,
    schedEdits,
    hiddenSched,
    dayTitles,
    extraFoods,
    foodEdits,
    hiddenFoods: hiddenFoodSamples,
    extraCosts,
    extraChecks,
    extraGroups,
    hiddenChecks,
    hiddenShops,
    checked,
    shopsDone,
    orderMap,
  };
  const syncJson = JSON.stringify(syncSnapshot);
  const lastSyncJson = useRef<string | null>(null);
  useEffect(() => {
    if (!syncReady || !myEmail) return;
    if (lastSyncJson.current === null) {
      lastSyncJson.current = syncJson;
      return;
    }
    if (lastSyncJson.current === syncJson) return;
    const snapshot = JSON.parse(syncJson) as TripSnapshot;
    const timer = window.setTimeout(() => {
      lastSyncJson.current = syncJson;
      void pushTripSnapshot(trip, snapshot, myEmail, myName);
    }, 800);
    return () => window.clearTimeout(timer);
    // trip 객체 자체는 여행 수정 때 wrapper 가 따로 올린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncJson, syncReady, myEmail, myName, trip.id]);

  /** 그 일차의 지금 제목 — 직접 고친 값이 있으면 그것, 없으면 샘플 제목 */
  const dayTitleOf = (dayNo: number): string =>
    (dayTitles[String(dayNo)] ?? '').trim() || tripDays[dayNo - 1]?.title || '';

  /** 일차 제목 저장 — 비우거나 샘플 제목 그대로면 직접 고친 값을 지워 샘플 제목을 쓴다 */
  const saveDayTitle = (dayNo: number, title: string) => {
    const text = title.trim().slice(0, 50);
    const sample = tripDays[dayNo - 1]?.title ?? '';
    setDayTitles((cur) => {
      const next = { ...cur };
      if (text && text !== sample) next[String(dayNo)] = text;
      else delete next[String(dayNo)];
      return next;
    });
  };

  /** `0` 은 `전체` — 1일차부터 마지막 일차까지 이어서 보여 준다 (v1.17.2) */
  const dayInfo = tripDays[(day || 1) - 1] ?? tripDays[0];
  /** 일정 추가 팝업의 기본 일차 — 전체 보기에서는 1일차 */
  const activeDay = day === 0 ? 1 : dayInfo.day;

  /* 그 일차의 타임라인 — 샘플 일정(고친 값·숨김 반영) + 직접 추가한 일정 */
  const timelineEntriesOf = (dayNo: number): TripTimelineEntry[] => {
    const out: TripTimelineEntry[] = [];
    tripDays.forEach((d) => {
      d.items.forEach((orig, index) => {
        const key = `${d.day}-${index}`;
        if (hiddenSched.includes(key)) return;
        const edited = schedEdits[key];
        const item: TripScheduleValues = edited ?? {
          day: d.day,
          time: orig.time,
          endTime: orig.endTime,
          tag: orig.tag,
          title: orig.title,
          memo: orig.memo,
        };
        if ((item.day || d.day) !== dayNo) return;
        out.push({ kind: 'default', key, item });
      });
    });
    extraDays.forEach((extra) => {
      if (extra.day !== dayNo) return;
      out.push({ kind: 'extra', key: extra.id, item: extra });
    });
    return out;
  };

  const hiddenCountOf = (dayNo: number) =>
    (tripDays[dayNo - 1]?.items ?? []).filter((_, index) => hiddenSched.includes(`${dayNo}-${index}`)).length;

  /** 화면에 그릴 일차들 — `전체` 면 모든 일차 */
  const dayViews = (day === 0 ? tripDays : [dayInfo]).map((d) => ({
    day: d.day,
    dateText: d.dateText,
    title: dayTitleOf(d.day),
    entries: timelineEntriesOf(d.day),
    hidden: hiddenCountOf(d.day),
  }));

  /* 지운 기본 제공 항목은 준비율에서 빠진다 (v1.18.0) */
  const visibleShops = tripShops.filter((item) => !hiddenShops.includes(item.id));
  const extraShop = extraChecks.filter((item) => item.group === 'shop');
  const shopDoneCount =
    visibleShops.filter((item) => shopsDone[item.id]).length + extraShop.filter((item) => item.done).length;
  const shopTotal = visibleShops.length + extraShop.length;

  /* 샘플 일비(노션 환전·충전·슈퍼썸머 카드, 고친 값·숨김 반영) + 직접 추가한 일비 */
  const sampleFoods: TripExtraFood[] = sample
    ? sample.dailyItems.filter((item) => !hiddenFoodSamples.includes(item.id)).map(
        (item) =>
          foodEdits[item.id] ?? {
            id: item.id,
            date: item.date,
            name: item.name,
            category: item.category,
            person: item.person,
            amount: item.amount,
            memo: item.memo,
            form: {
              date: item.isoDate,
              name: item.name,
              category: item.category,
              person: item.person,
              amount: String(item.amount),
              memo: item.memo ?? '',
            },
          },
      )
    : [];
  const allFoods: TripExtraFood[] = [...sampleFoods, ...extraFoods];

  /* 정산 줄 목록 — 결제자별 지출·경비 내역·총 지출이 모두 이 줄들을 합친 값이라
     공용 합계가 아래 내역의 공용 배지 합과 어긋나지 않는다 (v1.19.105).
     경비 내역은 등록된 결제자와 상관없이 모두 공용으로 표시한다 (v2.0.5).
     경비 탭 카드와 짝지어지지 않은 샘플 경비 항목(투어·보험·통신 등)은 정산에
     넣지 않는다 — 원래 탭에 없어 고치거나 지울 수 없는 연동 안 된 데이터가
     정산에만 남기 때문이다 (v1.19.110).
     저장해 두지 않고 매번 만들어 내므로, 원래 탭에서 지우면 정산에서도 함께 사라진다. */
  const expenseSectionName = (kind: string) =>
    kind === 'flight' ? '항공편' : kind === 'car' ? '렌트카' : kind === 'transit' ? '현지 교통' : '숙소';
  /* 숙소 정산 줄 아래 정보 — 숙박 시작일(박수) → 메모 순서, 날짜 기간은 빼고 보여 준다 (v1.19.4) */
  const stayDetailLines = (stay: TripStayView): string[] => {
    const start = (stay.dates ?? '').split('~')[0]?.trim() ?? '';
    return [
      start ? `${stayDatesText(start, trip.start)}${stay.nights ? ` (${stay.nights})` : ''}` : '',
      stay.memo ?? '',
    ].filter(Boolean);
  };
  const settleEntries: TripCostEntry[] = (() => {
    /* 샘플 카드 한 장 → 정산 줄 한 줄. 경비는 모두 공용이라 결제자별로 나누지 않는다 */
    const cardEntries = (
      base: Omit<TripCostEntry, 'amount' | 'person'>,
      amount: number,
    ): TripCostEntry[] => [{ ...base, amount, person: '공용' }];
    const sampleTransportEntries = tripTransport.flatMap((card) => {
      const edited = transportEdits[card.key];
      const legsAmount = (card.legs ?? []).reduce((sum, leg) => sum + (leg.amount ?? 0), 0);
      const rowAmount = card.rows
        .filter((row) => row.label === '요금')
        .flatMap((row) => row.lines)
        .reduce((sum, line) => sum + [...line.matchAll(/([0-9][0-9,]*)원/g)].reduce((acc, m) => acc + Number(m[1].replace(/,/g, '')), 0), 0);
      const originalAmount = legsAmount || card.amount || rowAmount;
      const kind = transportKindOf(card);
      const entries = cardEntries(
        {
          id: `sample-t-${card.key}`,
          title: edited?.title ?? card.title,
          category: expenseSectionName(kind),
          date: edited?.when ?? '날짜 미정',
          source: 'transport' as const,
          sourceId: card.key,
        },
        edited?.amount || originalAmount,
      );
      return deletedTransportSamples.includes(card.key) ? [] : entries;
    });
    const sampleStayEntries = tripStays.flatMap((stay, index) => {
      const id = `stay-${index}`;
      const edited = stayEdits[id] ?? stay;
      const entries = cardEntries(
        {
          id: `sample-b-${id}`,
          title: `${edited.name} 숙소`,
          detailLines: stayDetailLines(edited),
          category: '숙소',
          date: edited.dates,
          source: 'booking' as const,
          sourceId: id,
        },
        edited.price,
      );
      return deletedStaySamples.includes(id) ? [] : entries;
    });
    /* 일비 탭에 적은 항목이 경비 쪽에도 같은 내용으로 남아 있으면(옛 동기화 잔재)
       경비 쪽 복사본은 빼서 일비 내역에만 보이게 한다. v1.19.106 에서는 분류·결제자까지
       같아야 복사본으로 봤는데, 복사본 쪽 분류·결제자가 다르게 남아 있으면 그대로
       중복으로 보여서 제목·금액만으로 판정한다 (v1.19.108) */
    const isFoodCopy = (id: string, title: string, amount: number) =>
      allFoods.some(
        (food) =>
          id === food.id ||
          id === `c-${food.id}` ||
          (title.trim().replace(/\s+/g, ' ') === food.name.trim().replace(/\s+/g, ' ') &&
            amount === food.amount),
      );
    /* 카드와 짝지어지지 않은 샘플 경비 항목은 정산 줄에 넣지 않는다 (v1.19.110).
       정산에서 직접 추가한 경비(extraCosts)는 정산 탭에서 지울 수 있어 그대로 둔다. */
    const ownCosts = extraCosts.filter((cost) => !isFoodCopy(cost.id, cost.title, cost.amount));
    return [
      ...sampleTransportEntries,
      ...sampleStayEntries,
      ...extraTransport.map((card) => ({
        id: `t-${card.id}`,
        title: card.title,
        memo: card.when,
        amount: card.amount ?? 0,
        category: expenseSectionName(transportKindOf(card)),
        person: '공용',
        date: card.when ?? '날짜 미정',
        source: 'transport' as const,
        sourceId: card.id,
      })),
      ...extraStays.map((stay) => ({
        id: `b-${stay.id}`,
        title: `${stay.name} 숙소`,
        detailLines: stayDetailLines(stay),
        amount: stay.price,
        category: '숙소',
        person: '공용',
        date: stay.dates,
        source: 'booking' as const,
        sourceId: stay.id,
      })),
      ...ownCosts.map((cost) => ({ ...cost, person: '공용' })),
      ...allFoods.map((food) => ({
        id: `f-${food.id}`,
        title: food.name,
        memo: food.memo,
        amount: food.amount,
        category: food.category ?? '식비',
        person: food.person,
        date: food.date,
        source: 'food' as const,
        sourceId: food.id,
      })),
    ].filter((entry) => entry.amount > 0);
  })();

  /** 일비 줄 — 기본은 날짜 내림차순(최신 내역이 위로). 꾸 눌러 바꾼 순서가 있으면 그 순서를 지키되,
      저장된 순서에 없는 새 내역은 자기 날짜 자리에 끼어든다 (v1.18.3) */
  const foodRows = orderFoods(allFoods, orderMap.food);
  const foodKeys = foodRows.map((food) => food.id);
  /** 체크 화면 분류 카드의 화면 순서 — 꾸 눌러 끌어 바꾼 순서(`rb_trip_order['check-groups']`)대로 (v1.18.3) */
  const checkGroupOrder = (() => {
    const visibleBuiltin = tripChecks.filter(
      (group) =>
        group.items.filter((item) => !hiddenChecks.includes(item.id)).length +
          extraChecks.filter((item) => item.group === group.key).length >
        0,
    ).map((group) => group.key);
    const visibleExtra = extraGroups
      .filter((group) => extraChecks.some((item) => item.group === group.key))
      .map((group) => group.key);
    return orderedBy([...visibleBuiltin, ...visibleExtra], orderMap['check-groups'], (key) => key);
  })();
  /** 쇼핑 리스트 줄 — 꾸 눌러 끌어 바꾼 순서대로 (v1.18.0) */
  const shopRows = orderedBy(
    [
      ...visibleShops.map((item) => ({ kind: 'sample' as const, item })),
      ...extraShop.map((item) => ({ kind: 'extra' as const, item })),
    ],
    orderMap['check-shop'],
    (row) => row.item.id,
  );
  const shopKeys = shopRows.map((row) => row.item.id);

  /* 정산 탭 — 가계부 메인과 같은 합계·비율·내역.
     경비 내역은 모두 공용으로 표시하고, 일비만 결제자별로 나눈다 (v2.0.5).
     일비 결제자에 두 이름이 함께 적힌 옛 항목(예: '승현, 세린')은 공용으로 본다. */
  const payerOf = (person: string) => {
    const name = person.trim();
    return !name || /[,·&/]/.test(name) ? '공용' : name;
  };
  const costEntries = settleEntries.map((entry) => ({
    ...entry,
    person: entry.source === 'food' ? payerOf(entry.person) : '공용',
  }));
  const costTotal = costEntries.reduce((sum, entry) => sum + entry.amount, 0);
  /* 결제자별 칸 순서 — 사람은 나온 순서대로, 공용은 맨 뒤 */
  const costPeople = [...new Set(costEntries.map((entry) => entry.person))].sort((a, b) =>
    a === '공용' ? 1 : b === '공용' ? -1 : 0,
  );
  const costByPerson: Record<string, number> = {};
  costEntries.forEach((entry) => {
    costByPerson[entry.person] = (costByPerson[entry.person] ?? 0) + entry.amount;
  });
  const costPerPerson = Math.round(costTotal / Math.max(1, costPeople.filter((name) => name !== '공용').length));

  /* 정산 달력 일자별 지출 — 경비(항공편·렌트카·현지 교통·숙소 연동)와 날짜 없는 샘플 경비는 빼고,
     일비 연동 + 정산에 직접 적은 내역만 날짜(MM.DD)별로 합친다 (v1.18.9) */
  const costByDay: Record<string, number> = {};
  costEntries.forEach((entry) => {
    if (entry.source === 'transport' || entry.source === 'booking') return;
    if (!entry.extra && entry.source !== 'food') return;
    if (!/^\d{2}\.\d{2}$/.test(entry.date)) return;
    costByDay[entry.date] = (costByDay[entry.date] ?? 0) + entry.amount;
  });
  /* 여행 기간이 걸친 달들 — 달력에는 여행이 걸친 주만 행으로 보여 준다 (v1.18.78) */
  const settleMonths: { year: number; month: number; lead: number; last: number; fromDay: number; toDay: number }[] = [];
  {
    const [sy, sm, sd] = trip.start.split('-').map(Number);
    const [ey, em, ed] = trip.end.split('-').map(Number);
    for (let y = sy, m = sm; y < ey || (y === ey && m <= em); m += 1) {
      if (m > 12) { y += 1; m = 1; }
      const last = new Date(y, m, 0).getDate();
      settleMonths.push({
        year: y,
        month: m,
        lead: new Date(y, m - 1, 1).getDay(),
        last,
        fromDay: y === sy && m === sm ? sd : 1,
        toDay: y === ey && m === em ? ed : last,
      });
    }
  }

  /* 정산 아래 내역 — 기본은 경비 지출 내역, 달력 날짜를 고르면 그날 일비 내역 (v1.18.11).
     경비 내역도 결제자별 지출과 같은 정산 줄에서 뽑아 합계가 서로 맞는다 (v1.19.105) */
  const expenseEntriesShown = costEntries.filter((entry) => entry.source !== 'food');
  const expenseTotal = expenseEntriesShown.reduce((sum, entry) => sum + entry.amount, 0);
  /* 경비 항목별 합계 + 경비 전체 합계 — 일비 지출내역 달력 위에 보여 준다 (v1.18.14).
     항공편·렌트카·현지 교통·숙소를 먼저, 나머지 분류는 금액 큰 순으로 */
  const expenseByCategory = [...expenseEntriesShown.reduce((map, entry) => {
    map.set(entry.category, (map.get(entry.category) ?? 0) + entry.amount);
    return map;
  }, new Map<string, number>()).entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => {
      const order = ['항공편', '렌트카', '현지 교통', '숙소'];
      const ai = order.indexOf(a.name);
      const bi = order.indexOf(b.name);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? order.length : ai) - (bi === -1 ? order.length : bi);
      return b.amount - a.amount;
    });
  /* 일비 지출 내역은 일비 탭에서 작성한 항목만 */
  const foodEntries = costEntries.filter((entry) => entry.source === 'food');
  const settleDayEntries =
    settleListTab === 'food'
      ? settleDay
        ? foodEntries.filter((entry) => entry.date === settleDay)
        : foodEntries
      : expenseEntriesShown;

  const toggleCheckGroupFold = (key: string) =>
    setFoldedGroups((cur) => (cur.includes(key) ? cur.filter((item) => item !== key) : [...cur, key]));

  /** 분류 헤더 오른쪽 접기/펼치기 단추 — 숫자 바로 옆 (v1.17.2) */
  const foldButtonNode = (key: string, title: string) => {
    const folded = foldedGroups.includes(key);
    return (
      <button
        className={`tp-acc-fold${folded ? ' is-folded' : ''}`}
        type="button"
        aria-expanded={!folded}
        aria-label={`${title} ${folded ? '펼치기' : '접기'}`}
        onClick={() => toggleCheckGroupFold(key)}
      >
        <IconChevron className="tp-fold-chev" />
      </button>
    );
  };

  const toggleCheck = (id: string) => setChecked((cur) => ({ ...cur, [id]: !cur[id] }));
  const toggleShop = (id: string) => setShopsDone((cur) => ({ ...cur, [id]: !cur[id] }));
  const toggleExtra = (id: string) =>
    setExtraChecks((cur) => cur.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
  const removeExtra = (id: string) => {
    const target = extraChecks.find((item) => item.id === id);
    setExtraChecks((cur) => cur.filter((item) => item.id !== id));
    if (target) notify(`「${target.label}」 항목을 지웠어요`);
  };

  /** 기본 제공 체크 · 쇼핑 항목 지우기 — 키만 숨기고 아래 `되살리기` 로 되돌린다 (v1.18.0) */
  const hideCheckItem = (item: { id: string; label: string }) => {
    setHiddenChecks((cur) => (cur.includes(item.id) ? cur : [...cur, item.id]));
    notify(`「${item.label}」 항목을 지웠어요`);
  };
  const hideShopItem = (item: { id: string; label: string }) => {
    setHiddenShops((cur) => (cur.includes(item.id) ? cur : [...cur, item.id]));
    notify(`「${item.label}」 항목을 지웠어요`);
  };

  /** 분류 헤더를 길게 누르면(0.6초) 사용자가 만든 분류만 삭제 확인 창을 연다 (v1.18.0) */
  const endGroupPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };
  const startGroupPress = (
    group: TripCheckGroup,
    event?: { target: EventTarget | null; clientX?: number; clientY?: number },
  ) => {
    if (!extraGroups.some((item) => item.key === group.key)) return;
    /* 접기 단추처럼 머리 안의 단추를 누른 것은 분류 삭제 롱프레스로 보지 않는다 */
    const target = event?.target as HTMLElement | null;
    if (target?.closest?.('button')) return;
    pressOrigin.current = { x: event?.clientX ?? 0, y: event?.clientY ?? 0 };
    endGroupPress();
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      setGroupDelete(group);
    }, 600);
  };
  const confirmGroupDelete = () => {
    if (!groupDelete) return;
    const target = groupDelete;
    setExtraGroups((cur) => cur.filter((item) => item.key !== target.key));
    setExtraChecks((cur) => cur.filter((item) => item.group !== target.key));
    setFoldedGroups((cur) => cur.filter((key) => key !== target.key));
    setGroupDelete(null);
    notify(`「${target.title}」 분류를 지웠어요`);
  };

  /** 체크 항목 팝업에서 `추가하기` */
  const saveExtraCheck = () => {
    if (!checkForm) return;
    const label = checkForm.label.trim();
    const makingGroup = checkForm.group === NEW_GROUP;
    const groupName = checkForm.newGroup.trim();
    if (!label || (makingGroup && !groupName)) {
      setCheckError(true);
      return;
    }
    const id = `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    /* `+ 새 분류` — 그 이름의 분류를 먼저 만들고 그 안에 항목을 넣는다 (v1.17.2) */
    let groupKey = checkForm.group;
    if (makingGroup) {
      const found = [...checkGroups, ...extraGroups].find((group) => group.title === groupName);
      groupKey = found ? found.key : `g-${Date.now().toString(36)}`;
      if (!found) setExtraGroups((cur) => [...cur, { key: groupKey, emoji: '📌', title: groupName }]);
    }
    setExtraChecks((cur) => [
      ...cur,
      { id, group: groupKey, label, note: checkForm.note.trim() || undefined, done: false },
    ]);
    setCheckForm(null);
    setCheckError(false);
    notify(makingGroup ? `「${groupName}」 분류에 「${label}」을(를) 추가했어요` : `「${label}」 항목을 추가했어요`);
  };

  /** 시트 안 스크롤을 맨 위로 — 종류를 바꿔도 칩과 프레임이 덜컹이지 않게 */
  const resetSheetScroll = () => {
    window.requestAnimationFrame(() => {
      const body = sheetBodyRef.current;
      if (body) body.scrollTop = 0;
    });
  };

  /** 항목 추가 팝업 열기 — 탭에 맞는 첫 종류로 */
  const openAdd = (kind: AddKind) => {
    setInvalidKeys([]);
    setCheckForm(null);
    setAddError(false);
    setAddForm({ kind, values: defaultValues(kind, activeDay, dayTitleOf(activeDay), trip.start) });
    resetSheetScroll();
  };

  /** 팝업의 종류 바꾸기 — 그 종류의 기본값으로 다시 */
  const changeAddKind = (kind: AddKind) => {
    setAddError(false);
    setInvalidKeys([]);
    setAddForm({ kind, values: defaultValues(kind, activeDay, dayTitleOf(activeDay), trip.start) });
    resetSheetScroll();
  };

  const setAddValue = (key: string, value: string) => {
    if (!addForm) return;
    const values = { ...addForm.values, [key]: value };
    setAddForm({ ...addForm, kind: addForm.kind, values });
    /* 값을 넣은 칸의 빨간 테두리만 풀고, 필수 칸이 다 차면 오류 문구도 지운다 */
    const missing = requiredKeys(addForm.kind, values).filter((item) => !pick(values, item));
    setInvalidKeys(missing);
    setAddErrorMsg(null);
    if (missing.length === 0 && addError) setAddError(false);
  };

  /** 항목 추가 팝업에서 `추가하기` — 종류에 맞는 자리에 넣고 그 탭으로 이동 */
  const saveAdd = () => {
    if (!addForm) return;
    const { kind, values } = addForm;
    /* 날짜 칸(min/max)이 여행 기간 밖이면 막는다 — 일비 날짜 · 숙박 시작일 · 일시 (v1.17.2 · v1.18.0) */
    const outOfRange = addFieldsFor(kind, values).find((field) => {
      const text = pick(values, field.key).slice(0, 10);
      if (!text || (!field.min && !field.max)) return false;
      const min = field.min?.slice(0, 10);
      const max = field.max?.slice(0, 10);
      return Boolean((min && text < min) || (max && text > max));
    });
    if (outOfRange) {
      setInvalidKeys([outOfRange.key]);
      setAddErrorMsg('여행 기간 내 날짜만 입력할 수 있어요');
      setAddError(true);
      return;
    }
    const clockError =
      kind === 'schedule'
        ? validateClockPair(pick(values, 'time'), pick(values, 'endTime'), 'time', 'endTime', '시작 시간', '종료 시간')
        : kind === 'stay'
          ? validateClockPair(pick(values, 'checkIn'), pick(values, 'checkOut'), 'checkIn', 'checkOut', '체크인 시간', '체크아웃 시간', true)
          : null;
    if (clockError) {
      setInvalidKeys([clockError.key]);
      setAddErrorMsg(clockError.message);
      setAddError(true);
      return;
    }
    const missing = requiredKeys(kind, values).filter((item) => !pick(values, item));
    if (missing.length > 0) {
      setInvalidKeys(missing);
      setAddErrorMsg(null);
      setAddError(true);
      return;
    }
    setAddErrorMsg(null);
    const edit = addForm.edit;
    /* 수정 팝업 — 직접 추가한 항목은 그 자리에서, 샘플은 고친 값을 덮어써서 바꿔 준다 (v1.17.3) */
    if (edit) {
      if (kind === 'flight' || kind === 'car' || kind === 'transit') {
        const card = buildTransportCard(kind, values, edit.id);
        if (edit.source === 'extra') setExtraTransport((cur) => cur.map((item) => (item.id === edit.id ? card : item)));
        else setTransportEdits((cur) => ({ ...cur, [edit.id]: card }));
        setTab('budget');
        notify('수정 완료');
      } else if (kind === 'stay') {
        const stay = buildStay(values, edit.id);
        if (edit.source === 'extra') setExtraStays((cur) => cur.map((item) => (item.id === edit.id ? stay : item)));
        else setStayEdits((cur) => ({ ...cur, [edit.id]: stay }));
        setTab('budget');
        notify('수정 완료');
      } else if (kind === 'food') {
        const food = buildFood(values, edit.id);
        if (edit.source === 'extra') setExtraFoods((cur) => cur.map((item) => (item.id === edit.id ? food : item)));
        else setFoodEdits((cur) => ({ ...cur, [edit.id]: food }));
        setTab('food');
        notify('수정 완료');
      }
      setAddForm(null);
      setAddError(false);
      return;
    }
    const id = `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    if (kind === 'flight' || kind === 'car' || kind === 'transit') {
      const card = buildTransportCard(kind, values, id);
      setExtraTransport((cur) => [...cur, card]);
      setTab('budget');
      notify(`「${card.title}」을(를) 교통에 추가했어요`);
    } else if (kind === 'stay') {
      const stay = buildStay(values, id);
      setExtraStays((cur) => [...cur, stay]);
      setTab('budget');
      notify(`「${stay.name}」 숙소를 추가했어요`);
    } else if (kind === 'food') {
      const food = buildFood(values, id);
      setExtraFoods((cur) => [...cur, food]);
      setTab('food');
      notify(`「${food.name}」 일비를 추가했어요 · 정산에도 함께 잡혀요`);
    } else if (kind === 'cost') {
      const entry = buildCost(values, id);
      setExtraCosts((cur) => [...cur, entry]);
      setTab('settle');
      notify(`「${entry.title}」 경비를 추가했어요`);
    } else {
      const dayNo = Number(pick(values, 'day')) || 1;
      const item: TripExtraDay = {
        id,
        day: dayNo,
        time: clockValue(pick(values, 'time')),
        endTime: clockValue(pick(values, 'endTime')),
        tag: (pick(values, 'tag') || '관광') as TripTag,
        title: pick(values, 'title'),
        memo: pick(values, 'memo') || undefined,
      };
      setExtraDays((cur) => [...cur, item]);
      saveDayTitle(dayNo, pick(values, 'dayTitle'));
      setDay(item.day);
      setTab('plan');
      notify(`「${item.title}」 일정을 ${item.day}일차에 추가했어요`);
    }
    setAddForm(null);
    setAddError(false);
  };

  const removeTransport = (id: string) => setExtraTransport((cur) => cur.filter((item) => item.id !== id));
  const removeStay = (id: string) => setExtraStays((cur) => cur.filter((item) => item.id !== id));
  const removeCost = (id: string) => setExtraCosts((cur) => cur.filter((item) => item.id !== id));
  const removeFood = (id: string) => setExtraFoods((cur) => cur.filter((item) => item.id !== id));

  /** 경비·일비 항목을 눌렀을 때 — 같은 입력 팝업에 지금 값을 채워 연다 (v1.17.3) */
  const openEditAdd = (kind: AddKind, values: Record<string, string>, edit: { source: 'extra' | 'sample'; id: string }) => {
    setInvalidKeys([]);
    setCheckForm(null);
    setAddError(false);
    setAddErrorMsg(null);
    setAddForm({ kind, values, edit });
    resetSheetScroll();
  };
  const openEditTransport = (card: TripMoveCard & { form?: Record<string, string> }, source: 'extra' | 'sample') =>
    openEditAdd(transportKindOf(card), transportFormValues(card, trip.start), { source, id: card.key });
  const openEditStay = (stay: TripStayView & { form?: Record<string, string> }, source: 'extra' | 'sample', id: string) =>
    openEditAdd('stay', stayFormValues(stay, trip.start), { source, id });
  const openEditFood = (food: TripExtraFood) =>
    openEditAdd('food', foodFormValues(food, trip.start), {
      source: sample?.dailyItems.some((item) => item.id === food.id) ? 'sample' : 'extra',
      id: food.id,
    });

  /** 수정 팝업 안 `삭제하기` — 직접 추가는 지우고(정산 연동도 함께 사라짐), 샘플은 숨긴다 (v1.17.3) */
  const deleteFromAdd = () => {
    if (!addForm?.edit) return;
    const { kind, edit } = addForm;
    if (edit.source === 'extra') {
      if (kind === 'stay') removeStay(edit.id);
      else if (kind === 'food') removeFood(edit.id);
      else removeTransport(edit.id);
      notify('항목을 지웠어요 · 정산 연동 내역도 함께 사라져요');
    } else if (kind === 'stay') {
      setDeletedStaySamples((cur) => (cur.includes(edit.id) ? cur : [...cur, edit.id]));
      notify('항목을 지웠어요 · 정산 연동 내역도 함께 사라져요');
    } else if (kind === 'food') {
      setHiddenFoodSamples((cur) => (cur.includes(edit.id) ? cur : [...cur, edit.id]));
      notify('항목을 지웠어요 · 정산 연동 내역도 함께 사라져요');
    } else {
      setDeletedTransportSamples((cur) => (cur.includes(edit.id) ? cur : [...cur, edit.id]));
      notify('항목을 지웠어요 · 정산 연동 내역도 함께 사라져요');
    }
    setAddForm(null);
    setAddError(false);
  };

  /** 일정 한 줄 누르면 — 수정 팝업에 지금 값을 채운다 */
  const openEditRow = (entry: TripTimelineEntry) => {
    setEditError(false);
    setEditForm({
      kind: entry.kind,
      key: entry.key,
      values: {
        day: String(entry.item.day || day),
        dayTitle: dayTitleOf(Number(entry.item.day || day)),
        time: entry.item.time ?? '',
        endTime: entry.item.endTime ?? '',
        tag: entry.item.tag,
        title: entry.item.title,
        memo: entry.item.memo ?? '',
      },
    });
  };

  const setEditValue = (key: keyof TripScheduleEditForm['values'], value: string) => {
    setEditForm((cur) => (cur ? { ...cur, values: { ...cur.values, [key]: value } } : cur));
    if (editError) setEditError(false);
  };

  /** 일정 수정 팝업에서 `저장하기` — 샘플은 덮어쓰기, 직접 추가는 그 자리 고치기 */
  const saveEdit = () => {
    if (!editForm) return;
    const values = editForm.values;
    const title = values.title.trim();
    if (!title) {
      setEditErrorMsg('일정 내용을 적어 주세요.');
      setEditError(true);
      return;
    }
    const clockError = validateClockPair(values.time, values.endTime, 'time', 'endTime', '시작 시간', '종료 시간');
    if (clockError) {
      setEditErrorMsg(clockError.message);
      setEditError(true);
      return;
    }
    const next: TripScheduleValues = {
      day: Number(values.day) || 1,
      time: clockValue(values.time),
      endTime: clockValue(values.endTime),
      tag: values.tag || '관광',
      title,
      memo: values.memo.trim() || undefined,
    };
    if (editForm.kind === 'extra') {
      setExtraDays((cur) => cur.map((item) => (item.id === editForm.key ? { ...item, ...next } : item)));
    } else {
      setSchedEdits((cur) => ({ ...cur, [editForm.key]: next }));
    }
    saveDayTitle(next.day, values.dayTitle);
    setDay(next.day);
    setEditForm(null);
    setEditError(false);
    notify('수정 완료');
  };

  /** 일정 수정 팝업에서 삭제 — 직접 추가는 지우고, 샘플은 숨김(되살릴 수 있음) */
  const deleteEdit = () => {
    if (!editForm) return;
    if (editForm.kind === 'extra') {
      const target = extraDays.find((item) => item.id === editForm.key);
      setExtraDays((cur) => cur.filter((item) => item.id !== editForm.key));
      if (target) notify(`「${target.title}」 일정을 지웠어요`);
    } else {
      setHiddenSched((cur) => (cur.includes(editForm.key) ? cur : [...cur, editForm.key]));
      notify('샘플 일정을 숨겼어요 · 아래에서 되살릴 수 있어요');
    }
    setEditForm(null);
    setEditError(false);
  };

  /** 그 일차에 숨긴 샘플 일정 되살리기 */
  const restoreHiddenDay = (dayNo: number = dayInfo.day) => {
    setHiddenSched((cur) => cur.filter((key) => !key.startsWith(`${dayNo}-`)));
    notify(`${dayNo}일차 샘플 일정을 되살렸어요`);
  };

  /** 함께 보는 사람 추가 — 이름은 가입 정보에서 온 값(InviteDialog), 없으면 이메일 앞부분 */
  const addMate = async (
    address: string,
    displayName: string,
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    if (mates.some((mate) => mate.email.toLowerCase() === address.toLowerCase())) {
      return '이미 함께 보는 사람이에요.';
    }
    setMates((cur) => [
      ...cur,
      {
        id: `${trip.id}:${address.toLowerCase()}`,
        tripId: trip.id,
        email: address,
        displayName: displayName || address.split('@')[0],
        role,
        invitedBy: myEmail || undefined,
        createdAt: new Date().toISOString(),
      },
    ]);
    notify(`${displayName || address} 님을 함께 보는 사람으로 더했어요`);
    return null;
  };

  const changeMateRole = async (
    member: { id: string },
    role: 'editor' | 'viewer',
  ): Promise<string | null> => {
    setMates((cur) => cur.map((mate) => (mate.id === member.id ? { ...mate, role } : mate)));
    return null;
  };

  const removeMate = async (member: { id: string }): Promise<string | null> => {
    const mate = mates.find((item) => item.id === member.id);
    setMates((cur) => cur.filter((item) => item.id !== member.id));
    if (mate) notify(`${mate.displayName} 님을 함께 보는 사람에서 뺐어요`);
    return null;
  };

  /* 이 여행에서 내 역할 — 주인장만 권한 바꾸기·내보내기 (가계부 초대 팝업과 같은 규칙) */
  const myMate = mates.find(
    (mate) => mate.email && mate.email.toLowerCase() === myEmail.trim().toLowerCase(),
  );
  const myTripRole =
    myMate?.role ??
    (!trip.ownerEmail || trip.ownerEmail.toLowerCase() === myEmail.trim().toLowerCase()
      ? 'owner'
      : null);

  const copyInvite = async () => {
    const text = `리치봉봉 여행계획 · ${trip.name} 함께 보기 — https://shcheon.github.io/couples_budget/`;
    try {
      await navigator.clipboard.writeText(text);
      notify('초대 링크를 복사했어요');
    } catch {
      notify('링크를 복사하지 못했어요. 주소창의 주소를 복사해 주세요.');
    }
  };

  const openTrip = () => {
    setTripOpen(true);
    setTab('plan');
    /* v1.18.0 — 일정 탭은 `전체` 일정으로 연다 */
    setDay(0);
    /* 목록에서 내린 스크롤 위치가 상세에 남지 않게 맨 위로 */
    window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  };

  const toastNode = toast ? (
    <p className="toast" role="status">
      {toast}
    </p>
  ) : null;

  const inviteNode = inviteOpen ? (
    <InviteDialog
      title="여행 함께 보기"
      contextName={trip.name}
      memberNoun="함께 보는 사람"
      description={`${trip.name}에 초대하거나, 지금 함께 보는 사람의 권한을 봐요. 이 여행에만 따로 저장되고 가계부 함께 쓰는 사람과는 연동되지 않아요.`}
      note="초대한 주소로 로그인하면 이 여행이 바로 보여요."
      members={mates.map((mate) => ({
        id: mate.id,
        email: mate.email,
        displayName: mate.displayName,
        role: mate.role,
      }))}
      myRole={myTripRole}
      myEmail={myEmail}
      onClose={() => setInviteOpen(false)}
      onInvite={addMate}
      onChangeRole={changeMateRole}
      onRemove={removeMate}
      footer={
        <button className="tp-sheet-link" type="button" onClick={copyInvite}>
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" className="tp-link-ico">
            <path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l3-3a3.54 3.54 0 1 0-5-5l-1.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M11.5 8.5a3.5 3.5 0 0 0-5 0l-3 3a3.54 3.54 0 1 0 5 5L10 15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
          초대 링크 복사
        </button>
      }
    />
  ) : null;

  /* `+` 플로팅 버튼 — 목록은 새 여행 안내, 상세는 그 탭의 항목 추가 팝업 */
  const fabNode = (
    <button
      className="tp-fab"
      type="button"
      aria-label={
        !tripOpen
          ? t('새 여행 추가')
          : tab === 'check'
            ? t('체크 항목 추가')
            : tab === 'budget'
              ? t('경비 항목 추가')
              : tab === 'food'
                ? t('일비 추가')
                : tab === 'settle'
                  ? t('정산 항목 추가')
                  : t('일정 추가')
      }
      aria-haspopup={tripOpen ? 'dialog' : undefined}
      aria-expanded={tripOpen ? Boolean(addForm) || Boolean(checkForm) : undefined}
      onClick={() => {
        if (!tripOpen) {
          const today = new Date().toISOString().slice(0, 10);
          setTripFormError('');
          setCountryListOpen(false);
          setTripForm({ name: '', start: today, end: today, route: '', overview: '', country: '', countryQuery: '' });
          return;
        }
        if (tab === 'check') {
          setCheckError(false);
          setCheckForm({ group: 'book', label: '', note: '', newGroup: '' });
          return;
        }
        if (tab === 'budget') {
          openAdd('flight');
          return;
        }
        if (tab === 'food') {
          openAdd('food');
          return;
        }
        if (tab === 'settle') {
          openAdd('cost');
          return;
        }
        openAdd('schedule');
      }}
    >
      <span aria-hidden="true">＋</span>
    </button>
  );

  /* 빈 탭 가이드 카드 — 추가된 값이 없으면 안내하고 오른쪽 아래 + 버튼으로 추가할 수 있음을 알린다 (v1.18.49) */
  const emptyGuide = (label: string, category: string) => (
    <div className="card tp-empty-card tp-guide-card" role="note" aria-label={t('{label} 추가 안내', { label: t(label) })}>
      <SectionIcon category={category} />
      <b>{t('추가된 {label}가 없어요', { label: t(label) })}</b>
      <p>{t('오른쪽 아래 + 버튼을 눌러 {label}를 추가해 보세요.', { label: t(label) })}</p>
    </div>
  );

  /* 추가 팝업의 한 칸 — 라벨 + 입력/선택/칩. 일차는 읽기 전용 배지, 태그는 칩, 시간은 숫자 네 자리 */
  const addFieldNode = (field: AddField) => {
    const value = addForm?.values[field.key] ?? '';
    const required = Boolean(addForm) && requiredKeys(addForm?.kind ?? 'schedule', addForm?.values ?? {}).includes(field.key);
    const invalid = addError && invalidKeys.includes(field.key);
    /** 라벨 — 필수 칸은 빨간 `*` 를 붙인다 (v1.17.2) */
    const labelNode = (
      <>
        {field.label}
        {required ? (
          <b className="tp-req" aria-hidden="true">
            *
          </b>
        ) : null}
      </>
    );
    if (field.section) {
      return (
        <h4 className="tp-flight-sec" key={field.key}>
          {field.label}
        </h4>
      );
    }
    if (field.chips) {
      /* 카테고리 칩 — 정산 탭과 같은 카테고리 아이콘을 붙여 고른다 (v1.18.2) */
      return (
        <div className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <div className="tp-form-group is-tight" role="group" aria-label={`${field.label} 선택`}>
            {field.chips.map((option) => {
              const on = value === option.value;
              return (
                <button
                  key={option.value}
                  className={`tp-form-chip has-ico${on ? ' is-on' : ''}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setAddValue(field.key, option.value);
                    resetSheetScroll();
                  }}
                >
                  <span className="tp-chip-ico" aria-hidden="true">
                    <CategoryIcon name={option.value} />
                  </span>
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    if (field.choices) {
      const ariaLabel = field.key === 'flightType' ? '항공편 구분 선택' : field.key === 'onewayDir' ? '편도 편 선택' : field.key === 'returnMode' ? '렌트카 구분 선택' : `${field.label} 선택`;
      return (
        <div className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <div className="tp-form-group is-tight" role="group" aria-label={ariaLabel}>
            {field.choices.map((option) => {
              const on = value === option.value;
              return (
                <button
                  key={option.value}
                  className={`tp-form-chip${on ? ' is-on' : ''}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setAddValue(field.key, option.value);
                    resetSheetScroll();
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    if (field.fixed) {
      /* 이 일차 화면에서 + 를 눌렀으니 어느 일차인지만 보여 준다 */
      const dayNo = Number(addForm?.values.day) || 1;
      const info = tripDays[dayNo - 1];
      return (
        <div className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <p className="tp-day-fixed">
            <b>{dayNo}일차</b>
            {info ? ` · ${info.dateText}` : null}
          </p>
        </div>
      );
    }
    if (field.tags) {
      return (
        <div className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <div className="tp-form-group is-tight" role="group" aria-label="태그 선택">
            {TRIP_TAGS.map((tag) => {
              const on = (addForm?.values.tag ?? '') === tag;
              return (
                <button
                  key={tag}
                  className={`tp-form-chip${on ? ' is-on' : ''}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAddValue('tag', tag)}
                >
                  <i className={`tp-tagdot is-${TAG_CLASS[tag]}`} aria-hidden="true" />
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    /* 날짜·일시는 브라우저 기본 데이트픽커 대신 가계부와 같은 달력(TripDateField)에서 고른다.
       여행 기간(min~max) 밖 날짜는 달력에서 눌리지 않는다 (v1.18.0) */
    if (field.datetime || field.date) {
      return (
        <div className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <TripDateField
            value={value}
            onChange={(next) => setAddValue(field.key, next)}
            min={field.min ?? (value && value.slice(0, 10) < trip.start ? value.slice(0, 10) : trip.start)}
            max={
              field.max ??
              (value && value.slice(0, 10) > addIsoDays(trip.end, 1) ? value.slice(0, 10) : addIsoDays(trip.end, 1))
            }
            time={Boolean(field.datetime)}
            invalid={invalid}
            ariaLabel={field.label}
          />
        </div>
      );
    }
    /* 메모 — 줄바꿈해서 500자까지, 글자수는 칸 아래에 (v1.18.0) */
    if (isMemoKey(field.key)) {
      return (
        <label className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <textarea
            className={`tp-input tp-textarea${invalid ? ' is-invalid' : ''}`}
            value={value}
            rows={3}
            maxLength={MEMO_MAX}
            onChange={(event) => setAddValue(field.key, event.target.value)}
          />
          <span className="tp-charcount">
            {value.length}/{MEMO_MAX}
          </span>
        </label>
      );
    }
    /* 숙박일 — 숫자만 받는 한 칸 */
    if (field.numeric) {
      return (
        <label className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <input
            className={`tp-input${invalid ? ' is-invalid' : ''}`}
            type="text"
            inputMode="numeric"
            value={value}
            maxLength={3}
            onChange={(event) => setAddValue(field.key, event.target.value.replace(/\D/g, ''))}
          />
        </label>
      );
    }
    /* 금액 — 숫자만 받아 천 단위 콤마를 새로 찍는다 (`1,234,000`) */
    if (field.money) {
      return (
        <label className="tp-field" key={field.key}>
          <span>{labelNode}</span>
          <input
            className={`tp-input${invalid ? ' is-invalid' : ''}`}
            type="text"
            inputMode="numeric"
            value={moneyInput(value)}
            maxLength={15}
            onChange={(event) => setAddValue(field.key, moneyInput(event.target.value))}
          />
        </label>
      );
    }
    const onChange = (next: string) => setAddValue(field.key, field.clock ? formatClock(next) : next);
    return (
      <label className="tp-field" key={field.key}>
        <span>{labelNode}</span>
        {field.options ? (
          <select
            className={`tp-input${invalid ? ' is-invalid' : ''}`}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            {(value && !field.options.some((option) => option.value === value)
              ? [...field.options, { value, label: value }]
              : field.options
            ).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            className={`tp-input${invalid ? ' is-invalid' : ''}`}
            type="text"
            inputMode={field.clock ? 'numeric' : undefined}
            value={value}
            maxLength={field.clock ? 5 : field.key === 'dayTitle' ? 50 : 60}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
      </label>
    );
  };

  /* 항목 추가 팝업 — 일정 · 교통 · 예약 · 경비가 같은 형식(종류 칩 + 칸)을 쓴다 */
  const addFormNode = addForm ? (
    <div className="sheet-wrap">
      <button
        className="backdrop"
        type="button"
        aria-label="닫기"
        onClick={() => {
          setAddForm(null);
          setAddError(false);
          setInvalidKeys([]);
        }}
      />
      {/* 종류(항공편·렌트카·현지 교통, 숙소·투어)를 바꾸는 팝업만 틀을 고정해 칩이 덜컹이지 않게 한다 */}
      <DragSheet
        className={`sheet tp-sheet${addKindTabs(addForm.kind).length > 1 ? ' tp-sheet-fixed' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tripAddTitle"
        onClose={() => {
          setAddForm(null);
          setAddError(false);
          setInvalidKeys([]);
        }}
      >
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="tripAddTitle">
            {addForm.edit ? ADD_HEADING[addForm.kind].replace(' 추가', ' 수정') : ADD_HEADING[addForm.kind]}
          </h3>
          <div className="tp-sheet-acts">
            {/* v1.18.0 — 수정 팝업은 우상단 휴지통으로 지운다 */}
            {addForm.edit ? (
              <button
                className="tp-sheet-del"
                type="button"
                aria-label={addForm.edit.source === 'sample' ? '이 샘플 항목 숨기기' : '이 항목 삭제하기'}
                title={addForm.edit.source === 'sample' ? '이 샘플 항목 숨기기' : '이 항목 삭제하기'}
                onClick={deleteFromAdd}
              >
                <IconTrash />
              </button>
            ) : null}
            <button
              className="tp-sheet-x"
              type="button"
              aria-label="닫기"
              title="닫기"
              onClick={() => {
                setAddForm(null);
                setAddError(false);
              }}
            >
              <IconClose />
            </button>
          </div>
        </div>
        <div className="sheet-body" ref={sheetBodyRef}>
          {addError ? (
            <p className="tp-form-err" role="alert">
              {addErrorMsg ??
                `${(addForm ? missingRequiredLabel(addForm.kind, addForm.values) : null) ?? '필수 항목'}을(를) 적어 주세요.`}
            </p>
          ) : null}
          {!addForm.edit && addKindTabs(addForm.kind).length > 1 ? (
            <div className="tp-form-group" role="group" aria-label="종류 선택">
              {addKindTabs(addForm.kind).map((kind) => (
                <button
                  key={kind.key}
                  className={`tp-form-chip has-ico${addForm.kind === kind.key ? ' is-on' : ''}`}
                  type="button"
                  aria-pressed={addForm.kind === kind.key}
                  onClick={() => changeAddKind(kind.key)}
                >
                  <span className="tp-chip-ico" aria-hidden="true">
                    <CategoryIcon name={SECTION_CATEGORY[kind.key] ?? '기타'} />
                  </span>
                  {kind.label}
                </button>
              ))}
            </div>
          ) : null}
          {addFieldRows(addForm.kind, addForm.values).map((row) =>
            row.length === 1 ? (
              addFieldNode(row[0])
            ) : (
              <div className="tp-field-row" key={`row-${row[0].key}`}>
                {row.map((field) => addFieldNode(field))}
              </div>
            ),
          )}
          <button className="tp-form-save" type="button" onClick={saveAdd}>
            {addForm.edit ? '수정하기' : '추가하기'}
          </button>
        </div>
      </DragSheet>
    </div>
  ) : null;

  const checkFormNode = checkForm ? (
    <div className="sheet-wrap">
      <button
        className="backdrop"
        type="button"
        aria-label="닫기"
        onClick={() => {
          setCheckForm(null);
          setCheckError(false);
        }}
      />
      <DragSheet className="sheet tp-sheet" role="dialog" aria-modal="true" aria-labelledby="tripCheckTitle" onClose={() => { setCheckForm(null); setCheckError(false); }}>
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="tripCheckTitle">체크 항목 추가</h3>
          <button
            className="tp-sheet-x"
            type="button"
            aria-label="닫기"
            title="닫기"
            onClick={() => {
              setCheckForm(null);
              setCheckError(false);
            }}
          >
            <IconClose />
          </button>
        </div>
        <div className="sheet-body">
          {checkError ? (
            <p className="tp-form-err" role="alert">
              {checkForm.group === NEW_GROUP && !checkForm.newGroup.trim()
                ? '새 분류 이름을 적어 주세요.'
                : '항목 이름을 적어 주세요.'}
            </p>
          ) : null}
          <div className="tp-form-group" role="group" aria-label="분류 선택">
            {[...checkGroups, ...extraGroups].map((group) => (
              <button
                key={group.key}
                className={`tp-form-chip has-ico${checkForm.group === group.key ? ' is-on' : ''}`}
                type="button"
                aria-pressed={checkForm.group === group.key}
                onClick={() => setCheckForm((cur) => (cur ? { ...cur, group: group.key } : cur))}
              >
                <span className="tp-chip-ico" aria-hidden="true">
                  <CategoryIcon name={CHECK_CATEGORY[group.key] ?? '기타'} />
                </span>
                {group.title}
              </button>
            ))}
            {/* v1.17.2 — 사용자가 새 분류를 만들 수 있다 */}
            <button
              className={`tp-form-chip tp-form-chip-new${checkForm.group === NEW_GROUP ? ' is-on' : ''}`}
              type="button"
              aria-pressed={checkForm.group === NEW_GROUP}
              onClick={() => setCheckForm((cur) => (cur ? { ...cur, group: NEW_GROUP } : cur))}
            >
              <span aria-hidden="true">＋</span> 새 분류
            </button>
          </div>
          {checkForm.group === NEW_GROUP ? (
            <label className="tp-field">
              <span>
                새 분류 이름
                <b className="tp-req" aria-hidden="true">
                  *
                </b>
              </span>
              <input
                className={`tp-input${checkError && !checkForm.newGroup.trim() ? ' is-invalid' : ''}`}
                type="text"
                value={checkForm.newGroup}
                maxLength={20}
                onChange={(event) => {
                  const value = event.target.value;
                  setCheckForm((cur) => (cur ? { ...cur, newGroup: value } : cur));
                  if (checkError && value.trim()) setCheckError(false);
                }}
              />
            </label>
          ) : null}
          <label className="tp-field">
            <span>
              항목
              <b className="tp-req" aria-hidden="true">
                *
              </b>
            </span>
            <input
              className={`tp-input${checkError && !checkForm.label.trim() ? ' is-invalid' : ''}`}
              type="text"
              value={checkForm.label}
              maxLength={60}
              onChange={(event) => {
                const value = event.target.value;
                setCheckForm((cur) => (cur ? { ...cur, label: value } : cur));
                if (checkError && value.trim()) setCheckError(false);
              }}
            />
          </label>
          <label className="tp-field">
            <span>메모 (선택)</span>
            <input
              className="tp-input"
              type="text"
              value={checkForm.note}
              maxLength={80}
              onChange={(event) => {
                const value = event.target.value;
                setCheckForm((cur) => (cur ? { ...cur, note: value } : cur));
              }}
            />
          </label>
          <button className="tp-form-save" type="button" onClick={saveExtraCheck}>
            추가하기
          </button>
        </div>
      </DragSheet>
    </div>
  ) : null;

  /* 일정 수정 팝업 — 일차 · 시작/종료 시간 · 태그 · 일정 내용 · 메모, 저장/삭제(샘플은 숨김) */
  const editFormNode = editForm ? (
    <div className="sheet-wrap">
      <button
        className="backdrop"
        type="button"
        aria-label="닫기"
        onClick={() => {
          setEditForm(null);
          setEditError(false);
        }}
      />
      <DragSheet className="sheet tp-sheet" role="dialog" aria-modal="true" aria-labelledby="tripEditTitle" onClose={() => { setEditForm(null); setEditError(false); }}>
        <div className="grip" />
        <div className="sheet-head">
          <h3 id="tripEditTitle">일정 수정</h3>
          <div className="tp-sheet-acts">
            {/* v1.18.0 — 일정 수정 팝업도 우상단 휴지통으로 지운다 */}
            <button
              className="tp-sheet-del"
              type="button"
              aria-label={editForm.kind === 'default' ? '이 일정 숨기기' : '이 일정 삭제하기'}
              title={editForm.kind === 'default' ? '이 일정 숨기기' : '이 일정 삭제하기'}
              onClick={deleteEdit}
            >
              <IconTrash />
            </button>
            <button
              className="tp-sheet-x"
              type="button"
              aria-label="닫기"
              title="닫기"
              onClick={() => {
                setEditForm(null);
                setEditError(false);
              }}
            >
              <IconClose />
            </button>
          </div>
        </div>
        <div className="sheet-body">
          {editError ? (
            <p className="tp-form-err" role="alert">
              {editErrorMsg ?? '일정 내용을 적어 주세요.'}
            </p>
          ) : null}
          <label className="tp-field">
            <span>일차</span>
            <select
              className="tp-input"
              value={editForm.values.day}
              onChange={(event) => {
                const nextDay = Number(event.target.value) || 1;
                setEditForm((cur) =>
                  cur
                    ? {
                        ...cur,
                        values: { ...cur.values, day: event.target.value, dayTitle: dayTitleOf(nextDay) },
                      }
                    : cur,
                );
                if (editError) setEditError(false);
              }}
            >
              {tripDays.map((d) => (
                <option key={d.day} value={String(d.day)}>
                  {d.day}일차 · {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="tp-field">
            <span>일차 제목</span>
            <input
              className="tp-input"
              type="text"
              value={editForm.values.dayTitle}
              maxLength={50}
              onChange={(event) => setEditValue('dayTitle', event.target.value)}
            />
          </label>
          <label className="tp-field">
            <span>
              일정 내용
              <b className="tp-req" aria-hidden="true">
                *
              </b>
            </span>
            <input
              className={`tp-input${editError && !editForm.values.title.trim() ? ' is-invalid' : ''}`}
              type="text"
              value={editForm.values.title}
              maxLength={80}
              onChange={(event) => setEditValue('title', event.target.value)}
            />
          </label>
          <div className="tp-field-row">
            <label className="tp-field">
              <span>시작 시간</span>
              <input
                className="tp-input"
                type="text"
                inputMode="numeric"
                value={editForm.values.time}
                maxLength={5}
                onChange={(event) => setEditValue('time', formatClock(event.target.value))}
              />
            </label>
            <label className="tp-field">
              <span>종료 시간</span>
              <input
                className="tp-input"
                type="text"
                inputMode="numeric"
                value={editForm.values.endTime}
                maxLength={5}
                onChange={(event) => setEditValue('endTime', formatClock(event.target.value))}
              />
            </label>
          </div>
          <div className="tp-field">
            <span>태그</span>
            <div className="tp-form-group is-tight" role="group" aria-label="태그 선택">
              {TRIP_TAGS.map((tag) => {
                const on = editForm.values.tag === tag;
                return (
                  <button
                    key={tag}
                    className={`tp-form-chip${on ? ' is-on' : ''}`}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setEditValue('tag', tag)}
                  >
                    <i className={`tp-tagdot is-${TAG_CLASS[tag]}`} aria-hidden="true" />
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="tp-field">
            <span>메모</span>
            <textarea
              className="tp-input tp-textarea"
              value={editForm.values.memo}
              rows={3}
              maxLength={MEMO_MAX}
              onChange={(event) => setEditValue('memo', event.target.value)}
            />
            <span className="tp-charcount">
              {editForm.values.memo.length}/{MEMO_MAX}
            </span>
          </label>
          <button className="tp-form-save" type="button" onClick={saveEdit}>
            저장하기
          </button>
        </div>
      </DragSheet>
    </div>
  ) : null;

  const tripFormNode = tripForm ? (
    <div className="sheet-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={() => setTripForm(null)} />
      <DragSheet className="sheet tp-sheet" role="dialog" aria-modal="true" aria-label={tripForm.editing ? t('전체일정 수정') : t('새 여행 추가')} onClose={() => setTripForm(null)}>
        <div className="grip" />
        <div className="sheet-head">
          <h3>{tripForm.editing ? t('전체일정 수정') : t('새 여행 추가')}</h3>
          <div className="tp-sheet-acts">
            <button className="tp-sheet-x" type="button" aria-label={t('닫기')} title={t('닫기')} onClick={() => setTripForm(null)}>
              <IconClose />
            </button>
          </div>
        </div>
        <div className="sheet-body">
          {tripFormError ? (
            <p className="tp-form-err" role="alert">{tripFormError}</p>
          ) : null}
          <label className="tp-field">
            <span>
              여행 제목<b className="tp-req" aria-hidden="true">*</b>
            </span>
            <input
              className="tp-input"
              value={tripForm.name}
              maxLength={40}
              placeholder="예: 제주도 여행"
              onChange={(event) => setTripForm({ ...tripForm, name: event.target.value })}
            />
          </label>
          <div className="tp-field tp-country-field">
            <span>나라</span>
            <div className="tp-country-box">
              {tripForm.country ? (
                <span className="tp-country-flag" aria-hidden="true">{countryFlag(tripForm.country)}</span>
              ) : null}
              <input
                className="tp-input tp-country-input"
                value={tripForm.countryQuery}
                maxLength={30}
                placeholder="나라 검색 (예: 일본)"
                aria-label="나라 검색"
                onFocus={() => setCountryListOpen(true)}
                onChange={(event) => {
                  setCountryListOpen(true);
                  setTripForm({ ...tripForm, countryQuery: event.target.value, country: event.target.value.trim() ? tripForm.country : '' });
                }}
              />
              {tripForm.country || tripForm.countryQuery ? (
                <button
                  className="tp-country-clear"
                  type="button"
                  aria-label="나라 지우기"
                  onClick={() => {
                    setTripForm({ ...tripForm, country: '', countryQuery: '' });
                    setCountryListOpen(true);
                  }}
                >
                  <IconClose />
                </button>
              ) : null}
            </div>
            {countryListOpen ? (
              <div className="tp-country-list" role="listbox" aria-label="나라 목록">
                {searchCountries(tripForm.countryQuery === countryName(tripForm.country) ? '' : tripForm.countryQuery).map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    role="option"
                    aria-selected={tripForm.country === option.code}
                    className={`tp-country-option${tripForm.country === option.code ? ' is-on' : ''}`}
                    onClick={() => {
                      setTripForm({ ...tripForm, country: option.code, countryQuery: option.name });
                      setCountryListOpen(false);
                    }}
                  >
                    <span className="tp-country-flag" aria-hidden="true">{option.flag}</span>
                    <span>{option.name}</span>
                    <small>{option.code}</small>
                  </button>
                ))}
                {searchCountries(tripForm.countryQuery).length === 0 ? (
                  <p className="tp-country-empty">찾는 나라가 없어요</p>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="tp-field-row">
            <div className="tp-field">
              <span>
                시작일<b className="tp-req" aria-hidden="true">*</b>
              </span>
              <TripDateField
                value={tripForm.start}
                onChange={(next) => setTripForm({ ...tripForm, start: next, end: tripForm.end < next ? next : tripForm.end })}
                min="2020-01-01"
                max="2040-12-31"
                ariaLabel="시작일"
              />
            </div>
            <div className="tp-field">
              <span>
                종료일<b className="tp-req" aria-hidden="true">*</b>
              </span>
              <TripDateField
                value={tripForm.end}
                onChange={(next) => setTripForm({ ...tripForm, end: next })}
                min={tripForm.start}
                max="2040-12-31"
                ariaLabel="종료일"
              />
            </div>
          </div>
          <label className="tp-field">
            <span>개요</span>
            <textarea
              className="tp-input tp-textarea"
              value={tripForm.overview}
              maxLength={500}
              rows={4}
              placeholder="여행 개요를 적어 주세요"
              onChange={(event) => setTripForm({ ...tripForm, overview: event.target.value.slice(0, 500) })}
            />
            <span className="tp-charcount">{tripForm.overview.length}/500</span>
          </label>
          <button
            className="tp-form-save"
            type="button"
            onClick={() => {
              const name = tripForm.name.trim();
              if (!name) { setTripFormError('여행 제목을 적어 주세요.'); return; }
              if (!tripForm.start || !tripForm.end || tripForm.end < tripForm.start) {
                setTripFormError('여행 날짜를 확인해 주세요.');
                return;
              }
              if (tripForm.countryQuery.trim() && tripForm.countryQuery.trim() !== countryName(tripForm.country)) {
                setTripFormError('나라는 목록에서 골라 주세요.');
                setCountryListOpen(true);
                return;
              }
              const { color: _oldColor, colorChosen: _oldColorChosen, ...tripWithoutColor } = trip as UserTrip & {
                color?: string;
                colorChosen?: boolean;
              };
              const saved: UserTrip = {
                ...tripWithoutColor,
                id: tripForm.editing ? trip.id : `trip-${Date.now().toString(36)}`,
                name,
                start: tripForm.start,
                end: tripForm.end,
                route: tripForm.editing ? trip.route : '',
                overview: tripForm.overview.trim().slice(0, 500),
                country: tripForm.country,
                dateText: undefined,
              };
              setTripForm(null);
              if (tripForm.editing) {
                onUpdateTrip(saved);
                notify('전체일정을 수정했어요');
              } else {
                onAddTrip(saved);
                openTrip();
              }
            }}
          >
            {tripForm.editing ? '수정하기' : '추가하기'}
          </button>
        </div>
      </DragSheet>
    </div>
  ) : null;

  /* ───────────── 화면 1 — 여행 목록 ───────────── */
  if (!tripOpen) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const allTrips: UserTrip[] = [...userTrips].sort((a, b) => b.start.localeCompare(a.start));
    const tripCard = (item: UserTrip, index: number) => (
      <TripFeedCard
        key={item.id}
        item={item}
        priority={index === 0}
        todayIso={todayIso}
        myEmail={myEmail}
        myName={myName}
        onOpen={() => {
          onSelectTrip(item);
          openTrip();
        }}
        onPhotosChange={(photos, remoteId) => onUpdateTripPhotos(item, photos, remoteId)}
        notify={notify}
      />
    );
    /* 사진 없는 여행이 이어지면 한 목록 카드에 줄로 묶는다 (v2.0.5) */
    const tripNodes: ReturnType<typeof tripCard>[] = [];
    let listRun: { item: UserTrip; index: number }[] = [];
    const flushListRun = () => {
      if (listRun.length === 0) return;
      const run = listRun;
      listRun = [];
      tripNodes.push(
        <div className="tp-trip-list" key={`list-${run[0].item.id}`}>
          {run.map(({ item, index }) => tripCard(item, index))}
        </div>,
      );
    };
    allTrips.forEach((item, index) => {
      if ((item.photos ?? []).filter(Boolean).length === 0) listRun.push({ item, index });
      else {
        flushListRun();
        tripNodes.push(tripCard(item, index));
      }
    });
    flushListRun();
    return (
      <div className="tp">
        {syncError ? (
          <div className="tp-sync-error" role="alert">
            <b>{t('여행 DB 동기화 실패')}</b>
            <span>
              {syncError.table} · {syncError.op}
              {syncError.code ? ` · ${syncError.code}` : ''}
            </span>
            <span>{syncError.message}</span>
            {syncError.details ? <span>{syncError.details}</span> : null}
            {syncError.hint ? <span>{syncError.hint}</span> : null}
          </div>
        ) : null}
        <section className="tp-list-sec" aria-label={t('여행 목록')}>
          {allTrips.length > 0 ? (
            tripNodes
          ) : (
            emptyGuide('여행', '항공·이동')
          )}
        </section>

        {fabNode}
        {tripFormNode}
        {inviteNode}
        {toastNode}
      </div>
    );
  }

  /* ───────────── 화면 2 — 여행 상세 ───────────── */
  return (
    <EdgeSwipeBack className="tp tp-detail" onBack={() => setTripOpen(false)}>
      {ownBackButton && tripOpen ? (
        <button
          className="tp-back tp-back-top"
          type="button"
          onClick={() => {
            setTripOpen(false);
            try {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } catch {
              window.scrollTo(0, 0);
            }
          }}
        >
          <span aria-hidden="true">←</span> {t('목록으로')}
        </button>
      ) : null}

      <ol className="tp-stepper" role="tablist" aria-label={t('여행 카테고리')}>
        {TABS.map((item) => {
          const on = tab === item.key;
          return (
            <li key={item.key} className={`tp-step-unit${on ? ' is-now' : ''}`}>
              {/* v1.17.2 — 탭마다 붙던 숫자 배지(1~6)를 없애고 라벨만, 칸 사이는 경계선으로 나눈다 */}
              <button
                className="tp-step-btn"
                role="tab"
                type="button"
                aria-selected={on}
                aria-current={on ? 'step' : undefined}
                onClick={() => setTab(item.key)}
              >
                <span className="tp-step-lb">{t(item.label)}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {tab === 'plan' ? (
        <div className="tp-panel" role="tabpanel" aria-label={t('일정')}>
          <section
            className="tp-hero is-editable"
            aria-label={t('전체 여행일정')}
            role="button"
            tabIndex={0}
            title={t('전체일정 수정')}
            onClick={() => {
              setTripFormError('');
              setCountryListOpen(false);
              setTripForm({ name: trip.name, start: trip.start, end: trip.end, route: trip.route, overview: trip.overview ?? '', country: trip.country ?? '', countryQuery: countryName(trip.country), editing: true });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setTripFormError('');
                setCountryListOpen(false);
                setTripForm({ name: trip.name, start: trip.start, end: trip.end, route: trip.route, overview: trip.overview ?? '', country: trip.country ?? '', countryQuery: countryName(trip.country), editing: true });
              }
            }}
          >
            <h2 className="tp-hero-name">
              {trip.country ? <span className="tp-country-flag" aria-label={countryName(trip.country)}>{countryFlag(trip.country)} </span> : null}
              {trip.name}
            </h2>
            <p className="tp-hero-meta">
              {tripDateText(trip).split(' · ')[0]}
              <span className="tp-nights-tag">{t('{n}박 {m}일', { n: tripNights(trip), m: tripNights(trip) + 1 })}</span>
            </p>
            {trip.overview ? <p className="tp-hero-overview">{trip.overview}</p> : null}
            {/* 코스안내 — 일차별로 한 줄씩 (v1.18.25) */}
            <div className="tp-course-lines" aria-label={t('일차별 코스')}>
              <button
                type="button"
                className={day === 0 ? 'is-on' : ''}
                onClick={(event) => { event.stopPropagation(); setDay(0); }}
              >
                <b>{t('전체')}</b>
                <span>{t('{n}일 일정', { n: tripDays.length })}</span>
              </button>
              {tripDays.map((d) => (
                <button
                  key={d.day}
                  type="button"
                  className={day === d.day ? 'is-on' : ''}
                  onClick={(event) => { event.stopPropagation(); setDay(d.day); }}
                >
                  <b>{t('{n}일차', { n: d.day })}</b>
                  <span>{dayTitleOf(d.day)}</span>
                </button>
              ))}
            </div>
          </section>
          {tripFormNode}
          {dayTitleEdit ? (
            <div className="sheet-wrap">
              <button className="backdrop" type="button" aria-label="닫기" onClick={() => setDayTitleEdit(null)} />
              <DragSheet className="sheet tp-sheet" role="dialog" aria-modal="true" aria-label={t('일정 제목 수정')} onClose={() => setDayTitleEdit(null)}>
                <div className="grip" />
                <div className="sheet-head">
                  <h3>{t('일정 제목 수정')}</h3>
                  <div className="tp-sheet-acts">
                    <button className="tp-sheet-x" type="button" aria-label="닫기" title="닫기" onClick={() => setDayTitleEdit(null)}>
                      <IconClose />
                    </button>
                  </div>
                </div>
                <div className="sheet-body">
                  <label className="tp-field">
                    <span>{t('{n}일차 제목', { n: dayTitleEdit.day })}</span>
                    <input
                      className="tp-input"
                      value={dayTitleEdit.value}
                      maxLength={50}
                      placeholder="예: 로마 도착"
                      onChange={(event) => setDayTitleEdit({ day: dayTitleEdit.day, value: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          saveDayTitle(dayTitleEdit.day, dayTitleEdit.value);
                          setDayTitleEdit(null);
                        }
                      }}
                    />
                  </label>
                  <button
                    className="tp-form-save"
                    type="button"
                    onClick={() => {
                      saveDayTitle(dayTitleEdit.day, dayTitleEdit.value);
                      setDayTitleEdit(null);
                    }}
                  >
                    {t('수정하기')}
                  </button>
                </div>
              </DragSheet>
            </div>
          ) : null}

          {dayViews.every((view) => view.entries.length === 0) ? emptyGuide('일정', '항공·이동') : null}
          {dayViews.map((view) => (
            <section className="card tp-card" key={view.day} aria-label={t('{n}일차 일정', { n: view.day })}>
              <div className="tp-card-head">
                <h3>
                  <button
                    type="button"
                    className="tp-day-head-btn"
                    aria-label={t('{n}일차 일정 제목 수정', { n: view.day })}
                    title={t('일정 제목 수정')}
                    onClick={() => setDayTitleEdit({ day: view.day, value: view.title })}
                  >
                    <SectionIcon category="항공·이동" /> {t('{n}일차', { n: view.day })}{' '}
                    <em>{view.dateText}</em>
                  </button>
                </h3>
              </div>
              <ol className="tp-timeline">
                {view.entries.map((entry) => (
                  <TripTimelineRow key={entry.key} item={entry.item} onEdit={() => openEditRow(entry)} />
                ))}
              </ol>
              {view.hidden > 0 ? (
                <button className="tp-tl-restore" type="button" onClick={() => restoreHiddenDay(view.day)}>
                  {t('숨긴 샘플 일정 {n}개 되살리기', { n: view.hidden })}
                </button>
              ) : null}
            </section>
          ))}
        </div>
      ) : null}

      {tab === 'budget' ? (
        <div className="tp-panel" role="tabpanel" aria-label={t('경비')}>
          {/* v1.17.2 — 경비 탭 = 항공편 · 렌트카 · 현지 교통 · 숙소 네 영역. v1.17.3 — 항목이 1건 이상 있는 영역만 보여 준다 */}
          {(() => {
            const transportSamples = tripTransport.filter((card) => !deletedTransportSamples.includes(card.key)).map(
              (card) => {
                const edited = transportEdits[card.key];
                /* DB 에 금액 0 으로 올라간 옛 렌트 카드도 샘플 금액을 보여 준다 (v1.18.84) */
                return edited ? { ...edited, amount: edited.amount || card.amount } : card;
              },
            );
            const sections = TRANSPORT_SECTIONS.map((section) => {
              const samples = transportSamples.filter((card) => transportKindOf(card) === section.kind);
              const extras = extraTransport.filter((card) => transportKindOf(card) === section.kind);
              /* v1.18.0 — 꾸 눌러 끌어 바꾼 순서(`rb_trip_order`)대로 샘플 · 직접 추가를 섮어서 보여 준다 */
              const rows = orderedBy(
                [
                  ...samples.map((card) => ({ card, source: 'sample' as const })),
                  ...extras.map((card) => ({ card, source: 'extra' as const })),
                ],
                orderMap[section.kind],
                (row) => row.card.key,
              );
              return { ...section, rows, keys: rows.map((row) => row.card.key) };
            }).filter((section) => section.rows.length > 0);
            const staySamples = tripStays.map((stay, index) => ({
              id: `stay-${index}`,
              stay: stayEdits[`stay-${index}`] ?? stay,
            })).filter((entry) => !deletedStaySamples.includes(entry.id));
            const stayRows = orderedBy(
              [
                ...staySamples.map((entry) => ({ id: entry.id, stay: entry.stay, source: 'sample' as const })),
                ...extraStays.map((stay) => ({ id: stay.id, stay, source: 'extra' as const })),
              ],
              orderMap.stay,
              (row) => row.id,
            );
            const stayKeys = stayRows.map((row) => row.id);
            const stayTotal = stayRows.length;
            /* v1.18.3 — 섹션 카드(항공편 · 렌트카 · 현지 교통 · 숙소)의 순서도 꾸 눌러 바꾼 순서(`rb_trip_order.sections`)대로 */
            const sectionKinds = [...sections.map((section) => section.kind), ...(stayTotal > 0 ? ['stay'] : [])];
            const orderedKinds = orderedBy(sectionKinds, orderMap.sections, (kind) => kind);
            const hasAny = sections.length > 0 || stayTotal > 0;
            return (
              <>
                {hasAny ? null : emptyGuide('경비', '항공·이동')}
                <div className="tp-sections" data-drag-list="sections">
                  {orderedKinds.map((kind) => {
                    const dragClass = reorder.rowClass(kind);
                    const dragProps = reorder.rowProps('sections', kind, orderedKinds);
                    if (kind === 'stay') {
                      return (
                        <section
                          className={`card tp-card${dragClass ? ` ${dragClass}` : ''}`}
                          key="stay"
                          aria-label="숙소"
                          {...dragProps}
                        >
                          <div className="tp-card-head">
                            <h3><SectionIcon category="숙박" /> 숙소</h3>
                          </div>
                          <ul className="tp-stay-list" data-drag-list="stay">
                            {stayRows.map((row) => (
                              <TripStayItem
                                key={row.id}
                                stay={row.stay}
                                dragProps={reorder.rowProps('stay', row.id, stayKeys)}
                                dragClass={reorder.rowClass(row.id)}
                                onEdit={() => openEditStay(row.stay, row.source, row.id)}
                                yearText={trip.start}
                              />
                            ))}
                          </ul>
                        </section>
                      );
                    }
                    const section = sections.find((item) => item.kind === kind);
                    if (!section) return null;
                    return (
                      <section
                        className={`card tp-card${dragClass ? ` ${dragClass}` : ''}`}
                        key={section.kind}
                        aria-label={section.title}
                        {...dragProps}
                      >
                        <div className="tp-card-head">
                          <h3>
                            <SectionIcon category={SECTION_CATEGORY[section.kind] ?? '기타'} /> {section.title}
                          </h3>
                        </div>
                        <ul className="tp-stay-list tp-move-list" data-drag-list={section.kind}>
                          {section.rows.map((row) => (
                            <TripMoveItem
                              key={row.card.key}
                              card={row.card}
                              dragProps={reorder.rowProps(section.kind, row.card.key, section.keys)}
                              dragClass={reorder.rowClass(row.card.key)}
                              onEdit={() => openEditTransport(row.card, row.source)}
                              /* v1.18.2 — 카드 겉면의 × 를 없애고 수정 팝업 우상단 휴지통에서 지운다 */
                            />
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>

              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'food' ? (
        <div className="tp-panel" role="tabpanel" aria-label={t('일비')}>
          {allFoods.length === 0 ? (
            emptyGuide('일비', '식비')
          ) : (
          <section className="card list-card" aria-label="일비 내역">
            <div className="list-head">
              <h2>일비 내역 {allFoods.length}건</h2>
            </div>
            {(
              <div className="tx-group tp-food-rows" data-drag-list="food">
                {foodRows.map((food) => {
                  const foodCat = food.category ?? '식비';
                  const meta = categoryMeta(foodCat);
                  return (
                    <div
                      className={`tx tp-edit-tap${reorder.rowClass(food.id) ? ` ${reorder.rowClass(food.id)}` : ''}`}
                      {...reorder.rowProps('food', food.id, foodKeys)}
                      key={food.id}
                      onClick={() => openEditFood(food)}
                      role="button"
                      tabIndex={0}
                      aria-label={`${food.name} 일비 수정`}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        openEditFood(food);
                      }}
                    >
                      <span
                        className="tx-ico"
                        aria-hidden="true"
                        style={{ color: meta.color, background: `${meta.color}1f` }}
                      >
                        <CategoryIcon name={foodCat} />
                      </span>
                      <div className="tx-main">
                        <div className="tx-top">
                          <span className="tx-cat">{food.date}</span>
                          {/* v1.18.2 — 고른 카테고리 이름과 색을 카드에도 그대로 */}
                          <span
                            className="tp-food-cat"
                            style={{ color: meta.color, background: `${meta.color}1f` }}
                          >
                            {foodCat}
                          </span>
                          <span className={`badge ${personTone(food.person)}`}>{food.person}</span>
                        </div>
                        <div className="tx-memo">
                          {food.name}
                          {food.memo ? ` · ${food.memo}` : ''}
                        </div>
                      </div>
                      <div className="tx-side">
                        <span className="tx-amt">{won(food.amount)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}
        </div>
      ) : null}

      {tab === 'check' ? (
        <div className="tp-panel" role="tabpanel" aria-label={t('체크')}>
          {checkGroupOrder.length === 0 && shopRows.length === 0 ? emptyGuide('체크', '투어·입장권') : null}
          {/* v1.18.3 — 분류 카드 순서도 꾹 눌러 끌어 바꾸고(`rb_trip_order['check-groups']`) 저장한다.
              손잡이(⠿)에서 시작한 눌림만 끌리므로 항목 끌기 · 분류 삭제 롱프레스와 겹치지 않는다 */}
          <div className="tp-check-groups" data-drag-list="check-groups">
            {checkGroupOrder.map((groupKey) => {
              const builtin = tripChecks.find((group) => group.key === groupKey);
              const custom = extraGroups.find((group) => group.key === groupKey);
              if (!builtin && !custom) return null;
              const title = builtin ? builtin.title : (custom as TripCheckGroup).title;
              /* v1.18.0 — 꾹 눌러 끌어 바꾼 순서(`rb_trip_order`)대로 샘플 · 직접 추가를 섞어서 */
              const rows: ({ kind: 'sample'; item: TripCheckItem } | { kind: 'extra'; item: TripExtraCheck })[] = builtin
                ? orderedBy(
                    [
                      ...builtin.items
                        .filter((item) => !hiddenChecks.includes(item.id))
                        .map((item) => ({ kind: 'sample' as const, item })),
                      ...extraChecks
                        .filter((item) => item.group === groupKey)
                        .map((item) => ({ kind: 'extra' as const, item })),
                    ],
                    orderMap[`check-${groupKey}`],
                    (row) => row.item.id,
                  )
                : orderedBy(
                    extraChecks.filter((item) => item.group === groupKey),
                    orderMap[`check-${groupKey}`],
                    (item) => item.id,
                  ).map((item) => ({ kind: 'extra' as const, item }));
              const keys = rows.map((row) => row.item.id);
              const groupDone = rows.filter((row) =>
                row.kind === 'sample' ? Boolean(checked[row.item.id]) : row.item.done,
              ).length;
              /* v1.18.1 — 항목이 다 지워진 분류는 화면에 남기지 않는다 */
              if (rows.length === 0) return null;
              const dragClass = reorder.rowClass(groupKey);
              return (
                <section
                  className={`card tp-check-card${dragClass ? ` ${dragClass}` : ''}`}
                  key={groupKey}
                  aria-label={title}
                  {...reorder.rowProps('check-groups', groupKey, checkGroupOrder)}
                >
                  <div
                    className={`tp-check-head${builtin ? '' : ' is-deletable'}`}
                    role="group"
                    aria-label={builtin ? title : `${title} 분류 · 길게 누르면 삭제`}
                    title={builtin ? undefined : '길게 누르면 분류를 지울 수 있어요'}
                    onPointerDown={builtin ? undefined : (event) => startGroupPress(custom as TripCheckGroup, event)}
                    onPointerMove={
                      builtin
                        ? undefined
                        : (event) => {
                            if (
                              Math.abs(event.clientX - pressOrigin.current.x) > 8 ||
                              Math.abs(event.clientY - pressOrigin.current.y) > 8
                            )
                              endGroupPress();
                          }
                    }
                    onPointerUp={builtin ? undefined : endGroupPress}
                    onPointerLeave={builtin ? undefined : endGroupPress}
                    onPointerCancel={builtin ? undefined : endGroupPress}
                    onContextMenu={builtin ? undefined : (event) => event.preventDefault()}
                  >
                    <SectionIcon category={CHECK_CATEGORY[groupKey] ?? '기타'} />
                    <b>{title}</b>
                    <span className="tp-acc-count">
                      {groupDone}/{rows.length}
                    </span>
                    {foldButtonNode(groupKey, title)}
                  </div>
                  <ul
                    className="tp-check-list"
                    hidden={foldedGroups.includes(groupKey)}
                    data-drag-list={`check-${groupKey}`}
                  >
                    {rows.map((row) => {
                      const on = row.kind === 'sample' ? Boolean(checked[row.item.id]) : row.item.done;
                      const dragRow = reorder.rowClass(row.item.id);
                      return (
                        <li
                          key={row.item.id}
                          className={`tp-check-row${dragRow ? ` ${dragRow}` : ''}`}
                          {...reorder.rowProps(`check-${groupKey}`, row.item.id, keys)}
                        >
                          <button
                            className={`tp-check-item${on ? ' is-done' : ''}`}
                            type="button"
                            aria-pressed={on}
                            onClick={() => (row.kind === 'sample' ? toggleCheck(row.item.id) : toggleExtra(row.item.id))}
                          >
                            <span className="tp-check-box" aria-hidden="true">
                              {on ? '✓' : ''}
                            </span>
                            <span className="tp-check-txt">
                              <b>{row.item.label}</b>
                              {row.kind === 'extra' ? (
                                <i>{row.item.note ? `직접 추가 · ${row.item.note}` : '직접 추가'}</i>
                              ) : row.item.note ? (
                                <i>{row.item.note}</i>
                              ) : null}
                            </span>
                          </button>
                          <button
                            className="tp-check-del"
                            type="button"
                            data-no-drag
                            aria-label={`${row.item.label} 삭제`}
                            onClick={() => (row.kind === 'sample' ? hideCheckItem(row.item) : removeExtra(row.item.id))}
                          >
                            <IconTrash />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          {shopRows.length > 0 ? (
          <section className="card tp-card" aria-label="쇼핑 리스트">
            <div className="tp-card-head">
              <h3><SectionIcon category="쇼핑·미용" /> 쇼핑 리스트</h3>
              <span className="tp-count">
                {shopDoneCount}/{shopTotal}
              </span>
              {foldButtonNode('shop', '쇼핑 리스트')}
            </div>
            <ul className="tp-check-list" hidden={foldedGroups.includes('shop')} data-drag-list="check-shop">
              {shopRows.map((row) => {
                const on = row.kind === 'sample' ? Boolean(shopsDone[row.item.id]) : row.item.done;
                const dragClass = reorder.rowClass(row.item.id);
                return (
                  <li
                    key={row.item.id}
                    className={`tp-check-row${dragClass ? ` ${dragClass}` : ''}`}
                    {...reorder.rowProps('check-shop', row.item.id, shopKeys)}
                  >
                    <button
                      className={`tp-check-item${on ? ' is-done' : ''}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => (row.kind === 'sample' ? toggleShop(row.item.id) : toggleExtra(row.item.id))}
                    >
                      <span className="tp-check-box" aria-hidden="true">
                        {on ? '✓' : ''}
                      </span>
                      <span className="tp-check-txt">
                        <b>{row.item.label}</b>
                        {row.kind === 'extra' ? (
                          <i>{row.item.note ? `직접 추가 · ${row.item.note}` : '직접 추가'}</i>
                        ) : null}
                      </span>
                    </button>
                    <button
                      className="tp-check-del"
                      type="button"
                      data-no-drag
                      aria-label={`${row.item.label} 삭제`}
                      onClick={() => (row.kind === 'sample' ? hideShopItem(row.item) : removeExtra(row.item.id))}
                    >
                      <IconTrash />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          ) : null}
        </div>
      ) : null}

      {tab === 'settle' ? (
        <div className="tp-panel" role="tabpanel" aria-label={t('정산')}>
          <section className="card dash" aria-label={t('여행 경비 현황')}>
            <div className="metrics">
              <div className="metric">
                <span className="m-label">총 지출</span>
                <span className="m-value exp">
                  <b>{formatAmount(costTotal)}</b>
                  <i>원</i>
                </span>
              </div>
              <div className="metric">
                <span className="m-label">1인당</span>
                <span className="m-value inc">
                  <b>{formatAmount(costPerPerson)}</b>
                  <i>원</i>
                </span>
              </div>
              <div className="metric">
                <span className="m-label">경비 지출</span>
                <span className="m-value exp">
                  <b>{formatAmount(expenseTotal)}</b>
                  <i>원</i>
                </span>
              </div>
            </div>

            <div className="mine">
              <div className="mine-head">
                <span>결제자별 지출</span>
              </div>
              <div className="mine-grid" style={{ gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, costPeople.length))}, minmax(0, 1fr))` }}>
                {costPeople.map((name) => (
                  <div className="mine-cell" key={name}>
                    <span className="mine-who">
                      <span className={`dot ${personTone(name)}`} />
                      {name}
                    </span>
                    <b className="mine-amt">{won(costByPerson[name] ?? 0)}</b>
                  </div>
                ))}
              </div>
            </div>

            {/* 경비 지출 내역 요약 — 항목별 합계와 경비 전체 합계 (v1.18.14) */}
            <div className="tp-expense-sum" aria-label="경비 지출 내역">
              <div className="mine-head">
                <span>경비 지출 내역</span>
              </div>
              <ul className="tp-expense-rows">
                {expenseByCategory.map((item) => (
                  <li key={item.name}>
                    <SectionIcon category={EXPENSE_ICON_CATEGORY[item.name] ?? item.name} />
                    <span>{item.name}</span>
                    <b>{won(item.amount)}</b>
                  </li>
                ))}
                <li className="is-total">
                  <span>경비 전체 합계</span>
                  <b>{won(expenseTotal)}</b>
                </li>
              </ul>
            </div>

            {/* 일자별 지출 달력 — 여행 일자만 활성화, 금액은 경비 제외 (v1.18.9) */}
            <div className="tp-settle-cal" aria-label="일비 지출내역 달력">
              <div className="mine-head">
                <span>일비 지출내역</span>
              </div>
              {settleMonths.map(({ year, month, lead, last, fromDay, toDay }) => (
                <div key={`${year}-${month}`}>
                  <p className="tp-cal-month">{year}년 {month}월</p>
                  <div className="ec-wd" aria-hidden="true">
                    {['일', '월', '화', '수', '목', '금', '토'].map((name) => (
                      <span key={name}>{name}</span>
                    ))}
                  </div>
                  <div className="ec-grid" role="grid" aria-label={`${year}년 ${month}월 일비 지출내역`}>
                    {Array.from(
                      { length: (Math.floor((lead + toDay - 1) / 7) - Math.floor((lead + fromDay - 1) / 7) + 1) * 7 },
                      (_, i) => {
                      const dayNum = Math.floor((lead + fromDay - 1) / 7) * 7 + i - lead + 1;
                      if (dayNum < 1 || dayNum > last) return <span key={i} className="ec-day is-out" aria-hidden="true" />;
                      const iso = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                      const inTrip = iso >= trip.start && iso <= trip.end;
                      const dayKey = `${String(month).padStart(2, '0')}.${String(dayNum).padStart(2, '0')}`;
                      const amount = inTrip ? (costByDay[dayKey] ?? 0) : 0;
                      const isOn = settleDay === dayKey;
                      return (
                        <button
                          key={iso}
                          type="button"
                          role="gridcell"
                          disabled={!inTrip}
                          className={`ec-day${inTrip ? ' is-trip' : ' is-off'}${isOn ? ' is-on' : ''}${amount ? ' has-spend' : ''}`}
                          aria-label={inTrip ? `${month}월 ${dayNum}일 일비${amount ? ` ${formatAmount(amount)}원` : ''}` : undefined}
                          aria-pressed={isOn}
                          onClick={() => { setSettleDay(isOn ? null : dayKey); setSettleListTab('food'); }}
                        >
                          <span className="ec-num">{dayNum}</span>
                          {amount ? <span className="ec-amt">{compactWon(amount)}</span> : null}
                        </button>
                      );
                      },
                    )}
                  </div>
                </div>
              ))}
            </div>

          </section>

          <section className="card list-card tp-settle-list" aria-label={settleListTab === 'food' ? '일비 지출 내역' : '경비 지출 내역'}>
            <div className="tp-settle-tabs" role="tablist" aria-label="지출 내역 종류">
              <button
                type="button"
                role="tab"
                aria-selected={settleListTab === 'expense'}
                className={settleListTab === 'expense' ? 'is-on' : ''}
                onClick={() => setSettleListTab('expense')}
              >
                경비 지출 내역
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={settleListTab === 'food'}
                className={settleListTab === 'food' ? 'is-on' : ''}
                onClick={() => setSettleListTab('food')}
              >
                일비 지출 내역
              </button>
            </div>
            <div className="tp-settle-meta">
              <span>
                {settleListTab === 'food' && settleDay
                  ? `${Number(settleDay.slice(0, 2))}월 ${Number(settleDay.slice(3))}일`
                  : `${trip.start.replace(/-/g, '.')} ~ ${trip.end.replace(/-/g, '.')}`}
                {' · '}
                {settleDayEntries.length}건
              </span>
              {settleListTab === 'food' && settleDay ? (
                <button className="ec-clear" type="button" onClick={() => setSettleDay(null)}>
                  전체 일비 보기
                </button>
              ) : (
                <b>{won(settleDayEntries.reduce((sum, entry) => sum + entry.amount, 0))}</b>
              )}
            </div>
            <div className="tx-group">
              {settleDayEntries.length === 0 ? (
                <p className="tp-settle-empty">{settleListTab === 'food' ? '추가된 일비가 없어요' : '추가된 경비가 없어요'}</p>
              ) : null}
              {settleDayEntries.map((entry) => {
                const iconCategory = EXPENSE_ICON_CATEGORY[entry.category] ?? entry.category;
                const meta = categoryMeta(iconCategory);
                return (
                  <div className="tx" key={entry.id}>
                    <span
                      className="tx-ico"
                      aria-hidden="true"
                      style={{ color: meta.color, background: `${meta.color}1f` }}
                    >
                      <CategoryIcon name={iconCategory} />
                    </span>
                    <div className="tx-main">
                      <div className="tx-top">
                        <span className="tx-cat">{entry.category === '식비' ? '일비' : entry.category}</span>
                        <span className={`badge ${personTone(entry.person)}`}>{entry.person}</span>
                      </div>
                      <div className="tx-memo">
                        {entry.title}
                        {entry.memo ? ` · ${entry.memo}` : ''}
                      </div>
                      {entry.detailLines?.map((line, index) => (
                        <div className="tx-memo" key={index}>
                          {line}
                        </div>
                      ))}
                    </div>
                    <div className="tx-side">
                      <span className="tx-amt">{won(entry.amount)}</span>
                      {entry.extra ? (
                        <button
                          className="tx-del tx-del-ico"
                          type="button"
                          aria-label="삭제"
                          title="삭제"
                          onClick={() => {
                            removeCost(entry.id);
                            notify('항목을 지웠어요');
                          }}
                        >
                          <IconTrash />
                        </button>
                      ) : entry.source ? (
                        <button
                          className="tx-del is-locked"
                          type="button"
                          onClick={() =>
                            notify(
                              `${entry.source === 'food' ? '일비' : '경비'} 탭에서 삭제해 주세요`,
                            )
                          }
                        >
                          연동
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'photos' ? (
        <div className="tp-panel" role="tabpanel" aria-label={t('사진')}>
          <TripPhotosPanel
            item={trip}
            myEmail={myEmail}
            myName={myName}
            onPhotosChange={(photos, remoteId) => onUpdateTripPhotos(trip, photos, remoteId)}
            notify={notify}
          />
        </div>
      ) : null}

      {tab === 'settle' || tab === 'photos' ? null : fabNode}
      {checkFormNode}
      {addFormNode}
      {editFormNode}
      {inviteNode}
      {groupDelete ? (
        <ConfirmDialog
          title="분류 삭제"
          text={`「${groupDelete.title}」 분류와 그 안의 항목 ${extraChecks.filter((item) => item.group === groupDelete.key).length}개가 함께 지워져요.`}
          onCancel={() => setGroupDelete(null)}
          onConfirm={confirmGroupDelete}
        />
      ) : null}
      {askLeaveTrip ? (
        <ConfirmDialog
          title="여행에서 나갈까요?"
          text={`「${trip.name}」 여행이 목록에서 사라져요.`}
          confirmLabel="나가기"
          onCancel={() => setAskLeaveTrip(false)}
          onConfirm={() => {
            setAskLeaveTrip(false);
            onLeaveTrip(trip);
            setTripOpen(false);
          }}
        />
      ) : null}
      {toastNode}
    </EdgeSwipeBack>
  );
}

/** 여행 목록·선택을 들고 있는 바깥 껍데기 — 여행을 바꾸면 안쪽 화면을 새로 연다 (v1.18.20) */
const SAMPLE_HIDDEN_KEY = 'rb_trip_sample_hidden';

function initialTrips(): { trips: UserTrip[]; hidden: string[] } {
  const hidden = readList<string>(SAMPLE_HIDDEN_KEY);
  const stored = readList<UserTrip>(TRIPS_KEY);
  const byId = new Map(stored.map((trip) => [trip.id, trip]));
  /* 예전 이탈리아 override 를 목록 값으로 흡수한다 */
  const italySaved = readList<UserTrip>('rb_trip_italy_override')[0];
  if (italySaved && !byId.has('italy-2025')) byId.set('italy-2025', { ...italySaved, id: 'italy-2025' });
  const trips: UserTrip[] = [];
  SAMPLE_TRIPS.forEach((sample) => {
    const saved = byId.get(sample.trip.id);
    byId.delete(sample.trip.id);
    if (hidden.includes(sample.trip.id)) return;
    if (saved) {
      const { color: _oldColor, colorChosen: _oldColorChosen, ...savedWithoutColor } = saved as UserTrip & {
        color?: string;
        colorChosen?: boolean;
      };
      trips.push({ ...sample.trip, ...savedWithoutColor, id: sample.trip.id });
    } else {
      trips.push({ ...sample.trip });
    }
  });
  byId.forEach((trip) => {
    const { color: _oldColor, colorChosen: _oldColorChosen, ...tripWithoutColor } = trip as UserTrip & {
      color?: string;
      colorChosen?: boolean;
    };
    trips.push(tripWithoutColor);
  });
  trips.sort((a, b) => b.start.localeCompare(a.start));
  return { trips, hidden };
}

export default function TravelPlanView(props: Omit<TravelPlanViewProps, 'trip' | 'userTrips' | 'onSelectTrip' | 'onAddTrip' | 'onUpdateTrip' | 'onUpdateTripPhotos' | 'onLeaveTrip' | 'syncReady' | 'tab' | 'onTabChange'> = {}) {
  const [tab, setTab] = useState<TripTabKey>('plan');
  const myEmail = props.myEmail ?? '';
  const myName = props.myName ?? '나';
  const [initial] = useState(initialTrips);
  const [userTrips, setUserTrips] = useState<UserTrip[]>(initial.trips);
  const [hiddenSampleIds, setHiddenSampleIds] = useState<string[]>(initial.hidden);
  const [activeTrip, setActiveTrip] = useState<UserTrip>(
    () => initial.trips.find((trip) => trip.id === 'italy-2025') ?? initial.trips[0] ?? { ...SAMPLE_TRIPS[0].trip },
  );
  /* 진입 동기화(v1.18.62) — 끝나기 전에는 안쪽 화면이 DB 에 올리지 않는다.
     pull 로 localStorage 가 바뀌면 epoch 를 올려 안쪽 화면을 다시 읽힌다. */
  const [syncReady, setSyncReady] = useState(false);
  const [syncEpoch, setSyncEpoch] = useState(0);
  const syncedFor = useRef('');
  useEffect(() => saveList(TRIPS_KEY, userTrips), [userTrips]);
  useEffect(() => saveList(SAMPLE_HIDDEN_KEY, hiddenSampleIds), [hiddenSampleIds]);

  useEffect(() => {
    if (!myEmail || syncedFor.current === myEmail) {
      if (!myEmail) setSyncReady(true);
      return;
    }
    syncedFor.current = myEmail;
    let cancelled = false;
    const localBefore = JSON.stringify(
      Object.keys(window.localStorage)
        .filter((key) => key.startsWith('rb_trip'))
        .sort()
        .map((key) => [key, window.localStorage.getItem(guestKey(key))]),
    );
    void syncTripsOnEnter({ myEmail, myName, userTrips, hiddenSampleIds }).then((result) => {
      if (cancelled) return;
      if (result) {
        setUserTrips(result.userTrips);
        setHiddenSampleIds(result.hiddenSampleIds);
        setActiveTrip((cur) => result.userTrips.find((item) => item.id === cur.id) ?? result.userTrips[0] ?? cur);
        const localAfter = JSON.stringify(
          Object.keys(window.localStorage)
            .filter((key) => key.startsWith('rb_trip'))
            .sort()
            .map((key) => [key, window.localStorage.getItem(guestKey(key))]),
        );
        if (localAfter !== localBefore) setSyncEpoch((cur) => cur + 1);
      }
      setSyncReady(true);
    });
    return () => {
      cancelled = true;
    };
    // 진입할 때 한 번만 — 이후 변경은 안쪽 화면의 스냅샷 push 가 맡는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myEmail]);

  /* 기기에만 있던 사진 올리기 (v1.19.63) — 사진 저장소 SQL 이 실행된 뒤 진입하면
     local: 참조를 클라우드 경로로 바꾼다. 같은 목록으로는 한 번만 시도한다. */
  const photoMigrateTried = useRef('');
  useEffect(() => {
    if (!syncReady || !myEmail) return;
    const targets = userTrips.filter((item) => (item.photos ?? []).some(isLocalPhoto));
    if (targets.length === 0) return;
    const signature = `${myEmail}:${targets.map((item) => `${item.id}:${(item.photos ?? []).join(',')}`).join('|')}`;
    if (photoMigrateTried.current === signature) return;
    let cancelled = false;
    void (async () => {
      let allMigrated = true;
      for (const target of targets) {
        /* 사진 행이 가리킬 여행 행만 보장한다 (전체 스냅샷 push 와 분리) */
        const remoteId =
          (await ensureTripRowForPhoto(target, myEmail, myName).catch(() => null)) ??
          target.remoteId;
        if (!remoteId) {
          allMigrated = false;
          continue;
        }
        const migrated = await migrateLocalTripPhotos(
          remoteId,
          target.photos ?? [],
          myEmail,
        ).catch(() => null);
        if (cancelled) return;
        if (!migrated) {
          allMigrated = false;
          continue;
        }
        setUserTrips((cur) =>
          cur.map((item) =>
            item.id === target.id ? { ...item, photos: migrated, remoteId } : item,
          ),
        );
        setActiveTrip((cur) =>
          cur.id === target.id ? { ...cur, photos: migrated, remoteId } : cur,
        );
      }
      /* 전부 올라갔을 때만 시도 완료로 기록한다 — 실패하면 다음 진입·변경 때
         다시 시도한다 (예전에는 한 번 실패하면 같은 목록을 다시 안 올렸다) */
      if (allMigrated) photoMigrateTried.current = signature;
    })();
    return () => {
      cancelled = true;
    };
  }, [syncReady, myEmail, myName, userTrips]);

  return (
    <TravelPlanInner
      key={`${activeTrip.id}:${syncEpoch}`}
      {...props}
      syncReady={syncReady}
      tab={tab}
      onTabChange={setTab}
      trip={activeTrip}
      userTrips={userTrips}
      onSelectTrip={setActiveTrip}
      onAddTrip={(createdRaw) => {
        /* 수정 폼이 지금 여행을 펼쳐 만든 값이라 원격 id·주인·사진은 새 여행 것으로 비운다 */
        const created: UserTrip = {
          ...createdRaw,
          remoteId: undefined,
          ownerEmail: myEmail || undefined,
          photos: undefined,
        };
        setUserTrips((cur) => [...cur, created]);
        setActiveTrip(created);
        void pushTripFromLocal(created, myEmail, myName).then((remoteId) => {
          if (!remoteId) return;
          const synced = { ...created, remoteId };
          setUserTrips((cur) => cur.map((item) => (item.id === created.id ? synced : item)));
          setActiveTrip((cur) => (cur.id === created.id ? synced : cur));
        });
      }}
      onLeaveTrip={(leaving) => {
        void leaveTripRemote(leaving, myEmail);
        if (isSampleTripId(leaving.id)) {
          setHiddenSampleIds((cur) => (cur.includes(leaving.id) ? cur : [...cur, leaving.id]));
        }
        setUserTrips((cur) => {
          const next = cur.filter((item) => item.id !== leaving.id);
          setActiveTrip(next[0] ?? leaving);
          return next;
        });
      }}
      onUpdateTripPhotos={(target, photos, remoteId) => {
        setUserTrips((cur) =>
          cur.map((item) =>
            item.id === target.id ? { ...item, photos, remoteId: remoteId ?? item.remoteId } : item,
          ),
        );
        setActiveTrip((cur) =>
          cur.id === target.id ? { ...cur, photos, remoteId: remoteId ?? cur.remoteId } : cur,
        );
      }}
      onUpdateTrip={(updated) => {
        setActiveTrip(updated);
        setUserTrips((cur) => cur.map((item) => (item.id === updated.id ? updated : item)));
        void pushTripFromLocal(updated, myEmail, myName).then((remoteId) => {
          if (!remoteId || updated.remoteId === remoteId) return;
          const synced = { ...updated, remoteId };
          setUserTrips((cur) => cur.map((item) => (item.id === synced.id ? synced : item)));
          setActiveTrip((cur) => (cur.id === synced.id ? synced : cur));
        });
      }}
    />
  );
}
