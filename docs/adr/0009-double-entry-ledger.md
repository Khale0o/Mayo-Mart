# ADR 0009: Immutable double-entry ledger

Status: accepted

## Decision

Financial effects are represented by append-only journals and positive debit/credit postings,
not mutable balances. Unique source references provide idempotency; deferred database
enforcement requires exact balance and matching currencies. Phase 3A recognizes only provider
clearing and customer funds held.

## Consequences

Capture and refund state changes share a transaction with their journal. Historical accounting
cannot be edited or deleted. Revenue recognition, runner payables, commission, tax, settlement,
and their reversals require later reviewed phases.
