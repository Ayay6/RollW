import { motion, useAnimate } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { displayName } from "../core/names";
import type { Hero, Role } from "../core/types";
import type { WidgetApi } from "../store";
import logoUrl from "../assets/logo.png";
import logoInkUrl from "../assets/logo-ink.png";
import { Emblem } from "./Emblem";
import { ChevronGlyph } from "./Glyphs";
import { Help } from "./Help";
import { HeroSlot } from "./HeroSlot";
import { ModeSwitch } from "./ModeSwitch";
import { SoloView } from "./SoloView";

interface Props {
  api: WidgetApi;
  expanded: boolean;
  onToggleExpanded: () => void;
}

export function Widget({ api, expanded, onToggleExpanded }: Props) {
  const { slots, roster, rollIds } = api;
  const [hovered, setHovered] = useState<number | null>(null);
  const [spinKey, setSpinKey] = useState(0);
  const [row, animateRow] = useAnimate();

  const byKey = useMemo(() => new Map(roster.heroes.map((h) => [h.key, h])), [roster.heroes]);
  const byRole = useMemo(() => {
    const m: Record<Role, Hero[]> = { tank: [], damage: [], support: [] };
    for (const h of roster.heroes) m[h.role].push(h);
    return m;
  }, [roster.heroes]);

  const solo = api.mode === "solo";
  const six = api.mode === "six";
  const light = api.plate === "light";
  const sideButton = light
    ? "grid size-[22px] shrink-0 place-items-center rounded-full bg-black/[0.07] text-[#2b2d31] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)] outline-none transition-colors hover:bg-black/[0.12]"
    : "grid size-[22px] shrink-0 place-items-center rounded-full bg-white/20 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28),0_1px_4px_rgba(0,0,0,0.35)] outline-none transition-colors hover:bg-white/30";
  const soloHero = api.solo.heroKey ? byKey.get(api.solo.heroKey) : undefined;
  // In solo mode the single portrait reports itself as index 0.
  const hoveredKey = hovered === null ? null : solo ? api.solo.heroKey : (slots[hovered]?.heroKey ?? null);
  const hoveredHero = hoveredKey ? byKey.get(hoveredKey) : undefined;
  const label = hoveredHero ? displayName(hoveredHero) : null;

  // The name sits right under the hovered slot (solo: under the one portrait, i.e. centred).
  const labelRow = useRef<HTMLDivElement>(null);
  const [labelX, setLabelX] = useState<number | null>(null);
  useLayoutEffect(() => {
    const tile = solo || hovered === null ? null : row.current?.querySelector("[data-slots]")?.children[hovered];
    const box = labelRow.current;
    if (!tile || !box) {
      setLabelX(null);
      return;
    }
    const t = tile.getBoundingClientRect();
    setLabelX(t.left + t.width / 2 - box.getBoundingClientRect().left);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hovered, solo, slots.length]);
  /** Centre a name on its slot, but keep a long one from sticking out past the plate's edge. */
  const labelEl = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = labelEl.current;
    const box = labelRow.current;
    if (!el || !box) return;
    const w = box.clientWidth;
    const half = el.offsetWidth / 2;
    const x = Math.min(Math.max(labelX ?? w / 2, half - 6), w - half + 6);
    el.style.left = `${x - half}px`;
  });

  // Every mouse action for the current mode, behind the "?" in the corner.
  const helpRows: [string, string][] = solo
    ? [["点 OW logo", "抽英雄"], ["点职责图标", "选能抽的职责"], ["双击头像", "锁定 / 解锁"], ["右键头像", "重抽"]]
    : [
        ["点 OW logo", "抽整队"],
        ["单击头像", "取消 / 选中这个位置"],
        ["双击头像", "锁定 / 解锁"],
        ["右键头像", "只重抽这一个"],
        ...(six ? ([["点职责图标", "切换职责"]] as [string, string][]) : []),
      ];

  const roll = () => {
    if (api.roll()) setSpinKey((k) => k + 1);
    else void animateRow(row.current, { x: [0, -4, 4, -2, 0] }, { duration: 0.3 });
  };

  return (
    // A dark plate behind everything, so the widget reads on any wallpaper,
    // light or dark (the window itself is transparent).
    <div
      className={`relative mx-auto mt-1.5 flex w-fit select-none flex-col items-center rounded-[20px] px-3 pb-2 pt-1.5 ${
        light
          ? "bg-paper shadow-[0_8px_24px_-12px_rgba(0,0,0,0.4),inset_0_0_0_1px_rgba(0,0,0,0.08)]"
          : "bg-[#161a21] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.45),inset_0_0_0_1px_rgba(255,255,255,0.14)]"
      }`}
    >
      {/* Fixed-height stage, content bottom-aligned: solo (58px portrait + toggles) and
          team (46px slots + icons) occupy the same height, so switching modes never
          changes the window height or moves the emblem, and the icon rows line up. */}
      <Help rows={helpRows} label="操作说明" light={light} />

      <div ref={row} className="flex h-[94px] items-end justify-center">
        {solo ? (
          <SoloView
            solo={api.solo}
            hero={soloHero}
            heroes={roster.heroes}
            rollId={api.soloRollId}
            onToggleRole={api.toggleSoloRole}
            onReroll={api.rerollSolo}
            onToggleLock={api.toggleSoloLock}
            onHover={(h) => setHovered(h ? 0 : null)}
            light={light}
          />
        ) : (
          <div data-slots className={`flex ${six ? "gap-1.5" : "gap-2"}`}>
            {slots.map((slot, i) => (
              <HeroSlot
                key={i}
                index={i}
                slot={slot}
                hero={slot.heroKey ? byKey.get(slot.heroKey) : undefined}
                rolePool={slot.role === "flex" ? roster.heroes : byRole[slot.role]}
                compact={six}
                onCycleRole={six ? () => api.cycleRole(i) : undefined}
                rollId={rollIds[i]}
                onToggle={() => api.toggleSlot(i)}
                onReroll={() => api.reroll(i)}
                onToggleLock={() => api.toggleLock(i)}
                onHover={(h) => setHovered((cur) => (h ? i : cur === i ? null : cur))}
                light={light}
              />
            ))}
          </div>
        )}
      </div>

      {/* hover-only hero name; reserves its line so nothing jumps */}
      <div ref={labelRow} className="relative h-[18px] self-stretch">
        <div ref={labelEl} className="absolute bottom-0 whitespace-nowrap">
          {label && (
            <motion.div
              key={label.primary}
              initial={{ opacity: 0, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.12 }}
              className={`whitespace-nowrap text-[11.5px] font-medium tracking-wide ${light ? "text-[#2b2d31]" : "text-shadow-name text-white/90"}`}
            >
              {label.primary}
              {label.secondary && <span className={`ml-1.5 ${light ? "text-black/45" : "text-white/50"}`}>{label.secondary}</span>}
            </motion.div>
          )}
        </div>
      </div>

      {/* buttons sit beside the emblem in the flow, so the plate always wraps them */}
      {/* 1fr | emblem | 1fr: the emblem stays centred however wide the mode switch gets */}
      <div className="mt-0.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex justify-end">
          <ModeSwitch mode={api.mode} lastTeam={api.lastTeam} onMode={api.setMode} buttonClass={sideButton} light={light} />
        </div>
        <Emblem onRoll={roll} spinKey={spinKey} image={light ? logoInkUrl : logoUrl} light={light} />
        <div className="flex justify-start">
        <motion.button
          type="button"
          aria-label={expanded ? "收起" : "展开"}
          aria-expanded={expanded}
          onClick={onToggleExpanded}
          className={sideButton}
          initial={{ opacity: 0.9 }}
          whileHover={{ opacity: 1 }}
          whileTap={{ scale: 0.9 }}
          transition={{ opacity: { duration: 0.12 }, scale: { duration: 0.1, ease: "easeOut" } }}
          animate={{ rotate: expanded ? 180 : 0 }}
        >
          <ChevronGlyph size={12} />
        </motion.button>
        </div>
      </div>
    </div>
  );
}
