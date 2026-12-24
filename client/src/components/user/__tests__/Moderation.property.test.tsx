import * as fc from 'fast-check';
// Already there when it's opened, because fake timers don't wait for downloading it
import 'components/ConfirmDialog';
import { MemoryRouter } from 'react-router';
import { comment } from 'utils/fixtures';
import { act, fireEvent, render, screen, within } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { banUser, unbanUser } from '../UserAPI';
import { useModerationChanges } from '../ModerationButtons';
import UserMenu from '../UserMenu';
import UserTooltip from '../UserTooltip';

vi.mock('../UserAPI');

const role = fc.constantFrom('USER', 'MODERATOR', 'ADMIN');
const status = fc.constantFrom('ACTIVE', 'SUSPENDED', 'BANNED');

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const count = (name: string | RegExp) => screen.queryAllByRole('button', { name }).length;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const openMenu = async () => {
  fireEvent.click(screen.getByRole('button', { name: /^More about the comment/ }));
  await wait(500);
};
const openTooltip = async () => {
  const name = screen.getByRole('link', { name: comment.user.username });
  fireEvent.pointerEnter(name, { pointerType: 'mouse' });
  fireEvent.mouseEnter(name);
  fireEvent.mouseMove(name);
  await wait(1000);
};

test.each([
  ['UserMenu', UserMenu, openMenu],
  ['UserTooltip', UserTooltip, openTooltip],
])(
  '%s offers what the API allows and follows the status of the user',
  async (name, Component, open) => {
    await fc.assert(
      fc.asyncProperty(
        role,
        role,
        status,
        fc.nat({ max: 3 }),
        async (viewerRole, userRole, initialStatus, toggles) => {
          useModerationChanges.setState({}, true);
          vi.mocked(banUser).mockResolvedValue({ id: comment.user.id });
          vi.mocked(unbanUser).mockResolvedValue({ id: comment.user.id });
          const user = { ...comment.user, role: userRole, status: initialStatus };
          render(<Component comment={{ ...comment, user }} />, {
            wrapper: MemoryRouter,
            Context: { user: { id: 1, username: 'viewer', role: viewerRole } },
          });
          await open();
          expect(count('Report comment')).toBe(1);

          let status: string = initialStatus;
          const canBan = viewerRole !== 'USER';
          for (let i = 0; i <= toggles; i++) {
            expect(count('Ban')).toBe(canBan && status !== 'BANNED' ? 1 : 0);
            expect(count('Unban')).toBe(canBan && status === 'BANNED' ? 1 : 0);
            expect(count(/^(Make|Remove as) moderator$/)).toBe(viewerRole === 'ADMIN' ? 1 : 0);

            if (name === 'UserTooltip') {
              const username = screen.getByRole('link', { name: comment.user.username });
              expect(username.classList.contains('line-through')).toBe(status === 'BANNED');
              for (const badge of ['BANNED', 'SUSPENDED'])
                expect(screen.queryAllByText(badge.toLowerCase())).toHaveLength(
                  status === badge ? 1 : 0
                );
            }

            if (!canBan) break;
            vi.mocked(banUser).mockClear();
            fireEvent.click(screen.getByRole('button', { name: /^(Ban|Unban)$/ }));
            await wait(500);
            if (status !== 'BANNED') {
              expect(banUser).not.toHaveBeenCalled();
              const dialog = within(screen.getByRole('dialog'));
              fireEvent.click(dialog.getByRole('button', { name: 'Ban' }));
              // React only updates in between, and it has to be saved before it closes
              for (let i = 0; i < 3; i++) await wait(200);
              expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            }
            // Choosing something closes it
            await open();
            status = status === 'BANNED' ? 'ACTIVE' : 'BANNED';
          }
        }
      )
    );
  }
);
