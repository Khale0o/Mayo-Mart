# Arabic UI Vertical Slice

## Delivered

The customer Flutter app includes Arabic splash/onboarding, local login, RTL navigation, home,
addresses, a one-to-three-stop builder, quote and local fake-payment flow, order list/detail
polling, profile, and runner application. The runner app includes Arabic splash/onboarding,
approval gating, availability and heartbeat, offers/countdown/accept/reject, and a read-only
assigned-order view. The Next.js dashboard includes Arabic RTL overview, runner review, pricing
lifecycle, and dispatch review/retry/manual assignment.

Both Flutter apps share semantic colors, typography, spacing, status, empty/error/loading,
splash, and onboarding components. Visible enums map to Egyptian Arabic; EGP, dates, time, and
distance use `ar_EG`. A small bearer-token API client supplies timeouts, normalized errors, and
session-expiry handling.

## Local development access

Development sessions use fixed CUSTOMER, RUNNER, and ADMIN personas. Tokens are HMAC-signed,
expire after 15 minutes, and require all controls:

```dotenv
NODE_ENV=development
AUTH_VERIFIER=DEV
DEV_TOOLS_ENABLED=true
DEV_AUTH_SECRET=replace-with-a-local-secret-at-least-32-characters
PAYMENT_PROVIDER=FAKE
PAYMENT_FAKE_SIMULATOR_ENABLED=true
```

The explicit fixture command creates or updates only fixed fake identities, profiles, vehicle,
addresses, a Cairo test zone, and an EGP pricing rule. It creates no orders and never runs at
startup.

## Manual local demo

```powershell
docker compose up -d
corepack pnpm --dir services/api db:migrate:deploy
corepack pnpm --dir services/api dev:bootstrap
corepack pnpm --dir services/api start:dev
corepack pnpm --dir services/worker start:dev
flutter run -d chrome --dart-define=DEV_TOOLS_ENABLED=true --dart-define=API_BASE_URL=http://localhost:3000/v1 apps/customer_app/lib/main.dart
flutter run -d chrome --dart-define=DEV_TOOLS_ENABLED=true --dart-define=API_BASE_URL=http://localhost:3000/v1 apps/runner_app/lib/main.dart
corepack pnpm --dir apps/admin_web dev
```

Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:3000/v1` and
`NEXT_PUBLIC_DEV_TOOLS_ENABLED=true` for the local admin build. These commands are for manual
use; validation did not launch an application or browser. The local CORS allowlist in
`.env.example` covers admin port 3001 and the two suggested Flutter web ports.

## Local web demo corrections

The API bootstrap parses `CORS_ALLOWED_ORIGINS` as an exact comma-separated HTTP/HTTPS origin
allowlist. Local examples are `http://localhost:8080`, `http://localhost:8081`, and
`http://localhost:3001`. Preflight supports the API methods plus `Content-Type`,
`Authorization`, and `Idempotency-Key`; unknown origins are not reflected, non-browser
requests remain valid, and wildcard or missing production configuration is rejected.

The Runner development-login card now uses `SafeArea`, `LayoutBuilder`,
`SingleChildScrollView`, and bounded-width/minimum-height constraints. It remains centered when
space permits and scrolls on short or keyboard-reduced viewports without clipping, fixed card
height, or loss of Arabic RTL behavior.

## Validation and limitations

Validation passed:

- API changed-file format, lint, strict typecheck, production build, and 10 development
  authentication/configuration tests.
- CORS/development-session validation passed 15 focused API tests, including both configured
  web origins, unknown-origin rejection, `/v1/dev/session` OPTIONS preflight, no-Origin
  requests, and wildcard rejection.
- Fixture bootstrap ran twice with stable counts: three users, two customer profiles, one
  approved runner, one vehicle, two addresses, one service zone, an active EGP rule, and zero
  orders. Production execution was rejected.
- Shared Dart packages analyzed successfully; four shared tests passed.
- Customer and runner apps passed formatting, analysis, four focused tests each, and release web
  builds.
- The corrected Runner login passed Dart formatting, Flutter analysis, five focused widget
  tests (including 386×500 and 386×300 viewports), and a release web build.
- Admin formatting, lint, strict typecheck, three focused tests, and production build passed.

Maps, road routing, production background location, notifications, WebSockets, live tracking,
real SMS/payment, stop execution, earnings, and settlements are absent. Coordinates are an
explicitly labelled local advanced input. Offers are polled. Production Firebase client
credential/sign-in wiring remains external; local signed sessions cover this development slice.
The assigned-order screen stays review-only until Phase 3C.

## Cleanup

No application, browser, emulator, simulator, or interactive server was launched. Test session
storage was in-memory and no temporary token remains. Automated tests created no persistent
orders or UI records. The explicit fixed fixture set remains for manual testing. Docker Compose
was stopped without `-v`; PostgreSQL and Redis named volumes remain, and ports 3000, 3001, 5432,
6379, 8080, and 8081 were verified free.
