import { CONSENT_ITEMS, CONSENT_VERSION } from "@/core/consent";
import type { AppErrorCode } from "@/core/errors";
import type { AssessResult, CachedLookup } from "@/core/ports";
import type { CloudVoice } from "@/core/voices";
import type { AccountStatus, Candidate, Example, PortableWord, QuizAttempt, Word, WordEdit, WordSource } from "@/core/types";

const MESSAGES: Record<AppErrorCode, string> = {
  invalid_input: "입력한 내용을 확인해 주세요.",
  bad_audio: "녹음을 읽지 못했습니다. 다시 녹음해 주세요.",
  login_required: "로그인이 풀렸습니다. 다시 로그인해 주세요.",
  consent_required: "가입 확인이 필요합니다. 화면을 새로 고쳐 주세요.",
  recording_consent_required: "녹음을 보내는 데 먼저 동의해 주세요. 화면을 새로 고치면 동의할 수 있습니다.",
  not_found: "이미 지워진 항목입니다. 화면을 새로 고쳐 주세요.",
  duplicate: "이미 단어장에 있는 단어입니다.",
  in_progress: "이미 만드는 중입니다. 잠시 기다려 주세요.",
  not_configured: "아직 연결되지 않은 기능입니다. 서버의 키 설정을 확인해 주세요.",
  region_blocked: "유럽경제지역, 스위스, 영국에서는 아직 가입할 수 없습니다.",
  rate_limited: "오늘 쓸 수 있는 횟수를 다 썼습니다. 내일 다시 해 주세요.",
  unavailable: "외부 서비스가 응답하지 않습니다. 잠시 뒤 다시 해 주세요.",
  db_unavailable: "DB에 연결하지 못했습니다. Supabase 대시보드에서 프로젝트가 멈춰 있는지 확인해 주세요.",
};

export class ApiFailure extends Error {
  constructor(
    readonly code: AppErrorCode | "offline",
    message: string,
  ) {
    super(message);
  }
}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "문제가 생겼습니다.");

async function send(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { cache: "no-store", ...init });
  } catch {
    throw new ApiFailure("offline", "서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.");
  }
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as { code?: AppErrorCode; message?: string } | null;
  const code = body?.code && body.code in MESSAGES ? body.code : "unavailable";
  throw new ApiFailure(code, body?.message ?? MESSAGES[code]);
}
const patch = (path: string, body: unknown) => send(path, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const post = (path: string, body?: unknown) =>
  send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  account: async (): Promise<AccountStatus> => (await send("account")).json(),
  signOut: async () => void (await send("account", { method: "DELETE" })),
  agree: async () => void (await post("account/consent", { version: CONSENT_VERSION, ...Object.fromEntries(CONSENT_ITEMS.map((item) => [item, true])) })),
  /** 동의하지 않고 나간다. 새 계정이면 지워진다. */
  decline: async () => void (await send("account/consent", { method: "DELETE" })),
  /** 탈퇴. 계정과 데이터를 모두 지운다. */
  withdraw: async () => void (await post("account/withdrawal", { confirm: true })),
  setRecording: async (on: boolean) =>
    void (await send("account/recording", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on, version: CONSENT_VERSION }) })),
  words: async (): Promise<Word[]> => (await send("words")).json(),
  word: async (id: string): Promise<Word> => (await send(`words/${id}`)).json(),
  lookup: async (query: string): Promise<CachedLookup> => (await post("lookup", { query })).json(),
  /** 치는 동안 보여 줄 사전 단어 */
  suggest: async (query: string, signal: AbortSignal): Promise<Candidate[]> =>
    (await send("suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }), signal })).json(),
  addWord: async (w: Omit<Candidate, "meaningKo" | "pos"> & { source: WordSource }): Promise<Word> => (await post("words", w)).json(),
  deleteWord: async (id: string) => void (await send(`words/${id}`, { method: "DELETE" })),
  setHidden: async (id: string, hidden: boolean) => void (await patch(`words/${id}`, { hidden })),
  editWord: async (id: string, edit: Partial<WordEdit>): Promise<Word> => (await patch(`words/${id}`, edit)).json(),
  /** 넣은 개수를 돌려준다. */
  importWords: async (words: PortableWord[]): Promise<number> => (await (await post("words/import", { words })).json()).added,
  makeMemo: async (id: string): Promise<string> => (await (await post(`words/${id}/memo`)).json()).memo,
  wordAudio: async (id: string, voice: CloudVoice): Promise<Blob> => (await post(`words/${id}/audio`, { voice })).blob(),
  voiceSample: async (voice: CloudVoice): Promise<Blob> => (await post("voice-sample", { voice })).blob(),
  makeExamples: async (wordId: string): Promise<Example[]> => (await post(`words/${wordId}/examples`)).json(),
  exampleAudio: async (id: string): Promise<Blob> => (await post(`examples/${id}/audio`)).blob(),
  assess: async (id: string, wav: Uint8Array<ArrayBuffer>): Promise<AssessResult> =>
    (await send(`examples/${id}/reading`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav })).json(),
  /** 기록은 실패해도 퀴즈를 막지 않는다. */
  recordQuiz: (a: Omit<QuizAttempt, "correct">) => void post("quiz-attempts", a).catch(() => {}),
};
