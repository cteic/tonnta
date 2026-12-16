import { moonDrawn, solarScene } from './solar';

/**
 * End-to-end builds pin the sky's clock from a link, so tests and matched
 * captures can show any sky at any hour. The website and the app read the
 * same `sky` value: `night`, `day` or an ISO instant.
 */

const STEP_MS = 15 * 60_000;
const DAY_MS = 86_400_000;
/** The moon can stay under the horizon for the whole of a night, so look further for it. */
const MOON_SEARCH_DAYS = 30;

/**
 * The first moment from `now`, in 15-minute steps, when the sky draws `disc`.
 * The sun is found within a day. The moon must be drawn above the horizon.
 */
export function nextDiscClock(
  now: number,
  latitude: number,
  longitude: number,
  disc: 'sun' | 'moon'
): number {
  const days = disc === 'moon' ? MOON_SEARCH_DAYS : 1;
  for (let at = now; at < now + days * DAY_MS; at += STEP_MS) {
    const scene = solarScene(new Date(at), latitude, longitude);
    if (disc === 'moon' ? moonDrawn(scene) : scene.disc === 'sun') return at;
  }
  return now;
}

/** The disc a `sky` link value asks for, or undefined for any other value. */
export function discForSky(sky: string | undefined): 'sun' | 'moon' | undefined {
  if (sky === 'night') return 'moon';
  if (sky === 'day') return 'sun';
  return undefined;
}

/** The `sky` query value of a link, or undefined when the link has none. */
export function skyFromUrl(url: string | null): string | undefined {
  if (url === null) return undefined;
  const match = /[?&]sky=([^&#]*)/.exec(url);
  if (match?.[1] === undefined) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return undefined;
  }
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/**
 * The moment a `sky` value pins the sky to: the next night or day from `now`,
 * or the UTC instant it names. Undefined for any other value.
 */
export function skyClockFor(
  sky: string | undefined,
  now: number,
  latitude: number,
  longitude: number
): number | undefined {
  const disc = discForSky(sky);
  if (disc !== undefined) return nextDiscClock(now, latitude, longitude, disc);
  if (sky === undefined || !ISO_INSTANT.test(sky)) return undefined;
  const at = Date.parse(sky);
  if (!Number.isFinite(at)) return undefined;
  return new Date(at).toISOString().slice(0, 10) === sky.slice(0, 10) ? at : undefined;
}
