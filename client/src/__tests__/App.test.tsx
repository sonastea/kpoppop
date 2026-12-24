import userEvent from '@testing-library/user-event';
import NavBar from 'components/NavBar';
import { MemoryRouter, Route, Routes } from 'react-router';
import { render, screen } from 'utils/test-utils';
import { describe, expect, test, vi } from 'vitest';

vi.mock('components/messages/MessagesAPI', () => ({
  fetchUnreadCount: async () => ({ count: 0 }),
}));

const renderApp = (options?: Parameters<typeof render>[1]) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <NavBar />
      <Routes>
        <Route path="/" element={<div>memes page</div>} />
        <Route path="/login" element={<div>login page</div>} />
        <Route path="/user/:username" element={<div>profile page</div>} />
      </Routes>
    </MemoryRouter>,
    options
  );

// The desktop and mobile menus are both in the DOM, so links can appear more than once.
const expectLinks = (name: string, href: string) => {
  const links = screen.getAllByRole('link', { name });
  links.forEach((link) => expect(link).toHaveAttribute('href', href));
};

describe('Render app according to authentication status', () => {
  test('Render app as anonymous user', async () => {
    renderApp({ Context: { user: undefined } });

    expectLinks('Home', '/');
    expectLinks('Register', '/register');
    expectLinks('Log in', '/login');
    expectLinks('Messages', '/messages');
    expect(screen.queryByText('mockUser')).not.toBeInTheDocument();
    expect(screen.queryByText('Log out')).not.toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('link', { name: 'Log in' })[0]);
    expect(await screen.findByText('login page')).toBeInTheDocument();
  });

  test('Render app as authenticated user', async () => {
    renderApp();

    expectLinks('Home', '/');
    expectLinks('Messages', '/messages');
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'mockUser' }));
    const profile = await screen.findByRole('menuitem', { name: 'Profile' });
    expect(profile).toHaveAttribute('href', '/user/mockUser');
    await userEvent.click(profile);
    expect(await screen.findByText('profile page')).toBeInTheDocument();
  });

  test('Log out from the user menu', async () => {
    const logout = vi.fn();
    renderApp({ Context: { logout } });

    await userEvent.click(await screen.findByRole('button', { name: 'mockUser' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Log out' }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});

test.each([
  ['USER', 0],
  ['MODERATOR', 1],
])('A %s has %i links to the moderation panel', async (role, count) => {
  renderApp({ Context: { user: { id: 1, username: 'mockUser', role } } });
  await userEvent.click(await screen.findByRole('button', { name: 'mockUser' }));
  await screen.findByRole('menuitem', { name: 'Settings' });
  expect(screen.queryAllByRole('menuitem', { name: 'Moderation' })).toHaveLength(count);
});
