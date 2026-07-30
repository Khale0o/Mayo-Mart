# Phase 0.5 infrastructure runtime verification

- Date: 2026-07-30
- Scope: Infrastructure and foundation runtime verification only
- Status: Passed

## Runtime versions

| Component                 | Verified version                            |
| ------------------------- | ------------------------------------------- |
| Docker Engine             | 29.6.2, build `dfc4efb`                     |
| Docker Compose            | v5.3.1                                      |
| PostgreSQL                | 16.4, 64-bit Alpine build                   |
| PostGIS                   | 3.4 with GEOS, PROJ, and statistics support |
| Redis                     | `redis:7.4-alpine` image                    |
| Verification Node runtime | `node:24-alpine`                            |

## Environment setup

`.env.example` and `docker-compose.yml` were inspected before startup. `.env` did not exist,
so it was copied once from `.env.example`; no existing environment file was overwritten and
no production secret was introduced.

The configured local ports were free before startup:

- API: `3000`
- PostgreSQL: `5432`
- Redis: `6379`

## Commands executed

The important commands were:

```powershell
docker --version
docker compose version
docker compose config --quiet
docker compose up -d
docker compose ps --format json
docker compose ps

docker compose exec -T postgres psql -U city_runner -d city_runner -c "SELECT version();"
docker compose exec -T postgres psql -U city_runner -d city_runner -c "SELECT PostGIS_Version();"
docker compose exec -T redis redis-cli ping
docker inspect city-runner-postgres-1 city-runner-redis-1
docker compose port postgres 5432
docker compose port redis 6379
docker volume inspect city-runner_postgres_data city-runner_redis_data

corepack pnpm install
corepack pnpm --filter @city-runner/api build
corepack pnpm --filter @city-runner/worker build
docker build -f infrastructure/docker/phase-0.5-runtime.Dockerfile -t city-runner-phase-0.5-runtime:local .
docker run ... node services/api/dist/main.js
docker run ... node services/worker/dist/main.js
curl.exe http://localhost:3000/v1/health/live
curl.exe http://localhost:3000/v1/v1/health/live
docker stop --timeout 10 city-runner-api-runtime
docker stop --timeout 10 city-runner-worker-runtime

docker compose down
docker compose ps --all
docker ps -a --filter "name=city-runner"
docker volume inspect city-runner_postgres_data city-runner_redis_data
```

The temporary verification Dockerfile and runtime image were removed after use.

## Infrastructure results

### PostgreSQL and PostGIS

Passed:

- Compose health status: `healthy`
- Container state: running during verification
- Restart count: `0`
- Published port: `0.0.0.0:5432`
- Named volume: `city-runner_postgres_data`
- `SELECT version();`: PostgreSQL 16.4 returned successfully
- `SELECT PostGIS_Version();`: `3.4 USE_GEOS=1 USE_PROJ=1 USE_STATS=1`

No tables, migrations, schemas, or business records were created.

### Redis

Passed:

- Compose health status: `healthy`
- Container state: running during verification
- Restart count: `0`
- Published port: `0.0.0.0:6379`
- Named volume: `city-runner_redis_data`
- `redis-cli ping`: `PONG`

## API results

The built API ran as a bounded container on the Compose network with locked production
dependencies.

| Check                    | Result                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| Structured startup logs  | Passed; newline-delimited Pino JSON was emitted                        |
| `GET /v1/health/live`    | HTTP 200, `{"status":"ok"}`                                            |
| `GET /v1/health/ready`   | HTTP 200, PostgreSQL `up`, Redis `up`                                  |
| `GET /v1/v1/health/live` | HTTP 404                                                               |
| Correct route mapping    | `/v1/health/live` and `/v1/health/ready` logged                        |
| Graceful shutdown        | Docker sent SIGTERM; process exited within 10 seconds with exit code 0 |
| OOM or forced kill       | None                                                                   |

The final logging middleware route was changed to the NestJS 11 named-wildcard form
`{*splat}` to avoid the deprecated anonymous wildcard compatibility path.

## Worker results

The built worker ran as a bounded container on the Compose network.

Passed:

- structured JSON startup logs were emitted;
- Redis connection succeeded;
- the message `Worker startup verification passed; Redis is reachable` was observed;
- source and dependency scanning found no queue, processor, or job implementation;
- Docker sent SIGTERM and the process exited within 10 seconds with exit code 0;
- no OOM or forced kill occurred.

## Issues found and fixes

1. `.env` was absent. It was safely copied from `.env.example`.
2. A Linux container cannot use pnpm links produced by the Windows host installation. A
   temporary Linux verification image installed the same locked production dependencies;
   the host installation was preserved.
3. The API was missing `@nestjs/platform-express`, so Nest could not select an HTTP driver.
   The runtime dependency was added and the lockfile updated.
4. The API was missing `class-validator` and `class-transformer`, both required by its global
   `ValidationPipe`. Both runtime dependencies were added and the lockfile updated.
5. The default `nestjs-pino` all-routes matcher used the legacy anonymous wildcard. The API
   now supplies the NestJS 11-compatible named wildcard explicitly.
6. An initial duplicate-prefix probe used a PowerShell parameter unavailable in Windows
   PowerShell 5.1. The probe was repeated with `curl.exe`; the correct path returned 200 and
   `/v1/v1/...` returned 404.

No health check was bypassed or weakened.

## Cleanup

Passed:

- API verification container removed.
- Worker verification container removed.
- Temporary verification image removed.
- `docker compose down` completed cleanly.
- No container matching `city-runner` remains.
- Compose network was removed.
- `city-runner_postgres_data` remains.
- `city-runner_redis_data` remains.

Named volumes were preserved because cleanup did not use `--volumes`.

## Remaining limitations

- Runtime verification used a temporary Linux image rather than the Windows host
  `node_modules`, because pnpm links are platform-specific.
- No production deployment configuration was tested.
- Flutter apps, browsers, emulators, simulators, DevTools, interactive development servers,
  business models, authentication, users, runners, orders, payments, and other Phase 1
  features were not started or implemented.

Phase 1 was not started.
