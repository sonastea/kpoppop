import { fireEvent, render, screen } from 'utils/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import ContactUs from '../ContactUs';

const { error } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('react-toastify/unstyled', () => ({ toast: { error } }));

const mockClipboard = (writeText: () => Promise<void>) =>
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(writeText) } });

afterEach(() => {
  vi.unstubAllGlobals();
  error.mockClear();
});

test('Every topic starts an email to us with a subject and questions', () => {
  render(<ContactUs />);
  const topics = screen.getAllByRole('link', { name: /^Start an email:/ });
  expect(topics).toHaveLength(3);
  for (const topic of topics) {
    const { protocol, pathname, searchParams } = new URL(topic.getAttribute('href')!);
    expect(protocol + pathname).toBe('mailto:help@kpoppop.com');
    expect(searchParams.get('subject')).toBeTruthy();
    expect(searchParams.get('body')).toContain(':');
  }
});

test('Copies the address', async () => {
  mockClipboard(async () => {});
  render(<ContactUs />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Address copied');
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('help@kpoppop.com');
});

test('Says so when the address can’t be copied', async () => {
  mockClipboard(() => Promise.reject(new Error('Denied')));
  render(<ContactUs />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
  await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
  expect(screen.getByRole('button', { name: 'Copy address' })).toBeInTheDocument();
});
