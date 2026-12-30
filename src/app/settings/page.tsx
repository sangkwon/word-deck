"use client";

import Link from "next/link";
import { useState } from "react";
import { AccountSection, useAccount } from "@/client/account";
import { playVoiceSample } from "@/client/sound";
import { saveSettings, useSettings, WORD_VOICES, type WordVoice } from "@/client/settings";
import { SettingsBack } from "@/client/ui";
import { WordbookFile } from "@/client/wordbook-file";
import { CONTACT } from "@/core/consent";
import { THEMES, type Theme } from "@/core/theme";

const THEME_LABELS: Record<Theme, string> = { system: "기기 설정", light: "라이트", dark: "다크" };
const VOICE_LABELS: Record<WordVoice, string> = { device: "기기 음성", "Neural2-B": "클라우드 여성", "Neural2-C": "클라우드 남성" };

export default function Page() {
  const settings = useSettings();
  const { account } = useAccount();
  const cloud = account?.cloudVoice ?? false;
  const [voiceFailed, setVoiceFailed] = useState(false);
  const pickVoice = async (wordVoice: WordVoice) => {
    saveSettings({ wordVoice });
    setVoiceFailed(false);
    if (!(await playVoiceSample(wordVoice))) setVoiceFailed(true);
  };
  return (
    <main className="pane settings">
      <div>
        <SettingsBack />
        <h1>설정</h1>
      </div>
      <section aria-labelledby="s-screen">
        <h2 id="s-screen">화면</h2>
        <div className="setting theme-setting">
          <span>
            <span className="setting-name" id="s-theme">테마</span>
            <span className="setting-note">기기 설정을 고르면 기기의 라이트·다크를 따라갑니다.</span>
          </span>
          <div className="modes" role="group" aria-labelledby="s-theme">
            {THEMES.map((theme) => (
              <button key={theme} type="button" aria-pressed={settings.theme === theme} onClick={() => saveSettings({ theme })}>
                {THEME_LABELS[theme]}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section aria-labelledby="s-words">
        <h2 id="s-words">단어 표시</h2>
        <label className="setting">
          <span>
            <span className="setting-name">한글 발음 보기</span>
            <span className="setting-note">
              읽기 옆에 한글 발음을 함께 보여 줍니다. <span className="nowrap">예: <span lang="ja">さんぽ</span> 산포</span>
            </span>
          </span>
          <input type="checkbox" role="switch" checked={settings.showHangul} onChange={(e) => saveSettings({ showHangul: e.target.checked })} />
        </label>
      </section>
      <section aria-labelledby="s-sound">
        <h2 id="s-sound">소리</h2>
        <div className="setting theme-setting">
          <span>
            <span className="setting-name" id="s-voice">단어 읽는 소리</span>
            <span className="setting-note">
              {account && !cloud
                ? account.enabled && account.email === null
                  ? "로그인하면 클라우드 음성을 고를 수 있습니다."
                  : "클라우드 음성이 아직 연결되지 않아 기기 음성으로 읽습니다."
                : "클라우드 음성은 모든 기기에서 같습니다."}
            </span>
          </span>
          <div className="modes" role="group" aria-labelledby="s-voice">
            {WORD_VOICES.map((v) => (
              <button key={v} type="button" disabled={v !== "device" && !cloud} aria-pressed={(cloud ? settings.wordVoice : "device") === v} onClick={() => void pickVoice(v)}>
                {VOICE_LABELS[v]}
              </button>
            ))}
          </div>
          {voiceFailed && <p role="alert">클라우드 음성을 받지 못했습니다. 잠시 뒤 화면을 새로 고쳐 주세요.</p>}
        </div>
      </section>
      <WordbookFile />
      <AccountSection />
      <section aria-labelledby="s-about">
        <h2 id="s-about">정보</h2>
        <dl className="about">
          <dt>사전 자료</dt>
          <dd>
            국립국어원 <a href="https://krdict.korean.go.kr">한국어기초사전</a> (
            <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/">CC BY-SA 2.0 KR</a>), 일부 가공
            <br />
            <a href="https://www.edrdg.org/">Electronic Dictionary Research and Development Group</a>의{" "}
            <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</a>를 <a href="https://www.edrdg.org/edrdg/licence.html">라이선스</a>에 따라 씁니다. 한국어 뜻은{" "}
            <a href="https://github.com/kongchu2/jmdict-ko">jmdict-ko</a>, 단어 빈도는 <a href="https://github.com/rspeer/wordfreq">wordfreq</a> (모두{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>), 일부 가공
          </dd>
          <dt>글꼴</dt>
          <dd>IBM Plex Sans KR, Klee One (SIL OFL 1.1)</dd>
          <dt>소스 코드</dt>
          <dd>
            <a href="https://github.com/sangkwon/word-deck">github.com/sangkwon/word-deck</a> (MIT)
          </dd>
          <dt>라이선스</dt>
          <dd>
            <Link href="/licenses">오픈소스 라이선스</Link>
          </dd>
        </dl>
      </section>
      <p className="settings-foot">
        화면, 단어 표시, 소리 설정은 이 기기에만 저장됩니다.
        <br />
        문의 <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </main>
  );
}
