import type { Role } from "../core/types";

/** Original, minimal role glyphs (not game assets). */
export function RoleGlyph({ role, size = 20, color }: { role: Role; size?: number; color: string }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (role === "tank")
    return (
      <svg {...common}>
        <path d="M12 3.5 5 6v5.2c0 4.3 2.9 7.6 7 9.3 4.1-1.7 7-5 7-9.3V6l-7-2.5Z" />
      </svg>
    );
  if (role === "damage")
    return (
      <svg {...common}>
        <path d="M7 20V9.5L9 5l2 4.5V20M13 20V9.5L15 5l2 4.5V20" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M12 5v14M5 12h14" strokeWidth={3} />
    </svg>
  );
}

/** 任意 (flex): a six-armed star, any role. */
export function FlexGlyph({ size = 20, color }: { size?: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round">
      <path d="M12 4v16M5.1 8l13.8 8M5.1 16l13.8-8" />
    </svg>
  );
}

export function LockGlyph({ size = 8 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" fill="currentColor">
      <rect x="1.5" y="4.4" width="7" height="5" rx="1" />
      <path d="M3 4.6V3.4a2 2 0 0 1 4 0v1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function ChevronGlyph({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 4 5 6.5 7.5 4" />
    </svg>
  );
}

/** One person: "just me". */
export function SoloGlyph({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="currentColor">
      <circle cx="6" cy="3.6" r="2.1" />
      <path d="M2.2 10.6c0-2.2 1.7-3.7 3.8-3.7s3.8 1.5 3.8 3.7Z" />
    </svg>
  );
}

/** A group: "five-stack". */
export function TeamGlyph({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="currentColor">
      <circle cx="6" cy="3.3" r="1.7" />
      <circle cx="2.4" cy="4.6" r="1.35" opacity="0.75" />
      <circle cx="9.6" cy="4.6" r="1.35" opacity="0.75" />
      <path d="M3.4 10.4c0-1.8 1.2-3 2.6-3s2.6 1.2 2.6 3Z" />
      <path d="M0.4 10.4c0-1.4.9-2.4 2-2.4.6 0 1 .2 1.4.5-.5.5-.8 1.2-.9 1.9Z" opacity="0.75" />
      <path d="M11.6 10.4c0-1.4-.9-2.4-2-2.4-.6 0-1 .2-1.4.5.5.5.8 1.2.9 1.9Z" opacity="0.75" />
    </svg>
  );
}
