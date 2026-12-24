const CENTER = { x: 60, y: 58 };

/** Nine circles, as far from the center as `distance`. */
const Nine = ({ distance, r }: { distance: number; r: number }) =>
  Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * 2 * Math.PI - Math.PI / 2;
    return (
      <circle
        key={i}
        cx={(CENTER.x + distance * Math.cos(angle)).toFixed(1)}
        cy={(CENTER.y + distance * Math.sin(angle)).toFixed(1)}
        r={r}
      />
    );
  });

/** The lights in the mirror, which get smaller and darker the further away they seem. */
const REFLECTIONS = [
  { distance: 23.5, r: 2.1, opacity: 1 },
  { distance: 19.5, r: 1.6, opacity: 0.65 },
  { distance: 16.3, r: 1.2, opacity: 0.4 },
  { distance: 13.8, r: 0.9, opacity: 0.25 },
];

const HANDLE =
  'M46 102c3 8 4 14 4.3 24L52 208a5 5 0 0 0 5 5h6a5 5 0 0 0 5-5l1.7-82c.3-10 1.3-16 4.3-24z';

const litClassName = 'opacity-0 transition-opacity duration-300 dark:opacity-100';

/**
 * Our own lightstick: a flower with nine petals around an infinity mirror. Glows in the dark theme.
 */
const Lightstick = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 120 220" className={`overflow-visible ${className}`} aria-hidden>
    <defs>
      <radialGradient id="stick-glow">
        <stop offset="0.5" stopColor="#ff5fa2" stopOpacity="0.6" />
        <stop offset="1" stopColor="#ff5fa2" stopOpacity="0" />
      </radialGradient>
      {/* Goes across the whole flower instead of each petal */}
      <linearGradient id="stick-lit" gradientUnits="userSpaceOnUse" x1="25" y1="95" x2="95" y2="20">
        <stop offset="0.1" stopColor="#fcc89b" />
        <stop offset="0.8" stopColor="#ff5fa2" />
      </linearGradient>
      <linearGradient id="stick-body">
        <stop offset="0.35" stopColor="#ffffff" />
        <stop offset="1" stopColor="#dcd3d8" />
      </linearGradient>
      {/* The petals light up the top of the body, the rest of it is in the dark */}
      <linearGradient id="stick-body-lit" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.05" stopColor="#ff7fae" stopOpacity="0.7" />
        <stop offset="0.4" stopColor="#3a3337" stopOpacity="0.5" />
        <stop offset="1" stopColor="#1d1d1f" stopOpacity="0.6" />
      </linearGradient>
    </defs>

    <circle className={litClassName} cx={CENTER.x} cy={CENTER.y} r="74" fill="url(#stick-glow)" />

    <path d={HANDLE} fill="url(#stick-body)" className="stroke-edge/60 dark:stroke-none" />
    <path className={litClassName} d={HANDLE} fill="url(#stick-body-lit)" />
    <rect x="41" y="97" width="38" height="16" rx="6" className="fill-once" />
    <rect x="56" y="124" width="8" height="14" rx="4" className="fill-once" />

    {/* The outline is whatever sticks out from behind the petals */}
    <g className="fill-once">
      <Nine distance={33} r={15.5} />
    </g>
    <g className="fill-tint">
      <Nine distance={33} r={12.5} />
    </g>
    <g className={litClassName} fill="url(#stick-lit)">
      <Nine distance={33} r={15.5} />
    </g>

    <circle cx={CENTER.x} cy={CENTER.y} r="30.5" fill="#fffaf5" />
    <circle cx={CENTER.x} cy={CENTER.y} r="27" fill="#1c1418" />
    {REFLECTIONS.map(({ distance, r, opacity }) => (
      <g key={distance} opacity={opacity}>
        <g fill="#6d5a63">
          <Nine distance={distance} r={r} />
        </g>
        <g className={litClassName} fill="#ffd9e9">
          <Nine distance={distance} r={r} />
        </g>
      </g>
    ))}
    <text
      x={CENTER.x}
      y={CENTER.y}
      dy="0.35em"
      textAnchor="middle"
      className="fill-white font-display text-[30px]"
    >
      9
    </text>
  </svg>
);

export default Lightstick;
