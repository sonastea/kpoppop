import userEvent from '@testing-library/user-event';
import type { IAuthContext } from 'contexts/AuthContext';
import { MemoryRouter, Route, Routes } from 'react-router';
import { forbidden, meme } from 'utils/fixtures';
import { render, screen, user, waitFor, within } from 'utils/test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import useReportMemeStore from '../hooks/useReportMeme';
import { fetchMeme, hideMeme, likeMeme, removeMeme, reportMeme, unlikeMeme } from '../MemeAPI';
import Post from '../Post';

vi.mock('../MemeAPI');

const renderPost = (Context?: Partial<IAuthContext>) => {
  vi.mocked(fetchMeme).mockResolvedValue(meme);
  render(
    <MemoryRouter initialEntries={[`/meme/${meme.id}/What_is_a_Korean_heart`]}>
      <Routes>
        <Route path="/meme/:memeid/:title" element={<Post />} />
      </Routes>
    </MemoryRouter>,
    { Context }
  );
};

// Whatever is being reported would open its dialog in the next test too
afterEach(() => useReportMemeStore.setState(useReportMemeStore.getInitialState()));

describe('`Post` component', () => {
  test('Find contents of the post, like and unlike the post', async () => {
    vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: true });
    vi.mocked(unlikeMeme).mockResolvedValue({ UnlikeMeme: true });
    renderPost();

    expect(await screen.findByText(meme.title)).toBeInTheDocument();
    expect(fetchMeme).toHaveBeenCalledWith(80085);
    expect(screen.getByRole('img', { name: meme.title })).toHaveAttribute(
      'src',
      `${meme.url}?tr=w-960,c-at_max`
    );
    expect(screen.getByRole('link', { name: 'quora' })).toHaveAttribute('href', '/user/quora');
    expect(screen.getByText('Nice heart', { ignore: 'textarea' })).toBeInTheDocument();

    const like = screen.getByRole('button', { name: /^Like/ });
    expect(like).toHaveTextContent('1');

    await userEvent.click(like);
    expect(like).toHaveTextContent('2');
    expect(likeMeme).toHaveBeenCalledExactlyOnceWith(80085);

    await userEvent.click(like);
    expect(like).toHaveTextContent('1');
    expect(unlikeMeme).toHaveBeenCalledExactlyOnceWith(80085);
  });

  test.each(['ADMIN', 'MODERATOR'])('%s can hide a post after confirmation', async (role) => {
    vi.mocked(hideMeme)
      .mockClear()
      .mockResolvedValue({ id: meme.id, active: false, flagged: true });
    renderPost({ user: { ...user, role } });

    await userEvent.click(await screen.findByRole('button', { name: 'Hide meme' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(meme.title)).toBeInTheDocument();
    expect(hideMeme).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole('button', { name: 'Hide meme' }));

    expect(await screen.findByRole('status')).toHaveTextContent(`Meme #${meme.id} hidden`);
    expect(screen.getByRole('heading', { name: `Meme #${meme.id} hidden` })).toHaveFocus();
    expect(hideMeme).toHaveBeenCalledExactlyOnceWith(String(meme.id));
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to feed' })).toHaveAttribute('href', '/');
  });

  test('A failed hide can be cancelled without losing the post', async () => {
    vi.mocked(hideMeme).mockClear().mockResolvedValue(forbidden);
    renderPost({ user: { ...user, role: 'MODERATOR' } });

    await userEvent.click(await screen.findByRole('button', { name: 'Hide meme' }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Hide meme' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Couldn’t hide');
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: meme.title })).toBeInTheDocument();
    expect(hideMeme).toHaveBeenCalledTimes(1);
  });

  test('The owner can remove their post', async () => {
    vi.mocked(removeMeme).mockResolvedValue({ success: true, memeId: meme.id });
    renderPost({ user: meme.author });
    await userEvent.click(await screen.findByRole('button', { name: 'Meme menu' }));
    expect(screen.queryByRole('button', { name: 'Hide meme' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove meme' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(removeMeme).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole('button', { name: 'Remove meme' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Meme removed');
    expect(screen.getByRole('heading', { name: 'Meme removed' })).toHaveFocus();
    expect(removeMeme).toHaveBeenCalledExactlyOnceWith(meme.id);
  });

  test('Other users can report the post without moderation access', async () => {
    vi.mocked(reportMeme).mockResolvedValue({ message: 'Reported.' });
    renderPost();
    await userEvent.click(await screen.findByRole('button', { name: 'Meme menu' }));
    expect(screen.queryByRole('button', { name: /Hide meme|Remove meme/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Report meme' }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByRole('textbox'), 'spam');
    await userEvent.click(dialog.getByRole('button', { name: 'Send report' }));
    expect(await dialog.findByText('Reported.')).toBeInTheDocument();
    expect(reportMeme).toHaveBeenCalledExactlyOnceWith(meme.id, 'spam');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('Guests see only a login prompt in the meme menu', async () => {
    renderPost({ user: undefined });
    await userEvent.click(await screen.findByRole('button', { name: 'Meme menu' }));
    expect(screen.getByRole('button', { name: 'Log in to report' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Hide meme|Remove meme|Report meme/ })
    ).not.toBeInTheDocument();
  });

  test('Guests are asked to log in instead of writing a comment for nothing', async () => {
    renderPost({ user: undefined });
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByPlaceholderText('Add comment')).not.toBeInTheDocument();
  });
});
