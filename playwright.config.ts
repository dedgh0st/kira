import { defineConfig } from "@playwright/test";
import path from "node:path";
import os from "node:os";
import { mkdtempSync } from "node:fs";
const baseURL = "http://127.0.0.1:3276";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 180000,
  use: {
    baseURL,
    actionTimeout: 8500,
    browserName: process.env.KIRA_BROWSER === "webkit" ? "webkit" : "chromium",
    launchOptions: {
      executablePath: process.env.KIRA_BROWSER === "webkit" ? undefined : process.env.KIRA_CHROMIUM,
    },
  },
  webServer: {
    command: "pnpm start -p 3276",
    url: baseURL + "/api",
    env: {
      KIRA_METRICS_TOKEN: "",
      KIRA_GRAFANA_URL: "",
      KIRA_DATA: mkdtempSync(path.join(os.tmpdir(), "kira-test-")),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
