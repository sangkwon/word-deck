import type { Example, Word } from "../types";

export const OPTIONS = 4;
export const MAX_QUESTIONS = 10;

export type WordQuestion = { word: Word; options: Word[] };
export type BlankQuestion = WordQuestion & { example: Example };
type Random = () => number;

export function shuffle<T>(list: readonly T[], random: Random = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 답이 둘이 되는 보기는 뺀다: 뜻이나 표기가 같은 단어, 소리 문제에서는 읽기가 같은 단어(橋와 箸) */
function pickOptions(word: Word, all: Word[], kind: "text" | "sound" | "blank", random: Random): Word[] | null {
  const options = [word];
  const pool = shuffle(all, random).sort((a, b) => Number(b.pos === word.pos) - Number(a.pos === word.pos));
  for (const w of pool) {
    const clash = options.some((o) => o.meaningKo === w.meaningKo || o.term === w.term);
    if (clash || (kind === "sound" && w.reading === word.reading)) continue;
    options.push(w);
    if (options.length === OPTIONS) return shuffle(options, random);
  }
  return null;
}

/** 감춘 단어는 문제로 내지 않지만, 보기로는 쓸 수 있다. */
const learning = (words: Word[]) => words.filter((w) => !w.hidden);

export function makeWordQuiz(words: Word[], kind: "text" | "sound", random: Random = Math.random): WordQuestion[] {
  const out: WordQuestion[] = [];
  for (const word of shuffle(learning(words), random)) {
    const options = pickOptions(word, words, kind, random);
    if (options) out.push({ word, options });
    if (out.length === MAX_QUESTIONS) break;
  }
  return out;
}

export function makeBlankQuiz(words: Word[], random: Random = Math.random): BlankQuestion[] {
  const out: BlankQuestion[] = [];
  for (const word of shuffle(learning(words), random)) {
    const example = shuffle(word.examples.filter((e) => e.isBaseForm), random)[0];
    const options = example && pickOptions(word, words, "blank", random);
    if (options) out.push({ word, options, example });
    if (out.length === MAX_QUESTIONS) break;
  }
  return out;
}
