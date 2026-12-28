import { AppError } from "../errors";
import type { RawExample, Repository, UsageMeter, WordGenerator } from "../ports";
import { hasHangul, isKana, readingFits, stripPunctuation, toHiragana } from "../text";
import type { Example, NewExample, Word } from "../types";

export const EXAMPLES_PER_WORD = 2;

/** 한자 옆에 덧붙인 읽기를 지운다. 明日(あした)は → 明日は */
const dropReadings = (s: string) => s.replace(/[(（][\u3041-\u30ff]+[)）]/g, "");

/** 형식을 확인하고, 뜻이 분명한 작은 어긋남은 고친다. 쓸 수 없는 예문이면 이유를 돌려준다. */
export function checkExample(raw: RawExample, term: string): NewExample | { reason: string } {
  const meaningKo = raw.meaningKo.trim();
  const segments = raw.segments
    .map((s) => ({ text: dropReadings(s.text).trim(), reading: toHiragana(stripPunctuation(s.reading)) }))
    .filter((s) => s.text);
  // 구두점이나 공백만 다르면 조각을 이은 글을 문장으로 쓴다.
  const text = segments.map((s) => s.text).join("");

  if (!text || text.length > 80 || /[()（）]/.test(text) || hasHangul(text) || !meaningKo) return { reason: "문장" };
  if (stripPunctuation(text) !== stripPunctuation(dropReadings(raw.text))) return { reason: "조각이 문장과 다름" };
  // 소리 나는 글자가 있는 조각에는 가나 읽기가 있어야 비교할 수 있다.
  const bad = segments.find((s) => stripPunctuation(s.text) && (!isKana(s.reading) || !readingFits(s.text, s.reading)));
  if (bad) return { reason: `읽기 ${bad.text}:${bad.reading}` };

  const target = [dropReadings(raw.targetText).trim(), term].find((t) => t && text.includes(t));
  if (!target) return { reason: `단어 없음 ${raw.targetText}` };
  const targetStart = text.indexOf(target);
  return { text, meaningKo, segments, targetStart, targetEnd: targetStart + target.length, isBaseForm: target === term };
}

type Deps = {
  repo: Pick<Repository, "getWord" | "startExamples" | "saveExamples" | "setExamplesStatus">;
  usage: UsageMeter;
  generator: WordGenerator | null;
};

/** 예문을 만들어 저장한다. 형식이 틀리면 한 번만 다시 만든다. 실패해도 단어는 남는다. 이미 만드는 중이면 AppError("in_progress") */
export async function createExamples({ id }: Pick<Word, "id">, { repo, usage, generator }: Deps): Promise<Example[]> {
  if (!(await repo.startExamples(id))) throw new AppError("in_progress");
  try {
    // 앞선 요청이 방금 끝냈을 수 있으므로, 시작 표시를 한 뒤에 읽는다.
    const word = await repo.getWord(id);
    if (!word) throw new AppError("not_found");
    if (word.examples.length) {
      await repo.setExamplesStatus(id, "ready");
      return word.examples;
    }
    if (!generator) throw new AppError("not_configured");
    const good = new Map<string, NewExample>();
    for (let attempt = 0; attempt < 2 && good.size < EXAMPLES_PER_WORD; attempt++) {
      await usage.consume("gemini_text");
      for (const raw of await generator.makeExamples(word, EXAMPLES_PER_WORD)) {
        const ok = checkExample(raw, word.term);
        if ("reason" in ok) console.warn(`예문 버림 (${ok.reason})`, raw.text.slice(0, 80));
        else if (good.size < EXAMPLES_PER_WORD) good.set(ok.text, ok);
      }
    }
    if (!good.size) throw new AppError("unavailable", "예문을 만들지 못했습니다.");
    return await repo.saveExamples(id, [...good.values()]);
  } catch (e) {
    await repo.setExamplesStatus(id, "failed").catch(() => {});
    throw e;
  }
}
