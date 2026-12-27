"use client";

import { AccountSection } from "@/client/account";
import { saveSettings, useSettings } from "@/client/settings";
import { SettingsBack } from "@/client/ui";
import { WordbookFile } from "@/client/wordbook-file";

export default function Page() {
  const settings = useSettings();
  return (
    <main className="pane settings">
      <div>
        <SettingsBack />
        <h1>설정</h1>
      </div>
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
      <p className="settings-foot">단어 표시 설정은 이 기기에만 저장됩니다.</p>
    </main>
  );
}
