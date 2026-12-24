import userEvent from '@testing-library/user-event';
import useLoginPrompt from 'hooks/useLoginPrompt';
import { toast } from 'react-toastify/unstyled';
import { act, render, screen } from 'utils/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import useLikes from '../hooks/useLikes';
import InteractiveButtons from '../InteractiveButtons';
import { likeMeme, unlikeMeme } from '../MemeAPI';

vi.mock('../MemeAPI');

const buttons = (
  <InteractiveButtons memeId={80085} memeTitle="t" liked={false} comments={0} likes={1} />
);

describe('`InteractiveButtons` component', () => {
  beforeEach(() => {
    useLikes.setState({}, true);
    vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: true });
    vi.mocked(unlikeMeme).mockResolvedValue({ UnlikeMeme: true });
  });

  test('Get initial total likes, like post, unlike post', async () => {
    render(buttons);
    const like = screen.getByRole('button', { name: /^Like/ });
    expect(like).toHaveTextContent('1');

    await userEvent.click(like);
    expect(like).toHaveTextContent('2');
    expect(likeMeme).toHaveBeenCalledExactlyOnceWith(80085);

    await userEvent.click(like);
    expect(like).toHaveTextContent('1');
    expect(unlikeMeme).toHaveBeenCalledExactlyOnceWith(80085);
  });

  test("Ask to log in instead of liking when you're logged out", async () => {
    render(buttons, { Context: { user: undefined } });
    const like = screen.getByRole('button', { name: /^Like/ });

    await userEvent.click(like);
    expect(useLoginPrompt.getState().prompt?.title).toBe('Log in to like this meme');
    expect(likeMeme).not.toHaveBeenCalled();
    expect(like).toHaveTextContent('1');
  });

  test('Keep the count and show the error when liking fails', async () => {
    const error = vi.spyOn(toast, 'error');
    vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: { error: 'Nope' } });
    render(buttons);
    const like = screen.getByRole('button', { name: /^Like/ });

    await userEvent.click(like);
    expect(error).toHaveBeenCalledWith('Nope');
    expect(like).toHaveTextContent('1');
  });

  test('A like shows before it is saved, and clicking again meanwhile does nothing', async () => {
    let save = (_: unknown) => {};
    vi.mocked(likeMeme)
      .mockClear()
      .mockReturnValue(new Promise((resolve) => (save = resolve)));
    render(buttons);
    const like = screen.getByRole('button', { name: /^Like/ });

    await userEvent.dblClick(like);
    expect(like).toHaveAccessibleName('Like, 2 likes');
    expect(like).toHaveAttribute('aria-pressed', 'true');
    await act(async () => save({ LikeMeme: true }));
    expect(like).toHaveAccessibleName('Like, 2 likes');
    expect(likeMeme).toHaveBeenCalledOnce();
  });

  test('A like that fails is also taken back after leaving and coming back', async () => {
    let fail = (_: unknown) => {};
    vi.mocked(likeMeme).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const { unmount } = render(buttons);
    await userEvent.click(screen.getByRole('button', { name: /^Like/ }));
    unmount();

    render(buttons);
    const like = screen.getByRole('button', { name: /^Like/ });
    expect(like).toHaveAccessibleName('Like, 2 likes');
    await act(async () => fail(new TypeError('Failed to fetch')));
    expect(like).toHaveAccessibleName('Like, 1 like');
  });

  test('Take the like back when the API can’t be reached', async () => {
    const error = vi.spyOn(toast, 'error');
    vi.mocked(likeMeme).mockRejectedValue(new TypeError('Failed to fetch'));
    render(buttons);
    const like = screen.getByRole('button', { name: /^Like/ });

    await userEvent.click(like);
    expect(error).toHaveBeenCalledWith('Unable to update your like.');
    expect(like).toHaveAccessibleName('Like, 1 like');
  });
});
