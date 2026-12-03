import { motion } from "motion/react";
import { displayName, localName } from "../core/names";
import { useLine } from "../dialogue";
import { ROLE_META } from "../core/roles";
import type { Hero, Role } from "../core/types";


function rolesLabel(roles: Role[]): string {
  if (roles.length === 0) return "先点亮一个职责";
  if (roles.length === 3) return "补位，什么都行";
  return roles.map((r) => ROLE_META[r].zh).join(" / ");
}

/** Solo: no analysis, just one line on how to play this hero. */
export function SoloNote({ hero, roles, rollId }: { hero: Hero | undefined; roles: Role[]; rollId: number }) {
  // A new line per draw; the same draw keeps its line while the panel re-renders.
  const line = useLine("hero_draw", hero ? `${rollId}:${hero.key}` : null, { hero_id: hero?.key }, { hero_name: hero ? localName(hero.key) ?? hero.name : undefined });
  if (!hero) {
    return (
      <p className="font-serif-zh mt-4 text-[12.5px] text-sage-deep">
        {rolesLabel(roles)}。点一下标志，抽一个。
      </p>
    );
  }
  const name = displayName(hero);
  return (
    <motion.div key={hero.key} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mt-4">
      <div className="flex items-baseline gap-2">
        <span className="h-3.5 w-[3px] self-center rounded-full" style={{ background: ROLE_META[hero.role].color }} />
        <span className="font-serif-zh text-[17px] font-semibold">{name.primary}</span>
        {name.secondary && <span className="text-[11px] text-mute">{name.secondary}</span>}
      </div>
      <p className="font-serif-zh mt-2 text-[13px] leading-relaxed text-ink/85">{line?.text}</p>
    </motion.div>
  );
}
