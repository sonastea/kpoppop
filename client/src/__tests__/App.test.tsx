import userEvent from '@testing-library/user-event';
import Home from 'components/Home';
import NavBar from 'components/NavBar';
import { MemoryRouter, Route, Routes } from 'react-router';
import { render, screen } from 'utils/test-utils';
import { describe, expect, test, vi } from 'vitest';

const renderApp = (options?: Parameters<typeof render>[1]) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <NavBar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/memes" element={<div>memes page</div>} />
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
  test('Home redirects to the memes page', async () => {
    renderApp();

    expect(await screen.findByText('memes page')).toBeInTheDocument();
  });

  test('Render app as anonymous user', async () => {
    renderApp({ Context: { user: undefined } });

    expectLinks('Home', '/');
    expectLinks('Register', '/register');
    expectLinks('Login', '/login');
    expect(screen.queryByText('mockUser')).not.toBeInTheDocument();
    expect(screen.queryByText('Logout')).not.toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('link', { name: 'Login' })[0]);
    expect(await screen.findByText('login page')).toBeInTheDocument();
  });

  test('Render app as authenticated user', async () => {
    renderApp();

    expectLinks('Home', '/');
    expect(screen.queryByRole('link', { name: 'Login' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'mockUser' }));
    const profile = await screen.findByRole('menuitem', { name: 'Profile' });
    expect(profile).toHaveAttribute('href', '/user/mockUser');
    await userEvent.click(profile);
    expect(await screen.findByText('profile page')).toBeInTheDocument();
  });

  test('Log out from the user menu', async () => {
    const logout = vi.fn();
    renderApp({ Context: { logout } });

    await userEvent.click(screen.getByRole('button', { name: 'mockUser' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Logout' }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
