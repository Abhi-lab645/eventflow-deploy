# 03 — Isolated Synthetic Institutions & Test Identities

> Credentials, password hashes, session tokens, and raw invitation tokens are excluded from documentation and stored exclusively in isolated test configuration during execution.

## Synthetic Institutions (`eventflow_after_verify_20261127`)

| Institution | Slug | Code | Organizational Seed | Status |
|---|---|---|---|---|
| **Northbridge University (Institution A)** | `qa-northbridge-university` | `QANB` | Campus `NB_MAIN`, Department `Computer Science (CSE)`, Club `Robotics Society`, Public Event `northbridge-autumn-symposium` | `ACTIVE` |
| **Westfield Institute of Technology (Institution B)** | `qa-westfield-institute` | `QAWI` | Campus `WF_MAIN`, Department `Engineering (ENG)`, Club `Innovation Guild`, Public Event `westfield-engineering-expo` | `ACTIVE` |
| **Horizon University (Institution C)** | `qa-horizon-university` | `QAHU` | *Unprovisioned prior to Scenario S06* — submitted live during onboarding tests | Created dynamically during S06/S08/S09 tests |

## Test Personas

| Persona | Synthetic Identifier | Initial Membership / State |
|---|---|---|
| Anonymous visitor | *(unauthenticated browser context)* | No account, no cookies |
| Institution A Administrator | `qa-admin-a@northbridge-qa.test` | `ACTIVE` `UNIVERSITY_ADMIN` at Institution A |
| Institution A Faculty Coordinator | `qa-faculty-a@northbridge-qa.test` | `ACTIVE` `HOD` (scoped to `CSE`) at Institution A |
| Institution A Event Organizer | `qa-organizer-a@northbridge-qa.test` | `ACTIVE` `ORGANIZER` at Institution A |
| Institution A Student | `qa-student-a@northbridge-qa.test` | `ACTIVE` `STUDENT` at Institution A |
| Institution B Administrator | `qa-admin-b@westfield-qa.test` | `ACTIVE` `UNIVERSITY_ADMIN` at Institution B |
| Institution B Faculty Coordinator | `qa-faculty-b@westfield-qa.test` | `ACTIVE` `HOD` (scoped to `ENG`) at Institution B |
| Institution B Event Organizer | `qa-organizer-b@westfield-qa.test` | `ACTIVE` `ORGANIZER` at Institution B |
| Institution B Student | `qa-student-b@westfield-qa.test` | `ACTIVE` `STUDENT` at Institution B |
| Multi-Institution User | `qa-multi@qa-personas.test` | `ACTIVE` `HOD` at Institution A + `ACTIVE` `ORGANIZER` at Institution B |
| Public Participant | `qa-participant@qa-personas.test` | Verified account, zero institutional memberships |
| Invited User | `qa-invited@northbridge-qa.test` | No membership; holds valid, expired, and revoked invitations for Institution A |
| Wrong Invitation Recipient | `qa-wrong-recipient@northbridge-qa.test` | Verified account with zero memberships (attempts token issued to another email) |
| Pending Membership User | `qa-pending-req@northbridge-qa.test` | No membership; holds `PENDING` `FACULTY_ADVISOR` request at Institution A |
| Pending Institution Applicant | `qa-pending-app@horizon-qa.test` | Holds `SUBMITTED` application for `qa-pending-academy` |
| Suspended User (Single) | `qa-suspended-only@northbridge-qa.test` | `SUSPENDED` `ORGANIZER` membership at Institution A only |
| Suspended User (Multi-Tenant) | `qa-suspended-multi@northbridge-qa.test` | `SUSPENDED` `ORGANIZER` at Institution A + `ACTIVE` `STUDENT` at Institution B |
| Platform Administrator | `qa-platform-admin@eventflow.dev` | `isSuperadmin: true` platform reviewer |
| Dynamic Representatives (`S06`, `S08`, `S15`, `S17`, `S19`) | Registered dynamically via `/management/register` | Fresh browser sessions without memberships |
