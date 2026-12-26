import { rmSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// The suite uses its own database and never touches data/portal.sqlite.
const DB_PATH = "/tmp/lab-portal-e2e/portal.sqlite";
// The config is loaded again in each worker; only the first load may clean up.
if (!process.env.TEST_WORKER_INDEX) {
  rmSync("/tmp/lab-portal-e2e", { recursive: true, force: true });
}

export default defineConfig({
  testDir: "e2e",
  workers: 1, // the specs run in order and share one database
  fullyParallel: false,
  maxFailures: 1,
  timeout: 20_000,
  use: { baseURL: "http://localhost:3000", trace: "off" },
  webServer: [
    {
      command: "npm run start:prod -w api",
      url: "http://127.0.0.1:4000/api/auth/me",
      ignoreHTTPSErrors: true,
      env: { DB_PATH },
    },
    { command: "npm run start -w web", url: "http://localhost:3000/login" },
  ],
});
