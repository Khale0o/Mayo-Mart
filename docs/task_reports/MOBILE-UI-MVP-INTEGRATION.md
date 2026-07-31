# Mayo Market Mobile UI MVP integration

## Result

`STATIC_AND_CONTRACT_PASS` — manual visual runtime remains pending on the user's devices and
browsers. The work is on `feat/mobile-ui-mvp-integration`; the backend-final baseline remains an
ancestor and no backend or Admin Web file changed.

## Implemented screen matrix

Customer:

- animated bootstrap and persisted three-page onboarding
- phone/OTP presentation, error/resend/change-number states, and DEV-only Customer session
- API-backed home/profile editing/runner application
- saved-address list, selection, add/edit/delete, confirmation, validation, and coverage errors
- responsive one-to-three-stop builder using saved coordinates, all supported task types, PURCHASE
  amount/items, and a keyboard-safe fixed action
- typed quote breakdown, expiry/retry, DEV-only FAKE payment states, and no unsupported receipt claim
- cursor-paginated order filters, detail, safe assignment summary, and ordered execution timeline
- lifecycle/visibility-aware terminal-bounded detail polling that retains the last good response

Runner:

- animated bootstrap, persisted three-page onboarding, phone/OTP presentation, and DEV-only session
- API-backed pending/rejected/approved/suspended/inactive gating
- offline/online home, connection state, non-overlapping 30-second heartbeat, lifecycle reconciliation,
  and offer polling only while foreground/visible, online, and not busy
- safe offer list/detail, server-expiry countdown, accept/reject/loading/expired/conflict/error states
- API-backed active-order timeline and exact `nextAction` mapping for start, arrive, complete stop, and
  complete order; requests are double-tap protected and consume each returned response
- completion/release success, 404-as-no-active recovery, 409 refresh, and Runner profile/vehicle state

## Stitch references and corrections

The implementation follows `DESIGN.md`, the refined logo, three Customer onboarding screens,
Customer MVP home/builder/quote/OTP, Runner splash/onboarding/OTP/offline/online/assigned-order, and
refined state references. It uses native Flutter widgets and local Material icons only.

Corrected defects include 320px/short-screen overflow, scroll and keyboard safety, bottom-navigation
clearance, RTL/LTR technical text, Mayo Market naming, responsive service cards, cursor pagination,
state-driven Runner actions, stable server countdowns, and explicit loading/empty/retry/conflict/
session states. Maps, fake ETA, chat, ratings, earnings, wallet, cash collection, receipt handling,
remote images/fonts, and unsupported reconciliation copy are absent.

## Architecture and endpoint mapping

Both `main.dart` files only bootstrap their app. Feature-first folders separate typed domain mapping,
API repositories, controllers, and presentation. Existing `api_client`, `mobile_core`, and
`mobile_design_system` packages provide one session source, safe HTTP errors, bounded serial polling,
formatting/bidi helpers, Kinetic Urbanism tokens, motion, navigation, buttons, states, and timelines.
Cairo is not bundled; the theme documents and uses platform Arabic fallbacks without runtime fetches.

- Customer profile/addresses: `/customer/profile`, `/customer/addresses`
- Customer orders/quote/payment/progress: `/customer/orders`, `/quote`, `/quote/confirm`, `/payments`,
  `/payment/simulate`, and existing order detail
- Runner account/presence/offers: `/runner/application`, `/runner/availability`, `/runner/offers`
- Runner execution: `/runner/active-order/start`, `/stops/:id/arrive`, `/stops/:id/complete`, and
  `/runner/active-order/complete`

## Motion and validation

Motion uses reduced-motion-aware fade/scale splash, PageView onboarding, RTL page transitions,
pressed-button scale, AnimatedSwitcher/AnimatedSize state changes, timeline transitions, a
background-paused online pulse, offer entry/countdown, and a short completion check.

Validation passed:

- Customer: `flutter analyze`, 8/8 tests, Flutter Web release build
- Runner: `flutter analyze`, 10/10 tests, Flutter Web release build
- Shared packages: analyzers and 7/7 tests across API client/core/design system
- bounded contract smoke: API ready; Customer and Runner DEV sessions; Customer profile and
  `data`/`nextCursor` orders; Runner APPROVED application and availability reads

## Manual run commands

Run from the named app directory after starting the existing local API infrastructure.

Customer Android emulator (`apps/customer_app`):

```powershell
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:3000/v1 --dart-define=DEV_TOOLS_ENABLED=true
```

Customer Web on port 8080 (`apps/customer_app`):

```powershell
flutter run -d web-server --web-port 8080 --dart-define=API_BASE_URL=http://localhost:3000/v1 --dart-define=DEV_TOOLS_ENABLED=true
```

Runner Android emulator (`apps/runner_app`):

```powershell
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:3000/v1 --dart-define=DEV_TOOLS_ENABLED=true
```

Runner Web on port 8081 (`apps/runner_app`):

```powershell
flutter run -d web-server --web-port 8081 --dart-define=API_BASE_URL=http://localhost:3000/v1 --dart-define=DEV_TOOLS_ENABLED=true
```

## Two-instance manual checklist

1. Clear app storage, verify both onboarding flows, and enter both DEV sessions.
2. Customer: confirm profile, add an in-zone address, build 1–3 ordered stops, quote, and simulate a
   successful payment.
3. Runner: confirm approved state, go online, keep both apps foreground long enough to receive the
   offer, review its safe data/countdown, and accept it.
4. Runner: use only the displayed action to start, arrive, and complete every stop in sequence, then
   complete the order and verify the released success state.
5. Customer: keep order detail open and verify progress/timestamps advance without scroll reset,
   ending at COMPLETED; verify narrow/short viewports, keyboard, text scale 1.3, Web focus, offline
   banner/retry, and back navigation.

## External limitations and exclusions

Live Firebase/provider OTP is intentionally unverified until its external credentials and platform
configuration exist. Production Runner location capture needs a platform location provider; fixed
Cairo coordinates are available only with `DEV_TOOLS_ENABLED=true`. Manual visual/device runtime is
pending. GPS/maps/routing, WebSockets, notifications, chat, ratings, earnings/wallet/settlement,
proof/receipt media, reconciliation, cash, promos/loyalty, real payment providers, cancellation after
start, complex reassignment, and deployment remain excluded.
