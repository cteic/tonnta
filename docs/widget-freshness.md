# Widget freshness and safe fallback

The widget shows facts only (schema version 3): wave height and period, wind
speed, direction, state and gusts, for one named hour. It shows no verdict,
reason or board.

## iOS

The widget receives a bounded timeline with an unavailable entry at every gap, at
an entry's validity limit, and at source expiry. Source expiry is one hour after
`generatedAt`, regardless of the forecast horizon, so a forecast hour never stays
on screen past its data. Hours not wholly in daylight carry a "Dorcha · Dark"
label over the same facts. Each displayed forecast includes its weekday and time
range.

The SDK hands those entries to WidgetKit. Real-device testing must confirm the
actual scheduling, background, timezone and upgrade behavior. The application
cannot guarantee the operating system repaints at an exact millisecond.

## Android

The installed Expo SDK explicitly supports `updateTimeline` only on iOS and
silently does nothing on Android. Android background work is opportunistic, so a
JavaScript timeout cannot safely expire a persistent snapshot while the app is
asleep or killed.

The Android snapshot therefore names the forecast hour in its footer and says
"Forecast for the hour below. Open Tonnta for the latest." It carries the same
facts as iOS and nothing else.

## Refresh and validation

- Clear the previous widget before waiting on a new network request. Network,
  malformed data, empty coverage and stale responses leave an explicit update
  prompt instead of old conditions.
- Re-evaluate against the completion clock after fetching; requests crossing an
  hour or freshness boundary must not revive expired conditions.
- Bound both response headers and response-body parsing to 15 seconds. If the
  native widget write fails, return failure; do not report the update as done.
- Request background refresh at a 15-minute minimum interval, while recognizing
  the OS can delay or skip it. Safety does not depend on that request running.
- Decode with the shared v3 guard in `packages/data/src/conditions-timeline.ts`.
  Unknown spots, malformed timestamps, non-finite or out-of-range values, any
  schema version other than 3, and any payload carrying a verdict, reason or
  board fail closed.
