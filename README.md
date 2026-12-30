# word-deck

한국어나 일본어로 단어를 찾아 모으고, 듣고, 퀴즈와 따라 읽기로 익히는 웹앱입니다. Next.js, Supabase, Gemini, [한국어기초사전](https://krdict.korean.go.kr), [jmdict-ko](https://github.com/kongchu2/jmdict-ko)를 씁니다.

## 실행

```sh
npm ci
WORD_DECK_DEMO=1 npm run dev   # 키 없이 예시 데이터로
```

실제 데이터로 돌리려면 `.env.example`을 `.env.local`로 복사해 값을 채웁니다. Vercel에서는 같은 이름의 환경 변수로 넣습니다.

DB는 Supabase의 SQL Editor에서 `supabase/migrations/`의 파일을 이름 순서대로 한 번씩 실행해 만듭니다. `supabase/tests/`는 CI용이므로 실행하지 않습니다. 일본어 사전 자료는 [supabase/dictionary](supabase/dictionary/README.md)를 보고 넣습니다. 없으면 일본어는 Gemini로 찾습니다.

### Google 로그인

단어장은 로그인해야 쓸 수 있습니다. `SUPABASE_PUBLISHABLE_KEY`가 없으면 로그인할 수 없고, 단어장도 열리지 않습니다.

1. [Google Cloud](https://console.cloud.google.com/auth/clients)에서 웹 애플리케이션 클라이언트를 만들고, 승인된 리디렉션 URI에 `https://<Supabase 프로젝트>.supabase.co/auth/v1/callback`을 넣습니다.
   연령대를 확인하려면 같은 프로젝트에서 People API를 켜고, 데이터 액세스에 `https://www.googleapis.com/auth/profile.agerange.read`(민감하지 않은 범위)를 추가합니다. 켜지 않으면 본인이 체크한 것으로만 받습니다.
   유럽경제지역, 스위스, 영국의 새 가입은 Vercel이 붙이는 `x-vercel-ip-country`로 막습니다. 나라 목록은 `src/core/region.ts`에 있습니다.
2. Supabase의 Authentication > Sign In / Providers에서 Google을 켜고 클라이언트 ID와 보안 비밀을 넣습니다.
3. Authentication > URL Configuration에서 Site URL에 배포 주소를, Redirect URLs에 `<배포 주소>/auth/callback`을 넣습니다.
4. 처음 로그인하면 연령(만 18세 이상), 이용약관, 처리방침, Google 전달을 확인해야 단어장이 열립니다.
5. 2번 화면의 'Allow new users to sign up'이 켜져 있으면 Google 계정이 있는 누구나 가입할 수 있습니다. 끄면 이미 가입한 사람만 로그인할 수 있습니다. 'Allow anonymous sign-ins'는 쓰지 않으므로 꺼 둡니다.

## 개인정보

사용자에게 보여 주는 글은 앱의 `/privacy`(`src/app/privacy/page.tsx`)이고, 이용약관은 `/terms`(`src/app/terms/page.tsx`)입니다. 둘 다 첫 화면 맨 아래에 링크가 있어야 합니다. 약관을 바꿀 때도 버전을 올립니다. 저장하거나 밖으로 보내는 것을 바꾸면 그 글과 아래 내용을 고치고, `src/core/consent.ts`의 `CONSENT_VERSION`을 올려 다시 확인받습니다. 동의 화면의 내용도 `src/client/consent.tsx`에서 함께 고칩니다.

광고, 방문자 분석, 추적 코드를 넣지 않았습니다. 쿠키는 Google로 로그인할 때만 만들고, 로그인을 유지하는 데만 씁니다.

단어장은 로그인한 본인만 보고 고칠 수 있습니다. 로그인하지 않으면 앱에 들어 있는 예시 단어만 나오고, 단어와 녹음을 받거나 외부 서비스에 보내지 않습니다. 검색 엔진에는 첫 화면, 이용약관, 처리방침만 나오게 하고, 나머지 화면은 빼 달라고 표시해 두었습니다(`next.config.ts`).

사전 검색어와 결과, 단어 음성은 계정과 연결하지 않고 함께 씁니다. 일본어를 치는 동안에는 후보를 찾으려고 친 글자를 앱 서버와 Supabase로 보내지만, 저장하지 않고 다른 회사에는 보내지 않습니다. 검색칸에 개인정보를 적지 마세요.

### 저장하는 것

| 위치 | 내용 |
| --- | --- |
| Supabase | 단어, 예문과 예문 음성, 퀴즈 기록, 따라 읽기 결과(들린 소리 포함), 사전 검색어와 결과, 단어 음성, 날짜별 외부 API 호출 수, 확인하고 동의한 시각과 버전 |
| Supabase(로그인한 경우) | Google 계정의 이메일, 이름, 프로필 사진 주소, 로그인 시각과 IP 주소, 브라우저 종류. 비밀번호는 받지 않습니다. 연령대와 접속한 나라는 확인만 하고 저장하지 않습니다 |
| 브라우저(쿠키) | 로그인 정보. 로그아웃하면 지웁니다 |
| 브라우저(localStorage) | 가나 글자판을 켰는지 여부, 화면 테마, 단어 표시, 소리 설정 |

따라 읽기 녹음은 따로 동의한 사람만 쓸 수 있고, 파일은 저장하지 않습니다. 동의는 설정에서 거둘 수 있습니다. 설정에서 내려받는 단어장 파일에는 단어, 발음, 메모, 예문, 추가한 날짜가 들어갑니다. 파일은 사용자의 기기에만 저장되고, 가져올 때는 파일 속 단어만 서버로 보냅니다.

단어를 지우면 그 단어의 예문, 예문 음성, 퀴즈와 따라 읽기 기록도 지워지지만, 사전 검색어와 결과, 단어 음성은 남습니다. 설정에서 탈퇴하면 계정, 단어, 예문과 음성, 학습 기록, 동의 기록을 모두 바로 지웁니다. 단어의 일본어를 고치면 예문과 음성, 따라 읽기 기록을 지우고 예문을 새로 만듭니다.

### 밖으로 보내는 것

| 받는 곳 | 내용 |
| --- | --- |
| [한국어기초사전](https://krdict.korean.go.kr) | 사전에서 찾는 한국어 |
| Google Gemini | 사전에 없는 한국어와 일본어 검색어, 예문을 만들 단어와 뜻, 음성으로 만들 예문, 따라 읽기 녹음 |
| Google Cloud Text-to-Speech | 단어의 읽기. 키를 넣었고 설정에서 클라우드 음성을 골랐을 때만 보냅니다 |
| Azure Speech | 따라 읽기 녹음과 그 문장. 키를 넣었을 때만 Gemini 대신 씁니다 |

외부 서비스에는 앱 서버가 대신 요청하므로 사용자의 IP 주소를 넘기지 않습니다. 단어를 읽어 주는 소리는 기본이 브라우저 내장 음성이라, 브라우저에 따라 그 제조사의 서버를 거칠 수 있습니다.

Gemini를 무료 등급으로 쓰면 Google이 보낸 내용과 답을 제품 개선에 쓰고, 사람이 검토할 수도 있습니다. **따라 읽기 녹음도 해당합니다.** 유료 등급은 제품 개선에 쓰지 않습니다. 자세한 내용은 [Gemini API 약관](https://ai.google.dev/gemini-api/terms)에 있습니다(2026년 12월 확인).

### 서버 기록

앱을 배포한 Vercel은 접속 시각, 주소 경로, 브라우저 종류 같은 [요청 기록](https://vercel.com/docs/logs/runtime)을 자동으로 남깁니다. Vercel의 방문자 분석(Web Analytics)은 켜지 않았습니다.

## 구조

| 위치 | 역할 |
| --- | --- |
| `src/core` | 앱 로직과 외부 서비스 인터페이스(`ports`). 바깥 코드를 import하면 lint 오류 |
| `src/adapters` | 인터페이스 구현: Supabase, 한국어기초사전, Gemini, 발음 평가, 데모 |
| `src/server` | 환경 변수를 읽어 구현체를 고르는 곳 |
| `src/client`, `src/app` | 화면과 API 경로. 화면은 `/api`만 호출 |

### 발음 평가 바꾸기

1. `src/adapters/pronunciation/`에 `PronunciationAssessor` 구현을 추가하고 `index.ts`에 등록합니다.
2. `tests/adapters.test.ts`의 공통 약속 목록에 넣습니다.
3. `PRONUNCIATION_PROVIDER` 값을 바꿔 다시 배포합니다. 화면, API, DB는 그대로입니다.

## 확인

```sh
npm run lint && npm run typecheck && npm test
npm run build && npm run e2e
```

## 라이선스

코드는 [MIT](LICENSE)입니다. 앱이 보여 주는 한국어기초사전 자료는 국립국어원의 것으로, [CC BY-SA 2.0 KR](https://creativecommons.org/licenses/by-sa/2.0/kr/)을 따릅니다. 일본어 사전 자료는 [EDRDG](https://www.edrdg.org/edrdg/licence.html)의 JMdict를 옮긴 jmdict-ko와 wordfreq로 만들었고, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)을 따릅니다.

앱에 들어가는 라이브러리와 글꼴의 고지문은 `/licenses`(`src/app/licenses/page.tsx`)에서 보여 줍니다. 화면 코드에 새 패키지나 글꼴을 쓰면 그 목록에도 넣습니다. 패키지에 고지문이 없는 것은 `licenses/`에 둡니다.
