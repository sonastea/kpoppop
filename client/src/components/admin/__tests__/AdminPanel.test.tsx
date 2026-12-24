import userEvent from '@testing-library/user-event';
import { hideMeme } from 'components/meme/MemeAPI';
import { banUser } from 'components/user/UserAPI';
import { MemoryRouter } from 'react-router';
import { render, screen, waitFor, within } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import AdminPanel from '../AdminPanel';

vi.mock('components/meme/MemeAPI');
vi.mock('components/user/UserAPI');

const renderPanel = (role = 'MODERATOR') =>
  render(<AdminPanel />, {
    wrapper: MemoryRouter,
    Context: { user: { id: 1, username: 'viewer', role }, session: 'checked' },
  });
const section = (name: string) => within(screen.getByRole('region', { name }));
const run = async (name: string, target: string, action: string) => {
  const { getByRole } = section(name);
  await userEvent.clear(getByRole('textbox'));
  if (target) await userEvent.type(getByRole('textbox'), target);
  await userEvent.click(getByRole('button', { name: action }));
};

beforeEach(() => {
  vi.mocked(banUser).mockReset();
  vi.mocked(hideMeme).mockReset();
});

test.each([
  ['USER', []],
  ['MODERATOR', ['Posts', 'Bans']],
  ['ADMIN', ['Posts', 'Bans', 'Moderators']],
])('A %s only sees what the API allows', (role, expected) => {
  renderPanel(role);
  const titles = screen.queryAllByRole('heading', { level: 2 }).map((title) => title.textContent);
  expect(titles).toEqual(expected);
});

test('Banning has to be confirmed', async () => {
  vi.mocked(banUser).mockResolvedValue({ id: 2 });
  renderPanel();

  await run('Bans', '@korra', 'Ban');
  await userEvent.click(within(screen.getByRole('dialog')).getByText('Cancel'));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(banUser).not.toHaveBeenCalled();

  await run('Bans', '@korra', 'Ban');
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ban' }));
  expect(banUser).toHaveBeenCalledExactlyOnceWith({ username: 'korra' });
  expect(await screen.findByText('Done, @korra is banned.')).toBeInTheDocument();
});

test.each([
  [{ statusCode: 404, message: 'User not found.', error: 'Not Found' }, 'User not found.'],
  [{ status: 403, error: 'You can’t do this.' }, 'You can’t do this.'],
  [{ statusCode: 500, message: 'Internal server error' }, 'Does it exist?'],
])('Say why it failed: %o', async (response, reason) => {
  vi.mocked(hideMeme).mockResolvedValue(response);
  renderPanel();
  await run('Posts', '12', 'Hide');
  expect(await screen.findByText(`Couldn’t hide post #12. ${reason}`)).toBeInTheDocument();
});

test.each([
  ['12', '12'],
  ['#12', '12'],
  ['https://kpoppop.com/meme/12', '12'],
  ['https://kpoppop.com/meme/12/3_cats', '12'],
  ['12 cats', undefined],
  ['', undefined],
])('Posts can be found with "%s"', async (text, id) => {
  vi.mocked(hideMeme).mockResolvedValue({ id: 12 });
  renderPanel();
  await run('Posts', text, 'Hide');
  expect(vi.mocked(hideMeme).mock.calls).toEqual(id ? [[id]] : []);
  expect(
    await screen.findByText(id ? 'Done, post #12 is hidden.' : /^Enter the link/)
  ).toBeInTheDocument();
});
