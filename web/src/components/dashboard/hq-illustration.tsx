/** Small isometric headquarters illustration for the company card (pure SVG, no raster asset). */
export function HQIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 92" className={className} aria-hidden>
      <defs>
        <linearGradient id="hq-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b2342" />
          <stop offset="1" stopColor="#1b1530" />
        </linearGradient>
        <linearGradient id="hq-l" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4c3a86" />
          <stop offset="1" stopColor="#3a2c6a" />
        </linearGradient>
        <linearGradient id="hq-r" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2a2050" />
          <stop offset="1" stopColor="#221a42" />
        </linearGradient>
      </defs>
      <rect width="200" height="92" fill="url(#hq-sky)" />
      <ellipse cx="100" cy="84" rx="80" ry="9" fill="#8b5cf6" opacity="0.12" />
      {/* tower */}
      <polygon points="100,14 128,28 128,78 100,90" fill="url(#hq-r)" />
      <polygon points="100,14 72,28 72,78 100,90" fill="url(#hq-l)" />
      <polygon points="100,14 128,28 100,42 72,28" fill="#6d55c4" opacity="0.55" />
      {/* windows */}
      {[0, 1, 2, 3, 4].map((r) =>
        [0, 1, 2].map((c) => (
          <g key={`${r}-${c}`}>
            <polygon points={`${76 + c * 8},${36 + r * 9 + c * 4} ${81 + c * 8},${38.5 + r * 9 + c * 4} ${81 + c * 8},${43.5 + r * 9 + c * 4} ${76 + c * 8},${41 + r * 9 + c * 4}`} fill={(r + c) % 3 === 0 ? "#c4b5fd" : "#8b7bd8"} opacity={(r + c) % 3 === 0 ? 0.9 : 0.35} />
            <polygon points={`${104 + c * 8},${44 + r * 9 - c * 4} ${109 + c * 8},${41.5 + r * 9 - c * 4} ${109 + c * 8},${46.5 + r * 9 - c * 4} ${104 + c * 8},${49 + r * 9 - c * 4}`} fill={(r * c) % 4 === 1 ? "#a78bfa" : "#5b4a9e"} opacity={(r * c) % 4 === 1 ? 0.8 : 0.35} />
          </g>
        )),
      )}
      {/* side wings */}
      <polygon points="58,58 72,65 72,82 58,75" fill="#3a2c6a" />
      <polygon points="142,58 128,65 128,82 142,75" fill="#221a42" />
      {/* beacon */}
      <circle cx="100" cy="12" r="2" fill="#c4b5fd" />
      <circle cx="100" cy="12" r="6" fill="#a78bfa" opacity="0.18" />
    </svg>
  );
}
