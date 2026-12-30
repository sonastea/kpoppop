import userEvent from '@testing-library/user-event';
import { createLocalLinkedUser, linkedDiscord } from 'components/auth/DiscordAPI';
import { MemoryRouter } from 'react-router';
import { ToastContainer } from 'react-toastify/unstyled';
import { render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import RegisterRedirect from '../RegisterRedirect';

vi.mock('components/auth/DiscordAPI');

const renderPage = (discord: { existing?: string }) => {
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
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  await userEvent.click(screen.getByRole('button', { name: 'Create a new account' }));
  expect(screen.getByText(/^Create your account/)).toBeInTheDocument();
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
