import { expect, test } from "@playwright/test";

const isPhone = () => test.info().project.name === "phone";

test("한국어로 찾아 추가하고, 예문을 보고, 삭제한다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();

  await page.getByLabel("단어 찾기").fill("소금");
  await page.keyboard.press("Enter");
  await expect(page.getByText("맞으면 추가를 누르세요.")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText("추가했습니다: 塩, 소금")).toBeVisible();
  await expect(page.getByRole("heading", { name: "내 단어 6개" })).toBeVisible();

  if (isPhone()) await page.getByRole("button", { name: "塩 しお 시오 소금" }).click();
  await expect(page.getByText("소금을 조금 넣어 주세요.")).toBeVisible();
  await expect(page.getByText("맛이 짜다 = しょっぱい (숍파이)")).toBeVisible();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();
});

test("한글 발음을 보여 주고, 메모를 자동으로 채우고, 둘 다 고칠 수 있다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "切符 きっぷ 킵푸 표" }).click();
  const detail = page.getByLabel("선택한 단어");
  await expect(detail.getByText("킵푸", { exact: true })).toBeVisible();
  await expect(detail.getByText("아직 메모가 없습니다.")).toBeVisible();
  await detail.getByRole("button", { name: "메모 자동으로 채우기" }).click();
  await expect(detail.getByText("비슷한 말: チケット (치켓토), 공연 표에도 씀")).toBeVisible();

  await detail.getByRole("button", { name: "단어 고치기" }).click();
  await detail.getByLabel("한글 발음").fill("킷푸");
  await detail.getByLabel("메모").fill("역에서 사는 표\n직접 적음");
  await detail.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("역에서 사는 표")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "切符 きっぷ 킷푸 표" }).click();
  await expect(detail.getByText("직접 적음")).toBeVisible();

  // 발음을 비우면 자동 발음으로 돌아간다.
  await detail.getByRole("button", { name: "단어 고치기" }).click();
  await detail.getByLabel("한글 발음").fill("");
  await detail.getByLabel("메모").fill("");
  await detail.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("킵푸", { exact: true })).toBeVisible();
  await expect(detail.getByText("아직 메모가 없습니다.")).toBeVisible();
});

test("저장한 단어의 일본어, 읽기, 뜻을 고칠 수 있다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "切符 きっぷ 킵푸 표" }).click();
  const detail = page.getByLabel("선택한 단어");
  const open = () => detail.getByRole("button", { name: "단어 고치기" }).click();
  await open();
  // 이미 있는 단어로는 바꿀 수 없다.
  await detail.getByLabel("일본어").fill("散歩");
  await detail.getByLabel("읽기", { exact: true }).fill("さんぽ");
  await expect(detail.getByLabel("한글 발음")).toHaveValue("산포");
  await expect(detail.getByText("예문을 새로 만듭니다.")).toBeVisible();
  await detail.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("이미 단어장에 있는 단어입니다.")).toBeVisible();

  await detail.getByLabel("일본어").fill("塩");
  await detail.getByLabel("읽기", { exact: true }).fill("しお");
  await detail.getByLabel("뜻").fill("소금");
  await detail.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("소금을 조금 넣어 주세요.")).toBeVisible();
  await expect(detail.getByText("시오", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "塩 しお 시오 소금" }).click();

  await open();
  await detail.getByLabel("일본어").fill("切符");
  await detail.getByLabel("읽기", { exact: true }).fill("きっぷ");
  await detail.getByLabel("뜻").fill("표");
  await detail.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("역에서 표를 두 장 샀습니다.")).toBeVisible();
});

test("단어장을 파일로 내보내고, 지운 단어를 다시 가져온다", async ({ page }) => {
  await page.goto("/settings");
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "내보내기" }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toMatch(/^word-deck-\d{4}-\d\d-\d\d\.json$/);
  await expect(page.getByText("단어 5개를 파일로 내보냈습니다.")).toBeVisible();
  const path = await file.path();

  const words = await (await page.request.get("/api/words")).json();
  const id = words.find((w: { term: string }) => w.term === "散歩").id;
  await page.request.delete(`/api/words/${id}`);

  const input = page.getByLabel("단어장 파일", { exact: true }).and(page.locator("input"));
  await input.setInputFiles(path);
  await expect(page.getByText("새 단어 1개를 추가합니다. 이미 있는 단어 4개는 그대로 둡니다.")).toBeVisible();
  await page.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText("단어 1개를 가져왔습니다.")).toBeVisible();
  await input.setInputFiles(path);
  await expect(page.getByText("새로 가져올 단어가 없습니다.")).toBeVisible();
  await input.setInputFiles({ name: "a.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByText("이 앱에서 내보낸 단어장 파일이 아닙니다.")).toBeVisible();

  await page.getByRole("link", { name: "단어장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();
  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  await expect(page.getByText("매일 아침 공원을 산책합니다.")).toBeVisible();
});

test("설정에서 한글 발음을 끄면 모든 단어 표시에서 빠지고, 기억된다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "散歩 さんぽ 산포 산책" })).toBeVisible();
  await page.getByRole("link", { name: "설정" }).click();
  await expect(page.getByRole("heading", { name: "설정" })).toBeVisible();
  const toggle = page.getByRole("switch", { name: "한글 발음 보기" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();

  await page.getByRole("link", { name: "단어장", exact: true }).click();
  await page.getByLabel("단어 찾기").fill("산책");
  await page.getByRole("button", { name: "사전 검색" }).click();
  await expect(page.getByRole("list", { name: "사전에서 찾은 단어" })).toBeVisible();
  await expect(page.getByText("산포")).toHaveCount(0);
  await page.getByRole("button", { name: "散歩 さんぽ 산책" }).click();
  await expect(page.locator(".detail-reading")).toHaveText("さんぽ");

  await page.getByRole("link", { name: "설정" }).click();
  await toggle.click();
  await page.getByRole("link", { name: "단어장", exact: true }).click();
  await expect(page.getByRole("button", { name: "散歩 さんぽ 산포 산책" })).toBeVisible();
});

test("설정에서 클라우드 음성을 고르면 단어를 저장된 음성으로 읽는다", async ({ page }) => {
  const asked: string[] = [];
  page.on("response", (r) => /\/api\/words\/[^/]+\/audio$/.test(r.url()) && asked.push(`${r.status()} ${r.headers()["content-type"]}`));
  await page.goto("/");
  const listen = page.getByRole("button", { name: "散歩 발음 듣기" });
  await listen.click();
  await page.waitForTimeout(300);
  expect(asked).toEqual([]);

  await page.getByRole("link", { name: "설정" }).click();
  await page.getByRole("button", { name: "클라우드 여성" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "클라우드 여성" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "단어장", exact: true }).click();
  await listen.click();
  await expect.poll(() => asked).toEqual(["200 audio/wav"]);
  // 한 번 받은 음성은 다시 받지 않는다.
  await listen.click();
  await page.waitForTimeout(300);
  expect(asked).toHaveLength(1);

  // 누르면 들려주고 기억한다. 받지 못하면 알린다.
  await page.getByRole("link", { name: "설정" }).click();
  const male = page.getByRole("button", { name: "클라우드 남성" });
  await page.route("**/api/voice-sample", (r) => r.fulfill({ status: 502, json: { code: "unavailable" } }));
  await male.click();
  await expect(page.getByText("클라우드 음성을 받지 못했습니다.")).toBeVisible();
  await page.unroute("**/api/voice-sample");
  await page.reload();
  await expect(male).toHaveAttribute("aria-pressed", "true");
  const heard = page.waitForResponse("**/api/voice-sample");
  await male.click();
  expect((await heard).status()).toBe(200);
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  await page.getByRole("link", { name: "단어장", exact: true }).click();
  await Promise.all([page.waitForRequest((r) => r.url().endsWith("/audio") && r.postDataJSON().voice === "Neural2-C"), listen.click()]);
});

test("테마는 기기 설정을 따르고, 설정에서 바꾸면 바로 바뀌고 기억된다", async ({ page }) => {
  const LIGHT = "rgb(255, 255, 255)";
  const DARK = "rgb(28, 22, 21)";
  const body = page.locator("body");
  const themeColor = () =>
    page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => !m.media || matchMedia(m.media).matches)?.content);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "기기 설정" })).toHaveAttribute("aria-pressed", "true");
  await expect(body).toHaveCSS("background-color", DARK);
  expect(await themeColor()).toBe("#1c1615");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(body).toHaveCSS("background-color", LIGHT);

  await page.getByRole("button", { name: "다크" }).click();
  await expect(body).toHaveCSS("background-color", DARK);
  expect(await themeColor()).toBe("#1c1615");
  for (const path of ["/", "/quiz", "/blank", "/speak", "/settings"]) {
    await page.goto(path);
    await expect(body).toHaveCSS("background-color", DARK);
  }
  await expect(page.getByRole("button", { name: "다크" })).toHaveAttribute("aria-pressed", "true");

  // 기기가 다크여도 라이트를 고르면 라이트. Safari 자동 변환도 막는다.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: "라이트" }).click();
  await page.reload();
  await expect(body).toHaveCSS("background-color", LIGHT);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toContain("only");
  expect(await themeColor()).toBe("#ffffff");

  await page.getByRole("button", { name: "기기 설정" }).click();
  await expect(body).toHaveCSS("background-color", DARK);
  expect(problems).toEqual([]);
});

test("설정의 이전 단추는 보던 화면으로 돌아간다", async ({ page }) => {
  const back = page.getByRole("button", { name: "이전", exact: true });
  const settings = page.getByRole("link", { name: "설정" });
  for (const path of ["/", "/speak"]) {
    await page.goto(path);
    await settings.click();
    // 설정에서 설정을 다시 눌러도 한 번에 돌아간다.
    await expect(back).toBeVisible();
    await settings.click();
    await back.click();
    await expect(page).toHaveURL(path);
  }
  // 주소로 바로 열면 단어장으로 간다.
  await page.goto("/settings");
  await back.click();
  await expect(page).toHaveURL("/");
});

test("설정의 정보에서 사전 출처와 라이선스 전문을 볼 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.getByRole("link", { name: "설정" }).click();
  const about = page.getByRole("region", { name: "정보" });
  await expect(about).toContainText("국립국어원 한국어기초사전 (CC BY-SA 2.0 KR)");
  for (const name of ["JMdict", "jmdict-ko", "wordfreq"]) await expect(about.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(about.getByRole("link", { name: "github.com/sangkwon/word-deck" })).toHaveAttribute("href", "https://github.com/sangkwon/word-deck");
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);

  await about.getByRole("link", { name: "오픈소스 라이선스" }).click();
  await expect(page.getByRole("heading", { name: "오픈소스 라이선스" })).toBeVisible();
  for (const name of ["한국어기초사전", "JMdict", "jmdict-ko", "wordfreq"]) await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  for (const summary of await page.locator(".licenses summary").all()) await summary.click();
  await expect(page.getByText("Copyright (c) 2026 Sangkwon Kim")).toBeVisible();
  await expect(page.getByText("Copyright (c) Meta Platforms, Inc.")).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "이전", exact: true }).click();
  await expect(page).toHaveURL("/settings");
});

test("뜻이 여러 개면 고르고, 후보를 고쳐서 추가할 수 있다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("단어 찾기").fill("배");
  await page.getByRole("button", { name: "사전 검색" }).click();
  await expect(page.getByRole("list", { name: "찾은 단어" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "梨 고치기" }).click();
  await page.getByLabel("뜻", { exact: true }).fill("배 (과일)");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByText("추가했습니다: 梨, 배 (과일)")).toBeVisible();

  if (isPhone()) await page.getByRole("button", { name: "梨 なし 나시 배 (과일)" }).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();
});

test("한 단어의 여러 뜻을 한꺼번에 저장하고, 고치고, 빠진 뜻을 더한다", async ({ page }) => {
  await page.goto("/");
  const search = async () => {
    await page.getByLabel("단어 찾기").fill("あまり");
    await page.getByRole("button", { name: "사전 검색" }).click();
  };
  const hit = page.getByRole("list", { name: "사전에서 찾은 단어" }).getByRole("listitem");
  await search();
  await expect(hit).toHaveCount(1);
  for (const text of ["(余り)", "부사", "별로, 그다지 (부정문에서)", "너무, 지나치게", "명사", "나머지"]) await expect(hit.getByText(text, { exact: true })).toBeVisible();
  await hit.getByRole("button", { name: "あまり 추가" }).click();
  await page.getByRole("button", { name: /^あまり あまり/ }).click();
  const detail = page.getByLabel("선택한 단어");
  await expect(detail.getByText("나머지", { exact: true })).toBeVisible();

  // 뜻을 빼고, 다른 뜻을 대표로 올린다. 비워 둔 칸은 저장하지 않는다.
  await detail.getByRole("button", { name: "단어 고치기" }).click();
  await detail.getByRole("button", { name: "뜻 3 빼기" }).click();
  await detail.getByRole("button", { name: "뜻 2 대표로" }).click();
  await detail.getByRole("button", { name: "뜻 추가" }).click();
  await detail.getByRole("button", { name: "저장" }).click();
  await expect(detail.locator(".sense")).toHaveText(["1너무, 지나치게", "2별로, 그다지 (부정문에서)"]);

  if (isPhone()) await page.getByRole("button", { name: "단어 목록" }).click();
  await search();
  await expect(page.getByText("저장하지 않은 뜻이 더 있어요.")).toBeVisible();
  await page.getByRole("button", { name: "あまり에 뜻 더하기" }).click();
  await expect(page.getByText("あまり에 뜻을 더했습니다: 나머지")).toBeVisible();
  await expect(page.getByRole("button", { name: "あまり에 뜻 더하기" })).toHaveCount(0);
  await expect(hit.getByText("이미 있음")).toBeVisible();
  await expect(hit.getByRole("button", { name: "あまり 추가" })).toHaveCount(0);

  await page.goto("/");
  await page.getByRole("button", { name: /^あまり あまり/ }).click();
  await expect(detail.locator(".sense")).toHaveCount(3);
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();
});

test("사전에 없으면 직접 입력하고, 예문이 실패해도 단어는 남는다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("단어 찾기").fill("창문");
  await page.getByRole("button", { name: "사전 검색" }).click();
  await expect(page.getByText("‘창문’에 맞는 단어를 찾지 못했습니다.")).toBeVisible();
  await page.getByLabel("일본어", { exact: true }).fill("窓");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByText("읽기를 히라가나로 입력해 주세요.")).toBeVisible();
  await page.getByLabel("읽기", { exact: true }).fill("まど");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  if (isPhone()) await page.getByRole("button", { name: "窓 まど 마도 창문" }).click();
  await expect(page.getByRole("button", { name: "다시 만들기" })).toBeVisible();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();
});

test("예문을 만드는 중에 새로고침해도 만드는 중으로 보이고, 끝나면 나타난다", async ({ page }) => {
  type Row = { id: string; term: string; examples: unknown[]; examplesStatus: string };
  let done = false;
  let asked = 0;
  const making = (w: Row) => (w.term === "切符" && !done ? { ...w, examples: [], examplesStatus: "making" } : w);
  await page.route("**/api/words", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: (await res.json()).map(making) });
  });
  await page.route(/\/api\/words\/[^/]+$/, async (route) => {
    asked++;
    const res = await route.fetch();
    await route.fulfill({ response: res, json: making(await res.json()) });
  });
  await page.goto("/");
  await page.reload();
  await page.getByRole("button", { name: "切符 きっぷ 킵푸 표" }).click();
  const detail = page.getByLabel("선택한 단어");
  await expect(detail.getByText("예문을 만드는 중입니다.")).toBeVisible();
  await expect(detail.getByRole("button", { name: "예문 만들기" })).toHaveCount(0);
  await expect.poll(() => asked).toBeGreaterThan(0);
  await expect(detail.getByText("예문을 만드는 중입니다.")).toBeVisible();
  done = true;
  await expect(detail.getByText("역에서 표를 두 장 샀습니다.")).toBeVisible();
  const before = asked;
  await page.waitForTimeout(3500);
  expect(asked).toBe(before);
});

test("외운 단어를 감추면 목록과 퀴즈에서 빠지고, 다시 꺼낼 수 있다", async ({ page }) => {
  await page.goto("/");
  const today = new Date().toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" });
  await expect(page.getByRole("button", { name: `散歩 さんぽ 산포 산책 ${today}` })).toBeVisible();
  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  await page.getByRole("button", { name: "다 외웠어요, 감추기" }).click();
  await expect(page.getByText("散歩 단어를 감췄습니다.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "내 단어 4개" })).toBeVisible();
  await page.goto("/quiz");
  await expect(page.getByText("1 / 4")).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "감춘 단어 1개 보기" }).click();
  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  await page.getByRole("button", { name: "다시 보이기" }).click();
  await expect(page.getByRole("heading", { name: "감춘 단어 0개" })).toBeVisible();
  await page.getByRole("button", { name: "내 단어 보기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();

  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  await page.getByRole("button", { name: "다 외웠어요, 감추기" }).click();
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();
});

test("뜻이나 일본어를 가리고, 눌러서 답을 본다", async ({ page }) => {
  await page.goto("/");
  const row = page.locator(".words li").filter({ hasText: "散歩" });
  const term = row.getByText("散歩", { exact: true });
  const reading = row.getByText("さんぽ");
  const hangul = row.getByText("산포");
  const meaning = row.getByText("산책");
  const detail = page.getByLabel("선택한 단어");
  const coverMeaning = page.getByRole("button", { name: "뜻 가리기" });
  const coverTerm = page.getByRole("button", { name: "일본어 가리기" });

  await coverMeaning.click();
  await expect(term).toBeVisible();
  await expect(reading).toBeVisible();
  await expect(meaning).toBeHidden();
  // 옆에 열린 단어도 답을 보여 주지 않는다.
  await expect(detail.locator(".detail-term")).toHaveCount(0);

  // 누른 단어만 답이 보이고, 폰에서는 목록에 머문다.
  await row.locator(".row").click();
  await expect(meaning).toBeVisible();
  await expect(page.locator(".words .covered")).toHaveCount(4);
  if (isPhone()) {
    await expect(detail).toBeHidden();
    await row.locator(".row").click();
    await expect(detail.locator(".detail-term")).toHaveText("散歩");
    await page.goBack();
    await expect(meaning).toBeVisible();
  } else await expect(detail.locator(".detail-term")).toHaveText("散歩");

  // 반대쪽을 가리면 읽기와 한글 발음, 소리도 함께 막고, 봤던 답도 다시 가린다.
  await coverTerm.click();
  await expect(coverMeaning).toHaveAttribute("aria-pressed", "false");
  await expect(meaning).toBeVisible();
  for (const answer of [term, reading, hangul]) await expect(answer).toBeHidden();
  await expect(row.getByRole("button", { name: "발음 듣기" })).toBeDisabled();
  await row.locator(".row").click();
  for (const answer of [term, reading, hangul]) await expect(answer).toBeVisible();
  await expect(row.getByRole("button", { name: "散歩 발음 듣기" })).toBeEnabled();

  await coverTerm.click();
  await expect(page.locator(".words .covered")).toHaveCount(0);
});

test("순서를 섞고, 다시 누르거나 새로 고치면 원래 순서로 돌아온다", async ({ page }) => {
  // 늘 같은 순서로 섞이게 한다.
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/");
  const terms = page.locator(".words .term");
  await expect(terms).toHaveCount(5);
  const [first, ...rest] = await terms.allTextContents();
  const mixed = [...rest, first];
  const toggle = page.getByRole("button", { name: "순서 섞기" });

  await page.getByRole("button", { name: "뜻 가리기" }).click();
  await page.locator(".words .row").first().click();
  await expect(page.locator(".words .covered")).toHaveCount(4);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(terms).toHaveText(mixed);
  await expect(page.locator(".words .covered")).toHaveCount(5);

  // 답을 보거나 찾다가 돌아와도 섞은 순서가 그대로다.
  await page.locator(".words .row").first().click();
  await page.getByLabel("단어 찾기").fill("산책");
  await expect(terms).toHaveCount(1);
  await page.getByLabel("단어 찾기").fill("");
  await expect(terms).toHaveText(mixed);

  await toggle.click();
  await expect(terms).toHaveText([first, ...rest]);
  await toggle.click();
  await expect(terms).toHaveText(mixed);
  await page.reload();
  await expect(terms).toHaveText([first, ...rest]);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("단어장에서 뜻, 표기, 읽기로 찾는다", async ({ page }) => {
  await page.goto("/");
  const search = page.getByLabel("단어 찾기");
  const rows = page.locator(".words li");
  for (const query of ["산책", "散歩", "さんぽ", "サンポ"]) {
    await search.fill(query);
    await expect(page.getByRole("heading", { name: "내 단어 5개 중 1개" })).toBeVisible();
    await expect(rows).toHaveText(/散歩/);
  }
  await search.fill("바다");
  await expect(page.getByText("내 단어에는 없습니다.")).toBeVisible();

  // 감춘 단어는 따로 알려 준다.
  await search.fill("산책");
  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  await page.getByRole("button", { name: "다 외웠어요, 감추기" }).click();
  await page.getByRole("button", { name: "감춘 단어 1개 보기" }).click();
  await expect(rows).toHaveText(/散歩/);
  await page.getByRole("button", { name: "散歩 さんぽ 산포 산책" }).click();
  await page.getByRole("button", { name: "다시 보이기" }).click();
  await page.getByRole("button", { name: "내 단어 보기" }).click();

  await search.fill("");
  await expect(page.getByRole("heading", { name: "내 단어 5개", exact: true })).toBeVisible();
  await expect(rows).toHaveCount(5);
});

test("단어장에 없는 말은 같은 칸에서 사전을 찾아 바로 추가한다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("단어 찾기").fill("고양이");
  await expect(page.getByRole("heading", { name: "내 단어 5개 중 0개" })).toBeVisible();
  await expect(page.getByText("내 단어에는 없습니다.")).toBeVisible();
  await page.getByRole("button", { name: "사전 검색" }).click();
  await page.getByRole("button", { name: "猫 추가" }).click();
  await expect(page.getByLabel("단어 찾기")).toHaveValue("");
  await expect(page.getByRole("heading", { name: "내 단어 6개", exact: true })).toBeVisible();

  // 저장한 단어를 사전에서 다시 찾으면 추가 단추가 나오지 않는다.
  await page.getByLabel("단어 찾기").fill("고양이");
  await page.getByRole("button", { name: "사전 검색" }).click();
  await expect(page.getByText("이미 단어장에 있는 단어입니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "猫 추가" })).toHaveCount(0);

  if (isPhone()) await page.getByRole("button", { name: "猫 ねこ 네코 고양이" }).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await page.getByLabel("단어 찾기").fill("");
  await expect(page.getByRole("heading", { name: "내 단어 5개", exact: true })).toBeVisible();
});

test("로고와 앱 이름을 누르면 첫 화면을 새로 불러온다", async ({ page }) => {
  const brand = page.getByRole("link", { name: "일본어 단어장", exact: true });
  for (const path of ["/", "/quiz", "/settings"]) {
    await page.goto(path);
    await page.evaluate(() => Object.assign(window, { beforeReload: true }));
    if (path === "/") await page.getByLabel("단어 찾기").fill("고양이");
    // 로고 그림을 눌러도, 이름을 눌러도 된다.
    await (path === "/" ? brand.locator("svg") : brand).click();
    await page.waitForFunction(() => !("beforeReload" in window));
    await expect(page).toHaveURL("/");
    await expect(page.getByLabel("단어 찾기")).toHaveValue("");
    await expect(page.getByRole("heading", { name: "내 단어 5개", exact: true })).toBeVisible();
  }
});

test("검색 결과에서 단어장 첫 화면으로 돌아간다", async ({ page }) => {
  await page.goto("/");
  const input = page.getByLabel("단어 찾기");
  const title = page.getByRole("heading", { level: 1 });
  const all = await title.innerText();
  const hits = page.getByRole("list", { name: "사전에서 찾은 단어" });
  const search = async () => {
    await input.fill("고양이");
    await page.getByRole("button", { name: "사전 검색" }).click();
    await expect(hits).toBeVisible();
  };
  const atHome = async () => {
    await expect(hits).toBeHidden();
    await expect(input).toHaveValue("");
    await expect(title).toHaveText(all);
  };

  await search();
  await page.getByRole("button", { name: "단어장으로 돌아가기" }).click();
  await atHome();

  await search();
  await page.getByRole("button", { name: "검색 지우기" }).click();
  await atHome();
  await expect(page.getByRole("button", { name: "검색 지우기" })).toBeHidden();

  await search();
  await page.getByRole("link", { name: "단어장", exact: true }).click();
  await atHome();
});

test("사전 검색을 못 하면 까닭을 알려 준다", async ({ page }) => {
  await page.goto("/");
  const input = page.getByLabel("단어 찾기");
  // 한국어도 일본어도 아니면 사전에 묻지 않는다.
  await input.fill("123");
  await input.press("Enter");
  await expect(page.getByText("한국어나 일본어로 입력해 주세요.")).toBeVisible();
  await expect(page.getByLabel("일본어", { exact: true })).toHaveCount(0);

  // 못 찾은 것과 사전이 응답하지 않은 것을 구별한다.
  let answer = () => {};
  const wait = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/lookup", async (route) => {
    await wait;
    await route.fulfill({ status: 502, json: { code: "unavailable" } });
  });
  await input.fill("ねこ");
  await input.press("Enter");
  await expect(page.getByRole("button", { name: "찾는 중" })).toBeDisabled();
  await expect(page.locator(".spinner")).toBeVisible();
  answer();
  await expect(page.getByText("사전 검색을 하지 못했습니다.")).toBeVisible();
  await expect(page.locator(".spinner")).toHaveCount(0);
  await expect(page.getByLabel("읽기", { exact: true })).toHaveValue("ねこ");
});

test("일본어 입력: 로마자를 가나로 바꾸고, 글자판으로도 친다", async ({ page }) => {
  await page.goto("/");
  const input = page.getByLabel("단어 찾기");
  const toggle = page.getByRole("button", { name: "가나 글자판" });
  const pad = page.getByRole("group", { name: "가나 글자판" });
  const only = page.getByRole("heading", { name: "내 단어 5개 중 1개" });
  // 글자판을 열지 않아도 로마자는 가나가 된다.
  await expect(pad).toBeHidden();
  await input.pressSequentially("sanpo");
  await expect(input).toHaveValue("さんぽ");
  await expect(only).toBeVisible();

  await input.fill("");
  await input.pressSequentially("kipp");
  await expect(input).toHaveValue("きっp");
  await expect(only).toBeVisible();
  await input.pressSequentially("u");
  await expect(input).toHaveValue("きっぷ");
  // 가운데를 고쳐도 커서가 끝으로 튀지 않는다.
  await input.press("ArrowLeft");
  await input.pressSequentially("shika");
  await expect(input).toHaveValue("きっしかぷ");

  // 한국어는 그대로 친다.
  await input.fill("산책");
  await expect(input).toHaveValue("산책");
  await expect(only).toBeVisible();

  await input.fill("");
  await toggle.click();
  await input.blur();
  for (const key of ["さ", "ん", "ほ", "반탁점", "긴소리", "지우기"]) await pad.getByRole("button", { name: key, exact: true }).click();
  await expect(input).toHaveValue("さんぽ");
  await expect(only).toBeVisible();

  // 끝의 n은 사전에서 찾을 때 ん이 되고, 결과가 나오면 글자판은 비켜난다.
  await input.fill("");
  await input.pressSequentially("keiken");
  await expect(input).toHaveValue("けいけn");
  await input.press("Enter");
  await expect(input).toHaveValue("けいけん");
  await expect(page.getByText("이미 단어장에 있는 단어입니다.")).toBeVisible();
  await expect(pad).toBeHidden();

  // 열어 둔 것을 기억한다.
  await page.reload();
  await expect(pad).toBeVisible();
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
  await toggle.click();
  await expect(pad).toBeHidden();
});

test("일본어를 치는 동안 사전 후보가 나오고, 고르면 바로 추가할 수 있다", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => r.url().endsWith("/api/suggest") && asked.push(r.postDataJSON().query));
  await page.goto("/");
  const input = page.getByLabel("단어 찾기");
  const list = page.getByRole("list", { name: "사전 후보" });

  // 한국어에는 나오지 않는다.
  await input.fill("소금");
  await page.waitForTimeout(400);
  expect(asked).toEqual([]);

  // 빨리 친 글자는 건너뛰고, 치는 중인 로마자는 뺀다.
  await input.fill("");
  await input.pressSequentially("shio");
  await expect(list.getByRole("button")).toHaveText(["塩しお소금"]);
  await expect(page.getByRole("link", { name: "JMdict", exact: true })).toBeVisible();
  expect(asked).toEqual(["しお"]);

  // 저장한 단어는 표시한다.
  await input.fill("さん");
  await expect(list.getByRole("button")).toHaveText(["散歩さんぽ산책저장함"]);

  await input.fill("しお");
  await expect(list.getByRole("button")).toHaveText(["塩しお소금"]);
  await input.press("ArrowDown");
  await expect(list.getByRole("button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(list).toHaveCount(0);
  await expect(input).toHaveValue("塩");
  await expect(page.getByText("맞으면 추가를 누르세요.")).toBeVisible();
  await page.getByRole("button", { name: "塩 추가" }).click();
  await expect(page.getByText("추가했습니다: 塩, 소금")).toBeVisible();

  if (isPhone()) await page.getByRole("button", { name: "塩 しお 시오 소금" }).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByRole("heading", { name: "내 단어 5개" })).toBeVisible();

  // 후보를 못 받아도 조용히 넘어가고, 사전 검색은 된다.
  await page.route("**/api/suggest", (r) => r.fulfill({ status: 502, json: { code: "unavailable" } }));
  await input.fill("しお");
  await page.waitForTimeout(400);
  await expect(list).toHaveCount(0);
  await page.getByRole("button", { name: "사전 검색" }).click();
  await expect(page.getByRole("button", { name: "塩 추가" })).toBeVisible();
});

test("폰에서는 치는 동안 검색칸이 맨 위로 올라간다", async ({ page }) => {
  test.skip(!isPhone());
  await page.goto("/");
  const input = page.getByLabel("단어 찾기");
  await input.pressSequentially("shio");
  await expect(page.getByRole("list", { name: "사전 후보" })).toBeVisible();
  await expect.poll(async () => (await input.boundingBox())!.y).toBeLessThan(16);
});

test("폰에서는 뒤로 가기로 목록에 돌아온다", async ({ page }) => {
  test.skip(!isPhone());
  await page.goto("/");
  await page.getByRole("button", { name: "約束 やくそく 야쿠소쿠 약속" }).click();
  await expect(page.getByLabel("단어 찾기")).toBeHidden();
  await page.goBack();
  await expect(page.getByLabel("단어 찾기")).toBeVisible();
  await page.getByRole("button", { name: "約束 やくそく 야쿠소쿠 약속" }).click();
  await page.getByRole("button", { name: "단어 목록" }).click();
  await expect(page.getByLabel("단어 찾기")).toBeVisible();
});

for (const [path, unit] of [["/quiz", "문제"], ["/blank", "문장"]] as const) {
  test(`${path} 끝까지 풀기`, async ({ page }) => {
    await page.goto(path);
    const options = page.locator("[data-option]");
    await expect(options).toHaveCount(4);
    await expect(page.getByText("1 / 5")).toBeVisible();
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByText(`${i} / 5`)).toBeVisible();
      if (isPhone()) await options.first().click();
      else await page.keyboard.press("1");
      await expect(page.getByText("정답", { exact: true })).toBeVisible();
      if (i === 5) break;
      if (isPhone()) await page.getByRole("button", { name: `다음 ${unit}` }).click();
      else await page.keyboard.press("Enter");
    }
    await expect(page.getByText(new RegExp(`5${unit} 중 \\d${unit}을?를? ?맞혔습니다`))).toBeVisible();
    await page.getByRole("button", { name: "다시 풀기" }).click();
    await expect(page.getByText("1 / 5")).toBeVisible();
  });
}

test("소리 문제는 답하기 전에 글자를 보여 주지 않는다", async ({ page }) => {
  await page.goto("/quiz");
  await expect(page.locator(".card-reading")).not.toBeEmpty();
  await page.getByRole("button", { name: "소리 듣고 맞히기" }).click();
  await expect(page.locator(".card-term")).toHaveCount(0);
  await expect(page.locator(".card-reading")).toHaveCount(0);
  await page.locator("[data-option]").first().click();
  await expect(page.locator(".card-term")).toBeVisible();
});

test("따라 읽기: 듣고, 녹음하고, 다시 읽을 부분을 본다", async ({ page }) => {
  await page.goto("/speak");
  await page.getByRole("button", { name: "듣기" }).click();
  await expect(page.locator(".bars").first().locator("span").nth(20)).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "녹음 시작" }).click();
  await expect(page.getByRole("heading", { name: "지금 소리 내어 읽으세요" })).toBeVisible();
  await page.waitForTimeout(1200);
  const sent = page.waitForRequest(/\/reading$/);
  await page.getByRole("button", { name: "녹음 끝내기" }).click();
  expect((await sent).postDataBuffer()?.toString("latin1", 0, 4)).toBe("RIFF");
  await expect(page.locator(".segment.retry")).toHaveCount(1);
  await expect(page.getByText("파란색 부분을 다시")).toBeVisible();
  await page.getByRole("button", { name: "다음 문장" }).click();
  await expect(page.getByText("2 / 5")).toBeVisible();
  await expect(page.locator(".segment.retry")).toHaveCount(0);
});

test("가로로 넘치지 않는다", async ({ page }) => {
  for (const width of [320, 390, 761, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/quiz", "/blank", "/speak", "/settings"]) {
      await page.goto(path);
      await expect(page.locator("main h1")).toBeVisible();
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(extra, `${path} ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("홈 화면에 설치하면 앱처럼 열린다", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "단어장");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);

  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  // Playwright의 창은 시크릿 모드라 그 항목만 뺀다.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
  const { data } = await cdp.send("Page.getAppManifest");
  expect(JSON.parse(data ?? "{}")).toMatchObject({ display: "standalone", start_url: "/", scope: "/" });
});

test("노치와 홈 막대가 버튼을 가리지 않는다", async ({ page, context }) => {
  test.skip(!isPhone());
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34 } });
  for (const path of ["/", "/quiz", "/blank", "/speak", "/settings"]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    expect((await page.locator(".brand").boundingBox())!.y, path).toBeGreaterThanOrEqual(59);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const gap = await page.evaluate(() => {
      const bottoms = [...document.querySelectorAll("main button, main a, main li")].map((e) => e.getBoundingClientRect().bottom);
      return innerHeight - Math.max(...bottoms);
    });
    expect(gap, path).toBeGreaterThanOrEqual(34);
  }
});
