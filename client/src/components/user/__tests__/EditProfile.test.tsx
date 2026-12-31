import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ToastContainer } from 'react-toastify/unstyled';
import { act, fireEvent, render, screen, waitFor } from 'utils/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { compressImage } from 'components/meme/CompressImage';
import EditProfile from '../EditProfile';
import {
  addSocialMediaLink,
  deleteSocialMediaLink,
  fetchUser,
  fetchUserSettings,
  setShowSeen,
  updateProfile,
} from '../UserAPI';

vi.mock('../UserAPI');
// Browsers do this, not jsdom
vi.mock('components/meme/CompressImage', () => ({ compressImage: vi.fn(async (image) => image) }));

const settings = {
  id: 1,
  username: 'mockUser',
  displayname: null,
  banner: null,
  photo: null,
  role: 'USER',
  socialMedias: [],
};
const link = { uuid: 'a', title: 'My page', url: 'https://twitter.com/OfficialKpoppop' };
const image = new File(['x'], 'new.png', { type: 'image/png' });

/** The titles next to the icons on the profile. */
const previewedLinks = () =>
  Array.from(document.querySelectorAll('[aria-label=Links] a'), ({ textContent }) => textContent);

describe('`EditProfile` component', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(compressImage).mockImplementation(async (image) => image);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.mocked(fetchUserSettings).mockResolvedValue(settings);
    vi.mocked(fetchUser).mockResolvedValue({ _count: { memes: 12, likedMemes: 34 } });
  });

  test('A new social link is listed after adding it', async () => {
    vi.mocked(addSocialMediaLink).mockResolvedValue(link);
    render(<EditProfile />);

    await userEvent.type(await screen.findByLabelText('Link title'), link.title);
    await userEvent.type(screen.getByLabelText('Link URL'), link.url);
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText(link.url)).toHaveAttribute('href', link.url);
    expect(screen.getByLabelText('Link URL')).toHaveValue('');
    expect(previewedLinks()).toEqual(['My page']);
  });

  test('A removed social link is gone', async () => {
    vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, socialMedias: [link] });
    vi.mocked(deleteSocialMediaLink).mockResolvedValue({ success: true });
    render(<EditProfile />);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove My page' }));
    expect(deleteSocialMediaLink).toHaveBeenCalledWith('a');
    await waitFor(() => expect(previewedLinks()).toEqual([]));
  });

  test('Removing links one after the other keeps the focus', async () => {
    const socialMedias = ['a', 'b', 'c'].map((uuid) => ({ ...link, uuid, title: uuid }));
    vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, socialMedias });
    vi.mocked(deleteSocialMediaLink).mockResolvedValue({ success: true });
    render(<EditProfile />);
    const button = (title: string) => screen.getByRole('button', { name: `Remove ${title}` });

    await screen.findByRole('button', { name: 'Remove b' });
    await userEvent.click(button('b'));
    await waitFor(() => expect(button('c')).toHaveFocus());
    // Before it when there is none after it
    await userEvent.click(button('c'));
    await waitFor(() => expect(button('a')).toHaveFocus());
    await userEvent.click(button('a'));
    await waitFor(() => expect(screen.getByLabelText('Link title')).toHaveFocus());
  });

  test('A link that is wrong is announced', async () => {
    render(<EditProfile />);
    const url = await screen.findByLabelText('Link URL');
    expect(url).toHaveAccessibleDescription(/^For example/);
    await userEvent.type(url, 'nope{Enter}');
    await waitFor(() => expect(url).toHaveAccessibleDescription(/^Enter a link/));
    expect(screen.getByText(/^Enter a link/)).toHaveRole('alert');
  });

  test('Nothing changes while saving, and the focus stays', async () => {
    let respond = (_: object) => {};
    vi.mocked(updateProfile).mockReturnValue(new Promise((resolve) => (respond = resolve)));
    render(<EditProfile />);
    const input = await screen.findByLabelText('Display name');
    await userEvent.type(input, 'Mock Name');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const save = await screen.findByRole('button', { name: 'Saving…' });
    expect(save).toHaveFocus();
    await userEvent.click(save);
    await userEvent.type(input, ' Two');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.upload(screen.getByLabelText('Edit banner'), image);
    expect(input).toHaveValue('Mock Name');
    expect(screen.queryByText('new.png')).toBeNull();
    expect(updateProfile).toHaveBeenCalledOnce();

    await act(async () => respond({ statusCode: 500 }));
    await userEvent.type(input, ' Two');
    expect(input).toHaveValue('Mock Name Two');
  });

  test('Showing what was seen is saved right away, and goes back when that fails', async () => {
    vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, showSeen: true });
    vi.mocked(setShowSeen).mockResolvedValueOnce({ success: true });
    render(
      <>
        <EditProfile />
        <ToastContainer />
      </>
    );

    const toggle = await screen.findByRole('switch', { name: 'Read receipts' });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    expect(setShowSeen).toHaveBeenLastCalledWith(false);
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/when you both have this on/);

    vi.mocked(setShowSeen).mockResolvedValueOnce({ statusCode: 500 });
    await userEvent.click(toggle);
    expect(setShowSeen).toHaveBeenLastCalledWith(true);
    expect(await screen.findByText(/^Unable to save this setting/)).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
  });

  test('Adding the last link that fits moves the focus to it', async () => {
    const socialMedias = Array.from({ length: 5 }, (_, i) => ({ ...link, uuid: `${i}` }));
    vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, socialMedias });
    vi.mocked(addSocialMediaLink).mockResolvedValue({ ...link, uuid: 'b', title: 'Newest' });
    render(<EditProfile />);

    await userEvent.type(await screen.findByLabelText('Link title'), 'Newest');
    await userEvent.type(screen.getByLabelText('Link URL'), `${link.url}{Enter}`);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove Newest' })).toHaveFocus()
    );
  });

  test('There is no way to add more than 6 links', async () => {
    const socialMedias = Array.from({ length: 6 }, (_, i) => ({ ...link, uuid: `${i}` }));
    vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, socialMedias });
    render(<EditProfile />);

    expect(await screen.findByText('Remove a link to add another one.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  });

  test('Every change shows in the preview before it is saved', async () => {
    render(<EditProfile />);
    const heading = await screen.findByRole('heading', { name: 'mockUser' });
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByTestId('default-banner')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/^Preview$/);

    await userEvent.type(screen.getByLabelText('Display name'), 'Mock Name');
    expect(heading).toHaveTextContent(/^Mock Name$/);
    expect(screen.getByRole('status')).toHaveTextContent('Preview, not saved yet');

    await userEvent.upload(screen.getByLabelText('Edit banner'), image);
    // Not a `blob:`, those are blocked on the site
    expect(await screen.findByAltText('profile-banner')).toHaveAttribute(
      'src',
      'data:image/png;base64,eA=='
    );

    await userEvent.type(screen.getByLabelText('Link title'), 'Draft');
    expect(previewedLinks()).toEqual([]);
    await userEvent.type(screen.getByLabelText('Link URL'), link.url);
    expect(previewedLinks()).toEqual(['Draft']);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(heading).toHaveTextContent(/^mockUser$/);
    expect(screen.getByTestId('default-banner')).toBeInTheDocument();
    expect(previewedLinks()).toEqual([]);
    expect(screen.getByRole('status')).toHaveTextContent(/^Preview$/);
    expect(updateProfile).not.toHaveBeenCalled();
    expect(addSocialMediaLink).not.toHaveBeenCalled();
  });

  test('Save adds the link that is in the preview', async () => {
    vi.mocked(updateProfile).mockResolvedValue(settings);
    vi.mocked(addSocialMediaLink).mockReturnValue(new Promise(() => {}));
    render(<EditProfile />);

    await userEvent.type(await screen.findByLabelText('Link title'), link.title);
    await userEvent.type(screen.getByLabelText('Link URL'), link.url);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(addSocialMediaLink).toHaveBeenCalledOnce());
    const sent = vi.mocked(addSocialMediaLink).mock.calls[0][0];
    expect(Object.fromEntries(sent)).toEqual({ title: link.title, url: link.url });
  });

  test('A link that fails to save, add or go away is reported and kept', async () => {
    vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, socialMedias: [link] });
    vi.mocked(updateProfile).mockResolvedValue(settings);
    vi.mocked(addSocialMediaLink).mockResolvedValue({ statusCode: 500 });
    vi.mocked(deleteSocialMediaLink).mockRejectedValue(new Error());
    render(
      <>
        <EditProfile />
        <ToastContainer />
      </>
    );

    const input = await screen.findByLabelText('Link URL');
    await userEvent.type(input, 'https://example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/but not your new link/)).toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Add' });
    // Does nothing until it's done saving
    await waitFor(() => expect(add).toHaveAttribute('aria-disabled', 'false'));
    await userEvent.click(add);
    expect(await screen.findByText(/^Unable to add your link/)).toBeInTheDocument();
    expect(input).toHaveValue('https://example.com');

    await userEvent.click(screen.getByRole('button', { name: 'Remove My page' }));
    expect(await screen.findByText(/^Unable to remove your link/)).toBeInTheDocument();
    expect(screen.getByText(link.url)).toBeInTheDocument();
  });

  test('Edits are kept when saving them fails', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ statusCode: 500, message: 'Oh no' });
    render(
      <>
        <EditProfile />
        <ToastContainer />
      </>
    );

    const input = await screen.findByLabelText('Display name');
    await userEvent.type(input, 'Mock Name{Enter}');
    expect(await screen.findByText(/^Unable to save your profile/)).toBeInTheDocument();
    expect(input).toHaveValue('Mock Name');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  });

  test('A banner gets smaller before it is sent, unless it moves', async () => {
    const small = new File(['small'], 'new.png', { type: 'image/png' });
    vi.mocked(compressImage).mockResolvedValue(small);
    vi.mocked(updateProfile).mockResolvedValue({ statusCode: 413, message: 'File too large' });
    render(
      <>
        <EditProfile />
        <ToastContainer />
      </>
    );
    const banner = await screen.findByLabelText('Edit banner');
    const save = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      return (vi.mocked(updateProfile).mock.lastCall![0] as FormData).get('banner') as File;
    };

    await userEvent.upload(banner, image);
    expect((await save()).size).toBe(small.size);
    expect(compressImage).toHaveBeenCalledExactlyOnceWith(image, 1920);
    // Also when it's still too big for the API
    expect(await screen.findByText('Pictures can be at most 2 MB each.')).toBeInTheDocument();

    const gif = new File(['moving'], 'new.gif', { type: 'image/gif' });
    await userEvent.upload(banner, gif);
    expect((await save()).size).toBe(gif.size);
    expect(compressImage).toHaveBeenCalledOnce();

    const huge = new File([new Uint8Array(2_000_001)], 'huge.gif', { type: 'image/gif' });
    await userEvent.upload(banner, huge);
    expect(await screen.findByText(/It can be at most 2 MB/)).toBeInTheDocument();
    expect(screen.queryByText('huge.gif')).toBeNull();
  });

  test.each([
    ['an account', settings],
    ['a Discord account', { user: settings }],
  ])('Saving %s is confirmed', async (_name, response) => {
    vi.mocked(updateProfile).mockResolvedValue(response);
    vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: false });
    try {
      render(<EditProfile />);
      await vi.waitFor(() => screen.getByRole('button', { name: 'Save' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await vi.waitFor(() => screen.getByRole('button', { name: 'Saved' }));
      expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
    } finally {
      vi.useRealTimers();
    }
  });

  test('Show an error when the settings fail to load', async () => {
    vi.mocked(fetchUserSettings).mockRejectedValue(new Error());
    render(<EditProfile />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/^Your settings won’t load/)).toBeInTheDocument();
  });
});
