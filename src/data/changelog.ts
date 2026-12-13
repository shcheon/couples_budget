/**
 * 앱이 보여 주는 변경이력. `public/changelog.json`과 같은 내용이다.
 * (화면은 네트워크 없이 이 값을 쓰고, JSON은 밖에서 읽어 가기 좋게 둔 사본)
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
    version: 'v1.3.0',
    date: '2026-12-13',
    title: '권한 · 공유 · 일정 · 지출 달력 · PWA',
    items: [
      '역할 분리 owner / editor / viewer — 초대 시 권한 선택, 만든 사람은 권한 변경·내보내기, 읽기 전용은 입력·수정·삭제·CSV 숨김(RLS 차단)',
      '이메일로 가입한 사람 이름 찾기(find_user_by_email)와 profiles 자동 저장',
      '1시간 임시 보기 링크 — + 위 공유 단추, ?share= 읽기 전용 화면, 남은 시간 배지와 만료 화면',
      '사이드 메뉴 3단(가계부 · 일정관리 · 설정)과 설정 화면(계정·푸시·약관)',
      '일정관리 — 월간 달력(토 파랑·일/공휴일 빨강+이름), 일정 추가·수정·삭제',
      'Google 캘린더 연결 후 양방향 동기화(calendar.events)',
      '대시보드 지출 달력 — 날짜별 지출 합계, 날짜를 누르면 그 날 내역만 보기',
      '수입 카테고리에 🔄 잔액이월 추가',
      '가계부 이름 바꾸기(제목 옆 ✏️)',
      '로딩 진행 막대와 화면 페이드, 첫 가계부 화면 깜빡임 제거',
      '헤더의 초대·나가기를 아이콘 단추로 정리',
      'PWA(홈 화면 추가)와 웹 푸시 — 설정 토글, push_subscriptions, Edge Function push-notify',
      '소개 페이지·개인정보처리방침·이용약관, 로그인 직후 동의 화면(이메일별 저장)',
      '서비스 이름을 함께 쓰는 공용 가계부로 정리, README·TECHNICAL_GUIDE·변경이력 화면',
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026-12-13',
    title: '카테고리 · 여행 · 로그인 정리',
    items: [
      '카테고리별 지출을 한 줄 비율 막대 + 범례로',
      '여행 카테고리 3종 추가 — 숙박 · 항공·이동 · 투어·입장권',
      '로그인 화면을 Google 로그인 중심으로 (보조: 이메일 링크·6자리 코드)',
      '☰ 를 스크롤해도 자리를 지키는 고정 버튼으로, 초대·나가기 정리',
      '취소된 Google 로그인·돌아온 오류 문구를 우리말로 다듬음',
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-12-13',
    title: '모바일 대시보드 · 달력',
    items: [
      '모바일 세로 우선 화면, 넓은 화면에서는 가운데 한 줄, 라이트/다크 모드',
      '수입·지출·잔액을 한 카드로 묶은 대시보드와 수입 대비 지출 진행률',
      '개인별 지출과 카테고리 도넛(이후 한 줄 막대로 대체)',
      '토=파랑, 일·공휴일=빨강 커스텀 달력, 요일·공휴일 이름',
      '내역 검색·작성자 필터·날짜 구분선, UTF-8(BOM) CSV 내보내기',
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-13',
    title: '첫 배포',
    items: [
      'React 18 + TypeScript + Vite 5 + Supabase(Postgres·RLS·Auth) 구조',
      '내역 추가·수정·삭제, 수입/지출·카테고리·메모',
      'GitHub Actions → GitHub Pages 배포 파이프라인(SHA-256 저장소 체크아웃)',
    ],
  },
];
