import { settledKana } from "../kana-input";
import type { StudyDictionary } from "../ports";
import { detectInputLang, normalizeInput } from "../text";
import type { Candidate } from "../types";
import { cleanCandidates, MAX_QUERY } from "./validate";

/** 한 번에 보여 줄 후보 수 */
export const MAX_SUGGESTIONS = 6;

/**
 * 치는 중인 글에서 후보를 찾을 앞글자. 학습 언어가 아니면 빈 문자열이다.
 * 글자와 숫자가 아닌 것(%, * 따위)은 사전에서 다른 뜻으로 읽힐 수 있어 찾지 않는다.
 */
export function suggestPrefix(input: string): string {
  const prefix = settledKana(normalizeInput(input));
  return prefix.length <= MAX_QUERY && detectInputLang(prefix) === "study" && /^[\p{L}\p{M}\p{N}ー・]+$/u.test(prefix) ? prefix : "";
}

/** 앞글자가 같은 단어를 흔한 순서로 찾는다. 우리 사전만 보고, 생성 모델은 부르지 않는다. */
export async function suggestWords(input: string, dictionary: StudyDictionary | null): Promise<Candidate[]> {
  const prefix = suggestPrefix(input);
  return prefix && dictionary ? cleanCandidates(await dictionary.suggest(prefix, MAX_SUGGESTIONS), MAX_SUGGESTIONS) : [];
}
