import { render, screen } from '@testing-library/react';
import { AuthProvider, useAuth, type User } from 'contexts/AuthContext';
import * as fc from 'fast-check';
import { act } from 'react';
import { expect, test, vi } from 'vitest';

const CurrentUser = () => <p data-testid="user">{useAuth().user?.username ?? 'logged out'}</p>;

const username = fc.stringMatching(/^[a-z0-9]{3,12}$/);
const user = fc.oneof(
  fc.record({ id: fc.integer({ min: 1 }), username }),
  fc.record({ discordId: fc.stringMatching(/^[1-9][0-9]{16}$/), username })
);
// AuthenticatedFilter replies with a 200 and this body when there is no session
const noSession = fc.constant({ message: 'Invalid session.' });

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
        await act(() => new Promise((resolve) => setTimeout(resolve, 5)));

        const loggedIn = 'username' in session;
        const stored = JSON.parse(sessionStorage.getItem('current-user')!);
        expect(screen.getByTestId('user')).toHaveTextContent(
          loggedIn ? session.username : 'logged out'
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
