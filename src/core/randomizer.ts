import type { Hero, Rng, Role, Slot, SlotRole } from "./types";

/**
 * Pure team randomizer, shared by the desktop widget and (later) the website.
 * No React, no I/O: give it slots and a hero pool, get new slots back.
 */

function pick<T>(items: T[], rng: Rng): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

export function heroesByRole(pool: Hero[], role: Role): Hero[] {
  return pool.filter((h) => h.role === role);
}

/** Heroes a slot can hold: its role's heroes, or everyone for a flex (任意) slot. */
export function heroesForSlot(pool: Hero[], role: SlotRole): Hero[] {
  return role === "flex" ? pool : heroesByRole(pool, role);
}

/**
 * Roll every active, unlocked slot. Locked slots are kept as they are.
 * Inactive, unlocked slots are cleared. No hero appears twice in the result.
 */
export function rollTeam(slots: Slot[], pool: Hero[], rng: Rng = Math.random): Slot[] {
  const taken = new Set<string>();
  for (const s of slots) if (s.locked && s.heroKey) taken.add(s.heroKey);

  return slots.map((s) => {
    if (s.locked) return s;
    if (!s.active) return { ...s, heroKey: null };
    const choice = pick(
      heroesForSlot(pool, s.role).filter((h) => !taken.has(h.key)),
      rng,
    );
    if (choice) taken.add(choice.key);
    return { ...s, heroKey: choice?.key ?? null };
  });
}

/**
 * Reroll one slot. The new hero differs from the current one and from
 * every other hero on the team. Locked slots are returned unchanged.
 */
export function rerollSlot(slots: Slot[], index: number, pool: Hero[], rng: Rng = Math.random): Slot[] {
  const target = slots[index];
  if (!target || target.locked) return slots;

  const taken = new Set(slots.map((s) => s.heroKey).filter((k): k is string => k !== null));
  const candidates = heroesForSlot(pool, target.role).filter((h) => !taken.has(h.key));
  const choice = pick(candidates, rng);
  if (!choice) return slots;

  return slots.map((s, i) => (i === index ? { ...s, heroKey: choice.key, active: true } : s));
}

/**
 * Solo roll: one hero from any of the chosen roles (several roles = flex).
 * Avoids repeating the current hero when there is any alternative.
 */
export function rollSolo(roles: Role[], pool: Hero[], current: string | null, rng: Rng = Math.random): string | null {
  const eligible = pool.filter((h) => roles.includes(h.role));
  const fresh = eligible.filter((h) => h.key !== current);
  return pick(fresh.length > 0 ? fresh : eligible, rng)?.key ?? null;
}
