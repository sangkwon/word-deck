import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/core/errors";
import type { CachedLookup, RawExample, WordGenerator } from "@/core/ports";
import type { Candidate, RawCandidate, Sense, Word } from "@/core/types";
import { editWord } from "@/core/words/edit";
import { checkExample, createExamples } from "@/core/words/examples";
import { lookupWord } from "@/core/words/lookup";
import { meaningsOf, newSenses, sameWord, sensesByPos, sensesOverlap } from "@/core/words/senses";
import { cleanCandidates, parseNewWord } from "@/core/words/validate";
import { memoryRepository } from "@/adapters/demo";

const salt: Candidate = { term: "塩", reading: "しお", meaningKo: "소금", pos: "noun", senses: [{ meaningKo: "소금", pos: "noun" }] };
const sense = (meaningKo: string, pos: Sense["pos"] = "adverb", term?: string): Sense => ({ meaningKo, pos, ...(term ? { term } : {}) });
const little = sense("별로, 그다지 (부정문에서)");
const tooMuch = sense("너무, 지나치게");
const rest = sense("나머지", "noun", "余り");

describe("단어 입력 확인", () => {
  it("가나만 있는 단어는 읽기를 채운다", () => expect(parseNewWord({ term: "コーヒー", meaningKo: "커피" })).toMatchObject({ reading: "こーひー", pos: "other", source: "manual" }));
  it.each([{ term: "", meaningKo: "뜻" }, { term: "소금", reading: "しお", meaningKo: "소금" }, { term: "塩", meaningKo: "소금" }, { term: "塩", reading: "しお", meaningKo: "" }])("거절: %o", (w) =>
    expect(() => parseNewWord(w)).toThrow(AppError),
  );
  it("후보의 중복과 형식이 틀린 것을 버린다", () => expect(cleanCandidates([salt, salt, { ...salt, reading: "소금" }])).toEqual([salt]));
});

describe("여러 뜻", () => {
  it("표기와 읽기가 같은 후보는 뜻을 모아 한 단어로 묶는다", () => {
    const at = { term: "あまり", reading: "あまり" };
    const found = cleanCandidates([{ ...at, senses: [little] }, { ...at, senses: [tooMuch, sense(" ")] }, { ...at, senses: [little, rest, sense("단독", "noun", "あまり")] }]);
    expect(found).toEqual([{ ...at, ...little, senses: [little, tooMuch, rest, sense("단독", "noun")] }]);
  });
  it("후보가 다 찬 뒤에도 이미 있는 단어의 뜻은 모은다", () => {
    const [first] = cleanCandidates([salt, { ...salt, term: "潮" }, { ...salt, senses: [tooMuch] }], 1);
    expect(first.senses).toHaveLength(2);
  });
  it("대표 뜻은 첫 번째 뜻이고, senses가 없으면 뜻 하나로 본다", () => {
    expect(parseNewWord({ term: "あまり", meaningKo: "옛 뜻", senses: [little, rest, little] })).toMatchObject({ ...little, senses: [little, rest] });
    expect(parseNewWord({ term: "塩", reading: "しお", meaningKo: "소금", pos: "noun" }).senses).toEqual(salt.senses);
    expect(() => parseNewWord({ term: "あまり", senses: [little, sense("")] })).toThrow("뜻을 입력해 주세요.");
    expect(() => parseNewWord({ term: "あまり", senses: Array.from({ length: 9 }, (_, i) => sense(`뜻${i}`)) })).toThrow("8개");
  });
  it("뜻이 겹치는지 견준다", () => {
    const overlap = (a: string, b: string) => sensesOverlap({ senses: [sense(a)] }, { senses: [sense(b)] });
    expect(overlap("너무, 지나치게", "지나치게")).toBe(true);
    expect(overlap("별로, 그다지 (부정문에서)", "그다지")).toBe(true);
    expect(overlap("배 (과일)", "배")).toBe(true);
    expect(overlap("배 (과일)", "배 (탈것)")).toBe(false);
    expect(overlap("표 (역, 극장)", "극장")).toBe(false);
  });
  it("저장한 단어에 없는 뜻만 고르고, 표기는 저장한 단어를 기준으로 적는다", () => {
    const found = { term: "あまり", senses: [little, tooMuch, rest] };
    expect(newSenses({ term: "あまり", senses: [sense("너무")] }, found)).toEqual([little, rest]);
    expect(newSenses({ term: "余り", senses: [sense("나머지", "noun")] }, found)).toEqual([{ ...little, term: "あまり" }, { ...tooMuch, term: "あまり" }]);
  });
  it("표기만 다른 같은 단어를 알아보고, 소리만 같은 단어는 구별한다", () => {
    const amari = { term: "あまり", reading: "あまり", senses: [little, rest] };
    const kanji = { term: "余り", reading: "あまり", senses: [sense("나머지", "noun")] };
    expect(sameWord(amari, kanji) && sameWord(kanji, amari)).toBe(true);
    const bridge = { term: "橋", reading: "はし", senses: [sense("다리", "noun")] };
    expect(sameWord(bridge, { ...bridge, term: "箸" })).toBe(false);
  });
  it("품사별로 묶고 번호는 저장된 순서대로 붙인다", () => {
    const groups = sensesByPos({ senses: [little, rest, tooMuch] });
    expect(groups.map((g) => [g.pos, g.senses.map((s) => s.no)])).toEqual([["adverb", [1, 3]], ["noun", [2]]]);
    expect(meaningsOf({ senses: [tooMuch, rest] })).toBe("너무, 지나치게 / 나머지");
  });
});

describe("단어 찾기", () => {
  const setup = () => {
    const saved = new Map<string, CachedLookup>();
    return {
      repo: { getLookup: async (q: string) => saved.get(q) ?? null, saveLookup: async (q: string, l: CachedLookup) => void saved.set(q, l) },
      usage: { consume: vi.fn(async () => {}) },
      dictionary: { search: vi.fn(async () => [salt]) },
      studyDictionary: { search: vi.fn(async (): Promise<RawCandidate[]> => []), suggest: async () => [] },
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
  it("뜻을 하나만 담던 때의 AI 결과는 다시 찾고, 못 찾으면 있던 것을 쓴다", async () => {
    const d = setup();
    const old = { ...salt, senses: undefined } as unknown as Candidate;
    await d.repo.saveLookup("塩", { candidates: [old], source: "gemini" });
    d.generator.findWords.mockRejectedValueOnce(new AppError("unavailable"));
    expect(await lookupWord("塩", d)).toEqual({ candidates: [salt], source: "gemini" });
    await lookupWord("塩", d);
    await lookupWord("塩", d);
    expect(d.generator.findWords).toHaveBeenCalledTimes(2);
    // 사전 결과는 뜻이 원래 하나라서 그대로 쓴다.
    await d.repo.saveLookup("소금", { candidates: [old], source: "krdict" });
    expect((await lookupWord("소금", d)).candidates).toEqual([salt]);
    expect(d.dictionary.search).not.toHaveBeenCalled();
  });
  it("일본어는 우리 사전에서 먼저 찾고, 저장된 AI 결과보다 앞세운다", async () => {
    const d = setup();
    await d.repo.saveLookup("塩", { candidates: [{ ...salt, meaningKo: "옛 뜻" }], source: "gemini" });
    d.studyDictionary.search.mockResolvedValueOnce([salt]);
    expect(await lookupWord("塩", d)).toEqual({ candidates: [salt], source: "jmdict" });
    expect(d.usage.consume).not.toHaveBeenCalled();
    await lookupWord("소금", d);
    expect(d.studyDictionary.search).toHaveBeenCalledTimes(1);
  });
  it("우리 사전에 없거나 사전을 못 읽으면 일본어는 생성 모델에 묻는다", async () => {
    const d = setup();
    expect((await lookupWord("塩", d)).source).toBe("gemini");
    d.studyDictionary.search.mockRejectedValueOnce(new AppError("unavailable"));
    expect((await lookupWord("食べた", d)).source).toBe("gemini");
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
  it("뜻이 여럿이면 다시 만들 때 실패한 뜻의 예문만 채운다", async () => {
    const repo = memoryRepository();
    const w = await repo.addWord({ ...salt, senses: [...salt.senses, sense("소금기", "noun")], source: "manual" });
    const say = (text: string, reading: string): RawExample => ({ text, meaningKo: "뜻", segments: [{ text, reading }], targetText: "塩" });
    const makeExamples = vi
      .fn()
      .mockResolvedValueOnce([{ ...raw, segments: [] }, say("塩です。", "しおです")])
      .mockResolvedValueOnce([raw, say("塩だ。", "しおだ")]);
    const made = await createExamples(w, { repo, usage, generator: { findWords: async () => [], makeExamples, makeMemo: async () => "" } });
    expect(made.map((e) => e.text)).toEqual([raw.text, "塩です。"]);
  });
  it("두 번 다 틀리면 단어는 남기고 실패로 표시한다", async () => {
    const { repo, word: w } = await word();
    const makeExamples = vi.fn(async () => []);
    await expect(createExamples(w, { repo, usage, generator: { findWords: async () => [], makeExamples, makeMemo: async () => "" } })).rejects.toThrow();
    expect(makeExamples).toHaveBeenCalledTimes(2);
    expect(await repo.getWord(w.id)).toMatchObject({ examplesStatus: "failed" });
  });
});
