import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
/** 가짜 Supabase에 이어 로그인을 시험하는 서버 */
export const LOGIN_PORT = 3101;
export const FAKE_SUPABASE_PORT = 3102;

export default defineConfig({
  testDir: "e2e",
  // 데모 저장소 하나를 같이 쓰므로 차례로 돌린다.
  workers: 1,
  use: {
    baseURL: `http://localhost:${PORT}`,
    permissions: ["microphone"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 860 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: `npx next start -p ${PORT}`, port: PORT, env: { WORD_DECK_DEMO: "1" }, reuseExistingServer: false },
    { command: `node e2e/fake-supabase.mjs ${FAKE_SUPABASE_PORT}`, port: FAKE_SUPABASE_PORT, reuseExistingServer: false },
    {
      command: `npx next start -p ${LOGIN_PORT}`,
      port: LOGIN_PORT,
      env: { WORD_DECK_DEMO: "", SUPABASE_URL: `http://localhost:${FAKE_SUPABASE_PORT}`, SUPABASE_SECRET_KEY: "test-secret", SUPABASE_PUBLISHABLE_KEY: "test-publishable", NODE_OPTIONS: "--import ./e2e/fake-google.mjs" },
      reuseExistingServer: false,
    },
  ],
});
