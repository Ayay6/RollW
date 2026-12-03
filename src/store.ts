import { useCallback, useEffect, useRef, useState } from "react";
import type { MapItem } from "./core/data/schema";
import type { Synced } from "./core/data/sync";
import { initialMaps, initialRoster, preloadPortraits, refreshMaps, refreshRoster, type HeroRoster } from "./core/heroSource";
import { generateTeam, type DrawMode } from "./core/intel/generate";
import { COMPETITIVE_MAPS, mapProfile } from "./core/intel/profiles";
import { rerollSlot, rollSolo } from "./core/randomizer";
import { defaultSlots } from "./core/roles";
import type { Hero, Mode, Role, Slot, SoloPick } from "./core/types";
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
  slots: Slot[];
  solo: SoloPick;
  alwaysOnTop: boolean;
  /** Optional nicknames per team slot, for 「赛博开庭」. */
  nicknames: string[];
  /** Nicknames are off by default: nominations name heroes, not people. */
  showNicknames: boolean;
}

const defaultSolo = (): SoloPick => ({ roles: ["tank", "damage", "support"], heroKey: null, locked: false });

function loadPrefs(): Prefs {
  const fallback: Prefs = { drawMode: "pure", mapChoice: "none", currentMap: null, emblemStyle: "logo", plate: "dark", mode: "solo", slots: defaultSlots(), solo: defaultSolo(), alwaysOnTop: true, nicknames: ["", "", "", "", ""], showNicknames: false };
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
      mode: p.mode === "solo" ? "solo" : "team",
      slots: Array.isArray(p.slots) && p.slots.length === 5 ? p.slots : fallback.slots,
      solo: p.solo && Array.isArray(p.solo.roles) ? p.solo : fallback.solo,
      alwaysOnTop: p.alwaysOnTop ?? true,
      showNicknames: p.showNicknames === true,
      nicknames: Array.isArray(p.nicknames) && p.nicknames.length === 5 ? p.nicknames.map((n) => String(n ?? "").slice(0, 12)) : fallback.nicknames,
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
  const [rollIds, setRollIds] = useState<number[]>(() => [0, 0, 0, 0, 0]);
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

  const setSlots = (fn: (s: Slot[]) => Slot[]) => setPrefs((p) => ({ ...p, slots: fn(p.slots) }));
  const setSolo = (fn: (s: SoloPick) => SoloPick) => setPrefs((p) => ({ ...p, solo: fn(p.solo) }));

  // ---- team ----
  const toggleSlot = (i: number) =>
    setSlots((s) => s.map((x, j) => (j === i ? { ...x, active: !x.active } : x)));

  const toggleLock = (i: number) =>
    setSlots((s) => s.map((x, j) => (j === i && x.heroKey ? { ...x, locked: !x.locked } : x)));

  const rollTeamNow = (mode: DrawMode = prefs.drawMode): boolean => {
    const current = prefs.slots;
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
    setPrefs((p) => ({ ...p, slots: next, currentMap: mapKey }));
    setRollIds((ids) => ids.map((id, i) => (current[i].active && !current[i].locked ? id + 1 : id)));
    return true;
  };

  const reroll = (i: number): boolean => {
    const next = rerollSlot(prefs.slots, i, pool.current);
    if (next === prefs.slots) return false;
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
      if (prefs.mode === "team") rollTeamNow(drawMode);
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
    setMode: (mode: Mode) => setPrefs((p) => ({ ...p, mode })),
    slots: prefs.slots,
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
    reroll,
    toggleSoloRole,
    toggleSoloLock,
    /** The emblem: rolls whatever the current mode is. */
    roll: (): boolean => (prefs.mode === "solo" ? rollSoloNow() : rollTeamNow()),
    rerollSolo: rollSoloNow,
  };
}

export type WidgetApi = ReturnType<typeof useWidget>;
