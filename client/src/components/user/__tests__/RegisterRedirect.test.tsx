import userEvent from '@testing-library/user-event';
import { createLocalLinkedUser, linkDiscord, linkedDiscord } from 'components/auth/DiscordAPI';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ToastContainer } from 'react-toastify/unstyled';
import { render, screen, waitFor } from 'utils/test-utils';
import { describe, expect, test, vi } from 'vitest';
import Login from '../Login';
import RegisterRedirect from '../RegisterRedirect';

vi.mock('components/auth/DiscordAPI');

type Discord = { existing?: string; hasPassword?: boolean; isEmailTaken?: boolean };
const renderPage = (discord: Discord) => {
  vi.mocked(linkedDiscord).mockResolvedValue({ email: 'fan@example.com', ...discord });
  render(
    <MemoryRouter>
      <RegisterRedirect />
      <ToastContainer />
    </MemoryRouter>
  );
};

test('An account with the same email can be linked, or left alone', async () => {
  renderPage({ existing: 'korra' });
  await userEvent.click(await screen.findByRole('button', { name: 'Use this account' }));
  expect(screen.getByRole('heading')).toHaveTextContent('Link korra to Discord?');
  // The button that was used is gone
  expect(screen.getByRole('heading')).toHaveFocus();
  expect(screen.getByRole('heading')).toHaveAccessibleDescription(/^You can log in to it/);
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('heading', { name: 'Is this your account?' })).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'Create a new account' }));
  expect(screen.getByText(/^Create your account/)).toBeInTheDocument();
});

describe('An account that has a password', () => {
  const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
  const open = async () => {
    vi.mocked(linkDiscord).mockReset();
    renderPage({ existing: 'korra', hasPassword: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Use this account' }));
  };

  test('Is linked with that password', async () => {
    await open();
    vi.mocked(linkDiscord).mockResolvedValueOnce({ linked: false, needsPassword: true });
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await click('Link account');
    expect(await screen.findByText('That’s not the password of korra.')).toBeInTheDocument();
    expect(linkDiscord).toHaveBeenLastCalledWith({ username: 'korra', password: 'wrong' });

    vi.mocked(linkDiscord).mockResolvedValueOnce({ linked: true });
    await userEvent.clear(screen.getByLabelText('Password'));
    await userEvent.type(screen.getByLabelText('Password'), 'right');
    await click('Link account');
    expect(await screen.findByText(/^Accounts linked/)).toBeInTheDocument();
    expect(linkDiscord).toHaveBeenLastCalledWith({ username: 'korra', password: 'right' });
  });

  test('Is only taken over after saying what that does', async () => {
    await open();
    await click('I don’t know the password');
    expect(linkDiscord).not.toHaveBeenCalled();
    expect(screen.getByText(/password stops working/)).toBeInTheDocument();
    await click('Back');
    await click('I don’t know the password');

    vi.mocked(linkDiscord).mockResolvedValueOnce({ linked: true });
    await click('Log out others and link');
    expect(await screen.findByText(/^Accounts linked/)).toBeInTheDocument();
    expect(linkDiscord).toHaveBeenCalledExactlyOnceWith({ username: 'korra', reset: true });
  });
});

describe('When linking fails', () => {
  const setUp = async (response: object | Error) => {
    vi.mocked(linkDiscord).mockReset();
    if (response instanceof Error) vi.mocked(linkDiscord).mockRejectedValue(response);
    else vi.mocked(linkDiscord).mockResolvedValue(response);
    renderPage({ existing: 'korra', hasPassword: false });
    await userEvent.click(await screen.findByRole('button', { name: 'Use this account' }));
    // There is nothing to ask for
    expect(screen.queryByLabelText('Password')).toBeNull();
  };
  const link = () => userEvent.click(screen.getByRole('button', { name: 'Link account' }));

  test.each([
    ['is refused', { linked: false }],
    ['has no response', new Error()],
  ])('Looks again when it %s, because it could be linked by now', async (_, response) => {
    await setUp(response);
    vi.mocked(linkedDiscord).mockResolvedValue({ linked: true });
    await link();
    expect(await screen.findByText(/^Unable to link your accounts/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'You’re in' })).toBeInTheDocument();
    expect(screen.queryByText(/^Accounts linked/)).toBeNull();
  });

  test('Says when it was tried too often', async () => {
    await setUp({ statusCode: 429 });
    await link();
    expect(await screen.findByText(/too many tries/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Link account' })).toBeInTheDocument();
  });

  test('Leads to Discord again when that ended our access', async () => {
    vi.mocked(linkedDiscord).mockResolvedValue({
      statusCode: 403,
      message: 'Log in with Discord again.',
    });
    render(
      <MemoryRouter initialEntries={['/register/redirect']}>
        <Routes>
          <Route path="/register/redirect" element={<RegisterRedirect />} />
          <Route path="/login" element={<Login />} />
        </Routes>
      </MemoryRouter>,
      { Context: { user: undefined } }
    );
    expect(await screen.findByText(/^Unable to log in with Discord/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue with Discord' })).toBeInTheDocument();
  });
});

test('A new account needs another email than the one that is there', async () => {
  renderPage({ existing: 'korra', hasPassword: true });
  await userEvent.click(await screen.findByRole('button', { name: 'Create a new account' }));
  expect(screen.getByText(/Another account uses fan@example.com/)).toBeInTheDocument();
});

test('Says when another account has the same email', async () => {
  renderPage({ isEmailTaken: true });
  expect(await screen.findByText(/Another account uses fan@example.com/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
});

test('A name or email that is taken is explained at both of them', async () => {
  const User = 'The username and/or email is already taken.';
  vi.mocked(createLocalLinkedUser).mockResolvedValue({ errors: { User } });
  renderPage({});
  const username = await screen.findByLabelText('Username');
  const email = screen.getByLabelText('Email');
  // Like any other page that opens
  expect(screen.getByRole('heading')).not.toHaveFocus();
  await userEvent.type(username, 'korra');
  await userEvent.type(email, 'fan@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  await waitFor(() => expect(username).toHaveAccessibleDescription(User));
  expect(email).toHaveAccessibleDescription(User);
  expect(screen.getAllByText(User)).toHaveLength(1);

  await userEvent.type(email, 'x');
  for (const field of [username, email]) expect(field).toBeValid();
  expect(screen.queryByText(User)).toBeNull();
});

test('Creating an account happens once, and can be tried again when it fails', async () => {
  let fail = () => {};
  vi.mocked(createLocalLinkedUser).mockReturnValue(
    new Promise((_, reject) => (fail = () => reject(new Error())))
  );
  renderPage({});
  await userEvent.type(await screen.findByLabelText('Username'), 'korra');
  await userEvent.type(screen.getByLabelText('Email'), 'fan@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Creating…' }));
  expect(createLocalLinkedUser).toHaveBeenCalledOnce();

  fail();
  expect(await screen.findByText(/^Unable to create your account/)).toBeInTheDocument();

  vi.mocked(createLocalLinkedUser).mockReturnValue(new Promise(() => {}));
  await userEvent.click(await screen.findByRole('button', { name: 'Create account' }));
  await screen.findByRole('button', { name: 'Creating…' });
  const [first, ...others] = vi.mocked(createLocalLinkedUser).mock.calls;
  expect(first[0]).toMatchObject({ username: 'korra', email: 'fan@example.com' });
  expect(others).toEqual([first]);
});
