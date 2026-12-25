import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";
import { z } from "zod";
import { AppError } from "@/core/errors";

/** 모델은 쓰고 싶은 순서대로 적는다. 앞 모델이 붐비거나 한도에 닿으면 다음 모델로 넘어간다. */
export type Gemini = { ai: GoogleGenAI; textModels: string[]; ttsModels: string[] };

/** 모델 셋이 모두 시간 초과여도 라우트의 maxDuration(60초) 안에 끝난다. */
const ATTEMPT_TIMEOUT = 18_000;

export const connectGemini = (apiKey: string, textModels: string[], ttsModels: string[]): Gemini => ({
  // SDK 기본값인 v1에는 음성 합성 설정(speechConfig)이 없다.
  ai: new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta", timeout: ATTEMPT_TIMEOUT } }),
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

const COOLDOWN = 3 * 60_000;
/** 방금 실패한 모델은 잠시 뒤로 미뤄, 부를 때마다 시간 초과를 기다리지 않게 한다. */
const busyUntil = new Map<string, number>();
const byAvailability = (models: string[]) => {
  const busy = (m: string) => (busyUntil.get(m) ?? 0) > Date.now();
  return [...models.filter((m) => !busy(m)), ...models.filter(busy)];
};

export async function withModels<T>(models: string[], run: (model: string) => Promise<T>): Promise<{ value: T; model: string }> {
  const errors: AppError[] = [];
  for (const model of byAvailability(models)) {
    try {
      const value = await run(model);
      busyUntil.delete(model);
      return { value, model };
    } catch (e) {
      const error = toAppError(e);
      if (!isTemporary(e)) throw error;
      errors.push(error);
      busyUntil.set(model, Date.now() + COOLDOWN);
      console.warn(`Gemini ${model} 실패`, e instanceof Error ? e.message.slice(0, 200) : e);
    }
  }
  // 모든 모델이 한도에 닿았을 때만 한도 초과로 알린다. 하나라도 붐빈 것이면 잠시 뒤에 될 수 있다.
  throw errors.find((e) => e.code !== "rate_limited") ?? errors[0];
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
