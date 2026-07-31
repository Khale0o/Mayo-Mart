# Order domain

Phase 2 introduces customer-owned delivery drafts without dispatch or runner execution.
Customers and approved runners use the existing customer-self-service boundary; other roles
cannot use these routes. All reads and writes scope by `customer_user_id`, returning 404 for
another customer's identifier.

```mermaid
erDiagram
    CustomerProfile ||--o{ Order : owns
    User ||--o{ Order : requests
    Address o|--o{ Order : "snapshot source"
    Order ||--|{ OrderStop : contains
    OrderStop ||--o{ StopItem : requests
    Order ||--o{ OrderQuote : prices
    Order ||--|{ OrderStatusHistory : records
    PricingRule ||--o{ OrderQuote : applies
```

A draft has one through three normalized, contiguous stops. Its initial payment status is
`NOT_REQUIRED`; quoting alone does not change that value. The delivery address and every
stop must be covered by an active service zone using `ST_Covers`, including boundary points.
Saved-address ownership is checked and its fields are copied; later address edits or deletion
do not alter the order snapshot. Draft replacement of destination, stops, and items is one
transaction. Request DTOs reject ownership, status, payment, actual-amount, total, and route
metric fields.

```mermaid
stateDiagram-v2
    DRAFT --> QUOTED: quote
    DRAFT --> CANCELLED
    QUOTED --> AWAITING_PAYMENT: confirm
    QUOTED --> EXPIRED
    QUOTED --> CANCELLED
    AWAITING_PAYMENT --> PAYMENT_CONFIRMED: verified capture
    AWAITING_PAYMENT --> CANCELLED
    PAYMENT_CONFIRMED --> SEARCHING_FOR_RUNNER: outbox dispatch
    SEARCHING_FOR_RUNNER --> ASSIGNED: atomic assignment
    ASSIGNED --> IN_PROGRESS
    IN_PROGRESS --> OUT_FOR_DELIVERY
    OUT_FOR_DELIVERY --> DELIVERED
    DELIVERED --> SETTLED
    DELIVERED --> DISPUTED
    SETTLED --> DISPUTED
    DISPUTED --> REFUND_PENDING
    REFUND_PENDING --> PARTIALLY_REFUNDED
    REFUND_PENDING --> REFUNDED
    PARTIALLY_REFUNDED --> REFUNDED
```

Quote confirmation changes the order from `QUOTED` to `AWAITING_PAYMENT` and changes
`paymentStatus` from `NOT_REQUIRED` to `PENDING` in the same transaction. It never marks an
order paid. Only a verified provider result can atomically produce
`AWAITING_PAYMENT -> PAYMENT_CONFIRMED`, `paymentStatus=PAID`, history, and a capture journal.
The same transaction writes a safe `ORDER_PAYMENT_CONFIRMED` outbox event. The worker
idempotently moves the paid order to `SEARCHING_FOR_RUNNER`; automatic or manual assignment
then moves it to `ASSIGNED`.
Refund outcomes use `REFUND_PENDING`, `PARTIALLY_REFUNDED`, and `REFUNDED`; there is no
arbitrary transition endpoint. Every transition uses a conditional update and appends history
in the same transaction.
