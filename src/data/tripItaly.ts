/**
 * 여행계획 「🇮🇹 이탈리아 여행 (12박 13일)」 샘플 목업 데이터.
 *
 * 승현 님 노션의 `[25.06.05(목)] 이탈리아 여행 (12박 13일)` 페이지(일정·TodoList·항공편·교통편·
 * 숙소·쇼핑 리스트·💰지출내역 19건)를 화면용 샘플로 옮긴 것이다.
 * DB 연동(v1.18.62~)에서는 이 샘플이 그대로 여행 DB 행으로 올라간다.
 */

export type TripTag = '이동' | '관광' | '식사' | '쇼핑' | '기타';
export type TripState = '예약완료' | '예약필요' | '미정';

export interface TripScheduleItem {
  /** 시작 시간 — 비어 있으면 종일/시간 미정 */
  time?: string;
  /** 종료 시간 — 있을 때만 `시작 - 종료` 로 붙는다 */
  endTime?: string;
  tag: TripTag;
  title: string;
  memo?: string;
  state: TripState;
}

export interface TripDay {
  day: number;
  /** YYYY-MM-DD */
  date: string;
  /** 2025.06.05 (목) */
  dateText: string;
  /** 일차 칩의 짧은 이름 */
  label: string;
  /** 그날의 주제 */
  title: string;
  items: TripScheduleItem[];
}

export interface TripCheckItem {
  id: string;
  label: string;
  done: boolean;
  note?: string;
}

export interface TripCheckGroup {
  key: string;
  emoji: string;
  title: string;
  items: TripCheckItem[];
}

export interface TripBookCard {
  key: string;
  emoji: string;
  title: string;
  state: string;
  rows: { label: string; lines: string[] }[];
  /** 카드 머리 금액 — 렌트카처럼 편별 금액이 없는 카드의 총액 (v1.18.84) */
  amount?: number;
  /** 항공편은 편별 블록으로 그린다 — `가는 편 · 항공사` / 구간 + 일시 / 메모 (v1.17.2) */
  legs?: {
    dir?: string;
    carrier: string;
    route?: string;
    departAt?: string;
    arriveAt?: string;
    memo?: string;
    amount?: number;
    amountNote?: string;
  }[];
}

/** 🚌 교통 탭의 카드 — 예약 카드와 같은 모양(제목 · 상태 · 라벨/줄 묶음)을 쓴다. */
export type TripTransportGroup = TripBookCard;

export interface TripStay {
  name: string;
  /** 주소 (v1.17.2 — `위치` 에서 이름을 바꿈) */
  area: string;
  /** 숙박일 — `3박` */
  nights: string;
  /** 숙박일정 — `06.05~06.08` (v1.17.2) */
  dates: string;
  checkIn?: string;
  checkOut?: string;
  memo?: string;
  price: number;
}

export interface TripFood {
  name: string;
  meta: string;
}

export interface TripShopItem {
  id: string;
  label: string;
}

export interface TripCostCategory {
  label: string;
  emoji: string;
  amount: number;
}

export interface TripCostItem {
  /** DB 행 id 에 쓰는 안정적인 키 — 순서를 바꿔도 옛 행이 남지 않는다 */
  id: string;
  title: string;
  meta: string;
  amount: number;
  /** 노션 결제일자 (YYYY-MM-DD) */
  date: string;
  person: string;
}

/** 일비 한 줄 — 노션 지출내역에서 현지 지출로 분류한 건 */
export interface TripDailyItem {
  id: string;
  /** MM.DD 표시 날짜 */
  date: string;
  /** 노션 결제일자 (YYYY-MM-DD) */
  isoDate: string;
  name: string;
  /** 일비 카테고리 (가계부 분류 이름) */
  category: string;
  person: string;
  amount: number;
  memo?: string;
}

export const TRIP_ITALY = {
  /** 여행마다 따로 저장할 때 쓰는 키 — 함께 보는 사람은 `rb_trip_mates_<id>` 로 남긴다 */
  id: 'italy-2025',
  emoji: '🇮🇹',
  name: '이탈리아 여행 (12박 13일)',
  /** YYYY-MM-DD */
  start: '2025-06-05',
  end: '2025-06-17',
  nights: 12,
  days: 13,
  dateText: '2025.06.05(목) ~ 06.17(화) · 12박 13일',
  route: '로마 → 토스카나 → 피사·피렌체 → 돌로미티 → 베네치아',
  /** 화면에 붙이는 안내 */
  note: '노션의 이탈리아 여행 기록(2025.06)을 샘플 목업으로 옮겼어요.',
  overview: '로마 → 토스카나(사이프러스 가로수길·농막체험) → 피사 → 피렌체 → 돌로미티 → 베네치아. 2025.06.05 인천 출발, 06.17 베네치아에서 귀국해 06.18 입국.',
} as const;

/* ───────────── 📅 일정 — 13일 ───────────── */
export const TRIP_ITALY_DAYS: TripDay[] = [
  {
    day: 1,
    date: '2025-06-05',
    dateText: '2025.06.05 (목)',
    label: '로마 도착',
    title: '로마 도착',
    items: [
      {
        time: '12:20',
        endTime: '18:30',
        tag: '이동',
        title: '인천(ICN) 출발 → 로마 다빈치(FCO) 도착',
        memo: '아시아나항공 · 2인 · 로마 현지 18:30 도착',
        state: '예약완료',
      },
      { tag: '이동', title: '택시로 Pigneto 숙소 이동', memo: '공식 택시 정액 50~55유로 · 수하물 포함', state: '미정' },
      { tag: '식사', title: '숙소 근처 식당 · Coop/Conad 마트 장보기', memo: '마트에서 식료품 사서 저녁 해결도 가능', state: '미정' },
    ],
  },
  {
    day: 2,
    date: '2025-06-06',
    dateText: '2025.06.06 (금)',
    label: '로마 시내',
    title: '로마 시내',
    items: [
      { tag: '식사', title: 'BAR AL CAFFE ROMANO 브런치', memo: '아침 · 06:00 오픈', state: '미정' },
      { tag: '관광', title: '트레비 분수', memo: '사람이 많으니 이른 시간에', state: '미정' },
      { tag: '쇼핑', title: '가죽공방(라 셀라 로마) · 리나센테 백화점 식품관', memo: '올리브유 · 발사믹 · 치즈', state: '미정' },
      { tag: '식사', title: '지올리띠 젤라또', memo: '로마 3대 젤라또', state: '미정' },
      { tag: '관광', title: '나보나 광장', state: '미정' },
      { tag: '관광', title: '판테온', memo: '안에 구경하려면 사전 예약 필수', state: '예약필요' },
      { tag: '관광', title: '산티냐치오 교회', memo: '밤에 분위기 좋음', state: '미정' },
      { tag: '식사', title: '타짜 노로 커피 · Two Sizes 티라미수', memo: '로마 3대 커피 · 티라미수', state: '미정' },
      { tag: '관광', title: '스페인 광장 · 포폴로 광장 · 핀초언덕', memo: '일몰 · 버스킹 · 산책', state: '미정' },
      { tag: '식사', title: 'XiangYueGe 香悦阁 저녁', memo: '로마 중식', state: '미정' },
    ],
  },
  {
    day: 3,
    date: '2025-06-07',
    dateText: '2025.06.07 (토)',
    label: '바티칸·콜로세움',
    title: '바티칸 · 콜로세움',
    items: [
      { time: '08:30', tag: '관광', title: '콜로세움 & 포로로마노 가이드 투어', memo: '예약 확정 · 집결지로 사전 이동', state: '예약완료' },
      { tag: '식사', title: 'La Nuova Piazzetta', memo: '점심', state: '미정' },
      { tag: '관광', title: '성 베드로 대성당 · 시스티나성당', memo: '무료 · 10시 이후는 줄이 길어 일찍', state: '미정' },
      { tag: '식사', title: '올드브릿지 젤라또', memo: '로마 3대 젤라또', state: '미정' },
      { tag: '관광', title: '바티칸 미술관 외관 · 주변 둘러보기', memo: '이번엔 입장 없음', state: '미정' },
      { tag: '관광', title: 'via dei fori imperiali (일몰) · 콜로세움 야경', memo: '일몰 때 버스킹 · 야경 산책', state: '미정' },
    ],
  },
  {
    day: 4,
    date: '2025-06-08',
    dateText: '2025.06.08 (일)',
    label: '토스카나',
    title: '토스카나 이동',
    items: [
      { time: '10:00', tag: '이동', title: '로마 테르미니역 Sicily by Car 렌트 픽업', memo: '쿠프라 포멘터 또는 동급 SUV · 바우처 제시', state: '예약완료' },
      { tag: '관광', title: '사투르니아 온천', memo: '무료 유황 온천 · 수영복·수건 챙기기', state: '미정' },
      { tag: '관광', title: '포지오 코빌리 · 피엔차', memo: '사이프러스 가로수길 · 농막체험 · 로미오와 줄리엣 촬영지', state: '미정' },
      { time: '15:00', tag: '이동', title: '토스카나 숙소 체크인', memo: '1박 · 체크인 15:00~22:00 / 아웃 10:00', state: '예약완료' },
    ],
  },
  {
    day: 5,
    date: '2025-06-09',
    dateText: '2025.06.09 (월)',
    label: '피사·피렌체',
    title: '피사 · 피렌체',
    items: [
      { tag: '이동', title: '토스카나 → 피사 → 피렌체', memo: '시에나 잠깐 들를 수 있는지 확인', state: '미정' },
      { tag: '관광', title: '피사 · 키스해링 벽화 투토몬도', state: '미정' },
      { tag: '관광', title: '마나롤라', memo: '피사 → 마나롤라 → 피렌체 동선', state: '미정' },
      { tag: '식사', title: '피렌체 중앙시장', memo: '1층 식재료 · 2층 곱창버거·수육버거', state: '미정' },
      { tag: '식사', title: '카페 질리', memo: '300년 전통 · 티라미수 · 오키오 디 부에', state: '미정' },
      { time: '15:00', tag: '이동', title: '피렌체 숙소 체크인', memo: '2박 · 체크인 15:00 / 아웃 11:00', state: '예약완료' },
    ],
  },
  {
    day: 6,
    date: '2025-06-10',
    dateText: '2025.06.10 (화)',
    label: '피렌체',
    title: '피렌체',
    items: [
      { tag: '관광', title: '두오모(피렌체 대성당) · 종탑', memo: '쿠폴라 전망대 · 종탑 전망이 더 좋음', state: '미정' },
      { tag: '관광', title: '레푸블리카 광장 · 시뇨리아 광장 · 베키오 다리', memo: '우피치 미술관은 입장 없음', state: '미정' },
      { time: '17:30', tag: '식사', title: '티본스테이크 · Trattoria Dall\'Oste', memo: '17:30 예약', state: '예약완료' },
      { tag: '관광', title: '미켈란젤로 광장', memo: '일몰 20:00', state: '미정' },
    ],
  },
  {
    day: 7,
    date: '2025-06-11',
    dateText: '2025.06.11 (수)',
    label: '돌로미티 서부',
    title: '돌로미티 서부로 이동',
    items: [
      { tag: '관광', title: '숙소 추천 와인농장 · 주변 구경', state: '미정' },
      { tag: '이동', title: '피렌체 → 돌로미티 서부', state: '미정' },
      { tag: '쇼핑', title: '볼차노 Interspar 장보기', memo: '돌로미티 먹거리 구매', state: '미정' },
      { time: '14:00', tag: '이동', title: '돌로미티 서부 숙소 체크인', memo: '3박 · 체크인 14:00 / 아웃 09:00 · 관광세 현장결제', state: '예약완료' },
    ],
  },
  {
    day: 8,
    date: '2025-06-12',
    dateText: '2025.06.12 (목)',
    label: '세이저 알름',
    title: '돌로미티 서부 ① — 알페 디 시우스 · 세체다',
    items: [
      { tag: '관광', title: '알페 디 시우스(세이저 알름)', memo: '오전 · 리프트 타고 평지 트래킹', state: '미정' },
      { tag: '식사', title: '오르티세이 마을 점심', state: '미정' },
      { tag: '관광', title: '세체다', memo: '오후 · 케이블카 · 내리막 트래킹', state: '미정' },
      { tag: '관광', title: '발 디 푸네스', memo: '산타 막달레나 마을 산책', state: '미정' },
    ],
  },
  {
    day: 9,
    date: '2025-06-13',
    dateText: '2025.06.13 (금)',
    label: '카레짜·포르도이',
    title: '돌로미티 서부 ② — 카레짜 호수 · 사스 포르도이',
    items: [
      { tag: '관광', title: '카레짜 호수 · 로젠가르텐봉', state: '미정' },
      { tag: '관광', title: '사스 포르도이', memo: '케이블카 타고 정상 전망', state: '미정' },
      { tag: '관광', title: '사쏘룽고', memo: '케이블카 타고 전망 구경', state: '미정' },
    ],
  },
  {
    day: 10,
    date: '2025-06-14',
    dateText: '2025.06.14 (토)',
    label: '돌로미티 동부',
    title: '돌로미티 동부로 이동',
    items: [
      { tag: '이동', title: '돌로미티 서부 → 동부 숙소', state: '미정' },
      { tag: '관광', title: '라가주오이 산장 · 팔자레고 트래킹', memo: '토파나 산이 보이는 봉우리', state: '미정' },
      { tag: '관광', title: '친퀘토리', memo: '케이블카 · 5개 봉우리', state: '미정' },
      { tag: '쇼핑', title: '코르티나 담페초', memo: '마을 구경 · 먹을거리 장보기', state: '미정' },
      { time: '15:00', tag: '이동', title: '돌로미티 동부 숙소 체크인', memo: '3박 · 체크인 15:00 / 아웃 10:00', state: '예약완료' },
    ],
  },
  {
    day: 11,
    date: '2025-06-15',
    dateText: '2025.06.15 (일)',
    label: '미주리나·트레치매',
    title: '돌로미티 동부 ① — 미주리나 호수 · 트레치매',
    items: [
      { tag: '관광', title: '미주리나 호수', state: '미정' },
      { tag: '관광', title: '트레치매', memo: '101·105번 코스 · 약 4시간 30분', state: '미정' },
      { tag: '식사', title: '점심 도시락', state: '미정' },
    ],
  },
  {
    day: 12,
    date: '2025-06-16',
    dateText: '2025.06.16 (월)',
    label: '브라이에스·토파나',
    title: '돌로미티 동부 ② — 브라이에스 호수 · 토파나',
    items: [
      { tag: '관광', title: '브라이에스 호수', memo: '나룻배 1시간 35유로 · 호수 주변 산책', state: '미정' },
      { tag: '관광', title: '도비아코 호수', memo: '무료 주차', state: '미정' },
      { tag: '관광', title: '토파나', memo: '케이블카 타고 정상 전망', state: '미정' },
    ],
  },
  {
    day: 13,
    date: '2025-06-17',
    dateText: '2025.06.17 (화)',
    label: '베네치아 귀국',
    title: '베네치아로 이동 · 귀국',
    items: [
      { time: '10:00', tag: '이동', title: '베네치아 마르코폴로 공항 렌트 반납', memo: 'Sicily by Car · P1 3층 · 터미널까지 400m 도보', state: '예약완료' },
      {
        tag: '이동',
        title: '베네치아(VCE) 출발 → 인천(ICN) 도착',
        memo: '루프트한자 · 경유 1시간 30분 · 약 13시간 30분 · 06.18(수) 입국',
        state: '예약완료',
      },
    ],
  },
];

/* ───────────── ✅ 체크 — 노션 TodoList 15개 중 13개 완료 ───────────── */
export const TRIP_ITALY_CHECKS: TripCheckGroup[] = [
  {
    key: 'book',
    emoji: '📌',
    title: '예약 · 티켓',
    items: [
      { id: 'rent', label: '렌트카 예약', done: true, note: 'Sicily by Car' },
      { id: 'voucher', label: '렌트카 바우처 인쇄', done: true },
      { id: 'return-flight', label: '귀국 항공편 예매 (베네치아 → 인천)', done: true, note: '루프트한자' },
      { id: 'colosseum', label: '유적지 입장권 사전 구매 · 콜로세움 가이드 투어', done: true, note: '예약 확정' },
      { id: 'insurance', label: '여행자보험 가입', done: true, note: '카카오페이 · 29,780원(3명)' },
    ],
  },
  {
    key: 'money',
    emoji: '💳',
    title: '환전 · 통신',
    items: [
      { id: 'cash', label: '유로 현금 환전 신청', done: true, note: '600유로' },
      { id: 'wallet', label: '트래블월렛 유로 환전 신청', done: true },
      { id: 'usim', label: '모바일 USIM 신청', done: true, note: '승현 1GB · 세린 2GB · 12박' },
    ],
  },
  {
    key: 'pack',
    emoji: '🎒',
    title: '준비물',
    items: [
      { id: 'license', label: '국제운전면허증 발급', done: true },
      { id: 'supplies', label: '여행용 생필품(샤워기필터) & 의약품 & 식품 준비', done: true },
      { id: 'lock', label: '휴대용 자물쇠 구비', done: true },
      { id: 'holder', label: '스마트폰 차량 거치대 구매', done: true },
      { id: 'camera', label: '캐논 카메라 사진 백업하기', done: true },
      { id: 'passport', label: '여권 & 신분증 · 국제면허증', done: true },
      { id: 'clothes', label: '잠옷 · 속옷 · 양말 · 외출복 · 수영복', done: true },
      { id: 'toiletries', label: '세면도구 · 샤워타올 · 수건', done: true },
      { id: 'medicine', label: '의약품 (소화제 · 해열제 · 지사제 · 감기약 · 비타민)', done: true },
      { id: 'food-pack', label: '음식 (라면 · 햇반 · 누룽지 · 고추참치 · 김)', done: true },
      { id: 'dryer', label: '다이슨 드라이기', done: false },
      { id: 'skincare', label: '로션 · 선크림', done: false },
      { id: 'chargers', label: '폰/워치 충전기 · 보조배터리', done: false },
      { id: 'laptop', label: '노트북 & 충전기 & 외장하드', done: false },
    ],
  },
  {
    key: 'last',
    emoji: '📝',
    title: '출발 전 마무리',
    items: [
      { id: 'youtube', label: '유튜브 뮤직 오프라인 저장해두기', done: false },
      { id: 'plan', label: '세부 여행 계획 수립 (로마 · 토스카나 · 피사 · 피렌체)', done: false },
    ],
  },
];

/* ───────────── 🚌 교통 — 항공 · 렌트 · 공항/시내 이동 · 운전 팁 ───────────── */
export const TRIP_ITALY_TRANSPORT: TripTransportGroup[] = [
  {
    key: 'flight',
    emoji: '✈️',
    title: 'ICN → FCO',
    state: '예약완료',
    /* v1.17.2 — 가는 편 / 오는 편 두 블록, 왕복 총액은 가는 편 줄에 한 번(오는 편은 `(가는편 요금 포함)`) */
    legs: [
      {
        dir: '가는 편',
        carrier: '아시아나항공',
        route: 'ICN → FCO',
        departAt: '2025-06-05 12:20',
        arriveAt: '2025-06-05 18:30',
        memo: '2인 · 수화물 포함',
        amount: 3955548,
      },
      {
        dir: '오는 편',
        carrier: '루프트한자',
        route: 'VCE → ICN',
        departAt: '2025-06-17 10:00',
        arriveAt: '2025-06-18 08:30',
        memo: '경유 1시간 30분 · 약 13시간 30분',
        amountNote: '(가는편 요금 포함)',
      },
    ],
    rows: [],
  },
  {
    key: 'car',
    emoji: '🚘',
    title: 'Sicily by Car',
    state: '예약완료',
    amount: 1244437,
    rows: [
      { label: '차량', lines: ['쿠프라 포멘터 또는 동급 SUV · 9일'] },
      { label: '픽업', lines: ['2025-06-08 10:00 · 로마 테르미니역', 'Via G. Giolitti 34, Rent a Car Hall'] },
      { label: '반납', lines: ['2025-06-17 10:00 · 베네치아 마르코폴로 공항', 'P1 3층 · 반납 후 터미널까지 400m 도보'] },
      { label: '메모', lines: ['선결제 867,600원 + 현장 376,837원', '준비물: 국제운전면허증 · 렌트카 바우처 인쇄본'] },
    ],
  },
  {
    key: 'airport-taxi',
    emoji: '🚕',
    title: '택시',
    state: '미정',
    rows: [
      {
        label: '메모',
        lines: [
          '로마 공항 → 숙소',
          '택시: 공식 택시 정액 50~55유로 · 수하물 포함 · Official Taxi Pickup Point에서 탑승',
          '기차: 레오나르도 익스프레스 1인 14유로 · 평일 15분 · 주말 30분 간격',
        ],
      },
    ],
  },
];

/* ───────────── 🎟️ 예약 — 사전 예약 3건 (+ 아래 숙소 리스트 5곳) ───────────── */
export const TRIP_ITALY_RESERVATIONS: TripBookCard[] = [
  {
    key: 'colosseum',
    emoji: '🎟️',
    title: '콜로세움 & 포로로마노 가이드 투어',
    state: '예약완료',
    rows: [
      { label: '일시', lines: ['6/7(토) 08:30 · 집결지로 사전 이동'] },
      { label: '요금', lines: ['1인 50,000원 · 합계 150,000원'] },
      { label: '준비', lines: ['입장권 사전 구매 완료 · 예약 확정'] },
    ],
  },
  {
    key: 'pantheon',
    emoji: '🏛️',
    title: '판테온',
    state: '예약필요',
    rows: [
      { label: '일시', lines: ['6/6(금) 로마 시내 일정 중'] },
      { label: '안내', lines: ['안에 들어가 보려면 사전 예약 필수'] },
    ],
  },
  {
    key: 'dinner',
    emoji: '🥩',
    title: "Trattoria Dall'Oste 티본스테이크",
    state: '예약완료',
    rows: [
      { label: '일시', lines: ['6/10(화) 17:30 · 피렌체'] },
    ],
  },
];

export const TRIP_ITALY_STAYS: TripStay[] = [
  {
    name: '로마 · Pigneto',
    area: 'Piazzale Prenestino, 23 Int 5, 로마 00176',
    nights: '3박',
    dates: '2025-06-05 ~ 2025-06-08',
    checkIn: '14:00',
    checkOut: '11:00',
    memo: '노상 무료 주차',
    price: 692088,
  },
  {
    name: '토스카나 · 부온콘벤토',
    area: 'Podere Cunina di Sotto 82/C, 부온콘벤토 53022',
    nights: '1박',
    dates: '2025-06-08 ~ 2025-06-09',
    checkIn: '15:00',
    checkOut: '10:00',
    memo: '셀프 체크인',
    price: 246279,
  },
  {
    name: '피렌체 · Bagno A Ripoli',
    area: 'Via Roma, 478, Bagno A Ripoli 50012',
    nights: '2박',
    dates: '2025-06-09 ~ 2025-06-11',
    checkIn: '15:00',
    checkOut: '11:00',
    memo: '주변 공영 주차 무료',
    price: 405214,
  },
  {
    name: '돌로미티 서부 · Rio di Pusteria',
    area: 'Via Montana, 21, Rio di Pusteria 39037',
    nights: '3박',
    dates: '2025-06-11 ~ 2025-06-14',
    checkIn: '14:00',
    checkOut: '09:00',
    memo: '관광세 현장결제 (2.1유로/인/박)',
    price: 572433,
  },
  {
    name: '돌로미티 동부 · Tai di Cadore',
    area: 'Via XXIV Maggio, 25, Tai di Cadore 32044',
    nights: '3박',
    dates: '2025-06-14 ~ 2025-06-17',
    checkIn: '15:00',
    checkOut: '10:00',
    memo: '건물 내 무료 주차',
    price: 725837,
  },
];

/* ───────────── 🍽️ 맛집·카페 (일정 타임라인의 식사 항목으로도 들어 있다) ───────────── */
export const TRIP_ITALY_FOODS: TripFood[] = [
  { name: '지올리띠 젤라또', meta: '로마 · 3대 젤라또' },
  { name: '올드브릿지 젤라또', meta: '바티칸 근처 · 3대 젤라또' },
  { name: '타짜 노로 커피', meta: '로마 · 3대 커피' },
  { name: 'Two Sizes', meta: '로마 · 티라미수' },
  { name: 'BAR AL CAFFE ROMANO', meta: '로마 · 브런치 · 06:00 오픈' },
  { name: 'La Nuova Piazzetta', meta: '콜로세움 근처 · 점심' },
  { name: 'XiangYueGe 香悦阁', meta: '로마 · 중식 저녁' },
];

export const TRIP_ITALY_SHOPS: TripShopItem[] = [
  { id: 'olive-oil', label: '올리브유' },
  { id: 'balsamic', label: '발사믹 식초 (리나센테 백화점 식품관)' },
  { id: 'wine', label: '와인' },
  { id: 'snack', label: '과자' },
  { id: 'leather', label: '가죽공방 — 라 셀라 로마' },
  { id: 'grocery-0608', label: '6/8 장보기 — 빵 · 우유 · 올리브유 · 고기 · 파스타면/소스 · 과자' },
];

/* ───────────── 💰 지출 — 노션 지출내역 19건 ─────────────
 * 나눈 기준: 항공·렌트·주차·숙소·사전 예약 관광·보험·USIM 은 경비(15건),
 * 노션에서 `경비` 태그로 현지에서 쓰는 돈으로 잡은 환전·충전·슈퍼썸머 카드는
 * 일비(4건). 노션에 식비 행은 따로 없고, 환전한 돈이 곧 현지 지출 재원이다.
 * 승현 충전 비고의 스테이크·주유·택시·입장권은 그 충전금 사용 내역이라
 * 따로 더하면 중복이라 메모로만 남긴다. */
export const TRIP_ITALY_COST_CATEGORIES: TripCostCategory[] = [
  { label: '항공', emoji: '✈️', amount: 3955548 },
  { label: '숙소', emoji: '🏨', amount: 2641851 },
  { label: '교통·렌트', emoji: '🚘', amount: 1303437 },
  { label: '관광', emoji: '🎫', amount: 150000 },
  { label: '통신·보험', emoji: '📱', amount: 58850 },
];

export const TRIP_ITALY_COST_ITEMS: TripCostItem[] = [
  { id: 'flight-out-seunghyun', title: '항공권 인천 → 로마 · 승현', meta: '항공 · 아시아나항공', amount: 954600, date: '2025-06-05', person: '승현' },
  { id: 'flight-out-serin', title: '항공권 인천 → 로마 · 세린', meta: '항공 · 아시아나항공', amount: 954600, date: '2025-06-05', person: '세린' },
  { id: 'flight-back-seunghyun', title: '항공권 베네치아 → 인천 · 승현', meta: '항공 · 루프트한자', amount: 1023174, date: '2025-05-10', person: '승현' },
  { id: 'flight-back-serin', title: '항공권 베네치아 → 인천 · 세린', meta: '항공 · 루프트한자', amount: 1023174, date: '2025-05-10', person: '세린' },
  { id: 'rental-prepaid', title: '렌트카 9일 선결제', meta: '교통 · 클룩', amount: 867600, date: '2025-06-05', person: '공용' },
  { id: 'rental-onsite', title: '렌트카 현장결제', meta: '교통 · Sicily by Car', amount: 376837, date: '2025-06-19', person: '공용' },
  { id: 'airport-parking', title: '인천공항 주차비 (13일)', meta: '교통', amount: 59000, date: '2025-06-18', person: '공용' },
  { id: 'stay-rome', title: '로마 숙소 3박', meta: '숙소 · Pigneto', amount: 692088, date: '2025-06-05', person: '공용' },
  { id: 'stay-tuscany', title: '토스카나 숙소 1박', meta: '숙소 · 부온콘벤토', amount: 246279, date: '2025-06-05', person: '공용' },
  { id: 'stay-florence', title: '피렌체 숙소 2박', meta: '숙소 · Bagno a Ripoli', amount: 405214, date: '2025-06-05', person: '공용' },
  { id: 'stay-dolomites-west', title: '돌로미티 서부 숙소 3박', meta: '숙소 · Rio di Pusteria', amount: 572433, date: '2025-06-05', person: '공용' },
  { id: 'stay-dolomites-east', title: '돌로미티 동부 숙소 3박', meta: '숙소 · Tai di Cadore', amount: 725837, date: '2025-06-05', person: '공용' },
  { id: 'colosseum-tour', title: '콜로세움&포로로마노 가이드 투어', meta: '관광 · 1인 50,000원', amount: 150000, date: '2025-06-05', person: '공용' },
  { id: 'insurance', title: '여행자보험 (3명)', meta: '통신·보험 · 카카오페이', amount: 29780, date: '2025-06-05', person: '공용' },
  { id: 'usim', title: 'USIM (12일, 2명)', meta: '통신·보험 · 1GB · 2GB', amount: 29070, date: '2025-06-05', person: '공용' },
];

/** 일비 4건 — 노션 `경비` 태그 (환전·충전·현지 패스) */
export const TRIP_ITALY_DAILY_ITEMS: TripDailyItem[] = [
  { id: 'cash-eur', date: '06.05', isoDate: '2025-06-05', name: '유로 현금 환전', category: '기타', person: '공용', amount: 940662, memo: '€600 · 현지 지출용' },
  { id: 'supersummer-card', date: '06.12', isoDate: '2025-06-12', name: '돌로미티 슈퍼썸머 카드', category: '투어·입장권', person: '공용', amount: 720890, memo: '1인 €180 × 3' },
  {
    id: 'wallet-seunghyun',
    date: '06.17',
    isoDate: '2025-06-17',
    name: '트래블월렛 충전 · 승현',
    category: '기타',
    person: '승현',
    amount: 1083388,
    memo: '€700 · 사용: 스테이크 €94 · 주유 €180 · 로마 택시 €64 · 콜로세움 입장권 €93',
  },
  { id: 'wallet-serin', date: '06.17', isoDate: '2025-06-17', name: '트래블월렛 환전 · 세린', category: '기타', person: '세린', amount: 1087275, memo: '€700 · 현지 지출용' },
];

export const TRIP_ITALY_COST_TOTAL =
  TRIP_ITALY_COST_ITEMS.reduce((sum, item) => sum + item.amount, 0) +
  TRIP_ITALY_DAILY_ITEMS.reduce((sum, item) => sum + item.amount, 0);
export const TRIP_ITALY_COST_MAX = Math.max(...TRIP_ITALY_COST_CATEGORIES.map((c) => c.amount));

/** 일정 탭 대시보드의 핵심 요약 숫자 */
export const TRIP_ITALY_STATS = {
  days: TRIP_ITALY_DAYS.length,
  /** 13일에 걸친 일정 항목 수 */
  scheduleItems: TRIP_ITALY_DAYS.reduce((sum, day) => sum + day.items.length, 0),
  reservations: TRIP_ITALY_RESERVATIONS.length,
  stays: TRIP_ITALY_STAYS.length,
  costItems: TRIP_ITALY_COST_ITEMS.length + TRIP_ITALY_DAILY_ITEMS.length,
  costTotal: TRIP_ITALY_COST_TOTAL,
} as const;

/** 모든 체크 항목(그룹 순서대로) */
export const TRIP_ITALY_CHECK_ITEMS: TripCheckItem[] = TRIP_ITALY_CHECKS.flatMap((group) => group.items);
export const TRIP_ITALY_CHECK_DONE: string[] = TRIP_ITALY_CHECK_ITEMS.filter((item) => item.done).map((item) => item.id);
