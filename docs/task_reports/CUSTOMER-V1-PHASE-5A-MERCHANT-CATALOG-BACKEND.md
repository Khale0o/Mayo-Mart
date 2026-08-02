# Customer V1 Phase 5A — Merchant and Catalog Backend

## Gate 5A.1 pre-edit audit

Status: `STATIC_PASS`

Audit performed on `feat/merchant-catalog-api` at base commit `c0a64a9` with predecessor
`83b45f4` present. The worktree was clean before this report was created. The existing
Authentication database tests (`test/auth.database-spec.ts`), Customer Address database tests
(`test/customer-addresses.database-spec.ts`), and custom-order tests remain present.

PostgreSQL 16/PostGIS 3.4 and Redis 7.4 started locally and reported healthy. The existing
development database had all eight migrations applied. Installed PostgreSQL extensions were
`plpgsql`, `postgis`, and `btree_gist`; `pg_trgm` was not installed.

### Files inspected before implementation

- `docs/product/CUSTOMER-V1.md`
- `docs/product/MERCHANT-MODEL.md`
- `docs/product/CUSTOMER-FLOWS.md`
- `docs/product/15-MAY-CITY-CONTEXT.md`
- `docs/product/ADDRESS-MODEL.md`
- `docs/task_reports/CUSTOMER-V1-PHASE-3A-ADDRESS-BACKEND.md`
- `docs/task_reports/CUSTOMER-V1-PHASE-3B-ADDRESS-UI.md`
- `docs/database/schema-foundation.md`
- `docs/database/migration-workflow.md`
- `services/api/prisma/schema.prisma` and all existing migration SQL
- API application/module, authentication guard, DTO validation, error, pagination, address,
  coverage, order, pricing, payment, database-test, and environment conventions
- root/API package scripts, Docker Compose infrastructure, and environment examples

### Existing-system findings

- **Merchant domain:** no Merchant, Branch, Category, Catalog, Product, Option, Cart, or
  merchant-confirmation table or module existed.
- **Money:** existing custom-order pricing/payment data uses PostgreSQL `DECIMAL` major units and
  three-character currencies. Phase 5A catalog authority must deliberately use integer minor
  units with `EGP`, without reinterpreting existing money or orders.
- **Pagination:** the existing Customer order list uses an opaque UUID cursor, `take: 21`, a
  fixed page size of 20, and returns `nextCursor`. Phase 5A will retain cursor pagination while
  adding validated bounded limits and deterministic compound ordering.
- **Coverage/locality:** Customer addresses are owner-scoped, soft-deleted, locality-linked, and
  carry a server-calculated `CoverageState`. Active city coverage is authoritative PostGIS
  `ServiceZone` geometry. Phase 5A can add branch-to-approved-zone associations and require the
  selected address to remain `AVAILABLE` inside the same active city coverage.
- **Media:** no image/storage abstraction exists. Phase 5A must therefore store only optional,
  approved, customer-safe media references; it must not expose storage paths or add unlicensed
  media.
- **Search:** no indexed merchant/catalog search exists and `pg_trgm` was not installed. The
  migration may add `pg_trgm` and normalized indexed search columns; raw search queries must not
  be logged.
- **Historical orders:** existing custom orders snapshot delivery address coordinates/text,
  ordered stops/items, quotes, payment records, and append-only status history. They have no
  marketplace catalog relationships or line-item snapshots. Phase 5A must remain additive and
  leave these structures untouched; immutable marketplace product/option snapshots remain a
  later ordering concern.
- **Customer API boundary:** routes use global `/v1`, `AuthenticationGuard`, `RolesGuard`,
  `@CustomerSelfService()`, strict DTO whitelisting, UUID parsing, explicit safe `select` objects,
  and Nest exceptions rather than leaking Prisma records.

### Gaps against `MERCHANT-MODEL.md`

All merchant/catalog capabilities were absent: operator categories and aliases; merchant
verification/classification and safe public profile; orderable branches and channel/state
authority; time-zone-aware weekly hours, exceptions, and closure evaluation; sections,
products, branch listings, versions, option groups/options and overrides; branch coverage;
address-aware discovery/search; safe authenticated read contracts; and isolated synthetic
development seed data. Cart, checkout, marketplace order snapshots, merchant operations, and
production data onboarding are intentionally outside Phase 5A.

## Implementation report

Status: `VERIFIED_AUTOMATED_PASS`

### Schema and migration

Migration: `20260802154733_customer_v1_phase5a_merchant_catalog`.

The migration is additive to Customer, address, custom-order, payment, dispatch, history, and
service-zone data. It adds `pg_trgm`, retains all pre-existing PostGIS indexes/defaults, and adds
a `MAYO_15` default for legacy single-city service-zone inserts. No marketplace relation was
added to existing orders.

Models added:

- `Category` with stable operator code, Arabic/English names, reviewed aliases, parent tree,
  active state, sort position, and approved media reference.
- `Merchant` and `MerchantDiscoveryCategory` with primary/additional taxonomy,
  `DEMO`/`RESEARCH_REFERENCE`/`VERIFIED`/`STALE_REVIEW_REQUIRED` classification,
  `ACTIVE`/`SUSPENDED`/`INACTIVE` state, verification time, and operator priority.
- `MerchantBranch` and `BranchServiceZone` with structured locality, generated WGS84 point,
  `Africa/Cairo`, delivery channels, minor-unit minimum, preparation range, temporary closure,
  catalog version, and approved service-zone coverage.
- `BranchOpeningInterval`, `BranchHoursException`, and `BranchExceptionInterval` for multiple
  weekly intervals, overnight intervals, closed/open date overrides, and verified schedules.
- `CatalogSection`, `Product`, and `BranchProductListing` with branch-owned ordering and active
  intervals, merchant-owned product identity, branch-owned exact integer `EGP` price,
  `AVAILABLE`/`SOLD_OUT`/`HIDDEN`/`INACTIVE` listing state, and version marker.
- `ProductOptionGroup`, `ProductOption`, and `BranchProductOptionOverride` with
  `SINGLE`/`MULTIPLE`, required/min/max constraints, availability, non-negative minor-unit
  deltas, deterministic order, and branch overrides.

Database checks/triggers enforce coordinate/time-zone/preparation/money invariants; listing
branch/merchant/section ownership; option-group active capacity; closed-day exception shape;
and branch-option override ownership. Historical order tables and their immutable snapshots are
unchanged.

### Availability and opening hours

Status: `VERIFIED_AUTOMATED_PASS`

Customer-visible `openNow` is computed from server time through IANA `Africa/Cairo` rules,
merchant visibility, branch availability, weekly intervals, previous-day overnight intervals,
date exceptions, and temporary closure. `BUSY`, unavailable, closed, and inactive records never
report open. `nextOpeningAt` is withheld for unverified schedules or indefinite state overrides;
temporary closure can expose the next schedule-backed opening after its trusted end.

Deterministic tests cover ordinary hours, multiple intervals, overnight carry, open and closed
date exceptions, temporary closure, busy/unavailable/closed/inactive states, winter/summer Cairo
offset behavior, and unverified schedules.

### Serviceability

Status: `VERIFIED_AUTOMATED_PASS`

An authenticated selected address is resolved by Customer ownership and soft-delete state. It
must carry `AVAILABLE` coverage. Branch coverage is an approved branch-to-service-zone
association; the server then requires that the address point be covered by that associated
active/available PostGIS zone in the same launch city. Clients cannot submit a coverage result.
Raw coordinates, geometry, and internal service-zone IDs are absent from merchant/catalog
responses. Outside, unavailable, deleted, and another Customer's addresses cannot make a branch
serviceable.

### Customer read APIs

Status: `VERIFIED_AUTOMATED_PASS`

Authenticated routes implemented under the existing global `/v1` prefix:

- `GET /v1/customer/categories`
- `GET /v1/customer/discovery?addressId=&cursor=&limit=`
- `GET /v1/customer/search?q=&addressId=&types=&cursor=&limit=`
- `GET /v1/customer/merchants/:merchantId?addressId=`
- `GET /v1/customer/branches/:branchId/catalog?addressId=&cursor=&limit=`
- `GET /v1/customer/products/:productId?branchId=`

All routes use the established Authentication/Customer role guards, strict whitelisted DTOs,
bounded limits, safe explicit Prisma selections, and UUID/cursor validation. Responses expose
safe IDs and display data, availability/serviceability, integer price values, and version
markers. They omit merchant internals, verification evidence, storage paths, geometry, and
other Customer data. Media values are returned only when they use the approved media-reference
namespace.

### Discovery and search

Status: `VERIFIED_AUTOMATED_PASS`

Discovery first resolves the owned address and PostGIS-backed eligible branch IDs. It then uses
deterministic operator priority, creation time, and ID order with cursor pagination. It reports
schedule-backed states and safely returns empty branch results where no eligible records exist;
it invents no popularity, rating, ETA, or availability signal.

Search normalizes only indexed comparison text: Arabic diacritics/tatweel, common Arabic letter
variants, Arabic/Eastern-Arabic digits, Latin case, punctuation, and whitespace. Original Arabic
display values remain unchanged. GIN `pg_trgm` indexes cover category, merchant, branch, and
product normalized columns. Results are address/serviceability scoped, classification/state
filtered, type-distinguished, capped per indexed source, merged deterministically, and paginated
with an opaque compound cursor. Query length is 2–80 normalized characters. HTTP request logging
serializes only the URL path, so raw search query text is not logged.

### Development seed

Status: `VERIFIED_AUTOMATED_PASS`

`db:seed:catalog:dev` is repeatable and idempotent. It refuses production and requires explicit
`APP_ENV=development`. The seed creates seven generic taxonomy categories; one clearly named
`DEMO` merchant; two synthetic branches (open and busy); synthetic locality/zone associations;
weekly hours and a closed-date exception; two sections; three customer-test products plus one
hidden listing; available/sold-out/hidden states; a required single-choice group with two
options; and one branch price override. Products are fixed-unit, fixed-price ordinary
non-medical examples. Prices are integer EGP minor units. It creates no real names, addresses,
logos, images, private contacts, or Customer addresses.

DEMO records remain excluded by default. Customer reads include them only when both
`APP_ENV=development` and `CATALOG_DEMO_DATA_ENABLED=true`; this flag is rejected outside
development and in production. DEMO branches are never marked orderable.

### Pharmacy, supermarket, security, and privacy review

Status: `STATIC_PASS`

The schema supports fixed-unit/fixed-price listings only. No weight adjustment, substitution,
receipt reconciliation, prescription, controlled-item, medical-advice, age-restriction, or
regulated workflow was added. The development catalog contains no medical product. Customer
inputs cannot set merchant verification/state, branch authority, price, catalog version,
availability, coverage, time, or opening result. Catalog money is non-negative integer minor
units fixed to `EGP`. Search text, tokens, precise addresses, and coordinates are not added to
logs. No Firestore, Cloud Functions, external search service, remote media, or secret was added.

### Automated validation and compatibility

Status: `VERIFIED_AUTOMATED_PASS`

- Prettier/Prisma formatting: pass.
- API ESLint: pass.
- strict application and test TypeScript checks: pass.
- Prisma format/generate/validate: pass with Prisma 7.9.1.
- Existing development database: all nine migrations applied; subsequent deploy reports no
  pending migration. The complete database integration/regression run passed **8 suites and
  119 tests** against its retained historical fixtures.
- Clean temporary database: all nine migrations applied from empty, including PostGIS and
  Phase 5A. With the established development pricing fixture installed, the complete database
  integration/regression run passed **8 suites and 119 tests**. The temporary database was
  removed afterward.
- API unit tests: 18 suites, **92 tests passed**. Phase 5A contributes 18 deterministic unit
  tests for normalization, visibility isolation, opening hours, exceptions, overnight behavior,
  and Cairo time-zone behavior.
- Database integration/regression tests: **8 suites and 119 tests passed on each database**.
  Phase 5A contributes 13 merchant/catalog API and constraint tests. Authentication, Customer
  Address, custom-order/pricing, payments/ledger, dispatch, Runner onboarding, delivery
  execution, and database foundation suites all pass without exclusions.
- Idempotent catalog seed: two consecutive runs passed.
- Production API build: pass.
- `git diff --check`: pass.

The legacy capture-ledger regression now retains the payment intent created by that test and
resolves its journal through the exact unique `(sourceType, sourceReference)` identifier. It no
longer depends on row order or historical fixtures, and production payment behavior is unchanged.
The clean-database gate also exposed a pre-existing adapter-wrapped PostgreSQL deadlock during
simultaneous dispatch-offer acceptance. Conflict recognition now maps the specific `40P01`
deadlock, like the already handled serialization conflicts, to the endpoint's established HTTP
409 result; the existing simultaneous-acceptance regression passes.

### Runtime and external status

- Local PostgreSQL/PostGIS and Redis health: `VERIFIED_AUTOMATED_PASS`.
- Real merchant contracting, catalog verification, approved production media, operational
  hours, prices, coverage associations, and production data onboarding:
  `EXTERNAL_CONFIGURATION_PENDING`.
- Manual authenticated API exploration with future verified production merchant data:
  `MANUAL_RUNTIME_PENDING`.

### Limitations and deferred work

Status: `STATIC_PASS`

This phase intentionally provides read-only trusted foundations. It does not provide operator or
merchant write APIs/UI, production merchant records, external media storage, ranking,
personalization, ratings, ETAs, or checkout-level coverage revalidation. Search uses bounded
PostgreSQL trigram-backed comparisons rather than an external engine. Section/listing pagination
is branch bounded; a future cart must revalidate all IDs, versions, availability, option
constraints, and prices and create immutable marketplace order snapshots.

Flutter Home/Search UI, cart, checkout, marketplace order creation/snapshots, merchant
acceptance/preparation, payments, dispatch, tracking, notifications, Runner changes, Admin UI,
ratings, support, and production deployment remain deferred and were not modified.

### Next-phase recommendation

Implement Customer Home/Search Flutter UI against these authenticated APIs using selected
address state, bounded cursors, explicit empty/error states, and no client-side price/opening/
coverage authority. After UI verification, design the single-branch cart and immutable
marketplace order snapshot boundary before checkout or merchant operations.
