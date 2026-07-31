# Dispatch and assignment

Phase 3B uses one durable active dispatch run per order, round-scoped offers, and
append-preserving assignment records.

```mermaid
erDiagram
  Order ||--o{ DispatchRun : dispatches
  DispatchRun ||--o{ DispatchOffer : proposes
  RunnerProfile ||--o{ DispatchOffer : receives
  Order ||--o{ OrderAssignment : history
  RunnerProfile ||--o{ OrderAssignment : accepts
  DispatchOffer o|--o| OrderAssignment : accepted-by
```

```mermaid
stateDiagram-v2
  PAYMENT_CONFIRMED --> SEARCHING_FOR_RUNNER: dispatch start
  SEARCHING_FOR_RUNNER --> ASSIGNED: automatic or manual assignment
```

Eligible candidates require an active RUNNER user, approved profile, PostgreSQL `ONLINE`,
fresh Redis presence, active vehicle, compatible active service zone, and no active assignment.
Candidates are ranked from fresh presence to the first operational stop using PostGIS geography
distance. The metric is `DISPATCH_POSTGIS_ESTIMATE`; it is not road routing.

Radius, expansion, offers per round, offer TTL, maximum rounds, and retry delay are
configuration-driven. The worker creates a bounded offer set, schedules deterministic
expiration and next-round jobs, and excludes runners already offered during that run. Offers
are polled because notifications are not implemented.

Acceptance and manual assignment share one serializable boundary. It creates one active
assignment, accepts/cancels offers, marks the run assigned, changes the runner to `BUSY`, sets
the order runner, transitions to `ASSIGNED`, and appends history/audit. Partial unique indexes
enforce one active assignment per order and per runner. PostgreSQL remains authoritative if
Redis becomes unavailable.

After bounded rounds, the run becomes `MANUAL_REVIEW`; the paid order remains
`SEARCHING_FOR_RUNNER`. No cancellation, failure, or refund is automatic. Manual retry creates
a new run while preserving the old run. Execution, release, reassignment, customer live
tracking, notifications, and navigation begin no earlier than Phase 3C.
