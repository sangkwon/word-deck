import { expect, it } from "vitest";
import { CONSENT_ITEMS, CONSENT_VERSION, isFullConsent } from "@/core/consent";

const all = { version: CONSENT_VERSION, ...Object.fromEntries(CONSENT_ITEMS.map((i) => [i, true])) };

it("지금 내용의 모든 항목을 확인해야 동의로 본다", () => {
  expect(isFullConsent(all)).toBe(true);
  expect(isFullConsent({ ...all, version: "2000-01-01" })).toBe(false);
  for (const item of CONSENT_ITEMS) expect(isFullConsent({ ...all, [item]: false }), item).toBe(false);
  expect(isFullConsent({ ...all, adult: "true" })).toBe(false);
});
