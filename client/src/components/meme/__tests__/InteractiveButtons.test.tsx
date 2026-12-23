import userEvent from '@testing-library/user-event';
import { toast } from 'react-toastify/unstyled';
import { render, screen } from 'utils/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import InteractiveButtons from '../InteractiveButtons';
import { likeMeme, unlikeMeme } from '../MemeAPI';

vi.mock('../MemeAPI');

const buttons = (
  <InteractiveButtons memeId={80085} memeTitle="t" liked={false} comments={0} likes={1} />
);

describe('`InteractiveButtons` component', () => {
  beforeEach(() => {
    vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: true });
    vi.mocked(unlikeMeme).mockResolvedValue({ UnlikeMeme: true });
  });

  test('Get initial total likes, like post, unlike post', async () => {
    render(buttons);
    const like = screen.getByRole('button', { name: 'like' });
    expect(like).toHaveTextContent('1');

    await userEvent.click(like);
    expect(like).toHaveTextContent('2');
    expect(likeMeme).toHaveBeenCalledExactlyOnceWith(80085);

    await userEvent.click(like);
    expect(like).toHaveTextContent('1');
    expect(unlikeMeme).toHaveBeenCalledExactlyOnceWith(80085);
  });

  test("Warn instead of liking when you're logged out", async () => {
    const warning = vi.spyOn(toast, 'warning');
    render(buttons, { Context: { user: undefined } });
    const like = screen.getByRole('button', { name: 'like' });

    await userEvent.click(like);
    expect(warning).toHaveBeenCalledWith('You must be logged in to like this meme.');
    expect(likeMeme).not.toHaveBeenCalled();
    expect(like).toHaveTextContent('1');
  });

  test('Keep the count and show the error when liking fails', async () => {
    const error = vi.spyOn(toast, 'error');
    vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: { error: 'Nope' } });
    render(buttons);
    const like = screen.getByRole('button', { name: 'like' });

    await userEvent.click(like);
    expect(error).toHaveBeenCalledWith('Nope');
    expect(like).toHaveTextContent('1');
  });
});
