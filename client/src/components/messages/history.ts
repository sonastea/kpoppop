import type { MessageProps } from 'components/user/Messages';

/** The chat server can leave out older messages of a conversation once it has this many. */
export const INBOX_SIZE = 50;

/** How many older messages the API sends at a time. With fewer, there is nothing before them. */
export const PAGE_SIZE = 50;

/** Some messages don't have an id for a while after updating the chat server. */
export const hasUnknownIds = (messages: MessageProps[]) => messages.some(({ id }) => !id);

type History = {
  messages: MessageProps[];
  /** Whether there is nothing before these messages. */
  isComplete: boolean;
};

/** Puts what the chat server sent after older messages that were already loaded. */
export const mergeHistory = (loaded: History, latest: MessageProps[]): History => {
  if (latest.length < INBOX_SIZE) return { messages: latest, isComplete: true };

  const start =
    hasUnknownIds(latest) || hasUnknownIds(loaded.messages)
      ? -1
      : loaded.messages.findIndex(({ id }) => id === latest[0].id);
  // There can be messages in between that nobody would know are missing
  if (start < 0) return { messages: latest, isComplete: false };

  const ids = new Set(latest.map(({ id }) => id));
  const older = loaded.messages.slice(0, start).filter(({ id }) => !ids.has(id));
  return { messages: [...older, ...latest], isComplete: loaded.isComplete };
};
