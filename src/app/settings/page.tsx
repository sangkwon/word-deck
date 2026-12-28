"use client";

import Link from "next/link";
import { AccountSection } from "@/client/account";
import { saveSettings, useSettings } from "@/client/settings";
import { SettingsBack } from "@/client/ui";
import { WordbookFile } from "@/client/wordbook-file";
import { CONTACT } from "@/core/consent";
import { THEMES, type Theme } from "@/core/theme";

const THEME_LABELS: Record<Theme, string> = { system: "기기 설정", light: "라이트", dark: "다크" };

export default function Page() {
  const settings = useSettings();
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
      <WordbookFile />
      <AccountSection />
      <p className="settings-foot">
        화면과 단어 표시 설정은 이 기기에만 저장됩니다.
        <br />
        <Link href="/privacy">개인정보 처리방침</Link> · 문의 <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </main>
  );
}
