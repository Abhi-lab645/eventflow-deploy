import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const webUrl = process.env.E2E_WEB_URL || "http://localhost:3001";

export default defineConfig({
  testDir: path.join(__dirname, "tests/e2e"),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["json", { outputFile: "test-results/playwright-results.json" }],
  ],
  outputDir: "doc/qa/real-world-lifecycle/evidence/browser-traces",
  use: {
    baseURL: webUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: "stage-c1-university",
      testMatch: /university\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "stage-c2-auth-onboarding",
      testMatch: /authentication\/.*\.spec\.ts/,
      dependencies: ["stage-c1-university"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "stage-d-to-n-lifecycle",
      testMatch: /event-lifecycle\/.*\.spec\.ts/,
      dependencies: ["stage-c2-auth-onboarding"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "stage-p-q-security-regression",
      testMatch: /(security|regression)\/.*\.spec\.ts/,
      dependencies: ["stage-d-to-n-lifecycle"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
