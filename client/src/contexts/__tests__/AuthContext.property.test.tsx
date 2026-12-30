import { act, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth, type User } from 'contexts/AuthContext';
import * as fc from 'fast-check';
import { expect, test, vi } from 'vitest';

const CurrentUser = () => {
  const { user, session } = useAuth();
  return (
    <>
      <p data-testid="user">{JSON.stringify(user ?? 'logged out')}</p>
      <p data-testid="session">{session}</p>
    </>
  );
};

const username = fc.stringMatching(/^[a-z0-9]{3,12}$/);
const discordId = fc.stringMatching(/^[1-9][0-9]{16}$/);
const account = {
  id: fc.integer({ min: 1 }),
  username,
  displayname: fc.option(fc.string()),
  role: fc.constantFrom('USER', 'MODERATOR', 'ADMIN'),
  photo: fc.option(fc.webUrl()),
};
const user: fc.Arbitrary<User> = fc.oneof(
  fc.record({ ...account, banner: fc.option(fc.webUrl()) }),
  fc.record({ discordId, ...account }),
  // Has yet to create or link an account
  fc.record({ discordId })
) as fc.Arbitrary<User>;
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

        const loggedIn = !('message' in session);
        const stored = JSON.parse(sessionStorage.getItem('current-user')!);
        // Nothing of whoever was remembered, like being a moderator
        expect(JSON.parse(screen.getByTestId('user').textContent)).toEqual(
          loggedIn ? session : 'logged out'
        );
        expect(screen.getByTestId('session')).toHaveTextContent(
          'status' in session ? 'banned' : 'checked'
        );
        expect(stored).toEqual(loggedIn ? session : null);
        const id = loggedIn ? session.id : undefined;
        expect(localStorage.getItem('userID')).toBe(id ? `${id}` : null);
      }
    ),
    {
      examples: [
        [
          { id: 1, username: 'korra', role: 'ADMIN', photo: 'https://example.com/korra.png' },
          { discordId: '12345678901234567' },
        ],
      ],
      plugins: [
        fc.beforeEach(() => {
          sessionStorage.clear();
          localStorage.clear();
        }),
      ],
    }
  );
});

test('Whoever just logged in stays logged in, whenever the session is checked', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.option(user, { nil: undefined }),
      fc.oneof(user, noSession, fc.constant(undefined)),
      fc.record(account) as fc.Arbitrary<User>,
      fc.boolean(),
      async (remembered, session, loggedIn, isCheckedFirst) => {
        sessionStorage.clear();
        localStorage.clear();
        if (remembered) {
          sessionStorage.setItem('current-user', JSON.stringify(remembered));
          if (remembered.id) localStorage.setItem('userID', `${remembered.id}`);
        }
        let respond = () => {};
        vi.spyOn(globalThis, 'fetch').mockReturnValue(
          new Promise((resolve, reject) => {
            // Or it can't be reached
            respond = () => (session ? resolve(Response.json(session)) : reject(new Error()));
          })
        );
        let updateUser = (_: User) => {};
        const LoginForm = () => {
          updateUser = useAuth().updateUser;
          return null;
        };
        render(
          <AuthProvider initialUser={remembered}>
            <CurrentUser />
            <LoginForm />
          </AuthProvider>
        );
        const check = async () => {
          await act(async () => respond());
          await waitFor(() =>
            expect(screen.getByTestId('session')).not.toHaveTextContent('checking')
          );
        };

        if (isCheckedFirst) await check();
        act(() => updateUser(loggedIn));
        if (!isCheckedFirst) await check();

        expect(JSON.parse(screen.getByTestId('user').textContent)).toEqual(loggedIn);
        expect(screen.getByTestId('session')).toHaveTextContent('checked');
        // What the next page and the inbox go by
        expect(JSON.parse(sessionStorage.getItem('current-user')!)).toEqual(loggedIn);
        expect(localStorage.getItem('userID')).toBe(`${loggedIn.id}`);
      }
    )
  );
});
