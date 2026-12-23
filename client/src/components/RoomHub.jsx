import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon, HashIcon, LockIcon, PlusIcon, SearchIcon, SignInIcon, SignOutIcon, StarFillIcon, StarIcon, SyncIcon, XIcon
} from '@primer/octicons-react';
import { createRoom, joinRoom } from '../lib/auth.js';
import Dialog from './Dialog.jsx';
import Field from './Field.jsx';
import '../entry.css';

function roomName(value) {
  return value.trim().replace(/^#\s*/, '').toLowerCase().replace(/[\s-]+/g, '-');
}

function RoomForm({ token, intent, onJoined, onClose }) {
  const [mode, setMode] = useState(intent.mode);
  const [name, setName] = useState(intent.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameRef = useRef(null);
  const passwordRef = useRef(null);
  const creating = mode === 'create';
  const title = creating ? 'Create a room' : 'Join a room';
  const cleanName = roomName(name);
  const validName = /^[a-z0-9_-]{1,30}$/.test(cleanName) && (!creating || cleanName.length >= 2);

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get('password') || '');
    if (!validName) {
      setError('Use ' + (creating ? '2–30' : '1–30') + ' letters, numbers, dashes or underscores.');
      nameRef.current.focus();
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Room password exceeds 72 bytes. Try fewer characters.');
      passwordRef.current.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await (creating ? createRoom : joinRoom)(cleanName, password, token);
      if (nameRef.current) onJoined(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog label={title} descriptionId="room-help" onClose={busy ? undefined : onClose}
      initialFocusRef={intent.name ? passwordRef : nameRef}>
      <header className="pw-heading">
        <h2>{title}</h2>
        <button className="icon-btn" type="button" disabled={busy} aria-label="Close" onClick={onClose}>
          <XIcon size={18} />
        </button>
      </header>
      <form className="pw-body room-form" onSubmit={submit} aria-busy={busy}>
        <div className="room-tabs" role="group" aria-label="Room action">
          {['create', 'join'].map(value => (
            <button type="button" key={value} aria-pressed={mode === value} disabled={busy}
              onClick={() => { setMode(value); setError(''); }}>
              {value === 'create' ? <><PlusIcon /> Create</> : <><SignInIcon /> Join</>}
            </button>
          ))}
        </div>
        <p id="room-help">{creating ? 'Share the name and password with your team.' : 'Enter the details shared by your team.'}</p>
        <Field label={creating ? 'New room name' : 'Room name to join'} inputRef={nameRef}
          icon={HashIcon} placeholder="design-studio" name="room" required autoComplete="off"
          readOnly={busy} value={name} onChange={event => setName(event.target.value)}
          hint={validName && name !== cleanName ? 'Opens as #' + cleanName : ''} />
        <Field key={mode} label={creating ? 'New room password' : 'Room password to join'} inputRef={passwordRef}
          secret icon={LockIcon} placeholder={creating ? 'At least 4 characters' : 'For locked rooms'}
          name="password" required={creating} minLength={creating ? 4 : undefined} readOnly={busy}
          autoComplete={creating ? 'new-password' : 'off'} />
        {error && <p role="alert" className="alert">{error}</p>}
        <button type="submit" className="btn primary form-action" disabled={busy}>
          {busy ? (creating ? 'Creating…' : 'Joining…') : (creating ? 'Create room' : 'Join room')}
          {busy ? <span className="spinner" /> : <ArrowRightIcon />}
        </button>
      </form>
    </Dialog>
  );
}

export default function RoomHub({
  username, rooms, onSelectRoom, onAskLeave, notice, loading, error, onRetry, intent, token, onJoined,
  drafts, onTogglePin
}) {
  const [filter, setFilter] = useState('');
  const [view, setView] = useState('All');
  const [dialog, setDialog] = useState(intent);
  const heading = useRef(null);
  const filterInput = useRef(null);
  const opener = useRef(null);
  const query = roomName(filter);
  const results = rooms.filter(({ name, pinned }) =>
    name.includes(query) && (view === 'All' || (view === 'Pinned' ? pinned : drafts.get(name)))
  );
  const emptyMessage = query ? 'No rooms match your search.' : {
    All: 'Create or join your first room.',
    Pinned: 'Star a room to pin it here.',
    Drafts: 'No drafts in your rooms.'
  }[view];

  useEffect(() => {
    setDialog(intent);
    if (!intent) heading.current?.focus({ preventScroll: true });
  }, [intent]);

  const togglePin = (button, name) => {
    onTogglePin(name);
    // Reordering a focused row can drop keyboard focus. Unpinning from
    // Pinned removes it entirely, so return to the filter in that case.
    requestAnimationFrame(() => {
      if (button.isConnected) button.focus();
      else filterInput.current?.focus();
    });
  };

  return (
    <main className="hub-scroll">
      <div className="hub">
        <header className="hub-intro">
          <img src="/dusk.svg" alt="" />
          <h1 ref={heading} tabIndex={-1}>Your rooms</h1>
          <p>Welcome back, {username}.</p>
        </header>
        {notice && <p className="hub-notice" role="status">{notice}</p>}
        <div className="hub-tools">
          <div className="field-control">
            <SearchIcon />
            <input ref={filterInput} aria-label="Filter rooms" placeholder="Filter rooms" type="search"
              value={filter} onChange={event => setFilter(event.target.value)} />
            <button type="button" className="icon-btn" aria-label="Refresh rooms" title="Refresh rooms"
              onClick={onRetry} disabled={loading}><SyncIcon /></button>
          </div>
          <div className="hub-filters" role="group" aria-label="Show rooms">
            {['All', 'Pinned', 'Drafts'].map(value => (
              <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)}>
                {value}
              </button>
            ))}
          </div>
          <button type="button" className="btn primary" ref={opener} aria-haspopup="dialog"
            onClick={() => setDialog({ mode: 'create' })}>
            <PlusIcon /> Create or join
          </button>
        </div>
        {error && <p className="alert" role="alert">{error} <button className="link-btn" onClick={onRetry} disabled={loading}>Try again</button></p>}
        <p role="status" className={loading && !rooms.length ? 'hub-status' : 'sr-only'}>
          {loading ? 'Loading rooms…' : !!results.length && results.length + (results.length === 1 ? ' room' : ' rooms')}
        </p>
        {!loading && !error && !results.length && (
          <p role="status" className="hub-status">
            {emptyMessage}{' '}
            {(query || view !== 'All') && <button type="button" className="link-btn" onClick={() => {
              setFilter('');
              setView('All');
              filterInput.current?.focus();
            }}>Show all rooms</button>}
          </p>
        )}
        {results.map(({ name, admin, locked, pinned }, index) => (
          <Fragment key={name}>
            {results[index - 1]?.pinned !== pinned && <h2>{pinned ? 'Pinned' : 'Rooms'}</h2>}
            <div className="directory-row">
              <button type="button" className="room-link" onClick={() => onSelectRoom(name)}
                aria-describedby={'room-details-' + name}>
                <span className="room-symbol">{locked ? <LockIcon size={18} /> : <HashIcon size={18} />}</span>
                <span className="room-name">{name}</span>
                {drafts.get(name) && <span className="draft-label">Draft</span>}
              </button>
              <span id={'room-details-' + name} hidden>
                {locked ? 'Locked room.' : 'Open room.'} {admin && 'You manage this room.'}
              </span>
              {!admin && name !== 'general' && (
                <button type="button" className="icon-btn leave-action" title={'Leave #' + name} aria-label={'Leave #' + name}
                  onClick={() => onAskLeave(name)}><SignOutIcon /></button>
              )}
              <button type="button" className="icon-btn pin-action" aria-label={'Pin #' + name}
                title={(pinned ? 'Unpin #' : 'Pin #') + name} aria-pressed={pinned}
                onClick={event => togglePin(event.currentTarget, name)}>
                {pinned ? <StarFillIcon size={18} /> : <StarIcon size={18} />}
              </button>
            </div>
          </Fragment>
        ))}
      </div>
      {dialog && <RoomForm intent={dialog} token={token} onJoined={onJoined} onClose={() => {
        setDialog(null);
        requestAnimationFrame(() => opener.current?.focus());
      }} />}
    </main>
  );
}
