# Pricing and quotes

Pricing rules are immutable once active and versioned by `(name, version)`. Only administrators
and super administrators manage them. A PostgreSQL exclusion constraint prevents overlapping
`ACTIVE` effective ranges for one currency; activation and deactivation also use conditional
transactional state changes and append an immutable audit event.

The preliminary route provider sums ordered stop-to-stop and final-destination straight-line
geography distances with PostGIS `ST_Distance`, then applies the rule's explicit route-distance
multiplier. The response and snapshot label this `POSTGIS_ESTIMATE`. It is not road routing,
does not estimate duration, and performs no Google Maps call. A later adapter can replace the
provider without changing pricing logic.

For EGP, every component uses `Decimal` and rounds half-up to two places:

```text
distance fee = max(distance - included meters, 0) / 1000 × per-kilometer fee
stops fee = max(stop count - 1, 0) × additional-stop fee
shopping fee = shopping-service fee once when any stop is PURCHASE
subtotal = base + distance + stops + shopping + waiting (waiting is zero in Phase 2)
minimum adjustment = max(minimum customer total - subtotal, 0)
service subtotal = subtotal + minimum adjustment
estimated purchase reserve = sum of server-owned PURCHASE stop estimates
amount due = service subtotal + estimated purchase reserve
```

Quote creation revalidates coverage, selects the currently effective active rule, calculates
server-owned metrics, snapshots the rule version and every component, and transitions the
order to `QUOTED` atomically. Quotes expire after 15 minutes. Retrieval reports `expired`;
confirmation transitions an expired order to terminal `EXPIRED` with history before returning 409. A valid confirmation transitions to `AWAITING_PAYMENT` and sets payment status to
`PENDING`; it creates no payment and never marks the order paid.

`OrderQuote.total` retains its historical meaning as the complete service-fee total.
`serviceSubtotal` is an explicit mapping of that value. `estimatedPurchaseReserve` is derived
from server-owned PURCHASE stop data: a stop estimate takes precedence over its item estimates,
otherwise its item estimates are summed, so estimates are never double-counted. Non-purchase
stops contribute zero. `amountDue` is the immutable customer funding requirement. All three
values use Decimal EGP half-up two-place rounding and are snapshot fields; later stop, item, or
pricing-rule edits cannot alter a quote.

Phase 2 does not requote terminal expired or cancelled orders. Quote rows are append-only.
The PostGIS route distance remains a preliminary straight-line estimate, not road routing.
