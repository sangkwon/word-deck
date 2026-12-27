import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/core/errors";
import { STUDY_LANG } from "@/core/lang";
import type { CachedLookup, MeteredService, Repository, UsageMeter } from "@/core/ports";
import type { Example, ExamplesStatus, NewExample, Pos, Segment, Word, WordSource } from "@/core/types";
import { currentUserId } from "./client";

const BUCKET = "example-audio";
const WORD_COLUMNS = "id, lang, term, reading, meaning_ko, pos, source, examples_status, hidden_at, pronunciation_ko, memo, created_at";
const EXAMPLE_COLUMNS = "id, text, meaning_ko, segments, target_start, target_end, is_base_form, audio_path, created_at";

type ExampleRow = {
  id: string;
  text: string;
  meaning_ko: string;
  segments: Segment[];
  target_start: number;
  target_end: number;
  is_base_form: boolean;
  audio_path: string | null;
  created_at: string;
};
type WordRow = {
  id: string;
  lang: string;
  term: string;
  reading: string;
  meaning_ko: string;
  pos: Pos;
  source: WordSource;
  examples_status: ExamplesStatus;
  hidden_at: string | null;
  pronunciation_ko: string;
  memo: string;
  created_at: string;
  examples?: ExampleRow[];
};

const toExample = (r: ExampleRow): Example => ({
  id: r.id,
  text: r.text,
  meaningKo: r.meaning_ko,
  segments: r.segments,
  targetStart: r.target_start,
  targetEnd: r.target_end,
  isBaseForm: r.is_base_form,
  hasAudio: r.audio_path !== null,
});

const toWord = (r: WordRow): Word => ({
  id: r.id,
  lang: r.lang,
  term: r.term,
  reading: r.reading,
  meaningKo: r.meaning_ko,
  pos: r.pos,
  source: r.source,
  examplesStatus: r.examples_status,
  hidden: r.hidden_at !== null,
  pronunciationKo: r.pronunciation_ko,
  memo: r.memo,
  createdAt: r.created_at,
  examples: (r.examples ?? []).map(toExample),
});

type Result<T> = { data: T; error: { code?: string; message: string } | null };

async function run<T>(query: PromiseLike<Result<T>>): Promise<T> {
  let res: Result<T>;
  try {
    res = await query;
  } catch (cause) {
    throw new AppError("db_unavailable", undefined, { cause });
  }
  if (!res.error) return res.data;
  if (res.error.code === "23505") throw new AppError("duplicate");
  if (res.error.code === "23503") throw new AppError("not_found");
  throw new AppError("db_unavailable", res.error.message, { cause: res.error });
}

export function supabaseRepository(db: SupabaseClient): Repository {
  const user_id = currentUserId();
  // 로그인 전에는 user_id가 빈 행만, 로그인 뒤에는 본인 행만 다룬다.
  const words = () =>
    db.from("words").select(`${WORD_COLUMNS}, examples (${EXAMPLE_COLUMNS})`).filter("user_id", user_id ? "eq" : "is", user_id);

  return {
    async listWords() {
      const rows = await run(
        words().eq("lang", STUDY_LANG).order("created_at", { ascending: false }).order("created_at", { referencedTable: "examples" }).overrideTypes<WordRow[], { merge: false }>(),
      );
      return (rows ?? []).map(toWord);
    },
    async getWord(id) {
      const row = await run(words().eq("id", id).maybeSingle().overrideTypes<WordRow, { merge: false }>());
      return row && toWord(row);
    },
    async addWord(w) {
      const row = await run(
        db
          .from("words")
          .insert({ user_id, lang: STUDY_LANG, term: w.term, reading: w.reading, meaning_ko: w.meaningKo, pos: w.pos, source: w.source })
          .select(WORD_COLUMNS)
          .single()
          .overrideTypes<WordRow, { merge: false }>(),
      );
      return toWord(row!);
    },
    async deleteWord(id) {
      const rows = await run(db.from("examples").select("audio_path").eq("word_id", id).not("audio_path", "is", null));
      await run(db.from("words").delete().eq("id", id).filter("user_id", user_id ? "eq" : "is", user_id));
      const paths = (rows ?? []).map((r) => r.audio_path as string);
      // 파일 정리는 실패해도 단어 삭제를 되돌리지 않는다.
      if (paths.length) await db.storage.from(BUCKET).remove(paths).catch(() => {});
    },
    async setHidden(id, hidden) {
      await run(
        db.from("words").update({ hidden_at: hidden ? new Date().toISOString() : null }).eq("id", id).filter("user_id", user_id ? "eq" : "is", user_id),
      );
    },
    async setNotes(id, { pronunciationKo, memo }) {
      await run(db.from("words").update({ pronunciation_ko: pronunciationKo, memo }).eq("id", id).filter("user_id", user_id ? "eq" : "is", user_id));
    },
    async fillMemo(id, memo) {
      const mine = () => db.from("words").update({ memo }).eq("id", id).filter("user_id", user_id ? "eq" : "is", user_id);
      const filled = await run(mine().eq("memo", "").select("memo"));
      if (filled?.length) return memo;
      // 만드는 사이에 직접 적은 메모가 있으면 그것을 돌려준다.
      return (await this.getWord(id))?.memo ?? "";
    },
    async saveExamples(wordId, examples: NewExample[]) {
      const rows = await run(
        db
          .from("examples")
          .insert(
            examples.map((e) => ({
              user_id,
              word_id: wordId,
              text: e.text,
              meaning_ko: e.meaningKo,
              segments: e.segments,
              target_start: e.targetStart,
              target_end: e.targetEnd,
              is_base_form: e.isBaseForm,
            })),
          )
          .select(EXAMPLE_COLUMNS)
          .overrideTypes<ExampleRow[], { merge: false }>(),
      );
      await this.setExamplesStatus(wordId, "ready");
      return (rows ?? []).map(toExample);
    },
    async setExamplesStatus(wordId, examples_status) {
      await run(db.from("words").update({ examples_status }).eq("id", wordId));
    },
    async getExample(id) {
      const row = await run(
        db.from("examples").select(EXAMPLE_COLUMNS).eq("id", id).filter("user_id", user_id ? "eq" : "is", user_id).maybeSingle().overrideTypes<ExampleRow, { merge: false }>(),
      );
      return row && toExample(row);
    },
    async loadAudio(exampleId) {
      const row = await run(db.from("examples").select("audio_path").eq("id", exampleId).maybeSingle());
      if (!row?.audio_path) return null;
      const { data } = await db.storage.from(BUCKET).download(row.audio_path);
      return data && new Uint8Array(await data.arrayBuffer());
    },
    async saveAudio(exampleId, wav) {
      const audio_path = `${exampleId}.wav`;
      const { error } = await db.storage.from(BUCKET).upload(audio_path, wav, { contentType: "audio/wav", upsert: true });
      if (error) throw new AppError("db_unavailable", error.message, { cause: error });
      await run(db.from("examples").update({ audio_path }).eq("id", exampleId));
    },
    async addQuizAttempt(a) {
      await run(
        db.from("quiz_attempts").insert({ user_id, kind: a.kind, word_id: a.wordId, example_id: a.exampleId, chosen_word_id: a.chosenWordId, correct: a.correct }),
      );
    },
    async addReadingAttempt(example_id, result) {
      await run(db.from("reading_attempts").insert({ user_id, example_id, provider: result.provider, model: result.model, result }));
    },
    async getLookup(query) {
      const row = await run(db.from("lookup_cache").select("candidates, source").eq("lang", STUDY_LANG).eq("query", query).maybeSingle());
      return row as CachedLookup | null;
    },
    async saveLookup(query, { candidates, source }) {
      await run(db.from("lookup_cache").upsert({ lang: STUDY_LANG, query, candidates, source }));
    },
  };
}

export function supabaseUsageMeter(db: SupabaseClient, limits: Record<MeteredService, number>): UsageMeter {
  return {
    async consume(service) {
      const ok = await run(db.rpc("consume_api_call", { p_service: service, p_limit: limits[service] }));
      if (!ok) throw new AppError("rate_limited");
    },
  };
}
