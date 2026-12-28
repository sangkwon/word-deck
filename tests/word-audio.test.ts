import { afterEach, describe, expect, it, vi } from "vitest";
import { googleSpeech } from "@/adapters/google/speech";
import type { WordSpeech } from "@/core/ports";
import { wordAudio } from "@/core/words/audio";

const MP3 = new Uint8Array([0xff, 0xf3, 1, 2]);
const FEMALE = "Neural2-B";

afterEach(() => vi.restoreAllMocks());

describe("단어 음성", () => {
  const setup = () => {
    const files = new Map<string, Uint8Array>();
    return {
      repo: {
        loadWordAudio: async (r: string, v: string) => files.get(r + v) ?? null,
        saveWordAudio: vi.fn(async (r: string, v: string, a: Uint8Array) => void files.set(r + v, a)),
      },
      usage: { consume: vi.fn(async () => {}) },
      wordSpeech: { synthesize: vi.fn<WordSpeech["synthesize"]>(async () => MP3) },
    };
  };

  it("한 번 만든 음성은 다시 만들지 않고, 읽기나 목소리가 바뀌면 새로 만든다", async () => {
    const d = setup();
    await wordAudio("しお", FEMALE, d);
    expect(await wordAudio("しお", FEMALE, d)).toBe(MP3);
    expect(d.usage.consume.mock.calls).toEqual([["google_tts"]]);
    await wordAudio("えん", FEMALE, d);
    await wordAudio("しお", "Neural2-C", d);
    expect(d.wordSpeech.synthesize.mock.calls).toEqual([["しお", FEMALE], ["えん", FEMALE], ["しお", "Neural2-C"]]);
  });
  it("저장하지 못해도 들려준다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = setup();
    d.repo.saveWordAudio.mockRejectedValue(new Error("x"));
    expect(await wordAudio("しお", FEMALE, d)).toBe(MP3);
  });
  it("키가 없으면 쓸 수 없다", () => expect(wordAudio("しお", FEMALE, { ...setup(), wordSpeech: null })).rejects.toMatchObject({ code: "not_configured" }));
});

describe("Google Cloud 음성", () => {
  const reply = (body: unknown, status = 200) => vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(body, { status }));
  const say = () => googleSpeech("key").synthesize("しお", FEMALE);

  it("키는 주소가 아니라 헤더로 보내고, MP3를 돌려준다", async () => {
    const fetch = reply({ audioContent: Buffer.from(MP3).toString("base64") });
    expect(await say()).toEqual(MP3);
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).not.toContain("key");
    expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe("key");
    expect(JSON.parse(String(init?.body))).toMatchObject({ input: { text: "しお" }, voice: { languageCode: "ja-JP", name: "ja-JP-Neural2-B" } });
  });
  it("실패를 앱 공통 오류로 바꾼다", async () => {
    reply({}, 429);
    await expect(say()).rejects.toMatchObject({ code: "rate_limited" });
    reply({}, 403);
    await expect(say()).rejects.toMatchObject({ code: "unavailable" });
    reply({ audioContent: Buffer.from("no").toString("base64") });
    await expect(say()).rejects.toMatchObject({ code: "unavailable" });
  });
});
