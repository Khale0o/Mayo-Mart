# Customer V1 Phase 3B — Address UI

Status: `VERIFIED_AUTOMATED_PASS` for deterministic Flutter coverage and static builds. Runtime location, Firebase login, API persistence, and browser/device permission exercises remain `MANUAL_RUNTIME_PENDING`. Production map/tile-provider selection remains `EXTERNAL_CONFIGURATION_PENDING`.

## Audit and architecture

Inspected the Customer product/city/address/flow documents, Phase 2 and Phase 3A reports, Customer navigation/theme/auth bootstrap, authenticated API client, Flutter/platform configuration, Phase 3A DTOs/controllers/services/tests, and locality contracts. The app has a four-item bottom navigation with an existing Addresses destination. The old address sheet used the obsolete free-form payload, omitted create idempotency, and prefilled unrelated hardcoded coordinates.

The replacement keeps the existing Addresses route and introduces isolated address models, API repository, list state, form/locality/coverage/mutation state, location-permission service, map-pin controller, map adapter, list screen, and reusable add/edit screen. Logout/navigation disposes controllers and generation guards ignore stale list/locality results. Firebase auth, GET-only safe 401 retry, and unsafe-request behavior were not duplicated or changed.

## Packages and provider boundary

- `geolocator 14.0.3`: foreground permission state, settings action, and bounded one-shot location suggestion.
- `flutter_map 8.3.1` and `latlong2 0.10.1`: provider-neutral map/camera and tap-adjustable pin.
- Local development currently uses the public OpenStreetMap tile endpoint without an API key. Its production suitability, usage policy, capacity, privacy review, attribution presentation, and a production tile-provider agreement are `EXTERNAL_CONFIGURATION_PENDING`.
- The initial 15th of May viewport is display-only. No address is prefilled or persisted until the customer moves/accepts a pin, explicitly confirms it, passes server coverage validation, and saves.

No permission is requested at startup. The customer explicitly requests a current-location suggestion; denied permission leaves manual map/form entry usable, permanent denial offers settings, disabled services have a distinct Arabic state, and timeout/provider failure reveals no raw platform data. There is no background or continuous location, coordinate logging, geocoding, routing, or provider credential.

## Screens, behavior, and contracts

The authenticated Addresses tab supports loading skeleton, empty/error/retry, pull-to-refresh, cards with structured address/locality/default/Arabic coverage, add/edit, confirmed delete, and duplicate-protected set-default. The staged responsive add/edit journey covers: location suggestion/manual map and confirmed pin; fixed مدينة 15 مايو with server phases/neighborhoods and structured fields; server coverage check and exactly-once mutation. Changing phase clears a stale neighborhood; changing coordinates clears coverage and requires recheck; instructions-only edits preserve confirmed coordinates.

Reused unchanged routes:

- `GET/POST /v1/customer/addresses`
- `GET/PATCH/DELETE /v1/customer/addresses/:addressId`
- `POST /v1/customer/addresses/:addressId/default`
- `POST /v1/customer/addresses/coverage-check`
- `GET /v1/locations/phases`
- `GET /v1/locations/phases/:phaseCode/neighborhoods`

The API remains authoritative for ownership, formatted address, coverage, default replacement, and persistence. Create sends a unique `Idempotency-Key`; unsafe mutations are not automatically replayed. Safe Arabic mappings cover network, 401, 404, 409, invalid-locality, validation, map, and platform failures without exposing addresses, coordinates, instructions, authorization headers, or raw exceptions.

## Platform configuration

- Android: foreground coarse/fine permissions only; no background permission; package ID preserved.
- iOS: `NSLocationWhenInUseUsageDescription` only; no background mode.
- Web: browser permission is requested only by the explicit location action; denial and unavailable/timeout states retain the manual path. Browser accuracy is not assumed.

## Automated validation

- Customer format: `STATIC_PASS` (17 files, no changes required).
- Customer analyze: `STATIC_PASS` (no issues).
- Customer tests: `VERIFIED_AUTOMATED_PASS` — 39/39 total, including 25/25 focused Phase 3B tests. Coverage includes list loading/empty/populated/error/retry/session expiry/default/delete/stale state; locality and validation rules; all four coverage states; create/edit/duplicate save; coordinate recheck; permission granted/denied/permanently denied/service disabled/timeout; current suggestion/manual path; map pin/confirmation/provider failure; and delete confirmation. Existing Customer auth/order widget tests remain green.
- `api_client`: format/analyze and 1/1 test `VERIFIED_AUTOMATED_PASS`; no shared-package source changed.
- Runner: `pub get`, analyze, and 5/5 tests `VERIFIED_AUTOMATED_PASS`; no Runner source or authentication behavior changed.
- Customer Web release build: `STATIC_PASS` (`build/web`).
- Customer Android debug build: `STATIC_PASS` (`app-debug.apk`). Gradle fell back after a Windows cross-drive Kotlin incremental-cache warning for `package_info_plus`, then completed successfully with exit code 0.
- Backend validation was not rerun because no backend contract/source changed.

## Manual runtime handoff

### A. Authenticated Web persistence flow

From the repository root, use separate bounded terminals:

```powershell
docker compose up -d
firebase emulators:start --only auth
$env:APP_ENV='development'
$env:NODE_ENV='development'
$env:FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
$env:GCLOUD_PROJECT='mayo-market'
$env:GOOGLE_CLOUD_PROJECT='mayo-market'
$env:FIREBASE_PROJECT_ID='mayo-market'
corepack pnpm --filter @city-runner/api start
cd apps/customer_app
flutter run -d chrome --dart-define=APP_ENV=development --dart-define=API_BASE_URL=http://localhost:3000/v1 --dart-define=FIREBASE_USE_AUTH_EMULATOR=true
```

Log in, open **عناويني**, add an address, choose phase/neighborhood, move and confirm the pin, check coverage, save, edit, set default, delete, restart the app, and verify server persistence. Stop processes and run `docker compose down` afterward. Status: `MANUAL_RUNTIME_PENDING`.

### B. Browser permission matrix

Repeat the location action with permission allowed, denied, browser-blocked (then reset it in site settings), and device/location unavailable. In every case verify manual pan/tap, pin confirmation, structured entry, and safe Arabic recovery remain usable. Status: `MANUAL_RUNTIME_PENDING`.

### C. Android physical-device preparation

Use a LAN-accessible API and emulator/test-number configuration; grant only foreground location when prompted:

```powershell
cd apps/customer_app
flutter run -d YOUR_DEVICE_ID --dart-define=APP_ENV=development --dart-define=API_BASE_URL=http://YOUR_LAN_IP:3000/v1 --dart-define=FIREBASE_USE_AUTH_EMULATOR=true --dart-define=FIREBASE_AUTH_EMULATOR_HOST=YOUR_LAN_IP
```

Confirm manifest permission prompts, map tiles/provider access, current-location suggestion, manual correction, coverage, and persisted CRUD on a physical device. Status: `MANUAL_RUNTIME_PENDING`.

## Privacy, limitations, and next gate

The app requests no background access and stores no location outside the existing authenticated address API. Server ownership and PostGIS coverage remain authoritative. Real-device GPS precision, browser behavior, network/offline cache (none exists), production tile-provider/legal/privacy approval, and end-to-end runtime persistence are not claimed.

Deferred: production map provider, geocoding/autocomplete, directions/routing/ETA, merchant/branch coverage, catalog/cart/checkout, marketplace orders, payments, dispatch, tracking, notifications, and unrelated Customer/Runner/Admin work. Recommended next gate: manually accept Phase 3B on Web and a physical Android device, then approve the separately documented Customer roadmap phase.
