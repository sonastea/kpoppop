import * as fc from 'fast-check';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import { findUserIfExists } from '../MessagesAPI';
import NewConversation from '../NewConversation';

vi.mock('../MessagesAPI');

type Outcome = 'found' | 'missing' | 'failed';

test('Only the last name that was asked for opens a conversation, however long the others take', async () => {
  const search = fc.record({
    outcome: fc.constantFrom<Outcome>('found', 'missing', 'failed'),
    /** Which one responds first. */
    speed: fc.nat(),
  });

  await fc.assert(
    fc.asyncProperty(
      fc.array(search, { minLength: 1, maxLength: 4 }),
      fc.constantFrom('waits', 'types another name', 'cancels'),
      async (searches, then) => {
        const setRecipient = vi.fn();
        const { unmount } = render(
          <NewConversation isOpen setDrafting={vi.fn()} setRecipient={setRecipient} />
        );
        const type = (value: string) =>
          fireEvent.change(screen.getByLabelText('Username'), { target: { value } });

        const responses = searches.map(({ outcome, speed }, id) => {
          let respond = () => {};
          vi.mocked(findUserIfExists).mockReturnValueOnce(
            new Promise((resolve, reject) => {
              respond = () => {
                if (outcome === 'found') resolve({ id: id + 1, username: `user${id}` });
                else if (outcome === 'missing') resolve({ errors: { User: 'Not found' } });
                else reject(new TypeError('Failed to fetch'));
              };
            })
          );
          type(`user${id}`);
          fireEvent.click(screen.getByRole('button', { name: 'Start' }));
          expect(findUserIfExists).toHaveBeenLastCalledWith(`user${id}`);
          expect(screen.getByRole('button', { name: 'Start' })).toHaveAttribute(
            'aria-busy',
            'true'
          );
          return { speed, respond };
        });
        if (then === 'types another name') type('somebody else');
        if (then === 'cancels') unmount();
        for (const { respond } of responses.sort((a, b) => a.speed - b.speed))
          await act(async () => respond());

        const id = searches.length - 1;
        const outcome = then === 'waits' ? searches[id].outcome : undefined;
        expect(setRecipient.mock.calls).toEqual(
          outcome === 'found' ? [[{ id: id + 1, username: `user${id}` }]] : []
        );
        if (then === 'cancels') return;
        expect(screen.getByRole('button', { name: 'Start' })).toHaveAttribute('aria-busy', 'false');
        const says = {
          found: '',
          missing: 'Nobody has that username.',
          failed: 'Unable to look for them. Please try again.',
        };
        expect(screen.getByRole('alert').textContent).toBe(outcome ? says[outcome] : '');
      }
    )
  );
});

test('Enter only picks a suggestion while writing Korean, and doesn’t search yet', async () => {
  vi.mocked(findUserIfExists).mockReset().mockResolvedValue({ id: 1, username: '트와이스' });
  const setRecipient = vi.fn();
  render(<NewConversation isOpen setDrafting={vi.fn()} setRecipient={setRecipient} />);
  const box = screen.getByLabelText('Username');
  fireEvent.change(box, { target: { value: '트와이스' } });

  fireEvent.keyDown(box, { key: 'Enter', isComposing: true });
  expect(findUserIfExists).not.toHaveBeenCalled();

  await act(async () => fireEvent.keyDown(box, { key: 'Enter' }));
  expect(setRecipient).toHaveBeenCalledOnce();
});
