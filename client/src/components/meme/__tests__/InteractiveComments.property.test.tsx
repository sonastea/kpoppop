import Avatar from 'components/Avatar';
import * as fc from 'fast-check';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { comment, meme } from 'utils/fixtures';
import { act, fireEvent, render, screen, user, waitFor, within } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import type { CommentProps } from '../InteractiveComments';
import {
  deleteComment,
  editComment,
  fetchMeme,
  fetchOlderComments,
  toggleMemeComment,
} from '../MemeAPI';
import Post from '../Post';

vi.mock('../MemeAPI');
vi.mock('components/Avatar', { spy: true });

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

const renderPost = async (comments: CommentProps[], role = 'USER', total = comments.length) => {
  const _count = { comments: total, likes: 0 };
  vi.mocked(fetchMeme).mockResolvedValue({ ...meme, comments, _count });
  render(
    <MemoryRouter initialEntries={['/meme/80085']}>
      <Routes>
        <Route path="/meme/:memeid" element={<Post />} />
      </Routes>
    </MemoryRouter>,
    { Context: { user: { ...user, role } } }
  );
  await screen.findByPlaceholderText('Add comment');
};

test('The list and the count match any mix of adding and deleting', async () => {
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
        await renderPost(expected);

        for (const action of actions) {
          if (action.type === 'add') {
            const added = makeComment(nextId++, true);
            vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(added));
            fireEvent.change(screen.getByPlaceholderText('Add comment'), {
              target: { value: added.text },
            });
            fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
            expected = [added, ...expected];
          } else {
            const own = expected.filter((comment) => comment.user.id === user.id);
            if (own.length === 0) continue;
            const index = action.which % own.length;
            // The API responds with the id of the user, not of the comment
            vi.mocked(deleteComment).mockResolvedValue({ id: user.id });
            fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[index]);
            const dialog = await screen.findByRole('dialog');
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
            expect(deleteComment).toHaveBeenLastCalledWith(own[index].id);
            expected = expected.filter((comment) => comment !== own[index]);
          }
          await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(shownComments()).toEqual(expected.map(({ text }) => text));
          });
          expect(screen.getByRole('link', { name: /comments?$/ })).toHaveTextContent(
            new RegExp(`^${expected.length}$`)
          );
        }
      }
    )
  );
});

test('Text is only sent when it is not blank and at most 640 characters', async () => {
  const text = fc.oneof(
    fc.string({ minLength: 1 }).map((text) => text.replace(/\r/g, '')),
    fc.string({ unit: fc.constantFrom(' ', '\n', '\t'), minLength: 1 }),
    fc.integer({ min: 600, max: 680 }).map((length) => 'a'.repeat(length))
  );
  const error = vi.spyOn(toast, 'error');

  await fc.assert(
    fc.asyncProperty(text, fc.boolean(), async (text, isEdit) => {
      error.mockClear();
      const own = makeComment(1, true);
      const sent = vi.fn();
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => {
        sent(JSON.parse(options!.body as string).comment);
        return Response.json({ ...makeComment(2, true), text });
      });
      vi.mocked(editComment).mockImplementation(async (comment) => {
        sent(comment);
        return { ...own, text, edited: true };
      });
      await renderPost([own]);

      const editor = screen.getByLabelText('Edit comment');
      const addForm = screen.getByPlaceholderText('Add comment').closest('form')!;
      const form = within(isEdit ? editor : addForm);
      if (isEdit) fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      const box = form.getByRole('textbox');
      const counter = () => form.getByText(/^\d+\/640$/, { ignore: 'textarea' });
      fireEvent.change(box, { target: { value: text } });
      expect(counter()).toHaveTextContent(`${text.length}/640`);
      fireEvent.click(form.getByRole('button', { name: isEdit ? 'Save' : 'Comment' }));

      const valid = text.trim() !== '' && text.length <= 640;
      // Only an invalid one is refused right away
      if (valid && isEdit) await waitFor(() => expect(editor).toHaveClass('hidden'));
      else if (valid) await waitFor(() => expect(box).toHaveValue(''));
      expect(sent.mock.calls).toEqual(valid ? [[text]] : []);
      expect(error).toHaveBeenCalledTimes(valid ? 0 : 1);
      if (isEdit) {
        expect(editor.classList.contains('hidden')).toBe(valid);
        expect(shownComments()).toEqual([valid ? text : own.text]);
      } else {
        expect(box).toHaveValue(valid ? '' : text);
        expect(counter()).toHaveTextContent(`${valid ? 0 : text.length}/640`);
      }
    }),
    {
      examples: [
        ['a'.repeat(640), false],
        ['a'.repeat(641), false],
        ['   ', false],
      ],
    }
  );
});

test('What is written while a comment is posted is not lost', async () => {
  const text = fc.stringMatching(/^[a-z]{1,9}$/);

  await fc.assert(
    fc.asyncProperty(text, fc.option(text), fc.boolean(), async (first, next, works) => {
      let respond = () => {};
      vi.spyOn(globalThis, 'fetch').mockReturnValue(
        new Promise((resolve) => {
          const response = works ? { ...makeComment(1, true), text: first } : { statusCode: 500 };
          respond = () => resolve(Response.json(response));
        })
      );
      await renderPost([]);
      const box = screen.getByPlaceholderText('Add comment');
      fireEvent.change(box, { target: { value: first } });
      fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
      const written = next === null ? first : `${first} ${next}`;
      if (next !== null) fireEvent.change(box, { target: { value: written } });

      await act(async () => respond());
      await screen.findByRole('button', { name: 'Comment' });
      expect(shownComments()).toEqual(works ? [first] : []);
      expect(box).toHaveValue(works && next === null ? '' : written);
    })
  );
});

test('Removing a comment as a moderator happens once, however often it is clicked', async () => {
  const round = fc.record({
    /** Two for a double click. */
    clicks: fc.integer({ min: 1, max: 4 }),
    /** After which one of them the API responds, or else after all of them. */
    respondsAfter: fc.integer({ min: 1, max: 4 }),
  });

  await fc.assert(
    fc.asyncProperty(fc.array(round, { minLength: 1, maxLength: 4 }), async (rounds) => {
      // The API changes it to the opposite of what it is
      let active = true;
      let respond: (() => void)[] = [];
      vi.mocked(toggleMemeComment).mockImplementation(() => {
        active = !active;
        const response = { id: 1, active };
        return new Promise((resolve) => respond.push(() => resolve(response)));
      });
      await renderPost([makeComment(1, false)], 'MODERATOR');

      const respondToAll = async () => {
        await act(async () => respond.forEach((respond) => respond()));
        respond = [];
      };

      for (const [index, { clicks, respondsAfter }] of rounds.entries()) {
        const button = screen.getByRole('button', { name: /^Removed?$/ });
        for (let detail = 1; detail <= clicks; detail++) {
          fireEvent.click(button, { detail });
          if (detail === respondsAfter) await respondToAll();
        }
        await respondToAll();
        expect(active).toBe(index % 2 === 1);
        expect(button).toHaveTextContent(active ? /^Remove$/ : /^Removed$/);
      }
    })
  );
});

test('Any part of the edit button opens the editor, and cancelling undoes it', async () => {
  const target = fc.constantFrom(':scope', 'svg', 'path');
  const cancel = fc.constantFrom('button', 'Escape');

  await fc.assert(
    fc.asyncProperty(target, cancel, async (target, cancel) => {
      await renderPost([makeComment(0, true)]);
      const button = screen.getByRole('button', { name: 'Edit' });
      const editor = screen.getByLabelText('Edit comment');
      expect(editor.classList.contains('hidden')).toBe(true);

      fireEvent.click(target === ':scope' ? button : button.querySelector(target)!);
      expect(editor.classList.contains('hidden')).toBe(false);
      const box = within(editor).getByRole('textbox');
      expect(box).toHaveFocus();
      fireEvent.change(box, { target: { value: 'something else' } });

      if (cancel === 'button') fireEvent.click(within(editor).getByText('Cancel'));
      else fireEvent.keyDown(box, { key: 'Escape' });
      expect(editor.classList.contains('hidden')).toBe(true);
      expect(box).toHaveValue('comment 0');
      expect(screen.getByRole('button', { name: 'Edit' })).toHaveFocus();
    })
  );
});

test('Escape only closes the suggestions while writing Korean, and not the editor', async () => {
  await renderPost([makeComment(0, true)]);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  const editor = screen.getByLabelText('Edit comment');
  const box = within(editor).getByRole('textbox');
  fireEvent.change(box, { target: { value: '안녕' } });

  fireEvent.keyDown(box, { key: 'Escape', isComposing: true });
  expect(editor).not.toHaveClass('hidden');
  expect(box).toHaveValue('안녕');

  fireEvent.keyDown(box, { key: 'Escape' });
  expect(editor).toHaveClass('hidden');
});

/** Like the API, which has `total` comments and sends this many at a time. */
const PAGE = 4;
const makePages = (total: number) => {
  const all = Array.from({ length: total }, (_, i) => makeComment(total - i, true));
  vi.mocked(fetchOlderComments)
    .mockReset()
    .mockImplementation(async (_, before) => all.filter(({ id }) => id < before).slice(0, PAGE));
  return all;
};
const more = () => screen.queryByRole('button', { name: 'Show more comments' });
const showMore = async () => {
  fireEvent.click(more()!);
  await act(async () => {});
};

test('Every comment shows up once and in order, whatever is added and deleted meanwhile', async () => {
  const action = fc.constantFrom('more', 'add', 'delete the last one');
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 14 }),
      fc.array(action, { maxLength: 5 }),
      async (total, actions) => {
        const all = makePages(total);
        await renderPost(all.slice(0, PAGE), 'USER', total);
        let shown = all.slice(0, PAGE);
        let next = PAGE;
        let added = 100;

        for (const action of [...actions, 'more', 'more', 'more', 'more']) {
          if (action === 'more') {
            // Never offers something that isn't there
            expect(more() !== null).toBe(next < total);
            if (!more()) continue;
            await showMore();
            shown = [...shown, ...all.slice(next, next + PAGE)];
            next += PAGE;
          } else if (action === 'add') {
            const comment = makeComment(added++, true);
            vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(comment));
            const box = screen.getByPlaceholderText('Add comment');
            fireEvent.change(box, { target: { value: comment.text } });
            fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
            await waitFor(() => expect(box).toHaveValue(''));
            shown = [comment, ...shown];
          } else if (shown.length > 0) {
            vi.mocked(deleteComment).mockResolvedValue({ id: user.id });
            fireEvent.click(screen.getAllByRole('button', { name: 'Delete' }).pop()!);
            const dialog = await screen.findByRole('dialog');
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
            shown = shown.slice(0, -1);
            // The comment goes away right after the dialog, and not at the same time
            await waitFor(() => {
              expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
              expect(shownComments()).toEqual(shown.map(({ text }) => text));
            });
          }
          expect(shownComments()).toEqual(shown.map(({ text }) => text));
        }
        expect(more()).toBeNull();
        expect(screen.queryByText('No comments yet.') !== null).toBe(shown.length === 0);
      }
    )
  );
});

test('More comments can be asked for again when they won’t load', async () => {
  const all = makePages(6);
  vi.mocked(fetchOlderComments).mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await renderPost(all.slice(0, PAGE), 'USER', 6);
  await showMore();
  expect(screen.getByRole('alert')).toHaveTextContent('More comments won’t load.');
  expect(shownComments()).toHaveLength(PAGE);

  const retry = screen.getByRole('button', { name: 'Try again' });
  retry.focus();
  fireEvent.click(retry);
  await waitFor(() => expect(shownComments()).toHaveLength(6));
  expect(retry).not.toBeInTheDocument();
  // Instead of the button, which is gone
  expect(document.activeElement).toHaveTextContent('comment 2');
});

test('Showing more continues at the first new comment, unless the focus is elsewhere', async () => {
  const all = makePages(12);
  await renderPost(all.slice(0, PAGE), 'USER', 12);
  more()!.focus();
  await showMore();
  expect(document.activeElement).toHaveAttribute('data-comment', '8');
  expect(document.activeElement).toHaveAccessibleName(`Comment by ${user.username}`);

  const box = screen.getByPlaceholderText('Add comment');
  box.focus();
  await showMore();
  expect(shownComments()).toHaveLength(12);
  expect(box).toHaveFocus();
});

test('Asks for more once, however often the button is clicked', async () => {
  const all = makePages(12);
  await renderPost(all.slice(0, PAGE), 'USER', 12);
  const button = more()!;
  for (let i = 0; i < 3; i++) fireEvent.click(button);
  await act(async () => {});
  expect(fetchOlderComments).toHaveBeenCalledExactlyOnceWith(meme.id, 9);
  expect(shownComments()).toHaveLength(2 * PAGE);
});

test('Writing a comment does not render the ones that are there', async () => {
  await renderPost([makeComment(1, false), makeComment(2, false)]);
  vi.mocked(Avatar).mockClear();
  const box = screen.getByPlaceholderText('Add comment');
  for (const value of ['a', 'ab', 'abc']) fireEvent.change(box, { target: { value } });
  expect(screen.getByText('3/640')).toBeInTheDocument();
  const rendered = vi.mocked(Avatar).mock.calls.map(([{ username }]) => username);
  expect(rendered).not.toContain(comment.user.username);
});

test('Says that a comment is posted', async () => {
  const success = vi.spyOn(toast, 'success');
  await renderPost([]);
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(makeComment(1, true)));
  fireEvent.change(screen.getByPlaceholderText('Add comment'), { target: { value: 'hi' } });
  fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
  await waitFor(() => expect(success).toHaveBeenCalledExactlyOnceWith('Your comment is posted.'));
});
