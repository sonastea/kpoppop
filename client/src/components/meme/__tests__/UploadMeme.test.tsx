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

const pick = (file: File, isChecked = true) => {
  if (isChecked)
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

test('What was sent can only change once that has failed', async () => {
  let respond = (_: Response) => {};
  vi.mocked(submitMeme)
    .mockReset()
    .mockReturnValue(new Promise((resolve) => (respond = resolve)));
  act(() => useUploadMeme.setState({ showUploadMeme: true }));
  render(<UploadMeme />);
  pick(new File(['x'], 'photo.png', { type: 'image/png' }));
  await waitFor(() => expect(screen.queryByText('Checking your photo…')).toBeNull());
  const title = screen.getByLabelText('Title');
  await userEvent.type(title, 'A nice picture');
  await userEvent.click(screen.getByRole('button', { name: 'Post' }));
  await screen.findByRole('button', { name: 'Posting…' });

  vi.mocked(identifyImage).mockClear();
  await userEvent.type(title, ' of us');
  await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  pick(new File(['x'], 'photo.png', { type: 'image/png' }));
  expect(title).toHaveValue('A nice picture');
  expect(screen.getByAltText('Preview')).toBeInTheDocument();
  expect(identifyImage).not.toHaveBeenCalled();

  await act(async () => respond(Response.json({}, { status: 500 })));
  await userEvent.type(title, ' of us');
  expect(title).toHaveValue('A nice picture of us');
  await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  expect(screen.queryByAltText('Preview')).toBeNull();
});

test('A photo that can’t be checked leaves the focus where another one is picked', async () => {
  useUploadMeme.setState({ showUploadMeme: true });
  render(<UploadMeme />);
  // It has the focus once it's open
  await waitFor(() =>
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  );
  let fail = () => {};
  vi.mocked(identifyImage).mockReturnValue(new Promise((_, reject) => (fail = reject)));
  pick(new File(['x'], 'photo.png', { type: 'image/png' }), false);
  screen.getByRole('button', { name: 'Remove photo' }).focus();
  await act(async () => fail());
  expect(await screen.findByText(/^Unable to check this photo/)).toBeInTheDocument();
  expect(screen.getByLabelText(/a photo/i, { selector: 'input' })).toHaveFocus();
});
