# ADR 0001: Begin with a modular monolith

- Status: Accepted
- Date: 2026-07-30

## Context

The product domains and operating load are not yet proven. Distributed services would create
coordination and consistency costs before there is evidence that independent deployment is
needed.

## Decision

The backend starts as a NestJS modular monolith. Domain modules may be introduced after
Phase 0, but microservices must not be introduced during the MVP. The worker is a companion
runtime for background execution, not an independently owned business service.

## Consequences

The system has one durable business-data authority and simpler local operation. Module
boundaries must still be maintained so future architecture decisions remain possible.
