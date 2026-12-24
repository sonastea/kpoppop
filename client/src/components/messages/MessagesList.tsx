import { MessageProps } from 'components/user/Messages';
import { memo } from 'react';
import Message from './Message';

export type MessageModalProps = {
  daysFromNow: number;
  message: MessageProps;
  name: string;
  mostRecent: boolean;
  showDate: boolean;
};

type MessagesListProps = {
  /** Keyed by the day they were sent on. */
  messages: Record<string, MessageProps[]>;
  /** Who the conversation is with. */
  name: string;
};

const DAY = 86400000;

// Memoized so that typing a message doesn't render the whole conversation on every key
const MessagesList = memo(({ messages, name }: MessagesListProps) => {
  const today = Date.parse(new Date().toISOString().split('T')[0]);

  return Object.entries(messages).map(([date, msgs]) => {
    const daysFromNow = (today - Date.parse(date)) / DAY;

    return msgs.map((message, index) => {
      const mostRecent = index === msgs.length - 1;

      return (
        <Message
          daysFromNow={daysFromNow}
          message={message}
          mostRecent={mostRecent}
          key={date + index}
          showDate={mostRecent && daysFromNow === 0}
          name={name}
        />
      );
    });
  });
});

export default MessagesList;
