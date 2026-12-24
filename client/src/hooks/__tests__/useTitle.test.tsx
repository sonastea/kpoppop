import { renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import useTitle from '../useTitle';

test('The tab is named after the page', () => {
  const { rerender } = renderHook(({ title }) => useTitle(title), {
    initialProps: { title: 'Messages' as string | undefined },
  });
  expect(document.title).toBe('Messages · kpoppop');

  rerender({ title: undefined });
  expect(document.title).toBe('Messages · kpoppop');

  rerender({ title: '' });
  expect(document.title).toBe('kpoppop');
});
