/** The pot (锅), turned upside down: rim at the bottom, worn like a helmet. Drawn after the cooking pot in the design mockup. */
export function Pot({ width = 46, sparks = false }: { width?: number; sparks?: boolean }) {
  return (
    <svg width={width} viewBox="0 0 72 40" aria-hidden className="overflow-visible">
      <defs>
        <linearGradient id="pot-body" x1="0" x2="1">
          <stop offset="0" stopColor="#5a5f66" />
          <stop offset="0.35" stopColor="#a9afb6" />
          <stop offset="0.6" stopColor="#8a9098" />
          <stop offset="1" stopColor="#4d5258" />
        </linearGradient>
        <linearGradient id="pot-rim" x1="0" x2="1">
          <stop offset="0" stopColor="#7d838a" />
          <stop offset="0.4" stopColor="#d4d8dc" />
          <stop offset="1" stopColor="#6d7279" />
        </linearGradient>
      </defs>
      {sparks && (
        <g stroke="#d9822b" strokeWidth="2.6" strokeLinecap="round">
          <line x1="-4" y1="4" x2="1" y2="9" />
          <line x1="-8" y1="14" x2="-1" y2="15" />
          <line x1="6" y1="-4" x2="8" y2="2" />
        </g>
      )}
      <g transform="translate(0 44) scale(1 -1)">
      {/* handles */}
      <g fill="none" stroke="#2b2d31" strokeWidth="6" strokeLinecap="round">
        <path d="M14 17 H6 a4 4 0 0 0 0 8 H14" />
        <path d="M58 17 H66 a4 4 0 0 1 0 8 H58" />
      </g>
      <g fill="none" stroke="#7a8087" strokeWidth="2.6" strokeLinecap="round">
        <path d="M14 17 H6 a4 4 0 0 0 0 8 H14" />
        <path d="M58 17 H66 a4 4 0 0 1 0 8 H58" />
      </g>
      {/* body */}
      <path d="M12 12 H60 V34 a4 4 0 0 1 -4 4 H16 a4 4 0 0 1 -4 -4 Z" fill="url(#pot-body)" stroke="#2b2d31" strokeWidth="2.2" />
      <rect x="20" y="16" width="5" height="16" rx="2.5" fill="#fff" opacity="0.35" />
      <rect x="29" y="16" width="2.2" height="12" rx="1.1" fill="#fff" opacity="0.2" />
      {/* rim */}
      <rect x="8" y="6" width="56" height="9" rx="4.5" fill="url(#pot-rim)" stroke="#2b2d31" strokeWidth="2.2" />
      </g>
    </svg>
  );
}
