import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SettingsBack } from "@/client/ui";

export const metadata: Metadata = { title: "오픈소스 라이선스 - 일본어 단어장" };
/** 고지문은 빌드할 때 읽어 화면에 넣는다. 파일이 없으면 빌드가 실패한다. */
export const dynamic = "error";

/** 브라우저로 내려가는 라이브러리와 글꼴. 화면 코드에 새 패키지를 쓰면 여기에도 넣는다. */
const NOTICES = [
  ["일본어 단어장(word-deck)", "MIT", "LICENSE"],
  ["React, React DOM, Scheduler", "MIT", "node_modules/react/LICENSE"],
  ["Next.js", "MIT", "node_modules/next/license.md"],
  ["SWC Helpers", "Apache 2.0", "node_modules/@swc/helpers/LICENSE"],
  ["process", "MIT", "node_modules/next/dist/compiled/process/LICENSE"],
  ["core-js", "MIT", "licenses/core-js.txt"],
  ["IBM Plex Sans KR", "SIL OFL 1.1", "licenses/ibm-plex-sans-kr.txt"],
  ["Klee One", "SIL OFL 1.1", "licenses/klee-one.txt"],
] as const;

export default async function Page() {
  const notices = await Promise.all(
    NOTICES.map(async ([name, license, file]) => ({ name, license, text: (await readFile(join(/*turbopackIgnore: true*/ process.cwd(), file), "utf8")).trim() })),
  );
  return (
    <main className="pane doc">
      <SettingsBack />
      <h1>오픈소스 라이선스</h1>
      <p>이 앱과 앱에 들어 있는 라이브러리, 글꼴의 라이선스입니다. 이름을 누르면 전문이 열립니다.</p>
      <div className="licenses">
        {notices.map(({ name, license, text }) => (
          <details key={name}>
            <summary>
              {name} <small>{license}</small>
            </summary>
            <pre lang="en">{text}</pre>
          </details>
        ))}
      </div>
    </main>
  );
}
