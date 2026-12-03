/**
 * fetch + timeout + retry with exponential backoff. Dependency-free so the
 * app and the Node sync script share it.
 *
 * Retries: network errors, timeouts, 429 and 5xx (OverFast answers 503 while
 * its upstream Blizzard throttle is engaged). Honours Retry-After, capped.
 * Never retries other 4xx: those won't fix themselves.
 */

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
  }
}

export interface FetchJsonOptions {
  timeoutMs?: number;
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Jitter source; inject for deterministic tests. */
  random?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function retryable(err: unknown): boolean {
  if (err instanceof HttpError) return err.status === 429 || err.status >= 500;
  return true; // network failure, timeout, abort
}

export function backoffDelay(attempt: number, base: number, max: number, random: () => number): number {
  const exp = base * 2 ** attempt;
  return Math.min(max, exp + Math.floor(random() * base));
}

export async function fetchJson(url: string, opts: FetchJsonOptions = {}): Promise<unknown> {
  const {
    timeoutMs = 8000,
    retries = 2,
    baseDelayMs = 500,
    maxDelayMs = 10_000,
    fetchImpl = fetch,
    sleep = defaultSleep,
    random = Math.random,
  } = opts;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let retryAfterMs: number | null = null;
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
      if (!res.ok) {
        const ra = Number(res.headers.get("Retry-After"));
        if (Number.isFinite(ra) && ra > 0) retryAfterMs = Math.min(ra * 1000, maxDelayMs);
        throw new HttpError(res.status, url);
      }
      return (await res.json()) as unknown;
    } catch (err) {
      lastErr = err;
      if (attempt === retries || !retryable(err)) break;
      await sleep(retryAfterMs ?? backoffDelay(attempt, baseDelayMs, maxDelayMs, random));
    }
  }
  throw lastErr;
}

/** Run async jobs with bounded concurrency (to stay well inside API limits). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}
