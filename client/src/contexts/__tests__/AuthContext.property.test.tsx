import { render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth, type User } from 'contexts/AuthContext';
import * as fc from 'fast-check';
import { expect, test, vi } from 'vitest';

const CurrentUser = () => {
  const { user, session } = useAuth();
  return (
    <>
      <p data-testid="user">{user?.username ?? 'logged out'}</p>
      <p data-testid="session">{session}</p>
    </>
  );
};

const username = fc.stringMatching(/^[a-z0-9]{3,12}$/);
const user = fc.oneof(
  fc.record({ id: fc.integer({ min: 1 }), username }),
  fc.record({ discordId: fc.stringMatching(/^[1-9][0-9]{16}$/), username })
);
// AuthenticatedFilter replies with a 200 and this body when there is no session
const noSession = fc.constantFrom(
  { message: 'Invalid session.' },
  { message: 'Invalid session.', status: 'BANNED' }
);

test('You are logged in exactly when the API says so, whoever was remembered', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.option(user, { nil: undefined }),
      fc.oneof(user, noSession),
      async (remembered: User | undefined, session) => {
        if (remembered) {
          sessionStorage.setItem('current-user', JSON.stringify(remembered));
          localStorage.setItem('userID', `${remembered.id}`);
        }
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(session));
        render(
          <AuthProvider initialUser={remembered}>
            <CurrentUser />
          </AuthProvider>
        );
        expect(screen.getByTestId('session')).toHaveTextContent('checking');
        await waitFor(() =>
          expect(screen.getByTestId('session')).not.toHaveTextContent('checking')
        );

        const loggedIn = 'username' in session;
        const stored = JSON.parse(sessionStorage.getItem('current-user')!);
        expect(screen.getByTestId('user')).toHaveTextContent(
          loggedIn ? session.username : 'logged out'
        );
        expect(screen.getByTestId('session')).toHaveTextContent(
          'status' in session ? 'banned' : 'checked'
        );
        expect(stored).toEqual(loggedIn ? session : null);
        if (!loggedIn) expect(localStorage.getItem('userID')).toBeNull();
      }
    ),
    {
      plugins: [
        fc.beforeEach(() => {
          sessionStorage.clear();
          localStorage.clear();
        }),
      ],
    }
  );
});
