import { AppError } from "../errors";
import { hasHangul, isKana, normalizeInput, toHiragana } from "../text";
import { POS, type Candidate, type NewWord, type Pos, type RawCandidate, type Sense, type WordEdit, type WordNotes, type WordSource } from "../types";

export const MAX_QUERY = 40;
export const MAX_MEANING = 100;
/** 한 단어에 담는 뜻의 수 */
export const MAX_SENSES = 8;
export const MAX_MEMO = 500;
const SOURCES: readonly WordSource[] = ["krdict", "jmdict", "gemini", "manual"];

type Loose = { [K in keyof NewWord]?: unknown };
const str = (v: unknown) => (typeof v === "string" ? normalizeInput(v) : "");

function parseSense(v: unknown, wordTerm: string): Sense {
  const { meaningKo: meaning, pos, term: spelling } = (v ?? {}) as { [K in keyof Sense]?: unknown };
  const meaningKo = str(meaning);
  const term = str(spelling);
  if (!meaningKo) throw new AppError("invalid_input", "뜻을 입력해 주세요.");
  if (meaningKo.length > MAX_MEANING) throw new AppError("invalid_input", `뜻은 하나에 ${MAX_MEANING}자 이내로 입력해 주세요.`);
  return {
    meaningKo,
    pos: POS.includes(pos as Pos) ? (pos as Pos) : "other",
    ...(term && term !== wordTerm && term.length <= MAX_QUERY && !hasHangul(term) ? { term } : {}),
  };
}

const uniqueSenses = (senses: Sense[]) => senses.filter((s, i) => senses.findIndex((x) => x.meaningKo === s.meaningKo && x.pos === s.pos) === i);

/** senses가 없으면(예전 화면이나 파일에서 온 것) meaningKo와 pos를 하나뿐인 뜻으로 본다. */
function parseSenses(input: Loose, term: string): Sense[] {
  const list: unknown[] = Array.isArray(input.senses) && input.senses.length ? input.senses : [{ meaningKo: input.meaningKo, pos: input.pos }];
  if (list.length > MAX_SENSES) throw new AppError("invalid_input", `뜻은 ${MAX_SENSES}개까지 넣을 수 있습니다.`);
  return uniqueSenses(list.map((s) => parseSense(s, term)));
}

/** 저장할 단어를 다듬는다. 문제가 있으면 화면에 그대로 보여 줄 문구로 알린다. */
export function parseNewWord(input: Loose): NewWord {
  const term = str(input.term);
  const reading = toHiragana(str(input.reading) || (isKana(term) ? term : ""));

  if (!term || term.length > MAX_QUERY || hasHangul(term)) throw new AppError("invalid_input", "일본어 단어를 확인해 주세요.");
  const senses = parseSenses(input, term);
  if (!isKana(reading) || reading.length > MAX_QUERY) throw new AppError("invalid_input", "읽기를 히라가나로 입력해 주세요.");

  return {
    term,
    reading,
    meaningKo: senses[0].meaningKo,
    pos: senses[0].pos,
    senses,
    source: SOURCES.includes(input.source as WordSource) ? (input.source as WordSource) : "manual",
  };
}

/** 고친 발음과 메모를 다듬는다. 메모의 줄바꿈은 남긴다. */
export function parseNotes(input: { [K in keyof WordNotes]?: unknown }): WordNotes {
  if (typeof input.pronunciationKo !== "string" || typeof input.memo !== "string") throw new AppError("invalid_input");
  const pronunciationKo = str(input.pronunciationKo);
  const memo = input.memo.trim();
  if (pronunciationKo.length > MAX_QUERY) throw new AppError("invalid_input", `발음은 ${MAX_QUERY}자 이내로 입력해 주세요.`);
  if (memo.length > MAX_MEMO) throw new AppError("invalid_input", `메모는 ${MAX_MEMO}자 이내로 입력해 주세요.`);
  return { pronunciationKo, memo };
}

export function parseWordEdit(input: { [K in keyof WordEdit]?: unknown }): WordEdit {
  const { term, reading, meaningKo, pos, senses } = parseNewWord(input);
  return { term, reading, meaningKo, pos, senses, ...parseNotes(input) };
}

/** 외부에서 온 후보 중 쓸 수 있는 것만 남긴다. 표기와 읽기가 같은 후보는 한 단어로 묶고 뜻을 모은다. */
export function cleanCandidates(list: RawCandidate[], max = 8): Candidate[] {
  const found = new Map<string, Candidate>();
  for (const { term: rawTerm, reading: rawReading, senses: raw, note } of list) {
    try {
      const usable = raw.flatMap((s) => {
        try {
          return [parseSense(s, str(rawTerm))];
        } catch {
          return [];
        }
      });
      if (!usable.length) continue;
      const { term, reading } = parseNewWord({ term: rawTerm, reading: rawReading, senses: usable.slice(0, MAX_SENSES) });
      const key = `${term}\n${reading}`;
      const same = found.get(key);
      if (!same && found.size === max) continue;
      const senses = uniqueSenses([...(same?.senses ?? []), ...usable]).slice(0, MAX_SENSES);
      const shown = same?.note ?? note;
      found.set(key, { term, reading, meaningKo: senses[0].meaningKo, pos: senses[0].pos, senses, ...(shown ? { note: shown } : {}) });
    } catch {
      // 읽기가 없거나 형식이 다른 후보는 버린다.
    }
  }
  return [...found.values()];
}
