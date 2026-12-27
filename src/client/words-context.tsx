"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Candidate, Word, WordNotes, WordSource } from "@/core/types";
import { api, messageOf } from "./api";

type Store = {
  words: Word[] | null;
  error: string;
  reload: () => void;
  add: (w: Candidate & { source: WordSource }) => Promise<Word>;
  remove: (id: string) => Promise<void>;
  setHidden: (id: string, hidden: boolean) => Promise<void>;
  setNotes: (id: string, notes: WordNotes) => Promise<void>;
  /** 빈 메모를 AI로 채운다. 덧붙일 말이 없으면 빈 문자열 */
  makeMemo: (id: string) => Promise<string>;
  /** 메모를 만드는 중인 단어 */
  memoing: ReadonlySet<string>;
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
  const [memoing, setMemoing] = useState<ReadonlySet<string>>(new Set());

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

  const makeMemo = useCallback(
    async (id: string) => {
      setMemoing((s) => new Set(s).add(id));
      try {
        const memo = await api.makeMemo(id);
        // 만드는 사이에 적은 메모가 있으면 그대로 둔다.
        setWords((list) => list?.map((w) => (w.id === id && !w.memo ? { ...w, memo } : w)) ?? null);
        return memo;
      } finally {
        setMemoing((s) => new Set([...s].filter((x) => x !== id)));
      }
    },
    [],
  );

  const store = useMemo<Store>(
    () => ({
      words,
      error,
      making,
      memoing,
      makeExamples,
      reload: () => {
        setError("");
        void load();
      },
      add: async (w) => {
        const word = await api.addWord(w);
        setWords((list) => [word, ...(list ?? [])]);
        setMemoing((s) => new Set(s).add(word.id));
        // 한꺼번에 부르면 Gemini 한도에 걸리므로 차례로 만든다. 메모는 실패해도 단어 화면에서 다시 채울 수 있다.
        void makeExamples(word.id).then(() => makeMemo(word.id)).catch(() => {});
        return word;
      },
      makeMemo,
      setNotes: async (id, notes) => {
        await api.setNotes(id, notes);
        patch(id, notes);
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
    [words, error, making, memoing, makeExamples, makeMemo, load, patch],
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
