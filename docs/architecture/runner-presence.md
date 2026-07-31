# Runner presence

PostgreSQL owns user status, runner approval, operational availability, active vehicles,
service-zone association, and assignments. Redis owns only short-lived operational presence:
runner/profile ID, coordinates, zone, location/heartbeat timestamps, optional accuracy, and a
generation number.

```mermaid
stateDiagram-v2
  OFFLINE --> ONLINE: covered location + active vehicle
  ONLINE --> ONLINE: heartbeat refreshes TTL
  ONLINE --> BUSY: atomic assignment
  ONLINE --> OFFLINE: runner request
  ONLINE --> OFFLINE: stale reconciliation
  BUSY --> BUSY: heartbeat
```

The default heartbeat interval is 30 seconds and presence TTL is 90 seconds. Locations may be
at most 120 seconds old or 30 seconds in the future. All values are configuration-driven.
`ST_Covers` accepts service-zone boundary points and determines the zone server-side.

Database `ONLINE` is never sufficient for dispatch: selection and assignment also require a
live Redis key. Heartbeats atomically reject older location timestamps. Reconciliation sets
stale `ONLINE` profiles to `OFFLINE`. A `BUSY` runner with an active PostgreSQL assignment
cannot go offline. Exact presence is not exposed to customer APIs.
