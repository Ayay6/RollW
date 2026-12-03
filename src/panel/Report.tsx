import { motion } from "motion/react";
import { Fragment, useMemo, useState } from "react";
import { analyzeComp } from "../core/intel/analyze";
import { DRAW_MODES } from "../core/intel/generate";
import { COMPETITIVE_MAPS, mapLabel, modeLabel } from "../core/intel/profiles";
import { localName } from "../core/names";
import { useLine } from "../dialogue";
import type { WidgetApi } from "../store";
import gavel from "../assets/gavel.png";
import { Blame } from "./Blame";
import { Segmented } from "./Segmented";

const MAPS_BY_MODE = COMPETITIVE_MAPS.reduce<Record<string, typeof COMPETITIVE_MAPS>>((acc, m) => {
  (acc[m.mode] ??= []).push(m);
  return acc;
}, {});

type Section = "canplay" | "blame";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-7 shrink-0 text-[11px] text-mute">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** Five-stack: how to draw, which map, then 「这能玩？」 or 「赛博开庭」. */
export function Report({ api }: { api: WidgetApi }) {
  const [section, setSection] = useState<Section>("canplay");
  const keys = api.slots.map((s) => s.heroKey).filter((k): k is string => !!k);
  const complete = keys.length === api.slots.length;

  return (
    <div className="mt-2.5">
      <div className="space-y-1.5">
        <Row label="抽法">
          <Segmented
            options={DRAW_MODES.map((m) => ({ value: m.mode, label: m.label, title: m.hint }))}
            value={api.drawMode}
            onChange={api.setDrawMode}
          />
        </Row>
        <Row label="地图">
          <select
            value={api.mapChoice}
            onChange={(e) => api.setMapChoice(e.target.value)}
            className="w-full rounded-md border border-rule bg-transparent px-1.5 py-[3px] text-[11.5px] text-ink outline-none focus:border-sage"
          >
            <option value="none">不指定</option>
            <option value="random">每把随机一张</option>
            {Object.entries(MAPS_BY_MODE).map(([mode, maps]) => (
              <optgroup key={mode} label={modeLabel(mode)}>
                {maps.map((m) => (
                  <option key={m.key} value={m.key}>
                    {mapLabel(m)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Row>
        {api.mapChoice === "random" && api.currentMap && (
          <div className="pl-[38px] text-[10.5px] text-mute">
            这把：<span className="text-ink">{mapLabel(api.currentMap)}</span>
            <MapReveal mapKey={api.currentMap.key} />
          </div>
        )}
      </div>

      {/* two questions about the same five people */}
      <div role="tablist" className="mt-2.5 flex items-center gap-4 border-t border-rule pt-2">
        {(
          [
            ["canplay", "这能玩？"],
            ["blame", "赛博开庭"],
          ] as const
        ).map(([s, label], i) => (
          <Fragment key={s}>
          {i > 0 && <span aria-hidden className="h-3.5 w-px bg-rule" />}
          <button
            type="button"
            role="tab"
            aria-selected={section === s}
            onClick={() => setSection(s)}
            className={`font-serif-zh flex items-center gap-1 text-[13.5px] transition-colors ${section === s ? "font-semibold text-ink" : "text-mute hover:text-ink"}`}
          >
            {s === "blame" && <img src={gavel} alt="" draggable={false} className={`h-[15px] w-auto transition-opacity ${section === s ? "" : "opacity-60"}`} />}
            {label}
          </button>
          </Fragment>
        ))}
      </div>

      {!complete ? (
        <p className="font-serif-zh mt-3 text-[12.5px] text-sage-deep">
          {section === "canplay" ? "抽满五个人，再来问能不能玩。" : "先抽满五个人。还没开打，不好怪谁。"}
        </p>
      ) : section === "canplay" ? (
        <CanPlay api={api} keys={keys} />
      ) : (
        <Blame api={api} keys={keys} />
      )}
    </div>
  );
}

function CanPlay({ api, keys }: { api: WidgetApi; keys: string[] }) {
  const locked = api.slots.map((s) => s.locked);
  const analysis = useMemo(
    () => analyzeComp(keys, api.currentMap, api.roster.heroes, locked),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keys.join(), api.currentMap?.key, locked.join(), api.roster.heroes],
  );

  // At most one short quip per review, chosen by the engine's main finding (none → the general line).
  // Skipped when it would just repeat an observation.
  const reviewId = keys.join() + (api.currentMap?.key ?? "");
  const map = api.currentMap;
  const headline = useLine("verdict", reviewId, {
    verdict_pool: analysis.verdictPool,
    map_id: map?.key,
    kings_row: !!map && map.key === "kings-row",
    map_issue: analysis.mapIssue,
    map_random: api.mapChoice === "random",
  });
  // Under the joke, one plain sentence about the comp.
  const subline = analysis.verdictKey === "unknown" ? analysis.verdict.line : analysis.strength;
  const quipLine = useLine("composition_review", reviewId, { finding_id: analysis.findings[0] });
  const said = new Set([headline?.text, subline, ...analysis.observations.map((o) => o.text)]);
  const quip = quipLine && !said.has(quipLine.text) ? quipLine : null;

  return (
    <motion.div key={reviewId} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
      {/* title → one main observation */}
      <div className="mt-2">
        <div className="font-serif-zh text-[22px] font-semibold leading-tight">{headline?.text ?? analysis.verdict.word}</div>
        <p className="mt-1 text-[12px] text-mute">{subline}</p>
      </div>

      {/* triggered observations only (2–4), no fixed scores */}
      {analysis.observations.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {analysis.observations.map((o) => (
            <li key={o.finding} className="flex items-baseline gap-2 text-[11.5px] leading-relaxed">
              <span className="shrink-0 rounded bg-sage/15 px-1.5 py-[1px] text-[10.5px] text-sage-deep">{o.label}</span>
              <span>{o.text}</span>
            </li>
          ))}
        </ul>
      )}

      {/* four bars, 2×2: mechanics-based, not win rates */}
      <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-rule pt-2">
        {analysis.metrics.map((m, i) => (
          <li key={m.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-1 text-[10.5px]">
              <span className="truncate text-mute">{m.label}</span>
              <span className="tabular-nums">{m.value === null ? "—" : `${m.value}%`}</span>
            </div>
            <div className="mt-0.5 h-[5px] overflow-hidden rounded-full bg-ink/[0.07]">
              <motion.div
                className="h-full rounded-full bg-sage"
                initial={{ width: 0 }}
                animate={{ width: `${m.value ?? 0}%` }}
                transition={{ duration: 0.5, delay: 0.04 * i, ease: "easeOut" }}
              />
            </div>
            <div className="mt-0.5 text-[10px] leading-snug text-sage-deep">{m.caption}</div>
          </li>
        ))}
      </ul>

      {/* optional short banter */}
      {quip && <p className="font-serif-zh mt-2 text-[12.5px] text-sage-deep">{quip.text}</p>}

      <p className="mt-2 text-[9.5px] leading-snug text-mute/80">
        按英雄和地图的机制估的，不是胜率。
        {analysis.inferredHeroes.length > 0 && `${analysis.inferredHeroes.map((k) => localName(k) ?? k).join("、")}的资料还不全，按定位估。`}
        {analysis.mapInferred && "这张图按模式的默认情况估。"}
      </p>
    </motion.div>
  );
}

/** A line when a random draw lands on a map the copy pack has something to say about. */
function MapReveal({ mapKey }: { mapKey: string }) {
  const line = useLine("map_reveal", mapKey, { map_id: mapKey });
  return line ? <span className="ml-1.5 text-sage-deep">{line.text}</span> : null;
}
