# City Runner

City Runner is a production-oriented monorepo for two Flutter mobile apps, a Next.js
operations app, a NestJS API, and a NestJS background worker. Phase 1B adds the API
authentication boundary and internal user synchronization while leaving authentication UI
and later business capabilities intentionally excluded.

## Architecture at a glance

- The backend begins as a **modular monolith**. Microservices must not be introduced during
  the MVP.
- PostgreSQL with PostGIS is the future source of truth.
- Redis is limited to temporary operational data and must not become a durable source of
  business truth.
- The API exposes versioned health endpoints plus `POST /v1/auth/sync` and
  `GET /v1/auth/me`. Authenticated customers can manage their profile through
  `/v1/customer/profile` and saved addresses through `/v1/customer/addresses`; address writes
  require coverage by an active PostGIS service zone.
- The worker is a NestJS standalone application context. It validates Redis on startup but
  defines no queues, jobs, or processors.

## Repository layout

```text
apps/
  customer_app/          Flutter customer foundation
  runner_app/            Flutter runner foundation
  admin_web/             Next.js App Router foundation
services/
  api/                   NestJS HTTP API foundation
  worker/                NestJS standalone worker foundation
packages/
  mobile_core/           Shared framework-neutral mobile values
  mobile_design_system/  Minimal shared Flutter presentation foundation
  api_client/            Empty future API client boundary
  api_contracts/         Empty future TypeScript contract boundary
  eslint_config/         Shared ESLint flat configurations
  tsconfig/              Shared strict TypeScript configurations
infrastructure/
  docker/ terraform/ github/
docs/
  product/ architecture/ api/ database/ adr/ task_reports/
```

## Prerequisites

- Node.js 22 or newer with Corepack
- Flutter 3.38 / Dart 3.10 or compatible stable releases
- Docker Desktop or another Docker Engine with Compose v2

No global package installation is required. pnpm is selected through Corepack, and Melos is
resolved from the root Dart package.

## First-time setup

```bash
corepack enable
corepack pnpm install
dart pub get
dart run melos bootstrap
cp .env.example .env
```

On PowerShell, copy the environment file with:

```powershell
Copy-Item .env.example .env
```

## Root commands

Run commands with `corepack pnpm <script>` if `pnpm` is not directly available.

| Command                           | Purpose                                            |
| --------------------------------- | -------------------------------------------------- |
| `corepack pnpm bootstrap`         | Install JavaScript and Dart workspace dependencies |
| `corepack pnpm format`            | Format TypeScript, configuration, docs, and Dart   |
| `corepack pnpm format:check`      | Check Prettier and Dart formatting                 |
| `corepack pnpm lint`              | Run ESLint and Flutter analysis                    |
| `corepack pnpm typecheck`         | Type-check all TypeScript projects                 |
| `corepack pnpm test`              | Run TypeScript and Flutter tests                   |
| `corepack pnpm build`             | Build all buildable TypeScript projects            |
| `corepack pnpm infra:up`          | Start PostgreSQL/PostGIS and Redis                 |
| `corepack pnpm infra:down`        | Stop local infrastructure                          |
| `corepack pnpm infra:validate`    | Validate the resolved Compose configuration        |
| `corepack pnpm db:format`         | Format the API-owned Prisma schema                 |
| `corepack pnpm db:validate`       | Validate Prisma configuration and schema           |
| `corepack pnpm db:generate`       | Generate the Prisma Client                         |
| `corepack pnpm db:migrate:deploy` | Apply reviewed migrations non-interactively        |
| `corepack pnpm db:test`           | Run isolated database integration tests            |

Recursive pnpm and Melos commands propagate child failures.

Create a development migration with:

```bash
corepack pnpm db:migrate:create --name describe_the_change
```

`corepack pnpm db:reset` is destructive and is only for an explicitly disposable local
database. See the [migration workflow](docs/database/migration-workflow.md) and
[schema foundation](docs/database/schema-foundation.md).

For local payment simulation, keep `NODE_ENV=development`, set `PAYMENT_PROVIDER=FAKE`, and
explicitly set `PAYMENT_FAKE_SIMULATOR_ENABLED=true`. Fake payments are test simulations, not
real payments, and the API rejects fake-provider or simulator configuration in production.
See [payments](docs/architecture/payments.md) for the bounded workflow.

Run the API and standalone worker together for local dispatch testing after starting Compose:

```bash
corepack pnpm --filter @city-runner/api build
corepack pnpm --filter @city-runner/worker build
corepack pnpm --filter @city-runner/worker start
```

The worker publishes the PostgreSQL outbox and processes the shared `city-runner-dispatch`
queue. Runner presence and BullMQ data in Redis are ephemeral; PostgreSQL assignments remain
authoritative. See [dispatch and assignment](docs/architecture/dispatch-and-assignment.md).

## Manual local startup

```bash
cp .env.example .env
corepack pnpm infra:up
corepack pnpm --filter @city-runner/api start:dev
corepack pnpm --filter @city-runner/worker start:dev
corepack pnpm --filter @city-runner/admin-web dev
flutter run --project-dir apps/customer_app
flutter run --project-dir apps/runner_app
```

Start only the process you need, each in its own terminal. Mobile emulators, simulators, and
browsers are not launched by repository setup or validation.

## Arabic UI local demo

For the fixed local personas, enable `AUTH_VERIFIER=DEV`, `DEV_TOOLS_ENABLED=true`, and a
32-character `DEV_AUTH_SECRET`, then run:

```bash
corepack pnpm --dir services/api dev:bootstrap
```

Flutter uses `--dart-define=DEV_TOOLS_ENABLED=true` and
`--dart-define=API_BASE_URL=http://localhost:3000/v1`. The admin app uses
`NEXT_PUBLIC_DEV_TOOLS_ENABLED=true` and
`NEXT_PUBLIC_API_BASE_URL=http://localhost:3000/v1`. Development login is rejected in
production.

## Configuration

Safe local defaults are documented in `.env.example`. The API validates `DATABASE_URL`,
`REDIS_URL`, `PORT`, `LOG_LEVEL`, payment-provider safety, and the optional
`FIREBASE_PROJECT_ID`; the worker validates
`REDIS_URL` and `LOG_LEVEL`. Firebase Admin uses Application Default Credentials. Configure
the Firebase project with `FIREBASE_PROJECT_ID` or `GOOGLE_CLOUD_PROJECT`, and keep
service-account JSON outside the repository. Authentication tests replace Firebase with a
local fake and require no Firebase credentials or network access. Do not reuse local database
credentials in deployed environments.

See [system context](docs/architecture/system-context.md), [MVP scope](docs/product/mvp-scope.md),
the [authentication architecture](docs/architecture/authentication.md), and the
[Phase 0 report](docs/task_reports/PHASE-0.md) for further detail.
