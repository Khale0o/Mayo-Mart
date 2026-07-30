# ADR 0002: PostgreSQL with PostGIS

- Status: Accepted
- Date: 2026-07-30

## Context

The future product is expected to require transactional business records and spatial
queries. Durable and temporary data need clear ownership.

## Decision

PostgreSQL is the future source of truth, with PostGIS available for future spatial needs.
Redis is intended for temporary operational data and must not contain the only copy of
durable business state. Phase 0 introduces containers and connection checks but no schema,
migration tool, or ORM.

## Consequences

Future persistence decisions must preserve PostgreSQL authority. Loss of Redis must not cause
loss of committed business facts.
