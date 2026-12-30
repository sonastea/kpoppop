import { expect, test } from 'vitest';
import { isOnlyEmoji } from '../bubble';

test.each(['😭', '😭😭😭', '❤️', '👩‍👩‍👧', '👍🏽 🇰🇷', ' 💖 '])('%s is only emoji', (text) => {
  expect(isOnlyEmoji(text)).toBe(true);
});

test.each(['', ' ', '2:14', '1', '#', '😭😭😭😭', 'omg 😭', '😭!'])('"%s" is not', (text) => {
  expect(isOnlyEmoji(text)).toBe(false);
});
