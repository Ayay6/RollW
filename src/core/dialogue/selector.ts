import type { Rng } from "../types";

/**
 * Dialogue selector for the copy pack (src/data/dialogue.zh-CN.json).
 *
 * 1. Keep entries for the event whose conditions all match the context:
 *    - `min_<field>`: numeric lower bound on context `<field>`;
 *    - `local_hour_range: [a, b]`: context `local_hour` within a..b, inclusive;
 *    - anything else: strict equality. A field missing from the context never matches.
 * 2. Keep only the highest priority among the matches (most specific rule wins).
 * 3. Drop IDs used in the last `cooldown_events` picks of the same event.
 *    If that empties the tier, relax the cooldown (never the conditions).
 * 4. Weighted random pick; pass a seeded rng for reproducible picks.
 * No match → null: the UI shows nothing.
 *
 * Templates: `{hero_name}` only. An entry whose variable isn't provided is
 * skipped, so a raw placeholder is never shown.
 */

export type DialogueEvent =
  | "hero_draw"
  | "composition_review"
  | "verdict"
  | "loss_streak"
  | "match_loss"
  | "match_win"
  | "queue"
  | "map_reveal"
  | "reroll"
  | "lock"
  | "blame"
  | "blame_footer"
  | "appeal"
  | "exit"
  | "idle";

export type ConditionValue = string | number | boolean | [number, number];

export interface DialogueEntry {
  id: string;
  event: DialogueEvent | string;
  conditions: Record<string, ConditionValue>;
  text: string;
  priority: number;
  weight: number;
  cooldown_events: number;
}

export type DialogueContext = Record<string, string | number | boolean | null | undefined>;
export type DialogueVars = { hero_name?: string };

/** Recent picks per event, newest last. */
export type DialogueHistory = Record<string, string[]>;

export interface Line {
  id: string;
  text: string;
}

const VAR = /\{(\w+)\}/g;

export function matches(cond: Record<string, ConditionValue>, ctx: DialogueContext): boolean {
  for (const [key, want] of Object.entries(cond)) {
    if (key === "local_hour_range") {
      const h = ctx.local_hour;
      if (typeof h !== "number" || !Array.isArray(want)) return false;
      if (h < want[0] || h > want[1]) return false;
    } else if (key.startsWith("min_")) {
      const v = ctx[key.slice(4)];
      if (typeof v !== "number" || typeof want !== "number" || v < want) return false;
    } else {
      const v = ctx[key];
      if (v === undefined || v === null || v !== want) return false;
    }
  }
  return true;
}

/** Fill `{hero_name}`; null if a variable is missing or unknown. */
export function fill(text: string, vars: DialogueVars): string | null {
  let ok = true;
  const out = text.replace(VAR, (_, name: string) => {
    const v = (vars as Record<string, string | undefined>)[name];
    if (!v) ok = false;
    return v ?? "";
  });
  return ok ? out : null;
}

export function selectLine(
  entries: readonly DialogueEntry[],
  event: DialogueEvent,
  ctx: DialogueContext = {},
  opts: { history?: DialogueHistory; rng?: Rng; vars?: DialogueVars } = {},
): Line | null {
  const { history = {}, rng = Math.random, vars = {} } = opts;
  const usable = entries.filter((e) => e.event === event && matches(e.conditions, ctx) && fill(e.text, vars) !== null);
  if (usable.length === 0) return null;

  const top = Math.max(...usable.map((e) => e.priority));
  const tier = usable.filter((e) => e.priority === top);
  const recent = history[event] ?? [];
  const fresh = tier.filter((e) => !recent.slice(-Math.max(0, e.cooldown_events)).includes(e.id));
  // Cooldown exhausted: relax it, preferring whatever was used longest ago.
  const pool = fresh.length > 0 ? fresh : leastRecent(tier, recent);

  const total = pool.reduce((a, e) => a + Math.max(0, e.weight), 0);
  let r = rng() * (total || pool.length);
  let chosen = pool[pool.length - 1];
  for (const e of pool) {
    r -= total ? Math.max(0, e.weight) : 1;
    if (r < 0) {
      chosen = e;
      break;
    }
  }
  return { id: chosen.id, text: fill(chosen.text, vars)! };
}

function leastRecent(tier: DialogueEntry[], recent: string[]): DialogueEntry[] {
  const age = (e: DialogueEntry) => recent.lastIndexOf(e.id); // -1 = never
  const oldest = Math.min(...tier.map(age));
  return tier.filter((e) => age(e) === oldest);
}

/** Append a pick to the history, keeping only what any cooldown could need. */
export function record(history: DialogueHistory, event: string, id: string, keep = 32): DialogueHistory {
  const list = [...(history[event] ?? []), id].slice(-keep);
  return { ...history, [event]: list };
}
