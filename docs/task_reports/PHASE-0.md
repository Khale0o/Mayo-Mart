# Phase 0 completion report

- Date: 2026-07-30
- Status: Complete with one environment-limited validation
- Scope: Repository foundation only

## Delivered foundation

The repository root now contains:

- `apps/customer_app`: Flutter customer bootstrap, neutral placeholder, local shared package
  references, strict analysis options, and a widget test.
- `apps/runner_app`: Flutter runner bootstrap, neutral placeholder, local shared package
  references, strict analysis options, and a widget test.
- `apps/admin_web`: Next.js App Router application with strict TypeScript, ESLint,
  typechecking, a production build, and neutral placeholder content.
- `services/api`: NestJS API bootstrap with validated configuration, structured Pino logging,
  global request validation, `/v1` prefix, liveness/readiness endpoints, infrastructure
  checks, and graceful shutdown.
- `services/worker`: NestJS standalone application context with validated configuration,
  structured logging, Redis startup verification, and graceful shutdown.
- `packages/mobile_core`, `packages/mobile_design_system`, and `packages/api_client`: small
  Phase 0 Dart boundaries with no state, routing, HTTP, persistence, or code generation.
- `packages/api_contracts`: compilable TypeScript package with no domain models.
- `packages/eslint_config` and `packages/tsconfig`: shared strict TypeScript quality
  configurations.
- `docker-compose.yml`: PostgreSQL 16 with PostGIS and Redis 7.4, health checks, named
  volumes, configurable ports, and safe local defaults.
- `infrastructure` and `docs`: requested directory and decision-record structure.

No nested `city-runner` directory was created. The existing directory was treated as the
repository root.

## Technical decisions

- The backend starts as a modular monolith. Microservices must not be introduced during the
  MVP.
- PostgreSQL is the future source of truth. PostGIS is available for future spatial
  requirements.
- Redis is limited to temporary operational data.
- The worker remains a companion operational runtime; Phase 0 defines no queues, jobs, or
  processors.
- Flutter apps share only small local foundation packages. No state management, routing,
  HTTP client, authentication, maps, persistence, or code generation was added.
- The admin app uses Next.js App Router without a component library.
- Melos 7 uses Dart native workspaces declared in the root `pubspec.yaml`. The requested
  `melos.yaml` remains as an explicit compatibility marker.
- Root commands are fail-fast. A small Node runner executes Flutter package checks
  sequentially to avoid concurrent Flutter SDK locking on Windows.

Business features are intentionally excluded from Phase 0.

## Important commands executed

### Inspection and scaffolding

```powershell
node --version
flutter --version
dart --version
docker --version
docker compose version

flutter create --platforms=android,ios --org com.cityrunner --project-name customer_app apps\customer_app
flutter create --platforms=android,ios --org com.cityrunner --project-name runner_app apps\runner_app
flutter create --template=package packages\mobile_core
flutter create --template=package packages\mobile_design_system
flutter create --template=package packages\api_client
```

### Dependency setup

```powershell
corepack pnpm install
dart pub get
dart run melos bootstrap
dart run melos list --long
```

### Quality gates

```powershell
corepack pnpm format
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm infra:validate
```

Targeted reruns of Prettier, Dart formatting, ESLint, TypeScript typechecking, and builds were
used while correcting failures.

## Validation results

| Gate                         | Result         | Detail                                                                             |
| ---------------------------- | -------------- | ---------------------------------------------------------------------------------- |
| pnpm dependency installation | Passed         | All seven pnpm workspace projects resolved; lockfile created.                      |
| Dart dependency installation | Passed         | Root native workspace resolved; lockfile created.                                  |
| Melos bootstrap              | Passed         | Five Flutter/Dart workspace members discovered and bootstrapped.                   |
| Prettier format check        | Passed         | All matched TypeScript, JavaScript, JSON, YAML, CSS, and Markdown files formatted. |
| Dart format check            | Passed         | `lib` and `test` sources in all five mobile packages unchanged.                    |
| TypeScript ESLint            | Passed         | Admin, API, worker, and contracts passed strict typed linting.                     |
| Flutter analyze              | Passed         | All five mobile workspace members reported no issues.                              |
| TypeScript typecheck         | Passed         | Admin, API, worker, and contracts passed strict typechecking.                      |
| TypeScript tests             | Passed         | API: 3 tests; worker: 2 tests.                                                     |
| Flutter tests                | Passed         | Five package/app suites passed, one test each.                                     |
| NestJS builds                | Passed         | API and worker production compilation succeeded.                                   |
| Contracts build              | Passed         | Declarations and JavaScript emitted in the package-local `dist`.                   |
| Next.js production build     | Passed         | Optimized production build and static placeholder page completed.                  |
| Docker Compose validation    | Not executable | Docker/Compose is not installed or available on this machine's PATH.               |

Prettier successfully parsed and checked `docker-compose.yml`, but that is not a substitute
for `docker compose config --quiet`. Run the command on a machine with Docker Compose v2.

No emulator, simulator, browser, development server, or runtime server was launched.

## Failures found and fixed

1. pnpm was not directly available. Corepack downloaded the pinned pnpm 10.15.1 version and
   dependency installation then passed.
2. Melos 7 initially discovered zero packages because it now relies on Dart native
   workspaces. The root workspace list and `resolution: workspace` declarations were added;
   bootstrap then discovered all five members.
3. Concurrent Melos formatting could stall against the Windows Flutter SDK. Root mobile
   checks now run sequentially through `tooling/mobile.mjs`.
4. Typed ESLint initially inspected configuration files and tests excluded from TypeScript
   projects. Lint targets and test inclusion were corrected.
5. Strict linting found unsafe Joi test access and an unbound Jest mock reference. Both tests
   were made type-safe.
6. Typechecking rejected an unnecessary Nest URI-versioning option. The application retains
   the required `/v1` global prefix without the redundant setting.
7. Shared `outDir` inheritance initially emitted artifacts under `packages/tsconfig/dist`.
   Every buildable project now defines its own local output directory; the misplaced
   generated output was removed and builds were rerun successfully.
8. API local database defaults were aligned with Compose, and API/worker configuration now
   checks the repository-root `.env` when started through pnpm filters.

## Checks not executed

- `docker compose config --quiet`: Docker is unavailable on PATH.
- Live PostgreSQL/PostGIS and Redis health checks: containers could not be started without
  Docker.
- API and worker runtime startup: intentionally not launched because required infrastructure
  was unavailable and the Phase 0 instructions prohibit development-server launches.
- Android and iOS runtime checks: intentionally left for manual testing; no emulator or
  simulator was launched.

## Manual local startup

From the repository root:

```powershell
corepack enable
corepack pnpm bootstrap
Copy-Item .env.example .env
corepack pnpm infra:validate
corepack pnpm infra:up
```

Then use separate terminals as needed:

```powershell
corepack pnpm --filter @city-runner/api start:dev
corepack pnpm --filter @city-runner/worker start:dev
corepack pnpm --filter @city-runner/admin-web dev
flutter run --project-dir apps/customer_app
flutter run --project-dir apps/runner_app
```

Verify the API after infrastructure and the API are running:

```powershell
Invoke-RestMethod http://localhost:3000/v1/health/live
Invoke-RestMethod http://localhost:3000/v1/health/ready
```

Stop local infrastructure with:

```powershell
corepack pnpm infra:down
```

Phase 0 stops here. Phase 1 work has not begun.
