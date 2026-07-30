# ADR 0004: Prisma with custom PostGIS migrations

- Status: Accepted
- Date: 2026-07-30

## Context

The NestJS modular monolith needs a typed PostgreSQL access layer and repeatable migrations.
The future product also needs PostGIS types and indexes that Prisma does not fully manage.

## Decision

Use Prisma 7, owned by `services/api`, with the PostgreSQL driver adapter and one reusable
NestJS `PrismaService`. PostgreSQL remains the source of truth. No second ORM or query builder
is introduced.

Use PostGIS `geometry` values at SRID 4326:

- points for customer addresses;
- multipolygons for service-zone boundaries.

Geometry is chosen because it gives strict type/SRID metadata and direct GiST indexing.
Future distance calculations can cast to `geography` when meter-based spheroidal distance is
needed. Phase 1A adds no spatial-query repository.

Prisma models spatial columns as `Unsupported(...)`. The reviewed SQL migration explicitly
enables PostGIS, creates spatial behavior, and adds GiST indexes. Address location is a stored
generated point derived from decimal longitude and latitude, avoiding two conflicting
location sources.

## Consequences

- Regular relational access is type-safe through the generated Prisma Client.
- PostGIS DDL and future spatial writes require explicit review and SQL.
- `db push` is not an accepted migration strategy.
- The generated client is not committed and must be regenerated before builds.
- The API connects and disconnects Prisma through NestJS lifecycle hooks.
- No controller receives or exposes Prisma during this phase.
