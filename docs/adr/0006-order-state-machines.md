# ADR 0006: Explicit order state machines

- Status: Accepted
- Date: 2026-07-30

## Decision

Represent order, stop, payment, and item lifecycle values as PostgreSQL/Prisma enums. Centralize
allowed order and stop transitions in a domain service. Operational status fields are never
accepted from public DTOs; successful transitions use conditional updates and append immutable
history in the same transaction. Invalid or concurrent transitions return 409.

## Consequences

The lifecycle is reviewable before dispatch features exist, and future controllers cannot
silently invent transitions. Adding a legitimate state path requires an explicit domain and
test change. The database protects history against update and delete.
