# Tonnta

**Tonnta** (Irish: _waves_) is a facts-first surf-conditions companion for
Donabate, Co. Dublin, and other Irish spots. It shows waves, wind, tides and
buoy readings fast and leaves the call to the surfer. **It gives no verdict and
no advice.**

**Live at [tonnta.surf](https://tonnta.surf)**

- **Facts, not a verdict**: wave height, period and direction, wind speed, gusts
  and direction, and whether the wind is offshore, cross-shore or onshore
- **A plain board tag**: SUP, foamie or longboard, with no recommendation
- **Live tide**: the nearest tide gauge, streamed as it reports every 5 minutes
- **An hour-by-hour strip**: the day's waves and wind, hour by hour
- **Unknown, never a default**: when a source fails, the page says so
- **Home-screen widgets** on iOS and Android, fed the same facts
- **Alerts**: a push notification when the forecast meets your own wave and wind limits

## Architecture

```mermaid
flowchart LR
  subgraph Upstream
    MI[Marine Institute ERDDAP<br/>tide gauges]
    OM[Open-Meteo<br/>marine and weather]
  end
  subgraph Cloudflare
    API[apps/worker<br/>API Worker]
    KV[(KV cache)]
    D1[(D1 alert subscriptions)]
    WEB[apps/web<br/>Next.js on Workers]
  end
  subgraph Clients
    APP[apps/app<br/>Expo: iOS, Android, web]
    WID[Home-screen widgets]
    BR[Browser]
  end
  MI --> API
  OM --> API
  API <--> KV
  API <--> D1
  API -- "GET /live (SSE)" --> APP
  API -- "GET /conditions" --> WID
  API -- "GET /forecast" --> APP
  WEB --> BR
  API -- web push --> BR
```

The API worker owns every upstream call and caches it in KV, so the number of
clients does not drive upstream load. One gauge fetch per minute serves every
open live stream. The spot registry and the conditions logic live once, in
`packages/data`, and the web app, mobile app and worker all use them.

## Real-time data

The home screen streams the tide gauge over **Server-Sent Events** from
`GET /live`:

1. On connect, a `snapshot` event carries the last hour of readings and the
   tide trend.
2. Each new gauge reading arrives as a `reading` event.
3. A heartbeat every 20 seconds keeps proxies from closing the connection.
4. The server closes the stream after 15 minutes with a `retry` hint, and the
   client reconnects.

React Native has no `EventSource`, so the app reads the stream with
`expo/fetch` and its own SSE parser. It holds the connection only while the app
is in the foreground and backs off on failure. Why SSE and not WebSockets,
polling or gRPC: [ADR 0004](docs/adr/0004-sse-for-live-data.md).

Watch the raw stream:

```sh
curl -N https://tonnta-worker.pete-9c4.workers.dev/live
```

## Repository

| Path                            | What it is                                                           |
| ------------------------------- | -------------------------------------------------------------------- |
| `apps/web`                      | Next.js (App Router) surf site, deployed to Workers with OpenNext    |
| `apps/swim-web`                 | Next.js (App Router) swim site, deployed the same way                |
| `apps/app`                      | Expo Router universal app and widgets ([README](apps/app/README.md)) |
| `apps/worker`                   | API Worker: conditions, forecast, live tide, swell map and alerts    |
| `packages/data`                 | Spot registry, conditions logic and upstream data access             |
| `packages/types`                | Shared domain types                                                  |
| `packages/ui`                   | Tamagui components and tokens                                        |
| `packages/web-shell`            | Root document, fonts, themes and page chrome shared by both websites |
| `packages/web-conditions`       | Conditions loader, formatters and conditions UI for the websites     |
| `packages/swell-map`            | Swell map data images: manifest contract, decoder and colouring      |
| `packages/feature-hourly-waves` | The hour-by-hour wave strip's logic, shared by the website and app   |
| `packages/feature-map-swell`    | The map's swell layer logic, shared by the website and app           |
| `packages/eslint-config`        | Shared ESLint config                                                 |
| `packages/tsconfig-config`      | Shared TypeScript config                                             |

Prettier config comes from the published `@cteic/prettier-config` package.

Apps depend on packages. Packages never depend on apps.

### API

| Route                                     | Purpose                                                       |
| ----------------------------------------- | ------------------------------------------------------------- |
| `GET /conditions?spot=`                   | Hourly facts timeline (schema version 3), read by the widgets |
| `GET /verdict?spot=`                      | Legacy alias of `/conditions`. It returns the same facts      |
| `GET /forecast?spot=`                     | The spot's forecast hours, read by the app                    |
| `GET /live?spot=`                         | SSE stream of the spot's tide gauge                           |
| `GET /swell-map/latest.json`, `/runs/...` | Swell map manifests and data images                           |
| `POST`, `DELETE /subscribe`               | Add or remove a web push alert subscription                   |
| `POST /subscription`                      | What is stored for one push endpoint                          |
| `GET /pro/*`, `POST /pro/restore`         | Unbuilt Pro rails: see below                                  |
| `GET /health`                             | Liveness check                                                |

Tonnta Pro is not built. The worker has the rails for it: an entitlements
table, a founder count and a magic-link restore. No checkout exists, nothing
writes an entitlement, and the site has no Pro page, so the routes answer but
do nothing useful yet.

## Stack

TypeScript, pnpm workspaces and Turborepo. Next.js 16 on Cloudflare Workers
through OpenNext. Expo SDK 58, React Native 0.88 and Expo Router. Tamagui for
every screen. Cloudflare Workers, KV and D1. EAS Build and Update. PostHog.
Vitest with Gherkin features, and Maestro. Data from the Marine Institute and
Open-Meteo.

## Getting started

Needs Node 22 and pnpm 12.23 or later.

```sh
pnpm install
pnpm dev:web       # Next.js site
pnpm dev:worker    # API worker on wrangler dev
pnpm dev:app       # Expo dev server: press i, a or w
```

The mobile app's simulator, emulator and widget setup is in
[apps/app/README.md](apps/app/README.md).

### Checks

Run these before opening a PR. CI runs the same ones.

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Environments and releases

| Environment | Web and API                                                | Mobile                                          | Deployed by    |
| ----------- | ---------------------------------------------------------- | ----------------------------------------------- | -------------- |
| Preview     | None                                                       | EAS build when a PR is labelled `preview-build` | A PR label     |
| Staging     | None                                                       | EAS Update to the `preview` channel             | Push to `dev`  |
| Production  | [tonnta.surf](https://tonnta.surf), the swim site, the API | Store builds on the `production` channel        | Push to `main` |

Only a push to `main` deploys the websites and the API worker
(`.github/workflows/deploy.yml`). Each job waits for a manual approval on the
`production` environment. No workflow deploys them on a pull request or on a
push to `dev`. Store builds are started by hand.

Branches follow GitFlow. `dev` is the default and integration branch. Feature
branches (`feat/*`, `fix/*`, `chore/*`, `ci/*`, `docs/*`) come off `dev` and PR
back to it. A release is one `dev` to `main` PR, merged with a merge commit:
merge the open `chore: release x.y.z` PR into `dev` first, and release-please
tags the version when it reaches `main`. Commits follow Conventional Commits, enforced by
commitlint.

Mobile updates use fingerprint runtime versions: an over-the-air update
reaches only the builds whose native code matches it
([ADR 0005](docs/adr/0005-fingerprint-runtime-versions.md)).

## Quality

| Gate                           | Where                                          |
| ------------------------------ | ---------------------------------------------- |
| Format, lint, types, tests     | `code-checks.yml` on every PR                  |
| Expo doctor and native bundles | `mobile.yml` on PRs touching the app           |
| Maestro on an Android emulator | `e2e.yml` on PRs touching the app or a package |
| Secret scanning                | `gitleaks.yml` on every PR and weekly          |
| Code review                    | CodeRabbit, configured in `.coderabbit.yaml`   |
| Production errors and usage    | PostHog                                        |

Behaviour is specified in Gherkin `.feature` files next to the code and run
with Vitest.

## Decisions

Architecture decisions and their reasons are in [docs/adr](docs/adr/README.md).
Design direction is in [docs/DESIGN.md](docs/DESIGN.md).

## Licence

Copyright (c) 2026 Pete Watters. Licensed under the MIT License. See [LICENSE](./LICENSE).
