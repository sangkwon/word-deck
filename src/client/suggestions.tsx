import { useEffect, useState, type KeyboardEvent } from "react";
import type { Candidate } from "@/core/types";
import { api } from "./api";

/** 이만큼 입력이 멈추면 찾는다. 빨리 치는 동안의 글자는 건너뛴다. */
const PAUSE_MS = 150;

type Found = { prefix: string; words: Candidate[] };
const NONE: Found = { prefix: "", words: [] };

/** 앞글자가 같은 사전 단어. 새 답이 올 때까지는 이어서 치거나 지운 앞글자의 후보를 그대로 둔다. */
export function useSuggestions(prefix: string): Candidate[] {
  const [found, setFound] = useState(NONE);
  useEffect(() => {
    if (!prefix) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      // 후보는 거드는 것이라, 못 찾아도 알리지 않는다. '사전 검색'은 그대로 쓸 수 있다.
      api.suggest(prefix, stop.signal).then(
        (words) => !stop.signal.aborted && setFound({ prefix, words }),
        () => !stop.signal.aborted && setFound(NONE),
      );
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [prefix]);
  const related = prefix && found.prefix && (prefix.startsWith(found.prefix) || found.prefix.startsWith(prefix));
  return related ? found.words : NONE.words;
}

/** 위아래 화살표로 검색칸과 후보 사이를 옮겨 다닌다. */
export function moveBetweenSuggestions(e: KeyboardEvent<HTMLElement>) {
  // 일본어 자판에서 한자를 고르는 화살표는 건드리지 않는다.
  if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.nativeEvent.isComposing) return;
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("#f-word, .suggestions button")];
  const next = stops[stops.indexOf(e.target as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)];
  if (stops.length < 2 || !stops.includes(e.target as HTMLElement) || !next) return;
  e.preventDefault();
  next.focus();
}

type Props = { words: Candidate[]; saved: (c: Candidate) => boolean; onPick: (c: Candidate) => void };

export function Suggestions({ words, saved, onPick }: Props) {
  return (
    <ul className="suggestions" aria-label="사전 후보">
      {words.map((c) => (
        <li key={`${c.term} ${c.reading}`}>
          <button type="button" onClick={() => onPick(c)}>
            <span lang="ja" className="term">
              {c.term}
            </span>
            {c.term !== c.reading && (
              <span lang="ja" className="reading">
                {c.reading}
              </span>
            )}
            <span className="meaning">{c.meaningKo}</span>
            {saved(c) && <span className="mine">저장함</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
