---
name: eventflow-frontend-design
description: >
  Design, implement, critique, or refine a single EventFlow web page or UI component.
  Use this skill for Next.js frontend work, custom UI/UX, ChatGPT-style chat screens,
  role-aware flows, streamed generative UI cards, page mockups, responsive reviews,
  design-token updates, and the numbered Antigravity frontend prompt series.
---

# EventFlow Frontend Design & Implementation Skill

## Purpose

Build **one coherent EventFlow frontend increment at a time**, without breaking earlier verified features, abandoning the conversation-led product, or copying a stock ChatGPT/shadcn template.

**Canonical design guide:** `DESIGN.md` in the repository root. Read it before proposing design changes. The persistent project instruction is `.agent/rules/04-frontend-design-system.md`; the existing `.agent/rules/01–03` govern architecture, risk tiers, and regression safety.

**Project direction:** Web-chat-first Next.js thin client + existing authenticated backend, not the older PDF's Telegram-only UI. Retain PDF principles D3–D8: typed domain tools, code-enforced authorization, confirmation tiers, human approvals, state guards, and durable execution.

---

## Trigger conditions

Use this skill when asked to:

- Design/refine an EventFlow page, view, responsive layout, interaction, or component.
- Turn an existing numbered master prompt into a **refined, executable Antigravity prompt**.
- Produce a mockup or visual preview of a future EventFlow feature.
- Build/review the chat workspace, login, sidebar, context bar, message thread, composer, notification drawer, or generative UI card.
- Audit the frontend for visual inconsistency, accessibility, poor hierarchy, regressions, or state-management errors.
- Implement/extend UI tokens and a `/design-system` component gallery.

Do **not** use this skill to authorize or implement database migrations, backend role grants, state machine transitions, or agent-tool policies; route those tasks through the architecture/security rules. Frontend work may consume APIs but must not redefine their security properties.

---

## Fixed execution contract

1. **One prompt at a time.** Preserve original IDs from the uploaded 210-prompt playbook. Never silently renumber, jump ahead, or bundle unrelated features.
2. **Visual before implementation prompt.** First show a concrete visual design of the requested page/component: generate an image with an available authorized image tool, or render a high-fidelity local component/browser screenshot. If neither is available, provide an explicitly labeled textual wireframe. Do not claim an image was generated if it was not.
3. **Prompt after visual.** Following the visual, deliver exactly the current refined prompt, with scope and acceptance gates. Do not send the next prompt in the sequence until requested.
4. **Inspect before editing.** If source code is accessible, inspect existing routes, components, styles, package scripts, shared types, and backend contracts before making changes. If inaccessible, produce a design/prompt specification and clearly state that no repository changes have been performed.
5. **Implement smallest viable slice.** Reuse stable components; do not rewrite functioning auth, chat, or state logic as a side-effect of styling.
6. **Verify behavior.** No simulated functional success and no claims of tests run without tool evidence.

### Master frontend starting sequence

| Number | Scope | Never pre-implement |
|---|---|---|
| 28 | Next.js frontend foundation, styled primitives, design tokens, showcase | Full chat UI, streaming, login workflow |
| 29 | Auth UI, OTP, dev-only demo persona tool | Production auth bypass |
| 30 | Chat shell and conversation sidebar | Future card-specific business rules |
| 31 | University / event context header + notification affordance | Tenant/session logic in client |
| 32 | Thread, message text, Markdown, files, scroll behavior | Raw model reasoning |
| 33 | Safe high-level agent activity trace | Private chain-of-thought |
| 34 | Visible plan steps and progress states | False guaranteed outcomes |
| 35 | UI card registry/renderer and unknown-card fallback | Arbitrary JSON execution |
| 36 | Server-confirmed T2/T3 action card | Fake or local-only authorizations |
| 37 | Composer, attachments, keyboard/IME interaction | New backend file service unless separately scoped |
| 38 | SSE hook and stream state management | Backend protocol rewrites |

Inspect the playbook for later frontend tasks by their exact numbers rather than guessing the next ID.

---

## Workflow A — Refine one frontend prompt

### A1. Extract intent and inspect dependencies

Record: original prompt ID, goal, user role, impacted routes/components, data inputs, backend dependencies, key edge cases, features already implemented, and explicitly excluded work.

Read `DESIGN.md`, the current prompt entry from the master playbook, and only the relevant sections of the architecture reference. If there is conflict, use actual repository behavior and the established web-chat-first architecture rather than copying the Telegram adapter into the frontend.

### A2. Specify the visual outcome

Before authoring the refined prompt, describe:

- **Page/component intent:** what job it enables.
- **Anatomy:** container, header, primary content, secondary content, controls, feedback states.
- **Composition:** desktop layout and mobile layout; specify approximate proportions.
- **Visual vocabulary:** Poppins headings, Inter UI, 75-80% white/cloud foundations, Deep Teal (`#176B63`) primary interactive controls, white sidebar, soft sage selected states, selective pastel accents (lavender, powder blue, peach), charcoal `#202A35` typography, and red reserved for critical/error/destructive cases.
- **Actual content:** a realistic event-management example. Demo content must be labeled as illustrative.
- **Interaction states:** idle, hover, focus, loading, empty, error, offline, success, stale/expired when relevant.

### A3. Deliver visual first

When visual generation is available, create a polished 16:9 desktop view by default, plus a separate mobile frame if requested or if responsive interaction cannot be explained by the desktop image. The picture is a **concept to review** and does not depict implemented functionality. Avoid reproducing rival product branding or treating the reference sample's outdated mock dates as live data.

For existing code, prefer local browser screenshots of the actual implementation over fabricated imagery. Compare desktop and mobile views, and call out mismatches.

### A4. Produce one implementation-ready prompt

Use this order:

1. **Title** — `EventFlow — Refined Prompt N: <specific feature>`.
2. **Role and objective** — one concrete deliverable.
3. **Preflight inspection** — exact files/APIs to inspect and non-destructive assumptions.
4. **Visual acceptance** — approved screenshot reference, layout, type, tokens, hierarchy.
5. **Components and anatomy** — explicit variants, states, keyboard behavior, mobile adaptations.
6. **Data contracts** — existing response types and endpoints to verify, authorization boundary.
7. **Build steps** — small sequence; avoid premature refactors and unrelated features.
8. **Out of scope** — protect next prompt numbers and existing modules.
9. **Validation** — accessibility, responsive screenshots, typecheck/lint/tests/build, existing smoke cases.
10. **Completion report** — exact changed files, evidence, blockers, next sequential ID (without beginning it).

A good refined prompt should allow Antigravity to deliver the current feature **without requiring guesswork about UI states** and without silently replacing existing code.

---

## Workflow B — Implement one approved design

### B1. Audit the repository

Check existing `apps/web` paths, configured versions, Tailwind strategy, CSS variable conventions, authentication/session provider, API client, shared Zod schemas, test framework, and scripts. Run baseline checks where possible. If a referenced endpoint is not implemented, note it and provide a distinctly labeled design-only preview rather than an inert button pretending to work.

### B2. Make a narrow change plan

State files to add/edit, components to reuse, API boundaries, and risk level. Prefer semantic components and native HTML behavior. Use TypeScript discriminated unions for card variants and validate externally supplied `uiPayload`.

### B3. Build for the real behavior

- **Primitives:** semantic token classes, minimal variants, accessible focus and keyboard operations.
- **Conversations:** stable message IDs, Markdown sanitization, attachment preview guards, long text wrapping.
- **Streaming:** handle `text_delta`, `plan_update`, `tool_call` safe summaries, `ui_card`, `done`, errors/reconnection. Keep scroll position when the user is reading earlier content.
- **Privacy:** never render raw internal LLM `thought` or chain-of-thought. Only show server-authorized high-level status summaries.
- **Risk:** T2/T3 actions are **server-issued** confirmation records; client button only submits a decision to an authorized endpoint. Approval decisions are performed by the assigned human/delegate, not the model.
- **Tenant context:** university ID, membership ID, role permissions, financial amounts, current approval state, and venue availability come from authenticated backend contracts.
- **Dev personas:** convenience switching must be truly disabled in production; never disguise a UI-only role switch as a permission grant.

### B4. Visual and accessibility verification

At minimum capture/test:

- Mobile 320px and 390px, tablet 768px, desktop 1024px and 1440px.
- Light and dark mode where supported.
- Keyboard traversal, Enter/Space, Escape, visible focus, disabled behavior, and screen-reader naming.
- Real text sizes, long title/message, empty content, error/timeout, loading, session expiry.
- Confirm/cancel when the backend reports successful, failed, expired, already resolved, or insufficient permission.
- 200% zoom, reduced motion, color contrast, and no page-level horizontal overflow.

### B5. Regression evidence

Run the repository's **actual** scripts, not assumed command names. Typically check typecheck, lint, unit/component tests, and build for `apps/web`; run affected API/contract tests if shared schemas or network behavior changed. Where provided, replay the established golden conversations or existing browser smoke scenarios. Avoid claiming success for unrun tests.

Report before/after UI evidence and summarize all changed files, risks, and follow-ups. Stop at the current prompt.

---

## Component authoring spec

For any component added or revised, document these sections in order:

1. **Overview:** purpose, use/not-use cases, role access.
2. **Tokens/foundations:** no ad hoc values; CSS variables and approved type roles.
3. **Anatomy and variants:** named child regions and props.
4. **States and interactions:** all relevant defaults, hover/focus/active/disabled/loading/error/empty/success/expired.
5. **Accessibility:** semantic role, focus movement, ARIA, live updates, keyboard and touch.
6. **Content:** label, error, timestamp, currency, status wording; mock data provenance.
7. **Anti-patterns:** at least one concrete incorrect usage and why.
8. **Verification:** responsive/contrast checks and relevant tests.

### Example: venue confirmation card

**Allowed:** Show a server-authored venue name, requested local date/time, current verification state, expiration, action scope, and Confirm/Cancel that submit to the existing confirmation endpoint. Display `Pending` while awaiting the server result; render `Confirmed` only when the API returns a final success.

**Forbidden:** Read `uiPayload` and immediately update booking status in local state; display “Booked” optimistically; let chat text containing “approve it” bypass the assigned approver; allow confirming the same action twice.

---

## EventFlow visual review rubric

Score each criterion from 0 (missing) to 2 (excellent):

| Criterion | 2-point standard |
|---|---|
| Brand identity | Clearly EventFlow; not a stock template or imitation |
| Hierarchy | Primary task easy to locate at first glance |
| Conversation primacy | Chat content dominates over administrative navigation |
| Token discipline | Consistent semantic colors, type, radii and spacing |
| State truthfulness | All statuses match server-confirmed reality |
| Action safety | High-impact steps require appropriate confirmation |
| Responsive | No lost actions or overflow at mobile widths |
| Accessibility | Keyboard, contrast, focus, labels, updates work |
| Performance | Fast perceived response and stable layout |
| Regression safety | Existing functions validated or limitations disclosed |

**Pass target:** at least 17/20, with **no zero** in action safety, state truthfulness, accessibility, or regression safety. This rubric is an internal quality target, not a measured score unless tests were actually performed.

---

## Mandatory finish format

```text
Prompt: <original number and title>
Design: <visual concept / screenshot produced, or explicitly unavailable>
Scope delivered: <specific page/component>
Changed files: <exact paths, or none if drafting only>
API/contracts verified: <which, or not inspected>
Checks actually run: <commands and results, or not run>
Screens verified: <breakpoints, theme and important states>
Outstanding issues: <truthful list>
Next prompt: <next in user-supplied sequence — not started>
```

**Never skip** the visual-first step when generating the next refined frontend prompt. **Never silently start the following prompt.**
