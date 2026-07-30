# ADR 0005: Firebase authentication boundary

- Status: Accepted
- Date: 2026-07-30

## Context

The API needs Firebase phone-authentication proof without coupling domain modules or tests to
Firebase Admin. PostgreSQL must remain authoritative for internal user status and roles.

## Decision

Use a provider-neutral `TokenVerifier` interface. A lazy Firebase Admin adapter verifies
production ID tokens using Application Default Credentials and project environment
configuration. Store only the external provider (`FIREBASE`) and subject on `users`, protected
by a composite unique index and an identity-completeness check.

Synchronize users transactionally from the verified subject and phone. New users are
`ACTIVE` `CUSTOMER`s; exact-phone unlinked users may be linked without changing their role or
status. Guards resolve authorization state from PostgreSQL, not token claims. Integration tests
use a fake verifier and real PostgreSQL.

## Consequences

- Firebase can be replaced or supplemented without renaming database columns or changing
  consumers of the verifier interface.
- Tests require neither Firebase credentials nor network access.
- API deployments must provide valid Application Default Credentials and a resolvable Firebase
  project.
- Token revocation checks and authentication client flows remain future decisions.
