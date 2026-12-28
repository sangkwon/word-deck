import { afterEach, expect, it, vi } from "vitest";
import { isMinor } from "@/adapters/google/age";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const answer = (res: () => Response) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  const fetch = vi.fn(async () => res());
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

it.each([
  [["LESS_THAN_EIGHTEEN"], true],
  [["EIGHTEEN_TO_TWENTY"], false],
  [["TWENTY_ONE_OR_OLDER"], false],
  [["AGE_RANGE_UNSPECIFIED"], null],
  [[], null],
])("연령대 %j", async (ranges, expected) => {
  answer(() => Response.json({ ageRanges: ranges.map((ageRange) => ({ ageRange })) }));
  expect(await isMinor("t")).toBe(expected);
});

it("값이 없거나 답이 없으면 모른다고 본다", async () => {
  answer(() => Response.json({}));
  expect(await isMinor("t")).toBeNull();
  answer(() => Response.json({}, { status: 403 }));
  expect(await isMinor("t")).toBeNull();
  answer(() => {
    throw new TypeError("network");
  });
  expect(await isMinor("t")).toBeNull();
  const fetch = answer(() => Response.json({}));
  expect(await isMinor(null)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
