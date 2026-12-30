import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useReorderMotion from '../useReorderMotion';

const HEIGHT = 50;

const List = ({ keys }: { keys: string[] }) => {
  const ref = useRef<HTMLUListElement>(null);
  useReorderMotion(ref, keys);
  return (
    <ul ref={ref}>
      {keys.map((key) => (
        <li key={key}>{key}</li>
      ))}
    </ul>
  );
};

const animate = vi.fn();
/** What moved since the last time, and from how far. */
const moves = () => {
  const moved = animate.mock.contexts.map((element, index) => [
    (element as HTMLElement).textContent,
    animate.mock.calls[index][0][0].transform,
  ]);
  animate.mockClear();
  return moved;
};

beforeEach(() => {
  animate.mockClear();
  vi.spyOn(Element.prototype, 'animate').mockImplementation(animate);
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEIGHT);
  // Three of them fit
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(3 * HEIGHT);
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('Only what moved and can be seen slides to its new place', () => {
  const { rerender } = render(<List keys={['a', 'b', 'c', 'd', 'e']} />);
  expect(moves()).toEqual([]);

  rerender(<List keys={['b', 'a', 'c', 'd', 'e']} />);
  expect(moves()).toEqual([
    ['b', 'translateY(50px)'],
    ['a', 'translateY(-50px)'],
  ]);

  rerender(<List keys={['e', 'b', 'a', 'c', 'd']} />);
  expect(moves()).toEqual([
    ['e', 'translateY(200px)'],
    ['b', 'translateY(-50px)'],
    ['a', 'translateY(-50px)'],
  ]);

  // A message in the one that is already at the top
  rerender(<List keys={['e', 'b', 'a', 'c', 'd']} />);
  expect(moves()).toEqual([]);
});

test('Makes room for a new one, which animates itself', () => {
  const { rerender } = render(<List keys={['a', 'b']} />);
  rerender(<List keys={['new', 'a', 'b']} />);
  expect(moves()).toEqual([
    ['a', 'translateY(-50px)'],
    ['b', 'translateY(-50px)'],
  ]);
  rerender(<List keys={[]} />);
  expect(moves()).toEqual([]);
});

test('Nothing slides with reduced motion', () => {
  vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
  const { rerender } = render(<List keys={['a', 'b']} />);
  rerender(<List keys={['b', 'a']} />);
  expect(moves()).toEqual([]);
});
