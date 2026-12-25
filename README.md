# word-deck

한국어나 일본어로 단어를 찾아 모으고, 듣고, 퀴즈와 따라 읽기로 익히는 웹앱입니다. Next.js, Supabase, Gemini, 한국어기초사전을 씁니다.

## 실행

```sh
npm ci
WORD_DECK_DEMO=1 npm run dev   # 키 없이 예시 데이터로
```

실제 데이터로 돌리려면 `.env.example`을 `.env.local`로 복사해 값을 채웁니다. Vercel에서는 같은 이름의 환경 변수로 넣습니다.

DB는 Supabase의 SQL Editor에서 `supabase/migrations/`의 파일을 이름 순서대로 한 번씩 실행해 만듭니다. `supabase/tests/`는 CI용이므로 실행하지 않습니다.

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
