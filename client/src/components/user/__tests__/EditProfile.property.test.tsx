import * as fc from 'fast-check';
import { fireEvent, render, screen, user, waitFor } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import EditProfile from '../EditProfile';
import { fetchUser, fetchUserSettings, updateProfile } from '../UserAPI';

vi.mock('../UserAPI');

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

        const input = await screen.findByLabelText('Display Name');
        fireEvent.change(input, { target: { value: draft } });
        if (pickBanner) {
          const files = [new File(['x'], 'new banner.png', { type: 'image/png' })];
          const banner = screen.getByLabelText('Edit banner');
          fireEvent.change(banner, { target: { files } });
        }
        if (cancel) fireEvent.click(screen.getByText('Cancel'));

        const expected = cancel ? (displayname ?? '') : draft;
        expect(input).toHaveValue(expected);
        expect(screen.queryAllByText('new banner.png')).toHaveLength(pickBanner && !cancel ? 1 : 0);

        fireEvent.click(screen.getByText('Save'));
        await waitFor(() => expect(updateProfile).toHaveBeenCalledOnce());
        expect(saved()).toEqual({ displayname: expected, hasBanner: pickBanner && !cancel });
      }
    ),
    { plugins: [fc.beforeEach(() => void vi.mocked(updateProfile).mockClear())] }
  );
});

test('A photo that fails to load is replaced by its default, once', async () => {
  const defaultSrc = '/images/default_photo_white_200x200.png';
  await fc.assert(
    fc.asyncProperty(
      fc.option(fc.webUrl()),
      fc.integer({ min: 1, max: 4 }),
      async (photo, failures) => {
        const none = { displayname: null, banner: null, socialMedias: [] };
        vi.mocked(fetchUserSettings).mockResolvedValue({ ...user, ...none, photo });
        render(<EditProfile />);
        await screen.findByLabelText('Display Name');
        const image = screen.getByRole<HTMLImageElement>('img', { name: 'profile' });
        expect(image.getAttribute('src')).toContain(photo ?? defaultSrc);
        const setSrc = vi.spyOn(image, 'src', 'set');

        for (let i = 0; i < failures; i++) fireEvent.error(image);
        expect(image).toHaveAttribute('src', defaultSrc);
        expect(setSrc).toHaveBeenCalledTimes(photo ? 1 : 0);
      }
    )
  );
});

test('A banner that fails to load is replaced by the gradient', async () => {
  await fc.assert(
    fc.asyncProperty(fc.webUrl(), async (banner) => {
      const none = { displayname: null, photo: null, socialMedias: [] };
      vi.mocked(fetchUserSettings).mockResolvedValue({ ...user, ...none, banner });
      render(<EditProfile />);

      fireEvent.error(await screen.findByAltText('profile-banner'));
      expect(screen.getByTestId('gradient')).toBeInTheDocument();
      expect(screen.queryByAltText('profile-banner')).not.toBeInTheDocument();
    })
  );
});
