# ADR 0007: Versioned pricing and replaceable route metrics

- Status: Accepted
- Date: 2026-07-30

## Decision

Persist versioned, effective-dated pricing rules and immutable quote snapshots. Prevent
overlapping active currency periods with a database exclusion constraint. Calculate prices
with decimal half-up currency rounding. Obtain distance through a `RouteMetricsProvider`;
Phase 2 supplies a server-owned PostGIS straight-line estimator labeled `POSTGIS_ESTIMATE`.

## Consequences

Historical quotes remain explainable when later rules change. Activation is concurrency-safe.
The estimator is deterministic and network-free but is not a road-distance promise. A future
Google Routes adapter may replace it without coupling pricing to an external SDK.
