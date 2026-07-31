# Phase 2: Order and Pricing Core

## Completed milestones

All Phase 2A–2C backend milestones are complete: relational order foundation, customer draft
APIs, versioned pricing administration, preliminary PostGIS route metrics, decimal pricing,
and quote lifecycle. No Phase 3 feature or UI was started.

## Schema and migration

`20260730140000_order_pricing_core` creates `orders`, `order_stops`, `stop_items`,
`pricing_rules`, `order_quotes`, and `order_status_history`. It adds generated SRID 4326
delivery/stop points, GiST indexes, financial/coordinate/range checks, unique sequence and
pricing-version constraints, active-period exclusion protection, and append-only quote/history
triggers. The reviewed chain applied successfully to two fresh disposable databases.

## Endpoints

Customer self-service:

- `POST/GET /v1/customer/orders`
- `GET/PATCH /v1/customer/orders/:orderId`
- `POST /v1/customer/orders/:orderId/cancel`
- `POST/GET /v1/customer/orders/:orderId/quote`
- `POST /v1/customer/orders/:orderId/quote/confirm`

Pricing administration:

- `GET/POST /v1/admin/pricing-rules`
- `GET/PATCH /v1/admin/pricing-rules/:id`
- `POST /v1/admin/pricing-rules/:id/activate`
- `POST /v1/admin/pricing-rules/:id/deactivate`

## Behavior and security

Only active customers and approved runners receive ownership-scoped order self-service.
Administrators manage pricing but do not gain customer access. Saved addresses are copied into
immutable snapshots. All destination and stop points are checked with active-zone `ST_Covers`.
The centralized state matrix uses atomic history writes and controlled 409 conflicts.

Rules are effective-dated and cannot be edited while active or archived. Activation and
deactivation append audit events atomically. Quotes snapshot the version and components, expire
after 15 minutes, and confirm to `AWAITING_PAYMENT` while payment becomes `PENDING`.
`NOT_REQUIRED` remains the pre-payment value for DRAFT and QUOTED orders. Confirmation never
creates a paid state. Focused real-PostgreSQL regression coverage verifies the transition,
protected DTO field rejection, and concurrent single-history behavior.

Pricing uses decimal half-up two-place EGP rounding. The formula and route limitation are
documented in `pricing-and-quotes.md`. `POSTGIS_ESTIMATE` is multiplied straight-line geography
distance, not road routing.

## Validation

- Prisma format, validation, and generation: passed.
- Migration deployment to `city_runner_phase2_a` and `city_runner_phase2_b`: passed.
- API unit suite: 14 tests passed.
- Complete real-PostgreSQL/PostGIS suite: 72 tests passed across 5 suites.
- API Prettier check, ESLint, strict typecheck, and production build: passed.

Coverage includes customer/runner/admin authorization, stop limits and protected DTO fields,
snapshot persistence, ownership hiding, transactional draft replacement, coverage rejection,
cancellation conflicts/history, pricing overlap and audit, server-owned metrics, decimal quote
components, immutable quotes/history, confirmation/repeat conflict, expiration, and filtering.

## Issues and deliberate limitations

The former P3005 local baseline issue was resolved during Phase 3A after every application table
was verified to contain zero rows. Only the normal database was recreated inside the preserved
named volume and the complete reviewed migration chain was applied. New feature modules
initially omitted their explicit `AuthModule` import; strict Nest integration startup exposed
the module-scoping error, the imports were added, and the complete suite passed. No unresolved
architecture blocker remains.

There is no road routing, duration, waiting execution, payment transaction/provider, dispatch,
assignment, runner presence, tracking, notification, settlement, tax, promotion, marketplace,
admin UI, or mobile UI. No production/demo pricing data is seeded.

## Cleanup

Disposable databases `city_runner_phase2_a`, `city_runner_phase2_b`,
`city_runner_phase2_dev`, and the final lifecycle recheck database
`city_runner_phase2_final` were dropped after validation. Compose containers and its network
were stopped and removed; ports 3000, 5432, and 6379 were confirmed free. Named volumes
`city-runner_postgres_data` and `city-runner_redis_data` remain preserved.
