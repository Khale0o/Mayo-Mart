# Modular monolith

The backend starts as one NestJS API codebase organized into domain modules as domains are
approved. It is a modular monolith: module boundaries should be explicit, but deployment and
data ownership remain unified during the MVP.

Microservices must not be introduced during the MVP. Premature process boundaries would add
distributed failure handling, observability, deployment, and data-consistency costs before
product workflows are known. The standalone worker is an operational process for future
background execution, not a separately owned business service.

PostgreSQL is the future source of truth. Redis may hold temporary operational state, caches,
or coordination data only; data that must survive Redis loss belongs in PostgreSQL.

Phase 0 creates no domain modules. Future modules should depend on stable application
interfaces and keep framework or infrastructure code at their edges without introducing
unnecessary abstraction.
