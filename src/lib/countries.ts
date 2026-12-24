/**
 * 나라 검색·국기 표기 (v2.0.24)
 * 저장값은 ISO 3166-1 alpha-2 코드 두 글자(예: JP)만 남기고,
 * 나라 이름은 브라우저 내장 Intl.DisplayNames 로 한국어로 바꿔 보여 준다.
 * 국기는 코드 글자를 지역 표시 문자(🇯🇵)로 바꿔 만든다.
 */

/** ISO 3166-1 alpha-2 코드 목록 */
const CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(
    ' ',
  );

const CODE_SET = new Set(CODES);

/** 자주 찾는 나라 — 검색 결과 맨 앞에, 입력이 비었을 때도 이 순서로 보여 준다 */
const POPULAR = [
  'JP', 'KR', 'VN', 'TH', 'TW', 'US', 'CN', 'PH', 'SG', 'MY',
  'ID', 'AU', 'GB', 'FR', 'IT', 'ES', 'DE', 'CH', 'AT', 'CZ',
  'HU', 'HR', 'GR', 'TR', 'AE', 'GU', 'MP', 'HK', 'MO', 'CA',
];

/** 한국어 이름과 다르게 찾는 말 — 검색어로만 쓴다 */
const ALIASES: Record<string, string[]> = {
  KR: ['한국', '국내'],
  KP: ['북한'],
  US: ['하와이', '미합중국'],
  GB: ['잉글랜드', '런던'],
  TR: ['터키'],
  AE: ['두바이'],
  CZ: ['체코공화국', '프라하'],
  TW: ['타이완'],
  HK: ['홍콩'],
  MO: ['마카오'],
  MP: ['사이판', '북마리아나'],
  GU: ['괌'],
  AU: ['호주', '오스트레일리아'],
  NZ: ['뉴질랜드'],
  CH: ['스위스'],
  NL: ['네덜란드', '홀란드'],
  VA: ['바티칸'],
  PS: ['팔레스타인'],
  RU: ['러시아'],
  LA: ['라오스'],
  KH: ['캄보디아'],
  MM: ['미얀마', '버마'],
  LK: ['스리랑카'],
  NP: ['네팔'],
  MV: ['몰디브'],
  FJ: ['피지'],
  PT: ['포르투갈'],
  IS: ['아이슬란드'],
  IE: ['아일랜드'],
  DK: ['덴마크'],
  SE: ['스웨덴'],
  NO: ['노르웨이'],
  FI: ['핀란드'],
  PL: ['폴란드'],
  BE: ['벨기에'],
  LU: ['룩셈부르크'],
  MC: ['모나코'],
  MT: ['몰타'],
  CY: ['키프로스'],
  EG: ['이집트'],
  MA: ['모로코'],
  ZA: ['남아공', '남아프리카'],
  KE: ['케냐'],
  MX: ['멕시코'],
  BR: ['브라질'],
  AR: ['아르헨티나'],
  CL: ['칠레'],
  PE: ['페루'],
  CU: ['쿠바'],
};

let koNames: Intl.DisplayNames | null = null;
let enNames: Intl.DisplayNames | null = null;
function displayNames(locale: 'ko' | 'en'): Intl.DisplayNames | null {
  try {
    if (locale === 'ko') {
      koNames ??= new Intl.DisplayNames(['ko'], { type: 'region' });
      return koNames;
    }
    enNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return enNames;
  } catch {
    return null;
  }
}

export function isCountryCode(value: unknown): value is string {
  return typeof value === 'string' && CODE_SET.has(value.toUpperCase());
}

/** 코드 → 한국어 나라 이름 (없으면 코드 그대로) */
export function countryName(code?: string | null): string {
  if (!code || !isCountryCode(code)) return '';
  const upper = code.toUpperCase();
  try {
    return displayNames('ko')?.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

/** 코드 → 국기 이모지 (예: JP → 🇯🇵) */
export function countryFlag(code?: string | null): string {
  if (!code || !isCountryCode(code)) return '';
  return code
    .toUpperCase()
    .split('')
    .map((ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65))
    .join('');
}

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

function optionOf(code: string): CountryOption {
  return { code, name: countryName(code), flag: countryFlag(code) };
}

/**
 * 나라 검색 — 한국어 이름·별칭·영어 이름·코드로 찾는다.
 * 입력이 비면 자주 찾는 나라부터, 결과는 자주 찾는 나라를 앞에 둔다.
 */
export function searchCountries(query: string, limit = 30): CountryOption[] {
  const q = query.trim().toLowerCase();
  const popularRank = new Map(POPULAR.map((code, index) => [code, index]));
  const matched = CODES.filter((code) => {
    if (!q) return true;
    if (code.toLowerCase() === q) return true;
    if (countryName(code).toLowerCase().includes(q)) return true;
    if ((ALIASES[code] ?? []).some((alias) => alias.toLowerCase().includes(q))) return true;
    try {
      const en = displayNames('en')?.of(code) ?? '';
      if (en.toLowerCase().includes(q)) return true;
    } catch {
      /* 영어 이름이 없어도 한국어 검색은 그대로 */
    }
    return false;
  });
  matched.sort((a, b) => {
    const ra = popularRank.get(a) ?? Number.MAX_SAFE_INTEGER;
    const rb = popularRank.get(b) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return countryName(a).localeCompare(countryName(b), 'ko');
  });
  return matched.slice(0, limit).map(optionOf);
}
