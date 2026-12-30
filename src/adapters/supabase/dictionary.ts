import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/core/errors";
import { STUDY_LANG } from "@/core/lang";
import type { Dictionary } from "@/core/ports";
import { isKana, toHiragana } from "@/core/text";
import type { Sense } from "@/core/types";

type Row = { entry: number; term: string; reading: string; senses: Sense[] };

/** 한 번에 보여 줄 단어 수 */
const MAX_WORDS = 5;

/** 학습 언어로 찾는 사전. 가나는 읽기로, 한자가 섞인 말은 표기로 찾는다. */
export const supabaseDictionary = (db: SupabaseClient): Dictionary => ({
  async search(query) {
    const byReading = isKana(query);
    const { data, error } = await db
      .from("dictionary")
      .select("entry, term, reading, senses")
      .eq("lang", STUDY_LANG)
      .eq(byReading ? "reading" : "term", byReading ? toHiragana(query) : query)
      .order("rank", { ascending: false })
      .order("id")
      .limit(100)
      .overrideTypes<Row[], { merge: false }>();
    if (error) console.warn("사전 표를 읽지 못함", error.message);
    if (error) throw new AppError("unavailable", `사전 표를 읽지 못함: ${error.message}`, { cause: error });

    // 한 단어의 여러 표기 가운데 찾은 말과 똑같은 것, 없으면 가장 흔한 것을 쓴다.
    const words = new Map<number, Row>();
    for (const row of data) {
      const chosen = words.get(row.entry);
      if (!chosen || (row.term === query && chosen.term !== query)) words.set(row.entry, row);
    }
    return [...words.values()].slice(0, MAX_WORDS).map(({ term, reading, senses }) => ({ term, reading, senses }));
  },
});
