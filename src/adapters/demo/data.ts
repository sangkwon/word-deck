import { SAMPLES } from "@/core/samples";
import type { Candidate, NewExample, Sense } from "@/core/types";
import { checkExample } from "@/core/words/examples";

const TOO_MUCH: Sense[] = [
  { meaningKo: "별로, 그다지 (부정문에서)", pos: "adverb" },
  { meaningKo: "너무, 지나치게", pos: "adverb" },
  { meaningKo: "나머지", pos: "noun", term: "余り" },
];
/** 뜻이 여럿인 단어의 보기 */
const amari: { candidate: Candidate; example: NewExample } = {
  candidate: { term: "あまり", reading: "あまり", ...TOO_MUCH[0], senses: TOO_MUCH },
  example: checkExample(
    { text: "肉はあまり食べません。", meaningKo: "고기는 별로 먹지 않습니다.", segments: [{ text: "肉は", reading: "にくは" }, { text: "あまり", reading: "あまり" }, { text: "食べません。", reading: "たべません" }], targetText: "あまり" },
    "あまり",
  ) as NewExample,
};

export const demoDictionary = [...SAMPLES, amari];
export const seedWords = SAMPLES.slice(0, 5);

export const demoMemos: Record<string, string> = {
  塩: "맛이 짜다 = しょっぱい (しょっぱい)",
  散歩: "산책하다 = 散歩する (さんぽする)",
  切符: "비슷한 말: チケット (チケット), 공연 표에도 씀",
};
