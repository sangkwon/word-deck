import type { SegmentResult } from "../ports";
import { stripPunctuation, toHiragana } from "../text";
import type { Segment } from "../types";

const VOWEL_ROWS: Record<string, string> = {
  a: "あかさたなはまやらわがざだばぱぁゃゎ",
  i: "いきしちにひみりぎじぢびぴぃ",
  u: "うくすつぬふむゆるぐずづぶぷぅゅゔ",
  e: "えけせてねへめれげぜでべぺぇ",
  o: "おこそとのほもよろをごぞどぼぽぉょ",
};
const VOWEL = new Map(Object.entries(VOWEL_ROWS).flatMap(([v, row]) => [...row].map((c) => [c, v] as const)));
/** 앞 글자의 모음을 길게 늘이는 글자. とう와 とお, せい와 せえ는 같은 소리로 본다. */
const LENGTHENS: Record<string, string> = { a: "あー", i: "いー", u: "うー", e: "えいー", o: "おうー" };

/** 소리가 같은 표기를 하나로 맞춘다. 글자 수는 바뀌지 않는다. */
export function canonicalKana(s: string): string[] {
  const chars = [...toHiragana(s)].map((c) => (c === "を" ? "お" : c === "ぢ" ? "じ" : c === "づ" ? "ず" : c));
  let vowel: string | undefined;
  return chars.map((c) => {
    if (vowel && LENGTHENS[vowel].includes(c)) return "ー";
    vowel = VOWEL.get(c);
    return c;
  });
}

type Unit = { char: string; segment: number; last: boolean };

/** 조사 は, へ는 わ, え로 적혀 와도 같은 소리다. */
const same = (e: Unit, heard: string) =>
  e.char === heard || (e.last && ((e.char === "は" && heard === "わ") || (e.char === "へ" && heard === "え")));

/**
 * 기준 글자마다 짝이 된 들린 글자의 위치를 구한다(편집 거리).
 * 짝이 없으면 -1.
 */
function align(expected: Unit[], heard: string[]): number[] {
  const n = expected.length;
  const m = heard.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      d[i][j] = Math.min(d[i - 1][j - 1] + (same(expected[i - 1], heard[j - 1]) ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);

  const pair = new Array<number>(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + (same(expected[i - 1], heard[j - 1]) ? 0 : 1)) pair[--i] = --j;
    else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return pair;
}

const units = (parts: string[]): Unit[] =>
  parts.flatMap((p, segment) => [...p].map((char, i, all) => ({ char, segment, last: i === all.length - 1 })));

export type Transcript = { text: string; reading: string };

/** 받아 적은 글과 기준 문장을 조각별로 비교한다. 히라가나 읽기가 기준이다. */
export function compareReading(segments: Segment[], transcript: Transcript): SegmentResult[] {
  const heardKana = [...toHiragana(stripPunctuation(transcript.reading))];
  const heard = canonicalKana(heardKana.join(""));
  const readings = segments.map((s) => stripPunctuation(s.reading));
  const canonical = canonicalKana(readings.join(""));
  const expected = units(readings).map((u, i) => ({ ...u, char: canonical[i] }));
  const pair = align(expected, heard);

  const texts = segments.map((s) => stripPunctuation(s.text));
  const heardText = [...stripPunctuation(transcript.text)];
  const textUnits = units(texts);
  const textPair = align(textUnits, heardText);

  return segments.map((_, k): SegmentResult => {
    const mine = expected.map((u, i) => ({ u, at: pair[i] })).filter((x) => x.u.segment === k);
    if (!mine.length) return { verdict: "ok" };

    const at = mine.map((x) => x.at).filter((x) => x >= 0);
    if (!at.length) return { verdict: "retry", issue: "omitted" };

    const from = at[0];
    const to = at[at.length - 1] + 1;
    const matched = mine.filter((x) => x.at >= 0 && same(x.u, heard[x.at])).length;
    if (matched === mine.length && to - from === mine.length) return { verdict: "ok" };

    // 明日(あした, あす)처럼 읽기가 여럿인 말: 한자 표기가 같고 소리가 크게 다르면 다른 읽기로 본다.
    // 한두 글자만 다르면 잘못 읽은 것으로 남긴다.
    const written = textUnits.map((u, i) => ({ u, at: textPair[i] })).filter((x) => x.u.segment === k);
    const sameWriting = written.every((x) => x.at >= 0 && heardText[x.at] === x.u.char);
    if (sameWriting && /\p{Script=Han}/u.test(texts[k]) && matched / mine.length <= 0.5) return { verdict: "ok" };

    return { verdict: "retry", issue: "different", heard: heardKana.slice(from, to).join("") };
  });
}

/** 문장을 다르게 나눈 단어들이 어느 조각에 속하는지. 조각마다 걸친 단어의 번호를 돌려준다. */
export function pairWords(segments: Segment[], words: string[]): number[][] {
  const letters = units(segments.map((s) => stripPunctuation(s.text)));
  const wordLetters = units(words.map(stripPunctuation));
  const pair = align(letters, wordLetters.map((u) => u.char));
  const found = segments.map(() => new Set<number>());
  letters.forEach((u, i) => pair[i] >= 0 && found[u.segment].add(wordLetters[pair[i]].segment));
  return found.map((s) => [...s]);
}
