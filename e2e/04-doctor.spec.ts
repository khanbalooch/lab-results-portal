import { expect, test } from "@playwright/test";
import { stateFile } from "./helpers";

test.use({ storageState: stateFile("doctor") });

test("the doctor is told about held records", async ({ page }) => {
  await page.goto("/results");
  // 18 held, minus two plain duplicates.
  await expect(page.getByText("16 records are held")).toBeVisible();
  await expect(page.getByText("2 may be critical")).toBeVisible();
});

test("a review records who and when, once", async ({ page }) => {
  await page.goto("/results");
  await page.getByRole("tab", { name: "critical" }).click();
  await page
    .getByRole("button", { name: "Open Sodium for Harold Bennett" })
    .click();
  await expect(page.getByText("Confirm the patient's identity")).toBeVisible();
  await page.getByRole("button", { name: "Mark as reviewed" }).click();
  await expect(page.getByText("Reviewed by Dr Amara Patel").first()).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Reviewed" }).click();
  await expect(page.getByText("1 record", { exact: true })).toBeVisible();

  const search = await page.request.post("/api/results/search", {
    data: { reviewed: true },
  });
  const [result] = (await search.json()).items;
  expect(result.reviewedBy).toBe("Dr Amara Patel");
  expect(Date.now() - Date.parse(result.reviewedAt)).toBeLessThan(60_000);

  const again = await page.request.post(`/api/results/${result.id}/review`);
  expect(again.status()).toBe(409);
  const after = await page.request.get(`/api/results/${result.id}`);
  expect((await after.json()).reviewedAt).toBe(result.reviewedAt);
});

test("Lab Staff cannot read or review results", async ({ browser }) => {
  const staff = await browser.newContext({ storageState: stateFile("staff") });
  const responses = await Promise.all([
    staff.request.post("/api/results/search", { data: {} }),
    staff.request.get("/api/results/1"),
    staff.request.post("/api/results/1/review"),
  ]);
  expect(responses.map((response) => response.status())).toEqual([
    403, 403, 403,
  ]);
  await staff.close();
});
