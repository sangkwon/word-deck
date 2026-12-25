import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";
import { z } from "zod";
import { AppError } from "@/core/errors";

export type Gemini = { ai: GoogleGenAI; textModel: string; ttsModel: string };

export const connectGemini = (apiKey: string, textModel: string, ttsModel: string): Gemini => ({
  ai: new GoogleGenAI({ apiKey, httpOptions: { timeout: 45_000 } }),
  textModel,
  ttsModel,
});

export async function call<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (cause) {
    if (cause instanceof AppError) throw cause;
    const limited = cause instanceof ApiError && cause.status === 429;
    throw new AppError(limited ? "rate_limited" : "unavailable", "Gemini 호출 실패", { cause });
  }
}

/** 정해진 형식의 JSON으로 답을 받는다. */
export const generateJson = <S extends z.ZodType>({ ai, textModel }: Gemini, system: string, parts: Part[], schema: S): Promise<z.infer<S>> =>
  call(async () => {
    const res = await ai.models.generateContent({
      model: textModel,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: system,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return schema.parse(JSON.parse(res.text ?? ""));
  });
