import "server-only";
import { z } from "zod";
import { AppError } from "@/core/errors";
import { SPEECH_LANG } from "@/core/lang";
import type { WordSpeech } from "@/core/ports";
import { voiceName } from "@/core/voices";

const Reply = z.object({ audioContent: z.string() });

/** Google Cloud Text-to-Speech. MP3를 돌려준다. */
export const googleSpeech = (key: string): WordSpeech => ({
  synthesize: async (text, voice) => {
    let body: unknown;
    try {
      const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
        body: JSON.stringify({ input: { text }, voice: { languageCode: SPEECH_LANG, name: voiceName(voice) }, audioConfig: { audioEncoding: "MP3" } }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 429) throw new AppError("rate_limited", "Google TTS 429");
      if (!res.ok) throw new AppError("unavailable", `Google TTS ${res.status} ${(await res.text()).slice(0, 300)}`);
      body = await res.json();
    } catch (e) {
      throw e instanceof AppError ? e : new AppError("unavailable", "Google TTS 연결 실패", { cause: e });
    }
    const parsed = Reply.safeParse(body);
    const mp3 = Buffer.from(parsed.data?.audioContent ?? "", "base64");
    // MP3는 ID3 표시나 프레임 머리(0xFFE)로 시작한다.
    if (mp3.toString("latin1", 0, 3) !== "ID3" && !(mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0)) throw new AppError("unavailable", "음성이 MP3가 아닙니다.");
    return new Uint8Array(mp3);
  },
});
