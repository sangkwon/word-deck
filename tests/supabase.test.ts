import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { projectOrigin } from "@/adapters/supabase/client";
import { supabaseRepository } from "@/adapters/supabase/repository";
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
  const calls: Record<Exclude<keyof typeof repo, "getLookup" | "saveLookup">, () => Promise<unknown>> = {
    listWords: () => repo.listWords(),
    getWord: () => repo.getWord("w"),
    addWord: () => repo.addWord({ term: "塩", reading: "しお", meaningKo: "소금", pos: "noun", source: "manual" }),
    deleteWord: () => repo.deleteWord("w"),
    setHidden: () => repo.setHidden("w", true),
    editWord: () => repo.editWord("w", { term: "塩", reading: "しお", meaningKo: "소금", pronunciationKo: "", memo: "" }, true),
    importWords: () =>
      repo.importWords([{ term: "塩", reading: "しお", meaningKo: "소금", pos: "noun", source: "manual", hidden: false, pronunciationKo: "", memo: "", createdAt: "2026-12-27T00:00:00Z", examples: [example] }]),
    fillMemo: () => repo.fillMemo("w", "메모"),
    saveExamples: () => repo.saveExamples("w", [example]),
    setExamplesStatus: () => repo.setExamplesStatus("w", "ready"),
    getExample: () => repo.getExample("e"),
    loadAudio: () => repo.loadAudio("e"),
    saveAudio: () => repo.saveAudio("e", new Uint8Array(1)),
    addQuizAttempt: () => repo.addQuizAttempt({ kind: "text", wordId: "w", exampleId: null, chosenWordId: "w", correct: true }),
    addReadingAttempt: () => repo.addReadingAttempt("e", { status: "assessed", segments: [], provider: "p", model: "m" }),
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
