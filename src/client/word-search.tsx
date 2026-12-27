"use client";

import { useRef, useState, type FormEvent } from "react";
import type { CachedLookup } from "@/core/ports";
import { detectInputLang, isKana, normalizeInput } from "@/core/text";
import type { Candidate, Word, WordSource } from "@/core/types";
import { api, messageOf } from "./api";
import { speak } from "./sound";
import { SpeakerIcon } from "./ui";
import { useWords } from "./words-context";

type Draft = Candidate & { source: WordSource };

/** 찾지 못한 말을 직접 입력할 때의 시작값 */
function blankDraft(query: string): Draft {
  const q = normalizeInput(query);
  const ko = detectInputLang(q) !== "study";
  return { term: ko ? "" : q, reading: isKana(q) ? q : "", meaningKo: ko ? q : "", pos: "other", source: "manual" };
}

type Props = { words: Word[]; query: string; onQuery: (q: string) => void; onAdded: (w: Word) => void };

/** 찾는 칸 하나. 치는 동안에는 단어장 목록이 걸러지고, 제출하면 사전에서 찾아 바로 추가할 수 있다. */
export function WordSearch({ words, query, onQuery, onAdded }: Props) {
  const { add } = useWords();
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [found, setFound] = useState<CachedLookup | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // 답을 기다리는 사이 입력이 바뀌면 늦게 온 답은 버린다.
  const request = useRef(0);

  const saved = (c: Candidate) => words.find((w) => w.term === c.term && w.reading === c.reading);
  const has = (c: Candidate) => saved(c) !== undefined;
  const reset = (message: string) => {
    request.current++;
    setBusy(false);
    setFound(null);
    setDraft(null);
    setHint(message);
  };

  const save = async (d: Draft) => {
    setBusy(true);
    try {
      const word = await add(d);
      onQuery("");
      reset(`추가했습니다: ${word.term}, ${word.meaningKo}`);
      onAdded(word);
      input.current?.focus();
    } catch (e) {
      setHint(messageOf(e));
      setBusy(false);
    }
  };

  const lookup = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !query.trim()) return;
    // 후보가 하나면 Enter를 한 번 더 눌러 바로 추가한다.
    if (found?.candidates.length === 1 && !draft && !has(found.candidates[0])) return save({ ...found.candidates[0], source: found.source });

    reset("사전에서 찾는 중입니다.");
    const mine = request.current;
    setBusy(true);
    try {
      const result = await api.lookup(query);
      if (mine !== request.current) return;
      const n = result.candidates.length;
      setFound(result);
      if (!n) setDraft(blankDraft(query));
      setHint(
        !n
          ? "사전에서 찾지 못했습니다. 직접 채워서 추가할 수 있어요."
          : n > 1
            ? "여러 단어를 찾았습니다. 추가할 단어를 고르세요."
            : has(result.candidates[0])
              ? "이미 단어장에 있는 단어입니다."
              : "맞으면 추가를 누르세요.",
      );
    } catch (err) {
      if (mine !== request.current) return;
      setDraft(blankDraft(query));
      setHint(`${messageOf(err)} 직접 채워서 추가할 수도 있어요.`);
    }
    setBusy(false);
  };

  return (
    <div className="add">
      <form onSubmit={lookup}>
        <label htmlFor="f-word">단어 찾기</label>
        <div className="add-line">
          <input
            ref={input}
            id="f-word"
            type="search"
            autoComplete="off"
            autoCapitalize="off"
            enterKeyHint="search"
            maxLength={40}
            placeholder="소금, 塩, しお"
            aria-describedby="f-hint"
            value={query}
            onChange={(e) => {
              onQuery(e.target.value);
              reset("");
            }}
          />
          <button type="submit" className="btn dark" disabled={busy}>
            사전 검색
          </button>
        </div>
        <div id="f-hint" className="hint" aria-live="polite">
          {hint || "내 단어는 바로 보이고, 새 단어는 사전에서 찾아 추가합니다."}
        </div>
      </form>

      {found && found.candidates.length > 0 && !draft && (
        <ul className="hits" aria-label="사전에서 찾은 단어">
          {found.candidates.map((c) => (
            <li key={`${c.term} ${c.reading}`}>
              <div className="hit-word">
                <span lang="ja" className="term">
                  {c.term}
                </span>
                <span lang="ja">{c.reading}</span>
                <span className="hit-meaning">{c.meaningKo}</span>
                {c.note && <span className="hit-note">{c.note}</span>}
              </div>
              <div className="hit-actions">
                <button type="button" className="icon" aria-label={`${c.term} 발음 듣기`} onClick={() => speak(c.reading)}>
                  <SpeakerIcon />
                </button>
                {has(c) ? (
                  <span className="added">{saved(c)?.hidden ? "감춘 단어" : "추가됨"}</span>
                ) : (
                  <>
                    <button type="button" className="link" aria-label={`${c.term} 고치기`} disabled={busy} onClick={() => setDraft({ ...c, source: found.source })}>
                      고치기
                    </button>
                    <button type="button" className="btn pill accent" aria-label={`${c.term} 추가`} disabled={busy} onClick={() => save({ ...c, source: found.source })}>
                      추가
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {draft && (
        <form
          className="draft"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void save(draft);
          }}
        >
          {(
            [
              ["term", "일본어", "ja"],
              ["reading", "읽기", "ja"],
              ["meaningKo", "뜻", "ko"],
            ] as const
          ).map(([key, label, lang]) => (
            <div key={key}>
              <label htmlFor={`f-${key}`}>{label}</label>
              <input id={`f-${key}`} lang={lang} autoComplete="off" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            </div>
          ))}
          <button type="submit" className="btn pill accent" disabled={busy}>
            추가
          </button>
          {found && found.candidates.length > 0 && (
            <button type="button" className="link" onClick={() => setDraft(null)}>
              취소
            </button>
          )}
        </form>
      )}
    </div>
  );
}
