# 13 — Hosted Cloud Test Results Status

## Status on 2026-11-28: **NOT DEPLOYED; LIVE ACCEPTANCE PENDING**

The user authorized a separate non-AI deployment repository, `Abhi-lab645/eventflow-deploy`, and created it after `gh repo create` returned `Resource not accessible by personal access token (createRepository)`. Neon has no authenticated CLI profile, and Render, hosted Google OAuth, and Resend credentials have not been supplied to the deployment environment. Three independent 256-bit local deployment secrets were generated in git-ignored `.env.cloud.local`; no cloud secret was printed or committed.

Local production-mode checks completed before cloud provisioning:
- API and web typechecks passed; web tests passed (70 files, 394 tests).
- The non-AI API bundle built from 132 input files. A local production-mode instance returned 200 for `/health`, `/health/ready`, `/api/v1/info`, and `/api/public/events`; unauthenticated `/api/auth/me` returned 401; AI conversation and confirmation routes returned 404 `AI_SUBSYSTEM_DISABLED`.
- The isolated Next.js production build generated 74 static pages. Browser inspection at 390px, 1024px, and 1440px confirmed the login page omits the demo persona prompt and switcher, with no horizontal overflow. The public landing and discovery pages loaded without browser console errors.
- The full API suite remains red. The default local database is missing 13 checked-in migrations; rerunning against a fresh, fully migrated and seeded local database still produced governance and resource route failures. A serial run also exposed shared fixture deletion between suites. This is a release gate, not a hosted test pass.

After GitHub, Neon, Render, Vercel, Google OAuth, and Resend are configured, run the live HTTPS scenarios and record actual results here before changing this status.
