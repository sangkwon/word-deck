"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { guestWords } from "@/core/samples";
import type { Word, WordEdit } from "@/core/types";
import { useAccount, useGuest, useNeedsConsent } from "./account";
import { api, ApiFailure, messageOf } from "./api";

/** 다른 화면이나 새로고침 전에 시작한 예문이 끝났는지 묻는 간격(밀리초) */
const CHECK_EVERY = 3_000;

type NewWordInput = Parameters<typeof api.addWord>[0];

type Store = {
  words: Word[] | null;
  error: string;
  reload: () => void;
  add: (w: NewWordInput) => Promise<Word>;
  remove: (id: string) => Promise<void>;
  setHidden: (id: string, hidden: boolean) => Promise<void>;
  /** 보낸 항목만 고친다. 일본어를 바꾸면 예문을 새로 만든다. */
  edit: (id: string, edit: Partial<WordEdit>) => Promise<void>;
  /** 빈 메모를 AI로 채운다. 덧붙일 말이 없으면 빈 문자열 */
  makeMemo: (id: string) => Promise<string>;
  /** 메모를 만드는 중인 단어 */
  memoing: ReadonlySet<string>;
  /** 예문을 만드는 중인 단어. 새로고침 전에 시작한 것도 들어간다 */
  making: ReadonlySet<string>;
  makeExamples: (id: string) => Promise<void>;
};

const Context = createContext<Store | null>(null);

export function useWords(): Store {
  const store = use(Context);
  if (!store) throw new Error("WordsProvider가 없습니다.");
  return store;
}

const none: ReadonlySet<string> = new Set();
const refuse = () => Promise.reject(new Error("로그인해야 쓸 수 있습니다."));
/** 서버의 단어장이 없을 때. 단어를 바꾸는 기능은 화면에 나오지 않는다. */
const READ_ONLY = { making: none, memoing: none, add: refuse, remove: refuse, setHidden: refuse, edit: refuse, makeMemo: refuse, makeExamples: refuse };

/** 로그인했으면 내 단어, 아니면 예시 단어를 준다. */
export function WordsProvider({ children }: { children: ReactNode }) {
  const { account, error, reload } = useAccount();
  const guest = useGuest();
  const waiting = useNeedsConsent();
  if (!account || guest || waiting) return <Context value={{ ...READ_ONLY, words: guest ? guestWords : null, error, reload }}>{children}</Context>;
  return <MyWords key={account.email}>{children}</MyWords>;
}

function MyWords({ children }: { children: ReactNode }) {
  const [words, setWords] = useState<Word[] | null>(null);
  const [error, setError] = useState("");
  const [requested, setRequested] = useState<ReadonlySet<string>>(new Set());
  const [memoing, setMemoing] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(() => api.words().then(setWords, (e) => setError(messageOf(e))), []);
  useEffect(() => void load(), [load]);

  const patch = useCallback((id: string, change: Partial<Word>) => {
    setWords((list) => list?.map((w) => (w.id === id ? { ...w, ...change } : w)) ?? null);
  }, []);

  const elsewhere = (words ?? []).filter((w) => w.examplesStatus === "making" && !requested.has(w.id)).map((w) => w.id).join();
  useEffect(() => {
    if (!elsewhere) return;
    const check = (id: string) =>
      api.word(id).then(
        ({ examples, examplesStatus }) => examplesStatus !== "making" && patch(id, { examples, examplesStatus }),
        (e) => e instanceof ApiFailure && e.code === "not_found" && setWords((list) => list?.filter((w) => w.id !== id) ?? null),
      );
    const timer = setInterval(() => elsewhere.split(",").forEach((id) => void check(id)), CHECK_EVERY);
    return () => clearInterval(timer);
  }, [elsewhere, patch]);
  const making = useMemo(() => new Set([...requested, ...elsewhere.split(",").filter(Boolean)]), [requested, elsewhere]);

  const makeExamples = useCallback(
    async (id: string) => {
      setRequested((s) => new Set(s).add(id));
      try {
        patch(id, { examples: await api.makeExamples(id), examplesStatus: "ready" });
      } catch (e) {
        patch(id, { examplesStatus: e instanceof ApiFailure && e.code === "in_progress" ? "making" : "failed" });
      } finally {
        setRequested((s) => new Set([...s].filter((x) => x !== id)));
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
      edit: async (id, edit) => {
        const before = words?.find((w) => w.id === id);
        const word = await api.editWord(id, edit);
        patch(id, word);
        if (before && before.term !== word.term && !word.examples.length) void makeExamples(id);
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
