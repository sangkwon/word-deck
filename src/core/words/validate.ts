import { AppError } from "../errors";
import { hasHangul, isKana, normalizeInput, toHiragana } from "../text";
import { POS, type Candidate, type NewWord, type Pos, type WordEdit, type WordNotes, type WordSource } from "../types";

export const MAX_QUERY = 40;
export const MAX_MEANING = 100;
export const MAX_MEMO = 500;
const SOURCES: readonly WordSource[] = ["krdict", "gemini", "manual"];

type Loose = { [K in keyof NewWord]?: unknown };
const str = (v: unknown) => (typeof v === "string" ? normalizeInput(v) : "");

/** 저장할 단어를 다듬는다. 문제가 있으면 화면에 그대로 보여 줄 문구로 알린다. */
export function parseNewWord(input: Loose): NewWord {
  const term = str(input.term);
  const meaningKo = str(input.meaningKo);
  const reading = toHiragana(str(input.reading) || (isKana(term) ? term : ""));

  if (!term || term.length > MAX_QUERY || hasHangul(term)) throw new AppError("invalid_input", "일본어 단어를 확인해 주세요.");
  if (!meaningKo || meaningKo.length > MAX_MEANING) throw new AppError("invalid_input", "뜻을 입력해 주세요.");
  if (!isKana(reading) || reading.length > MAX_QUERY) throw new AppError("invalid_input", "읽기를 히라가나로 입력해 주세요.");

  return {
    term,
    reading,
    meaningKo,
    pos: POS.includes(input.pos as Pos) ? (input.pos as Pos) : "other",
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
  const { term, reading, meaningKo } = parseNewWord(input);
  return { term, reading, meaningKo, ...parseNotes(input) };
}

/** 외부에서 온 후보 중 쓸 수 있는 것만 남기고 중복을 없앤다. */
export function cleanCandidates(list: Candidate[], max = 8): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of list) {
    try {
      const { term, reading, meaningKo, pos } = parseNewWord(c);
      const key = `${term}\n${reading}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ term, reading, meaningKo, pos, ...(c.note ? { note: c.note } : {}) });
    } catch {
      // 읽기가 없거나 형식이 다른 후보는 버린다.
    }
    if (out.length === max) break;
  }
  return out;
}
