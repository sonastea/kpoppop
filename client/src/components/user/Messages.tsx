import { faArrowLeft, faPenToSquare, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import Lightstick from 'components/Lightstick';
import MessageInputBox from 'components/messages/MessageInputBox';
import MessagesList from 'components/messages/MessagesList';
import NewConversation from 'components/messages/NewConversation';
import PendingMessage from 'components/messages/PendingMessage';
import MessagesSocket, { ATTEMPTS_UNTIL_NOTICE, sendEvent } from 'components/messages/socket';
import UserCard, { UserCardProps } from 'components/messages/UserCard';
import UserCardSkeletonLoader from 'components/messages/UserCardSkeletonLoader';
import usePendingMessages, { type Pending } from 'components/messages/usePendingMessages';
import Notice from 'components/Notice';
import {
  cardClassName,
  headingClassName,
  iconButtonClassName,
  primaryClassName,
  secondaryClassName,
} from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { setUnreadCount } from 'hooks/useUnreadMessages';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { type UIEvent, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link } from 'react-router';
import { smoothly } from 'utils/motion';

export type MessageProps = Message;

const pageClassName =
  'mx-auto flex h-screen-mobile w-full max-w-6xl flex-col px-3 pt-2 pb-3 ' + 'md:px-4 md:pb-4';

type MessagesState = {
  recipient: UserCardProps | null;
  conversations: UserCardProps[];
};

type MessagesAction =
  | { type: 'SET_INITIAL_CONVERSATIONS'; conversations: UserCardProps[] }
  | { type: 'SET_RECIPIENT'; recipient: UserCardProps | null }
  | { type: 'FROM_SELF' | 'FROM_USER'; message: MessageProps }
  | { type: 'MARK_READ_MESSAGES'; convid: string; unread?: number };

/** A chat message is sent as is, so trying is the only way to tell it apart from an event. */
const tryDecode = <T,>(decoder: { decode: (data: Uint8Array) => T }, data: Uint8Array) => {
  try {
    return decoder.decode(data);
  } catch {
    return null;
  }
};

const latestTime = ({ messages }: UserCardProps) => Date.parse(messages.slice(-1)[0].createdAt);

const groupByDay = (messages: MessageProps[] = []) => {
  const days: Record<string, MessageProps[]> = {};
  for (const message of messages) (days[message.createdAt.split('T')[0]] ??= []).push(message);
  return days;
};

const Loading = () => (
  <div className={pageClassName} aria-busy>
    <div className="flex h-12 items-center">
      <h1 className={headingClassName}>Messages</h1>
    </div>
    <UserCardSkeletonLoader />
  </div>
);

const Messages = () => {
  const { user, session } = useAuth();

  // Also waits when a user is remembered, so that a banned one never connects to the chat
  if (session === 'checking') return <Loading />;

  if (session === 'banned') {
    return (
      <Notice
        title="Your account has been banned"
        text="You can’t use messages while banned. Let us know if you think this is a mistake."
      >
        <Link className={secondaryClassName} to="/contact">
          Contact us
        </Link>
      </Notice>
    );
  }

  // Someone who hasn't finished registering with Discord doesn't have a username yet
  if (!user?.username) {
    return (
      <Notice
        title="Log in to chat with other fans"
        text="Your messages will be here once you’re logged in. New here? Registering is free."
      >
        <Link className={primaryClassName} to="/login" state={{ returnTo: '/messages' }}>
          Log in
        </Link>
        <Link className={secondaryClassName} to="/register">
          Register
        </Link>
      </Notice>
    );
  }

  return <Inbox />;
};

const Inbox = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const { ws, connect, close, reconnect, resetAttempts, reconnectAttempts, reconnectNow } =
    MessagesSocket();
  const [state, dispatch] = useReducer(messagesReducer, { recipient: null, conversations: [] });
  const { recipient, conversations } = state;
  const latest = useRef(state);
  latest.current = state;

  const [draft, setDrafting] = useState(false);
  /** What is being written, by the id of who it's for. */
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const newConversationRef = useRef<HTMLButtonElement>(null);
  /** What screen readers say about a new message. */
  const [announcement, setAnnouncement] = useState('');
  const scrollBottomRef = useRef<HTMLLIElement | null>(null);
  /** Whether to follow new messages, or somebody is reading what was said before. */
  const isAtBottom = useRef(true);
  const previousTop = useRef(0);

  const transmit = ({ convid, to, content }: Pending) => {
    if (ws?.readyState !== 1 || !user?.id) return;
    const from = user.id;
    const fromSelf = to === from;
    const createdAt = new Date().toISOString();
    const message = { convid, to, from, content, fromSelf, createdAt, read: false };
    ws.send(Message.encode(message).finish() as Uint8Array<ArrayBuffer>);
  };
  const refresh = () => {
    if (ws?.readyState === 1) sendEvent(ws, EventType.CONVERSATIONS);
  };
  const pendingMessages = usePendingMessages({ transmit, refresh });
  const { pending } = pendingMessages;
  const latestPending = useRef(pendingMessages);
  latestPending.current = pendingMessages;

  const messagesByDay = useMemo(() => {
    const { recipient, conversations } = state;
    const conversation =
      conversations.find(({ convid }) => convid === recipient?.convid) ??
      conversations.find(({ username }) => username === recipient?.username);
    return groupByDay(conversation?.messages);
  }, [state]);

  const scrollToBottom = (behavior: ScrollBehavior) => {
    requestAnimationFrame(() => scrollBottomRef.current?.scrollIntoView({ behavior }));
  };

  const setRecipient = (recipient: UserCardProps | null) => {
    setDrafting(false);
    dispatch({ type: 'SET_RECIPIENT', recipient });
  };

  useEffect(() => {
    connect();
    return close;
  }, [connect, close]);

  useEffect(() => {
    if (!ws) return;

    const markAsRead = ({ convid, id }: UserCardProps) =>
      sendEvent(ws, EventType.MARK_AS_READ, {
        convid,
        to: parseInt(localStorage.getItem('userID')!),
        from: id,
      });

    const handleMessage = (message: MessageProps) => {
      if (message.from === parseInt(localStorage.getItem('userID')!))
        latestPending.current.confirm(message);
      dispatch({ type: message.fromSelf ? 'FROM_SELF' : 'FROM_USER', message });
      const { recipient, conversations } = latest.current;
      const conversation = conversations.find(({ convid }) => convid === message.convid);
      if (message.to === parseInt(localStorage.getItem('userID')!)) {
        const name = conversation?.displayname || conversation?.username || message.fromUser;
        setAnnouncement(`${name}: ${message.content}`);
      }
      if (!message.fromSelf && recipient && conversation?.id === recipient.id) {
        markAsRead(conversation);
      }
    };

    ws.onopen = () => {
      resetAttempts();
      sendEvent(ws, EventType.CONNECT);
      sendEvent(ws, EventType.CONVERSATIONS);
    };

    ws.onmessage = ({ data }) => {
      const bytes = new Uint8Array(data);
      const event = tryDecode(EventMessage, bytes);

      if (!event?.event || event.event === EventType.UNRECOGNIZED) {
        const message = tryDecode(Message, bytes);
        if (message) handleMessage(message);
      } else if (event.event === EventType.CONVERSATIONS && event.respConvos) {
        const conversations = event.respConvos.conversations as UserCardProps[];
        conversations.sort((a, b) => latestTime(b) - latestTime(a));
        setLoading(false);
        latestPending.current.reconcile(latest.current.conversations, conversations);
        dispatch({ type: 'SET_INITIAL_CONVERSATIONS', conversations });
        // What came in while there was no connection is on the screen now
        const open = conversations.find(({ id }) => id === latest.current.recipient?.id);
        if (open?.unread) markAsRead(open);
      } else if (event.event === EventType.MARK_AS_READ && event.respRead) {
        dispatch({ type: 'MARK_READ_MESSAGES', ...event.respRead });
      }
    };

    ws.onclose = (event) => {
      console.error('WebSocket onclose: ', event);
      if (event.code !== 1000) {
        setLoading(true);
        reconnect();
      }
    };

    ws.onerror = (event) => {
      console.error('WebSocket error: ', event);
      setLoading(true);
      reconnect();
    };
  }, [ws, reconnect, resetAttempts]);

  useEffect(() => {
    isAtBottom.current = true;
    scrollToBottom('instant');
  }, [recipient?.id, loading]);
  useEffect(() => {
    if (isAtBottom.current) scrollToBottom(smoothly());
  }, [conversations, pending]);

  useEffect(() => {
    if (!loading) setUnreadCount(conversations.reduce((sum, { unread }) => sum + unread, 0));
  }, [conversations, loading]);

  const handleScroll = ({ currentTarget: list }: UIEvent<HTMLUListElement>) => {
    const gap = list.scrollHeight - list.scrollTop - list.clientHeight;
    if (gap < 80) isAtBottom.current = true;
    // It also moves on its own, but only down
    else if (list.scrollTop < previousTop.current) isAtBottom.current = false;
    previousTop.current = list.scrollTop;
  };

  const write = (text: string) => {
    if (recipient) setDrafts((drafts) => ({ ...drafts, [recipient.id]: text }));
  };

  const send = (content: string) => {
    if (!recipient) return;
    // The one in `conversations` knows the id of a conversation that was just started
    const convid =
      conversations.find(({ id }) => id === recipient.id)?.convid ?? recipient.convid ?? '';
    write('');
    isAtBottom.current = true;
    pendingMessages.send({ to: recipient.id, convid, content });
  };

  const retry = (id: number) => {
    // Instead of the button, which goes away
    document.getElementById('message-input')?.focus();
    setAnnouncement('Sending your message again');
    pendingMessages.retry(id);
  };

  const goBack = () => {
    const id = recipient?.id;
    setRecipient(null);
    // The button that was used is gone now
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-conversation="${id}"]`);
      (card ?? newConversationRef.current)?.focus();
    });
  };

  const cancelDraft = () => {
    setDrafting(false);
    // It's another button when there are no conversations
    requestAnimationFrame(() => newConversationRef.current?.focus());
  };

  if (loading && reconnectAttempts >= ATTEMPTS_UNTIL_NOTICE) {
    return (
      <div role="status">
        <Notice
          title="Your messages won’t load"
          text="Check your connection, or try again in a moment. What you wrote is still here."
        >
          <button type="button" className={primaryClassName} onClick={reconnectNow}>
            Try again
          </button>
        </Notice>
      </div>
    );
  }
  if (loading) return <Loading />;

  const profile = `/user/${recipient?.username}`;
  const isEmpty = conversations.length === 0 && !recipient;

  // Always here, because screen readers only read what changes in it
  const announcer = (
    <p key="announcer" role="status" className="sr-only">
      {announcement}
    </p>
  );

  if (isEmpty && !draft) {
    return (
      <>
        {announcer}
        <Notice
          title="No messages yet"
          text="Say hi to another fan. All you need is their username."
        >
          <button
            ref={newConversationRef}
            type="button"
            className={primaryClassName}
            onClick={() => setDrafting(true)}
          >
            New conversation
          </button>
        </Notice>
      </>
    );
  }

  return (
    <>
      {announcer}
      <div className={pageClassName}>
        {/* A conversation needs all of the space there is on a phone */}
        <div className={`flex h-12 shrink-0 items-center gap-2 ${recipient ? 'max-md:h-0' : ''}`}>
          <h1 className={`${headingClassName} ${recipient ? 'max-md:sr-only' : ''}`}>Messages</h1>
          <button
            ref={newConversationRef}
            type="button"
            className={`${iconButtonClassName} text-lg text-accent
              ${recipient ? 'max-md:hidden' : ''}`}
            onClick={draft ? cancelDraft : () => setDrafting(true)}
            aria-expanded={draft}
            aria-label={draft ? 'Cancel new conversation' : 'New conversation'}
          >
            <FontAwesomeIcon icon={draft ? faXmark : faPenToSquare} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 gap-4">
          <div
            className={`${recipient ? 'hidden w-1/3 md:flex' : 'flex w-full md:w-1/3'} flex-col`}
          >
            {draft && <NewConversation setDrafting={setDrafting} setRecipient={setRecipient} />}
            <ul className="conversations-scroll-bar min-h-0 w-full space-y-2 overflow-auto">
              {conversations.map((user) => (
                <UserCard
                  convid={user.convid ?? ''}
                  user={user}
                  isOpen={user.id === recipient?.id}
                  setRecipient={setRecipient}
                  key={user.convid}
                />
              ))}
            </ul>
          </div>
          {recipient ? (
            <div className={`${cardClassName} flex min-w-0 flex-1 flex-col overflow-hidden`}>
              <div className="flex items-center gap-1 border-b px-4 py-3 max-md:pl-2">
                <button
                  type="button"
                  className={`${iconButtonClassName} text-lg md:hidden`}
                  aria-label="Back to conversations"
                  onClick={goBack}
                >
                  <FontAwesomeIcon icon={faArrowLeft} />
                </button>
                <a className="group flex min-w-0 items-center gap-3" href={profile}>
                  <Avatar
                    photo={recipient.photo}
                    username={recipient.username}
                    alt=""
                    className="h-10 w-10 rounded-full bg-tint object-cover"
                  />
                  <h2
                    className="truncate text-lg font-bold group-hover:underline"
                    title={
                      recipient.displayname
                        ? `${recipient.displayname} (${recipient.username})`
                        : recipient.username
                    }
                  >
                    {recipient.displayname || recipient.username}
                  </h2>
                </a>
              </div>
              <ul
                className="messages-scroll-bar min-h-0 w-full flex-1 overflow-auto py-3
                  -outline-offset-2"
                aria-label={`Conversation with ${recipient.displayname || recipient.username}`}
                // Not every browser lets the keyboard scroll it otherwise
                tabIndex={0}
                onScroll={handleScroll}
              >
                <MessagesList
                  messages={messagesByDay}
                  name={recipient.displayname || recipient.username}
                />
                {pending
                  .filter(({ to }) => to === recipient.id)
                  .map((message) => (
                    <PendingMessage
                      key={message.id}
                      message={message}
                      onRetry={() => retry(message.id)}
                    />
                  ))}
                <li ref={scrollBottomRef} aria-hidden />
              </ul>
              <MessageInputBox
                key={recipient.id}
                message={drafts[recipient.id] ?? ''}
                setMessage={write}
                onSend={send}
              />
            </div>
          ) : (
            <div
              className="hidden flex-1 place-content-center justify-items-center gap-4 rounded-2xl
                border-2 border-dashed text-muted md:grid"
            >
              <Lightstick className="h-40 rotate-6" />
              <p>
                {isEmpty
                  ? 'Your conversation will be here.'
                  : 'Pick a conversation to read it here.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Messages;

function messagesReducer(state: MessagesState, action: MessagesAction): MessagesState {
  const { recipient, conversations } = state;

  switch (action.type) {
    case 'SET_INITIAL_CONVERSATIONS':
      // It's also what comes after reconnecting, which shouldn't close the conversation
      return { recipient, conversations: action.conversations };

    case 'SET_RECIPIENT':
      return { recipient: action.recipient, conversations };

    case 'FROM_SELF': {
      const { message } = action;
      const existing = conversations.find(({ id }) => id === message.to);
      const conversation: UserCardProps = existing
        ? { ...existing, messages: [...existing.messages, message], unread: 0 }
        : {
            ...recipient,
            username: recipient?.username ?? '',
            displayname: recipient?.displayname ?? '',
            convid: message.convid,
            id: message.to,
            messages: [message],
            status: 'ACTIVE',
            unread: 0,
          };
      conversation.convid = message.convid;

      return {
        recipient,
        conversations: [conversation, ...conversations.filter((conv) => conv !== existing)],
      };
    }

    case 'FROM_USER': {
      const { message } = action;
      const existing = conversations.find(({ convid }) => convid === message.convid);

      if (existing) {
        // Your own message comes back like this too, maybe after closing the conversation
        const isRead = existing.id === recipient?.id || message.from !== existing.id;
        const conversation = {
          ...existing,
          messages: [...existing.messages, message],
          unread: isRead ? existing.unread : existing.unread + 1,
        };
        return {
          recipient,
          conversations: [conversation, ...conversations.filter((conv) => conv !== existing)],
        };
      }

      const isAuthor = message.from === parseInt(localStorage.getItem('userID')!);
      const id = isAuthor ? message.to : message.from;
      const isOpen = id === recipient?.id;
      const conversation: UserCardProps = {
        displayname: message.fromUser ?? '',
        convid: message.convid,
        id,
        messages: [message],
        photo: message.fromPhoto,
        status: 'ACTIVE',
        username: message.fromUser || recipient?.username || '',
        unread: isOpen || isAuthor ? 0 : 1,
      };
      return {
        // The first message is what gives a new conversation its id
        recipient:
          recipient && isOpen && !recipient.convid
            ? { ...recipient, convid: message.convid }
            : recipient,
        conversations: [conversation, ...conversations],
      };
    }

    case 'MARK_READ_MESSAGES':
      return {
        recipient,
        conversations: conversations.map((conv) =>
          conv.convid === action.convid ? { ...conv, unread: action.unread ?? conv.unread } : conv
        ),
      };
  }
}
