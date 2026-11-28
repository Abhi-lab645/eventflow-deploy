# EventFlow independent browser audit baseline

- Audit date: 2026-11-26 Asia/Kolkata.
- Git revision: `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on `main`.
- Existing working tree had user changes in the login page, AuthBrandPanel, login test, and unrelated handbook scripts. This audit does not modify those files.
- Frontend `http://localhost:3000/login`: HTTP 200 and browser-rendered. API `http://localhost:4000/health`: HTTP 200. API `/health/ready`: HTTP 200. These establish current local availability only.
- Workspace: pnpm 11.2.2; package manifests declare Next ^15.1.7, React ^19.0.0, Express ^4.21.2, Prisma package declared ^6.4.1. Resolved lockfile versions need separate review.
- Quick Demo Persona Switcher showed seven roles: University Administrator, CSE Organizer, HOD Approver, Student Participant, Event Volunteer, Competition Judge, Finance Officer.
- Demo switcher source is `apps/web/src/components/auth/DemoPersonaSwitcher.tsx:40-117`; it submits seeded credentials through normal login. The running database contains many prior test records. Audit will avoid mutations unless fixture isolation is established.
- Browser observations use the Codex in-app browser accessibility tree and screenshots. Browser use is distinct from source review.
