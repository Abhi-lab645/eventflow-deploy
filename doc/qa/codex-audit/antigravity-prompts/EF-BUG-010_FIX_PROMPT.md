# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-010

## Objective

Fix the Event Sessions filter so every returned session can be found through a truthful filter choice. Work only on EF-BUG-010; preserve the EventFlow Soft Modern Workspace design, REST contracts, AI freeze and current database data.

## Evidence to reproduce first

See `doc/qa/codex-audit/defects/EF-BUG-010.md` and BR-027. With Quick Demo Persona Switcher as Student, `/events/986d9148-f555-4742-8fad-e722d632b121/sessions` shows `All Sessions (2)` with two `SESSION` badges. Selecting WORKSHOP or KEYNOTE shows no sessions. Source: `apps/web/src/app/events/[eventId]/sessions/page.tsx:94-100,425`; `apps/api/src/modules/03-events/event.routes.ts:125`; `apps/web/src/lib/events/client.ts:178-188`.

## Implementation requirements

1. Inspect how the API stores and returns `sessionType`, including legacy null/empty values and custom values. Do not rewrite existing records merely to make the filter pass.
2. Make the filter options cover every type actually represented in the loaded data. Give null/empty types a clear `Uncategorized` or equivalent filter and visible badge, backed by the same matching predicate. Keep known types human-readable (for example TECH_TALK -> Tech Talk). Do not derive type from title words.
3. Ensure filter counts and empty states correspond to the selected type. Preserve All Sessions and the existing create/edit flows for authorized organizers. Do not expose management controls to Student.
4. Use existing components and semantic tokens; check 390px and 1440px, accessible button names and keyboard activation.

## Acceptance and verification

Create focused fixtures/tests for known type, null, empty string and custom type. Every record must appear under All and a specific filter; selecting and clearing filters must not lose records or mutate data. Reproduce the observed page in the real browser with Student and Organizer Quick Demo personas. Run `pnpm --filter @eventflow/web typecheck`, `pnpm --filter @eventflow/web test`, and the AGENTS.md API validation commands. Report exact files, commands, results and remaining limits. Stop after this defect.
