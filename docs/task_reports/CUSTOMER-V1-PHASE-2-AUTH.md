# Customer V1 Phase 2 — Authentication Foundation

## Status

- `STATIC_PASS`: Customer Flutter formatting, analysis, and focused tests; API lint, typecheck,
  build, and Prisma schema validation.
- `MANUAL_RUNTIME_PENDING`: end-to-end Firebase Authentication Emulator and real-device flow;
  API Customer Web CORS runtime is verified separately below.
- `EXTERNAL_CONFIGURATION_PENDING`: Firebase CLI/project inspection and Firebase Console Phone
  provider/test-number configuration.

## Verified findings before editing

- Branch `feat/customer-v1-15may` started clean with documentation commits `cbf806e` and
  `b3332ba`.
- The existing API already verifies Firebase ID tokens, accepts an empty authenticated
  `POST /v1/auth/sync`, links provider subject and verified E.164 phone in a serializable
  transaction, creates only `ACTIVE CUSTOMER` users, and rejects conflicting links.
- Existing API integration coverage covers missing/invalid tokens, repeat sync, role injection,
  suspended/deleted users, phone/UID conflicts, and concurrent first sync.
- Prisma already contains nullable `auth_provider`/`auth_subject`, a composite unique constraint,
  and the corresponding prior migration. No new migration is required.
- Read-only inspection of interrupted commit `63a5ea3` found the existing Mayo Market Customer
  Firebase registration: project `mayo-market`, Android package
  `com.cityrunner.customer_app`, and Customer Android/Web app IDs. No Runner/Admin, Firestore,
  Functions, or Hosting configuration was copied.

## Implementation decisions

- Flutter initializes Firebase once and activates only Firebase Authentication.
- `APP_ENV` supports `development`, `staging`, and `production`; the Auth Emulator is allowed
  only when `APP_ENV=development` and `FIREBASE_USE_AUTH_EMULATOR=true` are explicit.
- The Android host defaults to `10.0.2.2`; Web defaults to `127.0.0.1`; a physical device can
  provide `FIREBASE_AUTH_EMULATOR_HOST` explicitly.
- Customer requests obtain Firebase ID tokens from `FirebaseAuth`; the app no longer writes a
  backend/development token to `SharedPreferences`.
- `/auth/sync` returns stable account-state codes for suspended/deleted synchronized identities;
  protected routes continue to return safe 401 responses.

## Files changed

- `.env.example`
- `services/api/src/auth/auth.service.ts`
- `services/api/src/auth/firebase-token-verifier.service.ts`
- `services/api/src/config/environment.ts`
- `services/api/test/auth.database-spec.ts`
- `apps/customer_app/pubspec.yaml`
- `apps/customer_app/firebase.json`
- `apps/customer_app/android/app/google-services.json`
- `apps/customer_app/android/app/build.gradle.kts`
- `apps/customer_app/android/settings.gradle.kts`
- `apps/customer_app/lib/firebase_options.dart`
- `apps/customer_app/lib/main.dart`
- `apps/customer_app/lib/src/auth/customer_auth_controller.dart`
- `apps/customer_app/lib/src/auth/customer_environment.dart`
- `apps/customer_app/lib/src/auth/firebase_bootstrap.dart`
- `apps/customer_app/lib/src/auth/phone_number.dart`
- `apps/customer_app/test/phone_number_test.dart`
- `apps/customer_app/test/widget_test.dart`
- `packages/api_client/lib/api_client.dart`
- `pubspec.lock`
- `services/api/src/main.ts`
- `services/api/src/config/cors.ts`
- `services/api/src/config/cors.spec.ts`
- `services/api/src/config/environment.spec.ts`
- `docs/task_reports/CUSTOMER-V1-PHASE-2-AUTH.md`

## Automated validation

- `dart format lib test` — PASS.
- `flutter analyze` — PASS, no issues.
- `flutter test` — PASS, 4 tests.
- `corepack pnpm --filter @city-runner/api lint` — PASS.
- `corepack pnpm --filter @city-runner/api typecheck` — PASS.
- `corepack pnpm --filter @city-runner/api db:validate` — PASS.
- `corepack pnpm --filter @city-runner/api build` — PASS.
- Focused API auth database test — PASS, 20/20 tests, after starting the existing healthy local
  PostgreSQL/PostGIS and Redis containers. Authorization headers remained redacted in logs.
- `flutter build web --release` — PASS.
- `flutter build apk --debug` — PASS; no Android emulator was launched.
- Existing Customer widget suite — PASS, 2/2 tests; focused phone-normalization tests — PASS,
  2/2.

## Corrective automated coverage and compatibility validation

- Customer Flutter tests — PASS, **14/14**. The added deterministic fake-based controller tests
  cover send-code and duplicate-send protection, code-sent/verify transitions, resend-token
  protection, invalid OTP safe-state handling, raw-error non-disclosure, Firebase-current-user
  restoration, profile-incomplete/authenticated/suspended/deleted routing, logout, 401 expiry,
  and duplicate verify/logout actions.
- `packages/api_client` — formatting check PASS, `flutter analyze` PASS, `flutter test` PASS
  (1/1). The token refresher is opt-in; without a refresher, Runner retains its existing token
  reader and no retry/session behavior changes.
- `apps/runner_app` — `flutter pub get` PASS, `flutter analyze` PASS, `flutter test` PASS
  (5/5). No Runner source, configuration, or authentication behavior changed.
- Customer formatting check PASS and `flutter analyze` PASS.

## Customer Web CORS runtime correction

- Root cause: `corepack pnpm --filter @city-runner/api start` executes the compiled
  `services/api/dist/main.js`. The failing process was serving stale compiled output, so source
  changes were not active. The existing source CORS helper also supported only fixed configured
  origins and did not cover Flutter Web's dynamic development port.
- The actual NestJS bootstrap now configures CORS before `app.listen()`. Development/test accepts
  `http://localhost:<port>` and `http://127.0.0.1:<port>`; staging/production requires a
  comma-separated exact `CORS_ALLOWED_ORIGINS` allowlist. Wildcards remain invalid, credentials
  remain disabled, and requests without `Origin` remain usable.
- Real bounded verification used the rebuilt API through the exact owner command. `OPTIONS
/v1/auth/sync` from `http://localhost:65240` returned **204** with
  `Access-Control-Allow-Origin: http://localhost:65240`, methods
  `GET,POST,PUT,PATCH,DELETE,OPTIONS`, and headers
  `Content-Type,Authorization,Idempotency-Key`. The unauthenticated POST reached the auth guard and
  returned **401**, confirming the browser request is no longer stopped by CORS.
- API formatter, lint, typecheck, all unit tests (**58/58**), and production build passed. The
  bounded API process was stopped after verification.

## Manual runtime handoff

Authentication Emulator (after Docker/Firebase Emulator are available):

```powershell
firebase emulators:start --only auth
docker compose up -d
$env:FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
corepack pnpm --filter @city-runner/api start
flutter run -d chrome --dart-define=APP_ENV=development --dart-define=API_BASE_URL=http://localhost:3000/v1 --dart-define=FIREBASE_USE_AUTH_EMULATOR=true
```

Configured Firebase test number:

```powershell
flutter run -d chrome --dart-define=APP_ENV=staging --dart-define=API_BASE_URL=https://your-staging-api/v1
```

Android physical-device preparation:

```powershell
cd apps/customer_app/android
./gradlew signingReport
flutter run --dart-define=APP_ENV=development --dart-define=API_BASE_URL=http://YOUR_LAN_IP:3000/v1 --dart-define=FIREBASE_USE_AUTH_EMULATOR=true --dart-define=FIREBASE_AUTH_EMULATOR_HOST=YOUR_LAN_IP
```

Register the SHA-1/SHA-256 from `signingReport` for the existing Customer Android app only, enable
the Firebase Phone provider, configure approved test numbers/codes, refresh
`google-services.json` only if Firebase Console requires it, and complete consent/privacy review.

## Firebase Authentication Emulator token correction

- Root cause: the local `.env` selected `AUTH_VERIFIER=DEV`, so the Nest dependency-injection
  boundary routed `/v1/auth/sync` to `DevTokenVerifier`. Firebase Admin verification was never
  reached even though the compiled API process had the Authentication Emulator host and
  `mayo-market` project variables.
- Explicit emulator mode now requires non-production `NODE_ENV`, `APP_ENV=development`, an
  explicitly configured `FIREBASE_AUTH_EMULATOR_HOST`, and `FIREBASE_PROJECT_ID=mayo-market`.
  In that mode the Firebase verifier takes precedence and calls Firebase Admin
  `verifyIdToken()`. Outside that exact boundary, unsigned tokens remain rejected; production
  cannot enable emulator mode.
- Safe rejection diagnostics contain only the emulator-mode flag, configured project ID,
  Firebase Admin error code, and rejection stage. Tokens, authorization headers, phone numbers,
  and Firebase UIDs are never logged.
- Real bounded verification built and started the actual compiled API through
  `corepack pnpm --filter @city-runner/api start`, with the required emulator/project variables.
  A real Authentication Emulator phone token produced `POST /v1/auth/sync` **200**; repeating the
  request returned **200** and the same Customer ID. The API process was stopped afterward.
- API formatting, lint, strict typecheck, all unit tests (**70/70**), production build, Prisma
  validation, and `git diff --check` passed.

## Security review and limitations

- No service account, OTP, Firebase ID token, refresh token, or real phone number is committed or
  manually persisted.
- No Firebase role, account status, UID, or phone is trusted from Customer input.
- No Firestore, Functions, Hosting, Runner/Admin auth, marketplace, maps, payment, dispatch,
  tracking, or notification work was modified.
- Firebase Authentication Emulator end-to-end verification is complete. Real Firebase
  Phone/device verification remains pending; the external Firebase Console actions listed above
  are unchanged.
- The next phase should begin only after the owner completes the remaining Firebase
  Console/real-device runtime handoff.
