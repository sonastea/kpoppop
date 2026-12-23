import ReportCommentModal from 'components/user/ReportCommentModal';
import ReportUserModal from 'components/user/ReportUserModal';
import { reportComment, reportUser } from 'components/user/UserAPI';
import * as fc from 'fast-check';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import { toast } from 'react-toastify/unstyled';
import { forbidden } from 'utils/fixtures';
import { act, fireEvent, render, screen, within } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useReportMemeStore from '../hooks/useReportMeme';
import { reportMeme } from '../MemeAPI';
import ReportMemeModal from '../ReportMemeModal';

vi.mock('../MemeAPI');
vi.mock('components/user/UserAPI');

const modals = {
  meme: {
    Modal: ReportMemeModal,
    api: reportMeme,
    open: (id: number) => useReportMemeStore.getState().reportingMeme(id),
  },
  comment: {
    Modal: ReportCommentModal,
    api: reportComment,
    open: (id: number) => useReportCommentStore.getState().reportingComment(id),
  },
  user: {
    Modal: ReportUserModal,
    api: reportUser,
    open: (id: number) => useReportUserStore.getState().reportingUser({ id, username: `${id}` }),
  },
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const description = () =>
  screen.queryByPlaceholderText<HTMLTextAreaElement>('Description of the report');

test.each(Object.entries(modals))(
  'The %s report modal is only open between opening and closing it',
  async (_name, { Modal, api, open }) => {
    const error = vi.spyOn(toast, 'error');
    const report = fc.record({
      loggedIn: fc.boolean(),
      closeBefore: fc.constantFrom('sending', 'response', 'later', 'later'),
      reading: fc.integer({ min: 0, max: 8000 }),
      pause: fc.integer({ min: 0, max: 9000 }),
    });

    await fc.assert(
      fc.asyncProperty(fc.array(report, { minLength: 1, maxLength: 4 }), async (reports) => {
        render(<Modal />);
        const close = async () => {
          fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button')[0]);
          await wait(50);
        };

        for (const [index, { loggedIn, closeBefore, reading, pause }] of reports.entries()) {
          error.mockClear();
          act(() => open(index + 1));
          await wait(50);
          // Nothing is left over from the last report
          expect(description()).toHaveValue('');

          fireEvent.change(description()!, { target: { value: 'spam' } });
          if (closeBefore !== 'sending') {
            const response = loggedIn ? { message: 'Reported.' } : forbidden;
            vi.mocked(api).mockImplementation(
              () => new Promise((resolve) => setTimeout(() => resolve(response), 500))
            );
            fireEvent.click(screen.getByText('Report'));
            await wait(100);
            if (closeBefore === 'later') {
              await wait(1000);
              expect(error).toHaveBeenCalledTimes(loggedIn ? 0 : 1);
              await wait(reading);
              expect(screen.queryAllByText('Reported.')).toHaveLength(loggedIn ? 1 : 0);
            }
          }
          if (closeBefore !== 'later' || loggedIn) await close();
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
          await wait(pause);
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        }

        await wait(20000);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      }),
      {
        // The first report would have closed the second one 10 seconds after it was sent
        examples: [
          [
            [
              { loggedIn: true, closeBefore: 'later', reading: 0, pause: 3000 },
              { loggedIn: true, closeBefore: 'later', reading: 8000, pause: 0 },
            ],
          ],
        ],
        plugins: [
          fc.afterEach(() => {
            useReportMemeStore.setState(useReportMemeStore.getInitialState());
            useReportCommentStore.setState(useReportCommentStore.getInitialState());
            useReportUserStore.setState(useReportUserStore.getInitialState());
          }),
        ],
      }
    );
  }
);
