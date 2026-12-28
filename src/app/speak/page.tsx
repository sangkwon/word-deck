"use client";

import { useEffect, useRef, useState } from "react";
import { GoogleButton, useAccount, useGuest } from "@/client/account";
import { api, messageOf } from "@/client/api";
import { RecordingConsent } from "@/client/consent";
import { micMessage, startRecording, type Recorder } from "@/client/recorder";
import { BARS, loadClip, playExample, SLOW } from "@/client/sound";
import { EmptyNotice, SpeakerIcon } from "@/client/ui";
import { WithWords } from "@/client/words-context";
import type { AssessResult } from "@/core/ports";
import { shuffle } from "@/core/quiz/quiz";
import { furigana } from "@/core/text";
import type { Example, Word } from "@/core/types";

export default function Page() {
  return <WithWords>{(words) => <Speak words={words} />}</WithWords>;
}

function Speak({ words }: { words: Word[] }) {
  const [sentences] = useState(() => shuffle(words.filter((w) => !w.hidden).flatMap((w) => w.examples)));
  const [n, setN] = useState(0);
  if (!sentences.length) return <EmptyNotice>예문이 있는 단어가 없습니다. 단어를 추가하면 예문이 만들어집니다.</EmptyNotice>;
  const example = sentences[n];
  return <Sentence key={example.id} example={example} no={n + 1} total={sentences.length} onNext={() => setN((n + 1) % sentences.length)} />;
}

type Step = "idle" | "starting" | "recording" | "checking";

function Sentence({ example, no, total, onNext }: { example: Example; no: number; total: number; onNext: () => void }) {
  const [step, setStep] = useState<Step>("idle");
  const [model, setModel] = useState<number[] | null>(null);
  const [noClip, setNoClip] = useState(false);
  const [mine, setMine] = useState<number[] | null>(null);
  const [result, setResult] = useState<AssessResult | null>(null);
  const [error, setError] = useState("");
  const guest = useGuest();
  const canRecord = useAccount().account?.recording ?? false;
  const [asking, setAsking] = useState(false);
  const recorder = useRef<Recorder | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    // 이미 만들어 둔 음성만 미리 받는다. 없는 음성은 처음 들을 때 만든다.
    if (example.hasAudio) loadClip(example.id).then((c) => alive.current && setModel(c.peaks), () => {});
    return () => {
      alive.current = false;
      recorder.current?.cancel();
    };
  }, [example]);

  const listen = async (rate?: number) => {
    const clip = await playExample(example, rate);
    if (!alive.current) return;
    setModel(clip?.peaks ?? null);
    setNoClip(!clip);
  };

  const record = async () => {
    if (step === "recording") return recorder.current?.stop();
    if (step !== "idle") return;
    setError("");
    setResult(null);
    setMine(null);
    setStep("starting");
    try {
      const r = await startRecording();
      if (!alive.current) return r.cancel();
      recorder.current = r;
      setStep("recording");
      const { wav, peaks } = await r.result;
      if (!alive.current) return;
      setMine(peaks);
      setStep("checking");
      try {
        const assessed = await api.assess(example.id, wav);
        if (alive.current) setResult(assessed);
      } catch (e) {
        if (alive.current) setError(messageOf(e));
      }
    } catch (e) {
      if (alive.current) setError(micMessage(e));
    }
    if (alive.current) setStep("idle");
  };

  const retry = result?.segments.filter((s) => s.verdict === "retry") ?? [];
  const heard = retry.map((s) => s.heard).filter(Boolean);
  const message =
    error ||
    (step === "recording"
      ? "다 읽으면 ‘녹음 끝내기’를 누르세요."
      : step === "checking"
        ? "발음을 확인하는 중입니다."
        : !result
          ? ""
          : result.status === "no_speech"
            ? "말소리가 들리지 않았습니다. 다시 녹음해 주세요."
            : retry.length
              ? "파란색 부분을 다시 들어 보고 한 번 더 읽어 보세요."
              : "모두 맞게 읽었습니다.");

  return (
    <main className="stack">
      <section className="pane sentence-pane">
        <div className="count">
          {guest && "예시 문장 "}
          {no} / {total}
        </div>
        <h1>{step === "recording" ? "지금 소리 내어 읽으세요" : "듣고 따라 읽으세요"}</h1>
        <div lang="ja" className="segments">
          {example.segments.map((s, i) => (
            <span key={i} className={result?.segments[i]?.verdict === "retry" ? "segment retry" : "segment"}>
              <span className="furigana">{furigana(s.text, s.reading)}</span>
              <span>{s.text}</span>
            </span>
          ))}
        </div>
        <div className="translation">{example.meaningKo}</div>
        <div aria-live="polite" className="speak-message">
          {message}
          {heard.length > 0 && (
            <div>
              들린 소리: <span lang="ja">{heard.join(", ")}</span>
            </div>
          )}
        </div>
      </section>
      <section className="pane tray" aria-label="소리 비교">
        <div className="tray-inner">
          <div className="wave-row">
            <div className="wave-label">기준 발음</div>
            {noClip ? <div className="bars-note">지금은 기기 음성으로 들려드려요.</div> : <Bars peaks={model} />}
            <div className="buttons">
              <button type="button" className="btn pill white" disabled={step === "recording"} onClick={() => void listen()}>
                <SpeakerIcon />
                듣기
              </button>
              <button type="button" className="btn pill outline" disabled={step === "recording"} onClick={() => void listen(SLOW)}>
                천천히
              </button>
            </div>
          </div>
          <div className="wave-row">
            <div className="wave-label">내 발음</div>
            {guest ? <div>로그인하면 내 발음을 녹음하고, 다시 읽을 부분을 확인할 수 있습니다.</div> : !canRecord ? <div>녹음을 보내는 데 동의하면 다시 읽을 부분을 알려 줍니다.</div> : <Bars peaks={mine} accent />}
            <div className="buttons">
              {guest ? (
                <GoogleButton />
              ) : (
                <button
                  type="button"
                  className="btn pill accent"
                  disabled={step === "starting" || step === "checking"}
                  aria-expanded={canRecord ? undefined : asking}
                  onClick={() => (canRecord ? void record() : setAsking(!asking))}
                >
                  {step === "recording" ? "녹음 끝내기" : mine ? "다시 녹음" : "녹음 시작"}
                </button>
              )}
              <button type="button" className="btn pill outline" disabled={total < 2} onClick={onNext}>
                다음 문장
              </button>
            </div>
          </div>
          {asking && !canRecord && <RecordingConsent onClose={() => setAsking(false)} />}
        </div>
      </section>
    </main>
  );
}

function Bars({ peaks, accent }: { peaks: number[] | null; accent?: boolean }) {
  return (
    <div aria-hidden="true" className={accent ? "bars accent" : "bars"}>
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} style={{ height: peaks ? `${Math.max(6, peaks[i] * 100)}%` : 4, opacity: peaks ? 1 : 0.5 }} />
      ))}
    </div>
  );
}
