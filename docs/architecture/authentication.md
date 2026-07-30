# Authentication

## Boundary

The API owns authorization and internal identity. Firebase Authentication only proves an
external subject and phone number. Domain code depends on the `TokenVerifier` interface;
`FirebaseTokenVerifier` is the production adapter and tests replace it with an in-memory fake.

Firebase Admin is loaded lazily when the production verifier is first called. It uses
Application Default Credentials and resolves the project from `FIREBASE_PROJECT_ID`, or from
the standard Google Cloud project environment when the explicit value is absent.

## Request flow

1. `AuthenticationGuard` requires one well-formed Bearer token.
2. `TokenVerifier` verifies the token. The guard requires a non-empty subject of at most 128
   characters and a verified phone that normalizes to E.164.
3. `POST /v1/auth/sync` finds the `(auth_provider, auth_subject)` pair, links an exact-phone
   unlinked user, or creates an `ACTIVE` `CUSTOMER`.
4. Synchronization runs in a serializable transaction with bounded retries for uniqueness or
   serialization races.
5. Other authenticated routes resolve the linked user from PostgreSQL and reject missing,
   `SUSPENDED`, or `DELETED` users.
6. `RolesGuard` compares route metadata with the role stored in PostgreSQL. Token role claims
   are ignored.

## Security properties

- Tokens, OTPs, passwords, and Firebase credential JSON are never persisted.
- Phone, role, status, user ID, and identity linkage are never accepted from sync request data.
- The sync body is empty; unknown fields are rejected by the global validation pipe.
- API responses omit the provider, subject, audit history, and credential data.
- Authorization headers are redacted from structured logs.
- Database uniqueness protects both phone ownership and provider/subject ownership.
- A database check prevents partially populated or blank external identities.
- Authentication failures use a generic 401; ownership conflicts use controlled 409 responses
  without Firebase messages or database constraint names.

Revocation checks, logout/token storage, OTP delivery, profile editing, and client
authentication UI are deliberately outside Phase 1B.
