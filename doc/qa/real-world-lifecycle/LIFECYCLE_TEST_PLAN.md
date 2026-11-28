# End-to-End Lifecycle Test Plan (`National University Innovation & Technology Hackathon`)

## Scope & Determinism Rules
1. **Zero Pre-Seeded Shortcuts:** Every operational entity (`Event`, `EventProposal`, `Venue`, `VenueBooking`, `Resource`, `ResourceBooking`, `EventSchedule`, `EventSession`, `Budget`, `ExpenseRequest`, `Expense`, `Team`, `Task`, `RegistrationForm`, `Registration`, `Ticket`, `AttendanceRecord`, `Announcement`, `ReadinessChecklist`, `Incident`, `JudgingRubric`, `Submission`, `Score`, `Result`, `CertificateTemplate`, `Certificate`, `FeedbackForm`, `FeedbackResponse`, `EventReport`, `EventSettlement`) is created and transitioned through real authenticated Playwright browser workflows and verified REST API mutations.
2. **Authoritative Database & Negative Coverage:** Every stage verifies positive persistence via PostgreSQL (`createLifecycleAdminPrisma`) alongside role-based negative checks (`403`/`409`/`400`), capacity limits, and state-machine invariants.

## Playwright Orchestration Suite (`tests/e2e/`)
- `tests/e2e/university/01-clean-state-and-setup.spec.ts` — Stage A, C1
- `tests/e2e/authentication/02-registration-google-onboarding.spec.ts` — Stage C2 + Google OAuth config/error contract checks
- `tests/e2e/event-lifecycle/stages/stage-d-to-g.ts` — Stages D (Proposal/Governance), E (Venues/Resources/Schedule), F (Budget/Expense/Settlement/Ledger), G (Teams/Staff/Tasks)
- `tests/e2e/event-lifecycle/stages/stage-h-to-k.ts` — Stages H (Registration/Capacity=8/Waitlist/Tickets), I (Announcements/Notifications), J (Readiness/`ONGOING`), K (Check-In/Sessions/Incidents/Live Updates)
- `tests/e2e/event-lifecycle/stages/stage-l-to-n.ts` — Stages L (Judging/Completion), M (Certificates/Feedback/Analytics/Reconciliation/Executive PDF/Settlement), N (Closure Audit)
- `tests/e2e/security/isolation-and-rbac.spec.ts` — Stage P (Tenant B UI/REST/File/Postgres `eventflow_app` RLS isolation + RBAC)
- `tests/e2e/regression/responsive-and-recovery.spec.ts` — Stage Q (Viewports `390px`–`1920px`, Light-only check, error-route recovery)
