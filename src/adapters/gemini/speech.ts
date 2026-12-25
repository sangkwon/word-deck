import "server-only";
import { AppError } from "@/core/errors";
import type { SpeechSynthesizer } from "@/core/ports";
import { call, type Gemini } from "./client";

export const geminiSpeech = ({ ai, ttsModel }: Gemini): SpeechSynthesizer => ({
  synthesize: (text) =>
    call(async () => {
      const res = await ai.models.generateContent({
        model: ttsModel,
        contents: [{ role: "user", parts: [{ text }] }],
        config: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } },
      });
      const data = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
      const wav = Buffer.from(data ?? "", "base64");
      if (wav.toString("latin1", 0, 4) !== "RIFF") throw new AppError("unavailable", "음성이 WAV가 아닙니다.");
      return new Uint8Array(wav);
    }),
});
