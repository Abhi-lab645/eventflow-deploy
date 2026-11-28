# Showcase and management entry correction

**Goal:** Keep the public site focused on events; move institutional role selection to a dedicated access route and send students who choose an event directly to its registration form after authentication.

**Architecture:** The public event detail page sends every Join action through `/join-event?eventId=...`. The handoff route redirects unauthenticated users to student signin with a safe return path, or calls the existing participant-access API and opens `/events/:eventId/register`. The management access route renders the existing role chooser with institutional roles only.

**Constraints:** No AI source changes, no database changes, no new dependency, no change to server role-grant rules. Use EventFlow light semantic tokens. Preserve existing unrelated working-tree edits.

- [x] Inspect homepage, public navigation, auth return handling, event CTA, and registration flow.
- [x] Add failing UI tests for page separation and event join handoff.
- [x] Move role cards to `/management/access`; keep a portal link from public navigation.
- [x] Add the event join handoff with loading, error recovery, and safe signin return.
- [x] Run web typecheck and tests; inspect 390px, 1024px, and 1440px browser layouts and a student event journey.
