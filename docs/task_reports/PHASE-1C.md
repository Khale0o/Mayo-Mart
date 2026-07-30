# Phase 1C: Customer profiles, addresses, and coverage

## Result and endpoints

Phase 1C adds authenticated customer profile and saved-address foundations:

- `GET /v1/customer/profile`
- `PUT /v1/customer/profile`
- `GET /v1/customer/addresses`
- `POST /v1/customer/addresses`
- `PATCH /v1/customer/addresses/:id`
- `DELETE /v1/customer/addresses/:id`

No Phase 1D or excluded product feature was added.

## Ownership and authorization

All endpoints use `AuthenticationGuard`, `CurrentUser`, `Roles('CUSTOMER')`, and `RolesGuard`.
PostgreSQL remains authoritative for role and status. Suspended and deleted users receive 401;
non-customer roles receive 403. Address queries are scoped through the authenticated user, and
another customer's address returns 404 for mutation and is absent from lists.

DTO whitelisting accepts only approved fields. Profile ownership, rating, role, status, phone,
authentication identity, address customer ID, and generated geometry cannot be supplied by the
client. Responses contain safe profile/address fields only.

## Spatial coverage strategy

`ServiceCoverageRepository` is the reviewed SQL boundary. Address creation and coordinate
updates use `ST_Covers` against at least one `ACTIVE` service-zone boundary in the same
transaction as the write. This includes boundary points. Outside points return a controlled 400. The matched zone is derived and is not duplicated on the address.

The existing generated `addresses.location` column remains database managed. No external map
or geocoding integration is used.

## Database changes

No migration was created. Existing `CustomerProfile`, `Address`, `ServiceZone`, unique profile
ownership, generated PostGIS point, and spatial index fully support this phase. A new migration
would have added no genuine schema value.

## Tests and validation

- Unit tests: DTO-adjacent normalization behavior and coverage decisions are included in the
  API unit suite.
- Real PostgreSQL/PostGIS tests cover profile absence/create/update/repeat/concurrency,
  protected fields, profile-before-address, active coverage, outside rejection, boundary
  inclusion, generated geometry, ownership-only listing, update, deletion, cross-customer
  hiding/404, coordinate validation, suspended/deleted users, and non-customer denial.
- Existing database and Phase 1B authentication suites run against the same disposable
  database.
- Prisma format/validate/generate, API format check, lint, typecheck, and production build pass.

Final counts: 13 unit tests and 48 real-database integration tests.

## Commands executed

```text
docker compose config --quiet
docker compose up -d
docker compose exec -T postgres createdb -U city_runner city_runner_phase1c_test
corepack pnpm --filter @city-runner/api db:migrate:deploy
corepack pnpm --filter @city-runner/api db:format
corepack pnpm --filter @city-runner/api db:validate
corepack pnpm --filter @city-runner/api db:generate
corepack pnpm --filter @city-runner/api test
corepack pnpm --filter @city-runner/api db:test
corepack pnpm exec prettier --check services/api
corepack pnpm --filter @city-runner/api lint
corepack pnpm --filter @city-runner/api typecheck
corepack pnpm --filter @city-runner/api build
```

Database commands used an isolated `DATABASE_URL` for `city_runner_phase1c_test`.

## Issues and fixes

No schema defect was found. The implementation preserves the database-generated geometry and
places spatial SQL in a dedicated repository rather than leaking it into controllers or
pretending Prisma manages unsupported PostGIS fields.

## Remaining deliberate limitations

There is no service-zone management API, default address, delivery instruction, pagination,
geocoding, maps SDK, profile image, runner onboarding, order, pricing, dispatch, payment,
WebSocket, Flutter authentication UI, or admin UI. Phase 1D was not started.

## Cleanup

Test users, profiles, addresses, and zone fixtures are removed by independent test cleanup. The
disposable database is dropped after validation, Compose is stopped without deleting normal
named volumes, and ports 3000, 5432, and 6379 are checked.

## TypeScript configuration follow-up

Before approval, the shared NestJS configuration was migrated from the deprecated effective
`CommonJS`/`node10` resolution to the matching `Node16`/`Node16` pair. API, worker, and
contracts continue to emit CommonJS in their current package scopes. `isolatedModules` was
enabled to satisfy hybrid-module compilation and test transformation without weakening strict
checks. API Jest configs map generated relative `.js` runtime specifiers back to TypeScript
sources during tests, matching Prisma's Node16-compatible generated imports. Effective
API/worker/contracts configs contain no `node` or `node10` resolution; Next.js remains
correctly configured as `ESNext`/`Bundler`. TypeScript 6.0.3 reports no module-resolution
deprecation.
