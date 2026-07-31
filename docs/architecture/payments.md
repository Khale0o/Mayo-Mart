# Payments

Phase 3A owns a provider-neutral payment boundary. Domain code uses normalized create, inspect,
cancel, refund, and verified-event operations and has no commercial gateway SDK dependency.
Amounts, currency, provider references, payment status, order status, and ledger data are
server-owned.

Customer or approved-runner self-service may create one active payment intent for an owned
`AWAITING_PAYMENT` order whose payment status is `PENDING`. `Idempotency-Key` is scoped to the
customer: the same key and fingerprint returns the original intent; conflicting reuse returns 409. The amount and currency always come from the confirmed quote's immutable `amountDue`.
Intent creation does not mark an order paid.

A verified successful provider event atomically:

- marks the intent `SUCCEEDED`;
- sets the order payment status to `PAID`;
- transitions `AWAITING_PAYMENT -> PAYMENT_CONFIRMED` with history;
- posts one balanced capture journal; and
- marks the provider inbox event processed.

Failure leaves the order awaiting payment and creates no journal. `PROCESSING` and
`REQUIRES_ACTION` are non-paid states. An unpaid intent can be cancelled without cancelling the
order; cancelled and failed intents permit an explicit retry.

Finance, admin, and super-admin roles can request refunds. Pending and processing refunds
reserve capacity, so successful plus reserved refunds cannot exceed the capture. Partial and
full success update payment/order states, history, audit records, and one refund journal in one
transaction. Verified asynchronous refund outcomes use the same provider-event inbox;
duplicate delivery cannot repeat state, history, audit, or ledger effects. Failure stores only
a safe code and posts nothing.

## Local fake provider

Fake payments are simulations, not real payments. They require:

```dotenv
NODE_ENV=development
PAYMENT_PROVIDER=FAKE
PAYMENT_FAKE_SIMULATOR_ENABLED=true
```

Create an intent through the customer endpoint, then POST `SUCCESS`, `FAILURE`, `PROCESSING`, or
`REQUIRES_ACTION` to `/v1/customer/orders/:orderId/payment/simulate`. The route remains
ownership-protected and all outcomes pass through provider verification and the idempotent
event inbox. Refund keys beginning `fail-` or `processing-` deterministically simulate those
outcomes. Production startup rejects either FAKE selection or simulator enablement.

No card number, CVV, OTP, credential, authorization token, or raw provider failure is accepted
or stored. Real gateway integration and signed webhook transport are future work.
