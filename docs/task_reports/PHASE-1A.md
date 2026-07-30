# Phase 1A completion report

- Date: 2026-07-30
- Scope: Database foundation and initial identity/geography schema only
- Status: Complete

## Schema summary

Phase 1A adds seven PostgreSQL tables:

1. `users`
2. `customer_profiles`
3. `runner_profiles`
4. `vehicles`
5. `addresses`
6. `service_zones`
7. `audit_logs`

It also adds seven native enum types:

- `user_role`
- `user_status`
- `runner_approval_status`
- `runner_availability_status`
- `vehicle_type`
- `vehicle_status`
- `service_zone_status`

All identifiers are UUIDs. Mutable models use `TIMESTAMPTZ(3)` creation/update timestamps.
Phone, one-to-one profile, plate, and service-zone name uniqueness is enforced in PostgreSQL.
Ratings, coordinates, names, E.164 phone form, normalized plates, and vehicle weight have
database checks. No money, wallet, order, payment, password, OTP, token, Firebase, presence,
or active-order column exists.

## Prisma foundation

- Prisma CLI, Client, and PostgreSQL adapter: 7.9.1
- Configuration owner: `services/api/prisma.config.ts`
- Schema owner: `services/api/prisma/schema.prisma`
- Generated client: `services/api/src/generated/prisma` (generated, ignored by Git)
- NestJS integration: global `DatabaseModule` and one lifecycle-managed `PrismaService`
- Connection source: root `DATABASE_URL`
- Driver: existing `pg` through `@prisma/adapter-pg`

`PrismaService.onModuleInit()` connects and `onApplicationShutdown()` disconnects. No
controller or business endpoint was added.

## Relations and deletion decisions

| Relation                    | Behavior                                                 |
| --------------------------- | -------------------------------------------------------- |
| User → CustomerProfile      | Restrict hard deletion                                   |
| User → RunnerProfile        | Restrict hard deletion                                   |
| User → AuditLog actor       | Restrict hard deletion to preserve immutable attribution |
| CustomerProfile → Address   | Cascade owned addresses                                  |
| RunnerProfile → Vehicle     | Cascade owned vehicles                                   |
| ServiceZone → RunnerProfile | Set nullable current zone to null                        |

Users have a `DELETED` status for future soft-deletion behavior. Audit rows are append-only:
a trigger rejects update and delete statements.

## PostGIS strategy

The migration executes `CREATE EXTENSION IF NOT EXISTS postgis`.

Geometry at SRID 4326 is used consistently:

- `addresses.location geometry(Point,4326)` is a stored generated column derived from
  decimal longitude and latitude.
- `service_zones.boundary geometry(MultiPolygon,4326)` is required and validity-checked.

The migration creates:

- `addresses_location_gist_idx`
- `service_zones_boundary_gist_idx`

Prisma models both columns as `Unsupported(...)`. Prisma does not manage spatial writes.
Future distance queries may cast geometry to geography when meter-based spheroidal distance
is required; Phase 1A adds no spatial-query repository.

## Migration

Initial migration:

```text
services/api/prisma/migrations/
  20260730053425_initial_identity_geography/
    migration.sql
  migration_lock.toml
```

The migration was generated with `migrate dev --create-only`, reviewed, and extended with:

- PostGIS extension activation;
- generated address point;
- service-zone multipolygon;
- two GiST indexes;
- normalization, range, rating, and validity checks;
- append-only audit trigger.

The finalized migration was deployed successfully to two separate fresh disposable
databases. Each contained one completed Prisma migration, SRID 4326 spatial columns, and both
GiST indexes. `db push` was not used.

## Commands executed

Important commands included:

```powershell
corepack pnpm --filter @city-runner/api add @prisma/client@latest @prisma/adapter-pg@latest dotenv@latest
corepack pnpm --filter @city-runner/api add -D prisma@latest
corepack pnpm install
corepack pnpm rebuild @prisma/engines prisma

corepack pnpm db:format
corepack pnpm db:validate
corepack pnpm db:generate
corepack pnpm db:migrate:create --help
corepack pnpm db:migrate:deploy
corepack pnpm db:test

docker compose config --quiet
docker compose up -d
docker compose exec -T postgres psql ...

corepack pnpm format
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

Disposable databases were created and removed with administrative `psql` commands. No
production or personal data was created.

## Database integration tests

Nine isolated integration tests passed:

1. Prisma service lifecycle and connectivity
2. required tables
3. unique phone constraint
4. one customer profile per user
5. one runner profile per user
6. vehicle-to-runner relation
7. PostGIS extension
8. address point/SRID/generated value/GiST index
9. service-zone multipolygon/SRID/GiST index

Tests do not depend on execution order. Their users, profiles, vehicles, addresses, and
service zones are removed after each test. A catalog count after the suite confirmed zero
fixture rows in all seven tables.

## Validation results

| Check                                             | Result                                |
| ------------------------------------------------- | ------------------------------------- |
| Prisma 7.9.1 installation                         | Passed                                |
| Prisma format                                     | Passed                                |
| Prisma validate                                   | Passed                                |
| Prisma Client generation                          | Passed                                |
| Initial migration on fresh database A             | Passed                                |
| Finalized migration on fresh database B           | Passed                                |
| Migration reapplication on second fresh database  | Passed                                |
| Tables and enums catalog verification             | Passed                                |
| Constraints and foreign keys catalog verification | Passed                                |
| PostGIS 3.4.3 availability                        | Passed                                |
| Address Point SRID 4326                           | Passed                                |
| Service-zone MultiPolygon SRID 4326               | Passed                                |
| Both GiST indexes                                 | Passed                                |
| Database integration tests                        | 9 passed                              |
| Fixture cleanup                                   | Passed; all seven tables at zero rows |
| Prettier and Dart format checks                   | Passed                                |
| TypeScript ESLint and Flutter analyze             | Passed                                |
| TypeScript typecheck, including DB tests          | Passed                                |
| Existing API tests                                | 3 passed                              |
| Existing worker tests                             | 2 passed                              |
| Existing Flutter tests                            | 5 passed                              |
| API production build and Prisma generation        | Passed                                |
| Worker production build                           | Passed                                |
| Admin production build                            | Passed                                |

## Final database indexes

Important uniqueness and normal indexes include:

- `users_phone_key`, `users_role_idx`, `users_status_idx`
- `customer_profiles_user_id_key`
- `runner_profiles_user_id_key`
- runner approval, availability, and current-zone indexes
- `vehicles_plate_number_key`, runner and status indexes
- address customer and location GiST indexes
- service-zone name, status, and boundary GiST indexes
- audit actor, entity, and creation-time indexes

## Issues found and fixes

1. pnpm initially withheld Prisma engine package scripts. Prisma and
   `@prisma/engines` were explicitly allowlisted and rebuilt.
2. The API's CommonJS NestJS build required explicit `moduleFormat = "cjs"` for the new
   Prisma client generator.
3. API integration tests inherited the production TypeScript exclusion for `test`. A
   dedicated test TypeScript project and typed ESLint override were added.
4. The first root migration-help probe forwarded a literal `--` and entered the migration
   command instead of showing help. The bounded process was stopped, the root command was
   changed to direct filtered Prisma execution, and `--help` then exited successfully.
5. Audit actor `SET NULL` would conflict with append-only audit immutability. The final
   relation uses `RESTRICT`, consistent with soft-deleted users and retained attribution.

## Cleanup and limitations

- All integration fixture rows were removed.
- Disposable migration/test databases were dropped after verification.
- No API, worker, browser, emulator, simulator, or interactive server was launched.
- Docker Compose was stopped without removing named volumes.
- No verification port remains occupied.

Remaining limitations are deliberate Phase boundaries:

- Prisma cannot directly manage PostGIS values.
- No spatial-query repository exists.
- No authentication, identity controller, profile API, zone API, audit interceptor, or UI
  was added.
- No seed or demo user exists.

Phase 1B was not started.
