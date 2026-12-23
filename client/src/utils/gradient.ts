/** A pink background that is always the same for a username. */
export const gradientFor = (username: string) => {
  let hash = 0;
  for (const char of username) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;

  // From purple, through the pink of the site, to peach
  const hue = (offset: number) => 285 + ((hash + offset) % 100);
  const x = 10 + (hash % 80);

  return [
    `radial-gradient(circle at ${x}% 0%, hsl(${hue(0)} 95% 80%), transparent 60%)`,
    `radial-gradient(circle at ${100 - x}% 100%, hsl(${hue(37)} 90% 72%), transparent 65%)`,
    `linear-gradient(100deg, hsl(${hue(71)} 90% 84%), hsl(${hue(19)} 85% 76%))`,
  ].join(', ');
};
