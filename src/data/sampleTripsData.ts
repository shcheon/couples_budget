/**
 * 노션 여행 페이지(2022~2026)에서 옮긴 샘플 여행 데이터 (v1.18.74).
 * 이탈리아는 tripItaly.ts 에 따로 있고, 여기는 나머지 여행들이다.
 * 여권번호 등 민감정보는 포함하지 않는다.
 */

import type { SampleTripData } from './sampleTrips';

export const NOTION_SAMPLE_TRIPS: SampleTripData[] = [
  {
    "trip": {
      "id": "ganghwa-2022",
      "emoji": "🏕️",
      "name": "강화도 캠핑",
      "start": "2022-10-16",
      "end": "2022-10-17",
      "route": "강화도 바다로 글램핑",
      "overview": "1박 2일 강화도 바다로 글램핑. 수건·치약·칫솔 개인 지참. 냉난방기, 식기류, 전기밥솥, 전기포트, 전자렌지(세척실), 휴대용 가스버너 제공."
    },
    "days": [
      {
        "day": 1,
        "date": "2022-10-16",
        "dateText": "2022.10.16 (일)",
        "label": "바다로 글램핑",
        "title": "바다로 글램핑",
        "items": [
          {
            "tag": "기타",
            "title": "바다로 글램핑 입실",
            "state": "예약완료",
            "memo": "추가 인원 시 메모리폼 패드, 이불세트, 전기장판(동절기) 제공"
          }
        ]
      },
      {
        "day": 2,
        "date": "2022-10-17",
        "dateText": "2022.10.17 (월)",
        "label": "체크아웃",
        "title": "체크아웃",
        "items": []
      }
    ],
    "transport": [],
    "stays": [
      {
        "name": "바다로 글램핑",
        "area": "강화도",
        "nights": "1박",
        "dates": "2022-10-16 ~ 2022-10-17",
        "memo": "냉난방기, 식기류, 전기밥솥, 전기포트, 전자렌지(세척실), 휴대용 가스버너 제공",
        "price": 0
      }
    ],
    "checks": [
      {
        "key": "packing",
        "emoji": "🧳",
        "title": "개인 지참",
        "items": [
          {
            "id": "towel",
            "label": "수건",
            "done": false
          },
          {
            "id": "toothpaste",
            "label": "치약",
            "done": false
          },
          {
            "id": "toothbrush",
            "label": "칫솔",
            "done": false
          }
        ]
      }
    ],
    "shops": [],
    "costItems": [],
    "dailyItems": []
  },
  {
    "trip": {
      "id": "europe-2023",
      "emoji": "🇨🇭",
      "name": "유럽여행",
      "start": "2023-04-27",
      "end": "2023-05-07",
      "route": "인천 → 취리히 → 베아텐베르크(인터라켄) → 파리 → 인천",
      "overview": "9박 11일 스위스·프랑스 여행. 베아텐베르크 4박, 파리 5박. 예산 1,000만원. 스위스 관광 후보: 융프라우요흐, 아이거글렛쳐, 휘르스트, 뮤렌, 하더쿨룸, 툰호. 날씨 앱(MeteoSwiss)으로 당일 행선지 결정 계획."
    },
    "days": [
      {
        "day": 1,
        "date": "2023-04-27",
        "dateText": "2023.04.27 (목)",
        "label": "인천 → 취리히 → 인터라켄",
        "title": "인천 → 취리히 →",
        "items": [
          {
            "time": "11:25",
            "endTime": "17:35",
            "tag": "이동",
            "title": "인천(ICN) → 뮌헨(MUC) 항공",
            "state": "예약완료"
          },
          {
            "time": "18:40",
            "endTime": "19:35",
            "tag": "이동",
            "title": "뮌헨(MUC) → 취리히(ZRH) 항공",
            "state": "예약완료"
          },
          {
            "tag": "이동",
            "title": "취리히 공항역 → 베른(IC1/IC8) → 인터라켄 웨스트(IC61) 기차",
            "state": "미정",
            "memo": "스위스 트래블 패스 사용"
          },
          {
            "tag": "이동",
            "title": "인터라켄 웨스트 → Beatenberg, Waldegg PostBus 101",
            "state": "미정",
            "memo": "버스 놓치면 호스트에게 택시 호출 부탁 또는 택시 이동. 101번 막차 23:05"
          }
        ]
      },
      {
        "day": 2,
        "date": "2023-04-28",
        "dateText": "2023.04.28 (금)",
        "label": "블라우제 & 외시넨 호수",
        "title": "블라우제 & 외시넨",
        "items": [
          {
            "tag": "이동",
            "title": "베아텐베르크 → 인터라켄 서역 PostBus 101",
            "state": "미정"
          },
          {
            "tag": "이동",
            "title": "인터라켄 서역 → 슈피츠 → 프루티겐 기차, 230버스 → 블라우제 호수",
            "state": "미정",
            "memo": "Blausee BE 하차, 입장료 1인 10 CHF"
          },
          {
            "tag": "관광",
            "title": "블라우제 호수",
            "state": "미정"
          },
          {
            "tag": "이동",
            "title": "230버스 → 칸더슈택, 외시넨 곤돌라 → 외시넨 호수",
            "state": "미정",
            "memo": "곤돌라 1인 26~30프랑 추정, 스위스 패스 50% 할인"
          },
          {
            "tag": "관광",
            "title": "외시넨 호수",
            "state": "미정"
          }
        ]
      },
      {
        "day": 3,
        "date": "2023-04-29",
        "dateText": "2023.04.29 (토)",
        "label": "융프라우요흐 → 피르스트",
        "title": "융프라우요흐 → 피",
        "items": [
          {
            "tag": "이동",
            "title": "베아텐베르크 → 인터라켄 서역 PostBus 101, 동역까지 도보 20분 또는 버스",
            "state": "미정"
          },
          {
            "tag": "이동",
            "title": "인터라켄 동역 → 그린델발트 터미널 → 아이거 익스프레스 → 아이거 글래쳐 → 융프라우요흐",
            "state": "미정",
            "memo": "융프라우 VIP 패스 1일권 현장 구매(인터라켄 동역/그린델발트), 동신항운 할인쿠폰 준비"
          },
          {
            "tag": "관광",
            "title": "융프라우요흐 트래킹",
            "state": "미정",
            "memo": "이용 가능 코스 1, 8, 34, 76, 52. 그린델발트 터미널-멘리헨, 벵엔-멘리헨 운행 불가(4.27~5.1)"
          },
          {
            "tag": "관광",
            "title": "피르스트 코스",
            "state": "미정"
          }
        ]
      },
      {
        "day": 4,
        "date": "2023-04-30",
        "dateText": "2023.04.30 (일)",
        "label": "뮤렌·김멜발트 & 툰호수·브리엔츠",
        "title": "뮤렌·김멜발트 & ",
        "items": [
          {
            "tag": "관광",
            "title": "뮤렌 > 김멜발트 트레킹",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "툰호수 & 브리엔츠",
            "state": "미정",
            "memo": "융프라우 VIP 패스 시 툰호 유람선 1회 왕복 무료 언급"
          }
        ]
      },
      {
        "day": 5,
        "date": "2023-05-01",
        "dateText": "2023.05.01 (월)",
        "label": "스위스 → 파리",
        "title": "스위스 → 파리",
        "items": [
          {
            "tag": "이동",
            "title": "베아텐베르크 → 인터라켄 서역 PostBus 101",
            "state": "미정"
          },
          {
            "tag": "이동",
            "title": "인터라켄 서역 → 베른 SBB 기차",
            "state": "예약필요"
          },
          {
            "time": "13:04",
            "endTime": "14:01",
            "tag": "이동",
            "title": "베른 → 바젤 기차",
            "state": "예약완료",
            "memo": "베른 Platform 4 → 바젤 Platform 11"
          },
          {
            "time": "14:34",
            "endTime": "17:41",
            "tag": "이동",
            "title": "바젤 → 파리 리옹역 기차",
            "state": "예약완료",
            "memo": "바젤 Platform 5, coach 16"
          },
          {
            "tag": "이동",
            "title": "리옹역 → 파리 숙소 우버택시",
            "state": "미정"
          }
        ]
      },
      {
        "day": 6,
        "date": "2023-05-02",
        "dateText": "2023.05.02 (화)",
        "label": "05.02(화)",
        "title": "",
        "items": []
      },
      {
        "day": 7,
        "date": "2023-05-03",
        "dateText": "2023.05.03 (수)",
        "label": "05.03(수)",
        "title": "",
        "items": []
      },
      {
        "day": 8,
        "date": "2023-05-04",
        "dateText": "2023.05.04 (목)",
        "label": "05.04(목)",
        "title": "",
        "items": []
      },
      {
        "day": 9,
        "date": "2023-05-05",
        "dateText": "2023.05.05 (금)",
        "label": "05.05(금)",
        "title": "",
        "items": []
      },
      {
        "day": 10,
        "date": "2023-05-06",
        "dateText": "2023.05.06 (토)",
        "label": "파리 → 인천 출발",
        "title": "파리 → 인천 출발",
        "items": [
          {
            "time": "11:25",
            "endTime": "12:40",
            "tag": "이동",
            "title": "파리(CDG) → 프랑크푸르트(FRA) 항공",
            "state": "예약완료"
          },
          {
            "time": "15:30",
            "tag": "이동",
            "title": "프랑크푸르트(FRA) → 인천 항공",
            "state": "예약완료",
            "memo": "익일 도착"
          }
        ]
      },
      {
        "day": 11,
        "date": "2023-05-07",
        "dateText": "2023.05.07 (일)",
        "label": "인천 도착",
        "title": "인천 도착",
        "items": [
          {
            "time": "10:05",
            "tag": "이동",
            "title": "인천 도착",
            "state": "예약완료"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편 (인천↔유럽)",
        "state": "예약완료",
        "rows": [
          {
            "label": "금액",
            "lines": [
              "항공권 2인 3,097,278원 (가계부 DB)"
            ]
          },
          {
            "label": "기타",
            "lines": [
              "인천공항 주차 예약완료",
              "출발 24시간 전 온라인 체크인 가능(좌석 지정)"
            ]
          }
        ],
        "legs": [
          {
            "dir": "출발",
            "carrier": "",
            "route": "ICN → MUC",
            "departAt": "2023-04-27 11:25",
            "arriveAt": "2023-04-27 17:35",
            "memo": "",
            "amount": 0
          },
          {
            "dir": "출발",
            "carrier": "",
            "route": "MUC → ZRH",
            "departAt": "2023-04-27 18:40",
            "arriveAt": "2023-04-27 19:35",
            "memo": "",
            "amount": 0
          },
          {
            "dir": "귀국",
            "carrier": "",
            "route": "CDG → FRA",
            "departAt": "2023-05-06 11:25",
            "arriveAt": "2023-05-06 12:40",
            "memo": "",
            "amount": 0
          },
          {
            "dir": "귀국",
            "carrier": "",
            "route": "FRA → ICN",
            "departAt": "2023-05-06 15:30",
            "arriveAt": "2023-05-07 10:05",
            "memo": "원문 도착지 표기 오류로 추정, 인천 도착으로 해석",
            "amount": 0
          }
        ]
      },
      {
        "key": "swiss-pass",
        "emoji": "🚆",
        "title": "스위스 트래블 패스 / 융프라우 VIP 패스",
        "state": "예약완료",
        "rows": [
          {
            "label": "스위스 트래블 패스",
            "lines": [
              "2인 846,000원 (가계부 DB)",
              "예산안: 4일권 282CHF×2=564CHF, 예상 752,200원"
            ]
          },
          {
            "label": "융프라우 VIP 패스",
            "lines": [
              "2인, 가계부 DB에 항목 있으나 가격 미입력",
              "예산안: 170CHF×2=340CHF, 예상 452,200원",
              "인터라켄 동역 또는 그린델발트에서 구매, 동신항운 할인쿠폰 준비"
            ]
          }
        ]
      },
      {
        "key": "sbb-paris",
        "emoji": "🚄",
        "title": "SBB 기차 (인터라켄→베른→바젤→파리)",
        "state": "예약완료",
        "rows": [
          {
            "label": "베른→바젤→파리",
            "lines": [
              "2인 245,637원 (가계부 DB)",
              "2023-05-01 베른 13:04 → 바젤 14:01, 바젤 14:34 → 파리 리옹역 17:41"
            ]
          },
          {
            "label": "인터라켄→베른",
            "lines": [
              "가계부 DB에 항목 있으나 가격 미입력, 예매 필요로 메모"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "베아텐베르크 에어비앤비",
        "area": "Beatenberg (인터라켄 옆), Schorren 461",
        "nights": "4박",
        "dates": "2023-04-27 ~ 2023-05-01",
        "checkIn": "16:00 이후",
        "checkOut": "10:00 이전",
        "memo": "호스트 맞이 체크인. 요리·야외 바비큐 가능. 게스트 카드로 PostBus 101 등 무료. 관광세 별도.",
        "price": 1022662
      },
      {
        "name": "파리 에어비앤비 (54 Rue Madame)",
        "area": "파리 75006",
        "nights": "5박",
        "dates": "2023-05-01 ~ 2023-05-06",
        "checkIn": "14:00 이후",
        "checkOut": "11:00 이전",
        "memo": "열쇠 보관함 셀프 체크인, 정원 2명. 리옹역에서 택시 이동.",
        "price": 1096116
      }
    ],
    "checks": [
      {
        "key": "todo",
        "emoji": "✅",
        "title": "TodoList",
        "items": [
          {
            "id": "altitude",
            "label": "인천공항에서 고산병약 구매",
            "done": false
          },
          {
            "id": "bottle",
            "label": "물통·간식 사기",
            "done": false
          },
          {
            "id": "dutyfree",
            "label": "면세물품 찾기",
            "done": false
          },
          {
            "id": "route-jungfrau",
            "label": "융프라우요흐 트래킹 코스 짜기",
            "done": false
          },
          {
            "id": "route-lakes",
            "label": "브리엔츠·튠 호수 유람선 및 이동동선 짜기",
            "done": false
          },
          {
            "id": "route-paris",
            "label": "프랑스 지하철·갈 관광지 정하기",
            "done": false
          },
          {
            "id": "card",
            "label": "신용카드 해외 결제 승인 열어두기",
            "done": false
          },
          {
            "id": "parking",
            "label": "인천공항 주차 예약",
            "done": true
          },
          {
            "id": "covid",
            "label": "COOV 앱 설치 (백신접종증명서 대비)",
            "done": false,
            "note": "한국↔스위스/프랑스 PCR 의무검사 중단"
          }
        ]
      },
      {
        "key": "packing",
        "emoji": "🧳",
        "title": "생필품",
        "items": [
          {
            "id": "clothes",
            "label": "잠옷 / 속옷 / 양말 / 운동복 / 신발",
            "done": false
          },
          {
            "id": "toiletries",
            "label": "세면 도구 (치약/칫솔/면도기/폼클렌징, 다이슨 드라이기)",
            "done": false
          },
          {
            "id": "cosmetics",
            "label": "화장품 (로션)",
            "done": false
          },
          {
            "id": "glasses",
            "label": "안경 / 선글라스 / 렌즈",
            "done": false
          },
          {
            "id": "outdoor",
            "label": "야외 옷",
            "done": false
          },
          {
            "id": "fx-chf",
            "label": "스위스 프랑(CHF) 환전",
            "done": false
          },
          {
            "id": "fx-eur",
            "label": "유로(EUR) 환전",
            "done": false
          }
        ]
      }
    ],
    "shops": [
      {
        "id": "migros-rosti",
        "label": "스위스 미그로스: 감자전 로스티"
      },
      {
        "id": "coop-snack",
        "label": "스위스 쿱: 과자"
      },
      {
        "id": "franprix",
        "label": "프랑스 프랑프릭스: 티종류, 코코넛 요거트, 밤잼"
      },
      {
        "id": "lafayette",
        "label": "파리 라파예트 백화점 식품관: 트러플 소금, 트러플 감자칩"
      }
    ],
    "costItems": [
      {
        "id": "flight",
        "title": "항공권 (2인)",
        "meta": "항공 · 교통",
        "amount": 3097278,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "stay-swiss",
        "title": "스위스 숙소",
        "meta": "숙소 · 베아텐베르크 4박",
        "amount": 1022662,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "stay-paris",
        "title": "프랑스 숙소",
        "meta": "숙소 · 파리 5박",
        "amount": 1096116,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "swiss-pass",
        "title": "스위스 트래블 패스 (2인)",
        "meta": "교통",
        "amount": 846000,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "sbb-bern-paris",
        "title": "SBB 기차 (베른 → 바젤 → 파리) (2인)",
        "meta": "교통",
        "amount": 245637,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "insurance",
        "title": "여행자 보험 (2인)",
        "meta": "통신·보험 · 기타",
        "amount": 37070,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "esim",
        "title": "유심(e심이) (500MB, 1GB / 10일)",
        "meta": "통신·보험 · 통신",
        "amount": 32980,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "mat",
        "title": "돗자리(양면방수)",
        "meta": "기타",
        "amount": 44900,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "umbrella",
        "title": "우산",
        "meta": "기타",
        "amount": 11000,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "strap",
        "title": "휴대폰 스트랩",
        "meta": "기타",
        "amount": 8580,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "winecup",
        "title": "플라스틱 와인컵 (2개)",
        "meta": "기타",
        "amount": 7800,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "shower-filter",
        "title": "사워 필터",
        "meta": "기타",
        "amount": 5000,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "adapter",
        "title": "여행용 어댑터",
        "meta": "기타",
        "amount": 5000,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "slipper",
        "title": "슬리퍼",
        "meta": "기타",
        "amount": 4000,
        "date": "2023-04-27",
        "person": "공용"
      },
      {
        "id": "lock",
        "title": "자전거 자물쇠",
        "meta": "기타",
        "amount": 3000,
        "date": "2023-04-27",
        "person": "공용"
      }
    ],
    "dailyItems": []
  },
  {
    "trip": {
      "id": "nhatrang-2023",
      "emoji": "🇻🇳",
      "name": "나트랑 여행",
      "start": "2023-08-24",
      "end": "2023-08-27",
      "route": "인천 → 나트랑(깜라인) → 인천",
      "overview": "3박 4일 나트랑 여행. 리게일리어 골드 호텔 1박, 더 아남 2박. 예산 약 200만원. 마사지 3회 예약, 달러 환전 후 현지 환전 계획(30만원=5,400,000동). 카드 안 되는 곳 많음."
    },
    "days": [
      {
        "day": 1,
        "date": "2023-08-24",
        "dateText": "2023.08.24 (목)",
        "label": "인천 → 나트랑, 마사지",
        "title": "인천 → 나트랑, ",
        "items": [
          {
            "time": "06:15",
            "endTime": "09:05",
            "tag": "이동",
            "title": "인천 → 나트랑 VJ837",
            "state": "예약완료",
            "memo": "좌석 36B, 36C"
          },
          {
            "tag": "이동",
            "title": "깜라인공항 → 나트랑 시내",
            "state": "미정",
            "memo": "택시 300,000~400,000동 또는 버스 1인 65,000동(04:30-19:55). 그랩/카카오T 이용"
          },
          {
            "time": "15:00",
            "tag": "기타",
            "title": "리게일리어 골드 호텔 체크인",
            "state": "예약완료"
          },
          {
            "time": "12:30",
            "tag": "관광",
            "title": "마사지 90분 2인",
            "state": "예약완료",
            "memo": "원신청: 8/24 1호점 12:30. 업체 회신: 24일은 2호점 예약 (시간·지점 최종 확인 필요)"
          }
        ]
      },
      {
        "day": 2,
        "date": "2023-08-25",
        "dateText": "2023.08.25 (금)",
        "label": "더 아남으로 이동",
        "title": "더 아남으로 이동",
        "items": [
          {
            "time": "12:00",
            "tag": "기타",
            "title": "리게일리어 골드 호텔 체크아웃",
            "state": "예약완료"
          },
          {
            "time": "14:00",
            "tag": "기타",
            "title": "더 아남 체크인",
            "state": "예약완료"
          },
          {
            "time": "13:00",
            "tag": "관광",
            "title": "마사지 90분 2인",
            "state": "예약완료",
            "memo": "원신청: 8/25 2호점 13:00. 업체 회신: 25일은 1호점 예약 (시간·지점 최종 확인 필요)"
          }
        ]
      },
      {
        "day": 3,
        "date": "2023-08-26",
        "dateText": "2023.08.26 (토)",
        "label": "더 아남",
        "title": "더 아남",
        "items": []
      },
      {
        "day": 4,
        "date": "2023-08-27",
        "dateText": "2023.08.27 (일)",
        "label": "체크아웃, 마사지, 귀국",
        "title": "체크아웃, 마사지,",
        "items": [
          {
            "time": "12:00",
            "tag": "기타",
            "title": "더 아남 체크아웃",
            "state": "예약완료"
          },
          {
            "time": "14:00",
            "tag": "관광",
            "title": "마사지 90분 2인 (2호점)",
            "state": "예약완료",
            "memo": "CCCP 건너편, 144a Bạch Đằng, Tân Lập"
          },
          {
            "time": "21:50",
            "tag": "이동",
            "title": "나트랑 → 인천 VJ836",
            "state": "예약완료",
            "memo": "좌석 36B, 36C. 익일 04:30 서울 도착"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편 VJ837 / VJ836",
        "state": "예약완료",
        "rows": [
          {
            "label": "금액",
            "lines": [
              "$430 (575,504원) 2인, 수화물 포함",
              "위탁 수하물은 1인만 20kg 추가, 기본 기내 7kg, 기내식 없음"
            ]
          },
          {
            "label": "기타",
            "lines": [
              "공항 주차장 예약 불가"
            ]
          }
        ],
        "legs": [
          {
            "dir": "출발",
            "carrier": "VJ",
            "route": "인천 → 나트랑 (VJ837)",
            "departAt": "2023-08-24 06:15",
            "arriveAt": "2023-08-24 09:05",
            "memo": "좌석 36B, 36C",
            "amount": 575504
          },
          {
            "dir": "귀국",
            "carrier": "VJ",
            "route": "나트랑 → 인천 (VJ836)",
            "departAt": "2023-08-27 21:50",
            "arriveAt": "2023-08-28 04:30",
            "memo": "좌석 36B, 36C",
            "amount": 0
          }
        ]
      },
      {
        "key": "local",
        "emoji": "🚕",
        "title": "현지 교통",
        "state": "미정",
        "rows": [
          {
            "label": "공항→시내",
            "lines": [
              "택시 300,000~400,000동(약 30,000~40,000원), 기사 자격증·신원 확인 필요",
              "버스 1인 65,000동(약 6,700원), 04:30-19:55 운행",
              "그랩 또는 카카오T 이용"
            ]
          },
          {
            "label": "예산",
            "lines": [
              "교통비 10만원 (4일 기준)"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "리게일리어 골드 호텔 (Regalia Gold Hotel)",
        "area": "나트랑",
        "nights": "1박",
        "dates": "2023-08-24 ~ 2023-08-25",
        "checkIn": "15:00",
        "checkOut": "12:00",
        "memo": "디럭스 발코니 시티뷰",
        "price": 53485
      },
      {
        "name": "더 아남 (The Anam)",
        "area": "나트랑",
        "nights": "2박",
        "dates": "2023-08-25 ~ 2023-08-27",
        "checkIn": "14:00",
        "checkOut": "12:00",
        "memo": "프리미엄 가든뷰 킹룸",
        "price": 419148
      }
    ],
    "checks": [
      {
        "key": "packing",
        "emoji": "🧳",
        "title": "생필품",
        "items": [
          {
            "id": "mosquito",
            "label": "모기기피제",
            "done": false
          },
          {
            "id": "medicine",
            "label": "물파스, 소화제, 설사약",
            "done": false
          },
          {
            "id": "sunscreen",
            "label": "자외선 차단제 쎈거 (베트남 도착해서 사기)",
            "done": false
          },
          {
            "id": "shower-filter",
            "label": "샤워필터기",
            "done": false
          },
          {
            "id": "wipes",
            "label": "물티슈 (낱개)",
            "done": false
          },
          {
            "id": "wallet",
            "label": "화폐 지갑",
            "done": false
          },
          {
            "id": "fx",
            "label": "달러 환전 후 현지 환전 ($100 화폐, 30만원=5,400,000동 계획)",
            "done": false
          }
        ]
      }
    ],
    "shops": [
      {
        "id": "sunscreen-2",
        "label": "자외선 차단제 (베트남 현지 구매)"
      }
    ],
    "costItems": [
      {
        "id": "flight",
        "title": "항공권 (2인)",
        "meta": "항공 · 교통 · 수화물 포함",
        "amount": 575504,
        "date": "2023-08-24",
        "person": "공용"
      },
      {
        "id": "stay-regalia",
        "title": "리게일리어 골드 호텔 1박",
        "meta": "숙소",
        "amount": 53485,
        "date": "2023-08-24",
        "person": "공용"
      },
      {
        "id": "stay-anam",
        "title": "더 아남 2박",
        "meta": "기타 · 숙소",
        "amount": 419148,
        "date": "2023-08-24",
        "person": "공용"
      },
      {
        "id": "esim",
        "title": "eSIM",
        "meta": "통신·보험 · 통신",
        "amount": 13500,
        "date": "2023-08-24",
        "person": "공용"
      },
      {
        "id": "insurance",
        "title": "여행자보험 (하나손해보험, 2인)",
        "meta": "통신·보험 · 보험",
        "amount": 15543,
        "date": "2023-08-24",
        "person": "공용"
      }
    ],
    "dailyItems": []
  },
  {
    "trip": {
      "id": "anniversary-2024",
      "emoji": "💍",
      "name": "결혼기념일",
      "start": "2024-02-28",
      "end": "2024-02-28",
      "route": "집 → 인천 부평 → 영종도",
      "overview": "결혼기념일 인천 당일 코스. 부평 칸다소바 점심, 영종도 카페·공원 후보, 운서역 스시보라 저녁."
    },
    "days": [
      {
        "day": 1,
        "date": "2024-02-28",
        "dateText": "2024.02.28 (수)",
        "label": "인천 부평·영종도",
        "title": "인천 부평·영종도",
        "items": [
          {
            "tag": "이동",
            "title": "집 → 칸다소바 이동",
            "state": "미정",
            "memo": "소요시간 45분"
          },
          {
            "time": "11:30",
            "tag": "식사",
            "title": "점심식사 칸다소바 부평점",
            "state": "미정",
            "memo": "11:30 오픈, 오픈런 필수. 인천 부평구 부평대로36번길 5 1층"
          },
          {
            "tag": "이동",
            "title": "주차 부평시장대정공영주차장",
            "state": "미정",
            "memo": "칸다소바까지 도보 8분(400m). 인천 부평구 주부토로 19"
          },
          {
            "tag": "관광",
            "title": "가볼만한 곳 후보",
            "state": "미정",
            "memo": "아테리토(뷰 카페, 중구 은하수로 1 9층), 청라호수공원(서구 크리스탈로 59), 스왈로우(운남로82번길 5), 체이스커피(운서로7번길 49), 씨사이드파크(큰말로 23 산책로)"
          },
          {
            "tag": "식사",
            "title": "저녁식사 스시보라",
            "state": "미정",
            "memo": "인천 중구 영종대로196번길 15-25 운서역 반도유보라 퍼스티지 지하1층 B132호"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "car",
        "emoji": "🚗",
        "title": "자가용·주차",
        "state": "미정",
        "rows": [
          {
            "label": "이동",
            "lines": [
              "집 → 칸다소바 부평점 (45분)"
            ]
          },
          {
            "label": "주차",
            "lines": [
              "부평시장대정공영주차장 (인천 부평구 주부토로 19)",
              "주차장에서 칸다소바까지 8분(400m)"
            ]
          }
        ]
      }
    ],
    "stays": [],
    "checks": [],
    "shops": [
      {
        "id": "aterito",
        "label": "아테리토 카페"
      },
      {
        "id": "cheongna-lake",
        "label": "청라호수공원"
      },
      {
        "id": "swallow",
        "label": "스왈로우 카페"
      },
      {
        "id": "chase-coffee",
        "label": "체이스커피"
      },
      {
        "id": "seaside-park",
        "label": "씨사이드파크"
      }
    ],
    "costItems": [],
    "dailyItems": []
  },
  {
    "trip": {
      "id": "tokyo-2024",
      "emoji": "🗼",
      "name": "일본 도쿄 여행",
      "start": "2024-04-03",
      "end": "2024-04-06",
      "route": "인천 → 도쿄 나리타 → 시부야·긴자·신주쿠·하라주쿠·롯폰기 → 나리타 → 인천",
      "overview": "3박4일 도쿄 여행. 고탄다 숙소 거점으로 긴자, 신주쿠·시부야, 시바공원·롯폰기를 돌고 나리타 익스프레스로 이동."
    },
    "days": [
      {
        "day": 1,
        "date": "2024-04-03",
        "dateText": "2024.04.03 (수)",
        "label": "긴자",
        "title": "긴자",
        "items": [
          {
            "time": "07:35",
            "endTime": "10:05",
            "tag": "이동",
            "title": "인천 → 도쿄 나리타 BX164",
            "state": "예약완료"
          },
          {
            "tag": "이동",
            "title": "나리타 → 시부야 나리타 익스프레스",
            "state": "예약완료",
            "memo": "터미널1 탑승, 10:45/11:14/11:44 신주쿠행 후보. 온라인 구매 완료"
          },
          {
            "time": "13:00",
            "tag": "식사",
            "title": "점심(시부야)",
            "state": "미정",
            "memo": "이치란, 츠케멘 야스베에 등 후보. 맛집 페이지: 우오베이 시부야 도겐자카점"
          },
          {
            "time": "15:00",
            "tag": "이동",
            "title": "시부야 > 숙소 체크인",
            "state": "미정",
            "memo": "호텔 마이스테이 고탄다 스테이션"
          },
          {
            "time": "15:30",
            "tag": "이동",
            "title": "고탄다역 > 긴자",
            "state": "미정",
            "memo": "지하철 30분"
          },
          {
            "tag": "식사",
            "title": "슈크리, 팡 메종",
            "state": "미정",
            "memo": "슈크림빵, 소금빵 포장. 18시 영업 종료"
          },
          {
            "tag": "쇼핑",
            "title": "쇼핑 타임",
            "state": "예약필요",
            "memo": "쇼핑 전에 식당 예약 걸기. 다이마루·도버 스트리트 마켓 20시, 긴자 식스 20:30까지"
          },
          {
            "time": "19:00",
            "tag": "식사",
            "title": "저녁(긴자)",
            "state": "미정",
            "memo": "스미야키 우나후지, 츠지한, 네무로 하나마루, 우니토라 나카도오리점 후보"
          },
          {
            "time": "20:00",
            "tag": "쇼핑",
            "title": "쇼핑 타임",
            "state": "미정",
            "memo": "유니클로 21시까지, 리큐어 익스프레스"
          },
          {
            "time": "21:00",
            "tag": "이동",
            "title": "긴자 > 숙소",
            "state": "미정",
            "memo": "지하철 30분, 오기 전 편의점 들리기"
          }
        ]
      },
      {
        "day": 2,
        "date": "2024-04-04",
        "dateText": "2024.04.04 (목)",
        "label": "신주쿠, 시부야",
        "title": "신주쿠, 시부야",
        "items": [
          {
            "time": "08:00",
            "tag": "식사",
            "title": "아침",
            "state": "미정",
            "memo": "편의점에서 사온 것으로 가볍게"
          },
          {
            "time": "09:30",
            "tag": "관광",
            "title": "메구로강 벚꽃길",
            "state": "미정",
            "memo": "숙소에서 도보 2km 30분. 오니버스 커피, 에비스 가든 플레이스 타워 38층 무료 전망"
          },
          {
            "time": "12:00",
            "tag": "이동",
            "title": "에비스 > 신주쿠",
            "state": "미정",
            "memo": "지하철 10분, 도착해서 바로 점심 웨이팅"
          },
          {
            "time": "12:30",
            "tag": "식사",
            "title": "점심",
            "state": "미정",
            "memo": "멘야무사시 본점, 츠케멘 야스베이 후보"
          },
          {
            "time": "13:30",
            "tag": "쇼핑",
            "title": "쇼핑",
            "state": "미정",
            "memo": "이세탄 신주쿠점, 프랑프랑, 도쿄 밀크 치즈 팩토리, KALDI 메론빵 스프레드"
          },
          {
            "time": "16:00",
            "tag": "식사",
            "title": "카페",
            "state": "미정",
            "memo": "카페 알리야 프렌치 토스트"
          },
          {
            "time": "17:00",
            "tag": "이동",
            "title": "신주쿠 > 하라주쿠",
            "state": "미정",
            "memo": "지하철 11분, 도착해서 바로 저녁 웨이팅"
          },
          {
            "time": "17:15",
            "tag": "쇼핑",
            "title": "쇼핑",
            "state": "미정",
            "memo": "타케시타 거리, 빔즈 하라주쿠, 오모테산도"
          },
          {
            "time": "18:30",
            "tag": "식사",
            "title": "저녁",
            "state": "미정",
            "memo": "레드락 하라주쿠점, 로스트 비프 오노 후보"
          },
          {
            "tag": "관광",
            "title": "구경구경",
            "state": "예약필요",
            "memo": "시부야역으로 걸어가며 구경. 하카타 꼬지 전문점 조우몬 예약하기"
          },
          {
            "tag": "쇼핑",
            "title": "메가 돈키호테",
            "state": "미정",
            "memo": "23시 영업종료"
          },
          {
            "tag": "이동",
            "title": "시부야 > 숙소",
            "state": "미정",
            "memo": "지하철, 편의점 들리기"
          }
        ]
      },
      {
        "day": 3,
        "date": "2024-04-05",
        "dateText": "2024.04.05 (금)",
        "label": "시바공원, 롯폰기, 시부야",
        "title": "시바공원, 롯폰기,",
        "items": [
          {
            "time": "08:00",
            "tag": "식사",
            "title": "아침",
            "state": "미정",
            "memo": "편의점에서 사온 것으로 가볍게"
          },
          {
            "time": "09:30",
            "tag": "이동",
            "title": "숙소 > 시바공원",
            "state": "미정",
            "memo": "지하철 30분"
          },
          {
            "time": "10:10",
            "tag": "관광",
            "title": "도쿄타워 구경",
            "state": "미정",
            "memo": "시바공원 산책, 도쿄타워 사진"
          },
          {
            "tag": "이동",
            "title": "롯폰기 이동",
            "state": "미정",
            "memo": "도보"
          },
          {
            "tag": "관광",
            "title": "아자부다이 힐스",
            "state": "미정",
            "memo": "무료 전망대에서 도쿄타워 구경"
          },
          {
            "time": "12:30",
            "tag": "식사",
            "title": "점심",
            "state": "미정",
            "memo": "니쿠겐 야키니쿠, 이마카츠 돈까스 후보"
          },
          {
            "tag": "관광",
            "title": "롯폰기 구경",
            "state": "미정",
            "memo": "걸으면서 도시 구경"
          },
          {
            "time": "15:00",
            "tag": "식사",
            "title": "카페",
            "state": "미정",
            "memo": "Verve Coffee 또는 시부야 스트리머 커피 컴퍼니"
          },
          {
            "time": "16:00",
            "tag": "이동",
            "title": "롯폰기 > 시부야",
            "state": "미정",
            "memo": "지하철 30분"
          },
          {
            "time": "16:30",
            "tag": "쇼핑",
            "title": "쇼핑, 구경",
            "state": "미정",
            "memo": "시부야 쇼핑, The Matcha, 하브스 과일 케이크 테이크아웃"
          },
          {
            "time": "18:30",
            "tag": "식사",
            "title": "저녁",
            "state": "미정",
            "memo": "스시노미도리 등 시부야 스시집"
          },
          {
            "tag": "쇼핑",
            "title": "쇼핑, 구경",
            "state": "미정",
            "memo": "못 산 것 최종 쇼핑"
          },
          {
            "tag": "식사",
            "title": "야식",
            "state": "미정",
            "memo": "Denko Sekka 오코노미야끼 23시 마감"
          },
          {
            "tag": "이동",
            "title": "시부야 > 숙소",
            "state": "미정"
          }
        ]
      },
      {
        "day": 4,
        "date": "2024-04-06",
        "dateText": "2024.04.06 (토)",
        "label": "귀국",
        "title": "귀국",
        "items": [
          {
            "tag": "이동",
            "title": "숙소 > 나리타 공항",
            "state": "예약완료",
            "memo": "시부야역 JR선 N'EX, 개찰구에서 시간·좌석 지정"
          },
          {
            "time": "11:05",
            "endTime": "14:05",
            "tag": "이동",
            "title": "도쿄 나리타 → 인천 BX163",
            "state": "예약완료"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편",
        "state": "예약완료",
        "rows": [
          {
            "label": "가는 편",
            "lines": [
              "2024-04-03 07:35 인천 → 10:05 도쿄 나리타, BX164"
            ]
          },
          {
            "label": "오는 편",
            "lines": [
              "2024-04-06 11:05 도쿄 나리타 → 14:05 인천, BX163"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는 편",
            "carrier": "BX164",
            "route": "인천 → 도쿄 나리타",
            "departAt": "2024-04-03T07:35",
            "arriveAt": "2024-04-03T10:05",
            "memo": "",
            "amount": 574800
          },
          {
            "dir": "오는 편",
            "carrier": "BX163",
            "route": "도쿄 나리타 → 인천",
            "departAt": "2024-04-06T11:05",
            "arriveAt": "2024-04-06T14:05",
            "memo": "항공권 총액(2인)은 가는 편에 기재",
            "amount": 0
          }
        ]
      },
      {
        "key": "nex",
        "emoji": "🚊",
        "title": "나리타 익스프레스·교통카드",
        "state": "예약완료",
        "rows": [
          {
            "label": "N'EX 왕복",
            "lines": [
              "N'EX TOKYO Round Trip Ticket, 성인 2명, 2024-04-03 승차, 14일간 유효",
              "총 10,000엔, 세린 트레블월렛 엔화 결제",
              "지하1층 JR 안내소에서 1인당 4장 발권"
            ]
          },
          {
            "label": "스이카",
            "lines": [
              "최초 발급 1개당 500엔, 나리타공항 B1 동일본 여행 서비스 센터, 현금만 가능"
            ]
          },
          {
            "label": "숙소 이동",
            "lines": [
              "고탄다역 → 신주쿠/시부야/긴자"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "호텔 마이스테이 고탄다 스테이션",
        "area": "고탄다, 시나가와구",
        "nights": "3박",
        "dates": "2024-04-03 ~ 2024-04-06",
        "checkIn": "15:00",
        "memo": "2-6-8 Nishigotanda, Shinagawa-ku, Tokyo 141-0031",
        "price": 648066
      }
    ],
    "checks": [
      {
        "key": "want",
        "emoji": "😭",
        "title": "가고 싶은데요",
        "items": [
          {
            "id": "streamer",
            "label": "스트리머 커피 컴퍼니 시부야",
            "done": false
          },
          {
            "id": "matcha",
            "label": "The Matcha",
            "done": false
          },
          {
            "id": "fuglen",
            "label": "후글렌",
            "done": false
          },
          {
            "id": "camelback",
            "label": "카멜백",
            "done": false
          },
          {
            "id": "imdonut",
            "label": "아임도너츠",
            "done": false
          },
          {
            "id": "harbs",
            "label": "하브스 과일 크레프 케이크",
            "done": false
          },
          {
            "id": "joumon",
            "label": "하카타 꼬치전문점 조우몬",
            "done": false
          },
          {
            "id": "denko",
            "label": "Denko Sekka 오코노미야끼",
            "done": false
          },
          {
            "id": "hikiniku",
            "label": "히키니쿠토 코메 시부야점",
            "done": false
          }
        ]
      }
    ],
    "shops": [
      {
        "id": "sushi-nori-baribari",
        "label": "스시김 (바리바리)"
      },
      {
        "id": "sushi-nori-hayashiya",
        "label": "스시김 (하야시야 스시노리)"
      },
      {
        "id": "cognac",
        "label": "꼬냑 레미마탱 XO"
      },
      {
        "id": "yuzu-sake",
        "label": "유자 사케 쯔루 우메노유즈슈"
      }
    ],
    "costItems": [
      {
        "id": "flight",
        "title": "항공권",
        "meta": "항공 · 287,400원 x 2인",
        "amount": 574800,
        "date": "2024-02-26",
        "person": "공용"
      },
      {
        "id": "stay",
        "title": "숙소(3박4일)",
        "meta": "숙소 · 216,022원 x 3박",
        "amount": 648066,
        "date": "2024-02-26",
        "person": "공용"
      },
      {
        "id": "nex",
        "title": "나리타 익스프레스",
        "meta": "교통 · 45,000원 x 2인, 실제 결제 10,000엔",
        "amount": 90000,
        "date": "2024-02-26",
        "person": "세린"
      },
      {
        "id": "esim",
        "title": "유심(eSIM)",
        "meta": "통신·보험 · 6,800원 x 2개, 일본 3일 매일 1GB/2GB",
        "amount": 13600,
        "date": "2024-03-23",
        "person": "공용"
      },
      {
        "id": "insurance",
        "title": "여행자 보험",
        "meta": "통신·보험 · 6,800원 x 2인",
        "amount": 13600,
        "date": "2024-03-23",
        "person": "공용"
      }
    ],
    "dailyItems": [
      {
        "id": "exchange-serin",
        "date": "04.03",
        "isoDate": "2024-04-03",
        "name": "트레블월렛 환전",
        "category": "기타",
        "person": "세린",
        "amount": 1272400,
        "memo": "144,000엔 환전. 지출DB 예산(식비 450,000원·쇼핑 900,000원)은 계획값이라 합산에서 제외"
      },
      {
        "id": "exchange-seunghyun",
        "date": "04.03",
        "isoDate": "2024-04-03",
        "name": "트레블월렛 환전",
        "category": "기타",
        "person": "승현",
        "amount": 2000000,
        "memo": "226,557엔 환전. 개요에는 100,000엔으로 기재"
      }
    ]
  },
  {
    "trip": {
      "id": "australia-2024",
      "emoji": "🦘",
      "name": "호주 시드니 여행",
      "start": "2024-06-04",
      "end": "2024-06-12",
      "route": "인천 → 시드니 → 블루마운틴 → 인천",
      "overview": "7박9일 시드니 여행. 서리힐즈 에어비앤비 거점으로 시내 관광, 록스마켓, 동부해안 드라이브, 블루마운틴 투어."
    },
    "days": [
      {
        "day": 1,
        "date": "2024-06-04",
        "dateText": "2024.06.04 (화)",
        "label": "인천 → 시드니",
        "title": "인천 → 시드니",
        "items": [
          {
            "tag": "이동",
            "title": "인천 → 시드니",
            "state": "예약완료"
          }
        ]
      },
      {
        "day": 2,
        "date": "2024-06-05",
        "dateText": "2024.06.05 (수)",
        "label": "시드니 시내",
        "title": "시드니 시내",
        "items": [
          {
            "tag": "관광",
            "title": "오페라하우스, 하버브릿지 구경",
            "state": "미정",
            "memo": "시내 구석구석 구경"
          },
          {
            "tag": "쇼핑",
            "title": "룰루레몬 쇼핑",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "하이드 공원",
            "state": "미정"
          },
          {
            "time": "15:00",
            "tag": "기타",
            "title": "숙소 체크인",
            "state": "미정",
            "memo": "서리힐즈 에어비앤비"
          }
        ]
      },
      {
        "day": 3,
        "date": "2024-06-06",
        "dateText": "2024.06.06 (목)",
        "label": "시드니 시내·뉴타운",
        "title": "시드니 시내·뉴타운",
        "items": [
          {
            "tag": "관광",
            "title": "세인트 메리 대성당, 주립 도서관, 시드니 면세점",
            "state": "미정",
            "memo": "오전, 기념품(마그네틱) 구경"
          },
          {
            "tag": "식사",
            "title": "Gumption by Coffee Alchemy",
            "state": "미정",
            "memo": "오전 카페, 시드니 3대 커피"
          },
          {
            "tag": "관광",
            "title": "뉴타운, 시드니 대학교, 시드니 공원",
            "state": "미정",
            "memo": "오후"
          },
          {
            "tag": "식사",
            "title": "캄포스커피",
            "state": "미정",
            "memo": "오후 카페, 시드니 3대 커피"
          }
        ]
      },
      {
        "day": 4,
        "date": "2024-06-07",
        "dateText": "2024.06.07 (금)",
        "label": "수산마켓·공연",
        "title": "수산마켓·공연",
        "items": [
          {
            "tag": "관광",
            "title": "수산마켓, 시드니대학교, 데우스, 차이나타운",
            "state": "미정",
            "memo": "시내구경 & 쇼핑센터 구경"
          },
          {
            "time": "19:00",
            "tag": "관광",
            "title": "선우정아 공연",
            "state": "미정",
            "memo": "텀바롱 공원"
          }
        ]
      },
      {
        "day": 5,
        "date": "2024-06-08",
        "dateText": "2024.06.08 (토)",
        "label": "록스마켓·생일 외식",
        "title": "록스마켓·생일 외식",
        "items": [
          {
            "tag": "쇼핑",
            "title": "록스마켓",
            "state": "미정",
            "memo": "토요일 로컬마켓"
          },
          {
            "tag": "관광",
            "title": "오페라하우스, 하버브릿지, 천문대 일몰",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "로열 보타닉 가든",
            "state": "미정"
          },
          {
            "tag": "식사",
            "title": "생일 기념 외식",
            "state": "미정",
            "memo": "저녁식사"
          },
          {
            "tag": "관광",
            "title": "드론쇼",
            "state": "미정",
            "memo": "저녁"
          }
        ]
      },
      {
        "day": 6,
        "date": "2024-06-09",
        "dateText": "2024.06.09 (일)",
        "label": "언니친구 투어",
        "title": "언니친구 투어",
        "items": [
          {
            "tag": "관광",
            "title": "언니친구 투어",
            "state": "미정",
            "memo": "왓슨스 베이 & 갭팍, 동부해안 드라이브(본다이비치 아이스버그, 더들리페이지)"
          },
          {
            "tag": "식사",
            "title": "브런치 추천 받은 곳",
            "state": "미정"
          },
          {
            "tag": "쇼핑",
            "title": "웨스트필드 쇼핑몰 구경",
            "state": "미정"
          }
        ]
      },
      {
        "day": 7,
        "date": "2024-06-10",
        "dateText": "2024.06.10 (월)",
        "label": "블루마운틴 투어",
        "title": "블루마운틴 투어",
        "items": [
          {
            "tag": "관광",
            "title": "지그재그투어 블루마운틴",
            "state": "예약완료",
            "memo": "블루마운틴, 시닉월드, 동물원. 집합 건물 뒷편 주차장 07:50"
          }
        ]
      },
      {
        "day": 8,
        "date": "2024-06-11",
        "dateText": "2024.06.11 (화)",
        "label": "카페·못 간 곳",
        "title": "카페·못 간 곳",
        "items": [
          {
            "tag": "식사",
            "title": "MCA Cafe",
            "state": "미정",
            "memo": "오전 카페, 오페라하우스뷰 테라스"
          },
          {
            "tag": "관광",
            "title": "한번 더 가고 싶은 곳, 못 간 곳",
            "state": "미정"
          }
        ]
      },
      {
        "day": 9,
        "date": "2024-06-12",
        "dateText": "2024.06.12 (수)",
        "label": "시드니 → 인천",
        "title": "시드니 → 인천",
        "items": [
          {
            "time": "10:00",
            "tag": "기타",
            "title": "숙소 체크아웃",
            "state": "미정"
          },
          {
            "tag": "이동",
            "title": "시드니 → 인천",
            "state": "예약완료"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공권",
        "state": "예약완료",
        "rows": [
          {
            "label": "일정",
            "lines": [
              "2024-06-04 인천 → 시드니",
              "2024-06-12 시드니 → 인천",
              "항공권 페이지에 시간·편명 없음"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는 편",
            "carrier": "",
            "route": "인천 → 시드니",
            "departAt": "2024-06-04",
            "arriveAt": "2024-06-05",
            "memo": "시간 미기재",
            "amount": 2086600
          },
          {
            "dir": "오는 편",
            "carrier": "",
            "route": "시드니 → 인천",
            "departAt": "2024-06-12",
            "arriveAt": "2024-06-12",
            "memo": "시간 미기재, 총액은 가는 편에 기재",
            "amount": 0
          }
        ]
      },
      {
        "key": "uber",
        "emoji": "🚕",
        "title": "공항 <> 시내 이동 (우버)",
        "state": "미정",
        "rows": [
          {
            "label": "우버",
            "lines": [
              "3인 이상은 우버 타기",
              "인원수·짐에 맞는 우버 부르기",
              "rideshare 존 찾아가기"
            ]
          }
        ]
      },
      {
        "key": "parking",
        "emoji": "🅿️",
        "title": "공항주차장",
        "state": "예약완료",
        "rows": [
          {
            "label": "주차",
            "lines": [
              "6/4 - 6/12, 감면할인 적용, 38,000원"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "에어비앤비 서리힐즈 (ALTA Unit 42)",
        "area": "서리 힐즈, 시드니",
        "nights": "7박",
        "dates": "2024-06-05 ~ 2024-06-12",
        "checkIn": "15:00",
        "checkOut": "10:00",
        "memo": "220 Goulburn Street Unit 42, Surry Hills NSW 2010. $1,247.77 USD, 승현 카드",
        "price": 1740000
      }
    ],
    "checks": [
      {
        "key": "todo",
        "emoji": "✅",
        "title": "Todo List",
        "items": [
          {
            "id": "tour",
            "label": "투어 패키지 예약",
            "done": true
          },
          {
            "id": "exchange",
            "label": "환전 (30만원)",
            "done": true
          },
          {
            "id": "packing",
            "label": "여행 준비물",
            "done": true
          },
          {
            "id": "mart",
            "label": "호주 마트(울월스, 콜스)에서 살 것: 비타민·영양제·약, 치즈·과자",
            "done": false
          },
          {
            "id": "plan",
            "label": "여행 일정짜기",
            "done": true
          },
          {
            "id": "usb",
            "label": "차에서 세린 폰 충전 USB 챙기기",
            "done": true
          },
          {
            "id": "taxrefund",
            "label": "공항에서 스투시 택스리펀",
            "done": false
          }
        ]
      },
      {
        "key": "must",
        "emoji": "📝",
        "title": "꼭 해야할 거",
        "items": [
          {
            "id": "sunset",
            "label": "천문대에서 선셋 구경",
            "done": true
          },
          {
            "id": "bondi",
            "label": "날씨 좋은 날 본다이비치 가기",
            "done": true
          },
          {
            "id": "ferry",
            "label": "페리타면서 야경 구경",
            "done": false
          },
          {
            "id": "coastal",
            "label": "본다이~타마라마~브론테 4km 해안 산책로",
            "done": true
          },
          {
            "id": "peach",
            "label": "납작복숭아 먹기",
            "done": true
          },
          {
            "id": "magnet",
            "label": "마그네틱 사기",
            "done": true
          },
          {
            "id": "hickson",
            "label": "힉슨 로드 보호지역 사진",
            "done": true
          },
          {
            "id": "usyd",
            "label": "시드니 대학교 사진",
            "done": true
          },
          {
            "id": "library",
            "label": "시드니 도서관 사진",
            "done": true
          }
        ]
      },
      {
        "key": "cafe",
        "emoji": "☕️",
        "title": "꼭 갈 카페",
        "items": [
          {
            "id": "mca",
            "label": "MCA Cafe",
            "done": false,
            "note": "오페라하우스뷰 테라스, 15:00-15:30 추천"
          },
          {
            "id": "gumption",
            "label": "Gumption by Coffee Alchemy",
            "done": true
          },
          {
            "id": "aphouse",
            "label": "A.P House",
            "done": true
          },
          {
            "id": "bourke",
            "label": "Bourke Street Bakery Surry Hills",
            "done": true
          },
          {
            "id": "artificer",
            "label": "Artificer Coffee",
            "done": false
          },
          {
            "id": "lode",
            "label": "Lode Pies & Pastries Surry Hills",
            "done": false
          },
          {
            "id": "singleo",
            "label": "Single O Surry Hills",
            "done": true
          },
          {
            "id": "buttercrumbs",
            "label": "Buttercrumbs Croissant Ultimo",
            "done": true
          },
          {
            "id": "mecca",
            "label": "Mecca Coffee",
            "done": false
          },
          {
            "id": "fouratefive",
            "label": "Four Ate Five 브런치",
            "done": false
          }
        ]
      },
      {
        "key": "packing",
        "emoji": "🎒",
        "title": "준비물",
        "items": [
          {
            "id": "ramen",
            "label": "라면, 참치, 비빔면/쫄면",
            "done": true
          },
          {
            "id": "rice",
            "label": "햇반 6개 12,360원, 튜브 매콤쌈장 4,260원",
            "done": true
          },
          {
            "id": "medicine",
            "label": "비상약",
            "done": true
          },
          {
            "id": "clothes",
            "label": "슬리퍼, 여분 신발, 옷(속옷·잠옷·외출복·러닝복·수영복·바람막이)",
            "done": true
          },
          {
            "id": "toiletries",
            "label": "로션, 칫솔·치약, 폼클렌징, 화장품",
            "done": true
          },
          {
            "id": "dyson",
            "label": "다이슨",
            "done": false
          },
          {
            "id": "camera",
            "label": "카메라 & 충전기 & 셀카봉",
            "done": true
          },
          {
            "id": "charger",
            "label": "폰/워치 충전기",
            "done": false
          },
          {
            "id": "etc",
            "label": "우산, 백팩, 선글라스, 동전지갑, 볼펜, 목베개",
            "done": true
          }
        ]
      }
    ],
    "shops": [
      {
        "id": "vitamin",
        "label": "비타민 & 영양제 & 약 (울월스·콜스)"
      },
      {
        "id": "cheese-snack",
        "label": "치즈 & 과자 (울월스·콜스)"
      },
      {
        "id": "lululemon",
        "label": "룰루레몬"
      },
      {
        "id": "stussy",
        "label": "스투시 (택스리펀)"
      },
      {
        "id": "magnet-2",
        "label": "마그네틱"
      }
    ],
    "costItems": [
      {
        "id": "flight",
        "title": "항공권",
        "meta": "항공 · 1,043,300원 x 2인, 케이뱅크",
        "amount": 2086600,
        "date": "2024-05-24",
        "person": "공용"
      },
      {
        "id": "stay",
        "title": "숙소 (2인, 7박9일)",
        "meta": "숙소 · 승현신카, $1,247.77 USD",
        "amount": 1740000,
        "date": "2024-05-24",
        "person": "승현"
      },
      {
        "id": "tour",
        "title": "투어 (2인, 블루마운틴·동물원·시닉월드)",
        "meta": "관광 · 투어 페이지 가격 $435 (KRW 409,399), 지출DB 금액 사용",
        "amount": 272932,
        "date": "2024-05-30",
        "person": "공용"
      },
      {
        "id": "visa",
        "title": "비자발급 (ETA)",
        "meta": "통신·보험 · 18,648원 x 2인",
        "amount": 37296,
        "date": "2024-05-24",
        "person": "공용"
      },
      {
        "id": "insurance",
        "title": "여행자 보험 (2인)",
        "meta": "통신·보험 · 7일, 세린 결제, 우리은행",
        "amount": 15200,
        "date": "2024-05-24",
        "person": "세린"
      },
      {
        "id": "esim",
        "title": "유심(eSIM) (2인)",
        "meta": "통신·보험 · 7일권, 세린 네페 결제, 매일 1GB/2GB",
        "amount": 39600,
        "date": "2024-05-24",
        "person": "세린"
      },
      {
        "id": "parking",
        "title": "공항주차장(6/4-12)",
        "meta": "교통 · 감면할인 적용",
        "amount": 38000,
        "date": "2024-06-02",
        "person": "공용"
      }
    ],
    "dailyItems": [
      {
        "id": "exchange",
        "date": "06.04",
        "isoDate": "2024-06-04",
        "name": "환전",
        "category": "기타",
        "person": "공용",
        "amount": 300000,
        "memo": "Todo: 환전 30만원 신청 완료"
      },
      {
        "id": "food-serin",
        "date": "06.05",
        "isoDate": "2024-06-05",
        "name": "식비 (2명, 세린 교통비)",
        "category": "식비",
        "person": "세린",
        "amount": 576423
      },
      {
        "id": "expense-seunghyun",
        "date": "06.12",
        "isoDate": "2024-06-12",
        "name": "승현 경비(식비,쇼핑,승현 교통비)",
        "category": "기타",
        "person": "승현",
        "amount": 1384000,
        "memo": "지출DB 등록일 2024-06-13"
      },
      {
        "id": "dutyfree",
        "date": "06.12",
        "isoDate": "2024-06-12",
        "name": "공항 면세",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 145200,
        "memo": "지출DB 등록일 2024-06-13"
      }
    ]
  },
  {
    "trip": {
      "id": "fukuoka-2024",
      "emoji": "🍜",
      "name": "일본 후쿠오카 여행",
      "start": "2024-10-17",
      "end": "2024-10-20",
      "route": "인천·김해 → 후쿠오카 → 유후인 → 후쿠오카 → 인천·김해",
      "overview": "3박4일 후쿠오카·유후인 여행. 인천팀·김해팀 합류, 렌트카로 유후인 료칸 1박 후 후쿠오카 호텔 2박."
    },
    "days": [
      {
        "day": 1,
        "date": "2024-10-17",
        "dateText": "2024.10.17 (목)",
        "label": "유후인 료칸",
        "title": "유후인 료칸",
        "items": [
          {
            "time": "14:30",
            "tag": "이동",
            "title": "후쿠오카 공항 도착",
            "state": "미정",
            "memo": "서울, 김해 팀 합류"
          },
          {
            "time": "15:00",
            "endTime": "16:30",
            "tag": "이동",
            "title": "후쿠오카 → 유후인 이동",
            "state": "예약완료",
            "memo": "렌트카"
          },
          {
            "time": "16:30",
            "endTime": "18:00",
            "tag": "관광",
            "title": "자유 시간",
            "state": "미정",
            "memo": "유노츠보 거리, 긴린코 호수 산책·덴소 신사, 플로랄빌리지 중 1곳. 금상고로케 사기"
          },
          {
            "time": "18:00",
            "endTime": "19:30",
            "tag": "식사",
            "title": "저녁 식사",
            "state": "예약완료",
            "memo": "료칸 가이세키 샤브샤브 코스, 체크인 때 18:00/18:30 결정"
          },
          {
            "time": "20:00",
            "tag": "기타",
            "title": "자유 시간",
            "state": "미정",
            "memo": "료칸 술파티, 가족탕/객실탕"
          }
        ]
      },
      {
        "day": 2,
        "date": "2024-10-18",
        "dateText": "2024.10.18 (금)",
        "label": "유후인 → 후쿠오카",
        "title": "유후인 → 후쿠오카",
        "items": [
          {
            "time": "07:00",
            "tag": "관광",
            "title": "긴린코 호수",
            "state": "미정",
            "memo": "산책, 덴소 신사, 유노츠보 거리"
          },
          {
            "time": "08:30",
            "tag": "식사",
            "title": "조식",
            "state": "미정"
          },
          {
            "time": "10:30",
            "tag": "기타",
            "title": "숙소 체크아웃 (차만 두기)",
            "state": "미정",
            "memo": "콘자쿠앙"
          },
          {
            "time": "10:30",
            "endTime": "13:00",
            "tag": "이동",
            "title": "유후인 > 후쿠오카",
            "state": "미정",
            "memo": "렌트카"
          },
          {
            "time": "13:00",
            "endTime": "13:20",
            "tag": "이동",
            "title": "호텔로 이동 (택시)",
            "state": "미정",
            "memo": "우버"
          },
          {
            "time": "13:30",
            "tag": "기타",
            "title": "개인 정비",
            "state": "미정"
          },
          {
            "time": "17:00",
            "tag": "쇼핑",
            "title": "자유시간",
            "state": "미정",
            "memo": "쇼핑, 식당"
          }
        ]
      },
      {
        "day": 3,
        "date": "2024-10-19",
        "dateText": "2024.10.19 (토)",
        "label": "후쿠오카 자유시간",
        "title": "후쿠오카 자유시간",
        "items": [
          {
            "tag": "관광",
            "title": "자유시간",
            "state": "미정",
            "memo": "후쿠오카. 후보: 모모치해변 일몰, 후쿠오카타워 야경, 캐널시티 분수쇼, 나카스 강변 포장마차, 다자이후"
          }
        ]
      },
      {
        "day": 4,
        "date": "2024-10-20",
        "dateText": "2024.10.20 (일)",
        "label": "귀국",
        "title": "귀국",
        "items": [
          {
            "time": "07:00",
            "endTime": "09:00",
            "tag": "관광",
            "title": "산책 & 모닝커피",
            "state": "미정",
            "memo": "오호리 공원 또는 텐진중앙공원"
          },
          {
            "time": "09:00",
            "endTime": "09:30",
            "tag": "기타",
            "title": "짐정리 & 체크아웃",
            "state": "미정"
          },
          {
            "time": "09:30",
            "endTime": "10:00",
            "tag": "이동",
            "title": "숙소 → 후쿠오카 공항",
            "state": "미정"
          },
          {
            "time": "11:30",
            "tag": "이동",
            "title": "Bye 후쿠오카",
            "state": "미정",
            "memo": "인천팀 출발 추정 시간(일정표 기재)"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight-incheon",
        "emoji": "✈️",
        "title": "항공편 (인천팀)",
        "state": "예약완료",
        "rows": [
          {
            "label": "인천 → 후쿠오카",
            "lines": [
              "2024-10-17 도착 14:30 (일정표), 온라인 체크인 10.15 12:30"
            ]
          },
          {
            "label": "후쿠오카 → 인천",
            "lines": [
              "2024-10-20 11:30 출발 (일정표), 온라인 체크인 10.18 11:30"
            ]
          }
        ]
      },
      {
        "key": "flight-gimhae",
        "emoji": "✈️",
        "title": "항공편 (김해팀)",
        "state": "예약완료",
        "rows": [
          {
            "label": "김해 주차",
            "lines": [
              "김해공항 사설 주차장 예약 완료, 10/17 10시 입차 ~ 10/20 13시 출차"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는 편",
            "carrier": "제주항공",
            "route": "김해 → 후쿠오카",
            "departAt": "2024-10-17T13:05",
            "arriveAt": "2024-10-17T14:05",
            "memo": "",
            "amount": 0
          },
          {
            "dir": "오는 편",
            "carrier": "대한항공",
            "route": "후쿠오카 → 김해",
            "departAt": "2024-10-20T11:05",
            "arriveAt": "2024-10-20T12:00",
            "memo": "",
            "amount": 0
          }
        ]
      },
      {
        "key": "rentcar",
        "emoji": "🚘",
        "title": "렌트카 후쿠오카 ↔ 유후인",
        "state": "예약완료",
        "rows": [
          {
            "label": "차종",
            "lines": [
              "도요타 프리우스, 짐칸 넓음"
            ]
          },
          {
            "label": "예상 비용",
            "lines": [
              "총 173,100원: 렌트비 89,400원, 톨비 60,000원, 주유비 20,000원, ETC 대여 3,700원, 국제운전면허증 20,000원"
            ]
          },
          {
            "label": "옵션",
            "lines": [
              "ETC 필수, KEP는 후쿠오카-유후인 코스만이면 불필요 판단"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "콘자쿠앙",
        "area": "유후인",
        "nights": "1박",
        "dates": "2024-10-17 ~ 2024-10-18",
        "checkIn": "16:00",
        "checkOut": "10:00",
        "memo": "히구라시 별채 노천온천 포함 화실, 샤브샤브 플랜 석식 객실내식사. 1인당 308,000원, 호텔료칸클럽, 결제·예약·정산 완료",
        "price": 1231996
      },
      {
        "name": "리버레이티드 호텔 춘요시카이지",
        "area": "하루요시, 후쿠오카",
        "nights": "2박",
        "dates": "2024-10-18 ~ 2024-10-20",
        "checkIn": "15:00",
        "checkOut": "11:00",
        "memo": "트윈룸 B 2개 객실, 121,838엔, Agoda, 결제·예약·정산 완료. 3 Chome-24-20 Haruyoshi, Chuo Ward",
        "price": 1157080
      }
    ],
    "checks": [
      {
        "key": "contents",
        "emoji": "📍",
        "title": "가고 싶은 콘텐츠",
        "items": [
          {
            "id": "momochi",
            "label": "모모치해변 일몰감상",
            "done": false
          },
          {
            "id": "tower",
            "label": "후쿠오카타워 야경감상",
            "done": false
          },
          {
            "id": "canal",
            "label": "캐널시티 저녁 분수쇼 (매시 30분)",
            "done": false
          },
          {
            "id": "ohori",
            "label": "오호리 공원 아침 커피 & 산책",
            "done": false
          },
          {
            "id": "nakasu",
            "label": "나카스 강변 포장마차거리",
            "done": false
          },
          {
            "id": "dazaifu",
            "label": "다자이후 구경",
            "done": false
          },
          {
            "id": "yunotsubo",
            "label": "유노츠보 거리",
            "done": false
          },
          {
            "id": "kinrinko",
            "label": "긴린코 호수",
            "done": false
          }
        ]
      },
      {
        "key": "prep",
        "emoji": "🎒",
        "title": "준비",
        "items": [
          {
            "id": "insurance",
            "label": "승현&세린 카카오페이 여행자보험",
            "done": true
          },
          {
            "id": "usim",
            "label": "승현&세린 USIM 3일용",
            "done": true
          },
          {
            "id": "exchange",
            "label": "환전 필수 (현금 사용 상점 많음)",
            "done": false
          },
          {
            "id": "parking",
            "label": "김해팀 사설 공항주차장 예약",
            "done": true
          }
        ]
      }
    ],
    "shops": [
      {
        "id": "sushi-nori-baribari",
        "label": "스시김 (바리바리)"
      },
      {
        "id": "sushi-nori-hayashiya",
        "label": "스시김 (하야시야 스시노리)"
      }
    ],
    "costItems": [
      {
        "id": "ryokan",
        "title": "숙소 (료칸 1박)",
        "meta": "숙소 · 132,900엔, 환율 927, 1인당 308,000원",
        "amount": 1231996,
        "date": "2024-07-05",
        "person": "공용"
      },
      {
        "id": "hotel",
        "title": "숙소(후쿠오카 2박)",
        "meta": "숙소 · 121,838엔, 환율 949, 1인당 289,270원",
        "amount": 1157080,
        "date": "2024-09-26",
        "person": "공용"
      },
      {
        "id": "rentcar",
        "title": "렌트카",
        "meta": "교통 · 승현 결제, 정산필요",
        "amount": 89400,
        "date": "2024-09-26",
        "person": "승현"
      },
      {
        "id": "insurance-bae",
        "title": "여행자보험 (임배현)",
        "meta": "통신·보험 · 삼성화재, 4일",
        "amount": 5290,
        "date": "2024-10-17",
        "person": "배현"
      },
      {
        "id": "usim-bae",
        "title": "USIM (임배현)",
        "meta": "통신·보험 · 4일",
        "amount": 9400,
        "date": "2024-10-17",
        "person": "배현"
      },
      {
        "id": "flight-seunghyun",
        "title": "항공권 - 승현",
        "meta": "항공 · 승현·세린 경비 DB",
        "amount": 357100,
        "date": "2024-10-17",
        "person": "승현"
      },
      {
        "id": "flight-serin",
        "title": "항공권 - 세린",
        "meta": "항공 · 승현·세린 경비 DB",
        "amount": 343200,
        "date": "2024-10-17",
        "person": "세린"
      },
      {
        "id": "usim-2gb",
        "title": "USIM (2GB)",
        "meta": "통신·보험 · 승현·세린 경비 DB",
        "amount": 7200,
        "date": "2024-10-17",
        "person": "공용"
      },
      {
        "id": "usim-1gb",
        "title": "USIM (1GB)",
        "meta": "통신·보험 · 승현·세린 경비 DB",
        "amount": 4500,
        "date": "2024-10-17",
        "person": "공용"
      },
      {
        "id": "insurance-couple",
        "title": "여행자보험 (승현·세린)",
        "meta": "통신·보험 · 승현·세린 경비 DB",
        "amount": 10020,
        "date": "2024-10-17",
        "person": "공용"
      }
    ],
    "dailyItems": [
      {
        "id": "common-expense",
        "date": "10.19",
        "isoDate": "2024-10-19",
        "name": "공용 경비 정산",
        "category": "기타",
        "person": "배현",
        "amount": 587085,
        "memo": "64,072엔, 환율 916.29, 카드 결제내역만, 정산필요"
      },
      {
        "id": "uber",
        "date": "10.20",
        "isoDate": "2024-10-20",
        "name": "Uber",
        "category": "교통·차량",
        "person": "예지",
        "amount": 49100,
        "memo": "5,360엔, 환율 916, 정산필요(예지 결제)"
      },
      {
        "id": "toll-out",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "교통(안양 > 인천공항 톨비)",
        "category": "교통·차량",
        "person": "공용",
        "amount": 8100,
        "memo": "승현·세린 경비 DB"
      },
      {
        "id": "toll-in",
        "date": "10.20",
        "isoDate": "2024-10-20",
        "name": "교통(인천공항 > 안양 톨비)",
        "category": "교통·차량",
        "person": "공용",
        "amount": 6400,
        "memo": "승현·세린 경비 DB"
      },
      {
        "id": "airport-parking",
        "date": "10.20",
        "isoDate": "2024-10-20",
        "name": "교통(공항 주차비)",
        "category": "교통·차량",
        "person": "공용",
        "amount": 15000,
        "memo": "승현·세린 경비 DB"
      },
      {
        "id": "airport-convenience",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "공항 편의점",
        "category": "식비",
        "person": "공용",
        "amount": 4800,
        "memo": "승현·세린 경비 DB"
      },
      {
        "id": "shop-donki",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(돈키호테)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 21902,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-adidas",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(아디다스)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 14322,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-handkerchief",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(손수건)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 20152,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-dye-etc",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(염색약,아이라이너,안경클리너)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 28176,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-umbrella",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(양우산)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 69524,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-comme",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(꼼데)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 329384,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-danton",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(단톤)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 246862,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "shop-knife",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "쇼핑(과도)",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 14088,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "yakiniku",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "야끼니꾸",
        "category": "식비",
        "person": "공용",
        "amount": 73555,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      },
      {
        "id": "food-coffee-etc",
        "date": "10.17",
        "isoDate": "2024-10-17",
        "name": "커피,식사등",
        "category": "식비",
        "person": "공용",
        "amount": 276815,
        "memo": "승현·세린 경비 DB, 날짜 미상이라 시작일 표기"
      }
    ]
  },
  {
    "trip": {
      "id": "phuket-2025-11",
      "emoji": "🇹🇭",
      "name": "태국 푸켓 여행",
      "start": "2025-11-28",
      "end": "2025-12-02",
      "route": "인천 → 푸켓 파통비치 → 피피섬 투어 → 수린비치 → 인천",
      "overview": "4박5일 푸켓 여행. 파통비치 샤토 두 빌리지 2박, 수린비치 트윈팜 푸켓 2박. 피피섬·마야섬·뱀부섬 보트 투어와 리조트 휴식, 마사지·해변 물놀이 중심 일정."
    },
    "days": [
      {
        "day": 1,
        "date": "2025-11-28",
        "dateText": "2025.11.28 (금)",
        "label": "푸켓 도착",
        "title": "푸켓 도착",
        "items": [
          {
            "time": "16:00",
            "endTime": "21:10",
            "tag": "이동",
            "title": "인천 → 푸켓 항공편",
            "state": "예약완료"
          },
          {
            "time": "22:00",
            "tag": "이동",
            "title": "푸켓 공항 → 파통비치 숙소 이동",
            "state": "예약완료",
            "memo": "클룩 픽업 서비스"
          },
          {
            "tag": "기타",
            "title": "휴식",
            "state": "미정"
          }
        ]
      },
      {
        "day": 2,
        "date": "2025-11-29",
        "dateText": "2025.11.29 (토)",
        "label": "피피섬 투어",
        "title": "피피섬 투어",
        "items": [
          {
            "time": "07:35",
            "tag": "관광",
            "title": "파통비치 → 피피섬 투어",
            "state": "예약완료",
            "memo": "숙소에서 투어 픽업 차량 탑승, 조식 세트메뉴 제공"
          },
          {
            "time": "18:00",
            "tag": "이동",
            "title": "숙소 복귀",
            "state": "미정"
          },
          {
            "time": "18:00",
            "tag": "관광",
            "title": "파통비치 시내 구경",
            "state": "미정"
          }
        ]
      },
      {
        "day": 3,
        "date": "2025-11-30",
        "dateText": "2025.11.30 (일)",
        "label": "수린비치로 이동",
        "title": "수린비치로 이동",
        "items": [
          {
            "tag": "관광",
            "title": "파통비치 시내 구경",
            "state": "미정"
          },
          {
            "time": "12:00",
            "tag": "기타",
            "title": "파통비치 숙소 체크아웃",
            "state": "미정"
          },
          {
            "tag": "이동",
            "title": "파통비치 → 수린비치 숙소 이동",
            "state": "미정",
            "memo": "Grab 택시"
          },
          {
            "time": "14:00",
            "tag": "기타",
            "title": "트윈팜 푸켓 체크인",
            "state": "예약완료"
          }
        ]
      },
      {
        "day": 4,
        "date": "2025-12-01",
        "dateText": "2025.12.01 (월)",
        "label": "리조트 휴식",
        "title": "리조트 휴식",
        "items": [
          {
            "tag": "기타",
            "title": "리조트 휴식",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "마사지",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "수영장, 수린 비치 물놀이",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "캐치비치 (일몰 구경)",
            "state": "미정"
          },
          {
            "tag": "기타",
            "title": "사우나 & 헬스장",
            "state": "미정"
          },
          {
            "tag": "식사",
            "title": "조식 & 석식",
            "state": "미정"
          }
        ]
      },
      {
        "day": 5,
        "date": "2025-12-02",
        "dateText": "2025.12.02 (화)",
        "label": "귀국",
        "title": "귀국",
        "items": [
          {
            "tag": "기타",
            "title": "리조트 휴식",
            "state": "미정"
          },
          {
            "time": "12:00",
            "tag": "기타",
            "title": "체크아웃 후 리조트 부대시설 이용",
            "state": "미정"
          },
          {
            "time": "20:00",
            "tag": "이동",
            "title": "트윈팜 수린비치 → 푸켓공항",
            "state": "예약완료",
            "memo": "클룩 공항 샌딩 서비스"
          },
          {
            "time": "22:15",
            "tag": "이동",
            "title": "푸켓 → 인천 항공편",
            "state": "예약완료",
            "memo": "익일 06:35 인천 도착"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편",
        "state": "예약완료",
        "rows": [
          {
            "label": "왕복 항공권 (2인)",
            "lines": [
              "857,800원 (1인당 428,900원)"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는편",
            "carrier": "",
            "route": "인천 → 푸켓",
            "departAt": "2025-11-28 16:00",
            "arriveAt": "2025-11-28 21:10",
            "memo": "메인 일정표에는 21:30 도착으로 적혀 있음",
            "amount": 0
          },
          {
            "dir": "오는편",
            "carrier": "",
            "route": "푸켓 → 인천",
            "departAt": "2025-12-02 22:15",
            "arriveAt": "2025-12-03 06:35",
            "memo": "",
            "amount": 0
          }
        ]
      },
      {
        "key": "pickup",
        "emoji": "🚐",
        "title": "공항 픽업 & 샌딩",
        "state": "예약완료",
        "rows": [
          {
            "label": "공항 픽업 (푸켓공항 → 샤토 두 빌리지 파통)",
            "lines": [
              "클룩, 11/28 22:00 탑승, 29,200원"
            ]
          },
          {
            "label": "공항 샌딩 (트윈팜 수린비치 → 푸켓공항)",
            "lines": [
              "클룩, 12/2 20:00 탑승, 23,613원"
            ]
          },
          {
            "label": "파통 → 수린 이동",
            "lines": [
              "로컬 택시 / Grab 택시 10,482원 (224바트)"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "샤토 두 빌리지 파통 (Chateau Du Village Patong)",
        "area": "파통비치",
        "nights": "2박",
        "dates": "2025-11-28 ~ 2025-11-30",
        "checkIn": "15:00 (24시간 체크인)",
        "checkOut": "12:00",
        "memo": "조식 포함, Agoda 예약 (승현)",
        "price": 284091
      },
      {
        "name": "트윈팜 푸켓 (Twinpalms Surin Beach Phuket)",
        "area": "수린비치",
        "nights": "2박",
        "dates": "2025-11-30 ~ 2025-12-02",
        "checkIn": "14:00",
        "checkOut": "12:00",
        "memo": "조식 포함, Agoda 예약 (세린), 체크아웃 후 수영장·헬스장 이용 가능",
        "price": 765457
      }
    ],
    "checks": [
      {
        "key": "todo",
        "emoji": "✅",
        "title": "TodoList",
        "items": [
          {
            "id": "todo-1",
            "label": "음식집, 관광지, 쇼핑 장소 확인",
            "done": false
          },
          {
            "id": "todo-2",
            "label": "멀미약, 상비약 구매",
            "done": false
          },
          {
            "id": "todo-3",
            "label": "현금 인출 (30만원 = 5만원 x 4 + 1만원 x 10)",
            "done": false
          },
          {
            "id": "todo-4",
            "label": "공항 픽업 & 샌딩 차량 예약",
            "done": true
          },
          {
            "id": "todo-5",
            "label": "액티비티 상품 구매 (카타마란 + 국립공원 입장료)",
            "done": true
          },
          {
            "id": "todo-6",
            "label": "eSIM 구입 (3일 + 2GB)",
            "done": true
          },
          {
            "id": "todo-7",
            "label": "여행자 보험 가입 (카카오페이)",
            "done": true
          },
          {
            "id": "todo-8",
            "label": "라운지 > [더 라운지] 앱에서 당일에 쿠폰 발급하기",
            "done": true
          },
          {
            "id": "todo-9",
            "label": "환전 완료 (인천공항 1터미널, 하나은행, 2000바트 신청)",
            "done": true
          },
          {
            "id": "todo-10",
            "label": "스노클링 장비",
            "done": true
          },
          {
            "id": "todo-11",
            "label": "비치웨어 구매",
            "done": true
          },
          {
            "id": "todo-12",
            "label": "숙소 예약",
            "done": true
          }
        ]
      },
      {
        "key": "clothes",
        "emoji": "👕",
        "title": "준비물 - 옷",
        "items": [
          {
            "id": "clothes-1",
            "label": "외출복",
            "done": true
          },
          {
            "id": "clothes-2",
            "label": "속옷",
            "done": true
          },
          {
            "id": "clothes-3",
            "label": "잠옷",
            "done": true
          },
          {
            "id": "clothes-4",
            "label": "수영복",
            "done": true
          },
          {
            "id": "clothes-5",
            "label": "아쿠아슈즈",
            "done": true
          },
          {
            "id": "clothes-6",
            "label": "운동복",
            "done": true
          },
          {
            "id": "clothes-7",
            "label": "헬스화",
            "done": true
          },
          {
            "id": "clothes-8",
            "label": "샌들",
            "done": true
          },
          {
            "id": "clothes-9",
            "label": "선글라스",
            "done": true
          },
          {
            "id": "clothes-10",
            "label": "모자",
            "done": true
          }
        ]
      },
      {
        "key": "etc",
        "emoji": "🧴",
        "title": "준비물 - 기타",
        "items": [
          {
            "id": "etc-1",
            "label": "상비약 (타이레놀, 밴드, 소화제, 지사제)",
            "done": false
          },
          {
            "id": "etc-2",
            "label": "모기기피제",
            "done": true
          },
          {
            "id": "etc-3",
            "label": "스노클링 장비",
            "done": true
          },
          {
            "id": "etc-4",
            "label": "물놀이 가방(베럴 노란가방)",
            "done": true
          },
          {
            "id": "etc-5",
            "label": "샤워필터",
            "done": true
          },
          {
            "id": "etc-6",
            "label": "바나나보트 선크림",
            "done": true
          },
          {
            "id": "etc-7",
            "label": "보조배터리",
            "done": true
          },
          {
            "id": "etc-8",
            "label": "세안용품 (칫솔, 치약, 샴푸, 린스, 폼클렌징, 샤워타월)",
            "done": true
          },
          {
            "id": "etc-9",
            "label": "화장품",
            "done": true
          }
        ]
      }
    ],
    "shops": [],
    "costItems": [
      {
        "id": "flight",
        "title": "푸켓 왕복 항공권 (2인)",
        "meta": "항공 · 1인당 428,900원",
        "amount": 857800,
        "date": "2025-09-15",
        "person": "공용"
      },
      {
        "id": "stay-surin",
        "title": "수린비치 숙소 (2박)",
        "meta": "숙소 · 트윈팜 푸켓",
        "amount": 765457,
        "date": "2025-09-21",
        "person": "공용"
      },
      {
        "id": "stay-patong",
        "title": "파통비치 숙소 (2박)",
        "meta": "숙소 · 샤토 두 빌리지 파통",
        "amount": 284091,
        "date": "2025-11-12",
        "person": "공용"
      },
      {
        "id": "tour",
        "title": "피피섬 & 마야섬 & 뱀부섬 해변 스피드보트 일일 투어",
        "meta": "관광 · 11/29 7시 숙소에서 픽업, 클룩",
        "amount": 196000,
        "date": "2025-11-02",
        "person": "공용"
      },
      {
        "id": "pickup",
        "title": "공항 픽업 서비스 예약 (푸켓공항 > 샤토 두 빌리지 파통)",
        "meta": "교통 · 11/28 22시 픽업, 클룩",
        "amount": 29200,
        "date": "2025-11-02",
        "person": "공용"
      },
      {
        "id": "sending",
        "title": "공항 샌딩 서비스 예약 (트윈팜 수린비치 > 푸켓공항)",
        "meta": "교통 · 12/2 20시 픽업, 클룩",
        "amount": 23613,
        "date": "2025-11-02",
        "person": "공용"
      },
      {
        "id": "insurance",
        "title": "카카오페이 여행자보험 (2인)",
        "meta": "통신·보험",
        "amount": 4730,
        "date": "2025-11-02",
        "person": "공용"
      },
      {
        "id": "esim",
        "title": "esim (2개, 4일, 2GB)",
        "meta": "통신·보험",
        "amount": 11880,
        "date": "2025-11-02",
        "person": "공용"
      },
      {
        "id": "dutyfree",
        "title": "면세점 (주류 구매)",
        "meta": "기타 · 위스키(발베니 12년, 글렌그란트 15)",
        "amount": 136942,
        "date": "2025-11-02",
        "person": "공용"
      }
    ],
    "dailyItems": [
      {
        "id": "exchange",
        "date": "11.28",
        "isoDate": "2025-11-28",
        "name": "현금환전",
        "category": "기타",
        "person": "공용",
        "amount": 94180,
        "memo": "2000바트 환전"
      },
      {
        "id": "sunglasses",
        "date": "11.28",
        "isoDate": "2025-11-28",
        "name": "레이벤 선글라스",
        "category": "쇼핑·미용",
        "person": "공용",
        "amount": 137072
      },
      {
        "id": "grab-delivery",
        "date": "11.29",
        "isoDate": "2025-11-29",
        "name": "Grab 배달",
        "category": "식비",
        "person": "공용",
        "amount": 23079,
        "memo": "493바트 (KFC)"
      },
      {
        "id": "grab-taxi",
        "date": "11.30",
        "isoDate": "2025-11-30",
        "name": "Grab 택시",
        "category": "교통·차량",
        "person": "공용",
        "amount": 10482,
        "memo": "224바트 (빠통비치 → 수린비치)"
      },
      {
        "id": "wallet-1130-1",
        "date": "11.30",
        "isoDate": "2025-11-30",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 17999,
        "memo": "390바트 충전"
      },
      {
        "id": "wallet-1130-2",
        "date": "11.30",
        "isoDate": "2025-11-30",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 92300,
        "memo": "2000바트 충전"
      },
      {
        "id": "wallet-1130-3",
        "date": "11.30",
        "isoDate": "2025-11-30",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 83070,
        "memo": "1800바트 충전"
      },
      {
        "id": "massage",
        "date": "12.01",
        "isoDate": "2025-12-01",
        "name": "방타오비치 마사지샵",
        "category": "기타",
        "person": "공용",
        "amount": 118607,
        "memo": "아로마 마사지 (1시간 30분)"
      },
      {
        "id": "wallet-1201-1",
        "date": "12.01",
        "isoDate": "2025-12-01",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 14797,
        "memo": "320바트 충전"
      },
      {
        "id": "wallet-1201-2",
        "date": "12.01",
        "isoDate": "2025-12-01",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 13884,
        "memo": "300바트 충전"
      },
      {
        "id": "wallet-1201-3",
        "date": "12.01",
        "isoDate": "2025-12-01",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 23140,
        "memo": "500바트 충전"
      },
      {
        "id": "wallet-1201-4",
        "date": "12.01",
        "isoDate": "2025-12-01",
        "name": "트레블월렛 충전",
        "category": "기타",
        "person": "공용",
        "amount": 152592,
        "memo": "3300바트 충전"
      },
      {
        "id": "parking",
        "date": "12.03",
        "isoDate": "2025-12-03",
        "name": "공항주차",
        "category": "교통·차량",
        "person": "공용",
        "amount": 22500
      }
    ]
  },
  {
    "trip": {
      "id": "jeju-2026-03",
      "emoji": "🏝️",
      "name": "제주도 여행",
      "start": "2026-03-12",
      "end": "2026-03-17",
      "route": "김포 → 제주 동해안(조천) → 제주 서해안(판포) → 김포",
      "overview": "5박6일 제주 여행. 동해안 조천늦장 3박, 서해안 판포리 단독주택 2박. 오름·해변·유채꽃과 도민 맛집·카페를 도는 일정으로, 실제 방문 기록이 일정 페이지에 남아 있다."
    },
    "days": [
      {
        "day": 1,
        "date": "2026-03-12",
        "dateText": "2026.03.12 (목)",
        "label": "제주도 입성",
        "title": "제주도 입성",
        "items": [
          {
            "time": "13:40",
            "endTime": "14:55",
            "tag": "이동",
            "title": "김포 → 제주 항공편",
            "state": "예약완료"
          },
          {
            "time": "15:30",
            "tag": "이동",
            "title": "KD렌트카 픽업 후 출발",
            "state": "예약완료",
            "memo": "2024 셀토스"
          },
          {
            "time": "16:30",
            "tag": "식사",
            "title": "베이커블(에그타르트 구매 실패) → 픽업카페",
            "state": "미정",
            "memo": "명란 소금빵, 소금빵"
          },
          {
            "time": "17:30",
            "tag": "식사",
            "title": "함덕해수욕장 → 도민상회 함덕점",
            "state": "미정",
            "memo": "흑돼지 구이"
          },
          {
            "time": "19:00",
            "tag": "식사",
            "title": "김녕오라이 테이크아웃 후 숙소(조천늦장) 이동",
            "state": "미정",
            "memo": "돔베사시미"
          }
        ]
      },
      {
        "day": 2,
        "date": "2026-03-13",
        "dateText": "2026.03.13 (금)",
        "label": "오름, 도민맛집 투어",
        "title": "오름, 도민맛집 투",
        "items": [
          {
            "time": "08:00",
            "tag": "기타",
            "title": "조천 마을 아침 러닝",
            "state": "미정"
          },
          {
            "time": "11:00",
            "tag": "관광",
            "title": "거슨새미오름 생태체험관 주차 → 비밀의 숲 → 안돌오름",
            "state": "미정",
            "memo": "안돌오름 정상 뷰 없음, 경사 가팔라 비추천"
          },
          {
            "time": "13:00",
            "tag": "식사",
            "title": "각지불",
            "state": "미정",
            "memo": "들깨 아구탕"
          },
          {
            "time": "15:00",
            "tag": "식사",
            "title": "오우너스 카페 휴식",
            "state": "미정"
          },
          {
            "time": "16:00",
            "tag": "관광",
            "title": "세화해변 → 아베베 베이커리 → 코난해변 → 김녕해수욕장",
            "state": "미정"
          },
          {
            "time": "18:00",
            "tag": "식사",
            "title": "돌담치킨 포장 후 숙소 이동",
            "state": "미정",
            "memo": "해물야채통닭"
          }
        ]
      },
      {
        "day": 3,
        "date": "2026-03-14",
        "dateText": "2026.03.14 (토)",
        "label": "성산 유채꽃 & 오조포구",
        "title": "성산 유채꽃 & 오",
        "items": [
          {
            "time": "08:10",
            "tag": "기타",
            "title": "조천마을 아침 러닝",
            "state": "미정"
          },
          {
            "time": "11:00",
            "tag": "관광",
            "title": "별방진성",
            "state": "미정",
            "memo": "유채꽃과 돌담에서 사진 촬영"
          },
          {
            "time": "12:00",
            "tag": "식사",
            "title": "해월정",
            "state": "미정",
            "memo": "보말칼국수, 전복물회"
          },
          {
            "time": "13:00",
            "tag": "관광",
            "title": "우뭇개해안",
            "state": "미정",
            "memo": "성산일출봉과 바다 뷰"
          },
          {
            "time": "14:00",
            "tag": "관광",
            "title": "유채꽃재배단지",
            "state": "미정"
          },
          {
            "time": "15:00",
            "tag": "관광",
            "title": "오조포구 구경",
            "state": "미정"
          },
          {
            "time": "15:30",
            "tag": "식사",
            "title": "오른(orrrn) 카페 휴식",
            "state": "미정",
            "memo": "앞마당 바다, 뒷마당 유채꽃 뷰"
          },
          {
            "time": "16:00",
            "tag": "식사",
            "title": "김녕오라이·송송김밥 포장 → 로컬마트 → 숙소",
            "state": "미정",
            "memo": "한치회와 막걸리 구매"
          },
          {
            "time": "18:00",
            "tag": "식사",
            "title": "숙소에서 저녁 식사",
            "state": "미정"
          }
        ]
      },
      {
        "day": 4,
        "date": "2026-03-15",
        "dateText": "2026.03.15 (일)",
        "label": "동문시장, 오름 탐방",
        "title": "동문시장, 오름 탐",
        "items": [
          {
            "time": "11:00",
            "tag": "식사",
            "title": "공주네국수",
            "state": "미정",
            "memo": "고기국수"
          },
          {
            "time": "12:00",
            "tag": "쇼핑",
            "title": "동문시장 근처 소품샵 쇼핑",
            "state": "미정",
            "memo": "키링, 그릇 구매"
          },
          {
            "time": "12:30",
            "tag": "쇼핑",
            "title": "동문시장 돌코롬마켓",
            "state": "미정",
            "memo": "우도땅콩 생막걸리 구매"
          },
          {
            "time": "13:00",
            "tag": "식사",
            "title": "무상찻집",
            "state": "미정",
            "memo": "말차라떼"
          },
          {
            "time": "13:30",
            "tag": "식사",
            "title": "베이커블 재도전",
            "state": "미정",
            "memo": "에그타르트 품절, 휘낭시에 구매"
          },
          {
            "time": "14:00",
            "tag": "관광",
            "title": "문도지오름",
            "state": "미정",
            "memo": "목장·오름 입구 폐쇄"
          },
          {
            "time": "16:00",
            "tag": "이동",
            "title": "서쪽 숙소(판포리 단독주택)로 이동",
            "state": "미정"
          },
          {
            "time": "18:00",
            "tag": "식사",
            "title": "바다를 본 돼지",
            "state": "미정",
            "memo": "흑돼지 구이"
          },
          {
            "time": "20:00",
            "tag": "기타",
            "title": "숙소에서 막걸리·와인, 넷플릭스 시청",
            "state": "미정"
          }
        ]
      },
      {
        "day": 5,
        "date": "2026-03-16",
        "dateText": "2026.03.16 (월)",
        "label": "서쪽 오름·카페 투어",
        "title": "서쪽 오름·카페·오",
        "items": [
          {
            "time": "08:30",
            "tag": "관광",
            "title": "숙소 근처 동네 산책",
            "state": "미정"
          },
          {
            "time": "09:20",
            "tag": "식사",
            "title": "베이글연구소에서 아침 조식 구매",
            "state": "미정",
            "memo": "잠봉뵈르 샌드위치, 베이글"
          },
          {
            "time": "12:00",
            "tag": "관광",
            "title": "궷물오름",
            "state": "미정"
          },
          {
            "time": "13:00",
            "tag": "식사",
            "title": "카페 태희(곽지해수욕장)",
            "state": "미정",
            "memo": "피쉬앤칩스, 깔라마리, 생맥주"
          },
          {
            "time": "15:00",
            "tag": "식사",
            "title": "비주비주 디저트카페",
            "state": "미정",
            "memo": "에그타르트"
          },
          {
            "time": "16:00",
            "tag": "식사",
            "title": "카페로스터스 묵음",
            "state": "미정",
            "memo": "원두·드립백 구매, 독서"
          },
          {
            "time": "18:00",
            "tag": "식사",
            "title": "종문 오마카세",
            "state": "예약완료",
            "memo": "예약 어려운 곳, 10가지 디쉬"
          },
          {
            "time": "19:30",
            "tag": "기타",
            "title": "숙소 복귀, 일정 정리",
            "state": "미정"
          }
        ]
      },
      {
        "day": 6,
        "date": "2026-03-17",
        "dateText": "2026.03.17 (화)",
        "label": "마지막 일정",
        "title": "마지막 일정",
        "items": [
          {
            "time": "09:00",
            "tag": "이동",
            "title": "체크아웃 후 장모식탁으로 이동",
            "state": "미정"
          },
          {
            "time": "10:00",
            "tag": "식사",
            "title": "장모식탁",
            "state": "미정",
            "memo": "한식"
          },
          {
            "time": "11:00",
            "tag": "관광",
            "title": "애월해변 구경",
            "state": "미정"
          },
          {
            "time": "12:00",
            "tag": "이동",
            "title": "KD렌트카 반납",
            "state": "미정",
            "memo": "셔틀 타고 공항까지 약 10분"
          },
          {
            "time": "14:05",
            "endTime": "15:20",
            "tag": "이동",
            "title": "제주 → 김포 항공편",
            "state": "예약완료"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편",
        "state": "예약완료",
        "rows": [
          {
            "label": "왕복 항공권 (2인)",
            "lines": [
              "163,100원 (틱톡 전액)"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는편",
            "carrier": "",
            "route": "김포 → 제주",
            "departAt": "2026-03-12 13:40",
            "arriveAt": "2026-03-12 14:55",
            "memo": "",
            "amount": 0
          },
          {
            "dir": "오는편",
            "carrier": "",
            "route": "제주 → 김포",
            "departAt": "2026-03-17 14:05",
            "arriveAt": "2026-03-17 15:20",
            "memo": "일정 페이지에는 13:45 출발로도 적혀 있음",
            "amount": 0
          }
        ]
      },
      {
        "key": "rentcar",
        "emoji": "🚘",
        "title": "렌트카",
        "state": "예약완료",
        "rows": [
          {
            "label": "KD 렌트카",
            "lines": [
              "기아 셀토스 2024",
              "2026-03-12 15:30 ~ 03-17 13:00",
              "89,300원"
            ]
          },
          {
            "label": "공항 셔틀",
            "lines": [
              "공항 5번 게이트 → 횡단보도 2번 건너기",
              "렌트카하우스 6구역 16번 KD렌트카 셔틀 탑승",
              "배차간격 20~30분, 운행 08:00~19:30",
              "운전자 면허증 실물 필수"
            ]
          }
        ]
      },
      {
        "key": "parking",
        "emoji": "🅿️",
        "title": "공항 주차",
        "state": "예약완료",
        "rows": [
          {
            "label": "계양역 주차장",
            "lines": [
              "김포공항역 인근 공영 주차장 이용 계획",
              "실제 주차비 54,000원 (저공해차량 감면 안 됨)"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "조천늦장",
        "area": "제주 동해안 (조천읍)",
        "nights": "3박",
        "dates": "2026-03-12 ~ 2026-03-15",
        "checkIn": "16:00",
        "checkOut": "11:00",
        "memo": "네이버 예약, 49만원에서 1만원 캐시백",
        "price": 480000
      },
      {
        "name": "판포리 단독주택",
        "area": "제주 서해안 (판조로)",
        "nights": "2박",
        "dates": "2026-03-15 ~ 2026-03-17",
        "checkIn": "16:00",
        "checkOut": "11:00",
        "memo": "Airbnb 예약, 자기주도마일리지 카드 결제",
        "price": 346588
      }
    ],
    "checks": [
      {
        "key": "todo",
        "emoji": "✅",
        "title": "TO-DO",
        "items": [
          {
            "id": "todo-1",
            "label": "항공권 예매",
            "done": true
          },
          {
            "id": "todo-2",
            "label": "공항 주차장 이용방법 (계양역)",
            "done": true
          },
          {
            "id": "todo-3",
            "label": "숙소 예약",
            "done": true
          },
          {
            "id": "todo-4",
            "label": "관광지 찾기",
            "done": true
          },
          {
            "id": "todo-5",
            "label": "맛집 찾기 (카페, 식당, 와인샵)",
            "done": true
          },
          {
            "id": "todo-6",
            "label": "렌트 예약",
            "done": true
          },
          {
            "id": "todo-7",
            "label": "일정 수립",
            "done": false
          }
        ]
      }
    ],
    "shops": [],
    "costItems": [
      {
        "id": "flight",
        "title": "제주 왕복 항공권 (2인)",
        "meta": "항공 · 틱톡 전액",
        "amount": 163100,
        "date": "2026-02-04",
        "person": "공용"
      },
      {
        "id": "rentcar",
        "title": "렌트",
        "meta": "교통 · KD 렌트카 셀토스",
        "amount": 89300,
        "date": "2026-03-12",
        "person": "공용"
      },
      {
        "id": "stay-east",
        "title": "숙소 (제주 동해안)",
        "meta": "숙소 · 조천늦장 3박, 틱톡 26만원 + 자마카",
        "amount": 480000,
        "date": "2026-03-15",
        "person": "공용"
      },
      {
        "id": "stay-west",
        "title": "숙소 (제주 서해안)",
        "meta": "숙소 · 판포리 단독주택 2박, 자마카",
        "amount": 346588,
        "date": "2026-03-12",
        "person": "공용"
      }
    ],
    "dailyItems": [
      {
        "id": "trip-expense",
        "date": "03.12",
        "isoDate": "2026-03-12",
        "name": "여행 경비(식사, 카페, 마트, 기념품)",
        "category": "식비",
        "person": "공용",
        "amount": 811860,
        "memo": "아침 + 점심 + 저녁 + 카페 (여행 전체 합산)"
      },
      {
        "id": "fuel",
        "date": "03.14",
        "isoDate": "2026-03-14",
        "name": "렌트 주유비",
        "category": "교통·차량",
        "person": "공용",
        "amount": 60000
      },
      {
        "id": "parking",
        "date": "03.17",
        "isoDate": "2026-03-17",
        "name": "김포 공항주차비",
        "category": "교통·차량",
        "person": "공용",
        "amount": 54000,
        "memo": "계양역 근처 주차장 (저공해차량 감면 안됨)"
      }
    ]
  },
  {
    "trip": {
      "id": "jeju-jungmun-2026-08",
      "emoji": "🏝️",
      "name": "제주도 중문,서귀포 여행",
      "start": "2026-08-29",
      "end": "2026-09-01",
      "route": "김포 → 제주 한림 → 중문·서귀포(WE호텔) → 김포",
      "overview": "3박4일 제주 중문·서귀포 여행. 첫날 한림 근처 Airbnb 1박, 이후 WE호텔 제주 2박. 호텔 수영장과 해수욕장 물놀이를 중심으로 한 자유시간 위주 일정."
    },
    "days": [
      {
        "day": 1,
        "date": "2026-08-29",
        "dateText": "2026.08.29 (토)",
        "label": "제주 도착, 한림·중문",
        "title": "제주 도착, 한림·",
        "items": [
          {
            "time": "10:30",
            "tag": "이동",
            "title": "집 → 공항 주차",
            "state": "미정"
          },
          {
            "time": "12:25",
            "endTime": "13:40",
            "tag": "이동",
            "title": "김포공항 → 제주공항 항공편",
            "state": "예약완료"
          },
          {
            "time": "14:00",
            "tag": "이동",
            "title": "렌트카 인수",
            "state": "예약완료"
          },
          {
            "time": "14:20",
            "endTime": "17:00",
            "tag": "관광",
            "title": "자유시간",
            "state": "미정",
            "memo": "김만복 김밥 점심, 비주비주 에그타르트+커피, 금능해수욕장·월령포구·판포포구 해수욕, 도민상회 본점 저녁, 하나로마트 컵라면+귤 등 후보"
          },
          {
            "time": "17:00",
            "tag": "식사",
            "title": "저녁식사 (중문)",
            "state": "예약필요",
            "memo": "예약했는지 확인 필요"
          },
          {
            "time": "19:00",
            "tag": "쇼핑",
            "title": "다음날 아침 먹을 것 장보기",
            "state": "미정"
          }
        ]
      },
      {
        "day": 2,
        "date": "2026-08-30",
        "dateText": "2026.08.30 (일)",
        "label": "WE호텔 체크인",
        "title": "WE호텔 체크인",
        "items": [
          {
            "time": "10:00",
            "tag": "기타",
            "title": "숙소 체크아웃",
            "state": "미정"
          },
          {
            "time": "10:00",
            "endTime": "15:00",
            "tag": "관광",
            "title": "자유시간",
            "state": "미정"
          },
          {
            "time": "15:00",
            "tag": "기타",
            "title": "WE호텔 체크인",
            "state": "예약완료"
          },
          {
            "time": "15:00",
            "tag": "관광",
            "title": "자유시간",
            "state": "미정"
          }
        ]
      },
      {
        "day": 3,
        "date": "2026-08-31",
        "dateText": "2026.08.31 (월)",
        "label": "자유시간",
        "title": "자유시간",
        "items": [
          {
            "tag": "관광",
            "title": "자유시간",
            "state": "미정"
          }
        ]
      },
      {
        "day": 4,
        "date": "2026-09-01",
        "dateText": "2026.09.01 (화)",
        "label": "귀가",
        "title": "귀가",
        "items": [
          {
            "time": "11:00",
            "tag": "이동",
            "title": "WE호텔 체크아웃 → 제주공항 근처로 이동",
            "state": "미정"
          },
          {
            "time": "12:00",
            "tag": "식사",
            "title": "점심식사",
            "state": "미정",
            "memo": "고기국수 또는 우진해장국"
          },
          {
            "time": "13:00",
            "endTime": "15:30",
            "tag": "관광",
            "title": "자유시간",
            "state": "미정"
          },
          {
            "time": "16:00",
            "tag": "이동",
            "title": "렌트카 반납",
            "state": "미정"
          },
          {
            "time": "17:20",
            "endTime": "18:35",
            "tag": "이동",
            "title": "제주공항 → 김포공항 항공편",
            "state": "예약완료"
          },
          {
            "tag": "이동",
            "title": "공항주차 후 집으로 이동",
            "state": "미정"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편",
        "state": "예약완료",
        "rows": [
          {
            "label": "왕복 항공권 (2인)",
            "lines": [
              "81,000원 (아시아나 마일리지 사용)"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는편",
            "carrier": "아시아나 (마일리지)",
            "route": "김포 → 제주",
            "departAt": "2026-08-29 12:25",
            "arriveAt": "2026-08-29 13:40",
            "memo": "메인 일정표에는 13:45 출발·14:10 도착으로 적혀 있어 항공편 페이지 기준 사용",
            "amount": 0
          },
          {
            "dir": "오는편",
            "carrier": "아시아나 (마일리지)",
            "route": "제주 → 김포",
            "departAt": "2026-09-01 17:20",
            "arriveAt": "2026-09-01 18:35",
            "memo": "",
            "amount": 0
          }
        ]
      },
      {
        "key": "rentcar",
        "emoji": "🚘",
        "title": "렌트카",
        "state": "예약완료",
        "rows": [
          {
            "label": "렌트",
            "lines": [
              "2026-08-29 14:00 ~ 09-01 16:00 (74시간)",
              "26년식 베뉴, 89,900원 (삼성 복지포인트)"
            ]
          }
        ]
      },
      {
        "key": "parking",
        "emoji": "🅿️",
        "title": "공항 주차",
        "state": "예약완료",
        "rows": [
          {
            "label": "개화산공영주차장 (환승주차장)",
            "lines": [
              "76시간 주차 필요 (주말 2일, 평일 1일 + 4시간)",
              "저공해차량 환승주차: 최초 3시간 감면 + 80% 감면",
              "예상 15,260원, 실제 지출 16,000원"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "한림 근처 숙소 (Airbnb)",
        "area": "제주시 한림읍 명월성로",
        "nights": "1박",
        "dates": "2026-08-29 ~ 2026-08-30",
        "checkIn": "16:00",
        "checkOut": "11:00",
        "memo": "Airbnb 예약 (승현 네이버 계정), 삼성 복지포인트",
        "price": 133533
      },
      {
        "name": "WE호텔 제주",
        "area": "서귀포시 중문 (1100로)",
        "nights": "2박",
        "dates": "2026-08-30 ~ 2026-09-01",
        "checkIn": "15:00",
        "checkOut": "11:00",
        "memo": "Agoda 예약 (세린 계정), 삼성 복지포인트",
        "price": 335116
      }
    ],
    "checks": [
      {
        "key": "todo",
        "emoji": "✅",
        "title": "TO-DO",
        "items": [
          {
            "id": "todo-1",
            "label": "항공권 예매",
            "done": true
          },
          {
            "id": "todo-2",
            "label": "숙소 예약",
            "done": true
          },
          {
            "id": "todo-3",
            "label": "렌트카 예약",
            "done": true
          },
          {
            "id": "todo-4",
            "label": "공항 주차 (개화산 환승주차 이용 또는 김포공항주차)",
            "done": true
          },
          {
            "id": "todo-5",
            "label": "일정 정리",
            "done": true
          },
          {
            "id": "todo-6",
            "label": "짐싸기",
            "done": true
          },
          {
            "id": "todo-7",
            "label": "물놀이 용품 준비 (호텔 수영장 + 해수욕장)",
            "done": true
          }
        ]
      }
    ],
    "shops": [],
    "costItems": [
      {
        "id": "flight",
        "title": "제주 왕복 항공권 (2인)",
        "meta": "항공 · 아시아나 마일리지 사용",
        "amount": 81000,
        "date": "2026-08-29",
        "person": "공용"
      },
      {
        "id": "rentcar",
        "title": "렌트",
        "meta": "교통 · 삼성 복지포인트, 26년식 베뉴, 74시간",
        "amount": 89900,
        "date": "2026-08-29",
        "person": "공용"
      },
      {
        "id": "stay-hallim",
        "title": "숙소 (한림근처)",
        "meta": "숙소 · 1박, 삼성 복지포인트",
        "amount": 133533,
        "date": "2026-08-29",
        "person": "공용"
      },
      {
        "id": "stay-we",
        "title": "숙소 (중문, WE호텔)",
        "meta": "숙소 · 2박, 삼성 복지포인트",
        "amount": 335116,
        "date": "2026-08-29",
        "person": "공용"
      }
    ],
    "dailyItems": [
      {
        "id": "trip-expense",
        "date": "08.29",
        "isoDate": "2026-08-29",
        "name": "여행 경비(식사, 카페, 마트, 기념품)",
        "category": "식비",
        "person": "공용",
        "amount": 500000,
        "memo": "여행 전체 합산"
      },
      {
        "id": "parking",
        "date": "08.29",
        "isoDate": "2026-08-29",
        "name": "공항 근처 환승주차장",
        "category": "교통·차량",
        "person": "공용",
        "amount": 16000,
        "memo": "개화산역 환승주차장"
      },
      {
        "id": "fuel",
        "date": "08.29",
        "isoDate": "2026-08-29",
        "name": "렌트 주유비",
        "category": "교통·차량",
        "person": "공용",
        "amount": 50000
      }
    ]
  },
  {
    "trip": {
      "id": "japan-2026-10",
      "emoji": "🇯🇵",
      "name": "일본 여행",
      "start": "2026-10-31",
      "end": "2026-11-05",
      "route": "인천 → 후쿠오카 → 아소 → 히타 → 후쿠오카 → 인천",
      "overview": "5박6일 규슈 여행. 후쿠오카에서 렌트해 아소 2박, 히타 료칸 1박, 후쿠오카 2박. 다이칸보·쿠사센리·아소쿠주 국립공원과 후쿠오카 쇼핑·맛집을 도는 일정."
    },
    "days": [
      {
        "day": 1,
        "date": "2026-10-31",
        "dateText": "2026.10.31 (토)",
        "label": "아소시",
        "title": "아소시",
        "items": [
          {
            "time": "04:30",
            "endTime": "05:40",
            "tag": "이동",
            "title": "집 → 인천공항 제2터미널",
            "state": "미정"
          },
          {
            "time": "07:25",
            "endTime": "08:55",
            "tag": "이동",
            "title": "인천공항 → 후쿠오카 공항",
            "state": "예약완료",
            "memo": "BX445"
          },
          {
            "time": "10:30",
            "endTime": "11:00",
            "tag": "이동",
            "title": "후쿠오카 공항 → 렌트 픽업장소",
            "state": "미정"
          },
          {
            "time": "11:00",
            "endTime": "13:30",
            "tag": "이동",
            "title": "후쿠오카 → 다이칸보 전망대",
            "state": "미정",
            "memo": "점심식사 (편의점)"
          },
          {
            "time": "13:30",
            "endTime": "15:00",
            "tag": "관광",
            "title": "다이칸보 전망대",
            "state": "미정",
            "memo": "아소 마을 전경 감상"
          },
          {
            "time": "15:00",
            "endTime": "15:40",
            "tag": "관광",
            "title": "다이칸보 전망대 > 쿠사센리",
            "state": "미정",
            "memo": "화산 및 초원 감상"
          },
          {
            "time": "15:40",
            "endTime": "16:45",
            "tag": "관광",
            "title": "쿠사센리",
            "state": "미정"
          },
          {
            "time": "15:45",
            "endTime": "16:45",
            "tag": "이동",
            "title": "쿠사센리 > 마트",
            "state": "미정"
          },
          {
            "time": "16:45",
            "endTime": "17:30",
            "tag": "이동",
            "title": "마트 → 숙소",
            "state": "미정"
          }
        ]
      },
      {
        "day": 2,
        "date": "2026-11-01",
        "dateText": "2026.11.01 (일)",
        "label": "아소시",
        "title": "아소시",
        "items": [
          {
            "tag": "식사",
            "title": "아침식사 ?",
            "state": "미정"
          },
          {
            "time": "09:30",
            "endTime": "10:30",
            "tag": "이동",
            "title": "숙소 → 다이칸보 전망대",
            "state": "미정"
          },
          {
            "time": "10:30",
            "endTime": "11:30",
            "tag": "관광",
            "title": "다이칸보 전망대",
            "state": "미정",
            "memo": "아소 화산 칼데라와 5악 산세, 무료주차장"
          },
          {
            "time": "11:30",
            "endTime": "12:00",
            "tag": "이동",
            "title": "다이칸보 → 미야지",
            "state": "미정",
            "memo": "미정"
          },
          {
            "time": "12:00",
            "endTime": "14:00",
            "tag": "관광",
            "title": "점심식사(미정) & 미야지",
            "state": "미정",
            "memo": "아소 신사, 몬젠마치 상점가, 미즈키 순례, 칸자리시노미세 유이"
          },
          {
            "time": "14:00",
            "endTime": "14:30",
            "tag": "이동",
            "title": "미야지 → 아소쿠주 국립공원",
            "state": "미정"
          },
          {
            "time": "14:30",
            "endTime": "17:00",
            "tag": "관광",
            "title": "아소쿠주 국립공원",
            "state": "미정",
            "memo": "쿠사센리, 키시마다케"
          },
          {
            "time": "17:00",
            "endTime": "17:25",
            "tag": "이동",
            "title": "아소쿠주 → 숙소",
            "state": "미정"
          },
          {
            "tag": "식사",
            "title": "저녁식사: 숙소 바베큐",
            "state": "미정",
            "memo": "아소 저녁 추움, 늦게 바베큐 시 조용히"
          }
        ]
      },
      {
        "day": 3,
        "date": "2026-11-02",
        "dateText": "2026.11.02 (월)",
        "label": "히타시",
        "title": "히타시",
        "items": [
          {
            "tag": "식사",
            "title": "아침식사 ?",
            "state": "미정"
          },
          {
            "time": "10:00",
            "tag": "이동",
            "title": "숙소 → 히타",
            "state": "미정",
            "memo": "체크아웃 10시"
          },
          {
            "tag": "식사",
            "title": "점심식사 ?",
            "state": "미정",
            "memo": "미정"
          },
          {
            "tag": "관광",
            "title": "쿠로카와 온천마을",
            "state": "미정"
          },
          {
            "tag": "식사",
            "title": "저녁식사: 료칸 가이세키",
            "state": "미정"
          },
          {
            "tag": "관광",
            "title": "마메다마치 상점거리",
            "state": "미정",
            "memo": "히타 일정 정리 필요"
          }
        ]
      },
      {
        "day": 4,
        "date": "2026-11-03",
        "dateText": "2026.11.03 (화)",
        "label": "후쿠오카",
        "title": "후쿠오카",
        "items": [
          {
            "time": "06:30",
            "endTime": "08:30",
            "tag": "기타",
            "title": "온천욕 & 짐 정리",
            "state": "미정"
          },
          {
            "time": "08:30",
            "endTime": "09:30",
            "tag": "식사",
            "title": "아침식사: 료칸 와초쇼쿠",
            "state": "미정"
          },
          {
            "time": "09:30",
            "endTime": "10:50",
            "tag": "이동",
            "title": "히타 숙소 → 렌트 반납장소",
            "state": "미정"
          },
          {
            "time": "11:00",
            "endTime": "11:30",
            "tag": "이동",
            "title": "렌트카 반납장소 → 후쿠오카 숙소",
            "state": "미정",
            "memo": "택시"
          },
          {
            "time": "12:00",
            "endTime": "13:00",
            "tag": "식사",
            "title": "점심식사: 숙소",
            "state": "미정",
            "memo": "미정"
          },
          {
            "time": "15:00",
            "endTime": "15:20",
            "tag": "기타",
            "title": "숙소 체크인",
            "state": "미정"
          },
          {
            "time": "16:00",
            "endTime": "18:00",
            "tag": "쇼핑",
            "title": "캐널시티, 아뮤플라자, 아임도넛 하카타역",
            "state": "미정",
            "memo": "캐널시티: 온러닝 운동화 구매"
          },
          {
            "time": "19:00",
            "endTime": "20:00",
            "tag": "식사",
            "title": "저녁식사: 넘버샷",
            "state": "예약완료",
            "memo": "이자카야 (구글 예약 완료)"
          }
        ]
      },
      {
        "day": 5,
        "date": "2026-11-04",
        "dateText": "2026.11.04 (수)",
        "label": "후쿠오카",
        "title": "후쿠오카",
        "items": [
          {
            "time": "08:00",
            "endTime": "08:30",
            "tag": "쇼핑",
            "title": "빵 스톡 텐진점",
            "state": "미정",
            "memo": "빵만 사오기 (08:00 Open)"
          },
          {
            "time": "08:30",
            "endTime": "09:20",
            "tag": "식사",
            "title": "아침식사",
            "state": "미정"
          },
          {
            "time": "09:20",
            "endTime": "11:00",
            "tag": "쇼핑",
            "title": "텐진 쇼핑",
            "state": "미정"
          },
          {
            "time": "11:00",
            "endTime": "12:00",
            "tag": "식사",
            "title": "점심식사: 스시사카바 사시미노사시스",
            "state": "미정",
            "memo": "스시"
          },
          {
            "time": "12:00",
            "endTime": "14:00",
            "tag": "이동",
            "title": "숙소 들르기",
            "state": "미정",
            "memo": "쇼핑 후 짐 두고 오기"
          },
          {
            "time": "14:00",
            "endTime": "16:00",
            "tag": "쇼핑",
            "title": "야쿠인 쇼핑샵",
            "state": "미정",
            "memo": "주방용품 구경"
          },
          {
            "time": "16:00",
            "endTime": "17:00",
            "tag": "식사",
            "title": "저녁식사: 니쿠이치 야쿠인점",
            "state": "예약완료",
            "memo": "야끼니꾸 (구글 예약완료)"
          },
          {
            "time": "17:00",
            "endTime": "19:00",
            "tag": "기타",
            "title": "미정",
            "state": "미정"
          },
          {
            "time": "19:00",
            "tag": "쇼핑",
            "title": "미츠코시 백화점(MITSUKOSHI)",
            "state": "미정",
            "memo": "야식 구매"
          }
        ]
      },
      {
        "day": 6,
        "date": "2026-11-05",
        "dateText": "2026.11.05 (목)",
        "label": "후쿠오카",
        "title": "후쿠오카",
        "items": [
          {
            "time": "07:30",
            "endTime": "08:00",
            "tag": "이동",
            "title": "숙소 → 오호리 공원",
            "state": "미정",
            "memo": "113번 버스, 스이카 카드 결제"
          },
          {
            "time": "08:00",
            "endTime": "08:50",
            "tag": "식사",
            "title": "아침식사: 로바타노이토오카시",
            "state": "예약완료",
            "memo": "일본 가정식 (구글 예약 완료)"
          },
          {
            "time": "08:50",
            "endTime": "09:30",
            "tag": "관광",
            "title": "오호리 공원 산책",
            "state": "미정"
          },
          {
            "time": "09:30",
            "endTime": "10:00",
            "tag": "이동",
            "title": "오호리 공원 → 숙소",
            "state": "미정"
          },
          {
            "time": "10:30",
            "endTime": "11:00",
            "tag": "이동",
            "title": "숙소 → 후쿠오카 공항",
            "state": "미정",
            "memo": "택시"
          },
          {
            "time": "13:50",
            "endTime": "15:30",
            "tag": "이동",
            "title": "후쿠오카 공항 → 인천공항",
            "state": "예약완료",
            "memo": "BX454, 출국"
          }
        ]
      }
    ],
    "transport": [
      {
        "key": "flight",
        "emoji": "✈️",
        "title": "항공편",
        "state": "예약완료",
        "rows": [
          {
            "label": "왕복 항공권 (2인)",
            "lines": [
              "743,000원 (1인 왕복 371,500원)"
            ]
          },
          {
            "label": "공항주차장",
            "lines": [
              "인천공항 제2여객터미널 예약주차장",
              "예약주차장 5일 27,000원 (삼성포인트 결제)"
            ]
          }
        ],
        "legs": [
          {
            "dir": "가는편",
            "carrier": "BX445",
            "route": "인천 → 후쿠오카",
            "departAt": "2026-10-31 07:25",
            "arriveAt": "2026-10-31 08:55",
            "memo": "",
            "amount": 0
          },
          {
            "dir": "오는편",
            "carrier": "BX454",
            "route": "후쿠오카 → 인천",
            "departAt": "2026-11-05 13:50",
            "arriveAt": "2026-11-05 15:30",
            "memo": "무료 수하물 15Kg",
            "amount": 0
          }
        ]
      },
      {
        "key": "rentcar",
        "emoji": "🚘",
        "title": "렌트카",
        "state": "예약완료",
        "rows": [
          {
            "label": "IX RENTAL",
            "lines": [
              "2026-10-31 11:00 ~ 11-03 11:00 (현지시간)",
              "143,317원 (삼성포인트 결제), ETC 카드 신청",
              "후쿠오카 공항에서 차로 약 10분, 국제선 터미널 A3 출구 → 15번 일반차량 셔틀 정류장",
              "셔틀 08:00~19:00 무료",
              "반납 시 주유 가득(레귤러), 지각 시 시간당 2,000엔"
            ]
          }
        ]
      }
    ],
    "stays": [
      {
        "name": "엔니치요리 (縁日和)",
        "area": "아소시",
        "nights": "2박",
        "dates": "2026-10-31 ~ 2026-11-02",
        "checkIn": "15:00-18:00",
        "checkOut": "10:00 이전",
        "memo": "Airbnb, 셀프 체크인(열쇠 보관함), 전기 바베큐 그릴 무료 대여",
        "price": 485673
      },
      {
        "name": "우키하 별관 신시요",
        "area": "히타시",
        "nights": "1박",
        "dates": "2026-11-02 ~ 2026-11-03",
        "checkIn": "15:00 이후",
        "checkOut": "10:00 이전",
        "memo": "Agoda, 조식·석식 포함, 온천, 예약 확인 완료",
        "price": 360366
      },
      {
        "name": "크로스 라이프 하카타 야나기바시",
        "area": "후쿠오카 텐진",
        "nights": "2박",
        "dates": "2026-11-03 ~ 2026-11-05",
        "checkIn": "15:00 이후",
        "checkOut": "11:00 이전",
        "memo": "Agoda, 조식 불포함, 키오스크 체크인, 숙박세 현장 별도",
        "price": 220270
      }
    ],
    "checks": [
      {
        "key": "departure",
        "emoji": "✈️",
        "title": "출발 당일 점검",
        "items": [
          {
            "id": "departure-1",
            "label": "집 → 인천공항 이동 시 예약주차장으로 이동",
            "done": true
          },
          {
            "id": "departure-2",
            "label": "면세품 찾기 (신라면세점)",
            "done": true
          },
          {
            "id": "departure-3",
            "label": "라운지 이용",
            "done": false
          }
        ]
      },
      {
        "key": "course",
        "emoji": "🗺️",
        "title": "여행 코스정리",
        "items": [
          {
            "id": "course-1",
            "label": "아소 일정",
            "done": true
          },
          {
            "id": "course-2",
            "label": "히타 일정",
            "done": true
          },
          {
            "id": "course-3",
            "label": "후쿠오카 일정",
            "done": true
          },
          {
            "id": "course-4",
            "label": "후쿠오카 식당 기록",
            "done": true
          },
          {
            "id": "course-5",
            "label": "아소 드라이브 코스 확인 필요 (Milk Road → Daikanbo → Aso Shrine → Aso Panorama Line → Kusasenri)",
            "done": false
          }
        ]
      },
      {
        "key": "prep",
        "emoji": "🧳",
        "title": "여행 준비",
        "items": [
          {
            "id": "prep-1",
            "label": "visit japan 작성완료",
            "done": true
          },
          {
            "id": "prep-2",
            "label": "인천공항 제2터미널 하나은행 엔화 환전 신청완료",
            "done": true
          },
          {
            "id": "prep-3",
            "label": "애플 지갑 내 스이카 교통카드 발급 및 충전",
            "done": true
          },
          {
            "id": "prep-4",
            "label": "클룩 렌트가 예약 내역 바우처 인쇄",
            "done": true
          },
          {
            "id": "prep-5",
            "label": "일본 시내에서 택시 이용방법 확인(현지에서 카카오T로 호출)",
            "done": true
          }
        ]
      },
      {
        "key": "packing",
        "emoji": "🎒",
        "title": "준비물",
        "items": [
          {
            "id": "packing-1",
            "label": "옷",
            "done": true
          },
          {
            "id": "packing-2",
            "label": "칫솔",
            "done": true
          },
          {
            "id": "packing-3",
            "label": "운전면허증",
            "done": true
          },
          {
            "id": "packing-4",
            "label": "차량 스마트폰 거치대 (테슬라에 있는거 들고가기)",
            "done": true
          },
          {
            "id": "packing-5",
            "label": "디지털 카메라",
            "done": true
          },
          {
            "id": "packing-6",
            "label": "여행자보험",
            "done": true
          },
          {
            "id": "packing-7",
            "label": "esim",
            "done": true
          },
          {
            "id": "packing-8",
            "label": "트래블월렛 카드 챙기기",
            "done": true
          }
        ]
      },
      {
        "key": "booking",
        "emoji": "🎫",
        "title": "예약",
        "items": [
          {
            "id": "booking-1",
            "label": "항공 티켓 예약 완료",
            "done": true
          },
          {
            "id": "booking-2",
            "label": "예약주차장 완료",
            "done": true
          },
          {
            "id": "booking-3",
            "label": "렌트 예약 (11시 대여)",
            "done": true
          },
          {
            "id": "booking-4",
            "label": "ETC 카드 신청",
            "done": true
          },
          {
            "id": "booking-5",
            "label": "국제운전면허증 발급 (용인서부경찰서)",
            "done": true
          },
          {
            "id": "booking-6",
            "label": "후쿠오카 숙소 (아고다)",
            "done": true
          },
          {
            "id": "booking-7",
            "label": "아소 숙소 (에어비앤비), 바베큐 대여 확인완료",
            "done": true
          },
          {
            "id": "booking-8",
            "label": "히타 숙소 (아고다), 예약 확인완료",
            "done": true
          }
        ]
      }
    ],
    "shops": [
      {
        "id": "shoes",
        "label": "운동화"
      },
      {
        "id": "canal-city",
        "label": "캐널시티 하카타 (알펜 후쿠오카) > 온러닝, 오니츠카 타이거, 테니스화 구경"
      },
      {
        "id": "daimyo",
        "label": "다이묘 거리 > 몽벨, 휴먼메이드"
      }
    ],
    "costItems": [
      {
        "id": "flight",
        "title": "인천 - 후쿠오카 왕복 항공권 (2인)",
        "meta": "항공 · 1인 왕복 371,500원",
        "amount": 743000,
        "date": "2026-10-31",
        "person": "승현, 세린"
      },
      {
        "id": "rentcar",
        "title": "렌트카 (3일)",
        "meta": "교통 · 삼성포인트로 결제",
        "amount": 143317,
        "date": "2026-10-31",
        "person": "승현"
      },
      {
        "id": "stay-aso",
        "title": "아소시 숙소 2박",
        "meta": "숙소 · AirBnB, $358",
        "amount": 485673,
        "date": "2026-10-31",
        "person": "승현"
      },
      {
        "id": "stay-hita",
        "title": "히타시 숙소 1박",
        "meta": "숙소 · Agoda, 42,396엔",
        "amount": 360366,
        "date": "2026-10-31",
        "person": "승현"
      },
      {
        "id": "stay-fukuoka",
        "title": "후쿠오카 숙소 2박",
        "meta": "숙소 · Agoda",
        "amount": 220270,
        "date": "2026-10-31",
        "person": "세린"
      },
      {
        "id": "esim",
        "title": "esim(6일, 2GB)",
        "meta": "통신·보험 · 통신",
        "amount": 12450,
        "date": "2026-10-31",
        "person": "세린"
      },
      {
        "id": "insurance",
        "title": "여행자보험",
        "meta": "통신·보험",
        "amount": 25000,
        "date": "2026-10-31",
        "person": "세린"
      },
      {
        "id": "parking",
        "title": "인천공항 예약주차장 (5일)",
        "meta": "교통 · 삼성포인트로 결제",
        "amount": 27000,
        "date": "2026-10-31",
        "person": "승현"
      },
      {
        "id": "license",
        "title": "국제운전면허증",
        "meta": "기타 · 생활비로 차감",
        "amount": 9000,
        "date": "2026-10-31",
        "person": "승현"
      }
    ],
    "dailyItems": [
      {
        "id": "expense-seunghyeon-1",
        "date": "10.31",
        "isoDate": "2026-10-31",
        "name": "경비 (승현)",
        "category": "기타",
        "person": "승현",
        "amount": 542079,
        "memo": "63,774엔, 850원 · 신발(온러닝), 장어덮밥, 스시, 연어솥밥, 야끼니꾸, 아카우시 소고기, 몽벨, 기타 (여행 전체 합산, 날짜는 시작일 표기)"
      },
      {
        "id": "expense-seunghyeon-2",
        "date": "10.31",
        "isoDate": "2026-10-31",
        "name": "경비 (승현) 추가 환전",
        "category": "쇼핑·미용",
        "person": "승현",
        "amount": 239700,
        "memo": "28,200엔, 850원, 추가 환전 · 빔즈 모자, 위스키 2병 (여행 전체 합산)"
      },
      {
        "id": "expense-serin",
        "date": "10.31",
        "isoDate": "2026-10-31",
        "name": "경비 (세린)",
        "category": "기타",
        "person": "세린",
        "amount": 960619,
        "memo": "110,416엔, 870원, 13,024엔 남음 (여행 전체 합산)"
      },
      {
        "id": "toll-out",
        "date": "10.31",
        "isoDate": "2026-10-31",
        "name": "고속도로 통행료 (용인 > 인천)",
        "category": "교통·차량",
        "person": "승현",
        "amount": 4450,
        "memo": "생활비로 차감"
      },
      {
        "id": "toll-in",
        "date": "11.05",
        "isoDate": "2026-11-05",
        "name": "고속도로 통행료 (인천 > 용인)",
        "category": "교통·차량",
        "person": "승현",
        "amount": 4450,
        "memo": "생활비로 차감"
      }
    ]
  }
];
