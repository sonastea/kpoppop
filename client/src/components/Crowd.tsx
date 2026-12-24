const WIDTH = 1600;
const ROWS = [
  { y: 105, scale: 0.6, gap: 72 },
  { y: 140, scale: 0.8, gap: 100 },
  { y: 185, scale: 1.1, gap: 145 },
];

/** Always the same for a number, so that the crowd doesn't move between renders. */
const scatter = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x) - 0.5;
};

const STICKS = ROWS.flatMap(({ y, scale, gap }, row) =>
  Array.from({ length: Math.ceil(WIDTH / gap) }, (_, i) => {
    const seed = row * 100 + i + 1;
    return {
      x: Math.round((i + 0.5 + scatter(seed) * 0.7) * gap),
      y: Math.round(y + scatter(seed + 0.3) * 34),
      tilt: Math.round(scatter(seed + 0.6) * 44),
      scale,
      color: seed % 4 === 0 ? 'ponce' : 'once',
    };
  })
);

/**
 * An audience at the bottom of the screen, behind the page. Their lightsticks turn on from left to
 * right in the dark theme.
 */
const Crowd = ({ className = '' }: { className?: string }) => (
  <svg
    viewBox={`0 0 ${WIDTH} 220`}
    preserveAspectRatio="xMidYMax slice"
    className={`pointer-events-none fixed inset-x-0 bottom-(--bottom-nav) h-[clamp(9rem,24vh,14rem)]
      w-full ${className}`}
    aria-hidden
  >
    <defs>
      {[
        ['once', '#ff5fa2'],
        ['ponce', '#fcc89b'],
      ].map(([name, color]) => (
        <radialGradient key={name} id={`crowd-${name}`}>
          <stop offset="0.1" stopColor={color} stopOpacity="0.4" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
      ))}
    </defs>
    {STICKS.map(({ x, y, tilt, scale, color }) => (
      <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
        <path d="M-3 0h6v260h-6z" className="fill-line" />
        <circle r="11" className="fill-line" />
        <g
          className="opacity-0 transition-opacity duration-300 dark:opacity-70"
          style={{ transitionDelay: `${Math.round((x / WIDTH) * 500)}ms` }}
        >
          <circle r="38" fill={`url(#crowd-${color})`} />
          <circle r="10" className={color === 'once' ? 'fill-once-300' : 'fill-ponce-300'} />
        </g>
      </g>
    ))}
  </svg>
);

export default Crowd;
