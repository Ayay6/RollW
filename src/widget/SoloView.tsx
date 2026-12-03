import { motion, useAnimate } from "motion/react";
import { useMemo } from "react";
import { ROLE_META } from "../core/roles";
import type { Hero, Role, SoloPick } from "../core/types";
import { LockGlyph } from "./Glyphs";
import { RoleIcon } from "./RoleIcon";
import { useShuffle } from "./useShuffle";

const ROLES: Role[] = ["tank", "damage", "support"];

interface Props {
  solo: SoloPick;
  hero: Hero | undefined;
  heroes: Hero[];
  rollId: number;
  onToggleRole: (role: Role) => void;
  onReroll: () => boolean;
  onToggleLock: () => void;
  onHover: (hovering: boolean) => void;
  /** The plate is white: dim icons go dark instead of light. */
  light?: boolean;
}

/** "Just me": one large portrait and three role pips (multi-select = flex). */
export function SoloView({ solo, hero, heroes, rollId, onToggleRole, onReroll, onToggleLock, onHover, light = false }: Props) {
  const pool = useMemo(() => heroes.filter((h) => solo.roles.includes(h.role)), [heroes, solo.roles]);
  const shuffleHero = useShuffle(rollId, pool, 520);
  const [scope, animate] = useAnimate();

  const shown = shuffleHero ?? hero;
  const settled = !shuffleHero && !!hero;
  const color = shown ? ROLE_META[shown.role].color : "rgba(255,255,255,0.25)";
  const shake = () => void animate(scope.current, { x: [0, -3, 3, -2, 2, 0] }, { duration: 0.28 });

  return (
    <div className="flex flex-col items-center">
      <div ref={scope} className="relative" onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)}>
        <motion.button
          type="button"
          aria-label={hero ? hero.name : "还没抽"}
          className="relative grid size-[58px] place-items-center overflow-hidden rounded-[15px] outline-none"
          style={{
            background: "rgba(18,20,26,0.72)",
            boxShadow: solo.locked ? `inset 0 0 0 1.5px ${color}aa` : "inset 0 0 0 1px rgba(255,255,255,0.07)",
          }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          onDoubleClick={() => hero && onToggleLock()}
          onContextMenu={(e) => {
            e.preventDefault();
            if (solo.locked || !onReroll()) shake();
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
            <span className="text-[15px] font-semibold text-white/85">{shown.name.slice(0, 2)}</span>
          ) : (
            <span className="flex gap-0.5 opacity-60">
              {solo.roles.map((r) => (
                <RoleIcon key={r} role={r} color={ROLE_META[r].color} size={solo.roles.length > 1 ? 15 : 22} />
              ))}
            </span>
          )}
          {solo.locked && (
            <span className="absolute right-[4px] top-[4px] grid size-[14px] place-items-center rounded-full bg-black/70 text-white/90">
              <LockGlyph />
            </span>
          )}
        </motion.button>
        {/* faint role-coloured underline once a hero is drawn */}
        <motion.span
          className="pointer-events-none absolute -bottom-[6px] left-1/2 h-[3px] -translate-x-1/2 rounded-full"
          style={{ background: color, boxShadow: `0 0 8px 1px ${color}99` }}
          animate={{ width: shown ? 26 : 0, opacity: shown ? 1 : 0 }}
          transition={{ duration: 0.2 }}
        />
      </div>

      {/* role toggles: official role icons, dim when off, role colour when on */}
      <div className="mt-2.5 flex gap-1.5">
        {ROLES.map((r) => {
          const on = solo.roles.includes(r);
          const c = ROLE_META[r].color;
          return (
            <motion.button
              key={r}
              type="button"
              aria-pressed={on}
              aria-label={ROLE_META[r].zh}
              title={ROLE_META[r].zh}
              className="grid size-[26px] place-items-center rounded-full outline-none"
              whileHover={{ scale: 1.12 }}
              whileTap={{ scale: 0.9 }}
              animate={{
                y: on ? -2 : 0,
                filter: on ? `drop-shadow(0 0 4px ${c}aa)` : `drop-shadow(0 0 0px ${c}00)`,
              }}
              transition={{ y: { type: "spring", stiffness: 520, damping: 28 }, default: { duration: 0.16 } }}
              onClick={() => onToggleRole(r)}
            >
              <RoleIcon role={r} size={16} color={on ? c : light ? "rgba(60,65,75,0.4)" : "rgba(190,195,205,0.6)"} />
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
