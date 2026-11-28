# 15 — AI Subsystem Preservation & Exclusion Verification Report

## 1. Preserved Frozen AI Modules & Routes
All existing AI implementation remains **100% preserved and unmodified** in the source repository:
- Backend Core: `apps/api/src/core/agent-runtime.ts`, `llm-gateway.ts`, `mock-llm-gateway.ts`, `intent-router.ts`, `context-builder.ts`, `tool-registry.ts`, `confirmation.service.ts`, `apps/api/src/core/llm/*`
- Specialists & Tools: `apps/api/src/specialists/*`
- AI Agent Module: `apps/api/src/modules/13-agent/*` (`conversation.*`, `message.service.ts`, `memory.service.ts`, `run-inspector.service.ts`, `stream.routes.ts`)
- Frontend AI Interface: `apps/web/src/app/chat/*`, `apps/web/src/components/chat/*`, `apps/web/src/components/cards/*`, `apps/web/src/hooks/useEventFlowChat.ts`, `apps/web/src/hooks/useConversations.ts`
- Database AI Tables & Migrations: `conversations`, `messages`, `agent_runs`, `agent_plans`, `agent_plan_steps`, `tool_executions`, `agent_confirmations`, `agent_memories` (0 schema deletions, 0 migration edits, 0 AI rows seeded).

## 2. Deployment Exclusion Boundary Architecture
1. **Backend Feature Flag ([ai-feature-flag.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/core/ai-feature-flag.ts)):** `isAiEnabled()` returns `false` when `AI_ENABLED=false`. Local dev (`AI_ENABLED` unset) retains full compatibility for local AI tests.
2. **Backend Non-AI Entrypoint & Artifact Exclusion ([non-ai-server.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/non-ai-server.ts), [server.non-ai.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/server.non-ai.ts), [build-non-ai.mjs](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/scripts/build-non-ai.mjs)):**
   - Dedicated production build (`pnpm --filter @eventflow/api build:non-ai`) bundles `src/server.non-ai.ts` -> `dist/server.non-ai.mjs` (`132` input files) and fails build immediately if any frozen AI path (`core/agent-runtime`, `core/llm-gateway`, `core/mock-llm-gateway`, `core/intent-router`, `core/context-builder`, `core/tool-registry`, `core/llm/`, `specialists/`, `modules/13-agent/`) is imported.
   - `mountDisabledAiRoutes` returns HTTP `404` `{ error: { code: "AI_SUBSYSTEM_DISABLED" } }` for `/api/conversations*`, `/api/v1/conversations*`, `/api/confirmations*`, and `/api/v1/confirmations*`.
3. **Frontend Exclusion ([ai-feature-flag.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/src/lib/ai-feature-flag.ts), [middleware.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/src/middleware.ts)):**
   - Workspace navigation already omits `/chat`; when `NEXT_PUBLIC_AI_ENABLED=false`, Next.js `middleware.ts` intercepts direct requests to `/chat` and `/chat/:path*` with a `307` redirect to `/dashboard` without modifying frozen `/chat` files.
   - *(Note on artifact nuance per Part 2 Section 6: Next.js still compiles `/chat` route chunks in `.next/server/app/chat` so the frozen source route stays untouched in Git; Next.js `middleware.ts` blocks access in hosted runtime and the backend rejects all AI execution/SSE endpoints independently.)*
4. **Database Dependencies:** `university.service.ts`, `event.service.ts`, and `organization.service.ts` retain non-LLM imports from `core/confirmation.service.ts` for deterministic T2/T3 confirmation records (no LLM or `AgentRuntime` imports).

## 3. Runtime & Build Verification Evidence
- **Git Freeze Verification:** `0` changes made in this phase to `agent-runtime.ts`, `llm-gateway.ts`, `intent-router.ts`, `context-builder.ts`, `tool-registry.ts`, `confirmation.service.ts`, `mock-llm-gateway.ts`, `core/llm/*`, `specialists/*`, `modules/13-agent/*`, `apps/web/src/app/chat/*`, `schema.prisma`, or `migrations/*`.
- **Docker Bundle Verification:** `grep -cE "agentRuntime|OllamaAdapter|GeminiAdapter|OpenRouterAdapter|MockLlmGateway" /app/apps/api/dist/server.non-ai.mjs` returned **`0`**.
- **Runtime Verification Without AI Credentials (`AI_ENABLED=false`, `NEXT_PUBLIC_AI_ENABLED=false`):**
  - Docker `/health` (`200`, `aiEnabled: false`), `/health/ready` (`200`, `database: "connected"`), `/api/v1/info` (`200`, `aiEnabled: false`).
  - `/api/conversations`, `/api/v1/conversations/123/stream`, `/api/confirmations/tok/decide` -> all HTTP `404 AI_SUBSYSTEM_DISABLED`.
  - Next.js `/chat` -> HTTP `307 /dashboard`.
  - Registration (`201`), cookie session `/api/auth/me` (`200`), logout (`200` -> `401`), invalid login (`401`), valid login (`200`) all succeeded with ZERO AI env vars.

## 4. Future Re-Activation Instructions (When Explicitly Authorized Later)
1. Unset or set `AI_ENABLED=true` and `NEXT_PUBLIC_AI_ENABLED=true`.
2. Switch Render entrypoint/build from `build:non-ai`/`server.non-ai.mjs` back to full `server.ts` entrypoint with approved LLM provider credentials.
3. Restore `/chat` navigation links in workspace UI when ready.
