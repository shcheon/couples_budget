import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';
import { useI18n } from '../lib/i18n';
import {
  CHANNELS,
  GRADES,
  SHOPS,
  SKILLS,
  skillUpCost,
  type DummyShop,
} from '../lib/island/dummy';
import { SEASON_LABEL_KEYS } from '../lib/island/initialState';
import { LANDSCAPE_SPECS, MATERIAL_PRICES, landTilePrice, landTileRefund, deletableLandTiles, type MaterialKey } from '../lib/island/build';
import { AUTO_ORDER_COST, ROBOT_COST } from '../lib/island/automation';
import {
  isShopOpen,
  shopNeedsStock,
  shopSeason,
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
  carryCap,
  formatGatherSeconds,
  gatherSeconds,
  gatherSecondsAt,
  idleWorkers,
  MAX_GATHER_LEVEL,
  MAX_WORKERS,
  NODE_CAPACITY,
  nodeRemaining,
  nodeRoundTrip,
  NODE_KIND_EMOJI,
  NODE_KIND_LABEL,
  NODE_KIND_RESOURCE,
  RESOURCE_INFO,
  workerCountAtNode,
  upgradeCostFor,
  upgradeLevel,
  workerHireCost,
  workerTilesPerSec,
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

/* ---------- 건물 패널 우측 상단 철거 버튼 (모든 건물 동일) ---------- */

export interface DemolishProps {
  /** 철거 가능 여부 — 보호 건물은 버튼 자체를 숨긴다 (누를 수 있는 버튼은 절대 실패하지 않는다) */
  canDemolish: boolean;
  /** 첫 탭 뒤 확인 상태 */
  confirm: boolean;
  onDemolish: () => void;
}

/** 철거 이미지 버튼 — 패널 우측 상단, 한 번 누르면 확인 상태로 바뀌고 다시 누르면 철거 */
export function DemolishButton({ canDemolish, confirm, onDemolish }: DemolishProps) {
  const { t } = useI18n();
  if (!canDemolish) return null;
  const label = confirm ? t('정말 철거할까요?') : t('철거');
  return (
    <button
      type="button"
      className={`isl-demolish-btn${confirm ? ' is-confirm' : ''}`}
      aria-label={label}
      title={label}
      onClick={onDemolish}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M4 20h16" />
        <path d="M6 20v-6l4-3v9" />
        <path d="M14 20v-9l4 3v6" />
        <path d="M17.5 2.5 14 8" />
        <circle cx="18.6" cy="2.2" r="1.4" fill="currentColor" stroke="none" />
        <path d="m9 14 2 2M11 14l-2 2" />
      </svg>
      {confirm ? <span>{label}</span> : null}
    </button>
  );
}

/** 건물(가게·사무실·보관함 아닌 배치 항목) 패널 — 이름과 우측 상단 철거 버튼 */
export function BuildingSheet({ building, onClose, demolish, onMove }: { building: Building; onClose: () => void; demolish: DemolishProps; onMove?: () => void }) {
  const { t } = useI18n();
  return (
    <IslandSheet
      id="islBuildingTitle"
      title={t(building.name)}
      className="isl-building"
      onClose={onClose}
      headRight={<DemolishButton {...demolish} />}
    >
      {building.kind === 'vegetable-garden' ? (
        <p className="isl-note">{t('일꾼에게 🥬를 지정하면 여기서 수확해 저장고에 반납하고 코인을 받아요')}</p>
      ) : null}
      {building.kind === 'fishing-spot' ? (
        <p className="isl-note">{t('일꾼에게 🐟를 지정하면 여기서 낚시해 저장고에 반납하고 코인을 받아요')}</p>
      ) : null}
      {building.kind === 'dock' ? (
        <p className="isl-note">{t('관광객 배가 이 부두로 들어와요')}</p>
      ) : null}
      {building.kind === 'campfire' ? (
        <>
          <p className="isl-note">{t('모닥불 곁에서 쉬는 일꾼들이 이 자리로 모여요')}</p>
          {onMove ? (
            <div className="isl-node-acts">
              <button type="button" className="isl-btn is-primary" data-move-building={building.id} onClick={onMove}>
                🔥 {t('모닥불 이동')}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      <p className="isl-note">{t('철거하면 건설 비용 일부를 돌려받아요')}</p>
    </IslandSheet>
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
  onStartLand,
  onStartLandDelete,
}: SheetProps & {
  onPickBuild: (kind: BuildingKind) => void;
  onBuyMaterial: (material: MaterialKey) => void;
  onEditMode: () => void;
  onStartLand: () => void;
  onStartLandDelete: () => void;
}) {
  const { t } = useI18n();
  void onToast;
  const [category, setCategory] = useState<string | null>(null);
  const categories = [
    { id: 'food', emoji: '🍽️', name: '음식점', ids: ['sandwich','korean','pork','chinese','sushi','western','beef'] },
    { id: 'cafe', emoji: '☕', name: '카페', ids: ['takeout-cafe','bakery','drip-coffee'] },
    { id: 'tour', emoji: '🔭', name: '관광', ids: ['souvenir','observatory','museum','pool','garden','ski'] },
    { id: 'stay', emoji: '🛏️', name: '숙박 · 휴식', ids: ['bathhouse','pension','onsen'] },
    { id: 'props', emoji: '🌳', name: '소품 · 시설', ids: [] as string[] },
    { id: 'land', emoji: '🏝️', name: '땅 사기', ids: [] as string[] },
  ];
  const active = categories.find((c) => c.id === category);
  const shops = [...SHOPS].filter((shop) => active?.ids.includes(shop.id)).sort((a, b) => a.coin - b.coin);

  return (
    <IslandSheet
      id="islBuildTitle"
      title={`🏗️ ${t('건설')}`}
      sub={t('짓고 싶은 건물을 골라요 · 자유롭게 배치해요')}
      className="isl-build"
      onClose={onClose}
      headRight={active ? (
        <button type="button" className="isl-build-back" onClick={() => setCategory(null)} aria-label={t('카테고리로 돌아가기')} title={t('카테고리로 돌아가기')}>‹</button>
      ) : undefined}
    >
      {!active ? (
        <div className="isl-build-categories">
          {categories.map((c) => (
            <button key={c.id} type="button" className="isl-build-category" onClick={() => setCategory(c.id)}>
              <span aria-hidden="true">{c.emoji}</span><b>{t(c.name)}</b>
            </button>
          ))}
        </div>
      ) : (<>
      {category !== 'props' && category !== 'land' ? <ul className="isl-build-list">
        {shops.map((shop) => {
          const owned = !!shop.owned;
          const builtCount = state.buildings.filter((b) => b.kind === shop.id).length;
          return (
            <li key={shop.id} data-shop={shop.id} data-built={builtCount}>
              <button
                type="button"
                className="isl-build-card isl-tap-row"
                data-kind={shop.id}
                disabled={owned}
                onClick={() => onPickBuild(shop.id as BuildingKind)}
              >
                <span className="isl-shop-emoji" aria-hidden="true">{shop.emoji}</span>
                <span className="isl-build-mid">
                  <span className="isl-build-top">
                    <b className="isl-build-name">{t(shop.name)}</b>
                    <span className="isl-size-pill">{shop.size}</span>
                  </span>
                </span>
                <span className="isl-build-cost isl-cost-right">
                  <CostChips shop={shop} owned={owned} />
                </span>
                {owned ? <span className="isl-own-pill">{t('영업 중')}</span> : null}
              </button>
            </li>
          );
        })}
      </ul> : null}

      {category === 'land' ? (
        <LandSection state={state} onStartLand={onStartLand} onStartLandDelete={onStartLandDelete} />
      ) : null}

      {category === 'props' ? (<>
      <button type="button" className="isl-btn is-ghost isl-edit-mode-btn" onClick={onEditMode}>
        🗑️ {t('제거')}
      </button>
      <ul className="isl-land-list">
        {LANDSCAPE_SPECS.filter((spec) => spec.kind !== 'warehouse' && (spec.kind !== 'dock' || !state.buildings.some((b) => b.kind === 'dock'))).map((spec) => (
          <li key={spec.kind}>
            <button type="button" className="isl-land-card isl-tap-row" data-kind={spec.kind} onClick={() => onPickBuild(spec.kind)}>
              <span className="isl-shop-emoji" aria-hidden="true">{spec.emoji}</span>
              <span className="isl-build-mid">
                <span className="isl-build-top">
                  <b className="isl-build-name">{t(spec.name)}</b>
                  <span className="isl-size-pill">{spec.w}×{spec.h}</span>
                </span>
              </span>
              <span className="isl-build-cost isl-cost-right">
                {spec.cost.coin ? <span className="isl-cost-chip is-coin" title={t('코인')}>🪙{fmt(spec.cost.coin)}</span> : null}
                {spec.cost.wood ? <span className="isl-cost-chip" title={t('목재')}>🪵{spec.cost.wood}</span> : null}
                {spec.cost.stone ? <span className="isl-cost-chip" title={t('돌')}>🪨{spec.cost.stone}</span> : null}
                {spec.cost.steel ? <span className="isl-cost-chip" title={t('강철')}>🔩{spec.cost.steel}</span> : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
      </>) : null}
      </>)}

      {/* 부두 상인 고급 자재 구매 (강철 12G) */}
      {category === 'props' && state.buildings.some((b) => b.kind === 'dock') ? <section className="isl-card isl-merchant">
        <h4 className="isl-sec-title">{t('부두 상인')}</h4>
        <p className="isl-note">{t('강철 12G로 고급 자재를 사요')}</p>
        <div className="isl-merchant-row">
          {(['steel'] as const).map((mat) => (
            <div key={mat} className="isl-merchant-item">
              <span className="isl-shop-emoji" aria-hidden="true">{'🔩'}</span>
              <div className="isl-merchant-info">
                <b>{t('강철')}</b>
                <span>🪙{fmt(MATERIAL_PRICES[mat])}</span>
                <small>🎒{state.resources[mat]}</small>
              </div>
              <button
                type="button"
                className="isl-mini-btn is-buy"
                data-material={mat}
                onClick={() => onBuyMaterial(mat)}
                aria-label={`${t('강철')} ${t('구매')} ${fmt(MATERIAL_PRICES[mat])}G`}
              >
                {t('구매')}
              </button>
            </div>
          ))}
        </div>
      </section> : null}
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

/** 자동화 도우미: 청소 로봇 2,500G · 자동 발주 도우미 3,000G + ON/OFF 토글 */
function AutomationBlock({ state, shopKind, onBuyRobot, onToggleRobot, onBuyAutoOrder, onToggleAutoOrder }: { state: IslandState; shopKind: string } & AutomationActions) {
  const { t } = useI18n();
  const auto = state.automation;
  const autoBasicItem = shopStockItem(shopKind, 'basic');
  return (
    <section className="isl-card isl-automation" aria-label={t('자동화 도우미')} data-automation-unlocked="1">
      <h4 className="isl-sec-title">🤖 {t('자동화 도우미')}</h4>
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
              className="isl-mini-btn"
              data-buy="robot"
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
              className="isl-mini-btn"
              data-buy="autoOrder"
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
  demolish,
}: SheetProps & { onStart: (id: CampaignId) => void; onPromoteShop: (shopId: string) => void; demolish?: DemolishProps }) {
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
      headRight={demolish ? <DemolishButton {...demolish} /> : undefined}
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
        {' · '}
        <span aria-hidden="true">✨</span>
        {t('온기')} {fmt(state.resources.warmth)}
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
  onPickBuild: (kind: BuildingKind) => void;
  onUpgrade: (which: UpgradeKey) => void;
  onHireWorker: () => void;
  onFireWorker: (workerId: string) => void;
  onOpenNode: (nodeId: string) => void;
}

export function GatherSheet({ state, onClose, onToast, onPickBuild, onUpgrade, onHireWorker, onFireWorker, onOpenNode }: SheetProps & GatherActions) {
  const { t } = useI18n();
  void onToast;
  const g = state.gather;
  const nextHire = workerHireCost(g.workers.length);
  // 채취 시간은 현실 초로 보여 준다 — 지금(10초) → 강화 후(8초) (만렙이면 지금만)
  const speedLv = upgradeLevel(g, 'speed');
  const speedNow = formatGatherSeconds(gatherSeconds(g));
  const speedNext = speedLv < MAX_GATHER_LEVEL ? formatGatherSeconds(gatherSecondsAt(speedLv + 1)) : null;
  const speedValue = speedNext !== null ? t('{a}초 → {b}초', { a: speedNow, b: speedNext }) : t('{n}초', { n: speedNow });
  // 일꾼 이동 속도는 현실 초당 칸 수로 보여 준다 (Lv.1 2칸/초 → Lv.5 4.2칸/초)
  const workerSpeedValue = t('속도 {n}칸/초', { n: workerTilesPerSec(g).toFixed(1).replace(/\.0$/, '') });
  const assignedByNode: Record<string, number> = {};
  for (const w of g.workers) {
    if (w.nodeId) assignedByNode[w.nodeId] = (assignedByNode[w.nodeId] ?? 0) + 1;
  }

  return (
    <IslandSheet
      id="islGatherTitle"
      title={t('자원')}
      className="isl-gather"
      onClose={onClose}
    >
      <section className="isl-card isl-gather-workers">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('인력 고용')} <small>{t('{n}/{max}명', { n: g.workers.length, max: MAX_WORKERS })}</small></h4>
          {nextHire !== null ? (
            <button
              type="button"
              className={state.resources.coin >= nextHire ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
              data-hire-worker="1"
              data-cost={nextHire}
              onClick={() => onHireWorker()}
            >
              {t('인력 고용 · {cost}G', { cost: fmt(nextHire) })}
            </button>
          ) : (
            <span className="isl-mini-btn is-toggle is-on">{t('일꾼 가득 참')}</span>
          )}
        </div>
        <ul className="isl-worker-list">
          {g.workers.map((w) => {
            const info = RESOURCE_INFO[w.focus];
            return (
              <li key={w.id} className="isl-worker-row" data-worker={w.id} data-focus={w.focus} data-worker-node={w.nodeId ?? ''} data-worker-phase={w.phase}>
                <span className="isl-worker-ico" aria-hidden="true">{w.phase === 'warm' ? '🔥' : w.phase === 'toCampfire' ? '🚶' : '🧑‍🌾'}</span>
                <b className="isl-worker-name">{t('일꾼 {n}', { n: Number(w.id.replace(/\D/g, '')) || 1 })}</b>
                <span className="isl-worker-focus">
                  {w.nodeId
                    ? `${info.emoji} ${t(info.name)}`
                    : w.phase === 'warm'
                      ? `🔥 ${t('불 쬐는 중')}`
                      : w.phase === 'toCampfire'
                        ? `🚶 ${t('모닥불로 가는 중')}`
                        : `💤 ${t('유휴')}`}
                </span>
                {g.workers.length > 1 ? (
                  <button type="button" className="isl-mini-btn" data-fire-worker={w.id} onClick={() => onFireWorker(w.id)}>
                    {t('해고')}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <p className="isl-note">{t('캘 자원은 지도에서 일꾼을 눌러 머리 위 말풍선으로 지정해요')}</p>
      </section>

      <section className="isl-card isl-gather-nodes">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('자원 노드')}</h4>
        </div>
        <ul className="isl-res-list isl-node-list">
          {state.nodes.map((node) => {
            const info = RESOURCE_INFO[NODE_KIND_RESOURCE[node.kind]];
            const nodeNo = Number(node.id.replace(/\D/g, '')) || 1;
            const assigned = assignedByNode[node.id] ?? 0;
            return (
              <li key={node.id}>
                <button
                  type="button"
                  className="isl-res-row isl-tap-row"
                  data-gather-node={node.id}
                  data-node-assigned={assigned}
                  data-node-occupied={assigned > 0 ? 1 : 0}
                  onClick={() => onOpenNode(node.id)}
                >
                  <span className="isl-res-ico" aria-hidden="true">{NODE_KIND_EMOJI[node.kind]}</span>
                  <span className="isl-res-mid">
                    <b className="isl-res-name">{t(NODE_KIND_LABEL[node.kind])} #{nodeNo} · {t(info.name)}</b>
                    <small>{assigned > 0 ? `${t('배치 {a}명', { a: assigned })} · ${t('채취 중')}` : t('배치 {a}명', { a: assigned })}</small>
                  </span>
                  <span className="isl-tap-cost">{assigned > 0 ? `⛏️ ${t('채취 중')}` : `👷 ${assigned}`}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="isl-note">{t('노드를 누르면 일꾼 배치·해제를 할 수 있어요')}</p>
      </section>


      <section className="isl-card isl-gather-build">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('텃밭 · 낚시터 · 저장고')}</h4>
        </div>
        <ul className="isl-res-list">
          {LANDSCAPE_SPECS.filter((spec) => spec.kind === 'vegetable-garden' || spec.kind === 'fishing-spot' || spec.kind === 'warehouse').map((spec) => {
            const built = state.buildings.filter((b) => b.kind === spec.kind).length;
            const afford = state.resources.coin >= (spec.cost.coin ?? 0) && state.resources.wood >= (spec.cost.wood ?? 0) && state.resources.stone >= (spec.cost.stone ?? 0);
            return (
              <li key={spec.kind} data-gather-build={spec.kind}>
                <button
                  type="button"
                  className={afford ? 'isl-res-row isl-tap-row' : 'isl-res-row isl-tap-row is-off'}
                  data-kind={spec.kind}
                  onClick={() => onPickBuild(spec.kind)}
                >
                  <span className="isl-res-ico" aria-hidden="true">{spec.emoji}</span>
                  <span className="isl-res-mid">
                    <b className="isl-res-name">{t(spec.kind === 'vegetable-garden' ? '텃밭 짓기' : spec.kind === 'fishing-spot' ? '낚시터 만들기' : '저장고 건설')}{built ? <small> · {t('{n}곳', { n: built })}</small> : null}</b>
                    {spec.kind === 'fishing-spot' ? <small>{t('해안에만')}</small> : null}
                  </span>
                  <span className="isl-tap-cost">🪙{fmt(spec.cost.coin ?? 0)} · 🪵{spec.cost.wood ?? 0}{spec.cost.stone ? ` · 🪨${spec.cost.stone}` : ''}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="isl-card isl-gather-upgrades">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('채취 강화')}</h4>
        </div>
        <ul className="isl-res-list">
          {([
            { key: 'carry' as const, icon: '🎒', label: t('채취량 증가'), value: t('1회 {n}개', { n: carryCap(g) }) },
            { key: 'speed' as const, icon: '⏱️', label: t('채취시간 단축'), value: speedValue },
            { key: 'workerSpeed' as const, icon: '🏃', label: t('인부 속도 증가'), value: workerSpeedValue },
          ]).map((row) => {
            const cost = upgradeCostFor(g, row.key);
            const lv = upgradeLevel(g, row.key);
            return (
              <li key={row.key} data-upgrade={row.key}>
                <button
                  type="button"
                  className={cost !== null && state.resources.coin >= cost ? 'isl-res-row isl-tap-row' : 'isl-res-row isl-tap-row is-off'}
                  data-upgrade-btn={row.key}
                  data-cost={cost ?? ''}
                  disabled={cost === null}
                  onClick={() => onUpgrade(row.key)}
                >
                  <span className="isl-res-ico" aria-hidden="true">{row.icon}</span>
                  <span className="isl-res-mid">
                    <b className="isl-res-name">{row.label} <small>Lv.{lv}</small></b>
                    <small>{row.value}</small>
                  </span>
                  <span className="isl-tap-cost">{cost !== null ? `🪙${fmt(cost)}` : t('최고 레벨')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="isl-note">
        <span aria-hidden="true">💡</span>
        {t('일꾼이 캔 자원은 저장고에 반납해야 쌓여요 · 저장고가 없으면 들고 기다려요')}
      </p>
    </IslandSheet>
  );
}

/* ==========================================================================
   ③-3 자원 노드 시트 (Phase 14) — 노드를 톡 탭하면 열리는 노드 전용 패널
   배치된 일꾼 수 · 유휴/전체 일꾼 · 채취 속도/예상 분당 수확량 · 가장 가까운 저장고까지 거리·왕복 시간
   [+ 일꾼 배치] / [− 일꾼 빼기] / 다른 노드에서 데려오기 / 여기에 고용  (퀵 +1 은 v2.1.47 결정으로 없음)
   ========================================================================== */

interface NodeActions {
  onAssign: (nodeId: string) => void;
  onRemove: (nodeId: string) => void;
  onTransfer: (nodeId: string) => void;
  onHireAtNode: (nodeId: string) => void;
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
  onOpenGather,
}: SheetProps & { nodeId: string } & NodeActions) {
  const { t } = useI18n();
  void onToast;
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  const g = state.gather;
  const idle = idleWorkers(g).length;
  const resource = NODE_KIND_RESOURCE[node.kind];
  const info = RESOURCE_INFO[resource];
  // 채취 주기는 현실 초 — 2027-01-01 이동 속도 완화로 왕복 이동 시간이 커져, 분당 수확량은
  // `채취 시간 + 노드 ↔ 가장 가까운 저장고 왕복 이동 시간`(nodeRoundTrip)으로 계산한다.
  const cycleSeconds = gatherSeconds(g);
  const roundTrip = nodeRoundTrip(state, node.id);
  const travelSeconds = roundTrip?.travelSeconds ?? 0;
  const fullCycle = roundTrip?.cycleSeconds ?? cycleSeconds;
  const perWorker = roundTrip ? roundTrip.perWorkerPerMinute : cycleSeconds > 0 ? (carryCap(g) * 60) / cycleSeconds : 0;
  const assigned = workerCountAtNode(g, node.id);
  const occupied = assigned > 0;
  const working = g.workers.length - idle;
  const otherAssigned = working - assigned;
  const nextHire = workerHireCost(g.workers.length);
  const nodeNo = Number(node.id.replace(/\D/g, '')) || 1;
  const workersHere = g.workers.filter((w) => w.nodeId === node.id);
  const perWorkerStr = perWorker.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  const totalPerMinute = Math.round(perWorker * assigned * 100) / 100;
  const travelStr = formatGatherSeconds(Math.round(travelSeconds * 10) / 10);
  const cycleStr = formatGatherSeconds(Math.round(fullCycle * 10) / 10);

  return (
    <IslandSheet
      id="islNodeTitle"
      title={`${NODE_KIND_EMOJI[node.kind]} ${t(NODE_KIND_LABEL[node.kind])} #${nodeNo} · ${t(info.name)}`}
      sub={t('일꾼을 배치하면 이 노드에서 캐서 가장 가까운 저장고로 날라요 · 잔량만큼만 캘 수 있어요')}
      className="isl-node"
      onClose={onClose}
      headRight={
        <span
          className={occupied ? 'isl-rating isl-node-assigned-pill is-occupied' : 'isl-rating isl-node-assigned-pill'}
          data-node-assigned={assigned}
          data-node-id={node.id}
          data-node-kind={node.kind}
          data-node-occupied={occupied ? 1 : 0}
        >
          {occupied ? `⛏️ ${t('채취 중')}` : `👷 ${t('{n}명', { n: assigned })}`}
        </span>
      }
    >
      <ul className="isl-node-stats">
        <li data-node-stat="workers">
          <span aria-hidden="true">👷</span>
          <b>{t('배치 {a}명', { a: assigned })}</b>
          <small>{t('유휴 {b}명 · 일하는 일꾼 {c}/{max}명', { b: idle, c: working, max: MAX_WORKERS })}</small>
        </li>
        <li data-node-stat="remaining" data-node-remaining={nodeRemaining(node)}>
          <span aria-hidden="true">📦</span>
          <b>{t('잔량 {n} / {max}', { n: fmt(nodeRemaining(node)), max: fmt(NODE_CAPACITY) })}</b>
          <small>{nodeRemaining(node) > 0 ? t('다 캐면 일꾼은 유휴가 돼요') : t('다 캤어요')}</small>
        </li>
        <li
          data-node-stat="speed"
          data-per-worker={perWorker}
          data-per-minute={totalPerMinute}
          data-round-trip={Math.round(travelSeconds * 100) / 100}
          data-cycle={cycleStr}
          data-walk-speed={roundTrip?.tilesPerSec ?? workerTilesPerSec(g)}
        >
          <span aria-hidden="true">⛏️</span>
          <b>{t('채취 {s}초 주기 · 1회 {c}개', { s: formatGatherSeconds(cycleSeconds), c: carryCap(g) })}</b>
          <small>
            {roundTrip
              ? t('왕복 {t}초(이동) · 일꾼 1명당 분당 +{a}개 · 지금 {n}명 +{b}개', { t: travelStr, a: perWorkerStr, n: assigned, b: totalPerMinute })
              : t('일꾼 1명당 분당 +{a}개 · 지금 {n}명 +{b}개', { a: perWorkerStr, n: assigned, b: totalPerMinute })}
          </small>
        </li>
      </ul>

      <div className="isl-node-acts">
        <button
          type="button"
          className={occupied ? 'isl-btn is-primary is-soft' : idle > 0 ? 'isl-btn is-primary' : 'isl-btn is-primary is-soft'}
          data-assign-node={node.id}
          data-idle={idle}
          data-node-occupied={occupied ? 1 : 0}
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
        {!occupied && idle === 0 && otherAssigned > 0 ? (
          <button type="button" className="isl-btn" data-transfer-node={node.id} onClick={() => onTransfer(node.id)}>
            🔁 {t('다른 노드에서 1명 데려오기')}
          </button>
        ) : null}
        {nextHire !== null ? (
          <button
            type="button"
            className={occupied ? 'isl-btn is-soft' : state.resources.coin >= nextHire ? 'isl-btn' : 'isl-btn is-soft'}
            data-hire-node={node.id}
            data-cost={nextHire}
            data-node-occupied={occupied ? 1 : 0}
            onClick={() => onHireAtNode(node.id)}
          >
            🧑‍🌾 {t('여기에 일꾼 고용 · {cost}G', { cost: fmt(nextHire) })}
          </button>
        ) : (
          <span className="isl-mini-btn is-toggle is-on">{t('일꾼 가득 참')}</span>
        )}
        <button type="button" className="isl-btn is-ghost" data-open-gather="1" onClick={onOpenGather}>
          ⛏️ {t('자원 탭 열기')}
        </button>
      </div>

      <p className="isl-note isl-node-hint">
        <span aria-hidden="true">💡</span>{' '}
        {occupied
          ? t('이미 다른 일꾼이 이 노드를 채취하고 있어요 · 노드 1개는 일꾼 1명만 맡아요')
          : idle > 0
            ? t('유휴 일꾼 {n}명이 기다리고 있어요 — [일꾼 배치]를 누르면 이 노드로 출발해요', { n: idle })
            : otherAssigned > 0
              ? t('유휴 일꾼이 없어요 — 다른 노드에서 1명 데려오거나 여기에 바로 고용해 보세요')
              : t('모든 일꾼이 일하고 있어요 — 일꾼을 고용하면 이 노드에 바로 배치돼요')}
      </p>
      <p className="isl-note">
        <span aria-hidden="true">📦</span> {t('이 노드는 잔량 {max}까지만 캘 수 있어요 · 캐온 자원은 저장고에 넣으면 쌓여요', { max: fmt(NODE_CAPACITY) })}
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
                  : w.phase === 'toWarehouse'
                    ? `📦 ${t('운반 중')}`
                    : w.phase === 'deposit'
                      ? `📦 ${t('들고 대기')}`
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
   ④ 땅 사기·지우기 — 건설 시트 안 (한 칸씩 구매만, 레벨 단계 없음)
   ========================================================================== */

function LandSection({
  state,
  onStartLand,
  onStartLandDelete,
}: { state: IslandState; onStartLand: () => void; onStartLandDelete: () => void }) {
  const { t } = useI18n();
  return (
    <div className="isl-land-row">
      <button type="button" className="isl-mini-btn is-pick isl-land-btn" onClick={onStartLand}>
        ➕ {t('땅 사기 {cost}G', { cost: fmt(landTilePrice(state)) })}
      </button>
      <button
        type="button"
        className="isl-mini-btn isl-land-btn"
        onClick={onStartLandDelete}
        disabled={deletableLandTiles(state).length === 0}
      >
        ➖ {t('땅 지우기 +{n}G', { n: fmt(landTileRefund(state)) })}
      </button>
    </div>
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
  demolish,
}: SheetProps &
  StaffActions &
  AutomationActions & {
    shopId: string;
    onBuyIngredient: (shopId: string, grade: IngredientGrade) => void;
    onRecovery: (key: RecoveryKey) => void;
    demolish?: DemolishProps;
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
  const reviews = state.reviews.filter((review) => review.shopId === building.id).slice(0, 5);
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
        <>
          <span className="isl-rating" aria-label={`${t('가게 평판')} ${formatRating(rating)}`}>
            ★ {formatRating(rating)}
          </span>
          {demolish ? <DemolishButton {...demolish} /> : null}
        </>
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
  const highlights = state.reviews.slice(0, 5);
  const [reviewsOpen, setReviewsOpen] = useState(true);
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

      <div className="isl-shop-acts">
        <button
          type="button"
          className="isl-btn is-ghost"
          aria-expanded={reviewsOpen}
          aria-controls="islSettleReviews"
          onClick={() => setReviewsOpen((open) => !open)}
        >
          {reviewsOpen ? t('리뷰 접기') : t('리뷰 보기')}
        </button>
      </div>
      {reviewsOpen ? (
        <section id="islSettleReviews">
          <h4 className="isl-sec-title">{t('최근 리뷰')}</h4>
          {highlights.length > 0 ? (
            <ReviewList items={highlights} />
          ) : (
            <p className="isl-note">
              <span aria-hidden="true">💬</span>
              {t('아직 리뷰가 없어요')}
            </p>
          )}
        </section>
      ) : null}

      {isDayEnd ? (
        <button type="button" className="isl-btn is-primary isl-block-btn" onClick={onNextDay}>
          {t('다음 날 시작')}
        </button>
      ) : (
        <>
          <p className="isl-note isl-settle-note">{t('미리보기 · 02:00이 되면 자동으로 다음 날로 넘어가요')}</p>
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
  /** 게임 나가기 — 메뉴로 돌아가기 */
  onBackToMenu: () => void;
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
  onBackToMenu,
}: PreviewSheetProps) {
  const { t } = useI18n();
  void onPick; void backup; void onBackupNow; void onRestoreRemote; void onConflictChoice;
  const [confirmReset, setConfirmReset] = useState(false);

  // 초기화 확인 모달 — ESC 로도 닫을 수 있다
  useEffect(() => {
    if (!confirmReset) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmReset(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmReset]);

  return (
    <IslandSheet
      id="islPreviewTitle"
      title={`⚙️ ${t('설정')}`}
      sub={t('소리 설정')}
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
      <button type="button" className="isl-btn is-primary isl-block-btn" onClick={onBackToMenu}>
        {t('메뉴로 돌아가기')}
      </button>
      <button type="button" className="isl-btn is-ghost isl-block-btn" data-reset-open="1" onClick={() => setConfirmReset(true)}>
        {t('초기화')}
      </button>
      {confirmReset
        ? createPortal(
            <div
              className="isl-modal-backdrop"
              data-reset-modal-backdrop="1"
              role="presentation"
              onClick={() => setConfirmReset(false)}
            >
              <div
                className="isl-modal isl-reset-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="islResetTitle"
                aria-describedby="islResetDesc"
                data-reset-modal="1"
                onClick={(event) => event.stopPropagation()}
              >
                <span className="isl-modal-ico" aria-hidden="true">♻️</span>
                <h3 id="islResetTitle" className="isl-modal-title">{t('정말 초기화할까요?')}</h3>
                <p id="islResetDesc" className="isl-modal-desc">
                  {t('섬이 일꾼 1명·모닥불·저장고만 있는 처음 상태로 돌아가요. 되돌릴 수 없어요.')}
                </p>
                <div className="isl-modal-acts">
                  <button
                    type="button"
                    className="isl-btn is-ghost"
                    data-reset-cancel="1"
                    onClick={() => setConfirmReset(false)}
                  >
                    {t('취소')}
                  </button>
                  <button
                    type="button"
                    className="isl-btn is-danger"
                    data-reset-confirm="1"
                    onClick={() => {
                      setConfirmReset(false);
                      onReset();
                    }}
                  >
                    {t('초기화')}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </IslandSheet>
  );
}
