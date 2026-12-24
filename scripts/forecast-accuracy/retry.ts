/** Waits between attempts, in milliseconds. Five attempts in all. */
export const RETRY_WAITS_MS: readonly number[] = [5_000, 20_000, 60_000, 180_000];

/** A failure that another attempt will not fix, such as HTTP 404. */
export class PermanentError extends Error {}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause: unknown = error.cause;
  if (cause instanceof Error) return `${error.message} (${cause.message})`;
  return error.message;
}

/**
 * Runs a task, and runs it again after each wait when it fails. A source that
 * drops one request would otherwise leave a six-hour hole in the record.
 */
export async function withRetry<T>(
  task: () => Promise<T>,
  sleep: (ms: number) => Promise<void>,
  waitsMs: readonly number[] = RETRY_WAITS_MS
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= waitsMs.length; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      if (error instanceof PermanentError) throw error;
      lastError = error;
      const wait = waitsMs[attempt];
      if (wait !== undefined) await sleep(wait);
    }
  }
  throw new Error(`${describe(lastError)}, after ${waitsMs.length + 1} attempts`);
}
