# Customer V1 order lifecycles

## Principles

- Marketplace orders and custom errands use separate transition matrices selected by an
  immutable `orderType`; a marketplace order never enters a custom-stop state by accident.
- PostgreSQL is authoritative. Every trusted transition uses a conditional write and appends
  immutable history in the same transaction.
- Payment status, merchant status, fulfilment status, and notification delivery are related but
  not interchangeable. A client never submits an authoritative status or timestamp.
- Customer-visible Arabic copy is mapped from a stable state/reason code; internal enum names are
  never shown.
- Retried commands are idempotent. Invalid, stale, unauthorized, or skipped transitions fail
  clearly.
- Cancellation and refund eligibility are policy decisions evaluated server-side from state,
  payment, actor, timing, and operational facts.

## A. Marketplace merchant orders

### Transition graph

```mermaid
stateDiagram-v2
  DRAFT --> PRICED
  DRAFT --> CUSTOMER_CANCELLED
  PRICED --> AWAITING_PAYMENT: online payment selected
  PRICED --> PLACED: COD staging selected
  PRICED --> CUSTOMER_CANCELLED
  AWAITING_PAYMENT --> PLACED: verified payment
  AWAITING_PAYMENT --> PAYMENT_FAILED
  AWAITING_PAYMENT --> CUSTOMER_CANCELLED
  PAYMENT_FAILED --> AWAITING_PAYMENT: retry
  PAYMENT_FAILED --> CUSTOMER_CANCELLED
  PLACED --> AWAITING_MERCHANT_CONFIRMATION
  PLACED --> CUSTOMER_CANCELLED
  PLACED --> SYSTEM_CANCELLED
  AWAITING_MERCHANT_CONFIRMATION --> MERCHANT_ACCEPTED
  AWAITING_MERCHANT_CONFIRMATION --> MERCHANT_REJECTED
  AWAITING_MERCHANT_CONFIRMATION --> CUSTOMER_CANCELLED
  AWAITING_MERCHANT_CONFIRMATION --> SYSTEM_CANCELLED
  MERCHANT_ACCEPTED --> PREPARING
  MERCHANT_ACCEPTED --> MERCHANT_CANCELLED
  MERCHANT_ACCEPTED --> SYSTEM_CANCELLED
  PREPARING --> READY_FOR_PICKUP
  PREPARING --> MERCHANT_CANCELLED
  PREPARING --> SYSTEM_CANCELLED
  READY_FOR_PICKUP --> RUNNER_ASSIGNMENT_PENDING
  READY_FOR_PICKUP --> MERCHANT_CANCELLED
  READY_FOR_PICKUP --> SYSTEM_CANCELLED
  RUNNER_ASSIGNMENT_PENDING --> RUNNER_ASSIGNED
  RUNNER_ASSIGNMENT_PENDING --> RUNNER_UNAVAILABLE
  RUNNER_ASSIGNMENT_PENDING --> MERCHANT_CANCELLED
  RUNNER_ASSIGNMENT_PENDING --> SYSTEM_CANCELLED
  RUNNER_UNAVAILABLE --> RUNNER_ASSIGNMENT_PENDING: approved retry
  RUNNER_UNAVAILABLE --> MERCHANT_CANCELLED
  RUNNER_UNAVAILABLE --> SYSTEM_CANCELLED
  RUNNER_ASSIGNED --> PICKED_UP
  RUNNER_ASSIGNED --> SYSTEM_CANCELLED: controlled exception
  PICKED_UP --> ON_THE_WAY
  PICKED_UP --> SYSTEM_CANCELLED: controlled exception
  ON_THE_WAY --> DELIVERED
  ON_THE_WAY --> SYSTEM_CANCELLED: controlled exception
  MERCHANT_REJECTED --> REFUND_PENDING: captured funds
  CUSTOMER_CANCELLED --> REFUND_PENDING: captured funds
  MERCHANT_CANCELLED --> REFUND_PENDING: captured funds
  SYSTEM_CANCELLED --> REFUND_PENDING: captured funds
  REFUND_PENDING --> REFUNDED
```

For rejection/cancellation with no captured funds, the negative state itself is terminal. With
captured funds it must proceed to `REFUND_PENDING`; it is not treated as financially complete
until `REFUNDED`.

### State contract

| State | Meaning | Allowed actor | Allowed next states | Arabic label | Customer notification | Timestamp | Cancellation allowed? | Payment/refund action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `DRAFT` | Server-backed or local-recoverable cart/order draft before an authoritative price. | Customer via trusted API | `PRICED`, `CUSTOMER_CANCELLED` | **لسه بنجهز طلبك** | None | `createdAt` | Yes, discard/cancel | None |
| `PRICED` | Server validated branch, catalog snapshot, coverage, fees, and total for a bounded validity window. | Pricing service | `AWAITING_PAYMENT`, `PLACED`, `CUSTOMER_CANCELLED` | **راجع طلبك والسعر** | None | `pricedAt`, `priceExpiresAt` | Yes | COD creates a pending-collection record; online starts trusted payment |
| `AWAITING_PAYMENT` | Online payment is required and no verified success exists. | Customer/payment service | `PLACED`, `PAYMENT_FAILED`, `CUSTOMER_CANCELLED` | **مستنيين إتمام الدفع** | Payment action reminder only | `paymentStartedAt` | Yes before capture | Create/confirm provider intent; never client-mark paid |
| `PAYMENT_FAILED` | A safe verified failure left the order unpaid. Recoverable, not terminal unless customer abandons. | Payment service | `AWAITING_PAYMENT`, `CUSTOMER_CANCELLED` | **الدفع مكملش** | Failure and retry guidance | `paymentFailedAt` | Yes | Retry with new/valid idempotency key; no refund without capture |
| `PLACED` | Customer confirmed an idempotent order; payment is verified or COD is staged. | Checkout service | `AWAITING_MERCHANT_CONFIRMATION`, `CUSTOMER_CANCELLED`, `SYSTEM_CANCELLED` | **طلبك اتسجل** | Placement confirmation | `placedAt` | Yes until merchant acceptance | Preserve paid/COD status; refund if a captured order cancels |
| `AWAITING_MERCHANT_CONFIRMATION` | Branch must accept or reject within an operational window. | System then Merchant | `MERCHANT_ACCEPTED`, `MERCHANT_REJECTED`, `CUSTOMER_CANCELLED`, `SYSTEM_CANCELLED` | **مستنيين تأكيد المحل** | Timeout/rejection only; avoid noisy polling notifications | `merchantConfirmationRequestedAt` | Yes under configured cutoff | Captured funds remain held; rejection may require refund |
| `MERCHANT_ACCEPTED` | Branch accepted the exact item/price snapshot. | Authorized Merchant actor | `PREPARING`, `MERCHANT_CANCELLED`, `SYSTEM_CANCELLED` | **المحل أكد طلبك** | Acceptance | `merchantAcceptedAt` | No automatic customer cancel; support request only | Preserve payment; cancellation after capture requires refund |
| `PREPARING` | Branch is preparing or picking the accepted order. | Authorized Merchant actor | `READY_FOR_PICKUP`, `MERCHANT_CANCELLED`, `SYSTEM_CANCELLED` | **طلبك بيتجهز** | Optional meaningful progress update | `preparingAt` | No automatic customer cancel | Preserve; exceptional cancellation may require refund |
| `READY_FOR_PICKUP` | Merchant has completed preparation and handoff can begin. | Authorized Merchant actor | `RUNNER_ASSIGNMENT_PENDING`, `MERCHANT_CANCELLED`, `SYSTEM_CANCELLED` | **طلبك جاهز للاستلام** | Ready notification | `readyForPickupAt` | No automatic customer cancel | Preserve; cancellation policy/refund applies |
| `RUNNER_ASSIGNMENT_PENDING` | Trusted dispatch is finding an eligible Runner after readiness. | Dispatch system | `RUNNER_ASSIGNED`, `RUNNER_UNAVAILABLE`, `MERCHANT_CANCELLED`, `SYSTEM_CANCELLED` | **بندور على مندوب** | Only on material delay/failure | `runnerSearchStartedAt` | No automatic customer cancel | Preserve payment/COD; no duplicate dispatch run |
| `RUNNER_UNAVAILABLE` | Bounded dispatch exhausted the approved attempt policy. Recoverable by reviewed retry. | Dispatch/Admin | `RUNNER_ASSIGNMENT_PENDING`, `MERCHANT_CANCELLED`, `SYSTEM_CANCELLED` | **مفيش مندوب متاح دلوقتي** | Failure plus next action | `runnerUnavailableAt` | Support-controlled | Retry bounded dispatch or cancel/refund according to payment |
| `RUNNER_ASSIGNED` | Exactly one active assignment exists and a safe Runner summary may be shown. | Dispatch transaction | `PICKED_UP`, `SYSTEM_CANCELLED` | **المندوب استلم المهمة** | Assignment update | `runnerAssignedAt` | No automatic customer cancel | Preserve; exceptional cancellation is audited |
| `PICKED_UP` | Assigned Runner received the sealed/approved order from the branch. | Assigned approved Runner | `ON_THE_WAY`, `SYSTEM_CANCELLED` | **المندوب استلم الطلب** | Pickup update | `pickedUpAt` | No | COD remains uncollected until defined handoff; online unchanged |
| `ON_THE_WAY` | Runner is travelling from merchant to the customer address. | Assigned approved Runner | `DELIVERED`, `SYSTEM_CANCELLED` | **طلبك في الطريق** | On-the-way update | `onTheWayAt` | No | Preserve; failed delivery policy is Phase 2 dependency |
| `DELIVERED` | Customer delivery is completed and fulfilment is terminal. | Assigned Runner through trusted completion | None | **طلبك وصل** | Completion and rating prompt | `deliveredAt` | No | COD collection/reconciliation or captured-payment settlement remains separate |
| `MERCHANT_REJECTED` | Merchant rejected before preparation with a controlled reason. | Authorized Merchant actor | `REFUND_PENDING` when captured; otherwise none | **المحل مقدرش يقبل الطلب** | Required with safe reason/recovery | `merchantRejectedAt` | Already terminated | Void/cancel pending intent or refund captured funds |
| `CUSTOMER_CANCELLED` | Customer cancellation succeeded within policy. | Customer through trusted command | `REFUND_PENDING` when captured; otherwise none | **إنت لغيت الطلب** | Cancellation confirmation | `customerCancelledAt` | Already terminated | Void pending payment; refund captured amount when required |
| `MERCHANT_CANCELLED` | Merchant cancelled after acceptance under a controlled reason. | Authorized Merchant/Admin | `REFUND_PENDING` when captured; otherwise none | **المحل اعتذر عن الطلب** | Required with support guidance | `merchantCancelledAt` | Already terminated | Refund captured funds; close COD obligation |
| `SYSTEM_CANCELLED` | Trusted operations cancelled due to an unrecoverable safety/availability/integrity condition. | System or authorized Admin | `REFUND_PENDING` when captured; otherwise none | **الطلب اتلغى** | Required with safe reason/support | `systemCancelledAt` | Already terminated | Refund/void based on authoritative payment state |
| `REFUND_PENDING` | A captured amount must be returned; fulfilment is stopped but finance is incomplete. | Refund service/Admin | `REFUNDED` | **جاري إرجاع المبلغ** | Creation and material delay | `refundPendingAt` | No | Idempotent provider refund; failures remain pending for controlled retry |
| `REFUNDED` | Required refund is verified complete; terminal. | Verified payment event | None | **المبلغ رجع** | Refund confirmation | `refundedAt` | No | Record verified refund and immutable financial effects once |

## B. Custom errand orders

Custom errands preserve ordered-stop execution but do not inherit merchant preparation states.

```mermaid
stateDiagram-v2
  DRAFT --> PRICED
  DRAFT --> CUSTOMER_CANCELLED
  PRICED --> AWAITING_PAYMENT
  PRICED --> PLACED: approved COD staging
  PRICED --> CUSTOMER_CANCELLED
  AWAITING_PAYMENT --> PLACED
  AWAITING_PAYMENT --> PAYMENT_FAILED
  AWAITING_PAYMENT --> CUSTOMER_CANCELLED
  PAYMENT_FAILED --> AWAITING_PAYMENT
  PAYMENT_FAILED --> CUSTOMER_CANCELLED
  PLACED --> RUNNER_ASSIGNMENT_PENDING
  PLACED --> CUSTOMER_CANCELLED
  PLACED --> SYSTEM_CANCELLED
  RUNNER_ASSIGNMENT_PENDING --> RUNNER_ASSIGNED
  RUNNER_ASSIGNMENT_PENDING --> RUNNER_UNAVAILABLE
  RUNNER_ASSIGNMENT_PENDING --> CUSTOMER_CANCELLED
  RUNNER_ASSIGNMENT_PENDING --> SYSTEM_CANCELLED
  RUNNER_UNAVAILABLE --> RUNNER_ASSIGNMENT_PENDING
  RUNNER_UNAVAILABLE --> CUSTOMER_CANCELLED
  RUNNER_UNAVAILABLE --> SYSTEM_CANCELLED
  RUNNER_ASSIGNED --> IN_PROGRESS
  RUNNER_ASSIGNED --> CUSTOMER_CANCELLED: pre-start policy only
  RUNNER_ASSIGNED --> SYSTEM_CANCELLED
  IN_PROGRESS --> COMPLETED
  IN_PROGRESS --> SYSTEM_CANCELLED: controlled exception
  CUSTOMER_CANCELLED --> REFUND_PENDING: captured funds
  SYSTEM_CANCELLED --> REFUND_PENDING: captured funds
  RUNNER_UNAVAILABLE --> REFUND_PENDING: cancelled with captured funds
  REFUND_PENDING --> REFUNDED
```

| State | Meaning | Allowed actor | Allowed next states | Arabic label | Customer notification | Timestamp | Cancellation allowed? | Payment/refund action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `DRAFT` | One-to-three-stop errand draft. | Customer | `PRICED`, `CUSTOMER_CANCELLED` | **بنجهز تفاصيل المشوار** | None | `createdAt` | Yes | None |
| `PRICED` | Server-owned errand quote is valid for a bounded window. | Pricing service | `AWAITING_PAYMENT`, `PLACED`, `CUSTOMER_CANCELLED` | **راجع تكلفة المشوار** | None | `pricedAt`, `priceExpiresAt` | Yes | Start approved payment or COD staging |
| `AWAITING_PAYMENT` | Online payment is awaiting verified success. | Customer/payment service | `PLACED`, `PAYMENT_FAILED`, `CUSTOMER_CANCELLED` | **مستنيين إتمام الدفع** | Action reminder | `paymentStartedAt` | Yes before capture | Trusted payment intent |
| `PAYMENT_FAILED` | Payment failed safely and can be retried. | Payment service | `AWAITING_PAYMENT`, `CUSTOMER_CANCELLED` | **الدفع مكملش** | Failure/retry | `paymentFailedAt` | Yes | Retry; no refund without capture |
| `PLACED` | Customer confirmed the errand and funding/COD policy is valid. | Checkout service | `RUNNER_ASSIGNMENT_PENDING`, `CUSTOMER_CANCELLED`, `SYSTEM_CANCELLED` | **المشوار اتسجل** | Placement | `placedAt` | Yes before dispatch begins | Preserve payment state |
| `RUNNER_ASSIGNMENT_PENDING` | Bounded dispatch is searching. | Dispatch system | `RUNNER_ASSIGNED`, `RUNNER_UNAVAILABLE`, `CUSTOMER_CANCELLED`, `SYSTEM_CANCELLED` | **بندور على مندوب** | Delay/failure only | `runnerSearchStartedAt` | Yes under pre-assignment policy | Refund on captured cancellation |
| `RUNNER_UNAVAILABLE` | No eligible Runner after bounded attempts; recoverable. | Dispatch/Admin | `RUNNER_ASSIGNMENT_PENDING`, `CUSTOMER_CANCELLED`, `SYSTEM_CANCELLED`, `REFUND_PENDING` when cancellation is finalized with captured funds | **مفيش مندوب متاح دلوقتي** | Required | `runnerUnavailableAt` | Yes | Retry or cancel/refund |
| `RUNNER_ASSIGNED` | One approved Runner owns the active assignment. | Dispatch transaction | `IN_PROGRESS`, `CUSTOMER_CANCELLED`, `SYSTEM_CANCELLED` | **اتحدد مندوب للمشوار** | Assignment | `runnerAssignedAt` | Only before start and policy cutoff | Refund if captured cancellation succeeds |
| `IN_PROGRESS` | Runner started and executes stops strictly in sequence. | Assigned approved Runner | `COMPLETED`, `SYSTEM_CANCELLED` | **المشوار شغال** | Start and meaningful stop progress | `executionStartedAt` | No self-service cancellation | Preserve; exceptional resolution is audited |
| `COMPLETED` | Every stop is complete, assignment released, and order terminal. | Assigned Runner through trusted completion | None | **المشوار اكتمل** | Completion/rating prompt | `completedAt` | No | COD/settlement remains separate |
| `CUSTOMER_CANCELLED` | Valid customer cancellation completed. | Customer | `REFUND_PENDING` when captured; otherwise none | **إنت لغيت المشوار** | Confirmation | `customerCancelledAt` | Already terminated | Void/refund as applicable |
| `SYSTEM_CANCELLED` | Controlled system/operations cancellation. | System/Admin | `REFUND_PENDING` when captured; otherwise none | **المشوار اتلغى** | Required with support | `systemCancelledAt` | Already terminated | Void/refund as applicable |
| `REFUND_PENDING` | Captured funds are awaiting verified return. | Refund service/Admin | `REFUNDED` | **جاري إرجاع المبلغ** | Creation/delay | `refundPendingAt` | No | Idempotent trusted refund |
| `REFUNDED` | Refund verified complete; terminal. | Verified payment event | None | **المبلغ رجع** | Confirmation | `refundedAt` | No | Immutable refund effect once |

### Stop execution

Each custom-errand stop keeps a separate immutable sequence and state:

```text
PENDING → ARRIVED → COMPLETED
```

Only the assigned active Runner may perform the exact next action. A later stop cannot start
until the current stop is `COMPLETED`; arrival precedes completion; duplicate identical commands
preserve the first server timestamp/history; order `COMPLETED` requires all stops complete.

## Payment substate

Order state never substitutes for payment state. Phase 2 should define at least:

- online: `NOT_STARTED`, `PENDING`, `AUTHORIZED`, `PAID`, `FAILED`, `REFUND_PENDING`,
  `PARTIALLY_REFUNDED`, `REFUNDED`;
- COD staging: `COD_SELECTED`, `PENDING_COLLECTION`, `COLLECTED`, `COLLECTION_FAILED`,
  `RECONCILIATION_PENDING`, `RECONCILED`, `WAIVED`.

COD substates are a required design, not verified existing functionality. Customer and merchant
order transitions must consult trusted payment state before cancellation/refund completion.

## Compatibility and migration from the existing workflow

The current enum contains `DRAFT`, `QUOTED`, `AWAITING_PAYMENT`, `PAYMENT_CONFIRMED`,
`SEARCHING_FOR_RUNNER`, `ASSIGNED`, `IN_PROGRESS`, `COMPLETED`, `OUT_FOR_DELIVERY`, `DELIVERED`,
and broad negative/financial states. Existing records and history must be preserved.

Recommended Phase 2 approach:

1. Add immutable `orderType` (`CUSTOM_ERRAND` or `MARKETPLACE`) and backfill all existing orders
   as `CUSTOM_ERRAND`; do not reinterpret historical data as merchant orders.
2. Add marketplace merchant/branch/cart/catalog snapshot relations additively.
3. Introduce the canonical V1 state vocabulary and a compatibility mapper:

   | Existing state | Custom-errand interpretation | Marketplace interpretation |
   | --- | --- | --- |
   | `QUOTED` | `PRICED` | Not applicable to historical records |
   | `PAYMENT_CONFIRMED` | `PLACED` funding milestone | Future internal payment event, then `PLACED` |
   | `SEARCHING_FOR_RUNNER` | `RUNNER_ASSIGNMENT_PENDING` | `RUNNER_ASSIGNMENT_PENDING` only after `READY_FOR_PICKUP` |
   | `ASSIGNED` | `RUNNER_ASSIGNED` | `RUNNER_ASSIGNED` |
   | `IN_PROGRESS` | `IN_PROGRESS` | Split into `PICKED_UP`/`ON_THE_WAY` for marketplace |
   | `COMPLETED` | `COMPLETED` | Map new deliveries to `DELIVERED`; do not rewrite old history |
   | `OUT_FOR_DELIVERY` | Legacy-only compatibility | `ON_THE_WAY` |
   | `DELIVERED` | Legacy terminal compatibility | `DELIVERED` |
   | `CANCELLED` | Split by trusted actor/reason for new writes | Split into customer/merchant/system states |
   | `FAILED` | Trusted legacy failure reason | Map new failures to a specific recoverable or cancellation state |
   | `EXPIRED` | Quote-expiry outcome requiring reprice | Price expiry, not a fulfilled order terminal |

4. Keep an API compatibility serializer during migration; new clients receive canonical states
   and older clients receive only safely mappable legacy values for a bounded support window.
5. Preserve original history rows and add one audited migration marker per transformed current
   state if physical enum conversion is required. Never update/delete immutable history in place.
6. Update dispatch so marketplace search begins only after `READY_FOR_PICKUP`; custom errands
   continue after trusted placement/payment.
7. Expand conditional-transition and concurrency tests before enabling marketplace writes.

No schema or migration is implemented in this documentation phase.

## Dead-end validation

- Every non-terminal positive or negative state above has at least one valid next state.
- `PAYMENT_FAILED` and `RUNNER_UNAVAILABLE` are explicitly recoverable.
- Cancellation/rejection states are terminal only when no captured funds exist; otherwise they
  must exit through `REFUND_PENDING → REFUNDED`.
- `REFUND_PENDING` remains actionable through idempotent retry until verified completion.
- `DELIVERED`, `COMPLETED`, and `REFUNDED` are terminal.
