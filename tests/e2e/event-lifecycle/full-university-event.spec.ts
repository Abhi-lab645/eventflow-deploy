import { test } from "@playwright/test";
import { runStagesDToG } from "./stages/stage-d-to-g";
import { runStagesHToK } from "./stages/stage-h-to-k";
import { runStagesLToN } from "./stages/stage-l-to-n";

test.describe("Primary University Event Full Lifecycle", () => {
  test("executes Stages D through G cleanly across personas and PostgreSQL", async ({ browser }) => {
    await runStagesDToG(browser);
  });

  test("executes Stages H through K cleanly across registration, comms, check-in, and live ops", async ({
    browser,
  }) => {
    await runStagesHToK(browser);
  });

  test("executes Stages L through N cleanly across judging, certificates, feedback, reports, and settlement", async ({
    browser,
  }) => {
    await runStagesLToN(browser);
  });
});
