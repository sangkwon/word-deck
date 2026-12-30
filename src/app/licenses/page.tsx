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
      <p>이 앱과 앱에 들어 있는 라이브러리, 글꼴, 사전 자료의 라이선스입니다.</p>
      <h2>사전 자료</h2>
      <ul>
        <li>
          <a href="https://krdict.korean.go.kr">한국어기초사전</a>: 국립국어원. <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/">CC BY-SA 2.0 KR</a>. 검색 결과에서 필요한 부분만 뽑아 씁니다.
        </li>
        <li>
          <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</a>: Electronic Dictionary Research and Development Group.{" "}
          <a href="https://www.edrdg.org/edrdg/licence.html">EDRDG 라이선스</a>(CC BY-SA 4.0). 아래 jmdict-ko를 통해 씁니다.
        </li>
        <li>
          <a href="https://github.com/kongchu2/jmdict-ko">jmdict-ko</a>: kongchu2. <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. JMdict의 뜻을 AI로 한국어로 옮긴 자료입니다. 옛말과 고유한 이름을
          빼고, 뜻과 품사를 줄여 씁니다.
        </li>
        <li>
          <a href="https://github.com/rspeer/wordfreq">wordfreq</a>: Robyn Speer. <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. 흔한 말을 먼저 보여 주는 데 단어 빈도를 씁니다. 바탕이 된 자료는{" "}
          <a href="https://github.com/rspeer/wordfreq#license">wordfreq의 안내</a>에 있습니다.
        </li>
      </ul>
      <h2>앱, 라이브러리, 글꼴</h2>
      <p>이름을 누르면 전문이 열립니다.</p>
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
