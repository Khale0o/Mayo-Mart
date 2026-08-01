# Mayo Market Customer V1

## Product vision

Mayo Market is an Arabic-first local ordering and errands product for 15th of May City. Its
Customer experience should make a nearby restaurant or shop order feel direct, predictable,
and trustworthy: the customer finds a verified branch, builds one cart, sees a server-validated
total, chooses a covered address, places the order, and follows a clear Arabic status timeline.

The marketplace is the primary V1 journey. A separate **مشوار خاص** entry covers requests such
as **هاتلي حاجة** and **وصل حاجة** without forcing marketplace customers through multi-stop or
free-form logistics concepts.

This document is a product contract, not a statement that every capability already exists.

## Target customer

- Arabic-speaking residents, workers, and visitors inside the supported area of 15th of May
  City.
- Customers ordering food, groceries, pharmacy items, baked goods, desserts, café items, or
  products from selected local shops.
- Customers who need a simple local pickup, purchase, delivery, or special errand.
- Customers on mid-range Android devices or mobile Web, including users on intermittent
  connections and users unfamiliar with formal map-based addressing.

## Launch geography

V1 serves **15th of May City, Cairo, Egypt only**. Serviceability is determined from a
server-managed service zone and the selected address coordinates; a typed city name alone is
never sufficient. The address language and hierarchy are defined in
[15-MAY-CITY-CONTEXT.md](./15-MAY-CITY-CONTEXT.md) and [ADDRESS-MODEL.md](./ADDRESS-MODEL.md).

## Primary customer problem

Local ordering is fragmented across phone calls, social pages, chat messages, and incomplete
addresses. Customers cannot reliably know whether a branch serves their area, whether catalog
and price data are current, what they will pay, or what is happening after an order is placed.
Mayo Market provides one accountable flow with verified coverage, structured addresses,
server-owned pricing, explicit merchant and delivery states, and a recoverable history.

## Supported order types

### Marketplace order

A marketplace order contains products from exactly one verified merchant branch. It supports
catalog browsing, product options, cart validation, checkout, merchant confirmation,
preparation, Runner assignment, delivery progress, and post-order support.

### Custom errand

A custom errand is a separate guided flow for **هاتلي حاجة**, **وصل حاجة**, or **مشوار خاص**.
It may reuse the existing one-to-three-stop foundation after the product and operational rules
are adapted. It never appears as a merchant cart and must not introduce stop-building concepts
into marketplace checkout.

## Marketplace and custom-errand separation

| Concern | Marketplace | Custom errand |
| --- | --- | --- |
| Entry | Home categories, search, merchant page | Dedicated **مشوار خاص** action |
| Seller | One merchant branch | No marketplace merchant required |
| Contents | Catalog products and validated options | Structured task description and stops |
| Cart | One branch only | No marketplace cart |
| Pricing | Product snapshot plus delivery/service fees | Existing quote concepts, adapted and validated server-side |
| Fulfilment | Merchant preparation then Runner delivery | Runner executes ordered stops |
| Status model | Merchant-aware lifecycle | Errand execution lifecycle |

Switching branches or order types requires explicit confirmation and clears incompatible cart
content; data is never silently merged.

## V1 scope

- Three-screen Arabic onboarding and explicit phone OTP entry.
- Firebase Phone Authentication as the future production identity provider, synchronized to
  the existing NestJS/PostgreSQL user boundary.
- Customer profile completion and sign-out/session restoration.
- Structured saved addresses in 15th of May City with server-side service-zone validation.
- Home discovery for restaurants, supermarkets, pharmacies, bakeries, desserts, cafés, and
  approved local-shop categories.
- Search across verified merchants, branches, catalog products, categories, and configured
  local area names.
- Merchant details, opening state, availability, catalog sections, products, and options.
- One merchant branch per cart, with deterministic option and quantity validation.
- Checkout with address, item summary, fees, total, delivery instructions, and payment method.
- Cash-on-delivery staging flow, subject to an approved operational collection and
  reconciliation design before production launch.
- Development-only fake card payment for local testing; it is never shown as a production
  payment method.
- Merchant-aware order timeline, history, cancellation eligibility, reorder, rating, and a
  structured support-request entry.
- Status-level delivery tracking. Live Runner map tracking is not implemented in Phase 1; it is
  a mandatory later implementation gate before the Customer application can be declared
  production-ready.
- A clearly separated custom-errand journey.

## Explicitly deferred scope

- Multi-merchant carts, split orders, and group ordering.
- Scheduled ordering, subscriptions, loyalty, wallet, promotions, gift cards, and advanced
  personalization or recommendations.
- Customer–merchant or Customer–Runner chat.
- Production card or wallet payments until a provider, credentials, signed webhooks, settlement,
  refund operations, and compliance are approved.
- Live map tracking remains a later implementation gate, not an optional post-launch feature.
  Production acceptance requires real Runner GPS, authorized Socket.IO tracking, freshness and
  reconnect handling, privacy and retention controls, real-device runtime testing, and tracking
  termination after delivery or assignment release.
- Automated substitutions, receipt reconciliation, variable-weight final pricing, and
  controlled-item verification for pharmacy purchases.
- Cash settlement automation, Runner earnings, merchant payouts, tax invoices, and accounting
  beyond existing held-funds foundations.
- Multi-city operation and unverified areas outside the active 15th of May City zone.

## Main navigation

The Customer bottom navigation is Arabic RTL, ordered visually from the right:

1. **الرئيسية** — delivery address, categories, verified nearby merchants, and **مشوار خاص**.
2. **طلباتي** — active order first, then bounded paginated history.
3. **العناوين** — saved addresses, default selection, coverage states, and edits.
4. **حسابي** — profile, support, legal/privacy links, notification settings, and sign-out.

Search is a prominent action on Home, not a fifth persistent tab.

## Customer account lifecycle

`SIGNED_OUT → OTP_IN_PROGRESS → AUTHENTICATED_PROFILE_INCOMPLETE → ACTIVE`

- Firebase proves the phone identity; NestJS remains the trusted account and authorization
  authority.
- A first successful identity sync creates or links one Customer account.
- A name and serviceable default address are required before checkout, but browsing is allowed
  after authentication while either is incomplete.
- Suspended or deleted accounts cannot place or mutate orders. Session expiry returns safely to
  sign-in without preserving sensitive checkout state.
- No token, OTP, or privileged role is stored manually by the app.

## Search and discovery

- Home is scoped to the current deliverable address and active service zone.
- Category rails and merchant sections are curated and bounded; no unbounded catalog download.
- Search matches normalized Arabic/English aliases for merchant, product, category, phase, and
  neighborhood terms while preserving the original Arabic display text.
- Results clearly distinguish merchant, product, and category matches.
- Closed, temporarily unavailable, or out-of-coverage branches remain honest and cannot be
  checked out.
- Ranking rules, sponsored placement, and personalization are not implied in V1.

## Merchant browsing

The merchant page shows verified display name, branch, category, current opening/availability
state, estimated preparation range when operationally maintained, minimum order, coverage,
catalog sections, product availability, and server-owned prices. Images are optional and must
be merchant-authorized, locally safe, and have Arabic accessible labels. See
[MERCHANT-MODEL.md](./MERCHANT-MODEL.md).

## Cart and checkout

- A cart belongs to one authenticated customer and one merchant branch.
- Adding an item from another branch requires confirmation to replace the current cart.
- Product price and option availability are revalidated by the server at checkout.
- Customer totals are never calculated authoritatively by the client.
- Checkout requires a covered address, contact profile, available branch, valid catalog
  snapshot, payment selection, and explicit final confirmation.
- The confirmation response must be idempotent and return the created order or the existing
  result for the same key.

## Payment approach

Cash on delivery is the initial staging choice, not an assertion that production cash
collection, Runner liability, reconciliation, or merchant settlement already exists. Phase 2
must define payment status separately from order status, collection actor, exact amount,
change policy, audit, failed collection, reconciliation, and refund behavior before launch.

The existing FAKE provider is development-only. A future online provider must use the existing
provider-neutral trusted boundary, server-owned amount, idempotency, verified webhooks, and
refund controls. Production UI must not expose fake payment controls.

## Order tracking

- The order detail presents a customer-friendly timeline derived from authoritative order,
  merchant, payment, and fulfilment states.
- Real-time status may use Socket.IO with bounded reconnect and a server-read fallback; status
  history remains PostgreSQL-authoritative.
- The customer sees the assigned Runner only after assignment and only through an approved safe
  summary.
- Live coordinates are not displayed until a consented Runner location source and retention
  policy are operationally verified.
- Before any production-ready declaration, live map tracking must use real Runner GPS and an
  authorized Socket.IO channel with freshness/reconnect handling, privacy and retention controls,
  real-device runtime testing, and termination after delivery or assignment release.
- The two lifecycle contracts are defined in [ORDER-LIFECYCLE.md](./ORDER-LIFECYCLE.md).

## Support and ratings

- Support begins as a structured request attached to an owned order, with category, bounded
  Arabic description, safe attachments only if later approved, status, and response channel.
- Urgent safety or payment messaging must show an explicit locally operated contact route; the
  owner must provide the real contact details before launch.
- One rating may be submitted after delivery/completion. V1 captures an overall 1–5 score and
  optional bounded comment; public reviews, incentives, and moderation feeds are deferred.
- Rating and support access are ownership-scoped and auditable. Neither is implemented by the
  verified backend today.

## Non-functional requirements

- Arabic RTL is primary; phone numbers, OTPs, IDs, and numeric prices receive LTR isolation.
- Critical journeys support 320 px width, short viewports, keyboard-open forms, text scale 1.3,
  and responsive Web without clipping or hidden actions.
- Accessible contrast, semantic labels, visible Web focus, minimum practical tap targets, and
  reduced-motion behavior are mandatory.
- Search and lists are paginated/bounded. Requests and mutations are cancellable or stale-result
  safe, idempotent where retried, and never rapidly retried forever.
- The app distinguishes loading, empty, offline, permission denied, validation, conflict,
  temporarily unavailable, and recoverable server errors in Egyptian Arabic.
- Sensitive logs exclude tokens, OTPs, full phone numbers, precise addresses, and location.
- Server response targets, availability targets, support hours, and operational SLOs require
  owner approval before production commitment.
- Analytics use stable event names and avoid address text, phone, free-form notes, or coordinates.

## V1 acceptance criteria

Customer V1 is ready for production acceptance only when:

1. A customer can authenticate with verified production OTP, complete a profile, and restore or
   end the session safely.
2. A structured address inside the active 15th of May City zone can be created, edited, selected,
   and deleted with strict ownership.
3. The customer can browse and search only verified, currently configured merchant/catalog data.
4. One branch can produce one valid cart; cross-branch additions cannot silently mix carts.
5. The trusted backend revalidates product availability, options, fees, coverage, and the final
   price before idempotent placement.
6. COD staging is hidden from production until collection/reconciliation controls are approved;
   fake card payment is impossible in production.
7. Marketplace and custom-errand lifecycles are separate, complete, and customer-readable.
8. The customer can see active progress and a paginated history without reading another
   customer's data.
9. Cancellation, merchant rejection, payment failure, and Runner unavailability have explicit
   recovery/refund outcomes and no dead-end non-terminal states.
10. Reorder revalidates current branch, catalog, options, price, and coverage rather than copying
    stale authority.
11. Rating and support requests are ownership-protected and available only at valid lifecycle
    points.
12. Live Runner map tracking is implemented and verified with real Runner GPS, authorized
    Socket.IO tracking, freshness/reconnect handling, privacy and retention controls, real-device
    runtime testing, and termination after delivery or assignment release.
13. Automated backend, authorization, client, and end-to-end tests pass; Arabic screens pass
    manual device and accessibility review using real configured data.

## Capability classification

### Verified existing functionality

Repository reports record a real local flow through customer-owned multi-stop order creation,
server quote, development fake payment, outbox, dispatch, Runner assignment, ordered stop
execution, completion, assignment release, and Customer final-progress read. Profile/address
ownership and PostGIS service-zone checks are also verified. This is an MVP logistics
foundation, **not** a complete production marketplace backend.

### Functionality requiring modification

Existing address fields need the local hierarchy; authentication needs real client Firebase
OTP; order data and state machines need an explicit order type and merchant-aware lifecycle;
pricing needs catalog snapshots; payments need COD staging and a real provider boundary;
dispatch must start after merchant readiness; and Customer status delivery needs real-time
transport without replacing PostgreSQL authority.

### New Customer V1 functionality

Merchant/branch/catalog data, search, single-merchant cart, product options, marketplace
checkout, merchant confirmation/preparation, COD operations, cancellation policy, reorder,
rating, support request, and eventual live location are new.

### External production dependencies

Firebase Phone Authentication configuration and SMS verification, verified merchant data and
commercial agreements, map/geocoding provider, real payment provider, COD reconciliation
operations, production support contact and hours, Runner GPS/device validation, notification
credentials, legal/privacy review, and production observability/deployment approval remain
external.
