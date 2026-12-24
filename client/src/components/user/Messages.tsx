import { faArrowLeft, faPenToSquare } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import Lightstick from 'components/Lightstick';
import MessageInputBox from 'components/messages/MessageInputBox';
import MessagesList from 'components/messages/MessagesList';
import NewConversation from 'components/messages/NewConversation';
import MessagesSocket, { sendEvent } from 'components/messages/socket';
import UserCard, { UserCardProps } from 'components/messages/UserCard';
import UserCardSkeletonLoader from 'components/messages/UserCardSkeletonLoader';
import {
  cardClassName,
  headingClassName,
  primaryClassName,
  secondaryClassName,
} from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { ReactNode, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link } from 'react-router';

export type MessageProps = Message;

const pageClassName =
  'mx-auto flex h-screen-mobile w-full max-w-6xl flex-col px-3 pt-2 pb-3 sm:h-screen-larger ' +
  'md:px-4 md:pb-4';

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

/** Takes the place of the messages when you can't have any. */
const Unavailable = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className={`${pageClassName} items-center justify-center text-center`}>
    <Lightstick className="mb-6 h-48 rotate-6" />
    <h1 className={headingClassName}>{title}</h1>
    {children}
  </div>
);

const Messages = () => {
  const { user, session } = useAuth();

  // Also waits when a user is remembered, so that a banned one never connects to the chat
  if (session === 'checking') return <Loading />;

  if (session === 'banned') {
    return (
      <Unavailable title="Your account has been banned">
        <p className="mt-2 max-w-sm text-muted">
          You can’t read or send messages while you’re banned. Let us know if you think this is a
          mistake.
        </p>
        <Link className={`${secondaryClassName} mt-5`} to="/contact">
          Contact us
        </Link>
      </Unavailable>
    );
  }

  // Someone who hasn't finished registering with Discord doesn't have a username yet
  if (!user?.username) {
    return (
      <Unavailable title="Log in to chat with other fans">
        <p className="mt-2 max-w-sm text-muted">
          Your messages will be here once you’re logged in. New here? Registering is free.
        </p>
        <div className="mt-5 flex gap-2">
          <Link className={primaryClassName} to="/login" state={{ returnTo: '/messages' }}>
            Login
          </Link>
          <Link className={secondaryClassName} to="/register">
            Register
          </Link>
        </div>
      </Unavailable>
    );
  }

  return <Inbox />;
};

const Inbox = () => {
  const [loading, setLoading] = useState(true);
  const { ws, connect, close, reconnect, resetAttempts } = MessagesSocket();
  const [state, dispatch] = useReducer(messagesReducer, { recipient: null, conversations: [] });
  const { recipient, conversations } = state;
  const latest = useRef(state);
  latest.current = state;

  const [draft, setDrafting] = useState(false);
  const [message, setMessage] = useState('');
  const scrollBottomRef = useRef<HTMLLIElement | null>(null);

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

    const handleMessage = (message: MessageProps) => {
      setMessage('');
      dispatch({ type: message.fromSelf ? 'FROM_SELF' : 'FROM_USER', message });
      scrollToBottom('smooth');

      const { recipient, conversations } = latest.current;
      const conversation = conversations.find(({ convid }) => convid === message.convid);
      if (!message.fromSelf && recipient && conversation?.id === recipient.id) {
        sendEvent(ws, EventType.MARK_AS_READ, {
          convid: conversation.convid,
          to: parseInt(localStorage.getItem('userID')!),
          from: conversation.id,
        });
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
        dispatch({ type: 'SET_INITIAL_CONVERSATIONS', conversations });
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

  useEffect(() => scrollToBottom('instant'), [recipient]);
  useEffect(() => scrollToBottom('smooth'), [conversations]);

  if (loading) return <Loading />;

  const profile = `/user/${recipient?.username}`;

  return (
    <div className={pageClassName}>
      <div className="flex h-12 shrink-0 items-center gap-2">
        <h1 className={headingClassName}>Messages</h1>
        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-full text-lg text-accent
            hover:bg-raised"
          onClick={() => (recipient ? setRecipient(null) : setDrafting((prev) => !prev))}
          aria-label={draft || recipient ? 'Back to conversations' : 'New conversation'}
        >
          <FontAwesomeIcon icon={draft || recipient ? faArrowLeft : faPenToSquare} />
        </button>
      </div>

      {draft && <NewConversation setDrafting={setDrafting} setRecipient={setRecipient} />}
      <div className="flex min-h-0 flex-1 gap-4">
        <div className={`${recipient ? 'hidden w-1/3 md:flex' : 'flex w-full md:w-1/3'} flex-col`}>
          {conversations.length === 0 && (
            <p className="py-6 text-muted">
              No messages yet. Start a conversation with the button above.
            </p>
          )}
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
            <a className="group flex items-center gap-3 border-b px-4 py-3" href={profile}>
              <Avatar
                photo={recipient.photo}
                alt={`${recipient.username} profile`}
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
            <ul className="messages-scroll-bar min-h-0 w-full flex-1 overflow-auto py-3 break-all">
              <MessagesList messages={messagesByDay} bottomRef={scrollBottomRef} />
            </ul>
            <MessageInputBox recipient={recipient} message={message} setMessage={setMessage} />
          </div>
        ) : (
          <div
            className="hidden flex-1 place-content-center justify-items-center gap-4 rounded-2xl
              border-2 border-dashed text-muted md:grid"
          >
            <Lightstick className="h-40 rotate-6" />
            <p>Pick a conversation to read it here.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Messages;

function messagesReducer(state: MessagesState, action: MessagesAction): MessagesState {
  const { recipient, conversations } = state;

  switch (action.type) {
    case 'SET_INITIAL_CONVERSATIONS':
      return { recipient: null, conversations: action.conversations };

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
        const isOpen = existing.id === recipient?.id;
        const conversation = {
          ...existing,
          messages: [...existing.messages, message],
          unread: isOpen ? existing.unread : existing.unread + 1,
        };
        return {
          recipient,
          conversations: [conversation, ...conversations.filter((conv) => conv !== existing)],
        };
      }

      const isOpen = message.to === recipient?.id;
      const conversation: UserCardProps = {
        displayname: message.fromUser ?? '',
        convid: message.convid,
        id: message.to,
        messages: [message],
        photo: message.fromPhoto,
        status: 'ACTIVE',
        username: message.fromUser || recipient?.username || '',
        unread: isOpen ? 0 : 1,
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
