# MVP scope

## Phase 0 scope

Phase 0 includes:

- monorepo and workspace tooling;
- compilable Flutter, Next.js, and NestJS application foundations;
- shared lint, formatting, and TypeScript configurations;
- local PostgreSQL/PostGIS and Redis containers;
- API liveness/readiness and worker startup verification;
- architecture decisions and development documentation.

## Explicit exclusions

Business features are intentionally excluded from Phase 0. There is no authentication,
customer or runner onboarding, order flow, payment integration, maps, dispatch, live
tracking, WebSockets, queues, persistence layer, or product dashboard.

The MVP backend remains a modular monolith. Microservices are prohibited during MVP delivery
unless a new architecture decision explicitly supersedes this constraint after the MVP.
