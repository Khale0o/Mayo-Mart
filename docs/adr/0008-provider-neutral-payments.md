# ADR 0008: Provider-neutral payments

Status: accepted

## Decision

The payment domain depends on a `PaymentProvider` interface with normalized results and safe
errors. Provider events enter an idempotent inbox and only verified normalized outcomes can
change financial state. A deterministic fake implementation is available for tests and
explicit non-production simulation; configuration validation makes FAKE impossible in
production.

## Consequences

Controllers expose no provider internals and cannot write Prisma or ledger records. A future
commercial adapter can be added without changing order/payment rules. Signed webhook transport,
provider credentials, and a real gateway are deliberately deferred.
