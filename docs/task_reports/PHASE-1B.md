# Phase 1B: Authentication and authorization foundation

## Result

Phase 1B adds a provider-neutral external identity, Firebase ID-token verification boundary,
transactional user synchronization, current-user lookup, and reusable database-backed role
authorization. No client authentication UI or Phase 1C business feature was added.

## Authentication flow and endpoints

- `POST /v1/auth/sync`: requires a verified Bearer identity and an empty body. It idempotently
  creates an `ACTIVE` `CUSTOMER`, links an exact-phone unlinked user, or returns a controlled
  ownership conflict.
- `GET /v1/auth/me`: verifies the token again, resolves the active linked PostgreSQL user, and
  returns safe user/profile fields.
- `AuthenticationGuard`, `CurrentUser`, `Roles`, and `RolesGuard` provide reusable
  authentication and RBAC. The RBAC probe exists only in the integration test module.

Firebase Admin is isolated behind `TokenVerifier`. The production adapter uses Application
Default Credentials and optional `FIREBASE_PROJECT_ID`; integration tests use an in-memory fake
and do not load credentials or contact Firebase.

## Database change

Migration `20260730093000_add_external_auth_identity` adds:

- provider-neutral `auth_provider` enum with `FIREBASE`
- nullable `users.auth_provider` and `users.auth_subject`
- unique `(auth_provider, auth_subject)` ownership
- a completeness/non-blank check for the identity pair

The existing unique phone constraint remains unchanged. No token, OTP, password, or Firebase
credential data is stored.

## Security decisions

- Subject and verified phone must come from the verifier; E.164 normalization happens after
  verification.
- Sync request fields are rejected, preventing role, status, phone, or user-ID injection.
- New users receive explicit server-owned `CUSTOMER` and `ACTIVE` values.
- Existing role and status are preserved during exact-phone linking.
- `SUSPENDED` and `DELETED` users receive 401; insufficient database role receives 403.
- Firebase errors, token contents, stack traces, database constraint names, and credentials are
  not returned. Authorization headers remain redacted in structured logs.
- Serializable transactions, conditional linking, database uniqueness, and bounded retry
  handling protect concurrent synchronization.

## Commands executed

```text
corepack pnpm --filter @city-runner/api add firebase-admin
corepack pnpm --filter @city-runner/api add -D @nestjs/testing supertest @types/supertest
corepack pnpm --filter @city-runner/api db:format
corepack pnpm --filter @city-runner/api db:validate
corepack pnpm --filter @city-runner/api db:generate
docker compose config --quiet
docker compose up -d
docker compose exec -T postgres createdb -U city_runner city_runner_phase1b_migration
docker compose exec -T postgres createdb -U city_runner city_runner_phase1b_test
corepack pnpm --filter @city-runner/api db:migrate:deploy
corepack pnpm --filter @city-runner/api test
corepack pnpm --filter @city-runner/api db:test
corepack pnpm --filter @city-runner/api lint
corepack pnpm --filter @city-runner/api typecheck
corepack pnpm --filter @city-runner/api build
```

The two migration commands used isolated `DATABASE_URL` values for the migration-verification
and integration-test databases.

## Validation

- Prisma format, validate, and generate: passed.
- Both migrations on a fresh disposable PostGIS database: passed.
- Authentication unit tests: 9 passed.
- Real-PostgreSQL database and authentication integration tests: 27 passed.
- Security cases passed: missing/malformed/invalid tokens, absent phone identity, body
  escalation, suspended/deleted status, role denial, both ownership conflicts, safe response,
  exact-phone linking, idempotency, and six concurrent sync calls producing one user.
- Existing database foundation tests: passed as part of the 27-test database run.
- API lint, typecheck, and production build: passed.

## Issues found and fixes

- Firebase Admin 14 loads an ESM-only JWT dependency that Jest cannot parse when imported
  eagerly. The production adapter was changed to lazy runtime imports, which also makes the
  test boundary stricter: the fake verifier path loads no Firebase runtime and performs no
  network work.
- A test-only controller initially resolved exported guards outside their owning Nest module.
  It was placed in a test-only module importing `AuthModule`, preserving correct dependency
  ownership without adding a production probe endpoint.

## Deliberate limitations

- No OTP sending, token storage, logout, revocation checking, Flutter Firebase SDK, auth UI,
  profile editing, addresses, runner onboarding, orders, pricing, dispatch, payments, maps,
  WebSockets, or admin UI.
- Production Firebase credentials and live-token verification were not exercised; deployments
  must supply Application Default Credentials and project configuration.
- Phase 1C was not started.

## Cleanup

- Authentication tests left zero user records in the disposable test database.
- `city_runner_phase1b_migration` and `city_runner_phase1b_test` were dropped.
- `docker compose down` removed the temporary containers and network.
- The normal `city-runner_postgres_data` and `city-runner_redis_data` volumes were preserved.
- Ports 3000, 5432, and 6379 were confirmed free.
