# Runner onboarding

## State and role model

An active `CUSTOMER` creates one runner profile and its first vehicle atomically. The profile
starts `PENDING` and `OFFLINE`; the user remains a customer until approval.

```text
PENDING -> APPROVED -> SUSPENDED
   |
   v
REJECTED -> PENDING (resubmit)
```

Pending and rejected applications may be corrected. Only rejected applications may be
resubmitted. Approved and suspended applications are immutable through applicant endpoints.
Every transition uses a conditional database update so repeated or concurrent decisions
produce a controlled conflict.

Approval changes the database user role from `CUSTOMER` to `RUNNER` but never makes the runner
online. Rejection preserves `CUSTOMER`. Suspension forces `OFFLINE`, preserves the active user
account, and deliberately retains the `RUNNER` role. Future operational endpoints must combine
authentication with `ApprovedRunnerGuard`, so a suspended profile cannot operate despite
retaining its historical role.

`RUNNER` remains eligible for the customer self-service boundary, so approval does not remove
access to the user's existing customer profile or owned saved addresses. Initial runner
application creation remains restricted to `CUSTOMER`; administrative roles do not inherit
customer self-service access.

Applicant routes resolve only the authenticated user's application. Review routes require
`ADMIN` or `SUPER_ADMIN`. Creation and decisions write explicit append-only audit entries in
the same transaction as the state change. Responses omit reviewer identity, audit data, auth
identity, and internal database details.

No documents, government identifiers, uploads, availability operations, tracking, or business
operations are part of this workflow.
