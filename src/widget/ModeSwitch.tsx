import { motion } from "motion/react";
import type { Mode } from "../core/types";
import { SoloGlyph, TeamGlyph } from "./Glyphs";

interface Props {
  mode: Mode;
  /** The team size the team button opens: whichever was used last. */
  lastTeam: "team" | "six";
  onMode: (mode: Mode) => void;
  /** The round 22px side-button style shared with the button right of the emblem. */
  buttonClass: string;
  light?: boolean;
}

const SIZES = [
  { mode: "team", label: "5v5", title: "五排 (5v5)" },
  { mode: "six", label: "6v6", title: "六排 (6v6)" },
] as const;

/**
 * Left of the emblem. Solo: one team button (opens 五排/六排, whichever was used last).
 * Team: a solo button to go back, plus a 5v5 | 6v6 toggle.
 */
export function ModeSwitch({ mode, lastTeam, onMode, buttonClass, light = false }: Props) {
  const solo = mode === "solo";
  return (
    <div className="flex items-center gap-1.5">
      <motion.button
        type="button"
        aria-label={solo ? "切换到组队" : "切换到 Solo"}
        title={solo ? "组队（五排 / 六排）" : "Solo"}
        onClick={() => onMode(solo ? lastTeam : "solo")}
        className={buttonClass}
        initial={{ opacity: 0.9 }}
        whileHover={{ opacity: 1 }}
        whileTap={{ scale: 0.9 }}
        transition={{ opacity: { duration: 0.12 }, scale: { duration: 0.1, ease: "easeOut" } }}
      >
        {solo ? <TeamGlyph size={13} /> : <SoloGlyph size={13} />}
      </motion.button>

      {!solo && (
        <div
          role="radiogroup"
          aria-label="队伍人数"
          className={`flex h-[22px] items-center rounded-full p-[2px] ${
            light ? "bg-black/[0.07] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)]" : "bg-white/20 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28),0_1px_4px_rgba(0,0,0,0.35)]"
          }`}
        >
          {SIZES.map((s) => {
            const on = mode === s.mode;
            return (
              <button
                key={s.mode}
                type="button"
                role="radio"
                aria-checked={on}
                title={s.title}
                onClick={() => onMode(s.mode)}
                className={`relative h-full rounded-full px-[7px] text-[10px] font-semibold leading-none tabular-nums outline-none transition-colors ${
                  on ? (light ? "text-white" : "text-[#161a21]") : light ? "text-[#2b2d31]/60 hover:text-[#2b2d31]" : "text-white/65 hover:text-white"
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="team-size-pill"
                    className={`absolute inset-0 rounded-full ${light ? "bg-[#2b2d31]" : "bg-white/90"}`}
                    transition={{ type: "spring", stiffness: 520, damping: 36 }}
                  />
                )}
                <span className="relative">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
