# Phase 3B: Dispatch

## Outcome

Phase 3B adds the transactional outbox, ephemeral runner presence, bounded dispatch, runner
offers, atomic assignment, retry/manual-review fallback, and administrative retry/assignment.
Phase 3C execution was not started.

## Persistence and payment handoff

Migration `20260730180000_phase3b_dispatch_outbox` adds `OutboxEvent`, `DispatchRun`,
`DispatchOffer`, and `OrderAssignment` with lifecycle enums, checks, foreign keys, operational
indexes, and partial uniqueness for active runs/assignments and accepted offers.

Verified payment capture writes one `ORDER_PAYMENT_CONFIRMED` outbox row in the same transaction
as `PAID`, `PAYMENT_CONFIRMED`, history, and capture ledger. Its payload contains only the order
ID. Historical paid orders require an explicit reviewed reconciliation command; the clean
development database contained none.

## Presence and candidate selection

Approved runners use:

- `GET /v1/runner/availability`
- `POST /v1/runner/availability/online`
- `POST /v1/runner/availability/heartbeat`
- `POST /v1/runner/availability/offline`

Going online requires an active vehicle and a location covered by an active PostGIS zone. Redis
stores expiring coordinates/timestamps/zone/accuracy/generation; PostgreSQL stores availability
and zone. Heartbeats use atomic timestamp ordering. Stale presence is ineligible and
reconciliation changes stale `ONLINE` profiles to `OFFLINE`. Active assignments prevent
offline escape.

Candidates require active/approved/online/fresh/vehicle/unassigned state and compatible active
coverage. They are ranked by `DISPATCH_POSTGIS_ESTIMATE` from fresh presence to the first stop.
Radius and round behavior are configuration-driven; no customer distance input is used.

## Dispatch, offers, and assignment

Runner APIs:

- `GET /v1/runner/offers`
- `GET /v1/runner/offers/:offerId`
- `POST /v1/runner/offers/:offerId/accept`
- `POST /v1/runner/offers/:offerId/reject`
- `GET /v1/runner/active-order`

Administrative APIs for DISPATCHER, ADMIN, and SUPER_ADMIN:

- `GET /v1/admin/dispatch/orders`
- `GET /v1/admin/dispatch/orders/:orderId`
- `POST /v1/admin/dispatch/orders/:orderId/retry`
- `POST /v1/admin/dispatch/orders/:orderId/assign`

The worker processes `PAYMENT_CONFIRMED -> SEARCHING_FOR_RUNNER`, creates bounded round offers,
expires offers, expands radius, and retries. Maximum-round exhaustion moves only the run to
`MANUAL_REVIEW`; the order remains paid and searching. Manual retry preserves old runs.

Automatic acceptance and manual assignment share a serializable boundary: one active
assignment is created, competing offers are cancelled, the run becomes assigned, the runner
becomes busy, and `SEARCHING_FOR_RUNNER -> ASSIGNED` plus history/audit is atomic.

## Queues, jobs, and resilience

Queues:

- `city-runner-outbox`
- `city-runner-dispatch`

Jobs:

- `outbox-publish`
- `dispatch-start`
- `dispatch-evaluate`
- `offer-expire`
- `presence-reconcile`

Outbox claims use `SKIP LOCKED`, stale-lock recovery, bounded backoff, and durable processed
rows. Queue jobs use deterministic IDs and bounded exponential retries. Duplicate outbox
delivery, queue delivery, dispatch start, evaluation, and expiration remain idempotent.
PostgreSQL assignment records remain authoritative during Redis failure. Failed jobs retain safe
codes/log context and require operational retry; no dashboard was added.

## Authorization and privacy

Runner operations require active RUNNER, approved profile, and `ApprovedRunnerGuard`. Offer
reads/actions are ownership-hidden with 404. CUSTOMER cannot use runner operations; RUNNER,
CUSTOMER, SUPPORT, and FINANCE cannot use dispatch administration. Runner offer responses
contain task summaries, stop counts, expiration, and preliminary distance only—no customer
phone, full address, payment, pricing, ledger, other-runner, or Redis data.

## Concurrency protections

Protection combines unique deduplication/job/source keys, partial assignment/run indexes,
conditional status updates, serializable assignment transactions with bounded conflict mapping,
atomic Redis heartbeat scripts, deterministic round/job identifiers, and idempotent worker
processors. Covered races include duplicate publication/start, stale recovery, simultaneous
acceptance, one runner/two orders, manual/automatic assignment, acceptance/expiration,
rejection/evaluation, offline/assignment, and retry after manual review.

## Validation

The consolidated gate completed successfully:

- Prisma format, validate, and generate passed.
- All six reviewed migrations applied to each of two fresh disposable databases.
- The normal `city_runner` database has all six migrations, PostGIS 3.4, the four Phase 3B
  tables, six Phase 3B enums, and the required deduplication/partial indexes.
- API unit suite: 19 tests passed across 7 suites.
- Complete PostgreSQL/PostGIS integration suite: 92 tests passed across 7 suites.
- Phase 3B API dispatch integration: 6 tests passed.
- Phase 3A payment/outbox regression integration: 14 tests passed.
- Real PostgreSQL/Redis/BullMQ worker integration: 1 end-to-end suite passed, including stale
  outbox recovery, deterministic publication, bounded no-candidate fallback, reconciliation,
  duplicate delivery, queue cleanup, and graceful shutdown.
- Worker unit suite: 2 tests passed; its separately gated real-infrastructure integration suite
  passed as described above.
- API and worker format checks, lint, strict typechecks, and production builds passed.

The tests cover outbox uniqueness and payment handoff, safe payloads, fresh/stale presence,
PostGIS boundary and candidate ordering, active-vehicle eligibility, ownership/privacy,
simultaneous offer acceptance, manual/automatic assignment races, assignment/offline
consistency, role authorization, deterministic jobs, duplicate execution, stale worker
recovery, manual-review fallback, and regression behavior through Phase 3A.

## Issues and fixes

- Repeat schedules alone did not guarantee an immediate cold-start poll; explicit startup
  outbox and reconciliation jobs were added.
- Worker integration configuration loaded before test overrides under a static import; the test
  now loads the worker module after bounded test configuration is established.
- PostgreSQL partial indexes and conditional updates are the consistency boundary instead of
  mutable runner/order assignment flags.
- The full API database run emitted a non-failing `pg` client overlapping-query deprecation
  warning from existing test/runtime infrastructure; no validation failed.

## Deliberate limitations

PostGIS distance is preliminary, not road routing. Offers are polled because notifications are
absent. Manual review does not refund automatically. There is no customer live tracking,
WebSocket, navigation, stop execution, assignment release/reassignment, cancellation after
assignment, earnings, revenue, settlement, Flutter/admin UI, or production deployment.

## Cleanup

All integration records, runner-presence keys, and BullMQ test jobs were removed. Both
disposable migration databases were dropped. The normal database remains clean and fully
migrated in the existing PostgreSQL named volume. Docker Compose was stopped without `-v`, so
the PostgreSQL and Redis named volumes were preserved. Temporary API/worker processes were
stopped, and ports 3000, 5432, and 6379 were verified free.
