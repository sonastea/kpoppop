import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from 'utils/test-utils';
import { expect, test } from 'vitest';

test.each(['Escape', 'Close'])(
  'The first window of a visit gives the focus back: %s',
  async (how) => {
    render(<button>Like</button>);
    screen.getByRole('button').focus();

    // Windows are downloaded when somebody needs one, after what opened it already had the focus
    const { default: Modal } = await import('components/Modal');
    const props = { sheet: true, title: 'Log in', onClose: () => rerender(false) };
    const view = render(
      <Modal open {...props}>
        Form
      </Modal>
    );
    const rerender = (open: boolean) =>
      view.rerender(
        <Modal open={open} {...props}>
          Form
        </Modal>
      );
    await waitFor(() => expect(screen.getByRole('dialog')).toContainElement(focused()));

    if (how === 'Escape') await userEvent.keyboard('{Escape}');
    else {
      screen.getByRole('button', { name: 'Close' }).focus();
      await userEvent.keyboard('{Enter}');
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Like' })).toHaveFocus();
  }
);

const focused = () => document.activeElement as HTMLElement;
