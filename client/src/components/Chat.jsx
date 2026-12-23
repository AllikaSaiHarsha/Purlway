import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownIcon, ArrowLeftIcon, ChevronDownIcon, ChevronUpIcon, HashIcon, HistoryIcon,
  PeopleIcon, SearchIcon, SidebarCollapseIcon, SidebarExpandIcon, StarFillIcon, StarIcon, XIcon
} from '@primer/octicons-react';
import { getSocket } from '../hooks/useSocket.js';
import { fetchHistory, fetchActivity, fetchCatchUp } from '../lib/auth.js';
import Avatar from './Avatar.jsx';
import Sidebar from './Sidebar.jsx';
import MessageRow from './MessageRow.jsx';
import Composer from './Composer.jsx';
import CatchUpPanel from './CatchUpPanel.jsx';
import MembersPanel from './MembersPanel.jsx';
import PurlwayLogo from './PurlwayLogo.jsx';

const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const day = message => dayFormat.format(new Date(message.createdAt));
const scrollBehavior = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
const atBottom = el => el.scrollHeight - el.scrollTop - el.clientHeight < 40;

function readVisit(key) {
  try {
    const value = localStorage.getItem(key);
    if (value && Number.isFinite(Date.parse(value))) return value;
  } catch { /* Storage is optional. */ }
  return '';
}

// History can arrive after live messages. Deduplicate by server ID and retain
// only reactions that changed during this particular history request.
function combine(current, incoming, changes) {
  const merged = new Map(current.map(m => [m.id, m]));
  for (const message of incoming) {
    const reactions = changes?.get(message.id);
    merged.set(message.id, reactions ? { ...message, reactions } : message);
  }
  return [...merged.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(-100);
}

function useRoomConnection({ room, token, username, onSessionExpired, onAccessLost }) {
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typing, setTyping] = useState([]);
  const [status, setStatus] = useState('Connecting…');
  const [canRetry, setCanRetry] = useState(false);
  const [history, setHistory] = useState('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const handlers = useRef({ onSessionExpired, onAccessLost });
  const connection = useRef(null);

  useLayoutEffect(() => {
    handlers.current = { onSessionExpired, onAccessLost };
  }, [onSessionExpired, onAccessLost]);

  useEffect(() => {
    const socket = getSocket(token);
    let revision = 0;
    let timer;
    let typingTimer;
    let lastTyping = 0;
    let pending;
    let fetching = false;
    let joined = false;
    const typists = new Map();

    const reset = () => {
      revision++;
      joined = false;
      connection.current = null;
      clearTimeout(timer);
      clearTimeout(typingTimer);
      lastTyping = 0;
      for (const handle of typists.values()) clearTimeout(handle);
      typists.clear();
      pending = null;
      fetching = false;
    };
    const disconnect = () => {
      reset();
      setOnlineUsers([]);
      setTyping([]);
      setStatus('Reconnecting…');
      setCanRetry(true);
    };
    const loseAccess = ({ room: target, reason = 'denied' }) => {
      if (target !== room) return;
      reset();
      setMessages([]);
      handlers.current.onAccessLost(room, reason);
    };
    const join = () => {
      reset();
      setStatus('Opening room…');
      setCanRetry(false);
      setError('');
      setHistory('loading');
      timer = setTimeout(() => {
        setStatus('The room is taking longer than expected.');
        setCanRetry(true);
      }, 12000);
      socket.emit('join_room', { room });
    };
    const historyReady = list => {
      if (!joined || !pending || !Array.isArray(list)) return;
      clearTimeout(timer);
      const changes = pending;
      pending = null;
      const currentRoom = list.filter(m => m.room === room);
      setMessages(previous => combine(previous, currentRoom, changes));
      setHistory('ready');
    };
    const fallback = async () => {
      if (!pending || !joined || fetching) return;
      fetching = true;
      clearTimeout(timer);
      const generation = revision;
      try {
        const list = await fetchHistory(room, token);
        if (generation === revision && pending) historyReady(list);
      } catch (err) {
        if (generation !== revision || !pending) return;
        if (err.status === 403) return loseAccess({ room });
        setHistory('failed');
        // Keep recent reaction changes in case the socket history arrives late.
      }
    };
    const onTyping = active => {
      clearTimeout(typingTimer);
      if (!socket.connected || !joined) return;
      if (active) {
        if (Date.now() - lastTyping >= 1200) {
          lastTyping = Date.now();
          socket.volatile.emit('typing', { room, isTyping: true });
        }
        typingTimer = setTimeout(() => onTyping(false), 1800);
      } else if (lastTyping) {
        lastTyping = 0;
        socket.volatile.emit('typing', { room, isTyping: false });
      }
    };
    const events = {
      connect: join,
      disconnect,
      connect_error: err => {
        if (err?.message?.includes('unauthorized')) handlers.current.onSessionExpired();
        else disconnect();
      },
      session_expired: () => handlers.current.onSessionExpired(),
      join_denied: loseAccess,
      removed_from_room: loseAccess,
      join_error: data => {
        if (data.room !== room) return;
        reset();
        setStatus('Room access is temporarily unavailable.');
        setCanRetry(true);
      },
      join_rate_limited: ({ room: target, retryAfter = 5 }) => {
        if (target !== room) return;
        clearTimeout(timer);
        setStatus('Switching rooms too quickly. Retrying shortly…');
        setCanRetry(false);
        timer = setTimeout(join, retryAfter * 1000);
      },
      room_joined: data => {
        if (data.room !== room) return;
        clearTimeout(timer);
        joined = true;
        connection.current = { socket, onTyping };
        setStatus('');
        setCanRetry(false);
        pending = new Map();
        timer = setTimeout(fallback, 6000);
      },
      message_history: historyReady,
      history_error: data => { if (data.room === room) fallback(); },
      room_users: list => { if (joined) setOnlineUsers(list); },
      user_typing: ({ username: name, isTyping }) => {
        if (!joined || name === username) return;
        clearTimeout(typists.get(name));
        if (isTyping) {
          typists.set(name, setTimeout(() => {
            typists.delete(name);
            setTyping([...typists.keys()]);
          }, 4000));
        } else typists.delete(name);
        setTyping([...typists.keys()]);
      },
      receive_message: message => {
        if (joined && message.room === room) setMessages(previous => combine(previous, [{ ...message, fresh: true }]));
      },
      message_reaction: ({ messageId, reactions }) => {
        if (!joined) return;
        if (pending) {
          pending.set(messageId, reactions);
          if (pending.size > 100) pending.delete(pending.keys().next().value);
        }
        setMessages(previous => previous.map(m => m.id === messageId ? { ...m, reactions } : m));
      },
      reaction_error: data => { if (data.room === room) setError(data.message); }
    };

    for (const [name, fn] of Object.entries(events)) socket.on(name, fn);
    if (socket.connected) join();
    else socket.connect();

    return () => {
      for (const [name, fn] of Object.entries(events)) socket.off(name, fn);
      onTyping(false);
      reset();
      socket.disconnect();
    };
  }, [token, room, username, attempt]);

  const react = useCallback((messageId, emoji) => {
    const socket = connection.current?.socket;
    if (!socket?.connected) return setError('Reconnect to react to a message.');
    setError('');
    socket.emit('toggle_reaction', { room, messageId, emoji });
  }, [room]);

  const send = text => new Promise((resolve, reject) => {
    const socket = connection.current?.socket;
    if (!socket?.connected) return reject(new Error('Reconnect before sending.'));
    socket.timeout(12000).emit('send_message', { room, text }, (err, reply) => {
      if (err) return reject(new Error('Delivery is unconfirmed. Check the room before sending again.'));
      if (!reply?.ok) return reject(new Error(reply?.message || 'Message could not be sent.'));
      resolve();
    });
  });

  return {
    messages, onlineUsers, typing, status, history, error, setError, react, send, canRetry,
    onTyping: active => connection.current?.onTyping(active),
    retry: () => {
      setStatus('Connecting…');
      setCanRetry(false);
      setOnlineUsers([]);
      setTyping([]);
      setHistory('loading');
      setAttempt(n => n + 1);
    }
  };
}

function RoomSearch({ messages, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const term = query.trim().toLowerCase();
  const matches = useMemo(() => term ? messages.filter(m =>
    m.text.toLowerCase().includes(term) || m.username.toLowerCase().includes(term)
  ).reverse() : [], [term, messages]);
  const count = matches.length;
  const position = count ? index % count : 0;
  const id = matches[position]?.id;
  const move = step => count && setIndex((position + count + step) % count);
  useEffect(() => onSelect(id), [id, onSelect]);
  return (
    <div role="search" className="room-search">
      <SearchIcon size={16} />
      <input id="room-search" type="search" autoFocus aria-label="Search recent messages"
        placeholder="Find text or people in the last 100 messages" value={query}
        onChange={event => { setQuery(event.target.value); setIndex(0); }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') { event.preventDefault(); onClose(); }
          if (event.key === 'Enter') { event.preventDefault(); move(event.shiftKey ? -1 : 1); }
        }} />
      <span role="status">{term && (count ? (position + 1) + ' / ' + count : 'No matches')}</span>
      <button type="button" className="icon-btn" disabled={!count} aria-label="Older result" onClick={() => move(1)}>
        <ChevronUpIcon size={16} />
      </button>
      <button type="button" className="icon-btn" disabled={!count} aria-label="Newer result" onClick={() => move(-1)}>
        <ChevronDownIcon size={16} />
      </button>
      <button type="button" className="icon-btn" aria-label="Close search" onClick={onClose}>
        <XIcon size={16} />
      </button>
    </div>
  );
}

function Recap({ room, token, me, messages, anchor, onJump, onClose, compact }) {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [snapshot] = useState(messages);
  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchActivity(room, token), fetchCatchUp(room, token, anchor)])
      .then(([activity, recap]) => {
        if (!active) return;
        setData({
          activity: activity.status === 'fulfilled' ? activity.value : null,
          activityUnavailable: activity.status === 'rejected' || !!activity.value?.partial,
          catchUpData: recap.status === 'rejected'
            ? { messages: snapshot, partial: true }
            : Array.isArray(recap.value) ? { messages: recap.value } : recap.value
        });
      });
    return () => { active = false; };
    // Preserve the snapshot while the user reads, even as new messages arrive.
  }, [room, token, anchor, attempt, snapshot]);
  return (
    <CatchUpPanel compact={compact} me={me} room={room} messages={messages} lastSeenAt={anchor}
      {...data} loading={!data} onClose={onClose} onJump={onJump}
      onRetry={() => { setData(null); setAttempt(n => n + 1); }} />
  );
}

function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setMatches(media.matches);
    change();
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [query]);
  return matches;
}

function sameGroup(message, previous, divider) {
  return previous && message.username === previous.username && message.id !== divider &&
    day(message) === day(previous) && Date.parse(message.createdAt) - Date.parse(previous.createdAt) < 240000;
}

export default function Chat({
  room, username, token, drafts, rooms, collapsed, onSelectRoom, onOpenRoomHub,
  onAccessLost, onSessionExpired, catchUpRequest, onDraftChange, onTogglePin,
  onToggleSidebar, onSearch, onAskLeave, onLogout, sidebarScroll
}) {
  const {
    messages, onlineUsers, typing, status, history, error, setError, react, send, onTyping, canRetry, retry
  } = useRoomConnection({ room, username, token, onSessionExpired, onAccessLost });
  const phone = useMedia('(max-width: 760px)');
  const wide = !useMedia('(max-width: 1040px)');
  const [roomList, setRoomList] = useState(false);
  const [members, setMembers] = useState(false);
  const [recap, setRecap] = useState(() => {
    try { return wide && localStorage.getItem('purlway:recap:' + username) === 'open'; }
    catch { return false; }
  });
  const recapButton = useRef(null);
  const recapInner = useRef(null);
  const [closingRecap, setClosingRecap] = useState(false);
  const sidebarButton = useRef(null);
  const sidebarHidden = phone ? !roomList : collapsed;
  const [search, setSearch] = useState(false);
  const [hit, setHit] = useState(null);
  const [showLatest, setShowLatest] = useState(false);
  const composer = useRef(null);
  const scroller = useRef(null);
  const searchTrigger = useRef(null);
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!phone) setRoomList(false);
  }, [phone]);
  const following = useRef(true);
  const priorRequest = useRef(catchUpRequest);
  const visitKey = 'chat:lastseen:' + username + ':' + room;
  const [anchor] = useState(() => readVisit(visitKey));
  const [divider, setDivider] = useState(null);
  const latest = messages.at(-1);
  const today = dayFormat.format(new Date());
  const info = rooms.find(item => item.name === room);
  const ready = history === 'ready' && !status;
  const obscured = members || (recap && !wide) || (phone && roomList);

  const toggleRecap = useCallback(open => {
    setRoomList(false);
    setClosingRecap(wide && !open);
    setRecap(open);
    if (wide) {
      try { localStorage.setItem('purlway:recap:' + username, open ? 'open' : 'closed'); }
      catch { /* The panel works without persistent preferences. */ }
    }
    if (!open) recapButton.current?.focus({ preventScroll: true });
  }, [username, wide]);

  // Keep the contents visible while the desktop column closes. With reduced
  // motion there is no animation to wait for, so release the panel immediately.
  useLayoutEffect(() => {
    if (!closingRecap) return;
    const animations = recapInner.current?.getAnimations?.() || [];
    if (!animations.length) {
      setClosingRecap(false);
      return;
    }
    let active = true;
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (active) setClosingRecap(false);
    });
    return () => { active = false; };
  }, [closingRecap, wide]);

  useEffect(() => {
    if (catchUpRequest === priorRequest.current) return;
    priorRequest.current = catchUpRequest;
    toggleRecap(true);
  }, [catchUpRequest, toggleRecap]);

  function dismissRooms() {
    setRoomList(false);
    requestAnimationFrame(() => sidebarButton.current?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    if (!ready || !anchor || divider !== null) return;
    setDivider(messages.find(m => Date.parse(m.createdAt) > Date.parse(anchor))?.id || '');
  }, [ready, anchor, messages, divider]);

  useEffect(() => {
    const shortcut = event => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'f' &&
          !event.altKey && !event.isComposing && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        setRoomList(false);
        setSearch(true);
        requestAnimationFrame(() => document.getElementById('room-search')?.focus());
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  const markRead = useCallback(() => {
    if (!ready || document.hidden || obscured || !following.current) return;
    try {
      const seen = readVisit(visitKey);
      const readThrough = latest?.createdAt || new Date().toISOString();
      if (!seen || Date.parse(seen) < Date.parse(readThrough)) {
        localStorage.setItem(visitKey, readThrough);
      }
    } catch { /* Message history stays available without persistent storage. */ }
  }, [ready, latest, visitKey, obscured]);

  useEffect(() => {
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [markRead]);

  // Markdown, images, the expanding composer and the soft keyboard can resize
  // the log independently. Never move a reader who has scrolled up.
  useLayoutEffect(() => {
    const log = scroller.current;
    const resize = new ResizeObserver(() => {
      if (following.current) log.scrollTop = log.scrollHeight;
    });
    resize.observe(log);
    resize.observe(log.firstElementChild);
    return () => resize.disconnect();
  }, []);

  const jumpLatest = (animated = false) => {
    following.current = true;
    setShowLatest(false);
    const log = scroller.current;
    log.scrollTo({ top: log.scrollHeight, behavior: animated ? scrollBehavior() : 'instant' });
    markRead();
  };
  const scroll = e => {
    following.current = atBottom(e.currentTarget);
    setShowLatest(!following.current);
    if (following.current) markRead();
  };
  const jump = useCallback(id => {
    setHit(id);
    if (!id) return;
    const row = document.getElementById('msg-' + id);
    if (!row || !scroller.current) return;
    following.current = false;
    row.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
    following.current = atBottom(scroller.current);
    setShowLatest(!following.current);
  }, []);
  useEffect(() => {
    if (!hit || search) return;
    const handle = setTimeout(() => setHit(null), 2500);
    return () => clearTimeout(handle);
  }, [hit, search]);

  const closeSearch = () => {
    setSearch(false);
    setHit(null);
    searchTrigger.current?.focus();
  };
  const reply = useCallback(message => composer.current?.quote(message), []);
  const typingLabel = typing.length > 2
    ? typing.length + ' people are typing…'
    : typing.join(' and ') + (typing.length === 1 ? ' is typing…' : ' are typing…');

  const memberLabel = room === 'general' ? 'Online now' : 'Members';
  const sidebarLabel = phone ? 'Back to rooms' : collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <div className={'chat-layout' + (collapsed ? ' collapsed' : '') + (recap ? ' with-recap' : '') +
      (phone && roomList ? ' viewing-rooms' : '')}
      onKeyDown={event => {
        if (roomList && event.key === 'Escape' && !event.defaultPrevented) dismissRooms();
      }}>
      <Sidebar username={username} room={room} rooms={rooms} drafts={drafts.current}
        online={!status} hidden={sidebarHidden} sidebarScroll={sidebarScroll}
        onSelectRoom={name => name === room ? dismissRooms() : onSelectRoom(name)}
        onOpenRoomHub={onOpenRoomHub} onDismiss={dismissRooms}
        onLogout={onLogout} onSearch={onSearch} onAskLeave={onAskLeave} />
      <main className="chat-main" inert={phone && roomList ? '' : undefined}>
        <header className="chat-header">
          <button type="button" ref={sidebarButton} className="icon-btn sidebar-toggle"
            title={sidebarLabel} aria-label={sidebarLabel} aria-controls="room-sidebar"
            aria-expanded={!sidebarHidden} onClick={() => phone ? setRoomList(true) : onToggleSidebar()}>
            {phone ? <ArrowLeftIcon size={21} /> :
              collapsed ? <SidebarExpandIcon size={18} /> : <SidebarCollapseIcon size={18} />}
          </button>
          <div className="room-title">
            <h1 ref={heading} tabIndex={-1} title={'#' + room + (info?.locked ? ' · Password protected' : '')}>
              <HashIcon size={phone ? 17 : 21} />
              <span>{room}</span>
            </h1>
            <button type="button" className="icon-btn room-star" aria-pressed={!!info?.pinned}
              title={(info?.pinned ? 'Unpin #' : 'Pin #') + room} aria-label={'Pin #' + room}
              onClick={onTogglePin}>
              {info?.pinned ? <StarFillIcon size={17} /> : <StarIcon size={17} />}
            </button>
          </div>
          <button type="button" className="room-action room-people" data-online={!status}
            aria-label={memberLabel} title={memberLabel} aria-describedby="room-presence" onClick={() => setMembers(true)}>
            {onlineUsers.length ? onlineUsers.slice(0, 3).map(name =>
              <Avatar key={name} name={name} own={name === username} size={26} />
            ) : <PeopleIcon size={17} />}
            <span id="room-presence">{status ? memberLabel : onlineUsers.length + ' online'}</span>
          </button>
          <button type="button" className="icon-btn" ref={searchTrigger}
            title="Find in recent messages (Ctrl/⌘ + Shift + F)" aria-label="Find in recent messages"
            aria-keyshortcuts="Control+Shift+f Meta+Shift+f" aria-expanded={search}
            onClick={() => search ? closeSearch() : setSearch(true)}>
            <SearchIcon size={19} />
          </button>
          <button type="button" className="room-action recap" ref={recapButton}
            aria-expanded={recap} aria-label="Catch me up" title="Catch me up"
            onClick={() => toggleRecap(!recap)}>
            <HistoryIcon size={17} /><span>Catch up</span>
          </button>
        </header>

        {search && <RoomSearch messages={messages} onSelect={jump} onClose={closeSearch} />}
        {(status || history === 'failed') && (
          <div role="status" className="chat-notice">
            {status || 'Recent message history could not be loaded.'}
            {(canRetry || history === 'failed') && <button type="button" className="link-btn" onClick={retry}>Try again</button>}
          </div>
        )}
        {error && (
          <div className="chat-notice alert" role="alert">
            {error}
            <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setError('')}>
              <XIcon size={16} />
            </button>
          </div>
        )}

        <div className="chat-viewport">
          <div ref={scroller} className="chat-log" role="log" aria-label={'Messages in #' + room}
            aria-live="polite" aria-relevant="additions" tabIndex={0} onScroll={scroll}>
            <div className="chat-list">
              {!messages.length && ready && (
                <div className="chat-empty">
                  <span className="brand-badge"><PurlwayLogo size={30} /></span>
                  <h2>Welcome to #{room}</h2>
                  <p>{info?.admin ? 'Invite teammates from Members or start with a message.' :
                    'Send the first message to get the conversation started.'}</p>
                  <button type="button" className="btn" onClick={() => composer.current.focus()}>Say hello</button>
                </div>
              )}
              {!messages.length && !status && history === 'loading' && (
                <div className="chat-empty" role="status"><span className="spinner" /> Loading messages…</div>
              )}
              {messages.map((m, index) => (
                <Fragment key={m.id}>
                  {(!index || day(m) !== day(messages[index - 1])) && (
                    <div className="chat-divider">{day(m) === today ? 'Today' : day(m)}</div>
                  )}
                  {m.id === divider && <div className="chat-divider unread">New messages</div>}
                  <MessageRow message={m} me={username} onReact={react} onReply={reply}
                    grouped={sameGroup(m, messages[index - 1], divider)} fresh={!!m.fresh} highlighted={hit === m.id} />
                </Fragment>
              ))}
            </div>
          </div>
          {showLatest && (
            <button type="button" className="btn jump-latest" onClick={() => jumpLatest(true)}>
              <ArrowDownIcon size={15} /> Jump to latest
            </button>
          )}
        </div>

        <div className="chat-typing" role="status">{typing.length > 0 && <span>{typingLabel}</span>}</div>
        <Composer ref={composer} room={room} drafts={drafts} onDraftChange={onDraftChange} online={!status}
          onTyping={onTyping} onSend={async text => { await send(text); if (scroller.current) jumpLatest(); }} />

        {members && (
          <MembersPanel me={username} room={room} onlineUsers={onlineUsers} onClose={() => setMembers(false)} />
        )}
      </main>
      <div className="recap-slot" inert={recap ? undefined : ''}>
        {(recap || (wide && closingRecap)) && (
          <div className="recap-inner" ref={recapInner}>
            <Recap compact={!wide} room={room} me={username} token={token} messages={messages} anchor={anchor}
              onClose={() => toggleRecap(false)}
              onJump={id => {
                if (!wide) toggleRecap(false);
                setSearch(false);
                // Wait for native dialog focus restoration before moving to the message.
                requestAnimationFrame(() => {
                  jump(id);
                  document.getElementById('msg-' + id)?.focus({ preventScroll: true });
                });
              }} />
          </div>
        )}
      </div>
    </div>
  );
}
