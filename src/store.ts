import { useCallback, useEffect, useRef, useState } from "react";
import type { MapItem } from "./core/data/schema";
import type { Synced } from "./core/data/sync";
import { initialMaps, initialRoster, preloadPortraits, refreshMaps, refreshRoster, type HeroRoster } from "./core/heroSource";
import { generateTeam, type DrawMode } from "./core/intel/generate";
import { COMPETITIVE_MAPS, mapProfile } from "./core/intel/profiles";
import { rerollSlot, rollSolo } from "./core/randomizer";
import { defaultSixSlots, defaultSlots, SLOT_ROLE_CYCLE } from "./core/roles";
import type { Hero, Mode, Role, Slot, SlotRole, SoloPick } from "./core/types";
import { setAlwaysOnTop } from "./platform";

const PREFS_KEY = "uts.widget.v1";
/** Kept apart from prefs: a data URL is large and rarely changes. */
const EMBLEM_KEY = "uts.emblem.v1";
export const EMBLEM_MAX_BYTES = 512 * 1024;

function loadEmblem(): string | null {
  try {
    const v = localStorage.getItem(EMBLEM_KEY);
    return v && v.startsWith("data:image/") ? v : null;
  } catch {
    return null;
  }
}

export type EmblemStyle = "logo" | "ring";

/** "none" = no map, "random" = a new random map on every draw, else a map key. */
export type MapChoice = "none" | "random" | string;

interface Prefs {
  drawMode: DrawMode;
  mapChoice: MapChoice;
  /** The map the current team was drawn for (resolved from "random"). */
  currentMap: string | null;
  emblemStyle: EmblemStyle;
  /** The widget's plate: solid black or solid white (matches the panel). */
  plate: "dark" | "light";
  mode: Mode;
  /** The team size the team button goes back to: 5v5 ("team") or 6v6 ("six"). */
  lastTeam: "team" | "six";
  /** 五排 slots (1-2-2). */
  slots: Slot[];
  /** 六排 slots: their own team, each role switchable. */
  six: Slot[];
  solo: SoloPick;
  alwaysOnTop: boolean;
  /** Optional nicknames per team slot, for 「赛博开庭」. */
  nicknames: string[];
  /** Nicknames are off by default: nominations name heroes, not people. */
  showNicknames: boolean;
}

const defaultSolo = (): SoloPick => ({ roles: ["tank", "damage", "support"], heroKey: null, locked: false });

function loadPrefs(): Prefs {
  const fallback: Prefs = { drawMode: "pure", mapChoice: "none", currentMap: null, emblemStyle: "logo", plate: "dark", mode: "solo", lastTeam: "team", slots: defaultSlots(), six: defaultSixSlots(), solo: defaultSolo(), alwaysOnTop: true, nicknames: ["", "", "", "", "", ""], showNicknames: false };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      drawMode: (["pure", "win", "indie"] as const).includes(p.drawMode as DrawMode) ? (p.drawMode as DrawMode) : "pure",
      // A map that has left the pool falls back to "none".
      mapChoice: p.mapChoice === "random" || (typeof p.mapChoice === "string" && mapProfile(p.mapChoice)) ? p.mapChoice! : "none",
      currentMap: typeof p.currentMap === "string" && mapProfile(p.currentMap) ? p.currentMap : null,
      emblemStyle: p.emblemStyle === "ring" ? "ring" : "logo",
      plate: p.plate === "light" ? "light" : "dark",
      mode: p.mode === "team" || p.mode === "six" ? p.mode : "solo",
      lastTeam: p.lastTeam === "six" || (p.lastTeam === undefined && p.mode === "six") ? "six" : "team",
      slots: Array.isArray(p.slots) && p.slots.length === 5 ? p.slots : fallback.slots,
      six: Array.isArray(p.six) && p.six.length === 6 && p.six.every((s) => SLOT_ROLE_CYCLE.includes(s?.role)) ? p.six : fallback.six,
      solo: p.solo && Array.isArray(p.solo.roles) ? p.solo : fallback.solo,
      alwaysOnTop: p.alwaysOnTop ?? true,
      showNicknames: p.showNicknames === true,
      nicknames: Array.isArray(p.nicknames) ? fallback.nicknames.map((_, i) => String(p.nicknames![i] ?? "").slice(0, 12)) : fallback.nicknames,
    };
  } catch {
    return fallback;
  }
}

export function useWidget() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [roster, setRoster] = useState<HeroRoster>(initialRoster);
  const [emblemImage, setEmblemImageState] = useState<string | null>(loadEmblem);
  const [maps, setMaps] = useState<Synced<MapItem[]>>(initialMaps);
  const [refreshing, setRefreshing] = useState(false);
  /** Bumped per slot whenever that slot should play its shuffle animation. */
  const [rollIds, setRollIds] = useState<number[]>(() => [0, 0, 0, 0, 0, 0]);
  const [soloRollId, setSoloRollId] = useState(0);
  const pool = useRef<Hero[]>(roster.heroes);
  pool.current = roster.heroes;

  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    void setAlwaysOnTop(prefs.alwaysOnTop);
  }, [prefs.alwaysOnTop]);

  const refresh = useCallback(async (force = false) => {
    setRefreshing(true);
    const [r, m] = await Promise.all([refreshRoster(force), refreshMaps(force)]);
    setRoster(r);
    setMaps(m);
    preloadPortraits(r.heroes);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    preloadPortraits(roster.heroes);
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 五排 and 六排 keep separate teams; every team action works on the current one.
  const teamKey = prefs.mode === "six" ? "six" : "slots";
  const teamSlots = prefs[teamKey];
  const setSlots = (fn: (s: Slot[]) => Slot[]) => setPrefs((p) => ({ ...p, [teamKey]: fn(p[teamKey]) }));
  const setSolo = (fn: (s: SoloPick) => SoloPick) => setPrefs((p) => ({ ...p, solo: fn(p.solo) }));

  // ---- team ----
  const toggleSlot = (i: number) =>
    setSlots((s) => s.map((x, j) => (j === i ? { ...x, active: !x.active } : x)));

  const toggleLock = (i: number) =>
    setSlots((s) => s.map((x, j) => (j === i && x.heroKey ? { ...x, locked: !x.locked } : x)));

  const rollTeamNow = (mode: DrawMode = prefs.drawMode): boolean => {
    const current = teamSlots;
    if (!current.some((s) => s.active && !s.locked)) return false;
    const choice = prefs.mapChoice;
    const mapKey =
      choice === "random"
        ? COMPETITIVE_MAPS[Math.floor(Math.random() * COMPETITIVE_MAPS.length)].key
        : choice === "none"
          ? null
          : choice;
    const next = generateTeam(current, pool.current, {
      mode,
      map: mapProfile(mapKey),
      avoid: current.map((s) => s.heroKey).filter((k): k is string => !!k),
    });
    setPrefs((p) => ({ ...p, [teamKey]: next, currentMap: mapKey }));
    setRollIds((ids) => ids.map((id, i) => (current[i]?.active && !current[i].locked ? id + 1 : id)));
    return true;
  };

  /** 六排: switch a slot's role T → DPS → 奶 → 任意. A hero who no longer fits is cleared. */
  const cycleRole = (i: number) =>
    setSlots((s) =>
      s.map((x, j) => {
        if (j !== i) return x;
        const role: SlotRole = SLOT_ROLE_CYCLE[(SLOT_ROLE_CYCLE.indexOf(x.role) + 1) % SLOT_ROLE_CYCLE.length];
        const heroRole = x.heroKey ? pool.current.find((h) => h.key === x.heroKey)?.role : undefined;
        const fits = role === "flex" || heroRole === role;
        return fits ? { ...x, role } : { ...x, role, heroKey: null, locked: false };
      }),
    );

  const reroll = (i: number): boolean => {
    const next = rerollSlot(teamSlots, i, pool.current);
    if (next === teamSlots) return false;
    setSlots(() => next);
    setRollIds((ids) => ids.map((id, j) => (j === i ? id + 1 : id)));
    return true;
  };

  // ---- solo ----
  const toggleSoloRole = (role: Role) =>
    setSolo((s) => ({ ...s, roles: s.roles.includes(role) ? s.roles.filter((r) => r !== role) : [...s.roles, role] }));

  const toggleSoloLock = () => setSolo((s) => (s.heroKey ? { ...s, locked: !s.locked } : s));

  const rollSoloNow = (): boolean => {
    const s = prefs.solo;
    if (s.locked) return false;
    const key = rollSolo(s.roles, pool.current, s.heroKey);
    if (!key) return false;
    setSolo((x) => ({ ...x, heroKey: key }));
    setSoloRollId((n) => n + 1);
    return true;
  };

  /** Returns false if the image couldn't be stored (e.g. storage full). */
  const setEmblemImage = (dataUrl: string | null): boolean => {
    try {
      if (dataUrl) localStorage.setItem(EMBLEM_KEY, dataUrl);
      else localStorage.removeItem(EMBLEM_KEY);
    } catch {
      return false;
    }
    setEmblemImageState(dataUrl);
    return true;
  };

  return {
    drawMode: prefs.drawMode,
    /** Picking a different draw mode draws right away with it (team mode only). */
    setDrawMode: (drawMode: DrawMode) => {
      if (drawMode === prefs.drawMode) return;
      setPrefs((p) => ({ ...p, drawMode }));
      if (prefs.mode !== "solo") rollTeamNow(drawMode);
    },
    mapChoice: prefs.mapChoice,
    /** Picking a specific map also re-targets the current team's analysis. */
    setMapChoice: (mapChoice: MapChoice) =>
      setPrefs((p) => ({ ...p, mapChoice, currentMap: mapChoice === "none" ? null : mapChoice === "random" ? p.currentMap : mapChoice })),
    currentMap: mapProfile(prefs.currentMap),
    emblemImage,
    setEmblemImage,
    emblemStyle: prefs.emblemStyle,
    plate: prefs.plate,
    setPlate: (plate: "dark" | "light") => setPrefs((p) => ({ ...p, plate })),
    setEmblemStyle: (emblemStyle: EmblemStyle) => setPrefs((p) => ({ ...p, emblemStyle })),
    mode: prefs.mode,
    setMode: (mode: Mode) => setPrefs((p) => ({ ...p, mode, lastTeam: mode === "solo" ? p.lastTeam : mode })),
    lastTeam: prefs.lastTeam,
    slots: teamSlots,
    solo: prefs.solo,
    alwaysOnTop: prefs.alwaysOnTop,
    setAlwaysOnTopPref: (on: boolean) => setPrefs((p) => ({ ...p, alwaysOnTop: on })),
    nicknames: prefs.nicknames,
    showNicknames: prefs.showNicknames,
    setShowNicknames: (showNicknames: boolean) => setPrefs((p) => ({ ...p, showNicknames })),
    setNickname: (i: number, name: string) =>
      setPrefs((p) => ({ ...p, nicknames: p.nicknames.map((n, j) => (j === i ? name.slice(0, 12) : n)) })),
    roster,
    maps,
    refreshing,
    refresh,
    rollIds,
    soloRollId,
    toggleSlot,
    toggleLock,
    cycleRole,
    reroll,
    toggleSoloRole,
    toggleSoloLock,
    /** The emblem: rolls whatever the current mode is. */
    roll: (): boolean => (prefs.mode === "solo" ? rollSoloNow() : rollTeamNow()),
    rerollSolo: rollSoloNow,
  };
}

export type WidgetApi = ReturnType<typeof useWidget>;
