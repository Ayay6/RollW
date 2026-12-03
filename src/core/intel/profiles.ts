import heroesData from "../../data/heroes.json";
import heroProfiles from "../../data/hero_profiles.json";
import mapProfiles from "../../data/map_profiles.json";
import mapsData from "../../data/maps.json";
import type { Role } from "../types";

/**
 * Tactical profiles. Every value is the institute's judgement on a small
 * ordinal scale (0–3), never a statistic. Heroes and maps we can't describe
 * confidently get defaults from their official subrole / game mode, and are
 * flagged "inferred" so the analysis can lower its confidence.
 */

export type Style = "dive" | "brawl" | "poke";
export type Review = "draft" | "inferred";

export interface HeroProfile {
  key: string;
  role: Role;
  range: 1 | 2 | 3;
  mobility: number;
  styles: Style[];
  frontline: number;
  healSustain: number;
  healBurst: number;
  utility: number;
  /** How much healing / protection this hero needs from the team. */
  demand: number;
  highGround: number;
  objective: number;
  difficulty: number;
  aerial: boolean;
  review: Review;
}

export interface MapProfile {
  key: string;
  name: string;
  zh?: string;
  mode: string;
  sight: number;
  highGround: number;
  choke: number;
  flank: number;
  /** How much the objective punishes a team that doesn't stand on it. */
  objectiveNeed: number;
  review: Review;
}

type Base = Omit<HeroProfile, "key" | "role" | "review">;

/** Defaults by official subrole, used only when no hand-written profile exists. */
const SUBROLE_DEFAULTS: Record<string, Base> = {
  stalwart: { range: 1, mobility: 1, styles: ["brawl"], frontline: 3, healSustain: 0, healBurst: 0, utility: 2, demand: 2, highGround: 0, objective: 3, difficulty: 2, aerial: false },
  bruiser: { range: 2, mobility: 1, styles: ["brawl"], frontline: 2, healSustain: 0, healBurst: 0, utility: 1, demand: 2, highGround: 0, objective: 2, difficulty: 1, aerial: false },
  initiator: { range: 1, mobility: 3, styles: ["dive"], frontline: 2, healSustain: 0, healBurst: 0, utility: 2, demand: 1, highGround: 3, objective: 1, difficulty: 2, aerial: false },
  flanker: { range: 1, mobility: 3, styles: ["dive"], frontline: 0, healSustain: 0, healBurst: 0, utility: 0, demand: 1, highGround: 2, objective: 1, difficulty: 2, aerial: false },
  recon: { range: 2, mobility: 3, styles: ["dive", "poke"], frontline: 0, healSustain: 0, healBurst: 0, utility: 0, demand: 1, highGround: 3, objective: 0, difficulty: 2, aerial: false },
  sharpshooter: { range: 3, mobility: 1, styles: ["poke"], frontline: 0, healSustain: 0, healBurst: 0, utility: 0, demand: 1, highGround: 2, objective: 0, difficulty: 2, aerial: false },
  specialist: { range: 2, mobility: 1, styles: ["brawl", "poke"], frontline: 0, healSustain: 0, healBurst: 0, utility: 1, demand: 1, highGround: 1, objective: 2, difficulty: 1, aerial: false },
  tactician: { range: 2, mobility: 1, styles: ["poke", "brawl"], frontline: 0, healSustain: 2, healBurst: 1, utility: 2, demand: 1, highGround: 1, objective: 1, difficulty: 2, aerial: false },
  survivor: { range: 2, mobility: 2, styles: ["brawl", "poke"], frontline: 0, healSustain: 2, healBurst: 1, utility: 2, demand: 1, highGround: 2, objective: 1, difficulty: 2, aerial: false },
  medic: { range: 2, mobility: 1, styles: ["brawl"], frontline: 0, healSustain: 3, healBurst: 1, utility: 1, demand: 1, highGround: 1, objective: 1, difficulty: 1, aerial: false },
};

const ROLE_DEFAULT_SUBROLE: Record<Role, string> = { tank: "stalwart", damage: "specialist", support: "tactician" };

const written = heroProfiles.items as Record<string, Omit<Base, "range"> & { range: number; review: string }>;
const heroMeta = new Map((heroesData.items as { key: string; role: Role; subrole?: string }[]).map((h) => [h.key, h]));

const cache = new Map<string, HeroProfile>();

export function heroProfile(key: string, role?: Role): HeroProfile {
  const hit = cache.get(key);
  if (hit) return hit;
  const meta = heroMeta.get(key);
  const r = (meta?.role ?? role ?? "damage") as Role;
  const w = written[key];
  const p: HeroProfile = w
    ? { ...(w as unknown as Base), range: w.range as 1 | 2 | 3, key, role: r, review: "draft" }
    : { ...SUBROLE_DEFAULTS[meta?.subrole ?? ""] ?? SUBROLE_DEFAULTS[ROLE_DEFAULT_SUBROLE[r]], key, role: r, review: "inferred" };
  cache.set(key, p);
  return p;
}

// ---------- maps ----------

const COMPETITIVE_MODES = ["control", "escort", "hybrid", "push", "flashpoint", "clash"];
const MODE_ZH: Record<string, string> = { control: "占领要点", escort: "运载目标", hybrid: "攻防作战", push: "机动推进", flashpoint: "闪点作战", clash: "交锋作战" };

const modeDefaults = mapProfiles.modeDefaults as Record<string, Omit<MapProfile, "key" | "name" | "mode" | "review" | "zh">>;
const zhNames = ((mapProfiles as { zhNames?: Record<string, string> }).zhNames ?? {}) as Record<string, string>;
const writtenMaps = mapProfiles.items as Record<string, { sight: number; highGround: number; choke: number; flank: number; zh?: string }>;

/** Maps in the regular queues, in the competitive modes, with a profile each (written or inferred). */
export const COMPETITIVE_MAPS: MapProfile[] = (mapsData.items as { key: string; name: string; gamemodes: string[]; uses?: string[] }[])
  // Only maps in the regular queues now (no Stadium- or Arcade-only maps).
  .filter((m) => !m.uses || m.uses.includes("standard"))
  .map((m) => ({ m, mode: m.gamemodes.find((g) => COMPETITIVE_MODES.includes(g)) }))
  .filter((x): x is { m: (typeof x)["m"]; mode: string } => !!x.mode)
  .map(({ m, mode }) => {
    const d = modeDefaults[mode];
    const w = writtenMaps[m.key];
    return w
      ? { key: m.key, name: m.name, zh: w.zh, mode, sight: w.sight, highGround: w.highGround, choke: w.choke, flank: w.flank, objectiveNeed: d.objectiveNeed, review: "draft" as const }
      : { key: m.key, name: m.name, zh: zhNames[m.key], mode, ...d, review: "inferred" as const };
  });

const mapIndex = new Map(COMPETITIVE_MAPS.map((m) => [m.key, m]));

export function mapProfile(key: string | null | undefined): MapProfile | null {
  return key ? mapIndex.get(key) ?? null : null;
}

/** 「中文名 English name」; English only when we have no Chinese name yet. */
export function mapLabel(m: MapProfile): string {
  return m.zh ? `${m.zh} ${m.name}` : m.name;
}

/** Short form for prose: Chinese if known. */
export function mapShort(m: MapProfile): string {
  return m.zh ?? m.name;
}

export function modeLabel(mode: string): string {
  return MODE_ZH[mode] ?? mode;
}
