import { resolve } from "node:path";
import { type APIRequestContext, expect, type Page } from "@playwright/test";

export const logins = {
  doctor: { username: "doctor", password: "Doctor-Demo-2026" },
  staff: { username: "labstaff", password: "LabStaff-Demo-2026" },
};
export const stateFile = (who: keyof typeof logins) =>
  `/tmp/lab-portal-e2e/${who}.json`;

export const sample = (name: string) =>
  resolve(import.meta.dirname, "../Lab_Results_Assessment_Data", name);

export async function signIn(page: Page, who: keyof typeof logins) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(logins[who].username);
  await page.getByLabel("Password").fill(logins[who].password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

export async function status(request: APIRequestContext, path: string) {
  return (await request.get(path)).status();
}
