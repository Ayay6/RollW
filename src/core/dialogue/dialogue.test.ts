import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import heroesData from "../../data/heroes.json";
import mapsData from "../../data/maps.json";
import { analyzeComp, verdictPool, type FindingId } from "../intel/analyze";
import { blame, nextAfterAppeal } from "../intel/blame";
import { mapProfile } from "../intel/profiles";
import { seededRng } from "../random";
import type { Hero } from "../types";
import { DIALOGUE, DISABLED_EVENTS, SURFACES } from "./pack";
import { fill, matches, record, selectLine, type DialogueEntry, type DialogueHistory } from "./selector";

const e = (id: string, conditions: DialogueEntry["conditions"], priority = 50, text = id): DialogueEntry => ({
  id,
  event: "x",
  conditions,
  text,
  priority,
  weight: 1,
  cooldown_events: 2,
});
const pick = (entries: DialogueEntry[], ctx = {}, opts = {}) => selectLine(entries, "x" as never, ctx, opts);

describe("condition matching", () => {
  it("equality, min_ lower bounds and inclusive hour ranges", () => {
    expect(matches({ hero_id: "ana" }, { hero_id: "ana" })).toBe(true);
    expect(matches({ hero_id: "ana" }, { hero_id: "mercy" })).toBe(false);
    expect(matches({ min_loss_streak: 4 }, { loss_streak: 4 })).toBe(true);
    expect(matches({ min_loss_streak: 4 }, { loss_streak: 3 })).toBe(false);
    expect(matches({ local_hour_range: [2, 5] }, { local_hour: 2 })).toBe(true);
    expect(matches({ local_hour_range: [2, 5] }, { local_hour: 5 })).toBe(true);
    expect(matches({ local_hour_range: [2, 5] }, { local_hour: 6 })).toBe(false);
    expect(matches({ all_slots_locked: true }, { all_slots_locked: true })).toBe(true);
    expect(matches({ loss_streak: 1 }, { loss_streak: "1" })).toBe(false); // strict
  });

  it("a field missing from the context never matches", () => {
    expect(matches({ hero_id: "ana" }, {})).toBe(false);
    expect(matches({ min_loss_streak: 1 }, {})).toBe(false);
    expect(matches({ local_hour_range: [2, 5] }, {})).toBe(false);
    expect(pick([e("only", { finding_id: "coherent_comp" })], {})).toBeNull();
  });
});

describe("selection", () => {
  it("the most specific (highest priority) match wins", () => {
    const entries = [e("general", {}, 10), e("ana", { hero_id: "ana" }, 70)];
    expect(pick(entries, { hero_id: "ana" })!.id).toBe("ana");
    expect(pick(entries, { hero_id: "mercy" })!.id).toBe("general");
  });

  it("falls back to the general line, and shows nothing when nothing matches", () => {
    const real = (ctx: Record<string, string>) => selectLine(DIALOGUE, "hero_draw", ctx, { rng: seededRng(1) });
    expect(real({ hero_id: "a-hero-that-does-not-exist" })!.id).toMatch(/^hero_draw\.fallback\./);
    expect(selectLine(DIALOGUE, "composition_review", {}, { rng: seededRng(1) })!.id).toBe("composition_review.fallback.01");
    expect(selectLine(DIALOGUE, "appeal", {}, { rng: seededRng(1) })).toBeNull();
  });

  it("doesn't repeat within the cooldown, and relaxes the cooldown (not the conditions) when exhausted", () => {
    const entries = [e("a", { k: 1 }, 70), e("b", { k: 1 }, 70), e("general", {}, 10)];
    let history: DialogueHistory = {};
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const l = pick(entries, { k: 1 }, { history, rng: seededRng(i) })!;
      seen.push(l.id);
      history = record(history, "x", l.id);
    }
    // never the lower-priority line, never the same line twice in a row
    expect(seen).not.toContain("general");
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });

  it("is reproducible with a fixed seed", () => {
    const a = selectLine(DIALOGUE, "hero_draw", { hero_id: "ana" }, { rng: seededRng(42) });
    const b = selectLine(DIALOGUE, "hero_draw", { hero_id: "ana" }, { rng: seededRng(42) });
    expect(a).toEqual(b);
  });
});

describe("template variables", () => {
  it("fills {hero_name}, and skips the entry when it's missing (no raw placeholder)", () => {
    expect(fill("临时持锅人：{hero_name}。", { hero_name: "安娜" })).toBe("临时持锅人：安娜。");
    expect(fill("临时持锅人：{hero_name}。", {})).toBeNull();
    for (let i = 0; i < 30; i++) {
      const l = selectLine(DIALOGUE, "blame", { recipient_type: "hero" }, { rng: seededRng(i) })!;
      expect(l.text).not.toMatch(/[{}]/);
    }
    const withName = new Set<string>();
    for (let i = 0; i < 30; i++) withName.add(selectLine(DIALOGUE, "blame", { recipient_type: "hero" }, { rng: seededRng(i), vars: { hero_name: "安娜" } })!.text);
    expect([...withName].some((t) => t.includes("安娜"))).toBe(true);
  });
});

describe("appeals", () => {
  it("appealing a personal nomination revokes all of them at once", () => {
    const pool = heroesData.items as Hero[];
    const r = blame({ keys: ["winston", "pharah", "echo", "zenyatta", "ana"], map: null, result: "loss", pool });
    const i = r.nominees.findIndex((n) => n.kind === "hero");
    expect(i).toBeGreaterThanOrEqual(0);
    const next = nextAfterAppeal(r.nominees, i);
    expect(r.nominees.slice(next).every((n) => n.kind !== "hero")).toBe(true);
    // keep appealing: always ends at nobody, and stays there
    let at = 0;
    for (let k = 0; k < 20; k++) at = nextAfterAppeal(r.nominees, at);
    expect(r.nominees[at].kind).toBe("nobody");
  });

  it("first appeal and later appeals have their own lines", () => {
    expect(selectLine(DIALOGUE, "appeal", { appeal_count: 1 })!.id).toMatch(/^appeal\.first/);
    expect(selectLine(DIALOGUE, "appeal", { appeal_count: 3 })!.id).toMatch(/^appeal\.final/);
  });
});

describe("compact widget stays silent", () => {
  it("no event is allowed on the compact widget, and its code never reads dialogue", () => {
    expect(SURFACES.compact).toEqual([]);
    const dir = new URL("../../widget/", import.meta.url);
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".tsx") && !f.endsWith(".ts")) continue;
      expect(readFileSync(new URL(f, dir), "utf8")).not.toMatch(/dialogue/i);
    }
  });

  it("every event in the pack is either placed on a surface or explicitly disabled", () => {
    const placed = new Set([...Object.values(SURFACES).flat(), ...DISABLED_EVENTS]);
    for (const entry of DIALOGUE) expect(placed.has(entry.event as never)).toBe(true);
  });
});

describe("mapping to the project", () => {
  const heroKeys = new Set((heroesData.items as Hero[]).map((h) => h.key));
  const mapKeys = new Set((mapsData.items as { key: string }[]).map((m) => m.key));

  it("every hero_id and map_id in the pack exists", () => {
    for (const entry of DIALOGUE) {
      const { hero_id, map_id } = entry.conditions as { hero_id?: string; map_id?: string };
      if (hero_id) expect(heroKeys).toContain(hero_id);
      if (map_id) expect(mapKeys).toContain(map_id);
    }
  });

  it("every finding the engine can produce has lines, and the engine finds them", () => {
    const packFindings = new Set(DIALOGUE.filter((d) => d.conditions.finding_id).map((d) => d.conditions.finding_id as FindingId));
    const map = (k: string) => mapProfile(k)!;
    const cases: [string[], string | null, FindingId][] = [
      [["reinhardt", "mei", "reaper", "lucio", "brigitte"], "watchpoint-gibraltar", "short_range_long_sightlines"],
      [["winston", "pharah", "echo", "zenyatta", "ana"], null, "healing_access_gap"],
      [["winston", "pharah", "echo", "mercy", "lucio"], null, "aerial_support_coverage"],
      [["mauga", "ashe", "widowmaker", "zenyatta", "lucio"], null, "high_sustain_demand"],
      [["winston", "widowmaker", "bastion", "ana", "lucio"], null, "mixed_engagement_timing"],
      [["domina", "anran", "cassidy", "ana", "lucio"], null, "unknown"],
    ];
    for (const [keys, m, want] of cases) {
      expect(packFindings).toContain(want);
      expect(analyzeComp(keys, m ? map(m) : null).findings).toContain(want);
    }
  });
});

describe("voice (VOICE_AND_COPYWRITING.md V2.0)", () => {
  it("no institutional persona, no percentages, no accusations anywhere in the pack", () => {
    for (const d of DIALOGUE) {
      expect(d.text, d.id).not.toMatch(/本所|研究员|学术|实验结果|部门|业务|各位|判定|罪魁|%/);
    }
  });

  it("leaving is always supported: exit lines never push for another match", () => {
    for (const d of DIALOGUE.filter((x) => x.event === "exit")) expect(d.text, d.id).not.toMatch(/再来|继续|别走|不许/);
  });
});

describe("scenarios", () => {
  const rng = () => seededRng(3);

  it("solo: a drawn hero gets that hero's line", () => {
    const l = selectLine(DIALOGUE, "hero_draw", { hero_id: "ana" }, { rng: rng() })!;
    expect(l.id).toMatch(/^hero_draw\.ana\./);
  });

  it("missing data: an uncovered hero gets a general line, an uncovered finding gets the general review", () => {
    expect(selectLine(DIALOGUE, "hero_draw", { hero_id: "mizuki" }, { rng: rng() })!.id).toMatch(/^hero_draw\.fallback\./);
    expect(selectLine(DIALOGUE, "composition_review", { finding_id: "something_new" }, { rng: rng() })!.id).toBe("composition_review.fallback.01");
  });

  it("team: the review line follows the engine's finding", () => {
    const a = analyzeComp(["reinhardt", "mei", "reaper", "lucio", "brigitte"], mapProfile("watchpoint-gibraltar"));
    const l = selectLine(DIALOGUE, "composition_review", { finding_id: a.findings[0] }, { rng: rng() })!;
    expect(l.id).toMatch(new RegExp(`^composition_review\.${a.findings[0]}\.`));
  });

  it("a win after a losing streak gets its own line; a plain win gets a general one", () => {
    expect(selectLine(DIALOGUE, "match_win", { previous_loss_streak: 3 }, { rng: rng() })!.id).toMatch(/^match_win\.after_losses/);
    expect(selectLine(DIALOGUE, "match_win", { previous_loss_streak: 0 }, { rng: rng() })!.id).toMatch(/^match_win\.general/);
  });

  it("losing streaks count up and reset on a win; the same match is never counted twice", async () => {
    const { recordMatch } = await import("../../dialogue");
    recordMatch("m1", "loss");
    recordMatch("m2", "loss");
    expect(recordMatch("m3", "loss").loss_streak).toBe(3);
    expect(recordMatch("m3", "loss").loss_streak).toBe(3); // reopened, not recounted
    const win = recordMatch("m4", "win");
    expect(win.previous_loss_streak).toBe(3);
    expect(win.loss_streak).toBe(0);
  });

  it("a reasonable comp that lost: someone still holds the pot, for a silly reason", () => {
    const pool = heroesData.items as Hero[];
    const r = blame({ keys: ["reinhardt", "mei", "reaper", "lucio", "brigitte"], map: mapProfile("kings-row"), result: "loss", pool, rng: rng() });
    expect(r.nominees.some((n) => n.kind === "hero")).toBe(true);
    expect(r.nominees.at(-1)!.kind).toBe("nobody");
    const l = selectLine(DIALOGUE, "blame", { recipient_type: "none" }, { rng: rng() })!;
    expect(l.text).not.toMatch(/怪|锅归/);
  });

  it("all slots locked has its line (shown nowhere yet: the compact widget is silent)", () => {
    expect(selectLine(DIALOGUE, "lock", { all_slots_locked: true }, { rng: rng() })!.id).toMatch(/^lock\.all\./);
    expect(DISABLED_EVENTS).toContain("lock");
  });

  it("exit: always has a friendly line", () => {
    expect(selectLine(DIALOGUE, "exit", {}, { rng: rng() })).not.toBeNull();
  });
});

describe("「这能玩？」 headline pools", () => {
  const pick = (ctx: Record<string, string | boolean>, seed: number) => selectLine(DIALOGUE, "verdict", ctx, { history: {}, rng: seededRng(seed) });

  it("every pool has lines, and every engine verdict lands in one", () => {
    for (const pool of ["confident", "some_sense", "support", "map", "hesitant"]) {
      expect(pick({ verdict_pool: pool, kings_row: false, map_issue: "none", map_random: false }, 1), pool).not.toBeNull();
    }
    for (const v of ["normal", "good", "unusual", "coordinate", "map", "hard", "unknown"] as const) expect(verdictPool(v, 50)).toBeTruthy();
  });

  it("map-specific lines only where they fit", () => {
    const texts = (ctx: Record<string, string | boolean>) => new Set(Array.from({ length: 60 }, (_, i) => pick({ verdict_pool: "map", ...ctx }, i)!.text));
    const onKings = texts({ map_id: "kings-row", kings_row: true, map_issue: "none", map_random: false });
    expect([...onKings].some((t) => t.includes("国王大道"))).toBe(false);
    expect([...onKings].some((t) => t.includes("哈瓦那") || t.includes("高台") || t.includes("车自己走"))).toBe(false);
    const havana = texts({ map_id: "havana", kings_row: false, map_issue: "payload", map_random: true });
    expect(havana.has("能，哈瓦那稍微短一点就行。")).toBe(true);
    expect(havana.has("能，车自己走的话。")).toBe(true);
  });
});
