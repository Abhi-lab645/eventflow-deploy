# Synthetic Test Personas — EventFlow Test University

All actors were provisioned exclusively through the architectural foundation bootstrap (`lifecycle.admin.20261127@example.test`) and UI invitation + onboarding flows on `EventFlow Test University` (`EFTU`), using synthetic credentials from `tests/e2e/fixtures/personas.ts` (passwords omitted from repository docs).

| Key | Full Name | Email | Role Code | Department Scope | Primary Lifecycle Responsibilities |
|---|---|---|---|---|---|
| `bootstrapAdmin` | Lifecycle Bootstrap Administrator | `lifecycle.admin.20261127@example.test` | `SUPERADMIN` / Admin | University-wide | Initial login via Email OTP, Campus/Dept/Category setup, inviting all 23 personas |
| `uniAdmin` | Dr. Kavita Rao | `uni.admin@eftu.edu.test` | `UNIVERSITY_ADMIN` | University-wide | Venue & Resource setup/approvals, Budget approval, Report sign-off, closed audit view |
| `hod` | Prof. Arvind Nair | `hod.cse@eftu.edu.test` | `HOD` | `CSE` | Multi-stage Step 2 Proposal approval, Publishing Event & opening/closing registration |
| `faculty` | Dr. Meera Kulkarni | `faculty.approver@eftu.edu.test` | `FACULTY_ADVISOR` | `CSE` | Multi-stage Step 1 Proposal approval (plus negative revision/permission checks) |
| `organizer` | Siddharth Verma | `organizer.lead@eftu.edu.test` | `ORGANIZER` | `CSE` | Draft/submit event & proposal, bookings, schedule, budget, expense req, teams, tasks, attendance, judging, certs, feedback, report, settlement review |
| `finance` | Nandini Iyer | `finance.officer@eftu.edu.test` | `FINANCE_OFFICER` | University-wide | Expense request approval, payment recording (`RECORDED -> SETTLED`), reconciliation, finalizing Settlement (`SETTLED`) |
| `teamLead` | Raghav Menon | `team.lead@eftu.edu.test` | `ORGANIZER` | `CSE` | Technical & Operations Team Lead managing assigned tasks and transitions |
| `volunteerA` | Aisha Khan | `volunteer.a@eftu.edu.test` | `VOLUNTEER` | `CSE` | Logistics & Operations tasks execution via `/my-tasks` |
| `volunteerB` | Devansh Joshi | `volunteer.b@eftu.edu.test` | `VOLUNTEER` | `CSE` | Stage/registration support task execution |
| `qrOperator` | Kiran Deshmukh | `qr.operator@eftu.edu.test` | `VOLUNTEER` | `CSE` | Designated `CHECK_IN_OPERATOR`: entry scans (`7`), session scans (`18`), scanner negative checks |
| `judgeA` | Dr. Sanjay Patel | `judge.a@eftu.edu.test` | `JUDGE` | Event-scoped | Rubric evaluation across all 3 competition submissions (`92, 84, 76`) |
| `judgeB` | Prof. Rohini Sen | `judge.b@eftu.edu.test` | `JUDGE` | Event-scoped | Rubric evaluation across all 3 competition submissions (`90, 82, 74`) |
| `student01`–`student12` | Synthetic Student 01–12 | `student.01@eftu.edu.test` – `student.12@eftu.edu.test` | `STUDENT` | `CSE` | Self-registration, capacity=8 & waitlist FIFO (`01..07` checked-in, `09` absent, `10` cancelled -> auto-promote, `01..03` project submissions, `01..05` feedback NPS `[10,9,8,6,5]`, certificates & negative RBAC checks) |
| `tenantBAdmin` (Stage P) | Tenant B Isolation Tester | `tenantb.admin@betatech.edu.test` | `UNIVERSITY_ADMIN` | Beta Tech University | Adversarial cross-tenant UI, API, file & Postgres RLS verification |
