"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { OPTIONS, type WordQuestion } from "@/core/quiz/quiz";
import { isSample } from "@/core/samples";
import type { QuizKind, Word } from "@/core/types";
import { api } from "./api";

/** 4지선다 진행 상태. 데스크톱에서는 1~4로 고르고 Enter로 넘어간다. */
export function useQuiz<Q extends WordQuestion & { example?: { id: string } }>(kind: QuizKind, make: () => Q[]) {
  const [questions, setQuestions] = useState(make);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<Word | null>(null);
  const [right, setRight] = useState(0);
  const question: Q | undefined = questions[index];
  const last = index === questions.length - 1;

  const pick = (w: Word) => {
    if (picked || !question) return;
    setPicked(w);
    if (w.id === question.word.id) setRight((n) => n + 1);
    if (!isSample(w.id)) api.recordQuiz({ kind, wordId: question.word.id, exampleId: question.example?.id ?? null, chosenWordId: w.id });
  };
  const next = () => {
    setPicked(null);
    if (!last) return setIndex((n) => n + 1);
    setQuestions(make());
    setIndex(0);
    setRight(0);
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !matchMedia("(min-width: 761px)").matches) return;
    const n = Number(/^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1] ?? (/^[1-4]$/.test(e.key) ? e.key : 0));
    if (n && n <= OPTIONS && !picked && question) {
      e.preventDefault();
      pick(question.options[n - 1]);
    } else if (e.key === "Enter" && picked) {
      // 다른 버튼이나 링크에 초점이 있으면 그 버튼의 Enter를 막지 않는다.
      const control = (e.target as Element).closest?.("a, button:not([data-option])");
      if (control) return;
      e.preventDefault();
      next();
    }
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  return { question, index, total: questions.length, last, picked, right, correct: picked?.id === question?.word.id, pick, next };
}
