/**
 * 봉봉 아일랜드 Phase 4 — 게임 상태 타입 (GDD §3-2 · §11 · 부록 B · §10-G).
 *
 * 화면이 읽고 `localStorage` 에 저장하는 게임 상태의 모양만 정한다. 시간이 흐르거나
 * 손님이 오가고 자원이 오르내리는 계산(Phase 5 이후)은 여기에 없다.
 *
 * 저장 레코드(`IslandSave`)는 GDD 부록 B 의 `bongbong_saves` 행과 같은 모양으로
 * `save_version` · `schema_version` · `updated_at` 을 상태(`state`) 바깥에 둔다.
 * 나중에 Supabase 백업(Phase 11)으로 옮길 때 `state` 만 jsonb 칸에 넣으면 된다.
 */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * 시간대별 조명 — 아침 · 낮 · 저녁(노을) · 심야 · 새벽 (GDD §2-1 · Phase 5)
 * 06:00~08:50 아침 · 09:00~16:50 낮 · 17:00~19:50 저녁 · 20:00~23:50 심야 · 00:00~02:00 새벽
 */
export type Lighting = 'morning' | 'day' | 'evening' | 'night' | 'dawn';

/** 수동 미리보기 조명 — 낮 / 저녁 (자동 시간대 조명 위에 덮어쓴다). null 이면 자동 */
export type LightingOverride = 'day' | 'evening';

/** 배속 — 1x / 2x / 4x / 10x (2027-01-02 우측 배속 버튼: 1× → 2× → 4× → 10× 순환) */
export type GameSpeed = 1 | 2 | 4 | 10;

/** 직원 스킬 3축 (GDD §7-1) */
export type SkillAxis = 'cook' | 'speed' | 'service';

/** 식자재 등급 4단계 (GDD §8-1) */
export type IngredientGrade = 'basic' | 'local' | 'premium' | 'rare';

/** 섬 타일 지형 */
export type TileTerrain = 'grass' | 'sand' | 'path' | 'water';

/**
 * 배치된 건물·시설 종류 (Phase 7) — 가게는 `SHOPS` 의 id 와 같다.
 *  - 1막 초반 가게: takeout-cafe(시작 기본) · sandwich · bakery · korean · pork
 *  - 시작 소품: tent · campfire · dock
 *  - 건설 모드 조경·길(1×1): stone-path · lamp · bench · tree · flowers
 */
export type BuildingKind =
  | 'takeout-cafe'
  | 'sandwich'
  | 'bakery'
  | 'korean'
  | 'pork'
  | 'chinese'
  | 'drip-coffee'
  | 'souvenir'
  | 'bathhouse'
  | 'sushi'
  | 'western'
  | 'observatory'
  | 'beef'
  | 'pension'
  | 'onsen'
  | 'museum'
  | 'pool'
  | 'garden'
  | 'ski'
  | 'tent'
  | 'campfire'
  | 'dock'
  | 'stone-path'
  | 'lamp'
  | 'bench'
  | 'tree'
  | 'flowers'
  // 2027-01-02 — 조경·휴식 개별 아이템 (야자수·히비스커스·장미·플루메리아 · 분수대·비치 파라솔·썬베드·꽃 아치·석등·정자)
  | 'palm'
  | 'hibiscus'
  | 'rose'
  | 'plumeria'
  | 'fountain'
  | 'parasol'
  | 'sunbed'
  | 'flower-arch'
  | 'stone-lantern'
  | 'gazebo'
  | 'bridge'
  | 'shuttle-stop'
  | 'warehouse'
  | 'vegetable-garden'
  | 'fishing-spot'
  | 'marketing-office'
  // 2027-01-03 (v2.1.119) — 숙박·관광 카테고리: 해수욕장 (알록달록 파라솔·비치 타월·튜브·서핑보드)
  | 'beach-resort'
  // 2027-01-03 (v2.1.120) — 주점 카테고리: 포장마차 · 이자카야 · 바 · 호프집
  | 'pojangmacha'
  | 'izakaya'
  | 'bar'
  | 'hof';

/** 가게 건물 종류 (손님이 이용하는 19종 가게·시설 — GDD §8-7 · §8-12) */
export type ShopBuildingKind =
  | 'takeout-cafe'
  | 'sandwich'
  | 'bakery'
  | 'korean'
  | 'pork'
  | 'chinese'
  | 'drip-coffee'
  | 'souvenir'
  | 'bathhouse'
  | 'sushi'
  | 'western'
  | 'observatory'
  | 'beef'
  | 'pension'
  | 'onsen'
  | 'museum'
  | 'pool'
  | 'garden'
  | 'ski'
  | 'beach-resort'
  | 'pojangmacha'
  | 'izakaya'
  | 'bar'
  | 'hof';

/**
 * Phase 7 — 자재 채집 노드 종류. Phase 13 — 자원 6종 무제한 해금:
 *  tree → wood · rock → stone · iron → iron · gold → gold · veggie → veggie · fish → fish
 */
export type ResourceNodeKind = 'tree' | 'rock' | 'iron' | 'gold' | 'veggie' | 'fish';

/** Phase 13 — 자원 6종 (스타크래프트식 일꾼 왕복 채취 · 보관함 · 시장 판매 · 식자재/자재 전환) */
export type ResourceKind6 = 'wood' | 'stone' | 'iron' | 'gold' | 'veggie' | 'fish';

/** 2027-01-03 (v2.1.119) — 일꾼 업무: 자원 6종 채취 + 🧹 청소(쓰레기 순찰·제거) */
export type WorkerTask = ResourceKind6 | 'clean';

/** Phase 7 — 섬 위에서 톡 탭해 채집하는 자원 노드 (Phase 13: 6종) */
export interface ResourceNode {
  id: string;
  kind: ResourceNodeKind;
  /** 타일 좌상단 좌표 (1×1) */
  x: number;
  y: number;
  /** 그림 종류 — tree: 'round' | 'pine' | 'palm' · rock/iron/gold: 'rock' · veggie · fish */
  variant: string;
  /** (예전 Phase 7 재생 일차 — Phase 13 부터는 쓰지 않고 0 으로 둔다) */
  readyOnDay: number;
  /** 캘 수 있는 잔량 — 노드마다 100,000 한정 (없으면 가득 찬 것으로 본다) */
  remaining?: number;
  /** Phase 13 — 퀵 탭 보너스 쿨다운이 끝나는 절대 게임 분 (없으면 바로 가능) */
  tapReadyAt?: number;
}

/** Phase 13 — 일꾼 한 명 (노드 ↔ 자원 보관함 왕복 채취) */
export interface GatherWorker {
  id: string;
  /** 집중 업무 — 자원 6종 채취 또는 'clean' (청소: 쓰레기 순찰·제거) */
  focus: WorkerTask;
  phase:
    | 'idle'
    | 'toCampfire'
    | 'warm'
    | 'toNode'
    | 'gather'
    | 'wait'
    | 'toWarehouse'
    | 'unload'
    | 'deposit'
    | 'toPoint'
    | 'patrol'
    | 'toTrash'
    | 'sweep';
  /** 🧹 청소 — 지금 향하는 쓰레기 id (sweep 중이면 청소 중인 쓰레기) */
  cleanTargetId?: string | null;
  /** 지금 위치 (격자 연속 좌표) */
  gx: number;
  gy: number;
  /** 지금 향하는 지점 (격자 연속 좌표) */
  tx: number;
  ty: number;
  /** 남은 경로 (타일 한가운데 좌표) */
  route: { x: number; y: number }[];
  /** 경로의 다음 지점 번호 */
  wp: number;
  /** gather 타이머 · deposit 대기 타이머 (게임 분) */
  timer: number;
  /** 지금 실고 있는 자원과 양 (보관함으로 돌아갈 때) */
  carryKind: ResourceKind6 | null;
  carry: number;
  /** 고정 배치된 자원 노드 id 또는 텃밭 건물 id (null 이면 유휴 — 가장 가까운 보관소에서 대기) */
  nodeId: string | null;
  /** 스타크래프트식 대기열 — 같은 노드에 활성 채취자가 있을 때 옆에서 기다리기 시작한 게임 분 (FIFO 순서) */
  waitSince?: number;
  /** 사용자가 땅을 눌러 지정한 이동 목적지 타일 — 도착하면 그 자리에 머문다 (모닥불로 자동 복귀하지 않음) */
  hold?: { x: number; y: number } | null;
}

/** Phase 13 — 자원 보관함 · 일꾼 · 채취 업그레이드 상태 */
export interface GatherState {
  /** 보관함에 쌓인 자원 6종 */
  store: Record<ResourceKind6, number>;
  /**
   * 자원 6종별 채취 강화 Lv.1~5 — 자원마다 따로 올린다 (2027-01-01 "채취강화는 자원별로").
   * 나무·돌·철광석·금광석·채소·물고기 각각 10 → 8 → 6 → 4 → 2.5초.
   */
  resourceLv: Record<ResourceKind6, number>;
  /** 옛 저장 호환 — 통합 도구 강화 Lv(더 이상 쓰지 않음). 불러올 때 6종 `resourceLv` 로 옮긴다 */
  gatherSpeedLv?: number;
  /** 운반량 확장 Lv.1~5 — 한 번에 나르는 양 */
  carryLv: number;
  /** 인부 속도 강화 Lv.1~5 — 이동 속도 */
  workerSpeedLv?: number;
  /** 옛 저장 호환용 — 저장고 기능 제거로 더 이상 쓰지 않음 */
  warehouseLv?: number;
  /** 강화: 가게 처리 속도 Lv.1~5 (없으면 1) */
  shopSpeedLv?: number;
  /** 강화: 가게 수익 Lv.1~5 (없으면 1) */
  shopRevenueLv?: number;
  /** 강화: 마케팅 효과 Lv.1~5 (없으면 1) */
  marketingLv?: number;
  /** 강화: 배 운송 Lv.1~5 (없으면 1) */
  boatLv?: number;
  /** 일꾼 목록 (시작 2명) */
  workers: GatherWorker[];
  /** 다음 일꾼 번호 (worker-3 …) */
  nextWorkerNo: number;
  /** 누적 채취량 (통계) */
  totalGathered: Record<ResourceKind6, number>;
}

/** Phase 13 — 배 크기 등급 (인원수에 비례): 작은 배 1~4 · 중간 배 5~14 · 큰 배 15명+ */
export type BoatSize = 'small' | 'medium' | 'large';

/** 2027-01-02 — 테이크아웃 카페 메뉴 4종 */
export type CafeMenuId = 'americano' | 'cappuccino' | 'latte' | 'ade';

/** 2027-01-02 — 테이크아웃 카페 운영 상태 (가게 id 별): 숙련도·고객 응대·웨이팅 · 커피머신 대수 · 해금 메뉴 · 메뉴별 누적 매출 */
export interface CafeShopState {
  /** 숙련도 Lv.1~100 — 제작 시간 단축 (Lv.1 0% → Lv.100 70% 를 균등 배분) */
  cookLv: number;
  responseLv: number;
  /** 웨이팅(대기줄) 강화 Lv.1~20 — 대기 정원 `waitingCap = waitingLv` (최대 20명) */
  waitingLv: number;
  machines: number;
  unlocked: CafeMenuId[];
  /** 2027-01-02 — 메뉴별 누적 매출액 (G) */
  menuSales?: Partial<Record<CafeMenuId, number>>;
}

export interface CafeState {
  shops: Record<string, CafeShopState>;
}

/** Phase 13 — 가게별 개별 홍보 (마케팅 사무실) */
export interface ShopAdState {
  shopId: string;
  /** 효과가 적용되는 마지막 절대 일차 (포함) */
  untilDay: number;
  startedOnDay: number;
  cost: number;
}

/** 한줄 리뷰 반응 (GDD §6-2) */
export type ReviewMood = 'love' | 'ok' | 'bad';

/**
 * Phase 8 — 악평 원인 분석 (GDD §6-3) — 악평 리뷰가 왜 나빴는지 큰 감점 요소로 분류한다.
 *  queue 대기줄 · soldout 품절 · trash 쓰레기 · ingredient 식자재 · skill 직원 스킬 · other 기타
 */
export type ReviewCause = 'queue' | 'soldout' | 'trash' | 'ingredient' | 'skill' | 'other';

/** Phase 10 — 뉴게임+ 봉봉 스타 특전 6종 (GDD §10-E · §10-G ⑥): ⭐1 첫 삽 · ⭐2 황금 단골 · ⭐3 냉장 보관 · ⭐4 마스터 오너 · ⭐5 입소문 · ⭐6 섬의 전설 */
export type PerkId = 'firstDig' | 'goldenRegular' | 'coldStorage' | 'masterOwner' | 'wordOfMouth' | 'islandLegend';

/** Phase 10 — 영구 메타 진행 (뉴게임+ 로 이어지는 별·특전·회차) */
export interface GameMeta {
  /** 누적 봉봉 스타 (⭐) — 엔딩 달성마다 +1, 특전 강화에 소비 */
  stars: number;
  /** 특전 6종 레벨 (0 = 없음 · 1 = GDD 효과 · 2 = 강화) */
  perks: Record<PerkId, number>;
  /** 뉴게임+ 회차 (1 = 1회차. 회차마다 건설·확장 비용 +10%, 최대 +50%) */
  round: number;
  /** 엔딩 달성 누적 횟수 */
  endings: number;
  /** 이번 회차의 엔딩 연출을 이미 봤는지 — 본 회차 번호 (0 = 아직 안 봄) */
  endingSeenRound: number;
}

/** Phase 10 — Lv.3 자동화 도우미 (GDD §8-9 · §8-10 · §10-G ④) */
export interface AutomationState {
  /** 자동 발주 도우미 — 3,000G · Lv.3 해금 · 재고 20% 이하 발주 */
  autoOrder: { owned: boolean; enabled: boolean };
  /** 청소 로봇 — 2,500G · Lv.3 해금 · 쓰레기 1개/게임 10분 자동 소거 */
  robot: { owned: boolean; enabled: boolean; x: number; y: number; lastCleanMinute: number | null };
  autoOrderCount: number;
  autoOrderSpent: number;
  robotCleaned: number;
}

/** Phase 10 — Lv.7 군도 셔틀 보트 (GDD §10-G ③: 30게임분 간격 · 정원 12명 · 무료) */
export interface ShuttleState {
  phase: 'idle' | 'out' | 'back';
  timer: number;
  trips: number;
  lastDepartMinute: number | null;
}

/** Phase 10 — Lv.7 군도 (부속 섬 · 다리 · 셔틀 보트 정류장) */
export interface ArchipelagoState {
  islets: { id: string; x: number; y: number; w: number; h: number; bridge: boolean; shuttle: boolean }[];
  bridgeIds: string[];
  /** main = 본섬 정류장 건물 id · islet = 셔틀 섬 정류장 건물 id */
  stops: { main: string; islet: string };
  shuttle: ShuttleState;
}

/** Phase 8 — 신선도 상태 (프리미엄 · 특산만): 최상 / 하락(6일차) / 폐기(7일차) / 유통기한 없음 */
export type FreshState = 'none' | 'best' | 'degraded' | 'expired';

/** Phase 9 — 날씨 (GDD §2-2 · §10-G ①): 맑음 · 흐림 · 비 · 바람 · 무지개(비 다음 날) · 눈(겨울의 비) */
export type WeatherKind = 'sunny' | 'cloudy' | 'rain' | 'wind' | 'rainbow' | 'snow';

/** Phase 9 — 계절 축제 종류 (GDD §10-C): 봄 벚꽃야시장 · 여름 불꽃축제 · 가을 수확제 · 겨울 눈꽃마켓 */
export type FestivalKey = 'blossom' | 'fireworks' | 'harvest' | 'snowflake';

/** Phase 9 — 계절 안 날짜 구간 (GDD §10-C): 1~10 비수기 · 11~20 평수기 · 21~28 성수기 */
export type SeasonBand = 'off' | 'mid' | 'peak';

/** Phase 9 — 특별 손님 종류 (GDD §5-4 · §10-G ③): 미식가 · 인플루언서 */
export type SpecialGuestKind = 'critic' | 'influencer';

/** Phase 9 — 마케팅 4채널 (GDD §9-2 · §10-G ⑥) */
export type CampaignId = 'flyer' | 'sns' | 'influencer' | 'cruise';

/** Phase 9 — 채널별 진행 상태 (절대 게임 일차 기준) */
export interface CampaignState {
  /** 효과가 적용되는 마지막 절대 일차 (포함) — null 이면 없음 */
  activeUntilDay: number | null;
  /** 다시 쓸 수 있는 절대 일차 (쿨다운 끝) */
  cooldownUntilDay: number;
  /** 마지막으로 시작한 절대 일차 */
  startedOnDay: number | null;
}

/** Phase 9 — 마케팅 상태 (GDD §9 · §10-G ⑥) */
export interface MarketingState {
  flyer: CampaignState;
  sns: CampaignState;
  influencer: CampaignState;
  cruise: CampaignState;
  /** 오늘 집행한 광고비 합 (02:00 정산 '광고비' 행) */
  todayAdSpend: number;
  /** 오늘 광고로 늘어난 손님이 낸 매출 합 (정산 '추가 매출' 행 — ROI) */
  todayExtraSales: number;
  /** 누적 광고비 */
  totalAdSpend: number;
  /** 인플루언서 확정 방문 절대 일차 — null 이면 없음 */
  influencerVisitDay: number | null;
  /** 크루즈 추가 입항 예약 절대 일차 — null 이면 없음 */
  cruiseDay: number | null;
  /** 크루즈가 입항한 절대 일차 (하루 한 번) */
  cruiseDoneDay: number | null;
  /** Phase 13 — 가게별 개별 홍보 (마케팅 사무실) */
  shopAds: ShopAdState[];
}

/** Phase 9 — 오늘의 날씨 (하루마다 절대 일차 시드로 결정) */
export interface WeatherState {
  dayIndex: number;
  today: WeatherKind;
  /** 어제 날씨 — 무지개(비 다음 날) 판정 */
  prev: WeatherKind | null;
}

/** Phase 9 — 러시 모드 / 손님 급감 (GDD §6-4 · §10-G ①): ★4.5+ 2일 ×1.8 · ★2.5 이하 2일 ×0.4 · 재진입 쿨다운 3일 */
export interface FlowState {
  mode: 'none' | 'rush' | 'slump';
  /** 효과가 적용되는 마지막 절대 일차 (포함) */
  activeUntilDay: number;
  /** 다시 진입할 수 있는 절대 일차 */
  cooldownUntilDay: number;
  startedOnDay: number | null;
}

/** Phase 9 — 30초 터치 이벤트 종류 (GDD §10-G ⑥): 조개 · 낚시 · 황금 갈매기 · 표류 상자 */
export type TouchEventKind = 'shell' | 'fish' | 'gull' | 'crate';

/** Phase 9 — 캔버스에 반짝이며 떠 있는 터치 이벤트 1개 */
export interface TouchEventItem {
  id: number;
  kind: TouchEventKind;
  /** 격자 좌표 (연속값 — 타일 가운데 = x+0.5) */
  x: number;
  y: number;
  /** 생긴 게임 분 */
  bornMinute: number;
  /** 사라지는 게임 분 */
  expiresMinute: number;
  /** 코인 보상 */
  coin: number;
  /** 추가 보너스 (온기 · 자재) */
  warmth: number;
  wood: number;
  stone: number;
}

/** Phase 9 — 30초 터치 이벤트 상태 (GDD §10-G ⑥: 현실 30초마다 35% 확률 · 화면 최대 3개) */
export interface TouchState {
  events: TouchEventItem[];
  /** 다음에 주사위를 굴릴 게임 분 */
  nextAtMinute: number;
  nextId: number;
  /** 오늘 굴린 횟수 — 결정적 난수 씨앗 */
  rolls: number;
}

/** 시간 상태 — 하루 범위 06:00 → 02:00, 현실 1초 = 게임 10분 (GDD §2) · 02:00 에 닿으면 바로 다음 날 06:00 으로 자동 전환 */
export interface TimeState {
  season: Season;
  /** 계절 안의 일차 (1 ~ 28) */
  day: number;
  year: number;
  /** 자정 기준 분 — 06:00 은 360 */
  minute: number;
  speed: GameSpeed;
  /** 앱/메뉴를 닫으면 시간이 멈춘다 (GDD §2) */
  paused: boolean;
  /**
   * 사용자가 직접 일시정지한 상태인지 — 백그라운드 이탈(`visibilitychange` · `pagehide` · 메뉴 이동)로
   * 인한 자동 일시정지와 구분한다. 자동 일시정지는 앱으로 돌아오면(`visible` · `pageshow`) 이어서 재생되고,
   * 이 값이 true 인 수동 일시정지는 돌아와도 그대로 멈춰 있다.
   */
  manualPaused?: boolean;
  /** 지금 보이는 조명 — 자동이면 시간대에서, 미리보기 중이면 `settings.lightingOverride` 에서 나온다 */
  lighting: Lighting;
}

/** 자원 — 코인 · 자재 3종 · 온기 · 평판 */
export interface ResourcesState {
  coin: number;
  wood: number;
  stone: number;
  steel: number;
  warmth: number;
  /** 섬 전체 평판 (★1.0 ~ 5.0) */
  reputation: number;
}

/** 섬 타일 — 시작 16×16, 땅을 한 칸씩 사서 넓힌다 */
export interface IslandGrid {
  width: number;
  height: number;
  /** tiles[y][x] — 0,0 이 좌상단 */
  tiles: TileTerrain[][];
  /** 한 칸씩 사서 늘린 땅 칸 수 (가격 점증 기준 · 옛 저장에는 없음) */
  reclaimed?: number;
  /** 한 칸씩 산 땅 좌표 "x,y" 목록 — 땅 지우기는 이 칸만 가능 (옛 저장에는 없음) */
  reclaimedTiles?: string[];
  /**
   * 잔디 텍스처 패턴 원점 — 북·서쪽 땅을 사거나 확장해 좌표가 밀려도
   * 패턴 좌표(타일 + origin)가 그대로라 기존 잔디 무늬가 바뀌지 않는다 (옛 저장에는 없음)
   */
  originX?: number;
  originY?: number;
}

/** 배치된 건물·시설 */
export interface Building {
  id: string;
  kind: BuildingKind;
  /** i18n 키 (한국어 이름) */
  name: string;
  /** 좌상단 격자 좌표 */
  x: number;
  y: number;
  /** 차지하는 칸 수 (GDD §10-G ②) */
  w: number;
  h: number;
  /** 가게만 — 오늘 매출 (G) */
  todaySales?: number;
  /** 가게만 — 누적 매출 (G) · 2027-01-02 사용자 요청 "오늘 매출 말고 누적 매출만" — 날이 바뀌어도 쌓인다 */
  totalSales?: number;
  /** 가게만 — 지금 대기 중인 손님 수 */
  waiting?: number;
}

/** 직원 — 가게별 소속 · 스킬 3축 (GDD §7) */
export interface StaffMember {
  id: string;
  /** 소속 가게 id */
  shopId: string;
  /** i18n 키 또는 이름 */
  name: string;
  /** 축별 Lv.1 ~ 10 */
  skills: Record<SkillAxis, number>;
}

/** 식자재 보관 묶음 — 등급과 신선도 슬롯 (GDD §8-1 · §8-2) */
export interface StockLot {
  id: string;
  grade: IngredientGrade;
  /** 남은 칸 수 */
  qty: number;
  /** 신선도 남은 일수 — null 이면 유통기한 없음(기본 · 로컬), 0 이면 폐기 */
  freshDaysLeft: number | null;
}

export interface ShopStock {
  lots: StockLot[];
}

/** 가게별 식자재 재고 */
export interface InventoryState {
  /** 가게 id → 재고 */
  shops: Record<string, ShopStock>;
}

/** 평판 변화 기록 (평판 로그) */
export interface ReputationLogEntry {
  season: Season;
  day: number;
  year: number;
  minute: number;
  /** 변화 뒤 섬 전체 평판 */
  island: number;
  /** 변화가 있던 가게 id — 섬 전체면 null */
  shopId: string | null;
  delta: number;
  /** i18n 키 또는 짧은 사유 */
  reason: string;
}

/** 평판 — 섬 전체 평판은 `resources.reputation`, 여기에는 가게별 평판과 로그 */
export interface ReputationState {
  /** 가게 id 별 평판 (★1.0 ~ 5.0) */
  shops: Record<string, number>;
  /** 평판 변화 로그 — 최신이 앞 */
  log: ReputationLogEntry[];
}

/** 한줄 리뷰 로그 한 건 (GDD §6-2) */
export interface ReviewEntry {
  id: string;
  shopId: string;
  mood: ReviewMood;
  /** 1 ~ 5 */
  rating: number;
  /** i18n 키 (한국어 원문) */
  text: string;
  at: { season: Season; day: number; year: number; minute: number };
  /** Phase 8 — 악평 원인 (bad 리뷰만) */
  cause?: ReviewCause;
  /** Phase 13 — 이 방문의 10점 만족도 (1~10) */
  sat?: number;
}

/** Phase 8 — 섬 위에 쌓인 쓰레기 (GDD §8-9 · §10-G ④) */
export interface TrashItem {
  id: string;
  /** 타일 좌표 */
  x: number;
  y: number;
  /** 그림 종류 0~2 */
  variant: number;
  /** 생긴 절대 게임 일차 */
  bornDay: number;
}

/** Phase 8 — 매일 바뀌는 식자재 시세 (GDD §8-3 · §10-G ④): 기준가에 곱하는 배율 0.8~1.3 */
export interface MarketState {
  /** 이 시세가 속한 절대 게임 일차 */
  dayIndex: number;
  /** 오늘 등급별 시세 배율 */
  prices: Record<IngredientGrade, number>;
  /** 어제 등급별 시세 배율 — 상세 팝의 ↑↓ 화살표 기준 */
  prev: Record<IngredientGrade, number>;
}

/** Phase 8 — 사과 할인 / 리모델링 데이 회복 액션 (GDD §10-G ①) */
export interface RecoveryAction {
  /** 효과가 적용되는 절대 게임 일차 — null 이면 없음 */
  activeOnDay: number | null;
  /** 다시 쓸 수 있는 절대 게임 일차 (쿨다운 끝) */
  cooldownUntilDay: number;
  /** 리모델링 데이를 산 가게 id */
  shopId: string | null;
  /** 리모델링 데이 — 그날 가게 평판 하한 */
  floorShop: number | null;
  /** 리모델링 데이 — 그날 섬 전체 평판 하한 */
  floorIsland: number | null;
}

export type RecoveryKey = 'apology' | 'remodeling';

export interface RecoveryState {
  apology: RecoveryAction;
  remodeling: RecoveryAction;
}

/** Phase 8 — 신선도 폐기 같은 운영 알림 로그 (최신이 앞) */
export interface OpsLogEntry {
  id: string;
  kind: 'freshDiscard' | 'autoOrder' | 'robotClean';
  at: { season: Season; day: number; year: number; minute: number };
  shopId: string;
  grade: IngredientGrade;
  qty: number;
}

/**
 * 소리 설정 — Phase 11 (GDD §12 · §10-G ⑦): 마스터 + BGM·효과음·환경음 각각 ON/OFF · 0~100 볼륨.
 * 기본값은 BGM 70 · 효과음 80 · 환경음 60 · 마스터 100 (audio.ts DEFAULT_SOUND_SETTINGS).
 */
export interface SoundSettings {
  /** 마스터 소리 스위치 */
  enabled: boolean;
  bgm: boolean;
  sfx: boolean;
  /** 파도·바람·새·귀뚜라미·비 환경음 (Phase 11) */
  ambient: boolean;
  /** 마스터 볼륨 0~100 */
  volume: number;
  bgmVolume: number;
  sfxVolume: number;
  ambientVolume: number;
}

export interface GameSettings {
  /** 수동 미리보기 조명 — null 이면 시간대 자동 조명 (Phase 5) */
  lightingOverride: LightingOverride | null;
  reducedMotion: boolean;
  /** 2027-01-02 — 맵 전체 밝히기 (전장의 안개 표시만 끔 · 탐색 데이터는 그대로) */
  revealMap: boolean;
  sound: SoundSettings;
}

/**
 * Phase 6 — 손님 상태 머신 (GDD §5-2 · 부록 A 관광객 일반).
 *  walk(부두→돌길→대기줄 입구) → queue(대기줄) → inside(가게 안 이용) →
 *  react(반응 말풍선) → leave(부두로 돌아가 사라짐)
 * 대기줄이 상한(수용의 2배)을 넘어선 손님은 리뷰 없이 leave 로 빠진다.
 */
export type GuestPhase = 'walk' | 'queue' | 'inside' | 'react' | 'leave' | 'stay' | 'shuttle' | 'stroll';

/** 손님 한 명 — 위치는 격자 좌표(연속값), 이동은 게임 분 단위 */
export interface IslandGuest {
  id: number;
  /** 그림 종류 (0~5) */
  look: number;
  /** 지금 위치 (격자 좌표) */
  gx: number;
  gy: number;
  /** 지금 향하는 목적지 (격자 좌표) */
  tx: number;
  ty: number;
  phase: GuestPhase;
  /** 남은 단계 시간 (게임 분) — inside · react 에서 쓴다 */
  timer: number;
  /** 반응 (react 일 때) */
  mood?: ReviewMood;
  /** 대기줄 자리 (0 = 맨 앞) — queue 일 때 */
  slot?: number;
  /** 지금 걸어가는 경로의 다음 지점 번호 (walk · leave) */
  wp: number;
  /** 지금 따라 걷는 경로 (매 분 다시 계산하지 않아 되돌아가지 않는다) */
  route?: { x: number; y: number }[];
  /** 경로의 목적지 키 — 바뀌면 경로를 다시 계산한다 */
  routeGoal?: string;
  /** 손님이 섬에 내린 게임 분 */
  born: number;
  /** Phase 8 — 입장할 때 소모한 식자재 등급 (inside 일 때) */
  grade?: IngredientGrade;
  /** Phase 8 — 소모한 식자재의 신선도 상태 (inside 일 때) */
  fresh?: FreshState;
  /** Phase 9 — 특별 손님 (미식가 · 인플루언서) */
  special?: SpecialGuestKind;
  /** Phase 9 — 마케팅·바이럴로 늘어난 배에서 온 손님 (정산 '추가 매출' 집계) */
  boosted?: boolean;
  /** Phase 10 — 지금 향하거나 이용 중인 가게 건물 id (다중 가게 배분) — null 이면 아직 안 정함 */
  shopId?: string;
  /** Phase 10 — 남은 추가 방문 횟수 (일반 2~4곳 방문 · 펜션 아침 재방문 1곳) */
  visitsLeft?: number;
  /** Phase 10 — 셔틀 정류장 대기 중 (지금 있는 정류장 건물 id) */
  atStop?: string;
  /** Phase 10 — 셔틀 타고 갈 정류장 건물 id */
  destStop?: string;
  /** Phase 10 — 셔틀 탑승 중 남은 게임 분 (undefined 면 대기) */
  rideTimer?: number;
  /** Phase 10 — 펜션 1박 시작 절대 일차 (아침 리뷰 판정 기준) */
  stayStartDay?: number;
  /** Phase 10 — 열기구 VIP 손님 */
  vip?: boolean;
  /** Phase 13 — 대기줄에선 게임 분 (대기시간 계산) */
  queuedAt?: number;
  /** 대기줄에서 기다린 게임 분 — 인내 한계를 넘으면 줄을 떠나 이탈하고, 입장 후엔 10점 만족도의 웨이팅 점수에도 쓰인다 */
  waited?: number;
  /** Phase 13 — 방문별 10점 만족도 합 · 횟수 */
  satSum?: number;
  satCount?: number;
  /** Phase 13 — 품절 헛걸음 여부 */
  soldOutHit?: boolean;
  /** 주문·조리 전체 시간 (게임 분) — inside 진행 표시(주문 접수 → 조리) 기준 */
  serviceTotal?: number;
  /** 2027-01-02 — 테이크아웃 카페: 보유 예산(만족하면 다 쓸 때까지, 불만이면 즉시 이탈) · 주문한 메뉴 */
  budget?: number;
  menu?: CafeMenuId;
  /** 주문 누적 메뉴 (한 번 온 김에 여러 잔) */
  ordered?: CafeMenuId[];
  /** 2027-01-02 — 항구에 도착해 여객선 출항을 기다리는 중 (phase 'leave' + atDock) */
  atDock?: boolean;
  /** 2027-01-02 — 테이크아웃 카페에서 산 음료를 들고 다니는 중 (메뉴 id) — 사면 한 손에 컵을 들고 가끔 홀짝 마신다 */
  holdingDrink?: CafeMenuId;
  /** 들고 있는 음료의 남은 시간(게임 분) — 이 시각(minute)이 지나면 다 마신 것 */
  drinkUntil?: number;
  /** 2027-01-02 — 지금까지 감상한 조경 점수 합 (관광 만족도 가점) */
  decorSeen?: number;
  /** 2027-01-02 — 이미 감상한 조경 건물 id 목록 (같은 조경 중복 감상 방지) */
  decorSeenIds?: string[];
  /** 2027-01-02 — 테이크아웃 카페 웨이팅 정원(`waitingCap`) 안에 선 손님: 오래 기다려도 대기 감점·불만·이탈 없음 */
  queueGrace?: boolean;
  /** 2027-01-03 (v2.1.119) — 같은 가게 재방문 6시간(360분) 쿨타임: 가게 id → 다시 이용할 수 있는 절대 게임 분 */
  shopCooldowns?: Record<string, number>;
  /** 2027-01-03 (v2.1.120) — 20:00 밤 선택: 'stay' 숙소 숙박 · 'leave' 페리 타고 본토 귀가 (하루 1회) */
  nightChoice?: 'stay' | 'leave';
  /** 2027-01-03 (v2.1.120) — 밤 선택을 내린 절대 일차 (하루 1회만 결정) */
  nightDecisionDay?: number;
  /** 2027-01-03 (v2.1.120) — 20:00 밤 선택으로 숙소에 체크인한 숙박객 (체크인 때 매출·리뷰 기록, 아침에 깨어 관광 재개) */
  nightLodging?: boolean;
}

/** 2027-01-02 — 본토에서 배회하다 여객선 시간표에 맞춰 섬으로 건너오는 관광객 */
export interface MainlandTourist {
  id: number;
  look: number;
  gx: number;
  gy: number;
  tx: number;
  ty: number;
  /** wander 배회 · toPier 선착장으로 이동 · atPier 승선 대기 · goHome 하선 후 본토 도시로 귀가 */
  phase: 'wander' | 'toPier' | 'atPier' | 'goHome';
  /** 배회 목적지에 머무는 남은 시간 (게임 분) */
  timer: number;
  /** 이 관광객이 타려는 본토 출발 시각 (게임 분) */
  departAt: number;
  /** 섬에서 쓸 예산 (G) */
  budget: number;
  /** 결정적 배회 씨앗 */
  seed: number;
}

/** 2027-01-02 — 본토 선착장 ↔ 섬 항구 여객선 시간표 (고정 속도 항해) */
export type FerryPhase = 'mainland' | 'to-island' | 'island' | 'to-mainland';

export interface FerryState {
  phase: FerryPhase;
  /** 항해 남은 게임 분 (거나 섬 정박 중 남은 체류 게임 분) */
  timer: number;
  /** 지금 항해 전체 게임 분 (고정 속도 = 거리 / 속도) */
  duration: number;
  /** 배에 타고 있는 관광객 수 (섬으로 실려 온 사람 + 섬에서 귀가하려고 탄 사람) */
  passengers: number;
  /**
   * 2027-01-02 — 섬에 아직 내리지 않은(하선 대기) 승객 수.
   * 섬 항구 정박 중에는 20:00~22:00에 귀가 관광객이 `passengers` 를 늘리므로
   * 하선 대기(toUnload)와 나누어 센다. 옛 세이브에는 없을 수 있다.
   */
  toUnload?: number;
  /** 다음 본토 출발 시각 (게임 분) */
  nextMainlandDepart: number;
  /** 다음 섬 출발 시각 (게임 분) */
  nextIslandDepart: number;
  /** 완료한 왕복 횟수 */
  trips: number;
  /** 섬으로 실어 온 누적 관광객 수 */
  carriedToIsland: number;
  /** 본토로 돌려보낸 누적 관광객 수 */
  carriedHome: number;
}

/** Phase 6 — 부두에 들어오고 나가는 배 한 척 (Phase 10: 여객선·수상비행기·열기구 추가) */
export interface IslandBoat {
  id: number;
  /** Phase 9 — cruise: 페스티벌·크루즈 제휴로 입항하는 대형 크루즈 (60명) · Phase 10: ferry 12명 · seaplane 16명 · balloon VIP 2명 */
  kind: 'regular' | 'occasional' | 'cruise' | 'ferry' | 'seaplane' | 'balloon';
  /** Phase 10 — 열기구 VIP 손님 표시 */
  vip?: boolean;
  /** 아직 배에서 내리지 않은 손님 수 */
  remaining: number;
  /** 배에 타고 있던 손님 수 (정원) */
  total: number;
  phase: 'arrive' | 'docked' | 'leave';
  /** 남은 게임 분 */
  timer: number;
  /** 지금 단계의 전체 길이 (게임 분) — 시각 진행도(timer / duration) */
  duration: number;
  /** Phase 9 — 배에 남은 특별 손님 (하선할 때 한 명씩) */
  specialQueue?: SpecialGuestKind[];
  /** Phase 9 — 마케팅·바이럴 영향으로 늘어난 배 */
  boosted?: boolean;
  /** Phase 13 — 인원수에 따른 배 크기 등급 (1~4 small · 5~14 medium · 15+ large) */
  size?: BoatSize;
}

/** Phase 6 — 손님 주변 연출 (반응 말풍선 · 코인 팝업 · Phase 13 컴팩트 한줄평) */
export interface IslandFx {
  id: number;
  kind: 'bubble' | 'coin' | 'comment';
  /** 떠오르는 자리 (격자 좌표) */
  gx: number;
  gy: number;
  /** bubble 이면 'love' | 'ok' | 'bad' (ReviewMood), coin 이면 '+25G' 같은 글자 */
  text: string;
  /** 생긴 게임 분 */
  born: number;
  /** 떠 있는 시간 (게임 분) */
  ttl: number;
  /** 2027-01-03 (v2.1.119) — 리뷰/만족 반응 말풍선은 배속과 무관한 현실 시각(epoch ms) 기준 1.0초만 보여 준다 */
  bornMs?: number;
  /** Phase 13 — comment 말풍선의 10점 만족도 */
  sat?: number;
  /** Phase 13 — comment 말풍선의 매력도 변화 방향 */
  appealDir?: 'up' | 'down' | 'same';
  /** 자원 납품 팝업(`coin` 종류 재사용)의 자원 종류 — 팝업 색을 자원 색으로 칠한다 */
  res?: ResourceKind6;
}

/** Phase 6 — 손님 시뮬레이션 상태 (하루 리셋되는 값 + 누적값) */
export interface GuestSimState {
  guests: IslandGuest[];
  boats: IslandBoat[];
  fx: IslandFx[];
  /** 오늘 하선한 방문객 수 (02:00 정산 · 다음 날 리셋) */
  todayGuests: number;
  /** 누적 방문객 수 (엔딩 조건 5,000명 등) */
  totalGuests: number;
  /** 다음 정기 선박 번호 (0..2 → 10:00 · 14:00 · 18:00) */
  nextRegularIndex: number;
  /** 다음 수시 선박 시각 (게임 분, 오늘 기준) — 없으면 null */
  nextOccasionalMinute: number | null;
  /** 다음 손님 · 배 · 연출 id */
  nextId: number;
  /** 결정적 난수 씨앗 (같은 저장은 같은 손님 흐름) */
  seed: number;
  /** Phase 8 — 섬을 떠난 누적 손님 수 (10명당 쓰레기 1개 발생) */
  exitedGuests: number;
  /** Phase 9 — 오늘 특별 손님이 오는 날인지 (미식가 8% · 인플루언서 5% · 마케팅 초청) */
  todaySpecial: { critic: boolean; influencer: boolean };
  /** Phase 9 — 오늘 특별 손님이 이미 배에 탔는지 */
  specialSpawned: { critic: boolean; influencer: boolean };
  /** Phase 9 — 인플루언서 대만족 바이럴로 다음 배 인원 ×2 가 남은 횟수 */
  viralBoats: number;
  /** 2027-01-02 — 본토 관광객 배회 + 여객선 시간표 */
  mainlandTourists: MainlandTourist[];
  ferry: FerryState;
  /** 2027-01-03 (v2.1.119) — 관광객 수의 약 30% 수준으로 시간에 걸쳐 천천히 생기는 쓰레기 누적 소수 카운터 */
  trashAcc?: number;
}

/** 게임 상태 전체 — `localStorage` 저장 레코드의 `state` */
export interface IslandState {
  time: TimeState;
  resources: ResourcesState;
  island: IslandGrid;
  buildings: Building[];
  /** Phase 7 — 자재 채집 노드 (나무·바위) */
  nodes: ResourceNode[];
  staff: StaffMember[];
  inventory: InventoryState;
  reputation: ReputationState;
  reviews: ReviewEntry[];
  settings: GameSettings;
  /** Phase 6 — 손님 · 배 · 연출 · 방문객 수 */
  sim: GuestSimState;
  /** Phase 8 — 섬 위 쓰레기 (GDD §8-9) */
  trash: TrashItem[];
  /** Phase 8 — 오늘의 식자재 시세 (GDD §8-3) */
  market: MarketState;
  /** Phase 8 — 사과 할인 / 리모델링 데이 (GDD §10-G ①) */
  recovery: RecoveryState;
  /** Phase 8 — 운영 알림 로그 (신선도 폐기 등, 최신이 앞) */
  opsLog: OpsLogEntry[];
  /** Phase 9 — 오늘의 날씨 (GDD §2-2) */
  weather: WeatherState;
  /** Phase 9 — 마케팅 4채널 · 광고비 (GDD §9) */
  marketing: MarketingState;
  /** Phase 9 — 러시 모드 / 손님 급감 (GDD §6-4) */
  flow: FlowState;
  /** Phase 9 — 30초 터치 이벤트 (GDD §10-F ④) */
  touch: TouchState;
  /** Phase 10 — 봉봉 스타 · 특전 · 뉴게임+ 회차 (GDD §10-E) */
  meta: GameMeta;
  /** Phase 10 — 자동 발주 도우미 · 청소 로봇 (GDD §8-9 · §8-10 · §10-G ④) */
  automation: AutomationState;
  /** Phase 10 — Lv.7 군도 (부속 섬 · 다리 · 셔틀 보트). null 이면 아직 군도 아님 */
  archipelago: ArchipelagoState | null;
  /** Phase 13 — 자원 보관함 · 일꾼 · 채취 업그레이드 */
  gather: GatherState;
  /** Phase 13 — 섬 매력도 0~100 (관광객 10점 만족도 ≥6 이면 상승 · <6 이면 하락) */
  appeal: number;
  /** 2027-01-02 — 테이크아웃 카페 운영 상태 (가게 id 별) */
  cafe?: CafeState;
  /**
   * 2027-01-02 — 나무 부두 업그레이드 레벨 Lv.1~6 (기본 Lv.1 + 최대 5회 업그레이드 = Lv.6 MAX).
   * 없으면 1 (옛 저장 호환). 레벨마다 여객선 1회 최대 탑승 인원 +1명 (Lv.1 4명 → Lv.6 9명).
   */
  dockUpgradeLv?: number;
  /** 2027-01-02 — 관광객들이 조경을 지나가며 감상한 누적 점수 (섬 관광 점수에 비례 가산) */
  decorViewed?: number;
}

/** 저장 레코드 — GDD 부록 B `bongbong_saves` 행의 로컬 판 */
export interface IslandSave {
  /** 저장 리비전 — 저장할 때마다 +1 (충돌 판정용, GDD §10-G ⑦) */
  save_version: number;
  /** 상태 스키마 버전 — 상태 모양이 바뀌면 올린다 */
  schema_version: number;
  /** 마지막 저장 시각 (ISO 8601) */
  updated_at: string;
  state: IslandState;
}
