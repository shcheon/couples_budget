import { useState, type ReactNode } from 'react';
import DragSheet from './DragSheet';
import { IconClose } from './Icons';
import { useI18n } from '../lib/i18n';
import {
  ACTS,
  CAFE,
  CHANNELS,
  EXPANSION,
  GRADES,
  ISLAND_STATE,
  REVIEWS,
  SETTLE,
  SHOPS,
  SKILLS,
  skillUpCost,
  type DummyReview,
  type DummyShop,
  type IslandSkill,
} from '../lib/island/dummy';

/**
 * 봉봉 아일랜드 Phase 3 — 시트·팝업 화면 (더미 데이터만, GDD §13-2).
 *
 * 아래에서 올라오는 바텀시트(DragSheet 재사용)로 건설·직원·마케팅·확장·가게 관리·하루 정산·미리보기를 그린다.
 * 모든 수치·목록은 `src/lib/island/dummy.ts` 의 더미 값이고, 액션 단추는 `onToast` 로
 * "다음 단계에서 실제로 동작해요" 한 줄만 띄운다. 실제 구매·고용·레벨업·저장은 없다.
 * 시트는 손잡이·제목 줄뿐 아니라 내용을 아래로 쓸어도(맨 위일 때) 닫히고, 바깥(backdrop) 탭·× 로도 닫힌다.
 */

interface SheetProps {
  onClose: () => void;
  /** 더미 액션 단추 → 한 줄 토스트 */
  onToast: (text: string) => void;
}

const fmt = (n: number) => n.toLocaleString('ko-KR');

const SKILL_ORDER: IslandSkill[] = ['cook', 'speed', 'service'];

/* ---------- 공용 껍데기 — 기존 .sheet-wrap · .sheet · DragSheet 그대로 ---------- */

interface IslandSheetProps {
  id: string;
  title: string;
  sub?: string;
  /** 시트마다 다른 폭·높이 조정용 클래스 */
  className?: string;
  onClose: () => void;
  /** 제목 줄 오른쪽(닫기 옆)에 두는 것 — 평점 알약 등 */
  headRight?: ReactNode;
  children: ReactNode;
}

function IslandSheet({ id, title, sub, className, onClose, headRight, children }: IslandSheetProps) {
  const { t } = useI18n();
  return (
    <div className="sheet-wrap isl-sheet-wrap">
      <button className="backdrop" type="button" aria-label={t('닫기')} onClick={onClose} />
      <DragSheet
        className={`sheet isl-sheet${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClose={onClose}
        swipeDownAnywhere
      >
        <div className="grip" />
        <div className="sheet-head isl-sheet-head">
          <div className="isl-sheet-titles">
            <h3 id={id}>{title}</h3>
            {sub ? <p className="isl-sheet-sub">{sub}</p> : null}
          </div>
          <div className="isl-sheet-headr">
            {headRight}
            <button
              className="icon-btn sheet-close is-icon"
              type="button"
              aria-label={t('닫기')}
              title={t('닫기')}
              onClick={onClose}
            >
              <IconClose />
            </button>
          </div>
        </div>
        <div className="sheet-body isl-sheet-body">{children}</div>
      </DragSheet>
    </div>
  );
}

/* ---------- 건물 비용 칩 (건설·확장 공용) ---------- */

function CostChips({ shop }: { shop: DummyShop }) {
  const { t } = useI18n();
  if (shop.owned) return <span className="isl-cost-chip is-own">{t('시작 기본 제공')}</span>;
  return (
    <>
      {shop.coin > 0 ? <span className="isl-cost-chip is-coin">{fmt(shop.coin)}G</span> : null}
      {shop.wood ? <span className="isl-cost-chip">{t('목재')} {shop.wood}</span> : null}
      {shop.stone ? <span className="isl-cost-chip">{t('돌')} {shop.stone}</span> : null}
      {shop.steel ? <span className="isl-cost-chip">{t('강철')} {shop.steel}</span> : null}
      {shop.glass ? <span className="isl-cost-chip">{t('유리')} {shop.glass}</span> : null}
    </>
  );
}

/* ---------- 한줄 리뷰 목록 (가게 관리·하루 정산 공용) ---------- */

const MOOD_FACE: Record<DummyReview['mood'], string> = { love: '😍', ok: '😐', bad: '😤' };

function ReviewList({ items }: { items: DummyReview[] }) {
  const { t } = useI18n();
  return (
    <ul className="isl-reviews">
      {items.map((review, index) => (
        <li key={index} className={`isl-review is-${review.mood}`}>
          <span className="isl-review-face" aria-hidden="true">{MOOD_FACE[review.mood]}</span>
          <span className="isl-review-text">{t(review.text)}</span>
        </li>
      ))}
    </ul>
  );
}

/* ==========================================================================
   ① 건설 시트 — 1막/2막/3막 탭 · 건물 목록 · 비용 (더미)
   ========================================================================== */

export function BuildSheet({ onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const [act, setAct] = useState<1 | 2 | 3>(1);
  const info = ACTS[act];
  const shops = SHOPS.filter((shop) => shop.act === act);
  // 지금 섬은 Lv.1 (더미) — 2막(Lv.3~) · 3막(Lv.5~)은 아직 잠김
  const locked = ISLAND_STATE.level < info.unlockLv;

  return (
    <IslandSheet
      id="islBuildTitle"
      title={t('건설')}
      sub={t('짓고 싶은 건물을 골라요 · 수치는 더미')}
      className="isl-build"
      onClose={onClose}
    >
      <div className="isl-tabs" role="tablist" aria-label={t('막 고르기')}>
        {([1, 2, 3] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={act === key}
            className={act === key ? 'isl-tab is-on' : 'isl-tab'}
            onClick={() => setAct(key)}
          >
            {t(ACTS[key].label)}
            {ISLAND_STATE.level < ACTS[key].unlockLv ? <span className="isl-tab-lock" aria-hidden="true">🔒</span> : null}
          </button>
        ))}
      </div>

      <p className="isl-act-theme">
        <b>{t(info.theme)}</b>
        <span>{info.levels}</span>
      </p>

      {locked ? (
        <p className="isl-lock-note">
          <span aria-hidden="true">🔒</span>
          {t('섬 Lv.{lv}에 열려요 · 지금은 Lv.{cur} {size}', {
            lv: info.unlockLv,
            cur: ISLAND_STATE.level,
            size: '12×12',
          })}
        </p>
      ) : null}

      <ul className={locked ? 'isl-build-list is-locked' : 'isl-build-list'}>
        {shops.map((shop) => (
          <li key={shop.id} className="isl-build-card">
            <span className="isl-shop-emoji" aria-hidden="true">{shop.emoji}</span>
            <div className="isl-build-mid">
              <div className="isl-build-top">
                <b className="isl-build-name">{t(shop.name)}</b>
                <span className="isl-size-pill">{shop.size}</span>
              </div>
              <div className="isl-build-cost">
                <CostChips shop={shop} />
              </div>
              <p className="isl-build-meta">
                {`${t('단가')} ${shop.price}G · ${
                  shop.stay ? t('1박 체류') : t('{n}초', { n: shop.sec ?? 0 })
                } · ${t('수용')} ${t(shop.capacityKey, { n: shop.capacity })} · ${t('주력')} ${shop.skill
                  .map((key) => t(SKILLS[key].name))
                  .join('+')}`}
              </p>
            </div>
            {shop.owned ? (
              <span className="isl-own-pill">{t('영업 중')}</span>
            ) : locked ? (
              <span className="isl-lock-pill">Lv.{info.unlockLv}</span>
            ) : (
              <button
                type="button"
                className="isl-mini-btn"
                onClick={() => onToast(t('다음 단계에서 실제로 동작해요'))}
              >
                {t('짓기')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </IslandSheet>
  );
}

/* ==========================================================================
   ② 직원 시트 — 가게별 직원 · 스킬 3축 (더미)
   ========================================================================== */

export function StaffSheet({ onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const toast = () => onToast(t('다음 단계에서 실제로 동작해요'));

  return (
    <IslandSheet
      id="islStaffTitle"
      title={t('직원')}
      sub={t('가게마다 전용 직원이 있어요 · 스킬을 올리면 만족도가 좋아져요')}
      className="isl-staff"
      onClose={onClose}
    >
      <section className="isl-card isl-staff-shop" aria-label={t('테이크아웃 카페')}>
        <header className="isl-staff-head">
          <span className="isl-shop-emoji" aria-hidden="true">🥤</span>
          <div className="isl-staff-title">
            <b>{t('테이크아웃 카페')}</b>
            <span>{t('직원 {n}/{max}', { n: CAFE.staffCount, max: CAFE.staffMax })}</span>
          </div>
          <span className="isl-rating" aria-label={`${t('가게 평판')} ${CAFE.rating}`}>★ {CAFE.rating}</span>
        </header>

        <div className="isl-staff-row">
          <span className="isl-staff-face" aria-hidden="true">🧑‍🍳</span>
          <div className="isl-staff-skills">
            {SKILL_ORDER.map((key) => {
              const lv = CAFE.staff[key];
              const cost = skillUpCost(lv);
              const maxed = lv >= 10;
              return (
                <div key={key} className="isl-skill-row">
                  <span className="isl-skill-ico" aria-hidden="true">{SKILLS[key].emoji}</span>
                  <span className="isl-skill-name">
                    {t(SKILLS[key].name)}
                    {CAFE.mainSkill === key ? <em className="isl-main-tag">{t('주력')}</em> : null}
                  </span>
                  <span className="isl-skill-bar" aria-hidden="true">
                    {Array.from({ length: 10 }, (_, index) => (
                      <i key={index} className={index < lv ? 'is-on' : undefined} />
                    ))}
                  </span>
                  <b className="isl-skill-lv">Lv.{lv}</b>
                  {maxed ? (
                    <span className="isl-skill-max">{t('최고')}</span>
                  ) : (
                    <button
                      type="button"
                      className="isl-skill-up"
                      onClick={toast}
                      aria-label={t('{skill} 스킬업 {cost}G', { skill: t(SKILLS[key].name), cost: fmt(cost) })}
                    >
                      ↑ {fmt(cost)}G
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <button type="button" className="isl-btn is-ghost isl-hire-btn" onClick={toast}>
          {t('직원 고용 · {cost}G', { cost: fmt(CAFE.hireCost) })}
        </button>
      </section>

      <p className="isl-note">
        <span aria-hidden="true">🏪</span>
        {t('새 가게를 지으면 그 가게 전용 직원을 따로 고용해요 · 가게당 최대 3명')}
      </p>
    </IslandSheet>
  );
}

/* ==========================================================================
   ③ 마케팅 시트 — 전단지 · SNS · 인플루언서 · 크루즈 제휴 4채널 카드 (더미)
   ========================================================================== */

export function MarketingSheet({ onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const toast = () => onToast(t('다음 단계에서 실제로 동작해요'));

  return (
    <IslandSheet
      id="islMktTitle"
      title={t('마케팅')}
      sub={t('광고는 손님 수를 배수로 늘려요 · 준비가 됐을 때 쓰면 좋아요')}
      className="isl-mkt"
      onClose={onClose}
    >
      <ul className="isl-mkt-list">
        {CHANNELS.map((channel) => (
          <li key={channel.id} className={`isl-mkt-card tone-${channel.tone}`}>
            <span className="isl-mkt-ico" aria-hidden="true">{channel.emoji}</span>
            <div className="isl-mkt-mid">
              <div className="isl-mkt-top">
                <b className="isl-mkt-name">{t(channel.name)}</b>
                <span className="isl-cost-chip is-coin">{fmt(channel.cost)}G</span>
              </div>
              <p className="isl-mkt-effect">{t(channel.effect)}</p>
              <div className="isl-mkt-foot">
                <span className="isl-mkt-term">{t(channel.term)}</span>
                <button type="button" className="isl-mini-btn" onClick={toast}>
                  {t('홍보 시작')}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </IslandSheet>
  );
}

/* ==========================================================================
   ④ 확장 시트 — 현재 Lv.1 12×12 → 다음 Lv.2 16×16 비용·조건 (더미)
   ========================================================================== */

export function ExpandSheet({ onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const toast = () => onToast(t('다음 단계에서 실제로 동작해요'));
  const cur = EXPANSION[0];
  const next = EXPANSION[1];

  return (
    <IslandSheet
      id="islExpandTitle"
      title={t('확장')}
      sub={t('섬을 넓히면 새 가게와 풍경이 열려요')}
      className="isl-expand"
      onClose={onClose}
    >
      <div className="isl-exp-compare">
        <div className="isl-exp-side is-cur">
          <span className="isl-exp-tag">{t('지금')}</span>
          <b>Lv.{cur.lv} {t(cur.name)}</b>
          <span className="isl-exp-size">{cur.size}</span>
          <span className="isl-exp-tiles">{t('{n}칸', { n: fmt(cur.tiles) })}</span>
        </div>
        <span className="isl-exp-arrow" aria-hidden="true">→</span>
        <div className="isl-exp-side is-next">
          <span className="isl-exp-tag">{t('다음')}</span>
          <b>Lv.{next.lv} {t(next.name)}</b>
          <span className="isl-exp-size">{next.size}</span>
          <span className="isl-exp-tiles">{t('{n}칸', { n: fmt(next.tiles) })}</span>
        </div>
      </div>

      <section className="isl-card">
        <h4 className="isl-sec-title">{t('확장 비용')}</h4>
        <div className="isl-build-cost isl-exp-cost">
          <span className="isl-cost-chip is-coin">{fmt(next.coin)}G</span>
          {next.wood ? <span className="isl-cost-chip">{t('목재')} {next.wood}</span> : null}
          {next.stone ? <span className="isl-cost-chip">{t('돌')} {next.stone}</span> : null}
        </div>
        <ul className="isl-cond">
          <li>
            <span>{t('코인 {cost}G · 보유 {have}G', { cost: fmt(next.coin), have: ISLAND_STATE.coin })}</span>
            <i aria-hidden="true">✓</i>
          </li>
          <li>
            <span>{t('목재 {wood} · 돌 {stone} · 보유 자재 {have}', { wood: next.wood ?? 0, stone: next.stone ?? 0, have: ISLAND_STATE.material })}</span>
            <i aria-hidden="true">✓</i>
          </li>
        </ul>
      </section>

      <section className="isl-card isl-exp-opens">
        <h4 className="isl-sec-title">{t('새로 열리는 것')}</h4>
        <p>{t(next.opens ?? '')}</p>
        <p className="isl-exp-keep">{t('기존 배치는 섬 중앙 그대로 유지돼요')}</p>
      </section>

      <button type="button" className="isl-btn is-primary isl-block-btn" onClick={toast}>
        {t('확장하기 · {cost}G', { cost: fmt(next.coin) })}
      </button>

      <h4 className="isl-sec-title is-exp-roadmap-title">{t('확장 단계')}</h4>
      <ol className="isl-exp-list">
        {EXPANSION.map((step) => (
          <li
            key={step.lv}
            className={step.lv === cur.lv ? 'is-cur' : step.lv === next.lv ? 'is-next' : undefined}
          >
            <span className="isl-exp-lv">Lv.{step.lv}</span>
            <span className="isl-exp-name">{t(step.name)}</span>
            <span className="isl-exp-sz">{step.size}</span>
          </li>
        ))}
      </ol>
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑤ 가게 관리 시트 — 테이크아웃 카페 탭 시 열림 (더미)
   ========================================================================== */

export function ShopSheet({ onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const toast = () => onToast(t('다음 단계에서 실제로 동작해요'));
  const restStock = CAFE.stockCap - CAFE.stockTotal;

  return (
    <IslandSheet
      id="islShopTitle"
      title={`${t(CAFE.name)} Lv.${CAFE.level}`}
      className="isl-shop"
      onClose={onClose}
      headRight={
        <span className="isl-rating" aria-label={`${t('가게 평판')} ${CAFE.rating}`}>★ {CAFE.rating}</span>
      }
    >
      {/* 대기 · 오늘 매출 */}
      <div className="isl-shop-stats">
        <div className="isl-stat">
          <span>{t('대기')}</span>
          <b>{t('{n}명', { n: CAFE.waiting })}</b>
        </div>
        <div className="isl-stat">
          <span>{t('오늘 매출')}</span>
          <b>{CAFE.todaySales}G</b>
        </div>
      </div>

      {/* 직원 스킬 3축 + 고용 */}
      <section className="isl-shop-block">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('직원 스킬')}</h4>
          <button type="button" className="isl-chip-btn" onClick={toast}>{t('고용 +')}</button>
        </div>
        <div className="isl-skill-pills">
          {SKILL_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              className={CAFE.mainSkill === key ? 'isl-skill-pill is-main' : 'isl-skill-pill'}
              onClick={toast}
            >
              <span aria-hidden="true">{SKILLS[key].emoji}</span>
              <span>{t(SKILLS[key].name)}</span>
              <b>Lv.{CAFE.staff[key]}</b>
            </button>
          ))}
        </div>
      </section>

      {/* 재고 게이지 — 등급별 색 */}
      <section className="isl-shop-block">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('재고')}</h4>
          <b className="isl-stock-count">{t('{n}/{max}칸', { n: CAFE.stockTotal, max: CAFE.stockCap })}</b>
        </div>
        <div
          className="isl-stock-bar"
          role="img"
          aria-label={t('재고 {n}/{max}칸', { n: CAFE.stockTotal, max: CAFE.stockCap })}
        >
          {GRADES.map((grade, index) => (
            <span
              key={grade.id}
              className={`isl-stock-seg is-${grade.id}`}
              style={{ flexGrow: CAFE.stockByGrade[index], background: grade.color }}
            />
          ))}
          {restStock > 0 ? <span className="isl-stock-seg is-rest" style={{ flexGrow: restStock }} /> : null}
        </div>
        <ul className="isl-stock-legend">
          {GRADES.map((grade, index) => (
            <li key={grade.id}>
              <i style={{ background: grade.color }} aria-hidden="true" />
              {grade.emoji} {t(grade.name)} <b>{CAFE.stockByGrade[index]}</b>
            </li>
          ))}
        </ul>
      </section>

      {/* 식자재 등급별 구매 */}
      <section className="isl-shop-block">
        <h4 className="isl-sec-title">{t('식자재 구매')}</h4>
        <div className="isl-grade-grid">
          {GRADES.map((grade) => (
            <button
              key={grade.id}
              type="button"
              className={`isl-grade is-${grade.id}`}
              onClick={toast}
              aria-label={`${t(grade.name)} ${t('1칸 구매')} ${grade.price}G`}
            >
              <span className="isl-grade-emoji" aria-hidden="true">{grade.emoji}</span>
              <span className="isl-grade-name">{t(grade.name)}</span>
              <b className="isl-grade-price">{grade.price}G</b>
            </button>
          ))}
        </div>
        <div className="isl-fresh">
          <span className="isl-fresh-label">
            {t('신선도')} <b>D-{CAFE.freshnessDaysLeft}</b>
          </span>
          <span className="isl-fresh-bar" aria-hidden="true">
            {Array.from({ length: CAFE.freshnessSpan }, (_, index) => (
              <i key={index} className={index < CAFE.freshnessDaysLeft ? 'is-on' : undefined} />
            ))}
          </span>
          <span className="isl-chip is-off">{t('자동 발주 · Lv.3 해금')}</span>
        </div>
      </section>

      {/* 레벨업 · 리뷰 보기 */}
      <div className="isl-shop-acts">
        <button type="button" className="isl-btn is-primary" onClick={toast}>
          {t('레벨업 {cost}', { cost: `${fmt(CAFE.levelUpCost)}G` })}
        </button>
        <button
          type="button"
          className="isl-btn is-ghost"
          aria-expanded={reviewsOpen}
          aria-controls="islShopReviews"
          onClick={() => setReviewsOpen((open) => !open)}
        >
          {reviewsOpen ? t('리뷰 접기') : t('리뷰 보기')}
        </button>
      </div>
      {reviewsOpen ? (
        <section id="islShopReviews" className="isl-shop-reviews">
          <h4 className="isl-sec-title">{t('최근 리뷰')}</h4>
          <ReviewList items={REVIEWS} />
        </section>
      ) : null}
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑥ 하루 정산 시트 — 02:00 취침 전 정산 영수증 (더미)
   ========================================================================== */

export function SettleSheet({ onClose, onToast }: SheetProps) {
  const { t } = useI18n();

  return (
    <IslandSheet
      id="islSettleTitle"
      title={t(SETTLE.title)}
      sub={t(SETTLE.sub)}
      className="isl-settle"
      onClose={onClose}
    >
      <dl className="isl-receipt">
        <div>
          <dt>{t('매출')}</dt>
          <dd>{SETTLE.revenue}G</dd>
        </div>
        <div>
          <dt>{t('광고비')}</dt>
          <dd className="is-minus">-{SETTLE.adSpend}G</dd>
        </div>
        <div className="is-total">
          <dt>{t('순이익')}</dt>
          <dd>{SETTLE.net}G</dd>
        </div>
      </dl>

      <h4 className="isl-sec-title">{t('리뷰 하이라이트')}</h4>
      <ReviewList items={REVIEWS.slice(0, 3)} />

      <button
        type="button"
        className="isl-btn is-primary isl-block-btn"
        onClick={() => {
          onClose();
          onToast(t('다음 단계에서 실제로 동작해요'));
        }}
      >
        {t('다음 날 시작')}
      </button>
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑦ 미리보기 시트 — Phase 3 팝업(정산 · 축제 배너 · 엔딩)을 먼저 열어 보는 작은 메뉴
   ========================================================================== */

export type PreviewKind = 'settle' | 'festival' | 'ending';

const PREVIEWS: { kind: PreviewKind; emoji: string; name: string; desc: string }[] = [
  { kind: 'settle', emoji: '🧾', name: '하루 정산 시트', desc: '02:00 취침 전에 뜨는 하루 정산' },
  { kind: 'festival', emoji: '🌸', name: '축제 배너', desc: '캔버스 위에 뜨는 계절 축제 알림' },
  { kind: 'ending', emoji: '🏆', name: '엔딩 성적표', desc: '엔딩 조건을 채우면 뜨는 성적표' },
];

export function PreviewSheet({ onClose, onPick }: { onClose: () => void; onPick: (kind: PreviewKind) => void }) {
  const { t } = useI18n();
  return (
    <IslandSheet
      id="islPreviewTitle"
      title={t('미리보기')}
      sub={t('Phase 3에서 만든 화면을 먼저 열어 봐요')}
      className="isl-preview"
      onClose={onClose}
    >
      <ul className="isl-preview-list">
        {PREVIEWS.map((item) => (
          <li key={item.kind}>
            <button type="button" className="isl-preview-item" onClick={() => onPick(item.kind)}>
              <span className="isl-preview-emoji" aria-hidden="true">{item.emoji}</span>
              <span className="isl-preview-text">
                <b>{t(item.name)}</b>
                <small>{t(item.desc)}</small>
              </span>
              <span className="isl-preview-go" aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </IslandSheet>
  );
}
