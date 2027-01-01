import Icon, { type IconType } from './Icon';

type IconSwapProps = { isOn: boolean; on: IconType; off: IconType };

const className = 'col-start-1 row-start-1 transition-[opacity,scale,rotate] duration-200 ease-out';

/** For a button that toggles. Both icons are there, so that one turns into the other. */
const IconSwap = ({ isOn, on, off }: IconSwapProps) => (
  <span className="grid place-items-center">
    <Icon
      icon={on}
      className={`${className}
        ${isOn ? '' : 'opacity-0 motion-safe:scale-50 motion-safe:-rotate-90'}`}
    />
    <Icon
      icon={off}
      className={`${className}
        ${isOn ? 'opacity-0 motion-safe:scale-50 motion-safe:rotate-90' : ''}`}
    />
  </span>
);

export default IconSwap;
