import { toggleTheme, useIsDark } from 'hooks/useTheme';
import Lightstick from './Lightstick';

/** Changes the theme, which the lights of the crowd follow. The lightstick is on when it's dark. */
const LightsSwitch = ({ className = '' }: { className?: string }) => {
  const isDark = useIsDark();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      title={isDark ? 'Use the light theme' : 'Use the dark theme'}
      className={`group shrink-0 items-center gap-4 rounded-photocard px-2 text-left text-lg
        font-medium ${className}`}
      onClick={toggleTheme}
    >
      <Lightstick
        className="h-28 shrink-0 origin-bottom rotate-6 transition-[rotate] duration-200 ease-out
          motion-safe:group-hover:-rotate-6"
      />
      <span className="transition-colors duration-150 group-hover:text-accent">Dark theme</span>
    </button>
  );
};

export default LightsSwitch;
