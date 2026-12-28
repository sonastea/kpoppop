import Messages from 'components/user/Messages';
import type { IAuthContext } from 'contexts/AuthContext';
import { MemoryRouter } from 'react-router';
import { render, screen, user } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';

const WebSocket = vi.fn(
  class {
    close() {}
  }
);

beforeEach(() => {
  WebSocket.mockClear();
  vi.stubGlobal('WebSocket', WebSocket);
});

const renderMessages = (Context: Partial<IAuthContext>) =>
  render(
    <MemoryRouter>
      <Messages />
    </MemoryRouter>,
    { Context }
  );

test('Asks you to log in when you are logged out', () => {
  renderMessages({ user: undefined });

  expect(screen.getByText(/^Log in to read your messages/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  expect(screen.getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
  expect(WebSocket).not.toHaveBeenCalled();
});

test('Says that you are banned instead of asking you to log in', () => {
  renderMessages({ user: undefined, session: 'banned' });

  expect(screen.getByRole('heading')).toHaveTextContent('Your account has been banned');
  expect(screen.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
  expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
  expect(WebSocket).not.toHaveBeenCalled();
});

test.each([user, undefined])('Only connects once the session is checked', (remembered) => {
  renderMessages({ user: remembered, session: 'checking' });

  expect(screen.getByRole('heading')).toHaveTextContent('Messages');
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(WebSocket).not.toHaveBeenCalled();
});

test('Connects when you are logged in', () => {
  renderMessages({});
  expect(WebSocket).toHaveBeenCalledOnce();
});
