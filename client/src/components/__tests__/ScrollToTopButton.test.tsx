import ScrollToTopButton from 'components/button/ScrollToTopButton';
import { act, fireEvent, render, screen } from 'utils/test-utils';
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

test('Scrolling up without the button keeps the focus on the page', () => {
  const scrollTo = (y: number) =>
    act(() => {
      vi.stubGlobal('scrollY', y);
      fireEvent.scroll(document);
    });
  render(
    <main id="main" tabIndex={-1}>
      <ScrollToTopButton />
    </main>
  );
  scrollTo(5000);
  const button = screen.getByLabelText('Scroll to top');
  expect(button).not.toHaveAttribute('inert');
  button.focus();
  scrollTo(4000);
  expect(button).toHaveFocus();
  scrollTo(0);
  expect(screen.getByRole('main')).toHaveFocus();
  vi.unstubAllGlobals();
});
