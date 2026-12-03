export type Role = "tank" | "damage" | "support";

export interface Hero {
  key: string;
  name: string;
  role: Role;
  /** Remote portrait URL (Blizzard CDN, via OverFast API). Optional: the UI falls back to a monogram. */
  portrait?: string;
}

export interface Slot {
  role: Role;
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

export type Mode = "solo" | "team";

export type Rng = () => number;
