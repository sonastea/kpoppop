/** The background, the petals and the middle of the flowers. Only the colors of the site. */
const COLORS = [
  ['#ff5fa2', '#ffb1d1', '#7e0035'],
  ['#fcc89b', '#ff5fa2', '#fef4ea'],
  ['#ffb1d1', '#ee0064', '#fcc89b'],
  ['#7e0035', '#ff5fa2', '#fcc89b'],
  ['#ee0064', '#fcc89b', '#7e0035'],
  ['#fddec3', '#ff88ba', '#b6004c'],
];

const SIZE = { width: 1200, height: 300 };

type Flower = { x: number; y: number; r: number; turn: number };

/** The nine circles around the middle of a flower. */
const nine = ({ x, y, r, turn }: Flower, distance: number, size: number) =>
  Array.from({ length: 9 }, (_, i) => {
    const angle = ((i + turn) / 9) * 2 * Math.PI;
    const cx = Math.round(x + r * distance * Math.cos(angle));
    const cy = Math.round(y + r * distance * Math.sin(angle));
    return `<circle cx="${cx}" cy="${cy}" r="${Math.round(r * size)}"/>`;
  }).join('');

/** The one of our lightstick, with the lights in its mirror. */
const draw = (flower: Flower, petals: string, middle: string) => {
  const { x, y, r } = flower;
  const circle = (size: number) => `<circle cx="${x}" cy="${y}" r="${Math.round(r * size)}"/>`;
  return (
    `<g fill="${petals}">${nine(flower, 0.68, 0.32)}${circle(0.7)}</g>` +
    `<g fill="${middle}">${circle(0.5)}</g>` +
    `<g fill="${petals}">${nine(flower, 0.38, 0.045)}${nine(flower, 0.26, 0.025)}</g>`
  );
};

/** Flowers for whoever has no banner, as a CSS image that is always the same for a username. */
export const bannerFor = (username: string) => {
  let hash = 0;
  for (const char of username) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  /** Between 0 and 1. The end of similar names is what is different, and so are these. */
  const pick = (n: number) => ((Math.imul(hash + n, 2654435761) >>> 0) % 1000) / 1000;

  const [background, petals, middle] = COLORS[hash % COLORS.length];
  // A large one on the right, and a small one between that and the photo. Phones only show the
  // middle of the banner, and the photo covers the bottom left of it.
  const flowers = [
    {
      x: Math.round(760 + pick(0) * 220),
      y: Math.round(90 + pick(1) * 130),
      r: Math.round(170 + pick(2) * 50),
      turn: pick(3),
    },
    {
      x: Math.round(390 + pick(4) * 70),
      y: Math.round(70 + pick(5) * 40),
      r: Math.round(40 + pick(6) * 25),
      turn: pick(7),
    },
  ].map((flower) => draw(flower, petals, middle));

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE.width} ${SIZE.height}" ` +
    `preserveAspectRatio="xMidYMid slice"><path fill="${background}" ` +
    `d="M0 0h${SIZE.width}v${SIZE.height}H0z"/>${flowers.join('')}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};
