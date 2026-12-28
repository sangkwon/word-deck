import { AppError } from "../errors";
import type { Repository } from "../ports";
import type { Word, WordEdit } from "../types";
import { parseWordEdit } from "./validate";

/** 단어를 고친다. 보내지 않은 항목은 그대로 둔다. 일본어가 바뀌면 예문은 다른 단어의 것이므로 지운다. */
export async function editWord(id: string, input: { [K in keyof WordEdit]?: unknown }, repo: Pick<Repository, "getWord" | "editWord">): Promise<Word> {
  const word = await repo.getWord(id);
  if (!word) throw new AppError("not_found");
  // 뜻이 하나뿐이던 예전 화면은 meaningKo만 보낸다. 그때는 대표 뜻만 바꾼다.
  const [first, ...rest] = word.senses;
  const senses = input.senses ?? ("meaningKo" in input ? [{ ...first, meaningKo: input.meaningKo }, ...rest] : word.senses);
  const edit = parseWordEdit({ ...word, ...input, senses });
  // 만드는 중인 예문이 바꾼 단어에 붙지 않게 한다.
  if (edit.term !== word.term && word.examplesStatus === "making") throw new AppError("invalid_input", "예문을 만드는 중입니다. 끝난 뒤에 일본어를 바꿔 주세요.");
  // 예문이 있는데 pending이면 지난번에 예문을 지우다 실패한 것이다.
  const stale = word.examplesStatus === "pending" && word.examples.length > 0;
  await repo.editWord(id, edit, edit.term !== word.term || stale);
  const saved = await repo.getWord(id);
  if (!saved) throw new AppError("not_found");
  return saved;
}
