# Customer V1 Phase 3A — Address Backend Foundation

Status: `VERIFIED_AUTOMATED_PASS`

## Audit and inspected files

The Phase 1/2 product and task reports, 15th of May City context, address model, Customer flows,
existing profile/address architecture, Prisma schema and migrations, address controllers/DTOs/
services/tests, service-coverage repository/service/tests, order saved-address snapshot logic,
application module, environment, and database test conventions were inspected before editing.

The verified starting point already provided authenticated Customer/RUNNER self-service,
ownership-scoped address list/create/update/delete, generated PostGIS `Point(4326)` values,
active-zone `ST_Covers`, safe 404 isolation, and immutable order delivery snapshots. It lacked
structured localities, default/soft-delete behavior, coverage states, address detail/default/
coverage-check routes, and locality read routes.

## Schema and migration

Migration: `20260801213000_customer_v1_phase3a_addresses`.

- Adds stable `City → Phase → Neighborhood` models with Arabic display names, active state,
  aliases, and `VERIFIED`/`LEGACY`/`DEMO`/`TEST` classification.
- Inserts only the approved canonical `MAYO_15` city (`مدينة 15 مايو`). It inserts no claimed
  production phase, neighborhood, or polygon data.
- Adds nullable structured fields to `Address`, preserving every legacy row and the generated
  SRID 4326 point. New writes use canonical labels, server snapshots, provider metadata,
  server-composed formatting, coverage state, validation time, soft deletion, and idempotency.
- Backfills one deterministic earliest-created default per existing Customer. A partial unique
  index permits at most one active default; profile-row locking serializes create, switch, and
  delete operations. Deleting the default chooses the newest remaining address, then stable ID.
- Adds city, state, priority, and classification to service zones. Existing zones become
  `MAYO_15` `LEGACY` `AVAILABLE` zones without changing their geometry.
- Existing development database migration: `VERIFIED_AUTOMATED_PASS`. Clean temporary database:
  all eight migrations, PostGIS 3.4, and the partial-default index verified; temporary database
  removed.

Legacy addresses intentionally retain nullable locality fields and remain readable. Editing a
legacy row requires supplying the complete trusted structured hierarchy. Saved-address changes
and soft deletion do not rewrite `Order.delivery*` snapshots.

## Locality, address, and coverage behavior

New/extended Customer contracts:

- `GET /v1/customer/addresses` — reused and extended
- `POST /v1/customer/addresses` — reused; requires `Idempotency-Key`
- `GET /v1/customer/addresses/:addressId`
- `PATCH /v1/customer/addresses/:addressId` — reused and extended
- `DELETE /v1/customer/addresses/:addressId` — reused with soft deletion
- `POST /v1/customer/addresses/:addressId/default`
- `POST /v1/customer/addresses/coverage-check` — never persists an address
- `GET /v1/locations/phases`
- `GET /v1/locations/phases/:phaseCode/neighborhoods`

New addresses accept only canonical `HOME`, `WORK`, `FAMILY`, or `OTHER`; `OTHER` requires a
bounded custom label. Text is whitespace-normalized and rejects markup/control characters.
Coordinates are finite WGS84 values with at most six decimal places; null island is rejected.
The server validates active locality parentage, composes `formattedAddress`, derives ownership,
and never returns customer IDs, zone IDs, geometry, raw provider data, or audit internals.

Coverage uses boundary-inclusive `ST_Covers`. Overlaps sort by zone priority descending, then
`TEMPORARILY_UNAVAILABLE → AVAILABLE → COMING_SOON`, then stable code/ID. No covering zone returns
`OUTSIDE_SERVICE_AREA`. Existing order/dispatch checks still require `AVAILABLE`.

## Security and privacy

- Customer ownership derives only from the authenticated internal profile; cross-Customer read,
  update, delete, and default operations return safe 404 responses.
- Client-supplied ownership, default authority, coverage state, geometry, timestamps, and raw
  provider fields are rejected by the global whitelist.
- Precise address fields and coordinates are not logged by the existing request logger.
- Admin/Runner privileges were not expanded. Existing approved Runner Customer self-service is
  unchanged.
- No rate-limiter package exists in the repository. Coverage check is authenticated, validates
  one bounded point/locality request, performs one deterministic indexed spatial lookup, and
  does not persist data; distributed rate limiting remains a deployment/API-hardening gate.

## Development and test data

`db:seed:addresses:dev` refuses production and requires `APP_ENV=development`. It creates only
clearly named `DEMO_PHASE`, `DEMO_NEIGHBORHOOD`, and synthetic `DEMO_AVAILABLE_ZONE` geometry.
The guarded seed was executed, classifications verified, and its three records removed. Tests
use random `TEST` codes and synthetic polygons and clean them after each case.

## Validation

- Prisma format/generate/validate: `STATIC_PASS`.
- Existing development database and isolated clean-database migration deploy:
  `VERIFIED_AUTOMATED_PASS`.
- Focused DTO/coverage unit tests: 8/8, `VERIFIED_AUTOMATED_PASS`.
- Full API unit tests: 74/74, `VERIFIED_AUTOMATED_PASS`.
- Focused Customer address database tests: 37/37; existing authentication database tests:
  20/20; combined: 57/57, `VERIFIED_AUTOMATED_PASS`.
- API formatter, lint, strict typecheck, production build, and `git diff --check`:
  `STATIC_PASS`.

## Limitations and deferred work

- Real reviewed phase/neighborhood datasets and production service-zone boundaries are
  `EXTERNAL_CONFIGURATION_PENDING`.
- Flutter address UI, device pin capture, geolocation permission handling, provider search,
  reverse geocoding, maps, and real-device runtime are `MANUAL_RUNTIME_PENDING` and deferred.
- Merchant/branch coverage, catalog, cart, checkout, new order/payment/dispatch behavior,
  tracking, notifications, Runner, and Admin implementation were not changed.
- Retention periods, privacy/export procedures, production rate limiting, and provider terms
  require owner/operations approval before production acceptance.
