import "server-only";
import { demoGenerator, demoSpeech, memoryRepository, unlimitedUsage } from "@/adapters/demo";
import { connectGemini } from "@/adapters/gemini/client";
import { geminiGenerator } from "@/adapters/gemini/generator";
import { geminiSpeech } from "@/adapters/gemini/speech";
import { krdictDictionary } from "@/adapters/krdict";
import { selectAssessor } from "@/adapters/pronunciation";
import { connect } from "@/adapters/supabase/client";
import { supabaseRepository, supabaseUsageMeter } from "@/adapters/supabase/repository";
import { AppError } from "@/core/errors";
import type { Dictionary, PronunciationAssessor, Repository, SpeechSynthesizer, UsageMeter, WordGenerator } from "@/core/ports";

/** 어떤 외부 서비스를 쓸지 정하는 유일한 곳. 키가 없는 기능은 null이다. */
export type Services = {
  repo: Repository;
  usage: UsageMeter;
  dictionary: Dictionary | null;
  generator: WordGenerator | null;
  speech: SpeechSynthesizer | null;
  assessor: PronunciationAssessor | null;
};

const limit = (name: string, fallback: number) => {
  const n = Number(process.env[name] || fallback);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} 값은 0 이상의 정수여야 합니다.`);
  return n;
};

const list = (name: string, fallback: string) => (process.env[name] || fallback).split(",").map((s) => s.trim()).filter(Boolean);

function build(): Services {
  const env = process.env;
  const demo = env.WORD_DECK_DEMO === "1";
  const gemini = env.GEMINI_API_KEY
    ? connectGemini(env.GEMINI_API_KEY, list("GEMINI_TEXT_MODELS", "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite"), list("GEMINI_TTS_MODELS", "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts"))
    : null;

  const azure = env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION ? { key: env.AZURE_SPEECH_KEY, region: env.AZURE_SPEECH_REGION } : null;

  if (demo) {
    return {
      repo: memoryRepository(),
      usage: unlimitedUsage,
      dictionary: null,
      generator: demoGenerator,
      speech: demoSpeech,
      assessor: selectAssessor("fake", { gemini: null, azure: null }),
    };
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    throw new AppError("not_configured", "SUPABASE_URL과 SUPABASE_SECRET_KEY 환경 변수를 넣어 주세요.");
  const db = connect(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  return {
    repo: supabaseRepository(db),
    usage: supabaseUsageMeter(db, {
      krdict: limit("KRDICT_DAILY_LIMIT", 1000),
      gemini_text: limit("GEMINI_TEXT_DAILY_LIMIT", 200),
      gemini_tts: limit("GEMINI_TTS_DAILY_LIMIT", 50),
      pronunciation: limit("PRONUNCIATION_DAILY_LIMIT", 200),
    }),
    dictionary: env.KRDICT_API_KEY ? krdictDictionary(env.KRDICT_API_KEY) : null,
    generator: gemini && geminiGenerator(gemini),
    speech: gemini && geminiSpeech(gemini),
    assessor: selectAssessor(env.PRONUNCIATION_PROVIDER || (azure ? "azure" : "gemini"), { gemini, azure }),
  };
}

// 개발 서버가 모듈을 다시 읽어도 메모리 저장소가 유지되게 globalThis에 둔다.
const holder = globalThis as { __wordDeckServices?: Services };
export const services = (): Services => (holder.__wordDeckServices ??= build());
