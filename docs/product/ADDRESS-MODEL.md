# Customer address model

## Purpose

The Customer address is an owned, reusable delivery destination for 15th of May City. It
combines local structured text with a customer-confirmed map pin. The current backend already
verifies ownership and PostGIS coverage for `label`, `formattedAddress`, `latitude`, and
`longitude`; Customer V1 requires an additive local hierarchy and default-address behavior.

## Entity

`CustomerAddress`

| Field | Required | Rules and meaning |
| --- | --- | --- |
| `id` | Server | Opaque stable identifier; never customer-selected. |
| `customerId` | Server | Authoritative owner derived from the authenticated account; immutable. |
| `label` | Yes | Enum-backed common label or bounded custom label. |
| `customLabel` | Conditional | Required only for `OTHER`; 1–40 Unicode characters. |
| `cityCode` | Yes | Fixed configured code for 15th of May City in V1. |
| `cityNameAr` | Server snapshot | Reviewed Arabic display name. |
| `phaseCode` | Yes when configured | Selected from the active locality dataset. |
| `phaseNameAr` | Server snapshot | Reviewed Arabic label corresponding to `phaseCode`. |
| `neighborhoodCode` | Required where applicable | Selected child of the phase. |
| `neighborhoodNameAr` | Server snapshot | Reviewed Arabic label corresponding to the code. |
| `streetOrMarket` | Yes | Street or commercial-market text, 2–160 characters. |
| `building` | Conditional | Building identifier, 1–40 characters. |
| `plot` | Conditional | Plot identifier, 1–40 characters. At least one of building/plot normally required. |
| `floor` | No | Floor, 1–30 characters. |
| `apartment` | No | Apartment/unit, 1–30 characters. |
| `landmark` | No | Nearby landmark, maximum 160 characters. |
| `deliveryInstructions` | No | Arrival instructions, maximum 500 characters. |
| `formattedAddress` | Server | Stable Arabic composition from structured fields; never the only source fields. |
| `latitude` | Yes | Customer-confirmed WGS84 latitude, `-90..90`; server validates precision and coverage. |
| `longitude` | Yes | Customer-confirmed WGS84 longitude, `-180..180`; server validates precision and coverage. |
| `placeId` | No | Provider-scoped place identifier; not globally meaningful without `placeProvider`. |
| `placeProvider` | Conditional | Required with `placeId`; value comes from the approved provider adapter. |
| `pinAccuracyMeters` | No | Non-negative capture accuracy for diagnostics; not customer authority for coverage. |
| `coverageState` | Derived | Current `AVAILABLE`, `COMING_SOON`, `OUTSIDE_SERVICE_AREA`, or `TEMPORARILY_UNAVAILABLE`. |
| `isDefault` | Yes | Exactly one default among a customer's non-deleted addresses when at least one exists. |
| `createdAt` | Server | Trusted creation timestamp; immutable. |
| `updatedAt` | Server | Trusted last-change timestamp. |
| `lastValidatedAt` | Server | Time of the latest authoritative coverage validation. |
| `deletedAt` | Server | Optional soft-delete time when retention/business rules require it. |

## Address labels

Canonical labels and Arabic UI:

- `HOME` — **البيت**
- `WORK` — **الشغل**
- `FAMILY` — **العيلة**
- `OTHER` — customer-supplied bounded label

Labels are presentation aids and do not change delivery priority or coverage.

## Default-address behavior

- The first saved address becomes default atomically.
- Selecting a different default atomically clears the previous default.
- Deleting the default selects the most recently used remaining valid address; if none remains,
  no default exists.
- An unavailable default remains saved but Home prompts the customer to choose an `AVAILABLE`
  address before discovery/checkout.
- Checkout snapshots the selected address; changing the saved record never mutates an existing
  order.
- Client flags never enforce uniqueness. The backend transaction and database constraint own it.

## Coordinates and pin confirmation

- Coordinates use WGS84 (`SRID 4326`) and a PostGIS point generated from validated decimal
  values.
- The customer must confirm the pin at the entrance used by a Runner.
- Browser/device geolocation may suggest a pin only after permission; denial keeps manual map
  search and structured entry available.
- No production coordinate is hardcoded. Demo coordinates are isolated to explicit local seed
  data and never copied to production.
- A material pin move on edit requires coverage revalidation and an explicit save.

## Place ID and map-provider abstraction

Application code depends on a provider-neutral `PlaceService` contract:

```text
search(query, cityBounds) → bounded place suggestions
resolve(placeId) → coordinates + structured provider result
reverse(latitude, longitude) → address suggestion
```

The provider result is advisory. Mayo Market's configured locality codes, customer confirmation,
and backend service-zone decision remain authoritative. Provider payloads are not persisted
wholesale. Only the minimum identifier, provider name, normalized suggestion, and coordinates
are retained under approved terms.

## Service-zone validation

1. Normalize and validate the DTO.
2. Verify phase/neighborhood parentage against the active locality dataset.
3. Ask the server-owned coverage service to test the point against active zone geometry.
4. Combine city coverage with branch coverage for checkout.
5. Return a stable coverage state and safe reason code.
6. Revalidate on create, coordinate-changing update, branch selection, and order placement.

`ST_Covers` includes boundary points. Clients cannot submit a zone ID, override result, or
infer production availability from cached polygons.

## Ownership and authorization

- Every read and write derives the Customer from the verified authenticated user.
- Active `CUSTOMER` and approved active `RUNNER` accounts may retain customer self-service, as
  the verified backend already permits.
- Admin roles do not automatically gain Customer self-service access.
- Cross-customer identifiers return 404 to avoid existence disclosure.
- `customerId`, coverage state, timestamps, default uniqueness, geometry, and audit fields are
  rejected from public request bodies.

## Create, update, delete, and select behavior

### Create

Validate profile, fields, locality, pin, and coverage in one trusted operation. Create the first
default atomically. Return the safe normalized address and coverage result.

### Update

Allow only customer-editable fields. Preserve ownership and creation time. A coordinate or
locality change revalidates coverage; a text-only instruction change does not silently move the
pin.

### Delete

Require ownership and confirmation in the UI. Do not allow deletion to alter order snapshots.
Use retention-aware soft deletion if the address is referenced by support, fraud, or legal
records; otherwise physical deletion is acceptable under the approved policy.

### Select

Selection for Home/cart is local session state until checkout. Setting a persistent default is
an explicit idempotent server operation. Checkout rejects a stale, deleted, or unavailable
selection with an actionable response.

## Validation rules

- Trim and normalize whitespace; reject control characters and markup.
- Enforce exact allowed fields, types, and maximum lengths server-side.
- Do not require Latin characters; preserve valid Arabic text and Arabic/Latin digits.
- Require a configured city, valid phase/neighborhood relationship, street/market, and normally
  building or plot.
- Reject NaN, infinity, excess coordinate precision, null-island values, and coordinates beyond
  WGS84 ranges before spatial evaluation.
- Require `placeProvider` and a valid bounded identifier when `placeId` is supplied.
- Reject an empty address that consists only of a landmark or instructions.
- Rate-limit provider autocomplete independently from address writes.
- Return field-level codes rather than raw PostGIS/provider errors.

## Expected API contracts (not implemented in Phase 1)

Existing route names can be extended without duplicating resources:

```http
GET    /v1/customer/addresses?cursor=&limit=
POST   /v1/customer/addresses
GET    /v1/customer/addresses/:addressId
PATCH  /v1/customer/addresses/:addressId
DELETE /v1/customer/addresses/:addressId
POST   /v1/customer/addresses/:addressId/default
POST   /v1/customer/addresses/coverage-check
GET    /v1/locations/phases
GET    /v1/locations/phases/:phaseCode/neighborhoods
GET    /v1/places/search?q=
```

Create/update input contains customer-editable structured fields and coordinates only.
Responses include normalized display fields, derived coverage, default state, and timestamps;
they omit `customerId`, geometry, provider raw payload, audit data, and other customers' data.
Mutations support an idempotency key where a mobile retry could duplicate state.

## Privacy and retention

- A saved address is personal data and precise location data. Encrypt transport, restrict
  database roles, audit administrative access, and avoid application logs.
- Analytics never includes full address, coordinates, building, apartment, landmark,
  instructions, place ID, or customer identifier.
- Runner-facing data is disclosed only for an active owned assignment and only to the extent
  needed to perform delivery.
- Order address snapshots follow financial/support/legal retention; saved-address deletion does
  not erase a transaction record that must lawfully remain.
- The owner must approve retention periods, deletion/export handling, map-provider terms, and
  privacy notice before production.
