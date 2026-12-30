import { reportUser } from 'components/user/UserAPI';
import * as fc from 'fast-check';
import useReportUserStore from 'hooks/useReportUser';
import { MemoryRouter, Route, Routes } from 'react-router';
import { comment, meme } from 'utils/fixtures';
import { fireEvent, render, screen, waitFor, within } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import { fetchMeme } from '../MemeAPI';
import Post from '../Post';

vi.mock('../MemeAPI');
vi.mock('components/user/UserAPI');

const renderPost = (response: unknown, id = '80085') => {
  vi.mocked(fetchMeme).mockResolvedValue(response);
  render(
    <MemoryRouter initialEntries={[`/meme/${id}/title`]}>
      <Routes>
        <Route path="/meme/:memeid/:title" element={<Post />} />
      </Routes>
    </MemoryRouter>
  );
};

test.each([
  ['nothing, for a missing or removed post', {}],
  ['null', null],
  ['a 404', { statusCode: 404, message: 'Not Found' }],
])('Say that it doesn’t exist when the API responds with %s', async (_name, response) => {
  renderPost(response);
  expect(await screen.findByText('Meme not found')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

/** How browsers show the title of a tab. */
const tabTitle = (title: string) =>
  `${title} · kpoppop`.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');

test('Any other error can be tried again, and the tab is named after what came of it', async () => {
  const failure = fc.record(
    {
      statusCode: fc.integer({ min: 400, max: 599 }).filter((status) => status !== 404),
      message: fc.string(),
      error: fc.string(),
    },
    { requiredKeys: ['statusCode'] }
  );
  const missing = fc.constantFrom({}, null, { statusCode: 404, message: 'Not Found' });
  const found = fc.string({ minLength: 3 }).map((title) => ({ ...meme, title }));

  await fc.assert(
    fc.asyncProperty(
      fc.array(failure, { minLength: 1, maxLength: 3 }),
      fc.oneof(missing, found),
      async (failures, outcome) => {
        vi.mocked(fetchMeme).mockClear();
        // From the page before it
        document.title = 'Something else · kpoppop';
        renderPost(failures[0]);
        for (const response of [...failures.slice(1), outcome]) {
          const retry = await screen.findByRole('button', { name: 'Try again' });
          expect(screen.queryByText('Meme not found')).not.toBeInTheDocument();
          // Changes right after the page does
          await waitFor(() => expect(document.title).toBe(tabTitle('This meme won’t load')));

          vi.mocked(fetchMeme).mockResolvedValue(response);
          fireEvent.click(retry);
          expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
        }

        const isFound = !!outcome && 'title' in outcome;
        const title = isFound ? outcome.title : 'Meme not found';
        const heading = await screen.findByRole('heading', { level: 1 });
        expect(heading.textContent).toBe(title);
        // A meme can be called that too
        expect(screen.queryAllByRole('article')).toHaveLength(isFound ? 1 : 0);
        expect(vi.mocked(fetchMeme).mock.calls).toEqual([...failures, outcome].map(() => [80085]));
        await waitFor(() => expect(document.title).toBe(tabTitle(title)));
      }
    ),
    {
      // The title of the visit before this one was still there
      examples: [
        [[{ statusCode: 434, message: '', error: '!' }], {}],
        [[{ statusCode: 500 }], { ...meme, title: '하트가 뭐예요?' }],
        [[{ statusCode: 500 }], { ...meme, title: '\u00a0two  spaces ' }],
        [[{ statusCode: 500 }], { ...meme, title: 'Meme not found' }],
      ],
    }
  );
});

test.each(['abc', '0', '-1', '2147483648'])('No post can have the ID "%s"', async (id) => {
  renderPost({ statusCode: 500, message: 'Internal server error' }, id);
  expect(await screen.findByText('Meme not found')).toBeInTheDocument();
  expect(fetchMeme).not.toHaveBeenCalled();
});

test('A report is always about the commenter it was opened from', async () => {
  const person = fc.record({
    id: fc.integer({ min: 1 }),
    username: fc.stringMatching(/^[a-z0-9_]{3,12}$/),
  });
  // The first person is the author of the post, and may comment on it too
  const people = fc.uniqueArray(person, {
    minLength: 2,
    maxLength: 5,
    selector: ({ username }) => username,
  });
  const report = fc.record({ commenter: fc.nat(), send: fc.boolean() });

  await fc.assert(
    fc.asyncProperty(
      people,
      fc.boolean(),
      fc.array(report, { minLength: 1, maxLength: 4 }),
      async (people, authorComments, reports) => {
        vi.mocked(reportUser).mockResolvedValue({ message: 'Reported.' });
        const commenters = authorComments ? people : people.slice(1);
        renderPost({
          ...meme,
          author: people[0],
          comments: commenters.map((person, id) => ({
            ...comment,
            id,
            user: { ...comment.user, ...person },
          })),
        });
        const menus = await screen.findAllByRole('button', { name: /^More about the comment/ });

        for (const { commenter, send } of reports) {
          const index = commenter % commenters.length;
          const { id, username } = commenters[index];
          vi.mocked(reportUser).mockClear();

          if (!screen.queryByText(`Report @${username}`)) fireEvent.click(menus[index]);
          fireEvent.click(screen.getByText(`Report @${username}`));
          const description = await screen.findByLabelText('What’s wrong?');
          if (send) {
            fireEvent.change(description, { target: { value: 'spam' } });
            fireEvent.click(screen.getByText('Send report'));
            await screen.findByText('Reported.');
            expect(vi.mocked(reportUser).mock.calls).toEqual([[{ id, username }, 'spam']]);
            fireEvent.click(screen.getByRole('button', { name: 'Done' }));
          } else {
            fireEvent.click(
              within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })
            );
            expect(reportUser).not.toHaveBeenCalled();
          }
          await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        }
      }
    ),
    {
      plugins: [
        fc.afterEach(() => useReportUserStore.setState(useReportUserStore.getInitialState())),
      ],
    }
  );
});
