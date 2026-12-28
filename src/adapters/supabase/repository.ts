import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CONSENT_VERSION, type ConsentKind } from "@/core/consent";
import { AppError } from "@/core/errors";
import { STUDY_LANG } from "@/core/lang";
import type { Accounts, CachedLookup, Consents, MeteredService, Repository, UsageMeter } from "@/core/ports";
import type { Example, ExamplesStatus, NewExample, Pos, Segment, Sense, Word, WordSource } from "@/core/types";

const BUCKET = "example-audio";
const WORD_COLUMNS = "id, lang, term, reading, meaning_ko, pos, senses, source, examples_status, examples_started_at, hidden_at, pronunciation_ko, memo, created_at";
/** 예문 라우트의 maxDuration(120초)보다 길어야 한다. 이보다 오래된 시작 표시는 서버가 도중에 멈춘 것이다. */
const MAKING_LIMIT = 150_000;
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
  senses: Sense[];
  source: WordSource;
  examples_status: Exclude<ExamplesStatus, "making">;
  examples_started_at: string | null;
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
  senses: r.senses?.length ? r.senses : [{ meaningKo: r.meaning_ko, pos: r.pos }],
  source: r.source,
  examplesStatus: r.examples_started_at && Date.parse(r.examples_started_at) > Date.now() - MAKING_LIMIT ? "making" : r.examples_status,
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

/** 이 사용자의 행만 다룬다. 비밀 키는 RLS를 거치지 않으므로 모든 요청에 user_id를 넣어야 한다. */
export function supabaseRepository(db: SupabaseClient, user_id: string): Repository {
  const words = () =>
    db.from("words").select(`${WORD_COLUMNS}, examples (${EXAMPLE_COLUMNS})`).eq("user_id", user_id);
  const exampleRow = (word_id: string, e: NewExample) => ({
    user_id,
    word_id,
    text: e.text,
    meaning_ko: e.meaningKo,
    segments: e.segments,
    target_start: e.targetStart,
    target_end: e.targetEnd,
    is_base_form: e.isBaseForm,
  });
  const audioPaths = async (wordId: string) => {
    const rows = await run(db.from("examples").select("audio_path").eq("word_id", wordId).eq("user_id", user_id).not("audio_path", "is", null));
    return (rows ?? []).map((r) => r.audio_path as string);
  };
  /** 파일 정리는 실패해도 이미 지운 행을 되돌리지 않는다. */
  const removeAudio = async (paths: string[]) => {
    if (paths.length) await db.storage.from(BUCKET).remove(paths).catch(() => {});
  };
  /** 단어 음성은 사용자마다 한 폴더에 두고, DB에는 적지 않는다. 읽기나 목소리가 바뀌면 이름도 바뀐다. */
  const wordFolder = `words/${user_id}`;
  const wordAudioPath = (wordId: string, version: string) =>
    `${wordFolder}/${wordId}-${createHash("sha256").update(version).digest("hex").slice(0, 16)}.mp3`;
  const wordAudioPaths = async (wordId = "") => {
    const { data, error } = await db.storage.from(BUCKET).list(wordFolder, { limit: 100, search: wordId });
    if (error) throw new AppError("db_unavailable", error.message, { cause: error });
    return data.map((f) => `${wordFolder}/${f.name}`);
  };
  const removeWordAudio = async (wordId: string) => removeAudio(await wordAudioPaths(wordId).catch(() => []));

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
          .insert({ user_id, lang: STUDY_LANG, term: w.term, reading: w.reading, meaning_ko: w.meaningKo, pos: w.pos, senses: w.senses, source: w.source })
          .select(WORD_COLUMNS)
          .single()
          .overrideTypes<WordRow, { merge: false }>(),
      );
      return toWord(row!);
    },
    async deleteWord(id) {
      const paths = await audioPaths(id);
      await run(db.from("words").delete().eq("id", id).eq("user_id", user_id));
      await Promise.all([removeAudio(paths), removeWordAudio(id)]);
    },
    async setHidden(id, hidden) {
      await run(
        db.from("words").update({ hidden_at: hidden ? new Date().toISOString() : null }).eq("id", id).eq("user_id", user_id),
      );
    },
    async editWord(id, { term, reading, meaningKo, pos, senses, pronunciationKo, memo }, dropExamples) {
      const change = { term, reading, meaning_ko: meaningKo, pos, senses, pronunciation_ko: pronunciationKo, memo };
      await run(
        db.from("words").update(dropExamples ? { ...change, examples_status: "pending" } : change).eq("id", id).eq("user_id", user_id),
      );
      if (!dropExamples) return;
      const paths = await audioPaths(id);
      await run(db.from("examples").delete().eq("word_id", id).eq("user_id", user_id));
      await Promise.all([removeAudio(paths), removeWordAudio(id)]);
    },
    async importWords(list) {
      const keyOf = (w: { term: string; reading: string }) => `${w.term}\n${w.reading}`;
      const added = await run(
        db
          .from("words")
          .upsert(
            list.map((w) => ({
              user_id,
              lang: STUDY_LANG,
              term: w.term,
              reading: w.reading,
              meaning_ko: w.meaningKo,
              pos: w.pos,
              senses: w.senses,
              source: w.source,
              hidden_at: w.hidden ? new Date().toISOString() : null,
              pronunciation_ko: w.pronunciationKo,
              memo: w.memo,
              created_at: w.createdAt,
            })),
            { onConflict: "user_id,lang,term,reading", ignoreDuplicates: true },
          )
          .select("id, term, reading"),
      );
      if (!added?.length) return 0;
      const examples = new Map(list.map((w) => [keyOf(w), w.examples]));
      const rows = added.flatMap((w) => (examples.get(keyOf(w)) ?? []).map((e) => exampleRow(w.id, e)));
      if (rows.length) {
        try {
          await run(db.from("examples").insert(rows));
          await run(
            db.from("words").update({ examples_status: "ready" }).in("id", [...new Set(rows.map((r) => r.word_id))]).eq("user_id", user_id),
          );
        } catch (e) {
          // 단어만 남으면 다시 가져올 때 건너뛰므로, 넣은 단어를 되돌린다.
          await run(db.from("words").delete().in("id", added.map((w) => w.id)).eq("user_id", user_id)).catch(() => {});
          throw e;
        }
      }
      return added.length;
    },
    async fillMemo(id, memo) {
      const mine = () => db.from("words").update({ memo }).eq("id", id).eq("user_id", user_id);
      const filled = await run(mine().eq("memo", "").select("memo"));
      if (filled?.length) return memo;
      // 만드는 사이에 직접 적은 메모가 있으면 그것을 돌려준다.
      return (await this.getWord(id))?.memo ?? "";
    },
    async saveExamples(wordId, examples: NewExample[]) {
      const rows = await run(
        db
          .from("examples")
          .insert(examples.map((e) => exampleRow(wordId, e)))
          .select(EXAMPLE_COLUMNS)
          .overrideTypes<ExampleRow[], { merge: false }>(),
      );
      await this.setExamplesStatus(wordId, "ready");
      return (rows ?? []).map(toExample);
    },
    async startExamples(wordId) {
      // 조건과 표시를 한 요청으로 보내, 동시에 눌러도 한쪽만 시작하게 한다.
      const started = await run(
        db
          .from("words")
          .update({ examples_started_at: new Date().toISOString() })
          .eq("id", wordId)
          .eq("user_id", user_id)
          .or(`examples_started_at.is.null,examples_started_at.lt.${new Date(Date.now() - MAKING_LIMIT).toISOString()}`)
          .select("id"),
      );
      return !!started?.length;
    },
    async setExamplesStatus(wordId, examples_status) {
      await run(db.from("words").update({ examples_status, examples_started_at: null }).eq("id", wordId).eq("user_id", user_id));
    },
    async getExample(id) {
      const row = await run(
        db.from("examples").select(EXAMPLE_COLUMNS).eq("id", id).eq("user_id", user_id).maybeSingle().overrideTypes<ExampleRow, { merge: false }>(),
      );
      return row && toExample(row);
    },
    async loadAudio(exampleId) {
      const row = await run(db.from("examples").select("audio_path").eq("id", exampleId).eq("user_id", user_id).maybeSingle());
      if (!row?.audio_path) return null;
      const { data } = await db.storage.from(BUCKET).download(row.audio_path);
      return data && new Uint8Array(await data.arrayBuffer());
    },
    async saveAudio(exampleId, wav) {
      const audio_path = `${exampleId}.wav`;
      const { error } = await db.storage.from(BUCKET).upload(audio_path, wav, { contentType: "audio/wav", upsert: true });
      if (error) throw new AppError("db_unavailable", error.message, { cause: error });
      await run(db.from("examples").update({ audio_path }).eq("id", exampleId).eq("user_id", user_id));
    },
    async loadWordAudio(wordId, version) {
      const { data } = await db.storage.from(BUCKET).download(wordAudioPath(wordId, version));
      return data && new Uint8Array(await data.arrayBuffer());
    },
    async saveWordAudio(wordId, version, audio) {
      const { error } = await db.storage.from(BUCKET).upload(wordAudioPath(wordId, version), audio, { contentType: "audio/mpeg", upsert: true });
      if (error) throw new AppError("db_unavailable", error.message, { cause: error });
    },
    async addQuizAttempt(a) {
      // 비밀 키는 남의 단어에도 기록을 붙일 수 있으므로, 내 것인지 먼저 본다.
      const ids = [...new Set([a.wordId, a.chosenWordId])];
      const owned = await run(db.from("words").select("id").in("id", ids).eq("user_id", user_id));
      if (owned?.length !== ids.length || (a.exampleId && !(await this.getExample(a.exampleId)))) throw new AppError("not_found");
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
    async deleteEverything() {
      // 행을 먼저 지우면 파일 이름을 잃는다. 파일을 지운 뒤에 행을 지운다.
      for (;;) {
        const rows = await run(db.from("examples").select("id, audio_path").eq("user_id", user_id).not("audio_path", "is", null).limit(100));
        if (!rows?.length) break;
        const { error } = await db.storage.from(BUCKET).remove(rows.map((r) => r.audio_path as string));
        if (error) throw new AppError("db_unavailable", error.message, { cause: error });
        await run(db.from("examples").update({ audio_path: null }).in("id", rows.map((r) => r.id)).eq("user_id", user_id));
      }
      for (;;) {
        const paths = await wordAudioPaths();
        if (!paths.length) break;
        const { error } = await db.storage.from(BUCKET).remove(paths);
        if (error) throw new AppError("db_unavailable", error.message, { cause: error });
      }
      for (const table of ["quiz_attempts", "reading_attempts", "examples", "words"]) await run(db.from(table).delete().eq("user_id", user_id));
    },
  };
}

export const supabaseConsents = (db: SupabaseClient): Consents => ({
  async list(user_id) {
    const rows = await run(db.from("consents").select("kind").eq("user_id", user_id).eq("version", CONSENT_VERSION));
    return (rows ?? []).map((r) => r.kind as ConsentKind);
  },
  async ever(user_id) {
    return !!(await run(db.from("consents").select("kind").eq("user_id", user_id).limit(1)))?.length;
  },
  async save(user_id, kind) {
    await run(db.from("consents").upsert({ user_id, kind, version: CONSENT_VERSION }, { onConflict: "user_id,kind,version", ignoreDuplicates: true }));
  },
  async withdraw(user_id, kind) {
    await run(db.from("consents").delete().eq("user_id", user_id).eq("kind", kind));
  },
});

export const supabaseAccounts = (db: SupabaseClient): Accounts => ({
  async delete(userId) {
    const { error } = await db.auth.admin.deleteUser(userId);
    if (error && error.code !== "user_not_found") throw new AppError("unavailable", error.message, { cause: error });
  },
});

export function supabaseUsageMeter(db: SupabaseClient, limits: Record<MeteredService, number>): UsageMeter {
  return {
    async consume(service) {
      const ok = await run(db.rpc("consume_api_call", { p_service: service, p_limit: limits[service] }));
      if (!ok) throw new AppError("rate_limited");
    },
  };
}
