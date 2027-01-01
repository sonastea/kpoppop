import Icon, { type IconType } from './Icon';

type NavIconProps = {
  icon: IconType;
  /** Not every icon has one. */
  filled?: IconType;
  className?: string;
};

const layerClassName =
  'col-start-1 row-start-1 size-full stroke-2 transition-opacity duration-200 ease-out';

/** Fills up when the link that it's in is the current page. That link needs to be a `group`. */
const NavIcon = ({ icon, filled, className = '' }: NavIconProps) => (
  <span className={`grid size-6 shrink-0 ${className}`}>
    <Icon
      icon={icon}
      className={`${layerClassName} ${filled ? 'group-aria-[current=page]:opacity-0' : ''}`}
    />
    {filled && (
      <Icon
        icon={filled}
        className={`${layerClassName} opacity-0 group-aria-[current=page]:opacity-100`}
      />
    )}
  </span>
);

export default NavIcon;
