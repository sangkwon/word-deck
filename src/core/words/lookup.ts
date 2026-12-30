import { AppError } from "../errors";
import type { CachedLookup, Dictionary, Repository, UsageMeter, WordGenerator } from "../ports";
import { detectInputLang, normalizeInput } from "../text";
import { cleanCandidates, MAX_QUERY } from "./validate";

type Deps = {
  repo: Pick<Repository, "getLookup" | "saveLookup">;
  usage: UsageMeter;
  /** 한국어로 찾는 사전. 키가 없으면 null */
  dictionary: Dictionary | null;
  /** 학습 언어로 찾는 사전. 우리 DB에 있어 결과를 따로 저장하지 않는다. */
  studyDictionary: Dictionary | null;
  generator: WordGenerator | null;
};

const NONE: CachedLookup = { candidates: [], source: "manual" };

export async function lookupWord(rawQuery: string, { studyDictionary, ...deps }: Deps): Promise<CachedLookup> {
  const query = normalizeInput(rawQuery);
  if (!query || query.length > MAX_QUERY) throw new AppError("invalid_input", `${MAX_QUERY}자 이내로 입력해 주세요.`);

  const from = detectInputLang(query);
  if (from === "unknown") return NONE;

  if (from === "study" && studyDictionary) {
    // 사전을 못 읽으면 예전처럼 저장된 결과와 생성 모델로 찾는다. DB 장애라면 바로 아래에서 드러난다.
    const candidates = cleanCandidates(await studyDictionary.search(query).catch(() => []));
    if (candidates.length) return { candidates, source: "jmdict" };
  }

  const cached = await deps.repo.getLookup(query);
  if (cached) {
    // 뜻을 하나만 담던 때의 결과에는 senses가 없다.
    const old = cached.candidates.some((c) => !c.senses);
    const usable = { ...cached, candidates: cleanCandidates(cached.candidates.map((c) => ({ ...c, senses: c.senses ?? [{ meaningKo: c.meaningKo, pos: c.pos }] }))) };
    if (!old || cached.source !== "gemini") return usable;
    // 생성 모델의 예전 결과에는 빠진 뜻이 있어 다시 찾는다. 지금 찾을 수 없으면 있던 것을 쓴다.
    return search(query, from, deps).then(
      (found) => (found.candidates.length ? found : usable),
      () => usable,
    );
  }
  return search(query, from, deps);
}

async function search(query: string, from: "ko" | "study", { repo, usage, dictionary, generator }: Omit<Deps, "studyDictionary">): Promise<CachedLookup> {
  let dictionaryFailed = false;
  if (from === "ko" && dictionary) {
    try {
      await usage.consume("krdict");
      const candidates = cleanCandidates(await dictionary.search(query));
      if (candidates.length) return await remember({ candidates, source: "krdict" });
    } catch (e) {
      // 사전 장애는 생성 모델로 넘어간다. DB 장애는 숨기지 않는다.
      if (!(e instanceof AppError) || e.code === "db_unavailable") throw e;
      dictionaryFailed = true;
    }
  }

  if (!generator) {
    if (dictionaryFailed || !dictionary || from !== "ko") throw new AppError("not_configured");
    return NONE;
  }
  await usage.consume("gemini_text");
  const candidates = cleanCandidates(await generator.findWords(query, from));
  if (!candidates.length) return NONE;
  const found: CachedLookup = { candidates, source: "gemini" };
  // 사전이 잠시 안 된 것이라면 저장하지 않고, 다음에 사전부터 다시 찾는다.
  return dictionaryFailed ? found : remember(found);

  async function remember(lookup: CachedLookup) {
    await repo.saveLookup(query, lookup);
    return lookup;
  }
}
