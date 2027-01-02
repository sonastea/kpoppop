import type { MessageProps } from 'components/user/Messages';
import * as fc from 'fast-check';
import { render } from 'utils/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import css from '../../../index.css?raw';
import { bubbleClassName } from '../bubble';
import ConnectionBar from '../ConnectionBar';
import MessagesList from '../MessagesList';
import type { Pending } from '../usePendingMessages';

const ME = 1;

// jsdom doesn't have the CSS, so these go by the classes and what the theme says about them

describe('The bar about the connection', () => {
  type Color = number[];
  const themes = {
    light: css.match(/:root \{\s*color-scheme: light;[^}]*\}/)![0],
    dark: css.match(/\[data-theme='dark'\] \{[^}]*\}/)![0],
  };
  const colorOf = (name: string, theme: keyof typeof themes): Color => {
    const hex = themes[theme].match(new RegExp(`--${name}: #([0-9a-f]{6});`))?.[1];
    if (!hex) throw new Error(`There is no --${name} in the ${theme} theme`);
    return hex.match(/../g)!.map((part) => parseInt(part, 16));
  };
  /** Of WCAG, from 1 to 21. */
  const contrast = (a: Color, b: Color) => {
    const luminance = (color: Color) => {
      const [red, green, blue] = color.map((part) => {
        const value = part / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const [dark, light] = [luminance(a), luminance(b)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  };
  const classesOf = (element: Element) => (element.getAttribute('class') ?? '').split(/\s+/);

  /** What is behind something, from the page up to what it's in. */
  const backgroundOf = (element: Element, theme: keyof typeof themes, isHovered: boolean) => {
    const parents: Element[] = [];
    for (let at: Element | null = element; at; at = at.parentElement) parents.unshift(at);
    return parents.reduce(
      (behind, parent) => {
        const find = (prefix: string) =>
          classesOf(parent).find((name) => name.startsWith(`${prefix}bg-`));
        const name = (isHovered && find('hover:')) || find('');
        if (!name) return behind;
        const [, token, opacity = '100'] = name.match(/bg-([a-z-]+)(?:\/(\d+))?$/)!;
        const color = colorOf(token, theme);
        return color.map((part, i) => behind[i] + ((part - behind[i]) * Number(opacity)) / 100);
      },
      colorOf('page', theme)
    );
  };
  const textColorOf = (element: Element, theme: keyof typeof themes): Color => {
    for (let at: Element | null = element; at; at = at.parentElement) {
      const token = classesOf(at)
        .map((name) => name.match(/^text-([a-z-]+)$/)?.[1])
        .find((token) => token && css.includes(`--color-${token}:`));
      if (token) return colorOf(token, theme);
    }
    return colorOf('ink', theme);
  };

  test('can be read and stands out from the page, in both themes', async () => {
    const state = fc.record({ isOffline: fc.boolean(), isTrying: fc.boolean() });
    await fc.assert(
      fc.property(
        fc.array(state, { minLength: 1, maxLength: 5 }),
        fc.constantFrom('light' as const, 'dark' as const),
        fc.boolean(),
        (states, theme, isHovered) => {
          const bar = (props: (typeof states)[number]) => (
            <ConnectionBar {...props} isLive={!props.isOffline} onRetry={() => {}} />
          );
          const { container, rerender, unmount } = render(bar(states[0]));
          for (const state of states) rerender(bar(state));

          const shown = [...container.querySelectorAll('*')].filter(
            (element) =>
              element.tagName === 'svg' ||
              [...element.childNodes].some(({ nodeType }) => nodeType === Node.TEXT_NODE)
          );
          expect(shown.length).toBeGreaterThan(0);
          for (const element of shown) {
            const background = backgroundOf(element, theme, isHovered);
            expect(contrast(textColorOf(element, theme), background)).toBeGreaterThanOrEqual(4.5);
          }
          const surface = container.querySelector('.h-10')!;
          const background = backgroundOf(surface, theme, false);
          const page = colorOf('page', theme);
          const line = classesOf(surface)
            .map((name) => name.match(/^border-([a-z-]+)$/)?.[1])
            .find((token) => token && css.includes(`--color-${token}:`));
          // Either by itself, or with a line between them that can be told apart from both
          const edges = line
            ? [background, page].map((side) => contrast(colorOf(line, theme), side))
            : [contrast(background, page)];
          expect(Math.min(...edges)).toBeGreaterThanOrEqual(3);
          unmount();
        }
      )
    );
  });
});

const NOT_SAVED = new Map<number, number>();

const List = (props: {
  messages: MessageProps[];
  pending: Pending[];
  savedAs?: Map<number, number>;
}) => (
  <MessagesList
    savedAs={NOT_SAVED}
    {...props}
    userId={ME}
    isPartial={false}
    hasOlder={false}
    onLoadOlder={() => {}}
    name="user2"
    username="user2"
    isTyping={false}
    onRetry={() => {}}
    onDiscard={() => {}}
    onFollow={() => {}}
  />
);

describe('The bubbles of messages', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 0, 2, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('have the same shape whether they were sent or not', async () => {
    await fc.assert(
      fc.property(fc.string(), fc.boolean(), (text, isContinued) => {
        const shapeOf = (hasFailed: boolean) =>
          bubbleClassName({ text, isMine: true, isContinued, hasFailed })
            .split(/\s+/)
            // An outline has corners of its own, which don't have to be those of the background
            .filter((name) =>
              /^(rounded|border$|border-\d|outline|-outline|p[xytblr]?-)/.test(name)
            );
        expect(shapeOf(true)).toEqual(shapeOf(false));
      })
    );
  });

  test('only join the one before it when that is from the same person, with nothing in between', async () => {
    const said = fc.record({
      isMine: fc.boolean(),
      read: fc.boolean(),
      isEmoji: fc.boolean(),
      minutes: fc.constantFrom(1, 1, 1, 90),
    });
    const waiting = fc.record({
      status: fc.constantFrom('sending' as const, 'checking' as const, 'failed' as const),
      isRetry: fc.boolean(),
      isEmoji: fc.boolean(),
    });
    await fc.assert(
      fc.property(
        fc.array(said, { maxLength: 6 }),
        fc.array(waiting, { maxLength: 4 }),
        (said, waiting) => {
          let time = Date.now();
          const messages = said
            .map(({ isMine, read, minutes, isEmoji }, index) => {
              time -= minutes * 60_000;
              const [from, to] = isMine ? [ME, 2] : [2, ME];
              const createdAt = new Date(time).toISOString();
              const id = said.length - index;
              const content = isEmoji ? '💖' : `message ${id}`;
              return { id, convid: 'c2', from, to, content, createdAt, fromSelf: false, read };
            })
            .reverse() as MessageProps[];
          const pending = waiting.map(
            ({ isEmoji, ...message }, id): Pending => ({
              ...message,
              ...{
                id,
                to: 2,
                convid: 'c2',
                content: isEmoji ? '💖' : `waiting ${id}`,
                sentAt: 0,
                clientId: `${id}`,
                isSent: true,
              },
            })
          );
          const { container, unmount } = render(<List messages={messages} pending={pending} />);
          const rows = [
            ...container.querySelectorAll('li:has(.max-w-\\[min\\(85\\%\\,34rem\\)\\])'),
          ].map((row) => {
            const bubble = row.querySelector('[class*="rounded-[1.25rem]"]');
            return {
              isMine: row.classList.contains('flex-row-reverse'),
              // Only emoji don't have one
              hasBubble: !!bubble,
              isJoined: /rounded-t[lr]-photocard/.test(bubble?.className ?? ''),
              // When it was, whether they've seen it, or how sending it goes
              hasTextBelow: row.querySelector('.flex-col')!.childElementCount > 1,
            };
          });
          expect(rows).toHaveLength(messages.length + pending.length);
          expect(rows.map(({ isJoined }) => isJoined)).toEqual(
            rows.map(({ isMine, hasBubble }, index) => {
              const before = rows[index - 1];
              return (
                hasBubble && !!before?.hasBubble && before.isMine === isMine && !before.hasTextBelow
              );
            })
          );
          unmount();
        }
      ),
      // Few of them have one that was seen in the middle
      { numRuns: 300 }
    );
  });

  test('only the ones that were sending continue from that, wherever they end up', async () => {
    const outcome = fc.record({
      becomes: fc.constantFrom('saved' as const, 'deleted' as const, 'waiting' as const),
      replies: fc.nat(2),
    });
    await fc.assert(
      fc.property(
        fc.nat(3),
        fc.array(outcome, { minLength: 1, maxLength: 4 }),
        (older, outcomes) => {
          const say = (id: number, from: number, content: string, turn: number): MessageProps => {
            // So far apart that all of them say when they were
            const createdAt = new Date(2024, 0, 1, 0, turn * 90).toISOString();
            const to = from === ME ? 2 : ME;
            return { id, convid: 'c2', from, to, content, createdAt, fromSelf: false, read: false };
          };
          const before = Array.from({ length: older }, (_, i) => say(i + 1, ME, 'same', i));
          const pending = outcomes.map(
            (_, id): Pending => ({
              ...{ id, to: 2, convid: 'c2', content: 'same' },
              ...{ sentAt: performance.now(), status: 'sending', isSent: true, clientId: `${id}` },
            })
          );
          const savedAs = new Map<number, number>();
          const after = [...before];
          const add = (from: number, content: string) =>
            after.push(say(after.length + 1, from, content, after.length));
          for (const [index, { becomes, replies }] of outcomes.entries()) {
            if (becomes === 'saved') savedAs.set(index, add(ME, 'same'));
            for (let i = 0; i < replies; i++) add(2, 'same');
          }
          const waiting = pending.filter((_, i) => outcomes[i].becomes === 'waiting');

          const { container, rerender, unmount } = render(
            <List messages={before} pending={pending} />
          );
          rerender(<List messages={after} pending={waiting} savedAs={savedAs} />);
          const rows = [...container.querySelectorAll('li:has(.text-xs)')].slice(0, after.length);
          const isConfirmed = after.map(({ from }, index) => index >= older && from === ME);
          expect(
            rows.map((row) => !!row.querySelector('.text-xs > .animate-fade:not(:has(img))'))
          ).toEqual(isConfirmed);
          if (isConfirmed.includes(true))
            expect(rows.map((row) => !!row.querySelector('.animate-bubble'))).toEqual(isConfirmed);
          unmount();
        }
      ),
      { numRuns: 100 }
    );
  });

  test('say when they were sent once, and not as if that is new each time', () => {
    const saved = (id: number): MessageProps => {
      const createdAt = new Date(Date.now()).toISOString();
      const read = false;
      return { id, convid: 'c2', from: ME, to: 2, content: 'a', createdAt, fromSelf: false, read };
    };
    const waiting = (id: number): Pending => ({
      ...{ id, to: 2, convid: 'c2', content: 'a' },
      ...{ sentAt: performance.now(), status: 'failed', isSent: true, clientId: `${id}` },
    });
    const { container, rerender } = render(<List messages={[]} pending={[waiting(0)]} />);
    const fades = () => container.querySelectorAll('.flex-col > .text-xs > .animate-fade').length;
    const messages = [saved(1)];
    rerender(<List messages={messages} pending={[]} savedAs={new Map([[0, 1]])} />);
    expect(fades()).toBe(1);
    rerender(<List messages={messages} pending={[waiting(1)]} />);
    rerender(<List messages={messages} pending={[]} />);
    expect(container.querySelectorAll('.flex-col > .text-xs')).toHaveLength(1);
    expect(fades()).toBe(0);
  });

  test('only the one that was sending continues from that, when others say the same', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 5 }),
        fc.boolean(),
        (areFromHere, fromSelf) => {
          const ids = areFromHere.map((_, index) => index + 1);
          const messages = ids.map((id): MessageProps => {
            // So far apart that all of them say when they were
            const createdAt = new Date(2024, 0, 1, 0, id * 90).toISOString();
            const to = fromSelf ? ME : 2;
            return {
              id,
              convid: 'c',
              from: ME,
              to,
              content: 'a',
              createdAt,
              fromSelf,
              read: false,
            };
          });
          const fromHere = ids.filter((_, index) => areFromHere[index]);
          const pending = fromHere.map(
            (_, id): Pending => ({
              ...{ id, to: fromSelf ? ME : 2, convid: 'c', content: 'a' },
              ...{ sentAt: performance.now(), status: 'sending', isSent: true, clientId: `${id}` },
            })
          );
          const savedAs = new Map(fromHere.map((id, index) => [index, id]));

          const view = render(<List messages={[]} pending={pending} savedAs={savedAs} />);
          const animate = vi.spyOn(Element.prototype, 'animate').mockClear();
          view.rerender(<List messages={messages} pending={[]} savedAs={savedAs} />);
          const rows = [...view.container.querySelectorAll('li:has(.text-xs)')];
          expect(
            rows.map((row) => !!row.querySelector('.flex-col > .text-xs > .animate-fade'))
          ).toEqual(areFromHere);
          // Notes to yourself also go to the other side
          const moved = rows.map((row) =>
            animate.mock.contexts.some(
              (element) => row !== element && row.contains(element as Node)
            )
          );
          expect(moved).toEqual(areFromHere.map((isFromHere) => fromSelf && isFromHere));
          view.unmount();
        }
      ),
      { numRuns: 100 }
    );
  });

  test('look the same while the ones before them are not shown yet', async () => {
    // Scrolled down, as the older ones show up when somebody gets close to them
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(5000);
    const said = fc.record({ isMine: fc.boolean(), minutes: fc.constantFrom(1, 1, 1, 90, 1500) });
    await fc.assert(
      fc.property(fc.array(said, { minLength: 51, maxLength: 60 }), (said) => {
        let time = Date.UTC(2024, 0, 1);
        const messages = said.map(({ isMine, minutes }, index): MessageProps => {
          time += minutes * 60_000;
          const [from, to] = isMine ? [ME, 2] : [2, ME];
          const createdAt = new Date(time).toISOString();
          const content = `message ${index}`;
          const [id, fromSelf, read] = [index + 1, false, false];
          return { id, convid: 'c2', from, to, content, createdAt, fromSelf, read };
        });
        const rowsOf = (messages: MessageProps[]) => {
          const { container, unmount } = render(<List messages={messages} pending={[]} />);
          const rows = [...container.querySelectorAll('li:has(.flex-col)')].map(
            (row) => row.outerHTML
          );
          unmount();
          return rows;
        };
        const rows = rowsOf(messages);
        expect(rows).toHaveLength(50);
        expect(rows).toEqual(rowsOf(messages.slice(-50)));
      })
    );
  });
});
