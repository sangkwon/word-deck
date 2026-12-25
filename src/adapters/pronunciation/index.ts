import "server-only";
import type { PronunciationAssessor } from "@/core/ports";
import type { Gemini } from "../gemini/client";
import { azureAssessor, type AzureSpeech } from "./azure";
import { fakeAssessor } from "./fake";
import { geminiAssessor } from "./gemini";

/**
 * 환경 변수 PRONUNCIATION_PROVIDER 값으로 평가 구현체를 고른다.
 * 새 서비스는 이 폴더에 구현체를 추가하고 여기에 한 줄 등록한다.
 */
export function selectAssessor(provider: string, deps: { gemini: Gemini | null; azure: AzureSpeech | null }): PronunciationAssessor | null {
  switch (provider) {
    case "gemini":
      return deps.gemini && geminiAssessor(deps.gemini);
    case "azure":
      return deps.azure && azureAssessor(deps.azure);
    case "fake":
      return fakeAssessor;
    default:
      throw new Error(`알 수 없는 PRONUNCIATION_PROVIDER: ${provider}`);
  }
}
