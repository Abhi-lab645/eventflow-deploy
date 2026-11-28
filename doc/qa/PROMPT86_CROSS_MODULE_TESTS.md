# EventFlow V3 — Cross-Module End-to-End User Journeys & Integration Audit (Prompt 86)

**Audit Date:** November 19, 2026  
**Auditor:** Principal Full-Stack Architect & QA Automation Lead  
**Scope:** Verification of the 5 primary user personas and connected cross-module workflows

---

## 1. Student Participant Journey

```
Sign Up / Log In
   └── Discover Event (/discover, /events)
        └── View Event Details (/events/[id])
             └── Dynamic Registration Form (/events/[id]/register)
                  └── View Confirmation & Seat Status (/my-registrations)
                       └── Access Digital Pass (/my-tickets, /my-tickets/[id])
                            └── Gate QR Check-in (Simulated scanning via /events/[id]/check-in)
                                 └── View Issued Certificate (/my-certificates, /my-certificates/[id])
                                      └── Complete Post-Event Survey (/events/[id]/feedback/respond)
                                           └── View Competition Leaderboard (/events/[id]/results)
```

- **Persistence Verification:** Confirmed registration persists in `registrations`; ticket pass generates cryptographic HMAC-SHA256 signature in `tickets`; attendance check-in creates `attendance_records`; post-event feedback answers persist in `feedback_responses`.
- **Navigation Continuity:** Every page provides contextual breadcrumbs and return links; zero dead ends.

---

## 2. Event Organizer Journey

```
Organizer Login
   └── Create Event (/events/new)
        └── Build Agenda & Sessions (/events/[id]/schedule, /events/[id]/sessions)
             └── Submit Proposal (/events/[id]/proposal)
                  └── Configure Registration Form (/events/[id]/registration-form)
                       └── Assemble Organizing Teams (/events/[id]/teams)
                            └── Appoint Leads & Assign Tasks (/events/[id]/tasks)
                                 └── Initialize Budget Envelope (/events/[id]/budget)
                                      └── Pre-Flight Readiness Review (/events/[id]/readiness)
                                           └── Live Operations Command Center (/events/[id]/live-ops)
                                                └── Compile Executive Report (/events/[id]/reports)
                                                     └── Download Official PDF Dossier
```

- **Persistence Verification:** Event transitions follow `StateMachineGuard` (`DRAFT` → `PROPOSED` → `APPROVED` → `PUBLISHED`); budget allocations enforce envelope sum constraint; readiness checklist verifies mandatory operational requirements.
- **Reporting:** Vector PDF executive dossier generated via `pdf-lib` and downloadable through authenticated streaming endpoint.

---

## 3. Volunteer & Staff Operational Journey

```
Volunteer Login
   └── View Assigned Teams (/my-event-teams)
        └── Check Assigned Operational Duties (/events/[id]/staff)
             └── Launch Check-In Scanner (/events/[id]/check-in)
                  └── Scan Attendee Tickets (Camera / Manual Code Fallback)
                       └── Update Assigned Kanban Tasks (/my-tasks, /events/[id]/tasks/[id])
                            └── Complete Checklist Items & Add Progress Notes
```

- **Access Scoping:** Volunteer access is strictly event-scoped via `event_staff_assignments`; scanner verifies `CHECK_IN_OPERATOR` duty; immediate revocation revokes check-in authority in real time.

---

## 4. Judge & Competition Journey

```
Judge Login
   └── Open Judging Portal (/my-judging)
        └── View Assigned Submissions (/events/[id]/submissions/[id])
             └── Evaluate Criteria Rubrics (/events/[id]/judging/evaluate/[id])
                  └── Adjust Sliders & Input Milestone Scores
                       └── Submit Finalized Evaluation (Automated Weight Normalization)
                            └── Organizer Lifts Embargo & Publishes Podium Leaderboard (/events/[id]/results)
```

- **Confidentiality:** Submissions and draft evaluations are strictly confidential prior to official results publication; conflict-of-interest check prevents judges from evaluating their own projects.

---

## 5. Finance Officer & Institutional Settlement Journey

```
Finance Officer Login
   └── View University Budgets Directory (/budgets)
        └── Review Event Category Allocations (/events/[id]/budget)
             └── Decide Budget Revision Requests (/events/[id]/budget/revisions)
                  └── Review Expense Requests (/events/[id]/expenses)
                       └── Record External Disbursements with UTR Reference (/events/[id]/expenses/[id])
                            └── Inspect Double-Entry Financial Ledger (/events/[id]/finance/ledger)
                                 └── Review Financial Reconciliation (/events/[id]/finance/reconciliation)
                                      └── Finalize & Seal Institutional Settlement
```

- **Separation of Duties:** Only `FINANCE_OFFICER` and `UNIVERSITY_ADMIN` can finalize settlements; organizers cannot seal settlements.
- **Ledger Invariant:** Every disbursed expense generates a `DEBIT` financial transaction; voiding generates compensating `CREDIT`; settlement snapshot freezes authoritative totals under row locks.
