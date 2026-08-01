# Merchant and catalog model

## Scope and current-system boundary

Marketplace merchant/catalog support is new Customer V1 functionality. The verified backend
has no Merchant, Branch, Category, Catalog, Product, Option, Cart, or merchant-confirmation
model. Existing order, quote, payment, dispatch, and execution foundations may be adapted, but
they do not make the marketplace production-ready.

## Merchant

`Merchant` represents the commercial organization, not a delivery location.

Required fields:

- server-owned `id`, immutable legal/operator reference, Arabic display name, normalized search
  name, verification state, active state, primary category IDs, support/escalation configuration,
  `createdAt`, `updatedAt`, and `verifiedAt`;
- optional English name, approved description, approved logo/media references, tax/commercial
  references under restricted access, and customer-visible policy text.

Only `VERIFIED` and `ACTIVE` merchants can appear in production discovery. Private legal,
banking, contact, and review evidence must be separated from customer-readable data.

## Branch

`MerchantBranch` is the orderable fulfilment location and owns availability, hours, catalog,
preparation, minimum order, and delivery coverage.

Fields include `merchantId`, Arabic display name, structured local address, WGS84 coordinates,
service-zone/coverage configuration, `availabilityStatus`, opening-hours schedule, temporary
closure interval/reason code, minimum-order minor units, preparation-time range, order-channel
capabilities, verification timestamp, and audit timestamps.

A Customer cart references exactly one branch. Merchant-wide branding may be shared, but price,
availability, hours, and fulfilment are branch-specific unless explicitly inherited and
snapshotted.

## Category

Categories are operator-managed, stable-code records with Arabic name, optional English/search
aliases, icon/media key, sort position, active state, and optional parent. Initial top-level
product categories are:

- Restaurants — **مطاعم**
- Supermarkets — **سوبر ماركت**
- Pharmacies — **صيدليات**
- Bakeries — **مخابز**
- Desserts — **حلويات**
- Cafés — **كافيهات**
- Selected local shops — **محلات مختارة**

These labels do not assert that a specific merchant is contracted. A branch can have bounded
multiple discovery categories, but one primary category controls default placement.

## Menu or catalog section

`CatalogSection` belongs to one branch catalog and contains an Arabic name, optional description,
sort position, active interval/state, and bounded product references. Examples must be generic
(such as **الأكثر طلبًا** or **مشروبات**) unless actual merchant data is verified. Sections do
not duplicate product price authority.

## Product

`Product` belongs to a merchant and is offered through one or more explicitly configured branch
listings. Customer-readable fields include Arabic name, bounded description, category/section,
approved images, dietary/regulated-item notices where verified, base price in integer minor
units, currency `EGP`, availability, option groups, and updated/verified timestamps.

An order stores an immutable product snapshot: product/listing ID, Arabic name, quantity, base
unit price, selected options, option prices, line total, currency, and catalog version. Historical
orders never change when a catalog record is edited or removed.

## Product option group

`ProductOptionGroup` defines a customer choice such as size, extras, or preparation preference.
It contains Arabic name, selection type (`SINGLE` or `MULTIPLE`), `minimumSelections`,
`maximumSelections`, required flag, sort position, and active state.

Rules:

- `SINGLE` has maximum one selection.
- Required groups have a minimum of at least one.
- Maximum is bounded and cannot exceed the number of active options.
- Groups and options are revalidated by the server at pricing/placement.

## Product option

`ProductOption` belongs to one group and contains Arabic name, price delta in integer minor
units, availability, sort position, and optional branch-specific override. It cannot reduce a
line below zero. The client submits option IDs, never authoritative names or price deltas.

## Availability

Merchant and branch availability are explicit and separate from product availability:

- Merchant: `ACTIVE`, `INACTIVE`, `SUSPENDED`.
- Branch: `OPEN`, `CLOSED`, `BUSY`, `TEMPORARILY_UNAVAILABLE`, `INACTIVE`.
- Product/listing/option: `AVAILABLE`, `SOLD_OUT`, `HIDDEN`, `INACTIVE`.

“Open now” requires an active verified merchant, active branch, current hours, no temporary
closure, serviceable selected address, and an order channel accepting work. The customer sees a
safe Arabic reason and next opening time only when the schedule is verified.

## Opening hours

- Weekly intervals use the branch's explicit `Africa/Cairo` time zone and support multiple
  intervals per day and overnight spans.
- Date-specific exceptions override the weekly schedule.
- Server time decides availability; client clocks are presentation-only.
- DST/time-zone library behavior is tested. A plain offset is not stored as the time zone.
- Hours include `updatedAt` and `verifiedAt`; operations own corrections and temporary closure.

## Minimum order and preparation time

- `minimumOrderAmountMinor` applies to merchandise subtotal before delivery/service fees and is
  validated server-side.
- Preparation is a bounded range (`preparationMinMinutes`, `preparationMaxMinutes`) maintained by
  the branch; it is not a promised ETA.
- The range is hidden or labeled unavailable when data is stale. Road ETA and fake precision are
  not introduced.

## Delivery coverage

Branch coverage is server-owned and may be a reviewed polygon, allowed configured localities,
and/or a bounded maximum distance evaluated using an approved routing/distance provider. It is
intersected with the active Mayo Market city service zone. Customer input cannot choose or
override coverage. Discovery may show a branch only after a selected address is available; final
checkout always revalidates.

## Images

- Store only approved local/storage asset references plus dimensions, MIME type, checksum,
  accessible Arabic alt text, ownership/license evidence, moderation status, and sort order.
- Do not hotlink remote social images or use random stock imagery.
- Provide deliberate placeholders that preserve layout without pretending to be product photos.
- Enforce type, size, dimensions, scanning, access, and retention in the future upload pipeline.

## Search indexing

Search documents are derived from verified merchant/catalog authority and include normalized
Arabic text, reviewed alternate spellings, optional English terms, category IDs, branch/locality
codes, active/available flags, and stable ranking fields. Search must:

- scope by selected address/coverage;
- return bounded paginated results;
- distinguish merchants, products, categories, and local areas;
- tolerate Arabic letter variants and digit forms without changing display names;
- exclude private merchant data and inactive/unverified records;
- avoid an unbounded PostgreSQL scan.

The exact engine (PostgreSQL full-text/trigram initially or a later dedicated search service) is
a Phase 2 architecture decision. Client-side catalog downloading is not acceptable.

## Pharmacy considerations

- V1 may list ordinary approved retail items only after legal/operational review.
- Prescription medicines, controlled products, medical advice, substitutions, age/identity
  verification, cold-chain handling, and restricted delivery are not assumed supported.
- Products requiring a prescription or professional approval must be hidden or blocked until a
  compliant workflow exists.
- Customer copy must never present Mayo Market as a healthcare provider.

## Supermarket considerations

- Variable-weight products, substitutions, out-of-stock approval, purchase receipt adjustment,
  deposit/reserve changes, and final-weight reconciliation require a separate trusted workflow.
- V1 should begin with fixed-unit, fixed-price verified products or clearly exclude items that
  cannot be priced authoritatively before placement.
- The existing custom PURCHASE stop estimate is not a substitute for a marketplace catalog and
  cannot silently alter a confirmed cart total.

## Single-merchant cart rule

1. A cart is bound to one `branchId` and one catalog version context.
2. Adding from another branch prompts: **عندك طلب من محل تاني. نفضي السلة ونبدأ من هنا؟**
3. Confirming clears the old cart before adding the new item; cancelling changes nothing.
4. Cart restore revalidates branch, product, option, price, minimum, coverage, and availability.
5. Checkout creates one merchant order. Split fulfilment is deferred.

## Demo versus verified data

| Classification | Production discovery | Can accept orders | Required marking |
| --- | --- | --- | --- |
| `DEMO` | Never | Never | **بيانات تجريبية — غير معتمدة** |
| `RESEARCH_REFERENCE` | Never | Never | Source and research timestamp; not shown as fact |
| `VERIFIED` | Only while active/current | Yes, subject to branch/catalog availability | Reviewer, evidence, and `verifiedAt` |
| `STALE_REVIEW_REQUIRED` | Hidden or safely unavailable | No new orders | Operational review reason |

Real merchant names are not seed defaults. Verification must establish identity/consent,
branch location, active operation, hours, catalog, prices, media rights, fulfilment, coverage,
and escalation contact.

## Expected API contracts (not implemented in Phase 1)

Customer reads:

```http
GET /v1/customer/categories
GET /v1/customer/discovery?addressId=&cursor=&limit=
GET /v1/customer/search?q=&addressId=&types=&cursor=&limit=
GET /v1/customer/merchants/:merchantId?addressId=
GET /v1/customer/branches/:branchId/catalog?addressId=&cursor=&limit=
GET /v1/customer/products/:productId?branchId=
```

Cart and trusted checkout:

```http
GET    /v1/customer/cart
PUT    /v1/customer/cart
DELETE /v1/customer/cart
POST   /v1/customer/cart/price
POST   /v1/customer/marketplace-orders
```

Read responses expose safe verified fields, integer minor-unit money, currency, availability,
pagination, and a data-version marker. Cart writes submit IDs/quantities/instructions only.
`price` and order creation resolve ownership, branch, address, catalog, options, coverage,
availability, minimum, fees, and totals on the server. Placement requires an idempotency key and
returns the existing order on safe replay.

Privileged merchant catalog and order-operation contracts belong to later Merchant/Admin phases
and are not defined as Customer-writable endpoints.
