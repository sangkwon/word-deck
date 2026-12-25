import { AppError } from "../errors";
import type { RawExample, Repository, UsageMeter, WordGenerator } from "../ports";
import { hasHangul, isKana, readingFits, stripPunctuation, toHiragana } from "../text";
import type { Example, NewExample, Word } from "../types";

export const EXAMPLES_PER_WORD = 2;

/** 조각과 단어 위치가 맞는 예문만 통과시킨다. 맞지 않으면 null */
export function checkExample(raw: RawExample, term: string): NewExample | null {
  const text = raw.text.trim();
  const meaningKo = raw.meaningKo.trim();
  const segments = raw.segments.map((s) => ({ text: s.text, reading: toHiragana(stripPunctuation(s.reading)) }));

  // 괄호는 한자 옆에 읽기를 적어 넣은 문장이다: 明日(あした)は
  if (!text || text.length > 80 || /[()（）]/.test(text) || hasHangul(text) || !meaningKo) return null;
  if (segments.map((s) => s.text).join("") !== text) return null;
  // 소리 나는 글자가 있는 조각에는 가나 읽기가 있어야 비교할 수 있다.
  if (segments.some((s) => stripPunctuation(s.text) && (!isKana(s.reading) || !readingFits(s.text, s.reading)))) return null;

  const targetStart = raw.targetText ? text.indexOf(raw.targetText) : -1;
  if (targetStart < 0) return null;
  return {
    text,
    meaningKo,
    segments,
    targetStart,
    targetEnd: targetStart + raw.targetText.length,
    isBaseForm: raw.targetText === term,
  };
}

type Deps = {
  repo: Pick<Repository, "saveExamples" | "setExamplesStatus">;
  usage: UsageMeter;
  generator: WordGenerator | null;
};

/** 예문을 만들어 저장한다. 형식이 틀리면 한 번만 다시 만든다. 실패해도 단어는 남는다. */
export async function createExamples(word: Word, { repo, usage, generator }: Deps): Promise<Example[]> {
  if (word.examples.length) return word.examples;
  try {
    if (!generator) throw new AppError("not_configured");
    const good = new Map<string, NewExample>();
    for (let attempt = 0; attempt < 2 && good.size < EXAMPLES_PER_WORD; attempt++) {
      await usage.consume("gemini_text");
      for (const raw of await generator.makeExamples(word, EXAMPLES_PER_WORD)) {
        const ok = checkExample(raw, word.term);
        if (ok && good.size < EXAMPLES_PER_WORD) good.set(ok.text, ok);
      }
    }
    if (!good.size) throw new AppError("unavailable", "예문을 만들지 못했습니다.");
    return await repo.saveExamples(word.id, [...good.values()]);
  } catch (e) {
    await repo.setExamplesStatus(word.id, "failed").catch(() => {});
    throw e;
  }
}
