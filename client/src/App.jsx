import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon, HashIcon, PlusIcon, SignInIcon, SignOutIcon, StarIcon, HistoryIcon, XCircleIcon
} from '@primer/octicons-react';
import AppHeader from './components/AppHeader.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import Chat from './components/Chat.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import LeaveRoomDialog from './components/LeaveRoomDialog.jsx';
import RoomHub from './components/RoomHub.jsx';
import { clearToken, fetchMe, fetchRooms, getToken, leaveRoom, SESSION_EXPIRED, TOKEN_KEY } from './lib/auth.js';
import { resetSocket } from './hooks/useSocket.js';

export default function App() {
  const [token, setToken] = useState(getToken);
  const [username, setUsername] = useState('');
  const [notice, setNotice] = useState('');
  const [unreachable, setUnreachable] = useState(false);
  const [retry, setRetry] = useState(0);

  const logout = useCallback((message = '') => {
    clearToken();
    resetSocket();
    setUsername('');
    setToken('');
    setUnreachable(false);
    setNotice(message);
  }, []);

  const sessionExpired = useCallback(() => {
    logout('Your session ended. Please sign in again.');
  }, [logout]);

  useEffect(() => {
    const storage = event => {
      if ((event.key === TOKEN_KEY || event.key === null) && token !== getToken()) {
        resetSocket();
        window.location.reload();
      }
    };
    window.addEventListener('storage', storage);
    window.addEventListener(SESSION_EXPIRED, sessionExpired);
    return () => {
      window.removeEventListener('storage', storage);
      window.removeEventListener(SESSION_EXPIRED, sessionExpired);
    };
  }, [token, sessionExpired]);

  useEffect(() => {
    if (!token || username) return;
    let current = true;
    let timer;
    async function resume(attempt = 1) {
      try {
        const me = await fetchMe(token);
        if (current) setUsername(me.username);
      } catch (error) {
        if (!current || error.status === 401) return;
        if (attempt < 3) timer = setTimeout(() => resume(attempt + 1), 1500);
        else setUnreachable(true);
      }
    }
    resume();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [token, username, retry]);

  if (!token) {
    return <AuthScreen notice={notice} onSignedIn={me => {
      setToken(me.token);
      setUsername(me.username);
    }} />;
  }
  if (!username) {
    return (
      <main className="loading-screen">
        {unreachable ? (
          <>
            <p role="alert">Purlway couldn’t reach the server.</p>
            <button className="btn primary" onClick={() => {
              setUnreachable(false);
              setRetry(value => value + 1);
            }}>Try again</button>
          </>
        ) : <p role="status"><span className="spinner" /> Restoring your session…</p>}
        <button className="link-btn" onClick={() => logout()}>Sign out</button>
      </main>
    );
  }

  return (
    <Workspace
      key={token}
      username={username}
      token={token}
      onLogout={() => logout()}
      onSessionExpired={sessionExpired}
    />
  );
}

function Workspace({ username, token, onLogout, onSessionExpired }) {
  const [memberships, setRooms] = useState([]);
  const pinKey = 'purlway:pinned:' + username;
  const [pins, setPins] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(pinKey) || '[]');
      return new Set(Array.isArray(saved) ? saved : []);
    } catch { return new Set(); }
  });
  const rooms = memberships
    .map(item => ({ ...item, pinned: pins.has(item.name) }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));

  const togglePin = name => {
    const next = new Set(pins);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setPins(next);
    try { localStorage.setItem(pinKey, JSON.stringify([...next])); }
    catch { /* Pinning also works with storage disabled. */ }
  };
  const [room, setRoom] = useState('');
  const [lastRoom, setLastRoom] = useState('');
  const selectRoom = name => {
    setRoom(name);
    setLastRoom(name);
    setIntent(null);
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [intent, setIntent] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingLeave, setPendingLeave] = useState('');
  const [catchUpRequest, setCatchUpRequest] = useState(0);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('chat:sidebar') === 'collapsed'; }
    catch { return false; }
  });
  // Lives exactly as long as this signed-in workspace, including room switches.
  const drafts = useRef(new Map());
  const sidebarScroll = useRef(0);
  // A draft marker changes only when a room gains or loses a draft.
  const [, setDraftRevision] = useState(0);
  const draftChanged = useCallback(() => setDraftRevision(n => n + 1), []);
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++revision.current;
    setLoading(true);
    try {
      const list = await fetchRooms(token);
      if (revision.current !== request) return;
      const available = new Set(list.map(item => item.name));
      for (const name of drafts.current.keys()) {
        if (!available.has(name)) drafts.current.delete(name);
      }
      setRooms(list);
      setError('');
    } catch (err) {
      if (revision.current === request) setError(err.message);
    } finally {
      if (revision.current === request) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!room) refresh();
    return () => { revision.current++; };
  }, [room, refresh]);

  useEffect(() => {
    const shortcut = event => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (event.repeat || event.isComposing) return;
      if (!paletteOpen && document.querySelector('dialog[open]')) return;
      setPaletteOpen(value => !value);
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [paletteOpen]);

  const openHub = useCallback((mode, name = '') => {
    setIntent(mode ? { mode, name } : null);
    setNotice('');
    setRoom('');
  }, []);
  const accessLost = useCallback((name, reason) => {
    drafts.current.delete(name);
    setRooms(list => list.filter(item => item.name !== name));
    setPendingLeave('');
    setPaletteOpen(false);
    openHub();
    setNotice(reason === 'left' ? 'You left #' + name + '.' : 'You no longer have access to #' + name + '.');
  }, [openHub]);

  const updateRooms = list => {
    revision.current++;
    setRooms(list);
    setError('');
    setLoading(false);
  };

  const leave = async () => {
    const result = await leaveRoom(pendingLeave, token);
    updateRooms(result.rooms);
    drafts.current.delete(pendingLeave);
    setPendingLeave('');
    if (room === pendingLeave) openHub();
    setNotice('You left #' + pendingLeave + '.');
  };

  const toggleSidebar = () => {
    setCollapsed(!collapsed);
    try { localStorage.setItem('chat:sidebar', collapsed ? 'expanded' : 'collapsed'); }
    catch { /* Keep this preference in the current tab. */ }
  };

  useEffect(() => {
    document.title = room ? '#' + room + ' · Purlway' : 'Rooms · Purlway';
    return () => { document.title = 'Purlway — Team chat, in flow'; };
  }, [room]);

  const current = rooms.find(item => item.name === room);
  const canLeave = current && room !== 'general' && !current.admin;
  /** @type {{ id: string, section?: string, label: string, keywords?: string, icon: import('react').ReactNode, run: () => void }[]} */
  const commands = rooms.filter(item => item.name !== room).map(item => ({
    id: 'room-' + item.name, section: 'Rooms', label: 'Go to #' + item.name,
    icon: <HashIcon />, run: () => selectRoom(item.name)
  }));
  if (room) {
    commands.push(
      { id: 'recap', label: 'Catch me up', keywords: 'recap missed activity', icon: <HistoryIcon />, run: () => setCatchUpRequest(n => n + 1) },
      { id: 'hub', label: 'Back to rooms', keywords: 'home lobby', icon: <ArrowLeftIcon />, run: () => openHub() }
    );
  }
  commands.push(
    { id: 'create', label: 'Create a room', icon: <PlusIcon />, run: () => openHub('create') },
    { id: 'join', label: 'Join a room', icon: <SignInIcon />, run: () => openHub('join') }
  );
  if (current) commands.push({
    id: 'pin', label: (current.pinned ? 'Unpin #' : 'Pin #') + room, keywords: 'favorite star',
    icon: <StarIcon />, run: () => togglePin(room)
  });
  if (canLeave) commands.push({
    id: 'leave', label: 'Leave #' + room + '…', icon: <XCircleIcon />, run: () => setPendingLeave(room)
  });
  commands.push({ id: 'logout', label: 'Sign out', keywords: 'logout', icon: <SignOutIcon />, run: onLogout });

  const suggestions = query => {
    const name = query.replace(/^#/, '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!/^[a-z0-9_-]{1,30}$/.test(name) || rooms.some(item => item.name === name)) return [];
    return [
      { id: 'join-name', label: 'Join #' + name + '…', icon: <SignInIcon />, run: () => openHub('join', name) },
      { id: 'create-name', label: 'Create #' + name + '…', icon: <PlusIcon />, run: () => openHub('create', name) }
    ];
  };

  return (
    <div className="app-frame">
      {!room && (
        <AppHeader username={username} onSearch={() => setPaletteOpen(true)} onLogout={onLogout}
          onBack={lastRoom && rooms.some(item => item.name === lastRoom) ? () => selectRoom(lastRoom) : null} />
      )}
      {room ? (
        <Chat
          key={room} username={username} token={token} room={room} rooms={rooms}
          drafts={drafts} onDraftChange={draftChanged} onSelectRoom={selectRoom}
          collapsed={collapsed} onToggleSidebar={toggleSidebar} sidebarScroll={sidebarScroll}
          onSearch={() => setPaletteOpen(true)} onTogglePin={() => togglePin(room)}
          onAskLeave={canLeave ? () => setPendingLeave(room) : null} onLogout={onLogout}
          onOpenRoomHub={openHub} onAccessLost={accessLost}
          catchUpRequest={catchUpRequest} onSessionExpired={onSessionExpired}
        />
      ) : (
        <RoomHub
          username={username} token={token} intent={intent} notice={notice}
          drafts={drafts.current} onTogglePin={togglePin}
          rooms={rooms} error={error} loading={loading} onRetry={refresh}
          onSelectRoom={selectRoom} onAskLeave={setPendingLeave}
          onJoined={result => {
            updateRooms(result.rooms);
            selectRoom(result.room);
          }}
        />
      )}
      {paletteOpen && (
        <CommandPalette actions={commands} queryActions={suggestions} onClose={() => setPaletteOpen(false)} />
      )}
      {pendingLeave && (
        <LeaveRoomDialog room={pendingLeave} onCancel={() => setPendingLeave('')} onConfirm={leave} />
      )}
    </div>
  );
}
