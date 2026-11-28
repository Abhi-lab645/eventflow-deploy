# PostgreSQL Database Invariants Verification — 2026-11-27

Verified directly against PostgreSQL (`localhost:5432`) after both Pass 1 (`eventflow_lifecycle_20261127`) and Pass 2 Clean Replay (`eventflow_lifecycle_replay_20261127`).

## Authoritative Final Lifecycle State Parity

| Domain Invariant | Pass 1 (`eventflow_lifecycle_20261127`) | Pass 2 (`eventflow_lifecycle_replay_20261127`) | Expected Contract |
|---|---|---|---|
| Universities (EFTU + Stage P Tenant B) | 2 | 2 | 1 primary + 1 Stage P isolation tenant |
| Users | 25 | 25 | 1 bootstrap + 23 EFTU personas + 1 Tenant B admin |
| Primary Event Count & Final Status | `1` (`COMPLETED`) | `1` (`COMPLETED`) | `1` closed hackathon |
| Proposals | `1` (`APPROVED`) | `1` (`APPROVED`) | `1` multi-stage approved proposal |
| Governance Approval Requests | `4` | `4` | Proposal + Venue + Budget + Expense |
| Venue & Resource Bookings | `1` + `1` (`APPROVED`) | `1` + `1` (`APPROVED`) | Single booking each, GiST overlap protected |
| Budget Allocation (`total_allocated_paise`) | `10000000` (₹1,00,000) | `10000000` (₹1,00,000) | Exact integer paise persistence |
| Expenses (`amount_paise`, `SETTLED`) | `1` (`800000` = ₹8,000) | `1` (`800000` = ₹8,000) | Budget variance `+9200000` paise |
| Teams & Tasks | `3` teams, `8` tasks (`DONE`) | `3` teams, `8` tasks (`DONE`) | Deterministic completion |
| Registrations (`CONFIRMED`) & Tickets | `8` confirmed, `9` tickets (`7 USED`, `1 ACTIVE`, `1 CANCELLED`) | `8` confirmed, `9` tickets | Strict `max_capacity = 8` respected with FIFO promotion |
| Attendance (`event` vs `session`) | `7` event (`87.5%`), `18` session (`6+5+7`) | `7` event (`87.5%`), `18` session (`6+5+7`) | Absent `student09` un-checked-in; duplicate scans idempotent |
| Resolved Incidents | `1` (`RESOLVED`) | `1` (`RESOLVED`) | Resolved during `ONGOING` |
| Submissions / Finalized Scores / Published Results | `3` / `6` / `3` | `3` / `6` / `3` | Averages `91`, `83`, `75` |
| Certificates (`ISSUED` / `REVOKED`) | `10` / `4` | `10` / `1` | 7 Participation (`0` absent `student09`) + 3 Achievement + 1 Volunteer revoked test |
| Feedback Responses (`NPS = 0`) | `5` (`promoters=2, passives=1, detractors=2`) | `5` | One response per attendee |
| Executive Event Report | `1` (`PUBLISHED`) | `1` (`PUBLISHED`) | Valid `%PDF-` binary output |
| Financial Settlement | `1` (`SETTLED`) | `1` (`SETTLED`) | Finalized solely by `FINANCE_OFFICER` |
| Persistent Audit Logs | `364` | `216` | Append-only governance & settlement trail |
