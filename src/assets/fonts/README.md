# 글꼴 — 나눔스퀘어라운드 (NanumSquareRound)

한글·숫자를 살짝 둥글게 보여 주려고 앱에 직접 품은 웹폰트입니다. CDN을 쓰지 않고
저장소 안의 woff2를 빌드에 넣어, 웹과 홈 화면 앱(PWA) 모두 같은 글꼴로 뜹니다.

| 파일 | 굵기 | 쓰임 |
| --- | --- | --- |
| `NanumSquareRoundL.woff2` | 300 | 아주 얇은 보조 글자 |
| `NanumSquareRoundR.woff2` | 400 | 본문 |
| `NanumSquareRoundB.woff2` | 700 | 강조·버튼 (CSS 600도 이 굵기로) |
| `NanumSquareRoundEB.woff2` | 800 | 제목·큰 금액 |

- 원본: 네이버 한글한글 아름답게 글꼴 모음 (https://hangeul.naver.com/font) 의 웹폰트
  `https://hangeul.pstatic.net/hangeul_static/webfont/NanumSquareRound/NanumSquareRound{R,B,EB,L}.woff2`
- 한글 11,172자 전체 + 라틴·기호, 숫자는 네 굵기 모두 고정폭(1자 590~620/1000em)이라
  금액 정렬(`font-variant-numeric: tabular-nums`)이 그대로 맞습니다.
- 적용: `src/index.css` 맨 위 `@font-face` 4개 + `--font` 목록의 첫 글꼴.
  실패하면 Pretendard → 시스템 글꼴(Apple SD Gothic Neo 등)로 넘어갑니다.
- 라이선스: SIL Open Font License 1.1 (저작권 NAVER Corporation, 예약 글꼴 이름 Nanum).
  전문과 저작권 표시는 같은 폴더의 `LICENSE.txt`에 있습니다.
