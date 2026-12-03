import { motion, useAnimate } from "motion/react";
import { useRef } from "react";
import { SLOT_META } from "../core/roles";
import type { Hero, Slot } from "../core/types";
import { LockGlyph } from "./Glyphs";
import { RoleIcon } from "./RoleIcon";
import { useShuffle } from "./useShuffle";

const DOUBLE_CLICK_MS = 230;

interface Props {
  index: number;
  slot: Slot;
  hero: Hero | undefined;
  rolePool: Hero[];
  rollId: number;
  onToggle: () => void;
  onReroll: () => boolean;
  onToggleLock: () => void;
  onHover: (hovering: boolean) => void;
  /** The plate is white: dim icons go dark instead of light. */
  light?: boolean;
  /** 六排: clicking the role icon switches this slot's role. */
  onCycleRole?: () => void;
  /** 六排 fits six tiles in the same width: slightly smaller tiles. */
  compact?: boolean;
}

export function HeroSlot({ index, slot, hero, rolePool, rollId, onToggle, onReroll, onToggleLock, onHover, light = false, onCycleRole, compact = false }: Props) {
  const color = SLOT_META[slot.role].color;
  const shuffleHero = useShuffle(rollId, rolePool, 360 + index * 45);
  const [scope, animate] = useAnimate();
  const clickTimer = useRef<number | null>(null);

  const shake = () => void animate(scope.current, { x: [0, -3, 3, -2, 2, 0] }, { duration: 0.28 });

  const shown = shuffleHero ?? hero;
  const settled = !shuffleHero && !!hero;

  return (
    <motion.div
      className="relative"
      animate={{ y: slot.active ? -5 : 0 }}
      transition={{ type: "spring", stiffness: 520, damping: 30 }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <div ref={scope}>
        <motion.button
          type="button"
          aria-pressed={slot.active}
          aria-label={hero ? hero.name : SLOT_META[slot.role].zh}
          className={`relative grid place-items-center overflow-hidden rounded-[12px] outline-none ${compact ? "size-[42px]" : "size-[46px]"}`}
          style={{
            background: "rgba(18,20,26,0.72)",
            boxShadow: slot.locked
              ? `inset 0 0 0 1.5px ${color}aa, 0 1px 0 rgba(255,255,255,0.05) inset`
              : "inset 0 0 0 1px rgba(255,255,255,0.07)",
          }}
          animate={{
            opacity: slot.active ? 1 : 0.42,
            filter: slot.active ? "grayscale(0) brightness(1)" : "grayscale(1) brightness(0.75)",
          }}
          transition={{ duration: 0.18 }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => {
            // Empty slots toggle instantly; portraits wait briefly so a double-click can lock instead.
            if (!slot.heroKey) return onToggle();
            if (clickTimer.current) return;
            clickTimer.current = window.setTimeout(() => {
              clickTimer.current = null;
              onToggle();
            }, DOUBLE_CLICK_MS);
          }}
          onDoubleClick={() => {
            if (clickTimer.current) window.clearTimeout(clickTimer.current);
            clickTimer.current = null;
            if (slot.heroKey) onToggleLock();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (slot.locked || !onReroll()) shake();
          }}
        >
          {shown?.portrait ? (
            <motion.img
              key={settled ? `final-${shown.key}` : "shuffle"}
              src={shown.portrait}
              alt=""
              draggable={false}
              className="size-full object-cover object-[50%_18%]"
              initial={settled ? { scale: 1.18, opacity: 0.6 } : false}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
            />
          ) : shown ? (
            <span className="text-[13px] font-semibold text-white/85">{shown.name.slice(0, 2)}</span>
          ) : null /* not drawn yet: a blank tile; the role icon below says which role */}

          {slot.locked && (
            <span className="absolute right-[3px] top-[3px] grid size-[13px] place-items-center rounded-full bg-black/70 text-white/90">
              <LockGlyph />
            </span>
          )}
        </motion.button>
      </div>

      {/* role icon under the slot, same as the solo toggles: dim when off, role colour + glow when on */}
      {/* in 六排 it's a button: T → DPS → 奶 → 任意 */}
      <motion.div
        className={`mt-1 flex justify-center ${onCycleRole ? "" : "pointer-events-none"}`}
        animate={{ filter: slot.active ? `drop-shadow(0 0 4px ${color}aa)` : `drop-shadow(0 0 0px ${color}00)` }}
        transition={{ duration: 0.16 }}
      >
        {onCycleRole ? (
          <motion.button
            type="button"
            title={`${SLOT_META[slot.role].zh}（点一下换职责）`}
            aria-label={`职责：${SLOT_META[slot.role].zh}，点一下切换`}
            onClick={onCycleRole}
            className="grid place-items-center rounded-full px-1 outline-none"
            whileHover={{ scale: 1.25 }}
            whileTap={{ scale: 0.85 }}
          >
            <RoleIcon role={slot.role} size={13} color={slot.active ? color : light ? "rgba(60,65,75,0.4)" : "rgba(190,195,205,0.6)"} />
          </motion.button>
        ) : (
          <RoleIcon role={slot.role} size={13} color={slot.active ? color : light ? "rgba(60,65,75,0.4)" : "rgba(190,195,205,0.6)"} />
        )}
      </motion.div>
    </motion.div>
  );
}
