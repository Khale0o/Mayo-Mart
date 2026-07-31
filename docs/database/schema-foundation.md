# Database schema foundation

Phase 1A establishes identity, profile, vehicle, address, service-zone, and audit foundations.
Phase 2 adds the order and pricing core. Phase 3A adds provider-neutral payment records and an
immutable double-entry held-funds ledger. No card data, credentials, raw provider tokens,
dispatch, settlement, or runtime-presence data is stored.

## Entity relationship diagram

```mermaid
erDiagram
    User ||--o| CustomerProfile : "may have"
    User ||--o| RunnerProfile : "may have"
    User ||--o{ AuditLog : "acts in"
    CustomerProfile ||--o{ Address : owns
    RunnerProfile ||--o{ Vehicle : owns
    ServiceZone o|--o{ RunnerProfile : "current zone"

    User {
        uuid id PK
        varchar phone UK
        user_role role
        user_status status
        timestamptz created_at
        timestamptz updated_at
    }
    CustomerProfile {
        uuid id PK
        uuid user_id UK,FK
        varchar full_name
        decimal rating
    }
    RunnerProfile {
        uuid id PK
        uuid user_id UK,FK
        runner_approval_status approval_status
        runner_availability_status availability_status
        timestamptz submitted_at
        timestamptz reviewed_at
        uuid reviewed_by_user_id FK
        varchar review_reason
        uuid current_service_zone_id FK
        decimal rating
    }
    Vehicle {
        uuid id PK
        uuid runner_id FK
        vehicle_type type
        varchar plate_number UK
        decimal maximum_weight_kg
        vehicle_status status
    }
    Address {
        uuid id PK
        uuid customer_id FK
        decimal latitude
        decimal longitude
        geometry location
    }
    ServiceZone {
        uuid id PK
        varchar name UK
        service_zone_status status
        geometry boundary
    }
    AuditLog {
        uuid id PK
        uuid actor_user_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        jsonb before_data
        jsonb after_data
        jsonb metadata
        timestamptz created_at
    }
```

## Conventions

- Tables and columns use plural `snake_case` names.
- Primary keys are PostgreSQL UUIDs with `gen_random_uuid()` defaults.
- Timestamps use `TIMESTAMPTZ(3)` and are interpreted as UTC instants.
- Mutable records have `created_at` and Prisma-managed `updated_at` values.
- Enum types use singular `snake_case` names and uppercase values.
- Phone numbers must be unique and match normalized E.164 form.
- Ratings use `DECIMAL(3,2)` with a database check from zero through five.
- Vehicle weights use `DECIMAL(8,2)` and must be positive when present.
- Plate numbers are unique, uppercase, trimmed values.
- Latitude and longitude use fixed-precision decimal fields with range checks.
- JSON audit values use PostgreSQL `JSONB`.

All Phase 2 monetary columns use fixed-precision `DECIMAL`; no money uses floating point.

## Phase 3A extension

Migration `20260730160000_phase3a_payments_ledger` adds immutable quote funding fields and
`payment_intents`, `payment_attempts`, `payment_provider_events`, `refunds`,
`ledger_accounts`, `ledger_journals`, and `ledger_postings`. Checks enforce positive money,
three-letter currency, quote arithmetic, matching journal/account currencies, and positive
postings. Partial unique indexes protect active and captured payment ownership; provider
references, provider events, refund references, idempotency scopes, account code/currency,
and journal source references are unique.

Deferred database triggers require every journal to balance and reject journal/posting updates
or deletes. Payment/refund success identity fields are mutation-protected. Application
transactions add the corresponding state, order history, audit event, and ledger journal
atomically.

## Phase 3B extension

Migration `20260730180000_phase3b_dispatch_outbox` adds `outbox_events`, `dispatch_runs`,
`dispatch_offers`, and `order_assignments` plus lifecycle enums. Unique deduplication keys and
publish/recovery indexes support the outbox. Partial unique indexes enforce one active dispatch
run per order, one accepted offer per order, one active assignment per order, and one active
assignment per runner. Offer checks enforce positive rounds, nonnegative PostGIS estimates, and
expiry after offer time. Assignment source/actor checks distinguish automatic from manual
assignments. Redis presence is intentionally absent from the relational schema.

## Phase 2 extension

Migration `20260730140000_order_pricing_core` adds `orders`, `order_stops`, `stop_items`,
`pricing_rules`, `order_quotes`, and `order_status_history`, plus their explicit lifecycle
enums. Order and stop coordinates are range-checked decimals with stored generated
`geometry(Point,4326)` columns and GiST indexes. Checks also enforce positive quantities,
nonnegative financial values, valid effective periods, three-letter currencies, and stop
sequences from one through three. `(order_id, sequence)` and `(name, version)` are unique.

The saved-address foreign key uses `SET NULL`; the independent delivery snapshot remains.
Quotes and status history use restrictive ownership foreign keys and mutation-blocking
triggers. `btree_gist` supports an exclusion constraint that rejects overlapping active
pricing periods for the same currency.

## Relations and deletion behavior

| Relation                    | Delete behavior | Reason                                                                            |
| --------------------------- | --------------- | --------------------------------------------------------------------------------- |
| User → CustomerProfile      | Restrict        | Users use the `DELETED` status; a profile must not be orphaned by hard deletion.  |
| User → RunnerProfile        | Restrict        | Runner identity history remains attached to the user record.                      |
| User → AuditLog actor       | Restrict        | Existing append-only audit records must retain their actor reference.             |
| CustomerProfile → Address   | Cascade         | Addresses are owned profile details with no independent lifecycle.                |
| RunnerProfile → Vehicle     | Cascade         | Vehicles are owned runner-profile details in this foundation.                     |
| ServiceZone → RunnerProfile | Set null        | Removing a zone clears the optional current assignment without deleting a runner. |

All foreign keys cascade identifier updates. Hard deletion is not an application workflow in
Phase 1A; the user status enum includes `DELETED` for future soft-deletion policy. Phase 1D
adds an optional reviewer relation with `ON DELETE SET NULL`, preserving applications when a
reviewer is removed.

## Spatial columns

The migration enables PostGIS and creates:

- `addresses.location geometry(Point,4326)`, generated from longitude and latitude;
- `service_zones.boundary geometry(MultiPolygon,4326)`, required and validity-checked;
- `addresses_location_gist_idx`;
- `service_zones_boundary_gist_idx`.

Prisma declares these fields with `Unsupported(...)`. Application code must not pretend that
Prisma creates or mutates the spatial values. Address locations stay synchronized through a
stored generated column. Future service-zone writes require deliberate spatial SQL or a
small, reviewed spatial persistence boundary.

## Audit immutability

`audit_logs` is append-only. A database trigger rejects update and delete operations. Runner
application creation, resubmission, approval, rejection, and suspension write explicit audit
events in the same transaction as their state change; there is no generic audit interceptor.
