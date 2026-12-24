import { MemoryRouter } from 'react-router';
import { render, screen } from 'utils/test-utils';
import { expect, test } from 'vitest';
import Notice, { NotFound } from '../Notice';

test('A missing page leads back home', () => {
  render(<NotFound />, { wrapper: MemoryRouter });
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('This page doesn’t exist');
  expect(screen.getByRole('link')).toHaveAttribute('href', '/');
});

test('Other actions replace the link home', () => {
  render(
    <Notice title="Log in first">
      <a href="/login">Login</a>
    </Notice>,
    { wrapper: MemoryRouter }
  );
  expect(screen.getByRole('link')).toHaveAttribute('href', '/login');
});
