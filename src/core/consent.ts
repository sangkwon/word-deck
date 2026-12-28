/** 약관, 처리방침, 동의 내용을 바꾸면 올린다. 값이 바뀌면 모두에게 다시 확인받는다. 날짜(적용일)로 시작하고, 같은 날 또 바꾸면 뒤에 번호를 붙인다. */
export const CONSENT_VERSION = "2026-12-28-3";
/** 약관과 처리방침을 적용하는 날 */
export const effectiveDate = (version: string = CONSENT_VERSION): string => {
  const [year, month, day] = version.split("-").map(Number);
  return `${year}년 ${month}월 ${day}일`;
};
export const CONTACT = "help@commit101.com";

/** 가입할 때 모두 확인해야 하는 것 */
export const CONSENT_ITEMS = ["adult", "terms", "privacy", "google"] as const;
export type ConsentItem = (typeof CONSENT_ITEMS)[number];

/** 지금 보여 준 내용의 모든 항목에 동의했는지 */
export const isFullConsent = (body: Record<string, unknown>): boolean =>
  body.version === CONSENT_VERSION && CONSENT_ITEMS.every((item) => body[item] === true);

/** signup은 가입할 때, recording은 처음 녹음할 때 받는다. recording은 언제든 거둘 수 있다. */
export type ConsentKind = "signup" | "recording";
