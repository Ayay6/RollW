import { describe, expect, it } from "vitest";
import { heroesForSlot, rerollSlot, rollSolo, rollTeam } from "./randomizer";
import heroesSnapshot from "../data/heroes.json";
import { seededRng } from "./random";
import { defaultSixSlots, defaultSlots, LAYOUT_6V6, slotsFor } from "./roles";
import type { Hero, Slot } from "./types";

const pool: Hero[] = [
  { key: "t1", name: "T1", role: "tank" },
  { key: "t2", name: "T2", role: "tank" },
  { key: "d1", name: "D1", role: "damage" },
  { key: "d2", name: "D2", role: "damage" },
  { key: "d3", name: "D3", role: "damage" },
  { key: "s1", name: "S1", role: "support" },
  { key: "s2", name: "S2", role: "support" },
];

describe("rollTeam", () => {
  it("fills a full 5v5 with no duplicates and correct roles", () => {
    for (let i = 0; i < 200; i++) {
      const out = rollTeam(defaultSlots(), pool);
      const keys = out.map((s) => s.heroKey);
      expect(new Set(keys).size).toBe(5);
      out.forEach((s) => expect(pool.find((h) => h.key === s.heroKey)?.role).toBe(s.role));
    }
  });

  it("only rolls active slots and clears inactive unlocked ones", () => {
    const slots: Slot[] = defaultSlots().map((s, i) => ({ ...s, active: i === 3, heroKey: i === 1 ? "d1" : null }));
    const out = rollTeam(slots, pool);
    expect(out[3].heroKey).toMatch(/^s/);
    expect(out.filter((s) => s.heroKey).length).toBe(1);
  });

  it("keeps locked heroes and never picks them again", () => {
    const slots = defaultSlots();
    slots[1] = { ...slots[1], heroKey: "d1", locked: true };
    for (let i = 0; i < 100; i++) {
      const out = rollTeam(slots, pool);
      expect(out[1].heroKey).toBe("d1");
      expect(out[2].heroKey).not.toBe("d1");
    }
  });

  it("leaves a slot empty when the role pool is exhausted", () => {
    const tiny: Hero[] = [{ key: "s1", name: "S1", role: "support" }];
    const out = rollTeam(defaultSlots(), tiny);
    expect(out[3].heroKey === null || out[4].heroKey === null).toBe(true);
  });
});

describe("rerollSlot", () => {
  it("picks a different hero not already on the team", () => {
    const team = rollTeam(defaultSlots(), pool);
    for (let i = 0; i < 100; i++) {
      const out = rerollSlot(team, 1, pool);
      expect(out[1].heroKey).not.toBe(team[1].heroKey);
      expect(out[1].heroKey).not.toBe(team[2].heroKey);
    }
  });

  it("ignores locked slots", () => {
    const team = rollTeam(defaultSlots(), pool);
    team[0] = { ...team[0], locked: true };
    expect(rerollSlot(team, 0, pool)).toBe(team);
  });
});

describe("rollSolo", () => {
  it("only picks from the chosen roles", () => {
    for (let i = 0; i < 100; i++) {
      const key = rollSolo(["damage", "support"], pool, null);
      expect(["damage", "support"]).toContain(pool.find((h) => h.key === key)?.role);
    }
  });

  it("never repeats the current hero when there is another option", () => {
    for (let i = 0; i < 100; i++) expect(rollSolo(["tank"], pool, "t1")).toBe("t2");
  });

  it("returns null when no role is chosen", () => {
    expect(rollSolo([], pool, null)).toBeNull();
  });
});

describe("6v6", () => {
  it("fills 2/2/2 with no duplicates", () => {
    const big: Hero[] = [...pool, { key: "s3", name: "S3", role: "support" }];
    for (let i = 0; i < 100; i++) {
      const out = rollTeam(slotsFor(LAYOUT_6V6), big);
      expect(new Set(out.map((s) => s.heroKey)).size).toBe(6);
      out.forEach((s) => expect(big.find((h) => h.key === s.heroKey)?.role).toBe(s.role));
    }
  });
});

describe("seeded randomness", () => {
  it("same seed, same team; different seed, usually different", () => {
    const a = rollTeam(defaultSlots(), pool, seededRng(42)).map((s) => s.heroKey);
    const b = rollTeam(defaultSlots(), pool, seededRng(42)).map((s) => s.heroKey);
    expect(a).toEqual(b);
    const seen = new Set(Array.from({ length: 20 }, (_, i) => rollTeam(defaultSlots(), pool, seededRng(i)).map((s) => s.heroKey).join()));
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe("offline randomization from the bundled snapshot", () => {
  const offlinePool = (heroesSnapshot.items as Hero[]).filter((h) => ["tank", "damage", "support"].includes(h.role));

  it("draws a full legal team with no network at all", () => {
    const out = rollTeam(defaultSlots(), offlinePool, seededRng(7));
    expect(out.every((s) => s.heroKey)).toBe(true);
  });

  it("is varied: many different heroes over many draws", () => {
    const rng = seededRng(2026);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) rollTeam(defaultSlots(), offlinePool, rng).forEach((s) => s.heroKey && seen.add(s.heroKey));
    // 200 draws x 5 slots over ~54 heroes: essentially everyone should appear.
    expect(seen.size).toBeGreaterThan(offlinePool.length * 0.9);
  });
});

const POOL = heroesSnapshot.items as Hero[];

describe("六排: six slots, flex (任意) slots", () => {
  it("defaults to 2-2-2 and never repeats a hero", () => {
    const six = defaultSixSlots();
    expect(six.map((s) => s.role)).toEqual(["tank", "tank", "damage", "damage", "support", "support"]);
    const rng = seededRng(5);
    for (let i = 0; i < 50; i++) {
      const out = rollTeam(six, POOL, rng);
      const keys = out.map((s) => s.heroKey);
      expect(keys.every(Boolean)).toBe(true);
      expect(new Set(keys).size).toBe(6);
      out.forEach((s) => expect(POOL.find((h) => h.key === s.heroKey)!.role).toBe(s.role));
    }
  });

  it("a flex slot can land on any role", () => {
    const flex: Slot[] = Array.from({ length: 6 }, () => ({ role: "flex" as const, active: true, heroKey: null, locked: false }));
    const rng = seededRng(9);
    const roles = new Set<string>();
    for (let i = 0; i < 40; i++) for (const s of rollTeam(flex, POOL, rng)) roles.add(POOL.find((h) => h.key === s.heroKey)!.role);
    expect(roles).toEqual(new Set(["tank", "damage", "support"]));
    expect(heroesForSlot(POOL, "flex")).toHaveLength(POOL.length);
  });
});
