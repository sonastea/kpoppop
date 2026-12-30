import { createLocalLinkedUser, linkedDiscord } from 'components/auth/DiscordAPI';
import useUploadMeme from 'components/meme/hooks/useUploadMeme';
import { identifyImage } from 'components/meme/IdentifyImage';
import { submitMeme } from 'components/meme/MemeAPI';
import UploadMeme from 'components/meme/UploadMeme';
import * as fc from 'fast-check';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { forbidden } from 'utils/fixtures';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import EditProfile from '../EditProfile';
import Register from '../Register';
import RegisterRedirect from '../RegisterRedirect';
import { fetchUser, fetchUserSettings, updateProfile } from '../UserAPI';

vi.mock('../UserAPI');
vi.mock('components/auth/DiscordAPI');
vi.mock('components/meme/MemeAPI');
vi.mock('components/meme/IdentifyImage');
vi.mock('react-google-recaptcha', () => ({
  default: ({ onChange }: { onChange: (token: string) => void }) => (
    <button type="button" onClick={() => onChange('solved')}>
      I’m not a robot
    </button>
  ),
}));

/** The pages that open, by what opened them. jsdom can't do that. */
let opened: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('location', {
    pathname: '/',
    set href(path: string) {
      opened.push(path);
    },
    assign: (path: string) => opened.push(path),
    reload: () => opened.push('the same page'),
  });
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const later = <T,>(response: T, ms: number) =>
  new Promise<T>((resolve) => setTimeout(resolve, ms, response));

type Page = {
  ui: ReactNode;
  /** Before it's rendered. */
  prepare?: () => void;
  /** Sends the form, which the API responds to after so many milliseconds. */
  submit: (ms: number) => Promise<void>;
  /** How long it says that it worked. */
  delay: number;
  opens: string;
  /** When somebody went to another page before that. */
  opensAfterLeaving?: string;
};

const pages: Record<string, Page> = {
  Register: {
    ui: <Register />,
    delay: 2000,
    opens: '/login',
    submit: async (ms) => {
      vi.spyOn(globalThis, 'fetch')
        .mockReset()
        .mockImplementation(() => later(Response.json({ id: 1 }, { status: 201 }), ms));
      type('Username', 'korra');
      type('Email', 'korra@example.com');
      type('Password', 'password');
      type('Confirm password', 'password');
      fireEvent.click(screen.getByText('I’m not a robot'));
      fireEvent.click(screen.getByRole('button', { name: 'Register' }));
      await wait(0);
      expect(fetch).toHaveBeenCalledOnce();
    },
  },
  RegisterRedirect: {
    ui: <RegisterRedirect />,
    delay: 2000,
    opens: '/',
    // They have a username now, which the page only knows after loading it
    opensAfterLeaving: 'the same page',
    submit: async (ms) => {
      vi.mocked(createLocalLinkedUser)
        .mockReset()
        .mockImplementation(() => later({ userId: 1 }, ms));
      type('Username', 'korra');
      type('Email', 'korra@example.com');
      fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
      await wait(0);
      expect(createLocalLinkedUser).toHaveBeenCalledOnce();
    },
  },
  'RegisterRedirect with an account': {
    ui: <RegisterRedirect />,
    delay: 1000,
    opens: '/',
    prepare: () => vi.mocked(linkedDiscord).mockResolvedValueOnce({ statusCode: 500 }),
    submit: async (ms) => {
      vi.mocked(linkedDiscord).mockImplementationOnce(() => later({ linked: true }, ms));
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await wait(0);
    },
  },
  EditProfile: {
    ui: <EditProfile />,
    delay: 1000,
    opens: 'the same page',
    submit: async (ms) => {
      vi.mocked(updateProfile)
        .mockReset()
        .mockImplementation(() => later({ id: 1 }, ms));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(updateProfile).toHaveBeenCalledOnce();
    },
  },
  UploadMeme: {
    ui: <UploadMeme />,
    delay: 1500,
    opens: 'the same page',
    submit: async (ms) => {
      vi.mocked(submitMeme)
        .mockReset()
        .mockImplementation(() => later(Response.json({ id: 1 }, { status: 201 }), ms));
      const files = [new File(['x'], 'photo.gif', { type: 'image/gif' })];
      fireEvent.input(document.querySelector('input[type=file]')!, { target: { files } });
      await act(() => vi.dynamicImportSettled());
      expect(screen.queryByText('Checking your photo…')).not.toBeInTheDocument();
      type('Title', 'A nice picture');
      fireEvent.submit(document.querySelector('form')!);
      await wait(0);
      expect(submitMeme).toHaveBeenCalledOnce();
    },
  },
};

test.each(Object.entries(pages))(
  '%s only opens the next page for who is still there',
  async (_name, { ui, prepare, submit, delay, opens, opensAfterLeaving }) => {
    vi.mocked(fetchUserSettings).mockResolvedValue({ id: 1, username: 'korra' });
    vi.mocked(fetchUser).mockResolvedValue({ _count: { memes: 1, likedMemes: 1 } });
    vi.mocked(linkedDiscord).mockResolvedValue({ email: 'korra@example.com' });
    vi.mocked(identifyImage).mockResolvedValue({ className: 'Neutral', probability: 1 });

    const response = fc.integer({ min: 1, max: 5000 });
    // Around when it responds and when the next page opens, or never
    const leaving = fc.option(fc.integer({ min: -3000, max: 3000 }));

    await fc.assert(
      fc.asyncProperty(response, leaving, async (response, leaving) => {
        const opensAt = response + delay;
        const leavesAt = leaving === null ? Infinity : Math.max(0, response + leaving);
        fc.pre(leavesAt !== opensAt);

        opened = [];
        prepare?.();
        useUploadMeme.setState({ showUploadMeme: true });
        const { unmount } = render(<MemoryRouter>{ui}</MemoryRouter>);
        await wait(100);
        await submit(response);

        if (leavesAt < opensAt) {
          await wait(leavesAt);
          unmount();
          await wait(opensAt - leavesAt);
          expect(opened).toEqual(opensAfterLeaving ? [opensAfterLeaving] : []);
        } else {
          await wait(opensAt - 1);
          expect(opened).toEqual([]);
          await wait(1);
          expect(opened).toEqual([opens]);
        }
      }),
      {
        examples: [
          [1000, null],
          // Before the API responds, and after
          [1000, -500],
          [1000, 500],
        ],
      }
    );
  }
);

const Path = () => <p data-testid="path">{useLocation().pathname}</p>;

test.each([
  ['EditProfile', <EditProfile />, fetchUserSettings, '/login'],
  ['RegisterRedirect', <RegisterRedirect />, linkedDiscord, '/'],
])(
  '%s only sends a guest to another page when they are still there',
  async (_name, ui, api, sendsTo) => {
    const time = fc.integer({ min: 1, max: 5000 });

    await fc.assert(
      fc.asyncProperty(time, fc.option(time), async (response, leavesAt) => {
        fc.pre(response !== leavesAt);
        opened = [];
        vi.mocked(api)
          .mockReset()
          .mockImplementation(() => later(forbidden, response));
        const page = (ui: ReactNode) => (
          <MemoryRouter initialEntries={['/this/page']}>
            {ui}
            <Path />
          </MemoryRouter>
        );
        const { rerender } = render(page(ui));
        await wait(leavesAt ?? 0);
        if (leavesAt !== null) rerender(page(null));
        await wait(10000);

        // One loads the page, the other one doesn't have to
        const path = opened[0] ?? screen.getByTestId('path').textContent;
        expect(path).toBe(leavesAt === null || response < leavesAt ? sendsTo : '/this/page');
        expect(opened.length).toBeLessThanOrEqual(1);
      }),
      { examples: [[1000, 500]] }
    );
  }
);
