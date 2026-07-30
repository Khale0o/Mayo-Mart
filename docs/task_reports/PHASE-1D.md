# Phase 1D: Runner onboarding and review

## Endpoints

Applicant:

- `GET /v1/runner/application`
- `POST /v1/runner/application`
- `PATCH /v1/runner/application`
- `POST /v1/runner/application/resubmit`

Administration:

- `GET /v1/admin/runner-applications`
- `GET /v1/admin/runner-applications/:runnerId`
- `POST /v1/admin/runner-applications/:runnerId/approve`
- `POST /v1/admin/runner-applications/:runnerId/reject`
- `POST /v1/admin/runner-applications/:runnerId/suspend`

The list supports a validated approval-status filter and is capped at 100 records.

## State, roles, and authorization

- Active customers create one `PENDING`/`OFFLINE` application and initial vehicle.
- Pending or rejected applications may be corrected; only rejected applications resubmit.
- Approval requires pending state, changes `CUSTOMER` to `RUNNER`, and stays `OFFLINE`.
- Both `CUSTOMER` and `RUNNER` may use customer profile and saved-address self-service, so
  approval does not remove existing customer capabilities. `ADMIN` and `SUPER_ADMIN` are not
  included in that boundary.
- Rejection requires a reason and preserves `CUSTOMER`.
- Suspension requires approved state, forces `OFFLINE`, leaves the user account active, and
  retains `RUNNER`. Future operations must also require `ApprovedRunnerGuard`.
- Applicant reads are ownership-only. Review routes require `ADMIN` or `SUPER_ADMIN`.
- Conditional state updates return 409 for repeated, conflicting, or concurrent transitions.

## Migration and audit

`20260730120000_add_runner_review_workflow` adds `submitted_at`, `reviewed_at`,
`reviewed_by_user_id`, and `review_reason`. Existing rows receive a submission timestamp.
Review reasons are length-checked. Reviewer deletion uses `SET NULL`, preserving applications.
No sensitive identity documents or government identifiers are stored.

Atomic audit events are written for creation, resubmission, approval, rejection, and
suspension. Administrative actors are the authenticated reviewer. The existing database
trigger continues to reject audit updates and deletes.

## Tests and validation

- API unit suite: 13 tests passed.
- Complete real-PostgreSQL suite: 67 tests passed.
- Runner tests cover creation, rollback, duplicates, protected fields, ownership, editing,
  rejection/resubmission, admin authorization, roles, OFFLINE enforcement, repeated and
  simultaneous decisions, all audit events, audit immutability, and inactive users.
- Follow-up integration coverage proves approved runners can read/update their existing
  customer profile, complete saved-address CRUD, retain ownership isolation, and do not grant
  customer access to administrators. Initial applications remain customer-only.
- Prisma format, validate, generate, and fresh migration deployment passed.
- API format check, lint, typecheck, and production build passed.

## Commands

```text
docker compose config --quiet
docker compose up -d
docker compose exec -T postgres createdb -U city_runner city_runner_phase1d_test
corepack pnpm --filter @city-runner/api db:migrate:deploy
corepack pnpm --filter @city-runner/api db:format
corepack pnpm --filter @city-runner/api db:validate
corepack pnpm --filter @city-runner/api db:generate
corepack pnpm --filter @city-runner/api test
corepack pnpm --filter @city-runner/api db:test
corepack pnpm exec prettier --check services/api
corepack pnpm --filter @city-runner/api lint
corepack pnpm --filter @city-runner/api typecheck
corepack pnpm --filter @city-runner/api build
```

## Issues and fixes

Node16-compatible Prisma generation uses dynamic imports for its WASM query compiler. The
database-test command now enables Node VM module support so Jest can execute the generated
runtime without modifying generated code or weakening TypeScript. Fixture identities and
plates use random values so reruns remain independent.

## Limitations and cleanup

There are no uploads, documents, availability endpoints, tracking, orders, pricing, dispatch,
payments, maps, WebSockets, settlements, Flutter UI, or admin UI. Phase 2 was not started.

The disposable database is dropped after validation, removing immutable audit fixtures with
all other test data. Compose is stopped without deleting normal named volumes, and ports 3000,
5432, and 6379 are confirmed free.
