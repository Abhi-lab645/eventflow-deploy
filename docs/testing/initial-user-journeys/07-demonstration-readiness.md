# 07 — Demonstration Readiness & Recommended Flow Sequence

## Readiness Classification
**READY WITH DOCUMENTED LIMITATIONS**

### Basis of Classification
1. **100% Pass on All Executable Live Scenarios (`44 / 44`):** Anonymous product showcase (`/`), Management Portal entry (`/management`), intended role selection boundaries, account registration & email verification, directory duplicate detection, incomplete onboarding Save & Resume, pending/rejected application isolation, single/multi-role logins, invitation acceptance/rejection/wrong-recipient checks, membership requests/approval/decline/withdraw, cross-tenant workspace isolation, suspended membership lockouts, session refresh/logout/expiry, keyboard-only login (`S49`), and `390px`–`1920px` responsive layouts all work reliably end-to-end against PostgreSQL + RLS.
2. **All 11 Identified Initial-Journey Bugs Fixed & Retested:** No P0 or P1 authentication, onboarding, or tenant isolation defects remain open.
3. **Documented External Environment Boundaries (6 Blocked Scenarios):**
   - **Live Institution DNS Verification (`S06` step 14+, `S11`, `S12`):** `InstitutionApplicationService.review("VERIFY")` checks live public DNS TXT records (`_eventflow-verification.<domain>`). During live demonstration, demonstrate either a domain with real DNS TXT configured, demonstrate Rejection (`S10`) / Needs Information live, or pre-seed an approved `VERIFIED`/`PROVISIONED` demonstration institution rather than bypassing the security gate.
   - **Live Google OAuth (`S23`–`S25`):** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are unset in local `.env`; OAuth callback/state/CSRF/linking contracts pass in API integration tests.

---

## Essential Demonstration Sequence (`A`–`F`)

Use the isolated synthetic demonstration accounts in `eventflow_after_verify_20261127` (credentials kept strictly out of documentation):

- **Demo A — New Institution Entry & Submission:** Landing `/` -> `JOIN EVENTFLOW` -> `/management?intent=join` -> `Institution administrator` -> `Set up a new institution` -> Register & verify email -> search `"Northbridge"` (duplicate detection) -> fill institution -> `Save and exit` -> reload resume -> submit for Platform Admin inspection (`/platform-admin/verifications`).
- **Demo B — Existing Administrator Sign In:** `/` -> `Sign In` -> `Institution administrator` -> sign in as Northbridge Admin (`qa-admin-a@northbridge-qa.test`) -> direct landing in EventFlow Management (`/dashboard`).
- **Demo C — Faculty Coordinator Sign In / Join:** `/management` -> `Faculty member` -> existing coordinator (`qa-faculty-a@northbridge-qa.test`) lands directly in workspace; multi-tenant member (`qa-multi@qa-personas.test`) demonstrates workspace switching between Northbridge University (`HOD`) and Westfield Institute of Technology (`ORGANIZER`).
- **Demo D — Event Organizer Onboarding via Invitation:** Pre-issued valid invitation link (`/accept-invitation?token=...`) redeemed cleanly by `qa-invited@northbridge-qa.test`, provisioning `ORGANIZER` membership in PostgreSQL.
- **Demo E — Student Public Discovery:** `/` -> `Discover Events` -> `/discover` -> browse & open public event detail without institutional staff onboarding friction.
- **Demo F — Security & Authorization Enforcement:**
  1. Student (`qa-student-a@northbridge-qa.test`) selects `Institution administrator` on `/management?intent=signin` -> authenticates cleanly into `/management/select-workspace?mismatch=1&requestedRole=UNIVERSITY_ADMIN` explaining privilege separation and denying `/institution` & admin APIs.
  2. Northbridge Organizer visits `/app/qa-westfield-institute` -> blocked cleanly with `Workspace Access Required`.

