# Entity State Transition Rules & BigInt Currency Rules

1. **Currency in Paise (`BigInt`):** All monetary fields (`estimatedBudgetPaise`, `allocatedPaise`, `amountPaise`, `pricePaise`) are stored as `BigInt` paise (Rs 1 = 100 paise). Serialize `BigInt` as string/number safely in JSON responses.
2. **Event State Machine:**
   - `DRAFT` -> `PROPOSED` (via `submit_proposal`)
   - `PROPOSED` -> `UNDER_REVIEW` (when `ApprovalRequest` opens)
   - `UNDER_REVIEW` -> `APPROVED` | `DRAFT` (on approval decision)
   - `APPROVED` -> `PUBLISHED` -> `REGISTRATION_OPEN` -> `REGISTRATION_CLOSED` -> `ONGOING` -> `COMPLETED`
   - Any state before `ONGOING` -> `CANCELLED` | `POSTPONED` (T3 confirmation required).
3. **Venue Vacant/Occupied:** Never store a static boolean for venue occupancy; derive availability from non-overlapping `CONFIRMED` `VenueBooking` rows (`startTime < requestedEnd && endTime > requestedStart`).