# EventFlow Core Architectural Rules (NEVER VIOLATE)

1. **D1 & D2 - Thin Chat UI Only:** Do not build traditional CRUD pages, tables, or forms for domain modules. The chat thread (`apps/web/src/app/chat`) is the only product interface. All rich interactions happen via streamed `uiPayload` cards inside messages.
2. **D3 - Strict Layer Separation:** LLM Tool definitions (`apps/api/src/specialists/tools/*`) MUST NEVER import or call `prisma` directly. Tools only validate inputs via Zod and call Domain Services (`apps/api/src/modules/*`).
3. **D4 - Server-Side Principal Context:** Never accept `universityId`, `actorUserId`, or `actorMembershipId` from LLM tool arguments. Always inject them from the authenticated `SessionPrincipal` resolved by the server.
4. **D5 & D6 - Risk Tiers & Human Governance:**
   - `T0` (Read): Execute immediately.
   - `T1` (Reversible Draft in own scope): Execute in DB transaction + write `ToolExecution` and `AuditLog`.
   - `T2` (Resource-committing): Pause `AgentRun` (`AWAITING_CONFIRMATION`), create `AgentConfirmation` with SHA-256 `payloadHash`, and stream a `CONFIRMATION_CARD` to the UI.
   - `T3` (Money, Bulk Broadcast, Destructive, Approvals): Require human confirmation card; `decide_approval` can ONLY be executed by the assigned human approver or active delegatee, NEVER autonomously by the agent.
5. **D7 - Guarded State Machines:** Never run `prisma.<model>.update({ data: { status: ... } })` directly in services. Always call `StateMachineGuard.transition()` which validates the transition map and writes a row to `EntityStatusHistory` and `OutboxEvent` inside the same `$transaction`.