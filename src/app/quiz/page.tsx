"use client";

import { useState } from "react";
import { useGuest } from "@/client/account";
import { useQuiz } from "@/client/quiz";
import { speak } from "@/client/sound";
import { EmptyNotice, SpeakerIcon } from "@/client/ui";
import { WithWords } from "@/client/words-context";
import { makeWordQuiz } from "@/core/quiz/quiz";
import { meaningsOf } from "@/core/words/senses";
import type { Word } from "@/core/types";

type Mode = "text" | "sound";
const MODES = [
  ["text", "글자 보고 맞히기"],
  ["sound", "소리 듣고 맞히기"],
] as const;

export default function Page() {
  const [mode, setMode] = useState<Mode>("text");
  return <WithWords>{(words) => <Quiz key={mode} words={words} mode={mode} setMode={setMode} />}</WithWords>;
}

function Quiz({ words, mode, setMode }: { words: Word[]; mode: Mode; setMode: (m: Mode) => void }) {
  const q = useQuiz(mode, () => makeWordQuiz(words, mode));
  const guest = useGuest();
  if (!q.question) return <EmptyNotice>뜻이 서로 다른 단어가 4개 이상 있어야 퀴즈를 풀 수 있습니다.</EmptyNotice>;
  const { word, options } = q.question;
  const done = q.picked !== null;

  return (
    <main className="split">
      <section className="pane card-pane" aria-label="문제">
        <div className="cards">
          <div className="card">
            {(mode === "text" || done) && (
              <>
                <div lang="ja" className="card-reading">
                  {word.reading !== word.term ? word.reading : ""}
                </div>
                <div lang="ja" className="card-term" style={{ "--chars": [...word.term].length } as React.CSSProperties}>
                  {word.term}
                </div>
              </>
            )}
            <button type="button" className="btn pill outline" onClick={() => speak(word.reading)}>
              <SpeakerIcon />
              {mode === "sound" && !done ? "소리 듣기" : "발음 듣기"}
            </button>
          </div>
        </div>
      </section>
      <section className="pane answer-pane">
        <div className="quiz-top">
          <div className="modes" role="group" aria-label="문제 방식">
            {MODES.map(([m, label]) => (
              <button key={m} type="button" aria-pressed={m === mode} onClick={() => setMode(m)}>
                {label}
              </button>
            ))}
          </div>
          <div className="count">
            {guest && "예시 단어 "}
            {q.index + 1} / {q.total}
          </div>
        </div>
        <h1>알맞은 뜻을 고르세요</h1>
        <div className="options">
          {options.map((o, i) => {
            const state = !done ? "" : o === word ? "right" : o === q.picked ? "wrong" : "";
            return (
              <button key={o.id} type="button" data-option className={`option ${state}`} aria-disabled={done} onClick={() => q.pick(o)}>
                <span className="key" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="option-text">{o.meaningKo}</span>
                <span className="tag">{state === "right" ? "정답" : state === "wrong" ? "내가 고른 답" : ""}</span>
              </button>
            );
          })}
        </div>
        <div className="quiz-foot">
          <div aria-live="polite">
            {!done ? (
              <span className="key-hint">키보드 1, 2, 3, 4로도 고를 수 있어요.</span>
            ) : (
              <>
                {q.correct ? "맞았습니다." : `정답은 ‘${word.meaningKo}’입니다.`}
                {word.senses.length > 1 && ` 다른 뜻: ${meaningsOf({ senses: word.senses.slice(1) })}.`}
                {q.last && ` ${q.total}문제 중 ${q.right}문제를 맞혔습니다.`}
              </>
            )}
          </div>
          {done && (
            <button type="button" className="btn dark" onClick={q.next}>
              {q.last ? "다시 풀기" : "다음 문제"}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
