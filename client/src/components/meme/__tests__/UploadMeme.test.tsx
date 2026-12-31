import userEvent from '@testing-library/user-event';
import { act, fireEvent, render, screen, waitFor } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import { compressImage } from '../CompressImage';
import useUploadMeme from '../hooks/useUploadMeme';
import { identifyImage } from '../IdentifyImage';
import { submitMeme } from '../MemeAPI';
import UploadMeme from '../UploadMeme';

vi.mock('../MemeAPI');
vi.mock('../IdentifyImage');
vi.mock('../CompressImage', () => ({ compressImage: vi.fn(async (image: File) => image) }));

URL.createObjectURL = () => 'blob:preview';
URL.revokeObjectURL = () => {};

const pick = (file: File) => {
  vi.mocked(identifyImage).mockResolvedValue({ className: 'Neutral', probability: 1 });
  const input = screen.getByLabelText(/a photo/i, { selector: 'input' });
  fireEvent.input(input, { target: { files: [file] } });
};

test('A meme that is held for approval says so, and the next one starts empty', async () => {
  vi.mocked(submitMeme).mockResolvedValue(Response.json({ flagged: true }, { status: 201 }));
  useUploadMeme.setState({ showUploadMeme: true });
  render(<UploadMeme />);
  pick(new File(['x'], 'photo.png', { type: 'image/png' }));
  await waitFor(() => expect(screen.queryByText('Checking your photo…')).not.toBeInTheDocument());
  await userEvent.type(screen.getByLabelText('Title'), 'A nice picture');
  await userEvent.click(screen.getByRole('button', { name: 'Post' }));

  expect(await screen.findByText(/waiting for approval/)).toBeInTheDocument();
  expect(screen.queryByText('Posted')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  act(() => useUploadMeme.setState({ showUploadMeme: true }));
  expect(await screen.findByLabelText('Title')).toHaveValue('');
  expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
});

test('A GIF that is too large is refused before it uploads', async () => {
  useUploadMeme.setState({ showUploadMeme: true });
  render(<UploadMeme />);
  pick(new File([new Uint8Array(2_000_001)], 'a.gif', { type: 'image/gif' }));
  expect(await screen.findByText(/at most 2 MB/)).toBeInTheDocument();
  expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
});

test('Photos get smaller before they are sent, however big they are, and GIFs do not', async () => {
  const small = new File(['small'], 'photo.png', { type: 'image/png' });
  vi.mocked(compressImage).mockClear().mockResolvedValue(small);
  const photo = new File([new Uint8Array(3_000_000)], 'photo.png', { type: 'image/png' });
  const gif = new File([new Uint8Array(2_000_000)], 'a.gif', { type: 'image/gif' });
  for (const [file, sent] of [
    [photo, small],
    [gif, gif],
  ]) {
    vi.mocked(submitMeme)
      .mockClear()
      .mockResolvedValue(Response.json({}, { status: 500 }));
    act(() => useUploadMeme.setState({ showUploadMeme: true }));
    const { unmount } = render(<UploadMeme />);
    pick(file);
    await waitFor(() => expect(screen.queryByText('Checking your photo…')).toBeNull());
    await userEvent.type(screen.getByLabelText('Title'), 'A nice picture');
    await userEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(submitMeme).toHaveBeenCalledOnce());
    const data = vi.mocked(submitMeme).mock.calls[0][0];
    expect((data.get('file') as File).size).toBe(sent.size);
    unmount();
  }
  expect(compressImage).toHaveBeenCalledOnce();
});
