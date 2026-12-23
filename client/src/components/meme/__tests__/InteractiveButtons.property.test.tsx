import * as fc from 'fast-check';
import { toast } from 'react-toastify/unstyled';
import { forbidden } from 'utils/fixtures';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import InteractiveButtons from '../InteractiveButtons';
import { likeMeme, unlikeMeme } from '../MemeAPI';

vi.mock('../MemeAPI');

test('Every like and unlike either changes the count or shows an error', async () => {
  const rejected = fc.constantFrom(
    forbidden,
    { statusCode: 500, message: 'Internal server error' },
    { LikeMeme: { error: 'Nope' }, UnlikeMeme: { error: 'Nope' } },
    { Unlikememe: { error: 'Nope' } }, // How the API spells it when unliking fails
    {}
  );
  const response = fc.oneof(fc.constant({ LikeMeme: true, UnlikeMeme: true }), rejected);
  const error = vi.spyOn(toast, 'error');
  const warning = vi.spyOn(toast, 'warning');

  await fc.assert(
    fc.asyncProperty(
      fc.boolean(),
      fc.integer({ min: 1, max: 900 }),
      fc.array(response, { minLength: 1, maxLength: 6 }),
      async (initiallyLiked, initialLikes, responses) => {
        let liked = initiallyLiked;
        let likes = initialLikes;
        render(
          <InteractiveButtons memeId={1} memeTitle="t" liked={liked} comments={0} likes={likes} />
        );
        const button = screen.getByRole('button', { name: 'like' });

        for (const response of responses) {
          error.mockClear();
          warning.mockClear();
          vi.mocked(likeMeme).mockResolvedValue(response);
          vi.mocked(unlikeMeme).mockResolvedValue(response);
          await act(async () => void fireEvent.click(button));

          const accepted = 'LikeMeme' in response && response.LikeMeme === true;
          if (accepted) {
            likes += liked ? -1 : 1;
            liked = !liked;
          }
          expect(button).toHaveTextContent(new RegExp(`^${likes}$`));
          expect(button.querySelectorAll('.liked')).toHaveLength(liked ? 1 : 0);
          const loggedOut = response === forbidden;
          expect(warning).toHaveBeenCalledTimes(loggedOut ? 1 : 0);
          expect(error).toHaveBeenCalledTimes(accepted || loggedOut ? 0 : 1);
        }
      }
    )
  );
});
