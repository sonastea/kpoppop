import { ReactNode, useImperativeHandle } from 'react';
import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen, waitFor } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import Login from '../Login';
import Register from '../Register';

const reset = vi.fn();

vi.mock('react-google-recaptcha', () => ({
  default: ({ ref, onChange, asyncScriptOnLoad }: any) => {
    useImperativeHandle(ref, () => ({ reset }));
    return (
      <>
        <button type="button" onClick={() => onChange('solved')}>
          I’m not a robot
        </button>
        <button type="button" onClick={() => asyncScriptOnLoad({ errored: true })}>
          Block it
        </button>
      </>
    );
  },
}));

beforeEach(() => reset.mockClear());

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const solve = () => fireEvent.click(screen.getByText('I’m not a robot'));

const renderLogin = (login: (data: object) => Promise<Response>) => {
  render(<Login />, { wrapper: MemoryRouter, Context: { user: undefined, login } });
  type('Username', 'korra');
  type('Password', 'password');
};
const submitLogin = () => fireEvent.submit(document.getElementById('loginForm')!);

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
  submitLogin();
  await screen.findByText(/robot first/);
  expect(login).toHaveBeenCalledTimes(3);

  solve();
  submitLogin();
  await screen.findByText('You’re logged in');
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

const toastError = vi.hoisted(() => vi.fn());
vi.mock('react-toastify/unstyled', async (original) => ({
  ...(await original<{ toast: object; ToastContainer: ReactNode }>()),
  toast: { error: toastError },
}));

test('Registering sends the captcha, and asks for another when the API doesn’t accept it', async () => {
  const fetch = vi
    .spyOn(window, 'fetch')
    .mockResolvedValueOnce(new Response('', { status: 422 }))
    .mockResolvedValueOnce(new Response('', { status: 429 }))
    .mockResolvedValueOnce(new Response('Oops', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }));
  render(<Register />, { wrapper: MemoryRouter, Context: { user: undefined } });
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
    toastError.mockClear();
    solve();
    submit();
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(message)));
  }

  solve();
  submit();
  await screen.findByText(/Account created/);
});
