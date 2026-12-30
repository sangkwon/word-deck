import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { projectOrigin } from "@/adapters/supabase/client";
import { supabaseDictionary } from "@/adapters/supabase/dictionary";
import { supabaseAccounts, supabaseRepository } from "@/adapters/supabase/repository";
import { guestWords, isSample } from "@/core/samples";
import { signedIn } from "@/server/services";

it.each(["https://abc.supabase.co", "https://abc.supabase.co/", "https://abc.supabase.co/rest/v1/", " https://abc.supabase.co/rest/v1 "])("프로젝트 주소만 쓴다: %s", (url) =>
  expect(projectOrigin(url)).toBe("https://abc.supabase.co"),
);

it("단어장의 모든 요청에 사용자 id가 들어간다", async () => {
  const seen: { method: string; url: URL; body: string }[] = [];
  const db = createClient("https://abc.supabase.co", "secret", {
    global: {
      fetch: async (input, init) => {
        seen.push({ method: init?.method ?? "GET", url: new URL(String(input)), body: typeof init?.body === "string" ? init.body : "" });
        return Response.json([]);
      },
    },
  });
  const repo = supabaseRepository(db, "me");
  const example = { text: "塩", meaningKo: "소금", segments: [], targetStart: 0, targetEnd: 1, isBaseForm: true };
  const senses = [{ meaningKo: "소금", pos: "noun" as const }];
  const calls: Record<Exclude<keyof typeof repo, "getLookup" | "saveLookup" | "loadWordAudio" | "saveWordAudio">, () => Promise<unknown>> = {
    listWords: () => repo.listWords(),
    getWord: () => repo.getWord("w"),
    addWord: () => repo.addWord({ term: "塩", reading: "しお", meaningKo: "소금", pos: "noun", senses, source: "manual" }),
    deleteWord: () => repo.deleteWord("w"),
    setHidden: () => repo.setHidden("w", true),
    editWord: () => repo.editWord("w", { term: "塩", reading: "しお", meaningKo: "소금", pos: "noun", senses, pronunciationKo: "", memo: "" }, true),
    importWords: () =>
      repo.importWords([{ term: "塩", reading: "しお", meaningKo: "소금", pos: "noun", senses, source: "manual", hidden: false, pronunciationKo: "", memo: "", createdAt: "2026-12-27T00:00:00Z", examples: [example] }]),
    fillMemo: () => repo.fillMemo("w", "메모"),
    saveExamples: () => repo.saveExamples("w", [example]),
    startExamples: () => repo.startExamples("w"),
    setExamplesStatus: () => repo.setExamplesStatus("w", "ready"),
    getExample: () => repo.getExample("e"),
    loadAudio: () => repo.loadAudio("e"),
    saveAudio: () => repo.saveAudio("e", new Uint8Array(1)),
    addQuizAttempt: () => repo.addQuizAttempt({ kind: "text", wordId: "w", exampleId: null, chosenWordId: "w", correct: true }),
    addReadingAttempt: () => repo.addReadingAttempt("e", { status: "assessed", segments: [], provider: "p", model: "m" }),
    deleteEverything: () => repo.deleteEverything(),
  };
  for (const [name, call] of Object.entries(calls)) {
    seen.length = 0;
    await call().catch(() => {}); // 빈 답을 읽다가 나는 오류는 여기서 보지 않는다.
    const tables = seen.filter((r) => r.url.pathname.startsWith("/rest/"));
    expect(tables.length, name).toBeGreaterThan(0);
    for (const r of tables) {
      if (r.method === "POST") expect(r.body, name).toContain('"user_id":"me"');
      else expect(r.url.searchParams.get("user_id"), `${name} ${r.method}`).toBe("eq.me");
    }
  }
});

/** 요청을 차례로 적고, 정한 답을 준다. */
function fakeDb(answer: (method: string, url: URL) => unknown) {
  const log: string[] = [];
  const db = createClient("https://abc.supabase.co", "secret", {
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const method = init?.method ?? "GET";
        log.push(`${method} ${url.pathname.split("/").at(-1)}`);
        const body = answer(method, url);
        return body instanceof Response ? body : Response.json(body);
      },
    },
  });
  return { db, log };
}

it("탈퇴하면 음성 파일을 먼저 지우고, 남은 파일이 없을 때 행을 지운다", async () => {
  const pages = [[{ id: "a", audio_path: "a.wav" }], [{ id: "b", audio_path: "b.wav" }], []];
  const { db, log } = fakeDb((method) => (method === "GET" ? pages.shift() : []));
  await supabaseRepository(db, "me").deleteEverything();
  const page = ["GET examples", "DELETE example-audio", "PATCH examples"];
  expect(log).toEqual([...page, ...page, "GET examples", "DELETE quiz_attempts", "DELETE reading_attempts", "DELETE examples", "DELETE words"]);
});

it("음성 파일을 지우지 못하면 행을 남기고 멈춘다", async () => {
  const { db, log } = fakeDb((method, url) =>
    url.pathname.startsWith("/storage/") ? Response.json({ message: "x" }, { status: 500 }) : method === "GET" ? [{ id: "a", audio_path: "a.wav" }] : [],
  );
  await expect(supabaseRepository(db, "me").deleteEverything()).rejects.toMatchObject({ code: "db_unavailable" });
  expect(log).toEqual(["GET examples", "DELETE example-audio"]);
});

it("단어 음성은 사용자와 관계없이 읽기와 목소리로 찾는다", async () => {
  const paths: string[] = [];
  const { db } = fakeDb((_, url) => (paths.push(url.pathname), {}));
  await supabaseRepository(db, "me").saveWordAudio("しお", "Neural2-B", new Uint8Array(1));
  await supabaseRepository(db, "you").loadWordAudio("しお", "Neural2-B");
  await supabaseRepository(db, "me").loadWordAudio("えん", "Neural2-B");
  await supabaseRepository(db, "me").loadWordAudio("しお", "Neural2-C");
  const names = paths.map((p) => p.slice(p.indexOf("/word-audio/")));
  expect(names[0]).toMatch(/^\/word-audio\/Neural2-B\/[0-9a-f]{64}\.mp3$/);
  expect(names[1]).toBe(names[0]);
  expect(new Set(names).size).toBe(3);
});

it("이미 지워진 계정을 지우는 것은 성공으로 본다", async () => {
  const gone = fakeDb(() => Response.json({ code: 404, error_code: "user_not_found", msg: "User not found" }, { status: 404 }));
  await supabaseAccounts(gone.db).delete("11111111-1111-4111-8111-111111111111");
  const broken = fakeDb(() => Response.json({ code: 500, error_code: "unexpected_failure", msg: "x" }, { status: 500 }));
  await expect(supabaseAccounts(broken.db).delete("11111111-1111-4111-8111-111111111111")).rejects.toMatchObject({ code: "unavailable" });
});

it("예문을 만드는 중이면 다시 시작하지 않고, 멈춘 지 오래된 표시는 무시한다", async () => {
  const row = (ago: number) => ({ examples_status: "pending", examples_started_at: new Date(Date.now() - ago).toISOString(), hidden_at: null });
  const status = async (ago: number) => (await supabaseRepository(fakeDb(() => [row(ago)]).db, "me").listWords())[0].examplesStatus;
  expect(await status(120_000)).toBe("making");
  expect(await status(151_000)).toBe("pending");

  let filter = "";
  const start = (rows: unknown[]) =>
    supabaseRepository(fakeDb((_, url) => ((filter = url.searchParams.get("or") ?? ""), rows)).db, "me").startExamples("w");
  expect(await start([{ id: "w" }])).toBe(true);
  expect(await start([])).toBe(false);
  const limit = /^\(examples_started_at\.is\.null,examples_started_at\.lt\.(.+)\)$/.exec(filter)?.[1];
  expect(Math.abs(Date.now() - 150_000 - Date.parse(limit!))).toBeLessThan(5000);
});

it("뜻 칸이 생기기 전에 저장한 단어는 하나뿐인 뜻을 갖는다", async () => {
  const read = async (senses: unknown) => (await supabaseRepository(fakeDb(() => [{ meaning_ko: "소금", pos: "noun", senses, hidden_at: null }]).db, "me").listWords())[0].senses;
  expect(await read([])).toEqual([{ meaningKo: "소금", pos: "noun" }]);
  const two = [{ meaningKo: "소금", pos: "noun" }, { meaningKo: "소금기", pos: "noun" }];
  expect(await read(two)).toEqual(two);
});

it("남의 단어에는 퀴즈 기록을 남기지 못한다", async () => {
  const attempt = { kind: "text" as const, wordId: "mine", chosenWordId: "others", exampleId: null, correct: false };
  const { db, log } = fakeDb(() => [{ id: "mine" }]);
  await expect(supabaseRepository(db, "me").addQuizAttempt(attempt)).rejects.toMatchObject({ code: "not_found" });
  expect(log).toEqual(["GET words"]);
  await supabaseRepository(db, "me").addQuizAttempt({ ...attempt, chosenWordId: "mine", correct: true });
  expect(log.at(-1)).toBe("POST quiz_attempts");
});

afterEach(() => vi.unstubAllEnvs());
it("로그인을 설정하지 않은 배포는 열리지 않는다", async () => {
  vi.stubEnv("WORD_DECK_DEMO", "");
  vi.stubEnv("SUPABASE_URL", "https://abc.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const run = vi.fn();
  const res = await signedIn(run);
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ code: "not_configured" });
  expect(run).not.toHaveBeenCalled();
});

it("예시 단어는 8개이고 모두 예문이 있다", () => {
  expect(guestWords).toHaveLength(8);
  expect(guestWords.every((w) => isSample(w.id) && isSample(w.examples[0].id) && w.examples[0].targetEnd > 0)).toBe(true);
});

it("일본어 사전은 가나면 읽기로, 한자면 표기로 찾고 한 단어는 한 번만 보여 준다", async () => {
  const asked: URLSearchParams[] = [];
  const row = (entry: number, term: string, meaningKo: string) => ({ entry, term, reading: "はし", senses: [{ meaningKo, pos: "noun" }] });
  const db = createClient("https://abc.supabase.co", "secret", {
    global: {
      fetch: async (input) => {
        asked.push(new URL(String(input)).searchParams);
        return Response.json([row(1, "橋", "다리"), row(2, "嘴", "부리"), row(2, "はし", "부리"), row(1, "槗", "다리")]);
      },
    },
  });
  const terms = async (q: string) => (await supabaseDictionary(db).search(q)).map((c) => c.term);
  expect(await terms("ハシ")).toEqual(["橋", "嘴"]);
  expect(await terms("はし")).toEqual(["橋", "はし"]);
  expect(await terms("槗")).toEqual(["槗", "嘴"]);
  expect(asked.map((p) => p.get("reading") ?? p.get("term"))).toEqual(["eq.はし", "eq.はし", "eq.槗"]);
  asked.length = 0;
  const suggested = (await supabaseDictionary(db).suggest("ハ", 1)).map((c) => c.term);
  expect(suggested).toEqual(["橋"]);
  await supabaseDictionary(db).suggest("食べ", 6);
  expect(asked.map((p) => [p.get("reading") ?? p.get("term"), p.get("limit")])).toEqual([["like.は%", "5"], ["like.食べ%", "30"]]);
});
