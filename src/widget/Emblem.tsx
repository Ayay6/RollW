import { motion, useAnimate } from "motion/react";
import { useEffect, useRef } from "react";
import { startDragging } from "../platform";

const DRAG_THRESHOLD = 4;

/** Logo image: several full turns, fast start, slow settle (like a spun coin). */
const LOGO_TURNS = 3;
const LOGO_SPIN_S = 1.1;
/** Default ring: its three segments only need a third of a turn to look the same. */
const RING_SPIN_DEG = 240;
const RING_SPIN_S = 0.55;

/**
 * The 48px emblem: click to roll, press-and-drag to move the window.
 * Default: an original mark (three-segment ring + core) whose ring spins.
 * If the user picked their own image (panel → 换标志), that image spins whole.
 */
export function Emblem({ onRoll, spinKey, image, light = false }: { onRoll: () => void; spinKey: number; image?: string | null; light?: boolean }) {
  const disc = light
    ? { fill: "#ffffff", stroke: "rgba(0,0,0,0.1)", shadow: "drop-shadow-[0_2px_5px_rgba(0,0,0,0.18)]" }
    : { fill: "#15171c", stroke: "rgba(255,255,255,0.14)", shadow: "drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" };
  const [ring, animateRing] = useAnimate();
  const rotation = useRef(0);
  const press = useRef<{ x: number; y: number; dragged: boolean } | null>(null);

  useEffect(() => {
    if (spinKey === 0) return;
    rotation.current += image ? 360 * LOGO_TURNS : RING_SPIN_DEG;
    void animateRing(
      ring.current,
      { rotate: rotation.current },
      image
        ? { duration: LOGO_SPIN_S, ease: [0.12, 0.85, 0.22, 1] }
        : { duration: RING_SPIN_S, ease: [0.2, 0.8, 0.2, 1] },
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinKey]);

  return (
    <motion.button
      type="button"
      aria-label="随机英雄"
      className="relative grid size-12 place-items-center rounded-full outline-none"
      animate={{ y: [0, -2.5, 0] }}
      transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.93 }}
      onPointerDown={(e) => {
        if (e.button === 0) press.current = { x: e.clientX, y: e.clientY, dragged: false };
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (!p || p.dragged || e.buttons !== 1) return;
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD) {
          p.dragged = true;
          void startDragging();
        }
      }}
      onClick={() => {
        const dragged = press.current?.dragged;
        press.current = null;
        if (!dragged) onRoll();
      }}
    >
      {/* breathing halo */}
      <motion.span
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{ boxShadow: "0 0 18px 2px rgba(245,165,36,0.35)" }}
        animate={{ opacity: [0.25, 0.6, 0.25] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
      />
      {image ? (
        <>
          <svg width="48" height="48" viewBox="0 0 48 48" className={`relative ${disc.shadow}`}>
            <circle cx="24" cy="24" r="22.5" fill={disc.fill} stroke={disc.stroke} />
          </svg>
          <img
            ref={ring}
            src={image}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-[5px] size-[38px] object-contain"
          />
        </>
      ) : (
        <>
          <svg width="48" height="48" viewBox="0 0 48 48" className="relative drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
            <circle cx="24" cy="24" r="22.5" fill="#15171c" stroke="rgba(255,255,255,0.14)" />
            <circle cx="24" cy="24" r="3.6" fill="#f5a524" />
          </svg>
          {/* the ring is its own layer so it spins around the emblem's centre */}
          <svg ref={ring} width="48" height="48" viewBox="0 0 48 48" className="pointer-events-none absolute inset-0">
            {[0, 120, 240].map((a) => (
              <path
                key={a}
                d="M24 10.5 A13.5 13.5 0 0 1 35.7 17.25"
                transform={`rotate(${a} 24 24)`}
                fill="none"
                stroke="#f1ede4"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
            ))}
          </svg>
        </>
      )}
    </motion.button>
  );
}
