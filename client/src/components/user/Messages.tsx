import { faCirclePlus, faRotateLeft } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import MessageInputBox from 'components/messages/MessageInputBox';
import MessagesList from 'components/messages/MessagesList';
import NewConversation from 'components/messages/NewConversation';
import MessagesSocket, { sendEvent } from 'components/messages/socket';
import UserCard, { UserCardProps } from 'components/messages/UserCard';
import UserCardSkeletonLoader from 'components/messages/UserCardSkeletonLoader';
import { useAuth } from 'contexts/AuthContext';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';

export type MessageProps = Message;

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

const Messages = () => {
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  if (!user) window.location.href = '/login';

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

  if (loading) {
    return (
      <div className="h-screen-mobile sm:h-screen-larger">
        <div className="flex h-full animate-pulse flex-col overflow-hidden bg-gray-200/60">
          <div className="m-4 flex flex-wrap text-gray-500">
            <h1 className="mr-4 text-3xl">Messages</h1>
            <FontAwesomeIcon icon={faCirclePlus} />
          </div>
          <UserCardSkeletonLoader />
        </div>
      </div>
    );
  }

  const profile = `/user/${recipient?.username}`;

  return (
    <div className="h-screen-mobile sm:h-screen-larger">
      <div className="flex h-full flex-col overflow-hidden bg-gray-200/60">
        <div className="m-4 flex flex-wrap">
          <h1 className="mr-4 text-3xl text-gray-700">Messages</h1>
          <div
            className="cursor-pointer hover:text-once-500"
            role="button"
            onClick={() => (recipient ? setRecipient(null) : setDrafting((prev) => !prev))}
            aria-label={draft || recipient ? 'Back to conversations' : 'New conversation'}
          >
            <FontAwesomeIcon icon={draft || recipient ? faRotateLeft : faCirclePlus} />
          </div>
        </div>

        {draft && <NewConversation setDrafting={setDrafting} setRecipient={setRecipient} />}
        <div className="flex min-h-0 md:mx-2">
          <div
            className={`${recipient ? 'hidden w-1/3 md:flex' : 'flex w-full md:w-1/3'} flex-col`}
          >
            <ul className="conversations-scroll-bar min-h-0 w-full overflow-auto">
              {conversations.map((user) => (
                <UserCard
                  convid={user.convid ?? ''}
                  user={user}
                  setRecipient={setRecipient}
                  key={user.convid}
                />
              ))}
            </ul>
          </div>
          {recipient && (
            <div className="flex w-full flex-1 flex-col md:relative md:mx-2">
              <div
                className="flex flex-col items-center border-b border-b-slate-300 backdrop-blur-xs"
              >
                <a href={profile}>
                  <Avatar photo={recipient.photo} alt={`${recipient.username} profile`} />
                </a>
                <a className="hover:underline" href={profile}>
                  <h2
                    className="py-1 text-xl font-bold"
                    title={
                      recipient.displayname
                        ? `${recipient.displayname} (${recipient.username})`
                        : recipient.username
                    }
                  >
                    {recipient.displayname ?? recipient.username}
                  </h2>
                </a>
              </div>
              <ul
                className="messages-scroll-bar h-screen w-full overflow-auto border-x-slate-300 py-1
                  break-all md:border-x"
              >
                <MessagesList messages={messagesByDay} bottomRef={scrollBottomRef} />
              </ul>
              <MessageInputBox recipient={recipient} message={message} setMessage={setMessage} />
            </div>
          )}
        </div>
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
