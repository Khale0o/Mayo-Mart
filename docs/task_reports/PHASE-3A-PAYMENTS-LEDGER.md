# Phase 3A: Payments and Ledger

## Outcome

Phase 3A implements the provider-neutral payment, refund, and immutable held-funds ledger
foundation. It does not integrate a real gateway and does not begin Phase 3B.

## Phase 2 correction and funding model

Quote confirmation now atomically changes `QUOTED/NOT_REQUIRED` to
`AWAITING_PAYMENT/PENDING` and creates one status-history row. DRAFT and QUOTED remain
`NOT_REQUIRED`; confirmation cannot create `PAID`.

The former quote `total` is preserved as the complete service-fee total and mapped to immutable
`serviceSubtotal`. Server-owned PURCHASE stop estimates produce
`estimatedPurchaseReserve`; a stop estimate takes precedence over item estimates to prevent
double counting. `amountDue = serviceSubtotal + estimatedPurchaseReserve`. Non-purchase
reserve is zero. EGP uses Decimal half-up two-place rounding.

## Development database baseline

Before any destructive action, the normal `city_runner` database schema, PostGIS extension,
all application tables, `_prisma_migrations`, and the reviewed migration chain were inspected.
Every existing application table contained exactly zero rows and `_prisma_migrations` was
absent; no meaningful business data existed. Only the normal database was dropped and recreated
inside the existing PostgreSQL named volume. The complete reviewed chain was applied normally;
neither `migrate resolve` nor `db push` was used. PostgreSQL and Redis named volumes were
preserved.

## Migration and persistence

Migration `20260730160000_phase3a_payments_ledger` adds quote funding fields and:

- `payment_intents`, `payment_attempts`, `payment_provider_events`, `refunds`;
- `ledger_accounts`, `ledger_journals`, `ledger_postings`;
- payment/refund/provider-event/ledger enums;
- ownership, idempotency, provider-reference, active/captured intent, account, and
  financial-source indexes;
- positive-money, currency, quote arithmetic, and ledger checks;
- immutable financial-identity and append-only ledger triggers; and
- deferred exact journal balance/currency enforcement.

## APIs and lifecycle

Customer self-service:

- `POST /v1/customer/orders/:orderId/payments`
- `GET /v1/customer/orders/:orderId/payment`
- `POST /v1/customer/orders/:orderId/payment/cancel`

Administrative:

- `POST /v1/admin/orders/:orderId/refunds`
- `GET /v1/admin/orders/:orderId/refunds`

The local-only fake simulator route is
`POST /v1/customer/orders/:orderId/payment/simulate`. It requires explicit non-production FAKE
configuration and remains authenticated and ownership-scoped.

Verified capture performs `AWAITING_PAYMENT -> PAYMENT_CONFIRMED`, sets payment status `PAID`,
appends history, processes the provider inbox event, and posts one capture journal atomically.
Failure, processing, and action-required states never mark an order paid or post a journal.
Unpaid cancellation leaves the order eligible for deliberate retry.

Successful refunds use `PAYMENT_CONFIRMED -> REFUND_PENDING ->
PARTIALLY_REFUNDED|REFUNDED`, with `PARTIALLY_REFUNDED -> REFUNDED` for completion. They update
intent and order payment status, append history/audit, and post one refund journal atomically.
Failed refunds post nothing. Pending and processing refunds reserve captured capacity.

## Accounting

Capture: debit `PAYMENT_PROVIDER_CLEARING`, credit `CUSTOMER_FUNDS_HELD`.

Refund: debit `CUSTOMER_FUNDS_HELD`, credit `PAYMENT_PROVIDER_CLEARING`.

No platform revenue, runner payable, commission, tax, settlement, or expense accounts or
postings exist.

## Authorization, security, and concurrency

Active CUSTOMER and approved RUNNER users can act only on their owned customer orders; another
owner receives 404 and administrators do not inherit customer access. Refund endpoints allow
FINANCE, ADMIN, and SUPER_ADMIN only. DTO whitelisting rejects financial/provider/order fields.
Responses expose normalized safe fields and no credentials, tokens, raw provider errors, stack
traces, or database constraint names.

Customer-scoped request fingerprints protect intent idempotency. Database partial uniqueness
allows only one active/captured intent per order. Provider/event/reference and journal-source
uniqueness prevent duplicate financial effects. Conditional state updates, serializable
transactions, bounded provider-event retries, processing-refund reservation, and immutable
database triggers protect payment/cancellation, duplicate-event, and refund races.

## Validation

- Prisma format, validate, and generate: passed.
- Complete five-migration reviewed chain on `city_runner_phase3_final_a` and
  `city_runner_phase3_final_b`: passed.
- Repaired normal database verification: five completed migrations, PostGIS 3.4, seven Phase 3
  tables, eight Phase 3 enums, and required indexes/triggers passed.
- Complete API unit suite: 19 tests passed across 7 suites.
- Complete real PostgreSQL/PostGIS integration suite: 86 tests passed across 6 suites.
- Focused final payment/refund/ledger suite: 14 tests passed.
- API scoped Prettier check, ESLint, strict application/test typecheck, and production build:
  passed.

Coverage includes quote payment semantics and protected fields; funding arithmetic and
immutability; customer/runner ownership; admin denial; finance/admin/super-admin refunds;
idempotent and conflicting intent creation; active-intent concurrency; failed, processing,
action-required, successful, and cancelled payments; duplicate and simultaneous payment
events; success/cancellation races; partial, full, processing, failed, over-limit,
duplicate-event, and simultaneous refunds; audit/history effects; balanced account directions;
append-only enforcement; and absence of revenue, runner-payable, and settlement accounts.

## Issues and fixes

- Phase 2 quote confirmation used `NOT_REQUIRED`; it was corrected to `PENDING`.
- The normal development database was unbaselined but empty; it was safely recreated and
  migrated without deleting named volumes.
- Focused integration startup needed a complete configuration stub for health dependencies;
  the test harness was corrected without weakening runtime validation.
- Active-intent uniqueness and conditional cancellation were added after race review.
- Prisma's PostgreSQL driver adapter reports serialization failures as
  `TransactionWriteConflict` as well as `P2034`; both map to a controlled 409.

## Deliberate limitations

The fake provider is deterministic test infrastructure, not a real payment. Real gateway
credentials, SDK adapter, signed public webhook transport, road routing, dispatch, assignment,
tracking, notifications, settlements, revenue recognition, runner earnings, admin UI, and
Flutter UI remain future work. The PostGIS route estimate remains preliminary.

## Cleanup

The normal clean migrated development database is preserved at zero application rows.
Disposable databases were dropped and Compose was stopped without removing PostgreSQL or Redis
named volumes. No temporary API/worker process remained; ports 3000, 5432, and 6379 were
confirmed free.
