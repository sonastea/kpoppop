import userEvent from '@testing-library/user-event';
import NavBar from 'components/NavBar';
import { MemoryRouter } from 'react-router';
import { render, screen, waitFor, within } from 'utils/test-utils';
import { describe, expect, test, vi } from 'vitest';
import { fetchMemes, removeMeme } from '../MemeAPI';
import Memes from '../Memes';

vi.mock('../MemeAPI');
// Pulls in TensorFlow for image classification
vi.mock('../UploadMeme', () => ({ default: () => null }));

const memes = [
  {
    author: { username: 'quora' },
    active: true,
    authorId: 420,
    id: 80085,
    title: 'What is a Korean heart?',
    url: 'https://example.com/heart-1',
    createdAt: '2024-01-01T00:00:00.000Z',
    likes: [],
    _count: { comments: 3, likes: 7 },
  },
  {
    author: { username: 'korra' },
    active: true,
    authorId: 421,
    id: 80086,
    title: 'Test a korean heart.',
    url: 'https://example.com/heart-2',
    createdAt: '2024-01-02T00:00:00.000Z',
    likes: [{ id: 1 }],
    _count: { comments: 0, likes: 1500 },
  },
];

describe('MemePage `Memes` component', () => {
  test('Load 2 memes and find the author, title and counts of each post', async () => {
    vi.mocked(fetchMemes).mockResolvedValue(memes);
    render(
      <MemoryRouter>
        <NavBar />
        <Memes />
      </MemoryRouter>
    );

    const post = async (title: string) =>
      within((await screen.findByRole('link', { name: title })).closest('li')!);

    const first = await post(memes[0].title);
    expect(first.getByRole('link', { name: 'quora' })).toHaveAttribute('href', '/user/quora');
    expect(first.getByRole('link', { name: memes[0].title })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/meme\/80085\//)
    );
    expect(await first.findByRole('button', { name: 'Like, 7 likes' })).toHaveTextContent('7');
    expect(first.getByRole('link', { name: '3 comments' })).toHaveTextContent('3');

    const second = await post(memes[1].title);
    expect(second.getByRole('link', { name: 'korra' })).toHaveAttribute('href', '/user/korra');
    expect(second.getByRole('button', { name: 'Like, 1.5K likes' })).toHaveTextContent('1.5K');
  });

  test('Removing your meme asks first, then removes it once', async () => {
    vi.mocked(fetchMemes).mockResolvedValue(memes);
    vi.mocked(removeMeme).mockResolvedValue({ memeId: 80085, success: true });
    render(<Memes />, { Context: { user: { id: 420, username: 'quora' } } });

    const menus = await screen.findAllByRole('button', { name: 'Meme menu' });
    await userEvent.click(menus[0]);
    await userEvent.click(screen.getByRole('button', { name: 'Remove meme' }));
    expect(removeMeme).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove meme' }));

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: memes[0].title })).not.toBeInTheDocument()
    );
    expect(screen.getByRole('link', { name: memes[1].title, hidden: true })).toBeInTheDocument();
    expect(removeMeme).toHaveBeenCalledExactlyOnceWith(80085);
  });
});
