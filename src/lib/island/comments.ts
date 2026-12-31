/**
 * 봉봉 아일랜드 Phase 13 — 관광객 한줄평 (재미있는 랜덤 멘트) 풀.
 *
 * 사용자 요청(2026-12-31): "사람마다 만족할때 또는 불만일때 나오는 멘트를 재미있는 멘트로 랜덤하게
 * 보여줘. 말풍선은 크지 않아도 돼." — 문자열은 i18n 키(한국어 원문)이고, 작은 Canvas 말풍선(pill)과
 * 리뷰 흐름에서 번역해 쓴다. 만족(10점 만점 6점 이상) / 불만(5점 이하 · 세부 원인 대기·품절·유흥·품질).
 */

export const HAPPY_COMMENTS: string[] = [
  '와 존맛!',
  '줄 안 서서 최고',
  '인생샷 건짐',
  '또 와야지!',
  '꿀잼 섬이네',
  '사장님 천재',
  '배불러 행복',
  '친구 데려올래',
  '속도 미쳤다',
  '힐링 제대로',
  '별점 10점!',
  '여기 찐이다',
  '바다가 내 거 같아',
  '완벽한 하루!',
];

export const UNHAPPY_WAIT_COMMENTS: string[] = [
  '다리 아파요…',
  '기다리다 늙음',
  '느려서 현기증',
  '웨이팅 지옥',
  '다음 배 타자',
  '줄이 안 줄어요',
];

export const UNHAPPY_SOLDOUT_COMMENTS: string[] = [
  '품절 실화냐',
  '재고 좀 채워요',
  '헛걸음이네요',
  '왜 다 떨어졌지?',
];

export const UNHAPPY_FUN_COMMENTS: string[] = [
  '볼 게 없네?',
  '할 게 너무 없음',
  '심심해 죽겠어',
  '이게 섬이야?',
];

export const UNHAPPY_QUALITY_COMMENTS: string[] = [
  '아쉬운 여행',
  '그냥 집에 갈래',
  '맛이 글쎄…',
  '돈이 아까워요',
];

export interface CommentParts {
  soldOut?: boolean;
  waitScore: number;
  speedScore: number;
  funScore: number;
  qualityScore: number;
}

/** 10점 만족도와 세부 원인으로 한줄평 하나 고르기 (rand: 0~1) */
export function pickGuestComment(satisfaction: number, parts: CommentParts, rand: () => number): string {
  let pool: string[];
  if (satisfaction >= 6) {
    pool = HAPPY_COMMENTS;
  } else if (parts.soldOut) {
    pool = UNHAPPY_SOLDOUT_COMMENTS;
  } else if (parts.funScore <= 2.4) {
    pool = UNHAPPY_FUN_COMMENTS;
  } else if (parts.waitScore < 6 || parts.speedScore < 5) {
    pool = UNHAPPY_WAIT_COMMENTS;
  } else {
    pool = UNHAPPY_QUALITY_COMMENTS;
  }
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

/** 모든 한줄평 키 (i18n 누락 검사용) */
export const ALL_COMMENT_KEYS: string[] = [
  ...HAPPY_COMMENTS,
  ...UNHAPPY_WAIT_COMMENTS,
  ...UNHAPPY_SOLDOUT_COMMENTS,
  ...UNHAPPY_FUN_COMMENTS,
  ...UNHAPPY_QUALITY_COMMENTS,
];
