# System context

## Purpose

City Runner will coordinate customer delivery requests, runner operations, and internal
administration. Phase 0 establishes deployable application boundaries without implementing
those workflows.

## Application boundaries

- Customer mobile app: Flutter bootstrap and neutral placeholder only.
- Runner mobile app: Flutter bootstrap and neutral placeholder only.
- Operations admin: Next.js App Router bootstrap and neutral placeholder only.
- Backend API: NestJS modular-monolith process with configuration, logging, validation,
  shutdown handling, and health endpoints.
- Worker: NestJS standalone process with configuration, logging, Redis startup verification,
  and shutdown handling.
- PostgreSQL/PostGIS: future durable source of truth and spatial data platform.
- Redis: temporary operational data only.

The clients will eventually communicate with the backend API. The API owns durable access to
PostgreSQL. Both backend processes may use Redis for explicitly temporary concerns. Exact
domain interactions are deliberately undefined until product features are approved.

## Phase boundary

No authentication, orders, payments, dispatch, maps, tracking, persistence models, queues,
or real product UI exists in Phase 0. Microservices must not be introduced during the MVP.
