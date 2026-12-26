import { expect, test } from "@playwright/test";
import { logins, signIn, stateFile, status } from "./helpers";

test("each role signs in to its own home page", async ({ browser }) => {
  for (const [who, home] of [
    ["doctor", "/results"],
    ["staff", "/import"],
  ] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, who);
    await expect(page).toHaveURL(home);

    const cookie = (await context.cookies())[0];
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });

    // The other role's page sends the user back home.
    await page.goto(who === "doctor" ? "/import" : "/results");
    await expect(page).toHaveURL(home);
    await context.storageState({ path: stateFile(who) });
    await context.close();
  }
});

test("pages and API are closed without a session", async ({ page }) => {
  await page.goto("/results");
  await expect(page).toHaveURL("/login");
  expect(await status(page.request, "/api/auth/me")).toBe(401);
});

test("a wrong password and an unknown user look the same", async ({
  request,
}) => {
  const attempt = async (username: string) => {
    const response = await request.post("/api/auth/login", {
      data: { username, password: "wrong" },
    });
    return [response.status(), (await response.json()).message];
  };
  expect(await attempt("doctor")).toEqual(await attempt("nobody"));
  expect((await attempt("nobody"))[0]).toBe(401);
});

test("an old cookie stops working after sign-out", async ({
  page,
  playwright,
}) => {
  await signIn(page, "doctor");
  const stolen = await playwright.request.newContext({
    baseURL: "http://localhost:3000",
    storageState: await page.context().storageState(),
  });
  expect(await status(stolen, "/api/auth/me")).toBe(200);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  expect(await status(stolen, "/api/auth/me")).toBe(401);
});

test("repeated attempts are blocked and foreign origins refused", async ({
  request,
}) => {
  const attempt = () =>
    request.post("/api/auth/login", {
      data: { username: "guessed", password: "wrong" },
    });
  for (let i = 0; i < 5; i++) expect((await attempt()).status()).toBe(401);
  expect((await attempt()).status()).toBe(429);

  const foreign = await request.post("/api/auth/login", {
    headers: { Origin: "https://evil.example" },
    data: logins.doctor,
  });
  expect(foreign.status()).toBe(403);
});
