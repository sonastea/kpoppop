// The transparent border is what shows the edge of a button in forced colors (high contrast)
const buttonClassName =
  'inline-block rounded-full border border-transparent text-center font-bold ' +
  'transition-[background-color,scale] duration-150 ease-out outline-offset-2 ' +
  'focus-visible:outline-2 has-focus-visible:outline-2 motion-safe:active:scale-[0.97] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ' +
  'aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:active:scale-100';

const mediumClassName = `${buttonClassName} px-5 py-[0.4375rem] text-sm`;
const primaryColors = 'bg-primary text-on-primary hover:bg-primary-hover';
const secondaryColors = 'bg-raised text-ink hover:bg-line';

export const primaryClassName = `${mediumClassName} ${primaryColors}`;
/** For a page that is only about this button. */
export const largePrimaryClassName = `${buttonClassName} px-7 py-3 text-lg ${primaryColors}`;
export const secondaryClassName = `${mediumClassName} ${secondaryColors}`;
/** As high as the inputs above it, for a page that is only a form. */
const wideClassName = `${buttonClassName} w-full px-5 py-2`;
export const widePrimaryClassName = `${wideClassName} ${primaryColors}`;
export const wideSecondaryClassName = `${wideClassName} ${secondaryColors}`;
/** For what can't be undone, or what others notice. */
export const dangerClassName = `${mediumClassName} bg-danger text-white hover:bg-danger/85`;

/** A round button with only an icon, which needs an `aria-label`. */
export const iconButtonClassName =
  'grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-150 pointer-coarse:size-11 ' +
  // Only the icon gets smaller, because menus are placed next to the button
  'hover:bg-raised active:bg-line *:transition-[scale,rotate] *:duration-200 *:ease-out ' +
  'motion-safe:active:*:scale-85';

/** A small button with an icon and text, that only has a background while it's hovered. */
export const quietButtonClassName =
  'flex items-center rounded-full text-sm transition-[background-color,color,scale] duration-150 ' +
  'ease-out hover:bg-raised active:bg-line motion-safe:active:scale-[0.97]';

/** What can be picked in a menu. */
export const menuItemClassName =
  'flex min-h-10 items-center rounded-photocard px-3 transition-colors duration-100';

/** Something in the nav on the left, which only has space for the name on wide screens. */
export const railItemClassName =
  'group relative flex h-12 items-center gap-4 rounded-full text-lg transition-colors duration-150 ' +
  'hover:bg-raised active:bg-line max-xl:w-12 max-xl:justify-center xl:w-fit xl:pr-6 xl:pl-3';

/** The icon or photo in there. */
export const railIconClassName =
  'transition-[scale,outline-color] duration-200 ease-out motion-safe:group-hover:scale-110 ' +
  'motion-safe:group-active:scale-90';

/**
 * Marks the current page when there is no space for its name, as only its color would be different
 * then. The line is always there, so that it can grow and shrink.
 */
export const railLinkClassName =
  `${railItemClassName} max-xl:before:absolute max-xl:before:inset-y-3 max-xl:before:left-0 ` +
  'max-xl:before:border-l-3 max-xl:before:border-accent max-xl:before:transition-[scale,opacity] ' +
  'max-xl:before:duration-200 max-xl:before:ease-out ' +
  'max-xl:not-aria-[current=page]:before:scale-y-0 ' +
  'max-xl:not-aria-[current=page]:before:opacity-0';

/** For what is on top of the page. Everything on it is only divided by lines. */
export const cardClassName = 'rounded-photocard border border-line bg-card';

export const inputClassName =
  'block w-full rounded-photocard border border-edge bg-card px-3 py-2 -outline-offset-1 ' +
  'transition-[border-color] duration-150 ' +
  'outline-accent placeholder:text-muted focus:outline-2 ' +
  'disabled:cursor-not-allowed disabled:bg-raised aria-invalid:border-error';

/**
 * For text on a page with a crowd, which it can scroll over or reach on a low screen. The lights are
 * too bright to read on top of them, so they fade out below it. Needs to be as high as the text.
 */
export const overCrowdClassName =
  'relative bg-page after:pointer-events-none after:absolute after:inset-x-0 after:top-full ' +
  'after:h-20 after:bg-linear-to-b after:from-page after:to-transparent';

/** Not in the display font, which is hard to read when it's smaller than a headline. */
export const headingClassName = 'text-2xl leading-tight font-extrabold tracking-tight text-balance';
