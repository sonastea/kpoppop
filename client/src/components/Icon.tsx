import { IconLoader2 } from './icons';

export type IconType = typeof IconLoader2;

type IconProps = {
  icon: IconType;
  className?: string;
  /** Only for what nothing else says. */
  title?: string;
};

/** As large as the text that it's next to, see `.icon` in index.css. */
const Icon = ({ icon: Glyph, className = '', title }: IconProps) => (
  <Glyph
    className={`icon ${className}`}
    title={title}
    {...(title ? { role: 'img' } : { 'aria-hidden': true })}
  />
);

export const Spinner = ({ className = '', title }: Omit<IconProps, 'icon'>) => (
  <Icon
    icon={IconLoader2}
    title={title}
    className={`animate-spin motion-reduce:animate-none ${className}`}
  />
);

export default Icon;
