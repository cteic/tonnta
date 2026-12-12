# 0010. Feed the widgets a facts-only conditions timeline

- Status: Accepted
- Date: 2026-12-12
- Supersedes: [0006](0006-home-screen-widgets.md)

## Context

Tonnta shows facts and leaves the call to the surfer: it gives no verdict and
no advice. ADR 0006 had the worker's `GET /verdict` return 24 hours of verdicts
for the home-screen widgets. That timeline carried a verdict, a reason and a
board for each hour, which the product no longer gives.

## Decision

- The worker's `GET /conditions` returns a schema version 3 timeline: per hour,
  waves, wind, gusts, directions, wind state, sea temperature and a `daylight`
  flag, with no verdict, reason, board or window.
- `/verdict` stays as an alias that serves the same v3 body.
- One set of v3 types, builder and guard lives in `packages/data`, and both the
  worker and the widget decode with it. The guard rejects any payload that
  carries an advice field.
- Cache keys move from `verdict:v2:` to `conditions:v3:`, so a cached v2
  payload is never served.
- The rest of ADR 0006 stands: widgets are built with `expo-widgets`, iOS gets
  the whole day as a widget timeline, Android gets the current hour, and the
  app refreshes the widget on open, on return to the foreground and hourly.

## Options rejected

- **Keep `/verdict` serving v2 next to a new v3 route**: it keeps verdicts on
  the wire, which is what the change removes.

## Consequences

- A widget that still decodes v2 rejects the v3 body and shows its unavailable
  state until it gets the app update that decodes v3. The worker and the app
  change ship together.
- Widget layouts still read only their props.
