import * as fc from 'fast-check';
import useLoginPrompt from 'hooks/useLoginPrompt';
import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen, waitFor } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import Login from '../Login';
import LoginModal from '../LoginModal';

beforeEach(() => useLoginPrompt.getState().ask({ title: 'Log in to like this meme' }));

/** Says that it's busy until the response was handled. */
const submitButton = () => document.querySelector('#loginForm [type=submit]');

const failure = fc.record({
  status: fc.oneof(fc.constant(401), fc.integer({ min: 400, max: 599 })),
  body: fc.oneof(
    fc.record({ statusCode: fc.integer(), message: fc.string() }),
    fc.record({ id: fc.integer(), username: fc.string() }),
    fc.constant(null)
  ),
});
const success = fc.record({
  status: fc.constant(201),
  body: fc.record({ id: fc.nat(), username: fc.string({ minLength: 1 }), role: fc.string() }),
});

const wrongPassword = 'Incorrect username or password.';

const forms = [
  ['Login', Login],
  ['LoginModal', LoginModal],
] as const;

test.each(forms)(
  '%s only ever logs in the user from a successful response',
  async (_name, Component) => {
    await fc.assert(
      fc.asyncProperty(fc.oneof(failure, success), async ({ status, body }) => {
        const updateUser = vi.fn();
        const login = vi.fn(async () => Response.json(body, { status }));
        render(
          <MemoryRouter>
            <Component />
          </MemoryRouter>,
          { Context: { user: undefined, login, updateUser } }
        );

        fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'mockUser' } });
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
        fireEvent.submit(document.getElementById('loginForm')!);
        expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
        await waitFor(() => expect(submitButton()).toHaveAttribute('aria-disabled', 'false'));

        expect(login).toHaveBeenCalledOnce();
        expect(updateUser.mock.calls).toEqual(status === 201 ? [[body]] : []);
        expect(screen.queryAllByText(wrongPassword)).toHaveLength(status === 401 ? 1 : 0);
      })
    );
  }
);

test.each(forms)('%s says when your account is banned', async (_name, Component) => {
  const message = 'Your account has been banned.';
  const login = async () => Response.json({ statusCode: 403, message }, { status: 403 });
  render(
    <MemoryRouter>
      <Component />
    </MemoryRouter>,
    { Context: { user: undefined, login } }
  );

  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'mockUser' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
  fireEvent.submit(document.getElementById('loginForm')!);

  expect(await screen.findByText(message)).toBeInTheDocument();
});

test('Say so when the API can’t be reached', async () => {
  const login = async () => Promise.reject(new TypeError('Failed to fetch'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<Login />, { wrapper: MemoryRouter, Context: { user: undefined, login } });
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'mockUser' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
  fireEvent.submit(document.getElementById('loginForm')!);
  expect(await screen.findByText(/^Unable to log in/)).toBeInTheDocument();
});

test.each([
  ['?error=discord', true],
  ['', false],
  ['?error=<b>Call this number</b>', false],
])('Says when Discord does not work with "%s"', (search, isShown) => {
  render(
    <MemoryRouter initialEntries={[`/login${search}`]}>
      <Login />
    </MemoryRouter>,
    { Context: { user: undefined } }
  );
  expect(screen.queryAllByText(/Unable to log in with Discord/)).toHaveLength(isShown ? 1 : 0);
  expect(screen.queryByText(/Call this number/)).toBeNull();
});
