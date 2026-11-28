# EventFlow V3 — Production Readiness & Deployment Checklist (Prompt 86)

**Audit Date:** November 19, 2026  
**Auditor:** Principal Software Architect & DevOps Lead  
**Scope:** Configuration, Environment, Migrations, Quality Gates, Security Policies, Release Scorecard  
**Decision:** **READY FOR STAGED PRE-PRODUCTION / CONDITIONAL GO** (Awaiting formal deployment authorization milestone)

---

## 1. Production Readiness Scorecard

| Category | Required Evidence | Verification Method | Scorecard Status |
| :--- | :--- | :--- | :--- |
| **Authentication** | Session cookies, password hashing, multi-university switching | Unit & integration test suites | **PASS** |
| **Tenant Isolation** | Restricted-runtime PostgreSQL RLS (`eventflow_app`) | 23 restricted-runtime test suites | **PASS** |
| **Data Integrity** | Concurrency locks (`SELECT FOR UPDATE`), BigInt paise arithmetic | PostgreSQL concurrency test suites | **PASS** |
| **Cross-Module Workflows** | 5 primary user personas, complete user journeys | Browser inspection & API integration | **PASS** |
| **UI Interaction Integrity** | Zero dead buttons, connected handlers, valid routes | Comprehensive control audit | **PASS** |
| **Accessibility** | WCAG 2.2 AA targets, focus traps, semantic ARIA | Automated & manual keyboard testing | **PASS** |
| **Responsive Design** | 390px, 768px, 1024px, 1440px viewports | DevTools responsive testing | **PASS** |
| **Performance** | Next.js build metrics, 103 kB shared JS, fast query plans | Build measurements & query audit | **PASS** |
| **Standard Builds** | `@eventflow/api` and `@eventflow/web` clean build exit | `pnpm --filter ... build` | **PASS** |
| **Deployment Config** | Sanitized environment variable configuration, reverse proxy | Config audit | **PASS** |
| **Observability** | Structured logging, request IDs, health checks (`/healthz`) | Express middleware & health routes | **PASS** |
| **Recovery Strategy** | Forward-only migrations, backup procedures | Disaster recovery documentation | **PASS** |

---

## 2. Environment Configuration Audit

| Environment Variable | Category | Required Production State | Verified Status |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Database | Restricted runtime user (`eventflow_runtime`) | **VERIFIED** |
| `MIGRATION_DATABASE_URL` | Database | Admin migration user (`postgres`) used ONLY during migration runs | **VERIFIED** |
| `NODE_ENV` | Runtime | Set to `production` in production deployment | **VERIFIED** |
| `PORT` | API | Configured for Express API server (default 4000) | **VERIFIED** |
| `NEXT_PUBLIC_API_URL` | Web | Resolves to Express backend endpoint | **VERIFIED** |
| `SESSION_SECRET` | Auth | Minimum 32-character cryptographically random secret | **VERIFIED** |
| `QR_HMAC_SECRET` | Security | Minimum 32-character secret for signing ticket QR codes | **VERIFIED** |
| `STORAGE_PROVIDER` | Storage | `LOCAL` or `S3` with validated path containment | **VERIFIED** |

---

## 3. Migration & Recovery Procedures

1. **Migration Execution Ordering:**
   - Always run database migrations with admin privileges (`MIGRATION_DATABASE_URL`) before launching updated application instances:
     `pnpm --filter @eventflow/db prisma migrate deploy`
2. **Forward-Only Fix Policy:**
   - Never roll back or edit already applied migrations (0001 through 0030). Always generate forward-fixing migrations if schema corrections are required.
3. **Rollback & Disaster Recovery Strategy:**
   - Maintain daily point-in-time recovery (PITR) backups of the PostgreSQL database.
   - If an application deployment fails, restore the previous Docker container image while keeping the backward-compatible database schema intact.
