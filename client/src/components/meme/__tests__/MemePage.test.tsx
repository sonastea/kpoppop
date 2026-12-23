import NavBar from 'components/NavBar';
import { MemoryRouter } from 'react-router';
import { render, screen, within } from 'utils/test-utils';
import { describe, expect, test, vi } from 'vitest';
import { fetchMemes } from '../MemeAPI';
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
      '/meme/80085/What_is_a_Korean_heart?'
    );
    expect(await first.findByRole('button', { name: 'like' })).toHaveTextContent('7');
    expect(first.getByRole('button', { name: 'comments' })).toHaveTextContent('3');

    const second = await post(memes[1].title);
    expect(second.getByRole('link', { name: 'korra' })).toHaveAttribute('href', '/user/korra');
    expect(second.getByRole('button', { name: 'like' })).toHaveTextContent('1.5K');
  });
});
