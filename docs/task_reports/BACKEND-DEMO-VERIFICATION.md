# Backend demo verification

- Date: 2026-07-31
- Branch: `repair/ui-stabilization`
- Status: **PASS**

## Environment and infrastructure

The local run used `NODE_ENV=development`, development tools enabled, the DEV verifier, a
configured local signing secret (not recorded here), the FAKE payment provider and simulator,
and the explicit CORS allowlist for `localhost:8080`, `localhost:8081`, and `localhost:3001`.
The checked-in example continues to keep the simulator disabled by default.

Docker 29.6.2 and Docker Compose v5.3.1 started PostgreSQL/PostGIS 16/3.4 and Redis 7.4.
Both containers became healthy; PostgreSQL accepted connections, `PostGIS_Version()` returned
3.4, and Redis returned `PONG`. All six Prisma migrations are complete and `prisma migrate
status` reports the database up to date. Prisma's schema diff lists only the migration-managed
PostGIS generated columns and GiST indexes that its `Unsupported` fields cannot represent;
direct catalog checks confirmed all three generated columns and all four GiST indexes. No
unexpected drift was found.

`corepack pnpm --filter @city-runner/api dev:bootstrap` succeeded twice. The fixed CUSTOMER,
RUNNER, and ADMIN identities and the expected profiles, vehicle, two addresses, service zone,
and active pricing rule remained single fixtures.

## Runtime smoke

- API liveness and readiness returned HTTP 200; readiness confirmed PostgreSQL and Redis.
- Requests without `Origin` worked. Each configured browser origin received its exact
  `Access-Control-Allow-Origin`; an unknown origin received none. `OPTIONS /v1/dev/session`
  returned 204 with the configured methods and `Content-Type`, `Authorization`, and
  `Idempotency-Key` headers.
- CUSTOMER, RUNNER, and ADMIN development sessions returned short-lived tokens and `/auth/me`
  matched the fixed fixture identity. Focused safeguards also passed for disabled development
  controls and production.
- A new CUSTOMER order used a seeded address and one in-zone PURCHASE stop. Its quote used EGP
  and `POSTGIS_ESTIMATE`, with service subtotal 35.00, purchase reserve 50.00, and amount due
  85.00. Confirmation produced `AWAITING_PAYMENT/PENDING`.
- The FAKE success event produced `PAYMENT_CONFIRMED/PAID`. Duplicate delivery converged to one
  provider event and one capture journal. The journal contained an 85.00
  `PAYMENT_PROVIDER_CLEARING` debit and an 85.00 `CUSTOMER_FUNDS_HELD` credit.
- One `ORDER_PAYMENT_CONFIRMED` outbox event was published and marked `PROCESSED` with one
  attempt. The real worker created one dispatch run and one offer. The seeded approved runner,
  with active vehicle and fresh Redis heartbeat, accepted it; the order became `ASSIGNED`, the
  runner became `BUSY`, exactly one active assignment existed, and the runner could read the
  active order. Repeating acceptance did not create a second assignment.
- API and worker bounded processes shut down cleanly.

Verified flow:

`CUSTOMER → ORDER → QUOTE → PAYMENT → OUTBOX → DISPATCH → RUNNER ASSIGNMENT`

## Reproduced issues and fixes

- The payment database suite used deterministic identities, created a conflicting active EGP
  rule, and globally deleted ledger data during teardown. Cleanup is now limited to records
  created by that run, shared ledger accounts are retained, identities are unique, the existing
  development pricing fixture is reused, and protected triggers are restored in `finally`.
- The order/pricing suite's administrative rule collided with the retained EGP fixture. Its
  isolated overlap test now uses a separate test currency.
- The worker integration opened its direct PostgreSQL pool before the worker module loaded the
  root environment. It now loads the configured module first.

All ledger, quote/history, and audit integrity triggers were confirmed enabled after validation.
No production service behavior or schema changed.

## Focused validation

- API focused auth/CORS/pricing/payment unit tests:
  `6 suites / 21 tests` passed.
- API order/pricing PostgreSQL/PostGIS integration:
  `1 suite / 5 tests` passed.
- API payment/ledger integration:
  `1 suite / 14 tests` passed.
- API changed-file Prettier check, lint, strict typecheck, and production build passed.
- Worker real PostgreSQL/Redis/BullMQ integration:
  `1 suite / 1 test` passed.
- Worker source Prettier check, lint, strict typecheck, and production build passed.
- Dispatch source was not changed, so the broader dispatch database suite was not rerun; the
  real HTTP/worker smoke above covered the required dispatch path.

## Remaining Phase 3B limitations

Distance remains preliminary PostGIS distance rather than road routing; offers are polled;
manual review does not automatically refund. Live tracking, WebSockets, navigation, delivery
execution, reassignment/release, post-assignment cancellation, earnings, revenue, settlement,
production deployment, UI redesign, and Phase 3C remain out of scope.

Compose was stopped without `-v`; the PostgreSQL and Redis named volumes were preserved.
