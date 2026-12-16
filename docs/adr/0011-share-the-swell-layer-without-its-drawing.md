# 0011. Share the swell layer without its drawing

- Status: Proposed
- Date: 2026-12-15

## Context

The website's map draws a moving swell layer. The app's map needs the same
layer. The loading, the reading under a point, the band and crest shapes and
the motion were all written inside the website, so the app could not use them.
The two screens also draw differently: the website with SVG and CSS keyframes,
the app with `react-native-svg` and Reanimated 4.

## Decision

- A feature package, `@tonnta/feature-map-swell`, holds the swell layer without
  any drawing: the loader hook, frame loading and retry, the reading under a
  point, the reading point's keyboard moves, the scene shapes, the crest layers
  and the words a screen shows.
- A screen gives the package a `SwellSource`: where the run's manifest and
  frame bytes come from, and whether the run is a sample. The package does not
  know which screen it serves.
- A movement is plain data: keyframes, duration and delay. The website turns it
  into CSS keyframes and the app turns it into Reanimated keyframe objects.
- The website and the app each keep a thin renderer that draws what the package
  returns.

## Options rejected

- **Keep the logic in the website and copy it into the app**: two copies of the
  loading, reading and motion rules drift apart.
- **Share the drawn components**: the website and the app draw with different
  libraries, so a shared component would need one of them to change.

## Consequences

- A fix to loading, readings or motion lands on both screens at once.
- The package has no drawing to test, so its rules are unit tested as pure
  functions.
- This is a spike. The app has no reader for the published frame images yet, so
  outside end-to-end builds it shows no swell layer. Memory and frame rate are
  not measured on a phone, and Android is not run.
- Revisit if a second feature wants the same layout, or if the app's reader
  needs something `SwellSource` cannot express.
