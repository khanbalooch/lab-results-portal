import { expect, test } from "@playwright/test";
import { sample, stateFile, status } from "./helpers";

test.use({ storageState: stateFile("staff") });

test("all three files import and every record is accounted for", async ({
  page,
}) => {
  await page.goto("/import");
  const files = page.locator('input[type="file"]');
  await files.setInputFiles([
    sample("lab_a_results.csv"),
    sample("lab_b_results.json"),
    sample("lab_c_results.csv"),
  ]);
  for (const text of [
    "27 records read: 16 imported, 11 held",
    "19 records read: 14 imported, 5 held",
    "18 records read: 16 imported, 2 held",
  ]) {
    await expect(page.getByText(text)).toBeVisible();
  }

  await files.setInputFiles(sample("lab_a_results.csv"));
  await expect(page.getByText("already been imported")).toBeVisible();
});

test("a file in an unknown format is refused with a reason", async ({
  page,
}) => {
  await page.goto("/import");
  await page.locator('input[type="file"]').setInputFiles({
    name: "other.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("a,b\n1,2\n"),
  });
  await expect(page.getByText("do not match a known lab")).toBeVisible();
});

test("the review list shows urgent records first, with reasons", async ({
  page,
}) => {
  await page.goto("/review-list");
  await expect(page.getByText("18 records")).toBeVisible();
  const rows = page.getByRole("row");
  await expect(rows.nth(1)).toContainText("May be critical");
  await expect(rows.nth(2)).toContainText("May be critical");
  for (const reason of [
    "The NHS number is missing.",
    'The result "HAEMOLYSED" is not a number.',
    'The collection date "31/11/2026" is not a real date',
    "The row has 10 columns instead of 9",
    "The unit is missing. mmol/L is expected",
    "date of birth 1939-08-12, but 1939-08-21 is on record",
    "fails its check digit",
  ]) {
    await expect(page.getByText(reason)).toBeVisible();
  }
});

test("a held record is closed with a note and stays on record", async ({
  page,
}) => {
  await page.goto("/review-list");
  await page.getByRole("button", { name: "Open record C7017" }).click();
  await expect(page.getByRole("cell", { name: "DEMIR, Yusuf" })).toBeVisible();
  await page.getByLabel("What was done?").fill("Repeat of an imported row.");
  await page.getByRole("button", { name: "Close record" }).click();
  await expect(page.getByText("17 records")).toBeVisible();

  await page.getByRole("tab", { name: "Closed" }).click();
  await page.getByRole("button", { name: "Open record C7017" }).click();
  await expect(page.getByText("Closed by Ben Carter")).toBeVisible();
  await expect(page.getByText("Repeat of an imported row.")).toBeVisible();
});

test("a doctor cannot import or open the review list", async ({ browser }) => {
  const doctor = await browser.newContext({
    storageState: stateFile("doctor"),
  });
  expect(await status(doctor.request, "/api/imports")).toBe(403);
  expect(await status(doctor.request, "/api/review-items")).toBe(403);
  const upload = await doctor.request.post("/api/imports", {
    multipart: {
      file: { name: "a.csv", mimeType: "text/csv", buffer: Buffer.from("x") },
    },
  });
  expect(upload.status()).toBe(403);
  await doctor.close();
});
