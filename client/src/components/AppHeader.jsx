import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon, ChevronDownIcon, KebabHorizontalIcon, SearchIcon, SignOutIcon, XCircleIcon
} from '@primer/octicons-react';
import PurlwayLogo from './PurlwayLogo.jsx';
import Avatar from './Avatar.jsx';

export function Brand() {
  return (
    <span className="header-brand">
      <span className="brand-badge small"><PurlwayLogo size={30} /></span>
      Purlway
    </span>
  );
}

export function QuickSearch({ onSearch }) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  return (
    <button type="button" className="header-search" onClick={onSearch}
      aria-label="Find a room or command" title="Find a room or command" aria-keyshortcuts="Control+k Meta+k">
      <SearchIcon size={17} />
      <span>Find a room</span>
      <kbd>{mac ? '⌘ K' : 'Ctrl K'}</kbd>
    </button>
  );
}

export function AccountMenu({ username, room, online, onDirectory, onAskLeave, onLogout }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = event => {
      if (!container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  const run = action => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
    action?.();
  };

  return (
    <div className="header-user" ref={container}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') { event.stopPropagation(); run(); }
      }}>
      <button ref={trigger} type="button" className="header-user-btn"
        aria-label={'Account menu for ' + username} aria-expanded={open}
        aria-controls={open ? 'user-actions' : undefined} onClick={() => setOpen(!open)}>
        <Avatar name={username} size={room ? 36 : 32} own />
        <span className="header-user-id">
          <span className="header-username">{username}</span>
          {room && <span className="user-status">{online ? <><i /> Online</> : 'Connecting…'}</span>}
        </span>
        {room ? <KebabHorizontalIcon size={18} /> : <ChevronDownIcon size={14} />}
      </button>
      {open && (
        <div className="user-menu" id="user-actions">
          <div className="user-menu-head">
            <strong>{username}</strong>
            <span>{room ? '#' + room : 'Room directory'}</span>
          </div>
          {room && (
            <button type="button" onClick={() => run(onDirectory)}>
              <ArrowLeftIcon /> Back to rooms
            </button>
          )}
          {onAskLeave && (
            <button type="button" className="leave-action" onClick={() => run(onAskLeave)}>
              <XCircleIcon /> Leave #{room}…
            </button>
          )}
          <button type="button" onClick={() => run(onLogout)}>
            <SignOutIcon /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppHeader({ username, onSearch, onBack, onLogout }) {
  return (
    <header className="app-header">
      <Brand />
      {onBack && (
        <button className="back-chat btn" type="button" onClick={onBack} aria-label="Back to chat" title="Back to chat">
          <ArrowLeftIcon /> <span>Back to chat</span>
        </button>
      )}
      <QuickSearch onSearch={onSearch} />
      <AccountMenu username={username} onLogout={onLogout} />
    </header>
  );
}
