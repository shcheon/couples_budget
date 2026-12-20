/**
 * 정기수입/정기지출 초기 데이터 — 노션 가계부 페이지의
 * `정기수입/정기지출` DB(2026-12-20 가져옴) 전체 행.
 * 항목 `이름 - 용도`, 연도, 금액(지출은 음수)을 이름·용도·수입/지출·금액으로 나눴다.
 * 빈 행 7개(항목·금액 없음, `ㄴㅇ` 1개 포함)는 넣지 않았다.
 * 금액 0인 행(IRP 이체 등)은 지출로, 양수인 2025년 세린 가스비 10,000원은 수입으로 뒀다.
 * 매월 며칠인지는 노션에 없어 비워 두고, 화면에서 고칠 수 있다.
 */

import type { RecurringItem } from '../lib/recurring';

export const RECURRING_SEED: RecurringItem[] = [
  {
    id: 'notion-2d7eccfce93980e59c7ed01c2cb450f4',
    name: '세린',
    purpose: '월급(복지포인트 50포함)',
    kind: 'income',
    amount: 4600000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980eda801f4d53d19f710',
    name: '승현',
    purpose: '월급',
    kind: 'income',
    amount: 5600000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939804e81b3e379bcbb2531',
    name: '세린',
    purpose: 'ISA 이체',
    kind: 'expense',
    amount: 100000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980b58fc0cdd6fd4fa3e3',
    name: '세린',
    purpose: '가스비(신한은행)',
    kind: 'expense',
    amount: 10000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939803cb7dee1e491810d5c',
    name: '세린',
    purpose: '경조사 비(케이뱅크 이체)',
    kind: 'expense',
    amount: 300000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980839979cd3d7f511e29',
    name: '세린',
    purpose: '공용 쇼핑(쇼핑+화장품+ 주방용품 + 세린 사외 점식식대 지원)',
    kind: 'expense',
    amount: 500000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980fe95a3f5d19b32d916',
    name: '세린',
    purpose: '네이버페이 플러스 (1년에 4.7만원)',
    kind: 'expense',
    amount: 4000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce9398076aeb9d7704f0792b2',
    name: '세린',
    purpose: '보험(교보생명)',
    kind: 'expense',
    amount: 123000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce9398094b31bd1cec6b1d521',
    name: '세린',
    purpose: '보험(우체국 실비 외 3개)',
    kind: 'expense',
    amount: 105000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980bdada2ecaf11e77122',
    name: '세린',
    purpose: '생활비(외식비, 생필품, 장보기)',
    kind: 'expense',
    amount: 500000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980c0b757c751a2b15639',
    name: '세린',
    purpose: '수빈,현권 계모임 (케이뱅크)',
    kind: 'expense',
    amount: 50000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939802eb60ce83e33a6b073',
    name: '세린',
    purpose: '아파트 관리비(신한은행)',
    kind: 'expense',
    amount: 260000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939800690a4d2e67f888a59',
    name: '세린',
    purpose: '여행 (케이뱅크 이체)',
    kind: 'expense',
    amount: 200000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980f5ae29e6a99ee4bf2a',
    name: '세린',
    purpose: '용돈(개인돈, 교통비, 빵순이비용🥐🥯🍞)',
    kind: 'expense',
    amount: 600000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980d88f67d164c7a305bb',
    name: '세린',
    purpose: '인터넷, TV',
    kind: 'expense',
    amount: 45000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939803fa81fd6c4cbc7c519',
    name: '세린',
    purpose: '자동차 유지비 (케이뱅크 이체)',
    kind: 'expense',
    amount: 100000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980189227dc8055959240',
    name: '세린',
    purpose: '전세대출 이자(신한은행)',
    kind: 'expense',
    amount: 290000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939801b9775e043d145db50',
    name: '세린',
    purpose: '쿠팡',
    kind: 'expense',
    amount: 8000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce9398028af7ff8bd0d229f48',
    name: '세린',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 40000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939803a9599d1cfc39b39eb',
    name: '승현',
    purpose: 'Youtube 프리미엄 가입비',
    kind: 'expense',
    amount: 20000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980afb68ce71ce8a96b77',
    name: '승현',
    purpose: '보험 - 개인연금(삼성생명)',
    kind: 'expense',
    amount: 200000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce939802f93d2f9cb92cc1774',
    name: '승현',
    purpose: '생활비(외식비,생필품,장보기)',
    kind: 'expense',
    amount: 500000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980d0b08ace3533de53f5',
    name: '승현',
    purpose: '실손보험(한화생명)',
    kind: 'expense',
    amount: 92000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce93980a0a44ecbeb694268e8',
    name: '승현',
    purpose: '용돈(출근 식비, 교통비, 개인용돈)',
    kind: 'expense',
    amount: 600000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-2d7eccfce9398050a1f6da768a981e7d',
    name: '승현',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 52000,
    year: 2026,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce9398073a668f5d5e3b84dd3',
    name: '세린',
    purpose: '가스비',
    kind: 'income',
    amount: 10000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980ef98bbd3bcc02bfac7',
    name: '세린',
    purpose: '월급(복지포인트 50포함)',
    kind: 'income',
    amount: 4600000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce939802b9196e0a8a3d8705a',
    name: '승현',
    purpose: '월급',
    kind: 'income',
    amount: 5360000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980f89a46cf7775c913b5',
    name: '세린',
    purpose: 'IRP 이체',
    kind: 'expense',
    amount: 0,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce939807cbae6c95fd4577a73',
    name: '세린',
    purpose: '경조사 비(케이뱅크 이체)',
    kind: 'expense',
    amount: 300000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980e9ae52f76a846772be',
    name: '세린',
    purpose: '공용 쇼핑(쇼핑+화장품+ 주방용품 + 세린 사외 점식식대 지원)',
    kind: 'expense',
    amount: 500000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce9398010938dfc13b3f607a0',
    name: '세린',
    purpose: '네이버페이 플러스 (1년에 4.7만원)',
    kind: 'expense',
    amount: 4000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980afb8d5c77a8c00c782',
    name: '세린',
    purpose: '보험(교보생명)',
    kind: 'expense',
    amount: 123000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980e69d5fccecac367f0d',
    name: '세린',
    purpose: '보험(우체국 실비 외 3개)',
    kind: 'expense',
    amount: 105000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980109ceee78ed49dad26',
    name: '세린',
    purpose: '생활비(외식비, 생필품, 장보기)',
    kind: 'expense',
    amount: 500000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980e39d44e11f11e30515',
    name: '세린',
    purpose: '수빈,현권 계모임 (케이뱅크)',
    kind: 'expense',
    amount: 100000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980aa9072fa9f4d7bb952',
    name: '세린',
    purpose: '아파트 관리비, 가스비',
    kind: 'expense',
    amount: 260000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980d7a9e1ea81ac6796e0',
    name: '세린',
    purpose: '여행 (케이뱅크 이체)',
    kind: 'expense',
    amount: 200000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980bb9efefce73a5d7ba0',
    name: '세린',
    purpose: '용돈(개인돈, 교통비, 빵순이비용🥐🥯🍞)',
    kind: 'expense',
    amount: 600000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980ee83cbc15d9994a5c0',
    name: '세린',
    purpose: '인터넷, TV',
    kind: 'expense',
    amount: 45000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980359f71e3337d0c0003',
    name: '세린',
    purpose: '자동차 유지비 (케이뱅크 이체)',
    kind: 'expense',
    amount: 100000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce939806387c4cd936e7d6ebf',
    name: '세린',
    purpose: '전세대출 이자 (3,4,5,6,7월 분만, 나머진 카뱅에서 지원)',
    kind: 'expense',
    amount: 50000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce9398077b6e2d9fa7d6eabf5',
    name: '세린',
    purpose: '쿠팡',
    kind: 'expense',
    amount: 8000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980cf99b4c41a34fb5f7a',
    name: '세린',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 40000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980669913dd8071aff74b',
    name: '승현',
    purpose: 'Youtube 프리미엄 가입비',
    kind: 'expense',
    amount: 8700,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980298dd7f0424c62e07c',
    name: '승현',
    purpose: '보험 - 개인연금(삼성생명)',
    kind: 'expense',
    amount: 200000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce9398092b98dd8cdf28967c1',
    name: '승현',
    purpose: '생활비(외식비,생필품,장보기)',
    kind: 'expense',
    amount: 500000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980398359c36ffead9fb7',
    name: '승현',
    purpose: '용돈(출근 식비, 교통비, 개인용돈)',
    kind: 'expense',
    amount: 600000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce93980dba6def2d5ba1e9d31',
    name: '승현',
    purpose: '종신보험,실손보험(한화생명)',
    kind: 'expense',
    amount: 260000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a1eccfce9398023a595c9b66248ddab',
    name: '승현',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 52000,
    year: 2025,
    day: null,
    regular: true
  },
  {
    id: 'notion-ba1f6478cfa94ce2b73106d49b83b2ac',
    name: '세린',
    purpose: '월급(복지포인트 50포함)',
    kind: 'income',
    amount: 4400000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-25bd42a0c8db46d58878a6cd22b3070f',
    name: '승현',
    purpose: '월급',
    kind: 'income',
    amount: 4900000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-5e17fa67f8214e098b30e3cc6d1811d5',
    name: '세린',
    purpose: '경조사 비(케이뱅크 이체)',
    kind: 'expense',
    amount: 300000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-362389135d494f128ca6fa9265ec93a4',
    name: '세린',
    purpose: '공용 쇼핑(쇼핑+화장품+ 주방용품 + 세린 사외 점식식대 지원)',
    kind: 'expense',
    amount: 500000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-7b894068427b4cb09b9961d152db3ba2',
    name: '세린',
    purpose: '네이버페이 플러스',
    kind: 'expense',
    amount: 0,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-8d4b5ee0f66d4accae8c1212ce45a8ab',
    name: '세린',
    purpose: '보험(교보생명)',
    kind: 'expense',
    amount: 123000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-2efa2402340145fb920af4e82d5b7fd6',
    name: '세린',
    purpose: '보험(우체국 실비 외 3개)',
    kind: 'expense',
    amount: 100000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-ff51e61bd3454f13bca24939a49351f0',
    name: '세린',
    purpose: '생활비(외식비, 생필품, 장보기)',
    kind: 'expense',
    amount: 400000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-c368bd5dc94a4e889ad2234e8e2c6861',
    name: '세린',
    purpose: '여행 (케이뱅크 이체)',
    kind: 'expense',
    amount: 0,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-2421100988e049789d3703ff31d95719',
    name: '세린',
    purpose: '용돈(개인돈, 교통비, 빵순이비용🥐🥯🍞)',
    kind: 'expense',
    amount: 500000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-15814e79b7184d9bb020cf13478a5b01',
    name: '세린',
    purpose: '인터넷, TV',
    kind: 'expense',
    amount: 46200,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-03ca1874115f450baf216a742cb84aa0',
    name: '세린',
    purpose: '자동차 유지비 (케이뱅크 이체)',
    kind: 'expense',
    amount: 100000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-6b0235e70ba449bdb098ec404df0674e',
    name: '세린',
    purpose: '전세대출 상환',
    kind: 'expense',
    amount: 2000000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-20b62a849ca34971bfeb0c6ec288cee3',
    name: '세린',
    purpose: '쿠팡',
    kind: 'expense',
    amount: 8000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-162453f7062a4eeba55689d0aa7d77fb',
    name: '세린',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 53580,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-4bb2fae4efaa4699b1187f04f1b3fdf9',
    name: '승현',
    purpose: '가스비',
    kind: 'expense',
    amount: 15000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-6d33116e890542438ea218739ca527cc',
    name: '승현',
    purpose: '보험 - 개인연금(삼성생명)',
    kind: 'expense',
    amount: 200000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-1fb7b0b5114c449b82bf0c906d0990c1',
    name: '승현',
    purpose: '생활비(외식비,생필품,장보기)',
    kind: 'expense',
    amount: 500000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-ee4fb3fc6dfc4b078901574a2da49454',
    name: '승현',
    purpose: '아파트 관리비 + 헬스장 등록비',
    kind: 'expense',
    amount: 170000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-5803ec41eaaa4baea315404bb5567296',
    name: '승현',
    purpose: '용돈(출근 식비, 교통비, 개인용돈)',
    kind: 'expense',
    amount: 500000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-89a4e9e62b53429396e727092342e271',
    name: '승현',
    purpose: '유투브',
    kind: 'expense',
    amount: 2600,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-13485660326a42b6ab4d6d6f77d0ae96',
    name: '승현',
    purpose: '전세대출(카카오뱅크)',
    kind: 'expense',
    amount: 200000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-a8b752809b78447eaf8bdc4ac4c6068c',
    name: '승현',
    purpose: '종신보험,실손보험(한화생명)',
    kind: 'expense',
    amount: 260000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-0692581b55d54d43957de0c6e05309c7',
    name: '승현',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 51000,
    year: 2024,
    day: null,
    regular: true
  },
  {
    id: 'notion-c8afda6ff22b433daf5897750bcaf9d9',
    name: '세린',
    purpose: '월급',
    kind: 'income',
    amount: 3000000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-357b8f3bb2784455a79c1625e913ae68',
    name: '승현',
    purpose: '월급',
    kind: 'income',
    amount: 4500000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-74f4d9e2030c4511ac7c9f81c6e6061f',
    name: '세린',
    purpose: '경조사비(케이뱅크로 별도이체)',
    kind: 'expense',
    amount: 200000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-ec2ecfedfe0a4fd4beb378b9bdce84de',
    name: '세린',
    purpose: '대출이자(신한은행으로 별도이체, 변동비)',
    kind: 'expense',
    amount: 170000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-668c611975304f219f4a2ce74f9d6dd8',
    name: '세린',
    purpose: '보험(교보생명)',
    kind: 'expense',
    amount: 15000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-869e9aa282924e07848569fa0dcb3cb6',
    name: '세린',
    purpose: '보험(우체국 실비 외 3개)',
    kind: 'expense',
    amount: 400000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-87c5702436ae44758564920a933d5c4d',
    name: '세린',
    purpose: '생활비(외식비, 생필품, 장보기)',
    kind: 'expense',
    amount: 260000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-89f6437e3abf40c9951ad00dac7d04f7',
    name: '세린',
    purpose: '용돈(개인돈, 교통비, 빵순이비용🥐🥯🍞)',
    kind: 'expense',
    amount: 400000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-5bc4d5baaee8417da388c283dd417d72',
    name: '세린',
    purpose: '인터넷, TV, 휴대폰 요금',
    kind: 'expense',
    amount: 51000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-0454e1cb611646d3a816c9782d7c2cfe',
    name: '세린',
    purpose: '자동차 유지비(엔진오일, 자동체보험, 자동차세 납부용, 케이뱅크로 별도 이체)',
    kind: 'expense',
    amount: 350000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-37bdef978df6459f8ea90c1a8aad5ba4',
    name: '승현',
    purpose: '가스비',
    kind: 'expense',
    amount: 121260,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-f43dcabbf24d400cab671522d2a4bc82',
    name: '승현',
    purpose: '보험 - 개인연금(삼성생명)',
    kind: 'expense',
    amount: 300000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-cb5d6b9d594b4b33b6724f623c47db84',
    name: '승현',
    purpose: '생활비(외식비,생필품,장보기)',
    kind: 'expense',
    amount: 96850,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-f3d6dc9b97f347c4a4fea5fc58ab696f',
    name: '승현',
    purpose: '아파트 관리비 + 헬스장 등록비',
    kind: 'expense',
    amount: 130000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-f1b5225787594f40bb3d7626f3eb773b',
    name: '승현',
    purpose: '용돈(출근 식비, 교통비, 개인용돈)',
    kind: 'expense',
    amount: 400000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-6b92eabe70fe4881ae7901160c4bd931',
    name: '승현',
    purpose: '전세대출(카카오뱅크)',
    kind: 'expense',
    amount: 100000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-957c5ec84501410fbb3022a0f536f3c8',
    name: '승현',
    purpose: '종신보험,실손보험(한화생명)',
    kind: 'expense',
    amount: 400000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-1a074a13f3524a088a6f32ace45f751f',
    name: '승현',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 80000,
    year: 2023,
    day: null,
    regular: true
  },
  {
    id: 'notion-cb6d9a87e9e444f7adc2e77f6146caef',
    name: '세린',
    purpose: '월급',
    kind: 'income',
    amount: 2650000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-c1499e165d2e4153945c8d0e09bd7219',
    name: '승현',
    purpose: '월급',
    kind: 'income',
    amount: 3900000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-64efd6d25870474a893cc5aac181c8b2',
    name: '세린',
    purpose: '경조사비(사이다 저축은행으로 별도이체)',
    kind: 'expense',
    amount: 300000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-9396a3cfaf51452fab893b6d44c88536',
    name: '세린',
    purpose: '네이버페이 플러스(적립금 혜택)',
    kind: 'expense',
    amount: 5000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-e0a63ec258a04787b9d9e2317bb7e764',
    name: '세린',
    purpose: '대출이자',
    kind: 'expense',
    amount: 83000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-981802193e3841639b10afe1a7b246ac',
    name: '세린',
    purpose: '보험(교보생명)',
    kind: 'expense',
    amount: 121260,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-bdb88a0b20774349be88f58b59fcee92',
    name: '세린',
    purpose: '보험(우체국 실비 외 3개)',
    kind: 'expense',
    amount: 90000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-3ab463caf4b1486793dcb7afa4ea9d3a',
    name: '세린',
    purpose: '생활비(외식비, 생필품, 장보기)',
    kind: 'expense',
    amount: 350000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-4e99adcfcf5a4a89815d4213a32977db',
    name: '세린',
    purpose: '용돈(개인돈, 교통비, 빵순이비용🥐🥯🍞)',
    kind: 'expense',
    amount: 400000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-ff74ac3406bb4c96ab6c03c4057e89f2',
    name: '세린',
    purpose: '인터넷, TV, 휴대폰 요금',
    kind: 'expense',
    amount: 80000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-1ecf9d46f9254536b67e6ae2ee964407',
    name: '세린',
    purpose: '자동차 유지비(엔진오일, 자동체보험, 자동차세 납부용, 사이다 저축은행으로 별도 이체)',
    kind: 'expense',
    amount: 100000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-254b969098ae4eefb44522b3572a1928',
    name: '승현',
    purpose: '보험 - 개인연금(삼성생명)',
    kind: 'expense',
    amount: 200000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-5af5c92d5d6541cbb0823b3fdacde288',
    name: '승현',
    purpose: '생활비(외식비,생필품,장보기)',
    kind: 'expense',
    amount: 380000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-b5b51c3ad21f45949442aee6f4390363',
    name: '승현',
    purpose: '신용대출(우리은행)',
    kind: 'expense',
    amount: 121050,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-81e2d92e2ed2495a974aedbcc6fa2ec8',
    name: '승현',
    purpose: '아파트 관리비 + 헬스장 등록비',
    kind: 'expense',
    amount: 160000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-3fa88bd7d03b4dba88c44e211fe87666',
    name: '승현',
    purpose: '용돈(출근 식비, 교통비, 개인용돈)',
    kind: 'expense',
    amount: 350000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-e56cdc80c9824d69ba1bbfb64fc0ef17',
    name: '승현',
    purpose: '전세대출(카카오뱅크)',
    kind: 'expense',
    amount: 457000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-2f37673ac45f46efa87b504d1404b84b',
    name: '승현',
    purpose: '종신보험,실손보험(한화생명)',
    kind: 'expense',
    amount: 260000,
    year: 2022,
    day: null,
    regular: true
  },
  {
    id: 'notion-35b048044d5c46b884af6dc77b69bff5',
    name: '승현',
    purpose: '휴대폰 요금',
    kind: 'expense',
    amount: 51000,
    year: 2022,
    day: null,
    regular: true
  },
];

/**
 * 비정기 수입(보너스) 초기 데이터 — 노션 가계부 `인센티브` DB(2026-12-20 가져옴) 전체 45행.
 * 항목 `이름 - 항목`, 년도, 금액, 비고(세후는 용도 뒤에 붙임).
 * 2026년 세린 특별 보너스는 노션 금액이 비어 있어 0원으로 넣었다.
 */
export const BONUS_SEED: RecurringItem[] = [
  {
    id: 'bonus-2d7eccfce93980ddbdaccac8003fd60d',
    name: "세린",
    purpose: "특별 보너스(카카오뱅크) · 세후",
    kind: 'income',
    amount: 0,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce93980748346c4d5552e88a0',
    name: "세린",
    purpose: "1년 인센티브(카카오뱅크) · 세후",
    kind: 'income',
    amount: 7000000,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce939804895f9ee54d1a67c5e',
    name: "세린",
    purpose: "연차수당 · 세후",
    kind: 'income',
    amount: 800000,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce93980febed4d6f1a23cf6a2',
    name: "승현",
    purpose: "PS · 세후",
    kind: 'income',
    amount: 4000000,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce93980dbafdcda408ed20d6d',
    name: "승현",
    purpose: "상반기 PI · 세후",
    kind: 'income',
    amount: 2000000,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce9398070a34ae51ff7e9b4a7',
    name: "승현",
    purpose: "연차수당 · 세후",
    kind: 'income',
    amount: 1000000,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce93980c99c72f6e796efb69e',
    name: "승현",
    purpose: "하반기 PI · 세후",
    kind: 'income',
    amount: 2000000,
    year: 2026,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2d7eccfce93980e98770dfa3d4add713',
    name: "세린",
    purpose: "특별 보너스(카카오뱅크)",
    kind: 'income',
    amount: 3000000,
    year: 2025,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1a3eccfce939804087abf5043da9e0b6',
    name: "세린",
    purpose: "1년 인센티브(카카오뱅크)",
    kind: 'income',
    amount: 4200000,
    year: 2025,
    day: null,
    regular: false
  },
  {
    id: 'bonus-15d1376a8f6e4812b67048445478fefe',
    name: "승현",
    purpose: "PS",
    kind: 'income',
    amount: 5000000,
    year: 2025,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1a3eccfce93980ef8277d3e94961ac1f',
    name: "승현",
    purpose: "상반기 PI",
    kind: 'income',
    amount: 2500000,
    year: 2025,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1a3eccfce93980849dbcdae9de1fb91e',
    name: "승현",
    purpose: "연차수당",
    kind: 'income',
    amount: 400000,
    year: 2025,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1a3eccfce9398025b926da4106ad38fe',
    name: "승현",
    purpose: "하반기 PI",
    kind: 'income',
    amount: 1510000,
    year: 2025,
    day: null,
    regular: false
  },
  {
    id: 'bonus-85a7731f97664476849695ffa4851ce0',
    name: "세린",
    purpose: "설 (NTS)",
    kind: 'income',
    amount: 200000,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-b3f125e393a54b06a775550840aef63c',
    name: "세린",
    purpose: "추석 (카카오뱅크)",
    kind: 'income',
    amount: 300000,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-0860e53865a84e858d25af35f8f7134c',
    name: "세린",
    purpose: "특별인센티브 (NTS)",
    kind: 'income',
    amount: 3000000,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-f40c192d00874e0392cdf340abb8a72e',
    name: "승현",
    purpose: "PS",
    kind: 'income',
    amount: 4812040,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-2c553b3aff754dcba5ef8b984d9173d5',
    name: "승현",
    purpose: "고성과 프리미엄",
    kind: 'income',
    amount: 3205720,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-30c002db5da2492bb74218b1e157047a',
    name: "승현",
    purpose: "상반기 PI",
    kind: 'income',
    amount: 2900000,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-bac9ecd7d9594fa0b157e6078a625d06',
    name: "승현",
    purpose: "연차수당",
    kind: 'income',
    amount: 1402470,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-6409bd9d81bf4cf9a68cc8246e3974a2',
    name: "승현",
    purpose: "하반기 PI",
    kind: 'income',
    amount: 1400000,
    year: 2024,
    day: null,
    regular: false
  },
  {
    id: 'bonus-5f9248d51ec547659911ebd4caee464f',
    name: "세린",
    purpose: "SLA1",
    kind: 'income',
    amount: 500000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-70bae94f3162466b9fa3a4dd8fb13b5a',
    name: "세린",
    purpose: "SLA2",
    kind: 'income',
    amount: 500000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1aebc83aeb614deba79a2c382bc4ce74',
    name: "세린",
    purpose: "설",
    kind: 'income',
    amount: 200000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-8d6fce3a17e842eb8cac1a052651aecd',
    name: "세린",
    purpose: "연차수당",
    kind: 'income',
    amount: 1000000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-fe1c1f7e82634a7fb489a227baad8492',
    name: "세린",
    purpose: "추석",
    kind: 'income',
    amount: 200000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1f76d04d6a024c6fb896dc949880fcb4',
    name: "세린",
    purpose: "특별인센티브",
    kind: 'income',
    amount: 3000000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-51b447ad7f5f400287a380665d3a04c6',
    name: "세린",
    purpose: "하반기 인센티브",
    kind: 'income',
    amount: 7000000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-d8aaf2b283b44557a9617cedaa25b0d3',
    name: "승현",
    purpose: "PS",
    kind: 'income',
    amount: 8000000,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-cc606310ec3e4d2aabc2f19e0630da24',
    name: "승현",
    purpose: "고성과 프리미엄",
    kind: 'income',
    amount: 1604100,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-50037029cb974dd2802245f0048e6549',
    name: "승현",
    purpose: "상반기 PI",
    kind: 'income',
    amount: 2005130,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-7090926cc49c4b61834cbb7a23491c7a',
    name: "승현",
    purpose: "설",
    kind: 'income',
    amount: 2509900,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-11c73a811ad04a45a580281c7f7c86c0',
    name: "승현",
    purpose: "연차 수당",
    kind: 'income',
    amount: 1645840,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-fa9419bc039945878b1a8a4a4ab737a7',
    name: "승현",
    purpose: "하반기 PI",
    kind: 'income',
    amount: 1002610,
    year: 2023,
    day: null,
    regular: false
  },
  {
    id: 'bonus-7131f398c2b84606a31d718913363e06',
    name: "세린",
    purpose: "SLA1",
    kind: 'income',
    amount: 500000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-84fe8f963bd34b7292abd9389315f3ff',
    name: "세린",
    purpose: "SLA2",
    kind: 'income',
    amount: 500000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-5d02942314634770ba472ddd5373fb07',
    name: "세린",
    purpose: "네이버페이 포인트",
    kind: 'income',
    amount: 700000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-56482329d97a497496747dcfabb3addc',
    name: "세린",
    purpose: "설",
    kind: 'income',
    amount: 200000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-d3e6f049992d4412b8d15e397d95a355',
    name: "세린",
    purpose: "추석",
    kind: 'income',
    amount: 200000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-afe78844fb5b4f37812d1eb44be8d394',
    name: "세린",
    purpose: "특별인센티브",
    kind: 'income',
    amount: 3000000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-c18e988836a845809e482ff2374514af',
    name: "세린",
    purpose: "하반기 인센티브",
    kind: 'income',
    amount: 4000000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-1788a8f505f94047a2f2020cb3f97fd1',
    name: "승현",
    purpose: "상반기 PI",
    kind: 'income',
    amount: 2500000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-7511f7b741874e44a016372da4c88293',
    name: "승현",
    purpose: "설",
    kind: 'income',
    amount: 2200000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-5ee9429490724947b7d89d1da60b50ad',
    name: "승현",
    purpose: "추석",
    kind: 'income',
    amount: 2500000,
    year: 2022,
    day: null,
    regular: false
  },
  {
    id: 'bonus-9d3d7846faa74548a303e59194fafd5f',
    name: "승현",
    purpose: "하반기 PI",
    kind: 'income',
    amount: 2500000,
    year: 2022,
    day: null,
    regular: false
  },
];
