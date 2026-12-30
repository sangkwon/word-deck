import { globSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CONSENT_VERSION } from "../src/core/consent";
import { FAKE_SUPABASE_PORT, LOGIN_PORT } from "../playwright.config";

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
  await expect(page.getByRole("alert").getByText("지금은 새로 가입할 수 없습니다. 이미 가입한 계정으로 로그인해 주세요.")).toBeVisible();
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
  for (const name of ["단어 고치기", "다 외웠어요, 감추기", "삭제"]) await expect(page.getByRole("button", { name })).toHaveCount(0);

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

const FAKE = `http://localhost:${FAKE_SUPABASE_PORT}/test/user`;

test.describe("가입 확인", () => {
  test.beforeEach(async ({ request }) => void (await request.get(`${FAKE}?as=newcomer`)));
  test.afterEach(async ({ request }) => void (await request.get(FAKE)));

  test("모두 확인해야 단어장이 열리고, 녹음은 따로 동의받고 거둘 수 있다", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "로그인", exact: true }).click();
    await expect(page.getByRole("heading", { name: "시작하기 전에 확인해 주세요" })).toBeVisible();
    // 화면만 가리는 것이 아니라 서버도 막는다.
    const blocked = await page.request.get("/api/words");
    expect(blocked.status()).toBe(403);
    expect(await blocked.json()).toEqual({ code: "consent_required" });
    expect((await page.request.post("/api/account/consent", { data: { adult: true } })).status()).toBe(400);
    expect((await page.request.put("/api/account/recording", { data: { on: true, version: "old" } })).status()).toBe(400);

    const start = page.getByRole("button", { name: "확인하고 시작하기" });
    await page.getByRole("checkbox", { name: /만 18세 이상/ }).check();
    // 글을 읽고 돌아와도 체크한 것이 남는다.
    await page.getByRole("link", { name: "이용약관" }).click();
    await expect(page.getByRole("heading", { name: "이용약관", exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("checkbox", { name: /만 18세 이상/ })).toBeChecked();
    await page.getByRole("checkbox", { name: /이용약관/ }).check();
    await page.getByRole("checkbox", { name: /처리방침/ }).check();
    await expect(start).toBeDisabled();
    await page.getByRole("checkbox", { name: /Google로 전달/ }).check();
    await start.click();
    await expect(page.getByRole("heading", { name: "내 단어 0개" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "내 단어 0개" })).toBeVisible();

    const reading = await page.request.post("/api/examples/22222222-2222-4222-8222-222222222222/reading", { data: "x" });
    expect(await reading.json()).toEqual({ code: "recording_consent_required" });
    expect((await page.request.put("/api/account/recording", { data: { on: true, version: CONSENT_VERSION } })).status()).toBe(204);
    await page.goto("/settings");
    await page.getByRole("button", { name: "동의 거두기" }).click();
    await expect(page.getByText("녹음을 보내지 않습니다.")).toBeVisible();
    expect(await (await page.request.get("/api/account")).json()).toMatchObject({ agreed: true, recording: false });
  });

  test("동의하지 않으면 새 계정을 지우고 로그아웃한다", async ({ page, context, request }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "로그인", exact: true }).click();
    await page.getByRole("link", { name: "개인정보 처리방침" }).click();
    await expect(page.getByRole("heading", { name: "개인정보 처리방침", exact: true })).toBeVisible();
    await page.goBack();
    await page.getByRole("button", { name: "동의하지 않고 나가기" }).click();
    await expect(page.getByRole("heading", { name: "예시 단어 8개" })).toBeVisible();
    expect(await context.cookies()).toHaveLength(0);
    expect(await (await request.get(FAKE)).json()).toHaveLength(1);
  });
});

test("이미 쓰던 계정은 동의하지 않아도 지우지 않는다", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "로그인", exact: true }).click();
  await expect(page.getByRole("heading", { name: "내 단어 1개" })).toBeVisible();
  expect((await page.request.delete("/api/account/consent")).status()).toBe(204);
  expect(await (await request.get(FAKE)).json()).toHaveLength(0);
});

test("탈퇴하면 데이터와 계정을 지우고 로그아웃한다", async ({ page, context, request }) => {
  await request.get(`${FAKE}?fail=1`);
  await page.goto("/auth/login");
  await expect(page.getByRole("heading", { name: "내 단어 1개" })).toBeVisible();
  // 확인하지 않은 요청은 아무것도 지우지 않는다.
  expect((await page.request.post("/api/account/withdrawal", { data: {} })).status()).toBe(400);

  await page.getByRole("link", { name: "설정" }).click();
  await page.getByRole("link", { name: "탈퇴하기" }).click();
  await expect(page.getByRole("heading", { name: "탈퇴", exact: true })).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `탈퇴 ${width}px`).toBeLessThanOrEqual(0);
  }
  // 떠나기 전에 단어장을 바로 내려받을 수 있다.
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "단어장 내려받기" }).click();
  expect(readFileSync(await (await saving).path(), "utf8")).toContain("鍵");
  await expect(page.getByText("단어 1개를 파일로 내려받았습니다.")).toBeVisible();

  const submit = page.getByRole("button", { name: "탈퇴하고 모두 지우기" });
  await expect(submit).toBeDisabled();
  await page.getByRole("checkbox").check();
  // 중간에 실패하면 알리고, 다시 눌러 마칠 수 있다.
  await submit.click();
  await expect(page.getByText("탈퇴가 끝나지 않았습니다.")).toBeVisible();
  await submit.click();
  await expect(page.getByRole("heading", { name: "탈퇴했습니다" })).toBeVisible();
  expect(await context.cookies()).toHaveLength(0);
  await page.getByRole("link", { name: "첫 화면으로" }).click();
  await expect(page.getByRole("heading", { name: "예시 단어 8개" })).toBeVisible();
  expect(await (await request.get(FAKE)).json()).toEqual(["11111111-1111-4111-8111-111111111111"]);
});

test("가입 확인을 마치지 않아도 탈퇴할 수 있다", async ({ page, request }) => {
  await request.get(`${FAKE}?as=newcomer`);
  await page.goto("/auth/login");
  await page.getByRole("link", { name: "탈퇴", exact: true }).click();
  await expect(page.getByRole("heading", { name: "탈퇴", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "탈퇴하고 모두 지우기" }).click();
  await expect(page.getByRole("heading", { name: "탈퇴했습니다" })).toBeVisible();
  expect(await (await request.get(FAKE)).json()).toHaveLength(1);
});

test.describe("연령대", () => {
  test.afterEach(async ({ request }) => void (await request.get(FAKE)));

  test("Google 계정이 18세 미만이면 새 계정을 지우고 막는다", async ({ page, context, request }) => {
    await request.get(`${FAKE}?as=newcomer&age=LESS_THAN_EIGHTEEN`);
    await page.goto("/auth/login");
    await expect(page.getByRole("alert").getByText("만 18세 미만으로 나와")).toBeVisible();
    await expect(page.getByRole("heading", { name: "예시 단어 8개" })).toBeVisible();
    expect(await context.cookies()).toHaveLength(0);
    expect(await (await request.get(FAKE)).json()).toHaveLength(1);
  });

  test("이미 쓰던 계정은 막기만 하고 지우지 않는다", async ({ page, context, request }) => {
    await request.get(`${FAKE}?age=LESS_THAN_EIGHTEEN`);
    await page.goto("/auth/login");
    await expect(page.getByRole("alert").getByText("만 18세 미만으로 나와")).toBeVisible();
    expect(await context.cookies()).toHaveLength(0);
    expect(await (await request.get(FAKE)).json()).toHaveLength(0);
  });

  test("18세 이상이면 그대로 로그인한다", async ({ page, request }) => {
    await request.get(`${FAKE}?age=EIGHTEEN_TO_TWENTY`);
    await page.goto("/auth/login");
    await expect(page.getByRole("heading", { name: "내 단어 1개" })).toBeVisible();
  });
});

test.describe("가입을 받지 않는 나라", () => {
  test.afterEach(async ({ request }) => void (await request.get(FAKE)));

  test("새 계정이면 지우고 막는다", async ({ page, context, request }) => {
    await request.get(`${FAKE}?as=newcomer`);
    await context.setExtraHTTPHeaders({ "x-vercel-ip-country": "DE" });
    await page.goto("/auth/login");
    await expect(page.getByRole("alert").getByText("유럽경제지역, 스위스, 영국에서는 아직 가입할 수 없습니다.")).toBeVisible();
    expect(await context.cookies()).toHaveLength(0);
    expect(await (await request.get(FAKE)).json()).toHaveLength(1);
  });

  test("로그인한 뒤 옮겨 가도 가입 확인에서 막는다", async ({ page, context, request }) => {
    await request.get(`${FAKE}?as=newcomer`);
    await page.goto("/auth/login");
    await expect(page.getByRole("heading", { name: "시작하기 전에 확인해 주세요" })).toBeVisible();
    await context.setExtraHTTPHeaders({ "x-vercel-ip-country": "GB" });
    for (const box of await page.getByRole("checkbox").all()) await box.check();
    await page.getByRole("button", { name: "확인하고 시작하기" }).click();
    await expect(page.getByRole("alert").getByText("아직 가입할 수 없습니다.")).toBeVisible();
  });

  test("이미 쓰던 계정은 그대로 로그인한다", async ({ page, context, request }) => {
    await request.get(FAKE);
    await context.setExtraHTTPHeaders({ "x-vercel-ip-country": "FR" });
    await page.goto("/auth/login");
    await expect(page.getByRole("heading", { name: "내 단어 1개" })).toBeVisible();
  });
});

test("첫 화면 맨 아래에서 약관과 처리방침을 연다", async ({ page }) => {
  for (const name of ["이용약관", "개인정보 처리방침"]) {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "예시 단어 8개" })).toBeVisible();
    await page.getByRole("contentinfo").getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
});

test("검색에는 첫 화면, 약관, 처리방침만 나온다", async ({ page, request }) => {
  expect(await (await request.get("/robots.txt")).text()).not.toContain("Disallow");
  for (const path of ["/", "/terms", "/privacy"]) {
    const res = await page.goto(path);
    expect(res?.headers()["x-robots-tag"], path).toBeUndefined();
    await expect(page.locator('meta[name="robots"]'), path).toHaveCount(0);
  }
  for (const path of ["/quiz", "/blank", "/speak", "/settings", "/withdraw", "/licenses", "/api/account"]) {
    expect((await request.get(path)).headers()["x-robots-tag"], path).toBe("noindex");
  }
  expect((await request.get("/auth/login", { maxRedirects: 0 })).headers()["x-robots-tag"]).toBe("noindex");
});

test("로그인하지 않으면 탈퇴 요청이 막힌다", async ({ page }) => {
  expect((await page.request.post("/api/account/withdrawal", { data: { confirm: true } })).status()).toBe(401);
  await page.goto("/withdraw");
  await expect(page.getByText("로그인한 뒤에 탈퇴할 수 있습니다.")).toBeVisible();
});

test("처리방침과 가입 확인 화면이 가로로 넘치지 않는다", async ({ page, request }) => {
  await request.get(`${FAKE}?as=newcomer`);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/privacy", "/terms", "/"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} ${width}px`).toBeLessThanOrEqual(0);
    }
  }
  await page.goto("/auth/login");
  await expect(page.getByRole("heading", { name: "시작하기 전에 확인해 주세요" })).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `가입 확인 ${width}px`).toBeLessThanOrEqual(0);
  }
  await request.get(FAKE);
});
