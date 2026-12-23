import * as fc from 'fast-check';
import { MemoryRouter } from 'react-router';
import { comment } from 'utils/fixtures';
import { act, fireEvent, render, screen, user } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import InteractiveComments from '../InteractiveComments';
import { deleteComment } from '../MemeAPI';

vi.mock('../MemeAPI');

const COMMENT_COOLDOWN = 10000;

const makeComment = (id: number, own: boolean) => ({
  ...comment,
  id,
  text: `comment ${id}`,
  user: own ? { ...comment.user, id: user.id!, username: user.username! } : comment.user,
});

const shownComments = () =>
  Array.from(
    document.querySelectorAll('.comment-container p.whitespace-pre-wrap'),
    (p) => p.textContent
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
});

test('The list matches the comments left after any mix of adding and deleting', async () => {
  const action = fc.oneof(
    fc.record({ type: fc.constant('add' as const) }),
    fc.record({ type: fc.constant('delete' as const), which: fc.nat() })
  );

  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.boolean(), { maxLength: 4 }),
      fc.array(action, { minLength: 1, maxLength: 8 }),
      async (ownership, actions) => {
        let expected = ownership.map((own, id) => makeComment(id, own));
        let nextId = expected.length;
        render(<InteractiveComments memeId={80085} ownerId={420} comments={expected} />, {
          wrapper: MemoryRouter,
        });

        for (const action of actions) {
          if (action.type === 'add') {
            const added = makeComment(nextId++, true);
            vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(added));
            fireEvent.change(screen.getByPlaceholderText('Add comment'), {
              target: { value: added.text },
            });
            fireEvent.click(screen.getByText('Comment'));
            expected = [added, ...expected];
          } else {
            const own = expected.filter((comment) => comment.user.id === user.id);
            if (own.length === 0) continue;
            const index = action.which % own.length;
            // The API responds with the id of the user, not of the comment
            vi.mocked(deleteComment).mockResolvedValue({ id: user.id });
            fireEvent.click(screen.getAllByLabelText('delete-comment')[index]);
            expect(deleteComment).toHaveBeenLastCalledWith(own[index].id);
            expected = expected.filter((comment) => comment !== own[index]);
          }
          await act(() => new Promise((resolve) => setImmediate(resolve)));
          await act(() => vi.advanceTimersByTimeAsync(COMMENT_COOLDOWN));
          expect(shownComments()).toEqual(expected.map(({ text }) => text));
        }
      }
    )
  );
});
