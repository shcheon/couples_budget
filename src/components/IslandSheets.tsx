import { useState, type ReactNode } from 'react';
import DragSheet from './DragSheet';
import { IconClose } from './Icons';
import { useI18n } from '../lib/i18n';
import {
  ACTS,
  CHANNELS,
  EXPANSION,
  GRADES,
  SHOPS,
  SKILLS,
  skillUpCost,
  type DummyShop,
  type IslandSkill,
} from '../lib/island/dummy';
import { SEASON_LABEL_KEYS } from '../lib/island/initialState';
import { LANDSCAPE_SPECS, MATERIAL_PRICES, type MaterialKey } from '../lib/island/build';
import {
  CAFE_RULES,
  findCafe,
  formatNumber as fmt,
  formatRating,
  shopRating,
  staffForShop,
  stockSummary,
  totalTodaySales,
} from '../lib/island/selectors';
import type { BuildingKind, IslandState, ReviewMood } from '../lib/island/types';

/**
 * 봉봉 아일랜드 Phase 4 — 시트·팝업 화면 (GDD §13-2).
 *
 * Phase 3 에서 더미로 그렸던 시트의 숫자를 이제 실제 `IslandState` 에서 읽는다:
 *  - 건설: 섬 레벨·크기(`state.island`), 이미 지어진 가게(`state.buildings`)
 *  - 직원: 카페 소속 직원과 스킬 3축(`state.staff`), 가게 평판(`state.reputation`)
 *  - 마케팅: 보유 코인(`state.resources`)
 *  - 확장: 현재 섬 레벨·크기와 보유 코인·목재·돌
 *  - 가게 관리: 카페 레벨·대기·오늘 매출, 직원 스킬, 재고 등급·신선도, 리뷰 로그(`state.reviews`)
 * 가게 목록·비용·등급 같은 GDD 확정값은 `dummy.ts` 의 정적 목록 그대로다.
 * 액션 단추는 여전히 `onToast` 로 "다음 단계에서 실제로 동작해요" 한 줄만 띄운다
 * (구매·고용·레벨업·건설 로직은 Phase 5 이후).
 *
 * 미리보기 시트에는 '새 게임(초기화)' 항목과 확인 팝업을 둔다 — 확인하면 저장을 지우고
 * 초기 상태로 돌아간다.
 */

interface SheetProps {
  state: IslandState;
  onClose: () => void;
  /** 더미 액션 단추 → 한 줄 토스트 */
  onToast: (text: string) => void;
}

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

function CostChips({ shop, owned }: { shop: DummyShop; owned: boolean }) {
  const { t } = useI18n();
  if (owned || shop.owned) return <span className="isl-cost-chip is-own">{t('시작 기본 제공')}</span>;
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

const MOOD_FACE: Record<ReviewMood, string> = { love: '😍', ok: '😐', bad: '😤' };

function ReviewList({ items }: { items: { mood: ReviewMood; text: string }[] }) {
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
   ① 건설 시트 — 1막/2막/3막 탭 · 건물 목록 · 비용 (섬 상태에서 레벨·소유 읽기)
   ========================================================================== */

export function BuildSheet({
  state,
  onClose,
  onToast,
  onPickBuild,
  onBuyMaterial,
  onEditMode,
}: SheetProps & {
  onPickBuild: (kind: BuildingKind) => void;
  onBuyMaterial: (material: MaterialKey) => void;
  onEditMode: () => void;
}) {
  const { t } = useI18n();
  void onToast;
  const [act, setAct] = useState<1 | 2 | 3>(1);
  const info = ACTS[act];
  const shops = SHOPS.filter((shop) => shop.act === act);
  const island = state.island;
  const islandSize = `${island.width}×${island.height}`;
  // 2막(Lv.3~) · 3막(Lv.5~)은 아직 잠김
  const locked = island.level < info.unlockLv;

  return (
    <IslandSheet
      id="islBuildTitle"
      title={t('건설')}
      sub={t('짓고 싶은 건물을 골라요 · 자유롭게 배치해요')}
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
            {island.level < ACTS[key].unlockLv ? <span className="isl-tab-lock" aria-hidden="true">🔒</span> : null}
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
            cur: island.level,
            size: islandSize,
          })}
        </p>
      ) : null}

      <ul className={locked ? 'isl-build-list is-locked' : 'isl-build-list'}>
        {shops.map((shop) => {
          const owned = !!shop.owned;
          return (
            <li key={shop.id} className="isl-build-card">
              <span className="isl-shop-emoji" aria-hidden="true">{shop.emoji}</span>
              <div className="isl-build-mid">
                <div className="isl-build-top">
                  <b className="isl-build-name">{t(shop.name)}</b>
                  <span className="isl-size-pill">{shop.size}</span>
                </div>
                <div className="isl-build-cost">
                  <CostChips shop={shop} owned={owned} />
                </div>
                <p className="isl-build-meta">
                  {`${t('단가')} ${shop.price}G · ${
                    shop.stay ? t('1박 체류') : t('{n}초', { n: shop.sec ?? 0 })
                  } · ${t('수용')} ${t(shop.capacityKey, { n: shop.capacity })} · ${t('주력')} ${shop.skill
                    .map((key) => t(SKILLS[key].name))
                    .join('+')}`}
                </p>
              </div>
              {owned ? (
                <span className="isl-own-pill">{t('영업 중')}</span>
              ) : locked ? (
                <span className="isl-lock-pill">Lv.{info.unlockLv}</span>
              ) : (
                <button
                  type="button"
                  className="isl-mini-btn is-pick"
                  data-kind={shop.id}
                  onClick={() => onPickBuild(shop.id as BuildingKind)}
                >
                  {t('짓기')}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {/* Phase 7 — 조경·길 5종 (자유 배치) */}
      <h4 className="isl-sec-title">{t('조경 · 길')}</h4>
      <ul className="isl-land-list">
        {LANDSCAPE_SPECS.map((spec) => (
          <li key={spec.kind} className="isl-land-card">
            <span className="isl-shop-emoji" aria-hidden="true">{spec.emoji}</span>
            <div className="isl-build-mid">
              <div className="isl-build-top">
                <b className="isl-build-name">{t(spec.name)}</b>
                <span className="isl-size-pill">1×1</span>
              </div>
              <div className="isl-build-cost">
                {spec.cost.coin ? <span className="isl-cost-chip is-coin">{fmt(spec.cost.coin)}G</span> : null}
                {spec.cost.wood ? <span className="isl-cost-chip">{t('목재')} {spec.cost.wood}</span> : null}
                {spec.cost.stone ? <span className="isl-cost-chip">{t('돌')} {spec.cost.stone}</span> : null}
              </div>
            </div>
            <button
              type="button"
              className="isl-mini-btn is-pick"
              data-kind={spec.kind}
              onClick={() => onPickBuild(spec.kind)}
            >
              {t('배치')}
            </button>
          </li>
        ))}
      </ul>

      <button type="button" className="isl-btn is-ghost isl-edit-mode-btn" onClick={onEditMode}>
        {t('이동 · 철거')}
      </button>

      {/* Phase 7 — 부두 상인 고급 자재 구매 (강철 12G · 유리 15G) */}
      <section className="isl-card isl-merchant">
        <h4 className="isl-sec-title">{t('부두 상인')}</h4>
        <p className="isl-note">{t('강철 12G · 유리 15G로 고급 자재를 사요')}</p>
        <div className="isl-merchant-row">
          {(['steel', 'glass'] as const).map((mat) => (
            <div key={mat} className="isl-merchant-item">
              <div className="isl-merchant-info">
                <b>{t(mat === 'steel' ? '강철' : '유리')}</b>
                <span>{fmt(MATERIAL_PRICES[mat])}G</span>
                <small>{t('보유')} {state.resources[mat]}</small>
              </div>
              <button
                type="button"
                className="isl-mini-btn is-buy"
                data-material={mat}
                onClick={() => onBuyMaterial(mat)}
                aria-label={`${t(mat === 'steel' ? '강철' : '유리')} ${t('구매')} ${fmt(MATERIAL_PRICES[mat])}G`}
              >
                {t('구매')}
              </button>
            </div>
          ))}
        </div>
      </section>
    </IslandSheet>
  );
}

/* ==========================================================================
   ② 직원 시트 — 카페 소속 직원 · 스킬 3축 (state.staff · state.reputation)
   ========================================================================== */

export function StaffSheet({ state, onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const toast = () => onToast(t('다음 단계에서 실제로 동작해요'));
  const cafe = findCafe(state);
  const staff = cafe ? staffForShop(state, cafe.id) : [];
  const rating = cafe ? shopRating(state, cafe.id) : state.resources.reputation;
  const hireCost = staff.length < CAFE_RULES.hireCosts.length ? CAFE_RULES.hireCosts[staff.length] : null;

  return (
    <IslandSheet
      id="islStaffTitle"
      title={t('직원')}
      sub={t('가게마다 전용 직원이 있어요 · 스킬을 올리면 만족도가 좋아져요')}
      className="isl-staff"
      onClose={onClose}
    >
      {cafe ? (
        <section className="isl-card isl-staff-shop" aria-label={t(cafe.name)}>
          <header className="isl-staff-head">
            <span className="isl-shop-emoji" aria-hidden="true">🥤</span>
            <div className="isl-staff-title">
              <b>{t(cafe.name)}</b>
              <span>{t('직원 {n}/{max}', { n: staff.length, max: CAFE_RULES.staffMax })}</span>
            </div>
            <span className="isl-rating" aria-label={`${t('가게 평판')} ${formatRating(rating)}`}>
              ★ {formatRating(rating)}
            </span>
          </header>

          {staff.map((member) => (
            <div key={member.id} className="isl-staff-row">
              <span className="isl-staff-face" aria-hidden="true">🧑‍🍳</span>
              <div className="isl-staff-skills">
                {SKILL_ORDER.map((key) => {
                  const lv = member.skills[key];
                  const cost = skillUpCost(lv);
                  const maxed = lv >= 10;
                  return (
                    <div key={key} className="isl-skill-row">
                      <span className="isl-skill-ico" aria-hidden="true">{SKILLS[key].emoji}</span>
                      <span className="isl-skill-name">
                        {t(SKILLS[key].name)}
                        {CAFE_RULES.mainSkill === key ? <em className="isl-main-tag">{t('주력')}</em> : null}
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
          ))}

          {hireCost !== null ? (
            <button type="button" className="isl-btn is-ghost isl-hire-btn" onClick={toast}>
              {t('직원 고용 · {cost}G', { cost: fmt(hireCost) })}
            </button>
          ) : null}
        </section>
      ) : null}

      <p className="isl-note">
        <span aria-hidden="true">🏪</span>
        {t('새 가게를 지으면 그 가게 전용 직원을 따로 고용해요 · 가게당 최대 3명')}
      </p>
    </IslandSheet>
  );
}

/* ==========================================================================
   ③ 마케팅 시트 — 전단지 · SNS · 인플루언서 · 크루즈 제휴 4채널 카드
   ========================================================================== */

export function MarketingSheet({ state, onClose, onToast }: SheetProps) {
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
      <p className="isl-note">
        <span aria-hidden="true">💰</span>
        {t('보유 코인')} {fmt(state.resources.coin)}G
      </p>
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
   ④ 확장 시트 — 현재 섬 레벨·크기 → 다음 단계 비용·조건 (state.island · state.resources)
   ========================================================================== */

export function ExpandSheet({
  state,
  onClose,
  onToast,
  onExpand,
}: SheetProps & { onExpand: () => void }) {
  const { t } = useI18n();
  const island = state.island;
  const res = state.resources;
  const atMax = island.level >= EXPANSION.length;
  const cur = EXPANSION[Math.min(EXPANSION.length - 1, Math.max(0, island.level - 1))];
  const next = atMax ? cur : EXPANSION[island.level];
  const size = `${island.width}×${island.height}`;
  const tileCount = island.width * island.height;

  const coinOk = res.coin >= next.coin;
  const woodOk = res.wood >= (next.wood ?? 0);
  const stoneOk = res.stone >= (next.stone ?? 0);
  const steelOk = res.steel >= (next.steel ?? 0);
  const glassOk = res.glass >= (next.glass ?? 0);
  const allOk = coinOk && woodOk && stoneOk && steelOk && glassOk;
  void onToast;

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
          <b>Lv.{island.level} {t(cur.name)}</b>
          <span className="isl-exp-size">{size}</span>
          <span className="isl-exp-tiles">{t('{n}칸', { n: fmt(tileCount) })}</span>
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
          <li className={coinOk ? undefined : 'is-off'}>
            <span>{t('코인 {cost}G · 보유 {have}G', { cost: fmt(next.coin), have: fmt(res.coin) })}</span>
            <i aria-hidden="true">{coinOk ? '✓' : '✕'}</i>
          </li>
          <li className={woodOk && stoneOk ? undefined : 'is-off'}>
            <span>{t('필요 목재 {wood} · 돌 {stone} / 보유 목재 {haveWood} · 돌 {haveStone}', {
              wood: next.wood ?? 0,
              stone: next.stone ?? 0,
              haveWood: res.wood,
              haveStone: res.stone,
            })}</span>
            <i aria-hidden="true">{woodOk && stoneOk ? '✓' : '✕'}</i>
          </li>
          {next.steel ? (
            <li className={steelOk ? undefined : 'is-off'}>
              <span>{t('필요 강철 {n} / 보유 {have}', { n: next.steel, have: res.steel })}</span>
              <i aria-hidden="true">{steelOk ? '✓' : '✕'}</i>
            </li>
          ) : null}
          {next.glass ? (
            <li className={glassOk ? undefined : 'is-off'}>
              <span>{t('필요 유리 {n} / 보유 {have}', { n: next.glass, have: res.glass })}</span>
              <i aria-hidden="true">{glassOk ? '✓' : '✕'}</i>
            </li>
          ) : null}
        </ul>
      </section>

      <section className="isl-card isl-exp-opens">
        <h4 className="isl-sec-title">{t('새로 열리는 것')}</h4>
        <p>{t(next.opens ?? '')}</p>
        <p className="isl-exp-keep">{t('기존 배치는 섬 중앙 그대로 유지돼요')}</p>
      </section>

      <button
        type="button"
        className={allOk && !atMax ? 'isl-btn is-primary isl-block-btn' : 'isl-btn is-primary isl-block-btn is-soft'}
        onClick={onExpand}
      >
        {atMax ? t('이미 가장 큰 섬이에요') : t('확장하기 · {cost}G', { cost: fmt(next.coin) })}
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
   ⑤ 가게 관리 시트 — 테이크아웃 카페 탭 시 열림 (실제 상태: 카페·직원·재고·리뷰)
   ========================================================================== */

export function ShopSheet({ state, onClose, onToast }: SheetProps) {
  const { t } = useI18n();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const toast = () => onToast(t('다음 단계에서 실제로 동작해요'));
  const cafe = findCafe(state);
  if (!cafe) return null;

  const staff = staffForShop(state, cafe.id);
  const lead = staff[0];
  const rating = shopRating(state, cafe.id);
  const stock = stockSummary(state, cafe);
  const restStock = Math.max(0, stock.capacity - stock.total);
  const reviews = state.reviews.filter((review) => review.shopId === cafe.id).slice(0, 12);

  return (
    <IslandSheet
      id="islShopTitle"
      title={`${t(cafe.name)} Lv.${cafe.level}`}
      className="isl-shop"
      onClose={onClose}
      headRight={
        <span className="isl-rating" aria-label={`${t('가게 평판')} ${formatRating(rating)}`}>
          ★ {formatRating(rating)}
        </span>
      }
    >
      {/* 대기 · 오늘 매출 */}
      <div className="isl-shop-stats">
        <div className="isl-stat">
          <span>{t('대기')}</span>
          <b>{t('{n}명', { n: cafe.waiting ?? 0 })}</b>
        </div>
        <div className="isl-stat">
          <span>{t('오늘 매출')}</span>
          <b>{fmt(cafe.todaySales ?? 0)}G</b>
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
              className={CAFE_RULES.mainSkill === key ? 'isl-skill-pill is-main' : 'isl-skill-pill'}
              onClick={toast}
            >
              <span aria-hidden="true">{SKILLS[key].emoji}</span>
              <span>{t(SKILLS[key].name)}</span>
              <b>Lv.{lead ? lead.skills[key] : 1}</b>
            </button>
          ))}
        </div>
      </section>

      {/* 재고 게이지 — 등급별 색 */}
      <section className="isl-shop-block">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('재고')}</h4>
          <b className="isl-stock-count">{t('{n}/{max}칸', { n: stock.total, max: stock.capacity })}</b>
        </div>
        <div
          className="isl-stock-bar"
          role="img"
          aria-label={t('재고 {n}/{max}칸', { n: stock.total, max: stock.capacity })}
        >
          {GRADES.filter((grade) => stock.byGrade[grade.id] > 0).map((grade) => (
            <span
              key={grade.id}
              className={`isl-stock-seg is-${grade.id}`}
              style={{ flexGrow: stock.byGrade[grade.id], background: grade.color }}
            />
          ))}
          {restStock > 0 ? <span className="isl-stock-seg is-rest" style={{ flexGrow: restStock }} /> : null}
        </div>
        <ul className="isl-stock-legend">
          {GRADES.map((grade) => (
            <li key={grade.id}>
              <i style={{ background: grade.color }} aria-hidden="true" />
              {grade.emoji} {t(grade.name)} <b>{stock.byGrade[grade.id]}</b>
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
            {t('신선도')}{' '}
            <b>{stock.freshDaysLeft === null ? t('없음') : `D-${stock.freshDaysLeft}`}</b>
          </span>
          {stock.freshDaysLeft !== null ? (
            <span className="isl-fresh-bar" aria-hidden="true">
              {Array.from({ length: CAFE_RULES.freshnessSpan }, (_, index) => (
                <i key={index} className={index < stock.freshDaysLeft! ? 'is-on' : undefined} />
              ))}
            </span>
          ) : null}
          <span className="isl-chip is-off">{t('자동 발주 · Lv.3 해금')}</span>
        </div>
      </section>

      {/* 레벨업 · 리뷰 보기 */}
      <div className="isl-shop-acts">
        <button type="button" className="isl-btn is-primary" onClick={toast}>
          {t('레벨업 {cost}', { cost: `${fmt(CAFE_RULES.levelUpCost)}G` })}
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
          {reviews.length > 0 ? (
            <ReviewList items={reviews} />
          ) : (
            <p className="isl-note">
              <span aria-hidden="true">💬</span>
              {t('아직 리뷰가 없어요')}
            </p>
          )}
        </section>
      ) : null}
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑥ 하루 정산 시트 — 02:00 취침 전 정산 영수증 (Phase 5: 실제 상태를 읽는다)
   ========================================================================== */

interface SettleSheetProps {
  state: IslandState;
  /** 02:00 에 닿아 멈춘 진짜 정산인지 — 아니면 미리보기 */
  isDayEnd: boolean;
  onClose: () => void;
  /** 다음 날 시작 — 날짜를 넘기고 06:00 으로 되돌린다 */
  onNextDay: () => void;
}

/**
 * 하루 정산 — 지금 상태의 실제 그날 데이터를 보여 준다 (Phase 5: 매출·리뷰 연결, Phase 6: 방문객·손님 매출).
 * 매출은 가게 todaySales 합(Phase 6 손님 시뮬레이션이 쌓은 값), 방문객은 오늘 하선한 손님 수(state.sim.todayGuests),
 * 리뷰 하이라이트는 state.reviews 최신 3건이다. 광고비는 Phase 9(마케팅) 전이라 0G.
 * 02:00 에 자동으로 뜨면 [다음 날 시작] 이 나오고, 미리보기로 연 것이면 안내 문구만 보여 준다.
 */
export function SettleSheet({ state, isDayEnd, onClose, onNextDay }: SettleSheetProps) {
  const { t } = useI18n();
  const { time } = state;
  const seasonName = t(SEASON_LABEL_KEYS[time.season]);
  const title = t('{season} {day}일 정산', { season: seasonName, day: time.day });
  const revenue = totalTodaySales(state);
  const adSpend = 0;
  const net = revenue - adSpend;
  const highlights = state.reviews.slice(0, 3);
  const guests = state.sim.todayGuests;

  return (
    <IslandSheet
      id="islSettleTitle"
      title={title}
      sub={t('02:00 · 취침 전 하루 정산')}
      className="isl-settle"
      onClose={onClose}
    >
      <dl className="isl-receipt">
        <div>
          <dt>{t('매출')}</dt>
          <dd>{fmt(revenue)}G</dd>
        </div>
        <div>
          <dt>{t('방문객')}</dt>
          <dd>{t('{n}명', { n: guests })}</dd>
        </div>
        <div>
          <dt>{t('광고비')}</dt>
          <dd className="is-minus">-{fmt(adSpend)}G</dd>
        </div>
        <div className="is-total">
          <dt>{t('순이익')}</dt>
          <dd>{fmt(net)}G</dd>
        </div>
      </dl>

      <h4 className="isl-sec-title">{t('리뷰 하이라이트')}</h4>
      {highlights.length > 0 ? (
        <ReviewList items={highlights} />
      ) : (
        <p className="isl-note">
          <span aria-hidden="true">💬</span>
          {t('아직 리뷰가 없어요')}
        </p>
      )}

      {isDayEnd ? (
        <button type="button" className="isl-btn is-primary isl-block-btn" onClick={onNextDay}>
          {t('다음 날 시작')}
        </button>
      ) : (
        <>
          <p className="isl-note isl-settle-note">{t('미리보기 · 02:00이 되면 실제 정산이 열려요')}</p>
          <button type="button" className="isl-btn is-ghost isl-block-btn" onClick={onClose}>
            {t('닫기')}
          </button>
        </>
      )}
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑦ 미리보기 시트 — 앞날 화면 견본 + 새 게임(초기화)
   ========================================================================== */

export type PreviewKind = 'settle' | 'festival' | 'ending';

const PREVIEWS: { kind: PreviewKind; emoji: string; name: string; desc: string }[] = [
  { kind: 'settle', emoji: '🧾', name: '하루 정산 시트', desc: '02:00 취침 전에 뜨는 하루 정산' },
  { kind: 'festival', emoji: '🌸', name: '축제 배너', desc: '캔버스 위에 뜨는 계절 축제 알림' },
  { kind: 'ending', emoji: '🏆', name: '엔딩 성적표', desc: '엔딩 조건을 채우면 뜨는 성적표' },
];

interface PreviewSheetProps {
  onClose: () => void;
  onPick: (kind: PreviewKind) => void;
  /** 새 게임(초기화) — 확인 팝업에서 확인을 누르면 부른다 */
  onReset: () => void;
}

export function PreviewSheet({ onClose, onPick, onReset }: PreviewSheetProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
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

        <div className="isl-reset-block">
          <button type="button" className="isl-preview-item is-reset" onClick={() => setConfirming(true)}>
            <span className="isl-preview-emoji" aria-hidden="true">♻️</span>
            <span className="isl-preview-text">
              <b>{t('새 게임(초기화)')}</b>
              <small>{t('저장된 섬을 지우고 처음부터 시작해요')}</small>
            </span>
            <span className="isl-preview-go" aria-hidden="true">›</span>
          </button>
        </div>
      </IslandSheet>

      {confirming ? (
        <div
          className="isl-confirm-wrap"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setConfirming(false);
          }}
        >
          <div
            className="isl-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="islResetTitle"
            aria-describedby="islResetDesc"
          >
            <h4 id="islResetTitle">{t('새 게임(초기화)')}</h4>
            <p id="islResetDesc">{t('저장된 섬을 지우고 처음 상태로 돌아가요. 되돌릴 수 없어요.')}</p>
            <div className="isl-confirm-acts">
              <button type="button" className="isl-btn is-ghost" onClick={() => setConfirming(false)}>
                {t('취소')}
              </button>
              <button
                type="button"
                className="isl-btn is-danger"
                onClick={() => {
                  setConfirming(false);
                  onReset();
                }}
              >
                {t('초기화')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
