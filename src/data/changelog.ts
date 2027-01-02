/**
 * 앱이 보여 주는 변경이력. public/changelog.json · CHANGELOG.md 와 같은 내용이다.
 * 오래된 버전은 날짜별로 묶어 핵심만 짧게 적는다. 새 버전도 항목은 짧게,
 * 묶음이 길어지면 날짜 묶음으로 압축한다.
 */

export interface ChangelogEntry {
  version: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "v2.1.120",
    date: "2027-01-03",
    title: "봉봉 아일랜드 20시 마감 & 관광객 숙박 vs 페리 귀가 · 주점 4종 · 해수욕장 모래사장 전용 · 페리 창문 승객 · 부두 잔교 확장 · 육지 이탈 수정",
    items: [
      "[Feat] 음식점·카페 20:00 영업 종료 & 대기줄 즉시 해산 — `guests.ts` `FOOD_CAFE_CLOSE_MINUTE=1200`·`FOOD_CAFE_KINDS`(음식점 7 + 카페·베이커리 3)·`isFoodOrCafeShop`·`shopAcceptingOrders` 갱신(20:00 마감·다음 날 06:00 재개장) · `chooseGuestShop(minute)` 20:00 이후 음식점·카페 무조건 제외 · 20:00 에 주문·제조 전 대기줄(queue) 손님은 결제·제조·리뷰 없이 전원 즉시 해산(inside 주문 중 손님은 계속) · 잘못된 마감 악평 리뷰 제거",
      "[Feat] 20:00 관광객 밤 선택(숙박 vs 페리 본토 귀가) — `types.ts` `IslandGuest.nightChoice·nightDecisionDay·nightLodging` · `guests.ts` `NIGHT_DECISION_START=1200`·`LODGING_KINDS=['pension','onsen']`·`isNightDecisionWindow`·`nightStayChance`(최소 50% · 부유·만족도 비례 최대 95%)·`decideNight`·`checkInNightLodging`(체크인 즉시 숙박 매출·숙소 totalSales·숙박 리뷰·예산 차감) · 숙박객은 밤 동안 stay 로 숙소 안에서 쉬고 다음 날 06:00~08:00 기상해 관광 재개(이중 결제·이중 리뷰 없음) · 숙소 없음/숙박료 부족/귀가 선택은 `leave` → 20:00~22:00 부두 승선 → 22:00 본토 귀가 · 펜션·온천 정원 초과 시 귀가 · `storage.ts` 게스트 정규화 호환",
      "[Feat] 🍻 주점 카테고리 신설 — 포장마차(`pojangmacha`)·이자카야(`izakaya`)·바(`bar`)·호프집(`hof`) 4종 추가 (`dummy.ts` SHOPS · `types.ts` BuildingKind/ShopBuildingKind · `storage.ts` · `appeal.ts` DINING_KINDS · `shopStockNames.ts` 재고 프로필 · 4개 언어 i18n · `render.ts` SHOP_LOOKS·간판 픽토그램·붉은 천막/등롱/네온 간판/전구줄 장식 · `IslandSheets.tsx` 건설 7번째 카테고리 `주점` · 22:00까지 영업)",
      "[Feat] 🏖 해수욕장 모래사장 전용 · 가로(4×2)↔세로(2×4) 회전 — `dummy.ts` 크기 4×2 · `build.ts` `dimsFor`·`rectAllSand`·`checkPlacement`/`tryPlaceBuilding(rotated)` + `sand` 오류 · `checkBuildingMove` 모래 검사 · `IslandView.tsx`/`IslandCanvas.tsx` 배치 고스트 ⇄ 회전 버튼 · `render.ts` `drawBeachResort` 목재 데크 상자를 없애고 모래 위에 직접 파라솔·비치 타월·튜브·서핑보드·줄 깃발·안전요원 망루·아치 간판 배치",
      "[Feat] 여객선 창문 승객 실루엣 — `render.ts` `drawFerryWindows`·`drawFerry`: `ferry.passengers` 0명이면 빈 유리창, 탑승 인원에 비례해 창문 안에 사람 머리·어깨 실루엣이 왼쪽부터 차례로 충전(1층 5창문×2자리 + 2층 조타실 선장)",
      "[Feat] 부두 레벨업 잔교(바다 쪽 길목)·정박 데크 확장 — `render.ts` `drawDockUpgrades`: Lv.2~6 바다 쪽으로 뻗는 나무 잔교가 단계마다 길어지고 볼라드·등불·석재 정박 데크·파란 카펫·아치 게이트·어닝·깃발 라인·금색 난간이 더해지는 화려한 정박 공간",
      "[Fix] 관광객 육지 이탈(바다 위 떠다님) 버그 — `guests.ts` `isGuestPositionOnLand`·`clampGuestToLand`: 매 게임분 모든 이동·위치 갱신 뒤 관광객 좌표가 물 타일이면 직전 육지 자리로 복귀(직전 자리도 없으면 가장 가까운 육지로) — 산책·가게 이동·대기줄·귀가·도착·숙박 전 단계 적용(본토 관광객·페리 탑승 순간 제외)",
    ],
  },
  {
    version: "v2.1.119",
    date: "2027-01-03",
    title: "봉봉 아일랜드 부두 변신 연출 · 쓰레기 청소 일꾼 · 6시간 재방문 쿨타임 · SS~D 정규분포 품질 · 해수욕장 · 지형 카테고리 · 관광객 정보 팝업",
    items: [
      "[Feat] 같은 가게 재방문 6시간(360게임분) 쿨타임 — `types.ts` `IslandGuest.shopCooldowns` · `guests.ts` `SHOP_REVISIT_COOLDOWN_MINUTES=360`·`isShopOnCooldown`·`chooseGuestShop` 쿨타임 남은 가게 무조건 제외(다른 가게 없으면 산책) · 이용 완료 시 `shopCooldowns[shopId]=nowAbs+360` · `storage.ts` 정규화 호환",
      "[Feat] 부두 외형 변신 이펙트 — `render.ts` `drawDockEvolve`: 외형 단계(20·40·60·80·100)를 넘을 때 하얀 연기 펌 + 금빛/하얀 반짝 별 스파클(~1.2초) · `IslandView.tsx` `dockEvolveFx` 트리거 · `IslandCanvas.tsx` 전달",
      "[Feat] 🧹 청소 일꾼 업무 — 일꾼 말풍선에 청소 아이콘 추가 · `gather.ts` `assignWorkerToClean`·`patrol`(걸을 수 있는 땅 랜덤 순찰)·`toTrash`(반경 3칸 발견 시 접근)·`sweep`(1.5~2.5초 빗자루질 후 제거) · `render.ts` 빗자루질 모션 · 자원 탭 일꾼 목록 `청소` 표시",
      "[Feat] 쓰레기 생성·리뷰 감점 — 관광객 수의 약 30%(`Math.ceil(n*0.3)`)를 하루 960분에 걸쳐 천천히 생성(`sim.trashAcc` · MAX_TRASH 상한) · `shopOps.ts` `trashReviewPenalty`(0개 0% · `min(0.6, trashCount/40)`) → `appeal.ts` `visitSatisfaction`에서 모든 리뷰 점수 비율 감점",
      "[Feat] 5등급 정규분포 품질 시스템 — 신규 `src/lib/island/qualityGrade.ts` (`SS·A·B·C·D` · `qualityGradeDistribution(lv)` 정규분포 CDF 확률 합 1.0 · 숙련도 Lv.1 μ=2.0[B] → Lv.100 μ=3.1[A~SS] · `rollQualityGrade`·`applyQualityGradeToReview`) · `takeout-cafe` 이용 완료 시 적용(SS→10점 ★5 · D→1점 ★1 · A/B/C는 응대 Lv.100 미만이면 최대 9점) · 카페 시트 생산 능력 아래 등급 확률 미니 표시",
      "[Fix] 해안가 상가 대기줄이 바다에 빠지던 문제 — `layout.ts` `queueSlotsFor`를 걸을 수 있는 육지 타일만 4방향 BFS로 탐색해 최대 20명 전원 항상 육지 위에 서도록 수정(외곽선을 따라 자연스럽게 휘어지는 줄)",
      "[Change] 리뷰/만족 반응 말풍선은 배속과 무관한 현실 시간 1.0초만 표시 — `IslandFx.bornMs` · `guests.ts` `FX_REVIEW_BUBBLE_MS=1000` · `render.ts` 실시간 페이드",
      "[UI] 관광객 탭 미니 정보 팝업 — 맵 위 관광객을 탭하면 보유 현금(K/M + 금화 아이콘)과 현재 관광 만족도 표시(바깥 탭·5초 자동 닫힘)",
      "[UI] 건설 탭 카테고리 개편 — 음식점 · 카페(분리) · 숙박·관광(병합) · 조경·휴식·도로 · 자원채취 · 지형 신설 · 하위 카테고리 상단 칩 이동 · 하단 탭(건설·자원·설정) 일체형 트레이 상단 헤더(제목·✕·뒤로) 제거 · 새 날 시작 토스트 제거 · 초기 카메라 본섬 확대",
      "[Feat] 지형(모래사장) — `build.ts` `beachPaintableTiles`·`beachEraseTiles`·`tryPaintTerrainTile` · `scene.ts`/`render.ts` 모래 타일 금빛 체커 렌더 · 건설 지형 카테고리의 땅 확장하기·땅 지우기·모래사장 만들기·모래사장 지우기 컴팩트 2열 카드(0G)",
      "[Feat] 해수욕장(`beach-resort`) — 숙박·관광 카테고리 · 4×4 평화로운 비치 데크·아치·알록달록 파라솔·비치 타월·튜브·서핑보드 등각 그래픽(`drawBeachResort`) · 관광·휴식·유흥 점수 상승 · 4개 언어 i18n 추가",
      "[Fix] 카페 철거 후 재건설 잔재 제거 — 사용자 신고 \"철거했다가 다시 지었는데 남아 있던데?\": `build.ts` `cleanupAfterDemolish`가 가게 철거 시 `state.cafe.shops[id]`(강화 Lv·해금 메뉴·메뉴별 누적 매출 `menuSales`)와 해당 가게 리뷰(`reviews`)·평판 기록·손님 쿨타임을 함께 삭제 → 재건설하면 Lv.1 · 빈 menuSales · 누적 매출 0 · 리뷰 없음으로 새로 시작",
    ],
  },
  {
    version: "v2.1.118",
    date: "2027-01-03",
    title: "봉봉 아일랜드 카페 웨이팅 강화(최대 20명) · 숙련도 Lv.100 -70% 균등 배분 · 직원 최대 5명(1명당 -5%) · 생산 능력 누적 매출·메뉴별 누적 매출 · 하단 탭 닫힘/열림 통일 · 본토 아파트 출발 & 22시 이후 귀가",
    items: [
      "[Feat] 테이크아웃 카페 웨이팅 강화 — `types.ts` `CafeShopState.waitingLv`(기본 2명 · Lv.1~20) · `cafe.ts` `cafeWaitingCap`(레벨 = 대기 정원, 최대 20명)·`cafeWaitingUpgradeCost`(0G)·`upgradeCafeWaiting`(직원 0명이면 잠금) · `guests.ts` 테이크아웃 카페 대기줄 상한 = `waitingCap`(수용 인원×2 → 웨이팅 정원) · 정원 안 손님 `queueGrace` — 오래 기다려도 대기 감점(waitedMinutes 0)·불만·이탈 없이 얌전히 대기 · 정원이 꽉 찬 뒤 도착한 손님만 기존 이탈·불만 처리 · `shopSheetModel.ts`/`IslandSheets.tsx` 카페 시트 `⏳ 웨이팅 Lv.N · N명` 행",
      "[Change] 명칭 변경 — `요리` → `숙련도`, `직원` → `직원 고용` (카페 시트 행 제목 · en/ja/zh i18n `숙련도`·`숙련도 강화`·`웨이팅`·`웨이팅 강화` 추가)",
      "[Balance] 숙련도 제작 시간 단축 Lv.1 0% → Lv.100 70% 균등 배분 — `cafe.ts` `cafeCookingPct = ((lv-1)/99) × 0.70` (레벨당 약 +0.707%p · 단조 증가) · 시트 표기는 소수 첫째 자리(`-8.5%`) · 최소 제작 시간 하한 유지",
      "[Balance] 직원 최대 5명 · 직원 1명당 제작 시간 -5% — `CAFE_STAFF_MAX=5` · `cafeStaffFactor`: 0명 1.00 · 1명 0.95 · 2명 0.90 · 3명 0.85 · 4명 0.80 · 5명 0.75(최대 -25%) · `shopOps.ts` `staffMaxFor(kind)`(카페 5명 · 다른 가게는 기존 3명) · `HIRE_COSTS` 5칸(0G)",
      "[UI] 직원 고용 행 — 숫자 `1/5` 대신 아랫줄(effectLabel)에 🧑‍🍳 사람 얼굴 아이콘 5칸(현재 인원 진하게 · 빈 자리 흐리게)",
      "[UI] 생산 능력 개편 — 헤더의 `🧑‍🍳 N` 제거, 그 자리에 카페 누적 매출(`누적 매출` + gold 코인 아이콘 + K/M) · 헤더 우측의 중복 누적 매출 슬림 칩 제거 · 해금된 메뉴 카드에 제작 시간 + **메뉴별 누적 매출**(`CafeShopState.menuSales` · `guests.ts` 카페 판매 시 메뉴별 누적 · `storage.ts`/`cafeShopState` 정규화 호환)",
      "[UI] 미해금 메뉴 카드 — 메뉴 이름 아래 코인 판매가(비용) 줄 제거, 해금 버튼의 비용 표시만 깔끔하게 유지",
      "[UI] 하단 탭 바 닫힘/열림 색상·크기 통일 — `index.css` `.isl-dock:not(.is-merged)` 도 `.is-merged` 와 같은 종이 배경 · 46px 탭 버튼 · 30px 아이콘 타일(18px SVG) · 같은 글자색·둥근 모서리 · 활성 탭은 잎(leaf) 초록 강조",
      "[Feat] 본토 관광객 아파트 출발 — `mainland.ts` `mainlandApartmentDoors`(townhouse·hotel 문 앞) · `ferry.ts` `spawnMainlandTouristsForDay` 가 아파트 문 앞에서 스폰해 거리로 걸어 나옴 · `mainlandHomeTarget` 도 아파트 문 앞으로 귀가 · 06:00~08:00 선착장 이동·페리 탑승 유지",
      "[Feat] 본토 22:00~06:00 밤 귀가 — `guests.ts` `isMainlandNight(22:00~06:00)` · 밤에는 본토의 모든 관광객이 `goHome`(아파트 문 앞 도착 시 제거) · 밤에는 새 관광객이 스폰되지 않아 거리가 조용 · 아침 06:00 다시 아파트 문 앞에서 스폰",
    ],
  },
  {
    version: "v2.1.117",
    date: "2027-01-02",
    title: "봉봉 아일랜드 본토 남쪽 끝자리 항구 도시 · 관광객 자유 산책 · 진짜 열대 바다(수심 그라데이션·물결·거품) · 조경 감상 관광 점수 · 조경·휴식 10종 추가 · 일꾼 작업복 규칙 · 테이크아웃 컵 · 가게 건물 개선 · 하단 도크 일체형 패널 · 리뷰 ★5 기본 출발",
    items: [
      "[Feat] 본토를 맵 남서쪽 끝자리로 — `mainland.ts`: 80×80 월드 남쪽 경계(79행)에 맞닿는 반도형 대륙(`MAINLAND_X0=27..X1=52`, `MAINLAND_TOP_ROW=63`, `HEADLAND_CENTER=39.5`) · `mainlandPier` 선착장(요트 정박 `berth=(39.5, shoreY-2.3)`) · `mainlandDecor` 항구 도시(잔교·등대·탑승구·대기 정류장·불라드·가로등·가로수·벤치·스카이라인 8채+양옆 6채·공원) · `mainlandRoadLines` 도로 중심선 · `mainlandPaveKind` 보도/광장/대로/골목 포장 · `mainlandRevealCells` 월드 안 둘레 바다 + 맵 경계 너머 남쪽 바다 안개 밝힘(반경 5)",
      "[Feat] 최대 줌아웃 '홈 뷰' — `IslandCanvas.tsx` `homeViewZoom(cw)=clamp(cw/1500,0.15,0.62)`(390→0.26) · `homeViewCam` 카메라 고정(-229.5,-123.4) → 최대 줌아웃에서 본토 항구가 화면 좌하단 가장자리에 바다와 함께 시원하게 붙는다 · `render.ts` 안개 마스크 확장(OUTER_ISLANDS 재가림으로 미연결 자원 섬 누출 방지)",
      "[UI] 진짜 바다 텍스처 — `render.ts` `drawSea`·`shallowLayer`: 해안 얕은 에메랄드/아쿠아 → 터콰이즈 → 깊은 코발트/네이비 수심 그라데이션 7단 · 사인파 스웰(`SWELLS`)·물결선(`WAVES`, 어두운 그림자선+흰 선)·햇빛 반짝임(`SPARKS`, 타원형) · 해안선 따라 흰 거품(`drawShore`) · 밤에는 기존 조명 틴트와 자연스럽게 어두운 남색 바다",
      "[Feat] 상가를 이용하지 않는 관광객도 섬을 산책 — `guests.ts` `strollWalkableTiles`(걸을 수 있는 타일 풀 1회 수집)·`pickStrollTile`(같은 섬 안 2.5~18칸 무작위)·`sendToStroll`(가게 없음/예산 소진/살 수 있는 메뉴 없음/반응 종료 → 바로 사라지지 않고 산책) · 목적지 도착 뒤 2~5분 짧게 쉬었다가 다시 출발 · 20:00~22:00 승선 창구·22:00 회항 로직은 그대로",
      "[Feat] 조경 감상 → 관광 점수 — `appeal.ts` `DECOR_VIEW_SCORE`(소형 꽃·야자수·벤치 1 · 중형 파라솔·썬베드·석등 2 · 꽃 아치 3 · 분수대·정자 4) · `decorViewScore`·`DECOR_VIEW_RADIUS=2.6`·`sightseeingViewBonus`(누적 감상 ×0.5, 최대 +18) → `sightseeingScore`·3축 게이지·부두 탑승 인원까지 연동 · `guests.ts` 관광객이 걷다가 반경 2.6칸 안 조경을 처음 볼 때만 감상 기록(`decorSeen`·`decorSeenIds`) · `visitSatisfaction` 유흥 가점(`decorBonus`) · `types.ts`/`storage.ts` `decorViewed` 정규화",
      "[Feat] 조경·휴식 개별 아이템 10종 — `types.ts`/`build.ts` `palm`🌴 · `hibiscus`🌺 · `rose`🌹 · `plumeria`🌼 · `parasol`🏖 · `sunbed`🛏 · `stone-lantern`🏮 · `flower-arch`🌸 · `fountain`⛲ · `gazebo`🛕 (모두 테스트 무료 비용 0 · 옛 `tree`/`flowers` 저장 호환 · `legacy` 로 목록에서만 숨김) · `scene.ts` `decor` 프롭 + 석등 밤 불빛 · `render.ts` `drawDecor`(꽃 3종·분수대 물줄기·파라솔·썬베드·꽃 아치·석등·정자 고퀄 등각) · 건설 카테고리 `소품 · 시설` → `조경 · 휴식` · en/ja/zh 번역 추가",
      "[UI] 가게 건물을 더 예쁘게 — `render.ts` `drawShop` 재작성: 시각 높이 1.24배(`shopVisualHeight`, 충돌 발자국 그대로) · 석재 터·기둥·2층 창·화분 상자 · 창틀·창살·유리 반사광·진열 선반 · 나무 문·계단·손잡이 · 스캘럽 줄무늬 차양+그림자 · 처마 돌출 지붕·기와 줄・용마루·굴뚝(연기) · 간판 픽토그램 확대·전구",
      "[UI] 일꾼 작업복 규칙 — `render.ts` `workerOutfitFor`: `toNode·gather·wait·toWarehouse·unload·deposit` 일 때만 자원 복장(벌목꾼·광부·농부·어부), `idle·warm·toCampfire·toPoint` 는 이전 자원이 남아 있어도 항상 기본 복장 · 벌목꾼 팔레트 재조정(벽돌·버건디 플란넬 #8e3b35 + 진청 데님 #354d6b + 차콜 비니 #2c3645 + 가죽 벨트)",
      "[UI] 서 있는 관광객은 가만히 — `render.ts` `drawChar`: 관광객(`guest*`)은 설 때 걷기·기지개·흔들림 없이 정지 자세, 실제 좌표 이동(경로/목표 거리) 중에만 걷기 모션 · `drawProps` 걷기 판정 거리 기준",
      "[Feat] 테이크아웃 음료 컵 — `guests.ts` `DRINK_HOLD_MINUTES=150`·`completeVisit` 에서 구매 시 `holdingDrink`/`drinkUntil` · 부두 도착·만료 시 비움 · `render.ts` `DRINK_CUP_LOOK` 미니 컵(뚜껑·빨대·메뉴 색 americano/cappuccino/latte/ade) 한 손에 들고 가끔 홀짝 · `types.ts`/`storage.ts` 정규화",
      "[Feat] 리뷰 ★5 기본 출발 — `appeal.ts` `REVIEW_BASE_SCORE=10`: 대기 지연·느린 속도·낮은 품질·즐길 거리 부족만큼 감점, 응대/속도/조경 감상 보너스가 상쇄 · `ratingForSatisfaction` 9~10 ★5 · 7~8 ★4 · 6 ★3 · 4~5 ★2 · 1~3 ★1",
      "[Fix] 고객 응대 강화 Lv.100 상한 — `cafe.ts` `CAFE_RESPONSE_QUALITY_PER_LEVEL=0.05`·`CAFE_RESPONSE_QUALITY_MAX=4.95` → Lv.1 0.0 · Lv.20 +0.95 · Lv.50 +2.45 · Lv.100 +4.95 매 레벨 증가 · `IslandSheets.tsx` `bonusLabel` 소수 둘째 자리 표기",
      "[UI] 하단 탭 바+팝업 일체형 카드 — `IslandView.tsx` `isl-dock is-merged` · `index.css` 팝업 상단 둥근 모서리 → 점선 구분선 → 탭 바(같은 종이 배경, 틈 0px, 전체 45dvh 이내) · 건설/조경/자원 목록 슬림 2열 그리드(패딩 5~7px, 간격 6px, 이모지 30px, 이름 12px)",
      "[Fix] 저장고 납품 시 불룩 커지던 스케일 바운스 제거(`render.ts` drawProps) — 건물 본체는 고정 크기, 링 반짝임·코인 팝업만 유지",
    ],
  },
  {
    version: "v2.1.116",
    date: "2027-01-02",
    title: "봉봉 아일랜드 카페 응대→리뷰 만족도 · 커피머신 제거 · 버튼 무반응 수정 · 팝업 40dvh · 손님 20시 승선 · 섬 만족도 3축(휴식·식사·관광) · 간판 픽토그램 · 야자수 · 열대 꽃 · 자연 그림자",
    items: [
      "[Fix] 카페 버튼 무반응 — `ShopSheetTemplate.tsx`: 잠금(직원 0명)·MAX·코인 부족 행을 네이티브 `disabled` 대신 소프트 비활성(`aria-disabled`·`data-tpl-soft-blocked`)으로 두고 탭하면 `CafeShopSheet` 핸들러가 이유 토스트(“직원을 먼저 고용해 주세요”·“최고”·“코인이 부족해요”·“직원 가득 참”)를 띄운다",
      "[Feat] 고객 응대 강화 = 리뷰 만족도 — `cafe.ts` `cafeResponseBonus`(Lv.1~100 · 레벨당 +0.25 · 상한 +4.0 · Lv.17 도달) · `appeal.ts` `visitSatisfaction` 품질 점수에 테이크아웃 카페 `responseLv` 보너스 · 카페 시트 응대 행 `💬 응대 Lv.N ★ +0.X` 표기(×N 동시 주문 표기 제거) · `shopSheetModel.ts` response `value`/`nextValue`",
      "[Change] 커피머신 제거 — `CafeShopSheet` 머신 행 삭제(직원·요리·응대 3행) · `cafe.ts` `cafeParallelSlots(staffCount)` = `Math.max(1, staffCount)` · `cafeSlotsFor` 직원 수 기준 · 옛 저장 `machines` 필드는 보존·정규화(`cafeShopState`) · `shopSheetModel.ts` machine 모델 제거",
      "[UI] 팝업 40dvh · 컴팩트 — `.isl-tray` 계열 전체 `max-height: 40dvh`(390×844 실측 337.6px) · 카페 시트 헤더 8px·섹션 5px·행 26px·line-height 1.18 · 누적 매출을 헤더 우측 슬림 칩(22px)으로 옮겨 직원·요리·응대 3행이 스크롤 없이 한눈에",
      "[Feat] 손님 20:00 승선 — `types.ts` GuestPhase `stroll` · `guests.ts` `ISLAND_BOARDING_START=1200`·`isIslandBoardingWindow`: 예산 소진·불만·일정 종료 손님은 08:00~20:00 섬을 산책(`stroll`), 20:00~22:00 창구에 부두로 가 즉시 승선(섬 목록 제거 + `ferry.passengers += 1`), 예산이 남은 만족 손님은 계속 관광 · 22:00 정시 회항(남은 귀가 손님 마저 태움) · `FerryState.toUnload` 로 하선 대기와 귀가 승객 분리 · `storage.ts` normalizeFerry·isGuestPhase · `render.ts` 산책 걷기 모션",
      "[Feat] 섬 만족도 3축(휴식·식사·관광) — `appeal.ts` `diningScore`(식음료 리뷰 만족도 · 미이용 0)·`restScore`(펜션·온천·목욕탕·벤치·모닥불)·`sightseeingScore`(박물관·전망대·빠지·식물원·스키장·기념품점·조경·축제) → `appealAxes` 총점 = 세 축 평균(반올림) · `dock.ts` `islandAppealScore`·`islandAppealStats(state).axes`·`dockPassengerRange`(부두 정원 [min,max] 연동 유지) · 상단 HUD 매력도 게이지 탭 → 3축 팝오버(`.isl-appeal-pop`·`data-appeal-popover`)",
      "[UI] 건물 간판 픽토그램 — `render.ts` `drawSignPictogram`: 간판의 점 3개 장식 제거 → 건물 종류별 미니 그림(카페=컵·빨대 · 드립커피=원두 · 베이커리=빵 · 샌드위치=세모 샌드위치 · 한식=밥그릇 · 삼겹살=꼬치 · 소고기=스테이크 · 중국집=탑 지붕 · 일식=초밥 · 양식=접시·포크 · 기념품=선물상자 · 목욕탕=욕조 · 온천=연못·김 · 펜션=침대·별 · 전망대=돔·별 · 박물관=기둥 · 빠지=파라솔 · 식물원=꽃 · 스키장=산 · 마케팅 오피스=확성기 · 저장고=나무상자) + 간판 내곽선·리벳 · 창문 유리 하이라이트·차양 밑선·지붕 능선 하이라이트",
      "[UI] 야자수 조경 — `scene.ts` 조경용 `tree` → `palm`(채취용 wood 노드는 그대로) · `render.ts` `drawPalm` 재작성(살짝 휜 베지어 마디 기둥 5링 · 잎 9장 · 코코넛 3개 · 잎사귀 그림자)",
      "[UI] 열대 꽃 — `render.ts` `drawFlowerCluster`·`PETAL`: 코랄·핫핑크 히비스커스 / 노란 중심 크림 플루메리아 5장 꽃잎·수술대 + 짙은 열대 잎 3~4장(잡초 같은 줄기·점 제거)",
      "[Fix] 벤치 그림자 — `render.ts` `isoBoxShadow`: `drawBench`·부두 대기 벤치의 동그란 타원 그림자 → 등각 발자국(`boxCorners`)을 따라가는 얇고 부드러운 두 겹 그림자"
    ],
  },
  {
    version: 'v2.1.115',
    date: '2027-01-02',
    title: "봉봉 아일랜드 코인 아이콘 통일 · 투명 HUD(우상단 자원 세로 열) · 아이콘 도크 탭 · 카페·모닥불 시트 텍스트 최소화 · 테스트 무료화 · 배속(1/2/4/10×) · 팝업 50% · 여객선 하선/06:00 승선 · 본토 카메라 · 자원별 일꾼 복장 · 관광객 3계층(보유금·외형) · 건물 이름 라벨 제거",
    items: [
      "[Fix] 코인 아이콘 통일 — `ShopSheetTemplate.tsx`·`IslandSheets.tsx` 의 `🪙` 이모지를 상단 HUD 와 같은 `<ResourceIcon kind=\"gold\" />` 로 교체(카페 누적 매출·메뉴 판매가·직원 고용·요리/응대 강화·커피머신·미해금 해금 버튼, 나무 부두 업그레이드, 모닥불 인력 고용, 자원 탭 채취·인력 강화, 건설 비용 열) · 버튼 안 `inline-flex` 정렬(`gap: 3px`) · 390×844 넘침 0",
      "[UI] 상단 HUD 투명 개편 — 배경·박스 없는 HUD: 좌상단 날짜·시간 + 섬 매력도 슬림 게이지(`role=progressbar`) + 방문객/일꾼, 우상단 자원 수치(코인·목재·돌·철광석) 세로 일렬(`.isl-hud-clean`·`.isl-hud-left`·`.isl-hud-rescol`·`.isl-hud-resitem`, text-shadow·아이콘 drop-shadow 로 밝은 잔디·밤 하늘 가독성) · 별도 `gold` 자원 이미지는 HUD 에 표시하지 않음(코인 SVG 1칸뿐)",
      "[UI] 하단 도크 탭 아이콘화 — `.isl-action` 시각 글자 라벨 제거, 46px 아이콘 타일·28px SVG, `aria-label`·`title`·`data-dock-tab` 유지",
      "[UI] 카페 시트 텍스트 최소화 — `ShopSheetTemplate.tsx`: 누적 매출 = 코인 SVG + 숫자(라벨은 aria-label) · 생산 능력 헤더 `🧑‍🍳 N`(`data-cafe-staff-count`) · 메뉴 `⏱ 1초` + 코인 가격 · 강화 행 아이콘 + 짧은 이름(직원·요리·응대·머신) + `Lv.N`/짧은 수치(`-15%`·`×2`·`+`) + 코인 0 · 미해금 흐린 메뉴 아이콘 + 🔒 + 코인 가격 버튼 · 리뷰 토글 `★ 평점 (건수) ▾` · i18n en·ja·zh `요리`·`응대`·`머신` 추가",
      "[UI] 모닥불 시트 아이콘화 — `BuildingSheet` 큰 아이콘 버튼 2개: 👷 + 코인 0(인력 고용) · 🔥 + ↔(모닥불 이동), `aria-label`·`title` 유지 · `.isl-campfire-big` 스타일",
      "[Change] 테스트용 무료화 — 모든 건설·업그레이드 비용 0: `build.ts`(`buildCost`·`scaledBuildCost`·`landTilePrice`) · `cafe.ts`(메뉴 `unlockCost` 0·커피머신 0·요리/응대 강화 0) · `shopOps.ts` `HIRE_COSTS` 0 · `dummy.ts` `skillUpCost` 0 · `dock.ts` `DOCK_UPGRADE_COSTS` 0 · `gather.ts` `WORKER_HIRE_COSTS`·`GATHER_SPEED_COSTS`·`GATHER_UPGRADE_COSTS` 0 — MAX 잠금·직원 0명 강화 잠금은 유지",
      "[Feature] 배속 버튼 — 우상단 자원 열 아래 `1×→2×→4×→10×` 순환(`clock.ts` `GAME_SPEEDS`·`nextGameSpeed`·`withSpeed`·`gameMinutesForRealMs(speed)` · `useIslandGame.ts` tick · `storage.ts` `normalizeTime` speed 허용 · `IslandView.tsx` `.isl-speed-fab`, 2× 이상 강조 · 실제 시계·채취·채취·리뷰·여객선 흐름에 반영)",
      "[Change] 팝업 높이 제한 — `.isl-tray` 계열(일반·자원·노드·카페·shop-tpl·build·preview) `max-height: 50dvh` + 본문 내부 스크롤(390×844 기준 422px 이하)",
      "[Fix] 여객선 — 본토 도착 시 승객 전원 하선(`ferry.passengers` 0) 후 `goHome` 관광객이 도시 건물로 2.4칸/초 귀가·도착 시 제거(`ferry.ts` `mainlandHomeTarget` · `guests.ts` · `types.ts` `MainlandTourist.phase 'goHome'` · `storage.ts` `normalizeTourist`) · 본토 승선 06:00 시작(`FERRY_BOARDING_START=360`)·08:00 출항 · 출항 후 선착장 대기(`atPier`/`toPier`) 0(남은 손님 `goHome`) · 다음 날 06:00 재승선",
      "[Change] 격자무늬는 건설 중에만 — `render.ts` `drawIslandBase(showChecker)`: 평소 잔디 단색, `buildGrid`(배치·이동·땅 선택)일 때만 체커+격자 · `IslandCanvas.tsx` `buildGrid = !!L.tool` · 캐시 키에 buildGrid 포함",
      "[Fix] 최대 축소 시 본토 잘림 — `IslandCanvas.tsx` `contentWorldBounds`·`contentFitZoom`·`zoomMin`(본섬+해협+본토 항구 도시 기준) · 최소 줌에서 콘텐츠 중앙 정렬(390×844 에서 섬·해협·본토 전체가 잘림 없이)",
      "[Change] 맵 건물 이름 텍스트 제거 — `render.ts` `drawShop` 간판 글자 제거(간판 판·장식 그림은 유지) · 선택 건물 이름표 `drawNameplate` 제거 — 상점·저장고·창고 등 모든 건물(이름은 건물 탭 시 여는 시트 헤더에만)",
      "[Feature] 일꾼 자원별 복장 — `render.ts` `workerOutfitFor`·`WORKER_LOOKS`: wood 벌목꾼(빨간 플란넬 체크 + 짙은 비니) · stone/iron/gold 광부(남색 작업복 + 노란 안전모, 철·금은 헤드램프) · veggie 농부(초록 멜빵 + 밀짚모자) · fish 어부(파란 조끼 + 버킷햇) · warm/idle 기본 일꾼 복장 · 담당·운반 자원에 따라 이동·채취·운반 중 일관 유지",
      "[Feature] 관광객 보유금 3계층 — `ferry.ts` `rollGuestBudget`: 거지/알뜰 15%(0~2,500G) · 일반 70%(3,000~14,500G) · 부자/큰손 15%(15,000~50,000G) · `guests.ts` `chooseGuestShop(budget)` 예산에 맞는 가게만(카페는 살 수 있는 해금 메뉴, 그 외는 기본가 이상) · 입장 시 살 수 있는 메뉴/기본가 확인, 못 사면 주문 없이 조용히 귀가(불만 리뷰 없음) · 만족하면 남은 예산 안에서 여러 번 소비, 부자라도 불만족이면 잔액 남기고 즉시 귀가",
      "[Feature] 관광객 계층별 외형 — `render.ts` `guestTierOf`·`guestVariant`·`tierLook`: 거지/알뜰(수수한 회색·갈색 옷차림, 천 보따리, 모자 없음) · 일반(기존 파스텔 여행객 룩) · 부자/VIP(네이비·버건디·크림 코트, 선글라스, 작은 금빛 왕관, 금빛 쇼핑백) — 본토 관광객·섬 손님 공통",
    ],
  },
  {
    version: 'v2.1.114',
    date: '2027-01-02',
    title: "봉봉 아일랜드 공통 건물 시트 템플릿(테이크아웃 카페 적용) · 재고/온기 제거 · 초기 리뷰 0 · Lv.100 통일 · 부두 업그레이드·여객선 인원 배지·섬 매력도 게이지",
    items: [
      "[Feat] 공통 건물 팝업 템플릿 — `src/components/island/ShopSheetTemplate.tsx`(헤더 아이콘·이름·철거/✕ → 핵심 지표 → 생산 능력 → 직원·강화 → 미해금 메뉴 → 기본 접힘 리뷰 토글) + 순수 모델 `src/lib/island/shopSheetModel.ts`(`buildCafeShopSheetModel`·`shopSheetReviews`). 이번 브랜치에서는 `테이크아웃 카페`(`CafeShopSheet`)에만 연결하고 나머지 18종은 기존 팝업 유지",
      "[Change] 테이크아웃 카페 시트 개편 — 상단 `누적 매출` K/M 강조 · `생산 능력`에 `직원 N명`과 해금된 메뉴만 활성 카드(실제 제작 시간 초 — 직원 수·요리 숙련도 실시간 반영) · `직원 · 강화`에 직원 고용·요리 숙련도 강화(Lv.1~100 MAX)·고객 응대 강화(Lv.1~100 MAX)·커피머신 추가(수량·추가 버튼만) · `미해금 메뉴`는 해금 안 된 메뉴만 잠금 카드 + 해금 비용(K/M) + [해금] 버튼(코인 부족 시 비활성) — 해금 즉시 위 `생산 능력`으로 이동하고 구역에서 빠지며 모두 해금되면 구역 숨김(`해금됨` 배지 없음) · `리뷰 보기 (N건)` 기본 접힘 토글 바 · 대기 인원·동시 제조·원두·음료·재료 카드·온기 표시 없음",
      "[Remove] 재고 기능 전면 삭제 — ShopSheet/CafeShopSheet 의 재고 게이지·신선도·등급별 구매·품절 안내 제거, `guests.ts` 재고 소모·품절 헛걸음 분기 제거(재고 0이어도 기본 등급으로 정상 주문·판매, 영업 종료 거절만 유지), `soldOutShopIds`/`isShopSoldOut` 항상 빈 목록·false(맵 품절 팻말 `drawSoldOutSign` 제거), `automation.ts` 자동 발주 실행 중단, `rollDayChange` 신선도 폐기·`opsLog` 생성 중단, 마케팅 준비 경고·SNS 문구에서 재고/온기 제거, 하루 전환 시 폐기·식자재 시세 토스트 제거(`새 날 시작`만)",
      "[Change] 건물 초기 리뷰 0건 — `selectors.ts` `shopReviewStats`(실제 리뷰 건수·평균)·`shopRating`(실제 리뷰 평균만, 0건이면 0)·`formatRating`(0 → `—`), `shopOps.ts` `recentShopReviewRating`, `initialState.ts` `reputation.shops: {}`, `guests.ts` `recordReview` 가 실제 리뷰 평균으로 갱신 — 가짜 초기 별점·시드 리뷰 없음",
      "[Change] 강화 레벨 Lv.100 MAX 통일 — `cafe.ts` `CAFE_LEVEL_MAX=100`(요리 숙련도 % 단축은 90% 로 수렴, `cafeCookUpgradeCost`/`cafeResponseUpgradeCost` 코인 비용 곡선, 제작시간 최소 0.15초 클램프), `gather.ts` `MAX_GATHER_LEVEL=100`(채취시간 Lv.1 10초 → Lv.5 2.5초 → Lv.100 최소 0.5초 클램프, 운반량·이동속도 완만 연장), `upgrades.ts` `UPGRADE_LEVEL_MAX=100`, Lv.100 에서 `MAX` 표시·추가 강화 비활성",
      "[Feat] 나무 부두 업그레이드 — `src/lib/island/dock.ts`(`dockUpgradeLv` Lv.1~100 · 업그레이드 최대 99회 · 코인 단일 비용 `DOCK_UPGRADE_COSTS` 2.5K→약 9.8M · 여객선 최대 탑승 인원 `4 + (lv-1)`명, Lv.100=103명) · `BuildingSheet` 부두 카드(Lv·업그레이드 n/99·여객선 정원·[부두 업그레이드] 버튼·MAX 잠금) · `storage.ts` `dockUpgradeLv` 정규화(옛 세이브 기본 Lv.1)",
      "[Feature] 부두 업그레이드 단계별 외형 — `render.ts` `drawDockUpgrades` 6단계(1~19 소박한 나무 부두 / 20~39 난간·구명튜브·밧줄 말뚝 / 40~59 랜턴 기둥(밤 점등)·차양 / 60~79 석조 기초·벤치·화분 / 80~99 여객선 터미널 지붕·깃발·표지판 / 100 그랜드 터미널 아치·등대풍 상단 조명·깃발 라인·석재 프롬나드) · `dockVisualTier` · `sceneKey`·`IslandCanvas`·`IslandView` 에 `dockUpgradeLv` 전달",
      "[Feature] 여객선 탑승 인원 숫자 배지 — `render.ts` `drawFerryPassengerBadge`(배 위 남색 캡슐·흰 테두리·흰 숫자, `fs.passengers > 0` 일 때만, 0명은 숨김, 하선하며 실시간 감소) · `IslandCanvas` `data-ferry-badge` · 본토 대기 관광객 머리 위 순번 말풍선(`drawQueueNoBubble`) 제거",
      "[Change] 본토 승선 규칙 — 여객선이 본토 정박 중(`ferry.phase === 'mainland'`)이고 부두가 있으면 선착장에 도착 즉시 정원 한도 내에서 승선(`ferry.passengers += 1`, `mainlandTourists` 에서 즉시 제거), 출항은 08:00 그대로 · 정원 초과 대기 인원은 다음 배 대기 · 본토 대기줄 시각 표시 최대 12명(`MAINLAND_VISIBLE_MAX`)",
      "[Change] 숫자 단위 통일 — `format.ts` `compactNumber` 1,000 이상 K · 1,000,000 이상 M(소수 첫째 자리 내림, `.0` 제거: 999→999 · 1K · 2.5K · 100K · 1M) — 카페 해금 비용·강화 비용·누적 매출·HUD·부두 비용 공통 적용",
      "[Change] 건설 탭 자원채취 카테고리 — 모닥불(`campfire`)과 땅 확장하기(`LandSection`)를 `자원채취` 로 이동(중복 노출 없음 · 별도 `땅 사기` 카테고리 제거)",
      "[Remove] 온기 값 표시 제거 — 마케팅 사무실 보유 코인 줄, 펜션 아침 리뷰 조건 문구, 30초 터치 이벤트 토스트에서 온기 표시 삭제(내부 `resources.warmth`·세이브 호환 유지)",
      "[Feature] 섬 매력도 점수 · HUD 게이지 — `dock.ts` `islandAppealStats`·`islandAppealScore`(관광객 실제 리뷰 평균 ★1~5 → 0~100점 환산, 리뷰 0건이면 0점) · IslandView 상단 HUD `is-appeal` 칩을 0~100% 프로그레스 게이지(`role=progressbar`·`data-appeal-gauge`·`data-appeal-fill`·`data-appeal-num`)로 교체(라이트·다크 대비, 리뷰 0건 빈 게이지) · 그 값이 오를수록 부두 승객 구간이 올라감",
      "[Change] 부두 레벨별 탑승 인원 [min,max] 구간 · 매력도 연동 — `dock.ts` `dockPassengerRange`(max = 4+(lv-1) · baseMin = max(1, floor(max×0.25)) · min = lerp(baseMin, max, appealFactor) · expected) · `rollFerryPassengerTarget`·`ferrySpawnCount`(구간 안 결정적 추첨, 본토 대기줄 시각 표시 최대 12명) 로 본토 관광객 스폰 인원 결정 · 부두 시트에 `섬 매력도 N점`·`예상 탑승 인원 min~max명` 표시",
    ],
  },
  {
    version: 'v2.1.113',
    date: '2027-01-02',
    title: "봉봉 아일랜드 여객선 1일 1회(08:00 출항 · 22:00 회항) · 옛 랜덤 배 제거 · 등속 항해 · 본토 항구 도시·선착장 대기줄 · 관광객 걷기 보간 · HUD 여객선 칩·쓰레기 청소 말풍선 제거",
    items: [
      "[Fix] 여객선 단일 체계 — guests.ts 옛 랜덤 배(`simBoats`) 스폰·운항 루프(정기·수시 배·여객선·수상비행기·열기구·크루즈) 제거, `sim.boats` 항상 빈 배열(storage.ts normalizeSim·normalizeBoat 제거, 옛 세이브는 빈 배열로 정규화) — 부두가 있어도 여객선(`sim.ferry`) 딱 1척만 운항. 부두 0개면 배 0척·운항 0회 유지, 부두 철거 시 운항 중이던 여객선 즉시 회수",
      "[Change] 여객선 시간표 하루 1회 왕복 — ferry.ts `FERRY_MAINLAND_DEPARTURE` 480(08:00) · `FERRY_ISLAND_DEPARTURE` 1320(22:00) · `FERRY_MAINLAND_DEPARTURES=[480]` · `FERRY_ISLAND_DEPARTURES=[1320]` (08·12·16·20 4회·정박 12분 제거) · 08:00 본토 출항 → 섬 도착 후 1명/게임분 하선(`chooseGuestShop`·`rollGuestBudget`) → 22:00까지 섬 항구 정박 → 22:00 회항 → 다음 날 08:00까지 본토 정박 · storage.ts `normalizeFerry`·`normalizeTourist` 새 시간표로 정규화 · i18n en·ja·zh `{time} 출항`/`{time} 회항` 키 갱신",
      "[Change] 상단 HUD 여객선/항구 시간표 칩 제거 — IslandView.tsx `ferryChipText`(`⛴ 08:00 출항`·`⛴ 22:00 회항`·`⛴ 항해 중`, `data-hud-info=\"ferry\"`) 표시 삭제 (여객선 08:00/22:00 운항 로직은 그대로)",
      "[Fix] 여객선 항해 움직임 — ferry.ts `ferryVisualPosition(ferry, extraMinutes, boatDock, boatFar)` 하나로 render·IslandCanvas dataset 위치 통일(정박=접안 자리, 항해=`boatRoutePointAt` 호길이 비율 1 - timer/duration + extra/duration) · 항해 시간 `round(항로 길이 / 1.5칸/초 × 10)` 게임분(항로 11.29칸 → 75게임분 = 현실 7.5초, 실효 1.51칸/초) · render.ts `ferryDisplay` 40ms 지수 스무딩(`smoothWalkStep`, `FERRY_SPEED_TILES_PER_SEC`)으로 프레임 끼임 때 extraMinutes 보정 스냅 제거 · 여객선 스프라이트 `boatM` 고정·정적 배 소품(`kind:'boat'`) 제거",
      "[Fix] 본토 관광객 배회 복구 — guests.ts `quiet` 판정이 관광객 개수만 비교해 손님이 없을 때 본토 관광객 이동이 버려지던 버그 수정(id·gx·gy·tx·ty·phase·timer·seed 비교) · 부두(`hasDock`)가 없어도 관광객 유지(승선·출항만 부두 있을 때) · `wanderSpot`을 `mainlandTop` 기반 실제 본토 육지 안으로 제한 · `spawnMainlandTouristsForDay`는 출항 시각이 지난 날은 스폰하지 않음 · 출항 직후 다음 날 손님 4명 재스폰",
      "[Fix] 관광객 걷기 순간이동 — render.ts 손님·본토 관광객 표시 좌표를 motion.ts `smoothWalkStep(cur, target, dt, 속도, 3칸)` 40ms 지수 스무딩으로 보간(기존 frameDt×`GUEST_TILES_PER_GAME_MINUTE`×3 상한 0.72칸/초 버그 제거, 3칸 이상 벌어지면 스냅) · IslandCanvas `dataset.guestGrid`·`touristGrid`에 표시 좌표 노출 · `walkDisplaySnapshot`에 ferry 표시 위치 포함",
      "[Feature] 본토 항구 도시 — mainland.ts `mainlandPaveKind`: 해안 산책로(해안선 2칸 띠) · 하버 애비뉴(행 75~76·열 34~45) · 센트럴 스트리트(열 38~41·행 72~74) · 광장(열 37~42·행 69~71), 모두 잔교 축 39.5열 좌우 대칭 격자 · scene.ts `cityPromenadeA/B`·`cityPlazaA/B`·`cityPaveA/B`·`cityRoad`·`cityRoadLine` Path2D(본토 타일은 잔디·풀숲·모래점 제외) · render.ts `drawIslandBase` 석재·베이지·슬레이트 톤 바닥 + 도로 중앙 점선 · 꾸밈: 남쪽 스카이라인 건물 8채(정확히 2칸 간격·좌우 대칭 `townhouse`·`shop`·`hotel`·`terminal`·`terminal`·`hotel`·`shop`·`townhouse`), 센트럴 스트리트 양옆 4채(`shop`·`townhouse`·`townhouse`·`shop`, 행 74.5), 가로등 10개(산책로 6=해안선+0.9칸·애비뉴 보도 4=2칸 간격), 가로수 4·벤치 4·볼라드 8(광장 남쪽 경계), 여객선 대기 정류장(캐노피·벤치·⛴ 표지판), 탑승구 아치(`⛴ FERRY`) · render.ts `drawCityBlock`(석재 줄눈·창문 격자·파라펫·차양·간판·터미널 유리창·창고 미닫이 문·옥상 물탱크/공조기/환기구) · `drawCityLamp` · `drawFerryShelter` · `drawBoardingGate` · `drawBollard` · `drawQueuePad` · scene lights에 가로등·정류장 불빛 추가 · 옛 언덕(`hill`) 꾸밈 배치 제거",
      "[Feature] 선착장 대기줄 — ferry.ts `mainlandPierSpot`이 잔교 앞 산책로에 1렬 4명(`MAINLAND_QUEUE_STEP` 0.62칸, 가운데 = 잔교 중심 39.5열)·5번째부터 2렬(0.56칸 뒤) · render.ts 바닥 대기 구역 점선·발자국 표시(`drawQueuePad`, 깊이 -0.6) + `atPier` 관광객 머리 위 줄 순번 말풍선(`drawQueueNoBubble`, 1~4) · 08:00 출항 시 줄 순서대로 승선",
      "[Remove] 쓰레기 청소 말풍선 — IslandView.tsx `handleTrashTap`의 `쓰레기 청소 · +{coin}G · 온기 +{warmth}` 토스트 제거(청소 효과음·+2G·온기 +1 반영은 유지)",
    ],
  },
  {
    version: 'v2.1.112',
    date: '2027-01-02',
    title: "봉봉 아일랜드 테이크아웃 카페 개편 · 본토 관광객·여객선 시간표 · 만족도 기반 예산 소비 · 모닥불 자리·시트 · 본토 거리",
    items: [
      "[Feature] 테이크아웃 카페 전용 시트 — 직원 카드(고용 · 요리 숙련도 강화 Lv.1~5 0/15/28/40/50% 단축 · 고객 응대 강화 Lv.1~5 동시 주문 1~5건, 직원 0명이면 둘 다 잠금 + \"직원을 먼저 고용해 주세요\") · 커피머신 카드(현재 N대 · [커피머신 추가] 40,000G · 최대 5대) · 메뉴 4종 해금(아메리카노 2,500G 기본 2.0초 · 카푸치노 3,500G 100,000G 3.0초 · 카페라떼 4,000G 200,000G 4.0초 · 에이드 4,000G 300,000G 2.0초) — 기존 3축 스킬·회복 액션 등 다른 가게 강화 항목은 카페 시트에서 제거 (cafe.ts 신규 · IslandSheets CafeShopSheet · IslandView 핸들러)",
      "[Feature] 카페 제작 시간 현실시간 공식 — 기본 × 직원 배율(0명 ×1.0 · 1명 ×0.5 · n명 ×0.5×0.8^(n-1)) × (1 - 요리 숙련도 %) · 동시 제조 슬롯 = min(고객 응대 동시 주문 수, 커피머신 대수)로 여러 잔 병렬 제조 · 해금 메뉴 중 예산으로 살 수 있는 메뉴를 주문해 메뉴 판매가 그대로 매출·누적 매출(totalSales)·코인 적립",
      "[Feature] 테이크아웃 카페 직원 고용·요리 숙련도 강화·고객 응대 강화·커피머신 대수·메뉴 해금을 Building 인스턴스별로 완전 개별 저장(state.cafe.shops[buildingId]) — 카페 2채를 지어도 서로 영향 없음 · 스키마 v12 마이그레이션(옛 v11 저장 좌표 유지, 카페·여객선 기본값 보충)",
      "[Feature] 본토 관광객 배회 + 여객선 시간표(항구(부두) 1개 이상일 때만 운항) — 본토 선착장 둘레를 고정 속도로 배회하다 출항 시각이 가까워지면 선착장에 모여 승선 · 본토 출발 08:00·12:00·16:00·20:00(4시간 간격) → 고정 속도 항해 → 섬 항구 하선 → 도착+정박 12분 뒤 귀가 관광객 승선 → 본토 회항 · HUD에 다음 출발 시각 칩(예: ⛴ 09:47 / 항해 중) · 항구 0개면 배 0척·운항 0회 (ferry.ts 신규 · guests.ts · render.ts · IslandCanvas · IslandView)",
      "[Feature] 만족도 기반 예산 소비 — 관광객마다 3,000~15,000G 예산을 들고 방문, 만족(😍/😐)하면 남은 예산으로 살 메뉴가 없을 때까지 카페에서 계속 소비하고, 불만(😤 — 긴 웨이팅·품절·만족도 기준 미달)이면 돈을 더 쓰지 않고 바로 항구로 가 여객선을 타고 떠난다 · 카페 영업 종료/품절/예산 부족 시 주문 없이 귀가 · 항구 도착 관광객은 여객선 출항 시각에 승선",
      "[Change] 배·관광객 이동을 고정 현실시간 속도(월드 칸/초)로 — 여객선 항해 1.5칸/초(항해 시간 = 경로 길이 / 속도, 감속·가속 이징 제거) · 관광객 걷기 2.4칸/초(지형·돌길과 무관한 고정 속도, render 보간도 동일)",
      "[Change] 본토를 섬들에서 더 멀리 — mainland.ts MAINLAND_X0 27·MAINLAND_X1 52(실제 육지 30~49열) · 해안선 66~79행 · 남서 숲섬·남동 황금섬과 각 12칸, 본섬과 14칸 바다 간격 · 본토 선착장 접안 자리(39.5, 63.7)·PATH·등대·꾸밈·안개 밝힘·항로 물길을 새 위치로 갱신(80×80 월드·기존 저장 좌표 그대로)",
      "[Fix] 모닥불 자리 — 등각(마름모) 화면 기준 12시 맨 위 꼭짓점 (-r,-r)부터 시계방향(12시→3시→6시→9시)으로 campfireSeatCandidates 정렬 · campfireSeatsFor 는 실제로 도착해 불을 쬐는(warm) 일꾼만 자리를 차지(이미 앉은 자리 유지·재배치 없음), 이동 중인 일꾼은 모닥불에 가까운 도착 순으로 빈 자리를 배정해 안쪽 자리를 미리 예약하지 않음 · 모닥불 뒤쪽(12시 방향) 자리 일꾼은 모닥불에 가리지 않게 깊이 보정",
      "[Change] 모닥불 시트에서 👷 인력 숫자 표시 제거 — 👷 인력 고용 · 10G · 🔥 모닥불 이동 · 우상단 철거 버튼(확인 단계)만 유지",
      "[Change] 저장고 납품 팝업을 금광석·텃밭 채소·낚시 물고기 모두 [공통 코인 아이콘 drawResourceGlyph('coin')] + +N 한 세트로 통일(흩날리는 다코인 drawRisingCoins 없음) · i18n en·ja·zh 31키 추가",
    ],
  },
  {
    version: 'v2.1.111',
    date: '2027-01-02',
    title: '봉봉 아일랜드 테이크아웃 건물 옆 사람 제거',
    items: [
      '[Remove] 테이크아웃 카페 옆에 고정으로 서 있던 바리스타 캐릭터 소품 제거 — 다른 건물처럼 건물만 표시',
    ],
  },
  {
    version: 'v2.1.110',
    date: '2027-01-02',
    title: "봉봉 아일랜드 저녁 프레임 최적화 · 저장고 납품 모션 · `+숫자` 팝업 · 본토 좌측 하단 · 모닥불 시계방향 링 · 건설/가게 UI 정리",
    items: [
      "[Fix] 저녁·심야 프레임 드랍 최적화 — render.ts 조명을 밴드별 오프스크린 텍스처 캐시(`lightTex`)로 바꿔 곱하기 틴트 · 스크린(하늘 글로우+은하수) · 어스름+비네트 3층을 `drawImage`+`globalAlpha` 로만 얹음 · 방사형 불빛은 색별 스프라이트(`glowSprite`), 달은 `moonSprite` 로 1회 구운 뒤 스케일·알파 · 390×844 실측 저녁 19.76→17.1ms(p95 33.4→16.8), 심야 21.5→17.1ms(46.5→58.7fps), 새벽 20.0→16.7ms (조명 색·등불·달빛·반딧불 분위기 유지)",
      "[Fix] 자원 저장고 납품 모션 — gather.ts `UNLOAD_MINUTES`(4게임분=현실 0.4초) `unload` 단계 추가(저장고 사방 인접 칸 도착 → 잠깐 내려놓기 → 자원 증가·팝업 → 노드 복귀) · motion.ts `unloadPose`(고개 숙임·팔 뻗음·상자 축소·슬라이드·반짝임) · render.ts drawWorker unload 자세(상자가 툭 사라지지 않고 작아지며 저장고로 쏙) + 저장고 '톡' 바운스·링 피드백 · 다중 일꾼 대기·바통터치 규칙 유지",
      "[Change] 금광석·채소·물고기 코인 반납 팝업을 `+숫자` 단독으로 — render.ts `drawRisingCoins`(흩날리는 코인 여러 개)와 `drawCoinPopup` 코인 아이콘 제거, gather.ts 팝업 문구 `+N` · 상단 HUD 코인 카운트업 유지",
      "[Change] 본토를 지도 좌측 하단으로 — mainland.ts MAINLAND_X0 21·MAINLAND_X1 57·HEADLAND_CENTER 38·PIER_X 42(남서 숲섬·남동 황금섬과 물 4칸 이상 간격) · mainlandBerth(42.5, 61.7) 접안 자리·mainlandReveal·본토 선착장↔항구 항로 물길(fogLayer)·꾸밈(언덕·등대·선착장·나무) 모두 좌측 하단 대륙 기준으로 갱신",
      "[Change] 모닥불 유휴 일꾼 배치 — 8명 제한 제거(hireWorker), campfireSeatCandidates 를 1링(8자리)→2링(16)→3링(24)… 동심원으로 넓히며 링마다 12시부터 시계방향 · campfireSeatsFor 는 일꾼 번호 순서대로 자리를 하나씩(겹침·튐 없음, 모닥불을 바라보며 불 쬠) · 모닥불 시트는 `👷 현재 유휴 인원` 숫자만 표시(`/ 8` 제거)",
      "[Remove] 건설 탭 재료 구매 제거 — BuildSheet 부두 상인(강철 12G) 섹션·구매 버튼·onBuyMaterial 핸들러 삭제",
      "[Remove] 자동화 도우미 UI 제거 — 가게 관리 시트 AutomationBlock(청소 로봇·자동 발주 카드·구매/토글)·자동 발주 칩·IslandView 핸들러 삭제(automation.ts 로직·저장 파싱은 옛 세이브 호환용으로 유지)",
      "[Change] 식자재 일일 시세 변동 끔 — shopOps.ts marketRollForDay·marketPriceFor·prevMarketPriceFor 와 season.ts offSeasonMarketMult 를 항상 1.0배(정가)로 고정 · 가게 시트의 '오늘의 시세'·▲▼ 추이 배지 제거",
      "[Change] 가게 시트 매출 표시를 누적 매출로 — Building.totalSales 추가(guests.ts 매출 누적, storage.ts 옛 저장은 todaySales 로 폴백) · 가게 시트 '오늘 매출' 제거 후 '누적 매출'만 표시 · 4개 언어 i18n 갱신",
    ],
  },
  {
    version: 'v2.1.109',
    date: '2027-01-02',
    title: '요리일지 해먹은 날 팝업 달력',
    items: [
      '[Change] 요리일지 기록 추가·수정 해먹은 날을 기본 date 칸 대신 가계부·일정과 같은 앱 팝업 달력으로 선택',
    ],
  },
  {
    version: 'v2.1.108',
    date: '2027-01-02',
    title: '가계부 입력 카테고리 한 줄에 세 개씩',
    items: [
      '[Change] 가계부 입력(추가·수정) 카테고리 칩을 한 줄에 세 개씩 3열 그리드로 표시',
    ],
  },
  {
    version: 'v2.1.107',
    date: '2027-01-02',
    title: "지도 가장자리 본토·본토↔항구 여객선 항로 · 둥근 전장의 안개 · 일꾼→자원 즉시 채취 · 섬 사이 실선 제거",
    items: [
      "[Feature] 지도 가장자리 본토 대륙 — mainland.ts(해안선 mainlandTop·본토 칸 mainlandCells·안개 거리 mainlandReveal·꾸밈 mainlandDecor) · 80×80 월드 남쪽 가장자리(62~79행, 572칸)에 큰 머리(반도)가 있는 본토를 그리기 전용으로 렌더(scene.ts isLand·isGrass) · 언덕(drawMainlandHill)·등대(drawLighthouse)·선착장 잔교·매표소·부표(drawHarbor)·나무 소품 · 저장 타일(island.tiles)과 건설·채취·땅 사기 판정은 종전 그대로",
      "[Feature] 본토 선착장 ↔ 항구 여객선 항로 — layout.ts dockAnchors.boatFar 를 mainlandBerth(본토 잔교 끝 접안 자리 50.5, 63.7)로 · 부두가 있을 때만 여객선이 본토 선착장에서 출발해 항구로 접안 → 관광객 하선 → 다시 본토로 회항 · 부두 0개면 guests.ts spawnBoat·render.ts drawProps 가 배를 완전히 차단 · 부두가 있을 때만 전장의 안개에 본토↔부두 항로 물길을 부드럽게 밝힘",
      "[Change] 전장의 안개 둥근 소프트 경계 — render.ts fogLayer 를 타일 마름모 컷에서 월드 좌표 안개 마스크(fogMaskLayer · radial gradient 소프트 원 fogDisc)로 교체 · ½ 해상도 마스크를 캐시하고 카메라 변환으로 합성해 카메라 이동 시에도 가볍게 · 본토 둘레도 안개 속에서 부드럽게 보임 · 설정 '맵 전체 밝히기' ON/OFF 그대로",
      "[Fix] 섬과 섬 사이 실선 제거 — scene.ts SceneData.rimLoops 로 섬마다 물가 림 루프를 따로 보관 · render.ts drawShore 가 루프별로 거품 띠·점선 물결·잔물결 고리를 그려, 섬들의 림을 한 경로로 이어 그리며 섬 사이를 가로지르던 실선을 삭제",
      "[Feature] 일꾼 선택 → 자원 노드·텃밭·낚시터 탭 즉시 채취 — IslandCanvas onWorkerAssignTarget · IslandView handleWorkerAssignTarget(moveWorkerToNode + 0.72초 클릭 마커 링 + 머리 위 지시 자원 말풍선) · 일꾼이 선택된 상태에서 연결된 자원 노드(나무·돌·철·금)·텃밭·낚시터를 탭하면 잔여량 팝업 없이 그 정확한 대상으로 바로 배정 · 다중 일꾼 대기·바통터치·전장의 안개 연결 판정 유지",
      "[Fix] 클릭 마커 링 가시성 — 기본 줌(≈0.31)에서도 보이도록 drawMoveMarker 의 링 굵기·최소 반지름·화살표 크기를 화면 기준(1/zoom)으로 보정하고 어두운 받침 링 추가",
    ],
  },
  {
    version: 'v2.1.106',
    date: '2027-01-02',
    title: "낚시터 해안 바다 건설 · 물고기/채소 코인 납품 · 자원 탭·모닥불 인력 정리 · 이동 마커",
    items: [
      "[Feature] 낚시터를 해안 바다(물) 위에 건설 — build.ts checkPlacement·checkRect(allowWater)·rectAllWater·adjacentHomeLand 로 2×2 전부 물이면서 본섬 연결 육지에 맞닿은 해안선 바다만 허용 (내륙·섞인 발자국·먼 바다·미연결 섬 불가, 고스트 초록/빨강) · storage.ts repairBuildingOverlaps 가 물 위 낚시터를 옮기지 않게 유지",
      "[Feature] 물 위 낚시터 렌더 — scene.ts fishWater:<방향> 수상 데크·잔교(육지 해안 쪽 연결), render.ts drawFishWater (2×2 나무 데크·물결 고리·낚싯대·찌·튀는 물고기)",
      "[Fix] 물 위 낚시터 일꾼 동선 — layout.ts findEntranceTile·gather.ts waitSeatTile 이 물 위를 걷지 않고 인접 본섬 해안 육지 타일에서 낚시(다중 일꾼 대기·바통터치 유지) · fog.ts isBuildingHomeConnected 로 isTargetConnected·storage 재할당이 인접 본섬 육지를 연결로 인정",
      "[Change] 물고기·채소 저장고 납품 코인 통일 — gather.ts advanceGather 팝업을 금광석·채소·물고기 모두 🪙 +NG(res:'gold')로, render.ts drawSimFx·drawCoinPopup 이 공통 코인 아이콘(drawResourceGlyph('coin'))·drawRisingCoins·상단 HUD 코인 카운트업으로 표시",
      "[Change] 자원 탭(GatherSheet) 처음 열 때 인력 현황 목록 숨김 — [해고] 토글(data-toggle-fire-workers)을 누를 때만 일꾼 선택 목록(탭 시 카메라 포커스 + 행별 해고) 펼침",
      "[Change] 모닥불 시트(BuildingSheet) 인력 현황을 숫자만(👷 3 / 8 — 유휴/최대 8명) 깔끔하게 표시 (인력 고용·모닥불 이동·철거 버튼 유지)",
      "[Feature] 일꾼 이동 명령 클릭 마커 — 땅 탭 moveWorkerToPoint 성공 시 탭한 좌표에 0.72초 퍼졌다 사라지는 초록 링·화살표(drawMoveMarker · IslandView moveMarker)",
    ],
  },
  {
      "version": "v2.1.105",
      "date": "2027-01-02",
      "title": "스타크래프트식 채취 복구 — 다중 일꾼·대기·바통터치 + 모닥불 고용·무료 건설·UI 정리",
      "items": [
          "[Fix] 스타크래프트식 다중 일꾼 채취·FIFO 대기·바통터치 복구 — v2.1.99 병합에서 되돌아간 gather.ts 알고리즘을 최신 v2.1.104(전장의 안개·땅 이동 명령) 위에 복구 (노드당 1명 제약 제거 · 연결된 같은 종류 노드 자동 분산 · 노드 소진 재할당 · toPoint/hold 보존)",
          "[Feature] 모닥불 하단 시트에 👷 인력 고용 · 10G 버튼 추가 — 모닥불별 유휴 일꾼 최대 8명 cap, 초과 시 \"모닥불에 있는 일꾼이 많아요. 일꾼을 일 시킨 뒤 고용해 주세요\" 안내 (4개 언어) · 모닥불 여러 개 건설해 각각 고용·이동·철거",
          "[Change] 자원 탭은 일꾼 목록(대기 ⏳ 순서를 기다리는 중)·위치 포커스·해고 관리 전용으로 정리 (인력 고용 버튼 제거)",
          "[Change] 모든 건설 비용 무료(0) — 건설 탭 무료 표시·철거 환급 0, 일꾼 고용 비용만 10G 유지",
          "[Fix] 건물 철거를 저장고와 같은 하단 시트 우상단 철거 버튼(두 번 탭 확인)으로 통일 — 모닥불도 철거 가능(보호는 군도 다리·셔틀 정류장만)",
          "[Fix] 텃밭을 2×2(4칸) 부지 전체를 채우는 울타리·4구역 이랑·작물 텃밭으로 렌더링 (drawVeggie)",
          "[Change] 건설 탭 나무 부두·마케팅 오피스를 관광 카테고리로 이동",
          "[Fix] 상단 HUD·맵 배지·미니 팝업·자원 아이콘 통일 — 금광석은 코인(동전) 그림, 나무·돌·철광석은 공통 ResourceIcon/drawResourceGlyph",
          "[Feature] 설정에 맵 전체 밝히기 토글 추가 — 전장의 안개 표시만 끄고 탐색·연결 데이터는 그대로 유지"
      ]
  },
  {
      "version": "v2.1.104",
      "date": "2027-01-02",
      "title": "건설 카테고리 정리 — 음식점·카페 합침·자원채취 카테고리",
      "items": [
          "[Change] 건설 음식점·카페 카테고리를 하나로 합침 (IslandSheets BuildSheet)",
          "[Change] 저장고·텃밭·낚시터를 소품·시설에서 자원채취 카테고리로 이동"
      ]
  },
  {
      "version": "v2.1.103",
      "date": "2027-01-02",
      "title": "텃밭 수확물 코인으로 — 납품 시 코인 금액·코인 연출",
      "items": [
          "[Change] 텃밭 수확물을 저장고에 반납하면 코인으로 쌓이고(채소 1개 3코인), 납품 팝업도 채소 개수가 아니라 🪙 코인 금액으로 뜨며 코인이 떠오르는 연출 추가 (gather 팝업·render drawRisingCoins)"
      ]
  },
  {
      "version": "v2.1.102",
      "date": "2027-01-02",
      "title": "일꾼 이동 명령 — 말풍선 모닥불 버튼·땅 탭 이동",
      "items": [
          "[Feature] 일꾼 말풍선에 🔥 모닥불 버튼 추가 — 누르면 담당 자원을 놓고 모닥불 둘레로 이동 (gather sendWorkerToCampfire)",
          "[Feature] 일꾼 선택 후 땅바닥을 누르면 그 자리로 이동해 머묾 — 갈 수 없는 땅·안개 속은 안내 토스트 (gather moveWorkerToPoint · phase toPoint/hold)"
      ]
  },
  {
    "version": "v2.1.101",
    "date": "2027-01-02",
    "title": "모닥불 탭 판정 수정 — 모닥불 본체를 눌렀을 때만 클릭",
    "items": [
      "[Fix] 모닥불 탭 판정을 그려진 본체(돌 둘레·불꽃) 범위로 축소 — 근처 땅·둘레에 앉은 일꾼을 눌러도 모닥불이 열리지 않고, 앞줄 일꾼 몸통을 정확히 누르면 일꾼이 우선 (IslandCanvas campfireAtPoint)"
    ]
  },
  {
    "version": "v2.1.100",
    "date": "2027-01-02",
    "title": "자원 탭 인력 현황 제거·고용 옆 해고 버튼",
    "items": [
      "[Change] 자원 탭 인력 고용 아래 일꾼 목록(인력 현황) 제거 (IslandSheets GatherSheet)",
      "[Change] 인력 고용 버튼 옆에 해고 버튼 추가 — 누르면 인원 1명 감소(유휴 일꾼 우선, 마지막 1명은 유지)"
    ]
  },
  {
    "version": "v2.1.99",
    "date": "2027-01-02",
    "title": "전장의 안개·80×80 월드 지도 — 안개 속 자원 섬 4개, 이어져야 채취 가능",
    "items": [
      "[Change] 지도 80×80으로 확대 — 기본 섬(24×24) 밖은 블랙 전장의 안개, 땅을 사서 이어 나갈수록 밝혀짐 (fog.ts·render fogLayer)",
      "[Change] 안개 속 네 모서리에 자원 섬 4개(숲·광산·황금섬) 배치 — 섬과 섬이 땅으로 이어져야 그 섬 자원 채취·건설 가능 (gather/build 연결 판정)",
      "[Change] 기존 저장 마이그레이션(schema v11) — 섬을 월드 한가운데로 옮기고 안개 섬·노드 추가, 건물·일꾼·손님 좌표 함께 이동",
      "[Fix] 철광석 아이콘 곡괭이 잔여 제거 — 건설 비용·부두 상인 강철 아이콘도 철광석 그림으로, 텍스트 폴백도 곡괭이 아님"
    ]
  },
  {
    "version": "v2.1.98",
    "date": "2027-01-02",
    "title": "일꾼·손님 방향별 모습 — 위 뒷모습·아래 앞모습·좌우 옆모습",
    "items": [
      "[Change] 일꾼이 움직일 때 방향에 따라 모습이 달라짐 — 위로 가면 뒷모습(머리카락·등판 어깨끈, 운반 상자는 몸 뒤 가장자리만), 아래로 오면 앞모습(양눈·볼터치·단추·상자 가운데), 좌우면 옆모습(한 눈·코·모자 챙 앞쪽) (render.ts drawWorker·screenDir)",
      "[Change] 손님도 같은 방식 — 뒷모습은 머리카락으로 덮이고 스카프 자락이 등 뒤로, 앞모습은 양눈·입, 옆모습은 한 눈·코 (render.ts drawChar)"
    ]
  },
  {
    "version": "v2.1.97",
    "date": "2027-01-02",
    "title": "사람 이동 자유화 — 격자 경로 대신 자연스러운 곡선 이동",
    "items": [
      "[Change] 일꾼·손님이 격자무늬 타일 중심을 꺾어 다니지 않고, 대각선 이동 + 시야가 트인 구간 직선 연결 + 모서리를 둥글게 자른 곡선 경로로 자연스럽게 이동 (layout.ts findRoute 8방향·smoothRoute)",
      "[Change] 유닛 간 겹침 금지 조건 제거 — 손님끼리 일정 간격으로 밀어내던 분리를 없애 최대한 붙을 수 있게 (guests.ts 겹침 분리 삭제)"
    ]
  },
  {
    "version": "v2.1.96",
    "date": "2027-01-02",
    "title": "저장고 자원 거리 제약",
    "items": [
      "[Change] 저장고는 자원 노드에서 5칸 이상 떨어진 곳에만 건설 가능 — 배치 미리보기에서 불가(빨강) 표시, 이동할 때도 같은 규칙 (build.ts WAREHOUSE_MIN_NODE_DISTANCE)"
    ]
  },
  {
    "version": "v2.1.95",
    "date": "2027-01-02",
    "title": "철광석 아이콘 광석 모양·금광석 코인 연출",
    "items": [
      "[Change] 철광석 아이콘을 곡괭이(⛏️)에서 진한 잿빛 광석(금속 결 박힌 돌) 그림으로 교체 — 자원 탭·채취 강화·일꾼 목록/지시 말풍선·노드 배지/잔여 팝업·납품 팝업 전부 (ResourceIcon, IslandCanvas/render drawIronOreIcon)",
      "[Change] 금광석 납품 시 코인 여러 개가 빙글빙글 돌며 위로 떠오르고 팝업에 코인 금액(+nG) 표시 (render drawRisingCoins, gather 팝업 문구)"
    ]
  },
  {
    "version": "v2.1.94",
    "date": "2027-01-02",
    "title": "자원 숫자 카운트업·건설·자원 탭 전부 공짜",
    "items": [
      "[Change] 상단 코인·목재·돌·강철 숫자가 바뀔 때 이전 값에서 새 값까지 단계적으로 굴러가는 카운트업 애니메이션 (IslandView useCountUp)",
      "[Change] 건설·자원 탭에 있는 것 전부 비용 0 — 건물·소품·땅 사기·인력 고용·채취/자원별 강화 모두 공짜 (build.ts scaledBuildCost·landTilePrice, gather.ts 비용표)"
    ]
  },
  {
    "version": "v2.1.93",
    "date": "2027-01-02",
    "title": "봉봉아일랜드 저녁·밤 조명 밝게",
    "items": [
      "[Change] 저녁·심야·새벽 조명이 너무 어두워 밝게 조정 — 시간대 틴트·어스름·비네트를 약하게 하고 색을 밝게 해 노을·별밤 느낌은 유지하면서 섬이 잘 보이게 (render.ts BAND_LOOKS)"
    ]
  },
  {
    "version": "v2.1.92",
    "date": "2027-01-01",
    "title": "철광석 아이콘 수정",
    "items": [
      "[Fix] 철광석 아이콘이 신사 문(⛩️)으로 잘못 표시되던 것을 곡괭이(⛏️)로 교체 — 자원 정보 한곳에서 고쳐 자원 탭·채취 강화·일꾼 지시 말풍선·노드 잔여 팝업·납품 팝업까지 전부 통일 (gather.ts RESOURCE_INFO)"
    ]
  },
  {
    "version": "v2.1.91",
    "date": "2027-01-01",
    "title": "봉봉아일랜드 BGM 잔잔한 곡으로 교체",
    "items": [
      "[Change] BGM을 열대 관광지풍(96 BPM 우쿨렐레·스틸드럼·셰이커)에서 잔잔한 피아노풍(58 BPM, Cmaj7→Am7→Fmaj7→Em7 느린 아르페지오+쉼 많은 부드러운 멜로디, 셰이커 제거)으로 교체 (audio.ts)"
    ]
  },
  {
    "version": "v2.1.90",
    "date": "2027-01-01",
    "title": "픽셀아트 일렁임 제거(고해상도 렌더 복구) · 노드 숫자 배지 숨김 · 모닥불 이동 버튼 강화",
    "items": [
      "[Fix] 픽셀아트(v2.1.88)에서 줌·패닝·일꾼 이동·비 내릴 때 섬 이미지가 자글자글 일렁이던 문제 — 저해상도 픽셀 버퍼 확대와 `imageSmoothingEnabled=false`·캔버스 `image-rendering: pixelated` 를 걷어내고 v2.1.88 이전의 native DPR(안티앨리어싱 + 부드러운 고해상도) 렌더로 되돌렸다. 바다도 단계 색 띠 대신 부드러운 그라디언트로 복구 (render.ts renderIsland · seaLayer · index.css .isl-map). v2.1.89 변경(sceneKey 의 remaining·고갈 노드 제거·모닥불 히트박스·저장고 사방 납품·걷기 속도)은 그대로 보존",
      "[Change] 자원 노드 위 상시 숫자 배지 숨김 — 맵의 나무·돌·철·금·채소·물고기 위에 항상 떠 있던 잔량 숫자(100·95 등)를 없애고 자원 아이콘 원형 배지만 남겼다. 잔여 개수는 노드를 탭했을 때 뜨는 미니 팝업(2.8초 자동 닫힘·실시간 차감)에서만 보인다 (render.ts drawResourceBadge · IslandView.tsx isl-node-pop)",
      "[Change] 모닥불 이동을 하단 시트의 큰 주 버튼으로 — 모닥불을 탭하면 항상 열리는 하단 시트 안에 가로 꽉 찬 56px·17px 굵은 [🔥 모닥불 이동] 버튼으로 키웠다. 누르면 시트가 닫히며 격자선+고스트+[✓ 확정] [✕ 취소] 배치 모드로 바로 들어가고 다른 칸을 탭하면 고스트가 옮겨간다. 맵 위에 따로 떠 있는 이동 버튼은 없고 이동 입구는 이 버튼 하나뿐 (IslandSheets.tsx BuildingSheet · index.css .isl-campfire-move)"
    ]
  },
{
    "version": "v2.1.89",
    "date": "2027-01-01",
    "title": "노드 잔량 실시간 차감·0이면 제거 · 잔여량 미니 팝업 · 일꾼 걷기 튜닝 · 모닥불 이동 수정 · 저장고 사방 납품 · 토스트 하단",
    "items": [
        "[Fix] 자원을 캐도 맵의 잔여 숫자가 100에 머물던 문제 — 맵 씬 캐시 키(`sceneKey`)에 노드 `remaining` 이 빠져 있어 일꾼이 캐서 노드 배열이 새로 만들어져도 씬을 다시 그리지 않았다. 이제 채취 1회(carryCap)마다 즉시 차감된 잔량이 맵 배지·잔여 팝업·저장에 실시간 반영된다 (render.ts sceneKey · gather.ts advanceGather)",
        "[Change] 자원 노드를 탭하면 잔여 자원 숫자만 보여 주는 미니 말풍선 — 자원 아이콘 + `95 / 100` 만 표시하고 약 2.8초 뒤 자동으로 닫히며, 다른 곳을 탭하면 즉시 닫힌다. 왕복 시간·분당 수확량·배치/고용 버튼이 있던 노드 시트는 제거 (IslandView.tsx · IslandCanvas.tsx · IslandSheets.tsx · index.css)",
        "[Change] 일꾼 배치·해제 동선 정리 — 맵에서 일꾼을 탭해 머리 위 말풍선으로 캘 자원을 지정(노드 탭이 일꾼에게 가려지지 않게 노드 우선), 자원 탭의 일꾼 목록에 [일꾼 빼기] 를 추가했다 (IslandCanvas.tsx · IslandView.tsx · IslandSheets.tsx)",
        "[Feat] 잔량 0 노드 완전 제거 — 맵·히트박스·노드 목록에서 사라지고 통행·건설 가능한 빈 땅이 되며, 잔여량 팝업은 즉시 닫히고 일꾼은 모닥불(warm)로 복귀한다. 옛 저장의 `remaining <= 0` 노드도 불러올 때 자동 제거되고 고갈로 빠진 광석은 보충되지 않는다 (gather.ts · storage.ts · IslandView.tsx)",
        "[Change] 일꾼 걷기 속도·리듬 튜닝 — 기본 2.7칸/초(강화 Lv.1~5 2.7→3.0→3.4→3.8→4.2), 걷기 2.0사이클/초·한 걸음 0.675칸 일정, 자원을 들면 0.9배로 살짝 묵직, 방향 전환 홀드 0.08초·표시 스무딩 0.04초 (gather.ts WORKER_SPEED · CARRY_SPEED_MULT · motion.ts WALK_STRIDE_HZ · render.ts · IslandCanvas.tsx)",
        "[Fix] 모닥불 이동이 안 되던 문제 — 모닥불 둘레에 유휴 일꾼들이 앉아 있으면 일꾼 탭 판정(34px)이 모닥불 본체·불꽃 탭을 가로채 일꾼 말풍선만 열렸다. 모닥불 히트박스(위로 44px lift)를 일꾼보다 우선해 건물 시트의 [🔥 모닥불 이동] 이 열리고, 확정/취소 버튼은 버튼 자체만 탭을 받아 다른 타일 탭으로 고스트가 바로 옮겨간다 (IslandCanvas.tsx · IslandView.tsx · index.css)",
        "[Feat] 저장고 사방 납품 — 모든 저장고 둘레의 상·하·좌·우 통행 가능 칸 중 지금 위치에서 실제 최단 경로가 가장 짧은 면으로 납품하고, 막힌 면은 자동으로 피하며, 납품 직전에는 저장고 중심을 바라본다 (gather.ts nearestWarehouseEntrance · warehouseAdjacentTiles · motion.ts deliveryLookTarget)",
        "[Change] 토스트를 하단 도크 바 바로 위(96px + safe-area)로 이동 — `top: auto` 를 명시해 top·bottom 동시 지정으로 늘어나지 않는 한 줄 캡슐, 상단 HUD·하단 도크 버튼과 겹치지 않는다. 라이트/다크 대응 (index.css)",
        "[Change] 건설·모닥불 이동 확정/취소 중 다른 타일(빈 칸·건물)을 탭하면 취소·건물 시트 없이 그 타일로 고스트와 [✓ 확정] [✕ 취소] 버튼이 이동한다. 확정/취소는 버튼 자체를 눌렀을 때만 동작 (IslandCanvas.tsx · index.css)",
        "[Change] 건설 탭 카드에서 `1×1`·`2×2` 크기 표기 제거 (IslandSheets.tsx)",
        "[Fix] 자원 부족 건설 카드 비활성 강화 — 회색 배경·그림자 제거·`not-allowed`·아이콘/이름 흐리게, 부족 자원 빨간 숫자는 대비 유지, HTML `disabled` + 핸들러 가드로 클릭해도 배치 모드로 들어가지 않는다. 라이트/다크 (index.css · IslandView.tsx pickBuild)",
        "[Change] 중간중간 뜨던 랜덤 보너스 터치 이벤트(떠밀려온 조개·낚시·황금 갈매기·표류 상자) 자동 발생 중지 — 남아 있던 이벤트도 다음 틱·불러오기에서 정리 (missions.ts TOUCH_EVENTS_ENABLED = false · storage.ts normalizeTouch)",
        "[Merge] 픽셀아트 그래픽(v2.1.88)을 그대로 보존한 채 기능·UX 변경을 얹었다 — 픽셀 버퍼 렌더·이미지 스무딩 끄기·바다 색 띠·캔버스 image-rendering: pixelated 유지"
    ]
  },
{
    "version": "v2.1.88",
    "date": "2027-01-01",
    "title": "봉봉아일랜드 픽셀아트 그래픽 개편",
    "items": [
        "[Change] 게임 캔버스 그래픽을 픽셀아트 스타일로 개편 — 바다·지형·나무·광석·건물·일꾼·손님·배·날씨를 저해상도 버퍼에 그려 imageSmoothing 없이 확대해 도트 느낌으로 표시 (render.ts renderIsland/renderWorld · PIXEL_CSS)",
        "[Change] 바다 배경을 부드러운 그라디언트에서 단계별 색 띠로 바꿔 도트 게임 바다처럼 보이게 함 (render.ts seaLayer)",
        "[Change] 이름표·철거 말풍선·배지·코인 팝업 같은 화면 고정 UI는 픽셀 확대 뒤 원래 해상도로 그려 글자가 또렷하게 유지됨. 게임 로직·좌표·판정은 변경 없음"
    ]
},
{
    "version": "v2.1.87",
    "date": "2027-01-01",
    "title": "자원별 채취 강화 · 건설 탭 개편 · 격자선+✓확정/✕취소 배치 · 철거 아이콘 · ✕ 닫기 버튼 수정",
    "items": [
      "[Feat] 채취 강화를 자원 6종별로 분리 — 나무·돌·철광석·금광석·채소·물고기 각각 Lv.1~5 (10 → 8 → 6 → 4 → 2.5초), 자원마다 따로 올리고 비용도 따로 냄. 일꾼 게이지·노드 시트 주기·분당 수확량·자원 트레이 표시가 모두 그 자원의 강화 레벨을 따른다 (gather.ts resourceLv · resourceLevel · gatherSecondsFor · gatherMinutesFor · upgradeResourceGather)",
      "[Change] 자원 탭 정리 — '자원 노드' 목록과 '텃밭 · 낚시터 · 저장고' 건설 섹션을 삭제하고, 일꾼 고용·관리 + 자원 6종별 채취 강화 행(아이콘 색 링·Lv·'10초 → 8초'·비용·부족 시 비활성화) + 인력 강화(채취량·인부 속도)만 남김. 노드 시트는 맵의 노드를 탭해 연다 (IslandSheets.tsx GatherSheet · IslandView.tsx handleNodeTap)",
      "[Change] 채취 강화 못 올릴 때 — 코인이 모자라면 그 자원 행을 비활성화(흐리게)하고, 만렙은 '2.5초 · 최고 레벨'로 표시 (IslandSheets.tsx · index.css)",
      "[Feat] 텃밭 · 낚시터 · 저장고 건설을 건설 탭(소품 · 시설)으로 이동 — 건설 카드와 같은 세로 자원 소모량·부족 비활성화·배치 확정/취소 흐름을 그대로 쓴다 (IslandSheets.tsx BuildSheet)",
      "[Feat] 건설·이동 배치에 격자선과 확정/취소 추가 — 건설·모닥불 이동 모드에서 섬 타일 위에 칸 경계 격자선을 보여 주고, 타일을 탭하면 바로 짓지 않고 그 자리에 고스트를 고정(초록=가능·빨강=불가)하며 고스트 바로 위에 작은 [✓ 확정] [✕ 취소] 버튼을 띄운다. 다른 타일을 탭하면 미리보기가 옮겨가고, 불가 자리는 ✓ 확정 비활성화 + 안내 토스트, ✕ 취소·ESC 는 원래 상태로 되돌린다 (render.ts drawBuildGrid · ghostActionAnchor · IslandCanvas.tsx · IslandView.tsx)",
      "[Fix] 하단 탭을 눌러 연 패널의 ✕ 닫기 버튼이 흐린 회색으로만 나오던 문제 — index.css 에 남아 있던 잘못된 구분선(`=======`)이 바로 뒤의 패널 버튼 스타일 규칙을 통째로 무효로 만들고 있었다. 구분선을 지우고 닫기 X·뒤로가기를 크림 원형·진한 갈색 아이콘(다크 모드는 밝은 아이콘)으로 또렷하게 수정 (index.css)",
      "[Change] 철거 아이콘 교체 — 집+쇠공(패널)·휴지통(말풍선)으로 서로 달랐던 모양을 깔끔한 해체 망치 하나로 통일 (건물 패널 우측 상단 철거 버튼 · 맵 위 철거 말풍선 · 건설 '제거' 버튼)",
      "[Fix] 건설 탭 자원 소모량을 한 줄에 우겨넣어 글자가 깨지던 것 — 자원 하나가 한 줄(세로 정렬)로 작은 tabular-nums 숫자와 함께 놓이게 수정. 390px 4개 언어에서 넘침 0 (IslandSheets.tsx BuildCostColumn · index.css)",
      "[Feat] 건설 탭 자원 부족 시 버튼 비활성화 — 보유 자원이 비용보다 적은 건물 카드는 건설 버튼을 끄고 부족한 자원 줄만 은은한 빨간 톤으로 보여 준다. 자원이 모이면 즉시 켜진다 (IslandSheets.tsx · build.ts canAfford · scaledBuildCost)",
      "[Change] 옛 저장 호환 — 통합 도구 강화(`gatherSpeedLv`)만 있던 저장은 그 레벨을 자원 6종 `resourceLv` 로 그대로 옮겨 강화 손실이 없다 (storage.ts normalizeGather)"
    ]
  },
{
  "version": "v2.1.86",
  "date": "2027-01-01",
  "title": "일꾼 이동 속도 완화 · 모닥불 이동·불 쬐기 · 노드 독점 · 잔량 100 · HUD 날짜·K 표기 · 새벽 달빛·반딧불이",
  "items": [
    "[Change] 일꾼 이동 속도를 대폭 낮춤 — 기본(Lv.1) 0.8→0.2칸/게임분 = 현실 초당 8칸 → 2칸 (8칸 거리 약 4초). 인부 속도 강화 Lv.1~5도 2.0 → 2.4 → 2.9 → 3.5 → 4.2칸/초로 완만하게 (gather.ts WORKER_SPEED · WORKER_SPEEDS)",
    "[Change] 걷기 걸음(스트라이드)을 실제 이동 속도에 비례해 맞춤 — 기본 1.6Hz 아장아장 걸음, 강화 레벨이 올라가도 한 걸음당 이동 거리가 일정해 미끄러지지 않음 (motion.ts walkStrideHz · render.ts drawWorker · scene.ts walkSpeed)",
    "[Fix] 표시 위치 스무딩 상한을 실제 속도 기준(1.8배)으로 낮춰 느린 이동에서도 끊김·튐 없이 부드럽게 따라감 (gather.ts workerDisplayPos)",
    "[Change] 노드 시트에 왕복 이동 시간을 표시하고 분당 수확량을 '채취 + 저장고 왕복 이동' 기준으로 계산 — 실제 시뮬레이션과 일치 (gather.ts nodeRoundTrip · IslandSheets.tsx)",
    "[Change] 인부 속도 강화 시트 표시를 현실 초당 칸으로 — '속도 2칸/초' (IslandSheets.tsx · i18n en/ja/zh)",
    "[Feat] 모닥불 이동 — 모닥불 탭 → '모닥불 이동' → 초록/빨강 고스트로 자리 선택 → 확정 이동·저장. 물·섬 밖·다른 건물·자원 노드·모닥불 3×3 겹침 차단, 취소/ESC·바깥 탭 시 원위치 (build.ts checkBuildingMove · tryMoveBuilding · IslandView.tsx · IslandSheets.tsx)",
    "[Change] 일꾼 고용 스폰을 보관소 입구 → 모닥불 옆 인접 타일로 — 모닥불을 옮겼으면 새 위치, 모닥불이 없을 때만 보관소 입구 폴백. 노드 지정 고용은 모닥불 옆에서 걸어가 채취 (gather.ts workerSpawnTile · hireWorker)",
    "[Feat] 유휴 일꾼은 모닥불 둘레 빈 자리에 한 명씩 모여 불 쬐기 — 자리 슬롯 배분, 모닥불을 옮기면 새 모닥불로 걸어가고, 노드 배정 시 일어나 출발, 모닥불이 없으면 일반 대기. 모닥불 바라보기 + 두 손 내밀어 비비는 실시간 모션 + 은은한 주황 불빛 림 (gather.ts campfireSeatsFor · advanceGather toCampfire/warm · motion.ts warmPose · render.ts drawWorker)",
    "[Fix] 노드 1개 = 일꾼 1명 독점 — 이미 다른 일꾼이 배정·이동·채취·운반 중인 노드에는 배치·고용·이동 거부, 말풍선 자원 변경은 빈 같은 종류 노드 자동 선택·없으면 안내 토스트. 옛 저장의 중복 배치는 첫 1명만 유지하고 나머지는 유휴로 정리 (gather.ts nodeOccupant · assignWorkerToNode · hireWorker · setWorkerFocus · storage.ts normalizeGather · IslandSheets.tsx)",
    "[Change] 자원 노드 잔량 100 — 새 게임 100, 옛 저장의 100,000은 100으로 클램프(0<잔량<100 유지). 잔량 소진 시 일꾼은 모닥불로 걸어가 불 쬐기 (gather.ts NODE_CAPACITY · initialState.ts · storage.ts · scene.ts)",
    "[Change] 상단 HUD 자원 숫자 — 100,000 미만은 쉼표 그대로, 100,000 이상은 K(100K·125K), 1,000,000 이상은 M(1M·1.2M)으로 4개 언어 공통 표기 (format.ts compactResourceNumber)",
    "[Change] 상단 HUD 시계 옆에 계절·날짜 표시 — '봄 1일' / 'Spring 1' / '春 1日' / '春天 1日', 02:00 다음 날·계절 전환 즉시 반영 (IslandView.tsx · index.css)",
    "[Change] 새벽 달빛 개선 — 경계선 없는 다단 그라데이션 달+넓고 옅은 후광, 심야→새벽에 달이 기울며 자연스럽게 잦아들고 여명 톤으로 크로스페이드 (render.ts drawMoon · BAND_LOOKS)",
    "[Change] 반딧불이 16마리 → 최대 5마리(약 1/3)로 줄이고 크기·글로우를 은은하게 (ambientFx.ts FIREFLY_MAX · render.ts)"
  ]
},
{
  "version": "v2.1.85",
  "date": "2027-01-01",
  "title": "자원 채취 시간 현실 10초 기준 · 도구 강화 시 점점 단축 (10→8→6→4→2.5초)",
  "items": [
    "[Change] 자원 채취 시간을 현실 시간 기준으로 — 기본(강화 없음) Lv.1 은 자원 6종 모두 정확히 현실 10초 (1초=게임 10분이라 100게임분). 일꾼 머리 위 게이지도 10초 동안 0→100% 차오름 (gather.ts GATHER_SECONDS · gatherMinutes · render.ts workerGatherMinutes)",
    "[Change] 도구 강화로 점점 빨라짐 — Lv.1 10초 → Lv.2 8초 → Lv.3 6초 → Lv.4 4초 → Lv.5 2.5초. 기존 강화 비용(150/350/700/1400G)과 최대 Lv.5, 다른 강화·저장 호환 유지 (gather.ts GATHER_SECONDS)",
    "[Fix] 채취 강화 직후 진행 중이던 게이지가 튀지 않게 — 남은 시간(timer)을 새 주기에 맞춰 줄임 (gather.ts upgradeGather)",
    "[Change] 채취 강화 시트는 채취시간 단축을 현실 초로 표시(10초 → 8초), 노드 시트는 '채취 10초 주기 · 1회 5개'와 분당 수확량을 현실 분 기준으로 표시 (IslandSheets.tsx · i18n en/ja/zh)"
  ]
},
{
  "version": "v2.1.84",
  "date": "2027-01-01",
  "title": "일꾼 이동·채취 모션 개편 — 자연스러운 걷기·도끼질·곡괭이질·운반 + 광석 노드 표시 복구",
  "items": [
    "[Fix] 일꾼이 이동할 때 목표를 앞지르다 4칸마다 순간이동처럼 튀던 문제 — 표시 위치를 35ms 지수 스무딩으로 부드럽게 따라가게 (gather.ts workerDisplayPos)",
    "[Fix] 걷는 방향과 반대로 보거나 모서리마다 좌우가 깜빡이던 문제 — 아이소 화면 기준 좌/우를 실제 이동 방향으로 정하고, 채취 중에는 담당 노드를 바라보게 (gather.ts · motion.ts)",
    "[Change] 걷기 모션 — 두 다리를 번갈아 내딛고 팔을 반대로 흔들며 몸이 통통 튀는 보폭 + 옅은 발걸음 먼지 (render.ts drawWorker)",
    "[Change] 채취 모션 — 나무 도끼질·광석 곡괭이질은 머리 위로 들어 올렸다 빠르게 내리찍고, 텃밭은 허리 굽혀 호미질, 낚시터는 낚싯대를 드리우고 찌·물결 (motion.ts · render.ts)",
    "[Change] 타격 순간 노드 반응 — 나무·텃밭은 살짝 흔들리고 나뭇잎·흙이, 광석은 불꽃·돌가루가 튀고 물고기는 물결이 퍼짐 (render.ts)",
    "[Fix] 돌·철·금 광석 노드가 섬 밖 좌표에 그려져 보이지 않던 문제 — 다른 노드처럼 격자 좌표로 그림 (scene.ts buildScene)",
    "[Change] 자원 운반 — 머리 위에 뜬 번들 대신 몸 앞에 두 손으로 든 나무 상자로 안정적으로 (render.ts drawCarriedCrate)",
    "[Change] 모션 위상은 실시간 기준 리듬으로 분리 — 게임이 1초=게임 10분으로 빨라도 손동작은 보기 좋은 속도 (motion.ts)"
  ]
},
{
  "version": "v2.1.83",
  "date": "2027-01-01",
  "title": "일꾼 채취 왕복 복귀 · 1초=게임 10분 · 02:00 자동 다음 날 · 모닥불 겹침 · 나갔다 오면 멈추던 버그 수정",
  "items": [
    "[Fix] 일꾼이 게이지를 채운 자리에서 계속 캐던 문제 — 게이지 1회가 차면 정량(기본 5 · 운반량 강화 반영, 노드 잔량 한도)을 한 번에 들고 가장 가까운 저장고로 걸어가 납품(+N 팝업) 후 노드로 복귀하는 왕복을 반복 (gather.ts advanceGather)",
    "[Fix] 게임하다 앱·탭을 나갔다 오면 멈춰 있던 문제 — 백그라운드 자동 일시정지와 수동 일시정지(time.manualPaused)를 구분해 돌아오면(visibilitychange visible · pageshow · focus) 이어서 재생 (useIslandGame.ts)",
    "[Fix] 새로 고용한 일꾼이 노드 위에 바로 튀어나와 즉시 채취하던 문제 — 저장고 입구 옆에서 나타나고, 노드 지정 고용이면 걸어간 뒤 채취, 그냥 고용이면 유휴로 대기 (gather.ts hireWorker · workerSpawnTile)",
    "[Fix] 모닥불과 건물 겹침 — 모닥불 3×3 안에는 건물을 지을 수 없고, 옛 저장의 모닥불 옆 저장고는 불러올 때 새 자리로 정리 (build.ts checkRect · storage.ts normalizeState)",
    "[Change] 시간 흐름을 현실 1초 = 게임 10분으로 — 하루(06:00→02:00)는 현실 120초 (clock.ts REAL_MS_PER_GAME_MINUTE · GAME_MINUTES_PER_REAL_SECOND)",
    "[Change] 02:00 에 닿으면 블로킹 정산 팝업 없이 일일 정산을 처리하고 바로 다음 날 06:00 으로 자동 전환 — 짧은 한 줄 토스트만 표시 (world.ts advanceWorld · rollToNextDay)",
    "[Change] 상단 자원 HUD 게임화 — 자원별 고유 색 배지·캡슐(코인 골드 · 목재 브라운 · 돌 슬레이트 · 강철 스틸블루) + 시계·방문객·매력도·일꾼, tabular-nums 정렬 (라이트/다크)",
    "[Change] 초기화 버튼 — 인라인 문구 대신 앱 전용 확인 모달(취소/빨간 초기화, 바깥 탭·ESC 닫기) (IslandSheets.tsx PreviewSheet)",
    "[Change] 상단 자원 배지·맵 자원 노드를 탭해도 시트·팝업이 뜨지 않음 — 노드별 일꾼 배치·해제는 자원 트레이의 자원 노드 목록에서 (IslandView.tsx · GatherSheet)",
    "[Fix] 저장고가 없을 때 일꾼이 자원을 들고 안전하게 대기하고, 저장고를 지으면 출발해 납품 — 헛돌기·NaN 없음"
  ]
},
{
  "version": "v2.1.82",
  "date": "2027-01-01",
  "title": "일꾼 순간이동 수정·자원 자동 지정 제거·노드 잔량 100,000",
  "items": [
    "[Fix] 걷던 일꾼의 자원을 바꾸면 순간이동하던 버그 수정 — 현재 위치에서 방향을 틀어 걸어감",
    "[Remove] 일꾼 자원 자동 지정 제거 — 초기·고용 일꾼은 유휴로 시작하고, 사용자가 지정해야 채취 시작",
    "[Change] 자원 노드마다 캘 수 있는 수량 100,000 한정 — 지도 배지와 노드 패널에 잔량 표시, 다 캐면 일꾼은 유휴"
  ]
},
{
  "version": "v2.1.81",
  "date": "2027-01-01",
  "title": "자원 지시 말풍선 반복 버그 수정",
  "items": [
    "[Fix] 자원 지시 말풍선이 계속 반복해서 뜨던 버그 수정 — 지시할 때 한 번만 잠깐 표시 (인력 강화 연출도 같은 방식으로 한 번만)"
  ]
},
{
  "version": "v2.1.80",
  "date": "2027-01-01",
  "title": "건설 백버튼 텍스트 제거·닫기 X 버튼 디자인 통일",
  "items": [
    "[Remove] 건설 카테고리 백버튼의 '카테고리' 텍스트 제거 — ‹ 아이콘만 표시",
    "[Change] 패널 닫기 X 버튼을 게임 패널과 같은 크림 원형 디자인으로 통일 (백버튼과 같은 모양)"
  ]
},
{
  "version": "v2.1.79",
  "date": "2027-01-01",
  "title": "건설 항목 전부 비용 오른쪽 배치",
  "items": [
    "[Change] 건설 항목 전부(음식점·카페·관광·숙박·소품·시설과 자원 탭 텃밭·낚시터·저장고)의 건설 비용을 항목 오른쪽에 표시"
  ]
},
{
  "version": "v2.1.78",
  "date": "2027-01-01",
  "title": "짓기·강화 버튼 제거 — 항목 자체를 눌러 실행",
  "items": [
    "[Remove] 건설 목록·소품 배치·자원 탭 텃밭/낚시터/저장고의 짓기·배치 버튼 제거 — 항목 자체를 누르면 배치 모드로 들어감",
    "[Remove] 채취 강화·봉봉 스타 특전의 강화 버튼 제거 — 항목 자체를 누르면 값이 오르고, 비용은 항목 오른쪽에 표시"
  ]
},
{
  "version": "v2.1.77",
  "date": "2027-01-01",
  "title": "일꾼 자원 지시 — 텍스트 없이 바로 이동·머리 위 자원 말풍선",
  "items": [
    "[Change] 일꾼 말풍선에서 자원을 고르면 안내 텍스트·대상 지목 없이 가장 가까운 대상으로 바로 이동",
    "[Add] 지시한 일꾼 머리 위에 캐러 가는 자원 이미지 말풍선이 잠깐 떴다 사라짐",
    "[Change] 초기 배치에서 모닥불과 저장고 간격을 띄움",
    "[Change] 모닥불도 철거할 수 있고 건설 소품·시설에서 다시 지을 수 있음 (30G·목재 5)",
    "[Add] 자원 탭 일꾼 목록에서 해고 가능 (마지막 1명은 남김)"
  ]
},
{
  "version": "v2.1.76",
  "date": "2027-01-01",
  "title": "채취 프로그레스바·항구 없으면 배 없음·저장고 철거 말풍선 숨김",
  "items": [
    "[Add] 채취 중인 일꾼 머리 위에 프로그레스바 표시 — 채취가 얼마나 진행됐는지 초록 막대로 보임 (채취시간 강화 반영)",
    "[Fix] 항구(부두)가 없을 때 장식용 정박 배가 남아 보이던 문제 수정 — 항구 없으면 배 자체가 지도에 없음",
    "[Change] 저장고 선택 시 철거 말풍선 아이콘 숨김 (패널 철거 버튼은 그대로)"
  ]
},
{
  "version": "v2.1.75",
  "date": "2027-01-01",
  "title": "광석 색 회색으로 — 돌 회색·철광석 진한 잿빛·금광석은 회색 돌에 금",
  "items": [
    "[Change] 돌·철광석·금광석 색을 회색 계열로 — 돌은 회색, 철광석은 진한 잿빛 회색, 금광석은 회색 돌에 금 조각이 박힌 모습 (배지·바닥 링·들고 다니는 자원 색도 맞춤)"
  ]
},
{
  "version": "v2.1.74",
  "date": "2027-01-01",
  "title": "v2.1.73 두 변경 병합",
  "items": [
    "[Fix] 같은 버전으로 겹친 두 v2.1.73 변경(온기·유리 정리와 철거·토스트 버그 수정)을 모두 살려 하나로 병합"
  ]
},
{
  "version": "v2.1.73",
  "date": "2027-01-01",
  "title": "온기는 마케팅 사무실에서만 표시·유리 자원 제거 · 철거 무조건 철거·말풍선 토스트 버그 수정",
  "items": [
    "[Change] 온기를 상단 상태바에서 빼고 마케팅 사무실 패널에서만 표시",
    "[Remove] 유리 자원 제거 — 상단 표시·건설 비용·부두 상인 구매에서 모두 삭제 (옛 저장의 유리는 무시)",
    "[Change] 금광석·철광석·돌 자원 노드 그래픽 강조 — 더 크게 그리고 자원색 바닥 링·결정·반짝임과 큰 배지로 지도에서 바로 보이게",
    "[Remove] 자원 탭의 캘 자원 지정 항목 제거 — 자원 지정은 지도에서 일꾼을 눌러 머리 위 말풍선으로만 함",
    "[Fix] 액션 뒤 화면을 덮던 거대한 말풍선 토스트 수정 — 상단 자원 바 아래 한 줄 캡슐로만 뜨고 2.4초 뒤 사라짐 (top·bottom 이 함께 잡혀 화면 높이로 늘어나던 CSS)",
    "[Fix] 철거가 거절되던 문제 수정 — 테이크아웃 카페·부두·저장고(시작 저장고·마지막 1채 포함)·마케팅 사무실·모든 가게·텃밭·낚시터·소품까지 누르면 무조건 철거 (군도 다리·셔틀 정류장만 보호하고 철거 버튼 자체를 숨김)",
    "[Fix] 철거 뒤 뒷정리 — 그 가게 직원·재고·평판·홍보·회복 액션 정리(재건설해도 옛 직원·재고가 붙지 않음), 텃밭·낚시터에서 일하던 일꾼은 유휴로, 그 가게를 목표로 하던 손님은 다른 가게로/퇴장, 돌길 타일 원복 — 바로 같은 자리에 재건설 가능",
    "[Fix] 새 게임에서 처음 지은 테이크아웃 카페가 시작 직원 1명·기본 식자재 30칸을 이어받도록 (초기화 뒤 붙지 않던 시작 세팅)",
    "[Fix] 땅을 북·서쪽으로 살 때 격자가 넓어지며 일꾼 좌표·경로도 함께 이동",
    "[Fix] 자원 노드 시트의 불릿·붙던 글씨 정리",
    "[Fix] 다국어 누락 키 보충(en/ja/zh) · 다른 언어 HUD 에 한국어 '만' 축약이 나오던 것 수정"
  ]
},
{
  "version": "v2.1.72",
  "date": "2027-01-01",
  "title": "자원 탭 저장고 건설·수확물 반납 코인",
  "items": [
    "[Feature] 자원 탭에 저장고 건설 추가 — 텃밭·낚시터 수확물을 일꾼이 저장고에 들고 가 반납하면 코인이 생김 (저장고가 없으면 들고 기다리고, 저장고 패널 기능은 비워 둠)",
    "[Change] 인력 고용 최대 50명으로 확대",
    "[Change] 게임 초기화·새 게임 초기 세팅에 모닥불 옆 저장고 포함"
  ]
},
{
  "version": "v2.1.71",
  "date": "2027-01-01",
  "title": "자원 탭에서 텃밭·낚시터 짓기",
  "items": [
    "[Feature] 자원 탭에 텃밭 짓기·낚시터 만들기 추가 — 누르면 바로 배치 모드로 들어가 지도에서 자리를 골라 지음 (낚시터는 해안에만, 지어진 곳 수 표시)"
  ]
},
{
  "version": "v2.1.70",
  "date": "2027-01-01",
  "title": "인력 강화 황금 기운 연출",
  "items": [
    "[Feature] 채취 강화를 하면 모든 일꾼 머리 위에 강화 이모지 말풍선이 떠오르고 황금 기운 오라가 몸을 감쌈 — 채취량 🎒·채취시간 ⏱️·인부 속도 🏃, 일꾼마다 시차를 두고 반짝이며 사라짐"
  ]
},
{
  "version": "v2.1.69",
  "date": "2027-01-01",
  "title": "자원 탭·인력 고용·채취 강화·저장고 제거",
  "items": [
    "[Change] 하단 채취 탭과 패널 제목을 자원으로 변경 — 인력 고용과 일꾼 자원 지정을 자원 탭에서 함",
    "[Feature] 자원 탭에 채취 강화 추가 — 채취량 증가·채취시간 단축·인부 속도 증가를 돈 내고 강화",
    "[Remove] 저장고 기능 전부 제거 — 건설 목록과 옛 저장의 저장고 건물, 반납·용량·판매·전환 기능을 없애고 캐온 자원은 바로 쌓임 (목재·돌·철광석은 목재·돌·강철로, 금광석·채소·물고기는 골드로, 옛 저장에 쌓여 있던 자원도 바로 반영)"
  ]
},
{
  "version": "v2.1.68",
  "date": "2026-12-31",
  "title": "일꾼 직업 선택 제거·저장고 수치 숨김",
  "items": [
    "[Change] 일꾼별 직업 선택 제거 — 나무꾼·어부·채집가·광부 전향과 채취 보너스 없이, 지정한 자원을 그대로 캠",
    "[Change] 저장고에서 자원 수치 숨김 — 자원별 개수·총량·가격 없이 자원 종류와 담당 일꾼만 표시",
    "[Change] 자원 보관함 표시 이름을 저장고로 변경 — 건물 간판·건설 목록·패널 제목·안내 문구 통일"
  ]
},
{
  "version": "v2.1.67",
  "date": "2026-12-31",
  "title": "대기 애니메이션·텐트 제거",
  "items": [
    "[Feature] 일꾼·관광객이 가만히 서 있을 때 대기 애니메이션 추가 — 숨쉬기·무게중심 흔들림·둘러보기·눈 깜빡임, 가끔 기지개 (사람마다 주기가 달라 동시에 같은 동작을 하지 않음)",
    "[Change] 텐트 제거 — 초기 세팅은 일꾼 1명·모닥불만, 옛 저장에 남은 텐트도 불러올 때 맵에서 사라짐"
  ]
},
{
  "version": "v2.1.66",
  "date": "2026-12-31",
  "title": "일꾼 자원 대상 지목·채취 애니메이션·광석 배치",
  "items": [
    "[Feature] 일꾼을 누르고 말풍선에서 자원 버튼을 고르면 지도에서 캘 대상을 직접 지목 — 맞는 나무·바위·광석·텃밭·낚시터가 빛나고, 누른 그 대상으로 일꾼이 감",
    "[Feature] 자원 캐는 애니메이션 추가 — 도끼·곡괭이·호미·낚싯대를 휘두르고 닿는 순간 자원 색 파편과 반짝임이 튐",
    "[Change] 돌·철광석·금광석 노드를 맵 북동쪽 광산 구역에 각 4개씩 배치 — 옛 저장에 모자라면 빈 칸에 보충하고, 철광석은 푸른 금속 결·금광석은 금빛 덩어리로 구분",
    "[Change] 부두(항구)가 없으면 배 자체가 나타나지 않음 — 철거 직후 남은 배도 바로 사라짐"
  ]
},
{
  "version": "v2.1.65",
  "date": "2026-12-31",
  "title": "배는 지도 바깥 바다에서 입항·출항",
  "items": [
    "[Change] 관광객 배는 지도 바깥 남쪽 먼 바다에서 들어와 부두에 정박하고, 출항하면 지도 바깥 바다까지 나가서 사라짐 — 섬 근처 바다에서 갑자기 나타나거나 사라지지 않음"
  ]
},
{
  "version": "v2.1.64",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 초기화 버튼·초기 세팅",
  "items": [
    "[Feature] 봉봉 아일랜드 설정 탭에 초기화 버튼 추가 — 누르면 확인 문구가 뜨고, 다시 누르면 섬이 처음 상태로 돌아감",
    "[Change] 가장 초기 세팅은 일꾼 1명·텐트·모닥불만 — 자원 보관함·돌길도 초반 기본 건물에서 제거, 보관함은 건설 소품·시설에서 지어야 일꾼이 자원을 반납함 (짓기 전에는 캐온 자원을 들고 대기, 시작 자원으로 바로 지을 수 있음)"
  ]
},
{
  "version": "v2.1.63",
  "date": "2026-12-31",
  "title": "말풍선 전수 검열·부두·낚시터 건설",
  "items": [
    "[Fix] 철거 말풍선이 이름표와 겹치고 화면 가장자리에서 잘리던 문제 수정 — 둥근 말풍선+꼬리로 이름표 위에 쌓고, 위 공간이 없으면 건물 아래로 뒤집힘, 확인 상태 넓어진 만큼 전부 눌림, 3.5초 지나면 확인 자동 해제",
    "[Fix] 패널을 닫거나 다른 탭을 열면 선택·철거 확인·일꾼 말풍선도 함께 닫힘 — 말풍선만 남거나 패널 위에 철거 말풍선이 뜨는 상태 제거",
    "[Fix] 일꾼 말풍선은 몸통만 눌리고 밖에서 손 떼면 취소 — 머리·꼬리 탭으로 자원 오지시 방지, 상단에서는 아래로 뒤집혀 HUD에 안 잘림, 텃밭 아이콘 🥬로 통일",
    "[Change] 부두는 초반 기본 건물에서 제거 — 건설 소품·시설에서 남쪽 해안에 지어야 관광객 배가 들어오고 부두 상인도 열림 (기존 섬 부두는 유지)",
    "[Change] 낚시터는 자원 노드에서 건설 건물로 — 해안에 지은 뒤 일꾼에게 🐟를 지정하면 낚시해 물고기를 보관함에 넣음, 옛 물고기 노드는 제거",
    "[Change] 최근 리뷰는 5개만 표시하고 접기/펼치기 가능 — 가게 패널·하루 정산 모두",
    "[Change] 마케팅 사무실도 철거 가능 — 철거하면 캠페인 시작 불가, 다시 지으면 사용 가능"
  ]
},
{
  "version": "v2.1.62",
  "date": "2026-12-31",
  "title": "말풍선 아이콘 탭 시 큰 패널 안 열림",
  "items": [
    "[Fix] 일꾼 머리 위 말풍선 자원 아이콘을 누르면 자원 지시만 하고 말풍선이 닫히며 누른 이미지가 떴다가 페이드아웃됨 — 뒤의 노드·보관함 큰 패널이 열리지 않음"
  ]
},
{
  "version": "v2.1.61",
  "date": "2026-12-31",
  "title": "일꾼 탭 시 보관함 패널 안 열림",
  "items": [
    "[Fix] 맵에서 일꾼을 누르면 머리 위 말풍선만 뜨고 자원 보관함(채취) 패널은 열리지 않음 — 빈 곳을 누르면 말풍선 닫힘"
  ]
},
{
  "version": "v2.1.60",
  "date": "2026-12-31",
  "title": "하단 탭 바닥 밀착",
  "items": [
    "[Change] 봉봉 아일랜드 건설·채취·설정 하단 탭을 화면 바닥까지 밀착 — 떠 있는 여백 제거, 패널은 그 위에 표시"
  ]
},
{
  "version": "v2.1.59",
  "date": "2026-12-31",
  "title": "돌길·소품 제거 모드",
  "items": [
    "[Change] 돌길·가로등·벤치·나무·꽃·텐트·모닥불은 평소 탭이 걸리지 않음 — 건설 소품·시설의 제거 버튼을 누른 제거 모드에서만 탭해 제거",
    "[Change] 건설 카테고리 백버튼을 우측 상단에 크게 표시 — 카테고리로 돌아가기",
    "[Change] 건설 목록에서 n호점 표시 제거 — 버튼은 항상 짓기",
    "[Change] 땅 사기를 건설 카테고리로 추가 — 상단 고정 버튼 대신 카테고리 안에서 땅 사기·지우기"
  ]
},
{
  "version": "v2.1.58",
  "date": "2026-12-31",
  "title": "텃밭 건물화·배 입항 애니메이션",
  "items": [
    "[Change] 텃밭은 자원이 아니라 건설 건물로 — 건설 소품·시설에서 텃밭(2×2)을 지으면 일꾼에게 🥬를 지정해 밭을 일구고 수확할 수 있고, 수확물은 보관함 반납 시 골드로 쌓임",
    "[Change] 섬에 있던 텃밭 자원 노드와 텃밭 구역 제거 — 옛 저장의 텃밭 노드도 사라짐",
    "[Feature] 배가 바다에서 들어와 정박하는 애니메이션 — 입항 시간을 늘리고 시작 지점을 화면 안 바다로 옮겨 물살 자국과 함께 접안",
    "[Feature] 배 위에 승객 표시 — 입항·정박 중 남은 승객이 갑판에 보이고 내릴수록 줄어듦"
  ]
},
{
  "version": "v2.1.57",
  "date": "2026-12-31",
  "title": "건물 철거 버튼·무너짐 애니메이션",
  "items": [
    "[Feature] 건물 누르면 패널 우측 상단에 철거 이미지 버튼 — 가게·보관함·마케팅 사무실·소품 모든 건물 동일, 두 번 눌러 철거(보호 건물은 이유 안내)",
    "[Feature] 철거하면 건물이 흔들리다 와장창 무너지는 애니메이션 — 잔해 조각·먼지구름·잔해 더미",
    "[Fix] 일꾼 누르면 자원 보관함 패널이 열리던 문제 수정 — 일꾼 몸통 위치로 판정해 일꾼 우선 선택"
  ]
},
{
  "version": "v2.1.56",
  "date": "2026-12-31",
  "title": "게임 중 사이드 패널 차단",
  "items": [
    "[Change] 봉봉 아일랜드 중에는 왼쪽 스와이프로 사이드 패널이 열리지 않음 — 나가기는 게임 설정 탭의 메뉴로 돌아가기 버튼"
  ]
},
{
  "version": "v2.1.55",
  "date": "2026-12-31",
  "title": "자원 보관함 반납 지점",
  "items": [
    "[Change] 자원 보관함은 일꾼이 캐온 자원을 반납하는 지점으로 정리 — 시작 보관함 복원, 보관함이 없으면 일꾼이 자원을 든 채 대기(보이지 않는 곳에 반납 안 함), 가장 가까운 보관함에 반납"
  ]
},
{
  "version": "v2.1.54",
  "date": "2026-12-31",
  "title": "일꾼 말풍선 따라가기",
  "items": [
    "[Fix] 일꾼 말풍선이 머리 위에 붙어 실시간으로 따라가게 수정 — 일꾼 그림과 같은 표시 위치 사용, 등장 팝 애니메이션"
  ]
},
{
  "version": "v2.1.53",
  "date": "2026-12-31",
  "title": "건설 카테고리",
  "items": [
    "[Change] 건설 탭 첫 화면을 음식점·카페·관광·숙박·소품 카테고리 격자로 바꾸고, 카테고리를 누르면 해당 건물 목록 표시"
  ]
},
{
  "version": "v2.1.52",
  "date": "2026-12-31",
  "title": "건설 패널 자원 중복 제거",
  "items": [
    "[Change] 건설 패널 상단 자원 표시 제거(상단 상태바에만 표시), 확장 섹션은 땅 사기·땅 지우기 작은 버튼 2개만"
  ]
},
{
  "version": "v2.1.51",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 동물의 숲풍 에셋",
  "items": [
    "[Change] 봉봉 아일랜드 에셋을 동물의 숲풍 감성으로 오리지널 제작 — 크림 종이 패널·나무 도크·잎사귀 초록 버튼·말풍선 자원 캡슐",
    "[Change] 섬 색상 부드럽게 — 청록 바다·연한 잔디·밝은 나무·둥근 수관 색으로 캔버스 렌더링 개선",
  ]
},
{
  "version": "v2.1.50",
  "date": "2026-12-31",
  "title": "페이지 스크롤 원복",
  "items": [
    "[Revert] v2.1.49 페이지 스크롤 제거를 되돌려 원래 페이지 스크롤 방식으로 복원",
    "[Change] 건설 패널에는 건설에 쓰이는 자원(코인·목재·돌·강철·유리)만 표시하고 확장(땅 사기·지우기) 버튼을 작게 축소",
    "[Change] 하단 버튼을 누르면 상세 항목이 스타크래프트 커맨드 카드처럼 격자로 펼쳐짐",
    "[Fix] 시작 일꾼 1명이 맵에 배치되지 않던 문제 수정 — 옛 저장에도 기본 일꾼 배치",
    "[Feat] 맵에서 일꾼을 누르면 선택되고 캐릭터 위 말풍선 자원 아이콘으로 캘 자원을 지시",
    "[Fix] 맵 드래그가 떨리며 이상하게 움직이던 문제 — 작은 떨림 무시 후 손가락을 그대로 따라감",
    "[Feat] 일꾼 직업 전향 — 나무꾼·어부·채집가·광부, 직업에 맞는 자원 채취 시 시간 절반·운반 +1 보너스"
  ]
},
{
  "version": "v2.1.49",
  "date": "2026-12-31",
  "title": "페이지 스크롤 제거 — 내부 스크롤로 전환",
  "items": [
    "[Fix] 페이지 자체 스크롤 제거 — 화면 높이를 고정하고 .app 내부에서만 스크롤하게 바꿔, iOS가 문서 스크롤 때 상단에 넣는 투명 그라데이션이 생기지 않게 함",
    "[Change] 머리(제목 바)는 상단에 고정(sticky)되고 내용은 그 아래에서만 스크롤 — 메뉴 전환·여행 상세 진입 시 내부 컨테이너를 맨 위로 되돌림",
    "[Fix] 팝업이 열리면 내부 스크롤 컨테이너도 함께 잠금"
  ]
},
{
  "version": "v2.1.48",
  "date": "2026-12-31",
  "title": "상단 블러 띠 근본 제거",
  "items": [
    "[Fix] 상단 블러 띠 근본 제거 — 홈화면 앱 상단에 겹쳐 있던 진한 핑크 그라데이션(standalone body::before)과 파스텔 배경 그라데이션을 전부 걷어내고 페이지 배경을 단색으로 통일",
    "[Fix] 상태바 스타일을 default로 바꿔 상태바 영역이 배경색(theme-color #EDF2FE)과 한 색으로 이어지게 하고, 메뉴 버튼의 backdrop blur도 제거 — 상단에 오버레이·그라데이션·blur 없음"
  ]
},
{
  "version": "v2.1.47",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 일꾼 채취 지정",
  "items": [
    "[Feat] 강화 시스템 확장 — 채취 속도·운반·보관함에 더해 가게 처리 속도(-8%/Lv)·가게 수익(+10%/Lv)·마케팅 효과(캠페인 유입 +25%/Lv)·배 운송(인원 +15%/Lv) 강화를 채취 패널 ⬆️ 강화 목록에서 돈 내고 강화",
    "[Change] 일꾼 채취 1회 = 게임시간 5분, 채취 속도 강화 업그레이드(돈 내고 강화)로 4·3·2·1분까지 단축",
    "[Remove] 자원 노드 터치 채취(퀵 보너스 +1) 제거 — 자원은 터치로 캐지 않음",
    "[Change] 채취 패널에서 일꾼을 선택하고 자원 아이콘을 눌러 캘 자원을 지정하면, 그 일꾼이 노드와 보관함을 왕복하며 채취·운반 반복",
    "[Change] 자원 노드를 탭하면 채취 패널이 열리고 일꾼 지정 방법 안내"
  ]
},
{
  "version": "v2.1.46",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 상단·확장·막 정리",
  "items": [
    "[Remove] 상단 상태바에서 계절 이모지(🌸)·날짜·날씨·평판 제거 — 주요 자원·시간·섬에 있는 방문객 수·섬 매력도만 표시",
        "[Remove] 하단 도크 확장 탭 제거(건설 안에 땅 사기·지우기만 유지) · 섬 레벨 단계/해금과 1막·2막·3막 구분 전부 제거 — 땅은 한 칸씩 구매만, 건물은 돈·자원 요건만 되면 전부 건설 가능",
        "[Change] 게임 방향을 전략 시뮬레이션으로 명시(GDD v3.25) — 건설 목록 비용순 정렬 + 카드에 투자 회수(🎯 몇 명 팔면 회수) 표시로 성장 순서 선택이 보이게",
        "[Change] 전략 시뮬레이션 시작 — 일꾼 1명으로 시작하고 채취 탭에서 돈 내고 일꾼 생산(2번째 250G부터), 시작 자금 800G, 자원 노드(나무·돌·철·금·채소·물고기) 머리 위에 자원 아이콘 배지를 띄워 자원이라고 한눈에 보이게"
  ]
},
{
  "version": "v2.1.45",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 가게별 맞춤 재고 품목 · 다크모드 HUD 선명 수정",
  "items": [
    "[Feat] src/lib/island/shopStockNames.ts 신규 — 19종 가게·시설 성격에 맞춘 재고 섹션 제목 + 4등급 품목명 + 이모지 매핑(테이크아웃 카페 ☕ 원두·음료 재료: 원두·컵 / 시럽·우유 / 스페셜티 원두 / 싱글오리진 에디션 · 드립커피 가게 ☕ 원두·로스팅: 하우스 원두 / 로스터리 원두 / 핸드드립 싱글오리진 / 게이샤 스페셜 랏 · 삼겹살집 🥓 고기·반찬 · 소고기집 🥩 한우·숙성육 · 한식집 🍚 쌀·반찬 재료 · 일식집 🍣 어패류·초밥 재료 · 양식집 🍝 파스타·스테이크 재료 · 샌드위치집 🥪 빵·토핑 재료 · 중국집 🥡 면·소스·야채 · 베이커리 🥐 밀가루·제빵 재료 · 기념품점 🎁 기념품·굿즈 · 목욕탕 🛁 어메니티·소모품 · 온천 ♨️ 입욕·어메니티 · 박물관 🏛️ 안내·굿즈 · 식물원 🍁 원예·식물 재료 · 빠지 🌊 수상 레저 용품 · 스키장 🎿 장비·리프트 · 전망대 🔭 관측·안내 용품 · 펜션 🛏️ 침구·어메니티 전부). 내부 4등급 tier(basic/local/premium/rare) · 기준가 8/14/28/55G · 매일 시세 0.8~1.3배 · 판매가 배율 ×1.0~2.4 · 신선도 7일(하락·폐기) · 품절 · 자동 발주 · 저장 구조(schema 9)는 그대로 — 기존 세이브 호환",
    "[Refactor] src/components/{IslandSheets,IslandView}.tsx · src/lib/island/gather.ts — 가게 관리 시트의 재고 섹션 제목·재고 범례·신선도 행·폐기 안내·품절 안내(‘품절 · {item} 채워 주세요’)·4등급 구매 버튼(이모지·품목명·aria-label)·자동 발주 도우미 안내·건설 카드 아이콘·구매/폐기/전환 토스트를 가게별 품목명으로 표시. 채취 트레이 채소·물고기 전환 버튼과 토스트는 재고를 받는 가게(테이크아웃 카페 우선 · findIngredientTarget export)의 품목명과 ‘{shop} 재고로 전환’ 안내를 함께 표시. 재고 없는 시설(전망대·박물관·빠지·식물원·스키장) 안내 문구도 ‘이 시설은 재고 품목 없이 운영돼요’로 정리",
    "[Fix] src/index.css — 가게별 맞춤 품목명이 길어져도 4열 등급 버튼과 재고 범례가 390px에서 넘치지 않도록 품목명 2줄 클램프·범례 줄바꿈 적용",
    "[Fix] src/index.css — 봉봉 아일랜드 다크모드 상단 상태바(.isl-hud .isl-hud-bar) 반투명 흐림 수정: `html[data-theme='dark'] .isl-hud .isl-hud-bar` 를 rgba(31,34,46,.98) 불투명 배경 · backdrop-filter none · 하단 테두리 rgba(255,255,255,.14) 로 통일해 라이트모드(.97)처럼 뒤쪽 캔버스(물·비)가 비쳐 보이지 않음",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts — 가게별 재고 섹션 19 · 품목명 76 · 안내 문구 8 = 103키 추가(ko 포함 4개 언어 키 수 일치·누락 0)",
    "[Docs] docs/BONGBONG_ISLAND_STATUS.md — 가게별 맞춤 재고 품목 개편·다크 HUD 수정 기록. v2.1.44(타이쿤 UI 리뷰 수정) 위에 머지. 버전 v2.1.45"
  ]
},
{
  "version": "v2.1.44",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 타이쿤 UI 사용성 리뷰 수정",
  "items": [
    "[Fix] 상단 캡슐 12개가 제멋대로 접히던 것 — 자원 6종(1줄)/평판·날짜·시계·날씨·손님·매력도(2줄)로 의도한 두 줄로 정리, 각 줄 폭에 고르게 배치",
    "[Fix] 상단 캡슐과 빈 공간이 섬 드래그·탭을 가로막던 것 — HUD 전체 터치 통과",
    "[Fix] 채취·설정 도크 아이콘만 배경이 없어 따로 놀던 것 — 네 탭 모두 색 타일로 통일",
    "[Fix] 작은 버튼 터치 영역 확대(판매·스킬업·토글·닫기 34~40px), 비활성 버튼은 흐리게, 채취·설정 패널이 섬을 거의 다 덮던 것(72/60dvh→56dvh), 토스트를 상단 캡슐 아래로 이동, 건설 카드 다음 카드가 더 보이게"
  ]
},
{
  "version": "v2.1.43",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 타이쿤 UI 개편",
  "items": [
    "[Change] 게임 UI를 상용 타이쿤 게임 형태로 개편 — 상단 자원은 떠 있는 둥근 캡슐(아이콘+숫자), 하단 도크는 큰 그라데이션 아이콘 버튼에 선택 시 골드로 떠오름, 패널은 크림 카드에 건물 카드 그림자, 버튼은 눌리는 입체(3D) 스타일",
    "[Change] 이전 각진 테두리 규칙을 둥근 모서리로 되돌림 — 팝업 없이 도크, 텍스트 최소·아이콘 중심은 그대로 유지"
  ]
},
{
  "version": "v2.1.42",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 13 — 일꾼 채취·자원 보관함·매력도·마케팅 사무실·연속 선박",
  "items": [
    "[Feat] src/lib/island/{gather,comments}.ts 신규 · types.ts · initialState.ts — 자원 6종(나무·돌·철광석·금광석·텃밭 채소·해안 물고기)을 Day 1 / Lv.1 부터 레벨 제한 없이 해금, Lv.1 시작 섬을 16×16 으로 넓히고(확장 16→20→26→32→38→44→52) 자원 보관함(시작 용량 150칸) · 마케팅 사무실 건물을 시작부터 배치(둘 다 이동 가능 · 철거 불가). 일꾼 2명이 노드 ↔ 자원 보관함을 실제로 왕복하며 자동 채취·보관(머리 위 자원 번들 · 캐는 중 흔듦 연출), 업그레이드 3종(도구 강화 Lv.1~5 채취 주기 8→4게임분 · 운반량 확장 5→17개 · 보관함 확장 150→900칸) + 일꾼 증원(최대 8명, 250G~), 시장 판매(1개/전부 · 금광석 18G · 철광석 6G · 물고기 4G · 채소 3G · 목재/돌 2G), 채소/물고기 3개 → 기본/로컬 식자재 1칸, 목재/돌/철광석 → 건설 자재 1:1 전환, 노드 톡 탭은 보너스 +1(20게임분 쿨다운 — 자동 채취를 막지 않음)",
    "[Feat] src/lib/island/appeal.ts 신규 · guests.ts — 섬 매력도(appeal 0~100, Day 1 = 10)와 관광객 10점 만점 만족도: 방문마다 웨이팅·속도(대기 게임분 · 처리 속도 비율) 32% + 음식·서비스 품질(식자재 등급/신선도 · 조리/서비스 스킬 · 가게 레벨) 43% + 유흥·즐길 거리(액티비티·체험 시설 · 벤치/가로등/꽃/나무/모닥불 조경 · 축제일) 25% → 1~10점. 떠날 때 최종 만족도 ≥6 이면 매력도 상승(6 +0.1 · 8 +0.35 · 10 +0.8) · <6 이면 하락, 0 하한. 매력도가 관광객 유입 배율(×0.5~×2.2)과 배 크기(작은 배 1~4명 → 중간 배 5~14명 → 큰 배 15명+)를 키운다. 리뷰 mood/별점(★1~5)도 10점 만족도에서 일관되게 파생, HUD 에 ✨ 매력도 표시",
    "[Feat] src/lib/island/{guests,comments,render}.ts — 운영 시간 내내 끊김 없는 수시 배(06:30~01:00 30게임분마다 2~3명 × 배율), 인원수에 따른 Canvas 2D 배 스프라이트 3종(작은 배 = 돛단배 · 중간 배 = 나무 캐빈 보트 · 큰 배 = 2~3층 관광선, 수상비행기·열기구 유지). 관광객 한줄평 말풍선: 만족 14종 / 불만 원인별 18종(대기·품절·유흥·품질) 재미있는 랜덤 멘트 + `8/10 ↑` 컴팩트 pill(동시 최근 5개 · 부드러운 페이드아웃 · i18n)",
    "[Refactor] src/components/{IslandView,IslandSheets,IslandCanvas}.tsx · src/index.css — 하단 도크를 `건설 · 채취 · 확장` 3버튼으로 정리(직원·마케팅 탭 제거 · 나가기는 HUD 우측 상단), 확장 메뉴는 도크 `확장` 탭과 건설 시트 안 양쪽에서 열림(v2.1.35 통합 유지). 직원 고용·스킬업은 가게 관리 시트 안에서만, 자동화 도우미(청소 로봇·자동 발주)도 가게 관리 시트로 이동. 자원 보관함 탭 → 채취 트레이(6종 판매/전환 · 일꾼 집중 순환 · 업그레이드 · 증원), 마케팅 사무실 탭 → 가게별 개별 홍보(400G · 오늘 하루 유입 가중치 ×2 · 판매 +15% · 홍보 중 배지) / 섬 전체 홍보(전단지·SNS·인플루언서·크루즈) 2탭. 초반 7일 미션 버튼·트레이 UI 제거(HUD 매력도 자리 확보)",
    "[Fix] src/lib/island/storage.ts · initialState.ts — schema_version 9 (v8→v9 마이그레이션): Lv.1 12×12 저장을 16×16 으로 센터 확장해 기존 건물·노드·손님·코인 유지, 자원 보관함·마케팅 사무실·철광석/금광석/채소/물고기 노드 보충, gather(보관함·일꾼·업그레이드)·appeal·marketing.shopAds·배 크기·한줄평 fx 정규화, 수시 배 시간표를 연속 스케줄로 전환. v1~v8 연쇄 마이그레이션 · 손상 복구 유지",
    "[Docs] docs/BONGBONG_ISLAND_STATUS.md · docs/BONGBONG_ISLAND_GDD.md — Phase 13 현황(🚀 배포됨) · 확장 크기 16×16~52×52 · 자원 6종/매력도/만족도/배 크기 규칙 기록. 버전 v2.1.36",
    "[Merge] main v2.1.31~v2.1.40 과 통합 — 땅 한 칸씩 사기/지우기(센터 이동 동반)·배속 제거(1x)·걷는 속도 상향·경로 스무딩·배 둥실과 배 디테일(중간 배=여객선 · 큰 배=크루즈 스프라이트에 그대로 적용)·전체 맵 프레이밍·자원 아이콘 HUD·조명 자동·레벨 해금 삭제·배치 이동 제거·모래 테두리 제거(마이그레이션 물고기 노드는 물가 잔디로)·미션 UI 삭제·설정 탭·주문/조리/대기줄 개선·건물 레벨 제거를 유지한 채 Phase 13 을 얹음. 하단 도크는 `건설 · 채취 · 확장 · 설정` 4버튼(직원·마케팅 탭 없음), 마케팅 사무실을 탭하면 Phase 13 마케팅 사무실 패널(가게별 개별 홍보 + 섬 전체 홍보 2탭), 확장은 도크 `확장` 탭과 건설 시트 안 양쪽에서 열림. 대기줄 이탈(인내 한계) 손님은 불만족으로 매력도에 반영, v8→v9 마이그레이션은 산 땅 좌표·손님 경로 캐시도 함께 정리"
  ]
},
{
  "version": "v2.1.41",
  "date": "2026-12-31",
  "title": "사이드 패널 열림·스크롤 수정",
  "items": [
    "[Fix] 사이드 패널이 툭 튀어나오던 것 수정 — 닫힌 위치가 그려진 뒤 열리게 해 왼쪽에서 미끄러져 들어옴, 포커스는 다 열린 뒤에 줘 화면 덜컹거림 제거",
    "[Fix] 사이드 패널에서 메뉴를 고르면 새 화면이 아래쪽에서 열리던 것 수정 — 스크롤 잠금 해제가 옛 위치로 되돌린 뒤 맨 위로 다시 올림",
    "[Fix] 사이드 패널 높이 100dvh 고정 — 아이폰 주소창 높이에 따라 패널 아래가 잘리거나 남지 않음"
  ]
},
{
  "version": "v2.1.40",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 건물 레벨 제거",
  "items": [
    "[Remove] 건물 레벨 시스템 삭제 — 가게·시설 이름표·관리 패널의 Lv 표시와 레벨업 버튼·비용 제거",
    "[Change] 레벨 효과는 기본값 고정 — 수용 인원 기본·단가 배율 ×1.0·처리시간 기본·재고 용량 30칸·기본 만족 확률 45% (직원 스킬 레벨은 유지, 옛 저장의 건물 level 값은 무시)"
  ]
},
{
  "version": "v2.1.39",
  "date": "2026-12-31",
  "title": "상단 블러 오버레이 제거 · 초반 7일 미션 제거 · 하단 설정 탭",
  "items": [
    "[Fix] 상단 블러 띠 제거 — 상태바 위 보라 그라데이션 오버레이(body::after)를 완전히 없애고, 배경 레이어 맨 위만 진한 핑크로 시작해 파스텔로 녹아들게 해 흰 상태바 글자는 읽히고 콘텐츠 위에는 아무것도 덮이지 않음. 페이지 배경은 화면 맨 위까지, 헤더 상단 여백 축소",
    "[Remove] 봉봉 아일랜드 초반 7일 미션 시스템·상단 미션 버튼 삭제 (터치 이벤트 유지, 옛 저장의 missions 값은 무시)",
    "[Remove] 게임 우측 상단 나가기(사이드 메뉴) 버튼 삭제 — 메뉴 복귀는 왼쪽 가장자리 스와이프",
    "[Feat] 하단 도크에 설정 탭 추가 — 소리 설정·구름 백업·새 게임·미리보기 진입점 복원"
  ]
},
{
  "version": "v2.1.38",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 순간이동 수정 · 주문/조리 · 대기줄 · 잔디 패턴 고정",
  "items": [
    "[Fix] 손님 순간이동 수정 — 표시 위치가 목표까지 걸어서 따라가게 해 프레임이 끊겨도 튀지 않음, 가게 안 손님은 창구 앞에 그대로 보임, 겹침 밀기·셔틀 스냅·2분 한 번에 진행 제거, 하선 페이드인",
    "[Feat] 테이크아웃 주문·조리 단계 — 한 명씩 주문 접수(🧾) 후 조리(🍳 진행 바·김) 시간을 거쳐 수령, 손님은 창구에서 대기",
    "[Feat] 주문 거절 — 재고 없거나 영업 종료(22시, 밤 시설 제외)면 주문을 받지 않고 악평 후 이탈",
    "[Feat] 대기줄 — 줄 간격을 좁혀 한 줄로 서고, 줄이 꽉 차거나 너무 오래 기다리면 이탈해 만족도에 반영",
    "[Fix] 잔디 텍스처 고정 — 땅을 사거나 확장해도 기존 잔디 체커·풀숲·꽃 무늬가 바뀌지 않음 (패턴 원점 저장)"
  ]
},
{
  "version": "v2.1.37",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 해금 제거 · 마케팅 오피스 · 모래 테두리 제거",
  "items": [
    "[Feat] 섬 모래 테두리 제거 — 가장자리 모래사장 없이 잔디가 바다까지 바로 이어짐 (옛 저장의 모래 타일도 잔디로 표시)",
    "[Feat] 배 그래픽 개선 — 선체 음영·둥근 창문·난간·구명튜브·굴뚝 연기·뱃머리 물보라 추가, 돛단배는 밧줄까지. 여객선·크루즈·셔틀·수상비행기 종류별 구분 강화",
    "[Feat] 섬 레벨 해금 삭제 — 모든 가게·시설·자동화·교통수단 처음부터 사용 가능 (비용·일정 조건만 유지, 레벨 확장은 땅 크기만)",
    "[Feat] 마케팅 오피스 건물 추가 — 하단 마케팅 탭 제거, 오피스(2×2)를 지어 선택하면 도크에서 마케팅 실행, 없으면 마케팅 불가",
    "[Feat] 도크 패널 텍스트 최소화 — 설명 문장 제거, 아이콘+숫자 위주 표시"
  ]
},
{
  "version": "v2.1.36",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 배치 항목 이동 제거 · 철거 아이콘",
  "items": [
    "[Feat] 배치 항목 이동 제거 — 건물·소품·길·가로등·벤치·꽃·텐트 등 맵에 배치된 모든 항목은 이동할 수 없고 철거만 가능",
    "[Feat] 철거 아이콘 — 항목을 선택하면 그 항목 위에 철거 아이콘이 뜨고, 한 번 누르면 확인 상태, 한 번 더 누르면 철거(코인 50%·자재 30% 환급)"
  ]
},
{
  "version": "v2.1.35",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 조명 시간 자동 · 상단 날짜 버튼 제거",
  "items": [
    "[Feat] 조명 자동 전환 — 아침·낮·저녁·밤 조명은 게임 시간 따라 자동으로만 바뀌고, 상단 수동 조명 버튼 제거 (옛 저장의 수동 조명도 무시)",
    "[Feat] 상단 날짜 변경(미리보기) 버튼 제거 — 날짜·시계 표시는 그대로 유지",
    "[Feat] 확장 메뉴를 건설 패널 안으로 통합 — 하단 도크 탭에서 확장 제거, 건설 안에 땅 사기·지우기·레벨 확장 메뉴 표시",
    "[Feat] 하단 탭 균등 정렬 — 탭 개수에 맞게 폭을 고르게 나눠 가짐"
  ]
},
{
  "version": "v2.1.34",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 땅 구매·삭제 터치 즉시 · 게임 상단 블러 수정",
  "items": [
    "[Feat] 땅 구매 터치 즉시 — 확장 탭에서 땅 사기 들어가 초록 칸을 탭하면 확인 버튼 없이 바로 구매돼 땅이 늘어나고, 모드가 유지돼 이어서 살 수 있음. 코인 부족하면 토스트",
    "[Feat] 땅 지우기 추가 — 확장 패널에서 진입, 한 칸씩 산 땅만 빨갛게 표시되고 탭하면 바로 삭제(원래 섬 땅·건물 있는 칸 불가), 마지막 칸 가격의 50% 환급. 산 땅 좌표를 저장해 레벨 확장·격자 이동 때도 따라감",
    "[Feat] 재생/스탑 버튼 제거 — 봉봉 아일랜드는 항상 재생되고, 02:00 하루 정산 때만 내부적으로 멈춤",
    "[Fix] 봉봉 아일랜드 상단 블러 띠 제거 — 홈화면 앱 상태바 그라데이션이 게임 HUD 위에 겹쳐 블러처럼 보이던 것(사이드 메뉴 열면 정상으로 보임)을 게임 화면에서는 끄고, HUD 바 배경 블러도 제거"
  ]
},
{
  "version": "v2.1.33",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 배속 제거 · 사람·배 움직임 자연화",
  "items": [
    "[Feat] 배속 제거 — 상단 버튼은 재생/일시정지만, 항상 1x로 흐름 (옛 저장의 2x/4x도 1x로)",
    "[Feat] 사람 이동 속도 상향 — 잔디 0.5→0.9칸/초, 돌길 0.8→1.35칸/초로 시원하게 걸음",
    "[Fix] 사람 움직임 자연화 — 경로를 저장해 따라 걷고(매 분 재계산해 되돌아가지 않음), 시야 트인 구간은 대각선으로 곧게, 가게 입장·반응 때 창구로 순간이동하지 않고 서 있던 자리 유지, 하선·대기줄 겹침 분리",
    "[Feat] 배 항로 자연화 — 직선이 아니라 살짝 휘는 곡선으로 접안은 감속·출항은 가속, 셔틀 보트도 곡선 항로"
  ]
},
{
  "version": "v2.1.32",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 배 둥실둥실 · 확장 시 전체 맵 프레이밍",
  "items": [
    "[Feat] 바다 위 배가 물에 떠 있는 느낌으로 위아래 둥실둥실 — 돛단배·여객선·수상비행기·크루즈·셔틀 보트·열기구 전부 둥실거림+살짝 기울기, 배마다 위상 다르게, 정박·일시정지 중에도 계속. 그림자·물결 고리도 둥실거림에 맞춰 커졌다 작아졌다",
    "[Feat] 섬이 확장될수록 전체 맵이 크게 보이게 카메라 조정 — 섬 전체가 화면에 들어오는 줌을 섬 크기 기준으로 계산(48×48도 전체 표시), 최소 줌 한계도 섬 크기에 맞춰 낮아지고, 레벨 확장·한 칸 땅 사기 후 섬이 화면을 넘치면 자동으로 축소해 전체 프레이밍",
    "[Feat] 상단 상태바에 보유 자원 개수 전부 표시 — 자재 합계 하나로 뭉쳐 있던 걸 코인·목재·돌·강철·유리·온기 각각 아이콘+개수(축약 숫자·작은 폰트)로 나눠 한 줄에 전부 보이게"
  ]
},
{
  "version": "v2.1.31",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 한 칸씩 땅 사기 · 도크 아이콘 UI · 각진 테두리",
  "items": [
    "[Feat] 봉봉 아일랜드 한 칸씩 땅 사기 — 도크 확장 패널에서 진입, 해안에 붙은 바다 칸이 초록으로 빛나고 탭하면 가격 표시 후 구매 확정, 구매 후에도 모드 유지해 이어서 구매. 가격은 Lv.1 첫 칸 70G, 산 칸마다 ×1.15·레벨마다 점증. 산 칸은 잔디 땅이 돼 건물 배치 가능, 레벨 확장 때도 유지, 기존 저장 호환(reclaimed 칸 수만 추가)",
    "[Feat] 하단 도크 탭에서 나가기 제거 — 나가기는 상단 상태바 작은 아이콘으로 이동",
    "[Feat] 도크 패널 아이콘 중심 개편 — 건설·직원·마케팅·확장·미션 항목을 큰 아이콘+짧은 이름+아이콘·숫자 비용/스탯(🪙🪵🪨🔩🪟·💰⏱️👥🍽️)으로 표시",
    "[Feat] 게임 UI 각지게 — 상단 상태바·하단 도크·트레이·카드·버튼 모서리 라운딩 제거",
    "[Feat] 왼쪽 상단 축제/이벤트 배너 제거 — 축제 당일 중앙 시작 타이틀과 벚꽃·눈 등 파티클은 유지"
  ]
},
{
  "version": "v2.1.30",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 BGM 섬나라 관광지풍 · 빗소리 추적추적",
  "items": [
    "[Feat] 봉봉 아일랜드 배경음악 교체 — 잔잔한 패드 루프(72 BPM) → 섬나라 관광지풍(96 BPM 8마디, C→G→Am→F): 우쿨렐레풍 스트럼(코드음 긁기) + 스틸드럼/마림바풍 멜로디 + 셰이커 리듬 + 베이스, 코드 합성이라 음원 파일 없음. 파도 환경음·볼륨/온오프 설정·배속 무관 1x 고정 유지",
    "[Fix] 빗소리 부드럽게 — 비 환경음 볼륨을 낮추고(0.66→0.34) 고역 노이즈를 저역 필터로 깎아 추적추적 내리는 질감으로, 간헐적 물방울 똑똑 소리 추가"
  ]
},
{
  "version": "v2.1.29",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 상단 상태바 390px 넘침·HUD 버튼 클릭 회귀 수정",
  "items": [
    "[Fix] src/index.css · src/components/IslandView.tsx — v2.1.25 상단 한 줄 상태바가 390px 화면에서 넘치던 회귀 수정: HUD 안에 줄바꿈용 `.isl-hud-break` 를 두고 `@media (max-width: 500px)` 에서 자원·날짜·시계·날씨·손님(1줄) / 미션·배속·조명·미리보기(2줄, 오른쪽 정렬)로 접는다 — 390px 실측 scrollWidth 446~473px(ko/en/ja/zh, 큰 숫자 955.4만 일 때) → 390px, 조명 전환·미리보기 버튼이 화면 밖(422~446px)으로 밀리고 배속 버튼이 6px 잘리던 것 해소. 2줄 모드 버튼 30×30px · 행 높이 63px · 축제 배너 top 80px · 501px 이상(PC 등)은 한 줄 그대로(최대 473px < 500px) · 380px 이하 간격 추가 축소",
    "[Fix] src/index.css — `.isl-hud .isl-hud-bar { pointer-events: auto }` 복원: v2.1.25 에서 `.isl-hud-row` → `.isl-hud-bar` 로 바뀌며 빠져, `.isl-hud { pointer-events: none }` 를 물려받은 HUD 버튼(미션 칩·배속·조명 전환·미리보기)이 캔버스에 가로막혀 눌리지 않던 문제 수정",
    "[Docs] docs/BONGBONG_ISLAND_STATUS.md — v2.1.29 · Phase 12 HUD 회귀 수정 기록 갱신. 버전 v2.1.29"
  ]
},
{
  "version": "v2.1.28",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 더블탭 축소 제거",
  "items": [
    "[Fix] 게임 화면 두 번 터치(더블클릭) 시 카메라가 초기화되며 축소되던 기능 제거 — 핀치 줌·드래그 이동은 그대로"
  ]
},
{
  "version": "v2.1.27",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 비 곧게 일자로만",
  "items": [
    "[Fix] 비 렌더링 — 바람 기울기·흔들림 제거, 빗줄기는 수직 직선으로만 내리고 길이·속도·투명도만 방울마다 분산, 바닥 물결 절제 (기울어져 엉망으로 보이던 것 수정)"
  ]
},
{
  "version": "v2.1.26",
  "date": "2026-12-31",
  "title": "아이폰 상단 블러 띠 제거 — 페이지가 화면 제일 위까지 꽉 차게",
  "items": [
    "[Fix] index.html apple-mobile-web-app-status-bar-style default→black-translucent — 홈화면 앱에서 상태바 영역이 분리돼 연분홍 theme-color 띠가 블러처럼 보이던 것 제거, 페이지 배경이 화면 제일 상단까지 이어짐",
    "[Fix] src/index.css — 상단 여백은 기존 env(safe-area-inset-top) 패딩(머리·메뉴 단추·드로어·로그인·동의·게임 HUD 등)으로 노치·다이나믹 아일랜드 회피 유지, standalone 라이트 모드는 상태바 흰 글자가 파스텔 바탕에서 읽히도록 상단에만 옅은 그라데이션(다크는 더 옅게)"
  ]
},
{
  "version": "v2.1.25",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 상단 한 줄 상태바 · 비 자연스럽게 · 축제 시작 연출",
  "items": [
    "[Fix] 상단 상태바 한 줄로 — 자원(🪙🪵✨★)·계절/일차·시계·날씨·👥손님·🎯미션·배속·조명·미리보기 전부 아이콘+숫자로 한 줄에, 큰 숫자는 만 단위 축약(정확한 값은 title/aria-label)",
    "[Fix] 배속 버튼 하나로 순환 — 누를 때마다 1x→2x→4x→일시정지, 현재 배속 표시(일시정지 땐 ⏸)",
    "[Fix] 상단 상태바·하단 탭바(도크) 화면 폭 꽉 채워 배치 — 여백 없이 edge-to-edge, safe-area 반영, 트레이는 위쪽 모서리만 둥글게",
    "[Fix] 비 자연스럽게 — 깊이 3겹, 방울마다 길이·속도·투명도 분산, 바람결에 기울기 흔들림, 어두운 기운·바닥 물결 옅게 (규칙적인 줄무늬 제거)",
    "[Feat] 축제 당일 이벤트 시작 연출 — 21~22일 축제일이 되면 화면 중앙에 「🌸 벚꽃야시장 시작!」 타이틀이 잠깐 떴다 사라지고(팝업 아님·터치 통과), 축제 파티클이 가득: 봄 벚꽃잎·여름 불꽃·가을 낙엽·겨울 눈"
  ]
},
{
  "version": "v2.1.24",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 12 검수·밸런스",
  "items": [
    "[Perf] src/lib/island/render.ts — 48×48+ 큰 섬 렌더 최적화: 정적 레이어 오프스크린 캐시 — 바다 배경 그라디언트(seaLayer, 화면 크기·dpr 이 바뀔 때만 재래스터)와 물속 그림자+섬 바닥(절벽·모래·잔디 체커·돌길·꽃, baseLayer — 씬/카메라/줌/화면 크기가 바뀔 때만 재래스터, 평소 drawImage 한 장) · 씬 키 참조 단축(LAST_ISLAND/LAST_BUILDINGS/LAST_NODES — 상태 배열 참조가 같으면 sceneKey 문자열 재생성 생략) · 그림 순서와 결과는 그대로. 헤드리스 소프트웨어 래스터 실측 Lv.7 48×48(건물 192채·손님 48명·밤 연출·4x): 모바일 390×844 2x rAF 평균 60.35→28.6~29.2ms (3회 측정) · p95 66.7→50ms · 16.6→35fps, PC 1280×800 32.0→19.6~20.3ms · 51fps, 초기 12×12 60fps 유지, 힙 13MB · 콘솔 오류 0",
    "[Fix] src/lib/island/shopOps.ts — 평판 보정(REPUTATION_PRIOR ★3.0): recentAverageRating 이 리뷰 25개 미만일 때 모자란 수만큼 초기 평판을 채워 `(리뷰 합 + 3.0 × (25 − n)) / 25` 로 계산(리뷰 1건 ★1 → 2.92 · ★5 → 3.08, 25개가 차면 순수 최근 25개 슬라이딩 평균) — 첫 리뷰 1~2건으로 평판이 ★1.0/★5.0 으로 튀어 Day 1부터 러시·급감이 요동치던 문제 수정(GDD §10-G ④)",
    "[Fix] src/lib/island/shopOps.ts — 만족도 곡선(loveShareFor): rollMood 의 대만족 비율을 60%(만족 확률 45%) → 95%(98%) 로 확대(만족 시 나머지는 보통·별로 없음, 만족 실패 시 보통 70%·별로 30% 유지) — 😍5·😐3·😤1 고정 분할의 기대 평점 상한 ★3.87 때문에 도달 불가였던 러시(★4.5+)·엔딩(★4.7)이 가능해짐(★3.21 → ★3.89 → ★4.63 → ★4.85), GDD §10-G ④",
    "[Fix] src/lib/island/missions.ts — 0원 루프 안전장치(소규모 재정비 모드): reliefModeActive · RELIEF_COIN_THRESHOLD(8G) — 코인이 기본 식자재 1칸 값에도 못 미치고 쓸 수 있는 식자재가 0칸이면 다음 30분 터치 주사위를 확정으로 띄워 최소 10G(표류 상자)로 다시 일어설 씨앗을 보장(GDD §10-B · §10-G ⑥)",
    "[Fix] src/lib/i18n/{en,ja,zh}.ts — 누락 번역 2키 추가: 다리(Bridge · 橋 · 桥) · 셔틀 정류장(Shuttle stop · シャトル乗り場 · 摆渡车站) — 화면에서 쓰는 한국어 키 330개 전수 검사 누락 0",
    "[Docs] docs/BONGBONG_ISLAND_GDD.md(v3.17) · docs/BONGBONG_ISLAND_STATUS.md — Phase 12 검수·밸런스 결과: Day 1 / Day 1~7 자동 플레이 시뮬레이션(미션 7/7 · 코인 500→약 6,000G · 평판 요동 없음) · 저장 손상 복구 · v1~v7→v8 연쇄 마이그레이션 · 뉴게임+ 백업 · 오프라인 · 모바일 390×844 라이트/다크/ko·en·ja·zh · PC 1280×800(앱 공통 최대 560px 중앙 칼럼) · Lv.7 48×48 스트레스, 실기기 미검증 항목 표 정리. 버전 v2.1.24"
  ]
},
{
  "version": "v2.1.23",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 11 사운드·연출·백업",
  "items": [
    "[Feat] src/lib/island/audio.ts 신규 — Web Audio API 코드 합성(외부 MP3 0): 잔잔한 섬 BGM(Cmaj7→Am7→Fmaj7→G6 · 72 BPM 8분음표, 게임 배속 1x/2x/4x와 무관하게 항상 1x 고정) · 환경음(파도·바람·새·귀뚜라미·비 — 시간대·날씨·계절 연동 ambientMixFor) · 효과음 10종(coin·place·demolish·levelup·gather·clean·touchReward·boatHorn·notify·ending) · 첫 사용자 제스처에서 AudioContext unlock(iOS Safari 대응) · visibilitychange/화면 이탈 자동 suspend · prefers-reduced-motion이면 생물 소리 중지. settings.sound 확장(enabled·bgm·sfx·ambient·volume·bgmVolume·sfxVolume·ambientVolume), schema_version 8 + v7→v8 마이그레이션",
    "[Feat] src/lib/island/{cloudBackup,useIslandCloudBackup}.ts 신규 — Supabase 자동 백업(60초 주기 + pagehide/visibilitychange/언마운트 + 02:00 정산): 로그인 유저만 동작(게스트·미로그인은 요청 0·콘솔 오류 0), GDD §10-G ⑦ 충돌 규칙(save_version 큰 쪽 → 같으면 updated_at 최신 → 동률은 유지), 다른 기기에서 리비전 100 이상 벌어지면 수동 선택(미리보기 충돌 안내), 진 쪽은 bongbong_save_logs 최근 10개 스냅샷 보관, 오프라인/실패는 로컬 유지 + 다음 60초 조용한 재시도. supabase/bongbong_island_saves.sql — 독립 bongbong_saves·bongbong_save_logs 테이블 + 본인(auth.uid())만 읽기/쓰기 RLS 단일 SQL 블록",
    "[Feat] src/lib/island/ambientFx.ts 신규 · render.ts · IslandCanvas.tsx · IslandView.tsx · IslandSheets.tsx — 연출: 저녁·심야·새벽 반딧불이(최대 16개) + 가끔 흐르는 유성(심야 6.5초·새벽 10초 주기), 봄·가을 꽃잎/단풍잎 3겹 깊이감(30/24개), 여름 낮 물결 반짝임(Sun glint 18개), 가게 창문·모닥불·가로등·등대 방사형 글로우 호흡 강화. prefers-reduced-motion·settings.reducedMotion이면 ambientTime 정지(정지 프레임). 미리보기 트레이에 소리 설정(마스터·배경음악·효과음·환경음 토글 + 0~100 슬라이더)과 구름 백업(마지막 백업 시각·지금 백업·서버에서 불러오기·충돌 선택) 추가. 상단 HUD 2줄 390px 간격 조정(미리보기 아이콘 잘림 수정), v2.1.22(`16ac9a6`)에서 빠진 Phase 10 연결(시설 레벨업·자동화 도우미·봉봉 스타 특전·뉴게임+·EndingScreen props)과 캔버스 연출(여객선·수상비행기·열기구·크루즈·청소 로봇·군도 셔틀·다리·펜션 숙박 배지·비시즌 휴업 팻말·19종 창문 불빛·교통 dataset)을 31b9eb5 기준으로 되살려 v2.1.22 비 렌더링 수정(weatherTime·두 겹 빗줄기·바닥 물결)과 함께 병합",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts 27키(소리·구름 백업), src/index.css Phase 11 스타일, 버전 v2.1.23"
  ]
},
{
  "version": "v2.1.22",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 상단 HUD 두 줄 · 비 그래픽 수정",
  "items": [
    "[Fix] 봉봉 아일랜드 상단 HUD 두 줄 재배치 — 1줄 자원(🪙🪵✨★ 아이콘+숫자 한 바)+🎯미션 배지, 2줄 계절·일차·시계·날씨(유입 배수)·👥손님 수+배속·조명·미리보기 아이콘. 텍스트 라벨·섬 크기·상태 칩 줄·조명/미리보기 따로 뜨던 버튼 제거(조명은 아이콘 탭 순환 자동→낮→저녁), 축제 배너 한 줄로 축소",
    "[Fix] 비 그래픽 — 날씨 파티클 전용 시간(weatherTime) 분리해 일시정지·reduce 모드에서도 비가 계속 내리고, 빗줄기 두 겹 125개로 진하게+바닥 물결 추가 (기존엔 게임 시간에 묶여 멈추면 얼어붙고 옅어 안 보였음)"
  ]
},
{
  "version": "v2.1.21",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 9 마케팅·미션·축제·날씨",
  "items": [
    "[Feat] src/lib/island/{season,marketing,missions}.ts 신규 — Phase 9 이벤트 로직: 날씨(절대 일차 시드 — 맑음 55%·흐림 20%·비 15%·바람 7%·무지개(비 다음 날) 3% · 겨울 비→눈 · 유입 비 ×0.75·바람 ×0.9·무지개 ×1.2·눈 ×0.8) · 계절 구간(1~10일 비수기 유입 ×0.7·식자재 시세 ×0.6 특가 · 11~20일 평수기 ×1.0 · 21~28일 성수기 ×1.4 · 21~22일 축제 유입 ×2.2·매출 ×1.3 · 계절 축제 4종 벚꽃야시장/불꽃축제/수확제/눈꽃마켓) · 러시/급감(★4.5+ 2일 유입 ×1.8 · ★2.5 이하 2일 ×0.4 · 재진입 쿨다운 3일) · 수시 선박 간격(★4.0+ 60게임분 / 그 외 90게임분) · 마케팅 4채널(전단지 300G 배 인원 ×1.3 1일·쿨다운 1일 / SNS 1,500G 유입 ×1.7~온기 최대 ×2.0 2일·쿨다운 3일 / 인플루언서 초청 5,000G 다음 날 확정 방문·쿨다운 7일 / 페스티벌·크루즈 제휴 25,000G 다음 축제일 11:00 크루즈 60명·쿨다운 14일 · todayAdSpend·todayExtraSales·totalAdSpend · 준비 경고 readinessFor) · 초반 7일 가이드 미션 자동 진행·보상(applyMissionEvent·claimMission·missionSummary) · 30초 터치 이벤트(게임 30분=1x 현실 30초마다 35% 확률 · 최대 3개 · 120게임분 만료 — 조개 20~60G·낚시 30~90G·황금 갈매기 150G+온기 2·표류 상자 10G+목재 3·돌 2)",
    "[Feat] src/lib/island/{guests,shopOps,build,world,types,initialState,storage}.ts — 관광객 유입 배율(마케팅 × 날씨 × 계절/축제 × 러시/급감)을 배 정원에 적용·크루즈 11:00 입항(하루 한 번) · 특별 손님(미식가 하루 8%·인플루언서 하루 5% + 마케팅 초청 확정 — 돛단배 탑승·하선 표시 special/boosted, 미식가 프리미엄·특산 만족 +10%p·대만족 고액 팁 +50%·평판 +0.1, 인플루언서 대만족 바이럴 다음 배 ×2(상한 정원 ×2)·SNS 리뷰, 불만족 시 1점 악평 3개) · 축제 매출 ×1.3 · 비수기 시세 0.6배(어제 시세 대가도 전날 구간 기준) · 광고·바이럴 손님 매출 todayExtraSales · rollDayChange 가 날씨 굴림·광고비/추가 매출 리셋·터치 리셋 · 배치·확장·로컬 식자재 구매·하선·평판 → 미션 진행도 · schema_version 6 + v5→v6 마이그레이션(weather·marketing·flow·touch·sim 특별 손님/바이럴 보충, 기존 저장 호환)",
    "[Feat] src/components/{IslandView,IslandSheets,IslandOverlays,IslandCanvas}.tsx · src/lib/island/{render,layout}.ts — 하단 도크 HUD 개편(v2.1.20) 위에 Phase 9 UI 연결: 상단 HUD 날짜 필 안 날씨 아이콘 · HUD 상태 칩(러시 모드/손님 급감·구간·오늘 유입) · 미션 트래커(island-quest 버튼 — 완료/보상 대기 점·방문객, 탭하면 도크 MissionSheet 트레이) · 실제 계절 축제 FestivalBanner(평소 D-day·21~22일 자동 활성) · MarketingSheet 실제 집행(적용 중/쿨다운/예약 표시·준비 경고·시즌 안내·비활성 버튼) · SettleSheet 광고비 실제 집행액 + 추가 매출 ROI 행 · 캔버스 계절/날씨 연출 drawSeasonWeather(벚꽃잎·여름 햇살·단풍잎·설원·빗줄기·눈송이·구름·바람·무지개) · 특별 손님 왕관/카메라 배지 drawSpecialBadges · 터치 이벤트 금빛 고리·아이콘 drawTouchEvents + hitTouchEvent 탭 판정(쓰레기보다 우선) · canvas.dataset(weather·season·special·touch·touchX/Y/kind)",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts 59키(미션 7종·날씨 6종·구간·축제 4종·마케팅 상태·터치 이벤트·특별 손님 리뷰 문구), src/index.css Phase 9 스타일(HUD 날씨·상태 칩·미션 트래커·마케팅/미션 트레이), 버전 v2.1.21"
  ]
},
{
  "version": "v2.1.20",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 게임 HUD·하단 도크 UI",
  "items": [
    "[Feat] 봉봉 아일랜드 UI를 게임 HUD·하단 도크 방식으로 개편 (GDD §13-2 v3.16) — 팝업·시트·모달 제거, 섬 캔버스 전체 화면 + 상단 자원/날짜·배속 HUD 필 + 좌측 방문객 트래커",
    "[Feat] 하단 도킹 메뉴 상시 고정(건설·직원·마케팅·확장·나가기) — 아이콘 탭하면 도크 안에서 트레이 전환(최대 하단 45%), 같은 아이콘 다시 탭하면 접힘, 건설 카드 가로 스크롤",
    "[Feat] 가게 탭 시 선택 링+이름표(이름·Lv·대기) + 도크 가게 모드(직원 ▲레벨업·재고·등급 구매·리뷰), 하루 정산·엔딩은 도크 트레이, 철거·새 게임은 도크 안 2단계 확인"
  ]
},
{
  "version": "v2.1.19",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 8 가게 운영",
  "items": [
    "[Feat] src/lib/island/shopOps.ts 신규 — 가게 운영 순수 로직: 직원 고용(가게당 최대 3명 · 1번째 300G/2번째 800G/3번째 1,800G · 인원당 처리 슬롯 +1) · 스킬 3축 Lv.1~10(스킬업 80×n^1.6G 반올림 — Lv.2 242G · 주력 축 ×1.5 · 조리 +1.2%p/Lv · 속도 처리시간 -3%/Lv · 서비스 +0.8%p/Lv·팁 +2%/Lv · 가게 스킬 = 소속 직원 중 축별 최고 레벨) · 식자재 4등급 재고·소모(최상 등급 우선, 같은 등급은 먼저 상하는 묶음) · 매일 시세(절대 일차 시드 0.8~1.3배 · 어제 대비 ↑↓ · 비수기 0.6배 특가는 Phase 9) · 신선도(프리미엄·특산 구매일 7 → 6일차 하락 보정·배율 가산분 절반 프리미엄 +6%p·×1.35 → 7일차 폐기) · 만족 확률(시설 기본 + 직원 스킬 + 식자재 등급/신선도 − 대기줄 − 쓰레기 + 사과 할인/리모델링 데이 → 5%~98% 클램프) · 판매가(기본 ×1.0/로컬 ×1.25/프리미엄 ×1.7/특산 ×2.4 × 레벨 보정 + 대만족 서비스 팁) · 악평 원인 분류(queue/soldout/trash/ingredient/skill/other) · 쓰레기(10명 퇴장당 1개 · 방치 5개부터 -2%p/개 최대 -10%p · 직접 청소 +2G·온기 +1) · 회복 액션(사과 할인 1,500G +15%p·단가 -20%·쿨다운 7일 · 리모델링 데이 4,000G +25%p·평판 하한 +0.2·쿨다운 14일)",
    "[Feat] src/lib/island/{guests,world,storage,initialState,types}.ts — 손님 입장 시 식자재 1칸 소모·재고 0이면 품절 헛걸음 1점 악평(매출 없음)·등급 배율 매출·악평 cause 기록·10명 퇴장마다 쓰레기 생성·리모델링 데이 평판 하한, startNextDayWorld 가 신선도 -1(0 이면 묶음 폐기 + opsLog)·시세 갱신·최근 25개 리뷰 슬라이딩 평판 재계산, schema_version 5 + v4→v5 마이그레이션(trash·market·recovery·opsLog·sim.exitedGuests 보충 · v3→v5 연쇄) · 리뷰 cause·손님 grade/fresh 정규화",
    "[Feat] src/components/{IslandSheets,IslandView,IslandCanvas}.tsx · src/lib/island/{render,scene,layout}.ts — ShopSheet: StaffBlock 공용 카드로 직원 고용/스킬업 실동작 · 재고·신선도 D-day/하락 경고·폐기 알림 · 등급별 오늘 시세(↑↓)·구매 · 최근 악평 원인 비율 막대 · 사과 할인/리모델링 데이(적용 중·쿨다운·토스트) · 품절 안내 / StaffSheet: 가게별 직원 카드·실제 고용/스킬업 / 가게 5종 탭 → 가게 관리 시트 / 캔버스: 가게 위 '품절' 팻말(drawSoldOutSign)·쓰레기 3종(drawTrash) 톡 탭 청소(hitTrash) · dataset(trash·soldOut·trashX/Y)",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts 46키(품절·오늘의 시세·추세·신선도 최상/하락·악평 원인 6종·회복 액션·쓰레기 청소·등급별 리뷰 문구), src/index.css 가게 운영 섹션 스타일, 버전 v2.1.19"
  ]
},
{
  "version": "v2.1.18",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 7 건설·배치·확장",
  "items": [
    "[Feat] src/lib/island/{build,layout}.ts 신규 — 자유 배치·겹침 검사(물·경계·건물·노드)·비용 차감(applyResourceDelta), 이동 무료·철거 환급(코인 50%·자재 30% 소수점 버림, 테이크아웃 카페·부두는 안전 규칙으로 보호), 자재 채집(나무 → 목재 3 재생 1일 · 바위 → 돌 3 재생 2일, 절대 일차 기준)·부두 상인 고급 자재(강철 12G · 유리 15G), 섬 확장 Lv.1 12×12→Lv.2 16×16…Lv.7(사방 offset 확장 · 기존 건물·길·조경·노드 상대 좌표 유지로 섬 중앙 그대로 · 부두만 새 남쪽 해안 중앙 자동 이동 · 손님·연출 좌표 동반 이동), 실제 배치 기준 다익스트라 길찾기(돌길 ×1.6 · 잔디 ×1.0 · 물·건물·노드 막힘), 부두 앵커·카페 입구/대기줄 6자리/창구 자리 실시간 계산, 아이소메트릭 기둥 높이 히트테스트",
    "[Feat] src/lib/island/{scene,render}.ts — 고정 PATH_TILES·LAYOUT 제거 → state.island.tiles·buildings·nodes 에서 실시간 씬 빌드(지형 체커·3단 절벽·물가 rim·돌길 타일 깃돌·가게 5종 공용 drawShop 팔레트·창문 불빛/김·가로등·벤치·나무·꽃·노드/그루터기·덤불), 건설 고스트 미리보기(초록=가능/빨강=불가 1×1·2×2 발자국), 선택 강조, 배치·이동 시 스케일 바운스 + 망치질·먼지 파편 파티클, 섬 크기 대응 카메라 bounds·defaultZoom(확장 시 자동 리핏), drawDock 동적 좌표",
    "[Feat] src/components/{IslandCanvas,IslandView}.tsx — 건설 모드(시트에서 건물·조경 선택 → 고스트 → 탭 확정·실패 사유 토스트), 일반 탭(카페=가게 관리 시트 · 다른 건물·소품=이동·철거 막대 · 나무·바위=채집), 편집 모드(편집 배너·선택 강조·이동/철거·보호 안내), 이동 모드 고스트, buildFx 연출, canvas.dataset(grid·buildings·nodes·nodesReady·ghost·mode·fxRun) 노출",
    "[Feat] src/components/IslandSheets.tsx — BuildSheet: 1막 가게 4종(샌드위치·베이커리·한식·삼겹살) 짓기 + 조경·길 5종(돌길·가로등·벤치·나무·꽃) 배치 + 이동·철거 모드 버튼 + 부두 상인 강철 12G/유리 15G 구매 / ExpandSheet: 확장하기 버튼 실제 실행·강철/유리 조건 체크·최대 레벨 안내",
    "[Feat] src/lib/island/{types,initialState,storage,guests,world}.ts — BuildingKind 9종 확장(가게 5·시작 소품 3·조경 5)·ResourceNode 타입·state.nodes, schema_version 4 + v3→v4 마이그레이션(nodes 추가·돌길 path 타일을 1×1 stone-path 건물로 보충·v2→v3→v4 연쇄), 초기 배치에 돌길 6칸 건물과 채집 노드 13개(나무 8·바위 5), 손님 FSM 이 매 게임 분 실제 부두→돌길→카페 입구 경로를 다시 계산(건물 배치 변경 즉시 재탐색)·대기줄 자리도 라이브 경로에서 산출",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts 36키(건설·이동·편집 모드·조경/길·부두 상인·오류/토스트 문구), src/index.css 건설 배너·편집 막대·조경/상인 섹션 스타일, 버전 v2.1.18"
  ]
},
{
  "version": "v2.1.17",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 6 손님 시뮬레이션",
  "items": [
    "[Feat] src/lib/island/{guests,world}.ts — 손님 시뮬레이션 로직 신규: 정기 돛단배(10:00·14:00·18:00 · 3명) + 수시 선박(09:00~20:00 사이 90게임분마다 2~4명, 정기와 같은 분이면 건너뜀), 배 상태 arrive(2분)→docked(손님 수+1분, 한 명씩 하선)→leave(2분), 손님 FSM walk(부두→돌길 0.8칸/게임분=잔디 1칸/2분×1.6)→queue(카페 앞 대기줄 6자리, 수용 3명×2 상한 초과 시 리뷰 없이 퇴장)→inside(처리 4게임분=1x 4초, 직원 1명 슬롯)→react(반응 2게임분)→leave(부두로 돌아가 사라짐), 만족 확률 = 시설 기본 Lv.1 45%(Lv.5 92%) + 대기줄 4명부터 -4%p/명(최대 -24%p) → 5%~98% 클램핑 → 대만족 60%/보통 30%/별로 10%(실패 시 보통 70%/별로 30%), 매출 = 기본 단가 25G × 시설 레벨 보정 × 식자재 등급 배율(Phase 8 전 ×1.0) + 대만족 팁 20%(5G), applyResourceDelta 코인 적립 · todaySales · todayGuests · totalGuests 누적, 최근 25개 리뷰 슬라이딩 평균 평판 · 평판 로그, advanceWorld(시계+손님 1게임분씩 진행 — 배속 1x/2x/4x·일시정지 그대로)·startNextDayWorld(다음 날 06:00 · 오늘 손님/방문객/배 시간표 리셋 · 누적 방문객 유지)",
    "[Feat] src/lib/island/{types,initialState,storage}.ts — GuestSimState(guests·boats·fx·todayGuests·totalGuests·nextRegularIndex·nextOccasionalMinute·nextId·seed) · GuestPhase · IslandGuest · IslandBoat · IslandFx 타입 추가, schema_version 3 + v2→v3 마이그레이션(지금 시각 기준 다음 배 시간표로 sim 생성 — 지난 배를 몰아 부르지 않음), 손님·배·연출 상태 정규화(최대 48·6·32개), useIslandGame 이 매 게임 분 advanceWorld 호출",
    "[Feat] src/lib/island/render.ts · src/components/IslandCanvas.tsx — Canvas 2D 손님·배·연출: 손님 그림 6종(guest0~guest5) 걷기 다리 애니메이션·좌우 방향, 도착/출발 돛단배(멀리서 접안 → 잠시 머묾 → 출발, 접안 중 고정 배 소품 숨김), 반응 말풍선(하트 눈/점 눈/> < 눈 벡터 얼굴) + 코인 팝업(+25G/+30G 떠오르며 사라짐), 가게 안에 손님이 있으면 창문이 밝아지고 차양 위 김, 화면 밖 컬링, 캔버스 rAF 가 게임 분 안의 소수 분(extraMinutes)을 따로 쌓아 1게임분 갱신 사이를 보간 — 일시정지면 멈추고 배속이면 빨라짐, canvas.dataset(guests·queued·inside·reacting·boats·fx·minute·busy·paused)",
    "[Feat] src/components/IslandView.tsx · IslandSheets.tsx · scene.ts — IslandView 가 state.sim 을 캔버스에 넘기고 다음 날 startNextDayWorld 호출, 손님 자리 더미 캐릭터 3명과 돌길 왕복 더미 1명 제거(바리스타·텐트 주민만 유지), SettleSheet 영수증에 '방문객 N명' 행 추가(실제 todayGuests), ShopSheet 최근 리뷰 12건 표시",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts 10키(방문객 · 리뷰 문구 9종), 버전 v2.1.17"
  ]
},
{
  "version": "v2.1.16",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 5 시간·자원 로직",
  "items": [
    "[Feat] src/lib/island/{clock,lighting}.ts — 게임 시계: 현실 10초 = 게임 10분(1x 현실 1초 = 게임 1분), 하루 06:00(360) → 02:00(1560) 1,200게임분(1x 현실 20분), 10분 단위 표시(displayMinute), 배속 1x/2x/4x(withSpeed), 재생/일시정지(withPaused), 02:00 자동 정지, startNextDay(다음 날 06:00 · todaySales/waiting 0 리셋 · 계절 28일 순환 nextSeasonDay — 겨울 28일 → 다음 해 봄 1일 year+1), 시간대 조명 bandForMinute(아침 06:00~08:50 · 낮 09:00~16:50 · 저녁 17:00~19:50 · 심야 20:00~23:50 · 새벽 00:00~02:00) · lightingOverride(낮/저녁 미리보기)",
    "[Feat] src/lib/island/resources.ts — applyResourceDelta(state, delta) 순수 함수: 코인·목재·돌·강철·유리·온기 0 하한 클램프(파산 없음), 평판 ★1.0~5.0 클램프, 원래 상태 불변, 바뀔 값이 없으면 같은 참조 반환",
    "[Feat] useIslandGame · IslandView · IslandCanvas — requestAnimationFrame 게임 시계 루프(경과 × 배속, 프레임 상한 1000ms), 상단 바 재생/일시정지 · 1x/2x/4x 버튼 실동작(aria-pressed, time.speed · time.paused 저장·복원), visibilitychange hidden · pagehide · 화면 전환 언마운트 시 자동 일시정지 + 멈춘 시점 즉시 저장, 02:00 도달 시 하루 정산 자동 열림(하루 한 번 · 닫아도 ▶ 누르면 다시 열림)",
    "[Feat] render.ts · IslandCanvas — 시간대별 5밴드 조명 가중치 크로스페이드(복숭아빛 아침 · 맑은 낮 · 노을 저녁+점등 · 별밤 심야 별·달 · 은하수 새벽), 시간대별 불빛 세기·비네트, canvas.dataset.lighting 다섯 밴드",
    "[Feat] IslandSheets(SettleSheet) — 하루 정산 시트를 더미 8,420G에서 실제 상태로 교체: '{season} {day}일 정산', 매출은 buildings.todaySales 합(Phase 5 매출 로직 없음 → 0G), 광고비 0G, 순이익 0G, 리뷰 하이라이트 state.reviews, 02:00 정산의 [다음 날 시작] → startNextDay, 미리보기로 열면 안내 + 닫기. dummy.ts REVIEWS·SETTLE 제거",
    "[Feat] storage · initialState · types — schema_version 2 + v1→v2 마이그레이션(v1 settings.lighting → lightingOverride null 자동 조명 · paused false 재생), Lighting 5밴드 타입 · settings.lightingOverride · 초기 상태 paused false·morning · minute 범위 360~1560",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts 9키(아침·심야·새벽·재생·일시정지·배속 {speed}x·시간대 자동 조명·{season} {day}일 정산·미리보기 안내), src/index.css 재생/배속/자동 조명 버튼 스타일, 버전 v2.1.16"
  ]
},
{
  "version": "v2.1.15",
  "date": "2026-12-31",
  "title": "봉봉 아일랜드 Phase 4 데이터구조·저장",
  "items": [
    "[Feat] src/lib/island/{types,initialState}.ts — 봉봉 아일랜드 게임 상태 타입(시간·자원·섬 타일·건물·직원 스킬 3축·식자재 4등급/신선도 슬롯·평판·리뷰 로그·7일 가이드 미션·설정, save_version·schema_version·updated_at)과 GDD §3-2 초기 상태 팩토리: Lv.1 12×12 타일(모서리 물·모래 해변·잔디·부두→카페 돌길 8칸), 테이크아웃 카페 Lv.1 (5,3) 1×2 · 텐트 (3,5) 2×2 · 모닥불 (7,6) · 나무 부두 (5,11) 2×1, 카페 소속 직원 1명(스킬 Lv.1), 기본 식자재 30칸, 코인 500G·목재 20·돌 10·온기 10·평판 3.0, 봄 1일 06:00 일시정지·낮",
    "[Feat] src/lib/island/{storage,useIslandGame,selectors}.ts — localStorage(rb_bongbong_island_save) 즉시 저장 + 350ms 디바운스 + 10초 자동 저장 + visibilitychange/pagehide/unmount flush, schema_version 마이그레이션 자리·save_version 검증·상태 정규화, 손상 JSON·미래 스키마·타입 오류는 원본을 rb_bongbong_island_save_corrupt 에 남기고 초기 상태로 안전 복구(콘솔 오류 없음)",
    "[Feat] IslandView · IslandSheets — 상단 바(봄 1일·06:00·1x 배속), 자원 바(500G·자재 30·온기 10·평판 3.0), 12×12 배지, 가게 관리·건설·직원·마케팅·확장 시트의 더미 고정값을 실제 IslandState에서 읽도록 교체(카페 Lv.1·직원 1/3 Lv.1·재고 30/30칸·신선도 없음·리뷰 빈 상태·확장 조건 ✓/✕ 실제 보유량 비교). 낮/저녁 조명 토글은 time.lighting·settings.lighting을 바꿔 저장되고 새로고침 후에도 유지",
    "[Feat] IslandSheets · PreviewSheet · src/index.css — 미리보기 시트에 새 게임(초기화) 항목과 확인 팝업(취소/초기화) 추가 → 확인 시 localStorage를 지우고 초기 상태로 복원(코인 500G·봄 1일 06:00·낮) 후 토스트, .isl-confirm·.isl-btn.is-danger·.isl-cond li.is-off 스타일",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts · src/lib/island/dummy.ts — 계절·날짜·초기화·미션 등 24키 번역 추가, dummy.ts에서 ISLAND_STATE·CAFE 더미 값 제거(GDD 정적 목록과 미리보기 견본만 유지)"
  ]
},
{
  "version": "v2.1.14",
  "date": "2026-12-30",
  "title": "봉봉 아일랜드 Phase 3 시트·팝업 화면",
  "items": [
    "[Feat] IslandSheets — DragSheet 를 그대로 쓴 바텀시트 6종(건설·직원·마케팅·확장·가게 관리·하루 정산)과 미리보기 시트: 건설은 1막/2막/3막 탭 + 19종 가게·시설 비용(코인·목재·돌·강철·유리)·단가·처리시간·수용·주력 스킬 더미(2막 Lv.3·3막 Lv.5 잠금), 직원은 가게별 직원 1/3·스킬 3축(조리·속도·서비스) 10칸 게이지와 80×n^1.6 스킬업 비용·고용 800G, 마케팅은 전단지·SNS·인플루언서·크루즈 제휴 4채널 카드, 확장은 Lv.1 12×12 → Lv.2 16×16(500G·목재 30·돌 20) 조건 체크·새로 열리는 것·7단계 확장 로드맵. 액션 단추는 모두 \"다음 단계에서 실제로 동작해요\" 1줄 토스트만 띄운다(구매·고용·레벨업·저장 로직 없음)",
    "[Feat] ShopSheet · IslandCanvas · src/lib/island/scene.ts — 캔버스 짧은 탭(8px 미만·500ms 미만·한 손가락) 판정과 hitCafeWorld 아이소메트릭 기둥 히트테스트로 테이크아웃 카페 탭 → 가게 관리 시트(대기 2명·오늘 매출 1,240G, 직원 스킬 3축 + 고용 +, 재고 18/30칸 등급 4색 게이지, 식자재 등급 구매 기본 8G·로컬 14G·프리미엄 28G·특산 55G, 신선도 D-4, 레벨업 320G, 리뷰 보기 더미 4건). 드래그·핀치·휠 줌은 그대로 카메라 조작에만 쓰이고, 카페 위 마우스 커서 pointer, canvas dataset 에 카페 화면 좌표(cafeX/cafeY) 노출",
    "[Feat] IslandOverlays — 하루 정산 시트(매출 8,420G·광고비 -1,500G·순이익 6,920G·리뷰 하이라이트 3건·다음 날 시작), 축제 배너(🌸 벚꽃야시장·21~22일 개최 · 재고 준비!·D-9·닫기), 엔딩 성적표 전체 화면(Lv.7 · ★4.8 · 누적 5,214명·목표 3개·뉴게임+ 시작), 자원 바 아래 1줄 토스트 IslandToast(2.4초 자동 닫힘, 재표시 시 애니메이션 재생)",
    "[Feat] IslandView · src/index.css — 하단 건설·직원·마케팅·확장 버튼과 캔버스 왼쪽 아래 '미리보기' 버튼을 시트에 연결, 시트 아래로 쓸어 닫기(DragSheet swipeDownAnywhere)·바깥 탭·×·Esc 닫기, .isl-sheet·.isl-ending·.isl-festival·.isl-toast 클래스 라이트/다크 테마 스타일 추가",
    "[Feat] src/lib/island/dummy.ts · src/lib/i18n/{en,ja,zh}.ts — GDD §8-12·§10-D·§10-G 확정 수치를 옮긴 더미 데이터(19종·마케팅 4채널·확장 7단계·식자재 4등급·리뷰·정산·축제·엔딩)와 새 UI 문구 139키 번역 추가"
  ]
},
{
  "version": "v2.1.13",
  "date": "2026-12-30",
  "title": "봉봉 아일랜드 Phase 2 섬 화면",
  "items": [
    "[Feat] IslandCanvas · src/lib/island/{iso,scene,render}.ts — Canvas 2D 아이소메트릭 12×12 시작 섬 렌더러 신규: 잔디 체커·모래 해변·3단 흙 절벽·물가 거품/물결 고리, 고정 배치 오브젝트(테이크아웃 카페 간판·차양·서비스 창, 텐트, 모닥불·장작·벤치, 나무 부두·등대, 돛단배, 깃돌 돌길, 나무·야자·소나무·덤불·꽃·바위·펜스·입간판·등롱)와 작은 캐릭터 6명(서 있는 5명 + 돌길 왕복 1명). requestAnimationFrame 루프(언마운트 시 cancel), devicePixelRatio 선명 렌더, prefers-reduced-motion 시 정지 프레임",
    "[Feat] IslandCanvas — 드래그 이동·두 손가락 핀치 줌·PC 마우스 드래그/휠 줌·더블클릭 카메라 초기화, 월드 경계 클램프와 줌 0.55~2.4 제한, 캔버스 touch-action:none",
    "[Feat] IslandView · src/index.css — .isl-canvas 플레이스홀더를 섬 캔버스로 교체, 캔버스 우측 상단 낮/저녁 조명 토글(노을 multiply 오버레이 + 카페 창문·모닥불·등롱·부두 등대·배 등롱 방사형 글로우), 좌측 하단 12×12 배지",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts — 조명 전환·낮·저녁·테이크아웃 카페·섬 지도·섬 크기 6키 번역 추가"
  ]
},
{
  "version": "v2.1.12",
  "date": "2026-12-30",
  "title": "봉봉 아일랜드 Phase 1 화면 뼈대",
  "items": [
    "[Feat] IslandView — 봉봉 아일랜드 화면 뼈대: 상단 바(☰·날짜 '봄 12일'·시계 14:30·재생/배속 1x/2x/4x 더미) 48px, 자원 바(코인 12,480·자재 320·온기 86·평판 4.8 더미) 36px, 섬 캔버스 플레이스홀더, 하단 액션 바(건설·직원·마케팅·확장 버튼 높이 56px·바 64px, Phase 1 무동작) — 라이트/다크 테마 토큰 대응, 390px 기준 가로 넘침 0",
    "[Feat] SidePanel · Icons · App · types — 사이드 메뉴에 '봉봉 아일랜드' 독립 메뉴 추가(IconIsland, dr-nav-ico.is-island), AppView 'island'·lazyWithRetry(loadIslandView)·readView 세션 복원·idle 프리로드, island 화면에서 리치봉봉 머리·배너 숨기고 .app.is-island 전체 높이 레이아웃",
    "[Feat] src/lib/i18n/{en,ja,zh}.ts — 봉봉 아일랜드 화면 레이블 16키 번역 추가"
  ]
},
{
  "version": "v2.1.11",
  "date": "2026-12-28",
  "title": "2세 계획 목록·상세 분리",
  "items": [
    "2세 계획을 여행계획처럼 단계 목록 → 상세 탭(체크리스트·지원금·비용·검진·접종)으로 나눔, 비용은 재무결산식 요약표·항목별 금액"
  ]
},
{
  "version": "v2.1.10",
  "date": "2026-12-28",
  "title": "요리 기록 날짜 글자 위치",
  "items": [
    "해먹은 날 날짜 글자를 만든 사람 칸과 같은 높이로 가운데 맞춤"
  ]
},
{
  "version": "v2.1.9",
  "date": "2026-12-27",
  "title": "팝업 배경 스크롤 잠금",
  "items": [
    "팝업·시트가 열려 있을 때 바깥 화면이 움직이지 않게 잠금"
  ]
},
{
  "version": "v2.1.8",
  "date": "2026-12-26",
  "title": "초대 팝업 정리",
  "items": [
    "초대 팝업에 어디에 초대하는지 표시, 권한 설명과 이메일 지우기 추가",
    "함께 있는 사람 목록을 카드로 정리"
  ]
},
{
  "version": "v2.1.7",
  "date": "2026-12-26",
  "title": "여행 목록 함께 보는 사람",
  "items": [
    "여행 목록 제목 옆에 함께 보는 사람 아이콘 표시"
  ]
},
{
  "version": "v2.1.6",
  "date": "2026-12-26",
  "title": "여행 사진 편집 버튼 배치",
  "items": [
    "여행 사진 탭 편집 버튼을 큰 사진 오른쪽 아래 작은 알약 버튼으로 이동"
  ]
},
{
  "version": "v2.1.5",
  "date": "2026-12-26",
  "title": "가계부 공유링크 버튼 제거·여행 사진 저장",
  "items": [
    "가계부 화면 오른쪽 아래 1시간 보기 링크(공유링크) 생성 버튼 제거",
    "여행 사진 편집은 저장 버튼을 눌러야 추가·삭제·순서가 반영 (취소하면 그대로)"
  ]
},
{
  "version": "v2.1.4",
  "date": "2026-12-26",
  "title": "일정관리 달력 스와이프·일정 바로 삭제",
  "items": [
    "일정관리 달력을 좌우로 밀면 애니메이션과 함께 다음/이전 달로 이동",
    "일정 수정 팝업에서 삭제 버튼을 누르면 확인 없이 바로 삭제"
  ]
},
{
  "version": "v2.1.3",
  "date": "2026-12-25",
  "title": "카테고리별 접기·펼치기 아이콘",
  "items": [
    "카테고리별 지출 접기/펼치기 글자 버튼을 화살표 아이콘 버튼으로 변경"
  ]
},
{
  "version": "v2.1.2",
  "date": "2026-12-25",
  "title": "가계부 달력 날짜 누름",
  "items": [
    "날짜를 번갈아 누를 때 손가락 흔들림이 스와이프로 먹혀 선택 표시가 사라지던 문제 수정",
    "달력 빈칸(다른 달 날짜) 눌림 차단, 달을 넘기면 날짜 선택 풀림"
  ]
},
{
  "version": "v2.1.1",
  "date": "2026-12-25",
  "title": "설정 화폐 단위",
  "items": [
    "설정에서 화폐 단위(원·달러·엔·위안·유로·파운드) 고르기, 앱 전체 금액 단위 표기에 바로 반영",
    "단위 표기만 바뀌고 저장된 금액 숫자는 그대로 (환율 변환 없음), 고른 값은 이 기기에 저장"
  ]
},
{
  "version": "v2.1.0",
  "date": "2026-12-25",
  "title": "앱 다국어 지원(한·영·일·중) · 설정 언어 전환",
  "items": [
    "[Feat] src/lib/i18n.tsx · src/lib/i18n/{en,ja,zh}.ts — 외부 라이브러리 없는 자체 i18n 모듈(I18nProvider·useI18n·tr), 번역 키=한국어 원문 616키 3개 사전(en·ja·zh, 없으면 한국어 폴백), localStorage rb_lang 저장·<html lang>(zh→zh-Hans)·data-lang 동기화, 저장소 이벤트로 다른 탭 변경도 따라감",
    "[Feat] SettingsView LanguageRow — 설정 → 언어 팝업(radiogroup)에 한국어·English·日本語·简体中文 4개 카드, 고르면 즉시 앱 전체 재렌더·rb_lang 저장(재접속 유지), Login 하단 .login-langs pill로 로그인 전에도 언어 전환",
    "[Feat] 다국어 적용 — SidePanel·SettingsView(팝업·배지·상태값 전부)·App(헤더·토스트·배너·확인창)·Login·SummaryCard·CategoryBar·MonthBar·EntryList·EntryRow·DayEntries·ExpenseCalendar·EntryForm·AddSheet·EditSheet·ConfirmDialog·RenameLedgerDialog·InviteDialog·EventDialog·ScheduleView·DDaySection·SharedView·InfoDialog·ChangelogDialog·OnboardingDialog·ConsentGate·LazyView·BabyPlanView·CookbookView·RecurringView·TravelPlanView의 핵심 레이블·탭·헤더·요약 지표",
    "[Feat] format.ts · DatePicker — 요일·monthText·dayCore·won()을 선택 언어에 맞게 출력, 사용자 입력 데이터(내역 메모·일정 제목·요리 이름·여행 제목·사람 이름·DB 저장 카테고리)는 변형하지 않음",
    "[Feat] index.html · index.css — Noto Sans JP/SC @font-face(public/fonts/NotoSansJP-var.woff2·NotoSansSC-var.woff2)와 html[lang]별 폰트 스택 적용, 부팅 스크립트로 첫 화면부터 rb_lang·lang 반영",
    "[Fix] ja 금액 단위 'ウォン'이 지표 칸에서 잘리던 문제(.m-value i 축소), en·ja·zh에서 KRW·ウォン·韩元이 긴 재무결산 표 숫자가 말줄임 되던 문제(.rc-month-row .m-value b·i 조정)"
  ]
},
{
  "version": "v2.0.42",
  "date": "2026-12-25",
  "title": "about 4개 언어(한·영·일·중) 지원·다국어 릴스",
  "items": [
    "[Feat] public/about-en.html · about-ja.html · about-zh.html — about 소개 페이지 영어(Richbongbong)·일본어(リッチボンボン)·중국어 간체(Richbongbong) 번역본 추가, 히어로·릴스 플레이어 5씬·왜 리치봉봉·화면 소개 4장·기능 칩·푸터 모두 현지화",
    "[Feat] public/about.html 포함 4개 페이지 — sticky 헤더에 언어 전환 pill(KO/EN/JA/ZH, 390px 모바일에서 한 줄 유지) 추가, 상호 hreflang(ko/en/ja/zh-Hans/x-default)·og:locale·canonical·JSON-LD inLanguage·sitemap.xml 4개 URL 등록",
    "[Feat] 릴스 영상 — 1080×1920 5씬 xfade 0.5초·14초 mp4 3종(public/media/richbongbong-reels-{en,ja,zh}.mp4, 각 ~1.2MB, H.264 High yuv420p +faststart 무음) 제작, 각 언어 페이지 '영상으로 보기'·'릴스 영상 저장(.mp4)' 버튼에 연결",
    "[Feat] public/fonts/NotoSansJP-var.woff2 · NotoSansSC-var.woff2 — 각 페이지에 쓰인 글자만 담은 Noto Sans JP/SC 가변 서브셋 woff2(OFL)로 일본어·중국어 폰트 렌더 통일"
  ]
},
{
  "version": "v2.0.41",
  "date": "2026-12-25",
  "title": "순서 바꾸기 애니메이션·손잡이 제거",
  "items": [
    "항목을 꾹 눌러 끌면 손가락을 따라 움직이고 다른 항목이 밀려나는 애니메이션 (재무결산·여행·사진 등 이동 가능한 모든 영역)",
    "순서 바꾸기 손잡이(점 무늬) 아이콘 제거"
  ]
},
{
  "version": "v2.0.40",
  "date": "2026-12-25",
  "title": "요리일지 달력 스와이프·사진 순서",
  "items": [
    "요리일지 기록 달력을 좌우로 밀어 달 넘기기, 손가락 따라 움직이는 애니메이션",
    "사진 넣는 화면(요리일지 기록·도전, 여행 목록 사진)에서 사진을 꾹 눌러 끌어 순서 바꾸기",
    "팝업 바깥 영역을 누르면 닫히기 (안내 팝업·나라 목록 포함)"
  ]
},
{
  "version": "v2.0.39",
  "date": "2026-12-25",
  "title": "재무결산 항목 순서 바꾸기",
  "items": [
    "이체현황·월간·비정기 항목 오른쪽 손잡이를 잡고 끌어 순서 바꾸기 (줄 꾹 눌러 끌기도 그대로)"
  ]
},
{
  "version": "v2.0.38",
  "date": "2026-12-25",
  "title": "about 숏폼 릴스·소개 페이지 개편",
  "items": [
    "[Feat] public/about.html — 9:16 숏폼 릴스 플레이어 추가: 가계부·여행 정산·요리일지·재무결산·CTA 5개 장면, 상단 자동 진행 프로그레스 바, 좌우 탭·화살표 이동, 일시정지/재생 토글, '영상으로 보기' 전환과 richbongbong-reels.mp4 저장 버튼",
    "[Feat] 릴스 영상 제작 — 1080×1920 HTML/CSS 장면(실제 앱 화면 캡처 public/media/reels/*.webp)을 ffmpeg 크로스페이드로 이어 public/media/richbongbong-reels.mp4 (1080×1920·30fps·14초·H.264 yuv420p·faststart·1.7MB)",
    "[Feat] public/about.html — NanumSquareRound 폰트(public/fonts/)와 파스텔 핑크·블루 배경으로 앱 톤 통일, 화면 소개 2열 배치, 다크 모드 대비 맞춤"
  ]
},
{
  "version": "v2.0.37",
  "date": "2026-12-25",
  "title": "여행 사진 순서 바꾸기",
  "items": [
    "여행 사진 탭 격자에서 사진을 꾹 눌러 끌어 순서 바꾸기 (서버에도 저장)"
  ]
},
{
  "version": "v2.0.36",
  "date": "2026-12-25",
  "title": "목록 사진 전체 보기",
  "items": [
    "여행 목록에서 사진을 누르면 상세로 가지 않고 사진 전체 보기로 열림 (머리줄·설명은 상세로)",
    "요리일지 피드·상세에서 사진을 누르면 전체 보기로 열림 (다른 부분은 상세로)"
  ]
},
{
  "version": "v2.0.35",
  "date": "2026-12-25",
  "title": "사진 전체 보기",
  "items": [
    "여행 사진 탭에서 큰 사진을 누르면 전체 보기로 열림 (좌우로 넘기기, ×·빈 곳 눌러 닫기)"
  ]
},
{
  "version": "v2.0.34",
  "date": "2026-12-24",
  "title": "사진 탭 바로 이동",
  "items": [
    "사진 탭 격자에서 다른 사진을 누르면 애니메이션 없이 바로 이동 (스와이프할 때만 넘어감)"
  ]
},
{
  "version": "v2.0.33",
  "date": "2026-12-24",
  "title": "여행 사진 원본 비율",
  "items": [
    "여행 사진이 확대·잘려 보이던 것을 원본 비율 그대로 전체가 보이게 고침"
  ]
},
{
  "version": "v2.0.32",
  "date": "2026-12-24",
  "title": "여행 카드 색상 제거",
  "items": [
    "새 여행 추가·전체일정 수정에서 카드 색상 고르기를 빼고, 여행 카드는 다른 카드와 같은 배경으로 통일"
  ]
},
{
  "version": "v2.0.31",
  "date": "2026-12-24",
  "title": "요리일지 공유 버튼",
  "items": [
    "피드 공유 버튼을 기록 상세 우측 상단 공유 아이콘으로 옮김 (공유 중이면 색 표시)",
    "기록 목록에서 피드에 공유한 기록은 줄 오른쪽에 체크 표시"
  ]
},
{
  "version": "v2.0.30",
  "date": "2026-12-24",
  "title": "여행 사진 탭",
  "items": [
    "여행 상세 정산 오른쪽에 사진 탭 추가 (인스타처럼 넘겨 보기·격자·추가·삭제, 카드 색상 없음)"
  ]
},
{
  "version": "v2.0.29",
  "date": "2026-12-24",
  "title": "여행 리스트 아이콘 제거",
  "items": [
    "여행 화면에서 사진 없이 리스트로 보일 때 왼쪽 아이콘을 뺌"
  ]
},
{
  "version": "v2.0.28",
  "date": "2026-12-24",
  "title": "연도별 합계 사람별 보기",
  "items": [
    "재무결산 연도별 합계 리스트에서 전체·사람별로 골라 볼 수 있게 함 (공용은 비정기·연간만)"
  ]
},
{
  "version": "v2.0.27",
  "date": "2026-12-24",
  "title": "요리일지 이름 변경",
  "items": [
    "메뉴 이름 쿡북을 요리일지로 바꿈 (메뉴·제목·초대·소개 문구 함께)",
    "기록 탭 리스트·달력 보기 버튼을 검색 칸 오른쪽으로 옮김"
  ]
},
{
  "version": "v2.0.26",
  "date": "2026-12-24",
  "title": "피드 쿡북 이름 제거",
  "items": [
    "쿡북 피드 카드에서 쿡북 이름 표시를 빼고 날짜만 보여 줌"
  ]
},
{
  "version": "v2.0.25",
  "date": "2026-12-24",
  "title": "쿡북 제목 검색·피드 공유",
  "items": [
    "쿡북 기록 탭에 요리 제목 검색을 넣어, 입력하면 제목이 맞는 기록만 보여 줌",
    "기록 상세에서 피드에 공유하기를 누른 기록만 다른 사람 피드에 보이고, 공유 취소도 가능 (기존 기록은 공유 안 한 상태로 시작)"
  ]
},
{
  "version": "v2.0.24",
  "date": "2026-12-24",
  "title": "여행 나라·국기, 추이 리스트 스위칭",
  "items": [
    "여행 추가·수정에서 나라를 검색해 고르면 목록 카드와 상세 제목에 국기가 표시됨 (샘플 여행도 나라 표시, 유럽처럼 여러 나라 여행은 비움)",
    "재무결산 연도별 추이 리스트 버튼을 누르면 그래프가 사라지고 연도별 합계 리스트로 스위칭됨"
  ]
},
{
  "version": "v2.0.23",
  "date": "2026-12-24",
  "title": "연도별 합계 리스트 아이콘",
  "items": [
    "재무결산 연도별 추이 카드 우상단에 리스트 보기 아이콘을 넣어, 누르면 연도별 합계가 추이 밑에 나오고 다시 누르면 숨겨짐"
  ]
},
{
  "version": "v2.0.22",
  "date": "2026-12-24",
  "title": "연도별 합계 모든 탭 접힘",
  "items": [
    "재무결산 월간·비정기·연간 모두 연도별 추이 밑에 연도별 합계를 접힌 상태로 보여 주고, 제목을 누르면 펼쳐짐 (범위 지정·금액 가리기 그대로)"
  ]
},
{
  "version": "v2.0.21",
  "date": "2026-12-24",
  "title": "비정기 추이 그래프 통일",
  "items": [
    "재무결산 비정기 탭 연도별 추이를 다른 탭처럼 3개 연도만 보여 주고 그래프 유형·색도 동일하게 함"
  ]
},
{
  "version": "v2.0.20",
  "date": "2026-12-24",
  "title": "오프라인 모드",
  "items": [
    "인터넷이 끊기면 자동으로 오프라인 모드로 바뀌어 기기에 저장하고, 다시 연결되면 모아 둔 변경을 동기화 (화면 파일 캐시로 인터넷 없이 앱 열기, 오프라인 표시줄, AI는 연결 필요 안내)"
  ]
},
{
  "version": "v2.0.19",
  "date": "2026-12-24",
  "title": "AI 연결 선택 순서",
  "items": [
    "설정 AI 연결에서 사용할 AI를 먼저 고르면 그 AI의 API 키 입력·모델 선택 칸만 보이게 함"
  ]
},
{
  "version": "v2.0.18",
  "date": "2026-12-24",
  "title": "쿡북 사진 여러 장 인스타식 표시",
  "items": [
    "쿡북 피드 카드·상세 팝업에서 사진 여러 장을 인스타처럼 옆으로 넘겨 보고 점·장수(1/3)로 위치를 보여 줌 (기록·도전 목록 썸네일에는 장수 배지)"
  ]
},
{
  "version": "v2.0.17",
  "date": "2026-12-24",
  "title": "연도별 합계 범위 지정",
  "items": [
    "재무결산 연간 탭 연도별 합계에 시작·끝 연도를 골라 그 구간만 보고 합계도 구간만 더하게 함 (범위는 기기에 기억, 전체 단추로 되돌리기)"
  ]
},
{
  "version": "v2.0.16",
  "date": "2026-12-24",
  "title": "2027 월간 항목 이체현황 복사",
  "items": [
    "2027년 월간 정기 항목을 이체현황 항목으로 한 번 복사 (월간 원본은 그대로, 복사본을 지워도 다시 안 생김)"
  ]
},
{
  "version": "v2.0.15",
  "date": "2026-12-24",
  "title": "재무결산 이체현황 데이터 분리",
  "items": [
    "이체현황 항목을 월간 정기수입/지출과 따로 저장하게 분리 (이체현황에서 넣은 항목은 월간·연간 합계에 안 들어감)"
  ]
},
{
  "version": "v2.0.14",
  "date": "2026-12-24",
  "title": "재무결산 이체현황 탭",
  "items": [
    "재무결산 월간 왼쪽에 이체현황 탭을 만들고 정기수입/지출 내역 카드를 넣음"
  ]
},
{
  "version": "v2.0.13",
  "date": "2026-12-24",
  "title": "재무결산 정렬 필터 단추",
  "items": [
    "재무결산 월간·비정기 목록 카드 우측 상단에 필터 단추를 넣어 눌러서 정렬 기준(기본순·용도순·금액순)을 고르게 함 (기존 정렬 칩 줄 제거)"
  ]
},
{
  "version": "v2.0.12",
  "date": "2026-12-24",
  "title": "AI 요리팁 지우기",
  "items": [
    "쿡북 기록 상세 AI 요리팁 옆에 지우기 단추를 넣어 안 맞는 팁만 비울 수 있게 함 (기록은 그대로)"
  ]
},
{
  "version": "v2.0.11",
  "date": "2026-12-24",
  "title": "AI 요리팁 글자색",
  "items": [
    "쿡북 기록 상세의 AI 요리팁 제목·항목을 황갈색으로 표시해 재료·조리법과 구분 (다크모드는 밝은 황갈색)"
  ]
},
{
  "version": "v2.0.10",
  "date": "2026-12-24",
  "title": "서비스 소개·약관 다듬기",
  "items": [
    "서비스 소개를 간략한 불렛 보고서 형태로 바꾸고, 개인정보·이용약관도 최신 기능 기준으로 다듬음 (문의 이메일·시행일 표기 제거)",
    "사이드 메뉴 서비스 소개 위에 About 버튼을 넣어 소개 페이지로 이동"
  ]
},
{
  "version": "v2.0.9",
  "date": "2026-12-24",
  "title": "소개 페이지 최신화",
  "items": [
    "소개(about) 페이지를 최신 기능으로 새로 씀 — 왜 리치봉봉인지, 쿡북·AI 요리팁·여행 사진·연도별 합계 소개"
  ]
},
{
  "version": "v2.0.8",
  "date": "2026-12-24",
  "title": "AI 연결 3개 모델·키 서버 저장 · 금액 가리기 눈 단추",
  "items": [
    "AI 연결에 Codex·Claude·Gemini 키 입력 칸과 사용할 AI·모델 선택을 넣음 (쿡북 AI가 고른 제공자로 동작)",
    "AI 키를 로그인 계정으로 서버에 저장해 PC·모바일이 함께 씀 (본인만 읽음, 게스트는 기기 저장)",
    "재무결산 금액 가리기를 설정에서 빼고 재무결산 머리 오른쪽 눈 단추로 옮김"
  ]
},
{
  "version": "v2.0.7",
  "date": "2026-12-24",
  "title": "재무결산 목록 정렬",
  "items": [
    "재무결산 월간 정기수입/지출·비정기 수입/지출 카드에 기본순·용도순·금액순 정렬 칩을 넣음 (같은 칩 다시 누르면 방향 바뀜, 카드별로 기억)"
  ]
},
{
  "version": "v2.0.6",
  "date": "2026-12-24",
  "title": "재무결산 연도별 합계 · 쿡북 사진 3장",
  "items": [
    "재무결산 연간 탭 맨 아래에 연도별 수입·지출·저축액 합계 표를 넣음 (연도를 누르면 그 연도로 봄)",
    "쿡북 기록·도전 사진을 최대 3장까지 넣을 수 있게 함 (작성 화면 작은 썸네일, 상세에서 옆으로 넘겨 보기)",
    "쿡북 도전 상세에서 사진이 없으면 빈 사진 칸을 보여 주지 않음"
  ]
},
{
  "version": "v2.0.5",
  "date": "2026-12-24",
  "title": "사진 없는 여행 목록 · 경비 공용 표시",
  "items": [
    "등록된 사진이 없는 여행은 큰 표지 카드 대신 한 줄 목록으로 보여 줌 (사진 넣으면 피드 카드로 바뀜)",
    "여행 경비 내역은 모두 공용으로 표시함 (일비만 결제자별)"
  ]
},
{
  "version": "v2.0.4",
  "date": "2026-12-24",
  "title": "정산 교통 공용 표시",
  "items": [
    "도쿄 나리타 익스프레스(2인) 정산 결제자를 세린에서 공용으로 고침"
  ]
},
{
  "version": "v2.0.3",
  "date": "2026-12-24",
  "title": "쿡북 추가·수정 팝업 정렬",
  "items": [
    "[Fix] CookbookView 쿡북 기록·도전 추가·수정 팝업 정렬 — 제목 칸(.cb-caption-title) 글자 크기·높이를 다른 입력 칸과 맞추고(11.5px·33px), 해먹은 날 date 칸 왼쪽 정렬·높이 통일(.cb-compose-row .text-input), 헤더 부제 한 줄 고정(.cb-compose-head .cb-post-who small), AI 자동완성 알약(.cb-ai-pin) 32px 정렬, 다크 테마 AI 버튼 대비 보정"
  ]
},
{
  "version": "v2.0.2",
  "date": "2026-12-24",
  "title": "쿡북 기록·도전 화면 배치 통일",
  "items": [
    "기록·도전 추가/수정 화면 배치를 같게 맞춤 (AI 자동완성 우측 상단, 음식 이름 레이블·제목 칸, 힌트 문구 없음)"
  ]
},
{
  "version": "v2.0.1",
  "date": "2026-12-24",
  "title": "쿡북 AI 요리팁 저장",
  "items": [
    "기록 상세의 AI 자동완성을 'AI 요리팁'으로 바꾸고, 받은 팁을 기록 항목으로 보여 주며 저장함"
  ]
},
{
  "version": "v2.0.0",
  "date": "2026-12-24",
  "title": "버전 2.0.0",
  "items": [
    "앱 버전을 v2.0.0으로 올림"
  ]
},
{
  "version": "v1.19.111",
  "date": "2026-12-24",
  "title": "토스트 문구 맥락 맞춤",
  "items": [
    "일비 삭제 시 '숨겼어요' 대신 '지웠어요'로 표시하고, 사진 일부만 올라간 경우·정산 경비 삭제·가계부 내역 삭제 알림도 실제 동작에 맞게 정리"
  ]
},
{
  "version": "v1.19.110",
  "date": "2026-12-24",
  "title": "정산 연동 안 된 경비 삭제",
  "items": [
    "경비 탭 카드와 연동되지 않은 샘플 경비(보험·통신 등)는 정산 경비 지출 내역·합계에서 빠지고, DB에 남은 행도 지워짐"
  ]
},
{
  "version": "v1.19.109",
  "date": "2026-12-24",
  "title": "팝업 휴지통·닫기 단추",
  "items": [
    "수정 팝업 우상단 휴지통·× 아이콘을 눌러도 삭제·닫기가 안 되던 문제 수정 (아이콘 위 누름을 끌기로 잘못 잡고 있었음)"
  ]
},
{
  "version": "v1.19.108",
  "date": "2026-12-24",
  "title": "정산 기타 중복",
  "items": [
    "일비에 적은 항목과 제목·금액이 같은 경비 복사본은 분류·결제자가 달라도 빼서, 일비 지출 내역에만 표시됨"
  ]
},
{
  "version": "v1.19.107",
  "date": "2026-12-24",
  "title": "여행 상세 뒤로가기",
  "items": [
    "PC에서 여행 상세를 연 뒤 브라우저 뒤로가기를 누르면 여행 목록으로 돌아가고, 앞으로가기를 누르면 상세로 다시 들어감"
  ]
},
{
  "version": "v1.19.106",
  "date": "2026-12-24",
  "title": "일비 기타 항목 분류",
  "items": [
    "일비 탭에 적은 기타 항목이 경비에도 같은 내용으로 남아 있으면 경비 쪽 복사본을 빼서, 정산 경비에 잡히지 않음"
  ]
},
{
  "version": "v1.19.105",
  "date": "2026-12-24",
  "title": "여행 정산 공용 합계",
  "items": [
    "결제자별 지출과 경비·일비 내역이 같은 줄을 합친 값이라 공용 합계가 내역 배지 합과 맞음",
    "경비 내역에 투어·보험·통신 등 카드에 없는 경비도 함께 표시되고, 숙소·렌트카 배지가 실제 결제자로 표시됨"
  ]
},
{
  "version": "v1.19.104",
  "date": "2026-12-24",
  "title": "팝업 글자 크기·재무결산 순서 바꾸기",
  "items": [
    "수정·추가 팝업 글자가 PC에서는 크게, 모바일에서는 기존 크기로 표시됨",
    "재무결산 월간·비정기 목록 항목을 꾹 눌러 끌어 순서를 바꿀 수 있고, 순서가 저장됨"
  ]
},
{
  "version": "v1.19.103",
  "date": "2026-12-24",
  "title": "숫자 크기 자동·달력 크기",
  "items": [
    "숫자 크기가 자동으로 모바일에서는 크게, PC에서는 더 크게 표시됨 (설정에서 직접 고른 크기는 그대로 유지)",
    "달력이 PC에서는 날짜 칸과 글자가 크게, 모바일에서는 기존 크기로 표시됨"
  ]
},
{
  "version": "v1.19.102",
  "date": "2026-12-24",
  "title": "달력 스와이프 애니메이션",
  "items": [
    "가계부 달력을 스와이프하면 손가락을 따라 움직이고, 다음/이전 달이 밀려 들어옴"
  ]
},
{
  "version": "v1.19.101",
  "date": "2026-12-24",
  "title": "쿡북 기록 안내·피드 기기 저장",
  "items": [
    "쿡북 기록이 없을 때 안내 위 이미지 아이콘 제거",
    "쿡북 피드는 기기에 저장된 기록을 먼저 보여 주고, 새로 받은 내역을 합쳐서 표시"
  ]
},
{
  "version": "v1.19.100",
  "date": "2026-12-24",
  "title": "검색 필드 테두리·달력 스와이프",
  "items": [
    "가계부 내역 검색 칸을 누르면 테두리가 두 개로 보이던 문제 수정",
    "가계부 달력을 좌우로 스와이프하면 이전 달/다음 달로 넘어감",
    "재무결산 대시보드 카드를 좌우로 스와이프하면 연도가 넘어감",
    "쿡북 피드 탭 추가 — 함께 보는 사람이 공유한 기록을 모아 보기"
  ]
},
{
  "version": "v1.19.99",
  "date": "2026-12-24",
  "title": "도전 화면 정리",
  "items": [
    "도전 추가·수정 화면 힌트 문구 제거, 제목 칸 배경을 다른 입력칸과 맞춤"
  ]
},
{
  "version": "v1.19.98",
  "date": "2026-12-23",
  "title": "정산 결제자별 공용 표시",
  "items": [
    "결제자별 지출에 공용 항목도 표시 (사람 뒤에 공용 칸)",
    "두 이름이 함께 적힌 결제자(승현, 세린)를 별도 사람이 아닌 공용으로 집계 — 1인당 금액도 바로잡음"
  ]
},
{
  "version": "v1.19.97",
  "date": "2026-12-23",
  "title": "팝업 중 메뉴 스와이프",
  "items": [
    "추가·수정 팝업·시트가 열려 있을 때 왼쪽 가장자리 스와이프로 사이드 메뉴가 열리지 않게 수정"
  ]
},
{
  "version": "v1.19.96",
  "date": "2026-12-23",
  "title": "드문 한글 글자 표시",
  "items": [
    "글꼴에 없는 드문 음절(팈·킼 등)이 메모에서 사라져 보이던 문제 수정 — 기기 글꼴로 표시"
  ]
},
{
  "version": "v1.19.95",
  "date": "2026-12-23",
  "title": "입력 글자색",
  "items": [
    "다크모드에서 조합 중인 글자만 다른 색으로 보이던 문제 수정, 메모 맞춤법 표시 끔"
  ]
},
{
  "version": "v1.19.94",
  "date": "2026-12-23",
  "title": "가계부 메모 입력",
  "items": [
    "내역 추가·수정 메모에서 받침을 입력하면 글자가 사라지던 문제 수정"
  ]
},
{
  "version": "v1.19.93",
  "date": "2026-12-23",
  "title": "가계부 푸시 날짜",
  "items": [
    "가계부 푸시 본문 앞에 거래 날짜 월/일 표시 (Edge Function 재배포 필요)"
  ]
},
{
  "version": "v1.19.92",
  "date": "2026-12-23",
  "title": "일정 알림 대상 확인",
  "items": [
    "일정 알림 대상에 가계부 주인도 포함 (멤버 목록에 빠져 있어도 발송)",
    "알림 꺼진 상태에서 시각을 바꾸면 먼저 켜야 한다는 안내 표시",
    "서버 발송 진단 응답 추가 (Edge Function 재배포 필요)"
  ]
},
{
  "version": "v1.19.91",
  "date": "2026-12-23",
  "title": "일정 알림 안 오던 문제",
  "items": [
    "앱을 열 때 이 기기 푸시 구독을 서버에 다시 저장해, 구독이 사라져도 설정 시각에 알림이 가게 함",
    "일정 알림 시각을 바꾸면 저장됐다는 안내 표시",
    "서버 발송이 실패하면 다음 확인 때 다시 시도 (Edge Function 재배포 필요)"
  ]
},
{
  "version": "v1.19.90",
  "date": "2026-12-22",
  "title": "쿡북 입력 줄 표시",
  "items": [
    "기록·도전 추가·수정에서 재료는 줄마다 불릿, 조리법은 줄마다 숫자가 보임"
  ]
},
{
  "version": "v1.19.89",
  "date": "2026-12-22",
  "title": "쿡북 AI 사진 가져오기 제거",
  "items": [
    "AI 자동완성이 사진을 구해 붙이는 기능과 팝업 사진 항목 제거 (직접 사진 고르기는 그대로)"
  ]
},
{
  "version": "v1.19.88",
  "date": "2026-12-22",
  "title": "쿡북 AI 사진·팝업",
  "items": [
    "AI 자동완성 메뉴 사진을 위키백과·Wikimedia Commons에서 먼저 구함 (Openverse 한도 문제)",
    "AI 자동완성 확인 팝업 문구를 두 줄로 줄임",
    "AI 자동완성 팝업에서 재료·조리법·사진·기타(자유 입력) 항목 선택"
  ]
},
{
  "version": "v1.19.87",
  "date": "2026-12-22",
  "title": "설정 정리",
  "items": [
    "설정에서 비밀번호 설정 기능 제거"
  ]
},
{
  "version": "v1.19.86",
  "date": "2026-12-22",
  "title": "메뉴 전환 스크롤",
  "items": [
    "사이드 패널에서 메뉴를 바꾸면 새 화면이 맨 위부터 열림"
  ]
},
{
  "version": "v1.19.85",
  "date": "2026-12-22",
  "title": "사이드 메뉴·도전 화면 정리",
  "items": [
    "개인정보처리방침·이용약관·변경이력을 서비스 소개 팝업 안 탭으로 통합",
    "도전 추가·수정을 기록과 같은 구조로 — 사진 칸 추가, AI 자동완성 핀은 우측 상단 유지"
  ]
},
{
  "version": "v1.19.84",
  "date": "2026-12-22",
  "title": "변경 이력 압축",
  "items": [
    "214개 버전을 날짜별 묶음으로 줄이고 항목을 짧게 정리",
    "앱 변경 이력 화면이 가벼워짐"
  ]
},
{
  "version": "v1.19.66–v1.19.83",
  "date": "2026-12-22",
  "title": "쿡북 AI·사진, 여행 사진, 일정 알림",
  "items": [
    "쿡북 AI 자동완성 — 확인 팝업·진행 표시, 빈 재료·조리법 채우기, 메뉴 사진 첨부",
    "설정에서 Gemini 모델 선택, AI 오류 사유 표시·자동 재시도",
    "쿡북 기록 리스트 보기(10개씩 스크롤), 도전 상세 팝업, 아래로 쓸어 닫기",
    "여행 사진 DB 저장·스와이프·기기 캐시로 로딩 개선",
    "일정 알림 중복 수정, 발송 시각 설정",
    "가계부 다크모드 날짜·입력 글자 가독성 수정"
  ]
},
{
  "version": "v1.19.53–v1.19.65",
  "date": "2026-12-21",
  "title": "쿡북·여행 피드 신설",
  "items": [
    "쿡북 메뉴 신설 — 기록 달력·도전 탭·AI 조언, 인스타식 작성·상세, 사진 저장",
    "여행 메인 인스타식 피드, 여행 사진 넣기",
    "재무결산 비정기 공용 핀 상시 표시",
    "일정 제목 입력 중 사라지던 문제 수정",
    "소개 페이지 간소화·검색 정보 갱신"
  ]
},
{
  "version": "v1.19.2–v1.19.52",
  "date": "2026-12-20",
  "title": "재무결산·게스트 모드",
  "items": [
    "재무결산 신설 — 월간·비정기·연간, 초대 공유, 금액 가리기",
    "연도별 추이 그래프(막대·꺾은선, 단위 선택, 스와이프), 다른 연도 항목 복사",
    "게스트 모드 추가",
    "여행 샘플 데이터 점검, 가계부 개인별 지출·저축액, 달력 수입 표시",
    "숫자 크기 통일·설정, 메뉴 플로팅 버튼, 여행 백버튼 제거",
    "입력 화면 글자 크기 통일, 날짜 달력 팝업"
  ]
},
{
  "version": "v1.18.74–v1.19.1",
  "date": "2026-12-19",
  "title": "여행 데이터·화면 정리",
  "items": [
    "노션 여행 전체 반영, 항공·렌트 금액 표시",
    "경비 삭제 즉시 확정, 초대 화면 간략화",
    "시트 끌어내려 닫기, 가계부 이름은 제목 눌러 바꾸기",
    "당겨서 새로고침 제거, 로딩 깜빡임·상단 높이 정리",
    "여행 상세 왼쪽 가장자리 스와이프로 돌아가기"
  ]
},
{
  "version": "v1.18.11–v1.18.73",
  "date": "2026-12-18",
  "title": "여행 DB 연동·초대·알림",
  "items": [
    "여행계획 DB 연동·동기화, 이탈리아 등 노션 데이터 반영",
    "여행별 초대 분리, 초대 이메일 후보",
    "정산 경비·일비 탭, 달력·결제자 표시 정리",
    "일정·가계부 알림 설정, 오늘 일정 푸시",
    "여행 카드 색상·개요 입력, 빈 화면 가이드 카드 통일",
    "입력 오류 안내·확대 방지 등 입력 화면 정리"
  ]
},
{
  "version": "v1.16.1–v1.18.10",
  "date": "2026-12-17",
  "title": "여행계획 개편",
  "items": [
    "여행계획 5칸 탭(일정·경비·일비·체크·정산) 개편",
    "항공편 왕복·편도, 렌트카·숙소 카드 정리",
    "일정 타임라인·일차 제목, 꾹 눌러 순서 바꾸기",
    "정산 결제자·일자별 지출 달력"
  ]
},
{
  "version": "v1.12.0–v1.16.0",
  "date": "2026-12-16",
  "title": "여행계획·2세 계획 시작",
  "items": [
    "여행계획 화면·D-day, 카테고리·경비 연동·초대",
    "2세 계획 준비 화면",
    "라이트·다크 모드, 설정·서랍 메뉴 정리"
  ]
},
{
  "version": "v1.0.0–v1.11.1",
  "date": "2026-12-14",
  "title": "첫 배포와 기본 기능",
  "items": [
    "React 전환·첫 배포, Google 로그인, 다중 가계부",
    "공유 캘린더·일정관리·PWA, 공유 링크·권한",
    "리치봉봉 리브랜딩, 디자인 시스템·바텀시트",
    "웹 푸시 연동"
  ]
}
];
