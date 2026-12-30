import { AppError } from "@/core/errors";
import { STUDY_LANG } from "@/core/lang";
import type { CachedLookup, Repository, SpeechSynthesizer, StudyDictionary, UsageMeter, WordGenerator, WordSpeech } from "@/core/ports";
import { encodeWav } from "@/core/reading/wav";
import type { Example, NewExample, NewWord, Word } from "@/core/types";
import { toHiragana } from "@/core/text";
import { demoDictionary, demoMemos, seedWords } from "./data";

/** 키 없이 화면을 돌려 보기 위한 메모리 저장소. 서버를 끄면 사라진다. */
export function memoryRepository(): Repository {
  const words = new Map<string, Word>();
  const audio = new Map<string, Uint8Array>();
  const lookups = new Map<string, CachedLookup>();
  let clock = Date.now();

  const add = (w: NewWord): Word => {
    if ([...words.values()].some((x) => x.term === w.term && x.reading === w.reading)) throw new AppError("duplicate");
    const word: Word = { ...w, id: crypto.randomUUID(), lang: STUDY_LANG, examplesStatus: "pending", hidden: false, pronunciationKo: "", memo: "", createdAt: new Date(clock++).toISOString(), examples: [] };
    words.set(word.id, word);
    return word;
  };
  const attach = (word: Word, list: NewExample[]): Example[] => {
    word.examples = list.map((e) => ({ ...e, id: crypto.randomUUID(), hasAudio: false }));
    word.examplesStatus = "ready";
    return word.examples;
  };
  const find = (id: string) => [...words.values()].flatMap((w) => w.examples).find((e) => e.id === id) ?? null;

  for (const { candidate, example } of [...seedWords].reverse()) attach(add({ ...candidate, source: "manual" }), [example]);

  return {
    listWords: async () => [...words.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    getWord: async (id) => words.get(id) ?? null,
    addWord: async (w) => add(w),
    deleteWord: async (id) => void words.delete(id),
    setHidden: async (id, hidden) => {
      const w = words.get(id);
      if (w) w.hidden = hidden;
    },
    editWord: async (id, edit, dropExamples) => {
      const w = words.get(id);
      if (!w) return;
      if ([...words.values()].some((x) => x !== w && x.term === edit.term && x.reading === edit.reading)) throw new AppError("duplicate");
      Object.assign(w, edit, dropExamples ? { examples: [], examplesStatus: "pending" } : {});
    },
    importWords: async (list) => {
      let added = 0;
      for (const { examples, hidden, pronunciationKo, memo, createdAt, ...w } of list) {
        if ([...words.values()].some((x) => x.term === w.term && x.reading === w.reading)) continue;
        const word = Object.assign(add(w), { hidden, pronunciationKo, memo, createdAt });
        if (examples.length) attach(word, examples);
        added++;
      }
      return added;
    },
    fillMemo: async (id, memo) => {
      const w = words.get(id);
      if (w && !w.memo) w.memo = memo;
      return w?.memo ?? "";
    },
    saveExamples: async (id, list) => attach(words.get(id)!, list),
    startExamples: async (id) => {
      const w = words.get(id);
      if (!w || w.examplesStatus === "making") return false;
      w.examplesStatus = "making";
      return true;
    },
    setExamplesStatus: async (id, status) => {
      const w = words.get(id);
      if (w) w.examplesStatus = status;
    },
    getExample: async (id) => find(id),
    loadAudio: async (id) => audio.get(id) ?? null,
    saveAudio: async (id, wav) => {
      audio.set(id, wav);
      const e = find(id);
      if (e) e.hasAudio = true;
    },
    loadWordAudio: async (reading, voice) => audio.get(`${voice}\n${reading}`) ?? null,
    saveWordAudio: async (reading, voice, data) => void audio.set(`${voice}\n${reading}`, data),
    addQuizAttempt: async () => {},
    addReadingAttempt: async () => {},
    getLookup: async (q) => lookups.get(q) ?? null,
    saveLookup: async (q, l) => void lookups.set(q, l),
    deleteEverything: async () => {
      words.clear();
      audio.clear();
    },
  };
}

export const unlimitedUsage: UsageMeter = { consume: async () => {} };

export const demoGenerator: WordGenerator = {
  findWords: async (q) => demoDictionary.map((d) => d.candidate).filter((c) => [c.term, c.reading, ...c.senses.map((s) => s.meaningKo)].includes(q)),
  makeExamples: async ({ term }) =>
    demoDictionary
      .filter((d) => d.candidate.term === term)
      .map(({ example: e }) => ({ ...e, targetText: e.text.slice(e.targetStart, e.targetEnd) })),
  makeMemo: async ({ term }) => demoMemos[term] ?? "",
};

/** 치는 동안의 후보만 준다. 단어 찾기는 demoGenerator가 한다. */
export const demoStudyDictionary: StudyDictionary = {
  search: async () => [],
  suggest: async (prefix, max) =>
    demoDictionary
      .map((d) => d.candidate)
      .filter((c) => c.term.startsWith(prefix) || c.reading.startsWith(toHiragana(prefix)))
      .slice(0, max),
};

/** 말소리 대신 음절처럼 끊기는 신호음을 만든다. */
export const demoSpeech: SpeechSynthesizer & WordSpeech = {
  synthesize: async (text: string) => {
    const rate = 24_000;
    const samples = new Float32Array(Math.round(rate * Math.min(6, text.length * 0.16)));
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      samples[i] = 0.25 * Math.abs(Math.sin(t * 9)) * Math.sin(2 * Math.PI * (190 + 40 * Math.sin(t * 3)) * t);
    }
    return encodeWav(samples, rate);
  },
};
