import { fetchJson, type FetchJsonOptions } from "./http";
import type { Result } from "./schema";

/**
 * Runtime data layer: every resource has three tiers.
 *   1. live      — fetched from the API, validated
 *   2. cache     — the last live copy that passed validation (last-known-good)
 *   3. snapshot  — bundled at build time by `npm run sync:data`
 *
 * Reads are synchronous (cache or snapshot), so drawing a hero never waits
 * for the network. Refreshes run in the background and only replace data
 * that validates.
 */

export type DataSource = "live" | "cache" | "snapshot";

export interface Synced<T> {
  data: T;
  source: DataSource;
  /** When the data itself was fetched (snapshot: when it was synced). */
  syncedAt: number | null;
  /** Last refresh problem, if the newest attempt failed. */
  error?: string;
}

export interface Resource<T> {
  id: string;
  url: string;
  validate: (raw: unknown) => Result<T>;
  snapshot: { data: T; syncedAt: string | null };
  ttlMs: number;
}

/** Minimal storage interface so tests can run without a browser. */
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const cacheKey = (id: string) => `uts.data.${id}.v2`;

function store(): KV | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readCache<T>(res: Resource<T>, kv: KV | null): Synced<T> | null {
  try {
    const raw = kv?.getItem(cacheKey(res.id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: unknown; syncedAt: number };
    // Re-validate: the schema may have tightened since this was stored.
    const r = res.validate(parsed.data);
    return r.ok ? { data: r.value, source: "cache", syncedAt: parsed.syncedAt } : null;
  } catch {
    return null;
  }
}

function fromSnapshot<T>(res: Resource<T>): Synced<T> {
  const t = res.snapshot.syncedAt ? Date.parse(res.snapshot.syncedAt) : NaN;
  return { data: res.snapshot.data, source: "snapshot", syncedAt: Number.isFinite(t) ? t : null };
}

/** Best data available right now, without touching the network. */
export function readNow<T>(res: Resource<T>, kv: KV | null = store()): Synced<T> {
  return readCache(res, kv) ?? fromSnapshot(res);
}

export interface RefreshOptions extends FetchJsonOptions {
  force?: boolean;
  kv?: KV | null;
  now?: () => number;
}

/** Refresh in the background. Never throws: on failure returns the best fallback plus the error. */
export async function refresh<T>(res: Resource<T>, opts: RefreshOptions = {}): Promise<Synced<T>> {
  const { force = false, kv = store(), now = Date.now, ...fetchOpts } = opts;
  const cached = readCache(res, kv);
  if (!force && cached?.syncedAt && now() - cached.syncedAt < res.ttlMs) return cached;

  try {
    const r = res.validate(await fetchJson(res.url, fetchOpts));
    if (!r.ok) throw new Error(`invalid data: ${r.errors[0]}`);
    const syncedAt = now();
    try {
      kv?.setItem(cacheKey(res.id), JSON.stringify({ data: r.value, syncedAt }));
    } catch {
      /* storage full or unavailable: still use the fresh data this session */
    }
    return { data: r.value, source: "live", syncedAt };
  } catch (err) {
    const fallback = cached ?? fromSnapshot(res);
    return { ...fallback, error: err instanceof Error ? err.message : String(err) };
  }
}
