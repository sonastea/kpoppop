import * as fc from 'fast-check';
import { act, cleanup, fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import useUploadMeme from '../hooks/useUploadMeme';
import { identifyImage } from '../IdentifyImage';
import { submitMeme } from '../MemeAPI';
import UploadMeme, { type PredictionType } from '../UploadMeme';

vi.mock('../MemeAPI');
vi.mock('../IdentifyImage');
vi.mock('../CompressImage', () => ({ compressImage: async (image: File) => image }));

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

  fireEvent.change(screen.getByLabelText('title'), { target: { value: 'A nice picture' } });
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
  URL.createObjectURL = () => 'blob:preview';
  const pick: fc.Arbitrary<Pick> = fc.record({
    type: fc.constantFrom('image/png', 'image/jpeg', 'image/gif', 'video/mp4'),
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
