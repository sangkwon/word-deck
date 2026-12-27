import { globSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { LOGIN_PORT } from "../playwright.config";

test.use({ baseURL: `http://localhost:${LOGIN_PORT}` });

test("Google로 로그인하고, 유지되고, 로그아웃한다", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toHaveCount(0);
  // 내 단어만 나오고, 예시 단어와 남의 단어는 없다.
  await expect(page.getByRole("heading", { name: "내 단어 1개" })).toBeVisible();
  await expect(page.getByRole("button", { name: /鍵/ }).first()).toBeVisible();

  await page.getByRole("link", { name: "설정" }).click();
  await expect(page.getByText("tester@example.com")).toBeVisible();
  const saved = await context.cookies();
  expect(saved.length).toBeGreaterThan(0);
  for (const c of saved) {
    expect(c.httpOnly, c.name).toBe(true);
    expect(c.sameSite, c.name).toBe("Lax");
    expect(c.expires, c.name).toBeGreaterThan(Date.now() / 1000 + 300 * 86_400);
  }

  // 첫 토큰은 이미 끝나 간다. 새로 받아 바꿔 저장해야 다시 열어도 로그인이 남는다.
  await page.reload();
  await expect(page.getByText("tester@example.com")).toBeVisible();

  await page.getByRole("button", { name: "로그아웃" }).click();
  await expect(page.getByText("로그인하지 않았습니다")).toBeVisible();
  await page.reload();
  await expect(page.getByText("로그인하지 않았습니다")).toBeVisible();
  expect(await context.cookies()).toHaveLength(0);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "예시 단어 8개" })).toBeVisible();
});

test("돌아온 주소를 두 번 불러도 로그인이 유지된다", async ({ page }) => {
  await page.goto("/");
  const back = page.waitForRequest(/\/auth\/callback\?code=/);
  await page.getByRole("link", { name: "로그인", exact: true }).click();
  const url = (await back).url();
  await expect(page).toHaveURL("/");
  await page.goto(url);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("alert").filter({ hasText: "로그인" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toHaveCount(0);
});

test("로그인하지 못하면 까닭을 알려 준다", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&error_code=signup_disabled");
  await expect(page.getByRole("alert").getByText("등록된 계정만 로그인할 수 있습니다.")).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.goto("/auth/callback?code=wrong");
  await expect(page.getByText("로그인하지 못했습니다.")).toBeVisible();
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toBeVisible();
});

test("로그인 버튼이 있어도 가로로 넘치지 않는다", async ({ page }) => {
  for (const width of [320, 390, 761, 1280])
    for (const path of ["/", "/speak", "/settings"]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.getByRole("banner").getByRole("link", { name: "로그인", exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} ${width}px`).toBeLessThanOrEqual(0);
    }
});

test("로그인하지 않으면 모든 API가 막힌다", async ({ request }) => {
  const routes = globSync("src/app/api/**/route.ts").map((f) => f.replaceAll("\\", "/")).filter((f) => !f.includes("/account/"));
  expect(routes.length).toBeGreaterThan(5);
  for (const file of routes) {
    const path = file.replace("src/app", "").replace("/route.ts", "").replace("[id]", "22222222-2222-4222-8222-222222222222");
    const methods = [...readFileSync(file, "utf8").matchAll(/export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1]);
    expect(methods.length, file).toBeGreaterThan(0);
    for (const method of methods) {
      const res = await request.fetch(path, { method, data: method === "GET" ? undefined : {} });
      expect(res.status(), `${method} ${path}`).toBe(401);
      expect(await res.json(), `${method} ${path}`).toEqual({ code: "login_required" });
    }
  }
});

test("로그인하지 않으면 서버를 부르지 않고 예시 단어로 둘러본다", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/api/") && path !== "/api/account") calls.push(path);
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "예시 단어 8개" })).toBeVisible();
  await expect(page.getByText("예시 단어로 둘러보는 중입니다")).toBeVisible();
  await page.getByLabel("예시 단어 찾기").fill("고래");
  await expect(page.getByText("예시 단어에는 없습니다")).toBeVisible();
  await expect(page.getByRole("link", { name: "Google로 로그인" })).toBeVisible();
  await page.getByLabel("예시 단어 찾기").fill("산책");
  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  const detail = page.getByLabel("선택한 단어");
  await expect(detail.getByText("산책하다 = 散歩する (さんぽする, 산포스루)")).toBeVisible();
  await detail.getByRole("button", { name: "예문 듣기" }).click();
  for (const name of ["발음·메모 고치기", "다 외웠어요, 감추기", "삭제"]) await expect(page.getByRole("button", { name })).toHaveCount(0);

  for (const path of ["/quiz", "/blank"]) {
    await page.goto(path);
    await expect(page.getByText("예시 단어 1 / 8")).toBeVisible();
    await page.locator("[data-option]").first().click();
    await expect(page.getByText("정답", { exact: true })).toBeVisible();
  }

  await page.goto("/speak");
  await expect(page.getByText("예시 문장 1 / 8")).toBeVisible();
  await page.getByRole("button", { name: "듣기", exact: true }).click();
  await expect(page.getByText("지금은 기기 음성으로 들려드려요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "녹음 시작" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Google로 로그인" })).toBeVisible();
  await page.getByRole("button", { name: "다음 문장" }).click();
  await expect(page.getByText("예시 문장 2 / 8")).toBeVisible();
  expect(calls).toEqual([]);
});
