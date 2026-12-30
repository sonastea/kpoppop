import ReportCommentModal from 'components/user/ReportCommentModal';
import ReportUserModal from 'components/user/ReportUserModal';
import { reportComment, reportUser } from 'components/user/UserAPI';
import * as fc from 'fast-check';
import useLoginPrompt from 'hooks/useLoginPrompt';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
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

/** Until it has faded out. */
const CLOSING = 300;

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const description = () => screen.queryByLabelText<HTMLTextAreaElement>('What’s wrong?');

test.each(Object.entries(modals))(
  'The %s report modal is only open between opening and closing it',
  async (_name, { Modal, api, open }) => {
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
          await wait(CLOSING);
        };

        for (const [index, { loggedIn, closeBefore, reading, pause }] of reports.entries()) {
          useLoginPrompt.getState().ask(null);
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
            fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
            await wait(100);
            if (closeBefore === 'later') {
              await wait(1000);
              expect(useLoginPrompt.getState().prompt !== null).toBe(!loggedIn);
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

test.each(Object.entries(modals))(
  'A %s report asks to log in, but not once it was cancelled',
  async (_name, { Modal, api, open }) => {
    // It takes a moment to fade out
    const cancel = fc.integer({ min: 0, max: 500 });
    const response = fc.integer({ min: -100, max: 400 });

    await fc.assert(
      fc.asyncProperty(cancel, response, async (cancel, after) => {
        const response = cancel + after;
        fc.pre(response > 0 && after !== 0);
        useLoginPrompt.getState().ask(null);
        render(<Modal />);
        act(() => open(1));
        await wait(50);
        fireEvent.change(description()!, { target: { value: 'spam' } });
        vi.mocked(api).mockImplementation(
          () => new Promise((resolve) => setTimeout(resolve, response, forbidden))
        );
        fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
        await wait(cancel);
        const button = screen.queryByRole('button', { name: 'Cancel' });
        if (button) fireEvent.click(button);
        await wait(1000);

        expect(api).toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(useLoginPrompt.getState().prompt !== null).toBe(response < cancel);
      }),
      {
        // While it fades out
        examples: [[100, 10]],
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

test.each(Object.entries(modals))(
  'A %s report that fails can be sent again, without writing it again',
  async (_name, { Modal, api, open }) => {
    render(<Modal />);
    act(() => open(1));
    await wait(50);
    fireEvent.change(description()!, { target: { value: 'spam' } });
    const send = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }));
      await wait(50);
    };

    // What the API responds with when it doesn't save the report, and when it can't be reached
    vi.mocked(api).mockResolvedValueOnce({ statusCode: 400, message: 'Error processing' });
    await send();
    expect(screen.getByRole('alert')).toHaveTextContent('Your report wasn’t sent');
    vi.mocked(api).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await send();
    expect(screen.getByRole('alert')).toHaveTextContent('Your report wasn’t sent');
    expect(description()).toHaveValue('spam');
    expect(screen.queryByText(/^Thanks/)).not.toBeInTheDocument();

    vi.mocked(api).mockResolvedValueOnce({ message: 'Reported.' });
    await send();
    expect(screen.getByRole('status')).toHaveTextContent('Reported.');
  }
);
