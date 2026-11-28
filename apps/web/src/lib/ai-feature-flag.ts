/**
 * Hosted frontend AI exclusion flag.
 * Note: This UI/middleware flag is strictly UX gating; the backend independently
 * enforces AI exclusion and disables AI execution & SSE endpoints.
 */
export function isWebAiEnabled(env?: NodeJS.ProcessEnv): boolean {
  const raw = (env ? env.NEXT_PUBLIC_AI_ENABLED : process.env.NEXT_PUBLIC_AI_ENABLED)
    ?.trim()
    .toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "no";
}
