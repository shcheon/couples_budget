/**
 * 여행계획 — 노션 스타일 일정 · 경비 (🇮🇹 이탈리아 여행 샘플 목업).
 *
 * - 실제 DB·가계부 연동은 없다. 승현 님 노션의 이탈리아 여행 기록(2025.06, 12박 13일)을
 *   샘플 데이터로 옮겨 목록 카드와 상세 5탭을 보여 준다(src/data/tripItaly.ts).
 * - 여행 목록: 지난 여행 카드(🇮🇹 이탈리아 여행) · 예정된 여행 빈 상태 · 우하단 `+ 새 여행`
 * - 여행 상세: 요약 배너 + 가로 스크롤 5개 알약 탭(📅 일정 · ✅ 체크 · ✈️ 예약 · 🍽️ 맛집·쇼핑 · 💰 경비)
 * - ✅ 체크 항목과 🛍️ 쇼핑 리스트는 눌러서 토글할 수 있고, 준비율이 함께 바뀐다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconChevron } from './Icons';
import {
  TRIP_ITALY,
  TRIP_ITALY_BOOKS,
  TRIP_ITALY_CHECKS,
  TRIP_ITALY_CHECK_ITEMS,
  TRIP_ITALY_COST_CATEGORIES,
  TRIP_ITALY_COST_ITEMS,
  TRIP_ITALY_COST_MAX,
  TRIP_ITALY_COST_TOTAL,
  TRIP_ITALY_DAYS,
  TRIP_ITALY_FOODS,
  TRIP_ITALY_SHOPS,
  TRIP_ITALY_STAYS,
  type TripState,
  type TripTag,
} from '../data/tripItaly';

type TripTabKey = 'plan' | 'check' | 'book' | 'food' | 'cost';

const TABS: { key: TripTabKey; label: string }[] = [
  { key: 'plan', label: '📅 일정' },
  { key: 'check', label: '✅ 체크' },
  { key: 'book', label: '✈️ 예약' },
  { key: 'food', label: '🍽️ 맛집·쇼핑' },
  { key: 'cost', label: '💰 경비' },
];

const TAG_CLASS: Record<TripTag, string> = {
  이동: 'move',
  관광: 'sight',
  식사: 'food',
  쇼핑: 'shop',
};

const STATE_CLASS: Record<TripState, string> = {
  예약완료: 'done',
  예약필요: 'need',
  미정: 'todo',
};

function won(value: number): string {
  return `${value.toLocaleString('ko-KR')}원`;
}

export default function TravelPlanView() {
  /** false = 여행 목록, true = 여행 상세 */
  const [tripOpen, setTripOpen] = useState(false);
  const [tab, setTab] = useState<TripTabKey>('plan');
  const [day, setDay] = useState(1);

  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(TRIP_ITALY_CHECK_ITEMS.map((item) => [item.id, item.done])),
  );
  const [shopsDone, setShopsDone] = useState<Record<string, boolean>>({});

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

  const checkDoneCount = useMemo(
    () => TRIP_ITALY_CHECK_ITEMS.filter((item) => checked[item.id]).length,
    [checked],
  );
  const checkTotal = TRIP_ITALY_CHECK_ITEMS.length;
  const ready = Math.round((checkDoneCount / checkTotal) * 100);
  const shopDoneCount = TRIP_ITALY_SHOPS.filter((item) => shopsDone[item.id]).length;

  const toggleCheck = (id: string) => setChecked((cur) => ({ ...cur, [id]: !cur[id] }));
  const toggleShop = (id: string) => setShopsDone((cur) => ({ ...cur, [id]: !cur[id] }));

  const openTrip = () => {
    setTripOpen(true);
    setTab('plan');
    setDay(1);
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

  const readyBar = (label: string) => (
    <span className="tp-readybar" role="img" aria-label={label}>
      <i style={{ width: `${ready}%` }} />
    </span>
  );

  /* ───────────── 화면 1 — 여행 목록 ───────────── */
  if (!tripOpen) {
    return (
      <div className="tp">
        <section className="tp-list-sec" aria-label="지난 여행">
          <div className="tp-sec-head">
            <h2>지난 여행</h2>
            <span className="tp-count">1개</span>
          </div>
          <button className="tp-trip-card" type="button" onClick={openTrip}>
            <span className="tp-trip-top">
              <span className="tp-trip-dday">🏁 지난 여행</span>
              <span className="tp-trip-preview">샘플 목업</span>
            </span>
            <span className="tp-trip-name">
              <span aria-hidden="true">{TRIP_ITALY.emoji}</span> {TRIP_ITALY.name}
            </span>
            <span className="tp-trip-meta">{TRIP_ITALY.dateText}</span>
            <span className="tp-trip-route">📍 {TRIP_ITALY.route}</span>
            <span className="tp-trip-ready">
              <span className="tp-trip-ready-row">
                <span>여행 준비율</span>
                <b>
                  {ready}% ({checkDoneCount}/{checkTotal})
                </b>
              </span>
              {readyBar(`준비율 ${ready}%`)}
            </span>
            <span className="tp-trip-go">
              여행 상세 보기
              <IconChevron className="tp-go-chev" />
            </span>
          </button>
          <p className="tp-shell-note tp-list-note">
            노션의 이탈리아 여행 기록(2025.06)을 샘플 목업으로 옮긴 화면이에요. 카드를 누르면 5개 탭을 볼 수 있어요.
          </p>
        </section>

        <section className="tp-list-sec" aria-label="예정된 여행">
          <div className="tp-sec-head">
            <h2>예정된 여행</h2>
            <span className="tp-count">0개</span>
          </div>
          <div className="card tp-empty-card">
            <span className="tp-empty-ico" aria-hidden="true">
              ✈️
            </span>
            <b>예정된 여행이 없어요</b>
            <p>새 여행을 추가하면 이곳에 차곡차곡 모여요.</p>
          </div>
        </section>

        <button className="tp-fab" type="button" onClick={() => notify('새 여행 추가는 준비 중이에요 ✈️')}>
          <span aria-hidden="true">＋</span> 새 여행
        </button>
        {toastNode}
      </div>
    );
  }

  /* ───────────── 화면 2 — 여행 상세 ───────────── */
  const dayInfo = TRIP_ITALY_DAYS[day - 1] ?? TRIP_ITALY_DAYS[0];

  return (
    <div className="tp tp-detail">
      <button className="tp-back" type="button" onClick={closeTrip}>
        <span aria-hidden="true">←</span> 목록으로
      </button>

      <section className="tp-hero" aria-label="여행 요약">
        <span className="tp-hero-badge">
          🏁 지난 여행 · 2025.06 <em>샘플 목업</em>
        </span>
        <h2 className="tp-hero-name">
          {TRIP_ITALY.emoji} {TRIP_ITALY.name}
        </h2>
        <p className="tp-hero-meta">{TRIP_ITALY.dateText}</p>
        <p className="tp-hero-route">📍 {TRIP_ITALY.route}</p>
        <div className="tp-hero-ready">
          <div className="tp-trip-ready-row">
            <span>여행 준비율</span>
            <b>
              {ready}% ({checkDoneCount}/{checkTotal})
            </b>
          </div>
          {readyBar(`준비율 ${ready}%`)}
          <p className="tp-hero-note">
            체크 {checkDoneCount}/{checkTotal} 완료 · 체크 탭에서 항목을 토글할 수 있어요
          </p>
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
            {TRIP_ITALY_DAYS.map((d) => (
              <button
                key={d.day}
                className={`tp-daychip${day === d.day ? ' is-on' : ''}`}
                type="button"
                aria-pressed={day === d.day}
                onClick={() => setDay(d.day)}
              >
                <b>{d.day}일차</b>
                <i>{d.label}</i>
              </button>
            ))}
          </div>
          <section className="card tp-card" aria-label={`${dayInfo.day}일차 일정`}>
            <div className="tp-card-head">
              <h3>
                📅 {dayInfo.day}일차 <em>{dayInfo.dateText} · {dayInfo.title}</em>
              </h3>
              <span className="tp-count">{dayInfo.items.length}개</span>
            </div>
            <ol className="tp-timeline">
              {dayInfo.items.map((item, index) => (
                <li className="tp-tl-row" key={`${dayInfo.day}-${index}`}>
                  <span className="tp-tl-rail" aria-hidden="true">
                    <i className="tp-tl-dot" />
                  </span>
                  <div className="tp-tl-body">
                    <div className="tp-tl-meta">
                      {item.time ? <span className="tp-tl-time">{item.time}</span> : null}
                      <span className={`tp-tl-tag is-${TAG_CLASS[item.tag]}`}>[{item.tag}]</span>
                      <span className={`tp-tl-state is-${STATE_CLASS[item.state]}`}>{item.state}</span>
                    </div>
                    <p className="tp-tl-title">{item.title}</p>
                    {item.memo ? <p className="tp-tl-note">{item.memo}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : null}

      {tab === 'check' ? (
        <div className="tp-panel" role="tabpanel" aria-label="체크">
          <section className="card tp-card" aria-label="여행 준비 완료율">
            <div className="tp-card-head">
              <h3>여행 준비</h3>
              <b className="tp-ready-num">
                {ready}% · {checkDoneCount}/{checkTotal}
              </b>
            </div>
            {readyBar(`완료율 ${ready}%`)}
            <p className="tp-shell-note">항목을 누르면 완료 상태가 바뀌고 준비율이 함께 갱신돼요.</p>
          </section>

          <div className="tp-check-groups">
            {TRIP_ITALY_CHECKS.map((group) => {
              const groupDone = group.items.filter((item) => checked[item.id]).length;
              return (
                <section className="card tp-check-card" key={group.key} aria-label={group.title}>
                  <div className="tp-check-head">
                    <span className="tp-acc-ico" aria-hidden="true">
                      {group.emoji}
                    </span>
                    <b>{group.title}</b>
                    <span className="tp-acc-count">
                      {groupDone}/{group.items.length}
                    </span>
                  </div>
                  <ul className="tp-check-list">
                    {group.items.map((item) => {
                      const on = Boolean(checked[item.id]);
                      return (
                        <li key={item.id}>
                          <button
                            className={`tp-check-item${on ? ' is-done' : ''}`}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggleCheck(item.id)}
                          >
                            <span className="tp-check-box" aria-hidden="true">
                              {on ? '✓' : ''}
                            </span>
                            <span className="tp-check-txt">
                              <b>{item.label}</b>
                              {item.note ? <i>{item.note}</i> : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'book' ? (
        <div className="tp-panel" role="tabpanel" aria-label="예약">
          {TRIP_ITALY_BOOKS.map((card) => (
            <section className="card tp-book-card" key={card.key} aria-label={card.title}>
              <div className="tp-book-head">
                <span className="tp-book-ico" aria-hidden="true">
                  {card.emoji}
                </span>
                <h3>{card.title}</h3>
                <span className="tp-book-state is-on">{card.state}</span>
              </div>
              <dl className="tp-book-rows is-stack">
                {card.rows.map((row) => (
                  <div className="tp-book-row" key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>
                      {row.lines.map((line, index) => (
                        <span key={`${row.label}-${index}`}>{line}</span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}

          <section className="card tp-card" aria-label="숙소 리스트">
            <div className="tp-card-head">
              <h3>🏝️ 숙소 리스트</h3>
              <span className="tp-count">5곳 · 12박</span>
            </div>
            <ul className="tp-stay-list">
              {TRIP_ITALY_STAYS.map((stay) => (
                <li className="tp-stay-item" key={stay.name}>
                  <div className="tp-stay-top">
                    <b>{stay.name}</b>
                    <span className="tp-stay-price">{won(stay.price)}</span>
                  </div>
                  <p className="tp-stay-meta">
                    {stay.dates} · {stay.nights} · {stay.area}
                  </p>
                  <p className="tp-stay-note">{stay.note}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {tab === 'food' ? (
        <div className="tp-panel" role="tabpanel" aria-label="맛집·쇼핑">
          <section className="card tp-card" aria-label="맛집·카페">
            <div className="tp-card-head">
              <h3>🍽️ 맛집·카페</h3>
              <span className="tp-count">{TRIP_ITALY_FOODS.length}곳</span>
            </div>
            <ul className="tp-food-list">
              {TRIP_ITALY_FOODS.map((food) => (
                <li className="tp-food-item" key={food.name}>
                  <span className="tp-food-dot" aria-hidden="true">
                    🍽️
                  </span>
                  <span className="tp-food-txt">
                    <b>{food.name}</b>
                    <i>{food.meta}</i>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card tp-card" aria-label="쇼핑 리스트">
            <div className="tp-card-head">
              <h3>🛍️ 쇼핑 리스트</h3>
              <span className="tp-count">
                {shopDoneCount}/{TRIP_ITALY_SHOPS.length}
              </span>
            </div>
            <ul className="tp-check-list">
              {TRIP_ITALY_SHOPS.map((item) => {
                const on = Boolean(shopsDone[item.id]);
                return (
                  <li key={item.id}>
                    <button
                      className={`tp-check-item${on ? ' is-done' : ''}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleShop(item.id)}
                    >
                      <span className="tp-check-box" aria-hidden="true">
                        {on ? '✓' : ''}
                      </span>
                      <span className="tp-check-txt">
                        <b>{item.label}</b>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      ) : null}

      {tab === 'cost' ? (
        <div className="tp-panel" role="tabpanel" aria-label="경비">
          <section className="card tp-cost-card" aria-label="여행 총 지출">
            <div className="tp-cost-top">
              <span className="tp-cost-label">이 여행 총 지출</span>
              <span className="tp-cost-tag">가계부 연동 미리보기</span>
            </div>
            <b className="tp-cost-total">약 {won(TRIP_ITALY_COST_TOTAL)}</b>
            <p className="tp-shell-note">
              노션 💰지출내역 {TRIP_ITALY_COST_ITEMS.length}건을 가계부 연동 미리보기로 옮긴 샘플이에요.
            </p>
          </section>

          <section className="card tp-cost-card" aria-label="카테고리별 지출">
            <div className="tp-card-head">
              <h3>카테고리별 지출</h3>
              <span className="tp-count">{TRIP_ITALY_COST_CATEGORIES.length}개</span>
            </div>
            <div className="tp-cost-bars">
              {TRIP_ITALY_COST_CATEGORIES.map((cat) => {
                const pct = Math.round((cat.amount / TRIP_ITALY_COST_TOTAL) * 1000) / 10;
                const width = Math.max(3, Math.round((cat.amount / TRIP_ITALY_COST_MAX) * 100));
                return (
                  <div
                    className="tp-cost-row"
                    key={cat.label}
                    aria-label={`${cat.label} ${won(cat.amount)} · ${pct}%`}
                  >
                    <span className="tp-cost-name">
                      <span aria-hidden="true">{cat.emoji}</span> {cat.label}
                    </span>
                    <span className="tp-cost-track" aria-hidden="true">
                      <i style={{ width: `${width}%` }} />
                    </span>
                    <span className="tp-cost-amt">{won(cat.amount)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card tp-cost-card" aria-label="주요 지출 항목">
            <div className="tp-card-head">
              <h3>주요 항목</h3>
              <span className="tp-count">{TRIP_ITALY_COST_ITEMS.length}건</span>
            </div>
            <ul className="tp-ct-list">
              {TRIP_ITALY_COST_ITEMS.map((item, index) => (
                <li className="tp-ct-item" key={`${item.title}-${index}`}>
                  <span className="tp-ct-txt">
                    <b>{item.title}</b>
                    <i>{item.meta}</i>
                  </span>
                  <span className="tp-ct-amt">{won(item.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {toastNode}
    </div>
  );
}
