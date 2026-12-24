import { forbidden } from 'utils/fixtures';
import { render, screen, waitFor } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import { fetchPopularMemes } from '../MemeAPI';
import PopularMemes from '../PopularMemes';

vi.mock('../MemeAPI');

const url = 'https://ik.imagekit.io/qxhlbjhesx/heart.png';

test('Links to the most liked posts', async () => {
  vi.mocked(fetchPopularMemes).mockResolvedValue([
    { id: 2, title: 'What is love?', url, likes: 1500 },
    { id: 1, title: 'Dance', url: url.replace('png', 'mp4'), likes: 3 },
  ]);
  render(<PopularMemes />);

  const first = await screen.findByRole('link', { name: /What is love/ });
  expect(first).toHaveAttribute('href', '/meme/2/What_is_love%3F');
  expect(first).toHaveTextContent('1.5K likes');
  // Videos show their first frame
  expect(screen.getByRole('img', { name: 'Dance' })).toHaveAttribute(
    'src',
    expect.stringContaining('ik-thumbnail.jpg')
  );
});

test.each([
  ['fails', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['responds with an error', () => Promise.resolve(forbidden)],
  ['has no likes yet', () => Promise.resolve([])],
])('Hides itself when the API %s', async (_name, respond) => {
  vi.mocked(fetchPopularMemes).mockImplementation(respond);
  const { container } = render(<PopularMemes />);
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});
