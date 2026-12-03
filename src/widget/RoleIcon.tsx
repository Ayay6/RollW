import { useEffect, useState } from "react";
import roles from "../data/roles.json";
import type { SlotRole } from "../core/types";
import { FlexGlyph, RoleGlyph } from "./Glyphs";

/** Official role icons (Blizzard CDN, via OverFast /roles). Loaded by URL, not bundled. */
const ICONS = new Map<string, string>(
  (roles.items as { key: string; icon?: string }[]).filter((r) => r.icon).map((r) => [r.key, r.icon!]),
);

/** url → loaded ok? Shared so each icon is probed once per session. */
const probe = new Map<string, Promise<boolean>>();
function iconLoads(url: string): Promise<boolean> {
  let p = probe.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    probe.set(url, p);
  }
  return p;
}

/**
 * A role icon tinted with any colour: the official SVG is used as a CSS mask
 * over a coloured box (the CDN sends CORS headers, which masks require).
 * Falls back to our own drawn glyph if the icon can't load (offline).
 */
export function RoleIcon({ role, size = 20, color }: { role: SlotRole; size?: number; color: string }) {
  const url = role === "flex" ? undefined : ICONS.get(role);
  const [ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (!url) return setOk(false);
    let alive = true;
    void iconLoads(url).then((v) => alive && setOk(v));
    return () => {
      alive = false;
    };
  }, [url]);

  if (role === "flex") return <FlexGlyph size={size} color={color} />;
  if (!url || ok === false) return <RoleGlyph role={role} size={size} color={color} />;

  return (
    <span
      aria-hidden
      className="inline-block transition-[background-color] duration-150"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        maskImage: `url("${url}")`,
        WebkitMaskImage: `url("${url}")`,
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "center",
        WebkitMaskPosition: "center",
        opacity: ok === null ? 0 : 1,
      }}
    />
  );
}
