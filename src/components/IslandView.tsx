import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import IslandCanvas, { type CanvasBuildFxProp, type CanvasTool } from './IslandCanvas';
import {
  BuildSheet,
  BuildingSheet,
  GatherSheet,
  MarketingOfficeSheet,
  NodeSheet,
  PreviewSheet,
  SettleSheet,
  ShopSheet,
  type PreviewKind,
} from './IslandSheets';
import { EndingScreen, FestivalTitle, IslandToast } from './IslandOverlays';
import { createInitialState } from '../lib/island/initialState';
import {
  endingStatus,
  nextRoundMeta,
  offSeasonShopIds,
  spendStarOnPerk,
} from '../lib/island/catalog';
import { transportInfo } from '../lib/island/guests';
import {
  buyAutoOrder,
  buyRobot,
  toggleAutoOrder,
  toggleRobot,
} from '../lib/island/automation';
import { getIslandAudio } from '../lib/island/audio';
import { useIslandCloudBackup, type BackupNotice } from '../lib/island/useIslandCloudBackup';
import {
  displayMinute,
  isDayEnd,
  withPaused,
} from '../lib/island/clock';
import { startNextDayWorld } from '../lib/island/world';
import { formatClock, formatNumber } from '../lib/island/selectors';
import {
  buyableLandTiles,
  deletableLandTiles,
  isDemolitionProtected,
  landTileRefund,
  tryDeleteLandTile,
  checkPlacement,
  landTilePrice,
  tryBuyLandTile,
  specFor,
  tryBuyMaterial,
  tryDemolishBuilding,
  tryPlaceBuilding,
  type MaterialKey,
  type PlacementError,
} from '../lib/island/build';
import { absoluteDay } from '../lib/island/layout';
import { SHOPS, SKILLS } from '../lib/island/dummy';
import {
  buyIngredient,
  buyRecovery,
  cleanTrash,
  hireStaff,
  isShopKind,
  skillUpStaff,
  soldOutShopIds,
  TRASH_CLEAN_COIN,
  TRASH_CLEAN_WARMTH,
} from '../lib/island/shopOps';
import { promotedShopIds, promoteShop, startCampaign } from '../lib/island/marketing';
import { shopStockItem } from '../lib/island/shopStockNames';
import {
  assignWorkerToNode,
  convertIngredient,
  convertMaterial,
  hireWorker,
  moveWorkerToNode,
  removeWorkerFromNode,
  RESOURCE_NODE_KIND,
  RESOURCE_INFO,
  sellResource,
  setWorkerFocus,
  setWorkerJob,
  transferWorkerToNode,
  unassignWorker,
  upgradeGather,
  workerHireCost,
  type UpgradeKey,
} from '../lib/island/gather';
import { festivalStatusFor } from '../lib/island/season';
import { tapTouchEvent, TOUCH_LABEL } from '../lib/island/missions';
import { useIslandGame } from '../lib/island/useIslandGame';
import type {
  BuildingKind,
  CampaignId,
  IngredientGrade,
  PerkId,
  RecoveryKey,
  ResourceKind6,
  SkillAxis,
  SoundSettings,
} from '../lib/island/types';

/**
 * 봉봉 아일랜드 — 게임 HUD·하단 도크 화면 (GDD §13-2 v3.16, 팝업·시트 없음) + Phase 4 데이터구조·저장
 * + Phase 5 시간·자원 로직 (`docs/BONGBONG_ISLAND_PHASES.md` · GDD §13-2).
 *
 * Phase 4 — 상단 바(날짜·시계·배속), 자원 바(코인·자재·온기·평판), 섬 크기 배지, 카페·건설·직원·
 * 마케팅·확장 시트가 `useIslandGame()` 의 실제 `IslandState` 에서 값을 읽는다.
 *
 * Phase 5 — 게임 시계가 흐른다: 현실 10초 = 게임 10분(1x 현실 1초 = 게임 1분), 하루 06:00 → 02:00,
 * 표시는 10분 단위. 상단 바의 재생/일시정지 · 1x/2x/4x 배속이 실제로 동작하고 `time.paused` ·
 * `time.speed` 로 저장된다. 앱/메뉴를 벗어나면 자동 일시정지하고 멈춘 시점을 저장한다.
 * 조명은 시각에서 자동으로 정해진다(아침 06:00~08:50 · 낮 09:00~16:50 · 저녁 17:00~19:50 ·
 * 심야 20:00~23:50 · 새벽 00:00~02:00). 우측 위 조명 토글의 첫 버튼은 지금 시간대를 보여 주는
 * 자동 조명이고, 낮/저녁 버튼은 미리보기 오버라이드다 (settings.lightingOverride).
 * 02:00 에 닿으면 시계가 멈추고 실제 그날 데이터로 하루 정산 도크 트레이가 열린다 — `다음 날 시작` 은
 * 날짜를 넘기고 06:00 으로 되돌린 뒤 시계를 다시 재생한다.
 * 손님·매출·구매·고용·건설은 Phase 6 이후다.
 */

/** 상단 한 줄용 숫자 축약 — 12,480 → 1.2만 (정확한 값은 aria-label/title) */
function compactNumber(value: number): string {
  const v = Math.round(value);
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(1).replace(/\.0$/, '')}만`;
  return formatNumber(v);
}

/** Phase 11 — 섬 화면 하나가 함께 쓰는 Web Audio 합성기 (모듈 로드만으로는 AudioContext 를 만들지 않는다) */
const audio = getIslandAudio();

/** 도크 모드 — 하단 도킹 메뉴 안에서 전환 (Phase 13: 건설·채취·확장 + 가게/마케팅 사무실/정산/미리보기) */
type DockKind = 'build' | 'gather' | 'node' | 'shop' | 'marketing-office' | 'settle' | 'preview' | null;

/** Phase 7 — 건설 도구 (배치된 항목은 이동 불가, 철거만) */
type ToolState = CanvasTool | null;

/** 한 줄 토스트가 떠 있는 시간(ms) */
const TOAST_MS = 2400;

export default function IslandView({ onBackToMenu }: { onBackToMenu: () => void }) {
  const { t } = useI18n();
  // Phase 4 — 게임 상태와 localStorage 저장 (초기 상태는 GDD §3-2)
  const { save, state, update, reset, replace } = useIslandGame();
  // 재생/스탑 버튼 없음 — 항상 재생 (02:00 정산 정지만 내부 처리)
  useEffect(() => {
    if (state.time.paused && !isDayEnd(state.time.minute)) update((c) => withPaused(c, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { time, resources } = state;
  // 도크 모드 상태 (화면 상태만) — 아이콘 탭으로 도크 안에서 전환
  const [dock, setDock] = useState<DockKind>(null);
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  /** 02:00 하루 정산을 자동으로 한 번만 열기 위한 기억 (같은 날 중복 열림 방지) */
  const settledKeyRef = useRef<string | null>(null);
  // Phase 9 — 실제 계절 축제 배너: 평소엔 D-day 가 늘 뜨고, 닫으면 그 날만 숨긴다
  const dayKey = `${time.year}-${time.season}-${time.day}`;
  const [festivalPreview, setFestivalPreview] = useState(false);
  /** 축제 당일 중앙 타이틀 — 그날 한 번, 잠깐 떴다 사라진다 (팝업 아님) */
  const [festivalTitleKey, setFestivalTitleKey] = useState<string | null>(null);
  const festivalTitleShownRef = useRef<string | null>(null);
  const [ending, setEnding] = useState<'real' | 'preview' | null>(null);
  /** 실제 엔딩 연출은 이번 회차에 한 번만 자동으로 연다 (새로고침 후 다시 열지 않도록) */
  const endingShownRef = useRef<string | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastTimer = useRef<number | null>(null);
  // Phase 7 — 건설 모드 · 철거 선택 · 건설 연출
  const [tool, setTool] = useState<ToolState>(null);
  const [editMode, setEditMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [buildFx, setBuildFx] = useState<CanvasBuildFxProp | null>(null);
  const [shopId, setShopId] = useState<string>('bld-takeout-cafe');
  /** Phase 14 — 자원 노드 시트를 연 노드 id */
  const [nodeId, setNodeId] = useState<string | null>(null);
  /** v2.1.50 — 맵에서 탭한 일꾼 (채취 패널에서 선택) */
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  /** 말풍선에서 자원을 고른 뒤 지도에서 캘 대상을 지목하는 중 */
  const [gatherTarget, setGatherTarget] = useState<{ workerId: string; resource: ResourceKind6 } | null>(null);
  const fxIdRef = useRef(1);

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  /* ---------- Phase 11 — Supabase 자동 백업 (게스트·미로그인은 조용히 로컬만) ---------- */

  const onBackupNotice = useCallback(
    (notice: BackupNotice) => {
      if (notice === 'adopted' || notice === 'restored') showToast(t('서버 백업에서 이어했어요'));
      else if (notice === 'conflict') showToast(t('다른 기기의 백업이 더 최신이에요 · 미리보기에서 골라 주세요'));
      else if (notice === 'restore_empty') showToast(t('서버에 백업이 없어요'));
      else if (notice === 'restore_failed') showToast(t('불러오지 못했어요 · 잠시 뒤 다시 시도해요'));
      else if (notice === 'backup_ok') showToast(t('백업 완료'));
      else if (notice === 'backup_failed') showToast(t('백업하지 못했어요 · 오프라인은 기기에 저장돼요'));
      else if (notice === 'guest') showToast(t('게스트 모드 · 이 기기에만 저장돼요'));
    },
    [showToast, t],
  );
  const backup = useIslandCloudBackup({ save, applyRemote: replace, onNotice: onBackupNotice });

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // Esc 로도 닫는다 (엔딩 → 도크 트레이 → 축제 배너 미리보기 순)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (ending) setEnding(null);
      else if (gatherTarget) setGatherTarget(null);
      else if (dock) { setDock(null); setNodeId(null); setSelectedId(null); setSelectedWorkerId(null); setGatherTarget(null); setConfirmDemolish(false); }
      else if (festivalPreview) setFestivalPreview(false);
      else { setSelectedId(null); setSelectedWorkerId(null); setGatherTarget(null); setConfirmDemolish(false); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [ending, dock, festivalPreview, gatherTarget]);

  // 축제일(21~22일)이 되면 중앙에 이벤트 시작 타이틀을 한 번 띄운다 (미리보기도 같은 연출)
  useEffect(() => {
    const active = festivalStatusFor(time).active || festivalPreview;
    if (!active) return;
    const key = festivalPreview ? `preview-${dayKey}` : dayKey;
    if (festivalTitleShownRef.current === key) return;
    festivalTitleShownRef.current = key;
    setFestivalTitleKey(key);
    const timer = window.setTimeout(() => setFestivalTitleKey(null), 3600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey, festivalPreview]);

  const closeDock = useCallback(() => {
    setDock(null);
    setNodeId(null);
    // 패널을 닫으면 선택·철거 확인·일꾼 말풍선도 함께 닫는다 (말풍선만 남는 상태 방지)
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
  }, []);
  /** 같은 도크 아이콘 다시 탭하면 트레이 접기 */
  const toggleDock = useCallback((kind: Exclude<DockKind, null>) => {
    if (kind !== 'node') setNodeId(null);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setDock((cur) => (cur === kind ? null : kind));
  }, []);

  // Phase 7 — 건물 kind → 번역된 간판 이름 (가게 간판 그리기) · Phase 13 보관함·마케팅 사무실
  const labels = useMemo(() => {
    const out: Record<string, string> = { warehouse: t('자원 보관함'), marketingOffice: t('마케팅 사무실'), 'marketing-office': t('마케팅 사무실') };
    for (const shop of SHOPS) out[shop.id] = t(shop.name);
    return out;
  }, [t]);

  const placeErrorText = useCallback(
    (reason: PlacementError) => {
      if (reason === 'overlap') return t('겹치는 칸이 있어요');
      if (reason === 'cost') return t('코인·자재가 부족해요');
      if (reason === 'locked') return t('아직 열리지 않은 가게예요');
      if (reason === 'coast') return t('부두는 남쪽 해안에 하나만, 낚시터는 해안에만 지을 수 있어요');
      if (reason === 'bounds' || reason === 'water') return t('물 위나 섬 밖에는 놓을 수 없어요');
      return t('여기에는 놓을 수 없어요');
    },
    [t],
  );

  const protectedText = useCallback(
    (kind: BuildingKind) => {
      if (kind === 'takeout-cafe') return t('기본 가게는 철거할 수 없어요');
      if (kind === 'warehouse') return t('기본 자원 보관함과 마지막 보관소는 철거할 수 없어요');
      if (kind === 'marketing-office') return t('마케팅 사무실은 철거할 수 없어요');
      if (kind === 'bridge' || kind === 'shuttle-stop') return t('군도 구조물은 철거할 수 없어요');
      return t('부두는 철거할 수 없어요');
    },
    [t],
  );

  // 건설 트레이에서 건물·조경 고르기 → 건설 모드 (고스트 미리보기) 들어가기
  const pickBuild = useCallback((kind: BuildingKind) => {
    const spec = specFor(kind);
    if (!spec) return;
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setTool({ type: 'place', kind, w: spec.w, h: spec.h });
  }, []);

  const startEditMode = useCallback(() => {
    setDock(null);
    setTool(null);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setEditMode(true);
  }, []);

  const cancelTool = useCallback(() => {
    setTool(null);
  }, []);

  const exitEdit = useCallback(() => {
    setEditMode(false);
    setSelectedId(null);
    setTool(null);
  }, []);

  const checkPlace = useCallback(
    (x: number, y: number) => {
      if (!tool) return false;
      if (tool.type === 'land') return buyableLandTiles(state).some((tile) => tile.x === x && tile.y === y);
      if (tool.type === 'landDelete') return deletableLandTiles(state).some((tile) => tile.x === x && tile.y === y);
      return checkPlacement(state, tool.kind as BuildingKind, x, y) === null;
    },
    [state, tool],
  );

  const handleTileTap = useCallback(
    (x: number, y: number) => {
      if (!tool) return;
      if (tool.type === 'land') {
        // 터치하면 확인 없이 바로 구매 — 모드는 유지돼 이어서 살 수 있다
        const res = tryBuyLandTile(state, x, y);
        if (res.ok) {
          update(() => res.state);
          audio.playSfx('place');
          showToast(t('땅 한 칸 늘렸어요 · {cost}G', { cost: formatNumber(res.price ?? 0) }));
        } else if (res.reason === 'coin') {
          showToast(t('코인이 부족해요 · {cost}G 필요', { cost: formatNumber(res.price ?? landTilePrice(state)) }));
        } else if (res.reason === 'max') {
          showToast(t('더는 넓힐 수 없어요'));
        } else {
          showToast(t('땅에 붙은 바다 칸만 살 수 있어요'));
        }
        return;
      }
      if (tool.type === 'landDelete') {
        // 터치하면 바로 삭제 — 한 칸씩 산 땅만, 건물 있는 칸은 불가
        const res = tryDeleteLandTile(state, x, y);
        if (res.ok) {
          update(() => res.state);
          audio.playSfx('demolish');
          showToast(t('땅 한 칸 지웠어요 · 환급 +{n}G', { n: formatNumber(res.refund ?? 0) }));
        } else {
          showToast(t('한 칸씩 산 빈 땅만 지울 수 있어요'));
        }
        return;
      }
      if (tool.type === 'place') {
        const res = tryPlaceBuilding(state, tool.kind as BuildingKind, x, y);
        if (res.ok && res.building) {
          const b = res.building;
          update(() => res.state);
          audio.playSfx('place');
          setBuildFx({ id: fxIdRef.current++, buildingId: b.id, x: b.x, y: b.y, w: b.w, h: b.h });
          setTool(null);
          setSelectedId(null);
          showToast(t('배치 완료 · {name}', { name: t(specFor(b.kind)?.name ?? b.name) }));
        } else if (res.reason) {
          showToast(placeErrorText(res.reason));
        }
        return;
      }
    },
    [state, tool, update, showToast, t, placeErrorText],
  );

  const handleBuildingTap = useCallback((id: string) => {
    // 대상 지목 중이면 텃밭·낚시터 건물을 눌러 그곳을 작업 대상으로 지정한다
    if (gatherTarget) {
      const building = state.buildings.find((b) => b.id === id);
      const matches =
        (gatherTarget.resource === 'veggie' && building?.kind === 'vegetable-garden') ||
        (gatherTarget.resource === 'fish' && building?.kind === 'fishing-spot');
      if (matches) {
        const res = moveWorkerToNode(state, gatherTarget.workerId, id);
        if (res.ok) {
          update(() => res.state);
          audio.playSfx('gather');
          showToast(t('일꾼이 {name}을(를) 캐러 가요', { name: t(RESOURCE_INFO[gatherTarget.resource].name) }));
        }
        setGatherTarget(null);
        setSelectedWorkerId(null);
      } else {
        showToast(t('빛나는 대상을 눌러 주세요'));
      }
      return;
    }
    setTool(null);
    setConfirmDemolish(false);
    setDock(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setSelectedId(id);
  }, [gatherTarget, state, update, showToast, t]);

  const handleBackgroundTap = useCallback(() => {
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setNodeId(null);
    setDock((cur) => (cur === 'shop' || cur === 'node' || cur === 'gather' || cur === 'marketing-office' ? null : cur));
  }, []);

  /** 맵 위 일꾼을 톡 탭하면 머리 위 말풍선만 뜬다 — 자원 보관함(채취) 패널은 열지 않는다 */
  const handleWorkerTap = useCallback((id: string) => {
    setTool(null);
    setEditMode(false);
    setSelectedId(null);
    setConfirmDemolish(false);
    setNodeId(null);
    setDock(null);
    setGatherTarget(null);
    setSelectedWorkerId((cur) => (cur === id ? null : id));
  }, []);

  /** Phase 14 — 맵의 자원 노드를 톡 탭하면 그 노드 전용 시트를 연다 (일꾼 배치/해제 · 최단 보관소 거리) */
  const handleNodeTap = useCallback((id: string) => {
    // 대상 지목 중이면 누른 그 노드를 작업 대상으로 지정한다 (가장 가까운 노드 자동 지정 아님)
    if (gatherTarget) {
      const node = state.nodes.find((n) => n.id === id);
      if (node && node.kind === RESOURCE_NODE_KIND[gatherTarget.resource]) {
        const res = moveWorkerToNode(state, gatherTarget.workerId, id);
        if (res.ok) {
          update(() => res.state);
          audio.playSfx('gather');
          showToast(t('일꾼이 {name}을(를) 캐러 가요', { name: t(RESOURCE_INFO[gatherTarget.resource].name) }));
        }
        setGatherTarget(null);
        setSelectedWorkerId(null);
      } else {
        showToast(t('빛나는 대상을 눌러 주세요'));
      }
      return;
    }
    setTool(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setNodeId(id);
    setDock('node');
  }, [gatherTarget, state, update, showToast, t]);

  /** 노드 시트 [일꾼 배치] — 유휴 일꾼 우선 */
  const handleAssignNode = useCallback(
    (id: string) => {
      const res = assignWorkerToNode(state, id);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('place');
        showToast(t('일꾼을 이 노드에 배치했어요'));
      } else if (res.reason === 'no-idle') {
        showToast(t('유휴 일꾼이 없어요 — 다른 노드에서 데려오거나 고용해 보세요'));
      }
    },
    [state, update, showToast, t],
  );

  /** 노드 시트 [일꾼 빼기] */
  const handleRemoveNode = useCallback(
    (id: string) => {
      const res = removeWorkerFromNode(state, id);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('notify');
        showToast(t('일꾼을 빼서 유휴로 보냈어요'));
      }
    },
    [state, update, showToast, t],
  );

  /** 노드 시트 [다른 노드에서 1명 데려오기] */
  const handleTransferNode = useCallback(
    (id: string) => {
      const res = transferWorkerToNode(state, id);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('place');
        showToast(t('다른 노드에서 일꾼 1명을 옮겼어요'));
      } else {
        showToast(t('데려올 일꾼이 없어요'));
      }
    },
    [state, update, showToast, t],
  );

  /** 노드 시트 [여기에 일꾼 고용] — 바로 이 노드에 배치 */
  const handleHireAtNode = useCallback(
    (id: string) => {
      const res = hireWorker(state, id);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        showToast(t('일꾼 고용 · {cost}G · 이 노드에 배치', { cost: formatNumber(res.cost ?? 0) }));
      } else if (res.reason === 'max') {
        showToast(t('일꾼 가득 찼어요'));
      } else {
        showToast(t('코인이 부족해요 · {cost}G 필요', { cost: formatNumber(workerHireCost(state.gather.workers.length) ?? 0) }));
      }
    },
    [state, update, showToast, t],
  );

  /** 채취 트레이 일꾼 줄 [배치 해제] */
  const handleUnassign = useCallback(
    (workerId: string) => {
      const res = unassignWorker(state, workerId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('notify');
        showToast(t('배치를 해제했어요 · 유휴 일꾼'));
      }
    },
    [state, update, showToast, t],
  );

  /** 채취 트레이 → 노드 시트 */
  const handleSelectNode = useCallback((id: string) => {
    setTool(null);
    setEditMode(false);
    setSelectedId(null);
    setNodeId(id);
    setDock('node');
  }, []);

  /** 노드 시트 → 채취 트레이 */
  const handleOpenGather = useCallback(() => {
    setNodeId(null);
    setDock('gather');
  }, []);

  const selectedBuilding = selectedId ? state.buildings.find((b) => b.id === selectedId) : undefined;

  const handleDemolish = useCallback(() => {
    if (!selectedBuilding) return;
    const res = tryDemolishBuilding(state, selectedBuilding.id);
    if (res.ok && res.building) {
      const b = res.building;
      update(() => res.state);
      audio.playSfx('demolish');
      setBuildFx({ id: fxIdRef.current++, buildingId: b.id, mode: 'demolish', building: b, x: b.x, y: b.y, w: b.w, h: b.h });
      setSelectedId(null);
      setConfirmDemolish(false);
      setDock(null);
      setTool(null);
      showToast(t('철거 완료 · 환급 +{n}G', { n: res.refund?.coin ?? 0 }));
    } else if (res.reason === 'protected') {
      showToast(protectedText(selectedBuilding.kind));
    }
  }, [state, selectedBuilding, update, showToast, t, protectedText]);

  /** 항목 위 철거 아이콘 — 첫 탭은 확인 상태, 한 번 더 누르면 철거 */
  const handleDemolishIcon = useCallback(() => {
    if (!confirmDemolish) {
      setConfirmDemolish(true);
      return;
    }
    handleDemolish();
  }, [confirmDemolish, handleDemolish]);

  // Phase 14 — 추가로 지은 자원 보관소는 철거 가능 (시작 보관함 · 마지막 1채는 보호)
  const canDemolishSelected = !!selectedBuilding && !isDemolitionProtected(state, selectedBuilding);

  /** 건물 패널 우측 상단 철거 버튼 — 보호 건물은 이유 안내, 그 외는 두 번 눌러 철거 */
  const handlePanelDemolish = useCallback(() => {
    if (!selectedBuilding) return;
    if (!canDemolishSelected) {
      showToast(protectedText(selectedBuilding.kind));
      return;
    }
    handleDemolishIcon();
  }, [selectedBuilding, canDemolishSelected, showToast, protectedText, handleDemolishIcon]);
  const demolishProps = { canDemolish: canDemolishSelected, confirm: confirmDemolish, onDemolish: handlePanelDemolish };
  // 철거 확인 상태는 3.5초 지나면 자동으로 풀린다 (한참 뒤 실수로 두 번째 탭 방지)
  useEffect(() => {
    if (!confirmDemolish) return;
    const timer = window.setTimeout(() => setConfirmDemolish(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDemolish]);

  const handleBuyMaterial = useCallback(
    (material: MaterialKey) => {
      const res = tryBuyMaterial(state, material);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        showToast(t('{name} +1 · {cost}G', { name: t(material === 'steel' ? '강철' : '유리'), cost: res.price ?? 0 }));
      } else {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const startLandMode = useCallback(() => {
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setTool({ type: 'land', kind: 'land', w: 1, h: 1 });
  }, []);

  const startLandDeleteMode = useCallback(() => {
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setConfirmDemolish(false);
    setTool({ type: 'landDelete', kind: 'landDelete', w: 1, h: 1 });
  }, []);

  const openShopDock = useCallback(
    (id: string) => {
      setTool(null);
      setEditMode(false);
      setConfirmDemolish(false);
      setSelectedWorkerId(null);
      setGatherTarget(null);
      setSelectedId(id);
      setShopId(id);
      // Phase 13 — 마케팅 사무실은 onMarketingTap → 'marketing-office' 패널로 열리고, 여기는 가게(5종+) 전용
      setDock('shop');
    },
    [],
  );

  /* ---------- Phase 8 — 가게 운영 핸들러 (직원 · 스킬 · 식자재 · 회복 액션 · 쓰레기) ---------- */

  const handleHire = useCallback(
    (targetShopId: string) => {
      const res = hireStaff(state, targetShopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        showToast(t('직원 고용 · {cost}G', { cost: formatNumber(res.cost ?? 0) }));
      } else if (res.reason === 'max') {
        showToast(t('직원 가득 참'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleSkillUp = useCallback(
    (staffId: string, axis: SkillAxis) => {
      const res = skillUpStaff(state, staffId, axis);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('스킬업 완료 · {skill} Lv.{lv}', { skill: t(SKILLS[axis].name), lv: res.level ?? 1 }));
      } else if (res.reason === 'max') {
        showToast(t('최고'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleBuyIngredient = useCallback(
    (targetShopId: string, grade: IngredientGrade) => {
      const res = buyIngredient(state, targetShopId, grade);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        const target = state.buildings.find((b) => b.id === targetShopId);
        const item = shopStockItem(target?.kind, grade);
        showToast(t('{grade} +1칸 · {cost}G', { grade: t(item.name), cost: formatNumber(res.price ?? 0) }));
      } else if (res.reason === 'capacity') {
        showToast(t('재고가 가득 찼어요'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleRecovery = useCallback(
    (key: RecoveryKey) => {
      const res = buyRecovery(state, key, shopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('notify');
        showToast(
          key === 'apology'
            ? t('사과 할인 시작 · 오늘 만족 +15%p · 단가 -20%')
            : t('리모델링 데이 시작 · 오늘 만족 +25%p · 평판 하한 +0.2'),
        );
      } else if (res.reason === 'active') {
        showToast(t('이미 오늘 적용 중이에요'));
      } else if (res.reason === 'cooldown') {
        const left = Math.max(1, state.recovery[key].cooldownUntilDay - absoluteDay(state.time));
        showToast(t('아직 쿨다운 중이에요 · {n}일 남음', { n: left }));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, shopId, update, showToast, t],
  );

  const handleTrashTap = useCallback(
    (trashId: string) => {
      const res = cleanTrash(state, trashId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('clean');
        showToast(t('쓰레기 청소 · +{coin}G · 온기 +{warmth}', { coin: TRASH_CLEAN_COIN, warmth: TRASH_CLEAN_WARMTH }));
      }
    },
    [state, update, showToast, t],
  );

  /* ---------- Phase 9 — 마케팅 · 30초 터치 이벤트 · 축제 ---------- */

  const handleStartCampaign = useCallback(
    (id: CampaignId) => {
      const res = startCampaign(state, id);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('notify');
        if (id === 'flyer') showToast(t('전단지 홍보 시작 · 오늘 배 인원 +30%'));
        else if (id === 'sns') showToast(t('SNS 홍보 시작 · 2일간 유입 +70%'));
        else if (id === 'influencer') showToast(t('인플루언서 초청 완료 · 내일 확정 방문'));
        else showToast(t('크루즈 제휴 체결 · 다음 축제일 입항 예약'));
      } else if (res.reason === 'no-office') {
        showToast(t('마케팅 오피스를 먼저 지어야 해요'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      } else if (res.reason === 'cooldown') {
        showToast(t('아직 쿨다운 중이에요'));
      } else {
        showToast(t('이미 적용 중이에요'));
      }
    },
    [state, update, showToast, t],
  );

  /* ---------- Phase 13 — 마케팅 사무실 가게별 홍보 · 자원 보관함 채취 · 판매/전환/업그레이드 · 일꾼 ---------- */

  const handlePromoteShop = useCallback(
    (targetShopId: string) => {
      const res = promoteShop(state, targetShopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('notify');
        showToast(t('오늘의 집중 홍보 시작 · 이 가게 유입 ×2 · 판매 +15%'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      } else if (res.reason === 'active') {
        showToast(t('이미 오늘 홍보 중이에요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleSell = useCallback(
    (resource: ResourceKind6, qty: number | 'all') => {
      const res = sellResource(state, resource, qty);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        showToast(t('{name} {n}개 판매 · +{coin}G', { name: t(RESOURCE_INFO[resource].name), n: res.qty, coin: formatNumber(res.coin) }));
      } else {
        showToast(t('팔 자원이 없어요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleConvertIngredient = useCallback(
    (resource: ResourceKind6) => {
      const res = convertIngredient(state, resource);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('place');
        const target = state.buildings.find((b) => b.id === res.shopId);
        const item = shopStockItem(target?.kind, res.grade ?? 'basic');
        showToast(t('{name} {n}개 → {shop} {item} 1칸', {
          name: t(RESOURCE_INFO[resource].name),
          n: res.qty,
          shop: t(target?.name ?? '테이크아웃 카페'),
          item: t(item.name),
        }));
      } else if (res.reason === 'capacity') {
        showToast(t('식자재 재고가 가득 찼어요'));
      } else if (res.reason === 'empty') {
        showToast(t('자원이 {n}개 있어야 바꿀 수 있어요', { n: 3 }));
      }
    },
    [state, update, showToast, t],
  );

  const handleConvertMaterial = useCallback(
    (resource: ResourceKind6) => {
      const res = convertMaterial(state, resource);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('place');
        const matName = res.material === 'wood' ? '목재' : res.material === 'stone' ? '돌' : '강철';
        showToast(t('{name} {n}개 → {mat}(으)로', { name: t(RESOURCE_INFO[resource].name), n: res.qty, mat: t(matName) }));
      } else {
        showToast(t('바꿀 자원이 없어요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleUpgradeGather = useCallback(
    (which: UpgradeKey) => {
      const res = upgradeGather(state, which);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('업그레이드 완료 · Lv.{lv}', { lv: res.level ?? 2 }));
      } else if (res.reason === 'max') {
        showToast(t('최고 레벨이에요'));
      } else {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleHireWorker = useCallback(() => {
    const res = hireWorker(state);
    if (res.ok) {
      update(() => res.state);
      audio.playSfx('coin');
      showToast(t('일꾼 증원 완료 · {cost}G', { cost: formatNumber(res.cost ?? 0) }));
    } else if (res.reason === 'max') {
      showToast(t('일꾼 가득 찼어요'));
    } else {
      showToast(t('코인이 부족해요'));
    }
  }, [state, update, showToast, t]);

  const handleSetFocus = useCallback(
    (workerId: string, resource: ResourceKind6): boolean => {
      const res = setWorkerFocus(state, workerId, resource);
      if (res.ok && res.focus) {
        update(() => res.state);
        audio.playSfx('gather');
        showToast(t('일꾼이 {name}을(를) 캐러 가요', { name: t(RESOURCE_INFO[res.focus].name) }));
        return true;
      }
      if (resource === 'veggie') {
        showToast(t('먼저 건설에서 텃밭을 지어 주세요'));
      }
      if (resource === 'fish') {
        showToast(t('먼저 건설에서 낚시터를 지어 주세요'));
      }
      return false;
    },
    [state, update, showToast, t],
  );

  /** 머리 위 말풍선 자원 버튼 — 바로 보내지 않고, 지도에서 캘 대상을 지목하는 단계로 넘어간다 */
  const handleBubbleAssign = useCallback(
    (workerId: string, kind: string) => {
      const resource = kind as ResourceKind6;
      setDock(null);
      const hasTarget =
        resource === 'veggie'
          ? state.buildings.some((b) => b.kind === 'vegetable-garden')
          : resource === 'fish'
            ? state.buildings.some((b) => b.kind === 'fishing-spot')
            : state.nodes.some((n) => n.kind === RESOURCE_NODE_KIND[resource]);
      if (!hasTarget) {
        if (resource === 'veggie') showToast(t('먼저 건설에서 텃밭을 지어 주세요'));
        else if (resource === 'fish') showToast(t('먼저 건설에서 낚시터를 지어 주세요'));
        else showToast(t('캘 대상이 없어요'));
        return;
      }
      setSelectedWorkerId(workerId);
      setGatherTarget({ workerId, resource });
      showToast(t('지도에서 캘 {name}을(를) 눌러 주세요', { name: t(RESOURCE_INFO[resource].name) }));
    },
    [state, showToast, t],
  );

  const handleWarehouseTap = useCallback((id: string) => {
    setTool(null);
    setEditMode(false);
    setConfirmDemolish(false);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setSelectedId(id);
    setDock('gather');
  }, []);

  const handleMarketingTap = useCallback((id: string) => {
    setTool(null);
    setEditMode(false);
    setConfirmDemolish(false);
    setSelectedWorkerId(null);
    setGatherTarget(null);
    setSelectedId(id);
    setDock('marketing-office');
  }, []);

  const handleTouchTap = useCallback(
    (touchId: number) => {
      const res = tapTouchEvent(state, touchId);
      if (!res.ok || !res.event) return;
      const e = res.event;
      update(() => res.state);
      audio.playSfx('touchReward');
      const parts: string[] = [];
      if (e.coin > 0) parts.push(`+${e.coin}G`);
      if (e.warmth > 0) parts.push(`${t('온기')} +${e.warmth}`);
      if (e.wood > 0) parts.push(`${t('목재')} +${e.wood}`);
      if (e.stone > 0) parts.push(`${t('돌')} +${e.stone}`);
      showToast(`${t(TOUCH_LABEL[e.kind])} · ${parts.join(' · ')}`);
    },
    [state, update, showToast, t],
  );

  /* ---------- Phase 10 — 자동화 도우미 · 봉봉 스타 특전 · 뉴게임+ ---------- */

  const handleBuyRobot = useCallback(() => {
    const res = buyRobot(state);
    if (res.ok) {
      update(() => res.state);
      audio.playSfx('coin');
      showToast(t('청소 로봇 영입 · 쓰레기를 알아서 치워요'));
    } else if (res.reason === 'locked') showToast(t('섬 Lv.3에 열려요'));
    else showToast(t('코인이 부족해요'));
  }, [state, update, showToast, t]);

  const handleToggleRobot = useCallback(() => {
    const res = toggleRobot(state);
    if (res.ok) {
      update(() => res.state);
      audio.playSfx('notify');
      showToast(res.state.automation.robot.enabled ? t('청소 로봇 ON') : t('청소 로봇 OFF'));
    }
  }, [state, update, showToast, t]);

  const handleBuyAutoOrder = useCallback(() => {
    const res = buyAutoOrder(state);
    if (res.ok) {
      update(() => res.state);
      audio.playSfx('coin');
      showToast(t('자동 발주 도우미 영입 · 재고가 줄면 알아서 발주해요'));
    } else if (res.reason === 'locked') showToast(t('섬 Lv.3에 열려요'));
    else showToast(t('코인이 부족해요'));
  }, [state, update, showToast, t]);

  const handleToggleAutoOrder = useCallback(() => {
    const res = toggleAutoOrder(state);
    if (res.ok) {
      update(() => res.state);
      audio.playSfx('notify');
      showToast(res.state.automation.autoOrder.enabled ? t('자동 발주 ON') : t('자동 발주 OFF'));
    }
  }, [state, update, showToast, t]);

  const handleSpendStar = useCallback(
    (perkId: PerkId) => {
      const res = spendStarOnPerk(state, perkId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('특전 강화 · ⭐ {n} 남음', { n: res.state.meta.stars }));
      } else if (res.reason === 'stars') {
        showToast(t('봉봉 스타가 부족해요'));
      } else if (res.reason === 'max') {
        showToast(t('최고'));
      }
    },
    [state, update, showToast, t],
  );

  // 뉴게임+ — 지금 저장은 백업해 두고, 별·특전·회차만 계승한 새 섬으로 (기존 저장 안전 초기화)
  const handleNewGamePlus = useCallback(() => {
    try {
      window.localStorage.setItem('rb_bongbong_island_save_ng_backup', JSON.stringify(state));
    } catch {
      /* 백업에 실패해도 진행은 계속한다 */
    }
    const fresh = createInitialState(nextRoundMeta(state.meta));
    update(() => fresh);
    audio.playSfx('ending');
    setEnding(null);
    setDock(null);
    setTool(null);
    setEditMode(false);
    setSelectedId(null);
    showToast(t('뉴게임+ 시작 · {n}회차 · 별·특전 계승', { n: fresh.meta.round }));
  }, [state, update, showToast, t]);

  // 실제 엔딩 달성 감지 → 엔딩 성적표를 자동으로 한 번 연다
  useEffect(() => {
    const seenKey = `${state.meta.round}:${state.meta.endingSeenRound}`;
    if (endingShownRef.current === null) {
      endingShownRef.current = seenKey;
      return;
    }
    if (
      state.meta.endingSeenRound === state.meta.round &&
      state.meta.endingSeenRound > 0 &&
      endingShownRef.current !== seenKey
    ) {
      endingShownRef.current = seenKey;
      if (endingStatus(state).achieved) {
        setEnding('real');
        audio.playSfx('ending');
      }
    }
  }, [state]);

  /* ---------- Phase 11 — 소리 설정 · Supabase 수동 백업 버튼 ---------- */

  const sound = state.settings.sound;

  const changeSound = useCallback(
    (patch: Partial<SoundSettings>) => {
      update((current) => ({
        ...current,
        settings: { ...current.settings, sound: { ...current.settings.sound, ...patch } },
      }));
    },
    [update],
  );

  const handleBackupNow = useCallback(() => {
    void backup.backupNow('manual');
  }, [backup]);

  const handleRestoreRemote = useCallback(() => {
    void backup.restoreRemote();
  }, [backup]);

  const handleConflictChoice = useCallback(
    (choice: 'local' | 'remote') => {
      void backup.confirmConflict(choice);
    },
    [backup],
  );

  // Phase 11 — 소리 설정을 엔진에 반영 (저장된 settings.sound 그대로 복원)
  useEffect(() => {
    audio.setSettings(state.settings.sound);
  }, [state.settings.sound]);

  // Phase 11 — 시간대·날씨·계절에 맞춰 환경음 믹스 갱신
  useEffect(() => {
    audio.setScene({ lighting: state.time.lighting, weather: state.weather.today, season: state.time.season });
  }, [state.time.lighting, state.weather.today, state.time.season]);

  // Phase 11 — 움직임 줄이기(prefers-reduced-motion 또는 settings.reducedMotion)
  useEffect(() => {
    const media =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    audio.setReducedMotion(media || state.settings.reducedMotion);
  }, [state.settings.reducedMotion]);

  // Phase 11 — 첫 탭에서 AudioContext unlock, 탭 숨김·화면 이탈 시 자동 정지
  useEffect(() => {
    const detach = audio.attachGestureUnlock();
    const onVisibility = () => audio.setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    audio.setHidden(document.visibilityState === 'hidden');
    audio.setActive(true);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      detach();
      audio.setActive(false);
    };
  }, []);

  // Phase 11 — 배가 들어오면 뱃고동
  const boatIdsRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    const cur = new Set(state.sim.boats.map((b) => b.id));
    let arrived = false;
    for (const id of cur) if (!boatIdsRef.current.has(id)) arrived = true;
    boatIdsRef.current = cur;
    if (arrived) audio.playSfx('boatHorn');
  }, [state.sim.boats]);

  // 미리보기 트레이에서 고른 화면 열기 — 트레이를 먼저 닫고 정산 트레이·축제 배너·엔딩 트레이를 연다
  const pickPreview = useCallback((kind: PreviewKind) => {
    setDock(null);
    if (kind === 'settle') setDock('settle');
    else if (kind === 'festival') setFestivalPreview(true);
    else {
      setEnding('preview');
    }
  }, []);



  // 02:00 에 닿으면 시계가 멈추고 하루 정산 트레이가 자동으로 열린다 (하루에 한 번)
  // Phase 11 — 정산 때 한 번 더 Supabase 백업 (GDD §10-G ⑦)
  useEffect(() => {
    if (!isDayEnd(time.minute)) return;
    const key = `${time.year}-${time.season}-${time.day}`;
    if (settledKeyRef.current === key) return;
    settledKeyRef.current = key;
    setDock('settle');
    audio.playSfx('notify');
    void backup.backupNow('settle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time.minute, time.year, time.season, time.day]);

  // 하루 정산 → 다음 날 시작: 날짜 +1(28일마다 계절 순환) · 06:00 · 일일 카운터·오늘 손님 리셋 · 시계 재개
  // Phase 8 — 하루가 바뀌면 식자재 시세 갱신 · 프리미엄/특산 신선도 -1(0 이면 폐기) · 평판 재계산
  const handleNextDay = useCallback(() => {
    const next = startNextDayWorld(state);
    update(() => next);
    audio.playSfx('notify');
    setDock(null);
    const discarded = next.opsLog.find(
      (entry) =>
        entry.kind === 'freshDiscard' &&
        entry.at.year === next.time.year &&
        entry.at.season === next.time.season &&
        entry.at.day === next.time.day,
    );
    if (discarded) {
      const target = next.buildings.find((b) => b.id === discarded.shopId);
      const item = shopStockItem(target?.kind, discarded.grade);
      showToast(
        t('{grade} {qty}칸이 신선도 만료로 폐기됐어요', {
          grade: t(item.name),
          qty: discarded.qty,
        }),
      );
    } else {
      showToast(t('새 날 시작 · 식자재 시세가 바뀌었어요'));
    }
  }, [state, update, showToast, t]);

  // 새 게임(초기화) — 저장을 지우고 초기 상태로 되돌린다
  const handleReset = useCallback(() => {
    reset();
    audio.playSfx('notify');
    setDock(null);
    showToast(t('새 게임을 시작했어요'));
  }, [reset, showToast, t]);

  const lighting = time.lighting;
  // Phase 6 — 가게 안에 손님이 있으면 창문을 밝히고 김을 낸다
  const cafeBusy = state.sim.guests.some((guest) => guest.phase === 'inside');
  // Phase 10 — 19종 가게 창문 불빛 · 펜션 숙박 팀 · 비시즌 휴업 · 청소 로봇 · 군도 · 교통 단계
  const busyShopIds = useMemo(() => {
    const ids = new Set<string>();
    for (const guest of state.sim.guests) {
      if ((guest.phase === 'inside' || guest.phase === 'react' || guest.phase === 'stay') && guest.shopId) ids.add(guest.shopId);
    }
    return [...ids];
  }, [state.sim.guests]);
  const stayCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const guest of state.sim.guests) {
      if (guest.phase === 'stay' && guest.shopId) out[guest.shopId] = (out[guest.shopId] ?? 0) + 1;
    }
    return out;
  }, [state.sim.guests]);
  const offSeasonIds = useMemo(() => offSeasonShopIds(state), [state]);
  const transportStage = transportInfo(state).stage;
  const robotPos =
    state.automation.robot.owned && state.automation.robot.enabled
      ? { x: state.automation.robot.x, y: state.automation.robot.y }
      : null;
  // 10분 단위로 뚝딱뚝딱 표시 (06:00, 06:10, … 01:50, 02:00)
  const clockLabel = formatClock(displayMinute(time.minute));

  // Phase 9 — 날씨 · 계절 구간 · 축제 · 러시/급감 · 축제
  const weather = state.weather.today;
  const festivalStatus = festivalStatusFor(time);
  const todayAbs = absoluteDay(time);
  // Phase 13 — 매력도 · 홍보 중인 가게
  const appealValue = Math.round(state.appeal * 10) / 10;
  const promotedIds = useMemo(() => promotedShopIds(state, todayAbs), [state, todayAbs]);
  const promotedLabel = t('홍보 중');

  const dockIcons = [
    { kind: 'build' as const, label: t('건설'), icon: <BuildIcon />, cls: 'is-build' },
    { kind: 'gather' as const, label: t('채취'), icon: <GatherIcon />, cls: 'is-gather' },
    { kind: 'preview' as const, label: t('설정'), icon: <SettingsIcon />, cls: 'is-settings' },
  ];

  return (
    <section
      className="isl isl-game"
      aria-label={t('봉봉 아일랜드')}
      data-audio-enabled={sound.enabled ? '1' : '0'}
      data-audio-bgm={sound.bgm ? '1' : '0'}
      data-audio-sfx={sound.sfx ? '1' : '0'}
      data-audio-ambient={sound.ambient ? '1' : '0'}
      data-backup-status={backup.ui.status}
      data-backup-requires-confirm={backup.ui.requiresConfirm ? '1' : '0'}
    >
      {/* 섬 캔버스 — 항상 전체 화면, 어떤 조작을 해도 가려지지 않는다 */}
      <div className="isl-canvas">
        <IslandCanvas
          lighting={lighting}
          signLabel={t('테이크아웃 카페')}
          ariaLabel={t('봉봉 아일랜드 섬 지도')}
          onShopTap={openShopDock}
          minute={time.minute}
          speed={1}
          paused={time.paused}
          simGuests={state.sim.guests}
          simBoats={state.sim.boats}
          simFx={state.sim.fx}
          cafeBusy={cafeBusy}
          island={state.island}
          buildings={state.buildings}
          nodes={state.nodes}
          trash={state.trash}
          soldOutIds={soldOutShopIds(state)}
          soldOutLabel={t('품절')}
          onTrashTap={handleTrashTap}
          rasterDay={absoluteDay(time)}
          labels={labels}
          editMode={editMode}
          tool={tool}
          selectedId={selectedId}
          buildFx={buildFx}
          checkPlace={checkPlace}
          onTileTap={handleTileTap}
          onBuildingTap={handleBuildingTap}
          onNodeTap={handleNodeTap}
          onWorkerTap={handleWorkerTap}
          selectedWorkerId={dock === null && !tool && !gatherTarget ? selectedWorkerId : null}
          gatherTargetResource={gatherTarget?.resource ?? null}
          onWorkerAssign={handleBubbleAssign}
          onBackgroundTap={handleBackgroundTap}
          weather={weather}
          season={time.season}
          festival={festivalStatus.active || festivalPreview}
          touchEvents={state.touch.events}
          onTouchTap={handleTouchTap}
          reducedMotion={state.settings.reducedMotion}
          busyShopIds={busyShopIds}
          stayCounts={stayCounts}
          offSeasonIds={offSeasonIds}
          offSeasonLabel={t('시즌 휴업 · 준비 중')}
          robot={robotPos}
          archipelago={state.archipelago}
          transportStage={transportStage}
          highlightTiles={tool?.type === 'land' ? buyableLandTiles(state) : tool?.type === 'landDelete' ? deletableLandTiles(state) : undefined}
          highlightKind={tool?.type === 'landDelete' ? 'delete' : 'buy'}
          canDemolish={canDemolishSelected && dock === null && !tool}
          demolishConfirm={confirmDemolish}
          demolishLabel={t('정말 철거할까요?')}
          onDemolishTap={handleDemolishIcon}
          workers={state.gather.workers}
          selectedNodeId={dock === 'node' ? nodeId : null}
          promotedIds={promotedIds}
          promotedLabel={promotedLabel}
          fxLabel={t}
          onWarehouseTap={handleWarehouseTap}
          onMarketingTap={handleMarketingTap}
        />
        {festivalTitleKey ? (
          <FestivalTitle emoji={festivalStatus.def.emoji} name={t(festivalStatus.def.name)} />
        ) : null}
      </div>

      {/* 상단 상태바 — 화면 폭 꽉 채운 한 줄, 아이콘+숫자만 */}
      <header className="isl-hud">
        <div className="isl-hud-bar" role="status">
          <span className="isl-hud-seg is-res" aria-label={`${t('코인')} ${formatNumber(resources.coin)}G`} title={t('코인')}>
            <CoinIcon /><b>{compactNumber(resources.coin)}</b>
          </span>
          <span className="isl-hud-seg is-res" aria-label={`${t('목재')} ${formatNumber(resources.wood)}`} title={t('목재')}>
            <WoodIcon /><b>{compactNumber(resources.wood)}</b>
          </span>
          <span className="isl-hud-seg is-res" aria-label={`${t('돌')} ${formatNumber(resources.stone)}`} title={t('돌')}>
            <StoneIcon /><b>{compactNumber(resources.stone)}</b>
          </span>
          <span className="isl-hud-seg is-res" aria-label={`${t('강철')} ${formatNumber(resources.steel)}`} title={t('강철')}>
            <SteelIcon /><b>{compactNumber(resources.steel)}</b>
          </span>
          <span className="isl-hud-seg is-res" aria-label={`${t('유리')} ${formatNumber(resources.glass)}`} title={t('유리')}>
            <GlassIcon /><b>{compactNumber(resources.glass)}</b>
          </span>
          <span className="isl-hud-seg is-res" aria-label={`${t('온기')} ${formatNumber(resources.warmth)}`} title={t('온기')}>
            <WarmIcon /><b>{compactNumber(resources.warmth)}</b>
          </span>
          {/* 자원 6종(1줄) / 시간·방문객·매력도(2줄) — 좁은 화면에서 의도한 두 줄로 접힌다 */}
          <span className="isl-hud-break" aria-hidden="true" />
          <span className={time.paused ? 'isl-hud-seg isl-clock is-paused' : 'isl-hud-seg isl-clock'}>
            <b>{clockLabel}</b>
          </span>
          <span className="isl-hud-seg" aria-label={`${t('방문객')} ${state.sim.guests.length}${t('명')}`} title={t('방문객')}>
            <span aria-hidden="true">👥</span><b>{state.sim.guests.length}</b>
          </span>
          {/* Phase 13 — 섬 매력도 ✨ (관광객 10점 만족도 ≥6 → ↑ · <6 → ↓) */}
          <span
            className="isl-hud-seg isl-hud-appeal"
            aria-label={`${t('매력도')} ${appealValue}`}
            title={`${t('매력도')} ${appealValue} · ${t('관광객 만족도 6점 이상이면 매력도가 올라가요')}`}
            data-appeal={appealValue}
          >
            <span aria-hidden="true">✨</span><b>{appealValue}</b>
          </span>
        </div>
      </header>

      {toast ? <IslandToast key={toast.id} text={toast.text} /> : null}

      {/* 하단 도킹 메뉴 — 상시 고정, 아이콘 탭하면 도크 안에서 패널 전환 */}
      <div className="isl-dock">
        {ending ? (
          <EndingScreen
            state={state}
            preview={ending === 'preview'}
            onClose={() => setEnding(null)}
            onToast={showToast}
            onNewGamePlus={handleNewGamePlus}
            onSpendStar={handleSpendStar}
          />
        ) : null}

        {gatherTarget ? (
          <div className="isl-tool-banner" role="status" data-tool="gather-target">
            <span>{RESOURCE_INFO[gatherTarget.resource].emoji} {t('지도에서 캘 {name}을(를) 눌러 주세요', { name: t(RESOURCE_INFO[gatherTarget.resource].name) })}</span>
            <button type="button" className="isl-tool-cancel" onClick={() => setGatherTarget(null)}>
              {t('취소')}
            </button>
          </div>
        ) : tool ? (
          <div className="isl-tool-banner" role="status" data-tool={tool.type}>
            <span>
              {tool.type === 'land'
                ? t('땅 사기 · 한 칸 {cost}G · 초록 칸을 탭하면 바로 사요', { cost: formatNumber(landTilePrice(state)) })
                : tool.type === 'landDelete'
                ? t('땅 지우기 · 빨간 칸을 탭하면 바로 지워요 · 환급 +{n}G', { n: formatNumber(landTileRefund(state)) })
                : t('건설 모드 · {item} · 놓을 자리를 탭하세요', { item: t(specFor(tool.kind as BuildingKind)?.name ?? tool.kind) })}
            </span>
            <button type="button" className="isl-tool-cancel" onClick={cancelTool}>
              {tool.type === 'land' || tool.type === 'landDelete' ? t('완료') : t('취소')}
            </button>
          </div>
        ) : editMode && !selectedBuilding ? (
          <div className="isl-tool-banner is-edit" role="status">
            <span>{t('제거 모드 · 제거할 돌길·소품을 탭하세요')}</span>
            <button type="button" className="isl-tool-cancel" onClick={exitEdit}>
              {t('완료')}
            </button>
          </div>
        ) : null}

        {!dock && !tool && selectedBuilding && !isShopKind(selectedBuilding.kind) && selectedBuilding.kind !== 'warehouse' && selectedBuilding.kind !== 'marketing-office' ? (
          <BuildingSheet
            building={selectedBuilding}
            onClose={() => { setSelectedId(null); setConfirmDemolish(false); }}
            demolish={demolishProps}
          />
        ) : null}
        {dock === 'build' ? (
          <BuildSheet
            state={state}
            onClose={closeDock}
            onToast={showToast}
            onPickBuild={pickBuild}
            onBuyMaterial={handleBuyMaterial}
            onEditMode={startEditMode}
            onStartLand={startLandMode}
            onStartLandDelete={startLandDeleteMode}
          />
        ) : null}
        {dock === 'gather' ? (
          <GatherSheet
            state={state}
            onClose={closeDock}
            onToast={showToast}
            onSell={handleSell}
            onConvertIngredient={handleConvertIngredient}
            onConvertMaterial={handleConvertMaterial}
            onUpgrade={handleUpgradeGather}
            onHireWorker={handleHireWorker}
            onSetFocus={handleSetFocus}
            onSelectNode={handleSelectNode}
            onUnassign={handleUnassign}
            initialWorkerId={selectedWorkerId}
            demolish={selectedBuilding?.kind === 'warehouse' ? demolishProps : undefined}
            onSetJob={(id, job) => {
              const res = setWorkerJob(state, id, job);
              if (res.ok) {
                update(() => res.state);
                showToast(t('직업 전향 완료'));
              }
            }}
          />
        ) : null}
        {dock === 'node' && nodeId ? (
          <NodeSheet
            state={state}
            nodeId={nodeId}
            onClose={closeDock}
            onToast={showToast}
            onAssign={handleAssignNode}
            onRemove={handleRemoveNode}
            onTransfer={handleTransferNode}
            onHireAtNode={handleHireAtNode}
            onOpenGather={handleOpenGather}
          />
        ) : null}
        {dock === 'marketing-office' ? (
          <MarketingOfficeSheet
            state={state}
            onClose={closeDock}
            onToast={showToast}
            onStart={handleStartCampaign}
            onPromoteShop={handlePromoteShop}
            demolish={selectedBuilding?.kind === 'marketing-office' ? demolishProps : undefined}
          />
        ) : null}
        {dock === 'shop' ? (
          <ShopSheet
            state={state}
            onClose={() => {
              closeDock();
              setSelectedId(null);
            }}
            onToast={showToast}
            shopId={shopId}
            onHire={handleHire}
            onSkillUp={handleSkillUp}
            onBuyIngredient={handleBuyIngredient}
            onRecovery={handleRecovery}
            onBuyRobot={handleBuyRobot}
            onToggleRobot={handleToggleRobot}
            onBuyAutoOrder={handleBuyAutoOrder}
            onToggleAutoOrder={handleToggleAutoOrder}
            demolish={demolishProps}
          />
        ) : null}
        {dock === 'settle' ? (
          <SettleSheet
            state={state}
            isDayEnd={isDayEnd(time.minute)}
            onClose={closeDock}
            onNextDay={handleNextDay}
          />
        ) : null}
        {dock === 'preview' ? (
          <PreviewSheet
            onClose={closeDock}
            onPick={pickPreview}
            onReset={handleReset}
            sound={sound}
            onChangeSound={changeSound}
            backup={backup.ui}
            onBackupNow={handleBackupNow}
            onRestoreRemote={handleRestoreRemote}
            onConflictChoice={handleConflictChoice}
            onBackToMenu={onBackToMenu}
          />
        ) : null}

        <nav className="isl-actions" aria-label={t('봉봉 아일랜드 메뉴')}>
          {dockIcons.map((item) => (
            <button
              key={item.kind}
              className={dock === item.kind || (item.kind === 'build' && !!tool) ? 'isl-action is-on' : 'isl-action'}
              type="button"
              aria-pressed={dock === item.kind}
              onClick={() => toggleDock(item.kind)}
            >
              <span className={`isl-act-ico ${item.cls}`} aria-hidden="true">
                {item.icon}
              </span>
              <span className="isl-act-label">{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="3.2" fill="currentColor" fillOpacity=".14" />
      <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
    </svg>
  );
}

/* ---------- 자원 아이콘 (20×20, 색은 각자 고정) ---------- */

function CoinIcon() {
  return (
    <svg className="isl-ico is-coin" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="8.4" fill="#ffc53d" stroke="#e09a13" strokeWidth="1.3" />
      <circle cx="10" cy="10" r="5.5" fill="none" stroke="#e7a81e" strokeWidth="1.1" />
      <path
        d="M10 6.9v6.2M8.1 8.4h3.3a1.35 1.35 0 0 1 0 2.7H8.1"
        fill="none"
        stroke="#fff7dd"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WoodIcon() {
  return (
    <svg className="isl-ico is-wood" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect x="2.8" y="6.6" width="11.6" height="6.8" rx="3.2" fill="#b67943" stroke="#8f5a2c" strokeWidth="1.1" />
      <path d="M6 8.4h4.6M6 11.6h3.2" stroke="#8f5a2c" strokeWidth="0.9" strokeLinecap="round" />
      <ellipse cx="14.6" cy="10" rx="2.5" ry="3.4" fill="#ecc18c" stroke="#8f5a2c" strokeWidth="1.1" />
      <ellipse cx="14.6" cy="10" rx="1.1" ry="1.6" fill="none" stroke="#c28e55" strokeWidth="0.9" />
    </svg>
  );
}

function StoneIcon() {
  return (
    <svg className="isl-ico is-stone" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M3 14.5 5.5 7 11 4l5.5 3.5L17 14.5 12 16.5H6.5Z" fill="#9aa7b4" stroke="#6e7d8c" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M5.5 7 10 10l6.5-2.5M10 10v6.5" fill="none" stroke="#c3cedb" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

function SteelIcon() {
  return (
    <svg className="isl-ico is-steel" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4 13.5 7 8h6l3 5.5Z" fill="#7d8ea3" stroke="#54687e" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M4 13.5h12l-1.6 3H5.6Z" fill="#a9bccd" stroke="#54687e" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M7 8l1.6 5.5M13 8l-1.6 5.5" stroke="#d7e3ef" strokeWidth="1" />
    </svg>
  );
}

function GlassIcon() {
  return (
    <svg className="isl-ico is-glass" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect x="4" y="4" width="12" height="12" fill="#bfe6f2" fillOpacity=".75" stroke="#6db3c9" strokeWidth="1.2" />
      <path d="M4 10h12M10 4v12" stroke="#8fc9dc" strokeWidth="1" />
      <path d="M6 14.5 12.5 6" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity=".85" />
    </svg>
  );
}

function WarmIcon() {
  return (
    <svg className="isl-ico is-warm" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M9 2.4c.7 3.9 2.2 5.4 6.1 6.1-3.9.7-5.4 2.2-6.1 6.1-.7-3.9-2.2-5.4-6.1-6.1C6.8 7.8 8.3 6.3 9 2.4Z"
        fill="#ff9a3d"
        stroke="#e9791c"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M15.2 12.4c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5Z"
        fill="#ffc46b"
      />
    </svg>
  );
}

/* ---------- 하단 액션 아이콘 (24×24, 선은 currentColor) ---------- */

function BuildIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 20l7.6-7.6" />
      <path d="M12.6 5.4l3.1-3.1 1.7 1.7-.9 2.7 2.7 2.7 3-1 1.6 1.6-3.3 3.3-7.9-7.9Z" fill="currentColor" fillOpacity=".14" />
    </svg>
  );
}


/** Phase 13 — 채취 탭 아이콘 (곡괭이) */
function GatherIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 19l9.5-9.5" />
      <path d="M9.5 4.5c3.2-.4 6 1 7.9 3.9-2.4-1.4-5-1.7-7.6-1L9.5 4.5Z" fill="currentColor" fillOpacity=".16" />
      <path d="M14.5 9.5c2.9 1.9 4.3 4.7 3.9 7.9l-2.9-2.9c.7-2.6.4-5.2-1-7.6l0 0Z" fill="currentColor" fillOpacity=".16" />
    </svg>
  );
}

