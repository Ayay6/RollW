/**
 * Hand-rolled validators for external data. No runtime dependencies, so the
 * app and the Node sync script (scripts/sync-data.ts) share them.
 *
 * Policy: malformed *items* are dropped and reported; a malformed *set*
 * (wrong shape, or suspiciously few items, e.g. a half-broken scrape)
 * is rejected so the caller keeps its last-known-good copy.
 */

export type Result<T> =
  | { ok: true; value: T; dropped: string[] }
  | { ok: false; errors: string[] };

export type RoleKey = "tank" | "damage" | "support";
const ROLE_KEYS: readonly string[] = ["tank", "damage", "support"];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isUrl = (v: unknown): v is string => isStr(v) && v.startsWith("https://");
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const optUrl = (v: unknown): string | undefined => (isUrl(v) ? v : undefined);
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isStr) : []);

function validateList<T>(
  raw: unknown,
  label: string,
  min: number,
  item: (v: unknown, i: number) => T | string,
): Result<T[]> {
  if (!Array.isArray(raw)) return { ok: false, errors: [`${label}: expected an array`] };
  const value: T[] = [];
  const dropped: string[] = [];
  raw.forEach((v, i) => {
    const r = item(v, i);
    if (typeof r === "string") dropped.push(`${label}[${i}]: ${r}`);
    else value.push(r);
  });
  if (value.length < min) {
    return { ok: false, errors: [`${label}: only ${value.length} valid items (need ≥ ${min})`, ...dropped] };
  }
  return { ok: true, value, dropped };
}

// ---------- /heroes ----------

export interface HeroListItem {
  key: string;
  name: string;
  role: RoleKey;
  subrole?: string;
  portrait?: string;
  gamemodes: string[];
}

export function validateHeroList(raw: unknown, min = 20): Result<HeroListItem[]> {
  return validateList(raw, "heroes", min, (v) => {
    if (!isObj(v)) return "not an object";
    if (!isStr(v.key) || !isStr(v.name)) return "missing key/name";
    if (!isStr(v.role) || !ROLE_KEYS.includes(v.role)) return `${v.key}: unknown role ${String(v.role)}`;
    return {
      key: v.key,
      name: v.name,
      role: v.role as RoleKey,
      subrole: isStr(v.subrole) ? v.subrole : undefined,
      portrait: optUrl(v.portrait),
      gamemodes: strArray(v.gamemodes),
    };
  });
}

// ---------- /heroes/{key} ----------

export interface HeroDetail {
  key: string;
  subrole?: string;
  hitpoints?: { health: number; armor: number; shields: number; total: number };
  /** Names and icon URLs only; Blizzard's ability descriptions are not stored. */
  abilities: { name: string; icon?: string }[];
}

export function validateHeroDetail(key: string, raw: unknown): Result<HeroDetail> {
  if (!isObj(raw)) return { ok: false, errors: [`hero ${key}: not an object`] };
  const abilities = Array.isArray(raw.abilities)
    ? raw.abilities.filter(isObj).filter((a) => isStr(a.name)).map((a) => ({ name: a.name as string, icon: optUrl(a.icon) }))
    : [];
  if (abilities.length === 0) return { ok: false, errors: [`hero ${key}: no abilities`] };
  const hp = isObj(raw.hitpoints) ? raw.hitpoints : null;
  const hitpoints =
    hp && isNum(hp.health) && isNum(hp.total)
      ? { health: hp.health, armor: isNum(hp.armor) ? hp.armor : 0, shields: isNum(hp.shields) ? hp.shields : 0, total: hp.total }
      : undefined;
  return { ok: true, value: { key, subrole: isStr(raw.subrole) ? raw.subrole : undefined, hitpoints, abilities }, dropped: [] };
}

// ---------- /maps ----------

export interface MapItem {
  key: string;
  name: string;
  gamemodes: string[];
  /** Where the map is used: "standard" (regular queues), "stadium", "arcade". */
  uses?: string[];
  screenshot?: string;
  location?: string;
  country_code?: string;
}

export function validateMapList(raw: unknown, min = 20): Result<MapItem[]> {
  return validateList(raw, "maps", min, (v) => {
    if (!isObj(v)) return "not an object";
    if (!isStr(v.key) || !isStr(v.name)) return "missing key/name";
    const gamemodes = strArray(v.gamemodes);
    if (gamemodes.length === 0) return `${v.key}: no gamemodes`;
    return {
      key: v.key,
      name: v.name,
      gamemodes,
      ...(strArray(v.uses).length > 0 && { uses: strArray(v.uses) }),
      screenshot: optUrl(v.screenshot),
      location: isStr(v.location) ? v.location : undefined,
      country_code: isStr(v.country_code) ? v.country_code : undefined,
    };
  });
}

// ---------- /gamemodes ----------

export interface GamemodeItem {
  key: string;
  name: string;
  icon?: string;
  screenshot?: string;
}

export function validateGamemodeList(raw: unknown, min = 5): Result<GamemodeItem[]> {
  return validateList(raw, "gamemodes", min, (v) => {
    if (!isObj(v)) return "not an object";
    if (!isStr(v.key) || !isStr(v.name)) return "missing key/name";
    return { key: v.key, name: v.name, icon: optUrl(v.icon), screenshot: optUrl(v.screenshot) };
  });
}

// ---------- /roles ----------

export interface RoleItem {
  key: RoleKey;
  name: string;
  icon?: string;
}

export function validateRoleList(raw: unknown): Result<RoleItem[]> {
  const r = validateList(raw, "roles", 3, (v) => {
    if (!isObj(v)) return "not an object";
    if (!isStr(v.key) || !ROLE_KEYS.includes(v.key)) return `unknown role ${String(isObj(v) ? v.key : v)}`;
    return { key: v.key as RoleKey, name: isStr(v.name) ? v.name : v.key, icon: optUrl(v.icon) };
  });
  if (r.ok && new Set(r.value.map((x) => x.key)).size !== 3) return { ok: false, errors: ["roles: missing a role"] };
  return r;
}

// ---------- /heroes/stats ----------

export interface HeroStat {
  hero: string;
  pickrate: number;
  winrate: number;
  banrate: number;
}

const pct = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 100;

export function validateHeroStats(raw: unknown, min = 20): Result<HeroStat[]> {
  return validateList(raw, "stats", min, (v) => {
    if (!isObj(v)) return "not an object";
    if (!isStr(v.hero)) return "missing hero";
    // Never fill gaps: an entry without real numbers is dropped, not zeroed.
    if (!pct(v.pickrate) || !pct(v.winrate) || !pct(v.banrate)) return `${v.hero}: missing or out-of-range rates`;
    return { hero: v.hero, pickrate: v.pickrate, winrate: v.winrate, banrate: v.banrate };
  });
}
