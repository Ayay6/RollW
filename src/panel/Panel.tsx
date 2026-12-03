import { motion } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Mode } from "../core/types";
import { EMBLEM_MAX_BYTES, type WidgetApi } from "../store";
import { closeApp } from "../platform";
import { pickLine } from "../dialogue";
import { Report } from "./Report";
import { SoloNote } from "./SoloNote";

const OFFICIAL_HEROES_URL = "https://overwatch.blizzard.com/en-us/heroes/";

const MODES: { label: string; mode: Mode | null }[] = [
  { label: "Solo", mode: "solo" },
  { label: "五排", mode: "team" },
  { label: "六排", mode: "six" },
];

const SOURCE_ZH = { live: "实时数据", cache: "缓存数据", snapshot: "内置快照" } as const;

function sourceLabel(api: WidgetApi): string {
  const { source, fetchedAt, heroes } = api.roster;
  const time = fetchedAt
    ? new Date(fetchedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "时间未知";
  return `${SOURCE_ZH[source]} · ${heroes.length} 英雄 · ${api.maps.data.length} 地图 · ${time}`;
}

/** Tooltip: where the data came from, and the last refresh problem if any. */
function sourceDetail(api: WidgetApi): string {
  const lines = ["英雄与地图列表来自官方网站（经 OverFast API）。"];
  if (api.roster.source === "snapshot") lines.push("现在用的是随应用打包的快照，可能缺少最新英雄。");
  if (api.roster.error) lines.push(`上次更新失败：${api.roster.error}`);
  return lines.join("\n");
}

/** Pick a local image for the emblem. Stays on this computer (localStorage). */
/** Hidden for now: everyone gets the OW logo. Kept for when custom emblems come back. */
export function EmblemPicker({ api }: { api: WidgetApi }) {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setNote("不是图片");
    if (f.size > EMBLEM_MAX_BYTES) return setNote("图片太大了，512KB 以内");
    const reader = new FileReader();
    reader.onload = () => setNote(api.setEmblemImage(String(reader.result)) ? null : "存不下，换张小点的");
    reader.readAsDataURL(f);
  };

  const choice = (label: string, active: boolean, onClick: () => void) => (
    <button type="button" onClick={onClick} className={active ? "font-medium text-sage-deep" : "hover:text-ink"}>
      {label}
    </button>
  );

  return (
    <div className="flex items-center gap-2.5">
      <span>标志{note && <span className="ml-1.5 text-[#b5574b]">{note}</span>}</span>
      <span className="flex gap-2">
        {choice("Logo", !api.emblemImage && api.emblemStyle === "logo", () => {
          api.setEmblemImage(null);
          api.setEmblemStyle("logo");
        })}
        {choice("圆环", !api.emblemImage && api.emblemStyle === "ring", () => {
          api.setEmblemImage(null);
          api.setEmblemStyle("ring");
        })}
        {choice("自定义…", !!api.emblemImage, () => input.current?.click())}
      </span>
      <input
        ref={input}
        type="file"
        accept="image/png,image/svg+xml,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/**
 * How tall the panel may get before it would run off the bottom of the screen,
 * measured from where the window actually is (it can be dragged anywhere).
 */
function useSpaceBelow(ref: React.RefObject<HTMLElement | null>) {
  const [value, setValue] = useState(() => Math.max(320, window.screen.availHeight - 240));
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const scr = window.screen as Screen & { availTop?: number };
      const screenBottom = (scr.availTop ?? 0) + scr.availHeight;
      const top = window.screenY + el.getBoundingClientRect().top;
      setValue(Math.max(320, Math.floor(screenBottom - top - 24)));
    };
    measure();
    // The window may be dragged while the panel is open.
    const id = window.setInterval(measure, 1000);
    return () => window.clearInterval(id);
  }, [ref]);
  return { ref, value };
}

export function Panel({ api }: { api: WidgetApi }) {
  const byKey = useMemo(() => new Map(api.roster.heroes.map((h) => [h.key, h])), [api.roster.heroes]);
  const solo = api.mode === "solo";
  const soloHero = api.solo.heroKey ? byKey.get(api.solo.heroKey) : undefined;
  const [bye, setBye] = useState<string | null>(null);
  const maxHeight = useSpaceBelow(useRef<HTMLElement>(null));
  return (
    <motion.section
      ref={maxHeight.ref}
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`paper thin-scroll ${api.plate === "dark" ? "theme-dark" : ""} mx-3 mt-3 overflow-y-auto rounded-2xl px-5 pb-3.5 pt-3.5 text-ink shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)]`}
      // Never taller than the screen below the widget: scroll inside instead of growing off-screen.
      style={{ maxHeight: maxHeight.value }}
    >
      {/* one compact row: name on the left, who's playing on the right */}
      <header className="flex items-center justify-between gap-2 border-b border-rule pb-2">
        <h1 className="text-[16px] font-semibold tracking-wide">RollW</h1>

      <div role="tablist" className="flex items-center gap-0.5 text-[11.5px]">
        {MODES.map((m, i) => (
          <span key={m.label} className="flex items-center gap-1">
            {i > 0 && <span className="text-rule">·</span>}
            <button
              type="button"
              role="tab"
              aria-selected={m.mode === api.mode}
              disabled={!m.mode}
              title={m.mode ? undefined : "第二阶段开放"}
              onClick={() => m.mode && api.setMode(m.mode)}
              className={`rounded-md px-1.5 py-0.5 transition-colors disabled:opacity-35 ${
                m.mode === api.mode ? "bg-sage/20 font-medium text-sage-deep" : "text-mute enabled:hover:text-ink"
              }`}
            >
              {m.label}
            </button>
          </span>
        ))}
      </div>
      </header>

      {solo ? <SoloNote hero={soloHero} roles={api.solo.roles} rollId={api.soloRollId} /> : <Report api={api} />}

      <footer className="mt-3 space-y-1.5 border-t border-rule pt-2.5 text-[11px] text-mute">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            置顶
            <button
              type="button"
              role="switch"
              aria-checked={api.alwaysOnTop}
              aria-label="窗口置顶"
              onClick={() => api.setAlwaysOnTopPref(!api.alwaysOnTop)}
              className={`relative h-[16px] w-[28px] rounded-full transition-colors ${api.alwaysOnTop ? "bg-sage" : "bg-ink/20"}`}
            >
              <span className={`absolute top-[2px] size-3 rounded-full bg-paper shadow transition-all ${api.alwaysOnTop ? "left-[14px]" : "left-[2px]"}`} />
            </button>
          </span>
          <span className="flex items-center gap-2">
            深色
            <button
              type="button"
              role="switch"
              aria-checked={api.plate === "dark"}
              aria-label="深色"
              onClick={() => api.setPlate(api.plate === "dark" ? "light" : "dark")}
              className={`relative h-[16px] w-[28px] rounded-full transition-colors ${api.plate === "dark" ? "bg-sage" : "bg-ink/20"}`}
            >
              <span className={`absolute top-[2px] size-3 rounded-full bg-paper shadow transition-all ${api.plate === "dark" ? "left-[14px]" : "left-[2px]"}`} />
            </button>
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <a href={OFFICIAL_HEROES_URL} target="_blank" rel="noreferrer" className="truncate hover:text-ink" title={sourceDetail(api)}>
            {sourceLabel(api)}
          </a>
          <span className="flex shrink-0 gap-2.5">
            {!bye && <button type="button" onClick={() => void api.refresh(true)} disabled={api.refreshing} className="hover:text-ink disabled:opacity-40">
              {api.refreshing ? "更新中…" : "刷新"}
            </button>}
            {bye ? (
              <span className="font-serif-zh text-sage-deep">{bye}</span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  // Leaving is always friendly: say goodbye, then close.
                  setBye(pickLine("exit")?.text ?? "下次见。");
                  window.setTimeout(() => void closeApp(), 900);
                }}
                className="hover:text-ink"
              >
                收工
              </button>
            )}
          </span>
        </div>
      </footer>
    </motion.section>
  );
}
