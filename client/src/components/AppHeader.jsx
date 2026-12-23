import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  SearchIcon,
  SidebarCollapseIcon,
  SidebarExpandIcon,
  SignOutIcon,
  XCircleIcon
} from '@primer/octicons-react';
import PurlwayLogo from './PurlwayLogo.jsx';
import Avatar from './Avatar.jsx';

// Compact top navigation: brand, search (opens the command
// palette), sidebar toggle (chat only) and the user menu.
export default function AppHeader({
  stage,
  username,
  room,
  sidebarCollapsed,
  onToggleSidebar,
  onSearch,
  onLeave,
  onAskLeave,
  canLeave,
  onLogout
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const userRef = useRef(null);
  const userButtonRef = useRef(null);
  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

  const Brand = stage === 'chat' ? 'button' : 'span';

  // Close the user menu on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (e) => {
      if (!userRef.current?.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        userButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const run = (fn) => {
    setMenuOpen(false);
    userButtonRef.current?.focus();
    fn?.();
  };

  return (
    <header className="app-header">
      <div className="app-header-inner">
        {stage === 'chat' && (
          <button
            type="button"
            className="icon-btn sidebar-toggle"
            aria-expanded={!sidebarCollapsed}
            aria-controls="room-sidebar"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={onToggleSidebar}
          >
            {sidebarCollapsed ? <SidebarExpandIcon size={16} /> : <SidebarCollapseIcon size={16} />}
          </button>
        )}

        <Brand className="header-brand" {...(stage === 'chat' ? {
          type: 'button', onClick: () => onLeave(), 'aria-label': 'Purlway rooms', title: 'Back to rooms'
        } : {})}>
          <span className="brand-badge small"><PurlwayLogo size={23} /></span>
          <span className="header-brand-text">Purlway</span>
        </Brand>

        <button
          type="button"
          className="header-search"
          onClick={onSearch}
          aria-label="Find a room or command" aria-keyshortcuts="Control+k Meta+k"
        >
          <SearchIcon size={14} />
          <span className="header-search-text">Find a room or command…</span>
          <span className="palette-kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
        </button>

        <div className="header-user" ref={userRef} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
        }}>
          <button
            ref={userButtonRef}
            type="button"
            className="header-user-btn"
            aria-label={'Account menu for ' + username}
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? 'user-actions' : undefined}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Avatar name={username} size={29} own />
            <span className="header-username">{username}</span>
            <ChevronDownIcon size={12} />
          </button>

          {menuOpen && (
            <div id="user-actions" className="user-menu">
              <div className="user-menu-head">
                <Avatar name={username} size={28} own />
                <span className="user-menu-id">
                  <span className="user-menu-name">{username}</span>
                  <span className="user-menu-sub">
                    {stage === 'chat' ? `#${room}` : 'In the lobby'}
                  </span>
                </span>
              </div>
              <div className="user-menu-sep" />
              {stage === 'chat' && (
                <button
                  type="button"
                  className="user-menu-item"
                  onClick={() => run(onLeave)}
                >
                  <ArrowLeftIcon size={14} />
                  Back to rooms
                </button>
              )}
              {stage === 'chat' && canLeave && (
                <button
                  type="button"
                  className="user-menu-item"
                  title={`Stop being a member of #${room}`}
                  onClick={() => run(onAskLeave)}
                >
                  <XCircleIcon size={14} />
                  Leave #{room}…
                </button>
              )}
              <button
                type="button"
                className="user-menu-item"
                onClick={() => run(onLogout)}
              >
                <SignOutIcon size={14} />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
