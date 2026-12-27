import { expect, test } from "@playwright/test";
import { LOGIN_PORT } from "../playwright.config";

test.use({ baseURL: `http://localhost:${LOGIN_PORT}` });

test("Google로 로그인하고, 유지되고, 로그아웃한다", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "로그인" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "로그인" })).toHaveCount(0);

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
});

test("돌아온 주소를 두 번 불러도 로그인이 유지된다", async ({ page }) => {
  await page.goto("/");
  const back = page.waitForRequest(/\/auth\/callback\?code=/);
  await page.getByRole("link", { name: "로그인" }).click();
  const url = (await back).url();
  await expect(page).toHaveURL("/");
  await page.goto(url);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("alert").filter({ hasText: "로그인" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "로그인" })).toHaveCount(0);
});

test("로그인하지 못하면 까닭을 알려 준다", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&error_code=signup_disabled");
  await expect(page.getByText("등록된 계정만 로그인할 수 있습니다.")).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.goto("/auth/callback?code=wrong");
  await expect(page.getByText("로그인하지 못했습니다.")).toBeVisible();
  await expect(page.getByRole("link", { name: "로그인" })).toBeVisible();
});

test("로그인 버튼이 있어도 가로로 넘치지 않는다", async ({ page }) => {
  for (const width of [320, 390, 761, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/settings");
    await expect(page.getByRole("banner").getByRole("link", { name: "로그인" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0);
  }
});
