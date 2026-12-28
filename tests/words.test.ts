import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/core/errors";
import type { CachedLookup, RawExample, WordGenerator } from "@/core/ports";
import type { Candidate, Word } from "@/core/types";
import { editWord } from "@/core/words/edit";
import { checkExample, createExamples } from "@/core/words/examples";
import { lookupWord } from "@/core/words/lookup";
import { cleanCandidates, parseNewWord } from "@/core/words/validate";
import { memoryRepository } from "@/adapters/demo";

const salt: Candidate = { term: "塩", reading: "しお", meaningKo: "소금", pos: "noun" };

describe("단어 입력 확인", () => {
  it("가나만 있는 단어는 읽기를 채운다", () => expect(parseNewWord({ term: "コーヒー", meaningKo: "커피" })).toMatchObject({ reading: "こーひー", pos: "other", source: "manual" }));
  it.each([{ term: "", meaningKo: "뜻" }, { term: "소금", reading: "しお", meaningKo: "소금" }, { term: "塩", meaningKo: "소금" }, { term: "塩", reading: "しお", meaningKo: "" }])("거절: %o", (w) =>
    expect(() => parseNewWord(w)).toThrow(AppError),
  );
  it("후보의 중복과 형식이 틀린 것을 버린다", () => expect(cleanCandidates([salt, salt, { ...salt, reading: "소금" }])).toEqual([salt]));
});

describe("단어 찾기", () => {
  const setup = () => {
    const saved = new Map<string, CachedLookup>();
    return {
      repo: { getLookup: async (q: string) => saved.get(q) ?? null, saveLookup: async (q: string, l: CachedLookup) => void saved.set(q, l) },
      usage: { consume: vi.fn(async () => {}) },
      dictionary: { search: vi.fn(async () => [salt]) },
      generator: { findWords: vi.fn(async () => [salt]), makeExamples: vi.fn(async () => []), makeMemo: async () => "" } satisfies WordGenerator,
    };
  };

  it("한국어는 사전에서 찾고, 두 번째부터는 저장된 결과를 쓴다", async () => {
    const d = setup();
    expect((await lookupWord(" 소금 ", d)).source).toBe("krdict");
    await lookupWord("소금", d);
    expect(d.dictionary.search).toHaveBeenCalledTimes(1);
    expect(d.generator.findWords).not.toHaveBeenCalled();
  });
  it("일본어는 바로 생성 모델에 묻는다", async () => {
    const d = setup();
    expect((await lookupWord("塩", d)).source).toBe("gemini");
    expect(d.dictionary.search).not.toHaveBeenCalled();
  });
  it("사전 장애면 생성 모델로 찾고, 그 결과는 저장하지 않는다", async () => {
    const d = setup();
    d.dictionary.search.mockRejectedValueOnce(new AppError("unavailable"));
    expect((await lookupWord("소금", d)).source).toBe("gemini");
    expect((await lookupWord("소금", d)).source).toBe("krdict");
  });
  it("한도 초과는 그대로 알린다", async () => {
    const d = { ...setup(), dictionary: null, usage: { consume: async () => { throw new AppError("rate_limited"); } } };
    await expect(lookupWord("塩", d)).rejects.toMatchObject({ code: "rate_limited" });
  });
  it("키가 하나도 없으면 설정이 필요하다고 알린다", () =>
    expect(lookupWord("소금", { ...setup(), dictionary: null, generator: null })).rejects.toMatchObject({ code: "not_configured" }));
});

describe("예문", () => {
  const raw = {
    text: "塩を入れてください。",
    meaningKo: "소금을 넣어 주세요.",
    segments: [{ text: "塩を", reading: "しおを" }, { text: "入れてください。", reading: "いれてください" }],
    targetText: "塩",
  };
  it("단어 위치와 기본형 여부를 구한다", () => {
    expect(checkExample(raw, "塩")).toMatchObject({ targetStart: 0, targetEnd: 1, isBaseForm: true });
    expect(checkExample({ ...raw, targetText: "入れて" }, "入れる")).toMatchObject({ targetStart: 2, targetEnd: 5, isBaseForm: false });
  });
  it("조각이 문장과 다르거나, 단어가 없거나, 읽기가 틀리면 버린다", () => {
    const rejected = (change: object) => expect(checkExample({ ...raw, ...change }, "塩")).toHaveProperty("reason");
    rejected({ segments: raw.segments.slice(1) });
    rejected({ text: "砂糖を入れてください。", segments: [{ text: "砂糖を", reading: "さとうを" }, raw.segments[1]], targetText: "塩" });
    rejected({ segments: [{ text: "塩を", reading: "塩を" }, raw.segments[1]] });
    rejected({ segments: [{ text: "塩を", reading: "しお" }, raw.segments[1]] });
  });
  it("괄호로 덧붙인 읽기와 구두점 차이는 고쳐서 쓴다", () => {
    const [first, second] = raw.segments;
    const good = checkExample(raw, "塩");
    expect(checkExample({ ...raw, text: `塩(しお)を${second.text}`, segments: [{ text: "塩（しお）を", reading: "しおを" }, second], targetText: "塩(しお)" }, "塩")).toEqual(good);
    expect(checkExample({ ...raw, text: raw.text.replace("。", ""), segments: [first, second] }, "塩")).toEqual(good);
    expect(checkExample({ ...raw, targetText: "x" }, "塩")).toEqual(good);
  });

  const word = async (repo = memoryRepository()) => ({ repo, word: (await repo.addWord({ ...salt, source: "manual" })) as Word });
  const usage = { consume: async () => {} };

  it("한 번 틀리면 다시 만들어 저장한다", async () => {
    const { repo, word: w } = await word();
    const makeExamples = vi.fn().mockResolvedValueOnce([{ ...raw, segments: [] }]).mockResolvedValueOnce([raw]);
    await createExamples(w, { repo, usage, generator: { findWords: async () => [], makeExamples, makeMemo: async () => "" } });
    expect(await repo.getWord(w.id)).toMatchObject({ examplesStatus: "ready", examples: [{ text: raw.text }] });
  });
  it("만드는 중에 다시 눌러도 한 번만 만들고, 끝난 뒤에는 만든 것을 준다", async () => {
    const { repo, word: w } = await word();
    let answer: (made: RawExample[]) => void = () => {};
    const makeExamples = vi.fn(() => new Promise<RawExample[]>((resolve) => (answer = resolve)));
    const deps = { repo, usage, generator: { findWords: async () => [], makeExamples, makeMemo: async () => "" } };
    const first = createExamples(w, deps);
    await vi.waitFor(() => expect(makeExamples).toHaveBeenCalled());
    await expect(createExamples(w, deps)).rejects.toMatchObject({ code: "in_progress" });
    expect(await repo.getWord(w.id)).toMatchObject({ examplesStatus: "making" });
    await expect(editWord(w.id, { term: "砂糖", reading: "さとう" }, repo)).rejects.toMatchObject({ code: "invalid_input" });
    answer([raw, { ...raw, text: "塩です。", segments: [{ text: "塩です。", reading: "しおです" }] }]);
    const made = await first;
    expect(made).toHaveLength(2);
    expect(await createExamples(w, deps)).toEqual(made);
    expect(makeExamples).toHaveBeenCalledTimes(1);
    expect(await repo.getWord(w.id)).toMatchObject({ examplesStatus: "ready" });
  });
  it("두 번 다 틀리면 단어는 남기고 실패로 표시한다", async () => {
    const { repo, word: w } = await word();
    const makeExamples = vi.fn(async () => []);
    await expect(createExamples(w, { repo, usage, generator: { findWords: async () => [], makeExamples, makeMemo: async () => "" } })).rejects.toThrow();
    expect(makeExamples).toHaveBeenCalledTimes(2);
    expect(await repo.getWord(w.id)).toMatchObject({ examplesStatus: "failed" });
  });
});
