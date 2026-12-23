import userEvent from '@testing-library/user-event';
import { render, screen } from 'utils/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import EditProfile from '../EditProfile';
import { addSocialMediaLink, fetchUserSettings } from '../UserAPI';

vi.mock('../UserAPI');

describe('`EditProfile` component', () => {
  beforeEach(() => {
    vi.mocked(fetchUserSettings).mockResolvedValue({
      id: 1,
      username: 'mockUser',
      displayname: null,
      banner: null,
      photo: null,
      role: 'USER',
      socialMedias: [],
    });
  });

  test('A new social link is listed after adding it', async () => {
    const link = { uuid: 'a', title: 'My page', url: 'https://twitter.com/OfficialKpoppop' };
    vi.mocked(addSocialMediaLink).mockResolvedValue(link);
    render(<EditProfile />);

    await userEvent.type(await screen.findByLabelText('Link title'), link.title);
    await userEvent.type(screen.getByLabelText('Link URL'), link.url);
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByRole('link', { name: link.url })).toBeInTheDocument();
  });
});
