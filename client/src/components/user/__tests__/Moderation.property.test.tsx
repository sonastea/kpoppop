import * as fc from 'fast-check';
import { MemoryRouter } from 'react-router';
import { comment } from 'utils/fixtures';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { banUser, unbanUser } from '../UserAPI';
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
  fireEvent.click(screen.getByRole('button', { name: 'User menu' }));
  await wait(500);
};
const openTooltip = async () => {
  fireEvent.mouseEnter(screen.getByRole('button', { name: comment.user.username }));
  fireEvent.mouseMove(screen.getByRole('button', { name: comment.user.username }));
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
          vi.mocked(banUser).mockResolvedValue({ id: comment.user.id });
          vi.mocked(unbanUser).mockResolvedValue({ id: comment.user.id });
          const user = { ...comment.user, role: userRole, status: initialStatus };
          render(<Component comment={{ ...comment, user }} />, {
            wrapper: MemoryRouter,
            Context: { user: { id: 1, username: 'viewer', role: viewerRole } },
          });
          await open();
          expect(count('report-user')).toBe(1);

          let status: string = initialStatus;
          const canBan = viewerRole !== 'USER';
          for (let i = 0; i <= toggles; i++) {
            expect(count('ban-user')).toBe(canBan && status !== 'BANNED' ? 1 : 0);
            expect(count('unban-user')).toBe(canBan && status === 'BANNED' ? 1 : 0);
            expect(count(/^(un)?mod-user$/)).toBe(viewerRole === 'ADMIN' ? 1 : 0);

            if (name === 'UserTooltip') {
              const username = screen.getByRole('button', { name: comment.user.username });
              expect(username.classList.contains('line-through')).toBe(status === 'BANNED');
              for (const badge of ['BANNED', 'SUSPENDED'])
                expect(screen.queryAllByText(badge)).toHaveLength(status === badge ? 1 : 0);
            }

            if (!canBan) break;
            fireEvent.click(screen.getByRole('button', { name: /^(un)?ban-user$/ }));
            await wait(0);
            status = status === 'BANNED' ? 'ACTIVE' : 'BANNED';
          }
        }
      )
    );
  }
);
