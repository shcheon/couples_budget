/**
 * 봉봉 아일랜드 — 공통 건물 팝업(도크 트레이) 템플릿 (2027-01-02).
 *
 * 사용자 요청: "카페 기준으로 UI UX 일반화 작업해서 보여줘. 나중에 내가 컨펌하면 전체 일괄 적용"
 *  - 이번 브랜치에서는 `테이크아웃 카페`(`CafeShopSheet`)에만 연결한다.
 *  - 나머지 건물은 기존 팝업을 유지하되, 이 템플릿으로 옮기기만 하면 같은 모양·구조가 된다.
 *
 * 위→아래 구성 (게임 메뉴처럼 깔끔한 카드/그리드):
 *  1. 헤더: 건물 아이콘 · 이름 · 우측 철거 / ✕ 닫기
 *  2. 상단 핵심 지표: 누적 매출 — 2027-01-02 지시 "누적 매출을 너무 쓸데없이 크게 잡아줬어" → 슬림 한 줄 칩(24~28px)
 *  3. 생산 능력: 직원 N명 + 활성(해금된) 메뉴 카드 + 실제 제작 시간(초)
 *  4. 직원 · 강화 카드: 코인(G) 전용 — 직원 고용 · 요리(Lv.1~100) · 응대(Lv.1~100 · ★ 리뷰 만족도)
 *     ※ 2027-01-02 지시 "커피머신은 빼자" — 커피머신 행 없음
 *     ※ 잠금 · MAX · 코인 부족 행도 네이티브 disabled 로 막지 않고 탭하면 이유를 토스트로 알려 준다
 *       ("눌러도 아무 반응이 없는데" 제보 수정 — 소프트 비활성: 모양만 흐리게, 탭은 받는다)
 *  5. 미해금 메뉴: 잠금 카드 + 해금 비용(K/M) + [해금] 버튼 (모두 해금되면 구역 숨김 — '해금됨' 배지 없음)
 *  6. 리뷰 보기: 기본 접힘 — 토글 바(평점 + 리뷰 보기 (N건))를 누르면 펼치고 다시 누르면 접힘
 *
 * 재고(원두·음료·재료) · 온기 · 대기 인원 · 동시 제조 표시는 없다.
 */
import { useState, type ReactNode } from 'react';
import { useI18n } from '../../lib/i18n';
import { DEMOLISH_GLYPH_PATHS } from '../../lib/island/glyphs';
import type { ReviewCause, ReviewMood } from '../../lib/island/types';
import { ResourceIcon } from '../ResourceIcon';

export interface ShopSheetTemplateDemolish {
  canDemolish: boolean;
  confirm: boolean;
  onDemolish: () => void;
}

export interface ShopSheetTemplateMetric {
  label: string;
  /** 아이콘 — 상단 HUD 와 같은 코인 SVG (`<ResourceIcon kind="gold" />`) 등 */
  icon?: ReactNode;
  value: string;
  /** 값 뒤 단위 (예: G) */
  unit?: string;
  /** data-stat 값 (예: totalSales) */
  stat?: string;
}

export interface ShopSheetTemplateProductionItem {
  id: string;
  emoji: string;
  name: string;
  timeLabel: string;
  /** 판매가 등 보조 정보 (예: 코인 아이콘 + `2.5K`) */
  subLabel?: ReactNode;
  dataAttrs?: Record<string, string | number>;
}

export interface ShopSheetTemplateLockedItem {
  id: string;
  emoji: string;
  name: string;
  subLabel?: string;
  costLabel: string;
  buttonLabel: string;
  canBuy: boolean;
  onBuy: () => void;
  dataAttrs?: Record<string, string | number>;
}

export interface ShopSheetTemplateRow {
  key: string;
  emoji: string;
  title: string;
  /** 레벨 표시 텍스트 (예: Lv.3 · 없으면 숨김) */
  levelLabel?: string;
  /** 진행/효과 한 줄 (예: 제작 시간 -15% → -28%) */
  effectLabel?: string;
  /** 최고 레벨(MAX) 표시 */
  isMax?: boolean;
  /** 직원 0명 등으로 잠금 */
  locked?: boolean;
  /** 코인 부족 등으로 살 수 없음 */
  canBuy: boolean;
  /** 우측 비용 표시 (코인 아이콘 + 34.8K) — null 이면 MAX 표시 */
  costLabel: string | null;
  /** 우측에 표시할 버튼/뱃지 문구 */
  actionLabel?: string;
  onAct?: () => void;
  disabled?: boolean;
  dataAttrs?: Record<string, string | number>;
  ariaLabel?: string;
}

export interface ShopSheetTemplateReview {
  mood: ReviewMood;
  text: string;
  cause?: ReviewCause;
  sat?: number;
}

export interface ShopSheetTemplateProps {
  id: string;
  className?: string;
  icon: string;
  title: string;
  onClose: () => void;
  demolish?: ShopSheetTemplateDemolish;
  metric: ShopSheetTemplateMetric;
  production: {
    title: string;
    staffLabel: string;
    /** 2027-01-02 텍스트 최소화 — 헤더는 아이콘+숫자만 (예: 🧑‍🍳 2). 없으면 title·staffLabel 글자 */
    staffIcon?: string;
    staffCount?: number;
    items: ShopSheetTemplateProductionItem[];
    emptyLabel?: string;
    /** 생산 능력 잠금 안내 (직원 0명 등) */
    locked?: boolean;
    lockedLabel?: string;
  };
  upgrades: {
    title: string;
    rows: ShopSheetTemplateRow[];
  };
  locked: {
    title: string;
    items: ShopSheetTemplateLockedItem[];
    hint?: string;
  };
  reviews: {
    count: number;
    /** 건수 표시 (i18n: '{n}건' → '3건') */
    countLabel: string;
    ratingLabel: string;
    toggleLabel: string;
    collapseLabel: string;
    title: string;
    emptyLabel: string;
    items: ShopSheetTemplateReview[];
    defaultOpen?: boolean;
  };
  /** 잠금 안내 문구 (직원 0명 등) */
  lockNote?: string;
}

const MOOD_FACE: Record<ReviewMood, string> = { love: '😍', ok: '😐', bad: '😤' };
const CAUSE_LABEL: Record<ReviewCause, string> = {
  queue: '대기줄 탓',
  soldout: '품절 탓',
  trash: '쓰레기 탓',
  ingredient: '식자재 탓',
  skill: '직원 스킬 부족',
  other: '기타',
};

function TemplateDemolishButton({ demolish }: { demolish: ShopSheetTemplateDemolish }) {
  const { t } = useI18n();
  if (!demolish.canDemolish) return null;
  const label = demolish.confirm ? t('정말 철거할까요?') : t('철거');
  return (
    <button
      type="button"
      className={`isl-demolish-btn${demolish.confirm ? ' is-confirm' : ''}`}
      aria-label={label}
      title={label}
      onClick={demolish.onDemolish}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {DEMOLISH_GLYPH_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {demolish.confirm ? <span>{label}</span> : null}
    </button>
  );
}

export function ShopSheetTemplate({
  id,
  className,
  icon,
  title,
  onClose,
  demolish,
  metric,
  production,
  upgrades,
  locked,
  reviews,
  lockNote,
}: ShopSheetTemplateProps) {
  const { t } = useI18n();
  const [reviewsOpen, setReviewsOpen] = useState(!!reviews.defaultOpen);
  const reviewTitleId = `${id}-reviews`;

  return (
    <section className={`isl-tray isl-shop isl-shop-tpl${className ? ` ${className}` : ''}`} aria-labelledby={id} data-shop-template="1">
      <div className="isl-tray-head isl-tpl-head">
        <div className="isl-sheet-titles">
          <h3 id={id}>
            <span className="isl-tpl-head-ico" aria-hidden="true">{icon}</span>
            <span className="isl-tpl-head-name">{title}</span>
          </h3>
        </div>
        <div className="isl-sheet-headr">
          {/* 2027-01-02 — 누적 매출은 헤더 우측 슬림 칩(22px). 본문 맨 위 배너에서 옮겨 팝업을 더 쓸어 준다 */}
          <div
            className="isl-tpl-metric"
            data-stat={metric.stat ?? 'totalSales'}
            data-tpl-metric={metric.stat ?? 'totalSales'}
            aria-label={`${metric.label} ${metric.value}${metric.unit ?? ''}`}
            title={metric.label}
          >
            <span className="isl-tpl-metric-label">{metric.label}</span>
            <b className="isl-tpl-metric-value" data-tpl-metric-value="1">
              {metric.icon ? <span className="isl-tpl-metric-ico" aria-hidden="true">{metric.icon}</span> : null}
              <span>{metric.value}</span>
              {metric.unit ? <small>{metric.unit}</small> : null}
            </b>
          </div>
          {demolish ? <TemplateDemolishButton demolish={demolish} /> : null}
          <button className="icon-btn sheet-close is-icon" type="button" aria-label={t('닫기')} title={t('닫기')} onClick={onClose} data-tpl-close="1">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div className="isl-tray-body isl-tpl-body">

        {/* ② 생산 능력 — 🧑‍🍳 N + 해금된 메뉴 카드(아이콘 + ⏱시간 + 코인 가격) */}
        <section className="isl-tpl-section isl-tpl-production" data-tpl-section="production" data-cafe-production="1">
          <header className="isl-tpl-sec-head">
            {production.staffCount !== undefined ? (
              <h4 className="isl-tpl-sec-title" aria-label={`${production.title} · ${production.staffLabel}`} title={`${production.title} · ${production.staffLabel}`}>
                <span className="isl-tpl-staff-pill" data-cafe-staff-count={production.staffLabel}>
                  <span aria-hidden="true">{production.staffIcon ?? '🧑‍🍳'}</span>
                  <b>{production.staffCount}</b>
                </span>
              </h4>
            ) : (
              <h4 className="isl-tpl-sec-title">{production.title}</h4>
            )}
          </header>
          {production.locked ? (
            <p className="isl-tpl-lock-note" role="status" data-tpl-production-locked="1">
              <span aria-hidden="true">🔒</span> {production.lockedLabel ?? production.emptyLabel ?? ''}
            </p>
          ) : production.items.length === 0 ? (
            <p className="isl-tpl-empty">{production.emptyLabel ?? ''}</p>
          ) : (
            <ul className="isl-tpl-prod-grid">
              {production.items.map((item) => (
                <li
                  key={item.id}
                  className="isl-tpl-prod-card is-active"
                  data-cafe-menu={item.id}
                  data-unlocked="1"
                  {...item.dataAttrs}
                >
                  <span className="isl-tpl-prod-emoji" aria-hidden="true">{item.emoji}</span>
                  <b className="isl-tpl-prod-name">{item.name}</b>
                  <span className="isl-tpl-prod-time" data-cafe-prod-time={item.timeLabel} aria-label={`${t('제작 시간')} ${item.timeLabel}`}><span aria-hidden="true">⏱</span> {item.timeLabel}</span>
                  {item.subLabel ? <small className="isl-tpl-prod-sub">{item.subLabel}</small> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ③ 직원 · 강화 카드 (코인 G 전용) */}
        <section className="isl-tpl-section isl-tpl-upgrades" data-tpl-section="upgrades" data-cafe-upgrades="1">
          <header className="isl-tpl-sec-head">
            <h4 className="isl-tpl-sec-title">{upgrades.title}</h4>
          </header>
          {lockNote ? (
            <p className="isl-tpl-lock-note" role="status" data-cafe-lock-note="1">
              <span aria-hidden="true">🔒</span> {lockNote}
            </p>
          ) : null}
          <ul className="isl-tpl-row-list">
            {upgrades.rows.map((row) => {
              const lockedRow = !!row.locked;
              const isMax = !!row.isMax;
              // 2027-01-02 — "눌러도 아무 반응이 없다" 수정: 잠금·MAX·코인 부족은 네이티브 disabled 로 막지 않는다(소프트 비활성).
              //   모양은 그대로 흐리게/MAX 로 두고, 탭하면 핸들러가 이유를 토스트로 띄운다
              //   ("직원을 먼저 고용해 주세요" · "최고" · "코인이 부족해요" · "직원 가득 참")
              const softBlocked = lockedRow || isMax || !row.canBuy;
              const disabled = row.disabled === true;
              const cls = `isl-tpl-row${lockedRow ? ' is-locked' : isMax ? ' is-max' : row.canBuy ? ' is-on' : ' is-off'}`;
              return (
                <li key={row.key} className="isl-tpl-row-li">
                  <button
                    type="button"
                    className={cls}
                    data-tpl-row={row.key}
                    data-tpl-soft-blocked={softBlocked ? '1' : undefined}
                    disabled={disabled}
                    aria-disabled={disabled || softBlocked}
                    aria-label={row.ariaLabel}
                    onClick={() => {
                      if (!disabled) row.onAct?.();
                    }}
                    {...row.dataAttrs}
                  >
                    <span className="isl-tpl-row-emoji" aria-hidden="true">{row.emoji}</span>
                    <span className="isl-tpl-row-mid">
                      <b className="isl-tpl-row-title">
                        {row.title}
                        {row.levelLabel ? <small className="isl-tpl-row-lv"> {row.levelLabel}</small> : null}
                      </b>
                      {row.effectLabel ? <small className="isl-tpl-row-effect">{row.effectLabel}</small> : null}
                    </span>
                    <span
                      className={`isl-tpl-row-cost${isMax ? ' is-max' : lockedRow ? ' is-locked' : row.canBuy ? '' : ' is-short'}`}
                      data-tpl-row-cost={row.costLabel ?? 'MAX'}
                    >
                      {isMax ? (
                        'MAX'
                      ) : lockedRow ? (
                        '🔒'
                      ) : (
                        <>
                          {row.actionLabel ? <span className="isl-tpl-row-action">{row.actionLabel}</span> : null}
                          {row.costLabel ? (
                            <span className="isl-tpl-row-cost-num">
                              <ResourceIcon kind="gold" size={13} />
                              <span>{row.costLabel}</span>
                            </span>
                          ) : null}
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ④ 미해금 메뉴 — 흐린 메뉴 아이콘 + 🔒 + 코인 가격 버튼 (글자 최소화) */}
        {locked.items.length > 0 ? (
          <section className="isl-tpl-section isl-tpl-locked" data-tpl-section="locked" data-cafe-locked="1" aria-label={locked.title}>
            <ul className="isl-tpl-locked-grid">
              {locked.items.map((item) => (
                <li key={item.id} className="isl-tpl-locked-card" data-cafe-menu={item.id} data-unlocked="0" {...item.dataAttrs}>
                  <span className="isl-tpl-locked-ico" aria-hidden="true">
                    <span className="isl-tpl-prod-emoji is-dim">{item.emoji}</span>
                    <i className="isl-tpl-lock">🔒</i>
                  </span>
                  <span className="isl-tpl-locked-mid">
                    <b className="isl-tpl-prod-name">{item.name}</b>
                    <small className="isl-tpl-locked-cost" data-unlock-cost-label={item.costLabel}>
                      <ResourceIcon kind="gold" size={12} />
                      <span>{item.costLabel}</span>
                    </small>
                  </span>
                  <button
                    type="button"
                    className={item.canBuy ? 'isl-tpl-unlock-btn' : 'isl-tpl-unlock-btn is-off'}
                    data-unlock-menu={item.id}
                    disabled={!item.canBuy}
                    aria-disabled={!item.canBuy}
                    aria-label={`${item.buttonLabel} ${item.name} · ${item.costLabel}`}
                    title={item.buttonLabel}
                    onClick={() => {
                      if (item.canBuy) item.onBuy();
                    }}
                  >
                    <ResourceIcon kind="gold" size={13} />
                    <b>{item.costLabel}</b>
                  </button>
                </li>
              ))}
            </ul>
            {locked.hint ? <p className="isl-tpl-hint">{locked.hint}</p> : null}
          </section>
        ) : null}

        {/* ⑤ 리뷰 — ★ 평점 (건수) + 화살표 토글 하나로 (기본 접힘) */}
        <section className="isl-tpl-section isl-tpl-reviews" data-tpl-section="reviews" data-cafe-reviews="1">
          <button
            type="button"
            className={reviewsOpen ? 'isl-tpl-review-toggle is-open' : 'isl-tpl-review-toggle'}
            aria-expanded={reviewsOpen}
            aria-controls={reviewTitleId}
            aria-label={`${reviewsOpen ? reviews.collapseLabel : reviews.toggleLabel} ${reviews.ratingLabel} (${reviews.countLabel})`}
            title={reviewsOpen ? reviews.collapseLabel : reviews.toggleLabel}
            data-cafe-reviews-toggle="1"
            onClick={() => setReviewsOpen((open) => !open)}
          >
            <span className="isl-tpl-review-star" aria-hidden="true">★</span>
            <b className="isl-tpl-review-rating" data-cafe-rating={reviews.ratingLabel}>{reviews.ratingLabel}</b>
            <span className="isl-tpl-review-count">({reviews.count})</span>
            <span className={reviewsOpen ? 'isl-tpl-review-caret is-open' : 'isl-tpl-review-caret'} aria-hidden="true">▾</span>
          </button>
          {reviewsOpen ? (
            <div id={reviewTitleId} className="isl-tpl-review-body" data-cafe-reviews-open="1" aria-label={reviews.title}>
              {reviews.items.length > 0 ? (
                <ul className="isl-reviews">
                  {reviews.items.map((review, index) => (
                    <li key={index} className={`isl-review is-${review.mood}`}>
                      <span className="isl-review-face" aria-hidden="true">{MOOD_FACE[review.mood]}</span>
                      <span className="isl-review-text">
                        {t(review.text)}
                        {review.sat !== undefined ? <b className="isl-review-sat"> {review.sat}/10</b> : null}
                        {review.cause ? <small className="isl-review-cause"> · {t(CAUSE_LABEL[review.cause])}</small> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="isl-tpl-empty">
                  <span aria-hidden="true">💬</span> {reviews.emptyLabel}
                </p>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </section>
  );
}
