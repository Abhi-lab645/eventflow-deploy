# Security, Multi-Tenant Isolation & RLS Test Results — 2026-11-27

Verified across `tests/e2e/security/isolation-and-rbac.spec.ts` (Pass 1 & Pass 2) and API Vitest security tests.

## 1. Multi-Tenant UI & REST API Isolation (Tenant B: Beta Tech University)
- **Browser UI Check:** Signed in as `tenantb.admin@betatech.edu.test`; inspected `/events`, `/proposals`, `/approvals`, `/budgets`, `/venues`. **0** Tenant A strings or records rendered.
- **Cross-Tenant Strict Denial Checks (HTTP 403 / 404):**
  - `GET /api/v1/events/:eventId` -> denied (`403`/`404`)
  - `GET /api/events/:eventId/budget` -> denied (`403`/`404`)
  - `GET /api/events/:eventId/registrations` -> denied (`403`/`404`)
  - `GET /api/events/:eventId/submissions` -> denied (`404`, fixed via `LIFECYCLE-BUG-016`)
  - `GET /api/events/:eventId/finance/reconciliation` -> denied (`403`/`404`)
  - `GET /api/events/:eventId/reports/:reportId` -> denied (`403`/`404`)
  - `POST /api/events/:eventId/settlement/draft` -> denied (`403`/`404`)
- **Cross-Tenant Empty Non-Existence Checks (HTTP 403/404 or empty collection/null):**
  - `GET /api/v1/approvals/inbox` -> 0 Tenant A rows
  - `GET /api/events/:eventId/certificates` -> empty `[]`
  - `GET /api/events/:eventId/reports` -> empty `[]`
  - `GET /api/events/:eventId/settlement` -> `settlement: null`

## 2. Direct PostgreSQL Restricted Role (`eventflow_app`) RLS Proof
Running inside an interactive transaction under `SET LOCAL ROLE eventflow_app` with `app.university_id = <Tenant B UUID>`:
- `SELECT COUNT(*) FROM event_proposals WHERE event_id = <Tenant A Event>` = **`0`**
- `SELECT COUNT(*) FROM registrations WHERE event_id = <Tenant A Event>` = **`0`**
- `SELECT COUNT(*) FROM budgets WHERE event_id = <Tenant A Event>` = **`0`**
- `SELECT COUNT(*) FROM expenses WHERE event_id = <Tenant A Event>` = **`0`**
- `SELECT COUNT(*) FROM submissions WHERE event_id = <Tenant A Event>` = **`0`**
- `SELECT COUNT(*) FROM event_settlements WHERE event_id = <Tenant A Event>` = **`0`**
- `UPDATE events SET title = 'CROSS_TENANT_TAMPER' WHERE id = <Tenant A Event>` = **`0` rows updated** (only public discovery `FOR SELECT` on completed `PUBLIC` events applies to `events`).

## 3. File Access Control & Credential Proofs
- Unauthenticated `GET /api/files/:fileId/download` -> **401/403**.
- Tenant B authenticated `GET /api/files/:fileId/download` -> **403/404**.
- Tampered signed download token (`?token=tampered-forged-sig-123`) -> **401/403**.
- Certificate public verification (`/api/v1/public/certificates/verify/...`) succeeds for issued credentials, flags revoked credentials as `valid: false, status: "REVOKED"`, and rejects forged tokens.

## 4. Role-Based Separation of Duties & RBAC Negatives
- **Proposal Approval Self-Approval Guard:** Organizer denied approving own proposal (`403`).
- **Student Approval Inbox & Settlement:** `GET /api/v1/approvals/inbox` -> `403`; `POST /settlement/draft` -> `403`; `POST /certificates/issue` -> `403`; `POST /check-ins` -> `403`; `POST /submissions/:id/score` -> `403`.
- **Settlement Separation of Duties:** Organizer (`ORGANIZER`) creates draft & submits `IN_REVIEW`, receives **`403`** on `POST /settlement/finalize`; `FINANCE_OFFICER` successfully finalizes to `SETTLED`.
- **SameSite / CSRF Origin Protection:** `requireTrustedMutationOrigin` actively blocked mutations from unapproved origin `:3002` with `403 ORIGIN_DENIED` until `:3002` was configured in `CORS_ORIGIN`.
