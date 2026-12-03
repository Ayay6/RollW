import type { Role, Slot, SlotRole } from "./types";

export const ROLE_META: Record<Role, { zh: string; en: string; color: string }> = {
  tank: { zh: "重装", en: "Tank", color: "#4f8dff" },
  damage: { zh: "输出", en: "Damage", color: "#ff5263" },
  support: { zh: "支援", en: "Support", color: "#3fd99a" },
};

/** Slot roles, including 任意 (flex), and the order clicking a slot's role icon cycles through. */
export const SLOT_META: Record<SlotRole, { zh: string; en: string; color: string }> = {
  ...ROLE_META,
  flex: { zh: "任意", en: "Flex", color: "#c9ced6" },
};
export const SLOT_ROLE_CYCLE: SlotRole[] = ["tank", "damage", "support", "flex"];

/** Standard 5v5 layout: 1 tank, 2 damage, 2 support. */
export const LAYOUT_5V5: Role[] = ["tank", "damage", "damage", "support", "support"];

/** 6v6 (role queue): 2 tank, 2 damage, 2 support. */
export const LAYOUT_6V6: Role[] = ["tank", "tank", "damage", "damage", "support", "support"];

export function slotsFor(layout: Role[]): Slot[] {
  return layout.map((role) => ({ role, active: true, heroKey: null, locked: false }));
}

export function defaultSlots(): Slot[] {
  return LAYOUT_5V5.map((role) => ({ role, active: true, heroKey: null, locked: false }));
}

/** 六排 starts as 2-2-2; each slot's role can then be switched. */
export function defaultSixSlots(): Slot[] {
  return slotsFor(LAYOUT_6V6);
}
