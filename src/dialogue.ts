import { useMemo } from "react";
import { DIALOGUE } from "./core/dialogue/pack";
import { record, selectLine, type DialogueContext, type DialogueEvent, type DialogueHistory, type DialogueVars, type Line } from "./core/dialogue/selector";

/**
 * App-side dialogue state: recent picks (for cooldowns) and the counters the
 * pack's conditions need. Kept on this computer only. No match history is
 * stored beyond the current loss streak.
 */
const KEY = "uts.dialogue.v1";

interface State {
  history: DialogueHistory;
  lossStreak: number;
  /** The last match recorded, so reopening the same verdict doesn't count it twice. */
  lastMatch: { id: string; result: "win" | "loss"; previousLossStreak: number; lossStreak: number } | null;
}

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "") as Partial<State>;
    return { history: s.history ?? {}, lossStreak: Number(s.lossStreak) || 0, lastMatch: s.lastMatch ?? null };
  } catch {
    return { history: {}, lossStreak: 0, lastMatch: null };
  }
}

let state: State = load();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full: lines may repeat a little sooner, nothing else breaks */
  }
};

/** Pick a line now and remember it for the cooldown. */
export function pickLine(event: DialogueEvent, ctx: DialogueContext = {}, vars: DialogueVars = {}): Line | null {
  const line = selectLine(DIALOGUE, event, ctx, { history: state.history, vars });
  if (line) {
    state = { ...state, history: record(state.history, event, line.id) };
    save();
  }
  return line;
}

/**
 * One line per trigger: the same `trigger` keeps the same line across
 * re-renders; a new trigger (a new draw, a new verdict) picks again.
 */
export function useLine(event: DialogueEvent, trigger: string | null, ctx: DialogueContext = {}, vars: DialogueVars = {}): Line | null {
  return useMemo(
    () => (trigger === null ? null : pickLine(event, ctx, vars)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event, trigger],
  );
}

/**
 * Record a match result once per match id and return the streak context.
 * previous_loss_streak is taken before a win resets the streak.
 */
export function recordMatch(id: string, result: "win" | "loss"): { previous_loss_streak: number; loss_streak: number } {
  const last = state.lastMatch;
  if (last && last.id === id && last.result === result) {
    return { previous_loss_streak: last.previousLossStreak, loss_streak: last.lossStreak };
  }
  // Same match, result corrected: undo the previous count first.
  const base = last && last.id === id ? last.previousLossStreak : state.lossStreak;
  const lossStreak = result === "loss" ? base + 1 : 0;
  state = { ...state, lossStreak, lastMatch: { id, result, previousLossStreak: base, lossStreak } };
  save();
  return { previous_loss_streak: base, loss_streak: lossStreak };
}
