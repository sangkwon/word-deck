import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const forbid = (group, message) => ({ "no-restricted-imports": ["error", { patterns: [{ group, message }] }] });

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/core/**"],
    rules: forbid(["@/*", "**/adapters/**", "**/server/**", "**/client/**", "**/app/**"], "core는 바깥 코드를 import하지 않습니다."),
  },
  {
    files: ["src/client/**", "src/app/**/*.tsx"],
    rules: forbid(["@/adapters/*", "@/server/*", "**/adapters/**", "**/server/**"], "화면은 서버 API만 호출합니다."),
  },
  globalIgnores([".next/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
]);
