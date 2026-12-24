import userEvent from '@testing-library/user-event';
import ThemeToggle from 'components/ThemeToggle';
import { render, screen, waitFor } from 'utils/test-utils';
import { beforeEach, expect, test } from 'vitest';
import html from '../../../index.html?raw';

const script = html.match(/<script>([^<]*prefers-color-scheme[^]*?)<\/script>/)![1];
const { dataset } = document.documentElement;

beforeEach(() => {
  delete dataset.theme;
  document.head.innerHTML = '<meta name="theme-color" />';
});

test('Follows the system until a theme is picked, which is remembered', async () => {
  // The system isn't dark according to setupTests
  window.eval(script);
  expect(dataset.theme).toBe('light');

  render(<ThemeToggle />);
  const toggle = screen.getByRole('switch', { name: 'Dark theme' });
  expect(toggle).not.toBeChecked();

  await userEvent.click(toggle);
  expect(dataset.theme).toBe('dark');
  await waitFor(() => expect(toggle).toBeChecked());

  // Opening another page
  delete dataset.theme;
  window.eval(script);
  expect(dataset.theme).toBe('dark');

  await waitFor(() => expect(toggle).toBeChecked());
  await userEvent.click(toggle);
  expect(dataset.theme).toBe('light');
  expect(localStorage.getItem('theme')).toBe('light');
});
