import "server-only";
import { demoGenerator, demoSpeech, demoStudyDictionary, memoryRepository, unlimitedUsage } from "@/adapters/demo";
import { connectGemini } from "@/adapters/gemini/client";
import { geminiGenerator } from "@/adapters/gemini/generator";
import { geminiSpeech } from "@/adapters/gemini/speech";
import { googleSpeech } from "@/adapters/google/speech";
import { krdictDictionary } from "@/adapters/krdict";
import { selectAssessor } from "@/adapters/pronunciation";
import { connect } from "@/adapters/supabase/client";
import { supabaseDictionary } from "@/adapters/supabase/dictionary";
import { supabaseAccounts, supabaseConsents, supabaseRepository, supabaseUsageMeter } from "@/adapters/supabase/repository";
import type { ConsentKind } from "@/core/consent";
import { AppError } from "@/core/errors";
import { isBlockedCountry } from "@/core/region";
import type { Accounts, Consents, Dictionary, PronunciationAssessor, Repository, SpeechSynthesizer, StudyDictionary, UsageMeter, WordGenerator, WordSpeech } from "@/core/ports";
import type { Account, AccountStatus } from "@/core/types";
import { requestAuth, signedInAccount } from "./auth";
import { handle } from "./http";

/** 어떤 외부 서비스를 쓸지 정하는 유일한 곳. 키가 없는 기능은 null이다. */
export type Services = {
  repo: Repository;
  usage: UsageMeter;
  /** 한국어로 찾는 사전 */
  dictionary: Dictionary | null;
  /** 일본어로 찾는 사전 */
  studyDictionary: StudyDictionary | null;
  generator: WordGenerator | null;
  /** 예문 음성 */
  speech: SpeechSynthesizer | null;
  wordSpeech: WordSpeech | null;
  assessor: PronunciationAssessor | null;
  /** 녹음을 보내는 데 동의했는지 */
  recording: boolean;
};

const limit = (name: string, fallback: number) => {
  const n = Number(process.env[name] || fallback);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} 값은 0 이상의 정수여야 합니다.`);
  return n;
};

const list = (name: string, fallback: string) => (process.env[name] || fallback).split(",").map((s) => s.trim()).filter(Boolean);

/** 사용자와 관계없이 함께 쓰는 것. 저장소만 사용자마다 다르다. */
type Shared = Omit<Services, "repo" | "recording"> & { repoFor: (userId: string) => Repository; consents: Consents; accounts: Accounts };

function build(): Shared {
  const env = process.env;
  const demo = env.WORD_DECK_DEMO === "1";
  const gemini = env.GEMINI_API_KEY
    ? connectGemini(env.GEMINI_API_KEY, list("GEMINI_TEXT_MODELS", "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite"), list("GEMINI_TTS_MODELS", "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts"))
    : null;

  const azure = env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION ? { key: env.AZURE_SPEECH_KEY, region: env.AZURE_SPEECH_REGION } : null;

  if (demo) {
    const repo = memoryRepository();
    return {
      repoFor: () => repo,
      consents: { list: async () => ["signup", "recording"], ever: async () => true, save: async () => {}, withdraw: async () => {} },
      accounts: { delete: async () => {} },
      usage: unlimitedUsage,
      dictionary: null,
      studyDictionary: demoStudyDictionary,
      generator: demoGenerator,
      speech: demoSpeech,
      wordSpeech: demoSpeech,
      assessor: selectAssessor("fake", { gemini: null, azure: null }),
    };
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    throw new AppError("not_configured", "SUPABASE_URL과 SUPABASE_SECRET_KEY 환경 변수를 넣어 주세요.");
  const db = connect(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  return {
    repoFor: (userId) => supabaseRepository(db, userId),
    consents: supabaseConsents(db),
    accounts: supabaseAccounts(db),
    usage: supabaseUsageMeter(db, {
      krdict: limit("KRDICT_DAILY_LIMIT", 1000),
      gemini_text: limit("GEMINI_TEXT_DAILY_LIMIT", 200),
      gemini_tts: limit("GEMINI_TTS_DAILY_LIMIT", 50),
      google_tts: limit("GOOGLE_TTS_DAILY_LIMIT", 200),
      pronunciation: limit("PRONUNCIATION_DAILY_LIMIT", 200),
    }),
    studyDictionary: supabaseDictionary(db),
    dictionary: env.KRDICT_API_KEY ? krdictDictionary(env.KRDICT_API_KEY) : null,
    generator: gemini && geminiGenerator(gemini),
    speech: gemini && geminiSpeech(gemini),
    wordSpeech: env.GOOGLE_TTS_API_KEY ? googleSpeech(env.GOOGLE_TTS_API_KEY) : null,
    assessor: selectAssessor(env.PRONUNCIATION_PROVIDER || (azure ? "azure" : "gemini"), { gemini, azure }),
  };
}

// 개발 서버가 모듈을 다시 읽어도 메모리 저장소가 유지되게 globalThis에 둔다.
const holder = globalThis as { __wordDeckServices?: Shared };
const shared = (): Shared => (holder.__wordDeckServices ??= build());

const isDemo = () => process.env.WORD_DECK_DEMO === "1";

/** 로그인한 계정. 로그인을 설정하지 않은 배포는 열어 두지 않고 막는다. */
export async function requireAccount(): Promise<Account> {
  if (isDemo()) return { id: "demo", email: "" };
  const auth = await requestAuth();
  if (!auth) throw new AppError("not_configured", "SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY 환경 변수를 넣어 주세요.");
  const account = await signedInAccount(auth);
  if (!account) throw new AppError("login_required");
  return account;
}

/** 화면에 알려 줄 계정 상태 */
export async function accountStatus(): Promise<AccountStatus> {
  const auth = await requestAuth();
  if (!auth) return { enabled: false, email: null, agreed: true, recording: isDemo(), cloudVoice: isDemo() };
  const account = await signedInAccount(auth);
  if (!account) return { enabled: true, email: null, agreed: false, recording: false, cloudVoice: false };
  const kinds = await shared().consents.list(account.id);
  return { enabled: true, email: account.email, agreed: kinds.includes("signup"), recording: kinds.includes("recording"), cloudVoice: shared().wordSpeech !== null };
}

/** 가입 확인을 마쳤는지 보고, 동의한 것을 돌려준다. */
async function requireSignup(userId: string): Promise<ConsentKind[]> {
  const kinds = await shared().consents.list(userId);
  if (!kinds.includes("signup")) throw new AppError("consent_required");
  return kinds;
}

export const agree = (userId: string): Promise<void> => shared().consents.save(userId, "signup");

/** 녹음을 보내는 데 동의하거나, 동의를 거둔다. */
export async function setRecordingConsent(userId: string, on: boolean): Promise<void> {
  if (!on) return shared().consents.withdraw(userId, "recording");
  await requireSignup(userId);
  await shared().consents.save(userId, "recording");
}

/** 이미 쓰던 계정인지. 한 번이라도 동의했거나 단어가 있으면 그렇다. */
async function isMember(userId: string): Promise<boolean> {
  const { consents, repoFor } = shared();
  return (await consents.ever(userId)) || (await repoFor(userId).listWords()).length > 0;
}

/** 가입을 받지 않는 나라에서 온 새 계정인지. 이미 쓰던 계정은 그 나라에 가 있어도 막지 않는다. */
export async function isSignupBlocked(req: Request, userId: string): Promise<boolean> {
  // 접속한 IP 주소로 Vercel이 붙인다. 저장하지 않는다.
  return isBlockedCountry(req.headers.get("x-vercel-ip-country")) && !(await isMember(userId));
}

/** 동의하지 않은 계정을 지운다. 이미 쓰던 계정은 지우지 않는다. */
export async function decline(userId: string): Promise<void> {
  if (!(await isMember(userId))) await shared().accounts.delete(userId);
}

/** 탈퇴. 데이터를 모두 지운 뒤 계정을 지운다. 동의 기록은 계정과 함께 지워진다. */
export async function withdraw(userId: string): Promise<void> {
  const { accounts, repoFor } = shared();
  await repoFor(userId).deleteEverything();
  await accounts.delete(userId);
}

/** 로그인하고 가입 확인을 마친 사용자만 쓰는 API. 확인이 먼저이고, 막히면 run을 부르지 않는다. */
export const signedIn = (run: (s: Services) => Promise<Response>): Promise<Response> =>
  handle(async () => {
    const account = await requireAccount();
    const { repoFor, assessor, usage, dictionary, studyDictionary, generator, speech, wordSpeech } = shared();
    const kinds = await requireSignup(account.id);
    const res = await run({ usage, dictionary, studyDictionary, generator, speech, wordSpeech, assessor, repo: repoFor(account.id), recording: kinds.includes("recording") });
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  });
