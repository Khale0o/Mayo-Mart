# Double-entry ledger

The Phase 3A ledger is append-only and is the financial source of truth; there is no mutable
wallet balance. Accounts are resolved transactionally per currency and protected by unique
code/currency:

| Account                     | Type      | Normal balance |
| --------------------------- | --------- | -------------- |
| `PAYMENT_PROVIDER_CLEARING` | Asset     | Debit          |
| `CUSTOMER_FUNDS_HELD`       | Liability | Credit         |

A captured payment debits provider clearing and credits customer funds held. A successful
pre-revenue refund debits customer funds held and credits provider clearing. Phase 3A creates
no revenue, runner-payable, commission, tax, expense, or settlement account.

Each journal has a unique source type/reference and one currency. Postings are positive Decimal
amounts, use debit or credit direction, and must use same-currency accounts. A deferred
constraint trigger rejects an unbalanced journal at transaction commit. Database triggers
reject journal/posting updates and deletes. Payment/refund state changes and their journals are
committed in the same serializable transaction, making duplicate source posting impossible.
