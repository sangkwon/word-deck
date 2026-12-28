/**
 * Gemini 무료 등급으로 제공할 수 없어 새 가입을 받지 않는 곳(ISO 3166-1 두 글자).
 * 유럽경제지역, 스위스, 영국. 유럽연합에 속하지만 코드가 따로 있는 지역도 넣는다.
 */
const BLOCKED: ReadonlySet<string> = new Set([
  // 유럽연합
  ..."AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "),
  // 올란드 제도와 프랑스의 해외 지역
  ..."AX GF GP MF MQ RE YT".split(" "),
  // 나머지 유럽경제지역, 스위스, 영국
  ..."IS LI NO CH GB".split(" "),
]);

/** 새 가입을 막을 나라인지. 나라를 모르면 막지 않는다. */
export const isBlockedCountry = (country: string | null): boolean => !!country && BLOCKED.has(country.toUpperCase());
