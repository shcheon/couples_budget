/**
 * 2세 계획 준비 — 「우리 아이 로드맵」의 내용을 리치봉봉 안으로 옮긴 자료.
 *
 * 체크리스트 82개(역할·필수/옵션·이유·자세한 설명), 2026년 정부 지원금 19건,
 * 출생~72개월 검진·예방접종 26건을 그대로 담았다. 화면(BabyPlanView)은 이 파일만 읽고,
 * 체크 여부·출산예정일은 기기 localStorage 에 항목별로 따로 저장한다.
 *
 * 금액·기한은 2026-12-13 기준 보건복지부·국민건강보험공단·질병관리청·고용노동부 안내다.
 * 지자체 지원금과 산후조리비는 지역·소득·출산 순위에 따라 달라지므로, 화면에서도
 * 신청 전에 담당 기관에 한 번 더 확인하라고 안내한다. 의료적 판단을 대신하지 않는다.
 */

/** 자료가 나뉘는 원래 단계 — 화면의 3단계와 다르다(출산 단계가 birth + baby 를 함께 담는다). */
export type BabyStage = 'ready' | 'preg' | 'birth' | 'baby';

/** 화면 위 스텝퍼의 세 단계 */
export type BabyStepKey = 'ready' | 'preg' | 'birth';

export type BabyRole = 'husband' | 'wife' | 'both';
export type BabyNeed = 'must' | 'opt';
/** benefit 지원 · exam 검사 · vac 접종 · admin 행정 · care 돌봄 · life 생활 */
export type BabyKind = 'benefit' | 'exam' | 'vac' | 'admin' | 'care' | 'gear' | 'life';

export interface BabyStep {
  key: BabyStepKey;
  /** 스텝퍼에 보이는 번호 */
  no: string;
  name: string;
  line: string;
  /** 이 단계가 담는 원래 단계들 */
  stages: BabyStage[];
  /** 3단계 안에서 다시 나눌 때 쓰는 이름 (출산·신생아 / 영유아) */
  parts: { stage: BabyStage; name: string; line: string }[];
}

/** 체크 항목 하나 */
export interface BabyItem {
  id: string;
  need: BabyNeed;
  role: BabyRole;
  stage: BabyStage;
  group: string;
  kind: BabyKind;
  title: string;
  /** 지원 금액·분량 (없으면 빈 문자열) */
  amount: string;
  /** 시기 — '지금 바로', '임신 12주 내', '생후 4~6개월' 처럼 */
  when: string;
  /** 왜 챙겨야 하는지 한두 문장 */
  why: string;
  /** 어떻게 하는지 — 펼쳐서 보는 자세한 설명 */
  detail: string;
}

/** 체크리스트 묶음 — 단계 안의 소제목 */
export interface BabyGroup {
  key: string;
  stage: BabyStage;
  name: string;
  when: string;
}

/** 정부 지원금 한 건 */
export interface BabyBenefit {
  id: string;
  stage: BabyStage;
  title: string;
  amount: string;
  who: string;
  when: string;
  how: string;
  note: string;
  links: { label: string; url: string }[];
}

/** 검진·예방접종·행정 일정 한 줄. item 이 있으면 체크리스트의 그 항목과 체크를 함께 쓴다. */
export interface BabySchedule {
  when: string;
  /** 검진 · 접종 · 검사 · 행정 · 지원 */
  kind: string;
  title: string;
  item: string;
}

export const BABY_STEPS: BabyStep[] = [
  {
    key: 'ready',
    no: '1',
    name: '임신준비',
    line: '몸과 생활을 먼저 정리하고, 부부가 같은 방향을 보는 구간이에요.',
    stages: ['ready'],
    parts: [{ stage: 'ready', name: '임신 준비기', line: '지금부터 임신 전까지' }],
  },
  {
    key: 'preg',
    no: '2',
    name: '임신중',
    line: '초기·중기·후기로 나눠 산전검사와 지원금 신청을 챙겨요.',
    stages: ['preg'],
    parts: [{ stage: 'preg', name: '임신기', line: '1주 ~ 40주' }],
  },
  {
    key: 'birth',
    no: '3',
    name: '출산',
    line: '출생신고와 첫 지원금이 몰린 한 달, 그리고 0~36개월 육아까지예요.',
    stages: ['birth', 'baby'],
    parts: [
      { stage: 'birth', name: '출산·신생아', line: '태어난 날 ~ 산후 6주' },
      { stage: 'baby', name: '영유아', line: '0~36개월' },
    ],
  },
];

export const BABY_GROUPS: BabyGroup[] = [
  { key: "r_body", stage: "ready", name: "몸 준비", when: "지금부터" },
  { key: "r_check", stage: "ready", name: "검사·지원", when: "임신 전" },
  { key: "r_life", stage: "ready", name: "생활·마음", when: "둘이 함께" },
  { key: "p_early", stage: "preg", name: "임신 초기", when: "1~13주" },
  { key: "p_mid", stage: "preg", name: "임신 중기", when: "14~27주" },
  { key: "p_late", stage: "preg", name: "임신 후기", when: "28~40주" },
  { key: "b_0", stage: "birth", name: "태어난 직후", when: "0~7일" },
  { key: "b_1", stage: "birth", name: "출생신고 · 첫 지원", when: "1개월 내" },
  { key: "b_2", stage: "birth", name: "산후 회복", when: "6주까지" },
  { key: "y_0", stage: "baby", name: "0~6개월", when: "첫 반년" },
  { key: "y_1", stage: "baby", name: "7~12개월", when: "" },
  { key: "y_2", stage: "baby", name: "13~24개월", when: "" },
  { key: "y_3", stage: "baby", name: "25~36개월+", when: "" },
];

export const BABY_ITEMS: BabyItem[] = [
  { id: "ready_amh", need: "must", role: "wife", stage: "ready", group: "r_body", kind: "benefit", title: "임신 사전건강관리 — 여성 검사", amount: "최대 13만원", when: "지금 바로",
    why: "난소·자궁 상태를 미리 알아 임신 계획을 세울 수 있고, 검사비도 지원됩니다. 신청을 먼저 해야 검사가 인정됩니다.",
    detail: "난소기능검사(AMH)와 부인과 초음파를 지원받습니다. e보건소나 보건소에서 먼저 신청해 검사의뢰서를 받고, 참여 의료기관에서 검사한 뒤 검사일로부터 1개월 안에 청구합니다. 29세 이하·30~34세·35~49세 주기별 1회, 최대 3회." },
  { id: "ready_semen", need: "must", role: "husband", stage: "ready", group: "r_body", kind: "benefit", title: "임신 사전건강관리 — 남성 검사", amount: "최대 5만원", when: "지금 바로",
    why: "정자 상태를 함께 확인해야 원인 파악과 계획이 빨라집니다. 부부가 같이 검사하면 지원금도 받습니다.",
    detail: "정액검사(정자정밀형태검사). 결혼·자녀 여부와 관계없이 20~49세 남녀 모두 받을 수 있습니다. 신청 전에 받은 검사는 소급되지 않으니 신청이 먼저입니다." },
  { id: "ready_folic", need: "must", role: "wife", stage: "ready", group: "r_body", kind: "care", title: "엽산 챙기기", amount: "400㎍", when: "임신 3개월 전부터",
    why: "신경관은 임신 4주 안에 닫혀서, 그 전부터 엽산이 있어야 신경관 결손(척추이분증 등) 위험이 줄어듭니다.",
    detail: "신경관 결손 위험을 낮춥니다. 보건소에 임산부로 등록하면 엽산제를 최대 3개월분 받을 수 있고, 임신을 준비하는 예비부부에게 지자체가 따로 주는 곳도 있습니다." },
  { id: "ready_habit", need: "must", role: "both", stage: "ready", group: "r_body", kind: "life", title: "금연 · 금주, 카페인 줄이기", amount: "", when: "두 사람 모두",
    why: "담배와 술은 임신까지 걸리는 시간을 늘리고 태아 건강에도 영향을 줍니다. 두 사람이 함께 줄이면 효과가 오래갑니다.",
    detail: "정자와 난자의 질에 함께 영향을 줍니다. 한쪽만 바꾸는 것보다 같이 바꾸는 편이 오래갑니다." },
  { id: "ready_med", need: "must", role: "both", stage: "ready", group: "r_body", kind: "care", title: "복용약 · 만성질환 정리", amount: "", when: "임신 전",
    why: "임신 중에 바꿔야 하는 약이 있어, 미리 상의하면 갑자기 끊거나 잘못 복용하는 위험을 막습니다.",
    detail: "갑상선·당뇨·고혈압이 있거나 정기 복용약이 있으면 담당의와 미리 상의하세요. 임신 중에 바꿔야 하는 약이 있습니다." },
  { id: "ready_dental", need: "opt", role: "wife", stage: "ready", group: "r_body", kind: "care", title: "치과 검진 · 치료", amount: "", when: "임신 전",
    why: "임신 중에는 마취와 촬영이 부담스러워 치료를 미루게 됩니다. 미리 정리해 두면 임신 중 치통으로 고생할 일이 줄어듭니다.",
    detail: "임신 중에는 치료와 방사선 촬영이 제한됩니다. 잇몸병은 조산·저체중 출산과도 연결됩니다." },
  { id: "ready_antibody", need: "must", role: "wife", stage: "ready", group: "r_check", kind: "exam", title: "풍진 · B형간염 항체 확인", amount: "", when: "임신 전",
    why: "항체가 없으면 임신 중 풍진 등에 걸릴 위험이 커집니다. 임신 전에 맞아야 하며, 생백신은 1개월 피임이 필요합니다.",
    detail: "항체가 없으면 예방접종을 먼저 합니다. 풍진 같은 생백신은 접종 후 1개월은 피임이 필요합니다." },
  { id: "ready_infert", need: "opt", role: "both", stage: "ready", group: "r_check", kind: "benefit", title: "1년 넘게 임신이 안 된다면 난임 지원", amount: "체외 20회 · 인공 5회", when: "진단 후",
    why: "1년(35세 이상은 6개월) 넘게 임신이 안 되면 난임 검사와 시술비 지원을 받을 수 있습니다. 해당할 때만 챙기면 됩니다.",
    detail: "난임 진단서를 받아 여성 주소지 보건소나 e보건소에 신청합니다. 건강보험 본인부담률은 30%, 시술비는 본인부담의 90%를 지원합니다(신선배아 최대 110만 · 동결배아 50만 · 인공수정 30만원)." },
  { id: "ready_talk", need: "opt", role: "both", stage: "ready", group: "r_life", kind: "life", title: "둘이 태명 정하기", amount: "", when: "언제든",
    why: "이름을 정해 두면 두 사람이 같은 마음으로 준비하게 되고, 매일 그 이름으로 이야기하게 됩니다.",
    detail: "정한 태명은 이 화면에서 검사 일정과 준비물을 함께 볼 때마다 자연스럽게 쓰입니다. 두 사람이 같은 이름으로 부르는 것만으로도 준비가 한결 수월해집니다." },
  { id: "ready_money", need: "opt", role: "both", stage: "ready", group: "r_life", kind: "life", title: "출산·육아 비용의 큰 틀 잡기", amount: "", when: "임신 전",
    why: "진료비 100만 + 첫만남 200만 + 부모급여 월 100만이 기본 골격입니다. 들어올 돈을 알면 준비할 돈이 보입니다.",
    detail: "진료비 100만원(국민행복카드) + 첫만남이용권 200만원 + 부모급여 0세 월 100만원이 기본 골격입니다. 나머지 지원은 이 화면의 ‘받을 수 있는 지원금’에 단계별로 모아 두었습니다." },
  { id: "ready_home", need: "opt", role: "both", stage: "ready", group: "r_life", kind: "life", title: "집 안 환경 점검", amount: "", when: "임신 전",
    why: "간접흡연·새집증후군·살충제 노출을 줄이면 아기가 자랄 환경이 좋아집니다.",
    detail: "간접흡연, 새집증후군, 살충제·강한 세제 노출을 줄입니다. 아기 잘 자리와 기저귀 갈 곳도 미리 생각해 둡니다." },
  { id: "ready_ins", need: "opt", role: "husband", stage: "ready", group: "r_life", kind: "life", title: "태아보험 · 실손 검토", amount: "", when: "상품별 상이",
    why: "태아보험은 가입 시기와 인수 조건이 상품마다 달라 늦으면 못 드는 경우가 있습니다. 필수는 아니니 보장과 보험료를 보고 정하세요.",
    detail: "태아보험은 가입 가능 시기와 인수 조건이 상품마다 다릅니다. 보험사에 직접 확인하고, 출생 후에는 선천성 질환 보장 여부를 봅니다." },
  { id: "preg_confirm", need: "must", role: "wife", stage: "preg", group: "p_early", kind: "exam", title: "산부인과 첫 방문 · 임신 확인", amount: "5~8주", when: "심박동 확인",
    why: "출산예정일과 임신확인서가 나와야 보건소 등록·국민행복카드 등 지원 신청이 시작됩니다.",
    detail: "출산예정일을 확정하고 임신확인서를 받습니다. 이 서류가 보건소 등록과 국민행복카드 신청에 쓰입니다." },
  { id: "preg_card", need: "must", role: "both", stage: "preg", group: "p_early", kind: "benefit", title: "국민행복카드 임신·출산 진료비 신청", amount: "100만원", when: "임신 확인 즉시",
    why: "진료비 100만원을 미리 받아 두는 제도입니다. 신청하지 않으면 산부인과 진료비를 전부 본인이 냅니다.",
    detail: "다태아는 140만원(태아당 100만원까지). 산부인과에서 확인란을 받아 공단 지사·카드사·정부24·앱으로 신청합니다. 분만예정일로부터 2년 쓸 수 있고, 태어난 아기의 2세 미만 진료비에도 씁니다." },
  { id: "preg_register", need: "must", role: "wife", stage: "preg", group: "p_early", kind: "admin", title: "보건소 임산부 등록", amount: "임신 12주 내", when: "온라인·방문",
    why: "이 등록이 엽산·철분제와 보건소 검사 지원의 출발점입니다. 늦게 하면 그만큼 받을 게 줄어듭니다.",
    detail: "정부24 ‘맘편한임신’이나 e보건소, 보건소 방문으로 등록합니다. 등록해야 엽산·철분제와 보건소 검사 지원을 받을 수 있습니다." },
  { id: "preg_folic_pick", need: "must", role: "wife", stage: "preg", group: "p_early", kind: "benefit", title: "엽산제 받기", amount: "최대 3개월분", when: "임신 12주까지",
    why: "보건소가 주는 엽산제로, 따로 사지 않아도 신경관 결손 예방을 챙길 수 있습니다.",
    detail: "보건소 방문이면 의약품, 온라인 신청이면 건강기능식품 택배로 받습니다(착불일 수 있음)." },
  { id: "preg_first_exam", need: "must", role: "wife", stage: "preg", group: "p_early", kind: "exam", title: "임신 초기 기본검사", amount: "", when: "첫 방문",
    why: "빈혈·풍진·간염 같은 위험을 한 번에 확인해, 임신 중에 관리해야 할 부분을 미리 잡습니다.",
    detail: "혈액형·빈혈·풍진·B형간염·매독·HIV·소변·자궁경부암 검사를 한 번에 봅니다." },
  { id: "preg_nt", need: "must", role: "wife", stage: "preg", group: "p_early", kind: "exam", title: "1차 기형아 선별검사", amount: "11~13주", when: "목덜미투명대",
    why: "11~13주에만 볼 수 있어 이 시기를 놓치면 다시 할 수 없습니다. 염색체 이상 위험을 조기에 가늠합니다.",
    detail: "초음파로 태아 목덜미투명대를 재고 혈액검사를 함께 봅니다. NIPT(태아DNA)는 선택이고 비급여입니다." },
  { id: "preg_morning", need: "must", role: "wife", stage: "preg", group: "p_early", kind: "care", title: "입덧 관리", amount: "6~14주", when: "",
    why: "입덧이 심하면 탈수와 영양 부족으로 이어집니다. 물조차 못 넘길 정도면 병원에 가야 합니다.",
    detail: "한 번에 많이 먹기보다 조금씩 자주, 물도 나눠 마십니다. 물조차 못 넘길 정도면 병원에 갑니다." },
  { id: "preg_caution", need: "must", role: "both", stage: "preg", group: "p_early", kind: "care", title: "유산 주의 신호 알기", amount: "12주까지", when: "",
    why: "유산은 초기에 신호가 오는 경우가 많습니다. 알아채고 바로 가면 조치할 수 있는 게 달라집니다.",
    detail: "출혈, 심한 아랫배 통증, 열이 나면 바로 진료받습니다. 이 시기에는 무리한 운동과 먼 여행을 미룹니다." },
  { id: "preg_farm", need: "opt", role: "wife", stage: "preg", group: "p_early", kind: "benefit", title: "임산부 친환경농산물 꾸러미", amount: "2026.7~", when: "월 1회 이상",
    why: "지자체가 친환경 농산물을 월 1회 이상 주는 사업입니다. 해당 지역이면 식비를 아끼는 정도의 혜택입니다.",
    detail: "2026년 7월부터 임산부에게 친환경 농산물 꾸러미를 월 1회 이상 제공하는 사업이 시작되었습니다. 신청 경로는 거주지 보건소·지자체에 확인하세요." },
  { id: "preg_quad", need: "must", role: "wife", stage: "preg", group: "p_mid", kind: "exam", title: "2차 기형아 검사", amount: "15~20주", when: "쿼드 · 통합 2차",
    why: "15~20주에 보는 검사로, 고위험으로 나오면 양수검사 같은 다음 단계를 정할 수 있습니다.",
    detail: "필요하면 양수검사를 16~18주에 합니다. 35세 이상이거나 선별검사에서 고위험으로 나오면 상담을 받습니다." },
  { id: "preg_anomaly", need: "must", role: "wife", stage: "preg", group: "p_mid", kind: "exam", title: "중기 정밀초음파", amount: "20~24주", when: "",
    why: "20~24주에 장기·태반·양수량을 자세히 봐서, 출생 후 치료가 필요한 문제를 미리 찾습니다.",
    detail: "태아의 장기와 태반 위치, 양수량을 자세히 봅니다. 성별 확인도 이 시기입니다." },
  { id: "preg_iron", need: "must", role: "wife", stage: "preg", group: "p_mid", kind: "benefit", title: "철분제 받기", amount: "최대 5개월분", when: "임신 16주부터",
    why: "임신 중에는 혈액량이 늘어 빈혈이 흔합니다. 철분제를 받으면 어지럼·피로와 조산 위험을 줄입니다.",
    detail: "빈혈 예방. 보건소에 등록된 임산부에게 임신 잔여 기간만큼 지급합니다." },
  { id: "preg_move", need: "must", role: "wife", stage: "preg", group: "p_mid", kind: "care", title: "태동 세기", amount: "18~22주부터", when: "",
    why: "태동이 갑자기 줄면 아기가 힘들다는 신호일 수 있습니다. 세어 보면 평소와 다른지 알 수 있습니다.",
    detail: "하루 중 같은 시간에 10번 움직이는지 세어 봅니다. 갑자기 줄거나 없으면 바로 진료받습니다." },
  { id: "preg_dm", need: "must", role: "wife", stage: "preg", group: "p_mid", kind: "exam", title: "임신성 당뇨 검사", amount: "24~28주", when: "",
    why: "임신성 당뇨는 증상이 없어 검사로만 알 수 있습니다. 관리하면 거대아·난산 위험이 줄어듭니다.",
    detail: "포도당 50g을 마시고 1시간 뒤 혈당을 봅니다. 이상이면 100g 검사로 확진합니다. 모든 임산부가 대상입니다." },
  { id: "preg_tdap", need: "must", role: "wife", stage: "preg", group: "p_mid", kind: "vac", title: "백일해(Tdap) 접종", amount: "27~36주", when: "",
    why: "백일해는 신생아에게 치명적입니다. 엄마가 27~36주에 맞으면 항체가 아기에게 전해져 첫 접종 전 공백을 메웁니다.",
    detail: "엄마가 맞아서 아기를 지키는 접종입니다. 아기가 접종을 시작하기 전까지의 공백을 메웁니다." },
  { id: "preg_class", need: "opt", role: "both", stage: "preg", group: "p_mid", kind: "care", title: "출산준비교실 · 모유수유 교육", amount: "", when: "16주 이후",
    why: "출산 과정·호흡법·수유 자세를 미리 배우면 첫 출산에서 덜 당황합니다. 보건소에서 무료로 열립니다.",
    detail: "보건소에서 무료로 열립니다. 출산 과정, 호흡법, 신생아 돌보기, 수유 자세를 미리 배워 둡니다." },
  { id: "preg_care_plan", need: "opt", role: "husband", stage: "preg", group: "p_mid", kind: "care", title: "산후조리 계획 세우기", amount: "", when: "20주 전후",
    why: "인기 있는 산후조리원은 일찍 마감됩니다. 조리원을 갈지 도우미를 쓸지 미리 정하면 그때 덜 급합니다.",
    detail: "산후조리원 예약 또는 정부지원 산모·신생아 건강관리(도우미 방문). 인기 있는 조리원은 일찍 마감되니 두 곳 이상 알아봅니다." },
  { id: "preg_bag", need: "must", role: "both", stage: "preg", group: "p_mid", kind: "gear", title: "출산가방 싸기", amount: "32주까지", when: "",
    why: "36주가 지나면 언제든 출산할 수 있습니다. 서류(산모수첩·신분증·카드)와 아기 옷을 미리 싸 두면 허둥대지 않습니다.",
    detail: "산모 수첩, 신분증, 국민행복카드, 아기 옷과 속싸개, 수유용품, 충전기. 36주가 지나면 차에 두고 다닙니다." },
  { id: "preg_care_apply", need: "must", role: "husband", stage: "preg", group: "p_late", kind: "benefit", title: "산모·신생아 건강관리 신청", amount: "정부지원 76~117만원", when: "출산 40일 전 ~ 출산 후 60일",
    why: "정부지원 76~117만원이 걸린 제도인데 신청 기간이 짧습니다. 기한을 넘기면 지원금을 못 받습니다.",
    detail: "단태아 첫째 표준형(10일) 서비스가 146만 4천원이고, 소득구간에 따라 76만 4천~116만 5천원을 정부가 지원합니다. 보건소·복지로·정부24에서 신청하고, 바우처는 출산일부터 90일 안에 씁니다." },
  { id: "preg_visit", need: "must", role: "wife", stage: "preg", group: "p_late", kind: "exam", title: "진찰 주기 지키기", amount: "4주 → 2주 → 1주", when: "28주 · 36주 기준",
    why: "후기에는 2주·1주 간격으로 진찰이 촘촘해집니다. 매번 혈압·소변을 봐서 임신중독증을 조기에 잡습니다.",
    detail: "28주까지 4주마다, 36주까지 2주마다, 그 뒤로는 1주마다 진찰합니다. 매번 혈압·체중·소변을 확인합니다." },
  { id: "preg_prebirth", need: "must", role: "wife", stage: "preg", group: "p_late", kind: "exam", title: "분만 전 검사", amount: "36주~", when: "",
    why: "출산 직전 건강 상태를 확인해 분만 중 위험을 줄입니다. B군 연쇄상구균 검사로 신생아 감염도 예방합니다.",
    detail: "혈액·소변·심전도, 필요하면 흉부 X선. B군 연쇄상구균 검사도 이때 합니다." },
  { id: "preg_birth_plan", need: "must", role: "both", stage: "preg", group: "p_late", kind: "care", title: "분만 방법 상담", amount: "", when: "후기",
    why: "응급 상황에서 어떤 분만이 가능한지 미리 정리해 두면 그 순간 판단이 빨라집니다.",
    detail: "자연분만·무통분만·제왕절개 가능성을 담당의와 정리해 둡니다. 응급 상황 때의 판단이 빨라집니다." },
  { id: "preg_leave", need: "must", role: "husband", stage: "preg", group: "p_late", kind: "admin", title: "육아휴직 · 배우자 출산휴가 신청", amount: "출산전후 90일 · 배우자 20일", when: "출산 전 회사 제출",
    why: "배우자 출산휴가 20일은 유급이고 회사에 미리 내야 쓸 수 있습니다. 놓치면 회복기를 혼자 감당하게 됩니다.",
    detail: "배우자 출산휴가는 20일 유급이고, 우선지원대상기업은 20일분 급여(2026년 상한 168만 4,210원)를 지원받습니다. 육아휴직은 부모가 각각 1년, 각각 3개월 이상 쓰면 1년 6개월까지 늘어납니다." },
  { id: "preg_docs", need: "must", role: "husband", stage: "preg", group: "p_late", kind: "admin", title: "출생신고 준비물 미리 보기", amount: "", when: "출산 전",
    why: "서류만 갖추면 신고와 지원금 신청이 한 번에 끝납니다. 모르고 미루면 한 달이 지나 과태료가 붙습니다.",
    detail: "출생증명서(병원), 신고인 신분증, 온라인이면 공동·금융인증서. 출생신고 때 ‘행복출산’ 원스톱으로 지원금을 함께 신청합니다." },
  { id: "preg_help", need: "opt", role: "both", stage: "preg", group: "p_late", kind: "life", title: "산후 도와줄 사람 정하기", amount: "", when: "출산 전",
    why: "첫 2주가 가장 힘듭니다. 도와줄 사람과 날짜를 미리 맞춰 두면 그때 덜 지칩니다.",
    detail: "첫 2주가 가장 힘듭니다. 양가 도움, 남편 휴가 일정, 도우미 날짜를 미리 맞춰 두면 그때 덜 싸웁니다." },
  { id: "preg_emergency", need: "must", role: "both", stage: "preg", group: "p_late", kind: "care", title: "응급 신호 외우기", amount: "", when: "언제든",
    why: "분만이 임박했거나 아기가 힘들다는 신호입니다. 판단이 늦으면 엄마와 아기 모두 위험해집니다.",
    detail: "양수가 흐르거나, 출혈이 있거나, 규칙적인 진통이 5분 간격이면 병원으로 갑니다. 첫 아이는 진통이 규칙적이지 않아도 갈 때가 있습니다." },
  { id: "birth_hepB1", need: "must", role: "both", stage: "birth", group: "b_0", kind: "vac", title: "B형간염 1차", amount: "출생 12시간 내", when: "",
    why: "출생 12시간 안에 맞아야 엄마가 보유자일 때 감염을 막을 수 있습니다. 늦으면 예방 효과가 떨어집니다.",
    detail: "산모가 B형간염 보유자면 면역글로불린을 함께 맞춥니다. 2차는 생후 1개월, 3차는 6개월입니다." },
  { id: "birth_metabolic", need: "must", role: "both", stage: "birth", group: "b_0", kind: "exam", title: "선천성대사이상 검사", amount: "생후 48시간~7일", when: "무료(입원 중)",
    why: "갑상선·대사 질환은 증상이 나타나기 전에 잡아야 장애를 막습니다. 입원 중에 하면 무료라 부담도 없습니다.",
    detail: "발뒤꿈치에서 채혈해 50여 종을 봅니다. 분만병원 입원 중에 하면 무료이고, 외래에서 하면 출생 후 28일 안에 본인부담을 보건소에 청구합니다. 확진검사비는 7만원 한도로 지원됩니다." },
  { id: "birth_hearing", need: "must", role: "both", stage: "birth", group: "b_0", kind: "exam", title: "신생아 청각선별검사", amount: "생후 1개월 내", when: "",
    why: "1개월 안에 확인해야 청각 문제가 있을 때 말이 트이기 전에 치료를 시작할 수 있습니다.",
    detail: "입원 중이면 무료. 외래에서 하면 본인부담을 보건소에 청구합니다. 재검 판정 뒤 확진검사를 받으면 그 비용도 7만원 한도로 지원됩니다." },
  { id: "birth_bcg", need: "must", role: "both", stage: "birth", group: "b_0", kind: "vac", title: "BCG(결핵)", amount: "생후 4주 이내", when: "피내용",
    why: "결핵 예방접종으로 4주 안에 맞춥니다. 국가지원은 피내용만 되니 종류를 확인해야 합니다.",
    detail: "국가지원 대상은 피내용입니다. 경피용은 지원되지 않습니다." },
  { id: "birth_check1", need: "must", role: "both", stage: "birth", group: "b_0", kind: "exam", title: "영유아 건강검진 1차", amount: "생후 14~35일", when: "무료",
    why: "생후 14~35일 첫 검진은 무료입니다. 체중·황달·수유 상태를 봐서 초기 문제를 잡습니다.",
    detail: "문진·진찰·신체계측·건강교육. 출생신고 전이라면 공단(1577-1000)에 사전등록한 뒤 검진기관에서 받습니다." },
  { id: "birth_reg", need: "must", role: "husband", stage: "birth", group: "b_1", kind: "admin", title: "출생신고", amount: "출생 후 1개월 내", when: "부 또는 모",
    why: "이 신고 하나로 아기의 주민등록과 첫 지원금 신청이 시작됩니다. 늦으면 과태료가 붙고 지원도 함께 늦어집니다.",
    detail: "출생일을 첫날로 셉니다(3월 1일생이면 3월 31일까지). 전자가족관계등록시스템에서 출생증명서 사진과 인증서로 온라인 신고도 됩니다. 늦으면 늦은 기간에 따라 1만~5만원의 과태료가 붙습니다." },
  { id: "birth_happy", need: "must", role: "husband", stage: "birth", group: "b_1", kind: "admin", title: "행복출산 원스톱 신청", amount: "", when: "출생신고와 함께",
    why: "출산 직후 지원금은 종류가 많아 따로 신청하다 하나를 빠뜨리기 쉽습니다. 이 창구에서 한 번에 끝내면 누락이 없습니다.",
    detail: "첫만남이용권·부모급여·아동수당·양육수당을 한 번에 신청합니다. 정부24 또는 아기 주민등록지 주민센터(대리인은 방문만 가능). 지자체 출산지원금도 여기에 함께 붙는 경우가 많습니다." },
  { id: "birth_first_meet", need: "must", role: "both", stage: "birth", group: "b_1", kind: "benefit", title: "첫만남이용권", amount: "200만 · 300만원", when: "출생신고와 함께",
    why: "첫째 200만·둘째 300만원이 포인트로 들어옵니다. 쓰지 않고 2년이 지나면 그 금액은 사라집니다.",
    detail: "첫째 200만원, 둘째 이상 300만원. 국민행복카드 포인트로 지급되고 출생일부터 2년 안에 써야 합니다(못 쓴 금액은 소멸). 진료비용으로 받은 카드가 있으면 새로 만들 필요가 없습니다." },
  { id: "birth_parent_pay", need: "must", role: "both", stage: "birth", group: "b_1", kind: "benefit", title: "부모급여", amount: "0세 월 100만원", when: "출생 후 60일 내",
    why: "매달 들어오는 기본 양육비입니다. 신청이 늦으면 그 전 달은 못 받으니 출생 직후에 끝내세요.",
    detail: "0세 월 100만원, 1세 월 50만원(2026년 전년과 동일). 출생일을 포함해 60일 안에 신청하면 출생한 달부터 소급됩니다. 어린이집을 다니면 보육료를 뺀 차액(0세 41만 6천원)을 매월 20일에 받습니다." },
  { id: "birth_child_allow", need: "must", role: "both", stage: "birth", group: "b_1", kind: "benefit", title: "아동수당", amount: "월 10만~12만원", when: "출생 후 60일 내",
    why: "아이가 자라는 동안 매달 나오는 돈입니다. 부모급여와 별도라 함께 신청해 두면 계속 받습니다.",
    detail: "2026년부터 만 9세 미만(2030년까지 13세 미만으로 단계 확대). 수도권 10만원, 비수도권 10만 5천원, 인구감소지역 11~12만원. 부모급여·양육수당과 별도로 계속 나옵니다." },
  { id: "birth_insurance", need: "must", role: "husband", stage: "birth", group: "b_1", kind: "admin", title: "아기 건강보험 피부양자 등록", amount: "", when: "출생신고 후",
    why: "신고가 늦으면 병원비를 본인이 내는 기간이 생깁니다. 14일 안에 올리면 출생일부터 적용됩니다.",
    detail: "직장가입자의 자녀는 출생한 날부터 피부양자 자격이 생깁니다. 신고는 자격 취득일로부터 14일 안에, 90일이 지나면 신고한 날부터 적용되니 일찍 올려 주세요. 공단(1577-1000)·홈페이지·앱·주민센터에서 됩니다." },
  { id: "birth_care_use", need: "must", role: "husband", stage: "birth", group: "b_1", kind: "benefit", title: "산모·신생아 건강관리 이용", amount: "출산 후 90일 내", when: "도우미 방문",
    why: "도우미를 쓸 거라면 지원 기간이 정해져 있습니다. 남은 기간에 맞춰 계약하지 않으면 지원이 사라집니다.",
    detail: "신청은 출산 후 60일 안에, 바우처는 출산일부터 90일 안에 사용합니다. 업체는 본인이 직접 골라 계약하고, 계약 뒤에는 기간을 바꿀 수 없습니다. 지자체에 따라 신청 기한을 30일로 안내하는 곳도 있어 보건소에 확인하세요." },
  { id: "birth_vac2", need: "must", role: "both", stage: "birth", group: "b_1", kind: "vac", title: "생후 1개월 — B형간염 2차", amount: "1개월", when: "",
    why: "2차를 맞아야 1차 면역이 완성됩니다. 6개월 3차까지 이어야 B형간염을 막을 수 있습니다.",
    detail: "3차는 생후 6개월입니다. 접종일정은 예방접종도우미(nip.kdca.go.kr)에서 아이 생년월일로 확인할 수 있습니다." },
  { id: "birth_mom", need: "must", role: "wife", stage: "birth", group: "b_2", kind: "care", title: "산모 회복과 6주 검진", amount: "출산 후 6주", when: "",
    why: "출산 뒤 몸은 6주에 걸쳐 회복됩니다. 이 검진에서 회복이 더딘 부분을 찾아 치료를 시작합니다.",
    detail: "자궁 회복과 상처를 확인합니다. 무리한 집안일과 운동은 미루고, 잠을 쪼개서라도 자는 것이 회복에 가장 좋습니다." },
  { id: "birth_depression", need: "must", role: "both", stage: "birth", group: "b_2", kind: "care", title: "산후 우울 체크", amount: "2~6주", when: "",
    why: "산후우울은 의지로 버티는 문제가 아니라 치료가 필요한 병입니다. 일찍 잡으면 아기 돌봄도 덜 힘들어집니다.",
    detail: "2주 넘게 우울감·불면·불안이 이어지면 보건소나 전문 상담을 받습니다. 산후 우울은 의지의 문제가 아니고, 치료하면 좋아집니다." },
  { id: "birth_feeding", need: "opt", role: "wife", stage: "birth", group: "b_2", kind: "care", title: "수유 상담", amount: "", when: "첫 2주",
    why: "잘 먹고 있는지는 소변 횟수로 확인합니다. 수유량이 걱정되면 혼자 고민하지 말고 상담을 받으세요.",
    detail: "모유든 분유든 하루 6~8번 이상 소변을 보는지 봅니다. 유방 통증이나 수유량 걱정은 보건소 모유수유 상담실에 문의하세요." },
  { id: "birth_parental_pay", need: "must", role: "both", stage: "birth", group: "b_2", kind: "benefit", title: "육아휴직 급여 신청", amount: "월 최대 250만원", when: "휴직 시작 후",
    why: "육아휴직 급여는 최대 250만원까지 나옵니다. 휴직 후 신청해야 받을 수 있으니 기한을 챙기세요.",
    detail: "1~3개월 통상임금 100%(상한 250만원), 4~6개월 100%(상한 200만원), 7개월 이후 80%(상한 160만원). 하한은 70만원입니다. 고용센터에 휴직 확인서를 내고 신청합니다." },
  { id: "birth_gear", need: "must", role: "both", stage: "birth", group: "b_2", kind: "gear", title: "신생아 준비물", amount: "", when: "퇴원 전",
    why: "퇴원 첫날부터 바로 필요한 물건입니다. 미리 준비해 두면 첫 밤이 덜 허둥대고, 첫만남이용권으로 사면 부담도 줄어듭니다.",
    detail: "기저귀(신생아용), 배냇저고리·속싸개, 수유용품, 아기 욕조, 체온계, 퇴원복 한 벌. 첫만남이용권으로 기저귀·수유용품을 사면 체감이 큽니다." },
  { id: "birth_local", need: "must", role: "both", stage: "birth", group: "b_2", kind: "benefit", title: "지자체 출산지원금 확인", amount: "지역별", when: "출생 후",
    why: "같은 달에 태어나도 사는 지역에 따라 받는 돈이 다릅니다. 신청 기한이 짧은 곳이 많아 확인하지 않으면 놓칩니다.",
    detail: "출산지원금·산후조리비는 지자체마다 금액과 기한이 다릅니다. 거주지 구청·주민센터에서 확인하세요. 복지로에서 ‘출산 지원’을 검색해도 됩니다." },
  { id: "baby_vac2m", need: "must", role: "both", stage: "baby", group: "y_0", kind: "vac", title: "생후 2개월 — 기초접종 5종", amount: "2개월", when: "",
    why: "치명적인 감염을 막는 기초 면역이 이때 시작됩니다. 로타바이러스 1차는 기한이 짧아 미루면 못 맞습니다.",
    detail: "DTaP·폴리오(IPV)·Hib·폐렴구균(PCV)·로타바이러스 1차. 6가 혼합백신으로 한 번에 맞을 수 있습니다. 로타 1차는 생후 14주 6일까지 꼭 맞춰야 하니 일정이 밀리면 안 됩니다." },
  { id: "baby_vac4m", need: "must", role: "both", stage: "baby", group: "y_0", kind: "vac", title: "생후 4개월 — 2차", amount: "4개월", when: "",
    why: "2개월 접종의 2차로, 두 번 맞아야 면역이 충분해집니다. 일정이 밀리면 보호가 약해집니다.",
    detail: "DTaP·IPV·Hib·PCV·로타 2차. 2개월 접종과 같은 묶음으로 진행됩니다." },
  { id: "baby_vac6m", need: "must", role: "both", stage: "baby", group: "y_0", kind: "vac", title: "생후 6개월 — 3차 + 독감 시작", amount: "6개월", when: "",
    why: "3차로 기초접종이 완성되고 6개월부터 독감 대상이 됩니다. 독감은 첫해에 4주 간격 2회를 맞습니다.",
    detail: "DTaP·IPV·Hib·PCV·로타 3차. 생후 6개월부터 인플루엔자 접종 대상이고, 첫해는 4주 간격으로 2회 맞습니다." },
  { id: "baby_check2", need: "must", role: "both", stage: "baby", group: "y_0", kind: "exam", title: "영유아 건강검진 2차", amount: "4~6개월", when: "무료",
    why: "4~6개월 검진으로 성장·발달을 확인합니다. 예방접종과 같은 날 잡으면 한 번에 끝납니다.",
    detail: "문진·진찰·신체계측·건강교육. 예방접종 일정과 겹치면 같은 날 함께 잡아도 됩니다." },
  { id: "baby_food", need: "must", role: "both", stage: "baby", group: "y_0", kind: "care", title: "이유식 시작", amount: "생후 6개월", when: "",
    why: "6개월부터는 모유·분유만으로 철분이 부족해집니다. 이유식으로 철분을 채워야 빈혈을 막습니다.",
    detail: "철분이 든 쌀죽부터 한 가지씩 늘립니다. 늦어도 6개월 안에 시작하고, 알레르기 반응을 2~3일 지켜봅니다." },
  { id: "baby_sleep", need: "must", role: "both", stage: "baby", group: "y_0", kind: "care", title: "안전한 수면 습관", amount: "0~12개월", when: "",
    why: "영아돌연사는 대부분 생후 6개월 안에 생깁니다. 잠자리 환경만 바꿔도 위험을 크게 낮출 수 있습니다.",
    detail: "등 대고 재우고, 딱딱한 매트에 범퍼·쿠션·인형 없이. 같이 잘 때는 어른 이불과 베개에 주의합니다." },
  { id: "baby_tummy", need: "opt", role: "both", stage: "baby", group: "y_0", kind: "care", title: "엎드려 놀기(tummy time)", amount: "2개월부터", when: "하루 여러 번",
    why: "목과 어깨 힘이 붙으면 뒤집기와 앉기가 빨라집니다. 짧게 여러 번이면 충분합니다.",
    detail: "깨어 있고 보호자가 지켜볼 때만, 짧게 여러 번. 목과 어깨 힘, 뒤집기의 바탕이 됩니다." },
  { id: "baby_daycare", need: "opt", role: "both", stage: "baby", group: "y_0", kind: "admin", title: "어린이집 입소 대기 신청", amount: "", when: "출생신고 후 바로",
    why: "0세반은 자리가 적어 늦게 신청하면 원하는 곳에 못 갑니다. 지금 안 써도 넣어 두면 나중에 선택지가 생깁니다.",
    detail: "아이사랑 보육서비스(childcare.go.kr)에서 온라인으로 신청합니다. 0세반은 자리가 적어 일찍 넣어 둘수록 좋고, 희망 어린이집을 여러 곳 고를 수 있습니다." },
  { id: "baby_idolbom", need: "opt", role: "both", stage: "baby", group: "y_0", kind: "benefit", title: "아이돌봄서비스 신청", amount: "시간당 1만 2,790원", when: "0세부터",
    why: "급할 때는 바로 쓸 수 없습니다. 미리 신청해 두면 갑자기 돌봄이 필요할 때 바로 이용할 수 있습니다.",
    detail: "기준 중위소득 250% 이하 가구는 정부지원을 받습니다(연 960시간). 영아 돌봄수당이 시간당 2,000원 더 붙고, 다자녀·인구감소지역은 본인부담이 더 줄어듭니다. 복지로나 주민센터에서 신청하고 idolbom.go.kr에서 이용합니다." },
  { id: "baby_check3", need: "must", role: "both", stage: "baby", group: "y_1", kind: "exam", title: "영유아 건강검진 3차", amount: "9~12개월", when: "+ 발달선별검사",
    why: "발달은 일찍 알아챌수록 도울 수 있습니다. 앉기·기기·손짓을 이 검진에서 처음 확인합니다.",
    detail: "이번부터 발달선별검사와 상담이 들어갑니다. 앉기·기기·손짓 같은 발달을 함께 확인합니다." },
  { id: "baby_vac12", need: "must", role: "both", stage: "baby", group: "y_1", kind: "vac", title: "생후 12개월 — MMR · 수두 · Hib/PCV 4차", amount: "12~15개월", when: "",
    why: "홍역·수두는 한 번 걸리면 위험한 병이라 1차를 제때 맞혀야 합니다. A형간염·일본뇌염도 이때 시작합니다.",
    detail: "MMR 1차, 수두, Hib·폐렴구균 4차. A형간염 1차와 일본뇌염도 12개월 이후에 시작합니다(백신 종류에 따라 횟수가 다름)." },
  { id: "baby_move", need: "must", role: "husband", stage: "baby", group: "y_1", kind: "care", title: "기기 · 잡고 서기", amount: "7~12개월", when: "",
    why: "기기 시작하면 집 안 사고가 가장 많이 늡니다. 한 번 점검해 두면 응급실 갈 일이 크게 줄어듭니다.",
    detail: "집 안 모서리 보호, 계단 난간, 콘센트 막개, 끓는 물·화장실 문을 이 시기에 함께 점검합니다." },
  { id: "baby_lang", need: "opt", role: "both", stage: "baby", group: "y_1", kind: "care", title: "옹알이와 첫 낱말", amount: "9~12개월", when: "",
    why: "이 시기의 반응이 언어·사회성 발달의 첫 신호입니다. 다르면 일찍 검사받아 지원을 받을 수 있습니다.",
    detail: "이름을 부르면 돌아보는지, ‘안돼’를 알아듣는지, 손가락으로 가리키는지 봅니다. 첫 낱말은 대개 첫 생일 전후입니다." },
  { id: "baby_check4", need: "must", role: "both", stage: "baby", group: "y_2", kind: "exam", title: "영유아 건강검진 4차 + 구강검진", amount: "18~24개월", when: "구강 18~29개월",
    why: "18~24개월 검진은 말·걸음·사회성 상담이 중심입니다. 첫 구강검진으로 충치도 미리 막습니다.",
    detail: "발달선별검사가 이어지고 첫 구강검진이 시작됩니다. 이 시기 검진에서 말·걸음·사회성 상담을 많이 합니다." },
  { id: "baby_vac18", need: "must", role: "both", stage: "baby", group: "y_2", kind: "vac", title: "DTaP 4차", amount: "15~18개월", when: "",
    why: "DTaP 4차로 디프테리아·파상풍·백일해 면역을 유지합니다. 일본뇌염 2차도 이 무렵입니다.",
    detail: "일본뇌염 2차(사백신은 1개월 뒤)도 이 무렵입니다. 4차부터는 제조사가 달라도 됩니다." },
  { id: "baby_care_change", need: "must", role: "husband", stage: "baby", group: "y_2", kind: "admin", title: "보육료 ↔ 양육수당 전환", amount: "24개월", when: "",
    why: "자동으로 바뀌지 않아 신청을 놓치면 지원이 끊깁니다. 어린이집을 다니기 시작하거나 그만둘 때 꼭 바꿔 신청하세요.",
    detail: "어린이집을 다니면 보육료, 집에서 키우면 24개월부터 양육수당. 바꿀 때는 반드시 변경 신청을 해야 하고, 자동으로 바뀌지 않습니다." },
  { id: "baby_talk", need: "opt", role: "both", stage: "baby", group: "y_2", kind: "care", title: "말이 늦는지 확인", amount: "18~24개월", when: "",
    why: "말이 늦는 건 대개 나중에 따라잡지만, 일찍 상담하면 더 빨리 도울 수 있습니다. 검진 때 물어보면 됩니다.",
    detail: "두 살 무렵 두 낱말을 붙여 말하는지, 눈을 맞추고 요구를 표현하는지 봅니다. 걱정되면 검진 때 발달 상담을 받고, 필요하면 아이사랑·보건소의 발달 지원을 연결합니다." },
  { id: "baby_screen", need: "opt", role: "both", stage: "baby", group: "y_2", kind: "life", title: "화면 시간 정하기", amount: "만 2세", when: "",
    why: "영상이 말과 상호작용을 대신하면 발달이 늦어질 수 있습니다. 미리 규칙을 정하면 매번 싸우지 않아도 됩니다.",
    detail: "두 살 전에는 영상 노출을 최소로. 식사 때와 잠들기 전에는 화면을 끄는 규칙을 집안에서 같이 정합니다." },
  { id: "baby_check5", need: "must", role: "both", stage: "baby", group: "y_3", kind: "exam", title: "영유아 건강검진 5차 + 구강검진", amount: "30~36개월", when: "구강 30~41개월",
    why: "세 살 무렵이면 발달 차이가 드러납니다. 이 검진에서 상담하고 필요하면 치료로 이어집니다.",
    detail: "키·몸무게·발달을 다시 확인합니다. 세 살 무렵이면 어린이집·유치원 적응 상담도 함께 합니다." },
  { id: "baby_yangyuk", need: "must", role: "both", stage: "baby", group: "y_3", kind: "benefit", title: "양육수당", amount: "월 10만원", when: "24~86개월",
    why: "집에서 키우면 24개월부터 월 10만원이 나옵니다. 신청일부터 지급돼 늦게 신청하면 그만큼 못 받습니다.",
    detail: "어린이집·유치원·종일제 아이돌봄을 쓰지 않고 집에서 키울 때. 신청일부터 지급되고 매월 25일에 들어옵니다. 농어촌·장애아동은 금액이 더 높습니다." },
  { id: "baby_je3", need: "must", role: "both", stage: "baby", group: "y_3", kind: "vac", title: "일본뇌염 3차", amount: "24~35개월", when: "",
    why: "일본뇌염 3차로 면역을 완성합니다. 사백신·생백신에 따라 횟수가 다르니 접종 기록을 확인하세요.",
    detail: "사백신 기준. 생백신은 12개월 뒤 2차로 마칩니다." },
  { id: "baby_check6", need: "must", role: "both", stage: "baby", group: "y_3", kind: "exam", title: "영유아 건강검진 6차", amount: "42~48개월", when: "구강 42~53개월",
    why: "42~48개월 검진과 구강검진으로 시력·청각·말을 확인합니다. 검진은 만 6세까지 이어집니다.",
    detail: "36개월을 넘어서도 검진은 만 6세(71개월)까지 이어집니다. 7차 54~60개월, 8차 66~71개월이고 8차에는 예방접종 확인이 들어갑니다." },
  { id: "baby_nuri", need: "must", role: "both", stage: "baby", group: "y_3", kind: "benefit", title: "유아 무상교육 · 보육", amount: "4~5세", when: "2026.3~",
    why: "4세까지 학부모 부담이 지원됩니다. 별도 신청 없이 자동 적용되니 실제로 빠졌는지만 확인하세요.",
    detail: "2026년 3월부터 5세에 이어 4세까지 확대되었습니다. 공립유치원 월 2만원, 사립유치원 월 11만원, 어린이집 월 7만원 수준의 학부모 부담이 지원됩니다." },
  { id: "baby_potty", need: "opt", role: "both", stage: "baby", group: "y_3", kind: "care", title: "배변 연습 · 스스로 하기", amount: "24~36개월", when: "",
    why: "아이가 관심을 보일 때 시작해야 빨리 배웁니다. 서두르면 오히려 더 늦어집니다.",
    detail: "아이가 관심을 보일 때 시작합니다. 서두르면 더 늦어집니다. 낮잠·밤 기저귀는 그 뒤에 자연스럽게." },
  { id: "baby_play", need: "opt", role: "both", stage: "baby", group: "y_3", kind: "life", title: "놀이 · 그림책 루틴", amount: "", when: "매일",
    why: "함께 놀고 책을 읽어 주는 시간이 말과 애정을 키웁니다. 짧아도 매일 반복하는 게 효과적입니다.",
    detail: "짧게 자주, 아이가 고른 놀이를 함께. 하루 10분 그림책이면 충분하고, 같은 책을 반복해 읽어 달라는 것이 정상입니다." },
];

export const BABY_BENEFITS: BabyBenefit[] = [
  { id: "bn_amh", stage: "ready", title: "임신 사전건강관리 (여성·남성)", amount: "여성 최대 13만 · 남성 5만원",
    who: "만 20~49세 남녀 모두(결혼·자녀 여부 무관), 15~19세 부부, 내국인 배우자가 있는 외국인", when: "29세 이하·30~34세·35~49세 주기별 1회, 최대 3회",
    how: "e보건소 온라인 또는 주소지 보건소 방문 → 검사의뢰서 → 참여 의료기관에서 3개월 내 검사 → 검사일로부터 1개월 내 청구",
    note: "신청 전에 받은 검사는 소급되지 않고, 참여 의료기관이 아니면 지원되지 않습니다.",
    links: [{ label: "공공보건포털 e보건소", url: "https://www.e-health.go.kr" }] },
  { id: "bn_folic", stage: "preg", title: "엽산제 · 철분제", amount: "엽산 최대 3개월분 · 철분 최대 5개월분",
    who: "보건소에 등록한 임산부", when: "엽산은 임신 전후 3개월, 철분제는 임신 16주~분만 전",
    how: "정부24 ‘맘편한임신’·e보건소 온라인(건강기능식품 택배) 또는 보건소 방문(의약품)",
    note: "지자체에 따라 수량과 지급 방식이 다릅니다.",
    links: [{ label: "정부24", url: "https://www.gov.kr" }] },
  { id: "bn_card", stage: "preg", title: "국민행복카드 임신·출산 진료비", amount: "임신 1회당 100만원 · 다태아 140만원",
    who: "임신·출산(유산·사산 포함)이 확인된 건강보험 가입자 또는 피부양자", when: "임신 확인일 ~ 분만예정일(출산일)로부터 2년",
    how: "산부인과에서 확인란 작성 → 국민건강보험공단 지사·카드사·정부24·앱에서 신청",
    note: "분만취약지 거주자는 20만원 추가. 태어난 아기의 2세 미만 진료비에도 쓸 수 있습니다.",
    links: [{ label: "국민건강보험공단", url: "https://www.nhis.or.kr/nhis/policy/wbhada13900m01.do" }] },
  { id: "bn_highrisk", stage: "preg", title: "고위험 임산부 의료비", amount: "본인부담의 90% · 1인당 300만원",
    who: "조기진통·전치태반·중증 임신중독증 등 19대 고위험 임신질환으로 입원치료한 임산부", when: "분만일로부터 6개월 이내 신청",
    how: "주소지 보건소 방문, e보건소·아이마중 앱 온라인 신청",
    note: "소득기준은 없습니다. 병실입원료와 식대는 제외됩니다.",
    links: [{ label: "공공보건포털 e보건소", url: "https://www.e-health.go.kr" }] },
  { id: "bn_infert", stage: "ready", title: "난임부부 시술비", amount: "신선배아 110만 · 동결 50만 · 인공수정 30만원",
    who: "난임 진단서를 받은 부부(사실혼 1년 이상 포함)", when: "출산당 체외수정 20회·인공수정 5회(건강보험 적용·차감 시)",
    how: "여성 주소지 보건소나 e보건소 신청 → 지원결정통지서 → 시술 후 청구",
    note: "건강보험 본인부담률 30%, 시술비는 본인부담의 90%를 지원. 공난포 등 의학적 중단은 횟수 차감 없이 지원됩니다.",
    links: [{ label: "공공보건포털 e보건소", url: "https://www.e-health.go.kr" }] },
  { id: "bn_farm", stage: "preg", title: "임산부 친환경농산물 꾸러미", amount: "월 1회 이상(2026년 7월 시작)",
    who: "임산부", when: "2026년 7월부터",
    how: "거주지 보건소·지자체 신청 경로 확인",
    note: "2026년 새로 시작한 사업으로 16만 명 규모입니다. 지자체별 신청 방법이 다를 수 있습니다.",
    links: [{ label: "2026년 달라지는 민생 정책", url: "https://www.korea.kr" }] },
  { id: "bn_first", stage: "birth", title: "첫만남이용권", amount: "첫째 200만 · 둘째 이상 300만원",
    who: "2024년 1월 1일 이후 출생해 주민등록번호를 받은 아동", when: "사용기간은 출생일부터 2년. 신청 뒤 30일 내 지급",
    how: "복지로·정부24 온라인 또는 아기 주소지 행정복지센터. 출생신고 때 행복출산으로 함께 신청",
    note: "국민행복카드 포인트로 지급. 유흥·사행·레저·면세점 등 일부 업종은 사용 불가.",
    links: [{ label: "정부24", url: "https://www.gov.kr/portal/service/serviceInfo/135200005015" }] },
  { id: "bn_parent", stage: "birth", title: "부모급여", amount: "0세 월 100만 · 1세 월 50만원",
    who: "만 2세 미만(0~23개월) 모든 아동", when: "출생일 포함 60일 내 신청 시 출생한 달부터 소급",
    how: "출생신고 시 원스톱, 복지로·정부24, 읍면동 행정복지센터",
    note: "어린이집 이용 시 보육료를 뺀 차액을 지급(0세 41만 6천원, 1세는 차액 없음). 가정양육은 매월 25일 입금.",
    links: [{ label: "보건복지부", url: "https://mohw.go.kr/menu.es?mid=a10711030600" }] },
  { id: "bn_child", stage: "birth", title: "아동수당", amount: "월 10만 ~ 12만원",
    who: "2026년 기준 만 9세 미만 아동(2030년까지 만 13세 미만으로 확대)", when: "매월 25일 지급. 출생 후 60일 내 신청 시 소급",
    how: "복지로·정부24, 읍면동 행정복지센터",
    note: "수도권 10만, 비수도권 10만 5천, 인구감소지역 우대 11만·특별 12만원. 지역사랑상품권 수령 시 1만원 추가.",
    links: [{ label: "보건복지부", url: "https://mohw.go.kr/menu.es?mid=a10711030100" }] },
  { id: "bn_care", stage: "birth", title: "산모·신생아 건강관리 (산후도우미)", amount: "정부지원 76만 4천 ~ 116만 5천원",
    who: "소득·출산순위에 따라. 기준중위소득 150% 이하 우선, 초과 가구도 예외지원", when: "출산예정일 40일 전 ~ 출산 후 60일 신청, 바우처는 출산일부터 90일 내 사용",
    how: "보건소·복지로·정부24 신청 → 유형 판정 → 본인이 업체 선택·계약",
    note: "단태아 첫째 표준형(10일) 서비스 146만 4천원 기준. 기초수급·차상위는 116만 5천원, 150% 이하는 100만 2천원, 초과(예외)는 76만 4천원 지원.",
    links: [{ label: "보건복지부 2026년 사업안내", url: "https://www.mohw.go.kr" }] },
  { id: "bn_check", stage: "baby", title: "영유아 건강검진", amount: "무료 (1~8차 + 구강검진 4회)",
    who: "생후 14일 ~ 71개월 영유아(건강보험·의료급여)", when: "1차 14~35일, 2차 4~6개월, 3차 9~12개월, 4차 18~24개월, 5차 30~36개월, 6차 42~48개월, 7차 54~60개월, 8차 66~71개월",
    how: "검진기관 예약 후 방문. 검진표는 공단이 전자문서로 발송",
    note: "구강검진은 18~29 / 30~41 / 42~53 / 54~65개월. 기간 내 검진은 전액 무료입니다.",
    links: [{ label: "국민건강보험공단", url: "https://www.nhis.or.kr/nhis/healthin/wbhaca04800m01.do" }] },
  { id: "bn_vac", stage: "baby", title: "국가예방접종", amount: "무료 (12세 이하 어린이)",
    who: "2013년 1월 1일 이후 출생아", when: "표준예방접종일정에 따라",
    how: "지정 의료기관 방문. 예방접종도우미에서 아이 일정 조회",
    note: "B형간염·BCG·DTaP·폴리오·Hib·폐렴구균·로타·MMR·수두·A형간염·일본뇌염·인플루엔자 등이 포함됩니다.",
    links: [{ label: "예방접종도우미", url: "https://nip.kdca.go.kr" }] },
  { id: "bn_screen", stage: "birth", title: "신생아 선별검사", amount: "입원 중 무료 · 확진검사 7만원 한도",
    who: "모든 신생아", when: "대사이상은 생후 48시간~7일, 청각은 생후 1개월 내",
    how: "분만병원에서 시행. 외래에서 했다면 보건소에 본인부담 청구",
    note: "대사이상 선별검사는 출생 후 28일 내 검사분의 본인부담을, 확진·청각 확진검사는 7만원 한도로 지원합니다.",
    links: [{ label: "공공보건포털 e보건소", url: "https://www.e-health.go.kr" }] },
  { id: "bn_preterm", stage: "birth", title: "미숙아 · 선천성이상아 의료비", amount: "최대 400만 ~ 2,000만원",
    who: "출생체중 2.5kg 미만 또는 37주 미만 미숙아, 출생 후 2년 내 선천성이상 질환(Q코드) 진단·수술아", when: "퇴원일로부터 6개월 내 신청",
    how: "신생아 주소지 관할 보건소",
    note: "체중이 적을수록 한도가 커집니다(1kg 미만 2,000만원). 선천성이상아는 700만원 이내.",
    links: [{ label: "공공보건포털 e보건소", url: "https://www.e-health.go.kr" }] },
  { id: "bn_yangyuk", stage: "baby", title: "가정양육수당", amount: "월 10만원",
    who: "어린이집·유치원·종일제 아이돌봄을 쓰지 않는 24~86개월 미취학 아동", when: "신청일부터, 매월 25일 지급",
    how: "복지로·정부24, 읍면동 행정복지센터",
    note: "농어촌은 24~35개월 15만 6천원, 장애아동은 24~35개월 20만원. 아동수당은 별도로 계속 나옵니다.",
    links: [{ label: "복지로", url: "https://www.bokjiro.go.kr" }] },
  { id: "bn_idolbom", stage: "baby", title: "아이돌봄서비스", amount: "시간당 1만 2,790원(정부지원 시 차감)",
    who: "12세 이하 아동 가정. 정부지원은 기준중위소득 250% 이하", when: "연 960시간(취약가구 1,080시간)",
    how: "복지로·주민센터에서 지원 신청 후 idolbom.go.kr에서 이용",
    note: "영아 돌봄수당 시간당 2,000원 추가, 다자녀·인구감소지역은 본인부담 추가 경감. 2026년 4월부터 아이돌봄사 국가자격제 시행.",
    links: [{ label: "성평등가족부", url: "https://www.korea.kr/news/policyNewsView.do?newsId=148958189" }] },
  { id: "bn_nuri", stage: "baby", title: "유아 무상교육 · 보육", amount: "4~5세 (2026년 3월부터 4세 확대)",
    who: "유치원·어린이집을 다니는 4~5세", when: "2026년 3월부터",
    how: "별도 신청 없이 재원 기관을 통해 지원",
    note: "공립유치원 월 2만원, 사립유치원 월 11만원, 어린이집 월 7만원 수준의 학부모 부담이 지원됩니다.",
    links: [{ label: "교육부·정책브리핑", url: "https://www.korea.kr/news/policyFocusView.do?newsId=148957953" }] },
  { id: "bn_work", stage: "birth", title: "출산전후휴가 · 배우자 출산휴가 · 육아휴직", amount: "90일 · 20일 · 월 최대 250만원",
    who: "근로자(고용보험 가입)", when: "출산전후휴가는 출산 전후, 배우자휴가는 출산일 전후 20일, 육아휴직은 자녀 1명당 부모 각 1년",
    how: "회사에 신청하고 급여는 고용센터에 청구",
    note: "출산전후휴가 급여 상한 660만원(다태아 880만원·120일, 미숙아 100일). 배우자 출산휴가 급여 상한 168만 4,210원(2026년). 육아휴직은 부모 각 3개월 이상 사용 시 각 1년 6개월.",
    links: [{ label: "고용노동부 고시(2026.1.1 시행)", url: "https://www.law.go.kr" }] },
  { id: "bn_pension", stage: "birth", title: "국민연금 출산크레딧", amount: "첫째부터 12개월 인정",
    who: "출산·입양한 국민연금 가입자", when: "2026년 1월 1일부터",
    how: "별도 신청 없이 출생·입양 신고 자료로 반영",
    note: "기존에는 둘째부터 12개월이었고, 2026년부터 첫째도 인정되며 50개월 상한이 폐지되었습니다.",
    links: [{ label: "2026년 달라지는 민생 정책", url: "https://www.korea.kr" }] },
];

export const BABY_SCHEDULE: BabySchedule[] = [
  { when: "출생 직후", kind: "접종", title: "B형간염 1차 (12시간 내)", item: "birth_hepB1" },
  { when: "생후 3~7일", kind: "검사", title: "선천성대사이상 검사", item: "birth_metabolic" },
  { when: "생후 4주 이내", kind: "접종", title: "BCG(결핵)", item: "birth_bcg" },
  { when: "생후 1개월", kind: "접종", title: "B형간염 2차", item: "birth_vac2" },
  { when: "생후 14~35일", kind: "검진", title: "영유아 건강검진 1차", item: "birth_check1" },
  { when: "출생 후 1개월 내", kind: "행정", title: "출생신고 · 행복출산 원스톱", item: "birth_reg" },
  { when: "생후 1개월 내", kind: "검사", title: "신생아 청각선별검사", item: "birth_hearing" },
  { when: "생후 2개월", kind: "접종", title: "DTaP·IPV·Hib·PCV·로타 1차", item: "baby_vac2m" },
  { when: "생후 4개월", kind: "접종", title: "위 5종 2차", item: "baby_vac4m" },
  { when: "생후 4~6개월", kind: "검진", title: "영유아 건강검진 2차", item: "baby_check2" },
  { when: "생후 6개월", kind: "접종", title: "위 5종 3차 + 인플루엔자 시작", item: "baby_vac6m" },
  { when: "생후 9~12개월", kind: "검진", title: "영유아 건강검진 3차(+발달선별)", item: "baby_check3" },
  { when: "생후 12개월", kind: "접종", title: "MMR 1차 · 수두 · Hib/PCV 4차", item: "baby_vac12" },
  { when: "생후 12~23개월", kind: "접종", title: "A형간염 1~2차 · 일본뇌염 1~2차", item: "baby_vac12" },
  { when: "생후 15~18개월", kind: "접종", title: "DTaP 4차", item: "baby_vac18" },
  { when: "생후 18~24개월", kind: "검진", title: "영유아 건강검진 4차", item: "baby_check4" },
  { when: "생후 18~29개월", kind: "검진", title: "구강검진 1차", item: "baby_check4" },
  { when: "생후 24개월", kind: "행정", title: "양육수당 · 보육료 전환 신청", item: "baby_care_change" },
  { when: "생후 24~35개월", kind: "접종", title: "일본뇌염 3차", item: "baby_je3" },
  { when: "생후 30~36개월", kind: "검진", title: "영유아 건강검진 5차 + 구강", item: "baby_check5" },
  { when: "생후 42~48개월", kind: "검진", title: "영유아 건강검진 6차 + 구강", item: "baby_check6" },
  { when: "생후 54~60개월", kind: "검진", title: "영유아 건강검진 7차 + 구강", item: "" },
  { when: "생후 66~71개월", kind: "검진", title: "영유아 건강검진 8차(예방접종 확인)", item: "" },
  { when: "만 4세", kind: "접종", title: "DTaP 5차 · 폴리오 4차", item: "" },
  { when: "만 4~6세", kind: "접종", title: "MMR 2차", item: "" },
  { when: "만 4~5세", kind: "지원", title: "유아 무상교육·보육(2026.3~)", item: "baby_nuri" },
];

/** 항목이 어느 화면 단계에 속하는지 — 원래 단계 4개를 3단계로 접는다. */
export function babyStepOfStage(stage: BabyStage): BabyStepKey {
  if (stage === 'baby') return 'birth';
  return stage;
}

/** 이 화면 단계에 속한 체크 항목 */
export function babyItemsOfStep(step: BabyStepKey): BabyItem[] {
  return BABY_ITEMS.filter((item) => babyStepOfStage(item.stage) === step);
}

/** 체크리스트 전체 개수 — 머리 카드의 진행률이 쓴다. */
export const BABY_TOTAL = BABY_ITEMS.length;
