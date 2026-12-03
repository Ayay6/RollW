/**
 * Copy for 「这阵容能玩吗？」, written to VOICE_AND_COPYWRITING.md V2.0:
 * a friend who plays Overwatch, not an institution. The engine decides the
 * facts; this file only decides how to say them. Banter lines live in the
 * dialogue pack (src/data/dialogue.zh-CN.json).
 */

/**
 * Every legal composition can be tried. The verdict's tone reflects how hard
 * it is to execute — never a win rate, never the players' skill.
 */
export type VerdictKey = "normal" | "good" | "unusual" | "coordinate" | "map" | "hard" | "unknown";

export const VERDICTS: Record<VerdictKey, { word: string; line: string }> = {
  normal: { word: "能。", line: "正常打就行。" },
  good: { word: "能啊。", line: "这套可以留着下次玩。" },
  unusual: { word: "还真能。", line: "第一眼没看懂，仔细想想有点东西。" },
  coordinate: { word: "能，但得商量一下。", line: "进场时间对一下。" },
  map: { word: "能，换张图更能。", line: "等一个国王大道。" },
  hard: { word: "能？", line: "有点想看这把怎么打。" },
  unknown: { word: "先打打看。", line: "目前还不好判断。" },
};

/** 怎么打 */
export const WIN_CONDITIONS = {
  dive: "一起切后排，先拿人头再拿点。",
  brawl: "抱团贴近打，别一个一个过去。",
  poke: "远处先消耗，对面残了再进。",
  mixed: "各打各的位置，团战前集合一下。",
} as const;

/** 一句主要观察: what the team does well. */
export const STRENGTHS = {
  air: "天上挺热闹的，也有人奶得到。",
  space: "前排够硬，正面站得住。",
  resource: "奶量够，打得起消耗。",
  firepower: "远近都有火力。",
  synergy: "大家打的是同一个节奏。",
  mapFit: "这套挺适合这张图。",
  adaptability: "被针对了还能换打法。",
} as const;

/** 可选调整 */
export const SWAP_ENDINGS = ["不一定非得换。", "不换也能打。"];
export const NO_CHANGE = "不用换，先打一把看看。";

export type MetricKey = "mapRespect" | "unity" | "execution" | "objective";

/**
 * The four bars: [label, low (<40), mid, high (≥70)]. The numbers are the
 * engine's dimensions (hero and map mechanics), not win rates.
 */
export const METRICS: Record<MetricKey, [string, string, string, string]> = {
  mapRespect: ["地图尊重程度", "这图怎么打，这套有自己的想法。", "地图的意思，听进去了一半。", "这图像是专门给这套做的。"],
  unity: ["团队意见统一度", "五个人五个想法。", "大方向一致，细节各有想法。", "五个人想的是同一件事。"],
  execution: ["战略执行难度", "照着打就行。", "要一点默契，语音开着。", "理论上能打。"],
  objective: ["推车意愿", "车边常年没人。", "有人推，但不多。", "车边永远有人。"],
};

/** On control maps there's no cart: the same bar is about standing on the point. */
export const POINT_METRIC: [string, string, string, string] = ["站点意愿", "点里常年没人。", "有人站，但不多。", "点里永远有人。"];

export function metricCaption(key: MetricKey, value: number, control = false): string {
  const [, low, mid, high] = key === "objective" && control ? POINT_METRIC : METRICS[key];
  return value < 40 ? low : value >= 70 ? high : mid;
}
