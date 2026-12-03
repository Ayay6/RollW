export type Role = "tank" | "damage" | "support";

export interface Hero {
  key: string;
  name: string;
  role: Role;
  /** Remote portrait URL (Blizzard CDN, via OverFast API). Optional: the UI falls back to a monogram. */
  portrait?: string;
}

/** A team slot's role. "flex" (任意) can be any hero. */
export type SlotRole = Role | "flex";

export interface Slot {
  role: SlotRole;
  active: boolean;
  heroKey: string | null;
  locked: boolean;
}

/** "Just me": one hero from any of the chosen roles. */
export interface SoloPick {
  roles: Role[];
  heroKey: string | null;
  locked: boolean;
}

/** solo: just me · team: 五排 (1-2-2) · six: 六排 (6 slots, each role switchable). */
export type Mode = "solo" | "team" | "six";

export type Rng = () => number;
