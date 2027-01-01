import { toggleTheme, useIsDark } from 'hooks/useTheme';
import IconSwap from './IconSwap';
import { IconMoon, IconSun } from './icons';
import { iconButtonClassName } from './styles';

const ThemeToggle = () => {
  const isDark = useIsDark();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark theme"
      title={isDark ? 'Use the light theme' : 'Use the dark theme'}
      className={`${iconButtonClassName} text-lg text-muted hover:text-ink`}
      onClick={toggleTheme}
    >
      <IconSwap isOn={isDark} on={IconSun} off={IconMoon} />
    </button>
  );
};

export default ThemeToggle;
