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
