import pack from "../../data/dialogue.zh-CN.json";
import type { DialogueEntry, DialogueEvent } from "./selector";

/**
 * All dialogue lives in one file: src/data/dialogue.zh-CN.json (the copy
 * pack, rewritten to VOICE_AND_COPYWRITING.md V2.0, with the app's own hero
 * lines merged in as `hero_draw.<hero>.b01`).
 */
export const DIALOGUE: readonly DialogueEntry[] = pack.entries as DialogueEntry[];

/**
 * Where each event may appear. The compact widget is silent: no event is
 * ever shown there. Events not listed anywhere stay disabled until the UI has
 * a place for them (queue and idle have no screen; reroll and lock happen on
 * the compact widget).
 */
export const SURFACES = {
  compact: [] as DialogueEvent[],
  soloPanel: ["hero_draw"] as DialogueEvent[],
  teamPanel: ["verdict", "composition_review", "map_reveal", "blame", "blame_footer", "appeal", "match_win", "match_loss", "loss_streak"] as DialogueEvent[],
  exit: ["exit"] as DialogueEvent[],
};

export const DISABLED_EVENTS: DialogueEvent[] = ["queue", "idle", "reroll", "lock"];
