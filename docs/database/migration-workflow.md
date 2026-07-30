# Database migration workflow

Prisma configuration, schema, generated-client settings, and migrations are owned by
`services/api`. All commands below are run from the repository root and use the root
`DATABASE_URL`.

## Routine commands

```powershell
corepack pnpm db:format
corepack pnpm db:validate
corepack pnpm db:generate
corepack pnpm db:migrate:deploy
corepack pnpm db:test
```

Create a migration after editing `services/api/prisma/schema.prisma`:

```powershell
corepack pnpm db:migrate:create --name describe_the_change
```

Review the generated SQL before applying it. Unsupported PostGIS fields require explicit SQL
for extension setup, generated spatial values, constraints, and GiST indexes. Never replace
reviewed migrations with `prisma db push`.

## Local development reset

The following command destroys all data in the database selected by `DATABASE_URL`:

```powershell
corepack pnpm db:reset
```

Use it only against an explicitly disposable local development database. It is not a
production or shared-environment operation.

## Deployment

Deploy already-reviewed migrations non-interactively:

```powershell
corepack pnpm db:migrate:deploy
corepack pnpm db:generate
```

Migration deployment and application rollout should be separate observable steps in future
deployment automation. Production secrets must be provided by the deployment environment,
not committed files.

## PostGIS review checklist

For a migration that changes spatial structures, verify:

1. `CREATE EXTENSION IF NOT EXISTS postgis` remains safe and idempotent.
2. geometry type and SRID are explicit;
3. the corresponding GiST index exists;
4. validity, latitude, and longitude constraints remain intact;
5. Prisma continues to use `Unsupported(...)`;
6. the migration applies to a fresh database using `migrate deploy`;
7. focused integration tests leave no fixture records.
