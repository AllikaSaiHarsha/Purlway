import { useLayoutEffect, useRef } from 'react';
import { AppsIcon, HashIcon, LockIcon, PlusIcon, XIcon } from '@primer/octicons-react';
import { AccountMenu, Brand, QuickSearch } from './AppHeader.jsx';

export default function Sidebar({
  username, room, rooms, drafts, online, onSelectRoom, onOpenRoomHub, onSearch,
  onLogout, onAskLeave, onDismiss, hidden, sidebarScroll
}) {
  const list = useRef(null);
  const directory = () => onOpenRoomHub();

  useLayoutEffect(() => {
    if (hidden) return;
    const nav = list.current;
    nav.scrollTop = sidebarScroll.current;
    const active = nav.querySelector('[aria-current]');
    if (active) {
      const bounds = active.getBoundingClientRect();
      const viewport = nav.getBoundingClientRect();
      if (bounds.top < viewport.top) nav.scrollTop -= viewport.top - bounds.top;
      if (bounds.bottom > viewport.bottom) nav.scrollTop += bounds.bottom - viewport.bottom;
    }
    if (window.matchMedia('(max-width: 760px)').matches) active?.focus({ preventScroll: true });
    return () => { sidebarScroll.current = nav.scrollTop; };
  }, [room, hidden, sidebarScroll]);

  return (
    <aside className="sidebar" id="room-sidebar" aria-label="Room navigation" inert={hidden ? '' : undefined}>
      <div className="sidebar-inner">
        <div className="side-head">
          <button type="button" onClick={directory} title="Room directory" aria-label="Purlway rooms">
            <Brand />
          </button>
          <button type="button" className="icon-btn" aria-label="Create or join a room"
            title="Create or join a room" onClick={() => onOpenRoomHub('create')}>
            <PlusIcon size={20} />
          </button>
          <button type="button" className="icon-btn mobile-only" aria-label="Back to chat" onClick={onDismiss}>
            <XIcon size={19} />
          </button>
        </div>
        <QuickSearch onSearch={onSearch} />
        <nav ref={list} className="sidebar-nav" aria-label="Your rooms">
          {[true, false].map(pinned => {
            const group = rooms.filter(item => item.pinned === pinned);
            if (!group.length) return null;
            return (
              <section key={String(pinned)}>
                <h2>{pinned ? 'Pinned' : 'Rooms'}</h2>
                {group.map(item => (
                  <button key={item.name} type="button" className="side-room"
                    aria-current={item.name === room ? 'page' : undefined}
                    title={'#' + item.name + (item.admin ? ' · You manage this room' : '')}
                    onClick={() => onSelectRoom(item.name)}>
                    {item.locked ? <LockIcon aria-label="Password protected" /> : <HashIcon />}
                    <span>{item.name}</span>
                    {drafts.has(item.name) && <small>Draft</small>}
                  </button>
                ))}
              </section>
            );
          })}
          <button type="button" className="side-room side-directory" onClick={directory}>
            <AppsIcon size={17} /> Room directory
          </button>
        </nav>
        <AccountMenu username={username} room={room} online={online}
          onDirectory={directory} onAskLeave={onAskLeave} onLogout={onLogout} />
      </div>
    </aside>
  );
}
