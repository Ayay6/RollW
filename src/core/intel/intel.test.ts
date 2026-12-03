import { describe, expect, it } from "vitest";
import heroesData from "../../data/heroes.json";
import { seededRng } from "../random";
import { rollTeam } from "../randomizer";
import { defaultSlots } from "../roles";
import type { Hero, Slot } from "../types";
import { analyzeComp, scoreComp } from "./analyze";
import { blame } from "./blame";
import { WIN_CONDITIONS } from "./copy";
import { generateTeam } from "./generate";
import { COMPETITIVE_MAPS, mapProfile } from "./profiles";

/**
 * Tactical regression fixtures. They encode the institute's current reading
 * of the game; review them when profiles change rather than treating them as
 * established truth.
 */

const pool = heroesData.items as Hero[];
const map = (k: string) => mapProfile(k)!;

describe("fixtures", () => {
  it("conventional brawl on a brawl map: plain 能, no forced criticism", () => {
    const a = analyzeComp(["reinhardt", "mei", "reaper", "lucio", "brigitte"], map("kings-row"), pool);
    expect(["normal", "good"]).toContain(a.verdictKey);
    expect(a.concern).toBeNull();
    expect(a.winCondition).toBe(WIN_CONDITIONS.brawl);
  });

  it("short-range brawl on a long-sightline map: poor map fit, asks for a long gun", () => {
    const a = analyzeComp(["reinhardt", "mei", "reaper", "lucio", "brigitte"], map("watchpoint-gibraltar"), pool);
    expect(a.dims.mapFit!).toBeLessThan(45);
    expect(a.concern).toMatch(/长枪/);
    expect(a.verdictKey).toBe("map"); // 能，换张图更能。
  });

  it("coordinated dive on a high-ground map fits the map", () => {
    const a = analyzeComp(["winston", "genji", "tracer", "lucio", "kiriko"], map("ilios"), pool);
    expect(a.dims.mapFit!).toBeGreaterThanOrEqual(55);
    expect(a.winCondition).toBe(WIN_CONDITIONS.dive);
    expect(a.dims.execution).toBeGreaterThan(55); // dive costs coordination
  });

  it("double flyer: fine with Mercy, flagged with two grounded supports", () => {
    const withMercy = analyzeComp(["winston", "pharah", "echo", "mercy", "lucio"], null, pool);
    const grounded = analyzeComp(["winston", "pharah", "echo", "zenyatta", "ana"], null, pool);
    expect(withMercy.concern ?? "").not.toMatch(/天上/);
    expect(grounded.concern).toMatch(/天上/);
    expect(withMercy.dims.resource).toBeGreaterThan(grounded.dims.resource);
  });

  it("high-resource tank with thin sustain healing gets the healing concern", () => {
    const a = analyzeComp(["mauga", "ashe", "widowmaker", "zenyatta", "lucio"], null, pool);
    expect(a.concern).toMatch(/奶/);
  });

  it("individually fine heroes with mismatched plans read as low unity", () => {
    const a = analyzeComp(["reinhardt", "widowmaker", "tracer", "zenyatta", "mercy"], null, pool);
    expect(a.dims.synergy).toBeLessThan(55);
  });

  it("an unconventional comp with a plausible plan is not written off", () => {
    const a = analyzeComp(["orisa", "bastion", "torbjorn", "baptiste", "moira"], map("eichenwalde"), pool);
    expect(["hard", "unknown"]).not.toContain(a.verdictKey);
  });
});

describe("analysis guarantees", () => {
  it("every legal composition can be tried: never a 不能, never a percentage", () => {
    const rng = seededRng(1);
    for (let i = 0; i < 300; i++) {
      const keys = rollTeam(defaultSlots(), pool, rng).map((s) => s.heroKey!);
      const a = analyzeComp(keys, map("ilios"));
      expect(a.verdict.word).toMatch(/^(能|还真能|先打打看)/);
      expect(a.observations.length).toBeLessThanOrEqual(4);
      for (const t of [a.verdict.line, a.strength, a.adjustment, ...a.observations.map((o) => o.text)]) expect(t).not.toMatch(/%|本所|研究|学术|各位/);
    }
  });

  it("observations are only what was detected: a clean comp gets no warnings", () => {
    const clean = analyzeComp(["reinhardt", "mei", "reaper", "lucio", "brigitte"], map("kings-row"), pool);
    expect(clean.observations.every((o) => ["coherent_comp", "unusual_viable_comp"].includes(o.finding))).toBe(true);
    const longMap = analyzeComp(["reinhardt", "mei", "reaper", "lucio", "brigitte"], map("watchpoint-gibraltar"), pool);
    expect(longMap.observations.map((o) => o.label)).toContain("接近对手");
  });

  it("new heroes without data: 先打打看", () => {
    expect(analyzeComp(["domina", "anran", "cassidy", "ana", "lucio"], null).verdict.word).toBe("先打打看。");
  });

  it("is deterministic", () => {
    const keys = ["sigma", "ashe", "sojourn", "baptiste", "kiriko"];
    expect(analyzeComp(keys, map("havana"), pool)).toEqual(analyzeComp(keys, map("havana"), pool));
  });

  it("counterfactual: suggests a same-role swap, and nothing when everyone is locked", () => {
    const keys = ["mauga", "ashe", "widowmaker", "zenyatta", "lucio"];
    expect(analyzeComp(keys, null, pool).adjustment).toMatch(/换成/);
    expect(analyzeComp(keys, null, pool, [true, true, true, true, true]).adjustment).not.toMatch(/换成/);
  });

  it("heroes without hand-written profiles lower the confidence", () => {
    expect(analyzeComp(["reinhardt", "ashe", "cassidy", "ana", "lucio"], null).confidence).toBe("high");
    expect(analyzeComp(["domina", "anran", "cassidy", "ana", "lucio"], null).confidence).toBe("low");
  });
});

describe("draw modes", () => {
  const avg = (mode: "pure" | "win" | "indie", pick: (c: ReturnType<typeof scoreComp>) => number) => {
    const rng = seededRng(99);
    let total = 0;
    for (let i = 0; i < 40; i++) {
      const keys = generateTeam(defaultSlots(), pool, { mode, map: map("kings-row"), rng }).map((s) => s.heroKey!);
      total += pick(scoreComp(keys, map("kings-row")));
    }
    return total / 40;
  };

  it("想赢 scores higher overall than 听天由命", () => {
    expect(avg("win", (c) => c.overall)).toBeGreaterThan(avg("pure", (c) => c.overall) + 8);
  });

  it("独立科研: everything lower than 听天由命, except innovation", () => {
    expect(avg("indie", (c) => c.dims.synergy)).toBeLessThan(avg("pure", (c) => c.dims.synergy) - 8);
    expect(avg("indie", (c) => c.overall)).toBeLessThan(avg("pure", (c) => c.overall) - 5);
    expect(avg("indie", (c) => c.dims.mapFit!)).toBeLessThan(avg("pure", (c) => c.dims.mapFit!));
    expect(avg("indie", (c) => c.innovation)).toBeGreaterThan(avg("pure", (c) => c.innovation) + 10);
  });

  it("respects locks, active slots and no duplicates; same seed → same team", () => {
    const slots: Slot[] = defaultSlots().map((s, i) => (i === 0 ? { ...s, heroKey: "winston", locked: true } : i === 4 ? { ...s, active: false } : s));
    const a = generateTeam(slots, pool, { mode: "win", map: null, rng: seededRng(3) });
    const b = generateTeam(slots, pool, { mode: "win", map: null, rng: seededRng(3) });
    expect(a).toEqual(b);
    expect(a[0].heroKey).toBe("winston");
    expect(a[4].heroKey).toBeNull();
    const keys = a.map((s) => s.heroKey).filter(Boolean);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("赛博开庭", () => {
  const all = (r: ReturnType<typeof blame>) => r.nominees.map((n) => n.kind);

  it("a win blames nobody", () => {
    const r = blame({ keys: ["reinhardt", "mei", "reaper", "lucio", "brigitte"], map: map("kings-row"), result: "win", pool });
    expect(all(r)).toEqual(["nobody"]);
  });

  it("someone almost always holds the pot, even when the comp is fine", () => {
    const keys = ["reinhardt", "mei", "reaper", "lucio", "brigitte"];
    const rng = seededRng(11);
    const firsts = Array.from({ length: 200 }, () => blame({ keys, map: map("kings-row"), result: "loss", pool, rng }).nominees[0].kind);
    expect(firsts.filter((k) => k === "hero").length).toBeGreaterThan(150);
    // and it isn't always the tank
    const slots = Array.from({ length: 300 }, () => blame({ keys: ["winston", "pharah", "echo", "zenyatta", "ana"], map: map("ilios"), result: "loss", pool, rng }).nominees.find((n) => n.kind === "hero")!.slot);
    expect(slots.filter((i) => i === 0).length).toBeLessThan(120);
    expect(new Set(slots).size).toBe(5);
    const r = blame({ keys, map: map("kings-row"), result: "loss", pool });
    expect(all(r).filter((k) => k === "hero")).toHaveLength(5);
    for (const n of r.nominees) expect(n.label).not.toMatch(/友情出演/);
    // reasons follow the role: the tank (slot 0) never gets a support joke
    for (let i = 0; i < 30; i++) {
      const tank = blame({ keys, map: map("kings-row"), result: "loss", pool, rng }).nominees.find((n) => n.kind === "hero" && n.slot === 0)!;
      expect(["没被奶到", "治疗量太高", "站得太安全", "大招攒着", "辅助的传统", "奶到对面了"]).not.toContain(tank.label);
    }
  });

  it("heroes and non-personal recipients are both in the running", () => {
    const keys = ["winston", "pharah", "echo", "zenyatta", "ana"];
    const on = blame({ keys, map: null, result: "loss", pool });
    expect(all(on)).toContain("randomizer");
    const hero = on.nominees.find((n) => n.kind === "hero")!;
    expect(hero.slot).toBe(1);
    expect(hero.body).toMatch(/天上/);
    expect(hero.title).not.toMatch(/小明|本所|判定|罪魁/);
  });

  it("possible issues are never stated as the cause of the loss", () => {
    const r = blame({ keys: ["reinhardt", "mei", "reaper", "lucio", "brigitte"], map: map("watchpoint-gibraltar"), result: "loss", pool });
    expect(r.nominees.some((n) => /长枪/.test(n.body))).toBe(true);
    for (const n of r.nominees) expect(n.body + n.title).not.toMatch(/因为.*输|导致|害|罪/);
  });

  it("never repeats a recipient and never mentions percentages", () => {
    const rng = seededRng(7);
    for (let i = 0; i < 100; i++) {
      const keys = rollTeam(defaultSlots(), pool, rng).map((s) => s.heroKey!);
      const r = blame({ keys, map: map("ilios"), result: "loss", pool });
      const ids = r.nominees.map((n) => (n.kind === "hero" ? `h${n.slot}` : n.kind));
      expect(new Set(ids).size).toBe(ids.length);
      expect(r.nominees.every((n) => !/%/.test(n.body + n.title))).toBe(true);
      expect(r.nominees.at(-1)!.kind).toBe("nobody");
    }
  });

  it("with an rng the first nominee varies between people and things", () => {
    const keys = ["winston", "pharah", "echo", "zenyatta", "ana"];
    const rng = seededRng(3);
    const firsts = new Set(Array.from({ length: 40 }, () => blame({ keys, map: map("ilios"), result: "loss", pool, rng }).nominees[0].kind));
    expect(firsts.has("hero")).toBe(true);
    expect([...firsts].some((k) => k !== "hero")).toBe(true);
  });
});

describe("map pool", () => {
  it("only maps from the regular queues", () => {
    const keys = COMPETITIVE_MAPS.map((m) => m.key);
    for (const gone of ["arena-victoriae", "gogadoro", "place-lacroix", "redwood-dam", "wuxing-university", "hanaoka", "throne-of-anubis"]) expect(keys).not.toContain(gone);
    expect(keys).toContain("kings-row");
    expect(keys).toContain("colosseo");
  });
});

describe("metric bars", () => {
  it("four bars from the engine's dimensions; no map → map bar left blank", () => {
    const keys = ["reinhardt", "mei", "reaper", "lucio", "brigitte"];
    const withMap = analyzeComp(keys, map("kings-row"), pool);
    expect(withMap.metrics.map((m) => m.key)).toEqual(["mapRespect", "unity", "execution", "objective"]);
    expect(withMap.metrics[0].value).toBe(withMap.dims.mapFit);
    for (const m of withMap.metrics) expect(m.value! >= 0 && m.value! <= 100).toBe(true);
    const noMap = analyzeComp(keys, null, pool);
    expect(noMap.metrics[0].value).toBeNull();
    // Same input, same numbers: computed, not random.
    expect(analyzeComp(keys, map("kings-row"), pool).metrics).toEqual(withMap.metrics);
    expect(analyzeComp(keys, map("ilios"), pool).metrics[3].label).toBe("站点意愿");
    expect(withMap.metrics[3].label).toBe("推车意愿");
  });
});
