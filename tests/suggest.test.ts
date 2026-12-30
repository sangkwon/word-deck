import { expect, it, vi } from "vitest";
import { suggestPrefix, suggestWords } from "@/core/words/suggest";

it.each([
  ["し", "し"],
  [" しおn", "しお"],
  ["シオ", "シオ"],
  ["食べ", "食べ"],
  ["ｼｵ", "シオ"],
  ["sh", ""],
  ["소금", ""],
  ["", ""],
  ["し%", ""],
  ["し*", ""],
  ["し_", ""],
  ["あ".repeat(41), ""],
])("후보를 찾을 앞글자: %s → %s", (input, prefix) => expect(suggestPrefix(input)).toBe(prefix));

it("일본어일 때만 우리 사전에 묻는다", async () => {
  const salt = { term: "塩", reading: "しお", senses: [{ meaningKo: "소금", pos: "noun" as const }] };
  const dictionary = { search: vi.fn(), suggest: vi.fn(async () => [salt]) };
  expect(await suggestWords("しお", dictionary)).toEqual([{ ...salt, meaningKo: "소금", pos: "noun" }]);
  expect(dictionary.suggest).toHaveBeenCalledExactlyOnceWith("しお", 6);
  expect(await suggestWords("소금", dictionary)).toEqual([]);
  expect(await suggestWords("しお", null)).toEqual([]);
  expect(dictionary.suggest).toHaveBeenCalledTimes(1);
});
