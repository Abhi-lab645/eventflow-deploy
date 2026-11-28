# Database cleanup decision — 2026-11-27

Decision: preserve the populated original `eventflow` database and use a separate clean database for the lifecycle run. No deletion or reset was performed.

`packages/db/prisma/seed.ts` currently combines essential permission and per-university role definitions with two named sample universities, campuses, departments, venues, resources, categories, academic calendars, and nine demo users with shared credentials. Separate `scripts/seed-prompt{74,75,76,77,84,85}-demo.ts` add events and related registrations, tickets, attendance, teams, certificates, feedback, reports, or settlement records. `db:seed` invokes the combined seed explicitly; package startup scripts do not directly invoke it. This source provenance is sufficient to classify those scripts as demo-generating, but not to delete all matching records in a database containing thousands of universities and events.

No backup of the original database was required for this step because no original data was deleted or changed. Before any later original-database cleanup, identify exact seeded rows and descendants, verify the target and local backup, and record a dry-run count. Preserve rows of uncertain origin.

The isolated database is schema-only after migrations. It has no operational rows and no synthetic primary event yet. The next requirement is a secure, reproducible foundation/bootstrap path that does not invoke the combined demo seed.
