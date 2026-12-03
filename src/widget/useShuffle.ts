import { useEffect, useRef, useState } from "react";
import type { Hero } from "../core/types";

const TICK_MS = 55;

/**
 * Each time `rollId` changes (not on mount), flick through random portraits
 * from `pool` for `durationMs`, then return null so the real hero shows.
 */
export function useShuffle(rollId: number, pool: Hero[], durationMs: number): Hero | null {
  const [shuffleHero, setShuffleHero] = useState<Hero | null>(null);
  const firstRender = useRef(true);
  const poolRef = useRef(pool);
  poolRef.current = pool;

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const p = poolRef.current;
    if (p.length === 0) return;
    const tick = () => setShuffleHero(p[Math.floor(Math.random() * p.length)]);
    tick();
    const interval = window.setInterval(tick, TICK_MS);
    const stop = window.setTimeout(() => {
      window.clearInterval(interval);
      setShuffleHero(null);
    }, durationMs);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(stop);
    };
  }, [rollId, durationMs]);

  return shuffleHero;
}
