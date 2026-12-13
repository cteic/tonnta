# 0010. Feed home-screen widgets facts from the worker conditions timeline

- Status: Accepted
- Date: 2026-12-13
- Supersedes: [0006](0006-home-screen-widgets.md)

## Context

ADR 0006 fed the widgets a 24-hour verdict timeline from `GET /verdict`. Tonnta
now gives no verdict, reason or board anywhere: it shows waves, wind, tides and
buoy readings and leaves the call to the surfer. A widget that still showed a
verdict would contradict the app it opens.

## Decision

- Widgets show facts for one named hour: wave height and period, and wind speed,
  direction, state and gusts. They show no verdict, reason or board.
- The worker's `GET /conditions` (schema version 3) returns the next 24 hours of
  those facts in one response. The shared guard in `packages/data` rejects any
  payload that carries a verdict, reason or board.
- Platforms, refresh triggers and the iOS timeline versus the Android current
  hour stay as ADR 0006 set them.

## Options rejected

- **Keep `GET /verdict` and hide the verdict in the layout**: the advice would
  still travel to the device, and one layout change could show it again.
- **Remove the widget**: the one-glance view of the sea is still worth having.

## Consequences

- Widget layouts still read only their props.
- `GET /verdict` serves schema 3 from the same release, so the worker and app
  must ship together.
- Hours not wholly in daylight show a "Dorcha · Dark" label over the same facts,
  rather than a different call.
