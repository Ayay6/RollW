import heroesSnapshot from "../data/heroes.json";
import mapsSnapshot from "../data/maps.json";
import { validateHeroList, validateMapList, type HeroListItem, type MapItem } from "./data/schema";
import { readNow, refresh, type DataSource, type Resource, type Synced } from "./data/sync";
import type { Hero } from "./types";

/**
 * Hero and map rosters for the app. Source: OverFast API (unofficial, MIT;
 * scraped from https://overwatch.blizzard.com/en-us/heroes/), refreshed at
 * most daily in the background; falls back to the bundled snapshot.
 */

const API = "https://overfast-api.tekrop.fr";
const DAY = 24 * 60 * 60 * 1000;

const heroesResource: Resource<HeroListItem[]> = {
  id: "heroes",
  url: `${API}/heroes?locale=en-us`,
  validate: (raw) => validateHeroList(raw),
  snapshot: { data: heroesSnapshot.items as HeroListItem[], syncedAt: heroesSnapshot.syncedAt },
  ttlMs: DAY,
};

export const mapsResource: Resource<MapItem[]> = {
  id: "maps",
  url: `${API}/maps`,
  validate: (raw) => validateMapList(raw),
  snapshot: { data: mapsSnapshot.items as MapItem[], syncedAt: mapsSnapshot.syncedAt },
  ttlMs: 7 * DAY,
};

export type HeroSourceKind = DataSource;
export interface HeroRoster {
  heroes: Hero[];
  source: DataSource;
  fetchedAt: number | null;
  error?: string;
}

/** Playable in regular modes only (skip Stadium-only entries). */
function toRoster(s: Synced<HeroListItem[]>): HeroRoster {
  const heroes = s.data
    .filter((h) => h.gamemodes.length === 0 || h.gamemodes.includes("quickplay"))
    .map((h) => ({ key: h.key, name: h.name, role: h.role, portrait: h.portrait }));
  return { heroes, source: s.source, fetchedAt: s.syncedAt, error: s.error };
}

/** Synchronous: cache or snapshot. Used for first paint and every draw. */
export function initialRoster(): HeroRoster {
  return toRoster(readNow(heroesResource));
}

export async function refreshRoster(force = false): Promise<HeroRoster> {
  return toRoster(await refresh(heroesResource, { force }));
}

export function initialMaps(): Synced<MapItem[]> {
  return readNow(mapsResource);
}

export function refreshMaps(force = false): Promise<Synced<MapItem[]>> {
  return refresh(mapsResource, { force });
}

/** Warm the browser cache so the shuffle animation never flashes empty tiles. */
export function preloadPortraits(heroes: Hero[]): void {
  for (const h of heroes) {
    if (!h.portrait) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = h.portrait;
  }
}
