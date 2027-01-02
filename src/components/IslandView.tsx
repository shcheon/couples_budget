import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import IslandCanvas, { type CanvasBuildFxProp, type CanvasGhostUi, type CanvasNodeUi, type CanvasTool, type CanvasOrderFxProp, type CanvasUpgradeFxProp } from './IslandCanvas';
import {
  BuildSheet,
  BuildingSheet,
  CafeShopSheet,
  GatherSheet,
  MarketingOfficeSheet,
  PreviewSheet,
  SettleSheet,
  ShopSheet,
  type PreviewKind,
} from './IslandSheets';
import { EndingScreen, FestivalTitle, IslandToast } from './IslandOverlays';
import { ResourceIcon } from './ResourceIcon';
import { createInitialState } from '../lib/island/initialState';
import { homeLand } from '../lib/island/fog';
import {
  endingStatus,
  nextRoundMeta,
  offSeasonShopIds,
  spendStarOnPerk,
} from '../lib/island/catalog';
import { transportInfo } from '../lib/island/guests';
import {
  buyCafeMachine,
  unlockCafeMenu,
  upgradeCafeCook,
  upgradeCafeResponse,
  upgradeCafeWaiting,
} from '../lib/island/cafe';
import type { CafeMenuId } from '../lib/island/types';
import { getIslandAudio } from '../lib/island/audio';
import { useIslandCloudBackup, type BackupNotice } from '../lib/island/useIslandCloudBackup';
import {
  displayMinute,
  isDayEnd,
  nextGameSpeed,
  withPaused,
  withSpeed,
} from '../lib/island/clock';
import { startNextDayWorld } from '../lib/island/world';
import { formatClock, formatNumber } from '../lib/island/selectors';
import {
  buyableLandTiles,
  canAfford,
  deletableLandTiles,
  isDemolitionProtected,
  landTileRefund,
  tryDeleteLandTile,
  beachPaintableTiles,
  beachEraseTiles,
  tryPaintTerrainTile,
  checkBuildingMove,
  checkPlacement,
  landTilePrice,
  scaledBuildCost,
  tryBuyLandTile,
  tryMoveBuilding,
  specFor,
  tryDemolishBuilding,
  tryPlaceBuilding,
  type PlacementError,
} from '../lib/island/build';
import { absoluteDay } from '../lib/island/layout';
import { SHOPS, SKILLS } from '../lib/island/dummy';
import {
  buyRecovery,
  cleanTrash,
  hireStaff,
  isShopKind,
  skillUpStaff,
} from '../lib/island/shopOps';
import { dockUpgradeLevel, dockVisualTier, islandAppealScore, islandAppealStats, upgradeDock } from '../lib/island/dock';
import { promotedShopIds, promoteShop, startCampaign } from '../lib/island/marketing';
import {
  assignWorkerToClean,
  fireWorker,
  hireWorker,
  moveWorkerToNode,
  moveWorkerToPoint,
  sendWorkerToCampfire,
  nodeRemaining,
  NODE_CAPACITY,
  NODE_KIND_RESOURCE,
  RESOURCE_NODE_KIND,
  RESOURCE_INFO,
  RESOURCE_ORDER,
  upgradeGather,
  upgradeResourceGather,
  workerSpeed,
  gatherMinutesFor,
  type UpgradeKey,
} from '../lib/island/gather';
import { compactResourceNumber } from '../lib/island/format';
import { SEASON_LABEL_KEYS } from '../lib/island/initialState';
import { festivalStatusFor } from '../lib/island/season';
import { tapTouchEvent, TOUCH_LABEL } from '../lib/island/missions';
import { useIslandGame } from '../lib/island/useIslandGame';
import type {
  BuildingKind,
  CampaignId,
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
 * Phase 5 — 게임 시계가 흐른다: 현실 1초 = 게임 10분, 하루 06:00 → 02:00(현실 120초), 02:00 에 닿으면 바로 다음 날로 자동 전환,
 * 표시는 10분 단위. 상단 바의 재생/일시정지 · 1x/2x/4x 배속이 실제로 동작하고 `time.paused` ·
 * `time.speed` 로 저장된다. 앱/메뉴를 벗어나면 자동 일시정지하고 멈춘 시점을 저장한다.
 * 조명은 시각에서 자동으로 정해진다(아침 06:00~08:50 · 낮 09:00~16:50 · 저녁 17:00~19:50 ·
 * 심야 20:00~23:50 · 새벽 00:00~02:00). 우측 위 조명 토글의 첫 버튼은 지금 시간대를 보여 주는
 * 자동 조명이고, 낮/저녁 버튼은 미리보기 오버라이드다 (settings.lightingOverride).
 * 02:00 에 닿으면 시계가 멈추고 실제 그날 데이터로 하루 정산 도크 트레이가 열린다 — `다음 날 시작` 은
 * 날짜를 넘기고 06:00 으로 되돌린 뒤 시계를 다시 재생한다.
 * 손님·매출·구매·고용·건설은 Phase 6 이후다.
 */

/** 2027-01-01 — 자원 노드를 탭하면 잔여 숫자 미니 팝업이 잠깐 떴다가 자동으로 닫히는 시간(ms) */
const NODE_POPUP_MS = 2800;

/** 상단 한 줄용 숫자 축약 — 100,000 이상은 K · 1,000,000 이상은 M (4개 언어 공통, format.ts) */
function compactNumber(value: number, _lang: string): string {
  return compactResourceNumber(value);
}

/**
 * 상단 자원 숫자 카운트업 — 값이 바뀌면 이전 값에서 새 값까지 단계적으로 굴러간다.
 * 증가폭이 클수록 조금 오래(최대 900ms), 작으면 짧게. 움직임 줄이기에서는 즉시 표시.
 */
function useCountUp(value: number): number {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);
  const rafRef = useRef(0);
  useEffect(() => {
    const from = displayRef.current;
    if (from === value) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      displayRef.current = value;
      setDisplay(value);
      return;
    }
    const diff = value - from;
    const duration = Math.min(900, Math.max(280, Math.abs(diff) * 45));
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = p >= 1 ? value : Math.round(from + diff * eased);
      displayRef.current = next;
      setDisplay(next);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value]);
  return display;
}

/** Phase 11 — 섬 화면 하나가 함께 쓰는 Web Audio 합성기 (모듈 로드만으로는 AudioContext 를 만들지 않는다) */
const audio = getIslandAudio();

/** 도크 모드 — 하단 도킹 메뉴 안에서 전환 (Phase 13: 건설·채취·확장 + 가게/마케팅 사무실/정산/미리보기) */
type DockKind = 'build' | 'gather' | 'node' | 'shop' | 'marketing-office' | 'settle' | 'preview' | null;

/** 2027-01-02 — 재고 기능 제거로 품절된 가게가 없다 (맵 품절 팻말 없음 — 참조 고정) */
const NO_SOLDOUT_IDS: string[] = [];

/** Phase 7 — 건설 도구 (배치된 항목은 이동 불가, 철거만) */
type ToolState = CanvasTool | null;

/** 한 줄 토스트가 떠 있는 시간(ms) */
const TOAST_MS = 2400;

export default function IslandView({ onBackToMenu }: { onBackToMenu: () => void }) {
  const { t, lang } = useI18n();
  // Phase 4 — 게임 상태와 localStorage 저장 (초기 상태는 GDD §3-2)
  const { save, state, update, reset, replace } = useIslandGame();
  // 재생/스탑 버튼 없음 — 항상 재생 (02:00 정산 정지만 내부 처리)
  // 사용자가 직접 멈춘 수동 일시정지(manualPaused)는 건드리지 않고, 자동 일시정지로 멈춘 저장만 이어서 재생한다
  useEffect(() => {
    if (state.time.paused && !isDayEnd(state.time.minute) && !state.time.manualPaused) update((c) => withPaused(c, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { time, resources } = state;
  const coinDisplay = useCountUp(resources.coin);
  const woodDisplay = useCountUp(resources.wood);
  const stoneDisplay = useCountUp(resources.stone);
  const steelDisplay = useCountUp(resources.steel);
  // 도크 모드 상태 (화면 상태만) — 아이콘 탭으로 도크 안에서 전환
  const [dock, setDock] = useState<DockKind>(null);
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  // Phase 9 — 실제 계절 축제 배너: 평소엔 D-day 가 늘 뜨고, 닫으면 그 날만 숨긴다
  const dayKey = `${time.year}-${time.season}-${time.day}`;
  /** 날짜 자동 전환("02:00 → 다음 날 06:00") 을 한 번만 토스트로 알리기 위한 기억 */
  const dayKeyRef = useRef<string>(dayKey);
  const [festivalPreview, setFestivalPreview] = useState(false);
  /** 2027-01-02 — 상단 섬 매력도 게이지를 탭하면 3축(휴식·식사·관광) 점수 팝오버 */
  const [appealOpen, setAppealOpen] = useState(false);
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
  /** 2027-01-01 — 건설·이동 모드에서 탭해 고정한 미리보기 위치 (이 자리에 고스트 + ✓확정/✕취소 버튼) */
  const [preview, setPreview] = useState<{ x: number; y: number } | null>(null);
  /** 캔버스가 계산한 고스트 위 버튼 위치 (화면 px) — 화면 밖으로 나가지 않게 캔버스가 클램프해서 준다 */
  const [ghostUi, setGhostUi] = useState<CanvasGhostUi | null>(null);
  /** 2027-01-01 — 탭한 자원 노드 위 잔여량 미니 팝업의 화면 좌표 */
  const [nodeUi, setNodeUi] = useState<CanvasNodeUi | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [buildFx, setBuildFx] = useState<CanvasBuildFxProp | null>(null);
  /** 인력 강화 연출 — 일꾼 머리 위 이모지 말풍선 + 황금 기운 */
  const [upgradeFx, setUpgradeFx] = useState<CanvasUpgradeFxProp | null>(null);
  const [shopId, setShopId] = useState<string>('bld-takeout-cafe');
  /** Phase 14 — 자원 노드 시트를 연 노드 id */
  const [nodeId, setNodeId] = useState<string | null>(null);
  /** v2.1.50 — 맵에서 탭한 일꾼 (채취 패널에서 선택) */
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  /** 자원 지시 직후 일꾼 머리 위 자원 이미지 말풍선 */
  const [orderFx, setOrderFx] = useState<CanvasOrderFxProp | null>(null);
  /** 2027-01-02 — 일꾼 이동 명령(땅 탭) 클릭 마커 (탭한 좌표에 0.7초 퍼졌다 사라짐) */
  const [moveMarker, setMoveMarker] = useState<{ x: number; y: number; born: number } | null>(null);
  /** 2027-01-02 — 자원 탭 일꾼 목록에서 위치로 화면 포커스 요청 */
  const [focusRequest, setFocusRequest] = useState<{ x: number; y: number; seq: number } | null>(null);
  const focusSeqRef = useRef(1);
  const fxIdRef = useRef(1);
  /** 2027-01-03 (v2.1.119) — 부두 외형 변신 연출(연기 펌 + 반짝이 ~1.2초) */
  const [dockEvolve, setDockEvolve] = useState<{ id: number; born: number; tier: number } | null>(null);
  const dockEvolveSeqRef = useRef(1);
  /** 2027-01-03 (v2.1.119) — 맵 위 관광객 탭 → 미니 정보 팝업(보유 현금 · 만족도) */
  const [guestPopup, setGuestPopup] = useState<{ id: number; x: number; y: number } | null>(null);
  const guestPopupTimer = useRef<number | null>(null);
  const handleGuestTap = useCallback((id: number, x: number, y: number) => {
    const px = Math.max(76, Math.min(Math.max(76, window.innerWidth - 76), x));
    const py = Math.max(132, y);
    setGuestPopup({ id, x: px, y: py });
    if (guestPopupTimer.current !== null) window.clearTimeout(guestPopupTimer.current);
    guestPopupTimer.current = window.setTimeout(() => setGuestPopup(null), 5000);
  }, []);
  useEffect(
    () => () => {
      if (guestPopupTimer.current !== null) window.clearTimeout(guestPopupTimer.current);
    },
    [],
  );

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  /** 2027-01-02 사용자 요청 "우측에 배속 아이콘도 추가해줘 테스트좀 하게" — 1× → 2× → 4× → 10× 순환 */
  const handleCycleSpeed = useCallback(() => {
    update((cur) => withSpeed(cur, nextGameSpeed(cur.time.speed)));
  }, [update]);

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

  // 건설·이동 도구가 바뀌거나 끝나면 고정한 미리보기는 지운다
  const toolKey = tool ? `${tool.type}:${tool.kind}:${tool.buildingId ?? ''}` : '';
  useEffect(() => {
    setPreview(null);
    setGhostUi(null);
  }, [toolKey]);

  // 2027-01-01 — 노드 잔여량 미니 팝업은 노드를 탭했을 때만 잠깐(2.8초) 나타나고 자동으로 닫힌다.
  // 팝업이 떠 있는 동안 채취로 숫자가 줄면 그대로 실시간 갱신되고, 다른 곳을 탭해도 즉시 닫힌다.
  useEffect(() => {
    if (dock !== 'node' || !nodeId) return;
    const timer = window.setTimeout(() => {
      setNodeId(null);
      setDock((cur) => (cur === 'node' ? null : cur));
    }, NODE_POPUP_MS);
    return () => window.clearTimeout(timer);
  }, [dock, nodeId, state]);

  // 잔량이 0 이 되어 노드가 사라지면 열려 있던 잔여량 팝업을 즉시 닫는다
  const nodePopupVanished = dock === 'node' && !!nodeId && !state.nodes.some((n) => n.id === nodeId);
  useEffect(() => {
    if (!nodePopupVanished) return;
    setNodeId(null);
    setDock((cur) => (cur === 'node' ? null : cur));
  }, [nodePopupVanished]);

  const handleGhostUi = useCallback((ui: CanvasGhostUi | null) => {
    setGhostUi((prev) => {
      if (!ui) return prev === null ? prev : null;
      if (prev && prev.x === ui.x && prev.y === ui.y && prev.valid === ui.valid) return prev;
      return ui;
    });
  }, []);

  const handleNodeUi = useCallback((ui: CanvasNodeUi | null) => {
    setNodeUi((prev) => {
      if (!ui) return prev === null ? prev : null;
      if (prev && prev.x === ui.x && prev.y === ui.y && prev.nodeId === ui.nodeId) return prev;
      return ui;
    });
  }, []);

  // Esc 로도 닫는다 (엔딩 → 도크 트레이 → 축제 배너 미리보기 순)
  // 초기화 확인 모달이 열려 있으면 Esc 는 모달만 닫는다 (뒤의 설정 트레이는 그대로)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[data-reset-modal]')) return;
      if (ending) setEnding(null);
      else if (tool) { setTool(null); setPreview(null); setSelectedId(null); }
      else if (dock) { setDock(null); setNodeId(null); setSelectedId(null); setSelectedWorkerId(null); setConfirmDemolish(false); }
      else if (festivalPreview) setFestivalPreview(false);
      else { setSelectedId(null); setSelectedWorkerId(null); setConfirmDemolish(false); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [ending, dock, festivalPreview, tool ]);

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

    setConfirmDemolish(false);
  }, []);
  /** 같은 도크 아이콘 다시 탭하면 트레이 접기 */
  const toggleDock = useCallback((kind: Exclude<DockKind, null>) => {
    if (kind !== 'node') setNodeId(null);
    setSelectedId(null);
    setSelectedWorkerId(null);

    setConfirmDemolish(false);
    setDock((cur) => (cur === kind ? null : kind));
  }, []);

  // Phase 7 — 건물 kind → 번역된 간판 이름 (가게 간판 그리기) · Phase 13 보관함·마케팅 사무실
  const labels = useMemo(() => {
    const out: Record<string, string> = { marketingOffice: t('마케팅 사무실'), 'marketing-office': t('마케팅 사무실') };
    for (const shop of SHOPS) out[shop.id] = t(shop.name);
    return out;
  }, [t]);

  const placeErrorText = useCallback(
    (reason: PlacementError) => {
      if (reason === 'overlap') return t('겹치는 칸이 있어요');
      if (reason === 'cost') return t('코인·자재가 부족해요');
      if (reason === 'locked') return t('아직 열리지 않은 가게예요');
      if (reason === 'coast') return t('부두는 남쪽 해안에 하나만, 낚시터는 해안에만 지을 수 있어요');
      if (reason === 'distance') return t('저장고는 자원에서 5칸 이상 떨어진 곳에만 지을 수 있어요');
      if (reason === 'sand') return t('해수욕장은 모래사장 위에만 지을 수 있어요');
      if (reason === 'bounds' || reason === 'water') return t('물 위나 섬 밖에는 놓을 수 없어요');
      return t('여기에는 놓을 수 없어요');
    },
    [t],
  );

  const protectedText = useCallback(
    (kind: BuildingKind) => {
      if (kind === 'bridge' || kind === 'shuttle-stop') return t('군도 구조물은 철거할 수 없어요');
      return t('부두는 철거할 수 없어요');
    },
    [t],
  );

  // 건설 트레이에서 건물·조경 고르기 → 건설 모드 (고스트 미리보기) 들어가기
  const pickBuild = useCallback((kind: BuildingKind) => {
    const spec = specFor(kind);
    if (!spec) return;
    // 자원 부족 카드는 disabled 이지만, 다른 경로로 불려도 절대 배치 모드로 들어가지 않는다
    const cost = scaledBuildCost(state, spec.cost);
    if (!canAfford(state.resources, cost)) {
      showToast(t('코인·자재가 부족해요'));
      return;
    }
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);

    setConfirmDemolish(false);
    setTool({ type: 'place', kind, w: spec.w, h: spec.h });
  }, [state, showToast, t]);

  const startEditMode = useCallback(() => {
    setDock(null);
    setTool(null);
    setSelectedId(null);
    setSelectedWorkerId(null);

    setConfirmDemolish(false);
    setEditMode(true);
  }, []);

  const cancelTool = useCallback(() => {
    setTool(null);
  }, []);

  /** 모닥불 이동 모드 — 건설 모드와 같은 고스트(초록/빨강)로 놓을 자리를 고른다 */
  const startMoveBuilding = useCallback((buildingId: string) => {
    const b = state.buildings.find((it) => it.id === buildingId);
    if (!b) return;
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setConfirmDemolish(false);
    setTool({ type: 'move', kind: b.kind, w: b.w, h: b.h, buildingId: b.id });
  }, [state.buildings]);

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
      if (tool.type === 'beach') return beachPaintableTiles(state).some((tile) => tile.x === x && tile.y === y);
      if (tool.type === 'beachDelete') return beachEraseTiles(state).some((tile) => tile.x === x && tile.y === y);
      if (tool.type === 'move' && tool.buildingId) return checkBuildingMove(state, tool.buildingId, x, y) === null;
      return checkPlacement(state, tool.kind as BuildingKind, x, y, tool.rotated === true) === null;
    },
    [state, tool],
  );

  /** 지금 도구로 이 타일에 놓을 수 없는 이유 — 놓을 수 있으면 null */
  const placeReason = useCallback(
    (x: number, y: number): PlacementError | null => {
      if (!tool) return null;
      if (tool.type === 'move' && tool.buildingId) {
        const res = checkBuildingMove(state, tool.buildingId, x, y);
        return res === 'missing' ? null : res;
      }
      if (tool.type === 'place') return checkPlacement(state, tool.kind as BuildingKind, x, y, tool.rotated === true);
      return null;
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
      if (tool.type === 'beach') {
        // 2027-01-03 (v2.1.119) — 모래사장 만들기: 톡 누른 잔디 칸을 따뜻한 금빛 모래사장으로 칠한다
        const res = tryPaintTerrainTile(state, x, y, 'sand');
        if (res.ok) {
          update(() => res.state);
          audio.playSfx('place');
          showToast(t('모래사장을 만들었어요'));
        }
        return;
      }
      if (tool.type === 'beachDelete') {
        const res = tryPaintTerrainTile(state, x, y, 'grass');
        if (res.ok) {
          update(() => res.state);
          audio.playSfx('demolish');
          showToast(t('모래사장을 지웠어요'));
        }
        return;
      }
      // 2027-01-01 — 건설·이동 모드: 탭하면 바로 짓지 않고 그 자리에 고스트를 고정한다.
      // 고스트 위에 뜨는 작은 [✓ 확정] [✕ 취소] 버튼으로 확정한다 (다른 빈 타일을 탭하면 미리보기가 옮겨감)
      if (tool.type === 'place' || (tool.type === 'move' && tool.buildingId)) {
        setPreview((cur) => (cur && cur.x === x && cur.y === y ? cur : { x, y }));
        const reason = placeReason(x, y);
        if (reason) showToast(placeErrorText(reason));
        return;
      }
    },
    [state, tool, update, showToast, t, placeErrorText, placeReason],
  );

  /** 미리보기 자리로 실제 건설·이동 확정 — 자원 차감·연출·토스트 */
  const confirmPlacement = useCallback(() => {
    if (!tool || !preview) return;
    if (tool.type === 'place') {
      const res = tryPlaceBuilding(state, tool.kind as BuildingKind, preview.x, preview.y, tool.rotated === true);
      if (res.ok && res.building) {
        const b = res.building;
        update(() => res.state);
        audio.playSfx('place');
        setBuildFx({ id: fxIdRef.current++, buildingId: b.id, x: b.x, y: b.y, w: b.w, h: b.h });
        setTool(null);
        setPreview(null);
        setSelectedId(null);
        showToast(t('배치 완료 · {name}', { name: t(specFor(b.kind)?.name ?? b.name) }));
      } else if (res.reason) {
        showToast(placeErrorText(res.reason));
      }
      return;
    }
    if (tool.type === 'move' && tool.buildingId) {
      const res = tryMoveBuilding(state, tool.buildingId, preview.x, preview.y);
      if (res.ok && res.building) {
        const b = res.building;
        update(() => res.state);
        audio.playSfx('place');
        setBuildFx({ id: fxIdRef.current++, buildingId: b.id, x: b.x, y: b.y, w: b.w, h: b.h });
        setTool(null);
        setPreview(null);
        setSelectedId(null);
        showToast(t(b.kind === 'campfire' ? '모닥불을 옮겼어요' : '건물을 옮겼어요'));
      } else if (res.reason && res.reason !== 'missing') {
        showToast(placeErrorText(res.reason));
      }
    }
  }, [state, tool, preview, update, showToast, t, placeErrorText]);

  /** 고스트 미리보기 취소 — 아무것도 바뀌지 않은 원래 상태로 돌아간다 */
  const cancelPlacement = useCallback(() => {
    setTool(null);
    setPreview(null);
    setSelectedId(null);
  }, []);

  /** 2027-01-03 (v2.1.120) — 해수욕장 가로(4×2) ↔ 세로(2×4) 회전 (배치 고스트의 ⇄ 버튼) */
  const rotatePlacement = useCallback(() => {
    setTool((cur) => {
      if (!cur || cur.type !== 'place' || cur.kind !== 'beach-resort') return cur;
      const rotated = !cur.rotated;
      return { ...cur, rotated, w: rotated ? cur.h : cur.w, h: rotated ? cur.w : cur.h };
    });
  }, []);

  const handleBuildingTap = useCallback((id: string) => {
    setTool(null);
    setConfirmDemolish(false);
    setDock(null);
    setSelectedWorkerId(null);

    setSelectedId(id);
  }, []);

  const handleBackgroundTap = useCallback(() => {
    setSelectedId(null);
    setSelectedWorkerId(null);
    setGuestPopup(null);

    setConfirmDemolish(false);
    setNodeId(null);
    setAppealOpen(false);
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

    setSelectedWorkerId((cur) => (cur === id ? null : id));
  }, []);

  /**
   * 맵의 자원 노드를 탭하면 그 노드의 **잔여 자원 숫자만** 보여 주는 미니 팝업을 띄운다 (2027-01-01).
   * 일꾼 배치는 지도에서 일꾼을 탭해 머리 위 말풍선으로, 빼기는 자원 탭의 일꾼 목록에서 한다.
   */
  const handleNodeTap = useCallback((id: string) => {
    // 전장의 안개 속 노드는 탭해도 열리지 않는다 — 땅으로 이어져야 보인다
    const node = state.nodes.find((n) => n.id === id);
    if (node && !homeLand(state).isHome(node.x, node.y)) return;
    setTool(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setConfirmDemolish(false);
    // 같은 노드를 다시 탭하면 미니 팝업을 닫는다
    if (dock === 'node' && nodeId === id) {
      setDock(null);
      setNodeId(null);
      return;
    }
    setNodeId(id);
    setDock('node');
  }, [dock, nodeId]);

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
      showToast(t('철거 완료 · 환급 +{n}G', { n: formatNumber(res.refund?.coin ?? 0) }));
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

  // v2.1.66 — 누를 수 있는 건물은 무조건 철거된다. 군도 다리·셔틀 정류장만 보호 (버튼 자체를 보여 주지 않는다)
  const canDemolishSelected = !!selectedBuilding && !isDemolitionProtected(state, selectedBuilding);

  /** 건물 패널 우측 상단 철거 버튼 — 보호 건물은 버튼이 없고, 그 외는 두 번 눌러 철거 */
  const handlePanelDemolish = useCallback(() => {
    if (!selectedBuilding) return;
    if (!canDemolishSelected) return;
    handleDemolishIcon();
  }, [selectedBuilding, canDemolishSelected, handleDemolishIcon]);
  const demolishProps = { canDemolish: canDemolishSelected, confirm: confirmDemolish, onDemolish: handlePanelDemolish };
  // 철거 확인 상태는 3.5초 지나면 자동으로 풀린다 (한참 뒤 실수로 두 번째 탭 방지)
  useEffect(() => {
    if (!confirmDemolish) return;
    const timer = window.setTimeout(() => setConfirmDemolish(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDemolish]);

  const startLandMode = useCallback(() => {
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);

    setConfirmDemolish(false);
    setTool({ type: 'land', kind: 'land', w: 1, h: 1 });
  }, []);

  const startLandDeleteMode = useCallback(() => {
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);

    setConfirmDemolish(false);
    setTool({ type: 'landDelete', kind: 'landDelete', w: 1, h: 1 });
  }, []);

  /** 2027-01-03 (v2.1.119) — 지형 카테고리: 모래사장 만들기 / 모래사장 지우기 */
  const startBeachMode = useCallback(() => {
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setConfirmDemolish(false);
    setTool({ type: 'beach', kind: 'beach', w: 1, h: 1 });
  }, []);

  const startBeachDeleteMode = useCallback(() => {
    setDock(null);
    setEditMode(false);
    setSelectedId(null);
    setSelectedWorkerId(null);
    setConfirmDemolish(false);
    setTool({ type: 'beachDelete', kind: 'beachDelete', w: 1, h: 1 });
  }, []);

  const openShopDock = useCallback(
    (id: string) => {
      setTool(null);
      setEditMode(false);
      setConfirmDemolish(false);
      setSelectedWorkerId(null);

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

  /* ---------- 2027-01-02 — 테이크아웃 카페 개편 핸들러 ---------- */
  const handleCafeCook = useCallback(
    (targetShopId: string) => {
      const res = upgradeCafeCook(state, targetShopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('요리 숙련도 강화 · Lv.{lv}', { lv: res.level ?? 1 }));
      } else if (res.reason === 'no-staff') {
        showToast(t('직원을 먼저 고용해 주세요'));
      } else if (res.reason === 'max') {
        showToast(t('최고'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleCafeResponse = useCallback(
    (targetShopId: string) => {
      const res = upgradeCafeResponse(state, targetShopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('고객 응대 강화 · Lv.{lv}', { lv: res.level ?? 1 }));
      } else if (res.reason === 'no-staff') {
        showToast(t('직원을 먼저 고용해 주세요'));
      } else if (res.reason === 'max') {
        showToast(t('최고'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  /** 2027-01-02 (v2.1.118) — 웨이팅 강화: 대기 정원 Lv.1~20 (최대 20명) */
  const handleCafeWaiting = useCallback(
    (targetShopId: string) => {
      const res = upgradeCafeWaiting(state, targetShopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('웨이팅 강화 · Lv.{lv} ({n}명)', { lv: res.level ?? 1, n: res.level ?? 1 }));
      } else if (res.reason === 'no-staff') {
        showToast(t('직원을 먼저 고용해 주세요'));
      } else if (res.reason === 'max') {
        showToast(t('최고'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleCafeMachine = useCallback(
    (targetShopId: string) => {
      const res = buyCafeMachine(state, targetShopId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        showToast(t('커피머신 추가 · {n}대', { n: res.level ?? 1 }));
      } else if (res.reason === 'max') {
        showToast(t('커피머신 가득 참'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  const handleUnlockMenu = useCallback(
    (targetShopId: string, menu: CafeMenuId) => {
      const res = unlockCafeMenu(state, targetShopId, menu);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('coin');
        showToast(t('메뉴 해금 완료'));
      } else if (res.reason === 'already') {
        showToast(t('이미 해금된 메뉴예요'));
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
        // 2027-01-02 — 쓰레기 청소 말풍선(토스트)은 띄우지 않는다 (조용히 치워지고 +2G 만 반영)
      }
    },
    [state, update],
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

  const handleUpgradeGather = useCallback(
    (which: UpgradeKey) => {
      const res = upgradeGather(state, which);
      if (res.ok) {
        update(() => res.state);
        // 인력 강화(채취량·인부 속도)면 일꾼 전원에게 황금 기운 연출
        const icon = which === 'carry' ? '🎒' : which === 'workerSpeed' ? '🏃' : null;
        if (icon) setUpgradeFx({ id: fxIdRef.current++, icon });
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

  /** 자원 6종별 채취 강화 — 그 자원만 한 단계 오른다 (10 → 8 → 6 → 4 → 2.5초) */
  const handleUpgradeResource = useCallback(
    (kind: ResourceKind6) => {
      const res = upgradeResourceGather(state, kind);
      if (res.ok) {
        update(() => res.state);
        setUpgradeFx({ id: fxIdRef.current++, icon: kind });
        audio.playSfx('levelup');
        showToast(t('{name} 채취 강화 · Lv.{lv}', { name: t(RESOURCE_INFO[kind].name), lv: res.level ?? 2 }));
      } else if (res.reason === 'max') {
        showToast(t('최고 레벨이에요'));
      } else {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  /** 모닥불 시트의 [👷 인력 고용 · 10G] — 선택한 모닥불 옆에서 새 일꾼이 나온다 */
  const handleHireWorker = useCallback((campfireId?: string) => {
    const res = hireWorker(state, null, campfireId ?? null);
    if (res.ok) {
      update(() => res.state);
      audio.playSfx('coin');
      showToast(t('인력 고용 완료 · {cost}G', { cost: formatNumber(res.cost ?? 0) }));
    } else if (res.reason === 'max') {
      showToast(t('일꾼 가득 찼어요'));
    } else {
      showToast(t('코인이 부족해요'));
    }
  }, [state, update, showToast, t]);

  /** 2027-01-02 — 나무 부두 업그레이드 (Lv.1~100 · 외형 단계 20/40/60/80/100 마다 변신 연출) */
  const handleUpgradeDock = useCallback(
    (dockId: string) => {
      const res = upgradeDock(state, dockId);
      if (res.ok) {
        update(() => res.state);
        audio.playSfx('levelup');
        showToast(t('부두 업그레이드 완료 · Lv.{lv}', { lv: res.level ?? 2 }));
        // 2027-01-03 (v2.1.119) — 외형 단계(20·40·60·80·100)를 넘을 때 연기 펌 + 반짝이 연출
        const prevTier = dockVisualTier(dockUpgradeLevel(state));
        const nextTier = dockVisualTier(res.level ?? prevTier);
        if (nextTier > prevTier) {
          setDockEvolve({ id: dockEvolveSeqRef.current++, born: performance.now(), tier: nextTier });
        }
      } else if (res.reason === 'max') {
        showToast(t('최고'));
      } else if (res.reason === 'coin') {
        showToast(t('코인이 부족해요'));
      }
    },
    [state, update, showToast, t],
  );

  /** 자원 탭 일꾼 목록 — 누른 일꾼 위치로 화면을 옮기고 그 일꾼을 선택한다 */
  const handleFocusWorker = useCallback((workerId: string) => {
    const w = state.gather.workers.find((it) => it.id === workerId);
    if (!w) return;
    setFocusRequest({ x: w.gx, y: w.gy, seq: focusSeqRef.current++ });
    setDock(null);
    setSelectedWorkerId(workerId);
  }, [state]);

  const handleFireWorker = useCallback(
    (workerId: string) => {
      const res = fireWorker(state, workerId);
      if (!res.ok) return;
      update(() => res.state);
      if (selectedWorkerId === workerId) setSelectedWorkerId(null);
      showToast(t('해고했어요'));
    },
    [state, update, showToast, t, selectedWorkerId],
  );

  /** 머리 위 말풍선 자원 버튼 — 안내 텍스트 없이 가장 가까운 대상으로 바로 보내고, 머리 위에 자원 이미지만 잠깐 띄운다 */
  const handleBubbleAssign = useCallback(
    (workerId: string, kind: string) => {
      // 2027-01-03 (v2.1.119) — 머리 위 말풍선 🧹 청소 업무: 섬을 순찰하며 근처 쓰레기를 치운다
      if (kind === 'clean') {
        setDock(null);
        const res = assignWorkerToClean(state, workerId);
        if (!res.ok) return;
        update(() => res.state);
        audio.playSfx('gather');
        setSelectedWorkerId(null);
        setOrderFx({ id: fxIdRef.current++, workerId, icon: '🧹' });
        return;
      }
      const resource = kind as ResourceKind6;
      setDock(null);
      const worker = state.gather.workers.find((w) => w.id === workerId);
      // 전장의 안개 — 본섬과 땅으로 이어진 대상만 고른다 (안개 섬 자원은 이어져야 채취 가능)
      const home = homeLand(state);
      const targets =
        resource === 'veggie' || resource === 'fish'
          ? state.buildings
              .filter((b) => b.kind === (resource === 'veggie' ? 'vegetable-garden' : 'fishing-spot') && home.isHome(b.x, b.y))
              .map((b) => ({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 }))
          : state.nodes
              .filter((n) => n.kind === RESOURCE_NODE_KIND[resource] && nodeRemaining(n) > 0 && home.isHome(n.x, n.y))
              .map((n) => ({ id: n.id, x: n.x + 0.5, y: n.y + 0.5 }));
      if (!worker || targets.length === 0) {
        if (resource === 'veggie') showToast(t('먼저 자원 탭에서 텃밭을 지어 주세요'));
        else if (resource === 'fish') showToast(t('먼저 자원 탭에서 낚시터를 지어 주세요'));
        else showToast(t('캘 대상이 없어요'));
        return;
      }
      // 스타크래프트식 — 이미 다른 일꾼이 채취 중인 노드에도 배정할 수 있다.
      // 도착하면 빈 같은 종류 노드로 자동 분산되고, 없으면 노드 옆에서 순서를 기다린다
      const nearest = targets.reduce((best, cur) =>
        (cur.x - worker.gx) ** 2 + (cur.y - worker.gy) ** 2 < (best.x - worker.gx) ** 2 + (best.y - worker.gy) ** 2 ? cur : best,
      );
      const res = moveWorkerToNode(state, workerId, nearest.id);
      if (!res.ok) {
        if (res.reason === 'unreachable') showToast(t('섬이 이어져야 채취할 수 있어요'));
        return;
      }
      update(() => res.state);
      audio.playSfx('gather');
      setSelectedWorkerId(null);
      setOrderFx({ id: fxIdRef.current++, workerId, icon: resource });
    },
    [state, update, showToast, t],
  );

  /**
   * 2027-01-02 — 일꾼을 선택한 뒤 맵에서 자원 노드(나무·돌·철·금)·텃밭·낚시터를 탭하면
   * 잔여량 팝업 없이 **그 정확한 대상**으로 바로 배정한다 ("일꾼 눌러서 자원 누르면 그 자원을 캐도록 해").
   * 스타크래프트식 다중 일꾼 대기·바통터치(gather.moveWorkerToNode)와 전장의 안개(미연결 대상 차단)는 그대로 따른다.
   * 누른 자리에는 0.72초 퍼지다 사라지는 클릭 마커 링을 띄운다.
   */
  const handleWorkerAssignTarget = useCallback(
    (workerId: string, targetId: string) => {
      const res = moveWorkerToNode(state, workerId, targetId);
      if (!res.ok) {
        if (res.reason === 'unreachable') showToast(t('섬이 이어져야 채취할 수 있어요'));
        else if (res.reason === 'none') showToast(t('캘 대상이 없어요'));
        return;
      }
      update(() => res.state);
      audio.playSfx('gather');
      setSelectedWorkerId(null);
      // 대상 자리 — 노드는 그 타일, 텃밭·낚시터는 건물 한가운데
      const node = state.nodes.find((n) => n.id === targetId);
      const building = node ? undefined : state.buildings.find((b) => b.id === targetId);
      const site = node
        ? { x: node.x, y: node.y }
        : building
          ? { x: building.x + building.w / 2 - 0.5, y: building.y + building.h / 2 - 0.5 }
          : null;
      if (site) setMoveMarker({ x: site.x, y: site.y, born: performance.now() });
      const icon: ResourceKind6 | null = node
        ? NODE_KIND_RESOURCE[node.kind]
        : building
          ? building.kind === 'vegetable-garden'
            ? 'veggie'
            : building.kind === 'fishing-spot'
              ? 'fish'
              : null
          : null;
      if (icon) setOrderFx({ id: fxIdRef.current++, workerId, icon });
      setDock(null);
      setNodeId(null);
    },
    [state, update, showToast, t],
  );

  /** 말풍선 🔥 버튼 — 일꾼을 모닥불로 보낸다 */
  const handleWorkerCampfire = useCallback(
    (workerId: string) => {
      const res = sendWorkerToCampfire(state, workerId);
      if (!res.ok) {
        showToast(t('모닥불이 없어요'));
        return;
      }
      update(() => res.state);
      audio.playSfx('gather');
      setSelectedWorkerId(null);
      setOrderFx({ id: fxIdRef.current++, workerId, icon: '🔥' });
    },
    [state, update, showToast, t],
  );

  /** 일꾼 선택 후 땅바닥 탭 — 그 자리로 이동하고 도착하면 머문다 */
  const handleWorkerMoveTo = useCallback(
    (workerId: string, x: number, y: number) => {
      const res = moveWorkerToPoint(state, workerId, { x, y });
      if (!res.ok) {
        showToast(t('그곳으로는 갈 수 없어요'));
        return;
      }
      update(() => res.state);
      audio.playSfx('gather');
      setSelectedWorkerId(null);
      setMoveMarker({ x, y, born: performance.now() });
    },
    [state, update, showToast, t],
  );

  const handleMarketingTap = useCallback((id: string) => {
    setTool(null);
    setEditMode(false);
    setConfirmDemolish(false);
    setSelectedWorkerId(null);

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
      if (e.wood > 0) parts.push(`${t('목재')} +${e.wood}`);
      if (e.stone > 0) parts.push(`${t('돌')} +${e.stone}`);
      showToast(`${t(TOUCH_LABEL[e.kind])} · ${parts.join(' · ')}`);
    },
    [state, update, showToast, t],
  );

  /* ---------- Phase 10 — 자동화 도우미 · 봉봉 스타 특전 · 뉴게임+ ---------- */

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

  /** 2027-01-02 — 설정 '맵 전체 밝히기' 토글 (표시만 바뀌고 탐색·연결 데이터는 그대로) */
  const changeRevealMap = useCallback(
    (on: boolean) => {
      update((current) => ({
        ...current,
        settings: { ...current.settings, revealMap: on },
      }));
    },
    [update],
  );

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



  // 02:00 에 닿으면 하루 정산을 내부에서 끝내고 **바로 다음 날 06:00 으로 자동 전환**된다 (world.ts)
  // 화면은 막지 않고 짧은 한 줄 토스트로 날짜 전환만 알린다 — 정산 때 한 번 더 Supabase 백업 (GDD §10-G ⑦)
  useEffect(() => {
    if (dayKeyRef.current === dayKey) return;
    dayKeyRef.current = dayKey;
    audio.playSfx('notify');
    void backup.backupNow('settle');
    // 2027-01-03 (v2.1.119) — 사용자 요청 "새날 시작 토스트 메세지 안나와도되": 날짜 전환 토스트 제거
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey]);

  // 하루 정산 → 다음 날 시작: 날짜 +1(28일마다 계절 순환) · 06:00 · 일일 카운터·오늘 손님 리셋 · 시계 재개
  // Phase 8 — 하루가 바뀌면 평판 재계산
  const handleNextDay = useCallback(() => {
    const next = startNextDayWorld(state);
    update(() => next);
    audio.playSfx('notify');
    setDock(null);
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
  // 시간 옆에 계절·날짜 — 봄 1일 / Spring 1 / 春 1日 (02:00→다음 날 06:00 전환도 상태를 바로 따른다)
  const dateLabel = t('{season} {d}일', { season: t(SEASON_LABEL_KEYS[time.season]), d: time.day });

  // Phase 9 — 날씨 · 계절 구간 · 축제 · 러시/급감 · 축제
  const weather = state.weather.today;
  const festivalStatus = festivalStatusFor(time);
  const todayAbs = absoluteDay(time);
  // Phase 13 — 매력도 · 홍보 중인 가게
  // 2027-01-02 — 섬 매력도 = 섬 만족도 3축(휴식·식사·관광, 각 0~100)의 평균 (반올림, 0~100)
  const appealValue = islandAppealScore(state);
  const appealAxesNow = islandAppealStats(state).axes;
  // 2027-01-02 — 상단 상태바의 여객선/항구 시간 칩(⛴ 08:00 · 22:00 · 항해 중)은 표시하지 않는다.
  //   여객선은 그래도 하루 1회(08:00 출항 · 22:00 회항) 그대로 운항한다 (guests.ts · ferry.ts).
  const promotedIds = useMemo(() => promotedShopIds(state, todayAbs), [state, todayAbs]);
  const promotedLabel = t('홍보 중');

  // 자원 6종별 채취 시간(게임 분) — 일꾼 머리 위 게이트 분모는 그 일꾼이 캐는 자원의 강화 레벨을 따른다
  const gatherMinutesByResource = useMemo(() => {
    const out = {} as Record<ResourceKind6, number>;
    for (const kind of RESOURCE_ORDER) out[kind] = gatherMinutesFor(state.gather, kind);
    return out;
  }, [state.gather]);

  const dockIcons = [
    { kind: 'build' as const, label: t('건설'), icon: <BuildIcon />, cls: 'is-build' },
    { kind: 'gather' as const, label: t('자원'), icon: <GatherIcon />, cls: 'is-gather' },
    { kind: 'preview' as const, label: t('설정'), icon: <SettingsIcon />, cls: 'is-settings' },
  ];
  /** 2027-01-01 — 자원 노드를 탭했을 때 뜨는 잔여량 미니 팝업 (잔여 숫자만) */
  const popupNode = dock === 'node' && nodeId ? state.nodes.find((n) => n.id === nodeId) : undefined;
  const popupResource = popupNode ? NODE_KIND_RESOURCE[popupNode.kind] : null;
  /** 2027-01-03 (v2.1.119) — 맵 위 관광객 탭 → 미니 정보 팝업 (보유 현금 + 현재 만족도) */
  const popupGuest = guestPopup ? state.sim.guests.find((g) => g.id === guestPopup.id) : undefined;
  const popupGuestSat = popupGuest && (popupGuest.satCount ?? 0) > 0 ? Math.round((popupGuest.satSum ?? 0) / (popupGuest.satCount ?? 1)) : null;
  /** 2027-01-02 — 하단 탭 바 위에 팝업(트레이)이 열려 있는가 → 탭 바와 팝업을 한 장의 카드로 합친다 */
  const dockPanelOpen =
    !!ending ||
    !!dock ||
    (!dock && !tool && !!selectedBuilding && !isShopKind(selectedBuilding.kind) && selectedBuilding.kind !== 'marketing-office');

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
          speed={time.speed}
          paused={time.paused}
          simGuests={state.sim.guests}
          simBoats={state.sim.boats}
          simFx={state.sim.fx}
          simTourists={state.sim.mainlandTourists}
          simFerry={state.sim.ferry}
          cafeBusy={cafeBusy}
          island={state.island}
          buildings={state.buildings}
          nodes={state.nodes}
          trash={state.trash}
          soldOutIds={NO_SOLDOUT_IDS}
          soldOutLabel={t('품절')}
          dockUpgradeLv={dockUpgradeLevel(state)}
          dockEvolveFx={dockEvolve}
          onGuestTap={handleGuestTap}
          onTrashTap={handleTrashTap}
          rasterDay={absoluteDay(time)}
          labels={labels}
          editMode={editMode}
          tool={tool}
          selectedId={selectedId}
          buildFx={buildFx}
          upgradeFx={upgradeFx}
          orderFx={orderFx}
          checkPlace={checkPlace}
          onTileTap={handleTileTap}
          ghostPin={tool && preview ? preview : null}
          onGhostUi={handleGhostUi}
          onNodeUi={handleNodeUi}
          onBuildingTap={handleBuildingTap}
          onNodeTap={handleNodeTap}
          onWorkerTap={handleWorkerTap}
          selectedWorkerId={dock === null && !tool ? selectedWorkerId : null}
          onWorkerAssign={handleBubbleAssign}
          onWorkerAssignTarget={handleWorkerAssignTarget}
          onWorkerCampfire={handleWorkerCampfire}
          onWorkerMoveTo={handleWorkerMoveTo}
          onBackgroundTap={handleBackgroundTap}
          weather={weather}
          season={time.season}
          festival={festivalStatus.active || festivalPreview}
          touchEvents={state.touch.events}
          onTouchTap={handleTouchTap}
          reducedMotion={state.settings.reducedMotion}
          revealMap={state.settings.revealMap}
          busyShopIds={busyShopIds}
          stayCounts={stayCounts}
          offSeasonIds={offSeasonIds}
          offSeasonLabel={t('시즌 휴업 · 준비 중')}
          robot={robotPos}
          archipelago={state.archipelago}
          transportStage={transportStage}
          highlightTiles={
            tool?.type === 'land'
              ? buyableLandTiles(state)
              : tool?.type === 'landDelete'
                ? deletableLandTiles(state)
                : tool?.type === 'beach'
                  ? beachPaintableTiles(state)
                  : tool?.type === 'beachDelete'
                    ? beachEraseTiles(state)
                    : undefined
          }
          highlightKind={tool?.type === 'landDelete' || tool?.type === 'beachDelete' ? 'delete' : 'buy'}
          focusRequest={focusRequest}
          canDemolish={false}
          demolishConfirm={confirmDemolish}
          demolishLabel={t('정말 철거할까요?')}
          onDemolishTap={handleDemolishIcon}
          workers={state.gather.workers}
          workerSpeed={workerSpeed(state.gather)}
          workerGatherMinutesByResource={gatherMinutesByResource}
          selectedNodeId={dock === 'node' ? nodeId : null}
          promotedIds={promotedIds}
          promotedLabel={promotedLabel}
          fxLabel={t}
          moveMarker={moveMarker}
          onMarketingTap={handleMarketingTap}
        />
        {festivalTitleKey ? (
          <FestivalTitle emoji={festivalStatus.def.emoji} name={t(festivalStatus.def.name)} />
        ) : null}
        {/* 2027-01-01 — 건설·이동 모드: 탭해 고정한 고스트 바로 위에 작은 [✓ 확정] [✕ 취소] 버튼.
            위치는 캔버스가 고스트 지붕 위로 계산해 화면 밖·HUD 아래로 나가지 않게 클램프해서 준다 */}
        {tool && preview && ghostUi ? (
          <div
            className="isl-ghost-acts"
            data-ghost-acts="1"
            data-ghost-x={preview.x}
            data-ghost-y={preview.y}
            data-ghost-valid={ghostUi.valid ? '1' : '0'}
            style={{ left: `${ghostUi.x}px`, top: `${ghostUi.y}px` }}
            role="group"
            aria-label={t('배치 확인')}
          >
            {tool.type === 'place' && tool.kind === 'beach-resort' ? (
              <button
                type="button"
                className="isl-ghost-btn is-rotate"
                data-ghost-rotate="1"
                data-ghost-rotated={tool.rotated ? '1' : '0'}
                aria-label={t('가로/세로 회전')}
                onClick={rotatePlacement}
              >
                ⇄ {tool.rotated ? t('세로') : t('가로')}
              </button>
            ) : null}
            <button
              type="button"
              className="isl-ghost-btn is-confirm"
              data-ghost-confirm="1"
              disabled={!ghostUi.valid}
              aria-label={t('확정')}
              onClick={confirmPlacement}
            >
              ✓ {t('확정')}
            </button>
            <button
              type="button"
              className="isl-ghost-btn is-cancel"
              data-ghost-cancel="1"
              aria-label={t('취소')}
              onClick={cancelPlacement}
            >
              ✕ {t('취소')}
            </button>
          </div>
        ) : null}
        {/* 2027-01-01 — 자원 노드를 탭하면 잔여 자원 숫자만 보여 주는 미니 말풍선 (다른 곳을 탭하면 닫힘) */}
        {popupNode && popupResource && nodeUi ? (
          <div
            className="isl-node-pop"
            data-node-popup={popupNode.id}
            data-node-kind={popupNode.kind}
            data-node-remaining={nodeRemaining(popupNode)}
            style={{ left: `${nodeUi.x}px`, top: `${nodeUi.y}px` }}
            role="status"
            aria-label={`${t(RESOURCE_INFO[popupResource].name)} ${nodeRemaining(popupNode)} / ${NODE_CAPACITY}`}
          >
            <span className="isl-node-pop-emoji" aria-hidden="true"><ResourceIcon kind={popupResource} size={18} /></span>
            <b className="isl-node-pop-num" data-node-popup-num="1">{nodeRemaining(popupNode)}</b>
            <span className="isl-node-pop-max">/ {NODE_CAPACITY}</span>
          </div>
        ) : null}
        {/* 2027-01-03 (v2.1.119) — 관광객 탭 미니 정보 팝업: 보유 현금(K/M · 금화 아이콘) + 현재 관광 만족도 */}
        {popupGuest && guestPopup ? (
          <div
            className="isl-guest-pop"
            data-guest-popup={popupGuest.id}
            data-guest-cash={popupGuest.budget ?? 0}
            data-guest-sat={popupGuestSat ?? ''}
            style={{ left: `${guestPopup.x}px`, top: `${guestPopup.y}px` }}
            role="status"
            aria-label={`${t('보유 현금')} ${formatNumber(popupGuest.budget ?? 0)}G · ${t('만족도')} ${popupGuestSat ?? '-'} / 10`}
          >
            <span className="isl-guest-pop-row is-cash">
              <span className="isl-guest-pop-label">{t('보유 현금')}</span>
              <b className="isl-guest-pop-val"><ResourceIcon kind="gold" size={14} /><span>{compactNumber(popupGuest.budget ?? 0, lang)}</span></b>
            </span>
            <span className="isl-guest-pop-row is-sat">
              <span className="isl-guest-pop-label">{t('만족도')}</span>
              <b className="isl-guest-pop-val">{popupGuestSat !== null ? <>⭐ {popupGuestSat}/10</> : <>{t('아직 없음')}</>}</b>
            </span>
          </div>
        ) : null}
      </div>

      {/* 상단 게임 HUD — 2027-01-02 최신: 배경·박스 없는 투명 HUD
          좌상단 = 날짜·시간 + 섬 매력도 슬림 게이지 + 방문객/일꾼
          우상단 = 자원 수치(코인·목재·돌·철광석) 세로 일렬 — text-shadow/드롭섀도로만 가독성 확보 */}
      <header className="isl-hud isl-hud-clean">
        <div className="isl-hud-left" role="status">
          <span className={time.paused ? 'isl-hud-clock is-paused' : 'isl-hud-clock'} data-hud-info="clock">
            <b className="isl-clock-date" data-hud-date>{dateLabel}</b>
            <b className="isl-clock-time" data-hud-time>{clockLabel}</b>
          </span>
          <span
            className="isl-hud-appeal"
            data-hud-info="appeal"
            aria-label={`${t('섬 매력도')} ${appealValue}`}
            title={`${t('섬 매력도')} ${appealValue} · ${t('눌러서 휴식·식사·관광 점수 보기')}`}
            data-appeal={appealValue}
            role="button"
            tabIndex={0}
            aria-expanded={appealOpen}
            aria-haspopup="dialog"
            data-appeal-toggle="1"
            onClick={() => setAppealOpen((open) => !open)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setAppealOpen((open) => !open);
              }
            }}
          >
            <span className="isl-hud-appeal-ico" aria-hidden="true">✨</span>
            <span
              className="isl-hud-gauge"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={appealValue}
              data-appeal-gauge="1"
            >
              <i
                className="isl-hud-gauge-fill"
                data-appeal-fill={appealValue}
                style={{ width: `${Math.max(0, Math.min(100, appealValue))}%` }}
              />
            </span>
            <b className="isl-hud-gauge-num" data-appeal-num="1">{appealValue}</b>
          </span>
          {appealOpen ? (
            <div
              className="isl-appeal-pop"
              role="dialog"
              data-appeal-popover="1"
              aria-label={`${t('섬 만족도')} · ${t('휴식')} ${appealAxesNow.rest} · ${t('식사')} ${appealAxesNow.dining} · ${t('관광')} ${appealAxesNow.sightseeing}`}
            >
              <span className="isl-appeal-pop-title">✨ {t('섬 매력도')} {appealValue}</span>
              <span className="isl-appeal-axis" data-appeal-axis="rest">
                <span className="isl-appeal-axis-ico" aria-hidden="true">🛏</span>
                <b>{t('휴식')}</b>
                <em data-appeal-axis-num="rest">{appealAxesNow.rest}</em>
              </span>
              <span className="isl-appeal-axis" data-appeal-axis="dining">
                <span className="isl-appeal-axis-ico" aria-hidden="true">🍽</span>
                <b>{t('식사')}</b>
                <em data-appeal-axis-num="dining">{appealAxesNow.dining}</em>
              </span>
              <span className="isl-appeal-axis" data-appeal-axis="sightseeing">
                <span className="isl-appeal-axis-ico" aria-hidden="true">🎡</span>
                <b>{t('관광')}</b>
                <em data-appeal-axis-num="sightseeing">{appealAxesNow.sightseeing}</em>
              </span>
            </div>
          ) : null}
          <span className="isl-hud-minirow">
            <span
              className="isl-hud-mini"
              data-hud-info="guests"
              aria-label={`${t('방문객')} ${state.sim.guests.length}${t('명')}`}
              title={t('방문객')}
            >
              <span aria-hidden="true">👥</span>
              <b>{state.sim.guests.length}</b>
            </span>
            <span
              className="isl-hud-mini"
              data-hud-res="workers"
              aria-label={`${t('일꾼')} ${state.gather.workers.length}`}
              title={t('일꾼')}
            >
              <span aria-hidden="true">👷</span>
              <b>{state.gather.workers.length}</b>
            </span>
          </span>
        </div>
        <div className="isl-hud-rescol" role="status">
          <span
            className="isl-hud-resitem is-coin"
            data-hud-res="coin"
            aria-label={`${t('코인')} ${formatNumber(resources.coin)}G`}
            title={t('코인')}
          >
            <ResourceIcon kind="gold" size={15} />
            <b>{compactNumber(coinDisplay, lang)}</b>
          </span>
          <span
            className="isl-hud-resitem is-wood"
            data-hud-res="wood"
            aria-label={`${t('목재')} ${formatNumber(resources.wood)}`}
            title={t('목재')}
          >
            <ResourceIcon kind="wood" size={15} />
            <b>{compactNumber(woodDisplay, lang)}</b>
          </span>
          <span
            className="isl-hud-resitem is-stone"
            data-hud-res="stone"
            aria-label={`${t('돌')} ${formatNumber(resources.stone)}`}
            title={t('돌')}
          >
            <ResourceIcon kind="stone" size={15} />
            <b>{compactNumber(stoneDisplay, lang)}</b>
          </span>
          <span
            className="isl-hud-resitem is-steel"
            data-hud-res="steel"
            aria-label={`${t('강철')} ${formatNumber(resources.steel)}`}
            title={t('강철')}
          >
            <ResourceIcon kind="iron" size={15} />
            <b>{compactNumber(steelDisplay, lang)}</b>
          </span>
        </div>
      </header>

      {/* 2027-01-02 사용자 요청 — 우측 상단 HUD 아래 배속 전환 아이콘 버튼 (탭마다 1× → 2× → 4× → 10×)
          2× 이상이면 강조색 · 게임 시계/여객선/관광객/일꾼/리뷰가 그 배속으로 흐른다 */}
      <button
        type="button"
        className={time.speed >= 2 ? 'isl-speed-fab is-fast' : 'isl-speed-fab'}
        data-speed-btn="1"
        data-speed={time.speed}
        aria-label={t('배속 {speed}x', { speed: time.speed })}
        title={t('배속 {speed}x', { speed: time.speed })}
        onClick={handleCycleSpeed}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M3.5 5.5v13l8-6.5-8-6.5Zm8.6 0v13l8-6.5-8-6.5Z" fill="currentColor" />
        </svg>
        <b>{time.speed}×</b>
      </button>

      {toast ? <IslandToast key={toast.id} text={toast.text} /> : null}

      {/* 하단 도킹 메뉴 — 상시 고정, 아이콘 탭하면 도크 안에서 패널 전환 */}
      {/* 2027-01-02 — 팝업(트레이)이 열려 있을 때는 탭 바와 하나로 이어진 일체형 하단 카드(isl-dock is-merged) */}
      <div className={dockPanelOpen ? 'isl-dock is-merged' : 'isl-dock'}>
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

        {tool ? (
          <div className="isl-tool-banner" role="status" data-tool={tool.type}>
            <span>
              {tool.type === 'land'
                ? t('땅 사기 · 한 칸 {cost}G · 초록 칸을 탭하면 바로 사요', { cost: formatNumber(landTilePrice(state)) })
                : tool.type === 'landDelete'
                ? t('땅 지우기 · 빨간 칸을 탭하면 바로 지워요 · 환급 +{n}G', { n: formatNumber(landTileRefund(state)) })
                : tool.type === 'beach'
                ? t('모래사장 만들기 · 초록 칸을 탭하면 모래사장으로 칠해요')
                : tool.type === 'beachDelete'
                ? t('모래사장 지우기 · 빨간 칸을 탭하면 잔디로 되돌려요')
                : tool.type === 'move'
                ? t('모닥불 이동 · 놓을 자리를 탭하세요')
                : t('건설 모드 · {item} · 놓을 자리를 탭하세요', { item: t(specFor(tool.kind as BuildingKind)?.name ?? tool.kind) })}
            </span>
            <button type="button" className="isl-tool-cancel" onClick={cancelTool}>
              {tool.type === 'land' || tool.type === 'landDelete' || tool.type === 'beach' || tool.type === 'beachDelete' ? t('완료') : t('취소')}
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

        {!dock && !tool && selectedBuilding && !isShopKind(selectedBuilding.kind) && selectedBuilding.kind !== 'marketing-office' ? (
          <BuildingSheet
            building={selectedBuilding}
            state={state}
            onClose={() => { setSelectedId(null); setConfirmDemolish(false); }}
            demolish={demolishProps}
            onMove={selectedBuilding.kind === 'campfire' ? () => startMoveBuilding(selectedBuilding.id) : undefined}
            onHireWorker={handleHireWorker}
            onUpgradeDock={handleUpgradeDock}
          />
        ) : null}
        {dock === 'build' ? (
          <BuildSheet
            state={state}
            onClose={closeDock}
            onToast={showToast}
            onPickBuild={pickBuild}
            onEditMode={startEditMode}
            onStartLand={startLandMode}
            onStartLandDelete={startLandDeleteMode}
            onStartBeach={startBeachMode}
            onStartBeachDelete={startBeachDeleteMode}
          />
        ) : null}
        {dock === 'gather' ? (
          <GatherSheet
            state={state}
            onClose={closeDock}
            onToast={showToast}
            onUpgrade={handleUpgradeGather}
            onUpgradeResource={handleUpgradeResource}
            onFireWorker={handleFireWorker}
            onFocusWorker={handleFocusWorker}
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
          selectedBuilding && selectedBuilding.kind === 'takeout-cafe' ? (
            <CafeShopSheet
              state={state}
              onClose={() => {
                closeDock();
                setSelectedId(null);
              }}
              onToast={showToast}
              shopId={shopId}
              onHire={handleHire}
              onCafeCook={handleCafeCook}
              onCafeResponse={handleCafeResponse}
              onCafeWaiting={handleCafeWaiting}
              onBuyMachine={handleCafeMachine}
              onUnlockMenu={handleUnlockMenu}
              demolish={demolishProps}
            />
          ) : (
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
            onRecovery={handleRecovery}
            demolish={demolishProps}
          />
          )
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
            revealMap={state.settings.revealMap}
            onChangeRevealMap={changeRevealMap}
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
              aria-label={item.label}
              title={item.label}
              data-dock-tab={item.kind}
              onClick={() => toggleDock(item.kind)}
            >
              <span className={`isl-act-ico ${item.cls}`} aria-hidden="true">
                {item.icon}
              </span>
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

