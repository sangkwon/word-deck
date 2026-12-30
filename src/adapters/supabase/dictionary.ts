import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/core/errors";
import { STUDY_LANG } from "@/core/lang";
import type { StudyDictionary } from "@/core/ports";
import { isKana, toHiragana } from "@/core/text";
import type { Sense } from "@/core/types";

type Row = { entry: number; term: string; reading: string; senses: Sense[] };

/** 한 번에 보여 줄 단어 수 */
const MAX_WORDS = 5;

/** 학습 언어로 찾는 사전. 가나는 읽기로, 한자가 섞인 말은 표기로 찾는다. */
export const supabaseDictionary = (db: SupabaseClient): StudyDictionary => {
  /** 흔한 순서로 읽는다. 한 단어가 표기마다 한 행씩이라 보여 줄 단어 수보다 넉넉히 읽는다. */
  const read = async (query: string, match: "is" | "startsWith", limit: number) => {
    const byReading = isKana(query);
    const column = byReading ? "reading" : "term";
    const value = byReading ? toHiragana(query) : query;
    const rows = db.from("dictionary").select("entry, term, reading, senses").eq("lang", STUDY_LANG);
    const { data, error } = await (match === "is" ? rows.eq(column, value) : rows.like(column, `${value}%`))
      .order("rank", { ascending: false })
      .order("id")
      .limit(limit)
      .overrideTypes<Row[], { merge: false }>();
    if (error) console.warn("사전 표를 읽지 못함", error.message);
    if (error) throw new AppError("unavailable", `사전 표를 읽지 못함: ${error.message}`, { cause: error });
    return data;
  };

  /** 한 단어는 한 번만 */
  const pick = (data: Row[], query: string, max: number) => {
    // 한 단어의 여러 표기 가운데 찾은 말과 똑같은 것, 없으면 가장 흔한 것을 쓴다.
    const words = new Map<number, Row>();
    for (const row of data) {
      const chosen = words.get(row.entry);
      if (!chosen || (row.term === query && chosen.term !== query)) words.set(row.entry, row);
    }
    return [...words.values()].slice(0, max).map(({ term, reading, senses }) => ({ term, reading, senses }));
  };

  return {
    search: async (query) => pick(await read(query, "is", 100), query, MAX_WORDS),
    suggest: async (prefix, max) => pick(await read(prefix, "startsWith", max * 5), prefix, max),
  };
};
