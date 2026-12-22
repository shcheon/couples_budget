/**
 * 앱이 보여 주는 변경이력. public/changelog.json · CHANGELOG.md 와 같은 내용이다.
 * (화면은 네트워크 없이 이 값을 쓰고, JSON은 밖에서 읽어 가기 좋게 둔 사본)
 * 항목은 [Feat] [Fix] [UI] [Style] [Refactor] [Infra] [Docs] 태그 + 실제 모듈·컴포넌트 기준 한 줄.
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
      "version": "v1.19.83",
      "date": "2026-12-22",
      "title": "쿡북 AI 자동완성 — 사진 비어 있으면 메뉴 사진 첨부, 일정관리 메뉴 설정 위로",
      "items": [
        "[Feat] 쿡북 AI 메뉴 사진 첨부(CookbookView fillDraftFromAi·askDraftAi, src/lib/cookbookPhotos.ts fetchMenuPhoto) — 기록 추가·수정에서 AI 자동완성을 실행할 때 사진이 비어 있으면, AI가 돌려준 영어 검색어(imageQuery)로 음식점 메뉴 같은 사진 한 장을 구해 사진 칸에 붙임. 직접 뺀 사진은 다시 구하지 않고, 재료·조리법이 다 채워졌어도 사진만 구하러 실행할 수 있음. 붙인 사진은 직접 고른 사진과 똑같이 줄여 기록과 함께 저장되며, 마음에 안 들면 다른 사진 고르기·사진 빼기로 바꿀 수 있음",
        "[Feat] 메뉴 사진 출처(src/lib/cookbookPhotos.ts fetchMenuPhoto) — Openverse(api.openverse.org, 키 불필요)에서 라이선스가 CC0·퍼블릭도메인인 사진만 받아 출처 표기 의무가 없고, 사진 아래에 출처를 보여 줌. 못 구하면 오류 없이 기존처럼 사진 없이 두고 직접 고르라고 안내함",
        "[UI] 사이드 패널 메뉴 순서(SidePanel) — 일정관리 메뉴를 맨 위에서 설정 바로 위(쿡북 아래)로 옮김",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.83 으로 동기화"
      ]
    },
    {
      version: "v1.19.82",
      date: "2026-12-22",
      title: "쿡북 AI 자동완성 — 확인 팝업과 진행 프로그레스",
      items: [
        "[Feat] 쿡북 AI 자동완성 확인 팝업(CookbookView aiAsk·askDraftAi·askChallengeAi·askTipsAi) — 기록·도전 자동완성과 기록 상세 AI 핀을 누르면 바로 부르지 않고, 무엇을 Gemini AI에 보내고 무엇을 받는지(빈 재료·조리법 칸 채우기, 조언 팁 3~4개) 간략히 보여 주는 팝업에서 진행·취소를 고르게 함. 음식 이름이 없거나 이미 다 채워졌거나 키가 없으면 팝업 전에 기존 오류 문구로 안내함",
        "[Feat] 쿡북 AI 진행 프로그레스(CookbookView runAiAsk, src/index.css .cb-ai-progress) — 진행을 눌러 AI를 부르는 동안 팝업에 움직이는 프로그레스 바와 작업 문구를 보여 주고 취소·바깥 눌러 닫기를 막음. 끝나면 팝업이 닫혀 채워진 내용·조언·오류 문구가 원래 화면에 보임",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.82 으로 동기화"
      ]
    },
    {
      version: "v1.19.81",
      date: "2026-12-22",
      title: "쿡북 도전 상세 — 기록처럼 팝업으로 보고 연필 버튼으로 수정",
      items: [
        "[Feat] 쿡북 도전 상세 팝업(CookbookView selectedChallenge) — 도전 목록에서 항목을 누르면 바로 수정 시트가 열리던 것을 기록 상세처럼 가운데 뜨는 팝업(제목·재료·조리법·메모, 아래로 쓸어 닫기)으로 바꾸고, 우측 상단 연필 버튼으로 수정 시트, 휴지통으로 삭제, 아래 해먹었어요 버튼으로 기록 옮기기가 됨. 수정 저장하면 상세 내용도 함께 갈아 끼워짐",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.81 으로 동기화"
      ]
    },
    {
      version: "v1.19.80",
      date: "2026-12-22",
      title: "쿡북 AI 404 — 모델 교체와 설정에서 모델 선택",
      items: [
        "[Fix] 쿡북 AI 모델 404(src/lib/gemini.ts GEMINI_MODELS, src/lib/cookbook.ts askGeminiOnce) — 쓰던 gemini-2.5-flash 가 신규 사용자에게 'no longer available to new users' 404 를 돌려주던 것을 공식 교체 모델 gemini-3.5-flash-lite 를 기본값으로 바꿔 해결함. 404 가 다시 나면 설정에서 다른 모델로 바꾸라고 안내함(aiErrorText)",
        "[Fix] Gemini 3 계열 요청 형식(src/lib/cookbook.ts askGeminiOnce) — 폐지된 temperature 를 빼고, 거부되는 thinkingBudget 0 대신 모델별 가장 낮은 thinkingLevel(3.5·3.6·3.1 Flash-Lite 는 MINIMAL, 3.8 Flash 는 LOW)을 보냄",
        "[Feat] 설정 AI 모델 선택(SettingsView AiRow, src/lib/gemini.ts readGeminiModel·saveGeminiModel) — 설정 → AI 연결 팝업에서 Gemini 모델(3.5 Flash-Lite 기본·3.8 Flash·3.6 Flash·3.1 Flash-Lite)을 고를 수 있고, 고르는 즉시 이 기기(rb_gemini_model)에 저장돼 키를 다시 넣지 않아도 다음 AI 호출부터 적용됨",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.80 으로 동기화"
      ]
    },
    {
      version: "v1.19.79",
      date: "2026-12-22",
      title: "쿡북 AI 오류 — 사유 표시와 자동 재시도",
      items: [
        "[Fix] 쿡북 AI 오류 사유 구분(src/lib/cookbook.ts askGeminiOnce·askGemini·aiErrorText) — 한도 초과(429)·서버 혼잡(5xx)·네트워크·빈 답·JSON 깨짐이 전부 'AI가 답하지 못했어요' 하나로 뭉개지던 것을 사유별 문구로 나누고, 일시적인 오류는 구글 안내 대기 시간만큼 쉬었다 최대 3번까지 자동 재시도함. 모르는 사유는 오류 코드를 함께 보여 줌",
        "[Fix] 쿡북 AI 빈 답 방지(src/lib/cookbook.ts draftFromAi·variationTipsFromAi) — 생각(thinking) 토큰이 답을 밀어내지 않게 thinkingBudget 0과 maxOutputTokens를 지정하고, 채워 달란 칸이 비어 오면 한 번 더 물어본 뒤 온 만큼만 씀. 답 앞뒤에 설명이 붙어 와도 JSON 부분만 골라 읽음",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.79 으로 동기화"
      ]
    },
    {
      version: "v1.19.78",
      date: "2026-12-22",
      title: "쿡북 기록 리스트 — 10개씩 스크롤 페이징",
      items: [
        "[Feat] 쿡북 기록 리스트 페이징(CookbookView listVisibleCount·listSentinelRef, src/index.css .cb-list-sentinel) — 리스트 보기는 처음 10개만 보여 주고 아래로 스크롤해 끝이 보이면 10개씩 더 붙임(IntersectionObserver). 달력 보기에서 리스트로 바꾸거나 쿡북 공간을 바꾸면 다시 10개부터 시작하고, 사진 주소도 보이는 기록만큼만 발급받음",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.78 으로 동기화"
      ]
    },
    {
      version: "v1.19.77",
      date: "2026-12-22",
      title: "쿡북 — AI 프롬프트 개선, 기록 리스트 보기",
      items: [
        "[Feat] 쿡북 AI 자동완성 프롬프트(src/lib/cookbook.ts draftFromAi·CookDraftRequest) — 이미 적어 둔 재료·조리법·메모를 함께 보내 비어 있는 칸만 그 내용에 맞게 채우고, 채워진 칸은 덮어쓰지 않음. 재료는 '재료명 분량' 형식과 단위(g·ml·개·쪽·대·큰술·작은술)를 지정하고, 조리법은 4~7단계에 불 세기·시간·익힘 기준을 넣어 번호 기호 없이 받음. 기록 AI 초안도 도전 자동완성처럼 빈 칸만 채우게 바꿈(CookbookView fillDraftFromAi·fillChallengeFromAi)",
        "[Feat] AI 셰프 조언 프롬프트(src/lib/cookbook.ts variationTipsFromAi) — 메모까지 함께 보내고, 무엇을 얼마만큼 바꾸면 맛이 어떻게 달라지는지 분량 수치까지 넣어 구체적으로 받음. 간·식감·향·재료 교체·불 조절을 골고루, 집에 흔한 재료 위주로 제안하게 함",
        "[Feat] 쿡북 기록 리스트 보기(CookbookView recordsView·cb-viewbar, src/components/Icons.tsx IconList) — 기록 탭 우측 상단 버튼으로 달력 보기와 리스트 보기(전체 기록을 월별로 묶은 목록)를 오갈 수 있고, 고른 방식은 기기(rb_cookbook_records_view)에 남겨 다음에 열어도 유지됨",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.77 으로 동기화",
      ],
    },
    {
      version: "v1.19.76",
      date: "2026-12-22",
      title: "쿡북 도전 — AI 자동완성 핀 우측 상단으로",
      items: [
        "[UI] 쿡북 도전 추가·수정 시트 AI 핀(CookbookView cbChallengeTitle·tp-sheet-acts, src/index.css) — 음식 이름 아래 있던 'AI 자동완성' 핀을 시트 우측 상단(삭제·닫기 버튼 왼쪽)으로 옮김. 중복 없이 한 곳에만 두고, Gemini 키 안내 문구는 이름 아래에 그대로 둠",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.76 으로 동기화",
      ],
    },
    {
      version: "v1.19.75",
      date: "2026-12-22",
      title: "쿡북 기록 상세 — 날짜 맨 아래, 제목 오른쪽 AI 자동완성 핀",
      items: [
        "[UI] 쿡북 기록 상세 팝업 날짜 위치(CookbookView cb-post) — 헤더와 제목 아래에 있던 날짜를 없애고 재료·조리법·메모 아래 제일 밑에 한 번만 보여 줌",
        "[UI] 쿡북 기록 상세 팝업 AI 핀(CookbookView cb-post-title, src/index.css) — AI 셰프의 조언 버튼을 제목 행 제일 오른쪽 핀으로 옮기고 이름을 'AI 자동완성'으로 바꿈. 조언 결과·오류는 제목 아래에 그대로 표시됨",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.75 로 동기화",
      ],
    },
    {
      version: "v1.19.74",
      date: "2026-12-22",
      title: "쿡북 — AI 추천 탭 제거, 도전 AI 자동완성 핀",
      items: [
        "[UI] 쿡북 AI 추천 탭 제거(CookbookView Tab·cb-stepper) — 탭을 기록·도전 2개로 줄이고 추천 목록·음식 종류 고르기 시트·추천 + 버튼을 함께 없앰. 기록 시작 안내 문구도 도전 AI 자동완성 안내로 바꿈",
        "[Feat] 도전 추가·수정 AI 자동완성 핀(CookbookView fillChallengeFromAi) — 음식 이름 아래 'AI 자동완성' 핀을 누르면 기록 AI 초안(draftFromAi)과 같은 방식으로 비어 있는 재료·조리법만 채우고, 적어 둔 내용은 그대로 둠. 이름이 없거나 이미 다 채워졌으면 이유를 보여 주고, Gemini 키가 없으면 설정에서 키를 넣으라고 안내함",
        "[Refactor] 추천 전용 코드 정리(src/lib/cookbook.ts recommendFromAi·CookRecommendation, src/index.css cb-rec-item) — 쓰이지 않는 추천 함수·타입·스타일을 지움",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.74 로 동기화",
      ]
    },
    {
      version: "v1.19.73",
      date: "2026-12-22",
      title: "가계부 다크모드 — 고른 날짜·입력 글자 안 보이던 문제",
      items: [
        "[Fix] 가계부 수입·지출 달력 다크모드(src/index.css) — 핑크 계열 변수(--pink-soft·--pink-line·--pink-ink)에 다크 값이 없어 오늘 칸·날짜를 누르는 순간의 배경이 연한 핑크(#ffe9f2)로 남아 흰 날짜 숫자가 묻히던 것을, 다크용 반투명 핑크 배경·밝은 핑크 글자로 바꿈. 고른 날 배경도 다크에서 한 단 진한 핑크(#d92b6d)로 해 흰 날짜·금액이 또렷하게 보임",
        "[Fix] 날짜 고르기 팝업 달력 다크모드(src/index.css .cal-day.is-on) — 고른 날 배경이 밝은 파랑이라 흰 날짜가 묻히던 것을 진한 파랑으로 바꿈(누르는 순간 포함)",
        "[Fix] 입력 칸 글자색 전수 점검(src/index.css input·textarea·select 공용 규칙) — 가계부 추가·수정 화면(금액·메모 등)을 비롯한 모든 입력 칸에서 iOS 자동완성·조합 중 글자가 하얗게 묻히지 않게 -webkit-text-fill-color 를 color 에 고정하고, 자동완성이 배경을 밝게 덮는 것도 칸 배경색으로 되칠함. 자리표시 글자·커서 색도 함께 고정",
        "[Fix] 쿡북 진입 시 기기 저장 문구 깜빡임(CookbookView synced·challengeSynced) — DB 확인이 끝나기 전 초기값이 '미동기화'라 '지금은 이 기기에만 저장돼요' 문구가 떴다 사라지던 것을, 확인 전(null)에는 숨기고 실제로 DB 연결에 실패했을 때만 보여 주게 바꿈",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.73 으로 동기화",
      ],
    },
    {
      version: "v1.19.72",
      date: "2026-12-22",
      title: "쿡북 기록 상세 — AI 조언 상단·수정 연필 버튼",
      items: [
        "[UI] 쿡북 기록 상세 팝업(CookbookView cb-post) — AI 셰프의 조언을 재료·조리법 아래에서 제목·날짜 바로 아래 상단으로 올림",
        "[UI] 쿡북 기록 상세 팝업 수정 진입(CookbookView, Icons IconEdit 신설, src/index.css .cb-post-edit) — 아래쪽 글자 수정 버튼을 없애고 우측 상단 휴지통 옆에 연필 아이콘 버튼으로 바꿈(32px 원형, 휴지통과 같은 테두리)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.72 으로 동기화",
      ],
    },
    {
      version: "v1.19.71",
      date: "2026-12-22",
      title: "쿡북 기록 아래로 쓸어 닫기",
      items: [
        "[UI] 쿡북 기록 아래로 쓸어 닫기(CookbookView 기록 상세 팝업·기록 추가·수정 시트, DragSheet swipeDownAnywhere) — 내용이 맨 위에 있을 때 화면 어디서든(단추·입력칸 제외) 아래로 쓸면 손가락을 따라 내려가며 닫히고, 덜 끌면 제자리로 돌아옴. 스크롤이 내려가 있거나 위·옆으로 끄는 경우는 평소 스크롤에 양보해 충돌 없음. 끌어서 닫은 직후 사진 고르기 클릭이 따라 실행되지 않게 막음",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.71 으로 동기화",
      ],
    },
    {
      version: "v1.19.70",
      date: "2026-12-22",
      title: "여행 사진 스와이프·사진 캐시로 로딩 개선",
      items: [
        "[Fix] 여행 피드 사진 스와이프(TravelPlanView TripFeedCard, src/index.css .tp-feed-track·.tp-feed-slide) — 슬라이드 폭을 카드 폭으로 고정(min-width 해제)하고 가로 스와이프 방향을 트랙에 명시해, 사진을 여러 장 넣으면 점·개수 표시와 함께 좌우로 넘겨 볼 수 있게 함. 점 누르는 자리도 넓힘",
        "[Fix] 사진 로딩 캐시(src/lib/tripPhotos.ts) — 서명 URL이 1시간마다 만료돼 주소가 바뀌면 같은 사진을 서버에서 다시 내려받던 것을, 한 번 본 사진 바이트를 기기 캐시(Cache Storage)에 남겨 다음부터 서버 접속 없이 바로 표시. 처음 보는 사진만 서명 URL로 받고 뒤에서 캐시에 채우며, 방금 올린 사진은 바로 캐시에 넣음(여행·쿡북 공통, 최대 240장)",
        "[UI] 옆 사진 미리 불러오기(TravelPlanView TripFeedCard) — 첫 카드 두 장과 스와이프 중인 카드의 앞뒤 사진은 미리 불러와 넘겼을 때 빈 화면이 먼저 보이지 않게 함",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.70 으로 동기화",
      ],
    },
    {
      version: "v1.19.69",
      date: "2026-12-22",
      title: "여행 사진 DB 저장 수정·사진 로딩 속도 개선",
      items: [
        "[Fix] 여행 사진이 기기에만 저장되던 문제 수정(TravelPlanView TripFeedCard, src/lib/tripSync.ts ensureTripRowForPhoto) — 사진 업로드가 전체 여행 스냅샷 push 성공에 묶여 있어 자식 표 하나만 실패해도 기기 저장으로 물러나던 것을, 사진 행이 가리킬 여행 행·내 멤버 행만 보장하는 경로로 분리하고 원격 id가 남아 있어도 행 존재·주인 값을 확인, 내 샘플 행 주인 불일치는 멤버 행으로 복구",
        "[Fix] 여행 사진 업로드 실패 시 사진 보존·재시도(TravelPlanView) — 행은 들어갔는데 파일이 막힌 경우(버킷·버킷 정책)를 읽기 전용으로 오인해 버리지 않고 기기에 남겨 사유와 함께 알리고, 기기 사진 마이그레이션은 전부 올라갔을 때만 완료로 기록해 실패하면 다음 진입에 다시 시도",
        "[Fix] 사진 로딩 속도 개선(src/lib/tripPhotos.ts) — 카드마다 따로 나가던 서명 URL 발급을 한 요청으로 모으고, 서명 URL을 localStorage에 캐시해 새로고침 후에도 같은 주소를 재사용(브라우저 캐시 적중), 캐시된 주소는 첫 화면부터 즉시 표시",
        "[UI] 사진 지연 로딩(TravelPlanView·CookbookView) — 여행 피드 첫 카드 첫 사진만 즉시 불러오고 나머지 슬라이드·카드와 쿡북 썸네일은 화면에 가까워질 때 불러오며, 쿡북은 보이는 기록 사진만 주소를 발급받음",
        "[Fix] 새로 올리는 사진 크기 축소(src/lib/tripPhotos.ts resizePhoto) — 긴 쪽 1600px·품질 0.82에서 1200px·0.78로 줄여 내려받는 양을 줄이고, 업로드 시 긴 캐시 기간(cacheControl 1년, 경로는 무작위 UUID라 불변) 지정 — 기존 사진은 그대로",
        "[Infra] 여행 권한 함수(trip_role·is_trip_owner)가 JWT 이메일만 보던 것을 current_user_email()(계정 표 폴백)로 통일(supabase/trip_photos.sql·travel_plan.sql·pending_all.sql) — pending_all.sql 재실행 시 반영, 앱 수정만으로도 업로드 경로는 동작",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.69 로 동기화",
      ],
    },
    {
      version: "v1.19.68",
      date: "2026-12-22",
      title: "쿡북 수정 화면 사진 크기 축소·여행 사진 업로드 수정",
      items: [
        "[Fix] 여행 사진이 SQL 실행 후에도 이 기기에만 저장되던 문제 수정(TravelPlanView TripFeedCard) — 원격 id가 없는 여행은 사진 넣기 전에 여행을 DB에 올려 원격 id를 확보한 뒤 업로드하고, 기기에만 있던 사진 마이그레이션도 원격 id 없는 여행까지 포함, 기기 저장으로 물러날 때는 사유를 토스트에 표시",
        "[UI] 쿡북 기록 추가·수정 화면 사진 자리 높이 제한(CookbookView, src/index.css .cb-compose-photo) — 정사각 풀폭이라 시트를 다 차지하던 사진을 화면 높이의 32%(170~230px)로 줄이고 재료·조리법 입력칸 줄수도 줄여 음식 이름·AI 초안·입력칸이 한 화면에 더 들어오게 함",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.68 로 동기화",
      ],
    },
    {
      version: "v1.19.67",
      date: "2026-12-22",
      title: "일정 알림 발송 시각 바로잡기",
      items: [
        "[Fix] 일정 알림이 설정 시각과 다르게 오던 문제 수정(src/lib/push.ts notifyTodayEvents) — 기기 알림은 설정 시각부터 15분 안에만 띄우고, 한참 지난 뒤 앱을 열어도 늦게 띄우지 않음",
        "[Fix] 알림 설정 저장 시 같은 계정의 다른 구독 행에도 같은 발송 시각을 맞춤(src/lib/supabase.ts updatePushSubscriptionPrefs) — 옛 구독 행의 시각으로 알림이 따로 오지 않게",
        "[Infra] push-notify Edge Function — 한국 시간으로 환산해 설정 시각부터 15분 안에만 발송(cron 누락 따라잡기, 발송 로그로 중복 방지), 응답에 kstNow 포함 — 합본 SQL 실행·함수 재배포·5분 cron 등록 전까지 서버는 설정 시각을 모른 채 기본 09:00으로 발송",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.67 으로 동기화",
      ],
    },
    {
      version: "v1.19.66",
      date: "2026-12-22",
      title: "일정 알림 중복 수정·발송 시각 설정",
      items: [
        "[Fix] 일정 알림이 두 번 오던 문제 수정(src/lib/push.ts notifyTodayEvents) — 표시 전에 먼저 기록해 겹친 실행이 같은 일정을 다시 띄우지 않게 하고, 같은 제목·시각 일정이 여러 캘린더에 겹쳐도 한 번만, 서버 푸시로 이미 떠 있는 알림은 다시 띄우지 않음",
        "[Feat] 설정 → 알림에 일정 알림 시각 추가(SettingsView, App) — 기기마다 발송 시각(HH:MM)을 정해 구독에 저장하고, 앱을 열 때 뜨는 기기 알림도 그 시각 전에는 띄우지 않음",
        "[Infra] push-notify Edge Function — 5분마다 호출받아 구독마다 설정한 시각이 된 경우에만 발송하고, 보내기 전에 구독별 발송 로그(calendar_push_log)를 먼저 남겨 cron이 겹쳐도 두 번 보내지 않음, 같은 endpoint 중복 행도 한 번만 발송",
        "[Infra] supabase/push_prefs.sql·phase3.sql에 notify_calendar_time 칸(기본 09:00) 추가, calendar_push.sql cron을 5분 간격으로 변경 — SQL 실행·Edge Function 재배포·cron 재등록 전까지는 기존 09:00 발송 유지",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.66 으로 동기화",
      ],
    },
    {
      version: "v1.19.65",
      date: "2026-12-21",
      title: "쿡북 기록 사진 저장",
      items: [
        "[Feat] 쿡북 기록 사진 실제 저장 추가(CookbookView, src/lib/cookbookPhotos.ts) — 고른 사진을 긴 쪽 1600px JPEG로 줄여 비공개 버킷(cookbook-photos)에 올리고 photo_url에 경로를 넣어 목록 썸네일·상세 팝업·수정 미리보기에 서명 URL로 표시, 사진 빼기·교체·기록 삭제 시 옛 사진 정리, AI 초안에도 같은 사진 사용",
        "[Infra] supabase/cookbook.sql에 cookbook_photos 메타데이터 표·비공개 버킷·쿡북 멤버 권한 규칙(can_view_cookbook/can_edit_cookbook) 추가 — 재실행 안전",
        "[Feat] 사진 저장소 SQL 실행 전·게스트·오프라인에서는 사진을 이 기기(IndexedDB)에 저장해 바로 보여 주고(local:<id>), SQL 실행 후 진입하면 기기 사진을 클라우드로 올려 함께 보는 사람과 공유, 읽기 전용 멤버는 업로드 차단 안내",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.65 로 동기화",
      ],
    },
    {
      version: "v1.19.64",
      date: "2026-12-21",
      title: "쿡북 기록 작성 인스타식 개편",
      items: [
        "[UI] 쿡북 기록 작성 화면을 인스타 게시물처럼 개편(CookbookView 기록 추가·수정) — 만든 사람 머리줄 아래 정사각 사진 자리를 먼저 크게 보여 주고 눌러서 고르게 하며(고른 사진·기존 사진 미리보기, 다른 사진 고르기 칩), 아래에 음식 이름 캡션·AI 초안·재료·조리법·메모를 적고 해먹은 날·만든 사람은 한 줄로, 저장 단추는 기록 공유하기/수정 저장",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.64 로 동기화",
      ]
    },
    {
      version: "v1.19.63",
      date: "2026-12-21",
      title: "여행 사진 넣기",
      items: [
        "[Feat] 여행 피드 카드에 사진 넣기·지우기 추가(TravelPlanView TripFeedCard, src/lib/tripPhotos.ts) — 사진 단추로 시트를 열어 여러 장 선택, 업로드 전 긴 쪽 1600px JPEG로 줄여 비공개 버킷(trip-photos)에 올리고 서명 URL로 표시, 시트에서 썸네일·삭제",
        "[Infra] supabase/trip_photos.sql 추가 — 비공개 버킷·trip_photos 메타데이터 표·여행 멤버 권한 규칙(can_view_trip/can_edit_trip), 전제 표·함수 포함해 한 번에 실행 가능",
        "[Feat] 사진 저장소 SQL 실행 전·게스트에서는 사진을 이 기기(IndexedDB)에만 저장해 바로 보여 주고, SQL 실행 후 진입하면 기기 사진을 클라우드로 올려 함께 보는 사람과 공유(진입 동기화가 trip_photos 목록을 합침)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.63 로 동기화",
      ],
    },
    {
      version: "v1.19.62",
      date: "2026-12-21",
      title: "여행 메인 인스타식 피드 개편",
      items: [
        "[UI] 여행계획 메인(여행 목록)을 인스타 피드처럼 개편(TravelPlanView TripFeedCard) — 머리줄(색 아바타·여행 이름·날짜·D-day/여행 중) 아래 큰 사진 자리(4:5)를 좌우로 넘기고(점·1/3 표시), 아래 설명 줄, 카드·사진·설명을 누르면 상세 일정으로 진입(넘긴 뒤 클릭은 진입으로 치지 않음)",
        "[UI] 여행 사진이 아직 없어 사진 자리는 여행 색 그라데이션 슬라이드(표지·여정·개요/날짜)로 채우고, UserTrip.photos 가 채워지면 같은 자리에서 사진을 넘김",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.62 로 동기화",
      ],
    },
    {
      version: "v1.19.61",
      date: "2026-12-21",
      title: "쿡북 AI 추천 + 버튼·기록 달력",
      items: [
        "[Feat] 쿡북 AI 추천 탭에도 + 버튼(.fab) 표시(CookbookView) — 누르면 음식 종류를 입력하는 시트가 열리고, 입력한 종류로 추천받음(비우면 해먹은 기록 바탕으로 추천), 다시 추천받기는 마지막 종류 유지",
        "[Feat] 쿡북 기록 탭에 달력 추가(CookbookView) — 기록 있는 날 점 표시, 날짜를 누르면 그날 요리 기록만, 안 누르거나 같은 날짜를 다시 누르면 그 달 전체 기록, 달 넘기기 지원",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.61 로 동기화"
      ],
    },
    {
      version: "v1.19.60",
      date: "2026-12-21",
      title: "쿡북 도전 탭·AI 셰프의 조언, + 버튼 위치 튐 수정",
      items: [
        "[Feat] 쿡북 도전 탭 추가(CookbookView) — 해먹고 싶은 요리 목록·추가·수정·삭제, '해먹었어요'로 기록 추가에 옮기고 기록 저장 시 도전에서 지움, 저장은 기록과 같은 방식(기기 먼저, cookbook_challenges 표 있으면 맞춤)",
        "[UI] 쿡북 'AI 변형 팁 받기' 이름을 'AI 셰프의 조언'으로 변경",
        "[Fix] + 버튼(.fab·.tp-fab)이 화면 전환 때 위에 있다가 아래로 떨어지던 문제 — 화면 전환 애니메이션(viewIn)의 transform 동안 fixed 버튼이 화면이 아니라 내용 상자 기준으로 붙던 것이 원인이라 투명도만 바꾸도록 수정",
        "[Infra] supabase/cookbook.sql 에 cookbook_challenges 표·권한 규칙 추가(재실행 가능, 실행 전에는 도전도 기기 저장만)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.60 로 동기화",
      ],
    },
    {
      version: "v1.19.59",
      date: "2026-12-21",
      title: "쿡북 기록 인스타식 팝업, 별점 평가 제거",
      items: [
        "[UI] 쿡북 기록 상세(CookbookView) — 바텀시트 대신 인스타 게시물처럼 가운데 뜨는 팝업으로, 만든 사람 아바타·날짜 머리줄 아래 사진 크게(정사각), 그 아래 이름·날짜·재료·조리법·메모·AI 변형 팁·수정 연결 유지",
        "[UI] 쿡북 별점 평가 제거 — 목록·상세 표시와 추가·수정 폼 평가 칸, AI 추천 입력의 별점 표기를 없앰(DB rating 칸은 호환용으로 남기고 0으로 저장)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.59 로 동기화",
      ],
    },
    {
      version: "v1.19.58",
      date: "2026-12-21",
      title: "쿡북 메뉴 — 요리 기록·AI 추천·변형 팁",
      items: [
        "[Feat] 쿡북 메뉴 추가(CookbookView) — 기록 탭(해먹은 요리 목록·날짜·별점·상세)과 AI 추천 탭, 서랍 메뉴·머리 제목/아이콘·함께 보는 사람 아바타 연결",
        "[Feat] 요리 기록 추가·수정·삭제 — 음식 이름·재료·조리법·평가·만든 사람·메모, 기기 저장 먼저 표시하고 DB 표(cookbook_entries)가 있으면 맞춤(표 없으면 기기 저장 안내)",
        "[Feat] AI 모드 초안 — 음식 이름이나 사진만 넣으면 설정의 Gemini 키로 재료·조리법 초안 채움(사진은 초안 만들 때만 쓰고 저장 안 함, 사진 자리·photo_url 칸만 둠)",
        "[Feat] AI 추천·변형 팁 — 해먹은 기록 바탕으로 새 요리 3개 추천(재료·순서 포함, 기록 추가로 바로 연결), 기록 상세에서 재료 교체·추가·조리법 변형 팁",
        "[Feat] 쿡북 초대 — cookbook_members 로 가계부·재무결산과 따로 관리하는 멤버십, 초대받은 공간 골라 보기, supabase/cookbook.sql 추가(전제 함수 포함, 재실행 가능)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.58 로 동기화",
      ],
    },
    {
      version: "v1.19.57",
      date: "2026-12-21",
      title: "일정 제목 입력 중 사라짐 수정",
      items: [
        "[Fix] 일정 추가·수정 제목 입력 중 글자가 사라져 보이던 문제 — 제목 칸을 상태와 분리해 실시간 동기화 등으로 화면이 다시 그려져도 한글 조합이 끊기지 않고, 창이 다시 만들어져도 쓰던 제목이 임시 보관(sessionStorage)에서 돌아옴",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.57 로 동기화",
      ],
    },
    {
      version: "v1.19.56",
      date: "2026-12-21",
      title: "재무결산 비정기 공용 핀 상시 표시",
      items: [
        "[Fix] 재무결산 비정기 공용 핀 상시 표시 — 공용 항목이 없어도 추가·수정 폼 이름 선택과 목록 사람 칩에 공용이 항상 있고, 비정기 대시보드 공용 줄은 특정 사람을 골라도 사라지지 않음 (월간은 기존대로 공용 없음)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.56 로 동기화",
      ],
    },
    {
      version: "v1.19.55",
      date: "2026-12-21",
      title: "재무결산 비정기 공용 핀",
      items: [
        "[Feat] 재무결산 비정기 탭에서 공용 핀으로 입력 — 추가·수정 폼 이름 선택과 목록 사람 칩에 공용 추가, 다른 연도 복사에도 비정기 공용 항목 포함",
        "[Feat] 비정기 공용 금액을 비정기 대시보드 공용 줄, 연간 합계·공용 줄, 연도별 추이(연간 추이 공용 선택 포함)에 반영 — 월간은 기존대로 공용 제외",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.55 로 동기화",
      ],
    },
    {
      version: "v1.19.54",
      date: "2026-12-21",
      title: "소개(about) 페이지 간소화 — 핵심·화면 소개 중심",
      items: [
        "[Docs] public/about.html 간소화 — 긴 줄글·권한표·단계·보안 설명 제거, 가계부·여행 정산·재무결산 화면 미리보기와 핵심 한 줄 소개로 축소",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.54 로 동기화",
      ],
    },
    {
      version: "v1.19.53",
      date: "2026-12-21",
      title: "소개(about) 페이지 최신 기능·검색 메타 갱신",
      items: [
        "[Docs] public/about.html 갱신 — 여행 계획·경비 정산, 재무결산(정기·비정기·연간 저축액·추이 그래프), 게스트 모드, 개인별 잔액 소개 추가",
        "[Infra] 검색 노출 메타 추가 — about·앱 첫 화면에 canonical·Open Graph·설명 메타와 WebApplication 구조화 데이터, public/sitemap.xml·robots.txt 추가",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.53 으로 동기화",
      ],
    },
    {
      version: "v1.19.52",
      date: "2026-12-20",
      title: "재무결산 복사 입력 생략, 비정기 지출·대시보드 표",
      items: [
        "[UI] 재무결산 항목 추가에서 다른 연도 항목 복사를 열면 용도·금액 입력 칸과 저장 버튼을 숨겨 복사만으로 추가 — 월간·비정기 모두",
        "[Feat] 비정기 탭에 지출 추가 — 추가·수정 폼에서 수입/지출 선택, 목록에 -금액 표시, 대시보드·연간 합계·연도별 추이에 지출과 저축액(수입-지출) 반영",
        "[UI] 비정기 대시보드 카드를 월간·연간 표처럼 구분·수입·지출·저축액으로 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.52 로 동기화",
      ],
    },
    {
      version: "v1.19.51",
      date: "2026-12-20",
      title: "숫자 폰트 크기 설정",
      items: [
        "[Feat] 설정에 '숫자 폰트 크기' 추가 — 작게(10.5px)·보통(11.5px)·크게(13px)·더 크게(14.5px) 단계 선택, 모든 화면 표시 숫자(--num-size)에 바로 적용되고 이 기기에 저장",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.51 로 동기화"
      ]
    },
    {
      version: "v1.19.50",
      date: "2026-12-20",
      title: "표시 숫자 크기 통일, 개인별 지출·잔액 텍스트 제거",
      items: [
        "[Style] 모든 화면 표시 숫자 크기를 재무결산 상단 숫자가 1억 단위일 때 줄어드는 11.5px로 통일 — 가계부·여행 정산·재무결산 금액·합계와 일정·2세 계획 주요 숫자 포함, 입력 칸·달력 칸·그래프 숫자는 제외",
        "[UI] 가계부 화면 '개인별 지출·잔액' 텍스트 제거",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.50 으로 동기화",
      ]
    },
    {
      version: "v1.19.49",
      date: "2026-12-20",
      title: "재무결산 추이 기준 텍스트 제거",
      items: [
        "[UI] 재무결산 연도별 추이 제목 옆 '○○ 기준' 텍스트를 모든 탭에서 제거",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.49 로 동기화"
      ]
    },
    {
      version: "v1.19.48",
      date: "2026-12-20",
      title: "재무결산 추이 눈금 간격 유동 조정, 2세 메뉴 토스트",
      items: [
        "[UI] 재무결산 연도별 추이 세로 축 눈금 간격을 보여 줄 데이터 범위에 맞춰 유동적으로 선택 — 200·500·1000·2000 단위 중에서 눈금이 최대 8개가 되는 가장 촘촘한 간격 사용 (비정기 전체는 200 간격 눈금 16개에서 500 간격 눈금 7개로)",
        "[UI] 2세 계획 준비 메뉴를 숨기거나 열 때 서랍 안 텍스트 대신 토스트 메시지로 알림",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.48 로 동기화"
      ]
    },
    {
      version: "v1.19.47",
      date: "2026-12-20",
      title: "메뉴 버튼 왼쪽 플로팅, 여행 백버튼 제거",
      items: [
        "[UI] 메뉴 버튼을 오른쪽 위 투명 버튼에서 왼쪽 위 원형 플로팅 버튼(반투명 배경·테두리·그림자)으로 이동",
        "[UI] 여행 상세 머리 왼쪽 위 백버튼(목록으로 돌아가기) 제거 — 목록 복귀는 왼쪽 가장자리 스와이프(EdgeSwipeBack) 유지",
        "[Fix] 재무결산 연도별 추이 금액 표기 — 크기에 맞는 자릿수로 표시해 억원 단위 작은 금액이 0으로 보이거나 자릿수가 들쭉날쭉하던 것 수정, 눈금이 많으면(비정기 200 간격) 그래프 높이를 늘려 눈금 금액이 겹치지 않게 함",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.47 로 동기화"
      ]
    },
    {
      version: "v1.19.46",
      date: "2026-12-20",
      title: "비정기 추이 눈금 간격 축소",
      items: [
        "[UI] 재무결산 비정기 탭 연도별 추이 세로 축 눈금을 한 단계 촘촘하게 조정 (만원 단위 기준 2,000 간격 → 200 간격, 200·2000 단위 원칙 유지)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.46 로 동기화"
      ]
    },
    {
      version: "v1.19.45",
      date: "2026-12-20",
      title: "연간 추이 기준 텍스트 제거",
      items: [
        "[UI] 재무결산 연간 탭 연도별 추이 제목 옆 '○○ 기준' 텍스트 제거 (사람 선택 칩으로 이미 표시됨)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.45 로 동기화"
      ]
    },
    {
      version: "v1.19.44",
      date: "2026-12-20",
      title: "2세 계획 메뉴 숨기기/열기 수정",
      items: [
        "[Fix] 2세 계획 준비 메뉴 숨기기/열기 — 서랍 머리 세 번 누르기를 click 대신 누르는 순간(pointerdown)에 세고 간격을 0.8초에서 1.2초로 늘리고 누르는 범위를 넓혀 아이폰에서 놓치지 않게 수정",
        "[Fix] 2세 계획 준비 화면에 있을 때 메뉴를 숨겨도 계속 보이던 것을 숨기면 바로 사라지게 수정",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.44 로 동기화",
      ],
    },
    {
      version: "v1.19.43",
      date: "2026-12-20",
      title: "사이드 패널 가계부 추가 작은 버튼",
      items: [
        "[UI] 사이드 패널의 큰 '새 가계부 만들기' 버튼을 없애고 '가계부' 제목 옆 작은 + 버튼으로 변경",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.43 로 동기화",
      ],
    },
    {
      version: "v1.19.42",
      date: "2026-12-20",
      title: "달력·월간 표기 통일",
      items: [
        "[UI] 가계부 달력 제목을 '수입·지출 달력'으로 바꾸고 하단에 이번 달 수입 합계도 함께 표시",
        "[UI] 재무결산 월간 대시보드 표의 '잔액'을 추이 그래프·연간과 같은 '저축액'으로 통일",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.42 로 동기화",
      ],
    },
    {
      version: "v1.19.41",
      date: "2026-12-20",
      title: "가계부 개인별 지출·잔액, 월간 추이 저축액 표기",
      items: [
        "[UI] 가계부 이번 달 개인별 칸에 지출과 잔액(수입-지출)을 함께 표시, 잔액이 음수면 빨간색",
        "[UI] 재무결산 월간 연도별 추이 그래프의 '잔액' 범례를 '저축액'으로 변경",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.41 로 동기화",
      ],
    },
    {
      version: "v1.19.40",
      date: "2026-12-20",
      title: "가계부 달력 수입 +금액 파란색 표기",
      items: [
        "[UI] 가계부 달력에서 수입이 있는 날은 날짜 아래에 파란색 +금액으로 표시하고, 지출 -금액과 함께 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.40 로 동기화",
      ],
    },
    {
      version: "v1.19.39",
      date: "2026-12-20",
      title: "재무결산 지폐·설정 톱니바퀴 아이콘",
      items: [
        "[UI] 사이드 메뉴와 상단 제목의 재무결산 아이콘을 지폐 모양으로 바꾸고, 설정 아이콘을 톱니바퀴 모양으로 또렷하게 표시",
        "[UI] 설정 타이틀 밑 '내 계정과 알림' 부제 제거",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.39 로 동기화",
      ],
    },
    {
      version: "v1.19.38",
      date: "2026-12-20",
      title: "재무결산 추이 그래프 눈금 200·2000 단위",
      items: [
        "[UI] 재무결산 연도별 추이 그래프 세로 축 눈금 간격을 선택한 단위 기준 200·2000처럼 2 단위로 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.38 로 동기화",
      ],
    },
    {
      version: "v1.19.37",
      date: "2026-12-20",
      title: "재무결산 연간 대시보드 수입 구성 메모 제거",
      items: [
        "[UI] 재무결산 연간 탭 대시보드 사람 줄 아래 수입 구성 작은 글씨(정기수입 연액·비정기 수입)를 없애고 전체·사람별 수입·지출·저축액 표만 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.37 로 동기화",
      ],
    },
    {
      version: "v1.19.36",
      date: "2026-12-20",
      title: "재무결산 추이 그래프 연도 구간·스와이프",
      items: [
        "[UI] 재무결산 연도별 추이 그래프를 월간·연간은 3개 연도, 비정기는 5개 연도씩 보여 주고 막대 간격을 넓힘",
        "[UI] 추이 그래프를 좌우로 스와이프하면 연도 구간이 한 해씩 넘어가게 하고, 스와이프 직후 누름이 연도 선택·금액 가리기로 실행되지 않게 막음",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.36 로 동기화",
      ],
    },
    {
      version: "v1.19.35",
      date: "2026-12-20",
      title: "재무결산 추이 그래프 숫자 겹침 수정",
      items: [
        "[Fix] 재무결산 연도별 추이 그래프에서 막대·꺾은선 위 금액 숫자가 겹치지 않게, 겹치는 숫자를 위아래로 떼어 놓고 항목 색으로 표시 (세로 축 눈금 유지)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.35 로 동기화",
      ],
    },
    {
      version: "v1.19.34",
      date: "2026-12-20",
      title: "재무결산 연간 대시보드 사람별 표시",
      items: [
        "[UI] 재무결산 연간 탭 대시보드 카드를 전체 줄 아래 사람별 수입·지출·저축액 표로 바꾸고, 아래 중복되던 사람별 카드를 정리 (수입 구성은 사람 줄 아래 작은 글씨로 유지)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.34 로 동기화",
      ],
    },
    {
      version: "v1.19.33",
      date: "2026-12-20",
      title: "재무결산 추이 그래프 세로 축 눈금·꺾은선 선택",
      items: [
        "[UI] 재무결산 연도별 추이 그래프 세로 축에 눈금별 금액과 가로선을 표시하고, 막대/꺾은선 그래프를 골라 볼 수 있게 종류 선택 추가 (선택은 기기에 저장)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.33 로 동기화",
      ],
    },
    {
      version: "v1.19.32",
      date: "2026-12-20",
      title: "재무결산 사람 순서 고정",
      items: [
        "[Fix] 재무결산 사람 핀 순서가 화면 진입 후 뒤집히던 문제 수정 — 멤버를 주인장 먼저·초대 순서로 정렬하고, 멤버를 읽어 오기 전에도 내 이름을 앞에 둠",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.32 로 동기화",
      ],
    },
    {
      version: "v1.19.31",
      date: "2026-12-20",
      title: "재무결산 연간 추이 전체·사람별 선택",
      items: [
        "[UI] 재무결산 연간 탭 연도별 추이 그래프에서 전체·사람별을 골라 추이를 볼 수 있게 사람 선택 칩 추가",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.31 로 동기화",
      ],
    },
    {
      version: "v1.19.30",
      date: "2026-12-20",
      title: "재무결산 추이 그래프 연도 선택",
      items: [
        "[UI] 재무결산 연도별 추이 그래프에서 막대·연도 라벨을 누르면 선택 연도가 바뀌어 대시보드·목록이 그 연도 데이터로 표시",
        "[Style] 재무결산 연도와 아래 대시보드 영역 사이 간격 축소",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.30 로 동기화",
      ],
    },
    {
      version: "v1.19.29",
      date: "2026-12-20",
      title: "재무결산 추이 그래프 단위 선택",
      items: [
        "[UI] 재무결산 연도별 추이 그래프 우측 상단에 단위(원·만원·억원) 선택 추가 — 고른 단위로 막대 위 숫자가 바뀌고, 단위는 그래프 우측 상단에 표기",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.29 로 동기화",
      ],
    },
    {
      version: "v1.19.28",
      date: "2026-12-20",
      title: "재무결산 연도별 추이 그래프 카드 추가",
      items: [
        "[Feat] 재무결산 월간·비정기·연간 탭 대시보드 카드 밑에 연도별 추이 그래프 카드 추가 — 기본 접힘, 제목 줄의 펼치기 아이콘을 누르면 막대그래프로 펼침",
        "[Feat] 추이는 탭 기준(월간 수입·지출·잔액 / 비정기 총수입 / 연간 수입·지출·저축액), 사람을 고르면 그 사람 기준, 금액 가리기 켜면 숫자 별표",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.28 로 동기화",
      ],
    },
    {
      version: "v1.19.27",
      date: "2026-12-20",
      title: "재무결산 다른 연도 항목 복사",
      items: [
        "[Feat] 재무결산 월간·비정기 항목 추가 화면에 다른 연도 항목 복사 추가 — 원본 연도를 고르고 항목을 골라 추가 화면 연도로 복사, 이미 있는 항목(이름·용도·수입/지출 같음)은 빼고 복사",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.27 로 동기화",
      ],
    },
    {
      version: "v1.19.26",
      date: "2026-12-20",
      title: "재무결산 입력·수정 폼 닫기 버튼 투명화, 금액 레이블 표시",
      items: [
        "[Style] 재무결산 항목 추가·수정 화면 닫기 X 버튼을 휴지통 버튼처럼 투명한 배경으로 변경",
        "[UI] 재무결산 항목 추가·수정 화면 금액 입력에서 '원' 단위 표기를 없애고 용도처럼 '금액' 레이블을 달아 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.26 로 동기화",
      ],
    },
    {
      version: "v1.19.25",
      date: "2026-12-20",
      title: "재무결산 비정기 대시보드 전체 합계 표시, 연도 위아래 표기 제거",
      items: [
        "[UI] 비정기 탭 상단 대시보드에서 '총수입 / 금액' 제목 줄을 없애고 전체 합계 줄 아래 사람별 총 수입을 표시 — 사람을 고르면 그 사람 합계만 표시",
        "[UI] 재무결산 연도 선택의 위아래(선택) 표기 제거",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.25 로 동기화",
      ],
    },
    {
      version: "v1.19.24",
      date: "2026-12-20",
      title: "재무결산 월간 대시보드 사람별 수입·지출·잔액, 불필요한 스크롤 수정",
      items: [
        "[UI] 재무결산 월간 탭 상단 대시보드 카드를 구분·수입·지출·잔액 표로 변경 — 전체를 고르면 전체 줄 아래 사람별 수입·지출·잔액을 보여 주고, 사람을 고르면 그 사람 금액만 표시",
        "[Fix] 내용이 화면에 다 들어가도 위아래 스크롤이 생기던 문제 수정 — 앱 아래 여백(+ 버튼 자리 112px 고정 padding)을 줄어들 수 있는 빈 칸으로 바꾸고, #root 높이를 100vh에서 100dvh로 변경",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.24 로 동기화",
      ],
    },
    {
      version: "v1.19.23",
      date: "2026-12-20",
      title: "재무결산 비정기 대시보드 사람별 한 줄 표시",
      items: [
        "[UI] 비정기 탭 상단 대시보드 카드를 한 줄 두 칸에서 사람마다 한 줄(이름 왼쪽·금액 오른쪽)로 변경 — '총수입 / 금액' 제목 줄 아래 사람별 총 수입 표시",
        "[UI] 비정기 탭에서 사람 이름을 고르면 대시보드 카드에 그 사람 총합만 표시 — 전체를 고르면 전원 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.23 로 동기화",
      ],
    },
    {
      version: "v1.19.22",
      date: "2026-12-20",
      title: "재무결산 금액 가리기 설정 추가",
      items: [
        "[Feat] 설정에 '재무결산 금액 가리기' 옵션 추가 — 켜면 재무결산 금액이 별표(***)로 보이고, 카드 영역을 누르면 그 카드의 숫자가 보이며 다시 누르면 가려짐 (기본 꺼짐, 이 기기에 저장)",
        "[UI] 재무결산 사람 핀(칩)과 항목 추가·수정 폼 이름 선택을 초대된 사람(재무결산 멤버) 기준으로 통일 — 기존 항목 이름(승현 등)은 멤버 표시 이름(천승현 등)과 같은 사람으로 맞춰 봄",
        "[UI] 재무결산 항목 추가·수정 폼 입력 항목 좌측 정렬 — 금액 칸도 왼쪽부터 쓰고 원 단위는 앞에 표시",
        "[UI] 재무결산 항목 수정 화면의 '이 항목 지우기' 텍스트 버튼을 다른 수정 팝업처럼 우측 상단 휴지통 아이콘으로 교체",
        "[UI] 재무결산 연간 탭 대시보드 카드의 중복 연도 표시 제거 — 연도 선택 아래 제목은 '전체'만 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.22 로 동기화",
      ]
    },
    {
      version: "v1.19.21",
      date: "2026-12-20",
      title: "재무결산 사람 선택을 목록 카드 안으로 이동 · 비정기 상단 이름별 총 수입",
      items: [
        "[UI] 재무결산 월간·비정기 탭 상단 사람 이름 탭메뉴(전체/승현/세린) 제거 — 정기수입/지출·비정기 수입 카드 안에서 사람 이름을 고르면 그 사람 내역만 표시",
        "[UI] 비정기 수입 카드 제목 오른쪽의 몇 건·총 금액 표시 제거",
        "[UI] 비정기 탭 상단 대시보드 카드에 이름별 총 수입 표시",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.21 로 동기화",
      ]
    },
    {
      version: "v1.19.20",
      date: "2026-12-20",
      title: "재무결산 연간 결산 숫자 크기 통일 · 상단 1억 단위 자동 축소 · 비정기 수입 추가 텍스트 버튼 제거 · 탭 이름 월간/비정기/연간",
      items: [
        "[Style] 연간 결산 화면의 수입·지출·저축액 숫자를 대시보드·사람별 카드 모두 같은 크기로 통일",
        "[Style] 재무결산 상단 숫자가 1억 단위(9자리)가 되면 세 숫자를 함께 줄여 다 보이게 함",
        "[UI] 비정기 수입 목록의 '+ 추가' 텍스트 버튼 제거 — 추가는 아래 + 버튼으로",
        "[UI] 재무결산 탭 이름 변경 — 정기수입/지출 → 월간, 비정기 수입 → 비정기, 연간 결산 → 연간",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.20 로 동기화",
      ]
    },
    {
      version: "v1.19.19",
      date: "2026-12-20",
      title: "재무결산 항목 폼 이름은 함께 보는 사람에서 선택 · 매월 며칠 입력 제거",
      items: [
        "[UI] 재무결산 항목 추가·수정 폼의 이름 선택을 승현·세린 고정 칩에서 함께 보는 사람(재무결산 멤버) 이름 기반으로 변경 — 사람별 보기·연간 결산 대상도 멤버 이름에 기존 항목 이름을 합쳐 구성",
        "[UI] 재무결산 항목 추가·수정 폼에서 매월 며칠 입력 제거 — 기존 항목에 있던 값은 저장할 때 지우지 않고 그대로 둠",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.19 로 동기화",
      ]
    },
    {
      version: "v1.19.18",
      date: "2026-12-20",
      title: "재무결산 타이틀에 함께 보는 사람 표시 · 초대 팝업 반복 열림 수정",
      items: [
        "[UI] 재무결산 상단 타이틀 아래에 함께 보는 사람 아바타 표시 — 다른 화면(가계부·여행 상세)과 같은 머리 아바타 방식, 초대하면 바로 반영",
        "[Fix] 재무결산 초대 팝업이 화면을 다시 열 때 옛 초대 신호로 계속 다시 뜨던 문제 수정 — 처음 본 신호값은 무시(여행 상세와 같은 방식)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.18 로 동기화",
      ],
    },
    {
      version: "v1.19.17",
      date: "2026-12-20",
      title: "재무결산 연도 선택·월 합계 카드 합침 · 항목 폼 정기/비정기 선택 제거",
      items: [
        "[UI] 재무결산 연도 선택 카드와 월 정기수입/지출 카드를 한 카드로 합침 — 연도·사람 선택 밑에 얇은 선으로 나눠 월 합계(연간 결산 탭에서는 전체 수입·지출·저축액) 표시",
        "[UI] 재무결산 항목 추가·수정 폼에서 정기/비정기 선택 제거 — 지금 탭(정기수입/지출·비정기 수입)에서 추가한 종류 그대로 저장",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.17 로 동기화",
      ],
    },
    {
      version: "v1.19.16",
      date: "2026-12-20",
      title: "재무결산 초대 버튼을 머리 제목 옆으로 이동 · 타이틀 밑 힌트 제거",
      items: [
        "[UI] 재무결산 초대 버튼을 화면 안 공간 줄에서 다른 메뉴(가계부·여행 상세)와 같은 머리 제목 옆 초대 아이콘으로 이동 (주인장에게만 표시, 게스트 숨김 유지)",
        "[UI] 재무결산 타이틀 밑 힌트 텍스트('매달 들어오고 나가는 돈') 제거",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.16 로 동기화",
      ],
    },
    {
      version: "v1.19.15",
      date: "2026-12-20",
      title: "재무결산 레이아웃 — 여행 상세처럼 탭 맨 위 · 대시보드는 연도 선택 밑",
      items: [
        "[UI] 재무결산 대시보드 카드를 제일 상단에서 연도 선택 밑으로 이동",
        "[UI] 재무결산 상단 구성을 여행 상세 화면처럼 맞춤 — 탭(정기수입/지출·비정기 수입·연간 결산)을 맨 위에 스텝퍼로 두고, 아래 카드는 12px 간격으로 쌓음",
        "[Fix] 재무결산 숫자가 늦게 뜨던 것 수정 — DB 응답을 기다리지 않고 기기 저장값을 먼저 보여 주고, DB 값이 오면 갈아 끼운다",
        "[Fix] 가계부도 같은 구조라 함께 수정 — 지난번 가계부 목록·내역을 기기에 남겨 먼저 보여 주고 DB 값이 오면 갈아 끼운다",
        "[Feat] 재무결산 초대 추가 — 가계부와 따로 관리하는 멤버십(recurring_members)으로 초대·권한·내보내기, 초대받은 재무결산 공간 골라 보기 (게스트 모드에서는 초대 숨김, supabase/recurring_members.sql 실행 필요)",
        "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.15 로 동기화",
      ],
    },
    {
      version: "v1.19.14",
      date: "2026-12-20",
      title: "재무결산 화면 개편 — 공용 제거 · 탭 구분 · 연간 대시보드",
      items: [
      "[UI] 재무결산에서 공용 보기·구분을 뺀다 — 사람 보기는 전체·승현·세린만, 공용 항목은 데이터는 남기고 표시·합계에서 제외",
      "[UI] 정기수입과 정기지출을 '정기수입/지출' 카드 하나로 묶고, 행 왼쪽에 대상자 이름 핀, 오른쪽에 항목 텍스트만 보여 준다 — 연도·이름 힌트 텍스트 제거",
      "[UI] 재무결산 탭을 정기수입/지출 · 비정기 수입 · 연간 결산으로 구분 — 비정기 수입은 따로 입력·수정",
      "[UI] 연간 결산 상단에 전체 수입·지출·저축액 대시보드 카드를 두고, 아래에 사람별 수입·지출·저축액을 보여 준다 (수입=정기수입 연액+비정기 수입)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.14 로 동기화",
      ],
    },
    {
      version: "v1.19.13",
      date: "2026-12-20",
      title: "메뉴 이름 재무결산",
      items: [
      "[UI] 정기수입/정기지출 메뉴 이름을 재무결산으로 바꾼다 — 사이드 메뉴와 화면 제목에 재무결산으로 보인다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.13 로 동기화",
      ],
    },
    {
      version: "v1.19.12",
      date: "2026-12-20",
      title: "비정기 수입(인센티브) · 연간 결산 · 게스트 모드",
      items: [
      "[Feature] 정기수입/정기지출 메뉴에 비정기 수입(보너스) 목록 추가 — 정기 항목과 구분해 아래에 따로 보여 주고, 추가·수정·삭제와 정기/비정기 전환이 된다. 월 요약에는 넣지 않는다",
      "[Data] 노션 가계부 `인센티브` DB 전체 45건(2022~2026)을 비정기 수입 초기 데이터로 넣었다. 금액이 비어 있던 2026년 세린 특별 보너스는 0원으로 뒀다. 표시 행(`__bonus_seeded__`)으로 한 번만 붙어 지운 뒤 다시 살아나지 않는다",
      "[Feature] 연간 결산 보기 — 정기수입 연액(월 합계 × 12)·정기지출 연액·비정기 수입 합계·연간 차액(모이는 돈)을 연도·사람별로 보여 주고, 전체 보기에서는 승현·세린·공용별 차액도 함께 낸다",
      "[Infra] `recurring_items` 표에 `regular` 칸 추가 — `supabase/recurring_items.sql`을 다시 실행하면 기존 표에도 칸이 생긴다. 실행 전에는 이 기기 저장으로 동작한다",
      "[Feature] 게스트 모드 — 로그인 화면 `게스트로 시작하기`로 로그인 없이 들어와 가계부·일정·여행·정기수입/지출을 쓸 수 있다. 데이터는 DB에 저장하지 않고 이 기기 localStorage(`rb_guest_*`)에만 남으며, 로그인 계정 데이터와 섞이지 않는다. 상단에 게스트 표시와 `로그인으로 돌아가기`를 두고, 초대·보기 링크는 로그인 후에만 된다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.12 로 동기화",
      ],
    },
    {
      version: "v1.19.11",
      date: "2026-12-20",
      title: "여행 샘플 데이터 폼 정합성 점검 · 정기수입/정기지출 메뉴",
      items: [
      "[Fix] 숙소 날짜가 ISO 범위(`2026-03-12 ~ 2026-03-15`)인 샘플은 수정 폼 숙박 시작일이 비던 문제 — parseStayDates·stayDatesText가 ISO 범위를 읽고, 이탈리아 숙소 날짜도 ISO로 통일한다. 체크아웃 `10:00 이전` 표기는 시간 칸에 `10:00`만 넣고 `이전`은 메모에 남긴다",
      "[Fix] 항공편 폼에 맞지 않던 샘플 정리 — 유럽 경유 4구간을 가는 편/오는 편+경유 메모로 합치고, 후쿠오카 인천팀에 편별 블록을 만들며 항공권 700,300원을 경비 합계와 일치하는 인천팀으로 옮긴다(김해팀 금액은 노션에 없어 비움). 일시 표기는 ISO로 통일하고 카드에는 `03.12(목) 13:40`으로 그린다",
      "[Fix] 렌트카·현지 교통 샘플을 입력 폼 모양으로 재구성 — 픽업/반납/차량/메모 줄로 나누고, 현지 교통은 수단(택시·기차·지하철)·금액·메모만 남기되 노선·예산 정보는 메모에 보존한다. 금액 없는 경비 카드는 정산 경비 내역에 0원으로 띄우지 않는다",
      "[Fix] DB에서 받아온 샘플 행 중 수정 폼을 거치지 않은 행(form 비어 있음)은 고친 값으로 남기지 않아, 앱 업데이트로 바로잡은 샘플 데이터가 옛 DB 행에 덮이지 않고 다음 동기화 때 DB도 맞춰진다 (교통·숙소·일정·일비)",
      "[Fix] 날짜 칸 범위를 종료일 다음 날까지 넓혀 귀국 도착·주차비처럼 기간 밖 하루 날짜도 고를 수 있게 하고, 일차 제목 입력 제한을 10자에서 50자로, 결제자 선택지에 기존 값(배현·예지 등)을 포함한다",
      "[Feature] 정기수입/정기지출 새 메뉴 — 상단 요약(월 정기수입·월 정기지출·차액), 사람별 보기(전체/승현/세린/공용), 연도 바꾸기, 수입 먼저·지출 다음 목록, 추가·수정(이름·용도·금액·수입/지출·연도·매월 며칠). 자동 등록은 하지 않는다",
      "[Data] 노션 가계부 `정기수입/정기지출` DB 전체 118행 중 빈 행 7개를 뺀 111건(2022~2026)을 초기 데이터로 넣었다. 매월 며칠은 노션에 없어 비워 뒀다",
      "[Data] 정기 항목은 가계부별 localStorage에 먼저 저장하고, `supabase/recurring_items.sql` 실행 후에는 DB 표 `recurring_items`와 맞춰 다른 기기에서도 같은 목록을 본다 (표가 없으면 이 기기 저장만으로 동작)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.11 로 동기화",
      ],
    },
    {
      version: "v1.19.10",
      date: "2026-12-20",
      title: "추가·수정 화면 입력·레이블 글자 크기 통일",
      items: [
      "[Style] 가계부 내역 추가·수정(EntryForm) 날짜·메모·구분·작성자/카테고리 칩 글자를 레이블과 같은 11.5px로 맞춘다 (금액 칸 20px은 의도적으로 크게 둔 칸이라 제외)",
      "[Style] 일정 추가·수정(EventDialog)·초대(InviteDialog)·가계부 이름 변경·새 가계부·디데이·설정 입력 폼도 입력 글자 = 레이블 글자 11.5px로 통일한다 (여행 시트는 v1.19.6에서 이미 통일)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.10 로 동기화",
      ],
    },
    {
      version: "v1.19.9",
      date: "2026-12-20",
      title: "카테고리별 지출 내역 펼치기, 설정 화면 아바타 숨기기",
      items: [
      "[Feat] 가계부 카테고리별 지출에서 카테고리 줄을 누르면 이번 달 그 카테고리 내역이 아래로 펼쳐진다 (날짜·메모 표시, 내역을 누르면 수정 시트, 달을 바꾸면 닫힘)",
      "[UI] 설정 화면 상단 타이틀 옆 함께 쓰는 사람 아바타를 숨긴다 (다른 화면은 그대로)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.9 로 동기화",
      ],
    },
    {
      version: "v1.19.8",
      date: "2026-12-20",
      title: "새 가계부 만들기 단계별 오류 표시, 여행 카드 화살표 제거",
      items: [
      "[Fix] 새 가계부 만들기가 DB 정책에 막히던 문제 — id를 앱에서 만들어 넣고 insert 결과를 돌려받지 않게 해, 멤버 줄이 생기기 전 읽기 정책에 걸리지 않게 한다. owner 이메일은 세션 계정 이메일로 맞춘다",
      "[Fix] 만들기 실패 시 어느 단계(가계부 행·주인 멤버·다시 읽기)에서 막혔는지와 DB 오류 코드·내용을 화면에 보여 준다",
      "[Infra] supabase/ledger_create_policy.sql 보강 — 로그인 이메일 판별(토큰에 없어도 계정 표에서 찾기), 멤버·주인 판별 함수, ledgers·ledger_members 정책을 다시 만든다",
      "[UI] 여행 목록 카드 아래 '>' 화살표 줄을 없애고 카드 아래 여백을 맞춘다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.8 로 동기화",
      ],
    },
    {
      version: "v1.19.7",
      date: "2026-12-20",
      title: "여행 카드 '여행 상세 보기' 텍스트 제거",
      items: [
      "[UI] 여행 목록 카드 아래 '여행 상세 보기' 텍스트를 없애고 화살표만 남긴다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.7 로 동기화",
      ],
    },
    {
      version: "v1.19.6",
      date: "2026-12-20",
      title: "숙소 체크아웃 시간 검증 제거, 체크인 시간 앞 시간만",
      items: [
      "[Fix] 숙소 추가·수정에서 체크아웃 시간이 체크인 시간보다 빠르면 막던 검증을 없앤다 (체크아웃은 다음 날 아침이라 이른 게 정상). 00:00~23:59 형식 검증은 유지",
      "[Fix] 체크인 시간은 시간 하나만 남긴다 — 샘플 데이터의 `15:00-18:00`·`16:00 이후` 같은 값을 앞 시간(`15:00`·`16:00`)으로 정리하고, 수정 폼·카드·저장 값도 앞 시간만 보이게 한다",
      "[UI] 여행 항목 추가·수정 시트 입력칸 글자 크기를 레이블과 같은 11.5px로 맞춘다 (일시 칸 포함)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.6 로 동기화",
      ],
    },
    {
      version: "v1.19.5",
      date: "2026-12-20",
      title: "항공편 수정 화면 날짜·시간 비어 있던 문제 수정",
      items: [
      "[Fix] 항공편 카드에 날짜가 보여도 수정 화면 출발·도착 일시가 비던 문제 — 샘플 일시의 공백 구분 표기(`2026-03-12 13:40`)를 읽지 못하던 변환을 고치고, DB에서 받아온 카드의 빈 form 때문에 수정 폼이 통째로 비던 것도 카드 값으로 채운다 (렌트카·현지 교통·숙소·일비 수정도 같은 방식)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.5 로 동기화",
      ],
    },
    {
      version: "v1.19.4",
      date: "2026-12-20",
      title: "정산 숙소 카드 금액 위치·날짜 기간 정리, 경비 아이콘 통일",
      items: [
      "[UI] 정산 경비 지출 내역에서 숙소 카드 금액을 다른 카드와 같이 우측 상단에 붙이고, 날짜 기간 줄은 빼고 숙박 시작일(박수)·메모만 보여 준다",
      "[UI] 정산 경비 지출 내역 아이콘을 경비 탭과 같은 분류(항공·이동·교통·차량·숙박)로 맞춰 같은 종류는 같은 아이콘·색으로 보이게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.4 로 동기화",
      ],
    },
    {
      version: "v1.19.3",
      date: "2026-12-20",
      title: "날짜 달력 팝업, 새 가계부 만들기 수정",
      items: [
      "[UI] 내역 추가·수정에서 날짜를 누르면 아래로 펼쳐지던 달력이 여행 날짜 칸과 같은 가운데 팝업으로 뜬다. 날짜를 고르면 닫히고 반영된다",
      "[Fix] 새 가계부 만들기 — 로그인 이메일이 비어 잡히던 경우 identity 이메일로 채우고, owner·멤버 이메일을 소문자로 맞춰 DB 정책에 막히지 않게 한다. 성공하면 서랍을 닫아 새 가계부가 바로 보이고, 실패하면 DB 오류 문구를 함께 보여 준다",
      "[Infra] supabase/phase3.sql 에 빠져 있던 ledgers insert·delete 정책을 채우고, 같은 내용을 supabase/ledger_create_policy.sql 로 따로 둔다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.3 로 동기화",
      ],
    },
    {
      version: "v1.19.2",
      date: "2026-12-20",
      title: "내역 입력 폼 간격·금액·메모 칸 조정",
      items: [
      "[UI] 내역 추가·수정 폼에서 날짜 칸과 지출/수입 구분 칸 사이 여백을 다른 칸 간격에 맞춰 넓힌다",
      "[UI] 금액 입력칸 높이·글자 크기를 다른 칸과 어울리게 줄인다",
      "[UI] 메모 칸 글자 굵기·자간·줄높이를 다른 입력칸과 맞춰 자연스럽게 보이게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.2 로 동기화",
      ],
    },
    {
      version: "v1.19.1",
      date: "2026-12-19",
      title: "여행 상세 스와이프 시 메뉴 서랍이 먼저 열리는 문제 수정",
      items: [
      "[Fix] 여행 상세에서는 왼쪽 가장자리 스와이프가 메뉴 서랍 대신 목록으로 돌아가기를 먼저 받는다. 뒤로가기 띠를 화면 왼쪽 36px로 넓히고 인식 거리를 64px로 줄인다 (다른 화면 메뉴 제스처는 그대로)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.1 로 동기화",
      ],
    },
    {
      version: "v1.19.0",
      date: "2026-12-19",
      title: "여행 상세 왼쪽 가장자리 스와이프로 목록 돌아가기",
      items: [
      "[Feat] 여행 상세에서 화면 왼쪽 가장자리부터 오른쪽으로 밀면 여행 목록으로 돌아간다 (EdgeSwipeBack). 미는 동안 화면이 따라 움직이고 덜 밀면 제자리로 돌아오며, 시트·확인 창이 열려 있거나 세로 스크롤이면 동작하지 않는다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.19.0 으로 동기화",
      ],
    },
    {
      version: "v1.18.99",
      date: "2026-12-19",
      title: "정산 지출 내역 금액 글자 크기 조정",
      items: [
      "[UI] 정산 화면 경비·일비 지출 내역의 항목 금액 글자를 15px에서 13.5px로 줄여 항목 이름·메모와 어울리게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.99 로 동기화",
      ],
    },
    {
      version: "v1.18.98",
      date: "2026-12-19",
      title: "당겨서 새로고침 제거",
      items: [
      "[UI] 위에서 당겨 새로고침되는 스와이프를 없앤다 (PullToRefresh 제거, 브라우저 기본 당김 새로고침도 차단). 시트 끌어내리기 등 다른 스와이프는 그대로",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.98 로 동기화",
      ],
    },
    {
      version: "v1.18.97",
      date: "2026-12-19",
      title: "메뉴·뒤로가기 단추 패딩 조정",
      items: [
      "[UI] 메뉴(오른쪽 위)·뒤로가기(왼쪽 위) 단추에 패딩을 줘 가장자리 10px·안전 영역 아래 12px로 안쪽에 두고, 머리 양쪽 여백을 맞춰 제목·초대/나가기와 겹치지 않게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.97 로 동기화",
      ],
    },
    {
      version: "v1.18.96",
      date: "2026-12-19",
      title: "메뉴·뒤로가기 단추를 화면 코너에 붙이기",
      items: [
      "[UI] 메뉴(오른쪽 위)·뒤로가기(왼쪽 위) 단추를 가장자리 2px·안전 영역 아래 4px까지 붙여 코너에 배치하고, 머리 양쪽 여백을 그만큼 줄여 제목·초대/나가기와 겹치지 않게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.96 로 동기화",
      ],
    },
    {
      version: "v1.18.95",
      date: "2026-12-19",
      title: "메뉴 오른쪽·뒤로가기 왼쪽 위, 상단 단추 투명하게",
      items: [
      "[UI] 메뉴(☰) 단추를 왼쪽 위에서 오른쪽 위로 옮기고, 여행 상세 뒤로가기(목록으로) 단추는 제목 줄 오른쪽 끝에서 왼쪽 위로 옮긴다 — 둘 다 화면에 고정돼 스크롤해도 같은 자리",
      "[UI] 상단 아이콘 단추(메뉴·뒤로가기·초대·나가기)의 테두리·배경·그림자를 없애 투명하게 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.95 로 동기화",
      ],
    },
    {
      version: "v1.18.94",
      date: "2026-12-19",
      title: "여행계획 목록·상세 상단 높이 통일",
      items: [
      "[UI] 여행계획 목록에서도 상세의 초대·나가기·목록 단추 줄(30px)과 함께 보는 사람 아바타 줄(24px)만큼 높이를 비워, 여행에 들어갈 때 제목·아이콘·본문이 위아래로 움직이지 않게 한다",
      "[UI] 여행 상세 카테고리 탭 위 여백을 목록 첫 카드와 같은 4px로 맞춘다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.94 로 동기화",
      ],
    },
    {
      version: "v1.18.93",
      date: "2026-12-19",
      title: "이 날 추가 버튼 제거, 내역 날짜 맨 위로",
      items: [
      "[UI] 가계부 달력에서 고른 날 패널의 '이 날 추가' 버튼을 없앤다 — 내역 추가는 오른쪽 아래 + 로 연다",
      "[UI] 내역 추가·수정 폼에서 날짜 입력칸을 제일 위로 올린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.93 로 동기화",
      ],
    },
    {
      version: "v1.18.92",
      date: "2026-12-19",
      title: "내역 추가·수정 화면 정리",
      items: [
      "[UI] 내역 추가·수정 시트를 간략하게 다듬는다 — 구분 토글·금액 칸·칩·메모 칸·저장 버튼 크기와 간격을 줄이고, 라벨·날짜·메모 입력칸 모양을 여행 시트와 통일한다",
      "[UI] 메모 글자수를 메모 라벨 줄 오른쪽으로 옮기고, 입력 오류는 다른 시트처럼 위쪽에 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.92 로 동기화",
      ],
    },
    {
      version: "v1.18.91",
      date: "2026-12-19",
      title: "시트 끌어내려 닫기, 나가기 버튼 이동",
      items: [
      "[UI] 아래에서 올라오는 수정 시트는 상단 손잡이·제목 줄을 아래로 끌어 닫을 수 있게 한다 — 일정 이상 끌면 닫히고 덜 끌면 제자리로 돌아오며, 시트 안 스크롤·입력 터치와는 부딪히지 않는다",
      "[UI] 가계부·여행 화면 나가기 버튼을 제목 아래 줄 오른쪽 끝에서 초대 버튼 바로 오른쪽으로 옮긴다",
      "[Style] 초대·나가기 아이콘 버튼을 다른 상단 아이콘 버튼과 같은 원형·선 스타일로 통일한다",
      "[Style] 여행 상세의 목록으로 돌아가기 버튼도 초대·나가기와 같은 원형 선 아이콘으로 통일한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.91 로 동기화",
      ],
    },
    {
      version: "v1.18.90",
      date: "2026-12-19",
      title: "가계부 이름은 제목을 눌러 바꾸기",
      items: [
      "[UI] 가계부 화면의 이름 수정(연필) 버튼을 없애고, 상단 가계부 이름 제목을 누르면 이름 바꾸기 화면이 열리게 한다 (다른 화면 제목은 그대로)",
      "[UI] 전체일정 수정 개요 입력칸을 다른 메모 칸과 같은 모양·여백·글자 크기로 맞추고 글자수 표시(최대 500자)는 그대로 둔다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.90 로 동기화",
      ],
    },
    {
      version: "v1.18.89",
      date: "2026-12-19",
      title: "메뉴 이동 시 로딩 카드 깜빡임 제거",
      items: [
      "[Fix] 메뉴 화면(일정·여행·설정·2세 계획)을 처음 열 때 '로딩중' 카드가 잠깐 떴다 사라지던 것을 없앤다 — 첫 화면 뒤 한가할 때 미리 받아 두고, 로딩 카드는 0.35초 넘게 걸릴 때만 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.89 로 동기화",
      ],
    },
    {
      version: "v1.18.88",
      date: "2026-12-19",
      title: "초대 화면 간략화, 푸시 문구 정리",
      items: [
      "[UI] 가계부 푸시 알림 본문에서 '기입완료' 문구를 뺀다 (예: `승현, 지출 : 12,000원`)",
      "[UI] 초대 팝업에서 설명 문구·안내·여백을 줄이고 이메일 입력·가입자 후보·권한 선택·함께 보는 사람 목록만 남긴다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.88 로 동기화",
      ],
    },
    {
      version: "v1.18.87",
      date: "2026-12-19",
      title: "초대 팝업 재등장 수정",
      items: [
      "[Fix] 여행을 바꾸거나 목록으로 돌아갔다가 다른 여행에 들어가도 초대 팝업이 다시 뜨지 않게 한다 (나가기 팝업도 동일)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.87 로 동기화",
      ],
    },
    {
      version: "v1.18.86",
      date: "2026-12-19",
      title: "경비 삭제 즉시 확정",
      items: [
      "[UI] 경비 항목을 삭제하면 최종 삭제 버튼이나 숨긴 샘플 항목 표시 없이 바로 삭제가 확정된다",
      "[동기화] 삭제 표시를 DB 행에도 남겨 다른 기기에서도 삭제가 유지되고, 예전에 숨김으로 남은 항목도 삭제된 것으로 본다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.86 로 동기화",
      ],
    },
    {
      version: "v1.18.85",
      date: "2026-12-19",
      title: "경비 삭제 항목 최종 삭제",
      items: [
      "[UI] 경비 탭에서 삭제한 샘플 항목은 화면 위쪽 '삭제된 항목 최종 삭제' 버튼으로 최종 삭제할 수 있고, 최종 삭제 후에는 다시 뜨지 않는다. 숨긴 샘플 항목 되살리기 표시는 없앤다",
      "[동기화] 최종 삭제 표시를 DB 행에도 남겨 다른 기기에서도 삭제가 유지된다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.85 로 동기화",
      ],
    },
    {
      version: "v1.18.84",
      date: "2026-12-19",
      title: "렌트비 금액 표시, 정산 숙소 순서",
      items: [
      "[데이터] 렌트카 카드 금액을 채운다 — 이탈리아 1,244,437원, 후쿠오카 89,400원, 제주 89,300원, 제주 중문·서귀포 89,900원, 일본 143,317원. 경비 행에 이미 있는 금액이라 정산 총액은 이중 계산되지 않는다",
      "[UI] 정산 경비 지출 내역의 숙소 항목을 숙박 시작일(박수) → 일자 → 메모 순서로 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.84 로 동기화",
      ],
    },
    {
      version: "v1.18.83",
      date: "2026-12-19",
      title: "정산 탭 유지·항공편 금액 표시",
      items: [
      "[Fix] 동기화 후 화면이 다시 그려져도 보고 있던 탭(정산 등)이 일정으로 돌아가지 않게 탭 상태를 바깥에서 유지한다",
      "[데이터] 항공편 카드 금액이 비어 있던 유럽·후쿠오카·푸켓·제주·제주 중문·일본 여행에 노션 지출 기준 항공권 총액을 채운다 (정산 총액은 기존 경비 행 기준이라 이중 계산 없음)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.83 로 동기화",
      ],
    },
    {
      version: "v1.18.82",
      date: "2026-12-19",
      title: "설정 로그아웃 위치 이동",
      items: [
      "[UI] 설정 로그아웃 버튼을 상단 계정 카드 오른쪽으로 옮긴다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.82 로 동기화",
      ],
    },
    {
      version: "v1.18.81",
      date: "2026-12-19",
      title: "일정 달력 캘린더 이름 핀 제거",
      items: [
      "[UI] 일정 달력 위의 캘린더 이름 칩(내 캘린더·Family·대한민국 공휴일 등)을 제거한다. 일정 표시 자체는 그대로",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.81 로 동기화",
      ],
    },
    {
      version: "v1.18.80",
      date: "2026-12-19",
      title: "일정관리 대시보드 핀 제거",
      items: [
      "[UI] 일정관리 대시보드 카드에서 일정관리 핀(배지) 표시를 없앤다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.80 로 동기화",
      ],
    },
    {
      version: "v1.18.79",
      date: "2026-12-19",
      title: "설정 화면 로딩 실패 복구",
      items: [
      "[Fix] 설정·여행·일정·아기·공유 화면을 따로 받을 때 실패하면 빈 화면 대신 한 번 자동 새로고침하고, 그래도 안 되면 새로고침 버튼이 있는 안내 카드를 보여 준다. 로딩 중에는 로딩 표시를 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.79 로 동기화",
      ],
    },
    {
      version: "v1.18.78",
      date: "2026-12-19",
      title: "정산 달력 여행 주만 표시",
      items: [
      "[UI] 정산 화면 일비 달력에서 여행 일정이 걸친 주만 행으로 보여 주고, 달이 바뀌는 여행도 해당 주들이 이어서 나온다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.78 로 동기화",
      ],
    },
    {
      version: "v1.18.77",
      date: "2026-12-19",
      title: "일비 메모 정리",
      items: [
      "[데이터] 일비·경비 항목 메모에서 DB 등록일·출처 메모를 없앤다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.77 로 동기화",
      ],
    },
    {
      version: "v1.18.76",
      date: "2026-12-19",
      title: "여행 목록 내림차순 · 카드 색상 지정 · 동기화 오류 배너 정리",
      items: [
      "[UI] 여행 목록을 시작일 최신순(내림차순)으로 보여 준다",
      "[Style] 샘플 여행 카드 색상을 목록 순서대로 8가지 색상 순환으로 지정하고, 직접 고른 색이 있으면 그 색을 우선하며 DB 색상도 다음 동기화 때 맞춘다",
      "[Fix] 내 샘플 행의 owner_email 이 다른 값이라 trips upsert 가 42501 로 막히는 경우 오류 배너를 띄우지 않고 조용히 건너뛴다. 근본 해결용 supabase/fix_sample_trip_owners.sql 추가",
      "[UI] 여행을 선택하면 상세 화면 맨 위부터 보이게 스크롤 위치를 초기화한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.76 로 동기화",
      ],
    },
    {
      version: "v1.18.75",
      date: "2026-12-19",
      title: "후쿠오카 경비 보완 · 도쿄 일비 이중 계산 수정",
      items: [
      "[데이터] 후쿠오카 승현·세린 경비 DB 21행 중 기존 숙소 총액에 이미 든 2건을 빼고 19건을 넣어 경비(항공권·USIM·여행자보험 5건)와 일비(톨비·주차·편의점·쇼핑·식사 14건)로 나눈다",
      "[Fix] 도쿄 일비에서 환전액과 함께 합산되던 지출DB 예산(식비·쇼핑) 행을 빼 이중 계산을 없애고, 예산 금액은 환전 메모에 계획값으로 남긴다",
      "[동기화] 샘플 경비·일비가 업데이트로 바뀌면 진입 동기화 때 주인 DB의 sample:cost-·sample:food- 행을 맞춘다(경비는 샘플 값으로, 일비는 빠진 행만 넣어 고친 값·숨김 유지, 빠진 항목 행은 삭제)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.75 로 동기화",
      ],
    },
    {
      version: "v1.18.74",
      date: "2026-12-19",
      title: "노션 여행 전체 반영",
      items: [
      "[Feat] 노션 여행 페이지의 나머지 여행 11개(강화도 캠핑·유럽·나트랑·결혼기념일·도쿄·호주·후쿠오카·푸켓·제주 2건·일본)를 일정·교통·숙소·경비·일비·체크 데이터로 넣어 여행 목록에 보여 준다",
      "[Refactor] 이탈리아 전용 샘플 구조를 src/data/sampleTrips.ts 샘플 여행 목록으로 일반화하고, 진입 동기화 때 DB 에 없는 샘플만 로그인한 사용자 소유로 올리며 이미 있는 여행은 원격 값을 우선한다",
      "[Fix] 샘플 여행 나가기 시 숨김 목록(rb_trip_sample_hidden)에 남겨 다시 뜨지 않게 하고, 숙소·교통 카드 날짜 연도를 그 여행 기준으로 계산한다",
            "[UI] 여행 카드·상세 날짜를 한 함수로 고정해 같은 해면 끝 날짜 연도를 빼고(2025.06.08(일) ~ 06.15(일)) 다른 해면 연도를 포함하며, 동기화 전후로 형식이 바뀌지 않는다",
      "[UI] 일차별 제목 길이 제한을 10자에서 50자로 늘린다(입력·저장·동기화 모두)",
      "[데이터] 10자 제한으로 잘렸던 샘플 일차 제목 12건을 복원하고, DB에 잘려 올라간 이탈리아 일차 제목은 다음 동기화 때 전체 제목으로 갱신한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.74 로 동기화",
      ],
    },
    {
      version: "v1.18.73",
      date: "2026-12-18",
      title: "이탈리아 동기화 오류 수정 2",
      items: [
      "[동기화] 원격 id 형태의 이탈리아 여행도 내 소유 행으로 올려 보안 정책 오류를 막고, 실패 시 시도한 id·주인을 오류 카드에 함께 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.73 로 동기화",
      ],
    },
    {
      version: "v1.18.72",
      date: "2026-12-18",
      title: "이탈리아 동기화 오류 수정",
      items: [
      "[동기화] 이탈리아 여행은 로그인한 사람 소유 행으로만 올려 trips 보안 정책 오류(42501)가 뜨지 않게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.72 로 동기화",
      ],
    },
    {
      version: "v1.18.71",
      date: "2026-12-18",
      title: "여행 초대 팝업 통일 · 부를 이름 제거",
      items: [
      "[UI] 여행 함께보기를 가계부 초대와 같은 팝업(InviteDialog 공용)으로 바꾸고 권한 선택·함께 보는 사람 목록·권한 변경/내보내기를 연결",
      "[UI] 가계부·여행 초대 화면에서 부를 이름 입력란 제거 — 이름은 가입 정보(profiles display_name)를 쓰고 못 찾으면 이메일 앞부분 사용",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.71 로 동기화",
      ],
    },
    {
      version: "v1.18.70",
      date: "2026-12-18",
      title: "초대 이메일 후보 목록",
      items: [
      "[UI] 여행 함께보기·가계부 초대 이메일 입력 시 가입한 사람 후보를 이름·이메일 목록으로 보여주고 탭하면 채워진다 (본인·이미 있는 사람 제외)",
      "[DB] search_users_by_email RPC 추가 (phase3.sql, supabase/user_search.sql) — 실행 전에는 정확 일치 조회로 폴백",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.70 로 동기화",
      ],
    },
    {
      version: "v1.18.69",
      date: "2026-12-18",
      title: "이탈리아 일비 항목 채우기",
      items: [
      "[데이터] 노션 지출내역 19건을 경비 15건(항공·렌트·주차·숙소·관광·보험·USIM)과 일비 4건(유로 현금 환전·슈퍼썸머 카드·트래블월렛 충전/환전)으로 나눠 일비 탭에 결제일자·결제자대로 보여 준다. 노션에 식비 행은 따로 없고 환전한 돈이 현지 지출 재원이며, 충전금 사용 내역은 메모로만 남겨 정산 중복을 막는다",
      "[동기화] 샘플 일비는 trip_foods(sample:food-)로, 샘플 경비는 안정적인 id의 trip_costs(sample:cost-)로 올리고 옛 sample:cost-<번호> 행은 push 때 정리한다. 샘플 일비 수정·숨김도 동기화한다",
      "[동기화] 여행 화면에 들어갈 때 이탈리아 여행을 다시 DB에 올리지 않는다 (이미 DB에 있음)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.69 로 동기화",
      ],
    },
    {
      version: "v1.18.68",
      date: "2026-12-18",
      title: "이탈리아 여행 항상 표시",
      items: [
      "[UI] 이탈리아 여행이 여행계획 목록에 항상 보이도록 숨김 상태를 풀고 DB에도 올린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.68 로 동기화",
      ],
    },
    {
      version: "v1.18.67",
      date: "2026-12-18",
      title: "여행 DB 동기화 실패 표시",
      items: [
      "[Fix] 여행 DB 동기화가 실패하면 여행 목록 상단에 표·작업·오류 코드와 메시지를 배너로 보여 주고, 성공하면 지운다 (tripSync 오류 수집)",
      "[Fix] 아직 DB에 없는 여행은 로그인한 사람을 주인으로 올려 trips_insert RLS에 막히지 않게 하고, 같은 키 중복 행·잘못된 날짜·NaN 금액·허용 밖 색상/유형 값이 업로드 전체를 실패시키지 않게 막는다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.67 로 동기화",
      ],
    },
    {
      version: "v1.18.66",
      date: "2026-12-18",
      title: "이탈리아 여행 DB 업로드 보장",
      items: [
      "[동기화] 여행계획에 들어가면 이탈리아 여행도 항상 DB에 올리고, 원격에 없는데 올라간 것으로 표시된 경우 다시 올린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.66 로 동기화",
      ],
    },
    {
      version: "v1.18.65",
      date: "2026-12-18",
      title: "노션 이탈리아 여행 DB 반영",
      items: [
      "[데이터] 노션 이탈리아 여행 페이지를 다시 대조해 샘플에 빠진 일정(포폴로 광장·저녁·마나롤라), 준비물 상세, 숙소 전체 주소, 공항 이동(택시·기차), 개요를 반영하고 항공 총액을 지출내역 합계로 바로잡는다",
      "[DB] 이탈리아 카드를 열면 여행·일정·경비·숙소·체크와 지출내역 19건이 여행 DB에 올라간다 (진입만으로는 올리지 않음)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.65 로 동기화",
      ],
    },
    {
      version: "v1.18.64",
      date: "2026-12-18",
      title: "여행 목록 빈 카드 통일",
      items: [
      "[UI] 여행이 없을 때 뜨는 카드를 경비·체크 빈 상태 가이드 카드와 같은 모양·문구로 맞추고, 일정 빈 카드 변경은 되돌린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.64 로 동기화",
      ],
    },
    {
      version: "v1.18.63",
      date: "2026-12-18",
      title: "일정 빈 카드 통일",
      items: [
      "[UI] 일정이 하나도 없을 때 경비·체크와 같은 가이드 카드 하나만 보여주고 빈 일차 카드들은 숨긴다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.63 로 동기화",
      ],
    },
    {
      version: "v1.18.62",
      date: "2026-12-18",
      title: "여행계획 DB 연동",
      items: [
      "[Feat] src/lib/tripSync.ts 동기화 레이어 추가 — 진입 시 서버 우선으로 여행·공유 사람·일정·경비·일비·정산·체크를 내려받고, 로컬에만 있는 여행은 DB로 마이그레이션한다",
      "[Feat] TravelPlanView 변경(추가·수정·나가기·초대·각 탭 입력)을 디바운스 스냅샷으로 정규 표에 반영하고, viewer는 쓰지 않으며, 표가 없으면 로컬 동작을 유지한다",
      "[Docs] TRAVEL_PLAN.md 연동 상태 갱신, CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.62 로 동기화",
      ],
    },
    {
      version: "v1.18.61",
      date: "2026-12-18",
      title: "여행 개요 DB 칸 추가",
      items: [
      "[DB] travel_plan.sql trips 표에 개요(overview, 최대 500자) 칸을 추가한다 — 이미 표를 만든 경우에도 다시 실행하면 칸이 붙는다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.61 로 동기화",
      ],
    },
    {
      version: "v1.18.60",
      date: "2026-12-18",
      title: "로딩 속도 최적화",
      items: [
      "[성능] 여행계획·일정관리·설정·2세 계획·공유 화면을 눌렀을 때 따로 받도록 나눠 첫 화면 JS를 줄인다",
      "[성능] 로딩 화면 글꼴 대기를 최대 1.5초에서 0.6초로 줄이며 Supabase 연결을 미리 연다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.60 로 동기화",
      ],
    },
    {
      version: "v1.18.59",
      date: "2026-12-18",
      title: "AI 연결 방법 툴팁",
      items: [
      "[UI] 설정 AI 연결 팝업에 연결 방법 툴팁을 추가한다 — Google AI Studio에서 Gemini API 키를 발급받아 붙여넣는 순서를 안내한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.59 로 동기화",
      ],
    },
    {
      version: "v1.18.58",
      date: "2026-12-18",
      title: "여행 개요 입력",
      items: [
      "[UI] 여행 추가·전체일정 수정에 개요 입력칸(최대 500자, 글자수 표시)을 추가하고 일정 대시보드 카드 기간 아래에 보여준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.58 로 동기화",
      ],
    },
    {
      version: "v1.18.57",
      date: "2026-12-18",
      title: "설정 AI 연결",
      items: [
      "[UI] 설정 화면에 AI 연결 버튼을 추가한다 — Gemini API 키를 입력·저장(기기 내)·연결 해제할 수 있고 연결 상태가 배지로 보인다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.57 로 동기화",
      ],
    },
    {
      version: "v1.18.56",
      date: "2026-12-18",
      title: "정산 하단 내역 카드 다듬기",
      items: [
      "[UI] 정산 하단 경비·일비 지출 내역 카드의 중복 제목을 없애고 기간·건수·합계 줄과 항목 구분선, 빈 상태 문구를 정리한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.56 로 동기화",
      ],
    },
    {
      version: "v1.18.55",
      date: "2026-12-18",
      title: "빈 상태 가이드 카드 통일",
      items: [
      "[UI] 경비·일비·체크 탭 빈 상태 가이드 카드를 같은 모양·문구·여백으로 통일하고 탭별 아이콘을 붙인다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.55 로 동기화",
      ],
    },
    {
      version: "v1.18.54",
      date: "2026-12-18",
      title: "일정 대시보드 여행 색상 반영",
      items: [
      "[UI] 여행에서 선택한 카드 색상을 일정 탭 대시보드 카드 배경에도 반영하고 글자는 흰색으로 맞춘다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.54 로 동기화",
      ],
    },
    {
      version: "v1.18.53",
      date: "2026-12-18",
      title: "알림 설정 세분화 (가계부·일정)",
      items: [
      "[Feat] 설정 → 알림 팝업에 받을 알림 토글 — 가계부 알림(새 내역 기입)과 일정 알림(매일 아침 9시 오늘 일정)을 각각 켜고 끌 수 있고, 이 기기 구독별로 저장한다",
      "[Feat] push-notify Edge Function — push_subscriptions 의 notify_budget · notify_calendar 를 확인해 구독자별로 선택된 알림만 보낸다 (오늘 일정 cron 포함, 테스트 알림은 설정과 상관없이 그대로 발송)",
      "[UI] 앱을 열 때 띄우는 오늘 일정 기기 알림(notifyTodayEvents)도 일정 알림을 꺼 둔 기기에서는 띄우지 않는다",
      "[Infra] supabase/push_prefs.sql — push_subscriptions 에 notify_budget · notify_calendar boolean not null default true 추가 (기존 구독자 호환 · phase3.sql 반영)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.53 로 동기화",
      ],
    },
    {
      version: "v1.18.52",
      date: "2026-12-18",
      title: "여행계획 DB 구조",
      items: [
      "[DB] 여행계획 데이터를 저장할 Supabase 구조(supabase/travel_plan.sql)를 만든다 — trips·trip_members·일차·일정·경비·숙소·일비·정산·체크 표와 여행별 RLS, 가계부와 분리",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.52 로 동기화",
      ],
    },
    {
      version: "v1.18.51",
      date: "2026-12-18",
      title: "가이드 카드 여백 조절",
      items: [
      "[UI] 경비·일비·체크 탭 빈 상태 가이드 카드의 위쪽 여백을 줄인다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.51 로 동기화",
      ],
    },
    {
      version: "v1.18.50",
      date: "2026-12-18",
      title: "당겨서 새로고침",
      items: [
      "[UI] 화면 맨 위에서 아래로 스와이프하면 당겨서 새로고침 안내가 뜨고, 충분히 당기고 놓으면 앱이 새로고침된다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.50 로 동기화",
      ],
    },
    {
      version: "v1.18.49",
      date: "2026-12-18",
      title: "빈 탭 추가 가이드 카드",
      items: [
      "[UI] 일정·경비·일비·체크 탭에 입력 항목이 하나도 없으면 추가된 값이 없다는 안내와 오른쪽 아래 + 버튼으로 추가할 수 있다는 가이드 카드를 보여준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.49 로 동기화",
      ],
    },
    {
      version: "v1.18.48",
      date: "2026-12-18",
      title: "여행 카드 색상 선택",
      items: [
      "[UI] 여행 만들기·전체일정 수정에서 카드 색상을 선택할 수 있고, 여행마다 카드 색상이 따로 적용된다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.48 로 동기화",
      ],
    },
    {
      version: "v1.18.47",
      date: "2026-12-18",
      title: "여행 카드 배지·간격 정리",
      items: [
      "[UI] 여행 계획 카드에서 지난 여행 배지를 제거하고 카드 사이 간격을 띄운다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.47 로 동기화",
      ],
    },
    {
      version: "v1.18.46",
      date: "2026-12-18",
      title: "정산 상단 금액 자동 축소",
      items: [
      "[UI] 정산 상단 총 지출·1인당·경비 지출 금액은 자리수가 늘어나면 폰트 크기를 자동으로 줄여 다 보이게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.46 로 동기화",
      ],
    },
    {
      version: "v1.18.45",
      date: "2026-12-18",
      title: "일정 시간 범위 검증",
      items: [
      "[Feat] 일정 추가·수정 시 시작·종료 시간이 00:00~23:59 범위인지, 종료가 시작보다 빠르지 않은지 검증하고 상단에 안내한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.45 로 동기화",
      ],
    },
    {
      version: "v1.18.44",
      date: "2026-12-18",
      title: "정산 결제자 배치·경비 항목 반영",
      items: [
      "[UI] 정산 결제자별 지출을 인원수에 맞춰 1명 1칸·2명 2칸·3명 이상 한 줄 3칸으로 배치한다",
      "[UI] 정산 경비 지출 내역에 항공편·렌트카·현지 교통·숙소 항목을 모두 반영한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.44 로 동기화",
      ],
    },
    {
      version: "v1.18.43",
      date: "2026-12-18",
      title: "Supabase 설정 SQL 안전화",
      items: [
      "[Infra] calendar_push.sql 을 여행별 초대·오늘 일정 푸시 합본으로 바꾸고, cron 블록을 주석 처리해 전체 실행해도 깨진 cron이 걸리지 않게 한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.43 로 동기화",
      ],
    },
    {
      version: "v1.18.42",
      date: "2026-12-18",
      title: "오늘 일정 푸시",
      items: [
      "[Feat] 일정관리에서 오늘 일정이 되면 푸시 알림을 보낸다. 앱을 연 날은 기기 알림으로, 서버 cron 설정 시 매일 아침 9시에 발송",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.42 로 동기화",
      ],
    },
    {
      version: "v1.18.41",
      date: "2026-12-18",
      title: "여행별 초대 구조 분리",
      items: [
      "[Data] 여행 함께 보는 사람을 여행별 구조(TripMate·trip_members)로 분리해 가계부 멤버와 연동되지 않게 하고, 머리 아바타도 여행은 그 여행 사람만 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.41 로 동기화",
      ],
    },
    {
      version: "v1.18.40",
      date: "2026-12-18",
      title: "여행 목록 섹션 정리",
      items: [
      "[UI] 여행 계획 목록에서 예정된 여행 섹션과 지난 여행 텍스트 레이블을 없애고 여행 카드만 한 목록으로 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.40 로 동기화",
      ],
    },
    {
      version: "v1.18.39",
      date: "2026-12-18",
      title: "정산 공용·경비 지출 표시",
      items: [
      "[UI] 정산 결제자별 지출에서 공용을 빼고, 경비 지출 금액을 상단 1인당 옆에 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.39 로 동기화",
      ],
    },
    {
      version: "v1.18.38",
      date: "2026-12-18",
      title: "정산 하단 경비·일비 탭",
      items: [
      "[UI] 정산 화면 하단에 경비 지출 내역과 일비 지출 내역을 볼 수 있는 두 탭을 만든다. 일비 내역은 일비 탭에서 작성한 항목만 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.38 로 동기화",
      ],
    },
    {
      version: "v1.18.37",
      date: "2026-12-18",
      title: "정산 경비 내역 범위 정리",
      items: [
      "[UI] 정산 화면 경비 지출 내역 요약과 목록은 경비 탭에서 입력한 항목만 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.37 로 동기화",
      ],
    },
    {
      version: "v1.18.36",
      date: "2026-12-18",
      title: "정산 달력 선택 날짜 표시",
      items: [
      "[UI] 정산 일비 달력에서 날짜를 눌렀을 때 화이트 모드에서도 날짜와 금액이 보이게 선택 배경을 바로잡는다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.36 로 동기화",
      ],
    },
    {
      version: "v1.18.35",
      date: "2026-12-18",
      title: "입력 텍스트 크기 축소",
      items: [
      "[UI] 입력 칸 텍스트를 레이블과 균형 맞게 조금 작게 줄인다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.35 로 동기화",
      ],
    },
    {
      version: "v1.18.34",
      date: "2026-12-18",
      title: "일정 수정 일차 표시 정리",
      items: [
      "[UI] 일정 추가·수정 화면의 일차 표시에서 옆에 붙던 일차 제목을 뺀다. 일정 요약 창의 일차 제목은 그대로 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.34 로 동기화",
      ],
    },
    {
      version: "v1.18.33",
      date: "2026-12-18",
      title: "일정 요약 일차 제목 복원",
      items: [
      "[UI] 일정 요약 창의 일차 옆에 일차 제목을 다시 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.33 로 동기화",
      ],
    },
    {
      version: "v1.18.32",
      date: "2026-12-18",
      title: "입력 오류 안내 상단 표시",
      items: [
      "[UI] 추가·수정 화면에서 입력이 누락되거나 잘못되면 화면 상단에 무엇이 잘못됐는지 알려 준다",
      "[UI] 고친 내용을 바로 저장한다는 안내 문구를 뺀다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.32 로 동기화",
      ],
    },
    {
      version: "v1.18.31",
      date: "2026-12-18",
      title: "입력 확대 방지·일차 제목 정리",
      items: [
      "[UI] 일정 제목 수정 팝업이 열릴 때 키보드가 바로 뜨지 않게 하고, 대시보드 일차 옆 제목 표기를 뺀다",
      "[UI] 입력 칸을 눌러도 화면이 확대되지 않게 viewport 최대 배율을 고정한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.31 로 동기화",
      ],
    },
    {
      version: "v1.18.30",
      date: "2026-12-18",
      title: "남은 이모지 정리",
      items: [
      "[UI] 여행 목록 상태 태그와 초대 링크 복사 버튼의 이모지를 선 아이콘으로 바꾸고, 추가 완료 토스트 끝 이모지를 뺀다",
      "[UI] 달력 금액은 10만원 넘어도 만 단위로 줄이지 않고 숫자로 다 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.30 로 동기화",
      ],
    },
    {
      version: "v1.18.29",
      date: "2026-12-18",
      title: "코스안내 제목 중복 제거",
      items: [
      "[UI] 일정 대시보드 코스안내에서 아래 일차 카드와 겹치는 날짜 표기를 빼고 일차와 제목만 한 번씩 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.29 로 동기화",
      ],
    },
    {
      version: "v1.18.28",
      date: "2026-12-18",
      title: "일차 제목 수정 팝업",
      items: [
      "[UI] 일정 일차별 항목 우측 상단 수정 버튼을 없애고, 1일차·2일차 타이틀을 누르면 일정 제목 수정 팝업이 열린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.28 로 동기화",
      ],
    },
    {
      version: "v1.18.27",
      date: "2026-12-18",
      title: "일정 대시보드 날짜 주황색",
      items: [
      "[UI] 일정 대시보드에 나타나는 날짜(전체 기간·일차별 날짜)를 주황색으로 표기한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.27 로 동기화",
      ],
    },
    {
      version: "v1.18.26",
      date: "2026-12-18",
      title: "전체일정 수정 화면 정리",
      items: [
      "[UI] 일정 대시보드와 겹치는 일차 카드 제목 텍스트를 빼고 수정 연필만 남긴다. 몇박 몇일은 태그로 보여 준다",
      "[UI] 여행 일정 수정 화면 이름을 전체일정 수정으로 바꾸고, 상단을 다른 추가·수정 화면(손잡이·제목·우상단 닫기 버튼)과 맞춘다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.26 로 동기화",
      ],
    },
    {
      version: "v1.18.25",
      date: "2026-12-18",
      title: "일정 상단 코스안내 한 줄씩",
      items: [
      "[UI] 일정 대시보드 아래 가로 일차 카드 줄을 지우고, 코스안내 텍스트를 일차별로 한 줄씩 보여 준다. 줄을 누르면 그 일차 일정으로 바뀐다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.25 로 동기화",
      ],
    },
    {
      version: "v1.18.24",
      date: "2026-12-18",
      title: "새 여행 추가 양식 정리",
      items: [
      "[UI] 새 여행 추가·여행 일정 수정을 기존 추가 화면 양식(안내 문구·필수 표시·시작일/종료일 한 줄·추가하기 버튼)으로 맞추고 루트 입력은 뺀다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.24 로 동기화",
      ],
    },
    {
      version: "v1.18.23",
      date: "2026-12-18",
      title: "여행계획 나가기 버튼",
      items: [
      "[UI] App · TravelPlanView — 여행계획 상세에도 가계부처럼 제목 아래 줄 오른쪽에 나가기 버튼을 추가한다. 누르면 확인 후 그 여행이 목록에서 사라진다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.23 로 동기화",
      ],
    },
    {
      version: "v1.18.22",
      date: "2026-12-18",
      title: "일차 제목 10자 · 코스 태그 ㄹ 배치 · 여행 일정 수정",
      items: [
      "[UI] 일차별 제목 입력은 최대 10글자까지만 받는다",
      "[UI] 일정 상단 코스안내는 일차별 태그를 ㄹ 모양으로 배치하고 선으로 이어 보여 준다",
      "[기능] 일정 상단 대시보드 카드를 누르면 여행 제목·시작일·종료일·루트를 수정할 수 있다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.22 로 동기화",
      ],
    },
    {
      version: "v1.18.21",
      date: "2026-12-18",
      title: "일정 상단 코스안내 목록 제거",
      items: [
      "[UI] TravelPlanView — 일정 상단 일차별 코스안내 목록을 지우고, 여행 일정 아래 루트 줄을 일차 제목 순서 나열로 바꾼다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.21 로 동기화",
      ],
    },
    {
      version: "v1.18.20",
      date: "2026-12-18",
      title: "새 여행 추가",
      items: [
      "[기능] TravelPlanView — 여행 목록 + 버튼으로 새 여행 추가(제목·시작일·종료일·루트). 추가한 여행은 예정/지난 여행으로 나뉘어 목록에 남고, 누르면 그 여행 상세로 들어간다",
      "[기능] TravelPlanView — 새 여행은 날짜만큼 일차가 자동 생성되고 일정·경비·일비·체크·정산 기록이 여행마다 따로 저장된다. 이탈리아 여행 기록은 기존 그대로 유지",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.20 로 동기화",
      ],
    },
    {
      version: "v1.18.19",
      date: "2026-12-18",
      title: "일정 상단 카드 색 제거",
      items: [
      "[UI] 일정 상단 전체 여행일정 카드를 특별한 색 없이 일반 카드와 같은 바탕으로 바꾼다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.19 로 동기화",
      ],
    },
    {
      version: "v1.18.18",
      date: "2026-12-18",
      title: "일정 대시보드 정리 · 일차 제목 수정",
      items: [
      "[UI] TravelPlanView — 일정 일차 카드 오른쪽 개수 태그 제거, 일차 제목을 눌러 그 자리에서 수정·저장할 수 있게 한다",
      "[UI] TravelPlanView — 일정 상단 대시보드 카드에서 샘플 목업 배지·여행 준비율·요약 칸을 지우고 여행 제목·전체 여행일정·일차별 코스안내만 남긴다. 여행 목록 카드의 샘플 목업 태그·준비율·안내 문구도 제거",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.18 로 동기화",
      ],
    },
    {
      version: "v1.18.17",
      date: "2026-12-18",
      title: "가계부 · 일정관리 상단 배치를 여행계획과 맞춤",
      items: [
      "[UI] App — 가계부·일정관리 화면 맨 위 배치를 여행계획과 맞춘다: 리치봉봉 줄, 제목 옆 초대 아이콘, 함께 쓰는 사람 아바타는 제목 아래 줄, 부제 없이 정리 (가계부 나가기는 아래 줄 오른쪽 유지)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.17 로 동기화",
      ],
    },
    {
      version: "v1.18.16",
      date: "2026-12-18",
      title: "여행계획 제목 아래 이름 중복 제거",
      items: [
      "[UI] App — 여행계획 제목 아래 함께 쓰는 사람 아바타(승 · 세) 옆에 이름(승현, 세린)이 또 나오던 것을 지우고 아바타만 남긴다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.16 로 동기화",
      ],
    },
    {
      version: "v1.18.15",
      date: "2026-12-18",
      title: "타이틀 · 사이드 패널 아이콘을 선 아이콘 형태로",
      items: [
      "[UI] App · SidePanel · Icons — 맨 위 타이틀(2세 계획 준비 · 여행계획 · 설정)과 메뉴 사이드 패널(일정관리 · 2세 계획 준비 · 여행계획 · 설정)의 이모지를 일비 카테고리와 같은 색 바탕 둥근 칸 + 선 아이콘 형태로 바꾼다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.15 로 동기화",
      ],
    },
    {
      version: "v1.18.14",
      date: "2026-12-18",
      title: "정산 — 경비 지출 내역 요약 추가",
      items: [
      "[UI] TravelPlanView — 정산 화면 일비 지출내역 달력 위에 경비 지출 내역을 추가해 항목(카테고리)별 합계와 경비 전체 합계를 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.14 로 동기화",
      ],
    },
    {
      version: "v1.18.13",
      date: "2026-12-18",
      title: "첫 화면 숫자 글꼴 교체 깜빡임 개선",
      items: [
      "[UI] App — 가계부 첫 진입 때 기본 글꼴로 그려진 숫자가 웹폰트(나눔스퀘어라운드)로 바뀌며 커졌다 작아져 보이던 현상을 막는다. 로딩 화면 뒤에서 글꼴을 먼저 받아 두고(최대 1.5초) 그 뒤에 화면을 연다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.13 로 동기화",
      ],
    },
    {
      version: "v1.18.12",
      date: "2026-12-18",
      title: "경비 · 체크 분류 아이콘을 일비 카테고리 형태로",
      items: [
      "[UI] TravelPlanView — 경비 화면 항공편 · 렌트카 · 현지 교통 · 숙소 분류 머리, 체크 화면 분류(예약 · 티켓 / 환전 · 통신 / 준비물 / 출발 전 마무리 / 쇼핑 리스트) 머리의 이모지를 일비 카테고리와 같은 색 바탕 둥근 칸 + 선 아이콘 형태로 바꾼다",
      "[UI] TravelPlanView — 경비 종류 선택 칩과 체크 분류 선택 칩도 일비 카테고리 칩처럼 아이콘을 붙인다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.12 로 동기화",
      ],
    },
    {
      version: "v1.18.11",
      date: "2026-12-18",
      title: "정산 — 일비 지출내역 달력 · 경비 지출 내역 · 추가 버튼 숨김",
      items: [
      "[UI] TravelPlanView — 정산 달력 제목을 일자별 지출에서 일비 지출내역으로 바꾸고 경비 제외 태그를 없앤다. 날짜를 누르면 아래 내역이 그날 일비 사용 내역으로 바뀌고, 다시 누르면 경비 내역으로 돌아온다",
      "[UI] TravelPlanView — 카테고리별 지출을 빼고, 아래 내역은 기본으로 경비 지출 내역을 보여 준다",
      "[UI] TravelPlanView — 정산 화면에서는 항목을 추가할 수 없게 + 플로팅 버튼을 가린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.11 로 동기화",
      ],
    },
    {
      version: "v1.18.10",
      date: "2026-12-17",
      title: "여행계획 입력 글자 크기 균형 조정",
      items: [
      "[UI] index.css — 경비 · 일비 등 여행계획 추가·수정 팝업의 입력 글자를 iOS 강제 16px 굵은 글자에서 14px 보통 굵기로 낮춰 라벨 · 칩 · 저장 단추와 균형을 맞춘다. 한 줄 2열 일시 칸은 12.5px",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.10 로 동기화",
      ],
    },
    {
      version: "v1.18.9",
      date: "2026-12-17",
      title: "정산 — 하루 평균 제거 · 결제자별 3칸 · 일자별 지출 달력",
      items: [
      "[UI] TravelPlanView — 정산 화면에서 하루 평균을 빼고 총 지출 · 1인당 두 칸으로, 결제자별 지출은 한 줄에 세 칸으로 배치한다",
      "[UI] TravelPlanView — 카테고리별 지출 위에 여행 기간 달력을 보여 준다. 여행 일자만 활성화되고, 각 날짜 아래에 그날 지출 합계가 붙는다. 달력 금액은 경비(항공편·렌트카·현지 교통·숙소)를 제외한 일비 · 정산 직접 입력 내역만 합친다",
      "[UI] TravelPlanView — 렌트카 추가·수정 항목과 카드 배지에서 같은 곳 반납 · 다른 곳 반납 대신 왕복 · 편도로 표기한다 (저장 값은 그대로)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.9 로 동기화",
      ],
    },
    {
      version: "v1.18.8",
      date: "2026-12-17",
      title: "여행계획 — 일정 화면 초대 줄 제거 · 초대 아이콘 제목 옆으로",
      items: [
      "[UI] TravelPlanView · App — 일정 화면 맨 위 함께 보는 사람 줄(아바타 · 초대 단추 · 이름)을 없애고, 사람+ 초대 아이콘만 맨 위 여행계획 제목 바로 옆에 둔다. 가계부를 함께 쓰는 사람(아바타 · 이름)은 여행계획 제목 아래 줄에 배치한다. 아이콘을 누르면 기존 여행 함께 보기 초대 창이 열린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.8 로 동기화",
      ],
    },
    {
      version: "v1.18.7",
      date: "2026-12-17",
      title: "여행계획 — 렌트카 카드 픽업·반납 분리 표시",
      items: [
      "[UI] TravelPlanView — 렌트카 카드의 픽업 · 반납을 한 줄에서 각각 한 블록으로 나눠, 픽업 태그 + 픽업 지점 아래에 날짜·시간, 반납 태그 + 반납 지점 아래에 날짜·시간 순으로 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.7 로 동기화",
      ],
    },
    {
      version: "v1.18.6",
      date: "2026-12-17",
      title: "여행계획 — 항공편 카드 상단 구간 제목 제거",
      items: [
      "[UI] TravelPlanView — 항공편 카드 맨 위에 뜨던 출발·도착 구간 제목을 빼고, 구간은 가는 편 · 오는 편 편별 줄에만 보여 준다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.6 으로 동기화",
      ],
    },
    {
      version: "v1.18.5",
      date: "2026-12-17",
      title: "여행계획 — 항공편 카드 왕복·편도 태그 제거",
      items: [
      "[UI] TravelPlanView — 항공편 카드 제목 옆 왕복 · 편도 태그를 띄우지 않는다(moveKindLabel 에서 항공편 구분 제거). 가는 편 · 오는 편 편 배지와 렌트카 반납 방식 태그는 그대로다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.5 로 동기화",
      ],
    },
    {
      version: "v1.18.4",
      date: "2026-12-17",
      title: "여행계획 — 항공편 편도 가는 편·오는 편 선택",
      items: [
      "[Feat] TravelPlanView — 항공편 추가·수정 팝업에서 편도를 고르면 가는 편 · 오는 편 중 하나를 고르는 편 선택 메뉴가 구분 아래에 뜬다(flightFields 의 onewayDir, 기본값 가는 편). 고른 쪽 이름이 카드 편 배지에 그대로 적히고, 수정 팝업에서도 선택이 유지된다. 선택이 없던 예전 편도 값은 카드 편 이름에서 되살린다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · APP_VERSION 을 v1.18.4 로 동기화",
      ],
    },
    {
      version: "v1.18.3",
      date: "2026-12-17",
      title: "여행계획 — 렌트카 일시·지점 버그 · 시각 입력 · 카드 순서 바꾸기 · 일비 최신순 · 삭제 휴지통 · iOS 확대 방지",
      items: [
      "[Fix] TripDatePicker — 여행계획 일시 칸의 `시각`(HH:MM)을 한 글자도 칠 수 없던 문제를 고쳤다. 저장값(`YYYY-MM-DDTHH:MM`)에서 시각을 되읽어 칸에 보여 주던 구조라 첫 글자를 치는 순간 값이 `…T0` 이 되어 `HH:MM` 으로 되읽히지 않았고, 칸이 곧바로 비어 버렸다. 이제 치는 글자를 `draft` 로 그대로 들고 있다가 네 자리가 차면 저장하고, 칸을 떠날 때(·Enter) `9` → `09:00` · `930` → `09:30` 처럼 채운다",
      "[Fix] TripDatePicker — 날짜를 고를 때 시각 칸에 쳐 둔 값도 함께 저장한다. 시각을 먼저 치고 날짜를 나중에 골라도 값이 남는다(예전에는 날짜가 비어 있으면 시각이 버려졌다)",
      "[Fix] TravelPlanView — 일시 칸 값이 시각 없이(`2025-06-08` · `2025-06-08T0`) 저장돼 있어도 카드에는 날짜만 `06.08(일)` 로 적는다(`formatWhen`). 반쯤 저장된 값이 `2025-06-08T0` 같은 글자로 카드에 새지 않는다",
      "[Fix] TravelPlanView — 렌트카 `픽업 지점` · `반납 지점` 이 일시 글자로 오염되던 문제를 고쳤다. 카드의 `06.08(일) 10:00 · 로마 테르미니역` · `2025-06-08T10:00 · 지점` · 날짜만 있는 값 · 지점만 있는 값을 모두 가려내는 `parseCarStop` 으로 다시 쓰고 `carStopLine` 도 그 결과를 쓴다. 예전에 깨져 저장된 카드(예: `2025-06-08T0 · 로마역`)도 수정 팝업에서 지점이 `로마역` 으로만 열린다",
      "[Fix] TravelPlanView — 렌트카 카드도 입력값(`form`)을 그대로 저장해, 수정 팝업이 카드 글자를 다시 뜯지 않고 넣었던 값을 그대로 채운다(항공편 · 현지 교통 · 숙소와 같게)",
      "[Feat] TravelPlanView · useReorder · index.css — `경비` 화면의 섹션 카드(항공편 · 렌트카 · 현지 교통 · 숙소) 순서를 머리 오른쪽 손잡이(`.tp-drag-grip`)를 꾹 눌러 끌어 바꾸고 `rb_trip_order.sections` 에 저장한다(새로고침해도 유지)",
      "[Feat] TravelPlanView — `체크` 화면의 분류 카드 순서도 같은 손잡이로 바꾸고 `rb_trip_order` 의 `check-groups` 에 저장한다. 안쪽 항목 끌기 · 분류 삭제 롱프레스(600ms)와 겹치지 않게 손잡이에서 시작한 눌림만 끈다(`rowProps(..., { handleOnly: true })`)",
      "[Fix] useReorder — 포인터 캡처를 누르는 순간이 아니라 드래그가 시작될 때(0.4초 뒤) 건다. 누르자마자 걸면 짧게 누를 때 click 이 줄로 가버려 `체크` 항목을 눌러도 완료가 바뀌지 않던 문제가 함께 고쳐졌다",
      "[UI] TravelPlanView · index.css — 현지 교통 카드의 메모를 수단 태그(`택시` · `기차` · `지하철`) 바로 옆에 붙였다(`.tp-transit-memo`). 폭이 모자라면 메모만 다음 줄로 내려간다(390px · 320px 넘침 없음)",
      "[Feat] TravelPlanView — `일비` 내역을 날짜 내림차순(최신이 위)으로 보여 준다. 꾹 눌러 바꾼 순서가 있으면 그 순서를 지키고, 저장된 순서에 없는 새 내역은 자기 날짜 자리에 끼어든다(`orderFoods`)",
      "[UI] TravelPlanView — `체크` 화면 맨 아래 안내 문구와 `정산` 화면 맨 아래 안내 문구(`노션 지출내역 19건을 …`)를 없앴다(경비 · 일비에 이어)",
      "[UI] EditSheet · EventDialog · EntryRow · TravelPlanView · index.css — 삭제 단추를 모두 휴지통 아이콘으로 통일했다. 가계부 내역 수정 시트의 `이 내역 삭제하기`, 일정관리 창의 `이 일정 지우기`, 내역 줄 · 정산 직접 추가 줄의 글자 `삭제` 를 우상단 `.tp-sheet-del` · 줄 오른쪽 `.tx-del-ico` 휴지통으로 바꾸고 `aria-label` · `title` 의 `삭제` 표시는 그대로 두었다",
      "[Style] index.css — iOS Safari 가 입력 칸을 누를 때 화면을 제멋대로 확대하지 않도록, iOS(`@supports (-webkit-touch-callout: none)`)에서만 `input` · `select` · `textarea` 글자를 16px 로 올렸다. 안드로이드 · 데스크톱 화면은 그대로이고, 390px · 320px 에서 여행계획 입력 팝업 · 가계부 내역 시트 · 일정 창 모두 가로 넘침이 없다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · `APP_VERSION` 을 v1.18.3 으로 동기화",
      ],
    },
    {
      version: "v1.18.2",
      date: "2026-12-17",
      title: "여행계획 — 카드 삭제 단추 정리 · 닫기 × · 일비 카테고리 · 초대 위치 · 숙소 IN/OUT · 정산 금액",
      items: [
      "[UI] TravelPlanView — `경비` 탭 카드(항공편 · 렌트카 · 현지 교통 · 숙소) 겉면의 `×` 삭제 단추를 모두 없앴다. `TripMoveItem` · `TripStayItem` 의 `onDelete` 프롭과 `.tp-card-del` 단추를 그리던 자리, 직접 추가 카드에만 붙던 `.tp-stay-extra` 클래스를 걷어내고, 삭제는 카드를 눌러 여는 수정 팝업 오른쪽 위 휴지통 하나로 통일했다(샘플은 숨기기, 직접 추가는 삭제)",
      "[UI] TravelPlanView · index.css — 수정 팝업(경비 · 일정 · 일비)과 `여행 함께 보기` 팝업의 글자 `닫기` 단추를 `×` 아이콘 단추(`.tp-sheet-x`, `aria-label=\"닫기\"`)로 바꿨다. 오른쪽 위 휴지통(`.tp-sheet-del`)과 같은 32px 크기 · 같은 테두리 · 6px 간격으로 나란히 놓여 높이와 중심이 맞고, 휴지통이 없는 팝업에서는 × 하나만 같은 자리에 놓인다",
      "[UI] EditSheet · AddSheet · index.css — 가계부 내역 추가·수정 시트의 `닫기` 글자를 없애고 `×` 아이콘만 남겼다(`.sheet-close.is-icon` — 40px 원형, `aria-label=\"닫기\"`). 앱 안 수정 팝업의 닫기 모양을 한 가지로 맞췄다",
      "[UI] TravelPlanView — `일비` 카드 겉면의 `삭제` 단추(`.tx-del`)를 없앴다. 일비도 카드를 눌러 연 수정 팝업 오른쪽 위 휴지통에서 지운다",
      "[UI] TravelPlanView — 화면에 보이던 `경비 연동` 태그를 없앴다. `일비` 내역 머리의 `.view-badge` 와 `정산` 내역 줄의 `일비 연동` · `경비 연동` 배지(`.tp-link-badge`)를 함께 걷어냈다(연동된 줄은 오른쪽 `연동` 표시로 그대로 구분된다)",
      "[UI] TravelPlanView · index.css — `초대` 단추를 줄 오른쪽 끝(`.head-actions`)에서 여행계획 화면 맨 위 참여자 아바타(`승` · `세`) 바로 옆으로 옮겼다. `.tp-mate-invite` 26px 원형을 아바타(24px)와 같은 중심선에 6px 간격으로 두고, 그 오른쪽에 참여자 이름이 이어진다",
      "[Feat] TravelPlanView — `일비` 추가·수정 팝업에 카테고리 칩을 넣었다. 가계부 분류 이름을 그대로 쓰는 `FOOD_CATEGORIES`(식비 · 카페·간식 · 생활·마트 · 교통·차량 · 쇼핑·미용 · 투어·입장권 · 기타)를 `AddField.chips` 로 그리고, 칩마다 `정산` 탭과 같은 `CategoryIcon` 아이콘을 붙였다(`.tp-form-chip.has-ico` · `.tp-chip-ico`). 기본값은 `식비`",
      "[UI] TravelPlanView — 일비 팝업의 `식당 · 항목` 칸 라벨을 `내역명` 으로 바꿨다(카페·교통·쇼핑도 적을 수 있게). 목록이 비었을 때의 안내도 `아래 + 로 쓴 내역과 금액을 적으면 정산 탭에도 함께 잡혀요.` 로 다듬었다",
      "[Feat] TravelPlanView — 일비에 고른 카테고리가 저장되고(`TripExtraFood.category`) 목록 카드의 아이콘 · 색 · 카테고리 알약(`.tp-food-cat`)에 그대로 나오며, `정산` 탭 연동 줄도 그 분류로 잡힌다(예: `카페·간식`). 카테고리가 없는 예전에 적은 일비는 `식비` 로 보이고 고칠 때 칩이 `식비` 에 맞춰 열린다",
      "[UI] TravelPlanView · index.css — 숙소 카드의 `체크인` · `체크아웃` 표기를 `IN` · `OUT` 으로 바꾸고 숙소 날짜 바로 옆에 나란히 두었다. 둘째 줄이 `06.05(목) ~ 06.08(일)  IN 14:00  OUT 11:00` 한 줄(`.tp-stay-when` · `.tp-stay-dates` · `.tp-stay-inout`)이고, 폭이 모자라면 시각 묶음이 통째로 다음 줄로 내려간다(390px · 320px 가로 넘침 없음). 입력 팝업의 라벨(`체크인 시간` · `체크아웃 시간`)은 그대로",
      "[UI] TravelPlanView — `정산` 내역 금액의 앞 `-` 기호를 없애고 `경비` · `일비` 화면처럼 금액만 적는다. 지출 표시는 총 지출 · 결제자별 · 카테고리 막대가 그대로 보여 준다",
      "[UI] TravelPlanView — `정산` 내역 머리 오른쪽의 `여행 경비` 배지(`.view-badge`)를 없앴다. 제목(`내역 N건`)만 남는다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · `APP_VERSION` 을 v1.18.2 로 동기화",
      ],
    },
    {
      version: "v1.18.1",
      date: "2026-12-17",
      title: "여행계획 — 예약 플랫폼 항목·태그 제거 · 달력 크기 · 카드 가독성 · 체크 화면 정리",
      items: [
      "[UI] TravelPlanView — 예약 플랫폼 입력 칸을 항공편 · 렌트카 · 현지 교통 · 숙소의 추가·수정 팝업에서 모두 없앴다(`ADD_FIELDS.transit`·`ADD_FIELDS.stay`·`flightFields()`·`carFields()`·`buildTransportCard()`·`buildStay()`·`transportFormValues()`·`stayFormValues()` 에서 `platform` 제거)",
      "[UI] TravelPlanView · index.css — 카드에 붙던 예약 플랫폼 태그를 없앴다. 숙소·교통 카드의 `.tp-card-foot` · `.tp-platform-tag` 를 그리고 CSS 규칙까지 지웠고, 현지 교통의 수단 태그(`택시` · `기차` · `지하철`, `.tp-transit-tag`)는 그대로 둔다. 예전에 적어 둔 `platform` 값은 저장된 항목에 남아 있어도 화면에는 나오지 않는다",
      "[Fix] TripDatePicker · index.css — 항공편 · 렌트카 · 숙소의 2열 입력 칸 안에서 달력이 그 칸 너비에 갇혀 작게 나오던 문제를 고쳤다. `.tp-cal` 을 시트 위에 뜨는 가운데 창(`position: fixed` · 딤 배경 `.tp-cal-backdrop`)으로 바꿔 폼 너비만큼 넓게 뜨고(390px 화면에서 354px, 320px 에서 288px, 날짜 칸 43.7px), 창 머리에 어느 칸의 달력인지(`출발 일시` · `숙박 시작일`) 적는다. 날짜를 고르거나 `닫기` · 바깥 누르기 · Esc 로 닫히고 수정 팝업은 그대로 남는다(기간 밖 날짜는 예전처럼 흐리게 · 눌리지 않음)",
      "[UI] index.css — `경비` · `일비` 항목 카드의 글자 크기와 줄 간격 · 위아래 여백을 조금씩 올려 읽기 편하게 했다. 카드 한 줄 위아래 11px → 13px, 숙소명 · 카드 제목 13px → 14px, 금액 12.5px → 13.5px, 날짜 · 일정 줄 11.5px → 12.5px(줄 간격 1.45 → 1.55), 메모 · 주소 10.5px → 11.5px, 항공편 편 블록 사이 7px → 9px, 일비 내역은 이름 줄 12.5px → 13.5px · 금액 15.5px(`.tp-food-rows`). 320px · 390px 폭에서 가로 넘침 없음",
      "[UI] TravelPlanView — `경비` 화면 맨 아래에 있던 안내 문구(`이동 정보는 「항공편 · 교통편」 기록을 옮긴 샘플이에요…`)를 없앴다. `일비` 화면 아래 안내를 지운 것과 같다",
      "[UI] TravelPlanView — `체크` 화면 맨 위의 `여행 준비` 카드(완료율 막대 · `항목을 누르면 완료 상태가 바뀌고…` 안내)를 없앴다. 준비율은 여행 상세 위 카드의 `여행 준비율` 에 그대로 남는다",
      "[UI] TravelPlanView — `체크` 화면에서 항목을 모두 지운 분류는 분류째 사라진다. 기본 제공 분류(`예약 · 티켓` 등) · 직접 만든 분류 · `쇼핑 리스트` 카드까지 `rows.length === 0` 이면 그리지 않고, 새로고침해도 빈 분류가 남지 않는다",
      "[UI] TravelPlanView — `지운 체크 항목 N개 되살리기` 단추를 없앴다. 지운 항목은 그대로 지워진 채로 남고(`rb_trip_check_hide` · `rb_trip_shop_hide` 에 기록되어 다시 뜨지 않는다) 되살리는 길은 없다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · `APP_VERSION` 을 v1.18.1 로 동기화",
      ],
    },
    {
      version: "v1.18.0",
      date: "2026-12-17",
      title: "여행계획 18건 — 카드 다듬기 · 메모 500자 · 커스텀 달력 · 꾹 눌러 순서 바꾸기 · 다크 시인성",
      items: [
      "[UI] TravelPlanView · index.css — 여행계획 `경비` 탭 카드의 예약 플랫폼 태그(`.tp-platform-tag`)를 카드 머리 오른쪽(금액 옆)에서 카드 오른쪽 아래(`.tp-card-foot`)로 옮겼다. 항공편 · 렌트카 · 현지 교통 · 숙소 네 카드 모두 같은 자리(오른쪽 정렬, 위 6px)에 작은 알약으로 붙고, 머리에는 금액만 남는다",
      "[Feat] TravelPlanView · EntryForm · lib/entries — 메모를 여러 줄로 적는다. 여행계획 추가·수정 팝업의 메모 칸(`memo` · `outMemo` · `inMemo`)과 가계부 내역 폼(`EntryForm`)이 `<textarea rows=3>`(`.tp-textarea` · `.memo-input`)이 되어 Enter 로 줄바꿈이 들어가고, `maxLength=500` · 칸 아래 `N/500` 글자수(`.tp-charcount` · `.memo-count`)가 붙는다. 저장은 `cleanMemo()` 가 줄바꿈은 살리고 줄 끝 공백만 지운 뒤 500자까지 — 예전처럼 공백을 한 칸으로 접어 여러 줄을 뭉개지 않는다(가계부 80자 제한 → 500자)",
      "[UI] TravelPlanView · App — 항목을 수정하면 토스트는 `수정 완료` 한 줄만 띄운다. 여행계획 경비(항공편·렌트카·현지 교통·숙소) · 일비 · 일정 수정(`saveAdd` · `saveEdit`)과 가계부 내역 수정(`handleSave` 의 `base` 분기) · 일정관리 수정(`EventDialog` 저장)이 모두 같은 문구를 쓰고, 예전의 `「…」을(를) 수정했어요 ✏️` · `일정을 고쳤어요.` 는 없앴다",
      "[UI] TravelPlanView — 숙소 일자를 `06.05(목) ~ 06.08(일)` 형식으로 적는다. 새로 넣는 숙소는 `stayRange()` 가 시작일 + 숙박일로 요일까지 계산해 저장하고, 샘플·예전에 저장된 `06.05~06.08` 값은 `stayDatesText()` 가 같은 모양으로 바꿔 그린다",
      "[UI] TravelPlanView — 숙소 목록 아래 `숙소 N곳 합계 …` 안내 줄을 없앴다(금액은 카드마다 그대로 보인다)",
      "[UI] TravelPlanView — 렌트카 카드의 픽업 · 반납 지점을 한 줄에 함께 적는다. `픽업 로마 테르미니역 6/8(일) 10:00 → 반납 베네치아 마르코폴로 공항 6/17(화) 10:00` 처럼 두 지점을 화살표(`.tp-move-arrow`)로 잇고, 주소 메모는 그 아래 작은 한 줄로 모은다",
      "[UI] TravelPlanView — 일비 화면 맨 아래 `합계 … · 정산 탭에 「일비 연동」으로 …` 안내 줄을 없앴다",
      "[UI] TravelPlanView — 일비 금액을 `-8,500원` 이 아니라 `8,500원` 으로, 경비 화면 금액과 같은 모양으로 보여 준다(정산 탭의 연동 줄은 가계부 내역과 같은 `-` 표기를 그대로 둔다)",
      "[Feat] TravelPlanView · TripDatePicker — 날짜를 고를 때 여행 기간(2025-06-05 ~ 2025-06-17, 항공 도착은 다음 날까지) 밖 날짜는 달력에서 흐리게 보이고 눌리지 않는다(`is-off` · `disabled`). 저장할 때도 날짜 부분만 비교해 기간 밖 값은 `여행 기간 내 날짜만 입력할 수 있어요` 로 막는다(`saveAdd` 의 `outOfRange`)",
      "[Feat] TripDatePicker (새 컴포넌트) — 브라우저/iOS 기본 `input type=date` · `datetime-local` 데이트픽커를 걷어내고, 가계부 달력(`DatePicker` 의 `.cal` · `.cal-day`)과 같은 모양의 달력을 팝업 안에서 펼쳐 고른다. 여행계획의 숙박 시작일 · 일비 날짜 · 정산 날짜 · 항공편 출발/도착 일시 · 렌트카 픽업/반납 일시가 모두 이 칸을 쓰고, 일시 칸은 달력 아래 `시각`(HH:MM) 칸을 함께 두어 `YYYY-MM-DDTHH:MM` 으로 저장한다. 달력 아래 `여행 기간 06.05(목) ~ 06.17(화)` 안내와 `닫기` 가 붙는다",
      "[UI] TravelPlanView — 여행 상세에 들어가면 `일정` 탭이 `전체`(1일차~13일차 이어 보기)로 열린다. 탭 기본값과 `openTrip()` 의 일차를 0(전체)으로 바꿨다",
      "[Feat] TravelPlanView · index.css — 현지 교통 카드를 숙소 카드와 같은 모양으로 바꿨다. 노선 입력을 없애고 수단을 `택시` · `기차` · `지하철` 태그 칩으로 고르며(`ADD_FIELDS.transit` · `TRANSIT_MODES`), 카드는 왼쪽에 수단 태그(`.tp-transit-tag` — 택시 노랑 · 기차 파랑 · 지하철 초록, 다크 모드 색 따로), 오른쪽에 금액, 아래에 메모, 오른쪽 아래에 예약 플랫폼 태그로 그린다(`buildTransportCard` · `transportFormValues`). 예전에 저장한 현지 교통 항목(노선 줄)은 다음 수정 때 새 모양으로 바뀐다",
      "[Feat] TravelPlanView — 체크 탭에서 내가 만든 분류(`+ 새 분류`)는 분류 머리를 길게 누르면(0.6초) `분류 삭제` 확인 창이 열려 그 분류와 안의 항목을 함께 지운다(`startGroupPress` · `confirmGroupDelete` · `ConfirmDialog`). 기본 제공 분류(예약·티켓 · 환전·통신 · 준비물 · 출발 전 마무리 · 쇼핑)는 길게 눌러도 아무 일도 없고 지울 수 없다",
      "[UI] TravelPlanView · index.css — `경비` · `일비` · `일정` 항목을 눌러 연 수정 팝업의 오른쪽 위에 휴지통 단추(`.tp-sheet-del` — `닫기` 옆)를 두고, 아래에 있던 `이 항목 삭제하기`/`이 샘플 항목 숨기기` 줄을 없앴다(`deleteFromAdd` · `deleteEdit`)",
      "[Feat] TravelPlanView — `체크` 메뉴의 모든 항목(기본 제공 · 직접 추가 · 쇼핑 항목) 오른쪽 끝에 휴지통 단추(`.tp-check-del`, 아이콘 `IconTrash`)를 붙였다. 누르면 그 항목이 목록과 준비율에서 빠지고, 기본 제공 항목은 키만 숨겨 아래 `지운 체크 항목 N개 되살리기` 로 되돌린다(`hideCheckItem` · `hideShopItem` · `rb_trip_check_hide` · `rb_trip_shop_hide`)",
      "[Feat] TravelPlanView · useReorder (새 훅) · index.css — `경비`(항공편 · 렌트카 · 현지 교통 · 숙소) · `일비` · `체크` 목록의 항목을 꾹 눌러(0.4초) 끌어 순서를 바꾼다. Pointer 이벤트라 터치·마우스 모두 되고, 누른 채 8px 넘게 움직이면 롱프레스가 취소되어 스크롤과 겹치지 않으며, 드래그가 시작되면 `body.is-dnd` 로 화면 스크롤을 잠그고 `touchmove` 를 막는다. 끌리는 줄은 `.is-dragging`(떠오른 그림자), 놓을 자리는 `.is-over`(주황 윗선)로 보여 주고, 놓으면 새 순서를 `rb_trip_order`(목록별 키 배열 — `flight` · `car` · `transit` · `stay` · `food` · `check-<분류>` · `check-shop`)에 저장해 다시 열어도 그대로다(여행계획은 지금까지처럼 기기 저장 — Supabase 테이블이 없는 화면이다). 카드의 ✕·휴지통처럼 끌면 안 되는 단추는 `data-no-drag` 로 롱프레스를 막고, 분류 머리의 길게 눌러 삭제(13번)와 대상이 겹치지 않는다",
      "[Style] index.css — 다크 모드에서 흐린 회색 글자가 배경에 묻히지 않게 밝혔다. `html[data-theme='dark']` 의 `--ink-3` `#7d8792` → `#aab3bf`, `--ink-2` `#b9c0c9` → `#c9d1da` 로 올려 보조 문구(날짜 · 메모 · 라벨 · 안내)의 대비를 카드(`#1f2027`) 기준 4.4:1 → 7.6:1 로 높였다. 가계부·일정관리·여행계획·2세 계획이 같은 값을 쓰므로 화면 전체에 함께 적용된다",
      "[UI] TravelPlanView — `경비` 탭 현지 교통 카드 겉면의 `✕` 삭제 단추를 없앴다. 숙소 카드처럼 깔끔하게 두고, 지우는 일은 항목을 눌러 연 수정 팝업 오른쪽 위 휴지통(14번)에서 한다(다른 카드는 그대로)",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · `APP_VERSION` 을 v1.18.0 으로 동기화",
      ],
    },
    {
      version: "v1.17.6",
      date: "2026-12-17",
      title: "여행계획 — 항공편 카드 항공사 이름을 구간 옆으로",
      items: [
      "[UI] TravelPlanView · index.css — 여행계획 `경비` 탭 항공편 카드의 편별 블록(`.tp-leg`)에서 항공사 이름이 오른쪽 끝(금액 쪽)이 아니라 구간(`ICN → FCO`) 바로 옆에 5px 간격으로 나란히 붙는다. 이름 줄 `.tp-leg-name` 안에서 `가는 편` 배지 · 구간(`.tp-leg-route`) · 항공사(`.tp-leg-carrier`)를 flex-wrap 으로 배치해 폭이 모자라면 항공사만 다음 줄로 내려가고, 구간이 아주 길면 말줄이기(ellipsis)로 카드 밖으로 넘치지 않는다. 320 · 360 · 390 · 414 · 430px 라이트·다크에서 가로 넘침 0, 금액·`(가는편 요금 포함)` 자리는 그대로",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · `APP_VERSION` 을 v1.17.6 으로 동기화",
      ],
    },
    {
      version: "v1.17.5",
      date: "2026-12-17",
      title: "여행계획 — 상단 5칸 탭 선택 채움 · 경계선 정렬",
      items: [
      "[Style] index.css — 여행계획 상단 5칸 탭(`.tp-stepper`)에서 고른 칸의 살구색 채움이 칸 경계·모서리와 살짝 어긋나던 것을 맞췄다. 칸 사이 `gap: 2px` 를 없애 다섯 칸이 안여백을 정확히 5등분하고, 경계선을 칸 테두리(`border-left`, 칸 너비에서 1px 을 깎아 버튼을 1px씩 밀던) 대신 `.tp-step-unit + .tp-step-unit::before` 의 1px · 높이 16px 세로 틱으로 그려 모든 칸의 버튼 폭·위치가 같다(390px 기준 70.4px · 버튼과 칸 좌표 차이 0). 선택된 칸(`.is-now`)과 그 오른쪽 칸에는 틱을 그리지 않아 선이 채움의 둥근 모서리를 가로지르지 않고, 채움 반경 10px 은 카드 반경 14px − 안여백 4px 과 같아 첫·끝 칸을 골라도 카드 곡률에 딱 맞는다. 라이트·다크 공통(`.tp` 변수만 달라짐), 320~430px 에서 가로 넘침 없음",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · `APP_VERSION` 을 v1.17.5 로 동기화",
      ],
    },
    {
      version: "v1.17.4",
      date: "2026-12-17",
      title: "여행계획 — 입력 칸 왼쪽 정렬 · 경비 카드 머리 통일 · 일시 2열 · 금액 자동 콤마",
      items: [
      "[UI] index.css · TravelPlanView — 여행계획 추가·수정 팝업(`.tp-sheet`)의 입력 칸이 모두 왼쪽에서 시작한다. `.tp-input` · `.tp-input.tp-datetime` 에 `text-align: left` 를 넣고 `.tp-sheet .tp-field input` · `select` · `textarea` 에도 같은 값을 주며, iOS Safari/WebKit 이 `date` · `datetime-local` 내부 값을 가운데로 붙이던 기본 동작은 `.tp-input::-webkit-date-and-time-value`(`text-align: left`)와 `::-webkit-datetime-edit`(`text-align: left; justify-content: flex-start`)로 막았다. 다른 화면(D-day · 2세 계획)의 날짜 칸은 건드리지 않도록 `.tp-sheet` 안으로만 한정했다",
      "[UI] TravelPlanView — `경비` 카드 머리를 한 가지 모양으로 통일했다. 항공편 · 렌트카 카드 제목 앞 이모지(`✈️` · `🚘`)를 없애고, `moveKindLabel()` 이 만드는 `왕복` · `편도` · `같은 곳 반납` · `다른 곳 반납` 배지를 제목보다 앞(맨 왼쪽)에 둔다. 숙소 카드(`TripStayItem`)는 `N박`(`stay.nights`)을 맨 왼쪽 배지로 두고 숙소 이름 · 오른쪽 예약 플랫폼 태그 · 금액 순서로 맞췄다",
      "[Feat] TravelPlanView — 항공편 카드가 편마다 자기 구간을 보여 준다. 편 이름 줄을 `가는 편 ICN → FCO` · `오는 편 VCE → ICN` 으로 바꾸고 항공사는 오른쪽 작은 글씨(`.tp-leg-note`)로 옮겼으며, `legWhenText()` 는 `06.05(목) 12:20 → 06.05(목) 18:30` 처럼 시각만 남겼다. 오는 편 구간이 비어 있으면 `reverseRoute()` 가 가는 편 구간을 뒤집어 채운다(`buildTransportCard()` · `transportFormValues()` 도 같은 규칙)",
      "[UI] TravelPlanView — 렌트카 카드 본문을 항공편과 같은 형식으로 정리했다. 머리는 `다른 곳 반납` 배지 + `업체 · 차종` 제목 + 오른쪽 예약 플랫폼 태그 · 금액이고, 본문은 `픽업 로마 테르미니역 · 6/8(일) 10:00` · `반납 베네치아 마르코폴로 공항 · 6/17(화) 10:00` 두 줄 뒤에 요금·준비물·메모를 한 줄로 붙인다(`carStopParts()` · `carStopLine()` — `6/8(일) 10:00 · 지점` 과 `06.08(일) 10:00 · 지점` 둘 다 지점 → 일시 순으로 읽는다)",
      "[Feat] TravelPlanView — 숙소 추가·수정 팝업에 `예약 플랫폼` 칸을 넣고(`ADD_FIELDS.stay` · `buildStay()` · `stayFormValues()`), 숙소 카드 오른쪽에 `.tp-platform-tag` 로 보여 준다. 항공편 · 렌트카 · 현지 교통 · 숙소 네 카드 모두 같은 `.tp-move-side` 안 같은 자리 · 같은 크기로 태그가 붙는다. 숙소 본문은 `숙박 일정` → `체크인/체크아웃` → `주소` → `메모` 순서다",
      "[UI] TravelPlanView — 항공편 `출발 일시` · `도착 일시`(왕복 가는 편·오는 편, 편도)와 렌트카 `픽업 일시` · `반납 일시`를 한 줄 2열로 나란히 놓았다(`AddField.row` = `legTime` · `carStop` → `.tp-field-row`). 390px 에서 값이 잘리지 않도록 `.tp-field-row .tp-input.tp-datetime` 은 글자 11.5px · 안여백 `0 8px` · 달력 아이콘 14px 로 줄였다",
      "[Feat] TravelPlanView — 여행계획의 모든 금액 칸(항공편·렌트카·현지 교통·숙소·일비·정산)이 입력하는 동안 바로 천 단위 콤마를 찍는다(`AddField.money` · `moneyInput()`). 수정 팝업을 열 때도 `1,240,000` 처럼 콤마가 붙은 상태로 보이고, 저장은 `numberFrom()` 이 콤마를 걷어 낸 숫자로 한다",
      "[UI] 피클 미니앱 — 같은 변화를 `tripMoveItemHTML()` · `tripStayItemHTML()` · `tripMoveKind()` · `tripCarStopParts()` · `tripReverseRoute()` · `tripLegWhen()` · `tripBuildStay()` · `tripStayFormValues()` · `tripFormatAmount()` 로 맞췄다. 카드 머리의 배지 위치 · 이모지 제거 · 편별 구간 · 렌트카 픽업/반납 줄 · 숙소 `N박` 배지와 예약 플랫폼 태그 · 숙소 본문 순서 · 일시 2열(`.trip-field-row` 글자 10px · 달력 아이콘 숨김) · 금액 콤마가 웹과 같다",
      "[Style] 피클 미니앱 CSS — `.trip-input` · `.trip-input.trip-datetime` 왼쪽 정렬, `.trip-dialog .dr-input` 포함 왼쪽 정렬, `.trip-dialog` 안으로 한정한 `::-webkit-date-and-time-value` · `::-webkit-datetime-edit` 규칙, 2열 일시 칸 글자 10px · 안여백 6px · 달력 아이콘 숨김, `.tp-stay-time` 한 줄 정렬",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · `APP_VERSION` 을 v1.17.4 로 동기화",
      ],
    },
    {
      version: "v1.17.3",
      date: "2026-12-17",
      title: "여행계획 — 항공 도착 일시 +1일 · 입력 칸 높이 통일 · 빈 경비 영역 숨김 · 경비·일비 항목 수정 팝업",
      items: [
      "[Feat] TravelPlanView — 항공편 추가 팝업(`flightFields()` · `flightLegFields()`)의 도착 일시(`outArriveAt` · `inArriveAt`) 상한을 여행 종료 다음 날 23:59(`TRIP_ARRIVE_DATETIME_MAX` = `2025-06-18T23:59`)까지 늘렸다. `TRIP_ITALY.end` 에 `addIsoDays()` 로 하루를 더해 계산하고, 출발 일시(`outDepartAt` · `inDepartAt`)·렌트카(`pickupAt` · `returnAt`)·일비 `날짜`·숙소 `숙박 시작일` 은 기존 여행 기간(`2025-06-05` ~ `2025-06-17`, `TRIP_DATETIME_MIN/MAX`) 그대로다. 귀국편이 다음 날 아침에 도착해도(예 `2025-06-18T08:30`) 저장되고 `2025-06-19T00:00` 부터는 빨간 테두리와 `여행 기간 내 날짜만 입력할 수 있어요` 로 막힌다",
      "[Fix] TravelPlanView — 편도 항공편(`flightFields()`)의 `outDepartAt` · `outArriveAt` 칸에 빠져 있던 `min`/`max` 를 채워 왕복과 같은 기간 검증을 받게 했다(출발 `2025-06-17T23:59` 까지 · 도착 `2025-06-18T23:59` 까지)",
      "[Style] index.css — 여행계획 팝업의 입력 칸 높이를 통일했다. `.tp-input` 에 `height: 38px; min-height: 38px; padding: 0 12px; box-sizing: border-box; line-height: normal` 을 주고 `.tp-input.tp-datetime`(`datetime-local` · `date`)도 같은 38px · `-webkit-appearance: none; appearance: none` 으로 맞춰, iOS WebKit에서 높이가 다르게 나오던 출발·도착 일시 칸이 다른 텍스트 칸과 같은 높이가 된다",
      "[UI] TravelPlanView — `경비` 탭에서 항목이 1건 이상 있는 영역만 보여 준다. 항목이 없는 영역(`현지 교통` 등)은 `section.tp-card` 자체를 렌더링하지 않고, 네 영역(항공편 · 렌트카 · 현지 교통 · 숙소)이 모두 비었을 때만 빈 상태 안내를 한 번 보여 준다",
      "[Feat] TravelPlanView — `경비` 탭의 항목 카드(`TripMoveItem` · `TripStayItem`)와 `일비` 탭의 `.tx` 줄을 누르면 기존 추가 팝업(`addForm`)이 수정 모드로 열린다(`openEditAdd()` · `openEditTransport()` · `openEditStay()` · `openEditFood()`). 제목은 `항공편 수정`·`숙소 수정`·`일비 수정` 등이고 종류 칩은 숨기며, 지금 값이 모든 칸에 채워진다. 카드에 저장한 `form` 값(`buildTransportCard()` · `buildStay()` · `buildFood()`)을 쓰고, 샘플·예전 추가분은 `transportFormValues()` · `stayFormValues()` · `foodFormValues()` 가 카드에서 거꾸로 만든다(`toDatetimeInput()` · `toDateInput()` · `parseCarStop()` · `parseStayDates()`)",
      "[Feat] TravelPlanView — 수정 팝업에서 `수정하기` 로 저장하면 제자리에서 항목이 바뀐다. 직접 추가 항목은 `extraTransport` · `extraStays` · `extraFoods` 의 같은 `id` 를 갈아끼우고, 정산 탭의 연동 내역(`linkedCosts`: 금액·제목·날짜·메모)이 같은 값으로 바로 따라온다. 샘플 항공편·렌트카·숙소는 고친 값을 `rb_trip_transport_edit` · `rb_trip_stay_edit` 에 덮어써 보여 준다",
      "[Feat] TravelPlanView — 수정 팝업 안 `.tp-form-del` 단추로 바로 지우거나 숨긴다. 직접 추가 항목은 `이 항목 삭제하기`(정산 연동 내역도 함께 사라짐), 샘플 항목은 `이 샘플 항목 숨기기`(`rb_trip_transport_hide` · `rb_trip_stay_hide`)이고, 경비 탭 아래 `숨긴 샘플 항목 N개 되살리기`(`.tp-tl-restore`)로 되돌린다. 누를 수 있는 줄은 `.tp-edit-tap` 으로 표시한다",
      "[UI] 피클 미니앱 — 같은 변화를 `tripAddDays()` · `TRIP_DATETIME_ARRIVE_MAX` · `tripFlightLegFields()` · `tripFlightFields()`, `.trip-input` · `.trip-input.trip-datetime` 높이(42px), `renderTrip()` 경비 탭 빈 영역 제외, 카드의 `data-trip-act=\"editcard\"` + 수정 팝업(`openTripEditItem()` · `tripBuildTransport()` · `tripBuildStay()` · `tripBuildFood()` · `tripTransportFormValues()` · `tripStayFormValues()` · `tripFoodFormValues()` · `tripDeleteFromAdd()` · `#tripAddDelete`)으로 맞췄다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · `APP_VERSION` 을 v1.17.3 으로 동기화",
      ],
    },
    {
      version: "v1.17.2",
      date: "2026-12-17",
      title: "여행계획 개편 — 5칸 탭(일정·경비·일비·체크·정산) · 초대 줄 · 편별 3줄 · 예약 플랫폼 · 필수 표시/날짜 제한",
      items: [
      "[UI] TravelPlanView — 여행 상세 탭을 5칸(`일정` · `경비` · `일비` · `체크` · `정산`)으로 재구성했다. `교통` · `예약` 두 탭을 `경비`(항공편 · 렌트카 · 현지 교통 · 숙소) 하나로 합치고, 기존 `경비` 탭은 `정산` 으로 이름을 바꿨다(`TripTabKey` · `TABS`, 스텝퍼 `.tp-stepper` 5열)",
      "[UI] TravelPlanView — 탭마다 붙던 숫자 배지(`.tp-step-num`, 1~6)를 없애고 라벨만 남겼다. 칸 사이는 `.tp-step-unit + .tp-step-unit` 의 `border-left: 1px solid var(--line)` 세로 경계선으로 나눈다(라이트·다크 공통, 390px 한 줄)",
      "[UI] TravelPlanView — `식비` 를 `일비` 로 부른다. 탭 이름 · `일비 추가` 팝업 · `일비 내역` · 합계 문구 · `일비 연동` 배지 · 「일비 탭에서 삭제해 주세요」 안내까지 화면의 말을 모두 바꿨다. 가계부 분류 키(`식비`)는 그대로 두고 `categoryMeta` 별칭(`일비 → 식비`)과 아이콘만 이어 붙여 색·아이콘은 같다",
      "[UI] TravelPlanView — 여행 상세(`일정` 탭) 맨 위의 함께 보는 사람 줄을 가계부 머리와 같은 마크업·스타일로 바꿨다. `.sub-row.is-bare.tp-mate-row` 안에 `.who.who-btn`(아바타 2개 `.av` + 이름 `.tp-mate-names`)과 `.head-actions > .head-icon`(사람+ 아이콘 초대 단추)를 두고, 누르면 초대 팝업이 열린다. 예전 `👥 함께 · N명 · + 초대`(`.tp-mates`)는 없앴다",
      "[Feat] TravelPlanView — 항공편 추가 팝업(`flightFields()`)에서 편별 `금액` 칸을 없애고 맨 아래 `금액` 한 칸(왕복은 두 편을 합친 총액)만 받는다. 카드 오른쪽 가격과 `정산` 탭 자동 연동(`linkedCosts`)은 그 금액을 그대로 쓴다",
      "[Feat] TravelPlanView — 항공편 가는 편·오는 편의 출발/도착과 렌트카 픽업/반납을 `날짜` + `시간` 두 칸 대신 `<input type=\"datetime-local\">` 한 칸(`AddField.datetime` → `.tp-input.tp-datetime`)으로 받는다. 카드에는 `formatWhen()` 이 `2025-06-05T12:20` 을 `06.05(목) 12:20` 으로 바꿔 쓰고, 390px 에서 넘치지 않게 `min-width: 0; max-width: 100%`",
      "[UI] TravelPlanView — 여행계획의 모든 입력 팝업(일정 추가·수정, 경비, 일비, 체크, 정산, 초대)에서 `placeholder` 힌트를 모두 없앴다. `AddField.placeholder` 자체를 지우고 빈 입력 칸만 남긴다",
      "[Feat] TravelPlanView — `경비` 탭 추가 팝업(`ADD_KINDS.budget`)의 네 종류 칩(항공편 · 렌트카 · 현지 교통 · 숙소)에 `예약 플랫폼` 칸을 더하고, 카드 제일 오른쪽에 작은 태그(`.tp-platform-tag`)로 보여 준다(`TripMoveCard.platform`)",
      "[UI] TravelPlanView — `경비` 탭을 `✈️ 항공편` · `🚘 렌트카` · `🚆 현지 교통` · `🏨 숙소` 네 영역(`TRANSPORT_SECTIONS` · `transportKindOf()`)으로 나눠 보여 준다. `교통 내역 · N개` 머리말은 없애고, 항목이 없는 영역에는 `아직 등록한 … 없어요.` 안내를 둔다",
      "[UI] TravelPlanView — 항공편 카드를 편별 3줄 블록(`TripMoveItem` 의 `.tp-leg`)으로 그린다. ① 왼쪽 `가는 편 · 아시아나항공` / 오른쪽 금액 ② `ICN 06.05(목) 12:20 → FCO 06.05(목) 18:30`(`routeEnds()`) ③ 메모. 왕복의 오는 편 오른쪽은 `(가는편 요금 포함)`(`.tp-leg-note`), 편도는 `편도 · 항공사` 한 블록 + 금액·플랫폼 태그",
      "[Feat] TravelPlanView — 숙소 추가 팝업(`ADD_FIELDS.stay`)을 `숙소명` · `숙박 시작일`(`<input type=\"date\">`) + `숙박일`(숫자) 2열 · `체크인 시간` + `체크아웃 시간`(숫자 네 자리 `00:00`, 선택) 2열 · `금액` · `주소` · `메모` 로 바꿨다. `buildStay()` 는 `stayRange()` 로 `06.05~06.08` 을 만든다",
      "[UI] TravelPlanView — 숙소 카드를 4줄 템플릿(`TripStayItem`)으로 통일했다. ① `06.05~06.08 (3박) 숙소명` / 오른쪽 금액 ② `체크인: 14:00` `체크아웃: 11:00`(`.tp-stay-time`) ③ 메모 ④ 주소(`.tp-stay-addr`). 샘플 숙소 5곳도 같은 구조로(`TripStay` 에 `checkIn` · `checkOut` · `memo`)",
      "[UI] TravelPlanView — `일비` 탭의 `🍽️ 맛집·카페` 샘플 카드(7곳)를 없애고 일비 내역 목록 · 합계 · 직접 추가/삭제 · 정산 연동만 남겼다",
      "[UI] TravelPlanView — 여행계획의 모든 추가·수정 팝업에서 필수 칸 라벨에 빨간 `*`(`.tp-req`)를 붙이고, 저장을 눌렀을 때 비어 있는 필수 칸에 빨간 테두리(`.tp-input.is-invalid`, `--red`)를 칠한다(`requiredKeys()` · `invalidKeys`). 항공편 왕복은 가는 편·오는 편 구간 둘 다이며, 값을 넣은 칸만 테두리가 풀린다. 일정 수정·체크 항목도 같은 규칙",
      "[Feat] TravelPlanView — 체크 항목 추가 팝업에 `＋ 새 분류`(`NEW_GROUP`)를 더해 분류 이름을 직접 적어 사용자 분류를 만들고 그 안에 항목을 넣는다. 만든 분류는 `localStorage('rb_trip_check_groups')` 에 남고 `체크` 화면에 같은 카드 모양으로 따로 보인다",
      "[UI] TravelPlanView — 체크 탭의 분류마다 헤더 숫자 오른쪽에 접기/펼치기 화살표(`.tp-acc-fold` · `.tp-fold-chev`, 90° 회전)를 두어 목록을 접고 편다(`aria-expanded`, 쇼핑 리스트 포함)",
      "[Feat] TravelPlanView — 날짜·일시 칸에 여행 기간을 건다. 일비 `날짜` · 숙소 `숙박 시작일` 은 `min=2025-06-05` · `max=2025-06-17`, 항공편·렌트카 일시는 `min=2025-06-05T00:00` · `max=2025-06-17T23:59`(`TRIP_DATETIME_MIN/MAX`). 범위 밖이면 빨간 테두리와 `여행 기간 내 날짜만 입력할 수 있어요` 로 저장을 막고, 일비 날짜 기본값은 여행 첫날",
      "[Feat] data/tripItaly — 샘플 항공편을 `legs`(가는 편·오는 편) 구조로 바꾸고 왕복 총액 2,932,374원을 가는 편 줄에 한 번 둔다. `공항 · 시내 이동` · `운전 팁` 샘플 카드를 빼서 경비 탭에는 항공편·렌트카 두 건만 남는다",
      "[Style] index.css · lib/categories · Icons — `.tp-mate-row` · `.tp-mate-names` · `.tp-input.tp-datetime` · `.tp-platform-tag` · `.tp-leg*` · `.tp-stay-time` · `.tp-stay-addr` · `.tp-req` · `.tp-input.is-invalid` · `.tp-acc-fold` · `.tp-form-chip-new` 추가, `.tp-mates*` · `.tp-step-num` 규칙 제거, 스텝퍼 5열, `일비 → 식비` 별칭과 아이콘",
      "[UI] 피클 미니앱 — 같은 변화를 5칸 탭(`TRIP_TABS`) · `일비` 표기 · `tripKindTabs()` 네 종류 · `TRIP_TRANSPORT_SECTIONS` + 숙소 영역 · `tripMatesHTML()` · `tripRequiredKeys()`/`is-invalid` · `tripFormatWhen()` · `tripStayRange()` · `tripMoveItemHTML()`/`tripStayItemHTML()` · 새 체크 분류(`TRIP_CHECK_GROUP_KEY`) · 분류 접기(`tripFoldGroups`) · 날짜 제한(`min`/`max`)으로 맞췄다",
      "[Feat] TravelPlanView — `일정` 탭의 일차 선택 칩 맨 앞에 `전체`(`.tp-daychip.is-all`)를 더했다. 고르면 1일차부터 마지막 일차(13일차)까지 일차 머리(`📅 N일차 · 날짜 · 제목`)와 타임라인이 위에서 아래로 이어지고, `dayViews` · `timelineEntriesOf()` · `hiddenCountOf()` 로 한 일차 보기와 같은 계산을 쓴다. 전체 보기에서 `+` 는 1일차로 열리고 항목을 눌러도 수정 팝업이 뜬다",
      "[UI] App · TravelPlanView — 가계부 머리와 여행계획 초대 줄의 `.head-actions`(초대·나가기)에 `margin-left: auto` 를 주어 줄의 제일 오른쪽 끝에 붙였다(`.sub-row` 왼쪽에는 가계부 이름·아바타). 미니앱 `.head-actions` 도 같다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · `APP_VERSION` 을 v1.17.2 로 동기화",
      ],
    },
    {
      version: "v1.17.1",
      date: "2026-12-17",
      title: "여행계획 — 항공편 왕복·편도 입력 · 렌트카 반납 방식 · 교통 카드 우측 가격",
      items: [
      "[Feat] TravelPlanView — 항공편 추가 팝업에 `구분` 칩(`왕복` · `편도`, `ADD_FIELDS.flight` → `flightFields()`)을 더했다. `왕복` 은 `가는 편` · `오는 편` 블록(`.tp-flight-sec`)을 각각 구간 · 항공사 · 출발/도착 날짜·시간 · 금액 · 메모로 받고, `편도` 는 한 블록만 받는다. 카드 금액(`amount`)은 두 편 금액의 합계이고 각 편 금액은 줄 안에 남는다",
      "[Feat] TravelPlanView — 항공편 카드에 `flightType`(`round`/`oneway`)을 저장하고 제목 옆 `.tp-move-kind` 배지(`왕복`/`편도`), 줄 첫머리 `.tp-move-dir` 배지(`가는 편`/`오는 편`)로 구분을 보여 준다",
      "[Feat] TravelPlanView — 렌트카 추가 팝업에 `반납 방식` 칩(`같은 곳 반납` · `다른 곳 반납`, `ADD_FIELDS.car` → `carFields()`)을 더했다. `같은 곳 반납` 은 `픽업 · 반납 지점` 1칸, `다른 곳 반납` 은 `픽업 지점` · `반납 지점` 을 `.tp-field-row` 2열로 받고, 카드에는 `returnMode` 배지와 픽업 · 반납 지점 줄이 남는다",
      "[UI] TravelPlanView — 교통 카드(`TripMoveItem`) · 예약 카드(`TripBookCardView`)에서 상태 배지(`.tp-book-state`: `예약완료` · `현장 결제` · `예약 필요` · `직접 추가`)를 없앴다. 오른쪽 `.tp-move-side` · `.tp-book-price` 에는 금액(`.tp-stay-price`, `white-space: nowrap`)과 직접 추가 항목의 ✕ 만 둔다",
      "[UI] TravelPlanView — 교통 카드의 `+N줄 더` / `접기` 토글(`.tp-move-more`)을 없애고 `moveLines()` 의 모든 줄을 처음부터 펼쳐 보여 준다(`TripMoveItem` 의 `open` 상태 제거)",
      "[Style] index.css — `.tp-move-main` · `.tp-move-kind` · `.tp-move-dir` · `.tp-flight-sec` · `.tp-book-price` 추가, `.tp-move-more` · `.tp-book-state` 제거, `.tp-move-item .tp-stay-top` 위쪽 정렬 · 금액 `white-space: nowrap`",
      "[UI] 피클 미니앱 — 같은 변화를 `tripFieldsFor()`(항공편 `flightType` · 렌트카 `returnMode`), `.tp-flight-sec`, `tripMissingRequired()`, `tripMoveLines()` · `tripMoveKind()` · `tripMoveItemHTML()`(`details.tp-move-rest` 제거 · 우측 금액), `tripBookCardHTML()`(상태 배지 제거 · 우측 금액)로 맞췄다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · `APP_VERSION` 을 v1.17.1 로 동기화",
      ],
    },
    {
      version: "v1.17.0",
      date: "2026-12-17",
      title: "여행계획 다듬기 — 일정 3줄 타임라인 · 교통 카드 리스트 · 로딩중 점검 · 2세 메뉴 숨김",
      items: [
      "[Feat] SidePanel — 서랍 머리 `#drawerTitle` 의 리치봉봉 아이콘(`.dr-brand`)을 0.8초 안에 세 번 누르면 `2세 계획 준비` 메뉴(`.dr-quick`)가 나타나고, 다시 세 번 누르면 숨는다. 상태는 `localStorage('rb_baby_menu')` 에 남아 다음에 열어도 그대로이고(기본 숨김), 그 화면에 들어와 있으면(`view === 'baby'`) 늘 보인다(`tapBrand()` · `readBabyMenu()`)",
      "[Fix] App.tsx — 화면을 나갔다 다시 들어올 때 `로딩중`(`LoadingScreen`)이 다시 뜨던 원인은 `supabase.auth.onAuthStateChange` 가 토큰 갱신(`TOKEN_REFRESHED`, `autoRefreshToken`)으로 **새 세션 객체**를 주는 것이었다. 세션 effect 가 `setWorkspaceReady(false)` 로 전체 부트를 다시 돌렸던 것을 `workspaceOwnerRef` 로 갈라, 같은 계정의 세션 갱신은 가계부 목록만 조용히 다시 받고(`loadWorkspace(email, ledgerIdRef.current)`) 화면은 그대로 둔다",
      "[Fix] App.tsx — `loading` 식에 `ledgers.length === 0` 을 더해, 이미 그린 장부가 있으면 로딩 화면을 띄우지 않는다. 실제 진행률을 그리는 부트가 아니라 네트워크를 기다리는 표시였으므로, 다시 들어온 화면에서는 값만 조용히 맞추는 편이 맞다",
      "[Fix] App.tsx — `window.pageshow`(persisted) 로 되살아난 화면도 `refresh(true)` · `loadCalendar()` 로 값만 새로 받는다",
      "[Feat] TravelPlanView — 함께 보는 사람을 여행 목록 공용(`rb_trip_mates`)에서 **여행별**(`matesKeyOf()` → `rb_trip_mates_<tripId>`, 이탈리아 `italy-2025`)로 옮기고, 목록 화면의 초대 UI(`.tp-mates`)를 없애 상세에서만 초대·관리한다. 예전 공용 키는 처음 한 번만 옮겨 온다",
      "[UI] App.tsx — 여행계획 머리 부제 `노션 스타일 일정 · 경비` 를 없앴다(`view === 'trip'` 이면 `subtitle = ''`, `sub-row is-bare`)",
      "[UI] TravelPlanView — `일정 추가` 팝업의 `일차` 를 `<select>` 에서 읽기 전용 배지(`.tp-day-fixed`, `N일차 · 날짜 · 일차 제목`)로 바꾸고, 칸 순서를 일차 → 일차 제목 → 일정 내용 → 시작/종료 시간 → 태그 → 메모로 정리했다",
      "[Feat] TravelPlanView — 시작·종료 시간을 선택 입력으로 두고 `inputMode=\"numeric\"` + `formatClock()`(숫자 최대 네 자리, `0930` → `09:30`)으로 자동 콜론을 넣는다. `일정 수정` 팝업도 같은 규칙이고, 비워 두면 타임라인에서 시간 줄이 빠진다",
      "[Feat] TravelPlanView — 일정 태그를 `<select>` 에서 눌러 고르는 칩 그룹(`.tp-form-chip` · `TRIP_TAGS`)으로 바꾸고 `기타` 를 더했다(타임라인 배지 `.tp-tl-tag.is-etc` 포함)",
      "[UI] TravelPlanView — 타임라인 한 줄을 3줄 템플릿으로 바꿨다: ① 시간(`12:20 - 18:30`, 비면 생략) ② `[태그] 일정 내용` ③ 메모(`.tp-tl-time` · `.tp-tl-line` · `.tp-tl-note`)",
      "[UI] TravelPlanView — `메모 (선택)` → `메모` (일정 추가·수정 팝업, `ADD_FIELDS` 의 memo 라벨)",
      "[UI] TravelPlanView — 교통 탭을 예약 `숙소 리스트`(`.tp-stay-item`)와 같은 카드 리스트로 통일했다: 제목 + 핵심 1~2줄 + 상태 배지/금액 + ✕(직접 추가만), 남은 줄은 `+N줄 더`(`TripMoveItem` · `moveLines()`)",
      "[UI] TravelPlanView — 항목 추가 시트 틀을 고정했다(`.tp-sheet-fixed`, `height: min(88svh, 760px)` + `.sheet-body` 내부 스크롤). 항공편/렌트카/현지 교통 칩을 바꿔도 팝업 높이와 칩 위치가 흔들리지 않고, 종류를 바꾸면 `resetSheetScroll()` 로 스크롤이 맨 위로 돌아간다",
      "[Feat] TravelPlanView — 교통 입력을 일정 팝업과 같은 양식으로 맞췄다: `출발·도착`, `픽업·반납` 을 `날짜`+`시간` 칸으로 나눠 `.tp-field-row` 2열에 놓고(시간은 `formatClock`), 메모 라벨의 `(선택)` 을 없애고, 숙소의 체크인·아웃도 같은 시간 규칙을 쓴다",
      "[Style] index.css — `.tp-sheet-fixed` · `.tp-day-fixed` · `.tp-tagdot` · `.tp-tl-tag.is-etc` · `.tp-move-item` · `.tp-move-side` · `.tp-move-more` · `.dr-title` 추가",
      "[UI] 피클 미니앱 — 같은 변화를 `drawerBrand` 세 번 누르기(`tapBrand()` · `rb_baby_menu`) · `renderMeta()` 의 여행 부제 제거 · `tripMatesKey()`(`rb_trip_mates_<id>`) · `tripTlRowHTML()` 3줄 · `renderTripAddDialog()` 일차 배지/태그 칩/시간 · `.trip-dialog.is-fixed` · `tripMoveItemHTML()` 로 맞췄다",
      "[Fix] 피클 미니앱 — 다시 열 때마다 `#boot` 의 `로딩중` 이 뜨던 것을 줄였다. 마지막 상태(가계부·멤버·내역 최대 500건·일정)를 `localStorage('rb_boot_cache')` 에 남겨 `readBootCache()` · `restoreBootCache()` 로 **먼저 그리고**, `api/state` · `api/entries` 로 조용히 맞춘다(7일이 지난 캐시는 쓰지 않음). 로그아웃·세션 만료 시 캐시를 지우고, 처음 불러오기에 실패하면 화면이 다시 보이거나 `online` 일 때 한 번 더 시도한다",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · `APP_VERSION` 을 v1.17.0 으로 동기화",
      ],
    },
  {
    version: 'v1.16.2',
    date: '2026-12-17',
    title: '여행계획 일정 팝업 — 시작·종료 시간 2열 · 일차 제목 입력',
    items: [
      '[UI] TravelPlanView — `일정 추가`(`ADD_FIELDS.schedule`) · `일정 수정` 팝업의 시작 시간(`time`) · 종료 시간(`endTime`) 칸을 `.tp-field-row`(grid · `minmax(0, 1fr) minmax(0, 1fr)` · gap 8px)로 묶어 한 줄 2열 배치 — 390px 에서도 넘침 없이 나란히 선다(`addFieldRows()` 로 팝업 칸을 줄 단위로 묶음)',
      '[Feat] TravelPlanView — 두 팝업에 `일차 제목` 입력 칸(`dayTitle` · maxLength 40) 추가: 고른 일차의 지금 제목(직접 고친 값 또는 `TRIP_ITALY_DAYS.title` 샘플 제목)이 미리 채워지고, 저장하면 `rb_trip_day_titles`(키 `${일차}`)에 남아 타임라인 머리 `.tp-card-head` 의 `📅 N일차 · 제목` 에 바로 반영되며 새로고침 후에도 유지',
      '[Feat] TravelPlanView — 일차를 바꾸면 그 일차 제목을 다시 채우고(`dayTitleOf`), 제목을 비우고 저장하면 `saveDayTitle` 이 그 키를 지워 샘플 제목으로 되돌린다',
      '[Style] index.css — `.tp-field-row` 추가(grid 2열 · gap 8px · `> .tp-field` margin-bottom 0), `.tp-field` 에 `min-width: 0`',
      '[UI] 피클 미니앱 — `renderTripAddDialog()` 의 칸을 `fieldNode()` 로 빼고 `TRIP_FIELDS.schedule` 에 `dayTitle` 을 넣어 `.trip-field-row` 2열 시간 칸 + `일차 제목` 칸, `#tripEditDayTitle` 수정 팝업 칸, 일차를 바꿀 때 제목을 다시 채움',
      '[Feat] 피클 미니앱 — `tripDayTitles`(`rb_trip_day_titles`) · `tripDayTitle()` · `tripSetDayTitle()` 로 일차 제목을 저장하고 `renderTrip()` 일정 카드 머리에 반영',
      '[Style] 피클 미니앱 CSS — `.trip-field-row` · `.trip-field{min-width:0}` 추가',
      '[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · APP_VERSION 을 v1.16.2 로 동기화',
    ],
  },
  {
    version: 'v1.16.1',
    date: '2026-12-17',
    title: "여행계획 `+` 고정 FAB · 일정 누르면 수정·숨김 팝업",
    items: [
      "[Fix] TravelPlanView · App — 여행계획(목록·상세 모든 탭) 우하단 `+`(`.tp-fab`)가 스크롤을 따라 올라가던 문제: `.view-fade` 의 `viewIn` 애니메이션이 `animation-fill-mode: both` 로 `transform: translateY(0)` 을 남겨 `position: fixed` 기준이 뷰포트가 아니었다. `@keyframes viewIn` 끝 프레임을 `transform: none` 으로 바꿔 모든 화면의 `.fab`·`.tp-fab`·`.sheet-wrap` 이 뷰포트에 고정",
      "[Feat] TravelPlanView — 일차별 일정 타임라인 항목(`TripTimelineRow` · `.tp-tl-edit`)을 누르면 `일정 수정` 팝업: 일차 · 시작 시간 · 종료 시간 · 태그(이동·관광·식사·쇼핑) · 일정 내용 · 메모를 고치고 저장, 직접 추가한 일정은 삭제",
      "[Feat] TravelPlanView — 샘플 일정도 고칠 수 있게 덮어쓰기(`rb_trip_sched_edit`, 키 `day-index`)와 숨김(`rb_trip_sched_hide`)을 localStorage 에 저장. 숨긴 샘플이 있으면 일정 카드 아래 `.tp-tl-restore`(`숨긴 샘플 일정 N개 되살리기`)로 그 일차의 샘플을 복구, 일차를 바꾸면 그 일차로 이동",
      "[Feat] TravelPlanView — `+` 로 추가해 `rb_trip_sched_add` 에 남은 일정도 같은 수정 팝업에서 고치고 지울 수 있고, 타임라인 개수(`.tp-count`)와 대시보드 일정 수가 수정·숨김·추가를 반영",
      "[UI] TravelPlanView — 타임라인 한 줄을 `<button class=\"tp-tl-body tp-tl-edit\">` 로 바꾸고 직접 추가한 줄의 인라인 `✕`(`.tp-tl-del`) 제거(삭제는 수정 팝업 안 `이 일정 삭제하기` · `이 일정 숨기기`)",
      "[Style] index.css — `.tp-tl-edit` · `.tp-tl-restore` · `.tp-form-del` 추가, `.tp-tl-line` · `.tp-tl-note` display: block, `@keyframes viewIn` 끝 프레임 transform: none",
      "[UI] 피클 미니앱 — `renderTrip()` 일정 타임라인을 `tripDayRows()` · `tripTlRowHTML()` 로 통일하고 일정을 누르면 `#tripEditWrap` 수정 팝업(일차·시작/종료·태그·내용·메모 · 저장/삭제), `tripSchedEdits`(`rb_trip_sched_edit`) · `tripSchedHidden`(`rb_trip_sched_hide`) · `tripHiddenInDay()` · `tripRestoreHidden()` · `tripScheduleCount()`",
      "[Fix] 피클 미니앱 CSS — `@keyframes viewIn` 끝 프레임을 `transform: none` 으로 바꿔 `.view` 안 `.tp-fab` · `.fab` · `.dialog-wrap` 을 뷰포트에 고정, `.tp-tl-edit` · `.tp-tl-restore` · `.trip-tl-delbtn` · `.trip-dialog` 살구 토큰 추가",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 · APP_VERSION 을 v1.16.1 로 동기화"
    ],
  },
  {
    version: 'v1.16.0',
    date: '2026-12-16',
    title: "여행계획 6카테고리(일정·교통·예약·식비·체크·경비) · 경비 자동 연동 · 함께 보기 초대",
    items: [
      "[Feat] TravelPlanView — 여행 상세를 6카테고리 스텝퍼(`일정`·`교통`·`예약`·`식비`·`체크`·`경비`)로 재구성: `.tp-stepper`(repeat(6, minmax(0,1fr)) · 14px 번호 · clamp(8.5px,2.55vw,10.5px))로 390px 에서도 여섯 칸이 한 줄",
      "[Feat] TravelPlanView — 우하단 원형 `+` 플로팅 버튼(`.tp-fab`, 56px): 목록은 새 여행 안내, 상세는 그 탭의 항목 추가 팝업",
      "[Feat] TravelPlanView — 항목 추가 팝업(`.tp-sheet` + `ADD_FIELDS`): 일정(일차·시작/종료·태그·내용·메모) · 교통(항공편/렌트카/현지 교통) · 예약(숙소/투어·입장권) · 식비(날짜·식당·결제자·금액·메모) · 경비(금액·항목·카테고리·결제자·날짜·메모). 저장 키 `rb_trip_transport_add` · `rb_trip_tour_add` · `rb_trip_stay_add` · `rb_trip_sched_add` · `rb_trip_food_add` · `rb_trip_cost_add` · `rb_trip_check_add`",
      "[Feat] TravelPlanView — 교통·예약·식비에 금액을 적어 추가하면 경비에 자동 기입(`linkedCosts`): 저장을 복제하지 않고 매번 계산해 만들어, 원래 탭에서 지우면 경비에서도 함께 사라지고 합계가 원복",
      "[Feat] TravelPlanView — 경비 삭제 잠금: 연동 줄은 `.tp-link-badge`(`교통 연동`·`예약 연동`·`식비 연동`)를 달고 삭제 단추 대신 `연동`(누르면 “교통/예약/식비 탭에서 삭제해 주세요” 안내), 직접 추가한 경비만 `삭제`",
      "[Feat] TravelPlanView — 함께 보기: `.tp-mates`(👥 함께 · 아바타 · N명 · + 초대)와 여행 초대 팝업 — 이메일 추가/제거 · 초대 링크 복사, `rb_trip_mates` 저장",
      "[Feat] data/tripItaly — `TRIP_ITALY_TRANSPORT`(항공편·렌트카 Sicily by Car·공항/시내 이동·운전 팁)와 `TRIP_ITALY_RESERVATIONS`(콜로세움 투어·판테온·티본스테이크) 분리, `TripScheduleItem.endTime` 추가, 1일차/13일차 항공 이동을 한 줄로 통합, 경비→가계부 카테고리 매핑(`TRIP_COST_TO_LEDGER`)",
      "[UI] TravelPlanView — 일정 항목을 두 줄로: ①`12:20 - 18:30` `[이동]` 일정내용 ②메모(있을 때만). 오른쪽 상태 배지(`.tp-tl-state` — 예약완료·예약필요·미정) 제거",
      "[UI] App — 여행 상세의 `← 목록으로`를 화면 안에서 머리 제목 줄 오른쪽 끝 알약(`.trip-back-pill`)으로 옮김. `TravelPlanView` 가 `detailOpen`·`onDetailOpenChange` 로 상세 상태를 App 과 공유",
      "[UI] TravelPlanView — `일정` 탭 = 대시보드(여행명·날짜/박수·루트·준비율·핵심 요약 4칸 `.tp-sum`) + 그 아래 일자별 상세(1~13일차 칩 + 타임라인), 다른 탭은 대시보드 없이 스텝퍼 바로 아래 내용",
      "[UI] TravelPlanView — `경비` 탭을 가계부 메인 양식으로 통일: `.card.dash`(총 지출·하루 평균·1인당 + 결제자별 지출 + `CategoryBar`) + `.card.list-card` `.tx` 내역 19건(카테고리 아이콘·결제자 배지·금액·삭제)",
      "[UI] TravelPlanView — `체크` 탭에 TodoList 15 + 쇼핑 리스트 5 를 한 화면으로 모으고 `+` 로 분류(예약·티켓/환전·통신/준비물/출발 전 마무리/쇼핑)를 골라 항목 추가·삭제",
      "[Style] index.css — .tp-stepper · .tp-step-btn · .tp-step-num, .tp-fab 원형 56px, .tp-sum · .tp-sum-cell, .tp-tl-line · .tp-tl-time · .tp-tl-tag, .tp-form-group · .tp-form-chip · .tp-field · .tp-input · .tp-form-save, .tp-link-badge, .tp-mates · .tp-mate-list, .trip-back-pill, .tp-card-del · .tp-tl-del",
      "[Style] index.css — .tp-tl-row min-height 58px→0, .tp-tl-meta · .tp-tl-state 규칙 삭제, `.tx-del.is-locked`(연동 줄) 추가",
      "[Fix] TravelPlanView — 경비 카테고리 매핑: 지출내역 meta 앞머리(`항공`·`교통`·`숙소`·`경비`·`관광`·`통신·보험`)를 가계부 카테고리(항공·이동/교통·차량/숙박/투어·입장권/기타)로 정확히 연결",
      "[UI] 피클 미니앱 — renderTrip(): 6카테고리 스텝퍼 · 일정 대시보드 `.tp-sum` · 원형 `+` · 경비 가계부 양식(.dash · .cat-bar · .legend · .list-card · .tx) · 연동 배지/삭제 잠금 · `#tripAddWrap` 동적 추가 팝업 · `#tripInviteWrap` 초대 팝업 · `#tripBackPill` 머리 목록으로 · `syncTripBack()`",
      "[Style] 피클 미니앱 CSS — v1.16.0 레이어: .tp-stepper · .tp-step-* · .tp-fab · .tp-sum · .tp-tl-line · .tp-mates · .trip-form-* · .tp-link-badge · .trip-back-pill · .tp-card-del",
      "[Docs] CHANGELOG · public/changelog.json · src/data/changelog.ts · 미니앱 변경이력 동기화 (v1.16.0)"
    ],
  },
  {
    version: 'v1.15.0',
    date: '2026-12-16',
    title: '화면 모드(라이트·다크) 설정 · 일정관리·가계부 여백 정리 · 서랍 메뉴 통일',
    items: [
      '[Feat] lib/theme.ts · SettingsView — ⚙️ 설정에 `화면 모드` 줄과 팝업: 라이트/다크를 고르면 localStorage(rb_theme)에 저장하고 `<html data-theme>` · theme-color(#FCE9F5 ↔ #17171C) 로 즉시 적용, 기본값은 지금의 라이트',
      '[Feat] index.html 부트 스크립트 — 첫 그리기 전에 rb_theme 를 읽어 data-theme 을 붙여, 다크를 고른 기기에서 흰 화면이 번쩍이지 않게',
      '[Fix] index.css — 남아 있던 @media (prefers-color-scheme: dark) 7묶음을 벗겨 html[data-theme=\'dark\'] 로만 다크가 켜지게 (아이폰 다크 모드에서 강제로 어두워지지 않음) + color-scheme: dark',
      '[Style] index.css — `--cal-on-white`(#5B3FB5) · `--trip-on-white`(#B8642A) 토큰: 보라·주황 판 위 흰 알약(.sched-gcal-link · .dd-add-sm · .dd-tag b · .dd-tag.is-today · .tp-trip-dday · .tp-hero-badge em)의 글씨가 다크에서 흐려지지 않게',
      '[UI] ScheduleView — 전체 일정 한 항목을 ① 날짜 · 종일/시간 ② 일정제목 두 줄로 (날짜를 고른 화면은 시간 · 제목 두 줄), 여러 날 일정은 `~12.21 (월)` 을 제목 뒤에 유지',
      '[Style] index.css — .day-line1(날짜·시간 한 줄) · .day-dot(·) 추가, .day-list gap 0 · .day-row gap 1px · padding 7px 8px · .day-when line-height 1.32 — 일정 사이 위아래 간격을 더 좁혀 한 화면에 더 많이',
      '[Style] index.css — .sc-grid row-gap 1px · .sc-day min-height 58→50px · padding 5px 1px 4px→3px 1px · .sc-wd margin-bottom 2px — 달력 칸 높이를 줄여 달력 전체가 슬림하게 (숫자·일정 점 크기는 유지)',
      '[Style] index.css — .sched-hero padding 15px 16px 14px→12px 14px 11px · .sched-hero-monthrow 6px · .sched-hero-nums 8px · .sched-hero-nums > div 6px 4px 5px · .dd-dash 9/8px · .sched-head 8px — 일정관리 대시보드 위아래 슬림화',
      '[Style] index.css — 가계부 화면 여백: .card padding 15px · margin-top 9px, .card.dash 15px 15px 5px, .budget·.mine·.cat-sec 12/10px, .cat-bar 9px, .legend li 6px 0, .month 46px, .list-card 14px 14px 3px, .filters 9px, .tx-day 12px, .tx padding 9px 0 · gap 10px, .tx-ico 42px, .top 20/9px',
      '[UI] SidePanel — 서랍의 상위 제목·번호 배지(2 일정관리 · 3 2세 계획 준비 · 4 여행계획)를 없애고 `📅 일정관리` · `🍼 2세 계획 준비` · `✈️ 여행계획` · `⚙️ 설정` 네 줄(.dr-nav, 구분선 하나)로 통일, 가계부 제목의 번호 `1` 도 제거',
      '[UI] SidePanel — `보는 중` 배지(.dr-here · .dr-now) 삭제, 지금 보는 화면은 .dr-quick.is-on(terra-soft 바탕 + 테두리) 하이라이트로만 표시',
      '[UI] App — 가계부 화면 머리에서 `리치봉봉` 브랜드 줄(.brand-kicker)과 `함께 쓰는 경비 기록` 부제를 없애고 가계부 이름 · 초대 · 나가기만 남김(.sub-row.is-bare), 다른 화면의 이름·부제는 그대로',
      '[UI] 피클 미니앱 — 설정에 화면 모드 줄(#themeOpenBtn)과 팝업(#themeWrap · .set-mode), rb_theme · html[data-theme] · theme-color 적용',
      '[Fix] 피클 미니앱 CSS — 기기 다크 미디어쿼리 6묶음을 html[data-theme=\'dark\'] 로 바꿔 고른 테마로만 다크가 켜지게',
      '[UI] 피클 미니앱 — 전체 일정 첫 줄 `날짜 · 종일/시간`, 둘째 줄 제목(eventRow · .day-line1 · .day-dot), 달력 칸(.sc-day 50px) · 일정관리 대시보드(.sched-hero) · 가계부(.card · .tx · .top) 여백 축소',
      '[UI] 피클 미니앱 — 서랍 상위 제목·번호·`보는 중` 배지 제거(.dr-nav 네 줄 · .dr-quick.is-on), 가계부 머리의 `리치봉봉` · `함께 쓰는 경비 기록` 제거(renderMeta)',
      '[Docs] CHANGELOG · changelog.json · changelog.ts · 미니앱 변경이력 동기화',
    ],
  },
  {
    version: 'v1.14.1',
    date: '2026-12-16',
    title: '일정관리 버튼 정리 · 전체 일정 두 줄 배치 · 월 이동을 대시보드로',
    items: [
      '[UI] ScheduleView — 일정 달력 머리의 `＋ 일정` 버튼(.sched-add) 제거, 일정 추가는 화면 오른쪽 아래 .fab(view === \'calendar\') 한 곳으로',
      '[UI] ScheduleView — 전체 일정 머리의 `일정 추가` 알약(.head-pill) 제거, 쓸 수 없는 계정에만 `읽기 전용` 배지(.view-badge)를 남김',
      '[UI] ScheduleView — 전체 일정 항목 오른쪽 출처 태그(.day-src — `Google · Family` 등) 제거, 그만큼의 폭을 제목에 넘겨 가로 잘림 해설',
      '[UI] ScheduleView — 목록 한 칸을 두 줄로: ① 날짜(.day-date, dateChip → `12.23 (수)`, 해가 다르면 `2027.1.2 (토)`) ② 종일 또는 시간, 일정제목(.day-when — `종일, 크리스마스 케이크 픽업`)',
      '[UI] ScheduleView — 날짜를 골랐을 때는 머리에 날짜가 있으므로 ①줄을 빼고 ②줄만, 여러 날 일정은 `~12.25`를 제목 뒤에 유지',
      '[UI] ScheduleView — 대시보드(.sched-hero) 월 이동을 월 이름 가운데(.sched-hero-month · text-align:center) + 양옆 이전·다음 달(.sched-nav)로 재배치, 오른쪽에 몰려 있던 .sched-hero-nav 묶음 삭제',
      '[Style] index.css — .sched-hero-monthrow 를 grid-template-columns:32px 1fr 32px 로, .day-row 세로 배치(flex-direction:column · gap:3px), .day-when(13px · word-break:keep-all), .day-time·.day-title 인라인, .day-date 의 min-width:68px 해지',
      '[Style] index.css — .day-title 의 overflow:hidden·text-overflow:ellipsis·white-space:nowrap 과 .day-src·.sched-hero-nav 규칙 삭제(제목이 잘리지 않고 줄바꿈)',
      '[UI] 피클 미니앱 — `＋ 일정`(#scAdd)·`＋ 일정 추가`(#dayAdd) 제거, 달력 화면에서만 보이는 `+`(#scFab)로 일정 추가',
      '[UI] 피클 미니앱 — 전체 일정의 날짜 묶음 머리(.day-group)를 없애고 항목마다 첫 줄 날짜(dateChipText → `12.23 (수)`), 둘째 줄 `종일 또는 시간, 제목`(.day-when), Google 출처 태그(.day-src) 제거',
      '[Style] 피클 미니앱 CSS — .sched-hero-monthrow 그리드 · .day-row·.day-date·.day-when·.day-time·.day-title 정리, .day-src·.day-group·.sched-add·.sched-hero-nav 규칙 삭제',
      '[Docs] CHANGELOG · changelog.json · changelog.ts · 미니앱 변경이력 동기화',
    ],
  },
  {
    version: 'v1.14.0',
    date: '2026-12-16',
    title: '여행계획 이탈리아 샘플 목업 · 일정관리 대시보드 D-day 태그',
    items: [
      '[Feat] data/tripItaly — 노션 「[25.06.05(목)] 이탈리아 여행 (12박 13일)」을 샘플 목업 데이터로: 일정 13일 · 체크 15개(13 완료) · 예약 카드 3장 + 숙소 5곳 · 맛집 7곳·쇼핑 5개 · 경비 19건(약 11,941,901원)',
      '[Feat] TravelPlanView — 여행 목록 「지난 여행」 카드(🇮🇹 이탈리아 여행 (12박 13일) · 87% (13/15) · 샘플 목업) ↔ 여행 상세 5탭, ✅ 체크·🛍️ 쇼핑 토글 시 준비율 실시간 갱신',
      '[UI] 📅 일정 — 13일 일차 칩(1일차 로마 도착 … 13일차 베네치아 귀국) + 시간·태그([이동]·[관광]·[식사]·[쇼핑])·상태 배지(예약완료·예약필요·미정) 타임라인',
      '[UI] ✅ 체크 — 준비율 87% + 예약·티켓 / 환전·통신 / 준비물 / 출발 전 마무리 4그룹 토글 목록 · ✈️ 예약 — 항공편·교통·렌트·숙소 3장 요약 카드 + 숙소 리스트 5곳(총 12박 2,641,851원)',
      '[UI] 🍽️ 맛집·쇼핑 — 맛집·카페 7곳 + 체크형 쇼핑 리스트 5개 · 💰 경비 — 총 지출 약 11,941,901원 · 카테고리별 막대 6개 · 주요 항목 19건(가계부 연동 미리보기)',
      '[Style] index.css — 타임라인(tp-tl-meta·tp-tl-tag·tp-tl-state) · 체크 목록(tp-check-*) · 예약 상세(tp-book-rows.is-stack) · 숙소·맛집·경비 항목(tp-stay-*·tp-food-*·tp-ct-*) 규칙 추가, 일차 칩 두 줄형(tp-daychip b·i)',
      '[UI] ScheduleView · DDaySection — 별도 ⏳ D-day 카드 제거, 일정관리 대시보드(sched-hero) 안으로 통합 · 작은 + D-day 버튼(dd-add-sm) · 태그(D-12 · 제목 · dd-tag) 클릭으로 수정/삭제 팝업',
      '[UI] DDaySection — 추가·수정 입력을 심플한 모달 팝업(dd-dialog, createPortal)으로: 제목 · 목표 날짜 · 메모 3개 칸만 두고 이모지 입력·선택기 제거',
      '[Style] index.css — 예전 D-day 카드 규칙(dd-card·dd-list·dd-item 등)을 대시보드 태그(dd-dash·dd-tags·dd-add-sm)와 팝업(dd-dialog·dd-field) 규칙으로 교체',
      '[UI] ScheduleView — 달력의 구글 캘린더 연동 배너(gcal-banner) 제거, 일정관리 대시보드 머리(.sched-hero-top)에 작은 태그 버튼 Google Calendar 연결하기(.sched-gcal-link)를 미연결·재연결 필요일 때만 표시(onConnectGoogle) · 정상 연결 시 숨김',
      '[Style] index.css — .sched-hero-top · .sched-gcal-link 규칙 추가(대시보드 보라 배경 위 흰 알약 버튼), 달력 머리 Google 연결됨 배지는 연결된 상태에서만 표시',
      '[Docs] README · TECHNICAL_GUIDE · CHANGELOG · changelog.json · changelog.ts 동기화',
    ],
  },
  {
    version: 'v1.13.2',
    date: '2026-12-16',
    title: '서랍 \'5 설정\' 상위 제목 제거 · 구분선 아래 설정 한 줄',
    items: [
      '[UI] SidePanel ⑤ 설정 — 섹션 제목(dr-label \'5 ⚙️ 설정\') 삭제, 구분선(dr-sec-plain) 아래 dr-quick \'⚙️ 설정\' 한 줄만 남김',
      '[UI] SidePanel — 설정 칸의 \'보는 중\' 표시를 dr-label에서 dr-quick 버튼 안(dr-here)으로 이동',
      '[Style] index.css — dr-sec-plain 규칙 추가(위쪽 1px 구분선 · 위 여백 14px · 안쪽 여백 12px)',
      '[UI] 피클 미니앱 서랍 — 설정 칸의 dr-label \'5 ⚙️ 설정\' 삭제, dr-sec-plain 구분선 아래 #drMeBtn 한 줄로 통일',
      '[Docs] TECHNICAL_GUIDE — view 전환 설명 \'사이드 서랍 3단\' → 다섯 칸(가계부 · 일정관리 · 2세 계획 준비 · 여행계획 · 설정), 서랍 컴포넌트 트리 문구 갱신',
      '[Docs] CHANGELOG · changelog.json · changelog.ts 동기화',
    ],
  },
  {
    version: 'v1.13.1',
    date: '2026-12-16',
    title: '설정 화면 설명 제거 · 설정 줄 → 팝업 통일',
    items: [
      '[UI] SettingsView — 설정 카드마다 붙던 안내·부제·상태 해설 문구 제거, 남긴 것은 내 계정(이름 · 이메일)과 한 단어 상태 배지(설정됨 · 연동됨 · 재연결 필요 · 켜짐 · 꺼짐)뿐',
      '[Refactor] SettingsView — 비밀번호 · 구글 캘린더 · 알림을 set-row 한 줄 버튼으로 모으고, 입력·확인은 공통 SettingsDialog 팝업 안에서 (PasswordCard → PasswordRow)',
      '[UI] 알림 — 기본 화면의 스위치를 팝업 안으로 옮기고 설정 줄에는 상태 배지만, 테스트 알림 보내기 단추도 팝업에서',
      '[UI] SidePanel ⑤ 설정 — dr-me(아바타 · 이름 · 이메일) 줄 제거, dr-quick 한 줄 ⚙️ 설정으로 일정관리 · 2세 계획 준비 · 여행계획과 통일',
      '[Style] index.css — set-list · set-row · set-row-name · set-switch-row 규칙 추가, pw-dialog → set-dialog 로 이름 정리',
      '[Docs] README · TECHNICAL_GUIDE · CHANGELOG · changelog.json · changelog.ts 동기화',
    ],
  },
  {
    version: 'v1.13.0',
    date: '2026-12-16',
    title: '여행계획 껍데기 화면 · D-day 관리 · 설정 메뉴 정리',
    items: [
      '[Feat] TravelPlanView — 여행계획 껍데기 화면: 여행 목록(예정된 여행 미리보기 샘플 카드 · 지난 여행 빈 상태 · 우하단 + 새 여행) ↔ 여행 상세 5탭',
      '[UI] 여행 상세 요약 배너(여행명 · 날짜/박수 · 도시 루트 · 준비율 바) + 가로 스크롤 알약 탭(📅 일정 · ✅ 체크 · ✈️ 예약 · 🍽️ 맛집·쇼핑 · 💰 경비)',
      '[UI] 📅 일정 — 일차 칩 + 세로 타임라인 빈 슬롯 / ✅ 체크 — 완료율 바 + 예약·출발당일·준비물 아코디언 / ✈️ 예약 — 항공편·교통·렌트·숙소 3장 요약 카드',
      '[UI] 🍽️ 맛집·쇼핑 — 방문 전/완료 필터 칩 + 빈 리스트 / 💰 경비 — 가계부 연동 예정 총 지출 카드 + 카테고리별 막대 자리',
      '[UI] SidePanel 4번 섹션 \'✈️ 여행계획\' 추가, 설정은 5번으로 · App.tsx 헤더 brand-icon.is-trip + 제목 \'여행계획\' · 부제 \'노션 스타일 일정 · 경비\'',
      '[UI] SidePanel 서랍 메뉴 설명 문구 제거 — dr-quick-sub(일정관리·2세 계획 준비·여행계획)와 dr-book-txt 하위 문구 제거, 아이콘 + 이름만 표시',
      '[Feat] DDaySection · lib/ddays.ts — 일정관리 달력 위 ⏳ D-day: + D-day 추가(제목 · 목표 날짜 YYYY-MM-DD · 이모지 · 메모) · 카드 눌러 수정 · 두 번 눌러 삭제, localStorage rb_ddays(Supabase 스키마 변경 없음)',
      '[Feat] D-12 · D-DAY · D+3 배지 자동 계산(ddayBadge · ddayTone) · 다가오는 날짜 순 정렬(sortDDays), ScheduleView 달력 위에 배치',
      '[UI] 서랍 메뉴 5번·헤더 제목 \'My Page\' → \'⚙️ 설정\' — SidePanel · App.tsx settings 헤더 · OnboardingDialog 메뉴 다섯 칸 안내',
      '[UI] 설정 비밀번호 입력 폼 → \'비밀번호 설정 / 변경\' 버튼 + 모달 팝업(SettingsView PasswordCard · pw-dialog): 6자 이상·확인 일치 검사, 보기/숨기기, ✕·취소·바깥·Esc 닫기',
      '[Docs] CHANGELOG · changelog.json · changelog.ts · README · TECHNICAL_GUIDE 동기화',
    ],
  },
  {
    version: 'v1.12.0',
    date: '2026-12-16',
    title: '2세 계획 준비 3단계 화면 · 로딩 문구',
    items: [
      '[Feat] BabyPlanView · data/babyPlan.ts — 「우리 아이 로드맵」 체크리스트 82개·정부 지원금 19건·검진·접종 26건을 임신준비 → 임신중 → 출산 3단계 스텝퍼로',
      '[Feat] 항목별 체크 저장(lib/babyPlan.ts rb_baby_chk:<id>), 역할(남편·아내·함께)·필수/옵션 필터, 단계별·전체 진행률',
      '[Feat] 2단계 출산예정일 입력 → D-day·임신 주수(readBabyDue·saveBabyDue, rb_baby_due)',
      '[UI] SidePanel 3번 섹션 \'🍼 2세 계획 준비\' 추가, My Page는 4번으로 · App.tsx 헤더 brand-icon.is-baby + 제목 \'2세 계획 준비\'',
      '[UI] 3단계 안 서브 탭(BabyPlanView bp-parts) 출산·신생아 / 영유아 + 검진·접종 타임라인 bp-tl(체크리스트와 체크 공유)',
      '[UI] LoadingScreen · SharedView 로딩 문구 \'장부 펴는 중\' → \'로딩중\'',
      '[Docs] CHANGELOG · changelog.json · changelog.ts 같은 항목, README 6절·TECHNICAL_GUIDE 컴포넌트 트리에 BabyPlanView 반영',

    ],
  },
  {
    version: 'v1.11.1',
    date: '2026-12-14',
    title: 'Web Push 연동 및 발송 로직 수정',
    items: [
      '[Feat] SettingsView 테스트 알림 → push-on-budget-entry Edge Function test 모드 연결(sendTestPush, 404 → not-deployed)',
      '[Fix] lookupSubscriptions — email=in.(…) 필터는 값만 인코딩, select 폴백(endpoint,subscription,p256dh,auth → 좁은 조합)',
      '[Fix] 작성자 본인 제외 — created_by_email 우선, 없으면 person과 display_name 끝자리 대조(sameName)',
      '[Fix] VAPID 시크릿 .trim() 적용, stale 구독(404·410) 삭제 필터 동일 처리',
      '[UI] 페이로드 — title 가계부명(없으면 리치봉봉), body {작성자}, {지출|수입} : {금액} 기입완료, tag entry-{id}',
      '[Docs] CHANGELOG · changelog.json · changelog.ts 항목을 유형 태그 + 한 줄로 통일',
    ],
  },
  {
    version: 'v1.11.0',
    date: '2026-12-13',
    title: 'NanumSquareRound 번들링 · 배포 버전 기록',
    items: [
      '[Style] NanumSquareRound woff2 4굵기(300·400·700·800) 저장소 번들, @font-face 정의·--font 첫 글꼴 지정',
      '[Style] 글꼴 폴백 Pretendard → 시스템, font-display: swap, 금액 tabular-nums 유지',
      '[Infra] supabase/app_release.sql — 배포 버전 표(id=1, version·commit_sha·updated_at) + RLS(읽기 anon·authenticated)',
      '[Infra] deploy.yml — src/lib/version.ts의 APP_VERSION을 읽어 배포 성공 후 app_release upsert(service_role, 시크릿 없으면 skip)',
      '[Docs] TECHNICAL_GUIDE 7절 배포 버전 기록 절차 추가',
    ],
  },
  {
    version: 'v1.10.0',
    date: '2026-12-13',
    title: '파스텔 토큰 · 핑크 ExpenseCalendar · 공유 FAB',
    items: [
      '[Style] 파스텔 그라데이션 배경을 고정 레이어로 적용, 카드에 1px 링 추가',
      '[Style] 다크 모드를 html[data-theme=dark] 지정 시로 한정 — 시스템 다크 모드에서도 라이트 톤 유지',
      '[Style] ExpenseCalendar 오늘·선택일·금액을 핑크 계열로, 제목 옆 핑크 점',
      '[UI] fab-share를 흰 카드 + 네이비 아이콘으로 분리 — fab(+)·달력과 구분',
      '[Infra] theme-color · manifest theme_color #FCE9F5',
    ],
  },
  {
    version: 'v1.9.0',
    date: '2026-12-13',
    title: '바텀시트 스타일 · ScheduleView 테마 분리',
    items: [
      '[Style] AddSheet·EditSheet 표면 — 흰 배경·1px 테두리·그림자·굵은 핸들, backdrop 딤 강화',
      '[UI] 시트 닫기 버튼을 ✕ 닫기 알약(40px)으로 교체',
      '[Feat] ScheduleView sched-hero 요약 카드 — 이 달·남은·오늘 일정 수, 이전·다음 달 이동',
      '[Style] ScheduleView 색상 토큰을 보라 계열로 분리 — 달력·목록·배지·브랜드 아이콘',
    ],
  },
  {
    version: 'v1.8.0',
    date: '2026-12-13',
    title: '내역 입력 FAB · DayEntries 도입',
    items: [
      '[UI] 메인 내역 추가 카드 제거 → 우측 하단 fab(+)가 AddSheet 바텀시트를 열도록 변경',
      '[Feat] DayEntries — ExpenseCalendar에서 고른 날의 지출·수입 합계·내역 목록, 빈 날 이 날 추가 버튼',
      '[Refactor] EntryRow 분리 — EntryList·DayEntries가 같은 행 컴포넌트 공유, AddSheet·EditSheet는 EntryForm 공유',
      '[Fix] dayFilter 정리 — 같은 날짜 재선택·전체 보기로 해제, 저장 후 시트 닫힘 + 저장 완료 안내',
      '[Docs] OnboardingDialog·README·TECHNICAL_GUIDE 새 구조 반영',
    ],
  },
  {
    version: 'v1.7.0',
    date: '2026-12-13',
    title: '비밀번호 설정 · 일정 날짜 필터',
    items: [
      '[Feat] SettingsView 비밀번호 설정 — supabase.auth.updateUser({password}), 6자 이상·확인 입력·IconEye 표시',
      '[Feat] ScheduleView 날짜 필터 — 미선택 시 월 전체, 선택 시 그 날, 재선택·전체 보기로 복귀',
      '[UI] 가계부 화면의 CalendarCard(가족 일정)와 내역 목록 일정 점 제거 — 일정은 ScheduleView로 일원화',
      '[Refactor] CalendarCard 컴포넌트 삭제',
    ],
  },
  {
    version: 'v1.6.0',
    date: '2026-12-13',
    title: '리치봉봉 리브랜딩 · PiggyBank 아이콘',
    items: [
      '[Style] MoneyBag → PiggyBank(핑크 돼지저금통 SVG) 교체 — 머리말·Login·LoadingScreen·OnboardingDialog·SidePanel',
      '[Style] 앱 이름을 리치봉봉으로 통일 — index.html title, manifest name·short_name, about·privacy·terms, 로딩·동의 화면',
      '[Infra] icon-192·512 · apple-touch-icon · favicon.svg 재생성, manifest background_color #FFD1E5',
      '[UI] LoadingScreen 문구를 장부 펴는 중 한 줄로 축약',
      '[Refactor] 디자인 확인용 임시 페이지(public/_design-preview.html · _brand-check.html) 제거',
      '[Docs] README · TECHNICAL_GUIDE 브랜드명 갱신',
    ],
  },
  {
    version: 'v1.5.0',
    date: '2026-12-13',
    title: 'Toss 모던 디자인 시스템 적용',
    items: [
      '[Style] 디자인 토큰 전면 교체 — 바탕 #F2F4F6, 카드 #FFFFFF, 글자 #191F28·#4E5968·#8B95A1, 선 #E5E8EB, 액센트 #3182F6',
      '[Style] 카드 라운드 22~26px, 버튼·입력 칸·칩 스타일 통일, 수입 파랑 · 지출 #F04452',
      '[Refactor] Icons.tsx 라인·듀오톤 SVG 도입 — 화면 이모지 제거, currentColor 사용',
      '[Feat] CategoryIcon — 지출 13종 아이콘·색상(lib/categories.ts), EntryList·CategoryBar·ExpenseCalendar 공용',
      '[UI] MoneyBag 브랜드 칩을 앱 아이콘과 같은 블루로, Login·LoadingScreen·SettingsView 동일 톤',
      '[Infra] 앱 아이콘 · favicon.svg · manifest.json · theme-color 갱신, about·privacy·terms Toss 톤',
      '[Docs] README · TECHNICAL_GUIDE 토큰 설명 갱신',
    ],
  },
  {
    version: 'v1.4.0',
    date: '2026-12-13',
    title: '공유 캘린더 동기화 · My Page 통합 · 첫 사용 안내',
    items: [
      '[Feat] Google 캘린더 목록 API(calendarList) — 내 캘린더·공유 캘린더 조회, calendar.readonly scope 추가',
      '[Feat] 일정 키 calendarId::eventId 분리(joinGcalId·splitGcalId), EventDialog 캘린더 선택·출처 표시',
      '[Feat] SettingsView 구글 캘린더 연동·해제(connectGoogleCalendar·markGcalReleased), ScheduleView gcal-banner',
      '[Feat] SettingsView 테스트 알림 — sendTestPush → push-notify test 모드({test:true,email})',
      '[UI] 푸시 스위치·로그아웃을 SettingsView로 이동, SidePanel은 화면 이동만',
      '[Feat] OnboardingDialog 첫 사용 안내 — 계정별 localStorage cb_onboarded_v1(lib/onboarding.ts)',
      '[UI] 서비스 소개·방침·약관을 InfoDialog 팝업으로(src/data/info.ts), 서랍 바닥 세로 메뉴',
      '[UI] 화면 가장자리 스와이프로 SidePanel 열기·닫기',
      '[Fix] 아이폰 상단 안전 영역(safe-area) 여백 조정',
      '[Feat] CategoryBar 접기·펼치기',
      '[Infra] CI 빌드에 VITE_VAPID_PUBLIC_KEY 주입',
    ],
  },
  {
    version: 'v1.3.0',
    date: '2026-12-13',
    title: '권한 · 공유 링크 · 일정관리 · PWA (Phase 3)',
    items: [
      '[Infra] supabase/phase3.sql — ledger_members.role check(owner·editor·viewer), profiles·ledger_share_links·push_subscriptions·calendar_events 시간 컬럼',
      '[Infra] RLS 정책 + RPC — is_ledger_member · can_edit_ledger · find_user_by_email · create_share_link · get_shared_ledger',
      '[Feat] 역할별 권한 — viewer 쓰기 차단(RLS), canWrite·isOwner 판정(lib/roles.ts)',
      '[Feat] 1시간 보기 링크 — create_share_link(60) → ?share= SharedView 읽기 전용, 만료 배지',
      '[Feat] ScheduleView 월간 달력 · EventDialog 일정 CRUD, lib/gcal.ts Google Calendar 양방향(calendar.events)',
      '[Feat] ExpenseCalendar — tx_date별 지출 합계, 날짜 선택 시 그 날 내역',
      '[Feat] 잔액이월 카테고리, RenameLedgerDialog 가계부 이름 변경',
      '[Infra] PWA manifest.json · sw.js(push·notificationclick), Web Push — push_subscriptions · Edge Function push-notify · Database Webhook',
      '[Feat] ConsentGate 동의 화면(이메일별 localStorage), LoadingScreen 진행 막대, about·privacy·terms 페이지',
      '[Feat] ChangelogDialog 변경이력 팝업 + src/data/changelog.ts',
      '[Docs] README · TECHNICAL_GUIDE 분리',
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026-12-13',
    title: 'Google 로그인 중심 전환 · 카테고리 비율 막대',
    items: [
      '[Feat] Google OAuth 로그인 중심 전환(signInWithGoogle), 이메일 코드 로그인은 보조로 유지',
      '[UI] CategoryDonut 제거 → CategoryBar 한 줄 비율 막대 + 범례(금액·비율)',
      '[Feat] 여행 카테고리 3종 — 숙박 · 항공·이동 · 투어·입장권 (lib/categories.ts)',
      '[UI] ☰ 스크롤 고정 플로팅 버튼, 헤더 초대·나가기 아이콘 버튼화, SidePanel 항목 축소',
      '[Refactor] 초대 폼을 SidePanel에서 InviteDialog로 분리',
      '[Fix] Google 로그인 취소·오류 메시지 한글화',
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-12-13',
    title: 'Supabase Auth · 다중 가계부 · 모바일 대시보드',
    items: [
      '[Feat] Supabase Auth 이메일 6자리 코드 로그인 — sendLoginCode · verifyLoginCode (Login)',
      '[Feat] 다중 가계부(ledgers·ledger_members) — 생성·전환, 멤버 초대(addMember)·나가기',
      '[Feat] Realtime — subscribeLedger가 postgres_changes 구독 후 내역·멤버 재조회',
      '[Feat] 내역 검색(searchEntries)·작성자 필터, CSV(BOM) 내보내기(lib/csv.ts)',
      '[Feat] 가족 일정 카드(CalendarCard) — calendar_events 조회, lib/holidays.ts 공휴일 표',
      '[UI] 모바일 세로 우선 레이아웃, SidePanel 도입, 라이트·다크 모드',
      '[UI] SummaryCard 한 카드로 통합 — 수입 대비 지출 진행률, MonthBar·커스텀 달력(토 파랑·일·공휴일 빨강)',
      '[Refactor] 입력 모달을 EntryForm + EditSheet로 분리 — 추가·수정 폼 공유',
      '[Docs] USER_GUIDE.md 분리',
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-13',
    title: 'React · TypeScript · Vite 전환 및 첫 배포',
    items: [
      '[Infra] React 18 · TypeScript · Vite 5 + Supabase(@supabase/supabase-js) 스택 구성',
      '[Feat] 내역 CRUD — budget_entries(tx_type·amount·tx_date·person·category·memo) 조회·저장·삭제(lib/entries.ts)',
      '[Feat] 요약 카드(수입·지출·잔액)·내역 목록·입력 모달 초기 구현 (현 SummaryCard·EntryList·EntryForm)',
      '[Feat] 개인별 비교·카테고리별 집계 초기 구현 (이후 CategoryBar로 대체)',
      '[Infra] 피클 미니앱 백엔드 pickle-backend/app.py 분리 — 웹과 같은 DB를 REST로 조회',
      '[Infra] .github/workflows/deploy.yml — main 푸시 시 tsc · vite build → GitHub Pages 배포',
      '[Infra] SHA-256 저장소 수동 체크아웃 — actions/checkout 대신 git init --object-format=sha256, actions/deploy-pages@v4',
      '[Docs] README 초기 작성',
    ],
  },
];
