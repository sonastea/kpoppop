import ScrollToTopButton from 'components/button/ScrollToTopButton';
import { fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';

test('The keyboard continues from the top as well', () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  render(
    <main id="main" tabIndex={-1}>
      <ScrollToTopButton />
    </main>
  );
  const button = screen.getByLabelText('Scroll to top');
  button.focus();
  fireEvent.click(button);

  expect(screen.getByRole('main')).toHaveFocus();
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
});
