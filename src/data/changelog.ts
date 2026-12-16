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
