import { ApiError, type GoogleGenAI } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectGemini } from "@/adapters/gemini/client";
import { geminiGenerator } from "@/adapters/gemini/generator";
import { geminiSpeech } from "@/adapters/gemini/speech";
import { parseSearch, parseTransWord } from "@/adapters/krdict/parse";
import { selectAssessor } from "@/adapters/pronunciation";
import type { AssessInput } from "@/core/ports";
import { cleanCandidates } from "@/core/words/validate";
import { encodeWav } from "@/core/reading/wav";

// 구조는 API 안내 페이지, 대역어 표기는 사전 사이트의 "배" 검색 결과를 따랐다.
const item = (word: string, senses: string[], pos = "명사") =>
  `<item><target_code>1</target_code><word>${word}</word><pos>${pos}</pos>${senses
    .map((t) => `<sense><definition>설명</definition><translation><trans_lang>일본어</trans_lang><trans_word><![CDATA[${t}]]></trans_word></translation></sense>`)
    .join("")}</item>`;
const channel = (...items: string[]) => `<?xml version="1.0" encoding="UTF-8"?><channel><total>${items.length}</total>${items.join("")}</channel>`;

describe("한국어기초사전", () => {
  it("대역어에서 표기와 읽기를 나눈다", () => {
    expect(parseTransWord("ふね【船・舟】。せんぱく【船舶】")).toEqual([{ term: "船", reading: "ふね" }, { term: "船舶", reading: "せんぱく" }]);
    expect(parseTransWord("コーヒー")).toEqual([{ term: "コーヒー", reading: "コーヒー" }]);
  });
  it("뜻마다 대표 단어를 먼저 놓고, 다른 표제어는 뺀다", () => {
    const xml = channel(
      item("배", ["はら【腹】。ふくぶ【腹部】", "はら【腹】。おなか【お腹】。いちょう【胃腸】"]),
      item("배", ["ふね【船】"]),
      item("배", ["なし【梨】"]),
      item("배", ["はい【杯】"], "의존 명사"),
      item("배추", ["はくさい【白菜】"]),
    );
    const found = cleanCandidates(parseSearch(xml, "배"));
    expect(found.map((c) => c.term)).toEqual(["腹", "船", "梨", "杯", "腹部", "お腹", "胃腸"]);
    expect(found.every((c) => c.pos === "noun" && c.senses.length === 1)).toBe(true);
  });
  it("결과가 없으면 빈 목록, 오류면 공통 오류", () => {
    expect(parseSearch(channel(), "없음")).toEqual([]);
    const error = (code: string) => () => parseSearch(`<?xml version="1.0" encoding="UTF-8"?>\n\n\n<error><error_code>${code}</error_code><message>m</message></error>`, "배");
    expect(error("010")).toThrow(expect.objectContaining({ code: "rate_limited" }));
    expect(error("020")).toThrow(expect.objectContaining({ code: "unavailable" }));
  });
});

const fakeGemini = (generateContent: (req: unknown) => Promise<unknown>) => ({
  ai: { models: { generateContent } } as unknown as GoogleGenAI,
  // 붐빈 모델을 기억하는 상태가 테스트끼리 섞이지 않게 이름을 매번 바꾼다.
  textModels: [`main${++names}`, "backup"],
  ttsModels: ["tts"],
});
let names = 0;
const answer = (value: unknown) => async () => ({ text: JSON.stringify(value) });

describe("Gemini", () => {
  it("형식이 틀린 답과 429를 공통 오류로 바꾼다", async () => {
    await expect(geminiGenerator(fakeGemini(answer({ nope: 1 }))).findWords("塩", "study")).rejects.toMatchObject({ code: "unavailable" });
    const limited = async () => { throw new ApiError({ status: 429, message: "quota" }); };
    await expect(geminiGenerator(fakeGemini(limited)).findWords("塩", "study")).rejects.toMatchObject({ code: "rate_limited" });
  });
  it("붐비면 다음 모델로 넘어가고, 실제로 답한 모델을 기록한다", async () => {
    const generate = vi.fn(async (req: unknown) => {
      if ((req as { model: string }).model.startsWith("main")) throw new ApiError({ status: 503, message: "high demand" });
      return { text: JSON.stringify({ hasSpeech: true, text: "公園を散歩します", reading: "こうえんをさんぽします" }) };
    });
    expect((await selectAssessor("gemini", { gemini: fakeGemini(generate), azure: null })!.assess(input)).model).toBe("backup");
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it("방금 붐빈 모델은 다음 번에 먼저 부르지 않는다", async () => {
    const asked: string[] = [];
    const gemini = fakeGemini(async (req) => {
      const { model } = req as { model: string };
      asked.push(model.replace(/\d+$/, ""));
      if (model.startsWith("main")) throw new ApiError({ status: 503, message: "high demand" });
      return { text: '{"words":[]}' };
    });
    await geminiGenerator(gemini).findWords("塩", "study");
    await geminiGenerator(gemini).findWords("塩", "study");
    expect(asked).toEqual(["main", "backup", "backup"]);
  });
  it("사전 검색은 앞 모델의 답이 늦으면 다음 모델에도 묻고, 먼저 온 답을 쓴다", async () => {
    vi.useFakeTimers();
    try {
      const asked: string[] = [];
      let slow: AbortSignal | undefined;
      const gemini = fakeGemini((req) => {
        const { model, config } = req as { model: string; config: { abortSignal: AbortSignal } };
        asked.push(model.replace(/\d+$/, ""));
        if (!model.startsWith("main")) return Promise.resolve({ text: '{"words":[{"term":"猫","reading":"ねこ","senses":[{"meaningKo":"고양이","pos":"noun","term":"猫"}],"note":""}]}' });
        slow = config.abortSignal;
        return new Promise(() => {});
      });
      const found = geminiGenerator(gemini).findWords("ねこ", "study");
      await vi.advanceTimersByTimeAsync(900);
      expect(asked).toEqual(["main"]);
      await vi.advanceTimersByTimeAsync(200);
      expect((await found)[0].term).toBe("猫");
      expect(slow?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
  it("1초 남짓 늦은 모델은 미루지 않고, 4초 넘게 답이 없는 모델만 잠시 뒤로 미룬다", async () => {
    vi.useFakeTimers();
    try {
      const asked: string[] = [];
      let backupTakes = 1_000;
      const gemini = fakeGemini((req) => {
        const { model } = req as { model: string };
        asked.push(model.replace(/\d+$/, ""));
        return new Promise((resolve) => {
          if (!model.startsWith("main")) setTimeout(() => resolve({ text: '{"words":[]}' }), backupTakes);
        });
      });
      const find = async () => {
        asked.length = 0;
        const found = geminiGenerator(gemini).findWords("ねこ", "study");
        await vi.advanceTimersByTimeAsync(6_000);
        await found;
        return [...asked];
      };
      expect(await find()).toEqual(["main", "backup"]);
      backupTakes = 4_000;
      expect(await find()).toEqual(["main", "backup"]);
      backupTakes = 100;
      expect(await find()).toEqual(["backup"]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("다음 모델이 실패해도 늦은 앞 모델의 답을 기다린다", async () => {
    vi.useFakeTimers();
    try {
      const gemini = fakeGemini((req) =>
        (req as { model: string }).model.startsWith("main")
          ? new Promise((resolve) => setTimeout(() => resolve({ text: '{"words":[]}' }), 6_000))
          : Promise.reject(new ApiError({ status: 503, message: "high demand" })),
      );
      const found = geminiGenerator(gemini).findWords("ねこ", "study");
      await vi.advanceTimersByTimeAsync(6_100);
      expect(await found).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("음성 합성은 speechConfig를 받는 v1beta로 보낸다", async () => {
    const wav = Buffer.from(encodeWav(new Float32Array(10))).toString("base64");
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ candidates: [{ content: { parts: [{ inlineData: { data: wav } }] } }] }));
    await geminiSpeech(connectGemini("key", ["text"], ["tts-model"])).synthesize("塩");
    expect(String(fetch.mock.calls[0][0])).toContain("/v1beta/models/tts-model:generateContent");
    fetch.mockRestore();
  });
  it("키가 잘못된 오류는 다른 모델로 다시 시도하지 않는다", async () => {
    const generate = vi.fn(async () => { throw new ApiError({ status: 403, message: "key" }); });
    await expect(geminiGenerator(fakeGemini(generate)).findWords("塩", "study")).rejects.toMatchObject({ code: "unavailable" });
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("WAV가 아닌 음성은 거절한다", async () => {
    const reply = (data: Uint8Array) => fakeGemini(async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from(data).toString("base64") } }] } }] }));
    const wav = encodeWav(new Float32Array(10));
    expect(await geminiSpeech(reply(wav)).synthesize("塩")).toEqual(wav);
    await expect(geminiSpeech(reply(new Uint8Array(50))).synthesize("塩")).rejects.toMatchObject({ code: "unavailable" });
  });
});

const input: AssessInput = {
  audio: encodeWav(new Float32Array(1600)),
  lang: "ja-JP",
  segments: [{ text: "公園を", reading: "こうえんを" }, { text: "散歩します。", reading: "さんぽします" }],
};

type AzureWord = [string, number, string?];
const azureFetch = vi.fn<typeof fetch>();
const azure = (words: AzureWord[], status = "Success", http = 200) => {
  azureFetch.mockReset().mockImplementation(async () =>
    Response.json({ RecognitionStatus: status, NBest: [{ Words: words.map(([Word, AccuracyScore, ErrorType = "None"]) => ({ Word, AccuracyScore, ErrorType })) }] }, { status: http }),
  );
  vi.stubGlobal("fetch", azureFetch);
  return selectAssessor("azure", { gemini: null, azure: { key: "k", region: "Korea Central" } })!;
};
afterEach(() => vi.unstubAllGlobals());

// 새 평가 구현체를 추가하면 이 목록에 넣어 같은 약속을 지키는지 확인한다.
describe.each([
  ["gemini", () => selectAssessor("gemini", { gemini: fakeGemini(answer({ hasSpeech: true, text: "公園を散歩します", reading: "こえんをさんぽします" })), azure: null })!],
  ["azure", () => azure([["公園", 95], ["を", 90], ["散歩", 88], ["し", 92], ["ます", 97]])],
  ["fake", () => selectAssessor("fake", { gemini: null, azure: null })!],
])("발음 평가 공통 약속: %s", (name, make) => {
  it("입력 조각과 같은 개수의 결과를 준다", async () => {
    const r = await make().assess(input);
    expect(r).toMatchObject({ status: "assessed", provider: name });
    expect(r.segments).toHaveLength(input.segments.length);
  });
});

describe("Azure 발음 평가", () => {
  it("기준 문장과 지역을 넣어 부른다", async () => {
    await azure([["公園", 95]]).assess(input);
    const [url, init] = azureFetch.mock.calls[0];
    expect(String(url)).toBe("https://koreacentral.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=ja-JP&format=detailed");
    const header = (init!.headers as Record<string, string>)["Pronunciation-Assessment"];
    expect(JSON.parse(Buffer.from(header, "base64").toString())).toMatchObject({ ReferenceText: "公園を散歩します。", EnableMiscue: true });
  });
  it("나눈 단위가 달라도 단어 결과를 조각에 모은다", async () => {
    const r = await azure([["えーと", 0, "Insertion"], ["公園", 95], ["を", 85], ["散歩", 30, "Mispronunciation"], ["します", 90]]).assess(input);
    expect(r.segments).toEqual([{ verdict: "ok", score: 90 }, { verdict: "retry", issue: "different", score: 60 }]);
  });
  it("읽지 않은 조각은 빠뜨린 것으로 알린다", async () => {
    const r = await azure([["公園", 95], ["を", 85], ["散歩", 0, "Omission"], ["します", 0, "Omission"]]).assess(input);
    expect(r.segments[1]).toMatchObject({ verdict: "retry", issue: "omitted" });
  });
  it("말소리가 없으면 no_speech", async () => {
    expect((await azure([], "InitialSilenceTimeout").assess(input)).status).toBe("no_speech");
    expect((await azure([["公園を散歩します", 0, "Omission"]]).assess(input)).status).toBe("no_speech");
  });
  it("한도 초과와 장애를 구별한다", async () => {
    await expect(azure([], "Success", 429).assess(input)).rejects.toMatchObject({ code: "rate_limited" });
    await expect(azure([], "Success", 401).assess(input)).rejects.toMatchObject({ code: "unavailable" });
  });
});

describe("Gemini 발음 평가", () => {
  it("기준 문장을 Gemini에 보내지 않는다", async () => {
    const generate = vi.fn(answer({ hasSpeech: true, text: "公園を散歩します", reading: "こえんをさんぽします" }));
    const r = await selectAssessor("gemini", { gemini: fakeGemini(generate), azure: null })!.assess(input);
    expect(r.segments.map((s) => s.verdict)).toEqual(["retry", "ok"]);
    expect(JSON.stringify(generate.mock.calls)).not.toMatch(/公園|こうえん/);
  });
  it("말소리가 없으면 틀림이 아니라 no_speech", async () => {
    const r = await selectAssessor("gemini", { gemini: fakeGemini(answer({ hasSpeech: false, text: "", reading: "" })), azure: null })!.assess(input);
    expect(r).toMatchObject({ status: "no_speech", segments: [{ verdict: "unknown" }, { verdict: "unknown" }] });
  });
  it("모르는 서비스 이름은 바로 알린다", () => expect(() => selectAssessor("nope", { gemini: null, azure: null })).toThrow());
});
