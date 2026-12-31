import { useState, type ReactNode } from 'react';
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
} from '../lib/island/dummy';
import { SEASON_LABEL_KEYS } from '../lib/island/initialState';
import { LANDSCAPE_SPECS, MATERIAL_PRICES, landTilePrice, landTileRefund, deletableLandTiles, type MaterialKey } from '../lib/island/build';
import {
  AUTO_ORDER_COST,
  AUTOMATION_UNLOCK_LEVEL,
  ROBOT_COST,
} from '../lib/island/automation';
import {
  isShopOpen,
  shopNeedsStock,
  shopSeason,
  shopStockUse,
  shopUnlockFor,
} from '../lib/island/catalog';
import { pensionMorningCondition } from '../lib/island/guests';
import { shopStockItem, shopStockProfile, shopStockSection } from '../lib/island/shopStockNames';
import { processingSlots } from '../lib/island/guests';
import {
  CAMPAIGN_ORDER,
  campaignStatus,
  isShopPromoted,
  readinessFor,
  SHOP_AD_COST,
  SHOP_AD_SALES_MULT,
} from '../lib/island/marketing';
import {
  absoluteGameMinute,
  CONVERT_INGREDIENT_COST,
  CONVERT_INGREDIENT_GRADE,
  CONVERT_MATERIAL_KEY,
  carryCap,
  DEPOT_CAP_BONUS,
  depotBuildings,
  depotCapacityBonus,
  findIngredientTarget,
  freeSpaceIn,
  gatherMinutes,
  idleWorkers,
  MAX_GATHER_LEVEL,
  MAX_WORKERS,
  NODE_KIND_EMOJI,
  NODE_KIND_LABEL,
  NODE_KIND_RESOURCE,
  nodeDepotInfo,
  RESOURCE_INFO,
  RESOURCE_ORDER,
  TAP_COOLDOWN_MINUTES,
  totalStored,
  totalWarehouseCap,
  upgradeCostFor,
  warehouseCap,
  workerCountAtNode,
  workerHireCost,
  workersByNode,
  workersByFocus,
  type UpgradeKey,
} from '../lib/island/gather';
import { absoluteDay } from '../lib/island/layout';
import { festivalStatusFor, offSeasonMarketMult, seasonBandForDay, SEASON_BAND_LABEL } from '../lib/island/season';
import {
  formatNumber as fmt,
  formatRating,
  shopRating,
  staffForShop,
  stockSummary,
  totalTodaySales,
} from '../lib/island/selectors';
import {
  freshLotsSummary,
  hireCostFor,
  isShopKind,
  marketPriceFor,
  marketTrendFor,
  RECOVERY_SPEC,
  recoveryStatus,
  rootCauseSummary,
  shopEmoji,
  shopMainSkills,
  STAFF_MAX,
  stockByGrade,
} from '../lib/island/shopOps';
import type {
  Building,
  BuildingKind,
  CampaignId,
  IngredientGrade,
  IslandState,
  RecoveryKey,
  ReviewCause,
  ReviewMood,
  SkillAxis,
  SoundSettings,
} from '../lib/island/types';
import type { CloudBackupUiState } from '../lib/island/cloudBackup';

/**
 * 봉봉 아일랜드 — 하단 도크 트레이 화면 (GDD §13-2 v3.16, 팝업·시트 없음).
 *
 * Phase 3 에서 더미로 그렸던 시트의 숫자를 이제 실제 `IslandState` 에서 읽는다:
 *  - 건설: 섬 레벨·크기(`state.island`), 이미 지어진 가게(`state.buildings`)
 *  - 직원: 카페 소속 직원과 스킬 3축(`state.staff`), 가게 평판(`state.reputation`)
 *  - 마케팅: 보유 코인(`state.resources`)
 *  - 확장: 현재 섬 레벨·크기와 보유 코인·목재·돌
 *  - 가게 관리: 카페 레벨·대기·오늘 매출, 직원 스킬, 재고 등급·신선도, 리뷰 로그(`state.reviews`)
 * 가게 목록·비용·등급 같은 GDD 확정값은 `dummy.ts` 의 정적 목록 그대로다.
 * 액션 단추는 여전히 `onToast` 로 "다음 단계에서 실제로 동작해요" 한 줄만 띄운다
 * (구매·고용·건설 로직은 Phase 5 이후).
 *
 * 미리보기 트레이에는 '새 게임(초기화)' 항목과 도크 안 2단계 확인 버튼을 둔다 — 확인하면 저장을 지우고
 * 초기 상태로 돌아간다.
 */

interface SheetProps {
  state: IslandState;
  onClose: () => void;
  /** 더미 액션 단추 → 한 줄 토스트 */
  onToast: (text: string) => void;
}

const SKILL_ORDER: SkillAxis[] = ['cook', 'speed', 'service'];

/** 악평 원인 이름 (GDD §6-3) — i18n 키 */
const CAUSE_LABEL: Record<ReviewCause, string> = {
  queue: '대기줄 탓',
  soldout: '품절 탓',
  trash: '쓰레기 탓',
  ingredient: '식자재 탓',
  skill: '직원 스킬 부족',
  other: '기타',
};

/** 스킬업 효과 설명 키 */
const SKILL_EFFECT: Record<SkillAxis, string> = {
  cook: '조리 +1.2%p/Lv · 주력 ×1.5',
  speed: '처리시간 -3%/Lv · 주력 ×1.5',
  service: '서비스 +0.8%p · 팁 +2%/Lv',
};

/* ---------- 공용 껍데기 — 하단 도크 트레이 (팝업·시트·모달 아님, GDD §13-2 v3.16) ---------- */

interface IslandSheetProps {
  id: string;
  title: string;
  sub?: string;
  className?: string;
  onClose: () => void;
  headRight?: ReactNode;
  children: ReactNode;
}

/** 도크 안에서 펼쳐지는 트레이 — 배경을 덮지 않고 섬이 계속 보인다 */
function IslandSheet({ id, title, sub, className, onClose, headRight, children }: IslandSheetProps) {
  const { t } = useI18n();
  return (
    <section className={`isl-tray${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <div className="isl-tray-head">
        <div className="isl-sheet-titles">
          <h3 id={id}>{title}</h3>
          {sub ? <p className="isl-sheet-sub">{sub}</p> : null}
        </div>
        <div className="isl-sheet-headr">
          {headRight}
          <button className="icon-btn sheet-close is-icon" type="button" aria-label={t('닫기')} title={t('닫기')} onClick={onClose}>
            <IconClose />
          </button>
        </div>
      </div>
      <div className="isl-tray-body">{children}</div>
    </section>
  );
}

/* ---------- 건물 비용 칩 (건설·확장 공용) ---------- */

function CostChips({ shop, owned }: { shop: DummyShop; owned: boolean }) {
  const { t } = useI18n();
  if (owned || shop.owned) return <span className="isl-cost-chip is-own">{t('시작 기본 제공')}</span>;
  return (
    <>
      {shop.coin > 0 ? <span className="isl-cost-chip is-coin" title={t('코인')}>🪙{fmt(shop.coin)}</span> : null}
      {shop.wood ? <span className="isl-cost-chip" title={t('목재')}>🪵{shop.wood}</span> : null}
      {shop.stone ? <span className="isl-cost-chip" title={t('돌')}>🪨{shop.stone}</span> : null}
      {shop.steel ? <span className="isl-cost-chip" title={t('강철')}>🔩{shop.steel}</span> : null}
      {shop.glass ? <span className="isl-cost-chip" title={t('유리')}>🪟{shop.glass}</span> : null}
    </>
  );
}

/* ---------- 한줄 리뷰 목록 (가게 관리·하루 정산 공용) ---------- */

const MOOD_FACE: Record<ReviewMood, string> = { love: '😍', ok: '😐', bad: '😤' };

function ReviewList({ items }: { items: { mood: ReviewMood; text: string; cause?: ReviewCause; sat?: number }[] }) {
  const { t } = useI18n();
  return (
    <ul className="isl-reviews">
      {items.map((review, index) => (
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
  onExpand,
  onStartLand,
  onStartLandDelete,
}: SheetProps & {
  onPickBuild: (kind: BuildingKind) => void;
  onBuyMaterial: (material: MaterialKey) => void;
  onEditMode: () => void;
  onExpand: () => void;
  onStartLand: () => void;
  onStartLandDelete: () => void;
}) {
  const { t } = useI18n();
  void onToast;
  const [act, setAct] = useState<1 | 2 | 3>(1);
  const info = ACTS[act];
  const shops = SHOPS.filter((shop) => shop.act === act);
  const island = state.island;
  const islandSize = `${island.width}×${island.height}`;
  const locked = false; // 섬 레벨 해금 게이트 없음 — 모든 막 처음부터 건설 가능

  return (
    <IslandSheet
      id="islBuildTitle"
      title={`🏗️ ${t('건설')}`}
      sub={t('짓고 싶은 건물을 골라요 · 자유롭게 배치해요')}
      className="isl-build"
      onClose={onClose}
    >
      <h4 className="isl-sec-title">🏝️ {t('확장')}</h4>
      <ExpandSection state={state} onToast={onToast} onExpand={onExpand} onStartLand={onStartLand} onStartLandDelete={onStartLandDelete} />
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
          // Phase 10 — 막 안 순서 해금: 섬 Lv. + 이전 가게 건설 (GDD §8-11 · §10-G ⑤)
          const unlock = shopUnlockFor(state, shop.id);
          const builtCount = state.buildings.filter((b) => b.kind === shop.id).length;
          const open = unlock.status === 'open';
          const prevName = unlock.prevId ? SHOPS.find((x) => x.id === unlock.prevId)?.name ?? unlock.prevId : '';
          const seasonDef = shopSeason(shop.id);
          const stockUse = shopStockUse(shop.id);
          const stockSection = shopStockSection(shop.id);
          return (
            <li key={shop.id} className={`isl-build-card${open ? '' : ' is-locked-card'}`} data-shop={shop.id} data-unlock={unlock.status} data-built={builtCount}>
              <span className="isl-shop-emoji" aria-hidden="true">{shop.emoji}</span>
              <div className="isl-build-mid">
                <div className="isl-build-top">
                  <b className="isl-build-name">{t(shop.name)}</b>
                  <span className="isl-size-pill">{shop.size}</span>
                  {seasonDef ? (
                    <span className="isl-season-pill" data-season={seasonDef}>{
                      seasonDef === 'summer' ? t('여름 한정') : seasonDef === 'autumn' ? t('가을 한정') : t('겨울 한정')
                    }</span>
                  ) : null}
                </div>
                <div className="isl-build-cost">
                  <CostChips shop={shop} owned={owned} />
                  {builtCount > 0 && !owned ? <span className="isl-cost-chip is-own">{t('{n}호점')} {builtCount}</span> : null}
                </div>
                <p className="isl-build-meta isl-icon-stats">
                  <span title={t('단가')}>💰{shop.price}G</span>
                  <span title={shop.stay ? t('1박 체류') : t('처리시간')}>{shop.stay ? '🌙1' : `⏱️${shop.sec ?? 0}`}</span>
                  <span title={t('수용')}>👥{shop.capacity}</span>
                  <span title={t('주력')}>{shop.skill.map((key) => SKILLS[key].emoji).join('')}</span>
                  <span title={t(stockSection.name)} data-stock-ico={shop.id}>{stockSection.emoji}{stockUse}</span>
                </p>
              </div>
              {owned ? (
                <span className="isl-own-pill">{t('영업 중')}</span>
              ) : unlock.status === 'locked-level' ? (
                <span className="isl-lock-pill">Lv.{unlock.needLevel}</span>
              ) : unlock.status === 'locked-prev' ? (
                <span className="isl-lock-pill is-prev" data-prev={unlock.prevId ?? ''} title={`${t('이전 가게 먼저')} · ${t(prevName)}`}>
                  🔒 {t(prevName)}
                </span>
              ) : (
                <button
                  type="button"
                  className="isl-mini-btn is-pick"
                  data-kind={shop.id}
                  onClick={() => onPickBuild(shop.id as BuildingKind)}
                >
                  {builtCount > 0 ? t('2호점') : t('짓기')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!locked ? (
        <p className="isl-note isl-unlock-note">
          <span aria-hidden="true">🔓</span>
          {t('모든 가게를 처음부터 지을 수 있어요 · 마케팅은 마케팅 오피스를 지으면 열려요')}
        </p>
      ) : null}

      {/* Phase 7 — 조경·길 5종 (자유 배치) */}
      <h4 className="isl-sec-title">{t('조경 · 길')}</h4>
      <ul className="isl-land-list">
        {LANDSCAPE_SPECS.map((spec) => (
          <li key={spec.kind} className="isl-land-card">
            <span className="isl-shop-emoji" aria-hidden="true">{spec.emoji}</span>
            <div className="isl-build-mid">
              <div className="isl-build-top">
                <b className="isl-build-name">{t(spec.name)}</b>
                <span className="isl-size-pill">{spec.w}×{spec.h}</span>
              </div>
              <div className="isl-build-cost">
                {spec.cost.coin ? <span className="isl-cost-chip is-coin" title={t('코인')}>🪙{fmt(spec.cost.coin)}</span> : null}
                {spec.cost.wood ? <span className="isl-cost-chip" title={t('목재')}>🪵{spec.cost.wood}</span> : null}
                {spec.cost.stone ? <span className="isl-cost-chip" title={t('돌')}>🪨{spec.cost.stone}</span> : null}
                {spec.cost.steel ? <span className="isl-cost-chip" title={t('강철')}>🔩{spec.cost.steel}</span> : null}
                {spec.cost.glass ? <span className="isl-cost-chip" title={t('유리')}>🪟{spec.cost.glass}</span> : null}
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
        {t('철거')}
      </button>

      {/* Phase 7 — 부두 상인 고급 자재 구매 (강철 12G · 유리 15G) */}
      <section className="isl-card isl-merchant">
        <h4 className="isl-sec-title">{t('부두 상인')}</h4>
        <p className="isl-note">{t('강철 12G · 유리 15G로 고급 자재를 사요')}</p>
        <div className="isl-merchant-row">
          {(['steel', 'glass'] as const).map((mat) => (
            <div key={mat} className="isl-merchant-item">
              <span className="isl-shop-emoji" aria-hidden="true">{mat === 'steel' ? '🔩' : '🪟'}</span>
              <div className="isl-merchant-info">
                <b>{t(mat === 'steel' ? '강철' : '유리')}</b>
                <span>🪙{fmt(MATERIAL_PRICES[mat])}</span>
                <small>🎒{state.resources[mat]}</small>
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
   ② 직원 시트 — 가게별 소속 직원 · 스킬 3축 · 실제 고용/스킬업 (Phase 8)
   ========================================================================== */

interface StaffActions {
  onHire: (shopId: string) => void;
  onSkillUp: (staffId: string, axis: SkillAxis) => void;
}

/** 가게 한 곳의 직원 카드 — 직원 시트와 가게 관리 시트가 함께 쓴다 */
function StaffBlock({ state, building, onHire, onSkillUp }: { state: IslandState; building: Building } & StaffActions) {
  const { t } = useI18n();
  const staff = staffForShop(state, building.id);
  const rating = shopRating(state, building.id);
  const mainSkills = shopMainSkills(building.kind);
  const hireCost = hireCostFor(staff.length);
  const slots = processingSlots(state, building);

  return (
    <section className="isl-card isl-staff-shop" aria-label={t(building.name)} data-shop={building.id}>
      <header className="isl-staff-head">
        <span className="isl-shop-emoji" aria-hidden="true">{shopEmoji(building.kind)}</span>
        <div className="isl-staff-title">
          <b>{t(building.name)}</b>
          <span>{t('처리 슬롯 {n} · 직원 {cur}/{max}', { n: slots, cur: staff.length, max: STAFF_MAX })}</span>
        </div>
        <span className="isl-rating" aria-label={`${t('가게 평판')} ${formatRating(rating)}`}>
          ★ {formatRating(rating)}
        </span>
      </header>

      {staff.length === 0 ? (
        <p className="isl-note">
          <span aria-hidden="true">🧑‍🍳</span>
          {t('아직 직원이 없어요 · 고용해서 가게를 열어요')}
        </p>
      ) : null}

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
                    {mainSkills.includes(key) ? <em className="isl-main-tag">{t('주력')}</em> : null}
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
                      data-staff={member.id}
                      data-skill={key}
                      onClick={() => onSkillUp(member.id, key)}
                      aria-label={t('{skill} 스킬업 {cost}G', { skill: t(SKILLS[key].name), cost: fmt(cost) })}
                      title={t(SKILL_EFFECT[key])}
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
        <button
          type="button"
          className="isl-btn is-ghost isl-hire-btn"
          data-hire={building.id}
          onClick={() => onHire(building.id)}
        >
          {t('직원 고용 · {cost}G', { cost: fmt(hireCost) })}
        </button>
      ) : (
        <p className="isl-note isl-full-note">
          <span aria-hidden="true">✅</span>
          {t('직원 가득 참')}
        </p>
      )}
    </section>
  );
}

interface AutomationActions {
  onBuyRobot: () => void;
  onToggleRobot: () => void;
  onBuyAutoOrder: () => void;
  onToggleAutoOrder: () => void;
}

/** Phase 10 — 자동화 도우미 (Lv.3 해금): 청소 로봇 2,500G · 자동 발주 도우미 3,000G + ON/OFF 토글 */
function AutomationBlock({ state, shopKind, onBuyRobot, onToggleRobot, onBuyAutoOrder, onToggleAutoOrder }: { state: IslandState; shopKind: string } & AutomationActions) {
  const { t } = useI18n();
  const unlocked = true; // 자동화 해금 게이트 없음
  const auto = state.automation;
  const autoBasicItem = shopStockItem(shopKind, 'basic');
  return (
    <section className="isl-card isl-automation" aria-label={t('자동화 도우미')} data-automation-unlocked={unlocked ? '1' : '0'}>
      <h4 className="isl-sec-title">🤖 {t('자동화 도우미')}</h4>
      {!unlocked ? (
        <p className="isl-lock-note">
          <span aria-hidden="true">🔒</span>
          {t('섬 Lv.{lv}에 열려요 · 지금은 Lv.{cur}', { lv: AUTOMATION_UNLOCK_LEVEL, cur: state.island.level })}
        </p>
      ) : null}
      <div className="isl-auto-list">
        <div className="isl-auto-card" data-auto="robot" data-owned={auto.robot.owned ? '1' : '0'} data-enabled={auto.robot.enabled ? '1' : '0'}>
          <span className="isl-auto-emoji" aria-hidden="true">🧹</span>
          <div className="isl-auto-mid">
            <b>{t('청소 로봇')}</b>
            <small>{t('쓰레기 1개/게임 10분 자동 소화 · 온기 +1')}</small>
            {auto.robot.owned ? <small className="isl-auto-count">{t('청소 {n}회', { n: auto.robotCleaned })}</small> : null}
          </div>
          {auto.robot.owned ? (
            <button
              type="button"
              className={auto.robot.enabled ? 'isl-mini-btn is-toggle is-on' : 'isl-mini-btn is-toggle'}
              data-toggle="robot"
              aria-pressed={auto.robot.enabled}
              onClick={onToggleRobot}
            >
              {auto.robot.enabled ? t('ON') : t('OFF')}
            </button>
          ) : (
            <button
              type="button"
              className={unlocked ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
              data-buy="robot"
              disabled={!unlocked}
              onClick={onBuyRobot}
            >
              {fmt(ROBOT_COST)}G
            </button>
          )}
        </div>
        <div className="isl-auto-card" data-auto="autoOrder" data-owned={auto.autoOrder.owned ? '1' : '0'} data-enabled={auto.autoOrder.enabled ? '1' : '0'}>
          <span className="isl-auto-emoji" aria-hidden="true">📦</span>
          <div className="isl-auto-mid">
            <b>{t('자동 발주 도우미')}</b>
            <small>{t('재고 20% 이하 시 {item} 자동 발주 · 시세 1.2배 초과면 내일로', { item: t(autoBasicItem.name) })}</small>
            {auto.autoOrder.owned ? (
              <small className="isl-auto-count">{t('발주 {n}칸 · {c}G 사용', { n: auto.autoOrderCount, c: fmt(auto.autoOrderSpent) })}</small>
            ) : null}
          </div>
          {auto.autoOrder.owned ? (
            <button
              type="button"
              className={auto.autoOrder.enabled ? 'isl-mini-btn is-toggle is-on' : 'isl-mini-btn is-toggle'}
              data-toggle="autoOrder"
              aria-pressed={auto.autoOrder.enabled}
              onClick={onToggleAutoOrder}
            >
              {auto.autoOrder.enabled ? t('ON') : t('OFF')}
            </button>
          ) : (
            <button
              type="button"
              className={unlocked ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
              data-buy="autoOrder"
              disabled={!unlocked}
              onClick={onBuyAutoOrder}
            >
              {fmt(AUTO_ORDER_COST)}G
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ==========================================================================
   ③ 마케팅 사무실 트레이 — ① 가게별 개별 홍보 ② 섬 전체 홍보 4채널 (Phase 13)
   ========================================================================== */

export function MarketingOfficeSheet({
  state,
  onClose,
  onToast,
  onStart,
  onPromoteShop,
}: SheetProps & { onStart: (id: CampaignId) => void; onPromoteShop: (shopId: string) => void }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'shop' | 'island'>('shop');
  const ready = readinessFor(state);
  const band = seasonBandForDay(state.time.day);
  const festival = festivalStatusFor(state.time);
  const offMult = offSeasonMarketMult(state.time);
  const today = absoluteDay(state.time);
  const shops = state.buildings.filter((b) => isShopKind(b.kind));
  const sellBonusPct = Math.round((SHOP_AD_SALES_MULT - 1) * 100);

  return (
    <IslandSheet
      id="islMktTitle"
      title={t('마케팅 사무실')}
      sub={t('가게 하나를 집중 홍보하거나, 섬 전체에 광고를 돌려요')}
      className="isl-mkt"
      onClose={onClose}
    >
      <div className="isl-mkt-tabs" role="tablist" aria-label={t('마케팅 사무실')}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'shop'}
          className={tab === 'shop' ? 'isl-mkt-tab is-on' : 'isl-mkt-tab'}
          data-mkt-tab="shop"
          onClick={() => setTab('shop')}
        >
          {t('가게별 개별 홍보')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'island'}
          className={tab === 'island' ? 'isl-mkt-tab is-on' : 'isl-mkt-tab'}
          data-mkt-tab="island"
          onClick={() => setTab('island')}
        >
          {t('섬 전체 홍보')}
        </button>
      </div>
      <p className="isl-note">
        <span aria-hidden="true">💰</span>
        {t('보유 코인')} {fmt(state.resources.coin)}G
      </p>

      {tab === 'shop' ? (
        <>
          <p className="isl-note">
            <span aria-hidden="true">📣</span>
            {t('가게 하나를 고르면 오늘 하루 그 가게 유입 가중치 ×2 · 판매 +{pct}% · {cost}G', {
              pct: sellBonusPct,
              cost: fmt(SHOP_AD_COST),
            })}
          </p>
          {shops.length === 0 ? (
            <p className="isl-note">{t('아직 홍보할 가게가 없어요')}</p>
          ) : (
            <ul className="isl-promo-list">
              {shops.map((shop) => {
                const active = isShopPromoted(state, shop.id, today);
                const canBuy = !active && state.resources.coin >= SHOP_AD_COST;
                return (
                  <li
                    key={shop.id}
                    className={active ? 'isl-promo-row is-active' : 'isl-promo-row'}
                    data-promo-shop={shop.id}
                    data-active={active ? '1' : '0'}
                  >
                    <span className="isl-promo-emoji" aria-hidden="true">{shopEmoji(shop.kind)}</span>
                    <div className="isl-promo-mid">
                      <b>{t(shop.name)}</b>
                      <small>
                        {active
                          ? t('오늘 홍보 중 · 유입 ×2 · 판매 +{pct}%', { pct: sellBonusPct })
                          : t('유입 가중치 ×2 · 판매 +{pct}% · 오늘 하루', { pct: sellBonusPct })}
                      </small>
                    </div>
                    <button
                      type="button"
                      className={active ? 'isl-mini-btn is-toggle is-on' : canBuy ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
                      data-promote={shop.id}
                      disabled={active}
                      onClick={() => {
                        if (active) return;
                        if (!canBuy) onToast(t('코인이 부족해요'));
                        else onPromoteShop(shop.id);
                      }}
                    >
                      {active ? t('홍보 중') : `${fmt(SHOP_AD_COST)}G`}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <>
          <p className="isl-mkt-season" data-band={band}>
            <span className="isl-mkt-band">{t(SEASON_BAND_LABEL[band])}</span>
            {offMult < 1
              ? t('식자재 시세 60% 특가 · 유입 ×0.7')
              : festival.active
                ? t('축제일 · 유입 ×2.2 · 매출 ×1.3')
                : band === 'peak'
                  ? t('성수기 · 유입 ×1.4')
                  : t('평수기 · 유입 ×1.0')}
          </p>
          <p className={ready.risky ? 'isl-mkt-ready is-risk' : 'isl-mkt-ready'} data-risky={ready.risky ? '1' : '0'}>
            <span aria-hidden="true">{ready.risky ? '⚠️' : '✅'}</span>
            {ready.risky
              ? t('예상 손님 {n}명 · 재고 {s}칸 · 직원 {k}명 → 품절·대기 폭발 위험', {
                  n: ready.expectedGuests,
                  s: ready.stock,
                  k: ready.staff,
                })
              : t('예상 손님 {n}명 · 재고 {s}칸 · 직원 {k}명 → 준비 OK', {
                  n: ready.expectedGuests,
                  s: ready.stock,
                  k: ready.staff,
                })}
          </p>
          <ul className="isl-mkt-list">
            {CAMPAIGN_ORDER.map((id) => {
              const channel = CHANNELS.find((item) => item.id === id)!;
              const status = campaignStatus(state, id);
              let statusText = t('홍보 시작');
              if (status.active && status.activeDaysLeft > 0) {
                statusText = t('적용 중 · {n}일 남음', { n: status.activeDaysLeft });
              } else if (status.scheduledDay !== null) {
                const left = status.scheduledDaysLeft ?? 0;
                statusText =
                  id === 'cruise'
                    ? left <= 0
                      ? t('오늘 크루즈 입항')
                      : t('축제일 입항 예약 · {n}일 뒤', { n: left })
                    : left <= 0
                      ? t('오늘 인플루언서 방문')
                      : t('내일 인플루언서 방문 예약');
              } else if (status.cooldownLeft > 0) {
                statusText = t('쿨다운 {n}일 남음', { n: status.cooldownLeft });
              } else if (status.blocked === 'coin') {
                statusText = t('코인이 부족해요');
              }
              const dataState = status.active
                ? 'active'
                : status.scheduledDay !== null
                  ? 'scheduled'
                  : status.cooldownLeft > 0
                    ? 'cooldown'
                    : status.canStart
                      ? 'ready'
                      : 'blocked';
              return (
                <li key={id} className={`isl-mkt-card tone-${channel.tone}`} data-campaign={id} data-state={dataState}>
                  <span className="isl-mkt-ico" aria-hidden="true">{channel.emoji}</span>
                  <div className="isl-mkt-mid">
                    <div className="isl-mkt-top">
                      <b className="isl-mkt-name">{t(channel.name)}</b>
                      <span className="isl-cost-chip is-coin">{fmt(status.cost)}G</span>
                    </div>
                    <p className="isl-mkt-effect">{t(channel.effect)}</p>
                    <div className="isl-mkt-foot">
                      <span className="isl-mkt-term">{t(channel.term)}</span>
                      <button
                        type="button"
                        className={status.canStart ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
                        data-start={id}
                        disabled={!status.canStart}
                        onClick={() => {
                          if (status.canStart) onStart(id);
                          else if (status.blocked === 'coin') onToast(t('코인이 부족해요'));
                          else if (status.blocked === 'cooldown') onToast(t('아직 쿨다운 중이에요 · {n}일 남음', { n: status.cooldownLeft }));
                        }}
                      >
                        {statusText}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </IslandSheet>
  );
}

/* ==========================================================================
   ③-2 자원 보관함 · 채취 트레이 (Phase 13) — 6종 자원 판매 · 전환 · 업그레이드 · 일꾼
   ========================================================================== */

interface GatherActions {
  onSell: (resource: (typeof RESOURCE_ORDER)[number], qty: number | 'all') => void;
  onConvertIngredient: (resource: (typeof RESOURCE_ORDER)[number]) => void;
  onConvertMaterial: (resource: (typeof RESOURCE_ORDER)[number]) => void;
  onUpgrade: (which: UpgradeKey) => void;
  onHireWorker: () => void;
  onCycleFocus: (workerId: string) => void;
  /** Phase 14 — 노드별 배치 현황에서 노드 시트 열기 · 일꾼 배치 해제 */
  onSelectNode: (nodeId: string) => void;
  onUnassign: (workerId: string) => void;
}

export function GatherSheet({ state, onClose, onToast, onSell, onConvertIngredient, onConvertMaterial, onUpgrade, onHireWorker, onCycleFocus, onSelectNode, onUnassign }: SheetProps & GatherActions) {
  const { t } = useI18n();
  void onToast;
  const g = state.gather;
  const cap = totalWarehouseCap(state);
  const total = totalStored(g);
  const free = freeSpaceIn(state);
  const focusCounts = workersByFocus(g);
  const nodeCounts = workersByNode(g);
  const depots = depotBuildings(state).length;
  const depotBonus = depotCapacityBonus(state);
  const idle = idleWorkers(g).length;
  const nextHire = workerHireCost(g.workers.length);
  const ingredientTarget = findIngredientTarget(state);
  const upgrades: { key: UpgradeKey; name: string; lv: number; desc: string; nextDesc: string }[] = [
    {
      key: 'speed',
      name: '도구 강화',
      lv: g.gatherSpeedLv,
      desc: t('채취 주기 {n}게임분', { n: gatherMinutes(g) }),
      nextDesc:
        g.gatherSpeedLv >= MAX_GATHER_LEVEL
          ? t('최고')
          : t('채취 주기 {n}게임분', { n: [8, 7, 6, 5, 4][Math.min(4, g.gatherSpeedLv)] }),
    },
    {
      key: 'carry',
      name: '운반량 확장',
      lv: g.carryLv,
      desc: t('왕복 1회 운반 {n}개', { n: carryCap(g) }),
      nextDesc:
        g.carryLv >= MAX_GATHER_LEVEL
          ? t('최고')
          : t('왕복 1회 운반 {n}개', { n: [5, 8, 11, 14, 17][Math.min(4, g.carryLv)] }),
    },
    {
      key: 'warehouse',
      name: '보관함 확장',
      lv: g.warehouseLv,
      desc: t('최대 보관 {n}칸', { n: fmt(warehouseCap(g) + depotBonus) }),
      nextDesc:
        g.warehouseLv >= MAX_GATHER_LEVEL
          ? t('최고')
          : t('최대 보관 {n}칸', { n: fmt([150, 250, 400, 600, 900][Math.min(4, g.warehouseLv)] + depotBonus) }),
    },
  ];

  return (
    <IslandSheet
      id="islGatherTitle"
      title={t('자원 보관함')}
      sub={t('일꾼이 모은 자원 6종을 팔거나 식자재·자재로 바꿔요 · {n}/{max}칸', { n: fmt(total), max: fmt(cap) })}
      className="isl-gather"
      onClose={onClose}
      headRight={<span className="isl-rating" data-gather-total={total} data-gather-cap={cap}>📦 {fmt(total)}/{fmt(cap)}</span>}
    >
      <div className="isl-gather-bar" role="img" aria-label={t('보관함 {n}/{max}칸', { n: fmt(total), max: fmt(cap) })}>
        <i style={{ width: `${cap > 0 ? Math.min(100, Math.round((total / cap) * 100)) : 0}%` }} data-full={free <= 0 ? '1' : '0'} />
      </div>
      {/* Phase 14 — 다중 자원 보관소: 개수 · 공유 용량 합산 */}
      <p className="isl-note isl-depot-summary" data-depots={depots} data-depot-bonus={depotBonus} data-gather-cap={cap}>
        <span aria-hidden="true">📦</span>{' '}
        {t('자원 보관소 {n}곳 · 공유 보관 {cap}칸 (추가 보관소 1곳당 +{bonus}칸)', { n: depots, cap: fmt(cap), bonus: DEPOT_CAP_BONUS })}
        {depotBonus > 0 ? <b className="isl-depot-bonus"> · {t('보너스 +{n}칸', { n: depotBonus })}</b> : null}
      </p>
      {/* Phase 14 — 노드별 배치 현황 (노드를 탭하면 그 노드 시트가 열린다) */}
      <section className="isl-card isl-node-dir">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('노드별 일꾼 배치')} <small>{t('배치 {a} · 유휴 {b}명', { a: g.workers.length - idle, b: idle })}</small></h4>
        </div>
        <div className="isl-node-chips" role="list">
          {state.nodes.map((node, i) => {
            const info = RESOURCE_INFO[NODE_KIND_RESOURCE[node.kind]];
            const n = nodeCounts[node.id] ?? 0;
            const num = Number(node.id.replace(/\D/g, '')) || i + 1;
            return (
              <button
                key={node.id}
                type="button"
                role="listitem"
                className={n > 0 ? 'isl-node-chip is-active' : 'isl-node-chip'}
                data-node-chip={node.id}
                data-node-workers={n}
                aria-label={`${t(info.name)} ${num} · ${t('일꾼 {n}명', { n })}`}
                title={`${t(NODE_KIND_LABEL[node.kind])} · ${t('일꾼 {n}명', { n })}`}
                onClick={() => onSelectNode(node.id)}
              >
                <span aria-hidden="true">{NODE_KIND_EMOJI[node.kind]}</span>
                <b>{n}</b>
              </button>
            );
          })}
        </div>
        <p className="isl-note isl-node-dir-note">
          {t('노드를 탭하면 그 노드에 일꾼을 배치하거나 뺄 수 있어요 · 노드는 고갈되지 않아요 · 시작 노드 {n}개', { n: state.nodes.length })}
        </p>
      </section>

      <ul className="isl-res-list">
        {RESOURCE_ORDER.map((kind) => {
          const info = RESOURCE_INFO[kind];
          const count = g.store[kind] ?? 0;
          const grade = CONVERT_INGREDIENT_GRADE[kind];
          const convItem = grade ? shopStockItem(ingredientTarget?.kind, grade) : null;
          const matKey = CONVERT_MATERIAL_KEY[kind];
          const workersHere = focusCounts[kind] ?? 0;
          return (
            <li key={kind} className="isl-res-row" data-resource={kind} data-count={count}>
              <span className="isl-res-ico" aria-hidden="true">{info.emoji}</span>
              <div className="isl-res-mid">
                <b className="isl-res-name">
                  {t(info.name)} <em className="isl-res-count">{fmt(count)}</em>
                  {workersHere > 0 ? <small className="isl-res-workers"> · {t('일꾼 {n}명', { n: workersHere })}</small> : null}
                </b>
                <small className="isl-res-price">{t('1개 {n}G', { n: info.price })}</small>
              </div>
              <div className="isl-res-acts">
                <button
                  type="button"
                  className={count >= 1 ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
                  data-sell-one={kind}
                  disabled={count < 1}
                  onClick={() => onSell(kind, 1)}
                >
                  {t('1개 팔기 · +{n}G', { n: info.price })}
                </button>
                <button
                  type="button"
                  className={count >= 1 ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
                  data-sell-all={kind}
                  disabled={count < 1}
                  onClick={() => onSell(kind, 'all')}
                >
                  {t('전부 팔기 · +{n}G', { n: fmt(count * info.price) })}
                </button>
                {grade ? (
                  <button
                    type="button"
                    className={count >= CONVERT_INGREDIENT_COST ? 'isl-mini-btn is-conv' : 'isl-mini-btn is-conv is-off'}
                    data-convert-ing={kind}
                    data-convert-to={ingredientTarget?.kind ?? 'takeout-cafe'}
                    data-convert-item={convItem?.name ?? ''}
                    disabled={count < CONVERT_INGREDIENT_COST}
                    title={t('{shop} 재고로 전환', { shop: t(ingredientTarget?.name ?? '테이크아웃 카페') })}
                    onClick={() => onConvertIngredient(kind)}
                  >
                    {t('{item} 1칸 · {n}개', {
                      n: CONVERT_INGREDIENT_COST,
                      item: t(convItem?.name ?? (grade === 'local' ? '로컬' : '기본')),
                    })}
                  </button>
                ) : null}
                {matKey ? (
                  <button
                    type="button"
                    className={count >= 1 ? 'isl-mini-btn is-conv' : 'isl-mini-btn is-conv is-off'}
                    data-convert-mat={kind}
                    disabled={count < 1}
                    onClick={() => onConvertMaterial(kind)}
                  >
                    {t('건설 자재로 · {n}개 → {mat}', {
                      n: count,
                      mat: t(matKey === 'wood' ? '목재' : matKey === 'stone' ? '돌' : '강철'),
                    })}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <section className="isl-card isl-gather-workers">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('일꾼')} <small>{t('{n}/{max}명', { n: g.workers.length, max: 8 })}</small></h4>
          {nextHire !== null ? (
            <button
              type="button"
              className={state.resources.coin >= nextHire ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
              data-hire-worker="1"
              data-cost={nextHire}
              onClick={() => onHireWorker()}
            >
              {t('일꾼 증원 · {cost}G', { cost: fmt(nextHire) })}
            </button>
          ) : (
            <span className="isl-mini-btn is-toggle is-on">{t('일꾼 가득 참')}</span>
          )}
        </div>
        <ul className="isl-worker-list">
          {g.workers.map((w) => {
            const info = RESOURCE_INFO[w.focus];
            const node = w.nodeId ? state.nodes.find((n) => n.id === w.nodeId) : undefined;
            return (
              <li key={w.id} className="isl-worker-row" data-worker={w.id} data-focus={w.focus} data-worker-node={w.nodeId ?? ''}>
                <span className="isl-worker-ico" aria-hidden="true">🧑‍🌾</span>
                <b className="isl-worker-name">{t('일꾼 {n}', { n: Number(w.id.replace(/\D/g, '')) || 1 })}</b>
                <span className="isl-worker-focus">
                  {node ? `${NODE_KIND_EMOJI[node.kind]} ${t(info.name)}` : `💤 ${t('유휴')}`}
                </span>
                <button
                  type="button"
                  className="isl-mini-btn"
                  data-cycle-focus={w.id}
                  aria-label={t('집중 자원 바꾸기')}
                  title={t('집중 자원 바꾸기')}
                  onClick={() => onCycleFocus(w.id)}
                >
                  ↻ {t('바꾸기')}
                </button>
                {w.nodeId ? (
                  <button
                    type="button"
                    className="isl-mini-btn"
                    data-unassign-worker={w.id}
                    aria-label={t('배치 해제')}
                    title={t('배치 해제')}
                    onClick={() => onUnassign(w.id)}
                  >
                    💤
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <ul className="isl-upg-list">
        {upgrades.map((u) => {
          const cost = upgradeCostFor(g, u.key);
          const canBuy = cost !== null && state.resources.coin >= cost;
          return (
            <li key={u.key} className="isl-upg-row" data-upgrade={u.key} data-lv={u.lv}>
              <div className="isl-upg-mid">
                <b>{t(u.name)} <small>Lv.{u.lv}</small></b>
                <small>{u.desc} · {t('다음')} {u.nextDesc}</small>
              </div>
              {cost === null ? (
                <span className="isl-mini-btn is-toggle is-on">{t('최고')}</span>
              ) : (
                <button
                  type="button"
                  className={canBuy ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
                  data-upgrade-btn={u.key}
                  data-cost={cost}
                  onClick={() => onUpgrade(u.key)}
                >
                  {t('강화 · {cost}G', { cost: fmt(cost) })}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <p className="isl-note">
        <span aria-hidden="true">💡</span>
        {t('노드를 톡 탭하면 그 노드 시트가 열려요 · 일꾼은 배치된 노드와 가장 가까운 보관소를 끝없이 왕복해요')}
      </p>
    </IslandSheet>
  );
}

/* ==========================================================================
   ③-3 자원 노드 시트 (Phase 14) — 노드를 톡 탭하면 열리는 노드 전용 패널
   배치된 일꾼 수 · 유휴/전체 일꾼 · 채취 속도/예상 분당 수확량 · 가장 가까운 보관소까지 거리·왕복 시간
   [+ 일꾼 배치] / [− 일꾼 빼기] / 다른 노드에서 데려오기 / 여기에 고용 / 빠른 채집(+1)
   ========================================================================== */

interface NodeActions {
  onAssign: (nodeId: string) => void;
  onRemove: (nodeId: string) => void;
  onTransfer: (nodeId: string) => void;
  onHireAtNode: (nodeId: string) => void;
  onQuickGather: (nodeId: string) => void;
  onOpenGather: () => void;
}

export function NodeSheet({
  state,
  nodeId,
  onClose,
  onToast,
  onAssign,
  onRemove,
  onTransfer,
  onHireAtNode,
  onQuickGather,
  onOpenGather,
}: SheetProps & { nodeId: string } & NodeActions) {
  const { t } = useI18n();
  void onToast;
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  const g = state.gather;
  const resource = NODE_KIND_RESOURCE[node.kind];
  const info = RESOURCE_INFO[resource];
  const depotInfo = nodeDepotInfo(state, node);
  const assigned = workerCountAtNode(g, node.id);
  const idle = idleWorkers(g).length;
  const working = g.workers.length - idle;
  const otherAssigned = working - assigned;
  const nextHire = workerHireCost(g.workers.length);
  const now = absoluteGameMinute(state);
  const cooldown = node.tapReadyAt !== undefined && node.tapReadyAt > now ? node.tapReadyAt - now : 0;
  const cap = totalWarehouseCap(state);
  const stored = totalStored(g);
  const nodeNo = Number(node.id.replace(/\D/g, '')) || 1;
  const workersHere = g.workers.filter((w) => w.nodeId === node.id);
  const perWorkerStr = depotInfo.perWorkerPerMinute.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

  return (
    <IslandSheet
      id="islNodeTitle"
      title={`${NODE_KIND_EMOJI[node.kind]} ${t(NODE_KIND_LABEL[node.kind])} #${nodeNo} · ${t(info.name)}`}
      sub={t('일꾼을 배치하면 이 노드에서 끝없이 캐서 가장 가까운 보관소로 나릅니다')}
      className="isl-node"
      onClose={onClose}
      headRight={
        <span
          className="isl-rating isl-node-assigned-pill"
          data-node-assigned={assigned}
          data-node-id={node.id}
          data-node-kind={node.kind}
        >
          👷 {t('{n}명', { n: assigned })}
        </span>
      }
    >
      <ul className="isl-node-stats">
        <li data-node-stat="workers">
          <span aria-hidden="true">👷</span>
          <b>{t('배치 {a}명', { a: assigned })}</b>
          <small>{t('유휴 {b}명 · 일하는 일꾼 {c}/{max}명', { b: idle, c: working, max: MAX_WORKERS })}</small>
        </li>
        <li data-node-stat="speed" data-per-worker={depotInfo.perWorkerPerMinute} data-per-minute={depotInfo.totalPerMinute}>
          <span aria-hidden="true">⛏️</span>
          <b>{t('채취 {m}게임분 주기 · 1회 {c}개', { m: gatherMinutes(g), c: carryCap(g) })}</b>
          <small>{t('일꾼 1명당 +{a}/분 · 지금 {n}명 +{b}/분', { a: perWorkerStr, n: assigned, b: depotInfo.totalPerMinute })}</small>
        </li>
        <li
          data-node-stat="depot"
          data-depot-id={depotInfo.depotId ?? ''}
          data-depot-tiles={depotInfo.tiles}
          data-depot-roundtrip={depotInfo.roundTripMinutes}
          data-depots={depotInfo.depots}
        >
          <span aria-hidden="true">📦</span>
          <b>{t('가장 가까운 보관소까지 {n}칸 · 왕복 {m}게임분', { n: depotInfo.tiles, m: depotInfo.roundTripMinutes })}</b>
          <small>{t('보관소 {n}곳 중 최단 거리 · 공유 보관 {a}/{cap}칸', { n: depotInfo.depots, a: fmt(stored), cap: fmt(cap) })}</small>
        </li>
      </ul>

      <div className="isl-node-acts">
        <button
          type="button"
          className={idle > 0 ? 'isl-btn is-primary' : 'isl-btn is-primary is-soft'}
          data-assign-node={node.id}
          data-idle={idle}
          onClick={() => onAssign(node.id)}
        >
          ➕ {t('일꾼 배치')}
        </button>
        <button
          type="button"
          className={assigned > 0 ? 'isl-btn' : 'isl-btn is-soft'}
          data-remove-node={node.id}
          onClick={() => onRemove(node.id)}
        >
          ➖ {t('일꾼 빼기')}
        </button>
        {idle === 0 && otherAssigned > 0 ? (
          <button type="button" className="isl-btn" data-transfer-node={node.id} onClick={() => onTransfer(node.id)}>
            🔁 {t('다른 노드에서 1명 데려오기')}
          </button>
        ) : null}
        {nextHire !== null ? (
          <button
            type="button"
            className={state.resources.coin >= nextHire ? 'isl-btn' : 'isl-btn is-soft'}
            data-hire-node={node.id}
            data-cost={nextHire}
            onClick={() => onHireAtNode(node.id)}
          >
            🧑‍🌾 {t('여기에 일꾼 고용 · {cost}G', { cost: fmt(nextHire) })}
          </button>
        ) : (
          <span className="isl-mini-btn is-toggle is-on">{t('일꾼 가득 참')}</span>
        )}
        <button
          type="button"
          className={cooldown > 0 ? 'isl-btn is-soft' : 'isl-btn'}
          data-quick-gather={node.id}
          data-cooldown={cooldown}
          onClick={() => onQuickGather(node.id)}
        >
          ⚡ {cooldown > 0 ? t('빠른 채집 · {n}분 뒤', { n: cooldown }) : t('빠른 채집 +1')}
        </button>
        <button type="button" className="isl-btn is-ghost" data-open-gather="1" onClick={onOpenGather}>
          📦 {t('채취 트레이 열기')}
        </button>
      </div>

      <p className="isl-note isl-node-hint">
        <span aria-hidden="true">💡</span>{' '}
        {idle > 0
          ? t('유휴 일꾼 {n}명이 보관소에서 기다려요 — [일꾼 배치]를 누르면 이 노드로 출발해요', { n: idle })
          : otherAssigned > 0
            ? t('유휴 일꾼이 없어요 — 다른 노드에서 1명 데려오거나 여기에 바로 고용해 보세요')
            : t('모든 일꾼이 일하고 있어요 — 일꾼을 고용하면 이 노드에 바로 배치돼요')}
      </p>
      <p className="isl-note">
        <span aria-hidden="true">♻️</span> {t('이 노드는 고갈되지 않아요 · 보관소를 더 가까이 지으면 왕복 거리가 줄어요 · 빠른 채집은 {n}게임분 쿨다운', { n: TAP_COOLDOWN_MINUTES })}
      </p>

      {workersHere.length > 0 ? (
        <ul className="isl-worker-list isl-node-workers">
          {workersHere.map((w) => (
            <li key={w.id} className="isl-worker-row" data-node-worker={w.id} data-phase={w.phase}>
              <span className="isl-worker-ico" aria-hidden="true">🧑‍🌾</span>
              <b className="isl-worker-name">{t('일꾼 {n}', { n: Number(w.id.replace(/\D/g, '')) || 1 })}</b>
              <span className="isl-worker-focus">
                {w.phase === 'gather'
                  ? `⛏️ ${t('캐는 중')}`
                  : w.phase === 'toWarehouse' || w.phase === 'deposit'
                    ? `📦 ${t('나르는 중')}`
                    : w.phase === 'toNode'
                      ? `🚶 ${t('가는 중')}`
                      : `💤 ${t('유휴')}`}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </IslandSheet>
  );
}

/* ==========================================================================
   ④ 확장 시트 — 현재 섬 레벨·크기 → 다음 단계 비용·조건 (state.island · state.resources)
   ========================================================================== */

function ExpandSection({
  state,
  onToast,
  onExpand,
  onStartLand,
  onStartLandDelete,
}: { state: IslandState; onToast: (text: string) => void; onExpand: () => void; onStartLand: () => void; onStartLandDelete: () => void }) {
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
    <>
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
        <h4 className="isl-sec-title">➕🏝️ {t('한 칸씩 땅 사기')}</h4>
        <p className="isl-exp-keep">
          {t('해안에 붙은 바다 칸을 한 칸씩 사서 땅으로 늘려요 · 지금까지 {n}칸', { n: island.reclaimed ?? 0 })}
        </p>
        <button type="button" className="isl-btn is-primary isl-block-btn" onClick={onStartLand}>
          ➕ {t('땅 사기 · 초록 칸 탭하면 바로 구매 · 한 칸 {cost}G', { cost: fmt(landTilePrice(state)) })}
        </button>
        <button
          type="button"
          className="isl-btn isl-block-btn"
          onClick={onStartLandDelete}
          disabled={deletableLandTiles(state).length === 0}
        >
          ➖ {t('땅 지우기 · 산 땅만 · 환급 +{n}G', { n: fmt(landTileRefund(state)) })}
        </button>
      </section>

      <section className="isl-card">
        <h4 className="isl-sec-title">{t('확장 비용')}</h4>
        <div className="isl-build-cost isl-exp-cost">
          <span className="isl-cost-chip is-coin" title={t('코인')}>🪙{fmt(next.coin)}</span>
          {next.wood ? <span className="isl-cost-chip" title={t('목재')}>🪵{next.wood}</span> : null}
          {next.stone ? <span className="isl-cost-chip" title={t('돌')}>🪨{next.stone}</span> : null}
          {next.steel ? <span className="isl-cost-chip" title={t('강철')}>🔩{next.steel}</span> : null}
          {next.glass ? <span className="isl-cost-chip" title={t('유리')}>🪟{next.glass}</span> : null}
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
    </>
  );
}

/* ==========================================================================
   ④-2 확장 시트 — 하단 도크 「확장」 탭 (Phase 13) · 건설 시트 안의 확장 섹션과 같은 내용
   ========================================================================== */

export function ExpandSheet({
  state,
  onClose,
  onToast,
  onExpand,
  onStartLand,
  onStartLandDelete,
}: SheetProps & { onExpand: () => void; onStartLand: () => void; onStartLandDelete: () => void }) {
  const { t } = useI18n();
  return (
    <IslandSheet
      id="islExpandTitle"
      title={t('확장')}
      sub={t('섬을 넓히면 새 가게와 풍경이 열려요')}
      className="isl-expand"
      onClose={onClose}
    >
      <ExpandSection
        state={state}
        onToast={onToast}
        onExpand={onExpand}
        onStartLand={onStartLand}
        onStartLandDelete={onStartLandDelete}
      />
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑤ 가게 관리 시트 — 테이크아웃 카페 탭 시 열림 (실제 상태: 카페·직원·재고·리뷰)
   ========================================================================== */

export function ShopSheet({
  state,
  onClose,
  onToast,
  shopId,
  onHire,
  onSkillUp,
  onBuyIngredient,
  onRecovery,
  onBuyRobot,
  onToggleRobot,
  onBuyAutoOrder,
  onToggleAutoOrder,
}: SheetProps &
  StaffActions &
  AutomationActions & {
    shopId: string;
    onBuyIngredient: (shopId: string, grade: IngredientGrade) => void;
    onRecovery: (key: RecoveryKey) => void;
  }) {
  const { t } = useI18n();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  void onToast;
  const building = state.buildings.find((b) => b.id === shopId);
  if (!building || !isShopKind(building.kind)) return null;

  const rating = shopRating(state, building.id);
  const stock = stockSummary(state, building);
  const restStock = Math.max(0, stock.capacity - stock.total);
  const needsStock = shopNeedsStock(building.kind);
  const soldOut = needsStock && stock.total === 0;
  const reviews = state.reviews.filter((review) => review.shopId === building.id).slice(0, 12);
  const byGrade = stockByGrade(state, building.id);
  const stockProfile = shopStockProfile(building.kind);
  const stockSection = shopStockSection(building.kind);
  const freshLots = freshLotsSummary(state, building.id);
  const causes = rootCauseSummary(state, building.id);
  const discards = state.opsLog.filter((entry) => entry.kind === 'freshDiscard' && entry.shopId === building.id).slice(0, 2);
  // Phase 10 — 시즌 한정 시설 · 펜션 숙박 · 자동 발주
  const seasonDef = shopSeason(building.kind);
  const openNow = isShopOpen(building, state.time.season);
  const seasonName = seasonDef ? t(SEASON_LABEL_KEYS[seasonDef]) : '';
  const isPension = building.kind === 'pension';
  const stayCount = state.sim.guests.filter((g) => g.phase === 'stay' && g.shopId === building.id).length;
  const pensionCond = isPension ? pensionMorningCondition(state, building) : null;
  const autoState = state.automation.autoOrder.owned
    ? state.automation.autoOrder.enabled
      ? t('자동 발주 ON')
      : t('자동 발주 OFF')
    : t('자동 발주 · Lv.3 해금');
  const autoOn = state.automation.autoOrder.owned && state.automation.autoOrder.enabled;

  return (
    <IslandSheet
      id="islShopTitle"
      title={t(building.name)}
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
          <b>{t('{n}명', { n: building.waiting ?? 0 })}</b>
        </div>
        <div className="isl-stat">
          <span>{t('오늘 매출')}</span>
          <b>{fmt(building.todaySales ?? 0)}G</b>
        </div>
        {isPension ? (
          <div className="isl-stat" data-stay={stayCount}>
            <span>{t('숙박 중')}</span>
            <b>{t('{n}팀', { n: stayCount })}</b>
          </div>
        ) : null}
      </div>

      {!openNow ? (
        <p className="isl-offseason-note" role="status" data-offseason="1">
          <span aria-hidden="true">🌙</span>
          {t('시즌 휴업 중 · {season}에 영업해요 (자리 유지 · 유지비·평판 감점 없음)', { season: seasonName })}
        </p>
      ) : null}

      {pensionCond ? (
        <p className="isl-pension-note" data-pension-chance={pensionCond.chance.toFixed(2)}>
          <span aria-hidden="true">🛏️</span>
          {t('1박 체류 · 다음 날 아침 리뷰 (조명 {l}% · 청결 {c}% · 온기 {w}% · 서비스 {s}%) → 만족 {p}%', {
            l: Math.round(pensionCond.lighting * 100),
            c: Math.round(pensionCond.clean * 100),
            w: Math.round(pensionCond.warmth * 100),
            s: Math.round(pensionCond.service * 100),
            p: Math.round(pensionCond.chance * 100),
          })}
        </p>
      ) : null}

      {soldOut ? (
        <p className="isl-soldout-note" role="status" data-soldout="1">
          <span aria-hidden="true">🚫</span>
          {t('품절 · {item} 채워 주세요', { item: t(stockProfile.grades.basic.name) })}
        </p>
      ) : null}

      {/* 직원 스킬 3축 + 고용/스킬업 (Phase 8 실제 동작) */}
      <section className="isl-shop-block">
        <h4 className="isl-sec-title">{t('직원 스킬')}</h4>
        <StaffBlock state={state} building={building} onHire={onHire} onSkillUp={onSkillUp} />
      </section>

      {/* 재고 게이지 — 등급별 색 + 신선도 (식자재 없이 운영되는 시설은 안내만) */}
      {!needsStock ? (
        <section className="isl-shop-block">
          <h4 className="isl-sec-title">{t('재고')}</h4>
          <p className="isl-note" data-nostock="1">
            <span aria-hidden="true">✨</span>
            {t('이 시설은 재고 품목 없이 운영돼요 · 품절·헛걸음 없음')}
          </p>
        </section>
      ) : (
      <section className="isl-shop-block">
        <div className="isl-block-head">
          <h4 className="isl-sec-title" data-stock-section={building.kind}>
            <span aria-hidden="true">{stockSection.emoji}</span> {t(stockSection.name)}
          </h4>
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
          {GRADES.map((grade) => {
            const item = stockProfile.grades[grade.id];
            return (
              <li key={grade.id} data-grade={grade.id} title={t(grade.name)}>
                <i style={{ background: grade.color }} aria-hidden="true" />
                {item.emoji} {t(item.name)} <b>{stock.byGrade[grade.id]}</b>
              </li>
            );
          })}
        </ul>

        {/* Phase 8 — 신선도: 프리미엄·특산만 (5일 최상 → 6일 하락 → 7일 폐기) */}
        <div className="isl-fresh-list" data-fresh-count={freshLots.length}>
          {freshLots.length === 0 ? (
            <span className="isl-fresh-label">
              {t('신선도')} <b>{t('없음')}</b>
            </span>
          ) : (
            freshLots.map((lot) => (
              <span key={lot.grade} className={`isl-fresh-row is-${lot.state}`} data-fresh-grade={lot.grade} data-fresh-days={lot.freshDaysLeft}>
                <em>{stockProfile.grades[lot.grade].emoji} {t(stockProfile.grades[lot.grade].name)}</em>
                <b>{`D-${lot.freshDaysLeft}`}</b>
                <span>{lot.state === 'degraded' ? `⚠ ${t('신선도 하락 · 보정 절반')}` : t('신선도 최상')}</span>
                <small>{t('{n}칸', { n: lot.qty })}</small>
              </span>
            ))
          )}
        </div>
        {discards.map((entry) => (
          <p key={entry.id} className="isl-discard-note">
            <span aria-hidden="true">♻️</span>
            {t('{grade} {qty}칸이 신선도 만료로 폐기됐어요', { grade: t(stockProfile.grades[entry.grade].name), qty: entry.qty })}
          </p>
        ))}
        <div className="isl-fresh">
          <span className={autoOn ? 'isl-chip is-on' : 'isl-chip is-off'} data-auto-chip={autoOn ? 'on' : 'off'}>
            {autoState}
          </span>
        </div>
      </section>
      )}

      {/* 식자재 등급별 구매 — 오늘의 시세(0.8~1.3배) + 어제 대분 화살표 */}
      {needsStock ? (
      <section className="isl-shop-block">
        <div className="isl-block-head">
          <h4 className="isl-sec-title" data-buy-section={building.kind}>
            <span aria-hidden="true">{stockSection.emoji}</span> {t('{section} 구매', { section: t(stockSection.name) })}
          </h4>
          <span className="isl-market-label">{t('오늘의 시세')}</span>
        </div>
        <div className="isl-grade-grid">
          {GRADES.map((grade) => {
            const price = marketPriceFor(state, grade.id);
            const trend = marketTrendFor(state, grade.id);
            const trendLabel =
              trend === 'up' ? t('어제보다 비싸요') : trend === 'down' ? t('어제보다 싸요') : t('어제와 같아요');
            const item = stockProfile.grades[grade.id];
            return (
              <button
                key={grade.id}
                type="button"
                className={`isl-grade is-${grade.id}`}
                data-grade={grade.id}
                data-price={price}
                data-trend={trend}
                data-item={item.name}
                onClick={() => onBuyIngredient(building.id, grade.id)}
                aria-label={`${t(item.name)} ${t('1칸 구매')} ${price}G · ${trendLabel}`}
                title={`${trendLabel} · ${t(grade.name)}`}
              >
                <span className="isl-grade-emoji" aria-hidden="true">{item.emoji}</span>
                <span className="isl-grade-name">{t(item.name)}</span>
                <b className="isl-grade-price">
                  {price}G
                  <small className={`isl-trend is-${trend}`} aria-hidden="true">
                    {trend === 'up' ? '▲' : trend === 'down' ? '▼' : '–'}
                  </small>
                </b>
                <small className="isl-grade-have">{t('{n}칸', { n: byGrade[grade.id] })}</small>
              </button>
            );
          })}
        </div>
      </section>
      ) : null}

      {/* Phase 8 — 최근 악평 원인 분석 (GDD §6-3) */}
      <section className="isl-shop-block isl-rootcause">
        <h4 className="isl-sec-title">{t('최근 악평 원인')}</h4>
        {causes.length === 0 ? (
          <p className="isl-note">
            <span aria-hidden="true">💬</span>
            {t('최근 악평이 없어요')}
          </p>
        ) : (
          <ul className="isl-cause-list">
            {causes.map((cause) => (
              <li key={cause.cause} data-cause={cause.cause}>
                <span className="isl-cause-label">{t(CAUSE_LABEL[cause.cause])}</span>
                <span className="isl-cause-bar" aria-hidden="true">
                  <i style={{ width: `${Math.max(4, cause.pct)}%` }} />
                </span>
                <b>{cause.pct}%</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Phase 8 — 사과 할인 / 리모델링 데이 회복 액션 (GDD §10-G ①) */}
      <section className="isl-shop-block isl-recovery">
        <h4 className="isl-sec-title">{t('회복 액션')}</h4>
        <div className="isl-recovery-grid">
          {(['apology', 'remodeling'] as const).map((key) => {
            const status = recoveryStatus(state, key);
            const spec = RECOVERY_SPEC[key];
            const label = key === 'apology' ? '사과 할인' : '리모델링 데이';
            const desc =
              key === 'apology' ? '+15%p 만족 · 단가 -20% · 1일' : '+25%p 만족 · 평판 하한 +0.2 · 1일';
            const stateText = status.active
              ? t('오늘 적용 중')
              : status.cooldownLeft > 0
                ? t('쿨다운 {n}일', { n: status.cooldownLeft })
                : `${fmt(spec.cost)}G`;
            const cls = `isl-recovery-btn is-${key}${status.active ? ' is-active' : ''}${!status.canBuy && !status.active ? ' is-cool' : ''}`;
            return (
              <button
                key={key}
                type="button"
                className={cls}
                data-recovery={key}
                aria-disabled={!status.canBuy}
                onClick={() => onRecovery(key)}
              >
                <b>{t(label)}</b>
                <span>{t(desc)}</span>
                <em>{stateText}</em>
              </button>
            );
          })}
        </div>
      </section>

      {/* 리뷰 보기 */}
      <div className="isl-shop-acts">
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

      {/* Phase 13 — 직원 탭이 사라져 자동화 도우미(청소 로봇·자동 발주)는 가게 관리 시트 안으로 들어왔다 */}
      <AutomationBlock
        state={state}
        shopKind={building.kind}
        onBuyRobot={onBuyRobot}
        onToggleRobot={onToggleRobot}
        onBuyAutoOrder={onBuyAutoOrder}
        onToggleAutoOrder={onToggleAutoOrder}
      />
    </IslandSheet>
  );
}

/* ==========================================================================
   ⑥ 하루 정산 — 02:00 취침 전 정산 영수증 (Phase 5: 실제 상태를 읽는다)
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
  const adSpend = state.marketing.todayAdSpend;
  const extraSales = state.marketing.todayExtraSales;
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
        {adSpend > 0 ? (
          <div>
            <dt>{t('추가 매출')}</dt>
            <dd>+{fmt(extraSales)}G</dd>
          </div>
        ) : null}
        <div className="is-total">
          <dt>{t('순이익')}</dt>
          <dd>{net < 0 ? `-${fmt(-net)}G` : `${fmt(net)}G`}</dd>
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
  { kind: 'settle', emoji: '🧾', name: '하루 정산', desc: '02:00 취침 전에 뜨는 하루 정산' },
  { kind: 'festival', emoji: '🌸', name: '축제 배너', desc: '캔버스 위에 뜨는 계절 축제 알림' },
  { kind: 'ending', emoji: '🏆', name: '엔딩 성적표', desc: '엔딩 조건을 채우면 뜨는 성적표' },
];

interface PreviewSheetProps {
  onClose: () => void;
  onPick: (kind: PreviewKind) => void;
  /** 새 게임(초기화) — 확인 팝업에서 확인을 누르면 부른다 */
  onReset: () => void;
  /** Phase 11 — 소리 설정 (settings.sound 저장·복원) */
  sound: SoundSettings;
  onChangeSound: (patch: Partial<SoundSettings>) => void;
  /** Phase 11 — Supabase 자동 백업 상태 */
  backup: CloudBackupUiState;
  onBackupNow: () => void;
  onRestoreRemote: () => void;
  onConflictChoice: (choice: 'local' | 'remote') => void;
}

/** ISO 시각을 짧은 지역 시각으로 — 백업 상태 표시용 */
function formatBackupTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getMonth() + 1}.${d.getDate()} ${hh}:${mm}`;
}

function SoundSliderRow({
  label,
  settingKey,
  on,
  volume,
  disabled,
  onToggle,
  onVolume,
}: {
  label: string;
  settingKey: 'bgm' | 'sfx' | 'ambient';
  on: boolean;
  volume: number;
  disabled: boolean;
  onToggle: () => void;
  onVolume: (value: number) => void;
}) {
  const { t } = useI18n();
  return (
    <div className={disabled ? 'isl-sound-row is-off' : 'isl-sound-row'} data-sound-row={settingKey}>
      <button
        type="button"
        className={on && !disabled ? 'isl-toggle is-on' : 'isl-toggle'}
        aria-pressed={on}
        aria-label={`${label} ${on ? t('켜짐') : t('꺼짐')}`}
        disabled={disabled}
        onClick={onToggle}
      >
        {label}
      </button>
      <input
        type="range"
        className="isl-sound-range"
        min={0}
        max={100}
        step={1}
        value={volume}
        disabled={disabled || !on}
        aria-label={`${label} ${t('볼륨')}`}
        data-sound-volume={settingKey}
        onChange={(event) => onVolume(Number(event.target.value))}
      />
      <b className="isl-sound-val">{volume}</b>
    </div>
  );
}

export function PreviewSheet({
  onClose,
  onPick,
  onReset,
  sound,
  onChangeSound,
  backup,
  onBackupNow,
  onRestoreRemote,
  onConflictChoice,
}: PreviewSheetProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const lastBackup = formatBackupTime(backup.lastBackupAt);
  const backupDisabled = backup.status === 'guest' || backup.status === 'signed_out' || backup.status === 'syncing';
  const backupStatusText =
    backup.status === 'guest'
      ? t('게스트 모드 · 이 기기에만 저장돼요')
      : backup.status === 'signed_out'
        ? t('로그인하면 자동으로 백업돼요')
        : backup.status === 'syncing'
          ? t('백업 중…')
          : backup.status === 'offline'
            ? t('오프라인 · 기기에 저장하고 있어요')
            : backup.status === 'error'
              ? t('백업을 다시 시도할게요')
              : backup.lastBackupAt
                ? t('마지막 백업 {time}', { time: lastBackup ?? backup.lastBackupAt })
                : t('백업 없음');

  return (
    <IslandSheet
      id="islPreviewTitle"
      title={`⚙️ ${t('설정')}`}
      sub={t('화면 미리보기 · 소리 설정 · 구름 백업')}
      className="isl-preview"
      onClose={onClose}
    >
      {/* Phase 11 — 소리 설정 (Web Audio 합성 · BGM 은 배속과 무관하게 1x 고정) */}
      <div className="isl-sound-block" data-sound-block>
        <div className="isl-sound-head">
          <b>{t('소리 설정')}</b>
          <button
            type="button"
            className={sound.enabled ? 'isl-toggle is-on' : 'isl-toggle'}
            aria-pressed={sound.enabled}
            aria-label={`${t('소리')} ${sound.enabled ? '켜짐' : '꺼짐'}`}
            data-sound-toggle="master"
            onClick={() => onChangeSound({ enabled: !sound.enabled })}
          >
            {sound.enabled ? t('켜짐') : t('꺼짐')}
          </button>
        </div>
        <div className="isl-sound-row is-master" data-sound-row="master">
          <span className="isl-sound-name">{t('마스터 볼륨')}</span>
          <input
            type="range"
            className="isl-sound-range"
            min={0}
            max={100}
            step={1}
            value={sound.volume}
            disabled={!sound.enabled}
            aria-label={t('마스터 볼륨')}
            data-sound-volume="master"
            onChange={(event) => onChangeSound({ volume: Number(event.target.value) })}
          />
          <b className="isl-sound-val">{sound.volume}</b>
        </div>
        <SoundSliderRow
          label={t('배경음악')}
          settingKey="bgm"
          on={sound.bgm}
          volume={sound.bgmVolume}
          disabled={!sound.enabled}
          onToggle={() => onChangeSound({ bgm: !sound.bgm })}
          onVolume={(value) => onChangeSound({ bgmVolume: value })}
        />
        <SoundSliderRow
          label={t('효과음')}
          settingKey="sfx"
          on={sound.sfx}
          volume={sound.sfxVolume}
          disabled={!sound.enabled}
          onToggle={() => onChangeSound({ sfx: !sound.sfx })}
          onVolume={(value) => onChangeSound({ sfxVolume: value })}
        />
        <SoundSliderRow
          label={t('환경음')}
          settingKey="ambient"
          on={sound.ambient}
          volume={sound.ambientVolume}
          disabled={!sound.enabled}
          onToggle={() => onChangeSound({ ambient: !sound.ambient })}
          onVolume={(value) => onChangeSound({ ambientVolume: value })}
        />
        <small className="isl-sound-note">
          {t('배경음악은 배속과 상관없이 항상 1x로 흐르고, 환경음은 시간대·날씨에 따라 달라져요')}
        </small>
      </div>

      {/* Phase 11 — Supabase 자동 백업 상태 · 지금 백업 · 서버에서 불러오기 */}
      <div className="isl-backup-block" data-backup-block data-backup-status={backup.status}>
        <div className="isl-sound-head">
          <b>{t('구름 백업')}</b>
          <span className={`isl-backup-pill is-${backup.status}`} data-backup-pill>
            {backupStatusText}
          </span>
        </div>
        {backup.requiresConfirm && backup.pendingRemote ? (
          <div className="isl-backup-conflict" role="status" data-backup-conflict>
            <p>{t('다른 기기의 백업이 더 최신이에요 · 어느 쪽을 쓸까요?')}</p>
            <div className="isl-confirm-acts">
              <button type="button" className="isl-btn is-ghost" data-backup-conflict="local" onClick={() => onConflictChoice('local')}>
                {t('로컬 유지')}
              </button>
              <button type="button" className="isl-btn is-primary" data-backup-conflict="remote" onClick={() => onConflictChoice('remote')}>
                {t('서버에서 불러오기')}
              </button>
            </div>
          </div>
        ) : null}
        <div className="isl-backup-acts">
          <button
            type="button"
            className="isl-btn is-ghost"
            data-backup-action="now"
            disabled={backupDisabled}
            onClick={onBackupNow}
          >
            {t('지금 백업')}
          </button>
          <button
            type="button"
            className="isl-btn is-ghost"
            data-backup-action="restore"
            disabled={backupDisabled}
            onClick={onRestoreRemote}
          >
            {t('서버에서 불러오기')}
          </button>
        </div>
        <small className="isl-sound-note">
          {t('60초마다 · 메뉴를 닫을 때 · 하루 정산 때 자동으로 백업해요')}
        </small>
      </div>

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
        {confirming ? (
          <div className="isl-reset-confirm" role="status">
            <p>{t('저장된 섬을 지우고 처음 상태로 돌아가요. 되돌릴 수 없어요.')}</p>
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
        ) : (
          <button type="button" className="isl-preview-item is-reset" onClick={() => setConfirming(true)}>
            <span className="isl-preview-emoji" aria-hidden="true">♻️</span>
            <span className="isl-preview-text">
              <b>{t('새 게임(초기화)')}</b>
              <small>{t('저장된 섬을 지우고 처음부터 시작해요')}</small>
            </span>
            <span className="isl-preview-go" aria-hidden="true">›</span>
          </button>
        )}
      </div>
    </IslandSheet>
  );
}
