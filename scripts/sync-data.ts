/**
 * Sync external game data into version-controlled snapshots in src/data/.
 *
 *   npm run sync:data              fetch, validate, write snapshots + report
 *   npm run sync:data -- --rollback  restore the snapshots from before the last sync
 *
 * Source: OverFast API (MIT, unofficial; scrapes Blizzard's public pages).
 * Live limits (checked 2026-12-03, see /docs): 30 req/s per IP, burst 5,
 * 10 concurrent connections; 503 while its Blizzard throttle is engaged.
 * We stay far below that: ≤ 3 concurrent requests, retries with backoff.
 *
 * Policy:
 *   - A resource that fails to fetch or validate keeps its previous file
 *     (last-known-good). Nothing is ever filled in or estimated.
 *   - Per-hero details fall back hero-by-hero to the previous copy.
 *   - Runs with Node ≥ 22.6 type stripping: no build step.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fetchJson, mapLimit } from "../src/core/data/http.ts";
import {
  validateGamemodeList,
  validateHeroDetail,
  validateHeroList,
  validateHeroStats,
  validateMapList,
  validateRoleList,
  type HeroDetail,
  type Result,
} from "../src/core/data/schema.ts";
import { ZH_NAMES } from "../src/core/names.ts";

const API = "https://overfast-api.tekrop.fr";
const DATA_DIR = new URL("../src/data/", import.meta.url);
const PREV_DIR = new URL("../src/data/previous/", import.meta.url);
const REGIONS = ["americas", "europe", "asia"] as const;
const STATS_FILTER = { platform: "pc", gamemode: "competitive" } as const;

type Status = { ok: boolean; count?: number; syncedAt?: string | null; error?: string; dropped?: string[] };
const status: Record<string, Status> = {};
const now = new Date().toISOString();

const file = (name: string) => new URL(name, DATA_DIR);
const readJson = <T>(name: string): T | null => {
  try {
    return JSON.parse(readFileSync(file(name), "utf8")) as T;
  } catch {
    return null;
  }
};
const writeJson = (name: string, data: unknown) => writeFileSync(file(name), JSON.stringify(data, null, 1) + "\n");
const get = (path: string) => fetchJson(API + path, { timeoutMs: 15_000, retries: 3, baseDelayMs: 800 });

function unwrap<T>(name: string, r: Result<T>): T | null {
  if (!r.ok) {
    status[name] = { ok: false, error: r.errors.join("; "), syncedAt: prevSyncedAt(name) };
    return null;
  }
  if (r.dropped.length) status[name] = { ok: true, dropped: r.dropped };
  return r.value;
}

const prevMeta = readJson<{ resources?: Record<string, Status> }>("metadata.json");
const prevSyncedAt = (name: string) => prevMeta?.resources?.[name]?.syncedAt ?? null;

function done(name: string, count: number) {
  status[name] = { ...status[name], ok: true, count, syncedAt: now };
}

async function attempt(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    status[name] = { ok: false, error: String(err instanceof Error ? err.message : err), syncedAt: prevSyncedAt(name) };
  }
}

// ---------- rollback ----------

if (process.argv.includes("--rollback")) {
  if (!existsSync(PREV_DIR)) {
    console.error("No previous snapshot to roll back to.");
    process.exit(1);
  }
  for (const f of readdirSync(PREV_DIR)) copyFileSync(new URL(f, PREV_DIR), file(f));
  console.log("Restored snapshots from src/data/previous/.");
  process.exit(0);
}

// ---------- back up the current snapshot ----------

mkdirSync(PREV_DIR, { recursive: true });
for (const f of readdirSync(DATA_DIR)) if (f.endsWith(".json")) copyFileSync(file(f), new URL(f, PREV_DIR));

// ---------- heroes (en-us + zh-tw) ----------

let heroKeys: string[] = [];

await attempt("heroes", async () => {
  const en = unwrap("heroes", validateHeroList(await get("/heroes?locale=en-us")));
  if (!en) return;
  // Traditional Chinese names are a bonus: a failure here doesn't block the roster.
  let zhTw = new Map<string, string>();
  try {
    const tw = validateHeroList(await get("/heroes?locale=zh-tw"));
    if (tw.ok) zhTw = new Map(tw.value.map((h) => [h.key, h.name]));
  } catch {
    /* keep English-only */
  }
  const items = en.map((h) => ({
    ...h,
    names: { "en-us": h.name, ...(zhTw.has(h.key) && { "zh-tw": zhTw.get(h.key) }), ...(ZH_NAMES[h.key] && { "zh-cn": ZH_NAMES[h.key] }) },
  }));
  writeJson("heroes.json", { schema: 1, syncedAt: now, source: `${API}/heroes`, items });
  heroKeys = items.map((h) => h.key);
  done("heroes", items.length);
});

if (heroKeys.length === 0) heroKeys = (readJson<{ items: { key: string }[] }>("heroes.json")?.items ?? []).map((h) => h.key);

// ---------- hero details (abilities, hitpoints, subrole) ----------

await attempt("hero_details", async () => {
  const prev = readJson<{ items: Record<string, HeroDetail> }>("hero_details.json")?.items ?? {};
  const items: Record<string, HeroDetail> = {};
  const failed: string[] = [];
  await mapLimit(heroKeys, 3, async (key) => {
    try {
      const r = validateHeroDetail(key, await get(`/heroes/${key}?locale=en-us`));
      if (r.ok) return void (items[key] = r.value);
      failed.push(`${key}: ${r.errors.join("; ")}`);
    } catch (err) {
      failed.push(`${key}: ${err instanceof Error ? err.message : err}`);
    }
    if (prev[key]) items[key] = prev[key]; // last-known-good for this hero
  });
  const sorted = Object.fromEntries(Object.keys(items).sort().map((k) => [k, items[k]]));
  writeJson("hero_details.json", { schema: 1, syncedAt: now, source: `${API}/heroes/{key}`, items: sorted });
  done("hero_details", Object.keys(sorted).length);
  if (failed.length) status.hero_details.dropped = failed;
});

// ---------- maps, gamemodes, roles ----------

await attempt("maps", async () => {
  const items = unwrap("maps", validateMapList(await get("/maps")));
  if (!items) return;
  writeJson("maps.json", { schema: 1, syncedAt: now, source: `${API}/maps`, items });
  done("maps", items.length);
});

await attempt("gamemodes", async () => {
  const items = unwrap("gamemodes", validateGamemodeList(await get("/gamemodes")));
  if (!items) return;
  writeJson("gamemodes.json", { schema: 1, syncedAt: now, source: `${API}/gamemodes`, items });
  done("gamemodes", items.length);
});

await attempt("roles", async () => {
  const items = unwrap("roles", validateRoleList(await get("/roles?locale=en-us")));
  if (!items) return;
  writeJson("roles.json", { schema: 1, syncedAt: now, source: `${API}/roles`, items });
  done("roles", items.length);
});

// ---------- hero stats (official rates page, via OverFast) ----------

await attempt("stats", async () => {
  const regions: Record<string, unknown> = {};
  for (const region of REGIONS) {
    const q = new URLSearchParams({ ...STATS_FILTER, region }).toString();
    const r = validateHeroStats(await get(`/heroes/stats?${q}`));
    if (!r.ok) throw new Error(`${region}: ${r.errors[0]}`);
    regions[region] = r.value;
  }
  writeJson("stats_latest.json", {
    schema: 1,
    syncedAt: now,
    source: `${API}/heroes/stats`,
    filters: STATS_FILTER,
    note: "Per-hero rates only. Map- and rank-specific rates exist upstream (map=, competitive_division=) but are not snapshotted. Never average these into a team win chance.",
    regions,
  });
  done("stats", REGIONS.length);
});

// ---------- metadata + data quality report ----------

writeJson("metadata.json", { schema: 1, lastRunAt: now, api: { base: API, docs: `${API}/docs` }, resources: status });

const heroes = readJson<{ items: { key: string; names: Record<string, string> }[] }>("heroes.json")?.items ?? [];
const details = readJson<{ items: Record<string, unknown> }>("hero_details.json")?.items ?? {};
const stats = readJson<{ regions: Record<string, { hero: string }[]> }>("stats_latest.json")?.regions ?? {};
const keys = new Set(heroes.map((h) => h.key));
const statHeroes = new Set(Object.values(stats).flat().map((s) => s.hero));

const lines = [
  "# Data quality report",
  "",
  `Generated ${now} by \`npm run sync:data\`. Developer-facing; not shipped in the UI.`,
  "",
  "## Sync status",
  "",
  "| Resource | Status | Items | Data from | Problem |",
  "| --- | --- | --- | --- | --- |",
  ...Object.entries(status).map(
    ([k, s]) => `| ${k} | ${s.ok ? "ok" : "**FAILED** (kept previous)"} | ${s.count ?? "—"} | ${s.syncedAt ?? "never"} | ${s.error ?? (s.dropped?.length ? `${s.dropped.length} items dropped` : "")} |`,
  ),
  "",
  "## Coverage",
  "",
  `- Heroes missing a Simplified Chinese name: ${list(heroes.filter((h) => !h.names["zh-cn"]).map((h) => h.key))}`,
  `- Heroes missing details: ${list([...keys].filter((k) => !(k in details)))}`,
  `- Heroes with no stats entry: ${list([...keys].filter((k) => !statHeroes.has(k)))}`,
  `- Stats entries for unknown heroes (invalid references): ${list([...statHeroes].filter((k) => !keys.has(k)))}`,
  `- Tactical hero profiles: 0 / ${keys.size} (Phase 2)`,
  `- Map profiles: 0 (Phase 2)`,
  "",
  "## Not available from any API",
  "",
  "- Patch notes: only the HTML page at https://overwatch.blizzard.com/en-us/news/patch-notes/ (no API). Not synced.",
  "- Composition-level or hero-pair statistics.",
  "",
  ...Object.entries(status).flatMap(([k, s]) => (s.dropped?.length ? [`## Dropped in ${k}`, "", ...s.dropped.map((d) => `- ${d}`), ""] : [])),
];
writeFileSync(file("quality-report.md"), lines.join("\n"));

function list(xs: string[]): string {
  return xs.length ? xs.join(", ") : "none";
}

const failed = Object.entries(status).filter(([, s]) => !s.ok);
for (const [k, s] of Object.entries(status)) console.log(`${s.ok ? "ok  " : "FAIL"} ${k.padEnd(13)} ${s.count ?? ""} ${s.error ?? ""}`);
console.log("Report: src/data/quality-report.md");
process.exit(failed.length ? 1 : 0);
