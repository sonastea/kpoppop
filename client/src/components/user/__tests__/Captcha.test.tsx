import * as fc from 'fast-check';
import { useImperativeHandle } from 'react';
import { MemoryRouter } from 'react-router';
import { ToastContainer } from 'react-toastify/unstyled';
import { act, fireEvent, render, screen, waitFor } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import Login from '../Login';
import Register from '../Register';

const reset = vi.fn();
/** What solving it gives, or `null` when that expires. */
let token: string | null = 'solved';

vi.mock('react-google-recaptcha', () => ({
  default: ({ ref, onChange, asyncScriptOnLoad }: any) => {
    useImperativeHandle(ref, () => ({ reset }));
    return (
      <>
        <button type="button" onClick={() => onChange(token)}>
          I’m not a robot
        </button>
        <button type="button" onClick={() => asyncScriptOnLoad({ errored: true })}>
          Block it
        </button>
      </>
    );
  },
}));

beforeEach(() => {
  reset.mockClear();
  token = 'solved';
});

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const solve = () => fireEvent.click(screen.getByText('I’m not a robot'));

const renderLogin = (login: (data: object) => Promise<Response>) => {
  render(<Login />, { wrapper: MemoryRouter, Context: { user: undefined, login } });
  type('Username', 'korra');
  type('Password', 'password');
};
const submitLogin = () => fireEvent.submit(document.getElementById('loginForm')!);

/** Submitting does nothing until the last response was handled. */
const loginIsReady = () =>
  waitFor(() =>
    expect(screen.getByRole('button', { name: 'Log in' })).toHaveAttribute('aria-disabled', 'false')
  );

const wrong = (captcha: boolean) => Response.json({ captcha }, { status: 401 });

test('Logging in asks for a captcha only when the API does', async () => {
  const login = vi
    .fn<(data: object) => Promise<Response>>()
    .mockResolvedValueOnce(wrong(false))
    .mockResolvedValueOnce(wrong(true))
    .mockResolvedValueOnce(wrong(true))
    .mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }));
  renderLogin(login);

  submitLogin();
  await screen.findByText('Incorrect username or password.');
  expect(screen.queryByText('I’m not a robot')).toBeNull();

  submitLogin();
  await screen.findByText('I’m not a robot');

  // Not before it's solved
  submitLogin();
  await screen.findByText(/robot first/);
  expect(login).toHaveBeenCalledTimes(2);

  solve();
  submitLogin();
  await waitFor(() => expect(login).toHaveBeenCalledTimes(3));
  expect(login).toHaveBeenLastCalledWith({
    username: 'korra',
    password: 'password',
    recaptcha: 'solved',
  });

  // Every token only works once
  await waitFor(() => expect(reset).toHaveBeenCalledOnce());
  await loginIsReady();
  submitLogin();
  await screen.findByText(/robot first/);
  expect(login).toHaveBeenCalledTimes(3);

  solve();
  submitLogin();
  await screen.findByText('You’re logged in');
});

test('Whatever the API responds, a captcha is only asked for once it wants one, and sent once', async () => {
  const failure = fc.constantFrom(
    { status: 401, captcha: false, says: 'Incorrect username or password.' },
    { status: 401, captcha: true, says: 'Incorrect username or password.' },
    { status: 422, captcha: true, says: /robot to log in/ },
    { status: 429, captcha: false, says: /wait a minute/ },
    { status: 503, captcha: false, says: /^Unable to log in/ }
  );

  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.record({ failure, expires: fc.boolean() }), { maxLength: 5 }),
      async (failures) => {
        reset.mockClear();
        const login = vi.fn<(data: object) => Promise<Response>>();
        renderLogin(login);
        let isAsked = false;
        let request = /robot first/;
        let resets = 0;
        const expected: object[] = [];

        const solveWith = (value: string | null) => {
          token = value;
          solve();
        };
        const isRefused = async (message: RegExp) => {
          submitLogin();
          await loginIsReady();
          expect(screen.getByText(message)).toBeInTheDocument();
          expect(login).toHaveBeenCalledTimes(expected.length);
        };
        const attempt = async (response: Response, expires = false) => {
          login.mockResolvedValueOnce(response);
          const recaptcha = `token ${expected.length}`;
          if (isAsked) {
            // The last one can't be used again
            await isRefused(request);
            if (expires) {
              solveWith('expired');
              solveWith(null);
              await isRefused(/robot first/);
            }
            solveWith(recaptcha);
          }
          submitLogin();
          expected.push({ username: 'korra', password: 'password', ...(isAsked && { recaptcha }) });
          await waitFor(() => expect(login).toHaveBeenCalledTimes(expected.length));
        };

        for (const { failure, expires } of failures) {
          const { status, captcha, says } = failure;
          await attempt(Response.json({ captcha }, { status }), expires);
          await loginIsReady();
          // Otherwise the same one stays solved, and there is no way to get another
          if (isAsked) resets++;
          expect(reset).toHaveBeenCalledTimes(resets);

          isAsked ||= captcha;
          // Downloaded once it's needed, together with what the API says about it
          if (isAsked) await screen.findByText('I’m not a robot');
          else {
            // It would be there by now
            await act(async () => void (await import('../Captcha')));
            expect(screen.queryByText('I’m not a robot')).toBeNull();
          }
          expect(screen.getByText(says)).toBeInTheDocument();
          // That stays there until it's solved
          request = status === 422 ? /robot to log in/ : /robot first/;
        }

        await attempt(Response.json({ id: 1 }, { status: 201 }));
        await screen.findByText('You’re logged in');
        expect(login.mock.calls.map(([data]) => data)).toEqual(expected);
      }
    ),
    {
      // Shows what the API says before the captcha was ever there
      examples: [
        [[{ failure: { status: 422, captcha: true, says: /robot to log in/ }, expires: false }]],
      ],
    }
  );
});

test('Logging in works after the API asks for a captcha without checking the password', async () => {
  const login = vi
    .fn<(data: object) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ captcha: true }, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }));
  renderLogin(login);

  submitLogin();
  await screen.findByText(/robot to log in/);
  expect(screen.queryByText('Incorrect username or password.')).toBeNull();
  solve();
  submitLogin();
  await screen.findByText('You’re logged in');
});

test('Logging in says when the captcha is blocked, or when you have to wait', async () => {
  renderLogin(
    vi
      .fn<(data: object) => Promise<Response>>()
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(wrong(true))
  );
  submitLogin();
  await screen.findByText(/wait a minute/);
  submitLogin();
  fireEvent.click(await screen.findByText('Block it'));
  await screen.findByText(/Unable to check/);
});

test('Registering sends the captcha, and asks for another when the API doesn’t accept it', async () => {
  const fetch = vi
    .spyOn(window, 'fetch')
    .mockResolvedValueOnce(new Response('', { status: 422 }))
    .mockResolvedValueOnce(new Response('', { status: 429 }))
    .mockResolvedValueOnce(new Response('Oops', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }));
  render(
    <MemoryRouter>
      <Register />
      <ToastContainer />
    </MemoryRouter>,
    { Context: { user: undefined } }
  );
  type('Username', 'korra');
  type('Email', 'korra@example.com');
  type('Password', 'password');
  type('Confirm password', 'password');
  const submit = () => fireEvent.submit(document.getElementById('signupForm')!);

  submit();
  await screen.findByText(/robot first/);
  expect(fetch).not.toHaveBeenCalled();

  solve();
  submit();
  await screen.findByText(/robot again/);
  expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).toMatchObject({ recaptcha: 'solved' });
  expect(reset).toHaveBeenCalledOnce();

  for (const message of [/wait a minute/, /Unable to create/]) {
    solve();
    submit();
    await screen.findByText(message);
  }

  solve();
  submit();
  await screen.findByText(/Account created/);
});
