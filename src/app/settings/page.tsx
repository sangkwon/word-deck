"use client";

import { useState } from "react";
import { AccountSection, useAccount } from "@/client/account";
import { playVoiceSample } from "@/client/sound";
import { saveSettings, useSettings, WORD_VOICES, type WordVoice } from "@/client/settings";
import { SettingsBack } from "@/client/ui";
import { WordbookFile } from "@/client/wordbook-file";
import { CONTACT } from "@/core/consent";
import { THEMES, type Theme } from "@/core/theme";
import { CLOUD_VOICES, type CloudVoice } from "@/core/voices";

const THEME_LABELS: Record<Theme, string> = { system: "기기 설정", light: "라이트", dark: "다크" };
const VOICE_LABELS: Record<WordVoice, string> = { device: "기기 음성", cloud: "클라우드 음성" };

export default function Page() {
  const settings = useSettings();
  const { account } = useAccount();
  const cloud = account?.cloudVoice ?? false;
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
                : "클라우드 음성은 모든 기기에서 소리가 같습니다."}
            </span>
          </span>
          <div className="modes" role="group" aria-labelledby="s-voice">
            {WORD_VOICES.map((v) => (
              <button key={v} type="button" disabled={v === "cloud" && !cloud} aria-pressed={(cloud ? settings.wordVoice : "device") === v} onClick={() => saveSettings({ wordVoice: v })}>
                {VOICE_LABELS[v]}
              </button>
            ))}
          </div>
        </div>
        {cloud && settings.wordVoice === "cloud" && <Voices current={settings.cloudVoice} />}
      </section>
      <WordbookFile />
      <AccountSection />
      <p className="settings-foot">
        화면, 단어 표시, 소리 설정은 이 기기에만 저장됩니다.
        <br />
        문의 <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </main>
  );
}

function Voices({ current }: { current: CloudVoice }) {
  const [failed, setFailed] = useState(false);
  const pick = async (voice: CloudVoice) => {
    saveSettings({ cloudVoice: voice });
    setFailed(false);
    if (!(await playVoiceSample(voice))) setFailed(true);
  };
  return (
    <div className="setting voice-setting">
      <span>
        <span className="setting-name" id="s-cloud-voice">목소리</span>
        <span className="setting-note">누르면 들려주고, 그 목소리로 바꿉니다.</span>
      </span>
      <div className="voices" role="group" aria-labelledby="s-cloud-voice">
        {CLOUD_VOICES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={current === id} onClick={() => void pick(id)}>
            {label}
          </button>
        ))}
      </div>
      {failed && <p role="alert">이 목소리를 받지 못했습니다. 다른 목소리를 고르거나 잠시 뒤 화면을 새로 고쳐 주세요.</p>}
    </div>
  );
}
