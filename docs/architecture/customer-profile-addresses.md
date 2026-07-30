# Customer profiles and saved addresses

## Module boundaries

- `customers` owns the authenticated customer profile API and safe profile mapping.
- `addresses` owns saved-address CRUD and scopes every query through the authenticated user.
- `service-coverage` owns reviewed PostGIS SQL. Controllers never access Prisma or spatial SQL.

The modules reuse the Phase 1B authentication and role guards plus the
`CustomerSelfService` boundary. Every route requires an active database user with either the
`CUSTOMER` or `RUNNER` role. This preserves customer capabilities after runner approval while
excluding administrative roles. Token role claims and request ownership fields are ignored.

## Profile behavior

`GET /v1/customer/profile` returns 404 until a profile exists. `PUT` accepts only `fullName`,
trims and collapses whitespace, rejects control characters, and uses the unique user key for an
idempotent upsert. Rating and ownership remain server/database managed.

## Address and coverage behavior

A profile is required before an address can be saved. Address list, update, and delete
operations join through `CustomerProfile.userId`; a non-owned address is reported as 404.
Responses omit `customerId` and the generated geometry.

Create and update execute coverage checks in their database transaction. The coverage
repository asks PostGIS whether an `ACTIVE` service-zone multipolygon `ST_Covers` the proposed
SRID 4326 point. `ST_Covers` deliberately includes boundary points. The matched zone is not
persisted because coverage is derived and no current product behavior needs that duplication.

The existing address `location` column remains a database-generated PostGIS point derived from
validated latitude and longitude. Prisma does not write or pretend to manage the
`Unsupported` geometry.
