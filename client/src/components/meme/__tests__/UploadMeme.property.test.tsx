import * as fc from 'fast-check';
import { act, cleanup, fireEvent, render, screen, waitFor } from 'utils/test-utils';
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

const checked = () =>
  waitFor(() => expect(screen.queryByText('Checking your photo…')).not.toBeInTheDocument());
const problems = () => screen.getAllByRole('alert').map(({ textContent }) => textContent);

/** Until it's sent or refused, or wrongly both. */
const submit = () => act(async () => void fireEvent.submit(document.querySelector('form')!));

/** Picks each file in turn, posts, and returns what came of it. Slow checks finish last to first. */
const post = async (picks: Pick[]) => {
  const pending: (() => void)[] = [];
  vi.mocked(submitMeme)
    .mockReset()
    .mockReturnValue(new Promise(() => {}));
  vi.mocked(identifyImage).mockReset();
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
    // It's downloaded first
    await waitFor(() => expect(identifyImage).toHaveBeenCalledTimes(index + 1));
  }
  for (const finish of pending) await act(async () => finish());
  await checked();

  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'A nice picture' } });
  await submit();

  const sent = vi.mocked(submitMeme).mock.calls.map(([data]) => ({
    isLastPick: (data.get('file') as File).name === `${picks.length - 1}`,
    flagged: data.get('flagged'),
  }));
  const refused = problems();
  cleanup();
  return { sent, refused };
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
        const result = await post([...earlier, last]);
        expect(result.sent.length + result.refused.filter(Boolean).length).toBe(1);
        expect(result).toEqual(await post([last]));
      }
    )
  );
});

test.each([
  ['Porn', 0.25, 'posted'],
  ['Porn', 0.2501, 'flagged'],
  ['Porn', 0.5, 'flagged'],
  ['Porn', 0.5001, 'refused'],
  ['Hentai', 0.25, 'posted'],
  ['Hentai', 0.2501, 'flagged'],
  ['Hentai', 1, 'flagged'],
  ['Sexy', 0.25, 'posted'],
  ['Sexy', 0.2501, 'flagged'],
  ['Sexy', 1, 'flagged'],
  ['Neutral', 1, 'posted'],
  ['Drawing', 1, 'posted'],
])('A photo that is %s for %d is %s, whatever was picked before it', async (...example) => {
  const [className, probability, outcome] = example;
  const photo = (className: string, probability: number, slow: boolean, type = 'image/png') => ({
    type,
    prediction: { className, probability },
    slow,
  });
  const explicit = 'This content has been flagged as potentially explicit.';

  const pick = (type: string) => photo(className, probability, false, type);

  // The ones before it are checked last
  for (const picks of [
    [pick('image/png')],
    [pick('image/jpeg')],
    [pick('image/gif')],
    [photo('Porn', 1, true), pick('image/png')],
    [photo('Neutral', 1, true), pick('image/png')],
  ]) {
    const { sent, refused } = await post(picks);
    expect(sent).toEqual(
      outcome === 'refused' ? [] : [{ isLastPick: true, flagged: `${outcome === 'flagged'}` }]
    );
    expect(refused.filter(Boolean)).toEqual(outcome === 'refused' ? [explicit] : []);
  }
});

const pickPhoto = async () => {
  vi.mocked(identifyImage).mockResolvedValue({ className: 'Neutral', probability: 1 });
  const files = [new File(['x'], 'photo.png', { type: 'image/png' })];
  fireEvent.input(screen.getByLabelText(/a photo/i, { selector: 'input' }), { target: { files } });
  expect(screen.getByText('Checking your photo…')).toBeInTheDocument();
  await checked();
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
      await submit();

      const valid = length >= 3 && length <= 320;
      expect(submitMeme).toHaveBeenCalledTimes(valid ? 1 : 0);
      expect(screen.queryAllByText(/^Use at (least|most)/)).toHaveLength(valid ? 0 : 1);
    }),
    // Both sides of each limit
    { examples: [[2], [3], [320], [321]] }
  );
});

test('Only a missing session is reported as being logged out', async () => {
  const status = fc.oneof(fc.constantFrom(401, 403, 413, 422), fc.integer({ min: 400, max: 599 }));

  await fc.assert(
    fc.asyncProperty(status, async (status) => {
      vi.mocked(submitMeme).mockResolvedValue(
        Response.json({ message: 'Not allowed.' }, { status })
      );
      useUploadMeme.setState({ showUploadMeme: true });
      render(<UploadMeme />);

      await pickPhoto();
      type('Title', 'A nice picture');
      fireEvent.submit(document.querySelector('form')!);

      const loggedOut = status === 401 || status === 403;
      const messages: Record<number, string> = {
        413: 'That photo can be at most 2 MB.',
        422: 'Not allowed.',
      };
      const message = messages[status] ?? 'Upload failed.';
      const problem = loggedOut ? 'You must be logged in to submit a meme.' : message;
      expect(await screen.findByText(problem)).toHaveAttribute('role', 'alert');
    })
  );
});

test('A dropped photo shows and can be removed again', async () => {
  vi.mocked(identifyImage).mockResolvedValue({ className: 'Neutral', probability: 1 });
  useUploadMeme.setState({ showUploadMeme: true });
  render(<UploadMeme />);
  const drop = (...files: File[]) =>
    fireEvent.drop(screen.getByText('PNG, JPG, or a GIF up to 2 MB'), { dataTransfer: { files } });
  const photo = new File(['x'], 'photo.png', { type: 'image/png' });

  drop(new File(['x'], 'notes.txt', { type: 'text/plain' }));
  drop(photo, photo);
  expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();

  drop(photo);
  expect(await screen.findByAltText('Preview')).toBeInTheDocument();
  await checked();
  fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
  expect(screen.getByText('PNG, JPG, or a GIF up to 2 MB')).toBeInTheDocument();
});
