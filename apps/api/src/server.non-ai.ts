import "./env";
import { type Express } from "express";
import { createNonAiServer, logger, startExpressServer } from "./non-ai-server";

/**
 * Production non-AI Express entrypoint.
 * Deliberately excludes all frozen AI runtime, LLM gateway, tool registration,
 * SSE stream, and conversation routes from both runtime and build artifacts.
 */
export const app: Express = createNonAiServer({ disableAiRoutes: true });

export async function startServer(port = Number(process.env.PORT || 4000)) {
  return startExpressServer(app, port);
}

if (process.env.NODE_ENV !== "test") {
  startServer().catch((err) => {
    logger.fatal({ err }, "Failed to start EventFlow non-AI API server");
    process.exit(1);
  });
}
