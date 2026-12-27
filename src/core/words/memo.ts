import { AppError } from "../errors";
import type { Repository, UsageMeter, WordGenerator } from "../ports";
import { kanaToHangul } from "../pronunciation-ko";
import type { Word } from "../types";
import { MAX_MEMO } from "./validate";

/** 메모 속 일본어의 읽기에 한글 발음을 붙인다. 旅 (たび) → 旅 (たび, 타비), また (また) → また (마타) */
export const withHangul = (memo: string) =>
  memo.replace(/([^\s:,.=()（）]*)\s*[(（]([\u3041-\u30ff]+)[)）]/g, (_, term: string, reading: string) => {
    const hangul = kanaToHangul(reading, term || reading);
    return `${term}${term && " "}(${term === reading ? "" : `${reading}, `}${hangul})`;
  });

type Deps = {
  repo: Pick<Repository, "fillMemo">;
  usage: UsageMeter;
  generator: WordGenerator | null;
};

/** 비어 있는 메모를 채운다. 적어 둔 메모는 바꾸지 않는다. 덧붙일 말이 없으면 빈 메모로 남는다. */
export async function createMemo(word: Word, { repo, usage, generator }: Deps): Promise<string> {
  if (word.memo) return word.memo;
  if (!generator) throw new AppError("not_configured");
  await usage.consume("gemini_text");
  const memo = withHangul((await generator.makeMemo(word)).trim());
  if (memo.length > MAX_MEMO) throw new AppError("unavailable", "메모가 너무 깁니다.");
  return memo ? repo.fillMemo(word.id, memo) : "";
}
