import { expect, test } from "vitest";
import { isBlockedCountry } from "@/core/region";

test("유럽경제지역, 스위스, 영국에서는 새 가입을 막는다", () => {
  for (const c of ["DE", "FR", "RE", "IS", "LI", "NO", "CH", "GB", "gb"]) expect(isBlockedCountry(c), c).toBe(true);
});

test("다른 나라이거나 나라를 모르면 막지 않는다", () => {
  for (const c of ["KR", "JP", "US", "TR", "RS", "", null]) expect(isBlockedCountry(c), String(c)).toBe(false);
});
