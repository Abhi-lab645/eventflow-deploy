---
trigger: always_on
description: "EventFlow web frontend identity, visual-first workflow, accessible UI, and non-destructive development requirements"
---

# 04 — EventFlow frontend design system and UI safety rules

> **Scope:** Any work on `apps/web`, shared UI types, streamed UI payloads, frontend prompts, mockups, screenshots, and frontend design reviews.
>
> **Read first:** repository-root `DESIGN.md` for the complete visual specification. For multi-step work use `.agent/skills/eventflow-frontend-design/SKILL.md`.

## Non-negotiable design direction

1. **Website-First EventFlow V3.** EventFlow is a website-first university event management platform with modern dashboards, navigation, forms, catalog discovery, and secure backend integration. The AI Copilot (/chat) is a supplementary workspace.
2. **Own the visual identity.** Use the EventFlow Soft Modern Workspace design system in `DESIGN.md`: 75-80% white/cloud surfaces, Deep Teal `#176B63` primary brand and interactive controls, white sidebar, soft sage selected navigation, selective pastel accents (lavender `#DCD4F8`, powder blue `#DCE9FA`, peach `#FCE5D4`), and charcoal `#202A35` typography. Derive all component colors via named semantic tokens.
3. **Do not reproduce Phenomenon Studio's e-commerce layouts.** The supplied Phenomenon reference contributes principles and anchor colors, not its typography scale, unusual raw radii, huge image density, or shopping navigation.
4. **One dominant action per decision.** Use clear hierarchy, large readable content, sparse decoration, consistent 4px spacing tokens, restrained elevation, and accessible state labels. Avoid excessive gradients, glassmorphism, stacked badges, decorative animations, and generic shadcn defaults.
5. **Make dark and mobile modes real.** Implement/test 320px, 390px, 768px, 1024px, and 1440px; allow a mobile sidebar drawer; keep composer and action controls visible; honor reduced motion and WCAG 2.2 AA.

## Workflow contract for frontend prompts

6. **Do one original numbered master prompt at a time.** Retain the precise number. Before writing the refined implementation prompt, **show a concrete visual mockup or existing browser screenshot of the requested page/component**. If no image-capable tool is available, label a wireframe as a wireframe. Never claim a visual was rendered without evidence.
7. **Inspect before edit.** Check current components, styles, Next.js version, auth/session provider, shared types, routes, and tests. Reuse working code. Do not recreate or overwrite existing frontend infrastructure to satisfy a design task.
8. **Current scope only.** Prompt 28 is design foundation and a component showcase; 29 login; 30 shell; 31 context bar; 32 thread; 33 safe activity summary; 34 plan tracker; 35 card renderer; 36 confirmation; 37 composer; 38 stream hook. Do not merge future features into today's task.
9. **Define every important state.** Default, hover, focus-visible, disabled, loading, empty, failed, success, offline/expired/stale where relevant. Every actionable control must actually work or be explicitly labeled as a development preview.
10. **Verify rather than assume.** Run the repository's real checks (typecheck, lint, tests, build, browser smoke) and show screenshots/state evidence when supported. State precisely what was not run. Stop before moving to the next prompt.

## Non-negotiable architecture and security behavior

11. **Backend is authoritative.** Do not derive role access, tenant isolation, venue availability, approval authority, event status, risk tiers, or money changes from browser state, assistant prose, or generated card content. Server-authenticated `SessionPrincipal` and policy/domain services decide.
12. **Risk tiers:** T0 reads; T1 guarded reversible writes; T2 server-issued confirmation for shared resource commitments; T3 special confirmation for money, destructive operations, bulk communication, and governance. An approval can only be decided by the assigned human approver or authorized delegate. Respect `.agent/rules/01–03`.
13. **Truthful result states.** A pending venue booking is not a confirmed booking. Never optimistically report “Booked”, “Approved”, “Sent”, or “Paid” as completed before a successful authoritative response. Handle expired, replayed, and denied confirmations as read-only/error states.
14. **Do not expose raw reasoning.** A `thought` or tool/debug payload must not be rendered as private chain-of-thought. Display only approved high-level activity summaries (“Checked room availability”) and plan status, never hidden prompts, secrets, or raw internals.
15. **API protocol is verified, not imagined.** Use the installed shared schemas and actual endpoints. Safely parse `uiPayload` via a card-type discriminator and escape/sanitize untrusted Markdown. If an API is absent, implement a clearly marked design preview and report the dependency; never fabricate a successful integration.
16. **Regression protection.** Do not change backend services, migrations, state machine transition maps, role grants, or working authentication during a frontend design prompt. Any required shared-contract change must be documented, reviewed, and covered by compatibility tests. Keep previous functionality intact.

## Required delivery footer for every frontend task

Report: **original prompt number; design preview; component/page delivered; files modified; real contracts inspected; verification commands and outcomes; responsive and accessibility states; remaining issues; next prompt number (not started).**

If any instruction in this file conflicts with a security/authorization rule, **choose the stricter security rule**. Never override an explicit user-approved scope with aesthetic preferences.
