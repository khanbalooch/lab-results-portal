import { expect, test } from "@playwright/test";
import { stateFile } from "./helpers";

test.use({ storageState: stateFile("doctor") });

// Every critical result in the sample files, worked out by hand.
const critical = [
  ["David Clarke", "6.5 mmol/L"], // A-1008, exactly on the limit
  ["Harold Bennett", "118 mmol/L"], // A-1015
  ["Samuel Osei", "2.3 mmol/L"], // A-1019
  ["Margaret Hughes", "412 umol/L"], // B003, text; the lab flagged it normal
  ["Imran Qureshi", "26.4 mmol/L"], // B004
  ["David Clarke", "6.8 mmol/L"], // B006, the lab flagged it normal
  ["Grace Adeyemi", ">300 mg/L"], // B011
  ["Linda Marsh", "28 × 10⁹/L"], // B018
  ["Imran Qureshi", "2.3313 mmol/L"], // C7003, 42 mg/dL
  ["Siobhan O'Brien", "64 g/L"], // C7005, 6.4 g/dL
  ["David Clarke", "459.78 umol/L"], // C7007, 5.2 mg/dL
  ["Tomasz Kowalski", "1,250 × 10⁹/L"], // C7009
  ["Yusuf Demir", "0.8 × 10⁹/L"], // C7016
];

test("the critical filter shows exactly the critical results", async ({
  page,
}) => {
  await page.goto("/results");
  await expect(page.getByText("46 records", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "critical" }).click();
  await expect(
    page.getByText(`${critical.length} records`, { exact: true }),
  ).toBeVisible();
  for (const [patient, value] of critical) {
    await expect(
      page.getByRole("row").filter({ hasText: patient }).filter({ hasText: value }),
    ).toHaveCount(1);
  }
});

test("a wrong lab flag is pointed out", async ({ page }) => {
  await page.goto("/results");
  await page
    .getByRole("button", { name: "Open Potassium for David Clarke, B B006" })
    .click();
  await expect(page.getByText('The lab marked this result "N"')).toBeVisible();
});
