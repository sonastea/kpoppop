import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Nine } from 'components/Lightstick';

type SideProps = {
  name: string;
  /** What they wrote, which the other side has seen. */
  text: string;
  isOn: boolean;
  className: string;
};

const Side = ({ name, text, isOn, className }: SideProps) => (
  <div
    className={`flex flex-col justify-between px-4 py-3 transition-colors duration-300 ${className}
      ${isOn ? 'text-on-primary' : 'bg-raised text-muted'}`}
  >
    <span className="font-display text-xl leading-none">{name}</span>
    <span>
      <span
        className={`block rounded-[1.25rem] px-3 py-1.5 text-sm font-medium transition-colors
          duration-300 ${isOn ? 'bg-on-primary text-white' : 'bg-line text-ink'}`}
      >
        {text}
      </span>
      <span
        className={`mt-1 block text-xs font-bold transition-[opacity,translate] duration-150
          ease-out ${isOn ? 'delay-100' : 'opacity-0 motion-safe:-translate-y-1'}`}
      >
        Seen
      </span>
    </span>
  </div>
);

/**
 * What the setting does, for both sides of a conversation. The flower of our lightstick is between
 * them, and all of the lights go out when it's off.
 */
const SeenPoster = ({ isOn }: { isOn: boolean }) => (
  <div aria-hidden className="relative grid h-32 grid-cols-2 overflow-hidden rounded-photocard">
    <Side
      name="You"
      text="encore!!"
      isOn={isOn}
      className={`versus-left items-start ${isOn ? 'bg-primary' : ''}`}
    />
    <Side
      name="Them"
      text="so good"
      isOn={isOn}
      className={`versus-right items-end text-right ${isOn ? 'bg-ponce' : ''}`}
    />
    <span className="absolute inset-0 m-auto grid size-20 place-items-center">
      <svg viewBox="10 8 100 100" className="absolute inset-0">
        <defs>
          <linearGradient
            id="seen-lit"
            gradientUnits="userSpaceOnUse"
            x1="20"
            y1="58"
            x2="100"
            y2="58"
          >
            <stop offset="0.2" stopColor="currentColor" className="text-primary" />
            <stop offset="0.8" stopColor="currentColor" className="text-ponce" />
          </linearGradient>
        </defs>
        {/* Turns to the next petal */}
        <g
          className={`origin-[60px_58px] transition-[rotate] duration-300 ease-spring
            ${isOn ? 'motion-safe:rotate-40' : ''}`}
        >
          <g className="fill-card">
            <Nine distance={33} r={16.5} />
          </g>
          <g className="fill-line">
            <Nine distance={33} r={12.5} />
          </g>
        </g>
        <g className={`transition-opacity duration-300 ${isOn ? '' : 'opacity-0'}`}>
          <g fill="url(#seen-lit)">
            <Nine distance={33} r={12.5} />
          </g>
        </g>
        <circle cx="60" cy="58" r="30" className="fill-card" />
      </svg>
      <FontAwesomeIcon
        icon={isOn ? faEye : faEyeSlash}
        className={`relative text-xl transition-colors duration-300
          ${isOn ? 'text-accent' : 'text-muted'}`}
      />
    </span>
  </div>
);

export default SeenPoster;
