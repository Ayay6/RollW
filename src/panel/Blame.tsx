import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import gavel from "../assets/gavel.png";
import type { Line } from "../core/dialogue/selector";
import { analyzeComp } from "../core/intel/analyze";
import { blame, nextAfterAppeal, RECIPIENT_TYPE, type MatchResult, type Nominee } from "../core/intel/blame";
import { localName } from "../core/names";
import { SLOT_META } from "../core/roles";
import { pickLine, recordMatch } from "../dialogue";
import type { WidgetApi } from "../store";
import { RoleIcon } from "../widget/RoleIcon";
import { Pot } from "./Pot";
import { Segmented } from "./Segmented";

interface Session {
  /** This hearing's nominees, shuffled once when it opens. */
  nominees: Nominee[];
  /** Index into nominees. */
  at: number;
  /** The headline for the current nominee (from the dialogue pack). */
  headline: Line | null;
  /** Shown after 「凭什么是我？」. */
  appealLine: Line | null;
  appeals: number;
  /** Line for the match result (win / loss / streak), picked once per session. */
  result: Line | null;
  footer: Line | null;
}

/** 「赛博开庭」: everyone laughs at the game together; the pot can land on anyone or anything. */
export function Blame({ api, keys }: { api: WidgetApi; keys: string[] }) {
  const [result, setResult] = useState<MatchResult>("loss");
  const [session, setSession] = useState<Session | null>(null);

  // The engine's main finding, for the pack's "unexpected win" lines.
  const finding = useMemo(
    () => analyzeComp(keys, api.currentMap).findings[0],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keys.join(), api.currentMap?.key],
  );

  // A different match (or result) is a different case.
  const caseId = keys.join() + "|" + (api.currentMap?.key ?? "");
  const sessionKey = caseId + result;
  const [lastKey, setLastKey] = useState(sessionKey);
  if (sessionKey !== lastKey) {
    setLastKey(sessionKey);
    setSession(null);
  }

  const headlineFor = (n: Nominee): Line | null => {
    if (result === "win") return null;
    const heroName = n.kind === "hero" && n.slot !== undefined ? localName(keys[n.slot]) ?? keys[n.slot] : undefined;
    return pickLine("blame", { recipient_type: RECIPIENT_TYPE[n.kind] }, { hero_name: heroName });
  };

  const open = () => {
    const { nominees } = blame({ keys, map: api.currentMap, result, pool: api.roster.heroes, rng: Math.random });
    const streak = recordMatch(caseId, result);
    const mapId = api.currentMap?.key;
    const resultLine =
      result === "win"
        ? pickLine("match_win", { ...streak, finding_id: finding, map_id: mapId })
        : (streak.loss_streak >= 2 ? pickLine("loss_streak", streak) : null) ?? pickLine("match_loss", { ...streak, map_id: mapId });
    setSession({ nominees, at: 0, headline: headlineFor(nominees[0]), appealLine: null, appeals: 0, result: resultLine, footer: pickLine("blame_footer") });
  };

  /** 「凭什么是我？」 withdraws personal nominations; 「再抽一次」 just moves on. */
  const next = (appeal: boolean) => {
    if (!session) return;
    const at = nextAfterAppeal(session.nominees, session.at);
    const appeals = session.appeals + (appeal ? 1 : 0);
    setSession({
      ...session,
      at,
      appeals,
      headline: headlineFor(session.nominees[at]),
      appealLine: appeal ? pickLine("appeal", { appeal_count: appeals }) : null,
    });
  };

  // Bring the verdict into view: it lands at the bottom of a panel that may be scrolling.
  const card = useRef<HTMLDivElement>(null);
  const shownAt = session?.at ?? -1;
  useEffect(() => {
    if (shownAt >= 0) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [shownAt]);

  const n = session ? session.nominees[Math.min(session.at, session.nominees.length - 1)] : null;
  const last = !!session && session.at >= session.nominees.length - 1;
  const potSlot = result === "loss" && n?.kind === "hero" ? n.slot : undefined;
  const nick = potSlot !== undefined && api.showNicknames ? api.nicknames[potSlot]?.trim() : "";
  const headline = result === "win" ? (session?.result?.text ?? "可以啊。") : (session?.headline?.text ?? n?.title);
  const portrait = (k: string | null) => (k ? api.roster.heroes.find((h) => h.key === k)?.portrait : undefined);

  return (
    <div className="mt-2.5">
      <div className="flex items-center gap-2.5">
        <span className="w-7 shrink-0 text-[11px] text-mute">结果</span>
        <div className="w-[120px]">
          <Segmented
            options={[
              { value: "loss", label: "输了" },
              { value: "win", label: "赢了" },
            ]}
            value={result}
            onChange={setResult}
          />
        </div>
      </div>

      {/* the five defendants, in a row; whoever is nominated wears the pot */}
      <ul className="mt-2 grid gap-1.5 pt-6" style={{ gridTemplateColumns: `repeat(${api.slots.length}, minmax(0, 1fr))` }}>
        {api.slots.map((s, i) => {
          const src = portrait(s.heroKey);
          const potted = potSlot === i;
          return (
            <li key={i} className="relative flex min-w-0 flex-col items-center">
              <AnimatePresence>
                {potted && (
                  <motion.div
                    key={`pot-${session?.at}`}
                    className="pointer-events-none absolute -top-[19px] left-1/2 z-10 -ml-[25px]"
                    initial={{ y: -26, opacity: 0, rotate: -12 }}
                    animate={{ y: 0, opacity: 1, rotate: -4 }}
                    exit={{ y: -14, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 420, damping: 15 }}
                  >
                    <Pot width={50} sparks />
                  </motion.div>
                )}
              </AnimatePresence>
              <div
                className={`aspect-square w-full overflow-hidden rounded-[10px] bg-ink/[0.06] transition-shadow ${
                  potted ? "shadow-[0_0_0_2px_#f0cf73,0_0_12px_2px_rgba(240,207,115,0.55)]" : "shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)]"
                }`}
              >
                {src && <img src={src} alt="" draggable={false} className="h-full w-full object-cover" />}
              </div>
              <div className="mt-1 flex justify-center" title={s.heroKey ? localName(s.heroKey) ?? s.heroKey : undefined}>
                <RoleIcon role={s.role} size={10} color={SLOT_META[s.role].color} />
              </div>
              {api.showNicknames && (
                <input
                  value={api.nicknames[i]}
                  onChange={(e) => api.setNickname(i, e.target.value)}
                  placeholder="昵称"
                  maxLength={12}
                  className="mt-0.5 w-full min-w-0 border-b border-rule bg-transparent px-0.5 text-center text-[10px] outline-none placeholder:text-mute/50 focus:border-sage"
                />
              )}
            </li>
          );
        })}
      </ul>

      <label className="mt-2 flex w-fit cursor-pointer items-center gap-1.5 text-[10.5px] text-mute">
        <input type="checkbox" checked={api.showNicknames} onChange={(e) => api.setShowNicknames(e.target.checked)} className="accent-[#8fa58a]" />
        填昵称（只在这台电脑上）
      </label>

      {!session || !n ? (
        <button
          type="button"
          onClick={open}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3e4a35] py-2 text-[13px] font-semibold tracking-wider text-[#f4f1ea] shadow-[0_2px_0_#2b3425] transition-[opacity,transform] hover:opacity-90 active:translate-y-[1px]"
        >
          <Sparks />
          <img src={gavel} alt="" draggable={false} className="h-[18px] w-auto" />
          {result === "win" ? "赢了！" : "开庭！"}
          <Sparks flip />
        </button>
      ) : (
        <>
          <div ref={card} className="mt-3 scroll-mb-16 rounded-xl border border-rule bg-ink/[0.03] px-3 py-2.5">
            <AnimatePresence mode="wait">
              <motion.div key={session.at} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
                {session.appealLine && <div className="mb-1 text-[10.5px] text-sage-deep">{session.appealLine.text}</div>}
                {result === "loss" && (
                  <div className="flex items-center gap-1.5 text-[10px] tracking-[0.12em] text-sage">
                    {/* not a person: the pot goes next to the label instead */}
                    {n.kind !== "hero" && n.kind !== "nobody" && <Pot width={22} />}
                    {n.label}
                    {nick && <span className="text-mute">（{nick}）</span>}
                  </div>
                )}
                <div className="font-serif-zh mt-0.5 text-[19px] font-semibold leading-snug">{headline}</div>
                {n.body && <p className="mt-1 text-[12px] leading-relaxed">{n.body}</p>}
              </motion.div>
            </AnimatePresence>

            <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
              <span className="font-serif-zh text-sage-deep">{result === "loss" ? (session.result?.text ?? "下一把有说法。") : ""}</span>
              {!last && (
                <button type="button" onClick={() => next(n.kind === "hero")} className="shrink-0 text-mute hover:text-ink">
                  {n.kind === "hero" ? "凭什么是我？" : "再抽一次"}
                </button>
              )}
            </div>
          </div>

          {/* tactical advice is kept apart from the nomination */}
          {n.suggestion && (
            <div className="mt-2 flex gap-2 text-[11px] leading-relaxed">
              <span className="w-12 shrink-0 text-mute">换人建议</span>
              <span>{n.suggestion}</span>
            </div>
          )}
        </>
      )}

      <p className="mt-2 text-[9.5px] leading-snug text-mute/80">
        {session?.footer?.text ?? "只看英雄选择，不看实际操作。"} 不留记录。
      </p>
    </div>
  );
}

/** The little yellow spark marks either side of 「开庭！」. */
function Sparks({ flip = false }: { flip?: boolean }) {
  return (
    <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <g stroke="#f0cf73" strokeWidth="1.8" strokeLinecap="round">
        <line x1="2" y1="2" x2="7" y2="4.5" />
        <line x1="1" y1="7" x2="7" y2="7" />
        <line x1="2" y1="12" x2="7" y2="9.5" />
      </g>
    </svg>
  );
}
