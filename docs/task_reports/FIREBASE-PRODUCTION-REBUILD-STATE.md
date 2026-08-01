# Firebase production rebuild state

## Current gate

Gate 1 — Firebase platform foundation (`IN_PROGRESS`).

## Completed gates

- Repository safety preflight: required branch confirmed; legacy backend baseline `ae49f7a` and
  mobile snapshot `778a4a6` remain reachable.
- Firebase environment preflight: Node.js `v24.11.0`, Firebase CLI `15.25.1`, authenticated CLI,
  active project `mayo-market`.

## Incomplete gates

- Gates 1–13: implementation and verification remain in progress.
- Deployment is permitted only after the complete Emulator E2E passes.

## Current Git checkpoint

- HEAD: `a81a7fa` (`wip: snapshot before Firebase production migration`)
- Branch: `feat/firebase-production-rebuild`
- No Firebase gate checkpoint has been created yet.

## Firebase project ID

`mayo-market` (existing selected project; no project creation is authorized).

## Emulator ports

- Emulator UI: `4000`
- Hosting: `5000`
- Functions: `5001`
- Firestore: `8082`
- Authentication: `9099`

Final ports will be recorded from the completed Gate 1 configuration.

## Commands that passed

- `node --version` → `v24.11.0`
- `npx -y firebase-tools@latest --version` → `15.25.1`
- `npx -y firebase-tools@latest login:list` → authenticated
- `npx -y firebase-tools@latest use` → `mayo-market`
- Git branch, status, log, and ancestry preflight

## Commands that failed

- Initial sandboxed Firebase CLI resolution failed with filesystem/network `EACCES`; the same
  official CLI command passed with the required managed permission.

## Runtime journeys verified

None yet.

## Visual screens inspected

None in this rebuild yet.

## Current blockers

None. Remote Firebase capabilities and existing app registrations still need inspection.

## Next exact action

Inspect the selected Firestore database edition, Firebase configuration, app registrations,
package identifiers, current bootstraps, and Admin rendering mode; then complete Gate 1 safely.
