import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { memoryRepository } from "@/adapters/demo";
import { supabaseRepository } from "@/adapters/supabase/repository";
import { editWord } from "@/core/words/edit";
import { parsePortableWord, readWordbookFile, wordbookFile } from "@/core/words/file";

const ticket = async (repo = memoryRepository()) => ({ repo, word: (await repo.listWords()).find((w) => w.term === "切符")! });

describe("단어 고치기", () => {
  it("뜻과 읽기를 고치면 예문은 그대로 둔다", async () => {
    const { repo, word } = await ticket();
    const saved = await editWord(word.id, { reading: "キップ", meaningKo: " 승차권 " }, repo);
    expect(saved).toMatchObject({ term: "切符", reading: "きっぷ", meaningKo: "승차권", examplesStatus: "ready" });
    expect(saved.examples).toHaveLength(1);
  });
  it("뜻을 더하고, 예전 화면이 대표 뜻만 보내면 나머지 뜻은 그대로 둔다", async () => {
    const { repo, word } = await ticket();
    const more = { meaningKo: "승차권", pos: "noun" as const };
    expect(await editWord(word.id, { senses: [...word.senses, more] }, repo)).toMatchObject({ meaningKo: "표", senses: [{ meaningKo: "표" }, more] });
    expect(await editWord(word.id, { meaningKo: "티켓" }, repo)).toMatchObject({ meaningKo: "티켓", senses: [{ meaningKo: "티켓" }, more] });
    // 파일에도 모든 뜻이 들어간다.
    expect(readWordbookFile(wordbookFile(await repo.listWords()), []).fresh.find((w) => w.term === "切符")?.senses).toHaveLength(2);
  });
  it("일본어를 고치면 예문을 지운다", async () => {
    const { repo, word } = await ticket();
    expect(await editWord(word.id, { term: "乗車券", reading: "じょうしゃけん" }, repo)).toMatchObject({ term: "乗車券", examples: [], examplesStatus: "pending" });
  });
  it("다른 단어와 겹치거나 형식이 틀리면 바꾸지 않는다", async () => {
    const { repo, word } = await ticket();
    await expect(editWord(word.id, { term: "散歩", reading: "さんぽ" }, repo)).rejects.toMatchObject({ code: "duplicate" });
    await expect(editWord(word.id, { reading: "표" }, repo)).rejects.toMatchObject({ code: "invalid_input" });
    await expect(editWord("없음", {}, repo)).rejects.toMatchObject({ code: "not_found" });
    expect(await repo.getWord(word.id)).toMatchObject({ term: "切符", reading: "きっぷ" });
  });
});

describe("단어장 파일", () => {
  it("내보낸 파일을 가져오면 내용이 그대로 돌아온다", async () => {
    const { repo, word } = await ticket();
    await repo.editWord(word.id, { ...word, memo: "한 줄\n두 줄", pronunciationKo: "킷푸" }, false);
    await repo.setHidden(word.id, true);
    const before = structuredClone((await repo.listWords()));
    const file = wordbookFile(before);
    expect(readWordbookFile(file, before)).toEqual({ fresh: [], known: 5, broken: 0 });

    for (const w of before) await repo.deleteWord(w.id);
    const { fresh } = readWordbookFile(file, []);
    expect(await repo.importWords(fresh)).toBe(5);
    expect(await repo.importWords(fresh)).toBe(0);
    expect(wordbookFile(await repo.listWords(), new Date(0))).toBe(wordbookFile(before, new Date(0)));
  });
  it("읽지 못하는 단어는 세고, 겹치는 단어는 한 번만 넣는다", () => {
    const salt = { term: "塩", reading: "しお", meaningKo: "소금" };
    const file = JSON.stringify({ app: "word-deck", version: 1, lang: "ja", words: [salt, salt, { term: "窓" }, null] });
    const { fresh, known, broken } = readWordbookFile(file, []);
    expect([fresh.length, known, broken]).toEqual([1, 1, 2]);
    expect(fresh[0]).toMatchObject({ ...salt, pos: "other", source: "manual", hidden: false, memo: "", examples: [] });
  });
  it("쓸 수 없는 예문과 날짜는 버린다", () => {
    const bad = { text: "塩", meaningKo: "소금", segments: [], targetStart: 0, targetEnd: 9 };
    const w = parsePortableWord({ term: "塩", reading: "しお", meaningKo: "소금", createdAt: "언젠가", examples: [bad, null] });
    expect(w.examples).toEqual([]);
    expect(Math.abs(Date.now() - Date.parse(w.createdAt))).toBeLessThan(5000);
  });
  it.each(["", "[]", "{}", '{"app":"word-deck","version":2,"words":[]}', '{"app":"word-deck","version":1,"lang":"en","words":[]}'])("다른 파일은 거절한다: %s", (text) =>
    expect(() => readWordbookFile(text, [])).toThrow(/파일/),
  );
  it("예문을 넣지 못하면 넣은 단어를 되돌린다", async () => {
    const seen: string[] = [];
    const db = createClient("https://abc.supabase.co", "secret", {
      global: {
        fetch: async (input, init) => {
          const { pathname } = new URL(String(input));
          seen.push(`${init?.method} ${pathname}`);
          if (pathname.endsWith("/examples")) return Response.json({ message: "실패" }, { status: 500 });
          return Response.json([{ id: "w", term: "塩", reading: "しお" }]);
        },
      },
    });
    const example = { text: "塩", meaningKo: "소금", segments: [], targetStart: 0, targetEnd: 1 };
    const word = parsePortableWord({ term: "塩", reading: "しお", meaningKo: "소금", examples: [example] });
    await expect(supabaseRepository(db, "me").importWords([word])).rejects.toMatchObject({ code: "db_unavailable" });
    expect(seen.at(-1)).toBe("DELETE /rest/v1/words");
  });
});
