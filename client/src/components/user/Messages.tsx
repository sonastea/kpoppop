import Icon from 'components/Icon';
import { IconArrowLeft, IconEdit, IconX } from 'components/icons';
import { Transition } from '@headlessui/react';
import Avatar from 'components/Avatar';
import IconSwap from 'components/IconSwap';
import { mergeHistory, PAGE_SIZE } from 'components/messages/history';
import { fetchOlderMessages, fetchRecentConversations } from 'components/messages/MessagesAPI';
import ConnectionBar from 'components/messages/ConnectionBar';
import MessageInputBox from 'components/messages/MessageInputBox';
import MessagesList from 'components/messages/MessagesList';
import MessagesSkeleton, {
  listClassName,
  listHeaderClassName,
  pageClassName,
} from 'components/messages/MessagesSkeleton';
import NewConversation from 'components/messages/NewConversation';
import NoConversation from 'components/messages/NoConversation';
import {
  flushConversations,
  getSavedConversations,
  getSavedPlace,
  saveConversations,
  savePlace,
} from 'components/messages/savedConversations';
import SeenMenu from 'components/messages/SeenMenu';
import { toSendable } from 'components/messages/sendable';
import MessagesSocket, {
  ATTEMPTS_UNTIL_NOTICE,
  sendEvent,
  sendTyping,
} from 'components/messages/socket';
import UserCard, { UserCardProps } from 'components/messages/UserCard';
import usePendingMessages, { type Pending } from 'components/messages/usePendingMessages';
import { useTypingSignal, useTypingUsers } from 'components/messages/useTyping';
import Notice from 'components/Notice';
import {
  headingClassName,
  iconButtonClassName,
  primaryClassName,
  secondaryClassName,
} from 'components/styles';
import { reloadAsCurrentUser, useAuth } from 'contexts/AuthContext';
import useMediaQuery from 'hooks/useMediaQuery';
import useReorderMotion from 'hooks/useReorderMotion';
import { setUnreadCount } from 'hooks/useUnreadMessages';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router';
import { focusMessageBox, isFocusLost } from 'utils/focus';
import { hasMouse } from 'utils/pointer';

export type MessageProps = Message;

type MessagesState = {
  /** Your own id. */
  userId?: number;
  recipient: UserCardProps | null;
  conversations: UserCardProps[];
  /**
   * How much there is to show. `saved` is what this tab had, which can be out of date. `latest` only
   * has the last message of each conversation, and the ones before it once somebody opens one. `all`
   * is what the chat server sent, also after losing the connection. That can still leave out older
   * messages.
   */
  loaded: 'nothing' | 'saved' | 'latest' | 'all';
  /** Which conversations have no messages before the ones that are loaded, by `convid`. */
  complete: Record<string, boolean>;
  /** What is going on with loading older messages, by `convid`. */
  older: Record<string, OlderStatus | undefined>;
};

export type OlderStatus = 'loading' | 'failed';

type MessagesAction =
  | { type: 'SET_RECENT_CONVERSATIONS'; conversations: UserCardProps[] }
  | { type: 'SET_INITIAL_CONVERSATIONS'; conversations: UserCardProps[] }
  | { type: 'SET_RECIPIENT'; recipient: UserCardProps | null }
  | { type: 'FROM_SELF'; message: MessageProps }
  | { type: 'FROM_USER'; message: MessageProps; isRead: boolean }
  | { type: 'SEEN'; convid: string; lastId: number }
  | { type: 'FORGET_SEEN' }
  | { type: 'MARK_READ_MESSAGES'; convid: string; unread: number; lastId: number }
  | { type: 'LOAD_OLDER'; convid: string }
  | { type: 'OLDER_FAILED'; convid: string; before: number }
  | { type: 'PREPEND_MESSAGES'; convid: string; before: number; messages: MessageProps[] };

/** A chat message is sent as is, so trying is the only way to tell it apart from an event. */
const tryDecode = <T,>(decoder: { decode: (data: Uint8Array) => T }, data: Uint8Array) => {
  try {
    return decoder.decode(data);
  } catch {
    return null;
  }
};

/** The first byte of an `EventMessage`, a `Message` starts with another one. */
const EVENT_TAG = 8;

const latestTime = ({ messages }: UserCardProps) => Date.parse(messages.slice(-1)[0].createdAt);

const byLatest = (a: UserCardProps, b: UserCardProps) => latestTime(b) - latestTime(a);

const NO_MESSAGES: MessageProps[] = [];

const CONNECTED_AGAIN = 'Connected again';

const getInitialState = (userId?: number): MessagesState => {
  const saved = getSavedConversations(userId);
  // Without any, somebody can have written to you since
  return {
    userId,
    recipient: null,
    conversations: saved ?? [],
    loaded: saved?.length ? 'saved' : 'nothing',
    complete: {},
    older: {},
  };
};

/** Not before what this tab had. The chat server is about to say what comes after that. */
const canLoadOlder = (loaded: MessagesState['loaded']) => loaded === 'latest' || loaded === 'all';

/** Which conversation is open in this entry of the history of the browser, by who it's with. */
const openIn = ({ state }: { state: unknown }) =>
  (state as { conversation?: number } | null)?.conversation;

// Not by name, anybody can call themselves like somebody else
const findConversation = ({ conversations, recipient }: MessagesState) =>
  recipient
    ? (conversations.find(({ convid }) => convid === recipient.convid) ??
      conversations.find(({ id }) => id === recipient.id))
    : undefined;

/** Who a message was written to, or who wrote it to you. */
const otherOf = ({ from, to }: MessageProps, userId?: number) => (from === userId ? to : from);

/** Who the session of the connection belongs to. */
const connectedAs = (content: string): number | undefined => {
  try {
    return JSON.parse(content)?.id;
  } catch {
    return undefined;
  }
};

const Messages = () => {
  const { user, session } = useAuth();

  // What this tab already had shows right away. It isn't there after logging out.
  const isChecking = session === 'checking';
  if (isChecking && !getSavedConversations(user?.id)?.length) return <MessagesSkeleton />;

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
      <Notice quiet title="Messages" text="Log in to read your messages or start a conversation.">
        <Link className={primaryClassName} to="/login" state={{ returnTo: '/messages' }}>
          Log in
        </Link>
        <Link className={secondaryClassName} to="/register">
          Register
        </Link>
      </Notice>
    );
  }

  // Waits to connect when a user is remembered, so that a banned one never connects to the chat
  return <Inbox key={user.id} canConnect={!isChecking} />;
};

const Inbox = ({ canConnect }: { canConnect: boolean }) => {
  const { user } = useAuth();
  const userId = user?.id;
  /** Whether what is on the screen keeps up with the chat server. */
  const [isLive, setLive] = useState(false);
  const { ws, connect, close: disconnect, reconnect, ...socket } = MessagesSocket();
  const { resetAttempts, reconnectAttempts, reconnecting, reconnectNow } = socket;
  const [state, setState] = useState(() => getInitialState(userId));
  const { recipient, conversations, loaded } = state;
  // Not only state, because messages can come in faster than it renders
  const latest = useRef(state);
  const dispatch = useCallback((action: MessagesAction) => {
    latest.current = messagesReducer(latest.current, action);
    setState(latest.current);
  }, []);

  const [draft, setDrafting] = useState(false);
  /** What is being written, by the id of who it's for. */
  const [drafts, setDrafts] = useState(() => getSavedPlace(userId).drafts);
  /** The id of who the last open conversation was with. */
  const [last, setLast] = useState(() => getSavedPlace(userId).last);
  useEffect(() => {
    if (userId) savePlace(userId, { last, drafts });
  }, [userId, last, drafts]);
  /** Whether the list and a conversation fit next to each other. */
  const isWide = useMediaQuery('(min-width: 48rem)');
  /** The recent conversation opens by itself, until somebody opens or closes one. */
  const [resuming, setResuming] = useState<'waiting' | 'opened' | 'done'>('waiting');
  const newConversationRef = useRef<HTMLButtonElement>(null);
  const draftRef = useRef<HTMLDivElement>(null);
  // The one with the latest message goes to the top
  const conversationsRef = useRef<HTMLUListElement>(null);
  useReorderMotion(
    conversationsRef,
    useMemo(() => conversations.map(({ convid }) => convid), [conversations])
  );
  /** Whether the list takes the place of a conversation on phones, instead of being there first. */
  const [isBack, setBack] = useState(false);
  /** What screen readers say about a new message. */
  const [announcement, setAnnouncement] = useState('');

  /**
   * How often the server was asked who the session belongs to, and how often it answered. It does
   * everything in order, so what comes after an answer is from after it was asked.
   */
  const identity = useRef({ asked: 0, answered: 0 });
  /** The connection that is known to be yours, as the cookie can be of somebody else by now. */
  const verified = useRef<WebSocket>(undefined);

  const transmit = ({ clientId, convid, to, content }: Pending) => {
    if (ws?.readyState !== 1 || !user?.id) return false;
    const from = user.id;
    const fromSelf = to === from;
    const createdAt = new Date().toISOString();
    // The server is what gives it an id
    const message = {
      id: 0,
      clientId,
      convid,
      to,
      from,
      content,
      fromSelf,
      createdAt,
      read: false,
    };
    ws.send(Message.encode(message).finish() as Uint8Array<ArrayBuffer>);
    return true;
  };
  const refresh = () => {
    if (ws?.readyState !== 1) return undefined;
    sendEvent(ws, EventType.CONNECT);
    sendEvent(ws, EventType.CONVERSATIONS);
    return ++identity.current.asked;
  };
  const updateSeen = (isShown: boolean) => {
    // Older messages stay after refreshing, and still have what was seen before
    if (!isShown) dispatch({ type: 'FORGET_SEEN' });
    refresh();
  };
  const pendingMessages = usePendingMessages({ userId, transmit, refresh });
  const { pending } = pendingMessages;
  const [typingUsers, setTypingUser] = useTypingUsers();
  const typingSignal = useTypingSignal(({ convid, to }, typing) => {
    if (ws?.readyState === 1 && userId) sendTyping(ws, { convid, to, from: userId, typing });
  });
  const latestSignal = useRef(typingSignal);
  latestSignal.current = typingSignal;
  const latestPending = useRef(pendingMessages);
  latestPending.current = pendingMessages;

  const conversation = useMemo(() => findConversation(state), [state]);
  /** The inbox can know more about them than what was there when it was opened. */
  const person = conversation ?? recipient;
  const messages = conversation?.messages ?? NO_MESSAGES;
  const convid = conversation?.convid ?? '';
  const hasOlder = canLoadOlder(loaded) && !state.complete[convid] && !!messages[0]?.id;
  const pendingHere = useMemo(
    () => pending.filter(({ to }) => to === recipient?.id),
    [pending, recipient?.id]
  );

  /** Who didn't get something that you wrote, by their id. */
  const unsent = new Set(pending.filter(({ status }) => status === 'failed').map(({ to }) => to));

  /** Whether the latest messages of the open conversation are there, not older ones. */
  const isFollowing = useRef(true);

  // So that going back in the browser goes to the list first, like the button for it. When the list
  // is next to the conversation, there is nothing to go back to.
  const location = useLocation();
  const navigate = useNavigate();
  const isGoingBack = useNavigationType() === 'POP';
  const router = useRef({ location, navigate, isGoingBack, isWide });
  router.current = { location, navigate, isGoingBack, isWide };

  const show = useCallback(
    (recipient: UserCardProps | null) => {
      setDrafting(false);
      setResuming('done');
      if (recipient?.id !== latest.current.recipient?.id) latestSignal.current.stop();
      if (recipient) setLast(recipient.id);
      dispatch({ type: 'SET_RECIPIENT', recipient });
    },
    [dispatch]
  );

  const setRecipient = useCallback(
    (recipient: UserCardProps) => {
      const isOpen = recipient.id === latest.current.recipient?.id;
      show(recipient);
      if (isOpen) return;
      const { location, navigate, isWide } = router.current;
      // Another conversation takes the place of this one
      const replace = openIn(location) !== undefined;
      if (isWide && !replace) return;
      navigate('.', { replace, state: { conversation: recipient.id } });
    },
    [show]
  );

  const close = useCallback(() => {
    const id = latest.current.recipient?.id;
    setBack(true);
    show(null);
    // What had the focus is gone now
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-conversation="${id}"]`);
      (card ?? newConversationRef.current)?.focus();
    });
  }, [show]);

  const goBack = () => {
    close();
    if (openIn(location) !== undefined) navigate(-1);
  };

  const hasOpened = useRef(false);
  useEffect(() => {
    const isNew = !hasOpened.current;
    hasOpened.current = true;
    const id = openIn(location);
    const { recipient, conversations } = latest.current;
    if (id === recipient?.id) return;
    if (id === undefined) {
      const { isGoingBack, isWide } = router.current;
      // The link to this page doesn't close what would open by itself
      if (isGoingBack || !isWide) close();
      return;
    }
    // Not after reloading, as opening one tells them that you've seen what they wrote
    const conversation = isNew ? undefined : conversations.find((c) => c.id === id);
    if (conversation) show(conversation);
    else router.current.navigate('.', { replace: true, state: null });
  }, [location, close, show]);

  const loadOlder = useCallback(() => {
    const { loaded, complete, older } = latest.current;
    const { convid, messages } = findConversation(latest.current) ?? {};
    const before = messages?.[0]?.id;
    if (!convid || !before || !canLoadOlder(loaded) || complete[convid]) return;
    // Also when that response isn't of use anymore
    if (older[convid] === 'loading') return;

    dispatch({ type: 'LOAD_OLDER', convid });
    fetchOlderMessages(convid, before).then(
      (messages) => dispatch({ type: 'PREPEND_MESSAGES', convid, before, messages }),
      () => dispatch({ type: 'OLDER_FAILED', convid, before })
    );
  }, [dispatch]);

  useEffect(() => {
    if (latest.current.loaded !== 'nothing') return;
    fetchRecentConversations().then(
      (conversations) => {
        // When it isn't a list, the chat server is the one to say what is wrong
        if (Array.isArray(conversations))
          dispatch({ type: 'SET_RECENT_CONVERSATIONS', conversations });
      },
      () => {}
    );
  }, [dispatch]);

  useEffect(() => {
    if (!canConnect) return;
    connect();
    return disconnect;
  }, [canConnect, connect, disconnect]);

  /** Whether somebody can see what comes in, others are told that they did. */
  const isReading = useCallback(
    // It can be visible next to another window that they're using
    () => isFollowing.current && !document.hidden && document.hasFocus(),
    []
  );

  const markAsRead = useCallback(
    ({ convid, id }: { convid: string; id: number }, lastId: number) => {
      if (ws?.readyState !== 1) return;
      if (!userId) return;
      sendEvent(ws, EventType.MARK_AS_READ, { convid, to: userId, from: id, lastId });
    },
    [ws, userId]
  );

  /** What was unread when it opened, and what came in while nobody was looking or offline. */
  const readOpenConversation = useCallback(() => {
    const open = findConversation(latest.current);
    // Not what is saved by now, that isn't on the screen yet
    if (open?.unread && isReading()) markAsRead(open, open.messages.slice(-1)[0]?.id ?? 0);
  }, [isReading, markAsRead]);

  const setFollowing = useCallback(
    (value: boolean) => {
      isFollowing.current = value;
      readOpenConversation();
    },
    [readOpenConversation]
  );

  useEffect(() => {
    document.addEventListener('visibilitychange', readOpenConversation);
    window.addEventListener('focus', readOpenConversation);
    return () => {
      document.removeEventListener('visibilitychange', readOpenConversation);
      window.removeEventListener('focus', readOpenConversation);
    };
  }, [readOpenConversation]);

  useEffect(() => {
    if (!ws) return;

    const handleMessage = (message: MessageProps) => {
      const { recipient, conversations } = latest.current;
      const conversation = conversations.find(({ convid }) => convid === message.convid);
      const isMine = message.from === userId;
      // The inbox can already have it. Without knowing which one it is, confirming it again would be
      // about another message that says the same, which would be lost.
      const isKnown = !!message.id && conversation?.messages.some(({ id }) => id === message.id);
      if (isMine && (!isKnown || message.clientId)) latestPending.current.confirm(message);
      if (isKnown) return;

      const isRead = !isMine && message.from === recipient?.id && isReading();
      if (!isMine) setTypingUser(message.from, false);
      if (message.fromSelf) dispatch({ type: 'FROM_SELF', message });
      else dispatch({ type: 'FROM_USER', message, isRead });
      if (!isMine) {
        const name = conversation?.displayname || conversation?.username || message.fromUser;
        setAnnouncement(`${name}: ${message.content}`);
      }
      if (isRead) markAsRead({ convid: message.convid, id: message.from }, message.id);
      // A message only has the name of who wrote it, and not their username
      if (!conversation && otherOf(message, userId) !== recipient?.id)
        sendEvent(ws, EventType.CONVERSATIONS);
    };

    // What the one before it didn't answer never comes
    identity.current.answered = identity.current.asked;

    ws.onopen = () => {
      identity.current.asked++;
      sendEvent(ws, EventType.CONNECT);
      sendEvent(ws, EventType.CONVERSATIONS);
    };

    ws.onmessage = ({ data }) => {
      const bytes = new Uint8Array(data);
      // Events start with their type. Without checking, somebody could write a message that decodes
      // as an event with conversations that don't exist.
      const event = bytes[0] === EVENT_TAG ? tryDecode(EventMessage, bytes) : null;

      // The inbox can come first, also when it's the one of somebody else. What you wrote would be
      // sent as them.
      if (verified.current !== ws && event?.event !== EventType.CONNECT) return;

      if (!event?.event || event.event === EventType.UNRECOGNIZED) {
        const message = tryDecode(Message, bytes);
        if (message) handleMessage(message);
      } else if (event.event === EventType.CONNECT && event.respConnect) {
        // Another tab can have logged in as somebody else since. What was written here isn't from
        // them, and neither is what is on the screen.
        const id = connectedAs(event.respConnect.content);
        if (id && userId && id !== userId) {
          disconnect();
          reloadAsCurrentUser();
          return;
        }
        // It can be anybody's then
        if (id !== userId) return;
        verified.current = ws;
        identity.current.answered++;
      } else if (event.event === EventType.CONVERSATIONS && event.respConvos) {
        const conversations = event.respConvos.conversations as UserCardProps[];
        conversations.sort(byLatest);
        // Not when it opens, it can still close without sending any
        resetAttempts();
        setLive(true);
        // Nothing was sent before the first time, and what was on the screen until then can miss
        // messages that aren't new
        const before =
          latest.current.loaded === 'all' ? latest.current.conversations : conversations;
        latestPending.current.reconcile(before, conversations, identity.current.answered);
        dispatch({ type: 'SET_INITIAL_CONVERSATIONS', conversations });
        // What came in while there was no connection is on the screen now
        readOpenConversation();
      } else if (event.event === EventType.MARK_AS_READ && event.respRead) {
        dispatch({ type: 'MARK_READ_MESSAGES', ...event.respRead });
      } else if (event.event === EventType.SEEN && event.seen) {
        dispatch({ type: 'SEEN', ...event.seen });
      } else if (event.event === EventType.TYPING && event.typing) {
        setTypingUser(event.typing.from, event.typing.typing);
      }
    };

    ws.onclose = (event) => {
      // Whatever the reason is. When it's us who close it, this isn't called.
      console.error('WebSocket onclose: ', event);
      setLive(false);
      reconnect();
    };

    ws.onerror = (event) => {
      console.error('WebSocket error: ', event);
      setLive(false);
      reconnect();
    };
  }, [
    ws,
    userId,
    dispatch,
    disconnect,
    reconnect,
    resetAttempts,
    isReading,
    markAsRead,
    readOpenConversation,
    setTypingUser,
  ]);

  useEffect(() => {
    if (!isLive || !userId) return;
    setUnreadCount(conversations.reduce((sum, { unread }) => sum + unread, 0));
    saveConversations(userId, conversations);
  }, [conversations, isLive, userId]);

  useEffect(() => {
    // The last event that phones are sure to send, and the one for reloading
    document.addEventListener('visibilitychange', flushConversations);
    window.addEventListener('pagehide', flushConversations);
    return () => {
      document.removeEventListener('visibilitychange', flushConversations);
      window.removeEventListener('pagehide', flushConversations);
      flushConversations();
    };
  }, []);

  const setText = (text: string) => {
    if (recipient) setDrafts((drafts) => ({ ...drafts, [recipient.id]: text }));
  };

  const write = (text: string) => {
    setText(text);
    if (!recipient || !conversation || recipient.id === userId) return;
    if (text.trim()) typingSignal.type({ convid: conversation.convid, to: recipient.id });
    else typingSignal.stop();
  };

  const send = (text: string) => {
    if (!recipient) return;
    const content = toSendable(text);
    // The one in `conversations` knows the id of a conversation that was just started
    const convid =
      conversations.find(({ id }) => id === recipient.id)?.convid ?? recipient.convid ?? '';
    setText('');
    if (!content.trim()) return;
    typingSignal.reset();
    pendingMessages.send({ to: recipient.id, convid, content }, isLive);
  };

  const retry = useCallback(
    (id: number) => {
      // Instead of the button, which goes away
      document.getElementById('message-input')?.focus();
      setAnnouncement('Sending your message again');
      latestPending.current.retry(id);
      // Without waiting for the next attempt, there can also be none left
      if (!MessagesSocket.getState().ws) reconnectNow();
    },
    [reconnectNow]
  );

  const discard = useCallback((id: number) => {
    document.getElementById('message-input')?.focus();
    setAnnouncement('Message deleted');
    latestPending.current.discard(id);
  }, []);

  const cancelDraft = () => {
    setDrafting(false);
    // It's another button when there are no conversations
    requestAnimationFrame(() => newConversationRef.current?.focus());
  };

  const isOffline = !isLive && reconnectAttempts >= ATTEMPTS_UNTIL_NOTICE;
  const isEmpty = conversations.length === 0 && !recipient;
  /** Nothing to show instead. What is there stays, like what you wrote and what wasn't sent. */
  const hasNothing = isOffline && (loaded === 'nothing' || (isEmpty && !draft));
  const shown = hasNothing
    ? 'notice'
    : loaded === 'nothing'
      ? 'skeleton'
      : isEmpty
        ? 'nobody'
        : 'conversations';

  /** Who the last conversation was with, or else the one with the latest message. */
  const recent = conversations.find(({ id }) => id === last) ?? conversations[0];
  // Opening one tells them that you've seen what they wrote, so what is unread is up to you
  const canResume =
    resuming === 'waiting' &&
    isWide &&
    !recipient &&
    !draft &&
    !isOffline &&
    conversations.every(({ unread }) => unread === 0);
  // What this tab had doesn't say what is unread by now. An entry from before reloading goes first.
  const resumed =
    canResume && loaded !== 'saved' && openIn(location) === undefined ? recent : undefined;
  // Before the browser shows that there is none
  useLayoutEffect(() => {
    if (!resumed) return;
    show(resumed);
    setResuming('opened');
  }, [resumed, show]);

  /** By itself, which it doesn't do forever. */
  const isTrying = reconnecting || !!ws;
  const wasOffline = useRef(false);
  useEffect(() => {
    if (isOffline) setAnnouncement(isTrying ? 'Connection lost. Reconnecting…' : 'Not connected');
    else if (!isLive) setAnnouncement((text) => (text === CONNECTED_AGAIN ? '' : text));
    else if (wasOffline.current) setAnnouncement(CONNECTED_AGAIN);
    wasOffline.current = isOffline;
  }, [isOffline, isTrying, isLive]);
  const lastShown = useRef<typeof shown>('skeleton');
  useEffect(() => {
    // Nothing in there can have the focus, so it wasn't lost
    const wasLoading = lastShown.current === 'skeleton';
    lastShown.current = shown;
    // It can also still be in the field for somebody new, which goes away slowly
    const isLeaving = !draft && draftRef.current?.contains(document.activeElement);
    if (wasLoading || resuming === 'opened' || !(isFocusLost() || isLeaving)) return;
    focusMessageBox();
  }, [recipient, shown, draft, resuming]);

  if (hasNothing) {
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
  if (loaded === 'nothing') return <MessagesSkeleton />;

  const profile = `/user/${person?.username}`;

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
          quiet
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
      <div className={`${pageClassName} flex-col`}>
        <ConnectionBar
          isOffline={isOffline}
          isLive={isLive}
          isTrying={isTrying}
          onRetry={reconnectNow}
        />
        <div className="flex min-h-0 flex-1">
          {/* A conversation needs all of the space there is on a phone */}
          <div
            className={`${listClassName} ${recipient ? 'hidden md:flex' : 'flex'}
              ${isBack ? 'max-md:animate-back' : ''}`}
          >
            <div className={listHeaderClassName}>
              <div>
                <h1 className={headingClassName}>Messages</h1>
                <SeenMenu onSaved={updateSeen} />
              </div>
              <button
                ref={newConversationRef}
                type="button"
                className={draft ? secondaryClassName : primaryClassName}
                onClick={draft ? cancelDraft : () => setDrafting(true)}
                aria-expanded={draft}
                aria-label={draft ? 'Cancel new conversation' : 'New conversation'}
              >
                <span className="flex items-center gap-2">
                  <IconSwap isOn={draft} on={IconX} off={IconEdit} />
                  {draft ? 'Cancel' : 'New'}
                </span>
              </button>
            </div>
            <Transition
              appear
              as="div"
              ref={draftRef}
              show={draft}
              inert={!draft}
              className="grid shrink-0 grid-rows-[1fr] transition-[grid-template-rows,opacity]
                duration-200 ease-out data-closed:grid-rows-[0fr] data-closed:opacity-0
                motion-reduce:transition-[opacity]"
            >
              <div className="min-h-0 overflow-hidden">
                <NewConversation
                  isOpen={draft}
                  setDrafting={setDrafting}
                  setRecipient={setRecipient}
                />
              </div>
            </Transition>
            <ul
              ref={conversationsRef}
              className="conversations-scroll-bar min-h-0 w-full overflow-auto"
            >
              {conversations.map((user) => (
                <UserCard
                  user={user}
                  isOpen={user.id === recipient?.id}
                  isTyping={!!typingUsers[user.id]}
                  hasUnsent={unsent.has(user.id)}
                  setRecipient={setRecipient}
                  key={user.convid}
                />
              ))}
            </ul>
          </div>
          {recipient && person ? (
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden max-md:animate-forward">
              <div className="flex h-16 shrink-0 items-center gap-1 border-b px-4 max-md:pl-2">
                <button
                  type="button"
                  className={`${iconButtonClassName} text-lg md:hidden`}
                  aria-label="Back to conversations"
                  // The conversation that was picked is gone now
                  autoFocus={!hasMouse()}
                  onClick={goBack}
                >
                  <Icon icon={IconArrowLeft} />
                </button>
                <a className="group flex min-w-0 items-center gap-3" href={profile}>
                  <Avatar
                    photo={person.photo}
                    username={person.username}
                    alt=""
                    className="h-10 w-10 rounded-full bg-tint object-cover"
                  />
                  {/* Anybody can have the same display name, and long names can end differently */}
                  <div className="min-w-0 leading-tight">
                    <h2
                      className={`text-lg leading-tight font-bold group-hover:underline ${
                        person.displayname ? 'truncate' : 'line-clamp-2 wrap-anywhere'
                      }`}
                    >
                      {person.displayname || person.username}
                    </h2>
                    {person.displayname && (
                      <p className="truncate text-sm text-muted">@{person.username}</p>
                    )}
                  </div>
                </a>
              </div>
              <MessagesList
                key={recipient.id}
                userId={userId}
                messages={messages}
                pending={pendingHere}
                savedAs={pendingMessages.savedAs}
                isPartial={loaded !== 'all'}
                hasOlder={hasOlder}
                olderStatus={hasOlder ? state.older[convid] : undefined}
                onLoadOlder={loadOlder}
                name={person.displayname || person.username}
                username={person.username}
                photo={person.photo}
                isTyping={!!typingUsers[recipient.id]}
                onRetry={retry}
                onDiscard={discard}
                onFollow={setFollowing}
              />
              <MessageInputBox
                key={`input-${recipient.id}`}
                // Keyboards start with the navigation when nobody asked for it
                takesFocus={resuming !== 'opened'}
                username={person.username}
                displayname={person.displayname}
                message={drafts[recipient.id] ?? ''}
                setMessage={write}
                onSend={send}
              />
            </div>
          ) : canResume && recent ? (
            // In a moment, without offering to open it first
            <div className="hidden flex-1 md:block" />
          ) : (
            <NoConversation
              conversations={conversations}
              last={conversations.find(({ id }) => id === last)}
              draft={last === undefined ? undefined : drafts[last]}
              setRecipient={setRecipient}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default Messages;

/**
 * A conversation that wasn't in the inbox, or nothing when it isn't known who it's with. The chat
 * server is asked for the inbox as well then, which has everything about them.
 */
const startConversation = (
  { userId, recipient }: MessagesState,
  message: MessageProps
): UserCardProps | undefined => {
  const id = otherOf(message, userId);
  const started = { id, convid: message.convid, messages: [message], unread: 0 };
  if (recipient?.id === id) return { ...recipient, ...started };
  // It says who wrote it, and that's you
  if (message.from === userId) return undefined;
  const { fromUser: name = '', fromPhoto: photo } = message;
  return { ...started, username: name, displayname: name, photo, status: 'ACTIVE' };
};

/**
 * Mostly at the end. When somebody sends one again that was saved the first time, it comes back with
 * the id from then, and others can have been said since.
 */
const addMessage = (messages: MessageProps[], message: MessageProps, isComplete: boolean) => {
  const isLater = ({ id }: MessageProps) => !!message.id && id > message.id;
  const index = messages.findIndex(isLater);
  if (index < 0) return [...messages, message];
  // It's before what is loaded, and comes with the rest of that when somebody scrolls up
  if (index === 0 && !isComplete) return messages;
  return [...messages.slice(0, index), message, ...messages.slice(index)];
};

/** The one with the latest message goes first, and stays where it is when there are later ones. */
const withUpdated = (
  conversations: UserCardProps[],
  existing: UserCardProps | undefined,
  updated: UserCardProps,
  message: MessageProps
) =>
  existing && updated.messages.slice(-1)[0] !== message
    ? conversations.map((conv) => (conv === existing ? updated : conv))
    : [updated, ...conversations.filter((conv) => conv !== existing)];

/**
 * How many are unread once the ones up to `lastId` aren't. Only of what is here, as the server can
 * count one that still has to come in, which would count twice then.
 */
const unreadAfter = (conversation: UserCardProps, read: { unread: number; lastId: number }) => {
  // All of them, or a server that doesn't know about it yet
  if (!read.lastId) return read.unread;
  const isUnread = ({ id, from }: MessageProps) => from === conversation.id && id > read.lastId;
  // Those can also be read by now, without the server saying so yet
  return Math.min(conversation.unread, conversation.messages.filter(isUnread).length);
};

function messagesReducer(state: MessagesState, action: MessagesAction): MessagesState {
  const { conversations, loaded } = state;

  switch (action.type) {
    case 'SET_RECENT_CONVERSATIONS':
      // The chat server was faster
      if (loaded !== 'nothing') return state;
      return {
        ...state,
        conversations: [...action.conversations].sort(byLatest),
        loaded: 'latest',
      };

    case 'SET_INITIAL_CONVERSATIONS': {
      // It's also what comes after reconnecting, which shouldn't close the conversation or lose
      // older messages
      const complete: MessagesState['complete'] = {};
      const merged = action.conversations.map((conversation) => {
        const { convid } = conversation;
        const { messages = NO_MESSAGES } = conversations.find((c) => c.convid === convid) ?? {};
        const history = mergeHistory(
          { messages, isComplete: !!state.complete[convid] },
          conversation.messages
        );
        complete[convid] = history.isComplete;
        return { ...conversation, messages: history.messages };
      });
      // What failed can work now, but what is loading still is
      const older = Object.fromEntries(
        Object.entries(state.older).filter(([, status]) => status === 'loading')
      );
      return { ...state, conversations: merged, loaded: 'all', complete, older };
    }

    case 'SET_RECIPIENT':
      return { ...state, recipient: action.recipient };

    case 'FROM_SELF': {
      const { message } = action;
      const existing = conversations.find(({ id }) => id === message.to);
      const conversation: UserCardProps | undefined = existing
        ? {
            ...existing,
            convid: message.convid,
            messages: addMessage(existing.messages, message, !!state.complete[message.convid]),
            unread: 0,
          }
        : startConversation(state, message);
      if (!conversation) return state;

      return {
        ...state,
        conversations: withUpdated(conversations, existing, conversation, message),
      };
    }

    case 'FROM_USER': {
      const { message, isRead } = action;
      const existing = conversations.find(({ convid }) => convid === message.convid);
      const conversation = existing
        ? {
            ...existing,
            messages: addMessage(existing.messages, message, !!state.complete[message.convid]),
          }
        : startConversation(state, message);
      if (!conversation) return state;
      // Your own message comes back like this too, maybe after closing the conversation
      if (!isRead && message.from === conversation.id) conversation.unread++;

      return {
        ...state,
        conversations: withUpdated(conversations, existing, conversation, message),
      };
    }

    case 'MARK_READ_MESSAGES':
      return {
        ...state,
        conversations: conversations.map((conv) =>
          conv.convid === action.convid ? { ...conv, unread: unreadAfter(conv, action) } : conv
        ),
      };

    case 'SEEN': {
      const { convid, lastId } = action;
      const isNew = ({ id, from, read }: MessageProps, by: number) =>
        !read && id > 0 && id <= lastId && from !== by;
      return {
        ...state,
        conversations: conversations.map((conv) =>
          conv.convid === convid && conv.messages.some((message) => isNew(message, conv.id))
            ? {
                ...conv,
                messages: conv.messages.map((message) =>
                  isNew(message, conv.id) ? { ...message, read: true } : message
                ),
              }
            : conv
        ),
      };
    }

    case 'FORGET_SEEN':
      return {
        ...state,
        conversations: conversations.map((conv) => ({
          ...conv,
          messages: conv.messages.map((message) => ({ ...message, read: false })),
        })),
      };

    case 'LOAD_OLDER':
      return { ...state, older: { ...state.older, [action.convid]: 'loading' } };

    case 'OLDER_FAILED': {
      const { convid, before } = action;
      const existing = conversations.find((conv) => conv.convid === convid);
      // The inbox was replaced meanwhile, and nobody asked for the ones before that yet
      const status = existing?.messages[0]?.id === before ? 'failed' : undefined;
      return { ...state, older: { ...state.older, [convid]: status } };
    }

    case 'PREPEND_MESSAGES': {
      const { convid, before, messages } = action;
      const older = { ...state.older, [convid]: undefined };
      const existing = conversations.find((conv) => conv.convid === convid);
      // The inbox was replaced meanwhile, so these can be from before messages that aren't loaded
      if (existing?.messages[0]?.id !== before) return { ...state, older };

      const ids = new Set(existing.messages.map(({ id }) => id));
      const added = messages.filter(({ id }) => !ids.has(id));
      return {
        ...state,
        older,
        complete: { ...state.complete, [convid]: messages.length < PAGE_SIZE },
        conversations: added.length
          ? conversations.map((conv) =>
              conv === existing ? { ...conv, messages: [...added, ...conv.messages] } : conv
            )
          : conversations,
      };
    }
  }
}
