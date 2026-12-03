import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "./panel/Panel";
import { isTauri, resizeWindow, startDragging } from "./platform";
import { useWidget } from "./store";
import { Widget } from "./widget/Widget";

const TEAM_WIDTH = 320;
const SOLO_WIDTH = 168;
/** The window is always this wide; the widget is centred in it (see resizeWindow). */
const WINDOW_WIDTH = 320;
/** Room left under the content for the panel's shadow. */
const BOTTOM_PAD = 16;

export default function App() {
  const api = useWidget();
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  /** Hidden until the window has its final size: no flash of the old frame on reload. */
  const [ready, setReady] = useState(!isTauri);

  const compactWidth = api.mode === "solo" ? SOLO_WIDTH : TEAM_WIDTH;

  // The window hugs the content's height. Its width never changes, so it
  // never moves: switching solo ⇄ team or opening the panel happens inside it.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => resizeWindow(Math.ceil(el.offsetWidth), Math.ceil(el.offsetHeight) + BOTTOM_PAD).catch(() => {});
    void fit().finally(() => requestAnimationFrame(() => setReady(true)));
    const ro = new ResizeObserver(() => void fit());
    ro.observe(el);
    // On a cold start the first resize can land before the window is fully up and
    // get lost, leaving the widget cut off: fit again a few times once things settle.
    const retries = [150, 500, 1200, 2500].map((ms) => window.setTimeout(() => void fit(), ms));
    void document.fonts?.ready.then(() => fit());
    return () => {
      ro.disconnect();
      retries.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  return (
    <div className={isTauri ? "" : "web-desktop"}>
      <div ref={root} style={{ width: WINDOW_WIDTH, opacity: ready ? 1 : 0, transition: "opacity 120ms" }} onContextMenu={(e) => e.preventDefault()}
        // Any empty spot on the widget or the panel moves the window; controls keep their clicks.
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest("button, input, select, textarea, a, label, [role=tab], [role=radio], [role=switch]")) return;
          // Clicking the panel's scrollbar should scroll, not drag.
          const t = e.target as HTMLElement;
          if (t.scrollHeight > t.clientHeight && e.nativeEvent.offsetX >= t.clientWidth) return;
          void startDragging();
        }}>
        <div className="mx-auto" style={{ width: compactWidth }}>
          <Widget
            api={api}
            expanded={expanded}
            onToggleExpanded={() => setExpanded(!expanded)}
          />
        </div>
        <AnimatePresence>
          {expanded && <Panel key="panel" api={api} />}
        </AnimatePresence>
      </div>
    </div>
  );
}
