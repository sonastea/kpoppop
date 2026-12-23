import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { meme } from 'utils/fixtures';
import { render, screen } from 'utils/test-utils';
import { describe, expect, test, vi } from 'vitest';
import { fetchMeme, likeMeme, unlikeMeme } from '../MemeAPI';
import Post from '../Post';

vi.mock('../MemeAPI');
vi.mock('components/user/UserAPI');

const renderPost = () =>
  render(
    <MemoryRouter initialEntries={[`/meme/${meme.id}/What_is_a_Korean_heart`]}>
      <Routes>
        <Route path="/meme/:memeid/:title" element={<Post />} />
      </Routes>
    </MemoryRouter>
  );

describe('`Post` component', () => {
  test('Find contents of the post, like and unlike the post', async () => {
    vi.mocked(fetchMeme).mockResolvedValue(meme);
    vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: true });
    vi.mocked(unlikeMeme).mockResolvedValue({ UnlikeMeme: true });
    renderPost();

    expect(await screen.findByText(meme.title)).toBeInTheDocument();
    expect(fetchMeme).toHaveBeenCalledWith(80085);
    expect(screen.getByRole('img', { name: meme.title })).toHaveAttribute(
      'src',
      `${meme.url}?tr=w-640,c-at_max`
    );
    expect(screen.getByRole('link', { name: 'quora' })).toHaveAttribute('href', '/user/quora');
    expect(screen.getByText('Nice heart', { ignore: 'textarea' })).toBeInTheDocument();

    const like = screen.getByRole('button', { name: 'like' });
    expect(like).toHaveTextContent('1');

    await userEvent.click(like);
    expect(like).toHaveTextContent('2');
    expect(likeMeme).toHaveBeenCalledExactlyOnceWith(80085);

    await userEvent.click(like);
    expect(like).toHaveTextContent('1');
    expect(unlikeMeme).toHaveBeenCalledExactlyOnceWith(80085);
  });
});
