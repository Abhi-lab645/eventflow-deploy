import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    // The repository .env is for development; SSE simulation is test-only.
    env: {
      NODE_ENV: "test",
      EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT: process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT ?? "true",
    },
  },
});
