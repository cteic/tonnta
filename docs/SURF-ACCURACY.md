# Surf accuracy: conservative first step

## What changed

The shared surf engine is versioned as `SURF_VERDICT_ENGINE_VERSION`, exported by
`@tonnta/data`. This revision is `donabate-short-period-v1`. Save the identifier,
spot and effective thresholds alongside a forecast snapshot; bump the identifier
when assessment rules change. It does not identify an upstream forecast model or
its issuance time.

Donabate now has an optional `minGoPeriodS` of 4 seconds. An hour that would
otherwise be GO below that period becomes MAYBE, without a board recommendation,
and explicitly says that breaking surf is unconfirmed. Valid flat conditions,
lightning warnings and blown-out wind keep their existing precedence. The rule
uses aggregate modeled mean wave period, not swell or peak period.

**Four seconds is a provisional conservative product rule, not a calibrated local
boundary.** It prevents confident short-period recommendations such as 0.5m at 3s
with 22km/h onshore wind. It neither proves those conditions are flat nor proves
that conditions at or above 4s are surfable. El Cotillo and Flag Beach retain their
existing rules. Personal “good enough” surf need not match another site's rating.

Required wave/wind values must be finite and nonnegative, with directions in
0–360 degrees. Positive wave height requires positive period. Invalid source
hours are omitted, allowing callers to represent missing coverage. A direct
engine call with invalid required inputs returns boardless MAYBE with an explicit
invalid-data explanation, never a claim of flat water. Signed Celsius temperatures
remain valid; optional null/missing readings do not invalidate required inputs.

## What the forecast represents

Open-Meteo's Marine API supplies regional modeled sea conditions. The request
selects no model explicitly and uses its Best Match default. Aggregate wave height
is not measured beach breaking-wave height. Separate wind-wave and swell fields
are available but are not used in this revision. Returned grid coordinates can
differ from the requested beach coordinates. See the
[official Marine API documentation](https://open-meteo.com/en/docs/marine-weather-api).

This adapter does not yet retain returned grid coordinates or model issuance.
A retrieval timestamp is when the app checked the source, not when a model run was
issued. `generationtime_ms` measures response processing time, not model age.
A freshly retrieved forecast is not a fresh observation of surf at the beach.

## Feedback and gated next work

Capture the observation's spot and time separately from submission time, plus
what was actually seen (flat, rideable or messy) separately from session enjoyment.
Link the exact forecast shown, its valid time, retrieval time, raw inputs, engine
version and effective thresholds where available. Later feedback about a beach
visit must not be silently paired with today's forecast. Keep missing historical
snapshots explicitly missing.

Collect observations across conditions before tuning local exposure, sheltering,
period/height response, tide effects, gust rules or model choice. Offshore buoy
readings can provide context, but are not interchangeable with beach surf. Do not
automatically retrain or change thresholds from a single report. Evaluate false-GO
rates, missed surf and sample counts by spot and forecast lead time, with held-out
observations, before claiming improvement. Any personal preference adjustments
should remain distinct from physical forecast calibration and safety warnings.

This change does not establish the precise cause of the reported weekend miss.
That needs the visit time, spot, deployed rules and original forecast evidence.

## Deterministic regression baseline

Run `pnpm test:contract` for the cross-package fixtures in
`scripts/conditions-contract.spec.ts`. These synthetic Open-Meteo responses pass
through the real source adapter, worker HTTP handler, shared v3 decoder and
widget projections without network access. They lock down:

- Schema version 3 output: waves, wind and sea temperature only, with no
  verdict, reason or board anywhere in the response or the widget.
- Missing or invalid current forecast inputs returning an uncached 502, even when
  later hours are valid. The widget fetch rejects that response rather than
  substituting a future hour.
- Wind/marine timestamp alignment and missing future hours remaining unavailable.
- Sunrise/sunset-straddling forecast hours marked as not daylight.
- UTC validity intervals, exclusive expiry and spot-local display across both
  Europe/Dublin daylight-saving changes, independent of the device timezone.

The existing data-package tests cover each required numeric field, optional
readings, scoring precedence, local threshold overrides, astronomical boundaries
and window selection. The contract fixtures cover the seams between those units;
these are regression checks, not evidence of observed beach accuracy or a change
to the provisional thresholds. No live-source availability, native rendering or
production deployment is verified by this suite.

Repeated identical upstream inputs and an explicit clock must produce deeply equal
wire payloads (including reason text) and widget projections. Human-readable
reasons are currently prose, not stable machine-readable reason codes. Versioned
reason codes and forecast evidence/profile metadata in the public payload remain
follow-up contract work; this baseline does not claim that work is complete.

## Measured accuracy against the buoys

`.github/workflows/forecast-accuracy.yml` runs at 00:07, 06:07, 12:07 and 18:07
UTC from `dev`. The code is in `scripts/forecast-accuracy/`. Each run does three
things.

1. **Saves a snapshot.** It stores the raw Open-Meteo wave and wind forecasts,
   seven days ahead, for the four reporting buoys (M2, M3, M5, M6) and every
   Irish spot. It asks for six wave models: Best Match, which Tonnta uses,
   and `meteofrance_wave`, `ecmwf_wam025`, `ncep_gfswave025`, `ewam` and `gwam`.
   It also stores the last 12 hours of buoy readings, the Skerries tide gauge
   and tide prediction, and the fetch time. Each snapshot is a workflow
   artifact kept for 90 days.
2. **Checks the worker.** It compares the production worker's `/conditions`
   for Donabate with the Open-Meteo response to the app's own request, hour by
   hour. A difference that survives a retry after the 15-minute cache fails the
   run. When the retry itself fails, the difference is saved as unconfirmed and
   the run passes. This catches a fault in Tonnta: a shifted hour or a wrong unit.
3. **Scores every snapshot so far.** A forecast is paired with the buoy reading
   at the same station and valid time. The job summary gives bias and mean
   absolute error per variable, buoy, model and lead time (0, 24, 48, 72 and
   120 hours), with the sample count in every cell. Directions use circular
   error. A missing reading or forecast makes no pair.

Run it by hand with `pnpm accuracy:collect --out out` and
`pnpm accuracy:report --in out`. The scorer's tests run in `pnpm test:unit`.

What the scores do not show:

- The buoys are offshore. A good score there does not show that the forecast
  for a beach is right. Nothing measures breaking waves at a beach.
- Lead time counts from the fetch, not from the model run. Open-Meteo does not
  return the run time on this request.
- Buoy readings are used as published. The `QC_Flag` column is saved, not applied.
- The scores change nothing by themselves. A threshold or model change needs
  its own decision, with held-out readings, as the section above says.

### Second forecast for comparison

Each snapshot also reads the public six-day table for Donabate on
surf-forecast.com: one page per run. The report shows how far Tonnta's numbers
sit from theirs. That is disagreement between two forecasts, not accuracy.

Their table lists up to three swells and wind waves per slot, each with its own
height and period. Tonnta shows one total wave height with a mean period. The
two differ by definition before either is wrong, so the report compares
Tonnta's height with their components combined and with their headline swell.

Their terms allow downloading extracts for personal reference and forbid
commercial use of their content without a licence. Their `robots.txt` does not
disallow forecast pages. Their figures stay in the snapshot artifacts and the
job summary. Do not show them in a Tonnta product, and remove this source when
the buoy scores answer the question.
