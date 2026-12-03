import { localName } from "../names";
import type { Role } from "../types";
import { METRICS, metricCaption, POINT_METRIC, NO_CHANGE, STRENGTHS, SWAP_ENDINGS, VERDICTS, WIN_CONDITIONS, type MetricKey, type VerdictKey } from "./copy";
import { heroProfile, type HeroProfile, type MapProfile, type Style } from "./profiles";

/**
 * 「这能玩？」 — deterministic, explainable composition analysis.
 *
 * Seven internal dimensions (0–100) answer: can this team take space, are its
 * resources balanced, can it threaten the enemy, do its plans line up, does
 * the map allow it, can it adapt, and what does it cost to execute.
 * They become one of seven verdict tones plus a few triggered observations.
 *
 * None of these numbers is a win probability. No hero win rates are used.
 */

export interface Dimensions {
  space: number;
  resource: number;
  firepower: number;
  synergy: number;
  mapFit: number | null;
  adaptability: number;
  /** Higher = harder. */
  execution: number;
}

/** A triggered observation: a short label and one sentence. Only what was actually detected. */
export interface Observation {
  finding: FindingId | "concern";
  label: string;
  text: string;
}

/**
 * Findings: what the engine actually detected, by stable ID. The copy pack's
 * composition_review lines are keyed on these; the copy never decides them.
 * Ordered most important first.
 */
export type FindingId =
  | "short_range_long_sightlines"
  | "objective_assignment_needed"
  | "healing_access_gap"
  | "high_sustain_demand"
  | "mixed_engagement_timing"
  | "aerial_support_coverage"
  | "limited_range_options"
  | "limited_entry_options"
  | "backline_vulnerability"
  | "coherent_comp"
  | "unusual_viable_comp"
  | "unknown";

export interface Analysis {
  heroes: string[];
  dims: Dimensions;
  overall: number;
  innovation: number;
  verdictKey: VerdictKey;
  /** Which pool of 「能不能」 headlines to draw from (dialogue pack event "verdict"). */
  verdictPool: VerdictPool;
  /** For the map pool's specific lines. */
  mapIssue: "highground" | "payload" | "point" | "none";
  verdict: (typeof VERDICTS)[VerdictKey];
  winCondition: string;
  strength: string;
  /** null when there's nothing meaningful to worry about: no forced criticism. */
  concern: string | null;
  adjustment: string;
  /** 2–4 triggered observations, most important first (may be empty). */
  observations: Observation[];
  confidence: "high" | "medium" | "low";
  /** Heroes whose profile was inferred from their subrole (no hand-written data yet). */
  inferredHeroes: string[];
  mapInferred: boolean;
  findings: FindingId[];
  /** The six bars. value null = can't tell (no map picked). */
  metrics: Metric[];
}

/**
 * 非常自信 / 有点道理但不多 / 无条件支持 / 地图相关 / 欲言又止,
 * chosen by how reasonable the composition is.
 */
export type VerdictPool = "confident" | "some_sense" | "support" | "map" | "hesitant";

export function verdictPool(verdict: VerdictKey, overall: number): VerdictPool {
  switch (verdict) {
    case "good":
      return "confident";
    case "normal":
      return overall >= 58 ? "confident" : "some_sense";
    case "coordinate":
      return "some_sense";
    case "hard":
      return "support";
    case "map":
      return "map";
    default:
      return "hesitant"; // unusual, unknown
  }
}

function mapIssue(core: Core, map: MapProfile | null): Analysis["mapIssue"] {
  if (!map) return "none";
  const ps = core.ctx.ps;
  if (map.highGround >= 3 && ps.reduce((a, p) => a + p.highGround, 0) / Math.max(1, ps.length) < 1.6) return "highground";
  if (core.ctx.objTerm <= -6) return ["escort", "hybrid", "push"].includes(map.mode) ? "payload" : "point";
  return "none";
}

export interface Metric {
  key: MetricKey;
  label: string;
  value: number | null;
  caption: string;
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** 推车意愿: how many of the five like standing on the objective (0–3 each), nudged by the map's needs. */
function objectiveWill(core: Core, map: MapProfile | null): number {
  const ps = core.ctx.ps;
  const avg = ps.reduce((a, p) => a + p.objective, 0) / Math.max(1, ps.length);
  return clamp(18 + avg * 26 + (map ? core.ctx.objTerm * 1.5 : 0));
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const nameOf = (key: string) => localName(key) ?? key;

/** Stable pick: the same team always gets the same line. */
function pick<T>(xs: readonly T[], seed: string): T {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return xs[(h >>> 0) % xs.length];
}

function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = sum(xs) / xs.length;
  return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / xs.length);
}

export interface Core {
  dims: Dimensions;
  overall: number;
  innovation: number;
  verdict: VerdictKey;
  dominant: Style | null;
  ctx: {
    ps: HeroProfile[];
    objTerm: number;
    mobileCarry: number;
    supportMobility: number;
    aerialCarry: HeroProfile[];
    airSupport: boolean;
    hasLong: boolean;
  };
}

/** Fast scoring without prose: used by the generator on hundreds of candidates. */
export function scoreComp(keys: string[], map: MapProfile | null): Core {
  const ps = keys.map((k) => heroProfile(k));
  const n = Math.max(1, ps.length);
  const supports = ps.filter((p) => p.role === "support");
  const carries = ps.filter((p) => p.role !== "support");

  // --- resource supply vs demand, plus whether supports can reach who needs them
  const supply = sum(supports.map((p) => p.healSustain + 0.6 * p.healBurst + 0.4 * p.utility));
  const demand = sum(ps.map((p) => p.demand));
  const mobileCarry = carries.filter((p) => p.mobility >= 3).length;
  const supportMobility = supports.length ? sum(supports.map((p) => p.mobility)) / supports.length : 0;
  const aerialCarry = carries.filter((p) => p.aerial);
  const airSupport = supports.some((p) => p.aerial || (p.mobility >= 3 && p.healSustain >= 2));
  let resource = 55 + (supply - demand * 0.75) * 8 * (5 / n);
  if (mobileCarry >= 2 && supportMobility < 1.5) resource -= 12;
  if (aerialCarry.length && !airSupport) resource -= 8 * aerialCarry.length;

  // --- space: who stands in front
  const frontSum = sum(ps.map((p) => p.frontline));
  const space = 25 + frontSum * 11 * (5 / n);

  // --- firepower: can we threaten at more than one distance?
  const hasLong = carries.some((p) => p.range === 3);
  const hasClose = carries.some((p) => p.range <= 2);
  const firepower = 50 + (hasLong ? 12 : 0) + (hasClose ? 12 : 0) + Math.min(carries.length, 3) * 5;

  // --- synergy: do the plans agree? (heroes may belong to several styles)
  const shares: Record<Style, number> = { dive: 0, brawl: 0, poke: 0 };
  for (const p of ps) for (const s of p.styles) shares[s] += 1 / p.styles.length;
  const [dominant, domCount] = (Object.entries(shares) as [Style, number][]).sort((a, b) => b[1] - a[1])[0];
  const dom = domCount / n;
  const rangeStd = std(ps.map((p) => p.range));
  const diveMismatch = dominant === "dive" ? ps.filter((p) => p.mobility <= 1).length : 0;
  const synergy = 20 + dom * 90 - rangeStd * 18 - diveMismatch * 8;

  // --- map fit (only with a map)
  let mapFit: number | null = null;
  let objTerm = 0;
  if (map) {
    const per = ps.map((p) => {
      let s = 0;
      if (map.sight >= 3) s += p.range === 3 ? 1.5 : p.range === 1 && p.mobility < 3 ? -1.2 : 0;
      if (map.sight <= 1) s += p.range === 1 ? 0.6 : p.range === 3 ? -0.8 : 0;
      s += (map.highGround - 1) * (p.highGround >= 2 ? 0.5 : -0.3);
      s += (map.choke - 1) * (p.styles.includes("brawl") || p.frontline >= 2 ? 0.4 : 0);
      s += (map.flank - 1) * (p.styles.includes("dive") ? 0.3 : 0);
      return s;
    });
    const need = (map.objectiveNeed * 3 + 2) * (n / 5);
    objTerm = Math.max(-15, Math.min(8, (sum(ps.map((p) => p.objective)) - need) * 3));
    mapFit = clamp(52 + (sum(per) / n) * 22 + objTerm);
  }

  const distinct = (Object.values(shares) as number[]).filter((v) => v >= 0.5).length;
  const adaptability = 30 + distinct * 12 + sum(ps.map((p) => p.utility)) * 2.5 + (hasLong && hasClose ? 8 : 0);

  const avgDiff = sum(ps.map((p) => p.difficulty)) / n;
  const execution = 15 + avgDiff * 20 + (dominant === "dive" && dom > 0.5 ? 10 : 0) + (100 - clamp(synergy)) * 0.2;

  const dims: Dimensions = {
    space: clamp(space),
    resource: clamp(resource),
    firepower: clamp(firepower),
    synergy: clamp(synergy),
    mapFit,
    adaptability: clamp(adaptability),
    execution: clamp(execution),
  };

  // Heuristic weights (not validated): map 25, synergy 30, resources 25, the rest 20.
  // Without a map its weight is redistributed proportionally.
  const rest = (dims.space + dims.firepower + dims.adaptability) / 3;
  const overall = clamp(
    dims.mapFit === null
      ? (dims.synergy * 30 + dims.resource * 25 + rest * 20) / 75
      : (dims.mapFit * 25 + dims.synergy * 30 + dims.resource * 25 + rest * 20) / 100,
  );
  const innovation = clamp(105 - dims.synergy * 0.55 - overall * 0.35 + rangeStd * 10);

  // The verdict's tone follows how hard the plan is to execute, never a win chance.
  const inferred = ps.filter((p) => p.review === "inferred").length;
  const verdict: VerdictKey =
    inferred >= 2
      ? "unknown"
      : dims.mapFit !== null && dims.mapFit < 45 && dims.synergy >= 45
        ? "map"
        : innovation >= 70 && overall >= 48
          ? "unusual"
          : dims.synergy < 45
            ? "coordinate"
            : overall < 42 || dims.execution >= 70
              ? "hard"
              : overall >= 64 && dims.synergy >= 65
                ? "good"
                : "normal";

  return {
    dims,
    overall,
    innovation,
    verdict,
    dominant: dom >= 0.5 ? dominant : null,
    ctx: { ps, objTerm, mobileCarry, supportMobility, aerialCarry, airSupport, hasLong },
  };
}

// ---------- prose ----------

function findConcern(c: Core, map: MapProfile | null): string | null {
  const { dims, ctx } = c;
  const tank = ctx.ps.find((p) => p.role === "tank");
  const payload = map && ["escort", "hybrid", "push"].includes(map.mode);

  if (tank && tank.demand >= 3 && dims.resource < 55) return `${nameOf(tank.key)}要的奶比较多，这队奶量偏紧。`;
  if (ctx.aerialCarry.length >= 2 && !ctx.airSupport) return "两个人在天上，地面的奶不太够得着。";
  if (ctx.aerialCarry.length === 1 && !ctx.airSupport) return `${nameOf(ctx.aerialCarry[0].key)}在天上，奶不太够得着，注意血量。`;
  if (map && map.sight >= 3 && !ctx.hasLong) return "五个人凑不出一把长枪，这图枪线还挺长。";
  if (map && ctx.objTerm <= -6) return payload ? "所以谁推车？" : "所以谁站点？";
  if (ctx.mobileCarry >= 2 && ctx.supportMobility < 1.5) return "前面冲得快，奶跟得有点累。";
  if (dims.synergy < 45) return "都有思路，就是不太一样。";
  if (dims.execution >= 70) return "要配合的地方挺多，语音开着。";
  if (dims.space < 40) return "前面没什么人顶，多找掩体。";
  if (dims.resource < 45) return "奶是有的，能不能奶到另说。";
  return null; // nothing worth inventing
}

export function findFindings(c: Core, map: MapProfile | null, concern: string | null, inferred: number): FindingId[] {
  const { dims, ctx, overall, innovation, verdict } = c;
  const out: FindingId[] = [];
  const supports = ctx.ps.filter((p) => p.role === "support");
  const carries = ctx.ps.filter((p) => p.role !== "support");
  const tank = ctx.ps.find((p) => p.role === "tank");

  // Not enough hand-written data to say anything specific.
  if (inferred >= 2) return ["unknown"];

  if (map && map.sight >= 3 && !ctx.hasLong) out.push("short_range_long_sightlines");
  if (map && ctx.objTerm <= -6) out.push("objective_assignment_needed");
  if ((ctx.aerialCarry.length > 0 && !ctx.airSupport) || (ctx.mobileCarry >= 2 && ctx.supportMobility < 1.5)) out.push("healing_access_gap");
  if (tank && tank.demand >= 3 && dims.resource < 55) out.push("high_sustain_demand");
  if (dims.synergy < 45) out.push("mixed_engagement_timing");
  if (ctx.aerialCarry.length >= 2) out.push("aerial_support_coverage");
  if (!ctx.hasLong && (!map || map.sight === 2)) out.push("limited_range_options");
  if (c.dominant === "poke" && dims.space < 50 && !carries.some((p) => p.mobility >= 3)) out.push("limited_entry_options");
  if (supports.length >= 2 && supports.every((p) => p.mobility <= 1 && p.frontline === 0) && !carries.some((p) => p.role === "damage" && p.range === 1))
    out.push("backline_vulnerability");
  if (overall >= 42 && innovation >= 70) out.push("unusual_viable_comp");
  if (out.length === 0 && (verdict === "good" || verdict === "normal") && overall >= 60 && concern === null) out.push("coherent_comp");
  return out;
}

/** One line per triggered finding: the 动态战术观察. */
function observe(findings: FindingId[], c: Core, map: MapProfile | null, concern: string | null): Observation[] {
  const tank = c.ctx.ps.find((p) => p.role === "tank");
  const payload = !!map && ["escort", "hybrid", "push"].includes(map.mode);
  const text: Record<FindingId, [string, string]> = {
    limited_range_options: ["长枪", "五个人凑不出一把长枪。"],
    short_range_long_sightlines: ["接近对手", "枪线长，借掩体一起压过去。"],
    objective_assignment_needed: payload ? ["谁推车", "先商量一下谁陪车。"] : ["谁站点", "先商量好谁站点。"],
    mixed_engagement_timing: ["集合", "约好一起进就行。"],
    healing_access_gap: ["奶够不够", "奶是有的，能不能奶到另说。"],
    high_sustain_demand: ["T的游戏体验", `${tank ? nameOf(tank.key) : "T"}这把记得多看两眼。`],
    aerial_support_coverage: ["天上", "天上挺热闹的，地面也照顾一下。"],
    limited_entry_options: ["怎么进", "火力够了，先想想怎么进去。"],
    backline_vulnerability: ["后排", "后排两位互相照顾一下。"],
    coherent_comp: ["好不好打", "这套不用研究，直接打。"],
    unusual_viable_comp: ["有点东西", "思路不常见，但有赢法。"],
    unknown: ["资料", "有新英雄，资料还不全。"],
  };
  const out: Observation[] = findings.map((f) => ({ finding: f, label: text[f][0], text: text[f][1] }));
  // A concern no finding covers still deserves a mention.
  const specific = findings.filter((f) => f !== "coherent_comp" && f !== "unusual_viable_comp" && f !== "unknown");
  if (concern && specific.length === 0) out.push({ finding: "concern", label: "注意", text: concern });
  return out.slice(0, 4);
}

function findStrength(c: Core): string {
  const { dims, ctx } = c;
  if (ctx.aerialCarry.length && ctx.airSupport) return STRENGTHS.air;
  const options: [number, string][] = [
    [dims.space, STRENGTHS.space],
    [dims.resource, STRENGTHS.resource],
    [dims.firepower, STRENGTHS.firepower],
    [dims.synergy, STRENGTHS.synergy],
    [dims.mapFit ?? 0, STRENGTHS.mapFit],
    [dims.adaptability, STRENGTHS.adaptability],
  ];
  return options.sort((a, b) => b[0] - a[0])[0][1];
}

const DIM_ZH: Record<keyof Dimensions, string> = {
  space: "正面",
  resource: "奶量",
  firepower: "火力",
  synergy: "配合",
  mapFit: "打这张图",
  adaptability: "应变",
  execution: "难度",
};

export interface Swap {
  /** Slot index. */
  i: number;
  to: string;
  /** The dimension that improves most. */
  dim: keyof Dimensions;
  delta: number;
}

/**
 * Counterfactual: swap one hero at a time for a same-role alternative and
 * see whether the team's structure meaningfully improves. Suggests, never blames.
 * `only` restricts the search to one slot.
 */
export function bestSwap(
  keys: string[],
  map: MapProfile | null,
  pool: { key: string; role: Role }[],
  opts: { locked?: boolean[]; only?: number; minDelta?: number; base?: Core } = {},
): Swap | null {
  const { locked = [], only, minDelta = 5 } = opts;
  const base = opts.base ?? scoreComp(keys, map);
  let best: Swap | null = null;
  keys.forEach((from, i) => {
    if (locked[i] || (only !== undefined && i !== only)) return;
    const role = heroProfile(from).role;
    for (const cand of pool) {
      // Only suggest heroes we actually have a hand-written profile for.
      if (cand.role !== role || keys.includes(cand.key) || heroProfile(cand.key).review === "inferred") continue;
      const next = scoreComp(keys.map((k, j) => (j === i ? cand.key : k)), map);
      const delta = next.overall - base.overall;
      if (delta < minDelta || (best && delta <= best.delta)) continue;
      const gains = (Object.keys(base.dims) as (keyof Dimensions)[])
        .map((d) => [d, d === "execution" ? (base.dims[d] ?? 0) - (next.dims[d] ?? 0) : (next.dims[d] ?? 0) - (base.dims[d] ?? 0)] as const)
        .sort((a, b) => b[1] - a[1]);
      best = { i, to: cand.key, delta, dim: gains[0][0] };
    }
  });
  return best;
}

export function swapPhrase(s: Swap): string {
  return `${DIM_ZH[s.dim]}${s.dim === "execution" ? "会低一点" : "会好一点"}`;
}

function findAdjustment(keys: string[], map: MapProfile | null, base: Core, pool: { key: string; role: Role }[], locked: boolean[]): string {
  const b = bestSwap(keys, map, pool, { locked, base });
  if (!b) return NO_CHANGE;
  return `${nameOf(keys[b.i])}换成${nameOf(b.to)}，${swapPhrase(b)}。${pick(SWAP_ENDINGS, keys.join())}`;
}

export function analyzeComp(
  keys: string[],
  map: MapProfile | null,
  pool: { key: string; role: Role }[] = [],
  locked: boolean[] = [],
): Analysis {
  const core = scoreComp(keys, map);
  const { dims, overall, innovation } = core;

  const inferredHeroes = core.ctx.ps.filter((p) => p.review === "inferred").map((p) => p.key);
  const mapInferred = map?.review === "inferred";
  const confidence = inferredHeroes.length >= 2 ? "low" : inferredHeroes.length === 1 || mapInferred ? "medium" : "high";

  const concern = findConcern(core, map);
  const findings = findFindings(core, map, concern, inferredHeroes.length);
  return {
    heroes: keys,
    dims,
    overall,
    innovation,
    verdictKey: core.verdict,
    verdictPool: verdictPool(core.verdict, overall),
    mapIssue: mapIssue(core, map),
    verdict: VERDICTS[core.verdict],
    winCondition: WIN_CONDITIONS[core.dominant ?? "mixed"],
    strength: findStrength(core),
    concern,
    adjustment: findAdjustment(keys, map, core, pool, locked),
    observations: observe(findings, core, map, concern),
    confidence,
    inferredHeroes,
    mapInferred,
    findings,
    metrics: (Object.keys(METRICS) as MetricKey[]).map((key) => {
      const control = key === "objective" && map?.mode === "control";
      const value = { mapRespect: dims.mapFit, unity: dims.synergy, execution: dims.execution, objective: objectiveWill(core, map) }[key];
      const label = control ? POINT_METRIC[0] : METRICS[key][0];
      return { key, label, value, caption: value === null ? "没选图，先不评。" : metricCaption(key, value, control) };
    }),
  };
}
