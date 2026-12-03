import { describe, expect, it, vi } from "vitest";
import gamemodes from "../../data/gamemodes.json";
import heroes from "../../data/heroes.json";
import maps from "../../data/maps.json";
import roles from "../../data/roles.json";
import stats from "../../data/stats_latest.json";
import { backoffDelay, fetchJson, HttpError } from "./http";
import { validateGamemodeList, validateHeroList, validateHeroStats, validateMapList, validateRoleList, type HeroListItem } from "./schema";
import { readNow, refresh, type KV, type Resource } from "./sync";

// ---------- helpers ----------

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

const noSleep = { sleep: async () => {}, random: () => 0 };

function memoryKV(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const fakeHero = (key: string, role = "damage") => ({ key, name: key.toUpperCase(), role, gamemodes: ["quickplay"] });
const manyHeroes = (n: number) => Array.from({ length: n }, (_, i) => fakeHero(`h${i}`, ["tank", "damage", "support"][i % 3]));

function heroResource(snapshotData: HeroListItem[] = []): Resource<HeroListItem[]> {
  return {
    id: "test-heroes",
    url: "https://example.test/heroes",
    validate: (raw) => validateHeroList(raw),
    snapshot: { data: snapshotData, syncedAt: "2026-12-01T00:00:00.000Z" },
    ttlMs: 1000,
  };
}

// ---------- schema ----------

describe("bundled snapshots pass their own schema", () => {
  it("heroes, maps, gamemodes, roles, stats", () => {
    expect(validateHeroList(heroes.items).ok).toBe(true);
    expect(validateMapList(maps.items).ok).toBe(true);
    expect(validateGamemodeList(gamemodes.items).ok).toBe(true);
    expect(validateRoleList(roles.items).ok).toBe(true);
    for (const region of Object.values(stats.regions)) expect(validateHeroStats(region).ok).toBe(true);
  });

  it("every stats entry refers to a known hero", () => {
    const keys = new Set(heroes.items.map((h) => h.key));
    for (const region of Object.values(stats.regions)) for (const s of region) expect(keys).toContain(s.hero);
  });
});

describe("schema validation", () => {
  it("drops malformed items but keeps the set", () => {
    const r = validateHeroList([...manyHeroes(25), { key: "bad", name: "Bad", role: "wizard" }, "nope"]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toHaveLength(25);
      expect(r.dropped).toHaveLength(2);
    }
  });

  it("rejects a suspiciously small set (half-broken scrape)", () => {
    expect(validateHeroList(manyHeroes(5)).ok).toBe(false);
  });

  it("rejects non-arrays and error payloads", () => {
    expect(validateHeroList({ error: "Not Found" }).ok).toBe(false);
    expect(validateMapList(null).ok).toBe(false);
  });

  it("never fills in missing statistics", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ hero: `h${i}`, pickrate: 5, winrate: 50, banrate: 1 }));
    const r = validateHeroStats([...rows, { hero: "ghost", pickrate: null, winrate: 50, banrate: 1 }, { hero: "odd", pickrate: 140, winrate: 50, banrate: 1 }]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.map((s) => s.hero)).not.toContain("ghost");
      expect(r.value.map((s) => s.hero)).not.toContain("odd");
    }
  });

  it("requires all three roles", () => {
    expect(validateRoleList([{ key: "tank", name: "Tank" }, { key: "damage", name: "Damage" }, { key: "damage", name: "D2" }]).ok).toBe(false);
  });
});

// ---------- http ----------

describe("fetchJson", () => {
  it("retries 503 with backoff, then succeeds", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json([1]));
    const sleep = vi.fn(async () => {});
    await expect(fetchJson("https://x.test", { fetchImpl, sleep, random: () => 0, retries: 3, baseDelayMs: 100 })).resolves.toEqual([1]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual([100, 200]); // exponential
  });

  it("does not retry a 404", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ error: "Not Found" }, 404));
    await expect(fetchJson("https://x.test", { fetchImpl, ...noSleep })).rejects.toBeInstanceOf(HttpError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("honours Retry-After on 429", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(json({}, 429, { "Retry-After": "2" })).mockResolvedValueOnce(json("ok"));
    const sleep = vi.fn(async () => {});
    await fetchJson("https://x.test", { fetchImpl, sleep });
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("retries network failures and gives up after the budget", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchJson("https://x.test", { fetchImpl, retries: 2, ...noSleep })).rejects.toThrow("Failed to fetch");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("caps backoff delay", () => {
    expect(backoffDelay(20, 500, 10_000, () => 0)).toBe(10_000);
  });
});

// ---------- sync tiers ----------

describe("sync: live → cache → snapshot", () => {
  it("reads the snapshot synchronously when nothing is cached", () => {
    const s = readNow(heroResource(manyHeroes(21) as HeroListItem[]), memoryKV());
    expect(s.source).toBe("snapshot");
    expect(s.data).toHaveLength(21);
  });

  it("stores valid live data and serves it from cache next time", async () => {
    const kv = memoryKV();
    const res = heroResource();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(manyHeroes(30)));
    const live = await refresh(res, { kv, fetchImpl, ...noSleep });
    expect(live.source).toBe("live");
    expect(readNow(res, kv).source).toBe("cache");
  });

  it("offline: falls back to last-known-good cache, reporting the error", async () => {
    const kv = memoryKV();
    const res = heroResource();
    await refresh(res, { kv, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(json(manyHeroes(30))), ...noSleep });
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    const r = await refresh(res, { kv, force: true, fetchImpl: offline, ...noSleep });
    expect(r.source).toBe("cache");
    expect(r.data).toHaveLength(30);
    expect(r.error).toMatch(/Failed to fetch/);
  });

  it("invalid live data never overwrites the last-known-good copy", async () => {
    const kv = memoryKV();
    const res = heroResource();
    await refresh(res, { kv, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(json(manyHeroes(30))), ...noSleep });
    const broken = vi.fn<typeof fetch>().mockResolvedValue(json(manyHeroes(3)));
    const r = await refresh(res, { kv, force: true, fetchImpl: broken, ...noSleep });
    expect(r.error).toMatch(/invalid data/);
    expect(readNow(res, kv).data).toHaveLength(30);
  });

  it("offline with no cache: snapshot", async () => {
    const r = await refresh(heroResource(manyHeroes(22) as HeroListItem[]), {
      kv: memoryKV(),
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")),
      ...noSleep,
    });
    expect(r.source).toBe("snapshot");
    expect(r.data).toHaveLength(22);
  });

  it("skips the network while the cache is fresh", async () => {
    const kv = memoryKV();
    const res = heroResource();
    let t = 1_000_000;
    await refresh(res, { kv, now: () => t, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(json(manyHeroes(30))), ...noSleep });
    const fetchImpl = vi.fn<typeof fetch>();
    t += 500; // within ttlMs = 1000
    await refresh(res, { kv, now: () => t, fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
