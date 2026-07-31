# Transactional outbox

Successful payment capture writes `ORDER_PAYMENT_CONFIRMED` to `outbox_events` in the same
serializable PostgreSQL transaction as payment success, `PAYMENT_CONFIRMED`, status history,
and the balanced capture journal. The safe payload contains only `orderId`. Payment code never
connects to Redis or BullMQ.

```mermaid
flowchart LR
  Provider[Verified payment event] --> Tx[PostgreSQL transaction]
  Tx --> Payment[Payment + PAID]
  Tx --> History[Order history]
  Tx --> Ledger[Capture journal]
  Tx --> Outbox[ORDER_PAYMENT_CONFIRMED]
  Outbox --> Publisher[Worker outbox publisher]
  Publisher --> Queue[BullMQ dispatch-start]
  Queue --> Dispatch[Idempotent dispatch processor]
```

The worker claims rows with `FOR UPDATE SKIP LOCKED`, recovers stale `PROCESSING` locks,
increments attempts, and marks a row `PROCESSED` only after queue publication. Publication uses
deterministic job ID `dispatch-start-<orderId>`. A crash after publication but before
acknowledgement can republish; database uniqueness and conditional transitions make consumers
idempotent. Bounded backoff ultimately retains a durable `FAILED` row with a safe error code.
Processed rows are not deleted.

The migration does not synthesize events for historical paid orders. A deployment with
pre-existing `PAYMENT_CONFIRMED/PAID` orders needs an explicit reconciliation command that
inserts the same deduplication key after operational review; the clean development database had
no such rows.
