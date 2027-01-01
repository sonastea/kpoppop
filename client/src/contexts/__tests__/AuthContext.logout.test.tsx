import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from 'contexts/AuthContext';
import { toast } from 'react-toastify/unstyled';
import { afterEach, expect, test, vi } from 'vitest';

const LogOut = () => <button onClick={useAuth().logout}>Log out</button>;

afterEach(() => sessionStorage.clear());

test.each([500, 503])(
  'You are still logged in when logging out fails with a %i',
  async (status) => {
    const korra = { id: 1, username: 'korra' };
    const report = vi.spyOn(toast, 'error').mockImplementation(() => '');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      `${url}`.endsWith('/user/logout')
        ? Response.json({ statusCode: status }, { status })
        : Response.json(korra)
    );
    render(
      <AuthProvider initialUser={korra}>
        <LogOut />
      </AuthProvider>
    );
    await waitFor(() => expect(sessionStorage.getItem('current-user')).not.toBeNull());

    await userEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(JSON.parse(sessionStorage.getItem('current-user')!)).toEqual(korra);
  }
);
