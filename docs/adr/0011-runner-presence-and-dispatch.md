# ADR 0011: Runner presence and dispatch

Status: accepted

## Decision

Redis stores expiring operational runner presence; PostgreSQL stores eligibility and
authoritative assignment history. Dispatch uses bounded rounds and PostGIS straight-line
geography estimates. Automatic and manual assignment share one transactional service.

## Consequences

Expired presence immediately removes dispatch eligibility, while reconciliation repairs stale
database `ONLINE` state. Redis loss cannot delete an assignment. The preliminary metric is not
road distance. Notifications, live tracking, execution, release, and reassignment are deferred.
