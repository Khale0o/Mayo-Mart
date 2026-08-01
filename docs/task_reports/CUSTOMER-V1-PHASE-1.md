# Customer V1 Phase 1 report

## Outcome

Phase 1 defines the Mayo Market Customer V1 product for a 15th of May City launch. It is
documentation-only. No application, backend, database, Firebase, Runner, Admin, infrastructure,
or deployment implementation is included.

## Files inspected

- `README.md`
- `docs/product/mvp-scope.md`
- `docs/architecture/system-context.md`
- `docs/architecture/authentication.md`
- `docs/architecture/customer-profile-addresses.md`
- `docs/architecture/order-domain.md`
- `docs/architecture/pricing-and-quotes.md`
- `docs/architecture/payments.md`
- `docs/architecture/dispatch-and-assignment.md`
- `docs/adr/0006-order-state-machines.md`
- `docs/task_reports/PHASE-1D.md`
- `docs/task_reports/PHASE-2-ORDER-PRICING.md`
- `docs/task_reports/PHASE-3A-PAYMENTS-LEDGER.md`
- `docs/task_reports/PHASE-3B-DISPATCH.md`
- `docs/task_reports/PHASE-3C-DELIVERY-EXECUTION.md`
- `docs/task_reports/BACKEND-DEMO-VERIFICATION.md`
- Relevant enums and `CustomerProfile`, `Address`, `Order`, `OrderStop`, `StopItem`,
  `OrderQuote`, payment, dispatch, assignment, history, service-zone, and audit models in
  `services/api/prisma/schema.prisma`

## Existing system findings

### Verified existing functionality

- Active Customer/approved Runner customer self-service, Customer profile upsert, address
  ownership isolation, and PostGIS service-zone checks.
- Customer-owned one-to-three-stop custom-order drafts, contiguous stop sequence, saved-address
  snapshots, server quotes, 15-minute expiry, EGP Decimal arithmetic, and immutable history.
- Provider-neutral payment intents, idempotency, verified-event inbox, development-only FAKE
  simulation, refunds, and held-funds ledger controls. No real payment provider is integrated.
- Transactional outbox, Redis/BullMQ dispatch, fresh-presence candidate filtering, bounded offers,
  atomic assignment, manual-review fallback, and ownership-safe Runner/Admin reads.
- Runner execution `ASSIGNED → IN_PROGRESS → COMPLETED`, sequential stop
  `PENDING → ARRIVED → COMPLETED`, atomic assignment release, Runner availability recovery,
  and Customer final-progress read.
- A bounded real local smoke reached completed delivery. This verifies an MVP logistics path,
  not production readiness or a merchant marketplace.

### Existing functionality requiring modification

- Simple addresses need phase/neighborhood/street-market/building/plot/floor/apartment/landmark/
  instruction fields, default semantics, place-provider metadata, and four coverage states.
- Firebase token verification exists at the API boundary, but Customer client OTP/session UX and
  real Firebase production configuration are not complete.
- Existing orders are custom errands; they need immutable `orderType`, canonical compatibility,
  and separate marketplace states without rewriting history.
- Existing quote/pricing must incorporate catalog snapshots, merchant minimum, item/options,
  branch coverage, and marketplace fees.
- Existing dispatch begins after payment; marketplace dispatch must begin only when the merchant
  marks the order ready.
- Customer progress reads need merchant-aware lifecycle and eventually authorized Socket.IO
  status/location transport while PostgreSQL stays authoritative.
- Cancellation/refund behavior needs actor-specific marketplace states and COD handling.

### New Customer V1 functionality

- Merchant, branch, category, catalog section, product, option group/option, opening hours,
  branch availability/coverage, and governed merchant data.
- Address-scoped discovery and bounded indexed search across merchants/products/categories/local
  areas.
- One-branch cart, catalog revalidation, marketplace pricing/checkout, merchant confirmation,
  preparation, pickup/delivery states, COD staging, reorder, rating, and support cases.
- Merchant/Admin operational dependencies for catalog and fulfilment; these are specified but
  intentionally not implemented here.

### Deferred and external functionality

- Real online payment, live Runner GPS/map tracking, customer notifications, production support
  operations, COD collection/reconciliation/settlement, controlled pharmacy workflows,
  variable-weight/substitution reconciliation, and production merchant onboarding.
- Chat, loyalty, wallet, subscriptions, advanced recommendations, promotions, multi-merchant
  carts, multi-city service, and unrelated marketplace extensions.

## Product decisions

- Customer is the first product priority; Arabic RTL is primary.
- 15th of May City is the only launch city and server geometry is authoritative for coverage.
- Marketplace and custom errands are separate entry points, carts, pricing contexts, and state
  machines.
- One merchant branch is allowed per marketplace cart/order.
- Search/discovery expose only verified active records and are scoped to the selected address.
- Server owns catalog validation, final price, coverage, payment, timestamps, and lifecycle.
- Cash on delivery is a staging product choice but cannot be enabled for production until its
  operational/financial controls are defined and verified.
- Fake card payment remains development-only. Firebase Phone Authentication is the later OTP
  identity provider; NestJS/PostgreSQL remain trusted backend authority.
- Redis, BullMQ, and future Socket.IO are transport/operational tools; PostgreSQL remains durable
  truth.
- Status-level order tracking is in V1; live map location is deferred until real GPS and privacy
  controls pass device/runtime verification.

## Assumptions

- Product/operations will supply a reviewed phase and neighborhood taxonomy for 15th of May City.
- Merchant contracts and data verification will occur before production discovery.
- Fixed-unit/fixed-price products can form the first catalog while variable-weight and controlled
  pharmacy items remain unavailable.
- A branch can confirm, prepare, mark ready, reject, and exceptionally cancel through a later
  authenticated Merchant/Admin workflow.
- COD may be limited by branch, category, amount, Customer history, or area once owner policy is
  approved.
- Existing historical orders represent custom errands and can be backfilled as such.

## Open questions requiring owner decisions

1. What are the approved 15th of May City phase/neighborhood names, codes, spellings, and launch
   service-zone polygon?
2. Which merchants/branches are contracted for launch, who verifies their data, and how often are
   hours/catalog/availability reviewed?
3. Which product categories/items are legally and operationally allowed for pharmacies and
   supermarkets at launch?
4. What is the exact COD eligibility, maximum amount, collection actor, change policy, failed
   collection process, reconciliation owner, merchant payout, and fraud policy?
5. Which online payment provider and refund/settlement operating model will be approved later?
6. What customer self-cancellation cutoff and fees apply before/after merchant acceptance and
   Runner assignment?
7. What are merchant confirmation/preparation timeouts and the automatic outcome when they expire?
8. After `RUNNER_UNAVAILABLE`, should the customer wait, request a bounded retry, or receive
   automatic cancellation/refund—and after what timeout?
9. Which map/geocoding/routing provider, data terms, key restrictions, and budget are approved?
10. What support contact, operating hours, escalation categories, response expectations, and
    emergency wording are real and staffed?
11. Are rating comments editable, visible to merchants/Runners, or private to operations, and what
    moderation/retention policy applies?
12. Is live Runner tracking part of launch acceptance or a post-launch release, and what GPS
    sampling/freshness/retention policy is approved?

## Risks

- Unverified merchant/locality data can create misleading availability, pricing, or address
  claims.
- A marketplace state retrofit without `orderType` can corrupt existing custom-errand semantics
  or dispatch before merchant readiness.
- COD without collection and reconciliation controls creates fraud, Runner liability, and
  accounting gaps.
- Pharmacy/variable-weight catalog scope can introduce legal, substitution, and final-price risk.
- Poor Arabic search normalization or incomplete locality aliases can make valid local merchants
  undiscoverable.
- Live tracking without authorization/freshness/retention controls can expose sensitive location.
- Existing high-level Phase 0 documentation is stale relative to verified Phase 3C reports; Phase
  2 should rely on the specific architecture/task evidence and update broad summaries deliberately.

## Deferred work

All schema, migration, API, Firebase, Flutter, Runner, Merchant, Admin, Socket.IO, payment,
deployment, and UI implementation is deferred. No build/test suite was run because this phase
changes documentation only.

## Files created or changed

- `docs/product/CUSTOMER-V1.md`
- `docs/product/15-MAY-CITY-CONTEXT.md`
- `docs/product/CUSTOMER-FLOWS.md`
- `docs/product/ADDRESS-MODEL.md`
- `docs/product/MERCHANT-MODEL.md`
- `docs/product/ORDER-LIFECYCLE.md`
- `docs/task_reports/CUSTOMER-V1-PHASE-1.md`

## Validation completed

- Verified required branch and clean documentation-only starting scope.
- Cross-checked capability claims against schema, architecture documents, Phase reports, and the
  completed backend smoke report.
- Confirmed all 24 required Customer flows define entry, steps, backend dependency, loading,
  empty, error, offline, success, analytics, and acceptance criteria.
- Confirmed marketplace and custom-errand state matrices are separate and every non-terminal
  state has a valid exit; refund-dependent cancellation states cannot appear financially final.
- Confirmed every V1 feature identifies a backend or external dependency and deferred features
  are labeled rather than claimed as implemented.
- `git diff --check` passed, and Git scope contains only the seven required documentation files.

## Recommended Phase 2 starting point

Start with an owner decision workshop resolving launch locality data, verified merchant set,
COD policy, cancellation/timeouts, pharmacy/supermarket restrictions, support operations, and
live-tracking launch scope. Then produce a reviewed backend design for:

1. additive `orderType` and compatibility migration;
2. locality/address expansion;
3. merchant/branch/catalog and single-branch cart;
4. trusted marketplace price/place transaction and merchant state machine;
5. COD payment substate and reconciliation boundary;
6. security, ownership, idempotency, transition, and concurrency tests.

Do not begin UI implementation from this specification until those contracts and owner decisions
are approved.
