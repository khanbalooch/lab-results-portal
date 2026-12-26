import { expect, test } from "@playwright/test";
import { stateFile, status } from "./helpers";

test.use({ storageState: stateFile("doctor") });

test("a patient is found by name or NHS number", async ({ page }) => {
  await page.goto("/results");
  const box = page.getByLabel("Patient name or NHS number");
  // Fletcher: three from Lab A and B, one from Lab C. "Zoe" must find "Zoë".
  for (const text of ["zoe", "Fletcher, Zoë", "999 402 3705", "9994023705"]) {
    await box.fill(text);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByText("4 records", { exact: true })).toBeVisible();
    await expect(page.getByRole("row", { name: /Zoë Fletcher/ })).toHaveCount(4);
  }
  await expect(page).toHaveURL("/results"); // nothing about the patient in the URL

  await box.fill("' OR 1=1 --");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No results match")).toBeVisible();
});

test("the audit log shows who did what", async ({ page }) => {
  await page.goto("/audit");
  await expect(
    page.getByRole("row", { name: /Dr Amara Patel Viewed results list/ }).first(),
  ).toBeVisible();

  const entries = [];
  for (let next = 1, total = 1; entries.length < total; next++) {
    const response = await page.request.get(`/api/audit?page=${next}`);
    const body = await response.json();
    total = body.total - next; // each read adds one entry
    entries.push(...body.items);
  }
  const did = (user: string | null, action: string) =>
    entries.some((entry) => entry.user === user && entry.action === action);
  expect(did("Ben Carter", "IMPORT")).toBe(true);
  expect(did("Ben Carter", "IMPORT_REJECTED")).toBe(true);
  expect(did("Ben Carter", "CLOSE_REVIEW_ITEM")).toBe(true);
  expect(did("Ben Carter", "ACCESS_DENIED")).toBe(true);
  expect(did("Dr Amara Patel", "VIEW_RESULT")).toBe(true);
  expect(did("Dr Amara Patel", "REVIEW_RESULT")).toBe(true);
  expect(did(null, "LOGIN_FAILED")).toBe(true);

  // The log itself holds no patient details and no search text.
  expect(JSON.stringify(entries)).not.toMatch(/Fletcher|zoe|999 ?40|Bennett/i);
});

test("Lab Staff cannot read the audit log", async ({ browser }) => {
  const staff = await browser.newContext({ storageState: stateFile("staff") });
  expect(await status(staff.request, "/api/audit")).toBe(403);
  await staff.close();
});
