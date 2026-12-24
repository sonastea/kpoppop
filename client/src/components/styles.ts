const buttonClassName =
  'inline-block rounded-full px-5 py-2 text-center text-sm font-bold ' +
  'transition-[background-color,scale] duration-150 ease-out outline-offset-2 ' +
  'focus-visible:outline-2 has-focus-visible:outline-2 motion-safe:active:scale-[0.97] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100';

export const primaryClassName =
  buttonClassName + ' bg-primary text-on-primary hover:bg-primary-hover';
export const secondaryClassName = `${buttonClassName} bg-raised text-ink hover:bg-line`;

export const cardClassName = 'rounded-2xl border border-line bg-card';

export const inputClassName =
  'block w-full rounded-lg border border-edge bg-card px-3 py-2 outline-hidden ' +
  'placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 ' +
  'disabled:cursor-not-allowed disabled:bg-raised aria-invalid:border-error';

export const headingClassName = 'font-display text-2xl text-balance';
