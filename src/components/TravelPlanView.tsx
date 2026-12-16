/**
 * 여행계획 — 노션 스타일 일정 · 경비 (껍데기 화면).
 *
 * - 아직 실제 데이터·DB 연동은 없다. 「여행 목록」과 「여행 상세」 두 화면의 뼈대만 보여 준다.
 * - 여행 목록: 예정된 여행(미리보기 샘플 카드 1개) · 지난 여행(빈 상태) · 우하단 `+ 새 여행`(준비 중 안내)
 * - 여행 상세: 요약 배너 + 가로 스크롤 5개 알약 탭(📅 일정 · ✅ 체크 · ✈️ 예약 · 🍽️ 맛집·쇼핑 · 💰 경비)
 * - 탭 안의 일차 칩·아코디언·필터 칩은 눌러 볼 수 있고, 추가 동작은 준비 중 안내만 뜬다.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { todayISO } from '../lib/format';
import { IconChevron } from './Icons';

type TripTabKey = 'plan' | 'check' | 'book' | 'food' | 'cost';
type CheckGroupKey = 'book' | 'departure' | 'pack';
type FoodFilter = 'before' | 'done';

const TABS: { key: TripTabKey; label: string }[] = [
  { key: 'plan', label: '📅 일정' },
  { key: 'check', label: '✅ 체크' },
  { key: 'book', label: '✈️ 예약' },
  { key: 'food', label: '🍽️ 맛집·쇼핑' },
  { key: 'cost', label: '💰 경비' },
];

/** 미리보기용 샘플 여행 — 실제 저장 데이터가 아니다. */
const SAMPLE_TRIP = {
  emoji: '🇯🇵',
  name: '오사카 · 교토 여행',
  /** YYYY-MM-DD */
  start: '2027-04-02',
  end: '2027-04-04',
  nights: 2,
  days: 3,
  dateText: '2027.04.02 – 04.04 · 2박 3일',
  dayDates: ['2027.04.02', '2027.04.03', '2027.04.04'],
  route: '오사카 → 교토 → 오사카',
  ready: 38,
  readyNote: '체크 8개 중 3개 완료',
};

const DAY_SLOTS = ['오전', '점심', '오후', '저녁'];

const CHECK_GROUPS: { key: CheckGroupKey; emoji: string; title: string; sub: string; empty: string; add: string }[] = [
  { key: 'book', emoji: '📌', title: '예약', sub: '항공 · 숙소 · 렌트 확인', empty: '예약 체크 항목이 아직 없어요.', add: '예약 항목 추가' },
  { key: 'departure', emoji: '🛫', title: '출발당일', sub: '여권 · 체크인 · 공항', empty: '출발 당일 챙길 일을 여기에 모아요.', add: '출발당일 항목 추가' },
  { key: 'pack', emoji: '🎒', title: '준비물', sub: '충전기 · 어댑터 · 상비약', empty: '준비물 목록이 아직 비어 있어요.', add: '준비물 추가' },
];

const BOOK_CARDS: { key: string; emoji: string; title: string; rows: [string, string][] }[] = [
  {
    key: 'flight',
    emoji: '✈️',
    title: '항공편',
    rows: [
      ['가는 편', '항공사 · 편명'],
      ['오는 편', '항공사 · 편명'],
      ['출발 · 도착', '시간 · 터미널'],
    ],
  },
  {
    key: 'car',
    emoji: '🚘',
    title: '교통·렌트',
    rows: [
      ['이동 수단', '렌트카 · 기차 · 버스'],
      ['대여 · 반납', '날짜 · 시간'],
      ['주차', '위치 · 요금'],
    ],
  },
  {
    key: 'stay',
    emoji: '🏝️',
    title: '숙소',
    rows: [
      ['숙소 이름', '예약처'],
      ['체크인 · 아웃', '날짜 · 시간'],
      ['예약번호', '예약 확인용'],
    ],
  },
];

const COST_BARS: { label: string; emoji: string }[] = [
  { label: '식비', emoji: '🍜' },
  { label: '교통', emoji: '🚃' },
  { label: '숙박', emoji: '🏨' },
  { label: '쇼핑', emoji: '🛍️' },
  { label: '기타', emoji: '✨' },
];

function ymdToUTC(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
}

/** 미리보기 여행의 D-day 문구 — 기기 시간대의 오늘 기준. */
function ddayText(start: string): string {
  const left = Math.round((ymdToUTC(start) - ymdToUTC(todayISO())) / 86400000);
  if (left > 0) return `D-${left}`;
  if (left === 0) return 'D-day';
  return `D+${-left}`;
}

export default function TravelPlanView() {
  /** false = 여행 목록, true = 여행 상세(샘플) */
  const [tripOpen, setTripOpen] = useState(false);
  const [tab, setTab] = useState<TripTabKey>('plan');
  const [day, setDay] = useState(1);
  const [openGroup, setOpenGroup] = useState<CheckGroupKey | null>('book');
  const [foodFilter, setFoodFilter] = useState<FoodFilter>('before');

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
    },
    [],
  );

  const openTrip = () => {
    setTripOpen(true);
    setTab('plan');
    setDay(1);
    setOpenGroup('book');
    setFoodFilter('before');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  };

  const closeTrip = () => {
    setTripOpen(false);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  };

  const toastNode = toast ? (
    <p className="toast" role="status">
      {toast}
    </p>
  ) : null;

  /* ───────────── 화면 1 — 여행 목록 ───────────── */
  if (!tripOpen) {
    const dday = ddayText(SAMPLE_TRIP.start);
    return (
      <div className="tp">
        <section className="tp-list-sec" aria-label="예정된 여행">
          <div className="tp-sec-head">
            <h2>예정된 여행</h2>
            <span className="tp-count">1개</span>
          </div>
          <button className="tp-trip-card" type="button" onClick={openTrip}>
            <span className="tp-trip-top">
              <span className="tp-trip-dday">{dday}</span>
              <span className="tp-trip-preview">미리보기 샘플</span>
            </span>
            <span className="tp-trip-name">
              <span aria-hidden="true">{SAMPLE_TRIP.emoji}</span> {SAMPLE_TRIP.name}
            </span>
            <span className="tp-trip-meta">{SAMPLE_TRIP.dateText}</span>
            <span className="tp-trip-route">📍 {SAMPLE_TRIP.route}</span>
            <span className="tp-trip-ready">
              <span className="tp-trip-ready-row">
                <span>여행 준비율</span>
                <b>{SAMPLE_TRIP.ready}%</b>
              </span>
              <span className="tp-readybar" role="img" aria-label={`준비율 ${SAMPLE_TRIP.ready}%`}>
                <i style={{ width: `${SAMPLE_TRIP.ready}%` }} />
              </span>
            </span>
            <span className="tp-trip-go">
              상세 화면 미리보기
              <IconChevron className="tp-go-chev" />
            </span>
          </button>
          <p className="tp-shell-note tp-list-note">샘플 카드를 누르면 여행 상세 화면의 5개 탭을 미리 볼 수 있어요.</p>
        </section>

        <section className="tp-list-sec" aria-label="지난 여행">
          <div className="tp-sec-head">
            <h2>지난 여행</h2>
            <span className="tp-count">0개</span>
          </div>
          <div className="card tp-empty-card">
            <span className="tp-empty-ico" aria-hidden="true">
              🧳
            </span>
            <b>아직 등록된 여행이 없어요</b>
            <p>여행이 끝나면 이곳에 차곡차곡 모여요.</p>
          </div>
        </section>

        <button className="tp-fab" type="button" onClick={() => notify('새 여행 추가는 준비 중이에요 ✈️')}>
          <span aria-hidden="true">＋</span> 새 여행
        </button>
        {toastNode}
      </div>
    );
  }

  /* ───────────── 화면 2 — 여행 상세 껍데기 ───────────── */
  const dday = ddayText(SAMPLE_TRIP.start);

  return (
    <div className="tp tp-detail">
      <button className="tp-back" type="button" onClick={closeTrip}>
        <span aria-hidden="true">←</span> 목록으로
      </button>

      <section className="tp-hero" aria-label="여행 요약">
        <span className="tp-hero-badge">
          ✈️ 예정된 여행 · {dday} <em>샘플</em>
        </span>
        <h2 className="tp-hero-name">
          {SAMPLE_TRIP.emoji} {SAMPLE_TRIP.name}
        </h2>
        <p className="tp-hero-meta">{SAMPLE_TRIP.dateText}</p>
        <p className="tp-hero-route">📍 {SAMPLE_TRIP.route}</p>
        <div className="tp-hero-ready">
          <div className="tp-trip-ready-row">
            <span>여행 준비율</span>
            <b>{SAMPLE_TRIP.ready}%</b>
          </div>
          <div className="tp-readybar" role="img" aria-label={`준비율 ${SAMPLE_TRIP.ready}%`}>
            <i style={{ width: `${SAMPLE_TRIP.ready}%` }} />
          </div>
          <p className="tp-hero-note">{SAMPLE_TRIP.readyNote}</p>
        </div>
      </section>

      <div className="tp-tabs" role="tablist" aria-label="여행 상세 탭">
        {TABS.map((item) => (
          <button
            key={item.key}
            className={`tp-tab${tab === item.key ? ' is-on' : ''}`}
            role="tab"
            type="button"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'plan' ? (
        <div className="tp-panel" role="tabpanel" aria-label="일정">
          <div className="tp-dayrow" role="group" aria-label="일차 선택">
            {Array.from({ length: SAMPLE_TRIP.days }, (_, idx) => idx + 1).map((n) => (
              <button
                key={n}
                className={`tp-daychip${day === n ? ' is-on' : ''}`}
                type="button"
                aria-pressed={day === n}
                onClick={() => setDay(n)}
              >
                {n}일차
              </button>
            ))}
          </div>
          <section className="card tp-card" aria-label={`${day}일차 일정`}>
            <div className="tp-card-head">
              <h3>
                📅 {day}일차 <em>{SAMPLE_TRIP.dayDates[day - 1]}</em>
              </h3>
              <span className="tp-count">0개</span>
            </div>
            <ol className="tp-timeline">
              {DAY_SLOTS.map((slot) => (
                <li className="tp-tl-row" key={slot}>
                  <span className="tp-tl-rail" aria-hidden="true">
                    <i className="tp-tl-dot" />
                  </span>
                  <div className="tp-tl-body">
                    <span className="tp-tl-time">{slot}</span>
                    <button
                      className="tp-tl-slot"
                      type="button"
                      onClick={() => notify('일정 추가는 다음 업데이트에서 이어질게요')}
                    >
                      <span aria-hidden="true">＋</span> 일정 추가
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <p className="tp-shell-note">시간·장소·메모를 카드로 쌓는 타임라인이 여기에 들어올 자리예요.</p>
          </section>
        </div>
      ) : null}

      {tab === 'check' ? (
        <div className="tp-panel" role="tabpanel" aria-label="체크">
          <section className="card tp-card" aria-label="여행 준비 완료율">
            <div className="tp-card-head">
              <h3>여행 준비</h3>
              <b className="tp-ready-num">0%</b>
            </div>
            <div className="tp-readybar" role="img" aria-label="완료율 0%">
              <i style={{ width: '0%' }} />
            </div>
            <p className="tp-shell-note">항목을 체크하면 완료율이 여기에서 채워져요.</p>
          </section>

          <div className="tp-acc">
            {CHECK_GROUPS.map((group) => {
              const open = openGroup === group.key;
              return (
                <section className={`card tp-acc-item${open ? ' is-open' : ''}`} key={group.key}>
                  <button
                    className="tp-acc-head"
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenGroup(open ? null : group.key)}
                  >
                    <span className="tp-acc-ico" aria-hidden="true">
                      {group.emoji}
                    </span>
                    <span className="tp-acc-txt">
                      <b>{group.title}</b>
                      <i>{group.sub}</i>
                    </span>
                    <span className="tp-acc-count">0개</span>
                    <IconChevron className="tp-acc-chev" />
                  </button>
                  {open ? (
                    <div className="tp-acc-body">
                      <p className="tp-empty-line">{group.empty}</p>
                      <button
                        className="tp-ghost-add"
                        type="button"
                        onClick={() => notify('체크 항목 추가는 다음 업데이트에서 이어질게요')}
                      >
                        ＋ {group.add}
                      </button>
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'book' ? (
        <div className="tp-panel" role="tabpanel" aria-label="예약">
          {BOOK_CARDS.map((card) => (
            <section className="card tp-book-card" key={card.key} aria-label={card.title}>
              <div className="tp-book-head">
                <span className="tp-book-ico" aria-hidden="true">
                  {card.emoji}
                </span>
                <h3>{card.title}</h3>
                <span className="tp-book-state">미입력</span>
              </div>
              <dl className="tp-book-rows">
                {card.rows.map(([label, placeholder]) => (
                  <div className="tp-book-row" key={label}>
                    <dt>{label}</dt>
                    <dd>{placeholder}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p className="tp-shell-note tp-center">예약 정보 입력은 다음 업데이트에서 이어질게요.</p>
        </div>
      ) : null}

      {tab === 'food' ? (
        <div className="tp-panel" role="tabpanel" aria-label="맛집·쇼핑">
          <div className="tp-filterrow" role="group" aria-label="방문 상태 필터">
            <button
              className={`tp-chip${foodFilter === 'before' ? ' is-on' : ''}`}
              type="button"
              aria-pressed={foodFilter === 'before'}
              onClick={() => setFoodFilter('before')}
            >
              방문 전
            </button>
            <button
              className={`tp-chip${foodFilter === 'done' ? ' is-on' : ''}`}
              type="button"
              aria-pressed={foodFilter === 'done'}
              onClick={() => setFoodFilter('done')}
            >
              완료
            </button>
          </div>
          <section className="card tp-card" aria-label="맛집·쇼핑 목록">
            <div className="tp-card-head">
              <h3>🍽️ 맛집 · 🛍️ 쇼핑</h3>
              <span className="tp-count">0개</span>
            </div>
            <div className="tp-empty-box">
              <span className="tp-empty-ico" aria-hidden="true">
                {foodFilter === 'before' ? '🍽️' : '✅'}
              </span>
              <b>{foodFilter === 'before' ? '아직 등록된 맛집·쇼핑이 없어요' : '아직 완료한 곳이 없어요'}</b>
              <p>
                {foodFilter === 'before'
                  ? '가고 싶은 식당(오픈시간·예약 여부)과 쇼핑 리스트를 여기에 모아요.'
                  : '방문한 곳을 완료로 표시하면 이곳에 모여요.'}
              </p>
              <button
                className="tp-ghost-add"
                type="button"
                onClick={() => notify('맛집·쇼핑 추가는 다음 업데이트에서 이어질게요')}
              >
                ＋ 맛집·쇼핑 추가
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'cost' ? (
        <div className="tp-panel" role="tabpanel" aria-label="경비">
          <section className="card tp-cost-card" aria-label="여행 총 지출">
            <div className="tp-cost-head">
              <div className="tp-cost-sum">
                <span className="tp-cost-label">이 여행 총 지출</span>
                <b className="tp-cost-total">0원</b>
              </div>
              <span className="tp-cost-tag">가계부 연동 예정</span>
            </div>
            <p className="tp-shell-note">
              리치봉봉 가계부에 이 여행을 태그해 기록하면 이 여행에 쓴 지출이 자동으로 모여요.
            </p>
          </section>

          <section className="card tp-cost-card" aria-label="카테고리별 지출">
            <div className="tp-card-head">
              <h3>카테고리별 지출</h3>
              <span className="tp-count">0원</span>
            </div>
            <div className="tp-cost-bars">
              {COST_BARS.map((item) => (
                <div className="tp-cost-row" key={item.label}>
                  <span className="tp-cost-name">
                    <span aria-hidden="true">{item.emoji}</span> {item.label}
                  </span>
                  <span className="tp-cost-track" aria-hidden="true">
                    <i style={{ width: '0%' }} />
                  </span>
                  <span className="tp-cost-amt">—</span>
                </div>
              ))}
            </div>
            <p className="tp-shell-note tp-center">추후 가계부 내역과 연결 예정</p>
          </section>
        </div>
      ) : null}

      {toastNode}
    </div>
  );
}
