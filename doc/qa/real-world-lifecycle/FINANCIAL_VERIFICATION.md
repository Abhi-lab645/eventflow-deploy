# Financial Accounting, Ledger & Settlement Verification — 2026-11-27

All monetary math uses authoritative `BigInt` integer **paise** values persisted in PostgreSQL (`₹1 = 100 paise`).

| Ledger Stage | Actor Role | Endpoint / UI Workflow | Verified Amount (Paise) | Display INR | DB & Ledger Invariant |
|---|---|---|---|---|---|
| 1. Event Budget Created | `ORGANIZER` | `/events/:id/budget` (`POST /api/events/:id/budget`) | `10000000` | `₹1,00,000.00` | Line items sum cleanly to allocated ceiling |
| 2. Budget Approval | `UNIVERSITY_ADMIN` | `/approvals/:requestId` | `10000000` | `₹1,00,000.00` | `Budget.status = APPROVED`, audit log created |
| 3. Expense Request Submitted | `ORGANIZER` | `/events/:id/expenses` | `800000` | `₹8,000.00` | Catering vendor invoice request within category cap |
| 4. Expense Request Approved | `FINANCE_OFFICER` | `/events/:id/expense-requests/:id` | `800000` | `₹8,000.00` | Unpaid approved expense triggers `CRITICAL` blocking discrepancy prior to payment |
| 5. Payment Settled (`RECORDED -> SETTLED`) | `FINANCE_OFFICER` | `/events/:id/expenses/:expenseId` | `800000` | `₹8,000.00` | `Expense.status = SETTLED`, `Budget.totalSpentPaise = 800000`, `DEBIT` financial transaction recorded |
| 6. Financial Reconciliation | `FINANCE_OFFICER` | `/events/:id/finance/reconciliation` | Alloc `10000000`, Exp `800000`, Inc `0`, Net `-800000` | `₹8,000.00` / `₹1,00,000.00` (8% utilized) | `isBalanced = true`, `canSettle = true`, `blockingReasons = []` (1 `WARNING` for subsidy coverage) |
| 7. Settlement Draft & Review | `ORGANIZER` | `/events/:id/post-event` (`POST /settlement/draft` -> `/review`) | `800000` expense | `₹8,000.00` | Student blocked (`403`); status `DRAFT -> IN_REVIEW`; Organizer self-finalize blocked (`403`) |
| 8. Settlement Finalization | `FINANCE_OFFICER` | `POST /api/events/:id/settlement/finalize` | `800000` expense, `-800000` net | `SETTLED` | `EventSettlement.settlementStatus = SETTLED`, immutable locked snapshot in Postgres |
