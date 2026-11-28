# EventFlow V3 — Prompt 72 Implementation Plan
## University Venue Management, Availability Calendar, Conflict-Free Reservations & Institutional Booking Approvals

---

### 1. Architectural Strategy
- **Website-First Architecture**: Zero dependency on LLM providers or AI runtime. AI development is completely FROZEN.
- **Strict Concurrency Protection**:
  1. Application-level canonical per-venue row locking (`SELECT id FROM venues WHERE id = $1 FOR UPDATE`).
  2. Database-level PostgreSQL GiST exclusion constraint (`no_overlapping_confirmed_venue_bookings` via `tsrange` on `[startTime, endTime)`).
  3. Approval-time availability revalidation in `ApprovalWorkflowService.recordDecision`.
- **Soft Modern Workspace Design**: Expanded semantic palette with Aqua Blue (`#238A91`) for venues, Mint Green (`#1B6E4A`) for confirmed slots, Golden Yellow (`#9A680C`) for pending approvals, and Sunset Coral (`#E05828`) for conflicts.
- **Tenant Isolation**: Row-Level Security (RLS) enforcement using `app.current_university_id()` with zero foreign tenant leakage.

---

### 2. Implementation Milestones

#### Phase 1: Shared Contracts & DTOs
- `packages/shared/src/types/venue.types.ts`:
  - Enums: `VenueTypeEnum`, `BookingStatusEnum`.
  - DTOs: `VenueListItemDto`, `VenueDetailDto`, `VenueBookingDto`, `VenueBookingDetailDto`, `VenueAvailabilityResult`, `VenueAlternativeDto`, `VenueStatsDto`.
  - Zod Schemas: `CreateVenueInputSchema`, `UpdateVenueInputSchema`, `RequestVenueBookingInputSchema`, `CancelVenueBookingInputSchema`, `VenueAvailabilityQuerySchema`.
- Re-export in `packages/shared/src/index.ts`. Build shared package.

#### Phase 2: PostgreSQL Concurrency & Migration
- Migration `0017_venue_booking_concurrency_exclusion` deployed:
  - `CREATE EXTENSION IF NOT EXISTS btree_gist;`
  - GiST exclusion constraint on `(university_id, venue_id, tsrange(start_time, end_time, '[)')) WHERE (status = 'CONFIRMED')`.

#### Phase 3: Backend Logistics Module & Governance Integration
- `apps/api/src/modules/07-logistics/venue.service.ts`:
  - `VenueService`: `listVenues`, `getVenue`, `createVenue`, `updateVenue`, `archiveVenue`, `checkVenueAvailability`, `findAlternativeVenues`, `listVenueBookings`, `getVenueBooking`, `requestVenueBooking`, `cancelVenueBooking`, `confirmBookingInTx`.
- `apps/api/src/modules/07-logistics/venue.routes.ts`:
  - Mount REST endpoints for venues, search-availability, alternatives, calendar, bookings, and cancellation.
- Wire into `apps/api/src/modules/04-governance/governance.service.ts`:
  - Support `ApprovalSubjectType.VENUE_BOOKING` in `initializeWorkflow`.
  - Wire approval-time revalidation and confirmation in `recordDecision`.
- Mount router in `apps/api/src/server.ts`.

#### Phase 4: Frontend Client & Components
- `apps/web/src/lib/venues/client.ts`: Typed API client.
- `apps/web/src/components/venues/`:
  - `VenueCard.tsx`, `VenueStats.tsx`, `VenueFilters.tsx`, `VenueAvailabilityCalendar.tsx`.
  - `VenueBookingFormModal.tsx`, `BookingStatusBadge.tsx`, `BookingTable.tsx`, `BookingCancellationDialog.tsx`, `AlternativeVenuesModal.tsx`.
- Update `AppSidebar.tsx` with `Venues` and `My Bookings` navigation items.

#### Phase 5: Frontend Pages
- `/venues`: Discovery workspace with KPI metrics, filters, and card/table toggle.
- `/venues/[venueId]`: Details page with facilities, bookability, and booking trigger.
- `/venues/calendar`: Interactive campus availability calendar.
- `/venues/bookings`: My Bookings workspace.
- `/venues/bookings/[bookingId]`: Booking details with live governance timeline and cancellation.
- `/venues/new` and `/venues/[venueId]/edit`: Authorized administration workspace.

#### Phase 6: Automated Testing & Verification
- Backend unit and integration tests (`apps/api/test/modules/venue.routes.test.ts`).
- Real PostgreSQL concurrency tests (`apps/api/test/modules/venue.concurrency.test.ts`).
- Frontend unit tests (`apps/web/test/venues/venues-pages.test.tsx`).
- Monorepo recursive typecheck and regression tests.
- Live browser acceptance testing via `browser` subagent across 1440px, 1024px, and 390px.
