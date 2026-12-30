# 봉봉 아일랜드 · 구현 현황

> **계획 문서** `docs/BONGBONG_ISLAND_PHASES.md`
> **기획서** `docs/BONGBONG_ISLAND_GDD.md` (v3.15)
> 이 문서는 Phase별 구현 결과를 남기는 현황판이다. 작업을 맡은 AI는 시작 전 읽고, 끝난 뒤 반드시 갱신한다.

## 현재 상태

- **현재 Phase**: Phase 4 — 데이터구조·저장 · 🚀 배포됨 (실기기 확인 전)
- **다음 작업**: Phase 5 — 시간·자원 로직 (사용자 실기기 확인 뒤 착수)
- **마지막 갱신**: 2026-12-31, Phase 4 데이터구조·저장 구현·배포 확인

## 상태 표기 규칙

| 표기 | 의미 |
| --- | --- |
| ⬜ 대기 | 아직 시작 안 함 |
| 🔨 진행 중 | 작업 중 (담당과 시작일을 적는다) |
| 🟡 로컬 준비 | 코드는 됐지만 푸시 전 |
| 🚀 배포됨 | 푸시·배포 확인, 실기기 확인 전 |
| ✅ 확인됨 | 사용자가 실기기/화면에서 확인함 |
| ⛔ 막힘 | 막힌 이유와 필요한 결정을 적는다 |

## Phase별 현황

| Phase | 이름 | 상태 | 담당 | 완료일 | 커밋/버전 | 확인 방법 | 미검증·남은 것 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 화면 뼈대 | 🚀 배포됨 | 피클(백그라운드 작업) | 2026-12-30 | `46f9383` · `v2.1.12` | 타입체크·프로덕션 빌드 통과, Playwright 390×844 라이트/다크/사이드패널 37개 검사(하단 버튼 56px·가로 넘침 0·콘솔 오류 0), GitHub Actions run `52767669304` 배포 성공, 라이브 `https://shcheon.github.io/couples_budget/` HTTP 200 및 배포본 Playwright 재확인 | 실제 iPhone Safari 실기기 확인 (스크린샷 `downloads/bongbong-island-phase1/`) |
| 2 | 섬 화면 | 🚀 배포됨 | 피클(백그라운드 작업) | 2026-12-30 | `b2cc36b` · `v2.1.13` | 타입체크·프로덕션 빌드 통과, Playwright 390×844 55개 검사 통과(캔버스 390×695·상단 48/자원 36/하단 65·버튼 56px·가로 넘침 0·드래그/휠 줌/핀치/낮↔저녁 전환/리듀스드 모션/다크/en·ja·zh/콘솔 오류 0·헤드리스 60fps), GitHub Actions run `52774167725` 배포 성공, 라이브 `https://shcheon.github.io/couples_budget/` HTTP 200·`changelog.json` v2.1.13·배포본 Playwright 재확인 | 실제 iPhone Safari 실기기 확인(핀치 줌·터치 드래그 감도·프레임, 스크린샷 `downloads/bongbong-island-phase2/`) |
| 3 | 시트·팝업 화면 | 🚀 배포됨 | 피클(백그라운드 작업) | 2026-12-30 | `7142214` · `v2.1.14` | 타입체크·프로덕션 빌드 통과, Playwright 390×844 69개 검사 + 터치 7개 검사 통과(하단 버튼 4종 → 건설·직원·마케팅·확장 시트, 쇼트 탭으로 테이크아웃 카페 → 가게 관리 시트·드래그는 카메라 이동만, 미리보기 → 하루 정산·축제 배너·엔딩 성적표, 쓸어 닫기/바깥 탭/×/Esc, 1줄 토스트·2.4초 자동 닫힘, 라이트/다크, en·ja·zh, 가로 넘침 0·콘솔 오류 0), GitHub Actions run `52778445724` 배포 성공, 라이브 `https://shcheon.github.io/couples_budget/` HTTP 200·`changelog.json` v2.1.14·배포본 Playwright 재확인 | 실제 iPhone Safari 실기기 확인(카페 탭 감지·시트 쓸어 닫기 터치감·노치/홈 인디케이터 safe-area, 스크린샷 `downloads/bongbong-island-phase3/`) |
| 4 | 데이터구조·저장 | 🚀 배포됨 | 피클(백그라운드 작업) | 2026-12-31 | `e3e5f83` · `v2.1.15` | 타입체크·프로덕션 빌드 통과, Playwright 390×844 57개 검사 통과(초기 상태 봄 1일·06:00·500G·자재 30(목20·돌10)·온기 10·평판 3.0·12×12·카페 Lv.1·직원 1/3·재고 30/30칸, 시트가 실제 상태 읽음, 낮→저녁 저장·새로고침 유지·연속 토글 디바운스+pagehide flush, localStorage 값 변조(코인 777·봄 3일 09:30·카페 Lv.2) 새로고침 반영, 손상 JSON·미래 스키마·타입 오류 → 초기 상태 안전 복구·콘솔 오류 0, 새 게임(초기화) 확인 팝업 취소/초기화 → 500G·봄 1일·낮, 하단 버튼 56px·가로 넘침 0, en·ja·zh), GitHub Actions run `52782937404` 배포 성공, 라이브 `https://shcheon.github.io/couples_budget/` HTTP 200·`changelog.json` v2.1.15·배포본 Playwright 9개 재확인 | 실제 iPhone Safari 실기기 확인(새로고침 후 상태 유지·조명 토글·초기화 팝업 터치, 스크린샷 `downloads/bongbong-island-phase4/`) |
| 5 | 시간·자원 로직 | ⬜ 대기 |  |  |  | 시계·배속·일시정지·정산 |  |
| 6 | 손님 시뮬레이션 | ⬜ 대기 |  |  |  | 배 도착·대기줄·매출 |  |
| 7 | 건설·배치·확장 | ⬜ 대기 |  |  |  | 건물 짓기·길 깔기·섬 확장 |  |
| 8 | 가게 운영 | ⬜ 대기 |  |  |  | 직원·식자재·평판 변화 |  |
| 9 | 마케팅·미션·축제 | ⬜ 대기 |  |  |  | 광고 효과·축제·날씨 |  |
| 10 | 후반 콘텐츠 | ⬜ 대기 |  |  |  | 19종·군도·엔딩 |  |
| 11 | 사운드·연출·백업 | ⬜ 대기 |  |  |  | 소리·백업 복원 |  |
| 12 | 검수·밸런스 | ⬜ 대기 |  |  |  | 실기기 한 바퀴 플레이 |  |

## 작업 기록

새 기록은 맨 위에 추가한다. 한 Phase가 끝날 때마다 아래 양식으로 남긴다.

```text
### YYYY-MM-DD · Phase N 이름 · 상태
- 한 일:
- 확인한 것: (타입체크/빌드/배포/실기기 중 실제로 한 것만)
- 미검증:
- 다음 작업:
```

### 2026-12-31 · Phase 4 데이터구조·저장 · 🚀 배포됨
- 한 일: `src/lib/island/types.ts` · `initialState.ts` · `storage.ts` · `useIslandGame.ts` · `selectors.ts` 신규, `IslandView.tsx` · `IslandSheets.tsx` · `dummy.ts` · `src/index.css` · i18n 수정 — 게임 상태 타입(시간 day/season/year/minute/speed/paused/lighting · 자원 coin/wood/stone/steel/glass/warmth/reputation · 섬 level/width/height/tiles · 건물 · 직원 가게별 소속·스킬 3축 · 식자재 4등급·신선도 슬롯 · 평판·리뷰 로그 · 7일 가이드 미션 · 설정 lighting/reducedMotion/sound + 저장 레코드 `save_version`·`schema_version`·`updated_at`)과 GDD §3-2 초기 상태 팩토리: Lv.1 12×12 타일(모서리 물·모래 해변·잔디·부두→카페 돌길 8칸), 테이크아웃 카페 Lv.1 (5,3) 1×2 · 텐트 (3,5) 2×2 · 모닥불 (7,6) · 나무 부두 (5,11) 2×1(GDD §10-G ②), 카페 소속 직원 1명(스킬 Lv.1), 기본 식자재 30칸(기본 등급은 유통기한 없음 → 신선도 '없음'), 코인 500G·목재 20·돌 10·온기 10·평판 3.0, 봄 1일 06:00·일시정지·낮. localStorage `rb_bongbong_island_save` 에 상태 변경 즉시 저장(350ms 디바운스로 연속 변경 합침) + 10초 자동 저장 + `visibilitychange`/`pagehide`/언마운트 flush, `schema_version` 마이그레이션 자리·`save_version` 검증·상태 정규화, 손상 JSON·미래 스키마·타입 오류는 원본을 `rb_bongbong_island_save_corrupt` 에 남기고 초기 상태로 안전 복구(콘솔 오류 없음). 화면 더미 숫자 교체: 상단 바(봄 1일·06:00·1x), 자원 바(500G·자재 30·온기 10·평판 3.0), 12×12 배지, 카페·건설·직원·마케팅·확장 시트가 `IslandState` 에서 읽음(카페 Lv.1·★3.0·대기 0명·오늘 매출 0G·직원 스킬 Lv.1 3축·고용 800G·재고 30/30칸·기본 30·신선도 없음·리뷰 빈 상태, 확장 조건 ✓/✕ 실제 보유량 비교, 건설 '영업 중'·2막/3막 잠금 노트·마케팅 보유 코인 500G). 낮/저녁 토글은 `time.lighting`·`settings.lighting` 을 바꿔 저장되고 새로고침 후에도 유지. 미리보기 시트에 '새 게임(초기화)' 항목 + 확인 팝업(취소/초기화) → 확인 시 localStorage 초기화 후 초기 상태 복원·토스트 '새 게임을 시작했어요'. `dummy.ts` 에서 `ISLAND_STATE`·`CAFE` 더미 값 제거(GDD 정적 목록과 미리보기 견본만 유지). i18n en·ja·zh 24키 추가, 버전 `v2.1.15`, 체인지로그(3파일) 갱신. Phase 5+ 로직(시계 흐름·손님·매출·구매/고용/건설 차감·Supabase) 없음.
- 확인한 것: `npm run typecheck`·`npm run build` 통과. Playwright 390×844 57개 검사 통과(위 현황표의 항목 — 초기 상태·시트·조명 저장/새로고침 유지·연속 토글 디바운스+pagehide flush·localStorage 변조 반영(코인 777·봄 3일 09:30·카페 Lv.2 → 재고 30/45칸)·손상 JSON/미래 스키마/타입 오류/부분 상태 복구·초기화 확인 팝업 취소/확인·하단 버튼 56px·가로 넘침 0·en/ja/zh·콘솔 오류 0). GitHub Actions `52782937404`(Build·Deploy success) 후 라이브 HTTP 200·`changelog.json` v2.1.15, 배포본 Playwright 9개 재확인(사이드 패널 v2.1.15·초기 상태·조명 새로고침 유지·초기화·손상 복구·오류 0). 스크린샷 `downloads/bongbong-island-phase4/`(state·reset·after-reset·shop·expand·evening·live + `verify-report.json`, `verify-live-report.json`).
- 미검증: 실제 iPhone Safari 실기기 확인(조명 토글·새로고침 후 상태 유지, 초기화 팝업 터치감, 노치/홈 인디케이터 safe-area), 로그인 계정으로 island 진입(게스트 모드로만 검증).
- 다음 작업: 사용자 실기기 확인 후 Phase 5 — 시간·자원 로직.

### 2026-12-30 · Phase 3 시트·팝업 화면 · 🚀 배포됨
- 한 일: `src/components/IslandSheets.tsx` · `src/components/IslandOverlays.tsx` · `src/lib/island/dummy.ts` 신규, `IslandCanvas.tsx` · `src/lib/island/scene.ts` · `IslandView.tsx` · `src/index.css` 확장 — 기존 `DragSheet`(`swipeDownAnywhere`)를 그대로 쓴 바텀시트 6종(건설·직원·마케팅·확장·가게 관리·하루 정산)과 미리보기 시트. 건설은 `1막/2막/3막` 탭 + GDD §8-12 19종 가게·시설 비용(코인·목재·돌·강철·유리)·단가·처리시간·수용·주력 스킬 더미(지금 Lv.1 이라 2막 Lv.3·3막 Lv.5 잠금 표시, 시작 카페는 `영업 중`), 직원은 가게별 직원 1/3 · 스킬 3축(조리·속도·서비스) 10칸 게이지 · `80×n^1.6` 스킬업 비용(Lv.2 242G · 속도 Lv.3→4 735G) · 고용 800G, 마케팅은 전단지 300G·SNS 1,500G·인플루언서 5,000G·크루즈 제휴 25,000G 4채널 카드, 확장은 Lv.1 12×12 → Lv.2 16×16(500G·목재 30·돌 20) 조건 체크·새로 열리는 풍경·7단계 확장 로드맵(§3·§10-D, Lv.7 자재는 강철 1,200·유리 800). 가게 관리 시트는 `hitCafeWorld` 아이소메트릭 기둥 히트테스트 + 짧은 탭 판정(8px 미만·500ms 미만·한 손가락)으로 테이크아웃 카페를 탭해야 열림 — 드래그·핀치·휠 줌은 그대로 카메라 조작만 하고, 대기 2명·오늘 매출 1,240G · 직원 스킬 3축+고용 + · 재고 18/30칸 등급 4색 게이지 · 식자재 등급 구매(기본 8G·로컬 14G·프리미엄 28G·특산 55G) · 신선도 D-4 · 자동 발주 Lv.3 해금 칩 · 레벨업 320G · 리뷰 보기 더미 4건. 미리보기 버튼(캔버스 왼쪽 아래) → 하루 정산 시트(매출 8,420G·광고비 -1,500G·순이익 6,920G·리뷰 하이라이트 3건·다음 날 시작), 축제 배너(🌸 벚꽃야시장 · 21~22일 개최 · 재고 준비! · D-9 · 닫기), 엔딩 성적표 전체 화면(Lv.7 · ★4.8 · 누적 5,214명 · 목표 3개 · 뉴게임+ 시작). 액션 단추는 모두 `다음 단계에서 실제로 동작해요` 1줄 토스트(2.4초 자동 닫힘, 자원 바 아래 캔버스 상단)만 띄우고 실제 구매·고용·레벨업·코인 차감·저장·타이머 로직은 없다. i18n en·ja·zh 139키 추가, 버전 `v2.1.14`, 체인지로그(3파일) 갱신. Phase 4+ 기능(저장·시간·자원·손님·건설 로직·Supabase) 없음.
- 확인한 것: `npm run typecheck`·`npm run build` 통과. Playwright 390×844 69개 검사 통과(하단 버튼 56px 유지, 4개 시트 열기·닫기 — 바깥 탭·×·아래로 쓸어 닫기·Esc, 2막/3막 잠금 노트, 더미 액션 → 1줄 토스트·2.4초 자동 닫힘, 카페 쇼트 탭 → 가게 관리 시트·카페 위 드래그는 카메라만 이동, 미리보기 → 정산·축제 배너·엔딩, 엔딩 위 토스트 z-index, 다크 테마, en/ja/zh 번역·가로 넘침 0·시트 안쪽 넘침 0·콘솔 오류 0, 가게 관리 시트 높이 497px≈화면 59%). 터치 경로 7개 검사 통과(터치 탭 → 가게 관리, 터치 쓸어 닫기, 터치 드래그 → 시트 안 열고 카메라 이동, 하단 버튼 터치 → 건설 시트, 바깥 터치 닫기). GitHub Actions `52778445724`(Build·Deploy success) 후 라이브 HTTP 200·`changelog.json` v2.1.14, 배포본 Playwright 재확인(사이드 패널 v2.1.14·건설 시트 5카드·토스트·가게 관리 시트·정산·엔딩·가로 넘침 0·오류 0). 스크린샷 `downloads/bongbong-island-phase3/`(build/shop/shop-reviews/settle/ending/festival/staff/marketing/expand + dark + en·ja·zh + live) 및 `verify-report.json`.
- 미검증: 실제 iPhone Safari 실기기 확인(카페 쇼트 탭 감지·터치 드래그와의 구분, 시트 쓸어 닫기 감촉, 노치/홈 인디케이터 safe-area), 로그인 계정으로 island 진입(게스트 모드로 검증), 실제 손가락으로 스킬업·구매 버튼 연타 시 반응.
- 다음 작업: 사용자 실기기 확인 후 Phase 4 — 데이터구조·저장.

### 2026-12-30 · Phase 2 섬 화면 · 🚀 배포됨
- 한 일: `src/lib/island/{iso,scene,render}.ts` · `src/components/IslandCanvas.tsx` 신규 — Canvas 2D 아이소메트릭 12×12 시작 섬(잔디 체커·모래 해변·3단 흙 절벽·물가 거품/물결 고리·물속 그림자), 고정 배치 오브젝트(테이크아웃 카페 간판·차양·서비스 창·메뉴 포스터, 돔 텐트, 모닥불·장작·벤치, 나무 부두·등대, 돛단배, 깃돌 돌길, 나무·야자·소나무·덤불·꽃·바위·펜스·입간판·등롱·상자·쿨러), 작은 캐릭터 6명(서 있는 5명 + 돌길 왕복 1명). 드래그 이동·두 손가락 핀치 줌·PC 마우스 드래그/휠 줌·더블클릭 카메라 초기화(월드 경계 클램프, 줌 0.55~2.4, `touch-action: none`), 낮/저녁 조명 토글(노을 multiply 오버레이 + 하늘 노을 기운 + 카페 창문·모닥불·등롱·부두 등대·배 등롱 방사형 글로우). `IslandView` 플레이스홀더를 캔버스로 교체하고 우측 상단 조명 토글·좌측 하단 12×12 배지 추가, i18n en/ja/zh 6키(조명 전환·낮·저녁·테이크아웃 카페·섬 지도·섬 크기) 추가. requestAnimationFrame 언마운트 시 cancel, devicePixelRatio 2x 선명 렌더, prefers-reduced-motion 시 정지 프레임. 버전 `v2.1.13`, 체인지로그(3파일) 갱신. Phase 3+ 기능(시트·손님 로직·건설·저장·Supabase) 없음.
- 확인한 것: `npm run typecheck`·`npm run build` 통과. Playwright 390×844 55개 검사 통과(캔버스 390×695·상단 48px·자원 36px·하단 바 65px·버튼 4개 56px·가로 넘침 0·세로 넘침 0·dpr 2x 백킹스토어 780px·드래그 시 camX/화면 변화·경계 클램프·휠 줌·핀치 줌·줌 0.55~2.4 클램프·더블클릭 초기화·낮↔저녁 전환 시 밝기/화소 변화·리듀스드 모션 정지 프레임·다크 테마·en/ja/zh 라벨·island 이탈 시 캔버스 정리·콘솔 오류 0·헤드리스 rAF 평균 16.67ms≈60fps). GitHub Actions `52774167725`(Build·Deploy success) 후 라이브 HTTP 200·`changelog.json` v2.1.13, 배포본 Playwright 재확인(메뉴 진입·v2.1.13·캔버스 390×695·하단 버튼 56px·가로 넘침 0·조명 전환·줌·오류 0). 스크린샷 4장 `downloads/bongbong-island-phase2/`(day/evening/zoomed/dark) + `verify-report.json`.
- 미검증: 실제 iPhone Safari 실기기 확인(두 손가락 핀치 줌·터치 드래그 감도·프레임·노치/홈 인디케이터 safe-area), 로그인 계정으로 island 진입(게스트 모드로 검증), 실제 GPU 기기에서의 장시간 프레임(헤드리스 측정만 함).
- 다음 작업: 사용자 실기기 확인 후 Phase 3 — 시트·팝업 화면.

### 2026-12-30 · Phase 1 화면 뼈대 · 🚀 배포됨
- 한 일: `src/components/IslandView.tsx` 신규 — 상단 바 48px(☰·'봄 12일'·14:30·▶1x/2x/4x 더미), 자원 바 36px(코인 12,480·자재 320·온기 86·평판 4.8 더미), 섬 캔버스 플레이스홀더, 하단 액션 바 65px(건설·직원·마케팅·확장 버튼 56px, Phase 1 무동작). SidePanel에 '봉봉 아일랜드' 메뉴 추가(IconIsland), AppView `island` + lazyWithRetry(loadIslandView) + 세션 복원·idle 프리로드, island 화면에서 리치봉봉 머리·배너 숨기고 `.app.is-island` 전체 높이 레이아웃, 라이트/다크 토큰 대응, i18n en/ja/zh 16키 추가. 버전 `v2.1.12`, 체인지로그(3파일) 갱신.
- 확인한 것: `npm run typecheck`·`npm run build` 통과. Playwright 390×844로 라이트/다크/사이드패널 + en/ja/zh 스모크 37개 검사 통과(상단 48px·자원 36px·하단 바 65px·버튼 4개 모두 56px·가로 넘침 0·세로 넘침 0·콘솔 오류 0·새로고침 후 `island` 유지). GitHub Actions `52767669304`(Build·Deploy success) 후 라이브 HTTP 200, `changelog.json` v2.1.12 확인, 배포본 Playwright 재확인(메뉴 진입·버튼 56px·가로 넘침 0·오류 0).
- 미검증: 실제 iPhone Safari 실기기 확인(노치·홈 인디케이터 safe-area, 드로어 터치감), 로그인 계정으로 island 진입하는 흐름(게스트 모드로 검증).
- 다음 작업: 사용자 실기기 확인 후 Phase 2 — 섬 화면.

### 2026-12-30 · 문서 준비 · 완료
- 한 일: 기획서 v3.15 기준으로 Phase 1~12 계획 문서와 이 현황 문서를 만들었다. 화면 먼저, 로직·데이터구조·이벤트는 뒤 Phase로 나눴다.
- 확인한 것: 문서 작성만 했다. 앱 코드·버전은 바꾸지 않았다.
- 미검증: 실제 구현 없음.
- 다음 작업: Phase 1 — 화면 뼈대.
