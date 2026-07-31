# ADR 0010: Transactional outbox

Status: accepted

## Decision

Durable domain events are written in the originating PostgreSQL transaction. The standalone
worker claims and publishes them to BullMQ with deterministic job IDs, stale-lock recovery,
bounded attempts, and idempotent consumers. Payment transactions never publish directly to
Redis.

## Consequences

Delivery is at least once, not exactly once. Processed rows remain durable. Duplicate
publication is harmless because dispatch runs, rounds, history, and assignments have database
and conditional idempotency. Historical paid-order recovery requires an explicit reviewed
reconciliation operation.
