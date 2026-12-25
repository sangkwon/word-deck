"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Candidate, Word, WordSource } from "@/core/types";
import { api, messageOf } from "./api";

type Store = {
  words: Word[] | null;
  error: string;
  reload: () => void;
  add: (w: Candidate & { source: WordSource }) => Promise<Word>;
  remove: (id: string) => Promise<void>;
  setHidden: (id: string, hidden: boolean) => Promise<void>;
  /** 예문을 만드는 중인 단어 */
  making: ReadonlySet<string>;
  makeExamples: (id: string) => Promise<void>;
};

const Context = createContext<Store | null>(null);

export function useWords(): Store {
  const store = use(Context);
  if (!store) throw new Error("WordsProvider가 없습니다.");
  return store;
}

export function WordsProvider({ children }: { children: ReactNode }) {
  const [words, setWords] = useState<Word[] | null>(null);
  const [error, setError] = useState("");
  const [making, setMaking] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(() => api.words().then(setWords, (e) => setError(messageOf(e))), []);
  useEffect(() => void load(), [load]);

  const patch = useCallback((id: string, change: Partial<Word>) => {
    setWords((list) => list?.map((w) => (w.id === id ? { ...w, ...change } : w)) ?? null);
  }, []);

  const makeExamples = useCallback(
    async (id: string) => {
      setMaking((s) => new Set(s).add(id));
      try {
        patch(id, { examples: await api.makeExamples(id), examplesStatus: "ready" });
      } catch {
        patch(id, { examplesStatus: "failed" });
      } finally {
        setMaking((s) => new Set([...s].filter((x) => x !== id)));
      }
    },
    [patch],
  );

  const store = useMemo<Store>(
    () => ({
      words,
      error,
      making,
      makeExamples,
      reload: () => {
        setError("");
        void load();
      },
      add: async (w) => {
        const word = await api.addWord(w);
        setWords((list) => [word, ...(list ?? [])]);
        void makeExamples(word.id);
        return word;
      },
      setHidden: async (id, hidden) => {
        await api.setHidden(id, hidden);
        patch(id, { hidden });
      },
      remove: async (id) => {
        await api.deleteWord(id);
        setWords((list) => list?.filter((w) => w.id !== id) ?? null);
      },
    }),
    [words, error, making, makeExamples, load, patch],
  );
  return <Context value={store}>{children}</Context>;
}

/** 단어를 다 불러온 뒤에만 화면을 그린다. */
export function WithWords({ children }: { children: (words: Word[]) => ReactNode }) {
  const { words, error, reload } = useWords();
  if (words) return children(words);
  return (
    <main className="notice">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button type="button" className="btn dark" onClick={reload}>
            다시 불러오기
          </button>
        </>
      ) : (
        <p role="status">단어를 불러오는 중입니다.</p>
      )}
    </main>
  );
}
