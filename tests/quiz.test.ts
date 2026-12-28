import { describe, expect, it } from "vitest";
import { aroundBlank, makeBlankQuiz, makeWordQuiz } from "@/core/quiz/quiz";
import type { Example, Pos, Word } from "@/core/types";

const example = (term: string, isBaseForm = true): Example => ({ id: term, text: term, meaningKo: "", segments: [], targetStart: 0, targetEnd: term.length, isBaseForm, hasAudio: false });
const word = (term: string, reading: string, meaningKo: string, pos: Pos = "noun", examples = [example(term)]): Word => ({
  id: term, lang: "ja", term, reading, meaningKo, pos, senses: meaningKo.split(" / ").map((meaningKo) => ({ meaningKo, pos })), source: "manual", examplesStatus: "ready", hidden: false, pronunciationKo: "", memo: "", createdAt: "", examples,
});
const WORDS = [
  word("橋", "はし", "다리"), word("箸", "はし", "젓가락"), word("足", "あし", "다리"), word("猫", "ねこ", "고양이"),
  word("雨", "あめ", "비"), word("本", "ほん", "책"), word("忘れる", "わすれる", "잊다", "verb", [example("忘れ", false)]),
];
// 섞는 순서에 기대지 않게 여러 번 돌린다.
const many = <T,>(f: () => T) => Array.from({ length: 200 }, f);

describe("퀴즈 출제", () => {
  it("보기는 넷이고 정답은 하나뿐이다", () => {
    for (const quiz of many(() => makeWordQuiz(WORDS, "text")))
      for (const { word, options } of quiz) {
        expect(options).toContain(word);
        expect(new Set(options.map((o) => o.meaningKo)).size).toBe(4);
      }
  });
  it("뜻이 하나라도 겹치는 단어는 보기로 함께 내지 않는다", () => {
    const words = [word("あまり", "あまり", "별로, 그다지 / 너무, 지나치게", "adverb"), word("すぎる", "すぎる", "지나치게"), word("残り", "のこり", "나머지 (수량)"), ...WORDS.slice(3, 6)];
    for (const quiz of many(() => makeWordQuiz(words, "text")))
      for (const { options } of quiz) expect(options.filter((o) => ["あまり", "すぎる"].includes(o.term)).length).toBeLessThan(2);
  });
  it("소리 문제에는 소리가 같은 단어를 함께 내지 않는다", () => {
    for (const quiz of many(() => makeWordQuiz(WORDS, "sound")))
      for (const { word, options } of quiz) expect(options.filter((o) => o.reading === word.reading)).toEqual([word]);
  });
  it("오답은 같은 품사를 먼저 고른다", () => {
    for (const quiz of many(() => makeWordQuiz(WORDS, "text")))
      for (const { word, options } of quiz) if (word.pos === "noun") expect(options.every((o) => o.pos === "noun")).toBe(true);
  });
  it("빈칸 채우기는 기본형 예문만 낸다", () => {
    for (const quiz of many(() => makeBlankQuiz(WORDS))) {
      expect(quiz).toHaveLength(6);
      expect(quiz.every((q) => q.example.isBaseForm)).toBe(true);
    }
  });
  it("감춘 단어는 보기로만 쓴다", () => {
    const [hidden, ...rest] = WORDS.slice(3).map((w, i) => ({ ...w, hidden: i === 0 }));
    for (const quiz of many(() => makeWordQuiz([hidden, ...rest], "text"))) {
      expect(quiz.map((q) => q.word)).not.toContain(hidden);
      expect(quiz).toHaveLength(3);
    }
  });
  it("단어가 모자라면 문제를 내지 않는다", () => expect(makeWordQuiz(WORDS.slice(0, 3), "text")).toEqual([]));
});

describe("빈칸 앞뒤의 읽기", () => {
  const show = (segments: [string, string][], term: string, reading: string) => {
    const text = segments.map(([t]) => t).join("");
    const at = text.indexOf(term);
    const e = { ...example(term), text, segments: segments.map(([text, reading]) => ({ text, reading })), targetStart: at, targetEnd: at + term.length };
    const { before, after } = aroundBlank(e, { reading });
    const line = (parts: typeof before) => parts.map((p) => (p.ruby ? `[${p.text}|${p.ruby}]` : p.text)).join("");
    return `${line(before)}__${line(after)}`;
  };
  it("단어와 한 조각인 조사는 남기고 답의 읽기는 뺀다", () =>
    expect(show([["駅で", "えきで"], ["切符を", "きっぷを"], ["買いました。", "かいました"]], "切符", "きっぷ")).toBe("[駅|えき]で__を[買|か]いました。"));
  it("단어와 붙은 한자에도 읽기를 단다", () => expect(show([["夏旅行中。", "なつりょこうちゅう"]], "旅行", "りょこう")).toBe("[夏|なつ]__[中|ちゅう]。"));
  it("단어의 읽기를 찾을 수 없으면 읽기 없이 둔다", () => expect(show([["夏旅行中", "なつたびちゅう"]], "旅行", "りょこう")).toBe("夏__中"));
});
