import userEvent from '@testing-library/user-event';
import * as fc from 'fast-check';
import { act, fireEvent, render, screen, user, waitFor } from 'utils/test-utils';
import type { User } from 'contexts/AuthContext';
import { beforeEach, expect, test, vi } from 'vitest';
import EditProfile from '../EditProfile';
import { addSocialMediaLink, fetchUser, fetchUserSettings, updateProfile } from '../UserAPI';

vi.mock('../UserAPI');
// Browsers do this, not jsdom
vi.mock('components/meme/CompressImage', () => ({ compressImage: vi.fn(async (image) => image) }));

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.mocked(fetchUser).mockResolvedValue({ _count: { memes: 0, likedMemes: 0 } });
});

const saved = () => {
  const data = vi.mocked(updateProfile).mock.calls[0][0] as FormData;
  return { displayname: data.get('displayname'), hasBanner: data.get('banner') instanceof File };
};

test('Save sends the edits, unless they were cancelled', async () => {
  // Saving reloads the page once this resolves
  vi.mocked(updateProfile).mockReturnValue(new Promise(() => {}));

  await fc.assert(
    fc.asyncProperty(
      fc.option(fc.string({ minLength: 1 })),
      fc.string(),
      fc.boolean(),
      fc.boolean(),
      async (displayname, draft, pickBanner, cancel) => {
        const settings = { ...user, displayname, banner: null, photo: null, socialMedias: [] };
        vi.mocked(fetchUserSettings).mockResolvedValue(settings);
        render(<EditProfile />, {
          Context: { user: { ...user, displayname: displayname ?? undefined } },
        });

        const input = await screen.findByLabelText('Display name');
        fireEvent.change(input, { target: { value: draft } });
        if (pickBanner) {
          const files = [new File(['x'], 'new banner.png', { type: 'image/png' })];
          const banner = screen.getByLabelText('Edit banner');
          fireEvent.change(banner, { target: { files } });
        }
        if (cancel) fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        const expected = cancel ? (displayname ?? '') : draft;
        expect(input).toHaveValue(expected);
        expect(screen.queryAllByText('new banner.png')).toHaveLength(pickBanner && !cancel ? 1 : 0);

        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(updateProfile).toHaveBeenCalledOnce());
        expect(saved()).toEqual({ displayname: expected, hasBanner: pickBanner && !cancel });
      }
    ),
    { plugins: [fc.beforeEach(() => void vi.mocked(updateProfile).mockClear())] }
  );
});

test('The rest of the page shows what was saved, also when the new link was not', async () => {
  const profile = fc.record({
    displayname: fc.option(fc.string({ minLength: 1 })),
    photo: fc.option(fc.webUrl()),
  });

  await fc.assert(
    fc.asyncProperty(
      profile,
      profile,
      fc.boolean(),
      fc.boolean(),
      // Not before the session is checked, which this can be faster than
      fc.boolean(),
      async (before, after, isDiscord, linkFails, isKnown) => {
        const settings = { ...user, ...before, banner: null, socialMedias: [] };
        const saved = { ...settings, ...after };
        vi.mocked(fetchUserSettings).mockResolvedValue(settings);
        vi.mocked(updateProfile).mockResolvedValue(isDiscord ? { user: saved } : saved);
        vi.mocked(addSocialMediaLink).mockResolvedValue({ statusCode: 500 });
        const updateUser = vi.fn();
        const discord = isDiscord ? { discordId: '12345678901234567' } : {};
        const current = { ...user, ...before, ...discord } as User;
        const { unmount } = render(<EditProfile />, {
          Context: { user: isKnown ? current : undefined, updateUser },
        });

        const url = await screen.findByLabelText('Link URL');
        if (linkFails) fireEvent.change(url, { target: { value: 'https://example.com' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await screen.findByRole('button', { name: linkFails ? 'Save' : 'Saved' });
        expect(updateUser.mock.calls).toEqual(isKnown ? [[{ ...current, ...after }]] : []);
        // Before it reloads
        unmount();
      }
    )
  );
});

test('Nothing that is typed while a link is added gets lost', async () => {
  const text = fc.stringMatching(/^[a-z]{1,5}$/);

  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom('Add', 'Save'),
      fc.constantFrom('Link title', 'Link URL'),
      text,
      async (button, field, more) => {
        const settings = { ...user, displayname: null, banner: null, photo: null };
        vi.mocked(fetchUserSettings).mockResolvedValue({ ...settings, socialMedias: [] });
        vi.mocked(updateProfile).mockResolvedValue(settings);
        let respond = () => {};
        vi.mocked(addSocialMediaLink)
          .mockReset()
          .mockReturnValue(
            new Promise((resolve) => {
              respond = () => resolve({ uuid: 'a', title: 'mine', url: 'https://example.com' });
            })
          );
        const { unmount } = render(<EditProfile />);
        const title = await screen.findByLabelText('Link title');
        const url = screen.getByLabelText('Link URL');
        fireEvent.change(title, { target: { value: 'mine' } });
        fireEvent.change(url, { target: { value: 'https://example.com' } });
        fireEvent.click(screen.getByRole('button', { name: button }));
        await waitFor(() => expect(addSocialMediaLink).toHaveBeenCalledOnce());

        await userEvent.type(screen.getByLabelText(field), more);
        const [sent] = vi.mocked(addSocialMediaLink).mock.calls[0];
        const values = [title, url].map((input) => (input as HTMLInputElement).value);
        await act(async () => respond());
        await waitFor(() => expect(url).toHaveValue(''));
        // Only what was sent is gone
        expect(values).toEqual([sent.get('title'), sent.get('url')]);
        unmount();
      }
    )
  );
});

test('A photo that is missing or fails to load is replaced by the first letter', async () => {
  await fc.assert(
    fc.asyncProperty(fc.option(fc.webUrl()), async (photo) => {
      const none = { displayname: null, banner: null, socialMedias: [] };
      vi.mocked(fetchUserSettings).mockResolvedValue({ ...user, ...none, photo });
      render(<EditProfile />);
      await screen.findByLabelText('Display name');
      const avatar = () => screen.getByRole('img', { name: 'profile' });
      if (photo) {
        expect(avatar().getAttribute('src')).toContain(photo);
        fireEvent.error(avatar());
      }
      expect(avatar()).toHaveTextContent(user.username![0].toUpperCase());
    })
  );
});

test('A banner that fails to load is replaced by the gradient', async () => {
  await fc.assert(
    fc.asyncProperty(fc.webUrl(), async (banner) => {
      const none = { displayname: null, photo: null, socialMedias: [] };
      vi.mocked(fetchUserSettings).mockResolvedValue({ ...user, ...none, banner });
      render(<EditProfile />);

      fireEvent.error(await screen.findByAltText('profile-banner'));
      expect(screen.getByTestId('default-banner')).toBeInTheDocument();
      expect(screen.queryByAltText('profile-banner')).not.toBeInTheDocument();
    })
  );
});
