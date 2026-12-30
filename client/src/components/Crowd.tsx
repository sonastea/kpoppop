import useCheer from 'hooks/useCheer';
import { CSSProperties, ReactNode, useEffect, useRef } from 'react';
import { reducesMotion } from 'utils/motion';
import { LightstickBody, LightstickDefs, LightstickLight, Nine } from './Lightstick';

const WIDTH = 1600;
/** Ends below their shoulders, so that it's mostly their lights. */
const HEIGHT = 380;

/** Between 0 and 1. Always the same for a number, so that nobody moves between renders. */
const random = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** The seats far away go up at the sides and have aisles between them, like in an arena. */
const TIERS = Array.from({ length: 9 }, (_, tier) => {
  const near = tier / 8;
  const gap = 8 + near * 13;
  const seats = Array.from({ length: Math.ceil(WIDTH / gap) }, (_, i) => {
    const seed = tier * 211 + i + 1;
    const x = (i + 0.5 + (random(seed) - 0.5) * 0.9) * gap;
    const fromCenter = (x - WIDTH / 2) / WIDTH;
    const y = 82 + tier * 20 - fromCenter ** 2 * 190 + (random(seed + 0.3) - 0.5) * 13;
    // The aisles get further apart the closer they are
    const section = (fromCenter / (0.62 + near * 0.38)) * 9 + 20.5;
    const isAisle = Math.abs((section % 1) - 0.5) > 0.44;
    // Some sections have more lights than others
    const share = 0.14 + random(Math.floor(section) + Math.floor(tier / 3) * 31) * 0.4;
    return { x, y, color: isAisle ? 0 : (random(seed + 0.6) - share) / (1 - share) };
  }).filter(({ color }) => color > 0);
  // A line without a length is a dot with round ends, so that each tier is only a few elements
  const dots = (from: number, to: number) =>
    seats
      .filter(({ color }) => color > from && color <= to)
      .map(({ x, y }) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`)
      .join('');
  return { once: dots(0, 0.74), ponce: dots(0.74, 1), size: 1.6 + near * 3, near };
});

type Point = { x: number; y: number };
/** `tilt` is how far their lightstick leans outwards, and `hand` is where they hold it. */
type Fan = Point & { scale: number; seed: number; tilt: number; hand: Point };

const row = (count: number, y: number, scale: number, offset: number): Fan[] =>
  Array.from({ length: count }, (_, i) => {
    const seed = offset + i;
    // Some stretch as far as they can, others keep their elbow next to them
    const reach = random(seed + 0.9);
    return {
      x: Math.round(((i + 0.5 + (random(seed) - 0.5) * 0.25) / count) * WIDTH),
      y: Math.round(y + random(seed + 0.3) * 44 * scale),
      scale: scale * (0.86 + random(seed + 0.5) * 0.24),
      seed,
      tilt: (random(seed + 0.8) - 0.45) * 30,
      hand: { x: 60 - reach * 10, y: -34 - reach * 52 },
    };
  });

// The last ones are picked so that no two lights are in the same place
const MIDDLE = row(19, 296, 0.5, 434);
const FRONT = row(10, 352, 0.92, 721);
/** Which one of them has a banner instead of a lightstick. */
const WITH_BANNER = 7;

/** Those who hold it in their left hand, because there is more space for the light on that side. */
const LEFT_HANDED = new Set<Fan>();
const lights = [-90, -45, 0, 45, 90].map((x) => FRONT[WITH_BANNER].x + x);
for (const fan of [...FRONT.filter((_, i) => i !== WITH_BANNER), ...MIDDLE]) {
  const { x, scale, hand, tilt } = fan;
  const [left, right] = [-1, 1].map((side) => {
    const light = x + side * scale * (hand.x + Math.sin((tilt * Math.PI) / 180) * 60);
    return { light, space: Math.min(...lights.map((other) => Math.abs(other - light))) };
  });
  if (left.space > right.space) LEFT_HANDED.add(fan);
  lights.push(Math.max(left.space, right.space) === left.space ? left.light : right.light);
}

/** Seen from behind, so it's all about the hair. */
const HAIR = [
  // Long
  'M0-33C-19-33-27-19-27-2C-27 18-31 38-36 60C-29 69-21 65-14 71C-6 67 4 73 12 68C20 72 30 67 36 60' +
    'C31 38 27 18 27-2C27-19 19-33 0-33Z',
  // A ponytail that swings to the side
  'M-2-32C2-45 20-46 27-32C38-12 31 14 43 38C28 35 20 20 21 9C17 22 9 29 0 30C-16 27-24 12-24-3' +
    'C-24-18-16-31-2-32Z',
  // Short
  'M2-34C-10-37-25-29-26-12C-27 0-24 8-21 14C-19 24-15 30-12 35H12C15 30 19 24 21 14C24 8 27 0 26-12' +
    'C25-26 14-35 2-34Z',
  // A bun on top
  'M0-33C-20-33-27-18-27-2C-27 14-20 28-12 35H12C20 28 27 14 27-2C27-18 20-33 0-33Z' +
    'M-14-41A14 12 0 0 0 14-41A14 12 0 0 0-14-41Z',
  // A bob
  'M0-33C-20-33-28-18-29 0C-30 14-34 23-32 32C-21 38-10 35 0 38C10 35 21 38 32 32C34 23 30 14 29 0' +
    'C28-18 20-33 0-33Z',
];

/** From the shoulder to the wrist, thinner towards the hand. `bend` is how far the elbow sticks out. */
const armPath = ({ x, y }: Point, bend: number) =>
  `M34 58C48 50 ${50 + bend} 34 ${48 + bend} 8C${46 + bend} -12 ${x - 9} ${y + 34} ${x - 7} ${y}` +
  `L${x + 8} ${y}C${x + 12} ${y + 34} ${72 + bend} -14 ${74 + bend} 12` +
  `C${76 + bend} 44 78 70 72 96L34 96Z`;

/** Four fingers around something. */
const Grip = () => (
  <>
    <path
      d="M-7-15H7A3.7 3.7 0 0 1 9-8A3.7 3.7 0 0 1 10-1A3.7 3.7 0 0 1 9 6A3.6 3.6 0 0 1 6 13H-4
        C-11 14-13 6-12-2C-12-9-12-15-7-15Z"
    />
    <path
      d="M9-8H-1M10-1H-2M9 6H-1"
      fill="none"
      strokeWidth="1.2"
      strokeLinecap="round"
      className="stroke-page/60 dark:stroke-on-primary/50"
    />
  </>
);

const litClassName = 'opacity-0 transition-opacity duration-300 dark:opacity-100';

type BodyProps = { seed: number; hair?: number; style?: CSSProperties; isLit?: boolean };

const Body = ({ seed, hair, style, isLit = true }: BodyProps) => {
  // Never the same as who is next to them
  const head = HAIR[hair ?? (seed * 2) % HAIR.length];
  const shoulders =
    'M-88 320L-80 124C-79 84-60 66-34 57C-17 51-13 44-13 26H13C13 44 17 51 34 57C60 66 79 84 80 124' +
    'L88 320Z';
  // Their own light is on the side where they hold it
  const light = (d: string) =>
    isLit && <path d={d} fill="url(#crowd-side)" className={litClassName} style={style} />;

  return (
    <>
      <path d={shoulders} />
      {light(shoulders)}
      <g transform={`rotate(${((random(seed + 0.4) - 0.5) * 14).toFixed(1)} 0 30)`}>
        <path d={head} />
        {light(head)}
      </g>
    </>
  );
};

const Person = ({ fan, stick }: { fan: Fan; stick: 'near' | 'far' }) => {
  const { x, y, scale, seed, tilt, hand } = fan;
  const isLeftHanded = LEFT_HANDED.has(fan);
  const size = 0.5 + random(seed + 0.1) * 0.08;
  const arm = armPath(hand, (hand.x - 50) * 1.6);
  // The lights go on from left to right
  const style = { transitionDelay: `${Math.round((x / WIDTH) * 500)}ms` };

  return (
    <g transform={`translate(${x} ${y}) scale(${isLeftHanded ? -scale : scale} ${scale})`}>
      <path d={arm} />
      <path d={arm} fill="url(#crowd-arm)" className={litClassName} style={style} />
      <Body seed={seed} style={style} />
      {/* Turned back for the left hand, its 9 would be in a mirror otherwise */}
      <g
        transform={`translate(${hand.x} ${hand.y}) rotate(${tilt.toFixed(1)})
          scale(${isLeftHanded ? -size : size} ${size})`}
      >
        {/* The art is as tall as the lightstick, and is held above its end */}
        <g transform="translate(-60 -164)">
          <use href={`#crowd-${stick}`} />
          <use href={`#crowd-${stick}-lit`} className={litClassName} style={style} />
        </g>
      </g>
      <g transform={`translate(${hand.x} ${hand.y}) rotate(${tilt.toFixed(1)})`}>
        <Grip />
        <g className={litClassName} style={style} fill="url(#crowd-hand)">
          <Grip />
        </g>
      </g>
    </g>
  );
};

type BannerProps = { fan: Fan; text?: string };

/** For a wide banner, with the elbow further out than `armPath` can put it. */
const WIDE_ARM =
  'M34 58C52 52 68 38 80 14C90 -6 106 -30 114 -58L130 -58C127 -26 117 6 104 30C94 50 84 74 72 96L34 96Z';

/** Fans bring these for their favorites. */
const PersonWithBanner = ({ fan: { x, y, scale, seed }, text = 'kpoppop' }: BannerProps) => {
  // Longer texts need a wider banner, with their hands further apart
  const wider = text.length > 9 ? 42 : 0;
  const arm = wider ? WIDE_ARM : armPath({ x: 80, y: -58 }, 10);
  const sides = [1, -1];

  return (
    // Further away from the light on the left when it's wide
    <g transform={`translate(${wider ? x + 16 : x} ${y}) scale(${scale})`}>
      <Body seed={seed} hair={0} isLit={false} />
      {sides.map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path d={arm} />
          <path d={arm} fill="url(#crowd-arm)" className={litClassName} />
        </g>
      ))}
      <path
        d={`M${-98 - wider}-104Q0-94 ${98 + wider}-106L${96 + wider}-58Q0-46 ${-96 - wider}-57Z`}
        // Lighter behind small text, to keep it readable
        className={wider ? 'fill-once-400' : 'fill-once'}
      />
      <text
        y="-66"
        textAnchor="middle"
        fontSize={wider ? 19 : 29}
        className="fill-on-primary font-display tracking-normal"
      >
        {text}
      </text>
      {sides.map((side) => (
        <g key={side} transform={`translate(${side * (85 + wider)} -62) scale(${-side} 1)`}>
          <Grip />
          <g className={litClassName} fill="url(#crowd-hand)">
            <Grip />
          </g>
        </g>
      ))}
    </g>
  );
};

/** One of the layers. They move on their own, without having to paint any of them again. */
const Layer = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <svg
    viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    preserveAspectRatio="xMidYMax slice"
    className={`absolute inset-0 h-full w-full overflow-visible ${className}`}
  >
    {children}
  </svg>
);

/**
 * The middle of the crowd is in the middle of this, so it moves left when this starts further left.
 * The right end of a wide banner is 1.5 times the height of the crowd away from the middle, and
 * this leaves 1.5rem next to it.
 */
const BANNER_IN_VIEW = 'left-[min(0px,100%-var(--crowd-height)*3-3rem)]';

type CrowdProps = {
  className?: string;
  /** What is on the banner that one of them holds up, which stays on the screen when it's set. */
  banner?: string;
};

/**
 * The audience behind the page, seen from the back row: an arena full of small lights, and people
 * who hold up their lightstick. The lights are on in the dark theme.
 */
const Crowd = ({ className = '', banner }: CrowdProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const cheers = useCheer((state) => state.cheers);
  const seen = useRef(cheers);

  useEffect(() => {
    if (cheers === seen.current) return;
    seen.current = cheers;
    if (reducesMotion()) return;
    // The posts cover all of it on phones
    if (!banner && !window.matchMedia('(min-width: 48rem)').matches) return;
    // From the front to the back, and only up: there is nothing below their shoulders
    [...ref.current!.querySelectorAll('[data-row]')]
      .reverse()
      .forEach((row, i) =>
        row.animate(
          [
            { transform: 'none' },
            { transform: `translateY(${i ? -9 : -18}px)`, offset: 0.2 },
            { transform: 'none', offset: 0.45 },
            { transform: `translateY(${i ? -6 : -11}px)`, offset: 0.65 },
            { transform: 'none' },
          ],
          { duration: 900, delay: i * 90, easing: 'ease-in-out' }
        )
      );
  }, [cheers]);

  return (
    <div
      ref={ref}
      aria-hidden
      className={`crowd pointer-events-none fixed right-0 bottom-(--bottom-nav) left-(--crowd-left)
        h-(--crowd-height) overflow-hidden ${className}`}
    >
      <div className={`absolute inset-y-0 right-0 ${banner ? BANNER_IN_VIEW : 'left-0'}`}>
        {/* Fainter than the people, whose lights need to stay clear */}
        <Layer className="opacity-73 dark:opacity-68">
          <defs>
            <linearGradient id="crowd-haze" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.15" stopColor="#ff5fa2" stopOpacity="0" />
              <stop offset="0.75" stopColor="#ff5fa2" stopOpacity="0.2" />
              <stop offset="1" stopColor="#ff5fa2" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          {/* What all of those lights do to the air */}
          <rect
            width={WIDTH}
            height={HEIGHT}
            fill="url(#crowd-haze)"
            className="opacity-0 transition-opacity duration-500 dark:opacity-100"
          />
          {TIERS.map(({ once, ponce, size, near }) => (
            <g
              key={near}
              fill="none"
              strokeLinecap="round"
              className="opacity-70 dark:opacity-(--near)"
              style={{ '--near': 0.4 + near * 0.5 } as CSSProperties}
            >
              <g className="opacity-0 blur-[3px] transition-opacity duration-300 dark:opacity-60">
                <path d={once} strokeWidth={size * 2.4} className="stroke-once" />
                <path d={ponce} strokeWidth={size * 2.4} className="stroke-ponce" />
              </g>
              <path d={once} strokeWidth={size} className="stroke-line dark:stroke-once-300" />
              <path d={ponce} strokeWidth={size} className="stroke-line dark:stroke-ponce-300" />
            </g>
          ))}
        </Layer>
        <Layer className="fill-(--fan) [--fan:var(--crowd-far)]">
          <defs>
            <radialGradient id="crowd-glow">
              <stop offset="0.25" stopColor="#ff5fa2" stopOpacity="0.38" />
              <stop offset="1" stopColor="#ff5fa2" stopOpacity="0" />
            </radialGradient>
            {/* Too small to see what is inside of the flower */}
            <g id="crowd-far">
              <path d="M54 96h12v112h-12z" className="fill-card dark:fill-raised" />
              <g className="fill-once-300 dark:fill-raised">
                <Nine distance={33} r={15.5} />
              </g>
              <circle cx="60" cy="58" r="30" className="fill-card dark:fill-raised" />
            </g>
            <g id="crowd-far-lit">
              <circle cx="60" cy="58" r="96" fill="url(#crowd-glow)" />
              <g className="fill-once">
                <Nine distance={33} r={15.5} />
              </g>
              <circle cx="60" cy="58" r="31" className="fill-once-200" />
            </g>
          </defs>
          <g data-row>
            {MIDDLE.map((fan) => (
              <Person key={fan.seed} fan={fan} stick="far" />
            ))}
          </g>
        </Layer>
        <Layer className="fill-(--fan) [--fan:var(--crowd-near)]">
          <defs>
            <LightstickDefs id="crowd" />
            <linearGradient id="crowd-side" x1="1" x2="0">
              <stop offset="0" stopColor="#ff5fa2" stopOpacity="0.4" />
              <stop offset="0.18" stopColor="#ff5fa2" stopOpacity="0.14" />
              <stop offset="0.45" stopColor="#ff5fa2" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="crowd-arm" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ff8fa6" stopOpacity="0.75" />
              <stop offset="0.6" stopColor="#ff5fa2" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="crowd-hand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fcc89b" stopOpacity="0.9" />
              <stop offset="1" stopColor="#ff5fa2" stopOpacity="0.5" />
            </linearGradient>
            <g id="crowd-near">
              <LightstickBody id="crowd" />
            </g>
            <g id="crowd-near-lit">
              <LightstickLight id="crowd" />
            </g>
          </defs>
          <g data-row>
            {FRONT.map((fan, i) =>
              i === WITH_BANNER ? (
                <PersonWithBanner key={fan.seed} fan={fan} text={banner} />
              ) : (
                <Person key={fan.seed} fan={fan} stick="near" />
              )
            )}
          </g>
        </Layer>
      </div>
    </div>
  );
};

export default Crowd;
