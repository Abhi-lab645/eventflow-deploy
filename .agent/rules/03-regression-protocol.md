# Non-Destructive Iterative Development Protocol

1. Before completing any prompt, run `pnpm --filter @eventflow/api typecheck` and `pnpm --filter @eventflow/api test`.
2. Never modify existing Domain Service method signatures or existing Tool Zod schemas unless explicitly instructed; extend via new methods or optional fields.
3. Every new tool must register in `ToolRegistry` with an explicit `permissionCode`, `riskTier` (`T0`|`T1`|`T2`|`T3`), and a unit/contract test in `apps/api/test/tools/`.