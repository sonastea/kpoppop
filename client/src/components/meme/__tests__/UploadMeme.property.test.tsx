import * as fc from 'fast-check';
import { toast } from 'react-toastify/unstyled';
import { act, cleanup, fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import useUploadMeme from '../hooks/useUploadMeme';
import { identifyImage } from '../IdentifyImage';
import { submitMeme } from '../MemeAPI';
import UploadMeme, { type PredictionType } from '../UploadMeme';

vi.mock('../MemeAPI');
vi.mock('../IdentifyImage');
vi.mock('../CompressImage', () => ({ compressImage: async (image: File) => image }));

URL.createObjectURL = () => 'blob:preview';
URL.revokeObjectURL = () => {};

type Pick = { type: string; prediction: PredictionType; slow: boolean };

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

/** Picks each file in turn, posts, and returns what was sent. Slow checks finish last to first. */
const post = async (picks: Pick[]) => {
  const pending: (() => void)[] = [];
  vi.mocked(submitMeme)
    .mockReset()
    .mockReturnValue(new Promise(() => {}));
  vi.mocked(identifyImage).mockImplementation((file: File) => {
    const { prediction, slow } = picks[Number(file.name)];
    if (!slow) return Promise.resolve(prediction);
    return new Promise((resolve) => pending.unshift(() => resolve(prediction)));
  });
  useUploadMeme.setState({ showUploadMeme: true });
  render(<UploadMeme />);

  const input = document.querySelector('input[type=file]')!;
  for (const [index, { type }] of picks.entries()) {
    fireEvent.input(input, { target: { files: [new File(['x'], `${index}`, { type })] } });
    await settle();
  }
  for (const finish of pending) {
    finish();
    await settle();
  }

  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'A nice picture' } });
  fireEvent.submit(document.querySelector('form')!);
  await settle();

  const sent = vi.mocked(submitMeme).mock.calls.map(([data]) => ({
    isLastPick: (data.get('file') as File).name === `${picks.length - 1}`,
    flagged: data.get('flagged'),
  }));
  cleanup();
  return sent;
};

test("Files picked before the last one don't affect the post", async () => {
  const pick: fc.Arbitrary<Pick> = fc.record({
    type: fc.constantFrom('image/png', 'image/jpeg', 'image/gif'),
    prediction: fc.record({
      className: fc.constantFrom('Drawing', 'Hentai', 'Neutral', 'Porn', 'Sexy'),
      probability: fc.double({ min: 0, max: 1, noNaN: true }),
    }),
    slow: fc.boolean(),
  });

  await fc.assert(
    fc.asyncProperty(
      fc.array(pick, { minLength: 1, maxLength: 3 }),
      pick,
      async (earlier, last) => {
        expect(await post([...earlier, last])).toEqual(await post([last]));
      }
    )
  );
});

const pickPhoto = async () => {
  vi.mocked(identifyImage).mockResolvedValue({ className: 'Neutral', probability: 1 });
  const files = [new File(['x'], 'photo.png', { type: 'image/png' })];
  fireEvent.input(screen.getByLabelText('Photo'), { target: { files } });
  await settle();
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

test('A title is either sent or explained', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 700 }), async (length) => {
      vi.mocked(submitMeme)
        .mockReset()
        .mockReturnValue(new Promise(() => {}));
      useUploadMeme.setState({ showUploadMeme: true });
      render(<UploadMeme />);

      await pickPhoto();
      type('Title', 'b'.repeat(length));
      fireEvent.submit(document.querySelector('form')!);
      await settle();

      const valid = length >= 3 && length <= 320;
      expect(submitMeme).toHaveBeenCalledTimes(valid ? 1 : 0);
      expect(screen.queryAllByText(/^Title must be/)).toHaveLength(valid ? 0 : 1);
    }),
    // Both sides of each limit
    { examples: [[2], [3], [320], [321]] }
  );
});

test('Only a missing session is reported as being logged out', async () => {
  const error = vi.spyOn(toast, 'error');
  const status = fc.oneof(fc.constantFrom(401, 403), fc.integer({ min: 400, max: 599 }));

  await fc.assert(
    fc.asyncProperty(status, async (status) => {
      error.mockClear();
      vi.mocked(submitMeme).mockResolvedValue(
        Response.json({ message: 'Not allowed.' }, { status })
      );
      useUploadMeme.setState({ showUploadMeme: true });
      render(<UploadMeme />);

      await pickPhoto();
      type('Title', 'A nice picture');
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      fireEvent.submit(document.querySelector('form')!);
      for (let i = 0; i < 5; i++) await act(() => new Promise((resolve) => setImmediate(resolve)));
      await act(() => vi.advanceTimersByTimeAsync(1000));
      vi.useRealTimers();

      const loggedOut = status === 401 || status === 403;
      const message = status === 422 ? 'Not allowed.' : 'Upload failed.';
      expect(error.mock.calls).toEqual([
        [loggedOut ? 'You must be logged in to submit a meme.' : message],
      ]);
    }),
    { plugins: [fc.afterEach(() => void vi.useRealTimers())] }
  );
});

test('A dropped photo shows and can be removed again', async () => {
  vi.mocked(identifyImage).mockResolvedValue({ className: 'Neutral', probability: 1 });
  useUploadMeme.setState({ showUploadMeme: true });
  render(<UploadMeme />);
  const drop = (...files: File[]) =>
    fireEvent.drop(screen.getByText('PNG, JPG or GIF'), { dataTransfer: { files } });
  const photo = new File(['x'], 'photo.png', { type: 'image/png' });

  drop(new File(['x'], 'notes.txt', { type: 'text/plain' }));
  drop(photo, photo);
  expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();

  drop(photo);
  expect(await screen.findByAltText('Preview')).toBeInTheDocument();
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
  expect(screen.getByText('PNG, JPG or GIF')).toBeInTheDocument();
});
