# EventFlow working agreement (EventFlow V3)

## Strategic Development Direction — Website-First Architecture & AI Development Freeze

EventFlow is officially developed as a complete, standalone, professional university event-management SaaS website.

AI development is **FROZEN** until the conventional website and all core business workflows are complete.

### 1. Freeze AI Development
- **Do not modify, delete, refactor, rewrite, or expand** any existing AI implementation.
- Preserve all existing AI source code, models, and infrastructure completely intact for future development:
  - `AgentRuntime`, `LlmGateway`, `IntentRouter`, `SpecialistRegistry`, `ToolRegistry`, `ContextBuilder`.
  - All AI specialist tools, prompts, system instructions, and schemas.
  - Conversation and confirmation infrastructure (`ConversationService`, `MessageService`, `ConfirmationService`).
  - Ollama, Gemini, OpenRouter, and `MockLlmGateway` integrations.
  - All AI-related database models (`Conversation`, `Message`, `AgentRun`, `ToolExecution`, `AgentMemory`, etc.) and migrations.
  - All AI-related test suites and documentation.
- Do not uninstall local models, remove AI dependencies, or modify AI prompt engineering.
- AI integration will be reconsidered only after the full conventional website is complete and production-ready.

### 2. Website Independence from AI
- The conventional EventFlow website operates with **ZERO dependency** on LLM inference, AI providers, or AI runtime availability.
- Website functionality must never require:
  - Ollama to be running.
  - An LLM API key.
  - `AgentRuntime` execution.
  - AI tool calls or AI-generated decisions.
- Normal website operations (browsing, event forms, dashboards, agendas, sessions, calendars, proposals, approvals, tickets, check-in, tasks, budgets) operate strictly through authenticated REST APIs, validated inputs, deterministic domain services, and PostgreSQL transactions.
- **AI Copilot (`/chat`) is hidden from normal website navigation**. The underlying route and files remain completely preserved in the codebase, but the primary user navigation focuses exclusively on core SaaS modules.
- Deterministic business logic is **NOT AI** and continues being actively developed:
  - Conflict checking, scheduling feasibility, budget math, resource availability, approval policy evaluation, and attendance calculations.

### 3. Approved Design System — EventFlow Soft Modern Workspace
The approved visual design system is **EventFlow Soft Modern Workspace** specified in `DESIGN.md` and `apps/web/src/styles/eventflow-v3-tokens.css`:
- 75–80% white/cloud neutral surfaces (`#FFFFFF`, `#F6F8F9`, `#F0F3F5`)
- White lightweight sidebar (`#FFFFFF`) with thin neutral border (`#E2E7EB`)
- Deep teal primary brand & interactive controls (`#176B63`, hover `#12574F`)
- Soft sage selected navigation & highlights (`#DCEEE5`, text `#245C4B`)
- Selective pastel palette: Soft Sage (`#DCEEE5`), Lavender (`#DCD4F8`), Powder Blue (`#DCE9FA`), Soft Peach (`#FCE5D4`)
- Charcoal text hierarchy (`#202A35`, muted `#627080`)
- Expanded Rich Accents (Prompt 69 Addendum):
  - **Royal Plum (`#71357B`)**: Event Management
  - **Aqua Blue (`#238A91`)**: Calendar & Scheduling
  - **Sunset Coral (`#E05828`)**: Governance & Approvals
  - **Golden Yellow (`#9A680C`)**: Finance & Ticketing
  - **Periwinkle (`#4C52A3`)**: Teams & Task Kanban
  - **Mint Green (`#1B6E4A`)**: Venues & Logistics
  - **Rose Pink (`#A13460`)**: Certificates & Badges
  - **Warm Cream (`#FEF5F0`)**: Neutral canvas & settings surfaces
- Permanent Light Only architecture: zero dark mode toggles, listeners, or theme overrides; `color-scheme: light;` enforced.

## Read before changing code

Read `DESIGN.md`, `doc/V3_CAPABILITY_MATRIX.md`, `doc/EVENTFLOW_V3_WEBSITE_ROADMAP.md`,
`.agent/rules/01-architecture-invariants.md`,
`.agent/rules/02-state-machines-and-tiers.md`,
`.agent/rules/03-regression-protocol.md`, and
`.agent/rules/04-frontend-design-system.md`.

## Scope and compatibility

- Implement only the user-requested numbered master prompt. Inspect its existing
  dependencies first; do not begin a later prompt.
- Preserve the pnpm workspace, Prisma schema and migrations, existing public
  service/schema contracts, authentication, tests, and the AI Copilot route (`/chat`).
- Normal website operations (dashboards, browsing, event forms, detail views) MUST
  operate directly through authenticated REST APIs and domain services with ZERO
  dependency on LLM inference or AI runtime availability.
- Report the actual files changed, contracts inspected, commands run, outcomes,
  and any unrun or blocked validation.

## Architecture and security

- Keep web controllers and page components thin. Domain work belongs in `apps/api/src/modules`;
  REST endpoints validate schema inputs and call domain services, never Prisma directly.
- Derive user, membership, and university context from the server-authenticated
  `SessionPrincipal`; never accept those identifiers from client or LLM arguments.
- Enforce every tool operation through `ToolRegistry` and `PolicyEngine`. The
  model must not execute SQL/Prisma mutations or set roles/permissions.
- Respect T0–T3 risk tiers: T2/T3 actions require server-issued confirmations;
  T3 approvals remain human decisions. Preserve idempotency, audit history,
  persistent AgentRun/ToolExecution history, and limits.
- Preserve tenant isolation, membership scope, file authorization, memory scope
  isolation, and state-machine transitions. Use `StateMachineGuard.transition()`
  for guarded status changes; retain transactional history and outbox writes.

## Frontend

- Follow the EventFlow Soft Modern Workspace design system (`DESIGN.md`).
- Derive all component styling via semantic tokens; never use scattered hardcoded hex codes.
- Do not introduce competing design systems, raw chain of thought, or optimistic
  success for server-authorized actions.
- Ensure responsive support for 390px (mobile), 1024px (tablet), and 1440px (desktop).

## Permanent browser inspection and self-correction rule

After implementing changes, open the actual running EventFlow website using available browser tools.
Do not simply report that code compiles. Perform actual visual and functional inspection:
1. Inspect previously implemented pages and newly implemented pages across viewports and themes.
2. Check color balance, sidebar appearance, typography, spacing, contrast, console errors, and network calls.
3. If an issue is found, identify the root cause, modify source code, and re-inspect until acceptance criteria pass.
4. Keep the actual frontend and backend running so the user can inspect the live site directly.
5. Do not submit screenshots, videos, or browser recordings as delivery evidence.

## Permanent open-source reusability rule

Before building any complex UI component from scratch, research suitable existing free, open-source components through GitHub and official developer websites.

Preferred candidate resources:
- UI primitives: shadcn/ui
- Accessible components: Radix UI
- Primary icons: Lucide
- Additional icons: Tabler Icons
- Data tables: TanStack Table
- Charts: Recharts
- Calendar: FullCalendar standard components
- Drag-and-drop: dnd kit
- Animation: Motion
- Landing page components: Magic UI
- Creative components: Aceternity UI free components
- Accessible utilities: React Aria
- Illustrations: unDraw
- Fonts: Google Fonts
- Photography: Unsplash and Pexels

Before adopting any component:
1. Verify the exact component license (permissive, e.g., MIT, Apache 2.0).
2. Verify commercial-use permissions.
3. Check repository maintenance and compatibility with React / Next.js.
4. Review relevant source code.
5. Inspect dependencies for security concerns.
6. Preserve required copyright and license notices.
7. Adapt the component to EventFlow Mono Workspace tokens.
8. Verify responsiveness and accessibility (WCAG 2.2 AA).
9. Connect it to actual application functionality (zero decorative mockups).
10. Document the dependency and its origin in `doc/THIRD_PARTY_RESOURCES.md`.

Use Lucide as the primary icon system. Prefer existing installed components before adding new dependencies. Never purchase premium components or copy proprietary website source code. This rule applies to every future EventFlow development milestone.

## Permanent UI/UX interaction integrity and connected workflows rule

Every visible interactive element must be fully functional, connected, and truthful:
1. **Zero dead buttons:** Every button, tab, link, or menu action must perform an actual operation, navigation, or dialog. If a capability is not yet implemented or restricted, clearly display it as disabled with an explanation or omit it.
2. **End-to-end user journeys:** Connect every page naturally to preceding and succeeding steps (e.g. event detail -> register / waitlist -> my registrations / my tickets -> ticket pass with QR).
3. **No dead-end pages:** Every page must provide clear contextual breadcrumbs, return routes, or related module actions.
4. **Complete lifecycle feedback:** Every mutating action must reflect its lifecycle state (idle, pending/loading, success confirmation, error handling with actionable recovery).
5. **Role-aware navigation:** Organizers, students, and administrators only see actions and routes appropriate to their verified permissions; unauthorized operations are handled with clean access-denied states.
6. **No fake states:** Data-changing operations must reflect genuine PostgreSQL persistence; never mock success optimistically before the server confirms.

## Validation

- At minimum run:
  - `pnpm --filter @eventflow/api typecheck`
  - `pnpm --filter @eventflow/api test`
  - `pnpm --filter @eventflow/web typecheck`
  - `pnpm --filter @eventflow/web test`
- Do not run destructive database commands or alter `.env` files without explicit authorization.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- For Prisma schema questions, run `node scripts/generate-schema-index.mjs --check` after the Graphify query. If it reports stale or missing, run `node scripts/generate-schema-index.mjs --update` exactly once; the generator compares the schema SHA-256 and performs no writes when `packages/db/prisma/schema.prisma` is unchanged.
- Retrieve a focused model with `node scripts/query-schema-index.mjs <ModelName>` or search with `node scripts/query-schema-index.mjs --search <term>` instead of repeatedly reading the full Prisma schema. The generated index includes fields, enums, relationships, unique constraints, and source line ranges.
- Keep schema-index artifacts under the ignored `graphify-out/` directory. Do not add another Graphify hook or invoke Graphify and the schema generator more than once for the same change set; the existing Graphify hooks remain the sole graph rebuild mechanism.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
