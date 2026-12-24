import { faMoon, faSun } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { toggleTheme, useIsDark } from 'hooks/useTheme';

const ThemeToggle = () => {
  const isDark = useIsDark();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark theme"
      title={isDark ? 'Use the light theme' : 'Use the dark theme'}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg text-muted
        transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-line"
      onClick={toggleTheme}
    >
      <FontAwesomeIcon icon={isDark ? faSun : faMoon} />
    </button>
  );
};

export default ThemeToggle;
