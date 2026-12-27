"use client";

import { useGuest } from "@/client/account";
import { useQuiz } from "@/client/quiz";
import { playExample } from "@/client/sound";
import { EmptyNotice, Ruby, SpeakerIcon, WordRuby } from "@/client/ui";
import { WithWords } from "@/client/words-context";
import { aroundBlank, makeBlankQuiz } from "@/core/quiz/quiz";
import type { Word } from "@/core/types";

export default function Page() {
  return <WithWords>{(words) => <Blank words={words} />}</WithWords>;
}

function Blank({ words }: { words: Word[] }) {
  const q = useQuiz("blank", () => makeBlankQuiz(words));
  const guest = useGuest();
  if (!q.question) return <EmptyNotice>단어가 4개 이상이고 예문이 있어야 빈칸 채우기를 할 수 있습니다.</EmptyNotice>;
  const { word, options, example: e } = q.question;
  const done = q.picked !== null;
  const { before, after } = aroundBlank(e, word);

  return (
    <main className="stack">
      <section className="pane sentence-pane">
        <div className="count">
          {guest && "예시 단어 "}
          {q.index + 1} / {q.total}
        </div>
        <h1>빈칸에 들어갈 단어를 고르세요</h1>
        <div lang="ja" className="sentence">
          <Ruby parts={before} />
          <span className={done ? "slot filled" : "slot"}>{done ? <WordRuby word={word} /> : <span className="sr-only">빈칸</span>}</span>
          <Ruby parts={after} />
        </div>
        <div className="translation">{e.meaningKo}</div>
        <button type="button" className="btn pill outline" style={{ visibility: done ? "visible" : "hidden" }} onClick={() => void playExample(e)}>
          <SpeakerIcon />
          문장 듣기
        </button>
      </section>
      <section className="pane tray" aria-label="보기">
        <div className="tray-inner">
          <div className="tiles">
            {options.map((o, i) => {
              const state = !done ? "" : o === word ? "right" : o === q.picked ? "wrong" : "";
              return (
                <button key={o.id} type="button" data-option className={`tile ${state}`} aria-disabled={done} onClick={() => q.pick(o)}>
                  <span className="key" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span lang="ja" className="term">
                    <WordRuby word={o} />
                  </span>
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
                  {q.correct ? "맞았습니다. " : "정답: "}
                  <span lang="ja">
                    {word.term}({word.reading})
                  </span>
                  {q.last && ` ${q.total}문장 중 ${q.right}문장을 맞혔습니다.`}
                </>
              )}
            </div>
            {done && (
              <button type="button" className="btn dark" onClick={q.next}>
                {q.last ? "다시 풀기" : "다음 문장"}
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
