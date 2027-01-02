import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';
import { ResourceIcon } from './ResourceIcon';
import { useI18n } from '../lib/i18n';
import { DEMOLISH_GLYPH_PATHS } from '../lib/island/glyphs';
import {
  CHANNELS,
  GRADES,
  SHOPS,
  SKILLS,
  skillUpCost,
} from '../lib/island/dummy';
import { SEASON_LABEL_KEYS } from '../lib/island/initialState';
import {
  canAfford,
  LANDSCAPE_SPECS,
  landTilePrice,
  landTileRefund,
  deletableLandTiles,
  scaledBuildCost,
  specFor,
  type BuildCost,
} from '../lib/island/build';
import {
  isShopOpen,
  shopNeedsStock,
  shopSeason,
} from '../lib/island/catalog';
import { pensionMorningCondition } from '../lib/island/guests';
import { shopStockProfile, shopStockSection } from '../lib/island/shopStockNames';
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
  campfireIdleCount,
  carryCap,
  formatGatherSeconds,
  gatherSecondsAt,
  gatherSecondsFor,
  MAX_GATHER_LEVEL,
  MAX_WORKERS,
  RESOURCE_INFO,
  RESOURCE_ORDER,
  resourceLevel,
  resourceUpgradeCostFor,
  upgradeCostFor,
  upgradeLevel,
  workerHireCost,
  workerTilesPerSec,
  type UpgradeKey,
} from '../lib/island/gather';
import { absoluteDay } from '../lib/island/layout';
import {
  CAFE_COOK_PCT,
  CAFE_COOK_UPGRADE_COSTS,
  CAFE_LEVEL_MAX,
  CAFE_MACHINE_COST,
  CAFE_MACHINE_MAX,
  CAFE_MENUS,
  CAFE_NEED_STAFF_KEY,
  CAFE_RESPONSE_SLOTS,
  CAFE_RESPONSE_UPGRADE_COSTS,
  CAFE_STAFF_MAX,
  cafeCheapestUnlockedPrice,
  cafeMenuUnlocked,
  cafeParallelSlots,
  cafeSeconds,
  cafeShopState,
  cafeStaffCount,
} from '../lib/island/cafe';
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
  CafeMenuId,
  CampaignId,
  IngredientGrade,
  IslandState,
  RecoveryKey,
  ResourceKind6,
  ResourcesState,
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

/** 철거 아이콘 — 해체 망치 (v2.1.87, 버튼·말풍선·제거 모드가 같은 모양) */
export function DemolishGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {DEMOLISH_GLYPH_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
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
      <DemolishGlyph />
      {confirm ? <span>{label}</span> : null}
    </button>
  );
}

/** 건물(가게·사무실·보관함 아닌 배치 항목) 패널 — 이름과 우측 상단 철거 버튼 */
export function BuildingSheet({ building, state, onClose, demolish, onMove, onHireWorker }: { building: Building; state?: IslandState; onClose: () => void; demolish: DemolishProps; onMove?: () => void; onHireWorker?: (campfireId: string) => void }) {
  const { t } = useI18n();
  const g = state?.gather;
  const nextHire = g ? workerHireCost(g.workers.length) : null;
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
          {/* 2027-01-02 추가 요청 "모닥불 클릭했을때 인력 몇명인지 안보여줘도되" — 👷 N 인력 숫자 표시 제거.
              남기는 것: 👷 인력 고용 · 10G · 🔥 모닥불 이동 · 우상단 철거 버튼(확인 단계) */}
          {/* 2027-01-02 사용자 요청 "인력 고용은 모닥불에서만 할 수 있도록" — 모닥불 시트 안에서 바로 고용 */}
          {state && onHireWorker ? (
            <div className="isl-campfire-actions">
              {nextHire !== null ? (
                <button
                  type="button"
                  className={state.resources.coin >= nextHire ? 'isl-btn is-primary isl-campfire-hire-btn' : 'isl-btn isl-campfire-hire-btn is-soft'}
                  data-hire-worker="1"
                  data-campfire-id={building.id}
                  data-cost={nextHire}
                  data-campfire-idle={campfireIdleCount(state, building.id)}
                  onClick={() => onHireWorker(building.id)}
                >
                  <span aria-hidden="true">👷</span>
                  <span>{t('인력 고용 · {cost}G', { cost: fmt(nextHire) })}</span>
                </button>
              ) : (
                <span className="isl-mini-btn is-toggle is-on">{t('일꾼 가득 참')}</span>
              )}
            </div>
          ) : null}
          {onMove ? (
            /* 2027-01-01 — 모닥불 이동은 하단 시트 안의 큰 주 버튼 하나로만 (다른 곳에 떠 있는 이동 버튼 없음) */
            <div className="isl-campfire-move">
              <button type="button" className="isl-btn is-primary isl-campfire-move-btn" data-move-building={building.id} onClick={onMove}>
                <span className="isl-campfire-move-emoji" aria-hidden="true">🔥</span>
                <span>{t('모닥불 이동')}</span>
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      <p className="isl-note">{t('철거하면 건설 비용 일부를 돌려받아요')}</p>
    </IslandSheet>
  );
}

/* ---------- 건물 비용 (건설 카드 공용) — 자원 하나가 한 줄, 세로 정렬 · 작은 tabular-nums ---------- */

const BUILD_COST_ROWS: { key: keyof BuildCost; icon: string; label: string }[] = [
  { key: 'coin', icon: '🪙', label: '코인' },
  { key: 'stone', icon: '🪨', label: '돌' },
  { key: 'steel', icon: 'iron-ore', label: '강철' }, // 철광석 그림으로 그린다 (곡괭이·볼트 아님)
];

/**
 * 건설 카드의 자원 소모량 — 2027-01-01 사용자 요청
 * "건설탭에서 자원 소모량을 한줄에 여러개 배치하니까 텍스트가 깨지고 있어 세로로 배치해주고 숫자크기는 작게해도 돼"
 *  - 한 줄에 자원 하나씩(세로) · 숫자는 작고 단정하게(tabular-nums) · 4개 언어 390px 넘침 없음
 *  - 보유량이 모자란 자원은 은은한 빨간 톤(`is-short`)으로 왜 못 짓는지 보여 준다
 */
function BuildCostColumn({ cost, resources, owned }: { cost: BuildCost; resources: ResourcesState; owned?: boolean }) {
  const { t } = useI18n();
  if (owned) return <span className="isl-cost-chip is-own">{t('시작 기본 제공')}</span>;
  const rows = BUILD_COST_ROWS.filter((r) => (cost[r.key] ?? 0) > 0);
  if (rows.length === 0) {
    // 모든 건설 비용이 0(공짜) — 카드마다 깔끔하게 '무료' 한 줄
    return (
      <span className="isl-build-cost isl-cost-right is-col">
        <span className="isl-cost-line is-free" data-cost-free="1">{t('무료')}</span>
      </span>
    );
  }
  return (
    <span className="isl-build-cost isl-cost-right is-col">
      {rows.map((r) => {
        const need = cost[r.key] ?? 0;
        const short = (resources[r.key] ?? 0) < need;
        return (
          <span
            key={r.key}
            className={short ? 'isl-cost-line is-short' : 'isl-cost-line'}
            data-cost-res={r.key}
            data-short={short ? 1 : 0}
            title={`${t(r.label)} ${fmt(need)}`}
          >
            <i aria-hidden="true">{r.icon === 'iron-ore' ? <ResourceIcon kind="iron" size={14} /> : r.icon}</i>
            <b>{fmt(need)}</b>
          </span>
        );
      })}
    </span>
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
  onEditMode,
  onStartLand,
  onStartLandDelete,
}: SheetProps & {
  onPickBuild: (kind: BuildingKind) => void;
  onEditMode: () => void;
  onStartLand: () => void;
  onStartLandDelete: () => void;
}) {
  const { t } = useI18n();
  void onToast;
  const [category, setCategory] = useState<string | null>(null);
  const categories = [
    { id: 'food', emoji: '🍽️', name: '음식점 · 카페', ids: ['sandwich','korean','pork','chinese','sushi','western','beef','takeout-cafe','bakery','drip-coffee'] },
    { id: 'tour', emoji: '🔭', name: '관광', ids: ['souvenir','observatory','museum','pool','garden','ski'] },
    { id: 'stay', emoji: '🛏️', name: '숙박 · 휴식', ids: ['bathhouse','pension','onsen'] },
    { id: 'resource', emoji: '⛏️', name: '자원채취', ids: [] as string[] },
    { id: 'props', emoji: '🌳', name: '소품 · 시설', ids: [] as string[] },
    { id: 'land', emoji: '🏝️', name: '땅 사기', ids: [] as string[] },
  ];
  const resourceKinds = ['warehouse', 'vegetable-garden', 'fishing-spot'];
  // 2027-01-02 사용자 요청 "나무부두 마케팅 오피스는 관광카테고리로 옮겨줘" — 소품·시설이 아닌 관광으로
  const tourLandscapeKinds = ['dock', 'marketing-office'];
  const landscapeSpecs = LANDSCAPE_SPECS.filter((spec) => {
    if (spec.kind === 'dock' && state.buildings.some((b) => b.kind === 'dock')) return false;
    if (category === 'resource') return resourceKinds.includes(spec.kind);
    if (category === 'tour') return tourLandscapeKinds.includes(spec.kind);
    return !resourceKinds.includes(spec.kind) && !tourLandscapeKinds.includes(spec.kind);
  });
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
      {category !== 'props' && category !== 'resource' && category !== 'land' ? <ul className="isl-build-list">
        {shops.map((shop) => {
          const owned = !!shop.owned;
          const builtCount = state.buildings.filter((b) => b.kind === shop.id).length;
          const spec = specFor(shop.id as BuildingKind);
          // 뉴게임+ 회차 배율을 반영한 실제 건설 비용으로 부족 여부를 판단한다
          const cost: BuildCost = spec ? scaledBuildCost(state, spec.cost) : { coin: shop.coin, stone: shop.stone, steel: shop.steel };
          const afford = canAfford(state.resources, cost);
          const canPick = !owned && afford;
          return (
            <li key={shop.id} data-shop={shop.id} data-built={builtCount} data-afford={canPick ? 1 : 0}>
              <button
                type="button"
                className={canPick ? 'isl-build-card isl-tap-row' : 'isl-build-card isl-tap-row is-short'}
                data-kind={shop.id}
                data-afford={canPick ? 1 : 0}
                disabled={!canPick}
                onClick={() => onPickBuild(shop.id as BuildingKind)}
              >
                <span className="isl-shop-emoji" aria-hidden="true">{shop.emoji}</span>
                <span className="isl-build-mid">
                  <span className="isl-build-top">
                    <b className="isl-build-name">{t(shop.name)}</b>
                  </span>
                </span>
                <BuildCostColumn cost={cost} resources={state.resources} owned={owned} />
                {owned ? <span className="isl-own-pill">{t('영업 중')}</span> : null}
              </button>
            </li>
          );
        })}
      </ul> : null}

      {category === 'land' ? (
        <LandSection state={state} onStartLand={onStartLand} onStartLandDelete={onStartLandDelete} />
      ) : null}

      {category === 'props' || category === 'resource' || category === 'tour' ? (<>
      {category === 'props' ? <button type="button" className="isl-btn is-ghost isl-edit-mode-btn" onClick={onEditMode}>
        <DemolishGlyph /> {t('제거')}
      </button> : null}
      {category === 'tour' && landscapeSpecs.length > 0 ? <h4 className="isl-sec-title isl-build-sub">{t('관광 시설')}</h4> : null}
      <ul className="isl-land-list">
        {landscapeSpecs.map((spec) => {
          const cost = scaledBuildCost(state, spec.cost);
          const afford = canAfford(state.resources, cost);
          return (
            <li key={spec.kind} data-afford={afford ? 1 : 0}>
              <button
                type="button"
                className={afford ? 'isl-land-card isl-tap-row' : 'isl-land-card isl-tap-row is-short'}
                data-kind={spec.kind}
                data-afford={afford ? 1 : 0}
                disabled={!afford}
                onClick={() => onPickBuild(spec.kind)}
              >
                <span className="isl-shop-emoji" aria-hidden="true">{spec.emoji}</span>
                <span className="isl-build-mid">
                  <span className="isl-build-top">
                    <b className="isl-build-name">{t(spec.name)}</b>
                  </span>
                </span>
                <BuildCostColumn cost={cost} resources={state.resources} />
              </button>
            </li>
          );
        })}
      </ul>
      </>) : null}
      </>)}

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
  onUpgrade: (which: UpgradeKey) => void;
  /** 자원 6종별 채취 강화 — 그 자원만 한 단계 오른다 */
  onUpgradeResource: (kind: ResourceKind6) => void;
  onFireWorker: (workerId: string) => void;
  /** 일꾼 목록에서 일꾼을 누르면 그 위치로 화면을 옮긴다 */
  onFocusWorker?: (workerId: string) => void;
}

export function GatherSheet({ state, onClose, onToast, onUpgrade, onUpgradeResource, onFireWorker, onFocusWorker }: SheetProps & GatherActions) {
  const { t } = useI18n();
  void onToast;
  const g = state.gather;
  // 2027-01-02 사용자 요청 "자원탭 누르면 인력현황 제거하자" — 처음 열면 인력 현황을 숨기고, [해고] 를 누를 때만 펼친다
  const [fireOpen, setFireOpen] = useState(false);
  // 일꾼 이동 속도는 현실 초당 칸 수로 보여 준다 (Lv.1 2칸/초 → Lv.5 4.2칸/초)
  const workerSpeedValue = t('속도 {n}칸/초', { n: workerTilesPerSec(g).toFixed(1).replace(/\.0$/, '') });

  return (
    <IslandSheet
      id="islGatherTitle"
      title={t('자원')}
      className="isl-gather"
      onClose={onClose}
    >
      {/* 2027-01-02 — 자원 탭은 기본 상태에서 인력 현황 목록을 보여 주지 않는다.
          [해고] 버튼을 누르면 일꾼 선택 목록(탭 시 화면 포커스 + 행별 해고)이 펼쳐진다. */}
      <section className="isl-card isl-gather-workers">
        <div className="isl-block-head isl-gather-fire-head">
          <h4 className="isl-sec-title">{t('일꾼 관리')} <small>{t('{n}/{max}명', { n: g.workers.length, max: MAX_WORKERS })}</small></h4>
          <button
            type="button"
            className={fireOpen ? 'isl-mini-btn isl-gather-fire-toggle is-on' : 'isl-mini-btn isl-gather-fire-toggle'}
            data-toggle-fire-workers="1"
            aria-expanded={fireOpen ? 'true' : 'false'}
            onClick={() => setFireOpen((cur) => !cur)}
          >
            {t('해고')}
          </button>
        </div>
        {fireOpen ? (
          <>
            <ul className="isl-worker-list" data-fire-worker-list="1">
              {g.workers.map((w) => {
                const info = RESOURCE_INFO[w.focus];
                return (
                  <li key={w.id} className="isl-worker-row" data-worker={w.id} data-focus={w.focus} data-worker-node={w.nodeId ?? ''} data-worker-phase={w.phase}>
                    <button
                      type="button"
                      className="isl-worker-pick"
                      data-focus-worker={w.id}
                      onClick={() => onFocusWorker?.(w.id)}
                    >
                      <span className="isl-worker-ico" aria-hidden="true">{w.phase === 'warm' ? '🔥' : w.phase === 'toCampfire' ? '🚶' : w.phase === 'wait' ? '⏳' : '🧑‍🌾'}</span>
                      <b className="isl-worker-name">{t('일꾼 {n}', { n: Number(w.id.replace(/\D/g, '')) || 1 })}</b>
                      <span className="isl-worker-focus">
                        {w.phase === 'wait'
                          ? <>⏳ {t('순서를 기다리는 중')}</>
                          : w.nodeId
                            ? <><ResourceIcon kind={w.focus} size={16} /> {t(info.name)}</>
                            : w.phase === 'warm'
                              ? `🔥 ${t('불 쬐는 중')}`
                              : w.phase === 'toCampfire'
                                ? `🚶 ${t('모닥불로 가는 중')}`
                                : w.phase === 'toPoint'
                                  ? `🚶 ${t('이동 중')}`
                                  : `💤 ${t('유휴')}`}
                      </span>
                    </button>
                    {g.workers.length > 1 ? (
                      <button
                        type="button"
                        className="isl-mini-btn"
                        data-fire-worker={w.id}
                        onClick={() => onFireWorker(w.id)}
                      >
                        {t('해고')}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <p className="isl-note">{t('캘 자원은 지도에서 일꾼을 눌러 머리 위 말풍선으로 지정해요')}</p>
            <p className="isl-note">{t('노드를 누르면 남은 자원 숫자만 보여요')}</p>
          </>
        ) : null}
      </section>

      {/* 2027-01-01: "자원 탭에서 자원 노드는 지워줘" · "텃밭·낚시터·저장고는 건설 탭으로" —
          자원 탭에는 일꾼 고용·관리 + 자원 6종별 채취 강화 + 인력 강화만 남긴다 */}
      <section className="isl-card isl-gather-upgrades isl-gather-per">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('채취 강화')}</h4>
          <small className="isl-gather-per-hint">{t('자원마다 따로 강화해요')}</small>
        </div>
        <ul className="isl-res-list isl-per-list">
          {RESOURCE_ORDER.map((kind) => {
            const info = RESOURCE_INFO[kind];
            const lv = resourceLevel(g, kind);
            const now = formatGatherSeconds(gatherSecondsFor(g, kind));
            const next = lv < MAX_GATHER_LEVEL ? formatGatherSeconds(gatherSecondsAt(lv + 1)) : null;
            const value = next !== null ? t('{a}초 → {b}초', { a: now, b: next }) : t('{n}초', { n: now });
            const cost = resourceUpgradeCostFor(g, kind);
            const afford = cost !== null && state.resources.coin >= cost;
            return (
              <li key={kind} data-upgrade-resource-row={kind}>
                <button
                  type="button"
                  className={afford ? 'isl-res-row isl-tap-row isl-per-row' : 'isl-res-row isl-tap-row isl-per-row is-off'}
                  style={{ ['--res-tone' as string]: info.color }}
                  data-upgrade-resource={kind}
                  data-level={lv}
                  data-cost={cost ?? ''}
                  data-afford={afford ? 1 : 0}
                  disabled={!afford}
                  onClick={() => onUpgradeResource(kind)}
                >
                  <span className="isl-res-ico isl-per-ico" aria-hidden="true"><ResourceIcon kind={kind} /></span>
                  <span className="isl-res-mid">
                    <b className="isl-res-name">{t(info.name)} <small>Lv.{lv}</small></b>
                    <small>{value} · {t('1회 {n}개', { n: carryCap(g) })}</small>
                  </span>
                  <span className="isl-tap-cost">{cost !== null ? `🪙${fmt(cost)}` : t('최고 레벨')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="isl-card isl-gather-upgrades isl-gather-crew">
        <div className="isl-block-head">
          <h4 className="isl-sec-title">{t('인력 강화')}</h4>
        </div>
        <ul className="isl-res-list">
          {([
            { key: 'carry' as const, icon: '🎒', label: t('채취량 증가'), value: t('1회 {n}개', { n: carryCap(g) }) },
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
  demolish,
}: SheetProps &
  StaffActions & {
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
  // Phase 10 — 시즌 한정 시설 · 펜션 숙박
  const seasonDef = shopSeason(building.kind);
  const openNow = isShopOpen(building, state.time.season);
  const seasonName = seasonDef ? t(SEASON_LABEL_KEYS[seasonDef]) : '';
  const isPension = building.kind === 'pension';
  const stayCount = state.sim.guests.filter((g) => g.phase === 'stay' && g.shopId === building.id).length;
  const pensionCond = isPension ? pensionMorningCondition(state, building) : null;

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
        <div className="isl-stat" data-stat="totalSales">
          <span>{t('누적 매출')}</span>
          <b>{fmt(building.totalSales ?? building.todaySales ?? 0)}G</b>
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
      </section>
      )}

      {/* 식자재 등급별 구매 — 오늘의 시세(0.8~1.3배) + 어제 대분 화살표 */}
      {needsStock ? (
      <section className="isl-shop-block">
        <div className="isl-block-head">
          <h4 className="isl-sec-title" data-buy-section={building.kind}>
            <span aria-hidden="true">{stockSection.emoji}</span> {t('{section} 구매', { section: t(stockSection.name) })}
          </h4>
        </div>
        <div className="isl-grade-grid">
          {GRADES.map((grade) => {
            // 2027-01-02 사용자 요청 "식자재 시세도 안 바껴도 돼" — 시세 변동 없이 정가 고정
            const price = marketPriceFor(state, grade.id);
            const item = stockProfile.grades[grade.id];
            return (
              <button
                key={grade.id}
                type="button"
                className={`isl-grade is-${grade.id}`}
                data-grade={grade.id}
                data-price={price}
                data-trend="same"
                data-item={item.name}
                onClick={() => onBuyIngredient(building.id, grade.id)}
                aria-label={`${t(item.name)} ${t('1칸 구매')} ${price}G`}
                title={`${t(grade.name)} · ${price}G`}
              >
                <span className="isl-grade-emoji" aria-hidden="true">{item.emoji}</span>
                <span className="isl-grade-name">{t(item.name)}</span>
                <b className="isl-grade-price">{price}G</b>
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

    </IslandSheet>
  );
}

/* ==========================================================================
   ⑤-2 테이크아웃 카페 전용 시트 (2027-01-02 개편)
   — 직원 카드: [고용] + 요리 숙련도 강화 · 고객 응대 강화 2종만 (직원 0명이면 잠금)
   — 커피머신 카드: 현재 N대 · [커피머신 추가] · 동시 제조 슬롯 = min(응대 수, 머신 수)
   — 메뉴 4종: 판매가 · 해금 비용 · 현재 제작 시간(직원 수 · 요리 숙련도 반영)
   ========================================================================== */

export function CafeShopSheet({
  state,
  onClose,
  onToast,
  shopId,
  onHire,
  onCafeCook,
  onCafeResponse,
  onBuyMachine,
  onUnlockMenu,
  onBuyIngredient,
  demolish,
}: SheetProps & {
  shopId: string;
  onHire: (shopId: string) => void;
  onCafeCook: (shopId: string) => void;
  onCafeResponse: (shopId: string) => void;
  onBuyMachine: (shopId: string) => void;
  onUnlockMenu: (shopId: string, menu: CafeMenuId) => void;
  onBuyIngredient: (shopId: string, grade: IngredientGrade) => void;
  demolish?: DemolishProps;
}) {
  const { t } = useI18n();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  void onToast;
  const building = state.buildings.find((b) => b.id === shopId);
  if (!building || building.kind !== 'takeout-cafe') return null;

  const cs = cafeShopState(state, shopId);
  const staffCount = cafeStaffCount(state, shopId);
  const locked = staffCount === 0;
  const rating = shopRating(state, building.id);
  const hireCost = hireCostFor(staffCount);
  const slots = cafeParallelSlots(cs.responseLv, cs.machines);
  const reviews = state.reviews.filter((review) => review.shopId === building.id).slice(0, 5);
  const cookPct = CAFE_COOK_PCT[cs.cookLv - 1];
  const nextCookPct = cs.cookLv < CAFE_LEVEL_MAX ? CAFE_COOK_PCT[cs.cookLv] : null;
  const cookCost = cs.cookLv < CAFE_LEVEL_MAX ? CAFE_COOK_UPGRADE_COSTS[cs.cookLv - 1] : null;
  const responseSlots = CAFE_RESPONSE_SLOTS[cs.responseLv - 1];
  const nextResponseSlots = cs.responseLv < CAFE_LEVEL_MAX ? CAFE_RESPONSE_SLOTS[cs.responseLv] : null;
  const responseCost = cs.responseLv < CAFE_LEVEL_MAX ? CAFE_RESPONSE_UPGRADE_COSTS[cs.responseLv - 1] : null;
  const stock = stockSummary(state, building);
  const needsStock = shopNeedsStock(building.kind);
  const soldOut = needsStock && stock.total === 0;
  const byGrade = stockByGrade(state, building.id);
  const stockProfile = shopStockProfile(building.kind);
  const stockSection = shopStockSection(building.kind);
  const canBuyCook = !locked && cookCost !== null && state.resources.coin >= cookCost;
  const canBuyResponse = !locked && responseCost !== null && state.resources.coin >= responseCost;
  const canBuyMachine = cs.machines < CAFE_MACHINE_MAX && state.resources.coin >= CAFE_MACHINE_COST;

  return (
    <IslandSheet
      id="islShopTitle"
      title={t(building.name)}
      className="isl-shop isl-cafe-shop"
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
      <div className="isl-shop-stats">
        <div className="isl-stat">
          <span>{t('대기')}</span>
          <b>{t('{n}명', { n: building.waiting ?? 0 })}</b>
        </div>
        <div className="isl-stat" data-stat="totalSales">
          <span>{t('누적 매출')}</span>
          <b>{fmt(building.totalSales ?? building.todaySales ?? 0)}G</b>
        </div>
        <div className="isl-stat" data-cafe-slots={slots}>
          <span>{t('동시 제조')}</span>
          <b>{t('{n}잔', { n: slots })}</b>
        </div>
      </div>

      {soldOut ? (
        <p className="isl-soldout-note" role="status" data-soldout="1">
          <span aria-hidden="true">🚫</span>
          {t('품절 · {item} 채워 주세요', { item: t(stockProfile.grades.basic.name) })}
        </p>
      ) : null}

      {/* ① 직원 카드 — 고용 + 강화 2종만 */}
      <section className="isl-shop-block isl-cafe-staff" data-cafe-staff={staffCount} data-cafe-locked={locked ? '1' : '0'}>
        <div className="isl-block-head">
          <h4 className="isl-sec-title">🧑‍🍳 {t('직원')} <small>{staffCount}/{CAFE_STAFF_MAX}</small></h4>
          {hireCost !== null ? (
            <button
              type="button"
              className={state.resources.coin >= hireCost ? 'isl-mini-btn isl-cafe-hire-btn' : 'isl-mini-btn isl-cafe-hire-btn is-off'}
              data-cafe-hire={building.id}
              data-cost={hireCost}
              onClick={() => onHire(building.id)}
            >
              {t('고용')} · {fmt(hireCost)}G
            </button>
          ) : (
            <span className="isl-mini-btn is-toggle is-on">{t('직원 가득 참')}</span>
          )}
        </div>
        {locked ? (
          <p className="isl-note isl-cafe-lock-note" role="status" data-cafe-lock-note="1">
            <span aria-hidden="true">🔒</span>
            {t(CAFE_NEED_STAFF_KEY)}
          </p>
        ) : null}

        <div className="isl-cafe-upgrades">
          <button
            type="button"
            className={locked ? 'isl-cafe-upgrade is-locked' : canBuyCook ? 'isl-cafe-upgrade' : 'isl-cafe-upgrade is-off'}
            data-cafe-upgrade="cook"
            data-level={cs.cookLv}
            data-cost={cookCost ?? ''}
            aria-disabled={locked || !canBuyCook}
            disabled={locked}
            onClick={() => {
              if (!locked) onCafeCook(building.id);
            }}
          >
            <span className="isl-cafe-up-emoji" aria-hidden="true">🍳</span>
            <span className="isl-cafe-up-mid">
              <b>{t('요리 숙련도 강화')} <small>Lv.{cs.cookLv}</small></b>
              <small>
                {t('제작 시간 -{pct}%', { pct: Math.round(cookPct * 100) })}
                {nextCookPct !== null ? ` → -${Math.round(nextCookPct * 100)}%` : ` · ${t('최고')}`}
              </small>
            </span>
            <span className="isl-tap-cost">{cookCost !== null ? `🪙${fmt(cookCost)}` : t('최고')}</span>
          </button>
          <button
            type="button"
            className={locked ? 'isl-cafe-upgrade is-locked' : canBuyResponse ? 'isl-cafe-upgrade' : 'isl-cafe-upgrade is-off'}
            data-cafe-upgrade="response"
            data-level={cs.responseLv}
            data-cost={responseCost ?? ''}
            aria-disabled={locked || !canBuyResponse}
            disabled={locked}
            onClick={() => {
              if (!locked) onCafeResponse(building.id);
            }}
          >
            <span className="isl-cafe-up-emoji" aria-hidden="true">💬</span>
            <span className="isl-cafe-up-mid">
              <b>{t('고객 응대 강화')} <small>Lv.{cs.responseLv}</small></b>
              <small>
                {t('동시 주문 {n}건', { n: responseSlots })}
                {nextResponseSlots !== null ? ` → ${t('{n}건', { n: nextResponseSlots })}` : ` · ${t('최고')}`}
              </small>
            </span>
            <span className="isl-tap-cost">{responseCost !== null ? `🪙${fmt(responseCost)}` : t('최고')}</span>
          </button>
        </div>
      </section>

      {/* ② 커피머신 카드 */}
      <section className="isl-shop-block isl-cafe-machine" data-cafe-machines={cs.machines}>
        <div className="isl-block-head">
          <h4 className="isl-sec-title">☕ {t('커피머신')} <small data-cafe-machine-count={cs.machines}>{t('{n}대', { n: cs.machines })}</small></h4>
          {cs.machines < CAFE_MACHINE_MAX ? (
            <button
              type="button"
              className={canBuyMachine ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
              data-cafe-machine={building.id}
              data-cost={CAFE_MACHINE_COST}
              onClick={() => onBuyMachine(building.id)}
            >
              {t('커피머신 추가')} · {fmt(CAFE_MACHINE_COST)}G
            </button>
          ) : (
            <span className="isl-mini-btn is-toggle is-on">{t('최고')} {CAFE_MACHINE_MAX}{t('대')}</span>
          )}
        </div>
        <p className="isl-note">
          {t('동시 제조 슬롯 = min(고객 응대 {r}건, 커피머신 {m}대) = {n}잔', { r: responseSlots, m: cs.machines, n: slots })}
        </p>
      </section>

      {/* ③ 메뉴 4종 & 해금 */}
      <section className="isl-shop-block isl-cafe-menu">
        <h4 className="isl-sec-title">📋 {t('메뉴')}</h4>
        <ul className="isl-cafe-menu-list">
          {CAFE_MENUS.map((menu) => {
            const unlocked = cafeMenuUnlocked(state, shopId, menu.id);
            const seconds = Math.round(cafeSeconds(menu.id, staffCount, cs.cookLv) * 100) / 100;
            const canUnlock = state.resources.coin >= menu.unlockCost;
            return (
              <li
                key={menu.id}
                className={unlocked ? 'isl-cafe-menu-row is-unlocked' : 'isl-cafe-menu-row'}
                data-cafe-menu={menu.id}
                data-price={menu.price}
                data-unlocked={unlocked ? '1' : '0'}
                data-unlock-cost={menu.unlockCost}
                data-seconds={seconds}
              >
                <span className="isl-cafe-menu-emoji" aria-hidden="true">{menu.emoji}</span>
                <span className="isl-cafe-up-mid">
                  <b>{t(menu.name)}</b>
                  <small>{fmt(menu.price)}G · {String(seconds)}s</small>
                </span>
                {unlocked ? (
                  <span className="isl-mini-btn is-toggle is-on" data-menu-unlocked="1">{t('해금됨')}</span>
                ) : (
                  <button
                    type="button"
                    className={canUnlock ? 'isl-mini-btn' : 'isl-mini-btn is-off'}
                    data-unlock-menu={menu.id}
                    data-cost={menu.unlockCost}
                    onClick={() => onUnlockMenu(building.id, menu.id)}
                  >
                    {t('해금')} · {fmt(menu.unlockCost)}G
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 재고 · 식자재 구매 (기존 유지) */}
      {needsStock ? (
        <section className="isl-shop-block">
          <div className="isl-block-head">
            <h4 className="isl-sec-title" data-stock-section={building.kind}>
              <span aria-hidden="true">{stockSection.emoji}</span> {t(stockSection.name)}
            </h4>
            <b className="isl-stock-count">{t('{n}/{max}칸', { n: stock.total, max: stock.capacity })}</b>
          </div>
          <div className="isl-grade-grid">
            {GRADES.map((grade) => {
              const price = marketPriceFor(state, grade.id);
              const item = stockProfile.grades[grade.id];
              return (
                <button
                  key={grade.id}
                  type="button"
                  className={`isl-grade is-${grade.id}`}
                  data-grade={grade.id}
                  data-price={price}
                  onClick={() => onBuyIngredient(building.id, grade.id)}
                  aria-label={`${t(item.name)} ${t('1칸 구매')} ${price}G`}
                >
                  <span className="isl-grade-emoji" aria-hidden="true">{item.emoji}</span>
                  <span className="isl-grade-name">{t(item.name)}</span>
                  <b className="isl-grade-price">{price}G</b>
                  <small className="isl-grade-have">{t('{n}칸', { n: byGrade[grade.id] })}</small>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="isl-shop-acts">
        <button
          type="button"
          className="isl-btn is-ghost"
          aria-expanded={reviewsOpen}
          onClick={() => setReviewsOpen((open) => !open)}
        >
          {reviewsOpen ? t('리뷰 접기') : t('리뷰 보기')}
        </button>
      </div>
      {reviewsOpen ? (
        <section className="isl-shop-reviews">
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
      <span hidden data-cafe-cheapest={cafeCheapestUnlockedPrice(state, shopId)} />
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
  /** 2027-01-02 — 맵 전체 밝히기 (전장의 안개 표시 토글) */
  revealMap: boolean;
  onChangeRevealMap: (on: boolean) => void;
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
  revealMap,
  onChangeRevealMap,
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
      {/* 2027-01-02 — 설정: 맵 전체 밝히기 (전장의 안개 표시만 끄는 토글) */}
      <div className="isl-sound-block" data-map-block>
        <div className="isl-sound-head">
          <b>{t('맵 전체 밝히기')}</b>
          <button
            type="button"
            className={revealMap ? 'isl-toggle is-on' : 'isl-toggle'}
            aria-pressed={revealMap}
            aria-label={`${t('맵 전체 밝히기')} ${revealMap ? t('켜짐') : t('꺼짐')}`}
            data-reveal-map-toggle="1"
            data-reveal-map={revealMap ? 'on' : 'off'}
            onClick={() => onChangeRevealMap(!revealMap)}
          >
            {revealMap ? t('켜짐') : t('꺼짐')}
          </button>
        </div>
        <p className="isl-note">{t('켜면 전장의 안개를 걷고 섬 전체를 밝게 보여요')}</p>
      </div>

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
