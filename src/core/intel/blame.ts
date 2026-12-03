import { localName } from "../names";
import type { Role } from "../types";
import { bestSwap, scoreComp, swapPhrase } from "./analyze";
import { mapShort, type MapProfile } from "./profiles";

/**
 * 「赛博开庭」 — written to VOICE_AND_COPYWRITING.md V2.0: everyone
 * laughs at the game together, not four people at the fifth.
 *
 * - Only hero choices and the composition are looked at, never how anyone played.
 * - A possible composition issue is never stated as the reason the match was lost.
 * - Someone almost always holds the pot: a hero with a structural reason if
 *   there is one, otherwise a hero for a silly reason that fits their role.
 *   Rarely (about 1 in 16) the map, the payload, high ground or the randomizer goes first.
 * - Appealing a hero nomination withdraws every personal nomination at once.
 * - Tactical swap advice is kept separate from the nomination.
 * No percentages, no tallies, no history.
 */

export type MatchResult = "win" | "loss";

export type BlameKind = "hero" | "map" | "payload" | "objective" | "highground" | "randomizer" | "nobody";

export interface Nominee {
  kind: BlameKind;
  /** Slot index, for hero nominees. */
  slot?: number;
  /** Small label above the headline: who or what this is about. */
  label: string;
  /** Headline used when the dialogue pack has no line for this recipient. */
  title: string;
  /** One or two sentences about the composition, phrased as a possibility. */
  body: string;
  /** Same-role alternative for hero nominees, shown apart from the nomination. */
  suggestion?: string;
}

export interface BlameReport {
  /** In order; "再抽一次" moves to the next one. The last is always "nobody". */
  nominees: Nominee[];
}

export interface BlameInput {
  keys: string[];
  map: MapProfile | null;
  result: MatchResult;
  /** Shuffles the candidates (the closing 「nobody」 stays last). Omit for a fixed order. */
  rng?: () => number;
  pool?: { key: string; role: Role }[];
}

const nameOf = (key: string) => localName(key) ?? key;

/**
 * Reasons for when someone has to hold the pot anyway, by role: tanks get
 * tank jokes, supports get support jokes. Plus a few that fit anyone.
 */
const SILLY: Record<Role | "any", [string, string][]> = {
  tank: [
    ["坦克就该背", "坦克嘛，锅也算一种护甲。"],
    ["血条最长", "血条最长，锅放上去最稳。"],
    ["身位太宽", "身位太宽，挡住了队友看风景。"],
    ["等开团", "大家都在等你开团，你也在等。"],
    ["回头没人", "冲得太前，回头发现身后没人。"],
    ["盾太好看", "盾开得太好看，对面专门过来看。"],
  ],
  damage: [
    ["输出位", "输出位的锅，自带暴击。"],
    ["伤害打盾上了", "伤害很高，全打在对面的盾上了。"],
    ["绕后绕太远", "绕后绕得太远，绕回了出生点。"],
    ["统计好看", "伤害统计挺好看的，就是没人倒。"],
    ["切后排", "说好的切后排，切到了自己家门口。"],
    ["大招在路上", "大招一直在路上，还没到。"],
  ],
  support: [
    ["没被奶到", "四个人都说自己没被奶到。"],
    ["治疗量太高", "治疗量太高，说明大家掉血太多。倒推回来还是你。"],
    ["站得太安全", "站得太安全了，安全到奶不到人。"],
    ["大招攒着", "大招攒着准备下把用。"],
    ["辅助的传统", "按传统，最后一口锅归辅助。"],
    ["奶到对面了", "奶得太有个性，差点奶到对面。"],
  ],
  any: [
    ["头像太好看", "头像太好看了，锅自己飞过去的。"],
    ["站在正中间", "站在队伍正中间，锅掉下来正好砸到。"],
    ["离锅最近", "没什么理由，就是离锅最近。"],
  ],
};

export function blame({ keys, map, result, rng, pool = [] }: BlameInput): BlameReport {
  const nobody = (body: string, title = "这口锅先放着。"): Nominee => ({ kind: "nobody", label: "暂不分锅", title, body });

  if (result === "win") return { nominees: [nobody("", "可以啊。")] };

  const c = scoreComp(keys, map);
  const { dims, ctx } = c;
  const ps = ctx.ps;
  const idx = (k: string) => keys.indexOf(k);

  // --- personal nominations: only with a structural reason
  const heroes: Nominee[] = [];
  const heroNominee = (i: number, reason: string, body: string): Nominee => {
    const swap = bestSwap(keys, map, pool, { only: i, minDelta: 3, base: c });
    return {
      kind: "hero",
      slot: i,
      label: reason,
      title: `锅先扣${nameOf(keys[i])}头上了。`,
      body,
      suggestion: swap ? `${nameOf(keys[i])}换成${nameOf(swap.to)}，${swapPhrase(swap)}。不一定非得你换。` : undefined,
    };
  };
  // Heroes without hand-written data are never named: their tags are guesses.
  const known = (k: string) => ps.find((p) => p.key === k)?.review !== "inferred";
  const flyer = ctx.aerialCarry.find((p) => known(p.key));
  if (flyer && !ctx.airSupport) heroes.push(heroNominee(idx(flyer.key), "天上奶不到", "在天上的时候，地面的奶不太够得着。"));
  const tank = ps.find((p) => p.role === "tank");
  if (tank && known(tank.key) && tank.demand >= 3 && dims.resource < 55) heroes.push(heroNominee(idx(tank.key), "奶不够吃", `这套奶量偏紧，${nameOf(tank.key)}要的奶又比较多。`));
  if (map && map.sight >= 3 && !ctx.hasLong) {
    const shortest = ps.filter((p) => p.role === "damage" && known(p.key)).sort((a, b) => a.range - b.range)[0];
    if (shortest) heroes.push(heroNominee(idx(shortest.key), "这图缺长枪", "这图枪线长，队里近距离火力已经挺多了，补一把长枪可能更好打。"));
  }
  if (ctx.mobileCarry >= 2 && ctx.supportMobility < 1.5) {
    const runner = ps.filter((p) => p.role !== "support" && known(p.key)).sort((a, b) => b.mobility - a.mobility)[0];
    if (runner) heroes.push(heroNominee(idx(runner.key), "冲太快了", "冲得快，奶可能跟不太上。"));
  }

  // --- the map and what's on it
  const things: Nominee[] = [];
  if (map && dims.mapFit !== null && dims.mapFit < 45) {
    things.push({
      kind: "map",
      label: `地图 · ${mapShort(map)}`,
      title: "要不怪地图吧。",
      body: map.sight >= 3 ? "这图枪线太长，跟这套阵容不太合。" : "这张图跟这套阵容不太合。",
    });
  }
  if (map && ctx.objTerm <= -6) {
    things.push(
      ["escort", "hybrid", "push"].includes(map.mode)
        ? { kind: "payload", label: "运载目标", title: "它但凡能自己走两步。", body: "所以谁推车？队里愿意站在车边的人不多。" }
        : { kind: "objective", label: "目标点", title: "点也不会自己站。", body: "所以谁站点？队里愿意站点的人不多。" },
    );
  }
  if (map && map.highGround >= 3 && ps.reduce((a, p) => a + p.highGround, 0) / Math.max(1, ps.length) < 1.6) {
    things.push({ kind: "highground", label: "高台", title: "建议下次装个电梯。", body: "这图高台多，这套阵容不太容易上去。" });
  }

  const shuffle = <T,>(xs: T[]): T[] => {
    if (!rng) return xs;
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Everyone else can still get the pot, for a silly reason that fits their role:
  // someone almost always holds it.
  const taken = new Set(heroes.map((h) => h.slot));
  const used = new Set<string>();
  const roleOf = (k: string) => ps.find((p) => p.key === k)?.role ?? pool.find((h) => h.key === k)?.role;
  const silly: Nominee[] = keys
    .map((_, i) => i)
    .filter((i) => !taken.has(i))
    .map((i) => {
      const role = roleOf(keys[i]);
      const options = shuffle([...(role ? SILLY[role] : []), ...SILLY.any]).filter(([r]) => !used.has(r));
      const [reason, body] = options[0] ?? SILLY.any[0];
      used.add(reason);
      return { kind: "hero" as const, slot: i, label: reason, title: `锅先扣${nameOf(keys[i])}头上了。`, body };
    });

  const randomizer: Nominee = {
    kind: "randomizer",
    label: "抽卡器",
    title: "这把我抽的，算我的。",
    body: dims.synergy < 45 ? "都有思路，就是不太一样。" : "下把换个抽法试试。",
  };

  // A person goes first almost every time (one with a real reason if there is one);
  // once in a while the map, the cart or the randomizer takes it instead.
  // Every slot is equally likely to hold the pot; a real reason only tips it a little
  // (otherwise the tank, who has the most structural reasons, wore it almost every time).
  const bySlot = new Map<number, Nominee>();
  for (const h of [...heroes, ...silly]) if (!bySlot.has(h.slot!)) bySlot.set(h.slot!, h);
  const weight = (n: Nominee) => (taken.has(n.slot) ? 1.4 : 1);
  const people = rng
    ? [...bySlot.values()].map((n) => ({ n, k: Math.log(1 - rng()) / weight(n) })).sort((x, y) => y.k - x.k).map((x) => x.n)
    : [...heroes, ...silly];
  const others = shuffle([...things, randomizer]);
  const thingFirst = !!rng && rng() < 0.06;
  // People stay together, so one 「凭什么是我？」 withdraws all of them.
  const nominees = [...(thingFirst ? [others[0], ...people, ...others.slice(1)] : [...people, ...others]), nobody("刚才那把是上一把的事了。")];

  // One nomination per recipient.
  const seen = new Set<string>();
  return {
    nominees: nominees.filter((n) => {
      const id = n.kind === "hero" ? `hero:${n.slot}` : n.kind;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  };
}

/**
 * Where the verdict goes next. Appealing a personal nomination ("凭什么是我？")
 * withdraws every personal nomination at once: the next one is never another player.
 */
export function nextAfterAppeal(nominees: Nominee[], i: number): number {
  const last = nominees.length - 1;
  if (nominees[i]?.kind === "hero") {
    const j = nominees.findIndex((n, k) => k > i && n.kind !== "hero");
    return j < 0 ? last : j;
  }
  return Math.min(i + 1, last);
}

/** The dialogue pack's recipient_type for each nominee kind. */
export const RECIPIENT_TYPE: Record<BlameKind, string> = {
  hero: "hero",
  randomizer: "randomizer",
  map: "map",
  payload: "payload",
  objective: "objective",
  highground: "highground",
  nobody: "none",
};
