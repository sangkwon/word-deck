import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";
import { z } from "zod";
import { AppError } from "@/core/errors";

/** 모델은 쓰고 싶은 순서대로 적는다. 앞 모델이 붐비거나 한도에 닿으면 다음 모델로 넘어간다. */
export type Gemini = { ai: GoogleGenAI; textModels: string[]; ttsModels: string[] };

/** 모델 셋이 모두 시간 초과여도 라우트의 maxDuration(60초) 안에 끝난다. */
const ATTEMPT_TIMEOUT = 18_000;

export const connectGemini = (apiKey: string, textModels: string[], ttsModels: string[]): Gemini => ({
  ai: new GoogleGenAI({ apiKey, httpOptions: { timeout: ATTEMPT_TIMEOUT } }),
  textModels,
  ttsModels,
});

/** 요청 자체가 잘못된 경우(400, 401, 403, 404)는 다시 해도 같으므로 바로 끝낸다. */
const isTemporary = (e: unknown) => !(e instanceof ApiError) || e.status === 408 || e.status === 429 || e.status >= 500;

function toAppError(cause: unknown): AppError {
  if (cause instanceof AppError) return cause;
  const limited = cause instanceof ApiError && cause.status === 429;
  return new AppError(limited ? "rate_limited" : "unavailable", "Gemini 호출 실패", { cause });
}

export async function withModels<T>(models: string[], run: (model: string) => Promise<T>): Promise<{ value: T; model: string }> {
  let first: unknown;
  for (const model of models) {
    try {
      return { value: await run(model), model };
    } catch (e) {
      first ??= e;
      if (!isTemporary(e)) throw toAppError(e);
      console.warn(`Gemini ${model} 실패`, e instanceof Error ? e.message.slice(0, 200) : e);
    }
  }
  throw toAppError(first);
}

/** 정해진 형식의 JSON으로 답을 받는다. 실제로 답한 모델 이름도 함께 준다. */
export const generateJson = <S extends z.ZodType>({ ai, textModels }: Gemini, system: string, parts: Part[], schema: S): Promise<{ value: z.infer<S>; model: string }> =>
  withModels(textModels, async (model) => {
    const res = await ai.models.generateContent({
      model,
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
