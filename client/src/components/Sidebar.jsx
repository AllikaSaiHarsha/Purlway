import { useLayoutEffect, useRef } from 'react';
import { HashIcon, LockIcon, PlusIcon, SignInIcon, StarFillIcon } from '@primer/octicons-react';
import Avatar from './Avatar.jsx';

export default function Sidebar({ username, room, rooms, onlineUsers, onSelectRoom, onOpenRoomHub, collapsed }) {
  const nav = useRef(null);
  useLayoutEffect(() => {
    if (!collapsed) nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [room, collapsed]);

  return (
    <aside id="room-sidebar" className="sidebar" hidden={collapsed}>
      <nav ref={nav} className="sidebar-nav" aria-label="Your rooms">
        <h2>Rooms</h2>
        {rooms.map(item => (
          <button key={item.name} type="button" className="side-room"
            aria-current={item.name === room ? 'page' : undefined} title={'#' + item.name}
            onClick={() => onSelectRoom(item.name)}>
            {item.locked ? <LockIcon /> : <HashIcon />}
            <span>{item.name}</span>
            {item.pinned && <StarFillIcon size={12} aria-label="Pinned" className="pinned-star" />}
            {item.admin && <small>Admin</small>}
          </button>
        ))}
        <button type="button" className="side-room side-action" onClick={() => onOpenRoomHub('create')}>
          <PlusIcon /> Create a room
        </button>
        <button type="button" className="side-room side-action" onClick={() => onOpenRoomHub('join')}>
          <SignInIcon /> Join a room
        </button>
      </nav>
      <section className="side-presence">
        <h2>Online <span>{onlineUsers.length}</span></h2>
        {onlineUsers.map(name => (
          <div className="side-person" key={name}>
            <Avatar name={name} size={25} own={name === username} />
            <span>{name}</span>
            {name === username && <small>You</small>}
          </div>
        ))}
      </section>
    </aside>
  );
}
