import type { Pos, Sense } from "../types";

export const POS_KO: Record<Pos, string> = { noun: "명사", verb: "동사", adjective: "형용사", adverb: "부사", other: "기타" };

type Meanings = { senses: Sense[] };

/** 모든 뜻을 한 줄로 */
export const meaningsOf = (w: Meanings) => w.senses.map((s) => s.meaningKo).join(" / ");

/** 품사가 같은 뜻끼리 묶는다. 번호는 저장된 순서대로 붙인다. */
export function sensesByPos({ senses }: Meanings): { pos: Pos; senses: (Sense & { no: number })[] }[] {
  const groups = new Map<Pos, (Sense & { no: number })[]>();
  senses.forEach((s, i) => groups.set(s.pos, [...(groups.get(s.pos) ?? []), { ...s, no: i + 1 }]));
  return [...groups].map(([pos, senses]) => ({ pos, senses }));
}

const bare = (s: string) => s.replace(/[(（][^)）]*[)）]/g, "");
/** "너무, 지나치게 (정도)" → ["너무", "지나치게(정도)"]. 괄호 안의 쉼표에서는 나누지 않는다. */
const parts = (s: Sense) =>
  s.meaningKo
    .replace(/\s/g, "")
    .split(/[,、，/;；](?![^(（]*[)）])/)
    .filter(Boolean);

/** 뜻이 하나라도 겹치는지. "배"와 "배 (과일)"은 겹치고, "배 (과일)"과 "배 (탈것)"은 겹치지 않는다. */
export const sensesOverlap = (a: Meanings, b: Meanings) => {
  const theirs = b.senses.flatMap(parts);
  return a.senses.flatMap(parts).some((x) => theirs.some((y) => x === y || bare(x) === y || x === bare(y)));
};

/** found에서 word에 아직 없는 뜻. 표기는 word를 기준으로 다시 적는다. */
export const newSenses = (word: Meanings & { term: string }, found: Meanings & { term: string }): Sense[] =>
  found.senses
    .filter((s) => !sensesOverlap({ senses: [s] }, word))
    .map(({ meaningKo, pos, term = found.term }) => ({ meaningKo, pos, ...(term !== word.term ? { term } : {}) }));

type Spelled = Meanings & { term: string; reading: string };
/** 표기와 읽기가 같거나, 읽기가 같고 어느 한쪽의 뜻에 다른 쪽 표기가 적혀 있으면 같은 단어다. */
export const sameWord = (a: Spelled, b: Spelled) =>
  a.reading === b.reading && (a.term === b.term || a.senses.some((s) => s.term === b.term) || b.senses.some((s) => s.term === a.term));
