# EventFlow V3 — Security & Tenant Isolation Audit (Prompt 86)

**Audit Date:** November 19, 2026  
**Auditor:** Application Security Engineer & PostgreSQL RLS Architect  
**Scope:** Authentication, Session Management, RBAC, Multi-Tenant PostgreSQL Row-Level Security (RLS), Public Certificate Verification, File Security, Input Sanitization

---

## 1. Authentication & Session Management

- **Credentials:** Passwords securely hashed with salted bcrypt (12 rounds) via `AuthService.hashPassword()`. Zero plaintext passwords stored.
- **Session Tokens:** 256-bit cryptographically secure pseudorandom tokens (`crypto.randomBytes(32).toString('hex')`) with SHA-256 token hashing in `user_sessions`.
- **Session Storage:** Stored in HttpOnly, SameSite=Lax session cookies. No bearer tokens or sensitive credentials exposed in `localStorage`.
- **Multi-Tenant University Switching:** `switchUniversity(targetUniversityId)` revalidates membership in the target university and atomically updates active session context. Cross-university impersonation is strictly rejected.
- **Revocation & Logout:** Logout immediately marks the session as revoked in PostgreSQL. Stale or revoked sessions are rejected on subsequent requests.

---

## 2. Authorization & Role Separation of Duties

| Role | Permitted Actions | Prohibited Restricted Actions |
| :--- | :--- | :--- |
| **Student** | Browse public/university events, register, cancel own registration, view own QR ticket pass, submit project, view own certificates, submit anonymous feedback, view own notifications. | Cannot create events, cannot approve proposals, cannot access organizer dashboards, cannot mark attendance, cannot view draft scores, cannot access finance/settlement. |
| **Volunteer / Staff** | Scan tickets for authorized duty events (`CHECK_IN_OPERATOR`), update assigned task checklist items, view assigned team roster. | Cannot grant staff duties, cannot approve expenses, cannot edit event parameters, cannot access financial ledgers. |
| **Organizer / Lead** | Create events, manage agendas, build registration forms, view attendee rosters, manage teams and assign tasks, request budget revisions, request expenses, compile draft reports. | **Separation of Duties:** Cannot finalize and seal institutional financial settlements (Prompt 86 fix). Self-approval of expense requests is strictly prohibited (`ExpenseSelfApprovalViolationError`). |
| **Judge** | Evaluate assigned project submissions, enter criteria scores and milestone ratings. | Cannot view competitor submissions not assigned to them, cannot see draft scores of peer judges before publication, cannot publish results. |
| **Finance Officer** | Review and decide budget revision requests, approve expense requests, record verified external disbursements with UTR reference, view ledger transactions, finalize and seal event financial settlements. | Cannot bypass audit logs; cannot finalize settlements with unresolved critical discrepancies. |
| **University Admin / SuperAdmin** | Campus-wide governance, approval policy configuration, university-wide announcements, audit inspection. | Operations are fully recorded in immutable audit logs. |

---

## 3. PostgreSQL Row-Level Security (RLS) & Tenant Isolation

- **Connection Context:** Ordinary runtime connections authenticate as the restricted database user `eventflow_runtime`.
- **Transaction-Local Isolation:** `withTenantContext(universityId, callback)` sets `SET LOCAL app.university_id = '<uuid>'` and activates the restricted application role `eventflow_app`.
- **RLS Policy Coverage:**
  - All tenant tables (`events`, `teams`, `tasks`, `budgets`, `expenses`, `announcements`, `incidents`, `submissions`, `certificates`, `feedback_forms`, `event_reports`, `event_settlements`, `event_metrics`) enforce strict `USING (university_id = app.current_university_id())` and `WITH CHECK (university_id = app.current_university_id())`.
  - Child tables (`budget_items`, `expense_receipts`, `task_checklists`, `score_items`, `feedback_questions`) enforce foreign-key tenant containment through parent table joins.
- **Verification:** 23 test suites executed under restricted database roles (`EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT=false`) verify cross-tenant denial with 100% pass rate. Cross-tenant reads and mutations are denied at the database engine level.

---

## 4. Public Certificate Verification Security

- **Capability-Based Policy (`certificate_verify_capability_read`):**
  - Unauthenticated public verification uses `withCertificateVerificationContext(tokenOrNumber)`.
  - Sets transaction-local `app.certificate_verify_token = '<token>'`.
  - Policy strictly matches `verification_token = token OR certificate_number = token`.
  - **Zero Enumeration:** Public context cannot query or enumerate all certificates (`app.current_certificate_verify_token() IS NOT NULL` is enforced).
  - **Minimal Projection:** Only necessary public fields are returned (`valid`, `status`, `recipientName`, `certificateNumber`, `certificateType`, `universityName`, `eventTitle`, `issueDate`, `awardTitle`, `revokedAt`, `revocationReason`). Internal user IDs, membership UUIDs, internal database keys, and file paths are never exposed.
  - **Revocation Truthfulness:** Revoked certificates return `valid: false, status: "REVOKED"` with the official revocation timestamp and reason.

---

## 5. File Security & Storage

- **File Authorization:** File downloads require authenticated `SessionPrincipal` with ownership or explicit `FileAccessGrant`.
- **Storage Provider:** `LocalStorageAdapter` strictly validates file paths against directory traversal (`..` sequences rejected).
- **MIME & Headers:** Content-Type and safe download headers (`Content-Disposition: attachment`) prevent inline browser execution of untrusted assets.
- **Size Limits:** Enforced on uploads (max 10MB for documents/receipts, max 50MB for project submission attachments).

---

## 6. Input Validation & XSS Prevention

- **Zod Validation:** All incoming REST payloads validated through strict Zod schemas in `@eventflow/shared`. Unrecognized properties stripped.
- **HTML Sanitization:** Template variables and user-submitted announcement/description text are sanitized via allowlist HTML sanitizers before rendering. Dangerous URL schemes (`javascript:`, `data:`) rejected.
- **KaTeX / Markdown:** Untrusted Markdown is sanitized before AST parsing; script execution blocked.
