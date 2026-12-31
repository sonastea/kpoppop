import { ToastContainer } from 'react-toastify/unstyled';
import { act, render, screen } from 'utils/test-utils';
import { afterEach, expect, test } from 'vitest';
import { showToastOfLastPage, toastOnNextPage } from '../nextPageToast';

afterEach(() => void Reflect.deleteProperty(document, 'prerendering'));

test('Shows on the next page, and not on the ones after it', async () => {
  toastOnNextPage('Your profile is saved.');
  render(<ToastContainer />);
  act(showToastOfLastPage);
  expect(await screen.findByText('Your profile is saved.')).toBeInTheDocument();
  expect(sessionStorage).toHaveLength(0);
});

test('A page that is prerendered shows it once it is opened', async () => {
  render(<ToastContainer />);
  Object.defineProperty(document, 'prerendering', { value: true, configurable: true });
  act(showToastOfLastPage);
  toastOnNextPage('You’re logged in as korra.');
  expect(screen.queryByText(/^You’re logged in/)).toBeNull();
  act(() => void document.dispatchEvent(new Event('prerenderingchange')));
  expect(await screen.findByText('You’re logged in as korra.')).toBeInTheDocument();
});
