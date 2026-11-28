# Fix priority queue

All EF-BUG-003 through EF-BUG-013 were resolved in the unslop/ui-ux-pro-max session on 2026-11-27.
See BUG_REGISTRY.md for status of each bug and pre-existing test failures.

## Remaining open items

1. **EF-BUG-002** (BLOCKED) — Onboarding offers no self-service university access request.
   Needs a synthetic no-membership browser persona to verify. Not reproducible with existing demo personas.

## Pre-existing test failures (not in queue — do not fix as part of UI/unslop work)

- `proposal.routes.test.ts` × 2: exam scheduling block conflict with seeded academic calendar
- `public.routes.test.ts` × 1: pagination limit hides newly created event (page 2 of 17 results)
- `resource.routes.test.ts` × 1: same pagination issue — resource not on page 1
- `governance.routes.test.ts` cascades: UUID Prisma fixture error (pre-existing)

These require targeted test fixture fixes (not application code changes) and should be addressed in a dedicated test-isolation pass.
