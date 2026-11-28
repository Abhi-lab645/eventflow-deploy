/**
 * Feature flag controlling whether the frozen EventFlow AI subsystem
 * (LLM gateway, AgentRuntime, tool registry registrations, and conversation/SSE routes)
 * is mounted in the Express application.
 *
 * Local development and Vitest default to enabled unless AI_ENABLED is explicitly false.
 * Hosted non-AI production deployments must set AI_ENABLED=false and use the
 * non-AI server entrypoint so frozen AI code is excluded from both runtime and bundle.
 */
export function isAiEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.AI_ENABLED?.trim().toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "no";
}
