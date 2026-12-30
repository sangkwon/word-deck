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
/** 이만큼(밀리초) 답이 없는 모델은 붐비는 것으로 본다. 다음 모델을 부르는 때(patience)보다 길어야 멀쩡한 모델을 미루지 않는다. */
const SLOW = 4_000;
/** 방금 실패한 모델은 잠시 뒤로 미뤄, 부를 때마다 시간 초과를 기다리지 않게 한다. */
const busyUntil = new Map<string, number>();
const byAvailability = (models: string[]) => {
  const busy = (m: string) => (busyUntil.get(m) ?? 0) > Date.now();
  return [...models.filter((m) => !busy(m)), ...models.filter(busy)];
};

/**
 * 앞 모델이 실패하면 다음 모델을 부르고, 가장 먼저 온 답을 쓴다.
 * patience(밀리초)를 주면, 그 안에 답이 없을 때 앞 모델을 끊지 않은 채 다음 모델에도 묻는다.
 */
export function withModels<T>(models: string[], run: (model: string, signal: AbortSignal) => Promise<T>, patience?: number): Promise<{ value: T; model: string }> {
  return new Promise((resolve, reject) => {
    const queue = byAvailability(models);
    const errors: AppError[] = [];
    const others = new AbortController();
    let waiting = 0;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const setBusy = (model: string) => busyUntil.set(model, Date.now() + COOLDOWN);
    const finish = (settle: () => void) => {
      done = true;
      clearTimeout(timer);
      settle();
      others.abort();
    };

    const next = () => {
      clearTimeout(timer);
      const model = queue.shift();
      if (!model) {
        // 모든 모델이 한도에 닿았을 때만 한도 초과로 알린다. 하나라도 붐빈 것이면 잠시 뒤에 될 수 있다.
        if (!waiting) finish(() => reject(errors.find((e) => e.code !== "rate_limited") ?? errors[0]));
        return;
      }
      waiting++;
      if (patience && queue.length) {
        timer = setTimeout(() => {
          console.warn(`Gemini ${model} 응답이 늦어 다음 모델도 부름`);
          next();
        }, patience);
      }
      const slow = setTimeout(() => {
        if (patience && !done) setBusy(model);
      }, SLOW);
      run(model, others.signal).then(
        (value) => {
          clearTimeout(slow);
          if (done) return;
          busyUntil.delete(model);
          finish(() => resolve({ value, model }));
        },
        (e) => {
          clearTimeout(slow);
          waiting--;
          if (done) return;
          const error = toAppError(e);
          if (!isTemporary(e)) return finish(() => reject(error));
          errors.push(error);
          setBusy(model);
          console.warn(`Gemini ${model} 실패`, e instanceof Error ? e.message.slice(0, 200) : e);
          next();
        },
      );
    };
    next();
  });
}

/** 정해진 형식의 JSON으로 답을 받는다. 실제로 답한 모델 이름도 함께 준다. */
export const generateJson = <S extends z.ZodType>({ ai, textModels }: Gemini, system: string, parts: Part[], schema: S, patience?: number): Promise<{ value: z.infer<S>; model: string }> =>
  withModels(textModels, async (model, abortSignal) => {
    const res = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        abortSignal,
        systemInstruction: system,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return schema.parse(JSON.parse(res.text ?? ""));
  }, patience);
