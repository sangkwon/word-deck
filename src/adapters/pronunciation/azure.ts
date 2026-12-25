import "server-only";
import { z } from "zod";
import { AppError } from "@/core/errors";
import type { PronunciationAssessor, SegmentResult } from "@/core/ports";
import { pairWords } from "@/core/reading/compare";
import { stripPunctuation } from "@/core/text";

export type AzureSpeech = { key: string; region: string };

const ErrorType = z.string().default("None");
const Response = z.object({
  RecognitionStatus: z.string(),
  NBest: z.array(z.object({ Words: z.array(z.object({ Word: z.string(), AccuracyScore: z.number().default(0), ErrorType })).default([]) })).optional(),
});

const NO_SPEECH = new Set(["NoMatch", "InitialSilenceTimeout", "BabbleTimeout"]);

/** Azure 발음 평가. 기준 문장을 함께 보내면 단어마다 점수와 틀린 종류를 돌려준다. */
export function azureAssessor({ key, region }: AzureSpeech): PronunciationAssessor {
  // Azure 화면에는 "Korea Central"로도 나온다.
  const host = `${region.toLowerCase().replace(/[^a-z0-9]/g, "")}.stt.speech.microsoft.com`;

  return {
    async assess({ audio, lang, segments }) {
      const settings = {
        ReferenceText: segments.map((s) => s.text).join(""),
        GradingSystem: "HundredMark",
        Granularity: "Word",
        Dimension: "Comprehensive",
        EnableMiscue: true,
      };
      let body: unknown;
      try {
        const res = await fetch(`https://${host}/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(lang)}&format=detailed`, {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
            Accept: "application/json",
            "Pronunciation-Assessment": Buffer.from(JSON.stringify(settings)).toString("base64"),
          },
          body: new Uint8Array(audio),
          signal: AbortSignal.timeout(30_000),
        });
        if (res.status === 429) throw new AppError("rate_limited", "Azure 429");
        if (!res.ok) throw new AppError("unavailable", `Azure ${res.status} ${(await res.text()).slice(0, 200)}`);
        body = await res.json();
      } catch (e) {
        throw e instanceof AppError ? e : new AppError("unavailable", "Azure 연결 실패", { cause: e });
      }

      const parsed = Response.safeParse(body);
      if (!parsed.success) throw new AppError("unavailable", "Azure 응답 형식이 다름", { cause: parsed.error });
      const { RecognitionStatus: status, NBest } = parsed.data;
      const meta = { provider: "azure", model: "pronunciation-assessment" };
      const all = NBest?.[0]?.Words ?? [];
      const said = all.filter((w) => w.ErrorType !== "Omission");
      if (NO_SPEECH.has(status) || (status === "Success" && !said.length))
        return { ...meta, status: "no_speech", segments: segments.map(() => ({ verdict: "unknown" as const })) };
      if (status !== "Success") throw new AppError("unavailable", `Azure ${status}`);

      // 기준 문장에 없는 말(Insertion)은 어느 조각의 것도 아니다.
      const words = all.filter((w) => w.ErrorType !== "Insertion");
      const pairs = pairWords(segments, words.map((w) => w.Word));
      if (pairs.every((p) => !p.length)) throw new AppError("unavailable", "Azure 단어를 문장에 맞추지 못함");
      return {
        ...meta,
        status: "assessed",
        segments: segments.map((s, i): SegmentResult => {
          if (!stripPunctuation(s.text)) return { verdict: "ok" };
          const mine = pairs[i].map((k) => words[k]);
          if (!mine.length) return { verdict: "unknown" };
          const score = Math.round(mine.reduce((sum, w) => sum + (w.ErrorType === "Omission" ? 0 : w.AccuracyScore), 0) / mine.length);
          if (mine.every((w) => w.ErrorType === "Omission")) return { verdict: "retry", issue: "omitted", score };
          const wrong = mine.some((w) => w.ErrorType === "Omission" || w.ErrorType === "Mispronunciation");
          return wrong ? { verdict: "retry", issue: "different", score } : { verdict: "ok", score };
        }),
      };
    },
  };
}
