import { AnimatePresence, motion } from "motion/react";
import { Fragment, useState } from "react";

interface Props {
  /** [action, what it does], one row each. */
  rows: [string, string][];
  /** Accessible name of the "?" button. */
  label?: string;
  light?: boolean;
}

/**
 * A small "?" in the plate's top-left corner. Hovering it (or focusing it)
 * shows every mouse action for the current mode, so the widget itself stays
 * free of instructions. The card floats over the widget, never outside it:
 * the window is only as big as the widget, so anything outside would be cut off.
 */
export function Help({ rows, label = "Help", light = false }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute left-1.5 top-1.5 z-20">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className={`grid size-4 place-items-center rounded-full text-[10px] font-semibold leading-none outline-none transition-colors ${
          light ? "text-black/40 hover:bg-black/10 hover:text-black/80" : "text-white/50 hover:bg-white/15 hover:text-white"
        }`}
      >
        ?
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className={`pointer-events-none absolute left-0 top-5 grid grid-cols-[auto_auto] gap-x-3 gap-y-[7px] whitespace-nowrap rounded-[10px] px-2.5 py-2 text-[10.5px] leading-none ${
              light
                ? "bg-white text-[#2b2d31] shadow-[0_6px_18px_-6px_rgba(0,0,0,0.3),inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                : "bg-[#0c0f14]/95 text-white/90 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.6),inset_0_0_0_1px_rgba(255,255,255,0.12)]"
            }`}
          >
            {rows.map(([action, effect]) => (
              <Fragment key={action}>
                <span className={light ? "text-black/45" : "text-white/50"}>{action}</span>
                <span>{effect}</span>
              </Fragment>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
