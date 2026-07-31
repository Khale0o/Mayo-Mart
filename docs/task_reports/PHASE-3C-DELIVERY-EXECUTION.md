# Phase 3C: Delivery execution

## Phase 3C-A1 database and state-machine foundation

Migration `20260731120000_phase3c_a1_delivery_execution_foundation` adds the additive order
`COMPLETED` state, order execution/completion timestamps, execution timestamp checks, and
append-only stop status history. Existing order, stop, payment, and dispatch states remain
unchanged.

The pure `ExecutionStateService` implements:

- `ASSIGNED → IN_PROGRESS → COMPLETED`
- `PENDING → ARRIVED → COMPLETED` for each stop
- active-assignment and in-progress-order requirements
- strict stop sequencing
- safe replay of identical transitions without replacing original timestamps or history
- order completion only after every stop is complete

No controller, endpoint, worker, payment, dispatch, UI, tracking, mapping, earnings, settlement,
cancellation, or reassignment behavior was added.

Focused validation: Prisma format/generate passed; execution-state unit tests passed (9/9);
changed-file formatting, API lint, strict typecheck, and production build passed.

## Phase 3C-A2 runner HTTP boundary

The authenticated, approved-runner active-order controller now exposes explicit start, stop
arrival, stop completion, and order completion actions. The service resolves only the caller's
active assignment and matching assigned order, delegates every decision to the A1 state
machine, and persists the conditional state change plus immutable history in one serializable
transaction. Serialization conflicts are retried so duplicate requests converge without
duplicate history.

Responses preserve the existing active-assignment shape and add execution timestamps, ordered
stop IDs/status/timestamps, and the next permitted action. No migration or later Phase 3C
behavior was added. Focused A1/A2 tests passed (16/16); changed-file formatting, API lint,
strict typecheck, and production build passed.

## Final MVP backend completion and read side

Runner order completion now atomically completes the order, writes its immutable history once,
releases the active assignment with `ORDER_COMPLETED`, and moves the runner from `BUSY` to
`ONLINE` only while approved, active, validly equipped, in an active service zone, and backed by
fresh Redis presence. Otherwise the runner is safely returned to `OFFLINE`. Idempotent completion
replay preserves the original timestamp and does not duplicate release or history records.

Existing Customer order list/detail responses now include execution timestamps, ordered stop
status/timestamps, released assignment state, a safe assigned-runner summary, compact progress,
and the next customer display state. Ownership filtering remains unchanged. Existing Admin
dispatch detail now exposes the corresponding execution, stop, assignment, runner, and current
operational state without exposing presence or payment internals.

Focused validation passed: A1 plus completion/read-side Jest coverage (22/22), API lint, strict
typecheck, and production build. A bounded real PostgreSQL/Redis/BullMQ/FAKE-payment smoke created
a fresh order and reached `COMPLETED`; all stop timestamps were readable by the Customer, the
assignment was `RELEASED`, no active assignment remained, the runner was no longer `BUSY`, history
counts were exactly one, and protected history/audit/ledger triggers remained enabled. One stale
overlapping local `Phase 3A Zone` fixture was deactivated so the retained development runner
resolved to the canonical active fixture zone.

GPS/maps, WebSockets, notifications, delivery proof, receipt or purchase reconciliation, cash
handling, earnings/wallet/settlement, ratings/chat, real payment providers, promotions, loyalty,
post-start cancellation, complex reassignment, deployment, and all UI work remain excluded.
