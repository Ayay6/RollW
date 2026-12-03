import { rollTeam } from "../randomizer";
import type { Hero, Rng, Slot } from "../types";
import { scoreComp } from "./analyze";
import type { MapProfile } from "./profiles";

/**
 * Draw modes. Everything except "pure" samples many legal teams (roles,
 * locks and no-duplicates are enforced by rollTeam), scores each one for the
 * mode's taste, then picks randomly among the best few, so two draws in the
 * same mode are rarely identical.
 */
export type DrawMode = "pure" | "win" | "indie";

export const DRAW_MODES: { mode: DrawMode; label: string; hint: string }[] = [
  { mode: "pure", label: "听天由命", hint: "抽到什么玩什么。" },
  { mode: "win", label: "想赢", hint: "按地图挑一套正经阵容。" },
  { mode: "indie", label: "独立科研", hint: "五个人各玩各的，但保证有人奶。" },
];

export interface GenerateOptions {
  mode: DrawMode;
  map: MapProfile | null;
  rng?: Rng;
  /** Candidate teams to sample. ~160 is instant (< 5 ms). */
  budget?: number;
  /** Heroes from the previous draw; overlapping candidates are penalised. */
  avoid?: string[];
}

function taste(mode: DrawMode, keys: string[], map: MapProfile | null): number {
  const c = scoreComp(keys, map);
  switch (mode) {
    case "win":
      return c.overall;
    case "indie": {
      // Everyone on their own plan: every index low, innovation high.
      // The only rule: someone on the team can still heal.
      const healer = c.ctx.ps.some((p) => p.healSustain >= 2);
      if (!healer) return -Infinity;
      return c.innovation * 1.5 - c.dims.synergy * 1.2 - (c.dims.mapFit ?? 0) * 1.8 - c.dims.resource * 1.3 - c.dims.space * 0.7;
    }
    default:
      return 0;
  }
}

export function generateTeam(slots: Slot[], pool: Hero[], opts: GenerateOptions): Slot[] {
  // 独立科研 hunts for extremes, so it looks at more teams and keeps fewer.
  const { mode, map, rng = Math.random, budget = mode === "indie" ? 600 : 160, avoid = [] } = opts;
  if (mode === "pure") return rollTeam(slots, pool, rng);

  const avoidSet = new Set(avoid);
  const scored: { slots: Slot[]; score: number }[] = [];
  for (let i = 0; i < budget; i++) {
    const cand = rollTeam(slots, pool, rng);
    const keys = cand.map((s) => s.heroKey).filter((k): k is string => !!k);
    if (keys.length === 0) return cand;
    const overlap = keys.filter((k) => avoidSet.has(k)).length;
    scored.push({ slots: cand, score: taste(mode, keys, map) - overlap * 6 });
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, Math.max(5, Math.ceil(budget * (mode === "indie" ? 0.015 : 0.06))));
  return top[Math.floor(rng() * top.length)].slots;
}
