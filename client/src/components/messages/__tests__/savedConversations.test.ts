import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  flushConversations,
  forgetConversations,
  getSavedConversations,
  getUnsent,
  hasSavedConversations,
  saveConversations,
  saveUnsent,
} from '../savedConversations';
import type { UserCardProps } from '../UserCard';

const inbox = (unread: number): UserCardProps[] => [
  { id: 2, convid: 'c2', username: 'user2', status: 'ACTIVE', unread, messages: [] },
];

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem('userID', '1');
});

afterEach(() => {
  forgetConversations();
  vi.useRealTimers();
});

test('Many changes are saved once, with the latest one, also when they do not stop', () => {
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  for (let i = 0; i < 10; i++) {
    saveConversations(1, inbox(i));
    vi.advanceTimersByTime(99);
  }
  expect(setItem).not.toHaveBeenCalled();
  vi.advanceTimersByTime(10);
  expect(setItem).toHaveBeenCalledOnce();
  expect(getSavedConversations(1)).toEqual(inbox(9));

  saveConversations(1, inbox(20));
  vi.advanceTimersByTime(1000);
  expect(getSavedConversations(1)).toEqual(inbox(20));
});

test('What is not saved yet does not come back after logging out', () => {
  saveConversations(1, inbox(1));
  forgetConversations();
  // Reloading the page does this
  flushConversations();
  vi.advanceTimersByTime(5000);
  expect(hasSavedConversations()).toBe(false);
});

test('What was not sent is only for who wrote it, and is gone after logging out', () => {
  const unsent = { to: 2, convid: 'c2', content: 'hi', status: 'failed' as const };
  saveUnsent(1, [unsent]);
  expect(getUnsent(1)).toEqual([unsent]);
  expect(getUnsent(3)).toEqual([]);
  expect(getUnsent()).toEqual([]);
  forgetConversations();
  expect(getUnsent(1)).toEqual([]);
});
